const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload, getImageUrl } = require("../middleware/upload");
const { DateTime } = require("luxon");
const { sendNotification, normalizeMobile } = require("../utils/otpService2");
const { createUserActivity } = require("../utils/userActivity");
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");
const {
  formatDateISO,
  normalizePlanType,
  getPlanFrequency,
  getDueAmount,
  buildChitDueSchedule,
} = require("../utils/chitDueHelper");
const fs = require("fs");

const VALID_ORDER_VALUES = [
  "none",
  "prefix",
  "autoincrementnumber",
  "date-month-year",
  "suffix",
];

const VALID_SEPARATORS = ["NONE", "-", "/", "_"];

const parseArray = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  return null;
};

const cleanupUploadedFiles = async (files) => {
  if (!files) {
    return;
  }

  const allFiles = Object.values(files).flat();

  await Promise.all(
    allFiles.map(async (file) => {
      if (!file?.path) {
        return;
      }

      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        // ignore - file may already be gone
      }
    }),
  );
};

// ============================================================
// POST /chit-due/list (Fetches all orders for a customer)
// ============================================================
router.post("/chit-due/list", requireAdminAuth, async (req, res) => {
  try {
    const { userId } = req.body;
    const customerId = Number(userId);

    if (!Number.isInteger(customerId) || customerId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid numeric userId is required.",
      });
    }

    const chitOrders = await prisma.amigoChitOrder.findMany({
      where: {
        userId: customerId,
        status: {
          not: "2",
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        transactions: {
          orderBy: { dueDate: "asc" },
        },
      },
    });

    const schemeIds = [
      ...new Set(chitOrders.map((o) => o.schemeId).filter(Boolean)),
    ];

    const schemes = schemeIds.length
      ? await prisma.amigoChitPlan.findMany({
          where: { id: { in: schemeIds } },
        })
      : [];

    const schemeMap = new Map(schemes.map((s) => [s.id, s]));

    const formattedOrders = chitOrders.map((order) => {
      const scheme = schemeMap.get(order.schemeId);
      const transactions = order.transactions || [];
      const totalPaid = transactions.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0,
      );
      const totalPayable =
        order.totalPayable !== null ? Number(order.totalPayable) : 0;
      const balance = Math.max(totalPayable - totalPaid, 0);

      return {
        id: order.id,
        passbook_number: order.passbookNumber || `Order #${order.id}`,
        passbook_series: order.passbookSeries || null,
        user_id: order.userId,
        scheme: {
          id: order.schemeId,
          plan_name: scheme?.planName || "-",
          metal_type: order.metalType || scheme?.metalType || null,
          purity: scheme?.purity || null,
        },
        sales_person: order.salesPerson || null,
        date: order.date,
        time: order.time,
        weight: order.weight !== null ? Number(order.weight) : null,
        today_rate: order.todayRate !== null ? Number(order.todayRate) : null,
        total_payable: totalPayable,
        paid_amount: totalPaid,
        balance_amount: balance,
        created_at: order.createdAt,
      };
    });

    return res.status(200).json({
      success: true,
      message: formattedOrders.length
        ? "Orders fetched successfully."
        : "No orders found.",
      data: formattedOrders,
      count: formattedOrders.length,
    });
  } catch (error) {
    console.error("Fetch customer chit dues error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer chit orders.",
    });
  }
});

// ============================================================
// POST & GET /chit-due/view/:id (Generates full schedule breakdown)
// ============================================================
router.post("/chit-due/view/:id", requireAdminAuth, async (req, res) => {
  try {
    const chitId = Number(req.params.id);
    if (!Number.isInteger(chitId) || chitId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid chit order ID is required." });
    }

    const order = await prisma.amigoChitOrder.findUnique({
      where: { id: chitId },
      include: {
        transactions: {
          orderBy: { dueDate: "asc" },
        },
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Chit order not found." });
    }

    const [customer, scheme, dueItems, payments] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: order.userId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          address: true,
        },
      }),
      prisma.amigoChitPlan.findUnique({
        where: { id: order.schemeId },
      }),
      prisma.amigoChitOrdersDueItems.findMany({
        where: { orderId: chitId },
        orderBy: { created: "asc" },
      }),
      prisma.amigoChitOrdersPayments.findMany({
        where: { orderId: chitId },
        orderBy: { id: "asc" },
      }),
    ]);

    const schedule = buildChitDueSchedule({
      order,
      scheme,
      transactions: order.transactions || [],
      dueItems: dueItems || [],
      payments: payments || [],
      today: new Date(),
    });

    return res.status(200).json({
      success: true,
      data: {
        order: {
          id: order.id,
          passbook_number: order.passbookNumber,
          customer: {
            id: customer?.id,
            customer_id: customer?.customerId,
            name: customer?.fullName || "-",
            mobile: customer?.phoneNumber || "-",
            address: customer?.address || "-",
          },
          sales_person: order.salesPerson,
          scheme: {
            id: scheme?.id,
            plan_name: scheme?.planName,
            plan_type: scheme?.planType,
            personalDetails: scheme?.isPersonal,
            nomineeDetails: scheme?.isNominee,
            personalChitType: scheme?.personalChitType,
            nomineeChitType: scheme?.nomineeChitType,
            frequency: getPlanFrequency(scheme),
            past_due_count_limit: Number(scheme?.pastDueCountLimit || 0),
            advance_due_count_limit: Number(scheme?.advanceDueCountLimit || 0),
            giftEnabled: Boolean(scheme?.giftEnabled),
            giftMandatory: Boolean(scheme?.giftMandatory),
            giftId: scheme?.giftId || null,
            giftVoucherEnabled: Boolean(scheme?.giftVoucherEnabled),
            giftVoucherId: scheme?.giftVoucherId || null,
            offerEnabled: Boolean(scheme?.offerEnabled),
            offerProductId: scheme?.offerProductId || null,
          },
          date: order.date,
          metal_type: order.metalType,
          weight: order.weight !== null ? Number(order.weight) : null,
          today_rate: order.todayRate !== null ? Number(order.todayRate) : null,
          total_payable:
            order.totalPayable !== null ? Number(order.totalPayable) : 0,
        },
        summary: schedule.summary,
        dues: schedule.dues,
      },
    });
  } catch (error) {
    console.error("Chit due view error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load due schedule." });
  }
});

async function handleChitDueSchedule(req, res) {
  try {
    const chitId = Number(req.params.id || req.body.chitOrderId);
    if (!Number.isInteger(chitId) || chitId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid Chit Order ID is required." });
    }

    const order = await prisma.amigoChitOrder.findUnique({
      where: { id: chitId },
      include: {
        transactions: {
          orderBy: { paidDate: "asc" },
        },
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Chit order not found." });
    }

    const [customer, scheme, dueItems, payments] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: order.userId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      }),
      prisma.amigoChitPlan.findUnique({
        where: { id: order.schemeId },
      }),
      prisma.amigoChitOrdersDueItems.findMany({
        where: { orderId: chitId },
        orderBy: { created: "asc" },
      }),
      prisma.amigoChitOrdersPayments.findMany({
        where: { orderId: chitId },
        orderBy: { id: "asc" },
      }),
    ]);

    const schedule = buildChitDueSchedule({
      order,
      scheme,
      transactions: order.transactions || [],
      dueItems: dueItems || [],
      payments: payments || [],
      today: new Date(),
    });

    return res.status(200).json({
      success: true,
      message: "Chit due schedule calculated successfully.",
      data: {
        order: {
          id: order.id,
          passbook_number: order.passbookNumber,
          passbook_series: order.passbookSeries,
          customer: {
            id: customer?.id,
            customer_id: customer?.customerId,
            name: customer?.fullName || "-",
            mobile: customer?.phoneNumber || "-",
          },
          sales_person: order.salesPerson,
          scheme: {
            id: scheme?.id,
            plan_name: scheme?.planName,
            plan_type: scheme?.planType,
            frequency: getPlanFrequency(scheme),
            advance_due_limit: scheme?.advanceDueCountLimit || 0,
            past_due_limit: scheme?.pastDueCountLimit || 0,
            giftEnabled: Boolean(scheme?.giftEnabled),
            giftMandatory: Boolean(scheme?.giftMandatory),
            giftId: scheme?.giftId || null,
            giftVoucherEnabled: Boolean(scheme?.giftVoucherEnabled),
            giftVoucherId: scheme?.giftVoucherId || null,
            offerEnabled: Boolean(scheme?.offerEnabled),
            offerProductId: scheme?.offerProductId || null,
          },
          date: formatDateISO(order.date),
          weight: order.weight !== null ? Number(order.weight) : null,
          today_rate: order.todayRate !== null ? Number(order.todayRate) : null,
          payment_method: order.paymentMethod === "ZERO" ? "0" : "1",
          payment_method_label:
            order.paymentMethod === "ZERO" ? "Manual" : "Automatic",
        },
        summary: schedule.summary,
        dues: schedule.dues,
      },
    });
  } catch (error) {
    console.error("Chit Due Schedule Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to calculate chit due schedule.",
    });
  }
}

router.post("/chit-due/view/:id", requireAdminAuth, handleChitDueSchedule);
router.get("/chit-due/view/:id", requireAdminAuth, handleChitDueSchedule);

router.post("/chit-scheme/view/:id", requireAdminAuth, async (req, res) => {
  try {
    const chitId = Number(req.params.id);
    if (!Number.isInteger(chitId) || chitId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid chit order ID." });
    }

    const order = await prisma.amigoChitOrder.findUnique({
      where: { id: chitId },
      include: {
        transactions: {
          orderBy: { paidDate: "asc" },
        },
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ success: false, message: "Chit order not found." });
    }

    const [customer, scheme] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: order.userId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          email: true,
          address: true,
        },
      }),
      prisma.amigoChitPlan.findUnique({
        where: { id: order.schemeId },
      }),
    ]);

    const transactions = order.transactions || [];
    const totalPaidAmount = transactions.reduce(
      (sum, tx) => sum + Number(tx.amount || 0),
      0,
    );
    const totalPayable =
      order.totalPayable !== null ? Number(order.totalPayable) : 0;
    const balanceAmount = Math.max(totalPayable - totalPaidAmount, 0);

    return res.status(200).json({
      success: true,
      data: {
        id: order.id,
        passbook_number: order.passbookNumber,
        passbook_series: order.passbookSeries,
        user_id: order.userId,
        customer: customer
          ? {
              id: customer.id,
              customer_id: customer.customerId,
              name: customer.fullName,
              mobile: customer.phoneNumber,
              email: customer.email,
              address: customer.address,
            }
          : null,
        sales_person: order.salesPerson,
        scheme_id: order.schemeId,
        metal_type: order.metalType,
        scheme: scheme
          ? {
              id: scheme.id,
              plan_type: scheme.planType,
              plan_name: scheme.planName,
              metal_type: scheme.metalType,
              purity: scheme.purity,
              plan_frequency: scheme.planFrequency,
              frequency_amounts: scheme.frequencyAmounts,
              past_due_count_limit: scheme.pastDueCountLimit,
              advance_due_count_limit: scheme.advanceDueCountLimit,
              benefits: scheme.benefits,
              description: scheme.description,
            }
          : null,
        date: formatDateISO(order.date),
        time: order.time,
        weight: order.weight !== null ? Number(order.weight) : null,
        today_rate: order.todayRate !== null ? Number(order.todayRate) : null,
        payment_method: order.paymentMethod === "ZERO" ? "0" : "1",
        payment_method_label:
          order.paymentMethod === "ZERO" ? "Manual" : "Automatic",
        payment_mode: order.paymentMode,
        total_payable: totalPayable,
        paid_amount: totalPaidAmount,
        balance_amount: balanceAmount,
        transactions: transactions.map((tx) => ({
          id: tx.id,
          paid_date: formatDateISO(tx.paidDate),
          due_date: formatDateISO(tx.dueDate),
          time: tx.time,
          amount: Number(tx.amount),
          payment_method: tx.paymentMethod === "ZERO" ? "0" : "1",
          payment_method_label:
            tx.paymentMethod === "ZERO" ? "Manual" : "Automatic",
          payment_mode: tx.paymentMode,
          collected_by: tx.collectedBy,
          sales_person: tx.salesPerson,
          created_at: tx.createdAt,
        })),
        created_at: order.createdAt,
        updated_at: order.updatedAt,
      },
    });
  } catch (error) {
    console.error("Chit Order View Error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch chit order details." });
  }
});

function buildPrefixedNumber(prefixRow, sequenceNumber) {
  const parts =
    Array.isArray(prefixRow.orderFormat) && prefixRow.orderFormat.length
      ? prefixRow.orderFormat
      : ["prefix", "autoincrementnumber"];

  const paddingLength = String(prefixRow.startingNumber ?? "1").length;

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();

  const segments = parts
    .map((part) => {
      switch (part) {
        case "prefix":
          return prefixRow.prefix || "";
        case "suffix":
          return prefixRow.suffix || "";
        case "autoincrementnumber":
          return String(sequenceNumber).padStart(paddingLength, "0");
        case "date-month-year":
          return `${dd}-${mm}-${yyyy}`;
        case "month-year":
          return `${mm}-${yyyy}`;
        case "year":
          return `${yyyy}`;
        default:
          return "";
      }
    })
    .filter(Boolean);

  const separator = prefixRow.separator || "";
  return segments.join(separator);
}

