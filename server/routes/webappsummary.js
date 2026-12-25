const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");
const { requireWebUserAuth } = require("../middleware/webAuth");
const pincode = require('pincode');
const path = require('path');
const fs = require('fs');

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

  // ASSUMPTION: replace with your real user/KYC model and field names
  const kyc = await prisma.userKyc.findFirst({
    where: { userId: Number(userId) },
    select: { aadhaarVerified: true, panVerified: true, bankVerified: true },
  });

  const missing = [];
  if (settings.aadhaarMandatory && !kyc?.aadhaarVerified)
    missing.push("Aadhaar");
  if (settings.panMandatory && !kyc?.panVerified) missing.push("PAN");
  if (settings.bankMandatory && !kyc?.bankVerified) missing.push("Bank");

  if (missing.length) {
    return {
      allowed: false,
      missing,
      message: `Please complete ${missing.join(", ")} verification to invest above ₹${Number(settings.minimumAmount)}`,
    };
  }
  return { allowed: true };
}

function buildPlanMetals(plan, purities, rates) {
  const metalType = String(plan.metalType || "").toLowerCase();
  const planPurities = Array.isArray(plan.purities) ? plan.purities : [];

  const boardRate =
    metalType === "gold"
      ? Number(rates.boardRateGold || 0)
      : Number(rates.boardRateSilver || 0);
  const BASE_PURITY = metalType === "gold" ? 99.99 : 99.9;

  // Only use purities defined on the plan itself — never fall back to purityType table
  if (planPurities.length === 0) return [];

  // Normalize each entry: supports both string "24K" and object { karat, purityValue }
  return planPurities
    .map((p) => {
      let karat, purityValue;

      if (typeof p === "string") {
        // Plain string label — look up purityValue from the purityType table
        karat = p.trim();
        const match = purities.find(
          (pt) =>
            String(pt.metalType || "").toLowerCase() === metalType &&
            (pt.karatLabel || pt.purityName || "").trim() === karat,
        );
        purityValue = match ? Number(match.purityValue) : null;
      } else if (typeof p === "object" && p !== null) {
        karat = String(p.karat || p.karatLabel || "").trim();
        purityValue = p.purityValue != null ? Number(p.purityValue) : null;
      } else {
        return null;
      }

      if (!karat) return null;

      let price = String(boardRate);
      if (
        purityValue &&
        !isNaN(purityValue) &&
        purityValue > 0 &&
        purityValue !== BASE_PURITY
      ) {
        price = (boardRate * (purityValue / BASE_PURITY)).toFixed(2);
      }

      return { karat, content: "", price };
    })
    .filter(Boolean);
}

function normalizeLang(input) {
  let code = String(input || "en")
    .toLowerCase()
    .split(",")[0]
    .split(";")[0]
    .split("-")[0]
    .trim();

  code = LANG_ALIASES[code] || code;
  return SUPPORTED_LANGS.includes(code) ? code : "en";
}

// ── Language JSON loader ──────────────────────────────────────
const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const LANG_ALIASES = { ka: "kn", ma: "ml" };

const langTranslations = {};

function t(key, lang = "en") {
  const code = normalizeLang(lang);
  const dict = langTranslations[code] || langTranslations["en"] || {};
  return dict[key] ?? langTranslations["en"]?.[key] ?? key;
}

function tf(key, lang = "en", vars = {}) {
  let text = t(key, lang);
  for (const [k, v] of Object.entries(vars)) {
    text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}

for (const lang of SUPPORTED_LANGS) {
  const oldCode = Object.keys(LANG_ALIASES).find((k) => LANG_ALIASES[k] === lang);
  const candidates = [lang, oldCode].filter(Boolean);

  langTranslations[lang] = {};
  for (const name of candidates) {
    const filePath = path.join(__dirname, "../lang/translation", `${name}.json`);
    try {
      langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      break;
    } catch (e) { }
  }
  if (!Object.keys(langTranslations[lang]).length) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json`);
  }
}

// async function initiatePayment({
//   gateway,
//   order,
//   userId,
//   callbackPath,
//   orderId,
//   amount,
//   extraParams = {},
// }) {
//   console.log("[initiatePayment] gateway received:", gateway); // ← add this
//   const gatewayLower = (gateway || "").toLowerCase();
//   const paymentMethod = getPaymentMethod(gateway);

//   console.log("[initiatePayment] paymentMethod resolved:", paymentMethod); // ← add this

//   // ── PhonePe ───────────────────────────────────────────
//   if (paymentMethod === 3) {
//     const { client, merchantId, isProduction } = await getPhonePeClient();
//     const amountInPaise = Math.round(Number(amount) * 100);
//     const redirectUrl = `${BASE}/api/app-phonepe-redirect`;

//     const request = CreateSdkOrderRequest.StandardCheckoutBuilder()
//       .merchantOrderId(orderId)
//       .amount(amountInPaise)
//       .redirectUrl(redirectUrl)
//       .disablePaymentRetry(false)
//       .build();

//     const response = await client.createSdkOrder(request);

//     if (!response.token) {
//       throw new Error(
//         "PhonePe createSdkOrder returned no token: " + JSON.stringify(response),
//       );
//     }

//     return {
//       gateway: "PhonePe",
//       payment_method: 3,
//       phonepe_payload_data: {
//         orderId: response.orderId,
//         merchantId,
//         token: response.token,
//         paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
//         expireAt: response.expireAt,
//         payment_url: `${BASE}/api/app-phonepe-redirect?order_id=${orderId}`,
//       },
//       payload_data: {},
//       sdkpayload: {},
//     };
//   } else if (paymentMethod === 2) {
//     const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

//     // ── One payload, exactly as in the doc ──
//     const amountStr = Number(amount).toFixed(2); // "4.00"
//     const ccPlain = JSON.stringify({
//       amount: "__AMOUNT__",
//       callbackUrl: callbackPath
//         ? `${CC_BASE}/api${callbackPath}`
//         : `${CC_BASE}/api/ccavenue-buy-response`,
//       orderId: String(orderId),
//       regId: Number(merchantId),
//       currency: "INR",
//       tId: "",
//       subAccountId: "",
//       merchantParam1: String(userId),
//       merchantParam2: String(orderId),
//       merchantParam3: "",
//       merchantParam4: "",
//       merchantParam5: "",
//       billingName: extraParams.billing_name || "",
//       billingAddress: extraParams.billing_address || "",
//       billingCity: extraParams.billing_city || "",
//       billingState: extraParams.billing_state || "",
//       billingZip: extraParams.billing_zip || "",
//       billingCountry: extraParams.billing_country || "India",
//       billingTel: String(extraParams.billing_tel || ""),
//       billingEmail: extraParams.billing_email || "",
//     }).replace('"__AMOUNT__"', amountStr); // numeric 4.00, like the doc sample

//     const encRequest = ccEncrypt(ccPlain, workingKey);
//     const sdkEncRequest = encRequest; // same encrypted payload for both flows

//     const paymentUrl =
//       "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction";

//     const formHtml = `
//   <html>
//     <head>
//       <title>Processing Payment...</title>
//       <style>
//         body { font-family: Arial, sans-serif; display: flex; justify-content: center;
//                align-items: center; height: 100vh; margin: 0; background: #f5f5f5; }
//         .loader { text-align: center; }
//         .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3;
//                    border-top: 4px solid #3498db; border-radius: 50%;
//                    animation: spin 1s linear infinite; margin: 0 auto 16px; }
//         @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
//         p { color: #666; font-size: 14px; }
//       </style>
//     </head>
//     <body>
//       <div class="loader">
//         <div class="spinner"></div>
//         <p>Redirecting to payment gateway...</p>
//       </div>
//       <form id="nonseamless" method="post" name="redirect" action="${paymentUrl}">
//         <input type="hidden" name="encRequest" value="${encRequest}">
//         <input type="hidden" name="access_code" value="${accessCode}">
//       </form>
//       <script>document.getElementById("nonseamless").submit();</script>
//     </body>
//   </html>`;

//     const paymentEnvironment =
//       process.env.NODE_ENV === "production" ? "production" : "sandbox";

//     return {
//       gateway: "CCAvenue",
//       payment_method: 2,
//       payload_data: {
//         status: true,
//         status_message: "Payment request created",
//         order_id: orderId,
//         payment_url: `${CC_BASE}/api/ccavenue-initiate?order_id=${orderId}`,
//         paymentEnvironment,
//       },
//       phonepe_payload_data: {},
//       sdkpayload: {
//         accessCode,
//         encRequest: sdkEncRequest,
//         paymentEnvironment,
//         encryptionMode: "aes128",
//       },
//       _formHtml: formHtml,
//       _orderId: orderId,
//     };
//   }
//   return {
//     payment_method: paymentMethod,
//     payload_data: {},
//     phonepe_payload_data: {},
//     sdkpayload: {},
//   };
// }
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

const normalizeShippingPayload = (input, user) => {
  if (!input) return null;

  if (typeof input === "string") {
    const text = input.trim();
    if (!text) return null;
    const pin = text.match(/\b\d{6}\b/);
    return {
      id: null,
      name: user?.fullName ?? "",
      phone: user?.phoneNumber ?? "",
      address: text,
      city: "",
      state: "",
      pincode: pin ? pin[0] : "",
      country: "India",
    };
  }

  if (typeof input === "object" && !Array.isArray(input)) {
    const address =
      input.address ||
      [input.address1, input.address2].filter(Boolean).join(", ") ||
      "";
    if (!String(address).trim()) return null;
    return {
      id: input.id ?? null,
      name: input.name ?? input.full_name ?? input.fullName ?? user?.fullName ?? "",
      phone: input.phone ?? user?.phoneNumber ?? "",
      address: String(address).trim(),
      city: input.city ?? "",
      state: input.state ?? "",
      pincode: String(input.pincode ?? input.postal_code ?? input.postalCode ?? ""),
      country: input.country ?? "India",
    };
  }

  return null;
};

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

async function sendBuyOrderSuccessNotification({ order, userId, customer, invoicePdf = null, }) {
  const metal = String(
    order.metalType || order.metal_type || order.buyMetalType || "gold",
  ).toLowerCase();

  const isGold = metal === "gold";
  const purpose = isGold ? "app_buy_gold" : "app_buy_silver";

  if (!customer) {
    console.warn("[buy-order-notification] Customer not found:", userId);
    return;
  }

  const grams = Number(
    order.goldGrams ?? order.grams ?? order.quantity ?? 0,
  );

  const amount = Number(
    order.totalAmount ?? order.amount ?? order.total ?? 0,
  );

  const rate = Number(
    isGold
      ? order.goldRate ?? order.rate ?? 0
      : order.silverRate ?? order.rate ?? 0,
  );

  // Calculate current metal balance from successful wallet transactions.
  // Confirm that your wallet ledger is the authoritative source of balances.
  const [credits, debits] = await Promise.all([
    prisma.digiWalletTransaction.aggregate({
      where: {
        userId: Number(userId),
        metalType: isGold ? "gold" : "silver",
        creditType: "credit",
        status: "success",
      },
      _sum: { goldGrams: true },
    }),
    prisma.digiWalletTransaction.aggregate({
      where: {
        userId: Number(userId),
        metalType: isGold ? "gold" : "silver",
        creditType: "debit",
        status: "success",
      },
      _sum: { goldGrams: true },
    }),
  ]);

  const totalGrams = Math.max(
    0,
    Number(credits._sum.goldGrams || 0) -
    Number(debits._sum.goldGrams || 0),
  );

  const dateTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date());

  const values = {
    CUSTOMER_NAME: customer.fullName || "Customer",
    ORDER_ID: String(order.orderNumber || order.orderNo || order.id),
    GRAMS: grams.toFixed(4),
    AMOUNT: amount.toFixed(2),
    GOLD_RATE: rate.toFixed(2),
    SILVER_RATE: rate.toFixed(2),
    DATE_TIME: dateTime,
    TOTAL_GRAMS: totalGrams.toFixed(4),
  };

  // WhatsApp notification
  try {
    await sendNotification({
      message_type: "template",
      purpose,
      userId: customer.id,
      mobileNumber: customer.phoneNumber,
      email: customer.email,
      values,
      applicationType: "customer_application",
      source: "app_buy_order_success",
      attachments: invoicePdf
        ? [
          {
            filename: `Invoice-${finalOrderNo}.pdf`,
            content: invoicePdf,
            contentType: "application/pdf",
          },
        ]
        : [],
      invoicePdf: invoicePdf || null,
    });
  } catch (err) {
    console.error("[buy-order-notification] WhatsApp failed:", err.message);
  }

  // Push notification
  try {
    await sendNotification({
      message_type: "push",
      purpose,
      userId: customer.id,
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
  } catch (err) {
    console.error("[buy-order-notification] Push failed:", err.message);
  }
}


router.post("/web-referral/validate", async (req, res) => {
  try {
    console.log("========== REFERRAL VALIDATION ==========");

    // Read referral code from POST body
    const referralKey = String(
      req.body?.referralKey ??
      req.body?.referral_code ??
      req.body?.ref ??
      ""
    ).trim();

    if (!referralKey) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: "Referral code is required",
      });
    }

    console.log("Referral key received:", referralKey);

    // Find referral code in amigo_users
    const referrer = await prisma.amigoUsers.findUnique({
      where: {
        referralKey: referralKey,
      },
      select: {
        id: true,
        referralKey: true,
        status: true,
      },
    });

    // Referral code not found
    if (!referrer) {
      return res.status(200).json({
        success: true,
        valid: false,
        message: "Invalid referral code",
      });
    }

    // Reject inactive accounts
    if (referrer.status !== "1") {
      return res.status(200).json({
        success: true,
        valid: false,
        message: "This referral code is inactive",
      });
    }

    console.log("Referral code validated successfully");
    console.log("========================================");

    return res.status(200).json({
      success: true,
      valid: true,
      message: "Referral code verified successfully",
      data: {
        referralKey: referrer.referralKey,
      },
    });
  } catch (error) {
    console.error("Referral validation error:", error);

    return res.status(500).json({
      success: false,
      valid: false,
      message: "Unable to validate referral code",
    });
  }
});

