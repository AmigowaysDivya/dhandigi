const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const router = express.Router();
const net = require("net");
const prisma = require("../prisma");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const { getMcxRates } = require("../utils/mcxRates");
const {requireWebUserAuth} = require("../middleware/webAuth")

const formatName = (name) =>
  String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s.])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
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

async function getCurrentGoldRate() {
  // Reject rates older than 10 minutes (set 0 to disable the check)
  const rates = await getMcxRates({ maxAgeMs: 10 * 60 * 1000 });
  const rate = Number(rates?.gold?.["24K"]);

  if (!rate || rate <= 0) {
    throw new Error("INVALID_GOLD_RATE");
  }

  return rate;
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

// ======================================================
// HELPERS
// ======================================================

const cleanString = (value) => {
  if (value === undefined || value === null) {
    return "";
  }

  return String(value).trim();
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const mobileRegex = /^[6-9]\d{9}$/;

const generateCustomerId = () => {
  return `CUS${Date.now()}${crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase()}`;
};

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
const getHasPassword = (password) => {
  return (
    password !== null &&
    password !== undefined &&
    String(password).trim().length > 0
  );
};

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

// ── Email validation ─────────────────────────────────────────
const dns = require("dns").promises;

let PACKAGE_BLOCKED = new Set();
try {
  PACKAGE_BLOCKED = new Set(require("disposable-email-domains"));
} catch (_) {
  console.warn("[email] disposable-email-domains not installed, using local list only");
}

const EMAIL_REGEX =
  /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i;

// Your own list: domains you've seen abusing the app
const BLOCKED_EMAIL_DOMAINS = new Set([
  "wiresummit.com", "turnproxy.com", "pulexpro.com", "shomman.com",
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org",
  "guerrillamailblock.com", "10minutemail.com", "10minutemail.net",
  "tempmail.com", "temp-mail.org", "temp-mail.io", "tempmail.net", "tempail.com",
  "yopmail.com", "yopmail.net", "yopmail.fr", "trashmail.com", "trashmail.net",
  "sharklasers.com", "getnada.com", "nada.email", "dispostable.com",
  "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mailnesia.com",
  "mohmal.com", "emailondeck.com", "burnermail.io", "mintemail.com",
  "spamgourmet.com", "mytemp.email", "tmpmail.org", "tmpmail.net",
  "moakt.com", "mailcatch.com", "inboxkitten.com", "harakirimail.com",
  "33mail.com", "anonaddy.com", "simplelogin.com", "duck.com",
  "mailforspam.com", "spambox.us", "emailfake.com", "fakemail.net",
  "generator.email", "email-fake.com", "luxusmail.org", "vpsorg.com",
]);

// Common typos of big providers -> catch them so users fix them
const TYPO_DOMAINS = {
  "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com",
  "gmail.con": "gmail.com", "gamil.com": "gmail.com", "gmil.com": "gmail.com",
  "gnail.com": "gmail.com", "gmaill.com": "gmail.com", "gmail.in": "gmail.com",
  "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com", "outlook.con": "outlook.com",
};

// Reject obviously fake locals like test@, aaaa@, 123456@
const FAKE_LOCALS = new Set([
  "test", "testing", "demo", "fake", "abc", "asdf", "qwerty", "admin",
  "noreply", "no-reply", "null", "none", "user", "example", "email", "mail",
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
      new Promise((_, rej) => setTimeout(() => rej(new Error("DNS_TIMEOUT")), 3000)),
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
      console.warn(`[email] MX check inconclusive for ${domain}: ${e.code || e.message}`);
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
    if (BLOCKED_EMAIL_DOMAINS.has(candidate) || PACKAGE_BLOCKED.has(candidate)) {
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

// // ── Referral validation ──────────────────────────────────────
// // Optional. Empty -> { ok: true, referById: null }. Non-empty but unknown -> error.
// async function resolveReferral(rawReferBy) {
//   const code = String(rawReferBy || "").trim();
//   if (!code) return { ok: true, referById: null };

//   const referrer = await prisma.amigoUsers.findFirst({
//     where: { OR: [{ referralKey: code }, { customerId: code }] },
//     select: { id: true },
//   });
//   if (!referrer) return { ok: false, message: "Invalid referral code" };
//   return { ok: true, referById: referrer.id };
// }

router.post("/web-register", async (req, res) => {
  try {
    // ============================================================
    // REQUEST DATA
    // ============================================================

    const fullName = cleanString(req.body?.fullName);

    const phoneCode = cleanString(
      req.body?.phoneCode || "+91"
    );

    const phoneNumber = cleanString(
      req.body?.phoneNumber
    );

    const email = cleanString(
      req.body?.email
    ).toLowerCase();

    const password = cleanString(
      req.body?.password
    );

    const termsAccepted = req.body?.termsAccepted;

    // ============================================================
    // VALIDATION
    // ============================================================

    if (!fullName) {
      return res.status(400).json({
        success: false,
        message: "Full name is required",
      });
    }

    if (!phoneCode) {
      return res.status(400).json({
        success: false,
        message: "Phone code is required",
      });
    }

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: "Mobile number is required",
      });
    }

    if (!mobileRegex.test(phoneNumber)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10 digit mobile number",
      });
    }


    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email address is required",
      });
    }

    // Validate email format, disposable domains, typos,
    // fake local parts, and domain mail capability.
    const emailValidationError = await validateEmail(email);

    if (emailValidationError) {
      return res.status(400).json({
        success: false,
        message: emailValidationError,
        field: "email",
      });
    }


    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 6 characters",
      });
    }

    if (
      termsAccepted !== true &&
      termsAccepted !== "true" &&
      termsAccepted !== 1 &&
      termsAccepted !== "1"
    ) {
      return res.status(400).json({
        success: false,
        message: "Please accept the Terms & Conditions",
      });
    }

    // ============================================================
    // CHECK EXISTING USER
    // ============================================================

    const existingUser =
      await prisma.amigoUsers.findFirst({
        where: {
          OR: [
            {
              phoneNumber: phoneNumber,
            },
            {
              email: email,
            },
          ],
        },
      });

    // ============================================================
    // EXISTING USER
    // ============================================================

    if (existingUser) {
      const hasPassword = getHasPassword(
        existingUser.password
      );

      // ----------------------------------------------------------
      // EXISTING USER + PASSWORD EXISTS
      // ----------------------------------------------------------

      if (hasPassword) {
        return res.status(409).json({
          success: false,
          accountExists: true,
          requiresPasswordSetup: false,
          message:
            "An account already exists with this email or mobile number. Please login.",
          data: {
            id: existingUser.id,
            customerId: existingUser.customerId,
            fullName: existingUser.fullName,
            email: existingUser.email,
            phoneCode: existingUser.phoneCode,
            phoneNumber: existingUser.phoneNumber,
            status: existingUser.status,
            isVerified: existingUser.isVerified,
          },
        });
      }

      // ----------------------------------------------------------
      // EXISTING USER WITHOUT PASSWORD
      // ----------------------------------------------------------
      //
      // This is an existing customer created by admin/shop/etc.
      //
      // Do NOT create another user.
      //
      // Continue with your existing password setup flow.
      //

      return res.status(200).json({
        success: true,
        accountExists: true,
        requiresPasswordSetup: true,
        message:
          "Your account already exists. Please verify your mobile number and set your password.",
        data: {
          id: existingUser.id,
          customerId: existingUser.customerId,
          fullName: existingUser.fullName,
          email: existingUser.email,
          phoneCode: existingUser.phoneCode,
          phoneNumber: existingUser.phoneNumber,
          status: existingUser.status,
          isVerified: existingUser.isVerified,
        },
      });
    }

    // ============================================================
    // NEW USER
    // ============================================================
    //
    // IMPORTANT:
    //
    // DO NOT CREATE DATABASE USER HERE.
    //
    // We only send OTP.
    //
    // The user will be inserted only after OTP verification.
    // ============================================================

    const REGISTER_OTP_PURPOSE = "registration_otp";

    let otpResponse = null;

    try {
      otpResponse = await sendNotification({
        message_type: "otp",

        otp_type: REGISTER_OTP_PURPOSE,

        // New user does not have a DB userId yet.
        userId: null,

        purpose: REGISTER_OTP_PURPOSE,

        email: email,

        mobileNumber: phoneNumber,

        // Keep registration information with OTP
        // if your OTP implementation supports values.
        values: {
          fullName,
          phoneCode,
          phoneNumber,
          email,
          password,
          termsAccepted: true,
        },
      });

      console.log(
        "========================================"
      );

      console.log(
        "WEB REGISTER OTP SEND"
      );

      console.log(
        "Phone:",
        phoneNumber
      );

      console.log(
        "Email:",
        email
      );

      console.log(
        "Purpose:",
        REGISTER_OTP_PURPOSE
      );

      console.log(
        "OTP Response:",
        otpResponse
      );

      console.log(
        "========================================"
      );

    } catch (otpError) {
      console.error(
        "WEB REGISTER OTP SEND ERROR:",
        otpError?.message
      );

      return res.status(500).json({
        success: false,
        accountCreated: false,
        otpSent: false,
        message:
          "Unable to send registration OTP.",
        error:
          otpError?.message || null,
      });
    }

    // ============================================================
    // OTP SEND FAILED
    // ============================================================

    if (!otpResponse?.success) {
      console.error(
        "WEB REGISTER OTP FAILED:",
        otpResponse?.message
      );

      return res.status(
        otpResponse?.statusCode >= 400 &&
          otpResponse?.statusCode < 600
          ? otpResponse.statusCode
          : 500
      ).json({
        success: false,
        accountCreated: false,
        otpSent: false,
        message:
          otpResponse?.message ||
          "Unable to send registration OTP.",
        error:
          otpResponse?.error || null,
      });
    }

    // ============================================================
    // OTP SENT SUCCESSFULLY
    // ============================================================

    return res.status(200).json({
      success: true,

      accountExists: false,

      accountCreated: false,

      otpSent: true,

      otpVerified: false,

      registrationCompleted: false,

      message:
        "OTP sent successfully to your mobile number. Please verify the OTP to complete registration.",

      data: {
        verification: {
          method: "PHONE",

          purpose: REGISTER_OTP_PURPOSE,

          identifier: phoneNumber,

          expiresIn: 300,
        },
      },
    });

  } catch (error) {
    // ============================================================
    // ERROR LOG
    // ============================================================

    console.error(
      "========================================"
    );

    console.error(
      "WEB CUSTOMER REGISTER ERROR"
    );

    console.error(
      "MESSAGE:",
      error?.message
    );

    console.error(
      "CODE:",
      error?.code
    );

    console.error(
      "META:",
      error?.meta
    );

    console.error(
      "STACK:",
      error?.stack
    );

    console.error(
      "========================================"
    );

    // ============================================================
    // PRISMA UNIQUE CONSTRAINT
    // ============================================================

    if (error?.code === "P2002") {
      return res.status(409).json({
        success: false,
        message:
          "Mobile number or email already exists",
        errorCode: error.code,
        error: error.meta || null,
      });
    }

    // ============================================================
    // SERVER ERROR
    // ============================================================

    return res.status(500).json({
      success: false,
      message:
        error?.message ||
        "Unable to start registration",
      errorCode:
        error?.code || null,
    });
  }
});

