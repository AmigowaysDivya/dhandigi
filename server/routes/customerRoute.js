// routes/customer.js
const express = require("express");
const prisma = require("../prisma");
const { Prisma } = require("@prisma/client");
const { sendOtp, verifyOtp } = require("../utils/otp");
const { sendNotification } = require("../utils/otpService2");
const { upload, getImageUrl } = require("../middleware/upload");
const multer = require("multer");
const {
  getWalletTotals,
  GRAMS_FILTER,
  BONUS_TYPES,
  BONUS_ORDER_TYPES,
} = require("../utils/walletBalance");
const router = express.Router();

const formatName = (name) =>
  String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s.])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());

// Builds an ID from an AmigoChitOrderPrefix row.
// Mirrors the preview in ChitOrderPrefixModal: each component is followed
// by the separator chosen for its slot, and "none" slots are skipped.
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

// Wallet gold/silver balance for a list of users (same logic as app-view-profile)
async function getWalletSummaries(userIds) {
  const summary = new Map();
  if (!userIds.length) return summary;

  // identical rules to utils/walletBalance.js
  const BONUS_ROW = {
    OR: [
      { txnType: { in: BONUS_TYPES } },
      { orderType: { in: BONUS_ORDER_TYPES } },
    ],
  };
  const NOT_BONUS = {
    AND: [
      { txnType: { notIn: BONUS_TYPES } },
      { OR: [{ orderType: null }, { orderType: { notIn: BONUS_ORDER_TYPES } }] },
    ],
  };

  const isSilver = (m) => String(m ?? "").toLowerCase().includes("silver");

  const [purchasedRows, bonusRows, firstOrders] = await Promise.all([
    prisma.digiWalletTransaction.groupBy({
      by: ["userId", "metalType", "creditType"],
      where: { userId: { in: userIds }, AND: [{ OR: GRAMS_FILTER }, NOT_BONUS] },
      _sum: { goldGrams: true },
    }),
    prisma.digiWalletTransaction.groupBy({
      by: ["userId", "metalType", "creditType"],
      where: { userId: { in: userIds }, AND: [{ OR: GRAMS_FILTER }, BONUS_ROW] },
      _sum: { goldGrams: true },
    }),
    prisma.digigoldOrder.findMany({
      where: { userId: { in: userIds }, orderType: { in: ["save", "sip"] } },
      orderBy: { id: "asc" },
      select: { userId: true, metalType: true, caratType: true },
    }),
  ]);

  // grams per `${userId}:gold|silver` (credits - debits, purchased + bonus)
  const grams = new Map();
  for (const r of [...purchasedRows, ...bonusRows]) {
    const key = `${r.userId}:${isSilver(r.metalType) ? "silver" : "gold"}`;
    const v = Number(r._sum.goldGrams ?? 0);
    const cur = grams.get(key) || 0;
    if (r.creditType === "credit") grams.set(key, cur + v);
    else if (r.creditType === "debit") grams.set(key, cur - Math.abs(v));
  }

  // carat per user + metal (first order wins)
  const carat = new Map();
  for (const o of firstOrders) {
    const key = `${o.userId}:${isSilver(o.metalType) ? "silver" : "gold"}`;
    if (!carat.has(key)) carat.set(key, o.caratType);
  }

  let rates = null;
  try {
    rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });
  } catch (e) {
    console.warn("Rate fetch failed:", e.message);
  }

  for (const id of userIds) {
    const goldGrams = grams.get(`${id}:gold`) || 0;
    const silverGrams = grams.get(`${id}:silver`) || 0;
    const goldCarat = carat.get(`${id}:gold`) || "24K";
    const silverCarat = carat.get(`${id}:silver`) || "PureSilver";

    let goldValue = 0;
    let silverValue = 0;
    if (rates) {
      const goldRate = rates.gold[goldCarat] ?? rates.gold["24K"];
      const silverRate =
        silverCarat === "Sterling" ? rates.sterlingSilver : rates.silver;
      goldValue = goldGrams * goldRate;
      silverValue = silverGrams * silverRate;
    }

    summary.set(id, {
      total_save_gold: goldGrams.toFixed(4),
      total_save_silver: silverGrams.toFixed(4),
      total_save_amount: goldValue.toFixed(2),
      total_save_silver_amount: silverValue.toFixed(2),
      gold_carat: goldCarat,
      silver_carat: silverCarat,
    });
  }

  return summary;
}

async function fetchCurrentRates() {
  const url = "https://dhanbill.dhandigigold.com/api?url=list-rate-entries";

  let response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({}),
    redirect: "manual",
  });

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");

    if (!location) {
      throw new Error("Rate API redirected without a location");
    }

    const redirectUrl = new URL(location, url).toString();

    response = await fetch(redirectUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({}),
    });
  }

  const json = await response.json();

  const rate = json?.data?.[0];

  if (!rate) {
    throw new Error("Gold rate not available");
  }

  return {
    boardRateGold: rate.boardRateGold,
    boardRateSilver: rate.boardRateSilver,
    cashRateGold: rate.cashRateGold,
    cashRateSilver: rate.cashRateSilver,
    rtgsRateGold: rate.rtgsRateGold,
    rtgsRateSilver: rate.rtgsRateSilver,
  };
}

const formatPhone = (code, number) => {
  const c = String(code ?? "").replace(/\D/g, "");
  const n = String(number ?? "").trim();
  if (!n) return "";
  return c ? `+${c} ${n}` : n;
};

const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");

const MAX_AGE_MS = 15 * 60 * 1000;

router.post("/current-rates", async (req, res) => {
  try {
    // Fetch the save and sell rates from a single call each.
    const [save, sell] = await Promise.all([
      getMcxRates({ maxAgeMs: MAX_AGE_MS }),
      getMcxSellRates({ maxAgeMs: MAX_AGE_MS }),
    ]);

    return res.json({
      data: {
        save,
        sell,
        updatedAt: save.updatedAt,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("CURRENT RATES ERROR:", err);

    return res.status(502).json({
      message: "Failed to fetch current rates",
      error: err.message,
      maintenance: false,
    });
  }
});

function shapeUser(user) {
  return {
    id: user.id,
    customerId: user.customerId,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    phoneCode: user.phoneCode,                                        // add
    phoneDisplay: formatPhone(user.phoneCode, user.phoneNumber),      // add
    email: user.email,
    status: user.status,

    address: user.address
      ? {
        address: user.address.address,
        city: user.address.city,
        district: user.address.district,
        pincode: user.address.postalCode,
      }
      : null,
  };
}

router.post("/customer-lookup", async (req, res) => {
  try {
    const phone = (req.body.phone || "").trim();

    if (!phone) {
      return res.status(400).json({
        error: "phone is required",
      });
    }

    const user = await prisma.amigoUsers.findFirst({
      where: {
        phoneNumber: phone,
      },
      include: {
        address: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        error: "No customer found for this phone number",
      });
    }

    if (user.status !== "1") {
      return res.status(403).json({
        error: "Customer account is not active",
      });
    }

    return res.json({
      data: shapeUser(user),
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      message: "Server error",
    });
  }
});

router.post("/customer-send-otp", async (req, res) => {
  try {
    const phone = (req.body.phone || "").trim();

    if (!phone) return res.status(400).json({ error: "phone is required" });
    if (phone.length !== 10)
      return res
        .status(400)
        .json({ error: "Enter a valid 10-digit phone number" });

    // Check if already registered
    const existing = await prisma.amigoUsers.findFirst({
      where: { phoneNumber: phone },
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: "This phone number is already registered" });
    }

    const result = await sendOtp(phone);

    res.json({
      message: "OTP sent successfully",
      // Only expose OTP in non-production for testing
      ...(result.otp ? { otp: result.otp } : {}),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/customer-verify-otp", async (req, res) => {
  try {
    const phone = (req.body.phone || "").trim();
    const otp = (req.body.otp || "").trim();

    if (!phone || !otp)
      return res.status(400).json({ error: "phone and otp are required" });

    const result = verifyOtp(phone, otp);
    if (!result.valid) return res.status(400).json({ error: result.reason });

    res.json({ message: "OTP verified successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/customer-create", async (req, res) => {
  try {
    const {
      full_name,
      phone,
      email = "",
      pincode,
      city,
      district,
      address,
      otp,
    } = req.body || {};

    // -----------------------------------
    // VALIDATE
    // -----------------------------------

    const errors = [];

    if (!full_name) errors.push("full_name is required");
    if (!phone) errors.push("phone is required");
    if (!otp) errors.push("otp is required");

    if (errors.length) {
      return res.status(422).json({ errors });
    }

    // -----------------------------------
    // CLEAN VALUES
    // -----------------------------------

    const cleanName = formatName(full_name);
    const cleanEmail = String(email || "")
      .trim()
      .toLowerCase();
    const cleanMobile = String(phone || "")
      .trim()
      .replace(/\D/g, "");

    // -----------------------------------
    // VERIFY OTP
    // -----------------------------------

    let otpResult;

    if (process.env.NODE_ENV !== "production") {
      otpResult =
        String(otp).trim() === "1234"
          ? { valid: true }
          : {
            valid: false,
            reason: "Incorrect OTP (dev mode: use 1234)",
          };
    } else {
      otpResult = verifyOtp(phone, otp);
    }

    if (!otpResult.valid) {
      return res.status(400).json({
        success: false,
        error: otpResult.reason,
      });
    }

    // -----------------------------------
    // VALIDATE MOBILE
    // -----------------------------------

    if (!cleanMobile || cleanMobile.length !== 10) {
      return res.status(400).json({
        success: false,
        error: "Valid mobile number is required",
      });
    }

    // -----------------------------------
    // CHECK MOBILE
    // -----------------------------------

    const existingMobile = await prisma.amigoUsers.findUnique({
      where: {
        phoneNumber: cleanMobile,
        status: {
          not: "2",
        },
      },
    });

    if (existingMobile) {
      return res.status(409).json({
        success: false,
        error: "This phone number is already registered",
      });
    }

    // -----------------------------------
    // CHECK EMAIL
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
          error: "This email is already registered",
        });
      }
    }

    // // -----------------------------------
    // // PROJECT CODE
    // // SAME AS APP-REGISTER
    // // -----------------------------------

    // const projectCode = process.env.PROJECT_CODE || "Amigo";

    // // -----------------------------------
    // // GENERATE CUSTOMER SERIES
    // // SAME AS APP-REGISTER
    // // -----------------------------------

    // const lastCustomer = await prisma.amigoUsers.findFirst({
    //   where: {
    //     customerSeries: {
    //       not: null,
    //     },
    //   },

    //   orderBy: {
    //     customerSeries: "desc",
    //   },

    //   select: {
    //     customerSeries: true,
    //   },
    // });

    // const nextNumber = lastCustomer?.customerSeries
    //   ? lastCustomer.customerSeries + 1
    //   : 1;

    // // -----------------------------------
    // // GENERATE CUSTOMER ID
    // //
    // // PSV00001
    // // PSV00002
    // // PSV00003
    // // -----------------------------------

    // const customerId = `${projectCode}${String(nextNumber).padStart(5, "0")}`;

    // -----------------------------------
    // CUSTOMER ID FROM PREFIX SETTINGS
    // -----------------------------------

    const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
      where: {
        title: "Customer",
      },
    });

    if (!customerPrefix) {
      return res.status(400).json({
        success: false,
        error: "Customer ID prefix configuration not found.",
      });
    }

    // Get last customer series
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

    const nextNumber =
      lastCustomer?.customerSeries != null
        ? Math.max(Number(lastCustomer.customerSeries) + 1, startingNumber)
        : startingNumber;

    // -----------------------------------
    // BUILD CUSTOMER ID
    // -----------------------------------

    const separator = customerPrefix.separator || "";

    const now = new Date();

    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const year = String(now.getFullYear()).slice(-2);

    const datePart = `${day}${month}${year}`;

    const customerId = [customerPrefix.prefix, datePart, String(nextNumber)]
      .filter(Boolean)
      .join(separator);

    console.log("Customer ID:", customerId);

    // -----------------------------------
    // GENERATE REFERRAL KEY
    //
    // Customer-create does not receive
    // signature, so generate one here.
    // -----------------------------------

    const referralKey = `${projectCode}-${Math.random()
      .toString(36)
      .substring(2, 12)}`;

    // -----------------------------------
    // CHECK REFERRAL KEY
    // -----------------------------------

    const existingReferral = await prisma.amigoUsers.findUnique({
      where: {
        referralKey,
      },
    });

    if (existingReferral) {
      return res.status(409).json({
        success: false,
        error: "Referral key already exists",
      });
    }

    // -----------------------------------
    // CREATE USER
    // -----------------------------------

    const user = await prisma.amigoUsers.create({
      data: {
        customerId,
        customerSeries: nextNumber,
        fullName: cleanName,
        lastName: "",
        email: cleanEmail || `${cleanMobile}@noemail.com`,
        phoneNumber: cleanMobile,
        userName: cleanMobile,
        phoneCode: "91",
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
        lastLoginDate: new Date(),
        lastLogoutDate: new Date(),
        lastLoginIp: req.ip || "",
        created: new Date(),
        modified: new Date(),
      },
    });

    // -----------------------------------
    // CREATE ADDRESS
    // -----------------------------------

    const userAddress = await prisma.amigoUserAddress.create({
      data: {
        userId: user.id,
        address: address || "",
        city: city || "",
        district: district || "",
        postalCode: pincode ? Number(pincode) : null,
      },
    });

    // -----------------------------------
    // RESPONSE
    // -----------------------------------

    return res.status(201).json({
      success: true,
      message: "Customer created successfully",
      data: {
        id: user.id,
        customerId: user.customerId,
        customerSeries: user.customerSeries,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        phoneCode: user.phoneCode,
        email: user.email,
        referralKey: user.referralKey,
        language: user.language,
        isVerified: user.isVerified,
        status: user.status,
        address: {
          id: userAddress.id,
          address: userAddress.address,
          city: userAddress.city,
          district: userAddress.district,
          postalCode: userAddress.postalCode,
        },
      },
    });
  } catch (err) {
    console.error("Customer create error:", err);

    // -----------------------------------
    // PRISMA UNIQUE ERROR
    // -----------------------------------

    if (err.code === "P2002") {
      return res.status(409).json({
        success: false,
        error:
          "Customer ID, mobile number, email, or referral key already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: err.message,
    });
  }
});

router.post("/customer/verify/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { isVerified } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    if (!["0", "1"].includes(String(isVerified))) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification value.",
      });
    }

    const customer = await prisma.amigoUsers.update({
      where: {
        id,
      },
      data: {
        isVerified: String(isVerified),
      },
    });

    return res.json({
      success: true,
      message:
        String(isVerified) === "1"
          ? "Customer verified successfully."
          : "Customer marked as not verified.",
      data: customer,
    });
  } catch (error) {
    console.error("Verify customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update verification status.",
    });
  }
});

