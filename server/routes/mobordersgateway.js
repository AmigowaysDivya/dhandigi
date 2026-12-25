const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { getMcxRates } = require("../utils/mcxRates");
const crypto = require("crypto");
const axios = require("axios");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification, normalizeMobile } = require("../utils/otpService2");
const { notifyAdminOrderEvent } = require("../utils/adminWebPush");
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");
const { applyPendingWalletDeduction } = require("../utils/applyPendingWalletDeduction");
const { getWalletTotals, addBonusCash, GRAMS_FILTER, BONUS_TYPES } = require("../utils/walletBalance");
const { buildInvoiceUrl, invoiceDownloadHandler,adminInvoiceDownloadHandler } = require("../utils/invoiceDownload");
const { recordContestEntry } = require("./contestRoutes"); 
const { unlockLockedRewards, notifyRewardCredits } = require("../utils/rewardWallet");
const { generateTxnId } = require("../utils/prefixTxnId");

const {
  StandardCheckoutClient,
  Env,
  CreateSdkOrderRequest,
} = require("@phonepe-pg/pg-sdk-node");
const path = require("path");
const fs = require("fs");
const { upload } = require("../middleware/upload");
const { getTestAccountPaymentPermissions, isTestGatewayAllowed } = require("../utils/testAccountPaymentPermissions");
const { getTestAccount } = require("../utils/testAccount");
const { applySavePostPaymentAdjustment } = require("../utils/postPaymentAdjustment");
const { text } = require("pdfkit");

const BASE = "https://www.dhandigi.dhandigigold.com";
const CC_BASE = "https://www.dhandigi.dhandigigold.com";


const formatDate = (date) => {
  if (!date) return "01-01-70";

  const dateStr = String(date).substring(0, 10);
  const [yyyy, mm, dd] = dateStr.split("-");
  if (yyyy && mm && dd) return `${dd}-${mm}-${yyyy.substring(2)}`;

  const d = new Date(date);
  const d2 = String(d.getDate()).padStart(2, "0");
  const m2 = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).substring(2);
  return `${d2}-${m2}-${yy}`;
};

const addMonths = (date, n) => {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay)); // Jan 31 + 1 month -> Feb 28, not Mar 3
  return d;
};

const computeNextDue = (frequency, from = new Date()) => {
  const d = new Date(from);
  switch (
  String(frequency || "")
    .toLowerCase()
    .trim()
  ) {
    case "day":
    case "daily":
      d.setDate(d.getDate() + 1);
      return d;
    case "week":
    case "weekly":
      d.setDate(d.getDate() + 7);
      return d;
    case "year":
    case "yearly":
      return addMonths(d, 12);
    case "month":
    case "monthly":
    default:
      return addMonths(d, 1);
  }
};

const SIP_PER_YEAR = { daily: 365, weekly: 52, monthly: 12, yearly: 1 };

const computeTotalInstallments = (frequency, value, unit) => {
  const v = Number(value);
  if (!v) return null;
  const u = String(unit || "").toLowerCase();
  const years =
    u.startsWith("year") ? v :
    u.startsWith("month") ? v / 12 :
    u.startsWith("week") ? v / 52 :
    v / 365;
  const f = String(frequency || "").toLowerCase();
  const key =
    f.startsWith("d") ? "daily" :
    f.startsWith("w") ? "weekly" :
    f.startsWith("y") ? "yearly" : "monthly";
  return Math.max(1, Math.round(SIP_PER_YEAR[key] * years));
};

const addPeriod = (date, value, unit) => {
  const n = Number(value);
  if (!n) return null;
  const d = new Date(date);
  const u = String(unit || "").toLowerCase();
  if (u.startsWith("day")) { d.setDate(d.getDate() + n); return d; }
  if (u.startsWith("week")) { d.setDate(d.getDate() + n * 7); return d; }
  if (u.startsWith("month")) return addMonths(d, n);
  if (u.startsWith("year")) return addMonths(d, n * 12);
  return null;
};

const SUPPORTED_LANGS = ["en", "ta", "hi", "ml", "kn", "te", "ar"];
const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const filePath = path.join(__dirname, "../lang/translation", `${lang}.json`);
  try {
    langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json`);
    langTranslations[lang] = {};
  }
}


function t(key, lang = "en") {
  return langTranslations[lang]?.[key] || langTranslations["en"]?.[key] || key;
}

const ORDER_PURPOSES = {
  "standard:gold": "new_digigold_quick_savings_order",
  "standard:silver": "digisilver_quick_savings_order",
  "save:gold": "new_digigold_quick_savings_order",
  "save:silver": "digisilver_quick_savings_order",
  "sip:gold": "digigold_sip_order",
  "sip:silver": "digisilver_sip_order",
};

async function sendOrderPaidNotification({
  paidOrder,
  customer,
  subscription = null,
  invoicePdf = null,
  paymentMode = "",
  totalGrams,
  source = {},
}) {
  console.log("Entered Send Notification digigold order");
  const key = `${paidOrder.orderType}:${String(paidOrder.metalType).toLowerCase()}`;
  const purpose = ORDER_PURPOSES[key];
  if (!purpose) {
    console.warn(`No notification purpose for order type "${key}"`);
    return;
  }

  const isSip = paidOrder.orderType === "sip";
  const grams = Number(paidOrder.goldGrams || 0).toFixed(4);
  const rate = Number(paidOrder.goldRate || 0).toFixed(2);

  const values = {
    CUSTOMER_NAME: customer?.fullName || "Customer",
    ORDER_ID: paidOrder.orderNo || "",
    AMOUNT: String(paidOrder.totalAmount ?? ""),
    METAL: paidOrder.metalType || "",
    PAYMENT_MODE: paymentMode || paidOrder.paymentType || "",
    GRAMS: grams,
    TOTAL_GRAMS: Number(totalGrams ?? paidOrder.goldGrams).toFixed(4),
    GOLD_RATE: rate,
    SILVER_RATE: rate,
    ...(isSip && {
      SIP_ID: String(subscription?.id ?? paidOrder.sipSubscriptionDbId ?? ""),
      NEXT_SIP_DATE: subscription?.nextDueDate
        ? formatDate(subscription.nextDueDate)
        : "-",
    }),
  };

  if (paidOrder.orderType === "sip" && subscription?.nextDueDate) {
    values.NEXT_DUE_DATE = formatDate(subscription.nextDueDate);
  }

  const referralKey = customer?.referralKey;

  const customerNotification = await sendNotification({
    message_type: "template",
    purpose,
    email: customer?.email || undefined,
    mobileNumber: normalizeMobile(customer?.phoneNumber),
    values: {
      ...values,
      BUTTON_SUFFIX: `https://dhandigi.dhandigigold.com/api/app-invite-friends/${referralKey}`,
    },
    userId: Number(paidOrder.userId),
    applicationType: "customer_application",
    source,
    attachments: invoicePdf
      ? [
        {
          filename: `Invoice-${paidOrder.orderNo}.pdf`,
          content: invoicePdf,
          contentType: "application/pdf",
        },
      ]
      : [],
    invoicePdf: invoicePdf || null,
  });

  console.log("Customer Notification: ", customerNotification);

  let pushNotificationResult = null;

  // Push for every paid save / SIP order, gold and silver
  try {
    const isSilverOrder = String(paidOrder.metalType).toLowerCase() === "silver";
    const walletTotals = await getWalletTotals(prisma, paidOrder.userId).catch(() => null);
    const walletGrams = walletTotals
      ? isSilverOrder
        ? walletTotals.silver.grams
        : walletTotals.gold.grams
      : Number(totalGrams ?? paidOrder.goldGrams);

    const pushPurpose = isSip
      ? "digigold_sip_installment_paid"
      : isSilverOrder
        ? "digisilver_quick_savings_order"
        : "new_digigold_quick_savings_order";

    pushNotificationResult = await sendNotification({
      message_type: "push",
      purpose: pushPurpose,
      userId: Number(paidOrder.userId),
      values: {
        ...values,
        NAME: customer?.fullName || "Customer",
        ORDER_NO: paidOrder.orderNo || "",
        TOTAL_GRAMS: Number(walletGrams || 0).toFixed(4),
        ...(isSip && {
          INSTALLMENT_NO: String(paidOrder.sipInstallmentNo ?? ""),
          NEXT_DUE_DATE: subscription?.nextDueDate ? formatDate(subscription.nextDueDate) : "Completed",
        }),
      },
      data: {
        orderId: String(paidOrder.id),
        orderNo: String(paidOrder.orderNo || ""),
        metal: isSilverOrder ? "silver" : "gold",
        type: isSip ? "DIGIGOLD_SIP_PAYMENT_SUCCESS" : "DIGIGOLD_ORDER_PAYMENT_SUCCESS",
      },
      applicationType: "customer_application",
      source,
    });
  } catch (pushErr) {
    console.error("[order-paid] push failed:", pushErr.message);
  }

  console.log("Push Notification: ", pushNotificationResult);

  const adminNotification = await sendNotification({
    userId: Number(paidOrder.userId),
    message_type: "template",
    purpose: "admin_save_gold_notify",
    values: {
      ADMIN_USERNAME: "Admin",
      GOLD_OR_SILVER: paidOrder.metalType || "",
      ORDER_ID: paidOrder.orderNo || "",
      CUSTOMER_NAME: customer?.fullName || "Customer",
      WEIGHT_GM: paidOrder.goldGrams,
      AMOUNT_DETAILS: String(paidOrder.totalAmount ?? ""),
    },
    applicationType: "digigold_admin_panel",
    source,
    sendAdminNotification: true,
    adminOnly: true,
  });

  console.log("Admin Notification: ", adminNotification);

  return {
    customerNotification,
    adminNotification,
  };
}

/* ── Reconcile notification ───────────────────────────────────────────────
   Used when an order is marked paid by a reconcile path (auto job, gateway
   hook re-check, admin bulk reconcile) instead of the customer's own app
   callback. Sends the same invoice + activity + customer/admin notification
   the normal flow sends. Never throws, so it can't break a reconcile run. */
async function notifyReconciledOrderPaid(order, { paymentMode = "", txnId = "", source = {} } = {}) {
  try {
    const customer = await prisma.amigoUsers.findUnique({ where: { id: order.userId } });
    const paidOrder = {
      ...order,
      paymentStatus: "success",
      orderStatus: "paid",
      txnId: txnId || order.txnId || "",
    };
    const isSip = paidOrder.orderType === "sip";
    const metal = String(paidOrder.metalType || "gold").toLowerCase();

    let subscription = null;
    if (isSip && paidOrder.sipSubscriptionDbId) {
      subscription = await prisma.digigoldSipSubscription.findUnique({
        where: { id: paidOrder.sipSubscriptionDbId },
      });
    }

    let totalGrams = Number(paidOrder.goldGrams) || 0;
    try {
      const totals = await getWalletTotals(prisma, paidOrder.userId);
      totalGrams = metal === "silver" ? totals.silver.grams : totals.gold.grams;
    } catch (e) {
      console.error("[reconcile-notify] getWalletTotals failed:", e.message);
    }

    const type =
      isSip && metal === "gold" ? "digigold_sip_order"
      : isSip && metal === "silver" ? "digisilver_sip_order"
      : metal === "gold" ? "digigold_standard_order"
      : "digisilver_standard_order";

    let invoicePdf = null;
    try {
      invoicePdf = await generateInvoicePdf({
        type,
        data: {
          customerName: customer?.fullName || "",
          customerId: customer?.customerId || customer?.id || "",
          phoneNumber: customer?.phoneNumber || "",
          email: customer?.email || "",
          address: customer?.address || "",
          orderNo: paidOrder.orderNo || "",
          orderDate: paidOrder.createdAt,
          paymentStatus: paidOrder.paymentStatus,
          txnId: paidOrder.txnId || "",
          planName: paidOrder.planName || subscription?.planName || "",
          metalType: paidOrder.metalType || "",
          caratType: paidOrder.caratType || "",
          goldRate: paidOrder.goldRate,
          goldGrams: paidOrder.goldGrams,
          amount: paidOrder.amount,
          gst: paidOrder.gst,
          totalAmount: paidOrder.totalAmount,
          paymentType: paymentMode || paidOrder.paymentType || "",
          ...(isSip && subscription && {
            subscriptionId: subscription.id,
            frequency: subscription.frequency || "",
            installmentNo: paidOrder.sipInstallmentNo || 1,
            totalInstallments: paidOrder.sipTotalInstallments || subscription.totalInstallments || 0,
            startDate: subscription.startDate,
            nextDueDate: subscription.nextDueDate,
          }),
        },
      });
    } catch (e) {
      console.error("[reconcile-notify] invoice failed:", e.message);
    }

    try {
      await createUserActivity({
        activityType: isSip ? "digigold_sip_installment_paid" : "digigold_order_payment_success",
        userId: Number(paidOrder.userId),
        orderId: Number(paidOrder.id),
        source: { reconciled: true, ...source },
      });
    } catch (e) {
      console.error("[reconcile-notify] activity failed:", e.message);
    }

    await sendOrderPaidNotification({
      paidOrder,
      customer,
      subscription,
      invoicePdf,
      paymentMode,
      totalGrams,
      source: { reconciled: true, ...source },
    });
  } catch (e) {
    console.error("[reconcile-notify]", order?.orderNo, e.message);
  }
}

async function generateBuyOrderInvoicePdf({ order, userId }) {
  // Fetch customer details
  const customer = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
  });

  if (!customer) {
    throw new Error(`Customer not found for user ID: ${userId}`);
  }

  const metalType = String(order.metalType || "gold").toLowerCase();
  const isGold = metalType === "gold";

  const invoiceType = isGold
    ? "digigold_buy"
    : "digisilver_buy";

  // Extract transaction ID from stored transaction details if needed
  let transactionId = order.txnId || "";

  if (!transactionId && order.transactionDetails) {
    try {
      const details =
        typeof order.transactionDetails === "string"
          ? JSON.parse(order.transactionDetails)
          : order.transactionDetails;

      transactionId = details?.items?.[0]?.id || "";
    } catch (error) {
      console.warn("Could not parse transaction details:", error.message);
    }
  }

  const invoiceData = {
    // Customer details
    customerName: customer.fullName || "",
    customerId: customer.customerId || customer.id || "",
    phoneNumber: customer.phoneNumber || "",
    email: customer.email || "",
    address: customer.address || "",

    // Order details
    orderNo: order.orderNumber || order.orderNo || String(order.id),
    orderDate: order.createdAt || new Date(),
    paymentStatus: 1,
    txnId: transactionId,

    // Product details
    planName: order.planName || "",
    metalType: isGold ? "Gold" : "Silver",
    caratType: order.caratType || "",

    // Pricing and quantity
    goldRate: isGold
      ? order.goldRate ?? order.rate ?? 0
      : order.silverRate ?? order.goldRate ?? order.rate ?? 0,

    goldGrams: order.goldGrams ?? order.grams ?? 0,
    amount: order.amount ?? 0,
    gst: order.gst ?? 0,
    totalAmount: order.totalAmount ?? order.amount ?? 0,

    // Payment method
    paymentType: order.paymentType || "Online",
  };

  const invoicePdf = await generateInvoicePdf({
    type: invoiceType,
    data: invoiceData,
  });

  if (!Buffer.isBuffer(invoicePdf) || invoicePdf.length === 0) {
    throw new Error("Invoice PDF generation returned an invalid buffer.");
  }

  console.log("Buy order invoice generated:", {
    orderNo: invoiceData.orderNo,
    invoiceType,
    pdfSize: invoicePdf.length,
  });

  return {
    invoicePdf,
    invoiceData,
    customer,
  };
}

async function sendBuyOrderSuccessNotification({ order, userId, customer, invoicePdf = null }) {
  const metal = String(
    order.metalType || order.metal_type || order.buyMetalType || "gold",
  ).toLowerCase();

  const isGold = metal === "gold";
  const purpose = isGold ? "app_buy_gold" : "app_buy_silver";
  const notificationUserId = Number(userId ?? order.userId);
  let recipient = customer;

  if (!recipient) {
    recipient = await prisma.amigoUsers.findUnique({
      where: { id: notificationUserId },
      select: { id: true, fullName: true, email: true, phoneNumber: true },
    });
  }

  if (!recipient) {
    console.warn("[buy-order-notification] Customer not found:", notificationUserId);
    return;
  }

  const grams = Number(
    order.goldGrams ?? order.grams ?? order.gold ?? order.quantity ?? 0,
  );

  const amount = Number(
    order.totalAmount ?? order.amount ?? order.sumtotal ?? order.total ?? 0,
  );

  const rate = Number(
    isGold
      ? order.goldRate ?? order.rate ?? order.currentGoldRate ?? 0
      : order.silverRate ??
        order.rate ??
        order.currentSilverRate ??
        order.currentGoldRate ??
        0,
  );

  const walletTotals = await getWalletTotals(prisma, notificationUserId);
  const totalGrams = isGold
    ? walletTotals.gold.grams
    : walletTotals.silver.grams;

  const orderDate = new Date(order.createdAt || order.created || Date.now());
  const dateTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(Number.isNaN(orderDate.getTime()) ? new Date() : orderDate);

  const values = {
    CUSTOMER_NAME: recipient.fullName || "Customer",
    ORDER_ID: String(order.orderNumber || order.orderNo || order.id),
    GRAMS: grams.toFixed(4),
    AMOUNT: amount.toFixed(2),
    GOLD_RATE: rate.toFixed(2),
    SILVER_RATE: rate.toFixed(2),
    DATE_TIME: dateTime,
    TOTAL_GRAMS: totalGrams.toFixed(4),
  };

  // WhatsApp and email notification
  try {
    const result = await sendNotification({
      message_type: "template",
      purpose,
      userId: recipient.id,
      mobileNumber: recipient.phoneNumber,
      email: recipient.email,
      values,
      channels: ["whatsapp", "email"],
      applicationType: "customer_application",
      source: "app_buy_order_success",
      attachments: invoicePdf
        ? [
          {
            filename: `Invoice-${values.ORDER_ID}.pdf`,
            content: invoicePdf,
            contentType: "application/pdf",
          },
        ]
        : [],
      invoicePdf: invoicePdf || null,
    });
    if (result?.deliveryErrors?.length || !result?.success) {
      console.error(
        "[buy-order-notification] WhatsApp/email failed:",
        result?.deliveryErrors || result?.message || "Notification was not sent",
      );
    }
  } catch (err) {
    console.error("[buy-order-notification] WhatsApp/email failed:", err.message);
  }

  // Push notification
  try {
    const result = await sendNotification({
      message_type: "push",
      purpose,
      userId: recipient.id,
      values,
      data: {
        order_id: values.ORDER_ID,
        metal_type: isGold ? "gold" : "silver",
        grams: values.GRAMS,
        amount: values.AMOUNT,
        total_grams: values.TOTAL_GRAMS,
        type: isGold ? "DIGIGOLD_BUY_SUCCESS" : "DIGISILVER_BUY_SUCCESS",
      },
      applicationType: "customer_application",
      source: "app_buy_order_success",
    });
    if (!result?.success) {
      console.error(
        "[buy-order-notification] Push failed:",
        result?.message || "Notification was not sent",
      );
    }
  } catch (err) {
    console.error("[buy-order-notification] Push failed:", err.message);
  }

  // Admin web push (fire-and-forget)
  notifyAdminOrderEvent("BUY", {
    customerName: recipient.fullName,
    metal: isGold ? "gold" : "silver",
    amount,
    grams,
    orderNo: values.ORDER_ID,
  });
}

async function recordDigiOrderEvent({
  order,
  activityType,
  purpose,
  status,
  source = {},
  notifyCustomer = true, // false when the caller sends the full paid notification itself
}) {
  try {
    await createUserActivity({
      activityType,
      userId: Number(order.userId),
      orderId: Number(order.id),
      source,
    });
  } catch (err) {
    console.error("DigiGold activity failed:", err.message);
  }

  try {
    const user = await prisma.amigoUsers.findUnique({
      where: { id: Number(order.userId) },
      select: { fullName: true, email: true, phoneNumber: true },
    });

    // ── Admin web push: Save / SIP paid (fire-and-forget, deduped) ──
    if (status === "success") {
      const t = String(order.orderType || "").toLowerCase();
      if (["save", "standard", "sip"].includes(t)) {
        const instNo = Number(order.sipInstallmentNo || 1);
        console.log("[admin-notify] firing:", t, "orderNo:", order.orderNo); // ← ADD THIS
        notifyAdminOrderEvent(
          t === "sip" ? (instNo <= 1 ? "SIP_JOIN" : "SIP_INSTALLMENT") : "SAVE",
          {
            customerName: user?.fullName,
            metal: order.metalType,
            amount: order.totalAmount ?? order.amount,
            grams: order.goldGrams,
            orderNo: order.orderNo,
            installmentNo: instNo,
            totalInstallments: order.sipTotalInstallments,
          },
        );
      }
    }

    const values = {
      NAME: user?.fullName || "",
      ORDER_NO: order.orderNo || "",
      AMOUNT: String(order.totalAmount ?? order.amount ?? ""),
      METAL: order.metalType || "",
      WEIGHT: String(order.goldGrams ?? ""),
      STATUS: status,
    };

    if (!notifyCustomer) return;

    await sendNotification({
      message_type: "template",
      purpose,
      userId: Number(order.userId),
      email: user?.email || undefined,
      mobileNumber: user?.phoneNumber || undefined,
      values,
      applicationType: "customer_application",
      source,
    });

    await sendNotification({
      message_type: "push",
      purpose,
      userId: Number(order.userId),
      values,
      data: {
        orderId: String(order.id),
        orderNo: String(order.orderNo),
        type: purpose,
      },
      applicationType: "customer_application",
      source,
    });
  } catch (err) {
    console.error("DigiGold notification failed:", err.message);
  }
}

async function getCCavenueKeys() {
  const gateway = await prisma.amigoPaygateway.findFirst({
    where: {
      gatewayName: { contains: "avenue", mode: "insensitive" }, // ← matches "CC Avenue"
    },
  });
  if (!gateway) throw new Error("CCAvenue gateway not configured");

  const keys = {};
  gateway.keyName.forEach((name, i) => {
    keys[name.trim()] = String(gateway.keyValue[i] ?? "");
  });

  const accessCode = (keys["Access_Code"] || "").trim();
  const workingKey = (keys["Working_Key"] || "").trim();
  const merchantId = (keys["Merchant_ID"] || "").trim();

  console.log("[CCAvenue keys]", {
    merchantId,
    accessCode,
    workingKeyLen: workingKey.length,
    workingKeyPreview: workingKey.slice(0, 4) + "****",
    env: process.env.NODE_ENV,
  });
  if (!accessCode || !workingKey || !merchantId) {
    throw new Error(
      "CCAvenue keys missing (need Access_Code, Working_Key, Merchant_ID)",
    );
  }
  return { accessCode, workingKey, merchantId };
}

// ── Helper: check if payment is allowed right now ─────────────
async function checkPaymentWindow(prisma) {
  const settings = await prisma.amigoAdminSetting.findFirst({
    select: {
      mode: true,
      maintenanceFromTime: true,
      maintenanceToTime: true,
      alertContent: true,
    },
  });

  if (!settings || settings.mode === "LIVE") {
    return { allowed: true };
  }

  if (settings.mode === "CUSTOM") {
    const now = new Date();

    const from = settings.maintenanceFromTime;
    const to = settings.maintenanceToTime;

    if (!from || !to) {
      return {
        allowed: false,
        message:
          settings.alertContent || "Payments are not available right now.",
      };
    }

    // Parse whether from/to are Date objects or "HH:MM" / "HH:MM:SS" strings
    const toMinutes = (val) => {
      if (val instanceof Date) return val.getHours() * 60 + val.getMinutes();
      if (typeof val === "string") {
        const [h, m] = val.split(":").map(Number);
        return h * 60 + (m || 0);
      }
      return 0;
    };

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const fromMinutes = toMinutes(from);
    const endMinutes = toMinutes(to);

    const withinWindow =
      fromMinutes <= endMinutes
        ? nowMinutes >= fromMinutes && nowMinutes <= endMinutes
        : nowMinutes >= fromMinutes || nowMinutes <= endMinutes;

    if (!withinWindow) {
      return {
        allowed: false,
        message:
          settings.alertContent ||
          "Payments are only allowed between the configured hours.",
      };
    }
  }
  return { allowed: true };
}

function ccEncrypt(plainText, workingKey) {
  const key = crypto.createHash("md5").update(workingKey).digest(); // Buffer, 16 bytes
  const iv = Buffer.from([
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
    0x0c, 0x0d, 0x0e, 0x0f,
  ]);
  const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
  let encoded = cipher.update(plainText, "utf8", "hex");
  encoded += cipher.final("hex");
  return encoded;
}

function ccDecrypt(encText, workingKey) {
  const key = crypto.createHash("md5").update(workingKey).digest(); // Buffer, 16 bytes
  const iv = Buffer.from([
    0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
    0x0c, 0x0d, 0x0e, 0x0f,
  ]);
  const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
  let decoded = decipher.update(encText, "hex", "utf8");
  decoded += decipher.final("utf8");
  return decoded;
}

async function fetchCcavenueStatus(orderNo) {
  const { accessCode, workingKey } = await getCCavenueKeys();
  const enc = ccEncrypt(JSON.stringify({ order_no: orderNo }), workingKey);
  const body = new URLSearchParams({
    enc_request: enc,
    access_code: accessCode,
    command: "orderStatusTracker",
    request_type: "JSON",
    response_type: "JSON",
    version: "1.1",
  });
  const url =
    process.env.NODE_ENV === "production"
      ? "https://api.ccavenue.com/apis/servlet/DoWebTrans"
      : "https://apitest.ccavenue.com/apis/servlet/DoWebTrans";

  const { data } = await axios.post(url, body.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000,
  });
  const parsed = Object.fromEntries(new URLSearchParams(String(data).trim()));
  if (parsed.status !== "0" || !parsed.enc_response) {
    throw new Error(parsed.enc_response || "CCAvenue status API error");
  }
  const dec = JSON.parse(ccDecrypt(parsed.enc_response, workingKey));
  return dec.Order_Status_Result || dec; // fields: order_status, order_amt, reference_no, order_bank_ref_no
}

function toQS(obj) {
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${encodeURIComponent(v ?? "")}`)
    .join("&");
}

function fromQS(str) {
  return Object.fromEntries(
    str.split("&").map((pair) => {
      const [k, ...v] = pair.split("=");
      return [k, decodeURIComponent(v.join("="))];
    }),
  );
}

const _ccavenueFormCache = new Map();

function getPaymentMethod(gatewayName) {
  const gn = (gatewayName || "").toLowerCase().trim();
  if (
    gn.includes("bank") ||
    gn.includes("transfer") ||
    gn.includes("manual") ||
    gn === "cash"
  )
    return 1;
  if (
    gn.includes("ccavenue") ||
    gn.includes("cc avenue") ||
    gn.includes("avenue")
  )
    return 2; // ← add "avenue"
  if (gn.includes("phonepe")) return 3;
  if (gn.includes("razorpay")) return 4;
  if (gn.includes("payu")) return 5;
  if (gn.includes("hdfc")) return 6;
  return 1;
}

function upiAppFromVpa(vpa = "") {
  const h = String(vpa).split("@")[1]?.toLowerCase() || "";
  if (/^ok(sbi|hdfcbank|icici|axis)$/.test(h)) return "Google Pay";
  if (["ybl", "ibl", "axl"].includes(h)) return "PhonePe";
  if (/^(paytm|pt(hdfc|sbi|yes|axis))$/.test(h)) return "Paytm";
  if (["apl", "yapl"].includes(h)) return "Amazon Pay";
  return null;
}

function extractPaymentInfo(gatewayResponse) {
  try {
    const data = typeof gatewayResponse === "string" ? JSON.parse(gatewayResponse) : gatewayResponse;
    const body = data?.payload || data || {};
    const pay = body.paymentDetails?.find((p) => p.state === "COMPLETED") || body.paymentDetails?.[0];
    return { vpa: pay?.rail?.vpa || null, mode: pay?.paymentMode || null };
  } catch {
    return { vpa: null, mode: null };
  }
}

async function getPhonePeClient() {
  const ppGateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
  });
  if (!ppGateway) throw new Error("PhonePe gateway not configured in DB");

  const normalize = (s) => s.toLowerCase().replace(/[\s_-]+/g, "");
  const getKey = (name) => {
    const idx = ppGateway.keyName.findIndex(
      (k) => normalize(k) === normalize(name),
    );
    return idx !== -1 ? ppGateway.keyValue[idx] : null;
  };

  const merchantId = getKey("Merchant Id");
  const clientId = getKey("Client ID");
  const clientSecret = getKey("Client Secret");
  const clientVersion = Number(getKey("Client Version") || 1);
  const webhookSecret = getKey("Webhook Secret");
  const isProduction = ppGateway.paymode === "Live";

  if (!clientId) throw new Error("PhonePe Client ID missing in DB");
  if (!clientSecret) throw new Error("PhonePe Client Secret missing in DB");

  const env = isProduction ? Env.PRODUCTION : Env.SANDBOX;
  const client = StandardCheckoutClient.getInstance(
    clientId,
    clientSecret,
    clientVersion,
    env,
  );

  return { client, merchantId, webhookSecret, isProduction };
}

async function initiatePayment({
  gateway,
  order,
  userId,
  callbackPath,
  orderId,
  amount,
  extraParams = {},
}) {
  console.log("[initiatePayment] gateway received:", gateway); // ← add this
  const gatewayLower = (gateway || "").toLowerCase();
  const paymentMethod = getPaymentMethod(gateway);

  console.log("[initiatePayment] paymentMethod resolved:", paymentMethod); // ← add this

  // ── PhonePe ───────────────────────────────────────────
  if (paymentMethod === 3) {
    const { client, merchantId, isProduction } = await getPhonePeClient();
    const amountInPaise = Math.round(Number(amount) * 100);
    const redirectUrl = `${BASE}/api/app-phonepe-redirect`;

    const request = CreateSdkOrderRequest.StandardCheckoutBuilder()
      .merchantOrderId(orderId)
      .amount(amountInPaise)
      .redirectUrl(redirectUrl)
      .disablePaymentRetry(false)
      .build();

    const response = await client.createSdkOrder(request);

    if (!response.token) {
      throw new Error(
        "PhonePe createSdkOrder returned no token: " + JSON.stringify(response),
      );
    }

    return {
      gateway: "PhonePe",
      payment_method: 3,
      phonepe_payload_data: {
        orderId: response.orderId,
        merchantId,
        token: response.token,
        paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
        expireAt: response.expireAt,
        payment_url: `${BASE}/api/app-phonepe-redirect?order_id=${orderId}`,
      },
      payload_data: {},
      sdkpayload: {},
    };
  } else if (paymentMethod === 2) {
    const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

    // ── One payload, exactly as in the doc ──
    const amountStr = Number(amount).toFixed(2); // "4.00"
    const ccPlain = JSON.stringify({
      amount: "__AMOUNT__",
      callbackUrl: callbackPath
        ? `${CC_BASE}/api${callbackPath}`
        : `${CC_BASE}/api/ccavenue-buy-response`,
      orderId: String(orderId),
      regId: Number(merchantId),
      currency: "INR",
      tId: "",
      subAccountId: "",
      merchantParam1: String(userId),
      merchantParam2: String(orderId),
      merchantParam3: "",
      merchantParam4: "",
      merchantParam5: "",
      billingName: extraParams.billing_name || "",
      billingAddress: extraParams.billing_address || "",
      billingCity: extraParams.billing_city || "",
      billingState: extraParams.billing_state || "",
      billingZip: extraParams.billing_zip || "",
      billingCountry: extraParams.billing_country || "India",
      billingTel: String(extraParams.billing_tel || ""),
      billingEmail: extraParams.billing_email || "",
    }).replace('"__AMOUNT__"', amountStr); // numeric 4.00, like the doc sample

    const encRequest = ccEncrypt(ccPlain, workingKey);
    const sdkEncRequest = encRequest; // same encrypted payload for both flows

    const paymentUrl =
      "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction";

    const formHtml = `
  <html>
    <head>
      <title>Processing Payment...</title>
      <style>
        body { font-family: Arial, sans-serif; display: flex; justify-content: center;
               align-items: center; height: 100vh; margin: 0; background: #f5f5f5; }
        .loader { text-align: center; }
        .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3;
                   border-top: 4px solid #3498db; border-radius: 50%;
                   animation: spin 1s linear infinite; margin: 0 auto 16px; }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        p { color: #666; font-size: 14px; }
      </style>
    </head>
    <body>
      <div class="loader">
        <div class="spinner"></div>
        <p>Redirecting to payment gateway...</p>
      </div>
      <form id="nonseamless" method="post" name="redirect" action="${paymentUrl}">
        <input type="hidden" name="encRequest" value="${encRequest}">
        <input type="hidden" name="access_code" value="${accessCode}">
      </form>
      <script>document.getElementById("nonseamless").submit();</script>
    </body>
  </html>`;

    const paymentEnvironment =
      process.env.NODE_ENV === "production" ? "production" : "sandbox";

    return {
      gateway: "CCAvenue",
      payment_method: 2,
      payload_data: {
        status: true,
        status_message: "Payment request created",
        order_id: orderId,
        payment_url: `${CC_BASE}/api/ccavenue-initiate?order_id=${orderId}`,
        paymentEnvironment,
      },
      phonepe_payload_data: {},
      sdkpayload: {
        accessCode,
        encRequest: sdkEncRequest,
        paymentEnvironment,
        encryptionMode: "aes128",
      },
      _formHtml: formHtml,
      _orderId: orderId,
    };
  }
  return {
    payment_method: paymentMethod,
    payload_data: {},
    phonepe_payload_data: {},
    sdkpayload: {},
  };
}

async function parseCallback(req) {
  console.log("[ccavenue-buy-response] body:", JSON.stringify(req.body));
  // ── CCAvenue ───────────────────────────────────────────────────────────────
  if (req.body.encResp || req.body.encResponse) {
    const { workingKey } = await getCCavenueKeys();
    console.log("[parseCallback] body keys:", Object.keys(req.body));
    const decrypted = ccDecrypt(req.body.encResp || req.body.encResponse, workingKey).trim();
    const params = decrypted.startsWith("{") ? JSON.parse(decrypted) : fromQS(decrypted);
    console.log("[cc-callback] params:", params);

    return {
      gateway: "CCAvenue",
      orderNo: params.order_id || params.orderId,
      paymentStatus:
        String(params.order_status || "").toLowerCase() === "success" ? "success" : "failed",
      trackingId: params.tracking_id || "",
      bankRefNo: params.bank_ref_no || "",
      paymentMode: params.payment_mode || "CCAvenue",
      gatewayResponse: JSON.stringify(params),
      rawParams: params,
    };
  }

  // ── PhonePe v2 HMAC webhook ────────────────────────────────────────────────
  // Webhook body shape:
  //   { event: "checkout.order.completed", payload: { merchantOrderId, state, … } }
  //   OR flat: { merchantOrderId, state, transactionId, … }
  if (req.body.merchantOrderId || req.body.event) {
    const { webhookSecret } = await getPhonePeClient();

    if (!webhookSecret) throw new Error("PhonePe Webhook Secret missing in DB");

    // Verify HMAC-SHA256 signature
    const xVerify = req.headers["x-verify"] || req.headers["X-Verify"] || "";
    const rawBody = req.rawBody || JSON.stringify(req.body);
    const computed = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    if (xVerify !== computed) {
      throw new Error(
        `PhonePe HMAC mismatch. Got: ${xVerify}, Expected: ${computed}`,
      );
    }

    const payload = req.body.payload || req.body;
    const state = (payload.state || "").toUpperCase();
    const merchantOrderId =
      payload.merchantOrderId || payload.orderId || req.body.merchantOrderId;
    const transactionId =
      payload.transactionId || payload.paymentDetails?.[0]?.transactionId || "";
    const bankRefNo =
      payload.paymentDetails?.[0]?.bankReferenceNumber ||
      payload.bankRefNo ||
      "";
    const paymentMode =
      payload.paymentDetails?.[0]?.paymentMode ||
      payload.paymentInstrument?.type ||
      "PhonePe";

    return {
      gateway: "PhonePe",
      orderNo: merchantOrderId,
      paymentStatus: state === "COMPLETED" ? "success" : "failed",
      trackingId: transactionId,
      bankRefNo,
      paymentMode,
      gatewayResponse: JSON.stringify(req.body),
      rawParams: req.body,
    };
  }

  throw new Error("Invalid callback — no encResp or PhonePe webhook body");
}

// ── PhonePe token cache ────────────────────────────────────────────────────

let _ppTokenCache = { token: null, expiresAt: 0 };

async function generatePhonePeToken() {
  console.log("[PhonePe Token] Generating token...");
  if (_ppTokenCache.token && Date.now() < _ppTokenCache.expiresAt - 30_000) {
    return _ppTokenCache.token;
  }

  const ppGateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
  });

  console.log("[PhonePe Token] clientId:", ppGateway?.clientId || "MISSING");
  console.log("[PhonePe Token] tokenUrl:", ppGateway?.tokenUrl || "MISSING");

  const normalize = (s) => s.toLowerCase().replace(/[\s_-]+/g, "");
  const getKey = (name) => {
    const idx = ppGateway.keyName.findIndex(
      (k) => normalize(k) === normalize(name),
    );
    return idx !== -1 ? ppGateway.keyValue[idx] : null;
  };

  const clientId = getKey("Client ID");
  const clientSecret = getKey("Client Secret");
  const clientVersion = Number(getKey("Client Version") || 1);
  const isProduction = ppGateway.paymode === "Live";

  const tokenUrl = isProduction
    ? "https://api.phonepe.com/apis/identity-manager/v1/oauth/token"
    : "https://api-preprod.phonepe.com/apis/identity-manager/v1/oauth/token";

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      client_version: String(clientVersion),
      grant_type: "client_credentials",
    }).toString(),
  });

  const data = await res.json();
  if (!data.access_token) {
    throw new Error("PhonePe token generation failed: " + JSON.stringify(data));
  }

  _ppTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };

  return _ppTokenCache.token;
}

async function generatePhonePeSubscriptionPayload({
  amount,
  orderId,
  userId,
  expiryDate,
  type = "sip_gold",
  renew = "",
}) {
  // Standard Checkout Autopay (Mobile SDK): POST /checkout/v2/sdk/order
  // returns an order token. The app passes it to the PhonePe SDK startTransaction().
  const { merchantId, isProduction } = await getPhonePeClient();

  const amountInPaise = Math.round(Number(amount) * 100);
  if (amountInPaise < 100) {
    throw new Error("Autopay amount must be at least ₹1");
  }
  if (amountInPaise > 1500000) {
    throw new Error("Autopay amount cannot be more than ₹15,000 per debit");
  }

  const clean = (v) => String(v).replace(/[^A-Za-z0-9_-]/g, "");
  const merchantOrderId = clean(
    renew ? `ORDER_${type}_${renew}${orderId}` : `ORDER_${type}_${orderId}`,
  ).slice(0, 63);
  const merchantSubscriptionId = clean(
    `SUB_${type}_${orderId}_${userId}_${Date.now()}`,
  ).slice(0, 63);

  const payload = {
    merchantOrderId,
    amount: amountInPaise, // first debit (authWorkflowType TRANSACTION)
    expireAfter: 1800, // order token valid for 30 min (allowed 300-3600)
    paymentFlow: {
      type: "SUBSCRIPTION_CHECKOUT_SETUP",
      subscriptionDetails: {
        subscriptionType: "RECURRING",
        merchantSubscriptionId,
        authWorkflowType: "TRANSACTION",
        amountType: "FIXED",
        maxAmount: amountInPaise,
        frequency: "ON_DEMAND", // we trigger each debit via notify
        productType: "UPI_MANDATE",
        expireAt: new Date(expiryDate).getTime(),
      },
    },
  };

  const res = await phonepeSubApi("POST", "/checkout/v2/sdk/order", payload);
  console.log("[PhonePe Sub] setup HTTP", res.status, JSON.stringify(res.data));

  if (!res.ok || !res.data?.token) {
    throw new Error(
      "PhonePe subscription setup failed: " + JSON.stringify(res.data),
    );
  }

  return {
    token: res.data.token,
    order_id: res.data.orderId,
    expireAt: res.data.expireAt,
    merchantId,
    paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
    merchant_subscription_id: merchantSubscriptionId,
    merchant_order_id: merchantOrderId,
    payload: res.data,
  };
}

// ═══ PhonePe Autopay helpers ═══
async function phonepeSubApi(method, path, body) {
  const gw = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
  });
  if (!gw) throw new Error("PhonePe gateway not configured in DB");

  const host =
    gw.paymode === "Live"
      ? "https://api.phonepe.com/apis/pg"
      : "https://api-preprod.phonepe.com/apis/pg-sandbox";

  const token = await generatePhonePeToken();

  // ── LOGS: what we send to PhonePe (token is never printed) ──
  const hide = (k, v) => (k === "token" || k === "access_token" ? "***" : v);
  console.log(
    `[PhonePe API] -> ${method} ${host}${path}  (mode: ${gw.paymode})`,
  );
  if (body)
    console.log("[PhonePe API] request body:", JSON.stringify(body, hide));

  const r = await fetch(`${host}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      Authorization: `O-Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));

  // ── LOGS: what PhonePe returned ──
  console.log(`[PhonePe API] <- HTTP ${r.status}`, JSON.stringify(data, hide));
  return { ok: r.ok, status: r.status, data };
}

const PP_SUB = {
  status: (subId) => `/checkout/v2/subscriptions/${subId}/status`,
  notify: "/subscriptions/v2/notify",
};

async function notifySipDebit(order) {
  const subId = order.phonepe_merchant_subscription_id;
  if (!subId) return { status: "skipped", reason: "NO_SUBSCRIPTION_ID" };

  // Claim the order so two server instances / two job runs can't notify twice
  const merchantOrderId = `SIPDEBIT_${order.orderNo}`;
  const claim = await prisma.digigoldOrder.updateMany({
    where: { id: order.id, phonepe_merchant_order_id: null },
    data: { phonepe_merchant_order_id: merchantOrderId },
  });
  if (claim.count === 0)
    return { status: "skipped", reason: "ALREADY_CLAIMED" };

  const release = () =>
    prisma.digigoldOrder.updateMany({
      where: { id: order.id, paymentStatus: "pending" },
      data: { phonepe_merchant_order_id: null },
    });

  let res;
  try {
    // PhonePe: always confirm subscription is ACTIVE before notify
    const st = await phonepeSubApi("GET", PP_SUB.status(subId));
    const state = String(st.data?.state || "").toUpperCase();        

    if (state !== "ACTIVE") {
      console.warn(
        `[sip-job] sub ${subId} state=${state}, skipping order ${order.orderNo}`,
      );
      if (["CANCELLED", "REVOKED", "FAILED"].includes(state)) {
        await prisma.digigoldSipSubscription.updateMany({
          where: { mandateId: subId },
          data: {
            status: state.toLowerCase(),
            nextDueDate: null,
            endDate: new Date(),
            cancelledAt: new Date(),
            cancelReason: `Subscription ${state} detected during autopay job`,
          },
        });
      }
      await release();
      return { status: "skipped", reason: `SUB_${state || "UNKNOWN"}` };
    }

    const amountInPaise = Math.round(
      Number(order.totalAmount ?? order.amount) * 100,
    );
    if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
      await release(); // PhonePe minimum ₹1
      return { status: "skipped", reason: "INVALID_AMOUNT" };
    }

   res = await phonepeSubApi("POST", PP_SUB.notify, {
  merchantOrderId,
  amount: amountInPaise,
  expireAt: Date.now() + 3 * 24 * 60 * 60 * 1000,
  paymentFlow: {
    type: "SUBSCRIPTION_REDEMPTION",   // was SUBSCRIPTION_CHECKOUT_REDEMPTION
    merchantSubscriptionId: subId,
    redemptionRetryStrategy: "STANDARD",
    autoDebit: true,
  },
});
  } catch (err) {
    console.error("[sip-job] error:", order.orderNo, err.message);
    await release();
    return { status: "failed", reason: err.message, merchantOrderId };
  }

  if (!res.ok || !res.data?.orderId) {
    console.error(
      "[sip-job] notify failed:",
      order.orderNo,
      JSON.stringify(res.data),
    );
    await release(); // retry on next run
    return {
      status: "failed",
      reason: JSON.stringify(res.data || {}).slice(0, 300),
      merchantOrderId,
    };
  }

  // PhonePe accepted it. From here on, never release the claim.
  try {
    await prisma.digigoldOrder.update({
      where: { id: order.id },
      data: { gatewayOrderId: res.data.orderId, updatedAt: new Date() },
    });
  } catch (err) {
    console.error(
      "[sip-job] notified but DB update failed:",
      order.orderNo,
      err.message,
    );
  }

  console.log("[sip-job] notified:", order.orderNo, "->", merchantOrderId);
  return {
    status: "notified",
    merchantOrderId,
    gatewayOrderId: res.data.orderId,
  };
}

const fmtDate = (d) => {
  if (!d) return "n/a";
  const x = new Date(d);
  return isNaN(x.getTime()) ? String(d) : x.toISOString().slice(0, 10);
};

async function runSipAutopayJob({ triggeredBy = "admin" } = {}) {
  const runId = Date.now().toString(36);
  const tag = `[sip-job:${runId}]`;
  const startedAt = Date.now();

  console.log(
    `${tag} started by ${triggeredBy} at ${new Date().toISOString()}`,
  );

  // 1. Check rates first
  let goldRate = 0;
  try {
    const rates = await getMcxRates();
    goldRate = Number(rates?.gold?.["24K"] || 0);
    console.log(`${tag} gold 24K rate: ${goldRate}`);
  } catch (e) {
    console.error(`${tag} rate fetch failed:`, e.message);
  }
  if (goldRate <= 0) {
    console.warn(`${tag} aborting, live rates unavailable`);
    return {
      aborted: true,
      reason: "RATES_UNAVAILABLE",
      durationMs: Date.now() - startedAt,
    };
  }

  // 2. Find candidates
  const horizon = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const due = await prisma.digigoldOrder.findMany({
    where: {
      orderType: "sip",
      gatewayName: { equals: "PhonePe", mode: "insensitive" },
      paymentStatus: "pending",
      orderStatus: "unpaid",
      phonepe_merchant_order_id: null,
      phonepe_merchant_subscription_id: { not: null },
      sipNextDueDate: { lte: horizon },
    },
    include: {
      user: { select: { id: true, fullName: true, phoneNumber: true } },
    }, // ADDED (a)
    orderBy: { sipNextDueDate: "asc" },
    take: 200,
  });

  const summary = {
    found: due.length,
    notified: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };
  console.log(
    `${tag} ${due.length} installment(s) found (horizon ${horizon.toISOString()})`,
  );

  // 3. Process each order independently
  for (const order of due) {
    let r;
    try {
      r = await notifySipDebit(order);
    } catch (e) {
      r = { status: "failed", reason: e.message };
    }

    if (r.status === "notified") summary.notified++;
    else if (r.status === "failed") {
      summary.failed++;
      summary.errors.push({ orderId: order.id, message: r.reason });
    } else summary.skipped++;

    console.log(
      `${tag} user=${order.userId} order=${order.orderNo} amount=${order.totalAmount ?? order.amount} ` +
      `due=${fmtDate(order.sipNextDueDate)} -> ${r.status.toUpperCase()}` +
      (r.reason ? ` (${r.reason})` : ""),
    );

    // ADDED (b): one log row per user
    await prisma.sipNotifyLog
      .create({
        data: {
          runId,
          triggeredBy: String(triggeredBy),
          orderId: order.id,
          orderNo: order.orderNo,
          userId: order.userId,
          userName: order.user?.fullName || null,
          mobile: order.user?.phoneNumber || null,
          amount: order.totalAmount ?? order.amount,
          dueDate: order.sipNextDueDate ? new Date(order.sipNextDueDate) : null,
          status: r.status.toUpperCase(),
          reason: r.reason || null,
          merchantOrderId: r.merchantOrderId || null,
          gatewayOrderId: r.gatewayOrderId || null,
        },
      })
      .catch((e) => console.error(`${tag} log write failed:`, e.message));
  }

  summary.durationMs = Date.now() - startedAt;
  console.log(
    `${tag} finished: found=${summary.found} notified=${summary.notified} ` +
    `skipped=${summary.skipped} failed=${summary.failed} in ${summary.durationMs}ms`,
  );
  return summary;
}

async function runSipReconcileJob() {
  const cutoff = new Date(Date.now() - 25 * 60 * 60 * 1000);

  const stuck = await prisma.digigoldOrder.findMany({
    where: {
      orderType: "sip",
      gatewayName: { equals: "PhonePe", mode: "insensitive" },
      paymentStatus: "pending",
      orderStatus: "unpaid",
      phonepe_merchant_order_id: { not: null },
      updatedAt: { lte: cutoff },
    },
    orderBy: { updatedAt: "asc" },
    take: 200,
  });

  console.log(`[sip-reconcile] ${stuck.length} stuck installment(s)`);

  for (const order of stuck) {
    const mId = order.phonepe_merchant_order_id;
    try {
      const ver = await verifyRedemptionOrder(mId);

      if (ver.state === "COMPLETED") {
        const pd = ver.data?.paymentDetails?.[0] || {};
        await markSipOrderPaid(order, {
          transactionId: pd.transactionId || "",
          bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
          paymentMode: pd.paymentMode || "PhonePe",
          merchantOrderId: mId,
          rawBody: ver.data,
        });
      } else if (["FAILED", "CANCELLED", "EXPIRED"].includes(ver.state)) {
        await handleSipDebitFailure(order, ver.data);
      } else if (ver.status === 404) {
        await prisma.digigoldOrder.updateMany({
          where: { id: order.id, paymentStatus: "pending" },
          data: { phonepe_merchant_order_id: null },
        });
        console.warn("[sip-reconcile] released unknown order:", order.orderNo);
      } else {
        console.log("[sip-reconcile] still unresolved:", mId, ver.state);
      }
    } catch (e) {
      console.error("[sip-reconcile] error:", order.orderNo, e.message);
    }
  }
}

// ── SIP Upcoming Payment Reminder ─────────────────────────────────────────────
// Scheduled from cron/registerCrons.js ("sip-upcoming-reminder", daily at ~9 AM IST)
// Sends a push + template notification to every user whose next SIP installment
// falls within the next 24 hours, so they know the auto-debit is coming.
async function runSipUpcomingReminderJob({ triggeredBy = "cron" } = {}) {
  const runId = Date.now().toString(36);
  const tag = `[sip-reminder:${runId}]`;
  const startedAt = Date.now();

  console.log(`${tag} started by ${triggeredBy} at ${new Date().toISOString()}`);

  // Find all active SIP subscriptions whose next due date is within the next 24 hours
  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueSubs = await prisma.digigoldSipSubscription.findMany({
    where: {
      status: "active",
      nextDueDate: { gte: now, lte: horizon },
    },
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
    orderBy: { nextDueDate: "asc" },
    take: 500,
  });

  const summary = { found: dueSubs.length, sent: 0, failed: 0, errors: [] };
  console.log(`${tag} ${dueSubs.length} subscription(s) due within 24 h`);

  for (const sub of dueSubs) {
    try {
      const customer = sub.user;
      if (!customer) {
        summary.failed++;
        summary.errors.push({ subId: sub.id, message: "NO_USER" });
        continue;
      }

      const dueDateStr = formatDate(sub.nextDueDate);
      const amount = String(sub.sipAmount ?? sub.amount ?? "");
      const metal = String(sub.metalType || "gold");

      const values = {
        NAME: customer.fullName || "Customer",
        AMOUNT: amount,
        METAL: metal,
        NEXT_DUE_DATE: dueDateStr,
        DUE_DATE: dueDateStr,
        SIP_ID: String(sub.id),
        FREQUENCY: String(sub.frequency || "monthly"),
        BANK_ACCOUNT: "your linked bank account", // generic; real account info not stored here
      };

      // Push notification: "Upcoming SIP Payment"
      await sendNotification({
        message_type: "push",
        purpose: "digigold_sip_upcoming_payment",
        userId: Number(customer.id),
        values,
        data: {
          sipSubscriptionId: String(sub.id),
          dueDate: sub.nextDueDate ? new Date(sub.nextDueDate).toISOString().split("T")[0] : "",
          amount,
          type: "DIGIGOLD_SIP_UPCOMING_PAYMENT",
        },
        applicationType: "customer_application",
      });

      // Template notification (WhatsApp / SMS / email)
      await sendNotification({
        message_type: "template",
        purpose: "digigold_sip_upcoming_payment",
        userId: Number(customer.id),
        email: customer.email || undefined,
        mobileNumber: normalizeMobile(customer.phoneNumber),
        values,
        applicationType: "customer_application",
      });

      summary.sent++;
      console.log(
        `${tag} reminded user=${customer.id} sub=${sub.id} due=${dueDateStr} amount=₹${amount}`,
      );
    } catch (err) {
      summary.failed++;
      summary.errors.push({ subId: sub.id, message: err.message });
      console.error(`${tag} failed sub=${sub.id}:`, err.message);
    }
  }

  summary.durationMs = Date.now() - startedAt;
  console.log(
    `${tag} done: found=${summary.found} sent=${summary.sent} failed=${summary.failed} in ${summary.durationMs}ms`,
  );
  return summary;
}

async function verifySetupOrderCompleted(merchantOrderId) {
  const r = await phonepeSubApi(
    "GET",
    `/checkout/v2/order/${merchantOrderId}/status`,
  );
  const state = String(r.data?.state || "").toUpperCase();
  return { ok: r.ok && state === "COMPLETED", state, data: r.data };
}

// Redemption (monthly debit) status from PhonePe
async function verifyRedemptionOrder(merchantOrderId) {
  const r = await phonepeSubApi(
    "GET",
    `/subscriptions/v2/order/${merchantOrderId}/status?details=true`,
  );
  return {
    ok: r.ok,
    state: String(r.data?.state || "").toUpperCase(),
    data: r.data,
  };
}


const SIP_PURITY_MAP = {
  "24K": 1,
  "22K": 22 / 24,
  "18K": 18 / 24,
  "14K": 14 / 24,
  "9K": 9 / 24,
  999: 1,
  Sterling: 0.925,
};
async function getLiveSipRate(order) {
  try {
    const rates = await getMcxRates();
    const isSilver = String(order.metalType).toLowerCase() === "silver";
    const base = Number(isSilver ? rates?.silver : rates?.gold?.["24K"]);
    if (!(base > 0)) return 0;
    return isSilver ? base : base * (SIP_PURITY_MAP[order.caratType] || 1);
  } catch (e) {
    console.error("[sip] live rate fetch failed:", e.message);
    return 0;
  }
}

async function markSipOrderPaid(
  order,
  { transactionId, bankRefNo, paymentMode, merchantOrderId, rawBody },
) {
  // Installments after the first are priced at the live rate on the day they are paid.
  let repriced = null;
  if (Number(order.sipInstallmentNo || 1) > 1) {
    const liveRate = await getLiveSipRate(order);
    if (liveRate > 0) {
      repriced = {
        goldRate: liveRate,
        goldGrams: Number(order.amount) / liveRate,
      };
      order = { ...order, ...repriced };
    } else {
      console.warn(
        `[sip] live rate unavailable, using stored rate for ${order.orderNo}`,
      );
    }
  }

  // Post Payment Adjustment (uses the repriced rate; the claim below persists goldGrams)
  const sipAdj = await applySavePostPaymentAdjustment(order, {
    paymentMode,
    gatewayResponse: rawBody,
    persist: false,
  });
  if (sipAdj.applied) {
    repriced = { ...(repriced || {}), goldGrams: order.goldGrams };
  }

  const nextInstallmentRate = (await getLiveSipRate(order)) || 0;

  const processed = await prisma.$transaction(async (tx) => {
    // 1. order paid (only one caller can flip it)
    const claimed = await tx.digigoldOrder.updateMany({
      where: { id: order.id, paymentStatus: { not: "success" } },
      data: {
        ...(repriced || {}),
        paymentStatus: "success",
        orderStatus: "paid",
        txnId: transactionId || null,
        gatewayOrderId: bankRefNo || order.gatewayOrderId || null,
        gatewayResponse: JSON.stringify(rawBody),
        updatedAt: new Date(),
      },
    });
    if (claimed.count === 0) return false; // already processed

    // 2. transaction record
    await tx.digiTransaction.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        orderNo: order.orderNo,
        metalType: order.metalType,
        orderType: "sip",
        amount: order.amount,
        gst: order.gst,
        totalAmount: order.totalAmount,
        goldRate: order.goldRate,
        goldGrams: order.goldGrams,
        paymentType: paymentMode || "PhonePe",
        paymentStatus: "success",
        txnId: transactionId || null,
        gatewayName: "PhonePe",
        sipInstNo: order.sipInstallmentNo,
        notes: [
          `MerchantOrderId: ${merchantOrderId}`,
          transactionId ? `TxnId: ${transactionId}` : null,
          bankRefNo ? `BankRef: ${bankRefNo}` : null,
        ]
          .filter(Boolean)
          .join(" | "),
      },
    });

    // 3. wallet credit (guard against duplicate webhook)
    const walletAgg = await tx.digiWalletTransaction.aggregate({
      where: { userId: order.userId, metalType: order.metalType },
      _sum: { goldGrams: true },
    });
    const newGramBalance =
      Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

    const dup = transactionId
      ? await tx.digiWalletTransaction.findUnique({ where: { transactionId } })
      : null;

    if (!dup) {
      await tx.digiWalletTransaction.create({
        data: {
          userId: order.userId,
          metalType: order.metalType,
          txnType: "wallet_amount",
          creditType: "credit",
          amount: order.walletCreditAmount ?? order.amount,
          goldGrams: order.goldGrams,
          goldRate: order.goldRate,
          balanceAfter: newGramBalance,
          interestBaseAfter: newGramBalance,
          orderType: "sip",
          refOrderId: order.id,
          transactionId: transactionId || null,
          item: `SIP Installment ${order.sipInstallmentNo}`,
          status: "success",
          notes: `SIP auto-debit — ${order.orderNo}`,
        },
      });
    }

    // 4. subscription counters + next installment order
    if (order.sipSubscriptionDbId) {
      const sub = await tx.digigoldSipSubscription.findUnique({
        where: { id: order.sipSubscriptionDbId },
      });
      if (sub) {
        const nextDue = computeNextDue(sub.frequency); // IST-safe helper, defined further down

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

 if (!isCompleted) {
          // Placeholder rate only; real rate is applied when this installment is paid.
          const nextRate = nextInstallmentRate || order.goldRate;
          await tx.digigoldOrder.create({
            data: {
              userId: order.userId,
              orderNo: await generateOrderNo("SIP", prisma),
              orderType: "sip",
              metalType: order.metalType,
              caratType: order.caratType,
              goldRate: nextRate,
              goldGrams: Number(order.amount) / Number(nextRate),
              amount: order.amount,
              gst: order.gst,
              totalAmount: order.totalAmount,
              paymentType: "PhonePe",
              paymentStatus: "pending",
              gatewayName: "PhonePe",
              orderStatus: "unpaid",
              orderDate: new Date(),
              planId: order.planId,
              planName: order.planName,
              sipSubscriptionDbId: order.sipSubscriptionDbId,
              sipFrequency: order.sipFrequency,
              sipTotalInstallments: order.sipTotalInstallments,
              sipInstallmentNo: newPaidCount + 1,
              sipNextDueDate: nextDue,
              phonepe_merchant_subscription_id:
                order.phonepe_merchant_subscription_id,
            },
          });
        }
      }
    }

    // 5. user balance
    await tx.amigoUsers.update({
      where: { id: order.userId },
      data:
        order.metalType === "silver"
          ? { silverSavings: newGramBalance }
          : { goldSavings: newGramBalance },
    });

    return true;
  });

  if (!processed) return; // duplicate call, don't send the notification again
 try {
    await prisma.$transaction(
      (tx) =>
        recordContestEntry(tx, {
          userId: order.userId,
          amount: Number(order.totalAmount ?? order.amount),
          weight: Number(order.goldGrams),
        }),
      { timeout: 20000 }
    );
  } catch (e) {
    console.error("[contest] SIP entry failed:", order.orderNo, e.message);
  }
  // ── SIP installment paid: invoice + WhatsApp + email + push (+ activity) ──
  try {
    const fresh = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
    await notifyReconciledOrderPaid(fresh || order, {
      paymentMode: paymentMode || "PhonePe",
      txnId: transactionId || "",
      source: { autopay: true },
    });
  } catch (e) {
    console.error("[sip-paid] customer notification failed:", e.message);
  }

  try {
    const customer = await prisma.amigoUsers.findUnique({
      where: { id: Number(order.userId) },
      select: { fullName: true },
    });

    // Admin web-push
    const instNo = Number(order.sipInstallmentNo || 1);
    notifyAdminOrderEvent(instNo <= 1 ? "SIP_JOIN" : "SIP_INSTALLMENT", {
      customerName: customer?.fullName,
      metal: order.metalType,
      amount: order.totalAmount ?? order.amount,
      grams: order.goldGrams,
      orderNo: order.orderNo,
      installmentNo: instNo,
      totalInstallments: order.sipTotalInstallments,
    });
  } catch (notifyErr) {
    console.error("[sip-paid] notification failed:", notifyErr.message);
  }
}

// ── New order-number format: <PREFIX><DDMMYY>-<series>, e.g. DGS051026-1001 ──
// ── Order-number format: <PREFIX><DDMMYY>-<series>, e.g. DGS051026-1001 ──
const DIGI_ORDER_FORMAT = {
  SAVE: { gold: "DGS", silver: "DSS" },
  SELL: { gold: "DGR", silver: "DSR" },
  BUY: { any: "BO" },
  SIP: { gold: "DGSIP", silver: "DSSIP" },    // ← new
  CHIT: { gold: "CHITG", silver: "CHITS" },   // ← new (placeholder prefixes, change as you like)
};
const DIGI_SERIES_START = 1001;

async function generateDigiOrderNo(titleKey, metalType, prisma) {
  const map = DIGI_ORDER_FORMAT[titleKey];
  const metal = String(metalType || "gold").toLowerCase().includes("silver")
    ? "silver"
    : "gold";
  const prefix = map.any || map[metal];

  // Where the number is stored: BUY -> amigoOrders, CHIT -> amigoChitOrder, the rest -> digigoldOrder
  const [model, field] =
    titleKey === "BUY"
      ? [prisma.amigoOrders, "orderNumber"]
      : titleKey === "CHIT"
        ? [prisma.amigoChitOrder, "passbookNumber"]
        : [prisma.digigoldOrder, "orderNo"];

  // Highest series already used for this prefix
  // (no NOT startsWith "DGSIP" any more: it would hide every SIP row, and the regex below already ignores them)
  const rows = await model.findMany({
    where: { [field]: { startsWith: prefix } },
    select: { [field]: true },
  });
  const re = new RegExp(`^${prefix}\\d{6}-(\\d+)$`);
  let max = DIGI_SERIES_START - 1;
  for (const r of rows) {
    const m = re.exec(String(r[field] || ""));
    if (m) max = Math.max(max, Number(m[1]));
  }

  // Date part in IST (DDMMYY)
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const yy = String(ist.getUTCFullYear()).slice(-2);

  return `${prefix}${dd}${mm}${yy}-${max + 1}`;
}

/**
 * Generates an order number from AmigoChitOrderPrefix config.
 * @param {string} title  - The title to look up, e.g. "DIGIGOLD SAVE ORDER"
 * @param {object} prisma - Prisma client instance
 * @returns {Promise<string>} Generated order number, e.g. "DGS-00042-2025-SF"
 */
async function generateOrderNo(titleKey, prisma, metalType) {
  // SAVE / SELL / BUY use the new DGS/DSS/DGR/DSR/BO format
  if (DIGI_ORDER_FORMAT[titleKey]) {
    return generateDigiOrderNo(titleKey, metalType, prisma);
  }

  // One or more accepted titles per type (matched case-insensitively)
  const titleMap = {
    SAVE: ["DIGIGOLD SAVE ORDER"],
    SIP: ["DIGIGOLD SIP ORDER"],
    SELL: ["DIGIGOLD SELL ORDER"],
    BUY: ["DIGIGOLD BUY ORDER"],
    CHIT: ["CHIT", "chit_order", "DIGIGOLD CHIT ORDER"],
  };

  const titles = titleMap[titleKey] || [titleKey];
  const config = await prisma.amigoChitOrderPrefix.findFirst({
    where: {
      OR: titles.map((t) => ({ title: { equals: t, mode: "insensitive" } })),
    },
  });

  // ── Fallback if no config found ───────────────────────────────
  if (!config) {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    console.warn(
      `[generateOrderNo] No prefix config for "${titles.join('" / "')}". Fallback used.`,
    );
    return `ORD-${ts}-${rand}`;
  }
  const countTableMap = {
    SAVE: "digigoldOrder",
    SIP: "digigoldOrder",
    SELL: "digigoldOrder",
    BUY: "digigoldOrder",
    CHIT: "amigoChitOrder",
  };

  const modelName = countTableMap[titleKey] || "digigoldOrder";
  const startingNumber = Number(config.startingNumber || 1);

  const orderNoField = titleKey === "CHIT" ? "passbookNumber" : "orderNo";

  const usedCount = await prisma[modelName].count({
    where: { [orderNoField]: { startsWith: config.prefix } },
  });

  const nextNumber = startingNumber + usedCount;
  const paddedNumber = String(nextNumber).padStart(
    String(startingNumber).length,
    "0",
  );

  // ── Date segment — same as preview "today's date" ─────────────
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());
  const dateSegment = `${day}${month}${year}`; // e.g. 29092026

  // ── Map slots exactly as the preview does ─────────────────────
  const sep = config.separator || "-";
  const slotMap = {
    prefix: config.prefix || "",
    suffix: config.suffix || "",
    autoincrementnumber: paddedNumber,
    "date-month-year": dateSegment,
    none: null,
  };

  const format = Array.isArray(config.orderFormat)
    ? config.orderFormat
    : ["prefix", "autoincrementnumber", "date-month-year", "suffix"];

  const parts = format
    .map((slot) => slotMap[slot] ?? null)
    .filter((part) => part !== null && part !== "");

  // ── Join with separator — same as preview ─────────────────────
  return parts.join(sep);
}

async function checkKycRequirement(
  prisma,
  { userId, restrictionType, orderAmount },
) {
  const settings = await prisma.amigoKycSettings.findUnique({
    where: { type: restrictionType },
  });

  // No settings row, or KYC switched off -> nothing to enforce
  if (!settings || Number(settings.kycMandatory) !== 1) {
    return { allowed: true };
  }

  // Only enforce when the order is above the minimum amount
  if (Number(orderAmount) <= Number(settings.minimumAmount)) {
    return { allowed: true };
  }

  const uid = Number(userId);
  const [kyc, bank] = await Promise.all([
    prisma.amigoUserKyc.findFirst({ where: { userId: uid } }),
    prisma.amigoUserBank.findFirst({ where: { userId: uid } }),
  ]);

  const hasAadhaar = !!(kyc?.aadharNumberFrontPhoto && kyc?.aadharNumberBackPhoto);
  const hasPan = !!(kyc?.panNumberFrontPhoto && kyc?.panNumberBackPhoto);
  const hasBank = !!(bank?.bankAccountNumber && bank?.bankIfscCode);

  const missing = [];
  if (settings.aadhaarMandatory && !hasAadhaar) missing.push("Aadhaar");
  if (settings.panMandatory && !hasPan) missing.push("PAN");
  if (settings.bankMandatory && !hasBank) missing.push("Bank");

  if (missing.length) {
    return {
      allowed: false,
      missing,
      message: `Please complete ${missing.join(", ")} verification to invest above ₹${Number(settings.minimumAmount)}`,
    };
  }
  return { allowed: true };
}

function parseLevels(raw) {
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return [];
    return arr
      .map((l) => ({
        level: parseInt(l.key, 10),
        value: parseFloat(l.value) || 0,
      }))
      .filter((l) => l.level > 0)
      .sort((a, b) => a.level - b.level);
  } catch (e) {
    return [];
  }
}

async function giveSaveReferralBonuses({ userId, order }) {
  const given = [];

  const settings = await prisma.amigoReferralSettings.findUnique({
    where: { id: 1 },
  });
  if (!settings || String(settings.saveBonusEnabled) !== "1") return given;

  // optional date range
  if (String(settings.dateRangeEnabled) === "1") {
    const now = new Date();
    if (
      (settings.startDate && now < new Date(settings.startDate)) ||
      (settings.endDate && now > new Date(settings.endDate))
    )
      return given;
  }

  // minimum save amount
  if (Number(order.totalAmount || 0) < Number(settings.minSaveAmount || 0))
    return given;

  // does this customer have a referrer?
  const customer = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
    select: { referBy: true },
  });
  if (!customer?.referBy) return given;

  // never pay the same order twice
  const already = await prisma.digiWalletTransaction.findFirst({
    where: { refOrderId: order.id, txnType: "referral_bonus" },
  });
  if (already) return given;

  // claim_save_bonus: "everytime" or first order only
  if (settings.claimSaveBonus !== "everytime") {
    const prior = await prisma.digiWalletTransaction.findFirst({
      where: {
        txnType: "referral_bonus",
        orderType: { in: ["save", "sip"] },
        notes: { contains: `customer ${userId} ` },
      },
    });
    if (prior) return given;
  }

  const levels = parseLevels(settings.saveLevels);
  const isPercent = settings.saveBonusType === "percent";
  const baseAmount = Number(order.amount || 0);

  const visited = new Set([Number(userId)]);
  let currentId = customer.referBy;

  for (const lvl of levels) {
    if (!currentId || visited.has(currentId)) break;
    visited.add(currentId);

    // flat -> level value is the amount, percent -> % of order base amount
    const amount = isPercent ? (baseAmount * lvl.value) / 100 : lvl.value;

    if (amount > 0) {
      try {
        await creditWalletBonus({
          userId: currentId,
          amount,
          txnType: "referral_bonus",
          orderType: order.orderType, // "save" or "sip"
          referBy: customer.referBy,
          refOrderId: order.id,
          notes: `Level ${lvl.level} save referral bonus - customer ${userId} order ${order.orderNo}`,
        });
        given.push({ userId: currentId, level: lvl.level, amount });
        console.log(
          `[SAVE REF BONUS] L${lvl.level}: user ${currentId} credited ₹${amount}`,
        );
      } catch (err) {
        console.error(`[SAVE REF BONUS ERROR] level ${lvl.level}`, err);
      }
    }

    const next = await prisma.amigoUsers.findUnique({
      where: { id: currentId },
      select: { referBy: true },
    });
    currentId = next?.referBy || null;
  }

  return given;
}

const paymentMethodLabel = (mode = "", gateway = "") => {
  const m = String(mode).toLowerCase();
  const g = String(gateway).toLowerCase();

  if (/gpay|google\s?pay|tez/.test(m)) return "Google Pay";
  if (m.includes("phonepe") && m.includes("upi")) return "PhonePe UPI";
  if (m.includes("phonepe")) return "PhonePe";
  if (m.includes("paytm")) return "Paytm";
  if (m.includes("bhim")) return "BHIM UPI";
  if (m.includes("upi")) return g.includes("phonepe") ? "PhonePe UPI" : "UPI";
  if (/card|credit|debit/.test(m)) return "Card";
  if (/net|bank/.test(m))
    return m.includes("manual") ? "Bank Transfer" : "Net Banking";
  if (m.includes("wallet")) return "Wallet";
  if (m.includes("manual")) return "Manual";
  if (m.includes("avenue")) return "CCAvenue";
  if (g.includes("phonepe")) return "PhonePe";
  return mode ? String(mode) : "-";
};

const uploadsBase = () => {
  // strip trailing slash and any /api/uploads already in BASE_URL, so it is never doubled
  const root = String(process.env.BASE_URL || "")
    .replace(/\/+$/, "")
    .replace(/\/api\/uploads$/, "");
  return `${root}/api/uploads`;
};

const methodImageOf = (mode = "") => {
  const m = String(mode).toLowerCase();
  return m.includes("phonepe")
    ? "phonepe.png"
    : m.includes("upi")
      ? "upi.png"
      : m.includes("card")
        ? "card.png"
        : m.includes("net")
          ? "netbanking.png"
          : m.includes("wallet")
            ? "wallet.png"
            : m.includes("avenue")
              ? "ccavenue.png"
              : null;
};

function extractUtr(gatewayResponse) {
  if (!gatewayResponse) return null;
  try {
    const data =
      typeof gatewayResponse === "string"
        ? JSON.parse(gatewayResponse)
        : gatewayResponse;

    // webhook rows wrap the data in "payload"; plain rows don't
    const body = data.payload || data;

    // take the COMPLETED payment if there are several attempts
    const pay =
      body.paymentDetails?.find((p) => p.state === "COMPLETED") ||
      body.paymentDetails?.[0];

    return (
      pay?.rail?.utr ||                // 130993523036
      pay?.rail?.upiTransactionId ||   // fallback
      pay?.transactionId ||            // OM2610... (PhonePe txn id)
      null
    );
  } catch {
    return null;
  }
}

async function buildPaymentFailureData(order, { txnId, paymentMode } = {}) {
  const base = uploadsBase();

  let mode = paymentMode;
  if (!mode) {
    const t = await prisma.digiTransaction
      .findFirst({
        where: { orderId: order.id },
        orderBy: { id: "desc" },
        select: { paymentType: true },
      })
      .catch(() => null);
    mode = t?.paymentType || order.gatewayName || "";
  }
  const img = methodImageOf(mode);

  return {
    status_title: "Payment Failed!",
    status_sub_title: "Your payment could not be processed. Please try again",
    status_img_url: `${base}/payment_failure.png`, // new
    payment_method_image_url: img ? `${base}/${img}` : "",
  };
}

function patchOrder(order) {
  let gatewayResponse = order.gatewayResponse;
  if (!gatewayResponse && order.transactionDetails) {
    try {
      gatewayResponse = order.transactionDetails;
    } catch { }
  }

  // DEBUG — remove after fix
  console.log("[patchOrder] gatewayResponse:", gatewayResponse);
  console.log("[patchOrder] transactionDetails:", order.transactionDetails);

  return {
    ...order,
    orderNo: order.orderNo ?? order.orderNumber,
    amount: order.subTotal,
    gst: order.tax,
    totalAmount: order.total,
    goldGrams: order.gold,
    gatewayName: order.paymentGatewayType,
    gatewayResponse,
  };
}

// Builds the "payment successful" data block used by every success response
async function buildPaymentSuccessData(order, { txnId, paymentMode } = {}) {
  const isSilver = String(order.metalType || "").toLowerCase() === "silver";
  const metalName = isSilver ? "Silver" : "Gold";

  const subTotal = Number(order.amount || 0);
  const gst = Number(order.gst || 0);
  const total = Number(order.totalAmount ?? order.amount ?? 0);
  const charges = await prisma.amigoMetalOtherCharges.findFirst();
  const gstPct = charges ? Number(charges.metalTax) : 3;
  const grams = Number(order.goldGrams || 0).toFixed(4);
  const money = (n) => `₹${Number(n).toFixed(2)}`;
  const utr = extractUtr(order.gatewayResponse);

  // wallet balance after this payment
  const user = await prisma.amigoUsers.findFirst({
    where: { id: order.userId },
    select: { goldSavings: true, silverSavings: true },
  });
  const totalSave = Number(
    (isSilver ? user?.silverSavings : user?.goldSavings) || 0,
  ).toFixed(4);


  let mode = paymentMode;
  if (!mode) {
    const t = await prisma.digiTransaction
      .findFirst({
        where: { orderId: order.id },
        orderBy: { id: "desc" },
        select: { paymentType: true },
      })
      .catch(() => null);
    mode = t?.paymentType || order.gatewayName || "";
  }

  const { vpa } = extractPaymentInfo(order.gatewayResponse);
  const upiApp = upiAppFromVpa(vpa);
  console.log("[pay-method]", { mode, vpa, upiApp });
  const methodLabel = /upi/i.test(String(mode)) && upiApp
    ? `${upiApp} UPI`
    : paymentMethodLabel(mode, order.gatewayName);

  const m = String(mode).toLowerCase();
  const methodImg = m.includes("phonepe")
    ? "phonepe.png"
    : m.includes("upi")
      ? "upi.png"
      : m.includes("card")
        ? "card.png"
        : m.includes("net")
          ? "netbanking.png"
          : m.includes("wallet")
            ? "wallet.png"
            : m.includes("avenue")
              ? "ccavenue.png"
              : null;

  const base = `${process.env.BASE_URL}/api/uploads`;


  return {
    order_id: String(order.orderNo),
    order_type: order.orderType || "save",
    subscription_id: order.sipSubscriptionDbId
      ? String(order.sipSubscriptionDbId)
      : null,
    amount: String(subTotal),
    gst: String(gst),
    total_amount: String(total),
    gold_grams: String(order.goldGrams || "0"),
    total_save_gold: totalSave,

    download_url: buildInvoiceUrl(order),
    status_title: "Payment Successful!",
    status_sub_title: `Amount has been credited to your ${metalName.toLowerCase()} wallet`,
    status_img_url: `${base}/payment_success.png`,
    payment_method_image_url: methodImg ? `${base}/${methodImg}` : "",

    payment_status_summary: [
      {
        key: "Transaction ID",
        value: String(utr || txnId || order.txnId || "-"),
        is_total: false,
      },
      { key: "Payment Method", value: methodLabel, is_total: false }, // new
      { key: `${metalName} Saved`, value: `${grams} g`, is_total: false },
      { key: "Sub Total", value: money(subTotal), is_total: false },
      { key: `GST (${gstPct}%)`, value: money(gst), is_total: false },
      ...(order.postPaymentCharges?.applied
        ? [
            {
              key: "Payment Charges",
              value: `- ${money(order.postPaymentCharges.total)}`,
              is_total: false,
            },
          ]
        : []),
      { key: "Total Amount", value: money(total), is_total: true },
    ],
  };
}

async function markSaveOrderPaid(order, { trackingId, bankRefNo, paymentMode, gatewayResponse }) {
  const orderTypeLabel = order.orderType === "sip" ? "sip" : "save";
  const PAID = ["success", "paid", "completed", "approved"];
  let claimedNow = false;

  // Post Payment Adjustment: deduct the configured charges for this payment method
  await applySavePostPaymentAdjustment(order, { paymentMode, gatewayResponse });

  await prisma.$transaction(async (tx) => {
    // 1. Only one caller can flip the order to paid
    const claimed = await tx.digigoldOrder.updateMany({
      where: { id: order.id, paymentStatus: { notIn: PAID } },
      data: {
        paymentStatus: "success",
        orderStatus: "paid",
        txnId: trackingId || null,
        gatewayOrderId: bankRefNo || null,
        gatewayResponse,
        updatedAt: new Date(),
      },
    });
    if (claimed.count === 0) return;
    claimedNow = true;

    const txnId = trackingId || order.orderNo;

    // 2. Transaction record
    await tx.digiTransaction.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        orderNo: order.orderNo,
        metalType: order.metalType,
        orderType: orderTypeLabel,
        amount: order.amount,
        gst: order.gst,
        totalAmount: order.totalAmount ?? order.amount,
        goldRate: order.goldRate,
        goldGrams: order.goldGrams,
       paymentType: order.gatewayName || "CCAvenue",
        paymentStatus: "success",
        txnId,
        gatewayName: order.gatewayName,
        notes: [`TrackingId: ${txnId}`, bankRefNo ? `BankRef: ${bankRefNo}` : null]
          .filter(Boolean)
          .join(" | "),
        ...(order.orderType === "sip" && { sipInstNo: order.sipInstallmentNo }),
      },
    });

    // 3. Wallet credit (guard against duplicates)
    const walletAgg = await tx.digiWalletTransaction.aggregate({
      where: { userId: order.userId, metalType: order.metalType },
      _sum: { goldGrams: true },
    });
    const newGramBalance =
      Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

    const dup = await tx.digiWalletTransaction.findUnique({
      where: { transactionId: txnId },
    });

    if (!dup) {
      await tx.digiWalletTransaction.create({
        data: {
          userId: order.userId,
          metalType: order.metalType,
          txnType: "wallet_amount",
          creditType: "credit",
          amount: order.walletCreditAmount ?? order.amount,
          goldGrams: order.goldGrams,
          goldRate: order.goldRate,
          balanceAfter: newGramBalance,
          interestBaseAfter: newGramBalance,
          orderType: orderTypeLabel,
          refOrderId: order.id,
          transactionId: txnId,
          item: order.orderType === "sip"
            ? `SIP Installment ${order.sipInstallmentNo}`
            : "Gold Savings",
          status: "success",
          notes: `Savings payment — ${order.orderNo}`,
        },
      });

      // 4. Cached balance on the user
      await tx.amigoUsers.update({
        where: { id: order.userId },
        data:
          String(order.metalType).toLowerCase() === "silver"
            ? { silverSavings: newGramBalance }
            : { goldSavings: newGramBalance },
      });
    }
  });

  if (claimedNow) {
    // Admin web push only; the customer gets the full message below
    await recordDigiOrderEvent({
      order,
      activityType: "DIGIGOLD_ORDER_PAYMENT_SUCCESS",
      purpose: "DIGIGOLD_ORDER_PAYMENT_SUCCESS",
      status: "success",
      notifyCustomer: false,
    });

    // Customer: invoice + WhatsApp + email + push (same for every gateway / callback path)
    try {
      const fresh = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
      await notifyReconciledOrderPaid(fresh || order, {
        paymentMode: paymentMode || order.gatewayName || "",
        txnId: trackingId || "",
        source: { from: "markSaveOrderPaid" },
      });
    } catch (e) {
      console.error("[save-paid] customer notification failed:", e.message);
    }

    // unlock locked rewards, then send the reward push after the commit
    try {
      const unlocked = await prisma.$transaction(
        (tx) =>
          unlockLockedRewards(tx, {
            userId: order.userId,
            orderAmount: Number(order.amount),
            kind: "digigold",
            metal: String(order.metalType).toLowerCase(),
            orderId: order.id,
          }),
        { timeout: 20000 }
      );
      await notifyRewardCredits(unlocked);
    } catch (e) {
      console.error("[rewards] unlock failed:", e.message);
    }

    // contest entry (own transaction, never breaks the payment)
    try {
      await prisma.$transaction(
        (tx) =>
          recordContestEntry(tx, {
            userId: order.userId,
            amount: Number(order.totalAmount ?? order.amount),
            weight: Number(order.goldGrams),
          }),
        { timeout: 20000 }
      );
    } catch (e) {
      console.error("[contest] entry failed:", e.message);
    }
  }
  return claimedNow;
}

router.post("/app-save-create-order", requireAppUserAuth, async (req, res) => {
  const { payment_gateway } = req.body;
  try {
    const {
      user_id,
      plan_id,
      type: metal_type,
      amount,
      weight,
      gold,
      karat,
      purity: rawPurity,
    } = req.body;

    const resolvedWeight = weight || gold || null;
    const rawKarat = karat || rawPurity || "24K";

    const silverPurityMap = {
      pure_silver: "PureSilver",
      puresilver: "PureSilver",
      "pure silver": "PureSilver",
      999: "999",
      sterling: "Sterling",
      sterling925: "Sterling",
      925: "Sterling",
    };

    const purity =
      metal_type?.toLowerCase() === "silver"
        ? silverPurityMap[rawKarat.toLowerCase()] || "Pure Silver"
        : rawKarat;
    const input_type = amount && Number(amount) > 0 ? "rupees" : "grams";

    if (!user_id || !metal_type) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Required fields missing",
      });
    }
    if (input_type === "rupees" && !amount) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Amount is required" });
    }
    if (input_type === "grams" && !resolvedWeight) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Weight is required" });
    }

    // ── Plan ──────────────────────────────────────────────────────────────────
    let plan = null;
    if (plan_id) {
      plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: {
          id: true,
          planName: true,
          metalType: true,
          planType: true,
          planMode: true,
          amountFrom: true,
          amountTo: true,
          weightFrom: true,
          weightTo: true,
          subscriptionPeriodValue: true,
          subscriptionPeriodUnit: true,
          sipFrequency: true, // ← ADD to both plan queries
        },
      });

      if (!plan || plan.metalType.toLowerCase() !== metal_type.toLowerCase()) {
        plan = await prisma.plan.findFirst({
          where: { metalType: metal_type.toLowerCase(), status: "published" },
          orderBy: { id: "asc" },
          select: {
            id: true,
            planName: true,
            metalType: true,
            planType: true,
            planMode: true,
            amountFrom: true,
            amountTo: true,
            weightFrom: true,
            weightTo: true,
            subscriptionPeriodValue: true,
            subscriptionPeriodUnit: true,
            sipFrequency: true,
          },
        });
      }

      if (!plan) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "No active plan found for this metal type",
        });
      }

      if (input_type === "rupees" && amount) {
        const orderAmount = Number(amount);
        const minAmount = Number(plan.amountFrom || 0);
        const maxAmount = Number(plan.amountTo || 0);
        if (minAmount > 0 && orderAmount < minAmount) {
          return res.status(200).json({
            status: true,
            success: false,
            message: `Minimum order amount is ₹${minAmount}`,
          });
        }
        if (maxAmount > 0 && orderAmount > maxAmount) {
          return res.status(200).json({
            status: true,
            success: false,
            message: `Maximum order amount is ₹${maxAmount}`,
          });
        }
      }

      if (input_type === "grams" && resolvedWeight) {
        const orderWeight = Number(resolvedWeight);
        const minWeight = Number(plan.weightFrom || 0);
        const maxWeight = Number(plan.weightTo || 0);
        if (minWeight > 0 && orderWeight < minWeight) {
          return res.status(200).json({
            status: true,
            success: false,
            message: `Minimum order weight is ${minWeight}g`,
          });
        }
        if (maxWeight > 0 && orderWeight > maxWeight) {
          return res.status(200).json({
            status: true,
            success: false,
            message: `Maximum order weight is ${maxWeight}g`,
          });
        }
      }
    }

    if (plan?.planType === "subscription") {
      const activeSub = await prisma.digigoldSipSubscription.findFirst({
        where: {
          userId: Number(user_id),
          planId: plan.id,
          metalType: metal_type.toUpperCase(),
          status: "active",
        },
      });

      if (activeSub) {
        return res.status(200).json({
          status: false,
          success: false,
          already_subscribed: true,
          message: "You already have an active subscription for this plan.",
          data: {
            sip_subscription_id: activeSub.id,
            sip_status: activeSub.status,
            next_due_date: activeSub.nextDueDate
              ? new Date(activeSub.nextDueDate).toISOString().split("T")[0]
              : null,
          },
        });
      }
    }

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) {
      return res.status(200).json({
        status: false,
        success: false,
        message: paymentWindow.message,
      });
    }

    // ── Active Payment Gateway ─────────────────────────────────────────────────
    let quick_payment_method = 4;
    let resolvedGateway = payment_gateway || null;

    // isSip is determined at line 751, but we need it here too
    const isSipCheck = plan?.planType === "subscription";
    const orderType = isSipCheck ? "sip" : "standard";

    const { isTestAccount, isActive, permissions } = await getTestAccountPaymentPermissions(user_id)

    const applyTestRestrictions = isTestAccount && isActive;

    const eligibleGateways  = await prisma.amigoPaygateway.findMany({
      where: {
        paymode: "Live",
        status: 0,
        ...(isSipCheck ? { sipStatus: 0 } : { standardStatus: 0 }),
      },
      orderBy: { id: "asc" } 
    })

    const isGatewayAllowed  = (gatewayName) => {
      if (!applyTestRestrictions) return true;

      return isTestGatewayAllowed({
        permissions,
        module: "digigold",
        orderType,
        gatewayName,
      });
    }

    if (payment_gateway) {

      const requestedName = String(payment_gateway).trim().toLowerCase();

      const requestedGateway = eligibleGateways.find(
        (gateway) =>
          String(gateway.gatewayName).trim().toLowerCase() === requestedName
      );

      if (!requestedGateway) {
        return res.status(200).json({
          status: false,
          success: false,
          message: isSipCheck
            ? "Selected payment gateway does not support SIP payments"
            : "Selected payment gateway does not support standard payments",
        });
      }

      if (!isGatewayAllowed(requestedGateway.gatewayName)) {
        return res.status(200).json({
          status: false,
          success: false,
          message: `This payment gateway is not allowed for your Digigold ${orderType.toUpperCase()} order.`,
        });
      }

      resolvedGateway = requestedGateway.gatewayName;
      quick_payment_method = getPaymentMethod(payment_gateway);
    } else {
      // Auto-select first eligible gateway
      const activeGateway = eligibleGateways.find((gateway) =>
        isGatewayAllowed(gateway.gatewayName)
      );

      if (activeGateway) {
        resolvedGateway = activeGateway.gatewayName;
        quick_payment_method = getPaymentMethod(resolvedGateway);
      }
    }

    if (!resolvedGateway) {
      if (isTestAccount) {
        return res.status(200).json({
          status: false,
          success: false,
          message: `No permitted active payment gateway is available for your Digigold ${orderType.toUpperCase()} order.`,
        });
      }
      
      // Fallback: check if bank_transfer gateway is live
      const bankGateway = await prisma.amigoPaygateway.findFirst({
        where: {
          gatewayName: { contains: "bank", mode: "insensitive" },
          paymode: "Live",
          status: 0,
        },
      });
      resolvedGateway = bankGateway?.gatewayName || "bank_transfer";
      quick_payment_method = 1;
    }
    const isManual = quick_payment_method === 1;

    // ── Live Rates ─────────────────────────────────────────────────────────────
    let mcxRates;
    try {
      mcxRates = await getMcxRates();
    } catch (rateErr) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Unable to fetch live rates",
      });
    }

    const baseRate =
      metal_type.toLowerCase() === "silver"
        ? mcxRates.silver
        : mcxRates.gold["24K"];

    // ── Purity / effective rate ────────────────────────────────────────────────
    // ── Purity lock ────────────────────────────────────────────────────────────
    const firstPaidOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId: Number(user_id),
        metalType: metal_type.toUpperCase(),
        orderType: { in: ["save", "sip"] },
        paymentStatus: { in: ["success", "paid"] },
      },
      orderBy: { createdAt: "asc" },
      select: { caratType: true },
    });

    const lockedPurity = firstPaidOrder?.caratType || purity || "24K";

    // ── Purity / effective rate ────────────────────────────────────────────────
    const purityMap = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
      999: 1,
      Sterling: 0.925,
    };
    const effectiveRate =
      metal_type.toLowerCase() === "silver"
        ? baseRate
        : baseRate * (purityMap[lockedPurity] || 1);

    // ── Charges ────────────────────────────────────────────────────────────────
    const charges = await prisma.amigoMetalOtherCharges.findFirst();
    const gstPercent = charges ? Number(charges.metalTax) : 3;

    // ── Amount / Weight ────────────────────────────────────────────────────────
    let baseAmount = 0;
    let finalWeight = 0;
    let totalAmount = 0;

    if (input_type === "rupees") {
      const enteredAmount = Number(amount);
      baseAmount = enteredAmount / (1 + gstPercent / 100);
      finalWeight = baseAmount / effectiveRate;
      totalAmount = enteredAmount;
    } else {
      finalWeight = Number(resolvedWeight);
      baseAmount = finalWeight * effectiveRate;
      totalAmount = baseAmount * (1 + gstPercent / 100);
    }

    // ── Extra charges ──────────────────────────────────────────────────────────
    // Save charges are now a Post Payment Adjustment: they are deducted from the
    // wallet credit after payment (see utils/postPaymentAdjustment.js), so the
    // customer is no longer charged them up front.
    let extraChargesTotal = 0;

    // ── Bonus Offers ───────────────────────────────────────────────────────────
    const activeOffers = await prisma.amigoDigiOrderExtraBonusSettings.findMany(
      {
        where: {
          status: { in: ["active", "Active"] },
          OR: [
            { metalType: metal_type.toLowerCase() },
            { metalType: metal_type },
            { metalType: "both" },
            { metalType: null },
          ],
        },
      },
    );

    let totalBonusDiscount = 0;
    let taxFreeApplied = false;


    for (const offer of activeOffers) {
      if (offer.fromDate && offer.toDate) {
        const from = new Date(offer.fromDate);
        const to = new Date(offer.toDate);
        to.setHours(23, 59, 59, 999);
        if (new Date() < from || new Date() > to) continue;
      }
      if (baseAmount < Number(offer.minimumOrderAmount || 0)) continue;
      if (offer.taxFree == 1 || offer.taxFree === true) {
        taxFreeApplied = true;
        continue;
      }
      const bonusAmt = Number(offer.bonusAmount || 0);
      if (bonusAmt > 0) totalBonusDiscount += bonusAmt;
    }

    // ── GST & Final Total ──────────────────────────────────────────────────────
    const gstAmount = taxFreeApplied
      ? 0
      : parseFloat(((baseAmount * gstPercent) / 100).toFixed(2));

    if (input_type === "rupees") {
      if (taxFreeApplied)
        totalAmount = baseAmount + extraChargesTotal - totalBonusDiscount;
      else if (extraChargesTotal || totalBonusDiscount)
        totalAmount =
          baseAmount + gstAmount + extraChargesTotal - totalBonusDiscount;
    } else {
      totalAmount =
        baseAmount + gstAmount + extraChargesTotal - totalBonusDiscount;
    }

    const restrictionType =
      metal_type.toLowerCase() === "silver" ? "SAVE_SILVER" : "SAVE_GOLD";

    const kycCheck = await checkKycRequirement(prisma, {
      userId: user_id,
      restrictionType,
      orderAmount: totalAmount,
    });

    if (!kycCheck.allowed) {
      return res.status(200).json({
        status: true,
        success: false,
        kyc_required: true,
        missing_kyc: kycCheck.missing,
        message: kycCheck.message,
      });
    }

    // ── SIP detection ──────────────────────────────────────────────────────────
    const isSip = plan?.planType === "subscription";

    let nextDueDate = null;
    if (isSip) {
      nextDueDate = new Date();
      const unit = (plan.sipFrequency || "").toLowerCase();
      if (unit === "month" || unit === "monthly")
        nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      else if (unit === "week" || unit === "weekly")
        nextDueDate.setDate(nextDueDate.getDate() + 7);
      else if (unit === "year" || unit === "yearly")
        nextDueDate.setFullYear(nextDueDate.getFullYear() + 1);
      else if (unit === "day" || unit === "daily")
        nextDueDate.setDate(nextDueDate.getDate() + 1);
      else nextDueDate.setMonth(nextDueDate.getMonth() + 1);
    }

    const totalInstallments = isSip
  ? computeTotalInstallments(
      plan.sipFrequency,
      plan.subscriptionPeriodValue,
      plan.subscriptionPeriodUnit,
    )
  : null;

    let sipSub = null;
    if (isSip) {
      const subData = {
        userId: Number(user_id),
        planId: plan.id,
        planName: plan.planName,
        metalType: metal_type.toUpperCase(),
        frequency: plan.sipFrequency,
        totalInstallments: totalInstallments,
        amount: baseAmount,
        gst: gstAmount,
        totalAmount,
        paymentType: resolvedGateway,
        nextDueDate,
        status: "pending",
      };

      // payment was never completed earlier -> reuse that pending subscription
      const pendingSub = await prisma.digigoldSipSubscription.findFirst({
        where: {
          userId: Number(user_id),
          planId: plan.id,
          metalType: metal_type.toUpperCase(),
          status: "pending",
        },
        orderBy: { id: "desc" },
      });

      sipSub = pendingSub
        ? await prisma.digigoldSipSubscription.update({
          where: { id: pendingSub.id },
          data: { ...subData, mandateId: null, gatewaySubscriptionId: null },
        })
        : await prisma.digigoldSipSubscription.create({ data: subData });
    }

    // ── Create Order ───────────────────────────────────────────────────────────
    const orderTypeLabel = isSip ? "sip" : "save";
    const orderNo = await generateOrderNo(
      isSip ? "SIP" : "SAVE",
      prisma,
      metal_type,
    );

    const order = await prisma.digigoldOrder.create({
      data: {
        userId: Number(user_id),
        orderNo,
        orderType: orderTypeLabel,
        metalType: metal_type.toUpperCase(),
        caratType: lockedPurity, // ✅
        goldRate: effectiveRate,
        goldGrams: finalWeight,
        amount: baseAmount,
        gst: gstAmount,
        totalAmount,
        paymentType: resolvedGateway,
        paymentStatus: "pending",
        gatewayName: resolvedGateway,
        orderStatus: "unpaid",
        orderDate: new Date(),
        ...(plan && { planId: plan.id, planName: plan.planName }),
        ...(isSip && {
          sipSubscriptionDbId: sipSub.id,
          sipFrequency: plan.sipFrequency, // ← CHANGED
          sipTotalInstallments: totalInstallments,
          sipInstallmentNo: 1, // first installment for new sub
          sipNextDueDate: nextDueDate,
        }),
      },
    });

    // ADD THIS after prisma.digigoldOrder.create()
if (totalBonusDiscount > 0) {
  await prisma.amigoDigiWallet.upsert({
    where: { userId: Number(user_id) },
    update: { balance: { increment: totalBonusDiscount } },
    create: { userId: Number(user_id), balance: totalBonusDiscount },
  });

  // log the bonus transaction
  await prisma.digiWalletTransaction.create({
    data: {
      userId: Number(user_id),
      amount: totalBonusDiscount,
      type: "credit",
      source: "bonus_offer",
      notes: `Bonus credit for order ${order.orderNo}`,
      orderId: order.id,
    },
  });
}

    // ── Manual: create pending DigiTransaction immediately ─────────────────────
    if (isManual) {
      await prisma.digiTransaction.create({
        data: {
          orderId: order.id,
          userId: order.userId,
          orderNo: order.orderNo,
          metalType: order.metalType,
          orderType: orderTypeLabel,
          amount: order.amount,
          gst: order.gst,
          totalAmount: order.totalAmount,
          goldRate: order.goldRate,
          goldGrams: order.goldGrams,
          paymentType: "manual",
          paymentStatus: "pending",
          gatewayName: "manual",
          ...(isSip && { sipInstNo: order.sipInstallmentNo }),
        },
      });
    }

    // ── Initiate Payment ───────────────────────────────────────────────────────
    // ── Initiate Payment ───────────────────────────────────────────────────────
    let paymentData = {};
    if (!isManual) {
      const isPhonePe = quick_payment_method === 3;

      if (isSip && isPhonePe) {
        // Subscription plan + PhonePe → set up UPI mandate, NOT a regular payment
        const expiryDate =
          addPeriod(new Date(), plan.subscriptionPeriodValue, plan.subscriptionPeriodUnit) ||
          addPeriod(new Date(), 10, "year");

        const subPayload = await generatePhonePeSubscriptionPayload({
          amount: order.totalAmount,
          orderId: order.orderNo,
          userId: user_id,
          expiryDate: expiryDate.toISOString(),
          type:
            metal_type.toLowerCase() === "silver" ? "sip_silver" : "sip_gold",
        });

        // Save the mandate/subscription IDs on the subscription record
        await prisma.digigoldSipSubscription.update({
          where: { id: sipSub.id },
          data: {
            mandateId: subPayload.merchant_subscription_id,
            gatewaySubscriptionId: subPayload.merchant_order_id,
            status: "pending",
          },
        });

        // Save on the order too so webhook can trace it
        await prisma.digigoldOrder.update({
          where: { id: order.id },
          data: {
            phonepe_merchant_subscription_id:
              subPayload.merchant_subscription_id,
            phonepe_merchant_order_id: subPayload.merchant_order_id,
          },
        });

        paymentData = {
          payment_method: 3,
          gateway: "PhonePe",
          // Same shape the app already uses for one-time PhonePe SDK payments
          phonepe_payload_data: {
            orderId: subPayload.order_id,
            merchantId: subPayload.merchantId,
            token: subPayload.token,
            paymentEnvironment: subPayload.paymentEnvironment,
            expireAt: subPayload.expireAt,
            merchantSubscriptionId: subPayload.merchant_subscription_id,
            merchantOrderId: subPayload.merchant_order_id,
            is_autopay: true,
          },
        };
      } else {
        // Standard plan OR non-PhonePe gateway → regular one-time payment
        // load billing details for CCAvenue
        const [payUser, payAddr] = await Promise.all([
          prisma.amigoUsers.findUnique({
            where: { id: Number(user_id) },
            select: { fullName: true, email: true, phoneNumber: true },
          }),
          prisma.amigoUserAddress.findFirst({
            where: { userId: Number(user_id) },
          }),
        ]);

        const clean = (v, max = 100) =>
          String(v ?? "")
            .replace(/[^A-Za-z0-9 ,.\-/]/g, " ")
            .trim()
            .slice(0, max);

        paymentData = await initiatePayment({
          gateway: resolvedGateway,
          orderId: order.orderNo,
          amount: order.totalAmount,
          userId: user_id,
          callbackPath: "/app-save-payment-response",
          extraParams: {
            billing_name: clean(payUser?.fullName, 60) || "Customer",
            billing_email: payUser?.email || "",
            billing_tel: String(payUser?.phoneNumber || "")
              .replace(/\D/g, "")
              .slice(-10),
            billing_address: clean(payAddr?.address) || "NA",
            billing_city: clean(payAddr?.city, 30) || "NA",
            billing_state: clean(payAddr?.state, 30) || "NA",
            billing_zip:
              String(payAddr?.postalCode || "").replace(/\D/g, "") || "000000",
            billing_country: "India",
          },
        });
        // ✅ Cache CCAvenue form HTML
        if (paymentData._formHtml && paymentData._orderId) {
          _ccavenueFormCache.set(paymentData._orderId, paymentData._formHtml);
          setTimeout(
            () => _ccavenueFormCache.delete(paymentData._orderId),
            10 * 60 * 1000,
          );
        }
      }
    }

    try {
      await giveSaveReferralBonuses({ userId: order.userId, order });
    } catch (bonusErr) {
      console.error("[SAVE REF BONUS]", bonusErr);
    }
    const { _formHtml, _orderId, ...safePaymentData } = paymentData;
    // ── Response ──────────────────────────────────────────────────
    return res.status(200).json({
      status: true,
      success: true,
      message: "Order created",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        base_amount: parseFloat(baseAmount).toFixed(2),
        gst_amount: gstPercent,
        extra_charges: extraChargesTotal.toFixed(2),
        bonus_discount: totalBonusDiscount.toFixed(2),
        tax_free: taxFreeApplied,
        total_amount: parseFloat(totalAmount).toFixed(2),
        gold_grams: finalWeight.toFixed(4),
        gold_rate: effectiveRate.toFixed(2),
        input_type,
        quick_payment_method,
        payment_gateway: resolvedGateway,
        is_manual: isManual,
        ...(plan && {
          plan_id: plan.id,
          plan_name: plan.planName,
          plan_type: plan.planType,
        }),
        ...(isSip && {
          is_sip: true,
          sip_subscription_id: sipSub.id,
          sip_frequency: plan.sipFrequency,
          sip_total_installments: String(totalInstallments),
          sip_installment_no: "1",
          sip_next_due_date: nextDueDate?.toISOString().split("T")[0],
        }),
        ...safePaymentData,
      },
    });
  } catch (err) {
    console.error("[savings-create-order]", err);
    return res
      .status(200)
      .json({ status: false, success: false, message: err.message });
  }
})


const CC_STATIC = {                    
  merchantId: 4470494,
  accessCode: "AVLZ97NI02CG20ZLGC",
  workingKey: "5ED411134A6FC85AA4DC99BE72B16DDA",
  paymentUrl:
    "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction",
};


router.post("/app-save-create-order-test", requireAppUserAuth, async (req, res) => {
  const fail = (message, extra = {}) =>
    res.status(200).json({ status: true, success: false, message, ...extra });

  try {
    const {
      user_id,
      plan_id,
      type: metal_type,
      amount,
      weight,
      gold,
      karat,
      purity: rawPurity,
    } = req.body;

    if (!user_id || !metal_type) return fail("Required fields missing");

    const resolvedWeight = weight || gold || null;
    const rawKarat = karat || rawPurity || "24K";
    const isSilver = metal_type.toLowerCase() === "silver";

    const silverPurityMap = {
      pure_silver: "PureSilver",
      puresilver: "PureSilver",
      "pure silver": "PureSilver",
      999: "999",
      sterling: "Sterling",
      sterling925: "Sterling",
      925: "Sterling",
    };
    const purity = isSilver
      ? silverPurityMap[String(rawKarat).toLowerCase()] || "Pure Silver"
      : rawKarat;

    const input_type = amount && Number(amount) > 0 ? "rupees" : "grams";
    if (input_type === "grams" && !resolvedWeight)
      return fail("Weight is required");

    // ── Plan (standard plans only) ──
    let plan = null;
    if (plan_id) {
      const planSelect = {
        id: true,
        planName: true,
        metalType: true,
        planType: true,
        amountFrom: true,
        amountTo: true,
        weightFrom: true,
        weightTo: true,
      };
      plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: planSelect,
      });
      if (!plan || plan.metalType.toLowerCase() !== metal_type.toLowerCase()) {
        plan = await prisma.plan.findFirst({
          where: { metalType: metal_type.toLowerCase(), status: "published" },
          orderBy: { id: "asc" },
          select: planSelect,
        });
      }
      if (!plan) return fail("No active plan found for this metal type");
      if (plan.planType === "subscription")
        return fail("CCAvenue does not support subscription (SIP) plans");

      if (input_type === "rupees") {
        const a = Number(amount),
          min = Number(plan.amountFrom || 0),
          max = Number(plan.amountTo || 0);
        if (min > 0 && a < min) return fail(`Minimum order amount is ₹${min}`);
        if (max > 0 && a > max) return fail(`Maximum order amount is ₹${max}`);
      } else {
        const w = Number(resolvedWeight),
          min = Number(plan.weightFrom || 0),
          max = Number(plan.weightTo || 0);
        if (min > 0 && w < min) return fail(`Minimum order weight is ${min}g`);
        if (max > 0 && w > max) return fail(`Maximum order weight is ${max}g`);
      }
    }

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed)
      return res.status(200).json({
        status: false,
        success: false,
        message: paymentWindow.message,
      });

    // ── Rates, purity lock ──
    let mcxRates;
    try {
      mcxRates = await getMcxRates();
    } catch {
      return fail("Unable to fetch live rates");
    }

    const baseRate = isSilver ? mcxRates.silver : mcxRates.gold["24K"];

    const firstPaidOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId: Number(user_id),
        metalType: metal_type.toUpperCase(),
        orderType: { in: ["save", "sip"] },
        paymentStatus: { in: ["success", "paid"] },
      },
      orderBy: { createdAt: "asc" },
      select: { caratType: true },
    });
    const lockedPurity = firstPaidOrder?.caratType || purity || "24K";

    const purityMap = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
      999: 1,
      Sterling: 0.925,
    };
    const effectiveRate = isSilver
      ? baseRate
      : baseRate * (purityMap[lockedPurity] || 1);

    // ── Charges / amounts ──
    const charges = await prisma.amigoMetalOtherCharges.findFirst();
    const gstPercent = charges ? Number(charges.metalTax) : 3;

    let baseAmount, finalWeight, totalAmount;
    if (input_type === "rupees") {
      const entered = Number(amount);
      baseAmount = entered / (1 + gstPercent / 100);
      finalWeight = baseAmount / effectiveRate;
      totalAmount = entered;
    } else {
      finalWeight = Number(resolvedWeight);
      baseAmount = finalWeight * effectiveRate;
      totalAmount = baseAmount * (1 + gstPercent / 100);
    }

    // Save charges are now a Post Payment Adjustment (deducted after payment).
    let extraChargesTotal = 0;

    // ── Bonus offers ──
    const activeOffers = await prisma.amigoDigiOrderExtraBonusSettings.findMany(
      {
        where: {
          status: { in: ["active", "Active"] },
          OR: [
            { metalType: metal_type.toLowerCase() },
            { metalType: metal_type },
            { metalType: "both" },
            { metalType: null },
          ],
        },
      },
    );
    let totalBonusDiscount = 0;
    let taxFreeApplied = false;
    for (const offer of activeOffers) {
      if (offer.fromDate && offer.toDate) {
        const from = new Date(offer.fromDate);
        const to = new Date(offer.toDate);
        to.setHours(23, 59, 59, 999);
        if (new Date() < from || new Date() > to) continue;
      }
      if (baseAmount < Number(offer.minimumOrderAmount || 0)) continue;
      if (offer.taxFree == 1 || offer.taxFree === true) {
        taxFreeApplied = true;
        continue;
      }
      const b = Number(offer.bonusAmount || 0);
      if (b > 0) totalBonusDiscount += b;
    }

    const gstAmount = taxFreeApplied
      ? 0
      : parseFloat(((baseAmount * gstPercent) / 100).toFixed(2));
if (input_type === "rupees") {
  if (taxFreeApplied)
    totalAmount = baseAmount + extraChargesTotal;
  else if (extraChargesTotal)
    totalAmount = baseAmount + gstAmount + extraChargesTotal;
} else {
  totalAmount = baseAmount + gstAmount + extraChargesTotal;
}
    totalAmount = Number(totalAmount.toFixed(2));

    // ── KYC ──
    const kycCheck = await checkKycRequirement(prisma, {
      userId: user_id,
      restrictionType: isSilver ? "SAVE_SILVER" : "SAVE_GOLD",
      orderAmount: totalAmount,
    });
    if (!kycCheck.allowed)
      return fail(kycCheck.message, {
        kyc_required: true,
        missing_kyc: kycCheck.missing,
      });

    // ── Create order ──
    const orderNo = await generateOrderNo("SAVE", prisma, metal_type);
    const order = await prisma.digigoldOrder.create({
      data: {
        userId: Number(user_id),
        orderNo,
        orderType: "save",
        metalType: metal_type.toUpperCase(),
        caratType: lockedPurity,
        goldRate: effectiveRate,
        goldGrams: finalWeight,
        amount: baseAmount,
        gst: gstAmount,
        totalAmount,
        paymentType: "CCAvenue",
        paymentStatus: "pending",
        gatewayName: "CCAvenue",
        orderStatus: "unpaid",
        orderDate: new Date(),
        ...(plan && { planId: plan.id, planName: plan.planName }),
      },
    });

    // ── Billing details ──
    const [u, addr] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: Number(user_id) },
        select: { fullName: true, email: true, phoneNumber: true },
      }),
      prisma.amigoUserAddress.findFirst({ where: { userId: Number(user_id) } }),
    ]);

    const lettersOnly = (v, max) =>
      String(v ?? "")
        .replace(/[^A-Za-z ]/g, "")
        .trim()
        .slice(0, max);
    const addressSafe = (v, max) =>
      String(v ?? "")
        .replace(/[^A-Za-z0-9#,()/.\- ]/g, "")
        .trim()
        .slice(0, max);
    const emailOk = /^[A-Za-z0-9._@]+$/.test(u?.email || "");

    const billing = Object.fromEntries(
      Object.entries({
        billingName: lettersOnly(u?.fullName, 60) || "Customer",
        billingAddress: addressSafe(addr?.address, 150) || "NA",
        billingCity: lettersOnly(addr?.city, 30) || "NA",
        billingState: lettersOnly(addr?.state, 30) || "NA",
        billingZip:
          String(addr?.postalCode || "")
            .replace(/[^A-Za-z0-9]/g, "")
            .slice(0, 15) || "000000",
        billingCountry: "India",
        billingTel: String(u?.phoneNumber || "")
          .replace(/\D/g, "")
          .slice(-10),
        billingEmail: emailOk ? String(u.email).slice(0, 70) : "",
      }).filter(([, v]) => v !== ""),
    );

    // ── CCAvenue request (doc format) ──
    const amountStr = totalAmount.toFixed(2);
    const plain = JSON.stringify({
      amount: "__AMOUNT__",
      callbackUrl:
        "https://www.dhandigi.dhandigigold.com/api/app-save-payment-response",
      orderId: String(order.orderNo),
      regId: CC_STATIC.merchantId,
      currency: "INR",
      tId: "",
      subAccountId: "",
      merchantParam1: String(user_id),
      merchantParam2: String(order.orderNo),
      merchantParam3: "",
      merchantParam4: "",
      merchantParam5: "",
      ...billing,
    }).replace('"__AMOUNT__"', amountStr);

    const encRequest = ccEncrypt(plain, CC_STATIC.workingKey);

    const formHtml = `
<html><body>
  <p>Redirecting to payment gateway...</p>
  <form id="f" method="post" action="${CC_STATIC.paymentUrl}">
    <input type="hidden" name="encRequest" value="${encRequest}">
    <input type="hidden" name="access_code" value="${CC_STATIC.accessCode}">
  </form>
  <script>document.getElementById("f").submit();</script>
</body></html>`;

    _ccavenueFormCache.set(order.orderNo, formHtml);
    setTimeout(() => _ccavenueFormCache.delete(order.orderNo), 10 * 60 * 1000);

    // ── Response ──
    return res.status(200).json({
      status: true,
      success: true,
      message: "Order created",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        base_amount: baseAmount.toFixed(2),
        gst_amount: gstAmount.toFixed(2),
        extra_charges: extraChargesTotal.toFixed(2),
        bonus_discount: totalBonusDiscount.toFixed(2),
        tax_free: taxFreeApplied,
        total_amount: amountStr,
        gold_grams: finalWeight.toFixed(4),
        gold_rate: effectiveRate.toFixed(2),
        input_type,
        quick_payment_method: 2,
        payment_gateway: "CCAvenue",
        is_manual: false,
        ...(plan && {
          plan_id: plan.id,
          plan_name: plan.planName,
          plan_type: plan.planType,
        }),
        gateway: "CCAvenue",
        payment_method: 2,
        payload_data: {
          status: true,
          status_message: "Payment request created",
          order_id: order.orderNo,
          payment_url: `https://www.dhandigi.dhandigigold.com/api/ccavenue-initiate?order_id=${order.orderNo}`,
          paymentEnvironment: "production",
        },
        phonepe_payload_data: {},
        sdkpayload: {
          accessCode: CC_STATIC.accessCode,
          encRequest,
          paymentEnvironment: "production",
          encryptionMode: "aes128",
        },
      },
    });
  } catch (err) {
    console.error("[savings-create-order-test]", err);
    return res
      .status(200)
      .json({ status: false, success: false, message: err.message });
  }
});

// GET: serves the auto-submit form (open this in a browser or WebView)
router.get("/app-save-create-order-test-form", (req, res) => {
  const html = _ccTestForms.get(req.query.order_id);
  if (!html) return res.status(404).send("Form expired or not found");
  res.set("Content-Type", "text/html").send(html);
});

// POST: CCAvenue callback, shows the decrypted response, changes nothing in the DB

router.post("/app-save-create-order-test-callback", requireAppUserAuth, (req, res) => {
  try {
    const encResp = req.body.encResponse || req.body.encResp;
    if (!encResp)
      return res
        .status(400)
        .json({ message: "Missing encResp", body: req.body });

    const decrypted = ccDecrypt(encResp, CC_TEST.workingKey);
    let parsed;
    try {
      parsed = JSON.parse(decrypted);
    } catch {
      parsed = fromQS(decrypted);
    } // falls back to query string

    console.log("[cc-test] callback:", parsed);
    return res.json({ status: true, response: parsed });
  } catch (err) {
    console.error("[cc-test callback]", err);
    return res.status(500).json({ status: false, message: err.message });
  }
});

const PAID_STATES = ["success", "paid", "completed", "approved"];
const isPaidState = (s) => PAID_STATES.includes(String(s || "").toLowerCase().trim());

/* ── 1. Confirm one order with CCAvenue ──────────────────────────────────── */
async function confirmCcavenueOrder(orderNo) {
  const order = await prisma.digigoldOrder.findFirst({
    where: { orderNo: String(orderNo) },
  });
  if (!order) return { found: false, state: "NOT_FOUND", orderNo };
  if (isPaidState(order.paymentStatus)) {
    return { found: true, state: "COMPLETED", orderNo, source: "db" };
  }

  const r = await fetchCcavenueStatus(order.orderNo); // CCAvenue Order Status Tracker
  const st = String(r.order_status || "").toLowerCase();
  console.log("[cc-confirm]", order.orderNo, st, r.order_amt);

  if (["successful", "shipped", "success"].includes(st)) {
    const amountOk = Math.abs(Number(r.order_amt) - Number(order.totalAmount)) <= 0.01;
    if (!amountOk) {
      console.error("[cc-confirm] AMOUNT MISMATCH", order.orderNo, r.order_amt, order.totalAmount);
      return { found: true, state: "AMOUNT_MISMATCH", orderNo, source: "ccavenue" };
    }
    const claimed = await markSaveOrderPaid(order, {
      trackingId: r.reference_no || "",
      bankRefNo: r.order_bank_ref_no || "",
      paymentMode: r.payment_mode || "CCAvenue",
      gatewayResponse: JSON.stringify(r),
    });
    // markSaveOrderPaid sends the customer notification when it flips the order
    void claimed;
    return { found: true, state: "COMPLETED", orderNo, source: "ccavenue" };
  }

  if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
    await prisma.digigoldOrder.updateMany({
      where: { id: order.id, paymentStatus: "pending" },
      data: { paymentStatus: "failed", orderStatus: "failed", updatedAt: new Date() },
    });
    return { found: true, state: "FAILED", orderNo, source: "ccavenue" };
  }

  return { found: true, state: "PENDING", orderNo, source: "ccavenue" };
}

/* ── 2. Confirm one order with PhonePe ───────────────────────────────────── */
async function confirmPhonePeOrder(orderNo) {
  const order = await prisma.digigoldOrder.findFirst({
    where: { orderNo: String(orderNo) },
  });
  if (!order) return { found: false, state: "NOT_FOUND", orderNo };
  if (isPaidState(order.paymentStatus)) {
    return { found: true, state: "COMPLETED", orderNo, source: "db" };
  }

  const { client } = await getPhonePeClient();
  const pp = await client.getOrderStatus(String(order.orderNo));
  const state = String(pp?.state || "").toUpperCase();
  console.log("[pp-confirm]", order.orderNo, state);

  if (state === "COMPLETED") {
    // PhonePe amounts are in paise
    const paise = Number(pp?.amount);
    if (Number.isFinite(paise) && Math.abs(paise / 100 - Number(order.totalAmount)) > 0.01) {
      console.error("[pp-confirm] AMOUNT MISMATCH", order.orderNo, paise / 100, order.totalAmount);
      return { found: true, state: "AMOUNT_MISMATCH", orderNo, source: "phonepe" };
    }
    const pd = pp?.paymentDetails?.[0] || {};
    const claimed = await markSaveOrderPaid(order, {
      trackingId: pd.transactionId || pp?.orderId || "",
      bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
      paymentMode: pd.paymentMode || "PhonePe",
      gatewayResponse: JSON.stringify(pp),
    });
    // markSaveOrderPaid sends the customer notification when it flips the order
    void claimed;
    return { found: true, state: "COMPLETED", orderNo, source: "phonepe" };
  }

  if (state === "FAILED") {
    await prisma.digigoldOrder.updateMany({
      where: { id: order.id, paymentStatus: "pending" },
      data: { paymentStatus: "failed", orderStatus: "failed", updatedAt: new Date() },
    });
    return { found: true, state: "FAILED", orderNo, source: "phonepe" };
  }

  return { found: true, state: "PENDING", orderNo, source: "phonepe" };
}

/* ── 3. CCAvenue hook ────────────────────────────────────────────────────── */
// URL: https://www.dhandigi.dhandigigold.com/api/app-ccavenue-payment-hook
// Accepts { encResp } (CCAvenue response) or { orderNo } (our own order number).
router.post("/app-ccavenue-payment-hook", async (req, res) => {
  try {
    let orderNo = req.body?.order_id || req.body?.order_no || req.body?.orderNo || "";

    // If CCAvenue sent the encrypted response, the order id inside it wins.
    const encResp = req.body?.encResp || req.body?.encResponse;
    if (encResp) {
      try {
        const { workingKey } = await getCCavenueKeys();
        const dec = ccDecrypt(encResp, workingKey).trim();
        const p = dec.startsWith("{") ? JSON.parse(dec) : fromQS(dec);
        orderNo = p.order_id || p.orderId || orderNo;
      } catch (e) {
        console.error("[cc-hook] decrypt failed:", e.message);
      }
    }

    if (!orderNo) {
      return res.status(400).json({ success: false, message: "order number missing" });
    }

    const result = await confirmCcavenueOrder(orderNo);
    return res.status(200).json({ success: result.state === "COMPLETED", ...result });
  } catch (err) {
    console.error("[cc-hook]", err);
    return res.status(500).json({ success: false, message: "retry" });
  }
});

/* ── 4. PhonePe hook: HMAC signature check (your dashboard type is HMAC) ──── */
// Same method parseCallback already uses: HMAC-SHA256 (hex) of the RAW body with
// the webhook secret stored in your DB, compared with the x-verify header.
// Default = WARN ONLY, because the status-API re-check is what protects the
// credit. Set PHONEPE_WH_ENFORCE=1 in .env once your logs show "[pp-hmac] OK"
// on real webhooks, and it will reject bad signatures with 401.
async function verifyPhonePeWebhookAuth(req) {
  try {
    const { webhookSecret } = await getPhonePeClient();
    if (!webhookSecret) return true;
    const raw = req.rawBody || JSON.stringify(req.body);
    const computed = crypto.createHmac("sha256", webhookSecret).update(raw).digest("hex");
    const got = String(req.headers["x-verify"] || "").trim().toLowerCase();
    const ok = got.length === computed.length &&
      crypto.timingSafeEqual(Buffer.from(got), Buffer.from(computed));
    if (ok) {
      console.log("[pp-hmac] OK");
      return true;
    }
    console.warn("[pp-hmac] MISMATCH. header names:", Object.keys(req.headers).join(","),
      "| rawBody present:", !!req.rawBody);
    return process.env.PHONEPE_WH_ENFORCE !== "1";
  } catch (e) {
    console.error("[pp-hmac] error:", e.message);
    return true;
  }
}

/* ── 5. Reconciliation job: finds paid-but-not-credited orders ───────────── */
// Runs every 2 minutes. Looks at pending one-time orders from the last 24h
// (older than 90s so it does not race the normal callback) and asks the
// gateway for the real status. Safe to run on several servers at once.
let _reconRunning = false;
async function reconcilePendingGatewayOrders() {
  if (_reconRunning) return { skipped: true, message: "Previous run still in progress" };
  _reconRunning = true;
  const summary = { checked: 0, completed: 0, failed: 0, pending: 0, errors: 0 };
  try {
    const now = Date.now();
    const rows = await prisma.digigoldOrder.findMany({
      where: {
        paymentStatus: "pending",
        orderDate: {
          gte: new Date(now - 24 * 60 * 60 * 1000),
          lte: new Date(now - 90 * 1000),
        },
        AND: [
          // orderType is a required column in the Prisma schema, so it can't be filtered with null
          { orderType: { not: "sip" } },
          {
            OR: [
              { gatewayName: { contains: "avenue", mode: "insensitive" } },
              { gatewayName: { contains: "phonepe", mode: "insensitive" } },
            ],
          },
        ],
      },
      orderBy: { id: "asc" },
      take: 50,
    });

    for (const o of rows) {
      summary.checked++;
      try {
        const isPP = String(o.gatewayName || "").toLowerCase().includes("phonepe");
        const r = isPP
          ? await confirmPhonePeOrder(o.orderNo)
          : await confirmCcavenueOrder(o.orderNo);
        if (r.state === "COMPLETED") summary.completed++;
        else if (r.state === "FAILED") summary.failed++;
        else summary.pending++;
      } catch (e) {
        summary.errors++;
        console.error("[reconcile]", o.orderNo, e.message);
      }
    }
    if (summary.checked) console.log("[reconcile]", JSON.stringify(summary));
    if (!summary.checked) return { skipped: true, message: "No pending gateway orders" };
    // cronManager marks a run PARTIAL when result.failed > 0, so "failed" = processing errors.
    // Orders the gateway reported as failed payments are counted as paymentFailed.
    return {
      checked: summary.checked,
      completed: summary.completed,
      paymentFailed: summary.failed,
      pending: summary.pending,
      failed: summary.errors,
    };
  } catch (e) {
    console.error("[reconcile] job error:", e.message);
    throw e;
  } finally {
    _reconRunning = false;
  }
}

// Scheduled from cron/registerCrons.js ("gateway-order-reconcile", every 2 minutes)

router.post("/app-save-payment-response",  async (req, res) => {
  try {
    console.log("[save-payment-response] body:", JSON.stringify(req.body)); // ← ADD
    const cb = await parseCallback(req);
    console.log("[save-payment-response] parsed cb:", cb); // ← ADD
    const isCC = cb.gateway === "CCAvenue";
    const done = (code, body) =>
      isCC
        ? res.redirect(
          303,
          `https://www.dhandigigold.com/payment-status?status=${body.success ? "success" : "failed"}&order=${cb.orderNo}`,
        )
        : res.status(code).json(body);
    const order = await prisma.digigoldOrder.findFirst({
      where: { orderNo: cb.orderNo },
    });
    if (!order)
      return done(404, { success: false, message: "Order not found" });

    if (order.paymentStatus === "success") {
      return done(200, { status: true, success: true, message: "Already processed" });
    }

    // ── Failed ─────────────────────────────────────────────────────────────────
    if (cb.paymentStatus !== "success") {
      await prisma.digigoldOrder.update({
        where: { id: order.id },
        data: {
          paymentStatus: "failed",
          orderStatus: "failed",
          gatewayResponse: cb.gatewayResponse,
          updatedAt: new Date(),
        },
      });
      await recordDigiOrderEvent({
        order,
        activityType: "DIGIGOLD_ORDER_PAYMENT_FAILED",
        purpose: "DIGIGOLD_ORDER_PAYMENT_FAILED",
        status: "failed",
      });
      return res
        .status(200)
        .json({ status: true, success: false, message: "Payment failed" });
    }

    const orderTypeLabel = order.orderType === "sip" ? "sip" : "save";

    if (
      isCC &&
      Math.abs(Number(cb.rawParams.amount) - Number(order.totalAmount)) > 0.01
    ) {
      return done(200, { status: true, success: false, message: "Amount mismatch" });
    }

    await markSaveOrderPaid(order, {
      trackingId: cb.trackingId,
      bankRefNo: cb.bankRefNo,
      paymentMode: cb.paymentMode,
      gatewayResponse: cb.gatewayResponse,
    });

    const updatedWallet = await prisma.digiWalletTransaction.aggregate({
      where: { userId: order.userId, metalType: order.metalType },
      _sum: { goldGrams: true },
    });
    const newBalance = Number(updatedWallet._sum.goldGrams || 0);

    if (isCC) return done(200, { success: true });

    return res.status(200).json({
      status: true,
      success: true,
      message: "Payment successful. Savings updated.",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        order_type: orderTypeLabel,
        tracking_id: cb.trackingId,
        bank_ref_no: cb.bankRefNo,
        payment_mode: cb.paymentMode,
        metal_type: order.metalType,
        gold_grams: Number(order.goldGrams).toFixed(4),
        wallet_balance: newBalance.toFixed(4),
        ...(order.orderType === "sip" && {
          sip_installment_no: order.sipInstallmentNo,
          sip_total_installments: order.sipTotalInstallments,
        }),
      },
    });
  } catch (err) {
    console.error("[savings-payment-response]", err);
    const orderNo = req.body?.orderNo;
    if (req.body?.encResp || req.body?.encResponse) {
      return res.redirect(
        303,
        `https://www.dhandigigold.com/payment-status?status=pending&order=${encodeURIComponent(orderNo || "")}`,
      );
    }
    return res.status(500).json({ status: false, success: false, message: err.message });
  }
});

router.post("/app-phonepe-payment-status-hook", async (req, res) => {
  if (!(await verifyPhonePeWebhookAuth(req))) {
    return res.status(401).json({ success: false });
  }
  console.log("[phonepe-webhook] hit, event:", req.body?.event);

  try {
    const event = req.body?.event || "";
    console.log("[webhook] event type:", event);

    // Autopay setup events arrive as checkout.setup.order.* or checkout.order.*
    // (same name as one-time payments), so tell them apart by paymentFlow.type.
    const _wp = req.body?.payload || req.body || {};
    const _flowType = _wp?.paymentFlow?.type || "";
    const _state = String(_wp?.state || "").toUpperCase();
    const isSetupEvent =
      _flowType === "SUBSCRIPTION_CHECKOUT_SETUP" ||
      _flowType === "SUBSCRIPTION_SETUP" ||
      event.startsWith("checkout.setup.order.") ||
      event.startsWith("subscription.setup.order.");
    const setupCompleted =
      isSetupEvent && (event.endsWith(".completed") || _state === "COMPLETED");
    const setupFailed =
      isSetupEvent &&
      !setupCompleted &&
      (event.endsWith(".failed") || _state === "FAILED");

    // NOTE: your PhonePe webhook uses HMAC. Instead of depending on its header,
    // every autopay event below is re-checked with PhonePe's status API before we
    // change anything, so a fake webhook call cannot credit gold or cancel a SIP.

    // ══════════════════════════════════════════════════════════════════════
    // SUBSCRIPTION SETUP COMPLETED — user approved UPI mandate
    // ══════════════════════════════════════════════════════════════════════
    if (setupCompleted) {
      const subId =
        _wp.paymentFlow?.merchantSubscriptionId ||
        _wp.subscriptionDetails?.merchantSubscriptionId ||
        _wp.merchantSubscriptionId ||
        "";
      const merchantOrderId = _wp.merchantOrderId || "";

      // Don't trust the webhook alone: confirm with PhonePe before crediting gold
      const check = merchantOrderId
        ? await verifySetupOrderCompleted(merchantOrderId)
        : { ok: false };
      console.log(
        "[webhook] setup status API result:",
        merchantOrderId,
        check.state,
        JSON.stringify(check.data),
      );
      if (!check.ok) {
        console.error(
          "[webhook] setup not confirmed by status API:",
          merchantOrderId,
          JSON.stringify(check.data),
        );
        return res
          .status(200)
          .json({ success: false, message: "Setup not confirmed" });
      }

      // ── Chit autopay mandate? (same webhook, different module) ──
      const chitSetupOrder =
        (await findChitOrderByPm("merchantOrderId", merchantOrderId)) ||
        (await findChitOrderByPm("merchantSubscriptionId", subId));
      if (chitSetupOrder) {
        const pd =
          _wp.paymentDetails?.[0] || check.data?.paymentDetails?.[0] || {};
        await activateChitAutopayJoin(chitSetupOrder.id, {
          transactionId: pd.transactionId || "",
          bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
          paymentMode: pd.paymentMode || "PhonePe",
          rawBody: req.body,
        });
        return res
          .status(200)
          .json({ success: true, message: "Chit mandate activated" });
      }

      if (subId) {
        await prisma.digigoldSipSubscription.updateMany({
          where: { mandateId: subId },
          data: { status: "active" },
        });
        console.log("[webhook] Mandate activated for subId:", subId);
      }

      // First installment is charged at setup, so credit it now
      const firstOrder = await prisma.digigoldOrder.findFirst({
        where: { phonepe_merchant_order_id: merchantOrderId },
      });

      if (firstOrder && firstOrder.paymentStatus !== "success") {
        const pd =
          _wp.paymentDetails?.[0] || check.data?.paymentDetails?.[0] || {};
        await markSipOrderPaid(firstOrder, {
          transactionId: pd.transactionId || "",
          bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
          paymentMode: pd.paymentMode || "PhonePe",
          merchantOrderId,
          rawBody: req.body,
        });
      }

      return res
        .status(200)
        .json({ success: true, message: "Mandate activated" });
    }

    // ══════════════════════════════════════════════════════════════════════
    // SUBSCRIPTION SETUP FAILED
    // ══════════════════════════════════════════════════════════════════════
    if (setupFailed) {
      const subId =
        _wp.paymentFlow?.merchantSubscriptionId ||
        _wp.subscriptionDetails?.merchantSubscriptionId ||
        _wp.merchantSubscriptionId ||
        "";
      const merchantOrderId = _wp.merchantOrderId || "";

      // confirm with PhonePe that this setup really failed
      const chk = merchantOrderId
        ? await verifySetupOrderCompleted(merchantOrderId)
        : { state: "" };
      if (chk.state !== "FAILED") {
        return res
          .status(200)
          .json({ success: true, message: "Ignored (not failed at PhonePe)" });
      }

      const chitFailedOrder =
        (await findChitOrderByPm("merchantOrderId", merchantOrderId)) ||
        (await findChitOrderByPm("merchantSubscriptionId", subId));
      if (chitFailedOrder) {
        if (chitFailedOrder.status === "pending") {
          await patchChitPaymentMode(chitFailedOrder.id, {
            subscriptionStatus: "failed",
          });
        }
        return res
          .status(200)
          .json({ success: true, message: "Chit mandate setup failed recorded" });
      }

      if (subId) {
        await prisma.digigoldSipSubscription.updateMany({
          where: { mandateId: subId },
          data: { status: "failed" },
        });
      }
      if (merchantOrderId) {
        await prisma.digigoldOrder.updateMany({
          where: {
            phonepe_merchant_order_id: merchantOrderId,
            paymentStatus: { not: "success" },
          },
          data: {
            paymentStatus: "failed",
            orderStatus: "failed",
            gatewayResponse: JSON.stringify(req.body),
            updatedAt: new Date(),
          },
        });
      }

      return res
        .status(200)
        .json({ success: true, message: "Mandate setup failed recorded" });
    }

    // ══════════════════════════════════════════════════════════════════════
    // SUBSCRIPTION STATE CHANGES (user paused / cancelled / revoked in their UPI app)
    // ══════════════════════════════════════════════════════════════════════
    if (
      event === "subscription.cancelled" ||
      event === "subscription.revoked" ||
      event === "subscription.paused" ||
      event === "subscription.unpaused"
    ) {
      const subId = _wp.merchantSubscriptionId || "";
      if (subId) {
        // ask PhonePe for the real state
        const st = await phonepeSubApi(
          "GET",
          `/checkout/v2/subscriptions/${subId}/status`,
        );
        const apiState = String(st.data?.state || "").toUpperCase();
        const map = {
          ACTIVE: "active",
          PAUSED: "paused",
          CANCELLED: "cancelled",
          REVOKED: "revoked",
          EXPIRED: "expired",
          FAILED: "failed",
        };
        const newStatus = map[apiState];

        const chitStateOrder = newStatus
          ? await findChitOrderByPm("merchantSubscriptionId", subId)
          : null;
        if (chitStateOrder) {
          await applyChitSubscriptionState(chitStateOrder, newStatus);
          return res
            .status(200)
            .json({ success: true, message: "Chit subscription state recorded" });
        }

        const sub = newStatus
          ? await prisma.digigoldSipSubscription.findFirst({
            where: { mandateId: subId },
          })
          : null;
        if (sub) {
          const ended = ["cancelled", "revoked", "expired", "failed"].includes(
            newStatus,
          );
          await prisma.digigoldSipSubscription.update({
            where: { id: sub.id },
            data: {
              status: newStatus,
              ...(ended ? { nextDueDate: null } : {}),
            },
          });
          if (ended) {
            await prisma.digigoldOrder.updateMany({
              where: {
                sipSubscriptionDbId: sub.id,
                paymentStatus: "pending",
                orderStatus: "unpaid",
              },
              data: { orderStatus: "cancelled" },
            });
          }
        }
      }
      return res
        .status(200)
        .json({ success: true, message: "Subscription state recorded" });
    }

    if (
      event === "subscription.notification.completed" ||
      event === "subscription.notification.failed"
    ) {
      console.log("[webhook] notification event:", event, _wp.merchantOrderId);
      return res
        .status(200)
        .json({ success: true, message: "Notification recorded" });
    }

    // ══════════════════════════════════════════════════════════════════════
    // SUBSCRIPTION AUTO-DEBIT — recurring payment fired by PhonePe
    // ══════════════════════════════════════════════════════════════════════
    if (
      event === "subscription.redemption.order.completed" ||
      event === "subscription.redemption.transaction.completed" ||
      event === "subscription.redemption.order.failed" ||
      event === "subscription.redemption.order.cancelled"
    ) {
      const payload = req.body.payload || req.body;
      const merchantOrderId = payload.merchantOrderId || payload.orderId || "";
      const state = (payload.state || "").toUpperCase();
      const transactionId =
        payload.transactionId ||
        payload.paymentDetails?.[0]?.transactionId ||
        "";
      const bankRefNo =
        payload.paymentDetails?.[0]?.bankReferenceNumber ||
        payload.bankRefNo ||
        "";
      const paymentMode = payload.paymentDetails?.[0]?.paymentMode || "PhonePe";

      const isSuccess =
        event === "subscription.redemption.order.completed" ||
        event === "subscription.redemption.transaction.completed" ||
        state === "COMPLETED";

      console.log(
        "[webhook] SIP debit merchantOrderId:",
        merchantOrderId,
        "isSuccess:",
        isSuccess,
      );

      // ── Chit instalment debit ──
      if (String(merchantOrderId).startsWith("CHITDEBIT_")) {
        const chitPayment = await findChitDebitPayment(merchantOrderId);
        if (!chitPayment) {
          console.error("[webhook] chit debit not found:", merchantOrderId);
          return res
            .status(200)
            .json({ success: false, message: "Chit payment not found" });
        }
        if (chitPayment.paymentStatus === 1) {
          return res
            .status(200)
            .json({ success: true, message: "Already processed" });
        }
        const chitVer = await verifyRedemptionOrder(merchantOrderId);
        if (!chitVer.ok) {
          return res
            .status(500)
            .json({ success: false, message: "Could not verify with PhonePe" }); // PhonePe retries
        }
        const outcome = await settleChitDebit(chitPayment, chitVer, req.body);
        return res.status(200).json({
          success: outcome !== "failed",
          message:
            outcome === "success"
              ? "Chit debit processed"
              : outcome === "failed"
                ? "Chit debit failed"
                : "Chit debit still pending",
        });
      }

      // find order by phonepe_merchant_order_id
      const order = await prisma.digigoldOrder.findFirst({
        where: { phonepe_merchant_order_id: merchantOrderId },
      });

      if (!order) {
        console.error(
          "[webhook] SIP order not found for merchantOrderId:",
          merchantOrderId,
        );
        return res
          .status(200)
          .json({ success: false, message: "Order not found" });
      }

      if (order.paymentStatus === "success") {
        return res
          .status(200)
          .json({ success: true, message: "Already processed" });
      }

      // Ask PhonePe for the real result of this debit
      const ver = await verifyRedemptionOrder(merchantOrderId);
      if (!ver.ok) {
        console.error(
          "[webhook] could not verify redemption:",
          merchantOrderId,
          JSON.stringify(ver.data),
        );
        return res
          .status(500)
          .json({ success: false, message: "Could not verify with PhonePe" }); // PhonePe will retry
      }
      console.log(
        "[webhook] redemption status API result:",
        merchantOrderId,
        ver.state,
        JSON.stringify(ver.data),
      );
      const verifiedSuccess = ver.state === "COMPLETED";
      const verifiedFailed = ["FAILED", "CANCELLED"].includes(ver.state);
      if (!verifiedSuccess && !verifiedFailed) {
        return res
          .status(200)
          .json({ success: true, message: "Debit still pending" });
      }

      // ── debit failed/cancelled ─────────────────────────────────────────
      if (!verifiedSuccess) {
        await prisma.digigoldOrder.update({
          where: { id: order.id },
          data: {
            paymentStatus: "failed",
            orderStatus: "failed",
            gatewayResponse: JSON.stringify(req.body),
            updatedAt: new Date(),
          },
        });
        await recordDigiOrderEvent({
          order,
          activityType: "DIGIGOLD_ORDER_PAYMENT_FAILED",
          purpose: "DIGIGOLD_ORDER_PAYMENT_FAILED",
          status: "failed",
        });
        return res
          .status(200)
          .json({ success: false, message: "Debit failed" });
      }

      // ── debit success ──────────────────────────────────────────────────
      await markSipOrderPaid(order, {
        transactionId,
        bankRefNo,
        paymentMode,
        merchantOrderId,
        rawBody: req.body,
      });
      return res
        .status(200)
        .json({ success: true, message: "SIP debit processed" });
    }

    // ══════════════════════════════════════════════════════════════════════
    // REGULAR PHONEPE ORDER — existing logic unchanged
    // ══════════════════════════════════════════════════════════════════════
    const _p = req.body?.payload || req.body || {};
    const _orderNo = _p.merchantOrderId || _p.orderId || req.body?.merchantOrderId || "";
    if (!_orderNo) {
      return res.status(200).json({ success: false, message: "order id missing" });
    }
    const result = await confirmPhonePeOrder(_orderNo);
    return res.status(200).json({ success: result.state === "COMPLETED", ...result });
  } catch (err) {
    console.error("[phonepe-webhook]", err);
     return res.status(500).json({ status: false, message: "retry" });
  }
});

router.get("/app-phonepe-check-status/:orderNo", requireAppUserAuth, async (req, res) => {
  try {
    const { orderNo } = req.params;

    // First check your own DB
    const order = await prisma.digigoldOrder.findFirst({ where: { orderNo } });

    if (!order) {
      return res
        .status(200)
        .json({ status: false, success: false, message: "Order not found" });
    }

    // If already success/failed in DB, return immediately
    if (order.paymentStatus === "success" || order.paymentStatus === "failed") {
      return res.status(200).json({
        status: true,
        success: true,
        data: {
          state: order.paymentStatus === "success" ? "COMPLETED" : "FAILED",
          orderNo: order.orderNo,
          orderId: order.id,
          metalType: order.metalType,
          goldGrams: Number(order.goldGrams).toFixed(4),
          totalAmount: String(order.totalAmount),
          source: "db",
        },
      });
    }

    // Still pending — ask PhonePe directly
       const r = await confirmPhonePeOrder(orderNo);
    const fresh = await prisma.digigoldOrder.findFirst({ where: { orderNo } });
    return res.status(200).json({
      status: true,
      success: true,
      data: {
        state: r.state,
        orderNo,
        orderId: fresh?.id,
        metalType: fresh?.metalType,
        goldGrams: Number(fresh?.goldGrams || 0).toFixed(4),
        totalAmount: String(fresh?.totalAmount),
        source: r.source,
      },
    });
  } catch (err) {
    console.error("[phonepe-check-status]", err);
    return res
      .status(500)
      .json({ status: false, success: false, message: err.message });
  }
});

// ── Pawn broking payment status (dues + force close) ──────────────────
// GET /app-pawn-broking-check-status/:orderNo
// orderNo = payment_order_id returned by pay-due / force-close (PWNDUE... or PWNCLS...)
router.get("/app-pawn-broking-check-status/:orderNo", requireAppUserAuth, async (req, res) => {
  try {
    const { orderNo } = req.params;
    const userId = Number(req.user?.id || req.query?.user_id || 0);

    const notFound = () =>
      res.status(200).json({ status: false, success: false, message: "Order not found" });

    if (!userId || !orderNo) return notFound();

    const rows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { paymentOrderId: orderNo },
    });
    if (!rows.length) return notFound();

    // Ownership: the loans for these rows must belong to this user
    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.loanId))] }, userId },
      select: { id: true },
    });
    if (loans.length === 0) return notFound();

    const expected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const loanId = rows[0].loanId;

    const reply = (state, source) =>
      res.status(200).json({
        status: true,
        success: true,
        data: {
          state, // COMPLETED | PENDING | FAILED
          orderNo,
          orderId: rows[0].id,
          loanId,
          totalAmount: expected.toFixed(2),
          source,
        },
      });

    // Already paid in our DB
    if (rows.every((r) => Number(r.paymentStatus) === 1)) {
      return reply("COMPLETED", "db");
    }

    // Still pending: ask the gateway, never trust the app
    const gateway = String(rows[0].paymentMode || rows[0].paymentGatewayType || "").toLowerCase();

    if (gateway.includes("phonepe")) {
      const { client } = await getPhonePeClient();
      const pp = await client.getOrderStatus(orderNo);
      const state = String(pp.state || "").toUpperCase();

      if (state === "COMPLETED") {
        const paidAmt = Number(pp.amount) / 100;
        if (Number.isFinite(paidAmt) && Math.abs(paidAmt - expected) > 0.01) {
          console.error("[pawn-check] phonepe amount mismatch", orderNo, paidAmt, expected);
          return reply("FAILED", "phonepe");
        }
        await markPawnDuesPaid(orderNo, { trackingId: pp.orderId || orderNo, mode: "PhonePe" });
        return reply("COMPLETED", "phonepe");
      }
      if (state === "FAILED") {
        await releasePawnDues(orderNo);
        return reply("FAILED", "phonepe");
      }
      return reply("PENDING", "phonepe");
    }

    if (gateway.includes("ccavenue") || gateway.includes("avenue")) {
      const r = await fetchCcavenueStatus(orderNo);
      const st = String(r.order_status || "").toLowerCase();

      if (["successful", "shipped", "success"].includes(st)) {
        if (Math.abs(Number(r.order_amt) - expected) > 0.01) {
          console.error("[pawn-check] cc amount mismatch", orderNo, r.order_amt, expected);
          return reply("FAILED", "ccavenue");
        }
        await markPawnDuesPaid(orderNo, { trackingId: r.reference_no || orderNo, mode: "CCAvenue" });
        return reply("COMPLETED", "ccavenue");
      }
      if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
        await releasePawnDues(orderNo);
        return reply("FAILED", "ccavenue");
      }
      return reply("PENDING", "ccavenue");
    }

    return reply("PENDING", "db");
  } catch (err) {
    console.error("[pawn-broking-check-status]", err);
    return res.status(500).json({ status: false, success: false, message: err.message });
  }
});

router.get("/app-ccavenue-check-status/:orderNo", requireAppUserAuth, async (req, res) => {
  try {
    const { orderNo } = req.params;
    let order = await prisma.digigoldOrder.findFirst({ where: { orderNo } });
    if (!order) {
      return res.status(200).json({ status: false, success: false, message: "Order not found" });
    }

    const PAID = ["success", "paid", "completed", "approved"];
    let s = String(order.paymentStatus || "").toLowerCase().trim();
    let source = "db";

    if (!PAID.includes(s) && s !== "failed") {
      try {
        const r = await fetchCcavenueStatus(orderNo);
        const st = String(r.order_status || "").toLowerCase();
        source = "ccavenue";
        console.log("[cc-status-api]", orderNo, r);

        if (["successful", "shipped", "success"].includes(st)) {
          const amountOk =
            Math.abs(Number(r.order_amt) - Number(order.totalAmount)) <= 0.01;
          if (amountOk) {
            await markSaveOrderPaid(order, {
              trackingId: r.reference_no || "",
              bankRefNo: r.order_bank_ref_no || "",
              paymentMode: r.payment_mode || "CCAvenue",
              gatewayResponse: JSON.stringify(r),
            });
            s = "success";
          } else {
            console.error("[cc-status-api] amount mismatch", orderNo, r.order_amt, order.totalAmount);
          }
        } else if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
          await prisma.digigoldOrder.updateMany({
            where: { id: order.id, paymentStatus: "pending" },
            data: { paymentStatus: "failed", orderStatus: "failed", updatedAt: new Date() },
          });
          s = "failed";
        }
        // anything else stays PENDING
      } catch (e) {
        console.error("[cc-status-api] error:", e.message); // never break the poll
      }
    }

    const state = PAID.includes(s) ? "COMPLETED" : s === "failed" ? "FAILED" : "PENDING";
    order = await prisma.digigoldOrder.findFirst({ where: { orderNo } });

    return res.status(200).json({
      status: true,
      success: true,
      data: {
        state,
        orderNo: order.orderNo,
        orderId: order.id,
        metalType: order.metalType,
        goldGrams: Number(order.goldGrams).toFixed(4),
        totalAmount: String(order.totalAmount),
        source,
      },
    });
  } catch (err) {
    console.error("[ccavenue-check-status]", err);
    return res.status(500).json({ status: false, success: false, message: err.message });
  }
});

router.get("/app-phonepe-redirect", requireAppUserAuth, async (req, res) => {
  try {
    const orderId = req.query.orderId || req.query.merchantOrderId || "";

    if (!orderId) {
      return res.redirect(
        "https://www.dhandigigold.com/payment-status?status=failed",
      );
    }

    // Check status from PhonePe
    const { client } = await getPhonePeClient();
    const ppResponse = await client.getOrderStatus(orderId);
    const state = (ppResponse.state || "").toUpperCase();

    if (state === "COMPLETED") {
      return res.redirect(
        `https://www.dhandigigold.com/payment-status?status=success&order=${orderId}`,
      );
    } else if (state === "FAILED") {
      return res.redirect(
        `https://www.dhandigigold.com/payment-status?status=failed&order=${orderId}`,
      );
    } else {
      return res.redirect(
        `https://www.dhandigigold.com/payment-status?status=pending&order=${orderId}`,
      );
    }
  } catch (err) {
    console.error("[phonepe-redirect]", err);
    return res.redirect(
      "https://www.dhandigigold.com/payment-status?status=error",
    );
  }
});

// ── TEST ROUTE: Trigger Order Success & Notification Manually ──────────
router.post("/app-test-trigger-notification", async (req, res) => {
  try {
    const { user_id, order_id } = req.body;

    if (!user_id || !order_id) {
      return res.status(400).json({ text: "Error", message: "user_id and order_id are required." });
    }

    const cleanUserId = Number(user_id);
    const orderIdNumber = Number(order_id);

    // 1. Find the order in the database
    let order = await prisma.digigoldOrder.findFirst({
      where: {
        userId: cleanUserId,
        OR: [
          ...(Number.isInteger(orderIdNumber) ? [{ id: orderIdNumber }] : []),
          { orderNo: String(order_id) },
        ],
      },
    });

    if (!order) {
      return res.status(404).json({ text: "Error", message: "Order not found." });
    }

    const txnId = `TEST_TXN_${Date.now()}`;
    const paymentMode = "TestGateway";

    // 2. Mark order as paid in the database directly
    await prisma.digigoldOrder.update({
      where: { id: order.id },
      data: {
        paymentStatus: "success",
        orderStatus: "paid",
        txnId,
        updatedAt: new Date(),
      },
    });

    const paidOrder = await prisma.digigoldOrder.findUnique({
      where: { id: order.id },
    });

    // 3. Fetch Customer Details
    const customer = await prisma.amigoUsers.findUnique({
      where: { id: order.userId },
    });

    let subscription = null;
    if (paidOrder.orderType === "sip" && paidOrder.sipSubscriptionDbId) {
      subscription = await prisma.digigoldSipSubscription.findUnique({
        where: { id: paidOrder.sipSubscriptionDbId },
      });
    }

    const metal = String(paidOrder.metalType || "gold").toLowerCase();
    const isSip = paidOrder.orderType === "sip";
    const type = isSip
      ? metal === "gold" ? "digigold_sip_order" : "digisilver_sip_order"
      : metal === "gold" ? "digigold_standard_order" : "digisilver_standard_order";

    let totalGrams = Number(paidOrder.goldGrams) || 0; // fallback
    try {
      const totals = await getWalletTotals(prisma, paidOrder.userId);
      totalGrams = metal === "silver" ? totals.silver.grams : totals.gold.grams;
      console.log("Total Grams test: ", totalGrams);
    } catch (totalsErr) {
      console.error("[Test Notification] getWalletTotals failed:", totalsErr.message);
    }  


    // 4. Generate Invoice PDF
    let invoicePdf = null;
    try {
      invoicePdf = await generateInvoicePdf({
        type,
        data: {
          customerName: customer?.fullName || "",
          customerId: customer?.customerId || customer?.id || "",
          phoneNumber: customer?.phoneNumber || "",
          email: customer?.email || "",
          address: customer?.address || "",
          orderNo: paidOrder.orderNo || "",
          orderDate: paidOrder.createdAt,
          paymentStatus: paidOrder.paymentStatus,
          txnId: paidOrder.txnId || "",
          planName: paidOrder.planName || subscription?.planName || "",
          metalType: paidOrder.metalType || "",
          caratType: paidOrder.caratType || "",
          goldRate: paidOrder.goldRate,
          goldGrams: paidOrder.goldGrams,
          amount: paidOrder.amount,
          gst: paidOrder.gst,
          totalAmount: paidOrder.totalAmount,
          paymentType: paymentMode,
        },
      });
    } catch (invoiceErr) {
      console.error("[Test Notification] Invoice PDF generation failed:", invoiceErr.message);
    }

    // 5. Trigger the WhatsApp / Push Notification Function
    try {
      await sendOrderPaidNotification({
        paidOrder,
        customer,
        subscription,
        invoicePdf,
        paymentMode,
        totalGrams,
        source: { test: true },
      });
      console.log("[Test Notification] Notification function executed successfully.");
    } catch (notifyErr) {
      console.error("[Test Notification] Notification dispatch failed:", notifyErr.message);
    }

    return res.status(200).json({
      text: "Success",
      message: "Test notification triggered successfully without gateway ID.",
      data: {
        order_no: paidOrder.orderNo,
        customer_phone: customer?.phoneNumber,
        invoice_attached: !!invoicePdf,
      },
    });
  } catch (err) {
    console.error("[Test Notification Error]:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-user-order-payment-status", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      order_id,
      transaction_id,
      gateway,
      device_diagnostics_info = {},
    } = req.body || {};

    if (!user_id)
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    if (!order_id)
      return res
        .status(400)
        .json({ text: "Error", message: "order_id is required." });

    const cleanUserId = Number(user_id);
    const orderIdNumber = Number(order_id);

    // ── 1. Find order ─────────────────────────────────────────
    let order = await prisma.digigoldOrder.findFirst({
      where: {
        userId: cleanUserId,
        OR: [
          ...(Number.isInteger(orderIdNumber) ? [{ id: orderIdNumber }] : []),
          { orderNo: String(order_id) },
        ],
      },
    });

    if (!order && transaction_id) {
      order = await prisma.digigoldOrder.findFirst({
        where: { userId: cleanUserId, txnId: String(transaction_id) },
      });
    }

    console.log("Order: ", order);

    if (!order) {
      return res.status(404).json({
        text: "Error",
        message: "Order not found.",
        payment_status: 0,
        data: null,
      });
    }

    // ── 2. Already paid ───────────────────────────────────────
    const SUCCESS_STATUSES = ["paid", "success", "completed", "approved"];
    const alreadyPaid = SUCCESS_STATUSES.includes(
      String(order.paymentStatus ?? "")
        .toLowerCase()
        .trim(),
    );

    if (alreadyPaid) {
      return res.status(200).json({
        text: "Success",
        message: "Payment received successfully.",
        payment_status: 1,
        data: await buildPaymentSuccessData(order),
      });
    }

    // ── 2b. Already failed ────────────────────────────────────
    if (
      String(order.paymentStatus || "")
        .toLowerCase()
        .trim() === "failed"
    ) {
      return res.status(200).json({
        text: "Error",
        message: "Payment failed.",
        payment_status: 0,
        data: {
          order_id: String(order.orderNo),
          order_status: "failed",
          ...(order.orderType === "sip" && { order_type: "sip" }),
          ...(await buildPaymentFailureData(order)),
        },
      });
    }

    // ── 3. Bank transfer ──────────────────────────────────────
    const BANK_TRANSFER_TYPES = [
      "bank_transfer",
      "bank transfer",
      "Bank transfer",
      "Bank Transfer",
      "manual",
      "cash",
    ];
    const isBankTransfer = BANK_TRANSFER_TYPES.includes(
      order.paymentType || "",
    );

    if (isBankTransfer) {
      return res.status(200).json({
        text: "Success",
        message:
          "Your payment is under review. Gold will be credited after admin approval.",
        payment_status: 0,
        data: {
          total_save_gold: "0",
          total_save_amount: "0",
          order_id: String(order.orderNo),
          order_status: order.paymentStatus,
          order_type: "bank_transfer",
          subscription_id: order.sipSubscriptionDbId
            ? String(order.sipSubscriptionDbId)
            : null,
        },
      });
    }

    // ── 4. PhonePe — check status from PhonePe directly ──────
    const isPhonePe =
      (order.gatewayName || "").toLowerCase().includes("phonepe") ||
      (gateway || "").toLowerCase().includes("phonepe");

      console.log("Phone pe: ", isPhonePe);

    if (isPhonePe) {
      try {
        // ── SIP orders: verify with PhonePe's autopay APIs, then record ──
        if (order.orderType === "sip") {
          let sipOrder = order;
          const mId = order.phonepe_merchant_order_id;

          // Installment not sent to PhonePe yet (the hourly job hasn't notified it)
          if (!mId && order.paymentStatus !== "success") {
            return res.status(200).json({
              text: "Success",
              message: "Payment pending.",
              payment_status: 0,
              data: {
                order_id: String(order.orderNo),
                order_type: "sip",
                order_status: "pending",
                subscription_id: order.sipSubscriptionDbId
                  ? String(order.sipSubscriptionDbId)
                  : null,
              },
            });
          }

          if (mId && order.paymentStatus !== "success") {
            const ver = mId.startsWith("SIPDEBIT_")
              ? await verifyRedemptionOrder(mId)
              : await verifySetupOrderCompleted(mId);

            console.log("[payment-status] SIP verify:", mId, ver.state);

            if (ver.state === "COMPLETED") {
              const pd = ver.data?.paymentDetails?.[0] || {};
              await markSipOrderPaid(order, {
                transactionId: pd.transactionId || "",
                bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
                paymentMode: pd.paymentMode || "PhonePe",
                merchantOrderId: mId,
                rawBody: ver.data,
              });
              if (order.sipSubscriptionDbId) {
                await prisma.digigoldSipSubscription.updateMany({
                  where: {
                    id: order.sipSubscriptionDbId,
                    status: { in: ["pending", "cancelled", "canceled", "revoked"] },
                  },
                  data: { status: "active" },
                });
              }
            } else if (ver.state === "FAILED" && !mId.startsWith("SIPDEBIT_")) {
              // Setup debit failed at PhonePe.
              // NOTE: SIPDEBIT_ (recurring) failures are intentionally left
              // pending so the retry job can handle them.
              await prisma.digigoldOrder.updateMany({
                where: { id: order.id, paymentStatus: { not: "success" } },
                data: {
                  paymentStatus: "failed",
                  orderStatus: "failed",
                  updatedAt: new Date(),
                },
              });
            }

            sipOrder = await prisma.digigoldOrder.findUnique({
              where: { id: order.id },
            });
          }

          const paid = sipOrder?.paymentStatus === "success";
          const failed = sipOrder?.paymentStatus === "failed";
          const successData = paid
            ? await buildPaymentSuccessData(sipOrder)
            : null;
          const failureData = failed
            ? await buildPaymentFailureData(sipOrder)
            : null;

          return res.status(200).json({
            text: failed ? "Error" : "Success",
            message: paid
              ? "Payment received successfully."
              : failed
                ? "Payment failed."
                : "Payment pending.",
            payment_status: paid ? 1 : 0,
            data: {
              order_id: String(order.orderNo),
              order_type: "sip",
              order_status: paid ? "paid" : failed ? "failed" : "pending",
              subscription_id: order.sipSubscriptionDbId
                ? String(order.sipSubscriptionDbId)
                : null,
              ...(successData || {}),
              ...(failureData || {}),
            },
          });
        }

        // ── Regular PhonePe payment order ─────────────────────────────────────
        const { client } = await getPhonePeClient();
        const ppResponse = await client.getOrderStatus(order.orderNo);
        const state = (ppResponse.state || "").toUpperCase();

        console.log(
          "[payment-status] PhonePe state:",
          state,
          "for order:",
          order.orderNo,
        );

        if (state === "COMPLETED") {
          const orderTypeLabel = order.orderType === "sip" ? "sip" : "save";

          // ── Extract from PhonePe response ─────────────────────────
          const paymentDetail = ppResponse.paymentDetails?.[0];
          const txnId = paymentDetail?.transactionId || order.orderNo;
          const gatewayOrderId =
            ppResponse.orderId || order.gatewayOrderId || order.orderNo;
          const utr = paymentDetail?.rail?.utr || null;
          const upiTxnId = paymentDetail?.rail?.upiTransactionId || null;
          const vpa = paymentDetail?.rail?.vpa || null;
          const paymentMode = paymentDetail?.paymentMode || null;
          // PhonePe sends paise → convert to rupees
          const paidAmount = (ppResponse.amount || 0) / 100;

          const testAccount = await getTestAccount(order.userId);

     const testAccountValue = testAccount?.isActive === true && testAccount?.transaction === true ? "test" : "false";

          await applySavePostPaymentAdjustment(order, {
            paymentMode,
            gatewayResponse: ppResponse,
          });

          const txResult = await prisma.$transaction(async (tx) => {
            // ── Update order (only ONE request can flip it to success) ──
            const claimed = await tx.digigoldOrder.updateMany({
              where: {
                id: order.id,
                paymentStatus: { notIn: SUCCESS_STATUSES },
              },
              data: {
                paymentStatus: "success",
                orderStatus: "paid",
                txnId,
                gatewayOrderId,
                gatewayResponse: JSON.stringify(ppResponse),
                updatedAt: new Date(),
              },
            });

            if (claimed.count === 0) return { alreadyProcessed: true };

            console.log(
              `[PAYMENT] Sub ${order.sipSubscriptionDbId} PAID | ` +
              `Order: ${order.orderNo} | ` +
              `TxnId: ${txnId} | ` +
              `Amount: ₹${paidAmount} | ` +
              `Grams: ${order.goldGrams} | ` +
              `UTR: ${utr || "N/A"} | ` +
              `VPA: ${vpa || "N/A"}`,
            );

            // ── DigiTransaction ────────────────────────────────────
            await tx.digiTransaction.create({
              data: {
                orderId: order.id,
                userId: order.userId,
                orderNo: order.orderNo,
                metalType: order.metalType,
                orderType: orderTypeLabel,
                amount: order.amount,
                gst: order.gst,
                totalAmount: order.totalAmount ?? order.amount,
                goldRate: order.goldRate,
                goldGrams: order.goldGrams,
                paymentType: paymentMode || order.gatewayName,
                paymentStatus: "success",
                txnId,
                gatewayName: order.gatewayName,
                notes: [
                  `GatewayOrderId: ${gatewayOrderId}`,
                  `TxnId: ${txnId}`,
                  utr ? `UTR: ${utr}` : null,
                  upiTxnId ? `UPI TxnId: ${upiTxnId}` : null,
                  vpa ? `VPA: ${vpa}` : null,
                ]
                  .filter(Boolean)
                  .join(" | "),
                ...(order.orderType === "sip" && {
                  sipInstNo: order.sipInstallmentNo,
                }),
              },
            });

            // ── Wallet balance ─────────────────────────────────────
            const walletAgg = await tx.digiWalletTransaction.aggregate({
              where: { userId: order.userId, metalType: order.metalType },
              _sum: { goldGrams: true, amount: true },
            });
            const newGramBalance =
              Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

            // ── Guard duplicate (transactionId is @unique) ─────────
            const existingWalletTxn = await tx.digiWalletTransaction.findUnique(
              {
                where: { transactionId: txnId },
              },
            );

            if (!existingWalletTxn) {
              await tx.digiWalletTransaction.create({
                data: {
                  userId: order.userId,
                  metalType: order.metalType,
                  txnType: "wallet_amount",
                  creditType: "credit",
                  amount: order.walletCreditAmount ?? order.amount,
                  goldGrams: order.goldGrams,
                  goldRate: order.goldRate,
                  balanceAfter: newGramBalance,
                  interestBaseAfter: newGramBalance,
                  orderType: orderTypeLabel,
                  refOrderId: order.id,
                  transactionId: txnId,
                  testAccount: testAccountValue,
                  item:
                    order.orderType === "sip"
                      ? `SIP Installment ${order.sipInstallmentNo}`
                      : "Gold Savings",
                  status: "success",
                  notes: [
                    `Order: ${order.orderNo}`,
                    `GatewayOrderId: ${gatewayOrderId}`,
                    utr ? `UTR: ${utr}` : null,
                    upiTxnId ? `UPI TxnId: ${upiTxnId}` : null,
                    vpa ? `VPA: ${vpa}` : null,
                  ]
                    .filter(Boolean)
                    .join(" | "),
                },
              });

              // ── Update user gold/silver balance (only when wallet row was created) ──
              await tx.amigoUsers.update({
                where: { id: order.userId },
                data:
                  String(order.metalType).toLowerCase() === "silver"
                    ? { silverSavings: newGramBalance }
                    : { goldSavings: newGramBalance },
              });
            }

            // ── SIP subscription counters ──────────────────────────
            if (order.orderType === "sip" && order.sipSubscriptionDbId) {
              const sub = await tx.digigoldSipSubscription.findUnique({
                where: { id: order.sipSubscriptionDbId },
              });
              if (sub) {
                const nextDue = computeNextDue(sub.frequency); // returns a Date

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

            return { alreadyProcessed: false };
          });

if (!txResult.alreadyProcessed) {
  // 1. unlock locked rewards, then send the reward push after the commit
  try {
    const unlocked = await prisma.$transaction(
      (tx) =>
        unlockLockedRewards(tx, {
          userId: order.userId,
          orderAmount: Number(order.totalAmount ?? order.amount), // ← FIXED
          kind: "digigold",
          metal: String(order.metalType).toLowerCase(),
          orderId: order.id,
        }),
      { timeout: 20000 }
    );
    await notifyRewardCredits(unlocked);
  } catch (e) {
    console.error("[rewards] unlock failed:", e.message);
  }

  // 2. contest entry (own transaction, never breaks the payment)
  try {
    const contestResult = await prisma.$transaction(
      (tx) =>
        recordContestEntry(tx, {
          userId: order.userId,
          amount: Number(order.totalAmount ?? order.amount), // ← FIXED
          weight: Number(order.goldGrams),
        }),
      { timeout: 20000 }
    );
    console.log("[contest] entry result:", JSON.stringify(contestResult));
  } catch (e) {
    console.error("[contest] entry failed:", e.message, e.stack); // ← added e.stack
  }

            console.log("========== POST PAYMENT START ==========");
            try {
              console.log("Starting customer lookup...");
              const customer = await prisma.amigoUsers.findUnique({
                where: { id: order.userId },
              });
              console.log("Customer found:", !!customer);

              const paidOrder = {
                ...order,
                paymentStatus: "success",
                orderStatus: "paid",
                txnId,
              };

              const isSip = paidOrder.orderType === "sip";

              let subscription = null;
              if (isSip && paidOrder.sipSubscriptionDbId) {
                subscription = await prisma.digigoldSipSubscription.findUnique({
                  where: { id: paidOrder.sipSubscriptionDbId },
                });
              }

              const metal = String(paidOrder.metalType || "gold").toLowerCase();

              let totalGrams = Number(paidOrder.goldGrams) || 0;

              try{
                const totals = await getWalletTotals(prisma, paidOrder.userId);
                totalGrams = metal === "silver" ? totals.silver.grams : totals.gold.grams;
                console.log("Total Grams: ", totalGrams);
              } catch (err) {
                console.error("getWalletTotals failed:", err.message);
              }

              const type = (isSip && metal === "gold") ? "digigold_sip_order" : (isSip && metal === "silver") ? "digisilver_sip_order" : (!isSip && metal === "gold") ? "digigold_standard_order" : "digisilver_standard_order"

              // ── 1. Invoice PDF ─────────────────────────────────
              let invoicePdf = null;

              try {
                invoicePdf = await generateInvoicePdf({
                  type,
                  data: {
                    customerName: customer?.fullName || "",
                    customerId: customer?.customerId || customer?.id || "",
                    phoneNumber: customer?.phoneNumber || "",
                    email: customer?.email || "",
                    address: customer?.address || "",

                    orderNo: paidOrder.orderNo || "",
                    orderDate: paidOrder.createdAt,
                    paymentStatus: paidOrder.paymentStatus,
                    txnId: paidOrder.txnId || "",

                    planName:
                      paidOrder.planName || subscription?.planName || "",
                    metalType: paidOrder.metalType || "",
                    caratType: paidOrder.caratType || "",
                    goldRate: paidOrder.goldRate,
                    goldGrams: paidOrder.goldGrams,
                    amount: paidOrder.amount,
                    gst: paidOrder.gst,
                    totalAmount: paidOrder.totalAmount,
                    paymentType: paymentMode || paidOrder.paymentType || "",

                    // SIP-only fields (ignored by the standard template)
                    ...(isSip &&
                      subscription && {
                      subscriptionId: subscription.id,
                      frequency: subscription.frequency || "",
                      installmentNo: paidOrder.sipInstallmentNo || 1,
                      totalInstallments:
                        paidOrder.sipTotalInstallments ||
                        subscription.totalInstallments ||
                        0,
                      startDate: subscription.startDate,
                      nextDueDate: subscription.nextDueDate,
                    }),
                  },
                });

                console.log(
                  "Payment invoice generated:",
                  Buffer.isBuffer(invoicePdf),
                  Buffer.isBuffer(invoicePdf) ? invoicePdf.length : null,
                );
              } catch (invoiceErr) {
                console.error(
                  "Payment invoice generation failed:",
                  invoiceErr.message,
                );
                console.error(invoiceErr.stack);
                invoicePdf = null;
              }

              // ── 2. User activity ───────────────────────────────
              try {
                await createUserActivity({
                  activityType: isSip
                    ? "digigold_sip_installment_paid"
                    : "digigold_order_payment_success",
                  userId: Number(paidOrder.userId),
                  orderId: Number(paidOrder.id),
                  source: device_diagnostics_info,
                });
              } catch (activityErr) {
                console.error("Payment activity failed:", activityErr.message);
              }

              // ── 3. Notifications ───────────────────────────────
              try {
                await sendOrderPaidNotification({
                  paidOrder,
                  customer,
                  subscription,
                  invoicePdf,
                  paymentMode,
                  totalGrams,
                  source: device_diagnostics_info,
                });
              } catch (notifyErr) {
                console.error(
                  "Payment notification failed:",
                  notifyErr.message,
                );
              }
            } catch (postErr) {
              // Never let post-payment tasks break the API response
              console.error("Post-payment tasks failed:", postErr.message);
            }
          }

          // ── Final response ─────────────────────────────────────
          return res.status(200).json({
            text: "Success",
            message: "Payment received successfully.",
            payment_status: 1,
            data: await buildPaymentSuccessData(order, { txnId, paymentMode }),
          });
        }

        if (state === "FAILED") {
          const failedClaim = await prisma.digigoldOrder.updateMany({
            where: {
              id: order.id,
              paymentStatus: {
                notIn: [...SUCCESS_STATUSES, "failed"],
              },
            },
            data: {
              paymentStatus: "failed",
              orderStatus: "failed",
              updatedAt: new Date(),
            },
          });

          if (failedClaim.count > 0) {
            try {
              const customer = await prisma.amigoUsers.findUnique({
                where: { id: order.userId },
              });

              const isSip = order.orderType === "sip";

              // ── User activity ──────────────────────────────────
              try {
                await createUserActivity({
                  activityType: isSip
                    ? "digigold_sip_payment_failed"
                    : "digigold_order_payment_failed",
                  userId: Number(order.userId),
                  orderId: Number(order.id),
                  source: device_diagnostics_info,
                });
              } catch (activityErr) {
                console.error(
                  "Payment failed activity error:",
                  activityErr.message,
                );
              }

              // ── Push (failed) ──────────────────────────────────
              await sendNotification({
                message_type: "push",
                purpose: "payment_failed",
                userId: Number(order.userId),
                values: {
                  NAME: customer?.fullName || "",
                  CUSTOMER_ID: customer?.customerId || customer?.id || "",
                  MOBILE_NUMBER: customer?.phoneNumber || "",
                  ORDER_NO: order.orderNo || "",
                  AMOUNT: String(order.amount ?? ""),
                  TOTAL_AMOUNT: String(order.totalAmount ?? ""),
                  METAL: order.metalType || "",
                  PAYMENT_STATUS: "failed",
                },
                data: {
                  orderId: String(order.id),
                  orderNo: String(order.orderNo),
                  type: isSip
                    ? "DIGIGOLD_SIP_PAYMENT_FAILED"
                    : "DIGIGOLD_ORDER_PAYMENT_FAILED",
                },
                applicationType: "customer_application",
                source: device_diagnostics_info,
              });
            } catch (failErr) {
              // Never let this break the API response
              console.error(
                "Payment failed notification error:",
                failErr.message,
              );
            }
          }

          return res.status(200).json({
            text: "Error",
            message: "Payment failed.",
            payment_status: 0,
            data: {
              order_id: String(order.orderNo),
              order_status: "failed",
              ...(await buildPaymentFailureData(order)),
            },
          });
        }

        // ── PENDING ────────────────────────────────────────────
        return res.status(200).json({
          text: "Success",
          message: "Payment pending.",
          payment_status: 0,
          data: { order_id: String(order.orderNo), order_status: "pending" },
        });
      } catch (ppErr) {
        console.error("[payment-status] PhonePe check failed:", ppErr.message);
        return res.status(200).json({
          text: "Error",
          message: ppErr.message,
          payment_status: 0,
          data: { order_id: String(order.orderNo) },
        });
      }
    }

    // ── 4b. CCAvenue — verify with CCAvenue directly ──────────
    const isCCAvenue =
      (order.gatewayName || "").toLowerCase().includes("avenue") ||
      (gateway || "").toLowerCase().includes("avenue");

    if (isCCAvenue) {
      const pendingRes = () =>
        res.status(200).json({
          text: "Success",
          message: "Payment pending.",
          payment_status: 0,
          data: { order_id: String(order.orderNo), order_status: "pending" },
        });

      try {
        const r = await fetchCcavenueStatus(order.orderNo);
        const st = String(r.order_status || "").toLowerCase();
        console.log("[payment-status] CCAvenue:", order.orderNo, r);

        if (["successful", "shipped", "success"].includes(st)) {
          if (Math.abs(Number(r.order_amt) - Number(order.totalAmount)) > 0.01) {
            console.error("[payment-status] CC amount mismatch", order.orderNo, r.order_amt, order.totalAmount);
            return pendingRes();
          }
          await markSaveOrderPaid(order, {
            trackingId: r.reference_no || "",
            bankRefNo: r.order_bank_ref_no || "",
            paymentMode: r.payment_mode || "CCAvenue",
            gatewayResponse: JSON.stringify(r),
          });
          const fresh = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
          return res.status(200).json({
            text: "Success",
            message: "Payment received successfully.",
            payment_status: 1,
            data: await buildPaymentSuccessData(fresh),
          });
        }

        if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
          await prisma.digigoldOrder.updateMany({
            where: { id: order.id, paymentStatus: "pending" },
            data: { paymentStatus: "failed", orderStatus: "failed", updatedAt: new Date() },
          });
          const fresh = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
          return res.status(200).json({
            text: "Error",
            message: "Payment failed.",
            payment_status: 0,
            data: {
              order_id: String(order.orderNo),
              order_status: "failed",
              ...(await buildPaymentFailureData(fresh)),
            },
          });
        }

        return pendingRes(); // CCAvenue has no final result yet
      } catch (e) {
        console.error("[payment-status] CCAvenue check failed:", e.message);
        return pendingRes(); // keep the app polling; don't show failure on an API error
      }
    }

    // ── 5. Non-PhonePe gateways ───────────────────────────────
    if (
      !["pending", null, undefined, ""].includes(order.paymentStatus) ||
      !transaction_id ||
      String(transaction_id).trim() === ""
    ) {
      return res.status(200).json({
        text: "Error",
        message: "Payment not completed.",
        payment_status: 0,
        data: {
          total_save_gold: "0",
          total_save_amount: "0",
          order_id: String(order.orderNo),
          subscription_id: order.sipSubscriptionDbId
            ? String(order.sipSubscriptionDbId)
            : null,
        },
      });
    }

    // ── 6. Fallback: pending with a transaction_id (never hang) ──
    return res.status(200).json({
      text: "Success",
      message: "Payment pending.",
      payment_status: 0,
      data: { order_id: String(order.orderNo), order_status: "pending" },
    });
  } catch (err) {
    console.error("app-user-order-payment-status error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

const CHIT_RECURRING_FREQS = ["daily", "weekly", "monthly"];
const CHIT_MAX_DEBIT_ATTEMPTS = 3;

const chitParseJson = (value) => {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value) || {};
    } catch {
      return {};
    }
  }
  return typeof value === "object" ? value : {};
};

const chitDateStr = (d) => new Date(d).toISOString().slice(0, 10);
const chitNowStr = (d = new Date()) =>
  d.toISOString().slice(0, 19).replace("T", " ");

const chitAddFreq = (date, freq, n = 1) => {
  const d = new Date(date);
  if (freq === "daily") {
    d.setDate(d.getDate() + n);
    return d;
  }
  if (freq === "weekly") {
    d.setDate(d.getDate() + 7 * n);
    return d;
  }
  return addMonths(d, n); // monthly
};

// "automatic" | "manual" | null (not sent / not understood)
const chitToMethod = (value) => {
  if (value === undefined || value === null) return null;
  const v = String(value).toLowerCase().trim();
  if (["automatic", "auto", "autopay", "true", "1", "yes"].includes(v))
    return "automatic";
  if (["manual", "false", "0", "no"].includes(v)) return "manual";
  return null;
};

// Decide manual / automatic from what the app sent + what the plan allows.
// planRule is the plan's per-frequency "paymentMethod": all | automatic | manual
function resolveChitPaymentMethod({ requested, planRule, freq }) {
  const canAuto = CHIT_RECURRING_FREQS.includes(freq);
  const wanted = chitToMethod(requested);
  const rule = ["automatic", "manual"].includes(planRule) ? planRule : "all";

  if (rule === "automatic") {
    if (!canAuto) return { error: "Autopay is not available for this plan." };
    if (wanted === "manual")
      return { error: "This plan supports Autopay only." };
    return { method: "automatic" };
  }
  if (rule === "manual") {
    if (wanted === "automatic")
      return { error: "This plan supports manual payment only." };
    return { method: "manual" };
  }
  if (wanted === "automatic") {
    if (!canAuto)
      return {
        error: "Autopay is available only for daily, weekly or monthly plans.",
      };
    return { method: "automatic" };
  }
  return { method: "manual" }; // "all" and nothing chosen -> usual payment
}

async function getChitRateForPlan(plan) {
  const metalType = plan?.metalType?.toLowerCase() || "gold";
  const purityNum = parseInt(String(plan?.purity || "22"), 10);
  const latest = await prisma.amigoGoldRateHistory.findFirst({
    orderBy: { id: "desc" },
  });
  const rateMap = {
    22: Number(latest?.twentytwo || 0),
    24: Number(latest?.twentyfour || 0),
    18: Number(latest?.eighteen || 0),
  };
  const rate =
    metalType === "silver"
      ? Number(latest?.silver || 0)
      : rateMap[purityNum] || rateMap[22];
  return { rate, metalType, purity: plan?.purity || "22" };
}

async function patchChitPaymentMode(orderId, patch, tx = prisma) {
  const row = await tx.amigoChitOrder.findUnique({
    where: { id: Number(orderId) },
    select: { paymentMode: true },
  });
  const next = { ...chitParseJson(row?.paymentMode), ...patch };
  await tx.amigoChitOrder.update({
    where: { id: Number(orderId) },
    data: { paymentMode: next },
  });
  return next;
}

const findChitOrderByPm = (key, value) =>
  value
    ? prisma.amigoChitOrder.findFirst({
        where: { paymentMode: { path: [key], equals: String(value) } },
      })
    : Promise.resolve(null);

const findChitDebitPayment = (merchantOrderId) =>
  prisma.amigoChitOrdersPayments.findFirst({
    where: {
      otherData: {
        contains: `"phonepeMerchantOrderId":"${merchantOrderId}"`,
      },
    },
  });

// ── Join: the user approved the mandate and the first instalment was charged ──
async function activateChitAutopayJoin(
  chitOrderId,
  { transactionId = "", bankRefNo = "", paymentMode = "PhonePe", rawBody = null } = {},
) {
  const order = await prisma.amigoChitOrder.findUnique({
    where: { id: Number(chitOrderId) },
  });
  if (!order) return { ok: false, reason: "ORDER_NOT_FOUND" };

  const pm = chitParseJson(order.paymentMode);
  if (!pm.autopay) return { ok: false, reason: "NOT_AUTOPAY" };
  if (order.status !== "pending") return { ok: true, already: true };

  const plan = await prisma.amigoChitPlan.findFirst({
    where: { id: order.schemeId },
  });
  const { rate, metalType, purity } = await getChitRateForPlan(plan);
  const paidAmount = Number(pm.instalmentAmount || order.instalmentAmount || 0);
  if (!(paidAmount > 0) || !(rate > 0)) {
    throw new Error("Invalid chit instalment amount or gold rate");
  }

  const grams = parseFloat((paidAmount / rate).toFixed(4));
  const total = Number(pm.totalInstalments || pm.durationPeriod || 0);
  const completed = total > 0 && total <= 1;
  const now = new Date();
  const nowStr = chitNowStr(now);
  const nextDue = completed ? null : chitAddFreq(now, pm.durationType, 1);

  let joinedNow = false;
  await prisma.$transaction(async (tx) => {
    const activation = await tx.amigoChitOrder.updateMany({
      where: { id: order.id, status: "pending" },
      data: {
        status: "active",
        todayRate: rate,
        weight: grams,
        paymentMode: {
          ...pm,
          subscriptionStatus: completed ? "completed" : "active",
          paidInstalments: 1,
          failedAttempts: 0,
          autopayHalted: false,
          nextDueDate: nextDue ? chitDateStr(nextDue) : null,
          lastPaidDate: chitDateStr(now),
          mandateActivatedAt: now.toISOString(),
        },
      },
    });
    if (activation.count === 0) return; // webhook / status API already did it
    joinedNow = true;

    const payment = await tx.amigoChitOrdersPayments.create({
      data: {
        orderId: order.id,
        customerId: String(order.userId),
        instno: 1,
        amount: String(paidAmount),
        goldRate: String(rate),
        goldWeight: String(grams),
        paymentMode: "online",
        paymentGatewayType: "phonepe",
        paymentStatus: 1,
        transactionStatus: "SUCCESS",
        transactionId: transactionId || null,
        phonepeRedemptionStatus: 1,
        source: "app",
        created: nowStr,
        otherData: JSON.stringify({
          schemeId: order.schemeId,
          planName: plan?.planName || "",
          metalType,
          purity,
          paymentOption: "autopay",
          phonepeMerchantOrderId: pm.merchantOrderId || null,
          merchantSubscriptionId: pm.merchantSubscriptionId || null,
          transactionId: transactionId || null,
          bankRefNo: bankRefNo || null,
          gatewayResponse: rawBody,
        }),
      },
    });

    await tx.amigoChitOrdersDueItems.create({
      data: {
        orderId: order.id,
        paymentId: payment.id,
        customerId: order.userId,
        paidDueDate: chitDateStr(now),
        amount: String(paidAmount),
        paidAmount: String(paidAmount),
        balanceAmount: "0",
        payingAmount: String(paidAmount),
        paymentStatus: "paid",
        status: 1,
        created: nowStr,
      },
    });

    await tx.amigoChitTransaction.create({
      data: {
        chitOrderId: order.id,
        paidDate: now,
        dueDate: now,
        time: now,
        amount: paidAmount,
        weight: grams,
        todayRate: rate,
        paymentMethod: "ONE",
        paymentMode: { ...pm, paymentMode, transactionId, bankRefNo },
        collectedBy: String(order.userId),
        salesPerson: order.salesPerson || "app",
      },
    });
  });

  if (joinedNow) {
    prisma.amigoUsers
      .findUnique({
        where: { id: Number(order.userId) },
        select: { fullName: true },
      })
      .then((u) =>
        notifyAdminOrderEvent("CHIT_JOIN", {
          customerName: u?.fullName,
          planName: plan?.planName || "",
          amount: paidAmount,
          passbookNumber: order.passbookNumber,
          chitOrderId: order.id,
        }),
      )
      .catch((e) => console.error("[chit-autopay join web push]", e.message));
  }
  return { ok: true, joinedNow };
}

// ── Recurring debit: tell PhonePe to debit this instalment ──
async function notifyChitDebit(order) {
  const pm = chitParseJson(order.paymentMode);
  const subId = pm.merchantSubscriptionId;
  if (!subId) return { status: "skipped", reason: "NO_SUBSCRIPTION_ID" };

  const total = Number(pm.totalInstalments || 0);
  const instNo = Number(pm.paidInstalments || 0) + 1;
  if (total > 0 && instNo > total)
    return { status: "skipped", reason: "ALL_INSTALMENTS_PAID" };

  // Deterministic id: PhonePe itself rejects a second notify with the same id,
  // so two server instances can never debit the same instalment twice.
  const merchantOrderId = `CHITDEBIT_${order.id}_${instNo}_${Number(pm.failedAttempts || 0)}`;
  if (await findChitDebitPayment(merchantOrderId))
    return { status: "skipped", reason: "ALREADY_CLAIMED", merchantOrderId };

  const amount = Number(pm.instalmentAmount || order.instalmentAmount || 0);
  const amountInPaise = Math.round(amount * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise < 100)
    return { status: "skipped", reason: "INVALID_AMOUNT" };

  // PhonePe: confirm the mandate is ACTIVE before notifying
  const st = await phonepeSubApi("GET", PP_SUB.status(subId));
  const state = String(st.data?.state || "").toUpperCase();
  if (state !== "ACTIVE") {
    if (["CANCELLED", "REVOKED", "FAILED", "EXPIRED"].includes(state)) {
      await applyChitSubscriptionState(order, state.toLowerCase());
    }
    return { status: "skipped", reason: `SUB_${state || "UNKNOWN"}` };
  }

  // Pending payment + due item first, so the webhook can always find them
  const plan = await prisma.amigoChitPlan.findFirst({
    where: { id: order.schemeId },
  });
  const { rate } = await getChitRateForPlan(plan);
  const now = new Date();
  const nowStr = chitNowStr(now);
  const dueDate = pm.nextDueDate || chitDateStr(now);

  const payment = await prisma.amigoChitOrdersPayments.create({
    data: {
      orderId: order.id,
      customerId: String(order.userId),
      instno: instNo,
      amount: String(amount),
      goldRate: String(rate || 0),
      goldWeight: String(rate > 0 ? (amount / rate).toFixed(4) : 0),
      paymentMode: "online",
      paymentGatewayType: "phonepe",
      paymentStatus: 0,
      transactionStatus: "PENDING",
      phonepeRedemptionStatus: 0,
      source: "autopay",
      created: nowStr,
      receiptRefNo: `REC${Date.now()}${order.id}`,
      orderNumber: `ORD${Date.now()}${order.id}`,
      otherData: JSON.stringify({
        gateway: "phonepe",
        paymentOption: "autopay",
        phonepeMerchantOrderId: merchantOrderId,
        merchantSubscriptionId: subId,
        dueDate,
      }),
    },
  });

  const existingDue = await prisma.amigoChitOrdersDueItems.findFirst({
    where: { orderId: order.id, paidDueDate: dueDate },
  });
  let dueItem;
  if (existingDue) {
    dueItem = await prisma.amigoChitOrdersDueItems.update({
      where: { id: existingDue.id },
      data: {
        paymentId: payment.id,
        payingAmount: String(amount),
        paymentStatus: "pending",
      },
    });
  } else {
    dueItem = await prisma.amigoChitOrdersDueItems.create({
      data: {
        orderId: order.id,
        customerId: order.userId,
        paymentId: payment.id,
        paidDueDate: dueDate,
        amount: String(amount),
        paidAmount: "0",
        balanceAmount: String(amount),
        payingAmount: String(amount),
        paymentStatus: "pending",
        status: 0,
        created: nowStr,
      },
    });
  }

  let res;
  try {
    res = await phonepeSubApi("POST", PP_SUB.notify, {
      merchantOrderId,
      amount: amountInPaise,
      expireAt: Date.now() + 3 * 24 * 60 * 60 * 1000,
      paymentFlow: {
        type: "SUBSCRIPTION_REDEMPTION",
        merchantSubscriptionId: subId,
        redemptionRetryStrategy: "STANDARD",
        autoDebit: true,
      },
    });
  } catch (err) {
    res = { ok: false, data: { message: err.message } };
  }

  if (!res.ok || !res.data?.orderId) {
    // PhonePe did not accept it -> remove what we created so the next run retries
    await prisma.amigoChitOrdersPayments
      .delete({ where: { id: payment.id } })
      .catch(() => {});
    if (!existingDue) {
      await prisma.amigoChitOrdersDueItems
        .delete({ where: { id: dueItem.id } })
        .catch(() => {});
    }
    return {
      status: "failed",
      reason: JSON.stringify(res.data || {}).slice(0, 300),
      merchantOrderId,
    };
  }

  await prisma.amigoChitOrdersPayments
    .update({
      where: { id: payment.id },
      data: { transactionId: res.data.orderId },
    })
    .catch((e) => console.error("[chit-job] gateway id save failed:", e.message));

  return { status: "notified", merchantOrderId, gatewayOrderId: res.data.orderId };
}

async function runChitAutopayJob({ triggeredBy = "admin" } = {}) {
  const runId = Date.now().toString(36);
  const tag = `[chit-job:${runId}]`;
  const startedAt = Date.now();
  console.log(`${tag} started by ${triggeredBy} at ${new Date().toISOString()}`);

  const horizon = Date.now() + 24 * 60 * 60 * 1000;

  const candidates = await prisma.amigoChitOrder.findMany({
    where: {
      status: "active",
      paymentMethod: "ONE",
      AND: [
        { paymentMode: { path: ["autopay"], equals: true } },
        { paymentMode: { path: ["subscriptionStatus"], equals: "active" } },
      ],
    },
    orderBy: { id: "asc" },
    take: 500,
  });

  const due = candidates.filter((o) => {
    const pm = chitParseJson(o.paymentMode);
    if (pm.autopayHalted || !pm.nextDueDate) return false;
    const total = Number(pm.totalInstalments || 0);
    if (total > 0 && Number(pm.paidInstalments || 0) >= total) return false;
    return new Date(pm.nextDueDate).getTime() <= horizon;
  });

  const summary = {
    found: due.length,
    notified: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };
  console.log(`${tag} ${due.length} chit instalment(s) due`);

  for (const order of due) {
    let r;
    try {
      r = await notifyChitDebit(order);
    } catch (e) {
      r = { status: "failed", reason: e.message };
    }
    if (r.status === "notified") summary.notified++;
    else if (r.status === "failed") {
      summary.failed++;
      summary.errors.push({ orderId: order.id, message: r.reason });
    } else summary.skipped++;

    console.log(
      `${tag} user=${order.userId} chit=${order.passbookNumber} -> ${r.status.toUpperCase()}` +
        (r.reason ? ` (${r.reason})` : ""),
    );
  }

  summary.durationMs = Date.now() - startedAt;
  console.log(
    `${tag} finished: found=${summary.found} notified=${summary.notified} ` +
      `skipped=${summary.skipped} failed=${summary.failed} in ${summary.durationMs}ms`,
  );
  return summary;
}

// ── Chit payment success: invoice + WhatsApp + email + push ──
// Used for the join payment, dues paid by hand and autopay debits. Never throws.
//   paymentId  the amigoChitOrdersPayments row; when missing, the latest paid one is used
//   isJoin     true for the first payment (invoice type "chit_order")
async function sendChitPaymentNotification({
  chitOrderId,
  paymentId = null,
  amount,
  rate = 0,
  txnId = "",
  isJoin = false,
  source = "app",
}) {
  try {
    const order = await prisma.amigoChitOrder.findUnique({ where: { id: Number(chitOrderId) } });
    if (!order) return;

    const [customer, plan, paidCount, payment] = await Promise.all([
      prisma.amigoUsers.findUnique({
        where: { id: Number(order.userId) },
        select: { id: true, fullName: true, phoneNumber: true, email: true, customerId: true, address: true },
      }),
      prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } }),
      prisma.amigoChitOrdersPayments.count({ where: { orderId: order.id, paymentStatus: 1 } }),
      paymentId
        ? prisma.amigoChitOrdersPayments.findUnique({ where: { id: Number(paymentId) } })
        : prisma.amigoChitOrdersPayments.findFirst({
            where: { orderId: order.id, paymentStatus: 1 },
            orderBy: { id: "desc" },
          }),
    ]);
    if (!customer) return;

    const pm = chitParseJson(order.paymentMode);
    const amt = Number(amount || payment?.amount || 0);
    const r = Number(rate || payment?.goldRate || 0);
    const grams = r > 0 ? Number((amt / r).toFixed(4)) : 0;
    const total = Number(pm.totalInstalments || 0);
    const instNo = Number(payment?.instno || paidCount || 1);
    const receiptNo = payment?.receiptRefNo || payment?.orderNumber || `CHIT-${order.id}-${instNo}`;
    const reference = String(txnId || payment?.transactionId || "");
    const metal = String(plan?.metalType || "gold").toLowerCase() === "silver" ? "Silver" : "Gold";

    const values = {
      NAME: customer.fullName || "Customer",
      AMOUNT: String(amt),
      GRAMS: grams.toFixed(4),
      PASSBOOK_NUMBER: order.passbookNumber || "",
      PLAN_NAME: plan?.planName || "",
      INSTALLMENT_NO: String(instNo),
      TOTAL_INSTALMENTS: total > 0 ? String(total) : "-",
      NEXT_DUE_DATE: pm.nextDueDate ? formatDate(new Date(pm.nextDueDate)) : "-",
      CHIT_ORDER_ID: String(order.id),
      TRANSACTION_ID: reference,
      RECEIPT_NO: receiptNo,
      METAL: metal,
    };

    // Invoice / receipt PDF (a failure never stops the message)
    let invoicePdf = null;
    try {
      invoicePdf = await generateInvoicePdf({
        type: isJoin ? "chit_order" : "chit_due_payment",
        data: {
          customerName: customer.fullName || "",
          customerId: customer.customerId || customer.id || "",
          phoneNumber: customer.phoneNumber || "",
          email: customer.email || "",
          address: customer.address || "",
          orderNo: receiptNo,
          orderDate: new Date(),
          paymentStatus: "success",
          txnId: reference,
          planName: plan?.planName || "",
          metalType: metal,
          caratType: metal === "Silver" ? "" : `${plan?.purity || "22"}K`,
          goldRate: r,
          goldGrams: grams,
          amount: amt,
          gst: 0, // chit instalments carry no GST
          totalAmount: amt,
          paymentType: source === "chit_autopay" ? "PhonePe Autopay" : "Online",
          passbookNumber: order.passbookNumber || "",
          installmentNo: instNo,
          totalInstallments: total,
          nextDueDate: pm.nextDueDate || null,
        },
      });
      if (!Buffer.isBuffer(invoicePdf) || invoicePdf.length === 0) invoicePdf = null;
    } catch (e) {
      console.error("[chit-paid] invoice failed:", e.message);
    }

    // ── Push notification ──
    await sendNotification({
      message_type: "push",
      purpose: isJoin ? "new_chit_order" : "chit_installment_paid",
      userId: Number(order.userId),
      values,
      data: {
        chitOrderId: String(order.id),
        passbookNumber: String(order.passbookNumber || ""),
        paymentId: String(payment?.id || ""),
        type: isJoin ? "CHIT_JOIN_SUCCESS" : "CHIT_PAYMENT_SUCCESS",
      },
      applicationType: "customer_application",
      source,
    }).catch((e) => console.error("[chit-paid] push failed:", e.message));

    // ── WhatsApp / Email / SMS template ──
    await sendNotification({
      message_type: "template",
      purpose: isJoin ? "new_chit_order" : "chit_installment_paid",
      userId: Number(order.userId),
      email: customer.email || undefined,
      mobileNumber: normalizeMobile(customer.phoneNumber),
      values,
      applicationType: "customer_application",
      source,
      attachments: invoicePdf
        ? [{ filename: `Receipt-${receiptNo}.pdf`, content: invoicePdf, contentType: "application/pdf" }]
        : [],
      invoicePdf: invoicePdf || null,
    }).catch((e) => console.error("[chit-paid] template failed:", e.message));
  } catch (e) {
    console.error("[chit-paid] notification error:", e.message);
  }
}

// ── Debit succeeded ──
async function markChitAutopayPaid(
  payment,
  { transactionId = "", bankRefNo = "", paymentMode = "PhonePe", rawBody = null } = {},
) {
  const order = await prisma.amigoChitOrder.findUnique({
    where: { id: Number(payment.orderId) },
  });
  if (!order) return false;

  const plan = await prisma.amigoChitPlan.findFirst({
    where: { id: order.schemeId },
  });
  const { rate } = await getChitRateForPlan(plan);
  const amount = Number(payment.amount || 0);
  if (!(amount > 0) || !(rate > 0)) throw new Error("Invalid amount or gold rate");
  const grams = parseFloat((amount / rate).toFixed(4));
  const now = new Date();
  const od = chitParseJson(payment.otherData);

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.amigoChitOrdersPayments.updateMany({
      where: { id: payment.id, paymentStatus: { not: 1 } },
      data: {
        paymentStatus: 1,
        transactionStatus: "SUCCESS",
        phonepeRedemptionStatus: 1,
        transactionId: transactionId || payment.transactionId || null,
        goldRate: String(rate),
        goldWeight: String(grams),
        otherData: JSON.stringify({
          ...od,
          transactionId: transactionId || null,
          bankRefNo: bankRefNo || null,
          gatewayResponse: rawBody,
        }),
      },
    });
    if (claimed.count === 0) return false; // already processed

    const dueItems = await tx.amigoChitOrdersDueItems.findMany({
      where: { paymentId: payment.id },
    });
    for (const item of dueItems) {
      const payingAmt = Number(item.payingAmount || item.amount || 0);
      const newPaid = Number(item.paidAmount || 0) + payingAmt;
      const balance = Math.max(0, Number(item.amount || 0) - newPaid);

      await tx.amigoChitOrdersDueItems.update({
        where: { id: item.id },
        data: {
          paidAmount: String(newPaid),
          balanceAmount: String(balance),
          paymentStatus: balance <= 0 ? "paid" : "partial",
          status: 1,
        },
      });

      await tx.amigoChitTransaction.create({
        data: {
          chitOrderId: order.id,
          paidDate: now,
          dueDate: item.paidDueDate ? new Date(item.paidDueDate) : now,
          time: now,
          amount: payingAmt,
          weight: parseFloat((payingAmt / rate).toFixed(4)),
          todayRate: rate,
          paymentMethod: "ONE",
          paymentMode: { type: "PhonePe autopay", paymentMode, transactionId, bankRefNo },
          collectedBy: String(order.userId),
          salesPerson: order.salesPerson || "app",
        },
      });
    }

    // advance the schedule
    const pm = chitParseJson(order.paymentMode);
    const total = Number(pm.totalInstalments || 0);
    const paid = Number(pm.paidInstalments || 0) + 1;
    const finished = total > 0 && paid >= total;
    const prevDue = pm.nextDueDate ? new Date(pm.nextDueDate) : now;
    const nextDueDateVal = finished
      ? null
      : chitAddFreq(prevDue, pm.durationType, 1);
    await tx.amigoChitOrder.update({
      where: { id: order.id },
      data: {
        paymentMode: {
          ...pm,
          paidInstalments: paid,
          failedAttempts: 0,
          lastPaidDate: chitDateStr(now),
          nextDueDate: finished ? null : chitDateStr(nextDueDateVal),
          subscriptionStatus: finished ? "completed" : pm.subscriptionStatus,
        },
      },
    });
    return { processed: true, pm, paid, finished, nextDueDateVal };
  });

  if (!result) return false; // duplicate / already processed

  // ── Chit autopay paid: invoice + WhatsApp + email + push ──
  await sendChitPaymentNotification({
    chitOrderId: order.id,
    paymentId: payment.id,
    amount: Number(payment.amount || 0),
    rate,
    txnId: transactionId || "",
    source: "chit_autopay",
  });

  try {
    const { pm, paid } = result;
    const customer = await prisma.amigoUsers.findUnique({
      where: { id: Number(order.userId) },
      select: { fullName: true },
    });
    const amount = Number(payment.amount || 0);
    const total = Number(pm.totalInstalments || 0);

    // Admin web-push
    notifyAdminOrderEvent("CHIT_INSTALLMENT", {
      customerName: customer?.fullName,
      planName: plan?.planName || "",
      amount,
      passbookNumber: order.passbookNumber,
      chitOrderId: order.id,
      installmentNo: paid,
      totalInstallments: total,
    });
  } catch (notifyErr) {
    console.error("[chit-paid] notification error:", notifyErr.message);
  }

  return true;
}

// ── Debit failed / cancelled / expired ──
async function handleChitDebitFailure(payment, rawBody) {
  const od = chitParseJson(payment.otherData);
  const res = await prisma.amigoChitOrdersPayments.updateMany({
    where: { id: payment.id, paymentStatus: 0 },
    data: {
      paymentStatus: 2,
      transactionStatus: "FAILED",
      phonepeRedemptionStatus: 2,
      otherData: JSON.stringify({ ...od, gatewayResponse: rawBody }),
    },
  });
  if (res.count === 0) return;

  const order = await prisma.amigoChitOrder.findUnique({
    where: { id: Number(payment.orderId) },
    select: { id: true, paymentMode: true },
  });
  if (!order) return;
  const pm = chitParseJson(order.paymentMode);
  const failedAttempts = Number(pm.failedAttempts || 0) + 1;
  await patchChitPaymentMode(order.id, {
    failedAttempts,
    // after repeated failures stop auto-retrying; user can pay the due manually
    autopayHalted: failedAttempts >= CHIT_MAX_DEBIT_ATTEMPTS,
  });
}

// ── Check PhonePe for the real result of a debit and settle it ──
async function settleChitDebit(payment, ver, rawBody) {
  if (ver.state === "COMPLETED") {
    const pd = ver.data?.paymentDetails?.[0] || {};
    await markChitAutopayPaid(payment, {
      transactionId: pd.transactionId || "",
      bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
      paymentMode: pd.paymentMode || "PhonePe",
      rawBody: rawBody || ver.data,
    });
    return "success";
  }
  if (["FAILED", "CANCELLED", "EXPIRED"].includes(ver.state)) {
    await handleChitDebitFailure(payment, rawBody || ver.data);
    return "failed";
  }
  return "pending";
}

// Mandate state changed (user cancelled / paused it in the UPI app, or it expired)
async function applyChitSubscriptionState(order, newStatus) {
  const pm = chitParseJson(order.paymentMode);
  if (pm.subscriptionStatus === "completed") return;
  const ended = ["cancelled", "revoked", "expired", "failed"].includes(newStatus);
  await patchChitPaymentMode(order.id, {
    subscriptionStatus: newStatus,
    ...(ended ? { nextDueDate: null } : {}),
  });
  if (ended) {
    // dues are manual from now on
    await prisma.amigoChitOrder.updateMany({
      where: { id: order.id, paymentMethod: "ONE" },
      data: { paymentMethod: "ZERO" },
    });
  }
}

async function runChitAutopayReconcileJob() {
  const stuck = await prisma.amigoChitOrdersPayments.findMany({
    where: {
      paymentStatus: 0,
      phonepeRedemptionStatus: 0,
      source: "autopay",
    },
    orderBy: { id: "asc" },
    take: 200,
  });
  console.log(`[chit-reconcile] ${stuck.length} pending autopay debit(s)`);

  for (const payment of stuck) {
    const od = chitParseJson(payment.otherData);
    const mId = od.phonepeMerchantOrderId;
    if (!mId) continue;
    try {
      const ver = await verifyRedemptionOrder(mId);
      const result = await settleChitDebit(payment, ver, null);
      if (result === "pending") {
        console.log("[chit-reconcile] still unresolved:", mId, ver.state);
      }
    } catch (e) {
      console.error("[chit-reconcile] error:", mId, e.message);
    }
  }
}

// ── Chit Upcoming Payment Reminder ───────────────────────────────────────────
// Scheduled from cron/registerCrons.js ("chit-upcoming-reminder", daily at 9 AM IST)
// Sends a push + template notification to every customer whose next chit
// instalment auto-debit falls within the next 24 hours.
async function runChitUpcomingReminderJob({ triggeredBy = "cron" } = {}) {
  const runId = Date.now().toString(36);
  const tag = `[chit-reminder:${runId}]`;
  const startedAt = Date.now();
  console.log(`${tag} started by ${triggeredBy} at ${new Date().toISOString()}`);

  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  // All active autopay chit orders whose nextDueDate (inside paymentMode JSON)
  // falls within the next 24 hours.
  const candidates = await prisma.amigoChitOrder.findMany({
    where: {
      status: "active",
      paymentMethod: "ONE",
      AND: [
        { paymentMode: { path: ["autopay"], equals: true } },
        { paymentMode: { path: ["subscriptionStatus"], equals: "active" } },
      ],
    },
    orderBy: { id: "asc" },
    take: 500,
  });

  const due = candidates.filter((o) => {
    const pm = chitParseJson(o.paymentMode);
    if (pm.autopayHalted || !pm.nextDueDate) return false;
    const total = Number(pm.totalInstalments || 0);
    if (total > 0 && Number(pm.paidInstalments || 0) >= total) return false;
    const dueTs = new Date(pm.nextDueDate).getTime();
    return dueTs >= now.getTime() && dueTs <= horizon.getTime();
  });

  const summary = { found: due.length, sent: 0, failed: 0, errors: [] };
  console.log(`${tag} ${due.length} chit instalment(s) due within 24 h`);

  for (const order of due) {
    try {
      const pm = chitParseJson(order.paymentMode);
      const customer = await prisma.amigoUsers.findUnique({
        where: { id: Number(order.userId) },
        select: { fullName: true, phoneNumber: true, email: true },
      });

      if (!customer) {
        summary.failed++;
        summary.errors.push({ orderId: order.id, message: "NO_USER" });
        continue;
      }

      const plan = await prisma.amigoChitPlan.findFirst({
        where: { id: order.schemeId },
        select: { planName: true },
      });

      const dueDateStr = pm.nextDueDate
        ? formatDate(new Date(pm.nextDueDate))
        : "-";
      const amount = String(pm.instalmentAmount || order.instalmentAmount || "");
      const instNo = Number(pm.paidInstalments || 0) + 1;
      const total = Number(pm.totalInstalments || 0);

      const values = {
        NAME: customer.fullName || "Customer",
        AMOUNT: amount,
        NEXT_DUE_DATE: dueDateStr,
        DUE_DATE: dueDateStr,
        PASSBOOK_NUMBER: order.passbookNumber || "",
        PLAN_NAME: plan?.planName || "",
        INSTALLMENT_NO: String(instNo),
        TOTAL_INSTALMENTS: String(total),
        CHIT_ORDER_ID: String(order.id),
      };

      // Push notification
      await sendNotification({
        message_type: "push",
        purpose: "chit_upcoming_payment",
        userId: Number(order.userId),
        values,
        data: {
          chitOrderId: String(order.id),
          passbookNumber: String(order.passbookNumber || ""),
          dueDate: pm.nextDueDate
            ? new Date(pm.nextDueDate).toISOString().split("T")[0]
            : "",
          amount,
          type: "CHIT_UPCOMING_PAYMENT",
        },
        applicationType: "customer_application",
      });

      // Template notification (WhatsApp / SMS / email)
      await sendNotification({
        message_type: "template",
        purpose: "chit_upcoming_payment",
        userId: Number(order.userId),
        email: customer.email || undefined,
        mobileNumber: normalizeMobile(customer.phoneNumber),
        values,
        applicationType: "customer_application",
      });

      summary.sent++;
      console.log(
        `${tag} reminded user=${order.userId} chit=${order.passbookNumber} due=${dueDateStr} amount=₹${amount}`,
      );
    } catch (err) {
      summary.failed++;
      summary.errors.push({ orderId: order.id, message: err.message });
      console.error(`${tag} failed orderId=${order.id}:`, err.message);
    }
  }

  summary.durationMs = Date.now() - startedAt;
  console.log(
    `${tag} done: found=${summary.found} sent=${summary.sent} failed=${summary.failed} in ${summary.durationMs}ms`,
  );
  return summary;
}

const chitFormFields = upload.fields([
  { name: "photo", maxCount: 1 },
  { name: "aadhar_card_front", maxCount: 1 },
  { name: "aadhar_card_back", maxCount: 1 },
]);

const formatBirthday = (birthday) => {
  if (!birthday) return null;
  if (birthday.includes("/")) {
    const [d, m, y] = birthday.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return String(birthday).substring(0, 10);
};

router.post(
  "/app-chit-insert-customer-form-data", requireAppUserAuth,
  chitFormFields,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        purity,
        payment_option,
        plan_group_id,
        plan_amount,
        passbook_name,
        isCustom,
        plan,
        plan_name,
        duration,
        payable_amount,
        full_name,
        whatsapp_number,
        email,
        gender,
        state,
        birthday,
        address,
        postal_code,
        home_collection,
        customer_id_type,
        district,
        division,
        city,
        area,
        nominee_name,
        nominee_mobile_number,
        nominee_relationship,
        nominee_gender,
        nominee_address,
        nominee_city,
        nominee_id_type,
        nominee_bank_acount_holder_name,
        nominee_bank_name,
        nominee_bank_ifsc_code,
        nominee_bank_account_number,
        nominee_bank_upi_id,
        nominee_postal_code,
        nominee_state,
        nominee_country,
        nominee_district,
        nominee_division,
        bank_acount_holder_name,
        bank_name,
        bank_ifsc_code,
        bank_account_number,
        bank_upi_id,
        sales_person,
        chit_payment_type, // "automatic" | "manual"
        is_autopay, // alternative to chit_payment_type
      } = req.body;

      if (!user_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "user_id is required." });
      }

      const cleanUserId = Number(user_id);
      const cleanPlanId = plan_group_id ? Number(plan_group_id) : null;
   const cleanPayable = payable_amount
  ? Number(String(payable_amount).replace(/[^0-9.]/g, ""))
  : 0;

      const user = await prisma.amigoUsers.findFirst({
        where: { id: cleanUserId },
      });
      if (!user)
        return res
          .status(404)
          .json({ text: "Error", message: "User not found." });

      const baseUrl =
        process.env.BASE_URL || "http://dhandigi.dhandigigold.com/api";
      const photo = req.files?.photo?.[0]?.filename
        ? `${baseUrl}/api/uploads/${req.files.photo[0].filename}`
        : null;
      const aadharCardFront = req.files?.aadhar_card_front?.[0]?.filename
        ? `${baseUrl}/api/uploads/${req.files.aadhar_card_front[0].filename}`
        : null;
      const aadharCardBack = req.files?.aadhar_card_back?.[0]?.filename
        ? `${baseUrl}/api/uploads/${req.files.aadhar_card_back[0].filename}`
        : null;
      const panCardFront = req.files?.pan_card_front?.[0]?.filename
        ? `${baseUrl}/api/uploads/${req.files.pan_card_front[0].filename}`
        : null;
      const panCardBack = req.files?.pan_card_back?.[0]?.filename
        ? `${baseUrl}/api/uploads/${req.files.pan_card_back[0].filename}`
        : null;

      await Promise.all(
        [
          full_name || whatsapp_number || email
            ? prisma.amigoUsers.update({
              where: { id: cleanUserId },
              data: {
                ...(full_name && { fullName: full_name }),
                ...(whatsapp_number && { whatsappNumber: whatsapp_number }),
                ...(email && { email }),
              },
            })
            : null,

          birthday || state || gender
            ? prisma.amigoUserProfile.upsert({
              where: { userId: cleanUserId },
              create: {
                userId: cleanUserId,
                birthday: formatBirthday(birthday),
                gender: gender || null,
              },
              update: {
                ...(birthday && { birthday: formatBirthday(birthday) }),
                ...(gender && { gender }),
              },
            })
            : null,

          address ||
            state ||
            postal_code ||
            district ||
            division ||
            city ||
            area
            ? prisma.amigoUserAddress.upsert({
              where: { userId: cleanUserId },
              create: {
                userId: cleanUserId,
                address: address || null,
                state: state || null,
                postalCode: postal_code ? parseInt(postal_code, 10) : null,
                district: district || null,
                division: division || null,
                city: city || null,
                locality: area || null,
              },
              update: {
                ...(address && { address }),
                ...(state && { state }),
                ...(postal_code && { postalCode: parseInt(postal_code, 10) }),
                ...(district && { district }),
                ...(division && { division }),
                ...(city && { city }),
                ...(area && { locality: area }),
              },
            })
            : null,

          nominee_name
            ? prisma.amigoUserNominee.upsert({
              where: { userId: cleanUserId },
              create: {
                userId: cleanUserId,
                nomineeName: nominee_name || null,
                nomineeGender: nominee_gender || null,
                nomineeMobileNumber: nominee_mobile_number || null,
                nomineeRelationship: nominee_relationship || null,
                nomineeAddress: nominee_address || null,
                nomineeCity: nominee_city || null,
                nomineePostalCode: nominee_postal_code || null,
                nomineeState: nominee_state || null,
                nomineeCountry: nominee_country || null,
                nomineeDistrict: nominee_district || null,
                nomineeDivision: nominee_division || null,
                nomineeBankAcountHolderName:
                  nominee_bank_acount_holder_name || null,
                nomineeBankName: nominee_bank_name || null,
                nomineeBankIfscCode: nominee_bank_ifsc_code || null,
                nomineeBankAccountNumber: nominee_bank_account_number || null,
                nomineeBankUpiId: nominee_bank_upi_id || null,
              },
              update: {
                ...(nominee_name && { nomineeName: nominee_name }),
                ...(nominee_gender && { nomineeGender: nominee_gender }),
                ...(nominee_mobile_number && {
                  nomineeMobileNumber: nominee_mobile_number,
                }),
                ...(nominee_relationship && {
                  nomineeRelationship: nominee_relationship,
                }),
                ...(nominee_address && { nomineeAddress: nominee_address }),
                ...(nominee_city && { nomineeCity: nominee_city }),
                ...(nominee_postal_code && {
                  nomineePostalCode: nominee_postal_code,
                }),
                ...(nominee_state && { nomineeState: nominee_state }),
                ...(nominee_country && { nomineeCountry: nominee_country }),
                ...(nominee_district && {
                  nomineeDistrict: nominee_district,
                }),
                ...(nominee_division && {
                  nomineeDivision: nominee_division,
                }),
                ...(nominee_bank_acount_holder_name && {
                  nomineeBankAcountHolderName:
                    nominee_bank_acount_holder_name,
                }),
                ...(nominee_bank_name && {
                  nomineeBankName: nominee_bank_name,
                }),
                ...(nominee_bank_ifsc_code && {
                  nomineeBankIfscCode: nominee_bank_ifsc_code,
                }),
                ...(nominee_bank_account_number && {
                  nomineeBankAccountNumber: nominee_bank_account_number,
                }),
                ...(nominee_bank_upi_id && {
                  nomineeBankUpiId: nominee_bank_upi_id,
                }),
              },
            })
            : null,

          aadharCardFront || aadharCardBack || panCardFront || panCardBack
            ? prisma.amigoUserKyc.upsert({
              where: { userId: cleanUserId },
              create: {
                userId: cleanUserId,
                aadharNumberFrontPhoto: aadharCardFront || null,
                aadharNumberBackPhoto: aadharCardBack || null,
                panNumberFrontPhoto: panCardFront || null,
                panNumberBackPhoto: panCardBack || null,
                status: "1",
              },
              update: {
                ...(aadharCardFront && {
                  aadharNumberFrontPhoto: aadharCardFront,
                }),
                ...(aadharCardBack && {
                  aadharNumberBackPhoto: aadharCardBack,
                }),
                ...(panCardFront && { panNumberFrontPhoto: panCardFront }),
                ...(panCardBack && { panNumberBackPhoto: panCardBack }),
              },
            })
            : null,

          bank_acount_holder_name || bank_name || bank_account_number
            ? prisma.amigoUserBank.upsert({
              where: { userId: cleanUserId },
              create: {
                userId: cleanUserId,
                bankAcountHolderName: bank_acount_holder_name || null,
                bankName: bank_name || null,
                bankIfscCode: bank_ifsc_code || null,
                bankAccountNumber: bank_account_number || null,
                bankUpiId: bank_upi_id || null,
              },
              update: {
                ...(bank_acount_holder_name && {
                  bankAcountHolderName: bank_acount_holder_name,
                }),
                ...(bank_name && { bankName: bank_name }),
                ...(bank_ifsc_code && { bankIfscCode: bank_ifsc_code }),
                ...(bank_account_number && {
                  bankAccountNumber: bank_account_number,
                }),
                ...(bank_upi_id && { bankUpiId: bank_upi_id }),
              },
            })
            : null,
        ].filter(Boolean),
      );

      console.log("cleanPlanId:", cleanPlanId);
      console.log("duration:", duration);
      console.log("cleanPayable:", cleanPayable);

     
     if (!cleanPlanId || !cleanPayable) {
        const {
          isTestAccount,
          isActive,
          permissions,
        } = await getTestAccountPaymentPermissions(cleanUserId);

        const availableGateways = await prisma.amigoPaygateway.findMany({
          where: {
            status: 0,
            paymode: "Live",
          },
          orderBy: { id: "asc" },
        });

        const applyTestRestrictions = isTestAccount && isActive;

        const earlyGateway =
          availableGateways.find((gateway) => {
            if (!applyTestRestrictions) return true;

            return isTestGatewayAllowed({
              permissions,
              module: "chit",
              gatewayName: gateway.gatewayName,
            });
          }) || null;

        if (applyTestRestrictions  && !earlyGateway) {
          return res.status(200).json({
            text: "Error",
            success: false,
            message:
              "No permitted active payment gateway is available for this Chit order.",
          });
        }

        const earlyMethod = earlyGateway
          ? getPaymentMethod(earlyGateway.gatewayName)
          : 3;

        return res.status(200).json({
          text: "Success",
          message: "Data Updated Successfully",
          data: {
            sdkpayload: {},
            payload_data: {},
            payment_order_id: "",
            phonepe_payload_data: {},
            payment_method: earlyMethod,
            chit_order_id: null,
            total_payable: "0",
            total_weight: "0",
            today_rate: "0",
          },
        });
      }


      const chitPlan = await prisma.amigoChitPlan.findFirst({
        where: { id: cleanPlanId },
      });
      if (!chitPlan)
        return res
          .status(404)
          .json({ text: "Error", message: "Plan not found." });

      const paymentWindow = await checkPaymentWindow(prisma);
      if (!paymentWindow.allowed) {
        return res
          .status(200)
          .json({ text: "Error", message: paymentWindow.message });
      }

const frequencyAmounts =
  typeof chitPlan.frequencyAmounts === "string"
    ? JSON.parse(chitPlan.frequencyAmounts)
    : chitPlan.frequencyAmounts || {};

const planFrequencies = (
  typeof chitPlan.planFrequency === "string"
    ? JSON.parse(chitPlan.planFrequency)
    : chitPlan.planFrequency || []
)
  .map((f) => String(f).toLowerCase())
  .filter((f) => frequencyAmounts[f] && frequencyAmounts[f].enabled !== false);

// duration comes from the plan, not from the request
const freq = planFrequencies[0];

if (!freq) {
  return res.status(400).json({
    text: "Error",
    message: "No active frequency configured for this plan.",
  });
}

const freqConfig = frequencyAmounts[freq];

      if (!freqConfig) {
        return res.status(400).json({
          text: "Error",
          message: `Frequency "${freq}" not available for this plan.`,
        });
      }

      if (freqConfig.customAmount === true) {
        const min = Number(freqConfig.minAmount || 0);
        const max = Number(freqConfig.maxAmount || 0);
        if (cleanPayable < min)
          return res.status(400).json({
            text: "Error",
            message: `Amount must be at least ${min}.`,
          });
        if (max > 0 && cleanPayable > max)
          return res
            .status(400)
            .json({ text: "Error", message: `Amount must not exceed ${max}.` });
      } else if (freqConfig.amounts?.length > 0) {
        const validAmounts = freqConfig.amounts.map(Number);
        if (!validAmounts.includes(cleanPayable))
          return res.status(400).json({
            text: "Error",
            message: `Amount must be one of: ${validAmounts.join(", ")}.`,
          });
      }

      const durationInMonths = Number(freqConfig.duration || 0);
      let duration_period = 0;

      if (freq === "daily")
        duration_period = durationInMonths ? durationInMonths * 30 : 330;
      else if (freq === "weekly")
        duration_period = durationInMonths ? durationInMonths * 4 : 52;
      else if (freq === "monthly") duration_period = durationInMonths || 11;
      else duration_period = 1;

      // ── Fetch live rate and apply purity ─────────────────────
      // ── Fetch live rate and apply purity ─────────────────────
      let totalPayable = cleanPayable * duration_period;
      let totalGrams = 0;
      let liveRate = 0;

      const planMetalType = (
        chitPlan.metalType ||
        metal_type ||
        ""
      ).toLowerCase();
      const planPurity = (chitPlan.purity || purity || "").trim(); // e.g. "14K", "24K", "18K"

      if (planMetalType && planPurity) {
        let mcxRates = null;
        try {
          mcxRates = await getMcxRates();
        } catch (rateErr) {
          console.error("Rate fetch failed:", rateErr.message);
        }

        if (mcxRates) {
          const base24KRate = mcxRates.gold["24K"];

          if (planMetalType === "gold") {
            const purityMultiplierMap = {
              "24K": 1,
              "22K": 22 / 24,
              "18K": 18 / 24,
              "14K": 14 / 24,
              "9K": 9 / 24,
            };
            const normalizedPurity = planPurity
              .toUpperCase()
              .replace(/\s+/g, "")
              .replace(/KT$/, "K");
            const purityMultiplier = purityMultiplierMap[normalizedPurity] || 1;

            liveRate = parseFloat((base24KRate * purityMultiplier).toFixed(2));
          } else if (planMetalType === "silver") {
            liveRate = mcxRates.silver;
          }

          if (liveRate > 0) {
            const gramsPerInstalment = parseFloat(
              (cleanPayable / liveRate).toFixed(4),
            );

            totalGrams = parseFloat(
              (gramsPerInstalment * duration_period).toFixed(4),
            );
            totalPayable = cleanPayable * duration_period;
          }
        }
      }

      
      const {
        isTestAccount,
        isActive,
        permissions,
      } = await getTestAccountPaymentPermissions(cleanUserId);

      // ── Manual (usual payment) vs Automatic (Autopay / UPI mandate) ──────
      const methodChoice = resolveChitPaymentMethod({
        requested: chit_payment_type ?? is_autopay,
        planRule: String(freqConfig.paymentMethod || "all").toLowerCase(),
        freq,
      });
      if (methodChoice.error) {
        return res
          .status(200)
          .json({ text: "Error", success: false, message: methodChoice.error });
      }
      const isAutopay = methodChoice.method === "automatic";

      // Chit only needs the gateway to be enabled (status 0) and Live.
      // standardStatus / sipStatus are digigold-only flags and are not used here.
      // Automatic additionally needs PhonePe, the only gateway that can create a mandate.
      const availableGateways = await prisma.amigoPaygateway.findMany({
        where: {
          status: 0,
          paymode: "Live",
        },
        orderBy: { id: "asc" },
      });

      const applyTestRestrictions = isTestAccount && isActive;

      const enabledGateway =
        availableGateways.find((gateway) => {
          if (isAutopay && getPaymentMethod(gateway.gatewayName) !== 3)
            return false;
          if (!applyTestRestrictions) return true;

          return isTestGatewayAllowed({
            permissions,
            module: "chit",
            gatewayName: gateway.gatewayName,
          });
        }) || null;

      if (isAutopay && !enabledGateway) {
        return res.status(200).json({
          text: "Error",
          success: false,
          message:
            "Autopay is not available right now. Please pay manually or try again later.",
        });
      }

      if (applyTestRestrictions && !enabledGateway) {
        return res.status(200).json({
          text: "Error",
          success: false,
          message:
            "No permitted active payment gateway is available for this Chit order.",
        });
      }

      let payment_method = 4;

      if (enabledGateway) {
        payment_method = getPaymentMethod(enabledGateway.gatewayName);
      }

      const isManual = payment_method === 1;

      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const order_id = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${String(cleanUserId).padStart(3, "0")}`;

      let resolvedPassbookNumber = null;

      // 1. Admin supplied a specific passbook name — validate it's not already taken
      if (passbook_name) {
        const conflict = await prisma.amigoChitOrder.findFirst({
          where: { passbookNumber: passbook_name },
          select: { id: true },
        });
        if (conflict) {
          return res.status(400).json({ text: "Error", message: "Passbook number already in use." });
        }
        resolvedPassbookNumber = passbook_name;
      }

      // 2. Reuse existing passbook if this user already has an order for this plan (handles retries)
      if (!resolvedPassbookNumber) {
        const existingOrder = await prisma.amigoChitOrder.findFirst({
          where: { userId: cleanUserId, schemeId: cleanPlanId },
          orderBy: { id: "asc" },
          select: { passbookNumber: true },
        });
        resolvedPassbookNumber = existingOrder?.passbookNumber || null;
      }

      // 3. Generate a new passbook number with conflict retry (guards against race conditions)
      if (!resolvedPassbookNumber) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate = await generateOrderNo("CHIT", prisma);
          const conflict = await prisma.amigoChitOrder.findFirst({
            where: { passbookNumber: candidate },
            select: { id: true },
          });
          if (!conflict) {
            resolvedPassbookNumber = candidate;
            break;
          }
        }
        if (!resolvedPassbookNumber) {
          return res.status(500).json({ text: "Error", message: "Could not generate a unique passbook number. Please try again." });
        }
      }

      const chitOrder = await prisma.amigoChitOrder.create({
        data: {
          userId: cleanUserId,
          schemeId: cleanPlanId,
          salesPerson: sales_person || null,
          date: now,
          time: now,
          metalType: planMetalType || "gold", // ✅ add this
          paymentMode: {
            type: enabledGateway?.gatewayName || "manual",
            instalmentAmount: cleanPayable,
            durationType: freq,
            durationPeriod: duration_period,
            orderId: order_id,
            ...(isAutopay && {
              autopay: true,
              subscriptionStatus: "pending",
              totalInstalments: duration_period,
              paidInstalments: 0,
              failedAttempts: 0,
              nextDueDate: null,
            }),
          },
          // ZERO = manual, ONE = automatic (same meaning as the admin chit order)
          paymentMethod: isAutopay ? "ONE" : "ZERO",
          totalPayable: totalPayable,
          instalmentAmount: parseFloat(
            (totalPayable / duration_period).toFixed(2),
          ),
          passbookNumber: resolvedPassbookNumber,
          status: "pending",
          weight: totalGrams,
          todayRate: liveRate > 0 ? liveRate : null,
        },
      });
      let sdkpayload = {},
        payload_data = {},
        phonepe_payload_data = {};

      if (isAutopay) {
        // Automatic chit + PhonePe -> set up a UPI mandate, NOT a one-time payment
        try {
          const mandateExpiry = chitAddFreq(now, freq, duration_period + 1);
          mandateExpiry.setDate(mandateExpiry.getDate() + 30); // grace for late debits

          const subPayload = await generatePhonePeSubscriptionPayload({
            amount: cleanPayable,
            orderId: order_id,
            userId: cleanUserId,
            expiryDate: mandateExpiry.toISOString(),
            type: planMetalType === "silver" ? "chit_silver" : "chit_gold",
          });

          await patchChitPaymentMode(chitOrder.id, {
            merchantSubscriptionId: subPayload.merchant_subscription_id,
            merchantOrderId: subPayload.merchant_order_id,
            mandateExpiry: mandateExpiry.toISOString(),
          });

          phonepe_payload_data = {
            orderId: subPayload.order_id,
            merchantId: subPayload.merchantId,
            token: subPayload.token,
            paymentEnvironment: subPayload.paymentEnvironment,
            expireAt: subPayload.expireAt,
            merchantSubscriptionId: subPayload.merchant_subscription_id,
            merchantOrderId: subPayload.merchant_order_id,
            is_autopay: true,
          };
        } catch (autopayErr) {
          console.error("[chit-autopay] mandate setup failed:", autopayErr.message);
          // nothing was paid yet, so drop the pending chit order
          await prisma.amigoChitOrder
            .delete({ where: { id: chitOrder.id } })
            .catch(() => {});
          return res.status(200).json({
            text: "Error",
            success: false,
            message: autopayErr.message.includes("15,000")
              ? "Autopay supports up to ₹15,000 per instalment. Please choose manual payment."
              : "Unable to set up Autopay right now. Please try again or pay manually.",
          });
        }
      } else if (!isManual && enabledGateway) {
        const result = await initiatePayment({
          gateway: enabledGateway.gatewayName,
          orderId: order_id,
          amount: cleanPayable,
          userId: cleanUserId,
          callbackPath: `/app-chit-payment-status?payment_order_id=${order_id}`,
          extraParams: { merchant_param2: chitOrder.id },
        });
        payload_data = result.payload_data || {};
        phonepe_payload_data = result.phonepe_payload_data || {};

        // ✅ Cache CCAvenue form HTML
        if (result._formHtml && result._orderId) {
          _ccavenueFormCache.set(result._orderId, result._formHtml);
          setTimeout(
            () => _ccavenueFormCache.delete(result._orderId),
            10 * 60 * 1000,
          );
        }
      }

      const paymentModeJson =
        typeof chitOrder.paymentMode === "string"
          ? JSON.parse(chitOrder.paymentMode)
          : chitOrder.paymentMode || {};

      const savedOrderId = paymentModeJson?.orderId || order_id;

      return res.status(200).json({
        text: "Success",
        message: "Data Updated Successfully",
        data: {
          sdkpayload,
          payload_data,
          payment_order_id: savedOrderId,
          phonepe_payload_data,
          payment_method,
          chit_order_id: chitOrder.id,
          total_payable: String(totalPayable),
          status: chitOrder.status,
          total_weight: String(totalGrams),
          today_rate: String(liveRate),
          chit_payment_type: isAutopay ? "automatic" : "manual",
          is_autopay: isAutopay,
          payment_gateway: enabledGateway?.gatewayName || "",
          instalment_amount: String(cleanPayable),
          total_instalments: String(duration_period),
          plan_payment_rule: String(freqConfig.paymentMethod || "all"),
        },
      });
    } catch (err) {
      console.error("app-chit-insert-customer-form-data error:", err);
      return res.status(500).json({
        text: "Error",
        message: err.message,
        code: err.code,
        meta: err.meta,
      });
    }
  },
);


// chit join payment response check api
router.post("/app-chit-customer-form-payment-status", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, payment_order_id, transaction_id } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const cleanUserId = Number(user_id);

    const failResponse = () =>
      res.status(200).json({
        text: "Success",
        message: "Payment Failed",
        data: {
          payment_status: false,
          payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_fail.png`,
          navigate_receipt: "",
        },
      });

    // ── 1. Find chit order by payment_order_id ────────────────
    let chitOrder = null;

    if (payment_order_id) {
      const orders = await prisma.amigoChitOrder.findMany({
        where: { userId: cleanUserId },
        orderBy: { id: "desc" },
      });

      chitOrder =
        orders.find((o) => {
          const pm =
            typeof o.paymentMode === "string"
              ? (() => {
                try {
                  return JSON.parse(o.paymentMode);
                } catch {
                  return {};
                }
              })()
              : o.paymentMode || {};

          return (
            String(pm?.orderId) === String(payment_order_id) ||
            String(pm?.order_id) === String(payment_order_id) ||
            String(pm?.orderNo) === String(payment_order_id) ||
            String(pm?.order_no) === String(payment_order_id)
          );
        }) || null;
    }

    // ── 2. Fallback: find by transaction_id ───────────────────
    if (!chitOrder && transaction_id) {
      const txn = await prisma.amigoChitTransaction.findFirst({
        where: {
          chitOrder: { userId: cleanUserId },
          paymentMode: {
            path: ["transactionId"],
            equals: String(transaction_id),
          },
        },
        include: { chitOrder: true },
      });
      chitOrder = txn?.chitOrder || null;
    }

    // ── 3. Order not found → payment failed ───────────────────
    if (!chitOrder) {
      return failResponse();
    }

    // ── 4. Already paid → return success immediately ──────────
    if (chitOrder.status === "active" || chitOrder.status === "1") {
      const plan = await prisma.amigoChitPlan.findFirst({
        where: { id: chitOrder.schemeId },
        select: { giftEnabled: true },
      });
      return res.status(200).json({
        text: "Success",
        message: "Payment Done Successfully",
        data: {
          navigate_gift: plan?.giftEnabled ? 1 : 0,
          order_id: String(chitOrder.id),
          payment_status: true,
          payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_success.png`,
        },
      });
    }

    // ── 5. Autopay chit: verify the mandate setup with PhonePe ─
    const _autopayPm = chitParseJson(chitOrder.paymentMode);
    if (_autopayPm.autopay && chitOrder.status === "pending") {
      if (!_autopayPm.merchantOrderId) return failResponse();
      try {
        const chk = await verifySetupOrderCompleted(_autopayPm.merchantOrderId);
        console.log("[chit-autopay-status] setup state:", chk.state);
        if (!chk.ok) return failResponse();

        const pd = chk.data?.paymentDetails?.[0] || {};
        await activateChitAutopayJoin(chitOrder.id, {
          transactionId: pd.transactionId || "",
          bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
          paymentMode: pd.paymentMode || "PhonePe",
          rawBody: chk.data,
        });
      } catch (apErr) {
        console.error("[chit-autopay-status] failed:", apErr.message);
        return failResponse();
      }
    } else
    // ── 5. Status is pending — check payment type ─────────────
    if (chitOrder.status === "pending") {
      const paymentModeData =
        typeof chitOrder.paymentMode === "string"
          ? JSON.parse(chitOrder.paymentMode)
          : chitOrder.paymentMode || {};

      const paymentType = (paymentModeData?.type || "").toLowerCase();

      // ── 5a. PhonePe — verify with PhonePe first ───────────
      const isPhonePe = paymentType === "phonepe";
      if (isPhonePe) {
        try {
          const { client } = await getPhonePeClient();
          const ppResponse = await client.getOrderStatus(
            paymentModeData?.orderId,
          );
          const state = (ppResponse.state || "").toUpperCase();

          console.log(
            "[chit-payment-status] PhonePe state:",
            state,
            "orderId:",
            paymentModeData?.orderId,
          );

          if (state !== "COMPLETED") {
            return failResponse(); // not paid yet
          }
        } catch (ppErr) {
          console.error(
            "[chit-payment-status] PhonePe check failed:",
            ppErr.message,
          );
          return failResponse();
        }
      }

      // ── 5b. Bank transfer → still pending, don't process ──
      const isBankTransfer = [
        "manual",
        "cash",
        "bank_transfer",
        "bank transfer",
      ].includes(paymentType);
      if (isBankTransfer) {
        return res.status(200).json({
          text: "Success",
          message:
            "Your payment is under review. Gold will be credited after admin approval.",
          data: {
            payment_status: false,
            payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_fail.png`,
            navigate_receipt: "",
          },
        });
      }

      // ── 5c. Process payment (PhonePe confirmed or CCAvenue) ─
      const chitPlan = await prisma.amigoChitPlan.findFirst({
        where: { id: chitOrder.schemeId },
      });

      const purity = chitPlan?.purity || "22";
      const metalType = chitPlan?.metalType?.toLowerCase() || "gold";
      const planName = chitPlan?.planName || "";
      const planFreq = chitPlan?.planFrequency || [];

      const paidAmount = Number(
        paymentModeData.instalmentAmount || chitOrder.instalmentAmount || 0,
      );

      if (paidAmount > 0) {
        const latestRate = await prisma.amigoGoldRateHistory.findFirst({
          orderBy: { id: "desc" },
        });

        const rateMap = {
          22: Number(latestRate?.twentytwo || 0),
          24: Number(latestRate?.twentyfour || 0),
          18: Number(latestRate?.eighteen || 0),
          silver: Number(latestRate?.silver || 0),
        };

        const todayRate =
          metalType === "silver"
            ? rateMap["silver"]
            : rateMap[purity] || rateMap["22"];

        const goldWeight = parseFloat((paidAmount / todayRate).toFixed(4));
        const now = new Date();
        const nowStr = now.toISOString().slice(0, 19).replace("T", " ");
        const todayStr = now.toISOString().slice(0, 10);

        const otherData = JSON.stringify({
          schemeId: chitOrder.schemeId,
          planName,
          metalType,
          purity,
          planFrequency: planFreq,
          paymentOption: "online",
        });

        let joinedNow = false; // true only for the call that really activated the chit
        await prisma.$transaction(async (tx) => {
          // ── Activate order ───────────────────────────────
          const activation = await tx.amigoChitOrder.updateMany({
            where: { id: chitOrder.id, status: "pending" },
            data: { status: "active", todayRate, weight: goldWeight },
          });
          if (activation.count > 0) joinedNow = true;

          // ── Payment record ───────────────────────────────
          const payment = await tx.amigoChitOrdersPayments.create({
            data: {
              orderId: chitOrder.id,
              customerId: String(chitOrder.userId),
              instno: 1,
              amount: String(paidAmount),
              goldRate: String(todayRate),
              goldWeight: String(goldWeight),
              paymentMode: "online",
              paymentGatewayType: "online",
              paymentStatus: 1,
              transactionStatus: "SUCCESS",
              source: "app",
              created: nowStr,
              otherData,
            },
          });

          // ── Due item ─────────────────────────────────────
          await tx.amigoChitOrdersDueItems.create({
            data: {
              orderId: chitOrder.id,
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

          // ── Transaction (visible in my-schemes) ──────────
          await tx.amigoChitTransaction.create({
            data: {
              chitOrderId: chitOrder.id,
              paidDate: now,
              dueDate: now,
              time: now,
              amount: paidAmount,
              weight: goldWeight,
              todayRate,
              paymentMethod: "ONE",
              paymentMode: paymentModeData,
              collectedBy: String(chitOrder.userId),
              salesPerson: chitOrder.salesPerson || "app",
            },
          });
        });
console.log("[admin-notify] CHIT_JOIN joinedNow:", joinedNow); // ← ADD THIS
        // ── Admin web push: new Chit joined (fire-and-forget) ──
        if (joinedNow) {
          prisma.amigoUsers
            .findUnique({
              where: { id: Number(chitOrder.userId) },
              select: { fullName: true },
            })
            .then((u) =>
              notifyAdminOrderEvent("CHIT_JOIN", {
                customerName: u?.fullName,
                planName,
                amount: paidAmount,
                passbookNumber: chitOrder.passbookNumber,
                chitOrderId: chitOrder.id,
              }),
            )
            .catch((e) => console.error("[chit-join web push]", e.message));

          // Customer: WhatsApp + email + push
          await sendChitPaymentNotification({
            chitOrderId: chitOrder.id,
            amount: paidAmount,
            rate: todayRate,
            isJoin: true,
            source: "chit_join",
          });
        }
      }
    }

    // ── 6. Return success ─────────────────────────────────────
    const plan = await prisma.amigoChitPlan.findFirst({
      where: { id: chitOrder.schemeId },
      select: { giftEnabled: true, giftMandatory: true, giftId: true },
    });

    return res.status(200).json({
      text: "Success",
      message: "Payment Done Successfully",
      data: {
        navigate_gift: plan?.giftEnabled ? 1 : 0,
        order_id: String(chitOrder.id),
        payment_status: true,
        payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_success.png`,
      },
    });
  } catch (err) {
    console.error("app-chit-customer-form-payment-status error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// pay dues payment create api
router.post("/app-chit-pay-customer-dues", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, inputdues, dues, addition_amount, payment_gateway } =
      req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const customerId = Number(user_id);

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

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) {
      return res
        .status(200)
        .json({ text: "Error", message: paymentWindow.message });
    }
    // ── Normalize inputs ──────────────────────────────────────
    const inputduesList = Array.isArray(inputdues) ? inputdues : [];
    const duesList = Array.isArray(dues) ? dues : [];
    const additionAmtList = Array.isArray(addition_amount)
      ? addition_amount
      : [];

    // ── STEP 1: Map order_id => amount ────────────────────────
    let totalAmount = 0;
    const dueValues = {};

    for (const due of inputduesList) {
      const parts = due.split("#");
      if (parts.length < 2) continue;
      const orderId = Number(parts[0]);
      const amount = Number(parts[1]);
      if (isNaN(orderId) || isNaN(amount)) continue;
      dueValues[orderId] = (dueValues[orderId] || 0) + amount;
      totalAmount += amount;
    }

    // ── STEP 2: Prepare due split ─────────────────────────────
    const dueAmountsToPay = [];

    for (const [orderIdStr, userDueAmount] of Object.entries(dueValues)) {
      const orderId = Number(orderIdStr);
      let remaining = userDueAmount;
      const order = await prisma.amigoChitOrder.findUnique({
        where: { id: orderId },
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
      if (!order) continue;

      const paymentModeJson =
        typeof order.paymentMode === "string"
          ? JSON.parse(order.paymentMode)
          : order.paymentMode || {};

      // Autopay chits are debited automatically; paying by hand would double-charge
      if (
        paymentModeJson?.autopay &&
        String(paymentModeJson.subscriptionStatus).toLowerCase() === "active" &&
        !paymentModeJson.autopayHalted
      ) {
        return res.status(200).json({
          text: "Error",
          is_autopay: true,
          message: `Chit ${order.passbookNumber} is on Autopay, so dues are debited automatically. Cancel Autopay to pay manually.`,
        });
      }

      const planType =
        paymentModeJson?.durationType || paymentModeJson?.type || "monthly";
      const planAmount = Number(
        order.instalmentAmount || order.totalPayable || 0,
      );
      const planName =
        paymentModeJson?.planName || String(order.schemeId || "");

      // flexible → single entry with today
      if (planType === "flexible" || planType === "manual") {
        dueAmountsToPay.push({
          orderId,
          planName,
          dueItems: [
            {
              date: new Date().toISOString().slice(0, 10),
              amount: String(remaining),
            },
          ],
        });
        continue;
      }

      // non-flexible → distribute across due dates
      const intervalMap = {
        daily: 1,
        weekly: 7,
        monthly: 30,
      };

      const existingDueItems = await prisma.amigoChitOrdersDueItems.findMany({
        where: { orderId },
        orderBy: { paidDueDate: "asc" },
      });

      const dueDates = [];

      if (existingDueItems.length > 0) {
        for (const item of existingDueItems) {
          if (remaining <= 0) break;

          const paidAmt = Number(item.paidAmount || 0);
          const totalAmt = Number(item.amount || planAmount);
          const isPaid = item.paymentStatus === "paid" || paidAmt >= totalAmt;
          if (isPaid) continue;

          const balance = totalAmt - paidAmt;
          const pay = Math.min(remaining, balance);

          dueDates.push({
            date: new Date(item.paidDueDate).toISOString().slice(0, 10),
            amount: String(pay),
          });
          remaining -= pay;
        }

        if (remaining > 0) {
          const lastItem = existingDueItems[existingDueItems.length - 1];
          const lastDate = new Date(lastItem?.paidDueDate || order.createdAt);
          const days = { daily: 1, weekly: 7, monthly: 30 }[planType] || 30;
          lastDate.setDate(lastDate.getDate() + days);
          dueDates.push({
            date: lastDate.toISOString().slice(0, 10),
            amount: String(remaining),
          });
        }
      } else {
        let dueDateStr = new Date(order.createdAt).toISOString().slice(0, 10);
        const duration = Number(
          paymentModeJson?.durationPeriod || paymentModeJson?.duration || 12,
        );

        for (let i = 1; i <= duration && remaining > 0; i++) {
          const pay = Math.min(remaining, planAmount);
          dueDates.push({ date: dueDateStr, amount: String(pay) });
          remaining -= pay;

          const d = new Date(dueDateStr);
          if (planType === "daily") d.setDate(d.getDate() + 1);
          else if (planType === "weekly") d.setDate(d.getDate() + 7);
          else d.setMonth(d.getMonth() + 1);
          dueDateStr = d.toISOString().slice(0, 10);
        }
      }

      // ✅ MISSING — was not in your code
      dueAmountsToPay.push({ orderId, planName, dueItems: dueDates });
    } // ✅ closes: for (const [orderIdStr, userDueAmount] of Object.entries(dueValues))

    // ── STEP 3: Insert / Update Due Items ─────────────────────
    // ── STEP 3: Insert / Update Due Items ─────────────────────
    const orderReceiptItems = {};
    console.log("dueAmountsToPay:", JSON.stringify(dueAmountsToPay, null, 2));

    for (const dueData of dueAmountsToPay) {
      console.log("Processing dueData.orderId:", dueData.orderId);
      const order = await prisma.amigoChitOrder.findUnique({
        where: { id: dueData.orderId }, // ✅ fixed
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
      console.log("order found:", order ? order.id : "NULL - SKIPPING");
      if (!order) continue;

      const planAmount = Number(
        order.instalmentAmount || order.totalPayable || 0,
      );

      for (const item of dueData.dueItems) {
        const existing = await prisma.amigoChitOrdersDueItems.findFirst({
          where: { orderId: order.id, paidDueDate: item.date },
        });

        let receiptId;

        if (existing) {
          await prisma.amigoChitOrdersDueItems.update({
            where: { id: existing.id },
            data: {
              payingAmount: String(item.amount),
              paymentStatus: "pending",
            },
          });
          receiptId = existing.id;
        } else {
          const created = await prisma.amigoChitOrdersDueItems.create({
            data: {
              orderId: order.id,
              customerId: customerId,
              paidDueDate: item.date,
              amount: String(planAmount),
              paidAmount: "0",
              balanceAmount: String(planAmount),
              payingAmount: String(item.amount),
              paymentStatus: "pending",
              paymentId: 0, // ← add this; use null if the column is nullable
              status: 0,
              created: new Date().toISOString().slice(0, 19).replace("T", " "),
            },
          });
          receiptId = created.id;
        }

        if (!orderReceiptItems[order.id]) orderReceiptItems[order.id] = [];
        orderReceiptItems[order.id].push({
          orderId: order.id,
          orderReceiptItemId: receiptId,
          paidDueDate: item.date,
          amount: item.amount,
        });
      }
    }

    // ── STEP 4: Collection Payments ───────────────────────────
    const ORDER_COLLECTION_PAYMENT_IDS = [];
    let paymentGatewayType = "manual";
    let quickPaymentMethod = 1;
    const data = {};

    // ✅ Generate ONCE before the loop — not inside it
    const paymentGatewayId = `SORDER${Date.now()}`;

    
    const {
      isTestAccount,
      isActive,
      permissions,
    } = await getTestAccountPaymentPermissions(customerId);

    const applyTestRestrictions = isTestAccount && isActive;

    const availableGateways = await prisma.amigoPaygateway.findMany({
      where: {
        status: 0,
        paymode: "Live",
      },
      orderBy: { id: "asc" },
    });

    const activeGateway =
      availableGateways.find((gateway) => {
        if (!applyTestRestrictions) return true;

        return isTestGatewayAllowed({
          permissions,
          module: "chit",
          gatewayName: gateway.gatewayName,
        });
      }) || null;

    if (applyTestRestrictions && !activeGateway) {
      return res.status(200).json({
        text: "Error",
        success: false,
        message:
          "No permitted active payment gateway is available for Chit dues payment.",
      });
    }

    let resolvedGateway = activeGateway?.gatewayName || "bank_transfer";


    for (const [orderIdStr, items] of Object.entries(orderReceiptItems)) {
      const orderId = Number(orderIdStr);
      const totalPaid = items.reduce((sum, i) => sum + Number(i.amount), 0);

      const latestRate = await prisma.amigoGoldRateHistory.findFirst({
        orderBy: { id: "desc" },
      });

      const order = await prisma.amigoChitOrder.findUnique({
        where: { id: orderId },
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

      const plan = order?.schemeId
        ? await prisma.amigoChitPlan.findFirst({
          where: { id: order.schemeId },
        })
        : null;

      const metalType = plan?.metalType?.toLowerCase() || "gold";
      const purity = plan?.purity || "22";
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
      const weight = parseFloat((totalPaid / rate).toFixed(4));

      const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");

      const existingPaymentCount = await prisma.amigoChitOrdersPayments.count({
        where: { orderId },
      });

      const payment = await prisma.amigoChitOrdersPayments.create({
        data: {
          orderId: orderId,
          customerId: String(customerId),
          instno: existingPaymentCount + 1,
          amount: String(totalPaid),
          goldRate: String(rate),
          goldWeight: String(weight),
          paymentMode: "online",
          paymentGatewayType: resolvedGateway,
          paymentStatus: 0,
          transactionStatus: "PENDING",
          phonepeRedemptionStatus: 0,
          source: "app",
          created: nowStr,
          otherData: JSON.stringify({ resolvedGateway }),
          receiptRefNo: `REC${Date.now()}${orderId}`, // ✅ keep here
          orderNumber: `ORD${Date.now()}${orderId}`, // ✅ keep here
        },
      });

      ORDER_COLLECTION_PAYMENT_IDS.push(payment.id);

      for (const item of items) {
        await prisma.amigoChitOrdersDueItems.update({
          where: { id: item.orderReceiptItemId },
          data: { paymentId: payment.id },
        });
      }
    }
    // ── STEP 5: Gateway payload ───────────────────────────────
    // ── Build gateway key map ─────────────────────────────
    // ── STEP 5: Gateway payload ───────────────────────────────
    if (!activeGateway || resolvedGateway === "bank_transfer") {
      quickPaymentMethod = 1;
      paymentGatewayType = "manual";
      data.payment_order_id = paymentGatewayId;
      data.sdkpayload = {};
      data.payload_data = {};
      data.phonepe_payload_data = {};
    } else {
      const result = await initiatePayment({
        gateway: resolvedGateway,
        orderId: paymentGatewayId,
        amount: totalAmount,
        userId: customerId,
        callbackPath: `/app-ccavenue-chit-dues-response`,
        extraParams: {
          merchant_param2: ORDER_COLLECTION_PAYMENT_IDS.join(","),
        },
      });

      quickPaymentMethod = result.payment_method;
      paymentGatewayType = resolvedGateway.toLowerCase();
      data.payment_order_id = paymentGatewayId;
      data.payload_data = result.payload_data || {};
      data.phonepe_payload_data = result.phonepe_payload_data || {};
      data.sdkpayload = result.sdkpayload || {};

      // ✅ Cache CCAvenue form HTML
      if (result._formHtml && result._orderId) {
        _ccavenueFormCache.set(result._orderId, result._formHtml);
        setTimeout(
          () => _ccavenueFormCache.delete(result._orderId),
          10 * 60 * 1000,
        );
      }
    }

    // update all payments with gateway info
    for (const paymentId of ORDER_COLLECTION_PAYMENT_IDS) {
      await prisma.amigoChitOrdersPayments.update({
        where: { id: paymentId },
        data: {
          paymentGatewayType: paymentGatewayType,
          otherData: JSON.stringify({
            gateway: paymentGatewayType,
            paymentGatewayId: paymentGatewayId,
            orderId: paymentGatewayId,
          }),
        },
      });
    }

    data.payment_method = quickPaymentMethod;
    data.total_amount = String(totalAmount);
    data.payment_order_ids = ORDER_COLLECTION_PAYMENT_IDS;

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data,
      paymentGatewayId,
    });
  } catch (err) {
    console.error("app-chit-pay-customer-dues error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

async function buildChitPaymentSuccessData(payment, { txnId, rate, grams } = {}) {
  const order = await prisma.amigoChitOrder.findUnique({
    where: { id: Number(payment.orderId) },
    select: { id: true, schemeId: true, instalmentAmount: true, totalPayable: true },
  });
  const plan = order
    ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
    : null;

  const isSilver = String(plan?.metalType || "").toLowerCase() === "silver";
  const metalName = isSilver ? "Silver" : "Gold";
  const money = (n) => `₹${Number(n || 0).toFixed(2)}`;

  const amount = Number(payment.amount || 0);
  const usedRate = Number(rate ?? payment.goldRate ?? 0);
  const usedGrams = Number(grams ?? payment.goldWeight ?? 0).toFixed(4);

  // payment method label + icon
  const mode = String(payment.paymentGatewayType || "");
  const od = (() => {
    try {
      return typeof payment.otherData === "string"
        ? JSON.parse(payment.otherData)
        : payment.otherData || {};
    } catch {
      return {};
    }
  })();
  const gatewayResponse = od?.gatewayResponse ?? od;
  const utr = extractUtr(gatewayResponse);
  const { vpa } = extractPaymentInfo(gatewayResponse);
  const upiApp = upiAppFromVpa(vpa);
  const methodLabel =
    /upi/i.test(mode) && upiApp ? `${upiApp} UPI` : paymentMethodLabel(mode, mode);

  const m = mode.toLowerCase();
  const methodImg = m.includes("phonepe") ? "phonepe.png"
    : m.includes("upi") ? "upi.png"
    : m.includes("card") ? "card.png"
    : m.includes("net") ? "netbanking.png"
    : m.includes("wallet") ? "wallet.png"
    : m.includes("avenue") ? "ccavenue.png"
    : null;

  const base = `${process.env.BASE_URL}/api/uploads`;

  return {
    order_id: String(payment.orderId),
    payment_id: String(payment.id),
    order_type: "chit",
    amount: String(amount),
    total_amount: String(amount),
    gold_grams: usedGrams,
    gold_rate: String(usedRate),
    navigate_receipt: String(payment.id),

    status_title: "Payment Successful!",
    status_sub_title: `Your chit instalment of ${money(amount)} has been received`,
    status_img_url: `${base}/payment_success.png`,
    payment_method_image_url: methodImg ? `${base}/${methodImg}` : "",

    payment_status_summary: [
     {
  key: "Transaction ID",
  value: String(
    utr ||
    txnId ||
    od?.transactionId ||
    od?.paymentGatewayId ||
    od?.orderId ||
    "-"
  ),
  is_total: false,
},
      { key: "Payment Method", value: methodLabel, is_total: false },
      { key: `${metalName} Saved`, value: `${usedGrams} g`, is_total: false },
      { key: `${metalName} Rate`, value: `${money(usedRate)}/g`, is_total: false },
      { key: "Total Amount", value: money(amount), is_total: true },
    ],
  };
}

// pay dues payment response check api
router.post("/app-chit-customer-dues-payment-status", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, payment_order_id, transaction_data, lang } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const customerId = Number(user_id);

    // ── Validate user ─────────────────────────────────────────
    const userExists = await prisma.amigoUsers.findUnique({
      where: { id: customerId },
      select: { id: true },
    });
    if (!userExists) {
      return res
        .status(200)
        .json({ text: "Error", message: "Incorrect login details." });
    }

    const failResponse = () =>
      res.status(200).json({
        text: "Success",
        message: "Payment Failed",
        data: {
          payment_status: false,
          payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_fail.png`,
          navigate_receipt: "",
        },
      });

    // ── 1. Find payment by payment_order_id (SORDER...) ───────
    let payment = null;

    if (payment_order_id) {
      // payment_order_id is stored inside otherData JSON
      const allPayments = await prisma.amigoChitOrdersPayments.findMany({
        where: { customerId: String(customerId) },
        orderBy: { id: "desc" },
        take: 50,
      });

      payment =
        allPayments.find((p) => {
          try {
            const od =
              typeof p.otherData === "string"
                ? JSON.parse(p.otherData)
                : p.otherData || {};
            return (
              String(od?.paymentGatewayId) === String(payment_order_id) ||
              String(od?.orderId) === String(payment_order_id)
            );
          } catch {
            return false;
          }
        }) || null;
    }

    // ── 2. Fallback: find by transaction_data ─────────────────
    if (!payment && transaction_data) {
      payment = await prisma.amigoChitOrdersPayments.findFirst({
        where: {
          customerId: String(customerId),
          transactionId: String(transaction_data),
        },
        orderBy: { id: "desc" },
      });
    }

    // ── 3. Not found → fail ───────────────────────────────────
    if (!payment) return failResponse();

    // ── 4. Already SUCCESS → return success directly ──────────
 if (
      payment.paymentStatus === 1 ||
      String(payment.transactionStatus).toUpperCase() === "SUCCESS"
    ) {
      const successData = await buildChitPaymentSuccessData(payment, {
        txnId: transaction_data,
      });

      return res.status(200).json({
        text: "Success",
        message: "Payment Done Successfully",
        data: {
          payment_status: true,
          payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_success.png`,
          navigate_receipt: String(payment.id),
          order_id: String(payment.orderId),
          ...successData,
        },
      });
    }
    // ── 5. Still PENDING → mark as SUCCESS + update due items ─
    // ── 5. Still PENDING → check gateway ─────────────────────
    const otherData = (() => {
      try {
        return typeof payment.otherData === "string"
          ? JSON.parse(payment.otherData)
          : payment.otherData || {};
      } catch {
        return {};
      }
    })();

    const gatewayType = (
      payment.paymentGatewayType ||
      otherData?.gateway ||
      ""
    ).toLowerCase();

    // Bank transfer → under review
    const isBankTransfer = [
      "manual",
      "cash",
      "bank_transfer",
      "bank transfer",
    ].includes(gatewayType);
    if (isBankTransfer) {
      return res.status(200).json({
        text: "Success",
        message:
          "Your payment is under review. Gold will be credited after admin approval.",
        data: {
          payment_status: false,
          payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_fail.png`,
          navigate_receipt: "",
        },
      });
    }

    // PhonePe → verify with PhonePe first
    if (gatewayType.includes("phonepe")) {
      try {
        const { client } = await getPhonePeClient();
        const ppOrderId = otherData?.paymentGatewayId || payment_order_id;
        const ppResponse = await client.getOrderStatus(ppOrderId);
        const state = (ppResponse.state || "").toUpperCase();

        console.log(
          "[dues-payment-status] PhonePe state:",
          state,
          "orderId:",
          ppOrderId,
        );

        if (state !== "COMPLETED") return failResponse();
      } catch (ppErr) {
        console.error(
          "[dues-payment-status] PhonePe check failed:",
          ppErr.message,
        );
        return failResponse();
      }
    }

    // All other gateways (CCAvenue etc.) → fall through and process
    const totalPaid = Number(payment.amount || 0);
    if (totalPaid <= 0) return failResponse();

    // fetch order
    const order = await prisma.amigoChitOrder.findUnique({
      where: { id: Number(payment.orderId) },
      select: {
        id: true,
        userId: true,
        schemeId: true,
        instalmentAmount: true,
        totalPayable: true,
        paymentMode: true,
        salesPerson: true,
      },
    });
    if (!order) return failResponse();

    // fetch plan for metal/purity
    const plan = await prisma.amigoChitPlan.findFirst({
      where: { id: order.schemeId },
    });

    const metalType = plan?.metalType?.toLowerCase() || "gold";
    const purity = plan?.purity || "22";

    // fetch latest rate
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
    const goldWeight = parseFloat((totalPaid / rate).toFixed(4));

    const now = new Date();
    const nowStr = now.toISOString().slice(0, 19).replace("T", " ");
  const paymentMethodMap = {
  manual: "cash",
  bank_transfer: "ONE",
  ccavenue: "ONE",
  razorpay: "ONE",
  phonepe: "ONE",
  online: "online",   // ← change "ONE" to "online"
  cash: "cash",
  upi: "ONE",
};

    const resolvedPaymentMethod =
      paymentMethodMap[(payment.paymentGatewayType || "").toLowerCase()] ||
      "cash";
    const claimedNow = await prisma.$transaction(async (tx) => {
      // ── Update payment → SUCCESS (only the first caller) ────
      const claim = await tx.amigoChitOrdersPayments.updateMany({
        where: { id: payment.id, paymentStatus: { not: 1 } },
        data: {
          paymentStatus: 1,
          transactionStatus: "SUCCESS",
          transactionId: transaction_data
            ? String(transaction_data)
            : undefined,
          goldRate: String(rate),
          goldWeight: String(goldWeight),
        },
      });
      if (claim.count === 0) return false; // already processed

      // ── Update all pending due items linked to this payment ─
      const dueItems = await tx.amigoChitOrdersDueItems.findMany({
        where: { paymentId: payment.id },
      });

      for (const item of dueItems) {
        const payingAmt = Number(item.payingAmount || item.amount || 0);
        const alreadyPaid = Number(item.paidAmount || 0);
        const newPaid = alreadyPaid + payingAmt;
        const balance = Math.max(0, Number(item.amount || 0) - newPaid);

        await tx.amigoChitOrdersDueItems.update({
          where: { id: item.id },
          data: {
            paidAmount: String(newPaid),
            balanceAmount: String(balance),
            paymentStatus: balance <= 0 ? "paid" : "partial",
            status: 1,
          },
        });

        // ── Create transaction record ───────────────────────
        await tx.amigoChitTransaction.create({
          data: {
            chitOrderId: order.id,
            paidDate: now,
            dueDate: item.paidDueDate ? new Date(item.paidDueDate) : now,
            time: now,
            amount: payingAmt,
            weight: parseFloat((payingAmt / rate).toFixed(4)),
            todayRate: rate,
            paymentMethod: resolvedPaymentMethod, // ✅ "cash" | "ONE" | "ZERO"
            paymentMode: {},
            collectedBy: String(customerId),
            salesPerson: order.salesPerson || "app",
          },
        });
      }
      return true;
    });

    if (claimedNow) {
      await sendChitPaymentNotification({
        chitOrderId: order.id,
        paymentId: payment.id,
        amount: totalPaid,
        rate,
        txnId: transaction_data ? String(transaction_data) : "",
        source: "chit_dues",
      });
    }

    // ── 6. Return success ─────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Payment Done Successfully",
      data: {
        payment_status: true,
        payment_status_icon: `${process.env.BASE_URL}/api/uploads/payment_success.png`,
        navigate_receipt: String(payment.id),
        order_id: String(payment.orderId),
      },
    });
  } catch (err) {
    console.error("app-chit-customer-dues-payment-status error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-buy-gold", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      used_wallet = 0,
      use_partial_payment = 0,
      delivery_method,
      coupon_code,
      notes,
      billing_id,
      shipping_id,
      use_referral_bonus = 0,
      device_diagnostics_info = {},
    } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required" });
    }

    const cleanUserId = Number(user_id);

    // ── 0. Normalize payload flags (same as app-cart-lists) ───
    const method = String(delivery_method || "")
      .toLowerCase()
      .trim();

    // door delivery → delivery charge + packing charges apply
    // store-pickup  → both are 0
    const isDoorDelivery = [
      "online",
      "delivery",
      "door-delivery",
      "door_delivery",
    ].includes(method);

    // used_wallet can arrive as 1, "1", true or "true"
    const useWallet = [1, "1", true, "true", 1].includes(used_wallet)
      || Number(used_wallet) === 1;

    // ── 1. Validate user ──────────────────────────────────────
    const user = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
    });
    if (!user) {
      return res
        .status(401)
        .json({ text: "Error", message: "Invalid credentials" });
    }

    // ── 2. KYC / Bank check ───────────────────────────────────
    const [kycDetails, bankDetails] = await Promise.all([
      prisma.amigoUserKyc.findFirst({ where: { userId: cleanUserId } }),
      prisma.amigoUserBank.findFirst({ where: { userId: cleanUserId } }),
    ]);

    const hasAadhar =
      kycDetails?.aadharNumberFrontPhoto && kycDetails?.aadharNumberBackPhoto;
    const hasPan =
      kycDetails?.panNumberFrontPhoto && kycDetails?.panNumberBackPhoto;

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) {
      return res
        .status(200)
        .json({ text: "Error", message: paymentWindow.message });
    }

    // ── 3. Charges + live rate ────────────────────────────────
    const [charges, mcxRates] = await Promise.all([
      prisma.amigoMetalOtherCharges.findFirst(),
      getMcxRates().catch(() => null),
    ]);

    if (!mcxRates) {
      return res
        .status(500)
        .json({ text: "Error", message: "Unable to fetch live rates" });
    }

    const currentGoldRate = mcxRates.gold["24K"];

    const userSaveOrderForBuy = await prisma.digigoldOrder.findFirst({
      where: {
        userId: cleanUserId,
        metalType: { in: ["gold", "GOLD"] },
        orderType: { in: ["save", "sip"] },
      },
      orderBy: { id: "asc" },
      select: { caratType: true },
    });

    const purityMapBuy = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
    };
    const userCaratBuy = userSaveOrderForBuy?.caratType || "24K";
    const purityMultBuy = purityMapBuy[userCaratBuy] || 1;
    const effectiveGoldRate = currentGoldRate * purityMultBuy;

    const gstPercent = Number(charges?.buyMetalTax || 3);
    const deliveryCharge = Number(charges?.deliveryCharge || 0);
    const isFreeDelivery =
      charges?.freeDelivery === true || charges?.freeDelivery == 1;
    const deliveryPeriod = Number(charges?.deliveryPeriod || 7);

    const buyExtraCharges = Array.isArray(charges?.buyCharges)
      ? charges.buyCharges.filter((c) => Number(c.value) > 0)
      : [];

    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: {
        userId: cleanUserId,
        isChecked: true,
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
      orderBy: { created: "desc" },
    });

    if (!cartItems || cartItems.length === 0) {
      return res
        .status(200)
        .json({ text: "Error", message: "No Products in Cart" });
    }

    // ── 5. Fetch products ─────────────────────────────────────
    const productIds = [
      ...new Set(
        cartItems.map((i) => parseInt(i.productId)).filter((id) => !isNaN(id)),
      ),
    ];

    const allProducts = productIds.length
      ? await prisma.amigoProducts.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          productName: true,
          proImg: true,
          status: true,
          categoryId: true,
          sku: true,
          weight: true,
          wastage: true,
          goldType: true,
          hallmark: true,
        },
      })
      : [];

    const productsById = {};
    for (const p of allProducts) productsById[p.id] = p;

    // ── 6. Sold out check ─────────────────────────────────────
    const soldOut = cartItems.some((item) => {
      const product = productsById[parseInt(item.productId)];
      return product?.status === "0" || product?.status === 0;
    });

    if (soldOut) {
      return res.status(200).json({
        text: "Error",
        message:
          "Some products in your cart are no longer available. Please review your cart and try again",
      });
    }

    // ── 7. Addresses ──────────────────────────────────────────
    const shippingSelect = {
      id: true,
      fullName: true,
      address1: true,
      address2: true,
      city: true,
      state: true,
      country: true,
      postalCode: true,
      phone: true,
      primary: true,
      addressType: true,
    };

    const billingSelect = {
      id: true,
      billAddFullName: true,
      billAddStreetAddress: true,
      billAddLocality: true,
      billAddCity: true,
      billAddState: true,
      billAddCountry: true,
      billAddPostalCode: true,
    };

    const [shippingAddress, billingAddress] = await Promise.all([
      shipping_id
        ? prisma.amigoShippingAddress.findFirst({
          where: { id: Number(shipping_id), userId: cleanUserId },
          select: shippingSelect,
        })
        : prisma.amigoShippingAddress.findFirst({
          where: { userId: cleanUserId },
          orderBy: [{ primary: "desc" }, { id: "desc" }],
          select: shippingSelect,
        }),
      billing_id
        ? prisma.amigoUserBillingAddress.findFirst({
          where: { id: Number(billing_id), userId: cleanUserId },
          select: billingSelect,
        })
        : prisma.amigoUserBillingAddress.findFirst({
          where: { userId: cleanUserId },
          select: billingSelect,
        }),
    ]);

    // Separate formatters for shipping vs billing
    const formatShippingAddress = (addr) =>
      addr
        ? {
          id: addr.id,
          name: addr.fullName ?? user.fullName ?? "",
          phone: addr.phone ?? user.phoneNumber ?? "",
          address: [addr.address1, addr.address2].filter(Boolean).join(", "),
          city: addr.city ?? "",
          state: addr.state ?? "",
          pincode: String(addr.postalCode ?? ""),
          country: addr.country ?? "",
        }
        : null;

    const formatBillingAddress = (addr) =>
      addr
        ? {
          id: addr.id,
          name: addr.billAddFullName ?? user.fullName ?? "",
          phone: user.phoneNumber ?? "",
          address: [addr.billAddStreetAddress, addr.billAddLocality]
            .filter(Boolean)
            .join(", "),
          city: addr.billAddCity ?? "",
          state: addr.billAddState ?? "",
          pincode: String(addr.billAddPostalCode ?? ""),
          country: addr.billAddCountry ?? "",
        }
        : null;

    // ── 8. Compute cart totals ────────────────────────────────
    let subTotal = 0;
    let giftTotal = 0; // changed (gift cards in cart: no GST, no metal weight)
    let totalOtherCharges = 0;
    let totalWastageCharges = 0;
    let totalHallmark = 0;
    let totalStone = 0;
    let totalGold = 0;

    const metalLines = [];

    const orderItems = cartItems.map((item) => {
      const qty = Number(item.quantity || 1);
      const gold = Number(item.weight || 0);
      const metal = String(item.metalType || "").toLowerCase();
      const purity = Number(item.purity || 0);
      const purityPct = purity > 0 ? purity : 100; // "HK" → 0 → fallback to 100
      const rate =
        metal === "silver"
          ? mcxRates.silver * (purityPct / 100)
          : effectiveGoldRate;

      // changed: detect gift card items (same rule as the cart endpoints)
      const isGift =
        String(item.itemType || "").toLowerCase() === "gift" ||
        Number(item.giftId || 0) > 0;

      const making = Number(item.makingCharges || 0);
      const discount = Number(item.discountAmount || 0);
      const tax = Number(item.productTaxCost || item.tax || 0);

      const liveTotal = parseFloat(
        (gold * rate * qty + making * qty - discount).toFixed(2),
      );
      const itemTotal = liveTotal > 0 ? liveTotal : Number(item.total || 0);

      // changed: gift items go to giftTotal, only metal items go to subTotal / totalGold
      if (isGift) {
        giftTotal += itemTotal;
      } else {
        subTotal += itemTotal;
        totalGold += gold * qty;
        metalLines.push({
          productId: String(item.productId),
          total: itemTotal,
        });
      }

      return {
        userId: cleanUserId,
        productId: String(item.productId),
       productItemId: item.productItemId ? Number(item.productItemId) : null,
        attributeValueId: null,
       gold: String(parseFloat(gold.toFixed(4))),
        goldRate: String(parseFloat(Number(rate).toFixed(2))),
        goldType: isGift ? null : (item.purity ?? null),
        attributeValue: isGift ? null : (item.attributeValues ?? null),
        price: String(parseFloat((gold * rate).toFixed(2))),
        quantity: String(qty),
        amount: String(parseFloat((gold * rate).toFixed(2))),
        tax: String(tax),
        othercharges: "0",
        wastage: "0",
        wastagecharges: "0",
        total: String(parseFloat(itemTotal.toFixed(2))),
        giftId: item.giftId ? String(item.giftId) : null,
        productDiscount: String(discount),
        productDiscountAmount: String(discount),
        data: item.itemType ?? null,
        returnStatus: "0",
      };
    });

    // ── 11. Coupon discount ───────────────────────────────────
    // ── Coupon discount (same rules as app-cart-lists) ────────
    let couponDiscount = 0;
    let couponData = null;

    if (coupon_code && String(coupon_code).trim()) {
      const todayStr = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      });
      const toStr = (d) => {
        if (!d) return null;
        if (typeof d === "string") return d.slice(0, 10);
        const dt = new Date(d);
        return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
      };

      const candidates = await prisma.amigoCouponCode.findMany({
        where: {
          status: 0,
          couponLabel: {
            equals: String(coupon_code).trim(),
            mode: "insensitive",
          },
        },
        include: {
          couponUsers: { select: { userId: true } },
          couponProducts: { select: { productId: true } },
        },
      });

      couponData =
        candidates.find((c) => {
          const from = toStr(c.fromDate);
          const to = toStr(c.toDate);
          if (from && from > todayStr) return false;
          if (to && to < todayStr) return false;
          if (
            c.customerScope === "particular" &&
            !c.couponUsers.some((u) => u.userId === cleanUserId)
          )
            return false;
          return true;
        }) || null;

      if (!couponData) {
        return res
          .status(200)
          .json({ text: "Error", message: "Invalid or expired coupon" });
      }

      const couponProductIds = couponData.couponProducts.map((p) =>
        String(p.productId),
      );
      const eligibleBase = metalLines
        .filter(
          (l) =>
            couponProductIds.length === 0 ||
            couponProductIds.includes(l.productId),
        )
        .reduce((s, l) => s + l.total, 0);

      const val = Number(couponData.priceValue || 0);
      const raw =
        couponData.discountType === 1 ? (eligibleBase * val) / 100 : val;
      couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

      if (couponDiscount <= 0) {
        return res.status(200).json({
          text: "Error",
          message: "Coupon not applicable to items in your cart",
        });
      }
    }

    // ── 9. Packing / extra charges — door delivery ONLY ───────
    let extraChargesTotal = 0;
    if (isDoorDelivery && subTotal > 0) {
      const chargeBase = Math.max(0, subTotal - couponDiscount);
      for (const charge of buyExtraCharges) {
        const val = Number(charge.value || 0);
        const isPercent = charge.type
          ? ["percent", "percentage", "%"].includes(
            String(charge.type).toLowerCase(),
          )
          : true;
        extraChargesTotal += isPercent ? (chargeBase * val) / 100 : val;
      }
    }
    totalOtherCharges += extraChargesTotal;

    // ── 10. Delivery cost — door delivery ONLY ────────────────
    let shippingCost = 0;
    if (isDoorDelivery && subTotal > 0) {
      shippingCost = isFreeDelivery ? 0 : deliveryCharge;
    }

    // ── 12. Referral bonus ────────────────────────────────────
    let usedReferralBonusAmount = 0;
    if (Number(use_referral_bonus) === 1 && user.referBy) {
      const referralSettings = await prisma.amigoReferralSettings.findFirst();
      if (
        referralSettings?.saveBonusEnabled === "1" &&
        subTotal >= Number(referralSettings?.minSaveAmount || 0)
      ) {
        usedReferralBonusAmount =
          referralSettings.saveBonusType === "percent"
            ? (subTotal * Number(referralSettings.saveBonusValue || 0)) / 100
            : Number(referralSettings.saveBonusValue || 0);
      }
    }

    // ── 13. Compute totals ────────────────────────────────────
    const offerAmount = couponDiscount + usedReferralBonusAmount;
    const netTotal =
      subTotal + totalWastageCharges + totalHallmark + totalStone;
    const taxAmount = parseFloat(
      (((netTotal - offerAmount) * gstPercent) / 100).toFixed(2),
    );
    const grandTotal = parseFloat(
      (
        netTotal +
        taxAmount +
        totalOtherCharges +
        shippingCost +
        giftTotal -
        offerAmount
      ) // changed: + giftTotal (untaxed)
        .toFixed(2),
    );

    // ── KYC check ─────────────────────────────────────────────
    const kycSettings = await prisma.amigoKycSettings.findUnique({
      where: { type: "BUY_GOLD" },
    });

    if (
      kycSettings &&
      Number(kycSettings.kycMandatory) === 1 &&
      grandTotal > Number(kycSettings.minimumAmount)
    ) {
      const missing = [];
      if (kycSettings.aadhaarMandatory && !hasAadhar) missing.push("Aadhaar");
      if (kycSettings.panMandatory && !hasPan) missing.push("PAN");

      if (missing.length) {
        return res.status(200).json({
          text: "Error",
          message: `Please complete ${missing.join(", ")} verification to buy above ₹${Number(kycSettings.minimumAmount)}`,
          data: { redirect: "kyc", navigate: "kyc", missing_kyc: missing },
        });
      }
    }

    // ── 14. Build summary ─────────────────────────────────────
    const summary = [
      { name: "Sub Total", value: subTotal.toFixed(2) },
      ...(giftTotal > 0
        ? [{ name: "Gift Card", value: giftTotal.toFixed(2) }]
        : []), // changed
      { name: "Wastage Charges", value: totalWastageCharges.toFixed(2) },
      { name: "Hallmark", value: totalHallmark.toFixed(2) },
      { name: "Stone Charges", value: totalStone.toFixed(2) },
      { name: "Net Total", value: netTotal.toFixed(2) },
      { name: "Offer Amount", value: offerAmount.toFixed(2) },
      { name: "Tax", value: taxAmount.toFixed(2) },
      { name: "Other Charges", value: totalOtherCharges.toFixed(2) },
      { name: "Shipping Cost", value: shippingCost.toFixed(2) },
      { name: "Total", value: grandTotal.toFixed(2) },
    ];

    const toReportData = (rows) =>
      rows.map((item) => ({
        name: item.name
          .toLowerCase()
          .replace(/ /g, "_")
          .replace(/[^a-z_]/g, ""),
        value: item.value,
      }));

    const reportData = toReportData(summary);

    const purchasedMetals = new Set(
      cartItems
        .filter(
          (item) =>
            String(item.itemType || "").toLowerCase() !== "gift" &&
            Number(item.giftId || 0) <= 0,
        )
        .map((item) => String(item.metalType || "").toLowerCase())
        .filter((metal) => metal === "gold" || metal === "silver"),
    );
    const orderMetalType =
      purchasedMetals.size === 1 && purchasedMetals.has("silver")
        ? "SILVER"
        : "GOLD";

    // ── 15. Create order ──────────────────────────────────────
    const orderNo = await generateOrderNo("BUY", prisma);

    const order = await prisma.amigoOrders.create({
      data: {
        userId: cleanUserId,
        orderNumber: orderNo,
        orderType: "buy_gold",
        metalOrderType: "buy_gold",
        currentGoldRate: String(
          orderMetalType === "SILVER" ? mcxRates.silver : currentGoldRate,
        ),
        quantity: "1",
        price: "0",
        productId: BigInt(parseInt(cartItems[0]?.productId) || 0),
        planId: 0,
        subscriptionId: 0,
        metalType: orderMetalType,
        gold: String(totalGold),
        sumtotal: grandTotal,
        subTotal: String(parseFloat(subTotal.toFixed(2))),
        tax: taxAmount,
        othercharges: String(totalOtherCharges),
        shippingcost: String(shippingCost),
        wastagecharges: String(totalWastageCharges),
        hallmarkcharges: String(totalHallmark),
        stonecharges: String(totalStone),
        netTotal: String(netTotal),
        offeramount: String(offerAmount),
        total: String(grandTotal),
        claimAmount: "0",
        shippingcountry: "",
        shippingcity: "",
        shippingstate: "",
        processedNote: "",
        readyToShipNote: "",
        shippingNote: "",
        deliveredNote: "",
        cancelReqNote: "",
        cancelledNote: "",
        note: Buffer.from(""),
        trackingId: "",
        paymentType: "online",
        orderStatus: "Pending",
        buyGoldPaymentStatus: "Pending",
        saveGoldPaymentStatus: "Pending",
        receivedStatus: "0",
        returnStatus: "0",
        shippingAddress: JSON.stringify(formatShippingAddress(shippingAddress)),
        billingAddress: JSON.stringify(formatBillingAddress(billingAddress)),
        shippingStatus: "Processing",
        paymentStatus: 0,
        latestBuyGold: 2,
        deliveryMethod: delivery_method ?? "pickup",
        couponCode: couponData ? couponData.couponLabel : "",
        notes: notes ?? "",
        extraChargesValues: JSON.stringify(
          isDoorDelivery ? buyExtraCharges : [],
        ),
        summary: JSON.stringify(summary),
        initialInvoiceSummary: JSON.stringify(summary),
        reportData: JSON.stringify(reportData),
        useReferralBonus: String(use_referral_bonus),
        usedReferralBonusAmount: String(usedReferralBonusAmount),
        eligibleStartDate: new Date(),
        created: new Date(),
      },
    });

    // ── 16. Create order items ────────────────────────────────

    // strip NUL (0x00) characters from every string, Postgres rejects them
    const stripNul = (v) => {
      if (typeof v === "string") return v.replace(/\u0000/g, "");
      if (Array.isArray(v)) return v.map(stripNul);
      if (
        v &&
        typeof v === "object" &&
        Object.getPrototypeOf(v) === Object.prototype
      )
        return Object.fromEntries(
          Object.entries(v).map(([k, x]) => [
            k.replace(/\u0000/g, ""),
            stripNul(x),
          ]),
        );
      return v;
    };

    // order_id is a varchar column, so it must be sent as a string
       // columns limited to varchar(25) in amigo_order_items
   const SHORT_COLS = [
    "giftId", "productDiscount", "productDiscountAmount", "indtotal",
    "productShippingCost", "productTaxCost", "goldType",
    "attributeValueId", "gold", "goldRate", "price", "quantity", "amount",
    "tax", "othercharges", "total", "wastage", "wastagecharges",
    "wastageDiscount", "wastageDiscountAmount",
  ];

    const rows = orderItems.map((item) => {
      const row = stripNul({ ...item, orderId: String(order.id) });
      for (const col of SHORT_COLS) {
        if (typeof row[col] === "string" && row[col].length > 25) {
          console.warn(`order item ${col} too long (${row[col].length}), trimmed`);
          row[col] = row[col].slice(0, 25);
        }
      }
      return row;
    });

    try {
      await prisma.amigoOrderItems.createMany({ data: rows });
    } catch (itemsErr) {
      console.error("order items create failed:", itemsErr);
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: { orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
      });
      return res.status(500).json({
        text: "Error",
        message: itemsErr.message,
      });
    }

    let pendingOrderAmount = grandTotal;
    let walletTxnId = null;
    let usedWalletAmount = 0;
    let usedWalletGold = 0;
    let usedWalletSilver = 0;
    let finalSummary = summary;
    const walletDebits = []; // used for refund if the gateway fails

    //     if (useWallet && grandTotal > 0) {
    //       // net gold grams in wallet (debits are stored as negative grams)
    //  const walletTotals = await getWalletTotals(prisma, cleanUserId);
    // const walletGrams = walletTotals.gold.grams;
    // const walletBalance = parseFloat((walletGrams * effectiveGoldRate).toFixed(2));


    //       if (walletGrams > 0 && walletBalance > 0) {
    //         // wallet is deducted from grandTotal
    //         // (includes delivery + packing for door delivery, 0 of both for pickup)
    //         usedWalletAmount = Math.min(walletBalance, grandTotal);

    //         // avoid a remainder under ₹1 (payment gateways reject it)
    //         const remainder = grandTotal - usedWalletAmount;
    //         if (remainder > 0 && remainder < 1) {
    //           usedWalletAmount = walletBalance >= grandTotal
    //             ? grandTotal
    //             : parseFloat((grandTotal - 1).toFixed(2));
    //         }
    //         usedWalletAmount = parseFloat(usedWalletAmount.toFixed(2));

    //         usedWalletGold = parseFloat((usedWalletAmount / effectiveRate2).toFixed(4));

    //         // never deduct more grams than available
    //         if (usedWalletGold > walletGrams) {
    //           usedWalletGold = walletGrams;
    //           usedWalletAmount = parseFloat((walletGrams * effectiveRate2).toFixed(2));
    //         }

    //         pendingOrderAmount = parseFloat(Math.max(0, grandTotal - usedWalletAmount).toFixed(2));



    //         finalSummary = [
    //           ...summary,
    //           { name: "Wallet Deduction", value: `-${usedWalletAmount.toFixed(2)}` },
    //           { name: "Amount to Pay", value: pendingOrderAmount.toFixed(2) },
    //         ];

    //         await prisma.amigoOrders.update({
    //           where: { id: order.id },
    //           data: {
    //             walletTransactions: JSON.stringify({
    //               status: "pending",
    //               amount: usedWalletAmount,
    //               gold: usedWalletGold,
    //               rate: effectiveRate2,
    //               gst: gstPercent,
    //             }),
    //             summary: JSON.stringify(finalSummary),
    //             initialInvoiceSummary: JSON.stringify(finalSummary),
    //             reportData: JSON.stringify(toReportData(finalSummary)),
    //           },
    //         });
    //       }
    //     }

    // ── 18. Active payment gateway ────────────────────────────
    // Replace the entire wallet block (after grandTotal is computed)
    if (useWallet && grandTotal > 0) {
      // ✅ use same helper as cart-lists and wallet-checkout
      const walletTotals = await getWalletTotals(prisma, cleanUserId);
      const walletGrams = walletTotals.gold.grams;
      const walletBalance = parseFloat((walletGrams * effectiveGoldRate).toFixed(2));

      console.log("[WALLET CHECK]", { walletGrams, walletBalance, grandTotal });

      if (walletGrams > 0 && walletBalance > 0) {
        usedWalletAmount = Math.min(walletBalance, grandTotal);

        // avoid remainder under ₹1
        const remainder = grandTotal - usedWalletAmount;
        if (remainder > 0 && remainder < 1) {
          usedWalletAmount = walletBalance >= grandTotal
            ? grandTotal
            : parseFloat((grandTotal - 1).toFixed(2));
        }
        usedWalletAmount = parseFloat(usedWalletAmount.toFixed(2));

        usedWalletGold = parseFloat((usedWalletAmount / effectiveGoldRate).toFixed(4));

        // never deduct more grams than available
        if (usedWalletGold > walletGrams) {
          usedWalletGold = walletGrams;
          usedWalletAmount = parseFloat((walletGrams * effectiveGoldRate).toFixed(2));
        }

        pendingOrderAmount = parseFloat(
          Math.max(0, grandTotal - usedWalletAmount).toFixed(2)
        );
        if (usedWalletAmount > 0) {
          walletDebits.push({
            metal: "GOLD",
            grams: usedWalletGold,
            amount: usedWalletAmount,
            rate: effectiveGoldRate,
          });
        }

        finalSummary = [
          ...summary,
          { name: "Wallet Deduction", value: `-${usedWalletAmount.toFixed(2)}` },
          { name: "Amount to Pay", value: pendingOrderAmount.toFixed(2) },
        ];

        await prisma.amigoOrders.update({
          where: { id: order.id },
          data: {
            walletTransactions: JSON.stringify({
              status: "pending",
              amount: usedWalletAmount,
              gold: usedWalletGold,
              rate: effectiveGoldRate,
              gst: gstPercent,
            }),
            summary: JSON.stringify(finalSummary),
            initialInvoiceSummary: JSON.stringify(finalSummary),
            reportData: JSON.stringify(toReportData(finalSummary)),
          },
        });
      } else {
        console.log("[WALLET] No balance available — skipping deduction");
      }
    }

    // const activeGateway = await prisma.amigoPaygateway.findFirst({
    //   where: { status: 0, paymode: "Live" },
    //   orderBy: { id: "asc" },
    // });

    const { isTestAccount, isActive, permissions } = await getTestAccountPaymentPermissions(cleanUserId);

    const applyTestRestrictions = isTestAccount && isActive;

    const eligibleGateways = await prisma.amigoPaygateway.findMany({
      where: {
        status: 0,
        paymode: "Live",
      },
      orderBy: { id: "asc" },
    });

    const isGatewayAllowed = (gatewayName) => {
      if(!applyTestRestrictions) return true;

      return isTestGatewayAllowed({
        permissions,
        module: "buy_order",
        gatewayName,
      });
    };

    const activeGateway = eligibleGateways.find((gateway) => 
      isGatewayAllowed(gateway.gatewayName)
    );

    if (!activeGateway && applyTestRestrictions) {
      return res.status(200).json({
        text: "Error",
        success: false,
        message:
          "No permitted active payment gateway is available for your Buy Gold order.",
      });
    }

    const parseGatewayKeys = (keysArr, valuesArr) => {
      const keys = String(keysArr || "").replace(/[{}]/g, "").split(",");
      const values = String(valuesArr || "").replace(/[{}]/g, "").split(",");
      const result = {};
      keys.forEach((k, i) => (result[k.trim()] = (values[i] || "").trim()));
      return result;
    };

    const gatewayKeys2 = activeGateway
      ? parseGatewayKeys(activeGateway.gatewayKeys, activeGateway.gatewayValues)
      : {};

    // Resolve gateway name → payment method number
    let quickPaymentMethod = 4;
    let resolvedGateway = "manual";

    if (activeGateway) {
      const gn = (activeGateway.gatewayName || "").toLowerCase();
      resolvedGateway = activeGateway.gatewayName;
      if (gn.includes("phonepe")) quickPaymentMethod = 3;
      else if (gn.includes("razorpay")) quickPaymentMethod = 1;
      else if (gn.includes("ccavenue") || gn.includes("cc avenue"))
        quickPaymentMethod = 8;
      else if (gn.includes("hdfc")) quickPaymentMethod = 2;
      else if (gn.includes("juspay")) quickPaymentMethod = 6;
    }

    // ── 19. Initiate payment ──────────────────────────────────
    let paymentOrderId = "";
    let buyPaymentMethod = quickPaymentMethod;
    let extraPaymentData = {};

    // Order is marked PAID only when the wallet fully covered the total
    const paidByWalletOnly =
      useWallet && usedWalletAmount > 0 && pendingOrderAmount <= 0;
    let paidWalletOrder = null;

    if (paidByWalletOnly) {
      paymentOrderId = `USEDWALLET${order.id}_${Date.now()}_${cleanUserId}`;
      buyPaymentMethod = 0;
      extraPaymentData = {
        payload_data: {},
        phonepe_payload_data: {},
        sdkpayload: {},
      };

      const paidOrder = await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paymentStatus: 1,
          orderStatus: "Processing",
          buyGoldPaymentStatus: "Processing",
          paidAmount: String(usedWalletAmount),
          paymentOrderId: paymentOrderId,
          paymentGatewayType: resolvedGateway.toLowerCase().trim(),
        },
      });
      paidWalletOrder = paidOrder;

      // ── Deduct wallet now that the order is paid ──
      try {
        let w = {};
        try {
          w = JSON.parse(paidOrder.walletTransactions || "{}");
        } catch {
          w = {};
        }

        if (w.status === "pending" && Number(w.gold) > 0) {
          // duplicate guard: one wallet debit per buy order (was keyed on the old fixed transaction id)
          const alreadyDone = await prisma.digiWalletTransaction.findFirst({
            where: {
              userId: paidOrder.userId,
              orderType: "buy",
              creditType: "debit",
              notes: `Wallet used for buy order ${paidOrder.orderNumber}`,
            },
          });

          if (!alreadyDone) {
            const freshTotals = await getWalletTotals(prisma, paidOrder.userId);
            const walletGramsNow = freshTotals.gold.grams;
            const rate = Number(w.rate) || 0;
            const gold = Math.min(Number(w.gold), walletGramsNow);

            if (gold > 0 && rate > 0) {
              const amount =
                gold === Number(w.gold)
                  ? Number(w.amount)
                  : parseFloat((gold * rate).toFixed(2));
              const balanceAfter = Math.max(0, walletGramsNow - gold);

              const txn = await prisma.digiWalletTransaction.create({
                data: {
                  userId: paidOrder.userId,
                  transactionId: await generateTxnId(prisma), // Prefix Management -> TRANSACTION
                  metalType: "GOLD",
                  txnType: "wallet_amount",
                  creditType: "debit",
                  status: "success",
                  goldGrams: -gold,
                  amount: -amount,
                  goldRate: rate,
                  balanceAfter,
                  interestBaseAfter: balanceAfter,
                  orderType: "buy",
                  refOrderId: null,
                  notes: `Wallet used for buy order ${paidOrder.orderNumber}`,
                },
              });

              await prisma.amigoOrders.update({
                where: { id: paidOrder.id },
                data: {
                  walletTransactions: JSON.stringify({
                    ...w,
                    status: "deducted",
                    wallet_id: txn.id.toString(),
                    gold,
                    amount,
                  }),
                },
              });
            }
          }
        }
      } catch (walletErr) {
        console.error("[WALLET DEDUCT]", walletErr.message);
      }

      // Give referral bonus immediately since payment is complete
      try {
        await giveBuyReferralBonuses({ userId: cleanUserId, order: paidOrder });
      } catch (bonusErr) {
        console.error("[BUY REF BONUS]", bonusErr);
      }
    } else {
      // Remaining amount (full total, or total minus wallet) goes to the gateway.
      // paymentStatus stays 0 (unpaid) until the gateway confirms.
      try {
        switch (String(quickPaymentMethod)) {
          case "1": {
            // Razorpay
            const razorRes = await fetch("https://api.razorpay.com/v1/orders", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Basic ${Buffer.from(
                  `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
                ).toString("base64")}`,
              },
              body: JSON.stringify({
                amount: Math.round(pendingOrderAmount * 100),
                currency: "INR",
                receipt: orderNo,
                notes: { key1: "buy gold", key2: orderNo },
              }),
            });
            const razorData = await razorRes.json();
            paymentOrderId = razorData.id;
            buyPaymentMethod = 1;
            extraPaymentData = {
              payload_data: {
                order_id: razorData.id,
                amount: Math.round(pendingOrderAmount * 100),
              },
              phonepe_payload_data: {},
              sdkpayload: {},
            };
            break;
          }

          case "3": {
            // PhonePe needs a fresh merchantOrderId on every attempt
            const phonePeOrderId = `${orderNo}-${Date.now()}`;
            paymentOrderId = phonePeOrderId;

            const pp = await Promise.race([
              initiatePayment({
                gateway: resolvedGateway,
                order,
                userId: cleanUserId,
                orderId: phonePeOrderId,
                amount: pendingOrderAmount,
              }),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error("PhonePe timeout")), 15000),
              ),
            ]);

            if (!pp?.phonepe_payload_data?.token) {
              throw new Error("PhonePe returned no token");
            }

            buyPaymentMethod = 3;
            extraPaymentData = {
              payload_data: pp.payload_data || {},
              phonepe_payload_data: pp.phonepe_payload_data || {},
              sdkpayload: pp.sdkpayload || {},
            };
            break;
          }

          case "8": {
            // CCAvenue
            const crypto2 = require("crypto");
            const merchantId = gatewayKeys2["Merchant_ID"] || "";
            const accessCode = gatewayKeys2["Access_Code"] || "";
            const workingKey = gatewayKeys2["Working_Key"] || "";

            paymentOrderId = `CCAVENUE_${orderNo}_${Date.now()}`;

            const redirectUrl = `${process.env.BASE_URL}/api/ccavenue-buy-response`;
            const cancelUrl = `${process.env.BASE_URL}/api/ccavenue-buy-cancel`;

            const plainText = [
              `merchant_id=${merchantId}`,
              `order_id=${paymentOrderId}`,
              `currency=INR`,
              `amount=${pendingOrderAmount.toFixed(2)}`,
              `redirect_url=${redirectUrl}`,
              `cancel_url=${cancelUrl}`,
              `language=EN`,
              `merchant_param1=${cleanUserId}`,
              `merchant_param2=${orderNo}`,
            ].join("&");

            const key2 = Buffer.from(workingKey, "hex");
            const iv2 = Buffer.alloc(16, 0);
            const cipher2 = crypto2.createCipheriv("aes-128-cbc", key2, iv2);
            let encRequest2 = cipher2.update(plainText, "utf8", "hex");
            encRequest2 += cipher2.final("hex");

            buyPaymentMethod = 8;
            extraPaymentData = {
              payload_data: {
                merchant_id: merchantId,
                access_code: accessCode,
                enc_request: encRequest2,
              },
              sdkpayload: {
                accessCode,
                encRequest: encRequest2,
                paymentEnvironment: "live",
                encryptionMode: "aes128",
              },
              phonepe_payload_data: {},
            };
            break;
          }

          case "4":
          default: {
            paymentOrderId = `CUSTOM_${Date.now()}_${order.id}`;
            buyPaymentMethod = 4;
            extraPaymentData = {
              payload_data: {},
              phonepe_payload_data: {},
              sdkpayload: {},
            };
            break;
          }
        }
      } catch (gatewayErr) {
        console.error("Payment gateway error:", gatewayErr);

        if (String(quickPaymentMethod) === "3") {
          await prisma.amigoOrders.update({
            where: { id: order.id },
            data: { orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
          });

          // refund the wallet amount that was already debited
          for (const d of walletDebits) {
            try {
              await prisma.digiWalletTransaction.create({
                data: {
                  userId: cleanUserId,
                  transactionId: await generateTxnId(prisma), // Prefix Management -> TRANSACTION
                  metalType: d.metal,
                  txnType: "wallet_amount",
                  creditType: "credit",
                  status: "success",
                  goldGrams: d.grams,
                  amount: d.amount,
                  goldRate: d.rate,
                  orderType: "buy",
                  notes: `Refund: gateway failed for ${orderNo}`,
                },
              });
            } catch (e) {
              console.error("wallet refund failed:", e.message);
            }
          }

          return res.status(502).json({
            text: "Error",
            message: "Unable to start PhonePe payment. Please try again.",
            debug: gatewayErr.message, // remove after fixing
          });
        }

        paymentOrderId = `FALLBACK_${Date.now()}_${order.id}`;
        extraPaymentData = {
          payload_data: {},
          phonepe_payload_data: {},
          sdkpayload: {},
        };
      }

      // amount still to be paid via gateway (payment status NOT marked paid)
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paidAmount: String(pendingOrderAmount),
          paymentOrderId: paymentOrderId,
          paymentGatewayType: resolvedGateway.toLowerCase().trim(),
        },
      });
    }

    // ── 20. Respond FIRST (no PDF generation) ─────────────────

    res.status(200).json({
      text: "Success",
      message: "Order Created successfully",
      data: {
        order_id: orderNo,
        payment_order_id: paymentOrderId,
        buy_payment_method: String(buyPaymentMethod),
        payment_use: 1,
        pending_amount: pendingOrderAmount.toFixed(2),
        amount_to_pay: pendingOrderAmount.toFixed(2),
        delivery_method: isDoorDelivery ? "online" : "store-pickup",
        used_wallet: useWallet,
        used_wallet_amount: usedWalletAmount.toFixed(2),
        used_wallet_gold: usedWalletGold.toFixed(4),
        used_wallet_silver: usedWalletSilver.toFixed(4),
        sub_total: subTotal.toFixed(2),
        gift_card_amount: giftTotal.toFixed(2), // changed (new field)
        tax: taxAmount.toFixed(2),
        wastage_charges: totalWastageCharges.toFixed(2),
        hallmark_charges: totalHallmark.toFixed(2),
        stone_charges: totalStone.toFixed(2),
        net_total: netTotal.toFixed(2),
        offer_amount: offerAmount.toFixed(2),
        coupon_discount: couponDiscount.toFixed(2),
        other_charges: totalOtherCharges.toFixed(2),
        shipping_cost: shippingCost.toFixed(2),
        grand_total: grandTotal.toFixed(2),
        delivery_period: deliveryPeriod,
        summary: finalSummary,
        shipping_address: formatShippingAddress(shippingAddress),
        billing_address: formatBillingAddress(billingAddress),
        payment_required: pendingOrderAmount > 0,
        payment_status: paidByWalletOnly ? "paid" : "pending",
        ...extraPaymentData,
      },
    });

    // ── 21. Background work (user is no longer waiting) ───────
    setImmediate(async () => {
      try {
        await createUserActivity({
          activityType: "DIGIGOLD_PRODUCT_ORDER_CREATED",
          userId: cleanUserId,
          orderId: Number(order.id),
          source: device_diagnostics_info,
        });
      } catch (e) {
        console.error("activity failed:", e.message);
      }

      if (paidByWalletOnly) {
        try {
          await sendBuyOrderSuccessNotification({
            order: paidWalletOrder,
            userId: cleanUserId,
          });
        } catch (notificationError) {
          console.error(
            "Buy success notification error:",
            notificationError.message,
          );
        }
      }
    });

    return;
  } catch (err) {
    console.error("app-buy-gold error:", err);
    if (!res.headersSent) {
      return res.status(500).json({ text: "Error", message: err.message });
    }
  }
});

function parseLevels(rawLevels) {
  try {
    const levels =
      typeof rawLevels === "string" ? JSON.parse(rawLevels) : rawLevels;
    if (!Array.isArray(levels)) return [];
    return levels
      .map((l, i) => ({
        level: i + 1,
        value: Number(l.value || l.percent || l.amount || 0),
      }))
      .filter((l) => l.value > 0);
  } catch {
    return [];
  }
}

async function giveBuyReferralBonuses({ userId, order }) {
  const given = [];

  const settings = await prisma.amigoReferralSettings.findUnique({
    where: { id: 1 },
  });
  if (!settings || String(settings.buyBonusEnabled) !== "1") return given;

  // Optional date range check
  if (String(settings.dateRangeEnabled) === "1") {
    const now = new Date();
    if (
      (settings.startDate && now < new Date(settings.startDate)) ||
      (settings.endDate && now > new Date(settings.endDate))
    )
      return given;
  }

  // Minimum buy amount check
  if (Number(order.total || 0) < Number(settings.minBuyAmount || 0))
    return given;

  // Customer must have a referrer
  const customer = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
    select: { referBy: true },
  });
  if (!customer?.referBy) return given;

  // Prevent double-paying same order
  const already = await prisma.digiWalletTransaction.findFirst({
    where: {
      txnType: "referral_bonus",
      orderType: "buy",
      notes: { contains: `order ${order.orderNumber}` },
    },
  });
  if (already) return given;

  const levels = parseLevels(settings.buyLevels);
  const isPercent = settings.buyBonusType === "percent";
  const baseAmount = Number(order.netTotal || 0);

  const visited = new Set([Number(userId)]);
  let currentId = customer.referBy;

  for (const lvl of levels) {
    if (!currentId || visited.has(currentId)) break;
    visited.add(currentId);

    const amount = isPercent ? (baseAmount * lvl.value) / 100 : lvl.value;

    if (amount > 0) {
      try {
        await creditWalletBonus({
          userId: currentId,
          amount,
          txnType: "referral_bonus",
          orderType: "buy",
          referBy: customer.referBy,
          notes: `Level ${lvl.level} buy referral bonus - customer ${userId} order ${order.orderNumber}`,
        });
        given.push({ userId: currentId, level: lvl.level, amount });
        console.log(
          `[BUY REF BONUS] L${lvl.level}: user ${currentId} credited ₹${amount}`,
        );
      } catch (err) {
        console.error(`[BUY REF BONUS ERROR] level ${lvl.level}`, err);
      }
    }

    const next = await prisma.amigoUsers.findUnique({
      where: { id: currentId },
      select: { referBy: true },
    });
    currentId = next?.referBy || null;
  }

  return given;
}

// async function creditWalletBonus({
//   userId, amount, txnType, orderType, referBy = null, refOrderId = null, notes,
// }) {
//   return prisma.$transaction(async (tx) => {
//     const lastTxn = await tx.digiWalletTransaction.findFirst({
//       where: { userId, metalType: "GOLD" },  // ✅ uppercase — consistent
//       orderBy: [{ createdAt: "desc" }, { id: "desc" }],
//     });

//     const currentBalance = parseFloat(lastTxn?.balanceAfter || 0);
//     const currentInterestBase = parseFloat(lastTxn?.interestBaseAfter || 0);
//     const newBalance = currentBalance + amount;

//     await tx.digiWalletTransaction.create({
//       data: {
//         userId,
//         metalType: "GOLD",   // ✅ uppercase — consistent
//         txnType,
//         creditType: "credit",
//         amount,
//         goldGrams: 0,
//         goldRate: null,
//         balanceAfter: newBalance,
//         interestBaseAfter: currentInterestBase,
//         orderType,
//         referBy,
//         refOrderId,
//         notes,
//         createdAt: new Date(),
//       },
//     });

//     // Update user's walletBalances JSON
//     const u = await tx.amigoUsers.findUnique({
//       where: { id: userId },
//       select: { walletBalances: true },
//     });

//     let balances = {};
//     try { balances = JSON.parse(u?.walletBalances || "{}") || {}; }
//     catch { balances = {}; }

//     balances.gold_with_bonus = String(newBalance);

//     await tx.amigoUsers.update({
//       where: { id: userId },
//       data: { walletBalances: JSON.stringify(balances) },
//     });

//     return newBalance;
//   });
// }

async function creditWalletBonus({
  userId,
  amount,
  txnType,
  orderType,
  referBy = null,
  refOrderId = null,
  notes,
}) {
  amount = Number(amount);
  if (!(amount > 0)) return null;

  const bonusBalance = await prisma.$transaction(async (tx) => {
    // lock the user row so two bonuses at the same time can't overwrite each other
    await tx.$queryRaw`SELECT id FROM amigo_users WHERE id = ${userId} FOR UPDATE`;

    const u = await tx.amigoUsers.findUnique({
      where: { id: userId },
      select: { walletBalances: true },
    });
    let balances = {};
    try {
      balances = JSON.parse(u?.walletBalances || "{}") || {};
    } catch {
      balances = {};
    }

    // ₹ bonus balance comes from the rupee field, NOT from the last row (that one holds grams)
    const currentBonus = Number(balances.gold_with_bonus || 0);
    const newBalance = Number((currentBonus + amount).toFixed(2));

    const lastTxn = await tx.digiWalletTransaction.findFirst({
      where: { userId, metalType: "GOLD" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { interestBaseAfter: true },
    });

    await tx.digiWalletTransaction.create({
      data: {
        userId,
        transactionId: await generateTxnId(tx), // Prefix Management -> TRANSACTION
        metalType: "GOLD",
        txnType,
        creditType: "credit",
        amount,
        goldGrams: 0,
        goldRate: null,
        balanceAfter: newBalance,
        interestBaseAfter: parseFloat(lastTxn?.interestBaseAfter || 0),
        orderType,
        referBy,
        refOrderId,
        notes,
        createdAt: new Date(),
      },
    });

    balances.gold_with_bonus = String(newBalance);
    await tx.amigoUsers.update({
      where: { id: userId },
      data: { walletBalances: JSON.stringify(balances) },
    });

    return newBalance;
  });

  // After the commit: tell the user the bonus is in the wallet (never throws)
  notifyWalletBonusCredited({ userId, amount, txnType, bonusBalance }).catch((e) =>
    console.error("[wallet-bonus] notification failed:", e.message),
  );

  return bonusBalance;
}

const BONUS_LABELS = {
  referral_bonus: "Referral Bonus",
  save_referral_bonus: "Referral Bonus",
  buy_referral_bonus: "Referral Bonus",
  welcome_bonus: "Welcome Bonus",
};

async function notifyWalletBonusCredited({ userId, amount, txnType, bonusBalance }) {
  const user = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
    select: { fullName: true, phoneNumber: true, email: true },
  });
  if (!user) return;

  const fmt = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const values = {
    CUSTOMER_NAME: user.fullName || "Customer", // {{1}}
    BONUS_LABEL: BONUS_LABELS[txnType] || "Bonus", // {{2}}
    BONUS_AMOUNT: fmt(amount), // {{3}}
    BONUS_BALANCE: fmt(bonusBalance), // {{4}}
  };

  await sendNotification({
    message_type: "push",
    purpose: "wallet_bonus_credited",
    userId: Number(userId),
    values,
    data: { type: "WALLET_BONUS_CREDITED", txn_type: String(txnType || ""), amount: String(amount) },
    applicationType: "customer_application",
  }).catch((e) => console.error("[wallet-bonus] push failed:", e.message));

  await sendNotification({
    message_type: "template",
    purpose: "wallet_bonus_credited",
    userId: Number(userId),
    email: user.email || undefined,
    mobileNumber: normalizeMobile(user.phoneNumber),
    values,
    applicationType: "customer_application",
  }).catch((e) => console.error("[wallet-bonus] template failed:", e.message));
}

router.post(
  "/app-cart-product-status", requireAppUserAuth,
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        userId,
        user_id,
        cartItemChecked,
        is_checked,
        cartProductId,
        product_id,
        cart_item_id,
        lang = "en",
        delivery_method = "online",
      } = req.body;

      const cleanUserId = Number(userId || user_id);
      const checkedBool = [1, "1", true, "true"].includes(
        cartItemChecked ?? is_checked,
      );
      const cleanProductId = cartProductId || product_id;
      const cleanCartItemId = cart_item_id;

      if (
        !cleanUserId ||
        (cartItemChecked === undefined && is_checked === undefined)
      ) {
        return res.status(400).json({
          text: "Error",
          message: "user_id and is_checked are required.",
        });
      }

      if (!cleanProductId && !cleanCartItemId) {
        return res.status(400).json({
          text: "Error",
          message: "product_id or cart_item_id is required.",
        });
      }

      const user = await prisma.amigoUsers.findFirst({
        where: { id: cleanUserId },
      });
      if (!user) {
        return res
          .status(200)
          .json({ text: "Error", message: "Incorrect login details." });
      }

      // ── 1. Update is_checked ──────────────────────────────────
      if (cleanCartItemId) {
        await prisma.amigoShoppingCarts.updateMany({
          where: { id: Number(cleanCartItemId), userId: cleanUserId },
          data: { isChecked: checkedBool },
        });
      } else {
        if (String(cleanProductId) === "0") {
          return res.status(400).json({
            text: "Error",
            message: "cart_item_id is required for gift card / redeem items.",
          });
        }
        await prisma.amigoShoppingCarts.updateMany({
          where: { userId: cleanUserId, productId: String(cleanProductId) },
          data: { isChecked: checkedBool },
        });
      }

      // ── 2. Fetch updated cart + config ────────────────────────
      const [cartItems, chargesConfig] = await Promise.all([
        prisma.amigoShoppingCarts.findMany({
          where: { userId: cleanUserId },
          orderBy: { created: "desc" },
        }),
        prisma.amigoMetalOtherCharges.findFirst({ orderBy: { id: "desc" } }),
      ]);

      const isDoorDelivery = delivery_method === "online";
      const deliveryCharges = isDoorDelivery
        ? chargesConfig?.freeDelivery
          ? 0
          : Number(chargesConfig?.deliveryCharge || 0)
        : 0;

      const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
      const cgstRate = buyGstRate / 2;
      const sgstRate = buyGstRate / 2;
      const buyCharges = Array.isArray(chargesConfig?.buyCharges)
        ? chargesConfig.buyCharges
        : [];

      // ── 3. Fetch live rates ───────────────────────────────────
      let liveGoldRate = 0;
      let liveSilverRate = 0;
      try {
        const mcxRates = await getMcxRates();
        liveGoldRate = mcxRates.gold["24K"];
        liveSilverRate = mcxRates.silver;
      } catch (rateErr) {
        console.error("Gold rate fetch error:", rateErr.message);
      }

      // ── 4. Purity multiplier ──────────────────────────────────
      const userSaveOrderCart = await prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      });
      const purityMapCart = {
        "24K": 1,
        "22K": 22 / 24,
        "18K": 18 / 24,
        "14K": 14 / 24,
        "9K": 9 / 24,
      };
      const userPurityMult =
        purityMapCart[userSaveOrderCart?.caratType || "24K"] || 1;

      // ── 5. Hydrate cart items ─────────────────────────────────
      const hydratedItems = cartItems.map((item) => {
        const weight = Number(item.weight || 0);
        const metalType = (item.metalType || "").toLowerCase();
        const purity = Number(item.purity || 0);

        let liveRate = 0;
        if (metalType === "gold") liveRate = liveGoldRate * userPurityMult;
        else if (metalType === "silver")
          liveRate = liveSilverRate * (purity / 100);

        const livePrice = parseFloat((weight * liveRate).toFixed(2));
        const makingCharge = Number(item.makingCharges || 0);
        const liveIndtotal = parseFloat((livePrice + makingCharge).toFixed(2));
        const liveTotal = parseFloat(
          (liveIndtotal - Number(item.discountAmount || 0)).toFixed(2),
        );

        return {
          id: String(item.id),
          created: item.created
            ? new Date(item.created)
              .toISOString()
              .replace("T", " ")
              .substring(0, 19)
            : "",
          modified: item.modified
            ? new Date(item.modified)
              .toISOString()
              .replace("T", " ")
              .substring(0, 19)
            : "",
          tmp_cart_id: item.tmpCartId || "",
          user_id: String(item.userId || ""),
          product_id: String(item.productId || ""),
          product_item_id: "0",
          cate_id: item.cateId || "",
          product_type: item.itemType || "",
          wastage_discount_amount: "0",
          product_discount: "",
          product_discount_amount: "",
          wastage_discount: "0",
          product_weight: weight.toFixed(4),
          gold_type: item.purity || "0",
          metal_type: item.metalType || "",
          gold: weight.toFixed(4),
          gold_rate: liveRate > 0 ? liveRate.toFixed(2) : "",
          price:
            livePrice > 0
              ? livePrice.toFixed(2)
              : Number(item.price || 0).toFixed(2),
          reg_price: "",
          sale_price: "",
          offer_price: "",
          sku: item.sellId || "",
          weight: "",
          quantity: String(item.quantity || "1"),
          indtotal:
            liveIndtotal > 0
              ? liveIndtotal.toFixed(2)
              : Number(item.indtotal || 0).toFixed(2),
          amount:
            livePrice > 0
              ? livePrice.toFixed(2)
              : Number(item.price || 0).toFixed(2),
          total:
            liveTotal > 0
              ? liveTotal.toFixed(2)
              : Number(item.total || 0).toFixed(2),
          product_shipping_cost: Number(item.productShippingCost || 0).toFixed(
            2,
          ),
          othercharges: "0",
          wastage: "0",
          wastagecharges: "0",
          product_tax_cost: Number(item.productTaxCost || 0).toFixed(2),
          discountAmount: Number(item.discountAmount || 0).toFixed(2),
          giftdiscountAmount: "",
          other_charges_values: "[]",
          attribute_value: "0",
          attribute_value_id: "0",
          attributes: item.attributeValues || "",
          customized_product_image: "",
          data: "",
          cart_type: item.itemType === "buy" ? "1" : "2",
          gift_id: "0",
          is_checked:
            item.isChecked === true || item.isChecked === 1 ? "1" : "0",
          item_type: item.itemType || "product",
          dust_percent_amount: "",
          dust_percent: "",
          wastage_type: "",
          making_charge_type: item.makingChargeType || "",
          making_charges: item.makingCharges
            ? Number(item.makingCharges).toFixed(2)
            : "",
          discount: "",
          pro_img: "",
          product_name: item.productName || "",
          product_sku: item.productName || "",
          instant_product_weight: "",
        };
      });

      // ── 6. Build summary ──────────────────────────────────────
      const checkedItems = hydratedItems.filter(
        (item) => item.is_checked === "1",
      );

      const giftCard = await prisma.amigoGiftcards
        .findFirst({
          where: {
            userId: cleanUserId,
            cardStatus: "active",
            paymentStatus: "completed",
          },
        })
        .catch(() => null);
      const giftCardAmount = Number(giftCard?.priceValue || 0);

      const actualGold = checkedItems.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0,
      );
      const taxableAmount = actualGold - giftCardAmount;

      const cgst = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
      const sgst = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));

      const extraChargesTotal = isDoorDelivery
        ? buyCharges.reduce((sum, charge) => {
          return (
            sum +
            parseFloat(
              ((taxableAmount * Number(charge.value || 0)) / 100).toFixed(2),
            )
          );
        }, 0)
        : 0;

      const extraChargeRows = buyCharges.map((charge) => ({
        key: charge.name?.toLowerCase().replace(/\s+/g, "_") || "extra_charge",
        name: charge.name || "Extra Charge",
        value: parseFloat(
          ((taxableAmount * Number(charge.value || 0)) / 100).toFixed(2),
        ).toFixed(2),
      }));

      const salesTotal = parseFloat(
        (taxableAmount + cgst + sgst + extraChargesTotal).toFixed(2),
      );
      const grandTotal = parseFloat(
        (salesTotal + (checkedItems.length > 0 ? deliveryCharges : 0)).toFixed(
          2,
        ),
      );

      const summary = [
        {
          key: "actual_gold",
          name: t("actual_gold", lang),
          value: actualGold.toFixed(2),
        },
        ...(giftCardAmount > 0
          ? [
            {
              key: "gift_card",
              name: t("gift_card", lang),
              value: giftCardAmount.toFixed(2),
            },
          ]
          : []),
        ...(isDoorDelivery ? extraChargeRows : []),
        {
          key: "cgst",
          name: `${t("cgst", lang)}(${cgstRate}%)`,
          value: cgst.toFixed(2),
        },
        {
          key: "sgst",
          name: `${t("sgst", lang)}(${sgstRate}%)`,
          value: sgst.toFixed(2),
        },
        ...(isDoorDelivery
          ? [
            {
              key: "delivery_charges",
              name: t("delivery_charges", lang),
              value: deliveryCharges.toFixed(2),
            },
          ]
          : []),
        {
          key: "grand_total",
          name: t("grand_total", lang),
          value: grandTotal.toFixed(2),
        },
      ];

      // ── 7. Return ─────────────────────────────────────────────
      return res.status(200).json({
        text: "Success",
        message: "Product status changed successfully",
        data: hydratedItems,
        summary,
        live_rates: {
          gold_rate: liveGoldRate.toFixed(2),
          silver_rate: liveSilverRate.toFixed(2),
          fetched_at: new Date().toISOString(),
        },
        cart_count: String(cartItems.length),
        checked_products: String(checkedItems.length),
      });
    } catch (err) {
      console.error("change-cart-product-status error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

// ─────────────────────────────────────────────────────────────────
// buildBuyOrderPaymentSuccessData
// Used by: app-user-order-status, app-user-order-payment-status
// Reads from: amigoOrders, amigoOrderItems, amigoProducts,
//             amigoShippingAddress
// ─────────────────────────────────────────────────────────────────
async function getFeedbackExist(userId) {
  try {
    const user = await prisma.amigoUsers.findUnique({
      where: { id: Number(userId) },
      select: { fullName: true },
    });
    if (!user?.fullName) return 0;

    // same match as /app-submit-feedback (no status filter, so an
    // unapproved review still counts as "already submitted")
    const review = await prisma.review.findFirst({
      where: { name: user.fullName },
      select: { id: true },
    });
    return review ? 1 : 0;
  } catch (e) {
    console.error("getFeedbackExist error:", e.message);
    return 0;
  }
}
const gatewayLabelOf = (name = "") => {
  const g = String(name).toLowerCase();
  if (g.includes("phonepe")) return "PhonePe";
  if (g.includes("avenue")) return "CCAvenue";
  if (g.includes("upi")) return "UPI";
  return name ? String(name) : "";
};
const displayPaymentMethod = (...raws) => {
  const raw = raws.find((r) => r && String(r).trim()) || "";
  const v = String(raw).toLowerCase().replace(/[^a-z]/g, "");

  if (!v) return "UPI";
  if (v === "adminorder") return "Admin-Order";
  if (v.includes("netbanking")) return "Net Banking";
  if (v.includes("bank") || v.includes("manual") || v.includes("neft") ||
    v.includes("imps") || v.includes("rtgs")) return "Bank Transfer";
  if (v.includes("card") || v.includes("ccavenue")) return "Card";
  if (v.includes("upi") || v.includes("phonepe") || v.includes("gpay") ||
    v.includes("paytm")) return "UPI";
  return "Online";
};

const REDEEM_IMAGES = {
  gold: `${process.env.BASE_URL || ""}/api/uploads/redeem-gold.png`,
  silver: `${process.env.BASE_URL || ""}/api/uploads/redeem-silver.png`,
};

const isRedeemItem = (item) =>
  String(item.itemType || "").toLowerCase().includes("redeem");
async function buildBuyOrderPaymentSuccessData(order, extra = {}) {
  const base = `${process.env.BASE_URL}/api/uploads`;
  const money = (n) =>
    `₹${Number(n || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  // ── 1. Order items ────────────────────────────────────────
// inside section 1, after the orderItems findMany

  
  // ── 1. Order items (image logic same as /app-cart-lists) ──
const orderItems = await prisma.amigoOrderItems.findMany({
  where: { orderId: String(order.id) },
});
const rawImgRows = orderItems.length
  ? await prisma.$queryRaw`
      SELECT id, product_image FROM amigo_order_items
      WHERE order_id = ${String(order.id)}
    `.catch(() => [])
  : [];
const rawImgMap = new Map(rawImgRows.map((r) => [String(r.id), r.product_image]));
// raw rows pick up columns that aren't in the Prisma model (e.g. product_image)
const rawRows = orderItems.length
  ? await prisma
      .$queryRaw`SELECT * FROM amigo_order_items WHERE order_id = ${String(order.id)}`
      .catch((e) => { console.error("raw order items:", e.message); return []; })
  : [];
console.log("[buy-success] raw:", JSON.stringify(rawRows, (k, v) =>
  typeof v === "bigint" ? v.toString() : v));
const rawMap = new Map(rawRows.map((r) => [String(r.id), r]));

const isGift = (i) =>
  String(i.itemType || "").toLowerCase() === "gift" || Number(i.giftId || 0) > 0;
const giftSettingId = (i) => Number(i.giftId || i.productId || 0);

// products
const productIds = [
  ...new Set(orderItems.map((i) => parseInt(i.productId)).filter((n) => n > 0)),
];
const products = productIds.length
  ? await prisma.amigoProducts.findMany({
      where: { id: { in: productIds } },
      select: { id: true, productName: true, proImg: true },
    })
  : [];
const prodMap = Object.fromEntries(products.map((p) => [p.id, p]));

// gift card images
const giftIds = [...new Set(orderItems.filter(isGift).map(giftSettingId).filter(Boolean))];
const giftSettings = giftIds.length
  ? await prisma.amigoGiftCardSettings.findMany({
      where: { id: { in: giftIds } },
      select: { id: true, images: true },
    })
  : [];
const giftImageMap = new Map(
  giftSettings.map((g) => [g.id, g.images?.length ? getImageUrl(g.images[0]) : ""]),
);

const orderItemsOut = orderItems.map((item) => {
  const raw = rawMap.get(String(item.id)) || {};
  const prod = prodMap[parseInt(item.productId)] || {};

  let img = raw.product_image || "";
  if (!img && isGift(item)) img = giftImageMap.get(giftSettingId(item)) || "";
  if (!img && isRedeemItem(item)) {
    img = String(item.metalType || raw.metal_type || "").toLowerCase() === "silver"
      ? REDEEM_IMAGES.silver
      : REDEEM_IMAGES.gold;
  }
  if (!img) img = prod.proImg || "";

  return {
    product_name: prod.productName || raw.product_name || item.productName || "Item",
    image: img ? (/^https?:/.test(img) ? img : `${base}/${img}`) : "",
    qty: Number(item.quantity || raw.quantity || 1),
  };
});

  // ── 2. Address ────────────────────────────────────────────
  let addressOut = null;
  if (order.shippingAddress) {
    try {
      const addr =
        typeof order.shippingAddress === "string"
          ? JSON.parse(order.shippingAddress)
          : order.shippingAddress;
      addressOut = {
        name: addr.name || "",
        phone: addr.phone || "",
        address: [addr.address, addr.city, addr.state, addr.pincode]
          .filter(Boolean)
          .join(", "),
      };
    } catch (_) {}
  }
  if (!addressOut) {
    const s = await prisma.amigoShippingAddress.findFirst({
      where: { userId: order.userId },
      orderBy: [{ primary: "desc" }, { id: "desc" }],
    });
    if (s) {
      addressOut = {
        name: s.fullName || "",
        phone: s.phone || "",
        address: [s.address1, s.address2, s.city, s.state, String(s.postalCode || "")]
          .filter(Boolean)
          .join(", "),
      };
    }
  }

  // ── 3. Payment method label ───────────────────────────────
  const payInfo = extractPaymentInfo(order.transactionDetails);
const upiApp = upiAppFromVpa(payInfo.vpa);

const gatewayLabel = gatewayLabelOf(order.paymentGatewayType || order.gatewayName);
const typeLabel = displayPaymentMethod(
  extra.paymentMode,
  payInfo.mode,
  order.paymentType,
  order.paymentGatewayType,
);

// wallet usage (compute before the label)
let walletUsed = 0;
try {
  const w = typeof order.walletTransactions === "string"
    ? JSON.parse(order.walletTransactions)
    : order.walletTransactions;
  walletUsed = Number(w?.amount || 0);
} catch (_) {}

const total = Number(order.sumtotal ?? order.total ?? 0);

let methodLabel;
if (upiApp && typeLabel === "UPI") {
  methodLabel = `${upiApp} UPI`;                         // "Google Pay UPI"
} else if (gatewayLabel && gatewayLabel !== typeLabel && typeLabel !== "Online") {
  methodLabel = `${gatewayLabel} (${typeLabel})`;        // "PhonePe (UPI)"
} else {
  methodLabel = gatewayLabel || typeLabel;               // "CCAvenue", "Bank Transfer"
}

// fully paid from wallet, no gateway involved
if (!gatewayLabel && !order.paymentType && walletUsed >= total && walletUsed > 0) {
  methodLabel = "Savings";
} else if (walletUsed > 0) {
  methodLabel += " + Wallet Savings";
}

  // ── 4. Return (same order as your sample) ─────────────────
  return {
    status_title: "We are processing your order",
    status_sub_title: "",
   status_img_url: `${base}/success.png`,
    feedback_exist: await getFeedbackExist(order.userId), // 1 or 0
    payment_method: methodLabel,
    total_amount: money(order.sumtotal ?? order.total ?? 0),
    order_items: orderItemsOut,
    address: addressOut,
  };
}

function patchOrder(order) {
  return {
    ...order,
    id:        order.id        ? BigInt(order.id)        : order.id,
    productId: order.productId ? BigInt(order.productId) : order.productId,
  };
}

router.post("/app-user-order-status",  async (req, res) => {
  try {
    const { user_id, order_id, transaction_id } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }
    if (!order_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "order_id is required." });
    }

    const cleanUserId = Number(user_id);

    // ── 1. Find order ──────────────────────────────────────────
    let order = await prisma.amigoOrders.findFirst({
      where: {
        userId: cleanUserId,
        OR: [
          { paymentOrderId: String(order_id) },
          { orderNumber:    String(order_id) },
        ],
      },
    });

    if (!order) {
      return res.status(404).json({
        text:           "Error",
        message:        "Order not found.",
        payment_status: 0,
      });
    }

    const paymentGatewayType = (order.paymentGatewayType || "").toLowerCase();

    // ── 2. Already paid ────────────────────────────────────────
    if (order.paymentStatus == 1) {
      await applyPendingWalletDeduction(prisma, order);

      if (order.couponCode) {
        const coupon = await prisma.amigoCouponCode.findFirst({
          where: { couponLabel: order.couponCode },
        });
        if (coupon) {
          await prisma.amigoCouponUser
            .upsert({
              where: {
                couponId_userId: { couponId: coupon.id, userId: cleanUserId },
              },
              update: {},
              create: { couponId: coupon.id, userId: cleanUserId },
            })
            .catch(() => {});
        }
      }

      await prisma.amigoShoppingCarts.deleteMany({
        where: { userId: cleanUserId },
      });

      const successData = await buildBuyOrderPaymentSuccessData(
        patchOrder(order),
        { txnId: null }
      );

      return res.status(200).json({
        text:           "Success",
        message:        "Your order has been placed successfully",
        payment_status: 1,
        maintenance:    false,
        data: {
          order_id:    String(order.orderNumber),
          order_db_id: String(order.id),
          ...successData,
        },
      });
    }

    // ── 3. online-qr gateway ───────────────────────────────────
    if (paymentGatewayType === "online-qr") {
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paymentType:          "Online",
          paymentStatus:        0,
          transactionDetails:   JSON.stringify({ items: [{ id: transaction_id }] }),
          orderStatus:          "Pending",
          buyGoldPaymentStatus: "Pending",
          checked:              1,
        },
      });

      return res.status(200).json({
        text:           "Success",
        message:        "Your transaction has been received. We will verify it and update your account soon",
        payment_status: 1,
        maintenance:    false,
        data: {
          order_id:    String(order.orderNumber),
          order_db_id: String(order.id),
        },
      });
    }

    // ── 4. manual / wallet / custom ────────────────────────────
    if (
      paymentGatewayType === "manual"   ||
      paymentGatewayType === "wallet"   ||
      paymentGatewayType === "custom"   ||
      paymentGatewayType === "bank transfer" ||
      paymentGatewayType === ""
    ) {
      if (transaction_id && String(transaction_id).trim() !== "") {
        await prisma.amigoOrders.update({
          where: { id: order.id },
          data: {
            paymentStatus:        1,
            orderStatus:          "Processing",
            buyGoldPaymentStatus: "Processing",
            transactionDetails:   JSON.stringify({ items: [{ id: transaction_id }] }),
            checked:              1,
          },
        });

        await prisma.amigoShoppingCarts.deleteMany({
          where: { userId: cleanUserId },
        });

        const updatedOrder = await prisma.amigoOrders.findUnique({
          where: { id: order.id },
        });

        await sendBuyOrderSuccessNotification({
          order: updatedOrder,
          userId: cleanUserId,
        }).catch((err) => {
          console.error("Buy success notification error:", err.message);
        });

        const successData = await buildBuyOrderPaymentSuccessData(
          patchOrder(updatedOrder),
          { txnId: transaction_id }
        );

        return res.status(200).json({
          text:           "Success",
          message:        "Your order has been placed successfully",
          payment_status: 1,
          maintenance:    false,
          data: {
            order_id:    String(order.orderNumber),
            order_db_id: String(order.id),
            ...successData,
          },
        });
      }

      return res.status(200).json({
        text:           "Success",
        message:        "Payment not completed.",
        payment_status: 0,
        maintenance:    false,
        data: {
          order_id:    String(order.orderNumber),
          order_db_id: String(order.id),
        },
      });
    }

    // ── 5. Razorpay ────────────────────────────────────────────
    if (paymentGatewayType === "razorpay") {
      let paymentStatus        = 2;
      let orderStatus          = "Failed";
      let buyGoldPaymentStatus = "Failed";
      let transactionDetails   = "";
      let razorPay             = null;

      try {
        const razorRes = await fetch(
          `https://api.razorpay.com/v1/orders/${order.paymentOrderId}/payments`,
          {
            method:  "GET",
            headers: {
              Authorization: `Basic ${Buffer.from(
                `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
              ).toString("base64")}`,
            },
          }
        );
        const razorData = await razorRes.json();
        razorPay           = razorData?.items?.[0];
        transactionDetails = JSON.stringify(razorData);

        if (razorPay?.status === "captured") {
          paymentStatus        = 1;
          orderStatus          = "Processing";
          buyGoldPaymentStatus = "Paid";
        }
      } catch (e) {
        console.error("Razorpay status check error:", e);
      }

      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paymentStatus,
          orderStatus,
          buyGoldPaymentStatus,
          transactionDetails,
          checked: 1,
        },
      });

      if (paymentStatus === 1) {
        await prisma.amigoShoppingCarts.deleteMany({
          where: { userId: cleanUserId },
        });

        try {
          await generateBuyOrderInvoicePdf({
            order: { ...order, paymentStatus: 1 },
            userId: cleanUserId,
          });
        } catch (invoiceErr) {
          console.error("Buy invoice generation failed:", invoiceErr);
        }

        await sendBuyOrderSuccessNotification({
          order:  { ...order, paymentStatus: 1 },
          userId: cleanUserId,
        }).catch((err) => {
          console.error("Buy success notification error:", err.message);
        });
      }

      const updatedOrder = await prisma.amigoOrders.findUnique({
        where: { id: order.id },
      });

      const successData =
        paymentStatus === 1
          ? await buildBuyOrderPaymentSuccessData(
              patchOrder(updatedOrder),
              { txnId: razorPay?.id }
            )
          : null;

      return res.status(200).json({
        text:    "Success",
        message: paymentStatus === 1
          ? "Your order has been placed successfully"
          : "Payment cancelled / failed",
        payment_status: paymentStatus,
        maintenance:    false,
        data: {
          order_id:    String(order.orderNumber),
          order_db_id: String(order.id),
          ...(successData || {}),
        },
      });
    }

    // ── 6. PhonePe ─────────────────────────────────────────────
    if (paymentGatewayType.includes("phonepe")) {
      try {
        const { client } = await getPhonePeClient();
        const ppResponse  = await client.getOrderStatus(order.paymentOrderId);
        console.log(
          "[PhonePe full response]",
          JSON.stringify(ppResponse, null, 2)
        );
        const state = (ppResponse.state || "").toUpperCase();
        console.log(
          "[order-status] PhonePe state:", state,
          "orderId:", order.paymentOrderId
        );

        if (state === "COMPLETED") {
          // Only the first caller flips it to paid (and sends the notification)
          const claim = await prisma.amigoOrders.updateMany({
            where: { id: order.id, paymentStatus: { not: 1 } },
            data: {
              paymentStatus:        1,
              orderStatus:          "Processing",
              buyGoldPaymentStatus: "Paid",
              checked:              1,
              transactionDetails:   JSON.stringify(ppResponse),
            },
          });
          const isPaid = claim.count > 0;

          await prisma.amigoShoppingCarts.deleteMany({
            where: { userId: cleanUserId },
          });

          if (isPaid) {
            let invoicePdf = null;
            try {
              ({ invoicePdf } = await generateBuyOrderInvoicePdf({
                order: { ...order, paymentStatus: 1 },
                userId: cleanUserId,
              }));
            } catch (invoiceErr) {
              console.error("Buy invoice generation failed:", invoiceErr);
            }

            // Customer: WhatsApp + email (with invoice) + push
            await sendBuyOrderSuccessNotification({
              order: { ...order, paymentStatus: 1 },
              userId: cleanUserId,
              invoicePdf,
            }).catch((e) => console.error("[buy-status] notification failed:", e.message));
          }

          const updatedOrder = await prisma.amigoOrders.findUnique({
            where: { id: order.id },
          });

          const successData = await buildBuyOrderPaymentSuccessData(
            patchOrder(updatedOrder)
          );

          return res.status(200).json({
            text:           "Success",
            message:        "Your order has been placed successfully",
            payment_status: 1,
            maintenance:    false,
            data: {
              order_id:    String(order.orderNumber),
              order_db_id: String(order.id),
              ...successData,
            },
          });
        }

        if (state === "FAILED") {
          await prisma.amigoOrders.update({
            where: { id: order.id },
            data: {
              paymentStatus:        2,
              orderStatus:          "Failed",
              buyGoldPaymentStatus: "Failed",
            },
          });

          await sendNotification({
            message_type:    "push",
            purpose:         "payment_failed",
            userId:          Number(user_id),
            applicationType: "customer_application",
          });

          return res.status(200).json({
            text:           "Error",
            message:        "Payment failed.",
            payment_status: 0,
            maintenance:    false,
            data: {
              order_id:     String(order.orderNumber),
              order_status: "failed",
            },
          });
        }

        // PENDING
        return res.status(200).json({
          text:           "Success",
          message:        "Payment pending.",
          payment_status: 0,
          maintenance:    false,
          data: {
            order_id:    String(order.orderNumber),
            order_db_id: String(order.id),
          },
        });
      } catch (ppErr) {
        console.error("[order-status] PhonePe check failed:", ppErr.message);
        return res.status(200).json({
          text:           "Error",
          message:        "Payment verification failed.",
          payment_status: 0,
          maintenance:    false,
          data: {
            order_id:    String(order.orderNumber),
            order_db_id: String(order.id),
          },
        });
      }
    }

    // ── 7. CCAvenue ────────────────────────────────────────────
    if (paymentGatewayType === "ccavenue") {
      const isPaid = order.paymentStatus == 1;

      if (isPaid) {
        await prisma.amigoShoppingCarts.deleteMany({
          where: { userId: cleanUserId },
        });
      }

      try {
        await generateBuyOrderInvoicePdf({
          order:  { ...order, paymentStatus: 1 },
          userId: cleanUserId,
        });
      } catch (invoiceErr) {
        console.error("Buy invoice generation failed:", invoiceErr);
      }

      await sendBuyOrderSuccessNotification({
        order:  { ...order, paymentStatus: 1 },
        userId: cleanUserId,
      }).catch((err) => {
        console.error("Buy success notification error:", err.message);
      });

      const ccSuccessData = isPaid
        ? await buildBuyOrderPaymentSuccessData(patchOrder(order))
        : null;

      return res.status(200).json({
        text:    "Success",
        message: isPaid
          ? "Your order has been placed successfully"
          : "Payment cancelled / failed",
        payment_status: isPaid ? 1 : 2,
        maintenance:    false,
        data: {
          order_id:    String(order.orderNumber),
          order_db_id: String(order.id),
          ...(ccSuccessData || {}),
        },
      });
    }

    // ── 8. Fallback ────────────────────────────────────────────
    return res.status(200).json({
      text:           "Success",
      message:        "Payment status unknown.",
      payment_status: 0,
      maintenance:    false,
      data: {
        order_id:    String(order.orderNumber),
        order_db_id: String(order.id),
      },
    });
  } catch (err) {
    console.error("app-user-order-status error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-phonepe-chit-payment-response", requireAppUserAuth, async (req, res) => {
  try {
    const cb = await parseCallback(req);
    console.log("[PHONEPE CHIT DUES RESPONSE]", {
      orderNo: cb.orderNo,
      paymentStatus: cb.paymentStatus,
    });

    // Find payments by paymentGatewayId stored in otherData
    const allPayments = await prisma.amigoChitOrdersPayments.findMany({
      orderBy: { id: "desc" },
      take: 100,
    });

    const matchedPayments = allPayments.filter((p) => {
      try {
        const od =
          typeof p.otherData === "string"
            ? JSON.parse(p.otherData)
            : p.otherData || {};
        return (
          String(od?.paymentGatewayId) === String(cb.orderNo) ||
          String(od?.orderId) === String(cb.orderNo)
        );
      } catch {
        return false;
      }
    });

    if (!matchedPayments.length) {
      console.error(
        "[PHONEPE CHIT DUES] No payments found for orderNo:",
        cb.orderNo,
      );
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment-failed?reason=order_not_found`,
      );
    }

    if (cb.paymentStatus !== "success") {
      for (const payment of matchedPayments) {
        await prisma.amigoChitOrdersPayments.update({
          where: { id: payment.id },
          data: { paymentStatus: 2, transactionStatus: "FAILED" },
        });
      }
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment-failed?payment_order_id=${cb.orderNo}`,
      );
    }

    // Success — update payments and due items
    for (const payment of matchedPayments) {
      const order = await prisma.amigoChitOrder.findUnique({
        where: { id: Number(payment.orderId) },
        select: { id: true, schemeId: true, salesPerson: true },
      });

      const plan = order?.schemeId
        ? await prisma.amigoChitPlan.findFirst({
          where: { id: order.schemeId },
        })
        : null;

      const metalType = plan?.metalType?.toLowerCase() || "gold";
      const purity = plan?.purity || "22";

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
      const totalPaid = Number(payment.amount || 0);
      const goldWeight = parseFloat((totalPaid / rate).toFixed(4));
      const now = new Date();

      const claimedNow = await prisma.$transaction(async (tx) => {
        const claim = await tx.amigoChitOrdersPayments.updateMany({
          where: { id: payment.id, paymentStatus: { not: 1 } },
          data: {
            paymentStatus: 1,
            transactionStatus: "SUCCESS",
            transactionId: cb.trackingId || cb.orderNo,
            goldRate: String(rate),
            goldWeight: String(goldWeight),
          },
        });
        if (claim.count === 0) return false; // already processed

        const dueItems = await tx.amigoChitOrdersDueItems.findMany({
          where: { paymentId: payment.id },
        });

        for (const item of dueItems) {
          const payingAmt = Number(item.payingAmount || item.amount || 0);
          const alreadyPaid = Number(item.paidAmount || 0);
          const newPaid = alreadyPaid + payingAmt;
          const balance = Math.max(0, Number(item.amount || 0) - newPaid);

          await tx.amigoChitOrdersDueItems.update({
            where: { id: item.id },
            data: {
              paidAmount: String(newPaid),
              balanceAmount: String(balance),
              paymentStatus: balance <= 0 ? "paid" : "partial",
              status: 1,
            },
          });

          await tx.amigoChitTransaction.create({
            data: {
              chitOrderId: order.id,
              paidDate: now,
              dueDate: item.paidDueDate ? new Date(item.paidDueDate) : now,
              time: now,
              amount: payingAmt,
              weight: parseFloat((payingAmt / rate).toFixed(4)),
              todayRate: rate,
              paymentMethod: "ONE",
              paymentMode: {},
              collectedBy: String(payment.customerId),
              salesPerson: order.salesPerson || "app",
            },
          });
        }
        return true;
      });

      if (claimedNow) {
        await sendChitPaymentNotification({
          chitOrderId: order.id,
          paymentId: payment.id,
          amount: totalPaid,
          rate,
          txnId: cb.trackingId || cb.orderNo || "",
          source: "chit_dues",
        });
      }
    }

    return res.redirect(
      `${process.env.FRONTEND_URL}/payment-success?payment_order_id=${cb.orderNo}`,
    );
  } catch (err) {
    console.error("app-phonepe-chit-payment-response error:", err);
    return res.redirect(
      `${process.env.FRONTEND_URL}/payment-failed?reason=server_error`,
    );
  }
});

router.post("/app-ccavenue-chit-dues-response",  async (req, res) => {
  try {
    const cb = await parseCallback(req);
    console.log("[CCAVENUE CHIT DUES RESPONSE]", {
      orderNo: cb.orderNo,
      paymentStatus: cb.paymentStatus,
    });

    const allPayments = await prisma.amigoChitOrdersPayments.findMany({
      orderBy: { id: "desc" },
      take: 100,
    });

    const matchedPayments = allPayments.filter((p) => {
      try {
        const od =
          typeof p.otherData === "string"
            ? JSON.parse(p.otherData)
            : p.otherData || {};
        return (
          String(od?.paymentGatewayId) === String(cb.orderNo) ||
          String(od?.orderId) === String(cb.orderNo)
        );
      } catch {
        return false;
      }
    });

    if (!matchedPayments.length) {
      console.error(
        "[CCAVENUE CHIT DUES] No payments found for orderNo:",
        cb.orderNo,
      );
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment-failed?reason=order_not_found`,
      );
    }

    if (cb.paymentStatus !== "success") {
      for (const payment of matchedPayments) {
        await prisma.amigoChitOrdersPayments.update({
          where: { id: payment.id },
          data: { paymentStatus: 2, transactionStatus: "FAILED" },
        });
      }
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment-failed?payment_order_id=${cb.orderNo}`,
      );
    }

    // Success — same logic as PhonePe callback above
    for (const payment of matchedPayments) {
      const order = await prisma.amigoChitOrder.findUnique({
        where: { id: Number(payment.orderId) },
        select: { id: true, schemeId: true, salesPerson: true },
      });

      const plan = order?.schemeId
        ? await prisma.amigoChitPlan.findFirst({
          where: { id: order.schemeId },
        })
        : null;

      const metalType = plan?.metalType?.toLowerCase() || "gold";
      const purity = plan?.purity || "22";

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
      const totalPaid = Number(payment.amount || 0);
      const goldWeight = parseFloat((totalPaid / rate).toFixed(4));
      const now = new Date();

      const claimedNow = await prisma.$transaction(async (tx) => {
        const claim = await tx.amigoChitOrdersPayments.updateMany({
          where: { id: payment.id, paymentStatus: { not: 1 } },
          data: {
            paymentStatus: 1,
            transactionStatus: "SUCCESS",
            transactionId: cb.trackingId || cb.orderNo,
            goldRate: String(rate),
            goldWeight: String(goldWeight),
          },
        });
        if (claim.count === 0) return false; // already processed

        const dueItems = await tx.amigoChitOrdersDueItems.findMany({
          where: { paymentId: payment.id },
        });

        for (const item of dueItems) {
          const payingAmt = Number(item.payingAmount || item.amount || 0);
          const alreadyPaid = Number(item.paidAmount || 0);
          const newPaid = alreadyPaid + payingAmt;
          const balance = Math.max(0, Number(item.amount || 0) - newPaid);

          await tx.amigoChitOrdersDueItems.update({
            where: { id: item.id },
            data: {
              paidAmount: String(newPaid),
              balanceAmount: String(balance),
              paymentStatus: balance <= 0 ? "paid" : "partial",
              status: 1,
            },
          });

          await tx.amigoChitTransaction.create({
            data: {
              chitOrderId: order.id,
              paidDate: now,
              dueDate: item.paidDueDate ? new Date(item.paidDueDate) : now,
              time: now,
              amount: payingAmt,
              weight: parseFloat((payingAmt / rate).toFixed(4)),
              todayRate: rate,
              paymentMethod: "ONE",
              paymentMode: {},
              collectedBy: String(payment.customerId),
              salesPerson: order.salesPerson || "app",
            },
          });
        }
        return true;
      });

      if (claimedNow) {
        await sendChitPaymentNotification({
          chitOrderId: order.id,
          paymentId: payment.id,
          amount: totalPaid,
          rate,
          txnId: cb.trackingId || cb.orderNo || "",
          source: "chit_dues",
        });
      }
    }

    return res.redirect(
      `${process.env.FRONTEND_URL}/payment-success?payment_order_id=${cb.orderNo}`,
    );
  } catch (err) {
    console.error("app-ccavenue-chit-dues-response error:", err);
    return res.redirect(
      `${process.env.FRONTEND_URL}/payment-failed?reason=server_error`,
    );
  }
});

function parseCcResponse(decrypted) {
  const text = decrypted.trim();
  return text.startsWith("{") ? JSON.parse(text) : fromQS(text);
}

router.post("/ccavenue-buy-response",  async (req, res) => {

  try {
    console.log("[CCAvenue] raw body keys:", Object.keys(req.body));
    console.log("[CCAvenue] encResp present:", !!req.body.encResp);
    const encResp = req.body.encResp || req.body.encResponse;
    if (!encResp) return res.status(400).send("Missing encResp");

    const { workingKey } = await getCCavenueKeys();
    const params = parseCcResponse(ccDecrypt(encResp, workingKey));

    console.log("[CCAvenue] callback params:", params);

    const orderNo = params.order_id;
    const status = params.order_status; // "Success" | "Failure" | "Aborted" | "Timeout"
    const trackingId = params.tracking_id || "";

    // ── Find order ────────────────────────────────────
    const order = await prisma.amigoOrders.findFirst({
      where: { orderNumber: orderNo },
    });

    if (!order) {
      console.error("[CCAvenue] Order not found:", orderNo);
      return res.redirect(
        `${BASE}/payment-result?status=failed&reason=order_not_found&order_id=${orderNo}`,
      );
    }

    // ── Already paid: SDK + callback can both report the same payment ──
    // Never re-run side effects, and never let a late failure overwrite a success.
    if (Number(order.paymentStatus) === 1) {
      return res.redirect(
        `${BASE}/payment-result?status=success&order_id=${orderNo}&tracking_id=${trackingId}`,
      );
    }

    if (status === "Success") {
      // ── Validate amount + currency against our DB ──
      const amountOk =
        Number(params.amount).toFixed(2) === Number(order.sumtotal).toFixed(2);
      const currencyOk = params.currency === "INR";

      if (!amountOk || !currencyOk) {
        console.error("[CCAvenue] Mismatch", {
          orderNo,
          gotAmount: params.amount,
          expected: String(order.sumtotal),
          gotCurrency: params.currency,
        });
        await prisma.amigoOrders.update({
          where: { id: order.id },
          data: {
            paymentGatewayType: "ccavenue",
            gatewayResponse: JSON.stringify(params),
          },
        });
        return res.redirect(
          `${BASE}/payment-result?status=failed&order_id=${orderNo}&reason=amount_mismatch`,
        );
      }

      // ── Update order ──────────────────────────────
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paymentStatus: 1,
          orderStatus: "Processing",
          buyGoldPaymentStatus: "Processing",
          paidAmount: String(order.sumtotal),
          paymentOrderId: trackingId || orderNo,
          paymentGatewayType: "ccavenue",
          gatewayResponse: JSON.stringify(params),
        },
      });

      // ── Clear checked cart items ──────────────────
      await prisma.amigoShoppingCarts.deleteMany({
        where: { userId: Number(order.userId), isChecked: true },
      });

      // ── Activity ──────────────────────────────────
      try {
        await createUserActivity({
          activityType: "DIGIGOLD_PRODUCT_ORDER_PAYMENT_SUCCESS",
          userId: Number(order.userId),
          orderId: Number(order.id),
        });
      } catch (e) {
        console.error("Activity error:", e.message);
      }

      // ── Notification ──────────────────────────────
      await sendBuyOrderSuccessNotification({
        order: { ...order, paymentStatus: 1 },
        userId: Number(order.userId),
      }).catch((err) => {
        console.error("Buy success notification error:", err.message);
      });

      return res.redirect(
        `${BASE}/payment-result?status=success&order_id=${orderNo}&tracking_id=${trackingId}`,
      );
    } else {
      // ── Failure / Aborted / Timeout ───────────────
      await prisma.amigoOrders.update({
        where: { id: order.id },
        data: {
          paymentStatus: 0,
          orderStatus: "Failed",
          buyGoldPaymentStatus: "Failed",
          paymentGatewayType: "ccavenue",
          gatewayResponse: JSON.stringify(params),
        },
      });

      return res.redirect(
        `${BASE}/payment-result?status=failed&order_id=${orderNo}&reason=${encodeURIComponent(params.failure_message || params.status_message || status || "failed")}`,
      );
    }
  } catch (err) {
    console.error("[CCAvenue] Callback error:", err);
    return res.redirect(
      `${BASE}/payment-result?status=failed&reason=server_error`,
    );
  }
});

router.post("/ccavenue-buy-cancel", async (req, res) => {
  return res.redirect(
    `${process.env.FRONTEND_URL}/payment-failed?reason=cancelled`,
  );
});

// ── Payment status check — Flutter polls this after WebView redirect ───────
router.post("/app-payment-status", requireAppUserAuth, async (req, res) => {
  try {
    const { order_id } = req.body;

    if (!order_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "order_id required" });
    }

    const order = await prisma.amigoOrders.findFirst({
      where: { orderNumber: order_id },
      select: {
        id: true,
        orderNumber: true,
        orderStatus: true,
        buyGoldPaymentStatus: true,
        paymentStatus: true,
        sumtotal: true,
        paymentGatewayType: true,
      },
    });

    if (!order) {
      return res
        .status(404)
        .json({ text: "Error", message: "Order not found" });
    }

    const isSuccess =
      order.paymentStatus === 1 || order.buyGoldPaymentStatus === "Processing";

    return res.status(200).json({
      text: "Success",
      message: "Payment status fetched",
      data: {
        order_id: order.orderNumber,
        payment_status: isSuccess ? "success" : "pending",
        order_status: order.orderStatus,
        amount: String(order.sumtotal),
        gateway: order.paymentGatewayType || "",
      },
    });
  } catch (err) {
    console.error("[payment-status] error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ── CCAvenue form initiate — Flutter WebView loads this ───────────────────
router.get("/ccavenue-initiate", requireAppUserAuth, async (req, res) => {
  try {
    const { order_id } = req.query;

    if (!order_id) {
      return res.status(400).send("<h3>Missing order_id</h3>");
    }

    // Check cache first
    const cached = _ccavenueFormCache.get(order_id);
    if (cached) {
      _ccavenueFormCache.delete(order_id); // one-time use
      return res.send(cached);
    }

    // Rebuild form from DB order if cache missed
    const order = await prisma.amigoOrders.findFirst({
      where: { orderNumber: order_id },
    });

    if (!order) {
      return res.status(404).send("<h3>Order not found</h3>");
    }

    const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

    const shippingAddr = (() => {
      try {
        return JSON.parse(order.shippingAddress || "{}");
      } catch {
        return {};
      }
    })();

    const plainText = toQS({
      tid: Date.now(),
      merchant_id: merchantId,
      order_id: order.orderNumber,
      amount: Number(order.sumtotal).toFixed(2),
      currency: "INR",
      redirect_url: `${CC_BASE}/api/ccavenue-buy-response`,
      cancel_url: `${CC_BASE}/api/ccavenue-buy-response`,
      language: "EN",
      merchant_param1: String(order.userId),
      merchant_param2: order.orderNumber,
      billing_name: shippingAddr.name || "",
      billing_tel: shippingAddr.phone || "",
      billing_address: shippingAddr.address || "",
      billing_city: shippingAddr.city || "",
      billing_state: shippingAddr.state || "",
      billing_zip: shippingAddr.pincode || "",
      billing_country: shippingAddr.country || "India",
    });

    const encRequest = ccEncrypt(plainText, workingKey);
    console.log(
      "[CCAvenue-initiate] encRequest generated, length:",
      encRequest.length,
    ); // ← add this

    const paymentUrl =
      process.env.NODE_ENV === "production"
        ? "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction"
        : "https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction";

    const formHtml = `
      <html>
        <head>
          <title>Processing Payment...</title>
          <style>
            body { font-family: Arial, sans-serif; display: flex; justify-content: center;
                   align-items: center; height: 100vh; margin: 0; background: #f5f5f5; }
            .loader { text-align: center; }
            .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3;
                       border-top: 4px solid #3498db; border-radius: 50%;
                       animation: spin 1s linear infinite; margin: 0 auto 16px; }
            @keyframes spin { 0%{transform:rotate(0deg);} 100%{transform:rotate(360deg);} }
            p { color: #666; font-size: 14px; }
          </style>
        </head>
        <body>
          <div class="loader">
            <div class="spinner"></div>
            <p>Redirecting to payment gateway...</p>
          </div>
         <form id="nonseamless" method="post" name="redirect" action="${paymentUrl}">
  <input type="hidden" name="encRequest" value="${encRequest}">
  <input type="hidden" name="access_code" value="${accessCode}">
  <script language="javascript">document.redirect.submit();</script>
</form>
        </body>
      </html>`;

    return res.send(formHtml);
  } catch (err) {
    console.error("[CCAvenue Initiate] Error:", err);
    return res.status(500).send("<h3>Server error</h3>");
  }
});

async function writeLog(status, payload) {
  try {
    await SipAutopayLog.create({
      status,
      triggeredBy: payload.triggeredBy,
      details: payload,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("writeLog error:", err);
  }
}

router.post("/admin-run-sip-autopay", requireAppUserAuth, async (req, res) => {
  const triggeredBy = req.user?.id || "admin"; // define it explicitly

  try {
    const result = await runSipAutopayJob({ triggeredBy });

    if (result.aborted) {
      await writeLog("ABORTED", { errors: [{ message: result.reason }] }).catch(
        console.error,
      );
      return res.status(503).json({
        success: false,
        message: "Live gold rates unavailable. Try again shortly.",
      });
    }

    await writeLog("SUCCESS", result).catch(console.error);
    return res.json({ success: true, data: result });
  } catch (e) {
    console.error("Autopay job error:", e); // check your server terminal for this
    try {
      await writeLog("FAILED", { errors: [{ message: e.message }] });
    } catch (logErr) {
      console.error("writeLog failed:", logErr);
    }
    return res.status(500).json({
      success: false,
      message: "Autopay job failed",
      error: e.message, // remove in production
    });
  }
});

router.post("/admin-run-sip-reconcile", requireAppUserAuth, async (req, res) => {
  if (
    !process.env.SIP_JOB_KEY ||
    req.headers["x-admin-key"] !== process.env.SIP_JOB_KEY
  ) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  try {
    await runSipReconcileJob();
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

router.post("/app-cancel-subscription", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, sip_subscription_id } = req.body;
    if (!user_id || !sip_subscription_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id and sip_subscription_id are required.",
      });
    }

    const sub = await prisma.digigoldSipSubscription.findFirst({
      where: { id: Number(sip_subscription_id), userId: Number(user_id) },
    });
    if (!sub)
      return res
        .status(404)
        .json({ text: "Error", message: "Subscription not found." });
    if (!sub.mandateId)
      return res
        .status(200)
        .json({ text: "Error", message: "No PhonePe mandate on this SIP." });

    const r = await phonepeSubApi(
      "POST",
      `/checkout/v2/subscriptions/${sub.mandateId}/cancel`,
    );
    if (!r.ok) {
      console.error("[cancel-sip]", JSON.stringify(r.data));
      return res.status(200).json({
        text: "Error",
        message: "Something went wrong. Try again later.",
      });
    }

    await prisma.digigoldSipSubscription.update({
      where: { id: sub.id },
      data: { status: "cancelled", nextDueDate: null, updatedAt: new Date() },
    });

    await prisma.digigoldOrder.updateMany({
      where: {
        sipSubscriptionDbId: sub.id,
        paymentStatus: "pending",
        orderStatus: "unpaid",
      },
      data: { orderStatus: "cancelled" },
    });

    return res.status(200).json({
      text: "Success",
      message: "Your Subscription has been cancelled successfully.",
    });
  } catch (err) {
    console.error("[cancel-sip]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-reactivate-subscription", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, sip_subscription_id } = req.body;
    if (!user_id || !sip_subscription_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id and sip_subscription_id are required.",
      });
    }

    const userId = Number(user_id);

    const sub = await prisma.digigoldSipSubscription.findFirst({
      where: { id: Number(sip_subscription_id), userId },
    });
    if (!sub)
      return res
        .status(404)
        .json({ text: "Error", message: "Subscription not found." });

     const REACTIVATABLE = ["cancelled", "canceled", "revoked"];
    if (!REACTIVATABLE.includes(String(sub.status || "").toLowerCase())) {
      return res.status(200).json({
        text: "Error",
        message: "Only a cancelled or revoked subscription can be reactivated.",
      });
    }

    const paidInstallments = Number(sub.paidInstallments || 0);
    const totalInstallments = Number(sub.totalInstallments || 0);
    if (totalInstallments > 0 && paidInstallments >= totalInstallments) {
      return res.status(200).json({
        text: "Error",
        message: "All installments of this plan are already paid.",
      });
    }

    // Plan must still be available
    const plan = await prisma.plan.findUnique({
      where: { id: Number(sub.planId) },
    });
    if (!plan || plan.status !== "published") {
      return res.status(200).json({
        text: "Error",
        message: "This plan is no longer available.",
      });
    }

    // Block if the user already has another live subscription on this plan
    const alreadyActive = await prisma.digigoldSipSubscription.findFirst({
      where: {
        userId,
        planId: sub.planId,
        metalType: sub.metalType,
        status: "active",
        id: { not: sub.id },
      },
    });
    if (alreadyActive) {
      return res.status(200).json({
        text: "Error",
        already_subscribed: true,
        message: "You already have an active subscription for this plan.",
      });
    }

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) {
      return res
        .status(200)
        .json({ text: "Error", message: paymentWindow.message });
    }

    // PhonePe must be live and SIP-enabled
    const gateway = await prisma.amigoPaygateway.findFirst({
      where: {
        gatewayName: { contains: "phonepe", mode: "insensitive" },
        paymode: "Live",
        status: 0,
        sipStatus: 0,
      },
    });
    if (!gateway) {
      return res.status(200).json({
        text: "Error",
        message: "Autopay is not available right now. Try again later.",
      });
    }

    // ── Rates / purity (same rules as create-order) ───────────────────────────
    const metalKey = String(sub.metalType).toUpperCase();
    const isSilver = metalKey === "SILVER";

    let mcxRates;
    try {
      mcxRates = await getMcxRates();
    } catch {
      return res
        .status(200)
        .json({ text: "Error", message: "Unable to fetch live rates" });
    }
    const baseRate = isSilver ? mcxRates.silver : mcxRates.gold["24K"];

    const firstPaidOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId,
        metalType: metalKey,
        orderType: { in: ["save", "sip"] },
        paymentStatus: { in: ["success", "paid"] },
      },
      orderBy: { createdAt: "asc" },
      select: { caratType: true },
    });
    const lockedPurity = firstPaidOrder?.caratType || "24K";

    const purityMap = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
      999: 1,
      Sterling: 0.925,
    };
    const effectiveRate = isSilver
      ? baseRate
      : baseRate * (purityMap[lockedPurity] || 1);

    // Keep the plan amount the user originally agreed to
    const baseAmount = Number(sub.amount || 0);
    const gstAmount = Number(sub.gst || 0);
    const totalAmount = Number(sub.totalAmount || baseAmount + gstAmount);
    if (!(totalAmount > 0) || !(effectiveRate > 0)) {
      return res.status(200).json({
        text: "Error",
        message: "Invalid subscription amount. Please create a new SIP.",
      });
    }
    const finalWeight = baseAmount / effectiveRate;

    const kycCheck = await checkKycRequirement(prisma, {
      userId,
      restrictionType: isSilver ? "SAVE_SILVER" : "SAVE_GOLD",
      orderAmount: totalAmount,
    });
    if (!kycCheck.allowed) {
      return res.status(200).json({
        text: "Error",
        kyc_required: true,
        missing_kyc: kycCheck.missing,
        message: kycCheck.message,
      });
    }

    // ── Next due date (one period after this first debit) ─────────────────────
    const nextDueDate = new Date();
    const unit = String(sub.frequency || plan.sipFrequency || "").toLowerCase();
    if (unit === "week" || unit === "weekly") nextDueDate.setDate(nextDueDate.getDate() + 7);
    else if (unit === "year" || unit === "yearly") nextDueDate.setFullYear(nextDueDate.getFullYear() + 1);
    else if (unit === "day" || unit === "daily") nextDueDate.setDate(nextDueDate.getDate() + 1);
    else nextDueDate.setMonth(nextDueDate.getMonth() + 1);

    // Drop any abandoned unpaid orders from earlier reactivation attempts
    await prisma.digigoldOrder.updateMany({
      where: {
        sipSubscriptionDbId: sub.id,
        paymentStatus: "pending",
        orderStatus: "unpaid",
      },
      data: { orderStatus: "cancelled" },
    });

    // ── New order for the next installment ────────────────────────────────────
    const installmentNo = paidInstallments + 1;
    const orderNo = await generateOrderNo("SIP", prisma, metalKey);

    const order = await prisma.digigoldOrder.create({
      data: {
        userId,
        orderNo,
        orderType: "sip",
        metalType: metalKey,
        caratType: lockedPurity,
        goldRate: effectiveRate,
        goldGrams: finalWeight,
        amount: baseAmount,
        gst: gstAmount,
        totalAmount,
        paymentType: gateway.gatewayName,
        paymentStatus: "pending",
        gatewayName: gateway.gatewayName,
        orderStatus: "unpaid",
        orderDate: new Date(),
        planId: plan.id,
        planName: plan.planName,
        sipSubscriptionDbId: sub.id,
        sipFrequency: sub.frequency,
        sipTotalInstallments: totalInstallments,
        sipInstallmentNo: installmentNo,
        sipNextDueDate: nextDueDate,
      },
    });

    // ── New PhonePe mandate ───────────────────────────────────────────────────
    // ── New PhonePe mandate ───────────────────────────────────────────────────
    const expiryDate =
      addPeriod(new Date(), plan.subscriptionPeriodValue, plan.subscriptionPeriodUnit) ||
      addPeriod(new Date(), 10, "year");

    const subPayload = await generatePhonePeSubscriptionPayload({
      amount: order.totalAmount,
      orderId: order.orderNo,
      userId,
      expiryDate: expiryDate.toISOString(),
      type: isSilver ? "sip_silver" : "sip_gold",
    });

    // Status stays "cancelled" until payment succeeds, so an abandoned
    // attempt doesn't lose the plan from the user's list.
    await prisma.digigoldSipSubscription.update({
      where: { id: sub.id },
      data: {
        mandateId: subPayload.merchant_subscription_id,
        gatewaySubscriptionId: subPayload.merchant_order_id,
        updatedAt: new Date(),
      },
    });

    await prisma.digigoldOrder.update({
      where: { id: order.id },
      data: {
        phonepe_merchant_subscription_id: subPayload.merchant_subscription_id,
        phonepe_merchant_order_id: subPayload.merchant_order_id,
      },
    });

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Reactivation started. Complete the autopay approval.",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        base_amount: baseAmount.toFixed(2),
        gst_amount:
          baseAmount > 0 ? Number(((gstAmount / baseAmount) * 100).toFixed(2)) : 0,
        extra_charges: "0.00",
        bonus_discount: "0.00",
        tax_free: gstAmount === 0,
        total_amount: totalAmount.toFixed(2),
        gold_grams: finalWeight.toFixed(4),
        gold_rate: effectiveRate.toFixed(2),
        input_type: "rupees",
        quick_payment_method: 3,
        payment_gateway: gateway.gatewayName,
        is_manual: false,

        plan_id: plan.id,
        plan_name: plan.planName,
        plan_type: plan.planType,

        is_sip: true,
        sip_subscription_id: sub.id,
        sip_frequency: sub.frequency,
        sip_total_installments: String(totalInstallments),
        sip_installment_no: String(installmentNo),
        sip_next_due_date: nextDueDate.toISOString().split("T")[0],

        payment_method: 3,
        gateway: "PhonePe",
        phonepe_payload_data: {
          orderId: subPayload.order_id,
          merchantId: subPayload.merchantId,
          token: subPayload.token,
          paymentEnvironment: subPayload.paymentEnvironment,
          expireAt: subPayload.expireAt,
          merchantSubscriptionId: subPayload.merchant_subscription_id,
          merchantOrderId: subPayload.merchant_order_id,
          is_autopay: true,
        },
      },
    });
  } catch (err) {
    console.error("[reactivate-sip]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

const logReconcile = (req, lookup) => (status, message, extra = {}) =>
  prisma.digigoldReconcileLog
    .create({
      data: {
        transactionId: String(lookup || ""),
        status,
        message,
        adminId: req.user?.id ?? null,
        adminName: req.user?.fullName || req.user?.name || null,
        ...extra,
      },
    })
    .catch((e) => console.error("[reconcile] log write failed:", e.message));

router.post("/admin-reconcile-by-txn", async (req, res) => {
  const SUCCESS_STATUSES = ["paid", "success", "completed", "approved"];

  const searchTxn = String(req.body?.transaction_id || "").trim();
  const searchUtr = String(req.body?.utr || "").trim();
  const searchOrderNo = String(req.body?.order_no || "").trim();
  const isPreview = req.body?.preview === true;
  const lookup = searchTxn || searchUtr || searchOrderNo;

  const log = logReconcile(req, lookup);

  try {
    // ── 0. Validate ────────────────────────────────────────────────
    if (!lookup) {
      return res.status(400).json({
        text: "Error",
        message: "Enter a transaction ID, UTR or order number.",
      });
    }
    if (searchUtr && searchUtr.length < 8) {
      return res.status(400).json({ text: "Error", message: "UTR looks too short." });
    }

    // ── 1. Find the order ──────────────────────────────────────────
    let order = null;

    // PhonePe client is needed by the UTR scan below
    const { client } = await getPhonePeClient();
    let ppResponse = null;

    // 1a. by order number (merchant order id)
    if (searchOrderNo) {
      order = await prisma.digigoldOrder.findFirst({
        where: { OR: [{ orderNo: searchOrderNo }, { gatewayOrderId: searchOrderNo }] },
      });
    }

    // 1b. by transaction id (also accepts a pasted order no / PhonePe order id)
    if (!order && searchTxn) {
      order = await prisma.digigoldOrder.findFirst({
        where: {
          OR: [
            { txnId: searchTxn },
            { gatewayOrderId: searchTxn },
            { orderNo: searchTxn },
          ],
        },
      });
    }

    // 1c. by UTR: first check what we already stored
    if (!order && searchUtr) {
      order = await prisma.digigoldOrder.findFirst({
        where: { gatewayResponse: { contains: searchUtr } },
        orderBy: { createdAt: "desc" },
      });

      if (!order) {
        const t = await prisma.digiTransaction.findFirst({
          where: { notes: { contains: searchUtr } },
          orderBy: { id: "desc" },
        });
        if (t?.orderId) order = await prisma.digigoldOrder.findFirst({ where: { id: t.orderId } });
      }

      if (!order) {
        const w = await prisma.digiWalletTransaction.findFirst({
          where: { notes: { contains: searchUtr } },
          orderBy: { id: "desc" },
        });
        if (w?.refOrderId) order = await prisma.digigoldOrder.findFirst({ where: { id: w.refOrderId } });
      }

      if (!order) {
        const prev = await prisma.digigoldReconcileLog.findFirst({
          where: { utr: searchUtr, orderId: { not: null } },
          orderBy: { id: "desc" },
        });
        if (prev?.orderId) order = await prisma.digigoldOrder.findFirst({ where: { id: prev.orderId } });
      }
    }

    // 1c-bis. UTR not stored anywhere: scan recent unpaid PhonePe orders and
    // match the UTR against what PhonePe itself returns for each order.
    if (!order && searchUtr) {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // last 7 days
      const candidates = await prisma.digigoldOrder.findMany({
        where: {
          paymentStatus: { notIn: SUCCESS_STATUSES },
          gatewayName: { contains: "phonepe", mode: "insensitive" },
          createdAt: { gte: since },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      // SIP orders use a different PhonePe order id, so skip them here
      const regular = candidates.filter((o) => o.orderType !== "sip");

      for (let i = 0; i < regular.length && !order; i += 10) {
        const batch = regular.slice(i, i + 10);
        const results = await Promise.allSettled(
          batch.map((o) => client.getOrderStatus(o.orderNo))
        );

        results.forEach((r, idx) => {
          if (order || r.status !== "fulfilled") return;
          const hit = (r.value?.paymentDetails || []).some(
            (p) => String(p?.rail?.utr || "").trim() === searchUtr
          );
          if (hit) {
            order = batch[idx];
            ppResponse = r.value; // reuse, no second PhonePe call needed
          }
        });
      }
    }

    if (!order) {
      const hint = searchUtr
        ? "No unpaid PhonePe order from the last 7 days matches this UTR. Search by Order No instead (Merchant Order ID from the PhonePe dashboard)."
        : searchTxn
        ? "No order matches this ID. Search by Order No instead (Merchant Order ID from the PhonePe dashboard)."
        : "Order not found.";
      if (!isPreview) await log("not_found", hint, searchUtr ? { utr: searchUtr } : {});
      return res.status(404).json({ text: "Error", message: hint });
    }

    const base = { orderId: order.id, orderNo: order.orderNo, userId: order.userId };

    // ── 2. Already paid: nothing to do ─────────────────────────────
    if (SUCCESS_STATUSES.includes(String(order.paymentStatus).toLowerCase().trim())) {
      if (!isPreview) {
        await log("already_paid", "Order already paid. No action taken.", {
          ...base,
          utr: searchUtr || undefined,
        });
      }
      return res.status(200).json({
        text: "Success",
        message: "Order already paid. No action taken.",
        order_no: order.orderNo,
        payment_status: order.paymentStatus,
      });
    }

    // ── 3. PhonePe order status ────────────────────────────────────
    if (!ppResponse) {
      ppResponse = await client.getOrderStatus(order.orderNo);
    }

    const state = (ppResponse.state || "").toUpperCase();
    console.log("[reconcile] PhonePe state:", state, "for order:", order.orderNo);

    if (state !== "COMPLETED") {
      if (!isPreview) {
        await log("not_completed", `PhonePe state: ${state}`, {
          ...base,
          utr: searchUtr || undefined,
        });
      }
      return res.status(200).json({
        text: "Error",
        message: `Payment not completed on PhonePe. Current state: ${state}`,
        order_no: order.orderNo,
        state,
      });
    }

    // ── 4. Payment details ─────────────────────────────────────────
    const paymentDetail = ppResponse.paymentDetails?.[0];
    const txnId = paymentDetail?.transactionId || searchTxn || order.txnId;
    const gatewayOrderId = ppResponse.orderId || order.orderNo;
    const utr = paymentDetail?.rail?.utr || searchUtr || null;
    const upiTxnId = paymentDetail?.rail?.upiTransactionId || null;
    const vpa = paymentDetail?.rail?.vpa || null;
    const paymentMode = paymentDetail?.paymentMode || "PhonePe";
    const paidAmount = (ppResponse.amount || 0) / 100;

    // ── 5. Amount must match ───────────────────────────────────────
    if (Math.abs(paidAmount - Number(order.totalAmount)) > 1) {
      const msg = `Amount mismatch. PhonePe: ₹${paidAmount}, Order: ₹${order.totalAmount}`;
      if (!isPreview) await log("amount_mismatch", msg, { ...base, utr: utr || undefined });
      return res.status(400).json({ text: "Error", message: msg, order_no: order.orderNo });
    }

    // ── 5b. Preview only: verified with PhonePe, nothing is saved ──
    if (isPreview) {
      return res.status(200).json({
        text: "Preview",
        message: "Payment verified on PhonePe. Confirm to save.",
        data: {
          order_no: order.orderNo,
          user_id: order.userId,
          metal_type: order.metalType,
          gold_grams: String(order.goldGrams),
          total_amount: String(order.totalAmount),
          paid_amount: String(paidAmount),
          txn_id: txnId,
          utr: utr || null,
        },
      });
    }

    const orderTypeLabel = order.orderType === "sip" ? "sip" : "save";
    const metalType = String(order.metalType || "GOLD").toUpperCase();
    const testAccount = await getTestAccount(order.userId);
    // test_account column is NOT NULL: existing rows use "test" / "false"
    const testAccountValue =
      testAccount?.isActive === true && testAccount?.transaction === true ? "test" : "false";

    await applySavePostPaymentAdjustment(order, {
      paymentMode,
      gatewayResponse: paymentDetail,
    });

    // ── 6. DB transaction: order + wallet + balance ────────────────
    const txResult = await prisma.$transaction(async (tx) => {
      // 6a. Claim the order (prevents duplicate processing)
      const claimed = await tx.digigoldOrder.updateMany({
        where: { id: order.id, paymentStatus: { notIn: SUCCESS_STATUSES } },
        data: {
          paymentStatus: "success",
          orderStatus: "paid",
          txnId,
          gatewayOrderId,
          gatewayResponse: JSON.stringify(ppResponse),
          updatedAt: new Date(),
        },
      });

      if (claimed.count === 0) return { alreadyProcessed: true };

      // 6b. DigiTransaction
      await tx.digiTransaction.create({
        data: {
          orderId: order.id,
          userId: order.userId,
          orderNo: order.orderNo,
          metalType: order.metalType,
          orderType: orderTypeLabel,
          amount: order.amount,
          gst: order.gst,
          totalAmount: order.totalAmount ?? order.amount,
          goldRate: order.goldRate,
          goldGrams: order.goldGrams,
          paymentType: paymentMode || order.gatewayName,
          paymentStatus: "success",
          txnId,
          gatewayName: order.gatewayName,
          notes: [
            `GatewayOrderId: ${gatewayOrderId}`,
            `TxnId: ${txnId}`,
            utr ? `UTR: ${utr}` : null,
            upiTxnId ? `UPI TxnId: ${upiTxnId}` : null,
            vpa ? `VPA: ${vpa}` : null,
          ]
            .filter(Boolean)
            .join(" | "),
          ...(order.orderType === "sip" && { sipInstNo: order.sipInstallmentNo }),
        },
      });

      // 6c. Current wallet balance
      const walletAgg = await tx.digiWalletTransaction.aggregate({
        where: { userId: order.userId, metalType: order.metalType },
        _sum: { goldGrams: true, amount: true },
      });
      const newGramBalance = Number(walletAgg._sum.goldGrams || 0) + Number(order.goldGrams);

      // 6d. Guard duplicate wallet txn
      const existingWalletTxn = await tx.digiWalletTransaction.findUnique({
        where: { transactionId: txnId },
      });

      if (!existingWalletTxn) {
        await tx.digiWalletTransaction.create({
          data: {
            userId: order.userId,
            metalType: order.metalType,
            txnType: "wallet_amount",
            creditType: "credit",
            amount: order.walletCreditAmount ?? order.amount,
            goldGrams: order.goldGrams,
            goldRate: order.goldRate,
            balanceAfter: newGramBalance,
            interestBaseAfter: newGramBalance,
            orderType: orderTypeLabel,
            refOrderId: order.id,
            transactionId: txnId,
            testAccount: testAccountValue,
            item:
              order.orderType === "sip"
                ? `SIP Installment ${order.sipInstallmentNo}`
                : metalType === "SILVER"
                ? "Silver Savings"
                : "Gold Savings",
            status: "success",
            notes: [
              `Order: ${order.orderNo}`,
              `GatewayOrderId: ${gatewayOrderId}`,
              utr ? `UTR: ${utr}` : null,
              upiTxnId ? `UPI TxnId: ${upiTxnId}` : null,
              vpa ? `VPA: ${vpa}` : null,
            ]
              .filter(Boolean)
              .join(" | "),
          },
        });

        // 6e. User balance
        await tx.amigoUsers.update({
          where: { id: order.userId },
          data: metalType === "SILVER" ? { silverSavings: newGramBalance } : { goldSavings: newGramBalance },
        });
      }

      // 6f. SIP counters
      if (order.orderType === "sip" && order.sipSubscriptionDbId) {
        const sub = await tx.digigoldSipSubscription.findUnique({
          where: { id: order.sipSubscriptionDbId },
        });
        if (sub) {
          const nextDue = computeNextDue(sub.frequency);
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

      return { alreadyProcessed: false, newGramBalance, txnId, gatewayOrderId, utr, paidAmount };
    });

    if (txResult.alreadyProcessed) {
      await log("already_paid", "Already processed by another request.", { ...base, utr: utr || undefined });
      return res.status(200).json({
        text: "Success",
        message: "Already processed by another request.",
        order_no: order.orderNo,
      });
    }

    // ── 7. Post-payment: invoice, activity, notification ───────────
    try {
      const customer = await prisma.amigoUsers.findUnique({ where: { id: order.userId } });
      const paidOrder = { ...order, paymentStatus: "success", orderStatus: "paid", txnId };
      const isSip = paidOrder.orderType === "sip";
      let subscription = null;

      if (isSip && paidOrder.sipSubscriptionDbId) {
        subscription = await prisma.digigoldSipSubscription.findUnique({
          where: { id: paidOrder.sipSubscriptionDbId },
        });
      }

      const metal = String(paidOrder.metalType || "gold").toLowerCase();
      const type =
        isSip && metal === "gold"
          ? "digigold_sip_order"
          : isSip && metal === "silver"
          ? "digisilver_sip_order"
          : !isSip && metal === "gold"
          ? "digigold_standard_order"
          : "digisilver_standard_order";

      let invoicePdf = null;
      try {
        invoicePdf = await generateInvoicePdf({
          type,
          data: {
            customerName: customer?.fullName || "",
            customerId: customer?.customerId || customer?.id || "",
            phoneNumber: customer?.phoneNumber || "",
            email: customer?.email || "",
            address: customer?.address || "",
            orderNo: paidOrder.orderNo || "",
            orderDate: paidOrder.createdAt,
            paymentStatus: paidOrder.paymentStatus,
            txnId: paidOrder.txnId || "",
            planName: paidOrder.planName || subscription?.planName || "",
            metalType: paidOrder.metalType || "",
            caratType: paidOrder.caratType || "",
            goldRate: paidOrder.goldRate,
            goldGrams: paidOrder.goldGrams,
            amount: paidOrder.amount,
            gst: paidOrder.gst,
            totalAmount: paidOrder.totalAmount,
            paymentType: paymentMode || paidOrder.paymentType || "",
            ...(isSip &&
              subscription && {
                subscriptionId: subscription.id,
                frequency: subscription.frequency || "",
                installmentNo: paidOrder.sipInstallmentNo || 1,
                totalInstallments: paidOrder.sipTotalInstallments || subscription.totalInstallments || 0,
                startDate: subscription.startDate,
                nextDueDate: subscription.nextDueDate,
              }),
          },
        });
      } catch (invoiceErr) {
        console.error("[reconcile] Invoice generation failed:", invoiceErr.message);
      }

      await createUserActivity({
        activityType: isSip ? "digigold_sip_installment_paid" : "digigold_order_payment_success",
        userId: Number(paidOrder.userId),
        orderId: Number(paidOrder.id),
        source: { manual_reconcile: true },
      });

      await sendOrderPaidNotification({
        paidOrder,
        customer,
        subscription,
        invoicePdf,
        paymentMode,
        source: { manual_reconcile: true },
      });
    } catch (postErr) {
      console.error("[reconcile] Post-payment tasks failed:", postErr.message);
    }

    // ── 8. Log + respond ───────────────────────────────────────────
    await log("reconciled", "Order marked as paid and wallet credited.", {
      ...base,
      metalType: order.metalType,
      goldGrams: order.goldGrams,
      amount: order.totalAmount,
      utr: utr || undefined,
    });

    return res.status(200).json({
      text: "Success",
      message: "Order successfully reconciled and marked as paid.",
      data: {
        order_id: String(order.id),
        order_no: order.orderNo,
        user_id: order.userId,
        metal_type: order.metalType,
        gold_grams: String(order.goldGrams),
        amount: String(order.amount),
        total_amount: String(order.totalAmount),
        txn_id: txnId,
        gateway_order_id: gatewayOrderId,
        utr: utr || null,
        new_gold_balance: String(txResult.newGramBalance),
        payment_status: "success",
        order_status: "paid",
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-by-txn] Error:", err);
    await log("error", err.message);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-reconcile-bulk-check",  async (req, res) => {
  try {
    const {
      from,        // "2024-01-01"
      to,          // "2024-01-31"
      metalType,   // optional: "GOLD" | "SILVER"
      dryRun = true, // true = just report, false = auto-fix
      page = 1,
      limit = 50,
    } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to dates are required (YYYY-MM-DD)",
      });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }

    const take = Math.min(Math.max(Number(limit), 1), 200);
    const skip = (Math.max(Number(page), 1) - 1) * take;

    // ── 1. Fetch unpaid orders in date range ──────────────────────
    const where = {
      paymentStatus: { notIn: ["paid", "success", "completed", "approved"] },
      gatewayName: { contains: "phonepe", mode: "insensitive" },
      createdAt: { gte: fromDate, lte: toDate },
      orderType: { not: "sip" }, // SIP orders use different PhonePe order id
    };
    if (metalType) where.metalType = metalType.toUpperCase();

    const [unpaidOrders, totalUnpaid] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          orderNo: true,
          userId: true,
          metalType: true,
          paymentStatus: true,
          totalAmount: true,
          goldGrams: true,
          amount: true,
          gatewayName: true,
          gatewayOrderId: true,
          txnId: true,
          createdAt: true,
        },
      }),
      prisma.digigoldOrder.count({ where }),
    ]);

    if (unpaidOrders.length === 0) {
      return res.json({
        success: true,
        message: "No unpaid PhonePe orders found in this date range.",
        summary: { totalUnpaid: 0, totalChecked: 0, mismatchFound: 0, autoFixed: 0 },
        mismatches: [],
        pagination: { page: Number(page), limit: take, total: 0, totalPages: 0 },
      });
    }

    // ── 2. Check each order against PhonePe ───────────────────────
    const { client } = await getPhonePeClient();
    const mismatches = [];
    const autoFixed = [];
    const errors = [];

    // Process in batches of 10 to avoid hammering PhonePe
    for (let i = 0; i < unpaidOrders.length; i += 10) {
      const batch = unpaidOrders.slice(i, i + 10);

      const results = await Promise.allSettled(
        batch.map((order) => client.getOrderStatus(order.orderNo))
      );

      for (let j = 0; j < results.length; j++) {
        const order = batch[j];
        const result = results[j];

        if (result.status === "rejected") {
          errors.push({
            orderNo: order.orderNo,
            error: result.reason?.message || "PhonePe check failed",
          });
          continue;
        }

        const ppResponse = result.value;
        const state = (ppResponse.state || "").toUpperCase();

        if (state !== "COMPLETED") continue; // not paid on PhonePe either, skip

        // ── MISMATCH: PhonePe says COMPLETED, our DB says unpaid ──
        const paymentDetail = ppResponse.paymentDetails?.[0];
        const paidAmount = (ppResponse.amount || 0) / 100;
        const amountMatch = Math.abs(paidAmount - Number(order.totalAmount)) <= 1;

        const mismatch = {
          orderId: String(order.id),
          orderNo: order.orderNo,
          userId: String(order.userId),
          metalType: order.metalType,
          ourStatus: order.paymentStatus,
          phonepeState: state,
          ourAmount: String(order.totalAmount),
          phonePeAmount: String(paidAmount),
          amountMatch,
          txnId: paymentDetail?.transactionId || order.txnId || null,
          utr: paymentDetail?.rail?.utr || null,
          createdAt: order.createdAt,
          fixed: false,
        };

        // ── Auto-fix if dryRun = false and amounts match ──────────
        if (!dryRun && amountMatch) {
          let notifyAfterCommit = false;
          try {
            await prisma.$transaction(async (tx) => {
              const claimed = await tx.digigoldOrder.updateMany({
                where: {
                  id: order.id,
                  paymentStatus: { notIn: ["paid", "success", "completed", "approved"] },
                },
                data: {
                  paymentStatus: "success",
                  orderStatus: "paid",
                  txnId: mismatch.txnId,
                  gatewayOrderId: ppResponse.orderId || order.orderNo,
                  gatewayResponse: JSON.stringify(ppResponse),
                  updatedAt: new Date(),
                },
              });

              if (claimed.count > 0) {
                notifyAfterCommit = true;
                autoFixed.push(order.orderNo);
                mismatch.fixed = true;

                // Log it
                await tx.digigoldReconcileLog.create({
                  data: {
                    transactionId: String(mismatch.txnId || order.orderNo),
                    orderId: order.id,
                    orderNo: order.orderNo,
                    userId: order.userId,
                    metalType: order.metalType,
                    goldGrams: order.goldGrams,
                    amount: order.totalAmount,
                    utr: mismatch.utr,
                    status: "bulk_reconciled",
                    message: "Auto-fixed by bulk reconciliation",
                    adminId: req.user?.id ?? null,
                    adminName: req.user?.fullName || req.user?.name || null,
                  },
                });
              }
            });
            if (notifyAfterCommit) {
              const fullOrder = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
              if (fullOrder) {
                await notifyReconciledOrderPaid(fullOrder, {
                  paymentMode: paymentDetail?.paymentMode || "PhonePe",
                  txnId: mismatch.txnId || "",
                  source: { reconcile_source: "admin_bulk_reconcile" },
                });
              }
            }
          } catch (fixErr) {
            console.error(`[bulk-reconcile] Fix failed for ${order.orderNo}:`, fixErr.message);
            mismatch.fixError = fixErr.message;
          }
        }

        mismatches.push(mismatch);
      }
    }

    // ── 3. Summary ────────────────────────────────────────────────
    const amountMismatches = mismatches.filter((m) => !m.amountMatch);
    const totalPhonePeAmount = mismatches.reduce((sum, m) => sum + Number(m.phonePeAmount), 0);
    const totalOurAmount = mismatches.reduce((sum, m) => sum + Number(m.ourAmount), 0);

    return res.json({
      success: true,
      dryRun,
      summary: {
        dateRange: { from, to },
        totalUnpaid,          // total unpaid in DB for this range
        totalChecked: unpaidOrders.length, // checked this page
        mismatchFound: mismatches.length,  // PhonePe paid but our DB unpaid
        amountMismatches: amountMismatches.length, // amount doesn't match
        autoFixed: autoFixed.length,
        phonepeTotal: totalPhonePeAmount.toFixed(2),
        ourTotal: totalOurAmount.toFixed(2),
        difference: (totalPhonePeAmount - totalOurAmount).toFixed(2),
        errors: errors.length,
      },
      mismatches,
      errors,
      pagination: {
        page: Number(page),
        limit: take,
        total: totalUnpaid,
        totalPages: Math.ceil(totalUnpaid / take),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-bulk-check] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-reconcile-chit-bulk-check", async (req, res) => {
  try {
    const { from, to, dryRun = true, page = 1, limit = 50 } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to dates are required (YYYY-MM-DD)",
      });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }

    const take = Math.min(Math.max(Number(limit), 1), 200);
    const skip = (Math.max(Number(page), 1) - 1) * take;

    // ── 1. Fetch unpaid chit payments ─────────────────────────────
    // paymentStatus is Int: 0 = unpaid, 1 = paid
    // No createdAt — filter by created (VarChar) after fetch
    const where = {
      paymentStatus: 0,
      phonepeRedemptionStatus: 0,
      phonepeMerchantOrderId: { not: null },
    };

    const [allUnpaid, totalUnpaid] = await Promise.all([
      prisma.amigoChitOrdersPayments.findMany({
        where,
        orderBy: { id: "desc" },
        select: {
          id: true,
          orderId: true,
          orderNumber: true,
          amount: true,
          paymentStatus: true,
          phonepeRedemptionStatus: true,
          phonepeMerchantOrderId: true,
          transactionId: true,
          otherData: true,
          source: true,
          created: true,
        },
      }),
      prisma.amigoChitOrdersPayments.count({ where }),
    ]);

    // Filter by date range using created (VarChar field)
    const unpaidOrders = allUnpaid.filter((p) => {
      if (!p.created) return true;
      const d = new Date(p.created);
      return !isNaN(d) && d >= fromDate && d <= toDate;
    }).slice(skip, skip + take);

    if (unpaidOrders.length === 0) {
      return res.json({
        success: true,
        message: "No unpaid chit PhonePe payments found in this date range.",
        summary: { totalUnpaid: 0, totalChecked: 0, mismatchFound: 0, autoFixed: 0 },
        mismatches: [],
        pagination: { page: Number(page), limit: take, total: 0, totalPages: 0 },
      });
    }

    // ── 2. Check each against PhonePe ────────────────────────────
    const mismatches = [];
    const autoFixed = [];
    const errors = [];

    for (let i = 0; i < unpaidOrders.length; i += 10) {
      const batch = unpaidOrders.slice(i, i + 10);

      const results = await Promise.allSettled(
        batch.map((p) => verifyRedemptionOrder(p.phonepeMerchantOrderId))
      );

      for (let j = 0; j < results.length; j++) {
        const payment = batch[j];
        const result = results[j];

        if (result.status === "rejected") {
          errors.push({
            paymentId: String(payment.id),
            orderNumber: payment.orderNumber,
            error: result.reason?.message || "PhonePe check failed",
          });
          continue;
        }

        const ver = result.value;
        const state = (ver.state || "").toUpperCase();

        if (state !== "COMPLETED") continue;

        const pd = ver.data?.paymentDetails?.[0] || {};
        const paidAmount = (ver.data?.amount || 0) / 100;
        const ourAmount = Number(payment.amount || 0);
        const amountMatch = Math.abs(paidAmount - ourAmount) <= 1;

        const mismatch = {
          paymentId: String(payment.id),
          orderId: payment.orderId ? String(payment.orderId) : null,
          orderNumber: payment.orderNumber || null,
          ourStatus: payment.paymentStatus,
          phonepeState: state,
          ourAmount: String(ourAmount),
          phonePeAmount: String(paidAmount),
          amountMatch,
          txnId: pd.transactionId || payment.transactionId || null,
          utr: pd.rail?.utr || null,
          source: payment.source || null,
          created: payment.created || null,
          fixed: false,
        };

        // ── Auto-fix if dryRun = false and amounts match ──────────
        if (!dryRun && amountMatch) {
          try {
            await settleChitDebit(payment, ver, null);
            mismatch.fixed = true;
            autoFixed.push(payment.orderNumber || String(payment.id));

            // Reconcile log
            await prisma.digigoldReconcileLog.create({
              data: {
                transactionId: String(mismatch.txnId || payment.id),
                orderId: payment.orderId || null,
                orderNo: payment.orderNumber || null,
                amount: ourAmount,
                utr: mismatch.utr,
                status: "chit_bulk_reconciled",
                message: "Auto-fixed by chit bulk reconciliation",
                adminId: req.user?.id ?? null,
                adminName: req.user?.fullName || req.user?.name || null,
              },
            });
          } catch (fixErr) {
            console.error(`[chit-bulk-reconcile] Fix failed for ${payment.orderNumber}:`, fixErr.message);
            mismatch.fixError = fixErr.message;
          }
        }

        mismatches.push(mismatch);
      }
    }

    // ── 3. Summary ────────────────────────────────────────────────
    const amountMismatches = mismatches.filter((m) => !m.amountMatch);
    const totalPhonePeAmount = mismatches.reduce((sum, m) => sum + Number(m.phonePeAmount), 0);
    const totalOurAmount = mismatches.reduce((sum, m) => sum + Number(m.ourAmount), 0);

    return res.json({
      success: true,
      dryRun,
      summary: {
        dateRange: { from, to },
        totalUnpaid,
        totalChecked: unpaidOrders.length,
        mismatchFound: mismatches.length,
        amountMismatches: amountMismatches.length,
        autoFixed: autoFixed.length,
        phonepeTotal: totalPhonePeAmount.toFixed(2),
        ourTotal: totalOurAmount.toFixed(2),
        difference: (totalPhonePeAmount - totalOurAmount).toFixed(2),
        errors: errors.length,
      },
      mismatches,
      errors,
      pagination: {
        page: Number(page),
        limit: take,
        total: totalUnpaid,
        totalPages: Math.ceil(totalUnpaid / take),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-chit-bulk-check] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-reconcile-history", async (req, res) => {
  try {
    const { search = "", status = "", page = 1, limit = 20 } = req.body;
 
    const take = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const currentPage = Math.max(Number(page) || 1, 1);
 
    const where = {};
    if (status) where.status = status;
    if (String(search).trim()) {
      const s = String(search).trim();
      where.OR = [
        { transactionId: { contains: s, mode: "insensitive" } },
        { orderNo: { contains: s, mode: "insensitive" } },
        { utr: { contains: s, mode: "insensitive" } },
      ];
    }
 
    const [rows, total] = await Promise.all([
      prisma.digigoldReconcileLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (currentPage - 1) * take,
        take,
      }),
      prisma.digigoldReconcileLog.count({ where }),
    ]);
 
    // Decimal / BigInt are not JSON-safe
    const data = rows.map((r) => ({
      ...r,
      id: String(r.id),
      orderId: r.orderId != null ? String(r.orderId) : null,
      userId: r.userId != null ? String(r.userId) : null,
      goldGrams: r.goldGrams != null ? String(r.goldGrams) : null,
      amount: r.amount != null ? String(r.amount) : null,
    }));
 
    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page: currentPage,
        limit: take,
        total,
        totalPages: Math.max(Math.ceil(total / take), 1),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-history] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-reconcile-sip-bulk-check",  async (req, res) => {
  try {
    const {
      from,
      to,
      dryRun = true,
      page = 1,
      limit = 50,
    } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to dates are required (YYYY-MM-DD)",
      });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }

    const take = Math.min(Math.max(Number(limit), 1), 200);
    const skip = (Math.max(Number(page), 1) - 1) * take;

    const SUCCESS_STATUSES = ["paid", "success", "completed", "approved"];

    // ── 1. Fetch unpaid SIP orders ────────────────────────────────
    const where = {
      paymentStatus: { notIn: SUCCESS_STATUSES },
      gatewayName: { contains: "phonepe", mode: "insensitive" },
      orderType: "sip",
      createdAt: { gte: fromDate, lte: toDate },
    };

    const [unpaidOrders, totalUnpaid] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          orderNo: true,
          userId: true,
          metalType: true,
          paymentStatus: true,
          totalAmount: true,
          amount: true,
          goldGrams: true,
          gatewayName: true,
          gatewayOrderId: true,
          txnId: true,
          createdAt: true,
          orderType: true,
          sipSubscriptionDbId: true,
          sipInstallmentNo: true,
          sipTotalInstallments: true,
        },
      }),
      prisma.digigoldOrder.count({ where }),
    ]);

    if (unpaidOrders.length === 0) {
      return res.json({
        success: true,
        message: "No unpaid SIP PhonePe orders found in this date range.",
        summary: {
          totalUnpaid: 0,
          totalChecked: 0,
          mismatchFound: 0,
          autoFixed: 0,
        },
        mismatches: [],
        pagination: { page: Number(page), limit: take, total: 0, totalPages: 0 },
      });
    }

    // ── 2. Check each order against PhonePe ──────────────────────
    const { client } = await getPhonePeClient();
    const mismatches = [];
    const autoFixed = [];
    const errors = [];

    for (let i = 0; i < unpaidOrders.length; i += 10) {
      const batch = unpaidOrders.slice(i, i + 10);

      const results = await Promise.allSettled(
        batch.map((order) => client.getOrderStatus(order.orderNo))
      );

      for (let j = 0; j < results.length; j++) {
        const order = batch[j];
        const result = results[j];

        if (result.status === "rejected") {
          errors.push({
            orderNo: order.orderNo,
            error: result.reason?.message || "PhonePe check failed",
          });
          continue;
        }

        const ppResponse = result.value;
        const state = (ppResponse.state || "").toUpperCase();

        if (state !== "COMPLETED") continue;

        const paymentDetail = ppResponse.paymentDetails?.[0];
        const paidAmount = (ppResponse.amount || 0) / 100;
        const amountMatch = Math.abs(paidAmount - Number(order.totalAmount)) <= 1;

        const mismatch = {
          orderId: String(order.id),
          orderNo: order.orderNo,
          userId: String(order.userId),
          metalType: order.metalType,
          sipSubscriptionDbId: order.sipSubscriptionDbId
            ? String(order.sipSubscriptionDbId)
            : null,
          installmentNo: order.sipInstallmentNo || null,
          totalInstallments: order.sipTotalInstallments || null,
          ourStatus: order.paymentStatus,
          phonepeState: state,
          ourAmount: String(order.totalAmount),
          phonePeAmount: String(paidAmount),
          amountMatch,
          txnId: paymentDetail?.transactionId || order.txnId || null,
          utr: paymentDetail?.rail?.utr || null,
          createdAt: order.createdAt,
          fixed: false,
        };

        // ── Auto-fix if dryRun = false and amounts match ──────────
        if (!dryRun && amountMatch) {
          let notifyAfterCommit = false;
          try {
            await prisma.$transaction(async (tx) => {
              const claimed = await tx.digigoldOrder.updateMany({
                where: {
                  id: order.id,
                  paymentStatus: { notIn: SUCCESS_STATUSES },
                },
                data: {
                  paymentStatus: "success",
                  orderStatus: "paid",
                  txnId: mismatch.txnId,
                  gatewayOrderId: ppResponse.orderId || order.orderNo,
                  gatewayResponse: JSON.stringify(ppResponse),
                  updatedAt: new Date(),
                },
              });

              if (claimed.count === 0) return;

              notifyAfterCommit = true;
              autoFixed.push(order.orderNo);
              mismatch.fixed = true;

              // Update SIP subscription counters
              if (order.sipSubscriptionDbId) {
                const sub = await tx.digigoldSipSubscription.findUnique({
                  where: { id: order.sipSubscriptionDbId },
                });

                if (sub) {
                  const newPaidCount = (sub.paidInstallments || 0) + 1;
                  const isCompleted = newPaidCount >= sub.totalInstallments;
                  const nextDue = computeNextDue(sub.frequency);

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

              // DigiTransaction log
              await tx.digiTransaction.create({
                data: {
                  orderId: order.id,
                  userId: order.userId,
                  orderNo: order.orderNo,
                  metalType: order.metalType,
                  orderType: "sip",
                  amount: order.amount,
                  totalAmount: order.totalAmount,
                  goldGrams: order.goldGrams,
                  paymentType: "PhonePe",
                  paymentStatus: "success",
                  txnId: mismatch.txnId,
                  gatewayName: order.gatewayName,
                  notes: [
                    `GatewayOrderId: ${ppResponse.orderId || order.orderNo}`,
                    mismatch.txnId ? `TxnId: ${mismatch.txnId}` : null,
                    mismatch.utr ? `UTR: ${mismatch.utr}` : null,
                    `SIP Installment: ${order.sipInstallmentNo}`,
                  ]
                    .filter(Boolean)
                    .join(" | "),
                  sipInstNo: order.sipInstallmentNo,
                },
              });

              // Reconcile log
              await tx.digigoldReconcileLog.create({
                data: {
                  transactionId: String(mismatch.txnId || order.orderNo),
                  orderId: order.id,
                  orderNo: order.orderNo,
                  userId: order.userId,
                  metalType: order.metalType,
                  goldGrams: order.goldGrams,
                  amount: order.totalAmount,
                  utr: mismatch.utr,
                  status: "sip_bulk_reconciled",
                  message: `Auto-fixed by SIP bulk reconciliation (installment ${order.sipInstallmentNo})`,
                  adminId: req.user?.id ?? null,
                  adminName: req.user?.fullName || req.user?.name || null,
                },
              });
            });
            if (notifyAfterCommit) {
              const fullOrder = await prisma.digigoldOrder.findUnique({ where: { id: order.id } });
              if (fullOrder) {
                await notifyReconciledOrderPaid(fullOrder, {
                  paymentMode: paymentDetail?.paymentMode || "PhonePe",
                  txnId: mismatch.txnId || "",
                  source: { reconcile_source: "admin_sip_bulk_reconcile" },
                });
              }
            }
          } catch (fixErr) {
            console.error(
              `[sip-bulk-reconcile] Fix failed for ${order.orderNo}:`,
              fixErr.message
            );
            mismatch.fixError = fixErr.message;
          }
        }

        mismatches.push(mismatch);
      }
    }

    // ── 3. Summary ────────────────────────────────────────────────
    const amountMismatches = mismatches.filter((m) => !m.amountMatch);
    const totalPhonePeAmount = mismatches.reduce(
      (sum, m) => sum + Number(m.phonePeAmount),
      0
    );
    const totalOurAmount = mismatches.reduce(
      (sum, m) => sum + Number(m.ourAmount),
      0
    );

    return res.json({
      success: true,
      dryRun,
      summary: {
        dateRange: { from, to },
        totalUnpaid,
        totalChecked: unpaidOrders.length,
        mismatchFound: mismatches.length,
        amountMismatches: amountMismatches.length,
        autoFixed: autoFixed.length,
        phonepeTotal: totalPhonePeAmount.toFixed(2),
        ourTotal: totalOurAmount.toFixed(2),
        difference: (totalPhonePeAmount - totalOurAmount).toFixed(2),
        errors: errors.length,
      },
      mismatches,
      errors,
      pagination: {
        page: Number(page),
        limit: take,
        total: totalUnpaid,
        totalPages: Math.ceil(totalUnpaid / take),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-sip-bulk-check] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Scheduled from cron/registerCrons.js ("sip-autopay", hourly)


// Scheduled from cron/registerCrons.js ("sip-reconcile", every 6 hours)

// ── Chit autopay: user cancels the mandate ──────────────────────────────────
router.post("/app-chit-cancel-autopay", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, chit_order_id } = req.body;
    if (!user_id || !chit_order_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id and chit_order_id are required.",
      });
    }

    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: Number(chit_order_id), userId: Number(user_id) },
    });
    if (!order)
      return res
        .status(404)
        .json({ text: "Error", message: "Chit order not found." });

    const pm = chitParseJson(order.paymentMode);
    if (!pm.autopay || !pm.merchantSubscriptionId) {
      return res
        .status(200)
        .json({ text: "Error", message: "No Autopay mandate on this chit." });
    }
    if (["cancelled", "revoked", "expired", "completed"].includes(pm.subscriptionStatus)) {
      return res
        .status(200)
        .json({ text: "Error", message: "Autopay is not active on this chit." });
    }

    const r = await phonepeSubApi(
      "POST",
      `/checkout/v2/subscriptions/${pm.merchantSubscriptionId}/cancel`,
    );
    if (!r.ok) {
      console.error("[cancel-chit-autopay]", JSON.stringify(r.data));
      return res.status(200).json({
        text: "Error",
        message: "Something went wrong. Try again later.",
      });
    }

    await applyChitSubscriptionState(order, "cancelled");

    return res.status(200).json({
      text: "Success",
      message:
        "Autopay cancelled. You can now pay the remaining instalments manually.",
    });
  } catch (err) {
    console.error("[cancel-chit-autopay]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-run-chit-autopay", requireAppUserAuth, async (req, res) => {
  const triggeredBy = req.user?.id || "admin";
  try {
    const result = await runChitAutopayJob({ triggeredBy });
    return res.json({ success: true, data: result });
  } catch (e) {
    console.error("Chit autopay job error:", e);
    return res
      .status(500)
      .json({ success: false, message: "Chit autopay job failed", error: e.message });
  }
});

router.post("/admin-run-chit-autopay-reconcile", requireAppUserAuth, async (req, res) => {
  if (
    !process.env.SIP_JOB_KEY ||
    req.headers["x-admin-key"] !== process.env.SIP_JOB_KEY
  ) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  try {
    await runChitAutopayReconcileJob();
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

router.post("/admin-reconcile-chit-autopay-bulk-check", async (req, res) => {
  try {
    const { from, to, dryRun = true, page = 1, limit = 50 } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to dates are required (YYYY-MM-DD)",
      });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }

    const take = Math.min(Math.max(Number(limit), 1), 200);
    const skip = (Math.max(Number(page), 1) - 1) * take;

    // ── 1. Fetch stuck chit autopay payments ─────────────────────
    // No createdAt field — use created (VarChar) for date filtering after fetch
    const where = {
      paymentStatus: 0,
      phonepeRedemptionStatus: 0,
      source: "autopay",
      phonepeMerchantOrderId: { not: null },  // must have a PhonePe merchant order id
    };

    const allStuck = await prisma.amigoChitOrdersPayments.findMany({
      where,
      orderBy: { id: "asc" },
      select: {
        id: true,
        orderId: true,
        orderNumber: true,
        amount: true,
        paymentStatus: true,
        phonepeRedemptionStatus: true,
        phonepeMerchantOrderId: true,
        transactionId: true,
        otherData: true,
        source: true,
        created: true,
      },
    });

    // Filter by date range using created (VarChar field)
    const filtered = allStuck.filter((p) => {
      if (!p.created) return true;
      const d = new Date(p.created);
      return !isNaN(d) && d >= fromDate && d <= toDate;
    });

    const totalStuck = filtered.length;
    const stuckPayments = filtered.slice(skip, skip + take);

    if (stuckPayments.length === 0) {
      return res.json({
        success: true,
        message: "No stuck chit autopay payments found in this date range.",
        summary: { totalStuck: 0, totalChecked: 0, completed: 0, failed: 0, pending: 0, autoFixed: 0 },
        results: [],
        pagination: { page: Number(page), limit: take, total: 0, totalPages: 0 },
      });
    }

    // ── 2. Check each against PhonePe ────────────────────────────
    const results = [];
    let autoFixed = 0;
    let completedCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    const errors = [];

    for (const payment of stuckPayments) {
      // phonepeMerchantOrderId is now directly on the record
      const mId = payment.phonepeMerchantOrderId;

      if (!mId) {
        results.push({
          paymentId: String(payment.id),
          orderId: payment.orderId ? String(payment.orderId) : null,
          orderNumber: payment.orderNumber || null,
          mId: null,
          state: "NO_MERCHANT_ID",
          fixed: false,
        });
        continue;
      }

      let ver = null;
      try {
        ver = await verifyRedemptionOrder(mId);
      } catch (e) {
        errors.push({ paymentId: String(payment.id), mId, error: e.message });
        continue;
      }

      const row = {
        paymentId: String(payment.id),
        orderId: payment.orderId ? String(payment.orderId) : null,
        orderNumber: payment.orderNumber || null,
        mId,
        state: ver.state || "UNKNOWN",
        amount: payment.amount ? String(payment.amount) : null,
        created: payment.created || null,
        fixed: false,
      };

      if (ver.state === "COMPLETED") {
        completedCount++;

        if (!dryRun) {
          try {
            await settleChitDebit(payment, ver, null);
            row.fixed = true;
            autoFixed++;

            // Reconcile log
            await prisma.digigoldReconcileLog.create({
              data: {
                transactionId: String(payment.phonepeMerchantOrderId || payment.id),
                orderId: payment.orderId || null,
                orderNo: payment.orderNumber || null,
                amount: Number(payment.amount || 0),
                status: "chit_bulk_reconciled",
                message: "Auto-fixed by chit autopay bulk reconciliation",
                adminId: req.user?.id ?? null,
                adminName: req.user?.fullName || req.user?.name || null,
              },
            });
          } catch (fixErr) {
            row.fixError = fixErr.message;
            console.error(`[chit-autopay-bulk] settle failed for ${mId}:`, fixErr.message);
          }
        }
      } else if (["FAILED", "CANCELLED", "EXPIRED"].includes(ver.state)) {
        failedCount++;
      } else {
        pendingCount++;
      }

      results.push(row);
    }

    return res.json({
      success: true,
      dryRun,
      summary: {
        dateRange: { from, to },
        totalStuck,
        totalChecked: stuckPayments.length,
        completed: completedCount,
        failed: failedCount,
        pending: pendingCount,
        noMerchantId: results.filter((r) => r.state === "NO_MERCHANT_ID").length,
        autoFixed,
        errors: errors.length,
      },
      results,
      errors,
      pagination: {
        page: Number(page),
        limit: take,
        total: totalStuck,
        totalPages: Math.ceil(totalStuck / take),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-chit-autopay-bulk-check] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/admin-reconcile-sip-autopay-bulk-check",  async (req, res) => {
  try {
    const { from, to, dryRun = true, page = 1, limit = 50 } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to dates are required (YYYY-MM-DD)",
      });
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    if (isNaN(fromDate) || isNaN(toDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format" });
    }

    const take = Math.min(Math.max(Number(limit), 1), 200);
    const skip = (Math.max(Number(page), 1) - 1) * take;

    // ── 1. Fetch stuck SIP autopay orders ────────────────────────
    const where = {
      orderType: "sip",
      gatewayName: { equals: "PhonePe", mode: "insensitive" },
      paymentStatus: "pending",
      orderStatus: "unpaid",
      phonepe_merchant_order_id: { not: null },
      updatedAt: { gte: fromDate, lte: toDate },
    };

    const [stuckOrders, totalStuck] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where,
        orderBy: { updatedAt: "asc" },
        skip,
        take,
        select: {
          id: true,
          orderNo: true,
          userId: true,
          metalType: true,
          paymentStatus: true,
          orderStatus: true,
          totalAmount: true,
          amount: true,
          goldGrams: true,
          goldRate: true,
          gatewayName: true,
          phonepe_merchant_order_id: true,
          sipSubscriptionDbId: true,
          sipInstallmentNo: true,
          sipTotalInstallments: true,
          updatedAt: true,
          createdAt: true,
        },
      }),
      prisma.digigoldOrder.count({ where }),
    ]);

    if (stuckOrders.length === 0) {
      return res.json({
        success: true,
        message: "No stuck SIP autopay orders found in this date range.",
        summary: { totalStuck: 0, totalChecked: 0, completed: 0, failed: 0, pending: 0, autoFixed: 0 },
        results: [],
        pagination: { page: Number(page), limit: take, total: 0, totalPages: 0 },
      });
    }

    // ── 2. Check each against PhonePe ────────────────────────────
    const results = [];
    let autoFixed = 0;
    let completedCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    const errors = [];

    for (const order of stuckOrders) {
      const mId = order.phonepe_merchant_order_id;

      let ver = null;
      try {
        ver = await verifyRedemptionOrder(mId);
      } catch (e) {
        errors.push({ orderNo: order.orderNo, mId, error: e.message });
        continue;
      }

      const row = {
        orderId: String(order.id),
        orderNo: order.orderNo,
        userId: String(order.userId),
        metalType: order.metalType,
        mId,
        state: ver.state || "UNKNOWN",
        ourAmount: String(order.totalAmount),
        installmentNo: order.sipInstallmentNo || null,
        sipSubscriptionDbId: order.sipSubscriptionDbId
          ? String(order.sipSubscriptionDbId)
          : null,
        updatedAt: order.updatedAt,
        fixed: false,
      };

      if (ver.state === "COMPLETED") {
        completedCount++;

        if (!dryRun) {
          try {
            const pd = ver.data?.paymentDetails?.[0] || {};
            await markSipOrderPaid(order, {
              transactionId: pd.transactionId || "",
              bankRefNo: pd.rail?.utr || pd.bankReferenceNumber || "",
              paymentMode: pd.paymentMode || "PhonePe",
              merchantOrderId: mId,
              rawBody: ver.data,
            });
            row.fixed = true;
            row.txnId = pd.transactionId || null;
            row.utr = pd.rail?.utr || null;
            autoFixed++;
          } catch (fixErr) {
            row.fixError = fixErr.message;
            console.error(`[sip-autopay-bulk] fix failed for ${order.orderNo}:`, fixErr.message);
          }
        }
      } else if (["FAILED", "CANCELLED", "EXPIRED"].includes(ver.state)) {
        failedCount++;

        if (!dryRun) {
          try {
            await handleSipDebitFailure(order, ver.data);
            row.failureHandled = true;
          } catch (failErr) {
            row.failureError = failErr.message;
          }
        }
      } else if (ver.status === 404) {
        // Unknown on PhonePe — release merchant order id
        if (!dryRun) {
          await prisma.digigoldOrder.updateMany({
            where: { id: order.id, paymentStatus: "pending" },
            data: { phonepe_merchant_order_id: null },
          });
          row.released = true;
        }
        pendingCount++;
      } else {
        pendingCount++;
      }

      results.push(row);
    }

    return res.json({
      success: true,
      dryRun,
      summary: {
        dateRange: { from, to },
        totalStuck,
        totalChecked: stuckOrders.length,
        completed: completedCount,   // PhonePe COMPLETED but our DB stuck
        failed: failedCount,          // PhonePe FAILED/CANCELLED/EXPIRED
        pending: pendingCount,        // Still unresolved on PhonePe
        autoFixed,
        errors: errors.length,
      },
      results,
      errors,
      pagination: {
        page: Number(page),
        limit: take,
        total: totalStuck,
        totalPages: Math.ceil(totalStuck / take),
      },
    });
  } catch (err) {
    console.error("[admin-reconcile-sip-autopay-bulk-check] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// async function markPawnDuesPaid(orderNo, { trackingId, mode } = {}) {
//   const r = await prisma.amigoPawnBrokingLoansPayments.updateMany({
//     where: { paymentOrderId: String(orderNo), paymentStatus: 0 },
//     data: {
//       paymentStatus: 1,
//       transactionId: String(trackingId || orderNo),
//       paymentMode: mode || "online",
//       created: pawnNow(), // used as the "paid date" in the detail API
//     },
//   });
//   return r.count;
// }

const pawnNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");

async function markPawnDuesPaid(orderNo, { trackingId, mode, raw } = {}) {
  const now = pawnNow();
  const r = await prisma.amigoPawnBrokingLoansPayments.updateMany({
    where: { paymentOrderId: String(orderNo), paymentStatus: 0 },
    data: {
      paymentStatus: 1,
      transactionId: String(trackingId || orderNo),
      paymentMode: mode || "online",
      paidDate: now.slice(0, 10),
      created: now,
      ...(raw ? { transactionDetails: JSON.stringify(raw) } : {}),
    },
  });

  if (r.count > 0) {
    const fullRows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { paymentOrderId: String(orderNo), type: "full", paymentStatus: 1 },
      select: { loanId: true },
    });
    for (const f of fullRows) {
      await prisma.amigoPawnBrokingLoans.update({
        where: { id: f.loanId },
        data: { status: "closed", closedDate: now.slice(0, 10) },
      });
      const links = await prisma.amigoPawnBrokingLoanItems.findMany({
        where: { loanId: f.loanId },
        select: { itemId: true },
      });
      const itemIds = links.map((l) => l.itemId).filter(Boolean);
      if (itemIds.length) {
        await prisma.amigoPawnBrokingItems.updateMany({
          where: { id: { in: itemIds } },
          data: { status: "released" },
        });
      }
    }
  }
  return r.count;
}

// Payment failed / cancelled: free the rows so the customer can try again
async function releasePawnDues(orderNo) {
  await prisma.amigoPawnBrokingLoansPayments.updateMany({
    where: { paymentOrderId: String(orderNo), paymentStatus: 0 },
    data: { paymentOrderId: null },
  });
}


router.post("/app-pawn-broking-pay-due", requireAppUserAuth, async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const rawIds = Array.isArray(req.body?.ids)
      ? req.body.ids
      : [req.body?.id ?? req.body?.due_id];
    const ids = [...new Set(rawIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];

    const fail = (message) =>
      res.status(200).json({ status: false, success: false, text: "Error", message });

    if (!userId || !ids.length) return fail("user_id, id are required");
    if (req.user?.id && Number(req.user.id) !== userId) return fail("Unauthorized");

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, email: true, phoneNumber: true },
    });
    if (!user) return fail("Incorrect login details.");

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) return fail(paymentWindow.message);

    // ── Validate the dues ──
    const rows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { id: { in: ids } },
    });
    if (rows.length !== ids.length) return fail("Due not found");

    const loanIds = [...new Set(rows.map((r) => r.loanId))];
    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: { id: { in: loanIds }, userId }, // userId = ownership check
    });
    const loanMap = new Map(loans.map((l) => [l.id, l]));

    for (const r of rows) {
      const loan = loanMap.get(r.loanId);
      if (!loan) return fail("Due not found");
      if (String(loan.status || "").toLowerCase() !== "active") return fail("Only active loans can be paid");
      if (
        String(r.type || "").toLowerCase() === "principal" ||
        String(r.transactionType || "").toLowerCase() !== "credit"
      ) {
        return fail("This item is not payable");
      }
      if (Number(r.paymentStatus) === 1) return fail("This due is already paid");
    }

    // Amount comes from the DB, never from the app
    const totalAmount = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const payAmount = Number(totalAmount.toFixed(2));
    if (!(payAmount > 0)) return fail("Invalid due amount");
    if (payAmount < 1) return fail("Amount is below the minimum payable amount (₹1.00)");

    // ── Pick the gateway ──
    const activeGateway = await prisma.amigoPaygateway.findFirst({
      where: { status: 0, paymode: "Live" },
      orderBy: { id: "asc" },
    });
    if (!activeGateway) return fail("No active payment gateway is available right now.");

    const resolvedGateway = activeGateway.gatewayName;
    const paymentGatewayId = `PWNDUE${Date.now()}${userId}`;

    // Tag the rows with this gateway order (status stays pending)
    await prisma.amigoPawnBrokingLoansPayments.updateMany({
      where: { id: { in: ids } },
      data: {
        paymentOrderId: paymentGatewayId,
        paymentGatewayType: String(resolvedGateway).toLowerCase(),
        paymentMode: String(resolvedGateway).toLowerCase(),
      },
    });

    let result;
    try {
      result = await initiatePayment({
        gateway: resolvedGateway,
        orderId: paymentGatewayId,
        amount: payAmount,
        userId,
        callbackPath: "/app-ccavenue-pawn-due-response",
        extraParams: {
          billing_name: user.fullName || "",
          billing_email: user.email || "",
          billing_tel: user.phoneNumber || "",
        },
      });
    } catch (gwErr) {
      await releasePawnDues(paymentGatewayId);
      throw gwErr;
    }

    if (result._formHtml && result._orderId) {
      _ccavenueFormCache.set(result._orderId, result._formHtml);
      setTimeout(() => _ccavenueFormCache.delete(result._orderId), 10 * 60 * 1000);
    }

    return res.status(200).json({
      status: true,
      success: true,
      text: "success",
      message: "Order created successfully",
      data: {
        subscription_id: "",
        order_id: rows[0].id,
        order_no: paymentGatewayId,
        payment_order_id: paymentGatewayId,
        loan_id: rows[0].loanId,
        total_amount: payAmount.toFixed(2),
        quick_payment_method: result.payment_method,
        subscription_payment_method: 0,
        navigate: "payment",
        payload_data: result.payload_data || {},
        sdkpayload: result.sdkpayload || {},
        phonepe_payload_data: result.phonepe_payload_data || {},
      },
    });
  } catch (err) {
    console.error("app-pawn-broking-pay-due error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      text: "Error",
      message: "Failed to create payment",
    });
  }
});

// ── 2. CCAvenue callback (gateway posts here) ─────────────────────────
router.post("/app-ccavenue-pawn-due-response", async (req, res) => {
  try {
    const cb = await parseCallback(req);
    const orderNo = String(cb.orderNo || "");

    const rows = orderNo
      ? await prisma.amigoPawnBrokingLoansPayments.findMany({
          where: { paymentOrderId: orderNo },
        })
      : [];

    if (!rows.length) {
      return res.redirect(`${process.env.FRONTEND_URL}/payment-failed?reason=order_not_found`);
    }

    if (cb.paymentStatus !== "success") {
      await releasePawnDues(orderNo);
      return res.redirect(`${process.env.FRONTEND_URL}/payment-failed?payment_order_id=${orderNo}`);
    }

    // Amount must match what we asked the gateway to collect
    const expected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const got = Number(cb.rawParams?.amount ?? cb.rawParams?.mer_amount);
    if (Number.isFinite(got) && Math.abs(got - expected) > 0.01) {
      console.error("[pawn-due] amount mismatch", orderNo, got, expected);
      return res.redirect(`${process.env.FRONTEND_URL}/payment-failed?reason=amount_mismatch`);
    }

    await markPawnDuesPaid(orderNo, {
      trackingId: cb.trackingId,
      mode: cb.paymentMode || "CCAvenue",
      raw: cb.rawParams,
    });

    return res.redirect(`${process.env.FRONTEND_URL}/payment-success?payment_order_id=${orderNo}`);
  } catch (err) {
    console.error("app-ccavenue-pawn-due-response error:", err);
    return res.redirect(`${process.env.FRONTEND_URL}/payment-failed?reason=server_error`);
  }
});

// ── 3. Status check (app polls this after the gateway screen) ─────────
// body: { user_id | userId, payment_order_id }
router.post("/app-pawn-broking-pay-due-status", requireAppUserAuth, async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const orderNo = String(req.body?.order_id || "").trim();

    if (!userId || !orderNo) {
      return res.status(200).json({
        text: "Error",
        message: "user_id, payment_order_id are required",
      });
    }
    if (req.user?.id && Number(req.user.id) !== userId) {
      return res.status(200).json({ text: "Error", message: "Unauthorized" });
    }

    const base = `${process.env.BASE_URL}/api/uploads`;
    const money = (n) => `₹${Number(n || 0).toFixed(2)}`;
    const fmtDate = (d) => {
      const x = new Date(d);
      return isNaN(x.getTime())
        ? String(d || "")
        : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    };

    // Builds the response from the current DB state (called once, at the end)
    const respond = async (state) => {
      const payRows = await prisma.amigoPawnBrokingLoansPayments.findMany({
        where: { paymentOrderId: orderNo },
        orderBy: { id: "asc" },
      });
      const loan = payRows.length
        ? await prisma.amigoPawnBrokingLoans.findFirst({
            where: { id: payRows[0].loanId, userId },
          })
        : null;

      const ok = state === "COMPLETED";
      const pending = state === "PENDING";
      const isClose = payRows.some((r) => String(r.type).toLowerCase() === "full");
      const total = payRows.reduce((s, r) => s + Number(r.amount || 0), 0);
      const mode = String(payRows[0]?.paymentMode || payRows[0]?.paymentGatewayType || "").toLowerCase();
      const txnId = payRows[0]?.transactionId || "";

      let title, subTitle, message;
      if (ok) {
        title = "Payment Successful!";
        subTitle = isClose
          ? "Your loan has been closed successfully"
          : "Your loan payment has been received";
        message = "Payment Done Successfully";
      } else if (pending) {
        title = "Payment Processing";
        subTitle = "We are confirming your payment. Please check again shortly";
        message = "Payment is being processed";
      } else {
        title = "Payment Failed";
        subTitle = "Your payment was not completed. Please try again";
        message = "Payment Failed";
      }

      // ── Payment method + UTR from the saved gateway response ──
      const details = payRows.find((r) => r.transactionDetails)?.transactionDetails || "";
      const utr = details ? extractUtr(details) : "";
      const { vpa } = details ? extractPaymentInfo(details) : { vpa: "" };
      const upiApp = vpa ? upiAppFromVpa(vpa) : "";

      const methodLabel = vpa
        ? upiApp ? `${upiApp} UPI` : "UPI"
        : paymentMethodLabel(mode, payRows[0]?.paymentGatewayType);

      const methodImg = vpa
        ? "upi.png"
        : mode.includes("phonepe")
          ? "phonepe.png"
          : mode.includes("avenue")
            ? "ccavenue.png"
            : mode.includes("card")
              ? "card.png"
              : null;

      // ── Amount rows ──
      let amountRows = [];
      if (isClose) {
        // Force close: reuse the summary saved on the "full" row
        const fullRow = payRows.find((r) => String(r.type).toLowerCase() === "full");
        let saved = [];
        try { saved = JSON.parse(fullRow?.summary || "[]"); } catch { saved = []; }
        amountRows = saved
          .filter((s) => s.key !== "total")
          .map((s) => ({ key: s.name, value: money(s.value), is_total: false }));
      } else {
        amountRows = payRows
          .filter((r) => String(r.type).toLowerCase() === "interest")
          .map((r) => ({
            key: `Interest Due (${fmtDate(r.dueDate)})`,
            value: money(r.amount),
            is_total: false,
          }));
      }

      const payment_status_summary = [
        ...(ok ? [{ key: "Transaction ID", value: String(utr || txnId || "-"), is_total: false }] : []),
        { key: "Payment Method", value: methodLabel, is_total: false },
        { key: "Loan No", value: String(loan?.pawnOrderNo || "-"), is_total: false },
        ...amountRows,
        { key: "Total Amount", value: money(total), is_total: true },
      ];

      return res.status(200).json({
        text: "Success",
        message,
        data: {
          // kept from the old response so the app does not break
          state, // COMPLETED | PENDING | FAILED
          payment_status: ok,
          payment_status_icon: `${base}/${ok ? "payment_success.png" : "payment_fail.png"}`,
          payment_order_id: orderNo,

          // success-screen fields
          order_id: String(loan?.pawnOrderNo || orderNo),
          order_type: isClose ? "pawn_close" : "pawn_due",
          loan_id: loan ? String(loan.id) : "",
          amount: total.toFixed(2),
          total_amount: total.toFixed(2),
          download_url: "",
          status_title: title,
          status_sub_title: subTitle,
          status_img_url: `${base}/${ok ? "payment_success.png" : "payment_fail.png"}`,
          payment_method_image_url: methodImg ? `${base}/${methodImg}` : "",
          payment_status_summary,
        },
      });
    };

    const rows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { paymentOrderId: orderNo },
    });
    if (!rows.length) return respond("FAILED");

    // ownership
    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.loanId))] }, userId },
      select: { id: true },
    });
    if (loans.length === 0) return respond("FAILED");

    if (rows.every((r) => Number(r.paymentStatus) === 1)) {
      return respond("COMPLETED");
    }

    // Still pending: ask the gateway, never trust the app
    const expected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const gateway = String(rows[0].paymentMode || rows[0].paymentGatewayType || "").toLowerCase();

    if (gateway.includes("phonepe")) {
      try {
        const { client } = await getPhonePeClient();
        const pp = await client.getOrderStatus(orderNo);
        const state = String(pp.state || "").toUpperCase();

        if (state === "COMPLETED") {
          const paidAmt = Number(pp.amount) / 100;
          if (Number.isFinite(paidAmt) && Math.abs(paidAmt - expected) > 0.01) {
            console.error("[pawn-due] phonepe amount mismatch", orderNo, paidAmt, expected);
            return respond("FAILED");
          }
          await markPawnDuesPaid(orderNo, {
            trackingId: pp.orderId || orderNo,
            mode: "PhonePe",
            raw: pp,
          });
          return respond("COMPLETED");
        }
        if (state === "FAILED") {
          await releasePawnDues(orderNo);
          return respond("FAILED");
        }
        return respond("PENDING");
      } catch (e) {
        console.error("[pawn-due-status] phonepe:", e.message);
        return respond("PENDING");
      }
    }

    if (gateway.includes("ccavenue") || gateway.includes("avenue")) {
      try {
        const r = await fetchCcavenueStatus(orderNo);
        const st = String(r.order_status || "").toLowerCase();

        if (["successful", "shipped", "success"].includes(st)) {
          if (Math.abs(Number(r.order_amt) - expected) > 0.01) {
            console.error("[pawn-due] cc amount mismatch", orderNo, r.order_amt, expected);
            return respond("FAILED");
          }
          await markPawnDuesPaid(orderNo, {
            trackingId: r.reference_no || orderNo,
            mode: "CCAvenue",
            raw: r,
          });
          return respond("COMPLETED");
        }
        if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
          await releasePawnDues(orderNo);
          return respond("FAILED");
        }
        return respond("PENDING");
      } catch (e) {
        console.error("[pawn-due-status] ccavenue:", e.message);
        return respond("PENDING");
      }
    }

    return respond("PENDING");
  } catch (err) {
    console.error("app-pawn-broking-pay-due-status error:", err);
    return res.status(500).json({ text: "Error", message: "Something went wrong" });
  }
});

router.post("/app-pawn-broking-force-close", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const loanId = Number(req.body?.id || req.body?.loan_id);

    const fail = (message) =>
      res.status(200).json({ status: false, success: false, text: "Error", message });

    if (!userId || !loanId) return fail("user_id, id are required");
    if (req.user?.id && Number(req.user.id) !== userId) return fail("Unauthorized");

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, email: true, phoneNumber: true },
    });
    if (!user) return fail("Incorrect login details.");

    const paymentWindow = await checkPaymentWindow(prisma);
    if (!paymentWindow.allowed) return fail(paymentWindow.message);

    const loan = await prisma.amigoPawnBrokingLoans.findFirst({ where: { id: loanId, userId } });
    if (!loan) return fail("Loan not found");
    if (String(loan.status || "").toLowerCase() !== "active") return fail("Only active loans can be closed");

    // ── Force close calculation (same as the summary route) ──
    const settings = await prisma.amigoPawnBrokingSettings.findFirst({ orderBy: { id: "asc" } });
    const forceCloseCharges = Number(settings?.forceCloseCharges || 0);

    const paidRows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { loanId, transactionType: "credit", paymentStatus: 1 },
      select: { amount: true },
    });
    const paidAmount = paidRows.reduce((s, p) => s + Number(p.amount || 0), 0);

    const startD = new Date(loan.loanDate);
    const nowD = new Date();
    let closureMonth =
      (nowD.getFullYear() - startD.getFullYear()) * 12 + (nowD.getMonth() - startD.getMonth());
    if (nowD.getDate() < startD.getDate()) closureMonth -= 1;
    closureMonth = Math.max(0, closureMonth);

    const loanAmount = Number(loan.loanAmount || 0);
    const maturityAmount = Number(loan.maturityAmount || 0);
    const totalMonths = 12;
    const totalInterest = maturityAmount - loanAmount;
    const monthlyPrincipal = loanAmount / totalMonths;
    const monthlyInterest = totalInterest / totalMonths;
    const monthlyEMI = monthlyPrincipal + monthlyInterest;
    const estimatedEMIsPaid = monthlyEMI > 0 ? paidAmount / monthlyEMI : 0;
    const remainingPrincipal = loanAmount - monthlyPrincipal * estimatedEMIsPaid;
    const interestTillClosure = monthlyInterest * closureMonth;
    const pendingAmount = Number((remainingPrincipal + interestTillClosure).toFixed(2));

    const f2 = (n) => Number(n || 0).toFixed(2);
    const grandTotal = Number((pendingAmount + forceCloseCharges).toFixed(2));

    if (grandTotal < 1) return fail("Amount is below the minimum payable amount (₹1.00)");

    const summary = [
      { key: "amount_to_pay", name: "Amount to Pay", value: f2(pendingAmount) },
      ...(forceCloseCharges > 0
        ? [{ key: "force_close_charges", name: "Force Close Charges", value: f2(forceCloseCharges) }]
        : []),
      { key: "total", name: "Total", value: f2(grandTotal) },
    ];

    // ── Gateway ──
    const activeGateway = await prisma.amigoPaygateway.findFirst({
      where: { status: 0, paymode: "Live" },
      orderBy: { id: "asc" },
    });
    if (!activeGateway) return fail("No active payment gateway is available right now.");

    const resolvedGateway = activeGateway.gatewayName;
    const paymentGatewayId = `PWNCLS${Date.now()}${userId}`;
    const nowStr = new Date().toISOString().slice(0, 19).replace("T", " ");

    // ── "full" payment row: reuse an unpaid one, else create ──
    const existing = await prisma.amigoPawnBrokingLoansPayments.findFirst({
      where: { loanId, type: "full", paymentStatus: 0 },
    });
    const rowData = {
      amount: String(grandTotal),
      summary: JSON.stringify(summary),
      paymentOrderId: paymentGatewayId,
      paymentGatewayType: String(resolvedGateway).toLowerCase(),
      paymentMode: String(resolvedGateway).toLowerCase(),
      created: nowStr,
    };
    const fullRow = existing
      ? await prisma.amigoPawnBrokingLoansPayments.update({ where: { id: existing.id }, data: rowData })
      : await prisma.amigoPawnBrokingLoansPayments.create({
          data: {
            loanId,
            type: "full",
            transactionType: "credit",
            paymentStatus: 0,
            transactionId: "",
            ...rowData,
          },
        });

    // ── Create the gateway order ──
    let result;
    try {
      result = await initiatePayment({
        gateway: resolvedGateway,
        orderId: paymentGatewayId,
        amount: grandTotal,
        userId,
        callbackPath: "/app-ccavenue-pawn-due-response",
        extraParams: {
          billing_name: user.fullName || "",
          billing_email: user.email || "",
          billing_tel: user.phoneNumber || "",
        },
      });
    } catch (gwErr) {
      await prisma.amigoPawnBrokingLoansPayments.update({
        where: { id: fullRow.id },
        data: { paymentOrderId: null },
      });
      throw gwErr;
    }

    if (result._formHtml && result._orderId) {
      _ccavenueFormCache.set(result._orderId, result._formHtml);
      setTimeout(() => _ccavenueFormCache.delete(result._orderId), 10 * 60 * 1000);
    }

    return res.status(200).json({
      status: true,
      success: true,
      text: "success",
      message: "Order created successfully",
      data: {
        subscription_id: "",
        order_id: fullRow.id,
        order_no: paymentGatewayId,
        payment_order_id: paymentGatewayId,
        loan_id: loanId,
        total_amount: f2(grandTotal),
        quick_payment_method: result.payment_method,
        subscription_payment_method: 0,
        navigate: "payment",
        payload_data: result.payload_data || {},
        sdkpayload: result.sdkpayload || {},
        phonepe_payload_data: result.phonepe_payload_data || {},
      },
    });
  } catch (err) {
    console.error("app-pawn-broking-force-close error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      text: "Error",
      message: "Failed to create payment",
    });
  }
});

// Node port of PHP updateForceClosePaymentStatus()
// Paste into the same router file as /app-pawn-broking-force-close.
// Reuses: requireAppUserAuth, markPawnDuesPaid, releasePawnDues,
//         getPhonePeClient, fetchCcavenueStatus

// /app-pawn-broking-closed-payment-status
// Same response shape as buildPaymentSuccessData (status_title, payment_status_summary, ...)
// Reuses: requireAppUserAuth, markPawnDuesPaid, releasePawnDues, getPhonePeClient,
//         fetchCcavenueStatus, extractUtr, extractPaymentInfo, upiAppFromVpa, paymentMethodLabel

router.post("/app-pawn-broking-closed-payment-status", requireAppUserAuth, async (req, res) => {
  try {
    const userId = Number(req.body?.user_id || req.body?.userId);
    const orderNo = String(req.body?.order_id || req.body?.payment_order_id || "").trim();

    const base = `${process.env.BASE_URL}/api/uploads`;
    const money = (n) => `₹${Number(n || 0).toFixed(2)}`;

    if (!userId || !orderNo) {
      return res.status(200).json({ text: "Error", message: "user_id, order_id are required" });
    }
    if (req.user?.id && Number(req.user.id) !== userId) {
      return res.status(200).json({ text: "Error", message: "Unauthorized" });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) {
      return res.status(401).json({ text: "Error", message: "Incorrect credentials" });
    }

    // Builds the response from current DB state. state: COMPLETED | PENDING | FAILED
    const respond = async (state) => {
      const payRows = await prisma.amigoPawnBrokingLoansPayments.findMany({
        where: { paymentOrderId: orderNo, type: "full" },
        orderBy: { id: "asc" },
      });
      const loan = payRows.length
        ? await prisma.amigoPawnBrokingLoans.findFirst({ where: { id: payRows[0].loanId, userId } })
        : null;

      const ok = state === "COMPLETED";
      const pending = state === "PENDING";
      const total = payRows.reduce((s, r) => s + Number(r.amount || 0), 0);
      const mode = String(payRows[0]?.paymentMode || payRows[0]?.paymentGatewayType || "").toLowerCase();
      const txnId = payRows[0]?.transactionId || "";

      let title, subTitle, message;
      if (ok) {
        title = "Payment Successful!";
        subTitle = "Your loan has been closed successfully";
        message = "Amount has been paid";
      } else if (pending) {
        title = "Payment Processing";
        subTitle = "We are confirming your payment. Please check again shortly";
        message = "Payment is being processed";
      } else {
        title = "Payment Failed";
        subTitle = "Your payment was not completed. Please try again";
        message = "Payment cancelled / failed";
      }

      // payment method + UTR from the saved gateway response
      const details = payRows.find((r) => r.transactionDetails)?.transactionDetails || "";
      const utr = details ? extractUtr(details) : "";
      const { vpa } = details ? extractPaymentInfo(details) : { vpa: "" };
      const upiApp = vpa ? upiAppFromVpa(vpa) : "";

      const methodLabel = vpa
        ? upiApp ? `${upiApp} UPI` : "UPI"
        : paymentMethodLabel(mode, payRows[0]?.paymentGatewayType);

      const methodImg = vpa
        ? "upi.png"
        : mode.includes("phonepe") ? "phonepe.png"
        : mode.includes("avenue") ? "ccavenue.png"
        : mode.includes("card") ? "card.png"
        : mode.includes("net") ? "netbanking.png"
        : mode.includes("wallet") ? "wallet.png"
        : null;

      // amount rows from the summary saved on the "full" row (drop the "total" line)
      let saved = [];
      try { saved = JSON.parse(payRows[0]?.summary || "[]"); } catch { saved = []; }
      const amountRows = saved
        .filter((s) => s.key !== "total")
        .map((s) => ({ key: s.name, value: money(s.value), is_total: false }));

      const payment_status_summary = [
        ...(ok ? [{ key: "Transaction ID", value: String(utr || txnId || "-"), is_total: false }] : []),
        { key: "Payment Method", value: methodLabel, is_total: false },
        { key: "Loan No", value: String(loan?.pawnOrderNo || "-"), is_total: false },
        ...amountRows,
        { key: "Total Amount", value: money(total), is_total: true },
      ];

      return res.status(200).json({
        text: "Success",
        message,
        payment_status: ok ? 1 : 2,       // same as the PHP (pending also = 2)
        data: {
          state,
          payment_status: ok,
          payment_order_id: orderNo,
          order_id: String(loan?.pawnOrderNo || orderNo),
          order_type: "pawn_close",
          loan_id: loan ? String(loan.id) : "",
          amount: total.toFixed(2),
          total_amount: total.toFixed(2),
          download_url: "",
          status_title: title,
          status_sub_title: subTitle,
          status_img_url: `${base}/${ok ? "payment_success.png" : "payment_fail.png"}`,
          payment_method_image_url: methodImg ? `${base}/${methodImg}` : "",
          payment_status_summary,
        },
      });
    };

    const rows = await prisma.amigoPawnBrokingLoansPayments.findMany({
      where: { paymentOrderId: orderNo, type: "full" },
    });
    if (!rows.length) return respond("FAILED");

    // ownership
    const owned = await prisma.amigoPawnBrokingLoans.findFirst({
      where: { id: rows[0].loanId, userId },
      select: { id: true },
    });
    if (!owned) return respond("FAILED");

    if (rows.every((r) => Number(r.paymentStatus) === 1)) return respond("COMPLETED");

    // Still pending: ask the gateway, never trust the app
    const expected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const gateway = String(rows[0].paymentMode || rows[0].paymentGatewayType || "").toLowerCase();

    if (gateway.includes("phonepe")) {
      try {
        const { client } = await getPhonePeClient();
        const pp = await client.getOrderStatus(orderNo);
        const state = String(pp.state || "").toUpperCase();

        if (state === "COMPLETED") {
          const paidAmt = Number(pp.amount) / 100;
          if (Number.isFinite(paidAmt) && Math.abs(paidAmt - expected) > 0.01) {
            console.error("[pawn-close] phonepe amount mismatch", orderNo, paidAmt, expected);
            return respond("FAILED");
          }
          await markPawnDuesPaid(orderNo, { trackingId: pp.orderId || orderNo, mode: "PhonePe", raw: pp });
          return respond("COMPLETED");
        }
        if (state === "FAILED") {
          await releasePawnDues(orderNo);
          return respond("FAILED");
        }
        return respond("PENDING");
      } catch (e) {
        console.error("[pawn-close-status] phonepe:", e.message);
        return respond("PENDING");
      }
    }

    if (gateway.includes("ccavenue") || gateway.includes("avenue")) {
      try {
        const r = await fetchCcavenueStatus(orderNo);
        const st = String(r.order_status || "").toLowerCase();

        if (["successful", "shipped", "success"].includes(st)) {
          if (Math.abs(Number(r.order_amt) - expected) > 0.01) {
            console.error("[pawn-close] cc amount mismatch", orderNo, r.order_amt, expected);
            return respond("FAILED");
          }
          await markPawnDuesPaid(orderNo, { trackingId: r.reference_no || orderNo, mode: "CCAvenue", raw: r });
          return respond("COMPLETED");
        }
        if (["unsuccessful", "failure", "aborted", "invalid", "timeout"].includes(st)) {
          await releasePawnDues(orderNo);
          return respond("FAILED");
        }
        return respond("PENDING");
      } catch (e) {
        console.error("[pawn-close-status] ccavenue:", e.message);
        return respond("PENDING");
      }
    }

    return respond("PENDING");
  } catch (err) {
    console.error("app-pawn-broking-closed-payment-status error:", err);
    return res.status(500).json({ text: "Error", message: "Something went wrong" });
  }
});

// CANCEL + RESTART. Delete the old /app-chit-cancel-autopay in mobordersgateway.js
// before pasting, so the route is not defined twice.

router.post("/app-chit-cancel-autopay", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, chit_order_id } = req.body;
    if (!user_id || !chit_order_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id and chit_order_id are required.",
      });
    }

    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: Number(chit_order_id), userId: Number(user_id) },
    });
    if (!order)
      return res
        .status(404)
        .json({ text: "Error", message: "Chit order not found." });

    const pm = chitParseJson(order.paymentMode);
    if (!pm.autopay || !pm.merchantSubscriptionId) {
      return res
        .status(200)
        .json({ text: "Error", message: "No Autopay mandate on this chit." });
    }
    if (["cancelled", "revoked", "expired", "completed"].includes(pm.subscriptionStatus)) {
      return res
        .status(200)
        .json({ text: "Error", message: "Autopay is not active on this chit." });
    }

    const r = await phonepeSubApi(
      "POST",
      `/checkout/v2/subscriptions/${pm.merchantSubscriptionId}/cancel`,
    );
    if (!r.ok) {
      console.error("[cancel-chit-autopay]", JSON.stringify(r.data));
      return res.status(200).json({
        text: "Error",
        message: "Something went wrong. Try again later.",
      });
    }

    await applyChitSubscriptionState(order, "cancelled");

    return res.status(200).json({
      text: "Success",
      message:
        "Autopay cancelled. You can now pay the remaining instalments manually.",
    });
  } catch (err) {
    console.error("[cancel-chit-autopay]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

const findChitRestart = (merchantOrderId) =>
  merchantOrderId
    ? prisma.amigoChitOrder.findFirst({
        where: { paymentMode: { path: ["restart", "merchantOrderId"], equals: String(merchantOrderId) } },
      })
    : Promise.resolve(null);

// Call only after PhonePe confirms the setup order is COMPLETED
async function activateChitAutopayRestart(orderId, merchantOrderId, pd = {}, rawBody = null) {
  const order = await prisma.amigoChitOrder.findUnique({ where: { id: Number(orderId) } });
  const pm = chitParseJson(order?.paymentMode);
  if (pm.restart?.merchantOrderId !== merchantOrderId) return false;

  const plan = await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } });
  const { rate, metalType, purity } = await getChitRateForPlan(plan);
  const amount = Number(pm.restart.amount);
  if (!(amount > 0) || !(rate > 0)) throw new Error("Invalid amount or gold rate");

  const grams = parseFloat((amount / rate).toFixed(4));
  const now = new Date();
  const total = Number(pm.totalInstalments || pm.durationPeriod || 0);
  const transactionId = pd.transactionId || "";
  const bankRefNo = pd.rail?.utr || pd.bankReferenceNumber || "";

  const paymentId = await prisma.$transaction(async (tx) => {
    const paid = (await tx.amigoChitTransaction.count({ where: { chitOrderId: order.id } })) + 1;
    const finished = total > 0 && paid >= total;
    const { restart, ...rest } = pm;

    // The where clause stops the webhook and status API both crediting it
    const claimed = await tx.amigoChitOrder.updateMany({
      where: { id: order.id, paymentMode: { path: ["restart", "merchantOrderId"], equals: merchantOrderId } },
      data: {
        paymentMethod: finished ? "ZERO" : "ONE",
        paymentMode: {
          ...rest,
          merchantOrderId,
          merchantSubscriptionId: restart.merchantSubscriptionId,
          subscriptionStatus: finished ? "completed" : "active",
          paidInstalments: paid,
          failedAttempts: 0,
          autopayHalted: false,
          lastPaidDate: chitDateStr(now),
          nextDueDate: finished ? null : chitDateStr(chitAddFreq(now, pm.durationType, 1)),
        },
      },
    });
    if (!claimed.count) return null;

    // Oldest due date that has no paid record
    const done = await tx.amigoChitOrdersDueItems.findMany({
      where: { orderId: order.id, paymentStatus: "paid" },
    });
    const doneKeys = new Set(done.map((d) => chitDateStr(d.paidDueDate)));
    let i = 1;
    while (doneKeys.has(chitDateStr(chitAddFreq(order.date, pm.durationType, i)))) i++;
    const dueDate = chitAddFreq(order.date, pm.durationType, i);

    const payment = await tx.amigoChitOrdersPayments.create({
      data: {
        orderId: order.id,
        customerId: String(order.userId),
        instno: paid,
        amount: String(amount),
        goldRate: String(rate),
        goldWeight: String(grams),
        paymentMode: "online",
        paymentGatewayType: "phonepe",
        paymentStatus: 1,
        transactionStatus: "SUCCESS",
        transactionId: transactionId || null,
        phonepeRedemptionStatus: 1,
        source: "app",
        created: chitNowStr(now),
        otherData: JSON.stringify({
          metalType, purity, paymentOption: "autopay",
          phonepeMerchantOrderId: merchantOrderId,
          transactionId, bankRefNo, gatewayResponse: rawBody,
        }),
      },
    });
    await tx.amigoChitOrdersDueItems.create({
      data: {
        orderId: order.id, paymentId: payment.id, customerId: order.userId,
        paidDueDate: chitDateStr(dueDate),
        amount: String(amount), paidAmount: String(amount), balanceAmount: "0",
        payingAmount: String(amount), paymentStatus: "paid", status: 1,
        created: chitNowStr(now),
      },
    });
    await tx.amigoChitTransaction.create({
      data: {
        chitOrderId: order.id, paidDate: now, dueDate, time: now,
        amount, weight: grams, todayRate: rate, paymentMethod: "ONE",
        paymentMode: { type: "PhonePe autopay", transactionId, bankRefNo },
        collectedBy: String(order.userId),
        salesPerson: order.salesPerson || "app",
      },
    });
    return payment.id;
  });

  if (!paymentId) return false;
  await sendChitPaymentNotification({
    chitOrderId: order.id, paymentId, amount, rate,
    txnId: transactionId, source: "chit_autopay",
  });
  return true;
}

router.post("/app-chit-restart-autopay", requireAppUserAuth, async (req, res) => {
  const fail = (message, code = 200) => res.status(code).json({ text: "Error", message });
  try {
    const { user_id, chit_order_id } = req.body;
    if (!user_id || !chit_order_id) return fail("user_id and chit_order_id are required.", 400);

    const userId = Number(user_id);
    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: Number(chit_order_id), userId },
      include: { transactions: { select: { id: true } } },
    });
    if (!order) return fail("Chit order not found.", 404);

    const pm = chitParseJson(order.paymentMode);
    if (order.status !== "active" || !pm.autopay ||
        !["cancelled", "revoked", "expired"].includes(pm.subscriptionStatus)) {
      return fail("Autopay cannot be restarted on this chit.");
    }

    // Never overwrite an earlier attempt that may have taken money
    if (pm.restart) {
      const prev = await verifySetupOrderCompleted(pm.restart.merchantOrderId);
      if (prev.ok) {
        await activateChitAutopayRestart(order.id, pm.restart.merchantOrderId, prev.data?.paymentDetails?.[0]);
        return fail("Autopay is already restarted. Please refresh.");
      }
      if (prev.state !== "FAILED") return fail("Your last attempt is still processing. Try again later.");
    }

    const total = Number(pm.totalInstalments || pm.durationPeriod || 0);
    const paid = order.transactions.length;
    if (total > 0 && paid >= total) return fail("All instalments are already paid.");

    const window = await checkPaymentWindow(prisma);
    if (!window.allowed) return fail(window.message);

    const amount = Number(pm.instalmentAmount || order.instalmentAmount || 0);
    const expiry = chitAddFreq(new Date(), pm.durationType, Math.max(1, total - paid) + 1);
    expiry.setDate(expiry.getDate() + 30);

    const sub = await generatePhonePeSubscriptionPayload({
      amount,
      orderId: `${order.id}_${Date.now()}`,
      userId,
      expiryDate: expiry.toISOString(),
      type: String(order.metalType).toLowerCase() === "silver" ? "chit_silver" : "chit_gold",
    });

    await patchChitPaymentMode(order.id, {
      restart: {
        amount,
        merchantOrderId: sub.merchant_order_id,
        merchantSubscriptionId: sub.merchant_subscription_id,
      },
    });

    return res.status(200).json({
      text: "Success",
      message: "Complete the autopay approval.",
      data: {
        chit_order_id: order.id,
        phonepe_payload_data: {
          orderId: sub.order_id,
          merchantId: sub.merchantId,
          token: sub.token,
          paymentEnvironment: sub.paymentEnvironment,
          expireAt: sub.expireAt,
          merchantSubscriptionId: sub.merchant_subscription_id,
          merchantOrderId: sub.merchant_order_id,
          is_autopay: true,
        },
      },
    });
  } catch (err) {
    console.error("[restart-chit-autopay]", err);
    return fail(err.message, 500);
  }
});


// Scheduled from cron/registerCrons.js ("chit-autopay", hourly)

// Scheduled from cron/registerCrons.js ("chit-autopay-reconcile", every 6 hours)
router.get("/admin/digigold/order/:id/invoice", adminInvoiceDownloadHandler);
router.get("/digigold/order/:id/invoice", invoiceDownloadHandler);
module.exports = router;


module.exports.initiatePayment = initiatePayment;
module.exports.generateOrderNo = generateOrderNo;
module.exports.generatePhonePeToken = generatePhonePeToken;

// Job handlers, registered in cron/registerCrons.js
module.exports.reconcilePendingGatewayOrders = reconcilePendingGatewayOrders;
module.exports.runSipAutopayJob = runSipAutopayJob;
module.exports.runSipReconcileJob = runSipReconcileJob;
module.exports.runSipUpcomingReminderJob = runSipUpcomingReminderJob;
module.exports.runChitAutopayJob = runChitAutopayJob;
module.exports.runChitAutopayReconcileJob = runChitAutopayReconcileJob;
module.exports.runChitUpcomingReminderJob = runChitUpcomingReminderJob;
