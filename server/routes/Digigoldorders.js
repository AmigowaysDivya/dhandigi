const express = require("express");
const prisma = require("../prisma");

const {
  fetchCurrentRates,
  getRateForPaymentType,
} = require("../utils/Metalrate");
const { generateOrderNo } = require("../utils/ordernumber");
const { calcNextDueDate } = require("../utils/Subduedate");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification, normalizeMobile } = require("../utils/otpService2");

const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");

const { formatDate } = require("../utils/Invoice/invoiceHelpers");
const { getMcxRates } = require("../utils/mcxRates");
const router = express.Router();

const METAL_TYPES = ["gold", "silver"];
const SIP_FREQUENCIES = ["daily", "weekly", "monthly"];
const PAYMENT_STATUSES = ["paid", "failed"]; // no pending — admin confirms first
const PAYMENT_TYPES = [
  "Admin-Order",
  "Upi",
  "Card",
  "Cash",
  "NetBanking",
  "Rtgs",
];

function shapeOrder(order) {
  return {
    id: order.id,
    orderNo: order.orderNo,
    orderType: order.orderType,
    planId: order.planId,
    planName: order.planName,
    metalType: order.metalType,
    caratType: order.caratType,
    goldRate: Number(order.goldRate),
    goldGrams: Number(order.goldGrams),
    amount: Number(order.amount),
    gst: order.gst ? Number(order.gst) : null,
    totalAmount: order.totalAmount ? Number(order.totalAmount) : null,
    paymentType: order.paymentType,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    txnId: order.txnId,
    gatewayName: order.gatewayName,
    gatewayOrderId: order.gatewayOrderId,
    gatewayResponse: order.gatewayResponse,
    sipInstallmentNo: order.sipInstallmentNo,
    sipTotalInstallments: order.sipTotalInstallments,
    sipNextDueDate: order.sipNextDueDate,
    sipFrequency: order.sipFrequency,
    sipMandateId: order.sipMandateId,
    sipSubscriptionId: order.sipSubscriptionId,
    sipSubscriptionDbId: order.sipSubscriptionDbId,
    orderDate: order.orderDate,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    user: order.user
      ? {
          id: order.user.id,
          customerId: order.user.customerId,
          fullName: order.user.fullName,
          phoneNumber: order.user.phoneNumber,
          email: order.user.email,
        }
      : undefined,
  };
}

/** Log to DigiTransaction inside a prisma tx (or prisma directly) */
async function logTransaction(tx, order, notes = null) {
  return tx.digiTransaction.create({
    data: {
      orderId: order.id,
      userId: order.userId,
      orderNo: order.orderNo,
      metalType: order.metalType,
      orderType: order.orderType,
      amount: order.amount,
      gst: order.gst,
      totalAmount: order.totalAmount,
      goldRate: order.goldRate,
      goldGrams: order.goldGrams,
      paymentType: order.paymentType,
      paymentStatus: order.paymentStatus,
      txnId: order.txnId,
      gatewayName: order.gatewayName,
      sipInstNo: order.sipInstallmentNo,
      notes,
    },
  });
}

/** Validate user exists and is active — returns user or sends error response */
async function resolveUser(res, userId) {
  const user = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
  });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return null;
  }
  if (user.status !== "1") {
    res.status(403).json({ error: "User account is not active" });
    return null;
  }
  return user;
}

/** Calculate grams, gst, totalAmount from rate + amount */
function calcAmounts(amount, goldRate, gst) {
  const grams = parseFloat((Number(amount) / Number(goldRate)).toFixed(4));
  const gstAmount = gst ? Number(gst) : null;
  const totalAmount = gstAmount ? Number(amount) + gstAmount : Number(amount);
  return { grams, gstAmount, totalAmount };
}

const buildPrefixedId = (config, nextNumber, now = new Date()) => {
  const rawFormat = Array.isArray(config.orderFormat)
    ? config.orderFormat
    : ["prefix", "autoincrementnumber"];

  const format = [...rawFormat, "none", "none", "none", "none"].slice(0, 4);

  const rawSeparators = Array.isArray(config.orderSeparators)
    ? config.orderSeparators
    : [];

  const separators = [0, 1, 2, 3].map((i) =>
    rawSeparators[i] && rawSeparators[i] !== "NONE" ? rawSeparators[i] : "",
  );

  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear()).slice(-2);

  // keeps leading zeros of the starting number, e.g. "0001" -> 0002
  const numberWidth = String(config.startingNumber || "1").length;

  const values = {
    prefix: config.prefix || "",
    autoincrementnumber: String(nextNumber).padStart(numberWidth, "0"),
    "date-month-year": `${day}${month}${year}`,
    suffix: config.suffix || "",
    none: "",
  };

  let result = "";

  format.forEach((item, index) => {
    const value = values[item];

    if (!value) {
      return;
    }

    result += value + separators[index];
  });

  return result;
};

