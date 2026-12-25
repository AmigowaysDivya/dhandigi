const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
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
    STATUS: action
  };

  const pushMessage =
    `Order ${orderId} now shows ₹${amount} (${grams} g). Tap to review.`;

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
        BUTTON_SUFFIX: orderId
      },
      applicationType: "customer_application",
      source: "admin_sell_order_update",
      attachments: invoicePdf
        ? [
          {
            filename: `Digigold Sell Update Invoice.pdf`,
            content: invoicePdf,
            contentType: "application/pdf"
          }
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
      title: isGold
        ? "DigiGold Order Updated"
        : "DigiSilver Order Updated",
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
        GOLD_OR_SILVER: metal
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

  const day   = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year  = d.getFullYear();
  let hours   = d.getHours();
  const mins  = String(d.getMinutes()).padStart(2, "0");
  const ampm  = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;

  return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
};

 
// Normalise raw plan status -> live / pending / completed / cancelled
const SUCCESS = ["paid", "success", "approved", "completed"];
const FAILED = ["failed", "rejected"];

const planState = (status) => {
  const s = String(status || "").toLowerCase();
  if (s === "active" || s === "live") return "live";
  if (s === "completed") return "completed";
  if (["cancelled", "canceled", "revoked"].includes(s)) return "cancelled";
  return "pending";
};
const STATE_LABEL = { live: "Live", pending: "Pending", completed: "Completed", cancelled: "Cancelled" };

const RAW_BY_STATE = {
  live: ["active", "live"],
  pending: ["pending", "created", "initiated"],
  completed: ["completed"],
  cancelled: ["cancelled", "canceled", "revoked"],
};

const withCases = (arr) => {
  const set = new Set();
  arr.forEach((v) => {
    const l = String(v).toLowerCase();
    set.add(l);
    set.add(l.toUpperCase());
    set.add(l.charAt(0).toUpperCase() + l.slice(1));
  });
  return Array.from(set);
};

const variantsOf = (value) => {
  const list = Array.isArray(value)
    ? value
    : String(value).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return withCases(list);
};

