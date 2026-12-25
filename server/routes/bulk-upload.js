const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
// const formatName = (name) =>
//   String(name || "")
//     .trim()
//     .replace(/\s+/g, " ")
//     .toLowerCase()
//     .replace(/(^|[\s.])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());

// // Builds an ID from an AmigoChitOrderPrefix row.
// // Mirrors the preview in ChitOrderPrefixModal: each component is followed
// // by the separator chosen for its slot, and "none" slots are skipped.
// const buildPrefixedId = (config, nextNumber, now = new Date()) => {
//   const rawFormat = Array.isArray(config.orderFormat)
//     ? config.orderFormat
//     : ["prefix", "autoincrementnumber"];

//   const format = [...rawFormat, "none", "none", "none", "none"].slice(0, 4);

//   const rawSeparators = Array.isArray(config.orderSeparators)
//     ? config.orderSeparators
//     : [];

//   const separators = [0, 1, 2, 3].map((i) =>
//     rawSeparators[i] && rawSeparators[i] !== "NONE" ? rawSeparators[i] : "",
//   );

//   const day = String(now.getDate()).padStart(2, "0");
//   const month = String(now.getMonth() + 1).padStart(2, "0");
//   const year = String(now.getFullYear()).slice(-2);

//   // keeps leading zeros of the starting number, e.g. "0001" -> 0002
//   const numberWidth = String(config.startingNumber || "1").length;

//   const values = {
//     prefix: config.prefix || "",
//     autoincrementnumber: String(nextNumber).padStart(numberWidth, "0"),
//     "date-month-year": `${day}${month}${year}`,
//     suffix: config.suffix || "",
//     none: "",
//   };

//   let result = "";

//   format.forEach((item, index) => {
//     const value = values[item];

//     if (!value) {
//       return;
//     }

//     result += value + separators[index];
//   });

//   return result;
// };

// // Wallet gold/silver balance for a list of users (same logic as app-view-profile)
// async function getWalletSummaries(userIds) {
//   const summary = new Map();
//   if (!userIds.length) return summary;

//   // identical rules to utils/walletBalance.js
//   const BONUS_ROW = {
//     OR: [
//       { txnType: { in: BONUS_TYPES } },
//       { orderType: { in: BONUS_ORDER_TYPES } },
//     ],
//   };
//   const NOT_BONUS = {
//     AND: [
//       { txnType: { notIn: BONUS_TYPES } },
//       { OR: [{ orderType: null }, { orderType: { notIn: BONUS_ORDER_TYPES } }] },
//     ],
//   };

//   const isSilver = (m) => String(m ?? "").toLowerCase().includes("silver");

//   const [purchasedRows, bonusRows, firstOrders] = await Promise.all([
//     prisma.digiWalletTransaction.groupBy({
//       by: ["userId", "metalType", "creditType"],
//       where: { userId: { in: userIds }, AND: [{ OR: GRAMS_FILTER }, NOT_BONUS] },
//       _sum: { goldGrams: true },
//     }),
//     prisma.digiWalletTransaction.groupBy({
//       by: ["userId", "metalType", "creditType"],
//       where: { userId: { in: userIds }, AND: [{ OR: GRAMS_FILTER }, BONUS_ROW] },
//       _sum: { goldGrams: true },
//     }),
//     prisma.digigoldOrder.findMany({
//       where: { userId: { in: userIds }, orderType: { in: ["save", "sip"] } },
//       orderBy: { id: "asc" },
//       select: { userId: true, metalType: true, caratType: true },
//     }),
//   ]);

//   // grams per `${userId}:gold|silver` (credits - debits, purchased + bonus)
//   const grams = new Map();
//   for (const r of [...purchasedRows, ...bonusRows]) {
//     const key = `${r.userId}:${isSilver(r.metalType) ? "silver" : "gold"}`;
//     const v = Number(r._sum.goldGrams ?? 0);
//     const cur = grams.get(key) || 0;
//     if (r.creditType === "credit") grams.set(key, cur + v);
//     else if (r.creditType === "debit") grams.set(key, cur - Math.abs(v));
//   }

//   // carat per user + metal (first order wins)
//   const carat = new Map();
//   for (const o of firstOrders) {
//     const key = `${o.userId}:${isSilver(o.metalType) ? "silver" : "gold"}`;
//     if (!carat.has(key)) carat.set(key, o.caratType);
//   }

//   let rates = null;
//   try {
//     rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });
//   } catch (e) {
//     console.warn("Rate fetch failed:", e.message);
//   }

//   for (const id of userIds) {
//     const goldGrams = grams.get(`${id}:gold`) || 0;
//     const silverGrams = grams.get(`${id}:silver`) || 0;
//     const goldCarat = carat.get(`${id}:gold`) || "24K";
//     const silverCarat = carat.get(`${id}:silver`) || "PureSilver";

//     let goldValue = 0;
//     let silverValue = 0;
//     if (rates) {
//       const goldRate = rates.gold[goldCarat] ?? rates.gold["24K"];
//       const silverRate =
//         silverCarat === "Sterling" ? rates.sterlingSilver : rates.silver;
//       goldValue = goldGrams * goldRate;
//       silverValue = silverGrams * silverRate;
//     }

//     summary.set(id, {
//       total_save_gold: goldGrams.toFixed(4),
//       total_save_silver: silverGrams.toFixed(4),
//       total_save_amount: goldValue.toFixed(2),
//       total_save_silver_amount: silverValue.toFixed(2),
//       gold_carat: goldCarat,
//       silver_carat: silverCarat,
//     });
//   }

//   return summary;
// }

// async function fetchCurrentRates() {
//   const url = "https://dhanbill.dhandigigold.com/api?url=list-rate-entries";

//   let response = await fetch(url, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//     },
//     body: JSON.stringify({}),
//     redirect: "manual",
//   });

//   if (response.status >= 300 && response.status < 400) {
//     const location = response.headers.get("location");

//     if (!location) {
//       throw new Error("Rate API redirected without a location");
//     }

//     const redirectUrl = new URL(location, url).toString();

//     response = await fetch(redirectUrl, {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//         Accept: "application/json",
//       },
//       body: JSON.stringify({}),
//     });
//   }

//   const json = await response.json();

//   const rate = json?.data?.[0];

//   if (!rate) {
//     throw new Error("Gold rate not available");
//   }

//   return {
//     boardRateGold: rate.boardRateGold,
//     boardRateSilver: rate.boardRateSilver,
//     cashRateGold: rate.cashRateGold,
//     cashRateSilver: rate.cashRateSilver,
//     rtgsRateGold: rate.rtgsRateGold,
//     rtgsRateSilver: rate.rtgsRateSilver,
//   };
// }

// const formatPhone = (code, number) => {
//   const c = String(code ?? "").replace(/\D/g, "");
//   const n = String(number ?? "").trim();
//   if (!n) return "";
//   return c ? `+${c} ${n}` : n;
// };

// const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");

// const MAX_AGE_MS = 15 * 60 * 1000

// router.post("/bulk-create-customer", async (req, res) => {
//   const MAX_BATCH_SIZE = 200;

//   // ============================================================
//   // HELPERS
//   // ============================================================
//   const cleanStr = (val) => {
//     if (val === undefined || val === null) return "";
//     const s = String(val).trim();
//     return s.toLowerCase() === "null" || s.toLowerCase() === "undefined" ? "" : s;
//   };

//   const toNull = (val) => {
//     const s = cleanStr(val);
//     return s === "" ? null : s;
//   };

//   const toNumOrNull = (val) => {
//     const s = cleanStr(val);
//     if (s === "") return null;
//     const n = Number(s);
//     return Number.isNaN(n) ? null : n;
//   };

//   const toFlag = (val, fallback = 0) => {
//     const s = cleanStr(val);
//     if (s === "") return fallback;
//     const n = Number(s);
//     return Number.isNaN(n) ? fallback : n;
//   };

//   const parseJson = (value, fallback) => {
//     if (value === undefined || value === null || value === "") return fallback;
//     if (typeof value === "object") return value;
//     try {
//       return JSON.parse(value);
//     } catch {
//       return fallback;
//     }
//   };

//   const pick = (obj, row, key) => {
//     if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
//       return obj[key];
//     }
//     if (row && row[key] !== undefined && row[key] !== null && row[key] !== "") {
//       return row[key];
//     }
//     return undefined;
//   };

//   // Helper to build child table payloads once userId is known
//   const buildChildRecords = (userId, item) => {
//     const {
//       row,
//       profile,
//       address,
//       kyc,
//       bank,
//       nominee,
//       billing_address,
//       settings,
//       shipping_addresses,
//     } = item;

