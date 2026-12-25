const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const router = express.Router();
const prisma = require("../prisma");
const { requireWebUserAuth } = require("../middleware/webAuth");
const { sendEmail } = require("../utils/otpService");
const { createActivityLog } = require("../utils/activityLogger");
const { sendNotification } = require("../utils/otpService2");
const net = require("net");

// ======================================================
// HELPERS
// ======================================================

function cleanString(value) {
  if (value === undefined || value === null) {
    return "";
  }

  return String(value).trim();
}

function generateCustomerId() {
  return `CUS${Date.now()}${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;
}

function generateReferralKey() {
  return crypto.randomBytes(8).toString("hex");
}

// ======================================================
// WEB CUSTOMER REGISTER
// POST /web-auth/register
// ======================================================

// router.post("/register", async (req, res) => {
//   try {
//     // ==================================================
//     // FORM DATA
//     // ==================================================

//     const fullName = cleanString(req.body.fullName);

//     const phoneCode = cleanString(req.body.phoneCode || "+91");

//     const phoneNumber = cleanString(req.body.phoneNumber);

//     const email = cleanString(req.body.email).toLowerCase();

//     const password = cleanString(req.body.password);

//     // const source="ECOMMERCE";

//     const termsAccepted = req.body.termsAccepted;

//     // ==================================================
//     // VALIDATION
//     // ==================================================

//     if (!fullName) {
//       return res.status(400).json({
//         success: false,
//         message: "Full name is required",
//       });
//     }

//     if (!phoneCode) {
//       return res.status(400).json({
//         success: false,
//         message: "Phone code is required",
//       });
//     }

//     if (!phoneNumber) {
//       return res.status(400).json({
//         success: false,
//         message: "Mobile number is required",
//       });
//     }

//     if (!/^\d{10}$/.test(phoneNumber)) {
//       return res.status(400).json({
//         success: false,
//         message: "Enter a valid 10 digit mobile number",
//       });
//     }

//     if (!email) {
//       return res.status(400).json({
//         success: false,
//         message: "Email address is required",
//       });
//     }

//     const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

//     if (!emailRegex.test(email)) {
//       return res.status(400).json({
//         success: false,
//         message: "Enter a valid email address",
//       });
//     }

//     if (!password) {
//       return res.status(400).json({
//         success: false,
//         message: "Password is required",
//       });
//     }

//     if (password.length < 6) {
//       return res.status(400).json({
//         success: false,
//         message: "Password must contain at least 6 characters",
//       });
//     }

//     if (
//       termsAccepted !== true &&
//       termsAccepted !== "true" &&
//       termsAccepted !== 1 &&
//       termsAccepted !== "1"
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: "Please accept the Terms & Conditions",
//       });
//     }

//     // ==================================================
//     // CHECK EXISTING PHONE
//     // ==================================================

//     const existingPhone = await prisma.amigoUsers.findUnique({
//       where: { phoneNumber },
//     });

//     if (existingPhone) {
//       return res.status(409).json({
//         success: false,
//         message: "Mobile number is already registered",
//       });
//     }

//     // ==================================================
//     // CHECK EXISTING EMAIL
//     // ==================================================

//     const existingEmail = await prisma.amigoUsers.findFirst({
//       where: { email },
//     });

//     if (existingEmail) {
//       return res.status(409).json({
//         success: false,
//         message: "Email address is already registered",
//       });
//     }

//     // ==================================================
//     // HASH PASSWORD
//     // ==================================================

//     const hashedPassword = await bcrypt.hash(password, 10);

//     // ==================================================
//     // CREATE USER + PROFILE
//     // ==================================================

//     const result = await prisma.$transaction(async (tx) => {
//       const user = await tx.amigoUsers.create({
//         data: {
//           customerId: generateCustomerId(),

//           fullName,

//           email,

//           phoneCode,
//           phoneNumber,

//           password: hashedPassword,

//           referralKey: generateReferralKey(),

//           status: "1",
//           isVerified: "0",
//           created: new Date(),
//           modified: new Date(),
//         },
//       });

//       // Empty profile row — birthDate/gender not collected at signup
//       const profile = await tx.amigoUserProfile.create({
//         data: {
//           userId: user.id,
//         },
//       });

//       return { user, profile };
//     });

//     // ==================================================
//     // RESPONSE
//     // ==================================================

//     return res.status(201).json({
//       success: true,
//       message: "Registration successful",

//       data: {
//         id: result.user.id,
//         customerId: result.user.customerId,

//         fullName: result.user.fullName,

//         email: result.user.email,

//         phoneCode: result.user.phoneCode,
//         phoneNumber: result.user.phoneNumber,

//         status: result.user.status,
//         isVerified: result.user.isVerified,
//         created: result.user.created,
//       },
//     });
//   } catch (error) {
//     console.error("WEB CUSTOMER REGISTER ERROR:", error);

//     if (error?.code === "P2002") {
//       return res.status(409).json({
//         success: false,
//         message: "Mobile number, email, or customer ID already exists",
//       });
//     }

//     return res.status(500).json({
//       success: false,
//       message: "Unable to register customer",
//     });
//   }
// });

// router.post("/verify-register-otp", async (req, res) => {
//   try {
//     const { user_id, phone_number, otp } = req.body;

//     if (!user_id) {
//       return res.status(400).json({
//         success: false,
//         message: "User ID is required.",
//       });
//     }

//     if (!phone_number) {
//       return res.status(400).json({
//         success: false,
//         message: "Phone number is required.",
//       });
//     }

//     if (!otp) {
//       return res.status(400).json({
//         success: false,
//         message: "OTP is required.",
//       });
//     }

//     const cleanMobile = String(phone_number).replace(/\D/g, "").slice(-10);

//     if (cleanMobile.length !== 10) {
//       return res.status(400).json({
//         success: false,
//         message: "Valid 10-digit phone number is required.",
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: Number(user_id) },
//     });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found.",
//       });
//     }

//     if (String(user.phoneNumber) !== cleanMobile) {
//       return res.status(400).json({
//         success: false,
//         message: "Phone number does not match the user.",
//       });
//     }

//     if (String(user.isVerified) === "1") {
//       return res.status(400).json({
//         success: false,
//         message: "Phone number is already verified.",
//       });
//     }

//     // Hardcoded dev OTP — see earlier discussion on replacing this
//     if (String(otp) !== "1234") {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid OTP.",
//       });
//     }

//     const updatedUser = await prisma.amigoUsers.update({
//       where: { id: user.id },
//       data: {
//         isVerified: "1",
//         modified: new Date(),
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Phone number verified successfully.",

//       data: {
//         id: updatedUser.id,
//         customerId: updatedUser.customerId,
//         fullName: updatedUser.fullName,
//         email: updatedUser.email,
//         phoneCode: updatedUser.phoneCode,
//         phoneNumber: updatedUser.phoneNumber,
//         status: updatedUser.status,
//         isVerified: updatedUser.isVerified,
//       },
//     });
//   } catch (error) {
//     console.error("VERIFY REGISTER OTP ERROR:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Unable to verify OTP.",
//     });
//   }
// });

// // ======================================================
// // LOGIN — STEP 1: CHECK IDENTIFIER
// // POST /web-auth/login/check
// // ======================================================

// router.post("/login/check", async (req, res) => {
//   try {
//     const identifier = cleanString(req.body.identifier);

//     if (!identifier) {
//       return res.status(400).json({
//         success: false,
//         message: "Email address or phone number is required",
//       });
//     }

//     const isMobile = /^[6-9]\d{9}$/.test(identifier);
//     const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

//     if (!isMobile && !isEmail) {
//       return res.status(400).json({
//         success: false,
//         message: "Enter a valid email address or 10-digit phone number",
//       });
//     }

//     const user = await prisma.amigoUsers.findFirst({
//       where: isMobile
//         ? { phoneNumber: identifier }
//         : { email: identifier.toLowerCase() },
//     });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "No account found. Please sign up first.",
//       });
//     }

//     // Hardcoded dev OTP — same "1234" convention as /verify-register-otp.
//     // Swap for a real generator + SMS/email send when ready.
//     return res.status(200).json({
//       success: true,
//       message: "OTP sent successfully",
//       data: {
//         id: user.id,
//         phoneNumber: user.phoneNumber,
//         email: user.email,
//         fullName: user.fullName,
//       },
//     });
//   } catch (error) {
//     console.error("LOGIN CHECK ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Unable to process login. Please try again.",
//     });
//   }
// });

// router.post("/verify-login-otp", async (req, res) => {
//   try {
//     const { user_id, identifier, otp, device_diagnostics_info = {} } = req.body;

//     if (!user_id) {
//       return res
//         .status(400)
//         .json({ success: false, message: "User ID is required." });
//     }
//     if (!identifier) {
//       return res.status(400).json({
//         success: false,
//         message: "Email or phone number is required.",
//       });
//     }
//     if (!otp) {
//       return res
//         .status(400)
//         .json({ success: false, message: "OTP is required." });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: Number(user_id) },
//     });

//     if (!user) {
//       return res
//         .status(404)
//         .json({ success: false, message: "User not found." });
//     }

//     const isMobile = /^[6-9]\d{9}$/.test(identifier);
//     const matches = isMobile
//       ? String(user.phoneNumber) === identifier
//       : String(user.email).toLowerCase() === identifier.toLowerCase();

//     if (!matches) {
//       return res.status(400).json({
//         success: false,
//         message: "Email/phone number does not match the user.",
//       });
//     }

//     // Hardcoded dev OTP
//     if (String(otp) !== "1234") {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid OTP.",
//       });
//     }

//     let ip = req.ip || req.socket?.remoteAddress || null;

//     if (ip?.startsWith("::ffff:")) {
//       ip = ip.substring(7);
//     }

//     const ipV4 = net.isIPv4(ip) ? ip : null;

//     const ipV6 = net.isIPv6(ip) ? ip : null;

//     // Create JWT after successful OTP verification
//     const token = jwt.sign(
//       {
//         id: user.id,
//         customerId: user.customerId,
//         email: user.email,
//         phoneNumber: user.phoneNumber,
//       },
//       process.env.JWT_SECRET,
//       {
//         expiresIn: "7d",
//       },
//     );

//     await createActivityLog({
//       userId: user.id,
//       activity: "LOGIN",
//       source: "WEBSITE",

//       requestInfo: {
//         ip_v4: ipV4,
//         ip_v6: ipV6,
//         user_agent: device_diagnostics_info.user_agent || req.headers["user-agent"] || null,
//         device_id: device_diagnostics_info.device_id || null,
//         device_model: device_diagnostics_info.device_model || null,
//         device_type: device_diagnostics_info.device_type || null,
//         os_version: device_diagnostics_info.os_version || null,
//         platform: device_diagnostics_info.platform || null,
//         browser: device_diagnostics_info.browser || null,
//         browser_version: device_diagnostics_info.browser_version || null,
//         screen_resolution: device_diagnostics_info.screen_resolution || null,
//         language: device_diagnostics_info.language || null,
//         timezone: device_diagnostics_info.timezone || null,
//         device_memory: device_diagnostics_info.device_memory ?? null,
//         cpu_cores: device_diagnostics_info.cpu_cores ?? null,
//         app_version: device_diagnostics_info.app_version || null,
//         latitude: device_diagnostics_info.latitude ?? null,
//         longitude: device_diagnostics_info.longitude ?? null,
//       },
//     });

//     return res.status(200).json({
//       success: true,
//       message: "Login successful.",
//       token,
//       data: {
//         id: user.id,
//         customerId: user.customerId,
//         fullName: user.fullName,
//         email: user.email,
//         phoneCode: user.phoneCode,
//         phoneNumber: user.phoneNumber,
//         isVerified: user.isVerified,
//       },
//     });
//   } catch (error) {
//     console.error("VERIFY LOGIN OTP ERROR:", error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Unable to verify OTP." });
//   }
// });

// router.post("/login/password", async (req, res) => {
//   try {
//     const { identifier, password } = req.body;

//     if (!identifier || !password) {
//       return res.status(400).json({
//         success: false,
//         message: "Identifier and password are required.",
//       });
//     }

//     const isMobile = /^[6-9]\d{9}$/.test(identifier);
//     const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

//     const user = await prisma.amigoUsers.findFirst({
//       where: isMobile
//         ? { phoneNumber: identifier }
//         : { email: identifier.toLowerCase() },
//     });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "No account found. Please sign up first.",
//       });
//     }

//     // FIX: Use bcrypt.compare to properly check against hashed database passwords
//     const passwordMatch = await bcrypt.compare(password, user.password);

//     if (!passwordMatch) {
//       return res.status(400).json({
//         success: false,
//         message: "Incorrect password. Please try again.",
//       });
//     }

//     const token = jwt.sign(
//       {
//         id: user.id,
//         customerId: user.customerId,
//         email: user.email,
//         phoneNumber: user.phoneNumber,
//       },
//       process.env.JWT_SECRET,
//       { expiresIn: "7d" }
//     );

//     return res.status(200).json({
//       success: true,
//       message: "Login successful.",
//       token,
//       data: {
//         id: user.id,
//         customerId: user.customerId,
//         fullName: user.fullName,
//         email: user.email,
//         phoneCode: user.phoneCode,
//         phoneNumber: user.phoneNumber,
//         isVerified: user.isVerified,
//       },
//     });
//   } catch (error) {
//     console.error("PASSWORD LOGIN ERROR:", error);
//     return res.status(500).json({ success: false, message: "Unable to process login." });
//   }
// });




//======================================================
// CHANGE PHONE NUMBER OTP REQUEST & VERIFY
//=====================================================

// ============================================================
// STEPS FOR CHANGE PHONE NUMBER
// ============================================================
//
// PURPOSE:
// These two APIs are used together to securely change the
// currently logged-in user's phone number.
//
// AUTHENTICATION:
// - Both APIs require a valid Web User JWT token.
// - User ID is taken from req.amigoUsers.id.
// - Do NOT send userId in the request body.
//
// ------------------------------------------------------------
// STEP 1: REQUEST OTP
// API:
// POST /account/change-phone/request-otp
// ------------------------------------------------------------
//
// This API is used to request an OTP for the verification process.
//
// PURPOSE OPTIONS:
//
// 1. CURRENT_PHONE
//    - Sends an OTP to the user's current phone number.
//    - Used to verify ownership of the existing phone number.
//
//    Request:
//    {
//      "purpose": "CURRENT_PHONE"
//    }
//
// 2. CURRENT_EMAIL
//    - Sends an OTP to the user's current email address.
//    - Used when the user chooses email verification.
//
//    Request:
//    {
//      "purpose": "CURRENT_EMAIL"
//    }
//
// 3. NEW_PHONE
//    - Sends an OTP to the new phone number.
//    - This can only be requested after the current phone/email
//      has been successfully verified.
//    - Requires currentVerificationToken.
//
//    Request:
//    {
//      "purpose": "NEW_PHONE",
//      "newPhoneNumber": "9123456789",
//      "currentVerificationToken": "TOKEN"
//    }
//
// ------------------------------------------------------------
// STEP 2: VERIFY OTP
// API:
// POST /account/change-phone/verify-otp
// ------------------------------------------------------------
//
// This API verifies the OTP received by the user.
//
// PURPOSE OPTIONS:
//
// 1. CURRENT_PHONE
//    - Verifies the OTP sent to the current phone number.
//    - On success, returns currentVerificationToken.
//
//    Request:
//    {
//      "purpose": "CURRENT_PHONE",
//      "otp": "1234"
//    }
//
// 2. CURRENT_EMAIL
//    - Verifies the OTP sent to the current email address.
//    - On success, returns currentVerificationToken.
//
//    Request:
//    {
//      "purpose": "CURRENT_EMAIL",
//      "otp": "654321"
//    }
//
// 3. NEW_PHONE
//    - Verifies the OTP sent to the new phone number.
//    - Requires newPhoneVerificationToken.
//    - On successful verification, the user's phone number
//      is updated in the database.
//
//    Request:
//    {
//      "purpose": "NEW_PHONE",
//      "otp": "1234",
//      "newPhoneNumber": "9123456789",
//      "newPhoneVerificationToken": "TOKEN"
//    }
//
// ------------------------------------------------------------
// COMPLETE FLOW:
//
// 1. User logs in and receives the normal JWT token.
//
// 2. Call REQUEST OTP with:
//      purpose = CURRENT_PHONE
//    OR
//      purpose = CURRENT_EMAIL
//
// 3. Call VERIFY OTP with the received OTP.
//
// 4. After successful verification, API returns:
//      currentVerificationToken
//
// 5. Call REQUEST OTP with:
//      purpose = NEW_PHONE
//      newPhoneNumber
//      currentVerificationToken
//
// 6. API sends OTP to the new phone number and returns:
//      newPhoneVerificationToken
//
// 7. Call VERIFY OTP with:
//      purpose = NEW_PHONE
//      otp
//      newPhoneNumber
//      newPhoneVerificationToken
//
// 8. After successful verification, the new phone number is
//    updated for the authenticated user.
//
// ------------------------------------------------------------
// IMPORTANT:
// - User ID always comes from req.amigoUsers.id.
// - userId must NOT be accepted from the request body.
// - Current verification token expires after 10 minutes.
// - New phone verification token expires after 10 minutes.
// - Development OTP is currently "1234" for phone verification.
// - Remove devOtp from API responses before production.
// ============================================================
// router.post(
//   "/account/change-phone/request-otp",
//   requireWebUserAuth,
//   async (req, res) => {
//     try {
//       const user = req.amigoUsers;

//       const purpose = String(req.body.purpose || "")
//         .trim()
//         .toUpperCase();

//       /*
//       |--------------------------------------------------------------------------
//       | CURRENT PHONE OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "CURRENT_PHONE") {
//         if (!user.phoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message: "Current phone number is not available.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | DEVELOPMENT OTP
//         |--------------------------------------------------------------------------
//         | Currently using 1234.
//         | Replace with your SMS service later.
//         */

//         const otp = "1234";

//         console.log(
//           `CHANGE PHONE - CURRENT PHONE OTP for ${user.phoneNumber}: ${otp}`,
//         );

//         return res.status(200).json({
//           success: true,
//           message: "OTP sent successfully to your current phone number.",
//           data: {
//             purpose: "CURRENT_PHONE",
//             phoneNumber: user.phoneNumber,

//             // REMOVE IN PRODUCTION
//             devOtp: otp,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | CURRENT EMAIL OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "CURRENT_EMAIL") {
//         if (!user.email) {
//           return res.status(400).json({
//             success: false,
//             message: "Current email address is not available.",
//           });
//         }

//         const email = String(user.email).trim().toLowerCase();

//         /*
//         |--------------------------------------------------------------------------
//         | SEND EMAIL OTP
//         |--------------------------------------------------------------------------
//         */

//         const emailResult = await sendEmail({
//           email,
//         });

//         if (!emailResult.success) {
//           return res.status(emailResult.statusCode || 500).json({
//             success: false,
//             message: emailResult.message || "Failed to send email OTP.",
//           });
//         }

//         console.log(`CHANGE PHONE - CURRENT EMAIL OTP sent to ${email}`);

//         return res.status(200).json({
//           success: true,
//           message: "OTP sent successfully to your current email address.",
//           data: {
//             purpose: "CURRENT_EMAIL",
//             email,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | NEW PHONE OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "NEW_PHONE") {
//         const newPhoneNumber = String(req.body.newPhoneNumber || "").trim();

//         const currentVerificationToken = String(
//           req.body.currentVerificationToken || "",
//         ).trim();

//         if (!newPhoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message: "New phone number is required.",
//           });
//         }

//         if (!/^[6-9]\d{9}$/.test(newPhoneNumber)) {
//           return res.status(400).json({
//             success: false,
//             message: "Enter a valid 10-digit phone number.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CURRENT PHONE / EMAIL MUST BE VERIFIED
//         |--------------------------------------------------------------------------
//         */

//         if (!currentVerificationToken) {
//           return res.status(401).json({
//             success: false,
//             message: "Please verify your current phone number or email first.",
//           });
//         }

//         let decoded;

//         try {
//           decoded = jwt.verify(
//             currentVerificationToken,
//             process.env.JWT_SECRET,
//           );
//         } catch (error) {
//           return res.status(401).json({
//             success: false,
//             message: "Current verification expired. Please verify again.",
//           });
//         }

//         if (
//           decoded.type !== "PHONE_CHANGE" ||
//           decoded.stage !== "CURRENT_PHONE_VERIFIED" ||
//           Number(decoded.userId) !== Number(user.id)
//         ) {
//           return res.status(401).json({
//             success: false,
//             message: "Invalid phone change verification.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | DON'T ALLOW SAME PHONE
//         |--------------------------------------------------------------------------
//         */

//         if (String(user.phoneNumber) === newPhoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "New phone number must be different from your current number.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CHECK EXISTING USER
//         |--------------------------------------------------------------------------
//         */

//         const existingUser = await prisma.amigoUsers.findFirst({
//           where: {
//             phoneNumber: newPhoneNumber,
//             NOT: {
//               id: user.id,
//             },
//           },
//         });

//         if (existingUser) {
//           return res.status(409).json({
//             success: false,
//             message: "This phone number is already registered.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | DEVELOPMENT NEW PHONE OTP
//         |--------------------------------------------------------------------------
//         */

//         const otp = "1234";

//         console.log(
//           `CHANGE PHONE - NEW PHONE OTP for ${newPhoneNumber}: ${otp}`,
//         );

//         const otpHash = crypto.createHash("sha256").update(otp).digest("hex");

//         const newPhoneVerificationToken = jwt.sign(
//           {
//             type: "PHONE_CHANGE",
//             stage: "NEW_PHONE_OTP_SENT",
//             userId: user.id,
//             newPhoneNumber,
//             otpHash,
//           },
//           process.env.JWT_SECRET,
//           {
//             expiresIn: "10m",
//           },
//         );

//         return res.status(200).json({
//           success: true,
//           message: "OTP sent successfully to your new phone number.",
//           data: {
//             purpose: "NEW_PHONE",
//             phoneNumber: newPhoneNumber,
//             newPhoneVerificationToken,

//             // REMOVE IN PRODUCTION
//             devOtp: otp,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | INVALID PURPOSE
//       |--------------------------------------------------------------------------
//       */

//       return res.status(400).json({
//         success: false,
//         message: "Invalid OTP purpose.",
//       });
//     } catch (error) {
//       console.error("CHANGE PHONE REQUEST OTP ERROR:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Unable to send OTP. Please try again.",
//       });
//     }
//   },
// );
// router.post(
//   "/account/change-phone/verify-otp",
//   requireWebUserAuth,
//   async (req, res) => {
//     try {
//       const user = req.amigoUsers;

//       const purpose = String(req.body.purpose || "")
//         .trim()
//         .toUpperCase();

//       const otp = String(req.body.otp || "").trim();

//       if (!otp) {
//         return res.status(400).json({
//           success: false,
//           message: "OTP is required.",
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | CURRENT PHONE OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "CURRENT_PHONE") {
//         /*
//         |--------------------------------------------------------------------------
//         | DEVELOPMENT OTP
//         |--------------------------------------------------------------------------
//         */

//         if (otp !== "1234") {
//           return res.status(400).json({
//             success: false,
//             message: "Invalid OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CURRENT PHONE VERIFIED
//         |--------------------------------------------------------------------------
//         */

//         const currentVerificationToken = jwt.sign(
//           {
//             type: "PHONE_CHANGE",
//             stage: "CURRENT_PHONE_VERIFIED",
//             verificationMethod: "PHONE",
//             userId: user.id,
//           },
//           process.env.JWT_SECRET,
//           {
//             expiresIn: "10m",
//           },
//         );

//         return res.status(200).json({
//           success: true,
//           message: "Current phone number verified successfully.",
//           data: {
//             currentVerificationToken,
//             verificationMethod: "PHONE",
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | CURRENT EMAIL OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "CURRENT_EMAIL") {
//         if (!user.email) {
//           return res.status(400).json({
//             success: false,
//             message: "Current email address is not available.",
//           });
//         }

//         const email = String(user.email).trim().toLowerCase();

//         /*
//         |--------------------------------------------------------------------------
//         | GET LATEST EMAIL OTP
//         |--------------------------------------------------------------------------
//         */

//         const otpRecord = await prisma.amigoAppOtp.findFirst({
//           where: {
//             mobile: email,
//           },
//           orderBy: {
//             id: "desc",
//           },
//         });

//         if (!otpRecord) {
//           return res.status(400).json({
//             success: false,
//             message: "OTP not found. Please request a new OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CHECK OTP EXPIRY
//         |--------------------------------------------------------------------------
//         */

//         if (
//           !otpRecord.expiresAt ||
//           new Date(otpRecord.expiresAt) < new Date()
//         ) {
//           return res.status(400).json({
//             success: false,
//             message: "OTP expired. Please request a new OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | VERIFY OTP
//         |--------------------------------------------------------------------------
//         */

//         if (String(otpRecord.otp) !== otp) {
//           return res.status(400).json({
//             success: false,
//             message: "Invalid OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CURRENT EMAIL VERIFIED
//         |--------------------------------------------------------------------------
//         */

//         const currentVerificationToken = jwt.sign(
//           {
//             type: "PHONE_CHANGE",
//             stage: "CURRENT_PHONE_VERIFIED",
//             verificationMethod: "EMAIL",
//             userId: user.id,
//           },
//           process.env.JWT_SECRET,
//           {
//             expiresIn: "10m",
//           },
//         );

//         /*
//         |--------------------------------------------------------------------------
//         | OPTIONAL: DELETE OTP AFTER SUCCESS
//         |--------------------------------------------------------------------------
//         |
//         | This prevents the same OTP from being reused.
//         */

//         await prisma.amigoAppOtp.delete({
//           where: {
//             id: otpRecord.id,
//           },
//         });

//         return res.status(200).json({
//           success: true,
//           message: "Current email address verified successfully.",
//           data: {
//             currentVerificationToken,
//             verificationMethod: "EMAIL",
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | NEW PHONE OTP
//       |--------------------------------------------------------------------------
//       */

//       if (purpose === "NEW_PHONE") {
//         const newPhoneNumber = String(req.body.newPhoneNumber || "").trim();

//         const newPhoneVerificationToken = String(
//           req.body.newPhoneVerificationToken || "",
//         ).trim();

//         if (!newPhoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message: "New phone number is required.",
//           });
//         }

//         if (!/^[6-9]\d{9}$/.test(newPhoneNumber)) {
//           return res.status(400).json({
//             success: false,
//             message: "Enter a valid 10-digit phone number.",
//           });
//         }

//         if (!newPhoneVerificationToken) {
//           return res.status(401).json({
//             success: false,
//             message: "Please request OTP for the new phone number first.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | VERIFY NEW PHONE TOKEN
//         |--------------------------------------------------------------------------
//         */

//         let decoded;

//         try {
//           decoded = jwt.verify(
//             newPhoneVerificationToken,
//             process.env.JWT_SECRET,
//           );
//         } catch (error) {
//           return res.status(401).json({
//             success: false,
//             message: "OTP expired. Please request a new OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | VALIDATE TOKEN
//         |--------------------------------------------------------------------------
//         */

//         if (
//           decoded.type !== "PHONE_CHANGE" ||
//           decoded.stage !== "NEW_PHONE_OTP_SENT" ||
//           Number(decoded.userId) !== Number(user.id)
//         ) {
//           return res.status(401).json({
//             success: false,
//             message: "Invalid phone verification.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | MATCH PHONE NUMBER
//         |--------------------------------------------------------------------------
//         */

//         if (decoded.newPhoneNumber !== newPhoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message: "Phone number does not match the OTP request.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | VERIFY OTP
//         |--------------------------------------------------------------------------
//         */

//         const otpHash = crypto.createHash("sha256").update(otp).digest("hex");

//         if (otpHash !== decoded.otpHash) {
//           return res.status(400).json({
//             success: false,
//             message: "Invalid OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | CHECK AGAIN BEFORE UPDATE
//         |--------------------------------------------------------------------------
//         */

//         const existingUser = await prisma.amigoUsers.findFirst({
//           where: {
//             phoneNumber: newPhoneNumber,
//             NOT: {
//               id: user.id,
//             },
//           },
//         });

//         if (existingUser) {
//           return res.status(409).json({
//             success: false,
//             message: "This phone number is already registered.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | UPDATE PHONE NUMBER
//         |--------------------------------------------------------------------------
//         */

//         let updatedUser;

//         try {
//           updatedUser = await prisma.amigoUsers.update({
//             where: {
//               id: user.id,
//             },
//             data: {
//               phoneNumber: newPhoneNumber,
//             },
//           });
//         } catch (error) {
//           if (error.code === "P2002") {
//             return res.status(409).json({
//               success: false,
//               message: "This phone number is already registered.",
//             });
//           }

//           throw error;
//         }
//         // ==========================================================
//         // CREATE USER ACTIVITY
//         // ==========================================================

//         await createUserActivity({
//           activityType: "PHONE_NUMBER_CHANGED",

//           // IMPORTANT:
//           // Always use the user ID from JWT/authenticated user.
//           userId: user.id,

//           orderId: null,

//           source: {
//             source: "WEBSITE",
//             action: "CHANGE_PHONE",

//             oldPhoneNumber: user.phoneNumber || null,
//             newPhoneNumber: newPhoneNumber,

//             verificationMethod:
//               decoded.verificationMethod || "PHONE",
//           },
//         });


//         // ==========================================================
//         // SEND PHONE CHANGE NOTIFICATION
//         // ==========================================================

//         try {
//           const notificationResult =
//             await sendNotification({
//               message_type: "template",

//               purpose: "PHONE_NUMBER_CHANGED",

//               userId: updatedUser.id,

//               email: updatedUser.email,

//               mobileNumber:
//                 updatedUser.phoneNumber
//                   ? `${updatedUser.phoneCode || "+91"}${updatedUser.phoneNumber}`
//                   : null,

//               values: {
//                 fullName:
//                   updatedUser.fullName || "",

//                 phoneNumber:
//                   updatedUser.phoneNumber || "",
//               },
//             });

//           if (!notificationResult?.success) {
//             console.error(
//               "PHONE CHANGE NOTIFICATION FAILED:",
//               notificationResult?.message
//             );
//           }
//         } catch (notificationError) {
//           console.error(
//             "PHONE CHANGE NOTIFICATION ERROR:",
//             notificationError
//           );
//         }


//         // ==========================================================
//         // SUCCESS
//         // ==========================================================

//         return res.status(200).json({
//           success: true,
//           message: "Phone number changed successfully.",

//           data: {
//             id: updatedUser.id,
//             customerId: updatedUser.customerId,
//             fullName: updatedUser.fullName,
//             email: updatedUser.email,
//             phoneCode: updatedUser.phoneCode,
//             phoneNumber: updatedUser.phoneNumber,
//             isVerified: updatedUser.isVerified,
//           },
//         });
//         /*
//         |--------------------------------------------------------------------------
//         | SUCCESS
//         |--------------------------------------------------------------------------
//         */

//         return res.status(200).json({
//           success: true,
//           message: "Phone number changed successfully.",
//           data: {
//             id: updatedUser.id,
//             customerId: updatedUser.customerId,
//             fullName: updatedUser.fullName,
//             email: updatedUser.email,
//             phoneCode: updatedUser.phoneCode,
//             phoneNumber: updatedUser.phoneNumber,
//             isVerified: updatedUser.isVerified,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | INVALID PURPOSE
//       |--------------------------------------------------------------------------
//       */

//       return res.status(400).json({
//         success: false,
//         message: "Invalid OTP purpose.",
//       });
//     } catch (error) {
//       console.error("CHANGE PHONE VERIFY OTP ERROR:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Unable to verify OTP. Please try again.",
//       });
//     }
//   },
// );

// router.post(
//   "/account/change-passwrd",
//   requireWebUserAuth,
//   async (req, res) => {
//     try {
//       const user = req.amigoUsers;

//       if (!user) {
//         return res.status(401).json({
//           success: false,
//           message: "Unauthorized.",
//         });
//       }

//       const stage = String(req.body.stage || "")
//         .trim()
//         .toUpperCase();

//       /*
//       |--------------------------------------------------------------------------
//       | STAGE 1 - REQUEST OTP
//       |--------------------------------------------------------------------------
//       |
//       | User enters their registered phone number.
//       |
//       */

//       if (stage === "REQUEST_OTP") {
//         const phoneNumber = String(req.body.phoneNumber || "").trim();

//         if (!phoneNumber) {
//           return res.status(400).json({
//             success: false,
//             message: "Phone number is required.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Validate phone format
//         |--------------------------------------------------------------------------
//         */

//         if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
//           return res.status(400).json({
//             success: false,
//             message: "Enter a valid 10-digit phone number.",
//           });
//         }

//         const userId = req.amigoUsers.id;
//         const user = await prisma.amigoUsers.findUnique({
//           where: {
//             id: userId,
//           },
//           select: {
//             id: true,
//             phoneNumber: true,
//             password: true
//           }
//         })
//         if (!user) {
//           return res.status(404).json({
//             success: false,
//             message: "User not found.",
//             maintenance: false,
//           });
//         }

//         console.log("=================================");
//         console.log("JWT USER ID:", req.amigoUsers.id);
//         console.log("REQUEST PHONE:", phoneNumber);
//         console.log("DATABASE PHONE:", user.phoneNumber);
//         console.log("REQUEST PHONE TYPE:", typeof phoneNumber);
//         console.log("DATABASE PHONE TYPE:", typeof user.phoneNumber);
//         console.log("=================================");
//         /*
//         |--------------------------------------------------------------------------
//         | Make sure entered phone belongs to logged-in user
//         |--------------------------------------------------------------------------
//         */

//         if (String(phoneNumber) !== String(user.phoneNumber)) {
//           return res.status(400).json({
//             success: false,
//             message: "Phone number does not match your registered phone number.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | DEVELOPMENT OTP
//         |--------------------------------------------------------------------------
//         |
//         | Replace this with your SMS provider in production.
//         |
//         */

//         const otp = "1234";

//         console.log(
//           `CHANGE PASSWORD OTP for ${phoneNumber}: ${otp}`
//         );

//         /*
//         |--------------------------------------------------------------------------
//         | Hash OTP
//         |--------------------------------------------------------------------------
//         */

//         const otpHash = crypto
//           .createHash("sha256")
//           .update(otp)
//           .digest("hex");

//         /*
//         |--------------------------------------------------------------------------
//         | Temporary OTP token
//         |--------------------------------------------------------------------------
//         |
//         | This token only proves that an OTP was requested.
//         |
//         */

//         const otpVerificationToken = jwt.sign(
//           {
//             type: "PASSWORD_CHANGE",
//             stage: "OTP_SENT",
//             userId: user.id,
//             phoneNumber,
//             otpHash,
//           },
//           process.env.JWT_SECRET,
//           {
//             expiresIn: "10m",
//           }
//         );

//         return res.status(200).json({
//           success: true,
//           message: "OTP sent successfully to your registered phone number.",
//           data: {
//             phoneNumber,

//             otpVerificationToken,

//             // REMOVE THIS IN PRODUCTION
//             devOtp: otp,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | STAGE 2 - VERIFY OTP
//       |--------------------------------------------------------------------------
//       */

//       if (stage === "VERIFY_OTP") {
//         const otp = String(req.body.otp || "").trim();

//         const otpVerificationToken = String(
//           req.body.otpVerificationToken || ""
//         ).trim();

//         if (!otp) {
//           return res.status(400).json({
//             success: false,
//             message: "OTP is required.",
//           });
//         }

//         if (!otpVerificationToken) {
//           return res.status(401).json({
//             success: false,
//             message: "Please request OTP first.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Verify OTP token
//         |--------------------------------------------------------------------------
//         */

//         let decoded;

//         try {
//           decoded = jwt.verify(
//             otpVerificationToken,
//             process.env.JWT_SECRET
//           );
//         } catch (error) {
//           return res.status(401).json({
//             success: false,
//             message: "OTP expired. Please request a new OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Validate token
//         |--------------------------------------------------------------------------
//         */

//         if (
//           decoded.type !== "PASSWORD_CHANGE" ||
//           decoded.stage !== "OTP_SENT" ||
//           Number(decoded.userId) !== Number(user.id)
//         ) {
//           return res.status(401).json({
//             success: false,
//             message: "Invalid OTP verification.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Verify OTP
//         |--------------------------------------------------------------------------
//         */

//         const otpHash = crypto
//           .createHash("sha256")
//           .update(otp)
//           .digest("hex");

//         if (otpHash !== decoded.otpHash) {
//           return res.status(400).json({
//             success: false,
//             message: "Invalid OTP.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | OTP verified
//         |--------------------------------------------------------------------------
//         |
//         | Now create a separate short-lived JWT.
//         |
//         */

//         const passwordChangeToken = jwt.sign(
//           {
//             type: "PASSWORD_CHANGE",
//             stage: "OTP_VERIFIED",
//             userId: user.id,
//             phoneNumber: decoded.phoneNumber,
//           },
//           process.env.JWT_SECRET,
//           {
//             expiresIn: "10m",
//           }
//         );

//         return res.status(200).json({
//           success: true,
//           message: "OTP verified successfully.",
//           data: {
//             passwordChangeToken,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | STAGE 3 - CHANGE PASSWORD
//       |--------------------------------------------------------------------------
//       */

//       if (stage === "CHANGE_PASSWORD") {
//         const currentPassword = String(
//           req.body.currentPassword || ""
//         );

//         const newPassword = String(
//           req.body.newPassword || ""
//         );

//         const confirmPassword = String(
//           req.body.confirmPassword || ""
//         );

//         const passwordChangeToken = String(
//           req.body.passwordChangeToken || ""
//         ).trim();

//         /*
//         |--------------------------------------------------------------------------
//         | Required fields
//         |--------------------------------------------------------------------------
//         */

//         if (!passwordChangeToken) {
//           return res.status(401).json({
//             success: false,
//             message: "Please verify OTP first.",
//           });
//         }

//         if (!currentPassword) {
//           return res.status(400).json({
//             success: false,
//             message: "Current password is required.",
//           });
//         }

//         if (!newPassword) {
//           return res.status(400).json({
//             success: false,
//             message: "New password is required.",
//           });
//         }

//         if (!confirmPassword) {
//           return res.status(400).json({
//             success: false,
//             message: "Confirm password is required.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Verify password change JWT
//         |--------------------------------------------------------------------------
//         */

//         let decoded;

//         try {
//           decoded = jwt.verify(
//             passwordChangeToken,
//             process.env.JWT_SECRET
//           );
//         } catch (error) {
//           return res.status(401).json({
//             success: false,
//             message:
//               "Password change verification expired. Please verify OTP again.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Validate password change token
//         |--------------------------------------------------------------------------
//         */

//         if (
//           decoded.type !== "PASSWORD_CHANGE" ||
//           decoded.stage !== "OTP_VERIFIED" ||
//           Number(decoded.userId) !== Number(user.id)
//         ) {
//           return res.status(401).json({
//             success: false,
//             message: "Invalid password change verification.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Confirm passwords match
//         |--------------------------------------------------------------------------
//         */

//         if (newPassword !== confirmPassword) {
//           return res.status(400).json({
//             success: false,
//             message: "New password and confirm password do not match.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Password validation
//         |--------------------------------------------------------------------------
//         |
//         | Example:
//         | Minimum 8 characters
//         | At least one uppercase
//         | At least one lowercase
//         | At least one number
//         | At least one special character
//         |
//         */

//         if (newPassword.length < 8) {
//           return res.status(400).json({
//             success: false,
//             message: "Password must be at least 8 characters long.",
//           });
//         }

//         if (!/[A-Z]/.test(newPassword)) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Password must contain at least one uppercase letter.",
//           });
//         }

//         if (!/[a-z]/.test(newPassword)) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Password must contain at least one lowercase letter.",
//           });
//         }

//         if (!/[0-9]/.test(newPassword)) {
//           return res.status(400).json({
//             success: false,
//             message: "Password must contain at least one number.",
//           });
//         }

//         if (!/[^A-Za-z0-9]/.test(newPassword)) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Password must contain at least one special character.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Current password verification
//         |--------------------------------------------------------------------------
//         */

//         if (!user.password) {
//           return res.status(500).json({
//             success: false,
//             message: "Current password is not configured correctly.",
//           });
//         }

//         const currentPasswordValid = await bcrypt.compare(
//           currentPassword,
//           user.password
//         );

//         if (!currentPasswordValid) {
//           return res.status(400).json({
//             success: false,
//             message: "Current password is incorrect.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Prevent same password
//         |--------------------------------------------------------------------------
//         */

//         const samePassword = await bcrypt.compare(
//           newPassword,
//           user.password
//         );

//         if (samePassword) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "New password must be different from your current password.",
//           });
//         }

//         /*
//         |--------------------------------------------------------------------------
//         | Hash new password
//         |--------------------------------------------------------------------------
//         */

//         const hashedPassword = await bcrypt.hash(
//           newPassword,
//           12
//         );

//         /*
//         |--------------------------------------------------------------------------
//         | Update password
//         |--------------------------------------------------------------------------
//         */

//         const updatedUser = await prisma.amigoUsers.update({
//           where: {
//             id: user.id,
//           },
//           data: {
//             password: hashedPassword,
//           },
//         });

//         /*
//         |--------------------------------------------------------------------------
//         | SUCCESS
//         |--------------------------------------------------------------------------
//         */

//         return res.status(200).json({
//           success: true,
//           message: "Password changed successfully.",
//           data: {
//             id: updatedUser.id,
//             customerId: updatedUser.customerId,
//             fullName: updatedUser.fullName,
//             email: updatedUser.email,
//             phoneCode: updatedUser.phoneCode,
//             phoneNumber: updatedUser.phoneNumber,
//           },
//         });
//       }

//       /*
//       |--------------------------------------------------------------------------
//       | INVALID STAGE
//       |--------------------------------------------------------------------------
//       */

//       return res.status(400).json({
//         success: false,
//         message:
//           "Invalid stage. Use REQUEST_OTP, VERIFY_OTP or CHANGE_PASSWORD.",
//       });

//     } catch (error) {
//       console.error(
//         "CHANGE PASSWORD ERROR:",
//         error
//       );

//       return res.status(500).json({
//         success: false,
//         message:
//           "Unable to change password. Please try again.",
//       });
//     }
//   }
// );

//======================================================
// CHANGE PHONE NUMBER OTP REQUEST & VERIFY
//=====================================================

// ==========================================================
// CHANGE PHONE - OTP CONFIG
// ==========================================================

// ==========================================================
// CHANGE PHONE - OTP CONFIG
// The ONLY purpose used in this whole flow is "Login OTP".
// ==========================================================

const CHANGE_PHONE_OTP_EXPIRY_MINUTES = 5;

const OTP_PURPOSE = "Login OTP";

// Which log tables to check for each step
const OTP_CHANNELS = {
  // Same as login: OTP is valid if found in ANY ONE channel
  CURRENT: ["SMS", "EMAIL", "WHATSAPP"],

  // New number only receives SMS / WhatsApp
  NEW_PHONE: ["SMS", "WHATSAPP"],
};

// Case-insensitive check for the single allowed purpose
const isLoginOtpPurpose = (value) =>
  String(value || "").trim() === OTP_PURPOSE;

// ==========================================================
// HELPER - FIND OTP IN NOTIFICATION LOGS
// ==========================================================

async function findOtpInNotificationLogs({ userId, otp, channels, since }) {
  const query = {
    where: {
      userId,
      otp,
      createdAt: { gt: since },
    },
    orderBy: { createdAt: "desc" },
  };

  const [sms, email, whatsapp] = await Promise.all([
    channels.includes("SMS")
      ? prisma.AmigoSmsNotificationLog.findFirst(query)
      : null,
    channels.includes("EMAIL")
      ? prisma.AmigoEmailNotificationLog.findFirst(query)
      : null,
    channels.includes("WHATSAPP")
      ? prisma.AmigoWhatsappNotificationLog.findFirst(query)
      : null,
  ]);

  if (sms) return { channel: "SMS", record: sms };
  if (email) return { channel: "EMAIL", record: email };
  if (whatsapp) return { channel: "WHATSAPP", record: whatsapp };

  return null;
}

// ==========================================================
// CHANGE PHONE - REQUEST OTP
// POST /account/change-phone/request-otp
//
// purpose is ALWAYS "Login OTP".
//
// Step 1 (current identity):
//   body: { purpose: "Login OTP" }
//   -> OTP sent to the user's current email AND phone
//
// Step 3 (new phone):
//   body: { purpose: "Login OTP", newPhoneNumber,
//           currentVerificationToken }
//   -> OTP sent to the new phone number
// ==========================================================

router.post(
  "/account/change-phone/request-otp",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;

      const purpose = cleanString(req.body?.purpose);
      const deviceInfo = req.body?.device_diagnostics_info || {};

      if (!isLoginOtpPurpose(purpose)) {
        return res.status(400).json({
          success: false,
          message: "Invalid OTP purpose.",
        });
      }

      if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET is missing in .env");
        return res.status(500).json({
          success: false,
          message: "JWT configuration is missing.",
        });
      }

      const newPhoneNumber = cleanString(req.body?.newPhoneNumber);

      // ======================================================
      // STEP 1: CURRENT IDENTITY (no newPhoneNumber)
      // Same as login send OTP: phone + email
      // ======================================================

      if (!newPhoneNumber) {
        if (!user.phoneNumber && !user.email) {
          return res.status(400).json({
            success: false,
            message: "No phone number or email is available on this account.",
          });
        }

        const notificationResult = await sendNotification({
          message_type: "otp",
          otp_type: OTP_PURPOSE,
          userId: user.id,
          purpose: OTP_PURPOSE,
          email: user.email,
          mobileNumber: user.phoneNumber,
          applicationType: "customer_website",
          source: deviceInfo,
        });

        if (!notificationResult?.success) {
          return res.status(notificationResult?.statusCode || 500).json({
            success: false,
            message: notificationResult?.message || "Failed to send OTP.",
            error: notificationResult?.error || null,
          });
        }

        return res.status(200).json({
          success: true,
          message: "OTP sent successfully.",
          data: {
            purpose: OTP_PURPOSE,
            userId: user.id,
            expiresIn: CHANGE_PHONE_OTP_EXPIRY_MINUTES * 60,
          },
        });
      }

      // ======================================================
      // STEP 3: NEW PHONE (newPhoneNumber present)
      // ======================================================

      const currentVerificationToken = cleanString(
        req.body?.currentVerificationToken,
      );

      if (!/^[6-9]\d{9}$/.test(newPhoneNumber)) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 10-digit phone number.",
        });
      }

      if (!currentVerificationToken) {
        return res.status(401).json({
          success: false,
          message: "Please verify your current OTP first.",
        });
      }

      let decoded;

      try {
        decoded = jwt.verify(
          currentVerificationToken,
          process.env.JWT_SECRET,
        );
      } catch (error) {
        return res.status(401).json({
          success: false,
          message: "Current verification expired. Please verify again.",
        });
      }

      if (
        decoded.type !== "PHONE_CHANGE" ||
        decoded.stage !== "CURRENT_VERIFIED" ||
        Number(decoded.userId) !== Number(user.id)
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid phone change verification.",
        });
      }

      if (String(user.phoneNumber) === newPhoneNumber) {
        return res.status(400).json({
          success: false,
          message:
            "New phone number must be different from your current number.",
        });
      }

      const existingUser = await prisma.amigoUsers.findFirst({
        where: {
          phoneNumber: newPhoneNumber,
          NOT: { id: user.id },
        },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "This phone number is already registered.",
        });
      }

      // OTP for the new number must be created AFTER this moment
      const sentAt = Date.now();

      const notificationResult = await sendNotification({
        message_type: "otp",
        otp_type: OTP_PURPOSE,
        userId: user.id,
        purpose: OTP_PURPOSE,
        email: null,
        mobileNumber: newPhoneNumber,
        applicationType: "customer_website",
        source: deviceInfo,
      });

      if (!notificationResult?.success) {
        return res.status(notificationResult?.statusCode || 500).json({
          success: false,
          message: notificationResult?.message || "Failed to send OTP.",
          error: notificationResult?.error || null,
        });
      }

      const newPhoneVerificationToken = jwt.sign(
        {
          type: "PHONE_CHANGE",
          stage: "NEW_PHONE_OTP_SENT",
          verificationMethod: decoded.verificationMethod || "PHONE",
          userId: user.id,
          newPhoneNumber,
          sentAt,
        },
        process.env.JWT_SECRET,
        { expiresIn: `${CHANGE_PHONE_OTP_EXPIRY_MINUTES * 2}m` },
      );

      return res.status(200).json({
        success: true,
        message: "OTP sent successfully to your new phone number.",
        data: {
          purpose: OTP_PURPOSE,
          phoneNumber: newPhoneNumber,
          newPhoneVerificationToken,
          expiresIn: CHANGE_PHONE_OTP_EXPIRY_MINUTES * 60,
        },
      });
    } catch (error) {
      console.error("CHANGE PHONE REQUEST OTP ERROR:", error);

      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },
);

// ==========================================================
// CHANGE PHONE - VERIFY OTP
// POST /account/change-phone/verify-otp
//
// purpose is ALWAYS "Login OTP".
//
// Step 2 (current identity):
//   body: { purpose: "Login OTP", otp }
//   -> OTP valid if found in SMS, EMAIL or WHATSAPP logs
//
// Step 4 (new phone):
//   body: { purpose: "Login OTP", otp, newPhoneNumber,
//           newPhoneVerificationToken }
//   -> verifies OTP and updates the phone number
// ==========================================================

router.post(
  "/account/change-phone/verify-otp",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;

      const purpose = cleanString(req.body?.purpose);
      const otp = cleanString(req.body?.otp);
      const deviceInfo = req.body?.device_diagnostics_info || {};

      // ======================================================
      // COMMON VALIDATION
      // ======================================================

      if (!isLoginOtpPurpose(purpose)) {
        return res.status(400).json({
          success: false,
          message: "Invalid OTP purpose.",
        });
      }

      if (!otp) {
        return res.status(400).json({
          success: false,
          message: "OTP is required.",
        });
      }

      if (!/^\d{4,6}$/.test(otp)) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid OTP.",
        });
      }

      if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET is missing in .env");
        return res.status(500).json({
          success: false,
          message: "JWT configuration is missing.",
        });
      }

      const otpExpiryTime = new Date(
        Date.now() - CHANGE_PHONE_OTP_EXPIRY_MINUTES * 60 * 1000,
      );

      const newPhoneNumber = cleanString(req.body?.newPhoneNumber);

      // ======================================================
      // STEP 2: CURRENT IDENTITY (no newPhoneNumber)
      // Same as login verify: ANY ONE channel is enough
      // ======================================================

      if (!newPhoneNumber) {
        const found = await findOtpInNotificationLogs({
          userId: user.id,
          otp,
          channels: OTP_CHANNELS.CURRENT,
          since: otpExpiryTime,
        });

        console.log("CHANGE PHONE - CURRENT VERIFY", {
          userId: user.id,
          verifiedChannel: found?.channel || null,
        });

        if (!found) {
          return res.status(400).json({
            success: false,
            message: "OTP is invalid or expired.",
          });
        }

        const verificationMethod =
          found.channel === "EMAIL" ? "EMAIL" : "PHONE";

        const currentVerificationToken = jwt.sign(
          {
            type: "PHONE_CHANGE",
            stage: "CURRENT_VERIFIED",
            verificationMethod,
            userId: user.id,
          },
          process.env.JWT_SECRET,
          { expiresIn: "10m" },
        );

        return res.status(200).json({
          success: true,
          message: "OTP verified successfully.",
          data: {
            currentVerificationToken,
            verificationMethod,
            otpVerifiedThrough: found.channel,
          },
        });
      }

      // ======================================================
      // STEP 4: NEW PHONE (newPhoneNumber present)
      // Final step - updates the phone number
      // ======================================================

      const newPhoneVerificationToken = cleanString(
        req.body?.newPhoneVerificationToken,
      );

      if (!/^[6-9]\d{9}$/.test(newPhoneNumber)) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 10-digit phone number.",
        });
      }

      if (!newPhoneVerificationToken) {
        return res.status(401).json({
          success: false,
          message: "Please request OTP for the new phone number first.",
        });
      }

      let decoded;

      try {
        decoded = jwt.verify(
          newPhoneVerificationToken,
          process.env.JWT_SECRET,
        );
      } catch (error) {
        return res.status(401).json({
          success: false,
          message: "OTP session expired. Please request a new OTP.",
        });
      }

      if (
        decoded.type !== "PHONE_CHANGE" ||
        decoded.stage !== "NEW_PHONE_OTP_SENT" ||
        Number(decoded.userId) !== Number(user.id)
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid phone verification.",
        });
      }

      if (decoded.newPhoneNumber !== newPhoneNumber) {
        return res.status(400).json({
          success: false,
          message: "Phone number does not match the OTP request.",
        });
      }

      const sentAt = Number(decoded.sentAt);

      if (!Number.isFinite(sentAt)) {
        return res.status(401).json({
          success: false,
          message: "Invalid OTP session. Please request a new OTP.",
        });
      }

      // OTP must be newer than BOTH the expiry window and the
      // moment the new-phone OTP was requested (2s clock buffer)
      const sinceTime = new Date(
        Math.max(otpExpiryTime.getTime(), sentAt - 2000),
      );

      const found = await findOtpInNotificationLogs({
        userId: user.id,
        otp,
        channels: OTP_CHANNELS.NEW_PHONE,
        since: sinceTime,
      });

      if (!found) {
        return res.status(400).json({
          success: false,
          message: "OTP is invalid or expired.",
        });
      }

      // Re-check uniqueness right before update
      const existingUser = await prisma.amigoUsers.findFirst({
        where: {
          phoneNumber: newPhoneNumber,
          NOT: { id: user.id },
        },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "This phone number is already registered.",
        });
      }

      const oldPhoneNumber = user.phoneNumber || null;

      let updatedUser;

      try {
        updatedUser = await prisma.amigoUsers.update({
          where: { id: user.id },
          data: { phoneNumber: newPhoneNumber },
        });
      } catch (error) {
        if (error.code === "P2002") {
          return res.status(409).json({
            success: false,
            message: "This phone number is already registered.",
          });
        }

        throw error;
      }

      // Activity log (don't fail the request if this fails)
      try {
        await createUserActivity({
          activityType: "PHONE_NUMBER_CHANGED",
          userId: user.id,
          orderId: null,
          source: {
            source: "WEBSITE",
            action: "CHANGE_PHONE",
            oldPhoneNumber,
            newPhoneNumber,
            verificationMethod: decoded.verificationMethod || "PHONE",
            otpVerifiedThrough: found.channel,
          },
        });
      } catch (activityError) {
        console.error("PHONE CHANGE ACTIVITY ERROR:", activityError);
      }

      // Phone change notification (don't fail the request if this fails)
      try {
        const notificationResult = await sendNotification({
          message_type: "template",
          purpose: "PHONE_NUMBER_CHANGED",
          userId: updatedUser.id,
          email: updatedUser.email,
          mobileNumber: updatedUser.phoneNumber
            ? `${updatedUser.phoneCode || "+91"}${updatedUser.phoneNumber}`
            : null,
          applicationType: "customer_website",
          source: deviceInfo,
          values: {
            fullName: updatedUser.fullName || "",
            phoneNumber: updatedUser.phoneNumber || "",
          },
        });

        if (!notificationResult?.success) {
          console.error(
            "PHONE CHANGE NOTIFICATION FAILED:",
            notificationResult?.message,
          );
        }
      } catch (notificationError) {
        console.error(
          "PHONE CHANGE NOTIFICATION ERROR:",
          notificationError,
        );
      }

      // Fresh login token, because the old JWT carries the old phoneNumber
      const token = jwt.sign(
        {
          id: updatedUser.id,
          customerId: updatedUser.customerId,
          email: updatedUser.email,
          phoneNumber: updatedUser.phoneNumber,
        },
        process.env.JWT_SECRET,
        { expiresIn: "7d" },
      );

      return res.status(200).json({
        success: true,
        message: "Phone number changed successfully.",
        token,
        data: {
          id: updatedUser.id,
          customerId: updatedUser.customerId,
          fullName: updatedUser.fullName,
          email: updatedUser.email,
          phoneCode: updatedUser.phoneCode,
          phoneNumber: updatedUser.phoneNumber,
          isVerified: updatedUser.isVerified,
        },
      });
    } catch (error) {
      console.error("CHANGE PHONE VERIFY OTP ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to verify OTP. Please try again.",
      });
    }
  },
);

//======================================================
//  CHANGE EMAIL
//======================================================

router.post(
  "/web-change-email",
  requireWebUserAuth,
  async (req, res) => {
    try {
      // =====================================================
      // GET AUTHENTICATED USER
      // =====================================================
      const userId =
        req.user?.id ||
        req.webUser?.id ||
        req.userId ||
        req.webUserId;

      const { action, new_email, otp } = req.body || {};

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized user.",
        });
      }

      if (!["send", "verify"].includes(action)) {
        return res.status(400).json({
          success: false,
          message: "Invalid action. Use send or verify.",
        });
      }

      // =====================================================
      // SEND VERIFICATION LINK
      // =====================================================

      if (action === "send") {
        if (!new_email?.trim()) {
          return res.status(400).json({
            success: false,
            message: "New email is required.",
          });
        }

        const cleanEmail = new_email.trim().toLowerCase();

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(cleanEmail)) {
          return res.status(400).json({
            success: false,
            message: "Please enter a valid email address.",
          });
        }

        // -----------------------------------------------
        // Get current user - FIXED, no hardcoded 9
        // -----------------------------------------------

        const user = await prisma.amigoUsers.findUnique({
          where: {
            id: userId,
          },
          select: {
            id: true,
            email: true,
          },
        });

        if (!user) {
          return res.status(404).json({
            success: false,
            message: "User not found.",
          });
        }

        if (
          user.email &&
          user.email.trim().toLowerCase() === cleanEmail
        ) {
          return res.status(400).json({
            success: false,
            message: "This is already your current email address.",
          });
        }

        const existingUser = await prisma.amigoUsers.findFirst({
          where: {
            email: cleanEmail,
            NOT: { id: userId },
          },
          select: { id: true },
        });

        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: "This email address is already registered.",
          });
        }

        const verificationOtp = Math.floor(
          100000 + Math.random() * 900000
        ).toString();

        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        await prisma.amigoAppOtp.updateMany({
          where: {
            userId: userId,
            purpose: "email_change",
            isUsed: false,
          },
          data: { isUsed: true },
        });

        await prisma.amigoAppOtp.create({
          data: {
            userId: userId,
            mobile: cleanEmail,
            otp: verificationOtp,
            purpose: "email_change",
            expiresAt: expiresAt,
            isUsed: false,
          },
        });

        const FRONTEND_URL =
          process.env.FRONTEND_URL ||
          process.env.SITE_URL ||
          "https://dhandigigold.com";

        const verificationUrl = `${FRONTEND_URL}/verify-email?email=${encodeURIComponent(
          cleanEmail
        )}&otp=${verificationOtp}`;

        const { transporter, fromName, fromEmail } =
          await getMailTransporter();

        const result = await transporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to: cleanEmail,
          subject: "Verify Your New Email Address",
          text: `
Hello,

You requested to change your email address.

Please click the following link to verify your new email address:

${verificationUrl}

This verification link will expire in 15 minutes.

If you did not request this change, please ignore this email.
            `,
          html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px;">
                <h2>Verify Your New Email Address</h2>
                <p>You requested to change your email address.</p>
                <p>Please click the button below to verify your new email address.</p>
                <div style="margin: 30px 0;">
                  <a href="${verificationUrl}" style="display: inline-block; padding: 12px 25px; background: #095B4E; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 15px;">
                    Verify Email Address
                  </a>
                </div>
                <p>This verification link will expire in 15 minutes.</p>
                <p>If you did not request this change, please ignore this email.</p>
              </div>
            `,
        });

        console.log("Email verification link sent:", result.messageId);

        return res.status(200).json({
          success: true,
          message: "Verification link sent successfully.",
        });
      }

      // =====================================================
      // VERIFY EMAIL
      // =====================================================

      if (action === "verify") {
        if (!new_email?.trim()) {
          return res.status(400).json({
            success: false,
            message: "Email is required.",
          });
        }

        if (!otp?.toString().trim()) {
          return res.status(400).json({
            success: false,
            message: "Verification OTP is required.",
          });
        }

        const cleanEmail = new_email.trim().toLowerCase();
        const cleanOtp = otp.toString().trim();

        const otpRecord = await prisma.amigoAppOtp.findFirst({
          where: {
            userId: userId,
            mobile: cleanEmail,
            otp: cleanOtp,
            purpose: "email_change",
            isUsed: false,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
        });

        if (!otpRecord) {
          return res.status(400).json({
            success: false,
            message: "Invalid or expired verification link.",
          });
        }

        const existingUser = await prisma.amigoUsers.findFirst({
          where: {
            email: cleanEmail,
            NOT: { id: userId },
          },
          select: { id: true },
        });

        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: "This email address is already registered.",
          });
        }

        await prisma.$transaction([
          prisma.amigoUsers.update({
            where: { id: userId },
            data: {
              email: cleanEmail,
              modified: new Date(),
            },
          }),
          prisma.amigoAppOtp.update({
            where: { id: otpRecord.id },
            data: { isUsed: true },
          }),
        ]);

        return res.status(200).json({
          success: true,
          message: "Email address verified and changed successfully.",
          data: { email: cleanEmail },
        });
      }
    } catch (error) {
      console.error("WEB CHANGE EMAIL ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to change email address.",
        error: error.message,
      });
    }
  }
);

