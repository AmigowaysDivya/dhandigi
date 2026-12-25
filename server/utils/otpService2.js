const nodemailer = require("nodemailer");
const { getApps, initializeApp, cert } = require("firebase-admin/app");
const { getMessaging } = require("firebase-admin/messaging");
const prisma = require("../prisma"); // adjust to your actual prisma client path
const fs = require("fs");
const path = require("path");
const OTP_LENGTH = 4;
const OTP_EXPIRY_MINUTES = 30;
const webpush = require("web-push");
const { buildBrandedEmail, buildEmailBody, buildOtpEmailBody, EMAIL_EYEBROWS } = require("./Emaildesign");
const crypto = require("crypto");
const MOBILE_MIN_LEN = 6;
const MOBILE_MAX_LEN = 16;

function normalizeMobile(mobile) {
  if (!mobile) return null;
  return String(mobile).replace(/\D/g, "");
}

const isValidMobileLen = (m) => Boolean(m) && m.length >= MOBILE_MIN_LEN && m.length <= MOBILE_MAX_LEN;

const TEMPLATE_CACHE_TTL_MS = 60 * 1000;
let templateCache = { data: null, branding: null, fetchedAt: 0 };

const APPLICATION_TYPES = {
  DIGIGOLD_ADMIN_PANEL: "digigold_admin_panel",
  CUSTOMER_APPLICATION: "customer_application",
  CUSTOMER_WEBSITE: "customer_website",
  COLLECTION_APPLICATION: "collection_application",
  STORE_APPLICATION: "store_application",
  MARKETING_APPLICATION: "marketing_application",
};

const purposeVariableMap = {
  new_sale_orders: ["NAME", "CUSTOMER_ID", "MOBILE_NUMBER", "ORDER_NO"],
  receipt_order: ["NAME", "ORDER_NO"],
  common_reports_pdf: ["NAME"],
  order_receipt: ["NAME"],
  notification_pdf: ["NAME"],
  admin_contact: ["NAME", "EMAIL", "MOBILE_NUMBER"],
  digigold_rate: [
    "USERNAME",
    "MCX_24KT",
    "MCX_22KT",
    "MCX_18KT",
    "MCX_FINE_SILVER",
    "MCX_STERLING_SILVER",
  ],
  // ── SIP notifications (added for upcoming reminder + paid push) ──
digigold_sip_upcoming_payment: [
  "NAME",
  "AMOUNT",
  "METAL",
  "NEXT_DUE_DATE",
  "DUE_DATE",
  "SIP_ID",
  "FREQUENCY",
],

digigold_sip_installment_paid: [
  "NAME",
  "AMOUNT",
  "METAL",
  "GRAMS",
  "ORDER_NO",
  "SIP_ID",
  "INSTALLMENT_NO",
  "NEXT_DUE_DATE",
],

// ── Chit notifications (added for upcoming reminder + paid push) ──
chit_upcoming_payment: [
  "NAME",
  "AMOUNT",
  "NEXT_DUE_DATE",
  "DUE_DATE",
  "PASSBOOK_NUMBER",
  "PLAN_NAME",
  "INSTALLMENT_NO",
  "TOTAL_INSTALMENTS",
],

chit_installment_paid: [
  "NAME",
  "AMOUNT",
  "GRAMS",
  "PASSBOOK_NUMBER",
  "PLAN_NAME",
  "INSTALLMENT_NO",
  "TOTAL_INSTALMENTS",
  "NEXT_DUE_DATE",
  "METAL",           // ← ADD: plan metal type, sent by sendChitPaymentNotification
  "TRANSACTION_ID",  // ← ADD: sent by sendChitPaymentNotification
  "RECEIPT_NO",      // ← ADD: sent by sendChitPaymentNotification
],
new_chit_order: [
  "NAME",
  "AMOUNT",
  "GRAMS",
  "PASSBOOK_NUMBER",
  "PLAN_NAME",
  "INSTALLMENT_NO",
  "TOTAL_INSTALMENTS",
  "NEXT_DUE_DATE",
  "METAL",
  "TRANSACTION_ID",
  "RECEIPT_NO",
],

  admin_save_gold_notify: [
    "ADMIN_USERNAME",
    "customer_name",
    "GOLD_OR_SILVER",
    "WEIGHT_GRAM",
    "AMOUNT_DETAILS",
    "ORDER_ID",
  ],

  // ── Payment failure notification ──
  payment_failed: [
    "NAME",
    "ORDER_NO",
    "AMOUNT",
    "TOTAL_AMOUNT",
    "METAL",
    "PAYMENT_STATUS",
  ],

  // ── Wallet bonus credited ──
  wallet_bonus_credited: [
    "CUSTOMER_NAME",
    "BONUS_LABEL",
    "BONUS_AMOUNT",
    "BONUS_BALANCE",
  ],
  reward_credited: ["REWARD_LABEL", "REWARD_AMOUNT", "REWARD_GRAMS", "REWARD_METAL", "WALLET_BALANCE"],
  reward_credited_metal: ["REWARD_LABEL", "REWARD_AMOUNT", "REWARD_GRAMS", "REWARD_METAL", "WALLET_BALANCE"],
 reward_credited_cash: ["REWARD_LABEL", "REWARD_AMOUNT", "WALLET_BALANCE"],
reward_credited_welcome: ["REWARD_LABEL", "REWARD_AMOUNT", "WALLET_BALANCE"],       // ← ADD
welcome_scratch_card_issued: ["CUSTOMER_NAME", "EXPIRY_DATE"],                       // ← ADD

  register_welcome: ["NAME", "MIN_AMOUNT", "REFERRAL_LINK"],
  welcome_bonus: ["NAME", "MIN_AMOUNT", "REFERRAL_LINK"],
  contest_notification: ["NAME", "CONTEST_TITLE", "MESSAGE", "START_DATE", "END_DATE"],
  contest_before_start: ["NAME", "CONTEST_TITLE", "MIN_AMOUNT", "START_DATE"],
  contest_on_start: ["NAME", "CONTEST_TITLE", "MIN_AMOUNT", "END_DATE"],
  contest_ongoing: ["NAME", "CONTEST_TITLE", "END_DATE"],
  contest_pending_spin: ["NAME", "CONTEST_TITLE", "END_DATE"],
  contest_winner_announced: ["NAME", "CONTEST_TITLE", "ANNOUNCEMENT_DATE"],
  contest_before_start_img: ["NAME", "CONTEST_TITLE", "MIN_AMOUNT", "START_DATE"],
  contest_on_start_img: ["NAME", "CONTEST_TITLE", "MIN_AMOUNT", "END_DATE"],
  contest_ongoing_img: ["NAME", "CONTEST_TITLE", "END_DATE"],
  contest_pending_spin_img: ["NAME", "CONTEST_TITLE", "END_DATE"],
  contest_winner_announced_img: ["NAME", "CONTEST_TITLE", "ANNOUNCEMENT_DATE"],
  registration_otp: ["OTP"],
  login_acknowledgement: ["name", "date_time", "device"],
  mpin_change_acknowledgement: ["name", "date_time"],
  new_digigold_quick_savings_order: [
    "customer_name",
    "ORDER_ID",
    "AMOUNT",
    "METAL",
    "PAYMENT_MODE",
    "TOTAL_GRAMS",
  ],
  digisilver_quick_savings_order: [
    "customer_name",
    "ORDER_ID",
    "AMOUNT",
    "GRAMS",
    "SILVER_RATE",
    "TOTAL_GRAMS",
  ],
  digigold_sip_order: [
    "customer_name",
    "SIP_ID",
    "ORDER_ID",
    "AMOUNT",
    "GRAMS",
    "GOLD_RATE",
    "NEXT_SIP_DATE",
    "TOTAL_GRAMS",
  ],
  digisilver_sip_order: [
    "customer_name",
    "SIP_ID",
    "ORDER_ID",
    "AMOUNT",
    "GRAMS",
    "SILVER_RATE",
    "TOTAL_GRAMS",
    "NEXT_SIP_DATE",
  ],
  app_buy_gold: [
    "CUSTOMER_NAME",
    "ORDER_ID",
    "GRAMS",
    "AMOUNT",
    "GOLD_RATE",
    "DATE_TIME",
    "TOTAL_GRAMS",
  ],
  app_buy_silver: [
    "CUSTOMER_NAME",
    "ORDER_ID",
    "GRAMS",
    "AMOUNT",
    "SILVER_RATE",
    "DATE_TIME",
    "TOTAL_GRAMS",
  ],
  admin_save_gold_notify: [
    "ADMIN_USERNAME",
    "customer_name",
    "GOLD_OR_SILVER",
    "WEIGHT_GRAM",
    "AMOUNT_DETAILS",
    "ORDER_ID",
  ],
};

const textTemplateVariableMap = {
  digigold_rate: [
    "MCX_24KT",
    "MCX_22KT",
    "MCX_18KT",
    "MCX_FINE_SILVER",
    "MCX_STERLING_SILVER",
  ],

  digigold_current_rate: [
    "MCX_24KT",
    "MCX_22KT",
    "MCX_18KT",
    "MCX_FINE_SILVER",
    "MCX_STERLING_SILVER",
  ],
  welcome_scratch_card_issued: ["CUSTOMER_NAME", "EXPIRY_DATE"],
};

const DEFAULT_APPLICATION_TYPE = APPLICATION_TYPES.CUSTOMER_APPLICATION;

function maskNotificationRecipient({ email, mobileNumber, countryCode, userId }) {
  if (email) {
    const [localPart, domain] = String(email).trim().split("@");
    if (localPart && domain) {
      return `${localPart.charAt(0)}***@${domain}`;
    }
  }

  if (mobileNumber) {
    const phoneNumber = formatNotificationPhoneNumber(
      mobileNumber,
      countryCode,
    );
    if (phoneNumber) {
      return `***${phoneNumber.slice(-4)}`;
    }
  }

  return userId ? `Customer #${userId}` : null;
}

function sanitizeNotificationApiResponse(apiResponse, recipientValue, maskedRecipient) {
  if (apiResponse === null || apiResponse === undefined) return null;

  let serialized =
    typeof apiResponse === "string"
      ? apiResponse
      : JSON.stringify(apiResponse);

  if (!recipientValue || !maskedRecipient) return serialized;

  const rawRecipient = String(recipientValue).trim();
  const sensitiveValues = [rawRecipient];
  const digits = rawRecipient.replace(/\D/g, "");
  if (digits && digits !== rawRecipient) sensitiveValues.push(digits);

  for (const sensitiveValue of sensitiveValues) {
    if (!sensitiveValue || sensitiveValue === maskedRecipient) continue;
    const escaped = sensitiveValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    serialized = serialized.replace(
      new RegExp(escaped, "gi"),
      maskedRecipient,
    );
  }

  return serialized;
}

async function createNotificationLog({
  channel,
  notificationType,
  userId = null,
  recipient = null,
  recipientValue = null,
  applicationType = DEFAULT_APPLICATION_TYPE,
  notificationContent = null,
  otp = null,
  source = null,
  notificationStatus,
  apiResponse = null,
}) {
  try {
    const sanitizedApiResponse = sanitizeNotificationApiResponse(
      apiResponse,
      recipientValue,
      recipient,
    );

    switch (String(channel).toLowerCase()) {
      case "sms":
        await prisma.amigoSmsNotificationLog.create({
          data: {
            notificationType: notificationType ? String(notificationType) : null,
            userId: userId ? Number(userId) : null,
            recipient: recipient ? String(recipient).slice(0, 255) : null,
            applicationType: applicationType || DEFAULT_APPLICATION_TYPE,
            notificationContent: notificationContent ? String(notificationContent) : null,
            source: source || null,
            notificationStatus: notificationStatus ? String(notificationStatus) : null,
            apiResponse: sanitizedApiResponse,
            otp: otp ? String(otp) : null,
          },
        });
        break;

      case "whatsapp":
        await prisma.amigoWhatsappNotificationLog.create({
          data: {
            notificationType: notificationType ? String(notificationType) : null,
            userId: userId ? Number(userId) : null,
            recipient: recipient ? String(recipient).slice(0, 255) : null,
            applicationType: applicationType || DEFAULT_APPLICATION_TYPE,
            notificationContent: notificationContent ? String(notificationContent) : null,
            source: source || null,
            notificationStatus: notificationStatus ? String(notificationStatus) : null,
            apiResponse: sanitizedApiResponse,
            otp: otp ? String(otp) : null,
            type: "DYNAMIC",
          },
        });
        break;

      case "email":
        await prisma.amigoEmailNotificationLog.create({
          data: {
            notificationType: notificationType ? String(notificationType) : null,
            userId: userId ? Number(userId) : null,
            recipient: recipient ? String(recipient).slice(0, 255) : null,
            applicationType: applicationType || DEFAULT_APPLICATION_TYPE,
            notificationContent: notificationContent ? String(notificationContent) : null,
            source: source || null,
            notificationStatus: notificationStatus ? String(notificationStatus) : null,
            apiResponse: sanitizedApiResponse,
            otp: otp ? String(otp) : null,
          },
        });
        break;

      case "push":
      case "mobilepush": {
        // Extract image from notificationContent if present
        let notificationImage = null;
        if (notificationContent) {
          try {
            const parsed =
              typeof notificationContent === "string"
                ? JSON.parse(notificationContent)
                : notificationContent;
            notificationImage =
              parsed?.imageUrl ||
              parsed?.image ||
              parsed?.imageurl ||
              parsed?.picture ||
              null;
          } catch {
            // not JSON, skip
          }
        }

        await prisma.amigoMobilePushNotificationLog.create({
          data: {
            notificationType: notificationType ? String(notificationType) : null,
            applicationType: applicationType || DEFAULT_APPLICATION_TYPE,
            notificationContent: notificationContent ? String(notificationContent) : null,
            source: source || null,
            notificationStatus: notificationStatus ? String(notificationStatus) : null,
            apiResponse: sanitizedApiResponse,
            ...(userId ? { user: { connect: { id: Number(userId) } } } : {}),
          },
        });
        break;
      }

      case "webpush":
        await prisma.amigoWebPushNotificationLog.create({
          data: {
            notificationType: notificationType ? String(notificationType) : null,
            userId: userId ? Number(userId) : null,
            recipient: recipient ? String(recipient).slice(0, 255) : null,
            applicationType: applicationType || DEFAULT_APPLICATION_TYPE,
            notificationContent: notificationContent ? String(notificationContent) : null,
            source: source || null,
            notificationStatus: notificationStatus ? String(notificationStatus) : null,
            apiResponse: sanitizedApiResponse,
          },
        });
        break;

      default:
        console.warn(`[Notification Log] unknown channel: ${channel}`);
    }
  } catch (error) {
    console.error(
      `[Notification Log] Failed to create ${channel} log: `,
      error.message,
    );
  }
}