router.post(
  "/customer",
  upload.fields([
    { name: "profile_picture", maxCount: 1 },
    { name: "aadhar_number_front_photo", maxCount: 1 },
    { name: "aadhar_number_back_photo", maxCount: 1 },
    { name: "pan_number_front_photo", maxCount: 1 },
    { name: "pan_number_back_photo", maxCount: 1 },
    { name: "bank_document", maxCount: 1 },
    { name: "nominee_photo", maxCount: 1 },
    { name: "nominee_aadhar_card_front", maxCount: 1 },
    { name: "nominee_aadhar_card_back", maxCount: 1 },
    { name: "nominee_pan_card_front", maxCount: 1 },
    { name: "nominee_pan_card_back", maxCount: 1 },
    { name: "cheque_leaf", maxCount: 1 },
  ]),

  async (req, res) => {
    try {
      const {
        id,
        full_name,
        last_name,
        guardian_name,
        user_name,
        email,
        phone_code,
        phone_number,
        whatsapp_number,
        language,
        status,
        is_verified,
        group,
        about_us,
        referral_key,
        refer_by,
        salesperson_id,
      } = req.body || {};

      console.log("Sales Person ID: ", salesperson_id);

      const parseJson = (value, fallback) => {
        if (value === undefined || value === null || value === "") {
          return fallback;
        }

        if (typeof value === "object") {
          return value;
        }

        try {
          return JSON.parse(value);
        } catch (error) {
          console.warn("Invalid JSON field:", error.message);

          return fallback;
        }
      };

      const profile = parseJson(req.body?.profile, {});
      const address = parseJson(req.body?.address, {});
      const kyc = parseJson(req.body?.kyc, {});
      const bank = parseJson(req.body?.bank, {});
      const nominee = parseJson(req.body?.nominee, {});
      const billing_address = parseJson(req.body?.billing_address, {});
      const settings = parseJson(req.body?.settings, {});
      const shipping_addresses = parseJson(req.body?.shipping_addresses, []);

      // ============================================================
      // FILES
      // ============================================================

      const files = req.files || {};

      const getUploadedFile = (fieldName) => {
        return files[fieldName]?.[0]?.filename || null;
      };

      const profilePicture = getUploadedFile("profile_picture");
      const aadharFront = getUploadedFile("aadhar_number_front_photo");
      const aadharBack = getUploadedFile("aadhar_number_back_photo");
      const panFront = getUploadedFile("pan_number_front_photo");
      const panBack = getUploadedFile("pan_number_back_photo");
      const bankDocument = getUploadedFile("bank_document");
      const nomineePhoto = getUploadedFile("nominee_photo");
      const nomineeAadharFront = getUploadedFile("nominee_aadhar_card_front");
      const nomineeAadharBack = getUploadedFile("nominee_aadhar_card_back");
      const nomineePanFront = getUploadedFile("nominee_pan_card_front");
      const nomineePanBack = getUploadedFile("nominee_pan_card_back");
      const chequeLeaf = getUploadedFile("cheque_leaf");

      // ============================================================
      // BASIC VALIDATION
      // ============================================================

      const errors = [];

      if (!full_name || !String(full_name).trim()) {
        errors.push("full_name is required");
      }

      if (!phone_number || !String(phone_number).trim()) {
        errors.push("phone number is required");
      }

      if (errors.length > 0) {
        return res.status(422).json({
          success: false,
          errors,
        });
      }

      // ============================================================
      // CLEAN CUSTOMER VALUES
      // ============================================================

      const cleanName = formatName(full_name);
      const cleanLastName = formatName(last_name);
      const cleanGuardianName = formatName(guardian_name);
      const cleanPhone = String(phone_number).trim().replace(/\D/g, "");
      const cleanEmail = String(email || "")
        .trim()
        .toLowerCase();
      const cleanUsername = String(user_name || "").trim();
      const cleanWhatsapp = String(whatsapp_number || "")
        .trim()
        .replace(/\D/g, "");

      // ============================================================
      // MOBILE VALIDATION
      // ============================================================

      if (!cleanPhone || cleanPhone.length !== 10) {
        return res.status(400).json({
          success: false,
          error: "Valid 10-digit mobile number is required",
        });
      }

      // ============================================================
      // CUSTOMER ID
      // ============================================================

      const customerDbId =
        id !== undefined && id !== null && id !== "" ? Number(id) : null;

      console.log("Customer DB ID: ", customerDbId);

      if (
        customerDbId !== null &&
        (!Number.isInteger(customerDbId) || customerDbId <= 0)
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid customer ID",
        });
      }

      if (customerDbId) {
        const existingCustomer = await prisma.amigoUsers.findUnique({
          where: {
            id: customerDbId,
          },
          select: {
            id: true,
          },
        });

        if (!existingCustomer) {
          return res.status(404).json({
            success: false,
            error: "Customer not found",
          });
        }
      }

      // ============================================================
      // CHECK MOBILE
      // ============================================================

      const existingMobile = await prisma.amigoUsers.findFirst({
        where: {
          phoneNumber: cleanPhone,
          status: {
            not: "2",
          },
          ...(customerDbId
            ? {
              id: {
                not: customerDbId,
              },
            }
            : {}),
        },
      });

      if (existingMobile) {
        return res.status(409).json({
          success: false,
          error: "This phone number is already registered",
        });
      }

      // ============================================================
      // CHECK EMAIL
      // ============================================================

      if (cleanEmail) {
        const existingEmail = await prisma.amigoUsers.findFirst({
          where: {
            email: cleanEmail,
            status: {
              not: "2",
            },
            ...(customerDbId
              ? {
                id: {
                  not: customerDbId,
                },
              }
              : {}),
          },
        });

        if (existingEmail) {
          return res.status(409).json({
            success: false,
            error: "This email is already registered",
          });
        }
      }

      // ============================================================
      // CHECK USERNAME
      // ============================================================

      if (cleanUsername) {
        const existingUsername = await prisma.amigoUsers.findFirst({
          where: {
            userName: cleanUsername,
            ...(customerDbId
              ? {
                id: {
                  not: customerDbId,
                },
              }
              : {}),
          },
        });

        if (existingUsername) {
          return res.status(409).json({
            success: false,
            error: "This username is already registered",
          });
        }
      }

      // ============================================================
      // CHECK REFERRAL KEY
      // ============================================================

      const requestedReferralKey = referral_key
        ? String(referral_key).trim()
        : "";

      if (requestedReferralKey) {
        const existingReferral = await prisma.amigoUsers.findFirst({
          where: {
            referralKey: requestedReferralKey,
            ...(customerDbId
              ? {
                id: {
                  not: customerDbId,
                },
              }
              : {}),
          },
        });

        if (existingReferral) {
          return res.status(409).json({
            success: false,
            error: "Referral key already exists",
          });
        }
      }

      // ============================================================
      // TRANSACTION
      // ============================================================

      const result = await prisma.$transaction(async (tx) => {
        // ========================================================
        // UPDATE
        // ========================================================

        if (customerDbId) {
          // ------------------------------------------------------
          // FIND CUSTOMER
          // ------------------------------------------------------

          const existingCustomer = await tx.amigoUsers.findUnique({
            where: {
              id: customerDbId,
            },
          });

          if (!existingCustomer) {
            throw new Error("CUSTOMER_NOT_FOUND");
          }

          // ------------------------------------------------------
          // CUSTOMER UPDATE
          // ------------------------------------------------------

          const updatedCustomer = await tx.amigoUsers.update({
            where: {
              id: customerDbId,
            },

            data: {
              fullName: cleanName,
              lastName: cleanLastName,
              guardianName: cleanGuardianName,
              userName: cleanUsername,
              email: cleanEmail,
              phoneCode: String(phone_code || "91").trim(),
              phoneNumber: cleanPhone,
              whatsappNumber: cleanWhatsapp || null,
              language: String(language || "en").trim(),
              status: String(status ?? "1").trim(),
              isVerified: String(is_verified ?? "1").trim(),
              group: String(group || "customer").trim(),
              aboutUs: String(about_us || "").trim(),
              ...(requestedReferralKey
                ? {
                  referralKey: requestedReferralKey,
                }
                : {}),

              referBy: refer_by ? String(refer_by).trim() : null,
              salespersonId:
                salesperson_id !== undefined &&
                  salesperson_id !== null &&
                  salesperson_id !== ""
                  ? salesperson_id
                  : null,

              ...(profilePicture
                ? {
                  profilePicture: profilePicture,
                }
                : {}),

              modified: new Date(),
            },
          });

          // ======================================================
          // PROFILE
          // ======================================================

          await tx.amigoUserProfile.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              birthday: profile.birthday || null,
              anniversary: profile.anniversary || null,
              about: profile.about || null,
              age: profile.age || null,
              gender: profile.gender || null,
              occupation: profile.occupation || null,
              annualIncome: profile.annual_income || null,
              sourceOfIncome: profile.source_of_income || null,
              monthlyIncome: profile.monthly_income || null,
              companyName: profile.company_name || null,
              workExperience:
                profile.work_experience !== undefined &&
                  profile.work_experience !== null &&
                  profile.work_experience !== ""
                  ? Number(profile.work_experience)
                  : null,
              profileUpdated:
                profile.profile_updated !== undefined
                  ? Number(profile.profile_updated)
                  : null,
              emergencyContactName: profile.emergency_contact_name || null,
              emergencyContactRelation:
                profile.emergency_contact_relation || null,
              emergencyContactPhone: profile.emergency_contact_phone || null,
              emergencyContactEmail: profile.emergency_contact_email || null,
              emergencyContactAddress:
                profile.emergency_contact_address || null,
              additionalDocuments: profile.additional_documents || null,
            },

            update: {
              birthday: profile.birthday || null,
              anniversary: profile.anniversary || null,
              about: profile.about || null,
              age: profile.age || null,
              gender: profile.gender || null,
              occupation: profile.occupation || null,
              annualIncome: profile.annual_income || null,
              sourceOfIncome: profile.source_of_income || null,
              monthlyIncome: profile.monthly_income || null,
              companyName: profile.company_name || null,
              workExperience:
                profile.work_experience !== undefined &&
                  profile.work_experience !== null &&
                  profile.work_experience !== ""
                  ? Number(profile.work_experience)
                  : null,
              profileUpdated:
                profile.profile_updated !== undefined
                  ? Number(profile.profile_updated)
                  : null,
              emergencyContactName: profile.emergency_contact_name || null,
              emergencyContactRelation:
                profile.emergency_contact_relation || null,
              emergencyContactPhone: profile.emergency_contact_phone || null,
              emergencyContactEmail: profile.emergency_contact_email || null,
              emergencyContactAddress:
                profile.emergency_contact_address || null,
              additionalDocuments: profile.additional_documents || null,
            },
          });

          // ======================================================
          // ADDRESS
          // ======================================================

          await tx.amigoUserAddress.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              address: address.address || null,
              locality: address.locality || null,
              city: address.city || null,
              district: address.district || null,
              division: address.division || null,
              area: address.area || null,
              landmark: address.landmark || null,
              state: address.state || null,
              country: address.country || null,
              postalCode:
                address.postal_code !== undefined &&
                  address.postal_code !== null &&
                  address.postal_code !== ""
                  ? Number(address.postal_code)
                  : null,
              addressUpdated:
                address.address_updated !== undefined
                  ? Number(address.address_updated)
                  : null,
            },

            update: {
              address: address.address || null,
              locality: address.locality || null,
              city: address.city || null,
              district: address.district || null,
              division: address.division || null,
              area: address.area || null,
              landmark: address.landmark || null,
              state: address.state || null,
              country: address.country || null,
              postalCode:
                address.postal_code !== undefined &&
                  address.postal_code !== null &&
                  address.postal_code !== ""
                  ? Number(address.postal_code)
                  : null,
              addressUpdated:
                address.address_updated !== undefined
                  ? Number(address.address_updated)
                  : null,
            },
          });

          // ======================================================
          // KYC
          // ======================================================

          await tx.amigoUserKyc.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              aadharNumber: kyc.aadhar_number || null,
              panNumber: kyc.pan_number || null,
              aadharNumberFrontPhoto:
                aadharFront || kyc.aadhar_number_front_photo || null,
              aadharNumberBackPhoto:
                aadharBack || kyc.aadhar_number_back_photo || null,
              panNumberFrontPhoto:
                panFront || kyc.pan_number_front_photo || null,
              panNumberBackPhoto: panBack || kyc.pan_number_back_photo || null,
              kycVerified: kyc.kyc_verified || null,
              kycType: kyc.kyc_type || null,
              kycStatus: kyc.kyc_status || null,
              kycCompleted:
                kyc.kyc_completed !== undefined
                  ? Number(kyc.kyc_completed)
                  : null,
              kycVerifiedDate: kyc.kyc_verified_date || null,
              kycUpdated:
                kyc.kyc_updated !== undefined ? Number(kyc.kyc_updated) : null,
              chequeNo: kyc.cheque_no || null,
              chequeLeaf: chequeLeaf || kyc.cheque_leaf || null,
            },

            update: {
              aadharNumber: kyc.aadhar_number || null,
              panNumber: kyc.pan_number || null,
              aadharNumberFrontPhoto:
                aadharFront || kyc.aadhar_number_front_photo || undefined,
              aadharNumberBackPhoto:
                aadharBack || kyc.aadhar_number_back_photo || undefined,
              panNumberFrontPhoto:
                panFront || kyc.pan_number_front_photo || undefined,
              panNumberBackPhoto:
                panBack || kyc.pan_number_back_photo || undefined,
              kycVerified: kyc.kyc_verified || null,
              kycType: kyc.kyc_type || null,
              kycStatus: kyc.kyc_status || null,
              kycCompleted:
                kyc.kyc_completed !== undefined
                  ? Number(kyc.kyc_completed)
                  : null,
              kycVerifiedDate: kyc.kyc_verified_date || null,
              kycUpdated:
                kyc.kyc_updated !== undefined ? Number(kyc.kyc_updated) : null,
              chequeNo: kyc.cheque_no || null,
              chequeLeaf: chequeLeaf || kyc.cheque_leaf || undefined,
            },
          });

          // ======================================================
          // BANK
          // ======================================================

          await tx.amigoUserBank.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              bankAcountHolderName: bank.bank_acount_holder_name || null,
              bankName: bank.bank_name || null,
              bankIfscCode: bank.bank_ifsc_code || null,
              bankBranch: bank.bank_branch || null,
              bankAccountNumber: bank.bank_account_number || null,
              confirmBankAccountNumber:
                bank.confirm_bank_account_number || null,
              bankUpiId: bank.bank_upi_id || null,
              bankVerificationStatus: bank.bank_verification_status || null,
              bankDocument: bankDocument || bank.bank_document || null,
              bankUpdated:
                bank.bank_updated !== undefined
                  ? Number(bank.bank_updated)
                  : null,
            },

            update: {
              bankAcountHolderName: bank.bank_acount_holder_name || null,
              bankName: bank.bank_name || null,
              bankIfscCode: bank.bank_ifsc_code || null,
              bankBranch: bank.bank_branch || null,
              bankAccountNumber: bank.bank_account_number || null,
              confirmBankAccountNumber:
                bank.confirm_bank_account_number || null,
              bankUpiId: bank.bank_upi_id || null,
              bankVerificationStatus: bank.bank_verification_status || null,
              bankDocument: bankDocument || bank.bank_document || undefined,
              bankUpdated:
                bank.bank_updated !== undefined
                  ? Number(bank.bank_updated)
                  : null,
            },
          });

          // ======================================================
          // NOMINEE
          // ======================================================

          await tx.amigoUserNominee.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              nomineeName: nominee.nominee_name || null,
              nomineeGender: nominee.nominee_gender || null,
              nomineeRelationship: nominee.nominee_relationship || null,
              nomineeDob: nominee.nominee_dob || null,
              nomineeIdProofType: nominee.nominee_id_proof_type || null,
              nomineeIdProofNumber: nominee.nominee_id_proof_number || null,
              nomineeMobileNumber: nominee.nominee_mobile_number || null,
              nomineeEmail: nominee.nominee_email || null,
              nomineePhoto: nomineePhoto || nominee.nominee_photo || null,
              nomineeAadharCardFront:
                nomineeAadharFront || nominee.nominee_aadhar_card_front || null,
              nomineeAadharCardBack:
                nomineeAadharBack || nominee.nominee_aadhar_card_back || null,
              nomineePanCardFront:
                nomineePanFront || nominee.nominee_pan_card_front || null,
              nomineePanCardBack:
                nomineePanBack || nominee.nominee_pan_card_back || null,
              nomineeBankAcountHolderName:
                nominee.nominee_bank_acount_holder_name || null,
              nomineeBankName: nominee.nominee_bank_name || null,
              nomineeBankIfscCode: nominee.nominee_bank_ifsc_code || null,
              nomineeBankAccountNumber:
                nominee.nominee_bank_account_number || null,
              nomineeBankUpiId: nominee.nominee_bank_upi_id || null,
              nomineeBankBranch: nominee.nominee_bank_branch || null,
              nomineeAddress: nominee.nominee_address || null,
              nomineeArea: nominee.nominee_area || null,
              nomineeLocality: nominee.nominee_locality || null,
              nomineeCity: nominee.nominee_city || null,
              nomineeLandmark: nominee.nominee_landmark || null,
              nomineeDistrict: nominee.nominee_district || null,
              nomineeDivision: nominee.nominee_division || null,
              nomineeState: nominee.nominee_state || null,
              nomineeCountry: nominee.nominee_country || null,
              nomineePostalCode: nominee.nominee_postal_code || null,
              nomineeUpdated:
                nominee.nominee_updated !== undefined
                  ? Number(nominee.nominee_updated)
                  : null,
            },

            update: {
              nomineeName: nominee.nominee_name || null,
              nomineeGender: nominee.nominee_gender || null,
              nomineeRelationship: nominee.nominee_relationship || null,
              nomineeDob: nominee.nominee_dob || null,
              nomineeIdProofType: nominee.nominee_id_proof_type || null,
              nomineeIdProofNumber: nominee.nominee_id_proof_number || null,
              nomineeMobileNumber: nominee.nominee_mobile_number || null,
              nomineeEmail: nominee.nominee_email || null,
              nomineePhoto: nomineePhoto || nominee.nominee_photo || undefined,
              nomineeAadharCardFront:
                nomineeAadharFront ||
                nominee.nominee_aadhar_card_front ||
                undefined,
              nomineeAadharCardBack:
                nomineeAadharBack ||
                nominee.nominee_aadhar_card_back ||
                undefined,
              nomineePanCardFront:
                nomineePanFront || nominee.nominee_pan_card_front || undefined,
              nomineePanCardBack:
                nomineePanBack || nominee.nominee_pan_card_back || undefined,
              nomineeBankAcountHolderName:
                nominee.nominee_bank_acount_holder_name || null,
              nomineeBankName: nominee.nominee_bank_name || null,
              nomineeBankIfscCode: nominee.nominee_bank_ifsc_code || null,
              nomineeBankAccountNumber:
                nominee.nominee_bank_account_number || null,
              nomineeBankUpiId: nominee.nominee_bank_upi_id || null,
              nomineeBankBranch: nominee.nominee_bank_branch || null,
              nomineeAddress: nominee.nominee_address || null,
              nomineeArea: nominee.nominee_area || null,
              nomineeLocality: nominee.nominee_locality || null,
              nomineeCity: nominee.nominee_city || null,
              nomineeLandmark: nominee.nominee_landmark || null,
              nomineeDistrict: nominee.nominee_district || null,
              nomineeDivision: nominee.nominee_division || null,
              nomineeState: nominee.nominee_state || null,
              nomineeCountry: nominee.nominee_country || null,
              nomineePostalCode: nominee.nominee_postal_code || null,
              nomineeUpdated:
                nominee.nominee_updated !== undefined
                  ? Number(nominee.nominee_updated)
                  : null,
            },
          });

          // ======================================================
          // BILLING ADDRESS
          // ======================================================

          await tx.amigoUserBillingAddress.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              billAddGst: billing_address.bill_add_gst || null,
              billAddFullName: billing_address.bill_add_full_name || null,
              billAddCompanyName: billing_address.bill_add_company_name || null,
              billAddStreetAddress:
                billing_address.bill_add_street_address || null,
              billAddLocality: billing_address.bill_add_locality || null,
              billAddCity: billing_address.bill_add_city || null,
              billAddDistrict: billing_address.bill_add_district || "",
              billAddDivision: billing_address.bill_add_division || "",
              billAddState: billing_address.bill_add_state || null,
              billAddCountry: billing_address.bill_add_country || null,
              billAddPostalCode: billing_address.bill_add_postal_code || "",
              billGstinNumber: billing_address.bill_gstin_number || "",
            },

            update: {
              billAddGst: billing_address.bill_add_gst || null,
              billAddFullName: billing_address.bill_add_full_name || null,
              billAddCompanyName: billing_address.bill_add_company_name || null,
              billAddStreetAddress:
                billing_address.bill_add_street_address || null,
              billAddLocality: billing_address.bill_add_locality || null,
              billAddCity: billing_address.bill_add_city || null,
              billAddDistrict: billing_address.bill_add_district || "",
              billAddDivision: billing_address.bill_add_division || "",
              billAddState: billing_address.bill_add_state || null,
              billAddCountry: billing_address.bill_add_country || null,
              billAddPostalCode: billing_address.bill_add_postal_code || "",
              billGstinNumber: billing_address.bill_gstin_number || "",
            },
          });

          // ======================================================
          // SETTINGS
          // ======================================================

          await tx.amigoUserSettings.upsert({
            where: {
              userId: customerDbId,
            },

            create: {
              userId: customerDbId,
              notifyGoldRateFlag:
                settings.notify_gold_rate_flag !== undefined
                  ? Number(settings.notify_gold_rate_flag)
                  : 0,
              notifyWhatsappPdfFlag:
                settings.notify_whatsapp_pdf_flag !== undefined
                  ? Number(settings.notify_whatsapp_pdf_flag)
                  : 0,
              notifyWhatsappFlag:
                settings.notify_whatsapp_flag !== undefined
                  ? Number(settings.notify_whatsapp_flag)
                  : 0,
              notifyWhatsappImageFlag:
                settings.notify_whatsapp_image_flag !== undefined
                  ? Number(settings.notify_whatsapp_image_flag)
                  : 0,
              notifyFlag:
                settings.notify_flag !== undefined
                  ? Number(settings.notify_flag)
                  : 0,
              userNotificationCount:
                settings.user_notification_count !== undefined
                  ? Number(settings.user_notification_count)
                  : 0,
              redeemByWeight:
                settings.redeem_by_weight !== undefined
                  ? Number(settings.redeem_by_weight)
                  : 0,
              redeemByCash:
                settings.redeem_by_cash !== undefined
                  ? Number(settings.redeem_by_cash)
                  : 0,
              redeemByShop:
                settings.redeem_by_shop !== undefined
                  ? Number(settings.redeem_by_shop)
                  : 0,
              redeemByProducts:
                settings.redeem_by_products !== undefined
                  ? Number(settings.redeem_by_products)
                  : 0,
            },

            update: {
              notifyGoldRateFlag:
                settings.notify_gold_rate_flag !== undefined
                  ? Number(settings.notify_gold_rate_flag)
                  : 0,
              notifyWhatsappPdfFlag:
                settings.notify_whatsapp_pdf_flag !== undefined
                  ? Number(settings.notify_whatsapp_pdf_flag)
                  : 0,
              notifyWhatsappFlag:
                settings.notify_whatsapp_flag !== undefined
                  ? Number(settings.notify_whatsapp_flag)
                  : 0,
              notifyWhatsappImageFlag:
                settings.notify_whatsapp_image_flag !== undefined
                  ? Number(settings.notify_whatsapp_image_flag)
                  : 0,
              notifyFlag:
                settings.notify_flag !== undefined
                  ? Number(settings.notify_flag)
                  : 0,
              userNotificationCount:
                settings.user_notification_count !== undefined
                  ? Number(settings.user_notification_count)
                  : 0,
              redeemByWeight:
                settings.redeem_by_weight !== undefined
                  ? Number(settings.redeem_by_weight)
                  : 0,
              redeemByCash:
                settings.redeem_by_cash !== undefined
                  ? Number(settings.redeem_by_cash)
                  : 0,
              redeemByShop:
                settings.redeem_by_shop !== undefined
                  ? Number(settings.redeem_by_shop)
                  : 0,
              redeemByProducts:
                settings.redeem_by_products !== undefined
                  ? Number(settings.redeem_by_products)
                  : 0,
            },
          });

          // ======================================================
          // SHIPPING ADDRESSES
          // ======================================================

          if (Array.isArray(shipping_addresses)) {
            await tx.amigoShippingAddress.deleteMany({
              where: {
                userId: customerDbId,
              },
            });

            if (shipping_addresses.length > 0) {
              await tx.amigoShippingAddress.createMany({
                data: shipping_addresses.map((item) => ({
                  userId: customerDbId,
                  fullName: item.full_name || null,
                  companyName: item.company_name || null,
                  nickName: item.nick_name || null,
                  address1: item.address1 || null,
                  address2: item.address2 || null,
                  city: item.city || null,
                  state: item.state || null,
                  country: item.country || null,
                  postalCode:
                    item.postal_code !== undefined &&
                      item.postal_code !== null &&
                      item.postal_code !== ""
                      ? Number(item.postal_code)
                      : null,
                  phone: item.phone_number || null,
                  altPhone:
                    item.alt_phone !== undefined &&
                      item.alt_phone !== null &&
                      item.alt_phone !== ""
                      ? Number(item.alt_phone)
                      : null,
                  addressType: item.address_type || null,
                  primary: item.primary || null,
                })),
              });
            }
          }

          return {
            type: "update",
            customer: updatedCustomer,
          };
        }

        // --------------------------------------------------------
        // CUSTOMER PREFIX SETTINGS
        // --------------------------------------------------------

        const customerPrefix = await tx.amigoChitOrderPrefix.findFirst({
          where: {
            title: "Customer",
          },
        });

        if (!customerPrefix) {
          throw new Error("CUSTOMER_PREFIX_NOT_FOUND");
        }

        // --------------------------------------------------------
        // CUSTOMER SERIES
        // --------------------------------------------------------

        const lastCustomer = await tx.amigoUsers.findFirst({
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

        // --------------------------------------------------------
        // CUSTOMER ID FORMAT
        // --------------------------------------------------------

        const orderFormat = Array.isArray(customerPrefix.orderFormat)
          ? customerPrefix.orderFormat
          : ["prefix", "autoincrementnumber"];

        // --------------------------------------------------------
        // GENERATE CUSTOMER ID
        // --------------------------------------------------------

        const generatedCustomerId = buildPrefixedId(customerPrefix, nextNumber);

        console.log("========================================");
        console.log("Customer Prefix:", customerPrefix.prefix);
        console.log("Starting Number:", customerPrefix.startingNumber);
        console.log("Last Customer Series:", lastCustomer?.customerSeries);
        console.log("Next Customer Number:", nextNumber);
        console.log("Order Format:", orderFormat);
        console.log("Generated Customer ID:", generatedCustomerId);
        console.log("========================================");

        // --------------------------------------------------------
        // REFERRAL KEY
        // --------------------------------------------------------

        let generatedReferralKey = requestedReferralKey;

        if (!generatedReferralKey) {
          generatedReferralKey = `${customerPrefix.prefix}-${Math.random()
            .toString(36)
            .substring(2, 12)}`;
        }

        // --------------------------------------------------------
        // CREATE CUSTOMER
        // --------------------------------------------------------

        const newCustomer = await tx.amigoUsers.create({
          data: {
            customerId: generatedCustomerId,
            customerSeries: nextNumber,
            fullName: cleanName,
            lastName: cleanLastName,
            guardianName: cleanGuardianName,
            userName: cleanUsername,
            email: cleanEmail,
            language: String(language || "en").trim(),
            phoneCode: String(phone_code || "91").trim(),
            phoneNumber: cleanPhone,
            whatsappNumber: cleanWhatsapp || null,
            mpin: "",
            mpinStatus: "",
            status: String(status ?? "1").trim(),
            isVerified: String(is_verified ?? "1").trim(),
            otp: "",
            verifyCode: "",
            phoneVerificationCode: 0,
            group: String(group || "customer").trim(),
            aboutUs: String(about_us || "").trim(),
            referralKey: generatedReferralKey,
            referBy: refer_by ? String(refer_by).trim() : null,
            salespersonId:
              salesperson_id !== undefined &&
                salesperson_id !== null &&
                salesperson_id !== ""
                ? salesperson_id
                : null,
            profilePicture:
              profilePicture || String(req.body.profile_picture || "").trim(),
            source: "OFFLINE",
            created: new Date(),
            modified: new Date(),
          },
        });

        const newUserId = newCustomer.id;

        // ========================================================
        // PROFILE
        // ========================================================

        await tx.amigoUserProfile.create({
          data: {
            userId: newUserId,
            birthday: profile.birthday || null,
            about: profile.about || null,
            age: profile.age || null,
            gender: profile.gender || null,
            occupation: profile.occupation || null,
            annualIncome: profile.annual_income || null,
            sourceOfIncome: profile.source_of_income || null,
            monthlyIncome: profile.monthly_income || null,
            companyName: profile.company_name || null,
            workExperience:
              profile.work_experience !== undefined &&
                profile.work_experience !== null &&
                profile.work_experience !== ""
                ? Number(profile.work_experience)
                : null,
            profileUpdated:
              profile.profile_updated !== undefined
                ? Number(profile.profile_updated)
                : null,
            emergencyContactName: profile.emergency_contact_name || null,
            emergencyContactRelation:
              profile.emergency_contact_relation || null,
            emergencyContactPhone: profile.emergency_contact_phone || null,
            emergencyContactEmail: profile.emergency_contact_email || null,
            emergencyContactAddress: profile.emergency_contact_address || null,
            additionalDocuments: profile.additional_documents || null,
          },
        });

        // ========================================================
        // ADDRESS
        // ========================================================

        await tx.amigoUserAddress.create({
          data: {
            userId: newUserId,
            address: address.address || null,
            locality: address.locality || null,
            city: address.city || null,
            district: address.district || null,
            division: address.division || null,
            area: address.area || null,
            landmark: address.landmark || null,
            state: address.state || null,
            country: address.country || null,
            postalCode:
              address.postal_code !== undefined &&
                address.postal_code !== null &&
                address.postal_code !== ""
                ? Number(address.postal_code)
                : null,
            addressUpdated:
              address.address_updated !== undefined
                ? Number(address.address_updated)
                : null,
          },
        });

        // ========================================================
        // KYC
        // ========================================================

        await tx.amigoUserKyc.create({
          data: {
            userId: newUserId,
            aadharNumber: kyc.aadhar_number || null,
            panNumber: kyc.pan_number || null,
            aadharNumberFrontPhoto:
              aadharFront || kyc.aadhar_number_front_photo || null,
            aadharNumberBackPhoto:
              aadharBack || kyc.aadhar_number_back_photo || null,
            panNumberFrontPhoto: panFront || kyc.pan_number_front_photo || null,
            panNumberBackPhoto: panBack || kyc.pan_number_back_photo || null,
            kycVerified: kyc.kyc_verified || null,
            kycType: kyc.kyc_type || null,
            kycStatus: kyc.kyc_status || null,
            kycCompleted:
              kyc.kyc_completed !== undefined
                ? Number(kyc.kyc_completed)
                : null,
            kycVerifiedDate: kyc.kyc_verified_date || null,
            kycUpdated:
              kyc.kyc_updated !== undefined ? Number(kyc.kyc_updated) : null,
            chequeNo: kyc.cheque_no || null,
            chequeLeaf: chequeLeaf || kyc.cheque_leaf || null,
          },
        });

        // ========================================================
        // BANK
        // ========================================================

        await tx.amigoUserBank.create({
          data: {
            userId: newUserId,
            bankAcountHolderName: bank.bank_acount_holder_name || null,
            bankName: bank.bank_name || null,
            bankIfscCode: bank.bank_ifsc_code || null,
            bankBranch: bank.bank_branch || null,
            bankAccountNumber: bank.bank_account_number || null,
            confirmBankAccountNumber: bank.confirm_bank_account_number || null,
            bankUpiId: bank.bank_upi_id || null,
            bankVerificationStatus: bank.bank_verification_status || null,
            bankDocument: bankDocument || bank.bank_document || null,
            bankUpdated:
              bank.bank_updated !== undefined
                ? Number(bank.bank_updated)
                : null,
          },
        });

        // ========================================================
        // NOMINEE
        // ========================================================

        await tx.amigoUserNominee.create({
          data: {
            userId: newUserId,
            nomineeName: nominee.nominee_name || null,
            nomineeGender: nominee.nominee_gender || null,
            nomineeRelationship: nominee.nominee_relationship || null,
            nomineeDob: nominee.nominee_dob || null,
            nomineeIdProofType: nominee.nominee_id_proof_type || null,
            nomineeIdProofNumber: nominee.nominee_id_proof_number || null,
            nomineeMobileNumber: nominee.nominee_mobile_number || null,
            nomineeEmail: nominee.nominee_email || null,
            nomineePhoto: nomineePhoto || nominee.nominee_photo || null,
            nomineeAadharCardFront:
              nomineeAadharFront || nominee.nominee_aadhar_card_front || null,
            nomineeAadharCardBack:
              nomineeAadharBack || nominee.nominee_aadhar_card_back || null,
            nomineePanCardFront:
              nomineePanFront || nominee.nominee_pan_card_front || null,
            nomineePanCardBack:
              nomineePanBack || nominee.nominee_pan_card_back || null,
            nomineeBankAcountHolderName:
              nominee.nominee_bank_acount_holder_name || null,
            nomineeBankName: nominee.nominee_bank_name || null,
            nomineeBankIfscCode: nominee.nominee_bank_ifsc_code || null,
            nomineeBankAccountNumber:
              nominee.nominee_bank_account_number || null,
            nomineeBankUpiId: nominee.nominee_bank_upi_id || null,
            nomineeBankBranch: nominee.nominee_bank_branch || null,
            nomineeAddress: nominee.nominee_address || null,
            nomineeArea: nominee.nominee_area || null,
            nomineeLocality: nominee.nominee_locality || null,
            nomineeCity: nominee.nominee_city || null,
            nomineeLandmark: nominee.nominee_landmark || null,
            nomineeDistrict: nominee.nominee_district || null,
            nomineeDivision: nominee.nominee_division || null,
            nomineeState: nominee.nominee_state || null,
            nomineeCountry: nominee.nominee_country || null,
            nomineePostalCode: nominee.nominee_postal_code || null,
            nomineeUpdated:
              nominee.nominee_updated !== undefined
                ? Number(nominee.nominee_updated)
                : null,
          },
        });

        // ========================================================
        // BILLING ADDRESS
        // ========================================================

        await tx.amigoUserBillingAddress.create({
          data: {
            userId: newUserId,
            billAddGst: billing_address.bill_add_gst || null,
            billAddFullName: billing_address.bill_add_full_name || null,
            billAddCompanyName: billing_address.bill_add_company_name || null,
            billAddStreetAddress:
              billing_address.bill_add_street_address || null,
            billAddLocality: billing_address.bill_add_locality || null,
            billAddCity: billing_address.bill_add_city || null,
            billAddDistrict: billing_address.bill_add_district || "",
            billAddDivision: billing_address.bill_add_division || "",
            billAddState: billing_address.bill_add_state || null,
            billAddCountry: billing_address.bill_add_country || null,
            billAddPostalCode: billing_address.bill_add_postal_code || "",
            billGstinNumber: billing_address.bill_gstin_number || "",
          },
        });

        // ========================================================
        // SETTINGS
        // ========================================================

        await tx.amigoUserSettings.create({
          data: {
            userId: newUserId,
            notifyGoldRateFlag:
              settings.notify_gold_rate_flag !== undefined
                ? Number(settings.notify_gold_rate_flag)
                : 0,

            notifyWhatsappPdfFlag:
              settings.notify_whatsapp_pdf_flag !== undefined
                ? Number(settings.notify_whatsapp_pdf_flag)
                : 0,

            notifyWhatsappFlag:
              settings.notify_whatsapp_flag !== undefined
                ? Number(settings.notify_whatsapp_flag)
                : 0,

            notifyWhatsappImageFlag:
              settings.notify_whatsapp_image_flag !== undefined
                ? Number(settings.notify_whatsapp_image_flag)
                : 0,

            notifyFlag:
              settings.notify_flag !== undefined
                ? Number(settings.notify_flag)
                : 0,

            userNotificationCount:
              settings.user_notification_count !== undefined
                ? Number(settings.user_notification_count)
                : 0,

            redeemByWeight:
              settings.redeem_by_weight !== undefined
                ? Number(settings.redeem_by_weight)
                : 0,

            redeemByCash:
              settings.redeem_by_cash !== undefined
                ? Number(settings.redeem_by_cash)
                : 0,

            redeemByShop:
              settings.redeem_by_shop !== undefined
                ? Number(settings.redeem_by_shop)
                : 0,

            redeemByProducts:
              settings.redeem_by_products !== undefined
                ? Number(settings.redeem_by_products)
                : 0,
          },
        });

        // ========================================================
        // SHIPPING ADDRESSES
        // ========================================================

        if (
          Array.isArray(shipping_addresses) &&
          shipping_addresses.length > 0
        ) {
          await tx.amigoShippingAddress.createMany({
            data: shipping_addresses.map((item) => ({
              userId: newUserId,
              fullName: item.full_name || null,
              companyName: item.company_name || null,
              nickName: item.nick_name || null,
              address1: item.address1 || null,
              address2: item.address2 || null,
              city: item.city || null,
              state: item.state || null,
              country: item.country || null,
              postalCode:
                item.postal_code !== undefined &&
                  item.postal_code !== null &&
                  item.postal_code !== ""
                  ? Number(item.postal_code)
                  : null,
              phone: item.phone_number || null,
              altPhone:
                item.alt_phone !== undefined &&
                  item.alt_phone !== null &&
                  item.alt_phone !== ""
                  ? Number(item.alt_phone)
                  : null,
              addressType: item.address_type || null,
              primary: item.primary || null,
            })),
          });
        }

        return {
          type: "create",
          customer: newCustomer,
        };
      });

      // ============================================================
      // RESPONSE
      // ============================================================

      return res.status(result.type === "create" ? 201 : 200).json({
        success: true,

        message:
          result.type === "create"
            ? "Customer created successfully"
            : "Customer updated successfully",

        data: {
          id: result.customer.id,
          customerId: result.customer.customerId,
          customerSeries: result.customer.customerSeries,
          fullName: result.customer.fullName,
          phoneNumber: result.customer.phoneNumber,
          email: result.customer.email,
          profilePicture: result.customer.profilePicture || null,
        },
      });
    } catch (err) {
      console.error("Customer create/update error:", err);

      // ============================================================
      // CUSTOMER NOT FOUND
      // ============================================================

      if (err.message === "CUSTOMER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          error: "Customer not found",
        });
      }

      // ============================================================
      // PRISMA UNIQUE ERROR
      // ============================================================

      if (err.code === "P2002") {
        console.error("========== PRISMA P2002 ==========");
        console.error("Error:", err);
        console.error("Meta:", err.meta);
        console.error("Target:", err.meta?.target);
        console.error("=================================");

        const target = err.meta?.target;

        const targetFields = Array.isArray(target)
          ? target
          : target
            ? [target]
            : [];

        if (
          targetFields.includes("email") ||
          targetFields.includes("email_address")
        ) {
          return res.status(409).json({
            success: false,
            error: "This email is already registered",
          });
        }

        if (
          targetFields.includes("phoneNumber") ||
          targetFields.includes("phone_number")
        ) {
          return res.status(409).json({
            success: false,
            error: "This phone number is already registered",
          });
        }

        if (
          targetFields.includes("userName") ||
          targetFields.includes("user_name")
        ) {
          return res.status(409).json({
            success: false,
            error: "This username is already registered",
          });
        }

        if (
          targetFields.includes("referralKey") ||
          targetFields.includes("referral_key")
        ) {
          return res.status(409).json({
            success: false,
            error: "Referral key already exists",
          });
        }

        return res.status(409).json({
          success: false,
          error: "A customer with the same unique information already exists.",
        });
      }

      // ============================================================
      // MULTER ERROR
      // ============================================================

      if (err instanceof multer.MulterError) {
        return res.status(400).json({
          success: false,
          error: `File upload error: ${err.message}`,
        });
      }

      // ============================================================
      // OTHER ERROR
      // ============================================================

      return res.status(500).json({
        success: false,
        message: "Failed to create/update customer",
        error: err.message,
      });
    }
  },
);

