const prisma = require("../prisma");

const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { upload, getImageUrl } = require("../middleware/upload");
const { sendEmail, notificationRestriction } = require("../utils/otpService");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const { getMcxRates } = require("../utils/mcxRates");
const GEO_ENUM = prisma?.AmigoShippingAddressScalarFieldEnum || {};
const HAS_GEO_FIELDS = "district" in GEO_ENUM && "division" in GEO_ENUM;
const { getWalletTotals, addBonusCash, GRAMS_FILTER, BONUS_TYPES } = require("../utils/walletBalance");

if (!HAS_GEO_FIELDS) {
  console.warn(
    "Prisma client is stale: district/division unknown. Run `npx prisma generate` and restart."
  );
}
const { notifyAdminKycEvent ,notifyAdminKycForceVerify} = require("../utils/adminWebPush");
const { uploadFile, getKycImageUrl } = require("../middleware/upload");


const uploadAadharFiles = upload.fields([
  { name: "aadhar_number_front_photo", maxCount: 1 },
  { name: "aadhar_number_back_photo", maxCount: 1 },
]);

const uploadPanFiles = upload.fields([
  { name: "pan_number_front_photo", maxCount: 1 },
  { name: "pan_number_back_photo", maxCount: 1 },
]);

// Turns Multer errors into JSON and shows the offending field name
const handleUpload = (uploader) => (req, res, next) => {
  uploader(req, res, (err) => {
    if (err) {
      console.error("[kyc-upload]", err.code, err.field, err.message);
      return res.status(400).json({
        success: false,
        message: err.message,
        field: err.field || null,
      });
    }
    next();
  });
};

const MOBILE_MIN_LEN = 6;
const MOBILE_MAX_LEN = 16;

function normalizeMobile(mobile) {
  if (!mobile) return null;
  return String(mobile).replace(/\D/g, "");
}

const isValidMobile = (m) =>
  /^\d+$/.test(m || "") && m.length >= MOBILE_MIN_LEN && m.length <= MOBILE_MAX_LEN;


const PROFILE_LANG_DEFAULTS = {
  basic_details: "Basic Details",
  name: "Name",
  email: "Email",
  mobile_number: "Mobile Number",
  age: "Age",
  gender: "Gender",
  addres: "Addres",
  address: "Address",
  kyc_verificarion: "Kyc Verification",
  edit: "Edit",
  aadhar_number: "Aadhar Number",
  pan_number: "Pan Number",
  account_holder_name: "Account Holder Name",
  bank_name: "Bank Name",
  account_number: "Account Number",
  bank_upi: "Bank UPI",
  shipping_address: "Shipping Address",
  billing_address: "Billing Address",
  complete: "Complete",
  my_profile: "My Profile",
  nominee_nominee_bank_details: "Nominee & Nominee Bank Details",
  birthday: "Birthday",
  bank_details: "Bank Details",
  ifsc_code: "IFSC Code",
};
const path = require("path");
const fs = require("fs");
/* Builds lang_data for the requested language: looks up "profile_<key>". */
function buildProfileLangData(language) {
  return Object.fromEntries(
    Object.entries(PROFILE_LANG_DEFAULTS).map(([key, en]) => [
      key,
      tOr(`profile_${key}`, language, en),
    ]),
  );
}