router.post("/chit-scheme-create", requireAdminAuth, async (req, res) => {
  try {
    const {
      id,
      user_id,
      sales_person,
      date,
      time,
      scheme_id,
      metal_type,
      weight,
      today_rate,
      payment_method,
      payments,
      total_payable,
      status,
      gift_id,
      gift_voucher_id,
      offer_product_id,
      giftId,
      giftVoucherId,
      offerProductId,
      gift_data,
      gift_voucher_data,
      offer_product_data,
      gift_accepted,
      giftAccepted,
      device_diagnostics_info = {},
    } = req.body;

    const isUpdate =
      id !== undefined && id !== null && String(id).trim() !== "";
    const chitId = isUpdate ? Number(id) : null;

    if (isUpdate && (!Number.isInteger(chitId) || chitId <= 0)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid chit order ID for update." });
    }

    const customerId = Number(user_id);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid Customer ID is required." });
    }

    if (!sales_person || !String(sales_person).trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Sales person is required." });
    }

    const schemeId = Number(scheme_id);
    if (!Number.isInteger(schemeId) || schemeId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid Scheme ID is required." });
    }

    const numWeight = Number(weight);
    if (!Number.isFinite(numWeight) || numWeight <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid gold weight is required." });
    }

    const numTodayRate = Number(today_rate);
    if (!Number.isFinite(numTodayRate) || numTodayRate < 0) {
      return res.status(400).json({
        success: false,
        message: "Valid today's gold rate is required.",
      });
    }

    const [customer, scheme] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: customerId },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          address: true, // NEW: needed for the receipt's "Billed To" section
        },
      }),
      prisma.amigoChitPlan.findUnique({
        where: { id: schemeId },
        select: {
          id: true,
          planName: true,
          planType: true,
          planFrequency: true,
          frequencyAmounts: true,
          giftEnabled: true,
          giftMandatory: true,
          giftId: true,
          giftVoucherEnabled: true,
          giftVoucherId: true,
          offerEnabled: true,
          offerProductId: true,
          metalType: true,
          purity: true,
           isPersonal: true,   // 👉 ADD THIS
      isNominee: true,    // 👉 ADD THIS
          // TODO: if a scheme duration / tenure field exists (e.g. durationMonths),
          // select it here so Maturity Date can be computed below.
        },
      }),
    ]);

    if (!customer) {
      return res
        .status(404)
        .json({ success: false, message: "Customer not found." });
    }
    if (!scheme) {
      return res
        .status(404)
        .json({ success: false, message: "Chit scheme not found." });
    }

    const schemeMetalType = String(scheme.metalType || "").toLowerCase();
    const selectedMetalType = String(
      metal_type || schemeMetalType || "gold",
    ).toLowerCase();
    if (!["gold", "silver"].includes(selectedMetalType)) {
      return res.status(400).json({
        success: false,
        message: "metal_type must be gold or silver.",
      });
    }
    if (schemeMetalType !== "all" && selectedMetalType !== schemeMetalType) {
      return res.status(400).json({
        success: false,
        message: `This scheme is only applicable for ${schemeMetalType}.`,
      });
    }

    // Determine Payment Method
    let prismaPaymentMethod;
    if (
      payment_method === "0" ||
      payment_method === 0 ||
      payment_method === "ZERO"
    ) {
      prismaPaymentMethod = "ZERO";
    } else if (
      payment_method === "1" ||
      payment_method === 1 ||
      payment_method === "ONE"
    ) {
      prismaPaymentMethod = "ONE";
    } else {
      return res.status(400).json({
        success: false,
        message:
          "Invalid payment method. Use '0' for Manual or '1' for Automatic.",
      });
    }

    const isManual = prismaPaymentMethod === "ZERO";
    const planType = normalizePlanType(scheme.planType);
    const frequency = getPlanFrequency(scheme);
    const totalPayableNum = Number(total_payable) || 0;
    const normalizedStatus = String(status ?? "1").trim() || "1";

    const normalizedGiftId = gift_id ?? giftId ?? null;
    const normalizedGiftVoucherId = gift_voucher_id ?? giftVoucherId ?? null;
    const normalizedOfferProductId = offer_product_id ?? offerProductId ?? null;
    const normalizedGiftData =
      gift_data && typeof gift_data === "object" ? gift_data : null;
    const normalizedGiftVoucherData =
      gift_voucher_data && typeof gift_voucher_data === "object"
        ? gift_voucher_data
        : null;
    const normalizedOfferProductData =
      offer_product_data && typeof offer_product_data === "object"
        ? offer_product_data
        : null;
    const normalizedGiftAccepted =
      typeof gift_accepted === "boolean"
        ? gift_accepted
        : typeof giftAccepted === "boolean"
          ? giftAccepted
          : false;
    const shouldInsertGift =
      Boolean(scheme.giftMandatory) || normalizedGiftAccepted;

    const parsedGiftVoucherId =
      normalizedGiftVoucherId === null || normalizedGiftVoucherId === ""
        ? null
        : Number(normalizedGiftVoucherId);

    if (
      normalizedGiftVoucherId !== null &&
      normalizedGiftVoucherId !== "" &&
      (!Number.isInteger(parsedGiftVoucherId) || parsedGiftVoucherId <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Valid gift voucher ID is required when gift voucher is enabled.",
      });
    }

    if (
      normalizedGiftId !== null &&
      normalizedGiftId !== "" &&
      typeof normalizedGiftId !== "string" &&
      typeof normalizedGiftId !== "number"
    ) {
      return res.status(400).json({
        success: false,
        message: "Gift ID must be a string or number.",
      });
    }

    if (
      normalizedOfferProductId !== null &&
      normalizedOfferProductId !== "" &&
      typeof normalizedOfferProductId !== "string" &&
      typeof normalizedOfferProductId !== "number"
    ) {
      return res.status(400).json({
        success: false,
        message: "Offer product ID must be a string or number.",
      });
    }

    let requiredInitialPayment = 0;
    if (planType === "onetime" || frequency === "oneTime") {
      requiredInitialPayment = totalPayableNum;
    } else {
      requiredInitialPayment = getDueAmount(scheme, frequency, totalPayableNum);
    }

    const paymentList = Array.isArray(payments) ? payments : [];
    let formattedPaymentModes = [];
    let totalPaidAmount = 0;

    if (isManual && !isUpdate) {
      if (paymentList.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            "At least one payment entry is required for manual initial payment.",
        });
      }

      const allowedPaymentModes = ["cash", "online payment", "card", "upi"];

      for (let i = 0; i < paymentList.length; i++) {
        const item = paymentList[i];
        const mode = String(item.payment_mode || "")
          .trim()
          .toLowerCase();
        const amt = Number(item.amount);

        if (!allowedPaymentModes.includes(mode)) {
          return res.status(400).json({
            success: false,
            message: `Invalid payment mode '${mode}' at payment #${i + 1}.`,
          });
        }
        if (!Number.isFinite(amt) || amt <= 0) {
          return res.status(400).json({
            success: false,
            message: `Valid amount is required at payment #${i + 1}.`,
          });
        }

        if (
          mode === "online payment" &&
          (!item.bank_account || !item.bank_name || !item.transaction_id)
        ) {
          return res.status(400).json({
            success: false,
            message: `Bank account, Bank name, and Transaction ID are required for online payment #${i + 1}.`,
          });
        }
        if (mode === "card" && (!item.bank_name || !item.transaction_id)) {
          return res.status(400).json({
            success: false,
            message: `Bank name and Transaction ID are required for card payment #${i + 1}.`,
          });
        }
        if (mode === "upi" && !item.transaction_id) {
          return res.status(400).json({
            success: false,
            message: `Transaction ID is required for UPI payment #${i + 1}.`,
          });
        }

        const entry = {
          type: mode,
          amount: amt,
        };
        if (item.bank_account) entry.bank_account = String(item.bank_account);
        if (item.bank_name) entry.bank_name = String(item.bank_name);
        if (item.transaction_id)
          entry.transaction_id = String(item.transaction_id);
        if (item.notes) entry.notes = String(item.notes);
        // NEW: first payment created on order-creation is always instalment #1.
        // The recurring-dues API should stamp 2, 3, 4... on its own entries.
        entry.instalment_no = 1;
        entry.metal_rate = numTodayRate;
        entry.weight = numWeight;

        formattedPaymentModes.push(entry);
        totalPaidAmount += amt;
      }

      // Exact initial payment validation
      // if (Math.abs(totalPaidAmount - requiredInitialPayment) > 0.01) {
      //   return res.status(400).json({
      //     success: false,
      //     message: `Initial payment must be exactly ₹${requiredInitialPayment}. Received ₹${totalPaidAmount}.`,
      //     data: {
      //       required_amount: requiredInitialPayment,
      //       received_amount: totalPaidAmount,
      //       frequency,
      //       plan_type: planType,
      //     },
      //   });
      // }
    }

    // Parse Dates
    const now = new Date();
    let orderDate = date
      ? new Date(`${date}T00:00:00`)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (Number.isNaN(orderDate.getTime())) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid order date format." });
    }

    const getIstTimeValue = (timeValue) => {
      if (!timeValue) {
        return new Date(
          1970,
          0,
          1,
          now.getHours(),
          now.getMinutes(),
          now.getSeconds(),
        );
      }

      const match = String(timeValue)
        .trim()
        .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (!match) {
        return new Date(
          1970,
          0,
          1,
          now.getHours(),
          now.getMinutes(),
          now.getSeconds(),
        );
      }

      const [, hourText, minuteText, secondText = "00"] = match;
      const hour = Number(hourText);
      const minute = Number(minuteText);
      const second = Number(secondText);

      if (
        !Number.isInteger(hour) ||
        !Number.isInteger(minute) ||
        !Number.isInteger(second)
      ) {
        return new Date(
          1970,
          0,
          1,
          now.getHours(),
          now.getMinutes(),
          now.getSeconds(),
        );
      }

      return new Date(1970, 0, 1, hour, minute, second);
    };

    let orderTime = getIstTimeValue(time);

    const collectedBy = String(req.user.id);

    // Database Transaction
    const result = await prisma.$transaction(async (tx) => {
      let chitOrder;
      let chitTransaction = null;
      let receiptNumber = null; // NEW
      const parsedGiftValue =
        normalizedGiftData && normalizedGiftData.gift_id
          ? Number(String(normalizedGiftData.gift_id).replace(/[^\d]/g, "")) ||
            0
          : 0;

      if (isUpdate) {
        // Fetch existing order to preserve passbook & avoid duplicate initial transaction
        const existing = await tx.amigoChitOrder.findUnique({
          where: { id: chitId },
        });

        if (!existing) {
          throw new Error("Chit order not found for update.");
        }

        chitOrder = await tx.amigoChitOrder.update({
          where: { id: chitId },
          data: {
            userId: customerId,
            salesPerson: String(sales_person).trim(),
            schemeId,
            metalType: selectedMetalType,
            weight: numWeight,
            todayRate: numTodayRate,
            totalPayable: totalPayableNum,
            status: normalizedStatus,
            ...(date ? { date: orderDate } : {}),
            ...(time ? { time: orderTime } : {}),
          },
        });

        if (
          shouldInsertGift &&
          (normalizedGiftId || normalizedGiftData) &&
          parsedGiftValue >= 0
        ) {
          const existingGift = await tx.amigoUserChitOrderGifts.findFirst({
            where: { orderId: chitId },
          });

          if (existingGift) {
            await tx.amigoUserChitOrderGifts.update({
              where: { id: existingGift.id },
              data: {
                customerId,
                gift: parsedGiftValue,
                delivered: normalizedGiftData?.delivered ?? null,
                passbook: existing.passbookNumber,
                barcode: normalizedGiftData?.barcode ?? null,
                status: 0,
                issued: normalizedGiftData?.issued ?? null,
                modified: new Date().toISOString(),
              },
            });
          } else {
            await tx.amigoUserChitOrderGifts.create({
              data: {
                customerId,
                orderId: chitOrder.id,
                gift: parsedGiftValue,
                delivered: normalizedGiftData?.delivered ?? null,
                passbook: chitOrder.passbookNumber,
                barcode: normalizedGiftData?.barcode ?? null,
                status: 0,
                issued: normalizedGiftData?.issued ?? null,
                created: new Date().toISOString(),
                modified: null,
              },
            });
          }
        } else {
          await tx.amigoUserChitOrderGifts.updateMany({
            where: { orderId: chitId },
            data: {
              status: 2,
              modified: new Date().toISOString(),
            },
          });
        }
      } else {
        // Generate Sequential Passbook Series
        const prefixData = await tx.amigoChitOrderPrefix.findFirst({
          where: { title: "chit_order" },
          orderBy: { id: "asc" },
        });
        const prefix = prefixData?.prefix || "CHIT";
        const startingNumber = Number(prefixData?.startingNumber) || 1;

        const lastOrder = await tx.amigoChitOrder.findFirst({
          where: { passbookSeries: { not: null } },
          orderBy: { passbookSeries: "desc" },
          select: { passbookSeries: true },
        });

        const nextSeries = lastOrder?.passbookSeries
          ? Number(lastOrder.passbookSeries) + 1
          : startingNumber;
        const passbookNumber = `${prefix}${String(nextSeries).padStart(4, "0")}`;

        chitOrder = await tx.amigoChitOrder.create({
          data: {
            userId: customerId,
            salesPerson: String(sales_person).trim(),
            passbookNumber,
            passbookSeries: nextSeries,
            date: orderDate,
            time: orderTime,
            schemeId,
            metalType: selectedMetalType,
            weight: numWeight,
            todayRate: numTodayRate,
            paymentMode: formattedPaymentModes,
            paymentMethod: prismaPaymentMethod,
            totalPayable: totalPayableNum,
            status: normalizedStatus,
          },
        });

        // NEW: Generate the Receipt Number from the "chit_receipt" prefix row,
        // following that row's own orderFormat/separator (see buildPrefixedNumber
        // above) rather than a hardcoded pattern.
        // NOTE: AmigoChitOrderPrefix only stores a startingNumber, not a running
        // counter, so the last-issued sequence still needs to live somewhere.
        // This assumes a `receiptSeries` Int column on amigoChitOrdersPayments
        // (mirroring passbookSeries on amigoChitOrder) — add it via migration
        // if it isn't there yet.
        const receiptPrefixData = await tx.amigoChitOrderPrefix.findFirst({
          where: { title: "chit_receipt" },
        });

        if (!receiptPrefixData) {
          throw new Error(
            "Receipt number prefix configuration ('chit_receipt') was not found.",
          );
        }

        const receiptStartingNumber =
          Number(receiptPrefixData.startingNumber) || 1;

        const lastReceipt = await tx.amigoChitOrdersPayments.findFirst({
          where: { receiptSeries: { not: null } },
          orderBy: { receiptSeries: "desc" },
          select: { receiptSeries: true },
        });

        const nextReceiptSeries = lastReceipt?.receiptSeries
          ? Number(lastReceipt.receiptSeries) + 1
          : receiptStartingNumber;

        receiptNumber = buildPrefixedNumber(
          receiptPrefixData,
          nextReceiptSeries,
        );

        const chitPaymentEntry = await tx.amigoChitOrdersPayments.create({
          data: {
            orderId: chitOrder.id,
            orderNumber: chitOrder.passbookNumber,
            receiptNumber, // CHANGED: built from the chit_receipt prefix row
            receiptSeries: nextReceiptSeries, // NEW
            employeeId: Number(req.user.id),
            customerId: String(customerId),
            amount: String(totalPaidAmount || totalPayableNum || 0),
            goldRate: String(numTodayRate),
            goldWeight: String(numWeight),
            paymentMode:
              formattedPaymentModes[0]?.type ||
              (isManual ? "cash" : "automatic"),
            paymentStatus: totalPaidAmount > 0 ? 1 : 0,
            transactionStatus: totalPaidAmount > 0 ? "success" : "pending",
            created: new Date().toISOString(),
            salesperson: String(sales_person).trim(),
            source: "chit_order_create",
            otherData: JSON.stringify({
              schemeId,
              payment_method: prismaPaymentMethod,
              payment_count: formattedPaymentModes.length,
            }),
          },
        });

        // Insert initial transaction record if manual payment was made
        if (isManual && totalPaidAmount > 0) {
          chitTransaction = await tx.amigoChitTransaction.create({
            data: {
              chitOrderId: chitOrder.id,
              paidDate: orderDate,
              dueDate: orderDate,
              time: orderTime,
              amount: totalPaidAmount,
              weight: numWeight,
              todayRate: numTodayRate,
              paymentMethod: prismaPaymentMethod,
              paymentMode: formattedPaymentModes,
              collectedBy,
              salesPerson: String(sales_person).trim(),
            },
          });
        }

        if (
          shouldInsertGift &&
          (normalizedGiftId || normalizedGiftData) &&
          parsedGiftValue >= 0
        ) {
          await tx.amigoUserChitOrderGifts.create({
            data: {
              customerId,
              orderId: chitOrder.id,
              gift: parsedGiftValue,
              delivered: normalizedGiftData?.delivered ?? null,
              passbook: chitOrder.passbookNumber,
              barcode: normalizedGiftData?.barcode ?? null,
              status: 0,
              issued: normalizedGiftData?.issued ?? null,
              created: new Date().toISOString(),
              modified: null,
            },
          });
        }

        if (parsedGiftVoucherId && parsedGiftVoucherId > 0) {
          await tx.amigoUserChitOrderGiftVouchers.create({
            data: {
              orderId: chitOrder.id,
              voucherId: parsedGiftVoucherId,
              voucherName:
                normalizedGiftVoucherData?.couponCode ||
                normalizedGiftVoucherData?.voucherName ||
                null,
              voucherPrice: normalizedGiftVoucherData?.priceValue
                ? Number(normalizedGiftVoucherData.priceValue)
                : null,
              status: 0,
              created: new Date().toISOString(),
              modified: null,
            },
          });
        }

        const parsedOfferProductValue =
          normalizedOfferProductData && normalizedOfferProductData.pro_id
            ? Number(
                String(normalizedOfferProductData.pro_id).replace(/[^\d]/g, ""),
              ) || 0
            : 0;

        if (
          (normalizedOfferProductId || normalizedOfferProductData) &&
          parsedOfferProductValue >= 0
        ) {
          await tx.amigoUserChitOrderOfferProducts.create({
            data: {
              orderId: chitOrder.id,
              productId: parsedOfferProductValue,
              productName:
                normalizedOfferProductData?.Name ||
                normalizedOfferProductData?.productName ||
                null,
              productPrice: normalizedOfferProductData?.Price
                ? Number(normalizedOfferProductData.Price)
                : null,
              status: 0,
              created: new Date().toISOString(),
              modified: null,
            },
          });
        }
      }

      return { chitOrder, chitTransaction, receiptNumber };
    });

    let invoicePdf = null;

    try {
      invoicePdf = await generateInvoicePdf({
        type: "CHIT_ORDER",
        data: {
          customerName: customer.fullName || "",
          customerId: customer.customerId || "",
          phoneNumber: customer.phoneNumber || "",
          email: customer.email || "",
          address: customer.address || "", // NEW
          passbookNumber: result.chitOrder.passbookNumber || "",
          receiptNumber: result.receiptNumber || "", // NEW
          receiptDate: new Date(), // NEW: when the receipt is generated
          planName: scheme.planName || "", // NEW
          planType: scheme.planType || "", // NEW
          purity: scheme.purity || "", // NEW
          schemeName: scheme.planName || "",
          metalType: selectedMetalType || "",
          weight: numWeight,
          todayRate: numTodayRate,
          salesPerson: result.chitOrder.salesPerson || "",
          orderDate: result.chitOrder.date,
          joinedDate: result.chitOrder.date, // NEW
          maturityDate: null, // TODO: needs scheme duration/tenure to compute
          paymentMethod:
            result.chitOrder.paymentMethod === "ZERO" ? "manual" : "automatic",
          totalPayable: totalPayableNum,
          paidAmount: totalPaidAmount,
          instalmentNo: 1, // NEW: always 1 on order creation
          transactionId: formattedPaymentModes[0]?.transaction_id || "", // NEW
          paymentNotes: formattedPaymentModes[0]?.notes || "", // NEW
          payments: formattedPaymentModes,
          paymentStatus: normalizedStatus,
        },
      });

      console.log("Chit order invoice generated successfully");
    } catch (invoiceErr) {
      console.error(
        "Chit order invoice generation failed:",
        invoiceErr.message,
      );
    }

    try {
      await createUserActivity({
        activityType: isUpdate ? "CHIT_ORDER_UPDATED" : "CHIT_ORDER_CREATED",
        userId: customerId,
        orderId: result.chitOrder.id,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("createUserActivity failed:", activityErr.message);
    }

    const notificationPurpose = isUpdate
      ? "custom_message_static_active"
      : "common_reports_pdf";

    try {
      console.log("Entered Notification");

      const notificationValues = {
        NAME: customer.fullName || "",
        CUSTOMER_ID: customer.customerId || "", // ADD
        MOBILE_NUMBER: customer.phoneNumber || "", // ADD
        PASSBOOK_NUMBER: result.chitOrder.passbookNumber || "", // RENAME from PASSBOOK
        RECEIPT_NUMBER: result.receiptNumber || "", // NEW
        AMOUNT: String(totalPaidAmount || totalPayableNum || 0),
        SCHEME: scheme.planName || "",
        METAL: selectedMetalType || "",
        WEIGHT: String(numWeight || 0),
        RATE: String(numTodayRate || 0),
        PAYMENT_METHOD:
          result.chitOrder.paymentMethod === "ZERO" ? "Manual" : "Automatic",
        STATUS: normalizedStatus,
      };

      console.log("Chit order notification values: ", notificationValues);

      console.log("========== INVOICE DEBUG ==========");
      console.log("invoicePdf exists:", !!invoicePdf);
      console.log("invoicePdf is Buffer:", Buffer.isBuffer(invoicePdf));
      console.log(
        "invoicePdf size:",
        Buffer.isBuffer(invoicePdf) ? invoicePdf.length : null,
      );

      console.log("==================================");

      console.log("Notification purpose: ", notificationPurpose);

      await sendNotification({
        message_type: "template",
        purpose: notificationPurpose,
        userId: customerId,
        email: customer.email || null,
        mobileNumber: normalizeMobile(customer.phoneNumber),
        values: notificationValues,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        attachments: invoicePdf
          ? [
              {
                filename: `${result.receiptNumber || result.chitOrder.passbookNumber || "chit-receipt"}.pdf`,
                content: invoicePdf,
                contentType: "application/pdf",
              },
            ]
          : [],
        invoicePdf: invoicePdf || null,
        sendAdminNotification: true,
      });

      await sendNotification({
        message_type: "push",
        purpose: notificationPurpose,
        userId: customerId,
        values: notificationValues,
        data: {
          orderId: String(result.chitOrder.id),
          passbookNumber: String(result.chitOrder.passbookNumber || ""),
          receiptNumber: String(result.receiptNumber || ""), // NEW
          type: notificationPurpose,
        },
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("Chit order notification failed:", notifyErr.message);
    }

    return res.status(isUpdate ? 200 : 201).json({
      success: true,
      message: isUpdate
        ? "Chit order updated successfully."
        : "Chit order created successfully.",
      data: {
        order: {
          id: result.chitOrder.id,
          passbook_number: result.chitOrder.passbookNumber,
          passbook_series: result.chitOrder.passbookSeries,
          receipt_number: result.receiptNumber, // NEW
          user_id: result.chitOrder.userId,
          sales_person: result.chitOrder.salesPerson,
          date: formatDateISO(result.chitOrder.date),
          scheme_id: result.chitOrder.schemeId,
          gift_id: normalizedGiftId,
          gift_voucher_id: parsedGiftVoucherId,
          offer_product_id: normalizedOfferProductId,
          weight:
            result.chitOrder.weight !== null
              ? Number(result.chitOrder.weight)
              : null,
          today_rate:
            result.chitOrder.todayRate !== null
              ? Number(result.chitOrder.todayRate)
              : null,
          payment_method: result.chitOrder.paymentMethod === "ZERO" ? "0" : "1",
          payment_method_label:
            result.chitOrder.paymentMethod === "ZERO" ? "Manual" : "Automatic",
          total_payable:
            result.chitOrder.totalPayable !== null
              ? Number(result.chitOrder.totalPayable)
              : 0,
          created_at: result.chitOrder.createdAt,
            basic_detail_required: String(scheme.isPersonal ?? "1") === "1",
      nominee_detail_required: String(scheme.isNominee ?? "1") === "1",
        },
        transaction: result.chitTransaction
          ? {
              id: result.chitTransaction.id,
              paid_date: formatDateISO(result.chitTransaction.paidDate),
              due_date: formatDateISO(result.chitTransaction.dueDate),
              amount: Number(result.chitTransaction.amount),
              collected_by: result.chitTransaction.collectedBy,
              sales_person: result.chitTransaction.salesPerson,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("Chit Order Create/Update Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to process chit order.",
      error: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
});

router.post("/chit-scheme/delete/:id", requireAdminAuth, async (req, res) => {
  try {
    const { userId, device_diagnostics_info = {} } = req.body;
    const chitId = Number(req.params.id);

    if (!Number.isInteger(chitId) || chitId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid chit order ID.",
      });
    }

    const existingOrder = await prisma.amigoChitOrder.findUnique({
      where: { id: chitId },
      select: {
        id: true,
        passbookNumber: true,
        passbookSeries: true,
        userId: true,
        salesPerson: true,
        schemeId: true,
      },
    });

    if (!existingOrder) {
      return res.status(404).json({
        success: false,
        message: "Chit order not found.",
      });
    }

    const softDeleteTs = new Date().toISOString();

    await prisma.$transaction(async (tx) => {
      await tx.amigoChitOrder.update({
        where: { id: chitId },
        data: { status: "2" },
      });

      await tx.amigoUserChitOrderGifts.updateMany({
        where: { orderId: chitId },
        data: { status: 2, modified: softDeleteTs },
      });

      await tx.amigoUserChitOrderGiftVouchers.updateMany({
        where: { orderId: chitId },
        data: { status: 2, modified: softDeleteTs },
      });

      await tx.amigoUserChitOrderOfferProducts.updateMany({
        where: { orderId: chitId },
        data: { status: 2, modified: softDeleteTs },
      });

      await tx.amigoChitOrdersPayments.updateMany({
        where: { orderId: chitId },
        data: {
          paymentStatus: 2,
          transactionStatus: "deleted",
          remarks: "Soft deleted via chit order delete",
        },
      });
    });

    try {
      await createUserActivity({
        activityType: "CHIT_ORDER_DELETED",
        userId: userId,
        orderId: chitId,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("createUserActivity failed:", activityErr.message);
    }

    return res.status(200).json({
      success: true,
      message: "Chit order soft deleted successfully.",
      data: {
        id: existingOrder.id,
        passbook_number: existingOrder.passbookNumber,
        passbook_series: existingOrder.passbookSeries,
        soft_deleted: true,
        status: 2,
      },
    });
  } catch (error) {
    console.error("Failed to soft delete chit order:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to soft delete chit order.",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
});

router.post("/chit-due/payment", requireAdminAuth, async (req, res) => {
  try {
    const {
      chitOrderId,
      due_date,
      paymentMethod,
      payments,
      paymentMode,
      device_diagnostics_info,
      userId,
    } = req.body;

    const orderId = Number(chitOrderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid chitOrderId is required." });
    }

    if (!due_date) {
      return res.status(400).json({
        success: false,
        message: "due_date (YYYY-MM-DD) is required.",
      });
    }

    const targetDueDate = new Date(`${due_date}T00:00:00`);
    if (Number.isNaN(targetDueDate.getTime())) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid due_date format." });
    }

    // Format Payments array
    let paymentList = [];
    if (Array.isArray(payments) && payments.length > 0) {
      paymentList = payments;
    } else if (paymentMode && typeof paymentMode === "object") {
      paymentList = [paymentMode];
    } else {
      return res
        .status(400)
        .json({ success: false, message: "Payment details are required." });
    }

    // Validate Payment Modes
    const allowedPaymentModes = ["cash", "online payment", "card", "upi"];
    let formattedPaymentModes = [];
    let paymentTotal = 0;

    for (let i = 0; i < paymentList.length; i++) {
      const item = paymentList[i];
      const mode = String(item.payment_mode || item.type || "")
        .trim()
        .toLowerCase();
      const amt = Number(item.amount);

      if (!allowedPaymentModes.includes(mode)) {
        return res.status(400).json({
          success: false,
          message: `Invalid payment mode '${mode}' at entry #${i + 1}.`,
        });
      }
      if (!Number.isFinite(amt) || amt <= 0) {
        return res.status(400).json({
          success: false,
          message: `Valid positive amount required at entry #${i + 1}.`,
        });
      }

      if (
        mode === "online payment" &&
        ((!item.bank_account && !item.bankAccount) ||
          (!item.bank_name && !item.bankName) ||
          (!item.transaction_id && !item.transactionId))
      ) {
        return res.status(400).json({
          success: false,
          message: `Bank account, Bank name, and Transaction ID required for online payment #${i + 1}.`,
        });
      }
      if (
        mode === "card" &&
        ((!item.bank_name && !item.bankName) ||
          (!item.transaction_id && !item.transactionId))
      ) {
        return res.status(400).json({
          success: false,
          message: `Bank name and Transaction ID required for card payment #${i + 1}.`,
        });
      }
      if (mode === "upi" && !item.transaction_id && !item.transactionId) {
        return res.status(400).json({
          success: false,
          message: `Transaction ID required for UPI payment #${i + 1}.`,
        });
      }

      const cleanObj = {
        type: mode,
        amount: amt,
      };
      if (item.bank_account || item.bankAccount)
        cleanObj.bank_account = String(item.bank_account || item.bankAccount);
      if (item.bank_name || item.bankName)
        cleanObj.bank_name = String(item.bank_name || item.bankName);
      if (item.transaction_id || item.transactionId)
        cleanObj.transaction_id = String(
          item.transaction_id || item.transactionId,
        );
      if (item.notes) cleanObj.notes = String(item.notes);

      formattedPaymentModes.push(cleanObj);
      paymentTotal += amt;
    }

    const collectedBy = String(req.user.id);
    const now = new Date();
    const paidDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const paidTime = new Date(
      1970,
      0,
      1,
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
    );

    // Execute atomic transaction
    const newTx = await prisma.$transaction(async (tx) => {
      const order = await tx.amigoChitOrder.findUnique({
        where: { id: orderId },
        include: { transactions: true },
      });

      if (!order) {
        throw new Error("Chit order not found.");
      }

      const scheme = await tx.amigoChitPlan.findUnique({
        where: { id: order.schemeId },
      });

      if (!scheme) {
        throw new Error("Associated Chit Plan not found.");
      }

      const schedule = buildChitDueSchedule({
        order,
        scheme,
        transactions: order.transactions || [],
        today: now,
      });

      const targetDue = schedule.dues.find(
        (d) => d.due_date === formatDateISO(targetDueDate),
      );
      if (!targetDue) {
        throw new Error(
          `Due date ${formatDateISO(targetDueDate)} is not part of the active chit schedule.`,
        );
      }

      if (!targetDue.can_collect) {
        throw new Error("This due is outside the allowed payment window.");
      }

      if (targetDue.balance_amount <= 0) {
        throw new Error(
          `Due for ${formatDateISO(targetDueDate)} is already fully paid.`,
        );
      }

      if (paymentTotal > targetDue.balance_amount) {
        throw new Error(
          `Payment amount (₹${paymentTotal}) exceeds the outstanding balance for this due (₹${targetDue.balance_amount}).`,
        );
      }

      const paymentEntry = await tx.amigoChitOrdersPayments.create({
        data: {
          orderId: order.id,
          orderNumber: order.passbookNumber,
          receiptNumber: order.passbookNumber,
          employeeId: Number(req.user.id),
          customerId: String(order.userId),
          amount: String(paymentTotal),
          goldRate: String(order.todayRate ?? 0),
          goldWeight: String(order.weight ?? 0),
          paymentMode: formattedPaymentModes[0]?.type || "cash",
          paymentStatus: 1,
          transactionStatus: "success",
          created: new Date().toISOString(),
          salesperson: order.salesPerson || String(req.user.id),
          source: "chit_due_payment",
          otherData: JSON.stringify({
            due_date: formatDateISO(targetDueDate),
            due_number: targetDue.due_number,
            payment_count: formattedPaymentModes.length,
          }),
        },
      });

      const transaction = await tx.amigoChitTransaction.create({
        data: {
          chitOrderId: order.id,
          paidDate,
          dueDate: targetDueDate,
          time: paidTime,
          amount: paymentTotal,
          weight: order.weight,
          todayRate: order.todayRate,
          paymentMethod: paymentMethod === "ONE" ? "ONE" : "ZERO",
          paymentMode: formattedPaymentModes,
          collectedBy,
          salesPerson: order.salesPerson || collectedBy,
        },
      });

      return {
        paymentEntry,
        transaction,
        order,
        scheme,
      };
    });

    try {
      await createUserActivity({
        activityType: "CHIT_DUE_PAYMENT",
        userId: userId,
        orderId: chitOrderId,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("createUserActivity failed:", activityErr.message);
    }

    // =========================================================
    // GENERATE CHIT DUE PAYMENT RECEIPT
    // =========================================================

    let invoicePdf = null;
    let invoiceUrl = null;

    try {
      invoiceUrl = `${process.env.BASE_URL}/api/chit/order/${newTx.order.id}/due-payment-receipt`;

      console.log("Chit Due Payment Invoice URL:", invoiceUrl);

      const customer = await prisma.amigoUsers.findUnique({
        where: { id: newTx.order.userId },
        select: {
          id: true,
          customerId: true,
          email: true,
          phoneNumber: true,
          fullName: true,
          address: true,
        },
      });

      // Calculate remaining balance for this due
      const targetDueDateString = formatDateISO(newTx.transaction.dueDate);

      const freshSchedule = buildChitDueSchedule({
        order: newTx.order,
        scheme: newTx.scheme,
        transactions: [...(newTx.order.transactions || []), newTx.transaction],
        today: new Date(),
      });

      const paidDue = freshSchedule.dues.find(
        (d) => d.due_date === targetDueDateString,
      );

      const balanceAmount = paidDue?.balance_amount ?? 0;

      invoicePdf = await generateInvoicePdf({
        type: "CHIT_DUE_PAYMENT",
        data: {
          customerName: customer?.fullName || "",
          customerId: customer?.customerId || customer?.id || "",
          phoneNumber: customer?.phoneNumber || "",
          email: customer?.email || "",
          address: customer?.address || "",
          receiptNumber:
            newTx.paymentEntry.receiptNumber ||
            newTx.order.passbookNumber ||
            "",
          receiptDate:
            newTx.paymentEntry.created ||
            newTx.transaction.paidDate ||
            new Date(),
          passbookNumber: newTx.order.passbookNumber || "",
          schemeName: newTx.scheme.planName || "",
          metalType: newTx.order.metalType || "",
          weight: Number(newTx.order.weight || 0),
          goldRate: Number(newTx.order.todayRate || 0),
          salesPerson:
            newTx.order.salesPerson ||
            String(newTx.transaction.collectedBy || ""),
          dueNumber: paidDue?.due_number || "",
          dueDate: newTx.transaction.dueDate,
          paidDate: newTx.transaction.paidDate,
          dueAmount:
            paidDue?.due_amount ??
            paidDue?.amount ??
            Number(newTx.transaction.amount || 0),
          amount: Number(newTx.transaction.amount || 0),
          balanceAmount: Number(balanceAmount || 0),
          paymentMethod:
            newTx.transaction.paymentMethod === "ONE" ? "Automatic" : "Manual",
          paymentMode:
            formattedPaymentModes.length > 1
              ? formattedPaymentModes.map((p) => p.type).join(", ")
              : formattedPaymentModes[0]?.type || "cash",
          paymentStatus: "Success",
          transactionStatus: newTx.paymentEntry.transactionStatus || "success",
          transactionId:
            formattedPaymentModes
              .map((p) => p.transaction_id)
              .filter(Boolean)
              .join(", ") || "",
          bankName:
            formattedPaymentModes
              .map((p) => p.bank_name)
              .filter(Boolean)
              .join(", ") || "",
          bankAccount:
            formattedPaymentModes
              .map((p) => p.bank_account)
              .filter(Boolean)
              .join(", ") || "",
          payments: formattedPaymentModes,
        },
      });

      console.log("Chit due payment invoice generated successfully");
      console.log(
        "Chit due payment invoice is Buffer:",
        Buffer.isBuffer(invoicePdf),
      );
      console.log(
        "Chit due payment invoice size:",
        Buffer.isBuffer(invoicePdf) ? invoicePdf.length : null,
      );
    } catch (invoiceErr) {
      console.error(
        "Chit due payment invoice generation failed:",
        invoiceErr.message,
      );

      console.error(invoiceErr.stack);

      invoicePdf = null;
      invoiceUrl = null;
    }

    try {
      const customer = await prisma.amigoUsers.findUnique({
        where: { id: newTx.order.userId },
        select: {
          id: true,
          customerId: true,
          email: true,
          phoneNumber: true,
          fullName: true,
        },
      });

      console.log("Entered Notification");

      const notificationValues = {
        NAME: customer?.fullName || "",
        CUSTOMER_ID: String(
          customer?.customerId || customer?.id || newTx.order.userId || "",
        ),
        MOBILE_NUMBER: customer?.phoneNumber || "",
        PASSBOOK: newTx.order.passbookNumber || "",
        AMOUNT: String(paymentTotal),
        DUE_AMOUNT: String(newTx.transaction.amount || paymentTotal || 0),
        SCHEME: newTx.scheme.planName || "",
        METAL: newTx.order.metalType || "",
        WEIGHT: String(newTx.order.weight || 0),
        RATE: String(newTx.order.todayRate || 0),
        DUE_NUMBER: String(
          newTx.transaction.dueDate
            ? formatDateISO(newTx.transaction.dueDate)
            : "",
        ),
        DUE_DATE: formatDateISO(newTx.transaction.dueDate),
        PAYMENT_DATE: formatDateISO(newTx.transaction.paidDate),
        PAYMENT_MODE:
          formattedPaymentModes.length > 1
            ? formattedPaymentModes.map((p) => p.type).join(", ")
            : formattedPaymentModes[0]?.type || "",
        PAYMENT_METHOD:
          newTx.transaction.paymentMethod === "ONE" ? "Automatic" : "Manual",
        STATUS: "Success",
        TRANSACTION_STATUS: newTx.paymentEntry.transactionStatus || "success",
        TRANSACTION_ID:
          formattedPaymentModes
            .map((p) => p.transaction_id)
            .filter(Boolean)
            .join(", ") || "",
        BANK_NAME:
          formattedPaymentModes
            .map((p) => p.bank_name)
            .filter(Boolean)
            .join(", ") || "",
        BANK_ACCOUNT:
          formattedPaymentModes
            .map((p) => p.bank_account)
            .filter(Boolean)
            .join(", ") || "",
        INVOICE_URL: invoiceUrl || "",
      };

      console.log("Chit due payment notification values:", notificationValues);

      // =========================================================
      // EMAIL / WHATSAPP / SMS / OTHER TEMPLATE CHANNELS
      // =========================================================

      await sendNotification({
        message_type: "template",
        purpose: "common_reports_pdf",
        userId: newTx.order.userId,
        email: customer?.email || null,
        mobileNumber: normalizeMobile(customer?.phoneNumber),
        values: notificationValues,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        attachments: invoicePdf
          ? [
              {
                filename: `Chit-Due-Receipt-${newTx.order.passbookNumber || newTx.order.id}.pdf`,
                content: invoicePdf,
                contentType: "application/pdf",
              },
            ]
          : [],
        invoicePdf: invoicePdf || null,
      });

      // =========================================================
      // PUSH NOTIFICATION
      // =========================================================

      await sendNotification({
        message_type: "push",
        purpose: "common_reports_pdf",
        userId: newTx.order.userId,
        values: notificationValues,
        data: {
          orderId: String(newTx.order.id),
          paymentId: String(newTx.paymentEntry.id),
          transactionId: String(newTx.transaction.id),
          passbookNumber: String(newTx.order.passbookNumber || ""),
          amount: String(paymentTotal),
          dueDate: formatDateISO(newTx.transaction.dueDate),
          invoiceUrl: invoiceUrl || "",
          type: "CHIT_DUE_PAYMENT",
        },
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("Chit due payment notification failed:", notifyErr.message);

      console.error(notifyErr.stack);
    }

    return res.status(201).json({
      success: true,
      message: "Chit due payment collected successfully.",
      data: {
        transaction_id: newTx.transaction.id,
        payment_id: newTx.paymentEntry.id,
        chit_order_id: newTx.transaction.chitOrderId,
        due_date: formatDateISO(newTx.transaction.dueDate),
        paid_date: formatDateISO(newTx.transaction.paidDate),
        amount: Number(newTx.transaction.amount),
        collected_by: newTx.transaction.collectedBy,
      },
    });
  } catch (error) {
    console.error("Chit Due Payment Error:", error);
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to collect chit due payment.",
    });
  }
});

async function handleGetChitTransactions(req, res) {
  try {
    const chitId = Number(req.params.id);
    if (!Number.isInteger(chitId) || chitId <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Valid Chit Order ID is required." });
    }

    const transactions = await prisma.amigoChitTransaction.findMany({
      where: { chitOrderId: chitId },
      orderBy: { paidDate: "asc" },
    });

    const formatted = transactions.map((tx) => ({
      id: tx.id,
      paid_date: formatDateISO(tx.paidDate),
      due_date: formatDateISO(tx.dueDate),
      time: tx.time,
      amount: Number(tx.amount),
      payment_method: tx.paymentMethod === "ZERO" ? "0" : "1",
      payment_method_label:
        tx.paymentMethod === "ZERO" ? "Manual" : "Automatic",
      payment_mode: tx.paymentMode,
      collected_by: tx.collectedBy,
      sales_person: tx.salesPerson,
      created_at: tx.createdAt,
    }));

    return res.status(200).json({
      success: true,
      data: formatted,
      count: formatted.length,
    });
  } catch (error) {
    console.error("Fetch Transactions Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch transaction history.",
    });
  }
}

router.post(
  "/chit-due/transactions/:id",
  requireAdminAuth,
  handleGetChitTransactions,
);

router.get(
  "/chit-due/transactions/:id",
  requireAdminAuth,
  handleGetChitTransactions,
);

router.post("/chit-plan/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate,
      toDate,
      metalType,
      purity,
      status,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const pageNumber = Math.max(Number(page) || 1, 1);

    const limitNumber = Math.max(Number(limit) || 10, 1);

    const skip = (pageNumber - 1) * limitNumber;

    // ----------------------------------------
    // WHERE
    // ----------------------------------------

    const where = {};

    // ----------------------------------------
    // Search
    // Plan Type / Plan Name
    // ----------------------------------------

    if (search?.trim()) {
      where.OR = [
        {
          planType: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          planName: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // ----------------------------------------
    // Date Filter
    // ----------------------------------------

    // ========================================
    // DATE FILTER - ASIA/KOLKATA
    // ========================================

    if (fromDate || toDate) {
      where.createdAt = {};

      // ----------------------------------------
      // FROM DATE
      // ----------------------------------------

      if (fromDate) {
        const startDate = DateTime.fromISO(String(fromDate), {
          zone: "Asia/Kolkata",
        });

        if (!startDate.isValid) {
          return res.status(400).json({
            success: false,
            message: "Invalid from date.",
          });
        }

        where.createdAt.gte = startDate.startOf("day").toUTC().toJSDate();
      }

      // ----------------------------------------
      // TO DATE
      // ----------------------------------------

      if (toDate) {
        const endDate = DateTime.fromISO(String(toDate), {
          zone: "Asia/Kolkata",
        });

        if (!endDate.isValid) {
          return res.status(400).json({
            success: false,
            message: "Invalid to date.",
          });
        }

        where.createdAt.lte = endDate.endOf("day").toUTC().toJSDate();
      }
    }

    if (metalType?.trim()) {
      where.metalType = metalType.trim();
    }

    if (purity?.trim()) {
      where.purity = purity.trim().toLowerCase();
    }

    if (status !== undefined && status !== null && status !== "") {
      const parsedStatus = Number(status);

      if (!Number.isInteger(parsedStatus) || ![0, 1].includes(parsedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status.",
        });
      }

      where.status = parsedStatus;
    }

    // ----------------------------------------
    // Allowed Sort Fields
    // ----------------------------------------

    const allowedSortFields = [
      "planType",
      "planName",
      "metalType",
      "purity",
      "planFrequency",
      "pastDueCountLimit",
      "advanceDueCountLimit",
      "status",
      "createdAt",
    ];

    const validSortField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";

    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    // ----------------------------------------
    // Fetch
    // ----------------------------------------

    const [plans, totalCount, coupons] = await Promise.all([
      prisma.amigoChitPlan.findMany({
        where,

        orderBy: {
          [validSortField]: validSortOrder,
        },

        skip,
        take: limitNumber,
      }),

      prisma.amigoChitPlan.count({
        where,
      }),

      // ----------------------------------------
      // Fetch all active coupons
      // ----------------------------------------
      prisma.amigoCouponCode.findMany({
        include: {
          couponUsers: {
            include: {
              user: {
                select: {
                  id: true,
                  customerId: true,
                  fullName: true,
                  phoneNumber: true,
                },
              },
            },
          },
        },
      }),
    ]);
    console.log("RAW COUPONS:", JSON.stringify(coupons, null, 2));
    // ----------------------------------------
    // Map coupons onto each plan
    // ----------------------------------------

    const couponMap = new Map(coupons.map((c) => [c.id, c]));
    const couponCodeMap = new Map(
      coupons.map((c) => [c.couponCode ?? c.couponLabel, c]),
    );

    const plansWithCoupons = plans.map((plan) => ({
      ...plan,
      giftVoucher: plan.giftVoucherId
        ? (couponMap.get(plan.giftVoucherId) ?? null)
        : null,
      gift: plan.giftId ? (couponCodeMap.get(plan.giftId) ?? null) : null,
      offer: plan.offerProductId
        ? (couponCodeMap.get(plan.offerProductId) ?? null)
        : null,
    }));

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const totalPages = Math.ceil(totalCount / limitNumber);

    // ----------------------------------------
    // Response
    // ----------------------------------------

    return res.status(200).json({
      success: true,

      data: plansWithCoupons,

      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages,
        totalCount,
      },
    });
  } catch (error) {
    console.error("Failed to fetch chit plans:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch chit plans.",
    });
  }
});




router.post("/chit-scheme/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate = null,
      toDate = null,
      sortField = "",
      sortOrder = "",
    } = req.body;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    // ── 1. Build where clause ─────────────────────────────────
    const where = {
      status: {
        not: "2",
      },
    };

    // Date range filter
    if (fromDate || toDate) {
      where.date = {};
      if (fromDate) where.date.gte = new Date(fromDate);
      if (toDate) where.date.lte = new Date(toDate);
    }

    // Search — by passbook number or sales person
    // (customer name and scheme name resolved after fetch)
    if (search) {
      where.OR = [
        { passbookNumber: { contains: search, mode: "insensitive" } },
        { salesPerson: { contains: search, mode: "insensitive" } },
      ];
    }

    // ── 2. Build orderBy ──────────────────────────────────────
    const allowedSortFields = {
      date: "date",
      weight: "weight",
      todayRate: "todayRate",
      paymentMethod: "paymentMethod",
      totalPayable: "totalPayable",
    };

    const orderBy = allowedSortFields[sortField]
      ? {
          [allowedSortFields[sortField]]: sortOrder === "desc" ? "desc" : "asc",
        }
      : { id: "desc" };

    // ── 3. Fetch orders + total count ─────────────────────────
    const [orders, totalCount] = await prisma.$transaction([
      prisma.amigoChitOrder.findMany({
        where,
        orderBy,
        skip,
        take,
        select: {
          id: true,
          userId: true,
          schemeId: true,
          passbookNumber: true,
          passbookSeries: true,
          salesPerson: true,
          date: true,
          time: true,
          weight: true,
          todayRate: true,
          paymentMode: true,
          paymentMethod: true,
          totalPayable: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.amigoChitOrder.count({ where }),
    ]);

    // ── 4. Batch fetch users + plans ──────────────────────────
    const userIds = [...new Set(orders.map((o) => o.userId))];
    const planIds = [...new Set(orders.map((o) => o.schemeId))];

    const [users, plans] = await Promise.all([
      prisma.amigoUsers.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
        },
      }),
      prisma.amigoChitPlan.findMany({
        where: { id: { in: planIds } },
        select: {
          id: true,
          planName: true,
          metalType: true,
          purity: true,
        },
      }),
    ]);

    const userMap = Object.fromEntries(users.map((u) => [u.id, u]));
    const planMap = Object.fromEntries(plans.map((p) => [p.id, p]));

    // ── 5. Enrich orders ──────────────────────────────────────
    const data = orders.map((o) => {
      const user = userMap[o.userId] || null;
      const plan = planMap[o.schemeId] || null;

      // payment_method: ZERO="0"=Manual, ONE="1"=Automatic
      const paymentMethodRaw = o.paymentMethod; // "ZERO" or "ONE"
      const paymentMethodValue = paymentMethodRaw === "ONE" ? "1" : "0";
      const paymentMethodLabel =
        paymentMethodRaw === "ONE" ? "Automatic" : "Manual";

      return {
        id: o.id,
        date: o.date,
        time: o.time,
        weight: o.weight ? o.weight.toString() : null,
        today_rate: o.todayRate ? o.todayRate.toString() : null,
        total_payable: o.totalPayable ? o.totalPayable.toString() : null,
        payment_method: paymentMethodValue,
        payment_method_label: paymentMethodLabel,
        passbook_number: o.passbookNumber || null,
        passbook_series: o.passbookSeries || null,
        sales_person: o.salesPerson || null,
        status: o.status,
        created_at: o.createdAt,

        // ── Customer (what frontend expects: chit.customer.name / .mobile)
        customer: user
          ? {
              id: user.id,
              name: user.fullName || "-",
              mobile: user.phoneNumber || null,
            }
          : null,

        // ── Scheme (what frontend expects: chit.scheme.name)
        scheme: plan
          ? {
              id: plan.id,
              name: plan.planName || "-",
              metal_type: plan.metalType || "",
              purity: plan.purity || "",
            }
          : null,
      };
    });

    // ── 6. Apply search on resolved customer/scheme names ─────
    const filtered = search
      ? data.filter(
          (o) =>
            o.customer?.name?.toLowerCase().includes(search.toLowerCase()) ||
            o.scheme?.name?.toLowerCase().includes(search.toLowerCase()) ||
            o.passbook_number?.toLowerCase().includes(search.toLowerCase()) ||
            o.sales_person?.toLowerCase().includes(search.toLowerCase()),
        )
      : data;

    // ── 7. Return response ────────────────────────────────────
    return res.status(200).json({
      success: true,
      message: "Chit orders fetched successfully.",
      data: filtered,
      pagination: {
        totalCount,
        totalPages: Math.ceil(totalCount / take),
        page: Number(page),
        limit: take,
      },
    });
  } catch (err) {
    console.error("chit-scheme/list error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

// ── DELETE chit-scheme/delete/:id ────────────────────────
router.delete("/chit-scheme/delete/:id", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid chit order ID." });
    }

    const existing = await prisma.amigoChitOrder.findFirst({ where: { id } });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Chit order not found." });
    }

    await prisma.amigoChitOrder.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: "Chit order deleted successfully.",
    });
  } catch (err) {
    console.error("chit-scheme/delete error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/chit-plan", upload.single("image"), async (req, res) => {
  try {
    const {
      id,
      planType,
      planName,
      metalType,
      purity,
      isPersonal,
      isNominee,
      personalChitType,
      nomineeChitType,
      benefitType,
      benefitConfig,
      applyOnWastage,
      applyNoMakingCharges,
      planFrequency,
      frequencyAmounts,
      pastDueCountLimit,
      advanceDueCountLimit,
      description,
      benefits,
      giftEnabled,
      giftMandatory,
      giftId,
      giftVoucherEnabled,
      giftVoucherId,
      offerEnabled,
      offerProductId,
      status,
      device_diagnostics_info = {},
    } = req.body;

    // ========================================
    // BASIC DETAILS
    // ========================================

    if (!planType || !planType.trim()) {
      return res.status(400).json({
        success: false,
        message: "Plan type is required.",
      });
    }

    if (!planName || !planName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Plan name is required.",
      });
    }

    const cleanedMetalType = String(metalType || "").toLowerCase();

    // ========================================
    // HELPERS
    // ========================================

    const parseBoolean = (value, defaultValue = false) => {
      if (value === undefined || value === null || value === "") {
        return defaultValue;
      }

      if (value === true || value === "true" || value === 1 || value === "1") {
        return true;
      }

      if (
        value === false ||
        value === "false" ||
        value === 0 ||
        value === "0"
      ) {
        return false;
      }

      return defaultValue;
    };

    const toInt = (value) => {
      const number = Number(value);

      return Number.isInteger(number) ? number : null;
    };

    const toPercent = (value) => {
      const number = Number(value);

      return Number.isFinite(number) && number >= 0 && number <= 100
        ? number
        : null;
    };

    const parseJson = (value) => {
      if (typeof value !== "string") {
        return value;
      }

      return JSON.parse(value);
    };

    const parsedApplyOnWastage = parseBoolean(applyOnWastage);

    const parsedApplyNoMakingCharges = parseBoolean(applyNoMakingCharges);

    const parsedGiftEnabled = parseBoolean(giftEnabled);

    const parsedGiftVoucherEnabled = parseBoolean(giftVoucherEnabled);

    const parsedOfferEnabled = parseBoolean(offerEnabled);

    // ========================================
    // APPLY BENEFITS
    // ========================================

    const BENEFIT_TYPES = ["wastage_making", "first_last", "days_interest"];

    const MAX_INTEREST_DAYS = 330;

    const MAX_CHARGE_DURATION = 11;

    const cleanedBenefitType = String(benefitType || "").toLowerCase();

    let parsedBenefitConfig;

    try {
      parsedBenefitConfig = parseJson(benefitConfig);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: "Invalid benefit config format.",
      });
    }

    if (!parsedBenefitConfig || typeof parsedBenefitConfig !== "object") {
      return res.status(400).json({
        success: false,
        message: "Benefit config must be a valid object.",
      });
    }

    let normalizedBenefitConfig = {};

    let normalizedApplyOnWastage = parsedApplyOnWastage;

    let normalizedApplyNoMakingCharges = parsedApplyNoMakingCharges;

    // ----------------------------------------
    // Wastage & Making charges
    // ----------------------------------------

    if (cleanedBenefitType === "wastage_making") {
      if (!parsedApplyOnWastage && !parsedApplyNoMakingCharges) {
        return res.status(400).json({
          success: false,
          message: "Enable Apply No Wastage or Apply No Making Charges.",
        });
      }

      const normalizeCharges = (rows, label, enabled) => {
        if (!enabled) {
          return [];
        }

        if (!Array.isArray(rows) || rows.length === 0) {
          throw new Error(`${label} rows are required.`);
        }

        const durations = new Set();

        return rows.map((row) => {
          const duration = toInt(row?.duration);

          const percentage = toPercent(row?.percentage);

          if (
            duration === null ||
            duration < 1 ||
            duration > MAX_CHARGE_DURATION
          ) {
            throw new Error(
              `${label} duration must be between 1 and ${MAX_CHARGE_DURATION}.`,
            );
          }

          if (percentage === null) {
            throw new Error(`${label} percentage must be between 0 and 100.`);
          }

          if (durations.has(duration)) {
            throw new Error(`${label} has duplicate duration ${duration}.`);
          }

          durations.add(duration);

          return { duration, percentage };
        });
      };

      try {
        normalizedBenefitConfig = {
          wastage: normalizeCharges(
            parsedBenefitConfig.wastage,
            "Wastage",
            parsedApplyOnWastage,
          ),

          makingCharges: normalizeCharges(
            parsedBenefitConfig.makingCharges,
            "Making charges",
            parsedApplyNoMakingCharges,
          ),
        };
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }
    }

    // ----------------------------------------
    // First or last plan amount
    // ----------------------------------------

    if (cleanedBenefitType === "first_last") {
      const position = String(
        parsedBenefitConfig.firstLast?.position || "",
      ).toLowerCase();

      const dueCount = toInt(parsedBenefitConfig.firstLast?.dueCount);

      if (!["first", "last"].includes(position)) {
        return res.status(400).json({
          success: false,
          message: "Plan amount position must be first or last.",
        });
      }

      if (dueCount === null || dueCount < 1) {
        return res.status(400).json({
          success: false,
          message: "Due count must be a whole number of 1 or more.",
        });
      }

      normalizedBenefitConfig = {
        firstLast: { position, dueCount },
      };

      normalizedApplyOnWastage = false;

      normalizedApplyNoMakingCharges = false;
    }

    // ----------------------------------------
    // Days wise interest
    // ----------------------------------------

    if (cleanedBenefitType === "days_interest") {
      const rows = parsedBenefitConfig.daysInterest;

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "At least one days wise interest row is required.",
        });
      }

      const ranges = [];

      for (const row of rows) {
        const fromDay = toInt(row?.fromDay);

        const toDay = toInt(row?.toDay);

        const percentage = toPercent(row?.percentage);

        if (fromDay === null || fromDay < 1) {
          return res.status(400).json({
            success: false,
            message: "Start day must be 1 or more.",
          });
        }

        if (toDay === null || toDay < fromDay) {
          return res.status(400).json({
            success: false,
            message: "To day cannot be less than start day.",
          });
        }

        if (fromDay > MAX_INTEREST_DAYS || toDay > MAX_INTEREST_DAYS) {
          return res.status(400).json({
            success: false,
            message: `Days cannot go beyond ${MAX_INTEREST_DAYS}.`,
          });
        }

        if (percentage === null) {
          return res.status(400).json({
            success: false,
            message: "Interest percentage must be between 0 and 100.",
          });
        }

        const clash = ranges.find(
          (range) => fromDay <= range.toDay && toDay >= range.fromDay,
        );

        if (clash) {
          return res.status(400).json({
            success: false,
            message: `Days ${fromDay}-${toDay} overlaps with ${clash.fromDay}-${clash.toDay}.`,
          });
        }

        ranges.push({ fromDay, toDay, percentage });
      }

      normalizedBenefitConfig = { daysInterest: ranges };

      normalizedApplyOnWastage = false;

      normalizedApplyNoMakingCharges = false;
    }

    // ========================================
    // PLAN FREQUENCY
    // ========================================

    let parsedPlanFrequency;

    try {
      parsedPlanFrequency = parseJson(planFrequency);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: "Invalid plan frequency format.",
      });
    }

    if (
      !Array.isArray(parsedPlanFrequency) ||
      parsedPlanFrequency.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "At least one plan frequency is required.",
      });
    }

    const allowedFrequencies = [
      "daily",
      "weekly",
      "monthly",
      "flexible",
      "onetime",
    ];

    const invalidFrequencies = parsedPlanFrequency.filter(
      (frequency) =>
        !allowedFrequencies.includes(String(frequency).toLowerCase()),
    );

    if (invalidFrequencies.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid plan frequency.",
      });
    }

    parsedPlanFrequency = [
      ...new Set(
        parsedPlanFrequency.map((frequency) => String(frequency).toLowerCase()),
      ),
    ];

    let parsedFrequencyAmounts;

    try {
      parsedFrequencyAmounts = parseJson(frequencyAmounts);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: "Invalid frequency amounts format.",
      });
    }

    if (
      parsedFrequencyAmounts !== null &&
      typeof parsedFrequencyAmounts !== "object"
    ) {
      return res.status(400).json({
        success: false,
        message: "Frequency amounts must be a valid object.",
      });
    }

    const validateAmount = (amount) => {
      const value = Number(amount);

      return Number.isFinite(value) && value >= 0;
    };

    const validateFrequencyConfig = (frequency, config) => {
      if (!parsedPlanFrequency.includes(frequency)) {
        return null;
      }

      if (!config || typeof config !== "object") {
        return `${frequency} configuration is required.`;
      }

      if (config.enabled !== undefined && !parseBoolean(config.enabled)) {
        return `${frequency} must be enabled.`;
      }

      if (
        !config.paymentMethod ||
        !["all", "automatic", "manual"].includes(
          String(config.paymentMethod).toLowerCase(),
        )
      ) {
        return `${frequency} payment method must be All, Automatic or Manual.`;
      }

      const customAmount = parseBoolean(config.customAmount);

      if (!customAmount) {
        if (!Array.isArray(config.amounts) || config.amounts.length === 0) {
          return `${frequency} must have at least one amount.`;
        }

        const invalidAmounts = config.amounts.some(
          (amount) => !validateAmount(amount),
        );

        if (invalidAmounts) {
          return `${frequency} contains invalid amount values.`;
        }
      }

      if (!validateAmount(config.minAmount)) {
        return `${frequency} minimum amount is required.`;
      }

      if (!validateAmount(config.maxAmount)) {
        return `${frequency} maximum amount is required.`;
      }

      if (Number(config.maxAmount) < Number(config.minAmount)) {
        return `${frequency} maximum amount cannot be less than minimum amount.`;
      }

      const amountsOutsideLimits = Array.isArray(config.amounts)
        ? config.amounts.some((amount) => {
            const numericAmount = Number(amount);

            return (
              Number.isFinite(numericAmount) &&
              (numericAmount <= Number(config.minAmount) ||
                numericAmount > Number(config.maxAmount))
            );
          })
        : false;

      if (amountsOutsideLimits) {
        return `${frequency} amounts must be greater than the minimum and no more than the maximum amount.`;
      }

      return null;
    };

    for (const frequency of parsedPlanFrequency) {
      const error = validateFrequencyConfig(
        frequency,
        parsedFrequencyAmounts?.[frequency],
      );

      if (error) {
        return res.status(400).json({
          success: false,
          message: error,
        });
      }
    }

    // ========================================
    // DUE COUNT LIMITS
    // ========================================

    const parsedPastDueCountLimit = toInt(pastDueCountLimit);

    const parsedAdvanceDueCountLimit = toInt(advanceDueCountLimit);

    // ========================================
    // GIFT
    // ========================================

    let parsedGiftMandatory = null;
    let parsedGiftId = null;

    if (parsedGiftEnabled) {
      parsedGiftMandatory = parseBoolean(giftMandatory);

      if (!giftId) {
        return res.status(400).json({
          success: false,
          message: "Gift is required when gift is enabled.",
        });
      }

      parsedGiftId = String(giftId);
    }

    // ========================================
    // GIFT VOUCHER
    // ========================================

    let parsedGiftVoucherId = null;

    if (parsedGiftVoucherEnabled) {
      if (!giftVoucherId) {
        return res.status(400).json({
          success: false,
          message: "Gift voucher is required when gift voucher is enabled.",
        });
      }

      parsedGiftVoucherId = Number(giftVoucherId);

      if (!Number.isInteger(parsedGiftVoucherId) || parsedGiftVoucherId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid gift voucher ID.",
        });
      }
    }

    // ========================================
    // OFFER
    // ========================================

    let parsedOfferProductId = null;

    if (parsedOfferEnabled) {
      if (!offerProductId) {
        return res.status(400).json({
          success: false,
          message: "Offer product is required when offer is enabled.",
        });
      }

      parsedOfferProductId = String(offerProductId);
    }

    // ========================================
    // STATUS
    // ========================================

    const parsedStatus =
      status === undefined || status === null || status === ""
        ? 0
        : Number(status);

    if (![0, 1].includes(parsedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Status must be 0 (Publish) or 1 (Unpublish).",
      });
    }

    // ========================================
    // DATA
    // ========================================

    const planData = { 
      planType: planType.trim(),
      planName: planName.trim(),
      metalType: cleanedMetalType,
      purity: purity || null,
      isPersonal,
      isNominee,
      personalChitType: req.body.isPersonal === "1" ? personalChitType || null : "NEVER",
      nomineeChitType: req.body.isNominee === "1" ? nomineeChitType || null : "NEVER",

      ...(cleanedBenefitType && { benefitType: cleanedBenefitType }),
      ...(Object.keys(normalizedBenefitConfig).length > 0 && {
        benefitConfig: normalizedBenefitConfig,
      }),
      ...(normalizedApplyOnWastage && {
        applyOnWastage: normalizedApplyOnWastage,
      }),
      ...(normalizedApplyNoMakingCharges && {
        applyNoMakingCharges: normalizedApplyNoMakingCharges,
      }),

      planFrequency: parsedPlanFrequency,
      frequencyAmounts: parsedFrequencyAmounts,
      pastDueCountLimit: parsedPastDueCountLimit,
      advanceDueCountLimit: parsedAdvanceDueCountLimit,
      description: description?.trim() || null,
      benefits: benefits?.trim() || null,
      giftEnabled: parsedGiftEnabled,
      giftMandatory: parsedGiftMandatory,
      giftId: parsedGiftId,
      giftVoucherEnabled: parsedGiftVoucherEnabled,
      giftVoucherId: parsedGiftVoucherId,
      offerEnabled: parsedOfferEnabled,
      offerProductId: parsedOfferProductId,
      status: parsedStatus,
    };
    if (req.file) {
      planData.image = getImageUrl(req.file.filename);
    }

    // ========================================
    // UPDATE
    // ========================================

    if (id) {
      const planId = Number(id);

      if (!Number.isInteger(planId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid chit plan ID.",
        });
      }

      const existingPlan = await prisma.amigoChitPlan.findUnique({
        where: {
          id: planId,
        },
      });

      if (!existingPlan) {
        return res.status(404).json({
          success: false,
          message: "Chit plan not found.",
        });
      }

      const duplicatePlan = await prisma.amigoChitPlan.findFirst({
        where: {
          planName: {
            equals: planName.trim(),
            mode: "insensitive",
          },

          NOT: {
            id: planId,
          },
        },
      });

      if (duplicatePlan) {
        return res.status(409).json({
          success: false,
          message: "Plan name already exists.",
        });
      }

      const updatedPlan = await prisma.amigoChitPlan.update({
        where: {
          id: planId,
        },

        data: planData,
      });

      try {
        await createUserActivity({
          activityType: "update_chit_plan",
          userId: req.user?.id || null,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityError) {
        console.error(
          "Chit plan update activity failed:",
          activityError.message,
        );
      }

      return res.status(200).json({
        success: true,
        message: "Chit plan updated successfully.",
        data: updatedPlan,
      });
    }

    // ========================================
    // CREATE
    // ========================================

    const duplicatePlan = await prisma.amigoChitPlan.findFirst({
      where: {
        planName: {
          equals: planName.trim(),
          mode: "insensitive",
        },
      },
    });

    if (duplicatePlan) {
      return res.status(409).json({
        success: false,
        message: "Plan name already exists.",
      });
    }

    const plan = await prisma.amigoChitPlan.create({
      data: planData,
    });

    try {
      await createUserActivity({
        activityType: "add_chit_plan",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      console.error(
        "Chit plan creation activity failed:",
        activityError.message,
      );
    }

    return res.status(201).json({
      success: true,
      message: "Chit plan created successfully.",
      data: plan,
    });
  } catch (error) {
    console.error("Failed to create/update chit plan:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

router.post("/chit-plan/delete", requireAdminAuth, async (req, res) => {
  try {
    const { id, device_diagnostics_info = {} } = req.body;

    // ----------------------------------------
    // Validate ID
    // ----------------------------------------

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Chit plan ID is required.",
      });
    }

    const planId = Number(id);

    if (!Number.isInteger(planId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid chit plan ID.",
      });
    }

    // ----------------------------------------
    // Check Existing
    // ----------------------------------------

    const existingPlan = await prisma.amigoChitPlan.findUnique({
      where: {
        id: planId,
      },
    });

    if (!existingPlan) {
      return res.status(404).json({
        success: false,
        message: "Chit plan not found.",
      });
    }

    // ----------------------------------------
    // Delete
    // ----------------------------------------

    await prisma.amigoChitPlan.delete({
      where: {
        id: planId,
      },
    });

    try {
      await createUserActivity({
        activityType: "delete_chit_plan",
        userId: req.user?.id || null,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      console.error("Chit plan delete activity failed:", activityError.message);
    }

    return res.status(200).json({
      success: true,
      message: "Chit plan deleted successfully.",
    });
  } catch (error) {
    console.error("Failed to delete chit plan:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete chit plan.",
    });
  }
});

// ========================================
// CREATE / UPDATE POS MANAGEMENT
// ========================================

// router.post("/pos-management", requireAdminAuth, async (req, res) => {
//   try {
//     const { id, posMachineName, machineId, connectedBankAccount } = req.body;

//     // ========================================
//     // VALIDATION
//     // ========================================

//     if (!posMachineName || !posMachineName.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "POS Machine Name is required.",
//       });
//     }

//     if (!machineId || !machineId.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Machine ID is required.",
//       });
//     }

//     if (!connectedBankAccount || !connectedBankAccount.trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Connected Bank Account is required.",
//       });
//     }

//     // ========================================
//     // UPDATE
//     // ========================================

//     if (id) {
//       const posManagementId = Number(id);

//       if (!Number.isInteger(posManagementId)) {
//         return res.status(400).json({
//           success: false,
//           message: "Invalid POS Management ID.",
//         });
//       }

//       // ----------------------------------------
//       // Check existing record
//       // ----------------------------------------

//       const existingPos = await prisma.amigoPosManagement.findUnique({
//         where: {
//           id: posManagementId,
//         },
//       });

//       if (!existingPos) {
//         return res.status(404).json({
//           success: false,
//           message: "POS Management not found.",
//         });
//       }

//       // ----------------------------------------
//       // Update
//       // ----------------------------------------

//       const updatedPos = await prisma.amigoPosManagement.update({
//         where: {
//           id: posManagementId,
//         },

//         data: {
//           posMachineName: posMachineName.trim(),
//           machineId: machineId.trim(),
//           connectedBankAccount: connectedBankAccount.trim(),
//         },
//       });

//       return res.status(200).json({
//         success: true,
//         message: "POS Management updated successfully.",
//         data: updatedPos,
//       });
//     }

//     // ========================================
//     // CREATE
//     // ========================================

//     const posManagement = await prisma.amigoPosManagement.create({
//       data: {
//         posMachineName: posMachineName.trim(),
//         machineId: machineId.trim(),
//         connectedBankAccount: connectedBankAccount.trim(),
//       },
//     });

//     return res.status(201).json({
//       success: true,
//       message: "POS Management created successfully.",
//       data: posManagement,
//     });
//   } catch (error) {
//     console.error("Create/Update POS Management error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to create/update POS Management.",
//     });
//   }
// });

// // ========================================
// // LIST POS MANAGEMENT
// // ========================================

// router.post("/pos-management/list", requireAdminAuth, async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       search = "",
//       fromDate,
//       toDate,
//       sortField = "createdAt",
//       sortOrder = "desc",
//     } = req.body;

//     // ========================================
//     // PAGINATION
//     // ========================================

//     const pageNumber = Math.max(Number(page) || 1, 1);

//     const limitNumber = Math.max(Number(limit) || 10, 1);

//     const skip = (pageNumber - 1) * limitNumber;

//     // ========================================
//     // WHERE
//     // ========================================

//     const where = {};

//     // ========================================
//     // SEARCH
//     // ========================================

//     if (search?.trim()) {
//       where.OR = [
//         {
//           posMachineName: {
//             contains: search.trim(),
//             mode: "insensitive",
//           },
//         },
//         {
//           machineId: {
//             contains: search.trim(),
//             mode: "insensitive",
//           },
//         },
//         {
//           connectedBankAccount: {
//             contains: search.trim(),
//             mode: "insensitive",
//           },
//         },
//       ];
//     }

//     // ========================================
//     // DATE FILTER
//     // ========================================

//     if (fromDate || toDate) {
//       where.createdAt = {};

//       if (fromDate) {
//         const startDate = new Date(fromDate);

//         startDate.setHours(0, 0, 0, 0);

//         where.createdAt.gte = startDate;
//       }

//       if (toDate) {
//         const endDate = new Date(toDate);

//         endDate.setHours(23, 59, 59, 999);

//         where.createdAt.lte = endDate;
//       }
//     }

//     // ========================================
//     // ALLOWED SORT FIELDS
//     // ========================================

//     const allowedSortFields = [
//       "posMachineName",
//       "machineId",
//       "connectedBankAccount",
//       "createdAt",
//       "updatedAt",
//     ];

//     const validSortField = allowedSortFields.includes(sortField)
//       ? sortField
//       : "createdAt";

//     const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

//     // ========================================
//     // FETCH
//     // ========================================

//     const [posManagement, totalCount] = await Promise.all([
//       prisma.amigoPosManagement.findMany({
//         where,

//         orderBy: {
//           [validSortField]: validSortOrder,
//         },

//         skip,

//         take: limitNumber,
//       }),

//       prisma.amigoPosManagement.count({
//         where,
//       }),
//     ]);

//     // ========================================
//     // PAGINATION
//     // ========================================

//     const totalPages = Math.ceil(totalCount / limitNumber);

//     return res.status(200).json({
//       success: true,

//       data: posManagement,

//       pagination: {
//         page: pageNumber,
//         limit: limitNumber,
//         totalPages,
//         totalCount,
//       },
//     });
//   } catch (error) {
//     console.error("Fetch POS Management error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch POS Management.",
//     });
//   }
// });

// // ========================================
// // DELETE POS MANAGEMENT
// // ========================================

// router.post(
//   "/pos-management/delete/:id",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const id = Number(req.params.id);

//       // ========================================
//       // VALIDATION
//       // ========================================

//       if (!Number.isInteger(id)) {
//         return res.status(400).json({
//           success: false,
//           message: "Invalid POS Management ID.",
//         });
//       }

//       // ========================================
//       // CHECK EXISTING
//       // ========================================

//       const existingPos = await prisma.amigoPosManagement.findUnique({
//         where: {
//           id,
//         },
//       });

//       if (!existingPos) {
//         return res.status(404).json({
//           success: false,
//           message: "POS Management not found.",
//         });
//       }

//       // ========================================
//       // DELETE
//       // ========================================

//       await prisma.amigoPosManagement.delete({
//         where: {
//           id,
//         },
//       });

//       return res.status(200).json({
//         success: true,
//         message: "POS Management deleted successfully.",
//       });
//     } catch (error) {
//       console.error("Delete POS Management error:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Failed to delete POS Management.",
//       });
//     }
//   },
// );

// ========================================
// CREATE / UPDATE CHIT ORDER PREFIX
// ========================================

router.post(
  "/chit-order-prefix",
  requireAdminAuth,
  upload.fields([
    { name: "invoiceLogo", maxCount: 1 },
    { name: "watermarkLogo", maxCount: 1 },
    { name: "passbookFront", maxCount: 1 },
    { name: "passbookBack", maxCount: 1 },
  ]),

  async (req, res) => {
    const reject = async (status, message) => {
      await cleanupUploadedFiles(req.files);

      return res.status(status).json({
        success: false,
        message,
      });
    };

    try {
      const {
        id,
        title,
        titleValue,
        prefix,
        startingNumber,
        suffix,
        orderSeparators,
        orderFormat,
        order, // sent by the frontend for backward compatibility
        isInvoice,
        invoiceColor,
        signatureId,
        showPaymentStatusWatermark,
        termsAndCondition,
        notes,
      } = req.body;

      // ====================================
      // ORDER TAB
      // ====================================

      const normalizedTitle = String(title || "").trim();
      const normalizeTitleValue = String(titleValue || "").trim();
      const normalizedPrefix = String(prefix || "")
        .trim()
        .toUpperCase();
      const normalizedSuffix = String(suffix || "")
        .trim()
        .toUpperCase();

      const normalizedIsInvoice =
        isInvoice === true || isInvoice === "true" || isInvoice === "1";

      if (!normalizedTitle) {
        return reject(400, "Title is required.");
      }

      if(!normalizeTitleValue) {
        return reject(400, "Title value is required");
      }

      if (!normalizedPrefix) {
        return reject(400, "Prefix is required.");
      }

      if (
        startingNumber === undefined ||
        startingNumber === null ||
        String(startingNumber).trim() === ""
      ) {
        return reject(400, "Starting Number is required.");
      }

      if (!/^\d+$/.test(String(startingNumber).trim())) {
        return reject(400, "Starting Number must contain only numbers.");
      }

      const parsedStartingNumber = String(startingNumber).trim();

      // ---- Order format ----

      const orderFormatValue = orderFormat || order;

      if (!orderFormatValue) {
        return reject(400, "Order format is required.");
      }

      const parsedOrderFormat = parseArray(orderFormatValue);

      if (!parsedOrderFormat) {
        return reject(400, "Invalid order format.");
      }

      if (parsedOrderFormat.length !== 4) {
        return reject(400, "Order format must contain exactly four values.");
      }

      if (
        parsedOrderFormat.some((value) => !VALID_ORDER_VALUES.includes(value))
      ) {
        return reject(400, "Invalid order format value.");
      }

      const actualOrderValues = parsedOrderFormat.filter(
        (value) => value !== "none",
      );

      if (new Set(actualOrderValues).size !== actualOrderValues.length) {
        return reject(
          400,
          "The same order format component cannot be selected more than once.",
        );
      }

      if (!actualOrderValues.includes("autoincrementnumber")) {
        return reject(
          400,
          "Order format must include the Auto Increment Number.",
        );
      }

      // ---- Separators (one per order format slot) ----

      const parsedOrderSeparators = parseArray(orderSeparators);

      if (!parsedOrderSeparators) {
        return reject(400, "Order separators are required.");
      }

      if (parsedOrderSeparators.length !== 4) {
        return reject(
          400,
          "Order separators must contain exactly four values.",
        );
      }

      if (
        parsedOrderSeparators.some((value) => !VALID_SEPARATORS.includes(value))
      ) {
        return reject(400, "Invalid separator.");
      }

      // ====================================
      // INVOICE / PASSBOOK (only when isInvoice = true)
      // ====================================

      let normalizedInvoiceColor = null;
      let parsedSignatureId = null;
      let normalizedShowPaymentStatusWatermark = false;
      let normalizedTerms = "";
      let normalizedNotes = "";

      if (normalizedIsInvoice) {
        normalizedInvoiceColor = String(invoiceColor || "#008000").trim();

        if (!/^#[0-9A-Fa-f]{6}$/.test(normalizedInvoiceColor)) {
          return reject(400, "Invalid invoice color.");
        }

        normalizedShowPaymentStatusWatermark =
          showPaymentStatusWatermark === true ||
          showPaymentStatusWatermark === "true" ||
          showPaymentStatusWatermark === "1";

        normalizedTerms = String(termsAndCondition || "").trim();
        normalizedNotes = String(notes || "").trim();

        if (normalizedNotes.length > 1000) {
          return reject(400, "Notes must be 1000 characters or less.");
        }
      }

      // ====================================
      // FILES
      // ====================================

      const invoiceLogoFile = req.files?.invoiceLogo?.[0] || null;
      const watermarkLogoFile = req.files?.watermarkLogo?.[0] || null;
      const passbookFrontFile = req.files?.passbookFront?.[0] || null;
      const passbookBackFile = req.files?.passbookBack?.[0] || null;

      // If this is not an invoice prefix, ignore (and delete) any files sent.
      if (!normalizedIsInvoice) {
        await cleanupUploadedFiles(req.files);
      }

      // Invoice fields to save. Empty when isInvoice is off, so values saved
      // earlier are kept and come back if the toggle is turned on again.
      const buildInvoiceData = (existing = {}) =>
        normalizedIsInvoice
          ? {
              invoiceColor: normalizedInvoiceColor,
              signatureId: parsedSignatureId,
              showPaymentStatusWatermark: normalizedShowPaymentStatusWatermark,
              termsAndCondition: normalizedTerms,
              notes: normalizedNotes,
              invoiceLogo: invoiceLogoFile
                ? invoiceLogoFile.filename
                : (existing.invoiceLogo ?? null),
              watermarkLogo: watermarkLogoFile
                ? watermarkLogoFile.filename
                : (existing.watermarkLogo ?? null),
              passbookFront: passbookFrontFile
                ? passbookFrontFile.filename
                : (existing.passbookFront ?? null),
              passbookBack: passbookBackFile
                ? passbookBackFile.filename
                : (existing.passbookBack ?? null),
            }
          : {};

      // ====================================
      // CREATE
      // ====================================

      if (!id) {
        const duplicateTitle = await prisma.amigoChitOrderPrefix.findFirst({
          where: { title: normalizedTitle },
        });

        if (duplicateTitle) {
          return reject(409, "Title already exists.");
        }

        const duplicateTitleValue = await prisma.amigoChitOrderPrefix.findFirst({
          where: { title: normalizeTitleValue },
        });

        if (duplicateTitleValue) {
          return reject(409, "Title Value already exists.");
        }

        const duplicatePrefix = await prisma.amigoChitOrderPrefix.findFirst({
          where: { prefix: normalizedPrefix },
        });

        if (duplicatePrefix) {
          return reject(409, "Prefix already exists.");
        }

        const createdPrefix = await prisma.amigoChitOrderPrefix.create({
          data: {
            title: normalizedTitle,
            titleValue: normalizeTitleValue,
            prefix: normalizedPrefix,
            startingNumber: parsedStartingNumber,
            suffix: normalizedSuffix,
            orderSeparators: parsedOrderSeparators,
            orderFormat: parsedOrderFormat,
            isInvoice: normalizedIsInvoice,
            ...buildInvoiceData(),
          },
        });

        return res.status(201).json({
          success: true,
          message: "Chit Order Prefix created successfully.",
          data: createdPrefix,
        });
      }

      // ====================================
      // UPDATE
      // ====================================

      const chitOrderPrefixId = Number(id);

      if (!Number.isInteger(chitOrderPrefixId) || chitOrderPrefixId <= 0) {
        return reject(400, "Invalid Chit Order Prefix ID.");
      }

      const existingPrefix = await prisma.amigoChitOrderPrefix.findUnique({
        where: { id: chitOrderPrefixId },
      });

      if (!existingPrefix) {
        return reject(404, "Chit Order Prefix not found.");
      }

      const duplicateTitle = await prisma.amigoChitOrderPrefix.findFirst({
        where: {
          title: normalizedTitle,
          NOT: { id: chitOrderPrefixId },
        },
      });

      if (duplicateTitle) {
        return reject(409, "Title already exists.");
      }

      const duplicateTitleValue = await prisma.amigoChitOrderPrefix.findFirst({
        where: {
          title: normalizeTitleValue,
          NOT: { id: chitOrderPrefixId },
        },
      });

      if (duplicateTitleValue) {
        return reject(409, "Title Value already exists.");
      }

      const duplicatePrefix = await prisma.amigoChitOrderPrefix.findFirst({
        where: {
          prefix: normalizedPrefix,
          NOT: { id: chitOrderPrefixId },
        },
      });

      if (duplicatePrefix) {
        return reject(409, "Prefix already exists.");
      }

      const updatedPrefix = await prisma.amigoChitOrderPrefix.update({
        where: { id: chitOrderPrefixId },

        data: {
          title: normalizedTitle,
          titleValue: normalizeTitleValue,
          prefix: normalizedPrefix,
          startingNumber: parsedStartingNumber,
          suffix: normalizedSuffix,
          orderSeparators: parsedOrderSeparators,
          orderFormat: parsedOrderFormat,
          isInvoice: normalizedIsInvoice,
          ...buildInvoiceData(existingPrefix),
        },
      });

      return res.status(200).json({
        success: true,
        message: "Prefix updated successfully.",
        data: updatedPrefix,
      });
    } catch (error) {
      console.error("Create/Update Prefix error:", error);

      await cleanupUploadedFiles(req.files);

      return res.status(500).json({
        success: false,
        message: "Failed to create/update Prefix.",
        error: error.message,
      });
    }
  },
);

// ========================================
// LIST CHIT ORDER PREFIX
// ========================================

router.post("/chit-order-prefix/list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate,
      toDate,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    // ========================================
    // PAGINATION
    // ========================================

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    // ========================================
    // WHERE
    // ========================================

    const where = {};

    // ========================================
    // SEARCH
    // ========================================

    if (search?.trim()) {
      where.OR = [
        {
          title: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          prefix: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // ========================================
    // DATE FILTER
    // ========================================

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const startDate = new Date(fromDate);
        startDate.setHours(0, 0, 0, 0);

        where.createdAt.gte = startDate;
      }

      if (toDate) {
        const endDate = new Date(toDate);
        endDate.setHours(23, 59, 59, 999);

        where.createdAt.lte = endDate;
      }
    }

    // ========================================
    // ALLOWED SORT FIELDS
    // ========================================

    const allowedSortFields = [
      "title",
      "prefix",
      "startingNumber",
      "createdAt",
      "updatedAt",
    ];

    const validSortField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";

    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    // ========================================
    // FETCH
    // ========================================

    const [chitOrderPrefixes, totalCount] = await Promise.all([
      prisma.amigoChitOrderPrefix.findMany({
        where,
        orderBy: {
          [validSortField]: validSortOrder,
        },
        skip,
        take: limitNumber,
      }),

      prisma.amigoChitOrderPrefix.count({
        where,
      }),
    ]);

    // ========================================
    // FORMAT IMAGE URLS
    // ========================================

    const formattedData = chitOrderPrefixes.map((item) => ({
      ...item,

      invoiceLogo: item.invoiceLogo ? getImageUrl(item.invoiceLogo) : null,

      watermarkLogo: item.watermarkLogo
        ? getImageUrl(item.watermarkLogo)
        : null,

      passbookFront: item.passbookFront
        ? getImageUrl(item.passbookFront)
        : null,

      passbookBack: item.passbookBack ? getImageUrl(item.passbookBack) : null,
    }));

    console.log("Chit order prefix:", formattedData);

    // ========================================
    // PAGINATION
    // ========================================

    const totalPages = Math.ceil(totalCount / limitNumber);

    return res.status(200).json({
      success: true,
      data: formattedData,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages,
        totalCount,
      },
    });
  } catch (error) {
    console.error("Fetch Chit Order Prefix error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch Chit Order Prefix.",
      error: error.message,
    });
  }
});

