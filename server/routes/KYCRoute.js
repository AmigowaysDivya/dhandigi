const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ============================================================
// GET ALL INVESTMENT RESTRICTION SETTINGS
// ============================================================
// Returns the 5 predefined records.
//
// POST:
// /investment-restriction-settings/list
// ============================================================

router.post(
  "/investment-restriction-settings/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const settings = await prisma.amigoKycSettings.findMany({
        orderBy: {
          id: "asc",
        },
      });

      return res.status(200).json({
        success: true,
        data: settings,
      });
    } catch (error) {
      console.error("Failed to fetch investment restriction settings:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch investment restriction settings.",
      });
    }
  },
);

// ============================================================
// UPDATE INVESTMENT RESTRICTION SETTINGS
// ============================================================
// Only UPDATE is allowed.
// There is NO CREATE API.
//
// PUT:
// /investment-restriction-settings/:id
// ============================================================

router.post(
  "/investment-restriction-settings/:id",
  requireAdminAuth,
  async (req, res) => {
    try {
      // 1. Validate record ID
      const recordId = Number(req.params.id);

      if (!Number.isInteger(recordId) || recordId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid investment restriction settings ID.",
        });
      }

      // 2. Get request body
      const {
        kycMandatory,
        minimumAmount,
        aadhaarMandatory,
        panMandatory,
        bankMandatory,
        allowedStates,
      } = req.body;

      // 3. Find existing record
      const existingSettings = await prisma.amigoKycSettings.findUnique({
        where: { id: recordId },
      });

      if (!existingSettings) {
        return res.status(404).json({
          success: false,
          message: "Investment restriction settings record not found.",
        });
      }

      const isSaveGold = existingSettings.type === "SAVE_GOLD";

      // 4. Validate KYC mandatory
      if (
        kycMandatory !== 0 &&
        kycMandatory !== 1 &&
        kycMandatory !== "0" &&
        kycMandatory !== "1" &&
        kycMandatory !== false &&
        kycMandatory !== true
      ) {
        return res.status(400).json({
          success: false,
          message: "KYC mandatory must be 0 or 1.",
        });
      }

      const cleanedKycMandatory =
        kycMandatory === true || kycMandatory === 1 || kycMandatory === "1"
          ? 1
          : 0;

      const isKycActive = cleanedKycMandatory === 1;

      // 5. Validate minimum amount
      let amount = Number(existingSettings.minimumAmount ?? 0);

      if (isSaveGold && isKycActive) {
        if (
          minimumAmount === undefined ||
          minimumAmount === null ||
          minimumAmount === ""
        ) {
          return res.status(400).json({
            success: false,
            message: "Minimum amount is required.",
          });
        }

        amount = Number(minimumAmount);

        if (!Number.isFinite(amount) || amount < 0) {
          return res.status(400).json({
            success: false,
            message: "Minimum amount must be a valid non-negative number.",
          });
        }
      }

      // 6. Validate mandatory flags
      if (typeof aadhaarMandatory !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Aadhaar mandatory must be true or false.",
        });
      }

      if (typeof panMandatory !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "PAN mandatory must be true or false.",
        });
      }

      if (typeof bankMandatory !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Bank mandatory must be true or false.",
        });
      }

      // 7. Validate allowed states
      if (!Array.isArray(allowedStates)) {
        return res.status(400).json({
          success: false,
          message: "Allowed states must be an array.",
        });
      }

      const cleanedStates = [
        ...new Set(
          allowedStates
            .filter((state) => typeof state === "string" && state.trim() !== "")
            .map((state) => state.trim()),
        ),
      ];

      // 8. Update database
      const updatedSettings = await prisma.amigoKycSettings.update({
        where: { id: recordId },
        data: {
          kycMandatory: cleanedKycMandatory,
          minimumAmount: amount,

          aadhaarMandatory,
          panMandatory,
          bankMandatory,

          allowedStates: cleanedStates,
        },
      });

      // 9. Success response
      return res.status(200).json({
        success: true,
        message: "Investment restriction settings updated successfully.",
        data: updatedSettings,
      });
    } catch (error) {
      console.error("Failed to update investment restriction settings:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to update investment restriction settings.",
        error: error.message
      });
    }
  },
);

module.exports = router;