//     return {
//       profile: {
//         userId,
//         birthday: toNull(pick(profile, row, "birthday")),
//         anniversary: toNull(pick(profile, row, "anniversary")),
//         about: toNull(pick(profile, row, "about")),
//         age: toNull(pick(profile, row, "age")),
//         gender: toNull(pick(profile, row, "gender")),
//         occupation: toNull(pick(profile, row, "occupation")),
//         annualIncome: toNull(pick(profile, row, "annual_income")),
//         sourceOfIncome: toNull(pick(profile, row, "source_of_income")),
//         monthlyIncome: toNull(pick(profile, row, "monthly_income")),
//         companyName: toNull(pick(profile, row, "company_name")),
//         workExperience: toNumOrNull(pick(profile, row, "work_experience")),
//         profileUpdated: toNumOrNull(pick(profile, row, "profile_updated")),
//         emergencyContactName: toNull(pick(profile, row, "emergency_contact_name")),
//         emergencyContactRelation: toNull(
//           pick(profile, row, "emergency_contact_relation")
//         ),
//         emergencyContactPhone: toNull(pick(profile, row, "emergency_contact_phone")),
//         emergencyContactEmail: toNull(pick(profile, row, "emergency_contact_email")),
//         emergencyContactAddress: toNull(
//           pick(profile, row, "emergency_contact_address")
//         ),
//         additionalDocuments: toNull(pick(profile, row, "additional_documents")),
//       },
//       address: {
//         userId,
//         address: toNull(pick(address, row, "address")),
//         locality: toNull(pick(address, row, "locality")),
//         city: toNull(pick(address, row, "city")),
//         district: toNull(pick(address, row, "district")),
//         division: toNull(pick(address, row, "division")),
//         area: toNull(pick(address, row, "area")),
//         landmark: toNull(pick(address, row, "landmark")),
//         state: toNull(pick(address, row, "state")),
//         country: toNull(pick(address, row, "country")),
//         postalCode: toNumOrNull(pick(address, row, "postal_code")),
//         addressUpdated: toNumOrNull(pick(address, row, "address_updated")),
//       },
//       kyc: {
//         userId,
//         aadharNumber: toNull(pick(kyc, row, "aadhar_number")),
//         panNumber: toNull(pick(kyc, row, "pan_number")),
//         aadharNumberFrontPhoto: toNull(
//           pick(kyc, row, "aadhar_number_front_photo")
//         ),
//         aadharNumberBackPhoto: toNull(pick(kyc, row, "aadhar_number_back_photo")),
//         panNumberFrontPhoto: toNull(pick(kyc, row, "pan_number_front_photo")),
//         panNumberBackPhoto: toNull(pick(kyc, row, "pan_number_back_photo")),
//         kycVerified: toNull(pick(kyc, row, "kyc_verified")),
//         kycType: toNull(pick(kyc, row, "kyc_type")),
//         kycStatus: toNull(pick(kyc, row, "kyc_status")),
//         kycCompleted: toNumOrNull(pick(kyc, row, "kyc_completed")),
//         kycVerifiedDate: toNull(pick(kyc, row, "kyc_verified_date")),
//         kycUpdated: toNumOrNull(pick(kyc, row, "kyc_updated")),
//         chequeNo: toNull(pick(kyc, row, "cheque_no")),
//         chequeLeaf: toNull(pick(kyc, row, "cheque_leaf")),
//       },
//       bank: {
//         userId,
//         bankAcountHolderName: toNull(pick(bank, row, "bank_acount_holder_name")),
//         bankName: toNull(pick(bank, row, "bank_name")),
//         bankIfscCode: toNull(pick(bank, row, "bank_ifsc_code")),
//         bankBranch: toNull(pick(bank, row, "bank_branch")),
//         bankAccountNumber: toNull(pick(bank, row, "bank_account_number")),
//         confirmBankAccountNumber: toNull(
//           pick(bank, row, "confirm_bank_account_number")
//         ),
//         bankUpiId: toNull(pick(bank, row, "bank_upi_id")),
//         bankVerificationStatus: toNull(
//           pick(bank, row, "bank_verification_status")
//         ),
//         bankDocument: toNull(pick(bank, row, "bank_document")),
//         bankUpdated: toNumOrNull(pick(bank, row, "bank_updated")),
//       },
//       nominee: {
//         userId,
//         nomineeName: toNull(pick(nominee, row, "nominee_name")),
//         nomineeGender: toNull(pick(nominee, row, "nominee_gender")),
//         nomineeRelationship: toNull(pick(nominee, row, "nominee_relationship")),
//         nomineeDob: toNull(pick(nominee, row, "nominee_dob")),
//         nomineeIdProofType: toNull(pick(nominee, row, "nominee_id_proof_type")),
//         nomineeIdProofNumber: toNull(
//           pick(nominee, row, "nominee_id_proof_number")
//         ),
//         nomineeMobileNumber: toNull(pick(nominee, row, "nominee_mobile_number")),
//         nomineeEmail: toNull(pick(nominee, row, "nominee_email")),
//         nomineePhoto: toNull(pick(nominee, row, "nominee_photo")),
//         nomineeAadharCardFront: toNull(
//           pick(nominee, row, "nominee_aadhar_card_front")
//         ),
//         nomineeAadharCardBack: toNull(
//           pick(nominee, row, "nominee_aadhar_card_back")
//         ),
//         nomineePanCardFront: toNull(pick(nominee, row, "nominee_pan_card_front")),
//         nomineePanCardBack: toNull(pick(nominee, row, "nominee_pan_card_back")),
//         nomineeBankAcountHolderName: toNull(
//           pick(nominee, row, "nominee_bank_acount_holder_name")
//         ),
//         nomineeBankName: toNull(pick(nominee, row, "nominee_bank_name")),
//         nomineeBankIfscCode: toNull(pick(nominee, row, "nominee_bank_ifsc_code")),
//         nomineeBankAccountNumber: toNull(
//           pick(nominee, row, "nominee_bank_account_number")
//         ),
//         nomineeBankUpiId: toNull(pick(nominee, row, "nominee_bank_upi_id")),
//         nomineeBankBranch: toNull(pick(nominee, row, "nominee_bank_branch")),
//         nomineeAddress: toNull(pick(nominee, row, "nominee_address")),
//         nomineeArea: toNull(pick(nominee, row, "nominee_area")),
//         nomineeLocality: toNull(pick(nominee, row, "nominee_locality")),
//         nomineeCity: toNull(pick(nominee, row, "nominee_city")),
//         nomineeLandmark: toNull(pick(nominee, row, "nominee_landmark")),
//         nomineeDistrict: toNull(pick(nominee, row, "nominee_district")),
//         nomineeDivision: toNull(pick(nominee, row, "nominee_division")),
//         nomineeState: toNull(pick(nominee, row, "nominee_state")),
//         nomineeCountry: toNull(pick(nominee, row, "nominee_country")),
//         nomineePostalCode: toNull(pick(nominee, row, "nominee_postal_code")),
//         nomineeUpdated: toNumOrNull(pick(nominee, row, "nominee_updated")),
//       },
//       billing: {
//         userId,
//         billAddGst: toNull(pick(billing_address, row, "bill_add_gst")),
//         billAddFullName: toNull(
//           pick(billing_address, row, "bill_add_full_name")
//         ),
//         billAddCompanyName: toNull(
//           pick(billing_address, row, "bill_add_company_name")
//         ),
//         billAddStreetAddress: toNull(
//           pick(billing_address, row, "bill_add_street_address")
//         ),
//         billAddLocality: toNull(pick(billing_address, row, "bill_add_locality")),
//         billAddCity: toNull(pick(billing_address, row, "bill_add_city")),
//         billAddDistrict: cleanStr(
//           pick(billing_address, row, "bill_add_district")
//         ),
//         billAddDivision: cleanStr(
//           pick(billing_address, row, "bill_add_division")
//         ),
//         billAddState: toNull(pick(billing_address, row, "bill_add_state")),
//         billAddCountry: toNull(pick(billing_address, row, "bill_add_country")),
//         billAddPostalCode: cleanStr(
//           pick(billing_address, row, "bill_add_postal_code")
//         ),
//         billGstinNumber: cleanStr(
//           pick(billing_address, row, "bill_gstin_number")
//         ),
//       },
//       settings: {
//         userId,
//         notifyGoldRateFlag: toFlag(
//           pick(settings, row, "notify_gold_rate_flag"),
//           0
//         ),
//         notifyWhatsappPdfFlag: toFlag(
//           pick(settings, row, "notify_whatsapp_pdf_flag"),
//           0
//         ),
//         notifyWhatsappFlag: toFlag(
//           pick(settings, row, "notify_whatsapp_flag"),
//           0
//         ),
//         notifyWhatsappImageFlag: toFlag(
//           pick(settings, row, "notify_whatsapp_image_flag"),
//           0
//         ),
//         notifyFlag: toFlag(pick(settings, row, "notify_flag"), 0),
//         userNotificationCount: toFlag(
//           pick(settings, row, "user_notification_count"),
//           0
//         ),
//         redeemByWeight: toFlag(pick(settings, row, "redeem_by_weight"), 0),
//         redeemByCash: toFlag(pick(settings, row, "redeem_by_cash"), 0),
//         redeemByShop: toFlag(pick(settings, row, "redeem_by_shop"), 0),
//         redeemByProducts: toFlag(pick(settings, row, "redeem_by_products"), 0),
//       },
//       shipping: Array.isArray(shipping_addresses)
//         ? shipping_addresses.map((addr) => ({
//             userId,
//             fullName: toNull(addr.full_name),
//             companyName: toNull(addr.company_name),
//             nickName: toNull(addr.nick_name),
//             address1: toNull(addr.address1),
//             address2: toNull(addr.address2),
//             city: toNull(addr.city),
//             state: toNull(addr.state),
//             country: toNull(addr.country),
//             postalCode: toNumOrNull(addr.postal_code),
//             phone: toNull(addr.phone_number),
//             altPhone: toNumOrNull(addr.alt_phone),
//             addressType: toNull(addr.address_type),
//             primary: toNull(addr.primary),
//           }))
//         : [],
//     };
//   };

//   try {
//     // ============================================================
//     // 1. EXTRACT & ENFORCE 200-CUSTOMER LIMIT PER HIT
//     // ============================================================
//     const rawRows = Array.isArray(req.body)
//       ? req.body
//       : Array.isArray(req.body?.rows)
//       ? req.body.rows
//       : Array.isArray(req.body?.customers)
//       ? req.body.customers
//       : null;

//     if (!rawRows || rawRows.length === 0) {
//       return res.status(400).json({
//         success: false,
//         error: "Please provide a non-empty array of customer rows.",
//       });
//     }

//     if (rawRows.length > MAX_BATCH_SIZE) {
//       return res.status(400).json({
//         success: false,
//         error: `Maximum ${MAX_BATCH_SIZE} customers allowed per request. Received ${rawRows.length} rows. Please split into batches of ${MAX_BATCH_SIZE}.`,
//       });
//     }

//     const rows = rawRows.map((r, idx) => ({
//       ...(r || {}),
//       rowNo: r?.rowNo ?? idx + 1,
//     }));

//     const out = {
//       total: rows.length,
//       inserted: 0,
//       failed: 0,
//       created: [],
//       errors: [],
//       fail(rowNo, reason) {
//         this.failed += 1;
//         this.errors.push({ rowNo, error: reason });
//       },
//       success(rowNo, customer) {
//         this.inserted += 1;
//         this.created.push({
//           rowNo,
//           id: customer.id,
//           customerId: customer.customerId,
//           customerSeries: customer.customerSeries,
//           fullName: customer.fullName,
//           phoneNumber: customer.phoneNumber,
//           email: customer.email,
//         });
//       },
//     };

//     // ============================================================
//     // 2. FETCH CUSTOMER PREFIX ONCE
//     // ============================================================
//     const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
//       where: { title: "Customer" },
//     });

//     if (!customerPrefix) {
//       return res.status(400).json({
//         success: false,
//         error: "Customer prefix settings not found (title: 'Customer').",
//       });
//     }

//     // ============================================================
//     // 3. PRE-CHECK DUPLICATES FOR ALL 200 ROWS IN ONE BATCH
//     // ============================================================
//     const phonesToCheck = [
//       ...new Set(
//         rows
//           .map((r) => cleanStr(r.phone_number).replace(/\D/g, ""))
//           .filter((p) => p.length === 10)
//       ),
//     ];

//     const emailsToCheck = [
//       ...new Set(
//         rows.map((r) => cleanStr(r.email).toLowerCase()).filter(Boolean)
//       ),
//     ];

//     const usernamesToCheck = [
//       ...new Set(rows.map((r) => cleanStr(r.user_name)).filter(Boolean)),
//     ];

//     const referralsToCheck = [
//       ...new Set(rows.map((r) => cleanStr(r.referral_key)).filter(Boolean)),
//     ];

//     const [existingPhones, existingEmails, existingUsernames, existingReferrals] =
//       await Promise.all([
//         phonesToCheck.length
//           ? prisma.amigoUsers.findMany({
//               where: { phoneNumber: { in: phonesToCheck }, status: { not: "2" } },
//               select: { phoneNumber: true },
//             })
//           : [],
//         emailsToCheck.length
//           ? prisma.amigoUsers.findMany({
//               where: { email: { in: emailsToCheck }, status: { not: "2" } },
//               select: { email: true },
//             })
//           : [],
//         usernamesToCheck.length
//           ? prisma.amigoUsers.findMany({
//               where: { userName: { in: usernamesToCheck } },
//               select: { userName: true },
//             })
//           : [],
//         referralsToCheck.length
//           ? prisma.amigoUsers.findMany({
//               where: { referralKey: { in: referralsToCheck } },
//               select: { referralKey: true },
//             })
//           : [],
//       ]);

//     const takenPhones = new Set(existingPhones.map((u) => cleanStr(u.phoneNumber)));
//     const takenEmails = new Set(
//       existingEmails.map((u) => cleanStr(u.email).toLowerCase())
//     );
//     const takenUsernames = new Set(
//       existingUsernames.map((u) => cleanStr(u.userName))
//     );
//     const takenReferrals = new Set(
//       existingReferrals.map((u) => cleanStr(u.referralKey))
//     );

//     // ============================================================
//     // 4. VALIDATE ALL 200 ROWS IN MEMORY BEFORE TOUCHING DB
//     // ============================================================
//     const validItems = [];

//     for (const row of rows) {
//       const rowNo = row.rowNo;
//       const rawFullName = cleanStr(row.full_name);
//       const cleanPhone = cleanStr(row.phone_number).replace(/\D/g, "");

//       if (!rawFullName) {
//         out.fail(rowNo, "full_name is required");
//         continue;
//       }

//       if (!cleanPhone || cleanPhone.length !== 10) {
//         out.fail(rowNo, "Valid 10-digit phone_number is required");
//         continue;
//       }

//       const cleanEmail = cleanStr(row.email).toLowerCase();
//       const cleanUsername = cleanStr(row.user_name);
//       const requestedReferralKey = cleanStr(row.referral_key);