// ========================================
// GET CUSTOMER BY ID - ADMIN
// ========================================

router.get("/customer/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, error: "Invalid customer ID" });
    }

    const customer = await prisma.amigoUsers.findUnique({
      where: { id },
      include: {
        referByCustomer: {
          select: { id: true, customerId: true, fullName: true, phoneNumber: true },
        },
        profile: true,
        address: true,
        kyc: true,
        bank: true,
        nominee: true,
        billingAddress: true,
        settings: true,
        shippingAddresses: true,
      },
    });

    if (!customer) {
      return res.status(404).json({ success: false, error: "Customer not found" });
    }

    const notifSettings = await prisma.amigoUserNotificationSettings.findFirst({
  where: { userId: id },
});

    // ── helpers (same as app-view-profile) ──
    const val = (obj, ...keys) => {
      if (!obj) return "";
      for (const key of keys) {
        if (obj[key] !== undefined && obj[key] !== null) return obj[key];
      }
      return "";
    };

    const profile = customer.profile || {};
    const address = customer.address || {};
    const kyc = customer.kyc || {};
    const bank = customer.bank || {};
    const nominee = customer.nominee || {};

    // ── bank verified flag ──
    const bankIsVerified =
      String(val(bank, "bankVerified")) === "1" ||
      String(val(bank, "bankVerificationStatus")).toLowerCase() === "verified";

    // ── wallet balances metadata ──
    let walletBalances = {};
    if (customer.walletBalances) {
      try {
        walletBalances =
          typeof customer.walletBalances === "string"
            ? JSON.parse(customer.walletBalances)
            : customer.walletBalances;
      } catch { walletBalances = {}; }
    }

    // ── wallet + carat queries ──
    // NOTE: use { id: "asc" } not { id: "asc" } — Prisma field name, not the route param
    const [totals, userGoldOrder, userSilverOrder] = await Promise.all([
      getWalletTotals(prisma, id),

      prisma.digigoldOrder.findFirst({
        where: {
          userId: id,
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },   // ✅ Prisma field "id", not the route param
        select: { caratType: true },
      }),
      prisma.digigoldOrder.findFirst({
        where: {
          userId: id,
          metalType: { in: ["silver", "SILVER"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
    ]);

    // ── gram balances ──
    const totalGold = totals.gold.grams;
    const totalSilver = totals.silver.grams;
    const goldCarat = userGoldOrder?.caratType || "24K";
    const silverCarat = userSilverOrder?.caratType || "PureSilver";

    // ── MCX rates ──
    let rates = null;
    let baseGoldRate = 0;
    let baseSilverRate = 0;
    let effectiveGoldRate = 0;
    let effectiveSilverRate = 0;

    try {
      rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });
      baseGoldRate = rates.gold["24K"];
      baseSilverRate = rates.silver;
      effectiveGoldRate = rates.gold[goldCarat] ?? baseGoldRate;
      effectiveSilverRate = silverCarat === "Sterling" ? rates.sterlingSilver : rates.silver;
    } catch (e) {
      console.warn("Rate fetch failed:", e.message);
    }

    const goldValue = parseFloat((totalGold * effectiveGoldRate).toFixed(2));
    const silverValue = parseFloat((totalSilver * effectiveSilverRate).toFixed(2));

    // ── profile completion (same weights as app-view-profile) ──
    const profileCompletionPct = (() => {
      const sections = [
        {
          weight: 15,
          fields: [
            customer.fullName,
            customer.email,
            customer.phoneNumber,
            val(profile, "gender"),
            val(profile, "birthday", "dob", "dateOfBirth"),
          ],
        },
        {
          weight: 15,
          fields: [
            val(profile, "occupation"),
            val(profile, "annualIncome"),
            val(profile, "sourceOfIncome"),
          ],
        },
        {
          weight: 15,
          fields: [
            val(address, "address", "streetAddress"),
            val(address, "city"),
            val(address, "state"),
            val(address, "country"),
            val(address, "postalCode", "postal_code"),
          ],
        },
        {
          weight: 25,
          fields: [
            val(kyc, "aadharNumber", "aadhaarNumber"),
            val(kyc, "panNumber"),
            val(kyc, "kycStatus") === "verified" ? "verified" : "",
          ],
        },
        {
          weight: 15,
          fields: [
            val(bank, "bankAccountNumber"),
            val(bank, "bankIfscCode"),
            bankIsVerified ? "1" : "",
          ],
        },
        {
          weight: 15,
          fields: [
            val(nominee, "nomineeName"),
            val(nominee, "nomineeRelationship"),
            val(nominee, "nomineeMobileNumber"),
          ],
        },
      ];

      let total = 0;
      for (const section of sections) {
        const filled = section.fields.filter(
          (f) => f !== null && f !== undefined && f !== "" && f !== false,
        ).length;
        total += (filled / section.fields.length) * section.weight;
      }
      return String(Math.round(total));
    })();

    return res.status(200).json({
      success: true,
      data: {

        // ── CUSTOMER ──
        customer: {
          id: customer.id,
          customer_id: customer.customerId,
          customer_series: customer.customerSeries,
          full_name: customer.fullName,
          last_name: customer.lastName,
          guardian_name: customer.guardianName,
          user_name: customer.userName,
          email: customer.email,
          language: customer.language,
          phone_code: customer.phoneCode,
          phone: customer.phoneNumber,
          phone_display: formatPhone(customer.phoneCode, customer.phoneNumber),
          whatsapp_number: customer.whatsappNumber,
          status: customer.status,
          is_verified: customer.isVerified,
          group: customer.group,
          about_us: customer.aboutUs,
          referral_key: customer.referralKey,
          refer_by: customer.referBy,
          salesperson_id: customer.salespersonId,
          profile_picture: getImageUrl(customer.profilePicture),
          mpin_status: customer.mpinStatus || "",
          fcm_token: customer.fcmToken || "",
          wallet_balances: customer.walletBalances || "",
          app_version: customer.appVersion || "",
          created: customer.created,
          modified: customer.modified,
          last_login_date: customer.lastLoginDate,
last_login_ip: customer.lastLoginIp,
source: customer.source,

          // ── Savings ──
          total_save_gold: totalGold.toFixed(4),
          total_save_silver: totalSilver.toFixed(4),
          total_save_amount: goldValue.toFixed(2),
          total_save_silver_amount: silverValue.toFixed(2),
          current_gold_value: `₹${goldValue.toFixed(2)}`,
          current_silver_value: `₹${silverValue.toFixed(2)}`,
          current_gold_rate: String(baseGoldRate),
          current_silver_rate: String(baseSilverRate),
          current_gold_carat: goldCarat,
          current_silver_carat: silverCarat,
          current_effective_gold_rate: String(Math.round(effectiveGoldRate)),
          current_effective_silver_rate: String(Math.round(effectiveSilverRate)),

          // ── Wallet metadata ──
          savings_gold_start_date: String(walletBalances.savings_gold_start_date || ""),
          savings_silver_start_date: String(walletBalances.savings_silver_start_date || ""),
          savings_gold_type: String(walletBalances.savings_gold_type || ""),
          savings_silver_type: String(walletBalances.savings_silver_type || ""),

          // ── Verification flags ──
          mobile_verified: customer.phoneNumber ? "1" : "0",
          email_verified: customer.email ? "1" : "0",
          bank_verified: bankIsVerified ? "1" : "0",

          // ── Profile completion ──
          profile_completion_percentage: profileCompletionPct,
        },

        Refer_by_customer: customer.referByCustomer,

        // ── PROFILE ──
        profile: customer.profile ? {
          id: customer.profile.id,
          birthday: customer.profile.birthday,
          anniversary: customer.profile.anniversary,
          about: customer.profile.about,
          age: customer.profile.age,
          gender: customer.profile.gender,
          occupation: customer.profile.occupation,
          annual_income: customer.profile.annualIncome,
          source_of_income: customer.profile.sourceOfIncome,
          monthly_income: customer.profile.monthlyIncome,
          company_name: customer.profile.companyName,
          work_experience: customer.profile.workExperience,
          profile_updated: customer.profile.profileUpdated,
          emergency_contact_name: customer.profile.emergencyContactName,
          emergency_contact_relation: customer.profile.emergencyContactRelation,
          emergency_contact_phone: customer.profile.emergencyContactPhone,
          emergency_contact_email: customer.profile.emergencyContactEmail,
          emergency_contact_address: customer.profile.emergencyContactAddress,
          additional_documents: customer.profile.additionalDocuments,
        } : null,

        // ── ADDRESS ──
        address: customer.address ? {
          id: customer.address.id,
          address: customer.address.address,
          locality: customer.address.locality,
          city: customer.address.city,
          district: customer.address.district,
          division: customer.address.division,
          area: customer.address.area,
          landmark: customer.address.landmark,
          state: customer.address.state,
          country: customer.address.country,
          postal_code: customer.address.postalCode,
          address_updated: customer.address.addressUpdated,
        } : null,

        // ── KYC ──
        kyc: customer.kyc ? {
          id: customer.kyc.id,
          aadhar_name: customer.kyc.aadhaarName,
          aadhar_number: customer.kyc.aadharNumber,
          aadhaar_dob: customer.kyc.aadhaarDob,
          aadhaar_gender: customer.kyc.aadhaarGender,
          pan_name: customer.kyc.panName,
          pan_father_name: customer.kyc.panFatherName,
          pan_dob: customer.kyc.panDob,
          pan_number: customer.kyc.panNumber,
          aadhar_number_front_photo: getImageUrl(customer.kyc.aadharNumberFrontPhoto),
          aadhar_number_back_photo: getImageUrl(customer.kyc.aadharNumberBackPhoto),
          pan_number_front_photo: getImageUrl(customer.kyc.panNumberFrontPhoto),
          pan_number_back_photo: getImageUrl(customer.kyc.panNumberBackPhoto),
          kyc_verified: customer.kyc.kycVerified,
          kyc_type: customer.kyc.kycType,
          kyc_status: customer.kyc.kycStatus,
          kyc_verification_mode: customer.kyc.kycVerificationMode,
          kyc_completed: customer.kyc.kycCompleted,
          kyc_verified_date: customer.kyc.kycVerifiedDate,
          kyc_updated: customer.kyc.kycUpdated,
          cheque_no: customer.kyc.chequeNo,
          cheque_leaf: customer.kyc.chequeLeaf,
          bank_account_number: customer.kyc.bankAccountNumber,
          bank_ifsc_code: customer.kyc.bankIfscCode
        } : null,

        // ── BANK ──
        bank: customer.bank ? {
          id: customer.bank.id,
          bank_acount_holder_name: customer.bank.bankAcountHolderName,
          bank_name: customer.bank.bankName,
          bank_ifsc_code: customer.bank.bankIfscCode,
          bank_branch: customer.bank.bankBranch,
          bank_account_number: customer.bank.bankAccountNumber,
          confirm_bank_account_number: customer.bank.confirmBankAccountNumber,
          bank_upi_id: customer.bank.bankUpiId,
          bank_verification_status: customer.bank.bankVerificationStatus,
          bank_document: getImageUrl(customer.bank.bankDocument),
          bank_updated: customer.bank.bankUpdated,
        } : null,

        // ── NOMINEE ──
        nominee: customer.nominee ? {
          id: customer.nominee.id,
          nominee_name: customer.nominee.nomineeName,
          nominee_gender: customer.nominee.nomineeGender,
          nominee_relationship: customer.nominee.nomineeRelationship,
          nominee_dob: customer.nominee.nomineeDob,
          nominee_id_proof_type: customer.nominee.nomineeIdProofType,
          nominee_id_proof_number: customer.nominee.nomineeIdProofNumber,
          nominee_mobile_number: customer.nominee.nomineeMobileNumber,
          nominee_email: customer.nominee.nomineeEmail,
          nominee_photo: customer.nominee.nomineePhoto,
          nominee_aadhar_card_front: customer.nominee.nomineeAadharCardFront,
          nominee_aadhar_card_back: customer.nominee.nomineeAadharCardBack,
          nominee_pan_card_front: customer.nominee.nomineePanCardFront,
          nominee_pan_card_back: customer.nominee.nomineePanCardBack,
          nominee_bank_acount_holder_name: customer.nominee.nomineeBankAcountHolderName,
          nominee_bank_name: customer.nominee.nomineeBankName,
          nominee_bank_ifsc_code: customer.nominee.nomineeBankIfscCode,
          nominee_bank_account_number: customer.nominee.nomineeBankAccountNumber,
          nominee_bank_upi_id: customer.nominee.nomineeBankUpiId,
          nominee_bank_branch: customer.nominee.nomineeBankBranch,
          nominee_address: customer.nominee.nomineeAddress,
          nominee_area: customer.nominee.nomineeArea,
          nominee_locality: customer.nominee.nomineeLocality,
          nominee_city: customer.nominee.nomineeCity,
          nominee_landmark: customer.nominee.nomineeLandmark,
          nominee_district: customer.nominee.nomineeDistrict,
          nominee_division: customer.nominee.nomineeDivision,
          nominee_state: customer.nominee.nomineeState,
          nominee_country: customer.nominee.nomineeCountry,
          nominee_postal_code: customer.nominee.nomineePostalCode,
          nominee_updated: customer.nominee.nomineeUpdated,
        } : null,

        // ── BILLING ADDRESS ──
        billing_address: customer.billingAddress ? {
          id: customer.billingAddress.id,
          bill_add_gst: customer.billingAddress.billAddGst,
          bill_add_full_name: customer.billingAddress.billAddFullName,
          bill_add_company_name: customer.billingAddress.billAddCompanyName,
          bill_add_street_address: customer.billingAddress.billAddStreetAddress,
          bill_add_locality: customer.billingAddress.billAddLocality,
          bill_add_city: customer.billingAddress.billAddCity,
          bill_add_district: customer.billingAddress.billAddDistrict,
          bill_add_division: customer.billingAddress.billAddDivision,
          bill_add_state: customer.billingAddress.billAddState,
          bill_add_country: customer.billingAddress.billAddCountry,
          bill_add_postal_code: customer.billingAddress.billAddPostalCode,
          bill_gstin_number: customer.billingAddress.billGstinNumber,
        } : null,

        // ── SETTINGS ──
        settings: customer.settings ? {
          id: customer.settings.id,
          notify_gold_rate_flag: customer.settings.notifyGoldRateFlag,
          notify_whatsapp_pdf_flag: customer.settings.notifyWhatsappPdfFlag,
          notify_whatsapp_flag: customer.settings.notifyWhatsappFlag,
          notify_whatsapp_image_flag: customer.settings.notifyWhatsappImageFlag,
          notify_flag: customer.settings.notifyFlag,
          user_notification_count: customer.settings.userNotificationCount,
          redeem_by_weight: customer.settings.redeemByWeight,
          redeem_by_cash: customer.settings.redeemByCash,
          redeem_by_shop: customer.settings.redeemByShop,
          redeem_by_products: customer.settings.redeemByProducts,
        } : null,

        notification_settings: {
  push_gold_rate: notifSettings?.pushNotificationGoldRate ?? 0,
  push_gold_rate_threshold: notifSettings?.pushNotificationGoldRateThreshold ?? 0,
  whatsapp_gold_rate: notifSettings?.whatsappNotificationGoldRate ?? 0,
  email_gold_rate: notifSettings?.emailNotificationGoldRate ?? 0,
  push_new_order: notifSettings?.pushNotificationNewOrder ?? 0,
  whatsapp_new_order: notifSettings?.whatsappNotificationNewOrder ?? 0,
  email_new_order: notifSettings?.emailNotificationNewOrder ?? 0,
},

        // ── SHIPPING ADDRESSES ──
        shipping_addresses: customer.shippingAddresses.map((item) => ({
          id: item.id,
          full_name: item.fullName,
          company_name: item.companyName,
          nick_name: item.nickName,
          address1: item.address1,
          address2: item.address2,
          city: item.city,
          state: item.state,
          country: item.country,
          postal_code: item.postalCode,
          phone: item.phone,
          alt_phone: item.altPhone,
          address_type: item.addressType,
          primary: item.primary,
        })),
      },
    });
  } catch (err) {
    console.error("Customer get by ID error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer",
      error: err.message,
    });
  }
});


