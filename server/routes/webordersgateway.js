// const express = require("express");
// const router = express.Router();
// const prisma = require("../prisma");
// const { getMcxRates } = require("../utils/mcxRates");
// const crypto = require("crypto");
// const axios = require("axios");
// const path = require("path");
// const { requireWebUserAuth } = require("../middleware/webAuth")
// const { createUserActivity } = require("../utils/userActivity");
// const { sendNotification, normalizeMobile } = require("../utils/otpService2");
// const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");
// const { applyPendingWalletDeduction } = require("../utils/applyPendingWalletDeduction");
// const { getWalletTotals, addBonusCash, GRAMS_FILTER, BONUS_TYPES } = require("../utils/walletBalance");
// const { buildInvoiceUrl, invoiceDownloadHandler } = require("../utils/invoiceDownload");
// const { getTestAccountPaymentPermissions, isTestGatewayAllowed } = require("../utils/testAccountPaymentPermissions");
// const {
//   StandardCheckoutClient,
//   Env,
//   CreateSdkOrderRequest,
// } = require("@phonepe-pg/pg-sdk-node");
// const { StandardCheckoutPayRequest } = require("pg-sdk-node");
// const BASE = "https://www.dhandigi.dhandigigold.com";
// const getAuthUserId = (req) =>
//   Number(req.webUser?.id ?? req.user?.id ?? req.userId ?? 0) || null;

// const SITE_URL = String(process.env.SITE_URL || "https://dhandigigold.com")
//   .trim()
//   .replace(/\/+$/, "");

// // ── Helper: check if payment is allowed right now ─────────────
// async function checkPaymentWindow(prisma) {
//   const settings = await prisma.amigoAdminSetting.findFirst({
//     select: {
//       mode: true,
//       maintenanceFromTime: true,
//       maintenanceToTime: true,
//       alertContent: true,
//     },
//   });

//   if (!settings || settings.mode === "LIVE") {
//     return { allowed: true };
//   }

//   if (settings.mode === "CUSTOM") {
//     const now = new Date();

//     const from = settings.maintenanceFromTime;
//     const to = settings.maintenanceToTime;

//     if (!from || !to) {
//       return {
//         allowed: false,
//         message:
//           settings.alertContent || "Payments are not available right now.",
//       };
//     }

//     // Parse whether from/to are Date objects or "HH:MM" / "HH:MM:SS" strings
//     const toMinutes = (val) => {
//       if (val instanceof Date) return val.getHours() * 60 + val.getMinutes();
//       if (typeof val === "string") {
//         const [h, m] = val.split(":").map(Number);
//         return h * 60 + (m || 0);
//       }
//       return 0;
//     };

//     const nowMinutes = now.getHours() * 60 + now.getMinutes();
//     const fromMinutes = toMinutes(from);
//     const endMinutes = toMinutes(to);

//     const withinWindow =
//       fromMinutes <= endMinutes
//         ? nowMinutes >= fromMinutes && nowMinutes <= endMinutes
//         : nowMinutes >= fromMinutes || nowMinutes <= endMinutes;

//     if (!withinWindow) {
//       return {
//         allowed: false,
//         message:
//           settings.alertContent ||
//           "Payments are only allowed between the configured hours.",
//       };
//     }
//   }
//   return { allowed: true };
// }

// async function checkKycRequirement(
//   prisma,
//   { userId, restrictionType, orderAmount },
// ) {
//   const settings = await prisma.amigoKycSettings.findUnique({
//     where: { type: restrictionType },
//   });

//   // No settings row, or KYC switched off -> nothing to enforce
//   if (!settings || Number(settings.kycMandatory) !== 1) {
//     return { allowed: true };
//   }

//   // Only enforce when the order is above the minimum amount
//   if (Number(orderAmount) <= Number(settings.minimumAmount)) {
//     return { allowed: true };
//   }

//   // ASSUMPTION: replace with your real user/KYC model and field names
//   const kyc = await prisma.userKyc.findFirst({
//     where: { userId: Number(userId) },
//     select: { aadhaarVerified: true, panVerified: true, bankVerified: true },
//   });

//   const missing = [];
//   if (settings.aadhaarMandatory && !kyc?.aadhaarVerified)
//     missing.push("Aadhaar");
//   if (settings.panMandatory && !kyc?.panVerified) missing.push("PAN");
//   if (settings.bankMandatory && !kyc?.bankVerified) missing.push("Bank");

//   if (missing.length) {
//     return {
//       allowed: false,
//       missing,
//       message: `Please complete ${missing.join(", ")} verification to invest above ₹${Number(settings.minimumAmount)}`,
//     };
//   }
//   return { allowed: true };
// }

// function normalizeLang(input) {
//   let code = String(input || "en")
//     .toLowerCase()
//     .split(",")[0]
//     .split(";")[0]
//     .split("-")[0]
//     .trim();

//   code = LANG_ALIASES[code] || code;
//   return SUPPORTED_LANGS.includes(code) ? code : "en";
// }

// // ── Language JSON loader ──────────────────────────────────────
// const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
// const LANG_ALIASES = { ka: "kn", ma: "ml" };

// const langTranslations = {};

// function t(key, lang = "en") {
//   const code = normalizeLang(lang);
//   const dict = langTranslations[code] || langTranslations["en"] || {};
//   return dict[key] ?? langTranslations["en"]?.[key] ?? key;
// }

// function tf(key, lang = "en", vars = {}) {
//   let text = t(key, lang);
//   for (const [k, v] of Object.entries(vars)) {
//     text = text.split(`{${k}}`).join(String(v));
//   }
//   return text;
// }

// for (const lang of SUPPORTED_LANGS) {
//   const oldCode = Object.keys(LANG_ALIASES).find((k) => LANG_ALIASES[k] === lang);
//   const candidates = [lang, oldCode].filter(Boolean);

//   langTranslations[lang] = {};
//   for (const name of candidates) {
//     const filePath = path.join(__dirname, "../lang/translation", `${name}.json`);
//     try {
//       langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
//       break;
//     } catch (e) { }
//   }
//   if (!Object.keys(langTranslations[lang]).length) {
//     console.warn(`[i18n] Missing or invalid: ${lang}.json`);
//   }
// }

// // async function initiatePayment({
// //   gateway,
// //   order,
// //   userId,
// //   callbackPath,
// //   orderId,
// //   amount,
// //   extraParams = {},
// // }) {
// //   console.log("[initiatePayment] gateway received:", gateway); // ← add this
// //   const gatewayLower = (gateway || "").toLowerCase();
// //   const paymentMethod = getPaymentMethod(gateway);

// //   console.log("[initiatePayment] paymentMethod resolved:", paymentMethod); // ← add this

// //   // ── PhonePe ───────────────────────────────────────────
// //   if (paymentMethod === 3) {
// //     const { client, merchantId, isProduction } = await getPhonePeClient();
// //     const amountInPaise = Math.round(Number(amount) * 100);
// //     const redirectUrl = `${BASE}/api/app-phonepe-redirect`;

// //     const request = CreateSdkOrderRequest.StandardCheckoutBuilder()
// //       .merchantOrderId(orderId)
// //       .amount(amountInPaise)
// //       .redirectUrl(redirectUrl)
// //       .disablePaymentRetry(false)
// //       .build();

// //     const response = await client.createSdkOrder(request);

// //     if (!response.token) {
// //       throw new Error(
// //         "PhonePe createSdkOrder returned no token: " + JSON.stringify(response),
// //       );
// //     }

// //     return {
// //       gateway: "PhonePe",
// //       payment_method: 3,
// //       phonepe_payload_data: {
// //         orderId: response.orderId,
// //         merchantId,
// //         token: response.token,
// //         paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
// //         expireAt: response.expireAt,
// //         payment_url: `${BASE}/api/app-phonepe-redirect?order_id=${orderId}`,
// //       },
// //       payload_data: {},
// //       sdkpayload: {},
// //     };
// //   } else if (paymentMethod === 2) {
// //     const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

// //     // ── One payload, exactly as in the doc ──
// //     const amountStr = Number(amount).toFixed(2); // "4.00"
// //     const ccPlain = JSON.stringify({
// //       amount: "__AMOUNT__",
// //       callbackUrl: callbackPath
// //         ? `${CC_BASE}/api${callbackPath}`
// //         : `${CC_BASE}/api/ccavenue-buy-response`,
// //       orderId: String(orderId),
// //       regId: Number(merchantId),
// //       currency: "INR",
// //       tId: "",
// //       subAccountId: "",
// //       merchantParam1: String(userId),
// //       merchantParam2: String(orderId),
// //       merchantParam3: "",
// //       merchantParam4: "",
// //       merchantParam5: "",
// //       billingName: extraParams.billing_name || "",
// //       billingAddress: extraParams.billing_address || "",
// //       billingCity: extraParams.billing_city || "",
// //       billingState: extraParams.billing_state || "",
// //       billingZip: extraParams.billing_zip || "",
// //       billingCountry: extraParams.billing_country || "India",
// //       billingTel: String(extraParams.billing_tel || ""),
// //       billingEmail: extraParams.billing_email || "",
// //     }).replace('"__AMOUNT__"', amountStr); // numeric 4.00, like the doc sample

// //     const encRequest = ccEncrypt(ccPlain, workingKey);
// //     const sdkEncRequest = encRequest; // same encrypted payload for both flows

// //     const paymentUrl =
// //       "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction";

// //     const formHtml = `
// //   <html>
// //     <head>
// //       <title>Processing Payment...</title>
// //       <style>
// //         body { font-family: Arial, sans-serif; display: flex; justify-content: center;
// //                align-items: center; height: 100vh; margin: 0; background: #f5f5f5; }
// //         .loader { text-align: center; }
// //         .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3;
// //                    border-top: 4px solid #3498db; border-radius: 50%;
// //                    animation: spin 1s linear infinite; margin: 0 auto 16px; }
// //         @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
// //         p { color: #666; font-size: 14px; }
// //       </style>
// //     </head>
// //     <body>
// //       <div class="loader">
// //         <div class="spinner"></div>
// //         <p>Redirecting to payment gateway...</p>
// //       </div>
// //       <form id="nonseamless" method="post" name="redirect" action="${paymentUrl}">
// //         <input type="hidden" name="encRequest" value="${encRequest}">
// //         <input type="hidden" name="access_code" value="${accessCode}">
// //       </form>
// //       <script>document.getElementById("nonseamless").submit();</script>
// //     </body>
// //   </html>`;

// //     const paymentEnvironment =
// //       process.env.NODE_ENV === "production" ? "production" : "sandbox";

// //     return {
// //       gateway: "CCAvenue",
// //       payment_method: 2,
// //       payload_data: {
// //         status: true,
// //         status_message: "Payment request created",
// //         order_id: orderId,
// //         payment_url: `${CC_BASE}/api/ccavenue-initiate?order_id=${orderId}`,
// //         paymentEnvironment,
// //       },
// //       phonepe_payload_data: {},
// //       sdkpayload: {
// //         accessCode,
// //         encRequest: sdkEncRequest,
// //         paymentEnvironment,
// //         encryptionMode: "aes128",
// //       },
// //       _formHtml: formHtml,
// //       _orderId: orderId,
// //     };
// //   }
// //   return {
// //     payment_method: paymentMethod,
// //     payload_data: {},
// //     phonepe_payload_data: {},
// //     sdkpayload: {},
// //   };
// // }
// async function getCCavenueKeys() {
//   const gateway = await prisma.amigoPaygateway.findFirst({
//     where: {
//       gatewayName: { contains: "avenue", mode: "insensitive" }, // ← matches "CC Avenue"
//     },
//   });
//   if (!gateway) throw new Error("CCAvenue gateway not configured");

//   const keys = {};
//   gateway.keyName.forEach((name, i) => {
//     keys[name.trim()] = String(gateway.keyValue[i] ?? "");
//   });

//   const accessCode = (keys["Access_Code"] || "").trim();
//   const workingKey = (keys["Working_Key"] || "").trim();
//   const merchantId = (keys["Merchant_ID"] || "").trim();

//   console.log("[CCAvenue keys]", {
//     merchantId,
//     accessCode,
//     workingKeyLen: workingKey.length,
//     workingKeyPreview: workingKey.slice(0, 4) + "****",
//     env: process.env.NODE_ENV,
//   });
//   if (!accessCode || !workingKey || !merchantId) {
//     throw new Error(
//       "CCAvenue keys missing (need Access_Code, Working_Key, Merchant_ID)",
//     );
//   }
//   return { accessCode, workingKey, merchantId };
// }

// function ccEncrypt(plainText, workingKey) {
//   const key = crypto.createHash("md5").update(workingKey).digest(); // Buffer, 16 bytes
//   const iv = Buffer.from([
//     0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b,
//     0x0c, 0x0d, 0x0e, 0x0f,
//   ]);
//   const cipher = crypto.createCipheriv("aes-128-cbc", key, iv);
//   let encoded = cipher.update(plainText, "utf8", "hex");
//   encoded += cipher.final("hex");
//   return encoded;
// }

// const normalizeShippingPayload = (input, user) => {
//   if (!input) return null;

//   if (typeof input === "string") {
//     const text = input.trim();
//     if (!text) return null;
//     const pin = text.match(/\b\d{6}\b/);
//     return {
//       id: null,
//       name: user?.fullName ?? "",
//       phone: user?.phoneNumber ?? "",
//       address: text,
//       city: "",
//       state: "",
//       pincode: pin ? pin[0] : "",
//       country: "India",
//     };
//   }

//   if (typeof input === "object" && !Array.isArray(input)) {
//     const address =
//       input.address ||
//       [input.address1, input.address2].filter(Boolean).join(", ") ||
//       "";
//     if (!String(address).trim()) return null;
//     return {
//       id: input.id ?? null,
//       name: input.name ?? input.full_name ?? input.fullName ?? user?.fullName ?? "",
//       phone: input.phone ?? user?.phoneNumber ?? "",
//       address: String(address).trim(),
//       city: input.city ?? "",
//       state: input.state ?? "",
//       pincode: String(input.pincode ?? input.postal_code ?? input.postalCode ?? ""),
//       country: input.country ?? "India",
//     };
//   }

//   return null;
// };

// async function giveSaveReferralBonuses({ userId, order }) {
//   const given = [];

//   const settings = await prisma.amigoReferralSettings.findUnique({
//     where: { id: 1 },
//   });
//   if (!settings || String(settings.saveBonusEnabled) !== "1") return given;

//   // optional date range
//   if (String(settings.dateRangeEnabled) === "1") {
//     const now = new Date();
//     if (
//       (settings.startDate && now < new Date(settings.startDate)) ||
//       (settings.endDate && now > new Date(settings.endDate))
//     )
//       return given;
//   }

//   // minimum save amount
//   if (Number(order.totalAmount || 0) < Number(settings.minSaveAmount || 0))
//     return given;

//   // does this customer have a referrer?
//   const customer = await prisma.amigoUsers.findUnique({
//     where: { id: Number(userId) },
//     select: { referBy: true },
//   });
//   if (!customer?.referBy) return given;

//   // never pay the same order twice
//   const already = await prisma.digiWalletTransaction.findFirst({
//     where: { refOrderId: order.id, txnType: "referral_bonus" },
//   });
//   if (already) return given;

//   // claim_save_bonus: "everytime" or first order only
//   if (settings.claimSaveBonus !== "everytime") {
//     const prior = await prisma.digiWalletTransaction.findFirst({
//       where: {
//         txnType: "referral_bonus",
//         orderType: { in: ["save", "sip"] },
//         notes: { contains: `customer ${userId} ` },
//       },
//     });
//     if (prior) return given;
//   }

//   const levels = parseLevels(settings.saveLevels);
//   const isPercent = settings.saveBonusType === "percent";
//   const baseAmount = Number(order.amount || 0);

//   const visited = new Set([Number(userId)]);
//   let currentId = customer.referBy;

//   for (const lvl of levels) {
//     if (!currentId || visited.has(currentId)) break;
//     visited.add(currentId);

//     // flat -> level value is the amount, percent -> % of order base amount
//     const amount = isPercent ? (baseAmount * lvl.value) / 100 : lvl.value;

//     if (amount > 0) {
//       try {
//         await creditWalletBonus({
//           userId: currentId,
//           amount,
//           txnType: "referral_bonus",
//           orderType: order.orderType, // "save" or "sip"
//           referBy: customer.referBy,
//           refOrderId: order.id,
//           notes: `Level ${lvl.level} save referral bonus - customer ${userId} order ${order.orderNo}`,
//         });
//         given.push({ userId: currentId, level: lvl.level, amount });
//         console.log(
//           `[SAVE REF BONUS] L${lvl.level}: user ${currentId} credited ₹${amount}`,
//         );
//       } catch (err) {
//         console.error(`[SAVE REF BONUS ERROR] level ${lvl.level}`, err);
//       }
//     }

//     const next = await prisma.amigoUsers.findUnique({
//       where: { id: currentId },
//       select: { referBy: true },
//     });
//     currentId = next?.referBy || null;
//   }

//   return given;
// }

// async function sendBuyOrderSuccessNotification({ order, userId, customer, invoicePdf = null, }) {
//   const metal = String(
//     order.metalType || order.metal_type || order.buyMetalType || "gold",
//   ).toLowerCase();

//   const isGold = metal === "gold";
//   const purpose = isGold ? "app_buy_gold" : "app_buy_silver";

//   if (!customer) {
//     console.warn("[buy-order-notification] Customer not found:", userId);
//     return;
//   }

//   const grams = Number(
//     order.goldGrams ?? order.grams ?? order.quantity ?? 0,
//   );

//   const amount = Number(
//     order.totalAmount ?? order.amount ?? order.total ?? 0,
//   );

//   const rate = Number(
//     isGold
//       ? order.goldRate ?? order.rate ?? 0
//       : order.silverRate ?? order.rate ?? 0,
//   );

//   // Calculate current metal balance from successful wallet transactions.
//   // Confirm that your wallet ledger is the authoritative source of balances.
//   const [credits, debits] = await Promise.all([
//     prisma.digiWalletTransaction.aggregate({
//       where: {
//         userId: Number(userId),
//         metalType: isGold ? "gold" : "silver",
//         creditType: "credit",
//         status: "success",
//       },
//       _sum: { goldGrams: true },
//     }),
//     prisma.digiWalletTransaction.aggregate({
//       where: {
//         userId: Number(userId),
//         metalType: isGold ? "gold" : "silver",
//         creditType: "debit",
//         status: "success",
//       },
//       _sum: { goldGrams: true },
//     }),
//   ]);

//   const totalGrams = Math.max(
//     0,
//     Number(credits._sum.goldGrams || 0) -
//     Number(debits._sum.goldGrams || 0),
//   );

//   const dateTime = new Intl.DateTimeFormat("en-IN", {
//     timeZone: "Asia/Kolkata",
//     day: "2-digit",
//     month: "2-digit",
//     year: "numeric",
//     hour: "2-digit",
//     minute: "2-digit",
//     hour12: true,
//   }).format(new Date());

//   const values = {
//     CUSTOMER_NAME: customer.fullName || "Customer",
//     ORDER_ID: String(order.orderNumber || order.orderNo || order.id),
//     GRAMS: grams.toFixed(4),
//     AMOUNT: amount.toFixed(2),
//     GOLD_RATE: rate.toFixed(2),
//     SILVER_RATE: rate.toFixed(2),
//     DATE_TIME: dateTime,
//     TOTAL_GRAMS: totalGrams.toFixed(4),
//   };

//   // WhatsApp notification
//   try {
//     await sendNotification({
//       message_type: "template",
//       purpose,
//       userId: customer.id,
//       mobileNumber: customer.phoneNumber,
//       email: customer.email,
//       values,
//       applicationType: "customer_application",
//       source: "app_buy_order_success",
//       attachments: invoicePdf
//         ? [
//           {
//             filename: `Invoice-${finalOrderNo}.pdf`,
//             content: invoicePdf,
//             contentType: "application/pdf",
//           },
//         ]
//         : [],
//       invoicePdf: invoicePdf || null,
//     });
//   } catch (err) {
//     console.error("[buy-order-notification] WhatsApp failed:", err.message);
//   }

//   // Push notification
//   try {
//     await sendNotification({
//       message_type: "push",
//       purpose,
//       userId: customer.id,
//       values,
//       data: {
//         order_id: values.ORDER_ID,
//         metal_type: isGold ? "gold" : "silver",
//         grams: values.GRAMS,
//         amount: values.AMOUNT,
//         total_grams: values.TOTAL_GRAMS,
//         type: isGold ? "DIGIGOLD_BUY_SUCCESS" : "DIGISILVER_BUY_SUCCESS",
//       },
//       applicationType: "customer_application",
//       source: "app_buy_order_success",
//     });
//   } catch (err) {
//     console.error("[buy-order-notification] Push failed:", err.message);
//   }
// }

// /**
//  * Generates an order number from AmigoChitOrderPrefix config.
//  * @param {string} title  - The title to look up, e.g. "DIGIGOLD SAVE ORDER"
//  * @param {object} prisma - Prisma client instance
//  * @returns {Promise<string>} Generated order number, e.g. "DGS-00042-2025-SF"
//  */
// async function generateOrderNo(titleKey, prisma, metalType) {
//   // SAVE / SELL / BUY use the new DGS/DSS/DGR/DSR/BO format
//   if (DIGI_ORDER_FORMAT[titleKey]) {
//     return generateDigiOrderNo(titleKey, metalType, prisma);
//   }

//   const titleMap = {
//     SAVE: "DIGIGOLD SAVE ORDER",
//     SIP: "DIGIGOLD SIP ORDER",
//     SELL: "DIGIGOLD SELL ORDER",
//     BUY: "DIGIGOLD BUY ORDER",
//     CHIT: "DIGIGOLD CHIT ORDER", // ← add this
//   };

//   const title = titleMap[titleKey] || titleKey;
//   const config = await prisma.amigoChitOrderPrefix.findFirst({
//     where: { title },
//   });

//   // ── Fallback if no config found ───────────────────────────────
//   if (!config) {
//     const ts = Date.now();
//     const rand = Math.floor(Math.random() * 10000)
//       .toString()
//       .padStart(4, "0");
//     console.warn(
//       `[generateOrderNo] No prefix config for "${title}". Fallback used.`,
//     );
//     return `ORD-${ts}-${rand}`;
//   }
//   const countTableMap = {
//     SAVE: "digigoldOrder",
//     SIP: "digigoldOrder",
//     SELL: "digigoldOrder",
//     BUY: "digigoldOrder",
//     CHIT: "amigoChitOrder",
//   };

//   const modelName = countTableMap[titleKey] || "digigoldOrder";
//   const startingNumber = Number(config.startingNumber || 1);

//   const orderNoField = titleKey === "CHIT" ? "passbookNumber" : "orderNo";

//   const usedCount = await prisma[modelName].count({
//     where: { [orderNoField]: { startsWith: config.prefix } },
//   });

//   const nextNumber = startingNumber + usedCount;
//   const paddedNumber = String(nextNumber).padStart(
//     String(startingNumber).length,
//     "0",
//   );

//   // ── Date segment — same as preview "today's date" ─────────────
//   const now = new Date();
//   const day = String(now.getDate()).padStart(2, "0");
//   const month = String(now.getMonth() + 1).padStart(2, "0");
//   const year = String(now.getFullYear());
//   const dateSegment = `${day}${month}${year}`; // e.g. 29092026

//   // ── Map slots exactly as the preview does ─────────────────────
//   const sep = config.separator || "-";
//   const slotMap = {
//     prefix: config.prefix || "",
//     suffix: config.suffix || "",
//     autoincrementnumber: paddedNumber,
//     "date-month-year": dateSegment,
//     none: null,
//   };

//   const format = Array.isArray(config.orderFormat)
//     ? config.orderFormat
//     : ["prefix", "autoincrementnumber", "date-month-year", "suffix"];

//   const parts = format
//     .map((slot) => slotMap[slot] ?? null)
//     .filter((part) => part !== null && part !== "");

//   // ── Join with separator — same as preview ─────────────────────
//   return parts.join(sep);
// }

// async function buildPaymentSuccessData(order, { txnId, paymentMode } = {}) {
//   const isSilver = String(order.metalType || "").toLowerCase() === "silver";
//   const metalName = isSilver ? "Silver" : "Gold";

//   const subTotal = Number(order.amount || 0);
//   const gst = Number(order.gst || 0);
//   const total = Number(order.totalAmount ?? order.amount ?? 0);
//   const charges = await prisma.amigoMetalOtherCharges.findFirst();
//   const gstPct = charges ? Number(charges.metalTax) : 3;
//   const grams = Number(order.goldGrams || 0).toFixed(4);
//   const money = (n) => `₹${Number(n).toFixed(2)}`;
//   const utr = extractUtr(order.gatewayResponse);

//   // wallet balance after this payment
//   const user = await prisma.amigoUsers.findFirst({
//     where: { id: order.userId },
//     select: { goldSavings: true, silverSavings: true },
//   });
//   const totalSave = Number(
//     (isSilver ? user?.silverSavings : user?.goldSavings) || 0,
//   ).toFixed(4);

//   // payment method (UPI / card ...) for the icon
//   let mode = paymentMode;
//   if (!mode) {
//     const t = await prisma.digiTransaction
//       .findFirst({
//         where: { orderId: order.id },
//         orderBy: { id: "desc" },
//         select: { paymentType: true },
//       })
//       .catch(() => null);
//     mode = t?.paymentType || order.gatewayName || "";
//   }

//   const { vpa } = extractPaymentInfo(order.gatewayResponse);
//   const upiApp = upiAppFromVpa(vpa);
//   console.log("[pay-method]", { mode, vpa, upiApp });
//   const methodLabel = /upi/i.test(String(mode)) && upiApp
//     ? `${upiApp} UPI`
//     : paymentMethodLabel(mode, order.gatewayName);

//   const m = String(mode).toLowerCase();
//   const methodImg = m.includes("phonepe")
//     ? "phonepe.png"
//     : m.includes("upi")
//       ? "upi.png"
//       : m.includes("card")
//         ? "card.png"
//         : m.includes("net")
//           ? "netbanking.png"
//           : m.includes("wallet")
//             ? "wallet.png"
//             : m.includes("avenue")
//               ? "ccavenue.png"
//               : null;

//   const base = `${process.env.BASE_URL}/api/uploads`;


//   return {
//     order_id: String(order.orderNo),
//     order_type: order.orderType || "save",
//     subscription_id: order.sipSubscriptionDbId
//       ? String(order.sipSubscriptionDbId)
//       : null,
//     amount: String(subTotal),
//     gst: String(gst),
//     total_amount: String(total),
//     gold_grams: String(order.goldGrams || "0"),
//     total_save_gold: totalSave,

//     download_url: buildInvoiceUrl(order),
//     status_title: "Payment Successful!",
//     // status_sub_title: `Amount has been credited to your ${metalName.toLowerCase()} wallet`,
//     status_img_url: `${base}/payment_success.png`,
//     payment_method_image_url: methodImg ? `${base}/${methodImg}` : "",

//     payment_status_summary: [
//       {
//         key: "Transaction ID",
//         value: String(utr || txnId || order.txnId || "-"),
//         is_total: false,
//       },
//       { key: "Payment Method", value: methodLabel, is_total: false }, // new
//       { key: `${metalName} Saved`, value: `${grams} g`, is_total: false },
//       { key: "Sub Total", value: money(subTotal), is_total: false },
//       { key: `GST (${gstPct}%)`, value: money(gst), is_total: false },
//       { key: "Total Amount", value: money(total), is_total: true },
//     ],
//   };
// }

// // ── New order-number format: <PREFIX><DDMMYY>-<series>, e.g. DGS051026-1001 ──
// const DIGI_ORDER_FORMAT = {
//   SAVE: { gold: "DGS", silver: "DSS" }, // Save DigiGold / Save DigiSilver
//   SELL: { gold: "DGR", silver: "DSR" }, // Sell DigiGold / Sell DigiSilver
//   BUY: { any: "BO" }, // Buy Gold & Silver (stored in amigoOrders)
// };
// const DIGI_SERIES_START = 1001;

// async function generateDigiOrderNo(titleKey, metalType, prisma) {
//   const map = DIGI_ORDER_FORMAT[titleKey];
//   const metal = String(metalType || "gold")
//     .toLowerCase()
//     .includes("silver")
//     ? "silver"
//     : "gold";
//   const prefix = map.any || map[metal];

//   // BUY orders live in amigoOrders.orderNumber, the rest in digigoldOrder.orderNo
//   const isBuy = titleKey === "BUY";
//   const model = isBuy ? prisma.amigoOrders : prisma.digigoldOrder;
//   const field = isBuy ? "orderNumber" : "orderNo";

//   // Highest series already used for this prefix
//   const rows = await model.findMany({
//     where: {
//       AND: [
//         { [field]: { startsWith: prefix } },
//         { NOT: { [field]: { startsWith: "DGSIP" } } }, // SIP orders also start with DGS
//       ],
//     },
//     select: { [field]: true },
//   });
//   const re = new RegExp(`^${prefix}\\d{6}-(\\d+)$`);
//   let max = DIGI_SERIES_START - 1;
//   for (const r of rows) {
//     const m = re.exec(String(r[field] || ""));
//     if (m) max = Math.max(max, Number(m[1]));
//   }

//   // Date part in IST (DDMMYY)
//   const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
//   const dd = String(ist.getUTCDate()).padStart(2, "0");
//   const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
//   const yy = String(ist.getUTCFullYear()).slice(-2);

//   return `${prefix}${dd}${mm}${yy}-${max + 1}`;
// }

// async function initiatePaymentWeb({
//   gateway,
//   order,
//   userId,
//   orderId, // merchant order id (unique per attempt)
//   amount, // rupees
//   returnUrl, // frontend page the user lands on after paying
//   redirectUrl, // alias: the route currently passes this name
//   ccSuccessPath, // optional: backend path CCAvenue POSTs to on success
//   ccCancelPath, // optional: backend path CCAvenue calls on cancel
//   extraParams = {},
// }) {
//   const paymentMethod = getPaymentMethod(gateway); // 3 = PhonePe, 2 = CCAvenue
//   console.log("[initiatePaymentWeb]", { gateway, paymentMethod, orderId });

//   const siteUrl = String(process.env.SITE_URL || "https://dhandigigold.com")
//     .trim()
//     .replace(/\/+$/, "");

//   // ── PhonePe: redirect checkout (browser opens redirectUrl) ─────────────
//   if (paymentMethod === 3) {
//     const { client, merchantId, isProduction } = await getPhonePeClient();
//     const amountInPaise = Math.round(Number(amount) * 100);

//     const finalReturnUrl =
//       returnUrl ||
//       redirectUrl ||
//       `${siteUrl}/payment-status?order_id=${encodeURIComponent(orderId)}`;

//     console.log("[initiatePaymentWeb] PhonePe returnUrl:", finalReturnUrl);

//     const payRequest = StandardCheckoutPayRequest.builder()
//       .merchantOrderId(orderId)
//       .amount(amountInPaise)
//       .redirectUrl(finalReturnUrl)
//       .expireAfter(600) // seconds; remove this line if your SDK version lacks it
//       .build();

//     const payRes = await client.pay(payRequest);

//     if (!payRes?.redirectUrl) {
//       throw new Error(
//         "PhonePe pay returned no redirectUrl: " + JSON.stringify(payRes),
//       );
//     }

//     return {
//       gateway: "PhonePe",
//       payment_method: 3,
//       payload_data: {
//         redirectUrl: payRes.redirectUrl,
//       },
//       phonepe_payload_data: {
//         orderId: payRes.orderId,
//         merchantId,
//         redirectUrl: payRes.redirectUrl,
//         paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
//         expireAt: payRes.expireAt,
//       },
//       sdkpayload: {},
//     };
//   }

//   // ── CCAvenue: frontend auto-submits a form POST ────────────────────────
//   if (paymentMethod === 2) {
//     const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

//     // Must be a publicly accessible HTTPS backend URL, not localhost.
//     const apiBaseUrl = String(process.env.API_BASE_URL || "")
//       .trim()
//       .replace(/\/+$/, "");

//     if (!apiBaseUrl || !/^https:\/\//i.test(apiBaseUrl)) {
//       throw new Error(
//         "CCAvenue requires API_BASE_URL to be a public HTTPS backend URL."
//       );
//     }

//     // Default = shop callbacks; the save route passes its own paths.
//     const successCallbackUrl = `${apiBaseUrl}/api${ccSuccessPath || "/ccavenue-buy-response"
//       }`;

//     const cancelCallbackUrl = `${apiBaseUrl}/api${ccCancelPath || "/ccavenue-buy-cancel"
//       }`;

