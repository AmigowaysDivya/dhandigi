const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { sendOTP } = require("../utils/otpService");
const { createActivityLog } = require("../utils/activityLogger");
const net = require("net");
const { sendNotification } = require("../utils/otpService2");
const { createUserActivity } = require("../utils/userActivity");
const { getTestAccount } = require("../utils/testAccount");
const { getMcxRates } = require("../utils/mcxRates");
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");
const crypto = require("crypto");
const { issueWelcomeCard } = require("./scratch"); // use the real path to your scratch card routes file
const formatName = (name) =>
  String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s.])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());

// const fs = require("fs")
// const path = require("path")

// const registrationPdfPath = path.join(__dirname, "../assets/pdf_files/registration-document.pdf")

const MPIN_LENGTH = 4;
const SUPPORTED_LANGUAGES = ["en", "ta", "hi", "ml", "te", "kn", "gu", "mr"];

function normalizeMobile(mobile) {
  if (!mobile) return null;
  return String(mobile || "")
    .replace(/\D/g, "")
    .slice(-10);
}
async function getCurrentGoldRate() {
  // Reject rates older than 10 minutes (set 0 to disable the check)
  const rates = await getMcxRates({ maxAgeMs: 10 * 60 * 1000 });
  const rate = Number(rates?.gold?.["24K"]);

  if (!rate || rate <= 0) {
    throw new Error("INVALID_GOLD_RATE");
  }

  return rate;
}

// ── Email validation ─────────────────────────────────────────
const dns = require("dns").promises;

let PACKAGE_BLOCKED = new Set();
try {
  PACKAGE_BLOCKED = new Set(require("disposable-email-domains"));
} catch (_) {
  console.warn(
    "[email] disposable-email-domains not installed, using local list only",
  );
}

const EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i;

// Your own list: domains you've seen abusing the app
const BLOCKED_EMAIL_DOMAINS = new Set([
  "wiresummit.com",
  "turnproxy.com",
  "pulexpro.com",
  "shomman.com",
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "tempmail.net",
  "tempail.com",
  "yopmail.com",
  "yopmail.net",
  "yopmail.fr",
  "trashmail.com",
  "trashmail.net",
  "sharklasers.com",
  "getnada.com",
  "nada.email",
  "dispostable.com",
  "maildrop.cc",
  "throwawaymail.com",
  "fakeinbox.com",
  "mailnesia.com",
  "mohmal.com",
  "emailondeck.com",
  "burnermail.io",
  "mintemail.com",
  "spamgourmet.com",
  "mytemp.email",
  "tmpmail.org",
  "tmpmail.net",
  "moakt.com",
  "mailcatch.com",
  "inboxkitten.com",
  "harakirimail.com",
  "33mail.com",
  "anonaddy.com",
  "simplelogin.com",
  "duck.com",
  "mailforspam.com",
  "spambox.us",
  "emailfake.com",
  "fakemail.net",
  "generator.email",
  "email-fake.com",
  "luxusmail.org",
  "vpsorg.com",
]);

// Common typos of big providers -> catch them so users fix them
const TYPO_DOMAINS = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gamil.com": "gmail.com",
  "gmil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.in": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlook.con": "outlook.com",
};

// Reject obviously fake locals like test@, aaaa@, 123456@
const FAKE_LOCALS = new Set([
  "test",
  "testing",
  "demo",
  "fake",
  "abc",
  "asdf",
  "qwerty",
  "admin",
  "noreply",
  "no-reply",
  "null",
  "none",
  "user",
  "example",
  "email",
  "mail",
]);

const mxCache = new Map(); // domain -> { ok, at }
const MX_TTL_MS = 6 * 60 * 60 * 1000;

async function domainCanReceiveMail(domain) {
  const hit = mxCache.get(domain);
  if (hit && Date.now() - hit.at < MX_TTL_MS) return hit.ok;

  let ok;
  try {
    const lookup = Promise.race([
      dns.resolveMx(domain),
      new Promise((_, rej) =>
        setTimeout(() => rej(new Error("DNS_TIMEOUT")), 3000),
      ),
    ]);
    const mx = await lookup;
    ok = Array.isArray(mx) && mx.length > 0;
  } catch (e) {
    if (e.code === "ENODATA" || e.code === "ENOTFOUND") {
      // no MX: mail can still go to an A record, per the RFC
      try {
        const a = await dns.resolve4(domain);
        ok = a.length > 0;
      } catch {
        ok = false;
      }
    } else {
      // timeout / SERVFAIL: don't block real users because DNS hiccuped
      console.warn(
        `[email] MX check inconclusive for ${domain}: ${e.code || e.message}`,
      );
      return true;
    }
  }
  mxCache.set(domain, { ok, at: Date.now() });
  return ok;
}

// Returns an error message, or null when the email is acceptable.
async function validateEmail(email) {
  if (!email) return null; // email is optional

  if (email.length > 100) return "Please enter a valid email address";
  if (/\s/.test(email) || email.includes("..") || !EMAIL_REGEX.test(email)) {
    return "Please enter a valid email address";
  }

  const [local, domain] = email.split("@");
  const d = domain.toLowerCase();
  const l = local.toLowerCase();

  // typo of a popular provider
  if (TYPO_DOMAINS[d]) {
    return `Did you mean ${local}@${TYPO_DOMAINS[d]}? Please check your email address.`;
  }

  // disposable / abusive domains (your list + package), incl. subdomains
  const parts = d.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join(".");
    if (
      BLOCKED_EMAIL_DOMAINS.has(candidate) ||
      PACKAGE_BLOCKED.has(candidate)
    ) {
      return "Temporary or disposable email addresses are not allowed. Please use a valid email.";
    }
  }

  // obviously fake local part
  if (FAKE_LOCALS.has(l) || /^(.)\1{3,}$/.test(l) || /^\d{1,5}$/.test(l)) {
    return "Please enter a valid email address";
  }

  // domain must be able to receive mail
  if (!(await domainCanReceiveMail(d))) {
    return "This email domain doesn't look valid. Please check your email address.";
  }

  return null;
}

// ── Referral validation ──────────────────────────────────────
// Optional. Empty -> { ok: true, referById: null }. Non-empty but unknown -> error.
// ── Referral validation ──────────────────────────────────────
// Optional. Empty -> { ok: true, referById: null }.
// Non-empty must be a 4-digit referral key that exists.
async function resolveReferral(rawReferBy) {
  const code = String(rawReferBy || "").trim();
  if (!code) return { ok: true, referById: null };

  if (!/^\d{4}$/.test(code)) {
    return { ok: false, message: "Referral code must be 4 digits" };
  }

  const referrer = await prisma.amigoUsers.findUnique({
    where: { referralKey: code },
    select: { id: true, status: true },
  });

  if (!referrer) return { ok: false, message: "Invalid referral code" };
  if (String(referrer.status) !== "1") {
    return { ok: false, message: "Invalid referral code" }; // referrer account disabled
  }
  return { ok: true, referById: referrer.id };
}