//       if (takenPhones.has(cleanPhone)) {
//         out.fail(rowNo, "This phone number is already registered or duplicated in batch");
//         continue;
//       }
//       if (cleanEmail && takenEmails.has(cleanEmail)) {
//         out.fail(rowNo, "This email is already registered or duplicated in batch");
//         continue;
//       }
//       if (cleanUsername && takenUsernames.has(cleanUsername)) {
//         out.fail(rowNo, "This username is already registered or duplicated in batch");
//         continue;
//       }
//       if (requestedReferralKey && takenReferrals.has(requestedReferralKey)) {
//         out.fail(rowNo, "Referral key already exists or duplicated in batch");
//         continue;
//       }

//       takenPhones.add(cleanPhone);
//       if (cleanEmail) takenEmails.add(cleanEmail);
//       if (cleanUsername) takenUsernames.add(cleanUsername);
//       if (requestedReferralKey) takenReferrals.add(requestedReferralKey);

//       let generatedReferralKey = requestedReferralKey;
//       if (!generatedReferralKey) {
//         do {
//           generatedReferralKey = `${customerPrefix.prefix}-${Math.random()
//             .toString(36)
//             .substring(2, 12)}`;
//         } while (takenReferrals.has(generatedReferralKey));
//         takenReferrals.add(generatedReferralKey);
//       }

//       validItems.push({
//         rowNo,
//         row,
//         cleanName: formatName(rawFullName),
//         cleanLastName: formatName(cleanStr(row.last_name)),
//         cleanGuardianName: formatName(cleanStr(row.guardian_name)),
//         cleanPhone,
//         cleanEmail,
//         cleanUsername,
//         cleanWhatsapp: cleanStr(row.whatsapp_number).replace(/\D/g, ""),
//         referralKey: generatedReferralKey,
//         profile: parseJson(row.profile, {}),
//         address: parseJson(row.address, {}),
//         kyc: parseJson(row.kyc, {}),
//         bank: parseJson(row.bank, {}),
//         nominee: parseJson(row.nominee, {}),
//         billing_address: parseJson(row.billing_address, {}),
//         settings: parseJson(row.settings, {}),
//         shipping_addresses: parseJson(row.shipping_addresses, []),
//       });
//     }

//     // ============================================================
//     // 5. FAST BULK INSERT: ALL 200 CUSTOMERS IN 1 TRANSACTION
//     // ============================================================
//     if (validItems.length > 0) {
//       try {
//         const insertedUsers = await prisma.$transaction(
//           async (tx) => {
//             const lastCustomer = await tx.amigoUsers.findFirst({
//               where: { customerSeries: { not: null } },
//               orderBy: { customerSeries: "desc" },
//               select: { customerSeries: true },
//             });

//             const startingNumber = Number(customerPrefix.startingNumber || 1);
//             const lastNumber =
//               lastCustomer?.customerSeries != null
//                 ? Number(lastCustomer.customerSeries)
//                 : 0;
//             const baseNumber = Math.max(lastNumber + 1, startingNumber);
//             const now = new Date();

//             const usersPayload = validItems.map((item, idx) => {
//               const series = baseNumber + idx;
//               const customerId = buildPrefixedId(customerPrefix, series);
//               item._series = series;
//               item._customerId = customerId;

//               return {
//                 customerId,
//                 customerSeries: series,
//                 fullName: item.cleanName,
//                 lastName: item.cleanLastName,
//                 guardianName: item.cleanGuardianName,
//                 userName: item.cleanUsername,
//                 email: item.cleanEmail,
//                 language: cleanStr(item.row.language) || "en",
//                 phoneCode: cleanStr(item.row.phone_code) || "91",
//                 phoneNumber: item.cleanPhone,
//                 whatsappNumber: item.cleanWhatsapp || null,
//                 mpin: "",
//                 mpinStatus: "",
//                 status: cleanStr(item.row.status) || "1",
//                 isVerified: cleanStr(item.row.is_verified) || "1",
//                 otp: "",
//                 verifyCode: "",
//                 phoneVerificationCode: 0,
//                 group: cleanStr(item.row.group) || "customer",
//                 aboutUs: cleanStr(item.row.about_us),
//                 referralKey: item.referralKey,
//                 referBy: toNull(item.row.refer_by),
//                 salespersonId: toNull(item.row.salesperson_id),
//                 profilePicture: cleanStr(item.row.profile_picture),
//                 source: "OFFLINE",
//                 created: now,
//                 modified: now,
//               };
//             });

//             // 1) Bulk insert all users in 1 query
//             await tx.amigoUsers.createMany({ data: usersPayload });

//             // 2) Fetch generated DB IDs in 1 query
//             const batchSeries = validItems.map((i) => i._series);
//             const savedUsers = await tx.amigoUsers.findMany({
//               where: { customerSeries: { in: batchSeries } },
//               select: {
//                 id: true,
//                 customerId: true,
//                 customerSeries: true,
//                 fullName: true,
//                 phoneNumber: true,
//                 email: true,
//               },
//             });

//             const userBySeries = new Map(
//               savedUsers.map((u) => [Number(u.customerSeries), u])
//             );

//             // 3) Prepare all child table arrays
//             const profiles = [];
//             const addresses = [];
//             const kycs = [];
//             const banks = [];
//             const nominees = [];
//             const billings = [];
//             const settingsList = [];
//             const shippings = [];

//             for (const item of validItems) {
//               const saved = userBySeries.get(item._series);
//               if (!saved) {
//                 throw new Error(`Failed to resolve inserted user for row ${item.rowNo}`);
//               }
//               const children = buildChildRecords(saved.id, item);
//               profiles.push(children.profile);
//               addresses.push(children.address);
//               kycs.push(children.kyc);
//               banks.push(children.bank);
//               nominees.push(children.nominee);
//               billings.push(children.billing);
//               settingsList.push(children.settings);
//               if (children.shipping.length > 0) {
//                 shippings.push(...children.shipping);
//               }
//             }

//             // 4) Bulk insert each child table (1 query per table)
//             await tx.amigoUserProfile.createMany({ data: profiles });
//             await tx.amigoUserAddress.createMany({ data: addresses });
//             await tx.amigoUserKyc.createMany({ data: kycs });
//             await tx.amigoUserBank.createMany({ data: banks });
//             await tx.amigoUserNominee.createMany({ data: nominees });
//             await tx.amigoUserBillingAddress.createMany({ data: billings });
//             await tx.amigoUserSettings.createMany({ data: settingsList });
//             if (shippings.length > 0) {
//               await tx.amigoShippingAddress.createMany({ data: shippings });
//             }

//             return validItems.map((item) => ({
//               rowNo: item.rowNo,
//               customer: userBySeries.get(item._series),
//             }));
//           },
//           { timeout: 30000 } // Safe 30s timeout for up to 200 customers
//         );

//         for (const entry of insertedUsers) {
//           out.success(entry.rowNo, entry.customer);
//         }
//       } catch (bulkErr) {
//         // ==========================================================
//         // SAFE FALLBACK (ONLY IF BULK TRANSACTION HIT A DB ERROR)
//         // Isolates the exact failing row without losing valid rows
//         // ==========================================================
//         console.warn("Bulk createMany rolled back, falling back to row isolation:", bulkErr.message);

//         for (const item of validItems) {
//           try {
//             const savedCustomer = await prisma.$transaction(async (tx) => {
//               const lastCustomer = await tx.amigoUsers.findFirst({
//                 where: { customerSeries: { not: null } },
//                 orderBy: { customerSeries: "desc" },
//                 select: { customerSeries: true },
//               });

//               const startingNumber = Number(customerPrefix.startingNumber || 1);
//               const lastNumber =
//                 lastCustomer?.customerSeries != null
//                   ? Number(lastCustomer.customerSeries)
//                   : 0;
//               const nextNumber = Math.max(lastNumber + 1, startingNumber);
//               const generatedCustomerId = buildPrefixedId(customerPrefix, nextNumber);
//               const now = new Date();

//               const created = await tx.amigoUsers.create({
//                 data: {
//                   customerId: generatedCustomerId,
//                   customerSeries: nextNumber,
//                   fullName: item.cleanName,
//                   lastName: item.cleanLastName,
//                   guardianName: item.cleanGuardianName,
//                   userName: item.cleanUsername,
//                   email: item.cleanEmail,
//                   language: cleanStr(item.row.language) || "en",
//                   phoneCode: cleanStr(item.row.phone_code) || "91",
//                   phoneNumber: item.cleanPhone,
//                   whatsappNumber: item.cleanWhatsapp || null,
//                   mpin: "",
//                   mpinStatus: "",
//                   status: cleanStr(item.row.status) || "1",
//                   isVerified: cleanStr(item.row.is_verified) || "1",
//                   otp: "",
//                   verifyCode: "",
//                   phoneVerificationCode: 0,
//                   group: cleanStr(item.row.group) || "customer",
//                   aboutUs: cleanStr(item.row.about_us),
//                   referralKey: item.referralKey,
//                   referBy: toNull(item.row.refer_by),
//                   salespersonId: toNull(item.row.salesperson_id),
//                   profilePicture: cleanStr(item.row.profile_picture),
//                   source: "OFFLINE",
//                   created: now,
//                   modified: now,
//                 },
//               });

//               const children = buildChildRecords(created.id, item);
//               await tx.amigoUserProfile.create({ data: children.profile });
//               await tx.amigoUserAddress.create({ data: children.address });
//               await tx.amigoUserKyc.create({ data: children.kyc });
//               await tx.amigoUserBank.create({ data: children.bank });
//               await tx.amigoUserNominee.create({ data: children.nominee });
//               await tx.amigoUserBillingAddress.create({ data: children.billing });
//               await tx.amigoUserSettings.create({ data: children.settings });
//               if (children.shipping.length > 0) {
//                 await tx.amigoShippingAddress.createMany({ data: children.shipping });
//               }

//               return created;
//             });

//             out.success(item.rowNo, savedCustomer);
//           } catch (rowErr) {
//             if (rowErr.code === "P2002") {
//               const target = Array.isArray(rowErr.meta?.target)
//                 ? rowErr.meta.target.join(", ")
//                 : rowErr.meta?.target || "unique field";
//               out.fail(item.rowNo, `Duplicate value for ${target}`);
//             } else {
//               out.fail(item.rowNo, rowErr.message || "Failed to create customer");
//             }
//           }
//         }
//       }
//     }

//     // ============================================================
//     // 6. RESPONSE
//     // ============================================================
//     return res.status(out.inserted > 0 ? 201 : 400).json({
//       success: out.inserted > 0,
//       message: `Bulk customer upload completed: ${out.inserted} created, ${out.failed} failed`,
//       maxBatchSize: MAX_BATCH_SIZE,
//       total: out.total,
//       inserted: out.inserted,
//       failed: out.failed,
//       data: out.created,
//       errors: out.errors,
//     });
//   } catch (err) {
//     console.error("Bulk customer create error:", err);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to process bulk customer upload",
//       error: err.message,
//     });
//   }
// });
// ============================================================
// CUSTOMER ID AND DATA HELPERS
// ============================================================

const formatName = (name) =>
  String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s.])(\p{L})/gu, (_, sep, ch) => {
      return sep + ch.toUpperCase();
    });