// ==========================================================
// GET /web-user/savings
// Returns the logged-in user's gold & silver savings (grams)
// ==========================================================
router.get("/web-user/savings", requireWebUserAuth, async (req, res) => {
  try {
    // use whichever helper you already use to read the user id
    const userId = Number(
      typeof getAuthUserId === "function"
        ? getAuthUserId(req)
        : req.user?.id || req.user?.userId
    );

    if (!userId) {
      return res
        .status(401)
        .json({ success: false, message: "Unauthorized" });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { goldSavings: true, silverSavings: true },
    });

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Prisma Decimal -> plain number
    const gold = Number(user.goldSavings ?? 0);
    const silver = Number(user.silverSavings ?? 0);

    return res.json({
      success: true,
      data: {
        goldSavings: Number.isFinite(gold) ? gold : 0,
        silverSavings: Number.isFinite(silver) ? silver : 0,
      },
    });
  } catch (error) {
    console.error("web-user/savings error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load savings" });
  }
});

function safeParseJson(value) {
  if (value == null) return null;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return null;
  const t = value.trim();
  if (!t || t === "null") return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

// Returns { full: [10-digit numbers], tails: [last-4 of masked numbers] }
function extractMobilesFromRecord(record) {
  const full = new Set();
  const tails = new Set();

  const addValue = (v) => {
    const s = String(v ?? "");
    if (!s) return;
    const digits = s.replace(/\D/g, "");

    if (s.includes("*")) {
      // masked, e.g. "91***5345" or "***5345"
      if (digits.length >= 4) tails.add(digits.slice(-4));
    } else if (digits.length >= 10) {
      full.add(digits.slice(-10));
    }
  };

  // 1) direct columns
  [
    "mobile",
    "mobileNumber",
    "phoneNumber",
    "phone",
    "recipient",
    "to",
    "number",
  ].forEach((k) => addValue(record[k]));

  // 2) source JSON
  const source = safeParseJson(record.source);
  if (source && typeof source === "object") {
    addValue(source.mobile);
    addValue(source.phoneNumber);
    addValue(source.phone);
    addValue(source.mobileNumber);
  }

  // 3) apiResponse -> MessageData[].Number (may be masked / double-encoded)
  let apiResponse = safeParseJson(record.apiResponse);
  if (typeof apiResponse === "string") apiResponse = safeParseJson(apiResponse);
  if (apiResponse && Array.isArray(apiResponse.MessageData)) {
    apiResponse.MessageData.forEach((m) => addValue(m?.Number));
  }

  // 4) last resort: scan the whole record as text
  const raw = JSON.stringify(record);

  const reFull = /(?<![\d*])(?:\+?91)?([6-9]\d{9})(?!\d)/g;
  let m;
  while ((m = reFull.exec(raw)) !== null) full.add(m[1]);

  const reMasked = /\*{2,}(\d{4})(?!\d)/g;
  while ((m = reMasked.exec(raw)) !== null) tails.add(m[1]);

  return { full: [...full], tails: [...tails] };
}

router.post("/web-register/verify-otp", async (req, res) => {
  const fail = (status, message, extra = {}) =>
    res.status(status).json({
      success: false,
      otpVerified: false,
      accountCreated: false,
      registrationCompleted: false,
      message,
      ...extra,
    });

  try {
    // ----------------------------------------------------------
    // REQUEST DATA
    // ----------------------------------------------------------
    const fullName = cleanString(req.body?.fullName);

    // Stored WITHOUT "+" so it matches app-register (e.g. "91")
    const phoneCode =
      String(req.body?.phoneCode || "91").replace(/\D/g, "") || "91";

    const cleanPhoneNumber = String(cleanString(req.body?.phoneNumber) || "")
      .replace(/\D/g, "")
      .slice(-10);

    const email = cleanString(req.body?.email).toLowerCase();
    const password = cleanString(req.body?.password);
    const otp = cleanString(req.body?.otp);
    const termsAccepted = req.body?.termsAccepted;

    const cleanReferBy = cleanString(
      req.body?.referBy || req.body?.refer_by || req.body?.referralCode || ""
    );

    const cleanName = formatName(fullName);

    // ----------------------------------------------------------
    // VALIDATION
    // ----------------------------------------------------------
    if (!fullName) return fail(400, "Full name is required");

    if (!cleanPhoneNumber) return fail(400, "Mobile number is required");

    if (!/^[6-9]\d{9}$/.test(cleanPhoneNumber)) {
      return fail(400, "Enter a valid 10 digit mobile number");
    }

    if (!email) return fail(400, "Email address is required");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return fail(400, "Enter a valid email address");
    }

    if (!password) return fail(400, "Password is required");

    if (password.length < 6) {
      return fail(400, "Password must contain at least 6 characters");
    }

    if (!otp) return fail(400, "OTP is required");

    if (!/^\d{4,6}$/.test(otp)) return fail(400, "Enter a valid OTP");

    if (
      termsAccepted !== true &&
      termsAccepted !== "true" &&
      termsAccepted !== 1 &&
      termsAccepted !== "1"
    ) {
      return fail(400, "Please accept the Terms & Conditions");
    }

    // ----------------------------------------------------------
    // OTP SETTINGS (must match what /web-register sends)
    // ----------------------------------------------------------
    const OTP_PURPOSE = "registration_otp";
    const OTP_EXPIRY_MINUTES = 5;
    const expiryTime = new Date(Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000);

    console.log("\n==================================================");
    console.log("WEB REGISTER VERIFY OTP | mobile:", cleanPhoneNumber);
    console.log("==================================================");

    // ----------------------------------------------------------
    // EXISTING USER CHECK
    // ----------------------------------------------------------
    const existingUser = await prisma.amigoUsers.findFirst({
      where: {
        OR: [{ phoneNumber: cleanPhoneNumber }, { email: email }],
      },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        accountExists: true,
        otpVerified: false,
        accountCreated: false,
        registrationCompleted: false,
        message:
          "An account already exists with this email or mobile number. Please login.",
        data: {
          id: existingUser.id,
          customerId: existingUser.customerId,
        },
      });
    }

    // ----------------------------------------------------------
    // REFERRER (validated BEFORE the OTP is consumed)
    // ----------------------------------------------------------
    let referById = null;

    if (cleanReferBy) {
      const referrer = await prisma.amigoUsers.findFirst({
        where: {
          OR: [{ referralKey: cleanReferBy }, { customerId: cleanReferBy }],
        },
        select: { id: true },
      });

      if (!referrer) return fail(400, "Invalid referral code");

      referById = referrer.id;
    }

    // ----------------------------------------------------------
    // FIND OTP RECORD
    // ----------------------------------------------------------
    const otpRecords = await prisma.AmigoSmsNotificationLog.findMany({
      where: {
        notificationType: OTP_PURPOSE,
        createdAt: { gte: expiryTime },
      },
      orderBy: { createdAt: "desc" },
    });

    console.log("REGISTER OTP RECORDS FOUND:", otpRecords.length);

    let otpRecord = null;
    const last4 = cleanPhoneNumber.slice(-4);
    const enteredOtp = String(otp).trim();

    for (const record of otpRecords) {
      const { full, tails } = extractMobilesFromRecord(record);

      // exact match when the full number is stored
      if (full.includes(cleanPhoneNumber)) {
        otpRecord = record;
        break;
      }

      // masked number: match last 4 digits AND the OTP value
      if (
        full.length === 0 &&
        tails.includes(last4) &&
        String(record.otp || "").trim() === enteredOtp
      ) {
        otpRecord = record;
        break;
      }
    }

    if (!otpRecord) {
      try {
        const latest = await prisma.AmigoSmsNotificationLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 5,
        });
        console.error(
          "NO REGISTER OTP FOUND FOR:",
          cleanPhoneNumber,
          "| window start:",
          expiryTime.toISOString(),
          "| server now:",
          new Date().toISOString()
        );
        console.error(
          "LATEST 5 LOGS:",
          latest.map((r) => ({
            id: r.id,
            type: r.notificationType,
            status: r.notificationStatus,
            createdAt: r.createdAt,
            ...extractMobilesFromRecord(r),
          }))
        );
      } catch (dbgErr) {
        console.error("DEBUG LOG ERROR:", dbgErr?.message);
      }

      return fail(
        400,
        "No valid OTP found for this mobile number. Please request a new OTP."
      );
    }

    // ----------------------------------------------------------
    // OTP STATUS + VALUE
    // ----------------------------------------------------------
    const notificationStatus = String(otpRecord.notificationStatus || "")
      .trim()
      .toLowerCase();

    if (["used", "verified", "expired"].includes(notificationStatus)) {
      return fail(
        400,
        "This OTP has already been used. Please request a new OTP."
      );
    }

    const storedOtp = String(otpRecord.otp || "").trim();

    if (!storedOtp || storedOtp !== enteredOtp) {
      return fail(400, "Invalid OTP.");
    }

    console.log("REGISTER OTP VERIFIED");

    // ----------------------------------------------------------
    // HASH PASSWORD
    // ----------------------------------------------------------
    const hashedPassword = await bcrypt.hash(password, 10);

    // ----------------------------------------------------------
    // TRANSACTION: customer id + user + profile + mark OTP verified
    // ----------------------------------------------------------
    const result = await prisma.$transaction(async (tx) => {
      const customerPrefix = await tx.amigoChitOrderPrefix.findFirst({
        where: { title: "Customer" },
      });

      if (!customerPrefix) throw new Error("CUSTOMER_PREFIX_NOT_FOUND");

      const lastCustomer = await tx.amigoUsers.findFirst({
        where: { customerSeries: { not: null } },
        orderBy: { customerSeries: "desc" },
        select: { customerSeries: true },
      });

      const startingNumber = Number(customerPrefix.startingNumber || 1);
      const lastNumber =
        lastCustomer?.customerSeries != null
          ? Number(lastCustomer.customerSeries)
          : 0;

      const nextNumber = Math.max(lastNumber + 1, startingNumber);
      const customerId = buildPrefixedId(customerPrefix, nextNumber);

      const referralKey = await generateReferralKey();

      const user = await tx.amigoUsers.create({
        data: {
          customerId: customerId,
          fullName: fullName,
          email: email,
          phoneCode: phoneCode,
          phoneNumber: cleanPhoneNumber,
          password: hashedPassword,
          referralKey: referralKey,
          referBy: referById,
          status: "1",
          // Verification happens through KYC, not at registration.
          isVerified: "0",
          source: "ECOMMERCE",
          customerSeries: nextNumber,
          created: new Date(),
          modified: new Date(),
        },
      });

      console.log("USER CREATED:", user.id);

      const profile = await tx.amigoUserProfile.create({
        data: { userId: user.id },
      });

      console.log("USER PROFILE CREATED:", profile.userId);

      await tx.AmigoSmsNotificationLog.update({
        where: { id: otpRecord.id },
        data: { notificationStatus: "verified" },
      });

      console.log("OTP MARKED VERIFIED:", otpRecord.id);

      return { user, profile };
    });

    const user = result.user;

    // ----------------------------------------------------------
    // REFERRAL SETTINGS + BONUSES (never block registration)
    // ----------------------------------------------------------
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

    let bonusGoldRate = null;
    try {
      bonusGoldRate = await getCurrentGoldRate();
    } catch (rateErr) {
      console.error("[BONUS GOLD RATE ERROR]", rateErr.message);
    }

    // 1) Welcome bonus -> new user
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
            `[WELCOME BONUS] User ${user.id} credited ₹${welcomeBonusAmount}`
          );
        }
      }
    } catch (bonusErr) {
      console.error("[WELCOME BONUS ERROR]", bonusErr);
    }

    // 2) Level bonuses -> referrer chain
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

    // ----------------------------------------------------------
    // BILLING CUSTOMER API
    // ----------------------------------------------------------
    try {
      const formData = new FormData();
      formData.append("customerName", cleanName);
      formData.append("printName", cleanName);
      formData.append("customerSegments", "app-customer");
      formData.append("customerCode", String(user.id));
      formData.append("countryCode", `+${phoneCode}`);
      formData.append("mobileNumber", cleanPhoneNumber);
      formData.append("email", email || "");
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

    // ----------------------------------------------------------
    // REGISTER ACTIVITY
    // ----------------------------------------------------------
    const activitySource = {
      source: "WEBSITE",
      email: user.email,
      phoneCode: user.phoneCode,
      phoneNumber: user.phoneNumber,
    };

    try {
      await createUserActivity({
        activityType: "REGISTER",
        userId: user.id,
        orderId: null,
        source: activitySource,
      });
    } catch (activityErr) {
      console.error("CREATE REGISTER ACTIVITY ERROR:", activityErr?.message);
    }

    // ----------------------------------------------------------
    // WELCOME BONUS NOTIFICATION
    // ----------------------------------------------------------
    if (welcomeBonusAdded) {
      try {
        await sendNotification({
          message_type: "template",
          purpose: "new_welcome_bonus",
          userId: Number(user.id),
          email: user.email || undefined,
          mobileNumber: user.phoneNumber || undefined,
          values: {
            BONUS: `₹${welcomeBonusAmount.toFixed(2)}`,
            WELCOME_BONUS_AMOUNT: welcomeBonusAmount.toFixed(2),
            BUTTON_SUFFIX: `https://dhandigi.dhandigigold.com/api/app-invite-friends/${user.referralKey}`,
          },
          applicationType: "customer_application",
          source: activitySource,
        });
      } catch (notifyErr) {
        console.error("Welcome bonus notification failed:", notifyErr.message);
      }
    }

    // ----------------------------------------------------------
    // SUCCESS
    // ----------------------------------------------------------
    return res.status(201).json({
      success: true,
      accountExists: false,
      accountCreated: true,
      otpVerified: true,
      registrationCompleted: true,
      requiresPasswordSetup: false,
      message: "Registration completed successfully.",
      welcomeBonusAdded,
      welcomeBonusAmount: welcomeBonusAdded ? welcomeBonusAmount : 0,
      referralBonuses,
      data: {
        id: user.id,
        customerId: user.customerId,
        fullName: user.fullName,
        email: user.email,
        phoneCode: user.phoneCode,
        phoneNumber: user.phoneNumber,
        referralKey: user.referralKey,
        referBy: user.referBy ? String(user.referBy) : "",
        status: user.status,
        isVerified: user.isVerified,
        created: user.created,
      },
    });
  } catch (error) {
    console.error("WEB REGISTER VERIFY OTP ERROR:", error?.message);

    if (error?.code === "P2002") {
      const field = String(error.meta?.target?.[0] || "");
      let message = "Mobile number or email already exists.";

      if (field.includes("phone")) {
        message = "Mobile number already registered. Please login.";
      } else if (field.includes("email")) {
        message = "Email already registered. Please login.";
      } else if (field.includes("customerId")) {
        message = "Customer ID conflict. Please try again.";
      }

      return fail(409, message, {
        errorCode: error.code,
        error: error.meta || null,
      });
    }

    return fail(500, error?.message || "Unable to complete registration.", {
      errorCode: error?.code || null,
      error: error?.meta || null,
    });
  }
});