//     const ccRequest = {
//       merchant_id: String(merchantId),
//       order_id: String(orderId),
//       currency: "INR",
//       amount: Number(amount).toFixed(2),

//       redirect_url: successCallbackUrl,
//       cancel_url: cancelCallbackUrl,

//       language: "EN",

//       merchant_param1: String(userId),
//       merchant_param2: String(orderId),

//       billing_name: extraParams.billing_name || "",
//       billing_address: extraParams.billing_address || "",
//       billing_city: extraParams.billing_city || "",
//       billing_state: extraParams.billing_state || "",
//       billing_zip: extraParams.billing_zip || "",
//       billing_country: extraParams.billing_country || "India",
//       billing_tel: String(extraParams.billing_tel || ""),
//       billing_email: extraParams.billing_email || "",
//     };

//     const encRequest = ccEncrypt(
//       new URLSearchParams(
//         Object.entries(ccRequest).map(([key, value]) => [
//           key,
//           String(value),
//         ])
//       ).toString(),
//       workingKey
//     );

//     console.log("[CCAvenue] Callback configuration:", {
//       orderId,
//       successCallbackUrl,
//       cancelCallbackUrl,
//       frontendReturnUrl: `${siteUrl}/payment-status/`,
//     });

//     return {
//       gateway: "CCAvenue",
//       payment_method: 2,
//       payload_data: {
//         payment_url:
//           "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction",
//         enc_request: encRequest,
//         access_code: accessCode,
//         order_id: String(orderId),
//       },
//       phonepe_payload_data: {},
//       sdkpayload: {},
//     };
//   }

//   return {
//     payment_method: paymentMethod,
//     payload_data: {},
//     phonepe_payload_data: {},
//     sdkpayload: {},
//   };
// }
// function getPaymentMethod(gatewayName) {
//   const gn = (gatewayName || "").toLowerCase().trim();
//   if (
//     gn.includes("bank") ||
//     gn.includes("transfer") ||
//     gn.includes("manual") ||
//     gn === "cash"
//   )
//     return 1;
//   if (
//     gn.includes("ccavenue") ||
//     gn.includes("cc avenue") ||
//     gn.includes("avenue")
//   )
//     return 2; // ← add "avenue"
//   if (gn.includes("phonepe")) return 3;
//   if (gn.includes("razorpay")) return 4;
//   if (gn.includes("payu")) return 5;
//   if (gn.includes("hdfc")) return 6;
//   return 1;
// }

// async function getPhonePeClient() {
//   const ppGateway = await prisma.amigoPaygateway.findFirst({
//     where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
//   });
//   if (!ppGateway) throw new Error("PhonePe gateway not configured in DB");

//   const normalize = (s) => s.toLowerCase().replace(/[\s_-]+/g, "");
//   const getKey = (name) => {
//     const idx = ppGateway.keyName.findIndex(
//       (k) => normalize(k) === normalize(name),
//     );
//     return idx !== -1 ? ppGateway.keyValue[idx] : null;
//   };

//   const merchantId = getKey("Merchant Id");
//   const clientId = getKey("Client ID");
//   const clientSecret = getKey("Client Secret");
//   const clientVersion = Number(getKey("Client Version") || 1);
//   const webhookSecret = getKey("Webhook Secret");
//   const isProduction = ppGateway.paymode === "Live";

//   if (!clientId) throw new Error("PhonePe Client ID missing in DB");
//   if (!clientSecret) throw new Error("PhonePe Client Secret missing in DB");

//   const env = isProduction ? Env.PRODUCTION : Env.SANDBOX;
//   const client = StandardCheckoutClient.getInstance(
//     clientId,
//     clientSecret,
//     clientVersion,
//     env,
//   );

//   return { client, merchantId, webhookSecret, isProduction };
// }
// async function markBuyOrderPaid(order, ppResponse) {
//   const txnId = String(ppResponse?.paymentDetails?.[0]?.transactionId || "");

//   // Only one caller (redirect or webhook) gets past this
//   const { count } = await prisma.amigoOrders.updateMany({
//     where: { id: order.id, paymentStatus: { not: 1 } },
//     data: {
//       paymentStatus: 1,
//       orderStatus: "Processing",
//       buyGoldPaymentStatus: "Paid",
//       shippingStatus: "Processing",
//       checked: 1,
//       transactionDetails: JSON.stringify(ppResponse),
//     },
//   });
//   if (count === 0) return { alreadyDone: true, txnId };

//   // From here on the order is already paid. Every side effect is isolated so
//   // one failure can never stop the others (and never turns a paid order into
//   // an error response). Nothing below re-runs on a later call.

//   // Ledger row for the Transactions screen
//   if (txnId) {
//     try {
//       const exists = await prisma.digiWalletTransaction.findUnique({
//         where: { transactionId: txnId },
//       });
//       if (!exists) {
//         // gateway payment doesn't move the wallet, so carry the last balance forward
//         const last = await prisma.digiWalletTransaction.findFirst({
//           where: { userId: order.userId, metalType: "gold" },
//           orderBy: { id: "desc" },
//           select: { balanceAfter: true, interestBaseAfter: true },
//         });

//         await prisma.digiWalletTransaction.create({
//           data: {
//             userId: order.userId,
//             transactionId: txnId,
//             item: "buy_gold",
//             status: "success",
//             metalType: "gold",
//             txnType: "Buy", // <- DigiTxnType value
//             creditType: "debit", // <- DigiCreditType value
//             amount: order.total,
//             goldGrams: order.gold || "0",
//             goldRate: order.currentGoldRate,
//             balanceAfter: last?.balanceAfter ?? 0,
//             interestBaseAfter: last?.interestBaseAfter ?? 0,
//             orderType: "buy",
//             notes: `Order ${order.orderNumber}`,
//           },
//         });
//       }
//     } catch (ledgerErr) {
//       // P2002 = unique constraint: the row already exists, which is fine
//       if (ledgerErr?.code !== "P2002") {
//         console.error("[markBuyOrderPaid] ledger failed:", ledgerErr);
//       }
//     }
//   }

//   // cart cleanup: only the checked items that were actually ordered
//   try {
//     await prisma.amigoShoppingCarts.deleteMany({
//       where: {
//         userId: order.userId,
//         isChecked: true,
//         OR: [{ cartType: null }, { cartType: { not: "2" } }],
//       },
//     });
//   } catch (cartErr) {
//     console.error("[markBuyOrderPaid] cart cleanup failed:", cartErr);
//   }

//   // coupon usage
//   if (order.couponCode) {
//     try {
//       const coupon = await prisma.amigoCouponCode.findFirst({
//         where: { couponLabel: order.couponCode },
//       });
//       if (coupon) {
//         await prisma.amigoCouponUser.upsert({
//           where: {
//             couponId_userId: { couponId: coupon.id, userId: order.userId },
//           },
//           update: {},
//           create: { couponId: coupon.id, userId: order.userId },
//         });
//       }
//     } catch (couponErr) {
//       console.error("[markBuyOrderPaid] coupon usage failed:", couponErr);
//     }
//   }

//   // invoice + notification (don't block the response)
//   const paidOrder = { ...order, paymentStatus: 1 };
//   generateBuyOrderInvoicePdf({ order: paidOrder, userId: order.userId })
//     .catch((e) => console.error("invoice failed:", e))
//     .finally(() =>
//       sendBuyOrderSuccessNotification({
//         order: paidOrder,
//         userId: order.userId,
//       }).catch((e) => console.error("notify failed:", e.message)),
//     )
//     .catch((e) => console.error("post-payment chain failed:", e.message));

//   return { alreadyDone: false, txnId };
// }

// function patchOrder(order) {
//   let gatewayResponse = order.gatewayResponse;
//   if (!gatewayResponse && order.transactionDetails) {
//     try {
//       gatewayResponse = order.transactionDetails;
//     } catch { }
//   }

//   // DEBUG — remove after fix
//   console.log("[patchOrder] gatewayResponse:", gatewayResponse);
//   console.log("[patchOrder] transactionDetails:", order.transactionDetails);

//   return {
//     ...order,
//     orderNo: order.orderNo ?? order.orderNumber,
//     amount: order.subTotal,
//     gst: order.tax,
//     totalAmount: order.total,
//     goldGrams: order.gold,
//     gatewayName: order.paymentGatewayType,
//     gatewayResponse,
//   };
// }

// function extractUtr(gatewayResponse) {
//   if (!gatewayResponse) return null;
//   try {
//     const data =
//       typeof gatewayResponse === "string"
//         ? JSON.parse(gatewayResponse)
//         : gatewayResponse;

//     // webhook rows wrap the data in "payload"; plain rows don't
//     const body = data.payload || data;

//     // take the COMPLETED payment if there are several attempts
//     const pay =
//       body.paymentDetails?.find((p) => p.state === "COMPLETED") ||
//       body.paymentDetails?.[0];

//     return (
//       pay?.rail?.utr ||                // 130993523036
//       pay?.rail?.upiTransactionId ||   // fallback
//       pay?.transactionId ||            // OM2610... (PhonePe txn id)
//       null
//     );
//   } catch {
//     return null;
//   }
// }

// function extractPaymentInfo(gatewayResponse) {
//   try {
//     const data = typeof gatewayResponse === "string" ? JSON.parse(gatewayResponse) : gatewayResponse;
//     const body = data?.payload || data || {};
//     const pay = body.paymentDetails?.find((p) => p.state === "COMPLETED") || body.paymentDetails?.[0];
//     return { vpa: pay?.rail?.vpa || null, mode: pay?.paymentMode || null };
//   } catch {
//     return { vpa: null, mode: null };
//   }
// }

// function upiAppFromVpa(vpa = "") {
//   const h = String(vpa).split("@")[1]?.toLowerCase() || "";
//   if (/^ok(sbi|hdfcbank|icici|axis)$/.test(h)) return "Google Pay";
//   if (["ybl", "ibl", "axl"].includes(h)) return "PhonePe";
//   if (/^(paytm|pt(hdfc|sbi|yes|axis))$/.test(h)) return "Paytm";
//   if (["apl", "yapl"].includes(h)) return "Amazon Pay";
//   return null;
// }

// const paymentMethodLabel = (mode = "", gateway = "") => {
//   const m = String(mode).toLowerCase();
//   const g = String(gateway).toLowerCase();

//   if (/gpay|google\s?pay|tez/.test(m)) return "Google Pay";
//   if (m.includes("phonepe") && m.includes("upi")) return "PhonePe UPI";
//   if (m.includes("phonepe")) return "PhonePe";
//   if (m.includes("paytm")) return "Paytm";
//   if (m.includes("bhim")) return "BHIM UPI";
//   if (m.includes("upi")) return g.includes("phonepe") ? "PhonePe UPI" : "UPI";
//   if (/card|credit|debit/.test(m)) return "Card";
//   if (/net|bank/.test(m))
//     return m.includes("manual") ? "Bank Transfer" : "Net Banking";
//   if (m.includes("wallet")) return "Wallet";
//   if (m.includes("manual")) return "Manual";
//   if (m.includes("avenue")) return "CCAvenue";
//   if (g.includes("phonepe")) return "PhonePe";
//   return mode ? String(mode) : "-";
// };

// async function ensureLedgerRow(order, ppResponse) {
//   try {
//     console.log("[ledger] ensureLedgerRow order", order.id);

//     const txnId = String(ppResponse?.paymentDetails?.[0]?.transactionId || "");
//     if (!txnId) return;

//     const exists = await prisma.digiWalletTransaction.findUnique({
//       where: { transactionId: txnId },
//     });
//     if (exists) return;

//     // gateway payment doesn't move the wallet, so carry the last balance forward
//     const last = await prisma.digiWalletTransaction.findFirst({
//       where: { userId: order.userId, metalType: "gold" },
//       orderBy: { id: "desc" },
//       select: { balanceAfter: true, interestBaseAfter: true },
//     });

//     await prisma.digiWalletTransaction.create({
//       data: {
//         userId: order.userId,
//         transactionId: txnId,
//         item: "buy_gold",
//         status: "success",
//         metalType: "gold",
//         txnType: "wallet_amount",
//         creditType: "debit",
//         amount: order.total,
//         goldGrams: "0", // jewellery purchase: no wallet gold moves
//         goldRate: order.currentGoldRate,
//         balanceAfter: last?.balanceAfter ?? 0,
//         interestBaseAfter: last?.interestBaseAfter ?? 0,
//         orderType: "buy",
//         notes: `Order ${order.orderNumber}`,
//       },
//     });
//     console.log("[ledger] row created for", txnId);
//   } catch (e) {
//     // never let a ledger problem look like a failed payment
//     console.error("ledger insert failed:", e);
//   }
// }

// async function generateBuyOrderInvoicePdf({ order, userId }) {
//   // Fetch customer details
//   const customer = await prisma.amigoUsers.findUnique({
//     where: { id: Number(userId) },
//   });

//   if (!customer) {
//     throw new Error(`Customer not found for user ID: ${userId}`);
//   }

//   const metalType = String(order.metalType || "gold").toLowerCase();
//   const isGold = metalType === "gold";

//   const invoiceType = isGold
//     ? "digigold_buy"
//     : "digisilver_buy";

//   // Extract transaction ID from stored transaction details if needed
//   let transactionId = order.txnId || "";

//   if (!transactionId && order.transactionDetails) {
//     try {
//       const details =
//         typeof order.transactionDetails === "string"
//           ? JSON.parse(order.transactionDetails)
//           : order.transactionDetails;

//       transactionId = details?.items?.[0]?.id || "";
//     } catch (error) {
//       console.warn("Could not parse transaction details:", error.message);
//     }
//   }

//   const invoiceData = {
//     // Customer details
//     customerName: customer.fullName || "",
//     customerId: customer.customerId || customer.id || "",
//     phoneNumber: customer.phoneNumber || "",
//     email: customer.email || "",
//     address: customer.address || "",

//     // Order details
//     orderNo: order.orderNumber || order.orderNo || String(order.id),
//     orderDate: order.createdAt || new Date(),
//     paymentStatus: 1,
//     txnId: transactionId,

//     // Product details
//     planName: order.planName || "",
//     metalType: isGold ? "Gold" : "Silver",
//     caratType: order.caratType || "",

//     // Pricing and quantity
//     goldRate: isGold
//       ? order.goldRate ?? order.rate ?? 0
//       : order.silverRate ?? order.goldRate ?? order.rate ?? 0,

//     goldGrams: order.goldGrams ?? order.grams ?? 0,
//     amount: order.amount ?? 0,
//     gst: order.gst ?? 0,
//     totalAmount: order.totalAmount ?? order.amount ?? 0,

//     // Payment method
//     paymentType: order.paymentType || "Online",
//   };

//   const invoicePdf = await generateInvoicePdf({
//     type: invoiceType,
//     data: invoiceData,
//   });

//   if (!Buffer.isBuffer(invoicePdf) || invoicePdf.length === 0) {
//     throw new Error("Invoice PDF generation returned an invalid buffer.");
//   }

//   console.log("Buy order invoice generated:", {
//     orderNo: invoiceData.orderNo,
//     invoiceType,
//     pdfSize: invoicePdf.length,
//   });

//   return {
//     invoicePdf,
//     invoiceData,
//     customer,
//   };
// }

// async function phonepeSubApi(method, path, body) {
//   const gw = await prisma.amigoPaygateway.findFirst({
//     where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
//   });
//   if (!gw) throw new Error("PhonePe gateway not configured in DB");

//   const host =
//     gw.paymode === "Live"
//       ? "https://api.phonepe.com/apis/pg"
//       : "https://api-preprod.phonepe.com/apis/pg-sandbox";

//   const token = await generatePhonePeToken();

//   // ── LOGS: what we send to PhonePe (token is never printed) ──
//   const hide = (k, v) => (k === "token" || k === "access_token" ? "***" : v);
//   console.log(
//     `[PhonePe API] -> ${method} ${host}${path}  (mode: ${gw.paymode})`,
//   );
//   if (body)
//     console.log("[PhonePe API] request body:", JSON.stringify(body, hide));

//   const r = await fetch(`${host}${path}`, {
//     method,
//     headers: {
//       Accept: "application/json",
//       Authorization: `O-Bearer ${token}`,
//       "Content-Type": "application/json",
//     },
//     body: body ? JSON.stringify(body) : undefined,
//   });
//   const data = await r.json().catch(() => ({}));

//   // ── LOGS: what PhonePe returned ──
//   console.log(`[PhonePe API] <- HTTP ${r.status}`, JSON.stringify(data, hide));
//   return { ok: r.ok, status: r.status, data };
// }

// async function generatePhonePeSubscriptionPayload({
//   amount,
//   orderId,
//   userId,
//   expiryDate,
//   type = "sip_gold",
//   renew = "",
// }) {
//   // Standard Checkout Autopay (Mobile SDK): POST /checkout/v2/sdk/order
//   // returns an order token. The app passes it to the PhonePe SDK startTransaction().
//   const { merchantId, isProduction } = await getPhonePeClient();

//   const amountInPaise = Math.round(Number(amount) * 100);
//   if (amountInPaise < 100) {
//     throw new Error("Autopay amount must be at least ₹1");
//   }
//   if (amountInPaise > 1500000) {
//     throw new Error("Autopay amount cannot be more than ₹15,000 per debit");
//   }

//   const clean = (v) => String(v).replace(/[^A-Za-z0-9_-]/g, "");
//   const merchantOrderId = clean(
//     renew ? `ORDER_${type}_${renew}${orderId}` : `ORDER_${type}_${orderId}`,
//   ).slice(0, 63);
//   const merchantSubscriptionId = clean(
//     `SUB_${type}_${orderId}_${userId}_${Date.now()}`,
//   ).slice(0, 63);

//   const payload = {
//     merchantOrderId,
//     amount: amountInPaise, // first debit (authWorkflowType TRANSACTION)
//     expireAfter: 1800, // order token valid for 30 min (allowed 300-3600)
//     paymentFlow: {
//       type: "SUBSCRIPTION_CHECKOUT_SETUP",
//       subscriptionDetails: {
//         subscriptionType: "RECURRING",
//         merchantSubscriptionId,
//         authWorkflowType: "TRANSACTION",
//         amountType: "FIXED",
//         maxAmount: amountInPaise,
//         frequency: "ON_DEMAND", // we trigger each debit via notify
//         productType: "UPI_MANDATE",
//         expireAt: new Date(expiryDate).getTime(),
//       },
//     },
//   };

//   const res = await phonepeSubApi("POST", "/checkout/v2/sdk/order", payload);
//   console.log("[PhonePe Sub] setup HTTP", res.status, JSON.stringify(res.data));

//   if (!res.ok || !res.data?.token) {
//     throw new Error(
//       "PhonePe subscription setup failed: " + JSON.stringify(res.data),
//     );
//   }

//   return {
//     token: res.data.token,
//     order_id: res.data.orderId,
//     expireAt: res.data.expireAt,
//     merchantId,
//     paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
//     merchant_subscription_id: merchantSubscriptionId,
//     merchant_order_id: merchantOrderId,
//     payload: res.data,
//   };
// }

// // ── PhonePe token cache ────────────────────────────────────────────────────

// let _ppTokenCache = { token: null, expiresAt: 0 };

// async function generatePhonePeToken() {
//   console.log("[PhonePe Token] Generating token...");
//   if (_ppTokenCache.token && Date.now() < _ppTokenCache.expiresAt - 30_000) {
//     return _ppTokenCache.token;
//   }

//   const ppGateway = await prisma.amigoPaygateway.findFirst({
//     where: { gatewayName: { contains: "Phonepe", mode: "insensitive" } },
//   });

//   console.log("[PhonePe Token] clientId:", ppGateway?.clientId || "MISSING");
//   console.log("[PhonePe Token] tokenUrl:", ppGateway?.tokenUrl || "MISSING");

//   const normalize = (s) =>
//     String(s ?? "").toLowerCase().replace(/[\s_-]+/g, "");

//   const getKey = (name) => {
//     const names = ppGateway?.keyName ?? [];
//     const values = ppGateway?.keyValue ?? [];

//     const idx = names.findIndex(
//       (k) => normalize(k) === normalize(name)
//     );

//     return idx !== -1 ? values[idx] : null;
//   };

//   const clientId = getKey("Client ID");
//   const clientSecret = getKey("Client Secret");
//   const clientVersion = Number(getKey("Client Version") || 1);

//   const isProduction =
//     String(ppGateway?.paymode ?? "").trim().toLowerCase() === "live";

//   const tokenUrl = isProduction
//     ? "https://api.phonepe.com/apis/identity-manager/v1/oauth/token"
//     : "https://api-preprod.phonepe.com/apis/identity-manager/v1/oauth/token";

//   console.log("[PhonePe Token] Configuration:", {
//     gatewayFound: Boolean(ppGateway),
//     clientIdConfigured: Boolean(clientId),
//     clientSecretConfigured: Boolean(clientSecret),
//     clientVersion,
//     environment: isProduction ? "Live" : "Preprod",
//     tokenUrl,
//   });

//   const res = await fetch(tokenUrl, {
//     method: "POST",
//     headers: { "Content-Type": "application/x-www-form-urlencoded" },
//     body: new URLSearchParams({
//       client_id: clientId,
//       client_secret: clientSecret,
//       client_version: String(clientVersion),
//       grant_type: "client_credentials",
//     }).toString(),
//   });

//   const data = await res.json();
//   if (!data.access_token) {
//     throw new Error("PhonePe token generation failed: " + JSON.stringify(data));
//   }

//   _ppTokenCache = {
//     token: data.access_token,
//     expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
//   };

//   return _ppTokenCache.token;
// }

// // ----------------------------------------------------------------------------
// // POST /web-buy-gold   (checkout: creates the order and starts the payment)
// //
// // Changes in this version:
// //   1. Uses the shipping_address sent by the web checkout (falls back to the
// //      user's saved address, and blocks door delivery with no address).
// //   2. Fills shippingcity / shippingstate / shippingcountry on the order.
// //   3. PhonePe return URL is passed as `returnUrl` and built from SITE_URL.
// // ----------------------------------------------------------------------------
// router.post("/web-buy-gold", requireWebUserAuth, async (req, res) => {
//   try {
//     const {
//       user_id,
//       // used_wallet = 0,            // REDEEM DISABLED
//       // use_partial_payment = 0,    // REDEEM DISABLED
//       delivery_method,
//       coupon_code,
//       notes,
//       billing_id,
//       shipping_id,
//       shipping_address,
//       // use_referral_bonus = 0,     // REDEEM DISABLED
//       device_diagnostics_info = {},
//     } = req.body;
//     console.log("========== CHECKOUT REQUEST DATA ==========");
//     console.log("user_id:", user_id);
//     console.log("delivery_method:", delivery_method);
//     console.log("coupon_code:", coupon_code);
//     console.log("notes:", notes);
//     console.log("billing_id:", billing_id);
//     console.log("shipping_id:", shipping_id);
//     console.log("shipping_address:", shipping_address);
//     console.log(
//       "device_diagnostics_info:",
//       JSON.stringify(device_diagnostics_info, null, 2)
//     );
//     console.log("============================================");

//     if (!user_id) {
//       return res
//         .status(400)
//         .json({ text: "Error", message: "user_id is required" });
//     }

//     const cleanUserId = Number(user_id);

//     // WEB SECURITY: body user_id must match the logged-in user
//     const authUserId = getAuthUserId(req);
//     if (authUserId && authUserId !== cleanUserId) {
//       return res
//         .status(403)
//         .json({ text: "Error", message: "Unauthorized request" });
//     }

//     // ── 0. Normalize payload flags ────────────────────────────
//     const method = String(delivery_method || "").toLowerCase().trim();

//     // door delivery → delivery charge + packing charges apply
//     // store-pickup  → both are 0
//     const isDoorDelivery = [
//       "online",
//       "delivery",
//       "door-delivery",
//       "door_delivery",
//     ].includes(method);

//     // REDEEM DISABLED: wallet is never used at checkout
//     const useWallet = false;
//     // const useWallet =
//     //   [1, "1", true, "true"].includes(used_wallet) || Number(used_wallet) === 1;

//     // ── 1. Validate user ──────────────────────────────────────
//     const user = await prisma.amigoUsers.findFirst({
//       where: { id: cleanUserId },
//     });
//     if (!user) {
//       return res
//         .status(401)
//         .json({ text: "Error", message: "Invalid credentials" });
//     }

//     // ── 2. KYC / Bank check ───────────────────────────────────
//     const [kycDetails] = await Promise.all([
//       prisma.amigoUserKyc.findFirst({ where: { userId: cleanUserId } }),
//     ]);

//     const hasAadhar =
//       kycDetails?.aadharNumberFrontPhoto && kycDetails?.aadharNumberBackPhoto;
//     const hasPan =
//       kycDetails?.panNumberFrontPhoto && kycDetails?.panNumberBackPhoto;

//     const paymentWindow = await checkPaymentWindow(prisma);
//     if (!paymentWindow.allowed) {
//       return res
//         .status(200)
//         .json({ text: "Error", message: paymentWindow.message });
//     }

//     // ── 3. Charges + live rate ────────────────────────────────
//     const [charges, mcxRates] = await Promise.all([
//       prisma.amigoMetalOtherCharges.findFirst(),
//       getMcxRates().catch(() => null),
//     ]);

//     if (!mcxRates) {
//       return res
//         .status(500)
//         .json({ text: "Error", message: "Unable to fetch live rates" });
//     }

//     const currentGoldRate = mcxRates.gold["24K"];

//     // NOTE: this carat lookup came from the user's saving (save/sip) orders.
//     // Since savings are disabled it only decides the gold rate purity.
//     const userSaveOrderForBuy = await prisma.digigoldOrder.findFirst({
//       where: {
//         userId: cleanUserId,
//         metalType: { in: ["gold", "GOLD"] },
//         orderType: { in: ["save", "sip"] },
//       },
//       orderBy: { id: "asc" },
//       select: { caratType: true },
//     });

//     const purityMapBuy = {
//       "24K": 1,
//       "22K": 22 / 24,
//       "18K": 18 / 24,
//       "14K": 14 / 24,
//       "9K": 9 / 24,
//     };
//     const userCaratBuy = userSaveOrderForBuy?.caratType || "24K";
//     const purityMultBuy = purityMapBuy[userCaratBuy] || 1;
//     const effectiveGoldRate = currentGoldRate * purityMultBuy;

//     const gstPercent = Number(charges?.buyMetalTax || 3);
//     const deliveryCharge = Number(charges?.deliveryCharge || 0);
//     const isFreeDelivery =
//       charges?.freeDelivery === true || charges?.freeDelivery == 1;
//     const deliveryPeriod = Number(charges?.deliveryPeriod || 7);

//     const buyExtraCharges = Array.isArray(charges?.buyCharges)
//       ? charges.buyCharges.filter((c) => Number(c.value) > 0)
//       : [];

//     const cartItems = await prisma.amigoShoppingCarts.findMany({
//       where: {
//         userId: cleanUserId,
//         isChecked: true,
//         OR: [{ cartType: null }, { cartType: { not: "2" } }],
//       },
//       orderBy: { created: "desc" },
//     });

//     if (!cartItems || cartItems.length === 0) {
//       return res
//         .status(200)
//         .json({ text: "Error", message: "No Products in Cart" });
//     }

//     // ── 5. Fetch products ─────────────────────────────────────
//     const productIds = [
//       ...new Set(
//         cartItems.map((i) => parseInt(i.productId)).filter((id) => !isNaN(id)),
//       ),
//     ];

//     const allProducts = productIds.length
//       ? await prisma.amigoProducts.findMany({
//         where: { id: { in: productIds } },
//         select: {
//           id: true,
//           productName: true,
//           proImg: true,
//           status: true,
//           categoryId: true,
//           sku: true,
//           weight: true,
//           wastage: true,
//           goldType: true,
//           hallmark: true,
//         },
//       })
//       : [];

//     const productsById = {};
//     for (const p of allProducts) productsById[p.id] = p;

//     // ── 6. Sold out check ─────────────────────────────────────
//     const soldOut = cartItems.some((item) => {
//       const product = productsById[parseInt(item.productId)];
//       return product?.status === "0" || product?.status === 0;
//     });

//     if (soldOut) {
//       return res.status(200).json({
//         text: "Error",
//         message:
//           "Some products in your cart are no longer available. Please review your cart and try again",
//       });
//     }

//     // ── 7. Addresses ──────────────────────────────────────────
//     const shippingSelect = {
//       id: true,
//       fullName: true,
//       address1: true,
//       address2: true,
//       city: true,
//       state: true,
//       country: true,
//       postalCode: true,
//       phone: true,
//       primary: true,
//       addressType: true,
//     };

//     const billingSelect = {
//       id: true,
//       billAddFullName: true,
//       billAddStreetAddress: true,
//       billAddLocality: true,
//       billAddCity: true,
//       billAddState: true,
//       billAddCountry: true,
//       billAddPostalCode: true,
//     };

//     const [shippingAddress, billingAddress] = await Promise.all([
//       shipping_id
//         ? prisma.amigoShippingAddress.findFirst({
//           where: { id: Number(shipping_id), userId: cleanUserId },
//           select: shippingSelect,
//         })
//         : prisma.amigoShippingAddress.findFirst({
//           where: { userId: cleanUserId },
//           orderBy: [{ primary: "desc" }, { id: "desc" }],
//           select: shippingSelect,
//         }),
//       billing_id
//         ? prisma.amigoUserBillingAddress.findFirst({
//           where: { id: Number(billing_id), userId: cleanUserId },
//           select: billingSelect,
//         })
//         : prisma.amigoUserBillingAddress.findFirst({
//           where: { userId: cleanUserId },
//           select: billingSelect,
//         }),
//     ]);

//     const formatShippingAddress = (addr) =>
//       addr
//         ? {
//           id: addr.id,
//           name: addr.fullName ?? user.fullName ?? "",
//           phone: addr.phone ?? user.phoneNumber ?? "",
//           address: [addr.address1, addr.address2].filter(Boolean).join(", "),
//           city: addr.city ?? "",
//           state: addr.state ?? "",
//           pincode: String(addr.postalCode ?? ""),
//           country: addr.country ?? "",
//         }
//         : null;

//     const formatBillingAddress = (addr) =>
//       addr
//         ? {
//           id: addr.id,
//           name: addr.billAddFullName ?? user.fullName ?? "",
//           phone: user.phoneNumber ?? "",
//           address: [addr.billAddStreetAddress, addr.billAddLocality]
//             .filter(Boolean)
//             .join(", "),
//           city: addr.billAddCity ?? "",
//           state: addr.billAddState ?? "",
//           pincode: String(addr.billAddPostalCode ?? ""),
//           country: addr.billAddCountry ?? "",
//         }
//         : null;

//     // WEB: use the address typed at checkout when it is sent in the body,
//     // otherwise fall back to the user's saved address.
//     const cleanStr = (v, max = 255) =>
//       String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);

//     const bodyShipping =
//       shipping_address && typeof shipping_address === "object"
//         ? {
//           id: null,
//           name: cleanStr(shipping_address.name, 100),
//           phone: cleanStr(shipping_address.phone, 20),
//           address: cleanStr(shipping_address.address, 255),
//           city: cleanStr(shipping_address.city, 100),
//           state: cleanStr(shipping_address.state, 100),
//           pincode: cleanStr(shipping_address.pincode, 10),
//           country: cleanStr(shipping_address.country, 100) || "India",
//         }
//         : null;

//     const bodyShippingValid =
//       !!bodyShipping &&
//       bodyShipping.address.length >= 5 &&
//       /^[1-9][0-9]{5}$/.test(bodyShipping.pincode) &&
//       !!bodyShipping.state;

//     const finalShippingAddress = bodyShippingValid
//       ? bodyShipping
//       : formatShippingAddress(shippingAddress);

//     // door delivery needs an address from somewhere
//     if (isDoorDelivery && !finalShippingAddress) {
//       return res.status(200).json({
//         text: "Error",
//         message: "Please add a delivery address to continue",
//       });
//     }

//     // ── 8. Compute cart totals ────────────────────────────────
//     let subTotal = 0;
//     let giftTotal = 0; // gift cards: no GST, no metal weight
//     let totalOtherCharges = 0;
//     let totalWastageCharges = 0;
//     let totalHallmark = 0;
//     let totalStone = 0;
//     let totalGold = 0;

//     const metalLines = [];

//     const orderItems = cartItems.map((item) => {
//       const qty = Number(item.quantity || 1);
//       const gold = Number(item.weight || 0);
//       const metal = String(item.metalType || "").toLowerCase();
//       const purity = Number(item.purity || 0);
//       const purityPct = purity > 0 ? purity : 100; // "HK" → 0 → fallback to 100
//       const rate =
//         metal === "silver"
//           ? mcxRates.silver * (purityPct / 100)
//           : effectiveGoldRate;