// ─────────────────────────────────────────────────────────────────────
// POST /customer/:id/transactions   (admin panel -> Customer view -> Transactions tab)
// Put this in the SAME router file as your working  GET /customer/:id  route,
// and copy that route's path style + auth middleware.
// ─────────────────────────────────────────────────────────────────────

// Imports: uncomment and point these at the same files your
// /app-get-transactions route uses (prisma and getMcxRates are required).
// const prisma = require("../lib/prisma");
// const { getMcxRates } = require("../services/mcx");

// Local helpers so this route works on its own.
// If your app file already has toDisplay / toKey / getTxnImage, import those
// instead and delete these three, so labels and image URLs match the app exactly.
// Needs this import at the TOP of the file (once), if it isn't there already:
// const { getWalletTotals } = require("../services/walletBalance");

const toDisplay = (m) => {
  const v = String(m || "").toLowerCase();
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : "Gold";
};
const toKey = (m) => String(m || "gold").toLowerCase();
const getTxnImage = () => null; // the admin tab doesn't display this image

router.post("/customer/:id/transactions", async (req, res) => {
  try {
    const {
      filter_type,
      filterType,
      bonusFilterType = "all",
      referralFilterType = "all",
      metal_type,
      from_date,
      to_date,
      search = "",
      sort_by = "date",
      sort_order = "desc",
      page = 1,
      limit = 10,
    } = req.body;

    // The customer id always comes from the URL, never from the body
    const cleanUserId = Number(req.params.id);
    if (!cleanUserId) {
      return res.status(400).json({ status: false, text: "Error", message: "Invalid customer id" });
    }

    // ── Pagination ────────────────────────────────────────────
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
    const skip = (safePage - 1) * take;

    const BONUS_TYPES = ["welcome_bonus", "offer_bonus", "referral_bonus", "spin_bonus"];

    // ── Filters ───────────────────────────────────────────────
    const FILTER_ALIAS = {
      welcome_bonus: "welcome",
      offer_bonus: "offer",
      spin_bonus: "spin",
      referral_bonus: "referral",
      purchase_order: "buy_gold",
    };
    const rawFilter = String(filter_type ?? filterType ?? "")
      .trim().toLowerCase().replace(/\s+/g, "_");
    const ft = FILTER_ALIAS[rawFilter] ?? rawFilter;
    const bonusFilter = String(bonusFilterType ?? "all").toLowerCase();
    const referralFilter = String(referralFilterType ?? "all").toLowerCase();

    const metalFilter = ["gold", "silver"].includes(String(metal_type || "").toLowerCase())
      ? String(metal_type).toLowerCase()
      : null;

    // ── Search (order number or notes) ────────────────────────
    const searchTerm = String(search || "").trim().slice(0, 100);
    const searchCond = searchTerm
      ? {
        OR: [
          { refOrder: { is: { orderNo: { contains: searchTerm, mode: "insensitive" } } } },
          { notes: { contains: searchTerm, mode: "insensitive" } },
        ],
      }
      : null;

    // ── Sort ──────────────────────────────────────────────────
    const SORT_FIELDS = { date: "createdAt", amount: "amount", grams: "goldGrams" };
    const sortField = SORT_FIELDS[String(sort_by).toLowerCase()] || "createdAt";
    const sortDir = String(sort_order).toLowerCase() === "asc" ? "asc" : "desc";
    const orderBy = [{ [sortField]: sortDir }, { id: "desc" }];

    // ── Date range (shared by all tabs) ───────────────────────
    let createdAtFilter;
    if (from_date || to_date) {
      createdAtFilter = {};
      if (from_date) createdAtFilter.gte = new Date(from_date);
      if (to_date) {
        const end = new Date(to_date);
        end.setHours(23, 59, 59, 999);
        createdAtFilter.lte = end;
      }
    }

    // ── Where clauses ─────────────────────────────────────────
    const filterMap = {
      save_gold: { txnType: "wallet_amount", metalType: "gold", orderType: "save", creditType: "credit" },
      save_silver: { txnType: "wallet_amount", metalType: "silver", orderType: "save", creditType: "credit" },
      sip_gold: { txnType: "wallet_amount", metalType: "gold", orderType: "sip", creditType: "credit" },
      sip_silver: { txnType: "wallet_amount", metalType: "silver", orderType: "sip", creditType: "credit" },
      buy_gold: { txnType: "wallet_amount", metalType: "gold", orderType: "buy", creditType: "credit" },
      sell_gold: { txnType: "wallet_amount", metalType: "gold", orderType: "sell", creditType: "debit" },
      sell_silver: { txnType: "wallet_amount", metalType: "silver", orderType: "sell", creditType: "debit" },
      interest: { txnType: "interest", creditType: "credit" },
      // referral = referral_bonus rows + registration-referral rows (offer_bonus / reg_bonus)
      referral: {
        creditType: "credit",
        OR: [
          { txnType: "referral_bonus" },
          { txnType: "offer_bonus", orderType: "reg_bonus" },
        ],
      },
      // offer = offer_bonus rows EXCLUDING the referral reg_bonus ones
      offer: {
        txnType: "offer_bonus",
        creditType: "credit",
        OR: [{ orderType: null }, { orderType: { not: "reg_bonus" } }],
      },
      spin: { txnType: "spin_bonus", creditType: "credit" },
      welcome: {
        creditType: "credit",
        OR: [{ txnType: "welcome_bonus" }, { orderType: "register" }],
      },
    };

    // Gold & Silver tab
    const where = { userId: cleanUserId };
    if (ft && ft !== "all" && filterMap[ft]) Object.assign(where, filterMap[ft]);
    if (metalFilter) where.metalType = metalFilter;
    if (searchCond) where.AND = [searchCond];
    if (createdAtFilter) where.createdAt = createdAtFilter;

    // Bonus tab (spin is skipped)
    // Bonus tab = welcome bonus only
    const welcomeCond = { OR: [{ txnType: "welcome_bonus" }, { orderType: "register" }] };
    const bonusSkipped = false; // keeps the Promise.all below unchanged

    const bonusWhere = {
      userId: cleanUserId,
      creditType: "credit",
      ...welcomeCond,
      ...(metalFilter && { metalType: metalFilter }),
      ...(searchCond && { AND: [searchCond] }),
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    };

    // Referral tab = referral bonus + registration-referral bonus + offer bonus
    // ("register" rows are excluded from offer because they belong to the Bonus tab,
    //  "reg_bonus" rows are referral rows saved as offer_bonus, so they are not "offer" either)
    const offerCond = {
      txnType: "offer_bonus",
      OR: [{ orderType: null }, { orderType: { notIn: ["reg_bonus", "register"] } }],
    };
    const regReferralCond = { txnType: "offer_bonus", orderType: "reg_bonus" };
    const REFERRAL_ORDER_MAP = { digigold: ["save", "sip"], ecommerce: ["buy"] };

    let referralConds;
    if (referralFilter === "offer") {
      referralConds = [offerCond];
    } else if (REFERRAL_ORDER_MAP[referralFilter]) {
      referralConds = [
        { txnType: "referral_bonus", orderType: { in: REFERRAL_ORDER_MAP[referralFilter] } },
      ];
    } else {
      referralConds = [{ txnType: "referral_bonus" }, regReferralCond, offerCond]; // "all"
    }

    const referralWhere = {
      userId: cleanUserId,
      creditType: "credit",
      OR: referralConds,
      ...(metalFilter && { metalType: metalFilter }),
      ...(searchCond && { AND: [searchCond] }),
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    };

    // ── Fetch in parallel ─────────────────────────────────────
    const txnInclude = {
      refOrder: {
        select: { orderNo: true, orderType: true, goldGrams: true, gst: true, totalAmount: true },
      },
    };

    const [
      txns, totalCount,
      latestSnapshot,
      bonusTxns, bonusCount,
      referralTxns, referralCount,
      mcxRates,
    ] = await Promise.all([
      prisma.digiWalletTransaction.findMany({ where, orderBy, skip, take, include: txnInclude }),
      prisma.digiWalletTransaction.count({ where }),

      prisma.$queryRaw`
        SELECT DISTINCT ON (LOWER(metal_type::text))
          LOWER(metal_type::text) AS metal_type,
          balance_after,
          interest_base_after
        FROM digi_wallet_transactions
        WHERE user_id = ${cleanUserId}
          AND txn_type NOT IN ('welcome_bonus','offer_bonus','referral_bonus','spin_bonus')
        ORDER BY LOWER(metal_type::text), created_at DESC, id DESC
      `,

      bonusSkipped
        ? Promise.resolve([])
        : prisma.digiWalletTransaction.findMany({ where: bonusWhere, orderBy, skip, take, include: txnInclude }),
      bonusSkipped
        ? Promise.resolve(0)
        : prisma.digiWalletTransaction.count({ where: bonusWhere }),

      prisma.digiWalletTransaction.findMany({ where: referralWhere, orderBy, skip, take, include: txnInclude }),
      prisma.digiWalletTransaction.count({ where: referralWhere }),

      getMcxRates().catch((e) => {
        console.error("MCX rate fetch failed:", e.message);
        return null;
      }),
    ]);

    // ── Live 24K rate for rupees -> grams ─────────────────────
    const gold24Rate = Number(mcxRates?.gold?.["24K"] || 0);
    const rupeesToGrams = (rupees) => (gold24Rate > 0 ? Number(rupees || 0) / gold24Rate : 0);

    // ── Balances (shared rule, same as profile + app) ──
    const totals = await getWalletTotals(prisma, cleanUserId);
    const goldBalance = totals.gold.grams;
    const silverBalance = totals.silver.grams;

    const goldSnapshot = latestSnapshot.find((r) => r.metal_type === "gold");
    const silverSnapshot = latestSnapshot.find((r) => r.metal_type === "silver");
    const goldBase = Number(goldSnapshot?.interest_base_after ?? 0);
    const silverBase = Number(silverSnapshot?.interest_base_after ?? 0);

    // ── Bonus totals: same grouping as the tabs ──
    const bonusRows = await prisma.digiWalletTransaction.groupBy({
      by: ["txnType", "orderType", "metalType"],
      where: {
        userId: cleanUserId,
        creditType: "credit",
        OR: [
          { txnType: { in: ["welcome_bonus", "offer_bonus", "referral_bonus"] } },
          { orderType: "register" },
        ],
      },
      _sum: { amount: true, goldGrams: true },
    });

    const bucketOf = (r) => {
      if (r.txnType === "welcome_bonus" || r.orderType === "register") return "welcome";
      if (r.txnType === "referral_bonus") return "referral";
      // registration-referral bonus is saved as offer_bonus + reg_bonus
      if (r.txnType === "offer_bonus" && r.orderType === "reg_bonus") return "referral";
      if (r.txnType === "offer_bonus") return "referral"; // normal offers sit in the Referral tab too
      return null;
    };

    const sumBucket = (bucket, metal) =>
      bonusRows
        .filter(
          (r) =>
            bucketOf(r) === bucket &&
            (!metal || String(r.metalType).toLowerCase() === metal)
        )
        .reduce(
          (s, r) => ({
            amount: s.amount + Number(r._sum.amount ?? 0),
            grams: s.grams + Number(r._sum.goldGrams ?? 0),
          }),
          { amount: 0, grams: 0 }
        );

    const welcomeTotal = sumBucket("welcome");
    const referralTotal = sumBucket("referral");

    // ── Formatting ────────────────────────────────────────────
    const formatDate = (date) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: true,
      }).formatToParts(new Date(date));
      const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
      return `${p.day}-${p.month}-${p.year} / ${p.hour}:${p.minute} ${String(p.dayPeriod).toLowerCase()}`;
    };

    const txnLabelMap = {
      wallet_amount: (row) => {
        const type = row.refOrder?.orderType ?? row.orderType ?? "save";
        const metal = toDisplay(row.metalType);
        const labels = { save: `Save ${metal}`, sip: `SIP ${metal}`, buy: "Purchase Order", sell: `Sell ${metal}` };
        return labels[type] ?? type;
      },
      offer_bonus: () => "Offer Bonus",
      referral_bonus: () => "Referral Bonus",
      welcome_bonus: () => "Welcome Bonus",
      spin_bonus: () => "Spin Bonus",
      interest: () => "Interest",
    };

    const txnKeyMap = {
      wallet_amount: (row) => {
        const type = row.refOrder?.orderType ?? row.orderType ?? "save";
        const metal = toKey(row.metalType);
        const keys = { save: `save_${metal}`, sip: `sip_${metal}`, buy: "buy_gold", sell: `sell_${metal}` };
        return keys[type] ?? type;
      },
      offer_bonus: () => "offer_bonus",
      referral_bonus: () => "referral_bonus",
      welcome_bonus: () => "welcome_bonus",
      spin_bonus: () => "spin_bonus",
      interest: () => "interest",
    };

    // Metal rate (per gram) at the time of the transaction.
    // Uses a stored rate column if the row has one, otherwise derives it from amount / grams.
    const getMetalRate = (txn) => {
      const stored = Number(txn.rate ?? txn.goldRate ?? txn.metalRate ?? 0);
      if (stored > 0) return stored.toFixed(2);
      const g = Math.abs(Number(txn.goldGrams ?? 0));
      const amt = Number(txn.amount ?? 0);
      return g > 0 && amt > 0 ? (amt / g).toFixed(2) : null;
    };

    const mapTxn = (txn) => ({
      id: txn.id.toString(),
      order_number: txn.refOrder?.orderNo ?? "",
      order_type: txnLabelMap[txn.txnType]?.(txn) ?? txn.txnType,
      trans_type: txnKeyMap[txn.txnType]?.(txn) ?? txn.txnType,
      transaction_type: txnLabelMap[txn.txnType]?.(txn) ?? txn.txnType,
      credit_type: txn.creditType,
      status: txn.status ?? "",
      order_date: formatDate(txn.createdAt),
      amount: String(txn.amount),
      gold_grams: String(txn.goldGrams),
      metal_rate: getMetalRate(txn),
      gst_amount: txn.refOrder ? String(Number(txn.refOrder?.gst ?? 0)) : "0",
      total_paid: txn.refOrder
        ? String(Number(txn.refOrder?.totalAmount ?? txn.amount))
        : String(txn.amount),
      metal_type: txn.metalType,
      transaction_image: getTxnImage(txn.metalType),
      balance_after: BONUS_TYPES.includes(txn.txnType) ? "0" : String(txn.balanceAfter),
      interest_base: txn.interestBase ? String(txn.interestBase) : null,
      interest_rate: txn.interestRate ? String(txn.interestRate) : null,
    });

    const mapBonusTxn = (txn) => {
      const base = mapTxn(txn);
      if (txn.orderType === "register") {
        base.order_type = "Welcome Bonus";
        base.trans_type = "welcome_bonus";
        base.transaction_type = "Welcome Bonus";
      }
      // Registration-referral bonus is stored as offer_bonus + reg_bonus
      if (txn.txnType === "offer_bonus" && txn.orderType === "reg_bonus") {
        base.order_type = "Referral Bonus";
        base.trans_type = "referral_bonus";
        base.transaction_type = "Referral Bonus";
      }
      return {
        ...base,
        notes: txn.notes ?? "",
        bonus_source: txn.orderType ?? "",
        bonus_grams: rupeesToGrams(txn.amount).toFixed(4),
      };
    };

    const buildPagination = (total) => ({
      total,
      page: safePage,
      limit: take,
      total_pages: Math.ceil(total / take),
    });

    // ── Response (same shape the Transactions tab reads) ──────
    return res.status(200).json({
      status: true,
      text: "Success",
      message: "Transactions fetched successfully",
      data: {
        savings_data: {
          gold_wallet_balance: goldBalance.toFixed(4),
          gold_interest_base: goldBase.toFixed(4),
          silver_wallet_balance: silverBalance.toFixed(4),
          silver_interest_base: silverBase.toFixed(4),
        },
        bonus_savings: rupeesToGrams(welcomeTotal.amount).toFixed(4),
        gold_referral_savings: sumBucket("referral", "gold").grams.toFixed(4),
        silver_referral_savings: sumBucket("referral", "silver").grams.toFixed(4),
        referral_savings: rupeesToGrams(referralTotal.amount).toFixed(4),

        transactions_data: txns.map(mapTxn),
        pagination: buildPagination(totalCount),

        bonus_data: bonusTxns.map(mapBonusTxn),
        bonus_pagination: buildPagination(bonusCount),

        referral_bonus_data: referralTxns.map(mapBonusTxn),
        referral_pagination: buildPagination(referralCount),

        filter_data: [
          { key: "", value: "All types" },
          { key: "save_gold", value: "Save Gold" },
          { key: "save_silver", value: "Save Silver" },
          { key: "sip_gold", value: "SIP Gold" },
          { key: "sip_silver", value: "SIP Silver" },
          { key: "buy_gold", value: "Purchase Order" },
          { key: "sell_gold", value: "Sell Gold" },
          { key: "sell_silver", value: "Sell Silver" },
          { key: "interest", value: "Interest" },
          { key: "referral", value: "Referral Bonus" },
          { key: "offer", value: "Offer Bonus" },
          { key: "spin", value: "Spin Bonus" },
          { key: "welcome", value: "Welcome Bonus" },
        ],
        bonus_filter_data: [
          { key: "all", value: "All" },
        ],
        referral_bonus_filter_data: [
          { key: "all", value: "All" },
          { key: "digigold", value: "Digigold" },
          { key: "ecommerce", value: "Ecommerce" },
          { key: "offer", value: "Offer" },
        ],
      },
    });
  } catch (err) {
    console.error("Admin customer transactions error:", err);
    return res.status(500).json({ status: false, text: "Error", message: err.message });
  }
});