async function fetchTemplates() {
  const now = Date.now();

  if (
    templateCache.data &&
    now - templateCache.fetchedAt < TEMPLATE_CACHE_TTL_MS
  ) {
    return templateCache.data;
  }

  const response = await fetch(
    "https://dhanbill.dhandigigold.com/api/?url=notification/template-status",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: process.env.NOTIFICATION_KEY }),
    },
  );

  if (!response.ok) {
    throw new Error(`Template API failed: ${response.status}`);
  }

  const result = await response.json();

  if (!result?.success) {
    throw new Error("Template API returned success: false");
  }

  templateCache = {
    data: result.data || {},
    branding: result.branding || {},
    fetchedAt: now,
  };

  // Resolve logo image filename to a full URL
  const logoImage = templateCache.branding?.header?.logoImage;
  if (logoImage && !templateCache.branding?.header?.logoImageUrl) {
    templateCache.branding.header.logoImageUrl =
      `https://dhanbill.dhandigigold.com/assets/images/notificationImages/${logoImage}`;
  }

  return templateCache.data;
}

async function getTemplateBranding() {
  await fetchTemplates();
  return templateCache.branding || {};
}

const CHANNEL_ALIASES = {
  PUSH: ["MOBILE_PUSH", "PUSH"],
  MOBILE_PUSH: ["MOBILE_PUSH", "PUSH"],
};

async function getTemplate(purpose, channel) {
  console.log("Entered get templates");
  const templates = await fetchTemplates();
  const purposeList = Array.isArray(purpose) ? purpose : [purpose];
  const channelNames =
    String(channel).toUpperCase() === "PUSH"
      ? ["PUSH", "MOBILE_PUSH"]
      : String(channel).toUpperCase() === "MOBILE_PUSH"
        ? ["MOBILE_PUSH", "PUSH"]
        : [channel];
  console.log("Email purposeList: ", purposeList);

  for (const p of purposeList) {
    for (const channelName of channelNames) {
      const template = templates?.[p]?.[channelName];
      console.log("For templete: ", template);
      if (template) return template;
    }
  }

  throw new Error(
    `No ${channel} template configured for purpose(s) "${purposeList.join(", ")}"`,
  );
}

function renderTemplate(str, values = {}, variableMapping = {}) {
  if (!str) return str;

  return String(str).replace(
    /\{\{\s*([^{}]+?)\s*\}\}|\{\s*([^{}]+?)\s*\}/g,
    (match, doubleKey, singleKey) => {
      const key = String(doubleKey || singleKey).trim();

      const mappedKey =
        variableMapping[key] || variableMapping[key.toUpperCase()] || key;

      const normalizedKey = String(mappedKey).toUpperCase();

      const actualKey = Object.keys(values).find(
        (valueKey) => valueKey.toUpperCase() === normalizedKey,
      );

      return actualKey !== undefined ? String(values[actualKey]) : match;
    },
  );
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function getTemplateVariableMapping(template, purpose) {
  const variables = Array.isArray(template?.variables)
    ? template.variables
    : [];

  const mapping = {};
  const defaultKeys = textTemplateVariableMap[purpose] || [
    "NAME",
    "CUSTOMER_ID",
    "MOBILE_NUMBER",
    "PASSBOOK_NUMBER",
  ];

  variables.forEach((variable, index) => {
    if (/^\d+$/.test(String(variable)) && defaultKeys[index]) {
      mapping[String(variable)] = defaultKeys[index];
    }
  });

  return mapping;
}

function inferWhatsAppVariableKey(template, variable, fallbackKey) {
  const variableNumber = String(variable || "").trim();
  if (!/^\d+$/.test(variableNumber)) return variableNumber;

  const templateText = `${template?.subject || ""} ${template?.message || ""}`;
  const placeholders = [...templateText.matchAll(/\{\{(\d+)\}\}|\{(\d+)\}/g)];
  const matchingPlaceholders = placeholders.filter(
    (match) => (match[1] || match[2]) === variableNumber,
  );
  const keyByContext = [
    [/message|body|content|text/, "MESSAGE"],
    [/e[\s-]?mail|mail address/, "EMAIL"],
    [/mobile|phone|contact number|whatsapp number/, "MOBILE_NUMBER"],
    [/customer.{0,12}id|\bcustomer id\b/, "CUSTOMER_ID"],
    [/order.{0,12}(number|no\.?|id)/, "ORDER_NO"],
    [/full name|customer name|\bname\b/, "NAME"],
  ];

  for (const placeholder of matchingPlaceholders) {
    const previousPlaceholder = [...placeholders]
      .reverse()
      .find((candidate) => candidate.index < placeholder.index);
    const segmentStart = previousPlaceholder
      ? previousPlaceholder.index + previousPlaceholder[0].length
      : 0;
    const precedingLabel = templateText.slice(segmentStart, placeholder.index);
    for (const [pattern, key] of keyByContext) {
      if (pattern.test(precedingLabel)) return key;
    }
  }
  return fallbackKey || variableNumber;
}

function getWhatsAppVariableKeys(template, purpose) {
  const variables = Array.isArray(template?.variables)
    ? template.variables
    : [];
  const purposeFallback = purposeVariableMap[purpose] || [];
  const templateText = `${template?.subject || ""} ${template?.message || ""}`;
  const placeholderCount = new Set(
    [...templateText.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]),
  ).size;
  if (!variables.length || placeholderCount > variables.length)
    return purposeFallback;
  return variables.map((variable, index) =>
    inferWhatsAppVariableKey(template, variable, purposeFallback[index]),
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function generateOtp() {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH) - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}

const DEFAULT_COUNTRY_CODE = "91";

function formatNotificationPhoneNumber(
  value,
  countryCode = DEFAULT_COUNTRY_CODE,
) {
  const digits = String(value || "").replace(/\D/g, "");
  const cc = String(countryCode || DEFAULT_COUNTRY_CODE).replace(/\D/g, ""); // "+91" -> "91"

  if (!digits) return digits;

  // Number already carries the country code (e.g. 919876543210)
  if (cc === "91" && digits.startsWith("91") && digits.length > 10) {
    return digits;
  }

  // Strip a leading trunk "0" and prefix the code
  return `${cc}${digits.replace(/^0+/, "")}`;
}

// ---------------------------------------------------------------------------
// Test account notification restrictions
// ---------------------------------------------------------------------------

async function getActiveTestAccount(userId) {
  if (!userId || !Number.isInteger(Number(userId))) {
    return null;
  }

  return prisma.amigoTestAccount.findFirst({
    where: {
      userId: Number(userId),
      isActive: true,
    },
    select: {
      id: true,
      userId: true,
      isActive: true,
      sms: true,
      email: true,
      whatsapp: true,
      mobilePush: true,
      webPush: true,
    },
  });
}

function isTestAccountChannelAllowed(testAccount, channel) {
  if (!testAccount) return true;

  const channelFlags = {
    sms: "sms",
    whatsapp: "whatsapp",
    email: "email",
    mobilepush: "mobilePush",
    "mobile-push": "mobilePush",
    webpush: "webPush",
    "web-push": "webPush",
  };

  const flag = channelFlags[String(channel).toLowerCase()];

  // Leave unrelated channels unchanged.
  if (!flag) return true;

  return testAccount[flag] === true;
}

async function notificationRestriction() {
  const apiKey = process.env.NOTIFICATION_KEY;

  console.log(
    "notification status:",
    apiKey ? "API key available" : "API key missing",
  );

  const response = await fetch(
    "https://dhanbill.dhandigigold.com/api/?url=notification/channel-status",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey }),
    },
  );

  if (!response.ok) {
    throw new Error(`Notification API failed: ${response.status}`);
  }

  const result = await response.json();
  console.log("notification result:", result);
  return result;
}

function getAllowedChannels({
  notificationStatus,
  purpose,
  recipientType = "customer",
}) {
  const globalChannels = notificationStatus?.data || {};
  const automationList =
    globalChannels.automationNotifications?.[recipientType] || [];

  const normalizedPurpose = String(purpose || "")
    .trim()
    .toLowerCase();

  const automation = automationList.find(
    (item) =>
      String(item.key || "").trim().toLowerCase() ===
      normalizedPurpose ||
      String(item.name || "").trim().toLowerCase() ===
      normalizedPurpose
  );

  if (!automation) {
    return {
      enabled: false,
      channels: {},
      recipients: [],
      reason: `No automation notification configured for "${purpose}" for ${recipientType}`,
    };
  }

  if (automation.enabled !== true) {
    return {
      enabled: false,
      channels: {},
      recipients: [],
      reason: `Notification "${purpose}" is disabled for ${recipientType}`,
    };
  }

  const channelMap = {
    sms: "sms",
    whatsapp: "whatsapp",
    email: "email",
    "mobile-push": "mobilePush",
    mobilepush: "mobilePush",
    "web-push": "webPush",
    webpush: "webPush",
  };

  const configuredChannels = automation.channels || {};
  const channelEntries = Array.isArray(configuredChannels)
    ? configuredChannels.map((channel) => [channel, null])
    : typeof configuredChannels === "object"
      ? Object.entries(configuredChannels)
      : [];

  const allowedChannels = {};

  for (const [channelName, templateName] of channelEntries) {
    const channel = channelMap[
      String(channelName).trim().toLowerCase()
    ];

    if (!channel) continue;

    if (!globalChannels[channel]) continue;

    // New response: preserve the configured template key/name.
    // Old array response: keep null for backward compatibility.
    allowedChannels[channel] = templateName;
  }

  return {
    enabled: true,
    channels: allowedChannels,
    recipients: Array.isArray(automation.recipients) ? automation.recipients : [],
    reason: null,
  };
}


async function issueOtp({ phone_number, purpose }) {
  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  console.log(`[OTP] ${phone_number} -> ${otp} (${purpose})`);

  return { otp, expiresAt };
}

async function sendSMS({
  mobileNumber,
  countryCode = DEFAULT_COUNTRY_CODE,
  purpose,
  values,
  otp = null,
  userId = null,
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  templateOverride = null,
  notification_type = null,
}) {
  const maskedRecipient = maskNotificationRecipient({
    mobileNumber,
    countryCode,
    userId,
  });
  console.log("sendSMS entered");
  console.log("sendSMS mobile: ", mobileNumber);
  console.log("sendSMS purpose: ", purpose);
  console.log("sendSMS values: ", values);
  if (!mobileNumber) {
    await createNotificationLog({
      channel: "sms",
      notificationType: notification_type ?? purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "Mobile number is required" },
    });
    throw new Error("Mobile number is required");
  }

  let smsCredential;
  try {
    smsCredential = await prisma.amigoSmsGatewaySettings.findFirst();
  } catch (error) {
    await createNotificationLog({
      channel: "sms",
      notificationType: notification_type ?? purpose,
      userId,
      recipient: maskedRecipient,
      applicationType,
      notificationContent: JSON.stringify({ values }),
      otp,
      source,
      notificationStatus: "failed",
      apiResponse: { error: error.message },
    });
    throw error;
  }
  console.log("Sms credential: ", smsCredential);
  if (!smsCredential) {
    await createNotificationLog({
      channel: "sms",
      notificationType: notification_type ?? purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "SMS gateway settings not found" },
    });
    throw new Error("SMS gateway settings not found");
  }

  const {
    smsSenderUserName,
    smsSenderPassword,
    smsSenderId,
    dltTemplateId,
    apiUrl,
  } = smsCredential;

  if (!smsSenderUserName || !smsSenderId) {
    await createNotificationLog({
      channel: "sms",
      notificationType: notification_type ?? purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "SMS gateway credentials are incomplete" },
    });
    throw new Error("SMS gateway credentials are incomplete");
  }

  if (!apiUrl) {
    await createNotificationLog({
      channel: "sms",
      notificationType: notification_type ?? purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "SMS gateway API URL is missing" },
    });
    throw new Error("SMS gateway API URL is missing");
  }

  let smsMessage = null;
  let data = null;

  try {
    const template = templateOverride || (await getTemplate(purpose, "SMS"));
    console.log("sendSMS template: ", template);
    smsMessage = renderTemplate(template.message, values);
    console.log("sendSMS smsMessage: ", smsMessage);

    const params = new URLSearchParams({
      user: smsSenderUserName,
      password: smsSenderPassword,
      senderid: smsSenderId,
      channel: "Trans",
      DCS: "0",
      flashsms: "0",
      number: formatNotificationPhoneNumber(mobileNumber, countryCode),
      text: smsMessage,
      route: "4",
      dlttemplateid: dltTemplateId,
    });

    const response = await fetch(`${apiUrl}?${params.toString()}`, {
      method: "GET",
    });
    data = await response.json();
    console.log("SMS API response:", data);
  } catch (error) {
    console.error("Failed to send SMS notification:", error.message);
    await createNotificationLog({
      channel: "sms",
      notificationType:
        notification_type !== null ? notification_type : purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      notificationContent: smsMessage || JSON.stringify({ values }),
      otp,
      source,
      notificationStatus: "failed",
      apiResponse: {
        error: error.message,
      },
    });

    throw error;
  }

  const isSuccess = data?.ErrorCode === "000";
  const statusMessage =
    data?.ErrorMessage || (isSuccess ? "SMS sent sucessfully" : "SMS failed");

  await createNotificationLog({
    channel: "sms",
    notificationType: notification_type !== null ? notification_type : purpose,
    userId,
    recipient: maskedRecipient,
    recipientValue: mobileNumber,
    applicationType,
    notificationContent: smsMessage,
    otp,
    source,
    notificationStatus: isSuccess ? "success" : "failed",
    apiResponse: data,
  });

  if (!isSuccess) {
    throw new Error(`SMS API Error: ${statusMessage}`);
  }

  return {
    success: true,
    message: statusMessage,
    jobId: data.MessageData,
    apiResponse: data,
  };
}