//       const isGift =
//         String(item.itemType || "").toLowerCase() === "gift" ||
//         Number(item.giftId || 0) > 0;

//       const making = Number(item.makingCharges || 0);
//       const discount = Number(item.discountAmount || 0);
//       const tax = Number(item.productTaxCost || item.tax || 0);

//       //   const liveTotal = parseFloat(
//       //     (gold * rate * qty + making * qty - discount).toFixed(2),
//       //   );
//       //   const itemTotal = liveTotal > 0 ? liveTotal : Number(item.total || 0);
//       const itemTotal = Number(item.total || 0);
//       if (isGift) {
//         giftTotal += itemTotal;
//       } else {
//         subTotal += itemTotal;
//         totalGold += gold * qty;
//         metalLines.push({
//           productId: String(item.productId),
//           total: itemTotal,
//         });
//       }

//       return {
//         userId: cleanUserId,
//         productId: String(item.productId),
//         productItemId: item.productItemId ?? null,
//         attributeValue: item.attributeValues ?? null,
//         attributeValueId: null,
//         gold: String(gold),
//         goldRate: String(rate),
//         goldType: item.purity ?? null,
//         price: String(parseFloat((gold * rate).toFixed(2))),
//         quantity: String(qty),
//         amount: String(parseFloat((gold * rate).toFixed(2))),
//         tax: String(tax),
//         othercharges: "0",
//         wastage: "0",
//         wastagecharges: "0",
//         total: String(itemTotal),
//         giftId: item.giftId ? String(item.giftId) : null,
//         productDiscount: String(discount),
//         productDiscountAmount: String(discount),
//         data: item.itemType ?? null,
//         returnStatus: "0",
//       };
//     });

//     // ── 11. Coupon discount ───────────────────────────────────
//     let couponDiscount = 0;
//     let couponData = null;

//     if (coupon_code && String(coupon_code).trim()) {
//       const todayStr = new Date().toLocaleDateString("en-CA", {
//         timeZone: "Asia/Kolkata",
//       });
//       const toStr = (d) => {
//         if (!d) return null;
//         if (typeof d === "string") return d.slice(0, 10);
//         const dt = new Date(d);
//         return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
//       };

//       const candidates = await prisma.amigoCouponCode.findMany({
//         where: {
//           status: 0,
//           couponLabel: {
//             equals: String(coupon_code).trim(),
//             mode: "insensitive",
//           },
//         },
//         include: {
//           couponUsers: { select: { userId: true } },
//           couponProducts: { select: { productId: true } },
//         },
//       });

//       couponData =
//         candidates.find((c) => {
//           const from = toStr(c.fromDate);
//           const to = toStr(c.toDate);
//           if (from && from > todayStr) return false;
//           if (to && to < todayStr) return false;
//           if (
//             c.customerScope === "particular" &&
//             !c.couponUsers.some((u) => u.userId === cleanUserId)
//           )
//             return false;
//           return true;
//         }) || null;

//       if (!couponData) {
//         return res
//           .status(200)
//           .json({ text: "Error", message: "Invalid or expired coupon" });
//       }

//       const couponProductIds = couponData.couponProducts.map((p) =>
//         String(p.productId),
//       );
//       const eligibleBase = metalLines
//         .filter(
//           (l) =>
//             couponProductIds.length === 0 ||
//             couponProductIds.includes(l.productId),
//         )
//         .reduce((s, l) => s + l.total, 0);

//       const val = Number(couponData.priceValue || 0);
//       const raw =
//         couponData.discountType === 1 ? (eligibleBase * val) / 100 : val;
//       couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

//       if (couponDiscount <= 0) {
//         return res.status(200).json({
//           text: "Error",
//           message: "Coupon not applicable to items in your cart",
//         });
//       }
//     }

//     // ── 9. Packing / extra charges — door delivery ONLY ───────
//     let extraChargesTotal = 0;
//     if (isDoorDelivery && subTotal > 0) {
//       const chargeBase = Math.max(0, subTotal - couponDiscount);
//       for (const charge of buyExtraCharges) {
//         const val = Number(charge.value || 0);
//         const isPercent = charge.type
//           ? ["percent", "percentage", "%"].includes(
//             String(charge.type).toLowerCase(),
//           )
//           : true;
//         extraChargesTotal += isPercent ? (chargeBase * val) / 100 : val;
//       }
//     }
//     totalOtherCharges += extraChargesTotal;

//     // ── 10. Delivery cost — door delivery ONLY ────────────────
//     let shippingCost = 0;
//     if (isDoorDelivery && subTotal > 0) {
//       shippingCost = isFreeDelivery ? 0 : deliveryCharge;
//     }

//     // ── 12. Referral bonus  (REDEEM DISABLED) ─────────────────
//     const usedReferralBonusAmount = 0;
//     // let usedReferralBonusAmount = 0;
//     // if (Number(use_referral_bonus) === 1 && user.referBy) {
//     //   const referralSettings = await prisma.amigoReferralSettings.findFirst();
//     //   if (
//     //     referralSettings?.saveBonusEnabled === "1" &&
//     //     subTotal >= Number(referralSettings?.minSaveAmount || 0)
//     //   ) {
//     //     usedReferralBonusAmount =
//     //       referralSettings.saveBonusType === "percent"
//     //         ? (subTotal * Number(referralSettings.saveBonusValue || 0)) / 100
//     //         : Number(referralSettings.saveBonusValue || 0);
//     //   }
//     // }

//     // ── 13. Compute totals ────────────────────────────────────
//     const offerAmount = couponDiscount + usedReferralBonusAmount;
//     const netTotal =
//       subTotal + totalWastageCharges + totalHallmark + totalStone;
//     const taxAmount = parseFloat(
//       (((netTotal - offerAmount) * gstPercent) / 100).toFixed(2),
//     );
//     const grandTotal = parseFloat(
//       (
//         netTotal +
//         taxAmount +
//         totalOtherCharges +
//         shippingCost +
//         giftTotal -
//         offerAmount
//       ).toFixed(2),
//     );

//     // ── KYC check ─────────────────────────────────────────────
//     const kycSettings = await prisma.amigoKycSettings.findUnique({
//       where: { type: "BUY_GOLD" },
//     });

//     if (
//       kycSettings &&
//       Number(kycSettings.kycMandatory) === 1 &&
//       grandTotal > Number(kycSettings.minimumAmount)
//     ) {
//       const missing = [];
//       if (kycSettings.aadhaarMandatory && !hasAadhar) missing.push("Aadhaar");
//       if (kycSettings.panMandatory && !hasPan) missing.push("PAN");

//       if (missing.length) {
//         return res.status(200).json({
//           text: "Error",
//           message: `Please complete ${missing.join(", ")} verification to buy above ₹${Number(kycSettings.minimumAmount)}`,
//           data: { redirect: "kyc", navigate: "kyc", missing_kyc: missing },
//         });
//       }
//     }

//     // ── 14. Build summary ─────────────────────────────────────
//     const summary = [
//       { name: "Sub Total", value: subTotal.toFixed(2) },
//       ...(giftTotal > 0
//         ? [{ name: "Gift Card", value: giftTotal.toFixed(2) }]
//         : []),
//       { name: "Wastage Charges", value: totalWastageCharges.toFixed(2) },
//       { name: "Hallmark", value: totalHallmark.toFixed(2) },
//       { name: "Stone Charges", value: totalStone.toFixed(2) },
//       { name: "Net Total", value: netTotal.toFixed(2) },
//       { name: "Offer Amount", value: offerAmount.toFixed(2) },
//       { name: "Tax", value: taxAmount.toFixed(2) },
//       { name: "Other Charges", value: totalOtherCharges.toFixed(2) },
//       { name: "Shipping Cost", value: shippingCost.toFixed(2) },
//       { name: "Total", value: grandTotal.toFixed(2) },
//     ];

//     const toReportData = (rows) =>
//       rows.map((item) => ({
//         name: item.name
//           .toLowerCase()
//           .replace(/ /g, "_")
//           .replace(/[^a-z_]/g, ""),
//         value: item.value,
//       }));

//     const reportData = toReportData(summary);

//     // ── 15. Create order ──────────────────────────────────────
//     const orderNo = await generateOrderNo("BUY", prisma);

//     const order = await prisma.amigoOrders.create({
//       data: {
//         userId: cleanUserId,
//         orderNumber: orderNo,
//         orderType: "buy_gold",
//         metalOrderType: "buy_gold",
//         currentGoldRate: String(currentGoldRate),
//         quantity: "1",
//         price: "0",
//         productId: BigInt(parseInt(cartItems[0]?.productId) || 0),
//         planId: 0,
//         subscriptionId: 0,
//         metalType: "GOLD",
//         gold: String(totalGold),
//         sumtotal: grandTotal,
//         subTotal: String(parseFloat(subTotal.toFixed(2))),
//         tax: taxAmount,
//         othercharges: String(totalOtherCharges),
//         shippingcost: String(shippingCost),
//         wastagecharges: String(totalWastageCharges),
//         hallmarkcharges: String(totalHallmark),
//         stonecharges: String(totalStone),
//         netTotal: String(netTotal),
//         offeramount: String(offerAmount),
//         total: String(grandTotal),
//         claimAmount: "0",
//         shippingcountry: finalShippingAddress?.country ?? "",
//         shippingcity: finalShippingAddress?.city ?? "",
//         shippingstate: finalShippingAddress?.state ?? "",
//         processedNote: "",
//         readyToShipNote: "",
//         shippingNote: "",
//         deliveredNote: "",
//         cancelReqNote: "",
//         cancelledNote: "",
//         note: Buffer.from(""),
//         trackingId: "",
//         paymentType: "online",
//         orderStatus: "Pending",
//         buyGoldPaymentStatus: "Pending",
//         saveGoldPaymentStatus: "Pending",
//         receivedStatus: "0",
//         returnStatus: "0",
//         shippingAddress: JSON.stringify(finalShippingAddress),
//         billingAddress: JSON.stringify(formatBillingAddress(billingAddress)),
//         shippingStatus: "Processing",
//         paymentStatus: 0,
//         latestBuyGold: 2,
//         deliveryMethod: delivery_method ?? "pickup",
//         couponCode: couponData ? couponData.couponLabel : "",
//         notes: notes ?? "",
//         extraChargesValues: JSON.stringify(
//           isDoorDelivery ? buyExtraCharges : [],
//         ),
//         summary: JSON.stringify(summary),
//         initialInvoiceSummary: JSON.stringify(summary),
//         reportData: JSON.stringify(reportData),
//         useReferralBonus: "0", // REDEEM DISABLED
//         usedReferralBonusAmount: "0", // REDEEM DISABLED
//         eligibleStartDate: new Date(),
//         created: new Date(),
//       },
//     });

//     // ── 16. Create order items ────────────────────────────────

//     // strip NUL (0x00) characters from every string, Postgres rejects them
//     const stripNul = (v) => {
//       if (typeof v === "string") return v.replace(/\u0000/g, "");
//       if (Array.isArray(v)) return v.map(stripNul);
//       if (
//         v &&
//         typeof v === "object" &&
//         Object.getPrototypeOf(v) === Object.prototype
//       )
//         return Object.fromEntries(
//           Object.entries(v).map(([k, x]) => [
//             k.replace(/\u0000/g, ""),
//             stripNul(x),
//           ]),
//         );
//       return v;
//     };

//     // order_id is a varchar column, so it must be sent as a string
//     const rows = orderItems.map((item) =>
//       stripNul({ ...item, orderId: String(order.id) }),
//     );

//     try {
//       await prisma.amigoOrderItems.createMany({ data: rows });
//     } catch (itemsErr) {
//       console.error("order items create failed:", itemsErr);
//       await prisma.amigoOrders.update({
//         where: { id: order.id },
//         data: { orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
//       });
//       return res.status(500).json({
//         text: "Error",
//         message: "Could not save order items",
//       });
//     }

//     // Without wallet the full grand total goes to the payment gateway
//     const pendingOrderAmount = grandTotal;
//     const finalSummary = summary;

//     // ── 17. Wallet / Savings redeem  (REDEEM DISABLED) ────────
//     // (wallet redeem block unchanged — still disabled; see your original file)
//     const usedWalletAmount = 0;
//     const usedWalletGold = 0;
//     const usedWalletSilver = 0;

//     // ── 18. Active payment gateway ────────────────────────────
//     const activeGateway = await prisma.amigoPaygateway.findFirst({
//       where: { status: 0, paymode: "Live" },
//       orderBy: { id: "asc" },
//     });

//     // Schema: keyName String[] / keyValue String[]  (parallel arrays)
//     // Older rows may have been saved as a single "{a,b}" style string,
//     // so every value is normalized into a plain string array first.
//     const toStringArray = (v) => {
//       if (Array.isArray(v)) return v.map((x) => String(x ?? "").trim());
//       if (v === null || v === undefined) return [];
//       return String(v)
//         .replace(/[{}"]/g, "")
//         .split(",")
//         .map((x) => x.trim());
//     };

//     // Normalize a key name: "Merchant_ID" / "merchant id" / "MerchantId" → "merchantid"
//     const normKey = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

//     const parseGatewayKeys = (gateway) => {
//       const names = toStringArray(gateway?.keyName);
//       const values = toStringArray(gateway?.keyValue);
//       const result = {};
//       names.forEach((name, i) => {
//         if (name) result[normKey(name)] = values[i] ?? "";
//       });
//       return result;
//     };

//     const gatewayKeys2 = activeGateway ? parseGatewayKeys(activeGateway) : {};

//     // Resolve gateway name → payment method number
//     let quickPaymentMethod = 4;
//     let resolvedGateway = "manual";

//     if (activeGateway) {
//       const gn = (activeGateway.gatewayName || "").toLowerCase();
//       resolvedGateway = activeGateway.gatewayName;
//       if (gn.includes("phonepe")) quickPaymentMethod = 3;
//       else if (gn.includes("razorpay")) quickPaymentMethod = 1;
//       else if (gn.includes("ccavenue") || gn.includes("cc avenue"))
//         quickPaymentMethod = 8;
//       else if (gn.includes("hdfc")) quickPaymentMethod = 2;
//       else if (gn.includes("juspay")) quickPaymentMethod = 6;
//     }

//     // ── 19. Initiate payment ──────────────────────────────────
//     let paymentOrderId = "";
//     let buyPaymentMethod = quickPaymentMethod;
//     let extraPaymentData = {};

//     // REDEEM DISABLED: no "paid by wallet only" path, always go to the gateway
//     const paidByWalletOnly = false;

//     try {
//       switch (String(quickPaymentMethod)) {
//         case "1": {
//           // Razorpay (web: use Razorpay Checkout JS with key_id + order_id)
//           const razorRes = await fetch("https://api.razorpay.com/v1/orders", {
//             method: "POST",
//             headers: {
//               "Content-Type": "application/json",
//               Authorization: `Basic ${Buffer.from(
//                 `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
//               ).toString("base64")}`,
//             },
//             body: JSON.stringify({
//               amount: Math.round(pendingOrderAmount * 100),
//               currency: "INR",
//               receipt: orderNo,
//               notes: { key1: "buy gold", key2: orderNo },
//             }),
//           });
//           const razorData = await razorRes.json();
//           if (!razorData?.id) {
//             throw new Error(
//               `Razorpay order failed: ${razorData?.error?.description || "unknown error"}`,
//             );
//           }
//           paymentOrderId = razorData.id;
//           buyPaymentMethod = 1;
//           extraPaymentData = {
//             payload_data: {
//               key_id: process.env.RAZORPAY_KEY_ID, // public key, needed by Checkout JS
//               order_id: razorData.id,
//               amount: Math.round(pendingOrderAmount * 100),
//               currency: "INR",
//             },
//             phonepe_payload_data: {},
//             sdkpayload: {},
//           };
//           break;
//         }

//         case "3": {
//           // PhonePe needs a fresh merchantOrderId on every attempt
//           const phonePeOrderId = `${orderNo}-${Date.now()}`;
//           paymentOrderId = phonePeOrderId;

//           // Browser return URL (set SITE_URL in .env per environment)
//           const siteUrl = (
//             process.env.SITE_URL || "https://dhandigigold.com"
//           ).replace(/\/+$/, "");

//           const pp = await Promise.race([
//             initiatePaymentWeb({
//               gateway: resolvedGateway,
//               order,
//               userId: cleanUserId,
//               orderId: phonePeOrderId,
//               amount: pendingOrderAmount,
//               returnUrl: `${siteUrl}/payment-status?order_id=${encodeURIComponent(
//                 phonePeOrderId,
//               )}`,
//             }),
//             new Promise((_, reject) =>
//               setTimeout(() => reject(new Error("PhonePe timeout")), 15000),
//             ),
//           ]);

//           // Mobile returns an SDK token. Web needs a redirect URL instead.
//           const hasToken = !!pp?.phonepe_payload_data?.token;
//           const hasRedirect = !!(
//             pp?.payload_data?.redirectUrl ||
//             pp?.phonepe_payload_data?.redirectUrl ||
//             pp?.redirectUrl
//           );
//           if (!hasToken && !hasRedirect) {
//             throw new Error("PhonePe returned no token / redirect url");
//           }

//           buyPaymentMethod = 3;
//           extraPaymentData = {
//             payload_data: pp.payload_data || {},
//             phonepe_payload_data: pp.phonepe_payload_data || {},
//             sdkpayload: pp.sdkpayload || {},
//           };
//           break;
//         }

//         case "8": {
//           // CCAvenue (web: auto-submit a form POST to payment_url with enc_request + access_code)
//           const crypto2 = require("crypto");

//           // Keys are stored in amigo_paygateway.key_name[] / key_value[]
//           const merchantId = String(
//             gatewayKeys2["merchantid"] || gatewayKeys2["merchantid1"] || "",
//           ).trim();
//           const accessCode = String(gatewayKeys2["accesscode"] || "").trim();
//           const workingKey = String(
//             gatewayKeys2["workingkey"] || gatewayKeys2["encryptionkey"] || "",
//           ).trim();

//           const missingKeys = [];
//           if (!merchantId) missingKeys.push("Merchant_ID");
//           if (!accessCode) missingKeys.push("Access_Code");
//           if (!workingKey) missingKeys.push("Working_Key");
//           if (missingKeys.length) {
//             throw new Error(
//               `CCAvenue keys missing in amigo_paygateway: ${missingKeys.join(", ")}. ` +
//               `Found key_name: [${toStringArray(activeGateway?.keyName).join(", ")}]`,
//             );
//           }

//           const baseUrl = String(process.env.BASE_URL || "").replace(/\/+$/, "");
//           if (!baseUrl) {
//             throw new Error("BASE_URL is not set in .env (needed for CCAvenue redirect/cancel URLs)");
//           }

//           paymentOrderId = `CCAVENUE_${orderNo}_${Date.now()}`;

//           const redirectUrl = `${baseUrl}/api/ccavenue-buy-response`;
//           const cancelUrl = `${baseUrl}/api/ccavenue-buy-cancel`;

//           const plainText = [
//             `merchant_id=${merchantId}`,
//             `order_id=${paymentOrderId}`,
//             `currency=INR`,
//             `amount=${pendingOrderAmount.toFixed(2)}`,
//             `redirect_url=${redirectUrl}`,
//             `cancel_url=${cancelUrl}`,
//             `language=EN`,
//             `merchant_param1=${cleanUserId}`,
//             `merchant_param2=${orderNo}`,
//           ].join("&");

//           // CCAvenue standard: key = MD5(working key) (16 bytes), IV = 0x00..0x0f
//           const ccKey = crypto2.createHash("md5").update(workingKey).digest();
//           const ccIv = Buffer.from([
//             0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
//             0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
//           ]);
//           const cipher2 = crypto2.createCipheriv("aes-128-cbc", ccKey, ccIv);
//           let encRequest2 = cipher2.update(plainText, "utf8", "hex");
//           encRequest2 += cipher2.final("hex");

//           buyPaymentMethod = 8;
//           extraPaymentData = {
//             payload_data: {
//               merchant_id: merchantId,
//               access_code: accessCode,
//               enc_request: encRequest2,
//               payment_url:
//                 "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction",
//             },
//             sdkpayload: {},
//             phonepe_payload_data: {},
//           };
//           break;
//         }

//         case "4":
//         default: {
//           paymentOrderId = `CUSTOM_${Date.now()}_${order.id}`;
//           buyPaymentMethod = 4;
//           extraPaymentData = {
//             payload_data: {},
//             phonepe_payload_data: {},
//             sdkpayload: {},
//           };
//           break;
//         }
//       }
//     } catch (gatewayErr) {
//       console.error("Payment gateway error:", gatewayErr);

//       // Any real gateway failing must stop checkout (an empty/fallback payment id can never be paid)
//       if (["1", "3", "8"].includes(String(quickPaymentMethod))) {
//         await prisma.amigoOrders.update({
//           where: { id: order.id },
//           data: { orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
//         });

//         return res.status(502).json({
//           text: "Error",
//           message: "Unable to start payment. Please try again.",
//           // Shown only outside production so you can see the real reason in Postman
//           ...(process.env.NODE_ENV !== "production" && {
//             debug: gatewayErr.message,
//           }),
//         });
//       }

//       paymentOrderId = `FALLBACK_${Date.now()}_${order.id}`;
//       extraPaymentData = {
//         payload_data: {},
//         phonepe_payload_data: {},
//         sdkpayload: {},
//       };
//     }

//     // amount to be paid via gateway (payment status NOT marked paid)
//     await prisma.amigoOrders.update({
//       where: { id: order.id },
//       data: {
//         paidAmount: String(pendingOrderAmount),
//         paymentOrderId: paymentOrderId,
//         paymentGatewayType: resolvedGateway.toLowerCase().trim(),
//       },
//     });

//     // ── 20. Respond (no PDF generation here) ──────────────────
//     res.status(200).json({
//       text: "Success",
//       message: "Order Created successfully",
//       data: {
//         order_id: orderNo,
//         payment_order_id: paymentOrderId,
//         buy_payment_method: String(buyPaymentMethod),
//         payment_use: 1,
//         pending_amount: pendingOrderAmount.toFixed(2),
//         amount_to_pay: pendingOrderAmount.toFixed(2),
//         delivery_method: isDoorDelivery ? "online" : "store-pickup",
//         used_wallet: useWallet,
//         used_wallet_amount: usedWalletAmount.toFixed(2),
//         used_wallet_gold: usedWalletGold.toFixed(4),
//         used_wallet_silver: usedWalletSilver.toFixed(4),
//         sub_total: subTotal.toFixed(2),
//         gift_card_amount: giftTotal.toFixed(2),
//         tax: taxAmount.toFixed(2),
//         wastage_charges: totalWastageCharges.toFixed(2),
//         hallmark_charges: totalHallmark.toFixed(2),
//         stone_charges: totalStone.toFixed(2),
//         net_total: netTotal.toFixed(2),
//         offer_amount: offerAmount.toFixed(2),
//         coupon_discount: couponDiscount.toFixed(2),
//         other_charges: totalOtherCharges.toFixed(2),
//         shipping_cost: shippingCost.toFixed(2),
//         grand_total: grandTotal.toFixed(2),
//         delivery_period: deliveryPeriod,
//         summary: finalSummary,
//         shipping_address: finalShippingAddress,
//         billing_address: formatBillingAddress(billingAddress),
//         payment_required: pendingOrderAmount > 0,
//         payment_status: paidByWalletOnly ? "paid" : "pending",
//         ...extraPaymentData,
//       },
//     });

//     // ── 21. Background work (user is no longer waiting) ───────
//     setImmediate(async () => {
//       try {
//         await createUserActivity({
//           activityType: "DIGIGOLD_PRODUCT_ORDER_CREATED",
//           userId: cleanUserId,
//           orderId: Number(order.id),
//           source: device_diagnostics_info,
//         });
//       } catch (e) {
//         console.error("activity failed:", e.message);
//       }
//     });

//     return;
//   } catch (err) {
//     console.error("web-buy-gold error:", err);
//     if (!res.headersSent) {
//       return res.status(500).json({ text: "Error", message: err.message });
//     }
//   }
// });

// // ----------------------------------------------------------------------------
// // POST /web-user-order-status   (called after the gateway returns to the site)
// //
// // Response convention (payment_status):
// //   1 = paid      2 = failed      0 = pending / unknown
// // Every non-success response also carries data.order_status:
// //   "paid" | "failed" | "pending"
// //
// // Changes in this version:
// //   1. Manual / custom / online-qr gateways can no longer be marked paid from
// //      a client-supplied transaction_id (web checkout never uses them).
// //   2. Razorpay: only marks Failed when every attempt failed; "no payment yet"
// //      or a fetch error stays pending and writes nothing.
// //   3. Razorpay paid transition is claimed atomically so concurrent checks
// //      cannot double-run cart cleanup / invoice / notifications.
// //   4. PhonePe FAILED now returns payment_status 2 (was 0, same as pending).
// //   5. Cart cleanup only removes the checked items that were ordered.
// //   6. Ledger repair on an already-paid order can no longer break the response.
// // ----------------------------------------------------------------------------
// router.post("/web-user-order-status", requireWebUserAuth, async (req, res) => {
//   try {
//     const { user_id, order_id, transaction_id } = req.body;

//     if (!user_id) {
//       return res
//         .status(400)
//         .json({ text: "Error", message: "user_id is required." });
//     }
//     if (!order_id) {
//       return res
//         .status(400)
//         .json({ text: "Error", message: "order_id is required." });
//     }

//     const cleanUserId = Number(user_id);

//     // WEB SECURITY: body user_id must match the logged-in user
//     const authUserId = getAuthUserId(req);
//     if (authUserId && authUserId !== cleanUserId) {
//       return res
//         .status(403)
//         .json({ text: "Error", message: "Unauthorized request" });
//     }

//     // ── 1. Find order by payment_order_id or order_number ─────
//     const order = await prisma.amigoOrders.findFirst({
//       where: {
//         userId: cleanUserId,
//         OR: [
//           { paymentOrderId: String(order_id) },
//           { orderNumber: String(order_id) },
//         ],
//       },
//     });

//     if (!order) {
//       return res.status(404).json({
//         text: "Error",
//         message: "Order not found.",
//         payment_status: 0,
//         data: { order_status: "pending" },
//       });
//     }

//     const paymentGatewayType = (order.paymentGatewayType || "").toLowerCase();

//     // ---- helpers ------------------------------------------------------
//     const baseData = {
//       order_id: String(order.orderNumber),
//       order_db_id: String(order.id),
//     };

//     const pendingResponse = (message) =>
//       res.status(200).json({
//         text: "Success",
//         message,
//         payment_status: 0,
//         data: { ...baseData, order_status: "pending" },
//       });

//     const failedResponse = (message) =>
//       res.status(200).json({
//         text: "Error",
//         message,
//         payment_status: 2,
//         data: { ...baseData, order_status: "failed" },
//       });

//     // cart cleanup + coupon usage (only after a confirmed payment)
//     const finalizePaidOrder = async () => {
//       // only the checked items that were actually ordered
//       await prisma.amigoShoppingCarts.deleteMany({
//         where: {
//           userId: cleanUserId,
//           isChecked: true,
//           OR: [{ cartType: null }, { cartType: { not: "2" } }],
//         },
//       });

//       if (order.couponCode) {
//         const coupon = await prisma.amigoCouponCode.findFirst({
//           where: { couponLabel: order.couponCode },
//         });
//         if (coupon) {
//           await prisma.amigoCouponUser
//             .upsert({
//               where: {
//                 couponId_userId: { couponId: coupon.id, userId: cleanUserId },
//               },
//               update: {},
//               create: { couponId: coupon.id, userId: cleanUserId },
//             })
//             .catch(() => { });
//         }
//       }
//     };

//     // invoice + notification (only after a confirmed payment)
//     const sendPaidNotifications = async () => {
//       const paidOrder = { ...order, paymentStatus: 1 };
//       try {
//         await generateBuyOrderInvoicePdf({
//           order: paidOrder,
//           userId: cleanUserId,
//         });
//       } catch (invoiceErr) {
//         console.error("Buy invoice generation failed:", invoiceErr);
//       }

//       await sendBuyOrderSuccessNotification({
//         order: paidOrder,
//         userId: cleanUserId,
//       }).catch((err) => {
//         console.error("Buy success notification error:", err.message);
//       });
//     };

//     const buildSuccessResponse = async (txnId) => {
//       const freshOrder = await prisma.amigoOrders.findUnique({
//         where: { id: order.id },
//       });
//       const successData = await buildPaymentSuccessData(patchOrder(freshOrder), {
//         txnId: txnId ?? null,
//       });
//       return res.status(200).json({
//         text: "Success",
//         message: "Your order has been placed successfully",
//         payment_status: 1,
//         data: { ...baseData, ...successData, order_status: "paid" },
//       });
//     };

//     // ── 2. Already paid — return early ────────────────────────
//     if (order.paymentStatus == 1) {
//       // REDEEM DISABLED: await applyPendingWalletDeduction(prisma, order);
//       let pp = null;
//       try {
//         pp = JSON.parse(order.transactionDetails || "null");
//       } catch { }

//       // ledger repair must never break the success response
//       try {
//         console.log(
//           "[web-order-status] already paid, ledger repair, txn:",
//           pp?.paymentDetails?.[0]?.transactionId,
//         );
//         console.log("[ledger] ensureLedgerRow order", order.id);
//         if (pp) await ensureLedgerRow(order, pp);
//       } catch (ledgerErr) {
//         console.error("[web-order-status] ledger repair failed:", ledgerErr);
//       }

//       return buildSuccessResponse(null);
//     }

//     // ── 3. manual / custom / online-qr gateways ───────────────
//     // The web checkout only supports PhonePe, Razorpay and CCAvenue.
//     // A client-supplied transaction_id must NEVER mark an order as paid,
//     // so these gateway types just report "pending" and write nothing.
//     if (
//       paymentGatewayType === "online-qr" ||
//       paymentGatewayType === "manual" ||
//       paymentGatewayType === "wallet" ||
//       paymentGatewayType === "custom" ||
//       paymentGatewayType === "bank transfer" ||
//       paymentGatewayType === ""
//     ) {
//       return pendingResponse("Payment not completed.");
//     }

//     // ── 4. Razorpay ───────────────────────────────────────────
//     if (paymentGatewayType === "razorpay") {
//       let razorData = null;

//       try {
//         const razorRes = await fetch(
//           `https://api.razorpay.com/v1/orders/${order.paymentOrderId}/payments`,
//           {
//             method: "GET",
//             headers: {
//               Authorization: `Basic ${Buffer.from(
//                 `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
//               ).toString("base64")}`,
//             },
//           },
//         );
//         razorData = await razorRes.json();
//       } catch (e) {
//         console.error("Razorpay status check error:", e);
//       }

//       // network / API problem: do not touch the order, stay pending
//       if (!razorData || !Array.isArray(razorData.items)) {
//         return res.status(200).json({
//           text: "Error",
//           message: "Payment verification failed.",
//           payment_status: 0,
//           data: { ...baseData, order_status: "pending" },
//         });
//       }

//       const attempts = razorData.items;
//       const captured = attempts.find((p) => p.status === "captured");

//       // 4a. captured → paid (claim the transition atomically)
//       if (captured) {
//         const claim = await prisma.amigoOrders.updateMany({
//           where: { id: order.id, paymentStatus: { not: 1 } },
//           data: {
//             paymentStatus: 1,
//             orderStatus: "Processing",
//             buyGoldPaymentStatus: "Paid",
//             transactionDetails: JSON.stringify(razorData),
//             checked: 1,
//           },
//         });

//         // only the request that actually flipped the order does the side effects
//         if (claim.count === 1) {
//           await finalizePaidOrder();
//           await sendPaidNotifications();
//         }

//         return buildSuccessResponse(captured.id);
//       }

//       // 4b. every attempt failed → failed
//       const allFailed =
//         attempts.length > 0 && attempts.every((p) => p.status === "failed");

//       if (allFailed) {
//         await prisma.amigoOrders.updateMany({
//           where: { id: order.id, paymentStatus: { not: 1 } },
//           data: {
//             paymentStatus: 2,
//             orderStatus: "Failed",
//             buyGoldPaymentStatus: "Failed",
//             transactionDetails: JSON.stringify(razorData),
//             checked: 1,
//           },
//         });

//         return failedResponse("Payment failed.");
//       }

//       // 4c. no attempt yet, or created / authorized → still pending
//       return pendingResponse("Payment pending.");
//     }

//     // ── 5. PhonePe ────────────────────────────────────────────
//     if (paymentGatewayType.includes("phonepe")) {
//       try {
//         const { client } = await getPhonePeClient();
//         const ppResponse = await client.getOrderStatus(order.paymentOrderId);
//         const state = (ppResponse.state || "").toUpperCase();

