const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

router.post(
  "/get-payment-due-alert-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const row = await prisma.amigoPaymentDueAlertSettings.findUnique({
        where: { id: 1 },
      });

      res.json({
        success: true,
        data: row ? { days: row.days } : { days: [] },
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  }
);

router.post(
  "/save-payment-due-alert-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { days } = req.body;

      if (
        !Array.isArray(days) ||
        !days.every((d) => Number.isInteger(d) && d > 0)
      ) {
        return res.status(400).json({
          success: false,
          message: "days must be an array of positive integers",
        });
      }

      const settings = await prisma.amigoPaymentDueAlertSettings.upsert({
        where: { id: 1 },

        update: { days },

        create: {
          id: 1,
          days,
        },
      });

      res.json({
        success: true,
        message: "Settings saved successfully",
        data: settings,
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  }
);

module.exports = router;