async function generateShortLivedToken({ accessToken, appId, appSecret }) {
  if (!accessToken || !appId || !appSecret) {
    throw new Error("Access token, App ID and App Secret are required");
  }

  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: accessToken,
  });

  const response = await fetch(
    `https://graph.facebook.com/v20.0/oauth/access_token?${params.toString()}`,
    { method: "GET" },
  );
  const data = await response.json();
  console.log("Long-lived token response:", data);

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Failed to generate long-lived access token",
    );
  }

  return data;
}

async function uploadMediaToWhatsApp({
  phoneNumberId,
  accessToken,
  pdfBuffer,
  filename,
}) {
  const formData = new FormData();
  formData.append(
    "file",
    new Blob([pdfBuffer], { type: "application/pdf" }),
    filename,
  );
  formData.append("messaging_product", "whatsapp");
  formData.append("type", "application/pdf");

  const response = await fetch(
    `https://graph.facebook.com/v20.0/${phoneNumberId}/media`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    },
  );

  const data = await response.json();
  if (!response.ok || !data.id) {
    throw new Error(data?.error?.message || "WhatsApp media upload failed");
  }
  return data.id;
}

async function uploadImageToWhatsApp({
  phoneNumberId,
  accessToken,
  imageBuffer,
  filename,
  mimeType,
}) {
  const formData = new FormData();
  formData.append(
    "file",
    new Blob([imageBuffer], { type: mimeType }),
    filename,
  );
  formData.append("messaging_product", "whatsapp");
  formData.append("type", mimeType);
  const response = await fetch(
    `https://graph.facebook.com/v20.0/${phoneNumberId}/media`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    },
  );
  const data = await response.json();
  if (!response.ok || !data.id) {
    throw new Error(data?.error?.message || "WhatsApp image upload failed");
  }
  return data.id;
}

async function getMetaWhatsAppTemplate({
  businessAccountId,
  accessToken,
  templateName,
}) {
  const url =
    `https://graph.facebook.com/v20.0/${businessAccountId}/message_templates` +
    `?name=${encodeURIComponent(templateName)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json();

  console.log("Meta template response:", JSON.stringify(data, null, 2));

  if (!response.ok || data?.error) {
    throw new Error(
      data?.error?.message ||
      `Failed to fetch WhatsApp template "${templateName}" from Meta`,
    );
  }

  return data?.data?.find((item) => item.name === templateName) || null;
}

function getWhatsAppTemplateHeader(template) {
  const components = Array.isArray(template?.components)
    ? template.components
    : [];

  const header = components.find((component) => component.type === "HEADER");

  if (!header) {
    return null;
  }

  return {
    type: String(header.format || "").toUpperCase(),
    example: header.example || null,
  };
}

function getMetaBodyParamCount(metaTemplate) {
  const components = Array.isArray(metaTemplate?.components)
    ? metaTemplate.components
    : [];
  const body = components.find((c) => c.type === "BODY");
  const numbers = [...String(body?.text || "").matchAll(/\{\{(\d+)\}\}/g)].map(
    (m) => m[1],
  );
  return new Set(numbers).size;
}

async function sendWhatsApp({
  mobileNumber,
  countryCode = DEFAULT_COUNTRY_CODE,
  purpose,
  values,
  otp = null,
  userId = null,
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  invoicePdf = null,
  headerImage = null,
  templateOverride = null,
}) {
  console.log("Entered sendWhatsapp notification");
  const maskedRecipient = maskNotificationRecipient({
    mobileNumber,
    countryCode,
    userId,
  });
  if (!mobileNumber) {
    await createNotificationLog({
      channel: "whatsapp",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "Mobile number is required" },
    });
    throw new Error("Mobile number is required");
  }

  let whatsappCredential;
  try {
    whatsappCredential = await prisma.amigoWhatsappSettings.findFirst();
  } catch (error) {
    await createNotificationLog({
      channel: "whatsapp",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      applicationType,
      notificationContent: JSON.stringify({ values }),
      otp,
      source,
      notificationStatus: "failed",
      apiResponse: { error: error.message },
    });
    throw error;
  }
  console.log("Whatsapp credential: ", whatsappCredential);
  if (!whatsappCredential) {
    await createNotificationLog({
      channel: "whatsapp",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "WhatsApp gateway settings not found" },
    });
    throw new Error("WhatsApp gateway settings not found");
  }

  const {
    fbAccessToken,
    whatsappPhonenumberId,
    whatsappBusinessAccountId,
    whatsappAppId,
    appSecret,
    businessPortfolioId,
  } = whatsappCredential;

  if (
    !fbAccessToken ||
    !whatsappPhonenumberId ||
    !whatsappBusinessAccountId ||
    !whatsappAppId ||
    !appSecret ||
    !businessPortfolioId
  ) {
    await createNotificationLog({
      channel: "whatsapp",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "WhatsApp gateway credentials are incomplete" },
    });
    throw new Error("WhatsApp gateway credentials are incomplete");
  }

  let message = null;
  let data = null;
  let response = null;

  try {
    const template =
      templateOverride || (await getTemplate(purpose, "WHATSAPP"));
    console.log("Whatsapp templte: ", template);
    console.log("Whatsapp Template Name: ", template.whatsappTemplateName);
    if (!template) {
      throw new Error(`WhatsApp template not found for purpose "${purpose}"`);
    }

    if (!template.whatsappTemplateName) {
      throw new Error(
        `No approved WhatsApp template name set for purpose "${purpose}"`,
      );
    }

    const { access_token } = await generateShortLivedToken({
      accessToken: fbAccessToken,
      appId: whatsappAppId,
      appSecret,
    });

    console.log("Access token: ", access_token);

    const metaTemplate = await getMetaWhatsAppTemplate({
      businessAccountId: whatsappBusinessAccountId,
      accessToken: access_token,
      templateName: template.whatsappTemplateName,
    });

    if (!metaTemplate) {
      throw new Error(
        `WhatsApp template "${template.whatsappTemplateName}" was not found in Meta.`,
      );
    }
    if (String(metaTemplate.status || "").toUpperCase() !== "APPROVED") {
      throw new Error(
        `WhatsApp template "${template.whatsappTemplateName}" is not approved in Meta.`,
      );
    }

    console.log(
      "Meta WhatsApp template:",
      JSON.stringify(metaTemplate, null, 2),
    );

    const headerInfo = getWhatsAppTemplateHeader(metaTemplate);

    console.log("WhatsApp template header:", headerInfo);

    const variableNames = template.variables || [];

    let mappedKeys = getWhatsAppVariableKeys(template, purpose);

    const expectedParamCount = getMetaBodyParamCount(metaTemplate);
    if (otp && expectedParamCount === 1) {
  mappedKeys = ["OTP"];
}
    if (expectedParamCount > mappedKeys.length) {
      const fallbackKeys = purposeVariableMap[purpose] || [];
      if (fallbackKeys.length < expectedParamCount) {
        throw new Error(
          `WhatsApp template "${template.whatsappTemplateName}" expects ${expectedParamCount} parameters, but only ${fallbackKeys.length} are configured for purpose "${purpose}".`,
        );
      }
      mappedKeys = fallbackKeys.slice(0, expectedParamCount);
    } else if (expectedParamCount < mappedKeys.length) {
      mappedKeys = mappedKeys.slice(0, expectedParamCount);
    }

    console.log("whatsapp variable: ", variableNames);
    console.log("whatsapp mapped keys: ", mappedKeys);

    const getValue = (key) => {
      if (!values || key === undefined || key === null) return undefined;
      if (values[key] !== undefined) return values[key];
      return values[String(key).toUpperCase()];
    };

    const metaBody = (metaTemplate.components || []).find(
      (c) => c.type === "BODY",
    );
    const isNamed =
      String(metaTemplate.parameter_format || "").toUpperCase() === "NAMED";
    const namedList = metaBody?.example?.body_text_named_params || [];

    if (isNamed && namedList.length) {
      const metaKeys = namedList.map((p) => p.param_name);
      const missing = metaKeys.filter(
        (k) =>
          !mappedKeys
            .map(String)
            .map((x) => x.toLowerCase())
            .includes(k.toLowerCase()),
      );
      if (missing.length || metaKeys.length !== mappedKeys.length) {
        console.warn(
          `Template "${template.whatsappTemplateName}" mismatch. Meta expects [${metaKeys}] but admin sends [${mappedKeys}]`,
        );
      }
      mappedKeys = metaKeys; // send exactly what Meta expects
    }

    const bodyParameters = mappedKeys.map((key, index) => {
      const value = getValue(key);

      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        throw new Error(
          `WhatsApp template "${template.whatsappTemplateName}" parameter {{${index + 1}}} is missing. Expected value key: ${key}`,
        );
      }

      const param = { type: "text", text: String(value) };

      if (isNamed) {
        param.parameter_name = String(
          namedList[index]?.param_name || key,
        ).toLowerCase();
      }

      return param;
    });

    console.log("whatsapp body parameters: ", bodyParameters);

    const components = [];

    if (bodyParameters.length > 0) {
      components.push({ type: "body", parameters: bodyParameters });
    }

    const metaButtons =
      (metaTemplate.components || []).find((c) => c.type === "BUTTONS")
        ?.buttons || [];

    metaButtons.forEach((btn, i) => {
      if (btn.type === "URL" && /\{\{1\}\}/.test(btn.url || "")) {
        const buttonSuffixKey =
          i === 0 ? "BUTTON_SUFFIX" : `BUTTON_SUFFIX_${i + 1}`;
        const suffix =
          values?.[buttonSuffixKey] ??
          values?.BUTTON_SUFFIX ??
          values?.OTP;
        if (!suffix) {
          throw new Error(
            `Template "${template.whatsappTemplateName}" needs a URL button parameter (${buttonSuffixKey}).`,
          );
        }
        components.push({
          type: "button",
          sub_type: "url",
          index: String(i),
          parameters: [{ type: "text", text: String(suffix) }],
        });
      }
    });

    if (invoicePdf) {
      if (headerInfo?.type === "DOCUMENT") {
        console.log(
          `Template "${template.whatsappTemplateName}" supports DOCUMENT header.`,
        );

        const mediaId = await uploadMediaToWhatsApp({
          phoneNumberId: whatsappPhonenumberId,
          accessToken: access_token,
          pdfBuffer: invoicePdf,
          filename: `Invoice-${values?.ORDER_NO || "Invoice"}.pdf`,
        });

        components.push({
          type: "header",
          parameters: [
            {
              type: "document",
              document: {
                id: mediaId,
                filename: `Invoice-${values?.ORDER_NO || "Invoice"}.pdf`,
              },
            },
          ],
        });
      } else {
        console.log(
          `Template "${template.whatsappTemplateName}" does not support DOCUMENT header. PDF will not be attached.`,
        );
      }
    }

    if (headerInfo?.type === "IMAGE") {
      if (!headerImage?.buffer) {
        throw new Error(
          "This approved template requires a JPG or PNG header image.",
        );
      }
      const mediaId = await uploadImageToWhatsApp({
        phoneNumberId: whatsappPhonenumberId,
        accessToken: access_token,
        imageBuffer: headerImage.buffer,
        filename: headerImage.originalname || "notification-header",
        mimeType: headerImage.mimetype,
      });
      components.push({
        type: "header",
        parameters: [{ type: "image", image: { id: mediaId } }],
      });
    }

    const templatePayload = {
      name: template.whatsappTemplateName,
      language: {
        code: metaTemplate.language || template.language || "en",
      },
    };

    if (components.length > 0) {
      templatePayload.components = components;
    }

    message = {
      messaging_product: "whatsapp",
      to: formatNotificationPhoneNumber(mobileNumber, countryCode),
      type: "template",
      template: templatePayload,
    };

 console.log("[WhatsApp] access_token:", access_token);
console.log("[WhatsApp] phoneNumberId:", whatsappPhonenumberId);
console.log("[WhatsApp] message payload:", JSON.stringify(message, null, 2));

response = await fetch(
  `https://graph.facebook.com/v20.0/${whatsappPhonenumberId}/messages`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${access_token}`,
    },
    body: JSON.stringify(message),
  },
);

data = await response.json();