router.post("/app-generate-token", async (req, res) => {
  try {
    const { user_id } = req.body;

    // -----------------------------------
    // Validate user_id
    // -----------------------------------

    if (!user_id) {
      return res.status(400).json({
        success: false,
        text: "Error",
        message: "user_id is required",
      });
    }

    const userId = parseInt(user_id, 10);

    if (isNaN(userId)) {
      return res.status(400).json({
        success: false,
        text: "Error",
        message: "Invalid user_id",
      });
    }

    // -----------------------------------
    // Find User
    // -----------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
    });

    // -----------------------------------
    // User not found
    // -----------------------------------

    if (!user) {
      return res.status(404).json({
        success: false,
        text: "Error",
        message: "User not found",
      });
    }

    // -----------------------------------
    // Check Account Status
    // -----------------------------------

    if (user.status !== "1") {
      return res.status(403).json({
        success: false,
        text: "Error",
        message: "Account is disabled",
      });
    }

    // -----------------------------------
    // Check JWT Secret
    // -----------------------------------

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");

      return res.status(500).json({
        success: false,
        text: "Error",
        message: "JWT configuration missing",
      });
    }

    // -----------------------------------
    // Generate JWT
    // -----------------------------------

    const sessionId = crypto.randomUUID();

    const token = await prisma.$transaction(async (tx) => {
      await tx.amigoUsers.update({
        where: { id: user.id },
        data: { activeSessionId: sessionId },
      });

      return jwt.sign(
        {
          userId: user.id,
          type: "app_user",
          sessionId,
        },
        process.env.JWT_SECRET,
        { expiresIn: "30d" },
      );
    });

    console.log(`[APP TOKEN] JWT generated for user: ${user.id}`);

    // -----------------------------------
    // Response
    // -----------------------------------

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "Token generated successfully",
      token: token,
      data: {
        id: String(user.id),
        customer_id: user.customerId,
        full_name: user.fullName,
        phone_number: user.phoneNumber,
        email: user.email,
        mpin_status: user.mpinStatus === "1" ? "1" : "0",
      },
    });
  } catch (err) {
    console.error("Generate app token error:", err);

    return res.status(500).json({
      success: false,
      text: "Error",
      message: "Server error",
    });
  }
});