router.post("/admin-approve-digi-order", async (req, res) => {
  try {
    const { order_id, transaction_id, admin_note } = req.body;

    if (!order_id) {
      return res
        .status(400)
        .json({ success: false, message: "order_id is required" });
    }

    // ── 1. Find order ─────────────────────────────────────────
    const order = await prisma.digigoldOrder.findFirst({
      where: {
        OR: [{ id: Number(order_id) }, { orderNo: String(order_id) }],
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Order not found" });
    }

    // FIX: normalise paymentType — handles "bank transfer" (space) vs "bank_transfer" (underscore)
    const normalisedPaymentType = (order.paymentType || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    const isManual = ["bank_transfer", "manual", "cash"].includes(
      normalisedPaymentType,
    );
    if (!isManual) {
      return res.status(400).json({
        success: false,
        message:
          "Only bank transfer / manual / cash orders can be manually approved",
      });
    }

    // FIX: case-insensitive paid check
    if (
      ["paid", "success", "approved"].includes(
        (order.paymentStatus || "").toLowerCase(),
      )
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Order already approved" });
    }

    const orderTypeLabel = order.orderType === "sip" ? "sip" : "save";

    await prisma.$transaction(async (tx) => {
      // 1. Update DigigoldOrder
      await tx.digigoldOrder.update({
        where: { id: order.id },
        data: {
          paymentStatus: "paid",
          orderStatus: "paid",
          txnId: transaction_id ? String(transaction_id) : null,
          gatewayResponse: admin_note ? String(admin_note) : "Admin approved",
          updatedAt: new Date(),
        },
      });

      // 2. Update DigiTransaction
      await tx.digiTransaction.updateMany({
        where: { orderId: order.id },
        data: {
          paymentStatus: "success",
          txnId: transaction_id ? String(transaction_id) : null,
        },
      });

      // 3. Compute wallet balance
      const walletAgg = await tx.digiWalletTransaction.aggregate({
        where: { userId: order.userId, metalType: order.metalType },
        _sum: { goldGrams: true },
      });
      const newGramBalance =
        Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

      // 4. Create DigiWalletTransaction
      await tx.digiWalletTransaction.create({
        data: {
          userId: order.userId,
          metalType: order.metalType,
          txnType: "wallet_amount",
          creditType: "credit",
          amount: order.amount,
          goldGrams: order.goldGrams,
          goldRate: order.goldRate,
          balanceAfter: newGramBalance,
          interestBaseAfter: newGramBalance,
          orderType: orderTypeLabel,
          refOrderId: order.id,
          transactionId: transaction_id ? String(transaction_id) : null,
          item:
            order.orderType === "sip"
              ? `SIP Installment ${order.sipInstallmentNo}`
              : "Gold Savings",
          status: "success",
          notes: `Admin approved — ${order.orderNo}${admin_note ? ` — ${admin_note}` : ""}`,
        },
      });

      // 5. SIP — update DigigoldSipSubscription
      if (order.orderType === "sip" && order.sipSubscriptionDbId) {
        const sub = await tx.digigoldSipSubscription.findUnique({
          where: { id: order.sipSubscriptionDbId },
        });
        if (sub) {
          const nextDue = new Date();
          const freq = (sub.frequency || "monthly").toLowerCase();
          if (freq === "daily" || freq === "day")
            nextDue.setDate(nextDue.getDate() + 1);
          else if (freq === "weekly" || freq === "week")
            nextDue.setDate(nextDue.getDate() + 7);
          else if (freq === "yearly" || freq === "year")
            nextDue.setFullYear(nextDue.getFullYear() + 1);
          else nextDue.setMonth(nextDue.getMonth() + 1);

          const newPaidCount = (sub.paidInstallments || 0) + 1;
          const isCompleted = newPaidCount >= sub.totalInstallments;

          await tx.digigoldSipSubscription.update({
            where: { id: sub.id },
            data: {
              paidInstallments: newPaidCount,
              totalAmountPaid: { increment: order.totalAmount },
              totalGramsAccumulated: { increment: order.goldGrams },
              lastPaidDate: new Date(),
              nextDueDate: isCompleted ? null : nextDue,
              status: isCompleted ? "completed" : "active",
            },
          });
        }
      }

      // 6. Update AmigoUsers savings summary
      await tx.amigoUsers.update({
        where: { id: order.userId },
        data:
          order.metalType === "silver"
            ? { silverSavings: newGramBalance }
            : { goldSavings: newGramBalance },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Order approved. Wallet credited.",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        order_type: orderTypeLabel,
        metal_type: order.metalType,
        gold_grams: Number(order.goldGrams).toFixed(4),
        amount: Number(order.totalAmount).toFixed(2),
      },
    });
  } catch (err) {
    console.error("[admin-approve-order]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// router.post("/admin-save-order-list", async (req, res) => {
//   try {
//     const {
//       page           = "1",
//       limit          = "10",
//       search         = "",
//       metal_type     = "",
//       payment_type   = "",
//       payment_status = "",
//       date_from      = "",
//       date_to        = "",
//     } = req.body;

//     const pageNum  = Math.max(1, parseInt(page,  10));
//     const limitNum = Math.max(1, parseInt(limit, 10));
//     const skip     = (pageNum - 1) * limitNum;

//     // ── 1. Build where clause ─────────────────────────────────
//     const where = {
//       // FIX: include both "save" and "standard" order types
//       orderType: { in: ["save", "standard"] },
//     };

//     // Metal type
//     if (metal_type) {
//       where.metalType = metal_type.toLowerCase();
//     }

//     // Payment type — supports comma-separated list (e.g. "bank_transfer,manual,cash")
// if (payment_type) {
//   where.paymentType = {
//     in: [
//       "bank_transfer", "Bank_transfer",
//       "bank transfer", "Bank transfer", "Bank Transfer",
//       "manual", "Manual",
//       "cash", "Cash"
//     ]
//   };
// }

//     // Payment status
//     // FIX: "pending" means NOT paid/success — cover all case variants stored in DB
//    // Payment status
// if (payment_status) {
//   if (payment_status.toLowerCase() === "pending") {
//     where.paymentStatus = {
//       notIn: ["paid", "success", "Paid", "Success", "approved", "Approved"],
//     };
//   } else if (payment_status.toLowerCase() === "approved") {
//     // ← FIX: approved tab should match all paid/success/approved variants
//     where.paymentStatus = {
//       in: ["paid", "success", "Paid", "Success", "approved", "Approved"],
//     };
//   } else {
//     where.paymentStatus = payment_status.toLowerCase();
//   }
// }
//     // FIX: when payment_status is "" (all-orders tab) — no filter applied at all ✓

//     // Date range
//     if (date_from || date_to) {
//       where.createdAt = {};
//       if (date_from) where.createdAt.gte = new Date(date_from);
//       if (date_to) {
//         const to = new Date(date_to);
//         to.setHours(23, 59, 59, 999);
//         where.createdAt.lte = to;
//       }
//     }

//     // Search
//     if (search.trim()) {
//       const term = search.trim();
//       where.OR = [
//         { orderNo: { contains: term, mode: "insensitive" } },
//         { txnId:   { contains: term, mode: "insensitive" } },
//         {
//           user: {
//             OR: [
//               { fullName:    { contains: term, mode: "insensitive" } },
//               { phoneNumber: { contains: term, mode: "insensitive" } },
//               { email:       { contains: term, mode: "insensitive" } },
//               { customerId:  { contains: term, mode: "insensitive" } },
//             ],
//           },
//         },
//       ];
//     }

//     // ── 2. Run queries in parallel ────────────────────────────
//     const [orders, totalCount, pendingBankCount] = await Promise.all([

//       prisma.digigoldOrder.findMany({
//         where,
//         skip,
//         take:    limitNum,
//         orderBy: { createdAt: "desc" },
//         include: {
//           user: {
//             select: {
//               id:          true,
//               fullName:    true,
//               phoneNumber: true,
//               email:       true,
//               customerId:  true,
//             },
//           },
//         },
//       }),

//       prisma.digigoldOrder.count({ where }),

//       // FIX: pendingBankCount — match same orderType set as main query + cover all paid variants
//       prisma.digigoldOrder.count({
//         where: {
//           orderType:     { in: ["save", "standard"] }, // was: "save" only — missed "standard"
//           paymentType:   { in: ["bank_transfer", "manual", "cash"] },
//           paymentStatus: {
//             notIn: ["paid", "success", "Paid", "Success", "approved", "Approved"],
//           },
//         },
//       }),
//     ]);

//     // ── 3. Shape response ─────────────────────────────────────
//     const data = orders.map((o) => ({
//       id:                  o.id,
//       orderNo:             o.orderNo             || "",
//       orderType:           o.orderType           || "",
//       metalType:           o.metalType           || "",
//       goldGrams:           o.goldGrams           ? Number(o.goldGrams).toFixed(4)   : "0.0000",
//       goldRate:            o.goldRate            ? Number(o.goldRate).toFixed(2)    : "0.00",
//       amount:              o.amount              ? Number(o.amount).toFixed(2)      : "0.00",
//       totalAmount:         o.totalAmount         ? Number(o.totalAmount).toFixed(2) : "0.00",
//       paymentType:         o.paymentType         || "",
//       paymentStatus:       o.paymentStatus       || "",
//       orderStatus:         o.orderStatus         || "",
//       txnId:               o.txnId               || "",
//       gatewayResponse:     o.gatewayResponse     || "",
//       sipInstallmentNo:    o.sipInstallmentNo    || null,
//       sipSubscriptionDbId: o.sipSubscriptionDbId || null,
//       createdAt:           o.createdAt,
//       updatedAt:           o.updatedAt,
//       user: o.user
//         ? {
//             id:          o.user.id,
//             fullName:    o.user.fullName    || "",
//             phoneNumber: o.user.phoneNumber || "",
//             email:       o.user.email       || "",
//             customerId:  o.user.customerId  || "",
//           }
//         : null,
//     }));

//     return res.status(200).json({
//       success:          true,
//       message:          "Fetched successfully",
//       data,
//       totalCount,
//       totalPages:       Math.ceil(totalCount / limitNum),
//       page:             pageNum,
//       limit:            limitNum,
//       pendingBankCount,
//     });

//   } catch (err) {
//     console.error("[admin-save-order-list]", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });

// ── Sell Order List ───────────────────────────────────────────


// Replace ONLY the existing router.post("/admin-save-order-list") handler with this.
// /admin-save-order-edit and /admin-sip-order-list stay exactly as they are.

const SAVE_PLAN_TYPES = ["save", "standard"]; // shown as "Quick Saving"
const ALL_PLAN_TYPES = ["save", "standard", "sip"];
const PLAN_TO_ORDER_TYPES = {
  save: SAVE_PLAN_TYPES,
  sip: ["sip"],
};
const PAID_STATUSES = ["paid", "success", "Paid", "Success", "approved", "Approved"];

router.post("/admin-save-order-list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      search = "",
      customerIds = [],
      customerPhone = "",
      metal_type = "",
      payment_type = "",
      payment_status = "",
      plan_type = "",
      date_from = "",
      date_to = "",
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    // ── 1. Build where clause ─────────────────────────────────
    // Plan type filter: Quick Saving (save/standard) and/or SIP
    let orderTypes = ALL_PLAN_TYPES;
    if (plan_type) {
      const picked = (Array.isArray(plan_type) ? plan_type : String(plan_type).split(","))
        .map((p) => String(p).trim().toLowerCase())
        .filter(Boolean);
      const mapped = [...new Set(picked.flatMap((p) => PLAN_TO_ORDER_TYPES[p] || []))];
      if (mapped.length) orderTypes = mapped;
    }

    const where = { orderType: { in: orderTypes } };

    // ── Customer Filter ──
    if (customerIds) {
      const rawIds = Array.isArray(customerIds)
        ? customerIds
        : String(customerIds)
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);

      const parsedIds = rawIds
        .map((id) => Number(id))
        .filter((id) => !isNaN(id) && id > 0);

      if (parsedIds.length > 0) {
        where.userId = { in: parsedIds };
      }
    }

    // ── Customer phone number filter (partial match, ignores spaces/+/-) ──
    if (customerPhone && String(customerPhone).trim()) {
      const digits = String(customerPhone).replace(/[^\d]/g, "");
      if (digits) {
        where.user = { phoneNumber: { contains: digits } };
      }
    }

    // ── Metal Filter ──
    if (metal_type) {
      const metals = Array.isArray(metal_type)
        ? metal_type
        : String(metal_type)
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean);

      if (metals.length > 0) {
        const metalVariants = new Set();
        metals.forEach((m) => {
          const lower = m.toLowerCase();
          metalVariants.add(lower);
          metalVariants.add(lower.toUpperCase());
          metalVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1));
        });
        where.metalType = { in: Array.from(metalVariants) };
      }
    }

    // ── Payment Type Filter ──
    if (payment_type) {
      const types = Array.isArray(payment_type)
        ? payment_type
        : String(payment_type)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      if (types.length > 0) {
        const paymentVariants = new Set();
        types.forEach((t) => {
          const lower = t.toLowerCase().trim();
          paymentVariants.add(t);
          paymentVariants.add(lower);
          paymentVariants.add(lower.replace(/_/g, " "));
          paymentVariants.add(lower.replace(/\s+/g, "_"));
          paymentVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1));
          paymentVariants.add(
            lower.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          );
        });

        where.paymentType = { in: Array.from(paymentVariants) };
      }
    }

    // ── Payment Status Filter ──
    if (payment_status) {
      const statuses = Array.isArray(payment_status)
        ? payment_status.map((status) => String(status).toLowerCase().trim()).filter(Boolean)
        : String(payment_status).split(",").map((status) => status.toLowerCase().trim()).filter(Boolean);
      const isMultiSelect = Array.isArray(payment_status) || statuses.length > 1;

      if (!isMultiSelect && statuses[0] === "pending") {
        where.paymentStatus = { notIn: PAID_STATUSES };
      } else if (!isMultiSelect && statuses[0] === "approved") {
        where.paymentStatus = { in: PAID_STATUSES };
      } else {
        const statusVariants = new Set();
        statuses.forEach((status) => {
          const variants = status === "approved"
            ? ["paid", "success", "approved"]
            : [status];
          variants.forEach((value) => {
            statusVariants.add(value);
            statusVariants.add(value.toUpperCase());
            statusVariants.add(value.charAt(0).toUpperCase() + value.slice(1));
          });
        });
        if (statusVariants.size > 0) {
          where.paymentStatus = { in: Array.from(statusVariants) };
        }
      }
    }

    // ── Date Range Filter ──
    if (date_from || date_to) {
      where.createdAt = {};
      if (date_from) {
        const from = new Date(date_from);
        from.setHours(0, 0, 0, 0);
        where.createdAt.gte = from;
      }
      if (date_to) {
        const to = new Date(date_to);
        to.setHours(23, 59, 59, 999);
        where.createdAt.lte = to;
      }
    }

    // ── Search (Order, Txn, or Customer Info) ──
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { orderNo: { contains: term, mode: "insensitive" } },
        { txnId: { contains: term, mode: "insensitive" } },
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
    }

    // ── Sorting ──
    let orderBy = { createdAt: "desc" };
    if (sortField) {
      const order = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      const allowedSortFields = [
        "orderNo",
        "totalAmount",
        "goldRate",
        "goldGrams",
        "createdAt",
      ];
      if (allowedSortFields.includes(sortField)) {
        orderBy = { [sortField]: order };
      }
    }

    // ── 2. Run queries in parallel ────────────────────────────
    const [orders, totalCount, pendingBankCount] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              phoneNumber: true,
              email: true,
              customerId: true,
            },
          },
        },
      }),

      prisma.digigoldOrder.count({ where }),

      // Pending bank/manual/cash orders (SIP included)
      prisma.digigoldOrder.count({
        where: {
          orderType: { in: ALL_PLAN_TYPES },
          paymentType: {
            in: [
              "bank_transfer",
              "Bank_transfer",
              "bank transfer",
              "Bank Transfer",
              "manual",
              "Manual",
              "cash",
              "Cash",
            ],
          },
          paymentStatus: { notIn: PAID_STATUSES },
        },
      }),
    ]);

    // ── 3. Shape response ─────────────────────────────────────
    const data = orders.map((o) => ({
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
      sipInstallmentNo: o.sipInstallmentNo || null,
      sipSubscriptionDbId: o.sipSubscriptionDbId || null,

      user: o.user
        ? {
            id: o.user.id,
            fullName: o.user.fullName || "",
            phoneNumber: o.user.phoneNumber || "",
            email: o.user.email || "",
            customerId: o.user.customerId || "",
          }
        : null,
    }));

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      page: pageNum,
      limit: limitNum,
      pendingBankCount,
    });
  } catch (err) {
    console.error("[admin-save-order-list]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-save-order-edit", async (req, res) => {
  try {
    const {
      order_id,
      payment_status,
      payment_type,
      txn_id,
      metal_type,
      carat_type,
      gold_grams,
      gold_rate,
      amount,
      gst,
      total_amount,
      notes,
    } = req.body;

    if (!order_id)
      return res.status(400).json({ success: false, message: "order_id is required." });

    const order = await prisma.digigoldOrder.findFirst({
      where: {
        id: Number(order_id),
        orderType: { in: ["save", "standard"] },
      },
    });

    if (!order)
      return res.status(404).json({ success: false, message: "Order not found." });

    // ── 2. If carat changed → fetch live rate ─────────────────
    let resolvedGoldRate = gold_rate ? Number(gold_rate) : null;
    let resolvedGoldGrams = gold_grams ? Number(gold_grams) : null;
    let resolvedAmount = amount ? Number(amount) : null;
    let resolvedGst = gst !== undefined ? Number(gst) : null;
    let resolvedTotal = total_amount ? Number(total_amount) : null;

    const caratChanged =
      carat_type && String(carat_type).trim() !== String(order.caratType || "").trim();

    if (caratChanged) {
      try {
        const { getMcxRates } = require("../utils/mcxRates");
        const rates = await getMcxRates({ maxAgeMs: 5 * 60 * 1000 });
        const caratKey = String(carat_type).replace(/[kK]$/, "") + "K";
        const liveRate = rates.gold[caratKey];

        if (!liveRate || liveRate <= 0) {
          return res.status(400).json({
            success: false,
            message: `Live rate unavailable for ${caratKey}. Please try again.`,
          });
        }

        resolvedGoldRate = liveRate;
        const baseAmount = resolvedAmount ?? Number(order.amount ?? 0);
        if (baseAmount > 0 && resolvedGoldRate > 0) {
          resolvedGoldGrams = Number((baseAmount / resolvedGoldRate).toFixed(4));
        }
        if (resolvedGst === null) resolvedGst = Number((baseAmount * 0.03).toFixed(2));
        if (resolvedTotal === null) resolvedTotal = Number((baseAmount + resolvedGst).toFixed(2));
      } catch (rateErr) {
        return res.status(500).json({
          success: false,
          message: "Failed to fetch live rate for new carat. " + rateErr.message,
        });
      }
    }

    // ── 3. Build update payload ───────────────────────────────
    const updateData = { updatedAt: new Date() };

    if (payment_status !== undefined) updateData.paymentStatus = String(payment_status).trim();
    if (payment_type !== undefined)   updateData.paymentType  = String(payment_type).trim();
    if (txn_id !== undefined)         updateData.txnId        = String(txn_id).trim();
    if (metal_type !== undefined)     updateData.metalType    = String(metal_type).trim();
    if (carat_type !== undefined)     updateData.caratType    = String(carat_type).trim();
    if (resolvedGoldRate !== null)    updateData.goldRate     = resolvedGoldRate;
    if (resolvedGoldGrams !== null)   updateData.goldGrams    = resolvedGoldGrams;
    if (resolvedAmount !== null)      updateData.amount       = resolvedAmount;
    if (resolvedGst !== null)         updateData.gst          = resolvedGst;
    if (resolvedTotal !== null)       updateData.totalAmount  = resolvedTotal;
if (notes && String(notes).trim()) {
  updateData.gatewayResponse = JSON.stringify({
    admin_note: String(notes).trim(),
    edited_at: new Date().toISOString(),
    previous_status: order.paymentStatus,
  });
}

    // ── 4. Sync orderStatus ───────────────────────────────────
    const SUCCESS_STATUSES = ["paid", "success", "completed", "approved"];
    if (payment_status) {
      const isPaid = SUCCESS_STATUSES.includes(String(payment_status).toLowerCase().trim());
      updateData.orderStatus = isPaid ? "paid" : String(payment_status).trim();
    }

    // ── 5. Update order ───────────────────────────────────────
    const updated = await prisma.digigoldOrder.update({
      where: { id: order.id },
      data: updateData,
      include: {
        user: {
          select: { id: true, fullName: true, phoneNumber: true, email: true, customerId: true },
        },
      },
    });

    // ── 6. Wallet + DigiTransaction (mirrors app-user-order-payment-status) ──
    const wasAlreadyPaid = SUCCESS_STATUSES.includes(
      String(order.paymentStatus || "").toLowerCase().trim()
    );
    const isNowPaid = SUCCESS_STATUSES.includes(
      String(updateData.paymentStatus || "").toLowerCase().trim()
    );

    if (isNowPaid) {
      try {
        const finalTxnId = updated.txnId || `ADMIN_${updated.orderNo}`;
        const orderTypeLabel = updated.orderType || "save";

        await prisma.$transaction(async (tx) => {
          // ── 6a. DigiTransaction (same as app-user-order-payment-status) ──
          const existingDigiTxn = await tx.digiTransaction.findFirst({
            where: {
              OR: [
                { orderId: updated.id },
                ...(updated.txnId ? [{ txnId: updated.txnId }] : []),
              ],
            },
          });

          if (!existingDigiTxn) {
            await tx.digiTransaction.create({
              data: {
                orderId: updated.id,
                userId: updated.userId,
                orderNo: updated.orderNo,
                metalType: updated.metalType,
                orderType: orderTypeLabel,
                amount: updated.amount,
                gst: updated.gst,
                totalAmount: updated.totalAmount,
                goldRate: updated.goldRate,
                goldGrams: updated.goldGrams,
                paymentType: updated.paymentType || "admin",
                paymentStatus: "success",
                txnId: finalTxnId,
                gatewayName: updated.gatewayName || updated.paymentType || "admin",
                notes: `Admin edit | Order: ${updated.orderNo}${notes ? " | " + notes : ""}`,
                ...(updated.orderType === "sip" && {
                  sipInstNo: updated.sipInstallmentNo,
                }),
              },
            });
          } else {
            // Update existing DigiTransaction to reflect any amount changes
            await tx.digiTransaction.updateMany({
              where: { orderId: updated.id },
              data: {
                amount: updated.amount,
                gst: updated.gst,
                totalAmount: updated.totalAmount,
                goldRate: updated.goldRate,
                goldGrams: updated.goldGrams,
                paymentStatus: "success",
                txnId: finalTxnId,
                updatedAt: new Date(),
              },
            });
          }

          // ── 6b. DigiWalletTransaction ─────────────────────────
          const walletAgg = await tx.digiWalletTransaction.aggregate({
            where: { userId: updated.userId, metalType: updated.metalType },
            _sum: { goldGrams: true, amount: true },
          });

          const existingWalletTxn = await tx.digiWalletTransaction.findFirst({
            where: {
              OR: [
                { refOrderId: updated.id },
                ...(updated.txnId ? [{ transactionId: updated.txnId }] : []),
              ],
            },
          });

          if (!wasAlreadyPaid && !existingWalletTxn) {
            // Fresh credit — order was NOT previously paid
            const newGramBalance =
              Number(walletAgg._sum.goldGrams || 0) + Number(updated.goldGrams || 0);

            await tx.digiWalletTransaction.create({
              data: {
                userId: updated.userId,
                metalType: updated.metalType,
                txnType: "wallet_amount",
                creditType: "credit",
                amount: updated.amount,
                goldGrams: updated.goldGrams,
                goldRate: updated.goldRate,
                balanceAfter: newGramBalance,
                interestBaseAfter: newGramBalance,
                orderType: orderTypeLabel,
                refOrderId: updated.id,
                transactionId: finalTxnId,
                item: "Gold Savings (Admin Approved)",
                status: "success",
                notes: `Admin approved | Order: ${updated.orderNo}${notes ? " | " + notes : ""}`,
              },
            });

            // ── 6c. Update user gold/silver balance ───────────
            await tx.amigoUsers.update({
              where: { id: updated.userId },
              data:
                String(updated.metalType).toLowerCase() === "silver"
                  ? { silverSavings: newGramBalance }
                  : { goldSavings: newGramBalance },
            });

          } else if (wasAlreadyPaid && existingWalletTxn) {
            // Order was already paid — update the existing wallet row if amounts changed
            const gramsChanged =
              Number(updated.goldGrams) !== Number(existingWalletTxn.goldGrams);
            const amountChanged =
              Number(updated.amount) !== Number(existingWalletTxn.amount);

            if (gramsChanged || amountChanged) {
              const gramDiff =
                Number(updated.goldGrams) - Number(existingWalletTxn.goldGrams);

              const currentBalance =
                String(updated.metalType).toLowerCase() === "silver"
                  ? (await tx.amigoUsers.findUnique({ where: { id: updated.userId }, select: { silverSavings: true } }))?.silverSavings
                  : (await tx.amigoUsers.findUnique({ where: { id: updated.userId }, select: { goldSavings: true } }))?.goldSavings;

              const newBalance = Number(currentBalance || 0) + gramDiff;

              await tx.digiWalletTransaction.update({
                where: { id: existingWalletTxn.id },
                data: {
                  amount: updated.amount,
                  goldGrams: updated.goldGrams,
                  goldRate: updated.goldRate,
                  balanceAfter: newBalance,
                  interestBaseAfter: newBalance,
                  transactionId: finalTxnId,
                  notes: `Admin edit | Order: ${updated.orderNo}${notes ? " | " + notes : ""}`,
                },
              });

              await tx.amigoUsers.update({
                where: { id: updated.userId },
                data:
                  String(updated.metalType).toLowerCase() === "silver"
                    ? { silverSavings: newBalance }
                    : { goldSavings: newBalance },
              });
            }
          }
        });
      } catch (walletErr) {
        console.error("[admin-save-order-edit] Wallet/Transaction sync failed:", walletErr.message);
        // Don't fail the response — order is already updated
      }
    }

    return res.status(200).json({
      success: true,
      message: caratChanged
        ? `Order updated with live ${carat_type} rate (₹${resolvedGoldRate}/g).`
        : "Order updated successfully.",
      data: {
        id: updated.id,
        orderNo: updated.orderNo,
        caratType: updated.caratType,
        metalType: updated.metalType,
        goldRate: updated.goldRate,
        goldGrams: updated.goldGrams,
        amount: updated.amount,
        gst: updated.gst,
        totalAmount: updated.totalAmount,
        paymentStatus: updated.paymentStatus,
        paymentType: updated.paymentType,
        orderStatus: updated.orderStatus,
        txnId: updated.txnId,
        updatedAt: updated.updatedAt,
        user: updated.user,
      },
    });
  } catch (err) {
    console.error("[admin-save-order-edit]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


router.post("/admin-sip-order-list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      search = "",
      customerIds = [],
      user_id,
      status = "",
      frequency = "",
      from_date = "",
      to_date = "",
      date_from = "",
      date_to = "",
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    const where = {};

    // customer filter
    const targetCustomers =
      customerIds &&
      (Array.isArray(customerIds) ? customerIds.length > 0 : String(customerIds).trim())
        ? customerIds
        : user_id
          ? [user_id]
          : null;
    if (targetCustomers) {
      const rawIds = Array.isArray(targetCustomers)
        ? targetCustomers
        : String(targetCustomers).split(",").map((id) => id.trim()).filter(Boolean);
      const parsedIds = rawIds.map(Number).filter((id) => !isNaN(id) && id > 0);
      if (parsedIds.length > 0) where.userId = { in: parsedIds };
    }

    // always hide pending plans
    const distinctStatuses = await prisma.digigoldSipSubscription.groupBy({
  by: ["status"],
});
const pendingRaw = distinctStatuses
  .map((r) => r.status)
  .filter((s) => s != null && planState(s) === "pending");

where.status = { notIn: pendingRaw.length ? pendingRaw : ["__none__"] };

// rows with an empty status that planState() treats as pending
if (distinctStatuses.some((r) => r.status == null) && planState(null) === "pending") {
  where.NOT = [{ status: null }];
}
    // status filter (live/active/completed/cancelled/revoked) - "pending" is ignored
    if (status) {
      const list = (Array.isArray(status)
        ? status
        : String(status).split(",")
      )
        .map((s) => String(s).trim().toLowerCase())
        .filter(Boolean)
        .filter((s) => planState(s) !== "pending");

      const raw = [];
      list.forEach((s) => {
        const key = planState(s);
        raw.push(...(RAW_BY_STATE[key] || [s]), s);
      });
      if (raw.length) {
        // keep the pending exclusion and apply the requested statuses
        where.status = {
          in: withCases(raw),
          notIn: where.status.notIn,
        };
      }
    }

    // frequency filter
    if (frequency) {
      const v = variantsOf(frequency);
      if (v.length) where.frequency = { in: v };
    }

    // start date range
    const startDate = from_date || date_from;
    const endDate = to_date || date_to;
    if (startDate || endDate) {
      where.startDate = {};
      if (startDate) {
        const from = new Date(startDate);
        from.setHours(0, 0, 0, 0);
        where.startDate.gte = from;
      }
      if (endDate) {
        const to = new Date(endDate);
        to.setHours(23, 59, 59, 999);
        where.startDate.lte = to;
      }
    }

    // search
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { planName: { contains: term, mode: "insensitive" } },
        { mandateId: { contains: term, mode: "insensitive" } },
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
    }

    // sorting
    let orderBy = { createdAt: "desc" };
    if (sortField) {
      const order = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      const allowed = ["createdAt", "nextDueDate", "totalAmountPaid", "paidInstallments"];
      if (allowed.includes(sortField)) orderBy = { [sortField]: order };
    }

    // one row per plan
    const [subscriptions, totalCount] = await Promise.all([
      prisma.digigoldSipSubscription.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
        include: {
          user: {
            select: { id: true, fullName: true, phoneNumber: true, email: true, customerId: true },
          },
        },
      }),
      prisma.digigoldSipSubscription.count({ where }),
    ]);

    const data = subscriptions.map((sub) => {
      const state = planState(sub.status);
      return {
        subscriptionId: sub.id,
        planName: sub.planName || "SIP Plan",
        metalType: sub.metalType || "",
        caratType: sub.caratType || "",
        frequency: sub.frequency || "",
        status: state, // live | completed | cancelled
        statusLabel: STATE_LABEL[state],
        rawStatus: sub.status || "",

        paidInstallments: sub.paidInstallments ?? 0,
        totalInstallments: sub.totalInstallments ?? null,
        failedInstallments: sub.failedInstallments ?? 0,
        remainingInstallments: sub.totalInstallments
          ? Math.max(0, sub.totalInstallments - (sub.paidInstallments ?? 0))
          : null,

        installmentAmount: sub.amount ? Number(sub.amount).toFixed(2) : "0.00",
        gst: sub.gst ? Number(sub.gst).toFixed(2) : "0.00",
        totalInstallmentAmount: sub.totalAmount ? Number(sub.totalAmount).toFixed(2) : "0.00",
        totalAmountPaid: sub.totalAmountPaid ? Number(sub.totalAmountPaid).toFixed(2) : "0.00",
        totalGramsAccumulated: sub.totalGramsAccumulated
          ? Number(sub.totalGramsAccumulated).toFixed(4)
          : "0.0000",

        startDate: fmt12hr(sub.startDate || sub.createdAt),
        nextDueDate: state === "live" ? fmt12hr(sub.nextDueDate) : "",
        lastPaidDate: fmt12hr(sub.lastPaidDate),
        endDate: fmt12hr(sub.endDate),
        cancelledAt: fmt12hr(sub.cancelledAt || (state === "cancelled" ? sub.updatedAt : null)),
        cancelReason: sub.cancelReason || (state === "cancelled" ? "Reason not recorded" : ""),
        createdAt: fmt12hr(sub.createdAt),
        updatedAt: fmt12hr(sub.updatedAt),

        mandateId: sub.mandateId || "",
        paymentType: sub.paymentType || "",

        user: sub.user
          ? {
              id: sub.user.id,
              customerId: sub.user.customerId || "",
              fullName: sub.user.fullName || "",
              phoneNumber: sub.user.phoneNumber || "",
              email: sub.user.email || "",
            }
          : null,
      };
    });

    return res.status(200).json({
      success: true,
      message: "SIP subscriptions fetched successfully",
      data,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error("[admin-sip-order-list]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


// ── helpers: pull ids out of the PhonePe callback JSON saved in gateway_response ──
const parseJson = (v) => {
  if (!v) return null;
  if (typeof v === "object") return v;
  try {
    const j = JSON.parse(v);
    // some rows store the JSON as a quoted string (double-encoded)
    return typeof j === "string" ? parseJson(j) : j;
  } catch { return null; }
};
// key match ignores case, "_" and "-" so upiTransactionId / upi_transaction_id / UpiTransactionId all match
const norm = (k) => String(k).toLowerCase().replace(/[_-]/g, "");
// depth-first search (objects, arrays and JSON-in-strings) for the first non-empty value under any of `keys`
const findKey = (obj, keys, accept = () => true, depth = 0) => {
  if (!obj || depth > 8) return "";
  const want = keys.map(norm);
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = findKey(item, keys, accept, depth + 1);
      if (hit) return hit;
    }
    return "";
  }
  if (typeof obj !== "object") return "";
  for (const [k, v] of Object.entries(obj)) {
    if (want.includes(norm(k)) && v && typeof v !== "object" && accept(String(v))) return String(v);
  }
  for (const v of Object.values(obj)) {
    let child = v;
    if (typeof v === "string" && /^\s*[{\[]/.test(v)) child = parseJson(v);   // nested JSON string
    if (child && typeof child === "object") {
      const hit = findKey(child, keys, accept, depth + 1);
      if (hit) return hit;
    }
  }
  return "";
};
// Reads the ids from one raw digigold_orders row (SELECT *): dedicated columns first,
// then the saved PhonePe callback JSON in gateway_response.
const pick = (row, names) => {
  const want = names.map(norm);
  for (const [k, v] of Object.entries(row || {})) {
    if (want.includes(norm(k)) && v !== null && v !== undefined && String(v).trim() !== "") return String(v);
  }
  return "";
};
const idsFromRow = (row) => {
  const j = parseJson(row?.gateway_response);
  const fromJson = (keys, accept) => findKey(j, keys, accept);
  const gatewayOrderCol = String(row?.gateway_order_id || "");

  // the successful payment attempt inside the PhonePe callback
  const list = (j?.payload || j)?.paymentDetails;
  const pd = Array.isArray(list)
    ? list.find((d) => String(d?.state).toUpperCase() === "COMPLETED") || list[0] || null
    : null;

 const upiTransactionId =
  pick(row, ["upi_transaction_id", "upi_txn_id"]) ||
  pd?.rail?.upiTransactionId ||
  fromJson(["upiTransactionId", "upiTxnId", "upiTransactionRef"]) ||
  "";

  const utr =
    pick(row, ["utr", "utr_no", "utr_number"]) ||
    pd?.rail?.utr ||
    fromJson(["utr"]) ||
    (/^\d{9,}$/.test(gatewayOrderCol) ? gatewayOrderCol : "");

  const phonepeOrderId =
    (/^OM/i.test(gatewayOrderCol) ? gatewayOrderCol : "") ||
    fromJson(["orderId"], (x) => /^OM/i.test(x)) ||
    "";

  return { upiTransactionId, utr, phonepeOrderId };
};

router.post("/admin-sip-subscription-detail", async (req, res) => {
  try {
  const { subscription_id, page = 1, limit = 20, from_date = "", to_date = "" } = req.body;

    if (!subscription_id)
      return res.status(400).json({ success: false, message: "subscription_id is required." });

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 20);
    const skip = (pageNum - 1) * limitNum;
    const txWhere = {
  sipSubscriptionDbId: Number(subscription_id),
  orderType: { in: ["sip", "SIP", "subscription"] },
};
if (from_date || to_date) {
  txWhere.updatedAt = {};
  if (from_date) txWhere.updatedAt.gte = new Date(`${from_date}T00:00:00+05:30`);
  if (to_date) txWhere.updatedAt.lte = new Date(`${to_date}T23:59:59.999+05:30`);
}

    // ── 1. Get subscription ───────────────────────────────────
    const sub = await prisma.digigoldSipSubscription.findUnique({
      where: { id: Number(subscription_id) },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            email: true,
            customerId: true,
            goldSavings: true,
            silverSavings: true,
          },
        },
      },
    });

    if (!sub)
      return res.status(404).json({ success: false, message: "Subscription not found." });

    // ── 2. Get all installment orders for this subscription ───
      // ── 2. Get all installment orders for this subscription ───
    const [installments, totalInstallmentCount] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where: txWhere,
        orderBy: { sipInstallmentNo: "desc" },
        skip,
        take: limitNum,
      }),
      prisma.digigoldOrder.count({ where: txWhere }),
    ]);


    // ── 3. PhonePe ids ────────────────────────────────────────
    // phonepe_* fields are snake_case in the Prisma model. gateway_response is
    // NOT in the Prisma model, so it is read with a raw query (by order id).
    const allIdRows = await prisma.digigoldOrder.findMany({
      where: { sipSubscriptionDbId: sub.id },
      select: { id: true, phonepe_merchant_subscription_id: true },
      orderBy: { id: "asc" },
    });
    const allIds = allIdRows.map((r) => r.id);
    let rowById = {};
    if (allIds.length) {
      const rows = await prisma.$queryRaw`
        SELECT * FROM digigold_orders WHERE id = ANY(${allIds}::int[])`;
      rowById = Object.fromEntries(rows.map((r) => [Number(r.id), r]));
    }

    const phonepeMerchantSubscriptionId =
      allIdRows.find((r) => r.phonepe_merchant_subscription_id)?.phonepe_merchant_subscription_id ||
      sub.mandateId || "";
    // PhonePe's own subscription id (starts with "OMS...") from the callback payloads
    let phonepeSubscriptionId = "";
    for (const id of allIds) {
      phonepeSubscriptionId = findKey(parseJson(rowById[id]?.gateway_response), ["subscriptionId"], (x) => x.startsWith("OMS"));
      if (phonepeSubscriptionId) break;
    }

    // ── 3b. Shape installments ────────────────────────────────
   // ── 3b. Shape installments ────────────────────────────────
const transactions = installments.map((o) => {
  const { upiTransactionId, utr, phonepeOrderId } = idsFromRow(rowById[o.id]);

  const isPaid = ["paid", "success", "approved", "completed"].includes(
    String(o.paymentStatus || "").toLowerCase()
  );

  return {
    orderId: o.id,
    // PhonePe ids (per installment)
    phonepeMerchantOrderId: o.phonepe_merchant_order_id || "",
    gatewayOrderId: phonepeOrderId,
    upiTransactionId,
    utr,
    orderNo: o.orderNo || "",
    installmentNo: o.sipInstallmentNo || null,
    paymentStatus: o.paymentStatus || "pending",
    orderStatus: o.orderStatus || "",

    // Amounts
    amount: o.amount ? Number(o.amount).toFixed(2) : "0.00",
    gst: o.gst ? Number(o.gst).toFixed(2) : "0.00",
    totalAmount: o.totalAmount ? Number(o.totalAmount).toFixed(2) : "0.00",

    // Metal
    metalType: o.metalType || sub.metalType || "",
    caratType: o.caratType || sub.caratType || "",
    goldGrams: o.goldGrams ? Number(o.goldGrams).toFixed(4) : "0.0000",
    goldRate: o.goldRate ? Number(o.goldRate).toFixed(2) : "0.00",

    // Payment
    txnId: o.txnId || "",
    paymentType: o.paymentType || "",
    gatewayName: o.gatewayName || "",

    // Dates
    paidDate: isPaid ? fmt12hr(o.updatedAt) : "",
    orderDate: fmt12hr(o.orderDate || o.createdAt),
    createdAt: fmt12hr(o.createdAt),
  };
});

    // ── 4. Status summary counts ──────────────────────────────
    const allOrders = await prisma.digigoldOrder.findMany({
      where: { sipSubscriptionDbId: sub.id },
      select: { paymentStatus: true },
    });

    const SUCCESS = ["paid", "success", "approved", "completed"];
    const statusSummary = {
      paid: allOrders.filter((o) =>
        SUCCESS.includes((o.paymentStatus || "").toLowerCase())
      ).length,
      pending: allOrders.filter((o) =>
        !SUCCESS.includes((o.paymentStatus || "").toLowerCase()) &&
        !["failed", "rejected"].includes((o.paymentStatus || "").toLowerCase())
      ).length,
      failed: allOrders.filter((o) =>
        ["failed", "rejected"].includes((o.paymentStatus || "").toLowerCase())
      ).length,
    };
const statusLower = String(sub.status || "").toLowerCase();
const isCancelled = ["cancelled", "revoked"].includes(statusLower);

    // ── 5. Response ───────────────────────────────────────────
    return res.status(200).json({
      success: true,
      message: "Subscription details fetched successfully.",
      data: {
        // Plan overview
        subscriptionId: sub.id,
        planName: sub.planName || "SIP Plan",
        metalType: sub.metalType || "",
        caratType: sub.caratType || "",
        frequency: sub.frequency || "",
        status: sub.status || "pending",
        mandateId: sub.mandateId || "",
        paymentType: sub.paymentType || "",
        phonepeMerchantSubscriptionId,   // SUB_sip_gold_DGSIP-23-... (same for all installments)
        phonepeSubscriptionId,           // OMS... (PhonePe's subscription id)

        // Progress
        paidInstallments: sub.paidInstallments ?? 0,
        totalInstallments: sub.totalInstallments ?? null,
        failedInstallments: sub.failedInstallments ?? 0,
        remainingInstallments: sub.totalInstallments
          ? Math.max(0, sub.totalInstallments - (sub.paidInstallments ?? 0))
          : null,

        // Totals
        installmentAmount: sub.amount ? Number(sub.amount).toFixed(2) : "0.00",
        totalAmountPaid: sub.totalAmountPaid
          ? Number(sub.totalAmountPaid).toFixed(2)
          : "0.00",
        totalGramsAccumulated: sub.totalGramsAccumulated
          ? Number(sub.totalGramsAccumulated).toFixed(4)
          : "0.0000",

        // Current wallet balance
        currentWalletBalance: sub.metalType?.toLowerCase() === "silver"
          ? Number(sub.user?.silverSavings || 0).toFixed(4)
          : Number(sub.user?.goldSavings || 0).toFixed(4),

        // Dates
        startDate: fmt12hr(sub.startDate || sub.createdAt),
        nextDueDate: fmt12hr(sub.nextDueDate),
        lastPaidDate: fmt12hr(sub.lastPaidDate),
        endDate: fmt12hr(sub.endDate),
     cancelledAt: fmt12hr(sub.cancelledAt || (isCancelled ? sub.updatedAt : null)),
cancelReason:
  sub.cancelReason ||
  (statusLower === "revoked"
    ? "Mandate revoked (UPI AutoPay)"
    : isCancelled
      ? "Reason not recorded"
      : ""),


        // Status breakdown
        statusSummary,

        // Customer
        user: sub.user
          ? {
              id: sub.user.id,
              customerId: sub.user.customerId || "",
              fullName: sub.user.fullName || "",
              phoneNumber: sub.user.phoneNumber || "",
              email: sub.user.email || "",
            }
          : null,

        // Installment transactions (paginated)
        transactions,
        totalTransactions: totalInstallmentCount,
        totalPages: Math.ceil(totalInstallmentCount / limitNum),
        page: pageNum,
        limit: limitNum,
      },
    });
  } catch (err) {
    console.error("[admin-sip-subscription-detail]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-sell-order-list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      search = "",
      customerIds = [],
      user_id,
      metal_type = "",
      payment_type = "",
      payment_status = "",
      date_from = "",
      date_to = "",
      sortField = "",
      sortOrder = "",
    } = req.body;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    // ── 1. Build where clause ─────────────────────────────────
    const where = {
      orderType: "sell",
    };

    // ── Customer Filter (Fix: Handles [3, 42, 43], "3,42,43", or user_id) ──
    const targetCustomers =
      customerIds &&
      (Array.isArray(customerIds)
        ? customerIds.length > 0
        : String(customerIds).trim())
        ? customerIds
        : user_id
          ? [user_id]
          : null;

    if (targetCustomers) {
      const rawIds = Array.isArray(targetCustomers)
        ? targetCustomers
        : String(targetCustomers)
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);

      const parsedIds = rawIds
        .map((id) => Number(id))
        .filter((id) => !isNaN(id) && id > 0);

      if (parsedIds.length > 0) {
        where.userId = { in: parsedIds };
      }
    }

    // ── Metal Type Filter (Fix: Handles "gold,silver" or ["gold", "silver"]) ──
    if (metal_type) {
      const metals = Array.isArray(metal_type)
        ? metal_type
        : String(metal_type)
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean);

      if (metals.length > 0) {
        const metalVariants = new Set();
        metals.forEach((m) => {
          const lower = m.toLowerCase().trim();
          metalVariants.add(m.trim());
          metalVariants.add(lower);
          metalVariants.add(lower.toUpperCase()); // "GOLD", "SILVER"
          metalVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1)); // "Gold", "Silver"
        });
        where.metalType = { in: Array.from(metalVariants) };
      }
    }

    // ── Payment Type Filter (Fix: Handles "bank_transfer,upi,manual,cash") ──
    if (payment_type) {
      const types = Array.isArray(payment_type)
        ? payment_type
        : String(payment_type)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      if (types.length > 0) {
        const paymentVariants = new Set();
        types.forEach((t) => {
          const lower = t.toLowerCase().trim();
          paymentVariants.add(t.trim());
          paymentVariants.add(lower);
          paymentVariants.add(lower.toUpperCase()); // "UPI"
          paymentVariants.add(lower.replace(/_/g, " ")); // "bank transfer"
          paymentVariants.add(lower.replace(/\s+/g, "_")); // "bank_transfer"
          paymentVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1)); // "Upi", "Cash"
          paymentVariants.add(
            lower.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), // "Bank Transfer"
          );
        });

        where.paymentType = { in: Array.from(paymentVariants) };
      }
    }

    // ── Payment Status Filter ──
    if (payment_status) {
      const statusLower = payment_status.toLowerCase().trim();

      if (statusLower === "pending") {
        where.paymentStatus = {
          notIn: [
            "success",
            "paid",
            "approved",
            "rejected",
            "Success",
            "Paid",
            "Approved",
            "Rejected",
          ],
        };
      } else if (statusLower === "approved") {
        where.paymentStatus = {
          in: ["success", "paid", "approved", "Success", "Paid", "Approved"],
        };
      } else if (statusLower === "rejected") {
        where.paymentStatus = {
          in: ["rejected", "Rejected"],
        };
      } else {
        where.paymentStatus = {
          in: [
            statusLower,
            statusLower.toUpperCase(),
            statusLower.charAt(0).toUpperCase() + statusLower.slice(1),
          ],
        };
      }
    }

    // ── Date Range Filter (Fix: to_date set to 23:59:59.999) ──
    if (date_from || date_to) {
      where.createdAt = {};
      if (date_from) {
        const from = new Date(date_from);
        from.setHours(0, 0, 0, 0);
        where.createdAt.gte = from;
      }
      if (date_to) {
        const to = new Date(date_to);
        to.setHours(23, 59, 59, 999);
        where.createdAt.lte = to;
      }
    }

    // ── Search (Order No, Txn ID, or Customer Information) ──
    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { orderNo: { contains: term, mode: "insensitive" } },
        { txnId: { contains: term, mode: "insensitive" } },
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
    }

    // ── Sorting ──
    let orderBy = { createdAt: "desc" };
    if (sortField) {
      const order = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
      const allowedSortFields = [
        "orderNo",
        "totalAmount",
        "goldRate",
        "goldGrams",
        "createdAt",
      ];
      if (allowedSortFields.includes(sortField)) {
        orderBy = { [sortField]: order };
      }
    }

    // ── 2. Run queries in parallel ────────────────────────────
    const [orders, totalCount, pendingCount] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where,
        ...(isExportAll ? {} : { skip, take: limitNum }),
        orderBy,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              phoneNumber: true,
              email: true,
              customerId: true,
            },
          },
        },
      }),

      prisma.digigoldOrder.count({ where }),

      // Pending count for tab badge
      prisma.digigoldOrder.count({
        where: {
          orderType: "sell",
          paymentStatus: {
            notIn: [
              "success",
              "paid",
              "approved",
              "rejected",
              "Success",
              "Paid",
              "Approved",
              "Rejected",
            ],
          },
        },
      }),
    ]);

    // ── 3. Shape response ─────────────────────────────────────
    const data = orders.map((o) => ({
      id: o.id,
      orderNo: o.orderNo || "",
      orderType: o.orderType || "sell",
      metalType: o.metalType || "",
      goldGrams: o.goldGrams ? Number(o.goldGrams).toFixed(4) : "0.0000",
      goldRate: o.goldRate ? Number(o.goldRate).toFixed(2) : "0.00",
      amount: o.amount ? Number(o.amount).toFixed(2) : "0.00",
      totalAmount: o.totalAmount ? Number(o.totalAmount).toFixed(2) : "0.00",
      paymentType: o.paymentType || "",
      paymentStatus: o.paymentStatus || "",
      orderStatus: o.orderStatus || "",
      txnId: o.txnId || "",
      gatewayResponse: o.gatewayResponse || "",
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      user: o.user
        ? {
            id: o.user.id,
            fullName: o.user.fullName || "",
            phoneNumber: o.user.phoneNumber || "",
            email: o.user.email || "",
            customerId: o.user.customerId || "",
          }
        : null,
    }));

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      data,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      page: pageNum,
      limit: limitNum,
      pendingCount,
    });
  } catch (err) {
    console.error("[admin-sell-order-list]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-approve-sell-order", async (req, res) => {
  try {
    const { order_id, transaction_id, admin_note, action, device_diagnostics_info = {} } = req.body;

    if (!order_id) {
      return res
        .status(400)
        .json({ success: false, message: "order_id is required" });
    }
    if (!action || !["approve", "reject"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "action must be 'approve' or 'reject'",
      });
    }

    // ── 1. Find order ─────────────────────────────────────────
    // const order = await prisma.digigoldOrder.findFirst({
    //   where: {
    //     OR: [{ id: Number(order_id) }, { orderNo: String(order_id) }],
    //     orderType: "sell",
    //   },
    // });

    const orderIdNum = Number(order_id);
const order = await prisma.digigoldOrder.findFirst({
  where: {
    orderType: "sell",
    OR: [
      ...(Number.isInteger(orderIdNum) && orderIdNum > 0 ? [{ id: orderIdNum }] : []),
      { orderNo: String(order_id) },
    ],
  },
});

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Sell order not found" });
    }

    if (
      ["success", "paid", "approved", "rejected"].includes(
        (order.paymentStatus || "").toLowerCase(),
      )
    ) {
      return res.status(400).json({
        success: false,
        message: `Order already ${order.paymentStatus}`,
      });
    }

    const metal = String(order.metalType || "gold").toLowerCase();
    const isGold = metal === "gold";
    const adminNote = String(admin_note || "").trim();
    const transactionId = transaction_id ? String(transaction_id).trim() : null;

    // ── 2. Find pending wallet txn ────────────────────────────
    const pendingTxn = await prisma.digiWalletTransaction.findFirst({
      where: { refOrderId: order.id, status: "pending", creditType: "debit" },
    });

    await prisma.$transaction(async (tx) => {
      if (action === "approve") {
        // 1. Approve order
        await tx.digigoldOrder.update({
          where: { id: order.id },
          data: {
            paymentStatus: "success",
            orderStatus: "paid",
            txnId: transaction_id ? String(transaction_id) : null,
            gatewayResponse: admin_note ? String(admin_note) : "Admin approved",
            updatedAt: new Date(),
          },
        });

        // 2. Flip wallet txn to success
        if (pendingTxn) {
          await tx.digiWalletTransaction.update({
            where: { id: pendingTxn.id },
            data: {
              status: "success",
              transactionId: transaction_id
                ? String(transaction_id)
                : pendingTxn.transactionId,
             notes: JSON.stringify({
  order_id: order.orderNo,   
  action: "sell_approved",
  message: "Sell order approved — amount transferred to bank account",
  admin_note: admin_note || "",
  transaction_id: transaction_id || "",
}),
            },
          });
        }

        // 3. Approve withdrawal request
        await tx.amigoWithdrawalRequests.updateMany({
          where: { orderId: order.id },
          data: { withdrawalStatus: 1 },
        });



         const approveAgg = await tx.digiWalletTransaction.aggregate({
      where: { userId: order.userId, metalType: order.metalType },
      _sum: { goldGrams: true },
    });
    const balanceAfterApprove = Number(approveAgg._sum.goldGrams || 0);

    await tx.amigoUsers.update({
      where: { id: order.userId },
      data:
        String(order.metalType).toLowerCase() === "silver"
          ? { silverSavings: balanceAfterApprove }
          : { goldSavings: balanceAfterApprove },
    });

      } else {
        // ── REJECT ───────────────────────────────────────────

        // 1. Reject order
        await tx.digigoldOrder.update({
          where: { id: order.id },
          data: {
            paymentStatus: "rejected",
            orderStatus: "rejected",
            gatewayResponse: admin_note ? String(admin_note) : "Admin rejected",
            updatedAt: new Date(),
          },
        });

        // 2. Flip pending txn to rejected
       if (pendingTxn) {
  await tx.digiWalletTransaction.update({
    where: { id: pendingTxn.id },
    data: {
      status: "rejected",
      notes: JSON.stringify({
        order_id: order.orderNo,
        action: "sell_rejected",
        message: "Sell order rejected — original debit voided",
        admin_note: admin_note || "",
      }),
    },
  });
}

        // 3. Reverse debit — credit back the grams
        const walletAgg = await tx.digiWalletTransaction.aggregate({
          where: { userId: order.userId, metalType: order.metalType },
          _sum: { goldGrams: true, amount: true },
        });

        const balanceAfterReverse =
          Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

        await tx.digiWalletTransaction.create({
          data: {
            userId: order.userId,
            transactionId: `SELL-REVERSE-${Date.now()}-${order.userId}`,
            metalType: order.metalType,
            txnType: "wallet_amount",
            creditType: "credit",
            goldGrams: Number(order.goldGrams),
            amount: Number(order.amount),
            goldRate: order.goldRate,
            balanceAfter: balanceAfterReverse,
            interestBaseAfter: 0,
            orderType: "sell",
            refOrderId: order.id,
            item: `Sell ${order.metalType} Reversed`,
            status: "success",
        notes: JSON.stringify({
  order_id: order.orderNo,
  action: "sell_rejected_reversal",
  message: "Sell order rejected — gold credited back to wallet",
  admin_note: admin_note || "",
}),
          },
        });

        await tx.amigoUsers.update({
  where: { id: order.userId },
  data:
    String(order.metalType).toLowerCase() === "silver"
      ? { silverSavings: balanceAfterReverse }
      : { goldSavings: balanceAfterReverse },
});

        // 4. Cancel withdrawal request
        await tx.amigoWithdrawalRequests.updateMany({
          where: { orderId: order.id },
          data: { withdrawalStatus: 2 },
        });
      }
    });

    let customer = null;

    try {
      customer = await prisma.amigoUsers.findUnique({
        where: { id: order.userId },
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      });
    } catch (customerErr) {
      console.error(
        "[admin-approve-sell-order] Customer lookup failed:",
        customerErr.message,
      );
    }

    let invoicePdf = null;

    const type = metal === "gold" ? "digigold_sell_update" : "digisilver_sell_update"

    try {
      invoicePdf = await generateInvoicePdf({
        type,
        data: {
          // Customer Details — matches renderInvoicePage()
          customerName: customer?.fullName || "",
          customerId: customer?.id || order.userId,
          phoneNumber: customer?.phoneNumber || "",
          email: customer?.email || "",
          address: "",

          // Order Details
          orderNo: order.orderNo,
          orderType: "sell",
          planName: "Sell Order",
          paymentType: "Bank Transfer",

          // Order Summary
          metalType: metal,
          caratType: order.caratType || "",
          goldRate: Number(order.goldRate || 0),
          goldGrams: Number(order.goldGrams || 0),

          // Payment Details
          paymentStatus:
            action === "approve" ? "success" : "rejected",
          txnId: transaction_id
            ? String(transaction_id)
            : order.txnId || "",

          // Amounts
          amount: Number(order.amount || 0),
          totalAmount: Number(order.totalAmount || order.amount || 0),

          // Dates
          orderDate: order.createdAt,
          createdAt: order.createdAt,

          // Terms & Conditions
          customerAcknowledgement:
            action === "approve"
              ? "Your sell order has been approved. The amount will be transferred to your registered bank account."
              : `Your sell order has been rejected. The sold ${metal} grams have been credited back to your wallet.`,
        },
      });
    } catch (invoiceErr) {
      console.error("Sell invoice generation failed:", invoiceErr.message);
      console.error(invoiceErr.stack);
      invoicePdf = null;
    }

    try {
        await sendSellNotification({
          action,
          order,
          customer,
          metal,
          transactionId: transactionId || order.txnId || "",
          adminNote,
          invoicePdf,
          deviceDiagnosticsInfo: device_diagnostics_info,
        });
      } catch (notificationErr) {
        console.error(
          "[admin-approve-sell-order] Notification failed:",
          notificationErr.message,
        );
      }

    try {
      await createUserActivity({
        activityType:
          isGold
            ? "SELLGOLD_CASH_UPDATE_ORDER"
            : "SELLSILVER_CASH_UPDATE_ORDER",
        orderId: order_id,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("Sell order activity failed:", activityErr.message);
    }

    return res.status(200).json({
      success: true,
      message:
        action === "approve"
          ? "Sell order approved. Amount will be transferred to user's bank account."
          : "Sell order rejected. Grams credited back to user wallet.",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        action,
        metal_type: order.metalType,
        gold_grams: Number(order.goldGrams).toFixed(4),
        amount: Number(order.totalAmount).toFixed(2),
      },
    });
  } catch (err) {
    console.error("[admin-approve-sell-order]", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-digigold-rates", async (req, res) => {
  try {
    const { getMcxRates } = require("../utils/mcxRates");

    // ✅ maxAgeMs: 0 — same as home page, no age restriction
    const rates = await getMcxRates({ maxAgeMs: 0, timeoutMs: 8000 });

    console.log("[admin-digigold-rates] rates:", JSON.stringify(rates));

    const hasRates = Object.values(rates.gold).some((v) => v > 0) || rates.silver > 0;

    if (!hasRates) {
      return res.status(503).json({
        success: false,
        message: "Live rates are currently unavailable. Please try again shortly.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Rates fetched successfully.",
      updatedAt: rates.updatedAt,
      rates: {
        gold: rates.gold,
        silver: rates.silver,
        sterlingSilver: rates.sterlingSilver,
      },
    });
  } catch (err) {
    console.error("[admin-digigold-rates]", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch live rates: " + err.message,
    });
  }
});

// router.post("/admin-buy-order-list", async (req, res) => {
//   try {
//     const {
//       page        = 1,
//       limit       = 10,
//       order_status,
//       from_date,
//       to_date,
//       user_id,
//       search,
//     } = req.body;

//     const pageNum  = Math.max(1, Number(page));
//     const limitNum = Math.max(1, Number(limit));
//     const skip     = (pageNum - 1) * limitNum;

//     // ── Build where clause ────────────────────────────────
//     const where = {
//       orderType:     "buy_gold",
//       paymentStatus: 1,
//     };

//     if (order_status) where.orderStatus = order_status;
//     if (user_id)      where.userId      = Number(user_id);

//     if (from_date || to_date) {
//       where.created = {};
//       if (from_date) where.created.gte = new Date(from_date);
//       if (to_date)   where.created.lte = new Date(to_date);
//     }

//     if (search) {
//       where.OR = [
//         { orderNumber: { contains: search } },
//       ];
//     }

//     // ── Fetch orders + count ──────────────────────────────
//     const [orders, totalCount] = await Promise.all([
//       prisma.amigoOrders.findMany({
//         where,
//         orderBy: { created: "desc" },
//         skip,
//         take: limitNum,
//       }),
//       prisma.amigoOrders.count({ where }),
//     ]);

//     const orderIds = orders.map(o => o.id);

//     // ── Fetch order items ─────────────────────────────────
//     const allItems = orderIds.length
//       ? await prisma.amigoOrderItems.findMany({
//           where: { orderId: { in: orderIds } },
//         })
//       : [];

//     // ── Fetch user details ────────────────────────────────
//  // ── Fetch user details ────────────────────────────────
// const userIds = [...new Set(orders.map(o => o.userId))];
// const users   = userIds.length
//   ? await prisma.amigoUsers.findMany({
//       where:  { id: { in: userIds } },
//       select: {
//         id:          true,
//         fullName:    true,
//         phoneNumber: true,
//         email:       true,
//       },
//     })
//   : [];

// const usersById = {};
// for (const u of users) usersById[u.id] = u;

//     // ── Fetch ICS Pro product details ─────────────────────
//     const productIds = [...new Set(
//       allItems
//         .filter(item => {
//           const pid = String(item.productId || "");
//           return pid !== "0" && !pid.startsWith("redeem") && item.data !== "redeem_weight";
//         })
//         .map(item => String(item.productId))
//     )];

//     const icsProductMap = {};
//     await Promise.all(
//       productIds.map(async (pid) => {
//         try {
//           const r    = await fetch("https://dhanbill.dhandigigold.com/api/?url=app-product-details", {
//             method:  "POST",
//             headers: { "Content-Type": "application/json" },
//             body:    JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY, product_id: pid }),
//           });
//           const data = await r.json();
//           if (data?.text === "Success") {
//             icsProductMap[pid] = data?.data?.product_detail;
//           }
//         } catch (e) {
//           console.error(`Product fetch failed for ${pid}:`, e.message);
//         }
//       })
//     );

//     // ── Group items by orderId ────────────────────────────
//     const itemsByOrderId = {};
//     for (const item of allItems) {
//       if (!itemsByOrderId[item.orderId]) itemsByOrderId[item.orderId] = [];
//       itemsByOrderId[item.orderId].push(item);
//     }

//     // ── Format date ───────────────────────────────────────
//     const formatDate = (d) => {
//       const dt    = new Date(d);
//       const day   = String(dt.getDate()).padStart(2, "0");
//       const month = String(dt.getMonth() + 1).padStart(2, "0");
//       const year  = dt.getFullYear();
//       const hours = dt.getHours();
//       const mins  = String(dt.getMinutes()).padStart(2, "0");
//       const ampm  = hours >= 12 ? "pm" : "am";
//       const h12   = hours % 12 || 12;
//       return `${day}-${month}-${year} ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
//     };

//     // ── Format orders ─────────────────────────────────────
//     const ordersData = orders.map((order) => {
//       const user  = usersById[order.userId] || {};
//       const items = itemsByOrderId[order.id] || [];

//       // Only buy products (exclude redeem)
// const order_items = items.map((item) => {
//   const pid        = String(item.productId || "");
//   const isRedeem   = pid === "0" || pid.startsWith("redeem") || item.data === "redeem_weight";
//   const icsProduct = !isRedeem ? icsProductMap[pid] : null;

//   return {
//     product_id:   pid,
//     product_name: isRedeem
//       ? `Redeem ${item.goldType || "GOLD"} by Weight`
//       : icsProduct?.product_name || "Gold Product",
//     productimg:   isRedeem ? "" : icsProduct?.pro_img || "",
//     gold:         String(item.gold     || "0"),
//     gold_type:    String(item.goldType || ""),
//     price:        String(item.price    || "0"),
//     quantity:     String(item.quantity || "1"),
//     tax:          String(item.tax      || "0"),
//     total:        String(item.total    || "0"),
//     is_redeem:    isRedeem ? "1" : "0",
//   };
// });

//       const shippingAddr = (() => {
//         try { return JSON.parse(order.shippingAddress || "{}"); } catch { return {}; }
//       })();

//       return {
//         order_id:        order.id,
//         order_number:    order.orderNumber    || "",
//         created:         formatDate(order.created),
//         order_status:    order.orderStatus    || "Pending",
//         shipping_status: order.shippingStatus || "",
//         delivery_method: order.deliveryMethod || "pickup",
//         payment_type:    order.paymentGatewayType || order.paymentType || "",
//         metal_type:      order.metalType      || "GOLD",
//         sub_total:       String(order.subTotal  || "0"),
//         tax:             String(order.tax       || "0"),
//         total:           String(order.total     || "0"),
//         grand_total:     String(order.sumtotal  || "0"),
//       items_count: String(items.length),
//      user: user ? {
//   id:     String(user.id     || ""),
//   name:   user.fullName      || "",
//   mobile: user.phoneNumber   || "",
//   email:  user.email         || "",
// } : { id: "", name: "", mobile: "", email: "" },
//         shipping_address: {
//           name:    shippingAddr.name    || "",
//           address: shippingAddr.address || "",
//           city:    shippingAddr.city    || "",
//           state:   shippingAddr.state   || "",
//           pincode: shippingAddr.pincode || "",
//           country: shippingAddr.country || "",
//         },
//         order_items,
//       };
//     });

//     return res.status(200).json({
//       text:    "Success",
//       message: "Order list fetched successfully",
//       data: {
//         orders: ordersData,
//         pagination: {
//           total:         totalCount,
//           per_page:      limitNum,
//           current_page:  pageNum,
//           total_pages:   Math.ceil(totalCount / limitNum),
//           has_next_page: pageNum < Math.ceil(totalCount / limitNum),
//         },
//       },
//     });

//   } catch (err) {
//     console.error("admin-buy-order-list error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });

router.post("/admin-buy-order-list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      search = "",
      customerIds = [],
      user_id,
      metal_type = "",
      order_status = "",
      shipping_status = "",
      payment_status = "",
      from_date = "",
      to_date = "",
    } = req.body;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 10);
    const skip = (pageNum - 1) * limitNum;
    const isExportAll = all === true || all === "true";

    // ── 1. Build where clause ──────────────────────────────
    const where = {
      orderType: "buy_gold",
      paymentStatus: 1,
    };

    // ── Customer Filter (Fix: Handles [3, 42, 43] or single user_id) ──
    const targetCustomers =
      customerIds &&
      (Array.isArray(customerIds)
        ? customerIds.length > 0
        : String(customerIds).trim())
        ? customerIds
        : user_id
          ? [user_id]
          : null;

    if (targetCustomers) {
      const rawIds = Array.isArray(targetCustomers)
        ? targetCustomers
        : String(targetCustomers)
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);

      const parsedIds = rawIds
        .map((id) => Number(id))
        .filter((id) => !isNaN(id) && id > 0);

      if (parsedIds.length > 0) {
        where.userId = { in: parsedIds };
      }
    }

    // ── Metal Type Filter (Fix: Handles "gold,silver" or ["gold", "silver"]) ──
    if (metal_type) {
      const metals = Array.isArray(metal_type)
        ? metal_type
        : String(metal_type)
            .split(",")
            .map((m) => m.trim())
            .filter(Boolean);

      if (metals.length > 0) {
        const metalVariants = new Set();
        metals.forEach((m) => {
          const lower = m.toLowerCase().trim();
          metalVariants.add(m.trim());
          metalVariants.add(lower);
          metalVariants.add(lower.toUpperCase()); // "GOLD", "SILVER"
          metalVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1)); // "Gold", "Silver"
        });
        where.metalType = { in: Array.from(metalVariants) };
      }
    }

    // ── Order Status Filter (Fix: Handles "Processing,Pending" comma-separated) ──
    if (order_status) {
      const statuses = Array.isArray(order_status)
        ? order_status
        : String(order_status)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      if (statuses.length > 0) {
        const statusVariants = new Set();
        statuses.forEach((st) => {
          const raw = st.trim();
          const lower = raw.toLowerCase();
          statusVariants.add(raw);
          statusVariants.add(lower);
          statusVariants.add(lower.charAt(0).toUpperCase() + lower.slice(1)); // "Processing", "Pending"
          statusVariants.add(lower.toUpperCase());
        });
        where.orderStatus = { in: Array.from(statusVariants) };
      }
    }

    if (shipping_status) {
      const statuses = Array.isArray(shipping_status)
        ? shipping_status
        : String(shipping_status)
            .split(",")
            .map((status) => status.trim())
            .filter(Boolean);

      if (statuses.length > 0) {
        const statusVariants = new Set();
        statuses.forEach((status) => {
          const raw = status.trim();
          const lower = raw.toLowerCase();
          statusVariants.add(raw);
          statusVariants.add(lower);
          statusVariants.add(lower.toUpperCase());
          statusVariants.add(
            lower.replace(/\b\w/g, (character) => character.toUpperCase()),
          );
        });
        where.shippingStatus = { in: Array.from(statusVariants) };
      }
    }

    if (payment_status) {
      const statuses = Array.isArray(payment_status)
        ? payment_status
        : String(payment_status)
            .split(",")
            .map((status) => status.trim())
            .filter(Boolean);

      if (statuses.some((status) => String(status).trim().toLowerCase() !== "paid")) {
        return res.status(400).json({
          text: "Error",
          message: "Only Paid orders are available in this list.",
        });
      }
    }

    // ── Date Range Filter (Fix: to_date set to 23:59:59.999) ──
    if (from_date || to_date) {
      where.created = {};
      if (from_date) {
        const from = new Date(from_date);
        from.setHours(0, 0, 0, 0);
        where.created.gte = from;
      }
      if (to_date) {
        const to = new Date(to_date);
        to.setHours(23, 59, 59, 999);
        where.created.lte = to;
      }
    }

    // ── Search ──
    if (search && search.trim()) {
      where.OR = [{ orderNumber: { contains: search.trim() } }];
    }

    // ── 2. Fetch orders + count ────────────────────────────
    const [orders, totalCount] = await Promise.all([
      prisma.amigoOrders.findMany({
        where,
        orderBy: { created: "desc" },
        ...(isExportAll ? {} : { skip, take: limitNum }),
      }),
      prisma.amigoOrders.count({ where }),
    ]);

    const orderIds = orders.map((o) => o.id);

    // ── 3. Fetch order items ───────────────────────────────
    const allItems = orderIds.length
  ? await prisma.amigoOrderItems.findMany({
      where: { orderId: { in: orderIds.map(String) } }, // <-- String
    })
  : [];
    // ── 4. Fetch user details ──────────────────────────────
    const userIds = [...new Set(orders.map((o) => o.userId))];
    const users = userIds.length
      ? await prisma.amigoUsers.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            fullName: true,
            phoneNumber: true,
            email: true,
          },
        })
      : [];

    const usersById = {};
    for (const u of users) usersById[u.id] = u;

    // ── 5. Fetch ICS Pro product details ───────────────────
    const productIds = [
      ...new Set(
        allItems
          .filter((item) => {
            const pid = String(item.productId || "");
            return (
              pid !== "0" &&
              !pid.startsWith("redeem") &&
              item.data !== "redeem_weight"
            );
          })
          .map((item) => String(item.productId)),
      ),
    ];

    const icsProductMap = {};
    await Promise.all(
      productIds.map(async (pid) => {
        try {
          const r = await fetch(
            "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                apiKey: process.env.ICSPRO_API_KEY,
                product_id: pid,
              }),
            },
          );
          const data = await r.json();
          if (data?.text === "Success") {
            icsProductMap[pid] = data?.data?.product_detail;
          }
        } catch (e) {
          console.error(`Product fetch failed for ${pid}:`, e.message);
        }
      }),
    );

    // ── 6. Group items by orderId ──────────────────────────
    const itemsByOrderId = {};
    for (const item of allItems) {
      if (!itemsByOrderId[item.orderId]) itemsByOrderId[item.orderId] = [];
      itemsByOrderId[item.orderId].push(item);
    }

    // ── 7. Format date ─────────────────────────────────────
    const formatDate = (d) => {
      const dt = new Date(d);
      const day = String(dt.getDate()).padStart(2, "0");
      const month = String(dt.getMonth() + 1).padStart(2, "0");
      const year = dt.getFullYear();
      const hours = dt.getHours();
      const mins = String(dt.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      const h12 = hours % 12 || 12;
      return `${day}-${month}-${year} ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
    };

    const parseShipmentDetails = (value) => {
      if (!value) return null;

      if (typeof value === "object") {
        return value;
      }

      try {
        const parsed = JSON.parse(value);

        return parsed && typeof parsed === "object"
          ? parsed
          : null;
      } catch {
        return null;
      }
    };

    // ── 8. Format orders ───────────────────────────────────
    const ordersData = orders.map((order) => {
      const user = usersById[order.userId] || {};
      const items = itemsByOrderId[order.id] || [];

      const order_items = items.map((item) => {
        const pid = String(item.productId || "");
        const isRedeem =
          pid === "0" ||
          pid.startsWith("redeem") ||
          item.data === "redeem_weight";
        const icsProduct = !isRedeem ? icsProductMap[pid] : null;

        return {
          product_id: pid,
          product_name: isRedeem
            ? `Redeem ${item.goldType || "GOLD"} by Weight`
            : icsProduct?.product_name || "Gold Product",
          productimg: isRedeem ? "" : icsProduct?.pro_img || "",
          gold: String(item.gold || "0"),
          gold_type: String(item.goldType || ""),
          price: String(item.price || "0"),
          quantity: String(item.quantity || "1"),
          tax: String(item.tax || "0"),
          total: String(item.total || "0"),
          is_redeem: isRedeem ? "1" : "0",
        };
      });

      const shippingAddr = (() => {
        try {
          const parsed =
            typeof order.shippingAddress === "string"
              ? JSON.parse(order.shippingAddress || "{}")
              : order.shippingAddress;

          return parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : {};
        } catch {
          return {};
        }
      })();

      return {
        order_id: order.id,
        order_number: order.orderNumber || "",
        created: formatDate(order.created),
        order_status: order.orderStatus || "Pending",
        shipping_status: order.shippingStatus || "",
        tracking_id: order.trackingId || "",
        shipment_details: parseShipmentDetails(order.shipmentDetails),
        payment_status:
          order.paymentStatus === 1
            ? "Paid"
            : order.paymentStatus === 0
              ? "Pending"
              : order.paymentStatus === 2
                ? "Failed"
                : order.buyGoldPaymentStatus || "Unknown",
        delivery_method: order.deliveryMethod || "pickup",
        payment_type: order.paymentGatewayType || order.paymentType || "",
        metal_type: order.metalType || "GOLD",
        sub_total: String(order.subTotal || "0"),
        tax: String(order.tax || "0"),
        total: String(order.total || "0"),
        grand_total: String(order.sumtotal || "0"),
        items_count: String(items.length),
        user: user
          ? {
              id: String(user.id || ""),
              name: user.fullName || "",
              mobile: user.phoneNumber || "",
              email: user.email || "",
            }
          : { id: "", name: "", mobile: "", email: "" },
        shipping_address: {
          name: shippingAddr.name || "",
          address: shippingAddr.address || "",
          city: shippingAddr.city || "",
          state: shippingAddr.state || "",
          pincode: shippingAddr.pincode || "",
          country: shippingAddr.country || "",
        },
        order_items,
      };
    });

    return res.status(200).json({
      text: "Success",
      message: "Order list fetched successfully",
      data: {
        orders: ordersData,
        pagination: {
          total: totalCount,
          per_page: limitNum,
          current_page: pageNum,
          total_pages: Math.ceil(totalCount / limitNum),
          has_next_page: pageNum < Math.ceil(totalCount / limitNum),
        },
      },
    });
  } catch (err) {
    console.error("admin-buy-order-list error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-buy-order-details", async (req, res) => {
  try {
    const { order_id } = req.body;

    if (!order_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "order_id is required." });
    }

    // ── Fetch order ───────────────────────────────────────
    const order = await prisma.amigoOrders.findFirst({
      where: {
        OR: [{ id: Number(order_id) || 0 }, { orderNumber: String(order_id) }],
        orderType: "buy_gold",
        paymentStatus: 1,
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ text: "Error", message: "Order not found." });
    }

    // ── Fetch order items ─────────────────────────────────
    const items = await prisma.amigoOrderItems.findMany({
     where: { orderId: String(order.id) }, 
    });

    // Only buy items

    // ── Fetch ICS Pro product details ─────────────────────
    const productIds = [
      ...new Set(
        items
          .filter((item) => {
            const pid = String(item.productId || "");
            return (
              pid !== "0" &&
              !pid.startsWith("redeem") &&
              item.data !== "redeem_weight"
            );
          })
          .map((item) => String(item.productId)),
      ),
    ];

    const icsProductMap = {};
    await Promise.all(
      productIds.map(async (pid) => {
        try {
          const r = await fetch(
            "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                apiKey: process.env.ICSPRO_API_KEY,
                product_id: pid,
              }),
            },
          );
          const data = await r.json();
          if (data?.text === "Success") {
            icsProductMap[pid] = data?.data?.product_detail;
          }
        } catch (e) {
          console.error(`Product fetch failed for ${pid}:`, e.message);
        }
      }),
    );

    // ── Fetch user ────────────────────────────────────────
    const user = await prisma.amigoUsers.findFirst({
      where: { id: order.userId },
      select: {
        id: true,
        fullName: true,
        phoneNumber: true,
        email: true,
      },
    });

    // ── Parse JSON fields ─────────────────────────────────
    const shippingAddr = (() => {
      try {
        const parsed =
          typeof order.shippingAddress === "string"
            ? JSON.parse(order.shippingAddress || "{}")
            : order.shippingAddress;

        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
      } catch {
        return {};
      }
    })();

    const billingAddr = (() => {
      try {
        const parsed =
          typeof order.billingAddress === "string"
            ? JSON.parse(order.billingAddress || "{}")
            : order.billingAddress;

        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
      } catch {
        return {};
      }
    })();

    const summary = (() => {
      try {
        return JSON.parse(order.summary || "[]");
      } catch {
        return [];
      }
    })();

    // ── Format date ───────────────────────────────────────
    const formatDate = (d) => {
      const dt = new Date(d);
      const day = String(dt.getDate()).padStart(2, "0");
      const month = String(dt.getMonth() + 1).padStart(2, "0");
      const year = dt.getFullYear();
      const hours = dt.getHours();
      const mins = String(dt.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      const h12 = hours % 12 || 12;
      return `${day}-${month}-${year} ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
    };

    const order_items = items.map((item) => {
      const pid = String(item.productId || "");
      const isRedeem =
        pid === "0" ||
        pid.startsWith("redeem") ||
        item.data === "redeem_weight";
      const icsProduct = !isRedeem ? icsProductMap[pid] : null;

      return {
        product_id: pid,
        product_name: isRedeem
          ? `Redeem ${item.goldType || "GOLD"} by Weight`
          : icsProduct?.product_name || "Gold Product",
        productimg: isRedeem ? "" : icsProduct?.pro_img || "",
        sku: icsProduct?.product_code || "",
        gold: String(item.gold || "0"),
        gold_type: String(item.goldType || ""),
        price: String(item.price || "0"),
        quantity: String(item.quantity || "1"),
        tax: String(item.tax || "0"),
        total: String(item.total || "0"),
        is_redeem: isRedeem ? "1" : "0",
        return_status: item.returnStatus || "0",
      };
    });
    return res.status(200).json({
      text: "Success",
      message: "Order details fetched successfully",
      data: {
        order_id: order.id,
        order_number: order.orderNumber || "",
        created: formatDate(order.created),
        order_status: order.orderStatus || "Pending",
        shipping_status: order.shippingStatus || "",
        delivery_method: order.deliveryMethod || "pickup",
        payment_type: order.paymentGatewayType || order.paymentType || "",
        payment_status: String(order.paymentStatus || "0"),
        buy_gold_payment_status: order.buyGoldPaymentStatus || "",
        tracking_id: order.trackingId || "",
        metal_type: order.metalType || "GOLD",
        current_gold_rate: order.currentGoldRate || "0",
        notes: order.notes || "",
        sub_total: String(order.subTotal || "0"),
        tax: String(order.tax || "0"),
        wastage_charges: String(order.wastagecharges || "0"),
        hallmark_charges: String(order.hallmarkcharges || "0"),
        stone_charges: String(order.stonecharges || "0"),
        other_charges: String(order.othercharges || "0"),
        shipping_cost: String(order.shippingcost || "0"),
        offer_amount: String(order.offeramount || "0"),
        total: String(order.total || "0"),
        grand_total: String(order.sumtotal || "0"),
        paid_amount: String(order.paidAmount || "0"),
        coupon_code: order.couponCode || "",
        user: user
          ? {
              id: String(user.id || ""),
              name: user.fullName || "",
              mobile: user.phoneNumber || "",
              email: user.email || "",
            }
          : { id: "", name: "", mobile: "", email: "" },
        shipping_address: {
          name: shippingAddr.name || "",
          phone: shippingAddr.phone || "",
          address: shippingAddr.address || "",
          city: shippingAddr.city || "",
          state: shippingAddr.state || "",
          pincode: shippingAddr.pincode || "",
          country: shippingAddr.country || "",
        },
        billing_address: {
          name: billingAddr.name || "",
          phone: billingAddr.phone || "",
          address: billingAddr.address || "",
          city: billingAddr.city || "",
          state: billingAddr.state || "",
          pincode: billingAddr.pincode || "",
          country: billingAddr.country || "",
        },
        summary,
        order_items,
      },
    });
  } catch (err) {
    console.error("admin-buy-order-details error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-buy-order-cancel", requireAdminAuth, async (req, res) => {
  try {
    const orderId = Number(req.body?.order_id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ text: "Error", message: "Valid order_id is required." });
    }

    const order = await prisma.amigoOrders.findFirst({
      where: { id: orderId, orderType: "buy_gold", paymentStatus: 1 },
      select: {
        id: true,
        orderStatus: true,
        shippingStatus: true,
      },
    });
    if (!order) {
      return res.status(404).json({ text: "Error", message: "Paid buy order not found." });
    }

    const orderStatus = String(order.orderStatus || "").trim().toLowerCase();
    const shippingStatus = String(order.shippingStatus || "").trim().toLowerCase();
    const cancellableStatuses = new Set([
      "processing",
      "pending",
      "paid",
      "confirmed",
    ]);
    if (
      !cancellableStatuses.has(orderStatus) ||
      ["shipped", "delivered", "cancelled"].includes(shippingStatus)
    ) {
      return res.status(409).json({
        text: "Error",
        message: "This order's current status does not allow cancellation.",
      });
    }

    const result = await prisma.amigoOrders.updateMany({
      where: {
        id: order.id,
        orderType: "buy_gold",
        paymentStatus: 1,
        orderStatus: order.orderStatus,
        shippingStatus: order.shippingStatus,
      },
      data: { shippingStatus: "Cancelled" },
    });
    if (result.count !== 1) {
      return res.status(409).json({
        text: "Error",
        message: "The shipping status changed. Refresh the list and try again.",
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Shipping status set to Cancelled.",
    });
  } catch (err) {
    console.error("admin-buy-order-cancel error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post(
  "/admin-buy-order-shipping-update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const orderId = Number(req.body?.order_id);
      const deliveryMethod = String(req.body?.delivery_method || "").trim();
      const shippingStatus = String(req.body?.shipping_status || "").trim();
      const allowedMethods = new Set(["Own Delivery", "Sequel Global"]);
      const allowedShippingStatuses = new Set([
        "Processing",
        "Processed",
        "Ready to Ship",
        "Shipped",
        "Delivered",
        "Cancel Request",
        "Cancelled",
      ]);

      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ text: "Error", message: "Valid order_id is required." });
      }
      if (!allowedMethods.has(deliveryMethod)) {
        return res.status(400).json({ text: "Error", message: "Invalid delivery method." });
      }
      if (deliveryMethod !== "Own Delivery" || !allowedShippingStatuses.has(shippingStatus)) {
        return res.status(400).json({
          text: "Error",
          message: "Own Delivery requires a valid shipping status.",
        });
      }

      const order = await prisma.amigoOrders.findFirst({
        where: { id: orderId, orderType: "buy_gold", paymentStatus: 1 },
        select: {
          id: true,
          orderStatus: true,
          shippingStatus: true,
          deliveryMethod: true,
        },
      });
      if (!order) {
        return res.status(404).json({ text: "Error", message: "Paid buy order not found." });
      }
      if (
        String(order.orderStatus || "").trim().toLowerCase() === "cancelled" &&
        shippingStatus !== "Cancelled"
      ) {
        return res.status(409).json({
          text: "Error",
          message: "A cancelled order cannot return to an active delivery status.",
        });
      }

      const result = await prisma.amigoOrders.updateMany({
        where: {
          id: order.id,
          orderType: "buy_gold",
          paymentStatus: 1,
          orderStatus: order.orderStatus,
          shippingStatus: order.shippingStatus,
          deliveryMethod: order.deliveryMethod,
        },
        data: { deliveryMethod, shippingStatus },
      });
      if (result.count !== 1) {
        return res.status(409).json({
          text: "Error",
          message: "The order changed. Refresh the list and try again.",
        });
      }

      return res.status(200).json({
        text: "Success",
        message: "Delivery status updated successfully.",
      });
    } catch (err) {
      console.error("admin-buy-order-shipping-update error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.post("/admin-buy-order-invoice", requireAdminAuth, async (req, res) => {
  try {
    const orderId = Number(req.body?.order_id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ text: "Error", message: "Valid order_id is required." });
    }

    const order = await prisma.amigoOrders.findFirst({
      where: { id: orderId, orderType: "buy_gold", paymentStatus: 1 },
    });
    if (!order) {
      return res.status(404).json({
        text: "Error",
        message: "Invoice is available only for paid buy orders.",
      });
    }

    const [user, items] = await Promise.all([
      prisma.amigoUsers.findFirst({
        where: { id: order.userId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      }),
      prisma.amigoOrderItems.findMany({
        where: { orderId: String(order.id) },
      }),
    ]);

    const parseObject = (value) => {
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
      if (typeof value !== "string" || !value.trim()) return {};
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : {};
      } catch {
        return {};
      }
    };
    const shippingAddress = parseObject(order.shippingAddress);
    const billingAddress = parseObject(order.billingAddress);
    const invoiceItems = items.map((item) => {
      const itemData = parseObject(item.data);
      const attributes = parseObject(item.attributes);
      return {
        productName:
          itemData.product_name ||
          itemData.productName ||
          attributes.product_name ||
          attributes.productName ||
          item.productId ||
          "Product",
        productId: item.productId || "",
        sku: itemData.product_code || itemData.sku || attributes.sku || "",
        quantity: item.quantity || "1",
        gold: item.gold || "0",
        amount: item.amount || "0",
        total: item.total || "0",
      };
    });

    const pdf = await generateInvoicePdf({
      type: "digigold_buy_order",
      data: {
        customerName: user?.fullName || "",
        customerId: user?.customerId || user?.id || "",
        phoneNumber: user?.phoneNumber || "",
        email: user?.email || "",
        billingAddress,
        shippingAddress,
        invoiceNumber: order.orderNumber || order.id,
        invoiceDate: order.created,
        orderNo: order.orderNumber || String(order.id),
        orderDate: order.created,
        metalType: order.metalType,
        gold: order.gold,
        goldRate: order.currentGoldRate,
        deliveryMethod: order.deliveryMethod || "pickup",
        paymentType: order.paymentGatewayType || order.paymentType,
        paymentStatus: "paid",
        orderStatus: order.orderStatus,
        trackingId: order.trackingId,
        couponCode: order.couponCode,
        subTotal: order.subTotal,
        wastageCharges: order.wastagecharges,
        hallmarkCharges: order.hallmarkcharges,
        stoneCharges: order.stonecharges,
        netTotal: order.netTotal,
        offerAmount: order.offeramount,
        tax: order.tax,
        otherCharges: order.othercharges,
        shippingCost: order.shippingcost,
        total: order.sumtotal,
        pendingAmount: order.pendingDueAmount,
        notes: order.notes,
        items: invoiceItems,
      },
    });
    if (!Buffer.isBuffer(pdf)) {
      throw new Error("Invoice PDF could not be generated.");
    }

    const fileName = `Invoice-${String(order.orderNumber || order.id).replace(/[^\w.-]/g, "_")}.pdf`;
    res.set({
      "Content-Type": "application/pdf",
      "Content-Length": pdf.length,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    });
    return res.status(200).send(pdf);
  } catch (err) {
    console.error("admin-buy-order-invoice error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

module.exports = router;