router.post(
  "/web-quick-savings-summary-calculation",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        karat: purity,
        input_type,
        amount,
        weight,
        plan_id,
        lang = "en",
      } = req.body;
      const language = normalizeLang(lang);

      // ----------------------------------------
      // 1. Validate
      // ----------------------------------------
      if (!user_id)
        return res
          .status(400)
          .json({ text: "Error", message: "User ID is required" });
      if (!metal_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Metal type is required" });
      if (!input_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Input type is required" });
      if ((input_type === "cash" || input_type === "rupees") && (!amount || Number(amount) <= 0))
        return res.status(400).json({ text: "Error", message: "Amount is required" });
      if ((input_type === "weight" || input_type === "grams") && (!weight || Number(weight) <= 0))
        return res.status(400).json({ text: "Error", message: "Weight is required" });
      if (!plan_id)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan ID is required" });

      const cleanUserId = Number(user_id);

      // ----------------------------------------
      // 2. Plan
      // ----------------------------------------
      const plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: {
          id: true,
          planName: true,
          metalType: true,
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          subscriptionPeriodValue: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!plan)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan not found" });

      // ----------------------------------------
      // 3. Live rates
      // ----------------------------------------
      let baseGoldRate = 0;
      let baseSilverRate = 0;
      try {
        const mcxRates = await getMcxRates();
        baseGoldRate = mcxRates.gold["24K"];
        baseSilverRate = mcxRates.silver;
      } catch (e) {
        console.warn("Rate fetch failed:", e.message);
      }
      const baseRate =
        metal_type.toLowerCase() === "silver" ? baseSilverRate : baseGoldRate;

      // ----------------------------------------
      // 4. Purity map
      // ----------------------------------------
      const purityMap = {
        "24K": 1,
        "22K": 22 / 24,
        "18K": 18 / 24,
        "14K": 14 / 24,
        "9K": 9 / 24,
        PureSilver: 1,
        Sterling: 0.925,
      };

      // ----------------------------------------
      // 5. ✅ Check existing order FIRST (moved up)
      // ----------------------------------------
      const existingOrder = await prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: metal_type.toUpperCase(),
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "desc" },
        select: { caratType: true },
      });

      const existingPurity = existingOrder?.caratType || null;
      const selectedPurity = purity || "24K";

      // ✅ Lock to existing purity if user already has a saved order
      const showOrderAlert =
        existingPurity && existingPurity !== selectedPurity;

      // ✅ Option B — always calculate at SELECTED carat for display
      // but save order will use existingPurity (locked)
      // ✅ Option B — always calculate at SELECTED carat for display
      // but save order will use existingPurity (locked)
      const activePurity = existingPurity || selectedPurity; // ← used for saving
      const displayPurity = selectedPurity; // ← used for calculation display

      const purityMultiplier = purityMap[displayPurity] || 1;
      const effectiveRate = baseRate * purityMultiplier;

      // ----------------------------------------
      // 6. GST & charges
      // ----------------------------------------
      const charges = await prisma.amigoMetalOtherCharges.findFirst();
      const gstPercent = charges ? Number(charges.metalTax) : 3;

      // ----------------------------------------
      // 7. Calculate base amount and weight
      // ----------------------------------------
      let baseAmount = 0;
      let finalWeight = 0;

      if (input_type === "cash" || input_type === "rupees") {
        const enteredAmount = Number(amount);
        baseAmount = enteredAmount / (1 + gstPercent / 100);
        finalWeight = baseAmount / effectiveRate;
      } else if (input_type === "weight" || input_type === "grams") {
        finalWeight = Number(weight);
        baseAmount = finalWeight * effectiveRate;
      }

      if (input_type === "cash" && plan.amountFrom && plan.amountTo) {
        if (
          Number(amount) < Number(plan.amountFrom) ||
          Number(amount) > Number(plan.amountTo)
        ) {
          return res.status(400).json({
            text: "Error",
            message: `Amount must be between ₹${plan.amountFrom} and ₹${plan.amountTo}`,
          });
        }
      }

      // ----------------------------------------
      // 8. Extra charges
      // ----------------------------------------
      const saveCharges = charges?.saveCharges || [];
      let extraChargesTotal = 0;
      const extraChargesBreakdown = [];

      if (Array.isArray(saveCharges)) {
        for (const charge of saveCharges) {
          const chargeAmount =
            charge.type === "percent"
              ? (baseAmount * Number(charge.value)) / 100
              : Number(charge.value);

          extraChargesTotal += chargeAmount;
          extraChargesBreakdown.push({
            label: charge.label || "Extra Charge",
            type: charge.type,
            value: charge.value,
            amount: chargeAmount.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 9. Active bonus offers
      // ----------------------------------------
      const activeOffers =
        await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: {
            status: { in: ["active", "Active"] },
            OR: [
              { metalType: metal_type.toLowerCase() },
              { metalType: metal_type },
              { metalType: "both" },
              { metalType: null },
            ],
          },
        });

      let appliedOffers = [];
      let totalBonusDiscount = 0;
      let taxFreeApplied = false;
      let taxFreeLabel = null;
      let gstDiscount = 0;

      for (const offer of activeOffers) {
        if (offer.fromDate && offer.toDate) {
          const from = new Date(offer.fromDate);
          const to = new Date(offer.toDate);
          to.setHours(23, 59, 59, 999);
          const now = new Date();
          if (now < from || now > to) continue;
        }

        const minOrder = Number(offer.minimumOrderAmount || 0);
        if (baseAmount < minOrder) continue;

        if (offer.taxFree == 1 || offer.taxFree === true) {
          taxFreeApplied = true;
          taxFreeLabel = offer.label || "Tax Free Offer";
          gstDiscount = (baseAmount * gstPercent) / 100;

          appliedOffers.push({
            id: offer.id,
            label: offer.label,
            type: "tax_free",
            description: `${offer.label} — GST ${gstPercent}% waived`,
            discount: gstDiscount.toFixed(2),
          });
          continue;
        }

        const bonusAmt = Number(offer.bonusAmount || 0);
        if (bonusAmt > 0) {
          totalBonusDiscount += bonusAmt;
          appliedOffers.push({
            id: offer.id,
            label: offer.label || "Bonus Offer",
            type: "bonus",
            description: `${offer.label || "Bonus Offer"} — ₹${bonusAmt} bonus`,
            discount: bonusAmt.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 10. Referral bonus
      // ----------------------------------------
      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
        select: { referBy: true },
      });

      let referralBonus = 0;
      let referralApplied = false;

      if (user?.referBy) {
        const referralSettings = await prisma.amigoReferralSettings.findFirst();

        if (
          referralSettings &&
          referralSettings.saveBonusEnabled === "1" &&
          baseAmount >= Number(referralSettings.minSaveAmount || 0)
        ) {
          referralBonus =
            referralSettings.saveBonusType === "percent"
              ? (baseAmount * Number(referralSettings.saveBonusValue || 0)) /
              100
              : Number(referralSettings.saveBonusValue || 0);

          referralApplied = true;
        }
      }

      // ----------------------------------------
      // 11. Final calculation
      // ----------------------------------------
      const gstAmount = taxFreeApplied ? 0 : (baseAmount * gstPercent) / 100;
      const totalAmount = taxFreeApplied
  ? baseAmount + extraChargesTotal
  : baseAmount + gstAmount + extraChargesTotal;

      // ----------------------------------------
      // 12. Build summary_data
      // ----------------------------------------
      const summaryData = [
        {
          key: t("purchasing_quantity", lang),
          value: `${finalWeight.toFixed(4)} ${t("gm", lang)}`,
        },
        {
          key: t(metal_type.toLowerCase() === "silver" ? "silver_rate" : "gold_rate", lang),
          value: `₹${Math.round(effectiveRate)}`,
        },
        {
          key: t("value", lang),
          value: `₹${baseAmount.toFixed(2)}`,
        },
      ];

      // ✅ Fixed: use `charge` not `offer` inside extra charges loop
      for (const charge of extraChargesBreakdown) {
        if (Number(charge.amount) > 0) {
          summaryData.push({
            key: charge.label,
            value: `₹${charge.amount}`,
          });
        }
      }

      // GST row
      if (taxFreeApplied) {
        summaryData.push({
          key: `GST (${gstPercent}%) — ${taxFreeLabel}`,
          value: `₹0.00`,
        });
      } else {
        summaryData.push({
          key: `GST (${gstPercent}%)`,
          value: `₹${gstAmount.toFixed(2)}`,
        });
      }

     for (const offer of appliedOffers) {
  if (offer.type === "bonus") {
    summaryData.push({
      key: offer.label,
      value: `+₹${offer.discount} (bonus credit)`,
    });
  }
}

      // Final amount row
      summaryData.push({
        key: t("amount_to_be_paid", lang),
        value: totalAmount.toFixed(2),
      });

      // ----------------------------------------
      // 13. Benefit data (from amigoBonusSettings)
      // ----------------------------------------
      const bonusSettings = await prisma.amigoBonusSettings.findUnique({
        where: { id: 1 },
      });

      const showBenefits = bonusSettings?.enabled === "YES";
      const bonusType = bonusSettings?.bonusType || "SIMPLE";
      const compoundEntries = Array.isArray(bonusSettings?.compound)
        ? bonusSettings.compound
        : [];

      let bonusPercent = 0;
      let benefitMonths = Number(plan.subscriptionPeriodValue) || 12;

      if (showBenefits) {
        if (bonusType === "COMPOUND" && compoundEntries.length > 0) {
          const totalDays = compoundEntries.reduce(
            (sum, e) => sum + Number(e.totalDays || 0),
            0,
          );
          benefitMonths = Math.max(1, Math.round(totalDays / 30));

          const factor = compoundEntries.reduce(
            (acc, e) => acc * (1 + Number(e.percentage || 0) / 100),
            1,
          );
          bonusPercent = (factor - 1) * 100;
        } else {
          bonusPercent = Number(bonusSettings?.bonus || 0);
          // OPTIONAL: scale the bonus with plan duration (bonus = % per year)
          // bonusPercent = bonusPercent * (benefitMonths / 12);
        }
      }
      const planMonths = benefitMonths;
      const hasBenefit = showBenefits && bonusPercent > 0;

      const planAmount = Number(totalAmount) * planMonths;
      const planWeight = finalWeight * planMonths;

      const benefitAmountNum = hasBenefit ? (planAmount * bonusPercent) / 100 : 0;
      const benefitWeightNum = hasBenefit ? (planWeight * bonusPercent) / 100 : 0;

      const benefitAmount = hasBenefit ? benefitAmountNum.toFixed(2) : "";
      const benefitWeight = hasBenefit ? benefitWeightNum.toFixed(6) : "";

      const amountYouGet = (planAmount + benefitAmountNum).toFixed(2);
      const weightYouGet = (planWeight + benefitWeightNum).toFixed(6);
      console.log({
        bonusType, bonusPercent, benefitMonths,
        compoundEntries,
        benefitWeight, benefitAmount, weightYouGet, amountYouGet,
      });
      // ----------------------------------------
      // 14. Offer content for UI
      // ----------------------------------------
      let offerContent = null;
      let popupOfferContent = null;

      if (totalBonusDiscount > 0) {
        const offerLabel =
          appliedOffers.find((o) => o.type === "bonus")?.label || "Bonus Offer";
        const offerAmount = (Number(totalAmount) + totalBonusDiscount).toFixed(
          0,
        );

        offerContent = {
  title: `${offerLabel} ₹${totalBonusDiscount}`,
  paying_amount: `₹${totalAmount.toFixed(2)}`,
  offer_amount: `₹${(Number(totalAmount) + totalBonusDiscount).toFixed(2)}`, // total value user gets
};

        popupOfferContent = {
          title: `${offerLabel} applied`,
          sub_title: offerLabel,
          paying_amount: totalAmount.toFixed(2),
          offer_amount: offerAmount,
        };
      }
      const isSilver = metal_type.toLowerCase() === "silver";
      // ----------------------------------------
      // 15. Final response
      // ----------------------------------------
      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Summary Fetched successfully",
        data: {
          plan_id: String(plan_id),
          summary_data: summaryData,

          terms_conditions: charges?.termsConditions || "",
          show_upi: ["1", 1, true, "true"].includes(charges?.showUpi),

          ...(offerContent && { offer_content: offerContent }),
          ...(popupOfferContent && { popup_offer_content: popupOfferContent }),

          save_order_exist_content: {
            title: t("save_order_exist_alert", language),
            content: showOrderAlert
              ? tf("save_order_exist_content", language, {
                metal: t(metal_type.toLowerCase() === "silver" ? "silver" : "gold", language),
                existing: existingPurity,
                selected: selectedPurity,
              })
              : "",
          },

          benefit_data: {
            show_benefits: showBenefits,
            note: tf("benefit_duration_note", language, { months: benefitMonths }),
            weight_you_get: weightYouGet,
            amount_you_get: amountYouGet,
            benefit_weight: benefitWeight,
            benefit_amount: benefitAmount,
          },

          metal_rates: {
            "24kt_gold_rate": String(Math.round(baseGoldRate)),
            "22kt_gold_rate": String(Math.round(baseGoldRate * (22 / 24))),
            "18kt_gold_rate": String(Math.round(baseGoldRate * (18 / 24))),
            "14kt_gold_rate": String(Math.round(baseGoldRate * (14 / 24))),
            "9kt_gold_rate": String(Math.round(baseGoldRate * (9 / 24))),
            pure_silver_rate: String(Math.round(baseSilverRate)),
            sterling_silver_rate: String(Math.round(baseSilverRate * 0.925)),
          },


          metal_saving_content: (() => {
            const purityLabels = {
              PureSilver: t("pure_silver", language),
              Sterling: t("sterling_silver", language),
            };
            const purityDisplay = purityLabels[activePurity] || activePurity;

            return tf("metal_saving_content", language, {
              metal: isSilver
                ? purityDisplay
                : `${purityDisplay} ${t("gold", language)}`,
            });
          })(),
        },
      });
    } catch (err) {
      console.error("Quick savings summary error:", err);
      return res.status(500).json({
        text: "Error",
        message: "Failed to fetch summary",
        error: err.message,
      });
    }
  },
);

router.post(
  "/web-quick-savings-summary",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        karat: purity,
        input_type,
        amount,
        weight,
        plan_id,
        lang = "en",
      } = req.body;
      const language = normalizeLang(lang);

      // "0.7500 Gm" / "₹1,000" / 0.75 -> 0.75 / 1000 / 0.75
      const parseNum = (v) => {
        if (v === null || v === undefined) return 0;
        if (typeof v === "number") return Number.isFinite(v) ? v : 0;
        const m = String(v).replace(/,/g, "").match(/\d+(\.\d+)?|\.\d+/);
        return m ? Number(m[0]) : 0;
      };

      const cleanAmount = parseNum(amount);
      const cleanWeight = parseNum(weight);

      // ----------------------------------------
      // 1. Validate
      // ----------------------------------------
      if (!user_id)
        return res
          .status(400)
          .json({ text: "Error", message: "User ID is required" });
      if (!metal_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Metal type is required" });
      if (!input_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Input type is required" });
      if ((input_type === "cash" || input_type === "rupees") && cleanAmount <= 0)
        return res.status(400).json({ text: "Error", message: "Amount is required" });
      if ((input_type === "weight" || input_type === "grams") && cleanWeight <= 0)
        return res.status(400).json({ text: "Error", message: "Weight is required" });
      if (!plan_id)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan ID is required" });

      const cleanUserId = Number(user_id);

      // ----------------------------------------
      // 2. Plan
      // ----------------------------------------
      const plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: {
          id: true,
          planName: true,
          metalType: true,
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          subscriptionPeriodValue: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!plan)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan not found" });

      // ----------------------------------------
      // 3. Live rates
      // ----------------------------------------
      let baseGoldRate = 0;
      let baseSilverRate = 0;
      try {
        const mcxRates = await getMcxRates();
        baseGoldRate = mcxRates.gold["24K"];
        baseSilverRate = mcxRates.silver;
      } catch (e) {
        console.warn("Rate fetch failed:", e.message);
      }
      const baseRate =
        metal_type.toLowerCase() === "silver" ? baseSilverRate : baseGoldRate;

      // ----------------------------------------
      // 4. Purity map
      // ----------------------------------------
      const purityMap = {
        "24K": 1,
        "22K": 22 / 24,
        "18K": 18 / 24,
        "14K": 14 / 24,
        "9K": 9 / 24,
        PureSilver: 1,
        Sterling: 0.925,
      };

      // ----------------------------------------
      // 5. Check existing order FIRST
      // ----------------------------------------
      const isSilver = metal_type.toLowerCase() === "silver";

      // "Pure Silver" / "pure_silver" / "PureSilver" -> "puresilver"
      const normalizePurity = (p) =>
        String(p || "")
          .toLowerCase()
          .replace(/[\s_\-]/g, "");

      // Map any variant to the canonical key used in purityMap
      const canonicalPurity = (p) => {
        const n = normalizePurity(p);
        return (
          Object.keys(purityMap).find((k) => normalizePurity(k) === n) || null
        );
      };

      const existingOrder = await prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: metal_type.toUpperCase(),
          orderType: { in: ["save", "sip"] },
          paymentStatus: { in: ["success", "paid"] }, // only paid orders
        },
        orderBy: { createdAt: "asc" }, // first paid order
        select: { caratType: true },
      });

      const defaultPurity = isSilver ? "PureSilver" : "24K";

      const existingPurity = existingOrder?.caratType
        ? canonicalPurity(existingOrder.caratType) || existingOrder.caratType
        : null;

      const selectedPurity = canonicalPurity(purity) || defaultPurity;

      // Alert only when a DIFFERENT purity is selected
      const showOrderAlert =
        existingPurity !== null &&
        normalizePurity(existingPurity) !== normalizePurity(selectedPurity);

      // Always pay at LOCKED purity
      const activePurity = existingPurity || selectedPurity;
      const purityMultiplier = purityMap[activePurity] || 1;
      const effectiveRate = baseRate * purityMultiplier;

      // ----------------------------------------
      // 6. GST & charges
      // ----------------------------------------
      const charges = await prisma.amigoMetalOtherCharges.findFirst();
      const gstPercent = charges ? Number(charges.metalTax) : 3;

      // ----------------------------------------
      // 7. Calculate base amount and weight
      // ----------------------------------------
      let baseAmount = 0;
      let finalWeight = 0;

      if (input_type === "cash" || input_type === "rupees") {
        baseAmount = cleanAmount / (1 + gstPercent / 100);
        finalWeight = baseAmount / effectiveRate;
      } else if (input_type === "weight" || input_type === "grams") {
        finalWeight = cleanWeight;
        baseAmount = finalWeight * effectiveRate;
      }

      if (input_type === "cash" && plan.amountFrom && plan.amountTo) {
        if (
          cleanAmount < Number(plan.amountFrom) ||
          cleanAmount > Number(plan.amountTo)
        ) {
          return res.status(400).json({
            text: "Error",
            message: `Amount must be between ₹${plan.amountFrom} and ₹${plan.amountTo}`,
          });
        }
      }

      // ----------------------------------------
      // 8. Extra charges
      // ----------------------------------------
      const saveCharges = charges?.saveCharges || [];
      let extraChargesTotal = 0;
      const extraChargesBreakdown = [];

      if (Array.isArray(saveCharges)) {
        for (const charge of saveCharges) {
          const chargeAmount =
            charge.type === "percent"
              ? (baseAmount * Number(charge.value)) / 100
              : Number(charge.value);

          extraChargesTotal += chargeAmount;
          extraChargesBreakdown.push({
            label: charge.label || "Extra Charge",
            type: charge.type,
            value: charge.value,
            amount: chargeAmount.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 9. Active bonus offers
      // ----------------------------------------
      const activeOffers =
        await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: {
            status: { in: ["active", "Active"] },
            OR: [
              { metalType: metal_type.toLowerCase() },
              { metalType: metal_type },
              { metalType: "both" },
              { metalType: null },
            ],
          },
        });

      let appliedOffers = [];
      let totalBonusDiscount = 0;
      let taxFreeApplied = false;
      let taxFreeLabel = null;
      let gstDiscount = 0;

      for (const offer of activeOffers) {
        if (offer.fromDate && offer.toDate) {
          const from = new Date(offer.fromDate);
          const to = new Date(offer.toDate);
          to.setHours(23, 59, 59, 999);
          const now = new Date();
          if (now < from || now > to) continue;
        }

        const minOrder = Number(offer.minimumOrderAmount || 0);
        if (baseAmount < minOrder) continue;

        if (offer.taxFree == 1 || offer.taxFree === true) {
          taxFreeApplied = true;
          taxFreeLabel = offer.label || "Tax Free Offer";
          gstDiscount = (baseAmount * gstPercent) / 100;

          appliedOffers.push({
            id: offer.id,
            label: offer.label,
            type: "tax_free",
            description: `${offer.label} — GST ${gstPercent}% waived`,
            discount: gstDiscount.toFixed(2),
          });
          continue;
        }

        const bonusAmt = Number(offer.bonusAmount || 0);
        if (bonusAmt > 0) {
          totalBonusDiscount += bonusAmt;
          appliedOffers.push({
            id: offer.id,
            label: offer.label || "Bonus Offer",
            type: "bonus",
            description: `${offer.label || "Bonus Offer"} — ₹${bonusAmt} bonus`,
            discount: bonusAmt.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 10. Referral bonus
      // ----------------------------------------
      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
        select: { referBy: true },
      });

      let referralBonus = 0;
      let referralApplied = false;

      if (user?.referBy) {
        const referralSettings = await prisma.amigoReferralSettings.findFirst();

        if (
          referralSettings &&
          referralSettings.saveBonusEnabled === "1" &&
          baseAmount >= Number(referralSettings.minSaveAmount || 0)
        ) {
          referralBonus =
            referralSettings.saveBonusType === "percent"
              ? (baseAmount * Number(referralSettings.saveBonusValue || 0)) /
              100
              : Number(referralSettings.saveBonusValue || 0);

          referralApplied = true;
        }
      }

      // ----------------------------------------
      // 11. Final calculation
      // ----------------------------------------
      const gstAmount = taxFreeApplied ? 0 : (baseAmount * gstPercent) / 100;
     const totalAmount = taxFreeApplied
  ? baseAmount + extraChargesTotal
  : baseAmount + gstAmount + extraChargesTotal;

      // ----------------------------------------
      // 12. Build summary_data
      // ----------------------------------------
      const summaryData = [
        {
          key: t("purchasing_quantity", lang),
          value: `${finalWeight.toFixed(4)} ${t("gm", lang)}`,
        },
        {
          key: t(isSilver ? "silver_rate" : "gold_rate", lang),
          value: `₹${Math.round(effectiveRate)}`,
        },
        {
          key: t("value", lang),
          value: `₹${baseAmount.toFixed(2)}`,
        },
      ];

      for (const charge of extraChargesBreakdown) {
        if (Number(charge.amount) > 0) {
          summaryData.push({
            key: charge.label,
            value: `₹${charge.amount}`,
          });
        }
      }

      // GST row
      if (taxFreeApplied) {
        summaryData.push({
          key: `GST (${gstPercent}%) — ${taxFreeLabel}`,
          value: `₹0.00`,
        });
      } else {
        summaryData.push({
          key: `GST (${gstPercent}%)`,
          value: `₹${gstAmount.toFixed(2)}`,
        });
      }

      // Bonus discount rows
    for (const offer of appliedOffers) {
  if (offer.type === "bonus") {
    summaryData.push({
      key: offer.label,
      value: `+₹${offer.discount} (bonus credit)`,
    });
  }
}

      // Final amount row
      summaryData.push({
        key: t("amount_to_be_paid", lang),
        value: totalAmount.toFixed(2),
      });

      // ----------------------------------------
      // 13. Benefit data
      // ----------------------------------------
      const benefitSettings =
        (await prisma.amigoBenefitSettings?.findFirst?.({
          select: {
            benefitWeight: true,
            benefitAmount: true,
            durationMonths: true,
            showBenefits: true,
          },
        })) || null;

      const benefitWeight = benefitSettings?.benefitWeight || "";
      const benefitAmount = benefitSettings?.benefitAmount || "";
      const benefitMonths = benefitSettings?.durationMonths || 11;
      const showBenefits = Number(benefitSettings?.showBenefits || 0) === 1;

      const weightYouGet = benefitWeight
        ? (Number(finalWeight) + Number(benefitWeight)).toFixed(4)
        : finalWeight.toFixed(4);

      const amountYouGet = benefitAmount
        ? (Number(totalAmount) + Number(benefitAmount)).toFixed(0)
        : totalAmount.toFixed(0);

      // ----------------------------------------
      // 14. Offer content for UI
      // ----------------------------------------
      let offerContent = null;
      let popupOfferContent = null;

      if (totalBonusDiscount > 0) {
        const offerLabel =
          appliedOffers.find((o) => o.type === "bonus")?.label || "Bonus Offer";
        const offerAmount = (Number(totalAmount) + totalBonusDiscount).toFixed(
          0,
        );

       offerContent = {
  title: `${offerLabel} ₹${totalBonusDiscount}`,
  paying_amount: `₹${totalAmount.toFixed(2)}`,
  offer_amount: `₹${(Number(totalAmount) + totalBonusDiscount).toFixed(2)}`, // total value user gets
};

        popupOfferContent = {
          title: `${offerLabel} applied`,
          sub_title: offerLabel,
          paying_amount: totalAmount.toFixed(2),
          offer_amount: offerAmount,
        };
      }

      // ----------------------------------------
      // 15. Final response
      // ----------------------------------------
      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Summary Fetched successfully",
        data: {
          plan_id: String(plan_id),
          summary_data: summaryData,

          terms_conditions: charges?.termsConditions || "",
          show_upi: ["1", 1, true, "true"].includes(charges?.showUpi),

          ...(offerContent && { offer_content: offerContent }),
          ...(popupOfferContent && { popup_offer_content: popupOfferContent }),

          save_order_exist_content: showOrderAlert
            ? {
              title: t("save_order_exist_alert", language),
              content: tf("save_order_exist_content", language, {
                metal: t(metal_type.toLowerCase() === "silver" ? "silver" : "gold", language),
                existing: existingPurity,
                selected: selectedPurity,
              }),
            }
            : null,

          benefit_data: {
            show_benefits: showBenefits,
            note: tf("benefit_duration_note", language, { months: benefitMonths }),
            weight_you_get: weightYouGet,
            amount_you_get: amountYouGet,
            benefit_weight: benefitWeight,
            benefit_amount: benefitAmount,
          },

          metal_rates: {
            "24kt_gold_rate": String(Math.round(baseGoldRate)),
            "22kt_gold_rate": String(Math.round(baseGoldRate * (22 / 24))),
            "18kt_gold_rate": String(Math.round(baseGoldRate * (18 / 24))),
            "14kt_gold_rate": String(Math.round(baseGoldRate * (14 / 24))),
            "9kt_gold_rate": String(Math.round(baseGoldRate * (9 / 24))),
            pure_silver_rate: String(Math.round(baseSilverRate)),
            sterling_silver_rate: String(Math.round(baseSilverRate * 0.925)),
          },

          metal_saving_content: (() => {
            const purityLabels = {
              PureSilver: t("pure_silver", language),
              Sterling: t("sterling_silver", language),
            };
            const purityDisplay = purityLabels[activePurity] || activePurity;

            return tf("metal_saving_content", language, {
              metal: isSilver
                ? purityDisplay
                : `${purityDisplay} ${t("gold", language)}`,
            });
          })(),
        },
      });
    } catch (err) {
      console.error("Quick savings summary error:", err);
      return res.status(500).json({
        text: "Error",
        message: "Failed to fetch summary",
        error: err.message,
      });
    }
  },
);

