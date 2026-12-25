const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const pincode = require("pincode");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const {
  upload,
  getImageUrl,
  getBannerImageUrl,
  getWebBannerImageUrl,
} = require("../middleware/upload");

const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");

async function sendSellNotification({
  action,
  order,
  customer,
  metal,
  transactionId,
  adminNote,
  invoicePdf,
  deviceDiagnosticsInfo,
}) {
  const isGold = String(metal || order.metalType).toLowerCase() === "gold";

  console.log("Invoice Pdf: ", invoicePdf);

  const purpose = isGold
    ? "sell_gold_status_updates"
    : "sell_silver_status_updates";

  const customerName = customer?.fullName || "Customer";
  const orderId = String(order.orderNo || order.id);
  const amount = Number(order.totalAmount || order.amount || 0).toFixed(2);
  const grams = Number(order.goldGrams || 0).toFixed(4);

  // Match the variable names configured in your WhatsApp templates.
  const values = {
    CUSTOMER_NAME: customerName,
    ORDER_ID: orderId,
    AMOUNT: amount,
    WEIGHT: grams,
    REQUEST_ID: transactionId,
    STATUS: action,
  };

  const pushMessage = `Order ${orderId} now shows ₹${amount} (${grams} g). Tap to review.`;

  // 1. Customer WhatsApp notification
  try {
    await sendNotification({
      message_type: "template",
      purpose,
      userId: order.userId,
      email: customer?.email,
      mobileNumber: customer?.phoneNumber,
      values: {
        ...values,
        BUTTON_SUFFIX: orderId,
      },
      applicationType: "customer_application",
      source: "admin_sell_order_update",
      attachments: invoicePdf
        ? [
            {
              filename: `Digigold Sell Update Invoice.pdf`,
              content: invoicePdf,
              contentType: "application/pdf",
            },
          ]
        : [],
      invoicePdf: invoicePdf || null,
    });
  } catch (err) {
    console.error("Sell order WhatsApp notification failed:", err.message);
  }

  // 2. Customer push notification
  try {
    await sendNotification({
      message_type: "push",
      purpose,
      userId: order.userId,
      values,
      message: pushMessage,
      title: isGold ? "DigiGold Order Updated" : "DigiSilver Order Updated",
      data: {
        order_id: orderId,
        orderId: order.id,
        metal_type: isGold ? "gold" : "silver",
        amount,
        grams,
        action,
        type: isGold
          ? "DIGIGOLD_SELL_ORDER_UPDATED"
          : "DIGISILVER_SELL_ORDER_UPDATED",
      },
      applicationType: "customer_application",
      source: "admin_sell_order_update",
    });
  } catch (err) {
    console.error("Sell order push notification failed:", err.message);
  }

  // 3. Admin notification
  try {
    await sendNotification({
      message_type: "template",
      purpose: "admin_sell_gold_send_notify",
      values: {
        ...values,
        MOBILE_NUMBER: customer?.phoneNumber,
        ADMIN_USERNAME: "Admin",
        WEIGHT_GM: grams,
        GOLD_OR_SILVER: metal,
      },
      data: {
        order_id: orderId,
        orderId: order.id,
        metal_type: isGold ? "gold" : "silver",
        amount,
        grams,
        action,
      },
      applicationType: "digigold_admin_panel",
      sendAdminNotification: true,
      adminOnly: true,
      source: "admin_sell_order_update",
    });
  } catch (err) {
    console.error("Sell order admin notification failed:", err.message);
  }
}