// Paste into the same router file as the change-phone routes. It reuses:
// router, requireWebUserAuth, prisma, jwt, cleanString, isLoginOtpPurpose,
// sendNotification, findOtpInNotificationLogs, createUserActivity,
// OTP_PURPOSE, OTP_CHANNELS, CHANGE_PHONE_OTP_EXPIRY_MINUTES

// ==========================================================
// STEP 1: SEND OTP TO THE REGISTERED PHONE NUMBER
// ==========================================================
router.post(
  "/account/change-email/request-otp",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;
      const purpose = cleanString(req.body?.purpose);
      const deviceInfo = req.body?.device_diagnostics_info || {};

      if (!isLoginOtpPurpose(purpose)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid OTP purpose." });
      }

      if (!user.phoneNumber) {
        return res.status(400).json({
          success: false,
          message: "No phone number is available on this account.",
        });
      }

      const result = await sendNotification({
        message_type: "otp",
        otp_type: OTP_PURPOSE,
        userId: user.id,
        purpose: OTP_PURPOSE,
        email: null,
        mobileNumber: user.phoneNumber,
        applicationType: "customer_website",
        source: deviceInfo,
      });

      if (!result?.success) {
        return res.status(result?.statusCode || 500).json({
          success: false,
          message: result?.message || "Failed to send OTP.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "OTP sent to your phone number.",
        data: { expiresIn: CHANGE_PHONE_OTP_EXPIRY_MINUTES * 60 },
      });
    } catch (error) {
      console.error("CHANGE EMAIL REQUEST OTP ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to send OTP. Please try again.",
      });
    }
  },
);