router.get("/web-plans", requireWebUserAuth, async (req, res) => {
  try {
    const plans = await prisma.plan.findMany({
      select: {
        id: true,
        planName: true,
        metalType: true,
        amountFrom: true,
        amountTo: true,
        quickAmounts: true,
        subscriptionPeriodValue: true,
      },
      orderBy: { id: "asc" },
    });

    return res.status(200).json({
      status: true,
      text: "Success",
      message: "Plans fetched successfully",
      data: plans,
    });
  } catch (err) {
    console.error("Web plans error:", err);
    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch plans",
      error: err.message,
    });
  }
});

router.post("/web-get-transactions",
  requireWebUserAuth,
  async (req, res) => {
    try {
      // Get user ID from JWT middleware
      const user_id = req.amigo_users?.id || 9;

      console.log("JWT USER ID:", user_id);

      // Check authentication
      if (!user_id) {
        return res.status(401).json({
          status: false,
          text: "Error",
          message: "Unauthorized user.",
        });
      }

      // Validate user ID
      const cleanUserId = Number(user_id);

      if (!Number.isInteger(cleanUserId) || cleanUserId <= 0) {
        return res.status(400).json({
          status: false,
          text: "Error",
          message: "Invalid user ID.",
        });
      }

      // Date formatter
      const formatTransactionDate = (date) => {
        return new Date(date)
          .toLocaleString("en-US", {
            month: "short",
            day: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })
          .replace(", ", " / ");
      };

      // Get transactions
      const transactions = await prisma.digiWalletTransaction.findMany({
        where: {
          userId: cleanUserId,
        },

        select: {
          transactionId: true,
          createdAt: true,
          txnType: true,
          item: true,
          amount: true,
          status: true,
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      // Format response
      const transactionsData = transactions.map((txn) => ({
        transactionId: txn.transactionId,
        createdAt: formatTransactionDate(txn.createdAt),
        txnType: txn.txnType,
        item: txn.item,
        amount: String(txn.amount),
        status: txn.status,
      }));

      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Transactions fetched successfully.",
        data: {
          transactions: transactionsData,
        },
      });
    } catch (error) {
      console.error("Get transactions error:", error);

      return res.status(500).json({
        status: false,
        text: "Error",
        message: "Something went wrong while fetching transactions.",
        error: error.message,
      });
    }
  }
);



// router.post("/web-plan-list", requireWebUserAuth, async (req, res) => {
//   try {
//     // ---------------------------------------------------------
//     // 1. Validate authenticated user
//     // ---------------------------------------------------------
//     const authenticatedUserId = Number(req.amigoUsers?.id);
//     const requestedUserId =
//       req.body?.user_id !== undefined && req.body?.user_id !== null
//         ? Number(req.body.user_id)
//         : authenticatedUserId;

//     if (!Number.isInteger(authenticatedUserId) || authenticatedUserId <= 0) {
//       return res.status(401).json({
//         status: false,
//         success: false,
//         message: "Invalid authenticated user",
//         maintenance: false,
//       });
//     }

//     if (
//       !Number.isInteger(requestedUserId) ||
//       requestedUserId <= 0 ||
//       requestedUserId !== authenticatedUserId
//     ) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user ID",
//         maintenance: false,
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: authenticatedUserId },
//       select: {
//         id: true,
//         status: true,
//       },
//     });

//     if (!user) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "User not found",
//         maintenance: false,
//       });
//     }

//     if (String(user.status) !== "1") {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Account is disabled",
//         maintenance: false,
//       });
//     }

//     // ---------------------------------------------------------
//     // 2. Normalize frequency values
//     // ---------------------------------------------------------
//     const normalizeFrequency = (value) => {
//       const unit = String(value ?? "")
//         .trim()
//         .toLowerCase()
//         .replace(/[\s_-]+/g, "");

//       if (
//         ["day", "days", "daily", "everyday"].includes(unit)
//       ) {
//         return "daily";
//       }

//       if (
//         ["week", "weeks", "weekly", "everyweek"].includes(unit)
//       ) {
//         return "weekly";
//       }

//       if (
//         ["month", "months", "monthly", "everymonth"].includes(unit)
//       ) {
//         return "monthly";
//       }

//       return "";
//     };

//     const formatDate = (value) => {
//       if (!value) return "";

//       const date = new Date(value);

//       return Number.isNaN(date.getTime())
//         ? ""
//         : date.toISOString().replace("T", " ").substring(0, 19);
//     };

//     // ---------------------------------------------------------
//     // 3. Fetch plans, purities and live rates
//     // ---------------------------------------------------------
//     const [plans, purities, rates] = await Promise.all([
//       prisma.plan.findMany({
//         where: {
//           status: "published",
//           metalType: {
//             in: ["gold", "silver", "Gold", "Silver"],
//           },
//         },
//         orderBy: {
//           id: "asc",
//         },
//         select: {
//           id: true,
//           metalType: true,
//           planType: true,
//           planName: true,
//           subscriptionPeriodValue: true,
//           subscriptionPeriodUnit: true,
//           amountFrom: true,
//           amountTo: true,
//           quickAmounts: true,
//           status: true,
//           createdAt: true,
//           updatedAt: true,
//         },
//       }),

//       prisma.purityType.findMany({
//         where: {
//           status: "active",
//         },
//         orderBy: {
//           sortOrder: "asc",
//         },
//       }),

//       (async () => {
//         try {
//           const response = await fetch(
//             "https://dhanbill.dhandigigold.com/api/?url=digigold-rates",
//             {
//               method: "POST",
//               headers: {
//                 "Content-Type": "application/json",
//               },
//               body: JSON.stringify({
//                 apiKey: process.env.ICSPRO_API_KEY,
//               }),
//             }
//           );

//           if (!response.ok) {
//             console.error(
//               "Live rates API returned HTTP status:",
//               response.status
//             );
//             return null;
//           }

//           return await response.json();
//         } catch (error) {
//           console.error("Live rates fetch failed:", error.message);
//           return null;
//         }
//       })(),
//     ]);

//     // ---------------------------------------------------------
//     // 4. Read live rates
//     // ---------------------------------------------------------
//     const rateData = rates?.rates?.manual || {};

//     const boardRateGold = Number(rateData.boardRateGold) || 0;
//     const boardRateSilver = Number(rateData.boardRateSilver) || 0;

//     // ---------------------------------------------------------
//     // 5. Format plans
//     // ---------------------------------------------------------
//     const formatPlan = (plan) => {
//       const frequency = normalizeFrequency(
//         plan.subscriptionPeriodUnit
//       );

//       const planType = String(plan.planType || "standard")
//         .trim()
//         .toLowerCase();

//       const isSip =
//         planType === "sip" ||
//         planType === "recurring" ||
//         planType === "subscription";

//       const planAmountFrom = Number(plan.amountFrom) || 0;
//       const planAmountTo = Number(plan.amountTo) || 0;

//       return {
//         id: String(plan.id),
//         plan_name: String(plan.planName || ""),
//         plan_type: planType,

//         // Frequency information for the frontend.
//         sip_frequency: isSip ? frequency : "",
//         subscription_period_unit: String(
//           plan.subscriptionPeriodUnit || ""
//         ).trim().toLowerCase(),

//         sub_interval: String(
//           plan.subscriptionPeriodValue ?? "1"
//         ),
//         subscription_period: String(
//           plan.subscriptionPeriodValue ?? "1"
//         ),

//         currency: "₹",
//         plan_amount_from: String(planAmountFrom),
//         plan_amount_to: String(planAmountTo),

//         quick_amount: Array.isArray(plan.quickAmounts)
//           ? plan.quickAmounts.join(",")
//           : String(plan.quickAmounts ?? ""),

//         plan_gold_from: "0",
//         plan_gold_to: "100",
//         quick_gold: "",
//         quick_silver: null,

//         status: plan.status === "published" ? "1" : "0",
//         created: formatDate(plan.createdAt),
//         modified: formatDate(plan.updatedAt),

//         payment_plan_id: "",
//         subscription_plan: isSip ? "1" : "0",
//         popular: "0",
//         metal_type: String(plan.metalType || "").toLowerCase(),
//       };
//     };

//     // ---------------------------------------------------------
//     // 6. Split plans by metal type
//     // ---------------------------------------------------------
//     const goldPlanData = plans
//       .filter(
//         (plan) =>
//           String(plan.metalType || "").toLowerCase() === "gold"
//       )
//       .map(formatPlan);

//     const silverPlanData = plans
//       .filter(
//         (plan) =>
//           String(plan.metalType || "").toLowerCase() === "silver"
//       )
//       .map(formatPlan);

//     // ---------------------------------------------------------
//     // 7. Format gold purities
//     // ---------------------------------------------------------
//     const goldMetals = purities
//       .filter(
//         (purity) =>
//           String(purity.metalType || "").toLowerCase() === "gold"
//       )
//       .map((purity) => {
//         let price = boardRateGold;

//         const purityValue = Number(purity.purityValue);

//         if (
//           Number.isFinite(purityValue) &&
//           purityValue > 0 &&
//           purityValue !== 99.99
//         ) {
//           price = boardRateGold * (purityValue / 99.99);
//         }

//         return {
//           karat: purity.karatLabel || purity.purityName || "",
//           content: "",
//           price: price.toFixed(2),
//         };
//       });

//     // ---------------------------------------------------------
//     // 8. Format silver purities
//     // ---------------------------------------------------------
//     const silverMetals = purities
//       .filter(
//         (purity) =>
//           String(purity.metalType || "").toLowerCase() === "silver"
//       )
//       .map((purity) => {
//         let price = boardRateSilver;

//         const purityValue = Number(purity.purityValue);

//         if (
//           Number.isFinite(purityValue) &&
//           purityValue > 0 &&
//           purityValue !== 99.9
//         ) {
//           price = boardRateSilver * (purityValue / 99.9);
//         }

//         return {
//           karat: purity.karatLabel || purity.purityName || "",
//           content: "",
//           price: price.toFixed(2),
//         };
//       });

//     // ---------------------------------------------------------
//     // 9. Response
//     // ---------------------------------------------------------
//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Plan list fetched successfully",
//       data: {
//         gold_plan_data: goldPlanData,
//         silver_plan_data: silverPlanData,
//         gold_metals: goldMetals,
//         silver_metals: silverMetals,
//       },
//       maintenance: false,
//     });
//   } catch (err) {
//     console.error("Plan list error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Failed to fetch plan list",
//       maintenance: false,
//     });
//   }
// });


router.post("/web-sell-gold", async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Valid user_id is required." });
    }

    // ─── Fetch user savings + bank ───────────────────────────────
    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        goldSavings: true,
        silverSavings: true,
        walletBalances: true,  // ← ADD THIS
        bank: {
          select: {
            bankName: true,
            bankAcountHolderName: true,
            bankIfscCode: true,
            bankAccountNumber: true,
            bankBranch: true,
            bankUpdated: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ text: "User not found." });
    }

    // ─── Fetch live rates ────────────────────────────────────────
    const rateResponse = await fetch("https://dhanbill.dhandigigold.com/api/?url=digigold-rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
    });

    const rateResult = await rateResponse.json();

    if (!rateResult?.success) {
      return res.status(500).json({ text: "Unable to fetch live rates" });
    }

    const sellGoldRate = Number(rateResult?.rates?.mcx?.sell?.gold || 0);
    const sellSilverRate = Number(rateResult?.rates?.mcx?.sell?.silver || 0);

    // ─── Savings calculations ────────────────────────────────────
    let walletBalances = {};
    if (user.walletBalances) {
      try {
        walletBalances = typeof user.walletBalances === "string"
          ? JSON.parse(user.walletBalances)
          : user.walletBalances;
      } catch (e) {
        walletBalances = {};
      }
    }

    const goldSavings = Number(user.goldSavings || walletBalances.gold_with_bonus || 0);
    const silverSavings = Number(user.silverSavings || walletBalances.silver_with_bonus || 0);

    const totalSaveAmount = goldSavings * sellGoldRate;
    const totalSaveSilverAmount = silverSavings * sellSilverRate;

    // ─── Bank details ────────────────────────────────────────────
    const bank = user.bank;
    const userBankDetails = [
      { key: "bank_name", name: "Bank Name", value: bank?.bankName || null },
      { key: "bank_acount_holder_name", name: "Account Holder Name", value: bank?.bankAcountHolderName || null },
      { key: "bank_ifsc_code", name: "IFSC Code", value: bank?.bankIfscCode || null },
      { key: "bank_account_number", name: "Account Number", value: bank?.bankAccountNumber || null },
      { key: "bank_branch", name: "Bank Branch", value: bank?.bankBranch || null },
    ];

    const navigateEditBank = bank?.bankUpdated === 1 ? "0" : "1";

    return res.status(200).json({
      text: "Success",
      message: "Sell gold details fetched successfully",
      data: {
        savings_data: {
          total_save_gold: goldSavings.toFixed(4),
          total_save_amount: totalSaveAmount.toFixed(2),
          total_save_silver: silverSavings.toFixed(4),
          total_save_silver_amount: totalSaveSilverAmount.toFixed(2),
        },
        maximum_redeem_gold_amount: totalSaveAmount.toFixed(2),
        maximum_redeem_silver_amount: totalSaveSilverAmount.toFixed(2),
        gold_savings: goldSavings.toFixed(4),
        silver_savings: silverSavings.toFixed(4),
        user_bank_details: userBankDetails,
        navigate_edit_bank: navigateEditBank,
        sell_gold_rate: sellGoldRate.toFixed(2),
        sell_silver_rate: sellSilverRate.toFixed(2),
      },
    });
  } catch (error) {
    console.error("Sell gold list error:", error);
    return res.status(500).json({ text: "Failed to fetch sell gold list." });
  }
});

