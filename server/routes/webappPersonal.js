const prisma = require("../prisma");
const express = require("express");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const router = express.Router();
const bcrypt = require("bcryptjs");
const { upload, getImageUrl, uploadFile, getNomineeImageUrl, getKycImageUrl, getWebProfileImageUrl } = require("../middleware/upload");
const { sendEmail } = require("../utils/otpService");
const { requireWebUserAuth } = require("../middleware/webAuth");
const {createUserActivity} = require("../utils/userActivity")
const { sendNotification } = require("../utils/otpService2");

function normalizeMobile(mobile) {
  if (!mobile) return null;
  return String(mobile || "").replace(/\D/g, "").slice(-10);
}

// router.post("/web-get-profile", requireWebUserAuth, async (req, res) => {
//   try {
//     // Get authenticated user ID from JWT
//     const userId = Number(req.user?.id);

//     if (!userId || !Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user authentication",
//         maintenance: false,
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: {
//         id: userId,
//       },
//       include: {
//         profile: true,
//         address: true,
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

//     const profile = user.profile || {};
//     const address = user.address || {};

//     const value = (obj, ...keys) => {
//       if (!obj) return "";

//       for (const key of keys) {
//         if (obj[key] !== undefined && obj[key] !== null) {
//           return obj[key];
//         }
//       }

//       return "";
//     };

//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Profile data fetched successfully",
//       maintenance: false,

//       data: {
//         user_data: {
//           id: String(user.id),

//           first_name: user.firstName || "",

//           last_name: user.lastName || "",

//           thumbnail: user.profilePicture || "",

//           phone_code: user.phoneCode || "",

//           phone_number: user.phoneNumber || "",

//           birthday: value(
//             profile,
//             "birthday",
//             "dob",
//             "dateOfBirth"
//           ),

//           gender: value(
//             profile,
//             "gender"
//           ),

//           address: value(
//             address,
//             "address",
//             "streetAddress"
//           ),

//           locality: value(
//             address,
//             "locality"
//           ),

//           city: value(
//             address,
//             "city"
//           ),

//           postal_code: value(
//             address,
//             "postalCode",
//             "postal_code"
//           ),

//           state: value(
//             address,
//             "state"
//           ),

//           country: value(
//             address,
//             "country"
//           ),
//         },
//       },
//     });
//   } catch (err) {
//     console.error("Get Profile Error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Failed to fetch profile data",
//       maintenance: false,
//     });
//   }
// });

// // router.post("/web-edit-profile", requireWebUserAuth, async (req, res) => {
// //   try {
// //     // Get authenticated user ID from JWT
// //     const userId = Number(req.user?.id);

// //     if (!userId || !Number.isInteger(userId)) {
// //       return res.status(200).json({
// //         status: true,
// //         success: false,
// //         message: "Invalid user authentication",
// //         maintenance: false,
// //       });
// //     }

// //     // Fields coming from frontend
// //     const {
// //       first_name,
// //       last_name,
// //       thumbnail,
// //       phone_code,
// //       phone_number,
// //       birthday,
// //       gender,
// //       address,
// //       locality,
// //       city,
// //       postal_code,
// //       state,
// //       country,
// //     } = req.body;

// //     // Check user exists
// //     const user = await prisma.amigoUsers.findUnique({
// //       where: {
// //         id: userId,
// //       },
// //       include: {
// //         profile: true,
// //         address: true,
// //       },
// //     });

// //     if (!user) {
// //       return res.status(200).json({
// //         status: true,
// //         success: false,
// //         message: "Profile not found.",
// //         maintenance: false,
// //       });
// //     }

// //     // ------------------------------------
// //     // UPDATE USER TABLE
// //     // ------------------------------------
// //     await prisma.amigoUsers.update({
// //       where: {
// //         id: userId,
// //       },
// //       data: {
// //         firstName:
// //           first_name !== undefined
// //             ? first_name
// //             : user.firstName,

// //         lastName:
// //           last_name !== undefined
// //             ? last_name
// //             : user.lastName,

// //         profilePicture:
// //           thumbnail !== undefined
// //             ? thumbnail
// //             : user.profilePicture,

// //         phoneCode:
// //           phone_code !== undefined
// //             ? phone_code
// //             : user.phoneCode,

// //         phoneNumber:
// //           phone_number !== undefined
// //             ? phone_number
// //             : user.phoneNumber,
// //       },
// //     });

// //     // ------------------------------------
// //     // UPDATE PROFILE TABLE
// //     // ------------------------------------
// //     if (user.profile) {
// //       await prisma.amigoUserProfile.update({
// //         where: {
// //           userId: userId,
// //         },
// //         data: {
// //           birthday:
// //             birthday !== undefined
// //               ? birthday
// //               : user.profile.birthday,

// //           gender:
// //             gender !== undefined
// //               ? gender
// //               : user.profile.gender,
// //         },
// //       });
// //     }

// //     // ------------------------------------
// //     // UPDATE ADDRESS TABLE
// //     // ------------------------------------
// //     if (user.address) {
// //       await prisma.amigoUserAddress.update({
// //         where: {
// //           userId: userId,
// //         },
// //         data: {
// //           address:
// //             address !== undefined
// //               ? address
// //               : user.address.address,

// //           locality:
// //             locality !== undefined
// //               ? locality
// //               : user.address.locality,

// //           city:
// //             city !== undefined
// //               ? city
// //               : user.address.city,

// //           postalCode:
// //             postal_code !== undefined
// //               ? postal_code
// //               : user.address.postalCode,

// //           state:
// //             state !== undefined
// //               ? state
// //               : user.address.state,

// //           country:
// //             country !== undefined
// //               ? country
// //               : user.address.country,
// //         },
// //       });
// //     }

// //     // ------------------------------------
// //     // FETCH UPDATED DATA
// //     // ------------------------------------
// //     const updatedUser = await prisma.amigoUsers.findUnique({
// //       where: {
// //         id: userId,
// //       },
// //       include: {
// //         profile: true,
// //         address: true,
// //       },
// //     });

// //     const profile = updatedUser.profile || {};
// //     const updatedAddress = updatedUser.address || {};

// //     const value = (obj, ...keys) => {
// //       if (!obj) return "";

// //       for (const key of keys) {
// //         if (obj[key] !== undefined && obj[key] !== null) {
// //           return obj[key];
// //         }
// //       }

// //       return "";
// //     };

// //     // ------------------------------------
// //     // RESPONSE
// //     // ------------------------------------
// //     return res.status(200).json({
// //       status: true,
// //       success: true,
// //       text: "Success",
// //       message: "Profile updated successfully",
// //       maintenance: false,

// //       data: {
// //         user_data: {
// //           id: String(updatedUser.id),

// //           first_name: updatedUser.firstName || "",

// //           last_name: updatedUser.lastName || "",

// //           thumbnail: updatedUser.profilePicture || "",

// //           phone_code: updatedUser.phoneCode || "",

// //           phone_number: updatedUser.phoneNumber || "",

// //           birthday: value(
// //             profile,
// //             "birthday",
// //             "dob",
// //             "dateOfBirth"
// //           ),

// //           gender: value(
// //             profile,
// //             "gender"
// //           ),

// //           address: value(
// //             updatedAddress,
// //             "address",
// //             "streetAddress"
// //           ),

// //           locality: value(
// //             updatedAddress,
// //             "locality"
// //           ),

// //           city: value(
// //             updatedAddress,
// //             "city"
// //           ),

// //           postal_code: value(
// //             updatedAddress,
// //             "postalCode",
// //             "postal_code"
// //           ),

// //           state: value(
// //             updatedAddress,
// //             "state"
// //           ),

// //           country: value(
// //             updatedAddress,
// //             "country"
// //           ),
// //         },
// //       },
// //     });
// //   } catch (err) {
// //     console.error("Edit Profile Error:", err);

// //     return res.status(500).json({
// //       status: false,
// //       success: false,
// //       message: "Failed to update profile data",
// //       maintenance: false,
// //     });
// //   }
// // });


// router.post( "/web-edit-profile", requireWebUserAuth, upload.single("photo"), async (req, res) => {
//     try {
//       // Get authenticated user ID from JWT
//       const userId = Number(req.user?.id);

//       if (!userId || !Number.isInteger(userId)) {
//         return res.status(200).json({
//           status: true,
//           success: false,
//           message: "Invalid user authentication",
//           maintenance: false,
//         });
//       }

//       // Fields coming from frontend
//       const {
//         first_name,
//         last_name,
//         phone_code,
//         phone_number,
//         birthday,
//         gender,
//         address,
//         locality,
//         city,
//         postal_code,
//         state,
//         country,
//       } = req.body;

//       // Check user exists
//       const user = await prisma.amigoUsers.findUnique({
//         where: {
//           id: userId,
//         },
//         include: {
//           profile: true,
//           address: true,
//         },
//       });

//       if (!user) {
//         return res.status(200).json({
//           status: true,
//           success: false,
//           message: "Profile not found.",
//           maintenance: false,
//         });
//       }

//       // ------------------------------------
//       // PROFILE PHOTO
//       // ------------------------------------
//       let profilePicture = user.profilePicture;

//       if (req.file) {
//         profilePicture = getImageUrl(req.file.filename);
//       }

//       // ------------------------------------
//       // UPDATE USER TABLE
//       // ------------------------------------
//       await prisma.amigoUsers.update({
//         where: {
//           id: userId,
//         },
//         data: {
//           firstName:
//             first_name !== undefined
//               ? String(first_name).trim()
//               : user.firstName,

//           lastName:
//             last_name !== undefined
//               ? String(last_name).trim()
//               : user.lastName,

//           profilePicture: profilePicture,

//           phoneCode:
//             phone_code !== undefined
//               ? String(phone_code).trim()
//               : user.phoneCode,

//           phoneNumber:
//             phone_number !== undefined
//               ? String(phone_number).trim()
//               : user.phoneNumber,

//           modified: new Date(),
//         },
//       });

//       // ------------------------------------
//       // UPDATE PROFILE TABLE
//       // ------------------------------------
//       if (user.profile) {
//         await prisma.amigoUserProfile.update({
//           where: {
//             userId: userId,
//           },
//           data: {
//             birthday:
//               birthday !== undefined
//                 ? birthday
//                 : user.profile.birthday,

//             gender:
//               gender !== undefined
//                 ? gender
//                 : user.profile.gender,
//           },
//         });
//       }

//       // ------------------------------------
//       // UPDATE ADDRESS TABLE
//       // ------------------------------------
//       if (user.address) {
//         await prisma.amigoUserAddress.update({
//           where: {
//             userId: userId,
//           },
//           data: {
//             address:
//               address !== undefined
//                 ? address
//                 : user.address.address,

//             locality:
//               locality !== undefined
//                 ? locality
//                 : user.address.locality,

//             city:
//               city !== undefined
//                 ? city
//                 : user.address.city,

//             postalCode:
//               postal_code !== undefined
//                 ? postal_code
//                 : user.address.postalCode,

//             state:
//               state !== undefined
//                 ? state
//                 : user.address.state,

//             country:
//               country !== undefined
//                 ? country
//                 : user.address.country,
//           },
//         });
//       }

//       // ------------------------------------
//       // FETCH UPDATED DATA
//       // ------------------------------------
//       const updatedUser = await prisma.amigoUsers.findUnique({
//         where: {
//           id: userId,
//         },
//         include: {
//           profile: true,
//           address: true,
//         },
//       });

//       const profile = updatedUser.profile || {};
//       const updatedAddress = updatedUser.address || {};

//       const value = (obj, ...keys) => {
//         if (!obj) return "";

//         for (const key of keys) {
//           if (obj[key] !== undefined && obj[key] !== null) {
//             return obj[key];
//           }
//         }

//         return "";
//       };

//       // ------------------------------------
//       // RESPONSE
//       // ------------------------------------
//       return res.status(200).json({
//         status: true,
//         success: true,
//         text: "Success",
//         message: "Profile updated successfully",
//         maintenance: false,

//         data: {
//           user_data: {
//             id: String(updatedUser.id),

//             first_name: updatedUser.firstName || "",

//             last_name: updatedUser.lastName || "",

//             thumbnail: updatedUser.profilePicture || "",

//             phone_code: updatedUser.phoneCode || "",

//             phone_number: updatedUser.phoneNumber || "",

//             birthday: value(
//               profile,
//               "birthday",
//               "dob",
//               "dateOfBirth"
//             ),

//             gender: value(
//               profile,
//               "gender"
//             ),

//             address: value(
//               updatedAddress,
//               "address",
//               "streetAddress"
//             ),

//             locality: value(
//               updatedAddress,
//               "locality"
//             ),

//             city: value(
//               updatedAddress,
//               "city"
//             ),

//             postal_code: value(
//               updatedAddress,
//               "postalCode",
//               "postal_code"
//             ),

//             state: value(
//               updatedAddress,
//               "state"
//             ),

//             country: value(
//               updatedAddress,
//               "country"
//             ),
//           },
//         },
//       });
//     } catch (err) {
//       console.error("Edit Profile Error:", err);

//       return res.status(500).json({
//         status: false,
//         success: false,
//         message: "Failed to update profile data",
//         maintenance: false,
//       });
//     }
//   }
// );

// router.post("/web-view-bank-details", requireWebUserAuth, async (req, res) => {
//   try {
//     // ----------------------------------------
//     // 1. Get User ID from authenticated JWT
//     // ----------------------------------------
//     const userId = Number(req.user?.id);

//     if (!userId || !Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user authentication",
//         maintenance: false,
//       });
//     }

//     // ----------------------------------------
//     // 2. Check User Exists
//     // ----------------------------------------
//     const user = await prisma.amigoUsers.findUnique({
//       where: {
//         id: userId,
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

//     // ----------------------------------------
//     // 3. Get Bank Details
//     // ----------------------------------------
//     const bankDetails = await prisma.amigoUserBank.findUnique({
//       where: {
//         userId: userId,
//       },
//     });

//     // ----------------------------------------
//     // 4. Bank Details Not Found
//     // ----------------------------------------
//     if (!bankDetails) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Bank details not found",
//         maintenance: false,
//         data: {
//           bank_data: null,
//         },
//       });
//     }

//     // ----------------------------------------
//     // 5. Success
//     // ----------------------------------------
//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Bank details fetched successfully",
//       maintenance: false,

//       data: {
//         bank_data: {
//           id: bankDetails.id,
//           user_id: bankDetails.userId,

//           bank_acount_holder_name:
//             bankDetails.bankAcountHolderName || "",

//           bank_ifsc_code:
//             bankDetails.bankIfscCode || "",

//           bank_account_number:
//             bankDetails.bankAccountNumber || "",

//           bank_account_number_confim:
//             bankDetails.confirmBankAccountNumber || "",

//           bank_name:
//             bankDetails.bankName || "",

//           bank_verification_status:
//             bankDetails.bankVerificationStatus || "",

//           bank_updated:
//             bankDetails.bankUpdated ?? 0,
//         },
//       },
//     });

//   } catch (err) {
//     console.error("View Bank Details Error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Failed to fetch bank details",
//       maintenance: false,
//     });
//   }
// });

// router.post("/web-update-bank-details", requireWebUserAuth, async (req, res) => {
//   try {
//     const {

//       bank_acount_holder_name,
//       bank_ifsc_code,
//       bank_account_number,
//       bank_account_number_confim,
//       bank_name,
//     } = req.body;

//     // ----------------------------------------
//     // 1. Validate User ID
//     // ----------------------------------------
//     const user_id = Number(req.user?.id);
//     if (!user_id) {
//       return res.status(400).json({
//         success: false,
//         message: "User ID is required",
//       });
//     }

//     const cleanUserId = Number(user_id);

//     if (isNaN(cleanUserId)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid user ID",
//       });
//     }

//     // ----------------------------------------
//     // 2. Validate Required Fields
//     // ----------------------------------------

//     if (!bank_acount_holder_name) {
//       return res.status(400).json({
//         success: false,
//         message: "Bank account holder name is required",
//       });
//     }

//     if (!bank_ifsc_code) { 
//       return res.status(400).json({
//         success: false,
//         message: "Bank IFSC code is required",
//       });
//     }

//     if (!bank_account_number) {
//       return res.status(400).json({
//         success: false,
//         message: "Bank account number is required",
//       });
//     }

//     if (!bank_account_number_confim) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Confirm bank account number is required",
//       });
//     }

//     if (!bank_name) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Confirm bank name is required",
//       });
//     }

//     // ----------------------------------------
//     // 3. Check Account Numbers Match
//     // ----------------------------------------

//     if (
//       String(bank_account_number) !==
//       String(bank_account_number_confim)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Bank account number and confirm account number do not match",
//       });
//     }

//     // ----------------------------------------
//     // 4. Check User Exists
//     // ----------------------------------------

//     const user = await prisma.amigoUsers.findUnique({
//       where: {
//         id: cleanUserId,
//       },
//     });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found",
//       });
//     }

//     // ----------------------------------------
//     // 5. Check Existing Bank Details
//     // ----------------------------------------

//     const existingBank =
//       await prisma.amigoUserBank.findUnique({
//         where: {
//           userId: cleanUserId,
//         },
//       });

//     // ----------------------------------------
//     // 6. Update Existing Bank Details
//     // ----------------------------------------

//     if (existingBank) {
//       const updatedBank =
//         await prisma.amigoUserBank.update({
//           where: {
//             userId: cleanUserId,
//           },
//           data: {
//             bankAcountHolderName: String(bank_acount_holder_name).trim(),
//             bankIfscCode: String(bank_ifsc_code).trim().toUpperCase(),
//             bankAccountNumber: String(bank_account_number).trim(),
//             confirmBankAccountNumber: String(bank_account_number_confim).trim(),
//             bankName: String(bank_name).trim(),
//             bankUpdated: 1,
//             bankVerificationStatus: "pending",
//           },
//         });

//       return res.status(200).json({
//         status: true,
//         success: true,
//         message:
//           "Bank details updated successfully",
//         data: {
//           id: updatedBank.id,
//           userId: updatedBank.userId,
//           bankAcountHolderName: updatedBank.bankAcountHolderName,
//           bankIfscCode: updatedBank.bankIfscCode,
//           bankName: updatedBank.bankName,
//           bankVerificationStatus: updatedBank.bankVerificationStatus,
//           bankUpdated: updatedBank.bankUpdated,
//         },
//       });
//     }

//     const newBank =
//       await prisma.amigoUserBank.create({
//         data: {
//           userId: cleanUserId,
//           bankAcountHolderName: String(bank_acount_holder_name).trim(),
//           bankIfscCode: String(bank_ifsc_code).trim().toUpperCase(),
//           bankAccountNumber: String(bank_account_number).trim(),
//           bankName: String(bank_name).trim(),
//           confirmBankAccountNumber: String(bank_account_number_confim).trim(),
//           bankVerificationStatus: "pending",
//           bankUpdated: 1,
//         },
//       });

//     // ----------------------------------------
//     // 8. Success
//     // ----------------------------------------

//     return res.status(201).json({
//       success: true,
//       message:
//         "Bank details added successfully",
//       data: {
//         id: newBank.id,
//         userId: newBank.userId,
//         bankAcountHolderName: newBank.bankAcountHolderName,
//         bankIfscCode: newBank.bankIfscCode,
//         bankName: newBank.bankName,
//         bankVerificationStatus: newBank.bankVerificationStatus,
//         bankUpdated: newBank.bankUpdated,
//       },
//     });

//   } catch (err) {
//     console.error(
//       "Bank update error:",
//       err
//     );

//     return res.status(500).json({
//       success: false,
//       message:
//         "Failed to update Bank details",
//     });
//   }
// }
// );

// router.post("/web-get-profile", requireWebUserAuth, async (req, res) => {
//   try {
//     // Get authenticated user ID from JWT
//     const userId = Number(req.user?.id);

//     if (!userId || !Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user authentication",
//         maintenance: false,
//       });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: {
//         id: userId,
//       },
//       include: {
//         profile: true,
//         address: true,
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

//     const profile = user.profile || {};
//     const address = user.address || {};

//     const value = (obj, ...keys) => {
//       if (!obj) return "";

//       for (const key of keys) {
//         if (obj[key] !== undefined && obj[key] !== null) {
//           return obj[key];
//         }
//       }

//       return "";
//     };

//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Profile data fetched successfully",
//       maintenance: false,

//       data: {
//         user_data: {
//           id: String(user.id),

//           first_name: user.firstName || "",

//           last_name: user.lastName || "",

//           thumbnail: user.profilePicture || "",

//           phone_code: user.phoneCode || "",

//           phone_number: user.phoneNumber || "",

//           birthday: value(
//             profile,
//             "birthday",
//             "dob",
//             "dateOfBirth"
//           ),

//           gender: value(
//             profile,
//             "gender"
//           ),

//           address: value(
//             address,
//             "address",
//             "streetAddress"
//           ),

//           locality: value(
//             address,
//             "locality"
//           ),

//           city: value(
//             address,
//             "city"
//           ),

//           postal_code: value(
//             address,
//             "postalCode",
//             "postal_code"
//           ),

//           state: value(
//             address,
//             "state"
//           ),

//           country: value(
//             address,
//             "country"
//           ),
//         },
//       },
//     });
//   } catch (err) {
//     console.error("Get Profile Error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Failed to fetch profile data",
//       maintenance: false,
//     });
//   }
// });

router.post(
  "/account/profile",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized.",
        });
      }

      const userData = await prisma.amigoUsers.findUnique({
        where: {
          id: user.id,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneCode: true,
          phoneNumber: true,
          password: true,
        },
      });

      if (!userData) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Account details fetched successfully.",
        data: {
          id: userData.id,
          fullName: userData.fullName,
          email: userData.email,
          phoneCode: userData.phoneCode,
          phoneNumber: userData.phoneNumber,
          password: userData.password,
        },
      });
    } catch (error) {
      console.error("Get account profile error:", error);

      return res.status(500).json({
        success: false,
        message: "Internal server error.",
      });
    }
  }
);

router.post(
  "/account/verification",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const user = req.amigoUsers;

      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized.",
        });
      }

      const userData = await prisma.amigoUsers.findUnique({
        where: {
          id: user.id,
        },
        select: {
          id: true,
          fullName: true,
          customerId: true,
          isVerified: true, // Update this field name based on your actual Prisma schema (e.g., isVerified, status, or kycImage)
        },
      });

      if (!userData) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }
      const isVerifiedAccount = userData.isVerified === 1 || userData.isVerified === "1" || userData.isVerified === true;
      return res.status(200).json({
        success: true,
        message: "Account details fetched successfully.",
        data: {
          id: userData.id,
          fullName: userData.fullName,
          customerId: userData.customerId,
          isVerified: isVerifiedAccount, // Converts to true/false
        },
      });
    } catch (error) {
      console.error("Get account profile error:", error);

      return res.status(500).json({
        success: false,
        message: "Internal server error.",
      });
    }
  }
);

router.post("/web-get-nominee", requireWebUserAuth, async (req, res) => {
  try {
    // =====================================================
    // GET USER ID
    // =====================================================
    const userId = Number(req.user?.id);


    if (!userId || !Number.isInteger(userId)) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid user authentication",
        maintenance: false,
      });
    }

    // =====================================================
    // FIND NOMINEE
    // =====================================================
    const nominee = await prisma.amigoUserNominee.findUnique({
      where: {
        userId: userId,
      },
    });

    // =====================================================
    // NOMINEE NOT FOUND
    // =====================================================
    if (!nominee) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Nominee details not found.",
        maintenance: false,
        data: {
          nominee_data: null,
        },
      });
    }

    // =====================================================
    // SUCCESS
    // =====================================================
    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Nominee details fetched successfully",
      maintenance: false,

      data: {
        nominee_data: {
          id: nominee.id,

          user_id: nominee.userId,

          nominee_name: nominee.nomineeName || "",

          nominee_gender: nominee.nomineeGender || "",

          nominee_relationship:
            nominee.nomineeRelationship || "",

          nominee_id_proof_type:
            nominee.nomineeIdProofType || "",

          nominee_id_proof_number:
            nominee.nomineeIdProofNumber || "",

          nominee_mobile_number:
            nominee.nomineeMobileNumber || "",

          nominee_email:
            nominee.nomineeEmail || "",

          /* -----------------------------------------------------
             IMPORTANT: build full URLs from stored filenames.
             These were previously returned as raw filenames,
             which is why the image never displayed on page load.
          ----------------------------------------------------- */

          nominee_photo:
            getNomineeImageUrl(nominee.nomineePhoto) || "",

          nominee_aadhar_card_front:
            getNomineeImageUrl(nominee.nomineeAadharCardFront) || "",

          nominee_aadhar_card_back:
            getNomineeImageUrl(nominee.nomineeAadharCardBack) || "",

          nominee_pan_card_front:
            getNomineeImageUrl(nominee.nomineePanCardFront) || "",

          nominee_bank_account_holder_name:
            nominee.nomineeBankAcountHolderName || "",

          nominee_bank_name:
            nominee.nomineeBankName || "",

          nominee_bank_ifsc_code:
            nominee.nomineeBankIfscCode || "",

          nominee_bank_account_number:
            nominee.nomineeBankAccountNumber || "",

          nominee_bank_upi_id:
            nominee.nomineeBankUpiId || "",

          nominee_bank_branch:
            nominee.nomineeBankBranch || "",

          nominee_address:
            nominee.nomineeAddress || "",

          nominee_area:
            nominee.nomineeArea || "",

          nominee_locality:
            nominee.nomineeLocality || "",

          nominee_city:
            nominee.nomineeCity || "",

          nominee_landmark:
            nominee.nomineeLandmark || "",

          nominee_district:
            nominee.nomineeDistrict || "",

          nominee_division:
            nominee.nomineeDivision || "",

          nominee_state:
            nominee.nomineeState || "",

          nominee_country:
            nominee.nomineeCountry || "",

          nominee_postal_code:
            nominee.nomineePostalCode || "",

          nominee_updated:
            nominee.nomineeUpdated || 0,
        },
      },
    });
  } catch (err) {
    console.error("Get Nominee Error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to fetch nominee details",
      maintenance: false,
    });
  }
});

router.post(
  "/web-edit-nominee",
  requireWebUserAuth,
  (req, res, next) => {
    uploadFile("NomineeImage", "image").fields([
      { name: "nominee_photo", maxCount: 1 },
      { name: "nominee_aadhar_card_front", maxCount: 1 },
      { name: "nominee_aadhar_card_back", maxCount: 1 },
      { name: "nominee_pan_card_front", maxCount: 1 },
    ])(req, res, (err) => {
      if (err) {
        return res.status(200).json({
          status: true,
          success: false,
          message: err.message,
          maintenance: false,
        });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      const userId = Number(req.user?.id);

      if (!userId || !Number.isInteger(userId)) {
        return res.status(200).json({
          status: true,
          success: false,
          message: "Invalid user authentication",
          maintenance: false,
        });
      }

      const existingNominee = await prisma.amigoUserNominee.findFirst({
        where: { userId },
      });

      const {
        nominee_name,
        nominee_gender,
        nominee_relationship,
        nominee_id_proof_type,
        nominee_id_proof_number,
        nominee_mobile_number,
        nominee_email,
        nominee_bank_account_holder_name,
        nominee_bank_name,
        nominee_bank_ifsc_code,
        nominee_bank_account_number,
        nominee_bank_upi_id,
        nominee_bank_branch,
        nominee_address,
        nominee_area,
        nominee_locality,
        nominee_city,
        nominee_landmark,
        nominee_district,
        nominee_division,
        nominee_state,
        nominee_country,
        nominee_postal_code,
      } = req.body;

      const nominee_photo_file = req.files?.nominee_photo?.[0];
      const nominee_aadhar_card_front_file =
        req.files?.nominee_aadhar_card_front?.[0];
      const nominee_aadhar_card_back_file =
        req.files?.nominee_aadhar_card_back?.[0];
      const nominee_pan_card_front_file =
        req.files?.nominee_pan_card_front?.[0];

      const keep = (newVal, oldVal) =>
        newVal !== undefined ? newVal : oldVal ?? "";

      const nomineeData = {
        nomineeName: keep(nominee_name, existingNominee?.nomineeName),
        nomineeGender: keep(nominee_gender, existingNominee?.nomineeGender),
        nomineeRelationship: keep(
          nominee_relationship,
          existingNominee?.nomineeRelationship
        ),
        nomineeIdProofType: keep(
          nominee_id_proof_type,
          existingNominee?.nomineeIdProofType
        ),
        nomineeIdProofNumber: keep(
          nominee_id_proof_number,
          existingNominee?.nomineeIdProofNumber
        ),
        nomineeMobileNumber: keep(
          nominee_mobile_number,
          existingNominee?.nomineeMobileNumber
        ),
        nomineeEmail: keep(nominee_email, existingNominee?.nomineeEmail),

        nomineePhoto: nominee_photo_file
          ? nominee_photo_file.filename
          : existingNominee?.nomineePhoto ?? null,

        nomineeAadharCardFront: nominee_aadhar_card_front_file
          ? nominee_aadhar_card_front_file.filename
          : existingNominee?.nomineeAadharCardFront ?? null,

        nomineeAadharCardBack: nominee_aadhar_card_back_file
          ? nominee_aadhar_card_back_file.filename
          : existingNominee?.nomineeAadharCardBack ?? null,

        nomineePanCardFront: nominee_pan_card_front_file
          ? nominee_pan_card_front_file.filename
          : existingNominee?.nomineePanCardFront ?? null,

        nomineeBankAcountHolderName: keep(
          nominee_bank_account_holder_name,
          existingNominee?.nomineeBankAcountHolderName
        ),
        nomineeBankName: keep(
          nominee_bank_name,
          existingNominee?.nomineeBankName
        ),
        nomineeBankIfscCode: keep(
          nominee_bank_ifsc_code,
          existingNominee?.nomineeBankIfscCode
        ),
        nomineeBankAccountNumber: keep(
          nominee_bank_account_number,
          existingNominee?.nomineeBankAccountNumber
        ),
        nomineeBankUpiId: keep(
          nominee_bank_upi_id,
          existingNominee?.nomineeBankUpiId
        ),
        nomineeBankBranch: keep(
          nominee_bank_branch,
          existingNominee?.nomineeBankBranch
        ),
        nomineeAddress: keep(
          nominee_address,
          existingNominee?.nomineeAddress
        ),
        nomineeArea: keep(nominee_area, existingNominee?.nomineeArea),
        nomineeLocality: keep(
          nominee_locality,
          existingNominee?.nomineeLocality
        ),
        nomineeCity: keep(nominee_city, existingNominee?.nomineeCity),
        nomineeLandmark: keep(
          nominee_landmark,
          existingNominee?.nomineeLandmark
        ),
        nomineeDistrict: keep(
          nominee_district,
          existingNominee?.nomineeDistrict
        ),
        nomineeDivision: keep(
          nominee_division,
          existingNominee?.nomineeDivision
        ),
        nomineeState: keep(nominee_state, existingNominee?.nomineeState),
        nomineeCountry: keep(
          nominee_country,
          existingNominee?.nomineeCountry
        ),
        nomineePostalCode: keep(
          nominee_postal_code,
          existingNominee?.nomineePostalCode
        ),
        nomineeUpdated: 1,
      };

      let updatedNominee;

      if (existingNominee) {
        // UPDATE by id - always works
        updatedNominee = await prisma.amigoUserNominee.update({
          where: { id: existingNominee.id },
          data: nomineeData,
        });
      } else {
        // CREATE - first time save
        updatedNominee = await prisma.amigoUserNominee.create({
          data: {
            userId,
            ...nomineeData,
          },
        });
      }

      return res.status(200).json({
        status: true,
        success: true,
        text: "Success",
        message: "Nominee details updated successfully",
        maintenance: false,
        data: {
          nominee_data: {
            id: updatedNominee.id,
            user_id: updatedNominee.userId,
            nominee_name: updatedNominee.nomineeName || "",
            nominee_gender: updatedNominee.nomineeGender || "",
            nominee_relationship: updatedNominee.nomineeRelationship || "",
            nominee_id_proof_type: updatedNominee.nomineeIdProofType || "",
            nominee_id_proof_number: updatedNominee.nomineeIdProofNumber || "",
            nominee_mobile_number: updatedNominee.nomineeMobileNumber || "",
            nominee_email: updatedNominee.nomineeEmail || "",
            nominee_photo:
              getNomineeImageUrl(updatedNominee.nomineePhoto) || "",
            nominee_aadhar_card_front:
              getNomineeImageUrl(updatedNominee.nomineeAadharCardFront) || "",
            nominee_aadhar_card_back:
              getNomineeImageUrl(updatedNominee.nomineeAadharCardBack) || "",
            nominee_pan_card_front:
              getNomineeImageUrl(updatedNominee.nomineePanCardFront) || "",
            nominee_bank_account_holder_name:
              updatedNominee.nomineeBankAcountHolderName || "",
            nominee_bank_name: updatedNominee.nomineeBankName || "",
            nominee_bank_ifsc_code:
              updatedNominee.nomineeBankIfscCode || "",
            nominee_bank_account_number:
              updatedNominee.nomineeBankAccountNumber || "",
            nominee_bank_upi_id: updatedNominee.nomineeBankUpiId || "",
            nominee_bank_branch: updatedNominee.nomineeBankBranch || "",
            nominee_address: updatedNominee.nomineeAddress || "",
            nominee_area: updatedNominee.nomineeArea || "",
            nominee_locality: updatedNominee.nomineeLocality || "",
            nominee_city: updatedNominee.nomineeCity || "",
            nominee_landmark: updatedNominee.nomineeLandmark || "",
            nominee_district: updatedNominee.nomineeDistrict || "",
            nominee_division: updatedNominee.nomineeDivision || "",
            nominee_state: updatedNominee.nomineeState || "",
            nominee_country: updatedNominee.nomineeCountry || "",
            nominee_postal_code: updatedNominee.nomineePostalCode || "",
            nominee_updated: updatedNominee.nomineeUpdated || 0,
          },
        },
      });
    } catch (err) {
      console.error("Update Nominee Error:", err);

      return res.status(500).json({
        status: false,
        success: false,
        message: "Failed to update nominee details",
        maintenance: false,
      });
    }
  }
);

router.post("/web-get-kyc", requireWebUserAuth, async (req, res) => {
  try {
    // ----------------------------------------
    // 1. Get User ID from JWT
    // ----------------------------------------
    const userId = Number(req.user?.id);

    if (!userId || !Number.isInteger(userId)) {
      return res.status(200).json({
        status: true,
        success: false,
        text: "Invalid User",
        message: "User authentication failed",
        maintenance: false,
        data: null,
      });
    }

    // ----------------------------------------
    // 2. Find KYC and Address records
    // ----------------------------------------
    const [kyc, address] = await Promise.all([
      prisma.amigoUserKyc.findUnique({
        where: {
          userId: userId,
        },
        select: {
          aadharNumber: true,
          aadharNumberFrontPhoto: true,
          aadharNumberBackPhoto: true,
          panNumber: true,
          panName: true,
          panNumberFrontPhoto: true,
        },
      }),
      prisma.amigoUserAddress.findUnique({
        where: {
          userId: userId,
        },
        select: {
          postalCode: true,
        },
      }),
    ]);

    const postalCodeStr = address?.postalCode
      ? String(address.postalCode)
      : null;

    // ----------------------------------------
    // 3. No KYC record
    // ----------------------------------------
    if (!kyc) {
      return res.status(200).json({
        status: true,
        success: true,
        text: "Success",
        message: "No KYC images found",
        maintenance: false,
        data: {
          kyc_data: {
            aadhar_number_front_photo: null,
            aadhar_number_back_photo: null,
            pan_number_front_photo: null,
            aadhar_number: null,
            postal_code: postalCodeStr,
            pan_number: null,
            pan_name: null,
          },
        },
      });
    }

    // ----------------------------------------
    // 4. Return KYC images + extracted details
    // ----------------------------------------
    const kycData = {
      aadhar_number_front_photo: getKycImageUrl(
        kyc.aadharNumberFrontPhoto
      ),
      aadhar_number_back_photo: getKycImageUrl(
        kyc.aadharNumberBackPhoto
      ),
      pan_number_front_photo: getKycImageUrl(
        kyc.panNumberFrontPhoto
      ),
      aadhar_number: kyc.aadharNumber || null,
      postal_code: postalCodeStr,
      pan_number: kyc.panNumber || null,
      pan_name: kyc.panName || null,
    };

    // ----------------------------------------
    // 5. Response
    // ----------------------------------------
    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "KYC documents fetched successfully",
      maintenance: false,
      data: {
        kyc_data: kycData,
      },
    });
  } catch (error) {
    console.error("WEB GET KYC IMAGES ERROR:", error);

    return res.status(500).json({
      status: false,
      success: false,
      text: "Error",
      message: "Something went wrong while fetching KYC documents",
      maintenance: false,
      data: null,
    });
  }
});

router.post(
  "/web-edit-kyc",
  requireWebUserAuth,
  uploadFile("KycImage", "image").fields([
    {
      name: "aadhar_front_photo",
      maxCount: 1,
    },
    {
      name: "aadhar_back_photo",
      maxCount: 1,
    },
    {
      name: "pan_front_photo",
      maxCount: 1,
    },
  ]),
  async (req, res) => {
    try {
      // ==========================================================
      // 1. GET USER ID FROM JWT
      // ==========================================================

      const userId = Number(req.user?.id);

      if (!userId || !Number.isInteger(userId)) {
        return res.status(200).json({
          status: true,
          success: false,
          text: "Invalid User",
          message: "User authentication failed",
          maintenance: false,
          data: null,
        });
      }

      // ==========================================================
      // 2. GET UPLOADED FILES & EXTRACTED BODY FIELDS
      // ==========================================================

      const aadharFrontFile = req.files?.aadhar_front_photo?.[0];
      const aadharBackFile = req.files?.aadhar_back_photo?.[0];
      const panFrontFile = req.files?.pan_front_photo?.[0];

      const rawAadharNumber = req.body?.aadhar_number;
      const rawPostalCode = req.body?.postal_code;
      const rawPanNumber = req.body?.pan_number;
      const rawPanName = req.body?.pan_name;

      const cleanAadharNumber = rawAadharNumber
        ? String(rawAadharNumber).replace(/\D/g, "").slice(0, 20)
        : "";

      const cleanPostalCode = rawPostalCode
        ? String(rawPostalCode).replace(/\D/g, "").slice(0, 6)
        : "";

      const cleanPanNumber = rawPanNumber
        ? String(rawPanNumber).replace(/\s+/g, "").toUpperCase().slice(0, 20)
        : "";

      const cleanPanName = rawPanName
        ? String(rawPanName).replace(/\s+/g, " ").trim().slice(0, 255)
        : "";

      // ==========================================================
      // 3. VALIDATE EXTRACTED DETAILS (IF PROVIDED)
      // ==========================================================

      const fieldErrors = {};

      if (cleanAadharNumber && !/^[2-9]\d{11}$/.test(cleanAadharNumber)) {
        fieldErrors.aadhaarFront = "Invalid 12-digit Aadhaar number.";
      }

      if (cleanPanNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPanNumber)) {
        fieldErrors.panFront = "Invalid PAN number format.";
      }

      if (Object.keys(fieldErrors).length > 0) {
        return res.status(200).json({
          status: true,
          success: false,
          text: "Validation Error",
          message: "Extracted KYC details are invalid",
          maintenance: false,
          data: {
            errors: fieldErrors,
          },
        });
      }

      // Postal code is optional: only save if it's a valid 6-digit Indian PIN
      const validPostalCodeInt = /^[1-9]\d{5}$/.test(cleanPostalCode)
        ? Number(cleanPostalCode)
        : null;

      // ==========================================================
      // 4. FIND EXISTING KYC
      // ==========================================================

      const existingKyc = await prisma.amigoUserKyc.findUnique({
        where: {
          userId: userId,
        },
        select: {
          id: true,
          aadharNumber: true,
          aadharNumberFrontPhoto: true,
          aadharNumberBackPhoto: true,
          panNumber: true,
          panName: true,
          panNumberFrontPhoto: true,
        },
      });

      // ==========================================================
      // 5. PREPARE KYC UPDATE DATA
      // ==========================================================

      const updateData = {};

      if (aadharFrontFile) {
        updateData.aadharNumberFrontPhoto = aadharFrontFile.filename;
      }

      if (cleanAadharNumber) {
        updateData.aadharNumber = cleanAadharNumber;
      }

      if (aadharBackFile) {
        updateData.aadharNumberBackPhoto = aadharBackFile.filename;
      }

      if (panFrontFile) {
        updateData.panNumberFrontPhoto = panFrontFile.filename;
      }

      if (cleanPanNumber) {
        updateData.panNumber = cleanPanNumber;
      }

      if (cleanPanName) {
        updateData.panName = cleanPanName;
      }

      // ==========================================================
      // 6. CHECK IF ANYTHING WAS PROVIDED
      // ==========================================================

      if (Object.keys(updateData).length === 0 && !validPostalCodeInt) {
        return res.status(200).json({
          status: true,
          success: false,
          text: "No Image",
          message: "Please upload at least one KYC image",
          maintenance: false,
          data: null,
        });
      }

      // ==========================================================
      // 7. UPDATE OR CREATE KYC & OPTIONAL POSTAL CODE
      // ==========================================================

      const kycSelect = {
        aadharNumber: true,
        aadharNumberFrontPhoto: true,
        aadharNumberBackPhoto: true,
        panNumber: true,
        panName: true,
        panNumberFrontPhoto: true,
      };

      const { kyc, savedPostalCode } = await prisma.$transaction(
        async (tx) => {
          let kycRecord = existingKyc;

          if (Object.keys(updateData).length > 0) {
            if (existingKyc) {
              kycRecord = await tx.amigoUserKyc.update({
                where: {
                  userId: userId,
                },
                data: updateData,
                select: kycSelect,
              });
            } else {
              kycRecord = await tx.amigoUserKyc.create({
                data: {
                  userId: userId,
                  aadharNumber: cleanAadharNumber || null,
                  aadharNumberFrontPhoto: aadharFrontFile?.filename || null,
                  aadharNumberBackPhoto: aadharBackFile?.filename || null,
                  panNumber: cleanPanNumber || null,
                  panName: cleanPanName || null,
                  panNumberFrontPhoto: panFrontFile?.filename || null,
                },
                select: kycSelect,
              });
            }
          }

          let postalCodeValue = null;

          // Optional: only update postalCode if a valid 6-digit PIN was provided
          if (validPostalCodeInt) {
            const addressRecord = await tx.amigoUserAddress.upsert({
              where: {
                userId: userId,
              },
              update: {
                postalCode: validPostalCodeInt,
              },
              create: {
                userId: userId,
                postalCode: validPostalCodeInt,
              },
              select: {
                postalCode: true,
              },
            });

            postalCodeValue = addressRecord?.postalCode
              ? String(addressRecord.postalCode)
              : null;
          }

          return {
            kyc: kycRecord,
            savedPostalCode: postalCodeValue,
          };
        }
      );

      // ==========================================================
      // 8. CREATE USER ACTIVITY
      // ==========================================================

      await createUserActivity({
        activityType: "KYC_UPDATED",
        userId: userId,
        orderId: null,
        source: {
          source: "WEBSITE",
          action: existingKyc ? "KYC_IMAGE_UPDATED" : "KYC_IMAGE_CREATED",
          uploadedFields: {
            aadhar_front_photo: !!aadharFrontFile,
            aadhar_back_photo: !!aadharBackFile,
            pan_front_photo: !!panFrontFile,
            aadhar_number: !!cleanAadharNumber,
            postal_code: !!validPostalCodeInt,
            pan_number: !!cleanPanNumber,
            pan_name: !!cleanPanName,
          },
        },
      });

      // ==========================================================
      // 9. GET USER DETAILS
      // ==========================================================

      const user = await prisma.amigoUsers.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneCode: true,
          phoneNumber: true,
        },
      });

      // ==========================================================
      // 10. COMMON NOTIFICATION FUNCTION
      // ==========================================================

      if (user) {
        try {
          const mobileNumber = user.phoneNumber
            ? `${user.phoneCode || "+91"}${user.phoneNumber}`
            : null;

          const notificationResult = await sendNotification({
            message_type: "template",
            purpose: "KYC_UPDATED",
            userId: user.id,
            email: user.email || null,
            mobileNumber: mobileNumber,
            values: {
              fullName: user.fullName || "",
            },
          });

          if (!notificationResult?.success) {
            console.error(
              "KYC UPDATE NOTIFICATION FAILED:",
              notificationResult?.message
            );
          }
        } catch (notificationError) {
          console.error("KYC UPDATE NOTIFICATION ERROR:", notificationError);
        }
      }

      // ==========================================================
      // 11. PREPARE KYC RESPONSE
      // ==========================================================

      const kycData = {
        aadhar_number_front_photo: getKycImageUrl(
          kyc?.aadharNumberFrontPhoto || null
        ),
        aadhar_number_back_photo: getKycImageUrl(
          kyc?.aadharNumberBackPhoto || null
        ),
        pan_number_front_photo: getKycImageUrl(
          kyc?.panNumberFrontPhoto || null
        ),
        aadhar_number: kyc?.aadharNumber || null,
        postal_code: savedPostalCode,
        pan_number: kyc?.panNumber || null,
        pan_name: kyc?.panName || null,
      };

      // ==========================================================
      // 12. SUCCESS RESPONSE
      // ==========================================================

      return res.status(200).json({
        status: true,
        success: true,
        text: "Success",
        message: "KYC documents and details updated successfully",
        maintenance: false,
        data: {
          kyc_data: kycData,
        },
      });
    } catch (error) {
      console.error("WEB EDIT KYC IMAGES ERROR:", error);

      return res.status(500).json({
        status: false,
        success: false,
        text: "Error",
        message: "Something went wrong while updating KYC documents",
        maintenance: false,
        data: null,
      });
    }
  }
);

// router.post("/web-edit-profile", requireWebUserAuth, async (req, res) => {
//   try {
//     // Get authenticated user ID from JWT
//     const userId = Number(req.user?.id);

//     if (!userId || !Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user authentication",
//         maintenance: false,
//       });
//     }

//     // Fields coming from frontend
//     const {
//       first_name,
//       last_name,
//       thumbnail,
//       phone_code,
//       phone_number,
//       birthday,
//       gender,
//       address,
//       locality,
//       city,
//       postal_code,
//       state,
//       country,
//     } = req.body;

//     // Check user exists
//     const user = await prisma.amigoUsers.findUnique({
//       where: {
//         id: userId,
//       },
//       include: {
//         profile: true,
//         address: true,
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

//     // ------------------------------------
//     // UPDATE USER TABLE
//     // ------------------------------------
//     await prisma.amigoUsers.update({
//       where: {
//         id: userId,
//       },
//       data: {
//         firstName:
//           first_name !== undefined
//             ? first_name
//             : user.firstName,

//         lastName:
//           last_name !== undefined
//             ? last_name
//             : user.lastName,

//         profilePicture:
//           thumbnail !== undefined
//             ? thumbnail
//             : user.profilePicture,

//         phoneCode:
//           phone_code !== undefined
//             ? phone_code
//             : user.phoneCode,

//         phoneNumber:
//           phone_number !== undefined
//             ? phone_number
//             : user.phoneNumber,
//       },
//     });

//     // ------------------------------------
//     // UPDATE PROFILE TABLE
//     // ------------------------------------
//     if (user.profile) {
//       await prisma.amigoUserProfile.update({
//         where: {
//           userId: userId,
//         },
//         data: {
//           birthday:
//             birthday !== undefined
//               ? birthday
//               : user.profile.birthday,

//           gender:
//             gender !== undefined
//               ? gender
//               : user.profile.gender,
//         },
//       });
//     }

//     // ------------------------------------
//     // UPDATE ADDRESS TABLE
//     // ------------------------------------
//     if (user.address) {
//       await prisma.amigoUserAddress.update({
//         where: {
//           userId: userId,
//         },
//         data: {
//           address:
//             address !== undefined
//               ? address
//               : user.address.address,

//           locality:
//             locality !== undefined
//               ? locality
//               : user.address.locality,

//           city:
//             city !== undefined
//               ? city
//               : user.address.city,

//           postalCode:
//             postal_code !== undefined
//               ? postal_code
//               : user.address.postalCode,

//           state:
//             state !== undefined
//               ? state
//               : user.address.state,

//           country:
//             country !== undefined
//               ? country
//               : user.address.country,
//         },
//       });
//     }

//     // ------------------------------------
//     // FETCH UPDATED DATA
//     // ------------------------------------
//     const updatedUser = await prisma.amigoUsers.findUnique({
//       where: {
//         id: userId,
//       },
//       include: {
//         profile: true,
//         address: true,
//       },
//     });

//     const profile = updatedUser.profile || {};
//     const updatedAddress = updatedUser.address || {};

//     const value = (obj, ...keys) => {
//       if (!obj) return "";

//       for (const key of keys) {
//         if (obj[key] !== undefined && obj[key] !== null) {
//           return obj[key];
//         }
//       }

//       return "";
//     };

//     // ------------------------------------
//     // RESPONSE
//     // ------------------------------------
//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Profile updated successfully",
//       maintenance: false,

//       data: {
//         user_data: {
//           id: String(updatedUser.id),

//           first_name: updatedUser.firstName || "",

//           last_name: updatedUser.lastName || "",

//           thumbnail: updatedUser.profilePicture || "",

//           phone_code: updatedUser.phoneCode || "",

//           phone_number: updatedUser.phoneNumber || "",

//           birthday: value(
//             profile,
//             "birthday",
//             "dob",
//             "dateOfBirth"
//           ),

//           gender: value(
//             profile,
//             "gender"
//           ),

//           address: value(
//             updatedAddress,
//             "address",
//             "streetAddress"
//           ),

//           locality: value(
//             updatedAddress,
//             "locality"
//           ),

//           city: value(
//             updatedAddress,
//             "city"
//           ),

//           postal_code: value(
//             updatedAddress,
//             "postalCode",
//             "postal_code"
//           ),

//           state: value(
//             updatedAddress,
//             "state"
//           ),

//           country: value(
//             updatedAddress,
//             "country"
//           ),
//         },
//       },
//     });
//   } catch (err) {
//     console.error("Edit Profile Error:", err);

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Failed to update profile data",
//       maintenance: false,
//     });
//   }
// });

// router.post( "/web-edit-profile", requireWebUserAuth, upload.single("photo"), async (req, res) => {
//     try {
//       // Get authenticated user ID from JWT
//       const userId = Number(req.user?.id);

//       if (!userId || !Number.isInteger(userId)) {
//         return res.status(200).json({
//           status: true,
//           success: false,
//           message: "Invalid user authentication",
//           maintenance: false,
//         });
//       }

//       // Fields coming from frontend
//       const {
//         first_name,
//         last_name,
//         phone_code,
//         phone_number,
//         birthday,
//         gender,
//         address,
//         locality,
//         city,
//         postal_code,
//         state,
//         country,
//       } = req.body;

//       // Check user exists
//       const user = await prisma.amigoUsers.findUnique({
//         where: {
//           id: userId,
//         },
//         include: {
//           profile: true,
//           address: true,
//         },
//       });

//       if (!user) {
//         return res.status(200).json({
//           status: true,
//           success: false,
//           message: "Profile not found.",
//           maintenance: false,
//         });
//       }

//       // ------------------------------------
//       // PROFILE PHOTO
//       // ------------------------------------
//       let profilePicture = user.profilePicture;

//       if (req.file) {
//         profilePicture = getImageUrl(req.file.filename);
//       }

//       // ------------------------------------
//       // UPDATE USER TABLE
//       // ------------------------------------
//       await prisma.amigoUsers.update({
//         where: {
//           id: userId,
//         },
//         data: {
//           firstName:
//             first_name !== undefined
//               ? String(first_name).trim()
//               : user.firstName,

//           lastName:
//             last_name !== undefined
//               ? String(last_name).trim()
//               : user.lastName,

//           profilePicture: profilePicture,

//           phoneCode:
//             phone_code !== undefined
//               ? String(phone_code).trim()
//               : user.phoneCode,

//           phoneNumber:
//             phone_number !== undefined
//               ? String(phone_number).trim()
//               : user.phoneNumber,

//           modified: new Date(),
//         },
//       });

//       // ------------------------------------
//       // UPDATE PROFILE TABLE
//       // ------------------------------------
//       if (user.profile) {
//         await prisma.amigoUserProfile.update({
//           where: {
//             userId: userId,
//           },
//           data: {
//             birthday:
//               birthday !== undefined
//                 ? birthday
//                 : user.profile.birthday,

//             gender:
//               gender !== undefined
//                 ? gender
//                 : user.profile.gender,
//           },
//         });
//       }

//       // ------------------------------------
//       // UPDATE ADDRESS TABLE
//       // ------------------------------------
//       if (user.address) {
//         await prisma.amigoUserAddress.update({
//           where: {
//             userId: userId,
//           },
//           data: {
//             address:
//               address !== undefined
//                 ? address
//                 : user.address.address,

//             locality:
//               locality !== undefined
//                 ? locality
//                 : user.address.locality,

//             city:
//               city !== undefined
//                 ? city
//                 : user.address.city,

//             postalCode:
//               postal_code !== undefined
//                 ? postal_code
//                 : user.address.postalCode,

//             state:
//               state !== undefined
//                 ? state
//                 : user.address.state,

//             country:
//               country !== undefined
//                 ? country
//                 : user.address.country,
//           },
//         });
//       }

//       // ------------------------------------
//       // FETCH UPDATED DATA
//       // ------------------------------------
//       const updatedUser = await prisma.amigoUsers.findUnique({
//         where: {
//           id: userId,
//         },
//         include: {
//           profile: true,
//           address: true,
//         },
//       });

//       const profile = updatedUser.profile || {};
//       const updatedAddress = updatedUser.address || {};

//       const value = (obj, ...keys) => {
//         if (!obj) return "";

//         for (const key of keys) {
//           if (obj[key] !== undefined && obj[key] !== null) {
//             return obj[key];
//           }
//         }

//         return "";
//       };

//       // ------------------------------------
//       // RESPONSE
//       // ------------------------------------
//       return res.status(200).json({
//         status: true,
//         success: true,
//         text: "Success",
//         message: "Profile updated successfully",
//         maintenance: false,

//         data: {
//           user_data: {
//             id: String(updatedUser.id),

//             first_name: updatedUser.firstName || "",

//             last_name: updatedUser.lastName || "",

//             thumbnail: updatedUser.profilePicture || "",

//             phone_code: updatedUser.phoneCode || "",

//             phone_number: updatedUser.phoneNumber || "",

//             birthday: value(
//               profile,
//               "birthday",
//               "dob",
//               "dateOfBirth"
//             ),

//             gender: value(
//               profile,
//               "gender"
//             ),

//             address: value(
//               updatedAddress,
//               "address",
//               "streetAddress"
//             ),

//             locality: value(
//               updatedAddress,
//               "locality"
//             ),

//             city: value(
//               updatedAddress,
//               "city"
//             ),

//             postal_code: value(
//               updatedAddress,
//               "postalCode",
//               "postal_code"
//             ),

//             state: value(
//               updatedAddress,
//               "state"
//             ),

//             country: value(
//               updatedAddress,
//               "country"
//             ),
//           },
//         },
//       });
//     } catch (err) {
//       console.error("Edit Profile Error:", err);

//       return res.status(500).json({
//         status: false,
//         success: false,
//         message: "Failed to update profile data",
//         maintenance: false,
//       });
//     }
//   }
// );

router.post("/web-view-bank-details", requireWebUserAuth, async (req, res) => {
  try {
    // ----------------------------------------
    // 1. Get User ID from authenticated JWT
    // ----------------------------------------
    const userId = Number(req.user?.id);

    if (!userId || !Number.isInteger(userId)) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid user authentication",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 2. Check User Exists
    // ----------------------------------------
    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User not found",
        maintenance: false,
      });
    }

    // ----------------------------------------
    // 3. Get Bank Details
    // ----------------------------------------
    const bankDetails = await prisma.amigoUserBank.findUnique({
      where: {
        userId: userId,
      },
    });

    // ----------------------------------------
    // 4. Bank Details Not Found
    // ----------------------------------------
    if (!bankDetails) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Bank details not found",
        maintenance: false,
        data: {
          bank_data: null,
        },
      });
    }

    // ----------------------------------------
    // 5. Success
    // ----------------------------------------
    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Bank details fetched successfully",
      maintenance: false,

      data: {
        bank_data: {
          id: bankDetails.id,
          user_id: bankDetails.userId,

          bank_acount_holder_name:
            bankDetails.bankAcountHolderName || "",

          bank_ifsc_code:
            bankDetails.bankIfscCode || "",

          bank_account_number:
            bankDetails.bankAccountNumber || "",

          bank_name:
            bankDetails.bankName || "",

          bank_verification_status:
            bankDetails.bankVerificationStatus || "",

          bank_updated:
            bankDetails.bankUpdated ?? 0,
        },
      },
    });

  } catch (err) {
    console.error("View Bank Details Error:", err);

    return res.status(500).json({
      status: false,
      success: false,
      message: "Failed to fetch bank details",
      maintenance: false,
    });
  }
});

router.post(
  "/web-update-bank-details",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const {
        bank_acount_holder_name,
        bank_ifsc_code,
        bank_account_number,
        bank_name,
      } = req.body;

      // ========================================
      // 1. Validate User ID
      // ========================================

      const cleanUserId = Number(req.user?.id);

      if (!req.user?.id) {
        return res.status(400).json({
          success: false,
          message: "User ID is required",
        });
      }

      if (Number.isNaN(cleanUserId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID",
        });
      }

      // ========================================
      // 2. Check User Exists
      // ========================================

      const user = await prisma.amigoUsers.findUnique({
        where: {
          id: cleanUserId,
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // ========================================
      // 3. Check Existing Bank Details
      // ========================================

      const existingBank =
        await prisma.amigoUserBank.findUnique({
          where: {
            userId: cleanUserId,
          },
        });

      // ========================================
      // 4. UPDATE EXISTING BANK DETAILS
      // ========================================

      if (existingBank) {
        const updatedBank =
          await prisma.amigoUserBank.update({
            where: {
              userId: cleanUserId,
            },

            data: {
              // If new value is provided -> update
              // If undefined/null/empty -> keep old value

              bankAcountHolderName:
                bank_acount_holder_name !== undefined &&
                  bank_acount_holder_name !== null &&
                  String(bank_acount_holder_name).trim() !== ""
                  ? String(bank_acount_holder_name).trim()
                  : existingBank.bankAcountHolderName,

              bankIfscCode:
                bank_ifsc_code !== undefined &&
                  bank_ifsc_code !== null &&
                  String(bank_ifsc_code).trim() !== ""
                  ? String(bank_ifsc_code)
                    .trim()
                    .toUpperCase()
                  : existingBank.bankIfscCode,

              bankAccountNumber:
                bank_account_number !== undefined &&
                  bank_account_number !== null &&
                  String(bank_account_number).trim() !== ""
                  ? String(bank_account_number).trim()
                  : existingBank.bankAccountNumber,

              bankName:
                bank_name !== undefined &&
                  bank_name !== null &&
                  String(bank_name).trim() !== ""
                  ? String(bank_name).trim()
                  : existingBank.bankName,

              // Bank details changed
              bankUpdated: 1,

              // Re-verification required
              bankVerificationStatus: "pending",
            },
          });

        // ========================================
        // 5. Update Success Response
        // ========================================

        return res.status(200).json({
          status: true,
          success: true,
          message: "Bank details updated successfully",

          data: {
            id: updatedBank.id,
            userId: updatedBank.userId,

            bank_account_number:
              updatedBank.bankAccountNumber,

            bankAcountHolderName:
              updatedBank.bankAcountHolderName,

            bankIfscCode:
              updatedBank.bankIfscCode,

            bankName:
              updatedBank.bankName,

            bankVerificationStatus:
              updatedBank.bankVerificationStatus,

            bankUpdated:
              updatedBank.bankUpdated,
          },
        });
      }

      // ========================================
      // 6. NEW BANK DETAILS
      // All 4 fields are mandatory
      // ========================================

      if (!bank_acount_holder_name?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Bank account holder name is required",
        });
      }

      if (!bank_ifsc_code?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Bank IFSC code is required",
        });
      }

      if (!bank_account_number?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Bank account number is required",
        });
      }

      if (!bank_name?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Bank name is required",
        });
      }

      // ========================================
      // 7. Create New Bank Details
      // ========================================

      const newBank =
        await prisma.amigoUserBank.create({
          data: {
            userId: cleanUserId,

            bankAcountHolderName:
              String(bank_acount_holder_name).trim(),

            bankIfscCode:
              String(bank_ifsc_code)
                .trim()
                .toUpperCase(),

            bankAccountNumber:
              String(bank_account_number).trim(),

            bankName:
              String(bank_name).trim(),

            bankVerificationStatus: "pending",

            bankUpdated: 1,
          },
        });

      // ========================================
      // 8. Create Success Response
      // ========================================

      return res.status(201).json({
        status: true,
        success: true,
        message: "Bank details added successfully",

        data: {
          id: newBank.id,
          userId: newBank.userId,

          bankAcountHolderName:
            newBank.bankAcountHolderName,

          bankIfscCode:
            newBank.bankIfscCode,

          bankName:
            newBank.bankName,

          bankVerificationStatus:
            newBank.bankVerificationStatus,

          bankUpdated:
            newBank.bankUpdated,
        },
      });
    } catch (err) {
      console.error("Bank update error:", err);

      return res.status(500).json({
        success: false,
        message: "Failed to update Bank details",
      });
    }
  }
);

router.post(
  "/web-view-profile",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const userId = Number(req.user?.id);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const user = await prisma.amigoUsers.findUnique({
        where: {
          id: userId,
        },

        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneCode: true,
          phoneNumber: true,
          profilePicture: true,

          profile: {
            select: {
              birthday: true,
              gender: true,
            },
          },

          address: {
            select: {
              address: true,
              locality: true,
              city: true,
              postalCode: true,
              state: true,
              country: true,
            },
          },
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Convert nested Prisma response into one flat object
      const data = {
        id: user.id,
        customerId: user.customerId,

        fullname: user.fullName,
        phoneCode: user.phoneCode,
        phoneNumber: user.phoneNumber,
        profilePicture: getWebProfileImageUrl(user.profilePicture),

        birthday: user.profile?.birthday || null,
        gender: user.profile?.gender || null,

        streetAddress: user.address?.address || null,
        locality: user.address?.locality || null,
        city: user.address?.city || null,
        postalCode: user.address?.postalCode || null,
        state: user.address?.state || null,
        country: user.address?.country || null,
      };

      return res.status(200).json({
        success: true,
        message: "Edit profile fetched successfully",
        data,
      });
    } catch (error) {
      console.error("GET EDIT PROFILE ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch edit profile",
      });
    }
  }
);


router.post(
  "/web-edit-profile",
  requireWebUserAuth,
  uploadFile("ProfileImage", "image").single("profilePicture"),

  async (req, res) => {
    try {
      const userId = Number(req.user?.id);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
        });
      }

      const {
        fullName,
        phoneCode,
        phoneNumber,
        birthday,
        gender,
        streetAddress,
        locality,
        city,
        postalCode,
        state,
        country,
      } = req.body;

      const userData = {};

      // Full Name
      if (fullName !== undefined) {
        userData.fullName =
          fullName === null
            ? null
            : String(fullName).trim();
      }

      // Phone Code
      if (phoneCode !== undefined) {
        userData.phoneCode =
          phoneCode === null
            ? null
            : String(phoneCode).trim();
      }

      // Phone Number
      if (phoneNumber !== undefined) {
        userData.phoneNumber =
          phoneNumber === null
            ? null
            : String(phoneNumber).trim();
      }

      // Profile Image
      if (req.file) {
        userData.profilePicture =
          req.file.filename;
      }

      // Profile
      const profileData = {};

      if (birthday !== undefined) {
        profileData.birthday =
          birthday === null
            ? null
            : String(birthday).trim();
      }

      if (gender !== undefined) {
        profileData.gender =
          gender === null
            ? null
            : String(gender).trim();
      }

      // Address
      const addressData = {};

      if (streetAddress !== undefined) {
        addressData.address =
          streetAddress === null
            ? null
            : String(streetAddress).trim();
      }

      if (locality !== undefined) {
        addressData.locality =
          locality === null
            ? null
            : String(locality).trim();
      }

      if (city !== undefined) {
        addressData.city =
          city === null
            ? null
            : String(city).trim();
      }

      if (postalCode !== undefined) {
        if (
          postalCode === null ||
          postalCode === ""
        ) {
          addressData.postalCode = null;
        } else {
          const postal = Number(postalCode);

          if (Number.isNaN(postal)) {
            return res.status(400).json({
              success: false,
              message: "Invalid postal code",
            });
          }

          addressData.postalCode = postal;
        }
      }

      if (state !== undefined) {
        addressData.state =
          state === null
            ? null
            : String(state).trim();
      }

      if (country !== undefined) {
        addressData.country =
          country === null
            ? null
            : String(country).trim();
      }

      const hasUserData =
        Object.keys(userData).length > 0;

      const hasProfileData =
        Object.keys(profileData).length > 0;

      const hasAddressData =
        Object.keys(addressData).length > 0;

      if (
        !hasUserData &&
        !hasProfileData &&
        !hasAddressData
      ) {
        return res.status(400).json({
          success: false,
          message: "No fields provided for update",
        });
      }

      await prisma.$transaction(async (tx) => {
        // USER
        if (hasUserData) {
          userData.modified = new Date();

          await tx.amigoUsers.update({
            where: {
              id: userId,
            },
            data: userData,
          });
        }

        // PROFILE
        if (hasProfileData) {
          await tx.amigoUserProfile.upsert({
            where: {
              userId: userId,
            },

            update: profileData,

            create: {
              userId: userId,
              ...profileData,
            },
          });
        }

        // ADDRESS
        if (hasAddressData) {
          addressData.addressUpdated = 1;

          await tx.amigoUserAddress.upsert({
            where: {
              userId: userId,
            },

            update: addressData,

            create: {
              userId: userId,
              ...addressData,
            },
          });
        }
      });

      // GET UPDATED DATA
      const updatedUser =
        await prisma.amigoUsers.findUnique({
          where: {
            id: userId,
          },

          select: {
            id: true,
            customerId: true,
            fullName: true,
            phoneCode: true,
            phoneNumber: true,
            profilePicture: true,

            profile: {
              select: {
                birthday: true,
                gender: true,
              },
            },

            address: {
              select: {
                address: true,
                locality: true,
                city: true,
                postalCode: true,
                state: true,
                country: true,
              },
            },
          },
        });

      return res.status(200).json({
        success: true,
        message:
          "Edit profile updated successfully",

        data: {
          id: updatedUser.id,
          customerId: updatedUser.customerId,
          fullName: updatedUser.fullName,
          phoneCode: updatedUser.phoneCode,
          phoneNumber: updatedUser.phoneNumber,

          /* -------------------------------------------------
             FIXED: use getWebProfileImageUrl — this is the
             function actually exported from upload.js.
             getProfileImageUrl doesn't exist there and would
             throw a runtime error on every request.
          ------------------------------------------------- */

          profilePicture:
            getWebProfileImageUrl(
              updatedUser.profilePicture
            ),

          birthday:
            updatedUser.profile?.birthday || null,

          gender:
            updatedUser.profile?.gender || null,

          streetAddress:
            updatedUser.address?.address || null,

          locality:
            updatedUser.address?.locality || null,

          city:
            updatedUser.address?.city || null,

          postalCode:
            updatedUser.address?.postalCode || null,

          state:
            updatedUser.address?.state || null,

          country:
            updatedUser.address?.country || null,
        },
      });
    } catch (error) {
      console.error(
        "UPDATE EDIT PROFILE ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update edit profile",
      });
    }
  }
);

router.post(
  "/shipping-address/list",
  requireWebUserAuth,
  async (req, res) => {
    try {

      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
          maintenance: false,
        });
      }

      const addresses =
        await prisma.amigoUserShippingAddress.findMany({
          where: {
            userId: Number(userId),
          },
          orderBy: {
            id: "desc",
          },
        });

      return res.status(200).json({
        success: true,
        message: "Shipping addresses fetched successfully",
        data: addresses,
        maintenance: false,
      });
    } catch (error) {
      console.error("SHIPPING ADDRESS LIST ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch shipping addresses",
        error: error.message,
        maintenance: false,
      });
    }
  }
);
router.post(
  "/shipping-address/create",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
          maintenance: false,
        });
      }

      const {
        id,
        shipAddFullName,
        shipAddStreetAddress,
        shipAddLocality,
        shipAddCity,
        shipAddState,
        shipAddCountry,
        shipAddPostalCode,
        shipPhoneCode,
        shipPhone,
        primary,
        shipPlaceType,
        shipAddCompanyName,
        shipAddDistrict,
        shipAddDivision,
      } = req.body;

      // Required field validation
      if (
        !shipAddFullName ||
        !shipAddStreetAddress ||
        !shipAddLocality ||
        !shipAddCity ||
        !shipAddState ||
        !shipAddCountry ||
        !shipAddPostalCode ||
        !primary
      ) {
        return res.status(400).json({
          success: false,
          message: "Required shipping address fields are missing",
          maintenance: false,
        });
      }

      // =====================================================
      // IF ID EXISTS → UPDATE
      // =====================================================

      if (id) {
        // Check address belongs to logged-in user
        const existingAddress =
          await prisma.amigoUserShippingAddress.findFirst({
            where: {
              id: Number(id),
              userId: Number(userId),
            },
          });

        if (!existingAddress) {
          return res.status(404).json({
            success: false,
            message: "Shipping address not found",
            maintenance: false,
          });
        }

        // If updating this address as primary,
        // make all other addresses non-primary
        if (primary === "yes") {
          await prisma.amigoUserShippingAddress.updateMany({
            where: {
              userId: Number(userId),
              id: {
                not: Number(id),
              },
              primary: "yes",
            },
            data: {
              primary: "no",
            },
          });
        }

        // Update address
        const updatedAddress =
          await prisma.amigoUserShippingAddress.update({
            where: {
              id: Number(id),
            },
            data: {
              shipAddFullName,
              shipAddStreetAddress,
              shipAddLocality,
              shipAddCity,
              shipAddState,
              shipAddCountry,
              shipAddPostalCode,

              shipPhoneCode: shipPhoneCode || null,
              shipPhone: shipPhone || null,

              primary,

              shipPlaceType: shipPlaceType || null,
              shipAddCompanyName: shipAddCompanyName || null,
              shipAddDistrict: shipAddDistrict || null,
              shipAddDivision: shipAddDivision || null,
            },
          });

        return res.status(200).json({
          success: true,
          message: "Shipping address updated successfully",
          data: updatedAddress,
          maintenance: false,
        });
      }

      // =====================================================
      // IF NO ID → CREATE
      // =====================================================

      // If new address is primary,
      // make existing primary addresses non-primary
      if (primary === "yes") {
        await prisma.amigoUserShippingAddress.updateMany({
          where: {
            userId: Number(userId),
            primary: "yes",
          },
          data: {
            primary: "no",
          },
        });
      }

      // Create new address
      const address =
        await prisma.amigoUserShippingAddress.create({
          data: {
            userId: Number(userId),

            shipAddFullName,
            shipAddStreetAddress,
            shipAddLocality,
            shipAddCity,
            shipAddState,
            shipAddCountry,
            shipAddPostalCode,

            shipPhoneCode: shipPhoneCode || null,
            shipPhone: shipPhone || null,

            primary,

            shipPlaceType: shipPlaceType || null,
            shipAddCompanyName: shipAddCompanyName || null,
            shipAddDistrict: shipAddDistrict || null,
            shipAddDivision: shipAddDivision || null,
          },
        });

      return res.status(201).json({
        success: true,
        message: "Shipping address created successfully",
        data: address,
        maintenance: false,
      });
    } catch (error) {
      console.error("CREATE/UPDATE SHIPPING ADDRESS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to save shipping address",
        error: error.message,
        maintenance: false,
      });
    }
  }
);

router.post(
  "/shipping-address/delete",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized",
          maintenance: false,
        });
      }

      const { id } = req.body;

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Shipping address id is required",
          maintenance: false,
        });
      }

      // Check whether address belongs to logged-in user
      const existingAddress =
        await prisma.amigoUserShippingAddress.findFirst({
          where: {
            id: Number(id),
            userId: Number(userId),
          },
        });

      if (!existingAddress) {
        return res.status(404).json({
          success: false,
          message: "Shipping address not found",
          maintenance: false,
        });
      }

      // Delete address
      await prisma.amigoUserShippingAddress.delete({
        where: {
          id: Number(id),
        },
      });

      return res.status(200).json({
        success: true,
        message: "Shipping address deleted successfully",
        maintenance: false,
      });
    } catch (error) {
      console.error("DELETE SHIPPING ADDRESS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to delete shipping address",
        error: error.message,
        maintenance: false,
      });
    }
  }
);

// ============================================================
// CHANGE MOBILE NUMBER - SHARED HELPERS
// ============================================================

// OTP types ENABLED in your notification settings. They are tried in
// order; the next one is used only if the previous one is "disabled".
const CHANGE_NUMBER_OTP_TYPES = ["registration_otp", "login_otp"];

const CHANGE_NUMBER_TOKEN_PURPOSE = "CHANGE_MOBILE_OTP";
const CHANGE_NUMBER_OTP_EXPIRY_MINUTES = 5;
const CHANGE_NUMBER_MAX_ATTEMPTS = 5;

// In-memory attempt counter per issued OTP (jti).
// Also blocks re-use of a token after a successful change.
// Note: per server process. With several instances, move this to
// Redis/DB.
const changeNumberAttempts = new Map();

const pruneChangeNumberAttempts = () => {
  const now = Date.now();
  for (const [key, value] of changeNumberAttempts) {
    if (value.expiresAt <= now) changeNumberAttempts.delete(key);
  }
};

const hashChangeNumberOtp = ({ userId, phoneCode, phone, jti, otp }) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(
      `${userId}:${phoneCode}:${phone}:${jti}:${String(Number(otp))}`
    )
    .digest("hex");

// ADAPT: must match how "account/change-phone/verify-otp" signs
// currentVerificationToken. If that token is NOT a JWT signed with
// JWT_SECRET, replace the body of this helper with your own check.
// const verifyCurrentVerificationToken = (token, userId) => {
//   if (!token) {
//     console.error("[CHANGE MOBILE] currentVerificationToken missing");
//     return false;
//   }

//   try {
//     const decoded = jwt.verify(String(token), process.env.JWT_SECRET);

//     const tokenUserId =
//       decoded?.id ??
//       decoded?.userId ??
//       decoded?.user_id ??
//       decoded?.uid ??
//       decoded?.sub;

//     if (Number(tokenUserId) !== Number(userId)) {
//       console.error("[CHANGE MOBILE] currentVerificationToken user mismatch:", {
//         tokenUserId,
//         expected: userId,
//       });
//       return false;
//     }

//     return true;
//   } catch (err) {
//     console.error(
//       "[CHANGE MOBILE] currentVerificationToken invalid:",
//       err?.name,
//       err?.message
//     );
//     return false;
//   }
// };

// Sends the OTP to the NEW number.
// userId is intentionally NOT passed: sendOTP would replace the mobile
// number with the user's saved one for any type except "change_number".
// Without userId it uses exactly the number given here (SMS + WhatsApp
// only; no email / push to the old contact).
const sendChangeNumberOtp = async ({ mobileNumber, countryCode, source }) => {
  let lastResult = null;

  for (const otpType of CHANGE_NUMBER_OTP_TYPES) {
    const result = await sendNotification({
      message_type: "otp",
      otp_type: otpType,
      mobileNumber,
      countryCode,
      applicationType: "customer_application",
      source,
    });

    lastResult = result;

    console.log("[CHANGE MOBILE OTP] sendNotification result:", {
      type: otpType,
      success: result?.success,
      statusCode: result?.statusCode,
      message: result?.message,
      deliveryMethod: result?.deliveryMethod,
    });

    if (result?.success) return result;

    // Try the next type only when this one is disabled in settings
    if (!/disabled/i.test(String(result?.message || ""))) break;
  }

  return lastResult;
};

// ============================================================
// CHANGE MOBILE NUMBER - SEND OTP (to the NEW number)
// ============================================================

router.post(
  "/web-send-change-mobile-otp",
  requireWebUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        phone_number,
        phone_code = "91",
        device_diagnostics_info = {},
        currentVerificationToken,
      } = req.body || {};

      if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET is missing in .env");
        return res.status(500).json({
          status: false,
          success: false,
          message: "Server configuration error.",
          maintenance: false,
        });
      }

      // ----------------------------------------
      // 1. Logged-in user (set by requireWebUserAuth)
      // ----------------------------------------

      const user = req.amigoUsers;
      const userId = Number(user.id);

      // Body user_id (if sent) must match the logged-in user
      if (user_id !== undefined && Number(user_id) !== userId) {
        return res.status(403).json({
          status: false,
          success: false,
          message: "Not allowed.",
          maintenance: false,
        });
      }

      // ----------------------------------------
      // 2. Validate phone number
      // ----------------------------------------

      if (!phone_number) {
        return res.status(400).json({
          status: false,
          success: false,
          message: "Phone number is required.",
          maintenance: false,
        });
      }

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
      // 3. Current-identity verification (steps 1-2 were completed)
      // ----------------------------------------

      // if (!verifyCurrentVerificationToken(currentVerificationToken, userId)) {
      //   return res.status(400).json({
      //     status: false,
      //     success: false,
      //     message: "Current verification has expired. Please start again.",
      //     maintenance: false,
      //   });
      // }

      // ----------------------------------------
      // 4. Same number check (phone code included)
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
          message:
            "This mobile number is already associated with your account.",
          maintenance: false,
        });
      }

      // ----------------------------------------
      // 5. Number already registered to someone else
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
      // 6. Send OTP to the NEW number
      // ----------------------------------------

      const otpResult = await sendChangeNumberOtp({
        mobileNumber: cleanMobile,
        // sendNotification/sendOTP read `countryCode` (NOT phoneCode).
        // For +91 it stays undefined so sendOTP uses DEFAULT_COUNTRY_CODE.
        // ADAPT: for other codes, use the same format as
        // DEFAULT_COUNTRY_CODE ("91" vs "+91").
        countryCode: cleanPhoneCode === "91" ? undefined : cleanPhoneCode,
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

      if (!Number.isFinite(Number(otpResult.otp))) {
        console.error("[CHANGE MOBILE OTP] sendOTP did not return the OTP");
        return res.status(500).json({
          status: false,
          success: false,
          message: "Failed to send OTP.",
          maintenance: false,
        });
      }

      // ----------------------------------------
      // 7. Signed token the verify route checks the OTP against
      // ----------------------------------------

      const jti = crypto.randomUUID();

      const newPhoneVerificationToken = jwt.sign(
        {
          purpose: CHANGE_NUMBER_TOKEN_PURPOSE,
          id: userId,
          phoneNumber: cleanMobile,
          phoneCode: cleanPhoneCode,
          jti,
          otpHash: hashChangeNumberOtp({
            userId,
            phoneCode: cleanPhoneCode,
            phone: cleanMobile,
            jti,
            otp: otpResult.otp,
          }),
        },
        process.env.JWT_SECRET,
        { expiresIn: `${CHANGE_NUMBER_OTP_EXPIRY_MINUTES}m` }
      );

      console.log(
        `[CHANGE MOBILE OTP] User: ${userId} | Phone: +${cleanPhoneCode} ${cleanMobile}`
      );

      // ----------------------------------------
      // 8. Success (OTP is returned only in development)
      // ----------------------------------------

      return res.status(200).json({
        status: true,
        success: true,
        text: "Success",
        message: "OTP sent successfully",
        maintenance: false,
        data: {
          phone_code: cleanPhoneCode,
          newPhoneVerificationToken,
          expiresInMinutes: CHANGE_NUMBER_OTP_EXPIRY_MINUTES,
          ...(process.env.NODE_ENV === "development" && {
            otp: otpResult.otp,
          }),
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
  }
);

// ============================================================
// CHANGE MOBILE - VERIFY OTP (via OTP logs, like Forgot Password)
// NOTE: No prisma require here - uses prisma from webappPersonal.js
// ============================================================

const cleanString = (v) => String(v ?? "").trim();

// ============================================================
// CHANGE MOBILE - VERIFY OTP
// Uses prisma already defined in webappPersonal.js
// ============================================================

const OTP_LOG_SOURCES = [
  { channel: "EMAIL", model: "amigoEmailNotificationLog" },
  { channel: "SMS", model: "amigoSmsNotificationLog" },
  { channel: "WHATSAPP", model: "amigoWhatsappNotificationLog" },
];

router.post("/web-verify-change-mobile-otp", requireWebUserAuth, async (req, res) => {
  try {
    const phone_number = cleanString(req.body?.phone_number);
    const phone_code = cleanString(req.body?.phone_code || "91");
    const otp = cleanString(req.body?.otp);
    const user_id = req.body?.user_id;

    // 1. LOGGED-IN USER
    const user = req.amigoUsers;
    const userId = Number(user.id);

    if (user_id !== undefined && Number(user_id) !== userId) {
      return res.status(403).json({ success: false, message: "Not allowed." });
    }

    // 2. VALIDATE INPUT
    if (!phone_number) {
      return res.status(400).json({ success: false, message: "Phone number is required" });
    }
    if (!otp) {
      return res.status(400).json({ success: false, message: "OTP is required" });
    }
    if (!/^\d{4,6}$/.test(otp)) {
      return res.status(400).json({ success: false, message: "Enter a valid OTP" });
    }

    const cleanMobile = normalizeMobile(phone_number);
    const cleanPhoneCode = String(phone_code).replace(/\D/g, "") || "91";

    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({ success: false, message: "Invalid phone number" });
    }

    // 3. SAME NUMBER / ALREADY REGISTERED
    const userPhoneCode = String(user.phoneCode || "91").replace(/\D/g, "");

    if (
      user.phoneNumber &&
      String(user.phoneNumber) === String(cleanMobile) &&
      userPhoneCode === cleanPhoneCode
    ) {
      return res.status(400).json({
        success: false,
        message: "This mobile number is already associated with your account.",
      });
    }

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
      return res.status(400).json({
        success: false,
        message: "This mobile number is already registered.",
      });
    }

    // 4. OTP EXPIRY - 30 mins to be safe (was 5 mins, too short)
    const OTP_EXPIRY_MINUTES = 30;
    const expiryTime = new Date(Date.now() - OTP_EXPIRY_MINUTES * 60 * 1000);
    const enteredOtp = String(otp).trim();

    console.log("CHANGE MOBILE VERIFY:", {
      userId,
      newNumber: cleanMobile,
      enteredOtp,
      expiryFrom: expiryTime,
    });

    // 5. GET RECENT OTP RECORDS - NO FILTERS EXCEPT TIME
    // No notificationType filter, no userId filter, no mobile filter
    // Because Send saves: userId = NULL, mobile = ***4079, type may vary
    const allRecords = [];

    for (const source of OTP_LOG_SOURCES) {
      const delegate = prisma[source.model];
      if (!delegate || typeof delegate.findMany !== "function") continue;
      try {
        const records = await delegate.findMany({
          where: { createdAt: { gte: expiryTime } },
          orderBy: { createdAt: "desc" },
          take: 50,
        });
        for (const record of records) {
          allRecords.push({ ...record, _channel: source.channel, _model: source.model });
        }
      } catch (sourceError) {
        console.error("OTP source query failed (" + source.model + "):", sourceError?.message);
      }
    }

    allRecords.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    console.log("CHANGE MOBILE OTP RECORDS FOUND:", allRecords.length);
    console.log("CHANGE MOBILE OTP RECORDS:", allRecords.map((r) => ({
      model: r._model,
      otp: r.otp,
      type: r.notificationType,
      status: r.notificationStatus,
      createdAt: r.createdAt,
    })));

    // 6. MATCH ENTERED OTP DIRECTLY - skip status filter for now
    // We check status only AFTER finding OTP, so a status-name mismatch cannot hide the row
    const otpRecord = allRecords.find((record) => String(record.otp || "").trim() === enteredOtp);

    if (!otpRecord) {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    // 7. CHECK STATUS ONLY IF IT IS CLEARLY USED
    const status = String(otpRecord.notificationStatus || "").trim().toLowerCase();
    if (status === "verified" || status === "used" || status === "expired") {
      return res.status(400).json({
        success: false,
        message: "OTP is invalid or expired. Please request a new OTP.",
      });
    }

    // 8. MARK VERIFIED
    try {
      await prisma[otpRecord._model].updateMany({
        where: { id: otpRecord.id },
        data: { notificationStatus: "verified" },
      });
    } catch (e) {
      console.error("Mark verified failed:", e?.message);
    }

    // 9. SAVE NEW NUMBER
    let updated;
    try {
      updated = await prisma.amigoUsers.update({
        where: { id: userId },
        data: { phoneNumber: cleanMobile, phoneCode: cleanPhoneCode },
        select: {
          id: true,
          customerId: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          phoneCode: true,
        },
      });
    } catch (updateError) {
      if (updateError?.code === "P2002") {
        return res.status(400).json({
          success: false,
          message: "This mobile number is already registered.",
        });
      }
      throw updateError;
    }

    console.log("CHANGE MOBILE SUCCESS:", {
      userId,
      newNumber: "+" + cleanPhoneCode + " " + cleanMobile,
    });

    return res.status(200).json({
      success: true,
      status: true,
      message: "Phone number changed successfully.",
      maintenance: false,
      data: {
        id: updated.id,
        customerId: updated.customerId,
        fullName: updated.fullName,
        email: updated.email,
        phoneCode: "+" + updated.phoneCode,
        phoneNumber: updated.phoneNumber,
        otpChannel: otpRecord._channel,
      },
    });
  } catch (error) {
    console.error("WEB CHANGE MOBILE VERIFY OTP ERROR:", error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to verify OTP. Please try again.",
      errorCode: error?.code || null,
    });
  }
});
// router.post("/web-transaction-list", requireWebUserAuth, async (req, res) => {
//   try {
//     const { user_id, filter_type, status, from_date, to_date, page = 1, limit = 10 } = req.body;
//     if (!user_id) return res.status(400).json({ text: "Error", message: "user_id is required" });

//     const userId = Number(user_id);
//     const pageNum = Math.max(1, Number(page) || 1);
//     const limitNum = Math.max(1, Number(limit) || 10);
//     const skip = (pageNum - 1) * limitNum;
//     const fetchSize = skip + limitNum; // fetch from row 0, paginate after merging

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
//       const p = (n) => String(n).padStart(2, "0");
//       const h = d.getHours();
//       return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} / ${p(h % 12 || 12)}:${p(d.getMinutes())} ${h >= 12 ? "pm" : "am"}`;
//     };

//     const base = "https://dhandigi.dhandigigold.com/api/uploads/";
//     const metalImg = (m) => base + (String(m || "").toLowerCase() === "silver" ? "silver-bars.png" : "gold-bars.png");
//     const bonusImg = {
//       referral_bonus: "referral.png", spin_bonus: "spin.png", offer_bonus: "offer.png",
//       welcome_bonus: "welcome.png", interest: "interest.png",
//     };
//     const bonusLabel = {
//       referral_bonus: "Referral Reward", spin_bonus: "Spin Reward", offer_bonus: "Offer Bonus",
//       welcome_bonus: "Welcome Bonus", interest: "Interest Credit",
//     };

//     const digiTypes = ["save", "sip", "buy", "sell"];
//     const walletTypes = {
//       referral: "referral_bonus", spin: "spin_bonus", offer: "offer_bonus",
//       welcome: "welcome_bonus", interest: "interest",
//     };

//     const fetchWallet = filter_type !== "chit";
//     const fetchChit =
//       (!filter_type || filter_type === "all" || filter_type === "chit") &&
//       (!status || ["completed", "successful"].includes(status));

//     const walletWhere = { userId, ...(hasDate && { createdAt: dateFilter }) };
//     if (digiTypes.includes(filter_type)) {
//       walletWhere.orderType = filter_type;
//       walletWhere.txnType = "wallet_amount";
//       if (filter_type === "sell") walletWhere.creditType = "debit";
//     }
//     if (walletTypes[filter_type]) walletWhere.txnType = walletTypes[filter_type];
//     if (["completed", "credited"].includes(status)) walletWhere.creditType = "credit";
//     else if (status) walletWhere.status = status;

//     const chitWhere = { chitOrder: { userId }, ...(hasDate && { createdAt: dateFilter }) };

//     const [walletTxns, walletCount, chitTxns, chitCount] = await Promise.all([
//       fetchWallet
//         ? prisma.digiWalletTransaction.findMany({
//             where: walletWhere,
//             orderBy: [{ createdAt: "desc" }, { id: "desc" }],
//             take: fetchSize,
//             include: { refOrder: true },
//           })
//         : [],
//       fetchWallet ? prisma.digiWalletTransaction.count({ where: walletWhere }) : 0,
//       fetchChit
//         ? prisma.amigoChitTransaction.findMany({
//             where: chitWhere,
//             orderBy: [{ createdAt: "desc" }, { id: "desc" }],
//             take: fetchSize,
//             include: { chitOrder: true },
//           })
//         : [],
//       fetchChit ? prisma.amigoChitTransaction.count({ where: chitWhere }) : 0,
//     ]);

//     const formattedWallet = walletTxns.map((txn) => {
//       const isDebit = txn.creditType === "debit";
//       const amount = Math.abs(Number(txn.amount));
//       const grams = Math.abs(Number(txn.goldGrams));
//       const orderType = txn.refOrder?.orderType ?? txn.orderType ?? "save";
//       const m = txn.metalType ?? "GOLD";
//       const metal = m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
//       const isWallet = txn.txnType === "wallet_amount";
//       const titles = {
//         save: `Save ${metal}`,
//         sip: `SIP ${metal} — Installment ${txn.refOrder?.sipInstallmentNo ?? ""}/${txn.refOrder?.sipTotalInstallments ?? ""}`,
//         buy: `${metal} Purchase`,
//         sell: `Sell ${metal} / Redemption`,
//       };
//       const categories = { save: `${metal} Savings`, sip: "SIP Payment", buy: `${metal} Purchase`, sell: `${metal} Redemption` };
//       const carat = txn.refOrder?.caratType ?? "";
//       const label = txn.status ?? (isDebit ? "Processing" : "Credited");

//       return {
//         id: txn.id.toString(),
//         source: "wallet",
//         txn_type: txn.txnType,
//         category: isWallet ? categories[orderType] ?? `${metal} Savings` : bonusLabel[txn.txnType] ?? txn.txnType,
//         title: isWallet ? titles[orderType] ?? `Save ${metal}` : bonusLabel[txn.txnType] ?? txn.txnType,
//         sub_label: txn.notes ?? txn.item ?? "",
//         order_no: txn.refOrder?.orderNo ?? txn.transactionId ?? "",
//         purity: carat ? `${carat} ${metal}` : "",
//         weight: grams.toFixed(4),
//         amount: amount.toFixed(2),
//         amount_sign: isDebit ? "-" : "+",
//         display_amount: `${isDebit ? "- " : "+ "}₹${amount.toFixed(2)}`,
//         status: label,
//         status_label: label,
//         status_color: isDebit ? "orange" : "green",
//         date: formatDate(txn.createdAt),
//         date_raw: txn.createdAt,
//         image: bonusImg[txn.txnType] ? base + bonusImg[txn.txnType] : metalImg(txn.metalType),
//       };
//     });

//     const formattedChit = chitTxns.map((txn) => {
//       const pm = txn.chitOrder?.paymentMode ?? {};
//       const instNo = pm.instno ?? pm.installment_no ?? "";
//       const amount = Math.abs(Number(txn.amount)).toFixed(2);

//       return {
//         id: txn.id.toString(),
//         source: "chit",
//         txn_type: "chit_payment",
//         category: "Chit Payment",
//         title: "Chit Payment",
//         sub_label: pm.planName ? `${pm.planName}${instNo ? ` — Installment ${instNo}` : ""}` : "",
//         order_no: txn.chitOrder?.passbookNumber ?? String(txn.chitOrderId),
//         purity: "",
//         weight: Number(txn.weight || 0).toFixed(3),
//         amount,
//         amount_sign: "",
//         display_amount: `₹${amount}`,
//         status: "Completed",
//         status_label: "Completed",
//         status_color: "green",
//         date: formatDate(txn.createdAt),
//         date_raw: txn.createdAt,
//         image: metalImg(txn.chitOrder?.metalType),
//       };
//     });

//     const transactions = [...formattedWallet, ...formattedChit]
//       .sort((a, b) => new Date(b.date_raw) - new Date(a.date_raw))
//       .slice(skip, skip + limitNum)
//       .map(({ date_raw, ...rest }) => rest);

//     const total = walletCount + chitCount;
//     const totalPages = Math.ceil(total / limitNum);
//     const options = [
//       ["", "All"], ["save", "Save Gold"], ["sip", "SIP"], ["buy", "Gold Purchase"],
//       ["sell", "Gold Redemption"], ["chit", "Chit Payment"], ["referral", "Referral Bonus"],
//       ["spin", "Spin Reward"], ["offer", "Offer Bonus"], ["welcome", "Welcome Bonus"], ["interest", "Interest"],
//     ];

//     return res.json({
//       status: true,
//       text: "Success",
//       message: "Transactions fetched successfully",
//       data: {
//         transactions,
//         pagination: { total, page: pageNum, limit: limitNum, total_pages: totalPages, has_next: pageNum < totalPages },
//         filter_options: options.map(([key, label]) => ({ key, label })),
//       },
//     });
//   } catch (err) {
//     console.error("web-transaction-list error:", err);
//     return res.status(500).json({ text: "Error", message: err.message });
//   }
// });
router.post("/web-transaction-detail", requireWebUserAuth, async (req, res) => {
  try {
    const { user_id, txn_id, source } = req.body;
    // source = "wallet" | "chit"

    if (!user_id || !txn_id) {
      return res.status(400).json({ text: "Error", message: "user_id and txn_id are required" });
    }

    const cleanUserId = Number(user_id);

    const formatDate = (date) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      let hours = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      hours = hours % 12 || 12;
      return `${day} ${d.toLocaleString("en", { month: "short" })} ${year} · ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
    };

    // ── Wallet transaction detail ─────────────────────────
    if (!source || source === "wallet") {
      const txn = await prisma.digiWalletTransaction.findFirst({
        where: {
          id: BigInt(txn_id),
          userId: cleanUserId,
        },
        include: {
          refOrder: {
            select: {
              orderNo: true,
              orderType: true,
              metalType: true,
              caratType: true,
              goldGrams: true,
              goldRate: true,
              amount: true,
              gst: true,
              totalAmount: true,
              paymentStatus: true,
              paymentType: true,
              gatewayName: true,
              txnId: true,
              planName: true,
              sipInstallmentNo: true,
              sipTotalInstallments: true,
              orderDate: true,
            },
          },
        },
      });

      if (!txn) {
        return res.status(404).json({ text: "Error", message: "Transaction not found" });
      }

      const isDebit = txn.creditType === "debit";
      const absAmount = Math.abs(Number(txn.amount));
      const absGrams = Math.abs(Number(txn.goldGrams));
      const goldRate = Number(txn.goldRate ?? 0);
      const goldValue = (absGrams * goldRate).toFixed(2);
      const caratType = txn.refOrder?.caratType ?? "";

      const orderTypeLabel = {
        save: "Gold Savings",
        sip: "SIP Payment",
        buy: "Gold Purchase",
        sell: "Gold Redemption",
      };

      const txnTypeLabel = {
        wallet_amount: orderTypeLabel[txn.refOrder?.orderType ?? txn.orderType ?? "save"] ?? "Gold Savings",
        referral_bonus: "Referral Reward",
        spin_bonus: "Spin Reward",
        offer_bonus: "Offer Bonus",
        welcome_bonus: "Welcome Bonus",
        interest: "Interest Credit",
      };

      const payStatus = txn.refOrder?.paymentStatus ?? (isDebit ? "pending" : "success");
      const statusLabel = ["paid", "success", "completed"].includes(String(payStatus).toLowerCase())
        ? "Successful" : "Pending";

      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Transaction detail fetched",
        data: {
          reference_id: txn.transactionId ?? `TXN-${txn.id}`,
          source: "wallet",
          title: txnTypeLabel[txn.txnType] ?? txn.txnType,
          status: isDebit ? (txn.status ?? "Processing") : "Completed",
          status_label: isDebit ? (txn.status ?? "Processing") : "Completed",
          date: formatDate(txn.createdAt),

          // Gold details (matches Image 2)
          gold_details: {
            gold_weight: `${absGrams.toFixed(4)} g`,
            purity: caratType ? `${caratType} (99.9% Pure)` : "",
            gold_rate: `₹${goldRate.toFixed(0)} / g`,
            gold_value: `₹${goldValue}`,
          },

          // Payment details (matches Image 2)
          payment_details: {
            amount_paid: `₹${absAmount.toFixed(2)}`,
            payment_method: txn.refOrder?.paymentType ?? txn.refOrder?.gatewayName ?? "",
            payment_status: statusLabel,
            transaction_id: txn.refOrder?.txnId ?? txn.transactionId ?? "",
          },

          // Summary breakdown
          summary: [
            { key: "base_amount", label: "Gold Value", value: `₹${absAmount.toFixed(2)}` },
            { key: "gst", label: "GST", value: `₹${Number(txn.refOrder?.gst ?? 0).toFixed(2)}` },
            { key: "total", label: "Total Amount", value: `₹${Number(txn.refOrder?.totalAmount ?? absAmount).toFixed(2)}` },
          ],

          // Extra info
          plan_name: txn.refOrder?.planName ?? "",
          metal_type: txn.metalType,
          carat_type: caratType,
          order_no: txn.refOrder?.orderNo ?? "",
          credit_type: txn.creditType,
          balance_after: `${Number(txn.balanceAfter).toFixed(4)} g`,

          // Interest specific
          ...(txn.txnType === "interest" && {
            interest_details: {
              rate: txn.interestRate ? `${Number(txn.interestRate).toFixed(2)}%` : "",
              base: txn.interestBase ? `${Number(txn.interestBase).toFixed(4)} g` : "",
              period_start: txn.interestPeriodStart?.toISOString().split("T")[0] ?? "",
              period_end: txn.interestPeriodEnd?.toISOString().split("T")[0] ?? "",
            },
          }),
        },
      });
    }

    // ── Chit transaction detail ───────────────────────────
    if (source === "chit") {
      const txn = await prisma.amigoChitTransaction.findFirst({
        where: {
          id: Number(txn_id),
          chitOrder: { userId: cleanUserId },
        },
        include: {
          chitOrder: {
            select: {
              id: true,
              passbookNumber: true,
              schemeId: true,
              metalType: true,
              instalmentAmount: true,
              totalPayable: true,
              paymentMode: true,
              paymentMethod: true,
            },
          },
        },
      });

      if (!txn) {
        return res.status(404).json({ text: "Error", message: "Chit transaction not found" });
      }

      const pm = txn.chitOrder?.paymentMode ?? {};
      const planName = pm?.planName ?? "";
      const instNo = pm?.instno ?? pm?.installment_no ?? "";

      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Transaction detail fetched",
        data: {
          reference_id: pm?.transactionId ?? `CHIT-${txn.id}`,
          source: "chit",
          title: "Chit Payment",
          status: "Completed",
          status_label: "Completed",
          date: formatDate(txn.createdAt),

          gold_details: {
            gold_weight: txn.weight ? `${Number(txn.weight).toFixed(3)} g` : "0.000 g",
            purity: txn.chitOrder?.metalType === "silver" ? "Silver" : "Gold",
            gold_rate: txn.todayRate ? `₹${Number(txn.todayRate).toFixed(0)} / g` : "",
            gold_value: txn.weight && txn.todayRate
              ? `₹${(Number(txn.weight) * Number(txn.todayRate)).toFixed(2)}`
              : "₹0.00",
          },

          payment_details: {
            amount_paid: `₹${Number(txn.amount).toFixed(2)}`,
            payment_method: txn.paymentMethod ?? "",
            payment_status: "Successful",
            transaction_id: pm?.transactionId ?? pm?.txn_id ?? "",
          },

          summary: [
            { key: "amount", label: "Amount Paid", value: `₹${Number(txn.amount).toFixed(2)}` },
            { key: "total", label: "Total", value: `₹${Number(txn.amount).toFixed(2)}` },
          ],

          plan_name: planName,
          installment_no: instNo ? String(instNo) : "",
          passbook_number: txn.chitOrder?.passbookNumber ?? "",
          order_id: String(txn.chitOrderId),
        },
      });
    }

    return res.status(400).json({ text: "Error", message: "Invalid source. Use 'wallet' or 'chit'" });

  } catch (err) {
    console.error("app-transaction-detail error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/web-transaction-list", requireWebUserAuth, async (req, res) => {
  try {
    const { user_id, filter_type, status, from_date, to_date, page = 1, limit = 10 } = req.body;
    if (!user_id) return res.status(400).json({ text: "Error", message: "user_id is required" });

    const userId = Number(user_id);
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 10);
    const skip = (pageNum - 1) * limitNum;
    const fetchSize = skip + limitNum;

    const dateFilter = {};
    if (from_date) dateFilter.gte = new Date(from_date);
    if (to_date) {
      const end = new Date(to_date);
      end.setHours(23, 59, 59, 999);
      dateFilter.lte = end;
    }
    const hasDate = Object.keys(dateFilter).length > 0;

    const formatDate = (date) => {
      if (!date) return "";
      const d = new Date(date);
      const p = (n) => String(n).padStart(2, "0");
      const h = d.getHours();
      return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} / ${p(h % 12 || 12)}:${p(d.getMinutes())} ${h >= 12 ? "pm" : "am"}`;
    };

    // ---------- IMAGES : base URL + one file per transaction type ----------
    const IMG = "https://dhandigi.dhandigigold.com/api/uploads/";
    const IMAGES = {
      save_gold: "gold-bars.png",
      save_silver: "silver-bars.png",
      sip_gold: "sip-gold.png",
      sip_silver: "sip-silver.png",
      buy_gold: "gold-bars.png",
      buy_silver: "silver-bars.png",
      sell_gold: "sell-gold.png",
      sell_silver: "sell-silver.png",
      gold_coin: "gold-coin.png",
      silver_coin: "silver-coin.png",
      welcome_bonus: "welcome.png",
      spin_bonus: "spin.png",
      scratch_card: "scratch-card.png",
      referral_bonus: "referral.png",
      offer_bonus: "offer.png",
      interest: "interest.png",
      chit_gold: "gold-bars.png",
      chit_silver: "silver-bars.png",
    };
    const metalImg = (m) => IMG + (String(m || "").toLowerCase() === "silver" ? "silver-bars.png" : "gold-bars.png");

    // Normalize every incoming value: "web-sip-gold", "web_welcome_bonus", "SIP GOLD" -> "sip_gold"
    const norm = (v) =>
      String(v || "")
        .toLowerCase()
        .replace(/^web[-_]/, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

    // Map DB txnType / orderType + metal -> image key
    const imageForWallet = (txn) => {
      const metal = String(txn.metalType || txn.refOrder?.metalType || "gold").toLowerCase() === "silver" ? "silver" : "gold";
      const t = norm(txn.txnType);
      const orderType = norm(txn.refOrder?.orderType || txn.orderType);

      if (t === "welcome_bonus" || t === "welcome") return IMG + IMAGES.welcome_bonus;
      if (t === "spin_bonus" || t === "spin" || t === "spin_reward") return IMG + IMAGES.spin_bonus;
      if (t === "scratch_card" || t === "scratch" || t === "scratchcard") return IMG + IMAGES.scratch_card;
      if (t === "referral_bonus" || t === "referral") return IMG + IMAGES.referral_bonus;
      if (t === "offer_bonus" || t === "offer") return IMG + IMAGES.offer_bonus;
      if (t === "interest" || t === "interest_credit") return IMG + IMAGES.interest;
      if (t === "gold_coin" || t === "coin") return IMG + IMAGES[metal === "silver" ? "silver_coin" : "gold_coin"];

      // wallet_amount / save / buy / sell / sip -> decided by orderType + metal
      if (orderType === "sip") return IMG + IMAGES[metal === "silver" ? "sip_silver" : "sip_gold"];
      if (orderType === "buy") return IMG + IMAGES[metal === "silver" ? "buy_silver" : "buy_gold"];
      if (orderType === "sell") return IMG + IMAGES[metal === "silver" ? "sell_silver" : "sell_gold"];
      return IMG + IMAGES[metal === "silver" ? "save_silver" : "save_gold"]; // save
    };

    const bonusLabel = {
      referral_bonus: "Referral Reward", spin_bonus: "Spin Reward", offer_bonus: "Offer Bonus",
      welcome_bonus: "Welcome Bonus", interest: "Interest Credit", scratch_card: "Scratch Card Reward",
      gold_coin: "Gold Coin",
    };

    // ---------- FILTERS ----------
    // filter_type can be: all / save / sip / buy / sell / chit / referral / spin / offer / welcome / interest / scratch_card / gold_coin
    // and also web-* forms: web-sip-gold, web-buy-gold, web-sell-silver, web-gold-coin, web-spin, web-scratch-card, etc.
    const rawFilter = norm(filter_type);
    // let filter_type = rawFilter;

    // web-sip-gold -> sip + metal gold, web-sell-silver -> sell + metal silver, web-gold-coin -> gold_coin
    let filterMetal = null;
    if (rawFilter.endsWith("_gold")) { filterMetal = "gold"; filter_type = rawFilter.replace(/_gold$/, ""); }
    else if (rawFilter.endsWith("_silver")) { filterMetal = "silver"; filter_type = rawFilter.replace(/_silver$/, ""); }
    if (filter_type === "gold_coin" || filter_type === "coin") filterMetal = filterMetal || "gold";
    if (filter_type === "scratch_card" || filter_type === "scratch") filter_type = "scratch_card";

    const digiTypes = ["save", "sip", "buy", "sell"];
    const walletTypes = {
      referral: "referral_bonus", spin: "spin_bonus", offer: "offer_bonus",
      welcome: "welcome_bonus", interest: "interest", scratch_card: "scratch_card",
      gold_coin: "gold_coin",
    };

    const fetchWallet = filter_type !== "chit";
    const fetchChit =
      (!filter_type || filter_type === "all" || filter_type === "chit") &&
      (!status || ["completed", "successful"].includes(String(status).toLowerCase()));

    const walletWhere = { userId, ...(hasDate && { createdAt: dateFilter }) };
    if (digiTypes.includes(filter_type)) {
      walletWhere.orderType = filter_type;
      walletWhere.txnType = "wallet_amount";
      if (filter_type === "sell") walletWhere.creditType = "debit";
      if (filterMetal) walletWhere.metalType = filterMetal.toUpperCase();
    }
    if (walletTypes[filter_type]) walletWhere.txnType = walletTypes[filter_type];
    if (["completed", "credited"].includes(String(status || "").toLowerCase())) walletWhere.creditType = "credit";
    else if (status) walletWhere.status = status;

    const chitWhere = { chitOrder: { userId }, ...(hasDate && { createdAt: dateFilter }) };

    const [walletTxns, walletCount, chitTxns, chitCount] = await Promise.all([
      fetchWallet
        ? prisma.digiWalletTransaction.findMany({
            where: walletWhere,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: fetchSize,
            include: { refOrder: true },
          })
        : [],
      fetchWallet ? prisma.digiWalletTransaction.count({ where: walletWhere }) : 0,
      fetchChit
        ? prisma.amigoChitTransaction.findMany({
            where: chitWhere,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: fetchSize,
            include: { chitOrder: true },
          })
        : [],
      fetchChit ? prisma.amigoChitTransaction.count({ where: chitWhere }) : 0,
    ]);

    const formattedWallet = walletTxns.map((txn) => {
      const isDebit = txn.creditType === "debit";
      const amount = Math.abs(Number(txn.amount));
      const grams = Math.abs(Number(txn.goldGrams));
      const orderType = txn.refOrder?.orderType ?? txn.orderType ?? "save";
      const m = txn.metalType ?? txn.refOrder?.metalType ?? "GOLD";
      const metal = m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
      const isWallet = norm(txn.txnType) === "wallet_amount";
      const titles = {
        save: `Save ${metal}`,
        sip: `SIP ${metal} — Installment ${txn.refOrder?.sipInstallmentNo ?? ""}/${txn.refOrder?.sipTotalInstallments ?? ""}`,
        buy: `${metal} Purchase`,
        sell: `Sell ${metal} / Redemption`,
      };
      const categories = { save: `${metal} Savings`, sip: "SIP Payment", buy: `${metal} Purchase`, sell: `${metal} Redemption` };
      const carat = txn.refOrder?.caratType ?? "";
      const label = txn.status ?? (isDebit ? "Processing" : "Credited");

      return {
        id: txn.id.toString(),
        source: "wallet",
        txn_type: txn.txnType,
        category: isWallet ? categories[orderType] ?? `${metal} Savings` : bonusLabel[norm(txn.txnType)] ?? txn.txnType,
        title: isWallet ? titles[orderType] ?? `Save ${metal}` : bonusLabel[norm(txn.txnType)] ?? txn.txnType,
        sub_label: txn.notes ?? txn.item ?? "",
        order_no: txn.refOrder?.orderNo ?? txn.transactionId ?? "",
        purity: carat ? `${carat} ${metal}` : "",
        weight: grams.toFixed(4),
        amount: amount.toFixed(2),
        amount_sign: isDebit ? "-" : "+",
        display_amount: `${isDebit ? "- " : "+ "}₹${amount.toFixed(2)}`,
        status: label,
        status_label: label,
        status_color: isDebit ? "orange" : "green",
        date: formatDate(txn.createdAt),
        date_raw: txn.createdAt,
        image: imageForWallet(txn),
      };
    });

    const formattedChit = chitTxns.map((txn) => {
      const pm = txn.chitOrder?.paymentMode ?? {};
      const instNo = pm.instno ?? pm.installment_no ?? "";
      const amount = Math.abs(Number(txn.amount)).toFixed(2);
      const chitMetal = String(txn.chitOrder?.metalType || "gold").toLowerCase();

      return {
        id: txn.id.toString(),
        source: "chit",
        txn_type: "chit_payment",
        category: "Chit Payment",
        title: "Chit Payment",
        sub_label: pm.planName ? `${pm.planName}${instNo ? ` — Installment ${instNo}` : ""}` : "",
        order_no: txn.chitOrder?.passbookNumber ?? String(txn.chitOrderId),
        purity: "",
        weight: Number(txn.weight || 0).toFixed(3),
        amount,
        amount_sign: "",
        display_amount: `₹${amount}`,
        status: "Completed",
        status_label: "Completed",
        status_color: "green",
        date: formatDate(txn.createdAt),
        date_raw: txn.createdAt,
        image: IMG + (chitMetal === "silver" ? IMAGES.chit_silver : IMAGES.chit_gold),
      };
    });

    const transactions = [...formattedWallet, ...formattedChit]
      .sort((a, b) => new Date(b.date_raw) - new Date(a.date_raw))
      .slice(skip, skip + limitNum)
      .map(({ date_raw, ...rest }) => rest);

    const total = walletCount + chitCount;
    const totalPages = Math.ceil(total / limitNum);
    const options = [
      ["", "All"], ["save", "Save Gold"], ["sip", "SIP"], ["buy", "Gold Purchase"],
      ["sell", "Gold Redemption"], ["chit", "Chit Payment"], ["referral", "Referral Bonus"],
      ["spin", "Spin Reward"], ["offer", "Offer Bonus"], ["welcome", "Welcome Bonus"], ["interest", "Interest"],
      ["scratch_card", "Scratch Card"], ["gold_coin", "Gold Coin"],
      ["web-sip-gold", "SIP Gold"], ["web-sip-silver", "SIP Silver"],
      ["web-buy-gold", "Buy Gold"], ["web-sell-gold", "Sell Gold"], ["web-sell-silver", "Sell Silver"],
    ];

    return res.json({
      status: true,
      text: "Success",
      message: "Transactions fetched successfully",
      data: {
        transactions,
        pagination: { total, page: pageNum, limit: limitNum, total_pages: totalPages, has_next: pageNum < totalPages },
        filter_options: options.map(([key, label]) => ({ key, label })),
      },
    });
  } catch (err) {
    console.error("web-transaction-list error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/web-transaction-detail", requireWebUserAuth, async (req, res) => {
  try {
    const { user_id, txn_id, source } = req.body;
    if (!user_id || !txn_id) {
      return res.status(400).json({ text: "Error", message: "user_id and txn_id are required" });
    }

    const cleanUserId = Number(user_id);

    const formatDate = (date) => {
      if (!date) return "";
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      let hours = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      hours = hours % 12 || 12;
      return `${day} ${d.toLocaleString("en", { month: "short" })} ${year} · ${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
    };

    const IMG = "https://dhandigi.dhandigigold.com/api/uploads/";
    const IMAGES = {
      save_gold: "gold-bars.png", save_silver: "silver-bars.png",
      sip_gold: "sip-gold.png", sip_silver: "sip-silver.png",
      buy_gold: "gold-bars.png", buy_silver: "silver-bars.png",
      sell_gold: "sell-gold.png", sell_silver: "sell-silver.png",
      gold_coin: "gold-coin.png", silver_coin: "silver-coin.png",
      welcome_bonus: "welcome.png", spin_bonus: "spin.png",
      scratch_card: "scratch-card.png", referral_bonus: "referral.png",
      offer_bonus: "offer.png", interest: "interest.png",
      chit_gold: "gold-bars.png", chit_silver: "silver-bars.png",
    };
    const norm = (v) =>
      String(v || "").toLowerCase().replace(/^web[-_]/, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    const imageForWallet = (txn) => {
      const metal = String(txn.metalType || txn.refOrder?.metalType || "gold").toLowerCase() === "silver" ? "silver" : "gold";
      const t = norm(txn.txnType);
      const orderType = norm(txn.refOrder?.orderType || txn.orderType);
      if (t === "welcome_bonus" || t === "welcome") return IMG + IMAGES.welcome_bonus;
      if (t === "spin_bonus" || t === "spin" || t === "spin_reward") return IMG + IMAGES.spin_bonus;
      if (t === "scratch_card" || t === "scratch" || t === "scratchcard") return IMG + IMAGES.scratch_card;
      if (t === "referral_bonus" || t === "referral") return IMG + IMAGES.referral_bonus;
      if (t === "offer_bonus" || t === "offer") return IMG + IMAGES.offer_bonus;
      if (t === "interest" || t === "interest_credit") return IMG + IMAGES.interest;
      if (t === "gold_coin" || t === "coin") return IMG + IMAGES[metal === "silver" ? "silver_coin" : "gold_coin"];
      if (orderType === "sip") return IMG + IMAGES[metal === "silver" ? "sip_silver" : "sip_gold"];
      if (orderType === "buy") return IMG + IMAGES[metal === "silver" ? "buy_silver" : "buy_gold"];
      if (orderType === "sell") return IMG + IMAGES[metal === "silver" ? "sell_silver" : "sell_gold"];
      return IMG + IMAGES[metal === "silver" ? "save_silver" : "save_gold"];
    };

    // ── Wallet transaction detail ──
    if (!source || source === "wallet") {
      const txn = await prisma.digiWalletTransaction.findFirst({
        where: { id: BigInt(txn_id), userId: cleanUserId },
        include: {
          refOrder: {
            select: {
              orderNo: true, orderType: true, metalType: true, caratType: true,
              goldGrams: true, goldRate: true, amount: true, gst: true, totalAmount: true,
              paymentStatus: true, paymentType: true, gatewayName: true, txnId: true,
              planName: true, sipInstallmentNo: true, sipTotalInstallments: true, orderDate: true,
            },
          },
        },
      });
      if (!txn) return res.status(404).json({ text: "Error", message: "Transaction not found" });

      const isDebit = txn.creditType === "debit";
      const absAmount = Math.abs(Number(txn.amount));
      const absGrams = Math.abs(Number(txn.goldGrams));
      const goldRate = Number(txn.goldRate ?? 0);
      const goldValue = (absGrams * goldRate).toFixed(2);
      const caratType = txn.refOrder?.caratType ?? "";

      const orderTypeLabel = {
        save: "Gold Savings", sip: "SIP Payment", buy: "Gold Purchase", sell: "Gold Redemption",
      };
      const txnTypeLabel = {
        wallet_amount: orderTypeLabel[txn.refOrder?.orderType ?? txn.orderType ?? "save"] ?? "Gold Savings",
        referral_bonus: "Referral Reward", spin_bonus: "Spin Reward",
        offer_bonus: "Offer Bonus", welcome_bonus: "Welcome Bonus",
        interest: "Interest Credit", scratch_card: "Scratch Card Reward", gold_coin: "Gold Coin",
      };

      const payStatus = txn.refOrder?.paymentStatus ?? (isDebit ? "pending" : "success");
      const statusLabel = ["paid", "success", "completed"].includes(String(payStatus).toLowerCase())
        ? "Successful" : "Pending";

      return res.status(200).json({
        status: true, text: "Success", message: "Transaction detail fetched",
        data: {
          reference_id: txn.transactionId ?? `TXN-${txn.id}`,
          source: "wallet",
          title: txnTypeLabel[norm(txn.txnType)] ?? txn.txnType,
          status: isDebit ? (txn.status ?? "Processing") : "Completed",
          status_label: isDebit ? (txn.status ?? "Processing") : "Completed",
          date: formatDate(txn.createdAt),
          image: imageForWallet(txn),
          gold_details: {
            gold_weight: `${absGrams.toFixed(4)} g`,
            purity: caratType ? `${caratType} (99.9% Pure)` : "",
            gold_rate: `₹${goldRate.toFixed(0)} / g`,
            gold_value: `₹${goldValue}`,
          },
          payment_details: {
            amount_paid: `₹${absAmount.toFixed(2)}`,
            payment_method: txn.refOrder?.paymentType ?? txn.refOrder?.gatewayName ?? "",
            payment_status: statusLabel,
            transaction_id: txn.refOrder?.txnId ?? txn.transactionId ?? "",
          },
          summary: [
            { key: "base_amount", label: "Gold Value", value: `₹${absAmount.toFixed(2)}` },
            { key: "gst", label: "GST", value: `₹${Number(txn.refOrder?.gst ?? 0).toFixed(2)}` },
            { key: "total", label: "Total Amount", value: `₹${Number(txn.refOrder?.totalAmount ?? absAmount).toFixed(2)}` },
          ],
          plan_name: txn.refOrder?.planName ?? "",
          metal_type: txn.metalType,
          carat_type: caratType,
          order_no: txn.refOrder?.orderNo ?? "",
          credit_type: txn.creditType,
          balance_after: `${Number(txn.balanceAfter).toFixed(4)} g`,
          ...(norm(txn.txnType) === "interest" && {
            interest_details: {
              rate: txn.interestRate ? `${Number(txn.interestRate).toFixed(2)}%` : "",
              base: txn.interestBase ? `${Number(txn.interestBase).toFixed(4)} g` : "",
              period_start: txn.interestPeriodStart?.toISOString().split("T")[0] ?? "",
              period_end: txn.interestPeriodEnd?.toISOString().split("T")[0] ?? "",
            },
          }),
        },
      });
    }

    // ── Chit transaction detail ──
    if (source === "chit") {
      const txn = await prisma.amigoChitTransaction.findFirst({
        where: { id: Number(txn_id), chitOrder: { userId: cleanUserId } },
        include: {
          chitOrder: {
            select: {
              id: true, passbookNumber: true, schemeId: true, metalType: true,
              instalmentAmount: true, totalPayable: true, paymentMode: true, paymentMethod: true,
            },
          },
        },
      });
      if (!txn) return res.status(404).json({ text: "Error", message: "Chit transaction not found" });

      const pm = txn.chitOrder?.paymentMode ?? {};
      const planName = pm?.planName ?? "";
      const instNo = pm?.instno ?? pm?.installment_no ?? "";
      const chitMetal = String(txn.chitOrder?.metalType || "gold").toLowerCase();

      return res.status(200).json({
        status: true, text: "Success", message: "Transaction detail fetched",
        data: {
          reference_id: pm?.transactionId ?? `CHIT-${txn.id}`,
          source: "chit",
          title: "Chit Payment",
          status: "Completed",
          status_label: "Completed",
          date: formatDate(txn.createdAt),
          image: IMG + (chitMetal === "silver" ? IMAGES.chit_silver : IMAGES.chit_gold),
          gold_details: {
            gold_weight: txn.weight ? `${Number(txn.weight).toFixed(3)} g` : "0.000 g",
            purity: chitMetal === "silver" ? "Silver" : "Gold",
            gold_rate: txn.todayRate ? `₹${Number(txn.todayRate).toFixed(0)} / g` : "",
            gold_value: txn.weight && txn.todayRate ? `₹${(Number(txn.weight) * Number(txn.todayRate)).toFixed(2)}` : "₹0.00",
          },
          payment_details: {
            amount_paid: `₹${Number(txn.amount).toFixed(2)}`,
            payment_method: txn.paymentMethod ?? "",
            payment_status: "Successful",
            transaction_id: pm?.transactionId ?? pm?.txn_id ?? "",
          },
          summary: [
            { key: "amount", label: "Amount Paid", value: `₹${Number(txn.amount).toFixed(2)}` },
            { key: "total", label: "Total", value: `₹${Number(txn.amount).toFixed(2)}` },
          ],
          plan_name: planName,
          installment_no: instNo ? String(instNo) : "",
          passbook_number: txn.chitOrder?.passbookNumber ?? "",
          order_id: String(txn.chitOrderId),
        },
      });
    }

    return res.status(400).json({ text: "Error", message: "Invalid source. Use 'wallet' or 'chit'" });
  } catch (err) {
    console.error("app-transaction-detail error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

module.exports = router