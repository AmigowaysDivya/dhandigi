const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

router.post("/firebase-settings/view", requireAdminAuth, async (req, res) => {
    try {
      const settings =
        await prisma.amigoFirebaseSettings.findFirst({
          orderBy: {
            id: "asc",
          },
        });

      // No settings configured yet
      if (!settings) {
        return res.status(200).json({
          success: true,
          message: "Firebase settings not configured.",
          data: null,
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          id: settings.id,
          firebaseProjectId:
            settings.firebaseProjectId,
          firebaseJson:
            settings.firebaseJson,
          createdAt: settings.createdAt,
          updatedAt: settings.updatedAt,
        },
      });
    } catch (error) {
      console.error(
        "Failed to fetch Firebase settings:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch Firebase settings.",
      });
    }
  }
);

router.post("/firebase-settings", requireAdminAuth, async (req, res) => {
    try {
      const {
        firebaseProjectId,
        firebaseJson,
      } = req.body;

      // ----------------------------------------
      // Validation
      // ----------------------------------------

      if (!firebaseProjectId?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Firebase Project ID is required.",
        });
      }

      if (
        !firebaseJson ||
        typeof firebaseJson !== "object" ||
        Array.isArray(firebaseJson)
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid Firebase JSON is required.",
        });
      }

      // ----------------------------------------
      // Check existing settings
      // ----------------------------------------

      const existingSettings =
        await prisma.amigoFirebaseSettings.findFirst();

      let result;

      // ----------------------------------------
      // Update existing settings
      // ----------------------------------------

      if (existingSettings) {
        result =
          await prisma.amigoFirebaseSettings.update({
            where: {
              id: existingSettings.id,
            },

            data: {
              firebaseProjectId:
                firebaseProjectId.trim(),

              firebaseJson,
            },
          });

        return res.status(200).json({
          success: true,
          message:
            "Firebase settings updated successfully.",
          data: {
            id: result.id,
            firebaseProjectId:
              result.firebaseProjectId,
            updatedAt: result.updatedAt,
          },
        });
      }

      // ----------------------------------------
      // Create settings
      // ----------------------------------------

      result =
        await prisma.amigoFirebaseSettings.create({
          data: {
            firebaseProjectId:
              firebaseProjectId.trim(),
            firebaseJson,
          },
        });

      return res.status(201).json({
        success: true,
        message:
          "Firebase settings saved successfully.",
        data: {
          id: result.id,
          firebaseProjectId: result.firebaseProjectId,
          createdAt: result.createdAt,
        },
      });
    } catch (error) {
      console.error(
        "Failed to save Firebase settings:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to save Firebase settings.",
      });
    }
  }
);

module.exports = router