console.log("[WhatsApp] response status:", response.status);
console.log("[WhatsApp] API response:", JSON.stringify(data, null, 2));

    if (!response.ok || data?.error) {
      console.error(
        `[WHATSAPP ERROR] to=${message.to} code=${data?.error?.code} subcode=${data?.error?.error_subcode} message=${data?.error?.message} type=${data?.error?.type}`,
      );
      if (data?.error?.error_data?.details) {
        console.error(
          `[WHATSAPP ERROR DETAILS] ${data.error.error_data.details}`,
        );
      }
    }
  } catch (error) {
    console.error("Whatsapp request Failed (exception): ", error.message);
    await createNotificationLog({
      channel: "whatsapp",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: mobileNumber,
      applicationType,
      notificationContent: message
        ? JSON.stringify({ ...message, to: maskedRecipient })
        : JSON.stringify({ values }),
      otp,
      source,
      notificationStatus: "failed",
      apiResponse: {
        error: error.message,
      },
    });

    throw error;
  }

  const isSuccess = Boolean(response.ok && data?.messages?.[0]?.id);
  const statusMessage = isSuccess
    ? "Whatsapp message sent successfully"
    : data?.error?.message || "Whatsapp message failed";

  await createNotificationLog({
    channel: "whatsapp",
    notificationType: purpose,
    userId,
    recipient: maskedRecipient,
    recipientValue: mobileNumber,
    applicationType,
    notificationContent: JSON.stringify({
      ...message,
      to: maskedRecipient,
    }),
    otp,
    source,
    notificationStatus: isSuccess ? "success" : "failed",
    apiResponse: data,
  });

  if (!isSuccess) {
    throw new Error(statusMessage);
  }

  return {
    success: true,
    message: statusMessage,
    data,
  };
}

async function sendAdminWhatsAppNotification({
  purpose,
  values = {},
  source = null,
  invoicePdf = null,
  templateOverride = null,
}) {
  console.log("Entered sendAdminWhatsAppNotification");

  try {
    const adminConfig = await prisma.amigoAdminWhatsappNotification.findFirst({
      orderBy: { id: "desc" },
    });

    if (!adminConfig) {
      return {
        success: false,
        statusCode: 404,
        message: "Admin WhatsApp notification settings not found.",
      };
    }

    const adminNumbers = Array.isArray(adminConfig.whatsappNotifyNumber)
      ? adminConfig.whatsappNotifyNumber
      : [];

    if (adminNumbers.length === 0) {
      return {
        success: false,
        statusCode: 404,
        message: "No admin WhatsApp numbers configured.",
      };
    }

    console.log("Admin WhatsApp numbers:", adminNumbers);

    const results = [];
    const errors = [];

    for (const number of adminNumbers) {
      const cleanNumber = normalizeMobile(number);

      if (!isValidMobileLen(cleanNumber)) {
        errors.push({
          method: "admin_whatsapp",
          mobileNumber: number,
          error: "Invalid admin WhatsApp number",
        });

        continue;
      }

      try {
        await sendWhatsApp({
          mobileNumber: cleanNumber,
          purpose,
          values,
          userId: null,
          applicationType: APPLICATION_TYPES.DIGIGOLD_ADMIN_PANEL,
          source,
          invoicePdf,
          templateOverride
        });

        results.push({
          mobileNumber: cleanNumber,
          success: true,
        });
      } catch (error) {
        console.error(
          `Admin WhatsApp failed for ${cleanNumber}:`,
          error.message,
        );

        errors.push({
          method: "admin_whatsapp",
          mobileNumber: cleanNumber,
          error: error.message,
        });
      }
    }

    return {
      success: results.length > 0,
      statusCode: results.length > 0 ? 200 : 502,
      message:
        results.length > 0
          ? "Admin WhatsApp notification sent successfully."
          : "Failed to send admin WhatsApp notification.",
      deliveryMethod: results.length > 0 ? ["admin_notification"] : [],
      sentTo: results.map((item) => item.mobileNumber),
      deliveryErrors: errors.length > 0 ? errors : undefined,
    };
  } catch (error) {
    console.error("Admin WhatsApp notification error:", error.message);

    return {
      success: false,
      statusCode: 500,
      message: "Failed to send admin WhatsApp notification.",
      error: error.message,
    };
  }
}

async function getMailTransporter() {
  const settings = await prisma.amigoEmailSettings.findFirst({
    orderBy: { id: "desc" },
  });
  if (!settings) throw new Error("Email settings not found");

  const transporter = nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort),
    secure: Number(settings.smtpPort) === 465,
    auth: { user: settings.smtpUname, pass: settings.smtpPassword },
  });

  return {
    transporter,
    fromName: settings.fromName,
    fromEmail: settings.fromEmail,
  };
}

function normalizeEmailHtml(content) {
  if (!content) return "";

  let html = String(content).trim();

  // Remove Markdown code fences, if present
  html = html.replace(/^```(?:html)?\s*/i, "");
  html = html.replace(/\s*```$/, "");

  // Remove the wrapper added by the template editor
  html = html.replace(/^\s*<pre><code>([\s\S]*)<\/code><\/pre>\s*$/i, "$1");

  // Decode escaped HTML entities
  html = html
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&");

  return html;
}

// function buildBrandedEmail(bodyHtml, branding) {
//   const header = branding?.header || {};
//   const footer = branding?.footer || {};
//   const signature = branding?.signature || {};

//   // Escape dynamic branding values before inserting into HTML.
//   const escapeHtml = (value) =>
//     String(value ?? "").replace(
//       /[&<>"']/g,
//       (char) =>
//         ({
//           "&": "&amp;",
//           "<": "&lt;",
//           ">": "&gt;",
//           '"': "&quot;",
//           "'": "&#39;",
//         })[char],
//     );

//   const headerCompany = escapeHtml(header.companyName);
//   const tagline = escapeHtml(header.tagline);
//   const headerPhone = escapeHtml(header.phone);
//   const headerEmail = escapeHtml(header.email);
//   const headerWebsite = escapeHtml(header.website);
//   const logoText = escapeHtml(header.logoText || "AD");

//   const footerCompany = escapeHtml(footer.companyName);
//   const address1 = escapeHtml(footer.addressLine1);
//   const address2 = escapeHtml(footer.addressLine2);
//   const footerEmail = escapeHtml(footer.email);
//   const footerPhone = escapeHtml(footer.phone);
//   const footerWebsite = escapeHtml(footer.website);
//   const copyright = escapeHtml(footer.copyrightText);

//   const signatureName = escapeHtml(signature.name);
//   const signatureDesignation = escapeHtml(signature.designation);
//   const signatureCompany = escapeHtml(signature.companyName);
//   const signatureEmail = escapeHtml(signature.email);
//   const signaturePhone = escapeHtml(signature.phone);
//   const signatureWebsite = escapeHtml(signature.website);

//   const headerContacts = [headerPhone, headerEmail, headerWebsite].filter(
//     Boolean,
//   );

//   const signatureContacts = [
//     signatureEmail ? `Email: ${signatureEmail}` : "",
//     signaturePhone ? `Phone: ${signaturePhone}` : "",
//     signatureWebsite ? `Website: ${signatureWebsite}` : "",
//   ].filter(Boolean);

//   const hasSignature = [
//     signatureName,
//     signatureDesignation,
//     signatureCompany,
//     ...signatureContacts,
//   ].some(Boolean);

//   return `
// <!DOCTYPE html>
// <html lang="en">
// <head>
//   <meta charset="UTF-8">
//   <meta name="viewport" content="width=device-width, initial-scale=1.0">
//   <meta name="color-scheme" content="light">
//   <title>${headerCompany || "Dhan Gold and Silver"}</title>
// </head>

// <body style="margin:0;padding:0;background-color:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">

//   <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
//     style="width:100%;background-color:#f3f6f4;">
//     <tr>
//       <td align="center" style="padding:32px 12px;">

//         <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"
//           style="width:100%;max-width:600px;background:#ffffff;border-collapse:separate;border-spacing:0;">

//           <!-- HEADER -->
//           <tr>
//             <td align="center" style="background:#055c34;padding:30px 24px 26px;">

//               <table role="presentation" cellspacing="0" cellpadding="0" border="0">
//                 <tr>
//                   <td align="center" valign="middle"
//                     style="width:48px;height:48px;background:#ffffff;border-radius:12px;color:#087443;font-size:17px;font-weight:bold;">
//                     ${logoText}
//                   </td>
//                 </tr>
//               </table>

//               <h1 style="margin:16px 0 6px;color:#ffffff;font-size:26px;line-height:34px;font-weight:700;">
//                 ${headerCompany || "Dhan Gold and Silver"}
//               </h1>

//               ${
//                 tagline
//                   ? `<p style="margin:0;color:#dcfce7;font-size:13px;line-height:21px;">${tagline}</p>`
//                   : ""
//               }

//               ${
//                 headerContacts.length
//                   ? `<p style="margin:16px 0 0;color:#ffffff;font-size:12px;line-height:23px;">
//                       ${headerContacts.join(" &nbsp; | &nbsp; ")}
//                     </p>`
//                   : ""
//               }

//             </td>
//           </tr>

//           <!-- EMAIL BODY -->
//           <tr>
//             <td style="padding:30px 28px;background:#ffffff;">
//               <div style="font-size:14px;line-height:1.8;color:#374151;">
//                 ${bodyHtml || ""}
//               </div>
//             </td>
//           </tr>

//           <!-- SIGNATURE -->
//           ${
//             hasSignature
//               ? `
//           <tr>
//             <td style="padding:0 28px 28px;background:#ffffff;">

//               <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
//                 style="width:100%;border-collapse:collapse;border-top:1px solid #e5e7eb;">
//                 <tr>
//                   <td style="padding-top:20px;font-size:13px;line-height:21px;color:#475569;">

//                     ${
//                       signatureName
//                         ? `<p style="margin:0;color:#087443;font-size:15px;line-height:23px;font-weight:700;">
//                             ${signatureName}
//                           </p>`
//                         : ""
//                     }

//                     ${
//                       signatureDesignation
//                         ? `<p style="margin:0;color:#64748b;font-size:13px;">
//                             ${signatureDesignation}
//                           </p>`
//                         : ""
//                     }

//                     ${
//                       signatureCompany
//                         ? `<p style="margin:2px 0 10px;color:#334155;font-size:13px;font-weight:600;">
//                             ${signatureCompany}
//                           </p>`
//                         : ""
//                     }

//                     ${
//                       signatureContacts.length
//                         ? `<p style="margin:0;color:#64748b;font-size:12px;line-height:22px;">
//                             ${signatureContacts.join("<br>")}
//                           </p>`
//                         : ""
//                     }

//                   </td>
//                 </tr>
//               </table>

//             </td>
//           </tr>`
//               : ""
//           }

//           <!-- FOOTER -->
//           <tr>
//             <td align="center" style="background:#d5e8dd;padding:24px 20px;border-top:1px solid #e0eee5;">

//               ${
//                 footerCompany
//                   ? `<p style="margin:0 0 8px;color:#087443;font-size:15px;font-weight:700;line-height:22px;">
//                       ${footerCompany}
//                     </p>`
//                   : ""
//               }

//               ${
//                 address1 || address2
//                   ? `<p style="margin:0 0 10px;color:#64748b;font-size:12px;line-height:20px;">
//                       ${[address1, address2].filter(Boolean).join("<br>")}
//                     </p>`
//                   : ""
//               }

//               ${
//                 footerEmail || footerPhone
//                   ? `<p style="margin:0 0 8px;color:#475569;font-size:12px;line-height:21px;">
//                       ${[footerEmail, footerPhone].filter(Boolean).join(" &nbsp; | &nbsp; ")}
//                     </p>`
//                   : ""
//               }

//               ${
//                 footerWebsite
//                   ? `<p style="margin:0 0 12px;font-size:12px;line-height:20px;color:#087443;">
//                       ${footerWebsite}
//                     </p>`
//                   : ""
//               }

//               <table role="presentation" cellspacing="0" cellpadding="0" border="0">
//                 <tr>
//                   <td style="width:44px;height:2px;background:#bbdfc8;font-size:0;line-height:0;">
//                     &nbsp;
//                   </td>
//                 </tr>
//               </table>

//               <p style="margin:14px 0 0;color:#94a3b8;font-size:11px;line-height:18px;">
//                 ${
//                   copyright ||
//                   `© ${new Date().getFullYear()} ${
//                     footerCompany || headerCompany || "Dhan Gold and Silver"
//                   }. All rights reserved.`
//                 }
//               </p>

//             </td>
//           </tr>

//         </table>

//         <p style="margin:16px 0 0;color:#9ca3af;font-size:11px;line-height:18px;text-align:center;">
//           This is an automated email. Please do not reply unless instructed.
//         </p>

//       </td>
//     </tr>
//   </table>

// </body>
// </html>`;
// }