const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const filePath = path.join(__dirname, "../lang/translation", `${lang}.json`);
  try {
    langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json (${filePath})`);
    langTranslations[lang] = {};
  }
}

/* "ta-IN", "TA", "ta,en;q=0.9" -> "ta". Unknown -> "en" */
function normalizeLang(raw) {
  const l = String(raw || "en")
    .toLowerCase()
    .split(/[-_,;]/)[0]
    .trim();
  return SUPPORTED_LANGS.includes(l) ? l : "en";
}

/* Translate a key. Falls back to English, then to the key itself. */
function t(key, lang = "en") {
  const val = langTranslations[lang]?.[key];
  if (val === undefined && lang !== "en") {
    console.warn(`[i18n] missing "${key}" for "${lang}"`);
  }
  return val ?? langTranslations.en?.[key] ?? key;
}

/* Translate a key, but return `fallback` (e.g. DB text) if key does not exist. */
function tOr(key, lang, fallback = "") {
  const val = langTranslations[lang]?.[key] ?? langTranslations.en?.[key];
  return val !== undefined ? val : fallback;
}

/*
 * Resolve a DB value that may be a plain string OR an object of
 * translations, e.g. { "en": "Rates", "ta": "விலை" }
 */
function L(value, lang) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
  }
  return value ?? "";
}



// router.post("/app-view-profile", async (req, res) => {
//   try {
//     const { user_id } = req.body;

//     const language = normalizeLang(
//       req.body?.lang ||
//       req.body?.language ||
//       req.query?.lang ||
//       req.headers["accept-language"],
//     );

//     if (!user_id) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "User ID is required",
//         maintenance: false,
//       });
//     }

//     // string ids like "71" are converted to a number here
//     const userId = Number(user_id);

//     if (!Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user ID",
//         maintenance: false,
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: userId },
//       include: {
//         profile: true,
//         address: true,
//         kyc: true,
//         bank: true,
//         nominee: true,
//         billingAddress: true,
//         shippingAddresses: true,
//       },
//     });

//     if (!user) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Profile not found.",
//         maintenance: false,
//       });
//     }

//     const value = (obj, ...keys) => {
//       if (!obj) return "";
//       for (const key of keys) {
//         if (obj[key] !== undefined && obj[key] !== null) {
//           return obj[key];
//         }
//       }
//       return "";
//     };

//     const fmtDateTime = (d) =>
//       d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";

//     const profile = user.profile || {};
//     const address = user.address || {};
//     const kyc = user.kyc || {};
//     const bank = user.bank || {};
//     const nominee = user.nominee || {};
//     const billing = user.billingAddress || {};
//     const ship = user.shippingAddresses?.[0];

//    const bankFilled =
//   String(value(bank, "bankAccountNumber")).trim() !== "" &&
//   String(value(bank, "bankIfscCode")).trim() !== "" &&
//   String(value(bank, "bankAcountHolderName", "bankAccountHolderName")).trim() !== "";

// const bankIsVerified =
//   bankFilled ||
//   String(value(bank, "bankVerified")) === "1" ||
//   String(value(bank, "bankVerificationStatus")).toLowerCase() === "verified";

//     let walletBalances = {};
//     if (user.walletBalances) {
//       try {
//         walletBalances =
//           typeof user.walletBalances === "string"
//             ? JSON.parse(user.walletBalances)
//             : user.walletBalances;
//       } catch (e) {
//         walletBalances = {};
//       }
//     }

//     const [totals, userGoldOrder, userSilverOrder] = await Promise.all([
//       getWalletTotals(prisma, userId),
//       prisma.digigoldOrder.findFirst({
//         where: {
//           userId,
//           metalType: { in: ["gold", "GOLD"] },
//           orderType: { in: ["save", "sip"] },
//         },
//         orderBy: { id: "asc" },
//         select: { caratType: true },
//       }),
//       prisma.digigoldOrder.findFirst({
//         where: {
//           userId,
//           metalType: { in: ["silver", "SILVER"] },
//           orderType: { in: ["save", "sip"] },
//         },
//         orderBy: { id: "asc" },
//         select: { caratType: true },
//       }),
//     ]);

//     let totalSaveGold = totals.gold.grams;
//     let totalSaveSilver = totals.silver.grams;

//     const userGoldCarat = userGoldOrder?.caratType || "24K";
//     const userSilverCarat = userSilverOrder?.caratType || "PureSilver";

//     let currentGoldValue = 0;
//     let currentSilverValue = 0;
//     let baseGoldRate = 0;
//     let baseSilverRate = 0;
//     let effectiveGoldRate = 0;
//     let effectiveSilverRate = 0;

//     try {
//       const rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });

//       baseGoldRate = rates.gold["24K"];
//       baseSilverRate = rates.silver;

//       effectiveGoldRate = rates.gold[userGoldCarat] ?? baseGoldRate;
//       effectiveSilverRate =
//         userSilverCarat === "Sterling" ? rates.sterlingSilver : rates.silver;

//       // include cash-only bonus as grams (same 24K / pure rate as /app-get-transactions)
//       totalSaveGold = addBonusCash(totals.gold, baseGoldRate);
//       totalSaveSilver = addBonusCash(totals.silver, baseSilverRate);

//       currentGoldValue = parseFloat((totalSaveGold * effectiveGoldRate).toFixed(2));
//       currentSilverValue = parseFloat((totalSaveSilver * effectiveSilverRate).toFixed(2));
//     } catch (e) {
//       console.warn("Rate fetch failed:", e.message);
//     }
// const kycVerifiedFlag = String(value(kyc, "kycVerified")) === "1" ? "1" : "0";
//     const userData = {
//       id: String(user.id),

//       customer_id: user.customerId || "",
//       customer_series: String(user.customerSeries || ""),

//       full_name: user.fullName || "",
//       guardian_name: user.guardianName || "",

//       loginUserType: user.loginUserType || "",

//       user_name: user.userName || "",
//       last_name: user.lastName || "",

//       about_us: user.aboutUs || "",
//       group: user.group || "",

//       email: user.email || "",

//       mpin_status: user.mpinStatus || "",

//       status: user.status || "",
//       is_verified: user.isVerified || "",

//       created: fmtDateTime(user.created),
//       modified: fmtDateTime(user.modified),
//       last_login_date: fmtDateTime(user.lastLoginDate),
//       last_logout_date: fmtDateTime(user.lastLogoutDate),

//       last_login_ip: user.lastLoginIp || "",

//       thumbnail: user.profilePicture || "",

//       birthday: (() => {
//         const raw = value(profile, "birthday", "dob", "dateOfBirth");
//         if (!raw) return "";
//         const d = new Date(raw);
//         if (isNaN(d.getTime())) return raw;
//         const dd = String(d.getDate()).padStart(2, "0");
//         const mm = String(d.getMonth() + 1).padStart(2, "0");
//         const yyyy = d.getFullYear();
//         return `${dd}/${mm}/${yyyy}`;
//       })(),

//       about: value(profile, "about"),
//       age: value(profile, "age"),
//       gender: value(profile, "gender"),
//       occupation: value(profile, "occupation"),
//       annual_income: value(profile, "annualIncome"),
//       source_of_income: value(profile, "sourceOfIncome"),
//       monthly_income: value(profile, "monthlyIncome"),
//       company_name: value(profile, "companyName"),
//       work_experience: value(profile, "workExperience"),

//       address: value(address, "address", "streetAddress"),
//       locality: value(address, "locality"),
//       city: value(address, "city"),
//       district: value(address, "district"),
//       division: value(address, "division"),
//       area: value(address, "area"),
//       landmark: value(address, "landmark"),
//       state: value(address, "state"),
//       country: value(address, "country"),
//       postal_code: value(address, "postalCode", "postal_code"),

//     phone_code: user.phoneCode || "",
// phone_number: (() => {
//   const code = String(user.phoneCode || "").replace(/\D/g, "");
//   const num = String(user.phoneNumber || "").replace(/\D/g, "");
//   if (!num) return "";
//   // don't add the code twice if it's already stored with the number
//   if (code && num.length > 10 && num.startsWith(code)) return `+${num}`;
//   return code ? `+${code} ${num}` : num;
// })(),
//       whatsapp_number: user.whatsappNumber || "",

//       otp: user.otp || "",
//       verify_code: user.verifyCode || "",
//       phone_verification_code: user.phoneVerificationCode
//         ? String(user.phoneVerificationCode)
//         : "",

//       salesperson_id:
//         user.salespersonId !== null && user.salespersonId !== undefined
//           ? String(user.salespersonId)
//           : "",

//       referral_key: user.referralKey || "",
//       refer_by: user.referBy ? String(user.referBy) : "",
//       reg_referral_levels: user.regReferralLevels || "",
//       save_referral_levels: user.saveReferralLevels || "",
//       chit_referral_levels: user.chitReferralLevels || "",
//       buy_referral_levels: user.buyReferralLevels || "",

//       aadhar_number: value(kyc, "aadharNumber", "aadhaarNumber"),
//       pan_number: value(kyc, "panNumber"),

//       aadhar_number_front_photo:
//         getImageUrl(
//           value(kyc, "aadharNumberFrontPhoto", "aadhaarNumberFrontPhoto"),
//         ) || "",
//       aadhar_number_back_photo:
//         getImageUrl(
//           value(kyc, "aadharNumberBackPhoto", "aadhaarNumberBackPhoto"),
//         ) || "",
//       pan_number_front_photo:
//         getImageUrl(value(kyc, "panNumberFrontPhoto")) || "",
//       pan_number_back_photo:
//         getImageUrl(value(kyc, "panNumberBackPhoto")) || "",

//       kyc_verified: value(kyc, "kycVerified"),
//       kyc_type: value(kyc, "kycType"),
//       kyc_status: value(kyc, "kycStatus"),
//       kyc_completed: value(kyc, "kycCompleted"),
//       kyc_verified_date: value(kyc, "kycVerifiedDate"),
//     aadhar_verified:
//   kycVerifiedFlag === "1" ? "1" : String(value(kyc, "aadharVerified") || "0"),
// pan_verified:
//   kycVerifiedFlag === "1" ? "1" : String(value(kyc, "panVerified") || "0"),

//       bank_acount_holder_name: value(
//         bank,
//         "bankAcountHolderName",
//         "bankAccountHolderName",
//       ),
//       bank_name: value(bank, "bankName"),
//       bank_ifsc_code: value(bank, "bankIfscCode"),
//       bank_branch: value(bank, "bankBranch"),
//       bank_account_number: value(bank, "bankAccountNumber"),
//       confirm_bank_account_number: value(bank, "confirmBankAccountNumber"),
//       bank_upi_id: value(bank, "bankUpiId"),
//       bank_verification_status: value(bank, "bankVerificationStatus"),
//       bank_document: value(bank, "bankDocument"),

//       nominee_name: value(nominee, "nomineeName"),
//       nominee_gender: value(nominee, "nomineeGender"),
//       nominee_relationship: value(nominee, "nomineeRelationship"),
//       nominee_dob: value(nominee, "nomineeDob"),
//       nominee_id_proof_type: value(nominee, "nomineeIdProofType"),
//       nominee_id_proof_number: value(nominee, "nomineeIdProofNumber"),
//       nominee_mobile_number: value(nominee, "nomineeMobileNumber"),
//       nominee_email: value(nominee, "nomineeEmail"),
//       nominee_bank_acount_holder_name: value(
//         nominee,
//         "nomineeBankAcountHolderName",
//         "nomineeBankAccountHolderName",
//       ),
//       nominee_bank_name: value(nominee, "nomineeBankName"),
//       nominee_bank_ifsc_code: value(nominee, "nomineeBankIfscCode"),
//       nominee_bank_account_number: value(nominee, "nomineeBankAccountNumber"),
//       nominee_bank_upi_id: value(nominee, "nomineeBankUpiId"),
//       nominee_address: value(nominee, "nomineeAddress"),
//       nominee_district: value(nominee, "nomineeDistrict"),
//       nominee_state: value(nominee, "nomineeState"),
//       nominee_country: value(nominee, "nomineeCountry"),
//       nominee_division: value(nominee, "nomineeDivision"),
//       nominee_postal_code: value(nominee, "nomineePostalCode"),
//       nominee_locality: value(nominee, "nomineeLocality"),
//       nominee_city: value(nominee, "nomineeCity"),
//       nominee_landmark: value(nominee, "nomineeLandmark"),
//       nominee_photo: fileUrl(value(nominee, "nomineePhoto")),
//       nominee_aadhar_card_front: fileUrl(value(nominee, "nomineeAadharCardFront")),
//       nominee_aadhar_card_back: fileUrl(value(nominee, "nomineeAadharCardBack")),
//       nominee_pan_card_front: fileUrl(value(nominee, "nomineePanCardFront")),
//       nominee_pan_card_back: fileUrl(value(nominee, "nomineePanCardBack")),

//       ship_add_full_name: value(ship, "shipAddFullName", "fullName"),
//       ship_add_company_name: value(ship, "shipAddCompanyName", "companyName"),
//       ship_add_street_address: value(
//         ship,
//         "address1",
//         "shipAddStreetAddress",
//         "streetAddress",
//         "address",
//       ),
//       ship_add_locality: value(ship, "address2", "shipAddLocality", "locality"),
//       ship_add_city: value(ship, "shipAddCity", "city"),
//       ship_add_district: value(ship, "shipAddDistrict", "district"),
//       ship_add_division: value(ship, "shipAddDivision", "division"),
//       ship_add_state: value(ship, "shipAddState", "state"),
//       ship_add_country: value(ship, "shipAddCountry", "country"),
//       ship_add_postal_code: String(
//         value(ship, "shipAddPostalCode", "postalCode") || "",
//       ),

//       bill_add_gst: value(billing, "billAddGst", "gst"),
//       bill_add_full_name: value(billing, "billAddFullName", "fullName"),
//       bill_add_company_name: value(
//         billing,
//         "billAddCompanyName",
//         "companyName",
//       ),
//       bill_add_street_address: value(
//         billing,
//         "billAddStreetAddress",
//         "streetAddress",
//         "address",
//       ),
//       bill_add_district: value(billing, "billAddDistrict", "district"),
//       bill_add_division: value(billing, "billAddDivision", "division"),
//       bill_add_locality: value(billing, "billAddLocality", "locality"),
//       bill_add_city: value(billing, "billAddCity", "city"),
//       bill_add_state: value(billing, "billAddState", "state"),
//       bill_add_country: value(billing, "billAddCountry", "country"),
//       bill_add_postal_code: value(billing, "billAddPostalCode", "postalCode"),
//       bill_gstin_number: value(
//         billing,
//         "billGstinNumber",
//         "gstinNumber",
//         "gstin",
//       ),

//       fcm_token: user.fcmToken || "",
//       wallet_balances: user.walletBalances || "",

//       notify_gold_rate_flag: "0",
//       notify_whatsapp_pdf_flag: "0",
//       notify_whatsapp_flag: "",
//       notify_whatsapp_image_flag: "",
//       notify_flag: "",
//       user_notification_count: "0",

//       profile_updated: String(value(profile, "profileUpdated") || "0"),
//       address_updated: String(value(address, "addressUpdated") || "0"),
//       bank_updated: String(value(bank, "bankUpdated") || "0"),
//       nominee_updated: String(value(nominee, "nomineeUpdated") || "0"),
//       kyc_updated: String(value(kyc, "kycUpdated") || "0"),

//       redeem_by_weight: "1",
//       redeem_by_cash: "1",
//       redeem_by_shop: "1",
//       redeem_by_products: "1",

//       app_version: user.appVersion || "",
//       commision: user.commision || "",

//       nominee_area: value(nominee, "nomineeArea"),

//       emergency_contact_name: "",
//       emergency_contact_relation: "",
//       emergency_contact_phone: "",
//       emergency_contact_email: "",
//       emergency_contact_address: "",

//       additional_documents: "",

//       is_subadmin:
//         user.isSubadmin !== null && user.isSubadmin !== undefined
//           ? String(user.isSubadmin)
//           : "0",

//       created_by:
//         user.createdBy !== null && user.createdBy !== undefined
//           ? String(user.createdBy)
//           : "0",

//       total_save_gold: totalSaveGold.toFixed(4),
//       total_save_amount: currentGoldValue.toFixed(2),
//       total_invested_gold: `₹${Number(totals.gold.invested || 0).toFixed(2)}`,
//       total_invested_silver: `₹${Number(totals.silver.invested || 0).toFixed(2)}`,
//       total_save_silver: totalSaveSilver.toFixed(4),
//       total_save_silver_amount: currentSilverValue.toFixed(2),

//       current_gold_value: `₹${currentGoldValue.toFixed(2)}`,
//       current_silver_value: `₹${currentSilverValue.toFixed(2)}`,

//       current_gold_rate: String(baseGoldRate),
//       current_silver_rate: String(baseSilverRate),
//       current_gold_carat: userGoldCarat,
//       current_silver_carat: userSilverCarat,
//       current_effective_gold_rate: String(Math.round(effectiveGoldRate)),
//       current_effective_silver_rate: String(Math.round(effectiveSilverRate)),

//       savings_gold_start_date: String(
//         walletBalances.savings_gold_start_date || "",
//       ),
//       savings_silver_start_date: String(
//         walletBalances.savings_silver_start_date || "",
//       ),
//       savings_gold_type: String(walletBalances.savings_gold_type || ""),
//       savings_silver_type: String(walletBalances.savings_silver_type || ""),

//       profile_completion_percentage: (() => {
//         const sections = [
//           {
//             weight: 15,
//             fields: [
//               user.fullName,
//               user.email,
//               user.phoneNumber,
//               value(profile, "gender"),
//               value(profile, "birthday", "dob", "dateOfBirth"),
//             ],
//           },
//           {
//             weight: 15,
//             fields: [
//               value(profile, "occupation"),
//               value(profile, "annualIncome"),
//               value(profile, "sourceOfIncome"),
//             ],
//           },
//           {
//             weight: 15,
//             fields: [
//               value(address, "address", "streetAddress"),
//               value(address, "city"),
//               value(address, "state"),
//               value(address, "country"),
//               value(address, "postalCode", "postal_code"),
//             ],
//           },
//           {
//             weight: 25,
//             fields: [
//               value(kyc, "aadharNumber", "aadhaarNumber"),
//               value(kyc, "panNumber"),
//               value(kyc, "kycStatus") === "verified" ? "verified" : "",
//             ],
//           },
//           {
//             weight: 15,
//             fields: [
//               value(bank, "bankAccountNumber"),
//               value(bank, "bankIfscCode"),
//               bankIsVerified ? "1" : "",
//             ],
//           },
//           {
//             weight: 15,
//             fields: [
//               value(nominee, "nomineeName"),
//               value(nominee, "nomineeRelationship"),
//               value(nominee, "nomineeMobileNumber"),
//             ],
//           },
//         ];

//         let total = 0;
//         for (const section of sections) {
//           const filled = section.fields.filter(
//             (f) => f !== null && f !== undefined && f !== "" && f !== false,
//           ).length;
//           total += (filled / section.fields.length) * section.weight;
//         }

//         return String(Math.round(total));
//       })(),

//       mobile_verified: user.phoneNumber ? "1" : "0",
//       email_verified: user.email ? "1" : "0",
//       bank_verified: bankIsVerified ? "1" : "0",

//       kyc_verification_notify_content: null,

//       chit_count: 0,
//     };

//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Profile data fetched successfully",
//       maintenance: false,

//       data: {
//         language,
//         user_data: userData,
//         lang_data: buildProfileLangData(language),
//       },
//     });
//   } catch (err) {
//     console.error("View Profile Error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: err.message,
//       maintenance: false,
//     });
//   }
// });


const serializeProfileShipping = (a) => ({
  id: String(a.id),
  address_type: a.addressType || "home",
  label: a.nickName || "",
  ship_add_full_name: a.fullName || "",
  ship_add_company_name: a.companyName || "",
  ship_add_street_address: a.address1 || "",
  ship_add_locality: a.address2 || "",
  ship_add_city: a.city || "",
  ship_add_district: a.district || "",
  ship_add_division: a.division || "",
  ship_add_state: a.state || "",
  ship_add_country: a.country || "",
  ship_add_postal_code: String(a.postalCode ?? ""),
  is_primary: a.primary === "1",
});

router.post("/app-view-profile", async (req, res) => {
  try {
    const { user_id } = req.body;

    const language = normalizeLang(
      req.body?.lang ||
      req.body?.language ||
      req.query?.lang ||
      req.headers["accept-language"],
    );

    if (!user_id) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    // string ids like "71" are converted to a number here
    const userId = Number(user_id);

    if (!Number.isInteger(userId)) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        address: true,
        kyc: true,
        bank: true,
        nominee: true,
        billingAddress: true,
        // CHANGED: ordered, primary address first
        shippingAddresses: {
          orderBy: [{ primary: "desc" }, { id: "asc" }],
        },
      },
    });

    if (!user) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Profile not found.",
        maintenance: false,
      });
    }

    const value = (obj, ...keys) => {
      if (!obj) return "";
      for (const key of keys) {
        if (obj[key] !== undefined && obj[key] !== null) {
          return obj[key];
        }
      }
      return "";
    };

    const fmtDateTime = (d) =>
      d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";

    const profile = user.profile || {};
    const address = user.address || {};
    const kyc = user.kyc || {};
    const bank = user.bank || {};
    const nominee = user.nominee || {};
    const billing = user.billingAddress || {};
    const ship = user.shippingAddresses?.[0];

    const bankFilled =
      String(value(bank, "bankAccountNumber")).trim() !== "" &&
      String(value(bank, "bankIfscCode")).trim() !== "" &&
      String(value(bank, "bankAcountHolderName", "bankAccountHolderName")).trim() !== "";

    const bankIsVerified =
      bankFilled ||
      String(value(bank, "bankVerified")) === "1" ||
      String(value(bank, "bankVerificationStatus")).toLowerCase() === "verified";

    let walletBalances = {};
    if (user.walletBalances) {
      try {
        walletBalances =
          typeof user.walletBalances === "string"
            ? JSON.parse(user.walletBalances)
            : user.walletBalances;
      } catch (e) {
        walletBalances = {};
      }
    }

    const [totals, userGoldOrder, userSilverOrder] = await Promise.all([
      getWalletTotals(prisma, userId),
      prisma.digigoldOrder.findFirst({
        where: {
          userId,
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
      prisma.digigoldOrder.findFirst({
        where: {
          userId,
          metalType: { in: ["silver", "SILVER"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
    ]);

    let totalSaveGold = totals.gold.grams;
    let totalSaveSilver = totals.silver.grams;

    const userGoldCarat = userGoldOrder?.caratType || "24K";
    const userSilverCarat = userSilverOrder?.caratType || "PureSilver";

    let currentGoldValue = 0;
    let currentSilverValue = 0;
    let baseGoldRate = 0;
    let baseSilverRate = 0;
    let effectiveGoldRate = 0;
    let effectiveSilverRate = 0;

    try {
      const rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });

      baseGoldRate = rates.gold["24K"];
      baseSilverRate = rates.silver;

      effectiveGoldRate = rates.gold[userGoldCarat] ?? baseGoldRate;
      effectiveSilverRate =
        userSilverCarat === "Sterling" ? rates.sterlingSilver : rates.silver;

      // include cash-only bonus as grams (same 24K / pure rate as /app-get-transactions)
      totalSaveGold = addBonusCash(totals.gold, baseGoldRate);
      totalSaveSilver = addBonusCash(totals.silver, baseSilverRate);

      currentGoldValue = parseFloat((totalSaveGold * effectiveGoldRate).toFixed(2));
      currentSilverValue = parseFloat((totalSaveSilver * effectiveSilverRate).toFixed(2));
    } catch (e) {
      console.warn("Rate fetch failed:", e.message);
    }
    const kycVerifiedFlag = String(value(kyc, "kycVerified")) === "1" ? "1" : "0";
    const userData = {
      id: String(user.id),

      customer_id: user.customerId || "",
      customer_series: String(user.customerSeries || ""),

      full_name: user.fullName || "",
      guardian_name: user.guardianName || "",

      loginUserType: user.loginUserType || "",

      user_name: user.userName || "",
      last_name: user.lastName || "",

      about_us: user.aboutUs || "",
      group: user.group || "",

      email: user.email || "",

      mpin_status: user.mpinStatus || "",

      status: user.status || "",
      is_verified: user.isVerified || "",

      created: fmtDateTime(user.created),
      modified: fmtDateTime(user.modified),
      last_login_date: fmtDateTime(user.lastLoginDate),
      last_logout_date: fmtDateTime(user.lastLogoutDate),

      last_login_ip: user.lastLoginIp || "",

      thumbnail: user.profilePicture || "",

      birthday: (() => {
        const raw = value(profile, "birthday", "dob", "dateOfBirth");
        if (!raw) return "";
        const d = new Date(raw);
        if (isNaN(d.getTime())) return raw;
        const dd = String(d.getDate()).padStart(2, "0"); 
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const yyyy = d.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      })(),

      anniversary_date: (() => {
        const raw = value(profile, "anniversary");
        if (!raw) return "";
        const d = new Date(raw);
        if (isNaN(d.getTime())) return raw;
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const yyyy = d.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      })(),

      about: value(profile, "about"),
      age: value(profile, "age"),
      gender: value(profile, "gender"),
      nominee_dob: value(nominee, "nomineeDob"),
      nominee_marital_status: value(nominee, "nomineeMaritalStatus"),
      occupation: value(profile, "occupation"),
      annual_income: value(profile, "annualIncome"),
      source_of_income: value(profile, "sourceOfIncome"),
      monthly_income: value(profile, "monthlyIncome"),
      company_name: value(profile, "companyName"),
      work_experience: value(profile, "workExperience"),


      address: value(address, "address", "streetAddress"),
      locality: value(address, "locality"),
      city: value(address, "city"),
      district: value(address, "district"),
      division: value(address, "division"),
      area: value(address, "area"),
      landmark: value(address, "landmark"),
      state: value(address, "state"),
      country: value(address, "country"),
      postal_code: value(address, "postalCode", "postal_code"),

      phone_code: user.phoneCode || "",
      phone_number: (() => {
        const code = String(user.phoneCode || "").replace(/\D/g, "");
        const num = String(user.phoneNumber || "").replace(/\D/g, "");
        if (!num) return "";
        // don't add the code twice if it's already stored with the number
        if (code && num.length > 10 && num.startsWith(code)) return `+${num}`;
        return code ? `+${code} ${num}` : num;
      })(),
      whatsapp_number: user.whatsappNumber || "",

      otp: user.otp || "",
      verify_code: user.verifyCode || "",
      phone_verification_code: user.phoneVerificationCode
        ? String(user.phoneVerificationCode)
        : "",

      salesperson_id:
        user.salespersonId !== null && user.salespersonId !== undefined
          ? String(user.salespersonId)
          : "",

      referral_key: user.referralKey || "",
      refer_by: user.referBy ? String(user.referBy) : "",
      reg_referral_levels: user.regReferralLevels || "",
      save_referral_levels: user.saveReferralLevels || "",
      chit_referral_levels: user.chitReferralLevels || "",
      buy_referral_levels: user.buyReferralLevels || "",

      aadhar_number: value(kyc, "aadharNumber", "aadhaarNumber"),
      pan_number: value(kyc, "panNumber"),

      aadhar_number_front_photo:
        getImageUrl(
          value(kyc, "aadharNumberFrontPhoto", "aadhaarNumberFrontPhoto"),
        ) || "",
      aadhar_number_back_photo:
        getImageUrl(
          value(kyc, "aadharNumberBackPhoto", "aadhaarNumberBackPhoto"),
        ) || "",
      pan_number_front_photo:
        getImageUrl(value(kyc, "panNumberFrontPhoto")) || "",
      pan_number_back_photo:
        getImageUrl(value(kyc, "panNumberBackPhoto")) || "",

      kyc_verified: value(kyc, "kycVerified"),
      kyc_type: value(kyc, "kycType"),
      kyc_status: value(kyc, "kycStatus"),
      kyc_completed: value(kyc, "kycCompleted"),
      kyc_verified_date: value(kyc, "kycVerifiedDate"),
      aadhar_verified:
        kycVerifiedFlag === "1" ? "1" : String(value(kyc, "aadharVerified") || "0"),
      pan_verified:
        kycVerifiedFlag === "1" ? "1" : String(value(kyc, "panVerified") || "0"),

      bank_acount_holder_name: value(
        bank,
        "bankAcountHolderName",
        "bankAccountHolderName",
      ),
      bank_name: value(bank, "bankName"),
      bank_ifsc_code: value(bank, "bankIfscCode"),
      bank_branch: value(bank, "bankBranch"),
      bank_account_number: value(bank, "bankAccountNumber"),
      confirm_bank_account_number: value(bank, "confirmBankAccountNumber"),
      bank_upi_id: value(bank, "bankUpiId"),
      bank_verification_status: value(bank, "bankVerificationStatus"),
      bank_document: value(bank, "bankDocument"),

      nominee_name: value(nominee, "nomineeName"),
      nominee_gender: value(nominee, "nomineeGender"),
      nominee_relationship: value(nominee, "nomineeRelationship"),
      nominee_dob: value(nominee, "nomineeDob"),
      nominee_id_proof_type: value(nominee, "nomineeIdProofType"),
      nominee_id_proof_number: value(nominee, "nomineeIdProofNumber"),
      nominee_mobile_number: value(nominee, "nomineeMobileNumber"),
      nominee_email: value(nominee, "nomineeEmail"),
      nominee_bank_acount_holder_name: value(
        nominee,
        "nomineeBankAcountHolderName",
        "nomineeBankAccountHolderName",
      ),
      nominee_bank_name: value(nominee, "nomineeBankName"),
      nominee_bank_ifsc_code: value(nominee, "nomineeBankIfscCode"),
      nominee_bank_account_number: value(nominee, "nomineeBankAccountNumber"),
      nominee_bank_upi_id: value(nominee, "nomineeBankUpiId"),
      nominee_address: value(nominee, "nomineeAddress"),
      nominee_district: value(nominee, "nomineeDistrict"),
      nominee_state: value(nominee, "nomineeState"),
      nominee_country: value(nominee, "nomineeCountry"),
      nominee_division: value(nominee, "nomineeDivision"),
      nominee_postal_code: value(nominee, "nomineePostalCode"),
      nominee_locality: value(nominee, "nomineeLocality"),
      nominee_city: value(nominee, "nomineeCity"),
      nominee_landmark: value(nominee, "nomineeLandmark"),
      nominee_photo: fileUrl(value(nominee, "nomineePhoto")),
      nominee_aadhar_card_front: fileUrl(value(nominee, "nomineeAadharCardFront")),
      nominee_aadhar_card_back: fileUrl(value(nominee, "nomineeAadharCardBack")),
      nominee_pan_card_front: fileUrl(value(nominee, "nomineePanCardFront")),
      nominee_pan_card_back: fileUrl(value(nominee, "nomineePanCardBack")),

      ship_add_full_name: value(ship, "shipAddFullName", "fullName"),
      ship_add_company_name: value(ship, "shipAddCompanyName", "companyName"),
      ship_add_street_address: value(
        ship,
        "address1",
        "shipAddStreetAddress",
        "streetAddress",
        "address",
      ),
      ship_add_locality: value(ship, "address2", "shipAddLocality", "locality"),
      ship_add_city: value(ship, "shipAddCity", "city"),
      ship_add_district: value(ship, "shipAddDistrict", "district"),
      ship_add_division: value(ship, "shipAddDivision", "division"),
      ship_add_state: value(ship, "shipAddState", "state"),
      ship_add_country: value(ship, "shipAddCountry", "country"),
      ship_add_postal_code: String(
        value(ship, "shipAddPostalCode", "postalCode") || "",
      ),

      bill_add_gst: value(billing, "billAddGst", "gst"),
      bill_add_full_name: value(billing, "billAddFullName", "fullName"),
      bill_add_company_name: value(
        billing,
        "billAddCompanyName",
        "companyName",
      ),
      bill_add_street_address: value(
        billing,
        "billAddStreetAddress",
        "streetAddress",
        "address",
      ),
      bill_add_district: value(billing, "billAddDistrict", "district"),
      bill_add_division: value(billing, "billAddDivision", "division"),
      bill_add_locality: value(billing, "billAddLocality", "locality"),
      bill_add_city: value(billing, "billAddCity", "city"),
      bill_add_state: value(billing, "billAddState", "state"),
      bill_add_country: value(billing, "billAddCountry", "country"),
      bill_add_postal_code: value(billing, "billAddPostalCode", "postalCode"),
      bill_gstin_number: value(
        billing,
        "billGstinNumber",
        "gstinNumber",
        "gstin",
      ),

      fcm_token: user.fcmToken || "",
      wallet_balances: user.walletBalances || "",

      notify_gold_rate_flag: "0",
      notify_whatsapp_pdf_flag: "0",
      notify_whatsapp_flag: "",
      notify_whatsapp_image_flag: "",
      notify_flag: "",
      user_notification_count: "0",

      profile_updated: String(value(profile, "profileUpdated") || "0"),
      address_updated: String(value(address, "addressUpdated") || "0"),
      bank_updated: String(value(bank, "bankUpdated") || "0"),
      nominee_updated: String(value(nominee, "nomineeUpdated") || "0"),
      kyc_updated: String(value(kyc, "kycUpdated") || "0"),

      redeem_by_weight: "1",
      redeem_by_cash: "1",
      redeem_by_shop: "1",
      redeem_by_products: "1",

      app_version: user.appVersion || "",
      commision: user.commision || "",

      nominee_area: value(nominee, "nomineeArea"),

      emergency_contact_name: "",
      emergency_contact_relation: "",
      emergency_contact_phone: "",
      emergency_contact_email: "",
      emergency_contact_address: "",

      additional_documents: "",

      is_subadmin:
        user.isSubadmin !== null && user.isSubadmin !== undefined
          ? String(user.isSubadmin)
          : "0",

      created_by:
        user.createdBy !== null && user.createdBy !== undefined
          ? String(user.createdBy)
          : "0",

      total_save_gold: totalSaveGold.toFixed(4),
      total_save_amount: currentGoldValue.toFixed(2),
      total_invested_gold: `₹${Number(totals.gold.invested || 0).toFixed(2)}`,
      total_invested_silver: `₹${Number(totals.silver.invested || 0).toFixed(2)}`,
      total_save_silver: totalSaveSilver.toFixed(4),
      total_save_silver_amount: currentSilverValue.toFixed(2),

      current_gold_value: `₹${currentGoldValue.toFixed(2)}`,
      current_silver_value: `₹${currentSilverValue.toFixed(2)}`,

      current_gold_rate: String(baseGoldRate),
      current_silver_rate: String(baseSilverRate),
      current_gold_carat: userGoldCarat,
      current_silver_carat: userSilverCarat,
      current_effective_gold_rate: String(Math.round(effectiveGoldRate)),
      current_effective_silver_rate: String(Math.round(effectiveSilverRate)),

      savings_gold_start_date: String(
        walletBalances.savings_gold_start_date || "",
      ),
      savings_silver_start_date: String(
        walletBalances.savings_silver_start_date || "",
      ),
      savings_gold_type: String(walletBalances.savings_gold_type || ""),
      savings_silver_type: String(walletBalances.savings_silver_type || ""),

      profile_completion_percentage: (() => {
        const sections = [
          {
            weight: 15,
            fields: [
              user.fullName,
              user.email,
              user.phoneNumber,
              value(profile, "gender"),
              value(profile, "birthday", "dob", "dateOfBirth"),
            ],
          },
          {
            weight: 15,
            fields: [
              value(profile, "occupation"),
              value(profile, "annualIncome"),
              value(profile, "sourceOfIncome"),
            ],
          },
          {
            weight: 15,
            fields: [
              value(address, "address", "streetAddress"),
              value(address, "city"),
              value(address, "state"),
              value(address, "country"),
              value(address, "postalCode", "postal_code"),
            ],
          },
          {
            weight: 25,
            fields: [
              value(kyc, "aadharNumber", "aadhaarNumber"),
              value(kyc, "panNumber"),
              value(kyc, "kycStatus") === "verified" ? "verified" : "",
            ],
          },
          {
            weight: 15,
            fields: [
              value(bank, "bankAccountNumber"),
              value(bank, "bankIfscCode"),
              bankIsVerified ? "1" : "",
            ],
          },
          {
            weight: 15,
            fields: [
              value(nominee, "nomineeName"),
              value(nominee, "nomineeRelationship"),
              value(nominee, "nomineeMobileNumber"),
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
      })(),

      mobile_verified: "1",
      email_verified: user.email ? "1" : "0",
      bank_verified: bankIsVerified ? "1" : "0",

      kyc_verification_notify_content: null,

      chit_count: 0,
    };

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Profile data fetched successfully",
      maintenance: false,

      data: {
        language,
        user_data: userData,
        // NEW: all saved shipping addresses in list format
        user_id: String(user.id),
        shipping_addresses: (user.shippingAddresses || []).map(
          serializeProfileShipping,
        ),
        lang_data: buildProfileLangData(language),
      },
    });
  } catch (err) {
    console.error("View Profile Error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post(
  "/app-update-profile-photo",
  requireAppUserAuth,
  upload.single("photo"),
  async (req, res) => {
    try {
      const { device_diagnostics_info = {} } = req.body;
      const id = req.amigoUsers.id;

      // Check whether photo was uploaded
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Profile photo is required.",
        });
      }

      // Check user exists
      const user = await prisma.amigoUsers.findUnique({
        where: {
          id: id,
        },
        select: {
          id: true,
          profilePicture: true,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }

      // Generate image URL
      const profilePicture = getImageUrl(req.file.filename);

      // Update profile picture
      const updatedUser = await prisma.amigoUsers.update({
        where: { id: id },
        data: {
          profilePicture: profilePicture,
          modified: new Date(),
        },
        select: {
          id: true,
          profilePicture: true,
        },
      });

      try {
        await createUserActivity({
          activityType: "update_profile_photo",
          userId: user.id,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityError) {
        console.error(
          "Profile photo activity creation failed:",
          activityError.message,
        );
      }

      return res.status(200).json({
        success: true,
        message: "Profile photo updated successfully.",
        data: {
          ...updatedUser,
          id: String(updatedUser.id),
        },
      });
    } catch (err) {
      console.error("Update profile photo error:", err);

      return res.status(500).json({
        success: false,
        message: "Failed to update profile photo.",
      });
    }
  },
);

router.post("/app-send-change-mobile-otp", async (req, res) => {
  try {
    const { user_id, phone_number, phone_code = "91", device_diagnostics_info = {} } = req.body;

    // ----------------------------------------
    // 1. Validate User ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "User ID is required.",
        maintenance: false,
      });
    }

    const userId = Number(user_id);

    if (!Number.isInteger(userId)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid user ID.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Validate Phone Number
    // ----------------------------------------

    if (!phone_number) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Phone number is required.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 3. Normalize Phone Number & Phone Code
    // ----------------------------------------

    const cleanMobile = normalizeMobile(phone_number);
    const cleanPhoneCode = String(phone_code).replace(/\D/g, "") || "91";

    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid phone number.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 4. Find Current User  (CHANGED: phoneCode added to select)
    // ----------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        phoneNumber: true,
        phoneCode: true,
        status: true,
      },
    });

    if (!user) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "User not found.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 5. Check Account Status
    // ----------------------------------------

    if (String(user.status) !== "1") {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Account is disabled.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 6. Check Same Number  (CHANGED: compares the phone code too)
    // ----------------------------------------

    // Old rows may have no phoneCode saved, so treat empty as "91"
    const userPhoneCode = String(user.phoneCode || "91").replace(/\D/g, "");

    if (
      user.phoneNumber &&
      String(user.phoneNumber) === String(cleanMobile) &&
      userPhoneCode === cleanPhoneCode
    ) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "This mobile number is already associated with your account.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 7. Check Number Already Registered  (CHANGED: phone code in the check)
    // ----------------------------------------

    // Old rows may have a null or empty phoneCode, which means 91
    const codeMatch =
      cleanPhoneCode === "91"
        ? [{ phoneCode: "91" }, { phoneCode: null }, { phoneCode: "" }]
        : [{ phoneCode: cleanPhoneCode }];

    const existingMobile = await prisma.amigoUsers.findFirst({
      where: {
        phoneNumber: cleanMobile,
        id: { not: userId },
        OR: codeMatch,
      },
      select: { id: true },
    });

    if (existingMobile) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "This mobile number is already registered.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 8. Generate OTP
    // ----------------------------------------

    const otpResult = await sendNotification({
      message_type: "otp",
      otp_type: "change_number",   
      userId,
      mobileNumber: cleanMobile,
      phoneCode: cleanPhoneCode,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    if (!otpResult?.success) {
      return res.status(otpResult?.statusCode || 200).json({
        status: false,
        success: false,
        message: otpResult?.message || "Failed to send OTP.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 9. (REMOVED) The old "Update Phone Code in DB" step is deleted.
    //    The new phone code is saved in the verify route, together with
    //    the new number, only after the OTP is verified.
    // ----------------------------------------

    console.log(
      `[CHANGE MOBILE OTP] User: ${userId} | Phone: +${cleanPhoneCode} ${cleanMobile}`,
    );

    // ----------------------------------------
    // 10. Success  (CHANGED: OTP is no longer returned, except in development)
    // ----------------------------------------

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "OTP sent successfully",
      maintenance: false,
      data: {
        phone_code: cleanPhoneCode,
        ...(process.env.NODE_ENV === "development" && { otp: otpResult.otp }),
      },
    });
  } catch (err) {
    console.error("Send change mobile OTP error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to send OTP.",
      maintenance: false,
    });
  }
});


router.post("/app-update-profile-info", async (req, res) => {
  try {
    // const { user_id, phone_number, email, status } = req.body;
    const {
      user_id,
      phone_number,
      email,
      status,
      anniversary_date,   // add
      full_name,
      birthday,
      gender,
      age,
      marital_status,
    } = req.body;

    const formatDate = (date) => {
      if (!date) return "";

      const d = new Date(date);

      if (isNaN(d.getTime())) return "";

      return d.toISOString();
    };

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

    if (!Number.isInteger(userId)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Validate OTP Verification
    // ----------------------------------------

    // if (status !== "OTP-VERIFIED") {
    //   return res.status(400).json({
    //     status: false,
    //     success: false,
    //     message: "OTP verification is required",
    //     maintenance: false,
    //   });
    // }


    const hasPhone =
      phone_number != null && String(phone_number).trim() !== "";

    const hasEmail =
      email != null && String(email).trim() !== "";

    const hasProfileFields =
      full_name != null ||
      birthday != null ||
      anniversary_date != null ||   // add
      gender != null ||
      age != null ||
      marital_status != null;

    if ((hasPhone || hasEmail) && status !== "OTP-VERIFIED") {
      return res.status(400).json({
        status: false,
        success: false,
        message: "OTP verification is required",
        maintenance: false,
      });
    }

    if (!hasPhone && !hasEmail && !hasProfileFields) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "No profile information provided",
        maintenance: false,
      });
    }

    // Declare these variables because later code uses them
    let cleanMobile = null;
    let cleanEmail = null;

    if (hasPhone) {
      cleanMobile = normalizeMobile(phone_number);

      if (!/^\d{10}$/.test(cleanMobile)) {
        return res.status(400).json({
          status: false,
          success: false,
          message: "Invalid phone number",
          maintenance: false,
        });
      }
    }

    if (hasEmail) {
      cleanEmail = String(email).trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          status: false,
          success: false,
          message: "Invalid email address",
          maintenance: false,
        });
      }
    }

    // ----------------------------------------
    // 3. Check Email / Phone
    // ----------------------------------------

    // const hasPhone =
    //   phone_number !== undefined &&
    //   phone_number !== null &&
    //   String(phone_number).trim() !== "";

    // const hasEmail =
    //   email !== undefined && email !== null && String(email).trim() !== "";

    // if (!hasPhone && !hasEmail) {
    //   return res.status(400).json({
    //     status: false,
    //     success: false,
    //     message: "Phone number or email is required",
    //     maintenance: false,
    //   });
    // }

    // // ----------------------------------------
    // // 4. Clean Values
    // // ----------------------------------------

    // let cleanMobile = null;
    // let cleanEmail = null;

    // if (hasPhone) {
    //   cleanMobile = normalizeMobile(phone_number);

    //   if (!/^\d{10}$/.test(cleanMobile)) {
    //     return res.status(400).json({
    //       status: false,
    //       success: false,
    //       message: "Invalid phone number",
    //       maintenance: false,
    //     });
    //   }
    // }

    if (hasEmail) {
      cleanEmail = String(email).trim().toLowerCase();

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({
          status: false,
          success: false,
          message: "Invalid email address",
          maintenance: false,
        });
      }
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
      return res.status(200).json({
        status: false,
        success: false,
        message: "User not found",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 6. Check Account
    // ----------------------------------------

    if (String(user.status) !== "1") {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 7. Check Phone Already Used
    // ----------------------------------------

    if (cleanMobile) {
      const existingMobile = await prisma.amigoUsers.findFirst({
        where: {
          phoneNumber: cleanMobile,
          NOT: {
            id: userId,
          },
        },
        select: {
          id: true,
        },
      });

      if (existingMobile) {
        return res.status(200).json({
          status: false,
          success: false,
          message: "This mobile number is already registered",
          maintenance: false,
        });
      }
    }

    // ----------------------------------------
    // 8. Check Email Already Used
    // ----------------------------------------

    if (cleanEmail) {
      const existingEmail = await prisma.amigoUsers.findFirst({
        where: {
          email: cleanEmail,
          NOT: {
            id: userId,
          },
        },
        select: {
          id: true,
        },
      });

      if (existingEmail) {
        return res.status(200).json({
          status: false,
          success: false,
          message: "This email is already registered",
          maintenance: false,
        });
      }
    }

    // ----------------------------------------
    // 9. Build Update Data
    // ----------------------------------------

    // const updateData = {
    //   modified: new Date(),
    // };

    // if (cleanMobile) {
    //   updateData.phoneNumber = cleanMobile;
    //   updateData.isVerified = "1";
    // }

    // if (cleanEmail) {
    //   updateData.email = cleanEmail;
    // }

    // console.log("Profile update data:", updateData);

    // // ----------------------------------------
    // // 10. Update User
    // // ----------------------------------------

    // await prisma.amigoUsers.update({
    //   where: {
    //     id: userId,
    //   },
    //   data: updateData,
    // });

    const updateData = {
      modified: new Date(),
    };

    // AFTER
    if (full_name != null && String(full_name).trim() !== "") {
      updateData.fullName = String(full_name)
        .trim()
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }


    if (cleanMobile) {
      updateData.phoneNumber = cleanMobile;
      updateData.isVerified = "1";
    }

    if (cleanEmail) {
      updateData.email = cleanEmail;
    }

    const profileData = {};

    if (birthday !== undefined) {
      profileData.birthday = birthday || null;
    }
    if (anniversary_date !== undefined) {
      profileData.anniversary = anniversary_date || null;
    }

    if (gender !== undefined) {
      profileData.gender = gender?.trim() || null;
    }

    if (age !== undefined) {
      profileData.age =
        age === null || age === "" ? null : String(age);
    }

    if (marital_status !== undefined) {
      profileData.maritalStatus = marital_status?.trim() || null;
    }

    // 10. Save user and profile data
    await prisma.$transaction(async (tx) => {
      if (Object.keys(updateData).length > 1) {
        await tx.amigoUsers.update({
          where: { id: userId },
          data: updateData,
        });
      }

      if (Object.keys(profileData).length > 0) {
        await tx.amigoUserProfile.upsert({
          where: { userId },
          create: {
            userId,
            ...profileData,
            profileUpdated: 1,
          },
          update: {
            ...profileData,
            profileUpdated: 1,
          },
        });
      }
    });


    console.log("USER UPDATED SUCCESSFULLY");

    // ----------------------------------------
    // 10b. Send acknowledgement notification
    // ----------------------------------------

    if (cleanMobile) {
      try {
        await sendNotification({
          message_type: "template",
          purpose: "mobile_number_change_acknowledgement",
          userId,
          mobileNumber: cleanMobile,
          email: user.email || undefined,
          values: {
            NAME: user.fullName || "",
            name: user.fullName || "",
            DATE_TIME: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
            date_time: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
          },
          applicationType: "customer_application",
        });
      } catch (ackErr) {
        console.error("Mobile change acknowledgement failed:", ackErr.message);
      }
    }

    if (cleanEmail) {
      try {
        await sendNotification({
          message_type: "template",
          purpose: "email_change_acknowledgement", // add this template in admin if needed
          userId,
          email: cleanEmail,
          values: {
            NAME: user.fullName || "",
            name: user.fullName || "",
            DATE_TIME: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
            date_time: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
          },
          applicationType: "customer_application",
        });
      } catch (ackErr) {
        console.error("Email change acknowledgement failed:", ackErr.message);
      }
    }

    // ----------------------------------------
    // 11. Get Updated User
    // ----------------------------------------

    const updatedUser = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
      include: {
        kyc: true,
        bank: true,
        nominee: true,
        shippingAddresses: true,
        billingAddress: true,
        profile: true,
      },
    });

    if (!updatedUser) {
      return res.status(404).json({
        status: false,
        success: false,
        message: "Updated profile not found",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 12. Related Data
    // ----------------------------------------

    const kyc = updatedUser.kyc || {};
    const bank = updatedUser.bank || {};
    const nominee = updatedUser.nominee || {};

    const shippingAddress = updatedUser.shippingAddresses?.[0] || {};

    const billingAddress = updatedUser.billingAddress || {};

    // ----------------------------------------
    // 13. Response Data
    // ----------------------------------------

    const userData = {
      id: String(updatedUser.id),
      customer_id: updatedUser.customerId || "",
      customer_series:
        updatedUser.customerSeries != null
          ? String(updatedUser.customerSeries)
          : "",
      loginUserType: updatedUser.loginUserType || "",
      full_name: updatedUser.fullName || "",
      guardian_name: updatedUser.guardianName || "",
      user_name: updatedUser.userName || "",
      last_name: updatedUser.lastName || "",
      about_us: updatedUser.aboutUs || "",
      group: updatedUser.group || "",
      email: updatedUser.email || "",
      password: "",
      mpin_status: updatedUser.mpinStatus || "",
      status: updatedUser.status || "",
      is_verified: updatedUser.isVerified || "",
      created: formatDate(updatedUser.created),
      modified: formatDate(updatedUser.modified),
      last_login_date: formatDate(updatedUser.lastLoginDate),
      last_logout_date: formatDate(updatedUser.lastLogoutDate),
      last_login_ip: updatedUser.lastLoginIp || "",
      thumbnail: updatedUser.profilePicture || "",
      address: "",
      locality: "",
      city: "",
      district: "",
      state: "",
      country: "",
      postal_code: "",
      phone_code: updatedUser.phoneCode || "",
      phone_number: updatedUser.phoneNumber || "",
      whatsapp_number: updatedUser.whatsappNumber || "",
      verify_code: updatedUser.verifyCode || "",
      phone_verification_code:
        updatedUser.phoneVerificationCode != null
          ? String(updatedUser.phoneVerificationCode)
          : "",
      // birthday: "",
      // about: "",
      // age: "",
      // gender: "",
      birthday: updatedUser.profile?.birthday || "",
      anniversary_date: updatedUser.profile?.anniversary || "",
      about: updatedUser.profile?.about || "",
      age: updatedUser.profile?.age || "",
      gender: updatedUser.profile?.gender || "",
      marital_status: updatedUser.profile?.maritalStatus || "",


      referral_key: updatedUser.referralKey || "",
      refer_by: updatedUser.referBy || "",
      aadhar_number: kyc.aadharNumber || "",
      pan_number: kyc.panNumber || "",
      aadhar_number_front_photo: kyc.aadharNumberFrontPhoto || "",
      aadhar_number_back_photo: kyc.aadharNumberBackPhoto || "",
      pan_number_front_photo: kyc.panNumberFrontPhoto || "",
      pan_number_back_photo: kyc.panNumberBackPhoto || "",
      bank_acount_holder_name: bank.bankAcountHolderName || "",
      bank_name: bank.bankName || "",
      bank_ifsc_code: bank.bankIfscCode || "",
      bank_account_number: bank.bankAccountNumber || "",
      bank_upi_id: bank.bankUpiId || "",
      nominee_name: nominee.nomineeName || "",
      nominee_mobile_number: nominee.nomineeMobileNumber || "",
      nominee_email: nominee.nomineeEmail || "",
      nominee_bank_acount_holder_name:
        nominee.nomineeBankAcountHolderName || "",
      nominee_bank_name: nominee.nomineeBankName || "",
      nominee_bank_ifsc_code: nominee.nomineeBankIfscCode || "",
      nominee_bank_account_number: nominee.nomineeBankAccountNumber || "",
      nominee_bank_upi_id: nominee.nomineeBankUpiId || "",
      ship_add_full_name: shippingAddress.fullName || "",
      ship_add_company_name: shippingAddress.companyName || "",
      ship_add_street_address: shippingAddress.address1 || "",
      ship_add_locality: shippingAddress.address2 || "",
      ship_add_city: shippingAddress.city || "",
      ship_add_district: shippingAddress.district || "",
      ship_add_division: shippingAddress.division || "",
      ship_add_state: shippingAddress.state || "",
      ship_add_country: shippingAddress.country || "",
      ship_add_postal_code:
        shippingAddress.postalCode != null ? String(shippingAddress.postalCode) : "",
      bill_add_full_name: billingAddress.billAddFullName || "",
      bill_add_company_name: billingAddress.billAddCompanyName || "",
      bill_add_street_address: billingAddress.billAddStreetAddress || "",
      bill_add_locality: billingAddress.billAddLocality || "",
      bill_add_city: billingAddress.billAddCity || "",
      bill_add_district: billingAddress.billAddDistrict || "",
      bill_add_division: billingAddress.billAddDivision || "",
      bill_add_state: billingAddress.billAddState || "",
      bill_add_country: billingAddress.billAddCountry || "",
      bill_add_postal_code: billingAddress.billAddPostalCode || "",
      bill_gstin_number: billingAddress.billGstinNumber || "",
      bill_add_gst: billingAddress.billAddGst || "",
      fcm_token: updatedUser.fcmToken || "",
      notify_gold_rate_flag: "",
      user_notification_count: "",
      profile_updated: "1",
      address_updated: "1",
      bank_updated: String(bank.bankUpdated || "0"),
      nominee_updated: "1",
      kyc_updated: "1",
    };

    // ----------------------------------------
    // 14. Success Response
    // ----------------------------------------

    let message = "Profile updated successfully";

    if (cleanEmail && cleanMobile) {
      message = "Email and phone number updated successfully";
    } else if (cleanEmail) {
      message = "Email updated successfully";
    } else if (cleanMobile) {
      message = "Phone number updated successfully";
    }

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message,
      maintenance: false,
      data: [userData],
    });
  } catch (err) {
    console.error("=================================");
    console.error("APP UPDATE PROFILE INFO ERROR:");
    console.error(err);
    console.error("=================================");

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/app-email-otp", requireAppUserAuth, async (req, res) => {
  try {
    const id = req.amigoUsers.id;
    const { email, device_diagnostics_info = {} } = req.body;

    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!cleanEmail) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Email is required.",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Invalid email address.",
      });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id },
      select: { id: true, email: true, status: true },
    });

    if (!user) {
      return res.status(404).json({
        status: false,
        success: false,
        message: "User not found",
      });
    }

    if (String(user.status) !== "1") {
      return res.status(403).json({
        status: false,
        success: false,
        message: "Account is disabled.",
      });
    }

    if (user.email && user.email.toLowerCase() === cleanEmail) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "New email is same as current email.",
      });
    }

    const existingEmail = await prisma.amigoUsers.findFirst({
      where: { email: cleanEmail },
      select: { id: true },
    });

    if (existingEmail && existingEmail.id !== id) {
      return res.status(409).json({
        status: false,
        success: false,
        message: "This email is already registered.",
      });
    }

    const otpResult = await sendNotification({
      message_type: "otp",
      otp_type: "change_email",
      userId: user.id,
      email: cleanEmail,
      applicationType: "customer_application",
      source: device_diagnostics_info,
    });

    if (!otpResult?.success) {
      return res.status(otpResult?.statusCode || 500).json({
        status: false,
        success: false,
        message: otpResult?.message || "Failed to send OTP.",
      });
    }

    console.log(`[CHANGE EMAIL OTP] User: ${id} | Email: ${cleanEmail} | OTP: ${otpResult.otp}`);

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "OTP sent successfully.",
      data: {
        email: cleanEmail,
        otp: otpResult.otp,
        deliveryMethod: otpResult.deliveryMethod,
      },
    });
  } catch (err) {
    console.error("Email OTP error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to send OTP.",
    });
  }
});

router.post("/app-send-change-email-otp", async (req, res) => {
  try {
    const { user_id, email, device_diagnostics_info = {} } = req.body;

    // ----------------------------------------
    // 1. Validate User ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "User ID is required.",
        maintenance: false,
      });
    }

    const cleanId = Number(user_id);

    if (!Number.isInteger(cleanId)) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Invalid user ID.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Validate Email
    // ----------------------------------------

    if (!email) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Email is required.",
        maintenance: false,
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    // ----------------------------------------
    // 3. Find User
    // ----------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: cleanId,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        status: true,
      },
    });

    if (!user) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "User not found.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 4. Check Account Status
    // ----------------------------------------

    if (String(user.status) !== "1") {
      return res.status(200).json({
        status: false,
        success: false,
        message: "Account is disabled.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 5. Check Same Email
    // ----------------------------------------

    if (user.email && String(user.email).trim().toLowerCase() === cleanEmail) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "This email is already associated with your account.",
        maintenance: false,
      });
    }


    const existingEmail = await prisma.amigoUsers.findFirst({
      where: {
        email: cleanEmail,
      },
      select: {
        id: true,
      },
    });

    if (existingEmail && existingEmail.id !== cleanId) {
      return res.status(200).json({
        status: false,
        success: false,
        message: "This email is already registered.",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 7. Send OTP Notification
    // ----------------------------------------

    let notificationResult;

    try {
      notificationResult = await sendNotification({
        message_type: "otp",
        otp_type: "change_email",
        userId: cleanId,
        email: cleanEmail,
        applicationType: "customer_application",
        source: device_diagnostics_info,
      });
    } catch (notificationError) {
      console.error(
        "Change email notification error:",
        notificationError.message,
      );

      return res.status(500).json({
        status: false,
        success: false,
        message: notificationError.message,
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 8. Check Notification Result
    // ----------------------------------------

    if (!notificationResult?.success) {
      return res.status(notificationResult?.statusCode || 500).json({
        status: false,
        success: false,
        message: notificationResult?.message,
        maintenance: false,
      });
    }

    const otp = notificationResult.otp;

    console.log(
      `[CHANGE EMAIL OTP] User: ${cleanId} | Email: ${cleanEmail} | OTP: ${otp}`,
    );

    // ----------------------------------------
    // 9. User Activity
    // ----------------------------------------

    try {
      await createUserActivity({
        activityType: "CHANGE_EMAIL_OTP_SENT",
        userId: cleanId,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      // Activity failure should not fail OTP request
      console.error(
        "Change email activity creation failed:",
        activityError.message,
      );
    }

    // ----------------------------------------
    // 10. Success
    // ----------------------------------------

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "OTP sent successfully.",
      maintenance: false,
      data: {
        otp: otp,
        email: cleanEmail,
      },
    });
  } catch (err) {
    console.error("Send change email OTP error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});



const shipVal = (v) =>
  v === undefined || v === null || String(v).trim() === ""
    ? undefined
    : String(v).trim();

// use in your GET shipping address endpoint too
const serializeShipping = (a) =>
  !a
    ? null
    : {
      ...a,
      id: String(a.id),
      userId: String(a.userId),
      postalCode: String(a.postalCode ?? ""),
      ship_add_full_name: a.fullName || "",
      ship_add_street_address: a.address1 || "",
      ship_add_locality: a.address2 || "",
      ship_add_city: a.city || "",
      ship_add_district: a.district || "",
      ship_add_division: a.division || "",
      ship_add_state: a.state || "",
      ship_add_country: a.country || "",
      ship_add_postal_code: String(a.postalCode ?? ""),
    };

const lookupPincode = async (pin) => {
  try {
    const r = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    const po = j?.[0]?.PostOffice?.[0];
    return po ? { district: po.District || "", division: po.Division || "" } : null;
  } catch {
    return null;
  }
};

// router.post(
//   "/app-update-shipping-address",
//   // requireAppUserAuth,   // TODO: put back before going live
//   async (req, res) => {
//     try {
//       const b = req.body || {};
//       console.log("SHIP BODY:", b, "TOKEN USER:", req.amigoUsers?.id);

//       const device_diagnostics_info = b.device_diagnostics_info || {};

//       // token user first, body user_id as fallback while auth is off
//       const user_id = Number(req.amigoUsers?.id ?? b.user_id ?? b.userId);
//       if (!Number.isInteger(user_id) || user_id <= 0) {
//         return res
//           .status(400)
//           .json({ success: false, message: "User ID is required" });
//       }

//       // accept snake_case and camelCase
//       const pick = (...keys) => {
//         for (const k of keys) {
//           const v = shipVal(b[k]);
//           if (v !== undefined) return v;
//         }
//         return undefined;
//       };

//       const fullName = pick("ship_add_full_name", "shipAddFullName");
//       const company = pick("ship_add_company_name", "shipAddCompanyName");
//       const street = pick("ship_add_street_address", "shipAddStreetAddress");
//       const locality = pick("ship_add_locality", "shipAddLocality");
//       const city = pick("ship_add_city", "shipAddCity");
//       const state = pick("ship_add_state", "shipAddState");
//       const country = pick("ship_add_country", "shipAddCountry");
//       const postal = pick("ship_add_postal_code", "shipAddPostalCode");
//       let district = pick("ship_add_district", "shipAddDistrict", "district");
//       let division = pick("ship_add_division", "shipAddDivision", "division");

//       if (!street || !city || !state || !country || !postal) {
//         return res.status(400).json({
//           success: false,
//           message: "Required fields are missing",
//           missing: Object.entries({ street, city, state, country, postal })
//             .filter(([, v]) => !v)
//             .map(([k]) => k),
//         });
//       }
//       if (!/^\d{4,10}$/.test(postal)) {
//         return res
//           .status(400)
//           .json({ success: false, message: "Invalid postal code" });
//       }

//       const user = await prisma.amigoUsers.findUnique({
//         where: { id: user_id },
//       });
//       if (!user) {
//         return res
//           .status(404)
//           .json({ success: false, message: "User not found" });
//       }

//       // fill district / division from the pincode when the app didn't send them
//       if (
//         (!district || !division) &&
//         String(country).trim().toLowerCase() === "india" &&
//         /^\d{6}$/.test(postal)
//       ) {
//         const pin = await lookupPincode(postal);
//         if (pin) {
//           district = district || pin.district || undefined;
//           division = division || pin.division || undefined;
//         }
//       }

//       const addressData = {
//         fullName: fullName ?? null,
//         companyName: company ?? null,
//         address1: street,
//         address2: locality ?? "",
//         city,
//         state,
//         country,
//         postalCode: Number(postal),
//         district: district ?? null,
//         division: division ?? null,
//         primary: "1",
//       };

//       const existing = await prisma.amigoShippingAddress.findFirst({
//         where: { userId: user_id },
//         orderBy: { id: "desc" },
//       });

//       const saved = existing
//         ? await prisma.amigoShippingAddress.update({
//           where: { id: existing.id },
//           data: addressData,
//         })
//         : await prisma.amigoShippingAddress.create({
//           data: { userId: user_id, ...addressData },
//         });

//       console.log("SHIP SAVED:", saved);

//       try {
//         await createUserActivity({
//           activityType: existing
//             ? "update_shipping_address"
//             : "add_shipping_address",
//           userId: user_id,
//           orderId: null,
//           source: device_diagnostics_info,
//         });
//       } catch (e) {
//         console.error("Shipping address activity failed:", e.message);
//       }

//       return res.status(200).json({
//         success: true,
//         message: existing
//           ? "Shipping address updated successfully"
//           : "Shipping address added successfully",
//         address: serializeShipping(saved),
//       });
//     } catch (err) {
//       console.error("Update shipping address error:", err);
//       return res.status(500).json({
//         success: false,
//         message: "Failed to update shipping address",
//         ...(process.env.NODE_ENV !== "production" && { error: err.message }),
//       });
//     }
//   },
// );



const ALLOWED_TYPES = ["home", "office", "others"];

const serializeShippingList = (a) => ({
  id: String(a.id),
  address_type: a.addressType || "home",
  label: a.nickName || "",
  ship_add_full_name: a.fullName || "",
  ship_add_company_name: a.companyName || "",
  ship_add_street_address: a.address1 || "",
  ship_add_locality: a.address2 || "",
  ship_add_city: a.city || "",
  ship_add_district: a.district || "",
  ship_add_division: a.division || "",
  ship_add_state: a.state || "",
  ship_add_country: a.country || "",
  ship_add_postal_code: String(a.postalCode ?? ""),
  is_primary: a.primary === "1",
});

const getUserAddresses = (userId) =>
  prisma.amigoShippingAddress.findMany({
    where: { userId },
    orderBy: [{ primary: "desc" }, { id: "asc" }],
  });

const resolveUserId = (req) =>
  Number(req.amigoUsers?.id ?? req.body?.user_id ?? req.body?.userId);

// ─────────────────────────────────────────────────────────────
// LIST  ->  { user_id, shipping_addresses: [...] }
// ─────────────────────────────────────────────────────────────
router.post(
  "/app-get-shipping-addresses",
  // requireAppUserAuth,   // TODO: put back before going live
  async (req, res) => {
    try {
      const user_id = resolveUserId(req);
      if (!Number.isInteger(user_id) || user_id <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "User ID is required" });
      }

      const rows = await getUserAddresses(user_id);

      return res.status(200).json({
        user_id: String(user_id),
        shipping_addresses: rows.map(serializeShippingList),
      });
    } catch (err) {
      console.error("Get shipping addresses error:", err);
      return res
        .status(500)
        .json({ success: false, message: "Failed to fetch addresses" });
    }
  },
);

// ─────────────────────────────────────────────────────────────
// ADD / UPDATE
//   no "id" in body  -> creates a new address
//   "id" in body     -> updates that address (must belong to the user)
// ─────────────────────────────────────────────────────────────
router.post(
  "/app-update-shipping-address",
  // requireAppUserAuth,   // TODO: put back before going live
  async (req, res) => {
    try {
      const b = req.body || {};
      console.log("SHIP BODY:", b, "TOKEN USER:", req.amigoUsers?.id);

      const device_diagnostics_info = b.device_diagnostics_info || {};

      const user_id = resolveUserId(req);
      if (!Number.isInteger(user_id) || user_id <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "User ID is required" });
      }

      // accept snake_case and camelCase
      const pick = (...keys) => {
        for (const k of keys) {
          const v = shipVal(b[k]);
          if (v !== undefined) return v;
        }
        return undefined;
      };

      const addressId = Number(b.id ?? b.address_id) || null;

      const fullName = pick("ship_add_full_name", "shipAddFullName");
      const company = pick("ship_add_company_name", "shipAddCompanyName");
      const street = pick("ship_add_street_address", "shipAddStreetAddress");
      const locality = pick("ship_add_locality", "shipAddLocality");
      const city = pick("ship_add_city", "shipAddCity");
      const state = pick("ship_add_state", "shipAddState");
      const country = pick("ship_add_country", "shipAddCountry");
      const postal = pick("ship_add_postal_code", "shipAddPostalCode");
      let district = pick("ship_add_district", "shipAddDistrict", "district");
      let division = pick("ship_add_division", "shipAddDivision", "division");

      const rawType = String(
        pick("address_type", "addressType") || "home",
      ).toLowerCase();
      const addressType = ALLOWED_TYPES.includes(rawType) ? rawType : "home";
      const label = pick("label");
      const makePrimary = ["true", "1", "yes"].includes(
        String(b.is_primary ?? b.isPrimary ?? "").toLowerCase(),
      );

      if (!street || !city || !state || !country || !postal) {
        return res.status(400).json({
          success: false,
          message: "Required fields are missing",
          missing: Object.entries({ street, city, state, country, postal })
            .filter(([, v]) => !v)
            .map(([k]) => k),
        });
      }
      if (!/^\d{4,10}$/.test(postal)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid postal code" });
      }

      const user = await prisma.amigoUsers.findUnique({
        where: { id: user_id },
      });
      if (!user) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }

      // fill district / division from the pincode when the app didn't send them
      if (
        (!district || !division) &&
        String(country).trim().toLowerCase() === "india" &&
        /^\d{6}$/.test(postal)
      ) {
        const pin = await lookupPincode(postal);
        if (pin) {
          district = district || pin.district || undefined;
          division = division || pin.division || undefined;
        }
      }

      const addressData = {
        fullName: fullName ?? null,
        companyName: company ?? null,
        address1: street,
        address2: locality ?? "",
        city,
        state,
        country,
        postalCode: Number(postal),
        district: district ?? null,
        division: division ?? null,
        addressType,
        nickName: label ?? null,
      };

      const existing = addressId
        ? await prisma.amigoShippingAddress.findFirst({
          where: { id: addressId, userId: user_id },
        })
        : null;

      if (addressId && !existing) {
        return res
          .status(404)
          .json({ success: false, message: "Address not found" });
      }

      const count = await prisma.amigoShippingAddress.count({
        where: { userId: user_id },
      });
      // first address is always primary
      const isPrimary = makePrimary || (!existing && count === 0);

      const saved = await prisma.$transaction(async (tx) => {
        if (isPrimary) {
          await tx.amigoShippingAddress.updateMany({
            where: { userId: user_id },
            data: { primary: "0" },
          });
        }

        return existing
          ? tx.amigoShippingAddress.update({
            where: { id: existing.id },
            data: { ...addressData, ...(isPrimary && { primary: "1" }) },
          })
          : tx.amigoShippingAddress.create({
            data: {
              userId: user_id,
              ...addressData,
              primary: isPrimary ? "1" : "0",
            },
          });
      });

      console.log("SHIP SAVED:", saved);

      try {
        await createUserActivity({
          activityType: existing
            ? "update_shipping_address"
            : "add_shipping_address",
          userId: user_id,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (e) {
        console.error("Shipping address activity failed:", e.message);
      }

      const all = await getUserAddresses(user_id);

      const withPrimary = (a) => ({
        ...serializeShippingList(a),
        is_primary: String(a.primary) === "1",
      });

      return res.status(200).json({
        success: true,
        message: existing
          ? "Shipping address updated successfully"
          : "Shipping address added successfully",
        address: withPrimary(saved),
        user_id: String(user_id),
        shipping_addresses: all.map(withPrimary),
      });

    } catch (err) {
      console.error("Update shipping address error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to update shipping address",
        ...(process.env.NODE_ENV !== "production" && { error: err.message }),
      });
    }
  },
);

// ─────────────────────────────────────────────────────────────
// DELETE  (body: { user_id, id })
// ─────────────────────────────────────────────────────────────
router.post(
  "/app-delete-shipping-address",
  // requireAppUserAuth,   // TODO: put back before going live
  async (req, res) => {
    try {
      const user_id = resolveUserId(req);
      const id = Number(req.body?.id);
      if (!Number.isInteger(user_id) || user_id <= 0 || !id) {
        return res
          .status(400)
          .json({ success: false, message: "user_id and id are required" });
      }

      const addr = await prisma.amigoShippingAddress.findFirst({
        where: { id, userId: user_id },
      });
      if (!addr) {
        return res
          .status(404)
          .json({ success: false, message: "Address not found" });
      }

      await prisma.amigoShippingAddress.delete({ where: { id } });

      // if the primary was deleted, promote the oldest remaining address
      if (addr.primary === "1") {
        const next = await prisma.amigoShippingAddress.findFirst({
          where: { userId: user_id },
          orderBy: { id: "asc" },
        });
        if (next) {
          await prisma.amigoShippingAddress.update({
            where: { id: next.id },
            data: { primary: "1" },
          });
        }
      }

      const all = await getUserAddresses(user_id);

      return res.status(200).json({
        success: true,
        message: "Address deleted",
        user_id: String(user_id),
        shipping_addresses: all.map(serializeShippingList),
      });
    } catch (err) {
      console.error("Delete shipping address error:", err);
      return res
        .status(500)
        .json({ success: false, message: "Failed to delete address" });
    }
  },
);

const truthy = (v) =>
  v === true || ["true", "1", "yes"].includes(String(v).toLowerCase());

const cut = (v, max) => String(v ?? "").trim().slice(0, max);

const shippingToBilling = (s) => ({
  billAddPostalCode: cut(s.postalCode, 35),
  billAddCountry: s.country || null,
  billAddState: s.state || null,
  billAddCity: s.city || null,
  billAddDistrict: cut(s.district || s.city, 30),   // "" if empty, never null
  billAddDivision: cut(s.division || "", 30),
  billAddLocality: s.address2 || null,
  billAddStreetAddress: s.address1 || null,
  billAddFullName: s.fullName || null,
});

router.post(
  "/app-update-billing-address",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        bill_add_postal_code,
        bill_add_country,
        bill_add_state,
        bill_add_district,
        bill_add_division,
        bill_add_street_address,
        bill_add_company_name,
        bill_add_gst,
        device_diagnostics_info = {},
      } = req.body;

      const reply = (success, message, extra = {}) =>
        res.status(200).json({ status: true, success, message, maintenance: false, ...extra });

      if (!user_id) return reply(false, "User ID is required");

      const user = await prisma.amigoUsers.findUnique({
        where: { id: Number(user_id) },
      });
      if (!user) return reply(false, "User not found");

      // ── Resolve address: from shipping, or from the body ──
      let src = {
        billAddPostalCode: bill_add_postal_code ? cut(bill_add_postal_code, 35) : "",
        billAddCountry: bill_add_country || null,
        billAddState: bill_add_state || null,
        billAddCity: req.body.bill_add_city || null,
        billAddDistrict: cut(bill_add_district, 30) ?? "",
        billAddDivision: cut(bill_add_division, 30) ?? "",
        billAddLocality: req.body.bill_add_locality || null,
        billAddStreetAddress: bill_add_street_address || null,
        billAddFullName: req.body.bill_add_full_name || null,
      };

      if (
        truthy(req.body.same_as_shipping) ||
        truthy(req.body.billing_same_as_shipping)
      ) {
        const ship = await prisma.amigoShippingAddress.findFirst({
          where: { userId: Number(user_id) },
        });
        if (!ship) return reply(false, "Please save your shipping address first");
        src = shippingToBilling(ship);
      }

      if (!src.billAddPostalCode || !src.billAddCountry || !src.billAddState)
        return reply(false, "Pincode, Country and State are required");

      const formatBillingAddress = (addr) => ({
        ...addr,
        id: String(addr.id),
        userId: String(addr.userId),
        bill_add_district: addr.billAddDistrict || "",
        bill_add_division: addr.billAddDivision || "",
      });

      const addressData = {
        ...src,
        billAddCompanyName: bill_add_company_name || null,
        billAddGst: bill_add_gst || null,
        billGstinNumber: cut(req.body.bill_gstin_number || bill_add_gst, 30),
      };

      const existingAddress = await prisma.amigoUserBillingAddress.findUnique({
        where: { userId: Number(user_id) },
      });

      const saved = existingAddress
        ? await prisma.amigoUserBillingAddress.update({
          where: { userId: Number(user_id) },
          data: addressData,
        })
        : await prisma.amigoUserBillingAddress.create({
          data: { ...addressData, user: { connect: { id: Number(user_id) } } },
        });

      try {
        await createUserActivity({
          activityType: existingAddress ? "update_billing_address" : "add_billing_address",
          userId: Number(user_id),
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityError) {
        console.error("Billing address activity creation failed:", activityError.message);
      }

      return reply(
        true,
        existingAddress
          ? "Billing address updated successfully"
          : "Billing address saved successfully",
        { data: [formatBillingAddress(saved)] },
      );
    } catch (err) {
      console.error("Update billing address error:", err);
      return res.status(500).json({
        status: false,
        success: false,
        message: err.message,
        maintenance: false,
      });
    }
  },
);

const NOMINEE_FILE_FIELDS = {
  nominee_photo: "nomineePhoto",
  nominee_aadhar_card_front: "nomineeAadharCardFront",
  nominee_aadhar_card_back: "nomineeAadharCardBack",
  nominee_pan_card_front: "nomineePanCardFront",
  nominee_pan_card_back: "nomineePanCardBack",
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

const fileUrl = (name) => {
  if (!name) return "";
  const s = String(name).trim();
  if (s.startsWith("http")) return s;
  const base = (process.env.BASE_URL || "").replace(/\/+$/, "");
  return `${base}/api/uploads/${s.replace(/^\/+/, "")}`;
};

const serializeNominee = (n) => {
  if (!n) return null;
  const out = { ...n };
  for (const col of Object.values(NOMINEE_FILE_FIELDS)) {
    out[col] = fileUrl(n[col]);
  }
  return out;
};


const removeUploaded = (files) => {
  Object.values(files || {})
    .flat()
    .forEach((f) => {
      if (f?.path) fs.unlink(f.path, () => { });
    });
};


router.post(
  "/app-update-nominee-details",
  requireAppUserAuth,
  upload.fields(
    Object.keys(NOMINEE_FILE_FIELDS).map((name) => ({ name, maxCount: 1 })),
  ),
  async (req, res) => {
    const reply = (success, message, extra = {}) =>
      res.status(200).json({
        status: true,
        success,
        message,
        maintenance: false,
        ...extra,
      });

    // reject + delete any files already saved by multer
    const fail = (message) => {
      removeUploaded(req.files);
      return reply(false, message);
    };

    try {
      const { device_diagnostics_info = {} } = req.body;
      const b = req.body;

      const userId = Number(req.amigoUsers?.id);
      if (!Number.isInteger(userId)) return fail("Unauthorized");

      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!user) return fail("User not found");

      const sent = (v) =>
        v !== undefined && v !== null && String(v).trim() !== "";
      const val = (v) => (sent(v) ? String(v).trim() : "");

      const existingNominee = await prisma.amigoUserNominee.findFirst({
        where: { userId },
      });

      // ---------------- VALIDATION ----------------
      const name = val(b.nominee_name);
      const mobile = sent(b.nominee_mobile_number)
        ? normalizeMobile(b.nominee_mobile_number)
        : "";
      const email = val(b.nominee_email).toLowerCase();
      const ifsc = val(b.nominee_bank_ifsc_code).toUpperCase();
      const acc = val(b.nominee_bank_account_number);
      const postal = val(b.nominee_postal_code);
      const country = val(b.nominee_country).toLowerCase();
      const nomineeDob = val(b.nominee_dob);
      const nomineeMaritalStatus = val(b.nominee_marital_status);

      // required on first save
      if (!existingNominee) {
        if (!name) return fail("Nominee name is required");
        if (!mobile) return fail("Nominee mobile number is required");
        if (!val(b.nominee_relationship))
          return fail("Nominee relationship is required");
      }

      if (sent(b.nominee_name)) {
        if (name.length < 2 || name.length > 100)
          return fail("Nominee name must be 2-100 characters");
        if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(name))
          return fail("Nominee name can contain only letters");
      }

      if (sent(b.nominee_mobile_number) && !isValidMobile(mobile))
        return fail("Invalid nominee mobile number");

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail("Invalid nominee email");

      if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))
        return fail("Invalid IFSC code");

      if (acc && !/^\d{9,18}$/.test(acc))
        return fail("Account number must be 9-18 digits");

      if (postal && (!country || country === "india") && !/^\d{6}$/.test(postal))
        return fail("Postal code must be 6 digits");

      // files: type + size
      for (const f of Object.values(req.files || {}).flat()) {
        if (!ALLOWED_MIME.includes(f.mimetype))
          return fail("Only JPG, PNG or WEBP images are allowed");
        if (f.size > MAX_FILE_SIZE)
          return fail("Each image must be 5MB or less");
      }

      // ---------------- BUILD DATA ----------------
      const pick = (key, v) => (sent(v) ? { [key]: String(v).trim() } : {});
      const file = (field) => req.files?.[field]?.[0]?.filename;

      const nomineeData = {
        ...pick("nomineeName", name),
        ...pick("nomineeMobileNumber", mobile),
        ...pick("nomineeRelationship", b.nominee_relationship),
        ...pick("nomineeGender", b.nominee_gender),
        ...pick("nomineePostalCode", postal),
        ...pick("nomineeCountry", b.nominee_country),
        ...pick("nomineeState", b.nominee_state),
        ...pick("nomineeDistrict", b.nominee_district),
        ...pick("nomineeDivision", b.nominee_division),
        ...pick("nomineeCity", b.nominee_city),
        ...pick("nomineeAddress", b.nominee_address),
        ...pick("nomineeEmail", email),
        ...pick("nomineeBankAcountHolderName", b.nominee_bank_acount_holder_name),
        ...pick("nomineeBankName", b.nominee_bank_name),
        ...pick("nomineeBankIfscCode", ifsc),
        ...pick("nomineeBankAccountNumber", acc),
        ...pick("nomineeBankBranch", b.nominee_bank_branch),
        ...pick("nomineeDob", nomineeDob),
        ...pick("nomineeMaritalStatus", nomineeMaritalStatus),
        ...pick("nomineeIdProofType", b.nominee_id_type),
      };

      for (const [field, col] of Object.entries(NOMINEE_FILE_FIELDS)) {
        const fname = file(field);
        if (fname) nomineeData[col] = fname; // filename only in DB
      }

      if (Object.keys(nomineeData).length === 0)
        return fail("No data to update");

      const saved = existingNominee
        ? await prisma.amigoUserNominee.update({
          where: { id: existingNominee.id },
          data: nomineeData,
        })
        : await prisma.amigoUserNominee.create({
          data: { userId, ...nomineeData },
        });

      // delete old files that were replaced
      if (existingNominee) {
        for (const col of Object.values(NOMINEE_FILE_FIELDS)) {
          const old = existingNominee[col];
          if (nomineeData[col] && old && old !== nomineeData[col] && !String(old).startsWith("http")) {
            const dir = req.files?.[Object.keys(NOMINEE_FILE_FIELDS).find((k) => NOMINEE_FILE_FIELDS[k] === col)]?.[0]?.destination;
            if (dir) fs.unlink(`${dir}/${old}`, () => { });
          }
        }
      }

      try {
        await createUserActivity({
          activityType: existingNominee
            ? "update_nominee_details"
            : "add_nominee_details",
          userId,
          orderId: null,
          source: {
            action: existingNominee
              ? "NOMINEE_DETAILS_UPDATED"
              : "NOMINEE_DETAILS_ADDED",
            nomineeId: saved.id,
            source: device_diagnostics_info,
          },
        });
      } catch (activityError) {
        console.error("Nominee activity failed:", activityError.message);
      }

      return reply(
        true,
        existingNominee
          ? "Nominee details updated successfully"
          : "Nominee data added successfully",
        { address: serializeNominee(saved) },
      );
    } catch (err) {
      console.error("Update nominee detail error:", err);
      removeUploaded(req.files);
      return reply(false, err.message);
    }
  },
);

router.post("/app-deactivate-account", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, device_diagnostics_info = {} } = req.body;

    // ----------------------------------------
    // 1. Validate user ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const userId = Number(user_id);

    if (isNaN(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ----------------------------------------
    // 2. Check user exists
    // ----------------------------------------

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

    // ----------------------------------------
    // 3. Check already deactivated
    // ----------------------------------------

    if (String(user.status) === "2") {
      return res.status(400).json({
        success: false,
        message: "Account is already deactivated",
      });
    }

    // ----------------------------------------
    // 4. Deactivate account
    // ----------------------------------------

    await prisma.amigoUsers.update({
      where: {
        id: userId,
      },
      data: {
        status: "2",
      },
    });

    try {
      const notificationResult = await sendNotification({
        message_type: "template",
        purpose: "ACCOUNT_DEACTIVATED",
        userId: user.id,
        values: {
          NAME: user.fullName || "",
        },
      });

      if (!notificationResult?.success) {
        console.error(
          "Account deactivated notification failed:",
          notificationResult?.message,
        );
      }
    } catch (notificationError) {
      console.error(
        "Account deactivated notification error:",
        notificationError.message,
      );
    }

    try {
      await createUserActivity({
        activityType: "deactivate_account",
        userId: userId,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (activityError) {
      console.error(
        "Deactivate account activity failed:",
        activityError.message,
      );
    }

    // ----------------------------------------
    // 5. Success response
    // ----------------------------------------

    return res.status(200).json({
      status: true,
      success: true,
      message: "Account deactivated successfully",
    });
  } catch (err) {
    console.error("Deactivate account error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate account",
    });
  }
});


router.post(
  "/app-aadhar-kyc-update",
  requireAppUserAuth,
  handleUpload(uploadAadharFiles),
  async (req, res) => {
    try {
      const {
        user_id,
        aadhar_number,
        aadhar_name,
        dob,
        gender,
        postal_code,
        type,
        device_diagnostics_info = {},
      } = req.body;

      const aadharNumberFrontPhoto =
        req.files?.aadhar_number_front_photo?.[0]?.filename || null;
      const aadharNumberBackPhoto =
        req.files?.aadhar_number_back_photo?.[0]?.filename || null;

      if (!user_id) {
        return res
          .status(400)
          .json({ success: false, message: "User ID is required" });
      }

      const cleanUserId = Number(user_id);
      if (isNaN(cleanUserId)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid user ID" });
      }

      if (!aadhar_number) {
        return res
          .status(400)
          .json({ success: false, message: "Aadhaar number is required" });
      }

      const cleanAadharNumber = String(aadhar_number).replace(/\s/g, "");
      if (!/^\d{12}$/.test(cleanAadharNumber)) {
        return res.status(400).json({
          success: false,
          message: "Aadhaar number must be exactly 12 digits",
        });
      }

      if (!aadhar_name) {
        return res
          .status(200)
          .json({ success: false, message: "Aadhaar name is required" });
      }

      const existingUser = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
      });
      if (!existingUser) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }

      const result = await prisma.$transaction(async (tx) => {
        const user = await tx.amigoUsers.findUnique({
          where: { id: cleanUserId },
        });

        const existingKyc = await tx.amigoUserKyc.findUnique({
          where: { userId: cleanUserId },
        });

        let kyc;
        if (existingKyc) {
          kyc = await tx.amigoUserKyc.update({
            where: { userId: cleanUserId },
            data: {
              aadharNumber: cleanAadharNumber,
              aadharNumberFrontPhoto,
              aadharNumberBackPhoto,
              kycType: type || "AADHAAR",
              kycStatus: "pending",
              kycVerified: "0",
              kycCompleted: 1,
              kycUpdated: 1,
              kycVerifiedDate: null,
            },
          });
        } else {
          kyc = await tx.amigoUserKyc.create({
            data: {
              userId: cleanUserId,
              aadharNumber: cleanAadharNumber,
              aadharNumberFrontPhoto,
              aadharNumberBackPhoto,
              kycVerified: "0",
              kycType: type || "AADHAAR",
              kycStatus: "pending",
              kycCompleted: 1,
              kycUpdated: 1,
              kycVerifiedDate: null,
            },
          });
        }

        const existingProfile = await tx.amigoUserProfile.findUnique({
          where: { userId: cleanUserId },
        });

        let profile;
        if (existingProfile) {
          profile = await tx.amigoUserProfile.update({
            where: { userId: cleanUserId },
            data: { birthday: dob || null, gender: gender || null },
          });
        } else {
          profile = await tx.amigoUserProfile.create({
            data: {
              userId: cleanUserId,
              birthday: dob || null,
              gender: gender || null,
            },
          });
        }

        const existingAddress = await tx.amigoUserAddress.findFirst({
          where: { userId: cleanUserId },
        });

        let address;
        if (existingAddress) {
          address = await tx.amigoUserAddress.update({
            where: { id: existingAddress.id },
            data: { postalCode: Number(postal_code) || null },
          });
        } else {
          address = await tx.amigoUserAddress.create({
            data: {
              userId: cleanUserId,
              postalCode: Number(postal_code) || null,
            },
          });
        }

        return { user, kyc, profile, address, existingKyc };
      });


   if (String(result.existingKyc?.kycVerified) === "2") {
  notifyAdminKycForceVerify({
    customerName: result.user.fullName || "Customer",
    kycType: "AADHAAR",
  });
} else {
  notifyAdminKycEvent({
    customerName: result.user.fullName || "Customer",
    kycType: "AADHAAR",
  });
}

      try {
        const notificationResult = await sendNotification({
          message_type: "template",
          purpose: "AADHAAR_KYC_UPDATED",
          userId: result.user.id,
          values: {
            NAME: result.user.fullName || "",
          },
        });

        if (!notificationResult?.success) {
          console.error(
            "Aadhaar KYC notification failed:",
            notificationResult?.message,
          );
        }
      } catch (notificationError) {
        console.error(
          "Aadhaar KYC notification error:",
          notificationError.message,
        );
      }

      try {
        await createUserActivity({
          activityType: "update_aadhar_kyc",
          userId: cleanUserId,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityError) {
        console.error(
          "Aadhaar KYC activity creation failed:",
          activityError.message,
        );
      }



      return res.status(200).json({
        status: true,
        success: true,
        message: "Aadhaar KYC updated successfully",
        data: {
          user_id: result.user.id,
          full_name: result.user.fullName,
          kyc_type: result.kyc.kycType,
          kyc_status: result.kyc.kycStatus,
          kyc_completed: result.kyc.kycCompleted,
          kyc_updated: result.kyc.kycUpdated,
          dob: result.profile.birthday,
          gender: result.profile.gender,
          postal_code: result.address.postalCode,
        },
      });
    } catch (err) {
      console.error("Aadhar KYC update error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to update Aadhaar KYC",
        error: err.message,
        meta: err.meta || null,
      });
    }
  },
);

router.post(
  "/app-pan-kyc-update",
  requireAppUserAuth,
  handleUpload(uploadPanFiles),
  async (req, res) => {
    try {
      const {
        user_id,
        pan_number,
        type,
        device_diagnostics_info = {},
      } = req.body;

      const panNumberFrontPhoto =
        req.files?.pan_number_front_photo?.[0]?.filename || null;
      const panNumberBackPhoto =
        req.files?.pan_number_back_photo?.[0]?.filename || null;

      if (!user_id) {
        return res
          .status(400)
          .json({ success: false, message: "User ID is required" });
      }

      const cleanUserId = Number(user_id);
      if (isNaN(cleanUserId)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid user ID" });
      }

      if (!pan_number) {
        return res
          .status(400)
          .json({ success: false, message: "PAN number is required" });
      }

      const cleanPanNumber = String(pan_number).trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPanNumber)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid PAN number" });
      }

      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
      });
      if (!user) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }

      const existingKyc = await prisma.amigoUserKyc.findUnique({
        where: { userId: cleanUserId },
      });

      if (existingKyc) {
        const updatedKyc = await prisma.amigoUserKyc.update({
          where: { userId: cleanUserId },
          data: {
            panNumber: cleanPanNumber,
            panNumberFrontPhoto,
            panNumberBackPhoto,
            kycType: type || "PAN",
            kycStatus: "pending",
            kycVerified: "0",
            kycCompleted: 1,
            kycUpdated: 1,
            kycVerifiedDate: null,
          },
        });

       if (String(existingKyc?.kycVerified) === "2") {
  notifyAdminKycForceVerify({
    customerName: user.fullName || "Customer",
    kycType: "PAN",
  });
} else {
  notifyAdminKycEvent({
    customerName: user.fullName || "Customer",
    kycType: "PAN",
  });
}

        try {
          const notificationResult = await sendNotification({
            message_type: "template",
            purpose: "PAN_KYC_UPDATED",
            userId: user.id,
            values: {
              NAME: user.fullName || "",
            },
          });

          if (!notificationResult?.success) {
            console.error(
              "PAN KYC notification failed:",
              notificationResult?.message,
            );
          }
        } catch (notificationError) {
          console.error(
            "PAN KYC notification error:",
            notificationError.message,
          );
        }

        try {
          await createUserActivity({
            activityType: "update_pan_kyc",
            userId: cleanUserId,
            orderId: null,
            source: device_diagnostics_info,
          });
        } catch (activityError) {
          console.error(
            "PAN KYC update activity failed:",
            activityError.message,
          );
        }

        return res.status(200).json({
          status: true,
          success: true,
          message: "PAN KYC updated successfully",
          data: {
            user_id: updatedKyc.userId,
            kyc_type: updatedKyc.kycType,
            kyc_status: updatedKyc.kycStatus,
            kyc_completed: updatedKyc.kycCompleted,
            kyc_updated: updatedKyc.kycUpdated,
          },
        });
      }

      const newKyc = await prisma.amigoUserKyc.create({
        data: {
          userId: cleanUserId,
          panNumber: cleanPanNumber,
          panNumberFrontPhoto,
          panNumberBackPhoto,
          kycVerified: "0",
          kycType: type || "PAN",
          kycStatus: "pending",
          kycCompleted: 1,
          kycUpdated: 1,
          kycVerifiedDate: null,
        },
      });

      notifyAdminKycEvent({
        customerName: user.fullName || "Customer",
        userId: user.id,
        kycType: "PAN",
      });

      try {
        const notificationResult = await sendNotification({
          message_type: "template",
          purpose: "PAN_KYC_UPDATED",
          userId: user.id,
          values: {
            NAME: user.fullName || "",
          },
        });

        if (!notificationResult?.success) {
          console.error(
            "PAN KYC notification failed:",
            notificationResult?.message,
          );
        }
      } catch (notificationError) {
        console.error("PAN KYC notification error:", notificationError.message);
      }

      try {
        await createUserActivity({
          activityType: "add_pan_kyc",
          userId: cleanUserId,
          orderId: null,
          source: device_diagnostics_info,
        });
      } catch (activityError) {
        console.error(
          "PAN KYC creation activity failed:",
          activityError.message,
        );
      }

      return res.status(201).json({
        success: true,
        message: "PAN KYC submitted successfully",
        data: {
          user_id: newKyc.userId,
          kyc_type: newKyc.kycType,
          kyc_status: newKyc.kycStatus,
          kyc_completed: newKyc.kycCompleted,
          kyc_updated: newKyc.kycUpdated,
        },
      });
    } catch (err) {
      console.error("PAN KYC update error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to update PAN KYC",
        error: err.message,
        meta: err.meta || null,
      });
    }
  },
);

const BANK_DEFAULT_STATUS = "pending";

router.post("/app-update-bank-details", requireAppUserAuth, async (req, res) => {
  try {
    const {
      bank_acount_holder_name,
      bank_ifsc_code,
      bank_account_number,
      bank_account_number_confim,
      device_diagnostics_info = {},
    } = req.body;

    // ── 1. User id comes from the token, never from the body ──
    // Adjust to whatever requireAppUserAuth sets (req.user.id, req.userId, ...)
    const cleanUserId = Number(req.body.user_id);

    if (!Number.isInteger(cleanUserId) || cleanUserId <= 0) {
      return res.status(400).json({
        status: false,
        success: false,
        message: "Valid user_id is required",
      });
    }

    // ── 2. Validate fields ──
    const holder = String(bank_acount_holder_name || "")
      .trim()
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const ifsc = String(bank_ifsc_code || "").trim().toUpperCase();
    const acc = String(bank_account_number || "").trim();
    const accConfirm = String(bank_account_number_confim || "").trim();

    const fail = (message, code = 200) =>
      res.status(code).json({ status: true, success: false, message });

    if (!holder) return fail("Bank account holder name is required");
    if (!ifsc) return fail("Bank IFSC code is required");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return fail("Invalid IFSC code");
    if (!acc) return fail("Bank account number is required");
    if (!/^\d{9,18}$/.test(acc)) return fail("Invalid bank account number");
    if (!accConfirm) return fail("Confirm bank account number is required");
    if (acc !== accConfirm)
      return fail("Bank account number and confirm account number do not match", 400);

    // ── 3. User exists ──
    const user = await prisma.amigoUsers.findUnique({ where: { id: cleanUserId } });
    if (!user) return fail("User not found", 404);

    // ── 4. Save (one upsert instead of find + update/create) ──
    const existingBank = await prisma.amigoUserBank.findUnique({
      where: { userId: cleanUserId },
    });

    const bankData = {
      bankAcountHolderName: holder,
      bankIfscCode: ifsc,
      bankAccountNumber: acc,
      confirmBankAccountNumber: accConfirm,
      bankVerificationStatus: BANK_DEFAULT_STATUS,
      bankUpdated: 1,
    };

    const saved = existingBank
      ? await prisma.amigoUserBank.update({
        where: { userId: cleanUserId },
        data: bankData,
      })
      : await prisma.amigoUserBank.create({
        data: { userId: cleanUserId, ...bankData },
      });

    // ── 5. Notification + activity (never block the response) ──
    try {
      const n = await sendNotification({
        message_type: "template",
        purpose: "BANK_DETAILS_UPDATED",
        userId: user.id,
        values: { NAME: user.fullName || "" },
      });
      if (!n?.success) console.error("Bank notification failed:", n?.message);
    } catch (e) {
      console.error("Bank notification error:", e.message);
    }

    try {
      await createUserActivity({
        activityType: existingBank ? "update_bank_details" : "add_bank_details",
        userId: cleanUserId,
        orderId: null,
        source: device_diagnostics_info,
      });
    } catch (e) {
      console.error("Bank activity failed:", e.message);
    }

    // ── 6. Response ──
    return res.status(existingBank ? 200 : 201).json({
      status: true,
      success: true,
      message: existingBank
        ? "Bank details updated successfully"
        : "Bank details added successfully",
      data: {
        id: String(saved.id ?? ""),
        userId: String(saved.userId ?? ""),
        bankAcountHolderName: String(saved.bankAcountHolderName ?? ""),
        bankIfscCode: String(saved.bankIfscCode ?? ""),
        bankName: String(saved.bankName ?? ""),
        bankVerificationStatus: String(saved.bankVerificationStatus ?? ""),
        bankUpdated: String(saved.bankUpdated ?? ""),
      },
    });
  } catch (err) {
    console.error("Bank update error:", err);
    return res.status(500).json({ success: false, message: "Failed to update bank details" });
  }
});

module.exports = router;