// router.post("/web-transaction-list", requireWebUserAuth, async (req, res) => {
//   try {
//     const {
//       user_id,
//       filter_type, // all | save | sip | buy | sell | chit | referral | spin | offer | welcome | interest
//       status,      // completed | processing | failed | credited
//       from_date,
//       to_date,
//       page = 1,
//       limit = 10,
//     } = req.body;

//     if (!user_id) {
//       return res.status(400).json({ text: "Error", message: "user_id is required" });
//     }

//     const cleanUserId = Number(user_id);
//     const pageNum = Math.max(1, Number(page));
//     const limitNum = Math.max(1, Number(limit));
//     const skip = (pageNum - 1) * limitNum;

//     // ── Date filter ───────────────────────────────────────
//     const dateFilter = {};
//     if (from_date) dateFilter.gte = new Date(from_date);
//     if (to_date) {
//       const end = new Date(to_date);
//       end.setHours(23, 59, 59, 999);
//       dateFilter.lte = end;
//     }
//     const hasDate = Object.keys(dateFilter).length > 0;

//     const formatDate = (date) => {
//       if (!date) return "";
//       const d = new Date(date);
//       const day = String(d.getDate()).padStart(2, "0");
//       const month = String(d.getMonth() + 1).padStart(2, "0");
//       const year = d.getFullYear();
//       let hours = d.getHours();
//       const mins = String(d.getMinutes()).padStart(2, "0");
//       const ampm = hours >= 12 ? "pm" : "am";
//       hours = hours % 12 || 12;
//       return `${day}-${month}-${year} / ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
//     };

//     // ── ✅ IMAGE MAP — THIS WAS MISSING ──
//     const goldImg = "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
//     const silverImg = "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png";
//     const metalImg = (metal) =>
//       String(metal || "").toLowerCase() === "silver" ? silverImg : goldImg;

//     // Bonus / reward icons — use same gold coin style, different image if you have it
//     const bonusImg = {
//       referral_bonus: "https://dhandigi.dhandigigold.com/api/uploads/referral.png",
//       spin_bonus: "https://dhandigi.dhandigigold.com/api/uploads/spin.png",
//       offer_bonus: "https://dhandigi.dhandigigold.com/api/uploads/offer.png",
//       welcome_bonus: "https://dhandigi.dhandigigold.com/api/uploads/welcome.png",
//       interest: "https://dhandigi.dhandigigold.com/api/uploads/interest.png",
//     };

//     const txnImage = (txn) => {
//       if (bonusImg[txn.txnType]) return bonusImg[txn.txnType];
//       return metalImg(txn.metalType);
//     };

//     const statusLabel = (paymentStatus) => {
//       const s = String(paymentStatus || "").toLowerCase();
//       if (["paid", "success", "completed"].includes(s)) return "Completed";
//       if (["pending", "processing"].includes(s)) return "Processing";
//       if (["failed", "failure"].includes(s)) return "Failed";
//       return "Processing";
//     };

//     const statusColor = (paymentStatus) => {
//       const s = String(paymentStatus || "").toLowerCase();
//       if (["paid", "success", "completed"].includes(s)) return "green";
//       if (["failed", "failure"].includes(s)) return "red";
//       return "orange";
//     };

//     // ── Determine which sources to fetch ──────────────────
//     const isWalletOnly = ["referral", "spin", "offer", "welcome", "interest"].includes(filter_type);
//     const isChitOnly = filter_type === "chit";
//     const isDigiOnly = ["save", "sip", "buy", "sell"].includes(filter_type);

//     const fetchWallet = !isDigiOnly && !isChitOnly;
//     const fetchChit = !isDigiOnly && !isWalletOnly;

//     // ── 1. DigiWalletTransaction ──
//     let walletTxns = [];
//     let walletCount = 0;

//     if (fetchWallet) {
//       const walletWhere = {
//         userId: cleanUserId,
//         ...(hasDate && { createdAt: dateFilter }),
//       };

//       if (filter_type === "save") { walletWhere.orderType = "save"; walletWhere.txnType = "wallet_amount"; }
//       if (filter_type === "sip") { walletWhere.orderType = "sip"; walletWhere.txnType = "wallet_amount"; }
//       if (filter_type === "buy") { walletWhere.orderType = "buy"; walletWhere.txnType = "wallet_amount"; }
//       if (filter_type === "sell") { walletWhere.orderType = "sell"; walletWhere.txnType = "wallet_amount"; walletWhere.creditType = "debit"; }
//       if (filter_type === "referral") walletWhere.txnType = "referral_bonus";
//       if (filter_type === "spin") walletWhere.txnType = "spin_bonus";
//       if (filter_type === "offer") walletWhere.txnType = "offer_bonus";
//       if (filter_type === "welcome") walletWhere.txnType = "welcome_bonus";
//       if (filter_type === "interest") walletWhere.txnType = "interest";

//       if (status === "completed") walletWhere.creditType = "credit";
//       if (status === "failed") walletWhere.status = "failed";

//       [walletTxns, walletCount] = await Promise.all([
//         prisma.digiWalletTransaction.findMany({
//           where: walletWhere,
//           orderBy: { createdAt: "desc" },
//           skip,
//           take: limitNum,
//           include: {
//             refOrder: {
//               select: {
//                 orderNo: true,
//                 orderType: true,
//                 metalType: true,
//                 caratType: true,
//                 goldGrams: true,
//                 goldRate: true,
//                 amount: true,
//                 gst: true,
//                 totalAmount: true,
//                 paymentStatus: true,
//                 paymentType: true,
//                 txnId: true,
//                 planName: true,
//                 sipInstallmentNo: true,
//                 sipTotalInstallments: true,
//               },
//             },
//           },
//         }),
//         prisma.digiWalletTransaction.count({ where: walletWhere }),
//       ]);
//     }

//     // ── 2. Chit Transactions ──
//     let chitTxns = [];
//     let chitCount = 0;

//     if (fetchChit) {
//       const chitWhere = {
//         chitOrder: { userId: cleanUserId },
//         ...(hasDate && { createdAt: dateFilter }),
//       };

//       [chitTxns, chitCount] = await Promise.all([
//         prisma.amigoChitTransaction.findMany({
//           where: chitWhere,
//           orderBy: { createdAt: "desc" },
//           skip,
//           take: limitNum,
//           include: {
//             chitOrder: {
//               select: {
//                 id: true,
//                 passbookNumber: true,
//                 schemeId: true,
//                 metalType: true,
//                 instalmentAmount: true,
//                 totalPayable: true,
//                 paymentMethod: true,
//               },
//             },
//           },
//         }),
//         prisma.amigoChitTransaction.count({ where: chitWhere }),
//       ]);
//     }

//     // ── 3. Format wallet transactions ──
//     const typeLabel = (txn) => {
//       const orderType = txn.refOrder?.orderType ?? txn.orderType ?? "save";
//       const metal = (txn.metalType ?? "GOLD").charAt(0).toUpperCase()
//         + (txn.metalType ?? "GOLD").slice(1).toLowerCase();
//       const labels = {
//         wallet_amount: {
//           save: `Save ${metal}`,
//           sip: `SIP ${metal} — Installment ${txn.refOrder?.sipInstallmentNo ?? ""}/${txn.refOrder?.sipTotalInstallments ?? ""}`,
//           buy: `${metal} Purchase`,
//           sell: `Sell ${metal} / Redemption`,
//         },
//         referral_bonus: "Referral Reward",
//         spin_bonus: "Spin Reward",
//         offer_bonus: "Offer Bonus",
//         welcome_bonus: "Welcome Bonus",
//         interest: "Interest Credit",
//       };
//       if (txn.txnType === "wallet_amount") {
//         return labels.wallet_amount[orderType] ?? `Save ${metal}`;
//       }
//       return labels[txn.txnType] ?? txn.txnType;
//     };

//     const txnCategory = (txn) => {
//       const orderType = txn.refOrder?.orderType ?? txn.orderType ?? "save";
//       const map = {
//         wallet_amount: {
//           save: "Gold Savings",
//           sip: "SIP Payment",
//           buy: "Gold Purchase",
//           sell: "Gold Redemption",
//         },
//         referral_bonus: "Referral Bonus",
//         spin_bonus: "Spin Bonus",
//         offer_bonus: "Offer Bonus",
//         welcome_bonus: "Welcome Bonus",
//         interest: "Interest",
//       };
//       if (txn.txnType === "wallet_amount") return map.wallet_amount[orderType] ?? "Gold Savings";
//       return map[txn.txnType] ?? txn.txnType;
//     };

//     const formattedWallet = walletTxns.map((txn) => {
//       const isDebit = txn.creditType === "debit";
//       const absAmount = Math.abs(Number(txn.amount));
//       const absGrams = Math.abs(Number(txn.goldGrams));
//       const caratType = txn.refOrder?.caratType ?? "";

//       return {
//         id: txn.id.toString(),
//         source: "wallet",
//         txn_type: txn.txnType,
//         category: txnCategory(txn),
//         title: typeLabel(txn),
//         sub_label: txn.notes ?? txn.item ?? "",
//         order_no: txn.refOrder?.orderNo ?? txn.transactionId ?? "",
//         metal_type: txn.metalType,
//         carat_type: caratType,
//         purity: caratType ? `${caratType} Gold` : "",
//         weight: absGrams.toFixed(4),
//         gold_rate: txn.goldRate ? Number(txn.goldRate).toFixed(2) : "",
//         amount: absAmount.toFixed(2),
//         amount_sign: isDebit ? "-" : "+",
//         display_amount: `${isDebit ? "- " : "+ "}₹${absAmount.toFixed(2)}`,
//         balance_after: Number(txn.balanceAfter).toFixed(4),
//         status: txn.status ?? (isDebit ? "Processing" : "Credited"),
//         status_label: txn.status ?? (isDebit ? "Processing" : "Credited"),
//         status_color: isDebit ? "orange" : "green",
//         credit_type: txn.creditType,
//         payment_method: txn.refOrder?.paymentType ?? "",
//         txn_id: txn.refOrder?.txnId ?? txn.transactionId ?? "",
//         date: formatDate(txn.createdAt),
//         date_raw: txn.createdAt,
//         // ✅ IMAGE
//         image: txnImage(txn),
//         txn_image: txnImage(txn),
//         productimg: txnImage(txn),
//         // detail fields
//         gold_value: (absGrams * Number(txn.goldRate ?? 0)).toFixed(2),
//         gst_amount: txn.refOrder?.gst ? Number(txn.refOrder.gst).toFixed(2) : "0.00",
//         total_amount: txn.refOrder?.totalAmount
//           ? Number(txn.refOrder.totalAmount).toFixed(2)
//           : absAmount.toFixed(2),
//         plan_name: txn.refOrder?.planName ?? "",
//         interest_rate: txn.interestRate ? Number(txn.interestRate).toFixed(4) : null,
//         interest_base: txn.interestBase ? Number(txn.interestBase).toFixed(4) : null,
//         interest_period: txn.interestPeriodStart && txn.interestPeriodEnd
//           ? `${txn.interestPeriodStart.toISOString().split("T")[0]} to ${txn.interestPeriodEnd.toISOString().split("T")[0]}`
//           : null,
//       };
//     });

//     // ── 4. Format chit transactions ──
//     const formattedChit = chitTxns.map((txn) => {
//       const pm = txn.chitOrder?.paymentMode ?? {};
//       const instNo = pm?.instno ?? pm?.installment_no ?? "";
//       const planName = pm?.planName ?? "";
//       const chitMetal = txn.chitOrder?.metalType ?? "gold";

//       return {
//         id: txn.id.toString(),
//         source: "chit",
//         txn_type: "chit_payment",
//         category: "Chit Payment",
//         title: "Chit Payment",
//         sub_label: planName ? `${planName}${instNo ? ` — Installment ${instNo}` : ""}` : "",
//         order_no: txn.chitOrder?.passbookNumber ?? String(txn.chitOrderId),
//         metal_type: chitMetal,
//         carat_type: "",
//         purity: "",
//         weight: txn.weight ? Number(txn.weight).toFixed(3) : "0.000",
//         gold_rate: txn.todayRate ? Number(txn.todayRate).toFixed(2) : "",
//         amount: Number(txn.amount).toFixed(2),
//         amount_sign: "-",
//         display_amount: `- ₹${Number(txn.amount).toFixed(2)}`,
//         balance_after: "",
//         status: "Completed",
//         status_label: "Completed",
//         status_color: "green",
//         credit_type: "debit",
//         payment_method: txn.paymentMethod ?? "",
//         txn_id: pm?.transactionId ?? pm?.txn_id ?? "",
//         date: formatDate(txn.createdAt),
//         date_raw: txn.createdAt,
//         // ✅ IMAGE
//         image: metalImg(chitMetal),
//         txn_image: metalImg(chitMetal),
//         productimg: metalImg(chitMetal),
//         // detail fields
//         gold_value: txn.weight && txn.todayRate
//           ? (Number(txn.weight) * Number(txn.todayRate)).toFixed(2)
//           : "0.00",
//         gst_amount: "0.00",
//         total_amount: Number(txn.amount).toFixed(2),
//         plan_name: planName,
//         interest_rate: null,
//         interest_base: null,
//         interest_period: null,
//       };
//     });

//     // ── 5. Merge + sort ──
//     const allTxns = [...formattedWallet, ...formattedChit]
//       .sort((a, b) => new Date(b.date_raw) - new Date(a.date_raw))
//       .slice(0, limitNum)
//       .map(({ date_raw, ...rest }) => rest);

//     const totalCount = walletCount + chitCount;

//     return res.status(200).json({
//       status: true,
//       text: "Success",
//       message: "Transactions fetched successfully",
//       data: {
//         transactions: allTxns,
//         pagination: {
//           total: totalCount,
//           page: pageNum,
//           limit: limitNum,
//           total_pages: Math.ceil(totalCount / limitNum),
//           has_next: pageNum < Math.ceil(totalCount / limitNum),
//         },
//         filter_options: [
//           { key: "", label: "All" },
//           { key: "save", label: "Save Gold" },
//           { key: "sip", label: "SIP" },
//           { key: "buy", label: "Gold Purchase" },
//           { key: "sell", label: "Gold Redemption" },
//           { key: "chit", label: "Chit Payment" },
//           { key: "referral", label: "Referral Bonus" },
//           { key: "spin", label: "Spin Reward" },
//           { key: "offer", label: "Offer Bonus" },
//           { key: "welcome", label: "Welcome Bonus" },
//           { key: "interest", label: "Interest" },
//         ],
//       },
//     });

//   } catch (err) {
//     console.error("app-transaction-list error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });

// // ── Transaction Detail ────────────────────────────────────────
// router.post("/web-transaction-detail", requireWebUserAuth, async (req, res) => {
//   try {
//     const { user_id, txn_id, source } = req.body;
//     if (!user_id || !txn_id) {
//       return res.status(400).json({ text: "Error", message: "user_id and txn_id are required" });
//     }
//     const cleanUserId = Number(user_id);

//     const goldImg = "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
//     const silverImg = "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png";
//     const metalImg = (metal) =>
//       String(metal || "").toLowerCase() === "silver" ? silverImg : goldImg;

//     const formatDate = (date) => {
//       if (!date) return "";
//       const d = new Date(date);
//       const day = String(d.getDate()).padStart(2, "0");
//       const month = String(d.getMonth() + 1).padStart(2, "0");
//       const year = d.getFullYear();
//       let hours = d.getHours();
//       const mins = String(d.getMinutes()).padStart(2, "0");
//       const ampm = hours >= 12 ? "pm" : "am";
//       hours = hours % 12 || 12;
//       return `${day} ${d.toLocaleString("en", { month: "short" })} ${year} · ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
//     };

//     if (!source || source === "wallet") {
//       const txn = await prisma.digiWalletTransaction.findFirst({
//         where: { id: BigInt(txn_id), userId: cleanUserId },
//         include: {
//           refOrder: {
//             select: {
//               orderNo: true, orderType: true, metalType: true, caratType: true,
//               goldGrams: true, goldRate: true, amount: true, gst: true,
//               totalAmount: true, paymentStatus: true, paymentType: true,
//               gatewayName: true, txnId: true, planName: true,
//               sipInstallmentNo: true, sipTotalInstallments: true, orderDate: true,
//             },
//           },
//         },
//       });
//       if (!txn) return res.status(404).json({ text: "Error", message: "Transaction not found" });

//       const isDebit = txn.creditType === "debit";
//       const absAmount = Math.abs(Number(txn.amount));
//       const absGrams = Math.abs(Number(txn.goldGrams));
//       const goldRate = Number(txn.goldRate ?? 0);
//       const goldValue = (absGrams * goldRate).toFixed(2);
//       const caratType = txn.refOrder?.caratType ?? "";

//       const orderTypeLabel = { save: "Gold Savings", sip: "SIP Payment", buy: "Gold Purchase", sell: "Gold Redemption" };
//       const txnTypeLabel = {
//         wallet_amount: orderTypeLabel[txn.refOrder?.orderType ?? txn.orderType ?? "save"] ?? "Gold Savings",
//         referral_bonus: "Referral Reward", spin_bonus: "Spin Reward",
//         offer_bonus: "Offer Bonus", welcome_bonus: "Welcome Bonus", interest: "Interest Credit",
//       };
//       const payStatus = txn.refOrder?.paymentStatus ?? (isDebit ? "pending" : "success");
//       const statusLabel = ["paid", "success", "completed"].includes(String(payStatus).toLowerCase()) ? "Successful" : "Pending";