// ========================================
// DELETE CUSTOMER - ADMIN
// ========================================

router.post("/customer/delete/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    // -----------------------------------
    // VALIDATE ID
    // -----------------------------------

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        error: "Invalid customer ID",
      });
    }

    // -----------------------------------
    // CHECK CUSTOMER
    // -----------------------------------

    const customer = await prisma.amigoUsers.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        error: "Customer not found",
      });
    }

    // -----------------------------------
    // ALREADY DELETED CHECK
    // -----------------------------------

    if (customer.status === "2") {
      return res.status(400).json({
        success: false,
        error: "Customer is already deleted",
      });
    }

    // -----------------------------------
    // SOFT DELETE ALL CUSTOMER DATA
    // -----------------------------------

    await prisma.$transaction(async (tx) => {
      // ---------------------------------
      // MAIN CUSTOMER
      // ---------------------------------

      await tx.amigoUsers.update({
        where: {
          id,
        },
        data: {
          status: "2",
          modified: new Date(),
        },
      });

      // ---------------------------------
      // PROFILE
      // ---------------------------------

      await tx.amigoUserProfile.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // ADDRESS
      // ---------------------------------

      await tx.amigoUserAddress.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // KYC
      // ---------------------------------

      await tx.amigoUserKyc.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // BANK
      // ---------------------------------

      await tx.amigoUserBank.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // NOMINEE
      // ---------------------------------

      await tx.amigoUserNominee.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // BILLING ADDRESS
      // ---------------------------------

      await tx.amigoUserBillingAddress.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // SETTINGS
      // ---------------------------------

      await tx.amigoUserSettings.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });

      // ---------------------------------
      // SHIPPING ADDRESSES
      // ---------------------------------

      await tx.amigoShippingAddress.updateMany({
        where: {
          userId: id,
        },
        data: {
          status: "2",
        },
      });
    });

    // -----------------------------------
    // RESPONSE
    // -----------------------------------

    return res.status(200).json({
      success: true,
      message: "Customer deleted successfully",
    });
  } catch (err) {
    console.error("Customer soft delete error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to delete customer",
      error: err.message,
    });
  }
});

router.post("/customer/referral-list", async (req, res) => {
  try {
    const { excludeCustomerId } = req.body;

    const where = {
      status: "1",
      ...(excludeCustomerId
        ? {
          id: {
            not: Number(excludeCustomerId),
          },
        }
        : {}),
    };

    const customers = await prisma.amigoUsers.findMany({
      where,
      select: {
        id: true,
        customerId: true,
        fullName: true,
        lastName: true,
        phoneNumber: true,
      },
      orderBy: {
        fullName: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      data: customers,
    });
  } catch (error) {
    console.error("Referral list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch referral customers.",
    });
  }
});

router.post("/customer/update-referral", async (req, res) => {
  try {
    const { customerId, referBy } = req.body;

    if (!customerId) {
      return res.status(400).json({
        success: false,
        message: "Customer ID is required.",
      });
    }

    const updatedCustomer = await prisma.amigoUsers.update({
      where: {
        id: Number(customerId),
      },
      data: {
        referBy: referBy ? Number(referBy) : null,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Referral customer updated successfully.",
      data: updatedCustomer,
    });
  } catch (error) {
    console.error("Update referral error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update referral customer.",
    });
  }
});

const cleanKycValue = (value) => {
  if (typeof value !== "string") return value;

  return value.replace(/\u0000/g, "").trim();
};

router.post(
  "/customer/kyc/update",
  upload.fields([
    { name: "aadhar_number_front_photo", maxCount: 1 },
    { name: "aadhar_number_back_photo", maxCount: 1 },
    { name: "pan_number_front_photo", maxCount: 1 },
    { name: "bank_passbook_photo", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const { user_id, is_verified, kyc_verification_mode } = req.body;

      // Validate user ID
      if (!user_id) {
        return res.status(400).json({
          success: false,
          message: "User ID is required.",
        });
      }

      const userId = Number(user_id);

      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID.",
        });
      }

      // Check customer exists
      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { id: true, isVerified: true, fullName: true },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Customer not found.",
        });
      }

      // Get uploaded files
      const aadharFront =
        req.files?.aadhar_number_front_photo?.[0];

      const aadharBack =
        req.files?.aadhar_number_back_photo?.[0];

      const panFront =
        req.files?.pan_number_front_photo?.[0];

      const bankPassbook =
        req.files?.bank_passbook_photo?.[0];

      // Build KYC data from the submitted fields
      const kycData = {};

      const fieldMap = {
        aadhaarName: "aadhaarName",
        aadhaarNumber: "aadharNumber",
        aadhaarDob: "aadhaarDob",
        aadhaarGender: "aadhaarGender",
        panName: "panName",
        panNumber: "panNumber",
        panFatherName: "panFatherName",
        panDob: "panDob",
        bankAccountNumber: "bankAccountNumber",
        bankIfscCode: "bankIfscCode",
      };

      const requestFields = [
        "user_id",
        "is_verified",
        "kyc_verification_mode",
        ...Object.keys(fieldMap),
      ];

      for (const field of requestFields) {
        if (req.body[field] !== undefined) {
          const value = String(req.body[field]);

          if (value.includes("\u0000")) {
            console.warn("[KYC NULL BYTE DETECTED]", {
              userId,
              field,
            });

            return res.status(400).json({
              success: false,
              message: `Invalid character found in ${field}. Please re-enter the value.`,
            });
          }
        }
      }

      for (const [formField, dbField] of Object.entries(fieldMap)) {
        if (req.body[formField] !== undefined) {
          const value = cleanKycValue(String(req.body[formField]));

          kycData[dbField] = value === "" ? null : value;
        }
      }

      // Convert IFSC to uppercase
      if (kycData.bankIfscCode) {
        kycData.bankIfscCode =
          kycData.bankIfscCode.toUpperCase();
      }

      // Add uploaded file names only when new files are uploaded
      if (aadharFront) {
        kycData.aadharNumberFrontPhoto = aadharFront.filename;
      }

      if (aadharBack) {
        kycData.aadharNumberBackPhoto = aadharBack.filename;
      }

      if (panFront) {
        kycData.panNumberFrontPhoto = panFront.filename;
      }

      if (bankPassbook) {
        kycData.bankPassbookPhoto = bankPassbook.filename;
      }

      // Update KYC verification status only when provided
      if (is_verified !== undefined) {
        kycData.kycVerified = String(is_verified);
      }

      if (
        kyc_verification_mode !== undefined &&
        kyc_verification_mode !== ""
      ) {
        const mode = Number(kyc_verification_mode);

        if (!Number.isInteger(mode)) {
          return res.status(400).json({
            success: false,
            message: "Invalid KYC verification mode.",
          });
        }

        kycData.kycVerificationMode = mode;
      }

      for (const [key, value] of Object.entries(kycData)) {
        if (
          typeof value === "string" &&
          value.includes("\u0000")
        ) {
          console.error("[KYC NULL BYTE]", {
            field: key,
            userId,
          });

          return res.status(400).json({
            success: false,
            message: `Invalid character found in ${key}.`,
          });
        }
      }

      console.log("[KYC UPSERT DEBUG]", {
        userId,
        fields: Object.keys(kycData),
        values: Object.fromEntries(
          Object.entries(kycData).map(([key, value]) => [
            key,
            value === null ? null : typeof value,
          ])
        ),
      });

      // Update customer and KYC records atomically      
      await prisma.$transaction(async (tx) => {
        // 1. Update customer verification status
        if (is_verified !== undefined) {
          await tx.$executeRaw`
            UPDATE amigo_users
            SET is_verified = ${String(is_verified)}
            WHERE id = ${userId}
          `;
        }

        // 2. KYC column mapping
        const columnMapping = {
          aadharNumber: "aadhar_number",
          aadhaarName: "aadhaar_name",
          aadhaarDob: "aadhaar_dob",
          aadhaarGender: "aadhaar_gender",
          aadharNumberFrontPhoto: "aadhar_number_front_photo",
          aadharNumberBackPhoto: "aadhar_number_back_photo",

          panNumber: "pan_number",
          panName: "pan_name",
          panFatherName: "pan_father_name",
          panDob: "pan_dob",
          panNumberFrontPhoto: "pan_number_front_photo",
          panNumberBackPhoto: "pan_number_back_photo",

          bankPassbookPhoto: "bank_passbook_photo",
          bankAccountNumber: "bank_account_number",
          bankIfscCode: "bank_ifsc_code",

          kycVerified: "kyc_verified",
          kycType: "kyc_type",
          kycStatus: "kyc_status",
          kycVerificationMode: "kyc_verification_mode",
          kycCompleted: "kyc_completed",
          kycVerifiedDate: "kyc_verified_date",
          kycUpdated: "kyc_updated",

          chequeNo: "cheque_no",
          chequeLeaf: "cheque_leaf",
          status: "status",
        };

        // Only include fields supplied in kycData
        const entries = Object.entries(columnMapping).filter(
          ([key]) =>
            Object.prototype.hasOwnProperty.call(kycData, key) &&
            kycData[key] !== undefined
        );

        const columns = ["user_id", ...entries.map(([, column]) => column)];

        const values = [
          userId,
          ...entries.map(([key]) => kycData[key]),
        ];

        const assignments = entries.map(([, column]) => {
          return Prisma.sql`
            ${Prisma.raw(`"${column}"`)} =
            EXCLUDED.${Prisma.raw(`"${column}"`)}
          `;
        });

        // 3. Insert or update KYC
        const query = Prisma.sql`
          INSERT INTO amigo_user_kyc (
            ${Prisma.join(
              columns.map((column) =>
                Prisma.raw(`"${column}"`)
              )
            )}
          )
          VALUES (
            ${Prisma.join(
              values.map((value) => Prisma.sql`${value}`)
            )}
          )
          ON CONFLICT ("user_id")
          ${
            assignments.length > 0
              ? Prisma.sql`DO UPDATE SET ${Prisma.join(assignments)}`
              : Prisma.sql`DO NOTHING`
          }
        `;

        await tx.$executeRaw(query);
      });

     const effectiveVerificationStatus =
  is_verified === undefined ? null : String(is_verified).trim();