router.post("/web-login-check", async (req, res) => {
  try {
    const identifier = cleanString(req.body?.identifier);
    const { device_diagnostics_info, userId } = req.body;
    const deviceInfo = device_diagnostics_info;
    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: "Email address or phone number is required",
      });
    }

    const isMobile = mobileRegex.test(identifier);
    const isEmail = emailRegex.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address or 10-digit phone number",
      });
    }

    // ==================================================
    // FIND USER
    // ==================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: identifier,
        }
        : {
          email: identifier.toLowerCase(),
        },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        accountExists: false,
        requiresPasswordSetup: false,
        message: "No account found. Please sign up first.",
      });
    }

    // ==================================================
    // CHECK PASSWORD
    // ==================================================

    const hasPassword = getHasPassword(user.password);

    // ==================================================
    // PASSWORD MISSING
    // ==================================================

    if (!hasPassword) {
      try {
        const otpResponse = await sendNotification({
          message_type: "otp",
          otp_type: isMobile ? "PHONE" : "EMAIL",
          userId: user.id,
          purpose: "PASSWORD_SETUP", // or "LOGIN" depending on your backend purposes
          email: user.email,
          mobileNumber: user.phoneNumber,
          values: {
            NAME: user.fullName,
          },
        });

        console.log("Login Check OTP response:", otpResponse);
      } catch (notifyErr) {
        console.error("Login Check OTP failed:", notifyErr.message);
      }
      return res.status(200).json({
        success: true,
        accountExists: true,
        requiresPasswordSetup: true,
        message:
          "Password has not been set for this account. Verify your email or mobile number to create a password.",
        data: {
          id: user.id,
          customerId: user.customerId,
          fullName: user.fullName,
          email: user.email,
          phoneCode: user.phoneCode,
          phoneNumber: user.phoneNumber,
          loginOptions: {
            otp: true,
            password: false,
          },
        },
      });
    }

    // ==================================================
    // PASSWORD EXISTS
    // ==================================================

    return res.status(200).json({
      success: true,
      accountExists: true,
      requiresPasswordSetup: false,
      message: "Account found",
      data: {
        id: user.id,
        customerId: user.customerId,
        fullName: user.fullName,
        email: user.email,
        phoneCode: user.phoneCode,
        phoneNumber: user.phoneNumber,
        loginOptions: {
          otp: true,
          password: true,
        },
      },
    });
  } catch (error) {
    console.error("LOGIN CHECK ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to process login. Please try again.",
      errorCode: error?.code || null,
    });
  }
});

// ======================================================
// PASSWORD SETUP OTP ROUTE (Email via sendEmail / Mobile via sendOTP)
//
// POST /api/password-set/otp
//
// action = send
// action = verify
// ======================================================

// ============================================================
// WEB PASSWORD SET - SEND OTP
// POST /web-password-set/send-otp
// ============================================================

