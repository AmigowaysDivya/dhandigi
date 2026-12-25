const express = require("express");
const router = express.Router();
const prisma = require("../prisma");

const defaultSettings = [
  {
    type: "SAVE_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "SELL_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "BUY_GOLD",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "PAWN_BOOKING",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "OLD_GOLD_SELL",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
  {
    type: "USER_KYC",
    kycMandatory: 0,
    minimumAmount: 0,
    aadhaarMandatory: false,
    panMandatory: false,
    bankMandatory: false,
    allowedStates: [],
  },
];

router.post("/kyc-settings", async (req, res) => {
  try {
    for (const setting of defaultSettings) {
      await prisma.amigoKycSettings.upsert({
        where: {
          type: setting.type,
        },
        update: {},
        create: setting,
      });
    }

    return res.status(200).json({
      success: true,
      message: "KYC settings initialized successfully.",
    });
  } catch (error) {
    console.error("Failed to initialize KYC settings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to initialize KYC settings.",
    });
  }
});

module.exports = router;