//       return res.status(200).json({
//         status: true, text: "Success", message: "Transaction detail fetched",
//         data: {
//           reference_id: txn.transactionId ?? `TXN-${txn.id}`,
//           source: "wallet",
//           title: txnTypeLabel[txn.txnType] ?? txn.txnType,
//           status: isDebit ? (txn.status ?? "Processing") : "Completed",
//           status_label: isDebit ? (txn.status ?? "Processing") : "Completed",
//           date: formatDate(txn.createdAt),
//           // ✅ IMAGE
//           image: metalImg(txn.metalType),
//           txn_image: metalImg(txn.metalType),
//           gold_details: {
//             gold_weight: `${absGrams.toFixed(4)} g`,
//             purity: caratType ? `${caratType} (99.9% Pure)` : "",
//             gold_rate: `₹${goldRate.toFixed(0)} / g`,
//             gold_value: `₹${goldValue}`,
//           },
//           payment_details: {
//             amount_paid: `₹${absAmount.toFixed(2)}`,
//             payment_method: txn.refOrder?.paymentType ?? txn.refOrder?.gatewayName ?? "",
//             payment_status: statusLabel,
//             transaction_id: txn.refOrder?.txnId ?? txn.transactionId ?? "",
//           },
//           summary: [
//             { key: "base_amount", label: "Gold Value", value: `₹${absAmount.toFixed(2)}` },
//             { key: "gst", label: "GST", value: `₹${Number(txn.refOrder?.gst ?? 0).toFixed(2)}` },
//             { key: "total", label: "Total Amount", value: `₹${Number(txn.refOrder?.totalAmount ?? absAmount).toFixed(2)}` },
//           ],
//           plan_name: txn.refOrder?.planName ?? "",
//           metal_type: txn.metalType,
//           carat_type: caratType,
//           order_no: txn.refOrder?.orderNo ?? "",
//           credit_type: txn.creditType,
//           balance_after: `${Number(txn.balanceAfter).toFixed(4)} g`,
//           ...(txn.txnType === "interest" && {
//             interest_details: {
//               rate: txn.interestRate ? `${Number(txn.interestRate).toFixed(2)}%` : "",
//               base: txn.interestBase ? `${Number(txn.interestBase).toFixed(4)} g` : "",
//               period_start: txn.interestPeriodStart?.toISOString().split("T")[0] ?? "",
//               period_end: txn.interestPeriodEnd?.toISOString().split("T")[0] ?? "",
//             },
//           }),
//         },
//       });
//     }

//     if (source === "chit") {
//       const txn = await prisma.amigoChitTransaction.findFirst({
//         where: { id: Number(txn_id), chitOrder: { userId: cleanUserId } },
//         include: {
//           chitOrder: {
//             select: {
//               id: true, passbookNumber: true, schemeId: true, metalType: true,
//               instalmentAmount: true, totalPayable: true, paymentMode: true, paymentMethod: true,
//             },
//           },
//         },
//       });
//       if (!txn) return res.status(404).json({ text: "Error", message: "Chit transaction not found" });

//       const pm = txn.chitOrder?.paymentMode ?? {};
//       const planName = pm?.planName ?? "";
//       const instNo = pm?.instno ?? pm?.installment_no ?? "";

//       return res.status(200).json({
//         status: true, text: "Success", message: "Transaction detail fetched",
//         data: {
//           reference_id: pm?.transactionId ?? `CHIT-${txn.id}`,
//           source: "chit",
//           title: "Chit Payment",
//           status: "Completed",
//           status_label: "Completed",
//           date: formatDate(txn.createdAt),
//           // ✅ IMAGE
//           image: metalImg(txn.chitOrder?.metalType),
//           txn_image: metalImg(txn.chitOrder?.metalType),
//           gold_details: {
//             gold_weight: txn.weight ? `${Number(txn.weight).toFixed(3)} g` : "0.000 g",
//             purity: txn.chitOrder?.metalType === "silver" ? "Silver" : "Gold",
//             gold_rate: txn.todayRate ? `₹${Number(txn.todayRate).toFixed(0)} / g` : "",
//             gold_value: txn.weight && txn.todayRate ? `₹${(Number(txn.weight) * Number(txn.todayRate)).toFixed(2)}` : "₹0.00",
//           },
//           payment_details: {
//             amount_paid: `₹${Number(txn.amount).toFixed(2)}`,
//             payment_method: txn.paymentMethod ?? "",
//             payment_status: "Successful",
//             transaction_id: pm?.transactionId ?? pm?.txn_id ?? "",
//           },
//           summary: [
//             { key: "amount", label: "Amount Paid", value: `₹${Number(txn.amount).toFixed(2)}` },
//             { key: "total", label: "Total", value: `₹${Number(txn.amount).toFixed(2)}` },
//           ],
//           plan_name: planName,
//           installment_no: instNo ? String(instNo) : "",
//           passbook_number: txn.chitOrder?.passbookNumber ?? "",
//           order_id: String(txn.chitOrderId),
//         },
//       });
//     }

//     return res.status(400).json({ text: "Error", message: "Invalid source. Use 'wallet' or 'chit'" });
//   } catch (err) {
//     console.error("app-transaction-detail error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });

// ============================================================
// SHARED HELPERS  (put these above the two routes)
// ============================================================

// ============================================================
// SHARED HELPERS  (keep these above the two routes)
// ============================================================



// router.post("/web-my-orders", requireWebUserAuth, async (req, res) => {
//   try {
//     // Logged-in user comes first, so one user can't request another's orders
//     const userId = Number(req.user?.id || req.body.user_id);
//     if (!userId) {
//       return res.status(400).json({ text: "Error", message: "User ID is required" });
//     }

//     const page = Math.max(1, parseInt(req.body.page, 10) || 1);
//     const limit = Math.max(1, parseInt(req.body.limit, 10) || 10);
//     const skip = (page - 1) * limit;

//     // ---------- FILTER INPUTS ----------
//     const clean = (v, ...ignore) => {
//       const s = String(v || "").trim().toLowerCase();
//       return !s || ["all", ...ignore].includes(s) ? null : s;
//     };
//     const orderType = clean(req.body.order_type);
//     const paymentFilter = clean(req.body.payment_status);
//     const statusFilter = clean(req.body.status);
//     const categoryFilter = clean(req.body.category, "category");

//     // ---------- DATE FILTER ----------
//     const ymd = (d) =>
//       `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

//     let fromDate = req.body.from_date || req.body.start_date || null;
//     let toDate = req.body.to_date || req.body.end_date || null;
//     const dateFilter = clean(req.body.date_filter);

//     if (dateFilter) {
//       const now = new Date();
//       const y = now.getFullYear();
//       const m = now.getMonth();
//       const d = now.getDate();
//       const ranges = {
//         today: [now, now],
//         yesterday: [new Date(y, m, d - 1), new Date(y, m, d - 1)],
//         last_7: [new Date(y, m, d - 6), now],
//         last_7_days: [new Date(y, m, d - 6), now],
//         this_month: [new Date(y, m, 1), now],
//         last_month: [new Date(y, m - 1, 1), new Date(y, m, 0)],
//       };
//       if (ranges[dateFilter]) [fromDate, toDate] = ranges[dateFilter].map(ymd);
//     }

//     const parseDay = (value, time) => {
//       if (!value) return null;
//       const d = new Date(`${String(value).slice(0, 10)}T${time}`);
//       return isNaN(d) ? null : d;
//     };
//     const startDate = parseDay(fromDate, "00:00:00.000");
//     const endDate = parseDay(toDate, "23:59:59.999");

//     const range = {
//       ...(startDate ? { gte: startDate } : {}),
//       ...(endDate ? { lte: endDate } : {}),
//     };
//     const hasRange = Boolean(startDate || endDate);

//     // ---------- STEP 1: FETCH ----------
//     const [digiOrders, chitOrders, productOrders] = await Promise.all([
//       !orderType || orderType === "digigold"
//         ? prisma.digigoldOrder.findMany({
//             where: {
//               userId,
//               paymentStatus: { in: ["paid", "success"] },
//               ...(hasRange ? { orderDate: range } : {}),
//             },
//           })
//         : [],
//       !orderType || orderType === "chit"
//         ? prisma.amigoChitOrder.findMany({
//             where: { userId, ...(hasRange ? { createdAt: range } : {}) },
//             include: { transactions: { orderBy: { paidDate: "asc" } } },
//           })
//         : [],
//       !orderType || orderType === "product"
//         ? prisma.amigoOrders.findMany({ where: { userId } })
//         : [],
//     ]);

//     // ---------- STEP 2: PRODUCT ITEMS AND IMAGES ----------
//     const productsById = {};
//     const itemsByOrderId = {};

//     if (productOrders.length) {
//       const allItems = await prisma.amigoOrderItems.findMany({
//         where: { orderId: { in: productOrders.map((o) => String(o.id)) } },
//       });

//       const missingIds = new Set();

//       for (const item of allItems) {
//         (itemsByOrderId[String(item.orderId)] ||= []).push(item);

//         let snap = {};
//         try { snap = JSON.parse(item.data || "{}") || {}; } catch {}

//         if (snap.productImage) {
//           productsById[String(item.productId)] = {
//             productName: snap.productName || "",
//             productimg: snap.productImage,
//             category: snap.category || "",
//             sku: snap.sku || "",
//           };
//         } else if (item.productId) {
//           missingIds.add(String(item.productId));
//         }
//       }

//       const unresolved = () => [...missingIds].filter((id) => !productsById[id]);

//       if (unresolved().length) {
//         try {
//           const listRes = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-list", {
//             method: "POST",
//             headers: { "Content-Type": "application/json" },
//             body: JSON.stringify({}),
//           });
//           const listJson = await listRes.json();

//           for (const p of listJson.data || []) {
//             if (missingIds.has(String(p.pro_id))) {
//               productsById[String(p.pro_id)] = {
//                 productName: p.pro_model_name || p.pro_name || "",
//                 productimg: p.pro_image || "",
//                 category: p.pro_category_name || "",
//                 sku: p.pro_slug || "",
//               };
//             }
//           }
//         } catch (e) {
//           console.error("[web-my-orders] billing list failed", e);
//         }

//         const details = await Promise.allSettled(
//           unresolved().map(async (pro_id) => {
//             const r = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-details", {
//               method: "POST",
//               headers: { "Content-Type": "application/json" },
//               body: JSON.stringify({ pro_id }),
//             });
//             return (await r.json()).data;
//           })
//         );

//         for (const d of details) {
//           if (d.status === "fulfilled" && d.value?.pro_id) {
//             const p = d.value;
//             productsById[String(p.pro_id)] = {
//               productName: p.pro_name || p.pro_slug || "",
//               productimg: p.pro_image || p.pro_screenshots?.[0] || "",
//               category: p.pro_details?.pro_jewellery_type || "",
//               sku: p.pro_sku || "",
//             };
//           }
//         }
//       }
//     }

//     // ---------- STEP 3: NORMALIZE ----------
//     const formatDate = (dt) => {
//       if (!dt) return "";
//       const d = new Date(dt);
//       const pad = (n) => String(n).padStart(2, "0");
//       const h = d.getHours();
//       return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} / ${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h >= 12 ? "pm" : "am"}`;
//     };

//     const formatShort = (dt) =>
//       dt
//         ? new Date(dt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
//         : "";

//     const normalizePaymentStatus = (value) => {
//       const v = String(value || "").trim().toLowerCase();
//       if (["paid", "success", "completed", "captured"].includes(v)) return "paid";
//       if (["failed", "failure", "cancelled", "canceled", "declined"].includes(v)) return "failed";
//       return "pending";
//     };

//     const goldImg = "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
//     const silverImg = "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png";
//     const metalImg = (metal) => (metal?.toLowerCase() === "silver" ? silverImg : goldImg);
//     const gatewayMap = { "1": "UPI", "2": "CCAvenue", "3": "PhonePe", "4": "Razorpay" };

//     const normalizedDigi = digiOrders.map((order) => {
//       const metal = order.metalType?.toLowerCase() === "silver" ? "Silver" : "Gold";
//       const isSip = order.orderType === "sip";
//       const prefix = { sip: "SIP", sell: "Sell", buy: "Buy" }[order.orderType] || "Save";

//       return {
//         source: "digigold",
//         order_type: order.orderType,
//         order_id: order.orderNo,
//         created: formatDate(order.orderDate),
//         created_raw: order.orderDate,
//         payment_status: "paid",
//         payment_status_label: "Paid",
//         order_status: "Completed",
//         status_label: "Completed",
//         status_key: "delivered",
//         status_color: "green",
//         payment_type: order.paymentType || order.gatewayName || "UPI",
//         metal_type: order.metalType,
//         carat_type: order.caratType || "",
//         gold_grams: order.goldGrams?.toString() || "0",
//         amount: order.amount?.toString() || "0",
//         gst: order.gst?.toString() || "0",
//         total: order.totalAmount?.toString() || order.amount?.toString() || "0",
//         ...(isSip && {
//           sip_installment: `${order.sipInstallmentNo || 1}/${order.sipTotalInstallments || ""}`,
//           sip_frequency: order.sipFrequency,
//           sip_next_due_date: order.sipNextDueDate
//             ? new Date(order.sipNextDueDate).toISOString().split("T")[0]
//             : null,
//           sip_subscription_id: order.sipSubscriptionDbId,
//         }),
//         order_items: [
//           {
//             product_name: `${prefix} ${metal}`,
//             productimg: metalImg(order.metalType),
//             gold: order.goldGrams?.toString() || "0",
//             price: order.amount?.toString() || "0",
//             quantity: "1",
//             tax: order.gst?.toString() || "0",
//             total: order.totalAmount?.toString() || "0",
//             carat_type: order.caratType || "",
//           },
//         ],
//       };
//     });

//     const normalizedChit = chitOrders.map((order) => {
//       const txns = order.transactions || [];
//       const paidTxns = txns.filter((t) => t.paidDate);
//       const lastTxn = paidTxns[paidTxns.length - 1];
//       const nextTxn = txns.find((t) => !t.paidDate);
//       const statusLabel = { "2": "Completed", "3": "Lapsed" }[order.status] || "Active";

//       return {
//         source: "chit",
//         order_type: "chit",
//         order_id: order.passbookNumber || `CHIT-${order.id}`,
//         created: formatDate(order.createdAt),
//         created_raw: order.createdAt,
//         payment_status: lastTxn ? "paid" : "pending",
//         payment_status_label: lastTxn ? "Paid" : "Pending",
//         order_status: statusLabel,
//         status_label: statusLabel,
//         status_key: !lastTxn ? "pending" : order.status === "2" ? "delivered" : "processing",
//         status_color: order.status === "2" ? "green" : order.status === "3" ? "red" : "blue",
//         payment_type: order.paymentMethod || "",
//         metal_type: order.metalType,
//         carat_type: "",
//         gold_grams: order.weight?.toString() || "0",
//         amount: order.instalmentAmount?.toString() || "0",
//         gst: "0",
//         total: order.totalPayable?.toString() || "0",
//         chit_scheme_id: order.schemeId,
//         chit_instalment_amount: order.instalmentAmount?.toString() || "0",
//         chit_total_payable: order.totalPayable?.toString() || "0",
//         chit_last_paid_date: lastTxn ? formatShort(lastTxn.paidDate) : "",
//         chit_next_due_date: nextTxn ? formatShort(nextTxn.dueDate) : "",
//         order_items: [
//           {
//             product_name: `Chit Plan - ${order.metalType?.toUpperCase() || "GOLD"}`,
//             productimg: metalImg(order.metalType),
//             gold: order.weight?.toString() || "0",
//             price: order.instalmentAmount?.toString() || "0",
//             quantity: "1",
//             tax: "0",
//             total: order.totalPayable?.toString() || "0",
//             carat_type: "",
//           },
//         ],
//       };
//     });

//     // orderStatus -> [label, color, filter key]
//     const fulfilmentMap = {
//       pending: ["Your Order Is Being Prepared", "orange", "processing"],
//       paid: ["Your Order Is Being Prepared", "orange", "processing"],
//       processing: ["Your Order Is Being Prepared", "orange", "processing"],
//       ready_to_ship: ["Your Order Is Being Prepared", "orange", "processing"],
//       confirmed: ["Your Order Has Been Confirmed.", "green", "confirmed"],
//       shipped: ["Your Order Is On The Way", "blue", "shipping"],
//       on_the_way: ["Your Order Is On The Way", "blue", "shipping"],
//       delivered: ["Your Item Has Been Delivered.", "green", "delivered"],
//       cancelled: ["Your Item Has Been Cancelled.", "red", "cancelled"],
//       cancel_requested: ["Cancellation Requested", "orange", "processing"],
//     };

//     const normalizedProduct = productOrders.map((order) => {
//       const paymentStatus = normalizePaymentStatus(order.buyGoldPaymentStatus);
//       const isPaid = paymentStatus === "paid";
//       const statusKey = (order.orderStatus || "pending").toLowerCase().replace(/ /g, "_");
//       const [label, color, key] = fulfilmentMap[statusKey] || [order.orderStatus, "gray", "processing"];

//       const unpaidLabel = paymentStatus === "failed" ? "Payment Failed" : "Payment Pending";

//       let deliveryTo = "";
//       try {
//         const addr = JSON.parse(order.shippingAddress || "null");
//         if (addr) deliveryTo = [addr.city, addr.pincode].filter(Boolean).join(", ");
//       } catch {}

//       let expectedDelivery = "";
//       const baseDate = order.shippingDate || order.readyToShipDate;
//       if (isPaid && baseDate) {
//         const ed = new Date(baseDate);
//         ed.setDate(ed.getDate() + 2);
//         expectedDelivery = formatShort(ed);
//       }

//       const items = (itemsByOrderId[String(order.id)] || []).map((item) => {
//         const product = productsById[String(item.productId)];
//         return {
//           product_name: product?.productName || "",
//           productimg: product?.productimg || item.customizedProductImage || metalImg(order.metalType),
//           category: product?.category || "",
//           purity: order.caratType || item.goldType || "",
//           weight: item.gold || "",
//           wastage: item.wastage || "",
//           quantity: item.quantity || "1",
//           price: item.price || "",
//           tax: item.tax || "0",
//           other_charges: item.othercharges || "0",
//           total: item.total || "",
//           is_customized: !!item.customizedProductImage,
//           sku: product?.sku || "",
//         };
//       });

//       return {
//         source: "product",
//         order_type: "product",
//         order_id: order.orderNumber || `ORD-${order.id}`,
//         created: formatDate(order.created),
//         created_raw: order.created,
//         payment_status: paymentStatus,
//         payment_status_label: isPaid ? "Paid" : paymentStatus === "failed" ? "Failed" : "Pending",
//         order_status: isPaid ? order.orderStatus : unpaidLabel,
//         status_label: isPaid ? label : unpaidLabel,
//         status_key: isPaid ? key : paymentStatus,
//         status_color: isPaid ? color : paymentStatus === "failed" ? "red" : "orange",
//         payment_type:
//           gatewayMap[String(order.paymentGatewayType)] || order.paymentGatewayType || order.paymentType || "UPI",
//         metal_type: order.metalType || "",
//         carat_type: order.caratType || "",
//         gold_grams: order.gold || "0",
//         amount: order.subTotal || "0",
//         gst: String(order.tax || "0"),
//         total: String(order.total || order.sumtotal || "0"),
//         delivery_to: deliveryTo,
//         expected_delivery: expectedDelivery,
//         delivered_on: isPaid ? formatShort(order.deliveredDate) : "",
//         cancelled_on: formatShort(order.cancelledDate),
//         ordered_total: `Rs.${Number(order.total || order.sumtotal || 0).toLocaleString("en-IN")}`,
//         actions: {
//           show_view_order: true,
//           show_receipt: isPaid,
//           show_cancel_request: isPaid && !["delivered", "cancelled"].includes(statusKey),
//           show_review: isPaid && statusKey === "delivered",
//           show_order_again: statusKey === "cancelled" || paymentStatus === "failed",
//           show_retry_payment: !isPaid,
//         },
//         order_items: items,
//       };
//     });