router.post("/web-password-set/send-otp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(req.body?.identifier);

    const deviceInfo =
      req.body?.device_diagnostics_info || {};

    // ========================================================
    // OTP PURPOSE
    //
    // IMPORTANT:
    // This value MUST be the same value stored in
    // notificationType by sendOTP().
    //
    // Your current notification service uses:
    // "Login OTP"
    // ========================================================

    const OTP_PURPOSE = "Login OTP";

    // ========================================================
    // APPLICATION TYPE
    // ========================================================

    const APPLICATION_TYPE = "customer_website";

    // ========================================================
    // 1. VALIDATE IDENTIFIER
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message:
          "Email address or phone number is required",
      });
    }

    // ========================================================
    // 2. IDENTIFY PHONE / EMAIL
    // ========================================================

    const isMobile = mobileRegex.test(identifier);

    const isEmail = emailRegex.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid email address or 10-digit phone number",
      });
    }

    // ========================================================
    // 3. NORMALIZE IDENTIFIER
    // ========================================================

    const normalizedIdentifier = isMobile
      ? identifier.trim()
      : identifier.trim().toLowerCase();

    // ========================================================
    // 4. FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: normalizedIdentifier,
        }
        : {
          email: normalizedIdentifier,
        },
    });

    // ========================================================
    // 5. USER NOT FOUND
    // ========================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    // ========================================================
    // 6. CHECK USER STATUS
    // ========================================================

    if (
      user.status !== undefined &&
      user.status !== null &&
      String(user.status) !== "1"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Please contact support.",
      });
    }

    // ========================================================
    // 7. CHECK PASSWORD
    // ========================================================

    const hasPassword = getHasPassword(user.password);

    if (hasPassword) {
      return res.status(400).json({
        success: false,
        requiresPasswordSetup: false,
        message:
          "Password has already been set. Please use normal password login.",
      });
    }

    // ========================================================
    // 8. CHECK REGISTERED CONTACT
    // ========================================================

    if (isMobile && !user.phoneNumber) {
      return res.status(400).json({
        success: false,
        message:
          "Registered mobile number is not available.",
      });
    }

    if (isEmail && !user.email) {
      return res.status(400).json({
        success: false,
        message:
          "Registered email address is not available.",
      });
    }

    // ========================================================
    // 9. SEND OTP
    // ========================================================

    console.log(
      "================================================"
    );
    console.log(
      "WEB PASSWORD SET - SEND OTP"
    );
    console.log(
      "USER ID:",
      user.id
    );
    console.log(
      "IDENTIFIER:",
      normalizedIdentifier
    );
    console.log(
      "OTP PURPOSE:",
      OTP_PURPOSE
    );
    console.log(
      "APPLICATION TYPE:",
      APPLICATION_TYPE
    );
    console.log(
      "================================================"
    );

    const notificationResult = await sendNotification({
      message_type: "otp",

      // IMPORTANT:
      // Must remain "Login OTP" because this is what
      // sendOTP() stores in notificationType.
      otp_type: OTP_PURPOSE,

      userId: user.id,

      email: user.email || null,

      mobileNumber: user.phoneNumber || null,

      applicationType: APPLICATION_TYPE,

      source: JSON.stringify(deviceInfo),
    });

    // ========================================================
    // 10. NOTIFICATION FAILED
    // ========================================================

    if (!notificationResult?.success) {
      return res.status(
        notificationResult?.statusCode || 500
      ).json({
        success: false,

        message:
          notificationResult?.message ||
          "Failed to send OTP.",

        deliveryErrors:
          notificationResult?.deliveryErrors || [],
      });
    }

    // ========================================================
    // 11. OTP EXPIRY
    // ========================================================

    const expiresInMinutes =
      Number(
        notificationResult?.expiresInMinutes
      ) || 5;

    // ========================================================
    // 12. SUCCESS
    // ========================================================

    return res.status(200).json({
      success: true,

      message: isMobile
        ? "OTP sent to your registered mobile number"
        : "OTP sent to your registered email address",

      data: {
        userId: user.id,

        verificationMethod: isMobile
          ? "PHONE"
          : "EMAIL",

        identifier: normalizedIdentifier,

        expiresIn:
          expiresInMinutes * 60,

        expiresInMinutes,

        deliveryMethod:
          notificationResult?.deliveryMethod || [],
      },
    });
  } catch (error) {
    console.error(
      "=========================================="
    );

    console.error(
      "WEB PASSWORD SET SEND OTP ERROR"
    );

    console.error(
      "MESSAGE:",
      error?.message
    );

    console.error(
      "CODE:",
      error?.code
    );

    console.error(
      "META:",
      error?.meta
    );

    console.error(
      "STACK:",
      error?.stack
    );

    console.error(
      "=========================================="
    );

    return res.status(500).json({
      success: false,

      message:
        error?.message ||
        "Unable to send password setup OTP.",

      errorCode:
        error?.code || null,
    });
  }
});


// ============================================================
// WEB PASSWORD SET - VERIFY OTP
// POST /web-password-set/verify-otp
// ============================================================

router.post("/web-password-set/verify-otp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(
      req.body?.identifier
    );

    const otp = cleanString(
      req.body?.otp
    );

    // ========================================================
    // OTP PURPOSE
    //
    // IMPORTANT:
    // MUST MATCH SEND OTP API AND sendOTP().
    //
    // SEND API:
    // "Login OTP"
    //
    // Therefore VERIFY API:
    // "Login OTP"
    // ========================================================

    const OTP_PURPOSE = "Login OTP";

    // ========================================================
    // APPLICATION TYPE
    // ========================================================

    const APPLICATION_TYPE = "customer_website";

    // ========================================================
    // OTP EXPIRY
    // ========================================================

    const OTP_EXPIRY_MINUTES = 5;

    // ========================================================
    // 1. VALIDATE IDENTIFIER
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message:
          "Email address or phone number is required",
      });
    }

    // ========================================================
    // 2. VALIDATE OTP
    // ========================================================

    if (!otp) {
      return res.status(400).json({
        success: false,
        message: "OTP is required",
      });
    }

    if (!/^\d{4}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 4-digit OTP",
      });
    }

    // ========================================================
    // 3. IDENTIFY PHONE / EMAIL
    // ========================================================

    const isMobile = mobileRegex.test(identifier);

    const isEmail = emailRegex.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid email address or 10-digit phone number",
      });
    }

    // ========================================================
    // 4. NORMALIZE IDENTIFIER
    // ========================================================

    const normalizedIdentifier = isMobile
      ? identifier.trim()
      : identifier.trim().toLowerCase();

    // ========================================================
    // 5. FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: normalizedIdentifier,
        }
        : {
          email: normalizedIdentifier,
        },
    });

    // ========================================================
    // 6. USER NOT FOUND
    // ========================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    // ========================================================
    // 7. CHECK USER STATUS
    // ========================================================

    if (
      user.status !== undefined &&
      user.status !== null &&
      String(user.status) !== "1"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Please contact support.",
      });
    }

    // ========================================================
    // 8. CHECK PASSWORD
    // ========================================================

    const hasPassword = getHasPassword(
      user.password
    );

    if (hasPassword) {
      return res.status(400).json({
        success: false,
        requiresPasswordSetup: false,
        message:
          "Password has already been set. Please use normal password login.",
      });
    }

    // ========================================================
    // 9. CALCULATE OTP EXPIRY
    // ========================================================

    const expiryTime = new Date(
      Date.now() -
      OTP_EXPIRY_MINUTES * 60 * 1000
    );

    let verifiedChannel = null;

    // ========================================================
    // 10. MOBILE OTP
    // ========================================================

    if (isMobile) {
      // ======================================================
      // 10A. CHECK SMS OTP
      // ======================================================

      const smsOtpRecord =
        await prisma.amigoSmsNotificationLog.findFirst({
          where: {
            userId: user.id,

            notificationType: OTP_PURPOSE,

            applicationType:
              APPLICATION_TYPE,

            otp: String(otp),

            notificationStatus: "success",

            createdAt: {
              gte: expiryTime,
            },
          },

          orderBy: {
            createdAt: "desc",
          },
        });

      // ======================================================
      // SMS OTP FOUND
      // ======================================================

      if (smsOtpRecord) {
        verifiedChannel = "SMS";

        // ----------------------------------------------------
        // MARK SMS OTP VERIFIED
        // ----------------------------------------------------

        try {
          await prisma.amigoSmsNotificationLog.update({
            where: {
              id: smsOtpRecord.id,
            },

            data: {
              notificationStatus: "verified",
            },
          });
        } catch (updateError) {
          console.error(
            "SMS OTP VERIFIED STATUS UPDATE ERROR:",
            updateError?.message
          );

          // Do not fail OTP verification merely because
          // status update failed.
        }
      }

      // ======================================================
      // 10B. CHECK WHATSAPP OTP IF SMS NOT FOUND
      // ======================================================

      if (!smsOtpRecord) {
        const whatsappOtpRecord =
          await prisma.amigoWhatsappNotificationLog.findFirst({
            where: {
              userId: user.id,

              notificationType: OTP_PURPOSE,

              applicationType:
                APPLICATION_TYPE,

              otp: String(otp),

              notificationStatus: "success",

              createdAt: {
                gte: expiryTime,
              },
            },

            orderBy: {
              createdAt: "desc",
            },
          });

        // ====================================================
        // WHATSAPP OTP FOUND
        // ====================================================

        if (whatsappOtpRecord) {
          verifiedChannel = "WHATSAPP";

          // --------------------------------------------------
          // MARK WHATSAPP OTP VERIFIED
          // --------------------------------------------------

          try {
            await prisma.amigoWhatsappNotificationLog.update({
              where: {
                id: whatsappOtpRecord.id,
              },

              data: {
                notificationStatus: "verified",
              },
            });
          } catch (updateError) {
            console.error(
              "WHATSAPP OTP VERIFIED STATUS UPDATE ERROR:",
              updateError?.message
            );

            // Do not fail OTP verification because
            // status update failed.
          }
        }
      }

      // ======================================================
      // 10C. NO MOBILE OTP FOUND
      // ======================================================

      if (!verifiedChannel) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid or expired OTP",
        });
      }
    }

    // ========================================================
    // 11. EMAIL OTP
    // ========================================================

    if (isEmail) {
      const emailOtpRecord =
        await prisma.amigoEmailNotificationLog.findFirst({
          where: {
            userId: user.id,

            notificationType: OTP_PURPOSE,

            applicationType:
              APPLICATION_TYPE,

            otp: String(otp),

            notificationStatus: "success",

            createdAt: {
              gte: expiryTime,
            },
          },

          orderBy: {
            createdAt: "desc",
          },
        });

      // ======================================================
      // EMAIL OTP NOT FOUND
      // ======================================================

      if (!emailOtpRecord) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid or expired OTP",
        });
      }

      verifiedChannel = "EMAIL";

      // ======================================================
      // MARK EMAIL OTP VERIFIED
      // ======================================================

      try {
        await prisma.amigoEmailNotificationLog.update({
          where: {
            id: emailOtpRecord.id,
          },

          data: {
            notificationStatus: "verified",
          },
        });
      } catch (updateError) {
        console.error(
          "EMAIL OTP VERIFIED STATUS UPDATE ERROR:",
          updateError?.message
        );

        // Do not fail OTP verification merely because
        // status update failed.
      }
    }

    // ========================================================
    // 12. FINAL OTP SAFETY CHECK
    // ========================================================

    if (!verifiedChannel) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid or expired OTP",
      });
    }

    // ========================================================
    // 13. JWT SECRET CHECK
    // ========================================================

    if (!process.env.JWT_SECRET) {
      console.error(
        "JWT_SECRET is missing in .env"
      );

      return res.status(500).json({
        success: false,
        message:
          "JWT configuration is missing",
      });
    }

    // ========================================================
    // 14. CREATE TEMPORARY SET PASSWORD TOKEN
    // ========================================================
    //
    // IMPORTANT:
    // This is NOT the normal login token.
    //
    // It can only be used by your password setup API.
    // ========================================================

    const setupToken = jwt.sign(
      {
        id: user.id,

        customerId:
          user.customerId || null,

        email:
          user.email || null,

        phoneNumber:
          user.phoneNumber || null,

        purpose: "SET_PASSWORD",

        stage: "OTP_VERIFIED",

        verificationMethod: isMobile
          ? "PHONE"
          : "EMAIL",
      },

      process.env.JWT_SECRET,

      {
        expiresIn: "10m",
      }
    );

    // ========================================================
    // 15. SUCCESS
    // ========================================================

    console.log(
      "================================================"
    );

    console.log(
      "WEB PASSWORD SET OTP VERIFIED"
    );

    console.log(
      "USER ID:",
      user.id
    );

    console.log(
      "VERIFICATION METHOD:",
      isMobile
        ? "PHONE"
        : "EMAIL"
    );

    console.log(
      "DELIVERY CHANNEL:",
      verifiedChannel
    );

    console.log(
      "OTP PURPOSE:",
      OTP_PURPOSE
    );

    console.log(
      "================================================"
    );

    return res.status(200).json({
      success: true,

      message:
        "OTP verified successfully. You can now set your password.",

      setupToken,

      data: {
        id: user.id,

        customerId:
          user.customerId || null,

        fullName:
          user.fullName || null,

        email:
          user.email || null,

        phoneCode:
          user.phoneCode || null,

        phoneNumber:
          user.phoneNumber || null,

        verificationMethod: isMobile
          ? "PHONE"
          : "EMAIL",

        deliveryChannel:
          verifiedChannel,
      },
    });
  } catch (error) {
    console.error(
      "=========================================="
    );

    console.error(
      "WEB PASSWORD SET VERIFY OTP ERROR"
    );

    console.error(
      "MESSAGE:",
      error?.message
    );

    console.error(
      "CODE:",
      error?.code
    );

    console.error(
      "META:",
      error?.meta
    );

    console.error(
      "STACK:",
      error?.stack
    );

    console.error(
      "=========================================="
    );

    return res.status(500).json({
      success: false,

      message:
        error?.message ||
        "Unable to verify password setup OTP.",

      errorCode:
        error?.code || null,
    });
  }
});