// ==========================================================
// STEP 2: VERIFY THE PHONE OTP
// ==========================================================
router.post(
  "/account/change-email/verify-otp",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;
      const purpose = cleanString(req.body?.purpose);
      const otp = cleanString(req.body?.otp);

      if (!isLoginOtpPurpose(purpose)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid OTP purpose." });
      }

      if (!/^\d{4,6}$/.test(otp || "")) {
        return res
          .status(400)
          .json({ success: false, message: "Enter a valid OTP." });
      }

      const found = await findOtpInNotificationLogs({
        userId: user.id,
        otp,
        channels: OTP_CHANNELS.NEW_PHONE, // phone channels only
        since: new Date(
          Date.now() - CHANGE_PHONE_OTP_EXPIRY_MINUTES * 60 * 1000,
        ),
      });

      if (!found) {
        return res
          .status(400)
          .json({ success: false, message: "OTP is invalid or expired." });
      }

      const emailChangeToken = jwt.sign(
        {
          type: "EMAIL_CHANGE",
          stage: "PHONE_VERIFIED",
          userId: user.id,
          currentEmail: user.email || "",
        },
        process.env.JWT_SECRET,
        { expiresIn: "10m" },
      );

      return res.status(200).json({
        success: true,
        message: "OTP verified successfully.",
        data: { emailChangeToken },
      });
    } catch (error) {
      console.error("CHANGE EMAIL VERIFY OTP ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to verify OTP. Please try again.",
      });
    }
  },
);