//         console.log(
//           "[web-order-status] PhonePe state:",
//           state,
//           "orderId:",
//           order.paymentOrderId,
//         );
//         console.log("[verifyPhonePeSaveOrder] full:", JSON.stringify(pp)); // <-- add here

//         console.log("[verifyPhonePeSaveOrder] PhonePe:", {
//           orderNo,
//           state,
//           amount: pp?.amount,
//         });

//         if (state === "COMPLETED") {
//           // markBuyOrderPaid should be idempotent (the webhook calls it too)
//           const { txnId } = await markBuyOrderPaid(order, ppResponse);
//           return buildSuccessResponse(
//             txnId || ppResponse?.paymentDetails?.[0]?.transactionId || null,
//           );
//         }

//         if (state === "FAILED") {
//           const updated = await prisma.amigoOrders.updateMany({
//             where: { id: order.id, paymentStatus: { not: 1 } },
//             data: {
//               paymentStatus: 2,
//               orderStatus: "Failed",
//               buyGoldPaymentStatus: "Failed",
//             },
//           });

//           // notify once, only for the request that flipped the order
//           if (updated.count === 1) {
//             await sendNotification({
//               message_type: "push",
//               purpose: "payment_failed",
//               userId: cleanUserId,
//               applicationType: "customer_application",
//             }).catch(() => { });
//           }

//           return failedResponse("Payment failed.");
//         }

//         // PENDING
//         return pendingResponse("Payment pending.");
//       } catch (ppErr) {
//         console.error("[web-order-status] PhonePe check failed:", ppErr);
//         return res.status(200).json({
//           text: "Error",
//           message: "Payment verification failed.",
//           payment_status: 0,
//           data: { ...baseData, order_status: "pending" },
//         });
//       }
//     }

//     // ── 6. CCAvenue (order is marked paid by your ccavenue-buy-response callback) ──
//     if (paymentGatewayType === "ccavenue") {
//       // order.paymentStatus != 1 here (already-paid case returned above)
//       if (Number(order.paymentStatus) === 2) {
//         return failedResponse("Payment failed.");
//       }
//       return pendingResponse("Payment pending.");
//     }

//     // ── 7. Fallback ───────────────────────────────────────────
//     return pendingResponse("Payment status unknown.");
//   } catch (err) {
//     console.error("web-user-order-status error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });

// router.post("/phonepe-buy-webhook", async (req, res) => {
//   try {
//     const merchantOrderId =
//       req.body?.payload?.merchantOrderId || req.body?.payload?.originalMerchantOrderId;
//     if (!merchantOrderId) return res.sendStatus(200);

//     // Don't trust the body: re-fetch the status from PhonePe
//     const { client } = await getPhonePeClient();
//     const pp = await client.getOrderStatus(merchantOrderId);

//     const order = await prisma.amigoOrders.findFirst({
//       where: { paymentOrderId: merchantOrderId },
//     });
//     if (order && String(pp.state).toUpperCase() === "COMPLETED") {
//       await markBuyOrderPaid(order, pp);
//     } else if (order && String(pp.state).toUpperCase() === "FAILED") {
//       await prisma.amigoOrders.updateMany({
//         where: { id: order.id, paymentStatus: { not: 1 } },
//         data: { paymentStatus: 2, orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
//       });
//     }
//     return res.sendStatus(200);
//   } catch (e) {
//     console.error("phonepe webhook:", e.message);
//     return res.sendStatus(500); // PhonePe will retry
//   }
// });

// router.post("/web-validate-coupon", requireWebUserAuth, async (req, res) => {
//   try {
//     const { user_id, coupon_code } = req.body;

//     if (!user_id) {
//       return res.status(400).json({ text: "Error", message: "user_id is required" });
//     }

//     const code = String(coupon_code || "").trim();
//     if (!code) {
//       return res.status(200).json({ text: "Error", message: "Please enter a coupon code" });
//     }

//     const cleanUserId = Number(user_id);

//     const authUserId = getAuthUserId(req);
//     if (authUserId && authUserId !== cleanUserId) {
//       return res.status(403).json({ text: "Error", message: "Unauthorized request" });
//     }

//     const cartItems = await prisma.amigoShoppingCarts.findMany({
//       where: {
//         userId: cleanUserId,
//         isChecked: true,
//         OR: [{ cartType: null }, { cartType: { not: "2" } }],
//       },
//     });

//     if (!cartItems.length) {
//       return res.status(200).json({ text: "Error", message: "No Products in Cart" });
//     }

//     // same base as /web-buy-gold: non-gift items, item.total
//     const metalLines = cartItems
//       .filter(
//         (item) =>
//           String(item.itemType || "").toLowerCase() !== "gift" &&
//           !(Number(item.giftId || 0) > 0),
//       )
//       .map((item) => ({
//         productId: String(item.productId),
//         total: Number(item.total || 0),
//       }));

//     const todayStr = new Date().toLocaleDateString("en-CA", {
//       timeZone: "Asia/Kolkata",
//     });
//     const toStr = (d) => {
//       if (!d) return null;
//       if (typeof d === "string") return d.slice(0, 10);
//       const dt = new Date(d);
//       return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
//     };

//     const candidates = await prisma.amigoCouponCode.findMany({
//       where: {
//         status: 0,
//         couponLabel: { equals: code, mode: "insensitive" },
//       },
//       include: {
//         couponUsers: { select: { userId: true } },
//         couponProducts: { select: { productId: true } },
//       },
//     });

//     const couponData =
//       candidates.find((c) => {
//         const from = toStr(c.fromDate);
//         const to = toStr(c.toDate);
//         if (from && from > todayStr) return false;
//         if (to && to < todayStr) return false;
//         if (
//           c.customerScope === "particular" &&
//           !c.couponUsers.some((u) => u.userId === cleanUserId)
//         )
//           return false;
//         return true;
//       }) || null;

//     if (!couponData) {
//       return res.status(200).json({ text: "Error", message: "Invalid or expired coupon" });
//     }

//     const couponProductIds = couponData.couponProducts.map((p) => String(p.productId));
//     const eligibleBase = metalLines
//       .filter(
//         (l) => couponProductIds.length === 0 || couponProductIds.includes(l.productId),
//       )
//       .reduce((s, l) => s + l.total, 0);

//     const val = Number(couponData.priceValue || 0);
//     const raw = couponData.discountType === 1 ? (eligibleBase * val) / 100 : val;
//     const couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

//     if (couponDiscount <= 0) {
//       return res.status(200).json({
//         text: "Error",
//         message: "Coupon not applicable to items in your cart",
//       });
//     }

//     return res.status(200).json({
//       text: "Success",
//       message: "Coupon applied",
//       data: {
//         coupon_code: couponData.couponLabel,
//         discount_type: couponData.discountType === 1 ? "percent" : "flat",
//         discount_value: val,
//         eligible_base: eligibleBase.toFixed(2),
//         coupon_discount: couponDiscount.toFixed(2),
//       },
//     });
//   } catch (err) {
//     console.error("web-validate-coupon error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });


// // Always returns a guaranteed absolute URL
// const getSiteUrl = () => {
//   let u = String(process.env.SITE_URL || "https://dhandigigold.com").trim();

//   // Fallback if env is empty, literal undefined/null, or accidentally written as a path
//   if (!u || u === "undefined" || u === "null" || u.startsWith("/")) {
//     u = "https://dhandigigold.com";
//   }

//   // Prepend https:// if protocol is missing
//   if (!/^https?:\/\//i.test(u)) {
//     u = `https://${u}`;
//   }

//   return u.replace(/\/+$/, "");
// };

// const redirectToPaymentStatus = (res, orderId, reason) => {
//   const baseUrl = getSiteUrl();
//   // Explicitly construct absolute URL to prevent relative path resolution bugs
//   const url = new URL(`${baseUrl}/payment-status`);

//   if (orderId) {
//     url.searchParams.set("order_id", String(orderId));
//   }
//   if (reason) {
//     url.searchParams.set("reason", reason);
//   }

//   console.log("[Redirect] Redirecting to:", url.toString());
//   return res.redirect(303, url.toString());
// };

// router.post(
//   "/ccavenue-buy-cancel",
//   require("express").urlencoded({ extended: false }),
//   async (req, res) => {
//     let returnId = "";
//     try {
//       const encResp = req.body?.encResp;
//       if (!encResp) return redirectToPaymentStatus(res, "", "cancelled");

//       const toArr = (v) =>
//         Array.isArray(v)
//           ? v.map((x) => String(x ?? "").trim())
//           : v == null
//             ? []
//             : String(v).replace(/[{}"]/g, "").split(",").map((x) => x.trim());
//       const norm = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

//       const gateways = await prisma.amigoPaygateway.findMany({
//         where: { status: 0 },
//         orderBy: { id: "asc" },
//       });
//       const isCC = (g) => /cc\s*avenue/i.test(g.gatewayName || "");
//       const gw =
//         gateways.find((g) => String(g.paymode || "").toLowerCase() === "live" && isCC(g)) ||
//         gateways.find(isCC);
//       if (!gw) throw new Error("CCAvenue gateway not found");

//       const names = toArr(gw.keyName);
//       const values = toArr(gw.keyValue);
//       const keys = {};
//       names.forEach((n, i) => { if (n) keys[norm(n)] = values[i] ?? ""; });
//       const workingKey = String(keys.workingkey || keys.encryptionkey || "").trim();
//       if (!workingKey) throw new Error("CCAvenue working key missing");

//       const key = crypto.createHash("md5").update(workingKey).digest();
//       const iv = Buffer.from("000102030405060708090a0b0c0d0e0f", "hex");
//       const d = crypto.createDecipheriv("aes-128-cbc", key, iv);
//       const plain = d.update(String(encResp), "hex", "utf8") + d.final("utf8");
//       const data = Object.fromEntries(new URLSearchParams(plain));

//       const or = [];
//       if (data.order_id) or.push({ paymentOrderId: String(data.order_id) });
//       if (data.merchant_param2) or.push({ orderNumber: String(data.merchant_param2) });

//       const order = or.length
//         ? await prisma.amigoOrders.findFirst({ where: { OR: or } })
//         : null;

//       if (!order) {
//         return redirectToPaymentStatus(res, data.order_id || "", "cancelled");
//       }

//       // use paymentOrderId so it matches what /web-user-order-status looks up
//       returnId = order.paymentOrderId || order.orderNumber;

//       await prisma.amigoOrders.updateMany({
//         where: { id: order.id, paymentStatus: { not: 1 } },
//         data: {
//           paymentStatus: 2,
//           orderStatus: "Failed",
//           buyGoldPaymentStatus: "Failed",
//           transactionDetails: JSON.stringify(data),
//         },
//       });

//       return redirectToPaymentStatus(res, returnId, "cancelled");
//     } catch (err) {
//       console.error("[ccavenue-cancel] error:", err.message);
//       return redirectToPaymentStatus(res, returnId, "cancelled");
//     }
//   },
// );

// router.post(
//   "/ccavenue-buy-response",
//   require("express").urlencoded({ extended: false }),
//   async (req, res) => {
//     let returnId = "";

//     try {
//       const encResp = req.body?.encResp;
//       if (!encResp) {
//         console.error("[ccavenue-response] no encResp in body");
//         return redirectToPaymentStatus(res, "", "no_response");
//       }

//       // ── 1. Working key from amigo_paygateway ──
//       const toArr = (v) =>
//         Array.isArray(v)
//           ? v.map((x) => String(x ?? "").trim())
//           : v == null
//             ? []
//             : String(v).replace(/[{}"]/g, "").split(",").map((x) => x.trim());
//       const norm = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

//       const gateways = await prisma.amigoPaygateway.findMany({
//         where: { status: 0 },
//         orderBy: { id: "asc" },
//       });
//       const isCC = (g) => /cc\s*avenue/i.test(g.gatewayName || "");
//       const gw =
//         gateways.find((g) => String(g.paymode || "").toLowerCase() === "live" && isCC(g)) ||
//         gateways.find(isCC);
//       if (!gw) throw new Error("CCAvenue gateway not found");

//       const names = toArr(gw.keyName);
//       const values = toArr(gw.keyValue);
//       const keys = {};
//       names.forEach((n, i) => { if (n) keys[norm(n)] = values[i] ?? ""; });
//       const workingKey = String(keys.workingkey || keys.encryptionkey || "").trim();
//       if (!workingKey) throw new Error("CCAvenue working key missing");

//       // ── 2. Decrypt ──
//       const key = crypto.createHash("md5").update(workingKey).digest();
//       const iv = Buffer.from("000102030405060708090a0b0c0d0e0f", "hex");
//       const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
//       const plain = decipher.update(String(encResp), "hex", "utf8") + decipher.final("utf8");
//       const data = Object.fromEntries(new URLSearchParams(plain));

//       console.log("[ccavenue-response] decrypted:", {
//         order_id: data.order_id,
//         order_status: data.order_status,
//         tracking_id: data.tracking_id,
//         amount: data.amount,
//         merchant_param2: data.merchant_param2,
//         failure_message: data.failure_message,
//       });

//       // ── 3. Find order ──
//       const or = [];
//       if (data.order_id) or.push({ paymentOrderId: String(data.order_id) });
//       if (data.merchant_param2) or.push({ orderNumber: String(data.merchant_param2) });

//       const order = or.length
//         ? await prisma.amigoOrders.findFirst({ where: { OR: or } })
//         : null;

//       if (!order) {
//         console.error("[ccavenue-response] order not found:", data.order_id);
//         return redirectToPaymentStatus(res, data.order_id || "", "order_not_found");
//       }

//       // same id that /web-user-order-status looks up
//       returnId = order.paymentOrderId || order.orderNumber;

//       // duplicate callback / refresh
//       if (Number(order.paymentStatus) === 1) {
//         return redirectToPaymentStatus(res, returnId);
//       }

//       const status = String(data.order_status || "").toLowerCase();

//       // ── 4. SUCCESS ──
//       if (status === "success") {
//         const paidAmt = Number(data.amount || 0);
//         const expected = Number(order.paidAmount || order.total || 0);

//         if (Math.abs(paidAmt - expected) > 0.01) {
//           console.error(
//             `[ccavenue-response] amount mismatch order ${order.id}: paid ${paidAmt} vs expected ${expected}`,
//           );
//           await prisma.amigoOrders.updateMany({
//             where: { id: order.id, paymentStatus: { not: 1 } },
//             data: {
//               paymentStatus: 2,
//               orderStatus: "Failed",
//               buyGoldPaymentStatus: "Failed",
//               transactionDetails: JSON.stringify(data),
//             },
//           });
//           return redirectToPaymentStatus(res, returnId, "amount_mismatch");
//         }

//         const ppShape = {
//           state: "COMPLETED",
//           orderId: order.paymentOrderId,
//           amount: Math.round(paidAmt * 100),
//           paymentDetails: [
//             {
//               transactionId: data.tracking_id || data.bank_ref_no || "",
//               paymentMode: data.payment_mode || "CCAVENUE",
//               state: "COMPLETED",
//               amount: Math.round(paidAmt * 100),
//               timestamp: Date.now(),
//               ccavenue: data,
//             },
//           ],
//         };

//         await markBuyOrderPaid(order, ppShape);
//         return redirectToPaymentStatus(res, returnId);
//       }

//       // ── 5. Aborted / Failure / Invalid / Timeout ──
//       // "Aborted" = user cancelled on the bank page; treat as cancelled
//       const reason = status === "aborted" ? "cancelled" : "failed";

//       await prisma.amigoOrders.updateMany({
//         where: { id: order.id, paymentStatus: { not: 1 } },
//         data: {
//           paymentStatus: 2,
//           orderStatus: "Failed",
//           buyGoldPaymentStatus: "Failed",
//           transactionDetails: JSON.stringify(data),
//         },
//       });

//       return redirectToPaymentStatus(res, returnId, reason);
//     } catch (err) {
//       console.error("[ccavenue-response] error:", err);
//       // returnId is set once the order is found, so the page can still check it
//       return redirectToPaymentStatus(res, returnId, "server_error");
//     }
//   },
// );

// const normalizeSaveStatus = (o) => {
//   const pay = String(o.paymentStatus || "").toLowerCase();
//   const ord = String(o.orderStatus || "").toLowerCase();

//   if (["success", "paid"].includes(pay) || ord === "paid") return "success";
//   if (pay === "cancelled" || ord === "cancelled") return "cancelled";
//   if (["failed", "failure"].includes(pay) || ord === "failed") return "failed";
//   return "pending";
// };

// // Bonus wallet credit, given only after the payment is confirmed
// async function creditSaveBonus(order) {
//   const offers = await prisma.amigoDigiOrderExtraBonusSettings.findMany({
//     where: {
//       status: { in: ["active", "Active"] },
//       OR: [
//         { metalType: String(order.metalType).toLowerCase() },
//         { metalType: String(order.metalType) },
//         { metalType: "both" },
//         { metalType: null },
//       ],
//     },
//   });

//   let bonus = 0;
//   for (const offer of offers) {
//     if (offer.fromDate && offer.toDate) {
//       const from = new Date(offer.fromDate);
//       const to = new Date(offer.toDate);
//       to.setHours(23, 59, 59, 999);
//       const orderDate = new Date(order.orderDate || order.createdAt);
//       if (orderDate < from || orderDate > to) continue;
//     }
//     if (Number(order.amount) < Number(offer.minimumOrderAmount || 0)) continue;
//     if (offer.taxFree == 1 || offer.taxFree === true) continue;
//     const amt = Number(offer.bonusAmount || 0);
//     if (amt > 0) bonus += amt;
//   }

//   if (bonus <= 0) return;

//   const BONUS_TXN_TYPE = "offer_bonus"; // from your enum

//   const already = await prisma.digiWalletTransaction.findFirst({
//     where: { refOrderId: order.id, txnType: BONUS_TXN_TYPE },
//   });
//   if (already) return;

//   const wallet = await prisma.amigoDigiWallet.upsert({
//     where: { userId: order.userId },
//     update: { balance: { increment: bonus } },
//     create: { userId: order.userId, balance: bonus },
//   });

//   await prisma.digiWalletTransaction.create({
//     data: {
//       userId: order.userId,
//       item: "bonus_offer",
//       status: "success",
//       metalType: String(order.metalType || "gold").toLowerCase(),
//       txnType: BONUS_TXN_TYPE,
//       creditType: "credit",
//       amount: bonus,
//       goldGrams: 0,
//       balanceAfter: Number(wallet.balance),
//       interestBaseAfter: 0,
//       orderType: order.orderType,
//       refOrderId: order.id,
//       notes: `Bonus credit for order ${order.orderNo}`,
//     },
//   });
// }

// // ── ONE route: CCAvenue (success + cancel) and the PhonePe webhook ─────────
// router.all("/web-save-payment-response", async (req, res) => {
//   const body = req.body || {};
//   let orderNo = String(req.query.order || "").trim();

//   const goToStatus = (status) =>
//     res.redirect(
//       303, // switches POST -> GET on the status page
//       `${SITE_URL}/payment-status?order=${encodeURIComponent(orderNo)}&type=save&status=${status}`,
//     );

//   try {
//     // ───────────── CCAvenue (success or cancel) ─────────────
//     if (body.encResp) {
//       const { workingKey } = await getCCavenueKeys();
//       const info = Object.fromEntries(
//         new URLSearchParams(ccDecrypt(body.encResp, workingKey)),
//       );

//       console.log("[web-save-payment-response] CCAvenue:", {
//         order_id: info.order_id,
//         order_status: info.order_status,
//         amount: info.amount,
//         tracking_id: info.tracking_id,
//       });

//       orderNo = String(info.order_id || orderNo).trim();

//       // CHANGED: findUnique -> findFirst
//       const order = await prisma.digigoldOrder.findFirst({
//         where: { orderNo },
//         select: { totalAmount: true },
//       });

//       if (!order) {
//         console.error("[web-save-payment-response] order not found:", orderNo);
//         return goToStatus("failed");
//       }

//       const status = String(info.order_status || "").toLowerCase();

//       if (status === "success") {
//         const paid = Number(info.amount);
//         const expected = Number(order.totalAmount);

//         if (!Number.isFinite(paid) || Math.abs(paid - expected) > 0.01) {
//           console.error("[web-save-payment-response] AMOUNT MISMATCH", {
//             orderNo,
//             paid,
//             expected,
//           });
//           return goToStatus("failed");
//         }

//         await onSavePaymentSuccess(orderNo, {
//           trackingId: info.tracking_id || null,  // gateway order ID
//           bankRefNo: info.bank_ref_no || null,   // bank reference / UTR
//           gatewayResponse: JSON.stringify(info), // raw response
//         });
//         return goToStatus("success");
//       }

//       // Aborted = user cancelled, anything else = failed
//       const finalState = status === "aborted" ? "cancelled" : "failed";

//       await prisma.digigoldOrder.updateMany({
//         where: { orderNo, paymentStatus: "pending" },
//         data: { paymentStatus: finalState, orderStatus: finalState },
//       });

//       return goToStatus(finalState);
//     }

//     // ───────────── PhonePe webhook (server to server) ─────────────
//     const webhookOrderNo = body?.payload?.merchantOrderId;

//     if (webhookOrderNo) {
//       // The body is not trusted: only the order number is used,
//       // and PhonePe is asked directly for the real state.
//       const state = await verifyPhonePeSaveOrder(String(webhookOrderNo).trim());
//       console.log("[web-save-payment-response] webhook:", webhookOrderNo, state);
//       return res.status(200).json({ ok: true });
//     }

//     // ───────────── PhonePe browser return (if ever pointed here) ─────────────
//     if (orderNo) {
//       // CHANGED: only run the PhonePe check for PhonePe orders
//       const o = await prisma.digigoldOrder.findFirst({
//         where: { orderNo },
//         select: { gatewayName: true, paymentType: true },
//       });
//       const isPhonePe = String(o?.gatewayName || o?.paymentType || "")
//         .toLowerCase()
//         .includes("phonepe");

//       if (isPhonePe) {
//         const state = await verifyPhonePeSaveOrder(orderNo);
//         return goToStatus(state);
//       }
//       return goToStatus("pending"); // status page re-checks with the server
//     }

//     console.error("[web-save-payment-response] no order number in request");
//     return goToStatus("failed");
//   } catch (err) {
//     console.error("[web-save-payment-response]", err);

//     // A webhook must get a non-200 so PhonePe retries it
//     if (body?.payload?.merchantOrderId) {
//       return res.status(500).json({ ok: false });
//     }

//     return goToStatus("pending"); // the status page re-checks with the server
//   }
// });

// async function ensureSaveLedgerRow(order) {
//   const metal = String(order.metalType || "gold").toLowerCase();
//   const transactionId = String(order.txnId || `SAVE-${order.orderNo}`).slice(0, 50);

//   const exists = await prisma.digiWalletTransaction.findUnique({
//     where: { transactionId },
//   });
//   if (exists) return;

//   const last = await prisma.digiWalletTransaction.findFirst({
//     where: { userId: order.userId, metalType: metal },
//     orderBy: { id: "desc" },
//     select: { balanceAfter: true, interestBaseAfter: true },
//   });
//   const grams = Number(order.goldGrams || 0);

//   await prisma.digiWalletTransaction.create({
//     data: {
//       userId: order.userId,
//       transactionId,
//       item: order.orderType === "sip" ? `sip_${metal}` : `save_${metal}`,
//       status: "success",
//       metalType: metal,
//       txnType: "wallet_amount",  // copy from markSaveOrderPaid
//       creditType: "credit",                     // DigiCreditType value
//       amount: order.totalAmount ?? order.amount,
//       goldGrams: grams,
//       goldRate: order.goldRate,
//       balanceAfter: Number(last?.balanceAfter ?? 0) + grams,
//       interestBaseAfter: Number(last?.interestBaseAfter ?? 0) + grams,
//       orderType: order.orderType,
//       refOrderId: order.id,
//       notes: `Order ${order.orderNo}`,
//     },
//   });
// }

// async function onSavePaymentSuccess(orderNo, gw = {}) {
//   // ── 1. Gateway details ────────────────────────────────────────────────
//   // CCAvenue: the route can pass { trackingId, bankRefNo, gatewayResponse }.
//   // PhonePe (webhook / status route): nothing is passed, so ask PhonePe here.
//   // This never blocks the payment: if it fails, the order is still marked paid.
//   if (!gw.gatewayResponse) {
//     try {
//       const o = await prisma.digigoldOrder.findFirst({
//         where: { orderNo },
//         select: { gatewayName: true, paymentType: true },
//       });

//       const isPhonePe = String(o?.gatewayName || o?.paymentType || "")
//         .toLowerCase()
//         .includes("phonepe");

//       if (isPhonePe) {
//         const { client } = await getPhonePeClient();
//         const pp = await client.getOrderStatus(orderNo);
//         const detail = Array.isArray(pp?.paymentDetails)
//           ? pp.paymentDetails[0]
//           : null;

//         gw = {
//           trackingId: pp?.orderId || null, // gateway order ID
//           bankRefNo: detail?.transactionId || detail?.rail?.utr || null, // transaction ID / UTR
//           gatewayResponse: JSON.stringify(pp), // raw response
//         };
//       }
//     } catch (e) {
//       console.error("[onSavePaymentSuccess] gateway details fetch failed:", e);
//     }
//   }

//   // Columns that store the gateway details.
//   // gatewayResponse exists (your mobile code writes it). Rename the other two
//   // to your real column names, or delete the lines if the columns don't exist.
//   const gwFields = {
//         gatewayResponse: gw.gatewayResponse ?? null,
//         txnId: gw.bankRefNo ?? null,            // transaction ID / UTR
//         gatewayOrderId: gw.trackingId ?? null,  // gateway order ID
//   };

//   // ── 2. Claim the order (idempotent: only the first caller proceeds) ───
//   // "cancelled" is included so a late successful payment is not ignored.
//   // A "success" order is never claimed again.
//   const claimed = await prisma.digigoldOrder.updateMany({
//     where: {
//       orderNo,
//       paymentStatus: { in: ["pending", "failed", "cancelled"] },
//     },
//     data: {
//       paymentStatus: "success",
//       orderStatus: "paid",
//       ...gwFields,
//     },
//   });
//   if (claimed.count === 0) return;

//   // orderNo is not @unique, so findFirst
//   const order = await prisma.digigoldOrder.findFirst({ where: { orderNo } });
//   if (!order) return;

//   // ── 3. SIP: first installment paid -> activate the subscription ───────
//   if (order.orderType === "sip" && order.sipSubscriptionDbId) {
//     try {
//       await prisma.digigoldSipSubscription.updateMany({
//         where: { id: order.sipSubscriptionDbId, status: "pending" },
//         data: { status: "active" },
//       });
//     } catch (e) {
//       console.error("[onSavePaymentSuccess] SIP activate failed:", e);
//     }
//   }

//   // ── 4. DigiTransaction: update the pending row, else create it ────────
//   try {
//     const existingTxn = await prisma.digiTransaction.findFirst({
//       where: { orderId: order.id },
//     });

//     // Same gateway fields, so the admin Gateway tab shows them.
//     // Rename to your real digiTransaction column names (transactionId etc.).
//     const txnGwFields = {
//       // gatewayResponse: gw.gatewayResponse ?? null,
//       // // transactionId: gw.bankRefNo ?? null,
//       // // gatewayOrderId: gw.trackingId ?? null,
//       txnId: gw.bankRefNo ?? null,
//     };

//     if (existingTxn) {
//       await prisma.digiTransaction.update({
//         where: { id: existingTxn.id },
//         data: { paymentStatus: "success", ...txnGwFields },
//       });
//     } else {
//       await prisma.digiTransaction.create({
//         data: {
//           orderId: order.id,
//           userId: order.userId,
//           orderNo: order.orderNo,
//           metalType: order.metalType,
//           orderType: order.orderType,
//           amount: order.amount,
//           gst: order.gst,
//           totalAmount: order.totalAmount,
//           goldRate: order.goldRate,
//           goldGrams: order.goldGrams,
//           paymentType: order.paymentType,
//           paymentStatus: "success",
//           gatewayName: order.gatewayName,
//           ...txnGwFields,
//           ...(order.orderType === "sip" && {
//             sipInstNo: order.sipInstallmentNo,
//           }),
//         },
//       });
//     }
//   } catch (e) {
//     console.error("[onSavePaymentSuccess] DigiTransaction failed:", e);
//   }

//   // ── 5. Bonus wallet credit (after the payment is confirmed) ───────────
//   try {
//     await creditSaveBonus(order);
//   } catch (e) {
//     console.error("[onSavePaymentSuccess] bonus credit failed:", e);
//   }

//   // ---- Credit grams ----------------------------------------------------
//   // Still the placeholder: paste the grams-credit part of markSaveOrderPaid
//   // (from app-save-payment-response) here.
//   // ----------------------------------------------------------------------
//     // ---- Credit grams / ledger row ---------------------------------------
//   try {
//     await ensureSaveLedgerRow(order);
//   } catch (e) {
//     if (e?.code !== "P2002") {
//       console.error("[onSavePaymentSuccess] ledger failed:", e);
//     }
//   }
//   // If your mobile markSaveOrderPaid also increments amigoUsers.goldSavings /
//   // silverSavings, add the same increment here.
//   // ----------------------------------------------------------------------

//   // ── 6. Referral bonus (only the claiming caller reaches this line) ────
//   try {
//     await giveSaveReferralBonuses({ userId: order.userId, order });
//   } catch (e) {
//     console.error("[SAVE REF BONUS]", e);
//   }
// }
// function extractSaveTxnId(gr) {
//   if (!gr) return null;
//   try {
//     const d = typeof gr === "string" ? JSON.parse(gr) : gr;
//     return extractUtr(d) || d.bank_ref_no || d.tracking_id || null;
//   } catch {
//     return null;
//   }
// }
// // ── GET /web-save-order-status?order=<orderNo> ─────────────────────────────
// router.get("/web-save-order-status", requireWebUserAuth, async (req, res) => {
//   try {
//     const userId = Number(getAuthUserId(req));
//     const orderNo = String(
//       req.query.order || req.body?.order || req.body?.order_no || "",
//     ).trim();

//     if (!userId) {
//       return res
//         .status(200)
//         .json({ status: false, success: false, message: "Unauthorized" });
//     }

//     if (!orderNo) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Order number is required",
//       });
//     }

//     const orderSelect = {
//       id: true,
//       orderNo: true,
//       orderType: true,
//       metalType: true,
//       caratType: true,
//       goldRate: true,
//       goldGrams: true,
//       amount: true,
//       gst: true,
//       totalAmount: true,
//       paymentType: true,
//       gatewayName: true,
//       paymentStatus: true,
//       orderStatus: true,
//       orderDate: true,
//       planName: true,
//       sipFrequency: true,
//       sipInstallmentNo: true,
//       sipTotalInstallments: true,
//       sipNextDueDate: true,
//       userId: true,
//       txnId: true,
//       gatewayOrderId: true,
//       gatewayResponse: true,
//       sipSubscriptionDbId: true,
//     };

//     // only the owner can read the order
//     let order = await prisma.digigoldOrder.findFirst({
//       where: { orderNo, userId },
//       select: orderSelect,
//     });

//     if (!order) {
//       // CHANGED: findUnique -> findFirst
//       const anyOwner = await prisma.digigoldOrder.findFirst({
//         where: { orderNo },
//         select: { userId: true },
//       });
//       console.error("[web-save-order-status] NOT FOUND", {
//         orderNo,
//         authUserId: userId,
//         orderExists: !!anyOwner,
//         orderOwnerId: anyOwner?.userId,
//       });

//       return res
//         .status(200)
//         .json({ status: true, success: false, message: "Order not found" });
//     }

//     // Pending OR failed on PhonePe? Ask PhonePe directly (idempotent).
//     // "failed" is re-checked so a successful retry is not missed.
//     // "cancelled" is final here; a late payment still arrives via the webhook.
//     if (
//       ["pending", "failed"].includes(normalizeSaveStatus(order)) &&
//       String(order.gatewayName || order.paymentType || "")
//         .toLowerCase()
//         .includes("phonepe")
//     ) {
//       try {
//         await verifyPhonePeSaveOrder(order.orderNo);

//         order =
//           (await prisma.digigoldOrder.findFirst({
//             where: { orderNo, userId },
//             select: orderSelect,
//           })) || order;
//       } catch (e) {
//         // never break the status response because of a gateway check
//         console.error("[web-save-order-status] PhonePe check failed:", e);
//       }
//     }

//     const paymentState = normalizeSaveStatus(order);

//     const txnId = order.txnId || extractSaveTxnId(order.gatewayResponse);
//     let paymentSummary = {};
//     if (paymentState === "success") {
//       try {
//         paymentSummary = await buildPaymentSuccessData(order, { txnId });
//       } catch (e) {
//         console.error("[web-save-order-status] summary failed:", e);
//       }
//     }

//     return res.status(200).json({
//       status: true,
//       success: true,
//       message: "Order status fetched",
//       data: {
//         order_id: order.id,
//         order_no: order.orderNo,
//         payment_state: paymentState, // success | pending | failed | cancelled
//         is_final: paymentState !== "pending",
//         payment_status: order.paymentStatus,
//         order_status: order.orderStatus,
//         order_type: order.orderType, // save | sip
//         metal_type: order.metalType,
//         purity: order.caratType,
//         gold_grams: Number(order.goldGrams || 0).toFixed(4),
//         gold_rate: Number(order.goldRate || 0).toFixed(2),
//         base_amount: Number(order.amount || 0).toFixed(2),
//         gst_amount: Number(order.gst || 0).toFixed(2),
//         total_amount: Number(order.totalAmount || 0).toFixed(2),
//         payment_gateway: order.gatewayName || order.paymentType,
//         order_date: order.orderDate,
//         ...(order.orderType === "sip" && {
//           plan_name: order.planName,
//           sip_frequency: order.sipFrequency,
//           sip_installment_no: order.sipInstallmentNo,
//           sip_total_installments: order.sipTotalInstallments,
//           sip_next_due_date: order.sipNextDueDate
//             ? new Date(order.sipNextDueDate).toISOString().split("T")[0]
//             : null,
//         }),
//       },
//     });
//   } catch (err) {
//     console.error("[web-save-order-status]", err);
//     return res
//       .status(200)
//       .json({ status: false, success: false, message: err.message });
//   }
// });

// async function generatePhonePeWebSubscriptionSetup({
//   amount,
//   orderId,
//   userId,
//   expiryDate,
//   returnUrl,
//   type = "sip_gold",
// }) {
//   const { merchantId, isProduction } = await getPhonePeClient();
 
//   const amountInPaise = Math.round(Number(amount) * 100);
//   if (amountInPaise < 100) {
//     throw new Error("Autopay amount must be at least ₹1");
//   }
//   if (amountInPaise > 1500000) {
//     throw new Error("Autopay amount cannot be more than ₹15,000 per debit");
//   }
 
//   const clean = (v) => String(v).replace(/[^A-Za-z0-9_-]/g, "");
//   // same id format as mobile, so the existing webhook can find the order
//   const merchantOrderId = clean(`ORDER_${type}_${orderId}`).slice(0, 63);
//   const merchantSubscriptionId = clean(
//     `SUB_${type}_${orderId}_${userId}_${Date.now()}`,
//   ).slice(0, 63);
 
//   const payload = {
//     merchantOrderId,
//     amount: amountInPaise, // first debit, charged at mandate setup
//     expireAfter: 1800,
//     paymentFlow: {
//       type: "SUBSCRIPTION_CHECKOUT_SETUP",
//       merchantUrls: {
//         redirectUrl: returnUrl, // PhonePe sends the browser here after pay
//         cancelRedirectUrl: returnUrl, // status page re-checks with the server
//       },
//       subscriptionDetails: {
//         subscriptionType: "RECURRING",
//         merchantSubscriptionId,
//         authWorkflowType: "TRANSACTION",
//         amountType: "FIXED",
//         maxAmount: amountInPaise,
//         frequency: "ON_DEMAND", // we trigger each debit via notify/redeem
//         productType: "UPI_MANDATE",
//         expireAt: new Date(expiryDate).getTime(),
//       },
//     },
//   };
 
//   const res = await phonepeSubApi("POST", "/checkout/v2/pay", payload);
//   console.log("[PhonePe WebSub] setup HTTP", res.status, JSON.stringify(res.data));
 
//   if (!res.ok || !res.data?.redirectUrl) {
//     throw new Error(
//       "PhonePe web subscription setup failed: " + JSON.stringify(res.data),
//     );
//   }
 
//   return {
//     redirect_url: res.data.redirectUrl,
//     order_id: res.data.orderId,
//     expireAt: res.data.expireAt,
//     merchantId,
//     paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
//     merchant_subscription_id: merchantSubscriptionId,
//     merchant_order_id: merchantOrderId,
//   };
// }

// async function verifyPhonePeSaveOrder(orderNo) {
//   // CHANGED: also match the SIP setup merchantOrderId (the webhook sends that one)
//   const order = await prisma.digigoldOrder.findFirst({
//     where: {
//       OR: [{ orderNo }, { phonepe_merchant_order_id: orderNo }],
//     },
//     select: {
//       id: true,
//       userId: true,
//       orderNo: true,
//       orderType: true,
//       totalAmount: true,
//       paymentStatus: true,
//       amount: true,
//       metalType: true,
//       orderDate: true,
//       createdAt: true,
//       goldGrams: true,
//       goldRate: true,
//       gst: true,
//       gatewayName: true,
//       paymentType: true,
//       sipSubscriptionDbId: true,
//       sipInstallmentNo: true,
//       sipTotalInstallments: true,
//       phonepe_merchant_order_id: true,
//     },
//   });
 
//   if (!order) {
//     console.error("[verifyPhonePeSaveOrder] order not found:", orderNo);
//     return "failed";
//   }
 
//   // CHANGED: web SIP autopay setup uses a different PhonePe order id + status API
//   if (order.orderType === "sip" && order.phonepe_merchant_order_id) {
//     return verifyPhonePeWebSipSetup(order);
//   }
 
//   // ---- standard flow: unchanged from here ----
//   const current = String(order.paymentStatus || "").toLowerCase();
//   if (["success", "paid"].includes(current)) return "success";
 
//   const { client } = await getPhonePeClient();
//   const pp = await client.getOrderStatus(order.orderNo);
//   const state = String(pp?.state || "").toUpperCase();
 
//   console.log("[verifyPhonePeSaveOrder] PhonePe:", {
//     orderNo,
//     state,
//     amount: pp?.amount,
//     errorCode: pp?.errorCode,
//     detailedErrorCode: pp?.detailedErrorCode,
//   });
 
//   if (state === "COMPLETED") {
//     const paid = Number(pp?.amount) / 100;
//     const expected = Number(order.totalAmount);
 
//     if (!Number.isFinite(paid) || Math.abs(paid - expected) > 0.01) {
//       console.error("[verifyPhonePeSaveOrder] AMOUNT MISMATCH", {
//         orderNo,
//         paid,
//         expected,
//       });
//       return "failed";
//     }
 
//     const detail = Array.isArray(pp?.paymentDetails)
//       ? pp.paymentDetails[0]
//       : null;
//     await onSavePaymentSuccess(order.orderNo, {
//       trackingId: pp?.orderId || null, // PhonePe order id (gateway order ID)
//       bankRefNo: detail?.transactionId || detail?.rail?.utr || null, // transaction ID
//       gatewayResponse: JSON.stringify(pp), // raw response
//     });
//     return "success";
//   }
 
//   if (state === "FAILED") {
//     // user cancel comes back as FAILED + TXN_CANCELLED
//     const cancelledByUser =
//       String(pp?.errorCode || "").toUpperCase() === "TXN_CANCELLED" ||
//       String(pp?.detailedErrorCode || "").toUpperCase() ===
//         "ORDER_CANCELLED_BY_USER";
 
//     const finalState = cancelledByUser ? "cancelled" : "failed";
 
//     await prisma.digigoldOrder.updateMany({
//       where: {
//         orderNo: order.orderNo,
//         paymentStatus: { in: ["pending", "failed"] },
//       },
//       data: { paymentStatus: finalState, orderStatus: finalState },
//     });
//     return finalState;
//   }
 
//   // PENDING past PhonePe's own expiry -> treat as cancelled
//   if (state === "PENDING" && Number(pp?.expireAt) > 0) {
//     if (Date.now() > Number(pp.expireAt)) {
//       await prisma.digigoldOrder.updateMany({
//         where: { orderNo: order.orderNo, paymentStatus: "pending" },
//         data: { paymentStatus: "cancelled", orderStatus: "cancelled" },
//       });
//       return "cancelled";
//     }
//   }
 
//   return "pending";
// }

// router.post("/web-save-create-order", requireWebUserAuth, async (req, res) => {
//   const { payment_gateway } = req.body;
//   try {
//     // the user always comes from the login token, never from the body
//     const authUserId = getAuthUserId(req);
//     if (!authUserId) {
//       return res.status(200).json({
//         status: false,
//         success: false,
//         message: "Unauthorized",
//       });
//     }
//     const user_id = Number(authUserId);
 
//     const {
//       plan_id,
//       type: metal_type,
//       amount,
//       weight,
//       gold,
//       karat,
//       purity: rawPurity,
//     } = req.body;
 
//     const resolvedWeight = weight || gold || null;
//     const rawKarat = karat || rawPurity || "24K";
 
//     const silverPurityMap = {
//       pure_silver: "PureSilver",
//       puresilver: "PureSilver",
//       "pure silver": "PureSilver",
//       999: "999",
//       sterling: "Sterling",
//       sterling925: "Sterling",
//       925: "Sterling",
//     };
 
//     const purity =
//       metal_type?.toLowerCase() === "silver"
//         ? silverPurityMap[rawKarat.toLowerCase()] || "Pure Silver"
//         : rawKarat;
//     const input_type = amount && Number(amount) > 0 ? "rupees" : "grams";
 
//     if (!metal_type) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Required fields missing",
//       });
//     }
//     if (input_type === "rupees" && !amount) {
//       return res
//         .status(200)
//         .json({ status: true, success: false, message: "Amount is required" });
//     }
//     if (input_type === "grams" && !resolvedWeight) {
//       return res
//         .status(200)
//         .json({ status: true, success: false, message: "Weight is required" });
//     }
 
//     // ── Plan ──────────────────────────────────────────────────────────────────
//     let plan = null;
//     if (plan_id) {
//       plan = await prisma.plan.findUnique({
//         where: { id: Number(plan_id) },
//         select: {
//           id: true,
//           planName: true,
//           metalType: true,
//           planType: true,
//           planMode: true,
//           amountFrom: true,
//           amountTo: true,
//           weightFrom: true,
//           weightTo: true,
//           subscriptionPeriodValue: true,
//           subscriptionPeriodUnit: true,
//           sipFrequency: true,
//         },
//       });
 
//       if (!plan || plan.metalType.toLowerCase() !== metal_type.toLowerCase()) {
//         plan = await prisma.plan.findFirst({
//           where: { metalType: metal_type.toLowerCase(), status: "published" },
//           orderBy: { id: "asc" },
//           select: {
//             id: true,
//             planName: true,
//             metalType: true,
//             planType: true,
//             planMode: true,
//             amountFrom: true,
//             amountTo: true,
//             weightFrom: true,
//             weightTo: true,
//             subscriptionPeriodValue: true,
//             subscriptionPeriodUnit: true,
//             sipFrequency: true,
//           },
//         });
//       }
 
//       if (!plan) {
//         return res.status(200).json({
//           status: true,
//           success: false,
//           message: "No active plan found for this metal type",
//         });
//       }
 
//       if (input_type === "rupees" && amount) {
//         const orderAmount = Number(amount);
//         const minAmount = Number(plan.amountFrom || 0);
//         const maxAmount = Number(plan.amountTo || 0);
//         if (minAmount > 0 && orderAmount < minAmount) {
//           return res.status(200).json({
//             status: true,
//             success: false,
//             message: `Minimum order amount is ₹${minAmount}`,
//           });
//         }
//         if (maxAmount > 0 && orderAmount > maxAmount) {
//           return res.status(200).json({
//             status: true,
//             success: false,
//             message: `Maximum order amount is ₹${maxAmount}`,
//           });
//         }
//       }
 
//       if (input_type === "grams" && resolvedWeight) {
//         const orderWeight = Number(resolvedWeight);
//         const minWeight = Number(plan.weightFrom || 0);
//         const maxWeight = Number(plan.weightTo || 0);
//         if (minWeight > 0 && orderWeight < minWeight) {
//           return res.status(200).json({
//             status: true,
//             success: false,
//             message: `Minimum order weight is ${minWeight}g`,
//           });
//         }
//         if (maxWeight > 0 && orderWeight > maxWeight) {
//           return res.status(200).json({
//             status: true,
//             success: false,
//             message: `Maximum order weight is ${maxWeight}g`,
//           });
//         }
//       }
//     }
 
//     if (plan?.planType === "subscription") {
//       const activeSub = await prisma.digigoldSipSubscription.findFirst({
//         where: {
//           userId: user_id,
//           planId: plan.id,
//           metalType: metal_type.toUpperCase(),
//           status: "active",
//         },
//       });
 
//       if (activeSub) {
//         return res.status(200).json({
//           status: false,
//           success: false,
//           already_subscribed: true,
//           message: "You already have an active subscription for this plan.",
//           data: {
//             sip_subscription_id: activeSub.id,
//             sip_status: activeSub.status,
//             next_due_date: activeSub.nextDueDate
//               ? new Date(activeSub.nextDueDate).toISOString().split("T")[0]
//               : null,
//           },
//         });
//       }
//     }
 
//     const paymentWindow = await checkPaymentWindow(prisma);
//     if (!paymentWindow.allowed) {
//       return res.status(200).json({
//         status: false,
//         success: false,
//         message: paymentWindow.message,
//       });
//     }
 
//     // ── Active Payment Gateway ─────────────────────────────────────────────────
//     let quick_payment_method = 4;
//     let resolvedGateway = payment_gateway || null;
 
//     const isSipCheck = plan?.planType === "subscription";
//     const orderType = isSipCheck ? "sip" : "standard";
 
//     const { isTestAccount, isActive, permissions } =
//       await getTestAccountPaymentPermissions(user_id);
 
//     const applyTestRestrictions = isTestAccount && isActive;
 
//     const eligibleGateways = await prisma.amigoPaygateway.findMany({
//       where: {
//         paymode: "Live",
//         status: 0,
//         ...(isSipCheck ? { sipStatus: 0 } : { standardStatus: 0 }),
//       },
//       orderBy: { id: "asc" },
//     });
 
//     console.log("[SAVE ORDER] Request:", {
//       user_id,
//       plan_id,
//       payment_gateway,
//       isSipCheck,
//     });
 
//     console.log(
//       "[SAVE ORDER] Eligible gateways:",
//       eligibleGateways.map((gateway) => ({
//         id: gateway.id,
//         gatewayName: gateway.gatewayName,
//         paymode: gateway.paymode,
//         status: gateway.status,
//         standardStatus: gateway.standardStatus,
//         sipStatus: gateway.sipStatus,
//       })),
//     );
 
//     const isGatewayAllowed = (gatewayName) => {
//       if (!applyTestRestrictions) return true;
 
//       return isTestGatewayAllowed({
//         permissions,
//         module: "digigold",
//         orderType,
//         gatewayName,
//       });
//     };
 
//     if (payment_gateway) {
//       const requestedName = String(payment_gateway).trim().toLowerCase();
 
//       const requestedGateway = eligibleGateways.find(
//         (gateway) =>
//           String(gateway.gatewayName).trim().toLowerCase() === requestedName,
//       );
 
//       if (!requestedGateway) {
//         return res.status(200).json({
//           status: false,
//           success: false,
//           message: isSipCheck
//             ? "Selected payment gateway does not support SIP payments"
//             : "Selected payment gateway does not support standard payments",
//         });
//       }
 
//       if (!isGatewayAllowed(requestedGateway.gatewayName)) {
//         return res.status(200).json({
//           status: false,
//           success: false,
//           message: `This payment gateway is not allowed for your Digigold ${orderType.toUpperCase()} order.`,
//         });
//       }
 
//       resolvedGateway = requestedGateway.gatewayName;
//       quick_payment_method = getPaymentMethod(payment_gateway);
//     } else {
//       // Auto-select first eligible gateway
//       const activeGateway = eligibleGateways.find((gateway) =>
//         isGatewayAllowed(gateway.gatewayName),
//       );
 
//       if (activeGateway) {
//         resolvedGateway = activeGateway.gatewayName;
//         quick_payment_method = getPaymentMethod(resolvedGateway);
//       }
//     }
 
//     if (!resolvedGateway) {
//       if (isTestAccount) {
//         return res.status(200).json({
//           status: false,
//           success: false,
//           message: `No permitted active payment gateway is available for your Digigold ${orderType.toUpperCase()} order.`,
//         });
//       }
 
//       // Fallback: check if bank_transfer gateway is live
//       const bankGateway = await prisma.amigoPaygateway.findFirst({
//         where: {
//           gatewayName: { contains: "bank", mode: "insensitive" },
//           paymode: "Live",
//           status: 0,
//         },
//       });
//       resolvedGateway = bankGateway?.gatewayName || "bank_transfer";
//       quick_payment_method = 1;
//     }
//     const isManual = quick_payment_method === 1;
 
//     // ── Live Rates ─────────────────────────────────────────────────────────────
//     let mcxRates;
//     try {
//       mcxRates = await getMcxRates();
//     } catch (rateErr) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Unable to fetch live rates",
//       });
//     }
 
//     const baseRate =
//       metal_type.toLowerCase() === "silver"
//         ? mcxRates.silver
//         : mcxRates.gold["24K"];
 
//     // ── Purity lock ────────────────────────────────────────────────────────────
//     const firstPaidOrder = await prisma.digigoldOrder.findFirst({
//       where: {
//         userId: user_id,
//         metalType: metal_type.toUpperCase(),
//         orderType: { in: ["save", "sip"] },
//         paymentStatus: { in: ["success", "paid"] },
//       },
//       orderBy: { createdAt: "asc" },
//       select: { caratType: true },
//     });
 
//     const lockedPurity = firstPaidOrder?.caratType || purity || "24K";
 
//     // ── Purity / effective rate ────────────────────────────────────────────────
//     const purityMap = {
//       "24K": 1,
//       "22K": 22 / 24,
//       "18K": 18 / 24,
//       "14K": 14 / 24,
//       "9K": 9 / 24,
//       999: 1,
//       Sterling: 0.925,
//     };
//     const effectiveRate =
//       metal_type.toLowerCase() === "silver"
//         ? baseRate
//         : baseRate * (purityMap[lockedPurity] || 1);
 
//     // ── Charges ────────────────────────────────────────────────────────────────
//     const charges = await prisma.amigoMetalOtherCharges.findFirst();
//     const gstPercent = charges ? Number(charges.metalTax) : 3;
 
//     // ── Amount / Weight ────────────────────────────────────────────────────────
//     let baseAmount = 0;
//     let finalWeight = 0;
//     let totalAmount = 0;
 
//     if (input_type === "rupees") {
//       const enteredAmount = Number(amount);
//       baseAmount = enteredAmount / (1 + gstPercent / 100);
//       finalWeight = baseAmount / effectiveRate;
//       totalAmount = enteredAmount;
//     } else {
//       finalWeight = Number(resolvedWeight);
//       baseAmount = finalWeight * effectiveRate;
//       totalAmount = baseAmount * (1 + gstPercent / 100);
//     }
 
//     // ── Extra charges ──────────────────────────────────────────────────────────
//     const saveCharges = charges?.saveCharges || [];
//     let extraChargesTotal = 0;
//     if (Array.isArray(saveCharges)) {
//       for (const charge of saveCharges) {
//         extraChargesTotal +=
//           charge.type === "percent"
//             ? (baseAmount * Number(charge.value)) / 100
//             : Number(charge.value);
//       }
//     }
 
//     // ── Bonus Offers (used for the total only; credited after payment) ─────────
//     const activeOffers = await prisma.amigoDigiOrderExtraBonusSettings.findMany({
//       where: {
//         status: { in: ["active", "Active"] },
//         OR: [
//           { metalType: metal_type.toLowerCase() },
//           { metalType: metal_type },
//           { metalType: "both" },
//           { metalType: null },
//         ],
//       },
//     });
 
//     let totalBonusDiscount = 0;
//     let taxFreeApplied = false;
 
//     for (const offer of activeOffers) {
//       if (offer.fromDate && offer.toDate) {
//         const from = new Date(offer.fromDate);
//         const to = new Date(offer.toDate);
//         to.setHours(23, 59, 59, 999);
//         if (new Date() < from || new Date() > to) continue;
//       }
//       if (baseAmount < Number(offer.minimumOrderAmount || 0)) continue;
//       if (offer.taxFree == 1 || offer.taxFree === true) {
//         taxFreeApplied = true;
//         continue;
//       }
//       const bonusAmt = Number(offer.bonusAmount || 0);
//       if (bonusAmt > 0) totalBonusDiscount += bonusAmt;
//     }
 
//     // ── GST & Final Total ──────────────────────────────────────────────────────
//     const gstAmount = taxFreeApplied
//       ? 0
//       : parseFloat(((baseAmount * gstPercent) / 100).toFixed(2));
 
//     if (input_type === "rupees") {
//       if (taxFreeApplied)
//         totalAmount = baseAmount + extraChargesTotal - totalBonusDiscount;
//       else if (extraChargesTotal || totalBonusDiscount)
//         totalAmount =
//           baseAmount + gstAmount + extraChargesTotal - totalBonusDiscount;
//     } else {
//       totalAmount =
//         baseAmount + gstAmount + extraChargesTotal - totalBonusDiscount;
//     }
 
//     const restrictionType =
//       metal_type.toLowerCase() === "silver" ? "SAVE_SILVER" : "SAVE_GOLD";
 
//     const kycCheck = await checkKycRequirement(prisma, {
//       userId: user_id,
//       restrictionType,
//       orderAmount: totalAmount,
//     });
 
//     if (!kycCheck.allowed) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         kyc_required: true,
//         missing_kyc: kycCheck.missing,
//         message: kycCheck.message,
//       });
//     }
 
//     // ── SIP detection ──────────────────────────────────────────────────────────
//     const isSip = plan?.planType === "subscription";
 
//     let nextDueDate = null;
//     if (isSip) {
//       nextDueDate = new Date();
//       const unit = (plan.sipFrequency || "").toLowerCase();
//       if (unit === "month" || unit === "monthly")
//         nextDueDate.setMonth(nextDueDate.getMonth() + 1);
//       else if (unit === "week" || unit === "weekly")
//         nextDueDate.setDate(nextDueDate.getDate() + 7);
//       else if (unit === "year" || unit === "yearly")
//         nextDueDate.setFullYear(nextDueDate.getFullYear() + 1);
//       else if (unit === "day" || unit === "daily")
//         nextDueDate.setDate(nextDueDate.getDate() + 1);
//       else nextDueDate.setMonth(nextDueDate.getMonth() + 1);
//     }
 
//     let sipSub = null;
//     if (isSip) {
//       const subData = {
//         userId: user_id,
//         planId: plan.id,
//         planName: plan.planName,
//         metalType: metal_type.toUpperCase(),
//         frequency: plan.sipFrequency,
//         totalInstallments: plan.subscriptionPeriodValue,
//         amount: baseAmount,
//         gst: gstAmount,
//         totalAmount,
//         paymentType: resolvedGateway,
//         nextDueDate,
//         status: "pending",
//       };
 
//       // payment was never completed earlier -> reuse that pending subscription
//       const pendingSub = await prisma.digigoldSipSubscription.findFirst({
//         where: {
//           userId: user_id,
//           planId: plan.id,
//           metalType: metal_type.toUpperCase(),
//           status: "pending",
//         },
//         orderBy: { id: "desc" },
//       });
 
//       sipSub = pendingSub
//         ? await prisma.digigoldSipSubscription.update({
//             where: { id: pendingSub.id },
//             data: { ...subData, mandateId: null, gatewaySubscriptionId: null },
//           })
//         : await prisma.digigoldSipSubscription.create({ data: subData });
//     }
 
//     // ── Create Order ───────────────────────────────────────────────────────────
//     const orderTypeLabel = isSip ? "sip" : "save";
//     const orderNo = await generateOrderNo(
//       isSip ? "SIP" : "SAVE",
//       prisma,
//       metal_type,
//     );
 
//     const order = await prisma.digigoldOrder.create({
//       data: {
//         userId: user_id,
//         orderNo,
//         orderType: orderTypeLabel,
//         metalType: metal_type.toUpperCase(),
//         caratType: lockedPurity,
//         goldRate: effectiveRate,
//         goldGrams: finalWeight,
//         amount: baseAmount,
//         gst: gstAmount,
//         totalAmount,
//         paymentType: resolvedGateway,
//         paymentStatus: "pending",
//         gatewayName: resolvedGateway,
//         orderStatus: "unpaid",
//         orderDate: new Date(),
//         ...(plan && { planId: plan.id, planName: plan.planName }),
//         ...(isSip && {
//           sipSubscriptionDbId: sipSub.id,
//           sipFrequency: plan.sipFrequency,
//           sipTotalInstallments: plan.subscriptionPeriodValue,
//           sipInstallmentNo: 1,
//           sipNextDueDate: nextDueDate,
//         }),
//       },
//     });
 
//     // the bonus wallet credit is given after the payment is confirmed
//     // (onSavePaymentSuccess for standard, verifyPhonePeWebSipSetup for web SIP)
 
//     // ── Manual: create pending DigiTransaction immediately ─────────────────────
//     if (isManual) {
//       await prisma.digiTransaction.create({
//         data: {
//           orderId: order.id,
//           userId: order.userId,
//           orderNo: order.orderNo,
//           metalType: order.metalType,
//           orderType: orderTypeLabel,
//           amount: order.amount,
//           gst: order.gst,
//           totalAmount: order.totalAmount,
//           goldRate: order.goldRate,
//           goldGrams: order.goldGrams,
//           paymentType: "manual",
//           paymentStatus: "pending",
//           gatewayName: "manual",
//           ...(isSip && { sipInstNo: order.sipInstallmentNo }),
//         },
//       });
//     }
 
//     // ── Initiate Payment ───────────────────────────────────────────────────────
//     let paymentData = {};
//     if (!isManual) {
//       const isPhonePe = quick_payment_method === 3;
 
//       if (isSip && isPhonePe) {
//         // CHANGED (web SIP): UPI mandate on PhonePe's hosted web page.
//         // The mobile SDK token function is NOT used here any more.
//         const expiryDate = new Date();
//         expiryDate.setFullYear(expiryDate.getFullYear() + 10);
 
//         const subPayload = await generatePhonePeWebSubscriptionSetup({
//           amount: order.totalAmount,
//           orderId: order.orderNo,
//           userId: user_id,
//           expiryDate: expiryDate.toISOString(),
//           type:
//             metal_type.toLowerCase() === "silver" ? "sip_silver" : "sip_gold",
//           returnUrl: `${SITE_URL}/payment-status?order=${encodeURIComponent(order.orderNo)}&type=save`,
//         });
 
//         await prisma.digigoldSipSubscription.update({
//           where: { id: sipSub.id },
//           data: {
//             mandateId: subPayload.merchant_subscription_id,
//             gatewaySubscriptionId: subPayload.merchant_order_id,
//             status: "pending",
//           },
//         });
 
//         await prisma.digigoldOrder.update({
//           where: { id: order.id },
//           data: {
//             phonepe_merchant_subscription_id:
//               subPayload.merchant_subscription_id,
//             phonepe_merchant_order_id: subPayload.merchant_order_id,
//           },
//         });
 
//         paymentData = {
//           payment_method: 3,
//           gateway: "PhonePe",
//           is_autopay: true,
//           // the frontend redirects the browser here
//           redirect_url: subPayload.redirect_url,
//           redirectUrl: subPayload.redirect_url,
//           merchant_subscription_id: subPayload.merchant_subscription_id,
//           merchant_order_id: subPayload.merchant_order_id,
//         };
//       } else {
//         // Standard plan OR non-PhonePe gateway -> regular one-time payment
//         const [payUser, payAddr] = await Promise.all([
//           prisma.amigoUsers.findUnique({
//             where: { id: user_id },
//             select: { fullName: true, email: true, phoneNumber: true },
//           }),
//           prisma.amigoUserAddress.findFirst({
//             where: { userId: user_id },
//           }),
//         ]);
 
//         const clean = (v, max = 100) =>
//           String(v ?? "")
//             .replace(/[^A-Za-z0-9 ,.\-/]/g, " ")
//             .trim()
//             .slice(0, max);
 
//         paymentData = await initiatePaymentWeb({
//           gateway: resolvedGateway,
//           orderId: order.orderNo,
//           amount: order.totalAmount,
//           userId: user_id,
//           // PhonePe returns to the frontend; the status page verifies it
//           returnUrl: `${SITE_URL}/payment-status?order=${encodeURIComponent(order.orderNo)}&type=save`,
//           // CCAvenue success and cancel use the single route
//           ccSuccessPath: "/web-save-payment-response",
//           ccCancelPath: "/web-save-payment-response",
//           extraParams: {
//             billing_name: clean(payUser?.fullName, 60) || "Customer",
//             billing_email: payUser?.email || "",
//             billing_tel: String(payUser?.phoneNumber || "")
//               .replace(/\D/g, "")
//               .slice(-10),
//             billing_address: clean(payAddr?.address) || "NA",
//             billing_city: clean(payAddr?.city, 30) || "NA",
//             billing_state: clean(payAddr?.state, 30) || "NA",
//             billing_zip:
//               String(payAddr?.postalCode || "").replace(/\D/g, "") || "000000",
//             billing_country: "India",
//           },
//         });
 
//         // Cache CCAvenue form HTML
//         if (paymentData._formHtml && paymentData._orderId) {
//           _ccavenueFormCache.set(paymentData._orderId, paymentData._formHtml);
//           setTimeout(
//             () => _ccavenueFormCache.delete(paymentData._orderId),
//             10 * 60 * 1000,
//           );
//         }
//       }
//     }
 
//     // the referral bonus runs once after the payment is confirmed
//     // (onSavePaymentSuccess for standard, verifyPhonePeWebSipSetup for web SIP)
 
//     const { _formHtml, _orderId, ...safePaymentData } = paymentData;
 
//     // ── Response ──────────────────────────────────────────────────
//     return res.status(200).json({
//       status: true,
//       success: true,
//       message: "Order created",
//       data: {
//         order_id: order.id,
//         order_no: order.orderNo,
//         base_amount: parseFloat(baseAmount).toFixed(2),
//         gst_amount: gstPercent,
//         extra_charges: extraChargesTotal.toFixed(2),
//         bonus_discount: totalBonusDiscount.toFixed(2),
//         tax_free: taxFreeApplied,
//         total_amount: parseFloat(totalAmount).toFixed(2),
//         gold_grams: finalWeight.toFixed(4),
//         gold_rate: effectiveRate.toFixed(2),
//         input_type,
//         quick_payment_method,
//         payment_gateway: resolvedGateway,
//         is_manual: isManual,
//         ...(plan && {
//           plan_id: plan.id,
//           plan_name: plan.planName,
//           plan_type: plan.planType,
//         }),
//         ...(isSip && {
//           is_sip: true,
//           sip_subscription_id: sipSub.id,
//           sip_frequency: plan.sipFrequency,
//           sip_total_installments: String(plan.subscriptionPeriodValue),
//           sip_installment_no: "1",
//           sip_next_due_date: nextDueDate?.toISOString().split("T")[0],
//         }),
//         ...safePaymentData,
//       },
//     });
//   } catch (err) {
//     console.error("[savings-create-order]", err);
//     return res
//       .status(200)
//       .json({ status: false, success: false, message: err.message });
//   }
// });

// async function sendSellNotification({
//   action,
//   order,
//   customer,
//   metal,
//   transactionId,
//   adminNote,
//   invoicePdf,
//   deviceDiagnosticsInfo,
// }) {
//   const isGold = String(metal || order.metalType).toLowerCase() === "gold";

//   console.log("Invoice Pdf: ", invoicePdf);

//   const purpose = isGold
//     ? "sell_gold_status_updates"
//     : "sell_silver_status_updates";

//   const customerName = customer?.fullName || "Customer";
//   const orderId = String(order.orderNo || order.id);
//   const amount = Number(order.totalAmount || order.amount || 0).toFixed(2);
//   const grams = Number(order.goldGrams || 0).toFixed(4);

//   // Match the variable names configured in your WhatsApp templates.
//   const values = {
//     CUSTOMER_NAME: customerName,
//     ORDER_ID: orderId,
//     AMOUNT: amount,
//     WEIGHT: grams,
//     REQUEST_ID: transactionId,
//     STATUS: action
//   };

//   const pushMessage =
//     `Order ${orderId} now shows ₹${amount} (${grams} g). Tap to review.`;

//   // 1. Customer WhatsApp notification
//   try {
//     await sendNotification({
//       message_type: "template",
//       purpose,
//       userId: order.userId,
//       email: customer?.email,
//       mobileNumber: customer?.phoneNumber,
//       values: {
//         ...values,
//         BUTTON_SUFFIX: orderId
//       },
//       applicationType: "customer_application",
//       source: "admin_sell_order_update",
//       attachments: invoicePdf
//         ? [
//           {
//             filename: `Digigold Sell Update Invoice.pdf`,
//             content: invoicePdf,
//             contentType: "application/pdf"
//           }
//         ]
//         : [],
//       invoicePdf: invoicePdf || null,
//     });
//   } catch (err) {
//     console.error("Sell order WhatsApp notification failed:", err.message);
//   }

//   // 2. Customer push notification
//   try {
//     await sendNotification({
//       message_type: "push",
//       purpose,
//       userId: order.userId,
//       values,
//       message: pushMessage,
//       title: isGold
//         ? "DigiGold Order Updated"
//         : "DigiSilver Order Updated",
//       data: {
//         order_id: orderId,
//         orderId: order.id,
//         metal_type: isGold ? "gold" : "silver",
//         amount,
//         grams,
//         action,
//         type: isGold
//           ? "DIGIGOLD_SELL_ORDER_UPDATED"
//           : "DIGISILVER_SELL_ORDER_UPDATED",
//       },
//       applicationType: "customer_application",
//       source: "admin_sell_order_update",
//     });
//   } catch (err) {
//     console.error("Sell order push notification failed:", err.message);
//   }

//   // 3. Admin notification
//   try {
//     await sendNotification({
//       message_type: "template",
//       purpose: "admin_sell_gold_send_notify",
//       values: {
//         ...values,
//         MOBILE_NUMBER: customer?.phoneNumber,
//         ADMIN_USERNAME: "Admin",
//         WEIGHT_GM: grams,
//         GOLD_OR_SILVER: metal
//       },
//       data: {
//         order_id: orderId,
//         orderId: order.id,
//         metal_type: isGold ? "gold" : "silver",
//         amount,
//         grams,
//         action,
//       },
//       applicationType: "digigold_admin_panel",
//       sendAdminNotification: true,
//       adminOnly: true,
//       source: "admin_sell_order_update",
//     });
//   } catch (err) {
//     console.error("Sell order admin notification failed:", err.message);
//   }
// }

// const fmt12hr = (date) => {
//   if (!date) return null;

//   let d;

//   // Handle "DD-MM-YYYY HH:MM AM/PM" format
//   const match = String(date).match(
//     /^(\d{2})-(\d{2})-(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i
//   );

//   if (match) {
//     const [, dd, mm, yyyy, rawH, min, sec = "0", ampm] = match;
//     let hour = parseInt(rawH, 10);
//     if (ampm.toUpperCase() === "PM" && hour !== 12) hour += 12;
//     if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
//     d = new Date(+yyyy, +mm - 1, +dd, hour, +min, +sec);
//   } else {
//     d = new Date(date); // fallback for ISO / timestamp
//   }

//   if (!d || isNaN(d)) return null;

//   const day   = String(d.getDate()).padStart(2, "0");
//   const month = String(d.getMonth() + 1).padStart(2, "0");
//   const year  = d.getFullYear();
//   let hours   = d.getHours();
//   const mins  = String(d.getMinutes()).padStart(2, "0");
//   const ampm  = hours >= 12 ? "PM" : "AM";
//   hours = hours % 12 || 12;

//   return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
// };

 
// // Normalise raw plan status -> live / pending / completed / cancelled
// const SUCCESS = ["paid", "success", "approved", "completed"];
// const FAILED = ["failed", "rejected"];

// const planState = (status) => {
//   const s = String(status || "").toLowerCase();
//   if (s === "active" || s === "live") return "live";
//   if (s === "completed") return "completed";
//   if (["cancelled", "canceled", "revoked"].includes(s)) return "cancelled";
//   return "pending";
// };
// const STATE_LABEL = { live: "Live", pending: "Pending", completed: "Completed", cancelled: "Cancelled" };

// const RAW_BY_STATE = {
//   live: ["active", "live"],
//   pending: ["pending", "created", "initiated"],
//   completed: ["completed"],
//   cancelled: ["cancelled", "canceled", "revoked"],
// };


// const variantsOf = (value) => {
//   const list = Array.isArray(value)
//     ? value
//     : String(value).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
//   return withCases(list);
// };
// // ═════════════════════════════════════════════════════════════
// // QUICK SAVING REPORT — CONSTANTS
// // If your DB uses a different orderType for quick savings, change here.
// // ═════════════════════════════════════════════════════════════
// const QUICK_SAVING_BASE = ["save", "standard"];

// const withCases = (list) => [
//   ...new Set(
//     list.flatMap((t) => [
//       t,
//       t.toUpperCase(),
//       t.charAt(0).toUpperCase() + t.slice(1),
//     ])
//   ),
// ];

// const QUICK_SAVING_TYPES = withCases(QUICK_SAVING_BASE);
// const PAID_STATUSES = withCases(["paid", "success", "approved"]);
// const FAILED_STATUSES = ["failed", "rejected", "cancelled", "canceled"];

// const BANK_PAYMENT_TYPES = [
//   "bank_transfer", "Bank_transfer", "bank transfer", "Bank Transfer",
//   "manual", "Manual", "cash", "Cash",
// ];

// const PAID_SET = new Set(PAID_STATUSES.map((s) => s.toLowerCase()));
// const FAILED_SET = new Set(FAILED_STATUSES);

// const USER_SELECT = {
//   id: true,
//   fullName: true,
//   phoneNumber: true,
//   email: true,
//   customerId: true,
// };

// const GROUP_AGG = {
//   _count: { _all: true },
//   _sum: { totalAmount: true, goldGrams: true, amount: true, gst: true },
//   _max: { createdAt: true },
//   _min: { createdAt: true },
// };

// // ═════════════════════════════════════════════════════════════
// // HELPER FUNCTIONS
// // ═════════════════════════════════════════════════════════════

// // Decimal / string / null -> number
// const toNum = (v) => (v === null || v === undefined ? 0 : Number(v) || 0);

// // Date / string / null -> millisecond timestamp (or null)
// const toTime = (v) => {
//   if (!v) return null;
//   const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
//   return Number.isNaN(t) ? null : t;
// };

// // IST day boundaries so results don't depend on the server timezone
// const istStart = (d) => new Date(`${d}T00:00:00.000+05:30`);
// const istEnd = (d) => new Date(`${d}T23:59:59.999+05:30`);

// // "a,b" or ["a","b"] -> ["a","b"]
// const toList = (value) =>
//   (Array.isArray(value) ? value : String(value ?? "").split(","))
//     .map((v) => String(v).trim())
//     .filter(Boolean);

// // All the casings a value may be stored in (gold / Gold / GOLD, bank_transfer / Bank Transfer ...)
// const caseVariants = (value) => {
//   const lower = String(value).toLowerCase().trim();
//   const spaced = lower.replace(/_/g, " ");
//   const title = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

//   return [
//     String(value),
//     lower,
//     lower.toUpperCase(),
//     spaced,
//     lower.replace(/\s+/g, "_"),
//     title(lower),
//     title(spaced),
//     title(lower.replace(/\s+/g, "_")),
//   ];
// };

// // paymentStatus -> "paid" | "failed" | "pending"
// const classifyStatus = (status) => {
//   const s = String(status || "").toLowerCase();
//   if (PAID_SET.has(s)) return "paid";
//   if (FAILED_SET.has(s)) return "failed";
//   return "pending";
// };

// // Shared WHERE builder (Quick Saving only).
// // forcedUserId = lock the query to one customer (customer detail page).
// const buildWhere = (body = {}, forcedUserId = null) => {
//   const {
//     search = "",
//     customerIds = [],
//     customerPhone = "",
//     metal_type = "",
//     payment_type = "",
//     payment_status = "",
//     date_from = "",
//     date_to = "",
//   } = body;

//   const where = { orderType: { in: QUICK_SAVING_TYPES } };

//   // Customer
//   if (forcedUserId) {
//     where.userId = forcedUserId;
//   } else {
//     const ids = toList(customerIds)
//       .map(Number)
//       .filter((n) => !isNaN(n) && n > 0);
//     if (ids.length) where.userId = { in: ids };
//   }

//   // Customer phone (partial match, ignores spaces/+/-)
//   const digits = String(customerPhone || "").replace(/[^\d]/g, "");
//   if (digits) where.user = { phoneNumber: { contains: digits } };

//   // Metal
//   const metals = toList(metal_type);
//   if (metals.length) {
//     where.metalType = { in: [...new Set(metals.flatMap(caseVariants))] };
//   }

//   // Payment type
//   const types = toList(payment_type);
//   if (types.length) {
//     where.paymentType = { in: [...new Set(types.flatMap(caseVariants))] };
//   }

//   // Payment status
//   const statuses = toList(payment_status).map((s) => s.toLowerCase());
//   if (statuses.length) {
//     const expanded = new Set();

//     statuses.forEach((s) => {
//       const base =
//         s === "approved"
//           ? ["paid", "success", "approved"]
//           : s === "cancelled"
//           ? ["cancelled", "canceled"]
//           : [s];

//       base.forEach((v) => caseVariants(v).forEach((x) => expanded.add(x)));
//     });

//     where.paymentStatus = { in: Array.from(expanded) };
//   }

//   // Date range (IST)
//   if (date_from || date_to) {
//     where.createdAt = {};
//     if (date_from) where.createdAt.gte = istStart(date_from);
//     if (date_to) where.createdAt.lte = istEnd(date_to);
//   }

//   // Search
//   if (search && String(search).trim()) {
//     const term = String(search).trim();

//     where.AND = [
//       {
//         OR: [
//           { orderNo: { contains: term, mode: "insensitive" } },
//           { txnId: { contains: term, mode: "insensitive" } },
//           { gatewayOrderId: { contains: term, mode: "insensitive" } },
//           {
//             user: {
//               OR: [
//                 { fullName: { contains: term, mode: "insensitive" } },
//                 { phoneNumber: { contains: term, mode: "insensitive" } },
//                 { email: { contains: term, mode: "insensitive" } },
//                 { customerId: { contains: term, mode: "insensitive" } },
//               ],
//             },
//           },
//         ],
//       },
//     ];
//   }

//   return where;
// };

// // Aggregation accumulator (one customer or everyone).
// // firstOrderAt / lastOrderAt are stored as millisecond timestamps.
// const newAcc = () => ({
//   totalOrders: 0,
//   paidOrders: 0,
//   pendingOrders: 0,
//   failedOrders: 0,
//   paidAmount: 0,
//   paidBase: 0,
//   paidGst: 0,
//   goldGrams: 0,
//   silverGrams: 0,
//   goldAmount: 0,
//   silverAmount: 0,
//   firstOrderAt: null,
//   lastOrderAt: null,
// });

// const addGroup = (acc, g) => {
//   const count = g._count?._all || 0;
//   const kind = classifyStatus(g.paymentStatus);
//   const metal = String(g.metalType || "").toLowerCase();

//   acc.totalOrders += count;

//   if (kind === "paid") {
//     const total = toNum(g._sum?.totalAmount);
//     const grams = toNum(g._sum?.goldGrams);

//     acc.paidOrders += count;
//     acc.paidAmount += total;
//     acc.paidBase += toNum(g._sum?.amount);
//     acc.paidGst += toNum(g._sum?.gst);

//     if (metal === "gold") {
//       acc.goldGrams += grams;
//       acc.goldAmount += total;
//     }
//     if (metal === "silver") {
//       acc.silverGrams += grams;
//       acc.silverAmount += total;
//     }
//   } else if (kind === "failed") {
//     acc.failedOrders += count;
//   } else {
//     acc.pendingOrders += count;
//   }

//   const min = toTime(g._min?.createdAt);
//   const max = toTime(g._max?.createdAt);

//   if (min !== null && (acc.firstOrderAt === null || min < acc.firstOrderAt)) {
//     acc.firstOrderAt = min;
//   }
//   if (max !== null && (acc.lastOrderAt === null || max > acc.lastOrderAt)) {
//     acc.lastOrderAt = max;
//   }
// };

// // Accumulator -> JSON-safe summary
// const finishAcc = (a) => ({
//   totalOrders: a.totalOrders,
//   paidOrders: a.paidOrders,
//   pendingOrders: a.pendingOrders,
//   failedOrders: a.failedOrders,
//   paidAmount: Number(a.paidAmount.toFixed(2)),
//   paidBase: Number(a.paidBase.toFixed(2)),
//   paidGst: Number(a.paidGst.toFixed(2)),
//   goldGrams: Number(a.goldGrams.toFixed(4)),
//   silverGrams: Number(a.silverGrams.toFixed(4)),
//   goldAmount: Number(a.goldAmount.toFixed(2)),
//   silverAmount: Number(a.silverAmount.toFixed(2)),
//   firstOrderAt: a.firstOrderAt ? fmt12hr(new Date(a.firstOrderAt)) : "",
//   lastOrderAt: a.lastOrderAt ? fmt12hr(new Date(a.lastOrderAt)) : "",
// });

// // Loads customer profiles by userId (through their orders, so no model name is needed)
// const loadUsers = async (ids) => {
//   if (!ids.length) return new Map();

//   const rows = await prisma.digigoldOrder.findMany({
//     where: { userId: { in: ids } },
//     distinct: ["userId"],
//     select: { userId: true, user: { select: USER_SELECT } },
//   });

//   return new Map(rows.map((r) => [r.userId, r.user]));
// };

// // One order -> API shape
// const shapeOrder = (o) => ({
//   id: o.id,
//   orderNo: o.orderNo || "",
//   orderType: o.orderType || "",
//   metalType: o.metalType || "",
//   caratType: o.caratType || "",
//   goldGrams: o.goldGrams ? Number(o.goldGrams).toFixed(4) : "0.0000",
//   goldRate: o.goldRate ? Number(o.goldRate).toFixed(2) : "0.00",
//   amount: o.amount ? Number(o.amount).toFixed(2) : "0.00",
//   gst: o.gst ? Number(o.gst).toFixed(2) : "0.00",
//   totalAmount: o.totalAmount ? Number(o.totalAmount).toFixed(2) : "0.00",
//   paymentType: o.paymentType || "",
//   paymentStatus: o.paymentStatus || "",
//   orderStatus: o.orderStatus || "",
//   gatewayName: o.gatewayName || "",
//   gatewayOrderId: o.gatewayOrderId || "",
//   txnId: o.txnId || "",
//   gatewayResponse: o.gatewayResponse || "",
//   orderDate: fmt12hr(o.orderDate || o.createdAt),
//   createdAt: fmt12hr(o.createdAt),
//   updatedAt: fmt12hr(o.updatedAt),
// });

// // ═════════════════════════════════════════════════════════════
// // 1) CUSTOMER-WISE REPORT  (one row per customer + overall dashboard)
// // ═════════════════════════════════════════════════════════════
// router.post("/admin-save-customer-report", async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       all = false,
//       sortField = "",
//       sortOrder = "",
//     } = req.body;

//     const pageNum = Math.max(1, parseInt(page, 10) || 1);
//     const limitNum = Math.max(1, parseInt(limit, 10) || 10);
//     const isExportAll = all === true || all === "true";

//     const where = buildWhere(req.body);

//     const [grouped, pendingBankCount] = await Promise.all([
//       prisma.digigoldOrder.groupBy({
//         by: ["userId", "metalType", "paymentStatus"],
//         where,
//         ...GROUP_AGG,
//       }),

//       // Pending bank / manual / cash quick-saving orders (independent of filters)
//       prisma.digigoldOrder.count({
//         where: {
//           orderType: { in: QUICK_SAVING_TYPES },
//           paymentType: { in: BANK_PAYMENT_TYPES },
//           paymentStatus: { notIn: PAID_STATUSES },
//         },
//       }),
//     ]);

//     // Aggregate per customer + overall
//     const byUser = new Map();
//     const overall = newAcc();

//     grouped.forEach((g) => {
//       if (g.userId === null || g.userId === undefined) return;

//       if (!byUser.has(g.userId)) byUser.set(g.userId, newAcc());

//       addGroup(byUser.get(g.userId), g);
//       addGroup(overall, g);
//     });

//     const rows = [...byUser.entries()].map(([userId, acc]) => ({
//       userId,
//       ...acc,
//     }));

//     // Sorting (in JS because the numbers are aggregated)
//     const allowedSort = [
//       "customerName",
//       "totalOrders",
//       "paidOrders",
//       "paidAmount",
//       "goldGrams",
//       "silverGrams",
//       "lastOrderAt",
//     ];
//     const field = allowedSort.includes(sortField) ? sortField : "lastOrderAt";
//     const dir = sortField
//       ? String(sortOrder).toLowerCase() === "asc"
//         ? 1
//         : -1
//       : -1;

//     let userMap = new Map();
//     if (field === "customerName") {
//       userMap = await loadUsers(rows.map((r) => r.userId));
//     }

//     const sortValue = (r) => {
//       if (field === "customerName") {
//         return String(userMap.get(r.userId)?.fullName || "").toLowerCase();
//       }
//       if (field === "lastOrderAt") return r.lastOrderAt || 0;
//       return r[field] || 0;
//     };

//     rows.sort((a, b) => {
//       const va = sortValue(a);
//       const vb = sortValue(b);

//       if (va < vb) return -1 * dir;
//       if (va > vb) return 1 * dir;
//       return b.userId - a.userId;
//     });

//     const totalCount = rows.length;
//     const pageRows = isExportAll
//       ? rows
//       : rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

//     if (field !== "customerName") {
//       userMap = await loadUsers(pageRows.map((r) => r.userId));
//     }

//     const data = pageRows.map((r) => {
//       const u = userMap.get(r.userId);

//       return {
//         userId: r.userId,
//         customerId: u?.customerId || "",
//         fullName: u?.fullName || "",
//         phoneNumber: u?.phoneNumber || "",
//         email: u?.email || "",
//         ...finishAcc(r),
//       };
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Fetched successfully",
//       data,
//       totalCount,
//       totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
//       page: pageNum,
//       limit: limitNum,
//       pendingBankCount,
//       summary: { totalCustomers: byUser.size, ...finishAcc(overall) },
//     });
//   } catch (err) {
//     console.error("[admin-save-customer-report]", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });

// // ═════════════════════════════════════════════════════════════
// // 2) SINGLE CUSTOMER DETAIL  (customer dashboard + all transactions)
// // ═════════════════════════════════════════════════════════════
// router.post("/admin-save-customer-detail", async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       all = false,
//       sortField = "",
//       sortOrder = "",
//     } = req.body;

//     const userId = Number(req.body.userId);

//     if (!userId || isNaN(userId)) {
//       return res
//         .status(400)
//         .json({ success: false, message: "userId is required" });
//     }

//     const pageNum = Math.max(1, parseInt(page, 10) || 1);
//     const limitNum = Math.max(1, parseInt(limit, 10) || 10);
//     const skip = (pageNum - 1) * limitNum;
//     const isExportAll = all === true || all === "true";

//     const where = buildWhere(req.body, userId);

//     const allowedSortFields = [
//       "orderNo",
//       "totalAmount",
//       "goldRate",
//       "goldGrams",
//       "createdAt",
//     ];

//     let orderBy = [{ createdAt: "desc" }, { id: "desc" }];
//     if (sortField && allowedSortFields.includes(sortField)) {
//       const d = String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";
//       orderBy = [{ [sortField]: d }, { id: "desc" }];
//     }

//     const [profile, orders, totalCount, grouped] = await Promise.all([
//       // Customer profile (independent of the filters)
//       prisma.digigoldOrder.findFirst({
//         where: { userId, orderType: { in: QUICK_SAVING_TYPES } },
//         select: { user: { select: USER_SELECT } },
//       }),

//       prisma.digigoldOrder.findMany({
//         where,
//         ...(isExportAll ? {} : { skip, take: limitNum }),
//         orderBy,
//       }),

//       prisma.digigoldOrder.count({ where }),

//       prisma.digigoldOrder.groupBy({
//         by: ["metalType", "paymentStatus"],
//         where,
//         ...GROUP_AGG,
//       }),
//     ]);

//     if (!profile) {
//       return res.status(404).json({
//         success: false,
//         message: "No quick saving orders found for this customer",
//       });
//     }

//     const acc = newAcc();
//     grouped.forEach((g) => addGroup(acc, g));

//     const summary = finishAcc(acc);
//     summary.averageOrderValue = summary.paidOrders
//       ? Number((summary.paidAmount / summary.paidOrders).toFixed(2))
//       : 0;

//     return res.status(200).json({
//       success: true,
//       message: "Fetched successfully",
//       customer: profile.user
//         ? {
//             id: profile.user.id,
//             customerId: profile.user.customerId || "",
//             fullName: profile.user.fullName || "",
//             phoneNumber: profile.user.phoneNumber || "",
//             email: profile.user.email || "",
//           }
//         : null,
//       summary,
//       data: orders.map(shapeOrder),
//       totalCount,
//       totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
//       page: pageNum,
//       limit: limitNum,
//     });
//   } catch (err) {
//     console.error("[admin-save-customer-detail]", err);
//     return res.status(500).json({ success: false, message: err.message });
//   }
// });



// module.exports = router;






const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { getMcxRates } = require("../utils/mcxRates");
const crypto = require("crypto");
const axios = require("axios");
const path = require("path");
const { requireWebUserAuth } = require("../middleware/webAuth")
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification, normalizeMobile } = require("../utils/otpService2");
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");
const { applyPendingWalletDeduction } = require("../utils/applyPendingWalletDeduction");
const { getWalletTotals, addBonusCash, GRAMS_FILTER, BONUS_TYPES } = require("../utils/walletBalance");
const { buildInvoiceUrl, invoiceDownloadHandler } = require("../utils/invoiceDownload");
const { getTestAccountPaymentPermissions, isTestGatewayAllowed } = require("../utils/testAccountPaymentPermissions");
const {
  StandardCheckoutClient,
  Env,
  CreateSdkOrderRequest,
} = require("@phonepe-pg/pg-sdk-node");
const { StandardCheckoutPayRequest } = require("pg-sdk-node");
const BASE = "https://www.dhandigi.dhandigigold.com";
const getAuthUserId = (req) =>
  Number(req.webUser?.id ?? req.user?.id ?? req.userId ?? 0) || null;

const SITE_URL = String(process.env.SITE_URL || "https://dhandigigold.com")
  .trim()
  .replace(/\/+$/, "");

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

  const titleMap = {
    SAVE: "DIGIGOLD SAVE ORDER",
    SIP: "DIGIGOLD SIP ORDER",
    SELL: "DIGIGOLD SELL ORDER",
    BUY: "DIGIGOLD BUY ORDER",
    CHIT: "DIGIGOLD CHIT ORDER", // ← add this
  };

  const title = titleMap[titleKey] || titleKey;
  const config = await prisma.amigoChitOrderPrefix.findFirst({
    where: { title },
  });

  // ── Fallback if no config found ───────────────────────────────
  if (!config) {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    console.warn(
      `[generateOrderNo] No prefix config for "${title}". Fallback used.`,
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

  // payment method (UPI / card ...) for the icon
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
    // status_sub_title: `Amount has been credited to your ${metalName.toLowerCase()} wallet`,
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
      { key: "Total Amount", value: money(total), is_total: true },
    ],
  };
}

// ── New order-number format: <PREFIX><DDMMYY>-<series>, e.g. DGS051026-1001 ──
const DIGI_ORDER_FORMAT = {
  SAVE: { gold: "DGS", silver: "DSS" }, // Save DigiGold / Save DigiSilver
  SELL: { gold: "DGR", silver: "DSR" }, // Sell DigiGold / Sell DigiSilver
  BUY: { any: "BO" }, // Buy Gold & Silver (stored in amigoOrders)
};
const DIGI_SERIES_START = 1001;