// ======================================================
// SET PASSWORD
//
// POST /api/password-setup/set
//
// Header:
//
// Authorization: Bearer <setupToken>
//
// The token MUST contain:
//
// purpose = SET_PASSWORD
// stage   = OTP_VERIFIED
//
// This API does NOT accept user_id from request body.
// User ID comes ONLY from the verified JWT.
// ======================================================

router.post("/web-password-setup/set", async (req, res) => {
  try {
    // ==================================================
    // CHECK AUTHORIZATION HEADER
    // ==================================================

    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is required",
      });
    }

    const setupToken = authHeader.substring(7).trim();

    if (!setupToken) {
      return res.status(401).json({
        success: false,
        message: "Authorization token is required",
      });
    }

    // ==================================================
    // CHECK JWT SECRET
    // ==================================================

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");

      return res.status(500).json({
        success: false,
        message: "JWT configuration is missing",
      });
    }

    // ==================================================
    // VERIFY TOKEN
    // ==================================================

    let decoded;

    try {
      decoded = jwt.verify(setupToken, process.env.JWT_SECRET);
    } catch (tokenError) {
      console.error("SETUP TOKEN ERROR:", tokenError.message);

      return res.status(401).json({
        success: false,
        message: "Password setup session has expired. Please verify OTP again.",
      });
    }

    // ==================================================
    // CHECK TOKEN PURPOSE
    // ==================================================

    if (
      decoded.purpose !== "SET_PASSWORD" ||
      decoded.stage !== "OTP_VERIFIED"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid password setup session",
      });
    }

    // ==================================================
    // CHECK USER ID
    // ==================================================

    if (!decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid user information",
      });
    }

    const userId = Number(decoded.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid user information",
      });
    }

    // ==================================================
    // PASSWORD VALIDATION
    // ==================================================

    const password = cleanString(req.body?.password);
    const confirmPassword = cleanString(req.body?.confirmPassword);

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 6 characters",
      });
    }

    if (!confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Confirm password is required",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    // ==================================================
    // FIND USER USING JWT ID
    // ==================================================

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==================================================
    // ONE-TIME CHECK
    // ==================================================

    const hasPassword = getHasPassword(user.password);

    if (hasPassword) {
      return res.status(400).json({
        success: false,
        requiresPasswordSetup: false,
        message: "Password has already been set. Please use normal login.",
      });
    }

    // ==================================================
    // HASH PASSWORD
    // ==================================================

    const hashedPassword = await bcrypt.hash(password, 10);

    // ==================================================
    // UPDATE PASSWORD
    // ==================================================

    const updatedUser = await prisma.amigoUsers.update({
      where: {
        id: user.id,
      },
      data: {
        password: hashedPassword,
        modified: new Date(),
      },
    });

    // ==================================================
    // CREATE NORMAL LOGIN JWT
    // ==================================================

    const token = jwt.sign(
      {
        id: updatedUser.id,
        customerId: updatedUser.customerId,
        email: updatedUser.email,
        phoneNumber: updatedUser.phoneNumber,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );

    // ==================================================
    // SUCCESS
    // ==================================================

    return res.status(200).json({
      success: true,
      accountExists: true,
      requiresPasswordSetup: false,
      message: "Password created successfully. Login successful.",
      token,
      data: {
        id: updatedUser.id,
        customerId: updatedUser.customerId,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        phoneCode: updatedUser.phoneCode,
        phoneNumber: updatedUser.phoneNumber,
        status: updatedUser.status,
        isVerified: updatedUser.isVerified,
      },
    });
  } catch (error) {
    console.error("========================================");
    console.error("SET PASSWORD ERROR");
    console.error("MESSAGE:", error?.message);
    console.error("CODE:", error?.code);
    console.error("META:", error?.meta);
    console.error("STACK:", error?.stack);
    console.error("========================================");

    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to set password.",
      errorCode: error?.code || null,
    });
  }
});

// ======================================================
// PASSWORD LOGIN
//
// POST /api/login/password
//
// Body:
// {
//   identifier: "email or phone",
//   password: "password"
// }
//
// Returns:
// {
//   success: true,
//   token: "...",
//   data: {...}
// }
// ======================================================