async function sendEmail({
  email,
  purpose,
  values,
  otp = null,
  userId = null,
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  attachments = [],
  templateOverride = null,
}) {
  console.log("sendEmail Entered");
  const maskedRecipient = maskNotificationRecipient({ email, userId });

  console.log("Email: ", email);
  console.log("Email Purpose: ", purpose);

  if (!email?.trim()) {
    await createNotificationLog({
      channel: "email",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: email,
      applicationType,
      source,
      notificationStatus: "failed",
      apiResponse: { error: "Email is required" },
    });
    throw new Error("Email is required.");
  }

  let emailContent = null;
  let subject = null;
  let result = null;

  try {
    const template = templateOverride || (await getTemplate(purpose, "EMAIL"));
    const variableMapping = getTemplateVariableMapping(template, purpose);
    subject = renderTemplate(template.subject, values, variableMapping);
    const finalHtml = renderTemplate(template.message, values, variableMapping);
    emailContent = finalHtml;

    const { transporter, fromName, fromEmail } = await getMailTransporter();
    console.log("Email Transporter: ", transporter);
    console.log("Email fromName: ", fromName);
    console.log("Email fromEmail: ", fromEmail);

    console.log("Email attachments:", {
      count: attachments?.length || 0,
      attachments: (attachments || []).map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        isBuffer: Buffer.isBuffer(a.content),
        size: Buffer.isBuffer(a.content) ? a.content.length : null,
      })),
    });

    result = await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: email,
      subject,
      html: finalHtml,
      text: "Please view this email in an HTML-compatible email client.",
      attachments: attachments || [],
    });

    console.log("Email Result: ", result);
  } catch (error) {
    console.error("Email send failed (exception): ", error.message);
    await createNotificationLog({
      channel: "email",
      notificationType: purpose,
      userId,
      recipient: maskedRecipient,
      recipientValue: email,
      applicationType,
      notificationContent: JSON.stringify({
        subject,
        message: emailContent,
        attachments: (attachments || []).map(({ filename, contentType, content }) => ({
          filename,
          contentType,
          size: Buffer.isBuffer(content) ? content.length : null,
        })),
      }),
      otp,
      source,
      notificationStatus: "failed",
      apiResponse: { error: error.message },
    });

    throw error;
  }

  const isSuccess =
    Boolean(result?.accepted?.length > 0) && !(result?.rejected?.length > 0);
  const statusMessage = isSuccess
    ? "Email sent successfully"
    : `Email rejected for: ${(result?.rejected || []).join(", ") || email}`;

  await createNotificationLog({
    channel: "email",
    notificationType: purpose,
    userId,
    recipient: maskedRecipient,
    recipientValue: email,
    applicationType,
    notificationContent: JSON.stringify({
      subject,
      message: emailContent,
      attachments: (attachments || []).map(({ filename, contentType, content }) => ({
        filename,
        contentType,
        size: Buffer.isBuffer(content) ? content.length : null,
      })),
    }),
    otp,
    source,
    notificationStatus: isSuccess ? "success" : "failed",
    apiResponse: result,
  });

  if (!isSuccess) {
    throw new Error(statusMessage);
  }

  return {
    success: true,
    messageId: result.messageId,
  };
}
// ---------------------------------------------------------------------------
// Push notification flow
// ---------------------------------------------------------------------------

async function pushNotification({
  userId,
  purpose,
  values = {},
  data = {},
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  templateOverride = null,
  imageUrl = null,        // ADD
  manualTitle = null,    // ← ADD
  manualBody = null,     // ← ADD
  dataOnly = false,
}) {
  console.log("[pushNotification] imageUrl received:", imageUrl);  // ← ADD
  let notificationTitle = null;
  let notificationBody = null;

  try {
    const testAccount = await getActiveTestAccount(userId);

    if (testAccount && !isTestAccountChannelAllowed(testAccount, "mobilePush")) {
      console.log(`[Test Account] Mobile push disabled for user ${userId}`);
      await createNotificationLog({
        channel: "push",
        notificationType: purpose,
        userId,
        recipient: maskNotificationRecipient({ userId }),
        applicationType,
        notificationContent: JSON.stringify({
          title: null,
          body: null,
          data,
          imageUrl,
        }),
        source,
        notificationStatus: "failed",
        apiResponse: {
          error: "Mobile push is disabled for this test account.",
        },
      });

      return {
        success: false,
        statusCode: 403,
        message: "Mobile push is disabled for this test account.",
      };
    }

    const tokenField = purpose === "mobile_popup" ? "faiToken" : "fcmToken";
    const tokenLabel = tokenField === "faiToken" ? "FAI" : "FCM";
    const user = await prisma.amigoUsers.findUnique({
      where: { id: Number(userId) },
      select: { [tokenField]: true },
    });
    const pushToken = user?.[tokenField]?.trim();

    if (!pushToken) {
      await createNotificationLog({
        channel: "push",
        notificationType: purpose,
        userId,
        recipient: maskNotificationRecipient({ userId }),
        applicationType,
        notificationContent: JSON.stringify({
          title: notificationTitle,
          body: notificationBody,
          data,
          imageUrl,
        }),
        source,
        notificationStatus: "failed",
        apiResponse: { error: `${tokenLabel} token not found` },
      });
      return {
        success: false,
        statusCode: 404,
        message: `${tokenLabel} token not found`,
      };
    }

    // const template = templateOverride || (await getTemplate(purpose, "PUSH"));
    let template = null;
    if (!manualTitle) {
      template = templateOverride ||
        await getTemplate(purpose, "MOBILE_PUSH").catch(() => null) ||
        await getTemplate(purpose, "PUSH").catch(() => null);

      if (!template) {
        await createNotificationLog({
          channel: "push",
          notificationType: purpose,
          userId,
          recipient: maskNotificationRecipient({ userId }),
          applicationType,
          notificationContent: JSON.stringify({
            title: notificationTitle,
            body: notificationBody,
            data,
            imageUrl,
          }),
          source,
          notificationStatus: "failed",
          apiResponse: {
            error: `No PUSH template configured for purpose "${purpose}"`,
          },
        });
        return {
          success: false,
          statusCode: 404,
          message: `No PUSH template configured for purpose "${purpose}"`,
        };
      }

      const variableMapping = getTemplateVariableMapping(template, purpose);
      notificationTitle = renderTemplate(template.subject, values, variableMapping);
      notificationBody = renderTemplate(template.message, values, variableMapping).replace(/\\n/g, "\n");
    } else {
      // Manual content path — contest notifications, bulk manual push, etc.
      notificationTitle = manualTitle;
      notificationBody = manualBody || "";
    }

    console.log("Push title:", notificationTitle);
    console.log("Push body:", notificationBody);

    const firebaseSettings = await prisma.amigoFirebaseSettings.findFirst({
      orderBy: { id: "desc" },
    });

    console.log("Firebase Response: ", firebaseSettings);
    if (!firebaseSettings) {
      await createNotificationLog({
        channel: "push",
        notificationType: purpose,
        userId,
        recipient: maskNotificationRecipient({ userId }),
        applicationType,
        notificationContent: JSON.stringify({
          title: notificationTitle,
          body: notificationBody,
          data,
          imageUrl,
        }),
        source,
        notificationStatus: "failed",
        apiResponse: { error: "Firebase configuration not found" },
      });
      return {
        success: false,
        statusCode: 404,
        message: "Firebase configuration not found",
      };
    }

const projectId = firebaseSettings.firebaseJson?.project_id;
const appName = projectId || "default";

const firebaseApp =
  getApps().find((a) => a.name === appName) ||
  initializeApp(
    {
      credential: cert(firebaseSettings.firebaseJson),
      projectId,
    },
    appName,
  );

    const messaging = getMessaging(firebaseApp);

    // In pushNotification(), the FCM message — confirm it looks exactly like this:
    const fcmData = Object.fromEntries(
      Object.entries({
        ...data,
        ...(imageUrl ? { image: imageUrl } : {}),
      }).map(([key, value]) => [key, String(value)]),
    );
    const message = dataOnly
      ? {
        token: pushToken,
        data: fcmData,
        android: { priority: "high" },
        apns: {
          headers: {
            "apns-push-type": "background",
            "apns-priority": "5",
          },
          payload: { aps: { "content-available": 1 } },
        },
      }
      : {
        token: pushToken,
        notification: {
          title: notificationTitle || "Notification",
          body: notificationBody || "",
          imageUrl: imageUrl || undefined,
        },
        data: fcmData,
        android: {
          notification: {
            imageUrl: imageUrl || undefined,
          },
          priority: "high",
        },
        apns: {
          headers: {
            "apns-priority": "10",
          },
          payload: {
            aps: {
              sound: "default",
              ...(imageUrl ? { "mutable-content": 1 } : {}),
            },
          },
          ...(imageUrl ? { fcmOptions: { imageUrl } } : {}),
        },
      };

    console.log("Server project:", firebaseSettings.firebaseJson?.project_id);
    console.log("App project:", firebaseApp.options.projectId);
    console.log("[pushNotification] FCM data-only:", dataOnly);
    console.log("FCM DATA:", fcmData);
    const response = await messaging.send(message);
    console.log("FCM message sent:", response);

    await createNotificationLog({
      channel: "push",
      notificationType: purpose,
      userId,
      recipient: maskNotificationRecipient({ userId }),
      applicationType,
      notificationContent: JSON.stringify({
        title: notificationTitle,
        body: notificationBody,
        data,
        imageUrl,
      }),
      source,
      notificationStatus: "success",
      apiResponse: {
        messageId: response,
      },
    });

    return {
      success: true,
      statusCode: 200,
      message: dataOnly
        ? "FCM data message sent successfully."
        : "Push notification sent successfully.",
      messageId: response,
    };
  } catch (error) {
    console.error("Push Notification Error:", error);

    await createNotificationLog({
      channel: "push",
      notificationType: purpose,
      userId,
      recipient: maskNotificationRecipient({ userId }),
      applicationType,
      notificationContent: JSON.stringify({
        title: notificationTitle,
        body: notificationBody,
        data,
        imageUrl,
      }),
      source,
      notificationStatus: "failed",
      apiResponse: {
        error: error.message,
      },
    });

    return {
      success: false,
      statusCode: 500,
      message: "Failed to send push notification.",
      error: error.message,
    };
  }
}

// async function sendWebPush({
//   userId,
//   purpose,
//   values = {},
//   data = {},
//   applicationType = DEFAULT_APPLICATION_TYPE,
//   source = null,
// }) {
//   let notificationTitle = null;
//   let notificationBody = null;

//   try {
//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: Number(userId) },
//       select: { webPushSubscription: true }, // adjust field/table name to your schema
//     });

//     if (!user?.webPushSubscription) {
//       return {
//         success: false,
//         statusCode: 404,
//         message: "Web push subscription not found",
//       };
//     }

//     // FIX: there's no separate WEBPUSH template type — mobilePush and
//     // webPush both render off the same "PUSH" template. Which transport(s)
//     // actually fire is decided by the channel-status flags, not by having
//     // separate templates.
//     const template = await getTemplate(purpose, "PUSH");
//     if (!template) {
//       return {
//         success: false,
//         statusCode: 404,
//         message: `No PUSH template configured for purpose "${purpose}"`,
//       };
//     }

//     notificationTitle = renderTemplate(template.subject, values);
//     notificationBody = renderTemplate(template.message, values);

//     const webPushSettings = await prisma.amigoWebPushSettings?.findFirst?.({
//       orderBy: { id: "desc" },
//     });
//     if (!webPushSettings) {
//       return {
//         success: false,
//         statusCode: 404,
//         message: "Web push (VAPID) configuration not found",
//       };
//     }

//     // TODO: wire up the `web-push` package, e.g.:
//     // webpush.setVapidDetails(
//     //   `mailto:${webPushSettings.contactEmail}`,
//     //   webPushSettings.publicKey,
//     //   webPushSettings.privateKey,
//     // );
//     //
//     // const subscription =
//     //   typeof user.webPushSubscription === "string"
//     //     ? JSON.parse(user.webPushSubscription)
//     //     : user.webPushSubscription;
//     //
//     // const response = await webpush.sendNotification(
//     //   subscription,
//     //   JSON.stringify({
//     //     title: notificationTitle || "Notification",
//     //     body: notificationBody || "",
//     //     data,
//     //   }),
//     // );

//     const response = { statusCode: 201 }; // placeholder until web-push is wired in

//     await createNotificationLog({
//       channel: "webpush",
//       notificationType: purpose,
//       userId,
//       applicationType,
//       notificationContent: JSON.stringify({
//         title: notificationTitle,
//         body: notificationBody,
//         data,
//       }),
//       source,
//       notificationStatus: "success",
//       apiResponse: response,
//     });

//     return {
//       success: true,
//       statusCode: 200,
//       message: "Web push notification sent successfully.",
//     };
//   } catch (error) {
//     console.error("Web Push Notification Error:", error);

//     await createNotificationLog({
//       channel: "webpush",
//       notificationType: purpose,
//       userId,
//       applicationType,
//       notificationContent: JSON.stringify({
//         title: notificationTitle,
//         body: notificationBody,
//         data,
//       }),
//       source,
//       notificationStatus: "failed",
//       apiResponse: { error: error.message },
//     });

//     return {
//       success: false,
//       statusCode: 500,
//       message: "Failed to send web push notification.",
//       error: error.message,
//     };
//   }
// }

// ---------------------------------------------------------------------------
// OTP flow
// ---------------------------------------------------------------------------