//     // ---------- STEP 4: FILTER, SORT, PAGINATE ----------
//     const categoryPatterns = {
//       ring: /\brings?\b/i,
//       earring: /\b(ear[\s-]?rings?|studs?|jhumkas?)\b/i,
//       haaram: /\b(haa?ram|haram)s?\b/i,
//       necklace: /\bnecklaces?\b/i,
//       bracelet: /\bbracelets?\b/i,
//       chain: /\bchains?\b/i,
//       bangle: /\bbangles?\b/i,
//     };

//     const matchesCategory = (o) => {
//       if (!categoryFilter) return true;
//       if (categoryFilter === "digital gold") return o.source === "digigold";
//       const pattern = categoryPatterns[categoryFilter];
//       return o.order_items.some((i) => {
//         const text = `${i.product_name} ${i.category || ""}`;
//         return pattern ? pattern.test(text) : text.toLowerCase().includes(categoryFilter);
//       });
//     };

//     const allOrders = [...normalizedDigi, ...normalizedChit, ...normalizedProduct]
//       .filter((o) => {
//         if (!o.order_items.length) return false;
//         if (paymentFilter && o.payment_status !== paymentFilter) return false;
//         if (statusFilter && o.status_key !== statusFilter) return false;
//         if (hasRange) {
//           const d = new Date(o.created_raw);
//           if (!o.created_raw || isNaN(d)) return false;
//           if (startDate && d < startDate) return false;
//           if (endDate && d > endDate) return false;
//         }
//         return matchesCategory(o);
//       })
//       .sort((a, b) => new Date(b.created_raw) - new Date(a.created_raw));

//     const totalPages = Math.ceil(allOrders.length / limit);
//     const paginated = allOrders
//       .slice(skip, skip + limit)
//       .map(({ created_raw, ...order }) => order);

//     return res.status(200).json({
//       text: "Success",
//       message: "Orders fetched successfully",
//       data: {
//         orders_data: paginated,
//         pagination: {
//           total: allOrders.length,
//           per_page: limit,
//           current_page: page,
//           total_pages: totalPages,
//           has_next_page: page < totalPages,
//         },
//       },
//     });
//   } catch (err) {
//     console.error("[web-my-orders]", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });

router.post("/web-my-orders", requireWebUserAuth, async (req, res) => {
  try {
    const userId = Number(req.user?.id || req.body.user_id);
    if (!userId) {
      return res.status(400).json({ text: "Error", message: "User ID is required" });
    }

    const page = Math.max(1, parseInt(req.body.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.body.limit, 10) || 10);
    const skip = (page - 1) * limit;

    const clean = (v, ...ignore) => {
      const s = String(v || "").trim().toLowerCase();
      return !s || ["all", "category", ...ignore].includes(s) ? null : s;
    };
    const orderType = clean(req.body.order_type);
    const paymentFilter = clean(req.body.payment_status);
    const statusFilter = clean(req.body.status);
    const categoryFilter = clean(req.body.category);

    // ---------- CATEGORY ----------
    const CATEGORY_KEYWORDS = [
      ["digital gold", ["digital gold", "digigold"]],
      ["anklet", ["anklet", "anklets", "payal"]],
      ["earring", ["earring", "earrings", "ear ring", "ear-ring", "stud", "studs", "jhumka", "jhumkas"]],
      ["tikka", ["tikka", "maang tikka", "mang tikka"]],
      ["haaram", ["haaram", "haram"]],
      ["necklace", ["necklace", "necklaces", "pendant", "choker"]],
      ["bracelet", ["bracelet", "bracelets", "kada", "kadas"]],
      ["bangle", ["bangle", "bangles", "chudi"]],
      ["chain", ["chain", "chains"]],
      ["ring", ["ring", "rings"]],
      ["gold coin", ["gold coin", "gold coins"]],
      ["silver coin", ["silver coin", "silver coins"]],
      ["coin", ["coin", "coins"]],
      ["gold bar", ["gold bar", "gold bars", "gold biscuit", "gold biscuits"]],
      ["silver bar", ["silver bar", "silver bars", "silver biscuit", "silver biscuits"]],
      ["bar", ["bar", "bars", "biscuit", "biscuits"]],
    ];
    const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const resolveCategoryKey = (...texts) => {
      const text = texts.filter(Boolean).join(" ").toLowerCase();
      if (!text) return "";
      for (const [key, words] of CATEGORY_KEYWORDS) {
        for (const w of words) {
          const pattern = new RegExp(`\\b${escapeReg(w).replace(/\\s+/g, "[\\s-]*")}\\b`, "i");
          if (pattern.test(text)) return key;
        }
      }
      return "";
    };
    const categoryMatches = (itemKey, filter) => {
      if (!filter) return true;
      if (itemKey === filter) return true;
      if (filter === "coin") return itemKey === "gold coin" || itemKey === "silver coin";
      if (filter === "bar") return itemKey === "gold bar" || itemKey === "silver bar";
      return false;
    };

    // ---------- DATE FILTER ----------
    const ymd = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let fromDate = req.body.from_date || req.body.start_date || null;
    let toDate = req.body.to_date || req.body.end_date || null;
    const dateFilter = clean(req.body.date_filter);
    if (dateFilter) {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const d = now.getDate();
      const ranges = {
        today: [now, now],
        yesterday: [new Date(y, m, d - 1), new Date(y, m, d - 1)],
        last_7: [new Date(y, m, d - 6), now],
        last_7_days: [new Date(y, m, d - 6), now],
        this_month: [new Date(y, m, 1), now],
        last_month: [new Date(y, m - 1, 1), new Date(y, m, 0)],
      };
      if (ranges[dateFilter]) [fromDate, toDate] = ranges[dateFilter].map(ymd);
    }
    const parseDay = (value, time) => {
      if (!value) return null;
      const d = new Date(`${String(value).slice(0, 10)}T${time}`);
      return isNaN(d) ? null : d;
    };
    const startDate = parseDay(fromDate, "00:00:00.000");
    const endDate = parseDay(toDate, "23:59:59.999");
    const range = {
      ...(startDate ? { gte: startDate } : {}),
      ...(endDate ? { lte: endDate } : {}),
    };
    const hasRange = Boolean(startDate || endDate);

    // ---------- STEP 1: FETCH ORDERS ----------
    const [digiOrders, chitOrders, productOrders] = await Promise.all([
      !orderType || orderType === "digigold"
        ? prisma.digigoldOrder.findMany({
            where: {
              userId,
              paymentStatus: { in: ["paid", "success"] },
              ...(hasRange ? { orderDate: range } : {}),
            },
          })
        : [],
      !orderType || orderType === "chit"
        ? prisma.amigoChitOrder.findMany({
            where: { userId, ...(hasRange ? { createdAt: range } : {}) },
            include: { transactions: { orderBy: { paidDate: "asc" } } },
          })
        : [],
      !orderType || orderType === "product"
        ? prisma.amigoOrders.findMany({ where: { userId } })
        : [],
    ]);

    // ---------- STEP 2: ITEMS + BILLING PRODUCTS ----------
    const productsById = {};
    const itemsByOrderId = {};
    const snapshotById = {};

    if (productOrders.length) {
      const allItems = await prisma.amigoOrderItems.findMany({
        where: { orderId: { in: productOrders.map((o) => String(o.id)) } },
      });

      for (const item of allItems) {
        (itemsByOrderId[String(item.orderId)] ||= []).push(item);
        let snap = {};
        try {
          snap = JSON.parse(item.data || "{}") || {};
        } catch {}
        // Keep snapshot only as fallback, do NOT skip billing because of it
        if (item.productId) {
          snapshotById[String(item.productId)] = {
            productName: snap.productName || snap.product_name || "",
            productimg: snap.productImage || snap.product_image || snap.image || "",
            category: snap.category || "",
            sku: snap.sku || "",
          };
        }
      }

      const allProductIds = [...new Set(Object.keys(snapshotById))];

      if (allProductIds.length) {
        const wanted = new Set(allProductIds);

        // Fetch ALL pages of billing list. Billing returns 10 per page, 49 total.
        const fetchListPage = async (p) => {
          // Try body first
          let r = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-list", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ page: p, limit: 50 }),
          });
          let j = await r.json().catch(() => ({}));
          // If billing ignored body page, retry with page in query string
          if (Number(j.pagination?.currentPage) !== p && p > 1) {
            r = await fetch(`https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-list&page=${p}&limit=50`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            });
            j = await r.json().catch(() => ({}));
          }
          return j;
        };

        try {
          let currentPage = 1;
          let totalPages = 1;
          do {
            const listJson = await fetchListPage(currentPage);
            totalPages = Number(listJson.pagination?.totalPages) || 1;
            for (const p of listJson.data || []) {
              if (wanted.has(String(p.pro_id))) {
                productsById[String(p.pro_id)] = {
                  productName: p.pro_model_name || p.pro_name || "",
                  productimg: p.pro_image || "",
                  category: p.pro_category_name || "",
                  sku: p.pro_slug || "",
                };
              }
            }
            currentPage++;
          } while (currentPage <= totalPages);
        } catch (e) {
          console.error("[web-my-orders] billing list failed", e);
        }

        // Details for anything still missing after full list
        const stillMissing = allProductIds.filter((id) => !productsById[id]);
        if (stillMissing.length) {
          const details = await Promise.allSettled(
            stillMissing.map(async (pro_id) => {
              const r = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-details", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pro_id }),
              });
              return (await r.json()).data;
            })
          );
          for (const d of details) {
            if (d.status === "fulfilled" && d.value?.pro_id) {
              const p = d.value;
              productsById[String(p.pro_id)] = {
                productName: p.pro_name || p.pro_slug || "",
                productimg: p.pro_image || p.pro_screenshots?.[0] || "",
                category: "",
                sku: p.pro_sku || p.pro_slug || "",
              };
            }
          }
        }

        // Fallback to snapshot only if billing has nothing for that id
        for (const id of allProductIds) {
          if (!productsById[id] && snapshotById[id]) {
            productsById[id] = snapshotById[id];
          }
        }
      }
    }

    // ---------- STEP 3: NORMALIZE ----------
    const formatDate = (dt) => {
      if (!dt) return "";
      const d = new Date(dt);
      const pad = (n) => String(n).padStart(2, "0");
      const h = d.getHours();
      return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} / ${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h >= 12 ? "pm" : "am"}`;
    };

    const formatShort = (dt) =>
      dt
        ? new Date(dt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
        : "";

    const normalizePaymentStatus = (value) => {
      const v = String(value || "").trim().toLowerCase();
      if (["paid", "success", "completed", "captured"].includes(v)) return "paid";
      if (["failed", "failure", "cancelled", "canceled", "declined"].includes(v)) return "failed";
      return "pending";
    };

    const goldImg = "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
    const silverImg = "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png";
    const metalImg = (metal) => (metal?.toLowerCase() === "silver" ? silverImg : goldImg);
    const gatewayMap = { "1": "UPI", "2": "CCAvenue", "3": "PhonePe", "4": "Razorpay" };

    const normalizedDigi = digiOrders.map((order) => {
      const metal = order.metalType?.toLowerCase() === "silver" ? "Silver" : "Gold";
      const isSip = order.orderType === "sip";
      const prefix = { sip: "SIP", sell: "Sell", buy: "Buy" }[order.orderType] || "Save";
      return {
        source: "digigold",
        order_type: order.orderType,
        order_id: order.orderNo,
        created: formatDate(order.orderDate),
        created_raw: order.orderDate,
        payment_status: "paid",
        payment_status_label: "Paid",
        order_status: "Completed",
        status_label: "Completed",
        status_key: "delivered",
        status_color: "green",
        payment_type: order.paymentType || order.gatewayName || "UPI",
        metal_type: order.metalType,
        carat_type: order.caratType || "",
        gold_grams: order.goldGrams?.toString() || "0",
        amount: order.amount?.toString() || "0",
        gst: order.gst?.toString() || "0",
        total: order.totalAmount?.toString() || order.amount?.toString() || "0",
        ...(isSip && {
          sip_installment: `${order.sipInstallmentNo || 1}/${order.sipTotalInstallments || ""}`,
          sip_frequency: order.sipFrequency,
          sip_next_due_date: order.sipNextDueDate
            ? new Date(order.sipNextDueDate).toISOString().split("T")[0]
            : null,
          sip_subscription_id: order.sipSubscriptionDbId,
        }),
        order_items: [
          {
            product_name: `${prefix} ${metal}`,
            productimg: metalImg(order.metalType),
            category: "Digital Gold",
            category_key: "digital gold",
            gold: order.goldGrams?.toString() || "0",
            price: order.amount?.toString() || "0",
            quantity: "1",
            tax: order.gst?.toString() || "0",
            total: order.totalAmount?.toString() || "0",
            carat_type: order.caratType || "",
          },
        ],
      };
    });

    const normalizedChit = chitOrders.map((order) => {
      const txns = order.transactions || [];
      const paidTxns = txns.filter((t) => t.paidDate);
      const lastTxn = paidTxns[paidTxns.length - 1];
      const nextTxn = txns.find((t) => !t.paidDate);
      const statusLabel = { "2": "Completed", "3": "Lapsed" }[order.status] || "Active";
      return {
        source: "chit",
        order_type: "chit",
        order_id: order.passbookNumber || `CHIT-${order.id}`,
        created: formatDate(order.createdAt),
        created_raw: order.createdAt,
        payment_status: lastTxn ? "paid" : "pending",
        payment_status_label: lastTxn ? "Paid" : "Pending",
        order_status: statusLabel,
        status_label: statusLabel,
        status_key: !lastTxn ? "pending" : order.status === "2" ? "delivered" : "processing",
        status_color: order.status === "2" ? "green" : order.status === "3" ? "red" : "blue",
        payment_type: order.paymentMethod || "",
        metal_type: order.metalType,
        carat_type: "",
        gold_grams: order.weight?.toString() || "0",
        amount: order.instalmentAmount?.toString() || "0",
        gst: "0",
        total: order.totalPayable?.toString() || "0",
        chit_scheme_id: order.schemeId,
        chit_instalment_amount: order.instalmentAmount?.toString() || "0",
        chit_total_payable: order.totalPayable?.toString() || "0",
        chit_last_paid_date: lastTxn ? formatShort(lastTxn.paidDate) : "",
        chit_next_due_date: nextTxn ? formatShort(nextTxn.dueDate) : "",
        order_items: [
          {
            product_name: `Chit Plan - ${order.metalType?.toUpperCase() || "GOLD"}`,
            productimg: metalImg(order.metalType),
            category: "Digital Gold",
            category_key: "digital gold",
            gold: order.weight?.toString() || "0",
            price: order.instalmentAmount?.toString() || "0",
            quantity: "1",
            tax: "0",
            total: order.totalPayable?.toString() || "0",
            carat_type: "",
          },
        ],
      };
    });

    const fulfilmentMap = {
      pending: ["Your Order Is Being Prepared", "orange", "processing"],
      paid: ["Your Order Is Being Prepared", "orange", "processing"],
      processing: ["Your Order Is Being Prepared", "orange", "processing"],
      ready_to_ship: ["Your Order Is Being Prepared", "orange", "processing"],
      confirmed: ["Your Order Has Been Confirmed.", "green", "confirmed"],
      shipped: ["Your Order Is On The Way", "blue", "shipping"],
      on_the_way: ["Your Order Is On The Way", "blue", "shipping"],
      delivered: ["Your Item Has Been Delivered.", "green", "delivered"],
      cancelled: ["Your Item Has Been Cancelled.", "red", "cancelled"],
      cancel_requested: ["Cancellation Requested", "orange", "processing"],
    };

    const normalizedProduct = productOrders.map((order) => {
      const paymentStatus = normalizePaymentStatus(order.buyGoldPaymentStatus);
      const isPaid = paymentStatus === "paid";
      const statusKey = (order.orderStatus || "pending").toLowerCase().replace(/ /g, "_");
      const [label, color, key] = fulfilmentMap[statusKey] || [order.orderStatus, "gray", "processing"];
      const unpaidLabel = paymentStatus === "failed" ? "Payment Failed" : "Payment Pending";

      let deliveryTo = "";
      try {
        const addr = JSON.parse(order.shippingAddress || "null");
        if (addr) deliveryTo = [addr.city, addr.pincode].filter(Boolean).join(", ");
      } catch {}

      let expectedDelivery = "";
      const baseDate = order.shippingDate || order.readyToShipDate;
      if (isPaid && baseDate) {
        const ed = new Date(baseDate);
        ed.setDate(ed.getDate() + 2);
        expectedDelivery = formatShort(ed);
      }

      const items = (itemsByOrderId[String(order.id)] || []).map((item) => {
        const product = productsById[String(item.productId)];
        const productName = product?.productName || "";
        const rawCategory = product?.category || "";
        const sku = product?.sku || "";
        const categoryKey = resolveCategoryKey(productName, sku, rawCategory);

        return {
          product_name: productName,
          productimg: product?.productimg || item.customizedProductImage || metalImg(order.metalType),
          category: productName || rawCategory || "",
          category_key: categoryKey,
          purity: order.caratType || item.goldType || "",
          weight: item.gold || "",
          wastage: item.wastage || "",
          quantity: item.quantity || "1",
          price: item.price || "",
          tax: item.tax || "0",
          other_charges: item.othercharges || "0",
          total: item.total || "",
          is_customized: !!item.customizedProductImage,
          sku,
        };
      });

      return {
        source: "product",
        order_type: "product",
        order_id: order.orderNumber || `ORD-${order.id}`,
        created: formatDate(order.created),
        created_raw: order.created,
        payment_status: paymentStatus,
        payment_status_label: isPaid ? "Paid" : paymentStatus === "failed" ? "Failed" : "Pending",
        order_status: isPaid ? order.orderStatus : unpaidLabel,
        status_label: isPaid ? label : unpaidLabel,
        status_key: isPaid ? key : paymentStatus,
        status_color: isPaid ? color : paymentStatus === "failed" ? "red" : "orange",
        payment_type:
          gatewayMap[String(order.paymentGatewayType)] || order.paymentGatewayType || order.paymentType || "UPI",
        metal_type: order.metalType || "",
        carat_type: order.caratType || "",
        gold_grams: order.gold || "0",
        amount: order.subTotal || "0",
        gst: String(order.tax || "0"),
        total: String(order.total || order.sumtotal || "0"),
        delivery_to: deliveryTo,
        expected_delivery: expectedDelivery,
        delivered_on: isPaid ? formatShort(order.deliveredDate) : "",
        cancelled_on: formatShort(order.cancelledDate),
        ordered_total: `Rs.${Number(order.total || order.sumtotal || 0).toLocaleString("en-IN")}`,
        actions: {
          show_view_order: true,
          show_receipt: isPaid,
          show_cancel_request: isPaid && !["delivered", "cancelled"].includes(statusKey),
          show_review: isPaid && statusKey === "delivered",
          show_order_again: statusKey === "cancelled" || paymentStatus === "failed",
          show_retry_payment: !isPaid,
        },
        order_items: items,
      };
    });

    // ---------- STEP 4: FILTER, SORT, PAGINATE ----------
    const matchesCategory = (o) => {
      if (!categoryFilter) return true;
      if (categoryFilter === "digital gold") return o.source === "digigold" || o.source === "chit";
      return o.order_items.some((i) => categoryMatches(i.category_key, categoryFilter));
    };

    const allOrders = [...normalizedDigi, ...normalizedChit, ...normalizedProduct]
      .filter((o) => {
        if (!o.order_items.length) return false;
        if (paymentFilter && o.payment_status !== paymentFilter) return false;
        if (statusFilter && o.status_key !== statusFilter) return false;
        if (hasRange) {
          const d = new Date(o.created_raw);
          if (!o.created_raw || isNaN(d)) return false;
          if (startDate && d < startDate) return false;
          if (endDate && d > endDate) return false;
        }
        return matchesCategory(o);
      })
      .sort((a, b) => new Date(b.created_raw) - new Date(a.created_raw));

    const totalPages = Math.ceil(allOrders.length / limit);
    const paginated = allOrders
      .slice(skip, skip + limit)
      .map(({ created_raw, ...order }) => order);

    return res.status(200).json({
      text: "Success",
      message: "Orders fetched successfully",
      data: {
        orders_data: paginated,
        pagination: {
          total: allOrders.length,
          per_page: limit,
          current_page: page,
          total_pages: totalPages,
          has_next_page: page < totalPages,
        },
      },
    });
  } catch (err) {
    console.error("[web-my-orders]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ============================================================
// GET LOGGED-IN USER DETAILS
// Table: amigo_users
// ============================================================
router.get("/web-user/profile", requireWebUserAuth, async (req, res) => {
  try {
    const userId = Number(req.user?.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Please log in again.",
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        fullName: true,
        customerId: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User profile fetched successfully.",
      data: {
        id: user.id,
        fullName: user.fullName || "",
        customerId: user.customerId || "",
      },
    });
  } catch (error) {
    console.error("GET WEB USER PROFILE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch user profile.",
    });
  }
});

router.post("/web-quick-savings", async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    // ── Validate ──────────────────────────────────────────────
    if (!user_id) {
      return res.status(200).json({ status: true, success: false, message: "User ID is required", maintenance: false });
    }
    const userId = Number(user_id);
    if (!Number.isInteger(userId)) {
      return res.status(200).json({ status: true, success: false, message: "Invalid user ID", maintenance: false });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        // ← 'source' intentionally omitted (not yet in DB)
      },
    });
    if (!user) {
      return res.status(200).json({ status: true, success: false, message: "User not found", maintenance: false });
    }
    if (String(user.status) !== "1") {
      return res.status(200).json({ status: true, success: false, message: "Account is disabled", maintenance: false });
    }

    // ── Parallel Fetch ────────────────────────────────────────
    const [mcxRates, purities, plans] = await Promise.all([
      getMcxRates(),

      prisma.purityType.findMany({
        where: { status: "active" },
        orderBy: { sortOrder: "asc" },
      }),

      prisma.plan.findMany({
        where: { planType: "standard", status: "published" },
        orderBy: { id: "asc" },
        select: {
          id: true,
          planName: true,
          metalType: true,
          planType: true,
          amountFrom: true,
          amountTo: true,
          weightFrom: true,
          weightTo: true,
          quickAmounts: true,
          quickWeights: true,
           popularAmounts: true,  // ✅ ADD
          subscriptionPeriodValue: true,
          subscriptionPeriodUnit: true,
          purities: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    const goldRate = Number(mcxRates?.gold?.["24K"] || 0);
    const silverRate = Number(mcxRates?.silver || 0);

    // ── Find first gold / silver standard plan ────────────────
    const goldPlan = plans.find((p) => String(p.metalType).toLowerCase() === "gold") || null;
    const silverPlan = plans.find((p) => String(p.metalType).toLowerCase() === "silver") || null;

    // ── Format Plan ───────────────────────────────────────────
    const formatPlan = (plan) => {
      if (!plan) return {};
      const metalType = String(plan.metalType || "").toLowerCase();
      const planMetals = buildPlanMetals(plan, purities, mcxRates);

      const quickWeights = Array.isArray(plan.quickWeights)
        ? plan.quickWeights.map(String).join(",")
        : String(plan.quickWeights || "");

      return {
        id: String(plan.id),
        plan_name: String(plan.planName || ""),
        plan_type: "quickly",
        sub_interval: String(plan.subscriptionPeriodValue || "0"),
        sub_interval_unit: String(plan.subscriptionPeriodUnit || "year"),
        subscription_period: String(plan.subscriptionPeriodValue || "1"),
        subscription_period_unit: String(plan.subscriptionPeriodUnit || "year"),
        currency: "₹",
        plan_amount_from: String(plan.amountFrom || "0"),
        plan_amount_to: String(plan.amountTo || "100"),
        plan_weight_from: String(plan.weightFrom || "0"),
        plan_weight_to: String(plan.weightTo || "0"),
        quick_amount: Array.isArray(plan.quickAmounts)
          ? plan.quickAmounts.map(String).join(",")
          : String(plan.quickAmounts || ""),
         popular: Array.isArray(plan.popularAmounts)   // ← ADD
      ? plan.popularAmounts.map(String).join(",")
      : String(plan.popularAmounts || ""),
        metal_type:
          metalType === "gold" ? "Gold" :
          metalType === "silver" ? "Silver" :
          String(plan.metalType || ""),
        quick_gold: metalType === "gold" ? quickWeights : undefined,
        quick_silver: metalType === "silver" ? quickWeights : undefined,
        ...(metalType === "gold" ? { gold_metals: planMetals } : {}),
        ...(metalType === "silver" ? { silver_metals: planMetals } : {}),
      };
    };

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Fetched successfully",
      maintenance: false,
      data: {
        gold_data: { gold_price: String(goldRate), gold_last_updated: "" },
        silver_data: { silver_price: String(silverRate), silver_last_updated: "" },
        gold_plan_data: formatPlan(goldPlan),
        silver_plan_data: formatPlan(silverPlan),
        lang_data: {
          quick_savings: "Quick Savings",
          view_summary: "View Summary",
          pay_now: "Pay Now",
          gold_price: "Gold Price",
        },
      },
    });
  } catch (err) {
    console.error("Quick Savings Error:", err);
    return res.status(500).json({ status: false, success: false, message: err.message, maintenance: false });
  }
});

router.post("/web-plan-list", requireWebUserAuth, async (req, res) => {
  try {
    console.log("[WEB-PLAN-LIST v3] handler hit");

    const { user_id } = req.body;

    // ── Validate User ─────────────────────────────────────────
    if (!user_id) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "User ID is required" });
    }
    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Invalid user ID" });
    }
    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "User not found" });
    }
    if (String(user.status) !== "1") {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Account is disabled" });
    }

    // ── Parallel Fetch ────────────────────────────────────────
    const [plans, purities, ratesRaw] = await Promise.all([
      prisma.plan.findMany({
        where: {
          status: "published",
          planType: { not: "standard" },
          metalType: { in: ["gold", "silver"] },
        },
        orderBy: { id: "asc" },
        select: {
          id: true,
          metalType: true,
          planType: true,
          planName: true,
          subscriptionPeriodValue: true,
          subscriptionPeriodUnit: true,
          sipFrequency: true,
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          popularAmounts: true,
          purities: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.purityType.findMany({
        where: { status: "active" },
        orderBy: { sortOrder: "asc" },
      }),

      getMcxRates().catch((err) => {
        console.error("[WEB-PLAN-LIST] Rate fetch failed:", err.message);
        return null;
      }),
    ]);

    console.log(
      "[WEB-PLAN-LIST] DB plans:",
      plans.map((p) => ({
        id: p.id,
        name: p.planName,
        metal: p.metalType,
        type: p.planType,
        freq: p.sipFrequency,
      }))
    );

    // ── Frequency helpers ─────────────────────────────────────
    // DB stores day / week / month. API returns daily / weekly / monthly.
    const normalizeFrequency = (value) => {
      const f = String(value || "").trim().toLowerCase();
      if (["day", "daily"].includes(f)) return "daily";
      if (["week", "weekly"].includes(f)) return "weekly";
      if (["month", "monthly"].includes(f)) return "monthly";
      return null;
    };

    const inferFrequencyFromName = (name) => {
      const n = String(name || "").toLowerCase();
      if (n.includes("daily")) return "daily";
      if (n.includes("weekly")) return "weekly";
      if (n.includes("monthly")) return "monthly";
      return null;
    };

    const resolveFrequency = (plan) =>
      normalizeFrequency(plan.sipFrequency) ||
      inferFrequencyFromName(plan.planName) ||
      "monthly";

    // ── Rates ─────────────────────────────────────────────────
    const rates = {
      boardRateGold: Number(ratesRaw?.gold?.["24K"] || 0),
      boardRateSilver: Number(ratesRaw?.silver || 0),
    };

    // ── Format Plan ───────────────────────────────────────────
    const formatPlan = (plan) => {
      const metalType = String(plan.metalType || "").trim().toLowerCase();
      const planMetals = buildPlanMetals(plan, purities, rates);

      return {
        id: String(plan.id),
        plan_name: String(plan.planName || ""),
        plan_type: String(plan.planType || "subscription"),
        sub_interval: String(plan.subscriptionPeriodValue || "1"),
        subscription_period: String(plan.subscriptionPeriodValue || "1"),
        sip_frequency: resolveFrequency(plan),
        currency: "₹",
        plan_amount_from: String(plan.amountFrom ?? "0"),
        plan_amount_to: String(plan.amountTo ?? "0"),
        quick_amount: Array.isArray(plan.quickAmounts)
          ? plan.quickAmounts.map((a) => Number(a)).join(",")
          : String(plan.quickAmounts || ""),
        popular: Array.isArray(plan.popularAmounts)
          ? plan.popularAmounts.map((a) => Number(a)).join(",")
          : String(plan.popularAmounts || ""),
        plan_gold_from: "0",
        plan_gold_to: "100",
        quick_gold: "",
        quick_silver: null,
        status: plan.status === "published" ? "1" : "0",
        created: plan.createdAt
          ? new Date(plan.createdAt).toISOString().replace("T", " ").substring(0, 19)
          : "",
        modified: plan.updatedAt
          ? new Date(plan.updatedAt).toISOString().replace("T", " ").substring(0, 19)
          : "",
        payment_plan_id: "",
        subscription_plan: "0",
        metal_type: metalType,
        ...(metalType === "gold" ? { gold_metals: planMetals } : {}),
        ...(metalType === "silver" ? { silver_metals: planMetals } : {}),
      };
    };

    // ── Split Gold / Silver ───────────────────────────────────
    const goldPlanData = plans
      .filter((p) => String(p.metalType).trim().toLowerCase() === "gold")
      .map(formatPlan);
    const silverPlanData = plans
      .filter((p) => String(p.metalType).trim().toLowerCase() === "silver")
      .map(formatPlan);

    console.log("[WEB-PLAN-LIST] Response summary:", {
      gold: goldPlanData.map((p) => ({ id: p.id, freq: p.sip_frequency })),
      silver: silverPlanData.map((p) => ({ id: p.id, freq: p.sip_frequency })),
    });

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Plan list fetched successfully",
      _v: "web-plan-list-v3",
      data: {
        gold_plan_data: goldPlanData,
        silver_plan_data: silverPlanData,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("[WEB-PLAN-LIST] Error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message || "Failed to fetch plans",
      maintenance: false,
    });
  }
});

// ============================================================
// HELPERS
// ============================================================

const clean = (v, max = 255) => String(v ?? "").trim().slice(0, max);

/**
 * Transforms database row to the exact schema expected by CheckoutPage
 */
const toClientAddress = (a) => {
  const pincodeStr = a.postalCode ? String(a.postalCode) : "";

  return {
    id: a.id,
    address_id: a.id,
    fullName: a.fullName || "",
    full_name: a.fullName || "",
    phone: a.phone || "",
    country: a.country || "India",
    state: a.state || "",
    district: a.city || a.district || "",
    locality: a.district || a.city || "",
    address: a.address1 || "",
    address_line: a.address1 || "",
    apartment: a.address2 || "",
    pincode: pincodeStr,
    postal_code: a.postalCode,
  };
};

// ============================================================
// POST /web-save-address
// ============================================================
router.post("/web-save-address", requireWebUserAuth, async (req, res) => {
  try {
    const tokenUserId = req.user?.id ?? req.user?.user_id;
    const userId = Number(tokenUserId);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        text: "Error",
        message: "Invalid or missing authenticated user ID",
        maintenance: false,
      });
    }

    // Support both camelCase and snake_case request bodies
    const fullName = clean(req.body.fullName || req.body.full_name, 200);
    const rawPhone = clean(req.body.phone, 20).replace(/\D/g, "");
    const phone =
      rawPhone.length > 10 && rawPhone.startsWith("91")
        ? rawPhone.slice(-10)
        : rawPhone.slice(0, 11);

    const address1 = clean(req.body.address || req.body.address_line, 255);
    const address2 = clean(req.body.apartment || req.body.landmark, 255);
    const locality = clean(req.body.locality || req.body.area, 200);
    const district = clean(req.body.district || req.body.city, 200);
    const state = clean(req.body.state, 200);
    const country = clean(req.body.country, 100) || "India";

    // Parse postalCode to an integer for Prisma (model: postalCode Int?)
    const rawPincode = clean(req.body.pincode || req.body.postal_code, 6).replace(/\D/g, "");
    const postalCodeInt = rawPincode ? parseInt(rawPincode, 10) : null;

    // Required fields validation
    if (!fullName || !phone || !address1 || !district || !state || !postalCodeInt) {
      return res.status(400).json({
        text: "Error",
        message: "Missing required address fields",
        maintenance: false,
      });
    }

    if (phone.length < 10) {
      return res.status(400).json({
        text: "Error",
        message: "Please enter a valid 10-digit mobile number",
        maintenance: false,
      });
    }

    const districtValue = locality || district;

    // Check if an identical active address already exists for this user
    const existing = await prisma.amigoShippingAddress.findFirst({
      where: {
        userId: userId,
        status: "1",
        fullName: fullName,
        phone: phone,
        address1: address1,
        address2: address2 || null,
        city: district,
        state: state,
        postalCode: postalCodeInt,
      },
    });

    if (existing) {
      return res.status(200).json({
        text: "Success",
        data: toClientAddress(existing),
      });
    }

    // Exact match with model AmigoShippingAddress
    const created = await prisma.amigoShippingAddress.create({
      data: {
        userId: userId,
        fullName: fullName,
        phone: phone,
        country: country,
        city: district,
        state: state,
        district: districtValue,
        address1: address1,
        address2: address2 || null,
        postalCode: postalCodeInt, // Passed as Int
        addressType: "Home",
        status: "1",
      },
    });

    return res.status(201).json({
      text: "Success",
      data: toClientAddress(created),
    });
  } catch (err) {
    console.error("web-save-address error:", err);

    return res.status(500).json({
      text: "Error",
      message: err?.message || "Unable to save delivery address. Please try again.",
      maintenance: false,
    });
  }
});

// ============================================================
// GET /web-addresses
// ============================================================
router.get("/web-addresses", requireWebUserAuth, async (req, res) => {
  try {
    const tokenUserId = req.user?.id ?? req.user?.user_id;
    const userId = Number(tokenUserId);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        text: "Error",
        message: "Invalid or missing authenticated user ID",
        maintenance: false,
      });
    }

    const rows = await prisma.amigoShippingAddress.findMany({
      where: {
        userId: userId,
        status: "1",
      },
      orderBy: {
        id: "desc",
      },
      take: 20,
    });

    return res.status(200).json({
      text: "Success",
      data: rows.map(toClientAddress),
    });
  } catch (err) {
    console.error("web-addresses error:", err);

    return res.status(500).json({
      text: "Error",
      message: "Unable to load addresses",
      maintenance: false,
    });
  }
});
// ---- POST /web-delete-address -------------------------------------
router.post("/web-delete-address", requireWebUserAuth, async (req, res) => {
  try {
    const tokenUserId = req.user?.id ?? req.user?.user_id;
    const userId = Number(tokenUserId);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        text: "Error",
        message: "Invalid or missing authenticated user ID",
        maintenance: false,
      });
    }

    const addressId = Number(req.body.address_id || req.body.id);

    if (!Number.isSafeInteger(addressId) || addressId <= 0) {
      return res.status(400).json({
        text: "Error",
        message: "Valid address ID is required",
        maintenance: false,
      });
    }

    // Verify address belongs to this authenticated user
    const target = await prisma.amigoShippingAddress.findFirst({
      where: {
        id: addressId,
        userId: userId,
        status: "1",
      },
    });

    if (!target) {
      return res.status(404).json({
        text: "Error",
        message: "Address not found or already deleted",
        maintenance: false,
      });
    }

    // Soft delete by updating status = "0"
    await prisma.amigoShippingAddress.update({
      where: { id: addressId },
      data: { status: "0" },
    });

    return res.status(200).json({
      text: "Success",
      message: "Address deleted successfully",
    });
  } catch (err) {
    console.error("web-delete-address error:", err);
    return res.status(500).json({
      text: "Error",
      message: "Unable to delete address. Please try again.",
      maintenance: false,
    });
  }
});

module.exports = router;

// router.post("/web-my-orders", requireWebUserAuth, async (req, res) => {
//   try {
//     const user_id = req.body.user_id || req.user?.id;
//     if (!user_id) {
//       return res.status(400).json({ text: "Error", message: "User ID is required" });
//     }

//     const page = Math.max(1, Number(req.body.page || 1));
//     const limit = Math.max(1, Number(req.body.limit || 10));
//     const skip = (page - 1) * limit;
//     const { order_type } = req.body;
//     const payment_status_filter = req.body.payment_status
//       ? String(req.body.payment_status).toLowerCase()
//       : null;

//     const userId = Number(user_id);

//     // DATE FILTER
//     let fromDate = req.body.from_date || req.body.start_date || null;
//     let toDate = req.body.to_date || req.body.end_date || null;
//     const dateFilter = req.body.date_filter ? String(req.body.date_filter).toLowerCase() : null;

//     const today = new Date();
//     today.setHours(0, 0, 0, 0);

//     if (dateFilter) {
//       if (dateFilter === "today") {
//         fromDate = toDate = today.toISOString().split("T")[0];
//       } else if (dateFilter === "yesterday") {
//         const y = new Date(today); y.setDate(y.getDate() - 1);
//         fromDate = toDate = y.toISOString().split("T")[0];
//       } else if (dateFilter === "last_7_days" || dateFilter === "last_7") {
//         const s = new Date(today); s.setDate(s.getDate() - 6);
//         fromDate = s.toISOString().split("T")[0];
//         toDate = today.toISOString().split("T")[0];
//       } else if (dateFilter === "this_month") {
//         fromDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
//         toDate = today.toISOString().split("T")[0];
//       } else if (dateFilter === "last_month") {
//         const firstThis = new Date(today.getFullYear(), today.getMonth(), 1);
//         const firstLast = new Date(today.getFullYear(), today.getMonth() - 1, 1);
//         const lastLast = new Date(firstThis); lastLast.setDate(lastLast.getDate() - 1);
//         fromDate = firstLast.toISOString().split("T")[0];
//         toDate = lastLast.toISOString().split("T")[0];
//       }
//     }

//     let startDate = null, endDate = null;
//     if (fromDate) { startDate = new Date(fromDate); startDate.setHours(0, 0, 0, 0); }
//     if (toDate) { endDate = new Date(toDate); endDate.setHours(23, 59, 59, 999); }
//     if (startDate && !endDate) endDate = new Date();

//     // STEP 1 - Fetch all three order types
//     const [digiOrders, chitOrders, productOrders] = await Promise.all([
//       (!order_type || order_type === "digigold")
//         ? prisma.digigoldOrder.findMany({
//             where: {
//               userId,
//               paymentStatus: { in: ["paid", "success"] },
//               ...(startDate || endDate ? {
//                 orderDate: {
//                   ...(startDate ? { gte: startDate } : {}),
//                   ...(endDate ? { lte: endDate } : {}),
//                 },
//               } : {}),
//             },
//             orderBy: { orderDate: "desc" },
//           })
//         : Promise.resolve([]),

//       (!order_type || order_type === "chit")
//         ? prisma.amigoChitOrder.findMany({
//             where: {
//               userId,
//               ...(startDate || endDate ? {
//                 createdAt: {
//                   ...(startDate ? { gte: startDate } : {}),
//                   ...(endDate ? { lte: endDate } : {}),
//                 },
//               } : {}),
//             },
//             orderBy: { createdAt: "desc" },
//             include: {
//               transactions: { orderBy: { paidDate: "asc" } },
//             },
//           })
//         : Promise.resolve([]),

//       (!order_type || order_type === "product")
//         ? prisma.amigoOrders.findMany({
//             where: { userId },
//             orderBy: { created: "desc" },
//           })
//         : Promise.resolve([]),
//     ]);

//     // STEP 2 - Product images from BILLING API + snapshot
//     let productsById = {};

//     if (productOrders.length) {
//       const productOrderIds = productOrders
//         .map((o) => o.id)
//         .filter((id) => id != null)
//         .map(String);

//       const allItems = await prisma.amigoOrderItems.findMany({
//         where: { orderId: { in: productOrderIds } },
//       });

//       const missingIds = [];
//       for (const item of allItems) {
//         let snap = {};
//         try { snap = item.data ? JSON.parse(item.data) : {}; } catch {}
//         if (snap.productImage) {
//           productsById[String(item.productId)] = {
//             productName: snap.productName || "",
//             productimg: snap.productImage,
//             category: snap.category || "",
//             sku: snap.sku || "",
//           };
//         } else {
//           missingIds.push(String(item.productId));
//         }
//       }

//       const uniqueMissing = [...new Set(missingIds.filter(Boolean))];

//       if (uniqueMissing.length) {
//         try {
//           const listRes = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-list", {
//             method: "POST",
//             headers: { "Content-Type": "application/json" },
//             body: JSON.stringify({}),
//           });
//           const listJson = await listRes.json();
//           const list = listJson.data || [];
//           for (const p of list) {
//             if (uniqueMissing.includes(String(p.pro_id))) {
//               productsById[String(p.pro_id)] = {
//                 productName: p.pro_model_name || p.pro_name || "",
//                 productimg: p.pro_image || "",
//                 category: p.pro_category_name || "",
//                 sku: p.pro_slug || "",
//               };
//             }
//           }
//         } catch (e) {
//           console.error("[web-my-orders] billing list failed", e);
//         }

//         const stillMissing = uniqueMissing.filter((id) => !productsById[id]);
//         if (stillMissing.length) {
//           const details = await Promise.allSettled(
//             stillMissing.map(async (pro_id) => {
//               const r = await fetch("https://dhanbill.dhandigigold.com/api/?url=ecommerce-product-details", {
//                 method: "POST",
//                 headers: { "Content-Type": "application/json" },
//                 body: JSON.stringify({ pro_id }),
//               });
//               const j = await r.json();
//               return j.data;
//             })
//           );
//           for (const d of details) {
//             if (d.status === "fulfilled" && d.value?.pro_id) {
//               const p = d.value;
//               productsById[String(p.pro_id)] = {
//                 productName: p.pro_name || p.pro_slug || "",
//                 productimg: p.pro_image || p.pro_screenshots?.[0] || "",
//                 category: p.pro_details?.pro_jewellery_type || "",
//                 sku: p.pro_sku || "",
//               };
//             }
//           }
//         }
//       }

//       const itemsByOrderId = {};
//       for (const item of allItems) {
//         if (!itemsByOrderId[item.orderId]) itemsByOrderId[item.orderId] = [];
//         itemsByOrderId[item.orderId].push(item);
//       }
//       productOrders.forEach((o) => {
//         o._items = itemsByOrderId[String(o.id)] || itemsByOrderId[o.id] || [];
//       });
//     }

//     // STEP 3 - Normalize
//     const formatDate = (dt) => {
//       if (!dt) return "";
//       const d = new Date(dt);
//       const day = String(d.getDate()).padStart(2, "0");
//       const month = String(d.getMonth() + 1).padStart(2, "0");
//       const year = d.getFullYear();
//       const h = d.getHours();
//       const mins = String(d.getMinutes()).padStart(2, "0");
//       const ampm = h >= 12 ? "pm" : "am";
//       const h12 = h % 12 || 12;
//       return `${day}-${month}-${year} / ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
//     };