const buildPrefixedId = (config, nextNumber, now = new Date()) => {
  const rawFormat = Array.isArray(config.orderFormat)
    ? config.orderFormat
    : ["prefix", "autoincrementnumber"];

  const format = [...rawFormat, "none", "none", "none", "none"].slice(0, 4);

  const rawSeparators = Array.isArray(config.orderSeparators)
    ? config.orderSeparators
    : [];

  const separators = [0, 1, 2, 3].map((i) =>
    rawSeparators[i] && rawSeparators[i] !== "NONE"
      ? rawSeparators[i]
      : ""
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

  let result = "";

  format.forEach((item, index) => {
    const value = values[item] ?? "";

    if (value !== "") {
      result += value + separators[index];
    }
  });

  return result;
};

const cleanStr = (val) => {
  if (val === undefined || val === null) return "";

  const value = String(val).trim();

  if (
    value.toLowerCase() === "null" ||
    value.toLowerCase() === "undefined"
  ) {
    return "";
  }

  return value;
};

const toNull = (val) => {
  const value = cleanStr(val);
  return value === "" ? null : value;
};

const toNumOrNull = (val) => {
  const value = cleanStr(val);

  if (!value) return null;

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const toFlag = (val, fallback = 0) => {
  const value = cleanStr(val);

  if (!value) return fallback;

  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
};

const parseJson = (value, fallback = {}) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const pick = (obj, row, key) => {
  if (
    obj &&
    obj[key] !== undefined &&
    obj[key] !== null &&
    obj[key] !== ""
  ) {
    return obj[key];
  }

  if (
    row &&
    row[key] !== undefined &&
    row[key] !== null &&
    row[key] !== ""
  ) {
    return row[key];
  }

  return undefined;
};

// ============================================================
// BUILD CUSTOMER CHILD-TABLE DATA
// ============================================================

const buildChildRecords = (userId, item) => {
  const {
    row,
    profile,
    address,
    kyc,
    bank,
    nominee,
    billing_address,
    settings,
    shipping_addresses,
  } = item;

  return {
    profile: {
      userId,
      birthday: toNull(pick(profile, row, "birthday")),
      anniversary: toNull(pick(profile, row, "anniversary")),
      about: toNull(pick(profile, row, "about")),
      age: toNull(pick(profile, row, "age")),
      gender: toNull(pick(profile, row, "gender")),
      occupation: toNull(pick(profile, row, "occupation")),
      annualIncome: toNull(pick(profile, row, "annual_income")),
      sourceOfIncome: toNull(pick(profile, row, "source_of_income")),
      monthlyIncome: toNull(pick(profile, row, "monthly_income")),
      companyName: toNull(pick(profile, row, "company_name")),
      workExperience: toNumOrNull(pick(profile, row, "work_experience")),
      profileUpdated: toNumOrNull(pick(profile, row, "profile_updated")),
      emergencyContactName: toNull(
        pick(profile, row, "emergency_contact_name")
      ),
      emergencyContactRelation: toNull(
        pick(profile, row, "emergency_contact_relation")
      ),
      emergencyContactPhone: toNull(
        pick(profile, row, "emergency_contact_phone")
      ),
      emergencyContactEmail: toNull(
        pick(profile, row, "emergency_contact_email")
      ),
      emergencyContactAddress: toNull(
        pick(profile, row, "emergency_contact_address")
      ),
      additionalDocuments: toNull(
        pick(profile, row, "additional_documents")
      ),
    },

    address: {
      userId,
      address: toNull(pick(address, row, "address")),
      locality: toNull(pick(address, row, "locality")),
      city: toNull(pick(address, row, "city")),
      district: toNull(pick(address, row, "district")),
      division: toNull(pick(address, row, "division")),
      area: toNull(pick(address, row, "area")),
      landmark: toNull(pick(address, row, "landmark")),
      state: toNull(pick(address, row, "state")),
      country: toNull(pick(address, row, "country")),
      postalCode: toNumOrNull(pick(address, row, "postal_code")),
      addressUpdated: toNumOrNull(
        pick(address, row, "address_updated")
      ),
    },

    kyc: {
      userId,
      aadharNumber: toNull(pick(kyc, row, "aadhar_number")),
      panNumber: toNull(pick(kyc, row, "pan_number")),
      aadharNumberFrontPhoto: toNull(
        pick(kyc, row, "aadhar_number_front_photo")
      ),
      aadharNumberBackPhoto: toNull(
        pick(kyc, row, "aadhar_number_back_photo")
      ),
      panNumberFrontPhoto: toNull(
        pick(kyc, row, "pan_number_front_photo")
      ),
      panNumberBackPhoto: toNull(
        pick(kyc, row, "pan_number_back_photo")
      ),
      kycVerified: toNull(pick(kyc, row, "kyc_verified")),
      kycType: toNull(pick(kyc, row, "kyc_type")),
      kycStatus: toNull(pick(kyc, row, "kyc_status")),
      kycCompleted: toNumOrNull(pick(kyc, row, "kyc_completed")),
      kycVerifiedDate: toNull(pick(kyc, row, "kyc_verified_date")),
      kycUpdated: toNumOrNull(pick(kyc, row, "kyc_updated")),
      chequeNo: toNull(pick(kyc, row, "cheque_no")),
      chequeLeaf: toNull(pick(kyc, row, "cheque_leaf")),
    },

    bank: {
      userId,
      bankAcountHolderName: toNull(
        pick(bank, row, "bank_acount_holder_name")
      ),
      bankName: toNull(pick(bank, row, "bank_name")),
      bankIfscCode: toNull(pick(bank, row, "bank_ifsc_code")),
      bankBranch: toNull(pick(bank, row, "bank_branch")),
      bankAccountNumber: toNull(
        pick(bank, row, "bank_account_number")
      ),
      confirmBankAccountNumber: toNull(
        pick(bank, row, "confirm_bank_account_number")
      ),
      bankUpiId: toNull(pick(bank, row, "bank_upi_id")),
      bankVerificationStatus: toNull(
        pick(bank, row, "bank_verification_status")
      ),
      bankDocument: toNull(pick(bank, row, "bank_document")),
      bankUpdated: toNumOrNull(pick(bank, row, "bank_updated")),
    },

    nominee: {
      userId,
      nomineeName: toNull(pick(nominee, row, "nominee_name")),
      nomineeGender: toNull(pick(nominee, row, "nominee_gender")),
      nomineeRelationship: toNull(
        pick(nominee, row, "nominee_relationship")
      ),
      nomineeDob: toNull(pick(nominee, row, "nominee_dob")),
      nomineeIdProofType: toNull(
        pick(nominee, row, "nominee_id_proof_type")
      ),
      nomineeIdProofNumber: toNull(
        pick(nominee, row, "nominee_id_proof_number")
      ),
      nomineeMobileNumber: toNull(
        pick(nominee, row, "nominee_mobile_number")
      ),
      nomineeEmail: toNull(pick(nominee, row, "nominee_email")),
      nomineePhoto: toNull(pick(nominee, row, "nominee_photo")),
      nomineeAadharCardFront: toNull(
        pick(nominee, row, "nominee_aadhar_card_front")
      ),
      nomineeAadharCardBack: toNull(
        pick(nominee, row, "nominee_aadhar_card_back")
      ),
      nomineePanCardFront: toNull(
        pick(nominee, row, "nominee_pan_card_front")
      ),
      nomineePanCardBack: toNull(
        pick(nominee, row, "nominee_pan_card_back")
      ),
      nomineeBankAcountHolderName: toNull(
        pick(nominee, row, "nominee_bank_acount_holder_name")
      ),
      nomineeBankName: toNull(
        pick(nominee, row, "nominee_bank_name")
      ),
      nomineeBankIfscCode: toNull(
        pick(nominee, row, "nominee_bank_ifsc_code")
      ),
      nomineeBankAccountNumber: toNull(
        pick(nominee, row, "nominee_bank_account_number")
      ),
      nomineeBankUpiId: toNull(
        pick(nominee, row, "nominee_bank_upi_id")
      ),
      nomineeBankBranch: toNull(
        pick(nominee, row, "nominee_bank_branch")
      ),
      nomineeAddress: toNull(pick(nominee, row, "nominee_address")),
      nomineeArea: toNull(pick(nominee, row, "nominee_area")),
      nomineeLocality: toNull(
        pick(nominee, row, "nominee_locality")
      ),
      nomineeCity: toNull(pick(nominee, row, "nominee_city")),
      nomineeLandmark: toNull(
        pick(nominee, row, "nominee_landmark")
      ),
      nomineeDistrict: toNull(
        pick(nominee, row, "nominee_district")
      ),
      nomineeDivision: toNull(
        pick(nominee, row, "nominee_division")
      ),
      nomineeState: toNull(pick(nominee, row, "nominee_state")),
      nomineeCountry: toNull(
        pick(nominee, row, "nominee_country")
      ),
      nomineePostalCode: toNull(
        pick(nominee, row, "nominee_postal_code")
      ),
      nomineeUpdated: toNumOrNull(
        pick(nominee, row, "nominee_updated")
      ),
    },

    billing: {
      userId,
      billAddGst: toNull(
        pick(billing_address, row, "bill_add_gst")
      ),
      billAddFullName: toNull(
        pick(billing_address, row, "bill_add_full_name")
      ),
      billAddCompanyName: toNull(
        pick(billing_address, row, "bill_add_company_name")
      ),
      billAddStreetAddress: toNull(
        pick(billing_address, row, "bill_add_street_address")
      ),
      billAddLocality: toNull(
        pick(billing_address, row, "bill_add_locality")
      ),
      billAddCity: toNull(
        pick(billing_address, row, "bill_add_city")
      ),
      billAddDistrict: cleanStr(
        pick(billing_address, row, "bill_add_district")
      ),
      billAddDivision: cleanStr(
        pick(billing_address, row, "bill_add_division")
      ),
      billAddState: toNull(
        pick(billing_address, row, "bill_add_state")
      ),
      billAddCountry: toNull(
        pick(billing_address, row, "bill_add_country")
      ),
      billAddPostalCode: cleanStr(
        pick(billing_address, row, "bill_add_postal_code")
      ),
      billGstinNumber: cleanStr(
        pick(billing_address, row, "bill_gstin_number")
      ),
    },

    settings: {
      userId,
      notifyGoldRateFlag: toFlag(
        pick(settings, row, "notify_gold_rate_flag")
      ),
      notifyWhatsappPdfFlag: toFlag(
        pick(settings, row, "notify_whatsapp_pdf_flag")
      ),
      notifyWhatsappFlag: toFlag(
        pick(settings, row, "notify_whatsapp_flag")
      ),
      notifyWhatsappImageFlag: toFlag(
        pick(settings, row, "notify_whatsapp_image_flag")
      ),
      notifyFlag: toFlag(pick(settings, row, "notify_flag")),
      userNotificationCount: toFlag(
        pick(settings, row, "user_notification_count")
      ),
      redeemByWeight: toFlag(
        pick(settings, row, "redeem_by_weight")
      ),
      redeemByCash: toFlag(
        pick(settings, row, "redeem_by_cash")
      ),
      redeemByShop: toFlag(
        pick(settings, row, "redeem_by_shop")
      ),
      redeemByProducts: toFlag(
        pick(settings, row, "redeem_by_products")
      ),
    },

    shipping: Array.isArray(shipping_addresses)
      ? shipping_addresses.map((addr) => ({
          userId,
          fullName: toNull(addr.full_name),
          companyName: toNull(addr.company_name),
          nickName: toNull(addr.nick_name),
          address1: toNull(addr.address1),
          address2: toNull(addr.address2),
          city: toNull(addr.city),
          state: toNull(addr.state),
          country: toNull(addr.country),
          postalCode: toNumOrNull(addr.postal_code),
          phone: toNull(addr.phone_number),
          altPhone: toNumOrNull(addr.alt_phone),
          addressType: toNull(addr.address_type),
          primary: toNull(addr.primary),
        }))
      : [],
  };
};

// ============================================================
// CUSTOMER MAIN-TABLE PAYLOAD
// ============================================================

const buildCustomerPayload = (item, customerId, series, now) => ({
  customerId,
  customerSeries: series,
  fullName: item.cleanName,
  lastName: item.cleanLastName,
  guardianName: item.cleanGuardianName,
  userName: item.cleanUsername,
  email: item.cleanEmail,
  language: cleanStr(item.row.language) || "en",
  phoneCode: cleanStr(item.row.phone_code) || "91",
  phoneNumber: item.cleanPhone,
  whatsappNumber: item.cleanWhatsapp || null,
  mpin: "",
  mpinStatus: "",
  status: cleanStr(item.row.status) || "1",
  isVerified: cleanStr(item.row.is_verified) || "1",
  otp: "",
  verifyCode: "",
  phoneVerificationCode: 0,
  group: cleanStr(item.row.group) || "customer",
  aboutUs: cleanStr(item.row.about_us),
  referralKey: item.referralKey,
  referBy: toNull(item.row.refer_by),
  salespersonId: toNull(item.row.salesperson_id),
  profilePicture: cleanStr(item.row.profile_picture),
  source: "OFFLINE",
  created: now,
  modified: now,
});

// ============================================================
// CUSTOMER ID ALLOCATION
// MUST BE CALLED AFTER ACQUIRING THE ADVISORY LOCK
// ============================================================

const allocateCustomerIds = async (tx, config, count, now) => {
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

  const startingNumber = Number(config.startingNumber || 1);
  let nextSeries = Math.max(
    Number(lastCustomer?.customerSeries || 0) + 1,
    startingNumber
  );

  while (true) {
    const allocated = Array.from({ length: count }, (_, index) => {
      const series = nextSeries + index;

      return {
        customerSeries: series,
        customerId: buildPrefixedId(config, series, now),
      };
    });

    const existing = await tx.amigoUsers.findMany({
      where: {
        customerId: {
          in: allocated.map((item) => item.customerId),
        },
      },
      select: {
        customerId: true,
      },
    });

    if (existing.length === 0) {
      return allocated;
    }

    nextSeries += count;
  }
};

router.post("/bulk-create-customer", async (req, res) => {
  const MAX_BATCH_SIZE = 200;

  // This lock key must also be used by other APIs that generate customer IDs.
const lockCustomerIdGeneration = async (tx) => {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(7411261831::bigint)::text AS lock_result
  `;
};

  // ============================================================
  // RESPONSE TRACKING
  // ============================================================

  const out = {
    total: 0,
    inserted: 0,
    failed: 0,
    created: [],
    errors: [],

    fail(rowNo, reason) {
      this.failed++;

      this.errors.push({
        rowNo,
        error: reason,
      });
    },

    success(rowNo, customer) {
      this.inserted++;

      this.created.push({
        rowNo,
        id: customer.id,
        customerId: customer.customerId,
        customerSeries: customer.customerSeries,
        fullName: customer.fullName,
        phoneNumber: customer.phoneNumber,
        email: customer.email,
      });
    },
  };

  try {
    // ============================================================
    // 1. READ REQUEST BODY
    // ============================================================

    const rawRows = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.rows)
      ? req.body.rows
      : Array.isArray(req.body?.customers)
      ? req.body.customers
      : null;

    if (!rawRows || rawRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a non-empty array of customers.",
      });
    }

    if (rawRows.length > MAX_BATCH_SIZE) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_BATCH_SIZE} customers allowed per request. Received ${rawRows.length}.`,
      });
    }

    const rows = rawRows.map((row, index) => ({
      ...(row || {}),
      rowNo: row?.rowNo ?? index + 1,
    }));

    out.total = rows.length;

    // ============================================================
    // 2. GET CUSTOMER PREFIX CONFIGURATION
    // ============================================================

    const customerPrefix = await prisma.amigoChitOrderPrefix.findFirst({
      where: {
        title: "Customer",
      },
    });

    if (!customerPrefix) {
      return res.status(400).json({
        success: false,
        message: "Customer prefix configuration not found.",
      });
    }

    // ============================================================
    // 3. PREPARE DUPLICATE CHECK ARRAYS
    // ============================================================

    const phonesToCheck = [
      ...new Set(
        rows
          .map((row) =>
            cleanStr(row.phone_number).replace(/\D/g, "")
          )
          .filter((phone) => phone.length === 10)
      ),
    ];

    const emailsToCheck = [
      ...new Set(
        rows
          .map((row) => cleanStr(row.email).toLowerCase())
          .filter(Boolean)
      ),
    ];

    const usernamesToCheck = [
      ...new Set(
        rows
          .map((row) => cleanStr(row.user_name))
          .filter(Boolean)
      ),
    ];

    const referralsToCheck = [
      ...new Set(
        rows
          .map((row) => cleanStr(row.referral_key))
          .filter(Boolean)
      ),
    ];

    // ============================================================
    // 4. CHECK EXISTING DATABASE RECORDS
    // ============================================================

    const [
      existingPhones,
      existingEmails,
      existingUsernames,
      existingReferrals,
    ] = await Promise.all([
      phonesToCheck.length
        ? prisma.amigoUsers.findMany({
            where: {
              phoneNumber: {
                in: phonesToCheck,
              },
              status: {
                not: "2",
              },
            },
            select: {
              phoneNumber: true,
            },
          })
        : [],

      emailsToCheck.length
        ? prisma.amigoUsers.findMany({
            where: {
              email: {
                in: emailsToCheck,
              },
              status: {
                not: "2",
              },
            },
            select: {
              email: true,
            },
          })
        : [],

      usernamesToCheck.length
        ? prisma.amigoUsers.findMany({
            where: {
              userName: {
                in: usernamesToCheck,
              },
            },
            select: {
              userName: true,
            },
          })
        : [],

      referralsToCheck.length
        ? prisma.amigoUsers.findMany({
            where: {
              referralKey: {
                in: referralsToCheck,
              },
            },
            select: {
              referralKey: true,
            },
          })
        : [],
    ]);

    const takenPhones = new Set(
      existingPhones.map((user) => cleanStr(user.phoneNumber))
    );

    const takenEmails = new Set(
      existingEmails.map((user) =>
        cleanStr(user.email).toLowerCase()
      )
    );

    const takenUsernames = new Set(
      existingUsernames.map((user) => cleanStr(user.userName))
    );

    const takenReferrals = new Set(
      existingReferrals.map((user) => cleanStr(user.referralKey))
    );

    // ============================================================
    // 5. VALIDATE AND PREPARE ALL ROWS
    // ============================================================

    const validItems = [];

    for (const row of rows) {
      const rowNo = row.rowNo;

      const rawFullName = cleanStr(row.full_name);
      const cleanPhone = cleanStr(row.phone_number).replace(/\D/g, "");
      const cleanEmail = cleanStr(row.email).toLowerCase();
      const cleanUsername = cleanStr(row.user_name);
      const requestedReferralKey = cleanStr(row.referral_key);

      if (!rawFullName) {
        out.fail(rowNo, "full_name is required");
        continue;
      }

      if (cleanPhone.length !== 10) {
        out.fail(rowNo, "Valid 10-digit phone_number is required");
        continue;
      }

      if (takenPhones.has(cleanPhone)) {
        out.fail(
          rowNo,
          "Phone number already exists or is duplicated in this batch"
        );
        continue;
      }

      if (cleanEmail && takenEmails.has(cleanEmail)) {
        out.fail(
          rowNo,
          "Email already exists or is duplicated in this batch"
        );
        continue;
      }

      if (cleanUsername && takenUsernames.has(cleanUsername)) {
        out.fail(
          rowNo,
          "Username already exists or is duplicated in this batch"
        );
        continue;
      }

      if (
        requestedReferralKey &&
        takenReferrals.has(requestedReferralKey)
      ) {
        out.fail(
          rowNo,
          "Referral key already exists or is duplicated in this batch"
        );
        continue;
      }

      // Reserve values so duplicate rows in the same request are rejected.
      takenPhones.add(cleanPhone);

      if (cleanEmail) takenEmails.add(cleanEmail);
      if (cleanUsername) takenUsernames.add(cleanUsername);
      if (requestedReferralKey) {
        takenReferrals.add(requestedReferralKey);
      }

      // Generate referral key if not provided.
      let generatedReferralKey = requestedReferralKey;

      if (!generatedReferralKey) {
        do {
          generatedReferralKey = `${
            customerPrefix.prefix || "C"
          }-${Math.random().toString(36).substring(2, 12)}`;
        } while (takenReferrals.has(generatedReferralKey));

        takenReferrals.add(generatedReferralKey);
      }

      validItems.push({
        rowNo,
        row,

        cleanName: formatName(rawFullName),
        cleanLastName: formatName(cleanStr(row.last_name)),
        cleanGuardianName: formatName(
          cleanStr(row.guardian_name)
        ),

        cleanPhone,
        cleanEmail,
        cleanUsername,

        cleanWhatsapp: cleanStr(row.whatsapp_number).replace(
          /\D/g,
          ""
        ),

        referralKey: generatedReferralKey,

        profile: parseJson(row.profile, {}),
        address: parseJson(row.address, {}),
        kyc: parseJson(row.kyc, {}),
        bank: parseJson(row.bank, {}),
        nominee: parseJson(row.nominee, {}),
        billing_address: parseJson(row.billing_address, {}),
        settings: parseJson(row.settings, {}),
        shipping_addresses: parseJson(
          row.shipping_addresses,
          []
        ),
      });
    }

    // ============================================================
    // 6. BULK INSERT
    // ============================================================

    if (validItems.length > 0) {
      try {
        const insertedUsers = await prisma.$transaction(
          async (tx) => {
            // Lock before calculating customerSeries/customerId.
            await lockCustomerIdGeneration(tx);

            const now = new Date();

            // Allocate IDs while holding the lock.
            const allocated = await allocateCustomerIds(
              tx,
              customerPrefix,
              validItems.length,
              now
            );

            // Build main customer records.
            const usersPayload = validItems.map((item, index) =>
              buildCustomerPayload(
                item,
                allocated[index].customerId,
                allocated[index].customerSeries,
                now
              )
            );

            // Insert all main customers.
            await tx.amigoUsers.createMany({
              data: usersPayload,
            });

            // Fetch inserted records to obtain database user IDs.
            const insertedSeries = allocated.map(
              (item) => item.customerSeries
            );

            const savedUsers = await tx.amigoUsers.findMany({
              where: {
                customerSeries: {
                  in: insertedSeries,
                },
              },
              select: {
                id: true,
                customerId: true,
                customerSeries: true,
                fullName: true,
                phoneNumber: true,
                email: true,
              },
            });

            const userBySeries = new Map(
              savedUsers.map((user) => [
                Number(user.customerSeries),
                user,
              ])
            );

            // Prepare child table payloads.
            const profiles = [];
            const addresses = [];
            const kycs = [];
            const banks = [];
            const nominees = [];
            const billings = [];
            const settingsList = [];
            const shippings = [];

            for (let index = 0; index < validItems.length; index++) {
              const item = validItems[index];

              const savedUser = userBySeries.get(
                allocated[index].customerSeries
              );

              if (!savedUser) {
                throw new Error(
                  `Could not find inserted customer for row ${item.rowNo}`
                );
              }

              const children = buildChildRecords(
                savedUser.id,
                item
              );

              profiles.push(children.profile);
              addresses.push(children.address);
              kycs.push(children.kyc);
              banks.push(children.bank);
              nominees.push(children.nominee);
              billings.push(children.billing);
              settingsList.push(children.settings);

              if (children.shipping.length > 0) {
                shippings.push(...children.shipping);
              }
            }

            // Insert child records in the same transaction.
            await tx.amigoUserProfile.createMany({
              data: profiles,
            });

            await tx.amigoUserAddress.createMany({
              data: addresses,
            });

            await tx.amigoUserKyc.createMany({
              data: kycs,
            });

            await tx.amigoUserBank.createMany({
              data: banks,
            });

            await tx.amigoUserNominee.createMany({
              data: nominees,
            });

            await tx.amigoUserBillingAddress.createMany({
              data: billings,
            });

            await tx.amigoUserSettings.createMany({
              data: settingsList,
            });

            if (shippings.length > 0) {
              await tx.amigoShippingAddress.createMany({
                data: shippings,
              });
            }

            return validItems.map((item, index) => ({
              rowNo: item.rowNo,
              customer: userBySeries.get(
                allocated[index].customerSeries
              ),
            }));
          },
          {
            timeout: 60000,
          }
        );

        // Mark all successfully inserted customers.
        insertedUsers.forEach((entry) => {
          out.success(entry.rowNo, entry.customer);
        });
      } catch (bulkError) {
        // The bulk transaction has rolled back.
        console.error(
          "Bulk customer insertion failed:",
          bulkError
        );

        // ========================================================
        // 7. FALLBACK: PROCESS EACH VALID ROW INDIVIDUALLY
        // ========================================================

        for (const item of validItems) {
          try {
            const savedCustomer = await prisma.$transaction(
              async (tx) => {
                // Same lock as bulk operation.
                await lockCustomerIdGeneration(tx);

                const now = new Date();

                const [allocated] = await allocateCustomerIds(
                  tx,
                  customerPrefix,
                  1,
                  now
                );

                const customerPayload = buildCustomerPayload(
                  item,
                  allocated.customerId,
                  allocated.customerSeries,
                  now
                );

                const created = await tx.amigoUsers.create({
                  data: customerPayload,
                });

                const children = buildChildRecords(
                  created.id,
                  item
                );

                await tx.amigoUserProfile.create({
                  data: children.profile,
                });

                await tx.amigoUserAddress.create({
                  data: children.address,
                });

                await tx.amigoUserKyc.create({
                  data: children.kyc,
                });

                await tx.amigoUserBank.create({
                  data: children.bank,
                });

                await tx.amigoUserNominee.create({
                  data: children.nominee,
                });

                await tx.amigoUserBillingAddress.create({
                  data: children.billing,
                });

                await tx.amigoUserSettings.create({
                  data: children.settings,
                });

                if (children.shipping.length > 0) {
                  await tx.amigoShippingAddress.createMany({
                    data: children.shipping,
                  });
                }

                return created;
              },
              {
                timeout: 30000,
              }
            );

            out.success(item.rowNo, savedCustomer);
          } catch (rowError) {
            console.error(
              `Customer row ${item.rowNo} failed:`,
              rowError
            );

            if (rowError.code === "P2002") {
              const target = Array.isArray(rowError.meta?.target)
                ? rowError.meta.target.join(", ")
                : rowError.meta?.target || "unique field";

              out.fail(
                item.rowNo,
                `Duplicate value for ${target}`
              );
            } else {
              out.fail(
                item.rowNo,
                rowError.message ||
                  "Failed to create customer"
              );
            }
          }
        }
      }
    }

    // ============================================================
    // 8. FINAL RESPONSE
    // ============================================================

    return res.status(out.inserted > 0 ? 201 : 400).json({
      success: out.inserted > 0,

      message: `Bulk customer upload completed: ${out.inserted} created, ${out.failed} failed`,

      maxBatchSize: MAX_BATCH_SIZE,
      total: out.total,
      inserted: out.inserted,
      failed: out.failed,

      data: out.created,
      errors: out.errors,
    });
  } catch (error) {
    console.error("Bulk customer create API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to process bulk customer upload",
      error: error.message,
    });
  }
});