router.post("/web-login/password", async (req, res) => {
  try {
    // ==================================================
    // GET INPUT
    // ==================================================

    const identifier = cleanString(req.body?.identifier);
    const password = cleanString(req.body?.password);

    const deviceInfo = req.body?.device_diagnostics_info || {};

    // ==================================================
    // VALIDATION
    // ==================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: "Email address or phone number is required",
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required",
      });
    }

    // ==================================================
    // IDENTIFIER TYPE
    // ==================================================

    const isMobile = mobileRegex.test(identifier);
    const isEmail = emailRegex.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address or 10-digit phone number",
      });
    }

    // ==================================================
    // FIND USER
    // ==================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: identifier,
        }
        : {
          email: identifier.toLowerCase(),
        },
    });

    // ==================================================
    // USER NOT FOUND
    // ==================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        accountExists: false,
        message: "No account found with this email or phone number",
      });
    }

    // ==================================================
    // CHECK PASSWORD EXISTS
    // ==================================================

    const hasPassword = getHasPassword(user.password);

    if (!hasPassword) {
      return res.status(400).json({
        success: false,
        accountExists: true,
        requiresPasswordSetup: true,
        message:
          "Your password has not been set. Please complete password setup first.",
      });
    }

    // ==================================================
    // CHECK ACCOUNT STATUS
    // ==================================================

    if (String(user.status) !== "1") {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Please contact support.",
      });
    }

    // ==================================================
    // COMPARE PASSWORD
    // ==================================================

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Incorrect password. Please try again.",
      });
    }

    // ==================================================
    // GET IP ADDRESS
    // ==================================================

    let ip = req.ip || req.socket?.remoteAddress || null;

    if (ip?.startsWith("::ffff:")) {
      ip = ip.substring(7);
    }

    const ipV4 = net.isIPv4(ip) ? ip : null;
    const ipV6 = net.isIPv6(ip) ? ip : null;

    // ==================================================
    // LOGIN ACTIVITY LOG
    // ==================================================

    try {
      await prisma.AmigoActivityLog.create({
        data: {
          // IMPORTANT:
          // Use the actual user found from the database.
          userId: user.id,

          activity: "LOGIN",
          source: "WEBSITE",

          ipV4: ipV4,
          ipV6: ipV6,

          deviceModel: deviceInfo.device_model || null,

          deviceType: deviceInfo.device_type || null,

          osVersion: deviceInfo.os_version || null,

          platform: deviceInfo.platform || null,

          browser: deviceInfo.browser || null,

          browserVersion: deviceInfo.browser_version || null,

          screenResolution: deviceInfo.screen_resolution || null,

          language: deviceInfo.language || null,

          timezone: deviceInfo.timezone || null,

          deviceMemory:
            deviceInfo.device_memory != null
              ? Number(deviceInfo.device_memory)
              : null,

          cpuCores:
            deviceInfo.cpu_cores != null ? Number(deviceInfo.cpu_cores) : null,

          userAgent: deviceInfo.user_agent || null,
        },
      });
    } catch (activityLogError) {
      // Do not prevent successful login if activity logging fails.
      console.error("LOGIN ACTIVITY LOG ERROR:", activityLogError);
    }

    // ==================================================
    // CHECK JWT SECRET
    // ==================================================

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");

      return res.status(500).json({
        success: false,
        message: "JWT configuration is missing",
      });
    }

    // ==================================================
    // CREATE LOGIN TOKEN
    // ==================================================

    const token = jwt.sign(
      {
        id: user.id,
        customerId: user.customerId,
        email: user.email,
        phoneNumber: user.phoneNumber,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );

    // ==================================================
    // SUCCESS
    // ==================================================

    return res.status(200).json({
      success: true,
      accountExists: true,
      requiresPasswordSetup: false,
      message: "Login successful.",
      token,

      data: {
        id: user.id,
        customerId: user.customerId,
        fullName: user.fullName,
        email: user.email,
        phoneCode: user.phoneCode,
        phoneNumber: user.phoneNumber,
        status: user.status,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    console.error("========================================");
    console.error("PASSWORD LOGIN ERROR");
    console.error("MESSAGE:", error?.message);
    console.error("CODE:", error?.code);
    console.error("META:", error?.meta);
    console.error("STACK:", error?.stack);
    console.error("========================================");

    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to login with password.",
      errorCode: error?.code || null,
    });
  }
});


// ==========================================================
// WEB LOGIN - SEND OTP
// POST /web-login/sendOtp
// ==========================================================

router.post("/web-login/sendOtp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(req.body?.identifier);

    // ========================================================
    // DEVICE DIAGNOSTICS
    // ========================================================

    const deviceInfo = req.body?.device_diagnostics_info || {};

    // ========================================================
    // VALIDATION
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: "Email address or phone number is required",
      });
    }

    // ========================================================
    // IDENTIFIER TYPE
    // ========================================================

    const isMobile = /^[6-9]\d{9}$/.test(identifier);

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address or 10-digit phone number",
      });
    }

    // ========================================================
    // NORMALIZE IDENTIFIER
    // ========================================================

    const normalizedIdentifier = isMobile
      ? identifier
      : identifier.toLowerCase();

    // ========================================================
    // FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: normalizedIdentifier,
        }
        : {
          email: normalizedIdentifier,
        },
    });

    // ========================================================
    // USER NOT FOUND
    // ========================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email or phone number",
        message: "No account found with this email or phone number",
      });
    }

    // ========================================================
    // PASSWORD CHECK
    // ========================================================

    if (!getHasPassword(user.password)) {
      return res.status(400).json({
        success: false,
        message:
          "Your account does not have a password. Please complete password setup first.",
        requiresPasswordSetup: true,
      });
    }

    // ========================================================
    // OTP PURPOSE
    //
    // IMPORTANT:
    // This exact value must also be used in verifyOtp.
    //
    // sendNotification() passes otp_type to sendOTP()
    // and sendOTP() stores it as amigoAppOtp.purpose.
    // ========================================================

    const OTP_PURPOSE = "Login OTP";

    // ========================================================
    // SEND OTP
    // ========================================================

    try {
      const notificationResult = await sendNotification({
        message_type: "otp",

        // This becomes:
        // amigoAppOtp.purpose = "LOGIN_OTP"
        otp_type: OTP_PURPOSE,

        userId: user.id,

        purpose: OTP_PURPOSE,

        email: user.email,

        mobileNumber: user.phoneNumber,

        applicationType: "customer_website",

        source: deviceInfo,
      });

      // ======================================================
      // NOTIFICATION FAILED
      // ======================================================

      if (!notificationResult?.success) {
        return res.status(notificationResult?.statusCode || 500).json({
          success: false,
          message:
            notificationResult?.message || "Failed to send OTP.",
          error: notificationResult?.error || null,
        });
      }

      // ======================================================
      // SUCCESS
      // ======================================================

      return res.status(200).json({
        success: true,

        message: isMobile
          ? "OTP sent to your phone number"
          : "OTP sent to your email address",

        data: {
          userId: user.id,

          method: isMobile ? "PHONE" : "EMAIL",

          identifier: normalizedIdentifier,

          expiresIn: 600,
        },
      });
    } catch (otpSendError) {
      console.error(
        "WEB LOGIN SEND OTP ERROR:",
        otpSendError?.message
      );

      return res.status(500).json({
        success: false,
        message: "Failed to send OTP.",
        error: otpSendError?.message || null,
      });
    }
  } catch (error) {
    console.error("========================================");
    console.error("WEB LOGIN SEND OTP ERROR");
    console.error("MESSAGE:", error?.message);
    console.error("CODE:", error?.code);
    console.error("META:", error?.meta);
    console.error("STACK:", error?.stack);
    console.error("========================================");

    return res.status(500).json({
      success: false,
      message: error?.message || "Failed to send OTP",
      errorCode: error?.code || null,
    });
  }
});

// ==========================================================
// WEB LOGIN - VERIFY OTP
// POST /web-login/verifyOtp
//
// OTP can be verified from ANY ONE notification channel:
//
// 1. SMS
// 2. EMAIL
// 3. WHATSAPP
//
// Login succeeds when the submitted OTP is found in
// at least ONE of the three notification logs.
// ==========================================================