//     const formatShort = (dt) =>
//       dt
//         ? new Date(dt).toLocaleDateString("en-US", {
//             day: "numeric",
//             month: "short",
//             year: "numeric",
//           })
//         : "";

//     const normalizePaymentStatus = (value) => {
//       const v = String(value || "").trim().toLowerCase();
//       if (["paid", "success", "completed", "captured"].includes(v)) return "paid";
//       if (["failed", "failure", "cancelled", "canceled", "declined"].includes(v)) return "failed";
//       return "pending";
//     };

//     const goldImg = "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
//     const silverImg = "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png";
//     const gatewayMap = { "1": "UPI", "2": "CCAvenue", "3": "【entity-PhonePe¦canonical_name=PhonePe】", "4": "【entity-Razorpay¦canonical_name=Razorpay】" };

//     const normalizedDigi = digiOrders.map((order) => {
//       const isSilver = order.metalType?.toLowerCase() === "silver";
//       const isSip = order.orderType === "sip";
//       const img = isSilver ? silverImg : goldImg;
//       const name = isSip
//         ? isSilver ? "SIP Silver" : "SIP Gold"
//         : order.orderType === "sell"
//           ? isSilver ? "Sell Silver" : "Sell Gold"
//           : order.orderType === "buy"
//             ? isSilver ? "Buy Silver" : "Buy Gold"
//             : isSilver ? "Save Silver" : "Save Gold";
//       const isPaid = order.paymentStatus === "paid" || order.paymentStatus === "success";
//       return {
//         source: "digigold",
//         order_type: order.orderType,
//         order_id: order.orderNo,
//         created: formatDate(order.orderDate),
//         created_raw: order.orderDate,
//         payment_status: isPaid ? "paid" : normalizePaymentStatus(order.paymentStatus),
//         payment_status_label: isPaid ? "Paid" : "Pending",
//         order_status: isPaid ? "Completed" : order.orderStatus,
//         status_label: isPaid ? "Completed" : order.orderStatus,
//         status_color: "green",
//         payment_type: order.paymentType || order.gatewayName || "UPI",
//         metal_type: order.metalType,
//         carat_type: order.caratType || "",
//         gold_grams: order.goldGrams?.toString() || "0",
//         amount: order.amount?.toString() || "0",
//         gst: order.gst?.toString() || "0",
//         total: order.totalAmount?.toString() || order.amount?.toString() || "0",
//         ...(isSip && {
//           sip_installment: `${order.sipInstallmentNo || 1}/${order.sipTotalInstallments || ""}`,
//           sip_frequency: order.sipFrequency,
//           sip_next_due_date: order.sipNextDueDate
//             ? new Date(order.sipNextDueDate).toISOString().split("T")[0]
//             : null,
//           sip_subscription_id: order.sipSubscriptionDbId,
//         }),
//         order_items: [
//           {
//             product_name: name,
//             productimg: img,
//             gold: order.goldGrams?.toString() || "0",
//             price: order.amount?.toString() || "0",
//             quantity: "1",
//             tax: order.gst?.toString() || "0",
//             total: order.totalAmount?.toString() || "0",
//             carat_type: order.caratType || "",
//           },
//         ],
//       };
//     });

//     const normalizedChit = chitOrders.map((order) => {
//       const paidTxns = (order.transactions || []).filter((t) => t.paidDate);
//       const lastTxn = paidTxns[paidTxns.length - 1];
//       const nextTxn = (order.transactions || []).find((t) => !t.paidDate);
//       const lastPaidDate = lastTxn ? formatShort(lastTxn.paidDate) : "";
//       const nextDueDate = nextTxn ? formatShort(nextTxn.dueDate) : "";
//       const statusLabel =
//         order.status === "1" ? "Active"
//         : order.status === "2" ? "Completed"
//         : order.status === "3" ? "Lapsed"
//         : "Active";
//       return {
//         source: "chit",
//         order_type: "chit",
//         order_id: order.passbookNumber || `CHIT-${order.id}`,
//         created: formatDate(order.createdAt),
//         created_raw: order.createdAt,
//         payment_status: lastTxn ? "paid" : "pending",
//         payment_status_label: lastTxn ? "Paid" : "Pending",
//         order_status: statusLabel,
//         status_label: statusLabel,
//         status_color: order.status === "2" ? "green" : order.status === "3" ? "red" : "blue",
//         payment_type: order.paymentMethod || "",
//         metal_type: order.metalType,
//         carat_type: "",
//         gold_grams: order.weight?.toString() || "0",
//         amount: order.instalmentAmount?.toString() || "0",
//         gst: "0",
//         total: order.totalPayable?.toString() || "0",
//         chit_scheme_id: order.schemeId,
//         chit_instalment_amount: order.instalmentAmount?.toString() || "0",
//         chit_total_payable: order.totalPayable?.toString() || "0",
//         chit_last_paid_date: lastPaidDate,
//         chit_next_due_date: nextDueDate,
//         order_items: [
//           {
//             product_name: `Chit Plan - ${order.metalType?.toUpperCase() || "Gold"}`,
//             productimg: order.metalType?.toLowerCase() === "silver" ? silverImg : goldImg,
//             gold: order.weight?.toString() || "0",
//             price: order.instalmentAmount?.toString() || "0",
//             quantity: "1",
//             tax: "0",
//             total: order.totalPayable?.toString() || "0",
//             carat_type: "",
//           },
//         ],
//       };
//     });

//     const productStatusMap = {
//       pending: { label: "Your Order Is Being Prepared", color: "orange" },
//       processing: { label: "Your Order Is Being Prepared", color: "orange" },
//       ready_to_ship: { label: "Your Order Is Being Prepared", color: "orange" },
//       shipped: { label: "Your Order Is On The Way", color: "blue" },
//       on_the_way: { label: "Your Order Is On The Way", color: "blue" },
//       delivered: { label: "Your Item Has Been Delivered.", color: "green" },
//       cancelled: { label: "Your Item Has Been Cancelled.", color: "red" },
//       cancel_requested: { label: "Cancellation Requested", color: "orange" },
//     };

//     const normalizedProduct = productOrders
//       .map((order) => {
//         const paymentStatus = normalizePaymentStatus(order.buyGoldPaymentStatus);
//         const statusKey = (order.orderStatus || "pending").toLowerCase().replace(/ /g, "_");
//         const fulfilment = productStatusMap[statusKey] || { label: order.orderStatus, color: "gray" };
//         let orderStatus, statusLabel, statusColor, paymentStatusLabel;
//         if (paymentStatus === "failed") {
//           orderStatus = "Payment Failed"; statusLabel = "Payment Failed"; statusColor = "red"; paymentStatusLabel = "Failed";
//         } else if (paymentStatus === "pending") {
//           orderStatus = "Payment Pending"; statusLabel = "Payment Pending"; statusColor = "orange"; paymentStatusLabel = "Pending";
//         } else {
//           orderStatus = order.orderStatus; statusLabel = fulfilment.label; statusColor = fulfilment.color; paymentStatusLabel = "Paid";
//         }
//         const isPaid = paymentStatus === "paid";
//         let deliveryTo = "";
//         try {
//           const addr = order.shippingAddress ? JSON.parse(order.shippingAddress) : null;
//           if (addr) deliveryTo = [addr.city, addr.pincode].filter(Boolean).join(", ");
//         } catch {}
//         let expectedDelivery = "";
//         const baseDate = order.shippingDate || order.readyToShipDate;
//         if (isPaid && baseDate) {
//           const ed = new Date(baseDate);
//           ed.setDate(ed.getDate() + 2);
//           expectedDelivery = formatShort(ed);
//         }
//         const items = (order._items || []).map((item) => {
//           const product = productsById[String(item.productId)] || null;
//           let productImg = product?.productimg || item.customizedProductImage || "";
//           if (!productImg) {
//             productImg = order.metalType?.toLowerCase() === "silver" ? silverImg : goldImg;
//           }
//           return {
//             product_name: product?.productName || "",
//             productimg: productImg,
//             category: product?.category || "",
//             purity: order.caratType || item.goldType || "",
//             weight: item.gold || "",
//             wastage: item.wastage || "",
//             quantity: item.quantity || "1",
//             price: item.price || "",
//             tax: item.tax || "0",
//             other_charges: item.othercharges || "0",
//             total: item.total || "",
//             is_customized: !!item.customizedProductImage,
//             sku: product?.sku || "",
//           };
//         });
//         return {
//           source: "product",
//           order_type: "product",
//           order_id: order.orderNumber || `ORD-${order.id}`,
//           created: formatDate(order.created),
//           created_raw: order.created,
//           payment_status: paymentStatus,
//           payment_status_label: paymentStatusLabel,
//           order_status: orderStatus,
//           status_label: statusLabel,
//           status_color: statusColor,
//           payment_type: gatewayMap[String(order.paymentGatewayType)] || order.paymentGatewayType || order.paymentType || "UPI",
//           metal_type: order.metalType || "",
//           carat_type: order.caratType || "",
//           gold_grams: order.gold || "0",
//           amount: order.subTotal || "0",
//           gst: String(order.tax || "0"),
//           total: String(order.total || order.sumtotal || "0"),
//           delivery_to: deliveryTo,
//           expected_delivery: expectedDelivery,
//           delivered_on: isPaid ? formatShort(order.deliveredDate) : "",
//           cancelled_on: formatShort(order.cancelledDate),
//           ordered_total: `Rs.${Number(order.total || order.sumtotal || 0).toLocaleString("en-IN")}`,
//           actions: {
//             show_view_order: true,
//             show_receipt: isPaid,
//             show_cancel_request: isPaid && !["delivered", "cancelled"].includes(statusKey),
//             show_review: isPaid && statusKey === "delivered",
//             show_order_again: statusKey === "cancelled" || paymentStatus === "failed",
//             show_retry_payment: paymentStatus === "failed" || paymentStatus === "pending",
//           },
//           order_items: items,
//         };
//       })
//       .filter((o) => !payment_status_filter || o.payment_status === payment_status_filter);

//     // STEP 4 - Merge, filter, sort, paginate
//     let allOrders = [...normalizedDigi, ...normalizedChit, ...normalizedProduct];
//     if (payment_status_filter) {
//       allOrders = allOrders.filter((o) => o.payment_status === payment_status_filter);
//     }
//     if (startDate || endDate) {
//       allOrders = allOrders.filter((o) => {
//         const d = new Date(o.created_raw);
//         if (isNaN(d)) return true;
//         if (startDate && d < startDate) return false;
//         if (endDate && d > endDate) return false;
//         return true;
//       });
//     }
//     allOrders.sort((a, b) => new Date(b.created_raw) - new Date(a.created_raw));
//     allOrders.forEach((o) => delete o.created_raw);

//     const totalCount = allOrders.length;
//     const totalPages = Math.ceil(totalCount / limit);
//     const paginated = allOrders.slice(skip, skip + limit);
//     const hasNextPage = page < totalPages;

//     return res.status(200).json({
//       text: "Success",
//       message: "Orders fetched successfully",
//       data: {
//         orders_data: paginated,
//         pagination: {
//           total: totalCount,
//           per_page: limit,
//           current_page: page,
//           total_pages: totalPages,
//           has_next_page: hasNextPage,
//         },
//       },
//     });
//   } catch (err) {
//     console.error("[web-my-orders]", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });