// const express = require("express");
// const prisma = require("../prisma");
// const { requireAdminAuth } = require("../middleware/adminAuth");
// const multer = require("multer");
// const { sendBulkTemplateNotification } = require("../utils/otpService2");
// const cron = require("node-cron");


// const router = express.Router();
// const uploadTemplateImage = multer({
//   storage: multer.memoryStorage(),
//   limits: { fileSize: 5 * 1024 * 1024 },
//   fileFilter: (req, file, callback) => {
//     if (["image/jpeg", "image/png"].includes(file.mimetype)) {
//       callback(null, true);
//       return;
//     }
//     callback(new Error("Template image must be a JPG or PNG file."));
//   },
// });
// const singleImageUpload = (req, res, next) =>
//   uploadTemplateImage.single("image")(req, res, (error) => {
//     if (error) {
//       return res.status(400).json({ status: false, message: error.message });
//     }
//     next();
//   });
// const META_GRAPH_VERSION = "v20.0";
// const toStoredBuffer = (value, depth = 0) => {
//   if (Buffer.isBuffer(value)) return value;
//   if (ArrayBuffer.isView(value)) {
//     return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
//   }
//   if (value instanceof ArrayBuffer) return Buffer.from(value);
//   if (Array.isArray(value)) return Buffer.from(value);
//   if (value && typeof value === "object" && depth < 2) {
//     if (value.type === "Buffer" && value.data !== undefined) {
//       return toStoredBuffer(value.data, depth + 1);
//     }
//     if (value.data !== undefined) {
//       return toStoredBuffer(value.data, depth + 1);
//     }

//     const keys = Object.keys(value);
//     if (
//       keys.length > 0 &&
//       keys.every((key) => /^(0|[1-9]\d*)$/.test(key))
//     ) {
//       const indexes = keys.map(Number).sort((a, b) => a - b);
//       if (
//         indexes.every(
//           (index, position) =>
//             index === position &&
//             Number.isInteger(value[index]) &&
//             value[index] >= 0 &&
//             value[index] <= 255,
//         )
//       ) {
//         return Buffer.from(indexes.map((index) => value[index]));
//       }
//     }
//   }
//   const shape =
//     value && typeof value === "object"
//       ? `${value.constructor?.name || "Object"} with keys [${Object.keys(value).slice(0, 8).join(", ")}]`
//       : typeof value;
//   throw new TypeError(`Unsupported stored attachment data format: ${shape}.`);
// };
// const FEATURE_SETTINGS = [
//   { key: "digigold_silver", label: "DigiGold", setting: "digigold_silver" },
//   { key: "chit", label: "Chit", setting: "chit" },
//   { key: "ecommerce", label: "E-commerce", setting: "ecommerce" },
//   { key: "loan", label: "Loan", setting: "loan" },
// ];
// const FEATURE_AUDIENCE_TYPES = {
//   digigold_silver: new Set(["quick_savings", "daily", "weekly", "monthly"]),
//   chit: new Set(["daily", "weekly", "monthly", "flexible"]),
// };

// const subtractPeriod = (date, value, unit) => {
//   const result = new Date(date);
//   const amount = Number(value);

//   if (unit === "day") result.setDate(result.getDate() - amount);
//   if (unit === "week") result.setDate(result.getDate() - amount * 7);
//   if (unit === "month" || unit === "year") {
//     const day = result.getDate();
//     result.setDate(1);
//     if (unit === "month") result.setMonth(result.getMonth() - amount);
//     if (unit === "year") result.setFullYear(result.getFullYear() - amount);
//     const lastDay = new Date(
//       result.getFullYear(),
//       result.getMonth() + 1,
//       0,
//     ).getDate();
//     result.setDate(Math.min(day, lastDay));
//   }

//   return result;
// };

// const formatLegacyDate = (date) => {
//   const pad = (value) => String(value).padStart(2, "0");
//   return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
// };

// const IST_TIME_ZONE = "Asia/Kolkata";

// const toISTDatabaseDate = (value) => {
//   const date = value instanceof Date ? value : new Date(value);

//   if (Number.isNaN(date.getTime())) {
//     return null;
//   }

//   const parts = new Intl.DateTimeFormat("en-CA", {
//     timeZone: IST_TIME_ZONE,
//     year: "numeric",
//     month: "2-digit",
//     day: "2-digit",
//     hour: "2-digit",
//     minute: "2-digit",
//     second: "2-digit",
//     hourCycle: "h23",
//   }).formatToParts(date);

//   const get = (type) => parts.find((part) => part.type === type)?.value || "00";

//   const year = Number(get("year"));
//   const month = Number(get("month"));
//   const day = Number(get("day"));
//   const hour = Number(get("hour"));
//   const minute = Number(get("minute"));
//   const second = Number(get("second"));

//   return new Date(
//     Date.UTC(
//       year,
//       month - 1,
//       day,
//       hour,
//       minute,
//       second,
//       date.getMilliseconds(),
//     ),
//   );
// };

// /**
//  * Gets the current IST clock time in the same representation
//  * used by schedule_at.
//  */
// const getCurrentISTDatabaseDate = () => {
//   return toISTDatabaseDate(new Date());
// };

// const numericIds = (rows, field) =>
//   new Set(
//     rows
//       .map((row) => Number(row[field]))
//       .filter((id) => Number.isInteger(id) && id > 0),
//   );

// const buildCustomerId = (config, nextNumber, now = new Date()) => {
//   const rawFormat = Array.isArray(config.orderFormat)
//     ? config.orderFormat
//     : ["prefix", "autoincrementnumber"];
//   const format = [...rawFormat, "none", "none", "none", "none"].slice(0, 4);
//   const rawSeparators = Array.isArray(config.orderSeparators)
//     ? config.orderSeparators
//     : [];
//   const separators = [0, 1, 2, 3].map((index) =>
//     rawSeparators[index] && rawSeparators[index] !== "NONE"
//       ? rawSeparators[index]
//       : "",
//   );
//   const day = String(now.getDate()).padStart(2, "0");
//   const month = String(now.getMonth() + 1).padStart(2, "0");
//   const year = String(now.getFullYear()).slice(-2);
//   const numberWidth = String(config.startingNumber || "1").length;
//   const values = {
//     prefix: config.prefix || "",
//     autoincrementnumber: String(nextNumber).padStart(numberWidth, "0"),
//     "date-month-year": `${day}${month}${year}`,
//     suffix: config.suffix || "",
//     none: "",
//   };

//   return format.reduce((result, item, index) => {
//     const value = values[item];
//     return value ? result + value + separators[index] : result;
//   }, "");
// };

// const getPaymentOutcome = (record) => {
//   const paymentStatus = String(record.paymentStatus || "").toLowerCase();
//   const orderStatus = String(record.orderStatus || "").toLowerCase();
//   if (
//     ["success", "paid", "1"].includes(paymentStatus) ||
//     orderStatus === "paid"
//   ) {
//     return "paid";
//   }
//   if (
//     ["failed", "failure", "0"].includes(paymentStatus) ||
//     orderStatus === "failed"
//   ) {
//     return "unpaid";
//   }
//   return "pending";
// };

// const getConsecutiveUnpaidCount = (records) => {
//   let count = 0;
//   for (const record of records) {
//     if (getPaymentOutcome(record) !== "unpaid") break;
//     count += 1;
//   }
//   return count;
// };

// const parseDate = (value) => {
//   if (!value) return null;
//   const date = new Date(value);
//   return Number.isNaN(date.getTime()) ? null : date;
// };

// const normalizeFrequency = (value) => {
//   const frequency = String(value || "")
//     .trim()
//     .toLowerCase();
//   if (["daily", "day"].includes(frequency)) return "daily";
//   if (["weekly", "week"].includes(frequency)) return "weekly";
//   if (["monthly", "month"].includes(frequency)) return "monthly";
//   if (frequency === "flexible") return "flexible";
//   return "";
// };

// const getMetaWhatsAppContext = async () => {
//   const settings = await prisma.amigoWhatsappSettings.findFirst();
//   if (
//     !settings?.fbAccessToken ||
//     !settings.whatsappAppId ||
//     !settings.appSecret ||
//     !settings.whatsappBusinessAccountId
//   ) {
//     throw new Error("WhatsApp Meta credentials are not configured.");
//   }

//   const tokenParams = new URLSearchParams({
//     grant_type: "fb_exchange_token",
//     client_id: settings.whatsappAppId,
//     client_secret: settings.appSecret,
//     fb_exchange_token: settings.fbAccessToken,
//   });
//   const tokenResponse = await fetch(
//     `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?${tokenParams}`,
//   );
//   const tokenData = await tokenResponse.json();
//   if (!tokenResponse.ok || !tokenData?.access_token) {
//     throw new Error(
//       tokenData?.error?.message || "Unable to authenticate with Meta.",
//     );
//   }

//   return {
//     accessToken: tokenData.access_token,
//     appId: settings.whatsappAppId,
//     businessAccountId: settings.whatsappBusinessAccountId,
//   };
// };

// const uploadMetaTemplateImage = async (file, { accessToken, appId }) => {
//   const uploadParams = new URLSearchParams({
//     file_length: String(file.buffer.length),
//     file_type: file.mimetype,
//     file_name: file.originalname || "template-header",
//   });
//   const sessionResponse = await fetch(
//     `https://graph.facebook.com/${META_GRAPH_VERSION}/${appId}/uploads?${uploadParams}`,
//     { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } },
//   );
//   const sessionData = await sessionResponse.json();
//   if (!sessionResponse.ok || !sessionData?.id) {
//     throw new Error(
//       sessionData?.error?.message || "Unable to start Meta image upload.",
//     );
//   }

//   const uploadResponse = await fetch(
//     `https://graph.facebook.com/${META_GRAPH_VERSION}/${sessionData.id}`,
//     {
//       method: "POST",
//       headers: {
//         Authorization: `Bearer ${accessToken}`,
//         "Content-Type": "application/octet-stream",
//         file_offset: "0",
//       },
//       body: file.buffer,
//     },
//   );
//   const uploadData = await uploadResponse.json();
//   if (!uploadResponse.ok || !uploadData?.h) {
//     throw new Error(
//       uploadData?.error?.message || "Unable to upload template image to Meta.",
//     );
//   }
//   return uploadData.h;
// };

// const fetchMetaTemplate = async ({
//   accessToken,
//   businessAccountId,
//   templateName,
// }) => {
//   const params = new URLSearchParams({
//     name: templateName,
//     fields: "name,status,category,language,components,rejected_reason",
//   });
//   const response = await fetch(
//     `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
//     { headers: { Authorization: `Bearer ${accessToken}` } },
//   );
//   const data = await response.json();
//   if (!response.ok || data?.error) {
//     throw new Error(
//       data?.error?.message || "Meta template status check failed.",
//     );
//   }
//   return (
//     (Array.isArray(data?.data) ? data.data : []).find(
//       (item) => String(item.name).toLowerCase() === templateName.toLowerCase(),
//     ) || null
//   );
// };

// const submitMetaTemplate = async ({ title, bodyText, category, file }) => {
//   const { accessToken, appId, businessAccountId } =
//     await getMetaWhatsAppContext();

//   const baseName = title
//     .toLowerCase()
//     .replace(/[^a-z0-9]+/g, "_")
//     .replace(/^_+|_+$/g, "");
//   const templateName = `${baseName || "notification"}_${Date.now()}`;
//   const components = [];

//   if (file) {
//     const headerHandle = await uploadMetaTemplateImage(file, {
//       accessToken,
//       appId,
//     });
//     components.push({
//       type: "HEADER",
//       format: "IMAGE",
//       example: { header_handle: [headerHandle] },
//     });
//   } else {
//     components.push({ type: "HEADER", format: "TEXT", text: title });
//   }

//   const bodyComponent = { type: "BODY", text: bodyText };
//   const placeholderNumbers = [...bodyText.matchAll(/\{\{(\d+)\}\}/g)]
//     .map((match) => Number(match[1]))
//     .filter((number) => Number.isInteger(number) && number > 0);
//   if (placeholderNumbers.length) {
//     const highest = Math.max(...placeholderNumbers);
//     bodyComponent.example = {
//       body_text: [
//         Array.from({ length: highest }, (_, index) => `Example ${index + 1}`),
//       ],
//     };
//   }
//   components.push(bodyComponent);

//   const response = await fetch(
//     `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates`,
//     {
//       method: "POST",
//       headers: {
//         Authorization: `Bearer ${accessToken}`,
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify({
//         name: templateName,
//         language: "en_US",
//         category,
//         components,
//       }),
//     },
//   );
//   const data = await response.json();
//   if (!response.ok || data?.error) {
//     const metaError = data?.error;
//     const message = [
//       metaError?.message,
//       metaError?.error_data?.details,
//       metaError?.error_user_msg,
//     ]
//       .filter(Boolean)
//       .join(" ");
//     throw new Error(message || "Meta rejected the template submission.");
//   }

//   return {
//     templateName,
//     templateId: data.id || null,
//     approvalStatus: data.status || "PENDING",
//   };
// };

// const normalizeRecipients = (recipients = []) =>
//   recipients.map((recipient) => {
//     console.log("Recipientwwes: ", recipient);
//     const digits = String(recipient.mobileNumber || "").replace(/\D/g, "");
//     const mobileNumber =
//       digits.length >= 10 && digits.length <= 15 ? digits : "";
//     const fullName = String(recipient.fullName || recipient.name || "").trim();
//     const customerId = String(recipient.customerId || "").trim();
//     const email = String(recipient.email || "")
//       .trim()
//       .toLowerCase();
//     return {
//       userId: Number(recipient.userId || recipient.id) || null,
//       mobileNumber,
//       email,
//       values: {
//         ...(recipient.values && typeof recipient.values === "object"
//           ? recipient.values
//           : {}),
//         NAME: fullName || "Customer",
//         CUSTOMER_NAME: fullName || "Customer",
//         USERNAME: fullName || "Customer",
//         FULL_NAME: fullName || "Customer",
//         CUSTOMERID: customerId || mobileNumber,
//         CUSTOMER_ID: customerId || mobileNumber,
//         MOBILE: mobileNumber,
//         PHONE: mobileNumber,
//         MOBILE_NUMBER: mobileNumber,
//         PHONE_NUMBER: mobileNumber,
//         EMAIL: email,
//         EMAIL_ADDRESS: email,
//         1: fullName || "Customer",
//         2: customerId || mobileNumber,
//         3: mobileNumber,
//         4: email || fullName || "Customer",
//       },
//     };
//   });

// const getFeatureAudience = async (feature, setting, featureType = "all") => {
//   const activeCutoff = subtractPeriod(
//     new Date(),
//     setting.periodValue,
//     setting.periodUnit,
//   );
//   const paymentCutoff =
//     setting.nonPaidPeriodValue && setting.nonPaidPeriodUnit
//       ? subtractPeriod(
//         new Date(),
//         setting.nonPaidPeriodValue,
//         setting.nonPaidPeriodUnit,
//       )
//       : new Date();
//   const legacyActiveCutoff = formatLegacyDate(activeCutoff);
//   const legacyPaymentCutoff = formatLegacyDate(paymentCutoff);
//   let audienceRows = [];
//   let activeRows = [];
//   let paidRows = [];
//   let unpaidRows = [];

//   if (feature === "digigold_silver") {
//     const [orders, transactions] = await Promise.all([
//       prisma.digigoldOrder.findMany({
//         where: { orderType: { in: ["save", "sip", "standard"] } },
//         select: {
//           id: true,
//           userId: true,
//           orderType: true,
//           paymentStatus: true,
//           orderStatus: true,
//           orderDate: true,
//           createdAt: true,
//           sipFrequency: true,
//           sipSubscriptionDbId: true,
//         },
//       }),
//       prisma.digiTransaction.findMany({
//         where: { orderType: { in: ["save", "sip", "standard"] } },
//         select: {
//           id: true,
//           orderId: true,
//           userId: true,
//           orderType: true,
//           paymentStatus: true,
//           createdAt: true,
//         },
//         orderBy: [{ createdAt: "desc" }, { id: "desc" }],
//       }),
//     ]);
//     const orderById = new Map(orders.map((order) => [order.id, order]));
//     const transactionByOrderId = new Map();
//     for (const transaction of transactions) {
//       if (!transactionByOrderId.has(transaction.orderId)) {
//         transactionByOrderId.set(transaction.orderId, transaction);
//       }
//     }
//     const orderHistory = orders.map((order) => {
//       const transaction = transactionByOrderId.get(order.id);
//       const orderOutcome = getPaymentOutcome(order);
//       return {
//         ...order,
//         orderType: transaction?.orderType || order.orderType,
//         paymentStatus:
//           orderOutcome === "pending" && transaction
//             ? transaction.paymentStatus
//             : order.paymentStatus,
//         orderDate: order.orderDate || transaction?.createdAt || order.createdAt,
//       };
//     });
//     for (const transaction of transactions) {
//       if (orderById.has(transaction.orderId)) continue;
//       orderHistory.push({
//         ...transaction,
//         orderStatus: "",
//         orderDate: transaction.createdAt,
//         sipFrequency: "",
//         sipSubscriptionDbId: null,
//       });
//     }
//     orderHistory.sort((left, right) => {
//       const leftDate =
//         parseDate(left.orderDate || left.createdAt)?.getTime() || 0;
//       const rightDate =
//         parseDate(right.orderDate || right.createdAt)?.getTime() || 0;
//       return rightDate - leftDate || Number(right.id) - Number(left.id);
//     });

//     const matchingOrders = orderHistory.filter((order) => {
//       const orderType = String(order.orderType || "").toLowerCase();
//       const isQuickSavings = ["save", "standard"].includes(orderType);
//       const isSip = ["sip", "subscription"].includes(orderType);
//       if (featureType === "quick_savings") return isQuickSavings;
//       if (["daily", "weekly", "monthly"].includes(featureType)) {
//         return isSip && normalizeFrequency(order.sipFrequency) === featureType;
//       }
//       return isQuickSavings || isSip;
//     });
//     audienceRows = matchingOrders;
//     activeRows = matchingOrders
//       .filter((order) => {
//         const orderDate = parseDate(order.orderDate || order.createdAt);
//         return (
//           getPaymentOutcome(order) === "paid" &&
//           orderDate &&
//           orderDate >= activeCutoff
//         );
//       })
//       .map((order) => ({ userId: order.userId }));

//     const quickSavingsThreshold = Number(
//       setting.quickSavingsNonPaidPeriodValue,
//     );
//     const sipThresholds = {
//       daily: Number(setting.sipDailyNonPaidPeriodValue),
//       weekly: Number(setting.sipWeeklyNonPaidPeriodValue),
//       monthly: Number(setting.sipMonthlyNonPaidPeriodValue),
//     };
//     const quickSavingsByUser = new Map();
//     const sipBySubscription = new Map();

//     for (const order of matchingOrders) {
//       const orderType = String(order.orderType || "").toLowerCase();
//       if (["save", "standard"].includes(orderType)) {
//         if (!quickSavingsByUser.has(order.userId))
//           quickSavingsByUser.set(order.userId, []);
//         quickSavingsByUser.get(order.userId).push(order);
//         continue;
//       }

//       const frequency = normalizeFrequency(order.sipFrequency) || "monthly";
//       const subscriptionKey = `${order.userId}:${order.sipSubscriptionDbId || "legacy"}:${frequency}`;
//       if (!sipBySubscription.has(subscriptionKey))
//         sipBySubscription.set(subscriptionKey, []);
//       sipBySubscription.get(subscriptionKey).push(order);
//     }

//     for (const [userId, userOrders] of quickSavingsByUser) {
//       if (getPaymentOutcome(userOrders[0]) === "paid")
//         paidRows.push({ userId });
//       if (
//         quickSavingsThreshold > 0 &&
//         getConsecutiveUnpaidCount(userOrders) >= quickSavingsThreshold
//       ) {
//         unpaidRows.push({ userId });
//       }
//     }

//     for (const userOrders of sipBySubscription.values()) {
//       const latestOrder = userOrders[0];
//       const threshold =
//         sipThresholds[
//         normalizeFrequency(latestOrder.sipFrequency) || "monthly"
//         ];
//       if (getPaymentOutcome(latestOrder) === "paid")
//         paidRows.push({ userId: latestOrder.userId });
//       if (threshold > 0 && getConsecutiveUnpaidCount(userOrders) >= threshold) {
//         unpaidRows.push({ userId: latestOrder.userId });
//       }
//     }
//   } else if (feature === "chit") {
//     const customerWhere = { customerId: { not: null } };
//     const payments = await prisma.amigoChitOrdersPayments.findMany({
//       where: customerWhere,
//       select: {
//         customerId: true,
//         orderId: true,
//         paymentStatus: true,
//         created: true,
//       },
//     });
//     const customerIds = [
//       ...new Set(
//         payments
//           .map((row) => Number(row.customerId))
//           .filter((id) => Number.isInteger(id) && id > 0),
//       ),
//     ];

//     const orders = customerIds.length
//       ? await prisma.amigoChitOrder.findMany({
//         where: { userId: { in: customerIds } },
//         select: { id: true, userId: true, schemeId: true, paymentMode: true },
//       })
//       : [];
//     const schemeIds = [...new Set(orders.map((order) => order.schemeId))];
//     const plans = schemeIds.length
//       ? await prisma.amigoChitPlan.findMany({
//         where: { id: { in: schemeIds } },
//         select: { id: true, planFrequency: true },
//       })
//       : [];
//     const planById = new Map(plans.map((plan) => [plan.id, plan]));
//     const orderIds = orders.map((order) => order.id);
//     const dueItems = orderIds.length
//       ? await prisma.amigoChitOrdersDueItems.findMany({
//         where: { orderId: { in: orderIds } },
//         select: {
//           orderId: true,
//           paidDueDate: true,
//           paymentStatus: true,
//           balanceAmount: true,
//         },
//         orderBy: [{ paidDueDate: "desc" }, { id: "desc" }],
//       })
//       : [];
//     const duesByOrder = new Map();
//     for (const item of dueItems) {
//       if (!duesByOrder.has(item.orderId)) duesByOrder.set(item.orderId, []);
//       duesByOrder.get(item.orderId).push(item);
//     }
//     const paymentsByOrder = new Map();
//     for (const payment of payments) {
//       if (!payment.orderId) continue;
//       if (!paymentsByOrder.has(payment.orderId))
//         paymentsByOrder.set(payment.orderId, []);
//       paymentsByOrder.get(payment.orderId).push(payment);
//     }

//     const thresholdByFrequency = {
//       daily: Number(setting.chitDailyNonPaidPeriodValue),
//       weekly: Number(setting.chitWeeklyNonPaidPeriodValue),
//       monthly: Number(setting.chitMonthlyNonPaidPeriodValue),
//       flexible: Number(setting.chitFlexibleNonPaidPeriodValue),
//     };
//     const unitByFrequency = { daily: "day", weekly: "week", monthly: "month" };
//     const now = new Date();
//     const matchingOrderRows = [];
//     const matchingOrderIds = new Set();

//     for (const order of orders) {
//       let paymentMode = order.paymentMode || {};
//       if (typeof paymentMode === "string") {
//         try {
//           paymentMode = JSON.parse(paymentMode);
//         } catch {
//           paymentMode = {};
//         }
//       }
//       const plan = planById.get(order.schemeId);
//       const planFrequencies = Array.isArray(plan?.planFrequency)
//         ? plan.planFrequency
//         : [];
//       const frequency = normalizeFrequency(
//         paymentMode.durationType ||
//         paymentMode.frequency ||
//         paymentMode.planType ||
//         planFrequencies[0],
//       );
//       if (featureType !== "all" && frequency !== featureType) continue;
//       if (!frequency) continue;
//       matchingOrderRows.push({ userId: order.userId });
//       matchingOrderIds.add(order.id);
//       const threshold = thresholdByFrequency[frequency];
//       const orderDues = duesByOrder.get(order.id) || [];
//       const pastDues = orderDues
//         .filter((item) => {
//           const dueDate = parseDate(item.paidDueDate);
//           return dueDate && dueDate <= now;
//         })
//         .sort(
//           (left, right) =>
//             parseDate(right.paidDueDate) - parseDate(left.paidDueDate),
//         );
//       const isUnpaidDue = (item) => {
//         const status = String(item.paymentStatus || "").toLowerCase();
//         return (
//           status !== "paid" &&
//           (status === "pending" ||
//             status === "partial" ||
//             Number(item.balanceAmount) > 0)
//         );
//       };

//       if (frequency === "flexible") {
//         let consecutiveUnpaidDues = 0;
//         for (const item of pastDues) {
//           if (!isUnpaidDue(item)) break;
//           consecutiveUnpaidDues += 1;
//         }
//         if (threshold > 0 && consecutiveUnpaidDues >= threshold) {
//           unpaidRows.push({ userId: order.userId });
//         } else if (pastDues[0] && !isUnpaidDue(pastDues[0])) {
//           paidRows.push({ userId: order.userId });
//         }
//         continue;
//       }

//       const unit = unitByFrequency[frequency];
//       if (!unit || threshold <= 0) continue;
//       const cutoff = subtractPeriod(now, threshold, unit);
//       const hasOverdueDue = orderDues.some((item) => {
//         const dueDate = parseDate(item.paidDueDate);
//         return dueDate && dueDate <= cutoff && isUnpaidDue(item);
//       });
//       const hasRecentPaidDue = orderDues.some((item) => {
//         const dueDate = parseDate(item.paidDueDate);
//         return (
//           dueDate &&
//           dueDate >= cutoff &&
//           dueDate <= now &&
//           String(item.paymentStatus || "").toLowerCase() === "paid"
//         );
//       });
//       const hasRecentPayment = (paymentsByOrder.get(order.id) || []).some(
//         (payment) => {
//           if (Number(payment.paymentStatus) !== 1) return false;
//           const paidAt = parseDate(payment.created);
//           return paidAt && paidAt >= cutoff && paidAt <= now;
//         },
//       );
//       if (hasOverdueDue) unpaidRows.push({ userId: order.userId });
//       if (hasRecentPaidDue || hasRecentPayment)
//         paidRows.push({ userId: order.userId });
//     }
//     audienceRows = matchingOrderRows;
//     activeRows = payments
//       .filter((payment) => {
//         const paidAt = parseDate(payment.created);
//         return (
//           matchingOrderIds.has(payment.orderId) &&
//           Number(payment.paymentStatus) === 1 &&
//           paidAt &&
//           paidAt >= activeCutoff
//         );
//       })
//       .map((payment) => ({ userId: Number(payment.customerId) }));
//   } else if (feature === "ecommerce") {
//     audienceRows = await prisma.amigoWalletTransactions.findMany({
//       where: { userId: { not: null } },
//       select: { userId: true },
//       distinct: ["userId"],
//     });
//     [activeRows, paidRows, unpaidRows] = await Promise.all([
//       prisma.amigoWalletTransactions.findMany({
//         where: { status: 1, created: { gte: legacyActiveCutoff } },
//         select: { userId: true },
//         distinct: ["userId"],
//       }),
//       prisma.amigoWalletTransactions.findMany({
//         where: { status: 1, created: { gte: legacyPaymentCutoff } },
//         select: { userId: true },
//         distinct: ["userId"],
//       }),
//       prisma.amigoWalletTransactions.findMany({
//         where: { status: 0, created: { gte: legacyPaymentCutoff } },
//         select: { userId: true },
//         distinct: ["userId"],
//       }),
//     ]);
//   } else if (feature === "loan") {
//     const loans = await prisma.amigoPawnBrokingLoans.findMany({
//       where: { userId: { not: null } },
//       select: { id: true, userId: true },
//     });
//     const loanUserById = new Map(
//       loans.map((loan) => [loan.id, Number(loan.userId)]),
//     );
//     const loanIds = loans.map((loan) => loan.id);
//     audienceRows = loans.map((loan) => ({ userId: loan.userId }));
//     if (loanIds.length) {
//       const [activePayments, paidPayments, unpaidPayments] = await Promise.all([
//         prisma.amigoPawnBrokingLoansPayments.findMany({
//           where: {
//             loanId: { in: loanIds },
//             paymentStatus: 1,
//             created: { gte: legacyActiveCutoff },
//           },
//           select: { loanId: true },
//           distinct: ["loanId"],
//         }),
//         prisma.amigoPawnBrokingLoansPayments.findMany({
//           where: {
//             loanId: { in: loanIds },
//             paymentStatus: 1,
//             created: { gte: legacyPaymentCutoff },
//           },
//           select: { loanId: true },
//           distinct: ["loanId"],
//         }),
//         prisma.amigoPawnBrokingLoansPayments.findMany({
//           where: {
//             loanId: { in: loanIds },
//             paymentStatus: 0,
//             created: { gte: legacyPaymentCutoff },
//           },
//           select: { loanId: true },
//           distinct: ["loanId"],
//         }),
//       ]);
//       activeRows = activePayments.map((payment) => ({
//         userId: loanUserById.get(payment.loanId),
//       }));
//       paidRows = paidPayments.map((payment) => ({
//         userId: loanUserById.get(payment.loanId),
//       }));
//       unpaidRows = unpaidPayments.map((payment) => ({
//         userId: loanUserById.get(payment.loanId),
//       }));
//     }
//   }

//   return {
//     audience: numericIds(audienceRows, "userId"),
//     active: numericIds(activeRows, "userId"),
//     paid: numericIds(paidRows, "userId"),
//     unpaid: numericIds(unpaidRows, "userId"),
//   };
// };

// const fetchNotificationData = async (url) => {
//   const response = await fetch(url, {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ apiKey: process.env.NOTIFICATION_KEY }),
//   });

//   if (!response.ok) {
//     throw new Error(
//       `Notification configuration request failed (${response.status})`,
//     );
//   }

//   const result = await response.json();
//   if (!result?.success) {
//     throw new Error("Notification configuration is unavailable");
//   }

//   return result.data || {};
// };

// router.post("/notification-bulk/config", requireAdminAuth, async (req, res) => {
//   try {
//     const [channels, templates, statusSettings] = await Promise.all([
//       fetchNotificationData(
//         "https://dhanbill.dhandigigold.com/api/?url=notification/channel-status",
//       ),
//       fetchNotificationData(
//         "https://dhanbill.dhandigigold.com/api/?url=notification/template-status",
//       ),
//       prisma.amigoUserStatusSettings.findMany({
//         where: { status: "1" },
//         select: {
//           sourceType: true,
//           periodValue: true,
//           periodUnit: true,
//           nonPaidPeriodValue: true,
//           nonPaidPeriodUnit: true,
//           quickSavingsNonPaidPeriodValue: true,
//           sipDailyNonPaidPeriodValue: true,
//           sipWeeklyNonPaidPeriodValue: true,
//           sipMonthlyNonPaidPeriodValue: true,
//           chitDailyNonPaidPeriodValue: true,
//           chitWeeklyNonPaidPeriodValue: true,
//           chitMonthlyNonPaidPeriodValue: true,
//           chitFlexibleNonPaidPeriodValue: true,
//         },
//       }),
//     ]);

//     const featureSettings = FEATURE_SETTINGS.map((feature) => ({
//       ...feature,
//       setting:
//         statusSettings.find((item) => item.sourceType === feature.setting) ||
//         null,
//     })).filter((feature) => feature.setting);

//     return res.json({
//       status: true,
//       data: { channels, templates, featureSettings },
//     });
//   } catch (error) {
//     console.error("Bulk notification configuration error:", error.message);
//     return res.status(502).json({
//       status: false,
//       message: "Unable to load notification configuration",
//     });
//   }
// });

// router.post(
//   "/notification-bulk/meta-template-status",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const templateName = String(req.body?.templateName || "").trim();
//       if (!templateName) {
//         return res.status(400).json({
//           status: false,
//           message: "Meta template name is required.",
//         });
//       }

//       const { accessToken, businessAccountId } = await getMetaWhatsAppContext();
//       const params = new URLSearchParams({
//         name: templateName,
//         fields: "name,status,category,language,components",
//       });
//       const response = await fetch(
//         `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
//         { headers: { Authorization: `Bearer ${accessToken}` } },
//       );
//       const data = await response.json();
//       if (!response.ok || data?.error) {
//         throw new Error(
//           data?.error?.message || "Meta template status check failed.",
//         );
//       }

//       const template = (Array.isArray(data?.data) ? data.data : []).find(
//         (item) =>
//           String(item.name).toLowerCase() === templateName.toLowerCase(),
//       );
//       return res.json({
//         status: true,
//         data: {
//           templateName,
//           approvalStatus: template?.status || "NOT_FOUND",
//           category: template?.category || null,
//           language: template?.language || null,
//           hasImageHeader:
//             Array.isArray(template?.components) &&
//             template.components.some(
//               (component) =>
//                 String(component.type).toUpperCase() === "HEADER" &&
//                 String(component.format).toUpperCase() === "IMAGE",
//             ),
//         },
//       });
//     } catch (error) {
//       console.error("Meta template status check failed:", error.message);
//       return res.status(502).json({
//         status: false,
//         message: error.message || "Unable to check template status with Meta.",
//       });
//     }
//   },
// );

// router.post(
//   "/notification-bulk/meta-template-submit",
//   requireAdminAuth,
//   singleImageUpload,
//   async (req, res) => {
//     try {
//       const title = String(req.body?.title || "").trim();
//       const bodyText = String(req.body?.body || "").trim();
//       const category = String(req.body?.category || "UTILITY").toUpperCase();

//       if (!title || title.length > 60 || !bodyText || bodyText.length > 1024) {
//         return res.status(400).json({
//           status: false,
//           message:
//             "Enter a title (up to 60 characters) and message (up to 1024 characters).",
//         });
//       }
//       if (!["UTILITY", "MARKETING"].includes(category)) {
//         return res.status(400).json({
//           status: false,
//           message: "Template category must be Utility or Marketing.",
//         });
//       }

//       console.log("Req body: ", req.body);

//       let rawRecipients = [];
//       try {
//         rawRecipients = JSON.parse(req.body?.recipients || "[]");
//         console.log("Raw Recipients: ", rawRecipients);
//       } catch {
//         return res
//           .status(400)
//           .json({ status: false, message: "Recipients are invalid." });
//       }
//       const recipients = normalizeRecipients(rawRecipients).filter(
//         (recipient) => recipient.mobileNumber,
//       );

//       console.log("Recipients: ", recipients);
//       if (!recipients.length) {
//         return res.status(400).json({
//           status: false,
//           message: "Add at least one recipient with a valid mobile number.",
//         });
//       }
//       if (recipients.length > 500) {
//         return res.status(400).json({
//           status: false,
//           message: "Send at most 500 recipients per request.",
//         });
//       }

//       // 1) Submit to Meta
//       const meta = await submitMetaTemplate({
//         title,
//         bodyText,
//         category,
//         file: req.file || null,
//       });

//       console.log("Meta: ", meta);

//       // 2) Save for the cron
//       const row = await prisma.amigoWhatsappDynamicTemplate.create({
//         data: {
//           templateName: meta.templateName,
//           metaTemplateId: meta.templateId,
//           title,
//           body: bodyText,
//           category,
//           hasImageHeader: Boolean(req.file),
//           imageData: req.file ? req.file.buffer : null,
//           imageMimeType: req.file?.mimetype || null,
//           imageFileName: req.file?.originalname || null,
//           recipients,
//           status: "PENDING",
//           createdBy: req.admin?.id ?? req.user?.id ?? null, // adjust to what requireAdminAuth sets
//         },
//         select: { id: true, templateName: true, status: true },
//       });

//       let scheduledNotification = null;

//       if (req.body?.scheduledAt) {
//         const scheduledAt = toISTDatabaseDate(req.body.scheduledAt);

//         if (!scheduledAt) {
//           return res.status(400).json({
//             status: false,
//             message: "Invalid scheduled time.",
//           });
//         }

//         if (scheduledAt <= getCurrentISTDatabaseDate()) {
//           return res.status(400).json({
//             status: false,
//             message: "Scheduled time must be in the future.",
//           });
//         }

//         scheduledNotification = await prisma.amigoScheduledNotification.create({
//           data: {
//             templateName: meta.templateName,
//             notificationType: "MANUAL_WHATSAPP",
//             channels: ["whatsapp"],
//             recipients,
//             title,
//             message: bodyText,
//             attachmentName: req.file?.originalname || null,
//             attachmentData: req.file ? req.file.buffer : null,
//             attachmentMime: req.file?.mimetype || null,
//             scheduledAt,
//             status: "PENDING",
//             createdBy: req.admin?.id ?? req.user?.id ?? null,
//           },
//         });
//       }

//       return res.status(202).json({
//         status: true,
//         message: req.body?.scheduledAt
//           ? "Template submitted to Meta and notification scheduled successfully."
//           : "Template submitted to Meta. The notification will be sent automatically once Meta approves it.",
//         data: {
//           ...row,
//           approvalStatus: meta.approvalStatus,
//           scheduledNotificationId: scheduledNotification?.id || null,
//         },
//       });
//     } catch (error) {
//       console.error("Meta template submission failed:", error.message);
//       return res.status(502).json({
//         status: false,
//         message: error.message || "Unable to submit the template to Meta.",
//       });
//     }
//   },
// );

// router.post(
//   "/notification-bulk/send",
//   requireAdminAuth,
//   uploadTemplateImage.single("image"),
//   async (req, res) => {
//     try {
//       let payload = req.body?.payload;
//       if (typeof payload === "string") payload = JSON.parse(payload);
//       if (!payload || typeof payload !== "object") {
//         return res.status(400).json({
//           status: false,
//           message: "Notification payload is required.",
//         });
//       }

//       const purpose = String(payload.templateName || "").trim();
//       const channels = Array.isArray(payload.channels)
//         ? [
//           ...new Set(
//             payload.channels.map((channel) => String(channel).trim()),
//           ),
//         ]
//         : [];
//       const recipients = Array.isArray(payload.recipients)
//         ? payload.recipients
//         : [];
//       const manualTemplate = payload.manualTemplate || null;
//       const manualContent = payload.manualContent || null;
//       const isManualNotification =
//         Boolean(manualContent) && typeof manualContent === "object";
//       if (
//         isManualNotification &&
//         (!manualContent.title?.trim() || !manualContent.message?.trim())
//       ) {
//         return res.status(400).json({
//           status: false,
//           message: "Manual notification title and message are required.",
//         });
//       }
//       const supportedChannels = new Set([
//         "whatsapp",
//         "sms",
//         "email",
//         "mobilePush",
//       ]);
//       const unsupportedChannels = channels.filter(
//         (channel) => !supportedChannels.has(channel),
//       );

//       if (
//         (!purpose && !isManualNotification) ||
//         !channels.length ||
//         !recipients.length
//       ) {
//         return res.status(400).json({
//           status: false,
//           message: "Template, channel, and recipient are required.",
//         });
//       }
//       if (recipients.length > 500) {
//         return res.status(400).json({
//           status: false,
//           message: "Send at most 500 recipients per request.",
//         });
//       }
//       if (unsupportedChannels.length) {
//         return res.status(400).json({
//           status: false,
//           message: `Dispatch is not available for: ${unsupportedChannels.join(", ")}.`,
//         });
//       }
//       if (
//         manualTemplate &&
//         channels.some((channel) => channel !== "whatsapp")
//       ) {
//         return res.status(400).json({
//           status: false,
//           message:
//             "Manually submitted Meta templates can currently be sent through WhatsApp only.",
//         });
//       }

//       if (channels.includes("whatsapp")) {
//         const whatsappTemplateName = String(
//           manualTemplate?.whatsappTemplateName ||
//           payload.whatsappTemplateName ||
//           purpose,
//         ).trim();
//         const { accessToken, businessAccountId } =
//           await getMetaWhatsAppContext();
//         const params = new URLSearchParams({
//           name: whatsappTemplateName,
//           fields: "name,status,components",
//         });
//         const response = await fetch(
//           `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
//           { headers: { Authorization: `Bearer ${accessToken}` } },
//         );
//         const metaData = await response.json();
//         if (!response.ok || metaData?.error) {
//           throw new Error(
//             metaData?.error?.message ||
//             "Unable to verify WhatsApp template with Meta.",
//           );
//         }
//         const approvedTemplate = (
//           Array.isArray(metaData?.data) ? metaData.data : []
//         ).find(
//           (template) =>
//             template.name.toLowerCase() === whatsappTemplateName.toLowerCase(),
//         );
//         if (
//           String(approvedTemplate?.status || "").toUpperCase() !== "APPROVED"
//         ) {
//           return res.status(409).json({
//             status: false,
//             message: "Meta has not approved this WhatsApp template yet.",
//             data: { approvalStatus: approvedTemplate?.status || "NOT_FOUND" },
//           });
//         }
//         const hasImageHeader =
//           Array.isArray(approvedTemplate.components) &&
//           approvedTemplate.components.some(
//             (component) =>
//               String(component.type).toUpperCase() === "HEADER" &&
//               String(component.format).toUpperCase() === "IMAGE",
//           );
//         if (hasImageHeader && !req.file) {
//           return res.status(400).json({
//             status: false,
//             message:
//               "This approved template requires a JPG or PNG image for its header.",
//           });
//         }
//       }

//       const sharedValues =
//         payload.values && typeof payload.values === "object" ? payload.values : {};
//       // 
//       const normalizedRecipients = recipients.map((recipient) => {
//         const digits = String(recipient.mobileNumber || "").replace(/\D/g, "");
//         const mobileNumber =
//           digits.length >= 10 && digits.length <= 15 ? digits : "";
//         const fullName = String(
//           recipient.fullName || recipient.name || "",
//         ).trim();
//         const customerId = String(recipient.customerId || "").trim();
//         const email = String(recipient.email || "")
//           .trim()
//           .toLowerCase();
//         return {
//           userId: Number(recipient.userId || recipient.id) || null,
//           mobileNumber,
//           email,
//           values: {
//             ...sharedValues,
//             ...(recipient.values && typeof recipient.values === "object"
//               ? recipient.values
//               : {}),
//             NAME: fullName || "Customer",
//             CUSTOMER_NAME: fullName || "Customer",
//             USERNAME: fullName || "Customer",
//             FULL_NAME: fullName || "Customer",
//             CUSTOMERID: customerId || mobileNumber,
//             CUSTOMER_ID: customerId || mobileNumber,
//             MOBILE: mobileNumber,
//             PHONE: mobileNumber,
//             MOBILE_NUMBER: mobileNumber,
//             PHONE_NUMBER: mobileNumber,
//             EMAIL: email,
//             EMAIL_ADDRESS: email,
//             1: fullName || "Customer",
//             2: customerId || mobileNumber,
//             3: mobileNumber,
//             4: email || fullName || "Customer",
//           },
//         };
//       });

//       const templateOverrides = manualTemplate
//         ? { whatsapp: manualTemplate }
//         : {};
//       if (isManualNotification) {
//         templateOverrides.email = {
//           subject: manualContent.title.trim(),
//           message: manualContent.message.trim(),
//         };

//         templateOverrides.push = {
//           subject: manualContent.title.trim(),
//           message: manualContent.message.trim(),
//         };
//       }

//       if (payload.scheduledAt) {
//         const scheduledAt = toISTDatabaseDate(payload.scheduledAt);

//         if (!scheduledAt) {
//           return res.status(400).json({
//             status: false,
//             message: "Invalid scheduled time.",
//           });
//         }

//         if (scheduledAt <= getCurrentISTDatabaseDate()) {
//           return res.status(400).json({
//             status: false,
//             message: "Scheduled time must be in the future.",
//           });
//         }

//         const scheduledNotification =
//           await prisma.amigoScheduledNotification.create({
//             data: {
//               templateName: purpose || null,
//               notificationType: isManualNotification
//                 ? "MANUAL_NOTIFICATION"
//                 : "TEMPLATE_NOTIFICATION",

//               channels,
//               recipients: normalizedRecipients,

//               title: isManualNotification ? manualContent.title.trim() : null,

//               message: isManualNotification
//                 ? manualContent.message.trim()
//                 : null,

//               attachmentName: req.file?.originalname || null,
//               attachmentData: req.file ? req.file.buffer : null,
//               attachmentMime: req.file?.mimetype || null,

//               scheduledAt,
//               status: "PENDING",

//               createdBy: req.admin?.id ?? req.user?.id ?? null,
//             },
//           });

//         return res.status(202).json({
//           status: true,
//           message: "Notification scheduled successfully.",
//           data: {
//             scheduledNotificationId: scheduledNotification.id,
//             scheduledAt: scheduledAt,
//             status: "PENDING",
//           },
//         });
//       }

//       const result = await sendBulkTemplateNotification({
//         purpose,
//         channels,
//         recipients: normalizedRecipients,
//         templateOverrides,
//         manualTemplate: Boolean(manualTemplate),
//         manualContent: isManualNotification,
//         headerImage: req.file || null,
//         attachments: req.file
//           ? [
//             {
//               filename: req.file.originalname,
//               content: req.file.buffer,
//               contentType: req.file.mimetype,
//             },
//           ]
//           : [],
//       });
//       return res.json({
//         status: result.sent > 0,
//         message: `Sent to ${result.sent} recipient${result.sent === 1 ? "" : "s"}; ${result.failed} failed or had no deliverable selected channel.`,
//         data: result,
//       });
//     } catch (error) {
//       console.error("Bulk notification dispatch failed:", error.message);
//       return res.status(502).json({
//         status: false,
//         message: error.message || "Unable to send bulk notification.",
//       });
//     }
//   },
// );


// router.post(
//   "/notification-bulk/customers/import",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const rows = Array.isArray(req.body?.customers) ? req.body.customers : [];
//       if (!rows.length) {
//         return res.status(400).json({
//           status: false,
//           message: "Upload at least one valid customer row.",
//         });
//       }

//       const skipped = [];
//       const normalizedRows = [];
//       const seenMobiles = new Set();

//       for (const [index, row] of rows.entries()) {
//         const id = String(row?.id ?? index);
//         const name = String(row?.name || "").trim();
//         const phoneCode = String(row?.phoneCode || "")
//           .trim()
//           .replace(/^\+/, "");
//         const mobileNumber = String(row?.mobileNumber || "").trim();
//         const email = String(row?.email || "")
//           .trim()
//           .toLowerCase();
//         if (
//           !name ||
//           !/^\d{10}$/.test(mobileNumber) ||
//           !/^\d{1,4}$/.test(phoneCode)
//         ) {
//           skipped.push({
//             id,
//             mobileNumber,
//             reason: "Invalid customer details.",
//           });
//           continue;
//         }
//         if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
//           skipped.push({ id, mobileNumber, reason: "Invalid email address." });
//           continue;
//         }
//         if (seenMobiles.has(mobileNumber)) {
//           skipped.push({
//             id,
//             mobileNumber,
//             reason: "Duplicate mobile in this file.",
//           });
//           continue;
//         }
//         seenMobiles.add(mobileNumber);
//         normalizedRows.push({ id, name, phoneCode, mobileNumber, email });
//       }

//       const existingUsers = normalizedRows.length
//         ? await prisma.amigoUsers.findMany({
//           where: {
//             phoneNumber: {
//               in: normalizedRows.map((row) => row.mobileNumber),
//             },
//           },
//           select: { phoneNumber: true },
//         })
//         : [];
//       const existingMobiles = new Set(
//         existingUsers.map((user) => user.phoneNumber),
//       );
//       const rowsToCreate = normalizedRows.filter((row) => {
//         if (!existingMobiles.has(row.mobileNumber)) return true;
//         skipped.push({
//           id: row.id,
//           mobileNumber: row.mobileNumber,
//           reason: "A customer with this mobile number already exists.",
//         });
//         return false;
//       });

//       if (!rowsToCreate.length) {
//         return res.json({
//           status: true,
//           message: "No new customers were created.",
//           data: { created: [], skipped },
//         });
//       }

//       const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
//         where: { title: "Customer" },
//       });
//       if (!customerPrefix) {
//         return res.status(400).json({
//           status: false,
//           message: "Customer ID prefix configuration not found.",
//         });
//       }

//       const lastCustomer = await prisma.amigoUsers.findFirst({
//         where: { customerSeries: { not: null } },
//         orderBy: { customerSeries: "desc" },
//         select: { customerSeries: true },
//       });
//       const startingNumber = Number(customerPrefix.startingNumber || 1);
//       let nextNumber =
//         lastCustomer?.customerSeries != null
//           ? Math.max(Number(lastCustomer.customerSeries) + 1, startingNumber)
//           : startingNumber;
//       const created = [];
//       const importTime = new Date();
//       const prefixLabel = String(customerPrefix.prefix || "customer").slice(
//         0,
//         10,
//       );

//       await prisma.$transaction(async (tx) => {
//         for (const [index, row] of rowsToCreate.entries()) {
//           const customerId = buildCustomerId(
//             customerPrefix,
//             nextNumber,
//             importTime,
//           );
//           const referralKey = `${prefixLabel}-${importTime.getTime().toString(36)}-${index}-${Math.random().toString(36).slice(2, 8)}`;
//           const user = await tx.amigoUsers.create({
//             data: {
//               customerId,
//               customerSeries: nextNumber,
//               fullName: row.name,
//               lastName: "",
//               userName: row.mobileNumber,
//               phoneCode: row.phoneCode,
//               phoneNumber: row.mobileNumber,
//               email: row.email || null,
//               password: "",
//               status: "1",
//               isVerified: "1",
//               verifyCode: "",
//               phoneVerificationCode: 0,
//               group: "customer",
//               aboutUs: "",
//               referralKey,
//               language: "en",
//               profilePicture: "",
//               source: "OFFLINE",
//               created: importTime,
//               modified: importTime,
//             },
//             select: {
//               id: true,
//               customerId: true,
//               fullName: true,
//               phoneNumber: true,
//             },
//           });
//           created.push({ id: row.id, user });
//           nextNumber += 1;
//         }
//       });

//       return res.json({
//         status: true,
//         message: `Created ${created.length} customer${created.length === 1 ? "" : "s"}.`,
//         data: { created, skipped },
//       });
//     } catch (error) {
//       console.error("Bulk notification customer import error:", error.message);
//       return res.status(500).json({
//         status: false,
//         message: "Unable to save uploaded customers.",
//       });
//     }
//   },
// );

// router.post(
//   "/notification-bulk/customers",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const {
//         search = "",
//         accountStatuses = [],
//         paymentStatuses = [],
//         selectedFeatures = [],
//         featureTypeFilters = {},
//         featureActivityStatuses = [],
//         limit = 25,
//       } = req.body || {};

//       const accountValues = Array.isArray(accountStatuses)
//         ? accountStatuses.map(String)
//         : [];
//       const paymentValues = Array.isArray(paymentStatuses)
//         ? paymentStatuses.map(String)
//         : [];
//       const featureValues = Array.isArray(selectedFeatures)
//         ? selectedFeatures
//           .map(String)
//           .filter((feature) =>
//             FEATURE_SETTINGS.some((item) => item.key === feature),
//           )
//         : [];
//       const activityValues = Array.isArray(featureActivityStatuses)
//         ? featureActivityStatuses.map(String)
//         : [];
//       const where = { status: { not: "2" } };

//       if (accountValues.length && accountValues.length < 2) {
//         where.status = accountValues[0] === "active" ? "1" : "0";
//       }

//       if (featureValues.length) {
//         const settings = await prisma.amigoUserStatusSettings.findMany({
//           where: {
//             sourceType: {
//               in: featureValues.map(
//                 (feature) =>
//                   FEATURE_SETTINGS.find((item) => item.key === feature).setting,
//               ),
//             },
//             status: "1",
//           },
//         });
//         const matches = new Set();
//         for (const feature of featureValues) {
//           const featureInfo = FEATURE_SETTINGS.find(
//             (item) => item.key === feature,
//           );
//           const setting = settings.find(
//             (item) => item.sourceType === featureInfo.setting,
//           );
//           if (!setting) continue;

//           const requestedType = String(featureTypeFilters?.[feature] || "all")
//             .trim()
//             .toLowerCase();
//           const featureType = FEATURE_AUDIENCE_TYPES[feature]?.has(
//             requestedType,
//           )
//             ? requestedType
//             : "all";
//           const ids = await getFeatureAudience(feature, setting, featureType);
//           console.log("Customer ids: ", ids);
//           const activityFilter =
//             activityValues.length === 1 ? activityValues[0] : "all";
//           const paymentFilter =
//             paymentValues.length === 1 ? paymentValues[0] : "all";
//           const featureMatches = [...ids.audience].filter((id) => {
//             if (activityFilter === "active" && !ids.active.has(id))
//               return false;
//             if (activityFilter === "inactive" && ids.active.has(id))
//               return false;
//             if (paymentFilter === "paid" && !ids.paid.has(id)) return false;
//             if (paymentFilter === "unpaid" && !ids.unpaid.has(id)) return false;
//             return true;
//           });
//           featureMatches.forEach((id) => matches.add(id));
//         }
//         where.id = { in: [...matches] };
//       }

//       const searchText = String(search).trim();
//       if (searchText) {
//         where.OR = [
//           { customerId: { contains: searchText, mode: "insensitive" } },
//           { fullName: { contains: searchText, mode: "insensitive" } },
//           { lastName: { contains: searchText, mode: "insensitive" } },
//           { phoneNumber: { contains: searchText, mode: "insensitive" } },
//         ];
//       }

//       const customers = await prisma.amigoUsers.findMany({
//         where,
//         select: {
//           id: true,
//           customerId: true,
//           fullName: true,
//           lastName: true,
//           phoneCode: true,
//           phoneNumber: true,
//           email: true,
//           status: true,
//         },
//         orderBy: { fullName: "asc" },
//         take: Math.min(Math.max(Number(limit) || 25, 1), 50),
//       });

//       return res.json({ status: true, data: { customers } });
//     } catch (error) {
//       console.error("Bulk notification customer search error:", error.message);
//       return res.status(500).json({
//         status: false,
//         message: "Unable to search customers",
//       });
//     }
//   },
// );

// // ---------------------------------------------------------------------------
// // Cron: send manual WhatsApp campaigns once Meta approves the template
// // ---------------------------------------------------------------------------

// const APPROVAL_TIMEOUT_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
// const SENDING_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
// let dynamicTemplateCronRunning = false;

// const cleanupStaleDynamicTemplates = async () => {
//   const now = Date.now();
//   await prisma.amigoWhatsappDynamicTemplate.updateMany({
//     where: {
//       status: "PENDING",
//       createdAt: { lt: new Date(now - APPROVAL_TIMEOUT_MS) },
//     },
//     data: { status: "FAILED", rejectionReason: "Approval timed out" },
//   });
//   // Marked FAILED (not retried) so no customer is messaged twice
//   await prisma.amigoWhatsappDynamicTemplate.updateMany({
//     where: {
//       status: "SENDING",
//       approvedAt: { lt: new Date(now - SENDING_TIMEOUT_MS) },
//     },
//     data: { status: "FAILED", rejectionReason: "Sending was interrupted" },
//   });
// };

// const processDynamicTemplate = async (row, meta) => {
//   const template = await fetchMetaTemplate({
//     accessToken: meta.accessToken,
//     businessAccountId: meta.businessAccountId,
//     templateName: row.templateName,
//   });
//   const metaStatus = String(template?.status || "NOT_FOUND").toUpperCase();

//   await prisma.amigoWhatsappDynamicTemplate.update({
//     where: { id: row.id },
//     data: { lastCheckedAt: new Date() },
//   });

//   if (["REJECTED", "DISABLED", "PAUSED"].includes(metaStatus)) {
//     await prisma.amigoWhatsappDynamicTemplate.update({
//       where: { id: row.id },
//       data: {
//         status: "REJECTED",
//         rejectionReason:
//           template.rejected_reason || `Meta status: ${metaStatus}`,
//       },
//     });
//     return;
//   }
//   if (metaStatus !== "APPROVED") return; // still waiting, check again next minute

//   // Only one run can move PENDING -> SENDING
//   const claimed = await prisma.amigoWhatsappDynamicTemplate.updateMany({
//     where: { id: row.id, status: "PENDING" },
//     data: { status: "SENDING", approvedAt: new Date() },
//   });
//   if (claimed.count === 0) return;

//   try {
//     const whatsappTemplate = {
//       subject: row.title,
//       message: row.body,
//       whatsappTemplateName: row.templateName,
//       variables: [
//         ...new Set([...row.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])),
//       ],
//     };
//     const headerImage = row.imageData
//       ? {
//         buffer: toStoredBuffer(row.imageData),
//         mimetype: row.imageMimeType,
//         originalname: row.imageFileName,
//       }
//       : null;

//     const result = await sendBulkTemplateNotification({
//       purpose: row.templateName,
//       channels: ["whatsapp"],
//       recipients: row.recipients,
//       templateOverrides: { whatsapp: whatsappTemplate },
//       manualTemplate: true,
//       headerImage,
//     });

//     const firstDeliveryError = result.results
//       .flatMap((recipient) => recipient.deliveryErrors)
//       .find((deliveryError) => deliveryError?.error);
//     const allFailed = result.sent === 0;
//     const rejectionReason = allFailed
//       ? String(
//           firstDeliveryError?.error ||
//             "WhatsApp delivery failed for all recipients.",
//         ).slice(0, 250)
//       : null;

//     if (allFailed) {
//       console.error(
//         `Dynamic template ${row.id} was approved but failed to deliver:`,
//         rejectionReason,
//       );
//     }

//     await prisma.amigoWhatsappDynamicTemplate.update({
//       where: { id: row.id },
//       data: {
//         status: allFailed ? "FAILED" : "COMPLETED",
//         rejectionReason,
//         sentCount: result.sent,
//         failedCount: result.failed,
//         results: result.results,
//         completedAt: new Date(),
//         ...(allFailed ? {} : { imageData: null }),
//       },
//     });
//   } catch (error) {
//     console.error(`Dynamic template ${row.id} send failed:`, error.message);
//     await prisma.amigoWhatsappDynamicTemplate.update({
//       where: { id: row.id },
//       data: { status: "FAILED", rejectionReason: error.message.slice(0, 250) },
//     });
//   }
// };

// const processPendingDynamicTemplates = async () => {
//   if (dynamicTemplateCronRunning) return;
//   dynamicTemplateCronRunning = true;
//   try {
//     await cleanupStaleDynamicTemplates();

//     const pending = await prisma.amigoWhatsappDynamicTemplate.findMany({
//       where: { status: "PENDING" },
//       orderBy: { createdAt: "asc" },
//       take: 20,
//     });
//     if (!pending.length) return;

//     const meta = await getMetaWhatsAppContext();
//     for (const row of pending) {
//       try {
//         await processDynamicTemplate(row, meta);
//       } catch (error) {
//         console.error(
//           `Dynamic template ${row.id} check failed:`,
//           error.message,
//         );
//       }
//     }
//   } catch (error) {
//     console.error("Dynamic template cron failed:", error.message);
//   } finally {
//     dynamicTemplateCronRunning = false;
//   }
// };

// // ---------------------------------------------------------------------------
// // Cron: process scheduled notifications
// // ---------------------------------------------------------------------------

// let scheduledNotificationCronRunning = false;

// const processScheduledNotifications = async () => {
//   if (scheduledNotificationCronRunning) return;

//   scheduledNotificationCronRunning = true;

//   try {
//     const currentISTTime = getCurrentISTDatabaseDate();

//     const pendingNotifications =
//       await prisma.amigoScheduledNotification.findMany({
//         where: {
//           status: "PENDING",
//           scheduledAt: {
//             lte: currentISTTime,
//           },
//         },
//         orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
//         take: 20,
//       });

//     for (const notification of pendingNotifications) {
//       try {
//         const claimed = await prisma.amigoScheduledNotification.updateMany({
//           where: {
//             id: notification.id,
//             status: "PENDING",
//           },
//           data: {
//             status: "SENDING",
//             errorMessage: null,
//           },
//         });

//         if (claimed.count === 0) {
//           continue;
//         }

//         let recipients = Array.isArray(notification.recipients)
//           ? notification.recipients
//           : [];

//         let channels = Array.isArray(notification.channels)
//           ? notification.channels
//           : [];

//         const headerImage = notification.attachmentData
//           ? {
//             buffer: toStoredBuffer(notification.attachmentData),
//             mimetype: notification.attachmentMime,
//             originalname: notification.attachmentName,
//           }
//           : null;

//         const templateOverrides = {};

//         if (notification.notificationType === "MANUAL_NOTIFICATION") {
//           templateOverrides.email = {
//             subject: notification.title || "",
//             message: notification.message || "",
//           };

//           templateOverrides.push = {
//             subject: notification.title || "",
//             message: notification.message || "",
//           };
//         }

//         if (notification.notificationType === "MANUAL_WHATSAPP") {
//           templateOverrides.whatsapp = {
//             subject: notification.title || "",
//             message: notification.message || "",
//             whatsappTemplateName: notification.templateName || "",
//             variables: [
//               ...new Set(
//                 [
//                   ...(notification.message || "").matchAll(/\{\{(\d+)\}\}/g),
//                 ].map((match) => match[1]),
//               ),
//             ],
//           };
//         }

//         const result = await sendBulkTemplateNotification({
//           purpose: notification.templateName || "",
//           channels,
//           recipients,
//           templateOverrides,
//           manualTemplate: notification.notificationType === "MANUAL_WHATSAPP",
//           manualContent:
//             notification.notificationType === "MANUAL_NOTIFICATION",
//           headerImage,
//           attachments: notification.attachmentData
//             ? [
//               {
//                 filename: notification.attachmentName,
//                 content: toStoredBuffer(notification.attachmentData),
//                 contentType: notification.attachmentMime,
//               },
//             ]
//             : [],
//         });

//         await prisma.amigoScheduledNotification.update({
//           where: { id: notification.id },
//           data: {
//             status:
//               result.failed > 0 && result.sent === 0 ? "FAILED" : "COMPLETED",
//             errorMessage:
//               result.failed > 0
//                 ? `${result.failed} recipient(s) failed.`
//                 : null,
//             attachmentData: null,
//           },
//         });
//       } catch (error) {
//         console.error(
//           `Scheduled notification ${notification.id} failed:`,
//           error.message,
//         );

//         await prisma.amigoScheduledNotification.update({
//           where: { id: notification.id },
//           data: {
//             status: "FAILED",
//             errorMessage: String(error.message || "Notification failed").slice(
//               0,
//               500,
//             ),
//             attachmentData: null,
//           },
//         });
//       }
//     }
//   } catch (error) {
//     console.error("Scheduled notification cron failed:", error.message);
//   } finally {
//     scheduledNotificationCronRunning = false;
//   }
// };

// if (process.env.RUN_CRON !== "false") {
//   cron.schedule("* * * * *", processPendingDynamicTemplates);
//   cron.schedule("* * * * *", processScheduledNotifications);

//   console.log("Dynamic template cron started");
//   console.log("Scheduled notification cron started");
// }

// router.post(
//   "/notification-bulk/dynamic-templates",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const {
//         page = 1,
//         limit = 10,
//         search = "",
//         sortField = "",
//         sortOrder = "",
//         fromDate = null,
//         toDate = null,
//         all = false,
//       } = req.body || {};

//       // ------------------------------------------------------------
//       // Pagination
//       // ------------------------------------------------------------

//       const parsedPage = Math.max(Number(page) || 1, 1);
//       const parsedLimit = Math.max(Number(limit) || 10, 1);

//       // ------------------------------------------------------------
//       // WHERE
//       // ------------------------------------------------------------

//       const where = {};

//       // ------------------------------------------------------------
//       // Search
//       // ------------------------------------------------------------

//       const searchValue = String(search || "").trim();

//       if (searchValue) {
//         where.OR = [
//           {
//             templateName: {
//               contains: searchValue,
//               mode: "insensitive",
//             },
//           },
//           {
//             title: {
//               contains: searchValue,
//               mode: "insensitive",
//             },
//           },
//           {
//             category: {
//               contains: searchValue,
//               mode: "insensitive",
//             },
//           },
//           {
//             status: {
//               contains: searchValue,
//               mode: "insensitive",
//             },
//           },
//         ];
//       }

//       // ------------------------------------------------------------
//       // Date Filter
//       // ------------------------------------------------------------
//       // Date range is based on createdAt.
//       //
//       // Example:
//       // fromDate = "2026-10-01"
//       // toDate   = "2026-10-07"
//       //
//       // Includes the complete toDate until 11:59:59 PM.
//       // ------------------------------------------------------------

//       if (fromDate || toDate) {
//         where.createdAt = {};

//         if (fromDate) {
//           const startDate = new Date(`${fromDate}T00:00:00.000+05:30`);

//           if (!Number.isNaN(startDate.getTime())) {
//             where.createdAt.gte = startDate;
//           }
//         }

//         if (toDate) {
//           const endDate = new Date(`${toDate}T23:59:59.999+05:30`);

//           if (!Number.isNaN(endDate.getTime())) {
//             where.createdAt.lte = endDate;
//           }
//         }

//         // If invalid date values were supplied, don't leave
//         // an empty createdAt filter.
//         if (Object.keys(where.createdAt).length === 0) {
//           delete where.createdAt;
//         }
//       }

//       // ------------------------------------------------------------
//       // Sorting
//       // ------------------------------------------------------------

//       const allowedSortFields = {
//         templateName: "templateName",
//         title: "title",
//         category: "category",
//         recipients: "createdAt",
//         sent: "sentCount",
//         failed: "failedCount",
//         status: "status",
//         createdAt: "createdAt",
//         header: "createdAt",
//       };

//       const orderByField = allowedSortFields[sortField] || "createdAt";

//       const orderByDirection =
//         String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";

//       // ------------------------------------------------------------
//       // Select
//       // ------------------------------------------------------------

//       const select = {
//         id: true,
//         templateName: true,
//         metaTemplateId: true,
//         title: true,
//         body: true,
//         category: true,
//         hasImageHeader: true,

//         // Don't return imageData in table listing.
//         // It can be very large.
//         imageMimeType: true,
//         imageFileName: true,

//         recipients: true,

//         status: true,
//         rejectionReason: true,

//         sentCount: true,
//         failedCount: true,

//         lastCheckedAt: true,
//         approvedAt: true,
//         completedAt: true,

//         createdBy: true,
//         createdAt: true,
//         updatedAt: true,
//       };

//       // ------------------------------------------------------------
//       // Fetch
//       // ------------------------------------------------------------

//       let templates;
//       let totalCount;

//       if (all === true || all === "true") {
//         // Used by Excel / PDF / Print export.
//         // No pagination.

//         [templates, totalCount] = await Promise.all([
//           prisma.amigoWhatsappDynamicTemplate.findMany({
//             where,
//             select,
//             orderBy: {
//               [orderByField]: orderByDirection,
//             },
//           }),

//           prisma.amigoWhatsappDynamicTemplate.count({
//             where,
//           }),
//         ]);
//       } else {
//         const skip = (parsedPage - 1) * parsedLimit;

//         [templates, totalCount] = await Promise.all([
//           prisma.amigoWhatsappDynamicTemplate.findMany({
//             where,
//             select,
//             skip,
//             take: parsedLimit,
//             orderBy: {
//               [orderByField]: orderByDirection,
//             },
//           }),

//           prisma.amigoWhatsappDynamicTemplate.count({
//             where,
//           }),
//         ]);
//       }

//       // ------------------------------------------------------------
//       // Add recipient count
//       // ------------------------------------------------------------

//       const formattedTemplates = templates.map((template) => {
//         let recipientCount = 0;

//         if (Array.isArray(template.recipients)) {
//           recipientCount = template.recipients.length;
//         }

//         return {
//           ...template,
//           recipientCount,
//         };
//       });

//       // ------------------------------------------------------------
//       // Pagination
//       // ------------------------------------------------------------

//       const totalPages =
//         all === true || all === "true"
//           ? 1
//           : Math.max(Math.ceil(totalCount / parsedLimit), 1);

//       // ------------------------------------------------------------
//       // Response
//       // ------------------------------------------------------------

//       return res.status(200).json({
//         status: true,
//         message: "WhatsApp dynamic templates fetched successfully.",
//         data: {
//           templates: formattedTemplates,

//           pagination: {
//             page: parsedPage,
//             limit: parsedLimit,
//             totalPages,
//             totalCount,
//           },
//         },
//       });
//     } catch (error) {
//       console.error("WhatsApp dynamic template list error:", error);

//       return res.status(500).json({
//         status: false,
//         message:
//           error?.message || "Unable to fetch WhatsApp dynamic templates.",
//       });
//     }
//   },
// );

// router.post("/notification-bulk/scheduled/list", async (req, res) => {
//   try {
//     const {
//       search = "",
//       status = "",
//       channel = "",
//       page = 1,
//       limit = 10,
//     } = req.body || {};

//     const pageNumber = Math.max(Number(page) || 1, 1);
//     const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);
//     const skip = (pageNumber - 1) * limitNumber;

//     const normalizedSearch = String(search || "")
//       .trim()
//       .toLowerCase();

//     const where = {};

//     if (status) {
//       where.status = String(status).toUpperCase();
//     }

//     if (normalizedSearch) {
//       where.OR = [
//         {
//           templateName: {
//             contains: normalizedSearch,
//             mode: "insensitive",
//           },
//         },
//         {
//           notificationType: {
//             contains: normalizedSearch,
//             mode: "insensitive",
//           },
//         },
//       ];
//     }

//     const [rows, total] = await Promise.all([
//       prisma.amigoScheduledNotification.findMany({
//         where,
//         orderBy: [{ scheduledAt: "desc" }, { id: "desc" }],
//         skip,
//         take: limitNumber,
//       }),

//       prisma.amigoScheduledNotification.count({
//         where,
//       }),
//     ]);

//     const filteredRows = channel
//       ? rows.filter((row) => {
//         const channels = Array.isArray(row.channels) ? row.channels : [];

//         return channels.some(
//           (item) =>
//             String(item).toLowerCase() === String(channel).toLowerCase(),
//         );
//       })
//       : rows;

//     return res.json({
//       status: true,
//       data: {
//         scheduledNotifications: filteredRows,
//         pagination: {
//           page: pageNumber,
//           limit: limitNumber,
//           total,
//           totalPages: Math.ceil(total / limitNumber),
//         },
//       },
//     });
//   } catch (error) {
//     console.error("Scheduled notification list failed:", error);

//     return res.status(500).json({
//       status: false,
//       message: error.message || "Unable to load scheduled notifications.",
//     });
//   }
// });

// router.post(
//   "/notification-bulk/contacted-customers",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const search = String(req.body?.search || "").trim();

//       const where = search
//         ? {
//           OR: [
//             { fullname: { contains: search } },
//             { email: { contains: search } },
//             { phone: { contains: search } },
//           ],
//         }
//         : {};

//       const contacts = await prisma.amigoContactUs.findMany({
//         where,
//         orderBy: { id: "desc" },
//       });

//       const customers = contacts.map((contact) => ({
//         id: contact.id,
//         userId: contact.userId ?? null,
//         fullName: contact.fullname || "",
//         lastName: "",
//         customerId: `CONTACT-${contact.id}`,
//         phoneCode: contact.countryCode || "",
//         phoneNumber: contact.phone || "",
//         email: contact.email || "",
//       }));

//       return res.status(200).json({
//         status: true,
//         data: { customers },
//       });
//     } catch (error) {
//       console.error("Contacted customers error:", error);

//       return res.status(500).json({
//         status: false,
//         message: "Unable to fetch contacted customers",
//       });
//     }
//   },
// );

// router.post(
//   "/notification-bulk/subscribed-customers",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const search = String(req.body?.search || "").trim();

//       const subscribers = await prisma.amigoSubscribersList.findMany({
//         where: search
//           ? {
//             subscripMail: { contains: search },
//           }
//           : {},
//         orderBy: { id: "desc" },
//       });

//       const customers = subscribers.map((subscriber) => ({
//         id: subscriber.id,
//         userId: null,
//         fullName: subscriber.subscripMail,
//         lastName: "",
//         customerId: `SUB-${subscriber.id}`,
//         phoneCode: "",
//         phoneNumber: "",
//         email: subscriber.subscripMail,
//       }));

//       return res.status(200).json({
//         status: true,
//         data: { customers },
//       });
//     } catch (error) {
//       console.error("Subscribed customers error:", error);

//       return res.status(500).json({
//         status: false,
//         message: "Unable to fetch subscribers",
//       });
//     }
//   },
// );

// module.exports = router;


const express = require("express");
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const { sendBulkTemplateNotification } = require("../utils/otpService2");
const cron = require("node-cron");


const router = express.Router();
const STATE_LANGUAGE_CODES = {
  "andhra pradesh": "te",
  "arunachal pradesh": "en",
  assam: "as",
  bihar: "hi",
  chhattisgarh: "hi",
  goa: "kok",
  gujarat: "gu",
  haryana: "hi",
  "himachal pradesh": "hi",
  jharkhand: "hi",
  karnataka: "kn",
  kerala: "ml",
  "madhya pradesh": "hi",
  maharashtra: "mr",
  manipur: "mni",
  meghalaya: "en",
  mizoram: "lus",
  nagaland: "en",
  odisha: "or",
  punjab: "pa",
  rajasthan: "hi",
  sikkim: "ne",
  "tamil nadu": "ta",
  telangana: "te",
  tripura: "bn",
  "uttar pradesh": "hi",
  uttarakhand: "hi",
  "west bengal": "bn",
  andaman: "hi",
  "andaman and nicobar islands": "hi",
  chandigarh: "pa",
  "dadra and nagar haveli and daman and diu": "gu",
  delhi: "hi",
  "jammu and kashmir": "ur",
  ladakh: "en",
  lakshadweep: "ml",
  puducherry: "ta",
};
const parseCreatedBy = (id) => {
  if (!id) return null;
  if (String(id).startsWith('billing:')) return null;
  const num = Number(id);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const normalizeLanguageCode = (value) => {
  const code = String(value || "").trim().toLowerCase().split(/[-_]/)[0];
  return ({ ka: "kn", ma: "ml" })[code] || code;
};

const normalizeStateName = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.&]/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

let pincodeStateMapPromise;
const getPincodeStateMap = async () => {
  if (!pincodeStateMapPromise) {
    pincodeStateMapPromise = fs.promises
      .readFile(
        path.join(__dirname, "../node_modules/pincode/pinCode.csv"),
        "utf8",
      )
      .then((csv) => {
        const map = new Map();
        for (const line of csv.split(/\r?\n/).slice(1)) {
          const columns = line.split(",");
          const pincode = String(columns[1] || "").trim();
          const state = String(columns[9] || "").trim();
          if (pincode && state && !map.has(pincode)) {
            map.set(pincode, state);
          }
        }
        return map;
      })
      .catch((error) => {
        pincodeStateMapPromise = null;
        throw error;
      });
  }
  return pincodeStateMapPromise;
};

const resolveLocalizedRecipients = async (recipients, variants) => {
  const variantsByCode = new Map(
    variants.map((variant) => [
      normalizeLanguageCode(variant.languageCode),
      variant,
    ]),
  );
  const defaultVariant = variantsByCode.get("en");
  if (!defaultVariant) {
    throw new Error("An English manual notification is required as fallback.");
  }

  const userIds = [
    ...new Set(
      recipients.map((recipient) => Number(recipient.userId)).filter(Boolean),
    ),
  ];
  const users = userIds.length
    ? await prisma.amigoUsers.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          address: { select: { state: true, postalCode: true } },
        },
      })
    : [];
  const addressesByUserId = new Map(
    users.map((user) => [user.id, user.address]),
  );
  const usersNeedingPincodeLookup = users.filter(
    (user) =>
      !STATE_LANGUAGE_CODES[normalizeStateName(user.address?.state)] &&
      /^\d{6}$/.test(String(user.address?.postalCode || "").trim()),
  );
  const pincodeStates = usersNeedingPincodeLookup.length
    ? await getPincodeStateMap()
    : new Map();

  return recipients.map((recipient) => {
    const address = addressesByUserId.get(recipient.userId);
    const stateLanguage =
      STATE_LANGUAGE_CODES[normalizeStateName(address?.state)] ||
      STATE_LANGUAGE_CODES[
        normalizeStateName(
          pincodeStates.get(String(address?.postalCode || "").trim()),
        )
      ] ||
      "en";
    const variant = variantsByCode.get(stateLanguage) || defaultVariant;
    const localizedContent = {
      title: String(variant.title || "").trim(),
      message: String(variant.message || "").trim(),
    };

    return {
      ...recipient,
      languageCode: normalizeLanguageCode(variant.languageCode),
      localizedContent,
      templateOverrides: {
        email: {
          subject: localizedContent.title,
          message: localizedContent.message,
        },
        push: {
          subject: localizedContent.title,
          message: localizedContent.message,
        },
        sms: { message: localizedContent.message },
      },
    };
  });
};

const uploadTemplateImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 20, fieldNameSize: 100 },
  fileFilter: (req, file, callback) => {
    if (["image/jpeg", "image/png"].includes(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error("Template image must be a JPG or PNG file."));
  },
});
const multipleImageUpload = (req, res, next) =>
  uploadTemplateImage.any()(req, res, (error) => {
    if (error) {
      return res.status(400).json({ status: false, message: error.message });
    }
    const files = req.files || [];
    const allowedFields = new Set();
    for (const file of files) {
      const fieldname = file.fieldname.toLowerCase();
      if (
        fieldname !== "image" &&
        fieldname !== "popupimage" &&
        !/^image_[a-z0-9]{2,8}$/.test(fieldname)
      ) {
        return res.status(400).json({
          status: false,
          message: "Image upload field is not supported.",
        });
      }
      if (allowedFields.has(fieldname)) {
        return res.status(400).json({
          status: false,
          message: "Only one image may be uploaded for each language.",
        });
      }
      allowedFields.add(fieldname);
    }
    next();
  });
const getUploadedImage = (req, languageCode) => {
  const files = req.files || [];
  const languageImage = languageCode
    ? files.find(
        (file) =>
          file.fieldname.toLowerCase() ===
          `image_${normalizeLanguageCode(languageCode)}`,
      )
    : null;
  return (
    languageImage ||
    files.find((file) => file.fieldname.toLowerCase() === "image") ||
    null
  );
};
const getUploadedPopupImage = (req) =>
  (req.files || []).find(
    (file) => file.fieldname.toLowerCase() === "popupimage",
  ) || null;
const normalizeMobilePopupContent = (content) => ({
  title: String(content?.title || "").trim(),
  description: String(content?.description || "").trim(),
  buttonValue: String(content?.buttonValue || "").trim(),
});
const mobilePopupContentError = (channels, content) => {
  if (!channels.includes("mobilePopup")) return null;
  if (!content.title || !content.description) {
    return "A title and description are required for the mobile popup.";
  }
  if (
    content.title.length > 60 ||
    content.description.length > 1024 ||
    content.buttonValue.length > 100
  ) {
    return "Mobile popup title, description, or button value is too long.";
  }
  return null;
};
const withMobilePopupData = (recipients, content) =>
  recipients.map((recipient) => ({
    ...recipient,
    data: {
      ...(recipient.data && typeof recipient.data === "object"
        ? recipient.data
        : {}),
      type: "mobile_popup",
      popup_type: "mobile_popup",
      title: content.title,
      description: content.description,
      popup_title: content.title,
      popup_description: content.description,
      button_value: content.buttonValue,
    },
  }));
const sendBulkMobilePopup = ({ recipients, content, imageFile, shouldStop }) =>
  sendBulkTemplateNotification({
    purpose: "mobile_popup",
    channels: ["mobilePush"],
    recipients: withMobilePopupData(recipients, content),
    templateOverrides: {
      push: { subject: content.title, message: content.description },
    },
    manualContent: true,
    headerImage: imageFile,
    dataOnly: true,
    shouldStop,
  });
const summarizeBulkDelivery = (runs) => {
  const outcomes = new Map();
  for (const [runIndex, run] of runs.entries()) {
    for (const item of run.result.results || []) {
      const recipient = run.recipients[item.recipientIndex];
      const userId = Number(recipient?.userId);
      const email = String(recipient?.email || "").trim().toLowerCase();
      const mobileNumber = String(recipient?.mobileNumber || "").replace(
        /\D/g,
        "",
      );
      const key = userId
        ? `user:${userId}`
        : email
          ? `email:${email}`
          : mobileNumber
            ? `mobile:${mobileNumber}`
            : `run:${runIndex}:recipient:${item.recipientIndex}`;
      outcomes.set(key, Boolean(outcomes.get(key) || item.success));
    }
  }
  const sent = [...outcomes.values()].filter(Boolean).length;
  return { sent, failed: outcomes.size - sent };
};

const META_GRAPH_VERSION = "v20.0";
const MANUAL_WHATSAPP_BUTTON_URL_BASE =
  process.env.WHATSAPP_BUTTON_URL_BASE || "https://dhandigigold.com/";

const buildDeepLink = (slug) => {
  const clean = String(slug || "")
    .trim()
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/^\/+/, "");
  if (!clean) return null;

  const base = process.env.APP_DEEP_LINK_BASE || "https://dhandigigold.com";
  return `${base.replace(/\/+$/, "")}/${clean}`;
};

const withPushLink = (recipients, navigation, label) =>
  recipients.map((recipient) => ({
    ...recipient,
    data: {
      ...(recipient.data || {}),
      navigation_key: navigation,
      deep_link: buildDeepLink(navigation),
      ...(label && { action_1: label, action_2: "dismiss" }),
    },
  }));
const toStoredBuffer = (value, depth = 0) => {
  if (Buffer.isBuffer(value)) return value;
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (Array.isArray(value)) return Buffer.from(value);
  if (value && typeof value === "object" && depth < 2) {
    if (value.type === "Buffer" && value.data !== undefined) {
      return toStoredBuffer(value.data, depth + 1);
    }
    if (value.data !== undefined) {
      return toStoredBuffer(value.data, depth + 1);
    }

    const keys = Object.keys(value);
    if (
      keys.length > 0 &&
      keys.every((key) => /^(0|[1-9]\d*)$/.test(key))
    ) {
      const indexes = keys.map(Number).sort((a, b) => a - b);
      if (
        indexes.every(
          (index, position) =>
            index === position &&
            Number.isInteger(value[index]) &&
            value[index] >= 0 &&
            value[index] <= 255,
        )
      ) {
        return Buffer.from(indexes.map((index) => value[index]));
      }
    }
  }
  const shape =
    value && typeof value === "object"
      ? `${value.constructor?.name || "Object"} with keys [${Object.keys(value).slice(0, 8).join(", ")}]`
      : typeof value;
  throw new TypeError(`Unsupported stored attachment data format: ${shape}.`);
};
const FEATURE_SETTINGS = [
  { key: "digigold_silver", label: "DigiGold", setting: "digigold_silver" },
  { key: "chit", label: "Chit", setting: "chit" },
  { key: "ecommerce", label: "E-commerce", setting: "ecommerce" },
  { key: "loan", label: "Loan", setting: "loan" },
];
const FEATURE_AUDIENCE_TYPES = {
  digigold_silver: new Set(["quick_savings", "daily", "weekly", "monthly"]),
  chit: new Set(["daily", "weekly", "monthly", "flexible"]),
};

const subtractPeriod = (date, value, unit) => {
  const result = new Date(date);
  const amount = Number(value);

  if (unit === "day") result.setDate(result.getDate() - amount);
  if (unit === "week") result.setDate(result.getDate() - amount * 7);
  if (unit === "month" || unit === "year") {
    const day = result.getDate();
    result.setDate(1);
    if (unit === "month") result.setMonth(result.getMonth() - amount);
    if (unit === "year") result.setFullYear(result.getFullYear() - amount);
    const lastDay = new Date(
      result.getFullYear(),
      result.getMonth() + 1,
      0,
    ).getDate();
    result.setDate(Math.min(day, lastDay));
  }

  return result;
};

const formatLegacyDate = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

/**
 * Schedule form values are wall-clock times in IST.  Add the IST offset before
 * parsing a timezone-less value so Node's host timezone cannot change when the
 * notification is delivered.
 */
const toISTDatabaseDate = (value) => {
  if (value instanceof Date) return new Date(value.getTime());

  let dateValue = String(value || "").trim().replace(" ", "T");
  if (!dateValue) return null;

  // HTML datetime inputs submit e.g. 2026-11-23T10:30 without an offset.
  if (!/([zZ]|[+-]\d{2}:?\d{2})$/.test(dateValue)) {
    if (dateValue.length === 16) dateValue += ":00";
    dateValue += "+05:30";
  }

  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Scheduled dates are stored as UTC instants, so comparison always uses the
 * current UTC instant regardless of the server's configured timezone.
 */
const getCurrentScheduleDate = () => {
  return new Date();
};

const numericIds = (rows, field) =>
  new Set(
    rows
      .map((row) => Number(row[field]))
      .filter((id) => Number.isInteger(id) && id > 0),
  );

const buildCustomerId = (config, nextNumber, now = new Date()) => {
  const rawFormat = Array.isArray(config.orderFormat)
    ? config.orderFormat
    : ["prefix", "autoincrementnumber"];
  const format = [...rawFormat, "none", "none", "none", "none"].slice(0, 4);
  const rawSeparators = Array.isArray(config.orderSeparators)
    ? config.orderSeparators
    : [];
  const separators = [0, 1, 2, 3].map((index) =>
    rawSeparators[index] && rawSeparators[index] !== "NONE"
      ? rawSeparators[index]
      : "",
  );
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear()).slice(-2);
  const numberWidth = String(config.startingNumber || "1").length;
  const values = {
    prefix: config.prefix || "",
    autoincrementnumber: String(nextNumber).padStart(numberWidth, "0"),
    "date-month-year": `${day}${month}${year}`,
    suffix: config.suffix || "",
    none: "",
  };

  return format.reduce((result, item, index) => {
    const value = values[item];
    return value ? result + value + separators[index] : result;
  }, "");
};

const getPaymentOutcome = (record) => {
  const paymentStatus = String(record.paymentStatus || "").toLowerCase();
  const orderStatus = String(record.orderStatus || "").toLowerCase();
  if (
    ["success", "paid", "1"].includes(paymentStatus) ||
    orderStatus === "paid"
  ) {
    return "paid";
  }
  if (
    ["failed", "failure", "0"].includes(paymentStatus) ||
    orderStatus === "failed"
  ) {
    return "unpaid";
  }
  return "pending";
};

const getConsecutiveUnpaidCount = (records) => {
  let count = 0;
  for (const record of records) {
    if (getPaymentOutcome(record) !== "unpaid") break;
    count += 1;
  }
  return count;
};

const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const normalizeFrequency = (value) => {
  const frequency = String(value || "")
    .trim()
    .toLowerCase();
  if (["daily", "day"].includes(frequency)) return "daily";
  if (["weekly", "week"].includes(frequency)) return "weekly";
  if (["monthly", "month"].includes(frequency)) return "monthly";
  if (frequency === "flexible") return "flexible";
  return "";
};

const getMetaWhatsAppContext = async () => {
  const settings = await prisma.amigoWhatsappSettings.findFirst();
  if (
    !settings?.fbAccessToken ||
    !settings.whatsappAppId ||
    !settings.appSecret ||
    !settings.whatsappBusinessAccountId
  ) {
    throw new Error("WhatsApp Meta credentials are not configured.");
  }

  const tokenParams = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: settings.whatsappAppId,
    client_secret: settings.appSecret,
    fb_exchange_token: settings.fbAccessToken,
  });
  const tokenResponse = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?${tokenParams}`,
  );
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData?.access_token) {
    throw new Error(
      tokenData?.error?.message || "Unable to authenticate with Meta.",
    );
  }

  return {
    accessToken: tokenData.access_token,
    appId: settings.whatsappAppId,
    businessAccountId: settings.whatsappBusinessAccountId,
  };
};

const uploadMetaTemplateImage = async (file, { accessToken, appId }) => {
  const uploadParams = new URLSearchParams({
    file_length: String(file.buffer.length),
    file_type: file.mimetype,
    file_name: file.originalname || "template-header",
  });
  const sessionResponse = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${appId}/uploads?${uploadParams}`,
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const sessionData = await sessionResponse.json();
  if (!sessionResponse.ok || !sessionData?.id) {
    throw new Error(
      sessionData?.error?.message || "Unable to start Meta image upload.",
    );
  }

  const uploadResponse = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${sessionData.id}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/octet-stream",
        file_offset: "0",
      },
      body: file.buffer,
    },
  );
  const uploadData = await uploadResponse.json();
  if (!uploadResponse.ok || !uploadData?.h) {
    throw new Error(
      uploadData?.error?.message || "Unable to upload template image to Meta.",
    );
  }
  return uploadData.h;
};

const fetchMetaTemplate = async ({
  accessToken,
  businessAccountId,
  templateName,
}) => {
  const params = new URLSearchParams({
    name: templateName,
    fields: "name,status,category,language,components,rejected_reason",
  });
  const response = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const data = await response.json();
  if (!response.ok || data?.error) {
    throw new Error(
      data?.error?.message || "Meta template status check failed.",
    );
  }
  return (
    (Array.isArray(data?.data) ? data.data : []).find(
      (item) => String(item.name).toLowerCase() === templateName.toLowerCase(),
    ) || null
  );
};

const submitMetaTemplate = async ({
  title,
  bodyText,
  category,
  file,
  buttons = [],
  language = "en_US",
}) => {
  const { accessToken, appId, businessAccountId } =
    await getMetaWhatsAppContext();

  const baseName = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const languageCode = normalizeLanguageCode(language);
  const templateName = `${(baseName || "notification").slice(0, 40)}_${languageCode}_${Date.now()}`;
  const components = [];

  if (file) {
    const headerHandle = await uploadMetaTemplateImage(file, {
      accessToken,
      appId,
    });
    components.push({
      type: "HEADER",
      format: "IMAGE",
      example: { header_handle: [headerHandle] },
    });
  } else {
    components.push({ type: "HEADER", format: "TEXT", text: title });
  }

  const bodyComponent = { type: "BODY", text: bodyText };
  const placeholderNumbers = [...bodyText.matchAll(/\{\{(\d+)\}\}/g)]
    .map((match) => Number(match[1]))
    .filter((number) => Number.isInteger(number) && number > 0);
  if (placeholderNumbers.length) {
    const highest = Math.max(...placeholderNumbers);
    bodyComponent.example = {
      body_text: [
        Array.from({ length: highest }, (_, index) => `Example ${index + 1}`),
      ],
    };
  }
  components.push(bodyComponent);

  if (buttons.length) {
    components.push({
      type: "BUTTONS",
      buttons: buttons.map((button) => ({
        type: "URL",
        text: button.label,
        url: `${MANUAL_WHATSAPP_BUTTON_URL_BASE}{{1}}`,
        example: [`${MANUAL_WHATSAPP_BUTTON_URL_BASE}${button.navigation}`],
      })),
    });
  }

  const response = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: templateName,
        language: language || "en_US",
        category,
        components,
      }),
    },
  );
  const data = await response.json();
  if (!response.ok || data?.error) {
    const metaError = data?.error;
    const message = [
      metaError?.message,
      metaError?.error_data?.details,
      metaError?.error_user_msg,
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(message || "Meta rejected the template submission.");
  }

  return {
    templateName,
    templateId: data.id || null,
    approvalStatus: data.status || "PENDING",
  };
};

const normalizeRecipients = (recipients = []) =>
  recipients.map((recipient) => {
    console.log("Recipientwwes: ", recipient);
    const digits = String(recipient.mobileNumber || "").replace(/\D/g, "");
    const mobileNumber =
      digits.length >= 10 && digits.length <= 15 ? digits : "";
    const fullName = String(recipient.fullName || recipient.name || "").trim();
    const customerId = String(recipient.customerId || "").trim();
    const email = String(recipient.email || "")
      .trim()
      .toLowerCase();
    return {
      userId: Number(recipient.userId || recipient.id) || null,
      mobileNumber,
      email,
      values: {
        ...(recipient.values && typeof recipient.values === "object"
          ? recipient.values
          : {}),
        NAME: fullName || "Customer",
        CUSTOMER_NAME: fullName || "Customer",
        USERNAME: fullName || "Customer",
        FULL_NAME: fullName || "Customer",
        CUSTOMERID: customerId || mobileNumber,
        CUSTOMER_ID: customerId || mobileNumber,
        MOBILE: mobileNumber,
        PHONE: mobileNumber,
        MOBILE_NUMBER: mobileNumber,
        PHONE_NUMBER: mobileNumber,
        EMAIL: email,
        EMAIL_ADDRESS: email,
        1: fullName || "Customer",
        2: customerId || mobileNumber,
        3: mobileNumber,
        4: email || fullName || "Customer",
      },
    };
  });

const getFeatureAudience = async (feature, setting, featureType = "all") => {
  const activeCutoff = subtractPeriod(
    new Date(),
    setting.periodValue,
    setting.periodUnit,
  );
  const paymentCutoff =
    setting.nonPaidPeriodValue && setting.nonPaidPeriodUnit
      ? subtractPeriod(
        new Date(),
        setting.nonPaidPeriodValue,
        setting.nonPaidPeriodUnit,
      )
      : new Date();
  const legacyActiveCutoff = formatLegacyDate(activeCutoff);
  const legacyPaymentCutoff = formatLegacyDate(paymentCutoff);
  let audienceRows = [];
  let activeRows = [];
  let paidRows = [];
  let unpaidRows = [];

  if (feature === "digigold_silver") {
    const [orders, transactions] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where: { orderType: { in: ["save", "sip", "standard"] } },
        select: {
          id: true,
          userId: true,
          orderType: true,
          paymentStatus: true,
          orderStatus: true,
          orderDate: true,
          createdAt: true,
          sipFrequency: true,
          sipSubscriptionDbId: true,
        },
      }),
      prisma.digiTransaction.findMany({
        where: { orderType: { in: ["save", "sip", "standard"] } },
        select: {
          id: true,
          orderId: true,
          userId: true,
          orderType: true,
          paymentStatus: true,
          createdAt: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    ]);
    const orderById = new Map(orders.map((order) => [order.id, order]));
    const transactionByOrderId = new Map();
    for (const transaction of transactions) {
      if (!transactionByOrderId.has(transaction.orderId)) {
        transactionByOrderId.set(transaction.orderId, transaction);
      }
    }
    const orderHistory = orders.map((order) => {
      const transaction = transactionByOrderId.get(order.id);
      const orderOutcome = getPaymentOutcome(order);
      return {
        ...order,
        orderType: transaction?.orderType || order.orderType,
        paymentStatus:
          orderOutcome === "pending" && transaction
            ? transaction.paymentStatus
            : order.paymentStatus,
        orderDate: order.orderDate || transaction?.createdAt || order.createdAt,
      };
    });
    for (const transaction of transactions) {
      if (orderById.has(transaction.orderId)) continue;
      orderHistory.push({
        ...transaction,
        orderStatus: "",
        orderDate: transaction.createdAt,
        sipFrequency: "",
        sipSubscriptionDbId: null,
      });
    }
    orderHistory.sort((left, right) => {
      const leftDate =
        parseDate(left.orderDate || left.createdAt)?.getTime() || 0;
      const rightDate =
        parseDate(right.orderDate || right.createdAt)?.getTime() || 0;
      return rightDate - leftDate || Number(right.id) - Number(left.id);
    });

    const matchingOrders = orderHistory.filter((order) => {
      const orderType = String(order.orderType || "").toLowerCase();
      const isQuickSavings = ["save", "standard"].includes(orderType);
      const isSip = ["sip", "subscription"].includes(orderType);
      if (featureType === "quick_savings") return isQuickSavings;
      if (["daily", "weekly", "monthly"].includes(featureType)) {
        return isSip && normalizeFrequency(order.sipFrequency) === featureType;
      }
      return isQuickSavings || isSip;
    });
    audienceRows = matchingOrders;
    activeRows = matchingOrders
      .filter((order) => {
        const orderDate = parseDate(order.orderDate || order.createdAt);
        return (
          getPaymentOutcome(order) === "paid" &&
          orderDate &&
          orderDate >= activeCutoff
        );
      })
      .map((order) => ({ userId: order.userId }));

    const quickSavingsThreshold = Number(
      setting.quickSavingsNonPaidPeriodValue,
    );
    const sipThresholds = {
      daily: Number(setting.sipDailyNonPaidPeriodValue),
      weekly: Number(setting.sipWeeklyNonPaidPeriodValue),
      monthly: Number(setting.sipMonthlyNonPaidPeriodValue),
    };
    const quickSavingsByUser = new Map();
    const sipBySubscription = new Map();

    for (const order of matchingOrders) {
      const orderType = String(order.orderType || "").toLowerCase();
      if (["save", "standard"].includes(orderType)) {
        if (!quickSavingsByUser.has(order.userId))
          quickSavingsByUser.set(order.userId, []);
        quickSavingsByUser.get(order.userId).push(order);
        continue;
      }

      const frequency = normalizeFrequency(order.sipFrequency) || "monthly";
      const subscriptionKey = `${order.userId}:${order.sipSubscriptionDbId || "legacy"}:${frequency}`;
      if (!sipBySubscription.has(subscriptionKey))
        sipBySubscription.set(subscriptionKey, []);
      sipBySubscription.get(subscriptionKey).push(order);
    }

    for (const [userId, userOrders] of quickSavingsByUser) {
      if (getPaymentOutcome(userOrders[0]) === "paid")
        paidRows.push({ userId });
      if (
        quickSavingsThreshold > 0 &&
        getConsecutiveUnpaidCount(userOrders) >= quickSavingsThreshold
      ) {
        unpaidRows.push({ userId });
      }
    }

    for (const userOrders of sipBySubscription.values()) {
      const latestOrder = userOrders[0];
      const threshold =
        sipThresholds[
        normalizeFrequency(latestOrder.sipFrequency) || "monthly"
        ];
      if (getPaymentOutcome(latestOrder) === "paid")
        paidRows.push({ userId: latestOrder.userId });
      if (threshold > 0 && getConsecutiveUnpaidCount(userOrders) >= threshold) {
        unpaidRows.push({ userId: latestOrder.userId });
      }
    }
  } else if (feature === "chit") {
    const customerWhere = { customerId: { not: null } };
    const payments = await prisma.amigoChitOrdersPayments.findMany({
      where: customerWhere,
      select: {
        customerId: true,
        orderId: true,
        paymentStatus: true,
        created: true,
      },
    });
    const customerIds = [
      ...new Set(
        payments
          .map((row) => Number(row.customerId))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];

    const orders = customerIds.length
      ? await prisma.amigoChitOrder.findMany({
        where: { userId: { in: customerIds } },
        select: { id: true, userId: true, schemeId: true, paymentMode: true },
      })
      : [];
    const schemeIds = [...new Set(orders.map((order) => order.schemeId))];
    const plans = schemeIds.length
      ? await prisma.amigoChitPlan.findMany({
        where: { id: { in: schemeIds } },
        select: { id: true, planFrequency: true },
      })
      : [];
    const planById = new Map(plans.map((plan) => [plan.id, plan]));
    const orderIds = orders.map((order) => order.id);
    const dueItems = orderIds.length
      ? await prisma.amigoChitOrdersDueItems.findMany({
        where: { orderId: { in: orderIds } },
        select: {
          orderId: true,
          paidDueDate: true,
          paymentStatus: true,
          balanceAmount: true,
        },
        orderBy: [{ paidDueDate: "desc" }, { id: "desc" }],
      })
      : [];
    const duesByOrder = new Map();
    for (const item of dueItems) {
      if (!duesByOrder.has(item.orderId)) duesByOrder.set(item.orderId, []);
      duesByOrder.get(item.orderId).push(item);
    }
    const paymentsByOrder = new Map();
    for (const payment of payments) {
      if (!payment.orderId) continue;
      if (!paymentsByOrder.has(payment.orderId))
        paymentsByOrder.set(payment.orderId, []);
      paymentsByOrder.get(payment.orderId).push(payment);
    }

    const thresholdByFrequency = {
      daily: Number(setting.chitDailyNonPaidPeriodValue),
      weekly: Number(setting.chitWeeklyNonPaidPeriodValue),
      monthly: Number(setting.chitMonthlyNonPaidPeriodValue),
      flexible: Number(setting.chitFlexibleNonPaidPeriodValue),
    };
    const unitByFrequency = { daily: "day", weekly: "week", monthly: "month" };
    const now = new Date();
    const matchingOrderRows = [];
    const matchingOrderIds = new Set();

    for (const order of orders) {
      let paymentMode = order.paymentMode || {};
      if (typeof paymentMode === "string") {
        try {
          paymentMode = JSON.parse(paymentMode);
        } catch {
          paymentMode = {};
        }
      }
      const plan = planById.get(order.schemeId);
      const planFrequencies = Array.isArray(plan?.planFrequency)
        ? plan.planFrequency
        : [];
      const frequency = normalizeFrequency(
        paymentMode.durationType ||
        paymentMode.frequency ||
        paymentMode.planType ||
        planFrequencies[0],
      );
      if (featureType !== "all" && frequency !== featureType) continue;
      if (!frequency) continue;
      matchingOrderRows.push({ userId: order.userId });
      matchingOrderIds.add(order.id);
      const threshold = thresholdByFrequency[frequency];
      const orderDues = duesByOrder.get(order.id) || [];
      const pastDues = orderDues
        .filter((item) => {
          const dueDate = parseDate(item.paidDueDate);
          return dueDate && dueDate <= now;
        })
        .sort(
          (left, right) =>
            parseDate(right.paidDueDate) - parseDate(left.paidDueDate),
        );
      const isUnpaidDue = (item) => {
        const status = String(item.paymentStatus || "").toLowerCase();
        return (
          status !== "paid" &&
          (status === "pending" ||
            status === "partial" ||
            Number(item.balanceAmount) > 0)
        );
      };

      if (frequency === "flexible") {
        let consecutiveUnpaidDues = 0;
        for (const item of pastDues) {
          if (!isUnpaidDue(item)) break;
          consecutiveUnpaidDues += 1;
        }
        if (threshold > 0 && consecutiveUnpaidDues >= threshold) {
          unpaidRows.push({ userId: order.userId });
        } else if (pastDues[0] && !isUnpaidDue(pastDues[0])) {
          paidRows.push({ userId: order.userId });
        }
        continue;
      }

      const unit = unitByFrequency[frequency];
      if (!unit || threshold <= 0) continue;
      const cutoff = subtractPeriod(now, threshold, unit);
      const hasOverdueDue = orderDues.some((item) => {
        const dueDate = parseDate(item.paidDueDate);
        return dueDate && dueDate <= cutoff && isUnpaidDue(item);
      });
      const hasRecentPaidDue = orderDues.some((item) => {
        const dueDate = parseDate(item.paidDueDate);
        return (
          dueDate &&
          dueDate >= cutoff &&
          dueDate <= now &&
          String(item.paymentStatus || "").toLowerCase() === "paid"
        );
      });
      const hasRecentPayment = (paymentsByOrder.get(order.id) || []).some(
        (payment) => {
          if (Number(payment.paymentStatus) !== 1) return false;
          const paidAt = parseDate(payment.created);
          return paidAt && paidAt >= cutoff && paidAt <= now;
        },
      );
      if (hasOverdueDue) unpaidRows.push({ userId: order.userId });
      if (hasRecentPaidDue || hasRecentPayment)
        paidRows.push({ userId: order.userId });
    }
    audienceRows = matchingOrderRows;
    activeRows = payments
      .filter((payment) => {
        const paidAt = parseDate(payment.created);
        return (
          matchingOrderIds.has(payment.orderId) &&
          Number(payment.paymentStatus) === 1 &&
          paidAt &&
          paidAt >= activeCutoff
        );
      })
      .map((payment) => ({ userId: Number(payment.customerId) }));
  } else if (feature === "ecommerce") {
    audienceRows = await prisma.amigoWalletTransactions.findMany({
      where: { userId: { not: null } },
      select: { userId: true },
      distinct: ["userId"],
    });
    [activeRows, paidRows, unpaidRows] = await Promise.all([
      prisma.amigoWalletTransactions.findMany({
        where: { status: 1, created: { gte: legacyActiveCutoff } },
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.amigoWalletTransactions.findMany({
        where: { status: 1, created: { gte: legacyPaymentCutoff } },
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.amigoWalletTransactions.findMany({
        where: { status: 0, created: { gte: legacyPaymentCutoff } },
        select: { userId: true },
        distinct: ["userId"],
      }),
    ]);
  } else if (feature === "loan") {
    const loans = await prisma.amigoPawnBrokingLoans.findMany({
      where: { userId: { not: null } },
      select: { id: true, userId: true },
    });
    const loanUserById = new Map(
      loans.map((loan) => [loan.id, Number(loan.userId)]),
    );
    const loanIds = loans.map((loan) => loan.id);
    audienceRows = loans.map((loan) => ({ userId: loan.userId }));
    if (loanIds.length) {
      const [activePayments, paidPayments, unpaidPayments] = await Promise.all([
        prisma.amigoPawnBrokingLoansPayments.findMany({
          where: {
            loanId: { in: loanIds },
            paymentStatus: 1,
            created: { gte: legacyActiveCutoff },
          },
          select: { loanId: true },
          distinct: ["loanId"],
        }),
        prisma.amigoPawnBrokingLoansPayments.findMany({
          where: {
            loanId: { in: loanIds },
            paymentStatus: 1,
            created: { gte: legacyPaymentCutoff },
          },
          select: { loanId: true },
          distinct: ["loanId"],
        }),
        prisma.amigoPawnBrokingLoansPayments.findMany({
          where: {
            loanId: { in: loanIds },
            paymentStatus: 0,
            created: { gte: legacyPaymentCutoff },
          },
          select: { loanId: true },
          distinct: ["loanId"],
        }),
      ]);
      activeRows = activePayments.map((payment) => ({
        userId: loanUserById.get(payment.loanId),
      }));
      paidRows = paidPayments.map((payment) => ({
        userId: loanUserById.get(payment.loanId),
      }));
      unpaidRows = unpaidPayments.map((payment) => ({
        userId: loanUserById.get(payment.loanId),
      }));
    }
  }

  return {
    audience: numericIds(audienceRows, "userId"),
    active: numericIds(activeRows, "userId"),
    paid: numericIds(paidRows, "userId"),
    unpaid: numericIds(unpaidRows, "userId"),
  };
};

const fetchNotificationData = async (url) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: process.env.NOTIFICATION_KEY }),
  });

  if (!response.ok) {
    throw new Error(
      `Notification configuration request failed (${response.status})`,
    );
  }

  const result = await response.json();
  if (!result?.success) {
    throw new Error("Notification configuration is unavailable");
  }

  return result.data || {};
};

router.post("/notification-bulk/config", requireAdminAuth, async (req, res) => {
  try {
    const [channels, templates, statusSettings] = await Promise.all([
      fetchNotificationData(
        "https://dhanbill.dhandigigold.com/api/?url=notification/channel-status",
      ),
      fetchNotificationData(
        "https://dhanbill.dhandigigold.com/api/?url=notification/template-status",
      ),
      prisma.amigoUserStatusSettings.findMany({
        where: { status: "1" },
        select: {
          sourceType: true,
          periodValue: true,
          periodUnit: true,
          nonPaidPeriodValue: true,
          nonPaidPeriodUnit: true,
          quickSavingsNonPaidPeriodValue: true,
          sipDailyNonPaidPeriodValue: true,
          sipWeeklyNonPaidPeriodValue: true,
          sipMonthlyNonPaidPeriodValue: true,
          chitDailyNonPaidPeriodValue: true,
          chitWeeklyNonPaidPeriodValue: true,
          chitMonthlyNonPaidPeriodValue: true,
          chitFlexibleNonPaidPeriodValue: true,
        },
      }),
    ]);

    const featureSettings = FEATURE_SETTINGS.map((feature) => ({
      ...feature,
      setting:
        statusSettings.find((item) => item.sourceType === feature.setting) ||
        null,
    })).filter((feature) => feature.setting);

    return res.json({
      status: true,
      data: { channels, templates, featureSettings },
    });
  } catch (error) {
    console.error("Bulk notification configuration error:", error.message);
    return res.status(502).json({
      status: false,
      message: "Unable to load notification configuration",
    });
  }
});

router.post(
  "/notification-bulk/meta-template-status",
  requireAdminAuth,
  async (req, res) => {
    try {
      const templateName = String(req.body?.templateName || "").trim();
      if (!templateName) {
        return res.status(400).json({
          status: false,
          message: "Meta template name is required.",
        });
      }

      const { accessToken, businessAccountId } = await getMetaWhatsAppContext();
      const params = new URLSearchParams({
        name: templateName,
        fields: "name,status,category,language,components",
      });
      const response = await fetch(
        `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const data = await response.json();
      if (!response.ok || data?.error) {
        throw new Error(
          data?.error?.message || "Meta template status check failed.",
        );
      }

      const template = (Array.isArray(data?.data) ? data.data : []).find(
        (item) =>
          String(item.name).toLowerCase() === templateName.toLowerCase(),
      );
      return res.json({
        status: true,
        data: {
          templateName,
          approvalStatus: template?.status || "NOT_FOUND",
          category: template?.category || null,
          language: template?.language || null,
          hasImageHeader:
            Array.isArray(template?.components) &&
            template.components.some(
              (component) =>
                String(component.type).toUpperCase() === "HEADER" &&
                String(component.format).toUpperCase() === "IMAGE",
            ),
        },
      });
    } catch (error) {
      console.error("Meta template status check failed:", error.message);
      return res.status(502).json({
        status: false,
        message: error.message || "Unable to check template status with Meta.",
      });
    }
  },
);

router.post(
  "/notification-bulk/meta-template-submit",
  requireAdminAuth,
  multipleImageUpload,
  async (req, res) => {
    try {
      const category = String(req.body?.category || "UTILITY").toUpperCase();
      let variants = [];
      try {
        variants = JSON.parse(req.body?.variants || "[]");
        if (!variants.length && req.body?.title && req.body?.body) {
          variants = [{
            languageCode: "en",
            title: req.body.title,
            message: req.body.body,
          }];
        }
      } catch {
        return res.status(400).json({
          status: false,
          message: "Language templates are invalid.",
        });
      }
      if (!Array.isArray(variants) || !variants.length) {
        return res.status(400).json({
          status: false,
          message: "Provide at least one language template.",
        });
      }

      variants = variants.map((variant) => ({
        ...variant,
        languageCode: normalizeLanguageCode(variant.languageCode),
        title: String(variant.title || "").trim(),
        message: String(variant.message || "").trim(),
      }));
      if (
        variants.some(
          (variant) =>
            !variant.languageCode ||
            !variant.title ||
            variant.title.length > 60 ||
            !variant.message ||
            variant.message.length > 1024,
        ) ||
        new Set(variants.map((variant) => variant.languageCode)).size !==
          variants.length ||
        !variants.some((variant) => variant.languageCode === "en")
      ) {
        return res.status(400).json({
          status: false,
          message:
            "Provide a unique English fallback and valid title/message for each language (title up to 60, message up to 1024 characters).",
        });
      }
      if (!["UTILITY", "MARKETING"].includes(category)) {
        return res.status(400).json({
          status: false,
          message: "Template category must be Utility or Marketing.",
        });
      }

      let rawRecipients = [];
      try {
        rawRecipients = JSON.parse(req.body?.recipients || "[]");
      } catch {
        return res
          .status(400)
          .json({ status: false, message: "Recipients are invalid." });
      }
      const recipients = normalizeRecipients(rawRecipients).filter(
        (recipient) => recipient.mobileNumber,
      );

      if (!recipients.length) {
        return res.status(400).json({
          status: false,
          message: "Add at least one recipient with a valid mobile number.",
        });
      }
      if (recipients.length > 500) {
        return res.status(400).json({
          status: false,
          message: "Send at most 500 recipients per request.",
        });
      }

      let channels = [];
      try {
        channels = req.body?.channels
          ? JSON.parse(req.body.channels)
          : ["whatsapp"];
      } catch {
        return res.status(400).json({
          status: false,
          message: "Notification channels are invalid.",
        });
      }
      if (!Array.isArray(channels) || !channels.includes("whatsapp")) {
        return res.status(400).json({
          status: false,
          message: "WhatsApp must be selected to submit Meta templates.",
        });
      }
      let rawMobilePopupContent = null;
      try {
        rawMobilePopupContent = req.body?.mobilePopupContent
          ? JSON.parse(req.body.mobilePopupContent)
          : null;
      } catch {
        return res.status(400).json({
          status: false,
          message: "Mobile popup content is invalid.",
        });
      }
      const mobilePopupContent = normalizeMobilePopupContent(
        rawMobilePopupContent,
      );
      const popupContentError = mobilePopupContentError(
        channels,
        mobilePopupContent,
      );
      if (popupContentError) {
        return res.status(400).json({
          status: false,
          message: popupContentError,
        });
      }
      const fallbackButtonNavigation = String(
        req.body?.buttonNavigation || "",
      ).trim();
      const variantsWithButtons = variants.map((variant) => {
        const hasLegacyButton =
          variant.buttonEnabled === true ||
          variant.buttonEnabled === 1 ||
          String(variant.buttonEnabled).toLowerCase() === "true" ||
          Boolean(fallbackButtonNavigation);
        const whatsappButtons = Array.isArray(variant.whatsappButtons)
          ? variant.whatsappButtons.map((button) => ({
              label: String(button?.label || "").trim(),
              navigation: String(button?.navigation || "").trim(),
            }))
          : hasLegacyButton
            ? [
                {
                  label: String(
                    variant.buttonLabel ||
                      (fallbackButtonNavigation ? "Open app" : ""),
                  ).trim(),
                  navigation: String(
                    variant.buttonNavigation || fallbackButtonNavigation,
                  ).trim(),
                },
              ]
            : [];
        return {
          ...variant,
          whatsappButtons,
        };
      });
      if (
        variantsWithButtons.some(
          (variant) => variant.whatsappButtons.length > 2,
        )
      ) {
        return res.status(400).json({
          status: false,
          message: "A WhatsApp template can have at most 2 buttons.",
        });
      }
      const requestedNavigationSlugs = [
        ...new Set(
          variantsWithButtons.flatMap((variant) =>
            variant.whatsappButtons.map((button) => button.navigation),
          ).filter(Boolean),
        ),
      ];
      const validNavigations = requestedNavigationSlugs.length
        ? await prisma.amigoNavigation.findMany({
            where: { slug: { in: requestedNavigationSlugs } },
            select: { slug: true },
          })
        : [];
      const validNavigationSlugs = new Set(
        validNavigations.map((navigation) => navigation.slug),
      );
      const invalidButton = variantsWithButtons.find(
        (variant) =>
          variant.whatsappButtons.some(
            (button) =>
              !validNavigationSlugs.has(button.navigation) ||
              !button.label ||
              button.label.length > 25,
          ),
      );
      if (invalidButton) {
        return res.status(400).json({
          status: false,
          message:
            "Each WhatsApp button needs a valid navigation and a label of 1 to 25 characters.",
        });
      }
      variants = variantsWithButtons;
      const directChannels = channels.filter((channel) =>
        ["email", "mobilePush", "sms"].includes(channel),
      );
      const localizedRecipients = await resolveLocalizedRecipients(
        recipients,
        variants,
      );
      let scheduledAt = null;
      if (req.body?.scheduledAt) {
        scheduledAt = toISTDatabaseDate(req.body.scheduledAt);

        if (!scheduledAt) {
          return res.status(400).json({
            status: false,
            message: "Invalid scheduled time.",
          });
        }

        if (scheduledAt <= getCurrentScheduleDate()) {
          return res.status(400).json({
            status: false,
            message: "Scheduled time must be in the future.",
          });
        }
      }

      const templates = [];
      const scheduledNotifications = [];
      const directDeliveryRuns = [];

      for (const variant of variants) {
        const imageFile = getUploadedImage(req, variant.languageCode);
        const languageRecipients = localizedRecipients.filter(
          (recipient) => recipient.languageCode === variant.languageCode,
        );
        const whatsappRecipients = variant.whatsappButtons.length
          ? languageRecipients.map((recipient) => ({
              ...recipient,
              values: {
                ...recipient.values,
                ...Object.fromEntries(
                  variant.whatsappButtons.map((button, index) => [
                    index === 0
                      ? "BUTTON_SUFFIX"
                      : `BUTTON_SUFFIX_${index + 1}`,
                    button.navigation,
                  ]),
                ),
              },
            }))
          : languageRecipients;

        const meta = await submitMetaTemplate({
          title: variant.title,
          bodyText: variant.message,
          category,
          file: imageFile,
          buttons: variant.whatsappButtons,
          language:
            variant.languageCode === "en"
              ? "en_US"
              : variant.languageCode,
        });

        const row = await prisma.amigoWhatsappDynamicTemplate.create({
          data: {
            templateName: meta.templateName,
            metaTemplateId: meta.templateId,
            title: variant.title,
            body: variant.message,
            category,
            hasImageHeader: Boolean(imageFile),
            imageData: imageFile?.buffer || null,
            imageMimeType: imageFile?.mimetype || null,
            imageFileName: imageFile?.originalname || null,
            recipients: whatsappRecipients,
           status: scheduledAt ? "SCHEDULED" : "PENDING",
            createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
          },
          select: { id: true, templateName: true, status: true },
        });

        let scheduledWhatsApp = null;
        if (scheduledAt && whatsappRecipients.length) {
          scheduledWhatsApp = await prisma.amigoScheduledNotification.create({
            data: {
              templateName: meta.templateName,
              notificationType: "MANUAL_WHATSAPP",
              channels: ["whatsapp"],
              recipients: whatsappRecipients,
              title: variant.title,
              message: variant.message,
              attachmentName: imageFile?.originalname || null,
              attachmentData: imageFile?.buffer || null,
              attachmentMime: imageFile?.mimetype || null,
              scheduledAt,
              status: "PENDING",
              createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
            },
          });
          scheduledNotifications.push(scheduledWhatsApp.id);
        }

        templates.push({
          ...row,
          approvalStatus: meta.approvalStatus,
          languageCode: variant.languageCode,
          recipientCount: languageRecipients.length,
          scheduledNotificationId: scheduledWhatsApp?.id || null,
        });

        const pushNavigation = String(
          variant.pushNavigation || variant.whatsappButtons[0]?.navigation || "",
        ).trim();
        const pushLabel = String(
          variant.pushButtonLabel || variant.whatsappButtons[0]?.label || "",
        ).trim();
        const validPush =
          pushNavigation &&
          (await prisma.amigoNavigation.findFirst({
            where: { slug: pushNavigation },
            select: { slug: true },
          }));
        const directRecipients = validPush
          ? withPushLink(languageRecipients, pushNavigation, pushLabel)
          : languageRecipients;
console.log("PUSH DATA:", directRecipients[0]?.data);
               if (directChannels.length && languageRecipients.length) {
          if (scheduledAt) {
            const directSchedule =
              await prisma.amigoScheduledNotification.create({
                data: {
                  notificationType: "MANUAL_NOTIFICATION",
                  channels: directChannels,
                  recipients: directRecipients, // CHANGED
                  title: variant.title,
                  message: variant.message,
                  attachmentName: imageFile?.originalname || null,
                  attachmentData: imageFile?.buffer || null,
                  attachmentMime: imageFile?.mimetype || null,
                  scheduledAt,
                  status: "PENDING",
                  createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
                },
              });
            scheduledNotifications.push(directSchedule.id);
          } else {
            const result = await sendBulkTemplateNotification({
              purpose: "manual_notification",
              channels: directChannels,
              recipients: directRecipients, // CHANGED
              templateOverrides: {
                email: { subject: variant.title, message: variant.message },
                push: { subject: variant.title, message: variant.message },
                sms: { message: variant.message },
              },
              manualContent: true,
              headerImage: imageFile,
              attachments: imageFile
                ? [
                    {
                      filename: imageFile.originalname,
                      content: imageFile.buffer,
                      contentType: imageFile.mimetype,
                    },
                  ]
                : [],
            });
            directDeliveryRuns.push({ result, recipients: directRecipients });
          }
        }
      }

      if (channels.includes("mobilePopup")) {
        const popupImage = getUploadedPopupImage(req);
        if (scheduledAt) {
          const popupNotification =
            await prisma.amigoScheduledNotification.create({
              data: {
                templateName: "mobile_popup",
                notificationType: "MANUAL_NOTIFICATION",
                channels: ["mobilePopup"],
                recipients: withMobilePopupData(
                  localizedRecipients,
                  mobilePopupContent,
                ),
                title: mobilePopupContent.title,
                message: mobilePopupContent.description,
                attachmentName: popupImage?.originalname || null,
                attachmentData: popupImage?.buffer || null,
                attachmentMime: popupImage?.mimetype || null,
                scheduledAt,
                status: "PENDING",
                createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
              },
            });
          scheduledNotifications.push(popupNotification.id);
        } else {
          const result = await sendBulkMobilePopup({
            recipients: localizedRecipients,
            content: mobilePopupContent,
            imageFile: popupImage,
          });
          directDeliveryRuns.push({
            result,
            recipients: withMobilePopupData(
              localizedRecipients,
              mobilePopupContent,
            ),
          });
        }
      }

      if (!templates.length) {
        return res.status(400).json({
          status: false,
          message: "No selected customers could be assigned to a language.",
        });
      }

      return res.status(202).json({
        status: true,
        message: scheduledAt
          ? "Language templates submitted and notification channels scheduled successfully."
          : "Language templates submitted. WhatsApp messages will send to matching customers after approval.",
        data: {
          templates,
          scheduledNotificationIds: scheduledNotifications,
          directDelivery: summarizeBulkDelivery(directDeliveryRuns),
        },
      });
    } catch (error) {
      console.error("Meta template submission failed:", error.message);
      return res.status(502).json({
        status: false,
        message: error.message || "Unable to submit the template to Meta.",
      });
    }
  },
);

router.post(
  "/notification-bulk/send",
  requireAdminAuth,
  multipleImageUpload,
  async (req, res) => {
    try {
      let payload = req.body?.payload;
      if (typeof payload === "string") payload = JSON.parse(payload);
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({
          status: false,
          message: "Notification payload is required.",
        });
      }

      const purpose = String(payload.templateName || "").trim();
      const channels = Array.isArray(payload.channels)
        ? [
          ...new Set(
            payload.channels.map((channel) => String(channel).trim()),
          ),
        ]
        : [];
      const recipients = Array.isArray(payload.recipients)
        ? payload.recipients
        : [];
      const manualTemplate = payload.manualTemplate || null;
      const manualContent = payload.manualContent || null;
      const mobilePopupContent = normalizeMobilePopupContent(
        payload.mobilePopupContent,
      );
      const isManualNotification =
        Boolean(manualContent) && typeof manualContent === "object";
      const manualVariants = Array.isArray(manualContent?.variants)
        ? manualContent.variants
            .filter(
              (variant) =>
                variant &&
                typeof variant.languageCode === "string" &&
                typeof variant.title === "string" &&
                typeof variant.message === "string",
            )
            .map((variant) => ({
              ...variant,
              languageCode: normalizeLanguageCode(variant.languageCode),
              pushButtonEnabled:
                variant.pushButtonEnabled === true ||
                variant.pushButtonEnabled === 1 ||
                String(variant.pushButtonEnabled).toLowerCase() === "true",
              pushButtonLabel: String(variant.pushButtonLabel || "").trim(),
              pushNavigation: String(variant.pushNavigation || "").trim(),
            }))
        : [];
      const pushAction = payload.pushAction || {};
      const pushActionEnabled =
        pushAction.enabled === true ||
        pushAction.enabled === 1 ||
        String(pushAction.enabled).toLowerCase() === "true";
      const pushActionLabel = String(pushAction.label || "").trim();
      const pushActionNavigation = String(
        pushAction.navigationKey || "",
      ).trim();
      const defaultManualVariant =
        manualVariants.find((variant) => variant.languageCode === "en") || null;
      if (
        isManualNotification &&
        (manualVariants.length
          ? !defaultManualVariant ||
            manualVariants.some(
              (variant) => !variant.title.trim() || !variant.message.trim(),
            )
          : !manualContent.title?.trim() || !manualContent.message?.trim())
      ) {
        return res.status(400).json({
          status: false,
          message:
            "A title and message are required for every language, including English.",
        });
      }
      const popupContentError = mobilePopupContentError(
        channels,
        mobilePopupContent,
      );
      if (popupContentError) {
        return res.status(400).json({
          status: false,
          message: popupContentError,
        });
      }
      const supportedChannels = new Set([
        "whatsapp",
        "sms",
        "email",
        "mobilePush",
        "mobilePopup",
        "webPush",
      ]);
      const unsupportedChannels = channels.filter(
        (channel) => !supportedChannels.has(channel),
      );

      if (
        (!purpose &&
          !isManualNotification &&
          !channels.includes("mobilePopup")) ||
        !channels.length ||
        !recipients.length
      ) {
        return res.status(400).json({
          status: false,
          message: "Template, channel, and recipient are required.",
        });
      }
      if (recipients.length > 500) {
        return res.status(400).json({
          status: false,
          message: "Send at most 500 recipients per request.",
        });
      }
      if (unsupportedChannels.length) {
        return res.status(400).json({
          status: false,
          message: `Dispatch is not available for: ${unsupportedChannels.join(", ")}.`,
        });
      }
      if (
        manualTemplate &&
        channels.some(
          (channel) => channel !== "whatsapp" && channel !== "mobilePopup",
        )
      ) {
        return res.status(400).json({
          status: false,
          message:
            "Manually submitted Meta templates can currently be sent through WhatsApp only.",
        });
      }

      const manualPushActions = channels.includes("mobilePush")
        ? manualVariants.filter((variant) => variant.pushButtonEnabled)
        : [];
      const requestedPushNavigations = [
        ...new Set([
          ...(pushActionEnabled && channels.includes("mobilePush")
            ? [pushActionNavigation]
            : []),
          ...manualPushActions.map((variant) => variant.pushNavigation),
        ]),
      ];
      const validPushNavigations = requestedPushNavigations.length
        ? await prisma.amigoNavigation.findMany({
            where: { slug: { in: requestedPushNavigations } },
            select: { slug: true },
          })
        : [];
      const validPushNavigationKeys = new Set(
        validPushNavigations.map((navigation) => navigation.slug),
      );
      if (
        (pushActionEnabled &&
          channels.includes("mobilePush") &&
          (!pushActionLabel ||
            pushActionLabel.length > 25 ||
            !validPushNavigationKeys.has(pushActionNavigation))) ||
        manualPushActions.some(
          (variant) =>
            !variant.pushButtonLabel ||
            variant.pushButtonLabel.length > 25 ||
            !validPushNavigationKeys.has(variant.pushNavigation),
        )
      ) {
        return res.status(400).json({
          status: false,
          message:
            "Each mobile push button needs a valid navigation and a label of 1 to 25 characters.",
        });
      }

      if (channels.includes("whatsapp")) {
        const whatsappTemplateName = String(
          manualTemplate?.whatsappTemplateName ||
          payload.whatsappTemplateName ||
          purpose,
        ).trim();
        const { accessToken, businessAccountId } =
          await getMetaWhatsAppContext();
        const params = new URLSearchParams({
          name: whatsappTemplateName,
          fields: "name,status,components",
        });
        const response = await fetch(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${businessAccountId}/message_templates?${params}`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        const metaData = await response.json();
        if (!response.ok || metaData?.error) {
          throw new Error(
            metaData?.error?.message ||
            "Unable to verify WhatsApp template with Meta.",
          );
        }
        const approvedTemplate = (
          Array.isArray(metaData?.data) ? metaData.data : []
        ).find(
          (template) =>
            template.name.toLowerCase() === whatsappTemplateName.toLowerCase(),
        );
        if (
          String(approvedTemplate?.status || "").toUpperCase() !== "APPROVED"
        ) {
          return res.status(409).json({
            status: false,
            message: "Meta has not approved this WhatsApp template yet.",
            data: { approvalStatus: approvedTemplate?.status || "NOT_FOUND" },
          });
        }
        const hasDynamicUrlButton = (
          (approvedTemplate.components || []).find(
            (component) =>
              String(component.type).toUpperCase() === "BUTTONS",
          )?.buttons || []
        ).some(
          (button) =>
            String(button.type).toUpperCase() === "URL" &&
            /\{\{1\}\}/.test(button.url || ""),
        );
        if (payload.values?.BUTTON_SUFFIX && !hasDynamicUrlButton) {
          return res.status(400).json({
            status: false,
            message:
              "The selected WhatsApp template does not have a dynamic URL button.",
          });
        }
        const hasImageHeader =
          Array.isArray(approvedTemplate.components) &&
          approvedTemplate.components.some(
            (component) =>
              String(component.type).toUpperCase() === "HEADER" &&
              String(component.format).toUpperCase() === "IMAGE",
          );
        const missingLanguageImage = manualVariants.some(
          (variant) => !getUploadedImage(req, variant.languageCode),
        );
        if (
          hasImageHeader &&
          (isManualNotification && manualVariants.length
            ? missingLanguageImage
            : !getUploadedImage(req))
        ) {
          return res.status(400).json({
            status: false,
            message:
              "Upload a JPG or PNG image for each language used by this image-header template.",
          });
        }
      }

      const sharedValues =
        payload.values && typeof payload.values === "object" ? payload.values : {};
      // 
      const normalizedRecipients = recipients.map((recipient) => {
        const digits = String(recipient.mobileNumber || "").replace(/\D/g, "");
        const mobileNumber =
          digits.length >= 10 && digits.length <= 15 ? digits : "";
        const fullName = String(
          recipient.fullName || recipient.name || "",
        ).trim();
        const customerId = String(recipient.customerId || "").trim();
        const email = String(recipient.email || "")
          .trim()
          .toLowerCase();
       const pushActionData =
  pushActionEnabled &&
  channels.includes("mobilePush") &&
  !isManualNotification
    ? {
        navigation_key: pushActionNavigation,
        deep_link: buildDeepLink(pushActionNavigation),
        action_1: pushActionLabel,
        action_2: "dismiss",
      }
    : {};
        return {
          userId: Number(recipient.userId || recipient.id) || null,
          mobileNumber,
          email,
          ...(Object.keys(pushActionData).length
            ? { data: pushActionData }
            : {}),
          values: {
            ...sharedValues,
            ...(recipient.values && typeof recipient.values === "object"
              ? recipient.values
              : {}),
            NAME: fullName || "Customer",
            CUSTOMER_NAME: fullName || "Customer",
            USERNAME: fullName || "Customer",
            FULL_NAME: fullName || "Customer",
            CUSTOMERID: customerId || mobileNumber,
            CUSTOMER_ID: customerId || mobileNumber,
            MOBILE: mobileNumber,
            PHONE: mobileNumber,
            MOBILE_NUMBER: mobileNumber,
            PHONE_NUMBER: mobileNumber,
            EMAIL: email,
            EMAIL_ADDRESS: email,
            1: fullName || "Customer",
            2: customerId || mobileNumber,
            3: mobileNumber,
            4: email || fullName || "Customer",
          },
        };
      });

      const templateOverrides = manualTemplate
        ? { whatsapp: manualTemplate }
        : {};
      if (isManualNotification) {
        const fallbackTitle = defaultManualVariant?.title || manualContent.title;
        const fallbackMessage =
          defaultManualVariant?.message || manualContent.message;
        templateOverrides.email = {
          subject: fallbackTitle.trim(),
          message: fallbackMessage.trim(),
        };

        templateOverrides.push = {
          subject: fallbackTitle.trim(),
          message: fallbackMessage.trim(),
           imageUrl: null,  
        };
        templateOverrides.sms = {
          message: fallbackMessage.trim(),
        };
      }

      const localizedRecipientsBase = isManualNotification && manualVariants.length
        ? await resolveLocalizedRecipients(normalizedRecipients, manualVariants)
        : normalizedRecipients;
      const localizedRecipients = localizedRecipientsBase.map((recipient) => {
        const variant = manualVariants.find(
          (item) => item.languageCode === recipient.languageCode,
        );
        if (
          !channels.includes("mobilePush") ||
          !variant?.pushButtonEnabled
        ) {
          return recipient;
        }
       return {
  ...recipient,
  data: {
    ...(recipient.data || {}),
    navigation_key: variant.pushNavigation,
    deep_link: buildDeepLink(variant.pushNavigation),
    action_1: variant.pushButtonLabel,
    action_2: "dismiss",
  },
};
      });

      {
        // Immediate notifications use the same persistent queue as scheduled
        // notifications. Besides avoiding a long-running HTTP request, this
        // gives the admin a campaign id that can be stopped while it is sent.
        const isImmediate = !payload.scheduledAt;
        const scheduledAt = isImmediate
          ? getCurrentScheduleDate()
          : toISTDatabaseDate(payload.scheduledAt);

        if (!scheduledAt) {
          return res.status(400).json({
            status: false,
            message: "Invalid scheduled time.",
          });
        }

        if (!isImmediate && scheduledAt <= getCurrentScheduleDate()) {
          return res.status(400).json({
            status: false,
            message: "Scheduled time must be in the future.",
          });
        }

        if (isManualNotification && manualVariants.length) {
          const scheduledNotifications = [];
          const regularChannels = channels.filter(
            (channel) => channel !== "mobilePopup",
          );
          for (const variant of manualVariants) {
            const languageRecipients = localizedRecipients.filter(
              (recipient) =>
                recipient.languageCode === variant.languageCode,
            );
            if (!languageRecipients.length || !regularChannels.length) continue;

            const imageFile = getUploadedImage(req, variant.languageCode);
            const scheduledNotification =
              await prisma.amigoScheduledNotification.create({
                data: {
                  templateName: purpose || null,
                  notificationType: "MANUAL_NOTIFICATION",
                  channels: regularChannels,
                  recipients: languageRecipients,
                  title: variant.title.trim(),
                  message: variant.message.trim(),
                  attachmentName: imageFile?.originalname || null,
                  attachmentData: imageFile?.buffer || null,
                  attachmentMime: imageFile?.mimetype || null,
                  scheduledAt,
                  status: "PENDING",
                  createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
                },
              });
            scheduledNotifications.push(scheduledNotification.id);
          }

          if (channels.includes("mobilePopup")) {
            const popupImage = getUploadedPopupImage(req);
            const popupNotification =
              await prisma.amigoScheduledNotification.create({
                data: {
                  templateName: "mobile_popup",
                  notificationType: "MANUAL_NOTIFICATION",
                  channels: ["mobilePopup"],
                  recipients: withMobilePopupData(
                    localizedRecipients,
                    mobilePopupContent,
                  ),
                  title: mobilePopupContent.title,
                  message: mobilePopupContent.description,
                  attachmentName: popupImage?.originalname || null,
                  attachmentData: popupImage?.buffer || null,
                  attachmentMime: popupImage?.mimetype || null,
                  scheduledAt,
                  status: "PENDING",
                  createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
                },
              });
            scheduledNotifications.push(popupNotification.id);
          }

          if (!scheduledNotifications.length) {
            return res.status(400).json({
              status: false,
              message: "No selected customers could be assigned to a language.",
            });
          }

          if (isImmediate) triggerScheduledNotificationProcessing();
          return res.status(202).json({
            status: true,
            message: isImmediate
              ? "Notifications queued and sending has started."
              : "Language-specific notifications scheduled successfully.",
            data: {
              scheduledNotificationIds: scheduledNotifications,
              status: "PENDING",
            },
          });
        }

        if (channels.includes("mobilePopup")) {
          const scheduledNotifications = [];
          const regularChannels = channels.filter(
            (channel) => channel !== "mobilePopup",
          );
          if (regularChannels.length) {
            const imageFile = getUploadedImage(req);
            const scheduledNotification =
              await prisma.amigoScheduledNotification.create({
                data: {
                  templateName: purpose || null,
                  notificationType: isManualNotification
                    ? "MANUAL_NOTIFICATION"
                    : "TEMPLATE_NOTIFICATION",
                  channels: regularChannels,
                  recipients: localizedRecipients,
                  title: isManualNotification
                    ? (defaultManualVariant?.title || manualContent.title).trim()
                    : null,
                  message: isManualNotification
                    ? (defaultManualVariant?.message || manualContent.message).trim()
                    : null,
                  attachmentName: imageFile?.originalname || null,
                  attachmentData: imageFile?.buffer || null,
                  attachmentMime: imageFile?.mimetype || null,
                  scheduledAt,
                  status: "PENDING",
                  createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
                },
              });
            scheduledNotifications.push(scheduledNotification.id);
          }

          const popupImage = getUploadedPopupImage(req);
          const popupNotification =
            await prisma.amigoScheduledNotification.create({
              data: {
                templateName: "mobile_popup",
                notificationType: "MANUAL_NOTIFICATION",
                channels: ["mobilePopup"],
                recipients: withMobilePopupData(
                  localizedRecipients,
                  mobilePopupContent,
                ),
                title: mobilePopupContent.title,
                message: mobilePopupContent.description,
                attachmentName: popupImage?.originalname || null,
                attachmentData: popupImage?.buffer || null,
                attachmentMime: popupImage?.mimetype || null,
                scheduledAt,
                status: "PENDING",
                createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
              },
            });
          scheduledNotifications.push(popupNotification.id);
          if (isImmediate) triggerScheduledNotificationProcessing();
          return res.status(202).json({
            status: true,
            message: isImmediate
              ? "Notification queued and sending has started."
              : "Notification scheduled successfully.",
            data: {
              scheduledNotificationIds: scheduledNotifications,
              scheduledAt,
              status: "PENDING",
            },
          });
        }

        const imageFile = getUploadedImage(req);
        const scheduledNotification =
          await prisma.amigoScheduledNotification.create({
            data: {
              templateName: purpose || null,
              notificationType: isManualNotification
                ? "MANUAL_NOTIFICATION"
                : "TEMPLATE_NOTIFICATION",

              channels,
              recipients: localizedRecipients,

              title: isManualNotification
                ? (defaultManualVariant?.title || manualContent.title).trim()
                : null,

              message: isManualNotification
                ? (defaultManualVariant?.message || manualContent.message).trim()
                : null,

              attachmentName: imageFile?.originalname || null,
              attachmentData: imageFile?.buffer || null,
              attachmentMime: imageFile?.mimetype || null,

              scheduledAt,
              status: "PENDING",

              createdBy: parseCreatedBy(req.admin?.id ?? req.user?.id),
            },
          });

        if (isImmediate) triggerScheduledNotificationProcessing();
        return res.status(202).json({
          status: true,
          message: isImmediate
            ? "Notification queued and sending has started."
            : "Notification scheduled successfully.",
          data: {
            scheduledNotificationId: scheduledNotification.id,
            scheduledAt: scheduledAt,
            status: "PENDING",
          },
        });
      }

      if (isManualNotification && manualVariants.length) {
        const deliveryRuns = [];
        const regularChannels = channels.filter(
          (channel) => channel !== "mobilePopup",
        );
        for (const variant of manualVariants) {
          const languageRecipients = localizedRecipients.filter(
            (recipient) => recipient.languageCode === variant.languageCode,
          );
          if (!languageRecipients.length || !regularChannels.length) continue;

          const imageFile = getUploadedImage(req, variant.languageCode);
          const result = await sendBulkTemplateNotification({
            purpose,
            channels: regularChannels,
            recipients: languageRecipients,
            templateOverrides: {
              ...templateOverrides,
              email: {
                subject: variant.title.trim(),
                message: variant.message.trim(),
              },
             push: {
      subject:  variant.title.trim(),
      message:  variant.message.trim(),
      image:    imageFile?.buffer   ?? null,  
      imageUrl: null,                          
    },
              sms: { message: variant.message.trim() },
            },
            manualTemplate: Boolean(manualTemplate),
            manualContent: true,
            headerImage: imageFile,
            attachments: imageFile
              ? [
                  {
                    filename: imageFile.originalname,
                    content: imageFile.buffer,
                    contentType: imageFile.mimetype,
                  },
                ]
              : [],
          });
          deliveryRuns.push({ result, recipients: languageRecipients });
        }

        if (channels.includes("mobilePopup")) {
          const popupResult = await sendBulkMobilePopup({
            recipients: localizedRecipients,
            content: mobilePopupContent,
            imageFile: getUploadedPopupImage(req),
          });
          deliveryRuns.push({
            result: popupResult,
            recipients: withMobilePopupData(
              localizedRecipients,
              mobilePopupContent,
            ),
          });
        }

        const delivery = summarizeBulkDelivery(deliveryRuns);
        return res.json({
          status: delivery.sent > 0,
          message: `Sent to ${delivery.sent} recipient${delivery.sent === 1 ? "" : "s"}; ${delivery.failed} failed or had no deliverable selected channel.`,
          data: delivery,
        });
      }

      const imageFile = getUploadedImage(req);
      const regularChannels = channels.filter(
        (channel) => channel !== "mobilePopup",
      );
      const regularResult = regularChannels.length
        ? await sendBulkTemplateNotification({
            purpose,
            channels: regularChannels,
            recipients: localizedRecipients,
            templateOverrides,
            manualTemplate: Boolean(manualTemplate),
            manualContent: isManualNotification,
            headerImage: imageFile,
            attachments: imageFile
              ? [
                  {
                    filename: imageFile.originalname,
                    content: imageFile.buffer,
                    contentType: imageFile.mimetype,
                  },
                ]
              : [],
          })
        : null;
      const popupResult = channels.includes("mobilePopup")
        ? await sendBulkMobilePopup({
            recipients: localizedRecipients,
            content: mobilePopupContent,
            imageFile: getUploadedPopupImage(req),
          })
        : null;
      const deliveryRuns = [];
      if (regularResult) {
        deliveryRuns.push({
          result: regularResult,
          recipients: localizedRecipients,
        });
      }
      if (popupResult) {
        deliveryRuns.push({
          result: popupResult,
          recipients: withMobilePopupData(
            localizedRecipients,
            mobilePopupContent,
          ),
        });
      }
      const result = summarizeBulkDelivery(deliveryRuns);
      return res.json({
        status: result.sent > 0,
        message: `Sent to ${result.sent} recipient${result.sent === 1 ? "" : "s"}; ${result.failed} failed or had no deliverable selected channel.`,
        data: result,
      });
    } catch (error) {
      console.error("Bulk notification dispatch failed:", error.message);
      return res.status(502).json({
        status: false,
        message: error.message || "Unable to send bulk notification.",
      });
    }
  },
);


router.post(
  "/notification-bulk/customers/import",
  requireAdminAuth,
  async (req, res) => {
    try {
      const rows = Array.isArray(req.body?.customers) ? req.body.customers : [];
      if (!rows.length) {
        return res.status(400).json({
          status: false,
          message: "Upload at least one valid customer row.",
        });
      }

      const skipped = [];
      const normalizedRows = [];
      const seenMobiles = new Set();

      for (const [index, row] of rows.entries()) {
        const id = String(row?.id ?? index);
        const name = String(row?.name || "").trim();
        const phoneCode = String(row?.phoneCode || "")
          .trim()
          .replace(/^\+/, "");
        const mobileNumber = String(row?.mobileNumber || "").trim();
        const email = String(row?.email || "")
          .trim()
          .toLowerCase();
        if (
          !name ||
          !/^\d{10}$/.test(mobileNumber) ||
          !/^\d{1,4}$/.test(phoneCode)
        ) {
          skipped.push({
            id,
            mobileNumber,
            reason: "Invalid customer details.",
          });
          continue;
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          skipped.push({ id, mobileNumber, reason: "Invalid email address." });
          continue;
        }
        if (seenMobiles.has(mobileNumber)) {
          skipped.push({
            id,
            mobileNumber,
            reason: "Duplicate mobile in this file.",
          });
          continue;
        }
        seenMobiles.add(mobileNumber);
        normalizedRows.push({ id, name, phoneCode, mobileNumber, email });
      }

      const existingUsers = normalizedRows.length
        ? await prisma.amigoUsers.findMany({
          where: {
            phoneNumber: {
              in: normalizedRows.map((row) => row.mobileNumber),
            },
          },
          select: { phoneNumber: true },
        })
        : [];
      const existingMobiles = new Set(
        existingUsers.map((user) => user.phoneNumber),
      );
      const rowsToCreate = normalizedRows.filter((row) => {
        if (!existingMobiles.has(row.mobileNumber)) return true;
        skipped.push({
          id: row.id,
          mobileNumber: row.mobileNumber,
          reason: "A customer with this mobile number already exists.",
        });
        return false;
      });

      if (!rowsToCreate.length) {
        return res.json({
          status: true,
          message: "No new customers were created.",
          data: { created: [], skipped },
        });
      }

      const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
        where: { title: "Customer" },
      });
      if (!customerPrefix) {
        return res.status(400).json({
          status: false,
          message: "Customer ID prefix configuration not found.",
        });
      }

      const lastCustomer = await prisma.amigoUsers.findFirst({
        where: { customerSeries: { not: null } },
        orderBy: { customerSeries: "desc" },
        select: { customerSeries: true },
      });
      const startingNumber = Number(customerPrefix.startingNumber || 1);
      let nextNumber =
        lastCustomer?.customerSeries != null
          ? Math.max(Number(lastCustomer.customerSeries) + 1, startingNumber)
          : startingNumber;
      const created = [];
      const importTime = new Date();
      const prefixLabel = String(customerPrefix.prefix || "customer").slice(
        0,
        10,
      );

      await prisma.$transaction(async (tx) => {
        for (const [index, row] of rowsToCreate.entries()) {
          const customerId = buildCustomerId(
            customerPrefix,
            nextNumber,
            importTime,
          );
          const referralKey = `${prefixLabel}-${importTime.getTime().toString(36)}-${index}-${Math.random().toString(36).slice(2, 8)}`;
          const user = await tx.amigoUsers.create({
            data: {
              customerId,
              customerSeries: nextNumber,
              fullName: row.name,
              lastName: "",
              userName: row.mobileNumber,
              phoneCode: row.phoneCode,
              phoneNumber: row.mobileNumber,
              email: row.email || null,
              password: "",
              status: "1",
              isVerified: "1",
              verifyCode: "",
              phoneVerificationCode: 0,
              group: "customer",
              aboutUs: "",
              referralKey,
              language: "en",
              profilePicture: "",
              source: "OFFLINE",
              created: importTime,
              modified: importTime,
            },
            select: {
              id: true,
              customerId: true,
              fullName: true,
              phoneNumber: true,
            },
          });
          created.push({ id: row.id, user });
          nextNumber += 1;
        }
      });

      return res.json({
        status: true,
        message: `Created ${created.length} customer${created.length === 1 ? "" : "s"}.`,
        data: { created, skipped },
      });
    } catch (error) {
      console.error("Bulk notification customer import error:", error.message);
      return res.status(500).json({
        status: false,
        message: "Unable to save uploaded customers.",
      });
    }
  },
);

router.post(
  "/notification-bulk/customers",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        search = "",
        accountStatuses = [],
        paymentStatuses = [],
        selectedFeatures = [],
        featureTypeFilters = {},
        featureActivityStatuses = [],
        limit = 25,
      } = req.body || {};

      const accountValues = Array.isArray(accountStatuses)
        ? accountStatuses.map(String)
        : [];
      const paymentValues = Array.isArray(paymentStatuses)
        ? paymentStatuses.map(String)
        : [];
      const featureValues = Array.isArray(selectedFeatures)
        ? selectedFeatures
          .map(String)
          .filter((feature) =>
            FEATURE_SETTINGS.some((item) => item.key === feature),
          )
        : [];
      const activityValues = Array.isArray(featureActivityStatuses)
        ? featureActivityStatuses.map(String)
        : [];
      const where = { status: { not: "2" } };

      if (accountValues.length && accountValues.length < 2) {
        where.status = accountValues[0] === "active" ? "1" : "0";
      }

      if (featureValues.length) {
        const settings = await prisma.amigoUserStatusSettings.findMany({
          where: {
            sourceType: {
              in: featureValues.map(
                (feature) =>
                  FEATURE_SETTINGS.find((item) => item.key === feature).setting,
              ),
            },
            status: "1",
          },
        });
        const matches = new Set();
        for (const feature of featureValues) {
          const featureInfo = FEATURE_SETTINGS.find(
            (item) => item.key === feature,
          );
          const setting = settings.find(
            (item) => item.sourceType === featureInfo.setting,
          );
          if (!setting) continue;

          const requestedType = String(featureTypeFilters?.[feature] || "all")
            .trim()
            .toLowerCase();
          const featureType = FEATURE_AUDIENCE_TYPES[feature]?.has(
            requestedType,
          )
            ? requestedType
            : "all";
          const ids = await getFeatureAudience(feature, setting, featureType);
          console.log("Customer ids: ", ids);
          const activityFilter =
            activityValues.length === 1 ? activityValues[0] : "all";
          const paymentFilter =
            paymentValues.length === 1 ? paymentValues[0] : "all";
          const featureMatches = [...ids.audience].filter((id) => {
            if (activityFilter === "active" && !ids.active.has(id))
              return false;
            if (activityFilter === "inactive" && ids.active.has(id))
              return false;
            if (paymentFilter === "paid" && !ids.paid.has(id)) return false;
            if (paymentFilter === "unpaid" && !ids.unpaid.has(id)) return false;
            return true;
          });
          featureMatches.forEach((id) => matches.add(id));
        }
        where.id = { in: [...matches] };
      }

      const searchText = String(search).trim();
      if (searchText) {
        where.OR = [
          { customerId: { contains: searchText, mode: "insensitive" } },
          { fullName: { contains: searchText, mode: "insensitive" } },
          { lastName: { contains: searchText, mode: "insensitive" } },
          { phoneNumber: { contains: searchText, mode: "insensitive" } },
        ];
      }

      const customers = await prisma.amigoUsers.findMany({
        where,
        select: {
          id: true,
          customerId: true,
          fullName: true,
          lastName: true,
          phoneCode: true,
          phoneNumber: true,
          email: true,
          status: true,
        },
        orderBy: { fullName: "asc" },
        take: Math.min(Math.max(Number(limit) || 25, 1), 500),
      });

      const totalCount = await prisma.amigoUsers.count({ where });

      return res.json({ status: true, data: { customers, totalCount } });
    } catch (error) {
      console.error("Bulk notification customer search error:", error.message);
      return res.status(500).json({
        status: false,
        message: "Unable to search customers",
      });
    }
  },
);

// ---------------------------------------------------------------------------
// Cron: send manual WhatsApp campaigns once Meta approves the template
// ---------------------------------------------------------------------------

const APPROVAL_TIMEOUT_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
const SENDING_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
let dynamicTemplateCronRunning = false;

const cleanupStaleDynamicTemplates = async () => {
  const now = Date.now();
  await prisma.amigoWhatsappDynamicTemplate.updateMany({
    where: {
      status: "PENDING",
      createdAt: { lt: new Date(now - APPROVAL_TIMEOUT_MS) },
    },
    data: { status: "FAILED", rejectionReason: "Approval timed out" },
  });
  // Marked FAILED (not retried) so no customer is messaged twice
  await prisma.amigoWhatsappDynamicTemplate.updateMany({
    where: {
      status: "SENDING",
      approvedAt: { lt: new Date(now - SENDING_TIMEOUT_MS) },
    },
    data: { status: "FAILED", rejectionReason: "Sending was interrupted" },
  });
};

const processDynamicTemplate = async (row, meta) => {
  const template = await fetchMetaTemplate({
    accessToken: meta.accessToken,
    businessAccountId: meta.businessAccountId,
    templateName: row.templateName,
  });
  const metaStatus = String(template?.status || "NOT_FOUND").toUpperCase();

  await prisma.amigoWhatsappDynamicTemplate.update({
    where: { id: row.id },
    data: { lastCheckedAt: new Date() },
  });

  if (["REJECTED", "DISABLED", "PAUSED"].includes(metaStatus)) {
    await prisma.amigoWhatsappDynamicTemplate.update({
      where: { id: row.id },
      data: {
        status: "REJECTED",
        rejectionReason:
          template.rejected_reason || `Meta status: ${metaStatus}`,
      },
    });
    return;
  }
  if (metaStatus !== "APPROVED") return; // still waiting, check again next minute

  // Only one run can move PENDING -> SENDING
  const claimed = await prisma.amigoWhatsappDynamicTemplate.updateMany({
    where: { id: row.id, status: "PENDING" },
    data: { status: "SENDING", approvedAt: new Date() },
  });
  if (claimed.count === 0) return;

  try {
    const whatsappTemplate = {
      subject: row.title,
      message: row.body,
      whatsappTemplateName: row.templateName,
      variables: [
        ...new Set([...row.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])),
      ],
    };
    const headerImage = row.imageData
      ? {
        buffer: toStoredBuffer(row.imageData),
        mimetype: row.imageMimeType,
        originalname: row.imageFileName,
      }
      : null;
    const shouldStop = async () => {
      const current = await prisma.amigoWhatsappDynamicTemplate.findUnique({
        where: { id: row.id },
        select: { status: true },
      });
      return current?.status === "CANCELLED";
    };

    const result = await sendBulkTemplateNotification({
      purpose: row.templateName,
      channels: ["whatsapp"],
      recipients: row.recipients,
      templateOverrides: { whatsapp: whatsappTemplate },
      manualTemplate: true,
      headerImage,
      shouldStop,
    });

    const firstDeliveryError = result.results
      .flatMap((recipient) => recipient.deliveryErrors)
      .find((deliveryError) => deliveryError?.error);
    const allFailed = result.sent === 0;
    const rejectionReason = allFailed
      ? String(
        firstDeliveryError?.error ||
        "WhatsApp delivery failed for all recipients.",
      ).slice(0, 250)
      : null;

    if (allFailed) {
      console.error(
        `Dynamic template ${row.id} was approved but failed to deliver:`,
        rejectionReason,
      );
    }

    // A cancellation may arrive during a provider request. Only a still
    // active worker may write the final delivery status.
    await prisma.amigoWhatsappDynamicTemplate.updateMany({
      where: { id: row.id, status: "SENDING" },
      data: {
        status: allFailed ? "FAILED" : "COMPLETED",
        rejectionReason,
        sentCount: result.sent,
        failedCount: result.failed,
        results: result.results,
        completedAt: new Date(),
        ...(allFailed ? {} : { imageData: null }),
      },
    });
  } catch (error) {
    console.error(`Dynamic template ${row.id} send failed:`, error.message);
    await prisma.amigoWhatsappDynamicTemplate.updateMany({
      where: { id: row.id, status: "SENDING" },
      data: { status: "FAILED", rejectionReason: error.message.slice(0, 250) },
    });
  }
};

const processPendingDynamicTemplates = async () => {
  if (dynamicTemplateCronRunning) return;
  dynamicTemplateCronRunning = true;
  try {
    await cleanupStaleDynamicTemplates();

    const pending = await prisma.amigoWhatsappDynamicTemplate.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 20,
    });
    if (!pending.length) return;

    const meta = await getMetaWhatsAppContext();
    for (const row of pending) {
      try {
        await processDynamicTemplate(row, meta);
      } catch (error) {
        console.error(
          `Dynamic template ${row.id} check failed:`,
          error.message,
        );
      }
    }
  } catch (error) {
    console.error("Dynamic template cron failed:", error.message);
  } finally {
    dynamicTemplateCronRunning = false;
  }
};

// ---------------------------------------------------------------------------
// Cron: process scheduled notifications
// ---------------------------------------------------------------------------

let scheduledNotificationCronRunning = false;

const processScheduledNotifications = async () => {
  if (scheduledNotificationCronRunning) return;

  scheduledNotificationCronRunning = true;

  try {
    const currentScheduleTime = getCurrentScheduleDate();

    const pendingNotifications =
      await prisma.amigoScheduledNotification.findMany({
        where: {
          status: "PENDING",
          scheduledAt: {
            lte: currentScheduleTime,
          },
        },
        orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
        take: 20,
      });

    for (const notification of pendingNotifications) {
      try {
        const claimed = await prisma.amigoScheduledNotification.updateMany({
          where: {
            id: notification.id,
            status: "PENDING",
          },
          data: {
            status: "SENDING",
            errorMessage: null,
          },
        });

        if (claimed.count === 0) {
          continue;
        }

        let recipients = Array.isArray(notification.recipients)
          ? notification.recipients
          : [];

        let channels = Array.isArray(notification.channels)
          ? notification.channels
          : [];
        const hasMobilePopup = channels.includes("mobilePopup");
        const regularChannels = channels.filter(
          (channel) => channel !== "mobilePopup",
        );

        if (notification.notificationType === "MANUAL_NOTIFICATION") {
          const title = notification.title || "";
          const message = notification.message || "";
          recipients = recipients.map((recipient) => {
            if (
              !recipient ||
              typeof recipient !== "object" ||
              Array.isArray(recipient)
            ) {
              return recipient;
            }

            const overrides = recipient.templateOverrides || {};
            return {
              ...recipient,
              templateOverrides: {
                ...overrides,
                email: {
                  ...(overrides.email || {}),
                  subject: title,
                  message,
                },
                push: {
                  ...(overrides.push || {}),
                  subject: title,
                  message,
                },
                sms: {
                  ...(overrides.sms || {}),
                  message,
                },
              },
            };
          });
        }

        const headerImage = notification.attachmentData
          ? {
            buffer: toStoredBuffer(notification.attachmentData),
            mimetype: notification.attachmentMime,
            originalname: notification.attachmentName,
          }
          : null;

        const templateOverrides = {};
if (notification.notificationType === "MANUAL_NOTIFICATION") {
  templateOverrides.email = {
    subject: notification.title || "",
    message: notification.message || "",
  };
  templateOverrides.push = {
    subject: notification.title || "",
    message: notification.message || "",
    // ✅ The attachment stored at schedule-time is already in headerImage above
    //    so sendBulkTemplateNotification receives it via headerImage param.
    //    Only add imageUrl here if your push provider needs a URL, not a buffer.
  };
  templateOverrides.sms = { message: notification.message || "" };
}

        if (notification.notificationType === "MANUAL_WHATSAPP") {
          templateOverrides.whatsapp = {
            subject: notification.title || "",
            message: notification.message || "",
            whatsappTemplateName: notification.templateName || "",
            variables: [
              ...new Set(
                [
                  ...(notification.message || "").matchAll(/\{\{(\d+)\}\}/g),
                ].map((match) => match[1]),
              ),
            ],
          };
        }

        // A stop request changes the row to CANCELLED. Check the persistent
        // state before every delivery batch so it works across server workers.
        const shouldStop = async () => {
          const row = await prisma.amigoScheduledNotification.findUnique({
            where: { id: notification.id },
            select: { status: true },
          });
          return row?.status === "CANCELLED";
        };

        const regularResult = regularChannels.length
          ? await sendBulkTemplateNotification({
              purpose: notification.templateName || "",
              channels: regularChannels,
              recipients,
              templateOverrides,
              manualTemplate:
                notification.notificationType === "MANUAL_WHATSAPP",
              manualContent:
                notification.notificationType === "MANUAL_NOTIFICATION",
              headerImage,
              attachments: notification.attachmentData
                ? [
                    {
                      filename: notification.attachmentName,
                      content: toStoredBuffer(notification.attachmentData),
                      contentType: notification.attachmentMime,
                    },
                  ]
                : [],
              shouldStop,
            })
          : { sent: 0, failed: 0 };
        const popupResult = hasMobilePopup && !(await shouldStop())
          ? await sendBulkMobilePopup({
              recipients,
              content: normalizeMobilePopupContent({
                title: notification.title,
                description: notification.message,
                buttonValue: recipients[0]?.data?.button_value,
              }),
              imageFile: headerImage,
              shouldStop,
            })
          : { sent: 0, failed: 0 };
        const result = {
          sent: regularResult.sent + popupResult.sent,
          failed: regularResult.failed + popupResult.failed,
        };

        // Do not let a worker overwrite a cancellation that happened while a
        // provider request was in flight.
        await prisma.amigoScheduledNotification.updateMany({
          where: { id: notification.id, status: "SENDING" },
          data: {
            status:
              result.failed > 0 && result.sent === 0 ? "FAILED" : "COMPLETED",
            errorMessage:
              result.failed > 0
                ? `${result.failed} recipient(s) failed.`
                : null,
            attachmentData: null,
          },
        });
      } catch (error) {
        console.error(
          `Scheduled notification ${notification.id} failed:`,
          error.message,
        );

        await prisma.amigoScheduledNotification.updateMany({
          where: { id: notification.id, status: "SENDING" },
          data: {
            status: "FAILED",
            errorMessage: String(error.message || "Notification failed").slice(
              0,
              500,
            ),
            attachmentData: null,
          },
        });
      }
    }
  } catch (error) {
    console.error("Scheduled notification cron failed:", error.message);
  } finally {
    scheduledNotificationCronRunning = false;
  }
};

function triggerScheduledNotificationProcessing() {
  setImmediate(() => {
    processScheduledNotifications().catch((error) =>
      console.error("Immediate notification processing failed:", error.message),
    );
  });
}

if (process.env.RUN_CRON !== "false") {
  cron.schedule("* * * * *", processPendingDynamicTemplates);
  cron.schedule("* * * * *", processScheduledNotifications);

  console.log("Dynamic template cron started");
  console.log("Scheduled notification cron started");
}

router.post(
  "/notification-bulk/dynamic-templates",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        page = 1,
        limit = 10,
        search = "",
        sortField = "",
        sortOrder = "",
        fromDate = null,
        toDate = null,
        all = false,
      } = req.body || {};

      // ------------------------------------------------------------
      // Pagination
      // ------------------------------------------------------------

      const parsedPage = Math.max(Number(page) || 1, 1);
      const parsedLimit = Math.max(Number(limit) || 10, 1);

      // ------------------------------------------------------------
      // WHERE
      // ------------------------------------------------------------

      const where = {};

      // ------------------------------------------------------------
      // Search
      // ------------------------------------------------------------

      const searchValue = String(search || "").trim();

      if (searchValue) {
        where.OR = [
          {
            templateName: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
          {
            title: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
          {
            category: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
          {
            status: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
        ];
      }

      // ------------------------------------------------------------
      // Date Filter
      // ------------------------------------------------------------
      // Date range is based on createdAt.
      //
      // Example:
      // fromDate = "2026-10-01"
      // toDate   = "2026-10-07"
      //
      // Includes the complete toDate until 11:59:59 PM.
      // ------------------------------------------------------------

      if (fromDate || toDate) {
        where.createdAt = {};

        if (fromDate) {
          const startDate = new Date(`${fromDate}T00:00:00.000+05:30`);

          if (!Number.isNaN(startDate.getTime())) {
            where.createdAt.gte = startDate;
          }
        }

        if (toDate) {
          const endDate = new Date(`${toDate}T23:59:59.999+05:30`);

          if (!Number.isNaN(endDate.getTime())) {
            where.createdAt.lte = endDate;
          }
        }

        // If invalid date values were supplied, don't leave
        // an empty createdAt filter.
        if (Object.keys(where.createdAt).length === 0) {
          delete where.createdAt;
        }
      }

      // ------------------------------------------------------------
      // Sorting
      // ------------------------------------------------------------

      const allowedSortFields = {
        templateName: "templateName",
        title: "title",
        category: "category",
        recipients: "createdAt",
        sent: "sentCount",
        failed: "failedCount",
        status: "status",
        createdAt: "createdAt",
        header: "createdAt",
      };

      const orderByField = allowedSortFields[sortField] || "createdAt";

      const orderByDirection =
        String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc";

      // ------------------------------------------------------------
      // Select
      // ------------------------------------------------------------

      const select = {
        id: true,
        templateName: true,
        metaTemplateId: true,
        title: true,
        body: true,
        category: true,
        hasImageHeader: true,

        // Don't return imageData in table listing.
        // It can be very large.
        imageMimeType: true,
        imageFileName: true,

        recipients: true,

        status: true,
        rejectionReason: true,

        sentCount: true,
        failedCount: true,

        lastCheckedAt: true,
        approvedAt: true,
        completedAt: true,

        createdBy: true,
        createdAt: true,
        updatedAt: true,
      };

      // ------------------------------------------------------------
      // Fetch
      // ------------------------------------------------------------

      let templates;
      let totalCount;

      if (all === true || all === "true") {
        // Used by Excel / PDF / Print export.
        // No pagination.

        [templates, totalCount] = await Promise.all([
          prisma.amigoWhatsappDynamicTemplate.findMany({
            where,
            select,
            orderBy: {
              [orderByField]: orderByDirection,
            },
          }),

          prisma.amigoWhatsappDynamicTemplate.count({
            where,
          }),
        ]);
      } else {
        const skip = (parsedPage - 1) * parsedLimit;

        [templates, totalCount] = await Promise.all([
          prisma.amigoWhatsappDynamicTemplate.findMany({
            where,
            select,
            skip,
            take: parsedLimit,
            orderBy: {
              [orderByField]: orderByDirection,
            },
          }),

          prisma.amigoWhatsappDynamicTemplate.count({
            where,
          }),
        ]);
      }

      // ------------------------------------------------------------
      // Add recipient count
      // ------------------------------------------------------------

      const formattedTemplates = templates.map((template) => {
        let recipientCount = 0;

        if (Array.isArray(template.recipients)) {
          recipientCount = template.recipients.length;
        }

        return {
          ...template,
          recipientCount,
        };
      });

      // ------------------------------------------------------------
      // Pagination
      // ------------------------------------------------------------

      const totalPages =
        all === true || all === "true"
          ? 1
          : Math.max(Math.ceil(totalCount / parsedLimit), 1);

      // ------------------------------------------------------------
      // Response
      // ------------------------------------------------------------

      return res.status(200).json({
        status: true,
        message: "WhatsApp dynamic templates fetched successfully.",
        data: {
          templates: formattedTemplates,

          pagination: {
            page: parsedPage,
            limit: parsedLimit,
            totalPages,
            totalCount,
          },
        },
      });
    } catch (error) {
      console.error("WhatsApp dynamic template list error:", error);

      return res.status(500).json({
        status: false,
        message:
          error?.message || "Unable to fetch WhatsApp dynamic templates.",
      });
    }
  },
);

router.post(
  "/notification-bulk/dynamic-templates/stop",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          status: false,
          message: "A valid WhatsApp template id is required.",
        });
      }

      // PENDING stops Meta approval polling; SENDING prevents any remaining
      // five-recipient delivery batches from being started.
      const result = await prisma.amigoWhatsappDynamicTemplate.updateMany({
        where: { id, status: { in: ["PENDING", "SENDING"] } },
        data: {
          status: "CANCELLED",
          rejectionReason: "Stopped by an administrator.",
          completedAt: new Date(),
        },
      });

      if (result.count === 0) {
        return res.status(409).json({
          status: false,
          message:
            "Only pending or sending WhatsApp templates can be stopped.",
        });
      }

      return res.json({
        status: true,
        message: "WhatsApp notification stopped. A message already with Meta may still be delivered.",
        data: { id, status: "CANCELLED" },
      });
    } catch (error) {
      console.error("Stop WhatsApp template failed:", error);
      return res.status(500).json({
        status: false,
        message: error.message || "Unable to stop WhatsApp notification.",
      });
    }
  },
);

router.post("/notification-bulk/scheduled/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      search = "",
      status = "",
      channel = "",
      page = 1,
      limit = 10,
    } = req.body || {};

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const skip = (pageNumber - 1) * limitNumber;

    const normalizedSearch = String(search || "")
      .trim()
      .toLowerCase();

    const where = {};

    if (status) {
      where.status = String(status).toUpperCase();
    }

    if (normalizedSearch) {
      where.OR = [
        {
          templateName: {
            contains: normalizedSearch,
            mode: "insensitive",
          },
        },
        {
          notificationType: {
            contains: normalizedSearch,
            mode: "insensitive",
          },
        },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.amigoScheduledNotification.findMany({
        where,
        orderBy: [{ scheduledAt: "desc" }, { id: "desc" }],
        skip,
        take: limitNumber,
      }),

      prisma.amigoScheduledNotification.count({
        where,
      }),
    ]);

    const filteredRows = channel
      ? rows.filter((row) => {
        const channels = Array.isArray(row.channels) ? row.channels : [];

        return channels.some(
          (item) =>
            String(item).toLowerCase() === String(channel).toLowerCase(),
        );
      })
      : rows;
    const scheduledNotifications = filteredRows.map(
      ({ attachmentData, ...row }) => ({
        ...row,
        hasAttachment: Boolean(attachmentData),
      }),
    );

    return res.json({
      status: true,
      data: {
        scheduledNotifications,
        pagination: {
          page: pageNumber,
          limit: limitNumber,
          total,
          totalPages: Math.ceil(total / limitNumber),
        },
      },
    });
  } catch (error) {
    console.error("Scheduled notification list failed:", error);

    return res.status(500).json({
      status: false,
      message: error.message || "Unable to load scheduled notifications.",
    });
  }
});

router.get(
  "/notification-bulk/scheduled/:id/attachment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          status: false,
          message: "A valid notification id is required.",
        });
      }

      const notification = await prisma.amigoScheduledNotification.findUnique({
        where: { id },
        select: {
          attachmentData: true,
          attachmentMime: true,
          status: true,
        },
      });

      if (
        !notification ||
        notification.status !== "PENDING" ||
        !notification.attachmentData
      ) {
        return res.status(404).json({
          status: false,
          message: "No editable notification image was found.",
        });
      }

      res.set("X-Content-Type-Options", "nosniff");
      return res
        .type(notification.attachmentMime || "application/octet-stream")
        .send(toStoredBuffer(notification.attachmentData));
    } catch (error) {
      console.error("Scheduled notification image fetch failed:", error);
      return res.status(500).json({
        status: false,
        message: error.message || "Unable to load notification image.",
      });
    }
  },
);

router.post(
  "/notification-bulk/scheduled/update",
  requireAdminAuth,
  multipleImageUpload,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          status: false,
          message: "A valid notification id is required.",
        });
      }

      const scheduledAt = toISTDatabaseDate(req.body?.scheduledAt);
      if (!scheduledAt) {
        return res.status(400).json({
          status: false,
          message: "Invalid scheduled time.",
        });
      }

      const minAllowed = new Date(
        getCurrentScheduleDate().getTime() + 2 * 60 * 1000,
      );
      if (scheduledAt <= minAllowed) {
        return res.status(400).json({
          status: false,
          message: "Scheduled time must be at least 2 minutes in the future.",
        });
      }

      const imageFile = getUploadedImage(req);
      const removeImage = String(req.body?.removeImage).toLowerCase() === "true";
      const data = {
        scheduledAt,
        title: String(req.body?.title ?? "").trim() || null,
        message: String(req.body?.message ?? "").trim() || null,
      };

      if (imageFile) {
        data.attachmentName = imageFile.originalname;
        data.attachmentData = imageFile.buffer;
        data.attachmentMime = imageFile.mimetype;
      } else if (removeImage) {
        data.attachmentName = null;
        data.attachmentData = null;
        data.attachmentMime = null;
      }

      const result = await prisma.amigoScheduledNotification.updateMany({
        where: { id, status: "PENDING" },
        data,
      });

      if (result.count === 0) {
        return res.status(409).json({
          status: false,
          message:
            "Only pending notifications can be edited. This one may already be sending or completed.",
        });
      }

      return res.json({
        status: true,
        message: "Scheduled notification updated successfully.",
      });
    } catch (error) {
      console.error("Scheduled notification update failed:", error);
      return res.status(500).json({
        status: false,
        message: error.message || "Unable to update scheduled notification.",
      });
    }
  },
);

router.post(
  "/notification-bulk/scheduled/reschedule",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          status: false,
          message: "A valid notification id is required.",
        });
      }

      const newScheduledAt = toISTDatabaseDate(req.body?.scheduledAt);
      if (!newScheduledAt) {
        return res.status(400).json({
          status: false,
          message: "Invalid scheduled time.",
        });
      }

      // 2 minute buffer so the every-minute cron can't pick it up mid-edit
      const minAllowed = new Date(
        getCurrentScheduleDate().getTime() + 2 * 60 * 1000,
      );
      if (newScheduledAt <= minAllowed) {
        return res.status(400).json({
          status: false,
          message: "Scheduled time must be at least 2 minutes in the future.",
        });
      }

      // Atomic: only succeeds if the row is still PENDING.
      // The cron claims rows with the same PENDING condition, so only one can win.
      const result = await prisma.amigoScheduledNotification.updateMany({
        where: { id, status: "PENDING" },
        data: { scheduledAt: newScheduledAt },
      });

      console.log("Scheduled result: ", result);

      if (result.count === 0) {
        return res.status(409).json({
          status: false,
          message:
            "Only pending notifications can be rescheduled. This one may already be sending or completed.",
        });
      }

      return res.json({
        status: true,
        message: "Schedule updated successfully.",
        data: { id, scheduledAt: newScheduledAt, status: "PENDING" },
      });
    } catch (error) {
      console.error("Reschedule notification failed:", error);
      return res.status(500).json({
        status: false,
        message: error.message || "Unable to reschedule notification.",
      });
    }
  },
);

// Cancelling a PENDING item prevents it from ever being claimed. Cancelling a
// SENDING item is cooperative: any provider call already in flight can finish,
// but the worker will not begin the next recipient batch or channel.
router.post(
  "/notification-bulk/scheduled/stop",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          status: false,
          message: "A valid notification id is required.",
        });
      }

      const result = await prisma.amigoScheduledNotification.updateMany({
        where: { id, status: { in: ["PENDING", "SENDING"] } },
        data: {
          status: "CANCELLED",
          errorMessage: "Stopped by an administrator.",
          // The worker already has a local copy when it is sending. Clearing
          // the database copy prevents a cancelled scheduled message leaking
          // into a later retry.
          attachmentData: null,
        },
      });

      if (result.count === 0) {
        return res.status(409).json({
          status: false,
          message:
            "Only pending or sending notifications can be stopped. This one may already be completed, failed, or cancelled.",
        });
      }

      return res.json({
        status: true,
        message: "Notification stopped. Any delivery already in progress may complete.",
        data: { id, status: "CANCELLED" },
      });
    } catch (error) {
      console.error("Stop notification failed:", error);
      return res.status(500).json({
        status: false,
        message: error.message || "Unable to stop notification.",
      });
    }
  },
);

router.post(
  "/notification-bulk/contacted-customers",
  requireAdminAuth,
  async (req, res) => {
    try {
      const search = String(req.body?.search || "").trim();

      const where = search
        ? {
          OR: [
            { fullname: { contains: search } },
            { email: { contains: search } },
            { phone: { contains: search } },
          ],
        }
        : {};

      const contacts = await prisma.amigoContactUs.findMany({
        where,
        orderBy: { id: "desc" },
      });

      const customers = contacts.map((contact) => ({
        id: contact.id,
        userId: contact.userId ?? null,
        fullName: contact.fullname || "",
        lastName: "",
        customerId: `CONTACT-${contact.id}`,
        phoneCode: contact.countryCode || "",
        phoneNumber: contact.phone || "",
        email: contact.email || "",
      }));

      return res.status(200).json({
        status: true,
        data: { customers },
      });
    } catch (error) {
      console.error("Contacted customers error:", error);

      return res.status(500).json({
        status: false,
        message: "Unable to fetch contacted customers",
      });
    }
  },
);

router.post(
  "/notification-bulk/subscribed-customers",
  requireAdminAuth,
  async (req, res) => {
    try {
      const search = String(req.body?.search || "").trim();

      const subscribers = await prisma.amigoSubscribersList.findMany({
        where: search
          ? {
            subscripMail: { contains: search },
          }
          : {},
        orderBy: { id: "desc" },
      });

      const customers = subscribers.map((subscriber) => ({
        id: subscriber.id,
        userId: null,
        fullName: subscriber.subscripMail,
        lastName: "",
        customerId: `SUB-${subscriber.id}`,
        phoneCode: "",
        phoneNumber: "",
        email: subscriber.subscripMail,
      }));

      return res.status(200).json({
        status: true,
        data: { customers },
      });
    } catch (error) {
      console.error("Subscribed customers error:", error);

      return res.status(500).json({
        status: false,
        message: "Unable to fetch subscribers",
      });
    }
  },
);

module.exports = router;