router.post("/web-login/verifyOtp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(req.body?.identifier);
    const otp = cleanString(req.body?.otp);

    // ========================================================
    // DEVICE DIAGNOSTICS
    // ========================================================

    const deviceInfo =
      req.body?.device_diagnostics_info || {};

    // ========================================================
    // VALIDATE IDENTIFIER
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message:
          "Email address or phone number is required",
      });
    }

    // ========================================================
    // VALIDATE OTP
    // ========================================================

    if (!otp) {
      return res.status(400).json({
        success: false,
        message: "OTP is required",
      });
    }

    // ========================================================
    // IDENTIFIER TYPE
    // ========================================================

    const isMobile =
      /^[6-9]\d{9}$/.test(identifier);

    const isEmail =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        identifier
      );

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid email address or 10-digit phone number",
      });
    }

    // ========================================================
    // OTP FORMAT
    // ========================================================

    if (!/^\d{4,6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid OTP",
      });
    }

    // ========================================================
    // NORMALIZE IDENTIFIER
    // ========================================================

    const normalizedIdentifier = isEmail
      ? identifier.toLowerCase().trim()
      : identifier.trim();

    // ========================================================
    // FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: normalizedIdentifier,
        }
        : {
          email: normalizedIdentifier,
        },
    });

    // ========================================================
    // USER NOT FOUND
    // ========================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "No account found with this email address or phone number",
      });
    }

    // ========================================================
    // ACCOUNT STATUS
    // ========================================================

    if (
      user.status !== undefined &&
      user.status !== null &&
      String(user.status) !== "1"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Please contact support.",
      });
    }

    // ========================================================
    // OTP EXPIRY
    // ========================================================

    const OTP_EXPIRY_MINUTES = 5;

    const otpExpiryTime = new Date(
      Date.now() -
      OTP_EXPIRY_MINUTES * 60 * 1000
    );

    // ========================================================
    // COMMON OTP QUERY
    //
    // We DO NOT require all three.
    //
    // We search each notification table independently.
    // ========================================================

    // ========================================================
    // 1. SMS OTP
    // ========================================================

    const smsOtpRecord =
      await prisma.AmigoSmsNotificationLog.findFirst({
        where: {
          userId: user.id,

          otp: otp,

          createdAt: {
            gt: otpExpiryTime,
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

    // ========================================================
    // 2. EMAIL OTP
    // ========================================================

    const emailOtpRecord =
      await prisma.AmigoEmailNotificationLog.findFirst({
        where: {
          userId: user.id,

          otp: otp,

          createdAt: {
            gt: otpExpiryTime,
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

    // ========================================================
    // 3. WHATSAPP OTP
    // ========================================================

    const whatsappOtpRecord =
      await prisma.AmigoWhatsappNotificationLog.findFirst({
        where: {
          userId: user.id,

          otp: otp,

          createdAt: {
            gt: otpExpiryTime,
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

    // ========================================================
    // DETERMINE WHICH CHANNEL VERIFIED THE OTP
    // ========================================================

    let verifiedChannel = null;
    let verifiedOtpRecord = null;

    if (smsOtpRecord) {
      verifiedChannel = "SMS";
      verifiedOtpRecord = smsOtpRecord;
    } else if (emailOtpRecord) {
      verifiedChannel = "EMAIL";
      verifiedOtpRecord = emailOtpRecord;
    } else if (whatsappOtpRecord) {
      verifiedChannel = "WHATSAPP";
      verifiedOtpRecord = whatsappOtpRecord;
    }

    // ========================================================
    // DEBUG
    // ========================================================

    console.log(
      "========================================================"
    );

    console.log(
      "WEB LOGIN VERIFY OTP"
    );

    console.log(
      "Identifier:",
      normalizedIdentifier
    );

    console.log(
      "Identifier Type:",
      isMobile ? "PHONE" : "EMAIL"
    );

    console.log(
      "User ID:",
      user.id
    );

    console.log(
      "OTP:",
      otp
    );

    console.log(
      "SMS OTP Found:",
      !!smsOtpRecord
    );

    console.log(
      "EMAIL OTP Found:",
      !!emailOtpRecord
    );

    console.log(
      "WHATSAPP OTP Found:",
      !!whatsappOtpRecord
    );

    console.log(
      "Verified Channel:",
      verifiedChannel
    );

    console.log(
      "========================================================"
    );

    // ========================================================
    // OTP NOT FOUND IN ANY CHANNEL
    // ========================================================

    if (!verifiedOtpRecord) {
      return res.status(400).json({
        success: false,

        message:
          "OTP is invalid or expired",

        verification: {
          sms: false,
          email: false,
          whatsapp: false,
        },
      });
    }

    // ========================================================
    // EXTRA OTP CHECK
    // ========================================================

    if (
      String(verifiedOtpRecord.otp) !==
      String(otp)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    // ========================================================
    // OTP VERIFIED
    // ========================================================

    console.log(
      "========================================================"
    );

    console.log(
      "OTP VERIFIED SUCCESSFULLY"
    );

    console.log(
      "VERIFIED THROUGH:",
      verifiedChannel
    );

    console.log(
      "========================================================"
    );

    // ========================================================
    // JWT CONFIGURATION
    // ========================================================

    if (!process.env.JWT_SECRET) {
      console.error(
        "JWT_SECRET is missing in .env"
      );

      return res.status(500).json({
        success: false,
        message:
          "JWT configuration is missing",
      });
    }

    // ========================================================
    // CREATE JWT
    // ========================================================

    const token = jwt.sign(
      {
        id: user.id,

        customerId:
          user.customerId,

        email:
          user.email,

        phoneNumber:
          user.phoneNumber,
      },

      process.env.JWT_SECRET,

      {
        expiresIn: "7d",
      }
    );

    // ========================================================
    // ACTIVITY LOG
    // ========================================================

    try {
      let ip =
        req.ip ||
        req.socket?.remoteAddress ||
        null;

      // ------------------------------------------------------
      // Convert IPv4-mapped IPv6
      // ------------------------------------------------------

      if (
        ip &&
        ip.startsWith("::ffff:")
      ) {
        ip = ip.substring(7);
      }

      const ipV4 =
        ip && net.isIPv4(ip)
          ? ip
          : null;

      const ipV6 =
        ip && net.isIPv6(ip)
          ? ip
          : null;

      await prisma.AmigoActivityLog.create({
        data: {
          userId: user.id,

          activity: "LOGIN",

          source: "WEBSITE",

          ipV4,

          ipV6,

          deviceModel:
            deviceInfo.device_model ||
            null,

          deviceType:
            deviceInfo.device_type ||
            null,

          osVersion:
            deviceInfo.os_version ||
            null,

          platform:
            deviceInfo.platform ||
            null,

          browser:
            deviceInfo.browser ||
            null,

          browserVersion:
            deviceInfo.browser_version ||
            null,

          screenResolution:
            deviceInfo.screen_resolution ||
            null,

          language:
            deviceInfo.language ||
            null,

          timezone:
            deviceInfo.timezone ||
            null,

          deviceMemory:
            deviceInfo.device_memory != null
              ? Number(
                deviceInfo.device_memory
              )
              : null,

          cpuCores:
            deviceInfo.cpu_cores != null
              ? Number(
                deviceInfo.cpu_cores
              )
              : null,

          userAgent:
            deviceInfo.user_agent ||
            null,
        },
      });
    } catch (activityLogError) {
      console.error(
        "LOGIN ACTIVITY LOG ERROR:",
        activityLogError
      );
    }

    // ========================================================
    // SUCCESS RESPONSE
    // ========================================================

    return res.status(200).json({
      success: true,

      message:
        "OTP verified successfully. Login successful.",

      token,

      data: {
        id: user.id,

        customerId:
          user.customerId,
        
         fullName: user.fullName || "", 

        email:
          user.email,

        phoneNumber:
          user.phoneNumber,

        verificationMethod:
          isMobile
            ? "PHONE"
            : "EMAIL",

        otpVerifiedThrough:
          verifiedChannel,
      },
    });

  } catch (error) {
    // ========================================================
    // ERROR LOG
    // ========================================================

    console.error(
      "========================================"
    );

    console.error(
      "WEB LOGIN VERIFY OTP ERROR"
    );

    console.error(
      "MESSAGE:",
      error?.message
    );

    console.error(
      "CODE:",
      error?.code
    );

    console.error(
      "META:",
      error?.meta
    );

    console.error(
      "STACK:",
      error?.stack
    );

    console.error(
      "========================================"
    );

    return res.status(500).json({
      success: false,

      message:
        error?.message ||
        "OTP login failed",

      errorCode:
        error?.code || null,
    });
  }
});

// ======================================================
// FORGOT PASSWORD - OTP ROUTE
//
// POST /api/forgot-password/otp
//
// action = send
// action = verify
//
// Unlike /password-set/otp, this route is ONLY for users
// who ALREADY have a password. If no password exists yet,
// tell them to use password setup instead.
// ======================================================

// ==========================================================
// WEB FORGOT PASSWORD - SEND / VERIFY OTP
//
// POST /web-forgot-password/otp
//
// SEND
// {
//   "action": "send",
//   "identifier": "9876543210"
// }
//
// VERIFY
// {
//   "action": "verify",
//   "identifier": "9876543210",
//   "otp": "1234"
// }
// ==========================================================

// ==========================================================
// WEB FORGOT PASSWORD - SEND / VERIFY OTP
//
// POST /web-forgot-password/otp
//
// SEND
// {
//   "action": "send",
//   "identifier": "9876543210"
// }
//
// VERIFY
// {
//   "action": "verify",
//   "identifier": "9876543210",
//   "otp": "1234"
// }
// ==========================================================

router.post("/web-forgot-password/send-otp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(req.body?.identifier);

    // ========================================================
    // DEVICE DIAGNOSTICS
    // ========================================================

    const deviceInfo = req.body?.device_diagnostics_info || {};

    // ========================================================
    // OTP PURPOSE
    // MUST MATCH notificationType IN DATABASE
    // ========================================================

    const OTP_PURPOSE = "registration_otp";

    // ========================================================
    // 1. VALIDATE IDENTIFIER
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: "Email address or phone number is required",
      });
    }

    // ========================================================
    // 2. IDENTIFIER TYPE
    // ========================================================

    const isMobile = /^[6-9]\d{9}$/.test(identifier);

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message:
          "Enter a valid email address or 10-digit phone number",
      });
    }

    // ========================================================
    // 3. NORMALIZE IDENTIFIER
    // ========================================================

    const normalizedIdentifier = isMobile
      ? identifier
      : identifier.toLowerCase();

    // ========================================================
    // 4. FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? {
          phoneNumber: normalizedIdentifier,
        }
        : {
          email: normalizedIdentifier,
        },
    });

    // ========================================================
    // 5. USER NOT FOUND
    // ========================================================

    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "No account found with this email or phone number",
      });
    }

    // ========================================================
    // 6. PASSWORD CHECK
    // ========================================================

    const hasPassword = getHasPassword(user.password);

    if (!hasPassword) {
      return res.status(400).json({
        success: false,
        requiresPasswordSetup: true,
        message:
          "Your account does not have a password. Please complete password setup first.",
      });
    }

    // ========================================================
    // 7. SEND OTP
    // ========================================================

    try {
      const notificationResult = await sendNotification({
        message_type: "otp",

        // IMPORTANT:
        // Keep this exactly as DB notificationType
        otp_type: OTP_PURPOSE,

        userId: user.id,

        purpose: OTP_PURPOSE,

        email: user.email,

        mobileNumber: user.phoneNumber,

        applicationType: "customer_website",

        source: deviceInfo,
      });

      // ======================================================
      // SEND FAILED
      // ======================================================

      if (!notificationResult?.success) {
        return res
          .status(notificationResult?.statusCode || 500)
          .json({
            success: false,
            message:
              notificationResult?.message ||
              "Failed to send OTP.",
            error: notificationResult?.error || null,
          });
      }

      // ======================================================
      // SUCCESS
      // ======================================================

      return res.status(200).json({
        success: true,
        message: isMobile
          ? "OTP sent to your registered mobile number"
          : "OTP sent to your registered email address",

        data: {
          userId: user.id,

          method: isMobile
            ? "PHONE"
            : "EMAIL",

          verificationMethod: isMobile
            ? "PHONE"
            : "EMAIL",

          identifier: normalizedIdentifier,

          expiresIn: 300,
        },
      });
    } catch (otpSendError) {
      console.error(
        "WEB FORGOT PASSWORD SEND OTP ERROR:",
        otpSendError?.message
      );

      return res.status(500).json({
        success: false,
        message: "Failed to send OTP.",
        error: otpSendError?.message || null,
      });
    }
  } catch (error) {
    console.error("========================================");
    console.error("WEB FORGOT PASSWORD SEND OTP ERROR");
    console.error("MESSAGE:", error?.message);
    console.error("CODE:", error?.code);
    console.error("META:", error?.meta);
    console.error("STACK:", error?.stack);
    console.error("========================================");

    return res.status(500).json({
      success: false,
      message:
        error?.message ||
        "Unable to send forgot password OTP.",
      errorCode: error?.code || null,
    });
  }
});

// ============================================================
// OTP LOG SOURCES (email + sms + whatsapp)
// Adjust model names to match schema.prisma
// ============================================================
const OTP_LOG_SOURCES = [
  { channel: "EMAIL", model: "amigoEmailNotificationLog" },
  { channel: "SMS", model: "amigoSmsNotificationLog" },
  { channel: "WHATSAPP", model: "amigoWhatsappNotificationLog" },
];

const UNUSABLE_OTP_STATUSES = ["failed", "verified", "used", "expired"];

router.post("/web-forgot-password/verify-otp", async (req, res) => {
  try {
    // ========================================================
    // REQUEST DATA
    // ========================================================

    const identifier = cleanString(req.body?.identifier);
    const otp = cleanString(req.body?.otp);

    // MUST MATCH notificationType IN DATABASE
    const OTP_PURPOSE = "registration_otp";

    // ========================================================
    // 1. VALIDATE INPUT
    // ========================================================

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: "Email address or phone number is required",
      });
    }

    if (!otp) {
      return res.status(400).json({
        success: false,
        message: "OTP is required",
      });
    }

    if (!/^\d{4,6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid OTP",
      });
    }

    // ========================================================
    // 2. IDENTIFIER TYPE
    // ========================================================

    const isMobile = /^[6-9]\d{9}$/.test(identifier);
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

    if (!isMobile && !isEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address or 10-digit phone number",
      });
    }

    const normalizedIdentifier = isMobile
      ? identifier
      : identifier.toLowerCase();

    // ========================================================
    // 3. FIND USER
    // ========================================================

    const user = await prisma.amigoUsers.findFirst({
      where: isMobile
        ? { phoneNumber: normalizedIdentifier }
        : { email: normalizedIdentifier },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email or phone number",
      });
    }

    // ========================================================
    // 4. PASSWORD CHECK
    // ========================================================

    const hasPassword = getHasPassword(user.password);

    if (!hasPassword) {
      return res.status(400).json({
        success: false,
        requiresPasswordSetup: true,
        message:
          "Your account does not have a password. Please complete password setup first.",
      });
    }

    // ========================================================
    // 5. OTP EXPIRY WINDOW
    // ========================================================

    const OTP_EXPIRY_MINUTES = 5;

    const expiryTime = new Date(
      Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000
    );

    console.log("FORGOT PASSWORD VERIFY:", {
      purpose: OTP_PURPOSE,
      userId: user.id,
      identifier: normalizedIdentifier,
      expiryFrom: expiryTime,
    });

    // ========================================================
    // 6. GET RECENT OTP RECORDS FROM ALL CHANNELS
    // ========================================================

    const allRecords = [];

    for (const source of OTP_LOG_SOURCES) {
      const delegate = prisma[source.model];

      if (!delegate || typeof delegate.findMany !== "function") {
        console.warn(
          `OTP source skipped, model not found in Prisma client: ${source.model}`
        );
        continue;
      }

      try {
        const records = await delegate.findMany({
          where: {
            notificationType: OTP_PURPOSE,
            userId: user.id,
            createdAt: { gte: expiryTime },
          },
          orderBy: { createdAt: "desc" },
        });

        for (const record of records) {
          allRecords.push({
            ...record,
            _channel: source.channel,
            _model: source.model,
          });
        }
      } catch (sourceError) {
        console.error(
          `OTP source query failed (${source.model}):`,
          sourceError?.message
        );
      }
    }

    // newest first across all channels
    allRecords.sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    console.log("FORGOT PASSWORD OTP RECORDS FOUND:", allRecords.length);

    // ========================================================
    // 7. KEEP ONLY USABLE RECORDS
    // ========================================================

    const usableRecords = allRecords.filter((record) => {
      const status = String(record.notificationStatus || "")
        .trim()
        .toLowerCase();

      return !UNUSABLE_OTP_STATUSES.includes(status);
    });

    if (usableRecords.length === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP is invalid or expired. Please request a new OTP.",
      });
    }

    // ========================================================
    // 8. MATCH ENTERED OTP AGAINST ANY USABLE RECORD
    // ========================================================

    const enteredOtp = String(otp).trim();

    const otpRecord = usableRecords.find(
      (record) => String(record.otp || "").trim() === enteredOtp
    );

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP",
      });
    }

    // ========================================================
    // 9. MARK OTP VERIFIED (ATOMIC, SINGLE USE)
    // ========================================================

    const claim = await prisma[otpRecord._model].updateMany({
      where: {
        id: otpRecord.id,
        notificationStatus: { not: "verified" },
      },
      data: {
        notificationStatus: "verified",
      },
    });

    if (claim.count === 0) {
      return res.status(400).json({
        success: false,
        message: "OTP is invalid or expired. Please request a new OTP.",
      });
    }

    // Also close sibling records carrying the same OTP
    // (e.g. same OTP sent by email + sms + whatsapp)
    for (const record of usableRecords) {
      if (record._model === otpRecord._model && record.id === otpRecord.id) {
        continue;
      }

      if (String(record.otp || "").trim() !== enteredOtp) continue;

      try {
        await prisma[record._model].updateMany({
          where: {
            id: record.id,
            notificationStatus: { not: "verified" },
          },
          data: { notificationStatus: "verified" },
        });
      } catch (siblingError) {
        console.error(
          `Failed to close sibling OTP (${record._model}#${record.id}):`,
          siblingError?.message
        );
      }
    }

    console.log(
      "FORGOT PASSWORD OTP MARKED VERIFIED:",
      otpRecord._model,
      otpRecord.id
    );

    // ========================================================
    // 10. JWT CONFIGURATION
    // ========================================================

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");

      return res.status(500).json({
        success: false,
        message: "JWT configuration is missing",
      });
    }

    // ========================================================
    // 11. CREATE RESET TOKEN
    // ========================================================

    const resetToken = jwt.sign(
      {
        id: user.id,
        customerId: user.customerId,
        email: user.email,
        phoneNumber: user.phoneNumber,
        purpose: "RESET_PASSWORD",
        stage: "OTP_VERIFIED",
        verificationMethod: isMobile ? "PHONE" : "EMAIL",
        otpChannel: otpRecord._channel,
      },
      process.env.JWT_SECRET,
      { expiresIn: "10m" }
    );

    // ========================================================
    // 12. SUCCESS
    // ========================================================

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully. You can now reset your password.",
      resetToken,
      data: {
        id: user.id,
        customerId: user.customerId,
        fullName: user.fullName,
        email: user.email,
        phoneCode: user.phoneCode,
        phoneNumber: user.phoneNumber,
        verificationMethod: isMobile ? "PHONE" : "EMAIL",
        otpChannel: otpRecord._channel,
      },
    });
  } catch (error) {
    console.error("========================================");
    console.error("WEB FORGOT PASSWORD VERIFY OTP ERROR");
    console.error("MESSAGE:", error?.message);
    console.error("CODE:", error?.code);
    console.error("META:", error?.meta);
    console.error("STACK:", error?.stack);
    console.error("========================================");

    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to verify forgot password OTP.",
      errorCode: error?.code || null,
    });
  }
});
// ======================================================
// FORGOT PASSWORD - RESET
//
// POST /api/forgot-password/reset
//
// Body:
// {
//   resetToken,
//   password,
//   confirmPassword
// }
//
// The frontend sends resetToken in the BODY (not a header),
// so this route reads it from req.body, not Authorization.
// ======================================================

router.post("/web-forgot-password/reset", async (req, res) => {
  try {
    const resetToken = cleanString(req.body?.resetToken);
    const password = cleanString(req.body?.password);
    const confirmPassword = cleanString(req.body?.confirmPassword);

    // ==================================================
    // 1. VALIDATE TOKEN PRESENCE
    // ==================================================
    if (!resetToken) {
      return res.status(401).json({
        success: false,
        message: "Reset token is required. Please verify OTP again.",
      });
    }

    // ==================================================
    // 2. CHECK JWT SECRET
    // ==================================================
    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is missing in .env");
      return res.status(500).json({
        success: false,
        message: "JWT configuration is missing",
      });
    }

    // ==================================================
    // 3. VERIFY TOKEN
    // ==================================================
    let decoded;

    try {
      decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
    } catch (tokenError) {
      console.error("RESET TOKEN ERROR:", tokenError.message);
      return res.status(401).json({
        success: false,
        message: "Password reset session has expired. Please verify OTP again.",
      });
    }

    // ==================================================
    // 4. CHECK TOKEN PURPOSE
    // ==================================================
    if (
      decoded.purpose !== "RESET_PASSWORD" ||
      decoded.stage !== "OTP_VERIFIED"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid password reset session",
      });
    }

    // ==================================================
    // 5. CHECK USER ID
    // ==================================================
    if (!decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid user information",
      });
    }

    const userId = Number(decoded.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid user information",
      });
    }

    // ==================================================
    // 6. PASSWORD VALIDATION
    // ==================================================
    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Password is required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 6 characters",
      });
    }

    if (!confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Confirm password is required",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "Passwords do not match",
      });
    }

    // ==================================================
    // 7. FIND USER USING JWT ID
    // ==================================================
    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ==================================================
    // 8. HASH + UPDATE PASSWORD
    // ==================================================
    const hashedPassword = await bcrypt.hash(password, 10);

    const updatedUser = await prisma.amigoUsers.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        modified: new Date(),
      },
    });

    // ==================================================
    // 9. SUCCESS
    // ==================================================
    return res.status(200).json({
      success: true,
      message:
        "Password reset successfully. Please login with your new password.",
      data: {
        id: updatedUser.id,
        customerId: updatedUser.customerId,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        phoneCode: updatedUser.phoneCode,
        phoneNumber: updatedUser.phoneNumber,
      },
    });
  } catch (error) {
    console.error("FORGOT PASSWORD RESET ERROR:", error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to reset password.",
      errorCode: error?.code || null,
    });
  }
});

// ======================================================
// EXPORT
// ======================================================

module.exports = router;