// ========================================
// DELETE CHIT ORDER PREFIX
// ========================================

router.post(
  "/chit-order-prefix/delete/:id",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      // ========================================
      // VALIDATION
      // ========================================

      if (!Number.isInteger(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid Chit Order Prefix ID.",
        });
      }

      // ========================================
      // CHECK EXISTING
      // ========================================

      const existingPrefix = await prisma.amigoChitOrderPrefix.findUnique({
        where: {
          id,
        },
      });

      if (!existingPrefix) {
        return res.status(404).json({
          success: false,
          message: "Chit Order Prefix not found.",
        });
      }

      // ========================================
      // DELETE
      // ========================================

      await prisma.amigoChitOrderPrefix.delete({
        where: {
          id,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Chit Order Prefix deleted successfully.",
      });
    } catch (error) {
      console.error("Delete Chit Order Prefix error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to delete Chit Order Prefix.",
      });
    }
  },
);

router.post(
  "/app-chit-approve-manual-payment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { chit_order_id } = req.body;

      if (!chit_order_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "chit_order_id is required." });
      }

      const cleanOrderId = Number(chit_order_id);

      // ── 1. Fetch pending order ────────────────────────────────
      const chitOrder = await prisma.amigoChitOrder.findFirst({
        where: { id: cleanOrderId },
      });
      if (!chitOrder)
        return res
          .status(404)
          .json({ text: "Error", message: "Chit order not found." });
      if (chitOrder.status !== "pending") {
        return res.status(400).json({
          text: "Error",
          message: `Order is not pending. Status: ${chitOrder.status}`,
        });
      }

      // ── 2. Read instalmentAmount from stored paymentMode ──────
      const paymentModeData =
        typeof chitOrder.paymentMode === "string"
          ? JSON.parse(chitOrder.paymentMode)
          : chitOrder.paymentMode || {};

      const paidAmount = Number(
        paymentModeData.instalmentAmount || chitOrder.instalmentAmount || 0,
      );
      if (!paidAmount || paidAmount <= 0) {
        return res.status(400).json({
          text: "Error",
          message: "instalmentAmount missing on order. Cannot approve.",
        });
      }

      // ── 3. Fetch plan ─────────────────────────────────────────
      const chitPlan = await prisma.amigoChitPlan.findFirst({
        where: { id: chitOrder.schemeId },
      });
      const purity = chitPlan?.purity || "22";
      const metalType = chitPlan?.metalType?.toLowerCase() || "gold";
      const planName = chitPlan?.planName || "";
      const planType = chitPlan?.planType || "";
      const planFreq = chitPlan?.planFrequency || [];

      // ── 4. Fetch today's gold rate ────────────────────────────
      const latestRate = await prisma.amigoGoldRateHistory.findFirst({
        orderBy: { id: "desc" },
      });
      if (!latestRate)
        return res
          .status(500)
          .json({ text: "Error", message: "Gold rate not configured." });

      const rateMap = {
        22: Number(latestRate.twentytwo || 0),
        24: Number(latestRate.twentyfour || 0),
        18: Number(latestRate.eighteen || 0),
        silver: isNaN(Number(latestRate.silver))
          ? 0
          : Number(latestRate.silver || 0),
      };

      const todayRate =
        metalType === "silver"
          ? rateMap["silver"]
          : rateMap[String(purity)] || rateMap["22"];
      if (!todayRate || todayRate <= 0) {
        return res.status(500).json({
          text: "Error",
          message: "Invalid gold rate. Update today's rate first.",
        });
      }

      // ── 5. Calculate gold weight ──────────────────────────────
      const goldWeight = parseFloat((paidAmount / todayRate).toFixed(4));

      const now = new Date();
      const nowStr = now.toISOString().slice(0, 19).replace("T", " ");
      const todayStr = now.toISOString().slice(0, 10);

      // ── 6. Plan snapshot for otherData ────────────────────────
      const otherData = JSON.stringify({
        schemeId: chitOrder.schemeId,
        planName,
        planType,
        metalType,
        purity,
        planFrequency: planFreq,
        paymentOption: "manual",
      });

      // ── 7. Atomic DB transaction ──────────────────────────────
      const result = await prisma.$transaction(async (tx) => {
        // 7a. Activate the chit order
        const updatedOrder = await tx.amigoChitOrder.updateMany({
          where: { id: cleanOrderId, status: "pending" },
          data: {
            status: "1",
            todayRate,
            weight: goldWeight,
            paymentMethod: "ZERO", // ✅ marks as Manual
          },
        });

        // 7b. Payment record
        const payment = await tx.amigoChitOrdersPayments.create({
          data: {
            orderId: cleanOrderId,
            customerId: String(chitOrder.userId),
            instno: 1,
            amount: String(paidAmount),
            goldRate: String(todayRate),
            goldWeight: String(goldWeight),
            paymentMode: "manual",
            paymentGatewayType: "manual",
            paymentStatus: 1,
            transactionStatus: "SUCCESS",
            source: "app",
            created: nowStr,
            otherData,
          },
        });

        // 7c. Due item — mark instalment as paid
        const dueItem = await tx.amigoChitOrdersDueItems.create({
          data: {
            orderId: cleanOrderId,
            paymentId: payment.id,
            customerId: chitOrder.userId,
            paidDueDate: todayStr,
            amount: String(paidAmount),
            paidAmount: String(paidAmount),
            balanceAmount: "0",
            payingAmount: String(paidAmount),
            paymentStatus: "paid",
            status: 1,
            created: nowStr,
          },
        });

        // ── 7d. Create AmigoChitTransaction ──────────────────────
        // This makes the order visible in app-chit-my-schemes
        // and app-chit-customer-ledger-detail
        const transaction = await tx.amigoChitTransaction.create({
          data: {
            chitOrderId: cleanOrderId,
            paidDate: now,
            dueDate: now,
            time: now,
            amount: paidAmount,
            weight: goldWeight,
            todayRate: todayRate,
            paymentMethod: "cash",
            paymentMode: paymentModeData,
            collectedBy: String(chitOrder.userId),
            salesPerson: chitOrder.salesPerson || "admin",
          },
        });

        return { updatedOrder, payment, dueItem, transaction };
      });

      return res.status(200).json({
        text: "Success",
        message: "Manual payment approved. Due marked as paid.",
        data: {
          chit_order_id: cleanOrderId,
          user_id: chitOrder.userId,
          scheme_id: chitOrder.schemeId,
          plan_name: planName,
          amount_paid: paidAmount,
          gold_rate: todayRate,
          gold_weight: goldWeight,
          payment_id: result.payment.id,
          due_item_id: result.dueItem.id,
          transaction_id: result.transaction.id,
          order_status: "active",
        },
      });
    } catch (err) {
      console.error("app-chit-approve-manual-payment error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.get(
  "/app-chit-pending-manual-orders",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { page = 1, limit = 20 } = req.query;
      const skip = (Number(page) - 1) * Number(limit);

      const [orders, total] = await prisma.$transaction([
        prisma.amigoChitOrder.findMany({
          where: { status: "pending" },
          orderBy: { id: "desc" },
          skip,
          take: Number(limit),
          select: {
            id: true,
            userId: true,
            schemeId: true,
            passbookNumber: true,
            paymentMode: true, // has instalmentAmount inside
            paymentMethod: true,
            totalPayable: true,
            status: true,
            createdAt: true,
          },
        }),
        prisma.amigoChitOrder.count({ where: { status: "pending" } }),
      ]);

      const userIds = [...new Set(orders.map((o) => o.userId))];
      const users = await prisma.amigoUsers.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          customerId: true,
        },
      });
      const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

      const planIds = [...new Set(orders.map((o) => o.schemeId))];
      const plans = await prisma.amigoChitPlan.findMany({
        where: { id: { in: planIds } },
        select: { id: true, planName: true, metalType: true, purity: true },
      });
      const planMap = Object.fromEntries(plans.map((p) => [p.id, p]));

      const enriched = orders.map((o) => ({
        ...o,
        totalPayable: o.totalPayable?.toString() ?? "0",
        instalmentAmount: o.paymentMode?.instalmentAmount ?? null,
        user: userMap[o.userId] ?? null,
        plan: planMap[o.schemeId] ?? null,
      }));

      return res.status(200).json({
        text: "Success",
        message: "Pending manual chit orders fetched.",
        data: {
          orders: enriched,
          pagination: { total, page: Number(page), limit: Number(limit) },
        },
      });
    } catch (err) {
      console.error("app-chit-pending-manual-orders error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

const puppeteer = require("puppeteer");

// ── Helpers ──────────────────────────────────────────────────────────
function generateChitCloseSlipRefNo() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `CCL${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

/**
 * Derive total installments from the order's paymentMode (durationPeriod)
 * stored at order creation time — no dependency on frequencyAndAmounts JSON.
 */
function getTotalInstallments(order) {
  try {
    const pm =
      typeof order.paymentMode === "string"
        ? JSON.parse(order.paymentMode || "{}")
        : order.paymentMode || {};
    return Number(pm.durationPeriod || 0);
  } catch {
    return 0;
  }
}

/**
 * Fetch gift & offer deduction amounts from ICSPRO for a given scheme.
 * Returns { giftAmount, giftTitle, offerAmount, offerTitle }
 */
async function fetchBenefitDeductions(scheme) {
  let giftAmount = 0,
    giftTitle = "",
    offerAmount = 0,
    offerTitle = "";

  if (scheme?.gift && scheme?.giftEnabled) {
    try {
      const res = await fetch("https://dhanbill.dhandigigold.com/api/?url=get-all-gifts", {
        method: "POST",
      });
      const result = await res.json();
      const matched = (result?.data || []).find(
        (g) => String(g.barcode || g.code || g._id) === String(scheme.gift),
      );
      if (matched) {
        giftAmount = Number(matched.price || matched.Price || 0);
        giftTitle = matched.title || matched.Name || "Gift";
      }
    } catch (e) {
      console.error("Gift fetch error:", e.message);
    }
  }

  if (scheme?.offerProduct && scheme?.offerEnabled) {
    try {
      const res = await fetch("https://dhanbill.dhandigigold.com/api/?url=get-all-offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const result = await res.json();
      const matched = (result?.data || []).find(
        (o) => String(o.pro_id || o._id) === String(scheme.offerProduct),
      );
      if (matched) {
        offerAmount = Number(matched.Price || matched.price || 0);
        offerTitle = matched.Name || matched.title || "Offer Product";
      }
    } catch (e) {
      console.error("Offer fetch error:", e.message);
    }
  }

  return { giftAmount, giftTitle, offerAmount, offerTitle };
}

// ════════════════════════════════════════════════════════════════════
//  1. LIST  — /app-chit-closing-list
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-list", async (req, res) => {
  try {
    const { from_date, to_date, search, status } = req.body;

    // ── Fetch all closing requests ──────────────────────────
    const whereClause = {};
    if (status !== undefined && status !== "") {
      whereClause.status = Number(status); // 0=pending, 1=closed
    }

    const closingRequests = await prisma.amigoChitOrderClosingRequest.findMany({
      where: whereClause,
      orderBy: { id: "desc" },
    });

    if (!closingRequests.length) {
      return res
        .status(200)
        .json({ text: "Success", message: "No records found", data: [] });
    }

    // ── Batch-fetch orders ──────────────────────────────────
    const orderIds = [...new Set(closingRequests.map((r) => r.orderId))];
    const orders = await prisma.amigoChitOrder.findMany({
      where: { id: { in: orderIds } },
      include: {
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
    });
    const ordersById = Object.fromEntries(orders.map((o) => [o.id, o]));

    // ── Batch-fetch schemes ─────────────────────────────────
    const schemeIds = [
      ...new Set(orders.map((o) => o.schemeId).filter(Boolean)),
    ];
    const schemes = await prisma.amigoChitPlan.findMany({
      where: { id: { in: schemeIds } },
      select: {
        id: true,
        planName: true,
        giftEnabled: true,
        offerEnabled: true,
      },
    });
    const schemesById = Object.fromEntries(schemes.map((s) => [s.id, s]));

    // ── Build list ──────────────────────────────────────────
    let list = closingRequests.map((cr) => {
      const order = ordersById[cr.orderId] || {};
      const scheme = schemesById[order.schemeId] || {};

      let summary = {};
      try {
        summary = JSON.parse(cr.summary || "{}");
      } catch {}

      // Derive plan name with frequency suffix
      let planName = scheme.planName || "";
      try {
        const pm =
          typeof order.paymentMode === "string"
            ? JSON.parse(order.paymentMode || "{}")
            : order.paymentMode || {};
        if (pm.durationType && planName) {
          planName = `${planName.trim()}-${pm.durationType.toUpperCase()}`;
        }
      } catch {}

      return {
        id: cr.id,
        ref_no: cr.refNo || "",
        slip_no: cr.refNo || "",
        passbook_number: order.passbookNumber || "",
        date: cr.created || "",
        customer_name: order.user?.fullName || "",
        customer_phone: order.user?.phoneNumber || "",
        plan_name: planName,
        paid_amount: summary.paid_amount || cr.paidAmount || "0",
        addition_amount: summary.addition || "0",
        deduction_amount: summary.deduction || "0",
        auto_deduction: summary.auto_deduction || "0",
        closing_amount: summary.closing_amount || cr.closingAmount || "0",
        advanced_amount: summary.advanced_amount || "0",
        net_closing: summary.closing_amount || cr.closingAmount || "0",
        is_early_close:
          summary.is_early_close === true || summary.is_early_close === "true",
        status: cr.status === 1 ? "Closed" : "Pending",
        status_code: cr.status,
        has_benefits: !!(scheme.giftEnabled || scheme.offerEnabled),
        bill_no: cr.billNo || "",
        bill_created: cr.billCreated || "",
        notes: cr.notes || "",
      };
    });

    // ── Date filter ─────────────────────────────────────────
    if (from_date && to_date) {
      list = list.filter((r) => r.date >= from_date && r.date <= to_date);
    }

    // ── Search filter ───────────────────────────────────────
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(
        (r) =>
          r.customer_name.toLowerCase().includes(s) ||
          r.passbook_number.toLowerCase().includes(s) ||
          String(r.slip_no).toLowerCase().includes(s) ||
          r.plan_name.toLowerCase().includes(s),
      );
    }

    return res.status(200).json({
      text: "Success",
      message: "Closing requests fetched",
      data: list,
    });
  } catch (err) {
    console.error("[chit-closing-list]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  2. VIEW  — /app-chit-closing-view
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-view", async (req, res) => {
  try {
    const { id } = req.body;
    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });

    const closing = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { id: Number(id) },
    });
    if (!closing) {
      return res
        .status(404)
        .json({ text: "Error", message: "Closing request not found" });
    }

    // ── Order + user ────────────────────────────────────────
    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: closing.orderId },
      include: {
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
    });

    // ── Scheme ──────────────────────────────────────────────
    const scheme = order?.schemeId
      ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
      : null;

    // ── Transactions ────────────────────────────────────────
    const transactions = await prisma.amigoChitTransaction.findMany({
      where: { chitOrderId: closing.orderId },
      orderBy: { paidDate: "asc" },
    });

    const totalPaid = transactions.reduce(
      (s, t) => s + Number(t.amount || 0),
      0,
    );

    // ── Parse summary ───────────────────────────────────────
    let summary = {};
    try {
      summary = JSON.parse(closing.summary || "{}");
    } catch {}

    // ── Installment counts ──────────────────────────────────
    const totalInstallments = getTotalInstallments(order);
    const paidInstallments = transactions.length;
    const isEarlyClose =
      totalInstallments > 0 && paidInstallments < totalInstallments;

    // ── Benefit deductions (from ICSPRO) ────────────────────
    // Only deduct if early close
    let giftAmount = 0,
      giftTitle = "",
      offerAmount = 0,
      offerTitle = "";
    if (isEarlyClose && scheme) {
      ({ giftAmount, giftTitle, offerAmount, offerTitle } =
        await fetchBenefitDeductions(scheme));
    }

    const wastageAmount =
      isEarlyClose && scheme?.applyNoWastage === false
        ? Number(scheme?.wastageDiscount || 0)
        : 0;

    const autoDeduction = giftAmount + offerAmount + wastageAmount;

    // ── Admin addition / deduction (from saved summary) ─────
    const additionAmount = Number(summary.addition || 0);
    const deductionAmount = Number(summary.deduction || 0); // admin manual deduction
    const totalDeduction = deductionAmount + autoDeduction;

    const netClosing = totalPaid + additionAmount - totalDeduction;

    // ── Plan name with frequency ────────────────────────────
    let planName = scheme?.planName || "";
    try {
      const pm =
        typeof order?.paymentMode === "string"
          ? JSON.parse(order.paymentMode || "{}")
          : order?.paymentMode || {};
      if (pm.durationType && planName) {
        planName = `${planName.trim()}-${pm.durationType.toUpperCase()}`;
      }
    } catch {}

    // ── Breakdown rows ──────────────────────────────────────
    const breakdown = [];

    breakdown.push({
      label: "Total Paid Amount",
      amount: totalPaid.toFixed(2),
      type: "credit",
    });

    if (Number(summary.advanced_amount || 0) > 0) {
      breakdown.push({
        label: "Advanced Amount",
        amount: Number(summary.advanced_amount).toFixed(2),
        type: "credit",
      });
    }
    if (additionAmount > 0) {
      breakdown.push({
        label: "Additional Amount (Admin)",
        amount: additionAmount.toFixed(2),
        type: "credit",
      });
    }
    if (isEarlyClose && giftAmount > 0) {
      breakdown.push({
        label: `Gift Deduction — ${giftTitle}`,
        amount: giftAmount.toFixed(2),
        type: "deduct",
      });
    }
    if (isEarlyClose && offerAmount > 0) {
      breakdown.push({
        label: `Offer Product Deduction — ${offerTitle}`,
        amount: offerAmount.toFixed(2),
        type: "deduct",
      });
    }
    if (isEarlyClose && wastageAmount > 0) {
      breakdown.push({
        label: "Wastage Deduction",
        amount: wastageAmount.toFixed(2),
        type: "deduct",
      });
    }
    if (deductionAmount > 0) {
      breakdown.push({
        label: "Manual Deduction (Admin)",
        amount: deductionAmount.toFixed(2),
        type: "deduct",
      });
    }
    if (totalDeduction > 0) {
      breakdown.push({
        label: "Total Deduction",
        amount: totalDeduction.toFixed(2),
        type: "deduct",
      });
    }

    breakdown.push({
      label: "Net Closing Amount",
      amount: netClosing.toFixed(2),
      type: "total",
    });

    return res.status(200).json({
      text: "Success",
      message: "Closing request details fetched",
      data: {
        id: closing.id,
        ref_no: closing.refNo || "",
        slip_no: closing.refNo || "",
        status: closing.status === 1 ? "Closed" : "Pending",
        status_code: closing.status,
        passbook_number: order?.passbookNumber || "",
        customer_name: order?.user?.fullName || "",
        customer_phone: order?.user?.phoneNumber || "",
        plan_name: planName,
        join_date: order?.date
          ? new Date(order.date).toISOString().split("T")[0]
          : "",
        close_date: closing.billCreated || closing.created || "",

        // Installments
        total_installments: totalInstallments,
        paid_installments: paidInstallments,
        remaining: Math.max(0, totalInstallments - paidInstallments),
        is_early_close: isEarlyClose,

        // Amounts
        total_paid: totalPaid.toFixed(2),
        addition_amount: additionAmount.toFixed(2),
        deduction_amount: deductionAmount.toFixed(2), // admin manual
        auto_deduction: autoDeduction.toFixed(2), // gift+offer+wastage
        total_deduction: totalDeduction.toFixed(2), // all deductions combined
        net_closing_amount: netClosing.toFixed(2),

        // Benefit breakdown
        gift_enabled: !!scheme?.giftEnabled,
        gift_title: giftTitle,
        gift_amount: giftAmount.toFixed(2),
        offer_enabled: !!scheme?.offerEnabled,
        offer_title: offerTitle,
        offer_amount: offerAmount.toFixed(2),
        wastage_amount: wastageAmount.toFixed(2),

        breakdown,

        // Transaction history
        transactions: transactions.map((t, i) => ({
          sr: i + 1,
          id: t.id,
          paid_date: t.paidDate,
          due_date: t.dueDate,
          amount: Number(t.amount).toFixed(2),
          payment_method: t.paymentMethod || "",
        })),

        bill_no: closing.billNo || "",
        notes: closing.notes || "",
      },
    });
  } catch (err) {
    console.error("[chit-closing-view]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  3. SUBMIT (draft or instant close)  — /app-submit-chit-close
// ════════════════════════════════════════════════════════════════════
router.post("/app-submit-chit-close", async (req, res) => {
  try {
    const {
      id,
      user_id,
      updated_addition_amount = "",
      updated_deduction_amount = "",
      closing_status = 0,
      bill_no = "",
      notes = "",
      device_diagnostics_info = {},
    } = req.body;

    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });

    const orderId = Number(id);
    const customerId = Number(user_id) || 0;
    const isFinalClose = Number(closing_status) === 1;
    const createdBy = req.admin?.id ?? 0;
    const isSubadmin = req.admin?.isSubadmin ?? false;

    // ── Fetch order ─────────────────────────────────────────
    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: orderId },
    });
    if (!order)
      return res
        .status(404)
        .json({ text: "Error", message: "Order not found" });

    // ── Fetch scheme ────────────────────────────────────────
    const scheme = order.schemeId
      ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
      : null;

    // ── Sum transactions ────────────────────────────────────
    const txnAgg = await prisma.amigoChitTransaction.aggregate({
      where: { chitOrderId: orderId },
      _sum: { amount: true },
    });
    const paidAmount = Number(txnAgg._sum.amount || 0);

    const txnCount = await prisma.amigoChitTransaction.count({
      where: { chitOrderId: orderId },
    });
    const totalInstallments = getTotalInstallments(order);
    const isEarlyClose = totalInstallments > 0 && txnCount < totalInstallments;

    // ── Benefit deductions (early close only) ───────────────
    let giftAmount = 0,
      giftTitle = "",
      offerAmount = 0,
      offerTitle = "";
    if (isEarlyClose && scheme) {
      ({ giftAmount, giftTitle, offerAmount, offerTitle } =
        await fetchBenefitDeductions(scheme));
    }

    const wastageAmount =
      isEarlyClose && scheme?.applyNoWastage === false
        ? Number(scheme?.wastageDiscount || 0)
        : 0;

    const autoDeduction = giftAmount + offerAmount + wastageAmount;

    // ── Pull existing summary for prior admin edits ─────────
    const existingSlip = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { orderId },
      orderBy: { id: "desc" },
    });

    let additionAmount = 0;
    let deductionAmount = 0; // admin manual deduction

    if (existingSlip?.summary) {
      try {
        const prev = JSON.parse(existingSlip.summary);
        additionAmount = Number(prev.addition || 0);
        deductionAmount = Number(prev.deduction || 0);
      } catch {}
    }

    // ── Apply overrides from request ────────────────────────
    if (updated_addition_amount !== "" && updated_addition_amount !== null) {
      additionAmount = Number(updated_addition_amount);
    }
    if (updated_deduction_amount !== "" && updated_deduction_amount !== null) {
      deductionAmount = Math.abs(Number(updated_deduction_amount)); // ✅ always positive
    }

    const totalDeduction = deductionAmount + autoDeduction;
    const closingAmount = paidAmount + additionAmount - totalDeduction;

    // ── Build summary JSON ──────────────────────────────────
    const summaryJson = {
      paid_amount: String(paidAmount),
      advanced_amount: "0",
      addition: String(additionAmount),
      deduction: String(deductionAmount), // admin manual only
      auto_deduction: String(autoDeduction), // gift+offer+wastage
      gift_deduction: String(giftAmount),
      gift_title: giftTitle,
      offer_deduction: String(offerAmount),
      offer_title: offerTitle,
      wastage_deduction: String(wastageAmount),
      closing_amount: String(closingAmount),
      is_early_close: isEarlyClose,
    };

    // ── Insert or update closing request ────────────────────
    const isPending = existingSlip?.status === 0;
    const slipId = isPending ? existingSlip.id : null;
    let slipRefNo = isPending
      ? existingSlip.refNo
      : generateChitCloseSlipRefNo();

    if (!slipId) {
      // Create new
      await prisma.amigoChitOrderClosingRequest.create({
        data: {
          summary: JSON.stringify(summaryJson),
          orderId,
          refNo: slipRefNo,
          paidAmount: String(paidAmount),
          closingAmount: String(closingAmount),
          customerId,
          employeeId: 0,
          status: isFinalClose ? 1 : 0,
          created: new Date().toISOString().slice(0, 19).replace("T", " "),
          isSubadmin: isSubadmin ? 1 : 0,
          createdBy,
          ...(isFinalClose && {
            billNo: bill_no || null,
            notes: notes || null,
            billCreated: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          }),
        },
      });
    } else {
      // Update existing pending slip
      await prisma.amigoChitOrderClosingRequest.update({
        where: { id: slipId },
        data: {
          summary: JSON.stringify(summaryJson),
          paidAmount: String(paidAmount),
          closingAmount: String(closingAmount),
          customerId,
          isSubadmin: isSubadmin ? 1 : 0,
          createdBy,
          status: isFinalClose ? 1 : 0,
          ...(isFinalClose && {
            billNo: bill_no || existingSlip.billNo || null,
            notes: notes || existingSlip.notes || null,
            billCreated: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          }),
        },
      });
    }

    // ── Close order if final ────────────────────────────────
    if (isFinalClose) {
      await prisma.amigoChitOrder.update({
        where: { id: orderId },
        data: { status: "0" },
      });
    }

    try {
      await createUserActivity({
        activityType: isFinalClose
          ? "CHIT_ORDER_CLOSED"
          : "CHIT_ORDER_CLOSE_DRAFT",
        userId: Number(user_id),
        orderId: Number(orderId),
        source: device_diagnostics_info,
      });

      console.log(
        `[CHIT CLOSE ACTIVITY] ${isFinalClose ? "CLOSED" : "DRAFT"} - Order ${orderId}`,
      );
    } catch (activityErr) {
      console.error("Chit close activity failed:", activityErr.message);
    }

    try {
      const notificationValues = {
        NAME: order.user?.fullName || "",
        CUSTOMER_ID:
          order.user?.customerId || order.user?.id || customerId || "",

        MOBILE_NUMBER: order.user?.phoneNumber || "",

        PASSBOOK_NUMBER: order.passbookNumber || "",

        ORDER_NO: order.orderNo || "",

        REF_NO: slipRefNo || "",

        PAID_AMOUNT: paidAmount.toFixed(2),

        ADDITION_AMOUNT: additionAmount.toFixed(2),

        DEDUCTION_AMOUNT: deductionAmount.toFixed(2),

        AUTO_DEDUCTION: autoDeduction.toFixed(2),

        CLOSING_AMOUNT: closingAmount.toFixed(2),

        IS_EARLY_CLOSE: isEarlyClose ? "Yes" : "No",

        BILL_NO: bill_no || "",

        NOTES: notes || "",

        STATUS: isFinalClose ? "Closed" : "Draft",
      };

      // ── Customer template notification ───────────────────
      await sendNotification({
        message_type: "template",
        purpose: isFinalClose ? "chit_order_close" : "chit_order_close_draft",
        userId: Number(user_id),
        email: order.user?.email || undefined,
        mobileNumber: order.user?.phoneNumber || undefined,
        values: notificationValues,
        applicationType: "customer_application",
        source: device_diagnostics_info,
        attachments: [],
        invoicePdf: null,
        sendAdminNotification: true,
      });

      // ── Customer push ─────────────────────────────────────
      await sendNotification({
        message_type: "push",
        purpose: isFinalClose ? "chit_order_close" : "chit_order_close_draft",

        userId: Number(user_id),

        values: notificationValues,

        data: {
          orderId: String(orderId),
          orderNo: String(order.orderNo || ""),
          refNo: String(slipRefNo || ""),
          type: isFinalClose ? "CHIT_ORDER_CLOSED" : "CHIT_ORDER_CLOSE_DRAFT",
          closingAmount: String(closingAmount),
          status: isFinalClose ? "closed" : "draft",
        },
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });

      console.log(
        `[CHIT CLOSE NOTIFICATION] ${
          isFinalClose ? "CLOSED" : "DRAFT"
        } - Order ${orderId}`,
      );
    } catch (notifyErr) {
      console.error("Chit close notification failed:", notifyErr.message);
    }

    return res.status(200).json({
      text: "Success",
      message: isFinalClose
        ? "Chit order closed successfully"
        : "Chit closing draft saved",
      data: {
        ref_no: slipRefNo,
        paid_amount: paidAmount.toFixed(2),
        auto_deduction: autoDeduction.toFixed(2),
        addition_amount: additionAmount.toFixed(2),
        deduction_amount: deductionAmount.toFixed(2),
        closing_amount: closingAmount.toFixed(2),
        is_early_close: isEarlyClose,
      },
    });
  } catch (err) {
    console.error("[app-submit-chit-close]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  4. UPDATE AMOUNTS  — /app-chit-closing-update-amounts
//     Admin can tweak addition / deduction before approval
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-update-amounts", async (req, res) => {
  try {
    const {
      id,
      addition_amount = 0,
      deduction_amount = 0,
      notes = "",
      bill_no = "",
    } = req.body;

    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });

    const closing = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { id: Number(id) },
    });
    if (!closing)
      return res
        .status(404)
        .json({ text: "Error", message: "Closing request not found" });
    if (closing.status === 1) {
      return res
        .status(400)
        .json({ text: "Error", message: "Cannot edit an already-closed chit" });
    }

    // ── Recalculate ─────────────────────────────────────────
    const txnAgg = await prisma.amigoChitTransaction.aggregate({
      where: { chitOrderId: closing.orderId },
      _sum: { amount: true },
    });
    const totalPaid = Number(txnAgg._sum.amount || 0);

    let summary = {};
    try {
      summary = JSON.parse(closing.summary || "{}");
    } catch {}

    const addAmt = Number(addition_amount);
    const dedAmt = Math.abs(Number(deduction_amount)); //          // admin manual
    const autoDeduction = Number(summary.auto_deduction || 0); // preserved
    const totalDeduction = dedAmt + autoDeduction;
    const closingAmount = totalPaid + addAmt - totalDeduction;

    summary.paid_amount = String(totalPaid);
    summary.addition = String(addAmt);
    summary.deduction = String(dedAmt);
    summary.closing_amount = String(closingAmount);
    // auto_deduction stays unchanged — only recalculated on submit/approve

    await prisma.amigoChitOrderClosingRequest.update({
      where: { id: Number(id) },
      data: {
        summary: JSON.stringify(summary),
        paidAmount: String(totalPaid),
        closingAmount: String(closingAmount),
        notes: notes || closing.notes || null,
        billNo: bill_no || closing.billNo || null,
      },
    });

    return res.status(200).json({
      text: "Success",
      message: "Amounts updated successfully",
      data: {
        total_paid: totalPaid.toFixed(2),
        addition_amount: addAmt.toFixed(2),
        deduction_amount: dedAmt.toFixed(2),
        auto_deduction: autoDeduction.toFixed(2),
        total_deduction: totalDeduction.toFixed(2),
        closing_amount: closingAmount.toFixed(2),
      },
    });
  } catch (err) {
    console.error("[chit-closing-update-amounts]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  5. SEND OTP  — /app-chit-closing-send-otp
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-send-otp", async (req, res) => {
  try {
    const { id, device_diagnostics_info = {} } = req.body;
    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });

    const closing = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { id: Number(id) },
    });
    if (!closing)
      return res
        .status(404)
        .json({ text: "Error", message: "Closing request not found" });
    if (closing.status === 1) {
      return res
        .status(400)
        .json({ text: "Error", message: "Chit already closed" });
    }

    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: closing.orderId },
      include: {
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
    });
    if (!order?.user)
      return res
        .status(400)
        .json({ text: "Error", message: "Customer not found" });

    const otpResult = await sendNotification({
      message_type: "otp",
      otp_type: "LOGIN_OTP", // ← reuse existing template
      userId: order.user.id,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    console.log("OTP Full Result:", JSON.stringify(otpResult, null, 2));

    if (!otpResult.success) {
      if (process.env.NODE_ENV === "development") {
        // ✅ Dev bypass — OTP printed in console
        console.log("DEV BYPASS OTP — check console for OTP");
        return res.status(200).json({
          text: "Success",
          message: "OTP sent successfully (dev mode)",
          data: {
            closing_id: Number(id),
            expires_in_minutes: 5,
            delivery_method: ["console"],
          },
        });
      }
      return res.status(502).json({
        text: "Error",
        message: otpResult.message || "Failed to send OTP",
      });
    }

    return res.status(200).json({
      text: "Success",
      message: `OTP sent via ${(otpResult.deliveryMethod || []).join(", ")}`,
      data: {
        closing_id: Number(id),
        expires_in_minutes: otpResult.expiresInMinutes || 5,
        delivery_method: otpResult.deliveryMethod,
      },
    });
  } catch (err) {
    console.error("[chit-closing-send-otp]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  6. APPROVE (verify OTP + finalize)  — /app-chit-closing-approve
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-approve", async (req, res) => {
  try {
    const {
      id,
      otp,
      bill_no = "",
      notes = "",
      device_diagnostics_info = {},
    } = req.body;
    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });
    if (!otp)
      return res
        .status(400)
        .json({ text: "Error", message: "OTP is required" });

    const closing = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { id: Number(id) },
    });
    if (!closing)
      return res
        .status(404)
        .json({ text: "Error", message: "Closing request not found" });
    if (closing.status === 1)
      return res
        .status(400)
        .json({ text: "Error", message: "Chit already closed" });

    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: closing.orderId },
      include: {
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
    });
    if (!order?.user)
      return res
        .status(400)
        .json({ text: "Error", message: "Customer not found" });

    const cleanMobile = normalizeMobile(order.user.phoneNumber);

    // ── Verify OTP ──────────────────────────────────────────
    const isDev = process.env.NODE_ENV === "development";
    const otpRecord = await prisma.amigoAppOtp.findFirst({
      where: {
        mobile: cleanMobile,
        otp: String(otp),
        purpose: "LOGIN_OTP",
        isUsed: false,
      },
      orderBy: { id: "desc" },
    });

    if (!otpRecord && !isDev) {
      return res.status(400).json({ text: "Error", message: "Invalid OTP" });
    }
    if (new Date() > new Date(otpRecord?.expiresAt) && !isDev) {
      return res.status(400).json({
        text: "Error",
        message: "OTP expired. Please request a new OTP",
      });
    }
    if (otpRecord) {
      await prisma.amigoAppOtp.update({
        where: { id: otpRecord.id },
        data: { isUsed: true },
      });
    }

    // ── Fetch scheme ────────────────────────────────────────
    const scheme = order.schemeId
      ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
      : null;

    // ── Final totals (re-derive from DB, not summary) ───────
    const txnAgg = await prisma.amigoChitTransaction.aggregate({
      where: { chitOrderId: closing.orderId },
      _sum: { amount: true },
    });
    const totalPaid = Number(txnAgg._sum.amount || 0);
    const txnCount = await prisma.amigoChitTransaction.count({
      where: { chitOrderId: closing.orderId },
    });
    const totalInst = getTotalInstallments(order);
    const isEarlyClose = totalInst > 0 && txnCount < totalInst;

    // ── Re-fetch benefit deductions (source of truth) ───────
    let giftAmount = 0,
      giftTitle = "",
      offerAmount = 0,
      offerTitle = "";
    if (isEarlyClose && scheme) {
      ({ giftAmount, giftTitle, offerAmount, offerTitle } =
        await fetchBenefitDeductions(scheme));
    }
    const wastageAmount =
      isEarlyClose && scheme?.applyNoWastage === false
        ? Number(scheme?.wastageDiscount || 0)
        : 0;
    const autoDeduction = giftAmount + offerAmount + wastageAmount;

    // ── Pull admin addition/manual deduction from summary ───
    let summary = {};
    try {
      summary = JSON.parse(closing.summary || "{}");
    } catch {}
    const additionAmount = Number(summary.addition || 0);
    const deductionAmount = Math.abs(Number(summary.deduction || 0)); // ✅ always positive
    const totalDeduction = deductionAmount + autoDeduction;
    const netClosing = totalPaid + additionAmount - totalDeduction;

    // ── Update summary with final values ────────────────────
    const finalSummary = {
      ...summary,
      paid_amount: String(totalPaid),
      addition: String(additionAmount),
      deduction: String(deductionAmount),
      auto_deduction: String(autoDeduction),
      gift_deduction: String(giftAmount),
      gift_title: giftTitle,
      offer_deduction: String(offerAmount),
      offer_title: offerTitle,
      wastage_deduction: String(wastageAmount),
      closing_amount: String(netClosing),
      is_early_close: isEarlyClose,
    };

    // ── Finalize closing request ────────────────────────────
    await prisma.amigoChitOrderClosingRequest.update({
      where: { id: Number(id) },
      data: {
        status: 1,
        summary: JSON.stringify(finalSummary),
        paidAmount: String(totalPaid),
        closingAmount: String(netClosing),
        billNo: bill_no || closing.billNo || null,
        notes: notes || closing.notes || null,
        billCreated: new Date().toISOString().slice(0, 19).replace("T", " "),
        createdBy: req.admin?.id ?? 0,
      },
    });

    // ── Mark order closed ───────────────────────────────────
    await prisma.amigoChitOrder.update({
      where: { id: closing.orderId },
      data: { status: "0" },
    });

    // ── Notify customer ─────────────────────────────────────
    try {
      await sendNotification({
        message_type: "template",
        purpose: "chit_closing_confirmed",
        userId: order.user.id,
        mobileNumber: cleanMobile,
        values: {
          name: order.user.fullName || "",
          passbook_number: order.passbookNumber || "",
          closing_amount: netClosing.toFixed(2),
        },
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });
    } catch (e) {
      console.error("Closing notification failed:", e.message);
    }

    return res.status(200).json({
      text: "Success",
      message: "Chit closed successfully",
      data: {
        closing_id: Number(id),
        ref_no: closing.refNo,
        total_paid: totalPaid.toFixed(2),
        addition_amount: additionAmount.toFixed(2),
        manual_deduction: deductionAmount.toFixed(2),
        auto_deduction: autoDeduction.toFixed(2),
        gift_deduction: giftAmount.toFixed(2),
        offer_deduction: offerAmount.toFixed(2),
        wastage_deduction: wastageAmount.toFixed(2),
        total_deduction: totalDeduction.toFixed(2),
        net_closing: netClosing.toFixed(2),
        is_early_close: isEarlyClose,
        closed_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("[chit-closing-approve]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════
//  7. PRINT PDF  — /app-chit-closing-print
// ════════════════════════════════════════════════════════════════════
router.post("/app-chit-closing-print", async (req, res) => {
  try {
    const { id } = req.body;
    if (!id)
      return res.status(400).json({ text: "Error", message: "id is required" });

    const closing = await prisma.amigoChitOrderClosingRequest.findFirst({
      where: { id: Number(id) },
    });
    if (!closing)
      return res
        .status(404)
        .json({ text: "Error", message: "Closing request not found" });

    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: closing.orderId },
      include: {
        user: { select: { id: true, fullName: true, phoneNumber: true } },
      },
    });

    const scheme = order?.schemeId
      ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
      : null;

    const transactions = await prisma.amigoChitTransaction.findMany({
      where: { chitOrderId: closing.orderId },
      orderBy: { paidDate: "asc" },
    });
    const totalPaid = transactions.reduce(
      (s, t) => s + Number(t.amount || 0),
      0,
    );

    let summary = {};
    try {
      summary = JSON.parse(closing.summary || "{}");
    } catch {}

    const additionAmount = Number(summary.addition || 0);
    const deductionAmount = Number(summary.deduction || 0);
    const autoDeduction = Number(summary.auto_deduction || 0);
    const totalDeduction = deductionAmount + autoDeduction;
    const netClosing = Number(
      summary.closing_amount || totalPaid + additionAmount - totalDeduction,
    );
    const giftDeduction = Number(summary.gift_deduction || 0);
    const giftTitle = summary.gift_title || "Gift";
    const offerDeduction = Number(summary.offer_deduction || 0);
    const offerTitle = summary.offer_title || "Offer Product";
    const wastageDeduction = Number(summary.wastage_deduction || 0);
    const isEarlyClose =
      summary.is_early_close === true || summary.is_early_close === "true";

    // Plan name with frequency
    let planName = scheme?.planName || "";
    try {
      const pm =
        typeof order?.paymentMode === "string"
          ? JSON.parse(order.paymentMode || "{}")
          : order?.paymentMode || {};
      if (pm.durationType && planName)
        planName = `${planName.trim()}-${pm.durationType.toUpperCase()}`;
    } catch {}

    const totalInstallments = getTotalInstallments(order);

    // Company settings
    const adminSettings = await prisma.amigoAdminSettings
      .findFirst({ where: { id: 1 } })
      .catch(() => null);
    const companyName = adminSettings?.shopName || "Jewellery Store";
    const companyAddress = adminSettings?.shopAddress || "";
    const companyPhone = adminSettings?.shopPhone || "";
    const companyEmail = adminSettings?.shopEmail || "";

    const fmtAmt = (v) =>
      `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
    const fmtDate = (d) =>
      d
        ? new Date(d).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })
        : "—";

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Segoe UI',Arial,sans-serif;font-size:13px;color:#1a1a1a;background:#fff;padding:36px}
.letterhead{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #166534;padding-bottom:14px;margin-bottom:22px}
.company-name{font-size:22px;font-weight:800;color:#166534}
.company-info{font-size:11px;color:#6b7280;margin-top:4px;line-height:1.6}
.slip-title{text-align:right}
.slip-title h2{font-size:18px;font-weight:700;color:#166534}
.slip-title .slip-no{font-size:12px;color:#6b7280;margin-top:4px}
.slip-title .slip-date{font-size:11px;color:#9ca3af}
.early-badge{display:inline-block;background:#fef2f2;color:#dc2626;border:1px solid #fecaca;border-radius:999px;padding:2px 10px;font-size:10px;font-weight:700;margin-bottom:14px}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:22px}
.info-card{border:1px solid #e5e7eb;border-radius:10px;padding:12px 14px}
.info-card-title{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#9ca3af;margin-bottom:8px}
.info-row{display:flex;justify-content:space-between;padding:3px 0;font-size:12px}
.info-row .label{color:#6b7280}
.info-row .value{font-weight:600;color:#111827}
.section-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;margin-bottom:8px}
table{width:100%;border-collapse:collapse;margin-bottom:18px}
th{background:#f9fafb;border-bottom:1px solid #e5e7eb;text-align:left;padding:8px 12px;font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.05em}
td{padding:8px 12px;border-bottom:1px solid #f3f4f6;font-size:12px}
tr:last-child td{border-bottom:none}
.amount-right{text-align:right}
.deduct-row td{color:#dc2626}
.credit-row td{color:#166534}
.total-row td{font-weight:700;font-size:14px;background:#f0fdf4;color:#166534;border-top:2px solid #166534}
.txn-table th,.txn-table td{font-size:11px}
.sig-section{display:flex;justify-content:space-between;margin-top:48px}
.sig-box{text-align:center;width:160px}
.sig-line{border-top:1px solid #374151;padding-top:6px;font-size:10px;color:#6b7280}
.footer{margin-top:28px;border-top:1px solid #e5e7eb;padding-top:10px;text-align:center;font-size:10px;color:#9ca3af}
.notes-box{background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:12px;color:#92400e}
</style>
</head>
<body>
<div class="letterhead">
  <div>
    <div class="company-name">${companyName}</div>
    <div class="company-info">
      ${companyAddress ? `${companyAddress}<br>` : ""}
      ${companyPhone ? `Phone: ${companyPhone}` : ""}
      ${companyEmail ? ` | ${companyEmail}` : ""}
    </div>
  </div>
  <div class="slip-title">
    <h2>Chit Closing Slip</h2>
    <div class="slip-no">Slip No: ${closing.refNo || "—"}</div>
    <div class="slip-date">${fmtDate(closing.billCreated || closing.created)}</div>
  </div>
</div>
 
${isEarlyClose ? '<div class="early-badge">⚠ Early Closure — Deductions Applied</div>' : ""}
 
<div class="info-grid">
  <div class="info-card">
    <div class="info-card-title">Customer Details</div>
    <div class="info-row"><span class="label">Name</span><span class="value">${order?.user?.fullName || "—"}</span></div>
    <div class="info-row"><span class="label">Mobile</span><span class="value">${order?.user?.phoneNumber || "—"}</span></div>
    <div class="info-row"><span class="label">Passbook No.</span><span class="value">${order?.passbookNumber || "—"}</span></div>
  </div>
  <div class="info-card">
    <div class="info-card-title">Chit Details</div>
    <div class="info-row"><span class="label">Plan</span><span class="value">${planName || "—"}</span></div>
    <div class="info-row"><span class="label">Join Date</span><span class="value">${fmtDate(order?.date)}</span></div>
    <div class="info-row"><span class="label">Close Date</span><span class="value">${fmtDate(closing.billCreated || closing.created)}</span></div>
    <div class="info-row"><span class="label">Installments Paid</span><span class="value">${transactions.length} / ${totalInstallments || "—"}</span></div>
  </div>
</div>
 
<div class="section-title">Payment Breakdown</div>
<table>
  <thead><tr><th>Description</th><th class="amount-right">Amount</th></tr></thead>
  <tbody>
    <tr class="credit-row"><td>Total Amount Paid</td><td class="amount-right">${fmtAmt(totalPaid)}</td></tr>
    ${additionAmount > 0 ? `<tr class="credit-row"><td>Additional Amount (Admin)</td><td class="amount-right">+ ${fmtAmt(additionAmount)}</td></tr>` : ""}
    ${isEarlyClose && giftDeduction > 0 ? `<tr class="deduct-row"><td>Gift Deduction — ${giftTitle} (Early Closure)</td><td class="amount-right">− ${fmtAmt(giftDeduction)}</td></tr>` : ""}
    ${isEarlyClose && offerDeduction > 0 ? `<tr class="deduct-row"><td>Offer Product Deduction — ${offerTitle} (Early Closure)</td><td class="amount-right">− ${fmtAmt(offerDeduction)}</td></tr>` : ""}
    ${isEarlyClose && wastageDeduction > 0 ? `<tr class="deduct-row"><td>Wastage Deduction (Early Closure)</td><td class="amount-right">− ${fmtAmt(wastageDeduction)}</td></tr>` : ""}
    ${deductionAmount > 0 ? `<tr class="deduct-row"><td>Manual Deduction (Admin)</td><td class="amount-right">− ${fmtAmt(deductionAmount)}</td></tr>` : ""}
    ${totalDeduction > 0 ? `<tr class="deduct-row"><td><strong>Total Deduction</strong></td><td class="amount-right"><strong>− ${fmtAmt(totalDeduction)}</strong></td></tr>` : ""}
    <tr class="total-row"><td>Net Closing Amount</td><td class="amount-right">${fmtAmt(netClosing)}</td></tr>
  </tbody>
</table>
 
${
  transactions.length > 0
    ? `
<div class="section-title">Installment History</div>
<table class="txn-table">
  <thead><tr><th>#</th><th>Paid Date</th><th>Due Date</th><th>Payment Method</th><th class="amount-right">Amount</th></tr></thead>
  <tbody>
    ${transactions
      .map(
        (t, i) => `<tr>
      <td>${i + 1}</td>
      <td>${fmtDate(t.paidDate)}</td>
      <td>${fmtDate(t.dueDate)}</td>
      <td style="text-transform:capitalize">${t.paymentMethod || "—"}</td>
      <td class="amount-right">${fmtAmt(t.amount)}</td>
    </tr>`,
      )
      .join("")}
  </tbody>
</table>`
    : ""
}
 
${closing.notes ? `<div class="notes-box"><strong>Notes:</strong> ${closing.notes}</div>` : ""}
 
<div class="sig-section">
  <div class="sig-box"><div class="sig-line">Authorised Signatory</div></div>
  <div class="sig-box"><div class="sig-line">Customer Signature</div></div>
</div>
 
<div class="footer">
  Computer-generated document — ${companyName} &nbsp;|&nbsp; Slip No: ${closing.refNo} &nbsp;|&nbsp; ${new Date().toLocaleString("en-IN")}
</div>
</body>
</html>`;

    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "20px", bottom: "20px", left: "0", right: "0" },
    });
    await browser.close();

    const filename = `chit-closing-${closing.refNo || id}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", pdf.length);
    return res.end(pdf);
  } catch (err) {
    console.error("[chit-closing-print]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.get("/app-chit-customer-installment-details", async (req, res) => {
  try {
    const { user_id, order_id } = req.query;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const customerId = Number(user_id);
    if (!user_id || isNaN(customerId) || customerId <= 0) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }
    const orderId = order_id ? Number(order_id) : null;

    // ── Validate user ─────────────────────────────────────────
    const userExists = await prisma.amigoUsers.findUnique({
      where: { id: customerId },
      select: { id: true, status: true },
    });
    if (!userExists) {
      return res
        .status(200)
        .json({ text: "Error", message: "Incorrect login details." });
    }

    // ── Fetch orders ──────────────────────────────────────────
    const orderWhere = {
      userId: customerId,
      ...(orderId ? { id: orderId } : {}),
    };

    const orders = await prisma.amigoChitOrder.findMany({
      where: orderWhere,
      select: {
        id: true,
        userId: true,
        schemeId: true,
        passbookNumber: true,
        paymentMode: true,
        paymentMethod: true,
        instalmentAmount: true,
        totalPayable: true,
        status: true,
        salesPerson: true,
        createdAt: true,
      },
    });

    if (!orders.length) {
      return res
        .status(200)
        .json({ text: "Error", message: "No orders found." });
    }

    const result = [];

    for (const order of orders) {
      const paymentModeJson =
        typeof order.paymentMode === "string"
          ? JSON.parse(order.paymentMode)
          : order.paymentMode || {};

      const planType =
        paymentModeJson?.durationType || paymentModeJson?.type || "monthly";
      const planAmount = Number(
        order.instalmentAmount || order.totalPayable || 0,
      );
      const duration = Number(
        paymentModeJson?.durationPeriod || paymentModeJson?.duration || 12,
      );
      const planName =
        paymentModeJson?.planName || String(order.schemeId || "");

      // ── Fetch plan for metal info ─────────────────────────
      const plan = order.schemeId
        ? await prisma.amigoChitPlan.findFirst({
            where: { id: order.schemeId },
          })
        : null;

      const metalType = plan?.metalType?.toLowerCase() || "gold";
      const purity = plan?.purity || "22";

      // ── Latest gold rate ──────────────────────────────────
      const latestRate = await prisma.amigoGoldRateHistory.findFirst({
        orderBy: { id: "desc" },
      });

      const rateMap = {
        22: Number(latestRate?.twentytwo || 0),
        24: Number(latestRate?.twentyfour || 0),
        18: Number(latestRate?.eighteen || 0),
        silver: Number(latestRate?.silver || 0),
      };
      const rate =
        metalType === "silver"
          ? rateMap["silver"]
          : rateMap[purity] || rateMap["22"];

      // ── Fetch all due items for this order ────────────────
      const dueItems = await prisma.amigoChitOrdersDueItems.findMany({
        where: { orderId: order.id },
        orderBy: { paidDueDate: "asc" },
      });

      // ── Fetch all payments for this order ─────────────────
      const payments = await prisma.amigoChitOrdersPayments.findMany({
        where: { orderId: order.id },
        orderBy: { id: "asc" },
        select: {
          id: true,
          instno: true,
          amount: true,
          goldRate: true,
          goldWeight: true,
          paymentMode: true,
          paymentGatewayType: true,
          transactionStatus: true,
          paymentStatus: true,
          created: true,
        },
      });

      // ── Build installment list ────────────────────────────
      let installments = [];

      if (dueItems.length > 0) {
        // Build from existing due items
        installments = dueItems.map((item, index) => {
          const dueAmount = Number(item.amount || planAmount);
          const paidAmount = Number(item.paidAmount || 0);
          const payingAmount = Number(item.payingAmount || 0);
          const balance = Number(item.balanceAmount ?? dueAmount - paidAmount);
          const isPaid =
            item.paymentStatus === "paid" || paidAmount >= dueAmount;
          const isPartial = !isPaid && paidAmount > 0;
          const isPending = !isPaid && paidAmount === 0;

          const goldWeight =
            rate > 0 ? parseFloat((paidAmount / rate).toFixed(4)) : 0;

          // find linked payment
          const linkedPayment =
            payments.find((p) => p.id === item.paymentId) || null;

          return {
            installment_no: index + 1,
            due_date: item.paidDueDate
              ? new Date(item.paidDueDate).toISOString().slice(0, 10)
              : null,
            due_amount: String(dueAmount),
            paid_amount: String(paidAmount),
            paying_amount: String(payingAmount),
            balance_amount: String(balance),
            status: isPaid ? "paid" : isPartial ? "partial" : "pending",
            payment_status: item.paymentStatus || "pending",
            gold_rate: String(rate),
            gold_weight: String(goldWeight),
            payment_type:
              linkedPayment?.paymentGatewayType ||
              order.paymentMethod ||
              "online",
            transaction_status: linkedPayment?.transactionStatus || null,
            payment_id: item.paymentId || null,
            due_item_id: item.id,
          };
        });
      } else {
        // No due items yet — generate expected schedule
        let dueDateStr = new Date(order.createdAt).toISOString().slice(0, 10);

        for (let i = 1; i <= duration; i++) {
          installments.push({
            installment_no: i,
            due_date: dueDateStr,
            due_amount: String(planAmount),
            paid_amount: "0",
            paying_amount: "0",
            balance_amount: String(planAmount),
            status: "pending",
            payment_status: "pending",
            gold_rate: String(rate),
            gold_weight: "0",
            payment_type: order.paymentMethod || "online",
            transaction_status: null,
            payment_id: null,
            due_item_id: null,
          });

          const d = new Date(dueDateStr);
          if (planType === "daily") d.setDate(d.getDate() + 1);
          else if (planType === "weekly") d.setDate(d.getDate() + 7);
          else d.setMonth(d.getMonth() + 1);
          dueDateStr = d.toISOString().slice(0, 10);
        }
      }

      // ── Summary ───────────────────────────────────────────
      const totalDue = installments.reduce(
        (s, i) => s + Number(i.due_amount),
        0,
      );
      const totalPaid = installments.reduce(
        (s, i) => s + Number(i.paid_amount),
        0,
      );
      const totalBalance = totalDue - totalPaid;
      const paidCount = installments.filter((i) => i.status === "paid").length;
      const partialCount = installments.filter(
        (i) => i.status === "partial",
      ).length;
      const pendingCount = installments.filter(
        (i) => i.status === "pending",
      ).length;
      const totalGoldWeight = parseFloat(
        installments.reduce((s, i) => s + Number(i.gold_weight), 0).toFixed(4),
      );

      result.push({
        order_id: order.id,
        passbook_number: order.passbookNumber,
        plan_name: planName,
        plan_type: planType,
        plan_amount: String(planAmount),
        total_duration: duration,
        metal_type: metalType,
        purity: purity,
        current_rate: String(rate),
        summary: {
          total_due: String(totalDue),
          total_paid: String(totalPaid),
          total_balance: String(totalBalance),
          total_gold_weight: String(totalGoldWeight),
          paid_installments: paidCount,
          partial_installments: partialCount,
          pending_installments: pendingCount,
          total_installments: installments.length,
          progress_percent: parseFloat(
            ((paidCount / (installments.length || 1)) * 100).toFixed(2),
          ),
        },
        installments,
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: result,
    });
  } catch (err) {
    console.error("app-chit-customer-installment-details error:", err);
  }
});



router.get("/app-digigold-chit-customer-status", async (req, res) => {
  try {
    // Accept string, number, or array (takes the first value), then safely trim
    const rawCustomerCode =
      req.query.customerCode ?? req.body?.customerCode ?? "";

    const customerCode = String(
      Array.isArray(rawCustomerCode)
        ? (rawCustomerCode[0] ?? "")
        : rawCustomerCode,
    ).trim();

    if (!customerCode) {
      return res.status(400).json({
        text: "Error",
        message: "customerCode is required",
      });
    }

    // ── Step 1 onward: UNCHANGED ──────────────────────────────────
    const isNumericId = /^\d+$/.test(customerCode);

    const customerRows = isNumericId
      ? await prisma.$queryRaw`
          SELECT id, customer_id, full_name, phone_number, email, status
          FROM amigo_users
          WHERE id = ${Number(customerCode)}
          LIMIT 1
        `
      : await prisma.$queryRaw`
          SELECT id, customer_id, full_name, phone_number, email, status
          FROM amigo_users
          WHERE customer_id = ${customerCode}
          LIMIT 1
        `;

    const customer = customerRows?.[0];

    if (!customer) {
      return res.status(404).json({
        text: "Error",
        message: `No customer found for customerCode "${customerCode}"`,
      });
    }

    const customerId = Number(customer.id);

    // ── Step 2: DigiGold orders for this customer ─────────────────────
    const digiGoldOrders = await prisma.digigoldOrder.findMany({
      where: { userId: customerId },
      orderBy: { createdAt: "desc" },
    });

    const digiGoldSummary = digiGoldOrders.reduce(
      (acc, o) => {
        acc.total_orders += 1;
        acc.total_amount_paid += Number(o.totalAmount || 0);
        acc.total_gold_grams += Number(o.goldGrams || 0);
        if (o.paymentStatus === "paid") acc.paid_orders += 1;
        return acc;
      },
      {
        total_orders: 0,
        paid_orders: 0,
        total_amount_paid: 0,
        total_gold_grams: 0,
      },
    );

    // ── Step 3: Active Chit orders (status = "1" means active, "0" = closed)
    // Table confirmed: amigo_chit_order, linked via user_id
    const activeChitOrdersRaw = await prisma.$queryRaw`
      SELECT
        id, passbook_number, passbook_series, user_id, sales_person,
        date, time, scheme_id, metal_type, weight, today_rate,
        payment_mode, payment_method, instalment_amount, total_payable,
        status, created_at, updated_at
      FROM amigo_chit_order
      WHERE user_id = ${customerId} AND status = '1'
      ORDER BY id DESC
    `;

    const activeChitOrders = activeChitOrdersRaw.map((row) => ({
      order_id: row.id,
      passbook_number: row.passbook_number,
      passbook_series: row.passbook_series,
      sales_person: row.sales_person,
      date: row.date,
      time: row.time,
      scheme_id: row.scheme_id,
      metal_type: row.metal_type,
      weight: row.weight,
      today_rate: row.today_rate,
      payment_mode: row.payment_mode, // JSON string of payment breakdown, e.g. [{"type":"cash","amount":1500}]
      instalment_amount: row.instalment_amount,
      total_payable: row.total_payable,
      status: "active",
      created_at: row.created_at,
    }));

    // ── Step 4: Chit closing history (closed + pending-close drafts) ──
    const chitClosingHistory =
      await prisma.amigoChitOrderClosingRequest.findMany({
        where: { customerId: customerId },
        orderBy: { id: "desc" },
      });

    const chitClosingFormatted = chitClosingHistory.map((row) => {
      let summary = {};
      try {
        summary = row.summary ? JSON.parse(row.summary) : {};
      } catch {
        summary = {};
      }

      return {
        ref_no: row.refNo,
        order_id: row.orderId,
        status: row.status === 1 ? "closed" : "pending_draft",
        paid_amount: row.paidAmount,
        closing_amount: row.closingAmount,
        bill_no: row.billNo,
        bill_created: row.billCreated,
        summary,
        created: row.created,
      };
    });
    console.log("customer-status route file loaded — v2");

    // ── Final combined response ────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Customer status fetched successfully",
      data: {
        customer: {
          id: customer.id,
          customer_code: customer.customer_id,
          full_name: customer.full_name,
          phone_number: customer.phone_number,
          email: customer.email,
          status: customer.status,
        },

        digigold: {
          summary: {
            total_orders: digiGoldSummary.total_orders,
            paid_orders: digiGoldSummary.paid_orders,
            total_amount_paid: digiGoldSummary.total_amount_paid.toFixed(2),
            total_gold_grams: digiGoldSummary.total_gold_grams.toFixed(4),
          },
          orders: digiGoldOrders.map((o) => ({
            order_no: o.orderNo,
            order_type: o.orderType,
            plan_name: o.planName,
            metal_type: o.metalType,
            carat_type: o.caratType,
            gold_rate: o.goldRate,
            gold_grams: o.goldGrams,
            amount: o.amount,
            total_amount: o.totalAmount,
            payment_status: o.paymentStatus,
            order_status: o.orderStatus,
            order_date: o.orderDate,
          })),
        },

        chit: {
          active_orders_count: activeChitOrders.length,
          active_orders: activeChitOrders,
          closing_history_count: chitClosingFormatted.length,
          closing_history: chitClosingFormatted,
        },
      },
    });
  } catch (err) {
    console.error("[app-customer-status]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

module.exports = router;