// Only fire notifications when admin explicitly changes is_verified
if (effectiveVerificationStatus === "1") {
  // ✅ KYC approved → tell customer
  await sendNotification({
    message_type: "template",
    purpose: "kyc_verified",
    userId,
    applicationType: "customer_application",
    source: "customer_kyc_update",
    channels: ["mobilePush"],
    values: { NAME: user.fullName || "Customer" },
    data: { type: "kyc_verified", navigation_key: "kyc_verified" },
  });

} else if (effectiveVerificationStatus === "2") {
  // ✅ Force verify → tell customer to re-upload
  await sendNotification({
    message_type: "template",
    purpose: "kyc_update",
    userId,
    applicationType: "customer_application",
    source: "customer_kyc_update",
    channels: ["mobilePush"],
    values: { NAME: user.fullName || "Customer" },
    data: { type: "kyc_edit", navigation_key: "kyc_edit" },
  });
}


      return res.status(200).json({
        success: true,
        message: "KYC updated successfully.",
      });
    } catch (error) {
      console.error("KYC update error:", {
        message: error.message,
        code: error.code,
        meta: error.meta,
        stack: error.stack,
      });

      return res.status(500).json({
        success: false,
        message: "Failed to update KYC.",
        error: error.message,
      });
    }
  }
);

router.post("/customer/kyc/list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      kycStatus,      // "pending" | "verified" | "rejected"
      kycVerified,    // "0" | "1" | "2" | "not_uploaded"
      fromDate,
      toDate,
    } = req.body || {};

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    // ── Build user WHERE ──────────────────────────────────────
    const userWhere = { status: { not: "2" } };

    if (search?.trim()) {
      const v = search.trim();
      userWhere.OR = [
        { fullName:   { contains: v, mode: "insensitive" } },
        { customerId: { contains: v, mode: "insensitive" } },
        { phoneNumber:{ contains: v, mode: "insensitive" } },
        { email:      { contains: v, mode: "insensitive" } },
      ];
    }

    // ── Build KYC WHERE ───────────────────────────────────────
    // "not_uploaded" = no kyc row exists → handle separately
    const isNotUploaded = kycVerified === "not_uploaded";

    const kycWhere = {};

    if (!isNotUploaded) {
      if (kycVerified !== undefined && kycVerified !== "") {
        kycWhere.kycVerified = String(kycVerified);
      }
      if (kycStatus !== undefined && kycStatus !== "") {
        kycWhere.kycStatus = kycStatus;
      }
    }

    if (fromDate || toDate) {
      kycWhere.updatedAt = {};   // adjust to your actual timestamp column
      if (fromDate) kycWhere.updatedAt.gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        kycWhere.updatedAt.lte = end;
      }
    }

    // ── Fetch ─────────────────────────────────────────────────
    let customers, totalCount;

    if (isNotUploaded) {
      // Users with NO kyc row at all
      [customers, totalCount] = await Promise.all([
        prisma.amigoUsers.findMany({
          where: { ...userWhere, kyc: null },
          skip,
          take: limitNumber,
          orderBy: { created: "desc" },
          select: {
            id: true,
            customerId: true,
            fullName: true,
            phoneNumber: true,
            phoneCode: true,
            email: true,
            isVerified: true,
            created: true,
            kyc: true,
          },
        }),
        prisma.amigoUsers.count({
          where: { ...userWhere, kyc: null },
        }),
      ]);
    } else {
      [customers, totalCount] = await Promise.all([
        prisma.amigoUsers.findMany({
          where: {
            ...userWhere,
            kyc: Object.keys(kycWhere).length ? { is: kycWhere } : { isNot: null },
          },
          skip,
          take: limitNumber,
          orderBy: { created: "desc" },
          select: {
            id: true,
            customerId: true,
            fullName: true,
            phoneNumber: true,
            phoneCode: true,
            email: true,
            isVerified: true,
            created: true,
            kyc: true,
          },
        }),
        prisma.amigoUsers.count({
          where: {
            ...userWhere,
            kyc: Object.keys(kycWhere).length ? { is: kycWhere } : { isNot: null },
          },
        }),
      ]);
    }

    // ── Shape response ────────────────────────────────────────
    const data = customers.map((c) => {
      const kyc = c.kyc;

      // Derive display status
      let displayStatus = "not_uploaded";
      if (kyc) {
        if (kyc.kycVerified === "1") displayStatus = "verified";
        else if (kyc.kycVerified === "2") displayStatus = "force_verify";
        else if (kyc.kycStatus === "pending") displayStatus = "pending";
        else displayStatus = "not_verified";
      }

      return {
        id: c.id,
        customer_id: c.customerId,
        full_name: c.fullName,
        phone: c.phoneNumber,
        phone_display: formatPhone(c.phoneCode, c.phoneNumber),
        email: c.email,
        is_verified: c.isVerified,
        created: c.created,

        kyc: kyc ? {
          kyc_verified:          kyc.kycVerified,
          kyc_status:            kyc.kycStatus,
          kyc_type:              kyc.kycType,
          kyc_verification_mode: kyc.kycVerificationMode,
          kyc_completed:         kyc.kycCompleted,
          kyc_verified_date:     kyc.kycVerifiedDate,
          aadhar_number:         kyc.aadharNumber ? "••••••••" + kyc.aadharNumber.slice(-4) : null,
          pan_number:            kyc.panNumber,
          aadhar_front:          getImageUrl(kyc.aadharNumberFrontPhoto),
          aadhar_back:           getImageUrl(kyc.aadharNumberBackPhoto),
          pan_front:             getImageUrl(kyc.panNumberFrontPhoto),
        } : null,

        display_status: displayStatus,
      };
    });

    // ── Filter summary counts ─────────────────────────────────
    const [
      totalPending,
      totalVerified,
      totalForceVerify,
      totalNotUploaded,
    ] = await Promise.all([
      prisma.amigoUsers.count({
        where: { status: { not: "2" }, kyc: { is: { kycVerified: "0", kycStatus: "pending" } } },
      }),
      prisma.amigoUsers.count({
        where: { status: { not: "2" }, kyc: { is: { kycVerified: "1" } } },
      }),
      prisma.amigoUsers.count({
        where: { status: { not: "2" }, kyc: { is: { kycVerified: "2" } } },
      }),
      prisma.amigoUsers.count({
        where: { status: { not: "2" }, kyc: null },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data,
      summary: {
        total_pending:     totalPending,
        total_verified:    totalVerified,
        total_force_verify: totalForceVerify,
        total_not_uploaded: totalNotUploaded,
      },
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNumber),
      },
      // Filter options for frontend dropdown
      filter_options: [
        { key: "",             label: "All" },
        { key: "not_uploaded", label: "Not Uploaded" },
        { key: "0",            label: "Pending Review" },
        { key: "1",            label: "Verified" },
        { key: "2",            label: "Force Verify" },
      ],
    });

  } catch (err) {
    console.error("KYC list error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch KYC list",
      error: err.message,
    });
  }
});

router.post("/user-status-settings/list", async (req, res) => {
  try {
    const settings = await prisma.amigoUserStatusSettings.findMany({
      orderBy: {
        id: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "User status settings fetched successfully.",
      data: settings,
    });
  } catch (error) {
    console.error("Get user status settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch user status settings.",
      error: error.message,
    });
  }
});

router.post("/user-status-settings", async (req, res) => {
  try {
    const {
      id,
      sourceType,
      periodValue,
      periodUnit,
      nonPaidPeriodValue,
      nonPaidPeriodUnit,
      sipDailyNonPaidPeriodValue,
      sipWeeklyNonPaidPeriodValue,
      sipMonthlyNonPaidPeriodValue,
      chitDailyNonPaidPeriodValue,
      chitWeeklyNonPaidPeriodValue,
      chitMonthlyNonPaidPeriodValue,
      chitFlexibleNonPaidPeriodValue,
      chitFlexibleNonPaidPeriodUnit,
      status,
    } = req.body;

    // -----------------------------------------
    // VALIDATION - SOURCE
    // -----------------------------------------

    if (!sourceType) {
      return res.status(400).json({
        success: false,
        message: "Source type is required.",
      });
    }

    const normalizedSourceType = String(sourceType).trim().toLowerCase();

    const allowedSourceTypes = ["digigold_silver", "chit", "ecommerce", "loan"];

    if (!allowedSourceTypes.includes(normalizedSourceType)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid source type. Allowed values are digigold_silver, chit, ecommerce, or loan.",
      });
    }

    // -----------------------------------------
    // VALIDATION - INACTIVE PERIOD
    // -----------------------------------------

    if (
      periodValue === undefined ||
      periodValue === null ||
      periodValue === ""
    ) {
      return res.status(400).json({
        success: false,
        message: "Period value is required.",
      });
    }

    if (!periodUnit) {
      return res.status(400).json({
        success: false,
        message: "Period unit is required.",
      });
    }

    const normalizedPeriodUnit = String(periodUnit).trim().toLowerCase();

    const parsedPeriodValue = Number(periodValue);

    if (!Number.isInteger(parsedPeriodValue) || parsedPeriodValue <= 0) {
      return res.status(400).json({
        success: false,
        message: "Period value must be a positive integer.",
      });
    }

    // -----------------------------------------
    // VALIDATE INACTIVE PERIOD UNIT
    // -----------------------------------------

    const allowedPeriodUnits = ["day", "week", "month", "year"];

    if (!allowedPeriodUnits.includes(normalizedPeriodUnit)) {
      return res.status(400).json({
        success: false,
        message: "Period unit must be day, week, month, or year.",
      });
    }

    // -----------------------------------------
    // LEGACY NON-PAID CUTOFF
    // Applicable for Loan only (the page has no non-paid inputs for E-commerce)
    // -----------------------------------------

    const nonPaidApplicableSources = ["loan"];

    const isNonPaidApplicable =
      nonPaidApplicableSources.includes(normalizedSourceType);

    let parsedNonPaidPeriodValue = null;
    let normalizedNonPaidPeriodUnit = null;

    if (isNonPaidApplicable) {
      if (
        nonPaidPeriodValue === undefined ||
        nonPaidPeriodValue === null ||
        nonPaidPeriodValue === ""
      ) {
        return res.status(400).json({
          success: false,
          message: "Non-paid period value is required.",
        });
      }

      if (!nonPaidPeriodUnit) {
        return res.status(400).json({
          success: false,
          message: "Non-paid period unit is required.",
        });
      }

      parsedNonPaidPeriodValue = Number(nonPaidPeriodValue);

      if (
        !Number.isInteger(parsedNonPaidPeriodValue) ||
        parsedNonPaidPeriodValue <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Non-paid period value must be a positive integer.",
        });
      }

      normalizedNonPaidPeriodUnit = String(nonPaidPeriodUnit)
        .trim()
        .toLowerCase();

      if (!allowedPeriodUnits.includes(normalizedNonPaidPeriodUnit)) {
        return res.status(400).json({
          success: false,
          message: "Non-paid period unit must be day, week, month, or year.",
        });
      }
    }

    // -----------------------------------------
    // CADENCE THRESHOLDS (SIP / CHIT)
    // -----------------------------------------

    const thresholdFields =
      {
        digigold_silver: [
          ["sipDailyNonPaidPeriodValue", sipDailyNonPaidPeriodValue, "SIP Daily"],
          ["sipWeeklyNonPaidPeriodValue", sipWeeklyNonPaidPeriodValue, "SIP Weekly"],
          ["sipMonthlyNonPaidPeriodValue", sipMonthlyNonPaidPeriodValue, "SIP Monthly"],
        ],
        chit: [
          ["chitDailyNonPaidPeriodValue", chitDailyNonPaidPeriodValue, "Chit Daily"],
          ["chitWeeklyNonPaidPeriodValue", chitWeeklyNonPaidPeriodValue, "Chit Weekly"],
          ["chitMonthlyNonPaidPeriodValue", chitMonthlyNonPaidPeriodValue, "Chit Monthly"],
          ["chitFlexibleNonPaidPeriodValue", chitFlexibleNonPaidPeriodValue, "Chit Flexible"],
        ],
      }[normalizedSourceType] || [];

    const parsedThresholds = {};

    for (const [field, value, label] of thresholdFields) {
      const parsedValue = Number(value);
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        !Number.isInteger(parsedValue) ||
        parsedValue <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: `${label} non-paid period must be a positive integer.`,
        });
      }
      parsedThresholds[field] = parsedValue;
    }

    // -----------------------------------------
    // CHIT FLEXIBLE PERIOD UNIT (day / week / month)
    // -----------------------------------------

    const allowedFlexibleUnits = ["day", "week", "month"];

    let normalizedFlexibleUnit = null;

    if (normalizedSourceType === "chit") {
      normalizedFlexibleUnit = String(chitFlexibleNonPaidPeriodUnit || "")
        .trim()
        .toLowerCase();

      if (!allowedFlexibleUnits.includes(normalizedFlexibleUnit)) {
        return res.status(400).json({
          success: false,
          message: "Chit Flexible period must be day, week, or month.",
        });
      }
    }

    const flexibleUnitData =
      normalizedSourceType === "chit"
        ? { chitFlexibleNonPaidPeriodUnit: normalizedFlexibleUnit }
        : {};

    // -----------------------------------------
    // CREATE
    // -----------------------------------------

    if (!id) {
      const existingSetting = await prisma.amigoUserStatusSettings.findFirst({
        where: {
          sourceType: normalizedSourceType,
        },
      });

      if (existingSetting) {
        return res.status(409).json({
          success: false,
          message: `Settings already exist for ${normalizedSourceType}.`,
        });
      }

      const setting = await prisma.amigoUserStatusSettings.create({
        data: {
          sourceType: normalizedSourceType,

          // Inactive period
          periodValue: parsedPeriodValue,
          periodUnit: normalizedPeriodUnit,

          // Non-paid period
          nonPaidPeriodValue: parsedNonPaidPeriodValue,
          nonPaidPeriodUnit: normalizedNonPaidPeriodUnit,

          ...parsedThresholds,
          ...flexibleUnitData,

          // Status
          status: status !== undefined ? String(status) : "1",
        },
      });

      return res.status(201).json({
        success: true,
        message: "User status settings created successfully.",
        data: setting,
      });
    }

    // -----------------------------------------
    // UPDATE
    // -----------------------------------------

    const settingId = Number(id);

    if (!Number.isInteger(settingId) || settingId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid settings ID.",
      });
    }

    const existingSetting = await prisma.amigoUserStatusSettings.findUnique({
      where: {
        id: settingId,
      },
    });

    if (!existingSetting) {
      return res.status(404).json({
        success: false,
        message: "User status settings not found.",
      });
    }

    // -----------------------------------------
    // CHECK DUPLICATE SOURCE
    // -----------------------------------------

    const duplicateSource = await prisma.amigoUserStatusSettings.findFirst({
      where: {
        sourceType: normalizedSourceType,
        NOT: {
          id: settingId,
        },
      },
    });

    if (duplicateSource) {
      return res.status(409).json({
        success: false,
        message: `Settings already exist for ${normalizedSourceType}.`,
      });
    }

    // -----------------------------------------
    // UPDATE
    // -----------------------------------------

    const updatedSetting = await prisma.amigoUserStatusSettings.update({
      where: {
        id: settingId,
      },
      data: {
        sourceType: normalizedSourceType,

        // Inactive period
        periodValue: parsedPeriodValue,
        periodUnit: normalizedPeriodUnit,

        // Non-paid period
        nonPaidPeriodValue: parsedNonPaidPeriodValue,
        nonPaidPeriodUnit: normalizedNonPaidPeriodUnit,

        ...parsedThresholds,
        ...flexibleUnitData,

        // Status
        ...(status !== undefined && {
          status: String(status),
        }),
      },
    });

    return res.status(200).json({
      success: true,
      message: "User status settings updated successfully.",
      data: updatedSetting,
    });
  } catch (error) {
    console.error("User status settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save user status settings.",
      error: error.message,
    });
  }
});

router.post("/customer/dropdown-list", async (req, res) => {
  try {
    const count = Number(req.body?.count) > 0 ? Number(req.body?.count) : 10;
    const search = req.body?.search?.trim() || "";

    const where = {
      status: "1", // Only active customers
    };

    if (search) {
      where.OR = [
        {
          fullName: {
            startsWith: search,
            mode: "insensitive",
          },
        },
        {
          phoneNumber: {
            startsWith: search,
          },
        },
        {
          customerId: {
            startsWith: search,
            mode: "insensitive",
          },
        },
      ];
    }

    // Total count for infinite scroll indicator
    const totalCount = await prisma.amigoUsers.count({ where });

    // Fetch customers using Prisma cumulative 'take'
    const users = await prisma.amigoUsers.findMany({
      where,
      take: count,
      orderBy: {
        fullName: "asc", // Alphabetical order makes 'startsWith' results clear
      },
      select: {
        id: true,
        customerId: true,
        fullName: true,
        phoneNumber: true,
      },
    });

    // Format directly for dropdown usage
    const dropdownOptions = users.map((u) => ({
      value: u.id,
      label: u.fullName || "N/A",
      customerId: u.customerId,
      fullName: u.fullName,
      phoneNumber: u.phoneNumber,
      phoneDisplay: formatPhone(u.phoneCode, u.phoneNumber),   // add
    }));

    return res.status(200).json({
      success: true,
      message: "Customer dropdown list fetched successfully",
      data: dropdownOptions,
      totalCount,
      currentCount: dropdownOptions.length,
      hasMore: dropdownOptions.length < totalCount,
    });
  } catch (error) {
    console.error("Customer dropdown list error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer dropdown list",
      error: error.message,
    });
  }
});