async function sendOTP({
  type,
  userId = null,
  email = null,
  mobileNumber = null,
  countryCode = DEFAULT_COUNTRY_CODE,
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  notification_type = null,
}) {
  console.log("Entered send OTP");
  console.log("SendOTP type:", type);
  console.log("sendOTP userID:", userId);

  console.log("SendOTP Email first: ", email);

  try {
    if (!type) {
      return {
        success: false,
        statusCode: 400,
        message: "OTP type is required.",
      };
    }

    const purpose = String(type).trim();
    const isChangeNumber = purpose.toLowerCase() === "change_number";
    const isChangeEmail = purpose.toLowerCase() === "change_email";

    // Existing user: login flow
    if (userId !== null && userId !== undefined) {
      const user = await prisma.amigoUsers.findUnique({
        where: {
          id: Number(userId),
        },
        select: {
          email: true,
          phoneNumber: true,
          phoneCode: true,
        },
      });
      if (!isChangeNumber) countryCode = user.phoneCode || countryCode;

      if (!user) {
        return {
          success: false,
          statusCode: 404,
          message: "User not found.",
        };
      }

      if (!isChangeNumber && !isChangeEmail) {
        // Normal OTP/login flow:
        // Use the user's existing DB contact details.
        email = user.email || null;
        mobileNumber = user.phoneNumber || null;
      } else if (isChangeNumber) {
        // Change mobile:
        // Keep the NEW mobile number passed by the API.
        email = user.email || null;

        console.log(
          `[CHANGE NUMBER OTP] Keeping requested mobile number: ${mobileNumber}`,
        );
      } else if (isChangeEmail) {
        // Change email:
        // Keep the NEW email passed by the API.
        email = email || null;
        mobileNumber = user.phoneNumber || null;

        console.log(`[CHANGE EMAIL OTP] Keeping requested email: ${email}`);
      }
    }

    // Registration flow uses passed values
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;

    const cleanMobile = mobileNumber ? normalizeMobile(mobileNumber) : null;

    if (!isValidMobileLen(cleanMobile) && !isChangeEmail) {
      return {
        success: false,
        statusCode: 400,
        message: `Valid mobile number is required (${MOBILE_MIN_LEN}-${MOBILE_MAX_LEN} digits).`,
      };
    }

    let notificationStatus;
    try {
      notificationStatus = await notificationRestriction();
    } catch (err) {
      console.error("notificationRestriction threw:", err.message);
      notificationStatus = null;
    }

    if (!notificationStatus?.success) {
      return {
        success: false,
        statusCode: 503,
        message:
          "Notification settings are unavailable. Check NOTIFICATION_KEY and the billing API.",
      };
    }

    const allowed = getAllowedChannels({
      notificationStatus,
      purpose,
      recipientType: "customer",
    });

    console.log("User Id: ", userId);

    // Apply test-account notification restrictions
    const testAccount = await getActiveTestAccount(userId);

    console.log("Test account send OTP: ", testAccount);

    if (testAccount) {
      allowed.channels = Object.fromEntries(
        Object.entries(allowed.channels || {}).filter(([channel]) =>
          isTestAccountChannelAllowed(testAccount, channel),
        ),
      );
    }

    console.log("[OTP] Allowed channels:", allowed);

    if (!allowed.enabled) {
      return {
        success: false,
        statusCode: 503,
        message: allowed.reason,
      };
    }

    const hasChannel = (channel) => Object.hasOwn(allowed.channels || {}, channel);

    const smsEnabled = hasChannel("sms") && Boolean(cleanMobile);
    const whatsappEnabled =
      hasChannel("whatsapp") && Boolean(cleanMobile);
    const emailEnabled =
      hasChannel("email") && Boolean(cleanEmail);
    const mobilePushEnabled =
      hasChannel("mobilePush") && Boolean(userId);
    const webPushEnabled =
      hasChannel("webPush") && Boolean(userId);

    if (
      !smsEnabled &&
      !whatsappEnabled &&
      !emailEnabled &&
      !mobilePushEnabled &&
      !webPushEnabled
    ) {
      return {
        success: false,
        statusCode: 503,
        message: isChangeEmail
          ? "No OTP delivery method available. Ensure email channel is enabled."
          : "No OTP delivery method is currently available.",
      };
    }

    // const smsEnabled = allowed.channels.includes("sms");

    // const whatsappEnabled = allowed.channels.includes("whatsapp");

    // const emailEnabled =
    //   allowed.channels.includes("email") && Boolean(cleanEmail);

    // const mobilePushEnabled =
    //   allowed.channels.includes("mobilePush") && Boolean(userId);

    // const webPushEnabled =
    //   allowed.channels.includes("webPush") && Boolean(userId);

    // if (
    //   !smsEnabled &&
    //   !whatsappEnabled &&
    //   !emailEnabled &&
    //   !mobilePushEnabled &&
    //   !webPushEnabled
    // ) {
    //   return {
    //     success: false,
    //     statusCode: 503,
    //     message: "No OTP delivery method is currently available.",
    //   };
    // }

    // userId can be null for registration
    const otpData = await issueOtp({
      phone_number: cleanMobile,
      purpose,
    });

    const values = {
      OTP: String(otpData.otp),
      otp: String(otpData.otp),
      VALIDITY: String(OTP_EXPIRY_MINUTES),
      validity: String(OTP_EXPIRY_MINUTES),
    };
    const deliveryMethods = [];
    const deliveryErrors = [];

    if (smsEnabled) {
      try {
        const smsTemplateName = allowed.channels.sms || purpose;
        const smsTemplate = await getTemplate(smsTemplateName, "SMS");
        console.log("[OTP] Selected SMS template:", smsTemplateName);
        await sendSMS({
          mobileNumber: cleanMobile,
          countryCode,
          notification_type,
          purpose,
          values,
          otp: otpData.otp,
          userId,
          applicationType,
          source,
          templateOverride: smsTemplate,
        });

        deliveryMethods.push("sms");
      } catch (err) {
        console.error("SMS OTP failed:", err.message);

        deliveryErrors.push({
          method: "sms",
          error: err.message,
        });
      }
    }

    if (whatsappEnabled) {
      try {
        const waTemplateName = allowed.channels.whatsapp || purpose;
        const waTemplate = await getTemplate(waTemplateName, "WHATSAPP");
        console.log("[OTP] Selected WhatsApp template:", waTemplateName);
        await sendWhatsApp({
          mobileNumber: cleanMobile,
          countryCode,
          purpose,
          values,
          otp: otpData.otp,
          userId,
          applicationType,
          source,
          templateOverride: waTemplate,
        });

        deliveryMethods.push("whatsapp");
      } catch (err) {
        console.error("WhatsApp OTP failed:", err.message);

        deliveryErrors.push({
          method: "whatsapp",
          error: err.message,
        });
      }
    }

    if (emailEnabled) {
      try {
        const emailTemplateName = allowed.channels.email || purpose;
        const emailTemplate = await getTemplate(emailTemplateName, "EMAIL");
        await sendEmail({
          email: cleanEmail,
          purpose,
          values,
          otp: otpData.otp,
          userId,
          applicationType,
          source,
          templateOverride: emailTemplate,
        });

        deliveryMethods.push("email");
      } catch (err) {
        console.error("Email OTP failed:", err.message);

        deliveryErrors.push({
          method: "email",
          error: err.message,
        });
      }
    }

    if (mobilePushEnabled) {
      const result = await pushNotification({
        userId,
        purpose,
        values,
        applicationType,
        source,
      });
      if (result.success) {
        deliveryMethods.push("mobilePush");
      } else {
        deliveryMethods.push({
          method: "mobilePush",
          error: result.error || result.message,
        });
      }
    }

    // if(webPushEnabled) {
    //   const result = await sendWebPush({
    //     userId,
    //     purpose,
    //     values,
    //     applicationType,
    //     source
    //   });
    //   if(result.success) {
    //     deliveryMethods.push("mobilePush");
    //   } else {
    //     deliveryMethods.push({
    //       method: "webPush",
    //       error: result.error || result.message,
    //     });
    //   }
    // }

    if (deliveryMethods.length === 0) {
      if (isChangeEmail && !cleanEmail) {
        return {
          success: false,
          statusCode: 400,
          message: "Email address is required for change_email OTP.",
        };
      }
      return {
        success: false,
        statusCode: 502,
        message: "Failed to send OTP.",
        deliveryErrors,
      };
    }

    return {
      success: true,
      statusCode: 200,
      message: "OTP sent successfully.",
      mobile: cleanMobile,
      type: purpose,
      otp: Number(otpData.otp),
      deliveryMethod: deliveryMethods,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      deliveryErrors: deliveryErrors.length > 0 ? deliveryErrors : undefined,
    };
  } catch (error) {
    console.error("sendOTP error:", error);

    return {
      success: false,
      statusCode: 500,
      message: "Failed to send OTP.",
    };
  }
}

async function getReferralSettings() {
  const response = await fetch(
    `${process.env.BASE_URL}/api/get-referral-settings/server`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );
  const result = await response.json();
  return result?.data || result;
}

const now = new Date();

const currentDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
}).format(now);

console.log(currentDateTime);
// 14/10/2026, 15:28:00

const userVariableResolvers = {
  NAME: (u) => u.fullName || "",
  CUSTOMER_NAME: (u) => u.fullName || "",
  CUSTOMER_ID: (u) => u.customerId || u.id,
  MOBILE_NUMBER: (u) => u.phoneNumber || "",
  EMAIL: (u) => u.email || "",
  MIN_AMOUNT: () => "10",
  DATE: () => currentDateTime,
  AMOUNT: async () => {
    const s = await getReferralSettings();
    console.log("Referral settings:", s);
    return s?.reg_bonus_enabled === "yes" ? String(s.reg_bonus_value) : "";
  },
  REFERRAL_LINK: (u) =>
    `https://dhandigigold.com/invite-friends/${Buffer.from(String(u.referralKey)).toString("base64url")}`,
};

async function resolveUserValues(userId) {
  if (!userId) return { user: null, values: {} };

  const user = await prisma.amigoUsers.findUnique({
    where: { id: Number(userId) },
    select: {
      id: true,
      fullName: true,
      customerId: true,
      email: true,
      phoneNumber: true,
      referralKey: true, // change to your real column name
      phoneCode: true,
    },
  });
  if (!user) return { user: null, values: {} };

  const values = {};
  for (const [key, resolve] of Object.entries(userVariableResolvers)) {
    values[key] = await resolve(user);
  }
  return { user, values };
}

// ---------------------------------------------------------------------------
// Generic templated notification flow (order updates, etc.)
// ---------------------------------------------------------------------------

async function sendTemplatedNotification({
  purpose,
  email,
  mobileNumber,
  countryCode = DEFAULT_COUNTRY_CODE,
  values = {},
  userId = null,
  applicationType = DEFAULT_APPLICATION_TYPE,
  source = null,
  attachments = [],
  invoicePdf = null,
  sendAdminNotification = false,
  adminOnly = false,          // add
  channels = null,
  templateOverrides = {},
  manualTemplate = false,
  manualContent = false,
  customMessage = null,
  customTitle = null,
  whatsappTemplateName = null,
  headerImage = null,
  data = {},
  imageUrl = null,          // ← ADD
  dataOnly = false,
}) {
  console.log("Template notify purpose: ", purpose);
  console.log("Template notify email: ", email);
  console.log("Template notify mobile number: ", mobileNumber);
  console.log("Template notify values: ", values);

  const resolved = await resolveUserValues(userId);
  countryCode = resolved.user?.phoneCode || countryCode;

  const callerKeys = new Set(Object.keys(values).map(k => k.toUpperCase()));
  const filteredResolved = Object.fromEntries(
    Object.entries(resolved.values || {}).filter(([k]) => !callerKeys.has(k.toUpperCase()))
  );
  values = { ...filteredResolved, ...values };
  email = email || resolved.user?.email || undefined;
  mobileNumber = mobileNumber || resolved.user?.phoneNumber || undefined;

  const results = [];
  const errors = [];

  let smsEnabled = false;
  let whatsappEnabled = false;
  let emailEnabled = false;
  let mobilePushEnabled = false;
  let notificationStatus = null;
  let allowed = null;
  const requestedChannels = Array.isArray(channels)
    ? new Set(channels.map((channel) => String(channel).toLowerCase()))
    : null;

  if (manualTemplate) {
    if (!requestedChannels?.has("whatsapp")) {
      return {
        success: false,
        statusCode: 400,
        deliveryMethod: [],
        deliveryErrors: [
          {
            method: "whatsapp",
            error: "Manual Meta templates can only be sent through WhatsApp.",
          },
        ],
      };
    }
    whatsappEnabled = true;
  } else if (manualContent) {
    const isRequested = (channel) =>
      !requestedChannels || requestedChannels.has(channel.toLowerCase());
    smsEnabled = Boolean(mobileNumber) && isRequested("sms");
    emailEnabled = Boolean(email) && isRequested("email");
    mobilePushEnabled = Boolean(userId) && isRequested("mobilepush");
  } else {
    try {
      notificationStatus = await notificationRestriction();

      // ADD THIS:
      console.log("[notificationStatus] success:", notificationStatus?.success);
      console.log("[notificationStatus] contest_on_start in list:",
        (notificationStatus?.data?.automationNotifications?.customer || [])
          .find(i => i.key === "contest_on_start")
      );

      if (!adminOnly) {
        allowed = getAllowedChannels({
          notificationStatus,
          purpose,
          recipientType: "customer",
        });

        console.log(
          `[Notification] purpose=${purpose}, recipient=customer`,
          allowed,
        );

        if (!allowed.enabled) {
          return {
            success: false,
            statusCode: 503,
            deliveryMethod: [],
            deliveryErrors: [
              {
                method: "automation",
                error: allowed.reason,
              },
            ],
          };
        }

        const isRequested = (channel) =>
          !requestedChannels || requestedChannels.has(channel.toLowerCase());
        smsEnabled = Object.hasOwn(allowed.channels, "sms") && isRequested("sms");
        whatsappEnabled =
          Object.hasOwn(allowed.channels, "whatsapp") && isRequested("whatsapp");
        emailEnabled =
          Object.hasOwn(allowed.channels, "email") && isRequested("email");
        mobilePushEnabled =
          Object.hasOwn(allowed.channels, "mobilePush") && isRequested("mobilePush");
        if (requestedChannels) {
          for (const channel of requestedChannels) {
            const normalizedChannel = channel
              .toLowerCase()
              .replace(/[-_]/g, "");

            const isAllowed = Object.keys(allowed.channels).some(
              (allowedChannel) =>
                allowedChannel.toLowerCase().replace(/[-_]/g, "") ===
                normalizedChannel,
            );

            if (!isAllowed) {
              errors.push({
                method: channel,
                error: `The ${channel} channel is not enabled for this template.`,
              });
            }
          }
        }
      }
    } catch (err) {
      console.error("notificationRestriction failed:", err.message);

      return {
        success: false,
        statusCode: 503,
        deliveryMethod: [],
        deliveryErrors: [
          {
            method: "automation",
            error: "Unable to determine notification channels",
          },
        ],
      };
    }
  }

  // ---------------------------------------------------------
  // TEST ACCOUNT CHANNEL RESTRICTIONS
  // ---------------------------------------------------------

  if (!adminOnly && userId) {
    const testAccount = await getActiveTestAccount(userId);

    if (testAccount) {
      const channelStates = [
        { name: "sms", enabled: smsEnabled },
        { name: "whatsapp", enabled: whatsappEnabled },
        { name: "email", enabled: emailEnabled },
        { name: "mobilePush", enabled: mobilePushEnabled },
      ];

      for (const channel of channelStates) {
        if (
          channel.enabled &&
          !isTestAccountChannelAllowed(testAccount, channel.name)
        ) {
          console.log(
            `[Test Account] Skipping ${channel.name} for user ${userId}`,
          );

          errors.push({
            method: channel.name,
            error: `${channel.name} is disabled for this test account.`,
          });

          switch (channel.name) {
            case "sms":
              smsEnabled = false;
              break;

            case "whatsapp":
              whatsappEnabled = false;
              break;

            case "email":
              emailEnabled = false;
              break;

            case "mobilePush":
              mobilePushEnabled = false;
              break;
          }
        }
      }
    }
  }

  if (!adminOnly && mobileNumber && smsEnabled) {
    console.log("mobile notification emtered");
    try {
      let smsTemplate = manualContent
        ? templateOverrides.sms
        : (allowed?.channels?.sms || purpose)
          ? await getTemplate(allowed?.channels?.sms || purpose, "SMS").catch(() => null)
          : null;
      if (smsTemplate && customMessage?.trim()) {
        smsTemplate = { ...smsTemplate, message: customMessage };
      }
      console.log("SMS Template: ", smsTemplate);
      if (smsTemplate) {
        console.log("Enteres smsTemplate if condition");
        await sendSMS({
          mobileNumber,
          countryCode,
          purpose,
          values,
          userId,
          applicationType,
          source,
          templateOverride: smsTemplate,
        });
        results.push("sms");
      }
    } catch (err) {
      errors.push({ method: "sms", error: err.message });
    }
  }

  if (!adminOnly && mobileNumber && whatsappEnabled) {
    try {
      console.log("Entered whatsapp notification");
      const waTemplate = manualTemplate
        ? templateOverrides.whatsapp
        : (allowed?.channels?.whatsapp || purpose)
          ? await getTemplate(
            allowed?.channels?.whatsapp || purpose,
            "WHATSAPP",
          ).catch(() => null)
          : null;
      const selectedWaTemplate = whatsappTemplateName?.trim()
        ? { ...(waTemplate || {}), whatsappTemplateName: whatsappTemplateName.trim() }
        : waTemplate;
      console.log("Whatsapp template: ", selectedWaTemplate);
      if (selectedWaTemplate) {
        await sendWhatsApp({
          mobileNumber,
          countryCode,
          purpose,
          values,
          userId,
          applicationType,
          source,
          invoicePdf,
          headerImage,
          templateOverride: selectedWaTemplate,
        });
        results.push("whatsapp");
      }
    } catch (err) {
      errors.push({ method: "whatsapp", error: err.message });
    }
  }

  if (!adminOnly && email && emailEnabled) {
    console.log("Entered Email Notification");
    try {
      let emailTemplate = manualContent
        ? templateOverrides.email
        : (allowed?.channels?.email || purpose)
          ? await getTemplate(allowed?.channels?.email || purpose, "EMAIL").catch(() => null)
          : null;
      if (emailTemplate && customMessage?.trim()) {
        emailTemplate = {
          ...emailTemplate,
          message: escapeHtml(customMessage).replace(/\r?\n/g, "<br>"),
        };
      }
      if (emailTemplate && customTitle?.trim()) {
        emailTemplate = { ...emailTemplate, subject: customTitle };
      }
      console.log("Email Template: ", emailTemplate);
      if (emailTemplate) {
        await sendEmail({
          email,
          purpose,
          values,
          userId,
          applicationType,
          source,
          attachments,
          templateOverride: emailTemplate,
        });
        results.push("email");
      }
    } catch (err) {
      errors.push({ method: "email", error: err.message });
    }
  }

  const pushUserId = userId;
  if (requestedChannels?.has("sms") && !mobileNumber) {
    errors.push({
      method: "sms",
      error: "A mobile number is required for SMS.",
    });
  }
  if (requestedChannels?.has("whatsapp") && !mobileNumber) {
    errors.push({
      method: "whatsapp",
      error: "A mobile number is required for WhatsApp.",
    });
  }
  if (requestedChannels?.has("email") && !email) {
    errors.push({
      method: "email",
      error: "An email address is required for Email.",
    });
  }
  if (requestedChannels?.has("mobilepush") && !pushUserId) {
    errors.push({
      method: "mobilePush",
      error: "A registered user is required for mobile push.",
    });
  }

  if (pushUserId && !adminOnly && mobilePushEnabled) {
    const pushTemplateName = allowed?.channels?.mobilePush || purpose;
    const pushTemplate = manualContent
      ? templateOverrides.push
      : await getTemplate(pushTemplateName, "PUSH").catch(() => null);

    if (pushTemplate) {
      try {
        const resolvedPushImageUrl = imageUrl ?? pushTemplate?.imageUrl ?? null;
        const result = await pushNotification({
          userId: pushUserId,
          purpose,
          values,
          data,
          applicationType,
          source,
          templateOverride: pushTemplate,
          imageUrl: resolvedPushImageUrl,
          dataOnly,
        });
        if (result.success) {
          results.push("mobilePush");
        } else {
          errors.push({
            method: "mobilePush",
            error: result.error || result.message,
          });
        }
      } catch (err) {
        errors.push({
          method: "mobilePush",
          error: err.message,
        });
      }

      // if(webPushEnabled) {
      //   try{
      //     const result = await sendWebPush({
      //       userId: pushUserId,
      //       purpose,
      //       values,
      //       applicationType,
      //       source,
      //     });

      //     if(result.success) {
      //       results.push("webPush");
      //     } else {
      //       errors.push({
      //         method: "webPush",
      //         error: result.error || result.message,
      //       });
      //     }
      //   } catch(err) {
      //     errors.push({
      //       method: "webPush", error: err.message
      //     });
      //   }
      // }
    }
  }

  // ---------------------------------------------------------
  // ADMIN NOTIFICATION
  // ---------------------------------------------------------


  if (sendAdminNotification) {
    try {
      const adminAllowed = getAllowedChannels({
        notificationStatus,
        purpose,
        recipientType: "admin",
      });

      console.log("Admin Allowed:", adminAllowed);

      if (!adminAllowed.enabled) {
        errors.push({
          method: "admin_notification",
          error: adminAllowed.reason || "Admin notification is disabled.",
        });
      } else {
        const recipients = adminAllowed.recipients || [];

        if (recipients.length === 0) {
          errors.push({
            method: "admin_notification",
            error: "No admin recipients are configured.",
          });
        } else {
          // Map channel names to billing template types.
          const channelTypes = {
            whatsapp: "WHATSAPP",
            sms: "SMS",
            email: "EMAIL",
          };

          const adminTemplates = {};

          // Fetch the selected template for each enabled channel.
          for (const [channel, templateType] of Object.entries(channelTypes)) {
            if (!Object.hasOwn(adminAllowed.channels, channel)) {
              continue;
            }

            const templateName =
              adminAllowed.channels[channel] || purpose;

            try {
              adminTemplates[channel] = await getTemplate(
                templateName,
                templateType,
              );
            } catch (err) {
              errors.push({
                method: `admin_${channel}`,
                error: `Could not load ${channel} template "${templateName}": ${err.message}`,
              });
            }
          }

          // Send notifications to the recipients configured by the API.
          for (const recipient of recipients) {
            const mobile = normalizeMobile(recipient.mobile);
            const recipientEmail = String(recipient.email || "").trim();

            const recipientValues = {
              ...values,
              NAME: recipient.name || values.NAME,
              ADMIN_USERNAME:
                recipient.name || values.ADMIN_USERNAME,
              EMAIL: recipientEmail || values.EMAIL,
              MOBILE_NUMBER: recipient.mobile || values.MOBILE_NUMBER,
            };

            // WhatsApp: requires a mobile number.
            if (Object.hasOwn(adminAllowed.channels, "whatsapp")) {
              if (!isValidMobileLen(mobile)) {
                errors.push({
                  method: "admin_whatsapp",
                  recipient: recipient.name,
                  error: "A valid mobile number is required for WhatsApp.",
                });
              } else if (adminTemplates.whatsapp) {
                try {
                  await sendWhatsApp({
                    mobileNumber: mobile,
                    purpose,
                    values: recipientValues,
                    userId: null,
                    applicationType:
                      APPLICATION_TYPES.DIGIGOLD_ADMIN_PANEL,
                    source,
                    invoicePdf,
                    templateOverride: adminTemplates.whatsapp,
                  });

                  results.push("whatsapp");
                } catch (err) {
                  errors.push({
                    method: "admin_whatsapp",
                    recipient: recipient.name,
                    error: err.message,
                  });
                }
              } else {
                errors.push({
                  method: "mobilePush",
                  error: `No PUSH or MOBILE_PUSH template configured for "${pushTemplateName}".`,
                });
              }
            }

            // SMS: requires a mobile number.
            if (Object.hasOwn(adminAllowed.channels, "sms")) {
              if (!isValidMobileLen(mobile)) {
                errors.push({
                  method: "admin_sms",
                  recipient: recipient.name,
                  error: "A valid mobile number is required for SMS.",
                });
              } else if (adminTemplates.sms) {
                try {
                  await sendSMS({
                    mobileNumber: mobile,
                    countryCode,
                    purpose,
                    values: recipientValues,
                    userId: null,
                    applicationType:
                      APPLICATION_TYPES.DIGIGOLD_ADMIN_PANEL,
                    source,
                    templateOverride: adminTemplates.sms,
                  });

                  results.push("sms");
                } catch (err) {
                  errors.push({
                    method: "admin_sms",
                    recipient: recipient.name,
                    error: err.message,
                  });
                }
              }
            }

            // Email: requires an email address.
            if (Object.hasOwn(adminAllowed.channels, "email")) {
              if (!recipientEmail) {
                errors.push({
                  method: "admin_email",
                  recipient: recipient.name,
                  error: "An email address is required for email.",
                });
              } else if (adminTemplates.email) {
                try {
                  await sendEmail({
                    email: recipientEmail,
                    purpose,
                    values: recipientValues,
                    userId: null,
                    applicationType:
                      APPLICATION_TYPES.DIGIGOLD_ADMIN_PANEL,
                    source,
                    templateOverride: adminTemplates.email,
                  });

                  results.push("email");
                } catch (err) {
                  errors.push({
                    method: "admin_email",
                    recipient: recipient.name,
                    error: err.message,
                  });
                }
              }
            }
          }
        }
      }
    } catch (err) {
      console.error("Admin notification failed:", err.message);

      errors.push({
        method: "admin_notification",
        error: err.message,
      });
    }
  }


  return {
    success: results.length > 0,
    statusCode: results.length > 0 ? 200 : 502,
    deliveryMethod: results,
    deliveryErrors: errors.length > 0 ? errors : undefined,
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function sendNotification({
  message_type,
  otp_type,
  notification_type,
  userId,
  data,
  purpose,
  email,
  mobileNumber,
  countryCode,
  values,
  applicationType,
  source,
  attachments = [],
  invoicePdf = null,
  sendAdminNotification = false,
  adminOnly = false,
  channels = null,
  headerImage = null,
  imageUrl = null,
  templateOverride = null,
  customMessage = null,
  customTitle = null,
  whatsappTemplateName = null,
  manualTitle = null,    // ← ADD
  manualBody = null,     // ← ADD
}) {
  try {
    console.log("Mobile number: ", mobileNumber);
    console.log("Send Email: ", email);
    if (message_type === "otp") {
      return await sendOTP({
        type: otp_type,
        notification_type,
        userId,
        email,
        mobileNumber,
        countryCode,
        applicationType,
        source,
      });
    }

    if (message_type === "push") {
      return await pushNotification({
        userId,
        purpose,
        values,
        data,
        applicationType,
        source,
        templateOverride,
        imageUrl,
        manualTitle: manualTitle ?? null,   // ← ADD
        manualBody: manualBody ?? null,   // ← ADD
      });
    }

    // if(message_type === "webPush") {
    //   return await sendWebPush({ userId, purpose, values, data, applicationType, source });
    // }

    console.log("notify phone number: ", mobileNumber);
    console.log("notify email: ", email);
    console.log("notify purpose: ", purpose);
    console.log("notify values: ", values);

    if (message_type === "template") {
      return await sendTemplatedNotification({
        purpose,
        email,
        mobileNumber,
        countryCode,
        values,
        userId,
        applicationType,
        source,
        attachments,
        invoicePdf,
        sendAdminNotification,
        adminOnly,
        channels,
        customMessage,
        customTitle,
        whatsappTemplateName,
        headerImage,        // ADD
        data
      });
    }

    return {
      success: false,
      statusCode: 400,
      message: `Unknown message_type: ${message_type}`,
    };
  } catch (err) {
    console.error("Send Notification Error:", err.message);
    return {
      success: false,
      statusCode: 500,
      message: "Failed to send notification.",
    };
  }
}

// ADD this helper above sendBulkTemplateNotification
// ---------------------------------------------------------
// Convert a headerImage buffer to a public URL for push.
// Priority:
//   1. templateOverrides.push.imageUrl  (caller already has a URL)
//   2. Upload to your storage (implement uploadPushImage below)
//   3. null (push fires without image — better than crashing)
// ---------------------------------------------------------
async function resolvePushImageUrl(headerImage, pushOverrides) {
  // Caller already supplied a URL
  if (pushOverrides?.imageUrl) return pushOverrides.imageUrl;

  // No image at all
  if (!headerImage?.buffer) return null;

  // Upload buffer and return a public URL.
  // Replace the body of this function with your real storage upload.
  try {
    return await uploadPushImage(headerImage);
  } catch (err) {
    console.error("[Push image upload] failed, sending without image:", err.message);
    return null;
  }
}

// ---------------------------------------------------------
// Upload a push image buffer to storage and return a URL.
// Implement one of the options below.
// ---------------------------------------------------------
async function uploadPushImage(headerImage) {
  const folderName = "push-images";
  const uploadDir = path.join(__dirname, "../uploads", folderName);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const ext = headerImage.mimetype === "image/png" ? ".png" : ".jpg";
  const fileName = `${Date.now()}${ext}`;
  const filePath = path.join(uploadDir, fileName);

  await fs.promises.writeFile(filePath, headerImage.buffer);

  const baseUrl = process.env.BASE_URL || "https://www.dhandigi.dhandigigold.com";
  const publicUrl = `${baseUrl}/api/uploads/${folderName}/${fileName}`;

  console.log("[Push image] uploaded:", publicUrl);
  return publicUrl;
}

async function sendBulkTemplateNotification({
  purpose,
  channels,
  recipients,
  templateOverrides = {},
  manualTemplate = false,
  manualContent = false,
  headerImage = null,
  attachments = [],
  data = {},
  dataOnly = false,
  // Called before every batch. This keeps a cancellation request from
  // starting another group of recipients while a bulk notification is running.
  shouldStop = null,
}) {
  const results = [];
  const batchSize = 5;

  console.log("[Bulk] headerImage present:", Boolean(headerImage?.buffer));
  console.log("[Bulk] channels:", channels);
  console.log("[Bulk] templateOverrides.push:", templateOverrides.push);

  // ── Resolve push image URL once for the whole batch ──
  // Contest notifications pass imageUrl directly via templateOverrides.push.imageUrl
  // Bulk notifications pass a multer buffer via headerImage — upload it once here
  const needsPushImage =
    Boolean(headerImage?.buffer) &&
    Array.isArray(channels) &&
    channels.some((ch) => ["mobilePush", "webPush"].includes(ch));

  console.log("[Bulk] needsPushImage:", needsPushImage);

  let pushImageUrl = templateOverrides.push?.imageUrl ?? null;

  console.log("[Bulk] pushImageUrl from overrides:", pushImageUrl);

  if (!pushImageUrl && needsPushImage) {
    try {
      pushImageUrl = await uploadPushImage(headerImage);
      console.log("[Bulk] pushImageUrl after upload:", pushImageUrl);
    } catch (err) {
      console.error("[Bulk] Push image upload failed:", err.message);
      if (dataOnly) {
        throw new Error("Unable to upload the mobile popup image.");
      }
      pushImageUrl = null;
    }
  }

  console.log("[Bulk] final pushImageUrl going to recipients:", pushImageUrl);

  // Also pass image URL into email values so buildBrandedEmail prepends it
  const emailImageUrl = pushImageUrl ?? null;

  let cancelled = false;
  for (let offset = 0; offset < recipients.length; offset += batchSize) {
    if (shouldStop && (await shouldStop())) {
      cancelled = true;
      break;
    }
    const batch = recipients.slice(offset, offset + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (recipient, batchIndex) => {
        const recipientOverrides = recipient.templateOverrides || {};

        const mergedPushOverride = {
          ...(templateOverrides.push || {}),
          ...(recipientOverrides.push || {}),
          ...(pushImageUrl ? { imageUrl: pushImageUrl } : {}),
        };

        const recipientValues = {
          ...(recipient.values || {}),
          ...(emailImageUrl ? { IMAGE_URL: emailImageUrl } : {}),
        };

        const outcome = await sendTemplatedNotification({
          purpose,
          channels,
          templateOverrides: {
            ...templateOverrides,
            ...recipientOverrides,
            push: mergedPushOverride,
          },
          manualTemplate,
          manualContent,
          headerImage,
          attachments,
          email: recipient.email,
          mobileNumber: recipient.mobileNumber,
          countryCode: recipient.countryCode,
          values: recipientValues,
          userId: recipient.userId || null,
          applicationType: DEFAULT_APPLICATION_TYPE,
          source: "admin_bulk_notification",
          imageUrl: pushImageUrl,
          dataOnly,
          data: {
            ...data,
            ...(recipient.data && typeof recipient.data === "object"
              ? recipient.data
              : {}),
          },
        });

        return {
          recipientIndex: offset + batchIndex,
          success: outcome.success,
          deliveryMethod: outcome.deliveryMethod || [],
          deliveryErrors: outcome.deliveryErrors || [],
        };
      }),
    );
    results.push(...batchResults);
  }

  const sent = results.filter((item) => item.success).length;
  return {
    success: sent > 0,
    sent,
    failed: results.length - sent,
    results,
    cancelled,
  };
}



const ADMIN_VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const ADMIN_VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
let adminWebPushReady = false;
if (ADMIN_VAPID_PUBLIC_KEY && ADMIN_VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:admin@dhandigigold.com",
      ADMIN_VAPID_PUBLIC_KEY,
      ADMIN_VAPID_PRIVATE_KEY,
    );
    adminWebPushReady = true;
  } catch (e) {
    console.error("[admin-webpush] invalid VAPID config:", e.message);
  }
} else {
  console.warn("[admin-webpush] VAPID keys missing - admin web push disabled.");
}