// ==========================================================
// STEP 3: SET THE NEW EMAIL
// ==========================================================
router.post(
  "/account/change-email/update",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;
      const deviceInfo = req.body?.device_diagnostics_info || {};
      const newEmail = (cleanString(req.body?.newEmail) || "").toLowerCase();
      const emailChangeToken = cleanString(req.body?.emailChangeToken);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail)) {
        return res
          .status(400)
          .json({ success: false, message: "Enter a valid email ID." });
      }

      let decoded;
      try {
        decoded = jwt.verify(emailChangeToken, process.env.JWT_SECRET);
      } catch (error) {
        return res.status(401).json({
          success: false,
          message: "Verification expired. Please verify your OTP again.",
        });
      }

      // currentEmail check stops the same token being used twice
      if (
        decoded.type !== "EMAIL_CHANGE" ||
        decoded.stage !== "PHONE_VERIFIED" ||
        Number(decoded.userId) !== Number(user.id) ||
        decoded.currentEmail !== (user.email || "")
      ) {
        return res
          .status(401)
          .json({ success: false, message: "Invalid email verification." });
      }

      const oldEmail = user.email || null;

      if ((oldEmail || "").toLowerCase() === newEmail) {
        return res.status(400).json({
          success: false,
          message: "New email must be different from your current email.",
        });
      }

      const existingUser = await prisma.amigoUsers.findFirst({
        where: { email: newEmail, NOT: { id: user.id } },
      });

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "This email is already registered.",
        });
      }

      let updatedUser;
      try {
        updatedUser = await prisma.amigoUsers.update({
          where: { id: user.id },
          data: { email: newEmail },
        });
      } catch (error) {
        if (error.code === "P2002") {
          return res.status(409).json({
            success: false,
            message: "This email is already registered.",
          });
        }
        throw error;
      }

      try {
        await createUserActivity({
          activityType: "EMAIL_CHANGED",
          userId: user.id,
          orderId: null,
          source: {
            source: "WEBSITE",
            action: "CHANGE_EMAIL",
            oldEmail,
            newEmail,
            verificationMethod: "PHONE",
          },
        });
      } catch (activityError) {
        console.error("EMAIL CHANGE ACTIVITY ERROR:", activityError);
      }

      // Alert goes to the OLD email and the phone
      try {
        await sendNotification({
          message_type: "template",
          purpose: "EMAIL_CHANGED",
          userId: updatedUser.id,
          email: oldEmail || newEmail,
          mobileNumber: updatedUser.phoneNumber
            ? `${updatedUser.phoneCode || "+91"}${updatedUser.phoneNumber}`
            : null,
          applicationType: "customer_website",
          source: deviceInfo,
          values: { fullName: updatedUser.fullName || "", email: newEmail },
        });
      } catch (notificationError) {
        console.error("EMAIL CHANGE NOTIFICATION ERROR:", notificationError);
      }

      // Fresh login token, because the old JWT carries the old email
      const token = jwt.sign(
        {
          id: updatedUser.id,
          customerId: updatedUser.customerId,
          email: updatedUser.email,
          phoneNumber: updatedUser.phoneNumber,
        },
        process.env.JWT_SECRET,
        { expiresIn: "7d" },
      );

      return res.status(200).json({
        success: true,
        message: "Email changed successfully.",
        token,
        data: { email: updatedUser.email },
      });
    } catch (error) {
      console.error("CHANGE EMAIL UPDATE ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to change email. Please try again.",
      });
    }
  },
);




module.exports = router;