const fmt12hr = (date) => {
  if (!date) return null;

  let d;

  // Handle "DD-MM-YYYY HH:MM AM/PM" format
  const match = String(date).match(
    /^(\d{2})-(\d{2})-(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i
  );

  if (match) {
    const [, dd, mm, yyyy, rawH, min, sec = "0", ampm] = match;
    let hour = parseInt(rawH, 10);
    if (ampm.toUpperCase() === "PM" && hour !== 12) hour += 12;
    if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
    d = new Date(+yyyy, +mm - 1, +dd, hour, +min, +sec);
  } else {
    d = new Date(date); // fallback for ISO / timestamp
  }

  if (!d || isNaN(d)) return null;

  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
};

// ═════════════════════════════════════════════════════════════
// CONSTANTS & HELPERS
// ═════════════════════════════════════════════════════════════
const withCases = (list) => [
  ...new Set(
    list.flatMap((t) => [
      t,
      t.toLowerCase(),
      t.toUpperCase(),
      t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(),
    ])
  ),
];

const QUICK_SAVING_TYPES = withCases(["save", "standard"]);
const SELL_TYPES = withCases(["sell", "sell_order", "sell_gold", "sell_silver"]);

const PAID_STATUSES = withCases(["paid", "success", "approved", "completed"]);
const FAILED_STATUSES = ["failed", "rejected", "cancelled", "canceled", "revoked"];

const BANK_PAYMENT_TYPES = [
  "bank_transfer",
  "Bank_transfer",
  "bank transfer",
  "Bank Transfer",
  "manual",
  "Manual",
  "cash",
  "Cash",
];

const PAID_SET = new Set(PAID_STATUSES.map((s) => s.toLowerCase()));
const FAILED_SET = new Set(FAILED_STATUSES.map((s) => s.toLowerCase()));

const USER_SELECT = {
  id: true,
  fullName: true,
  phoneNumber: true,
  email: true,
  customerId: true,
};

const GROUP_AGG = {
  _count: { _all: true },
  _sum: { totalAmount: true, goldGrams: true, amount: true, gst: true },
  _max: { createdAt: true },
  _min: { createdAt: true },
};

// Decimal / string / null -> number
const toNum = (v) => (v === null || v === undefined ? 0 : Number(v) || 0);

// Date / string / null -> millisecond timestamp (or null)
const toTime = (v) => {
  if (!v) return null;
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

// IST day boundaries so results don't depend on the server timezone
const istStart = (d) => new Date(`${d}T00:00:00.000+05:30`);
const istEnd = (d) => new Date(`${d}T23:59:59.999+05:30`);

// "a,b" or ["a","b"] -> ["a","b"]
const toList = (value) =>
  (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map((v) => String(v).trim())
    .filter(Boolean);

// All the casings a value may be stored in
const caseVariants = (value) => {
  const lower = String(value).toLowerCase().trim();
  const spaced = lower.replace(/_/g, " ");
  const title = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

  return [
    String(value),
    lower,
    lower.toUpperCase(),
    spaced,
    lower.replace(/\s+/g, "_"),
    title(lower),
    title(spaced),
    title(lower.replace(/\s+/g, "_")),
  ];
};

// paymentStatus -> "paid" | "failed" | "pending"
const classifyStatus = (status) => {
  const s = String(status || "").toLowerCase();
  if (PAID_SET.has(s)) return "paid";
  if (FAILED_SET.has(s)) return "failed";
  return "pending";
};

// Shared WHERE builder supporting dynamic orderTypes
const buildWhere = (body = {}, forcedUserId = null, allowedOrderTypes = QUICK_SAVING_TYPES) => {
  const {
    search = "",
    customerIds = [],
    customerPhone = "",
    metal_type = "",
    payment_type = "",
    payment_status = "",
    date_from = "",
    date_to = "",
  } = body;

  const where = { orderType: { in: allowedOrderTypes } };

  // Customer
  if (forcedUserId) {
    where.userId = forcedUserId;
  } else {
    const ids = toList(customerIds)
      .map(Number)
      .filter((n) => !isNaN(n) && n > 0);
    if (ids.length) where.userId = { in: ids };
  }

  // Customer phone (partial match, ignores spaces/+/-)
  const digits = String(customerPhone || "").replace(/[^\d]/g, "");
  if (digits) where.user = { phoneNumber: { contains: digits } };

  // Metal
  const metals = toList(metal_type);
  if (metals.length) {
    where.metalType = { in: [...new Set(metals.flatMap(caseVariants))] };
  }

  // Payment type
  const types = toList(payment_type);
  if (types.length) {
    where.paymentType = { in: [...new Set(types.flatMap(caseVariants))] };
  }

  // Payment status
  const statuses = toList(payment_status).map((s) => s.toLowerCase());
  if (statuses.length) {
    const expanded = new Set();

    statuses.forEach((s) => {
      const base =
        s === "approved"
          ? ["paid", "success", "approved", "completed"]
          : s === "cancelled"
          ? ["cancelled", "canceled", "revoked"]
          : [s];

      base.forEach((v) => caseVariants(v).forEach((x) => expanded.add(x)));
    });

    where.paymentStatus = { in: Array.from(expanded) };
  }

  // Date range (IST)
  if (date_from || date_to) {
    where.createdAt = {};
    if (date_from) where.createdAt.gte = istStart(date_from);
    if (date_to) where.createdAt.lte = istEnd(date_to);
  }

  // Search
  if (search && String(search).trim()) {
    const term = String(search).trim();

    where.AND = [
      {
        OR: [
          { orderNo: { contains: term, mode: "insensitive" } },
          { txnId: { contains: term, mode: "insensitive" } },
          { gatewayOrderId: { contains: term, mode: "insensitive" } },
          {
            user: {
              OR: [
                { fullName: { contains: term, mode: "insensitive" } },
                { phoneNumber: { contains: term, mode: "insensitive" } },
                { email: { contains: term, mode: "insensitive" } },
                { customerId: { contains: term, mode: "insensitive" } },
              ],
            },
          },
        ],
      },
    ];
  }

  return where;
};

// Aggregation accumulator (one customer or overall)
const newAcc = () => ({
  totalOrders: 0,
  paidOrders: 0,
  pendingOrders: 0,
  failedOrders: 0,
  paidAmount: 0,
  paidBase: 0,
  paidGst: 0,
  goldGrams: 0,
  silverGrams: 0,
  goldAmount: 0,
  silverAmount: 0,
  firstOrderAt: null,
  lastOrderAt: null,
});

const addGroup = (acc, g) => {
  const count = g._count?._all || 0;
  const kind = classifyStatus(g.paymentStatus);
  const metal = String(g.metalType || "").toLowerCase();

  acc.totalOrders += count;

  if (kind === "paid") {
    const total = toNum(g._sum?.totalAmount);
    const grams = toNum(g._sum?.goldGrams);

    acc.paidOrders += count;
    acc.paidAmount += total;
    acc.paidBase += toNum(g._sum?.amount);
    acc.paidGst += toNum(g._sum?.gst);

    if (metal === "gold") {
      acc.goldGrams += grams;
      acc.goldAmount += total;
    }
    if (metal === "silver") {
      acc.silverGrams += grams;
      acc.silverAmount += total;
    }
  } else if (kind === "failed") {
    acc.failedOrders += count;
  } else {
    acc.pendingOrders += count;
  }

  const min = toTime(g._min?.createdAt);
  const max = toTime(g._max?.createdAt);

  if (min !== null && (acc.firstOrderAt === null || min < acc.firstOrderAt)) {
    acc.firstOrderAt = min;
  }
  if (max !== null && (acc.lastOrderAt === null || max > acc.lastOrderAt)) {
    acc.lastOrderAt = max;
  }
};

// Accumulator -> JSON summary
const finishAcc = (a) => ({
  totalOrders: a.totalOrders,
  paidOrders: a.paidOrders,
  pendingOrders: a.pendingOrders,
  failedOrders: a.failedOrders,
  paidAmount: Number(a.paidAmount.toFixed(2)),
  paidBase: Number(a.paidBase.toFixed(2)),
  paidGst: Number(a.paidGst.toFixed(2)),
  goldGrams: Number(a.goldGrams.toFixed(4)),
  silverGrams: Number(a.silverGrams.toFixed(4)),
  goldAmount: Number(a.goldAmount.toFixed(2)),
  silverAmount: Number(a.silverAmount.toFixed(2)),
  firstOrderAt: a.firstOrderAt ? fmt12hr(new Date(a.firstOrderAt)) : "",
  lastOrderAt: a.lastOrderAt ? fmt12hr(new Date(a.lastOrderAt)) : "",
});

const loadUsers = async (ids) => {
  if (!ids.length) return new Map();

  const rows = await prisma.digigoldOrder.findMany({
    where: { userId: { in: ids } },
    distinct: ["userId"],
    select: { userId: true, user: { select: USER_SELECT } },
  });

  return new Map(rows.map((r) => [r.userId, r.user]));
};

const shapeOrder = (o) => ({
  id: o.id,
  orderNo: o.orderNo || "",
  orderType: o.orderType || "",
  metalType: o.metalType || "",
  caratType: o.caratType || "",
  goldGrams: o.goldGrams ? Number(o.goldGrams).toFixed(4) : "0.0000",
  goldRate: o.goldRate ? Number(o.goldRate).toFixed(2) : "0.00",
  amount: o.amount ? Number(o.amount).toFixed(2) : "0.00",
  gst: o.gst ? Number(o.gst).toFixed(2) : "0.00",
  totalAmount: o.totalAmount ? Number(o.totalAmount).toFixed(2) : "0.00",
  paymentType: o.paymentType || "",
  paymentStatus: o.paymentStatus || "",
  orderStatus: o.orderStatus || "",
  gatewayName: o.gatewayName || "",
  gatewayOrderId: o.gatewayOrderId || "",
  txnId: o.txnId || "",
  gatewayResponse: o.gatewayResponse || "",
  orderDate: fmt12hr(o.orderDate || o.createdAt),
  createdAt: fmt12hr(o.createdAt),
  updatedAt: fmt12hr(o.updatedAt),
});

// ═════════════════════════════════════════════════════════════
// 1) QUICK SAVING — CUSTOMER-WISE REPORT
// ═════════════════════════════════════════════════════════════
router.post("/save-customer-report", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, null, QUICK_SAVING_TYPES);

    const [grouped, pendingBankCount] = await Promise.all([
      prisma.digigoldOrder.groupBy({
        by: ["userId", "metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),

      prisma.digigoldOrder.count({
        where: {
          orderType: { in: QUICK_SAVING_TYPES },
          paymentType: { in: BANK_PAYMENT_TYPES },
          paymentStatus: { notIn: PAID_STATUSES },
        },
      }),
    ]);

    const byUser = new Map();
    const overall = newAcc();

    grouped.forEach((g) => {
      if (g.userId === null || g.userId === undefined) return;

      if (!byUser.has(g.userId)) byUser.set(g.userId, newAcc());

      addGroup(byUser.get(g.userId), g);
      addGroup(overall, g);
    });

    const rows = [...byUser.entries()].map(([userId, acc]) => ({
      userId,
      ...acc,
    }));

    const allowedSort = [
      "customerName",
      "totalOrders",
      "paidOrders",
      "paidAmount",
      "goldGrams",
      "silverGrams",
      "lastOrderAt",
    ];
    const field = allowedSort.includes(sortField) ? sortField : "lastOrderAt";
    const dir = sortField
      ? String(sortOrder).toLowerCase() === "asc"
        ? 1
        : -1
      : -1;

    let userMap = new Map();
    if (field === "customerName") {
      userMap = await loadUsers(rows.map((r) => r.userId));
    }

    const sortValue = (r) => {
      if (field === "customerName") {
        return String(userMap.get(r.userId)?.fullName || "").toLowerCase();
      }
      if (field === "lastOrderAt") return r.lastOrderAt || 0;
      return r[field] || 0;
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);

      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.userId - a.userId;
    });

    const totalCount = rows.length;
    const pageRows = isExportAll
      ? rows
      : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    if (field !== "customerName") {
      userMap = await loadUsers(pageRows.map((r) => r.userId));
    }

    const data = pageRows.map((r) => {
      const u = userMap.get(r.userId);

      return {
        userId: r.userId,
        customerId: u?.customerId || "",
        fullName: u?.fullName || "",
        phoneNumber: u?.phoneNumber || "",
        email: u?.email || "",
        ...finishAcc(r),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      pendingBankCount,
      summary: { totalCustomers: byUser.size, ...finishAcc(overall) },
    });
  } catch (err) {
    console.error("[admin-save-customer-report]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 2) QUICK SAVING — SINGLE CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post("/save-customer-detail", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const userId = Number(req.body.userId);

    if (!userId || isNaN(userId)) {
      return res
        .status(400)
        .json({ success: false, message: "userId is required" });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, userId, QUICK_SAVING_TYPES);

    const allowedSortFields = [
      "orderNo",
      "totalAmount",
      "goldRate",
      "goldGrams",
      "createdAt",
    ];

    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sortField && allowedSortFields.includes(sortField)) {
      const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      orderBy = [{ [sortField]: d }, { id: "desc" }];
    }

    const [profile, orders, totalCount, grouped] = await Promise.all([
      prisma.digigoldOrder.findFirst({
        where: { userId, orderType: { in: QUICK_SAVING_TYPES } },
        select: { user: { select: USER_SELECT } },
      }),

      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
      }),

      prisma.digigoldOrder.count({ where }),

      prisma.digigoldOrder.groupBy({
        by: ["metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),
    ]);

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "No quick saving orders found for this customer",
      });
    }

    const acc = newAcc();
    grouped.forEach((g) => addGroup(acc, g));

    const summary = finishAcc(acc);
    summary.averageOrderValue = summary.paidOrders
      ? Number((summary.paidAmount / summary.paidOrders).toFixed(2))
      : 0;

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      customer: profile.user
        ? {
            id: profile.user.id,
            customerId: profile.user.customerId || "",
            fullName: profile.user.fullName || "",
            phoneNumber: profile.user.phoneNumber || "",
            email: profile.user.email || "",
          }
        : null,
      summary,
      data: orders.map(shapeOrder),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[admin-save-customer-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// REPORT COLUMN PREFERENCES  (fully dynamic)
//   The page defines its own columns. The API only stores
//   [{ id, visible }] in the order the user chose.
//
//   Save            -> this admin only        (scope "user")
//   Save All Users  -> every admin            (scope "global")
//   Lookup order: own layout -> global layout -> page default
// ═════════════════════════════════════════════════════════════
const GLOBAL_ADMIN_ID = 0;
const MAX_COLUMNS = 100;

const REPORT_KEY_RE = /^[A-Za-z0-9_.:-]{1,100}$/;
const COLUMN_ID_RE = /^[A-Za-z0-9_.-]{1,64}$/;

// First usable id found on an object (covers the usual JWT / middleware shapes)
const pickId = (o) =>
  o && typeof o === "object"
    ? o.id ?? o.adminId ?? o.admin_id ?? o.userId ?? o.user_id ?? o.uid ?? null
    : null;

const toPositiveInt = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Logged-in admin id: req.* set by your auth middleware, then the Bearer token payload
const getAdminId = (req) => {
  const fromReq = [
    pickId(req.user),
    pickId(req.admin),
    pickId(req.auth),
    pickId(req.decoded),
    pickId(req.tokenData),
    pickId(req.currentUser),
    req.adminId,
    req.userId,
    req.user_id,
  ];

  for (const v of fromReq) {
    const n = toPositiveInt(v);
    if (n) return n;
  }

  // Fallback: read the id from the JWT payload (the token was already verified
  // by your auth middleware; this only reads it)
  try {
    const header = req.headers?.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (token.split(".").length === 3) {
      const payload = JSON.parse(
        Buffer.from(token.split(".")[1], "base64url").toString("utf8")
      );
      const n = toPositiveInt(
        pickId(payload) ?? pickId(payload.user) ?? pickId(payload.admin)
      );
      if (n) return n;
    }
  } catch (_) {
    /* ignore */
  }

  return null;
};

// Tells you exactly where to look when the id is missing
const rejectNoAdmin = (req, res, tag) => {
  console.warn(`[${tag}] admin id not found.`, {
    reqUserKeys: Object.keys(req.user || {}),
    reqAdminKeys: Object.keys(req.admin || {}),
    reqKeysWithId: Object.keys(req).filter((k) => /id|user|admin|auth/i.test(k)),
  });
  return res.status(401).json({
    success: false,
    message: "Could not identify the logged-in admin",
  });
};

// Who may use "Save All Users". Restrict this to your super admin role if needed,
// e.g. return ["admin", "superadmin"].includes(req.user?.role);
const canSaveForAll = (req) => Boolean(getAdminId(req));

const isValidReportKey = (key) => typeof key === "string" && REPORT_KEY_RE.test(key);

// Keep only valid { id, visible } items, drop duplicates, keep the user's order
const sanitizeColumns = (input) => {
  const seen = new Set();
  const out = [];

  (Array.isArray(input) ? input : []).slice(0, MAX_COLUMNS).forEach((c) => {
    const id = String(c?.id ?? "").trim();
    if (!COLUMN_ID_RE.test(id) || seen.has(id)) return;
    seen.add(id);
    out.push({ id, visible: c?.visible !== false });
  });

  return out;
};

router.post("/report-columns/get", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { reportKey } = req.body;

    if (!isValidReportKey(reportKey)) {
      return res.status(400).json({ success: false, message: "Invalid reportKey" });
    }
    if (!adminId) return rejectNoAdmin(req, res, "report-columns-get");

    const rows = await prisma.reportColumnPreference.findMany({
      where: {
        reportKey,
        OR: [
          { scope: "user", adminId },
          { scope: "global", adminId: GLOBAL_ADMIN_ID },
        ],
      },
    });

    const own = rows.find((r) => r.scope === "user");
    const shared = rows.find((r) => r.scope === "global");
    const picked = own || shared;

    // An empty list means "use the page's default columns"
    return res.status(200).json({
      success: true,
      columns: sanitizeColumns(picked?.columns),
      source: own ? "user" : shared ? "global" : "default",
      canSaveAll: canSaveForAll(req),
    });
  } catch (err) {
    console.error("[report-columns-get]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/report-columns/save", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { reportKey, columns } = req.body;
    const applyToAll = req.body.applyToAll === true || req.body.applyToAll === "true";

    if (!isValidReportKey(reportKey)) {
      return res.status(400).json({ success: false, message: "Invalid reportKey" });
    }
    if (!adminId) return rejectNoAdmin(req, res, "report-columns-save");

    if (applyToAll && !canSaveForAll(req)) {
      return res
        .status(403)
        .json({ success: false, message: "You are not allowed to save for all users" });
    }

    const clean = sanitizeColumns(columns);

    if (!clean.length) {
      return res
        .status(400)
        .json({ success: false, message: "No valid columns received" });
    }
    if (!clean.some((c) => c.visible)) {
      return res
        .status(400)
        .json({ success: false, message: "Select at least one column" });
    }

    if (applyToAll) {
      // Everyone gets this layout: save it as the shared default
      // and remove every personal layout for this report.
      await prisma.$transaction([
        prisma.reportColumnPreference.upsert({
          where: {
            reportKey_scope_adminId: {
              reportKey,
              scope: "global",
              adminId: GLOBAL_ADMIN_ID,
            },
          },
          update: { columns: clean },
          create: { reportKey, scope: "global", adminId: GLOBAL_ADMIN_ID, columns: clean },
        }),
        prisma.reportColumnPreference.deleteMany({
          where: { reportKey, scope: "user" },
        }),
      ]);
    } else {
      await prisma.reportColumnPreference.upsert({
        where: { reportKey_scope_adminId: { reportKey, scope: "user", adminId } },
        update: { columns: clean },
        create: { reportKey, scope: "user", adminId, columns: clean },
      });
    }

    return res.status(200).json({
      success: true,
      message: applyToAll ? "Columns saved for all users" : "Columns saved",
      columns: clean,
      source: applyToAll ? "global" : "user",
    });
  } catch (err) {
    console.error("[report-columns-save]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Removes this admin's own layout (falls back to the shared / default layout)
router.post("/report-columns/reset", async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { reportKey } = req.body;

    if (!isValidReportKey(reportKey)) {
      return res.status(400).json({ success: false, message: "Invalid reportKey" });
    }
    if (!adminId) return rejectNoAdmin(req, res, "report-columns-reset");

    await prisma.reportColumnPreference.deleteMany({
      where: { reportKey, scope: "user", adminId },
    });

    const shared = await prisma.reportColumnPreference.findUnique({
      where: {
        reportKey_scope_adminId: {
          reportKey,
          scope: "global",
          adminId: GLOBAL_ADMIN_ID,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Columns reset",
      columns: sanitizeColumns(shared?.columns),
      source: shared ? "global" : "default",
    });
  } catch (err) {
    console.error("[report-columns-reset]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 3) SELL — CUSTOMER-WISE REPORT (Dashboard & Customer Summary)
// ═════════════════════════════════════════════════════════════
router.post("/sell-customer-report", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const isExportAll = all === true || all === "true";

    // Strictly builds filter for SELL_TYPES
    const where = buildWhere(req.body, null, SELL_TYPES);

    const [grouped, pendingCount] = await Promise.all([
      prisma.digigoldOrder.groupBy({
        by: ["userId", "metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),

      // Unprocessed sell orders awaiting payout/action
      prisma.digigoldOrder.count({
        where: {
          orderType: { in: SELL_TYPES },
          paymentStatus: { notIn: [...PAID_STATUSES, ...FAILED_STATUSES] },
        },
      }),
    ]);

    const byUser = new Map();
    const overall = newAcc();

    grouped.forEach((g) => {
      if (g.userId === null || g.userId === undefined) return;

      if (!byUser.has(g.userId)) byUser.set(g.userId, newAcc());

      addGroup(byUser.get(g.userId), g);
      addGroup(overall, g);
    });

    const rows = [...byUser.entries()].map(([userId, acc]) => ({
      userId,
      ...acc,
    }));

    const allowedSort = [
      "customerName",
      "totalOrders",
      "paidOrders",
      "paidAmount",
      "goldGrams",
      "silverGrams",
      "lastOrderAt",
    ];
    const field = allowedSort.includes(sortField) ? sortField : "lastOrderAt";
    const dir = sortField
      ? String(sortOrder).toLowerCase() === "asc"
        ? 1
        : -1
      : -1;

    let userMap = new Map();
    if (field === "customerName") {
      userMap = await loadUsers(rows.map((r) => r.userId));
    }

    const sortValue = (r) => {
      if (field === "customerName") {
        return String(userMap.get(r.userId)?.fullName || "").toLowerCase();
      }
      if (field === "lastOrderAt") return r.lastOrderAt || 0;
      return r[field] || 0;
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);

      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.userId - a.userId;
    });

    const totalCount = rows.length;
    const pageRows = isExportAll
      ? rows
      : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    if (field !== "customerName") {
      userMap = await loadUsers(pageRows.map((r) => r.userId));
    }

    const data = pageRows.map((r) => {
      const u = userMap.get(r.userId);

      return {
        userId: r.userId,
        customerId: u?.customerId || "",
        fullName: u?.fullName || "",
        phoneNumber: u?.phoneNumber || "",
        email: u?.email || "",
        ...finishAcc(r),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      pendingCount,
      summary: { totalCustomers: byUser.size, ...finishAcc(overall) },
    });
  } catch (err) {
    console.error("[admin-sell-customer-report]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 4) SELL — SINGLE CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post("/sell-customer-detail", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const userId = Number(req.body.userId);

    if (!userId || isNaN(userId)) {
      return res
        .status(400)
        .json({ success: false, message: "userId is required" });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    // Strictly builds filter for SELL_TYPES and the specified user
    const where = buildWhere(req.body, userId, SELL_TYPES);

    const allowedSortFields = [
      "orderNo",
      "totalAmount",
      "goldRate",
      "goldGrams",
      "createdAt",
    ];

    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sortField && allowedSortFields.includes(sortField)) {
      const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      orderBy = [{ [sortField]: d }, { id: "desc" }];
    }

    const [profile, orders, totalCount, grouped] = await Promise.all([
      prisma.digigoldOrder.findFirst({
        where: { userId, orderType: { in: SELL_TYPES } },
        select: { user: { select: USER_SELECT } },
      }),

      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
      }),

      prisma.digigoldOrder.count({ where }),

      prisma.digigoldOrder.groupBy({
        by: ["metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),
    ]);

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "No sell orders found for this customer",
      });
    }

    const acc = newAcc();
    grouped.forEach((g) => addGroup(acc, g));

    const summary = finishAcc(acc);
    summary.averageOrderValue = summary.paidOrders
      ? Number((summary.paidAmount / summary.paidOrders).toFixed(2))
      : 0;

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      customer: profile.user
        ? {
            id: profile.user.id,
            customerId: profile.user.customerId || "",
            fullName: profile.user.fullName || "",
            phoneNumber: profile.user.phoneNumber || "",
            email: profile.user.email || "",
          }
        : null,
      summary,
      data: orders.map(shapeOrder),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[admin-sell-customer-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// BUY GOLD CONSTANTS
// ═════════════════════════════════════════════════════════════
const BUY_TYPES = withCases([
  "buy",
  "buy_gold",
  "buy_silver",
  "buy_order",
  "instant_buy",
  "purchase",
]);

// ═════════════════════════════════════════════════════════════
// BUY GOLD — CUSTOMER-WISE REPORT (Dashboard & Summary List)
// ═════════════════════════════════════════════════════════════
router.post("/buy-customer-report", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, null, BUY_TYPES);

    const [grouped, pendingBankCount] = await Promise.all([
      prisma.digigoldOrder.groupBy({
        by: ["userId", "metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),

      prisma.digigoldOrder.count({
        where: {
          orderType: { in: BUY_TYPES },
          paymentType: { in: BANK_PAYMENT_TYPES },
          paymentStatus: { notIn: PAID_STATUSES },
        },
      }),
    ]);

    const byUser = new Map();
    const overall = newAcc();

    grouped.forEach((g) => {
      if (g.userId === null || g.userId === undefined) return;

      if (!byUser.has(g.userId)) byUser.set(g.userId, newAcc());

      addGroup(byUser.get(g.userId), g);
      addGroup(overall, g);
    });

    const rows = [...byUser.entries()].map(([userId, acc]) => ({
      userId,
      ...acc,
    }));

    const allowedSort = [
      "customerName",
      "totalOrders",
      "paidOrders",
      "paidAmount",
      "goldGrams",
      "silverGrams",
      "lastOrderAt",
    ];
    const field = allowedSort.includes(sortField) ? sortField : "lastOrderAt";
    const dir = sortField
      ? String(sortOrder).toLowerCase() === "asc"
        ? 1
        : -1
      : -1;

    let userMap = new Map();
    if (field === "customerName") {
      userMap = await loadUsers(rows.map((r) => r.userId));
    }

    const sortValue = (r) => {
      if (field === "customerName") {
        return String(userMap.get(r.userId)?.fullName || "").toLowerCase();
      }
      if (field === "lastOrderAt") return r.lastOrderAt || 0;
      return r[field] || 0;
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);

      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.userId - a.userId;
    });

    const totalCount = rows.length;
    const pageRows = isExportAll
      ? rows
      : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    if (field !== "customerName") {
      userMap = await loadUsers(pageRows.map((r) => r.userId));
    }

    const data = pageRows.map((r) => {
      const u = userMap.get(r.userId);

      return {
        userId: r.userId,
        customerId: u?.customerId || "",
        fullName: u?.fullName || "",
        phoneNumber: u?.phoneNumber || "",
        email: u?.email || "",
        ...finishAcc(r),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      pendingBankCount,
      summary: { totalCustomers: byUser.size, ...finishAcc(overall) },
    });
  } catch (err) {
    console.error("[admin-buy-customer-report]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// BUY GOLD — SINGLE CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post("/buy-customer-detail", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const userId = Number(req.body.userId);

    if (!userId || isNaN(userId)) {
      return res
        .status(400)
        .json({ success: false, message: "userId is required" });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, userId, BUY_TYPES);

    const allowedSortFields = [
      "orderNo",
      "totalAmount",
      "goldRate",
      "goldGrams",
      "createdAt",
    ];

    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sortField && allowedSortFields.includes(sortField)) {
      const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      orderBy = [{ [sortField]: d }, { id: "desc" }];
    }

    const [profile, orders, totalCount, grouped] = await Promise.all([
      prisma.digigoldOrder.findFirst({
        where: { userId, orderType: { in: BUY_TYPES } },
        select: { user: { select: USER_SELECT } },
      }),

      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
      }),

      prisma.digigoldOrder.count({ where }),

      prisma.digigoldOrder.groupBy({
        by: ["metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),
    ]);

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "No buy gold orders found for this customer",
      });
    }

    const acc = newAcc();
    grouped.forEach((g) => addGroup(acc, g));

    const summary = finishAcc(acc);
    summary.averageOrderValue = summary.paidOrders
      ? Number((summary.paidAmount / summary.paidOrders).toFixed(2))
      : 0;

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      customer: profile.user
        ? {
            id: profile.user.id,
            customerId: profile.user.customerId || "",
            fullName: profile.user.fullName || "",
            phoneNumber: profile.user.phoneNumber || "",
            email: profile.user.email || "",
          }
        : null,
      summary,
      data: orders.map(shapeOrder),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[admin-buy-customer-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// SIP (SYSTEMATIC INVESTMENT PLAN) CONSTANTS
// ═════════════════════════════════════════════════════════════
const SIP_TYPES = withCases([
  "sip",
  "sip_order",
  "sip_installment",
  "installment",
  "recurring",
  "auto_debit",
]);

// ═════════════════════════════════════════════════════════════
// 1) SIP — CUSTOMER-WISE REPORT (Dashboard & Summary List)
// ═════════════════════════════════════════════════════════════
router.post("/sip-customer-report", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, null, SIP_TYPES);

    const [grouped, pendingBankCount] = await Promise.all([
      prisma.digigoldOrder.groupBy({
        by: ["userId", "metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),

      prisma.digigoldOrder.count({
        where: {
          orderType: { in: SIP_TYPES },
          paymentType: { in: BANK_PAYMENT_TYPES },
          paymentStatus: { notIn: PAID_STATUSES },
        },
      }),
    ]);

    const byUser = new Map();
    const overall = newAcc();

    grouped.forEach((g) => {
      if (g.userId === null || g.userId === undefined) return;

      if (!byUser.has(g.userId)) byUser.set(g.userId, newAcc());

      addGroup(byUser.get(g.userId), g);
      addGroup(overall, g);
    });

    const rows = [...byUser.entries()].map(([userId, acc]) => ({
      userId,
      ...acc,
    }));

    const allowedSort = [
      "customerName",
      "totalOrders",
      "paidOrders",
      "paidAmount",
      "goldGrams",
      "silverGrams",
      "lastOrderAt",
    ];
    const field = allowedSort.includes(sortField) ? sortField : "lastOrderAt";
    const dir = sortField
      ? String(sortOrder).toLowerCase() === "asc"
        ? 1
        : -1
      : -1;

    let userMap = new Map();
    if (field === "customerName") {
      userMap = await loadUsers(rows.map((r) => r.userId));
    }

    const sortValue = (r) => {
      if (field === "customerName") {
        return String(userMap.get(r.userId)?.fullName || "").toLowerCase();
      }
      if (field === "lastOrderAt") return r.lastOrderAt || 0;
      return r[field] || 0;
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);

      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.userId - a.userId;
    });

    const totalCount = rows.length;
    const pageRows = isExportAll
      ? rows
      : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    if (field !== "customerName") {
      userMap = await loadUsers(pageRows.map((r) => r.userId));
    }

    const data = pageRows.map((r) => {
      const u = userMap.get(r.userId);

      return {
        userId: r.userId,
        customerId: u?.customerId || "",
        fullName: u?.fullName || "",
        phoneNumber: u?.phoneNumber || "",
        email: u?.email || "",
        ...finishAcc(r),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      pendingBankCount,
      summary: { totalCustomers: byUser.size, ...finishAcc(overall) },
    });
  } catch (err) {
    console.error("[admin-sip-customer-report]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 2) SIP — SINGLE CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post("/sip-customer-detail", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const userId = Number(req.body.userId);

    if (!userId || isNaN(userId)) {
      return res
        .status(400)
        .json({ success: false, message: "userId is required" });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    const where = buildWhere(req.body, userId, SIP_TYPES);

    const allowedSortFields = [
      "orderNo",
      "totalAmount",
      "goldRate",
      "goldGrams",
      "createdAt",
    ];

    let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
    if (sortField && allowedSortFields.includes(sortField)) {
      const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      orderBy = [{ [sortField]: d }, { id: "desc" }];
    }

    const [profile, orders, totalCount, grouped] = await Promise.all([
      prisma.digigoldOrder.findFirst({
        where: { userId, orderType: { in: SIP_TYPES } },
        select: { user: { select: USER_SELECT } },
      }),

      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
      }),

      prisma.digigoldOrder.count({ where }),

      prisma.digigoldOrder.groupBy({
        by: ["metalType", "paymentStatus"],
        where,
        ...GROUP_AGG,
      }),
    ]);

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "No SIP orders found for this customer",
      });
    }

    const acc = newAcc();
    grouped.forEach((g) => addGroup(acc, g));

    const summary = finishAcc(acc);
    summary.averageOrderValue = summary.paidOrders
      ? Number((summary.paidAmount / summary.paidOrders).toFixed(2))
      : 0;

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      customer: profile.user
        ? {
            id: profile.user.id,
            customerId: profile.user.customerId || "",
            fullName: profile.user.fullName || "",
            phoneNumber: profile.user.phoneNumber || "",
            email: profile.user.email || "",
          }
        : null,
      summary,
      data: orders.map(shapeOrder),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[admin-sip-customer-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// CHIT REPORT ROUTES
//   POST /chit-report/customer-report   customer-wise dashboard + list
//   POST /chit-report/customer-detail   one customer: chits + installments
//   POST /chit-report/scheme-options    scheme dropdown for filters
//
// Data model used
//   amigoChitOrder        = enrollment (passbook). status "2" = excluded
//   amigoChitTransaction  = one paid installment (has paidDate, amount, weight)
//   amigoChitPlan         = scheme (no Prisma relation, looked up by schemeId)
//
// Every transaction row is a PAID installment (there is no status field).
// Assumes `router`, `prisma` and `requireAdminAuth` are already in scope.
// ═════════════════════════════════════════════════════════════

// ───────────── constants & helpers ─────────────
const CHIT_EXCLUDED_STATUS = "2";
const CHIT_PAY_METHODS = ["ZERO", "ONE", "cash"];
//const CHIT_PAY_LABEL = { ZERO: "Manual", ONE: "Automatic", cash: "Cash", online: "Online" };
// ✅
const CHIT_PAY_LABEL = {
  cash: "Cash",
  "1": "Online",
  "0": "Other",
};
const CHIT_USER_SELECT = {
  id: true,
  customerId: true,
  fullName: true,
  phoneNumber: true,
  email: true,
};

const cList = (v) =>
  (Array.isArray(v) ? v : String(v ?? "").split(","))
    .map((x) => String(x).trim())
    .filter(Boolean);

const cNum = (v) => (v === null || v === undefined ? 0 : Number(v) || 0);

// @db.Date columns are stored as UTC midnight
const cDay = (d) => new Date(`${d}T00:00:00.000Z`);
const cYmd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const cTime = (d) => {
  if (!d) return "";
  const t = new Date(d); // @db.Time comes back as 1970-01-01T hh:mm:ss Z
  let h = t.getUTCHours();
  const m = String(t.getUTCMinutes()).padStart(2, "0");
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${m} ${ap}`;
};
const cStamp = (d) => (d ? new Date(d).getTime() : null);

const metalOf = (m) => String(m || "gold").toLowerCase();

const loadPlanMap = async (ids) => {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return new Map();
  const plans = await prisma.amigoChitPlan.findMany({
    where: { id: { in: list } },
    select: { id: true, planName: true, metalType: true, purity: true },
  });
  return new Map(plans.map((p) => [p.id, p]));
};

// Builds the order filter, the transaction filter, and whether
// the report should only list customers that have matching payments.
const buildChitWhere = async (body = {}, forcedUserId = null) => {
  const {
    search = "",
    customerIds = [],
    customerPhone = "",
    metal_type = "",
    scheme_ids = [],
    payment_method = "",
    date_from = "",
    date_to = "",
  } = body;

  const AND = [{ status: { not: CHIT_EXCLUDED_STATUS } }];

  // customer
  if (forcedUserId) {
    AND.push({ userId: forcedUserId });
  } else {
    const ids = cList(customerIds).map(Number).filter((n) => n > 0);
    if (ids.length) AND.push({ userId: { in: ids } });
  }

  const digits = String(customerPhone || "").replace(/[^\d]/g, "");
  if (digits) AND.push({ user: { phoneNumber: { contains: digits } } });

  // metal
  const metals = cList(metal_type).map((m) => m.toLowerCase());
  if (metals.length) {
    AND.push({
      metalType: {
        in: [...new Set(metals.flatMap((m) => [m, m.toUpperCase(), m[0].toUpperCase() + m.slice(1)]))],
      },
    });
  }

  // scheme
  const schemes = cList(scheme_ids).map(Number).filter((n) => n > 0);
  if (schemes.length) AND.push({ schemeId: { in: schemes } });

  // search (scheme name is resolved to ids first, so it filters before paging)
  const term = String(search || "").trim();
  if (term) {
    const plans = await prisma.amigoChitPlan.findMany({
      where: { planName: { contains: term, mode: "insensitive" } },
      select: { id: true },
    });
    const OR = [
      { passbookNumber: { contains: term, mode: "insensitive" } },
      { salesPerson: { contains: term, mode: "insensitive" } },
      {
        user: {
          OR: [
            { fullName: { contains: term, mode: "insensitive" } },
            { phoneNumber: { contains: term, mode: "insensitive" } },
            { email: { contains: term, mode: "insensitive" } },
            { customerId: { contains: term, mode: "insensitive" } },
          ],
        },
      },
    ];
    if (plans.length) OR.push({ schemeId: { in: plans.map((p) => p.id) } });
    AND.push({ OR });
  }

  const orderWhere = { AND };
  const txnWhere = { chitOrder: orderWhere };

  // payment method
  const methods = cList(payment_method).filter((m) => CHIT_PAY_METHODS.includes(m));
  if (methods.length) txnWhere.paymentMethod = { in: methods };

  // paid date range (date column, so compare plain days)
  if (date_from || date_to) {
    txnWhere.paidDate = {};
    if (date_from) txnWhere.paidDate.gte = cDay(date_from);
    if (date_to) txnWhere.paidDate.lte = cDay(date_to);
  }

  return {
    orderWhere,
    txnWhere,
    onlyWithPayments: Boolean(date_from || date_to || methods.length),
  };
};

// ───────────── accumulator ─────────────
const newChitAcc = () => ({
  enrolledChits: 0,
  paidInstallments: 0,
  paidAmount: 0,
  goldGrams: 0,
  silverGrams: 0,
  goldAmount: 0,
  silverAmount: 0,
  firstPaymentAt: null,
  lastPaymentAt: null,
});

const addChitGroup = (acc, metal, g) => {
  const amount = cNum(g._sum?.amount);
  const grams = cNum(g._sum?.weight);

  acc.paidInstallments += g._count?._all || 0;
  acc.paidAmount += amount;

  if (metal === "gold") {
    acc.goldGrams += grams;
    acc.goldAmount += amount;
  } else if (metal === "silver") {
    acc.silverGrams += grams;
    acc.silverAmount += amount;
  }

  const min = cStamp(g._min?.paidDate);
  const max = cStamp(g._max?.paidDate);
  if (min !== null && (acc.firstPaymentAt === null || min < acc.firstPaymentAt)) acc.firstPaymentAt = min;
  if (max !== null && (acc.lastPaymentAt === null || max > acc.lastPaymentAt)) acc.lastPaymentAt = max;
};

const finishChitAcc = (a) => ({
  enrolledChits: a.enrolledChits,
  paidInstallments: a.paidInstallments,
  paidAmount: Number(a.paidAmount.toFixed(2)),
  averageInstallment: a.paidInstallments
    ? Number((a.paidAmount / a.paidInstallments).toFixed(2))
    : 0,
  goldGrams: Number(a.goldGrams.toFixed(3)),
  silverGrams: Number(a.silverGrams.toFixed(3)),
  goldAmount: Number(a.goldAmount.toFixed(2)),
  silverAmount: Number(a.silverAmount.toFixed(2)),
  firstPaymentAt: a.firstPaymentAt ? cYmd(a.firstPaymentAt) : "",
  lastPaymentAt: a.lastPaymentAt ? cYmd(a.lastPaymentAt) : "",
});

// Merge orders + per-order payment groups into one accumulator per key
const accumulate = (orders, groups, onlyWithPayments, keyOf) => {
  const byKey = new Map();
  const overall = newChitAcc();
  const orderMap = new Map(orders.map((o) => [o.id, o]));
  const paidOrderIds = new Set(groups.map((g) => g.chitOrderId));

  const accFor = (k) => {
    if (!byKey.has(k)) byKey.set(k, newChitAcc());
    return byKey.get(k);
  };

  orders.forEach((o) => {
    if (onlyWithPayments && !paidOrderIds.has(o.id)) return;
    const k = keyOf(o);
    accFor(k).enrolledChits += 1;
    overall.enrolledChits += 1;
  });

  groups.forEach((g) => {
    const o = orderMap.get(g.chitOrderId);
    if (!o) return;
    const metal = metalOf(o.metalType);
    addChitGroup(accFor(keyOf(o)), metal, g);
    addChitGroup(overall, metal, g);
  });

  return { byKey, overall };
};

const TXN_GROUP_AGG = {
  _count: { _all: true },
  _sum: { amount: true, weight: true },
  _min: { paidDate: true },
  _max: { paidDate: true },
};

// ═════════════════════════════════════════════════════════════
// 1) CHIT — CUSTOMER-WISE REPORT
// ═════════════════════════════════════════════════════════════
router.post("/chit-report/customer-report", async (req, res) => {
  try {
    const { page = 1, limit = 10, all = false, sortField = "", sortOrder = "" } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
    const isExportAll = all === true || all === "true";

    const { orderWhere, txnWhere, onlyWithPayments } = await buildChitWhere(req.body);

    const [orders, groups] = await Promise.all([
      prisma.amigoChitOrder.findMany({
        where: orderWhere,
        select: { id: true, userId: true, metalType: true },
      }),
      prisma.amigoChitTransaction.groupBy({
        by: ["chitOrderId"],
        where: txnWhere,
        ...TXN_GROUP_AGG,
      }),
    ]);

    const { byKey, overall } = accumulate(orders, groups, onlyWithPayments, (o) => o.userId);

    const rows = [...byKey.entries()].map(([userId, acc]) => ({ userId, ...acc }));

    // sorting
    const allowedSort = [
      "customerName", "enrolledChits", "paidInstallments",
      "paidAmount", "goldGrams", "silverGrams", "lastPaymentAt",
    ];
    const field = allowedSort.includes(sortField) ? sortField : "lastPaymentAt";
    const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;

    const loadUsers = async (ids) => {
      if (!ids.length) return new Map();
      const users = await prisma.amigoUsers.findMany({
        where: { id: { in: ids } },
        select: CHIT_USER_SELECT,
      });
      return new Map(users.map((u) => [u.id, u]));
    };

    let userMap = new Map();
    if (field === "customerName") userMap = await loadUsers(rows.map((r) => r.userId));

    const sortValue = (r) =>
      field === "customerName"
        ? String(userMap.get(r.userId)?.fullName || "").toLowerCase()
        : r[field] || 0;

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.userId - a.userId;
    });

    const totalCount = rows.length;
    const pageRows = isExportAll ? rows : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    if (field !== "customerName") userMap = await loadUsers(pageRows.map((r) => r.userId));

    const data = pageRows.map((r) => {
      const u = userMap.get(r.userId);
      return {
        userId: r.userId,
        customerId: u?.customerId || "",
        fullName: u?.fullName || "",
        phoneNumber: u?.phoneNumber || "",
        email: u?.email || "",
        ...finishChitAcc(r),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      summary: { totalCustomers: byKey.size, ...finishChitAcc(overall) },
    });
  } catch (err) {
    console.error("[chit-customer-report]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 2) CHIT — SINGLE CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post("/chit-report/customer-detail", async (req, res) => {
  try {
    const { page = 1, limit = 10, all = false, sortField = "", sortOrder = "" } = req.body;

    const userId = Number(req.body.userId);
    if (!userId || isNaN(userId)) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
    const isExportAll = all === true || all === "true";

    const { orderWhere, txnWhere, onlyWithPayments } = await buildChitWhere(req.body, userId);

    const allowedSort = ["paidDate", "dueDate", "amount", "weight", "todayRate"];
    let orderBy = [{ paidDate: "desc" }, { id: "desc" }];
    if (sortField && allowedSort.includes(sortField)) {
      const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      orderBy = [{ [sortField]: d }, { id: "desc" }];
    }

    const [customer, orders, groups, txns, totalCount] = await Promise.all([
      prisma.amigoUsers.findUnique({ where: { id: userId }, select: CHIT_USER_SELECT }),

      prisma.amigoChitOrder.findMany({
        where: orderWhere,
        orderBy: { id: "desc" },
        select: {
          id: true, userId: true, passbookNumber: true, passbookSeries: true,
          schemeId: true, salesPerson: true, metalType: true, weight: true,
          instalmentAmount: true, totalPayable: true, paymentMethod: true, date: true,
        },
      }),

      prisma.amigoChitTransaction.groupBy({
        by: ["chitOrderId"],
        where: txnWhere,
        ...TXN_GROUP_AGG,
      }),

      prisma.amigoChitTransaction.findMany({
        where: txnWhere,
        orderBy,
        ...(isExportAll ? {} : { skip: (pageNum - 1) * limitNum, take: limitNum }),
        include: {
          chitOrder: {
            select: {
              passbookNumber: true, passbookSeries: true, schemeId: true,
              metalType: true, instalmentAmount: true,
            },
          },
        },
      }),

      prisma.amigoChitTransaction.count({ where: txnWhere }),
    ]);

    if (!customer) {
      return res.status(404).json({ success: false, message: "Customer not found" });
    }
    if (!orders.length && !totalCount) {
      return res.status(404).json({ success: false, message: "No chit orders found for this customer" });
    }

    const planMap = await loadPlanMap([
      ...orders.map((o) => o.schemeId),
      ...txns.map((t) => t.chitOrder?.schemeId),
    ]);

    // overall summary for this customer
    const { overall } = accumulate(orders, groups, onlyWithPayments, () => userId);
    const summary = finishChitAcc(overall);

    // per-chit totals
    const groupMap = new Map(groups.map((g) => [g.chitOrderId, g]));
    const chits = orders
      .filter((o) => !onlyWithPayments || groupMap.has(o.id))
      .map((o) => {
        const g = groupMap.get(o.id);
        const plan = planMap.get(o.schemeId);
        return {
          id: o.id,
          passbookNumber: o.passbookNumber || "",
          passbookSeries: o.passbookSeries ?? null,
          schemeName: plan?.planName || "",
          metalType: o.metalType || plan?.metalType || "",
          purity: plan?.purity || "",
          salesPerson: o.salesPerson || "",
          instalmentAmount: cNum(o.instalmentAmount).toFixed(2),
          totalPayable: cNum(o.totalPayable).toFixed(2),
          paymentMethod: CHIT_PAY_LABEL[o.paymentMethod] || String(o.paymentMethod || ""),
          startDate: cYmd(o.date),
          paidInstallments: g?._count?._all || 0,
          paidAmount: cNum(g?._sum?.amount).toFixed(2),
          paidWeight: cNum(g?._sum?.weight).toFixed(3),
          lastPaymentAt: cYmd(g?._max?.paidDate),
        };
      });

    const data = txns.map((t) => {
      const o = t.chitOrder || {};
      const plan = planMap.get(o.schemeId);
      return {
        id: t.id,
        chitOrderId: t.chitOrderId,
        passbookNumber: o.passbookNumber || "",
        passbookSeries: o.passbookSeries ?? null,
        schemeName: plan?.planName || "",
        metalType: o.metalType || plan?.metalType || "",
        amount: cNum(t.amount).toFixed(2),
        weight: cNum(t.weight).toFixed(3),
        todayRate: cNum(t.todayRate).toFixed(2),
        paymentMethod: CHIT_PAY_LABEL[t.paymentMethod] || String(t.paymentMethod || ""),
        paymentMode: t.paymentMode ?? null,
        collectedBy: t.collectedBy || "",
        salesPerson: t.salesPerson || "",
        dueDate: cYmd(t.dueDate),
        paidDate: cYmd(t.paidDate),
        paidTime: cTime(t.time),
      };
    });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      customer,
      summary,
      chits,
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[chit-customer-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// 3) SCHEME OPTIONS (filter dropdown)
// ═════════════════════════════════════════════════════════════
router.post("/chit-report/scheme-options", async (req, res) => {
  try {
    const plans = await prisma.amigoChitPlan.findMany({
      select: { id: true, planName: true },
      orderBy: { planName: "asc" },
    });

    return res.status(200).json({
      success: true,
      data: plans.map((p) => ({ label: p.planName, value: String(p.id) })),
    });
  } catch (err) {
    console.error("[chit-scheme-options]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// CHIT ORDER CLOSING REQUESTS
//   POST /chit-closing/list     dashboard summary + paginated list (+ export all)
//   POST /chit-closing/detail   one request with chit, customer and installment info
//
// Table: amigo_chit_order_closing_request (no Prisma relations), so
//   order_id    -> amigo_chit_order.id
//   customer_id -> amigo_users.id (falls back to the order's user_id when null)
// Money and benefit fields are TEXT columns, so totals and amount sorting
// are done in JS after the filtered rows are loaded.
// `created` is also TEXT ("YYYY-MM-DD HH:MM:SS"), so the date range is a
// string compare, which is correct for that fixed format.
//
// Assumes `router` and `prisma` are in scope (add requireAdminAuth if your
// router does not already apply it).
// ═════════════════════════════════════════════════════════════

// ───────────── constants & helpers ─────────────
// ASSUMED status meaning: 0 = Pending, 1 = Approved, 2 = Rejected. Change if different.
// const CLOS_STATUS = { 0: "Pending", 1: "Approved", 2: "Rejected" };
// const closStatusLabel = (s) => CLOS_STATUS[s] || `Status ${s}`;

// const CLOS_PAY_LABEL = { ZERO: "Manual", ONE: "Automatic", cash: "Cash" };
// const CLOS_YES = ["Yes", "yes", "YES", "Y", "y", "1", "true", "True"];
// const CLOS_NO = ["No", "no", "NO", "N", "n", "0", "false", "False", ""];

// const CLOS_USER_SELECT = {
//   id: true,
//   customerId: true,
//   fullName: true,
//   phoneNumber: true,
//   email: true,
// };

// const closList = (v) =>
//   (Array.isArray(v) ? v : String(v ?? "").split(","))
//     .map((x) => String(x).trim())
//     .filter(Boolean);

// const closNum = (v) => {
//   if (v === null || v === undefined) return 0;
//   const n = Number(String(v).replace(/,/g, "").trim());
//   return Number.isFinite(n) ? n : 0;
// };

// const closIsYes = (v) => CLOS_YES.includes(String(v ?? "").trim());
// const closYmd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// // matches customer by request.customer_id OR by the chit order's owner
// const closCustomerClause = async (userIds) => {
//   if (!userIds.length) return { id: -1 }; // matches nothing
//   const orders = await prisma.amigoChitOrder.findMany({
//     where: { userId: { in: userIds } },
//     select: { id: true },
//   });
//   return {
//     OR: [{ customerId: { in: userIds } }, { orderId: { in: orders.map((o) => o.id) } }],
//   };
// };

// const buildClosingWhere = async (body = {}) => {
//   const {
//     search = "",
//     customerIds = [],
//     status = [],
//     apply_benefits = [],
//     scheme_ids = [],
//     metal_type = "",
//     date_from = "",
//     date_to = "",
//   } = body;

//   const AND = [];

//   // customers
//   const ids = closList(customerIds).map(Number).filter((n) => n > 0);
//   if (ids.length) AND.push(await closCustomerClause(ids));

//   // status
//   const statuses = closList(status).map(Number).filter((n) => !Number.isNaN(n));
//   if (statuses.length) AND.push({ status: { in: statuses } });

//   // benefits (only when exactly one of Yes / No is chosen)
//   const ab = [...new Set(closList(apply_benefits).map((v) => v.toLowerCase()))];
//   if (ab.length === 1) {
//     if (ab[0] === "yes") AND.push({ applyBenefits: { in: CLOS_YES } });
//     if (ab[0] === "no") {
//       AND.push({ OR: [{ applyBenefits: null }, { applyBenefits: { in: CLOS_NO } }] });
//     }
//   }

//   // scheme / metal live on the chit order
//   const schemes = closList(scheme_ids).map(Number).filter((n) => n > 0);
//   const metals = closList(metal_type).map((m) => m.toLowerCase());
//   if (schemes.length || metals.length) {
//     const orderWhere = {};
//     if (schemes.length) orderWhere.schemeId = { in: schemes };
//     if (metals.length) {
//       orderWhere.metalType = {
//         in: [...new Set(metals.flatMap((m) => [m, m.toUpperCase(), m[0].toUpperCase() + m.slice(1)]))],
//       };
//     }
//     const ords = await prisma.amigoChitOrder.findMany({ where: orderWhere, select: { id: true } });
//     AND.push({ orderId: { in: ords.map((o) => o.id) } });
//   }

//   // search: resolve customers and passbooks first, so it filters before paging
//   const term = String(search || "").trim();
//   if (term) {
//     const [users, orders] = await Promise.all([
//       prisma.amigoUsers.findMany({
//         where: {
//           OR: [
//             { fullName: { contains: term, mode: "insensitive" } },
//             { phoneNumber: { contains: term, mode: "insensitive" } },
//             { email: { contains: term, mode: "insensitive" } },
//             { customerId: { contains: term, mode: "insensitive" } },
//           ],
//         },
//         select: { id: true },
//       }),
//       prisma.amigoChitOrder.findMany({
//         where: { passbookNumber: { contains: term, mode: "insensitive" } },
//         select: { id: true },
//       }),
//     ]);

//     const OR = [
//       { refNo: { contains: term, mode: "insensitive" } },
//       { billNo: { contains: term, mode: "insensitive" } },
//       { billBranch: { contains: term, mode: "insensitive" } },
//       { notes: { contains: term, mode: "insensitive" } },
//       { summary: { contains: term, mode: "insensitive" } },
//     ];
//     if (/^\d{1,9}$/.test(term)) OR.push({ orderId: Number(term) });
//     if (users.length) OR.push(await closCustomerClause(users.map((u) => u.id)));
//     if (orders.length) OR.push({ orderId: { in: orders.map((o) => o.id) } });
//     AND.push({ OR });
//   }

//   // created is TEXT "YYYY-MM-DD HH:MM:SS"
//   if (date_from || date_to) {
//     const created = {};
//     if (date_from) created.gte = `${date_from} 00:00:00`;
//     if (date_to) created.lte = `${date_to} 23:59:59`;
//     AND.push({ created });
//   }

//   return AND.length ? { AND } : {};
// };

// // loads chit orders, plans and customers for a set of requests
// const closContext = async (rows) => {
//   const orderIds = [...new Set(rows.map((r) => r.orderId).filter(Boolean))];

//   const orders = orderIds.length
//     ? await prisma.amigoChitOrder.findMany({
//         where: { id: { in: orderIds } },
//         select: {
//           id: true, userId: true, passbookNumber: true, passbookSeries: true,
//           schemeId: true, metalType: true, salesPerson: true, instalmentAmount: true,
//           totalPayable: true, paymentMethod: true, date: true,
//         },
//       })
//     : [];
//   const orderMap = new Map(orders.map((o) => [o.id, o]));

//   const userIds = [
//     ...new Set(rows.map((r) => r.customerId ?? orderMap.get(r.orderId)?.userId).filter(Boolean)),
//   ];
//   const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];

//   const [users, plans] = await Promise.all([
//     userIds.length
//       ? prisma.amigoUsers.findMany({ where: { id: { in: userIds } }, select: CLOS_USER_SELECT })
//       : [],
//     planIds.length
//       ? prisma.amigoChitPlan.findMany({
//           where: { id: { in: planIds } },
//           select: { id: true, planName: true, metalType: true, purity: true },
//         })
//       : [],
//   ]);

//   return {
//     orderMap,
//     userMap: new Map(users.map((u) => [u.id, u])),
//     planMap: new Map(plans.map((p) => [p.id, p])),
//   };
// };

// const closShape = (r, ctx) => {
//   const o = ctx.orderMap.get(r.orderId);
//   const uid = r.customerId ?? o?.userId ?? null;
//   const u = uid ? ctx.userMap.get(uid) : null;
//   const plan = o ? ctx.planMap.get(o.schemeId) : null;

//   const paid = closNum(r.paidAmount);
//   const closing = closNum(r.closingAmount);
//   const renewals = closList(r.renewalIds);

//   return {
//     id: r.id,
//     refNo: r.refNo || "",
//     orderId: r.orderId,
//     passbookNumber: o?.passbookNumber || "",
//     passbookSeries: o?.passbookSeries ?? null,
//     schemeName: plan?.planName || "",
//     metalType: o?.metalType || plan?.metalType || "",
//     purity: plan?.purity || "",
//     userId: uid,
//     customerId: u?.customerId || "",
//     fullName: u?.fullName || "",
//     phoneNumber: u?.phoneNumber || "",
//     email: u?.email || "",
//     employeeId: r.employeeId ?? null,
//     paidAmount: paid.toFixed(2),
//     closingAmount: closing.toFixed(2),
//     difference: (closing - paid).toFixed(2),
//     status: r.status,
//     statusLabel: closStatusLabel(r.status),
//     summary: r.summary || "",
//     notes: r.notes || "",
//     billNo: r.billNo || "",
//     billDate: r.billDate || "",
//     billBranch: r.billBranch || "",
//     billCreated: r.billCreated || "",
//     salesOrderId: r.salesOrderId ?? null,
//     renewalIds: renewals,
//     renewalCount: renewals.length,
//     applyBenefits: closIsYes(r.applyBenefits),
//     benefitWeight: closNum(r.benefitWeight).toFixed(3),
//     benefitWastageDiscount: closNum(r.benefitWastageDiscount).toFixed(2),
//     benefitsNotes: r.benefitsNotes || "",
//     createdBy: r.createdBy ?? null,
//     isSubadmin: r.isSubadmin ?? null,
//     created: r.created || "",
//   };
// };

// // ═════════════════════════════════════════════════════════════
// // 1) LIST + DASHBOARD
// // ═════════════════════════════════════════════════════════════
// router.post("/chit-closing/list", async (req, res) => {
//   try {
//     const { page = 1, limit = 10, all = false, sortField = "", sortOrder = "" } = req.body;

//     const pageNum = Math.max(1, parseInt(page, 10) || 1);
//     const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
//     const isExportAll = all === true || all === "true";

//     const where = await buildClosingWhere(req.body);

//     const raw = await prisma.amigoChitOrderClosingRequest.findMany({ where });
//     const ctx = await closContext(raw);
//     const rows = raw.map((r) => closShape(r, ctx));

//     // ── dashboard summary over ALL filtered rows ──
//     const sum = {
//       totalRequests: rows.length,
//       pendingRequests: 0,
//       approvedRequests: 0,
//       rejectedRequests: 0,
//       otherRequests: 0,
//       paidAmount: 0,
//       closingAmount: 0,
//       benefitApplied: 0,
//       benefitWeight: 0,
//     };
//     const customers = new Set();

//     rows.forEach((r) => {
//       if (r.status === 0) sum.pendingRequests += 1;
//       else if (r.status === 1) sum.approvedRequests += 1;
//       else if (r.status === 2) sum.rejectedRequests += 1;
//       else sum.otherRequests += 1;

//       sum.paidAmount += Number(r.paidAmount);
//       sum.closingAmount += Number(r.closingAmount);

//       if (r.applyBenefits) {
//         sum.benefitApplied += 1;
//         sum.benefitWeight += Number(r.benefitWeight);
//       }
//       if (r.userId) customers.add(r.userId);
//     });

//     const summary = {
//       ...sum,
//       totalCustomers: customers.size,
//       paidAmount: Number(sum.paidAmount.toFixed(2)),
//       closingAmount: Number(sum.closingAmount.toFixed(2)),
//       difference: Number((sum.closingAmount - sum.paidAmount).toFixed(2)),
//       benefitWeight: Number(sum.benefitWeight.toFixed(3)),
//     };

//     // ── sorting (amounts are text in the DB, so sort here) ──
//     const numeric = { paidAmount: 1, closingAmount: 1, difference: 1, status: 1, id: 1 };
//     const textual = { refNo: 1, customerName: 1, passbookNumber: 1, created: 1, billDate: 1 };
//     const field = numeric[sortField] || textual[sortField] ? sortField : "created";
//     const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;

//     const sortValue = (r) => {
//       if (field === "customerName") return String(r.fullName).toLowerCase();
//       if (numeric[field]) return Number(r[field]) || 0;
//       return String(r[field] || "").toLowerCase();
//     };

//     rows.sort((a, b) => {
//       const va = sortValue(a);
//       const vb = sortValue(b);
//       if (va < vb) return -1 * dir;
//       if (va > vb) return 1 * dir;
//       return b.id - a.id;
//     });

//     const totalCount = rows.length;
//     const data = isExportAll ? rows : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

//     return res.status(200).json({
//       success: true,
//       message: "Fetched successfully",
//       data,
//       totalCount,
//       totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
//       page: pageNum,
//       limit: limitNum,
//       summary,
//     });
//   } catch (err) {
//     console.error("[chit-closing-list]", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });

// const closPayLabel = (m) => CLOS_PAY_LABEL[m] || String(m || "");

// // instalment payments of one chit order: filters + dashboard + paging, all in one place
// const closInstallments = async (orderId, body = {}) => {
//   const {
//     search = "",
//     date_from = "",
//     date_to = "",
//     payment_methods = [],
//     collected_by = [],
//     page = 1,
//     limit = 10,
//     all = false,
//     sortField = "",
//     sortOrder = "",
//   } = body;

//   const txns = await prisma.amigoChitTransaction.findMany({
//     where: { chitOrderId: orderId },
//     select: {
//       id: true, dueDate: true, paidDate: true, amount: true, weight: true,
//       todayRate: true, paymentMethod: true, collectedBy: true,
//     },
//   });

//   const DAY = 86400000;
//   const everything = txns.map((t) => {
//     const due = closYmd(t.dueDate);
//     const paid = closYmd(t.paidDate);
//     let lateDays = 0;
//     if (due && paid) {
//       lateDays = Math.max(0, Math.round((new Date(paid) - new Date(due)) / DAY));
//     }
//     return {
//       id: t.id,
//       dueDate: due,
//       paidDate: paid,
//       amount: closNum(t.amount),
//       weight: closNum(t.weight),
//       todayRate: closNum(t.todayRate),
//       paymentMethod: String(t.paymentMethod ?? ""),
//       paymentLabel: closPayLabel(t.paymentMethod),
//       collectedBy: t.collectedBy || "",
//       lateDays,
//       isLate: lateDays > 0,
//     };
//   });

//   // ── filters ──
//   const methods = closList(payment_methods);
//   const collectors = closList(collected_by).map((c) => c.toLowerCase());
//   const term = String(search || "").trim().toLowerCase();

//   const filtered = everything.filter((t) => {
//     if (methods.length && !methods.includes(t.paymentMethod)) return false;
//     if (collectors.length && !collectors.includes(t.collectedBy.toLowerCase())) return false;
//     if (date_from && (!t.paidDate || t.paidDate < date_from)) return false;
//     if (date_to && (!t.paidDate || t.paidDate > date_to)) return false;
//     if (term) {
//       const hay = [
//         t.collectedBy, t.paymentLabel, t.paymentMethod, t.dueDate, t.paidDate,
//         t.amount.toFixed(2), t.weight.toFixed(3),
//       ].join(" ").toLowerCase();
//       if (!hay.includes(term)) return false;
//     }
//     return true;
//   });

//   // ── dashboard over the FILTERED rows ──
//   const totalAmount = filtered.reduce((a, t) => a + t.amount, 0);
//   const totalWeight = filtered.reduce((a, t) => a + t.weight, 0);
//   const paidDates = filtered.map((t) => t.paidDate).filter(Boolean).sort();
//   const lateCount = filtered.filter((t) => t.isLate).length;

//   const mix = new Map();
//   filtered.forEach((t) => {
//     const m = mix.get(t.paymentMethod) || { value: t.paymentMethod, label: t.paymentLabel || "Unknown", count: 0, amount: 0 };
//     m.count += 1;
//     m.amount += t.amount;
//     mix.set(t.paymentMethod, m);
//   });

//   const summary = {
//     count: filtered.length,
//     amount: Number(totalAmount.toFixed(2)),
//     weight: Number(totalWeight.toFixed(3)),
//     avgRate: totalWeight > 0 ? Number((totalAmount / totalWeight).toFixed(2)) : 0,
//     avgInstalment: filtered.length ? Number((totalAmount / filtered.length).toFixed(2)) : 0,
//     onTimeCount: filtered.length - lateCount,
//     lateCount,
//     firstPaymentAt: paidDates[0] || "",
//     lastPaymentAt: paidDates[paidDates.length - 1] || "",
//     methodMix: [...mix.values()].map((m) => ({ ...m, amount: Number(m.amount.toFixed(2)) })),
//   };

//   // unfiltered totals, used to reconcile with the closing request's paid amount
//   const overall = {
//     count: everything.length,
//     amount: Number(everything.reduce((a, t) => a + t.amount, 0).toFixed(2)),
//   };

//   const filterOptions = {
//     collectors: [...new Set(everything.map((t) => t.collectedBy).filter(Boolean))]
//       .sort((a, b) => a.localeCompare(b))
//       .map((c) => ({ label: c, value: c })),
//   };

//   // ── sorting ──
//   const numeric = { amount: 1, weight: 1, todayRate: 1, id: 1 };
//   const textual = { dueDate: 1, paidDate: 1, paymentMethod: 1, collectedBy: 1 };
//   const field = numeric[sortField] || textual[sortField] ? sortField : "paidDate";
//   const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;
//   const sortValue = (t) =>
//     field === "paymentMethod" ? t.paymentLabel.toLowerCase()
//     : numeric[field] ? t[field]
//     : String(t[field] || "").toLowerCase();

//   filtered.sort((a, b) => {
//     const va = sortValue(a);
//     const vb = sortValue(b);
//     if (va < vb) return -1 * dir;
//     if (va > vb) return 1 * dir;
//     return b.id - a.id;
//   });

//   // ── paging ──
//   const pageNum = Math.max(1, parseInt(page, 10) || 1);
//   const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
//   const isExportAll = all === true || all === "true";
//   const totalCount = filtered.length;
//   const slice = isExportAll ? filtered : filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

//   return {
//     summary,
//     overall,
//     filterOptions,
//     list: slice.map((t) => ({
//       id: t.id,
//       dueDate: t.dueDate,
//       paidDate: t.paidDate,
//       amount: t.amount.toFixed(2),
//       weight: t.weight.toFixed(3),
//       todayRate: t.todayRate.toFixed(2),
//       paymentMethod: t.paymentMethod,
//       paymentLabel: t.paymentLabel,
//       collectedBy: t.collectedBy,
//       lateDays: t.lateDays,
//       isLate: t.isLate,
//     })),
//     totalCount,
//     totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
//     page: pageNum,
//     limit: limitNum,
//   };
// };

// router.post("/chit-closing/detail", async (req, res) => {
//   try {
//     const body = req.body || {};
//     const id = parseInt(body.id ?? body.requestId ?? req.query?.id ?? req.params?.id, 10);

//     if (!Number.isInteger(id) || id <= 0) {
//       console.warn("[chit-closing-detail] invalid id. body:", req.body);
//       return res.status(400).json({ success: false, message: "id is required" });
//     }

//     const raw = await prisma.amigoChitOrderClosingRequest.findUnique({ where: { id } });
//     if (!raw) {
//       return res.status(404).json({ success: false, message: "Closing request not found" });
//     }

//     const ctx = await closContext([raw]);
//     const data = closShape(raw, ctx);
//     const o = ctx.orderMap.get(raw.orderId);

//     const order = o
//       ? {
//           id: o.id,
//           salesPerson: o.salesPerson || "",
//           instalmentAmount: closNum(o.instalmentAmount).toFixed(2),
//           totalPayable: closNum(o.totalPayable).toFixed(2),
//           paymentMethod: closPayLabel(o.paymentMethod),
//           startDate: closYmd(o.date),
//         }
//       : null;

//     const installments = o ? await closInstallments(o.id, body) : null;

//     return res.status(200).json({ success: true, data, order, installments });
//   } catch (err) {
//     console.error("[chit-closing-detail]", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });

const CLOS_STATUS = { 0: "Pending", 1: "Approved", 2: "Rejected" };
const closStatusLabel = (s) => (s === null || s === undefined ? "Unknown" : CLOS_STATUS[s] || `Status ${s}`);

// status may be stored as number or text -> always a number (or null)
const closStatus = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const CLOS_PAY_LABEL = { ZERO: "Manual", ONE: "Automatic", cash: "Cash" };
const CLOS_YES = ["Yes", "yes", "YES", "Y", "y", "1", "true", "True"];
const CLOS_NO = ["No", "no", "NO", "N", "n", "0", "false", "False", ""];

const CLOS_USER_SELECT = {
  id: true,
  customerId: true,
  fullName: true,
  phoneNumber: true,
  email: true,
};

const closList = (v) =>
  (Array.isArray(v) ? v : String(v ?? "").split(","))
    .map((x) => String(x).trim())
    .filter(Boolean);

const closNum = (v) => {
  if (v === null || v === undefined) return 0;
  const n = Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
};

const closIsYes = (v) => CLOS_YES.includes(String(v ?? "").trim());

// text "YYYY-MM-DD..." is sliced as-is (no timezone shift); Date objects use ISO
const closYmd = (d) => {
  if (!d) return "";
  if (typeof d === "string") {
    const m = d.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
};

// matches customer by request.customer_id OR by the chit order's owner
const closCustomerClause = async (userIds) => {
  if (!userIds.length) return { id: -1 }; // matches nothing
  const orders = await prisma.amigoChitOrder.findMany({
    where: { userId: { in: userIds } },
    select: { id: true },
  });
  return {
    OR: [{ customerId: { in: userIds } }, { orderId: { in: orders.map((o) => o.id) } }],
  };
};

const buildClosingWhere = async (body = {}) => {
  const {
    search = "",
    customerIds = [],
    status = [],
    apply_benefits = [],
    scheme_ids = [],
    metal_type = "",
    date_from = "",
    date_to = "",
  } = body;

  const AND = [];

  // customers
  const ids = closList(customerIds).map(Number).filter((n) => n > 0);
  if (ids.length) AND.push(await closCustomerClause(ids));

  // status
  const statuses = closList(status).map(Number).filter((n) => !Number.isNaN(n));
  if (statuses.length) AND.push({ status: { in: statuses } });

  // benefits (only when exactly one of Yes / No is chosen)
  const ab = [...new Set(closList(apply_benefits).map((v) => v.toLowerCase()))];
  if (ab.length === 1) {
    if (ab[0] === "yes") AND.push({ applyBenefits: { in: CLOS_YES } });
    if (ab[0] === "no") {
      AND.push({ OR: [{ applyBenefits: null }, { applyBenefits: { in: CLOS_NO } }] });
    }
  }

  // scheme / metal live on the chit order
  const schemes = closList(scheme_ids).map(Number).filter((n) => n > 0);
  const metals = closList(metal_type).map((m) => m.toLowerCase());
  if (schemes.length || metals.length) {
    const orderWhere = {};
    if (schemes.length) orderWhere.schemeId = { in: schemes };
    if (metals.length) {
      orderWhere.metalType = {
        in: [...new Set(metals.flatMap((m) => [m, m.toUpperCase(), m[0].toUpperCase() + m.slice(1)]))],
      };
    }
    const ords = await prisma.amigoChitOrder.findMany({ where: orderWhere, select: { id: true } });
    AND.push({ orderId: { in: ords.map((o) => o.id) } });
  }

  // search: resolve customers and passbooks first, so it filters before paging
  const term = String(search || "").trim();
  if (term) {
    const [users, orders] = await Promise.all([
      prisma.amigoUsers.findMany({
        where: {
          OR: [
            { fullName: { contains: term, mode: "insensitive" } },
            { phoneNumber: { contains: term, mode: "insensitive" } },
            { email: { contains: term, mode: "insensitive" } },
            { customerId: { contains: term, mode: "insensitive" } },
          ],
        },
        select: { id: true },
      }),
      prisma.amigoChitOrder.findMany({
        where: { passbookNumber: { contains: term, mode: "insensitive" } },
        select: { id: true },
      }),
    ]);

    const OR = [
      { refNo: { contains: term, mode: "insensitive" } },
      { billNo: { contains: term, mode: "insensitive" } },
      { billBranch: { contains: term, mode: "insensitive" } },
      { notes: { contains: term, mode: "insensitive" } },
      { summary: { contains: term, mode: "insensitive" } },
    ];
    if (/^\d{1,9}$/.test(term)) OR.push({ orderId: Number(term) });
    if (users.length) OR.push(await closCustomerClause(users.map((u) => u.id)));
    if (orders.length) OR.push({ orderId: { in: orders.map((o) => o.id) } });
    AND.push({ OR });
  }

  // created is TEXT "YYYY-MM-DD HH:MM:SS"
  if (date_from || date_to) {
    const created = {};
    if (date_from) created.gte = `${date_from} 00:00:00`;
    if (date_to) created.lte = `${date_to} 23:59:59`;
    AND.push({ created });
  }

  return AND.length ? { AND } : {};
};

// loads chit orders, plans and customers for a set of requests
const closContext = async (rows) => {
  const orderIds = [...new Set(rows.map((r) => r.orderId).filter(Boolean))];

  const orders = orderIds.length
    ? await prisma.amigoChitOrder.findMany({
        where: { id: { in: orderIds } },
        select: {
          id: true, userId: true, passbookNumber: true, passbookSeries: true,
          schemeId: true, metalType: true, salesPerson: true, instalmentAmount: true,
          totalPayable: true, paymentMethod: true, date: true,
        },
      })
    : [];
  const orderMap = new Map(orders.map((o) => [o.id, o]));

  const userIds = [
    ...new Set(rows.map((r) => r.customerId ?? orderMap.get(r.orderId)?.userId).filter(Boolean)),
  ];
  const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];

  const [users, plans] = await Promise.all([
    userIds.length
      ? prisma.amigoUsers.findMany({ where: { id: { in: userIds } }, select: CLOS_USER_SELECT })
      : [],
    planIds.length
      ? prisma.amigoChitPlan.findMany({
          where: { id: { in: planIds } },
          select: { id: true, planName: true, metalType: true, purity: true },
        })
      : [],
  ]);

  return {
    orderMap,
    userMap: new Map(users.map((u) => [u.id, u])),
    planMap: new Map(plans.map((p) => [p.id, p])),
  };
};

const closShape = (r, ctx) => {
  const o = ctx.orderMap.get(r.orderId);
  const uid = r.customerId ?? o?.userId ?? null;
  const u = uid ? ctx.userMap.get(uid) : null;
  const plan = o ? ctx.planMap.get(o.schemeId) : null;

  const paid = closNum(r.paidAmount);
  const closing = closNum(r.closingAmount);
  const renewals = closList(r.renewalIds);
  const status = closStatus(r.status);

  return {
    id: r.id,
    refNo: r.refNo || "",
    orderId: r.orderId,
    passbookNumber: o?.passbookNumber || "",
    passbookSeries: o?.passbookSeries ?? null,
    schemeName: plan?.planName || "",
    metalType: o?.metalType || plan?.metalType || "",
    purity: plan?.purity || "",
    userId: uid,
    customerId: u?.customerId || "",
    fullName: u?.fullName || "",
    phoneNumber: u?.phoneNumber || "",
    email: u?.email || "",
    employeeId: r.employeeId ?? null,
    paidAmount: paid.toFixed(2),
    closingAmount: closing.toFixed(2),
    difference: (closing - paid).toFixed(2),
    status,
    statusLabel: closStatusLabel(status),
    summary: r.summary || "",
    notes: r.notes || "",
    billNo: r.billNo || "",
    billDate: r.billDate || "",
    billBranch: r.billBranch || "",
    billCreated: r.billCreated || "",
    salesOrderId: r.salesOrderId ?? null,
    renewalIds: renewals,
    renewalCount: renewals.length,
    applyBenefits: closIsYes(r.applyBenefits),
    benefitWeight: closNum(r.benefitWeight).toFixed(3),
    benefitWastageDiscount: closNum(r.benefitWastageDiscount).toFixed(2),
    benefitsNotes: r.benefitsNotes || "",
    createdBy: r.createdBy ?? null,
    isSubadmin: r.isSubadmin ?? null,
    created: r.created || "",
  };
};

// ═════════════════════════════════════════════════════════════
// 1) LIST + DASHBOARD
// ═════════════════════════════════════════════════════════════
router.post("/chit-closing/list", async (req, res) => {
  try {
    const { page = 1, limit = 10, all = false, sortField = "", sortOrder = "" } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
    const isExportAll = all === true || all === "true";

    const where = await buildClosingWhere(req.body);

    const raw = await prisma.amigoChitOrderClosingRequest.findMany({ where });
    const ctx = await closContext(raw);
    const rows = raw.map((r) => closShape(r, ctx));

    // ── dashboard summary over ALL filtered rows ──
    const sum = {
      totalRequests: rows.length,
      pendingRequests: 0,
      approvedRequests: 0,
      rejectedRequests: 0,
      otherRequests: 0,
      paidAmount: 0,
      closingAmount: 0,
      benefitApplied: 0,
      benefitWeight: 0,
    };
    const customers = new Set();

    rows.forEach((r) => {
      if (r.status === 0) sum.pendingRequests += 1;
      else if (r.status === 1) sum.approvedRequests += 1;
      else if (r.status === 2) sum.rejectedRequests += 1;
      else sum.otherRequests += 1;

      sum.paidAmount += Number(r.paidAmount);
      sum.closingAmount += Number(r.closingAmount);

      if (r.applyBenefits) {
        sum.benefitApplied += 1;
        sum.benefitWeight += Number(r.benefitWeight);
      }
      if (r.userId) customers.add(r.userId);
    });

    const summary = {
      ...sum,
      totalCustomers: customers.size,
      paidAmount: Number(sum.paidAmount.toFixed(2)),
      closingAmount: Number(sum.closingAmount.toFixed(2)),
      difference: Number((sum.closingAmount - sum.paidAmount).toFixed(2)),
      benefitWeight: Number(sum.benefitWeight.toFixed(3)),
    };

    // ── sorting (amounts are text in the DB, so sort here) ──
    const numeric = { paidAmount: 1, closingAmount: 1, difference: 1, status: 1, id: 1 };
    const textual = { refNo: 1, customerName: 1, passbookNumber: 1, created: 1, billDate: 1 };
    const field = numeric[sortField] || textual[sortField] ? sortField : "created";
    const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;

    const sortValue = (r) => {
      if (field === "customerName") return String(r.fullName).toLowerCase();
      if (numeric[field]) return Number(r[field]) || 0;
      return String(r[field] || "").toLowerCase();
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return b.id - a.id;
    });

    const totalCount = rows.length;
    const data = isExportAll ? rows : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      summary,
    });
  } catch (err) {
    console.error("[chit-closing-list]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

const closPayLabel = (m) => CLOS_PAY_LABEL[m] || String(m || "");

// instalment payments of one chit order: filters + dashboard + paging, all in one place
const closInstallments = async (orderId, body = {}) => {
  const {
    search = "",
    date_from = "",
    date_to = "",
    payment_methods = [],
    collected_by = [],
    page = 1,
    limit = 10,
    all = false,
    sortField = "",
    sortOrder = "",
  } = body;

  const txns = await prisma.amigoChitTransaction.findMany({
    where: { chitOrderId: orderId },
    select: {
      id: true, dueDate: true, paidDate: true, amount: true, weight: true,
      todayRate: true, paymentMethod: true, collectedBy: true,
    },
  });

  const DAY = 86400000;
  const everything = txns.map((t) => {
    const due = closYmd(t.dueDate);
    const paid = closYmd(t.paidDate);
    let lateDays = 0;
    if (due && paid) {
      lateDays = Math.max(0, Math.round((new Date(paid) - new Date(due)) / DAY));
    }
    return {
      id: t.id,
      dueDate: due,
      paidDate: paid,
      amount: closNum(t.amount),
      weight: closNum(t.weight),
      todayRate: closNum(t.todayRate),
      paymentMethod: String(t.paymentMethod ?? ""),
      paymentLabel: closPayLabel(t.paymentMethod),
      collectedBy: t.collectedBy || "",
      lateDays,
      isLate: lateDays > 0,
    };
  });

  // ── filters ──
  const methods = closList(payment_methods);
  const collectors = closList(collected_by).map((c) => c.toLowerCase());
  const term = String(search || "").trim().toLowerCase();

  const filtered = everything.filter((t) => {
    if (methods.length && !methods.includes(t.paymentMethod)) return false;
    if (collectors.length && !collectors.includes(t.collectedBy.toLowerCase())) return false;
    if (date_from && (!t.paidDate || t.paidDate < date_from)) return false;
    if (date_to && (!t.paidDate || t.paidDate > date_to)) return false;
    if (term) {
      const hay = [
        t.collectedBy, t.paymentLabel, t.paymentMethod, t.dueDate, t.paidDate,
        t.amount.toFixed(2), t.weight.toFixed(3),
      ].join(" ").toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  // ── dashboard over the FILTERED rows ──
  const totalAmount = filtered.reduce((a, t) => a + t.amount, 0);
  const totalWeight = filtered.reduce((a, t) => a + t.weight, 0);
  const paidDates = filtered.map((t) => t.paidDate).filter(Boolean).sort();
  const lateCount = filtered.filter((t) => t.isLate).length;

  const mix = new Map();
  filtered.forEach((t) => {
    const m = mix.get(t.paymentMethod) || {
      value: t.paymentMethod, label: t.paymentLabel || "Unknown", count: 0, amount: 0,
    };
    m.count += 1;
    m.amount += t.amount;
    mix.set(t.paymentMethod, m);
  });

  const summary = {
    count: filtered.length,
    amount: Number(totalAmount.toFixed(2)),
    weight: Number(totalWeight.toFixed(3)),
    avgRate: totalWeight > 0 ? Number((totalAmount / totalWeight).toFixed(2)) : 0,
    avgInstalment: filtered.length ? Number((totalAmount / filtered.length).toFixed(2)) : 0,
    onTimeCount: filtered.length - lateCount,
    lateCount,
    firstPaymentAt: paidDates[0] || "",
    lastPaymentAt: paidDates[paidDates.length - 1] || "",
    methodMix: [...mix.values()].map((m) => ({ ...m, amount: Number(m.amount.toFixed(2)) })),
  };

  // unfiltered totals, used to reconcile with the closing request's paid amount
  const overall = {
    count: everything.length,
    amount: Number(everything.reduce((a, t) => a + t.amount, 0).toFixed(2)),
  };

  const filterOptions = {
    collectors: [...new Set(everything.map((t) => t.collectedBy).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b))
      .map((c) => ({ label: c, value: c })),
  };

  // ── sorting ──
  const numeric = { amount: 1, weight: 1, todayRate: 1, id: 1 };
  const textual = { dueDate: 1, paidDate: 1, paymentMethod: 1, collectedBy: 1 };
  const field = numeric[sortField] || textual[sortField] ? sortField : "paidDate";
  const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;
  const sortValue = (t) =>
    field === "paymentMethod" ? t.paymentLabel.toLowerCase()
    : numeric[field] ? t[field]
    : String(t[field] || "").toLowerCase();

  filtered.sort((a, b) => {
    const va = sortValue(a);
    const vb = sortValue(b);
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return b.id - a.id;
  });

  // ── paging ──
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
  const isExportAll = all === true || all === "true";
  const totalCount = filtered.length;
  const slice = isExportAll ? filtered : filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return {
    summary,
    overall,
    filterOptions,
    list: slice.map((t) => ({
      id: t.id,
      dueDate: t.dueDate,
      paidDate: t.paidDate,
      amount: t.amount.toFixed(2),
      weight: t.weight.toFixed(3),
      todayRate: t.todayRate.toFixed(2),
      paymentMethod: t.paymentMethod,
      paymentLabel: t.paymentLabel,
      collectedBy: t.collectedBy,
      lateDays: t.lateDays,
      isLate: t.isLate,
    })),
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
    page: pageNum,
    limit: limitNum,
  };
};

// ═════════════════════════════════════════════════════════════
// 2) DETAIL (request + instalment payments)
// ═════════════════════════════════════════════════════════════
router.post("/chit-closing/detail", async (req, res) => {
  try {
    const body = req.body || {};
    const id = parseInt(body.id ?? body.requestId ?? req.query?.id ?? req.params?.id, 10);

    if (!Number.isInteger(id) || id <= 0) {
      console.warn("[chit-closing-detail] invalid id. body:", req.body);
      return res.status(400).json({ success: false, message: "id is required" });
    }

    const raw = await prisma.amigoChitOrderClosingRequest.findUnique({ where: { id } });
    if (!raw) {
      return res.status(404).json({ success: false, message: "Closing request not found" });
    }

    const ctx = await closContext([raw]);
    const data = closShape(raw, ctx);
    const o = ctx.orderMap.get(raw.orderId);

    const order = o
      ? {
          id: o.id,
          salesPerson: o.salesPerson || "",
          instalmentAmount: closNum(o.instalmentAmount).toFixed(2),
          totalPayable: closNum(o.totalPayable).toFixed(2),
          paymentMethod: closPayLabel(o.paymentMethod),
          startDate: closYmd(o.date),
        }
      : null;

    const installments = o ? await closInstallments(o.id, body) : null;

    return res.status(200).json({ success: true, data, order, installments });
  } catch (err) {
    console.error("[chit-closing-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


// ───────────── PAY DUE helpers ─────────────
const pdToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10); // IST

const pdAddMonths = (ymd, n) => {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  const total = m - 1 + n;
  const yy = y + Math.floor(total / 12);
  const mm = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  const dd = Math.min(d, last);
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
};

const pdDaysBetween = (a, b) =>
  Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);

const pdBuildWhere = async (body = {}) => {
  const { customerIds = [], scheme_ids = [], metal_type = "", search = "" } = body;
  const AND = [];

  const ids = closList(customerIds).map(Number).filter((n) => n > 0);
  if (ids.length) AND.push({ userId: { in: ids } });

  const schemes = closList(scheme_ids).map(Number).filter((n) => n > 0);
  if (schemes.length) AND.push({ schemeId: { in: schemes } });

  const metals = closList(metal_type).map((m) => m.toLowerCase());
  if (metals.length) {
    AND.push({
      metalType: {
        in: [...new Set(metals.flatMap((m) => [m, m.toUpperCase(), m[0].toUpperCase() + m.slice(1)]))],
      },
    });
  }

  const term = String(search || "").trim();
  if (term) {
    const users = await prisma.amigoUsers.findMany({
      where: {
        OR: [
          { fullName: { contains: term, mode: "insensitive" } },
          { phoneNumber: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
          { customerId: { contains: term, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });
    const OR = [{ passbookNumber: { contains: term, mode: "insensitive" } }];
    if (users.length) OR.push({ userId: { in: users.map((u) => u.id) } });
    AND.push({ OR });
  }

  return AND.length ? { AND } : {};
};

// one row per active passbook that still has instalments to pay
const pdBuild = async (body = {}) => {
  const today = pdToday();
  const where = await pdBuildWhere(body);

  const orders = await prisma.amigoChitOrder.findMany({
    where,
    select: {
      id: true, userId: true, passbookNumber: true, passbookSeries: true, schemeId: true,
      metalType: true, salesPerson: true, instalmentAmount: true, totalPayable: true,
      paymentMethod: true, date: true,
    },
  });
  if (!orders.length) return [];

  const orderIds = orders.map((o) => o.id);
  const userIds = [...new Set(orders.map((o) => o.userId).filter(Boolean))];
  const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];

  const [txns, closed, users, plans] = await Promise.all([
    prisma.amigoChitTransaction.findMany({
      where: { chitOrderId: { in: orderIds } },
      select: { chitOrderId: true, paidDate: true, amount: true },
    }),
    prisma.amigoChitOrderClosingRequest.findMany({
      where: { orderId: { in: orderIds }, status: 1 },
      select: { orderId: true },
    }),
    userIds.length
      ? prisma.amigoUsers.findMany({
          where: { id: { in: userIds } },
          select: { id: true, customerId: true, fullName: true, phoneNumber: true },
        })
      : [],
    planIds.length
      ? prisma.amigoChitPlan.findMany({
          where: { id: { in: planIds } },
          select: { id: true, planName: true, purity: true },
        })
      : [],
  ]);

  const closedSet = new Set(closed.map((c) => c.orderId));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const planMap = new Map(plans.map((p) => [p.id, p]));

  const paidMap = new Map();
  txns.forEach((t) => {
    const p = paidMap.get(t.chitOrderId) || { count: 0, amount: 0, lastPaid: "" };
    p.count += 1;
    p.amount += closNum(t.amount);
    const pd = closYmd(t.paidDate);
    if (pd && pd > p.lastPaid) p.lastPaid = pd;
    paidMap.set(t.chitOrderId, p);
  });

  const rows = [];
  orders.forEach((o) => {
    if (closedSet.has(o.id)) return;

    const start = closYmd(o.date);
    const inst = closNum(o.instalmentAmount);
    const payable = closNum(o.totalPayable);
    if (!start || inst <= 0) return;

    const totalInstalments = payable > 0 ? Math.max(1, Math.round(payable / inst)) : 0;
    const paid = paidMap.get(o.id) || { count: 0, amount: 0, lastPaid: "" };

    if (totalInstalments && paid.count >= totalInstalments) return; // fully paid

    const nextDue = pdAddMonths(start, paid.count);

    // instalments whose due date has arrived but are not yet paid
    let dueCount = 0;
    const limit = totalInstalments ? totalInstalments - paid.count : 60;
    for (let k = 0; k < limit; k++) {
      if (pdAddMonths(start, paid.count + k) <= today) dueCount += 1;
      else break;
    }

    const overdueDays = nextDue < today ? pdDaysBetween(nextDue, today) : 0;
    const dueStatus = nextDue < today ? "overdue" : nextDue === today ? "today" : "upcoming";

    const u = userMap.get(o.userId);
    const plan = planMap.get(o.schemeId);

    rows.push({
      id: o.id,
      userId: o.userId,
      customerId: u?.customerId || "",
      fullName: u?.fullName || "",
      phoneNumber: u?.phoneNumber || "",
      passbookNumber: o.passbookNumber || "",
      passbookSeries: o.passbookSeries ?? null,
      schemeName: plan?.planName || "",
      metalType: o.metalType || "",
      purity: plan?.purity || "",
      salesPerson: o.salesPerson || "",
      paymentMethod: CLOS_PAY_LABEL[o.paymentMethod] || String(o.paymentMethod || ""),
      startDate: start,
      instalmentAmount: inst.toFixed(2),
      totalInstalments,
      paidCount: paid.count,
      pendingCount: totalInstalments ? totalInstalments - paid.count : null,
      paidAmount: paid.amount.toFixed(2),
      lastPaidDate: paid.lastPaid,
      nextDueDate: nextDue,
      dueCount,
      dueAmount: (dueCount * inst).toFixed(2),
      overdueDays,
      dueStatus,
    });
  });

  return rows;
};

// ═════════════════════════════════════════════════════════════
// PAY DUE: LIST + DASHBOARD
// ═════════════════════════════════════════════════════════════
router.post("/chit-pay-due/list", async (req, res) => {
  try {
    const {
      page = 1, limit = 10, all = false, sortField = "", sortOrder = "",
      due_status = [], date_from = "", date_to = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
    const isExportAll = all === true || all === "true";

    let rows = await pdBuild(req.body);

    // filters that depend on the computed due date
    const statuses = closList(due_status);
    if (statuses.length) rows = rows.filter((r) => statuses.includes(r.dueStatus));
    if (date_from) rows = rows.filter((r) => r.nextDueDate >= date_from);
    if (date_to) rows = rows.filter((r) => r.nextDueDate <= date_to);

    // dashboard over ALL filtered rows
    const sum = {
      totalPassbooks: rows.length,
      overdueCount: 0, todayCount: 0, upcomingCount: 0,
      dueAmount: 0, overdueAmount: 0, instalmentsDue: 0, maxOverdueDays: 0,
    };
    const customers = new Set();

    rows.forEach((r) => {
      if (r.dueStatus === "overdue") {
        sum.overdueCount += 1;
        sum.overdueAmount += Number(r.dueAmount);
        sum.maxOverdueDays = Math.max(sum.maxOverdueDays, r.overdueDays);
      } else if (r.dueStatus === "today") sum.todayCount += 1;
      else sum.upcomingCount += 1;

      sum.dueAmount += Number(r.dueAmount);
      sum.instalmentsDue += r.dueCount;
      if (r.userId) customers.add(r.userId);
    });

    const summary = {
      ...sum,
      totalCustomers: customers.size,
      dueAmount: Number(sum.dueAmount.toFixed(2)),
      overdueAmount: Number(sum.overdueAmount.toFixed(2)),
    };

    // sorting
    const numeric = {
      instalmentAmount: 1, paidCount: 1, dueCount: 1, dueAmount: 1, overdueDays: 1, paidAmount: 1,
    };
    const textual = { customerName: 1, passbookNumber: 1, nextDueDate: 1, lastPaidDate: 1, startDate: 1 };
    const field = numeric[sortField] || textual[sortField] ? sortField : "overdueDays";
    const dir = sortField ? (String(sortOrder).toLowerCase() === "asc" ? 1 : -1) : -1;

    const sortValue = (r) => {
      if (field === "customerName") return String(r.fullName).toLowerCase();
      if (numeric[field]) return Number(r[field]) || 0;
      return String(r[field] || "").toLowerCase();
    };

    rows.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return a.id - b.id;
    });

    const totalCount = rows.length;
    const data = isExportAll ? rows : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
      summary,
      today: pdToday(),
    });
  } catch (err) {
    console.error("[chit-pay-due-list]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// PAY DUE: DETAIL (one passbook = one chit order)
// ═════════════════════════════════════════════════════════════
router.post("/chit-pay-due/detail", async (req, res) => {
  try {
    const body = req.body || {};
    const id = parseInt(body.id ?? body.orderId ?? req.query?.id ?? req.params?.id, 10);

    if (!Number.isInteger(id) || id <= 0) {
      console.warn("[chit-pay-due-detail] invalid id. body:", req.body);
      return res.status(400).json({ success: false, message: "id is required" });
    }

    const {
      search = "", status = [], payment_methods = [], date_from = "", date_to = "",
      page = 1, limit = 10, all = false, sortField = "", sortOrder = "",
    } = body;

    const o = await prisma.amigoChitOrder.findUnique({
      where: { id },
      select: {
        id: true, userId: true, passbookNumber: true, passbookSeries: true, schemeId: true,
        metalType: true, salesPerson: true, instalmentAmount: true, totalPayable: true,
        paymentMethod: true, date: true,
      },
    });
    if (!o) {
      return res.status(404).json({ success: false, message: "Passbook not found" });
    }

    const [user, plan, txns, closing] = await Promise.all([
      o.userId
        ? prisma.amigoUsers.findUnique({ where: { id: o.userId }, select: CLOS_USER_SELECT })
        : null,
      o.schemeId
        ? prisma.amigoChitPlan.findUnique({
            where: { id: o.schemeId },
            select: { id: true, planName: true, metalType: true, purity: true },
          })
        : null,
      prisma.amigoChitTransaction.findMany({
        where: { chitOrderId: o.id },
        orderBy: [{ paidDate: "asc" }, { id: "asc" }],
        select: {
          id: true, paidDate: true, amount: true, weight: true,
          todayRate: true, paymentMethod: true, collectedBy: true,
        },
      }),
      prisma.amigoChitOrderClosingRequest.findFirst({
        where: { orderId: o.id },
        orderBy: { id: "desc" },
        select: { id: true, refNo: true, status: true },
      }),
    ]);

    const today = pdToday();
    const start = closYmd(o.date);
    const inst = closNum(o.instalmentAmount);
    const payable = closNum(o.totalPayable);
    const totalInstalments = inst > 0 && payable > 0 ? Math.max(1, Math.round(payable / inst)) : 0;
    const scheduleLength = Math.max(totalInstalments || txns.length + 1, txns.length);

    // ── full schedule: nth instalment is matched with the nth payment ──
    const schedule = [];
    for (let k = 0; k < scheduleLength; k++) {
      const due = start ? pdAddMonths(start, k) : "";
      const t = txns[k];
      let rowStatus;
      let lateDays = 0;

      if (t) {
        const paidDate = closYmd(t.paidDate);
        if (due && paidDate) lateDays = Math.max(0, pdDaysBetween(due, paidDate));
        rowStatus = "paid";
        schedule.push({
          index: k + 1,
          dueDate: due,
          status: rowStatus,
          paidDate,
          amount: closNum(t.amount),
          weight: closNum(t.weight),
          todayRate: closNum(t.todayRate),
          paymentMethod: String(t.paymentMethod ?? ""),
          paymentLabel: CLOS_PAY_LABEL[t.paymentMethod] || String(t.paymentMethod || ""),
          collectedBy: t.collectedBy || "",
          lateDays,
          isLate: lateDays > 0,
          overdueDays: 0,
        });
      } else {
        rowStatus = !due ? "upcoming" : due < today ? "overdue" : due === today ? "today" : "upcoming";
        schedule.push({
          index: k + 1,
          dueDate: due,
          status: rowStatus,
          paidDate: "",
          amount: 0,
          weight: 0,
          todayRate: 0,
          paymentMethod: "",
          paymentLabel: "",
          collectedBy: "",
          lateDays: 0,
          isLate: false,
          overdueDays: rowStatus === "overdue" ? pdDaysBetween(due, today) : 0,
        });
      }
    }

    // ── dashboard over the WHOLE passbook (not filtered) ──
    const paidRows = schedule.filter((r) => r.status === "paid");
    const unpaidRows = schedule.filter((r) => r.status !== "paid");
    const paidAmount = paidRows.reduce((a, r) => a + r.amount, 0);
    const paidWeight = paidRows.reduce((a, r) => a + r.weight, 0);
    const dueRows = unpaidRows.filter((r) => r.status === "overdue" || r.status === "today");
    const overdueRows = unpaidRows.filter((r) => r.status === "overdue");
    const nextRow = unpaidRows[0] || null;
    const lateCount = paidRows.filter((r) => r.isLate).length;
    const paidDates = paidRows.map((r) => r.paidDate).filter(Boolean).sort();

    const summary = {
      totalInstalments,
      paidCount: paidRows.length,
      pendingCount: totalInstalments ? Math.max(0, totalInstalments - paidRows.length) : null,
      completion: totalInstalments
        ? Number(Math.min(100, (paidRows.length / totalInstalments) * 100).toFixed(1))
        : 0,
      instalmentAmount: Number(inst.toFixed(2)),
      totalPayable: Number(payable.toFixed(2)),
      paidAmount: Number(paidAmount.toFixed(2)),
      remainingAmount: Number(Math.max(0, payable - paidAmount).toFixed(2)),
      paidWeight: Number(paidWeight.toFixed(3)),
      avgRate: paidWeight > 0 ? Number((paidAmount / paidWeight).toFixed(2)) : 0,
      dueCount: dueRows.length,
      dueAmount: Number((dueRows.length * inst).toFixed(2)),
      overdueCount: overdueRows.length,
      overdueAmount: Number((overdueRows.length * inst).toFixed(2)),
      maxOverdueDays: overdueRows.length ? Math.max(...overdueRows.map((r) => r.overdueDays)) : 0,
      nextDueDate: nextRow?.dueDate || "",
      nextDueStatus: nextRow?.status || "",
      onTimeCount: paidRows.length - lateCount,
      lateCount,
      firstPaidDate: paidDates[0] || "",
      lastPaidDate: paidDates[paidDates.length - 1] || "",
      isCompleted: Boolean(totalInstalments) && paidRows.length >= totalInstalments,
    };

    // ── filters (table only) ──
    const statuses = closList(status);
    const methods = closList(payment_methods);
    const term = String(search || "").trim().toLowerCase();

    let list = schedule.filter((r) => {
      if (statuses.length && !statuses.includes(r.status)) return false;
      if (methods.length && !methods.includes(r.paymentMethod)) return false;
      if (date_from && (!r.dueDate || r.dueDate < date_from)) return false;
      if (date_to && (!r.dueDate || r.dueDate > date_to)) return false;
      if (term) {
        const hay = [
          r.index, r.dueDate, r.paidDate, r.collectedBy, r.paymentLabel, r.status,
          r.amount ? r.amount.toFixed(2) : "",
        ].join(" ").toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    // ── sorting ──
    const statusRank = { overdue: 0, today: 1, upcoming: 2, paid: 3 };
    const numeric = { index: 1, amount: 1, weight: 1, todayRate: 1, lateDays: 1 };
    const textual = { dueDate: 1, paidDate: 1, collectedBy: 1, paymentMethod: 1, status: 1 };
    const field = numeric[sortField] || textual[sortField] ? sortField : "index";
    const dir = sortField ? (String(sortOrder).toLowerCase() === "desc" ? -1 : 1) : 1;

    const sortValue = (r) => {
      if (field === "status") return statusRank[r.status];
      if (field === "paymentMethod") return r.paymentLabel.toLowerCase();
      if (numeric[field]) return r[field];
      return String(r[field] || "").toLowerCase();
    };

    list.sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return a.index - b.index;
    });

    // ── paging ──
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 10));
    const isExportAll = all === true || all === "true";
    const totalCount = list.length;
    const slice = isExportAll ? list : list.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    const methodOptions = [...new Map(
      txns.map((t) => [
        String(t.paymentMethod ?? ""),
        CLOS_PAY_LABEL[t.paymentMethod] || String(t.paymentMethod || ""),
      ])
    ).entries()]
      .filter(([v]) => v)
      .map(([value, label]) => ({ value, label }));

    return res.status(200).json({
      success: true,
      today,
      passbook: {
        id: o.id,
        userId: o.userId,
        customerId: user?.customerId || "",
        fullName: user?.fullName || "",
        phoneNumber: user?.phoneNumber || "",
        email: user?.email || "",
        passbookNumber: o.passbookNumber || "",
        passbookSeries: o.passbookSeries ?? null,
        schemeName: plan?.planName || "",
        metalType: o.metalType || plan?.metalType || "",
        purity: plan?.purity || "",
        salesPerson: o.salesPerson || "",
        paymentMethod: CLOS_PAY_LABEL[o.paymentMethod] || String(o.paymentMethod || ""),
        startDate: start,
      },
      closingRequest: closing
        ? {
            id: closing.id,
            refNo: closing.refNo || `#${closing.id}`,
            status: closing.status,
            statusLabel: closStatusLabel(closing.status),
          }
        : null,
      summary,
      filterOptions: { methods: methodOptions },
      data: slice.map((r) => ({
        ...r,
        amount: r.amount.toFixed(2),
        weight: r.weight.toFixed(3),
        todayRate: r.todayRate.toFixed(2),
        expectedAmount: inst.toFixed(2),
      })),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[chit-pay-due-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ═════════════════════════════════════════════════════════════
// REWARD REPORT — DATE HELPERS (IST, NO EXTERNAL PACKAGE)
// ═════════════════════════════════════════════════════════════


// ═════════════════════════════════════════════════════════════
// FILTER REWARD EVENTS
// ═════════════════════════════════════════════════════════════

const rwFilterEvents = (rows, body = {}) => {
  let filtered = rows;

  const statuses = rwList(body.status).map((s) =>
    String(s).toLowerCase()
  );

  const types = rwList(body.reward_types).map((s) =>
    String(s).toUpperCase()
  );

  if (statuses.length) {
    filtered = filtered.filter((r) =>
      statuses.includes(String(r.status || "").toLowerCase())
    );
  }

  if (types.length) {
    filtered = filtered.filter((r) =>
      types.includes(String(r.rewardType || "").toUpperCase())
    );
  }

  return filtered;
};

// ═════════════════════════════════════════════════════════════
// GROUP REWARD EVENTS BY CUSTOMER
// One customer = one row
// ═════════════════════════════════════════════════════════════

const rwGroupByCustomer = (events) => {
  const customerMap = new Map();

  for (const event of events) {
    if (!event.userId) continue;

    let customer = customerMap.get(event.userId);

    if (!customer) {
      customer = {
        key: `customer-${event.userId}`,
        userId: event.userId,
        customerId: event.customerId || "",
        fullName: event.fullName || "",
        phoneNumber: event.phoneNumber || "",

        totalRewards: 0,
        totalValue: 0,

        lastRewardDate: "",
        bySource: {
          spin: { count: 0, value: 0 },
          scratch: { count: 0, value: 0 },
          contest: { count: 0, value: 0 },
          referral: { count: 0, value: 0 },
        },
      };

      customerMap.set(event.userId, customer);
    }

    const value = Number(event.rewardValue) || 0;
    const source = event.source;

    customer.totalRewards += 1;
    customer.totalValue += value;

    if (customer.bySource[source]) {
      customer.bySource[source].count += 1;
      customer.bySource[source].value += value;
    }

    // Dates are normalized as YYYY-MM-DD by rwBuild.
    if (
      event.date &&
      (!customer.lastRewardDate ||
        event.date > customer.lastRewardDate)
    ) {
      customer.lastRewardDate = event.date;
    }
  }

  return Array.from(customerMap.values()).map((customer) => {
    customer.totalValue = Number(
      customer.totalValue.toFixed(2)
    );

    Object.values(customer.bySource).forEach((source) => {
      source.value = Number(source.value.toFixed(2));
    });

    return customer;
  });
};

// ═════════════════════════════════════════════════════════════
// CUSTOMER REPORT SORTING
// ═════════════════════════════════════════════════════════════

const rwSortCustomers = (rows, sortField, sortOrder) => {
  const allowedFields = [
    "customerName",
    "fullName",
    "customerId",
    "phoneNumber",
    "totalRewards",
    "totalValue",
    "lastRewardDate",
  ];

  const field = allowedFields.includes(sortField)
    ? sortField
    : "lastRewardDate";

  const direction =
    String(sortOrder).toLowerCase() === "asc" ? 1 : -1;

  return rows.sort((a, b) => {
    let av;
    let bv;

    if (field === "customerName" || field === "fullName") {
      av = String(a.fullName || "").toLowerCase();
      bv = String(b.fullName || "").toLowerCase();
    } else if (
      field === "totalRewards" ||
      field === "totalValue"
    ) {
      av = Number(a[field]) || 0;
      bv = Number(b[field]) || 0;
    } else {
      av = String(a[field] || "").toLowerCase();
      bv = String(b[field] || "").toLowerCase();
    }

    if (av < bv) return -1 * direction;
    if (av > bv) return 1 * direction;

    return Number(a.userId) - Number(b.userId);
  });
};


const rwParseDate = (value) => {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const str = String(value).trim();

  if (!str) return null;

  let date;

  // Date-only value: interpret as IST midnight.
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    date = new Date(`${str}T00:00:00+05:30`);
  }
  // Datetime without timezone: interpret as IST.
  else if (
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) &&
    !/(Z|[+-]\d{2}:\d{2})$/i.test(str)
  ) {
    date = new Date(`${str.replace(" ", "T")}+05:30`);
  }
  // ISO timestamp with timezone or other valid date string.
  else {
    date = new Date(str);
  }

  return Number.isNaN(date.getTime()) ? null : date;
};

const rwIstRange = (fromDate, toDate) => {
  const range = {};

  if (fromDate) {
    range.gte = new Date(`${fromDate}T00:00:00+05:30`);
  }

  if (toDate) {
    range.lte = new Date(`${toDate}T23:59:59.999+05:30`);
  }

  return Object.keys(range).length ? range : undefined;
};

const rwYmd = (value) => {
  const date = rwParseDate(value);

  if (!date) return "";

  // Convert UTC instant to IST by adding 5 hours 30 minutes.
  const ist = new Date(date.getTime() + 330 * 60 * 1000);

  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const rwList = (value) =>
  Array.isArray(value) ? value : value ? [value] : [];

const RW_SOURCES = ["spin", "scratch", "contest", "referral"];

const rwGetModel = (...names) => {
  for (const name of names) {
    if (prisma[name]) return prisma[name];
  }

  throw new Error(
    `Prisma model not found. Checked: ${names.join(", ")}`
  );
};

// ═════════════════════════════════════════════════════════════
// CUSTOMER FILTERS
// ═════════════════════════════════════════════════════════════

const rwUserIdsFromFilters = async ({
  customerIds = [],
  search = "",
}) => {
  const ids = rwList(customerIds)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  const term = String(search || "").trim();

  let searchIds = null;

  if (term) {
    const users = await prisma.amigoUsers.findMany({
      where: {
        OR: [
          { fullName: { contains: term, mode: "insensitive" } },
          { phoneNumber: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
          { customerId: { contains: term, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    searchIds = users.map((user) => user.id);
  }

  return { ids, searchIds, term };
};

const rwUserWhere = (filters) => {
  const AND = [];

  if (filters.ids.length) {
    AND.push({
      userId: { in: filters.ids },
    });
  }

  if (filters.searchIds !== null) {
    AND.push({
      userId: {
        in: filters.searchIds.length ? filters.searchIds : [-1],
      },
    });
  }

  return AND;
};

// ═════════════════════════════════════════════════════════════
// VALUE HELPERS
// ═════════════════════════════════════════════════════════════

const rwNumber = (...values) => {
  for (const value of values) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      continue;
    }

    const number = Number(value);

    if (Number.isFinite(number)) {
      return number;
    }
  }

  return 0;
};

const rwSnapshotValue = (snapshot, keys = []) => {
  if (!snapshot || typeof snapshot !== "object") {
    return undefined;
  }

  for (const key of keys) {
    if (
      snapshot[key] !== undefined &&
      snapshot[key] !== null
    ) {
      return snapshot[key];
    }
  }

  return undefined;
};

// ═════════════════════════════════════════════════════════════
// SPIN WHEEL
// amigo_spin_result
// amigo_spin_slot
// amigo_spin_wheel
// ═════════════════════════════════════════════════════════════

const rwFromSpin = async (f, range) => {
  const where = {
    AND: rwUserWhere(f),
    ...(range && { createdAt: range }),
  };

  const results = await prisma.amigoSpinResult.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      wheelId: true,
      slotId: true,
      rewardType: true,
      snapshot: true,
      createdAt: true,
    },
  });

  if (!results.length) return [];

  const slotIds = [
    ...new Set(
      results.map((r) => r.slotId).filter(Boolean)
    ),
  ];

  const wheelIds = [
    ...new Set(
      results.map((r) => r.wheelId).filter(Boolean)
    ),
  ];

  const [slots, wheels] = await Promise.all([
    slotIds.length
      ? rwGetModel("amigoSpinSlot").findMany({
          where: { id: { in: slotIds } },
        })
      : [],

    wheelIds.length
      ? prisma.amigoSpinWheel.findMany({
          where: { id: { in: wheelIds } },
          select: {
            id: true,
            name: true,
          },
        })
      : [],
  ]);

  const slotMap = new Map(
    slots.map((s) => [s.id, s])
  );

  const wheelMap = new Map(
    wheels.map((w) => [w.id, w])
  );

  return results.map((r) => {
    const slot = slotMap.get(r.slotId);
    const snapshot = r.snapshot || {};

    return {
      key: `spin-${r.id}`,
      source: "spin",
      sourceLabel: "Spin Wheel",
      userId: r.userId,

      campaign: wheelMap.get(r.wheelId)?.name || "",

      rewardName:
        slot?.label ||
        rwSnapshotValue(snapshot, [
          "label",
          "rewardName",
          "name",
        ]) ||
        "Spin Reward",

      rewardType:
        r.rewardType ||
        slot?.slotType ||
        rwSnapshotValue(snapshot, [
          "rewardType",
          "slotType",
        ]) ||
        "",

      rewardValue: rwNumber(
        rwSnapshotValue(snapshot, [
          "amount",
          "rewardValue",
          "value",
        ]),
        slot?.amount
      ),

      status: "won",
      date: r.createdAt,
      refId: r.id,
    };
  });
};

// ═════════════════════════════════════════════════════════════
// SCRATCH CARD
// amigo_user_scratch_cards
// amigo_scratch_cards
// ═════════════════════════════════════════════════════════════

const rwFromScratch = async (f, range) => {
  const where = {
    AND: rwUserWhere(f),
    ...(range && { createdAt: range }),
  };

  const claims = await rwGetModel(
    "amigoUserScratchCards",
    "amigoUserScratchCard"
  ).findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      scratchCardId: true,
      spinResultId: true,
      snapshot: true,
      status: true,
      scratchedAt: true,
      createdAt: true,
    },
  });

  if (!claims.length) return [];

  const cardIds = [
    ...new Set(
      claims
        .map((c) => c.scratchCardId)
        .filter((id) => id !== null && id !== undefined)
    ),
  ];

  const cards = cardIds.length
    ? await rwGetModel("amigoScratchCard").findMany({
        where: {
          id: { in: cardIds },
        },
        select: {
          id: true,
          name: true,
          scratchType: true,
          amount: true,
          amountType: true,
          maxAmountCap: true,
        },
      })
    : [];

  const cardMap = new Map(
    cards.map((c) => [c.id, c])
  );

  return claims.map((c) => {
    const card = cardMap.get(c.scratchCardId);

    const snapshot =
      c.snapshot && typeof c.snapshot === "object"
        ? c.snapshot
        : {};

    return {
      key: `scratch-${c.id}`,
      source: "scratch",
      sourceLabel: "Scratch Card",
      userId: c.userId,

      campaign: card?.name || "Scratch Card",

      rewardName:
        rwSnapshotValue(snapshot, [
          "rewardName",
          "name",
          "label",
        ]) ||
        card?.name ||
        "Scratch Reward",

      rewardType:
        rwSnapshotValue(snapshot, [
          "scratchType",
          "rewardType",
        ]) ||
        card?.scratchType ||
        "",

      rewardValue: rwNumber(
        rwSnapshotValue(snapshot, [
          "amount",
          "rewardValue",
          "value",
        ]),
        card?.amount
      ),

      status: String(c.status || "claimed").toLowerCase(),

      date: c.scratchedAt || c.createdAt,
      refId: c.id,
    };
  });
};

// ═════════════════════════════════════════════════════════════
// CONTEST WINNERS
// amigo_contest_winners
// amigo_contests
// ═════════════════════════════════════════════════════════════

const rwFromContest = async (f, range) => {
  const where = {
    AND: rwUserWhere(f),
    ...(range && { createdAt: range }),
  };

  const winners = await rwGetModel(
    "amigoContestWinners",
    "amigoContestWinner"
  ).findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      contestId: true,
      rank: true,
      snapshot: true,
      status: true,
      createdAt: true,
    },
  });

  if (!winners.length) return [];

  const contestIds = [
    ...new Set(
      winners.map((w) => w.contestId)
    ),
  ];

  const contests = await rwGetModel(
    "amigoContests",
    "amigoContest"
  ).findMany({
    where: {
      id: { in: contestIds },
    },
    select: {
      id: true,
      title: true,
      contestType: true,
      rewardType: true,
      rewardAmount: true,
      giftTitle: true,
    },
  });

  const contestMap = new Map(
    contests.map((c) => [c.id, c])
  );

  return winners.map((w) => {
    const contest = contestMap.get(w.contestId);
    const snapshot = w.snapshot || {};

    return {
      key: `contest-${w.id}`,
      source: "contest",
      sourceLabel: "Contest",
      userId: w.userId,

      campaign: contest?.title || "",

      rewardName:
        rwSnapshotValue(snapshot, [
          "rewardName",
          "giftTitle",
          "name",
        ]) ||
        contest?.giftTitle ||
        contest?.title ||
        "Contest Reward",

      rewardType:
        rwSnapshotValue(snapshot, [
          "rewardType",
          "type",
        ]) ||
        contest?.rewardType ||
        contest?.contestType ||
        "",

      rewardValue: rwNumber(
        rwSnapshotValue(snapshot, [
          "rewardAmount",
          "amount",
          "value",
        ]),
        contest?.rewardAmount
      ),

      status: String(w.status || "winner").toLowerCase(),

      rank: w.rank,
      date: w.createdAt,
      refId: w.id,
    };
  });
};

// ═════════════════════════════════════════════════════════════
// REFERRAL BONUS
// amigo_referral_bonus
// date is VARCHAR, so filter after fetching.
// ═════════════════════════════════════════════════════════════

const rwFromReferral = async (f, range) => {
  const where = {
    AND: rwUserWhere(f),
  };

  const rows = await rwGetModel(
    "amigoReferralBonus"
  ).findMany({
    where,
    orderBy: { id: "desc" },
    select: {
      id: true,
      userId: true,
      orderId: true,
      refereeUserId: true,
      refereeOrderId: true,
      gold: true,
      amount: true,
      date: true,
    },
  });

  return rows
    .filter((r) => {
      if (!range) return true;

      const date = rwParseDate(r.date);

      if (!date) return false;

      if (range.gte && date < range.gte) {
        return false;
      }

      if (range.lte && date > range.lte) {
        return false;
      }

      return true;
    })
    .map((r) => ({
      key: `referral-${r.id}`,
      source: "referral",
      sourceLabel: "Referral",
      userId: r.userId,

      campaign: "Referral",

      rewardName: "Referral Bonus",
      rewardType: r.gold ? "GOLD" : "REFERRAL",

      rewardValue: rwNumber(r.amount),

      status: "credited",

      date: r.date,
      refId: r.id,
    }));
};

// ═════════════════════════════════════════════════════════════
// REWARD SOURCE ADAPTERS
// ═════════════════════════════════════════════════════════════

const RW_ADAPTERS = {
  spin: rwFromSpin,
  scratch: rwFromScratch,
  contest: rwFromContest,
  referral: rwFromReferral,
};

// ═════════════════════════════════════════════════════════════
// BUILD ALL REWARD ROWS
// ═════════════════════════════════════════════════════════════

const rwBuild = async (body = {}) => {
  const sources = rwList(body.sources)
    .map((s) => String(s).toLowerCase())
    .filter((s) => RW_SOURCES.includes(s));

  const use = sources.length ? sources : RW_SOURCES;

  const f = await rwUserIdsFromFilters(body);

  const range = rwIstRange(
    body.fromDate,
    body.toDate
  );

  const chunks = await Promise.all(
    use.map((s) => RW_ADAPTERS[s](f, range))
  );

  let rows = chunks.flat();

  if (!rows.length) return [];

  const userIds = [
    ...new Set(
      rows.map((r) => r.userId).filter(Boolean)
    ),
  ];

  const users = userIds.length
    ? await prisma.amigoUsers.findMany({
        where: {
          id: { in: userIds },
        },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
        },
      })
    : [];

  const userMap = new Map(
    users.map((u) => [u.id, u])
  );

  rows = rows.map((r) => {
    const user = userMap.get(r.userId);

    return {
      ...r,
      customerId: user?.customerId || "",
      fullName: user?.fullName || "",
      phoneNumber: user?.phoneNumber || "",
      rewardValue: Number(r.rewardValue || 0).toFixed(2),
      date: rwYmd(r.date),
    };
  });

  // Search customer, reward and campaign.
  if (f.term) {
    const term = f.term.toLowerCase();

    rows = rows.filter((r) =>
      f.searchIds?.includes(r.userId) ||
      [
        r.rewardName,
        r.campaign,
        r.customerId,
        r.fullName,
        r.phoneNumber,
      ].some((value) =>
        String(value || "").toLowerCase().includes(term)
      )
    );
  }

  return rows;
};

// ═════════════════════════════════════════════════════════════
// REWARD REPORT: LIST + DASHBOARD
// ═════════════════════════════════════════════════════════════

// router.post(
//   "/reward-report/list",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const {
//         page = 1,
//         limit = 10,
//         all = false,
//         sortField = "",
//         sortOrder = "",
//         status = [],
//         reward_types = [],
//       } = req.body || {};

//       const pageNum = Math.max(
//         1,
//         parseInt(page, 10) || 1
//       );

//       const limitNum = Math.min(
//         500,
//         Math.max(1, parseInt(limit, 10) || 10)
//       );

//       const isExportAll =
//         all === true || all === "true";

//       let rows = await rwBuild(req.body || {});

//       // STATUS FILTER
//       const statuses = rwList(status).map((s) =>
//         String(s).toLowerCase()
//       );

//       if (statuses.length) {
//         rows = rows.filter((r) =>
//           statuses.includes(r.status)
//         );
//       }

//       // REWARD TYPE FILTER
//       const types = rwList(reward_types).map((s) =>
//         String(s).toUpperCase()
//       );

//       if (types.length) {
//         rows = rows.filter((r) =>
//           types.includes(
//             String(r.rewardType || "").toUpperCase()
//           )
//         );
//       }

//       // DASHBOARD SUMMARY
//       const bySource = {};

//       RW_SOURCES.forEach((source) => {
//         bySource[source] = {
//           count: 0,
//           value: 0,
//         };
//       });

//       const customers = new Set();
//       let totalValue = 0;

//       rows.forEach((r) => {
//         if (!bySource[r.source]) {
//           bySource[r.source] = {
//             count: 0,
//             value: 0,
//           };
//         }

//         const value = Number(r.rewardValue) || 0;

//         bySource[r.source].count += 1;
//         bySource[r.source].value += value;

//         totalValue += value;

//         if (r.userId) {
//           customers.add(r.userId);
//         }
//       });

//       Object.values(bySource).forEach((item) => {
//         item.value = Number(item.value.toFixed(2));
//       });

//       const summary = {
//         totalRewards: rows.length,
//         totalCustomers: customers.size,
//         totalValue: Number(totalValue.toFixed(2)),
//         bySource,
//       };

//       // SORTING
//       const numericFields = [
//         "rewardValue",
//         "rank",
//       ];

//       const textualFields = [
//         "date",
//         "customerName",
//         "fullName",
//         "source",
//         "sourceLabel",
//         "rewardName",
//         "campaign",
//         "status",
//         "rewardType",
//         "customerId",
//       ];

//       const allowedFields = [
//         ...numericFields,
//         ...textualFields,
//       ];

//       const field = allowedFields.includes(sortField)
//         ? sortField
//         : "date";

//       const direction =
//         String(sortOrder).toLowerCase() === "asc"
//           ? 1
//           : -1;

//       const getSortValue = (r) => {
//         if (field === "customerName") {
//           return String(r.fullName || "").toLowerCase();
//         }

//         if (numericFields.includes(field)) {
//           return Number(r[field]) || 0;
//         }

//         return String(r[field] || "").toLowerCase();
//       };

//       rows.sort((a, b) => {
//         const av = getSortValue(a);
//         const bv = getSortValue(b);

//         if (av < bv) return -1 * direction;
//         if (av > bv) return 1 * direction;

//         return String(a.key).localeCompare(String(b.key));
//       });

//       // PAGINATION
//       const totalCount = rows.length;

//       const data = isExportAll
//         ? rows
//         : rows.slice(
//             (pageNum - 1) * limitNum,
//             pageNum * limitNum
//           );

//       const totalPages = Math.max(
//         1,
//         Math.ceil(totalCount / limitNum)
//       );

//       return res.status(200).json({
//         success: true,
//         message: "Fetched successfully",
//         data,
//         totalCount,
//         totalPages,
//         page: pageNum,
//         limit: limitNum,
//         summary,
//         pagination: {
//           page: pageNum,
//           limit: limitNum,
//           totalCount,
//           totalPages,
//         },
//       });
//     } catch (err) {
//       console.error("[reward-report-list]", err);

//       return res.status(500).json({
//         success: false,
//         message: err.message,
//       });
//     }
//   }
// );

router.post(
  "/reward-report/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const body = req.body || {};

      const pageNum = Math.max(
        1,
        parseInt(body.page, 10) || 1
      );

      const limitNum = Math.min(
        500,
        Math.max(1, parseInt(body.limit, 10) || 10)
      );

      const isExportAll =
        body.all === true || body.all === "true";

      // 1. Fetch individual reward transactions.
      let events = await rwBuild(body);

      // 2. Apply event-level filters before grouping.
      events = rwFilterEvents(events, body);

      // 3. Dashboard summary from individual transactions.
      const bySource = {};

      RW_SOURCES.forEach((source) => {
        bySource[source] = {
          count: 0,
          value: 0,
        };
      });

      const customers = new Set();
      let totalValue = 0;

      events.forEach((event) => {
        const value = Number(event.rewardValue) || 0;

        if (bySource[event.source]) {
          bySource[event.source].count += 1;
          bySource[event.source].value += value;
        }

        totalValue += value;

        if (event.userId) {
          customers.add(event.userId);
        }
      });

      Object.values(bySource).forEach((item) => {
        item.value = Number(item.value.toFixed(2));
      });

      const summary = {
        totalRewards: events.length,
        totalCustomers: customers.size,
        totalValue: Number(totalValue.toFixed(2)),
        bySource,
      };

      // 4. Group all transactions by customer.
      let customerRows = rwGroupByCustomer(events);

      // 5. Sort customers.
      customerRows = rwSortCustomers(
        customerRows,
        body.sortField,
        body.sortOrder
      );

      // 6. Paginate customer rows, not reward events.
      const totalCount = customerRows.length;

      const data = isExportAll
        ? customerRows
        : customerRows.slice(
            (pageNum - 1) * limitNum,
            pageNum * limitNum
          );

      const totalPages = Math.max(
        1,
        Math.ceil(totalCount / limitNum)
      );

      return res.status(200).json({
        success: true,
        message: "Customer reward report fetched successfully",

        data,

        totalCount,
        totalPages,
        page: pageNum,
        limit: limitNum,

        summary,

        pagination: {
          page: pageNum,
          limit: limitNum,
          totalCount,
          totalPages,
        },
      });
    } catch (err) {
      console.error("[reward-report-list]", err);

      return res.status(500).json({
        success: false,
        message: err.message,
      });
    }
  }
);


// ═════════════════════════════════════════════════════════════
// REWARD REPORT: CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════

// router.post(
//   "/reward-report/detail",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const body = req.body || {};

//       const userId = parseInt(
//         body.userId ?? body.id,
//         10
//       );

//       if (!Number.isInteger(userId) || userId <= 0) {
//         return res.status(400).json({
//           success: false,
//           message: "userId is required",
//         });
//       }

//       const user = await prisma.amigoUsers.findUnique({
//         where: { id: userId },
//         select: {
//           id: true,
//           customerId: true,
//           fullName: true,
//           phoneNumber: true,
//           email: true,
//         },
//       });

//       if (!user) {
//         return res.status(404).json({
//           success: false,
//           message: "Customer not found",
//         });
//       }

//       const {
//         page = 1,
//         limit = 10,
//         all = false,
//         sources = [],
//         status = [],
//         reward_types = [],
//       } = body;

//       const pageNum = Math.max(
//         1,
//         parseInt(page, 10) || 1
//       );

//       const limitNum = Math.min(
//         500,
//         Math.max(1, parseInt(limit, 10) || 10)
//       );

//       const isExportAll =
//         all === true || all === "true";

//       // BUILD CUSTOMER-SPECIFIC REWARD ROWS
//       let rows = await rwBuild({
//         ...body,
//         customerIds: [userId],
//         search: "",
//         sources,
//       });

//       // STATUS FILTER
//       const statuses = rwList(status).map((s) =>
//         String(s).toLowerCase()
//       );

//       if (statuses.length) {
//         rows = rows.filter((r) =>
//           statuses.includes(r.status)
//         );
//       }

//       // REWARD TYPE FILTER
//       const types = rwList(reward_types).map((s) =>
//         String(s).toUpperCase()
//       );

//       if (types.length) {
//         rows = rows.filter((r) =>
//           types.includes(
//             String(r.rewardType || "").toUpperCase()
//           )
//         );
//       }

//       // NEWEST FIRST
//       rows.sort((a, b) =>
//         String(b.date).localeCompare(String(a.date))
//       );

//       // SUMMARY
//       const summary = {
//         totalRewards: rows.length,

//         totalValue: Number(
//           rows.reduce(
//             (total, r) =>
//               total + (Number(r.rewardValue) || 0),
//             0
//           ).toFixed(2)
//         ),

//         bySource: RW_SOURCES.reduce((acc, source) => {
//           acc[source] = rows.filter(
//             (r) => r.source === source
//           ).length;

//           return acc;
//         }, {}),

//         lastRewardDate: rows[0]?.date || "",
//       };

//       const totalCount = rows.length;

//       const data = isExportAll
//         ? rows
//         : rows.slice(
//             (pageNum - 1) * limitNum,
//             pageNum * limitNum
//           );

//       const totalPages = Math.max(
//         1,
//         Math.ceil(totalCount / limitNum)
//       );

//       return res.status(200).json({
//         success: true,
//         message: "Customer rewards fetched successfully",
//         customer: user,
//         summary,
//         data,
//         totalCount,
//         totalPages,
//         page: pageNum,
//         limit: limitNum,
//         pagination: {
//           page: pageNum,
//           limit: limitNum,
//           totalCount,
//           totalPages,
//         },
//       });
//     } catch (err) {
//       console.error("[reward-report-detail]", err);

//       return res.status(500).json({
//         success: false,
//         message: err.message,
//       });
//     }
//   }
// );

// ═════════════════════════════════════════════════════════════
// REWARD REPORT: CUSTOMER DETAIL
// ═════════════════════════════════════════════════════════════
router.post(
  "/reward-report/detail",
  requireAdminAuth,
  async (req, res) => {
    try {
      const body = req.body || {};

      const userId = Number(body.userId ?? body.id);

      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid userId is required",
        });
      }

      // 1. Fetch customer profile
      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Customer not found",
        });
      }

      const pageNum = Math.max(1, parseInt(body.page, 10) || 1);
      const limitNum = Math.min(500, Math.max(1, parseInt(body.limit, 10) || 10));
      const isExportAll = body.all === true || body.all === "true";

      // 2. Fetch rewards for this customer
      let rows = await rwBuild({
        ...body,
        customerIds: [userId],
        search: "",
      });

      // 3. Apply channel/status/date filters
      rows = rwFilterEvents(rows, body);

      // 4. Sort newest first
      rows.sort((a, b) => {
        const dateCompare = String(b.date || "").localeCompare(String(a.date || ""));
        if (dateCompare !== 0) return dateCompare;
        return String(b.key || "").localeCompare(String(a.key || ""));
      });

      // 5. Customer-specific summary
      const bySource = {
        spin: { count: 0, value: 0 },
        scratch: { count: 0, value: 0 },
        contest: { count: 0, value: 0 },
        referral: { count: 0, value: 0 },
      };

      let totalValue = 0;

      rows.forEach((r) => {
        const value = Number(r.rewardValue) || 0;
        totalValue += value;

        const sourceKey = String(r.source || "").toLowerCase().trim();
        if (!bySource[sourceKey]) {
          bySource[sourceKey] = { count: 0, value: 0 };
        }
        bySource[sourceKey].count += 1;
        bySource[sourceKey].value += value;
      });

      Object.values(bySource).forEach((item) => {
        item.value = Number(item.value.toFixed(2));
      });

      const summary = {
        totalRewards: rows.length,
        totalValue: Number(totalValue.toFixed(2)),
        bySource,
        lastRewardDate: rows[0]?.date || "",
      };

      // 6. Paginate reward transactions
      const totalCount = rows.length;
      const data = isExportAll
        ? rows
        : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

      const totalPages = Math.max(1, Math.ceil(totalCount / limitNum));

      return res.status(200).json({
        success: true,
        message: "Customer reward activities fetched successfully",
        customer: user,
        summary,
        data,
        totalCount,
        totalPages,
        page: pageNum,
        limit: limitNum,
        pagination: {
          page: pageNum,
          limit: limitNum,
          totalCount,
          totalPages,
        },
      });
    } catch (err) {
      console.error("[reward-report-detail]", err);
      return res.status(500).json({
        success: false,
        message: err.message,
      });
    }
  }
);



module.exports = router;