router.post("/standard-create", async (req, res) => {
  try {
    const {
      user_id,
      metal_type,
      carat_type = null,
      plan_id = null,
      plan_name = null,
      payment_type = "Admin-Order",
      amount,
      gst = null,
      payment_status, // 'paid' | 'failed'
      txn_id = null,
      gateway_name = null,
      gateway_order_id = null,
      gateway_response = null,
      device_diagnostics_info = {},
    } = req.body || {};

    // ── Validate ──────────────────────────────────────────────────────────────
    const errors = [];
    if (!user_id) errors.push("user_id is required");
    if (!METAL_TYPES.includes(metal_type))
      errors.push("metal_type must be 'gold' or 'silver'");
    if (!amount || Number(amount) <= 0)
      errors.push("amount must be a positive number");
    if (!PAYMENT_STATUSES.includes(payment_status))
      errors.push("payment_status must be 'paid' or 'failed'");
    if (errors.length) return res.status(422).json({ errors });

    // ── User ──────────────────────────────────────────────────────────────────
    const user = await resolveUser(res, user_id);
    if (!user) return;

    // ── Purity Check ──────────────────────────────────────────────────────────
    // Customer must continue ordering in the same purity for the same metal.
    const previousOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId: Number(user_id),
        metalType: metal_type,
        paymentStatus: "paid",
        orderStatus: "paid",
        caratType: {
          not: null,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (previousOrder?.caratType) {
      const previousPurity = String(previousOrder.caratType)
        .trim()
        .toLowerCase();

      const requestedPurity = String(carat_type || "")
        .trim()
        .toLowerCase();

      if (previousPurity !== requestedPurity) {
        return res.status(422).json({
          success: false,
          message: `You can't order in ${carat_type} purity as you already bought ${previousOrder.caratType} ${metal_type}.`,
        });
      }
    }

    // ── Rate ──────────────────────────────────────────────────────────────────
    const rates = await fetchCurrentRates();
    const goldRate = getRateForPaymentType(rates, metal_type, payment_type);

    if (!goldRate) {
      return res.status(400).json({
        success: false,
        message: `Rate not available for ${metal_type}.`,
      });
    }

    // ── Amounts ───────────────────────────────────────────────────────────────
    const { grams, gstAmount, totalAmount } = calcAmounts(
      amount,
      goldRate,
      gst,
    );

    const order = await prisma.$transaction(async (tx) => {
      // =======================================================
      // GET DIGIGOLD SAVE ORDER PREFIX
      // =======================================================

      const prefixTitle =
        metal_type === "gold" ? "DIGIGOLD SAVE ORDER" : "DIGISILVER SAVE ORDER";

      const prefixConfig = await tx.amigoChitOrderPrefix.findFirst({
        where: {
          title: prefixTitle,
        },
        orderBy: {
          id: "asc",
        },
      });

      if (!prefixConfig) {
        throw new Error("DIGIGOLD_PREFIX_NOT_FOUND");
      }

      // =======================================================
      // INCREASE CURRENT NUMBER
      // =======================================================

      const updatedPrefix = await tx.amigoChitOrderPrefix.update({
        where: {
          id: prefixConfig.id,
        },
        data: {
          currentNumber: {
            increment: 1,
          },
        },
      });

      // =======================================================
      // GENERATE ORDER NUMBER
      // =======================================================

      const nextNumber = Number(updatedPrefix.currentNumber);

      const orderNo = buildPrefixedId(prefixConfig, nextNumber);

      // =======================================================
      // CREATE DIGIGOLD ORDER
      // =======================================================

      const created = await tx.digigoldOrder.create({
        data: {
          userId: Number(user_id),
          orderNo,
          orderType: "standard",
          planId: plan_id ? Number(plan_id) : null,
          planName: plan_name,
          metalType: metal_type,
          caratType: carat_type,
          goldRate: Number(goldRate),
          goldGrams: grams,
          amount: Number(amount),
          gst: gstAmount,
          totalAmount,
          paymentType: payment_type,
          paymentStatus: payment_status,
          orderStatus: payment_status === "paid" ? "paid" : "failed",
          txnId: txn_id,
          gatewayName: gateway_name,
          gatewayOrderId: gateway_order_id,
          gatewayResponse: gateway_response,
        },

        include: {
          user: true,
        },
      });

      // =======================================================
      // UPDATE USER SAVINGS
      // =======================================================

      if (payment_status === "paid") {
        const savingsField =
          metal_type === "gold" ? "goldSavings" : "silverSavings";

        await tx.amigoUsers.update({
          where: {
            id: Number(user_id),
          },
          data: {
            [savingsField]: {
              increment: grams,
            },
          },
        });
      }

      await logTransaction(
        tx,
        created,
        payment_status === "paid"
          ? "Standard order — admin confirmed paid"
          : "Standard order — payment failed",
      );

      return created;
    });

    console.log("Payment Status: ", payment_status);

    let invoicePdf = null;

    if (payment_status === "paid") {
      try {
        console.log("========================================");
        console.log("📄 INVOICE GENERATION STARTED");
        console.log("Order ID:", order.id);
        console.log("Order No:", order.orderNo);
        console.log("Payment Status:", payment_status);

        invoicePdf = await generateInvoicePdf({
          type: "DIGIGOLD_STANDARD",
          data: {
            customerName: user.fullName || "",
            phoneNumber: user.phoneNumber || "",
            email: user.email || "",
            orderNo: order.orderNo || "",
            metalType: order.metalType || "",
            caratType: order.caratType || "",
            planName: order.planName || "",
            goldRate: order.goldRate,
            goldGrams: order.goldGrams,
            amount: order.amount,
            gst: order.gst,
            totalAmount: order.totalAmount,
            paymentType: order.paymentType || "",
            paymentStatus: order.paymentStatus || "",
            txnId: order.txnId || "",
          },
        });

        console.log(`Standard DigiGold invoice generated: ${order.orderNo}`);

        if (invoicePdf) {
          console.log("✅ INVOICE CREATED SUCCESSFULLY");
          console.log("Invoice Type:", typeof invoicePdf);

          if (Buffer.isBuffer(invoicePdf)) {
            console.log("Invoice is Buffer: YES");
            console.log("Invoice Size:", invoicePdf.length, "bytes");
            console.log(
              "Invoice Size:",
              (invoicePdf.length / 1024).toFixed(2),
              "KB",
            );
          } else {
            console.log("Invoice is Buffer: NO");
          }

          console.log("Invoice Available for Notification: YES");
        } else {
          console.log("❌ INVOICE NOT CREATED");
          console.log("Invoice Available for Notification: NO");
        }

        console.log("========================================");
      } catch (invoiceErr) {
        console.error(
          "Standard DigiGold invoice generation failed:",
          invoiceErr.message,
        );

        console.error("❌ INVOICE GENERATION FAILED");
        console.error("Order No:", order.orderNo);
        console.error("Error:", invoiceErr.message);
        console.error("Stack:", invoiceErr.stack);

        // Order should NOT fail because invoice generation failed
        invoicePdf = null;
      }
    } else {
      console.log("ℹ️ INVOICE NOT GENERATED");
      console.log("Reason: Payment status is", payment_status);
    }

    try {
      await createUserActivity({
        activityType:
          metal_type === "gold"
            ? "DIGIGOLD_ORDER_CREATED"
            : "DIGISILVER_ORDER_CREATED",
        userId: Number(user.id),
        orderId: Number(order.id),
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "Standard DigiGold/Silver order activity failed:",
        activityErr.message,
      );
    }

    try {
      const notificationValues = {
        NAME: user.fullName || "",
        CUSTOMER_ID: user.customerId || user.id || "", // ADD
        MOBILE_NUMBER: user.phoneNumber || "", // ADD
        ORDER_NO: order.orderNo || "",
        AMOUNT: String(order.totalAmount ?? order.amount ?? ""),
        METAL: order.metalType || "",
        CARAT: order.caratType || "",
        PLAN: order.planName || "",
        PAYMENT_STATUS: order.paymentStatus || "",
        INVOICE_URL: invoiceUrl || "",
      };

      await sendNotification({
        message_type: "template",
        purpose: "notification_pdf",
        userId: Number(user.id),
        email: user.email || undefined,
        mobileNumber: user.phoneNumber || undefined,
        values: notificationValues,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        attachments: invoicePdf
          ? [
              {
                filename: `Invoice-${order.orderNo}.pdf`,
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
        purpose: "quick_savings",
        userId: Number(user.id),
        values: notificationValues,
        data: {
          orderId: String(order.id),
          orderNo: String(order.orderNo),
          type: "DIGIGOLD_ORDER_CREATED",
          invoiceUrl: invoiceUrl || "",
        },
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error(
        "Standard DigiGold/Silver order notification failed:",
        notifyErr.message,
      );
    }

    return res.status(201).json({ data: shapeOrder(order) });
  } catch (err) {
    console.error("STANDARD CREATE ERROR:", err);
    return res
      .status(500)
      .json({ message: "Server error", error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /subscription-create
// Admin confirms first installment payment, then calls this.
// Creates subscription record + first installment order in one transaction.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/subscription-create", async (req, res) => {
  try {
    const {
      user_id,
      metal_type,
      carat_type = null,
      plan_id = null,
      plan_name = null,
      payment_type = "Admin-Order",
      amount,
      gst = null,
      frequency,
      total_installments,
      payment_status,
      txn_id = null,
      gateway_name = null,
      mandate_id = null,
      gateway_subscription_id = null,
      gateway_response = null,
      device_diagnostics_info = {},
    } = req.body || {};

    const errors = [];
    if (!user_id) errors.push("user_id is required");
    if (!METAL_TYPES.includes(metal_type))
      errors.push("metal_type must be 'gold' or 'silver'");
    if (!amount || Number(amount) <= 0)
      errors.push("amount must be a positive number");
    if (!SIP_FREQUENCIES.includes(frequency))
      errors.push("frequency must be 'daily', 'weekly' or 'monthly'");
    if (!total_installments || Number(total_installments) <= 0)
      errors.push("total_installments must be a positive number");
    if (!PAYMENT_STATUSES.includes(payment_status))
      errors.push("payment_status must be 'paid' or 'failed'");
    if (errors.length) return res.status(422).json({ errors });

    const user = await resolveUser(res, user_id);
    if (!user) return;

    // ── Purity Check ──────────────────────────────────────────────────────────
    // Customer must continue using the same purity for the same metal.
    // Only successful/paid previous orders are considered.
    const previousOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId: Number(user_id),
        metalType: metal_type,
        paymentStatus: "paid",
        orderStatus: "paid",
        caratType: {
          not: null,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (previousOrder?.caratType) {
      const previousPurity = String(previousOrder.caratType)
        .trim()
        .toLowerCase();

      const requestedPurity = String(carat_type || "")
        .trim()
        .toLowerCase();

      if (previousPurity !== requestedPurity) {
        return res.status(422).json({
          success: false,
          message: `You can't order in ${carat_type} purity as you already bought ${previousOrder.caratType} ${metal_type}.`,
        });
      }
    }

    // ── Block duplicate active SIP subscription for same metal ────────────────
    // Standard (one-time) orders have no such limit — this rule applies to SIP only.
    const activeSubField =
      metal_type === "gold"
        ? "goldSubscriptionOrderId"
        : "silverSubscriptionOrderId";
    if (user[activeSubField]) {
      return res.status(409).json({
        error: `User already has an active ${metal_type} subscription. Cancel it first.`,
      });
    }

    const rates = await fetchCurrentRates();
    const goldRate = getRateForPaymentType(rates, metal_type, payment_type);

    const { grams, gstAmount, totalAmount } = calcAmounts(
      amount,
      goldRate,
      gst,
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextDueDate = calcNextDueDate(today, frequency);

    // ─────────────────────────────────────────────────────────────────────
    // Transaction
    // ─────────────────────────────────────────────────────────────────────

    const result = await prisma.$transaction(async (tx) => {
      const prefixTitle =
        metal_type === "gold" ? "DIGIGOLD SAVE ORDER" : "DIGISILVER SAVE ORDER";

      const prefixConfig = await tx.amigoChitOrderPrefix.findFirst({
        where: {
          title: prefixTitle,
        },
        orderBy: {
          id: "asc",
        },
      });

      if (!prefixConfig) {
        throw new Error(`${prefixTitle}_PREFIX_NOT_FOUND`);
      }

      // ───────────────────────────────────────────────────────────────
      // Atomically increment currentNumber
      // ───────────────────────────────────────────────────────────────

      const updatedPrefix = await tx.amigoChitOrderPrefix.update({
        where: {
          id: prefixConfig.id,
        },
        data: {
          currentNumber: {
            increment: 1,
          },
        },
      });

      const nextNumber = Number(updatedPrefix.currentNumber);

      // ───────────────────────────────────────────────────────────────
      // Build Order Number
      // ───────────────────────────────────────────────────────────────

      const orderNo = buildPrefixedId(prefixConfig, nextNumber);

      // ───────────────────────────────────────────────────────────────
      // Create SIP Subscription
      // ───────────────────────────────────────────────────────────────

      const subscription = await tx.digigoldSipSubscription.create({
        data: {
          userId: Number(user_id),
          planId: plan_id ? Number(plan_id) : null,
          planName: plan_name ?? null,
          metalType: metal_type,
          caratType: carat_type,
          frequency,
          amount: Number(amount),
          gst: gstAmount,
          totalAmount,
          paymentType: payment_type,
          totalInstallments: Number(total_installments),
          paidInstallments: payment_status === "paid" ? 1 : 0,
          failedInstallments: payment_status === "failed" ? 1 : 0,
          nextDueDate,
          mandateId: mandate_id,
          gatewayName: gateway_name,
          gatewaySubscriptionId: gateway_subscription_id,
          totalGramsAccumulated: payment_status === "paid" ? grams : 0,
          totalAmountPaid: payment_status === "paid" ? Number(amount) : 0,
          lastPaidDate: payment_status === "paid" ? new Date() : null,
          status: "active",
          startDate: today,
        },
      });

      // ───────────────────────────────────────────────────────────────
      // Create DigiGold Order
      // ───────────────────────────────────────────────────────────────

      const order = await tx.digigoldOrder.create({
        data: {
          userId: Number(user_id),
          orderNo,
          orderType: "sip",
          planId: plan_id ? Number(plan_id) : null,
          planName: plan_name ?? null,
          metalType: metal_type,
          caratType: carat_type,
          goldRate: Number(goldRate),
          goldGrams: grams,
          amount: Number(amount),
          gst: gstAmount,
          totalAmount,
          paymentType: payment_type,
          paymentStatus: payment_status,
          orderStatus: payment_status === "paid" ? "paid" : "failed",
          txnId: txn_id,
          gatewayName: gateway_name,
          gatewayResponse: gateway_response,
          sipInstallmentNo: 1,
          sipTotalInstallments: Number(total_installments),
          sipNextDueDate: nextDueDate,
          sipFrequency: frequency,
          sipMandateId: mandate_id,
          sipSubscriptionDbId: subscription.id,
        },

        include: {
          user: true,
        },
      });

      // ───────────────────────────────────────────────────────────────
      // Save Active Subscription ID
      // ───────────────────────────────────────────────────────────────

      await tx.amigoUsers.update({
        where: {
          id: Number(user_id),
        },

        data: {
          [activeSubField]: String(subscription.id),
        },
      });

      // ───────────────────────────────────────────────────────────────
      // Update Savings
      // ───────────────────────────────────────────────────────────────

      if (payment_status === "paid") {
        const savingsField =
          metal_type === "gold" ? "goldSavings" : "silverSavings";

        await tx.amigoUsers.update({
          where: {
            id: Number(user_id),
          },

          data: {
            [savingsField]: {
              increment: grams,
            },
          },
        });
      }

      // ───────────────────────────────────────────────────────────────
      // Transaction Log
      // ───────────────────────────────────────────────────────────────

      await logTransaction(
        tx,
        order,
        payment_status === "paid"
          ? "SIP installment 1 — admin confirmed paid"
          : "SIP installment 1 — payment failed",
      );

      return {
        subscription,
        order,
      };
    });

    let invoicePdf = null;
    let invoiceUrl = null;

    if (payment_status === "paid") {
      try {
        invoiceUrl = `${process.env.BASE_URL}/api/digigold/order/${result.order.id}/invoice`;

        console.log("SIP Invoice URL:", invoiceUrl);

        invoicePdf = await generateInvoicePdf({
          type: "DIGIGOLD_SIP",
          data: {
            customerName: user.fullName || "",
            phoneNumber: user.phoneNumber || "",
            email: user.email || "",

            orderNo: result.order.orderNo || "",
            paymentStatus: result.order.paymentStatus || "",
            txnId: result.order.txnId || "",

            subscriptionId: result.subscription.id,
            planName: result.subscription.planName || "",
            frequency: result.subscription.frequency || "",
            installmentNo: result.order.sipInstallmentNo || 1,
            totalInstallments:
              result.order.sipTotalInstallments ||
              result.subscription.totalInstallments ||
              0,

            startDate: result.subscription.startDate,
            nextDueDate: result.subscription.nextDueDate,

            metalType: result.order.metalType || "",
            caratType: result.order.caratType || "",

            goldRate: result.order.goldRate,
            goldGrams: result.order.goldGrams,

            amount: result.order.amount,
            gst: result.order.gst,
            totalAmount: result.order.totalAmount,

            paymentType: result.order.paymentType || "",
          },
        });

        console.log("SIP invoice generated successfully");
        console.log("SIP invoice is Buffer:", Buffer.isBuffer(invoicePdf));
        console.log(
          "SIP invoice size:",
          Buffer.isBuffer(invoicePdf) ? invoicePdf.length : null,
        );
      } catch (invoiceErr) {
        console.error("SIP invoice generation failed:", invoiceErr.message);
        console.error(invoiceErr.stack);

        invoicePdf = null;
        invoiceUrl = null;
      }
    }

    try {
      await createUserActivity({
        activityType: "digigold_sip_subscription_created",
        userId: Number(user_id),
        orderId: Number(result.order.id),
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("SIP subscription activity failed:", activityErr.message);
    }

    try {
      const notificationValues = {
        NAME: user.fullName || "",
        CUSTOMER_ID: user.customerId || user.id || "",
        MOBILE_NUMBER: user.phoneNumber || "",
        ORDER_NO: result.order.orderNo || "",
        AMOUNT: String(result.order.amount ?? ""),
        TOTAL_AMOUNT: String(result.order.totalAmount ?? ""),
        METAL: result.order.metalType || "",
        CARAT: result.order.caratType || "",
        PLAN: result.order.planName || "",
        FREQUENCY: result.order.sipFrequency || "",
        INSTALLMENTS: String(
          result.order.sipTotalInstallments ??
            result.subscription.totalInstallments ??
            "",
        ),
        INSTALLMENT_NO: String(result.order.sipInstallmentNo ?? 1),
        PAYMENT_STATUS: result.order.paymentStatus || "",
        PAYMENT_TYPE: result.order.paymentType || "",
        TRANSACTION_ID: result.order.txnId || "",
        SUBSCRIPTION_ID: String(result.subscription.id),
        NEXT_DUE_DATE: result.subscription.nextDueDate
          ? formatDate(result.subscription.nextDueDate)
          : "",
        INVOICE_URL: invoiceUrl || "",
      };

      // Email / SMS / WhatsApp
      await sendNotification({
        message_type: "template",
        purpose: "notification_pdf",
        email: user.email || undefined,
        mobileNumber: normalizeMobile(user.phoneNumber),
        values: notificationValues,
        userId: Number(user_id),
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        attachments: invoicePdf
          ? [
              {
                filename: `Invoice-${result.order.orderNo}.pdf`,
                content: invoicePdf,
                contentType: "application/pdf",
              },
            ]
          : [],
        invoicePdf: invoicePdf || null,
        sendAdminNotification: true,
      });

      // Push
      await sendNotification({
        message_type: "push",
        purpose: "New Offer",
        userId: Number(user_id),
        values: notificationValues,
        data: {
          subscriptionId: String(result.subscription.id),
          orderId: String(result.order.id),
          orderNo: String(result.order.orderNo),
          type: "DIGIGOLD_SIP_SUBSCRIPTION_CREATED",
        },
        applicationType: "Digigold_Admin_Panel",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("SIP subscription notification failed:", notifyErr.message);
    }

    return res.status(201).json({
      data: {
        subscriptionId: result.subscription.id,
        order: shapeOrder(result.order),
        nextDueDate: result.subscription.nextDueDate,
      },
    });
  } catch (err) {
    console.error("SUBSCRIPTION CREATE ERROR:", err);
    return res
      .status(500)
      .json({ message: "Server error", error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /order-list
// List all orders (standard + sip) with filters and pagination
// ─────────────────────────────────────────────────────────────────────────────
router.post("/order-list", async (req, res) => {
  try {
    const {
      order_type,
      metal_type,
      payment_type,
      payment_status,
      from,
      to,
      search,
      page: p,
      limit: l,
    } = req.body || {};

    const page = Math.max(Number(p) || 1, 1);
    const limit = Math.min(Math.max(Number(l) || 10, 1), 100);
    const skip = (page - 1) * limit;

    const where = {};

    if (["standard", "sip"].includes(order_type)) where.orderType = order_type;
    if (METAL_TYPES.includes(metal_type)) where.metalType = metal_type;
    if (payment_type) where.paymentType = payment_type;
    if (payment_status) where.paymentStatus = payment_status;

    if (from || to) {
      where.orderDate = {};
      if (from) where.orderDate.gte = new Date(from);
      if (to) where.orderDate.lte = new Date(to);
    }

    if (search) {
      where.OR = [
        { orderNo: { contains: search, mode: "insensitive" } },
        { user: { fullName: { contains: search, mode: "insensitive" } } },
        { user: { phoneNumber: { contains: search, mode: "insensitive" } } },
        { user: { customerId: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [total, orders] = await Promise.all([
      prisma.digigoldOrder.count({ where }),
      prisma.digigoldOrder.findMany({
        where,
        include: { user: true },
        orderBy: { orderDate: "desc" },
        skip,
        take: limit,
      }),
    ]);

    return res.json({
      data: orders.map(shapeOrder),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    console.error("ORDER LIST ERROR:", err);
    return res.status(500).json({ message: "Server error" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /subscription-list
// List subscriptions with filters and pagination
// ─────────────────────────────────────────────────────────────────────────────
router.post("/subscription-list", async (req, res) => {
  try {
    const { user_id, metal_type, status, page: p, limit: l } = req.body || {};

    const page = Math.max(Number(p) || 1, 1);
    const limit = Math.min(Math.max(Number(l) || 10, 1), 100);
    const skip = (page - 1) * limit;

    const where = {};
    if (user_id) where.userId = Number(user_id);
    if (metal_type) where.metalType = metal_type;
    if (status) where.status = status;

    const [total, subs] = await Promise.all([
      prisma.digigoldSipSubscription.count({ where }),
      prisma.digigoldSipSubscription.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              customerId: true,
              fullName: true,
              phoneNumber: true,
              customerSeries: true,
            },
          },
        },
      }),
    ]);

    return res.json({
      data: subs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    console.error("SUBSCRIPTION LIST ERROR:", err);
    return res.status(500).json({ message: "Server error" });
  }
});


// ─────────────────────────────────────────────────────────────────────────────
// ADD AT TOP OF FILE
// ─────────────────────────────────────────────────────────────────────────────
// const { getMcxRates } = require("../utils/Metalrate"); // <- use your real path

// ─────────────────────────────────────────────────────────────────────────────
// SELL HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/** Settled rows + pending DEBITS (pending sells are already reserved) */
const WALLET_BALANCE_FILTER = {
  OR: [{ status: "success" }, { status: "pending", creditType: "debit" }],
};

/** Net wallet grams (debits are stored negative, so a plain sum is the balance) */
async function getWalletGrams(client, userId, metalType) {
  const agg = await client.digiWalletTransaction.aggregate({
    where: {
      userId,
      metalType: { in: [metalType.toLowerCase(), metalType.toUpperCase()] },
      ...WALLET_BALANCE_FILTER,
    },
    _sum: { goldGrams: true },
  });
  return Number(agg._sum.goldGrams || 0);
}

async function checkWithdrawalLimit(userId, sellAmount) {
  const limitRow = await prisma.amigoWithdrawalLimitList.findFirst({
    where: { userId },
  });
  if (!limitRow) return null;

  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const weekStart = new Date(dayStart);
  weekStart.setDate(dayStart.getDate() - dayStart.getDay());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const rangeStart = weekStart < monthStart ? weekStart : monthStart;
  const rangeEnd = weekEnd > monthEnd ? weekEnd : monthEnd;

  const previous = await prisma.amigoWithdrawalRequests.findMany({
    where: {
      userId,
      created: { gte: rangeStart, lt: rangeEnd },
      withdrawalStatus: { notIn: [2] }, // 2 = rejected
    },
    select: { amount: true, created: true },
  });

  const sumBetween = (from, to) =>
    previous
      .filter((r) => r.created >= from && r.created < to)
      .reduce((s, r) => s + Number(r.amount || 0), 0);

  const limits = [
    { name: "Daily", limit: limitRow.dailyLimit, used: sumBetween(dayStart, dayEnd) },
    { name: "Weekly", limit: limitRow.weeklyLimit, used: sumBetween(weekStart, weekEnd) },
    { name: "Monthly", limit: limitRow.monthlyLimit, used: sumBetween(monthStart, monthEnd) },
  ];

  for (const { name, limit, used } of limits) {
    if (limit > 0 && used + sellAmount > limit) {
      const remaining = Math.max(limit - used, 0);
      return `${name} withdrawal limit reached. Limit ₹${limit}, remaining ₹${remaining}`;
    }
  }
  return null;
}

/** Business-rule failure -> 422 */
class SellRuleError extends Error {
  constructor(message, extra = {}) {
    super(message);
    this.isSellRule = true;
    this.extra = extra;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /sell-create
// Admin creates a SELL request on behalf of a customer.
// Same validations as app-sell-gold. Order stays "pending" and a withdrawal
// request is raised for the payout approval flow.
// Send EITHER `amount` (cash) OR `grams` (weight).
// ─────────────────────────────────────────────────────────────────────────────
router.post("/sell-create", async (req, res) => {
  try {
    const {
      user_id,
      metal_type,
      amount = "",
      grams = "",
      notes = null,
      device_diagnostics_info = {},
    } = req.body || {};

    // ── Validate ──────────────────────────────────────────────────────────────
    const errors = [];
    if (!user_id) errors.push("user_id is required");
    if (!METAL_TYPES.includes(metal_type))
      errors.push("metal_type must be 'gold' or 'silver'");
    const inputIsCash = amount !== "" && Number(amount) > 0;
    const inputIsWeight = grams !== "" && Number(grams) > 0;
    if (!inputIsCash && !inputIsWeight)
      errors.push(
        metal_type === "silver"
          ? "Silver amount or grams should be entered"
          : "Gold amount or grams should be entered",
      );
    if (inputIsCash && inputIsWeight)
      errors.push("Send either amount or grams, not both");
    if (errors.length) return res.status(422).json({ errors });

    const cleanUserId = Number(user_id);
    const metalDb = metal_type.toUpperCase();
    const metalLabel = metal_type === "silver" ? "Silver" : "Gold";

    // ── User ──────────────────────────────────────────────────────────────────
    const user = await resolveUser(res, cleanUserId);
    if (!user) return;

    // ── Config + bank + KYC + live rates (parallel) ───────────────────────────
    const [bankDetails, kycDetails, redeemSettings, mcxRates, firstSaveOrder] =
      await Promise.all([
        prisma.amigoUserBank.findFirst({ where: { userId: cleanUserId } }),
        prisma.amigoUserKyc.findFirst({ where: { userId: cleanUserId } }),
        prisma.amigoRedeemSettings.findFirst({ where: { id: 1 } }),
        getMcxRates(),
        prisma.digigoldOrder.findFirst({
          where: {
            userId: cleanUserId,
            metalType: { in: ["gold", "GOLD"] },
            orderType: { in: ["save", "sip", "standard"] },
          },
          orderBy: { id: "asc" },
          select: { caratType: true },
        }),
      ]);

    if (!redeemSettings)
      return res.status(500).json({ message: "Redeem settings not configured." });

    // ── Rate (MCX SELL) ───────────────────────────────────────────────────────
    const savedCarat = firstSaveOrder?.caratType || "24K";
    const goldSellRate = mcxRates.gold[savedCarat] || mcxRates.gold["24K"];
    const silverSellRate = mcxRates.silver;
    const currentRate = metal_type === "silver" ? silverSellRate : goldSellRate;
    if (!currentRate)
      return res.status(500).json({ message: "Live rate not available." });

    // ── Bank details check ────────────────────────────────────────────────────
    const hasBank =
      bankDetails?.bankAcountHolderName?.trim() &&
      bankDetails?.bankIfscCode?.trim() &&
      bankDetails?.bankAccountNumber?.trim();
    if (!hasBank)
      return res.status(422).json({
        message: "Customer has no bank account details. Update bank details first.",
      });

    // ── Wallet balance + grams/amount ─────────────────────────────────────────
    const walletGrams = await getWalletGrams(prisma, cleanUserId, metal_type);

    let sellGrams = 0;
    let sellAmount = 0;

    if (inputIsCash) {
      sellGrams = parseFloat((Number(amount) / currentRate).toFixed(4));
      sellAmount = Math.round(Number(amount));
      if (sellGrams > walletGrams)
        return res.status(422).json({
          message: `Insufficient balance. ₹${amount} requires ${sellGrams}g but wallet has ${walletGrams.toFixed(4)}g`,
        });
    } else {
      sellGrams = parseFloat(Number(grams).toFixed(4));
      sellAmount = Math.round(sellGrams * currentRate);
      if (sellGrams > walletGrams)
        return res.status(422).json({
          message: `${metalLabel} should not be greater than wallet (${walletGrams.toFixed(4)}g)`,
        });
    }

    // ── KYC restriction (needs sellAmount) ────────────────────────────────────
    const hasAadhar =
      kycDetails?.aadharNumberFrontPhoto && kycDetails?.aadharNumberBackPhoto;
    const hasPan =
      kycDetails?.panNumberFrontPhoto && kycDetails?.panNumberBackPhoto;

    const kycSettings = await prisma.amigoKycSettings.findUnique({
      where: { type: metal_type === "silver" ? "SELL_SILVER" : "SELL_GOLD" },
    });

    if (
      kycSettings &&
      Number(kycSettings.kycMandatory) === 1 &&
      sellAmount > Number(kycSettings.minimumAmount)
    ) {
      const missing = [];
      if (kycSettings.aadhaarMandatory && !hasAadhar) missing.push("Aadhaar");
      if (kycSettings.panMandatory && !hasPan) missing.push("PAN");
      if (kycSettings.bankMandatory && !hasBank) missing.push("Bank");
      if (missing.length)
        return res.status(422).json({
          message: `Please complete ${missing.join(", ")} verification to sell above ₹${Number(kycSettings.minimumAmount)}`,
          missing_kyc: missing,
        });
    }

    // ── Withdrawal limit (amount based) ───────────────────────────────────────
    const limitMsg = await checkWithdrawalLimit(cleanUserId, sellAmount);
    if (limitMsg) return res.status(422).json({ message: limitMsg });

    // ── Min / max (validated on the input type used) ──────────────────────────
    const key = metal_type === "silver" ? "Silver" : "Gold";
    if (inputIsCash) {
      const minAmt = Number(redeemSettings[`minimumSell${key}Amount`] || 0);
      const maxAmt = Number(redeemSettings[`maximumSell${key}Amount`] || 0);
      if (minAmt > 0 && sellAmount < minAmt)
        return res.status(422).json({
          message: `${metalLabel} sell amount should not be less than ₹${minAmt}`,
        });
      if (maxAmt > 0 && sellAmount > maxAmt)
        return res.status(422).json({
          message: `${metalLabel} sell amount should not be greater than ₹${maxAmt}`,
        });
    } else {
      const minW = Number(redeemSettings[`minimumSell${key}Weight`] || 0);
      const maxW = Number(redeemSettings[`maximumSell${key}Weight`] || 0);
      if (minW > 0 && sellGrams < minW)
        return res.status(422).json({
          message: `${metalLabel} should not be less than (${minW}g)`,
        });
      if (maxW > 0 && sellGrams > maxW)
        return res.status(422).json({
          message: `${metalLabel} should not be greater than (${maxW}g)`,
        });
    }

    // ── Totals ────────────────────────────────────────────────────────────────
    const taxAmount = 0;
    const grandTotal = parseFloat((sellAmount + taxAmount).toFixed(2));

    // ── Order number (confirm your util supports "sell") ──────────────────────
    const orderNo = generateOrderNo("sell", user.customerSeries);

    // ── Order + wallet debit + withdrawal request + savings (one tx) ──────────
    const { order, newBalance } = await prisma.$transaction(async (tx) => {
      // Row-lock the user so two concurrent sells can't both pass the balance check
      await tx.amigoUsers.update({
        where: { id: cleanUserId },
        data:
          metalDb === "SILVER"
            ? { silverSavings: { increment: 0 } }
            : { goldSavings: { increment: 0 } },
      });

      // Re-check balance inside the lock
      const lockedGrams = await getWalletGrams(tx, cleanUserId, metal_type);
      if (sellGrams > lockedGrams)
        throw new SellRuleError(
          `Insufficient balance. Wallet has ${lockedGrams.toFixed(4)}g`,
        );

      const created = await tx.digigoldOrder.create({
        data: {
          userId: cleanUserId,
          orderNo,
          orderType: "sell",
          metalType: metal_type, // lowercase, same as standard/sip orders
          caratType: metal_type === "gold" ? savedCarat : null,
          goldRate: Number(currentRate),
          goldGrams: sellGrams,
          amount: sellAmount,
          gst: taxAmount,
          totalAmount: grandTotal,
          paymentType: "manual",
          paymentStatus: "pending",
          orderStatus: "pending",
        },
        include: { user: true },
      });

      const balanceAfter = parseFloat((lockedGrams - sellGrams).toFixed(4));

      await tx.digiWalletTransaction.create({
        data: {
          userId: cleanUserId,
          transactionId: `SELL-TXN-${Date.now()}-${cleanUserId}`,
          metalType: metalDb,
          txnType: "wallet_amount",
          creditType: "debit",
          goldGrams: -sellGrams,
          amount: -sellAmount,
          goldRate: currentRate,
          balanceAfter,
          interestBaseAfter: 0,
          orderType: "sell",
          refOrderId: created.id,
          item: `Sell ${metalDb}`,
          status: "pending",
          notes:
            notes ||
            `Admin sell request ${sellGrams}g of ${metalDb} at ₹${currentRate}/g — awaiting approval`,
        },
      });

      await tx.amigoWithdrawalRequests.create({
        data: {
          userId: cleanUserId,
          orderId: created.id,
          withdrawalStatus: 0,
          amount: String(sellAmount),
          created: new Date(),
        },
      });

      // Keep the cached savings column in sync
      await tx.amigoUsers.update({
        where: { id: cleanUserId },
        data:
          metalDb === "SILVER"
            ? { silverSavings: balanceAfter }
            : { goldSavings: balanceAfter },
      });

      await logTransaction(
        tx,
        created,
        "Sell request — created by admin, awaiting payout approval",
      );

      return { order: created, newBalance: balanceAfter };
    });

    // ── Activity ──────────────────────────────────────────────────────────────
    try {
      await createUserActivity({
        activityType:
          metal_type === "gold"
            ? inputIsCash ? "SELLGOLD_CASH_ORDER" : "SELLGOLD_WEIGHT_ORDER"
            : inputIsCash ? "SELLSILVER_CASH_ORDER" : "SELLSILVER_WEIGHT_ORDER",
        userId: cleanUserId,
        orderId: Number(order.id),
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("Admin sell activity failed:", activityErr.message);
    }

    // ── Invoice (must never fail the order) ───────────────────────────────────
    let invoicePdf = null;
    let invoiceUrl = null;
    try {
      invoiceUrl = `${process.env.BASE_URL}/api/digigold/order/${order.id}/invoice`;
      invoicePdf = await generateInvoicePdf({
        type: "DIGIGOLD_SELL",
        data: {
          customerName: user.fullName || "",
          customerId: user.customerId || user.id || "",
          phoneNumber: user.phoneNumber || "",
          email: user.email || "",
          address: user.address || "",
          invoiceNumber: order.orderNo,
          invoiceDate: order.createdAt || new Date(),
          orderNo: order.orderNo,
          requestDate: order.createdAt || new Date(),
          metalType: order.metalType,
          caratType: order.caratType || "",
          goldRate: order.goldRate,
          goldGrams: order.goldGrams,
          amount: order.amount,
          gst: order.gst,
          totalAmount: order.totalAmount,
          paymentStatus: order.paymentStatus,
          orderStatus: order.orderStatus,
          paymentType: order.paymentType,
          txnId: order.txnId || "",
          withdrawalStatus: "Pending",
        },
      });
    } catch (invoiceErr) {
      console.error("Admin sell invoice failed:", invoiceErr.message);
      invoicePdf = null;
      invoiceUrl = null;
    }

    // ── Notifications ─────────────────────────────────────────────────────────
    try {
      const notificationValues = {
        NAME: user.fullName || "",
        CUSTOMER_ID: user.customerId || user.id || "",
        MOBILE_NUMBER: user.phoneNumber || "",
        ORDER_NO: order.orderNo,
        METAL: metal_type,
        WEIGHT: String(sellGrams),
        AMOUNT: String(sellAmount),
        STATUS: order.orderStatus || "pending",
        INVOICE_URL: invoiceUrl || "",
      };

      await sendNotification({
        message_type: "template",
        purpose: "DIGIGOLD_SELL_ORDER_CREATED",
        userId: cleanUserId,
        email: user.email || undefined,
        mobileNumber: user.phoneNumber || undefined,
        values: notificationValues,
        applicationType: "digigold_admin_panel",
        source: device_diagnostics_info,
        attachments: invoicePdf
          ? [
              {
                filename: `Invoice-${order.orderNo}.pdf`,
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
        purpose: "DIGIGOLD_SELL_ORDER_CREATED",
        userId: cleanUserId,
        values: notificationValues,
        data: {
          orderId: String(order.id),
          orderNo: String(order.orderNo),
          type: "DIGIGOLD_SELL_ORDER_CREATED",
          invoiceUrl: invoiceUrl || "",
        },
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("Admin sell notification failed:", notifyErr.message);
    }

    return res.status(201).json({
      data: {
        order: shapeOrder(order),
        sellGrams,
        sellAmount,
        liveRate: currentRate,
        walletBalanceAfter: newBalance,
      },
    });
  } catch (err) {
    if (err?.isSellRule) {
      return res.status(422).json({ message: err.message, ...err.extra });
    }
    console.error("SELL CREATE ERROR:", err);
    return res
      .status(500)
      .json({ message: "Server error", error: err.message });
  }
});


router.post("/sell-condition", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id);
    if (!Number.isInteger(userId) || userId <= 0)
      return res.status(400).json({ message: "Valid user_id is required" });

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.status !== "1")
      return res.status(403).json({ message: "User account is not active" });

    const [goldGrams, silverGrams, bank, redeem, mcxRates, firstOrder] =
      await Promise.all([
        getWalletGrams(prisma, userId, "gold"),
        getWalletGrams(prisma, userId, "silver"),
        prisma.amigoUserBank.findFirst({ where: { userId } }),
        prisma.amigoRedeemSettings.findFirst({ where: { id: 1 } }),
        getMcxRates(),
        prisma.digigoldOrder.findFirst({
          where: {
            userId,
            metalType: { in: ["gold", "GOLD"] },
            orderType: { in: ["save", "sip", "standard"] },
          },
          orderBy: { id: "asc" },
          select: { caratType: true },
        }),
      ]);

    const carat = firstOrder?.caratType || "24K";
    const goldRate = Number(mcxRates.gold[carat] || mcxRates.gold["24K"] || 0);
    const silverRate = Number(mcxRates.silver || 0);

    const hasBank = !!(
      bank?.bankAcountHolderName?.trim() &&
      bank?.bankIfscCode?.trim() &&
      bank?.bankAccountNumber?.trim()
    );

    const rules = (k) => ({
      minAmount: Number(redeem?.[`minimumSell${k}Amount`] || 0),
      maxAmount: Number(redeem?.[`maximumSell${k}Amount`] || 0),
      minWeight: Number(redeem?.[`minimumSell${k}Weight`] || 0),
      maxWeight: Number(redeem?.[`maximumSell${k}Weight`] || 0),
    });

    return res.json({
      data: {
        user: {
          id: user.id,
          customerId: user.customerId,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber,
        },
        gold: {
          grams: goldGrams,
          sellRate: goldRate,
          value: goldGrams * goldRate,
          carat,
          rules: rules("Gold"),
        },
        silver: {
          grams: silverGrams,
          sellRate: silverRate,
          value: silverGrams * silverRate,
          rules: rules("Silver"),
        },
        bank: {
          hasBank,
          bankName: bank?.bankName || null,
          accountHolder: bank?.bankAcountHolderName || null,
          accountNumber: bank?.bankAccountNumber
            ? `••••${String(bank.bankAccountNumber).slice(-4)}`
            : null,
          ifsc: bank?.bankIfscCode || null,
        },
      },
    });
  } catch (err) {
    console.error("SELL CONDITION ERROR:", err);
    return res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/sell-rates", async (req, res) => {
  try {
    const mcxRates = await getMcxRates();
    return res.json({
      data: {
        gold: mcxRates.gold || {}, 
        silver: Number(mcxRates.silver || 0),
      },
    });
  } catch (err) {
    console.error("SELL RATES ERROR:", err);
    return res.status(500).json({ message: "Could not fetch sell rates" });
  }
});

module.exports = router;