async function generateDigiOrderNo(titleKey, metalType, prisma) {
  const map = DIGI_ORDER_FORMAT[titleKey];
  const metal = String(metalType || "gold")
    .toLowerCase()
    .includes("silver")
    ? "silver"
    : "gold";
  const prefix = map.any || map[metal];

  // BUY orders live in amigoOrders.orderNumber, the rest in digigoldOrder.orderNo
  const isBuy = titleKey === "BUY";
  const model = isBuy ? prisma.amigoOrders : prisma.digigoldOrder;
  const field = isBuy ? "orderNumber" : "orderNo";

  // Highest series already used for this prefix
  const rows = await model.findMany({
    where: {
      AND: [
        { [field]: { startsWith: prefix } },
        { NOT: { [field]: { startsWith: "DGSIP" } } }, // SIP orders also start with DGS
      ],
    },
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

async function initiatePaymentWeb({
  gateway,
  order,
  userId,
  orderId, // merchant order id (unique per attempt)
  amount, // rupees
  returnUrl, // frontend page the user lands on after paying
  redirectUrl, // alias: the route currently passes this name
  ccSuccessPath, // optional: backend path CCAvenue POSTs to on success
  ccCancelPath, // optional: backend path CCAvenue calls on cancel
  extraParams = {},
}) {
  const paymentMethod = getPaymentMethod(gateway); // 3 = PhonePe, 2 = CCAvenue
  console.log("[initiatePaymentWeb]", { gateway, paymentMethod, orderId });

  const siteUrl = String(process.env.SITE_URL || "https://dhandigigold.com")
    .trim()
    .replace(/\/+$/, "");

  // ── PhonePe: redirect checkout (browser opens redirectUrl) ─────────────
  if (paymentMethod === 3) {
    const { client, merchantId, isProduction } = await getPhonePeClient();
    const amountInPaise = Math.round(Number(amount) * 100);

    const finalReturnUrl =
      returnUrl ||
      redirectUrl ||
      `${siteUrl}/payment-status?order_id=${encodeURIComponent(orderId)}`;

    console.log("[initiatePaymentWeb] PhonePe returnUrl:", finalReturnUrl);

    const payRequest = StandardCheckoutPayRequest.builder()
      .merchantOrderId(orderId)
      .amount(amountInPaise)
      .redirectUrl(finalReturnUrl)
      .expireAfter(600) // seconds; remove this line if your SDK version lacks it
      .build();

    const payRes = await client.pay(payRequest);

    if (!payRes?.redirectUrl) {
      throw new Error(
        "PhonePe pay returned no redirectUrl: " + JSON.stringify(payRes),
      );
    }

    return {
      gateway: "PhonePe",
      payment_method: 3,
      payload_data: {
        redirectUrl: payRes.redirectUrl,
      },
      phonepe_payload_data: {
        orderId: payRes.orderId,
        merchantId,
        redirectUrl: payRes.redirectUrl,
        paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
        expireAt: payRes.expireAt,
      },
      sdkpayload: {},
    };
  }

  // ── CCAvenue: frontend auto-submits a form POST ────────────────────────
  if (paymentMethod === 2) {
    const { accessCode, workingKey, merchantId } = await getCCavenueKeys();

    // Must be a publicly accessible HTTPS backend URL, not localhost.
    const apiBaseUrl = String(process.env.API_BASE_URL || "")
      .trim()
      .replace(/\/+$/, "");

    if (!apiBaseUrl || !/^https:\/\//i.test(apiBaseUrl)) {
      throw new Error(
        "CCAvenue requires API_BASE_URL to be a public HTTPS backend URL."
      );
    }

    // Default = shop callbacks; the save route passes its own paths.
    const successCallbackUrl = `${apiBaseUrl}/api${ccSuccessPath || "/ccavenue-buy-response"
      }`;

    const cancelCallbackUrl = `${apiBaseUrl}/api${ccCancelPath || "/ccavenue-buy-cancel"
      }`;

    const ccRequest = {
      merchant_id: String(merchantId),
      order_id: String(orderId),
      currency: "INR",
      amount: Number(amount).toFixed(2),

      redirect_url: successCallbackUrl,
      cancel_url: cancelCallbackUrl,

      language: "EN",

      merchant_param1: String(userId),
      merchant_param2: String(orderId),

      billing_name: extraParams.billing_name || "",
      billing_address: extraParams.billing_address || "",
      billing_city: extraParams.billing_city || "",
      billing_state: extraParams.billing_state || "",
      billing_zip: extraParams.billing_zip || "",
      billing_country: extraParams.billing_country || "India",
      billing_tel: String(extraParams.billing_tel || ""),
      billing_email: extraParams.billing_email || "",
    };

    const encRequest = ccEncrypt(
      new URLSearchParams(
        Object.entries(ccRequest).map(([key, value]) => [
          key,
          String(value),
        ])
      ).toString(),
      workingKey
    );

    console.log("[CCAvenue] Callback configuration:", {
      orderId,
      successCallbackUrl,
      cancelCallbackUrl,
      frontendReturnUrl: `${siteUrl}/payment-status/`,
    });

    return {
      gateway: "CCAvenue",
      payment_method: 2,
      payload_data: {
        payment_url:
          "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction",
        enc_request: encRequest,
        access_code: accessCode,
        order_id: String(orderId),
      },
      phonepe_payload_data: {},
      sdkpayload: {},
    };
  }

  return {
    payment_method: paymentMethod,
    payload_data: {},
    phonepe_payload_data: {},
    sdkpayload: {},
  };
}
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
async function markBuyOrderPaid(order, ppResponse) {
  const txnId = String(ppResponse?.paymentDetails?.[0]?.transactionId || "");

  // Only one caller (redirect or webhook) gets past this
  const { count } = await prisma.amigoOrders.updateMany({
    where: { id: order.id, paymentStatus: { not: 1 } },
    data: {
      paymentStatus: 1,
      orderStatus: "Processing",
      buyGoldPaymentStatus: "Paid",
      shippingStatus: "Processing",
      checked: 1,
      transactionDetails: JSON.stringify(ppResponse),
    },
  });
  if (count === 0) return { alreadyDone: true, txnId };

  // From here on the order is already paid. Every side effect is isolated so
  // one failure can never stop the others (and never turns a paid order into
  // an error response). Nothing below re-runs on a later call.

  // Ledger row for the Transactions screen
  if (txnId) {
    try {
      const exists = await prisma.digiWalletTransaction.findUnique({
        where: { transactionId: txnId },
      });
      if (!exists) {
        // gateway payment doesn't move the wallet, so carry the last balance forward
        const last = await prisma.digiWalletTransaction.findFirst({
          where: { userId: order.userId, metalType: "gold" },
          orderBy: { id: "desc" },
          select: { balanceAfter: true, interestBaseAfter: true },
        });

        await prisma.digiWalletTransaction.create({
          data: {
            userId: order.userId,
            transactionId: txnId,
            item: "buy_gold",
            status: "success",
            metalType: "gold",
            txnType: "Buy", // <- DigiTxnType value
            creditType: "debit", // <- DigiCreditType value
            amount: order.total,
            goldGrams: order.gold || "0",
            goldRate: order.currentGoldRate,
            balanceAfter: last?.balanceAfter ?? 0,
            interestBaseAfter: last?.interestBaseAfter ?? 0,
            orderType: "buy",
            notes: `Order ${order.orderNumber}`,
          },
        });
      }
    } catch (ledgerErr) {
      // P2002 = unique constraint: the row already exists, which is fine
      if (ledgerErr?.code !== "P2002") {
        console.error("[markBuyOrderPaid] ledger failed:", ledgerErr);
      }
    }
  }

  // cart cleanup: only the checked items that were actually ordered
  try {
    await prisma.amigoShoppingCarts.deleteMany({
      where: {
        userId: order.userId,
        isChecked: true,
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
    });
  } catch (cartErr) {
    console.error("[markBuyOrderPaid] cart cleanup failed:", cartErr);
  }

  // coupon usage
  if (order.couponCode) {
    try {
      const coupon = await prisma.amigoCouponCode.findFirst({
        where: { couponLabel: order.couponCode },
      });
      if (coupon) {
        await prisma.amigoCouponUser.upsert({
          where: {
            couponId_userId: { couponId: coupon.id, userId: order.userId },
          },
          update: {},
          create: { couponId: coupon.id, userId: order.userId },
        });
      }
    } catch (couponErr) {
      console.error("[markBuyOrderPaid] coupon usage failed:", couponErr);
    }
  }

  // invoice + notification (don't block the response)
  const paidOrder = { ...order, paymentStatus: 1 };
  generateBuyOrderInvoicePdf({ order: paidOrder, userId: order.userId })
    .catch((e) => console.error("invoice failed:", e))
    .finally(() =>
      sendBuyOrderSuccessNotification({
        order: paidOrder,
        userId: order.userId,
      }).catch((e) => console.error("notify failed:", e.message)),
    )
    .catch((e) => console.error("post-payment chain failed:", e.message));

  return { alreadyDone: false, txnId };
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

function upiAppFromVpa(vpa = "") {
  const h = String(vpa).split("@")[1]?.toLowerCase() || "";
  if (/^ok(sbi|hdfcbank|icici|axis)$/.test(h)) return "Google Pay";
  if (["ybl", "ibl", "axl"].includes(h)) return "PhonePe";
  if (/^(paytm|pt(hdfc|sbi|yes|axis))$/.test(h)) return "Paytm";
  if (["apl", "yapl"].includes(h)) return "Amazon Pay";
  return null;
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

async function ensureLedgerRow(order, ppResponse) {
  try {
    console.log("[ledger] ensureLedgerRow order", order.id);

    const txnId = String(ppResponse?.paymentDetails?.[0]?.transactionId || "");
    if (!txnId) return;

    const exists = await prisma.digiWalletTransaction.findUnique({
      where: { transactionId: txnId },
    });
    if (exists) return;

    // gateway payment doesn't move the wallet, so carry the last balance forward
    const last = await prisma.digiWalletTransaction.findFirst({
      where: { userId: order.userId, metalType: "gold" },
      orderBy: { id: "desc" },
      select: { balanceAfter: true, interestBaseAfter: true },
    });

    await prisma.digiWalletTransaction.create({
      data: {
        userId: order.userId,
        transactionId: txnId,
        item: "buy_gold",
        status: "success",
        metalType: "gold",
        txnType: "wallet_amount",
        creditType: "debit",
        amount: order.total,
        goldGrams: "0", // jewellery purchase: no wallet gold moves
        goldRate: order.currentGoldRate,
        balanceAfter: last?.balanceAfter ?? 0,
        interestBaseAfter: last?.interestBaseAfter ?? 0,
        orderType: "buy",
        notes: `Order ${order.orderNumber}`,
      },
    });
    console.log("[ledger] row created for", txnId);
  } catch (e) {
    // never let a ledger problem look like a failed payment
    console.error("ledger insert failed:", e);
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

// ── PhonePe token cache ────────────────────────────────────────────────────

let _ppTokenCache = { token: null, expiresAt: 0 };

async function generatePhonePeToken() {
  console.log("[PhonePe Token] Generating token...");
  if (_ppTokenCache.token && Date.now() < _ppTokenCache.expiresAt - 30_000) {
    return _ppTokenCache.token;
  }

  const ppGateway = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: { contains: "Phonepe", mode: "insensitive" } },
  });

  console.log("[PhonePe Token] clientId:", ppGateway?.clientId || "MISSING");
  console.log("[PhonePe Token] tokenUrl:", ppGateway?.tokenUrl || "MISSING");

  const normalize = (s) =>
    String(s ?? "").toLowerCase().replace(/[\s_-]+/g, "");

  const getKey = (name) => {
    const names = ppGateway?.keyName ?? [];
    const values = ppGateway?.keyValue ?? [];

    const idx = names.findIndex(
      (k) => normalize(k) === normalize(name)
    );

    return idx !== -1 ? values[idx] : null;
  };

  const clientId = getKey("Client ID");
  const clientSecret = getKey("Client Secret");
  const clientVersion = Number(getKey("Client Version") || 1);

  const isProduction =
    String(ppGateway?.paymode ?? "").trim().toLowerCase() === "live";

  const tokenUrl = isProduction
    ? "https://api.phonepe.com/apis/identity-manager/v1/oauth/token"
    : "https://api-preprod.phonepe.com/apis/identity-manager/v1/oauth/token";

  console.log("[PhonePe Token] Configuration:", {
    gatewayFound: Boolean(ppGateway),
    clientIdConfigured: Boolean(clientId),
    clientSecretConfigured: Boolean(clientSecret),
    clientVersion,
    environment: isProduction ? "Live" : "Preprod",
    tokenUrl,
  });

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

// ----------------------------------------------------------------------------
// POST /web-buy-gold   (checkout: creates the order and starts the payment)
//
// Changes in this version:
//   1. Uses the shipping_address sent by the web checkout (falls back to the
//      user's saved address, and blocks door delivery with no address).
//   2. Fills shippingcity / shippingstate / shippingcountry on the order.
//   3. PhonePe return URL is passed as `returnUrl` and built from SITE_URL.
// ----------------------------------------------------------------------------
router.post("/web-buy-gold", requireWebUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      // used_wallet = 0,            // REDEEM DISABLED
      // use_partial_payment = 0,    // REDEEM DISABLED
      delivery_method,
      coupon_code,
      notes,
      billing_id,
      shipping_id,
      shipping_address,
      // use_referral_bonus = 0,     // REDEEM DISABLED
      device_diagnostics_info = {},
    } = req.body;
    console.log("========== CHECKOUT REQUEST DATA ==========");
    console.log("user_id:", user_id);
    console.log("delivery_method:", delivery_method);
    console.log("coupon_code:", coupon_code);
    console.log("notes:", notes);
    console.log("billing_id:", billing_id);
    console.log("shipping_id:", shipping_id);
    console.log("shipping_address:", shipping_address);
    console.log(
      "device_diagnostics_info:",
      JSON.stringify(device_diagnostics_info, null, 2)
    );
    console.log("============================================");

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required" });
    }

    const cleanUserId = Number(user_id);

    // WEB SECURITY: body user_id must match the logged-in user
    const authUserId = getAuthUserId(req);
    if (authUserId && authUserId !== cleanUserId) {
      return res
        .status(403)
        .json({ text: "Error", message: "Unauthorized request" });
    }

    // ── 0. Normalize payload flags ────────────────────────────
    const method = String(delivery_method || "").toLowerCase().trim();

    // door delivery → delivery charge + packing charges apply
    // store-pickup  → both are 0
    const isDoorDelivery = [
      "online",
      "delivery",
      "door-delivery",
      "door_delivery",
    ].includes(method);

    // REDEEM DISABLED: wallet is never used at checkout
    const useWallet = false;
    // const useWallet =
    //   [1, "1", true, "true"].includes(used_wallet) || Number(used_wallet) === 1;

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
    const [kycDetails] = await Promise.all([
      prisma.amigoUserKyc.findFirst({ where: { userId: cleanUserId } }),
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

    // NOTE: this carat lookup came from the user's saving (save/sip) orders.
    // Since savings are disabled it only decides the gold rate purity.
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

    // WEB: use the address typed at checkout when it is sent in the body,
    // otherwise fall back to the user's saved address.
    const cleanStr = (v, max = 255) =>
      String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);

    const bodyShipping =
      shipping_address && typeof shipping_address === "object"
        ? {
          id: null,
          name: cleanStr(shipping_address.name, 100),
          phone: cleanStr(shipping_address.phone, 20),
          address: cleanStr(shipping_address.address, 255),
          city: cleanStr(shipping_address.city, 100),
          state: cleanStr(shipping_address.state, 100),
          pincode: cleanStr(shipping_address.pincode, 10),
          country: cleanStr(shipping_address.country, 100) || "India",
        }
        : null;

    const bodyShippingValid =
      !!bodyShipping &&
      bodyShipping.address.length >= 5 &&
      /^[1-9][0-9]{5}$/.test(bodyShipping.pincode) &&
      !!bodyShipping.state;

    const finalShippingAddress = bodyShippingValid
      ? bodyShipping
      : formatShippingAddress(shippingAddress);

    // door delivery needs an address from somewhere
    if (isDoorDelivery && !finalShippingAddress) {
      return res.status(200).json({
        text: "Error",
        message: "Please add a delivery address to continue",
      });
    }

    // ── 8. Compute cart totals ────────────────────────────────
    let subTotal = 0;
    let giftTotal = 0; // gift cards: no GST, no metal weight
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

      const isGift =
        String(item.itemType || "").toLowerCase() === "gift" ||
        Number(item.giftId || 0) > 0;

      const making = Number(item.makingCharges || 0);
      const discount = Number(item.discountAmount || 0);
      const tax = Number(item.productTaxCost || item.tax || 0);

      //   const liveTotal = parseFloat(
      //     (gold * rate * qty + making * qty - discount).toFixed(2),
      //   );
      //   const itemTotal = liveTotal > 0 ? liveTotal : Number(item.total || 0);
      const itemTotal = Number(item.total || 0);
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
        productItemId: item.productItemId ?? null,
        attributeValue: item.attributeValues ?? null,
        attributeValueId: null,
        gold: String(gold),
        goldRate: String(rate),
        goldType: item.purity ?? null,
        price: String(parseFloat((gold * rate).toFixed(2))),
        quantity: String(qty),
        amount: String(parseFloat((gold * rate).toFixed(2))),
        tax: String(tax),
        othercharges: "0",
        wastage: "0",
        wastagecharges: "0",
        total: String(itemTotal),
        giftId: item.giftId ? String(item.giftId) : null,
        productDiscount: String(discount),
        productDiscountAmount: String(discount),
        data: item.itemType ?? null,
        returnStatus: "0",
      };
    });

    // ── 11. Coupon discount ───────────────────────────────────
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

    // ── 12. Referral bonus  (REDEEM DISABLED) ─────────────────
    const usedReferralBonusAmount = 0;
    // let usedReferralBonusAmount = 0;
    // if (Number(use_referral_bonus) === 1 && user.referBy) {
    //   const referralSettings = await prisma.amigoReferralSettings.findFirst();
    //   if (
    //     referralSettings?.saveBonusEnabled === "1" &&
    //     subTotal >= Number(referralSettings?.minSaveAmount || 0)
    //   ) {
    //     usedReferralBonusAmount =
    //       referralSettings.saveBonusType === "percent"
    //         ? (subTotal * Number(referralSettings.saveBonusValue || 0)) / 100
    //         : Number(referralSettings.saveBonusValue || 0);
    //   }
    // }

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
      ).toFixed(2),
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
        : []),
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

    // ── 15. Create order ──────────────────────────────────────
    const orderNo = await generateOrderNo("BUY", prisma);

    const order = await prisma.amigoOrders.create({
      data: {
        userId: cleanUserId,
        orderNumber: orderNo,
        orderType: "buy_gold",
        metalOrderType: "buy_gold",
        currentGoldRate: String(currentGoldRate),
        quantity: "1",
        price: "0",
        productId: BigInt(parseInt(cartItems[0]?.productId) || 0),
        planId: 0,
        subscriptionId: 0,
        metalType: "GOLD",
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
        shippingcountry: finalShippingAddress?.country ?? "",
        shippingcity: finalShippingAddress?.city ?? "",
        shippingstate: finalShippingAddress?.state ?? "",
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
        shippingAddress: JSON.stringify(finalShippingAddress),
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
        useReferralBonus: "0", // REDEEM DISABLED
        usedReferralBonusAmount: "0", // REDEEM DISABLED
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
    const rows = orderItems.map((item) =>
      stripNul({ ...item, orderId: String(order.id) }),
    );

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

    // Without wallet the full grand total goes to the payment gateway
    const pendingOrderAmount = grandTotal;
    const finalSummary = summary;

    // ── 17. Wallet / Savings redeem  (REDEEM DISABLED) ────────
    // (wallet redeem block unchanged — still disabled; see your original file)
    const usedWalletAmount = 0;
    const usedWalletGold = 0;
    const usedWalletSilver = 0;

    // ── 18. Active payment gateway ────────────────────────────
    const activeGateway = await prisma.amigoPaygateway.findFirst({
      where: { status: 0, paymode: "Live" },
      orderBy: { id: "asc" },
    });

    // Schema: keyName String[] / keyValue String[]  (parallel arrays)
    // Older rows may have been saved as a single "{a,b}" style string,
    // so every value is normalized into a plain string array first.
    const toStringArray = (v) => {
      if (Array.isArray(v)) return v.map((x) => String(x ?? "").trim());
      if (v === null || v === undefined) return [];
      return String(v)
        .replace(/[{}"]/g, "")
        .split(",")
        .map((x) => x.trim());
    };

    // Normalize a key name: "Merchant_ID" / "merchant id" / "MerchantId" → "merchantid"
    const normKey = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

    const parseGatewayKeys = (gateway) => {
      const names = toStringArray(gateway?.keyName);
      const values = toStringArray(gateway?.keyValue);
      const result = {};
      names.forEach((name, i) => {
        if (name) result[normKey(name)] = values[i] ?? "";
      });
      return result;
    };

    const gatewayKeys2 = activeGateway ? parseGatewayKeys(activeGateway) : {};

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

    // REDEEM DISABLED: no "paid by wallet only" path, always go to the gateway
    const paidByWalletOnly = false;

    try {
      switch (String(quickPaymentMethod)) {
        case "1": {
          // Razorpay (web: use Razorpay Checkout JS with key_id + order_id)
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
          if (!razorData?.id) {
            throw new Error(
              `Razorpay order failed: ${razorData?.error?.description || "unknown error"}`,
            );
          }
          paymentOrderId = razorData.id;
          buyPaymentMethod = 1;
          extraPaymentData = {
            payload_data: {
              key_id: process.env.RAZORPAY_KEY_ID, // public key, needed by Checkout JS
              order_id: razorData.id,
              amount: Math.round(pendingOrderAmount * 100),
              currency: "INR",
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

          // Browser return URL (set SITE_URL in .env per environment)
          const siteUrl = (
            process.env.SITE_URL || "https://dhandigigold.com"
          ).replace(/\/+$/, "");

          const pp = await Promise.race([
            initiatePaymentWeb({
              gateway: resolvedGateway,
              order,
              userId: cleanUserId,
              orderId: phonePeOrderId,
              amount: pendingOrderAmount,
              returnUrl: `${siteUrl}/payment-status?order_id=${encodeURIComponent(
                phonePeOrderId,
              )}`,
            }),
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error("PhonePe timeout")), 15000),
            ),
          ]);

          // Mobile returns an SDK token. Web needs a redirect URL instead.
          const hasToken = !!pp?.phonepe_payload_data?.token;
          const hasRedirect = !!(
            pp?.payload_data?.redirectUrl ||
            pp?.phonepe_payload_data?.redirectUrl ||
            pp?.redirectUrl
          );
          if (!hasToken && !hasRedirect) {
            throw new Error("PhonePe returned no token / redirect url");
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
          // CCAvenue (web: auto-submit a form POST to payment_url with enc_request + access_code)
          const crypto2 = require("crypto");

          // Keys are stored in amigo_paygateway.key_name[] / key_value[]
          const merchantId = String(
            gatewayKeys2["merchantid"] || gatewayKeys2["merchantid1"] || "",
          ).trim();
          const accessCode = String(gatewayKeys2["accesscode"] || "").trim();
          const workingKey = String(
            gatewayKeys2["workingkey"] || gatewayKeys2["encryptionkey"] || "",
          ).trim();

          const missingKeys = [];
          if (!merchantId) missingKeys.push("Merchant_ID");
          if (!accessCode) missingKeys.push("Access_Code");
          if (!workingKey) missingKeys.push("Working_Key");
          if (missingKeys.length) {
            throw new Error(
              `CCAvenue keys missing in amigo_paygateway: ${missingKeys.join(", ")}. ` +
              `Found key_name: [${toStringArray(activeGateway?.keyName).join(", ")}]`,
            );
          }

          const baseUrl = String(process.env.BASE_URL || "").replace(/\/+$/, "");
          if (!baseUrl) {
            throw new Error("BASE_URL is not set in .env (needed for CCAvenue redirect/cancel URLs)");
          }

          paymentOrderId = `CCAVENUE_${orderNo}_${Date.now()}`;

          const redirectUrl = `${baseUrl}/api/ccavenue-buy-response`;
          const cancelUrl = `${baseUrl}/api/ccavenue-buy-cancel`;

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

          // CCAvenue standard: key = MD5(working key) (16 bytes), IV = 0x00..0x0f
          const ccKey = crypto2.createHash("md5").update(workingKey).digest();
          const ccIv = Buffer.from([
            0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
            0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
          ]);
          const cipher2 = crypto2.createCipheriv("aes-128-cbc", ccKey, ccIv);
          let encRequest2 = cipher2.update(plainText, "utf8", "hex");
          encRequest2 += cipher2.final("hex");

          buyPaymentMethod = 8;
          extraPaymentData = {
            payload_data: {
              merchant_id: merchantId,
              access_code: accessCode,
              enc_request: encRequest2,
              payment_url:
                "https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction",
            },
            sdkpayload: {},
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

      // Any real gateway failing must stop checkout (an empty/fallback payment id can never be paid)
      if (["1", "3", "8"].includes(String(quickPaymentMethod))) {
        await prisma.amigoOrders.update({
          where: { id: order.id },
          data: { orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
        });

        return res.status(502).json({
          text: "Error",
          message: "Unable to start payment. Please try again.",
          // Shown only outside production so you can see the real reason in Postman
          ...(process.env.NODE_ENV !== "production" && {
            debug: gatewayErr.message,
          }),
        });
      }

      paymentOrderId = `FALLBACK_${Date.now()}_${order.id}`;
      extraPaymentData = {
        payload_data: {},
        phonepe_payload_data: {},
        sdkpayload: {},
      };
    }

    // amount to be paid via gateway (payment status NOT marked paid)
    await prisma.amigoOrders.update({
      where: { id: order.id },
      data: {
        paidAmount: String(pendingOrderAmount),
        paymentOrderId: paymentOrderId,
        paymentGatewayType: resolvedGateway.toLowerCase().trim(),
      },
    });

    // ── 20. Respond (no PDF generation here) ──────────────────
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
        gift_card_amount: giftTotal.toFixed(2),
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
        shipping_address: finalShippingAddress,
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
    });

    return;
  } catch (err) {
    console.error("web-buy-gold error:", err);
    if (!res.headersSent) {
      return res.status(500).json({ text: "Error", message: err.message });
    }
  }
});

// ----------------------------------------------------------------------------
// POST /web-user-order-status   (called after the gateway returns to the site)
//
// Response convention (payment_status):
//   1 = paid      2 = failed      0 = pending / unknown
// Every non-success response also carries data.order_status:
//   "paid" | "failed" | "pending"
//
// Changes in this version:
//   1. Manual / custom / online-qr gateways can no longer be marked paid from
//      a client-supplied transaction_id (web checkout never uses them).
//   2. Razorpay: only marks Failed when every attempt failed; "no payment yet"
//      or a fetch error stays pending and writes nothing.
//   3. Razorpay paid transition is claimed atomically so concurrent checks
//      cannot double-run cart cleanup / invoice / notifications.
//   4. PhonePe FAILED now returns payment_status 2 (was 0, same as pending).
//   5. Cart cleanup only removes the checked items that were ordered.
//   6. Ledger repair on an already-paid order can no longer break the response.
// ----------------------------------------------------------------------------
router.post("/web-user-order-status", requireWebUserAuth, async (req, res) => {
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

    // WEB SECURITY: body user_id must match the logged-in user
    const authUserId = getAuthUserId(req);
    if (authUserId && authUserId !== cleanUserId) {
      return res
        .status(403)
        .json({ text: "Error", message: "Unauthorized request" });
    }

    // ── 1. Find order by payment_order_id or order_number ─────
    const order = await prisma.amigoOrders.findFirst({
      where: {
        userId: cleanUserId,
        OR: [
          { paymentOrderId: String(order_id) },
          { orderNumber: String(order_id) },
        ],
      },
    });

    if (!order) {
      return res.status(404).json({
        text: "Error",
        message: "Order not found.",
        payment_status: 0,
        data: { order_status: "pending" },
      });
    }

    const paymentGatewayType = (order.paymentGatewayType || "").toLowerCase();

    // ---- helpers ------------------------------------------------------
    const baseData = {
      order_id: String(order.orderNumber),
      order_db_id: String(order.id),
    };

    const pendingResponse = (message) =>
      res.status(200).json({
        text: "Success",
        message,
        payment_status: 0,
        data: { ...baseData, order_status: "pending" },
      });

    const failedResponse = (message) =>
      res.status(200).json({
        text: "Error",
        message,
        payment_status: 2,
        data: { ...baseData, order_status: "failed" },
      });

    // cart cleanup + coupon usage (only after a confirmed payment)
    const finalizePaidOrder = async () => {
      // only the checked items that were actually ordered
      await prisma.amigoShoppingCarts.deleteMany({
        where: {
          userId: cleanUserId,
          isChecked: true,
          OR: [{ cartType: null }, { cartType: { not: "2" } }],
        },
      });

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
            .catch(() => { });
        }
      }
    };

    // invoice + notification (only after a confirmed payment)
    const sendPaidNotifications = async () => {
      const paidOrder = { ...order, paymentStatus: 1 };
      try {
        await generateBuyOrderInvoicePdf({
          order: paidOrder,
          userId: cleanUserId,
        });
      } catch (invoiceErr) {
        console.error("Buy invoice generation failed:", invoiceErr);
      }

      await sendBuyOrderSuccessNotification({
        order: paidOrder,
        userId: cleanUserId,
      }).catch((err) => {
        console.error("Buy success notification error:", err.message);
      });
    };

    const buildSuccessResponse = async (txnId) => {
      const freshOrder = await prisma.amigoOrders.findUnique({
        where: { id: order.id },
      });
      const successData = await buildPaymentSuccessData(patchOrder(freshOrder), {
        txnId: txnId ?? null,
      });
      return res.status(200).json({
        text: "Success",
        message: "Your order has been placed successfully",
        payment_status: 1,
        data: { ...baseData, ...successData, order_status: "paid" },
      });
    };

    // ── 2. Already paid — return early ────────────────────────
    if (order.paymentStatus == 1) {
      // REDEEM DISABLED: await applyPendingWalletDeduction(prisma, order);
      let pp = null;
      try {
        pp = JSON.parse(order.transactionDetails || "null");
      } catch { }

      // ledger repair must never break the success response
      try {
        console.log(
          "[web-order-status] already paid, ledger repair, txn:",
          pp?.paymentDetails?.[0]?.transactionId,
        );
        console.log("[ledger] ensureLedgerRow order", order.id);
        if (pp) await ensureLedgerRow(order, pp);
      } catch (ledgerErr) {
        console.error("[web-order-status] ledger repair failed:", ledgerErr);
      }

      return buildSuccessResponse(null);
    }

    // ── 3. manual / custom / online-qr gateways ───────────────
    // The web checkout only supports PhonePe, Razorpay and CCAvenue.
    // A client-supplied transaction_id must NEVER mark an order as paid,
    // so these gateway types just report "pending" and write nothing.
    if (
      paymentGatewayType === "online-qr" ||
      paymentGatewayType === "manual" ||
      paymentGatewayType === "wallet" ||
      paymentGatewayType === "custom" ||
      paymentGatewayType === "bank transfer" ||
      paymentGatewayType === ""
    ) {
      return pendingResponse("Payment not completed.");
    }

    // ── 4. Razorpay ───────────────────────────────────────────
    if (paymentGatewayType === "razorpay") {
      let razorData = null;

      try {
        const razorRes = await fetch(
          `https://api.razorpay.com/v1/orders/${order.paymentOrderId}/payments`,
          {
            method: "GET",
            headers: {
              Authorization: `Basic ${Buffer.from(
                `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`,
              ).toString("base64")}`,
            },
          },
        );
        razorData = await razorRes.json();
      } catch (e) {
        console.error("Razorpay status check error:", e);
      }

      // network / API problem: do not touch the order, stay pending
      if (!razorData || !Array.isArray(razorData.items)) {
        return res.status(200).json({
          text: "Error",
          message: "Payment verification failed.",
          payment_status: 0,
          data: { ...baseData, order_status: "pending" },
        });
      }

      const attempts = razorData.items;
      const captured = attempts.find((p) => p.status === "captured");

      // 4a. captured → paid (claim the transition atomically)
      if (captured) {
        const claim = await prisma.amigoOrders.updateMany({
          where: { id: order.id, paymentStatus: { not: 1 } },
          data: {
            paymentStatus: 1,
            orderStatus: "Processing",
            buyGoldPaymentStatus: "Paid",
            transactionDetails: JSON.stringify(razorData),
            checked: 1,
          },
        });

        // only the request that actually flipped the order does the side effects
        if (claim.count === 1) {
          await finalizePaidOrder();
          await sendPaidNotifications();
        }

        return buildSuccessResponse(captured.id);
      }

      // 4b. every attempt failed → failed
      const allFailed =
        attempts.length > 0 && attempts.every((p) => p.status === "failed");

      if (allFailed) {
        await prisma.amigoOrders.updateMany({
          where: { id: order.id, paymentStatus: { not: 1 } },
          data: {
            paymentStatus: 2,
            orderStatus: "Failed",
            buyGoldPaymentStatus: "Failed",
            transactionDetails: JSON.stringify(razorData),
            checked: 1,
          },
        });

        return failedResponse("Payment failed.");
      }

      // 4c. no attempt yet, or created / authorized → still pending
      return pendingResponse("Payment pending.");
    }

    // ── 5. PhonePe ────────────────────────────────────────────
    if (paymentGatewayType.includes("phonepe")) {
      try {
        const { client } = await getPhonePeClient();
        const ppResponse = await client.getOrderStatus(order.paymentOrderId);
        const state = (ppResponse.state || "").toUpperCase();

        // console.log(
        //   "[web-order-status] PhonePe state:",
        //   state,
        //   "orderId:",
        //   order.paymentOrderId,
        // );
        // console.log("[verifyPhonePeSaveOrder] full:", JSON.stringify(ppResponse)); // <-- add here

        // console.log("[verifyPhonePeSaveOrder] PhonePe:", {
        //   orderNo,
        //   state,
        //   amount: pp?.amount,
        // });

        if (state === "COMPLETED") {
          // markBuyOrderPaid should be idempotent (the webhook calls it too)
          const { txnId } = await markBuyOrderPaid(order, ppResponse);
          return buildSuccessResponse(
            txnId || ppResponse?.paymentDetails?.[0]?.transactionId || null,
          );
        }

        if (state === "FAILED") {
          const updated = await prisma.amigoOrders.updateMany({
            where: { id: order.id, paymentStatus: { not: 1 } },
            data: {
              paymentStatus: 2,
              orderStatus: "Failed",
              buyGoldPaymentStatus: "Failed",
            },
          });

          // notify once, only for the request that flipped the order
          if (updated.count === 1) {
            await sendNotification({
              message_type: "push",
              purpose: "payment_failed",
              userId: cleanUserId,
              applicationType: "customer_application",
            }).catch(() => { });
          }

          return failedResponse("Payment failed.");
        }

        // PENDING
        return pendingResponse("Payment pending.");
      } catch (ppErr) {
        console.error("[web-order-status] PhonePe check failed:", ppErr);
        return res.status(200).json({
          text: "Error",
          message: "Payment verification failed.",
          payment_status: 0,
          data: { ...baseData, order_status: "pending" },
        });
      }
    }

    // ── 6. CCAvenue (order is marked paid by your ccavenue-buy-response callback) ──
    if (paymentGatewayType === "ccavenue") {
      // order.paymentStatus != 1 here (already-paid case returned above)
      if (Number(order.paymentStatus) === 2) {
        return failedResponse("Payment failed.");
      }
      return pendingResponse("Payment pending.");
    }

    // ── 7. Fallback ───────────────────────────────────────────
    return pendingResponse("Payment status unknown.");
  } catch (err) {
    console.error("web-user-order-status error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/phonepe-buy-webhook", async (req, res) => {
  try {
    const merchantOrderId =
      req.body?.payload?.merchantOrderId || req.body?.payload?.originalMerchantOrderId;
    if (!merchantOrderId) return res.sendStatus(200);

    // Don't trust the body: re-fetch the status from PhonePe
    const { client } = await getPhonePeClient();
    const pp = await client.getOrderStatus(merchantOrderId);

    const order = await prisma.amigoOrders.findFirst({
      where: { paymentOrderId: merchantOrderId },
    });
    if (order && String(pp.state).toUpperCase() === "COMPLETED") {
      await markBuyOrderPaid(order, pp);
    } else if (order && String(pp.state).toUpperCase() === "FAILED") {
      await prisma.amigoOrders.updateMany({
        where: { id: order.id, paymentStatus: { not: 1 } },
        data: { paymentStatus: 2, orderStatus: "Failed", buyGoldPaymentStatus: "Failed" },
      });
    }
    return res.sendStatus(200);
  } catch (e) {
    console.error("phonepe webhook:", e.message);
    return res.sendStatus(500); // PhonePe will retry
  }
});

router.post("/web-validate-coupon", requireWebUserAuth, async (req, res) => {
  try {
    const { user_id, coupon_code } = req.body;

    if (!user_id) {
      return res.status(400).json({ text: "Error", message: "user_id is required" });
    }

    const code = String(coupon_code || "").trim();
    if (!code) {
      return res.status(200).json({ text: "Error", message: "Please enter a coupon code" });
    }

    const cleanUserId = Number(user_id);

    const authUserId = getAuthUserId(req);
    if (authUserId && authUserId !== cleanUserId) {
      return res.status(403).json({ text: "Error", message: "Unauthorized request" });
    }

    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: {
        userId: cleanUserId,
        isChecked: true,
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
    });

    if (!cartItems.length) {
      return res.status(200).json({ text: "Error", message: "No Products in Cart" });
    }

    // same base as /web-buy-gold: non-gift items, item.total
    const metalLines = cartItems
      .filter(
        (item) =>
          String(item.itemType || "").toLowerCase() !== "gift" &&
          !(Number(item.giftId || 0) > 0),
      )
      .map((item) => ({
        productId: String(item.productId),
        total: Number(item.total || 0),
      }));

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
        couponLabel: { equals: code, mode: "insensitive" },
      },
      include: {
        couponUsers: { select: { userId: true } },
        couponProducts: { select: { productId: true } },
      },
    });

    const couponData =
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
      return res.status(200).json({ text: "Error", message: "Invalid or expired coupon" });
    }

    const couponProductIds = couponData.couponProducts.map((p) => String(p.productId));
    const eligibleBase = metalLines
      .filter(
        (l) => couponProductIds.length === 0 || couponProductIds.includes(l.productId),
      )
      .reduce((s, l) => s + l.total, 0);

    const val = Number(couponData.priceValue || 0);
    const raw = couponData.discountType === 1 ? (eligibleBase * val) / 100 : val;
    const couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

    if (couponDiscount <= 0) {
      return res.status(200).json({
        text: "Error",
        message: "Coupon not applicable to items in your cart",
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Coupon applied",
      data: {
        coupon_code: couponData.couponLabel,
        discount_type: couponData.discountType === 1 ? "percent" : "flat",
        discount_value: val,
        eligible_base: eligibleBase.toFixed(2),
        coupon_discount: couponDiscount.toFixed(2),
      },
    });
  } catch (err) {
    console.error("web-validate-coupon error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});


// Always returns a guaranteed absolute URL
const getSiteUrl = () => {
  let u = String(process.env.SITE_URL || "https://dhandigigold.com").trim();

  // Fallback if env is empty, literal undefined/null, or accidentally written as a path
  if (!u || u === "undefined" || u === "null" || u.startsWith("/")) {
    u = "https://dhandigigold.com";
  }

  // Prepend https:// if protocol is missing
  if (!/^https?:\/\//i.test(u)) {
    u = `https://${u}`;
  }

  return u.replace(/\/+$/, "");
};

const redirectToPaymentStatus = (res, orderId, reason) => {
  const baseUrl = getSiteUrl();
  // Explicitly construct absolute URL to prevent relative path resolution bugs
  const url = new URL(`${baseUrl}/payment-status`);

  if (orderId) {
    url.searchParams.set("order_id", String(orderId));
  }
  if (reason) {
    url.searchParams.set("reason", reason);
  }

  console.log("[Redirect] Redirecting to:", url.toString());
  return res.redirect(303, url.toString());
};

router.post(
  "/ccavenue-buy-cancel",
  require("express").urlencoded({ extended: false }),
  async (req, res) => {
    let returnId = "";
    try {
      const encResp = req.body?.encResp;
      if (!encResp) return redirectToPaymentStatus(res, "", "cancelled");

      const toArr = (v) =>
        Array.isArray(v)
          ? v.map((x) => String(x ?? "").trim())
          : v == null
            ? []
            : String(v).replace(/[{}"]/g, "").split(",").map((x) => x.trim());
      const norm = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

      const gateways = await prisma.amigoPaygateway.findMany({
        where: { status: 0 },
        orderBy: { id: "asc" },
      });
      const isCC = (g) => /cc\s*avenue/i.test(g.gatewayName || "");
      const gw =
        gateways.find((g) => String(g.paymode || "").toLowerCase() === "live" && isCC(g)) ||
        gateways.find(isCC);
      if (!gw) throw new Error("CCAvenue gateway not found");

      const names = toArr(gw.keyName);
      const values = toArr(gw.keyValue);
      const keys = {};
      names.forEach((n, i) => { if (n) keys[norm(n)] = values[i] ?? ""; });
      const workingKey = String(keys.workingkey || keys.encryptionkey || "").trim();
      if (!workingKey) throw new Error("CCAvenue working key missing");

      const key = crypto.createHash("md5").update(workingKey).digest();
      const iv = Buffer.from("000102030405060708090a0b0c0d0e0f", "hex");
      const d = crypto.createDecipheriv("aes-128-cbc", key, iv);
      const plain = d.update(String(encResp), "hex", "utf8") + d.final("utf8");
      const data = Object.fromEntries(new URLSearchParams(plain));

      const or = [];
      if (data.order_id) or.push({ paymentOrderId: String(data.order_id) });
      if (data.merchant_param2) or.push({ orderNumber: String(data.merchant_param2) });

      const order = or.length
        ? await prisma.amigoOrders.findFirst({ where: { OR: or } })
        : null;

      if (!order) {
        return redirectToPaymentStatus(res, data.order_id || "", "cancelled");
      }

      // use paymentOrderId so it matches what /web-user-order-status looks up
      returnId = order.paymentOrderId || order.orderNumber;

      await prisma.amigoOrders.updateMany({
        where: { id: order.id, paymentStatus: { not: 1 } },
        data: {
          paymentStatus: 2,
          orderStatus: "Failed",
          buyGoldPaymentStatus: "Failed",
          transactionDetails: JSON.stringify(data),
        },
      });

      return redirectToPaymentStatus(res, returnId, "cancelled");
    } catch (err) {
      console.error("[ccavenue-cancel] error:", err.message);
      return redirectToPaymentStatus(res, returnId, "cancelled");
    }
  },
);

router.post(
  "/ccavenue-buy-response",
  require("express").urlencoded({ extended: false }),
  async (req, res) => {
    let returnId = "";

    try {
      const encResp = req.body?.encResp;
      if (!encResp) {
        console.error("[ccavenue-response] no encResp in body");
        return redirectToPaymentStatus(res, "", "no_response");
      }

      // ── 1. Working key from amigo_paygateway ──
      const toArr = (v) =>
        Array.isArray(v)
          ? v.map((x) => String(x ?? "").trim())
          : v == null
            ? []
            : String(v).replace(/[{}"]/g, "").split(",").map((x) => x.trim());
      const norm = (k) => String(k || "").toLowerCase().replace(/[^a-z0-9]/g, "");

      const gateways = await prisma.amigoPaygateway.findMany({
        where: { status: 0 },
        orderBy: { id: "asc" },
      });
      const isCC = (g) => /cc\s*avenue/i.test(g.gatewayName || "");
      const gw =
        gateways.find((g) => String(g.paymode || "").toLowerCase() === "live" && isCC(g)) ||
        gateways.find(isCC);
      if (!gw) throw new Error("CCAvenue gateway not found");

      const names = toArr(gw.keyName);
      const values = toArr(gw.keyValue);
      const keys = {};
      names.forEach((n, i) => { if (n) keys[norm(n)] = values[i] ?? ""; });
      const workingKey = String(keys.workingkey || keys.encryptionkey || "").trim();
      if (!workingKey) throw new Error("CCAvenue working key missing");

      // ── 2. Decrypt ──
      const key = crypto.createHash("md5").update(workingKey).digest();
      const iv = Buffer.from("000102030405060708090a0b0c0d0e0f", "hex");
      const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
      const plain = decipher.update(String(encResp), "hex", "utf8") + decipher.final("utf8");
      const data = Object.fromEntries(new URLSearchParams(plain));

      console.log("[ccavenue-response] decrypted:", {
        order_id: data.order_id,
        order_status: data.order_status,
        tracking_id: data.tracking_id,
        amount: data.amount,
        merchant_param2: data.merchant_param2,
        failure_message: data.failure_message,
      });

      // ── 3. Find order ──
      const or = [];
      if (data.order_id) or.push({ paymentOrderId: String(data.order_id) });
      if (data.merchant_param2) or.push({ orderNumber: String(data.merchant_param2) });

      const order = or.length
        ? await prisma.amigoOrders.findFirst({ where: { OR: or } })
        : null;

      if (!order) {
        console.error("[ccavenue-response] order not found:", data.order_id);
        return redirectToPaymentStatus(res, data.order_id || "", "order_not_found");
      }

      // same id that /web-user-order-status looks up
      returnId = order.paymentOrderId || order.orderNumber;

      // duplicate callback / refresh
      if (Number(order.paymentStatus) === 1) {
        return redirectToPaymentStatus(res, returnId);
      }

      const status = String(data.order_status || "").toLowerCase();

      // ── 4. SUCCESS ──
      if (status === "success") {
        const paidAmt = Number(data.amount || 0);
        const expected = Number(order.paidAmount || order.total || 0);

        if (Math.abs(paidAmt - expected) > 0.01) {
          console.error(
            `[ccavenue-response] amount mismatch order ${order.id}: paid ${paidAmt} vs expected ${expected}`,
          );
          await prisma.amigoOrders.updateMany({
            where: { id: order.id, paymentStatus: { not: 1 } },
            data: {
              paymentStatus: 2,
              orderStatus: "Failed",
              buyGoldPaymentStatus: "Failed",
              transactionDetails: JSON.stringify(data),
            },
          });
          return redirectToPaymentStatus(res, returnId, "amount_mismatch");
        }

        const ppShape = {
          state: "COMPLETED",
          orderId: order.paymentOrderId,
          amount: Math.round(paidAmt * 100),
          paymentDetails: [
            {
              transactionId: data.tracking_id || data.bank_ref_no || "",
              paymentMode: data.payment_mode || "CCAVENUE",
              state: "COMPLETED",
              amount: Math.round(paidAmt * 100),
              timestamp: Date.now(),
              ccavenue: data,
            },
          ],
        };

        await markBuyOrderPaid(order, ppShape);
        return redirectToPaymentStatus(res, returnId);
      }

      // ── 5. Aborted / Failure / Invalid / Timeout ──
      // "Aborted" = user cancelled on the bank page; treat as cancelled
      const reason = status === "aborted" ? "cancelled" : "failed";

      await prisma.amigoOrders.updateMany({
        where: { id: order.id, paymentStatus: { not: 1 } },
        data: {
          paymentStatus: 2,
          orderStatus: "Failed",
          buyGoldPaymentStatus: "Failed",
          transactionDetails: JSON.stringify(data),
        },
      });

      return redirectToPaymentStatus(res, returnId, reason);
    } catch (err) {
      console.error("[ccavenue-response] error:", err);
      // returnId is set once the order is found, so the page can still check it
      return redirectToPaymentStatus(res, returnId, "server_error");
    }
  },
);

const normalizeSaveStatus = (o) => {
  const pay = String(o.paymentStatus || "").toLowerCase();
  const ord = String(o.orderStatus || "").toLowerCase();

  if (["success", "paid"].includes(pay) || ord === "paid") return "success";
  if (pay === "cancelled" || ord === "cancelled") return "cancelled";
  if (["failed", "failure"].includes(pay) || ord === "failed") return "failed";
  return "pending";
};

// Bonus wallet credit, given only after the payment is confirmed
async function creditSaveBonus(order) {
  const offers = await prisma.amigoDigiOrderExtraBonusSettings.findMany({
    where: {
      status: { in: ["active", "Active"] },
      OR: [
        { metalType: String(order.metalType).toLowerCase() },
        { metalType: String(order.metalType) },
        { metalType: "both" },
        { metalType: null },
      ],
    },
  });

  let bonus = 0;
  for (const offer of offers) {
    if (offer.fromDate && offer.toDate) {
      const from = new Date(offer.fromDate);
      const to = new Date(offer.toDate);
      to.setHours(23, 59, 59, 999);
      const orderDate = new Date(order.orderDate || order.createdAt);
      if (orderDate < from || orderDate > to) continue;
    }
    if (Number(order.amount) < Number(offer.minimumOrderAmount || 0)) continue;
    if (offer.taxFree == 1 || offer.taxFree === true) continue;
    const amt = Number(offer.bonusAmount || 0);
    if (amt > 0) bonus += amt;
  }

  if (bonus <= 0) return;

  // guard against a double credit
  const already = await prisma.digiWalletTransaction.findFirst({
    where: { orderId: order.id, source: "bonus_offer" },
  });
  if (already) return;

  await prisma.amigoDigiWallet.upsert({
    where: { userId: order.userId },
    update: { balance: { increment: bonus } },
    create: { userId: order.userId, balance: bonus },
  });

  await prisma.digiWalletTransaction.create({
    data: {
      userId: order.userId,
      amount: bonus,
      type: "credit",
      source: "bonus_offer",
      notes: `Bonus credit for order ${order.orderNo}`,
      orderId: order.id,
    },
  });
}

// ── ONE route: CCAvenue (success + cancel) and the PhonePe webhook ─────────
router.all("/web-save-payment-response", async (req, res) => {
  const body = req.body || {};
  let orderNo = String(req.query.order || "").trim();

  const goToStatus = (status) =>
    res.redirect(
      303, // switches POST -> GET on the status page
      `${SITE_URL}/payment-status?order=${encodeURIComponent(orderNo)}&type=save&status=${status}`,
    );

  try {
    // ───────────── CCAvenue (success or cancel) ─────────────
    if (body.encResp) {
      const { workingKey } = await getCCavenueKeys();
      const info = Object.fromEntries(
        new URLSearchParams(ccDecrypt(body.encResp, workingKey)),
      );

      console.log("[web-save-payment-response] CCAvenue:", {
        order_id: info.order_id,
        order_status: info.order_status,
        amount: info.amount,
        tracking_id: info.tracking_id,
      });

      orderNo = String(info.order_id || orderNo).trim();

      // CHANGED: findUnique -> findFirst
      const order = await prisma.digigoldOrder.findFirst({
        where: { orderNo },
        select: { totalAmount: true },
      });

      if (!order) {
        console.error("[web-save-payment-response] order not found:", orderNo);
        return goToStatus("failed");
      }

      const status = String(info.order_status || "").toLowerCase();

      if (status === "success") {
        const paid = Number(info.amount);
        const expected = Number(order.totalAmount);

        if (!Number.isFinite(paid) || Math.abs(paid - expected) > 0.01) {
          console.error("[web-save-payment-response] AMOUNT MISMATCH", {
            orderNo,
            paid,
            expected,
          });
          return goToStatus("failed");
        }

        await onSavePaymentSuccess(orderNo, {
          trackingId: info.tracking_id || null,  // gateway order ID
          bankRefNo: info.bank_ref_no || null,   // bank reference / UTR
          gatewayResponse: JSON.stringify(info), // raw response
        });
        return goToStatus("success");
      }

      // Aborted = user cancelled, anything else = failed
      const finalState = status === "aborted" ? "cancelled" : "failed";

      await prisma.digigoldOrder.updateMany({
        where: { orderNo, paymentStatus: "pending" },
        data: { paymentStatus: finalState, orderStatus: finalState },
      });

      return goToStatus(finalState);
    }

    // ───────────── PhonePe webhook (server to server) ─────────────
    const webhookOrderNo = body?.payload?.merchantOrderId;

    if (webhookOrderNo) {
      // The body is not trusted: only the order number is used,
      // and PhonePe is asked directly for the real state.
      const state = await verifyPhonePeSaveOrder(String(webhookOrderNo).trim());
      console.log("[web-save-payment-response] webhook:", webhookOrderNo, state);
      return res.status(200).json({ ok: true });
    }

    // ───────────── PhonePe browser return (if ever pointed here) ─────────────
    if (orderNo) {
      // CHANGED: only run the PhonePe check for PhonePe orders
      const o = await prisma.digigoldOrder.findFirst({
        where: { orderNo },
        select: { gatewayName: true, paymentType: true },
      });
      const isPhonePe = String(o?.gatewayName || o?.paymentType || "")
        .toLowerCase()
        .includes("phonepe");

      if (isPhonePe) {
        const state = await verifyPhonePeSaveOrder(orderNo);
        return goToStatus(state);
      }
      return goToStatus("pending"); // status page re-checks with the server
    }

    console.error("[web-save-payment-response] no order number in request");
    return goToStatus("failed");
  } catch (err) {
    console.error("[web-save-payment-response]", err);

    // A webhook must get a non-200 so PhonePe retries it
    if (body?.payload?.merchantOrderId) {
      return res.status(500).json({ ok: false });
    }

    return goToStatus("pending"); // the status page re-checks with the server
  }
});

async function onSavePaymentSuccess(orderNo, gw = {}) {
  // ── 1. Gateway details ────────────────────────────────────────────────
  // CCAvenue: the route can pass { trackingId, bankRefNo, gatewayResponse }.
  // PhonePe (webhook / status route): nothing is passed, so ask PhonePe here.
  // This never blocks the payment: if it fails, the order is still marked paid.
  if (!gw.gatewayResponse) {
    try {
      const o = await prisma.digigoldOrder.findFirst({
        where: { orderNo },
        select: { gatewayName: true, paymentType: true },
      });

      const isPhonePe = String(o?.gatewayName || o?.paymentType || "")
        .toLowerCase()
        .includes("phonepe");

      if (isPhonePe) {
        const { client } = await getPhonePeClient();
        const pp = await client.getOrderStatus(orderNo);
        const detail = Array.isArray(pp?.paymentDetails)
          ? pp.paymentDetails[0]
          : null;

        gw = {
          trackingId: pp?.orderId || null, // gateway order ID
          bankRefNo: detail?.transactionId || detail?.rail?.utr || null, // transaction ID / UTR
          gatewayResponse: JSON.stringify(pp), // raw response
        };
      }
    } catch (e) {
      console.error("[onSavePaymentSuccess] gateway details fetch failed:", e);
    }
  }

  // Columns that store the gateway details.
  // gatewayResponse exists (your mobile code writes it). Rename the other two
  // to your real column names, or delete the lines if the columns don't exist.
  const gwFields = {
    gatewayResponse: gw.gatewayResponse ?? null,
    // trackingId: gw.trackingId ?? null,   // gateway order ID
    // bankRefNo: gw.bankRefNo ?? null,     // transaction ID / UTR
  };

  // ── 2. Claim the order (idempotent: only the first caller proceeds) ───
  // "cancelled" is included so a late successful payment is not ignored.
  // A "success" order is never claimed again.
  const claimed = await prisma.digigoldOrder.updateMany({
    where: {
      orderNo,
      paymentStatus: { in: ["pending", "failed", "cancelled"] },
    },
    data: {
      paymentStatus: "success",
      orderStatus: "paid",
      ...gwFields,
    },
  });
  if (claimed.count === 0) return;

  // orderNo is not @unique, so findFirst
  const order = await prisma.digigoldOrder.findFirst({ where: { orderNo } });
  if (!order) return;

  // ── 3. SIP: first installment paid -> activate the subscription ───────
  if (order.orderType === "sip" && order.sipSubscriptionDbId) {
    try {
      await prisma.digigoldSipSubscription.updateMany({
        where: { id: order.sipSubscriptionDbId, status: "pending" },
        data: { status: "active" },
      });
    } catch (e) {
      console.error("[onSavePaymentSuccess] SIP activate failed:", e);
    }
  }

  // ── 4. DigiTransaction: update the pending row, else create it ────────
  try {
    const existingTxn = await prisma.digiTransaction.findFirst({
      where: { orderId: order.id },
    });

    // Same gateway fields, so the admin Gateway tab shows them.
    // Rename to your real digiTransaction column names (transactionId etc.).
    const txnGwFields = {
      gatewayResponse: gw.gatewayResponse ?? null,
      // transactionId: gw.bankRefNo ?? null,
      // gatewayOrderId: gw.trackingId ?? null,
    };

    if (existingTxn) {
      await prisma.digiTransaction.update({
        where: { id: existingTxn.id },
        data: { paymentStatus: "success", ...txnGwFields },
      });
    } else {
      await prisma.digiTransaction.create({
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
          paymentStatus: "success",
          gatewayName: order.gatewayName,
          ...txnGwFields,
          ...(order.orderType === "sip" && {
            sipInstNo: order.sipInstallmentNo,
          }),
        },
      });
    }
  } catch (e) {
    console.error("[onSavePaymentSuccess] DigiTransaction failed:", e);
  }

  // ── 5. Bonus wallet credit (after the payment is confirmed) ───────────
  try {
    await creditSaveBonus(order);
  } catch (e) {
    console.error("[onSavePaymentSuccess] bonus credit failed:", e);
  }

  // ---- Credit grams ----------------------------------------------------
  // Still the placeholder: paste the grams-credit part of markSaveOrderPaid
  // (from app-save-payment-response) here.
  // ----------------------------------------------------------------------

  // ── 6. Referral bonus (only the claiming caller reaches this line) ────
  try {
    await giveSaveReferralBonuses({ userId: order.userId, order });
  } catch (e) {
    console.error("[SAVE REF BONUS]", e);
  }
}

// ── GET /web-save-order-status?order=<orderNo> ─────────────────────────────
router.get("/web-save-order-status", requireWebUserAuth, async (req, res) => {
  try {
    const userId = Number(getAuthUserId(req));
    const orderNo = String(
      req.query.order || req.body?.order || req.body?.order_no || "",
    ).trim();

    if (!userId) {
      return res
        .status(200)
        .json({ status: false, success: false, message: "Unauthorized" });
    }

    if (!orderNo) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Order number is required",
      });
    }

    const orderSelect = {
      id: true,
      orderNo: true,
      orderType: true,
      metalType: true,
      caratType: true,
      goldRate: true,
      goldGrams: true,
      amount: true,
      gst: true,
      totalAmount: true,
      paymentType: true,
      gatewayName: true,
      paymentStatus: true,
      orderStatus: true,
      orderDate: true,
      planName: true,
      sipFrequency: true,
      sipInstallmentNo: true,
      sipTotalInstallments: true,
      sipNextDueDate: true,
    };

    // only the owner can read the order
    let order = await prisma.digigoldOrder.findFirst({
      where: { orderNo, userId },
      select: orderSelect,
    });

    if (!order) {
      // CHANGED: findUnique -> findFirst
      const anyOwner = await prisma.digigoldOrder.findFirst({
        where: { orderNo },
        select: { userId: true },
      });
      console.error("[web-save-order-status] NOT FOUND", {
        orderNo,
        authUserId: userId,
        orderExists: !!anyOwner,
        orderOwnerId: anyOwner?.userId,
      });

      return res
        .status(200)
        .json({ status: true, success: false, message: "Order not found" });
    }

    // Pending OR failed on PhonePe? Ask PhonePe directly (idempotent).
    // "failed" is re-checked so a successful retry is not missed.
    // "cancelled" is final here; a late payment still arrives via the webhook.
    if (
      ["pending", "failed"].includes(normalizeSaveStatus(order)) &&
      String(order.gatewayName || order.paymentType || "")
        .toLowerCase()
        .includes("phonepe")
    ) {
      try {
        await verifyPhonePeSaveOrder(order.orderNo);

        order =
          (await prisma.digigoldOrder.findFirst({
            where: { orderNo, userId },
            select: orderSelect,
          })) || order;
      } catch (e) {
        // never break the status response because of a gateway check
        console.error("[web-save-order-status] PhonePe check failed:", e);
      }
    }

    const paymentState = normalizeSaveStatus(order);

    return res.status(200).json({
      status: true,
      success: true,
      message: "Order status fetched",
      data: {
        order_id: order.id,
        order_no: order.orderNo,
        payment_state: paymentState, // success | pending | failed | cancelled
        is_final: paymentState !== "pending",
        payment_status: order.paymentStatus,
        order_status: order.orderStatus,
        order_type: order.orderType, // save | sip
        metal_type: order.metalType,
        purity: order.caratType,
        gold_grams: Number(order.goldGrams || 0).toFixed(4),
        gold_rate: Number(order.goldRate || 0).toFixed(2),
        base_amount: Number(order.amount || 0).toFixed(2),
        gst_amount: Number(order.gst || 0).toFixed(2),
        total_amount: Number(order.totalAmount || 0).toFixed(2),
        payment_gateway: order.gatewayName || order.paymentType,
        order_date: order.orderDate,
        ...(order.orderType === "sip" && {
          plan_name: order.planName,
          sip_frequency: order.sipFrequency,
          sip_installment_no: order.sipInstallmentNo,
          sip_total_installments: order.sipTotalInstallments,
          sip_next_due_date: order.sipNextDueDate
            ? new Date(order.sipNextDueDate).toISOString().split("T")[0]
            : null,
        }),
      },
    });
  } catch (err) {
    console.error("[web-save-order-status]", err);
    return res
      .status(200)
      .json({ status: false, success: false, message: err.message });
  }
});

async function generatePhonePeWebSubscriptionSetup({
  amount,
  orderId,
  userId,
  expiryDate,
  returnUrl,
  type = "sip_gold",
}) {
  const { merchantId, isProduction } = await getPhonePeClient();
 
  const amountInPaise = Math.round(Number(amount) * 100);
  if (amountInPaise < 100) {
    throw new Error("Autopay amount must be at least ₹1");
  }
  if (amountInPaise > 1500000) {
    throw new Error("Autopay amount cannot be more than ₹15,000 per debit");
  }
 
  const clean = (v) => String(v).replace(/[^A-Za-z0-9_-]/g, "");
  // same id format as mobile, so the existing webhook can find the order
  const merchantOrderId = clean(`ORDER_${type}_${orderId}`).slice(0, 63);
  const merchantSubscriptionId = clean(
    `SUB_${type}_${orderId}_${userId}_${Date.now()}`,
  ).slice(0, 63);
 
  const payload = {
    merchantOrderId,
    amount: amountInPaise, // first debit, charged at mandate setup
    expireAfter: 1800,
    paymentFlow: {
      type: "SUBSCRIPTION_CHECKOUT_SETUP",
      merchantUrls: {
        redirectUrl: returnUrl, // PhonePe sends the browser here after pay
        cancelRedirectUrl: returnUrl, // status page re-checks with the server
      },
      subscriptionDetails: {
        subscriptionType: "RECURRING",
        merchantSubscriptionId,
        authWorkflowType: "TRANSACTION",
        amountType: "FIXED",
        maxAmount: amountInPaise,
        frequency: "ON_DEMAND", // we trigger each debit via notify/redeem
        productType: "UPI_MANDATE",
        expireAt: new Date(expiryDate).getTime(),
      },
    },
  };
 
  const res = await phonepeSubApi("POST", "/checkout/v2/pay", payload);
  console.log("[PhonePe WebSub] setup HTTP", res.status, JSON.stringify(res.data));
 
  if (!res.ok || !res.data?.redirectUrl) {
    throw new Error(
      "PhonePe web subscription setup failed: " + JSON.stringify(res.data),
    );
  }
 
  return {
    redirect_url: res.data.redirectUrl,
    order_id: res.data.orderId,
    expireAt: res.data.expireAt,
    merchantId,
    paymentEnvironment: isProduction ? "PRODUCTION" : "UAT",
    merchant_subscription_id: merchantSubscriptionId,
    merchant_order_id: merchantOrderId,
  };
}

async function verifyPhonePeSaveOrder(orderNo) {
  // CHANGED: also match the SIP setup merchantOrderId (the webhook sends that one)
  const order = await prisma.digigoldOrder.findFirst({
    where: {
      OR: [{ orderNo }, { phonepe_merchant_order_id: orderNo }],
    },
    select: {
      id: true,
      userId: true,
      orderNo: true,
      orderType: true,
      totalAmount: true,
      paymentStatus: true,
      amount: true,
      metalType: true,
      orderDate: true,
      createdAt: true,
      goldGrams: true,
      goldRate: true,
      gst: true,
      gatewayName: true,
      paymentType: true,
      sipSubscriptionDbId: true,
      sipInstallmentNo: true,
      sipTotalInstallments: true,
      phonepe_merchant_order_id: true,
    },
  });
 
  if (!order) {
    console.error("[verifyPhonePeSaveOrder] order not found:", orderNo);
    return "failed";
  }
 
  // CHANGED: web SIP autopay setup uses a different PhonePe order id + status API
  if (order.orderType === "sip" && order.phonepe_merchant_order_id) {
    return verifyPhonePeWebSipSetup(order);
  }
 
  // ---- standard flow: unchanged from here ----
  const current = String(order.paymentStatus || "").toLowerCase();
  if (["success", "paid"].includes(current)) return "success";
 
  const { client } = await getPhonePeClient();
  const pp = await client.getOrderStatus(order.orderNo);
  const state = String(pp?.state || "").toUpperCase();
 
  console.log("[verifyPhonePeSaveOrder] PhonePe:", {
    orderNo,
    state,
    amount: pp?.amount,
    errorCode: pp?.errorCode,
    detailedErrorCode: pp?.detailedErrorCode,
  });
 
  if (state === "COMPLETED") {
    const paid = Number(pp?.amount) / 100;
    const expected = Number(order.totalAmount);
 
    if (!Number.isFinite(paid) || Math.abs(paid - expected) > 0.01) {
      console.error("[verifyPhonePeSaveOrder] AMOUNT MISMATCH", {
        orderNo,
        paid,
        expected,
      });
      return "failed";
    }
 
    const detail = Array.isArray(pp?.paymentDetails)
      ? pp.paymentDetails[0]
      : null;
    await onSavePaymentSuccess(order.orderNo, {
      trackingId: pp?.orderId || null, // PhonePe order id (gateway order ID)
      bankRefNo: detail?.transactionId || detail?.rail?.utr || null, // transaction ID
      gatewayResponse: JSON.stringify(pp), // raw response
    });
    return "success";
  }
 
  if (state === "FAILED") {
    // user cancel comes back as FAILED + TXN_CANCELLED
    const cancelledByUser =
      String(pp?.errorCode || "").toUpperCase() === "TXN_CANCELLED" ||
      String(pp?.detailedErrorCode || "").toUpperCase() ===
        "ORDER_CANCELLED_BY_USER";
 
    const finalState = cancelledByUser ? "cancelled" : "failed";
 
    await prisma.digigoldOrder.updateMany({
      where: {
        orderNo: order.orderNo,
        paymentStatus: { in: ["pending", "failed"] },
      },
      data: { paymentStatus: finalState, orderStatus: finalState },
    });
    return finalState;
  }
 
  // PENDING past PhonePe's own expiry -> treat as cancelled
  if (state === "PENDING" && Number(pp?.expireAt) > 0) {
    if (Date.now() > Number(pp.expireAt)) {
      await prisma.digigoldOrder.updateMany({
        where: { orderNo: order.orderNo, paymentStatus: "pending" },
        data: { paymentStatus: "cancelled", orderStatus: "cancelled" },
      });
      return "cancelled";
    }
  }
 
  return "pending";
}

router.post("/web-save-create-order", requireWebUserAuth, async (req, res) => {
  const { payment_gateway } = req.body;
  try {
    // the user always comes from the login token, never from the body
    const authUserId = getAuthUserId(req);
    if (!authUserId) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Unauthorized",
      });
    }
    const user_id = Number(authUserId);
 
    const {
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
 
    if (!metal_type) {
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
          sipFrequency: true,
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
          userId: user_id,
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
 
    const isSipCheck = plan?.planType === "subscription";
    const orderType = isSipCheck ? "sip" : "standard";
 
    const { isTestAccount, isActive, permissions } =
      await getTestAccountPaymentPermissions(user_id);
 
    const applyTestRestrictions = isTestAccount && isActive;
 
    const eligibleGateways = await prisma.amigoPaygateway.findMany({
      where: {
        paymode: "Live",
        status: 0,
        ...(isSipCheck ? { sipStatus: 0 } : { standardStatus: 0 }),
      },
      orderBy: { id: "asc" },
    });
 
    console.log("[SAVE ORDER] Request:", {
      user_id,
      plan_id,
      payment_gateway,
      isSipCheck,
    });
 
    console.log(
      "[SAVE ORDER] Eligible gateways:",
      eligibleGateways.map((gateway) => ({
        id: gateway.id,
        gatewayName: gateway.gatewayName,
        paymode: gateway.paymode,
        status: gateway.status,
        standardStatus: gateway.standardStatus,
        sipStatus: gateway.sipStatus,
      })),
    );
 
    const isGatewayAllowed = (gatewayName) => {
      if (!applyTestRestrictions) return true;
 
      return isTestGatewayAllowed({
        permissions,
        module: "digigold",
        orderType,
        gatewayName,
      });
    };
 
    if (payment_gateway) {
      const requestedName = String(payment_gateway).trim().toLowerCase();
 
      const requestedGateway = eligibleGateways.find(
        (gateway) =>
          String(gateway.gatewayName).trim().toLowerCase() === requestedName,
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
        isGatewayAllowed(gateway.gatewayName),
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
 
    // ── Purity lock ────────────────────────────────────────────────────────────
    const firstPaidOrder = await prisma.digigoldOrder.findFirst({
      where: {
        userId: user_id,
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
    const saveCharges = charges?.saveCharges || [];
    let extraChargesTotal = 0;
    if (Array.isArray(saveCharges)) {
      for (const charge of saveCharges) {
        extraChargesTotal +=
          charge.type === "percent"
            ? (baseAmount * Number(charge.value)) / 100
            : Number(charge.value);
      }
    }
 
    // ── Bonus Offers (used for the total only; credited after payment) ─────────
    const activeOffers = await prisma.amigoDigiOrderExtraBonusSettings.findMany({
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
 
    let sipSub = null;
    if (isSip) {
      const subData = {
        userId: user_id,
        planId: plan.id,
        planName: plan.planName,
        metalType: metal_type.toUpperCase(),
        frequency: plan.sipFrequency,
        totalInstallments: plan.subscriptionPeriodValue,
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
          userId: user_id,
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
        userId: user_id,
        orderNo,
        orderType: orderTypeLabel,
        metalType: metal_type.toUpperCase(),
        caratType: lockedPurity,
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
          sipFrequency: plan.sipFrequency,
          sipTotalInstallments: plan.subscriptionPeriodValue,
          sipInstallmentNo: 1,
          sipNextDueDate: nextDueDate,
        }),
      },
    });
 
    // the bonus wallet credit is given after the payment is confirmed
    // (onSavePaymentSuccess for standard, verifyPhonePeWebSipSetup for web SIP)
 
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
    let paymentData = {};
    if (!isManual) {
      const isPhonePe = quick_payment_method === 3;
 
      if (isSip && isPhonePe) {
        // CHANGED (web SIP): UPI mandate on PhonePe's hosted web page.
        // The mobile SDK token function is NOT used here any more.
        const expiryDate = new Date();
        expiryDate.setFullYear(expiryDate.getFullYear() + 10);
 
        const subPayload = await generatePhonePeWebSubscriptionSetup({
          amount: order.totalAmount,
          orderId: order.orderNo,
          userId: user_id,
          expiryDate: expiryDate.toISOString(),
          type:
            metal_type.toLowerCase() === "silver" ? "sip_silver" : "sip_gold",
          returnUrl: `${SITE_URL}/payment-status?order=${encodeURIComponent(order.orderNo)}&type=save`,
        });
 
        await prisma.digigoldSipSubscription.update({
          where: { id: sipSub.id },
          data: {
            mandateId: subPayload.merchant_subscription_id,
            gatewaySubscriptionId: subPayload.merchant_order_id,
            status: "pending",
          },
        });
 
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
          is_autopay: true,
          // the frontend redirects the browser here
          redirect_url: subPayload.redirect_url,
          redirectUrl: subPayload.redirect_url,
          merchant_subscription_id: subPayload.merchant_subscription_id,
          merchant_order_id: subPayload.merchant_order_id,
        };
      } else {
        // Standard plan OR non-PhonePe gateway -> regular one-time payment
        const [payUser, payAddr] = await Promise.all([
          prisma.amigoUsers.findUnique({
            where: { id: user_id },
            select: { fullName: true, email: true, phoneNumber: true },
          }),
          prisma.amigoUserAddress.findFirst({
            where: { userId: user_id },
          }),
        ]);
 
        const clean = (v, max = 100) =>
          String(v ?? "")
            .replace(/[^A-Za-z0-9 ,.\-/]/g, " ")
            .trim()
            .slice(0, max);
 
        paymentData = await initiatePaymentWeb({
          gateway: resolvedGateway,
          orderId: order.orderNo,
          amount: order.totalAmount,
          userId: user_id,
          // PhonePe returns to the frontend; the status page verifies it
          returnUrl: `${SITE_URL}/payment-status?order=${encodeURIComponent(order.orderNo)}&type=save`,
          // CCAvenue success and cancel use the single route
          ccSuccessPath: "/web-save-payment-response",
          ccCancelPath: "/web-save-payment-response",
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
 
        // Cache CCAvenue form HTML
        if (paymentData._formHtml && paymentData._orderId) {
          _ccavenueFormCache.set(paymentData._orderId, paymentData._formHtml);
          setTimeout(
            () => _ccavenueFormCache.delete(paymentData._orderId),
            10 * 60 * 1000,
          );
        }
      }
    }
 
    // the referral bonus runs once after the payment is confirmed
    // (onSavePaymentSuccess for standard, verifyPhonePeWebSipSetup for web SIP)
 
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
          sip_total_installments: String(plan.subscriptionPeriodValue),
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
});



module.exports = router;