const ADMIN_WEBPUSH_PURPOSES = {
  SAVE: "admin_save_order",
  SIP_JOIN: "admin_sip_join",
  SIP_INSTALLMENT: "admin_sip_installment",
  SELL: "admin_sell_order",
  BUY: "admin_buy_order",
  CHIT_JOIN: "admin_chit_join",
};

const ADMIN_WEBPUSH_LINKS = {
  SAVE: "/",
  SIP_JOIN: "/",
  SIP_INSTALLMENT: "/",
  SELL: "/",
  BUY: "/",
  CHIT_JOIN: "/",
};

const adminPushHash = (s) =>
  crypto.createHash("sha256").update(String(s)).digest("hex");

const adminPushRecent = new Map();
function adminPushAlreadySent(key) {
  if (!key) return false;
  const nowMs = Date.now();
  for (const [k, t] of adminPushRecent)
    if (nowMs - t > 10 * 60 * 1000) adminPushRecent.delete(k);
  if (adminPushRecent.has(key)) return true;
  adminPushRecent.set(key, nowMs);
  return false;
}

async function saveAdminPushSubscription({ subscription, adminId = null, userAgent = null }) {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new Error("Invalid push subscription");
  const data = {
    endpoint,
    p256dh,
    auth,
    adminId: adminId != null ? Number(adminId) : null,
    userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
  };
  const endpointHash = adminPushHash(endpoint);
  return prisma.adminPushSubscription.upsert({
    where: { endpointHash },
    create: { endpointHash, ...data },
    update: data,
  });
}

async function removeAdminPushSubscription(endpoint) {
  if (!endpoint) return;
  await prisma.adminPushSubscription
    .deleteMany({ where: { endpointHash: adminPushHash(endpoint) } })
    .catch(() => { });
}

async function checkAdminWebPushAllowed(purpose) {
  let status;
  try {
    status = await notificationRestriction();
  } catch (err) {
    return { ok: false, reason: `Notification settings unavailable: ${err.message}` };
  }
  if (!status?.success) return { ok: false, reason: "Notification settings unavailable" };
  if (!status.data?.webPush) return { ok: false, reason: "Web push channel is disabled" };

  const key = String(purpose || "").trim().toLowerCase();
  const entry = (status.data?.automationNotifications?.admin || []).find(
    (i) =>
      String(i.key || "").trim().toLowerCase() === key ||
      String(i.name || "").trim().toLowerCase() === key,
  );
  if (entry) {
    const allowed = getAllowedChannels({
      notificationStatus: status,
      purpose,
      recipientType: "admin",
    });
    if (!allowed.enabled) return { ok: false, reason: allowed.reason };
    if (!Object.hasOwn(allowed.channels, "webPush"))
      return { ok: false, reason: `Web push is not enabled for "${purpose}"` };
  }
  return { ok: true };
}

async function sendAdminWebPush({
  purpose,
  values = {},
  title = null,
  body = null,
  url = "/",
  tag,
  dedupeKey,
  data = {},
  source = "admin_web_push",
  manual = false, // true = use title/body exactly, ignore billing templates
}) {
  const logBase = {
    channel: "webpush",
    notificationType: purpose,
    userId: null,
    applicationType: APPLICATION_TYPES.DIGIGOLD_ADMIN_PANEL,
    source,
  };
  try {
    if (!adminWebPushReady) return { success: false, message: "VAPID keys not configured" };
    if (adminPushAlreadySent(dedupeKey)) return { success: true, skipped: "duplicate" };

    const gate = await checkAdminWebPushAllowed(purpose);
    if (!gate.ok) {
      await createNotificationLog({
        ...logBase,
        notificationStatus: "failed",
        apiResponse: { skipped: gate.reason },
      });
      return { success: false, message: gate.reason };
    }

    const tpl = manual ? null : await getTemplate(purpose, "PUSH").catch(() => null);
    if (tpl) {
      const map = getTemplateVariableMapping(tpl, purpose);
      title = renderTemplate(tpl.subject, values, map) || title;
      body = renderTemplate(tpl.message, values, map) || body;
    }

    const subs = await prisma.adminPushSubscription.findMany();
    if (!subs.length) return { success: false, message: "No admin browsers subscribed" };

    const payload = JSON.stringify({
      title: title || "Notification",
      body: body || "",
      url,
      tag,
      data,
      ts: Date.now(),
    });
    let delivered = 0;
    await Promise.allSettled(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 3600, urgency: "high" },
          );
          delivered += 1;
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            // browser unsubscribed / subscription expired
            await prisma.adminPushSubscription
              .delete({ where: { id: s.id } })
              .catch(() => { });
          } else {
            console.error("[admin-webpush] send failed:", err.statusCode, err.message);
          }
        }
      }),
    );

    await createNotificationLog({
      ...logBase,
      notificationContent: payload,
      notificationStatus: delivered > 0 ? "success" : "failed",
      apiResponse: { subscribers: subs.length, delivered },
    });
    return { success: delivered > 0, delivered };
  } catch (err) {
    console.error("[admin-webpush] error:", err.message);
    return { success: false, message: err.message };
  }
}

function notifyAdminOrderEvent(kind, d = {}) {
  try {
    const purpose = ADMIN_WEBPUSH_PURPOSES[kind];
    if (!purpose) return;

    const cap = (s) => {
      const v = String(s || "");
      return v ? v[0].toUpperCase() + v.slice(1).toLowerCase() : "";
    };
    const inr = (n) =>
      "\u20B9" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
    const parts = (...xs) => xs.filter(Boolean).join(" \u2022 ");

    const metal = cap(d.metal);
    const name = d.customerName || "Customer";
    const order = d.orderNo ? `#${d.orderNo}` : "";
    const grams =
      d.grams != null && d.grams !== "" ? `${Number(d.grams).toFixed(4)} g` : "";
    const inst = d.installmentNo
      ? `Installment ${d.installmentNo}${d.totalInstallments ? "/" + d.totalInstallments : ""}`
      : "";

    let title, body;
    switch (kind) {
      case "SAVE":
        title = `New ${metal} Save order`;
        body = parts(name, inr(d.amount), grams, order);
        break;
      case "SIP_JOIN":
        title = `New ${metal} SIP joined`;
        body = parts(name, inr(d.amount), d.totalInstallments ? `Installment 1/${d.totalInstallments}` : "", order);
        break;
      case "SIP_INSTALLMENT":
        title = `${metal} SIP installment paid`;
        body = parts(name, inr(d.amount), inst, order);
        break;
      case "SELL":
        title = `New ${metal} Sell request`;
        body = parts(name, inr(d.amount), grams, d.mobile, order);
        break;
      case "BUY":
        title = `New ${metal} Buy order`;
        body = parts(name, inr(d.amount), grams, order);
        break;
      case "CHIT_JOIN":
        title = "New Chit joined";
        body = parts(name, d.planName, inr(d.amount), d.passbookNumber ? `Passbook ${d.passbookNumber}` : "");
        break;
    }

    const ref = d.orderNo || d.chitOrderId || "";
    sendAdminWebPush({
      purpose,
      // available to a billing PUSH template as {CUSTOMER_NAME}, {AMOUNT} ...
      values: {
        CUSTOMER_NAME: name,
        NAME: name,
        METAL: metal,
        AMOUNT: inr(d.amount),
        GRAMS: grams,
        ORDER_ID: d.orderNo || "",
        ORDER_NO: d.orderNo || "",
        MOBILE_NUMBER: d.mobile || "",
        PLAN_NAME: d.planName || "",
        PASSBOOK_NUMBER: d.passbookNumber || "",
        INSTALLMENT: inst,
      },
      title,
      body,
      url: ADMIN_WEBPUSH_LINKS[kind] || "/",
      tag: `${kind}-${ref}`,
      dedupeKey: `${kind}:${ref}`,
      data: { kind, orderNo: d.orderNo || null, chitOrderId: d.chitOrderId || null },
      source: `admin_web_push_${kind.toLowerCase()}`,
    }).catch(() => { });
  } catch (e) {
    console.error("[admin-webpush] notifyAdminOrderEvent:", e.message);
  }
}

module.exports = {
  sendNotification,
  sendOTP,
  pushNotification,
  sendTemplatedNotification,
  sendBulkTemplateNotification,
  createNotificationLog,
  maskNotificationRecipient,
  getTemplate,
  renderTemplate,
  removeAdminPushSubscription,
  saveAdminPushSubscription,
  notifyAdminOrderEvent,
  getTemplateVariableMapping,   // ← ADD
  normalizeMobile,
  sendWhatsApp,
};
