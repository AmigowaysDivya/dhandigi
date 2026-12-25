const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { requireWebUserAuth } = require("../middleware/webAuth");

const ALLOWED_METHODS = [
  "card",
  "credit_card",
  "debit_card",
  "net_banking",
  "upi_collect",
  "upi_pay",
  "upi_intent",
  "upi",
  "admin_order",
  "bonus",
];

const BONUS_RATE_MODES = ["LIVE", "DATE"];

// Accepts true/false, "true"/"false", 1/0, "1"/"0"
function toBool(value) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function cleanMethods(value) {
  if (!Array.isArray(value)) return [];
  return ALLOWED_METHODS.filter((m) => value.includes(m));
}

function hasValidCharge(charges) {
  return (
    Array.isArray(charges) &&
    charges.some(
      (c) =>
        c &&
        String(c.name || "").trim() !== "" &&
        c.value !== "" &&
        c.value !== null &&
        c.value !== undefined,
    )
  );
}

// Adjustment is only allowed when the section has a valid charge
function resolveAdjustment(enabled, methods, charges, sectionName) {
  if (!hasValidCharge(charges)) {
    return { enabled: false, methods: [] };
  }

  const isEnabled = Boolean(enabled);
  const cleaned = isEnabled ? cleanMethods(methods) : [];

  if (isEnabled && cleaned.length === 0) {
    return {
      error: `Select at least one payment method for ${sectionName}`,
    };
  }

  return { enabled: isEnabled, methods: cleaned };
}

router.post("/save-extra-metal-settings", requireAdminAuth, async (req, res) => {
  try {
    const {
      metalTax,
      buyMetalTax,
      taxDeduction,
      saveCharges,
      deliveryCharge,
      freeDelivery,
      deliveryPeriod,
      buyCharges,
      sellGST,
      sellCharges,
      saveAdjEnabled,
      saveAdjMethods,
      buyAdjEnabled,
      buyAdjMethods,
      sellAdjEnabled,
      sellAdjMethods,
      spinGstEnabled,
  giftGstEnabled,
  scratchGstEnabled,
  cashForGoldGstEnabled,
  pawnBookingGstEnabled,
  bonusRateMode,
    } = req.body;

    const deliveryPeriodInt = parseInt(deliveryPeriod, 10);
    if (Number.isNaN(deliveryPeriodInt)) {
      return res
        .status(400)
        .json({ success: false, message: "deliveryPeriod must be a number" });
    }

    const saveAdj = resolveAdjustment(
      saveAdjEnabled,
      saveAdjMethods,
      saveCharges,
      "DigiGold / Silver",
    );
    const buyAdj = resolveAdjustment(
      buyAdjEnabled,
      buyAdjMethods,
      buyCharges,
      "Ecommerce",
    );
    const sellAdj = resolveAdjustment(
      sellAdjEnabled,
      sellAdjMethods,
      sellCharges,
      "Sell",
    );

    const adjError = saveAdj.error || buyAdj.error || sellAdj.error;
    if (adjError) {
      return res.status(400).json({ success: false, message: adjError });
    }

    const taxDeductionFlag = taxDeduction === "after" ? "ONE" : "ZERO";
    const bonusMode = String(bonusRateMode || "DATE").toUpperCase();
if (!BONUS_RATE_MODES.includes(bonusMode)) {
  return res.status(400).json({
    success: false,
    message: "bonusRateMode must be LIVE or DATE",
  });
}

    const data = {
      metalTax: String(metalTax),
      buyMetalTax: String(buyMetalTax),
      taxDeduction: taxDeductionFlag,
      saveCharges,
      deliveryCharge: String(deliveryCharge),
      freeDelivery: Boolean(freeDelivery),
      deliveryPeriod: deliveryPeriodInt,
      buyCharges,
      sellGST: String(sellGST),
      sellCharges,

      saveAdjEnabled: saveAdj.enabled,
      saveAdjMethods: saveAdj.methods,
      buyAdjEnabled: buyAdj.enabled,
      buyAdjMethods: buyAdj.methods,
      sellAdjEnabled: sellAdj.enabled,
      sellAdjMethods: sellAdj.methods,
      spinGstEnabled: toBool(spinGstEnabled),
  giftGstEnabled: toBool(giftGstEnabled),
  scratchGstEnabled: toBool(scratchGstEnabled),
  cashForGoldGstEnabled: toBool(cashForGoldGstEnabled),
  pawnBookingGstEnabled: toBool(pawnBookingGstEnabled),
  bonusRateMode: bonusMode,
    };

   const settings = await prisma.amigoMetalOtherCharges.upsert({
  where: { id: 1 },
  update: data,
  create: data,  // ✅ let Prisma auto-assign id=1
});

    res.json({ success: true, data: settings });
 } catch (error) {
  console.error(error); // keep full error in server logs

  // Prisma "column does not exist" or "table does not exist"
  if (error.code === 'P2010' || error.code === 'P1012' || error.message?.includes('does not exist')) {
    return res.status(500).json({
      success: false,
      message: "Database schema is out of sync. Please contact the administrator.",
    });
  }

  // Prisma validation error
  if (error.code === 'P2002') {
    return res.status(400).json({
      success: false,
      message: "A record with this value already exists.",
    });
  }

  // Generic fallback
  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
}
});

router.post("/get-extra-metal-settings", requireAdminAuth, async (req, res) => {
  try {
    const settings = await prisma.amigoMetalOtherCharges.findUnique({
      where: { id: 1 },
    });

    if (!settings) {
      return res.json({ success: true, data: null });
    }

    res.json({
      success: true,
      data: {
        ...settings,
        // Convert enum back for the frontend
        taxDeduction: settings.taxDeduction === "ONE" ? "before" : "after",
      },
    });
   } catch (error) {
  console.error(error); // keep full error in server logs

  // Prisma "column does not exist" or "table does not exist"
  if (error.code === 'P2010' || error.code === 'P1012' || error.message?.includes('does not exist')) {
    return res.status(500).json({
      success: false,
      message: "Database schema is out of sync. Please contact the administrator.",
    });
  }

  // Prisma validation error
  if (error.code === 'P2002') {
    return res.status(400).json({
      success: false,
      message: "A record with this value already exists.",
    });
  }

  // Generic fallback
  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
}
});

router.post("/get-metal-settings", requireWebUserAuth, async (req, res) => {
  try {
    const settings = await prisma.amigoMetalOtherCharges.findUnique({
      where: { id: 1 },
    });

    if (!settings) {
      return res.json({ success: true, data: null });
    }

    res.json({
      success: true,
      data: {
        ...settings,
        // Convert enum back for the frontend
        taxDeduction: settings.taxDeduction === "ONE" ? "before" : "after",
      },
    });
   } catch (error) {
  console.error(error); // keep full error in server logs

  // Prisma "column does not exist" or "table does not exist"
  if (error.code === 'P2010' || error.code === 'P1012' || error.message?.includes('does not exist')) {
    return res.status(500).json({
      success: false,
      message: "Database schema is out of sync. Please contact the administrator.",
    });
  }

  // Prisma validation error
  if (error.code === 'P2002') {
    return res.status(400).json({
      success: false,
      message: "A record with this value already exists.",
    });
  }

  // Generic fallback
  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
}
});

module.exports = router;