// ============================================================
// CHIT ORDER DATA & PASSBOOK ID HELPERS
// ============================================================

const parseOrderDate = (val, fallback = new Date()) => {
  const str = cleanStr(val);
  if (!str) return fallback;

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const normalizePaymentMethod = (val) => {
  const str = cleanStr(val).toLowerCase();
  if (!str || str === "0" || str === "zero" || str === "manual") {
    return "ZERO";
  }
  if (str === "1" || str === "one" || str === "automatic" || str === "auto") {
    return "ONE";
  }
  return null;
};

const buildChitOrderPayload = (item, passbookNumber, passbookSeries, now) => {
  // ---------- FIX 1: time must be a DateTime, not "13:26:00" ----------
  const datePart =
    item.orderDate instanceof Date
      ? item.orderDate.toISOString().slice(0, 10)
      : String(item.orderDate || "").slice(0, 10);

  const timePart = String(item.orderTime || "00:00:00").slice(0, 8);

  // e.g. "2026-11-09" + "13:26:00" -> 2026-11-09T13:26:00.000Z
  const combined = new Date(`${datePart}T${timePart}`);
  const timeValue = isNaN(combined.getTime()) ? now : combined;

  // ---------- FIX 2: paymentMode must never become "[object Object]" ----------
  let paymentMode = item.paymentMode;
  if (paymentMode && typeof paymentMode === "object") {
    paymentMode = JSON.stringify(paymentMode); // {"CASH":14374}
  } else {
    paymentMode = String(paymentMode || "CASH");
  }

  return {
    userId: item.user.id,
    schemeId: item.scheme.id,
    passbookNumber,
    passbookSeries,
    salesPerson: item.salesPerson,
    date: item.orderDate,
    time: timeValue, // ✅ Date object now
    weight: item.weight,
    todayRate: item.todayRate,
    paymentMode, // ✅ string now
    paymentMethod: item.paymentMethod, // "ZERO" | "ONE"
    totalPayable: item.totalPayable,
    status: item.status,
    createdAt: now,
  };
};

// ============================================================
// PASSBOOK NUMBER ALLOCATION
// MUST BE CALLED AFTER ACQUIRING THE ADVISORY LOCK
// ============================================================

const allocatePassbookNumbers = async (tx, config, count, now) => {
  const lastOrder = await tx.amigoChitOrder.findFirst({
    where: {
      passbookSeries: {
        not: null,
      },
    },
    orderBy: {
      passbookSeries: "desc",
    },
    select: {
      passbookSeries: true,
    },
  });

  const startingNumber = Number(config.startingNumber || 1);
  let nextSeries = Math.max(
    Number(lastOrder?.passbookSeries || 0) + 1,
    startingNumber
  );

  while (true) {
    const allocated = Array.from({ length: count }, (_, index) => {
      const series = nextSeries + index;
      return {
        passbookSeries: series,
        passbookNumber: buildPrefixedId(config, series, now),
      };
    });

    const existing = await tx.amigoChitOrder.findMany({
      where: {
        passbookNumber: {
          in: allocated.map((item) => item.passbookNumber),
        },
      },
      select: {
        passbookNumber: true,
      },
    });

    if (existing.length === 0) {
      return allocated;
    }

    nextSeries += count;
  }
};

router.post("/chit-order/bulk-upload", async (req, res) => {
  const MAX_BATCH_SIZE = 200;

  // Use a dedicated lock key across all APIs that generate passbook numbers.
  const lockPassbookIdGeneration = async (tx) => {
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(7411261832::bigint)::text AS lock_result
    `;
  };

  // ============================================================
  // RESPONSE TRACKING
  // ============================================================

  const out = {
    total: 0,
    inserted: 0,
    failed: 0,
    created: [],
    errors: [],

    fail(rowNo, reason) {
      this.failed++;
      this.errors.push({
        rowNo,
        error: reason,
      });
    },

    success(rowNo, order, user, scheme) {
      this.inserted++;
      this.created.push({
        rowNo,
        id: order.id,
        passbook_number: order.passbookNumber,
        passbook_series: order.passbookSeries,
        customer_id: user?.customerId || null,
        customer_name: user?.fullName || null,
        scheme_name: scheme?.planName || null,
        total_payable: order.totalPayable ? order.totalPayable.toString() : null,
      });
    },
  };

  try {
    // ============================================================
    // 1. READ REQUEST BODY
    // ============================================================

    const rawRows = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.rows)
      ? req.body.rows
      : Array.isArray(req.body?.orders)
      ? req.body.orders
      : Array.isArray(req.body?.chits)
      ? req.body.chits
      : null;

    if (!rawRows || rawRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a non-empty array of chit orders.",
      });
    }

    if (rawRows.length > MAX_BATCH_SIZE) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_BATCH_SIZE} chit orders allowed per request. Received ${rawRows.length}.`,
      });
    }

    const rows = rawRows.map((row, index) => ({
      ...(row || {}),
      rowNo: row?.rowNo ?? index + 1,
    }));

    out.total = rows.length;

    // ============================================================
    // 2. GET PASSBOOK / CHIT ORDER PREFIX CONFIGURATION
    // ============================================================

    const passbookPrefix = await prisma.amigoChitOrderPrefix.findFirst({
      where: {
        // Verify this exact title in your amigoChitOrderPrefix table
        title: { in: ["Passbook", "Chit", "Chit Order", "Order"] },
      },
    });

    if (!passbookPrefix) {
      return res.status(400).json({
        success: false,
        message: "Chit order / passbook prefix configuration not found.",
      });
    }

    // ============================================================
    // 3. PREPARE LOOKUP ARRAYS (USERS, SCHEMES, PASSBOOKS)
    // ============================================================

    const userIdsToCheck = [
      ...new Set(
        rows.map((r) => toNumOrNull(r.user_id)).filter((id) => id !== null)
      ),
    ];

    const customerIdsToCheck = [
      ...new Set(rows.map((r) => cleanStr(r.customer_id)).filter(Boolean)),
    ];

    const phonesToCheck = [
      ...new Set(
        rows
          .map((r) => cleanStr(r.phone_number).replace(/\D/g, ""))
          .filter((p) => p.length === 10)
      ),
    ];

    const schemeIdsToCheck = [
      ...new Set(
        rows.map((r) => toNumOrNull(r.scheme_id)).filter((id) => id !== null)
      ),
    ];

    const schemeNamesToCheck = [
      ...new Set(
        rows
          .map((r) => cleanStr(r.scheme_name || r.plan_name))
          .filter(Boolean)
      ),
    ];

    const manualPassbooksToCheck = [
      ...new Set(rows.map((r) => cleanStr(r.passbook_number)).filter(Boolean)),
    ];

    // ============================================================
    // 4. FETCH MATCHING USERS, SCHEMES & EXISTING PASSBOOKS
    // ============================================================

    const userOrConditions = [];
    if (userIdsToCheck.length) userOrConditions.push({ id: { in: userIdsToCheck } });
    if (customerIdsToCheck.length) {
      userOrConditions.push({ customerId: { in: customerIdsToCheck } });
    }
    if (phonesToCheck.length) {
      userOrConditions.push({ phoneNumber: { in: phonesToCheck } });
    }

    const schemeOrConditions = [];
    if (schemeIdsToCheck.length) {
      schemeOrConditions.push({ id: { in: schemeIdsToCheck } });
    }
    if (schemeNamesToCheck.length) {
      schemeNamesToCheck.forEach((name) => {
        schemeOrConditions.push({
          planName: { equals: name, mode: "insensitive" },
        });
      });
    }

    const [users, schemes, existingPassbooks] = await Promise.all([
      userOrConditions.length
        ? prisma.amigoUsers.findMany({
            where: {
              OR: userOrConditions,
              status: { not: "2" },
            },
            select: {
              id: true,
              customerId: true,
              fullName: true,
              phoneNumber: true,
            },
          })
        : [],

      schemeOrConditions.length
        ? prisma.amigoChitPlan.findMany({
            where: {
              OR: schemeOrConditions,
            },
            select: {
              id: true,
              planName: true,
              metalType: true,
              purity: true,
            },
          })
        : [],

      manualPassbooksToCheck.length
        ? prisma.amigoChitOrder.findMany({
            where: {
              passbookNumber: { in: manualPassbooksToCheck },
            },
            select: {
              passbookNumber: true,
            },
          })
        : [],
    ]);

    const userById = new Map(users.map((u) => [u.id, u]));
    const userByCustomerId = new Map(
      users.filter((u) => u.customerId).map((u) => [cleanStr(u.customerId), u])
    );
    const userByPhone = new Map(
      users.filter((u) => u.phoneNumber).map((u) => [cleanStr(u.phoneNumber), u])
    );

    const schemeById = new Map(schemes.map((s) => [s.id, s]));
    const schemeByName = new Map(
      schemes
        .filter((s) => s.planName)
        .map((s) => [cleanStr(s.planName).toLowerCase(), s])
    );

    const takenPassbooks = new Set(
      existingPassbooks.map((o) => cleanStr(o.passbookNumber))
    );

    // ============================================================
    // 5. VALIDATE AND PREPARE ALL ROWS
    // ============================================================

    const validItems = [];
    const defaultNow = new Date();

    for (const row of rows) {
      const rowNo = row.rowNo;

      // Resolve customer (by user_id -> customer_id -> phone_number)
      const rawUserId = toNumOrNull(row.user_id);
      const rawCustomerId = cleanStr(row.customer_id);
      const rawPhone = cleanStr(row.phone_number).replace(/\D/g, "");

      let user = null;
      if (rawUserId !== null) user = userById.get(rawUserId);
      else if (rawCustomerId) user = userByCustomerId.get(rawCustomerId);
      else if (rawPhone.length === 10) user = userByPhone.get(rawPhone);

      if (!user) {
        out.fail(
          rowNo,
          "Customer not found (provide a valid user_id, customer_id, or 10-digit phone_number)"
        );
        continue;
      }

      // Resolve scheme (by scheme_id -> scheme_name / plan_name)
      const rawSchemeId = toNumOrNull(row.scheme_id);
      const rawSchemeName = cleanStr(row.scheme_name || row.plan_name).toLowerCase();

      let scheme = null;
      if (rawSchemeId !== null) scheme = schemeById.get(rawSchemeId);
      else if (rawSchemeName) scheme = schemeByName.get(rawSchemeName);

      if (!scheme) {
        out.fail(
          rowNo,
          "Chit scheme not found (provide a valid scheme_id or scheme_name)"
        );
        continue;
      }

      // Validate manual passbook_number if supplied
      const requestedPassbook = cleanStr(row.passbook_number);
      if (requestedPassbook && takenPassbooks.has(requestedPassbook)) {
        out.fail(
          rowNo,
          "passbook_number already exists or is duplicated in this batch"
        );
        continue;
      }

      // Validate numbers
      const weight = toNumOrNull(row.weight);
      const todayRate = toNumOrNull(row.today_rate);
      let totalPayable = toNumOrNull(row.total_payable);

      if (weight !== null && weight < 0) {
        out.fail(rowNo, "weight cannot be negative");
        continue;
      }

      if (todayRate !== null && todayRate < 0) {
        out.fail(rowNo, "today_rate cannot be negative");
        continue;
      }

      // Compute total_payable if omitted but weight & today_rate exist
      if (totalPayable === null && weight !== null && todayRate !== null) {
        totalPayable = Number((weight * todayRate).toFixed(2));
      }

      if (totalPayable === null || totalPayable <= 0) {
        out.fail(rowNo, "Valid total_payable (> 0) is required");
        continue;
      }

      // Validate date & payment_method
      const orderDate = parseOrderDate(row.date, defaultNow);
      if (!orderDate) {
        out.fail(rowNo, "Invalid date format");
        continue;
      }

      const paymentMethod = normalizePaymentMethod(row.payment_method);
      if (!paymentMethod) {
        out.fail(
          rowNo,
          "Invalid payment_method (use 0/Manual/ZERO or 1/Automatic/ONE)"
        );
        continue;
      }

      if (requestedPassbook) {
        takenPassbooks.add(requestedPassbook);
      }

      validItems.push({
        rowNo,
        user,
        scheme,
        requestedPassbook: requestedPassbook || null,
        salesPerson: toNull(row.sales_person),
        orderDate,
        orderTime: cleanStr(row.time) || defaultNow.toTimeString().slice(0, 8),
        weight,
        todayRate,
        totalPayable,
        paymentMode: cleanStr(row.payment_mode) || "CASH",
        paymentMethod,
        status: cleanStr(row.status) || "1",
      });
    }

    // ============================================================
    // 6. BULK INSERT
    // ============================================================

    if (validItems.length > 0) {
      const autoCount = validItems.filter((i) => !i.requestedPassbook).length;

      try {
        const insertedOrders = await prisma.$transaction(
          async (tx) => {
            await lockPassbookIdGeneration(tx);

            const now = new Date();
            const allocated =
              autoCount > 0
                ? await allocatePassbookNumbers(tx, passbookPrefix, autoCount, now)
                : [];

            let allocIdx = 0;

            const ordersPayload = validItems.map((item) => {
              if (item.requestedPassbook) {
                return buildChitOrderPayload(
                  item,
                  item.requestedPassbook,
                  null,
                  now
                );
              }
              const nextAlloc = allocated[allocIdx++];
              return buildChitOrderPayload(
                item,
                nextAlloc.passbookNumber,
                nextAlloc.passbookSeries,
                now
              );
            });

            await tx.amigoChitOrder.createMany({
              data: ordersPayload,
            });

            const passbookNumbers = ordersPayload.map((o) => o.passbookNumber);

            const savedOrders = await tx.amigoChitOrder.findMany({
              where: {
                passbookNumber: { in: passbookNumbers },
              },
              select: {
                id: true,
                passbookNumber: true,
                passbookSeries: true,
                totalPayable: true,
              },
            });

            const orderByPassbook = new Map(
              savedOrders.map((o) => [o.passbookNumber, o])
            );

            return validItems.map((item, index) => {
              const passbookNo = ordersPayload[index].passbookNumber;
              const saved = orderByPassbook.get(passbookNo);

              if (!saved) {
                throw new Error(
                  `Could not find inserted chit order for row ${item.rowNo}`
                );
              }

              return {
                rowNo: item.rowNo,
                order: saved,
                user: item.user,
                scheme: item.scheme,
              };
            });
          },
          { timeout: 60000 }
        );

        insertedOrders.forEach((entry) => {
          out.success(entry.rowNo, entry.order, entry.user, entry.scheme);
        });
      } catch (bulkError) {
        console.error("Bulk chit order insertion failed:", bulkError);

        // ========================================================
        // 7. FALLBACK: PROCESS EACH VALID ROW INDIVIDUALLY
        // ========================================================

        for (const item of validItems) {
          try {
            const savedOrder = await prisma.$transaction(
              async (tx) => {
                await lockPassbookIdGeneration(tx);

                const now = new Date();
                let passbookNumber = item.requestedPassbook;
                let passbookSeries = null;

                if (!passbookNumber) {
                  const [allocated] = await allocatePassbookNumbers(
                    tx,
                    passbookPrefix,
                    1,
                    now
                  );
                  passbookNumber = allocated.passbookNumber;
                  passbookSeries = allocated.passbookSeries;
                }

                const payload = buildChitOrderPayload(
                  item,
                  passbookNumber,
                  passbookSeries,
                  now
                );

                return tx.amigoChitOrder.create({
                  data: payload,
                  select: {
                    id: true,
                    passbookNumber: true,
                    passbookSeries: true,
                    totalPayable: true,
                  },
                });
              },
              { timeout: 30000 }
            );

            out.success(item.rowNo, savedOrder, item.user, item.scheme);
          } catch (rowError) {
            console.error(`Chit order row ${item.rowNo} failed:`, rowError);

            if (rowError.code === "P2002") {
              const target = Array.isArray(rowError.meta?.target)
                ? rowError.meta.target.join(", ")
                : rowError.meta?.target || "unique field";

              out.fail(item.rowNo, `Duplicate value for ${target}`);
            } else {
              out.fail(
                item.rowNo,
                rowError.message || "Failed to create chit order"
              );
            }
          }
        }
      }
    }

    // ============================================================
    // 8. FINAL RESPONSE
    // ============================================================

    return res.status(out.inserted > 0 ? 201 : 400).json({
      success: out.inserted > 0,
      message: `Bulk chit order upload completed: ${out.inserted} created, ${out.failed} failed`,
      maxBatchSize: MAX_BATCH_SIZE,
      total: out.total,
      inserted: out.inserted,
      failed: out.failed,
      data: out.created,
      errors: out.errors,
    });
  } catch (error) {
    console.error("Bulk chit order create API error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to process bulk chit order upload",
      error: error.message,
    });
  }
});