const pad = (n) => String(n).padStart(2, "0");

// "YYYY-MM-DD HH:mm:ss" (for VARCHAR date columns; string compare works)
// ✅ REPLACE WITH THIS:
const toDbString = (d) => {
  if (!d) return "";
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return "";

  return (
    `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())} ` +
    `${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`
  );
};

const subtractPeriod = (date, value, unit) => {
  const r = new Date(date);
  const n = Number(value) || 0;
  if (unit === "day") r.setDate(r.getDate() - n);
  else if (unit === "week") r.setDate(r.getDate() - n * 7);
  else if (unit === "month") r.setMonth(r.getMonth() - n);
  else if (unit === "year") r.setFullYear(r.getFullYear() - n);
  return r;
};

// accepts ["a","b"] or "a,b" or undefined
const toArr = (v) =>
  Array.isArray(v)
    ? v
      .map(String)
      .map((s) => s.trim())
      .filter(Boolean)
    : String(v ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

const toIdSet = (list) =>
  new Set(list.map(Number).filter((n) => Number.isInteger(n) && n > 0));
const union = (sets) => new Set(sets.flatMap((s) => [...s]));
const minus = (a, b) => new Set([...a].filter((x) => !b.has(x)));
const intersect = (a, b) => new Set([...a].filter((x) => b.has(x)));

// unit for "non paid period value" of each frequency (value = missed periods)
const FREQ_UNIT = {
  daily: "day",
  weekly: "week",
  monthly: "month",
  flexible: "day",
  quick: "day",
};

// purchaseType -> amigo_user_status_settings.source_type
const SETTING_KEY = {
  digigold: "digigold_silver",
  chit: "chit",
  ecommerce: "ecommerce",
  loan: "loan",
};

const loadSettings = async () => {
  const rows = await prisma.amigoUserStatusSettings.findMany({
    where: { status: "1" },
  });
  return Object.fromEntries(rows.map((r) => [r.sourceType, r]));
};

// ---------------------------------------------------------------------
// PAYMENT ACTIVITY  (Active / Inactive per purchase type)
//   Active   = has a PAID transaction inside [now - periodValue periodUnit]
//   Inactive = has purchase history but NOT active
// ---------------------------------------------------------------------
async function getActivitySets(type, setting) {
  const cutoff = subtractPeriod(
    new Date(),
    setting.periodValue,
    setting.periodUnit,
  );
  const cutoffStr = toDbString(cutoff);

  if (type === "digigold") {
    const [all, active] = await Promise.all([
      prisma.digigoldOrder.findMany({
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.digigoldOrder.findMany({
        where: { paymentStatus: "paid", createdAt: { gte: cutoff } },
        select: { userId: true },
        distinct: ["userId"],
      }),
    ]);
    return {
      all: toIdSet(all.map((r) => r.userId)),
      active: toIdSet(active.map((r) => r.userId)),
    };
  }

  if (type === "chit") {
    const [all, active] = await Promise.all([
      prisma.amigoChitOrdersPayments.findMany({
        where: { customerId: { not: null } },
        select: { customerId: true },
        distinct: ["customerId"],
      }),
      prisma.amigoChitOrdersPayments.findMany({
        where: {
          customerId: { not: null },
          paymentStatus: 1,
          created: { gte: cutoffStr },
        },
        select: { customerId: true },
        distinct: ["customerId"],
      }),
    ]);
    return {
      all: toIdSet(all.map((r) => r.customerId)),
      active: toIdSet(active.map((r) => r.customerId)),
    };
  }

  if (type === "ecommerce") {
    const [all, active] = await Promise.all([
      prisma.amigoWalletTransactions.findMany({
        where: { userId: { not: null } },
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.amigoWalletTransactions.findMany({
        where: {
          userId: { not: null },
          status: 1,
          created: { gte: cutoffStr },
        },
        select: { userId: true },
        distinct: ["userId"],
      }),
    ]);
    return {
      all: toIdSet(all.map((r) => r.userId)),
      active: toIdSet(active.map((r) => r.userId)),
    };
  }

  // loan: add your loan model queries here
  return { all: new Set(), active: new Set() };
}


async function fetchFreqData(kind, key) {
  if (kind === "sip") {
    const base =
      key === "quick"
        ? { orderType: "save" }
        : { sipFrequency: { equals: key, mode: "insensitive" } };

    const [members, paid] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where: base,
        select: { userId: true },
        distinct: ["userId"],
      }),
      prisma.digigoldOrder.groupBy({
        by: ["userId"],
        where: { ...base, paymentStatus: "paid" },
        _max: { createdAt: true },
      }),
    ]);

    return {
      members: toIdSet(members.map((r) => r.userId)),
      lastPaid: new Map(
        paid.map((r) => [Number(r.userId), toDbString(r._max.createdAt)]),
      ),
    };
  }

  // ✅ CHIT FIX: Find scheme first, then orders, then payments (safe from relation errors)
  try {
    const schemes = await prisma.amigoChitSchemes.findMany({
      where: { frequency: { equals: key, mode: "insensitive" } },
      select: { id: true },
    });
    const schemeIds = schemes.map((s) => s.id);

    const orders = await prisma.amigoChitOrders.findMany({
      where: schemeIds.length ? { schemeId: { in: schemeIds } } : {},
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);

    const base = {
      customerId: { not: null },
      ...(orderIds.length ? { orderId: { in: orderIds } } : {}),
    };

    const [members, paid] = await Promise.all([
      prisma.amigoChitOrdersPayments.findMany({
        where: base,
        select: { customerId: true },
        distinct: ["customerId"],
      }),
      prisma.amigoChitOrdersPayments.groupBy({
        by: ["customerId"],
        where: { ...base, paymentStatus: 1 },
        _max: { created: true },
      }),
    ]);

    return {
      members: toIdSet(members.map((r) => r.customerId)),
      lastPaid: new Map(
        paid.map((r) => [Number(r.customerId), r._max.created]),
      ),
    };
  } catch (err) {
    console.error(`Chit fetch error for ${key}:`, err.message);
    return { members: new Set(), lastPaid: new Map() };
  }

  const orderIds = matchingOrders.map((o) => o.id);

  const base = {
    customerId: { not: null },
    orderId: { in: orderIds },
  };

  const [members, paid] = await Promise.all([
    prisma.amigoChitOrdersPayments.findMany({
      where: base,
      select: { customerId: true },
      distinct: ["customerId"],
    }),
    prisma.amigoChitOrdersPayments.groupBy({
      by: ["customerId"],
      where: { ...base, paymentStatus: 1 },
      _max: { created: true },
    }),
  ]);

  return {
    members: toIdSet(members.map((r) => r.customerId)),
    lastPaid: new Map(paid.map((r) => [Number(r.customerId), r._max.created])),
  };
}

async function getFreqStatusSets(kind, s) {
  const cfg =
    kind === "sip"
      ? {
        daily: s.sipDailyNonPaidPeriodValue,
        weekly: s.sipWeeklyNonPaidPeriodValue,
        monthly: s.sipMonthlyNonPaidPeriodValue,
        quick: s.quickSavingsNonPaidPeriodValue,
      }
      : {
        daily: s.chitDailyNonPaidPeriodValue,
        weekly: s.chitWeeklyNonPaidPeriodValue,
        monthly: s.chitMonthlyNonPaidPeriodValue,
        flexible: s.chitFlexibleNonPaidPeriodValue,
      };

  const out = {};
  const members = [];

  for (const [key, n] of Object.entries(cfg)) {
    if (n === null || n === undefined) {
      out[key] = new Set();
      continue;
    }
    const cutoffStr = toDbString(subtractPeriod(new Date(), n, FREQ_UNIT[key]));
    const { members: m, lastPaid } = await fetchFreqData(kind, key);
    members.push(m);
    out[key] = new Set(
      [...m].filter((id) => !lastPaid.has(id) || lastPaid.get(id) < cutoffStr),
    );
  }

  out.paid = minus(union(members), union(Object.values(out)));
  return out;
}

// ---------------------------------------------------------------------
// ROUTE
// ---------------------------------------------------------------------
router.post("/customer/list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      all = false,
      search = "",
      fromDate,
      toDate,
      sourceType,
      purchaseType,
      paymentActivity,
      sipPaymentStatus,
      chitPaymentStatus,
      status,
      verified,
      sortField = "created",
      sortOrder = "desc",
    } = req.body || {};

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    // ---------------- BASE ----------------
    const where = { 
      status: { not: "2" }, 
      OR: [
        { userType: { not: "test" } },
        { userType: null },
      ], 
    };

    // ---------------- SEARCH ----------------
    if (search && search.trim()) {
      const v = search.trim();
      where.OR = [
        "customerId",
        "fullName",
        "lastName",
        "phoneNumber",
        "email",
      ].map((f) => ({ [f]: { contains: v, mode: "insensitive" } }));
    }

    // ---------------- CREATED DATE ----------------
    if (fromDate || toDate) {
      where.created = {};
      if (fromDate) {
        const d = new Date(`${fromDate}T00:00:00`);
        if (!isNaN(d.getTime())) where.created.gte = d;
      }
      if (toDate) {
        const d = new Date(`${toDate}T23:59:59.999`);
        if (!isNaN(d.getTime())) where.created.lte = d;
      }
    }

    // ---------------- SOURCE TYPE ----------------
    // keys come from POST /get-app-options (customer-website, admin-portal, ...)
    // const sourceTypes = toArr(sourceType);
    // if (sourceTypes.length) where.source = { in: sourceTypes };

    // ✅ FIXED CODE:
    const sourceTypes = toArr(sourceType);
    if (sourceTypes.length) {
      // Map frontend values to database CustomerSource Enum values
      const sourceMap = {
        "customer-website": "ECOMMERCE",
        "admin-portal": "OFFLINE",
        "customer-mobile-app": "APP",
        offline: "OFFLINE",
        ecommerce: "ECOMMERCE",
        app: "APP",
      };

      const validSources = sourceTypes
        .map((s) => sourceMap[s] || s.toUpperCase())
        .filter(Boolean);

      if (validSources.length) {
        where.source = { in: validSources };
      }
    }

    // ---------------- ACCOUNT STATUS / KYC ----------------
    const statuses = toArr(status);
    if (statuses.length) where.status = { in: statuses };

    const verifiedList = toArr(verified);
    if (verifiedList.length) where.isVerified = { in: verifiedList };

    // ---------------- PURCHASE / ACTIVITY / SIP / CHIT ----------------
    const types = toArr(purchaseType).filter((t) => SETTING_KEY[t]);
    const activities = toArr(paymentActivity).filter((a) =>
      ["active", "inactive"].includes(a),
    );
    const sipSel = toArr(sipPaymentStatus);
    const chitSel = toArr(chitPaymentStatus);

    const constraints = []; // each = Set of allowed customer ids

    if (types.length || activities.length || sipSel.length || chitSel.length) {
      const settings = await loadSettings();

      // Purchase type + Payment activity
      if (types.length || activities.length) {
        const useTypes = types.length
          ? types
          : ["digigold", "chit", "ecommerce"];

        const notConfigured = useTypes.find((t) => !settings[SETTING_KEY[t]]);
        if (notConfigured) {
          return res.status(400).json({
            success: false,
            message: `Status setting not configured for ${notConfigured}`,
          });
        }

        const perType = await Promise.all(
          useTypes.map(async (t) => {
            const { all: allIds, active } = await getActivitySets(
              t,
              settings[SETTING_KEY[t]],
            );
            if (!activities.length) return allIds; // only "bought this type"
            const inactive = minus(allIds, active);
            return union([
              ...(activities.includes("active") ? [active] : []),
              ...(activities.includes("inactive") ? [inactive] : []),
            ]);
          }),
        );
        constraints.push(union(perType));
      }

      // SIP payment status
      if (sipSel.length) {
        const s = settings[SETTING_KEY.digigold];
        if (!s) {
          return res.status(400).json({
            success: false,
            message: "Status setting not configured for digigold",
          });
        }
        const sets = await getFreqStatusSets("sip", s);
        constraints.push(union(sipSel.map((k) => sets[k] || new Set())));
      }

      // Chit payment status
      if (chitSel.length) {
        const s = settings[SETTING_KEY.chit];
        if (!s) {
          return res.status(400).json({
            success: false,
            message: "Status setting not configured for chit",
          });
        }
        const sets = await getFreqStatusSets("chit", s);
        constraints.push(union(chitSel.map((k) => sets[k] || new Set())));
      }
    }

    if (constraints.length) {
      where.id = { in: [...constraints.reduce(intersect)] };
    }

    // ---------------- SORT ----------------
    // frontend column key -> db field
    const sortMap = {
      customerId: "customerId",
      fullName: "fullName",
      lastName: "lastName",
      phoneNumber: "phoneNumber",
      email: "email",
      status: "status",
      isVerified: "isVerified",
      sourceType: "source",
      created: "created",
      modified: "modified",
    };
    const validSortField = sortMap[sortField] || "created";
    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    // ---------------- FETCH ----------------
    const [customers, totalCount] = await Promise.all([
      prisma.amigoUsers.findMany({
        where,
        orderBy: { [validSortField]: validSortOrder },
        skip: all ? undefined : skip,
        take: all ? undefined : limitNumber,
        select: {
          id: true,
          customerId: true,
          customerSeries: true,
          fullName: true,
          lastName: true,
          guardianName: true,
          email: true,
          phoneCode: true,
          phoneNumber: true,
          whatsappNumber: true,
          language: true,
          status: true,
          isVerified: true,
          source: true, // ⚠ shown in "Source Type" column
          referBy: true,
          referByCustomer: {
            select: {
              id: true,
              customerId: true,
              fullName: true,
              lastName: true,
              phoneCode: true,      // add
              phoneNumber: true,
              email: true,
            },
          },
          salespersonId: true,
          profilePicture: true,
          created: true,
          modified: true,
          address: {
            select: {
              address: true,
              locality: true,
              city: true,
              district: true,
              division: true,
              area: true,
              landmark: true,
              state: true,
              country: true,
              postalCode: true,
            },
          },
        },
      }),
      prisma.amigoUsers.count({ where }),
    ]);

    const wallet = await getWalletSummaries(customers.map((c) => c.id));

    const data = customers.map((c) => ({
      ...c,
      phone_display: formatPhone(c.phoneCode, c.phoneNumber),
      ...(wallet.get(c.id) || {
        total_save_gold: "0.0000",
        total_save_silver: "0.0000",
        total_save_amount: "0.00",
        total_save_silver_amount: "0.00",
        gold_carat: "24K",
        silver_carat: "PureSilver",
      }),
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page: all ? 1 : pageNumber,
        limit: all ? totalCount : limitNumber,
        totalCount,
        totalPages: all ? 1 : Math.ceil(totalCount / limitNumber),
      },
    });
  } catch (err) {
    console.error("Customer list error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
      error: err.message,
    });
  }
});

router.post("/customer/:id/clear-app-session", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid customer ID" });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id },
      select: { id: true, fullName: true },
    });
    if (!user) {
      return res.status(404).json({ success: false, message: "Customer not found" });
    }

    // every token issued before this moment becomes invalid
    await prisma.amigoUsers.update({
      where: { id },
      data: { sessionClearedAt: new Date() },
    });

    // optional: wipe a running app right away (never blocks the response)
    try {
      await sendNotification({
        message_type: "push",
        purpose: "FORCE_LOGOUT",
        userId: id,
        values: {},
        data: { type: "FORCE_LOGOUT" },
        applicationType: "customer_application",
      });
    } catch (e) {
      console.warn("[clear-app-session] push failed:", e.message);
    }

    return res.json({
      success: true,
      message: "App session cleared. The customer will be logged out of the mobile app.",
    });
  } catch (err) {
    console.error("Clear app session error:", err);
    return res.status(500).json({ success: false, message: "Failed to clear app session", error: err.message });
  }
});

module.exports = router;