router.post("/app-resend-otp", async (req, res) => {
  try {
    const {
      user_id,
      phone_number,
      phone_code,
      signature,
      type,
      device_diagnostics_info = {},
    } = req.body; // ✅ add phone_code

    if (!type)
      return res
        .status(400)
        .json({ success: false, message: "OTP type is required." });
    if (!phone_number)
      return res
        .status(400)
        .json({ success: false, message: "Phone number is required." });

    const cleanMobile = String(phone_number).replace(/\D/g, "").slice(-10);
    const cleanPhoneCode = String(phone_code || "91").trim(); // ✅

    if (cleanMobile.length !== 10) {
      return res.status(400).json({
        success: false,
        message: "Valid 10-digit phone number is required.",
      });
    }

    const otpType = String(type).toLowerCase();

    if (otpType === "login" || otpType === "register") {
      let user = null;

      if (
        user_id !== undefined &&
        user_id !== null &&
        String(user_id).trim() !== ""
      ) {
        user = await prisma.amigoUsers.findUnique({
          where: { id: Number(user_id) },
        });

        if (!user)
          return res
            .status(404)
            .json({ success: false, message: "User not found." });
        if (String(user.phoneNumber) !== cleanMobile) {
          return res.status(400).json({
            success: false,
            message: "Phone number does not match the user.",
          });
        }
        if (String(user.status) !== "1") {
          return res
            .status(403)
            .json({ success: false, message: "Account is disabled." });
        }
      }

      if (!user) {
        user = await prisma.amigoUsers.findFirst({
          where: {
            phoneNumber: cleanMobile,
          },
        });
      }

      const testAccount = user ? await getTestAccount(user.id) : null;

      if (testAccount && testAccount.isActive) {
        //   if (testAccount.ipAddress) {
        //   let requestIp = req.ip || req.socket?.remoteAddress || null;

        //   if (requestIp?.startsWith("::ffff:")) {
        //     requestIp = requestIp.substring(7);
        //   }

        //   const allowedIps = Array.isArray(testAccount.ipAddress)
        //     ? testAccount.ipAddress
        //     : [testAccount.ipAddress];

        //   const isAllowedIp = allowedIps.some((ip) => {
        //     let allowedIp = String(ip).trim();

        //     if (allowedIp.startsWith("::ffff:")) {
        //       allowedIp = allowedIp.substring(7);
        //     }

        //     return allowedIp === requestIp;
        //   });

        //   console.log("Request IP:", requestIp);
        //   console.log("Allowed IPs:", allowedIps);
        //   console.log("Allowed IP:", isAllowedIp);

        //   if (!isAllowedIp) {
        //     return res.status(200).json({
        //       success: false,
        //       text: "Error",
        //       message:
        //         "This test account is not allowed from your current IP address.",
        //     });
        //   }
        // }

        if (!testAccount.staticOtp) {
          return res.status(200).json({
            success: false,
            text: "Error",
            message: "Static OTP not configured for this test account.",
          });
        }

        const enabledChannels = [
          testAccount.sms && "sms",
          testAccount.email && "email",
          testAccount.whatsapp && "whatsapp",
        ].filter(Boolean);

        console.log(
          `[TEST LOGIN OTP] Phone: ${cleanMobile} → static OTP used. Channels: ${enabledChannels.join(", ") || "none"}`,
        );

        return res.status(200).json({
          success: true,
          text: "Success",
          message: "OTP sent to your mobile number / email",
          otp: Number(testAccount.staticOtp),
          channels_sent: enabledChannels,
          data: {
            id: String(user.id),
            customer_id: user.customerId,
            customer_series: String(user.customerSeries || ""),
            phone_number: user.phoneNumber,
            full_name: user.fullName,
            email: user.email,
            mpin_status: user.mpinStatus === "1" ? "1" : "0",
          },
        });
      }

      const notificationResult = await sendNotification({
        message_type: "otp",
        otp_type: "Login OTP",
        userId: user?.id || null,
        email: user?.email || null,
        mobileNumber: cleanMobile,
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });

      if (!notificationResult?.success) {
        return res.status(500).json({
          success: false,
          message: notificationResult?.message || "Failed to resend OTP.",
        });
      }

      return res.status(200).json({
        success: true,
        text: "Success",
        message: "OTP resent successfully.",
        user_id: user_id || "",
        phone_number: cleanMobile,
        phone_code: cleanPhoneCode, // ✅
        signature: signature || "",
        type: otpType,
        otp: notificationResult.otp,
      });
    }

    const result = await sendOTP({ type, phone_number: cleanMobile });
    if (!result.success)
      return res.status(500).json({ success: false, message: result.message });

    return res.status(200).json({
      success: true,
      text: "Success",
      message: result.message,
      phone_number: result.phone_number,
      phone_code: cleanPhoneCode, // ✅
      type: result.type,
      otp: result.otp,
    });
  } catch (err) {
    console.error("Common send OTP error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ---------------------------------------------------
// Helper: credit gold-wallet bonus to ONE user
// ---------------------------------------------------
async function creditWalletBonus({
  userId,
  amount,
  txnType,
  orderType,
  referBy = null,
  notes,
  goldRate = null,
}) {
  // Fetch the rate outside the transaction so it doesn't hold it open
  const rate = goldRate ?? (await getCurrentGoldRate());

  if (!rate || rate <= 0) {
    throw new Error("INVALID_GOLD_RATE");
  }

  const goldGrams = Number((amount / rate).toFixed(6));

  return prisma.$transaction(async (tx) => {
    const lastTxn = await tx.digiWalletTransaction.findFirst({
      where: { userId, metalType: "gold" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const currentBalance = parseFloat(lastTxn?.balanceAfter || 0);
    const currentInterestBase = parseFloat(lastTxn?.interestBaseAfter || 0);
    const newBalance = currentBalance + amount;

    await tx.digiWalletTransaction.create({
      data: {
        userId,
        metalType: "gold",
        txnType,
        creditType: "credit",
        status: "success",
        amount,
        goldGrams,
        goldRate: rate,
        balanceAfter: newBalance,
        interestBaseAfter: currentInterestBase,
        orderType,
        referBy,
        notes,
        createdAt: new Date(),
      },
    });

    const u = await tx.amigoUsers.findUnique({
      where: { id: userId },
      select: { walletBalances: true },
    });

    let balances = {};
    try {
      balances = JSON.parse(u?.walletBalances || "{}") || {};
    } catch (e) {
      balances = {};
    }
    balances.gold_with_bonus = String(newBalance);

    await tx.amigoUsers.update({
      where: { id: userId },
      data: { walletBalances: JSON.stringify(balances) },
    });

    return newBalance;
  });
}

// ---------------------------------------------------
// Helper: parse reg_levels  [{"key":"1","value":"50"}, ...]
// ---------------------------------------------------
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

// ---------------------------------------------------
// Registration level bonuses
// Level 1 = direct referrer, level 2 = referrer's referrer, ...
// ---------------------------------------------------
async function giveRegistrationLevelBonuses({
  newUserId,
  referById,
  settings,
  goldRate: passedRate = null,
}) {
  const given = [];

  if (!referById || !settings) return given;

  if (String(settings.regBonusEnabled) !== "1") {
    console.log("[REG LEVEL BONUS] reg_bonus_enabled is off");
    return given;
  }

  const levels = parseLevels(settings.regLevels);
  if (!levels.length) {
    console.log("[REG LEVEL BONUS] no levels configured");
    return given;
  }

  const baseValue = parseFloat(settings.regBonusValue) || 0;
  const isPercent = settings.regBonusType === "percent";
  const goldRate = passedRate ?? (await getCurrentGoldRate()); // ← 2) add this line
  const visited = new Set([newUserId]);
  let currentId = referById;

  for (const lvl of levels) {
    if (!currentId || visited.has(currentId)) break;
    visited.add(currentId);

    const amount = isPercent ? (baseValue * lvl.value) / 100 : lvl.value;

    if (amount > 0) {
      try {
        await creditWalletBonus({
          userId: currentId,
          amount,
          txnType: "referral_bonus",
          orderType: "reg_bonus",
          referBy: referById,
          goldRate,
          metalType: "gold",
          notes: `Level ${lvl.level} registration bonus - new user ${newUserId} joined via referral`,
        });

        given.push({ userId: currentId, level: lvl.level, amount });
        console.log(
          `[REG LEVEL BONUS] L${lvl.level}: user ${currentId} credited ₹${amount}`,
        );
      } catch (err) {
        console.error(`[REG LEVEL BONUS ERROR] level ${lvl.level}`, err);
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

// async function generateReferralKey(projectCode) {
//   for (let i = 0; i < 5; i++) {
//     const key = `${projectCode}-${Math.random().toString(36).substring(2, 12)}`;

//     const exists = await prisma.amigoUsers.findUnique({
//       where: { referralKey: key },
//       select: { id: true },
//     });

//     if (!exists) return key;
//   }

//   return `${projectCode}-${Date.now().toString(36)}`;
// }

async function generateReferralKey() {
  for (let i = 0; i < 10; i++) {
    const key = Math.floor(1000 + Math.random() * 9000).toString();

    const exists = await prisma.amigoUsers.findUnique({
      where: { referralKey: key },

      select: { id: true },
    });

    if (!exists) {
      return key;
    }
  }

  throw new Error("Unable to generate a unique referral key");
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

const BILLING_CUSTOMER_URL =
  "https://dhanbill.dhandigigold.com/api/?url=create-customer";

const MOBILE_MIN_LEN = 6;
const MOBILE_MAX_LEN = 16;

const isValidMobile = (mobile) =>
  /^\d+$/.test(mobile || "") &&
  mobile.length >= MOBILE_MIN_LEN &&
  mobile.length <= MOBILE_MAX_LEN;

const ANDROID_PACKAGE = "com.amigoways.Dhan";
const IOS_STORE_URL = "https://apps.apple.com/us/app/Dhan/id6762367337";

const buildPlayStoreUrl = (referralKey) =>
  `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}` +
  `&referrer=${encodeURIComponent(`referralKey=${referralKey}`)}`;  

const INVITE_BASE_URL = "https://dhandigi.dhandigigold.com/api/app-invite-friends";


router.get("/app-invite-friends/:referralKey", (req, res) => {
  try {
    const { referralKey } = req.params;
    if (!referralKey) {
      return res.status(400).send("Invalid referral link");
    }

    const userAgent = req.headers["user-agent"] || "";

    if (/iphone|ipad|ipod/i.test(userAgent)) {
      return res.redirect(302, IOS_STORE_URL);
    }

    // Android + desktop/other
    return res.redirect(302, buildPlayStoreUrl(referralKey));
  } catch (error) {
    console.error("Referral redirect error:", error);
    return res.status(500).send("Unable to process referral link");
  }
});

router.post("/app-register-otp-confirm", async (req, res) => {
  try {
    const {
      email,
      full_name,
      phone_number,
      refer_by,
      phone_code,
      device_diagnostics_info = {},
    } = req.body;

    const projectCode = process.env.PROJECT_CODE || "Amigo";

    // -----------------------------------
    // Clean values
    // -----------------------------------

    const cleanName = String(full_name || "")
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

    const cleanEmail = String(email || "")
    .trim()
    .toLowerCase();
    const cleanMobile = normalizeMobile(phone_number);
    const cleanPhoneCode = String(phone_code || "91").trim();
    const cleanReferBy = String(refer_by || "").trim();

    // -----------------------------------
    // Validate
    // -----------------------------------

    if (!cleanName) {
      return res.status(400).json({
        success: false,
        message: "Full name is required",
      });
    }

    if (!isValidMobile(cleanMobile)) {
      return res.status(400).json({
        success: false,
        message: `Valid mobile number is required (${MOBILE_MIN_LEN}-${MOBILE_MAX_LEN} digits)`,
      });
    }

    // -----------------------------------
    // Check mobile
    // -----------------------------------

    const existingMobile = await prisma.amigoUsers.findFirst({
      where: {
        AND: [{ phoneNumber: cleanMobile }, { phoneCode: cleanPhoneCode }],
      },
    });

    if (existingMobile) {
      return res.status(409).json({
        success: false,
        message: "User already registered. Please login.",
      });
    }

    const emailError = await validateEmail(cleanEmail);
    if (emailError) {
      return res.status(400).json({ success: false, message: emailError });
    }

    // -----------------------------------
    // Check email
    // -----------------------------------

    if (cleanEmail) {
      const existingEmail = await prisma.amigoUsers.findFirst({
        where: {
          email: cleanEmail,
        },
      });

      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: "Email already registered. Please login.",
        });
      }
    }

    const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
      where: {
        title: "Customer",
      },
    });

    if (!customerPrefix) {
      throw new Error("CUSTOMER_PREFIX_NOT_FOUND");
    }

    // -----------------------------------
    // Generate Customer ID
    // -----------------------------------

    const lastCustomer = await prisma.amigoUsers.findFirst({
      where: {
        customerSeries: {
          not: null,
        },
      },

      orderBy: {
        customerSeries: "desc",
      },

      select: {
        customerSeries: true,
      },
    });

    const startingNumber = Number(customerPrefix.startingNumber || 1);

    const lastNumber =
      lastCustomer?.customerSeries != null
        ? Number(lastCustomer.customerSeries)
        : 0;

    const nextNumber = Math.max(lastNumber + 1, startingNumber);

    const orderFormat = Array.isArray(customerPrefix.orderFormat)
      ? customerPrefix.orderFormat
      : ["prefix", "autoincrementnumber"];

    const customerId = buildPrefixedId(customerPrefix, nextNumber);

    // -----------------------------------
    // Find referrer by referral code
    // -----------------------------------
    const referral = await resolveReferral(cleanReferBy);
    if (!referral.ok) {
      return res
        .status(400)
        .json({ success: false, message: referral.message });
    }
    const referById = referral.referById;

    const referralKey = await generateReferralKey();
    // -----------------------------------
    // Create User
    // -----------------------------------

    const user = await prisma.amigoUsers.create({
      data: {
        customerId,
        fullName: cleanName,
        referralKey,
        phoneCode: cleanPhoneCode,
        phoneNumber: cleanMobile,
        email: cleanEmail || null,
        referBy: referById,
        isVerified: "0",
        status: "1",
        customerSeries: nextNumber,
        created: new Date(),
        modified: new Date(),
      },
    });

    try {
      await prisma.amigoUserNotificationSettings.create({
        data: {
          userId: user.id,
          pushNotificationGoldRate: 1,
          pushNotificationGoldRateThreshold: 0,
          whatsappNotificationGoldRate: 1,
          emailNotificationGoldRate: 1,
          pushNotificationNewOrder: 1,
          whatsappNotificationNewOrder: 1,
          emailNotificationNewOrder: 1,
        },
      });
    } catch (notifErr) {
      console.error("[NOTIF SETTINGS ERROR]", notifErr);
    }

    let welcomeBonusAdded = false;
    let welcomeBonusAmount = 0;
    let referralBonuses = [];

    let referralSettings = null;
    try {
      referralSettings = await prisma.amigoReferralSettings.findUnique({
        where: { id: 1 },
      });
    } catch (settingsErr) {
      console.error("[REFERRAL SETTINGS ERROR]", settingsErr);
    }

    // 1) Welcome bonus -> the NEW user (with or without refer_by)
    let bonusGoldRate = null;
    try {
      bonusGoldRate = await getCurrentGoldRate();
    } catch (rateErr) {
      console.error("[BONUS GOLD RATE ERROR]", rateErr.message);
    }
    try {
      if (
        referralSettings &&
        referralSettings.welcomeBonusEnabled === "1" &&
        referralSettings.welcomeBonusAmount
      ) {
        welcomeBonusAmount =
          parseFloat(referralSettings.welcomeBonusAmount) || 0;

        if (welcomeBonusAmount > 0) {
          await creditWalletBonus({
            userId: user.id,
            amount: welcomeBonusAmount,
            txnType: "welcome_bonus",
            orderType: "register",
            referBy: referById,
            goldRate: bonusGoldRate,
            metalType: "gold",
            notes: "Welcome bonus on registration",
          });

          welcomeBonusAdded = true;
          console.log(
            `[WELCOME BONUS] User ${user.id} credited ₹${welcomeBonusAmount}`,
          );
        }
      }
    } catch (bonusErr) {
      console.error("[WELCOME BONUS ERROR]", bonusErr);
    }

    // 2) Level bonuses -> referrer chain (only when refer_by was sent)

    try {
      referralBonuses = await giveRegistrationLevelBonuses({
        newUserId: user.id,
        referById,
        settings: referralSettings,
        goldRate: bonusGoldRate,
        metalType: "gold",
      });
    } catch (levelErr) {
      console.error("[REG LEVEL BONUS ERROR]", levelErr);
    }

    // -----------------------------------
    // Call Billing Customer API
    // -----------------------------------
    try {
      const formData = new FormData();
      formData.append("customerName", cleanName);
      formData.append("printName", cleanName);
      formData.append("customerSegments", "app-customer");
      formData.append("customerCode", String(user.id));
      formData.append(
        "countryCode",
        cleanPhoneCode.startsWith("+") ? cleanPhoneCode : `+${cleanPhoneCode}`,
      );
      formData.append("mobileNumber", cleanMobile);
      formData.append("email", cleanEmail || "");

      formData.append("status", "1");
      formData.append("isMobileNumberDuplicateAllowed", "false");
      formData.append("customerCard", "false");

      const billingRes = await fetch(BILLING_CUSTOMER_URL, {
        method: "POST",
        body: formData,
      });

      const billingData = await billingRes.json();
      console.log("[BILLING API RESPONSE]:", billingData);
    } catch (apiErr) {
      console.error("[BILLING API ERROR]:", apiErr.message);
    }

    // -----------------------------------
    // Check JWT Secret
    // -----------------------------------

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");

      return res.status(500).json({
        success: false,
        message: "JWT configuration missing",
      });
    }

    // -----------------------------------
    // Generate App User JWT
    // -----------------------------------

    const token = jwt.sign(
      {
        userId: user.id,
        type: "app_user",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "30d",
      },
    );

    console.log(`[APP REGISTER] User created: ${user.id}, Token generated`);

    const inviteLink = `${INVITE_BASE_URL}/${referralKey}`;

    try {
      await createUserActivity({
        activityType: "REGISTER",
        userId: user.id,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "createUserActivity failed during registration:",
        activityErr.message,
      );
    }

    try {
      await sendNotification({
        message_type: "template",
        purpose: "new_register_welcome",
        userId: Number(user.id),
        email: user.email || undefined,
        mobileNumber: user.phoneNumber || undefined,
        values: {
          REFERRAL_LINK: referralKey,
        },
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });
    } catch (notifyErr) {
      console.error("Welcome register notification failed:", notifyErr.message);
    }

    console.log("Welcome Bonus Added: ", welcomeBonusAdded);

    if (welcomeBonusAdded) {
      try {
        await sendNotification({
          message_type: "template",
          purpose: "new_welcome_bonus",
          userId: Number(user.id),
          email: user.email || undefined,
          mobileNumber: user.phoneNumber || undefined,
          values: {
            CUSTOMER_NAME: cleanName,
            BONUS: `${welcomeBonusAmount.toFixed(2)}`,
            MIN_AMOUNT: "10",
            BUTTON_SUFFIX: inviteLink,
          },
          applicationType: "customer_application",
          source: device_diagnostics_info,
        });
      } catch (notifyErr) {
        console.error("Welcome bonus notification failed:", notifyErr.message);
      }
    }

// ✅ KEEP THIS ONE ONLY
let welcomeScratchCardIssued = false;
let welcomeCardExpiry = "";
let welcomeCard = null;

try {
  welcomeCard = await prisma.$transaction((tx) =>
    issueWelcomeCard(tx, { userId: user.id, registeredAt: user.created })
  );
  welcomeScratchCardIssued = !!welcomeCard;
  if (welcomeCard) {
    welcomeCardExpiry = new Date(welcomeCard.expiresAt).toLocaleDateString("en-GB", {
      day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
    });
  }
} catch (cardErr) {
  console.error("[WELCOME SCRATCH CARD ERROR]", cardErr);
}

if (welcomeScratchCardIssued) {
  sendNotification({
    message_type: "template",
    purpose: "welcome_scratch_card_issued",
    userId: Number(user.id),
    email: user.email || undefined,
    mobileNumber: user.phoneNumber || undefined,
    countryCode: cleanPhoneCode,
    values: { CUSTOMER_NAME: cleanName, EXPIRY_DATE: welcomeCardExpiry },
    data: {
      type: "SCRATCH_CARD_ISSUED",
      order_type: "welcome_scratch",
      scratch_card_id: String(welcomeCard.id),
    },
    applicationType: "customer_application",
    source: device_diagnostics_info,
  })
    .then((r) =>
      console.log("[welcome-scratch] notify:", JSON.stringify({
        sent: r?.deliveryMethod, errors: r?.deliveryErrors,
      })),
    )
    .catch((e) => console.error("Welcome scratch card notification failed:", e.message));
}

    // -----------------------------------
    // Response
    // -----------------------------------

  return res.status(200).json({
  success: true,
  text: "Success",
  message: "Registration successful",
  token: token,
  welcome_bonus_added: welcomeBonusAdded,
  welcome_bonus_amount: welcomeBonusAdded ? welcomeBonusAmount : 0,
  welcome_scratch_card_issued: welcomeScratchCardIssued,
  welcome_card_expiry: welcomeCardExpiry || null,          // ← add
  referral_bonuses: referralBonuses,
      data: {
        id: String(user.id),
        customerId: user.customerId,
        full_name: user.fullName,
        phone_number: user.phoneNumber,
        phone_code: user.phoneCode,
        email: user.email,
        refer_by: user.referBy ? String(user.referBy) : "",
      },
    });
  } catch (err) {
    console.error("App register confirm error:", err);

    if (err.code === "P2002") {
      const field = err.meta?.target?.[0] || "";

      if (field.includes("phoneNumber") || field.includes("phone")) {
        return res.status(409).json({
          success: false,
          message: "Mobile number already registered. Please login.",
        });
      }
      if (field.includes("email")) {
        return res.status(409).json({
          success: false,
          message: "Email already registered. Please login.",
        });
      }
      if (field.includes("customerId")) {
        return res.status(409).json({
          success: false,
          message: "Customer ID conflict. Please try again.",
        });
      }

      return res.status(409).json({
        success: false,
        message: "Account already exists. Please login.",
      });
    }

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

router.post("/app-login", async (req, res) => {
  try {
    const {
      phone_number,
      country_code,
      signature,
      device_diagnostics_info = {},
    } = req.body;
    console.log("[APP LOGIN] body:", req.body);

    const cleanMobile = normalizeMobile(phone_number);

    if (!isValidMobile(cleanMobile)) {
      return res.status(200).json({
        success: false,
        text: "Error",
        message: `Valid mobile number is required (${MOBILE_MIN_LEN}-${MOBILE_MAX_LEN} digits)`,
      });
    }

    const user = await prisma.amigoUsers.findFirst({
      where: {
        AND: [{ phoneNumber: cleanMobile }, { phoneCode: country_code }],
      },
    });

    if (!user) {
      return res.status(200).json({
        success: false,
        text: "Error",
        message: "User not registered.",
      });
    }

    if (user.status !== "1") {
      return res.status(200).json({
        success: false,
        text: "Error",
        message: "Account is disabled.",
      });
    }

    try {
      const saved = await createUserActivity({
        activityType: "LOGIN_OTP_REQUEST",
        userId: user.id,
        orderId: null,
        source: {
          ...device_diagnostics_info,
          channel: req.body.source || null,
        },
      });
      console.log(
        "[APP LOGIN] activity saved:",
        saved?.activityId || "NOT SAVED",
      );
    } catch (activityErr) {
      console.error(
        "createUserActivity failed during login:",
        activityErr.message,
      );
    }

    const testAccount = await getTestAccount(user.id);

    if (testAccount && testAccount.isActive) {
      // if (testAccount.ipAddress) {
      //   let requestIp = req.ip || req.socket?.remoteAddress || null;

      //   // let requestIp = "192.168.31.1"

      //   if (requestIp?.startsWith("::ffff:")) {
      //     requestIp = requestIp.substring(7);
      //   }

      //   const allowedIps = Array.isArray(testAccount.ipAddress)
      //     ? testAccount.ipAddress
      //     : [testAccount.ipAddress];

      //   const isAllowedIp = allowedIps.some((ip) => {
      //     let allowedIp = String(ip).trim();

      //     if (allowedIp.startsWith("::ffff:")) {
      //       allowedIp = allowedIp.substring(7);
      //     }

      //     return allowedIp === requestIp;
      //   });

      //   console.log("Request IP:", requestIp);
      //   console.log("Allowed IPs:", allowedIps);
      //   console.log("Allowed IP:", isAllowedIp);

      //   if (!isAllowedIp) {
      //     return res.status(200).json({
      //       success: false,
      //       text: "Error",
      //       message:
      //         "This test account is not allowed from your current IP address.",
      //     });
      //   }
      // }

      if (!testAccount.staticOtp) {
        const notificationResult = await sendNotification({
          message_type: "otp",
          otp_type: "registration_otp",
          notification_type: "login_otp",
          userId: user.id,
          email: user.email,
          mobileNumber: cleanMobile,
          countryCode: user.phoneCode,
          applicationType: "customer_application",
          source: device_diagnostics_info,
        });

        if (!notificationResult?.success) {
          return res.status(200).json({
            success: false,
            text: "Error",
            message: notificationResult?.message || "Failed to send OTP.",
          });
        }

        return res.status(200).json({
          success: true,
          text: "Success",
          message: "OTP sent to your mobile number / email",
          otp: Number(notificationResult.otp),
          data: {
            id: String(user.id),
            customer_id: user.customerId,
            customer_series: String(user.customerSeries || ""),
            phone_number: user.phoneNumber,
            full_name: user.fullName,
            email: user.email,
            mpin_status: user.mpinStatus === "1" ? "1" : "0",
          },
        });
      }

      const enabledChannels = [
        testAccount.sms && "sms",
        testAccount.email && "email",
        testAccount.whatsapp && "whatsapp",
      ].filter(Boolean);

      console.log(
        `[TEST LOGIN OTP] Phone: ${cleanMobile} → static OTP used. Channels: ${enabledChannels.join(", ") || "none"}`,
      );

      return res.status(200).json({
        success: true,
        text: "Success",
        message: "OTP sent to your mobile number / email",
        otp: Number(testAccount.staticOtp),
        channels_sent: enabledChannels,
        data: {
          id: String(user.id),
          customer_id: user.customerId,
          customer_series: String(user.customerSeries || ""),
          phone_number: user.phoneNumber,
          full_name: user.fullName,
          email: user.email,
          mpin_status: user.mpinStatus === "1" ? "1" : "0",
        },
      });
    }

    const notificationResult = await sendNotification({
      message_type: "otp",
      otp_type: "registration_otp",
      notification_type: "login_otp",
      userId: user.id,
      email: user.email,
      mobileNumber: cleanMobile,
      countryCode: user.phoneCode,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    console.log(
      `[APP LOGIN OTP] Phone: ${cleanMobile} → OTP: ${notificationResult.otp}`,
    );

    if (!notificationResult?.success) {
      return res.status(200).json({
        success: false,
        text: "Error",
        message: notificationResult?.message || "Failed to send OTP.",
      });
    }

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "OTP sent to your mobile number / email",
      otp: Number(notificationResult.otp),
      data: {
        id: String(user.id),
        customer_id: user.customerId,
        customer_series: String(user.customerSeries || ""),
        phone_number: user.phoneNumber,
        full_name: user.fullName,
        email: user.email,
        mpin_status: user.mpinStatus === "1" ? "1" : "0",
      },
    });
  } catch (err) {
    console.error("App login error:", err);
    return res.status(500).json({
      success: false,
      text: err.message,
      message: err.message,
      data: { mpin_status: "0" },
    });
  }
});

router.post("/app-register", async (req, res) => {
  try {
    const {
      email,
      full_name,
      phone_number,
      signature,
      phone_code,
      refer_by,
      device_diagnostics_info = {},
    } = req.body;

    const cleanName = formatName(full_name);
    const cleanEmail = String(email || "")
      .trim()
      .toLowerCase();
    const cleanMobile = normalizeMobile(phone_number);
    const cleanSignature = String(signature || "").trim();
    const cleanPhoneCode = String(phone_code || "91").trim();

    if (!cleanName) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Full name is required",
      });
    }

    if (!isValidMobile(cleanMobile)) {
      return res.status(200).json({
        status: true,
        success: false,
        message: `Valid mobile number is required (${MOBILE_MIN_LEN}-${MOBILE_MAX_LEN} digits)`,
      });
    }

    // if (!cleanSignature) {
    //   return res.status(200).json({
    //     status: true,
    //     success: false,
    //     message: "Signature is required",
    //   });
    // }

    const existingMobile = await prisma.amigoUsers.findFirst({
      where: {
        AND: [{ phoneNumber: cleanMobile }, { phoneCode: cleanPhoneCode }],
      },
    });

    if (existingMobile) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Mobile number already registered. Please login.",
      });
    }

    const emailError = await validateEmail(cleanEmail);
    if (emailError) {
      return res
        .status(200)
        .json({ status: true, success: false, message: emailError });
    }

    const referral = await resolveReferral(refer_by);
    if (!referral.ok) {
      return res
        .status(200)
        .json({ status: true, success: false, message: referral.message });
    }

    if (cleanEmail) {
      const existingEmail = await prisma.amigoUsers.findFirst({
        where: { email: cleanEmail },
      });
      if (existingEmail) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Email already registered. Please login.",
        });
      }
    }

    const notificationResult = await sendNotification({
      message_type: "otp",
      otp_type: "registration_otp",
      userId: null,
      email: cleanEmail,
      mobileNumber: cleanMobile,
      countryCode: cleanPhoneCode,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    if (!notificationResult?.success) {
      return res.status(200).json({
        status: false,
        success: false,
        message:
          notificationResult?.message || "Failed to send registration OTP",
      });
    }

    const otp = notificationResult.otp;
    console.log(
      `[APP REGISTER OTP] Phone: ${cleanPhoneCode}-${cleanMobile} → OTP: ${otp}`,
    );

    try {
      const saved = await createUserActivity({
        activityType: "REGISTER_OTP_REQUEST",
        userId: null,
        orderId: null,
        source: {
          ...device_diagnostics_info,
          channel: req.body.source || null,
          phone: `${cleanPhoneCode}${cleanMobile}`,
        },
      });
      console.log(
        "[APP REGISTER] activity saved:",
        saved?.activityId || "NOT SAVED",
      );
    } catch (activityErr) {
      console.error(
        "createUserActivity failed during register OTP:",
        activityErr.message,
      );
    }

    return res.status(200).json({
      status: true,
      success: true,
      message: "OTP sent your mobile number",
      otp: Number(otp),
      phone_code: cleanPhoneCode,
    });
  } catch (err) {
    console.error("App register OTP error:", err);
    return res
      .status(500)
      .json({ status: false, success: false, message: "Server error" });
  }
});

router.post("/app-register-mpin", async (req, res) => {
  try {
    const { mpin, confirm_mpin, user_id } = req.body;

    // -----------------------------------
    // Validate MPIN
    // -----------------------------------

    if (!mpin || !confirm_mpin) {
      return res.status(400).json({
        success: false,
        mpin_status: "0",
        message: "MPIN and Confirm MPIN are required",
      });
    }

    if (String(mpin).length !== MPIN_LENGTH || !/^\d+$/.test(String(mpin))) {
      return res.status(400).json({
        success: false,
        mpin_status: "0",
        message: `MPIN must be ${MPIN_LENGTH} digits`,
      });
    }

    if (String(mpin) !== String(confirm_mpin)) {
      return res.status(400).json({
        success: false,
        mpin_status: "0",
        message: "MPIN and Confirm MPIN do not match",
      });
    }

    // -----------------------------------
    // User from JWT
    // -----------------------------------

    // const user = req.amigoUsers;

    // if (!user) {
    //   return res.status(401).json({
    //     success: false,
    //     mpin_status: "0",
    //     message: "User not authenticated",
    //   });
    // }

    // -----------------------------------
    // Check verified status
    // -----------------------------------

    // if (user.isVerified !== "1") {
    //   return res.status(400).json({
    //     success: false,
    //     mpin_status: "0",
    //     message: "Mobile number not verified",
    //   });
    // }

    // -----------------------------------
    // Hash MPIN
    // -----------------------------------

    const mpinHash = await bcrypt.hash(String(mpin), 10);

    // -----------------------------------
    // Update MPIN
    // -----------------------------------

    const updatedUser = await prisma.amigoUsers.update({
      where: {
        id: Number(user_id),
      },
      data: {
        mpin: mpinHash,
        mpinStatus: "1",
        modified: new Date(),
      },
    });

    // -----------------------------------
    // Success
    // -----------------------------------

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "MPIN created successfully",
      data: {
        id: String(updatedUser.id),
        customerId: updatedUser.customerId,
        full_name: updatedUser.fullName,
        phone_number: updatedUser.phoneNumber,
        email: updatedUser.email,
        mpin_status: "1",
      },
    });
  } catch (err) {
    console.error("Create MPIN error:", err);

    return res.status(500).json({
      success: false,
      mpin_status: "0",
      message: "Server error",
    });
  }
});

router.post("/app-login-mpin", async (req, res) => {
  try {
    console.log("MPIN login request for user:", req.body?.user_id);

        const {
      mpin,
      user_id,
      fcm_token,
      fai_token,
      device_diagnostics_info,
    } = req.body;

    const diagnostics = device_diagnostics_info || {};

    // 1. Validate required fields
    if (
      mpin === undefined ||
      mpin === null ||
      String(mpin).trim() === "" ||
      !user_id
    ) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User ID and MPIN are required",
        maintenance: false,
      });
    }

    // 2. Validate user ID
    const userId = Number(user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    // 3. Find user
    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid mobile number or MPIN",
        maintenance: false,
      });
    }

    // 4. Check account status
    if (String(user.status) !== "1") {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    // 5. Check test account and verify MPIN
    const testAccount = await getTestAccount(user.id);

    const hasStaticMpin =
      testAccount?.isActive === true &&
      testAccount.staticMpin !== null &&
      testAccount.staticMpin !== undefined &&
      String(testAccount.staticMpin).trim() !== "";

    let match = false;

    if (hasStaticMpin) {
      // Active test account: verify against configured static MPIN
      match = String(mpin) === String(testAccount.staticMpin);

      console.log("[TEST ACCOUNT] Static MPIN verification:", match);
    } else {
      // Regular account: require an enabled, configured MPIN
      if (String(user.mpinStatus) !== "1" || !user.mpin) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Invalid mobile number or MPIN",
          maintenance: false,
        });
      }

      match = await bcrypt.compare(String(mpin), user.mpin);
    }

    if (!match) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid mobile number or MPIN",
        maintenance: false,
      });
    }

    // 6. Update device tokens only when provided
    const tokenUpdates = {};
    if (fcm_token !== undefined && fcm_token !== null) {
      tokenUpdates.fcmToken = String(fcm_token);
    }
    if (fai_token !== undefined && fai_token !== null) {
      tokenUpdates.faiToken = String(fai_token);
    }
    if (Object.keys(tokenUpdates).length > 0) {
      await prisma.amigoUsers.update({
        where: { id: userId },
        data: tokenUpdates,
      });
    }

    // 7. Collect IP information
    let ip = req.ip || req.socket?.remoteAddress || null;

    if (ip?.startsWith("::ffff:")) {
      ip = ip.substring(7);
    }

    const ipV4 = ip && net.isIPv4(ip) ? ip : null;
    const ipV6 = ip && net.isIPv6(ip) ? ip : null;

    // 8. Create login activity log
    await createActivityLog({
      userId: user.id,
      activity: "LOGIN",
      source: "APP",
      requestInfo: {
        ip_v4: ipV4,
        ip_v6: ipV6,
        app_version: diagnostics.app_version || null,
        device_id: diagnostics.device_id || null,
        device_model: diagnostics.device_model || null,
        device_type: diagnostics.device_type || null,
        os_version: diagnostics.os_version || null,
        platform: diagnostics.platform || null,
        browser: diagnostics.browser || null,
        browser_version: diagnostics.browser_version || null,
        user_agent: diagnostics.user_agent || req.headers["user-agent"] || null,
        screen_resolution: diagnostics.screen_resolution || null,
        language: diagnostics.language || null,
        timezone: diagnostics.timezone || null,
        device_memory: diagnostics.device_memory ?? null,
        cpu_cores: diagnostics.cpu_cores ?? null,
        latitude: diagnostics.latitude ?? null,
        longitude: diagnostics.longitude ?? null,
      },
    });

    // 9. Send login acknowledgement
    try {
      const loginAlertResult = await sendNotification({
        message_type: "template",
        purpose: "login_acknowledgement",
        userId: user.id,
        email: user.email,
        mobileNumber: user.phoneNumber,
        countryCode: user.phoneCode,
        applicationType: "customer_application",
        source: diagnostics,
        values: {
          name: user.fullName || "Customer",
          date_time: new Date().toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          }),
          device:
            diagnostics.platform ||
            diagnostics.device_model ||
            "Unknown device",
        },
      });

      console.log("[LOGIN ALERT]", loginAlertResult);
    } catch (notificationError) {
      // A notification failure should not prevent successful login.
      console.error(
        "[LOGIN ALERT ERROR]",
        notificationError.message
      );
    }

    // 10. Get KYC verification status