// // Adjust prisma / router imports to match your project structure
// const cleanStr = (val) =>
//   val === undefined || val === null ? "" : String(val).trim();

const toIntOrNull = (val) => {
  const s = cleanStr(val);
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) ? n : null;
};

// const toNumOrNull = (val) => {
//   const s = cleanStr(val);
//   if (!s) return null;
//   const n = Number(s);
//   return Number.isFinite(n) ? n : null;
// };

// Parses "YYYY-MM-DD" into UTC Date for Prisma @db.Date
const parseDateOnly = (val) => {
  const s = cleanStr(val);
  if (!s) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (match) {
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    );
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Parses "HH:mm:ss" (or "HH:mm") into Date for Prisma @db.Time
const parseTimeOnly = (val) => {
  const s = cleanStr(val) || "10:00:00";
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const ss = Number(match[3] ?? 0);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return new Date(Date.UTC(1970, 0, 1, hh, mm, ss));
};

const parsePaymentModeObj = (val, fallbackMethod, receiptNumber) => {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val;
  }
  if (typeof val === "string" && cleanStr(val)) {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return {
    mode: fallbackMethod,
    ...(receiptNumber ? { receipt_no: receiptNumber } : {}),
  };
};

// Ensure these match your Prisma `enum chitPaymentMethod` values exactly
const ALLOWED_PAYMENT_METHODS = new Set([
  "cash",
  "upi",
  "card",
  "bank_transfer",
  "online",
]);

router.post("/chit-transaction/bulk-upload", async (req, res) => {
  const MAX_BATCH_SIZE = 200;

  // Advisory lock key for concurrent instno / payment bulk inserts
  const lockChitTransactionInsert = async (tx) => {
    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(7411261832::bigint)::text AS lock_result
    `;
  };

  const out = {
    total: 0,
    inserted: 0,
    failed: 0,
    created: [],
    errors: [],

    fail(rowNo, reason) {
      this.failed++;
      this.errors.push({ rowNo, error: reason });
    },

    success(rowNo, info) {
      this.inserted++;
      this.created.push({ rowNo, ...info });
    },
  };

  try {
    // ============================================================
    // 1. READ REQUEST BODY
    // ============================================================
    const rawRows = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.rows)
      ? req.body.rows
      : Array.isArray(req.body?.transactions)
      ? req.body.transactions
      : Array.isArray(req.body?.payments)
      ? req.body.payments
      : null;

    if (!rawRows || rawRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a non-empty array of chit payment rows.",
      });
    }

    if (rawRows.length > MAX_BATCH_SIZE) {
      return res.status(400).json({
        success: false,
        message: `Maximum ${MAX_BATCH_SIZE} rows allowed per request. Received ${rawRows.length}.`,
      });
    }

    const rows = rawRows.map((row, index) => ({
      ...(row || {}),
      rowNo: row?.rowNo ?? index + 1,
    }));

    out.total = rows.length;

    // ============================================================
    // 2. BATCH-FETCH CHIT ORDERS & EXISTING RECEIPTS
    // ============================================================
    const orderIdsToCheck = [
      ...new Set(rows.map((r) => toIntOrNull(r.chit_order_id)).filter(Boolean)),
    ];

    const passbooksToCheck = [
      ...new Set(rows.map((r) => cleanStr(r.passbook_number)).filter(Boolean)),
    ];

    const receiptNumbersToCheck = [
      ...new Set(rows.map((r) => cleanStr(r.receipt_number)).filter(Boolean)),
    ];

    const [ordersById, ordersByPassbook, existingReceipts] = await Promise.all([
      orderIdsToCheck.length
        ? prisma.amigoChitOrder.findMany({
            where: { id: { in: orderIdsToCheck } },
            select: {
              id: true,
              passbookNumber: true,
              userId: true,
              salesPerson: true,
              status: true,
            },
          })
        : [],
      passbooksToCheck.length
        ? prisma.amigoChitOrder.findMany({
            where: { passbookNumber: { in: passbooksToCheck } },
            select: {
              id: true,
              passbookNumber: true,
              userId: true,
              salesPerson: true,
              status: true,
            },
          })
        : [],
      receiptNumbersToCheck.length
        ? prisma.amigoChitOrdersPayments.findMany({
            where: { receiptNumber: { in: receiptNumbersToCheck } },
            select: { receiptNumber: true },
          })
        : [],
    ]);

    const orderByIdMap = new Map(ordersById.map((o) => [o.id, o]));
    const orderByPassbookMap = new Map(
      ordersByPassbook.map((o) => [cleanStr(o.passbookNumber), o])
    );
    const takenReceipts = new Set(
      existingReceipts.map((r) => cleanStr(r.receiptNumber))
    );

    // ============================================================
    // 3. VALIDATE ROWS
    // ============================================================
    const validItems = [];

    for (const row of rows) {
      const rowNo = row.rowNo;
      const orderIdInput = toIntOrNull(row.chit_order_id);
      const passbookInput = cleanStr(row.passbook_number);

      if (!orderIdInput && !passbookInput) {
        out.fail(rowNo, "chit_order_id or passbook_number is required");
        continue;
      }

      // Resolve chit order
      let chitOrder = null;
      if (orderIdInput) {
        chitOrder = orderByIdMap.get(orderIdInput) || null;
      } else {
        chitOrder = orderByPassbookMap.get(passbookInput) || null;
      }

      if (!chitOrder) {
        out.fail(
          rowNo,
          `Chit order not found for ${
            orderIdInput ? `id=${orderIdInput}` : `passbook=${passbookInput}`
          }`
        );
        continue;
      }

      if (
        orderIdInput &&
        passbookInput &&
        cleanStr(chitOrder.passbookNumber) &&
        cleanStr(chitOrder.passbookNumber) !== passbookInput
      ) {
        out.fail(
          rowNo,
          `chit_order_id (${orderIdInput}) does not match passbook_number (${passbookInput})`
        );
        continue;
      }

      const paidDate = parseDateOnly(row.paid_date);
      if (!paidDate) {
        out.fail(rowNo, "Valid paid_date (YYYY-MM-DD) is required");
        continue;
      }

      const dueDate = parseDateOnly(row.due_date || row.paid_date);
      if (!dueDate) {
        out.fail(rowNo, "Valid due_date (YYYY-MM-DD) is required");
        continue;
      }

      const timeObj = parseTimeOnly(row.time);
      if (!timeObj) {
        out.fail(rowNo, "Valid time (HH:mm:ss) is required");
        continue;
      }

      const amountNum = toNumOrNull(row.amount);
      if (amountNum === null || amountNum <= 0) {
        out.fail(rowNo, "Valid positive amount is required");
        continue;
      }

      const todayRateNum = toNumOrNull(row.today_rate);
      if (row.today_rate !== undefined && row.today_rate !== null && cleanStr(row.today_rate) !== "" && (todayRateNum === null || todayRateNum <= 0)) {
        out.fail(rowNo, "today_rate must be a positive number");
        continue;
      }

      let weightNum = toNumOrNull(row.weight);
      if (weightNum !== null && weightNum < 0) {
        out.fail(rowNo, "weight cannot be negative");
        continue;
      }
      // Auto-calculate weight if blank and today_rate > 0
      if (weightNum === null && todayRateNum && todayRateNum > 0) {
        weightNum = Number((amountNum / todayRateNum).toFixed(3));
      }

      const paymentMethod = cleanStr(row.payment_method).toLowerCase();
      if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
        out.fail(
          rowNo,
          `Invalid payment_method "${paymentMethod}". Allowed: ${[
            ...ALLOWED_PAYMENT_METHODS,
          ].join(", ")}`
        );
        continue;
      }

      const receiptNumber = cleanStr(row.receipt_number).slice(0, 25) || null;
      if (receiptNumber && takenReceipts.has(receiptNumber)) {
        out.fail(
          rowNo,
          `Receipt number "${receiptNumber}" already exists or is duplicated in this batch`
        );
        continue;
      }
      if (receiptNumber) takenReceipts.add(receiptNumber);

      const paymentModeObj = parsePaymentModeObj(
        row.payment_mode,
        paymentMethod,
        receiptNumber
      );
      if (!paymentModeObj) {
        out.fail(rowNo, "payment_mode must be a valid JSON object");
        continue;
      }

      const collectedBy = cleanStr(row.collected_by).slice(0, 50);
      if (!collectedBy) {
        out.fail(rowNo, "collected_by is required");
        continue;
      }

      const salesPerson = (
        cleanStr(row.sales_person) ||
        cleanStr(chitOrder.salesPerson) ||
        collectedBy
      ).slice(0, 50);

      const instnoInput = toIntOrNull(row.instno);
      if (row.instno !== undefined && row.instno !== null && cleanStr(row.instno) !== "" && (!instnoInput || instnoInput <= 0)) {
        out.fail(rowNo, "instno must be a positive integer");
        continue;
      }

      const paidDateStr = paidDate.toISOString().slice(0, 10);

      validItems.push({
        rowNo,
        chitOrder,
        paidDate,
        paidDateStr,
        dueDate,
        timeObj,
        amountStr: amountNum.toFixed(2),
        todayRateStr: todayRateNum !== null ? todayRateNum.toFixed(2) : null,
        weightStr: weightNum !== null ? weightNum.toFixed(3) : null,
        paymentMethod,
        paymentModeObj,
        collectedBy,
        salesPerson,
        instnoInput,
        receiptSeries: toIntOrNull(row.receipt_series),
        receiptNumber,
        receiptRefNo: cleanStr(row.receipt_ref_no).slice(0, 25) || null,
        transactionId: cleanStr(row.transaction_id) || null,
        employeeId: toIntOrNull(row.employee_id),
        createdBy: toIntOrNull(row.employee_id) ?? req.user?.id ?? null,
        paymentStatus: toIntOrNull(row.payment_status) ?? 1,
        remarks: cleanStr(row.remarks) || null,
      });
    }

    // Helper to build DB payloads for both tables
    const buildPayloads = (item, resolvedInstno) => {
      const transactionData = {
        chitOrderId: item.chitOrder.id,
        paidDate: item.paidDate,
        dueDate: item.dueDate,
        time: item.timeObj,
        amount: item.amountStr,
        weight: item.weightStr,
        todayRate: item.todayRateStr,
        paymentMethod: item.paymentMethod,
        paymentMode: item.paymentModeObj,
        collectedBy: item.collectedBy,
        salesPerson: item.salesPerson,
      };

      const orderPaymentData = {
        orderId: item.chitOrder.id,
        instno: resolvedInstno,
        receiptSeries: item.receiptSeries,
        orderNumber: cleanStr(item.chitOrder.passbookNumber).slice(0, 25) || null,
        receiptNumber: item.receiptNumber,
        employeeId: item.employeeId,
        customerId: String(item.chitOrder.userId).slice(0, 11),
        amount: item.amountStr.slice(0, 25),
        goldRate: item.todayRateStr ? item.todayRateStr.slice(0, 25) : null,
        goldWeight: item.weightStr ? item.weightStr.slice(0, 25) : null,
        paymentGatewayType: item.paymentMethod.slice(0, 25),
        transactionId: item.transactionId,
        paymentMode: item.paymentMethod.slice(0, 25),
        paymentStatus: item.paymentStatus,
        remarks: item.remarks,
        paidBy: "1",
        created: item.paidDateStr.slice(0, 25),
        receiptRefNo: item.receiptRefNo,
        createdBy: item.createdBy,
        splitPayments: JSON.stringify(item.paymentModeObj).slice(0, 255),
        salesperson: item.salesPerson,
        source: "bulk-upload",
      };

      return { transactionData, orderPaymentData };
    };

    // ============================================================
    // 4. BULK INSERT IN TRANSACTION
    // ============================================================
    if (validItems.length > 0) {
      try {
        const insertedRecords = await prisma.$transaction(
          async (tx) => {
            await lockChitTransactionInsert(tx);

            const affectedOrderIds = [
              ...new Set(validItems.map((i) => i.chitOrder.id)),
            ];

            // Find current max instno per chit order to auto-increment when omitted
            const existingMaxInstnos = await tx.amigoChitOrdersPayments.groupBy({
              by: ["orderId"],
              where: { orderId: { in: affectedOrderIds } },
              _max: { instno: true },
            });

            const nextInstnoMap = new Map(
              existingMaxInstnos.map((row) => [
                row.orderId,
                row._max.instno || 0,
              ])
            );

            const txPayloads = [];
            const paymentPayloads = [];
            const summary = [];

            for (const item of validItems) {
              const currentMax = nextInstnoMap.get(item.chitOrder.id) || 0;
              const resolvedInstno = item.instnoInput ?? currentMax + 1;

              nextInstnoMap.set(
                item.chitOrder.id,
                Math.max(currentMax, resolvedInstno)
              );

              const { transactionData, orderPaymentData } = buildPayloads(
                item,
                resolvedInstno
              );

              txPayloads.push(transactionData);
              paymentPayloads.push(orderPaymentData);

              summary.push({
                rowNo: item.rowNo,
                chitOrderId: item.chitOrder.id,
                passbookNumber: item.chitOrder.passbookNumber,
                receiptNumber: item.receiptNumber,
                instno: resolvedInstno,
                amount: item.amountStr,
              });
            }

            await tx.amigoChitTransaction.createMany({
              data: txPayloads,
            });

            await tx.amigoChitOrdersPayments.createMany({
              data: paymentPayloads,
            });

            return summary;
          },
          { timeout: 60000 }
        );

        insertedRecords.forEach((entry) => out.success(entry.rowNo, entry));
      } catch (bulkError) {
        console.error("Bulk chit transaction insert failed:", bulkError);

        // ========================================================
        // 5. FALLBACK: PROCESS EACH VALID ROW INDIVIDUALLY
        // ========================================================
        for (const item of validItems) {
          try {
            const saved = await prisma.$transaction(
              async (tx) => {
                await lockChitTransactionInsert(tx);

                let resolvedInstno = item.instnoInput;
                if (!resolvedInstno) {
                  const agg = await tx.amigoChitOrdersPayments.aggregate({
                    where: { orderId: item.chitOrder.id },
                    _max: { instno: true },
                  });
                  resolvedInstno = (agg._max.instno || 0) + 1;
                }

                const { transactionData, orderPaymentData } = buildPayloads(
                  item,
                  resolvedInstno
                );

                const createdTx = await tx.amigoChitTransaction.create({
                  data: transactionData,
                });

                const createdPayment = await tx.amigoChitOrdersPayments.create({
                  data: orderPaymentData,
                });

                return {
                  transactionId: createdTx.id,
                  orderPaymentId: createdPayment.id,
                  chitOrderId: item.chitOrder.id,
                  passbookNumber: item.chitOrder.passbookNumber,
                  receiptNumber: item.receiptNumber,
                  instno: resolvedInstno,
                  amount: item.amountStr,
                };
              },
              { timeout: 30000 }
            );

            out.success(item.rowNo, saved);
          } catch (rowError) {
            console.error(`Row ${item.rowNo} failed:`, rowError);
            out.fail(
              item.rowNo,
              rowError.message || "Failed to insert chit payment"
            );
          }
        }
      }
    }

    // ============================================================
    // 6. RESPONSE
    // ============================================================
    return res.status(out.inserted > 0 ? 201 : 400).json({
      success: out.inserted > 0,
      message: `Bulk chit payment upload completed: ${out.inserted} created, ${out.failed} failed`,
      maxBatchSize: MAX_BATCH_SIZE,
      total: out.total,
      inserted: out.inserted,
      failed: out.failed,
      data: out.created,
      errors: out.errors,
    });
  } catch (error) {
    console.error("Bulk chit transaction API error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to process bulk chit payment upload",
      error: error.message,
    });
  }
});

module.exports = router