// 11. Get KYC verification status
const kycDetails = await prisma.amigoUserKyc.findUnique({
  where: { userId },
});

const kycVerificationNeeded =
  String(kycDetails?.kycVerified) === "2" ? "1" : "0";

    // 10. Login success
    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Login successful",
      maintenance: false,
      data: {
        id: String(user.id),
        customerId: user.customerId,
        full_name: user.fullName,
        phone_number: user.phoneNumber,
        phone_code: user.phoneCode,
        email: user.email,
        navigate_home: true,
        kyc_verification_needed: kycVerificationNeeded,
      },
    });
  } catch (err) {
    console.error("MPIN login error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/app-forgot-mpin", async (req, res) => {
  try {
    const { user_id, signature, device_diagnostics_info = {} } = req.body;

    if (!user_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: Number(user_id),
      },
    });

    if (!user) {
      return res.status(404).json({
        status: false,
        success: false,
        message: "No registered account found",
        maintenance: false,
      });
    }

    if (user.mpinStatus !== "1") {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN is not set for this account",
        maintenance: false,
      });
    }

    if (user.status !== "1") {
      return res.status(403).json({
        status: false,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    // --------------------------------------------------------
    // TEST ACCOUNT CHECK
    // --------------------------------------------------------

    const testAccount = await getTestAccount(user.id);

    if (testAccount && testAccount.isActive) {
      // IP RESTRICTION

      // if (testAccount.ipAddress) {
      //   let requestIp = req.ip || req.socket?.remoteAddress || null;

      //   if (requestIp?.startsWith("::ffff:")) {
      //     requestIp = requestIp.substring(7);
      //   }

      //   const allowedIps = Array.isArray(testAccount.ipAddress)
      //     ? testAccount.ipAddress
      //     : [testAccount.ipAddress];

      //   const isAllowedIp = allowedIps.some((ip) => {
      //     let allowedIp = String(ip).trim();

      //     if (allowedIp.startsWith("::ffff:")) {
      //       allowedIp = allowedIp.substring(7);
      //     }

      //     return allowedIp === requestIp;
      //   });

      //   console.log("Request IP:", requestIp);
      //   console.log("Allowed IPs:", allowedIps);
      //   console.log("Allowed IP:", isAllowedIp);

      //   if (!isAllowedIp) {
      //     return res.status(200).json({
      //       success: false,
      //       text: "Error",
      //       message:
      //         "This test account is not allowed from your current IP address.",
      //     });
      //   }
      // }

      if (!testAccount.staticOtp) {
        return res.status(400).json({
          status: false,
          success: false,
          message: "Static OTP not configured for this test account.",
          maintenance: false,
        });
      }

      const enabledChannels = [
        testAccount.sms && "sms",
        testAccount.email && "email",
        testAccount.whatsapp && "whatsapp",
      ].filter(Boolean);

      console.log(
        `[TEST FORGOT MPIN] User: ${user.id} → static OTP used. Channels: ${enabledChannels.join(", ") || "none"}`,
      );

      try {
        await createUserActivity({
          activityType: "forgot_mpin",
          userId: user.id,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityErr) {
        console.error(
          "Forgot MPIN activity creation failed:",
          activityErr.message,
        );
      }

      const notificationResult = await sendNotification({
        message_type: "otp",
        otp_type: "registration_otp",
        notification_type: "forgot_mpin",
        userId: user.id,
        email: user.email,
        mobileNumber: user.phoneNumber,
        countryCode: user.phoneCode,
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });

      console.log(
        `[APP LOGIN OTP] Phone: ${user.phoneNumber} → OTP: ${notificationResult.otp}`,
      );

      if (!notificationResult?.success) {
        return res.status(200).json({
          success: false,
          text: "Error",
          message: notificationResult?.message || "Failed to send OTP.",
        });
      }

      return res.status(200).json({
        status: true,
        success: true,
        message: "OTP sent successfully",
        maintenance: false,
        data: {
          user_id: user.id,
          signature: signature,
          mobile: user.phoneNumber,
          otp: Number(testAccount.staticOtp),
          channels_sent: enabledChannels,
        },
      });
    }

    // --------------------------------------------------------
    // REAL USER — existing flow, unchanged
    // --------------------------------------------------------

    const otpResult = await sendNotification({
      message_type: "otp",
      otp_type: "registration_otp",
      notification_type: "forgot_mpin",
      userId: user.id,
      email: user.email,
      mobileNumber: user.phoneNumber,
      countryCode: user.phoneCode,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    if (!otpResult?.success) {
      return res.status(otpResult?.statusCode || 500).json({
        status: false,
        success: false,
        message: otpResult?.message || "Failed to send OTP",
        maintenance: false,
      });
    }

    const otp = otpResult.otp;

    console.log(`[FORGOT MPIN] User: ${user.id} → OTP: ${otp}`);

    try {
      await createUserActivity({
        activityType: "forgot_mpin",
        userId: user.id,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error(
        "Forgot MPIN activity creation failed:",
        activityErr.message,
      );
    }

    return res.status(200).json({
      status: true,
      success: true,
      message: "OTP sent successfully",
      maintenance: false,
      data: {
        user_id: user.id,
        signature: signature,
        mobile: user.phoneNumber,
        otp: otp,
      },
    });
  } catch (err) {
    console.error("FORGOT MPIN ERROR:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Server error",
      maintenance: false,
    });
  }
});

router.post("/app-reset-mpin", async (req, res) => {
  try {
    const {
      user_id,
      mpin,
      confirm_mpin,
      device_diagnostics_info = {},
    } = req.body;

    // ----------------------------------------
    // 1. Validate User ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    const userId = Number(user_id);

    if (isNaN(userId)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Validate MPIN
    // ----------------------------------------

    if (
      mpin === undefined ||
      mpin === null ||
      confirm_mpin === undefined ||
      confirm_mpin === null
    ) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN and Confirm MPIN are required",
        maintenance: false,
      });
    }

    const newMpin = String(mpin);
    const confirmMpin = String(confirm_mpin);

    // ----------------------------------------
    // 3. Validate MPIN Format
    // ----------------------------------------

    if (!/^\d{4}$/.test(newMpin)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN must be exactly 4 digits",
        maintenance: false,
      });
    }

    if (!/^\d{4}$/.test(confirmMpin)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Confirm MPIN must be exactly 4 digits",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 4. Check MPIN Match
    // ----------------------------------------

    if (newMpin !== confirmMpin) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN and Confirm MPIN do not match",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 5. Find User
    // ----------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return res.status(404).json({
        status: false,
        success: false,
        message: "User not found",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 6. Check User Status
    // ----------------------------------------

    if (String(user.status) !== "1") {
      return res.status(403).json({
        status: false,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 7. Hash New MPIN
    // ----------------------------------------

    const newMpinHash = await bcrypt.hash(newMpin, 10);

    // ----------------------------------------
    // 8. Update User MPIN
    // ----------------------------------------

    await prisma.amigoUsers.update({
      where: {
        id: userId,
      },
      data: {
        mpin: newMpinHash,
        mpinStatus: "1",
      },
    });

    // --------------------------------------------------------
    // 8. SEND WHATSAPP/TEMPLATE + PUSH NOTIFICATIONS
    // --------------------------------------------------------

    const dateTime = new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    // WhatsApp / Template notification
    try {
      const notificationResult = await sendNotification({
        message_type: "template",
        purpose: "mpin_change_update",
        userId: user.id,
        email: user.email,
        mobileNumber: user.phoneNumber,
        countryCode: user.phoneCode,
        applicationType: "customer_application",
        source: device_diagnostics_info,
        values: {
          name: user.fullName || "Customer",
          date_time: dateTime,
        },
      });

      if (!notificationResult?.success) {
        console.error(
          "[MPIN CHANGED TEMPLATE NOTIFICATION FAILED]",
          notificationResult?.message,
        );
      }
    } catch (notificationError) {
      console.error(
        "[MPIN CHANGED TEMPLATE NOTIFICATION ERROR]",
        notificationError.message,
      );
    }

    // Mobile push notification
    try {
      const pushResult = await sendNotification({
        message_type: "push",
        purpose: "mpin_change_update",
        userId: user.id,
        email: user.email,
        mobileNumber: user.phoneNumber,
        countryCode: user.phoneCode,
        applicationType: "customer_application",
        source: device_diagnostics_info,
        values: {
          name: user.fullName || "Customer",
          date_time: dateTime,
        },
      });

      if (!pushResult?.success) {
        console.error(
          "[MPIN CHANGED PUSH NOTIFICATION FAILED]",
          pushResult?.message,
        );
      }
    } catch (pushError) {
      console.error(
        "[MPIN CHANGED PUSH NOTIFICATION ERROR]",
        pushError.message,
      );
    }

    try {
      await createUserActivity({
        activityType: "reset_mpin",
        userId: user.id,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      console.error(
        "Reset MPIN activity creation failed:",
        activityError.message,
      );
    }

    // ----------------------------------------
    // 9. Success
    // ----------------------------------------

    return res.status(200).json({
      status: true,
      success: true,
      message: "MPIN changed successfully",
      maintenance: false,
    });
  } catch (err) {
    console.error("Change MPIN error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to change MPIN",
      maintenance: false,
    });
  }
});

router.post("/app-change-mpin", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      current_mpin,
      mpin,
      confirm_mpin,
      device_diagnostics_info = {},
    } = req.body;

    // ----------------------------------------
    // 1. Validate User ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    const userId = Number(user_id);

    if (isNaN(userId)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Validate Required Fields
    // ----------------------------------------

    if (
      current_mpin === undefined ||
      current_mpin === null ||
      mpin === undefined ||
      mpin === null ||
      confirm_mpin === undefined ||
      confirm_mpin === null
    ) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Current MPIN, MPIN and Confirm MPIN are required",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 3. Convert MPIN values to String
    // ----------------------------------------

    const currentMpin = String(current_mpin);
    const newMpin = String(mpin);
    const confirmMpin = String(confirm_mpin);

    // ----------------------------------------
    // 4. Validate MPIN format
    // ----------------------------------------

    if (!/^\d{4}$/.test(currentMpin)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Current MPIN must be exactly 4 digits",
        maintenance: false,
      });
    }

    if (!/^\d{4}$/.test(newMpin)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "New MPIN must be exactly 4 digits",
        maintenance: false,
      });
    }

    if (!/^\d{4}$/.test(confirmMpin)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Confirm MPIN must be exactly 4 digits",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 5. Check New MPIN and Confirm MPIN
    // ----------------------------------------

    if (newMpin !== confirmMpin) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN and Confirm MPIN do not match",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 6. Find User
    // ----------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
    });

    console.log("User: ", user);

    if (!user) {
      return res.status(404).json({
        status: false,
        success: false,
        message: "User not found",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 7. Check User Status
    // ----------------------------------------

    if (String(user.status) !== "1") {
      return res.status(403).json({
        status: false,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 8. Check Existing MPIN
    // ----------------------------------------

    if (!user.mpin) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "MPIN is not set for this account",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 9. Verify Current MPIN
    // ----------------------------------------

    const currentMpinValid = await bcrypt.compare(currentMpin, user.mpin);

    if (!currentMpinValid) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Current MPIN is incorrect",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 10. Prevent Same MPIN
    // ----------------------------------------

    const sameMpin = await bcrypt.compare(newMpin, user.mpin);

    if (sameMpin) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "New MPIN must be different from current MPIN",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 11. Hash New MPIN
    // ----------------------------------------

    const newMpinHash = await bcrypt.hash(newMpin, 10);

    // ----------------------------------------
    // 12. Update MPIN + Save History
    // ----------------------------------------

    await prisma.$transaction(async (tx) => {
      await tx.amigoUsers.update({
        where: {
          id: userId,
        },
        data: {
          mpin: newMpinHash,
          mpinStatus: "1",
        },
      });

      await tx.amigoChangeMpinHistory.create({
        data: {
          userId: userId,
        },
      });
    });

    try {
      await createUserActivity({
        activityType: "change_mpin",
        userId: user.id,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      console.error(
        "Change MPIN activity creation failed:",
        activityError.message,
      );
    }

    try {
      await sendNotification({
        message_type: "push",
        purpose: "mpin_change",
        userId: user.id,
        applicationType: "customer_application",
        source: device_diagnostics_info,
        values: {
          NAME: user.fullName
        }
      });
    } catch (notifyErr) {
      console.error("MPIN change push notification failed:", notifyErr.message);
    }

    // ----------------------------------------
    // 13. Success Response
    // ----------------------------------------

    return res.status(200).json({
      status: true,
      success: true,
      message: "MPIN changed successfully",
      maintenance: false,
    });
  } catch (err) {
    console.error("Update MPIN error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to change MPIN",
      maintenance: false,
    });
  }
});

router.post("/api/mobileapp/update-language", async (req, res) => {
  try {
    const { language } = req.body;

    if (!SUPPORTED_LANGUAGES.includes(language)) {
      return res.status(400).json({ message: "Unsupported language code" });
    }

    const cleanMobile = normalizeMobile(req.body.mobile);
    if (!cleanMobile) {
      return res.status(400).json({ message: "Mobile number is required" });
    }

    const user = await prisma.appUser.update({
      where: { mobile: cleanMobile },
      data: { language },
    });

    res.json({
      message: "Language updated successfully",
      language: user.language,
    });
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") {
      return res.status(404).json({ message: "User not found" });
    }
    res.status(500).json({ message: "Server error" });
  }
});

function formatLoginTime(date) {
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .formatToParts(new Date(date))
    .reduce((a, p) => ((a[p.type] = p.value), a), {});

  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${String(parts.dayPeriod).toLowerCase()}`;
}

router.post("/app-user-get-login-devices", async (req, res) => {
  try {
    const userId = Number(req.body.user_id ?? req.body.userId);

    if (!userId) {
      return res.status(400).json({
        text: "Failed",
        data: null,
        message: "user_id is required",
      });
    }

    if (!prisma.amigoActivityLog) {
      console.error(
        "Prisma model amigoActivityLog not found. Run: npx prisma generate",
      );
      return res.status(500).json({
        text: "Failed",
        data: null,
        message: "Activity log model is not configured",
      });
    }

    const rows = await prisma.amigoActivityLog.findMany({
      where: {
        userId,
        activity: "LOGIN",
        source: "APP",
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    // show each device only once (latest login). rows without deviceId stay as they are
    const seen = new Set();
    const devices = [];

    for (const r of rows) {
      if (r.deviceId) {
        if (seen.has(r.deviceId)) continue;
        seen.add(r.deviceId);
      }

      devices.push({
        id: String(r.id),
        device_id: r.deviceId || null,
        device_name: r.deviceModel || r.platform || "",
        last_login: formatLoginTime(r.createdAt),
      });
    }

    return res.status(200).json({
      text: "Success",
      data: { devices },
      message: "Fetched successfully",
    });
  } catch (err) {
    console.error("Login Devices Error:", err);
    return res.status(500).json({
      text: "Failed",
      data: null,
      message: "Server error",
    });
  }
});

router.post("/app-user-check-logged-in-device", async (req, res) => {
  try {
    const userId = Number(req.body.user_id ?? req.body.userId);
    const deviceId = String(
      req.body.device_id ?? req.body.deviceId ?? "",
    ).trim();

    if (!userId || !deviceId) {
      return res.status(200).json({ text: "Error" });
    }

    if (!prisma.amigoActivityLog) {
      console.error(
        "Prisma model amigoActivityLog not found. Run: npx prisma generate",
      );
      return res.status(500).json({ text: "Error" });
    }

    // latest LOGIN / LOGOUT of this user on this device
    const last = await prisma.amigoActivityLog.findFirst({
      where: {
        userId,
        deviceId,
        source: "APP",
        activity: { in: ["LOGIN", "LOGOUT"] },
      },
      orderBy: { id: "desc" },
      select: { activity: true },
    });

    if (last && last.activity === "LOGIN") {
      return res.status(200).json({ text: "Success" });
    }

    return res.status(200).json({ text: "Error" });
  } catch (err) {
    console.error("Check Logged In Device Error:", err);
    return res.status(500).json({ text: "Error" });
  }
});

module.exports = router;
