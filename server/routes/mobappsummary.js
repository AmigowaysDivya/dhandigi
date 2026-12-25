const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const { notifyAdminOrderEvent } = require("../utils/adminWebPush");
const pincode = require("pincode");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const { buildInvoiceUrl } = require("../utils/invoiceDownload");
const {
  upload,
  getImageUrl,
  getBannerImageUrl,
  getWebBannerImageUrl,
} = require("../middleware/upload");
const { Decimal } = require("@prisma/client/runtime/library");
const {
  getWalletTotals,
  addBonusCash,
  GRAMS_FILTER,
  BONUS_TYPES,
} = require("../utils/walletBalance");
// const { generatePhonePeToken } = require("../routes/mobordersgateway");
const { buildRequestNumber } = require("../utils/Invoice/invoiceService");
const { generateTxnId } = require("../utils/prefixTxnId");
const formatDate = (date) => {
  if (!date) return "01-01-70";

  const dateStr = String(date).substring(0, 10);
  const [yyyy, mm, dd] = dateStr.split("-");
  if (yyyy && mm && dd) return `${dd}-${mm}-${yyyy.substring(2)}`;

  const d = new Date(date);
  const d2 = String(d.getDate()).padStart(2, "0");
  const m2 = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).substring(2);
  return `${d2}-${m2}-${yy}`;
};


/**
 * Generates an order number from AmigoChitOrderPrefix config.
 * @param {string} title  - The title to look up, e.g. "DIGIGOLD SAVE ORDER"
 * @param {object} prisma - Prisma client instance
 * @returns {Promise<string>} Generated order number, e.g. "DGS-00042-2025-SF"
 */


async function generateOrderNo(titleKey, prisma) {
  const titleMap = {
    SAVE: "DIGIGOLD SAVE ORDER",
    SIP: "DIGIGOLD SIP ORDER",
    SELL: "DIGIGOLD SELL ORDER",
    BUY: "DIGIGOLD BUY ORDER",
  };

  const title = titleMap[titleKey] || titleKey;
  const config = await prisma.amigoChitOrderPrefix.findFirst({
    where: { title },
  });

  // ── Fallback if no config found ───────────────────────────────
  if (!config) {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    console.warn(
      `[generateOrderNo] No prefix config for "${title}". Fallback used.`,
    );
    return `ORD-${ts}-${rand}`;
  }

  // ── Next auto-increment number ────────────────────────────────
  const startingNumber = Number(config.startingNumber || 1);

  const usedCount = await prisma.digigoldOrder.count({
    where: { orderNo: { startsWith: config.prefix } },
  });

  const nextNumber = startingNumber + usedCount;
  const paddedNumber = String(nextNumber).padStart(
    String(startingNumber).length,
    "0",
  );

  // ── Date segment — same as preview "today's date" ─────────────
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = String(now.getFullYear());
  const dateSegment = `${day}${month}${year}`; // e.g. 29092026

  // ── Map slots exactly as the preview does ─────────────────────
  const sep = config.separator || "-";
  const slotMap = {
    prefix: config.prefix || "",
    suffix: config.suffix || "",
    autoincrementnumber: paddedNumber,
    "date-month-year": dateSegment,
    none: null,
  };

  const format = Array.isArray(config.orderFormat)
    ? config.orderFormat
    : ["prefix", "autoincrementnumber", "date-month-year", "suffix"];

  const parts = format
    .map((slot) => slotMap[slot] ?? null)
    .filter((part) => part !== null && part !== "");

  // ── Join with separator — same as preview ─────────────────────
  return parts.join(sep);
}

async function checkKycRequirement(
  prisma,
  { userId, restrictionType, orderAmount },
) {
  const settings = await prisma.amigoKycSettings.findUnique({
    where: { type: restrictionType },
  });

  // No settings row, or KYC switched off -> nothing to enforce
  if (!settings || Number(settings.kycMandatory) !== 1) {
    return { allowed: true };
  }

  // Only enforce when the order is above the minimum amount
  if (Number(orderAmount) <= Number(settings.minimumAmount)) {
    return { allowed: true };
  }

  // ASSUMPTION: replace with your real user/KYC model and field names
  const kyc = await prisma.userKyc.findFirst({
    where: { userId: Number(userId) },
    select: { aadhaarVerified: true, panVerified: true, bankVerified: true },
  });

  const missing = [];
  if (settings.aadhaarMandatory && !kyc?.aadhaarVerified)
    missing.push("Aadhaar");
  if (settings.panMandatory && !kyc?.panVerified) missing.push("PAN");
  if (settings.bankMandatory && !kyc?.bankVerified) missing.push("Bank");

  if (missing.length) {
    return {
      allowed: false,
      missing,
      message: `Please complete ${missing.join(", ")} verification to invest above ₹${Number(settings.minimumAmount)}`,
    };
  }
  return { allowed: true };
}

// ── Language JSON loader ──────────────────────────────────────
const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const LANG_ALIASES = { ka: "kn", ma: "ml" };

const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const oldCode = Object.keys(LANG_ALIASES).find(
    (k) => LANG_ALIASES[k] === lang,
  );
  const candidates = [lang, oldCode].filter(Boolean);

  langTranslations[lang] = {};
  for (const name of candidates) {
    const filePath = path.join(
      __dirname,
      "../lang/translation",
      `${name}.json`,
    );
    try {
      langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      break;
    } catch (e) { }
  }
  if (!Object.keys(langTranslations[lang]).length) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json`);
  }
}

function normalizeLang(input) {
  let code = String(input || "en")
    .toLowerCase()
    .split(",")[0]
    .split(";")[0]
    .split("-")[0]
    .trim();

  code = LANG_ALIASES[code] || code;
  return SUPPORTED_LANGS.includes(code) ? code : "en";
}

function t(key, lang = "en") {
  const code = normalizeLang(lang);
  const dict = langTranslations[code] || langTranslations["en"] || {};
  return dict[key] ?? langTranslations["en"]?.[key] ?? key;
}

function tf(key, lang = "en", vars = {}) {
  let text = t(key, lang);
  for (const [k, v] of Object.entries(vars)) {
    text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}

const { generateInvoicePdf } = require("../utils/Invoice/invoiceService");

/**

 *
 * @param {object} plan        - raw plan row (must have .purities and .metalType)
 * @param {Array}  purities    - all active purityType rows
 * @param {object} rates       - { boardRateGold, boardRateSilver }
 * @returns {Array}            - [{ karat, content, price }]
 */

function buildPlanMetals(plan, purities, rates) {
  const metalType = String(plan.metalType || "").toLowerCase();
  const planPurities = Array.isArray(plan.purities) ? plan.purities : [];

  const boardRate =
    metalType === "gold"
      ? Number(rates.boardRateGold || 0)
      : Number(rates.boardRateSilver || 0);
  const BASE_PURITY = metalType === "gold" ? 99.99 : 99.9;

  // Only use purities defined on the plan itself — never fall back to purityType table
  if (planPurities.length === 0) return [];

  // Normalize each entry: supports both string "24K" and object { karat, purityValue }
  return planPurities
    .map((p) => {
      let karat, purityValue;

      if (typeof p === "string") {
        // Plain string label — look up purityValue from the purityType table
        karat = p.trim();
        const match = purities.find(
          (pt) =>
            String(pt.metalType || "").toLowerCase() === metalType &&
            (pt.karatLabel || pt.purityName || "").trim() === karat,
        );
        purityValue = match ? Number(match.purityValue) : null;
      } else if (typeof p === "object" && p !== null) {
        karat = String(p.karat || p.karatLabel || "").trim();
        purityValue = p.purityValue != null ? Number(p.purityValue) : null;
      } else {
        return null;
      }

      if (!karat) return null;

      let price = String(boardRate);
      if (
        purityValue &&
        !isNaN(purityValue) &&
        purityValue > 0 &&
        purityValue !== BASE_PURITY
      ) {
        price = (boardRate * (purityValue / BASE_PURITY)).toFixed(2);
      }

      return { karat, content: "", price };
    })
    .filter(Boolean);
}

router.post(
  "/app-quick-savings-summary-calculation",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        karat: purity,
        input_type,
        amount,
        weight,
        plan_id,
        lang = "en",
      } = req.body;
      const language = normalizeLang(lang);

      // ----------------------------------------
      // 1. Validate
      // ----------------------------------------
      if (!user_id)
        return res
          .status(400)
          .json({ text: "Error", message: "User ID is required" });
      if (!metal_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Metal type is required" });
      if (!input_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Input type is required" });
      if (
        (input_type === "cash" || input_type === "rupees") &&
        (!amount || Number(amount) <= 0)
      )
        return res
          .status(400)
          .json({ text: "Error", message: "Amount is required" });
      if (
        (input_type === "weight" || input_type === "grams") &&
        (!weight || Number(weight) <= 0)
      )
        return res
          .status(400)
          .json({ text: "Error", message: "Weight is required" });
      if (!plan_id)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan ID is required" });

      const cleanUserId = Number(user_id);

      // ----------------------------------------
      // 2. Plan
      // ----------------------------------------
      const plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: {
          id: true,
          planName: true,
          metalType: true,
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          subscriptionPeriodValue: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!plan)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan not found" });

      // ----------------------------------------
      // 3. Live rates
      // ----------------------------------------
      let baseGoldRate = 0;
      let baseSilverRate = 0;
      try {
        const mcxRates = await getMcxRates();
        baseGoldRate = mcxRates.gold["24K"];
        baseSilverRate = mcxRates.silver;
      } catch (e) {
        console.warn("Rate fetch failed:", e.message);
      }
      const baseRate =
        metal_type.toLowerCase() === "silver" ? baseSilverRate : baseGoldRate;

      // ----------------------------------------
      // 4. Purity map
      // ----------------------------------------
      const purityMap = {
        "24K": 1,
        "22K": 22 / 24,
        "18K": 18 / 24,
        "14K": 14 / 24,
        "9K": 9 / 24,
        PureSilver: 1,
        Sterling: 0.925,
      };

      // ----------------------------------------
      // 5. ✅ Check existing order FIRST (moved up)
      // ----------------------------------------
      const existingOrder = await prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: metal_type.toUpperCase(),
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "desc" },
        select: { caratType: true },
      });

      const existingPurity = existingOrder?.caratType || null;
      const selectedPurity = purity || "24K";

      // ✅ Lock to existing purity if user already has a saved order
      const showOrderAlert =
        existingPurity && existingPurity !== selectedPurity;

      // ✅ Option B — always calculate at SELECTED carat for display
      // but save order will use existingPurity (locked)
      // ✅ Option B — always calculate at SELECTED carat for display
      // but save order will use existingPurity (locked)
      const activePurity = existingPurity || selectedPurity; // ← used for saving
      const displayPurity = selectedPurity; // ← used for calculation display

      const purityMultiplier = purityMap[displayPurity] || 1;
      const effectiveRate = baseRate * purityMultiplier;

      // ----------------------------------------
      // 6. GST & charges
      // ----------------------------------------
      const charges = await prisma.amigoMetalOtherCharges.findFirst();
      const gstPercent = charges ? Number(charges.metalTax) : 3;

      // ----------------------------------------
      // 7. Calculate base amount and weight
      // ----------------------------------------
      let baseAmount = 0;
      let finalWeight = 0;

      if (input_type === "cash" || input_type === "rupees") {
        const enteredAmount = Number(amount);
        baseAmount = enteredAmount / (1 + gstPercent / 100);
        finalWeight = baseAmount / effectiveRate;
      } else if (input_type === "weight" || input_type === "grams") {
        finalWeight = Number(weight);
        baseAmount = finalWeight * effectiveRate;
      }

      if (input_type === "cash" && plan.amountFrom && plan.amountTo) {
        if (
          Number(amount) < Number(plan.amountFrom) ||
          Number(amount) > Number(plan.amountTo)
        ) {
          return res.status(400).json({
            text: "Error",
            message: `Amount must be between ₹${plan.amountFrom} and ₹${plan.amountTo}`,
          });
        }
      }

      // ----------------------------------------
      // 8. Extra charges
      // ----------------------------------------
      const saveCharges = charges?.saveCharges || [];
      let extraChargesTotal = 0;
      const extraChargesBreakdown = [];

      if (Array.isArray(saveCharges)) {
        for (const charge of saveCharges) {
          const chargeAmount =
            charge.type === "percent"
              ? (baseAmount * Number(charge.value)) / 100
              : Number(charge.value);

          extraChargesTotal += chargeAmount;
          extraChargesBreakdown.push({
            label: charge.label || "Extra Charge",
            type: charge.type,
            value: charge.value,
            amount: chargeAmount.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 9. Active bonus offers
      // ----------------------------------------
      const activeOffers =
        await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: {
            status: { in: ["active", "Active"] },
            OR: [
              { metalType: metal_type.toLowerCase() },
              { metalType: metal_type },
              { metalType: "both" },
              { metalType: null },
            ],
          },
        });

      let appliedOffers = [];
      let totalBonusDiscount = 0;
      let taxFreeApplied = false;
      let taxFreeLabel = null;
      let gstDiscount = 0;

      for (const offer of activeOffers) {
        if (offer.fromDate && offer.toDate) {
          const from = new Date(offer.fromDate);
          const to = new Date(offer.toDate);
          to.setHours(23, 59, 59, 999);
          const now = new Date();
          if (now < from || now > to) continue;
        }

        const minOrder = Number(offer.minimumOrderAmount || 0);
        if (baseAmount < minOrder) continue;

        if (offer.taxFree == 1 || offer.taxFree === true) {
          taxFreeApplied = true;
          taxFreeLabel = offer.label || "Tax Free Offer";
          gstDiscount = (baseAmount * gstPercent) / 100;

          appliedOffers.push({
            id: offer.id,
            label: offer.label,
            type: "tax_free",
            description: `${offer.label} — GST ${gstPercent}% waived`,
            discount: gstDiscount.toFixed(2),
          });
          continue;
        }

        const bonusAmt = Number(offer.bonusAmount || 0);
        if (bonusAmt > 0) {
          totalBonusDiscount += bonusAmt;
          appliedOffers.push({
            id: offer.id,
            label: offer.label || "Bonus Offer",
            type: "bonus",
            description: `${offer.label || "Bonus Offer"} — ₹${bonusAmt} bonus`,
            discount: bonusAmt.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 10. Referral bonus
      // ----------------------------------------
      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
        select: { referBy: true },
      });

      let referralBonus = 0;
      let referralApplied = false;

      if (user?.referBy) {
        const referralSettings = await prisma.amigoReferralSettings.findFirst();

        if (
          referralSettings &&
          referralSettings.saveBonusEnabled === "1" &&
          baseAmount >= Number(referralSettings.minSaveAmount || 0)
        ) {
          referralBonus =
            referralSettings.saveBonusType === "percent"
              ? (baseAmount * Number(referralSettings.saveBonusValue || 0)) /
              100
              : Number(referralSettings.saveBonusValue || 0);

          referralApplied = true;
        }
      }

      // ----------------------------------------
      // 11. Final calculation
      // ----------------------------------------
      const gstAmount = taxFreeApplied ? 0 : (baseAmount * gstPercent) / 100;
      const totalAmount = taxFreeApplied
        ? baseAmount + extraChargesTotal
        : baseAmount + gstAmount + extraChargesTotal;

      // ----------------------------------------
      // 12. Build summary_data
      // ----------------------------------------
      const summaryData = [
        {
          key: t("purchasing_quantity", lang),
          value: `${finalWeight.toFixed(4)} ${t("gm", lang)}`,
        },
        {
          key: t(
            metal_type.toLowerCase() === "silver" ? "silver_rate" : "gold_rate",
            lang,
          ),
          value: `₹${Math.round(effectiveRate)}`,
        },
        {
          key: t("value", lang),
          value: `₹${baseAmount.toFixed(2)}`,
        },
      ];

      // ✅ Fixed: use `charge` not `offer` inside extra charges loop
      for (const charge of extraChargesBreakdown) {
        if (Number(charge.amount) > 0) {
          summaryData.push({
            key: charge.label,
            value: `₹${charge.amount}`,
          });
        }
      }

      // GST row
      if (taxFreeApplied) {
        summaryData.push({
          key: `GST (${gstPercent}%) — ${taxFreeLabel}`,
          value: `₹0.00`,
        });
      } else {
        summaryData.push({
          key: `GST (${gstPercent}%)`,
          value: `₹${gstAmount.toFixed(2)}`,
        });
      }

      for (const offer of appliedOffers) {
        if (offer.type === "bonus") {
          summaryData.push({
            key: offer.label,
            value: `+₹${offer.discount} (bonus credit)`,
          });
        }
      }

      // Final amount row
      summaryData.push({
        key: t("amount_to_be_paid", lang),
        value: `₹${Number(totalAmount).toFixed(2)}`,
      });

      const isCashInput = input_type === "cash" || input_type === "rupees";

      const headlineAmount = isCashInput ? Number(amount) : totalAmount;
      const headlineWeight = finalWeight; // same in both cases

      const fmtRupee = (n) =>
        `₹${Number(n).toLocaleString("en-IN", {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        })}`;

      // ----------------------------------------
      // 13. Benefit data (from amigoBonusSettings)
      // ----------------------------------------
      const bonusSettings = await prisma.amigoBonusSettings.findUnique({
        where: { id: 1 },
      });

      const showBenefits = bonusSettings?.enabled === "YES";
      const bonusType = bonusSettings?.bonusType || "SIMPLE";
      const compoundEntries = Array.isArray(bonusSettings?.compound)
        ? bonusSettings.compound
        : [];

      let bonusPercent = 0;
      let benefitMonths = Number(plan.subscriptionPeriodValue) || 12;

      if (showBenefits) {
        if (bonusType === "COMPOUND" && compoundEntries.length > 0) {
          const totalDays = compoundEntries.reduce(
            (sum, e) => sum + Number(e.totalDays || 0),
            0,
          );
          benefitMonths = Math.max(1, Math.round(totalDays / 30));

          const factor = compoundEntries.reduce(
            (acc, e) => acc * (1 + Number(e.percentage || 0) / 100),
            1,
          );
          bonusPercent = (factor - 1) * 100;
        } else {
          bonusPercent = Number(bonusSettings?.bonus || 0);
          // OPTIONAL: scale the bonus with plan duration (bonus = % per year)
          // bonusPercent = bonusPercent * (benefitMonths / 12);
        }
      }
      const planMonths = benefitMonths;
      const hasBenefit = showBenefits && bonusPercent > 0;

      const planAmount = Number(totalAmount) * planMonths;
      const planWeight = finalWeight * planMonths;

      const benefitAmountNum = hasBenefit
        ? (planAmount * bonusPercent) / 100
        : 0;
      const benefitWeightNum = hasBenefit
        ? (planWeight * bonusPercent) / 100
        : 0;

      const benefitAmount = hasBenefit ? benefitAmountNum.toFixed(2) : "";
      const benefitWeight = hasBenefit ? benefitWeightNum.toFixed(6) : "";

      const amountYouGet = (planAmount + benefitAmountNum).toFixed(2);
      const weightYouGet = (planWeight + benefitWeightNum).toFixed(6);
      console.log({
        bonusType,
        bonusPercent,
        benefitMonths,
        compoundEntries,
        benefitWeight,
        benefitAmount,
        weightYouGet,
        amountYouGet,
      });
      // ----------------------------------------
      // 14. Offer content for UI
      // ----------------------------------------
      let offerContent = null;
      let popupOfferContent = null;

      if (totalBonusDiscount > 0) {
        const offerLabel =
          appliedOffers.find((o) => o.type === "bonus")?.label || "Bonus Offer";
        const offerAmount = (Number(totalAmount) + totalBonusDiscount).toFixed(
          0,
        );

        offerContent = {
          title: `${offerLabel} ₹${totalBonusDiscount}`,
          paying_amount: `₹${totalAmount.toFixed(2)}`,
          offer_amount: `₹${(Number(totalAmount) + totalBonusDiscount).toFixed(2)}`, // total value user gets
        };

        popupOfferContent = {
          title: `${offerLabel} applied`,
          sub_title: offerLabel,
          paying_amount: totalAmount.toFixed(2),
          offer_amount: offerAmount,
        };
      }
      const isSilver = metal_type.toLowerCase() === "silver";
      // ----------------------------------------
      // 15. Final response
      // ----------------------------------------
      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Summary Fetched successfully",
        data: {
          total_amount: fmtRupee(headlineAmount), // "₹500"
          gram: `${headlineWeight.toFixed(4)} ${t("gm", lang)}`, // "0.0338 Gm"
          plan_id: String(plan_id),
          summary_data: summaryData,

          terms_conditions: charges?.termsConditions || "",
          show_upi: ["1", 1, true, "true"].includes(charges?.showUpi),

          ...(offerContent && { offer_content: offerContent }),
          ...(popupOfferContent && { popup_offer_content: popupOfferContent }),

          save_order_exist_content: {
            title: t("save_order_exist_alert", language),
            content: showOrderAlert
              ? tf("save_order_exist_content", language, {
                metal: t(
                  metal_type.toLowerCase() === "silver" ? "silver" : "gold",
                  language,
                ),
                existing: existingPurity,
                selected: selectedPurity,
              })
              : "",
          },

          benefit_data: {
            show_benefits: showBenefits,
            note: tf("benefit_duration_note", language, {
              months: benefitMonths,
            }),
            weight_you_get: weightYouGet,
            amount_you_get: amountYouGet,
            benefit_weight: benefitWeight,
            benefit_amount: benefitAmount,
          },

          metal_rates: {
            "24kt_gold_rate": String(Math.round(baseGoldRate)),
            "22kt_gold_rate": String(Math.round(baseGoldRate * (22 / 24))),
            "18kt_gold_rate": String(Math.round(baseGoldRate * (18 / 24))),
            "14kt_gold_rate": String(Math.round(baseGoldRate * (14 / 24))),
            "9kt_gold_rate": String(Math.round(baseGoldRate * (9 / 24))),
            pure_silver_rate: String(Math.round(baseSilverRate)),
            sterling_silver_rate: String(Math.round(baseSilverRate * 0.925)),
          },

          metal_saving_content: (() => {
            const purityLabels = {
              PureSilver: t("pure_silver", language),
              Sterling: t("sterling_silver", language),
            };
            const purityDisplay = purityLabels[activePurity] || activePurity;

            return tf("metal_saving_content", language, {
              metal: isSilver
                ? purityDisplay
                : `${purityDisplay} ${t("gold", language)}`,
            });
          })(),
        },
      });
    } catch (err) {
      console.error("Quick savings summary error:", err);
      return res.status(500).json({
        text: "Error",
        message: "Failed to fetch summary",
        error: err.message,
      });
    }
  },
);

router.post(
  "/app-quick-savings-summary",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        karat: purity,
        input_type,
        amount,
        weight,
        plan_id,
        lang = "en",
      } = req.body;
      const language = normalizeLang(lang);

      // "0.7500 Gm" / "₹1,000" / 0.75 -> 0.75 / 1000 / 0.75
      const parseNum = (v) => {
        if (v === null || v === undefined) return 0;
        if (typeof v === "number") return Number.isFinite(v) ? v : 0;
        const m = String(v)
          .replace(/,/g, "")
          .match(/\d+(\.\d+)?|\.\d+/);
        return m ? Number(m[0]) : 0;
      };

      const cleanAmount = parseNum(amount);
      const cleanWeight = parseNum(weight);

      // ----------------------------------------
      // 1. Validate
      // ----------------------------------------
      if (!user_id)
        return res
          .status(400)
          .json({ text: "Error", message: "User ID is required" });
      if (!metal_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Metal type is required" });
      if (!input_type)
        return res
          .status(400)
          .json({ text: "Error", message: "Input type is required" });
      if (
        (input_type === "cash" || input_type === "rupees") &&
        cleanAmount <= 0
      )
        return res
          .status(400)
          .json({ text: "Error", message: "Amount is required" });
      if (
        (input_type === "weight" || input_type === "grams") &&
        cleanWeight <= 0
      )
        return res
          .status(400)
          .json({ text: "Error", message: "Weight is required" });
      if (!plan_id)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan ID is required" });

      const cleanUserId = Number(user_id);

      // ----------------------------------------
      // 2. Plan
      // ----------------------------------------
      const plan = await prisma.plan.findUnique({
        where: { id: Number(plan_id) },
        select: {
          id: true,
          planName: true,
          metalType: true,
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          subscriptionPeriodValue: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!plan)
        return res
          .status(400)
          .json({ text: "Error", message: "Plan not found" });

      // ----------------------------------------
      // 3. Live rates
      // ----------------------------------------
      let baseGoldRate = 0;
      let baseSilverRate = 0;
      try {
        const mcxRates = await getMcxRates();
        baseGoldRate = mcxRates.gold["24K"];
        baseSilverRate = mcxRates.silver;
      } catch (e) {
        console.warn("Rate fetch failed:", e.message);
      }
      const baseRate =
        metal_type.toLowerCase() === "silver" ? baseSilverRate : baseGoldRate;

      // ----------------------------------------
      // 4. Purity map
      // ----------------------------------------
      const purityMap = {
        "24K": 1,
        "22K": 22 / 24,
        "18K": 18 / 24,
        "14K": 14 / 24,
        "9K": 9 / 24,
        PureSilver: 1,
        Sterling: 0.925,
      };

      // ----------------------------------------
      // 5. Check existing order FIRST
      // ----------------------------------------
      const isSilver = metal_type.toLowerCase() === "silver";

      // "Pure Silver" / "pure_silver" / "PureSilver" -> "puresilver"
      const normalizePurity = (p) =>
        String(p || "")
          .toLowerCase()
          .replace(/[\s_\-]/g, "");

      // Map any variant to the canonical key used in purityMap
      const canonicalPurity = (p) => {
        const n = normalizePurity(p);
        return (
          Object.keys(purityMap).find((k) => normalizePurity(k) === n) || null
        );
      };

      const existingOrder = await prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: metal_type.toUpperCase(),
          orderType: { in: ["save", "sip"] },
          paymentStatus: { in: ["success", "paid"] }, // only paid orders
        },
        orderBy: { createdAt: "asc" }, // first paid order
        select: { caratType: true },
      });

      const defaultPurity = isSilver ? "PureSilver" : "24K";

      const existingPurity = existingOrder?.caratType
        ? canonicalPurity(existingOrder.caratType) || existingOrder.caratType
        : null;

      const selectedPurity = canonicalPurity(purity) || defaultPurity;

      // Alert only when a DIFFERENT purity is selected
      const showOrderAlert =
        existingPurity !== null &&
        normalizePurity(existingPurity) !== normalizePurity(selectedPurity);

      // Always pay at LOCKED purity
      const activePurity = existingPurity || selectedPurity;
      const purityMultiplier = purityMap[activePurity] || 1;
      const effectiveRate = baseRate * purityMultiplier;

      // ----------------------------------------
      // 6. GST & charges
      // ----------------------------------------
      const charges = await prisma.amigoMetalOtherCharges.findFirst();
      const gstPercent = charges ? Number(charges.metalTax) : 3;

      // ----------------------------------------
      // 7. Calculate base amount and weight
      // ----------------------------------------
      let baseAmount = 0;
      let finalWeight = 0;

      if (input_type === "cash" || input_type === "rupees") {
        baseAmount = cleanAmount / (1 + gstPercent / 100);
        finalWeight = baseAmount / effectiveRate;
      } else if (input_type === "weight" || input_type === "grams") {
        finalWeight = cleanWeight;
        baseAmount = finalWeight * effectiveRate;
      }

      if (input_type === "cash" && plan.amountFrom && plan.amountTo) {
        if (
          cleanAmount < Number(plan.amountFrom) ||
          cleanAmount > Number(plan.amountTo)
        ) {
          return res.status(200).json({
            text: "Error",
            message: `Amount must be between ₹${plan.amountFrom} and ₹${plan.amountTo}`,
          });
        }
      }

      // ----------------------------------------
      // 8. Extra charges
      // ----------------------------------------
      const saveCharges = charges?.saveCharges || [];
      let extraChargesTotal = 0;
      const extraChargesBreakdown = [];

      if (Array.isArray(saveCharges)) {
        for (const charge of saveCharges) {
          const chargeAmount =
            charge.type === "percent"
              ? (baseAmount * Number(charge.value)) / 100
              : Number(charge.value);

          extraChargesTotal += chargeAmount;
          extraChargesBreakdown.push({
            label: charge.label || "Extra Charge",
            type: charge.type,
            value: charge.value,
            amount: chargeAmount.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 9. Active bonus offers
      // ----------------------------------------
      const activeOffers =
        await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: {
            status: { in: ["active", "Active"] },
            OR: [
              { metalType: metal_type.toLowerCase() },
              { metalType: metal_type },
              { metalType: "both" },
              { metalType: null },
            ],
          },
        });

      let appliedOffers = [];
      let totalBonusDiscount = 0;
      let taxFreeApplied = false;
      let taxFreeLabel = null;
      let gstDiscount = 0;

      for (const offer of activeOffers) {
        if (offer.fromDate && offer.toDate) {
          const from = new Date(offer.fromDate);
          const to = new Date(offer.toDate);
          to.setHours(23, 59, 59, 999);
          const now = new Date();
          if (now < from || now > to) continue;
        }

        const minOrder = Number(offer.minimumOrderAmount || 0);
        if (baseAmount < minOrder) continue;

        if (offer.taxFree == 1 || offer.taxFree === true) {
          taxFreeApplied = true;
          taxFreeLabel = offer.label || "Tax Free Offer";
          gstDiscount = (baseAmount * gstPercent) / 100;

          appliedOffers.push({
            id: offer.id,
            label: offer.label,
            type: "tax_free",
            description: `${offer.label} — GST ${gstPercent}% waived`,
            discount: gstDiscount.toFixed(2),
          });
          continue;
        }

        const bonusAmt = Number(offer.bonusAmount || 0);
        if (bonusAmt > 0) {
          totalBonusDiscount += bonusAmt;
          appliedOffers.push({
            id: offer.id,
            label: offer.label || "Bonus Offer",
            type: "bonus",
            description: `${offer.label || "Bonus Offer"} — ₹${bonusAmt} bonus`,
            discount: bonusAmt.toFixed(2),
          });
        }
      }

      // ----------------------------------------
      // 10. Referral bonus
      // ----------------------------------------
      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
        select: { referBy: true },
      });

      let referralBonus = 0;
      let referralApplied = false;

      if (user?.referBy) {
        const referralSettings = await prisma.amigoReferralSettings.findFirst();

        if (
          referralSettings &&
          referralSettings.saveBonusEnabled === "1" &&
          baseAmount >= Number(referralSettings.minSaveAmount || 0)
        ) {
          referralBonus =
            referralSettings.saveBonusType === "percent"
              ? (baseAmount * Number(referralSettings.saveBonusValue || 0)) /
              100
              : Number(referralSettings.saveBonusValue || 0);

          referralApplied = true;
        }
      }

      // ----------------------------------------
      // 11. Final calculation
      // ----------------------------------------
      const gstAmount = taxFreeApplied ? 0 : (baseAmount * gstPercent) / 100;
      const totalAmount = taxFreeApplied
        ? baseAmount + extraChargesTotal
        : baseAmount + gstAmount + extraChargesTotal;

      // ----------------------------------------
      // 11b. Locked reward: only when a code is sent
      // ----------------------------------------
      // ----------------------------------------
      // 11b. Locked reward: use the sent code, otherwise auto-pick the best one
      // ----------------------------------------
      const offerCode = String(
        req.body.offer_code || req.body.coupon_code || "",
      )
        .trim()
        .toUpperCase();
      const offerRemoved = offerCode === "REMOVED"; // user removed the coupon
      let lockedRewardContent = null;

      const isExpired = (r) =>
        r.expiresAt && new Date(r.expiresAt) <= new Date();

      // Builds the response object for one locked reward at this order amount
      const buildRewardContent = (row, { auto = false } = {}) => {
        const code = `REWARD${row.id}`;
        const min = Number(row.minAmount) || 0;
        const unlocked = baseAmount >= min;
        const amt = Number(row.amount) || 0;
        const isPct =
          String(row.amountType || "").toUpperCase() === "PERCENTAGE";

        let value = isPct ? (baseAmount * amt) / 100 : amt;
        const cap = Number(row.maxAmountCap) || 0;
        if (isPct && cap > 0) value = Math.min(value, cap);
        value = Math.round(value * 100) / 100;

        const rewardLabel = isPct ? `${amt}%` : `₹${amt}`;
        const needMore = Math.max(0, Math.ceil(min - baseAmount));

        return {
          id: `locked-${row.id}`,
          code,
          applied: unlocked,
          auto_applied: auto && unlocked, // true when the server picked it
          reward_value: value,
          min_amount: min,
          amount_needed: needMore,
          title: unlocked
            ? `${code} applied`
            : `Add ₹${needMore} more to use ${code}`,
          sub_title: unlocked
            ? `You will get ${rewardLabel} reward (₹${value.toFixed(2)}) after payment`
            : `Pay a minimum of ₹${min} to unlock`,
        };
      };

      if (offerRemoved) {
        lockedRewardContent = null;
      } else if (offerCode) {
        const m = offerCode.match(/^REWARD(\d+)$/);

        if (m) {
          // --- Locked reward ---
          const row = await prisma.amigoLockedReward.findFirst({
            where: { id: Number(m[1]), userId: cleanUserId, status: "LOCKED" },
          });

          if (!row || isExpired(row)) {
            return res.status(200).json({
              text: "Error",
              message: "Invalid or expired offer code",
            });
          }

          if (row.source === "spin" && row.sourceId) {
            const slot = await prisma.amigoSpinSlot.findUnique({
              where: { id: row.sourceId },
            });
            if (slot?.offerType === "ECOMMERCE") {
              return res.status(200).json({
                text: "Error",
                message: "This offer is not valid for savings",
              });
            }
          }

          lockedRewardContent = buildRewardContent(row);
        } else if (offerCode.startsWith("SCRATCH")) {
          const scratchM = offerCode.match(/^SCRATCH(\d+)$/);
          if (!scratchM) {
            return res.status(200).json({
              text: "Error",
              message: "Invalid or expired offer code",
            });
          }

          const sc = await prisma.amigoUserScratchCard.findFirst({
            where: {
              id: Number(scratchM[1]),
              userId: cleanUserId,
              status: { in: ["ISSUED", "SCRATCHED"] },
              expiresAt: { gt: new Date() },
            },
          });

          if (!sc) {
            return res.status(200).json({
              text: "Error",
              message: "Invalid or expired offer code",
            });
          }

          const s = sc.snapshot || {};
          const sType = String(s.scratchType || "OFFERS").toUpperCase();
          const validForSave = [
            "SAVE_GOLD",
            "SAVE_SILVER",
            "OFFERS",
            "GIFT",
            "SPIN",
            "WELCOME",
          ].includes(sType);
          if (!validForSave) {
            return res.status(200).json({
              text: "Error",
              message: "This offer is not valid for savings",
            });
          }

          const minAmt =
            String(s.checkoutMethod).toUpperCase() === "AFTER_MIN_AMOUNT"
              ? Number(s.minAmount) || 0
              : 0;
          const scratchValue = Number(s.finalAmount) || 0;
          const unlocked = baseAmount >= minAmt;
          const needMore = Math.max(0, Math.ceil(minAmt - baseAmount));

          lockedRewardContent = {
            id: `scratch-${sc.id}`,
            code: offerCode,
            applied: unlocked,
            auto_applied: false,
            reward_value: scratchValue,
            min_amount: minAmt,
            amount_needed: needMore,
            title: unlocked
              ? `${offerCode} applied`
              : `Add ₹${needMore} more to use ${offerCode}`,
            sub_title: unlocked
              ? `You will get ₹${scratchValue.toFixed(2)} reward after payment`
              : `Pay a minimum of ₹${minAmt} to unlock`,
          };
        } else {
          // Unknown code format
          return res
            .status(200)
            .json({ text: "Error", message: "Invalid or expired offer code" });
        }
      } else {
        // ── No code sent: auto-pick best locked reward ──
        const rows = (
          await prisma.amigoLockedReward.findMany({
            where: { userId: cleanUserId, status: "LOCKED" },
          })
        ).filter((r) => !isExpired(r));

        const slotIds = [
          ...new Set(
            rows
              .filter((r) => r.source === "spin" && r.sourceId)
              .map((r) => r.sourceId),
          ),
        ];
        const slots = slotIds.length
          ? await prisma.amigoSpinSlot.findMany({
            where: { id: { in: slotIds } },
          })
          : [];
        const ecommerceSlotIds = new Set(
          slots.filter((s) => s.offerType === "ECOMMERCE").map((s) => s.id),
        );

        let bestRow = null;
        let bestContent = null;

        for (const r of rows) {
          if (r.source === "spin" && ecommerceSlotIds.has(r.sourceId)) continue;

          const c = buildRewardContent(r, { auto: true });
          if (!c.applied) continue;

          const better =
            !bestContent ||
            c.reward_value > bestContent.reward_value ||
            (c.reward_value === bestContent.reward_value &&
              r.expiresAt &&
              (!bestRow.expiresAt ||
                new Date(r.expiresAt) < new Date(bestRow.expiresAt)));

          if (better) {
            bestRow = r;
            bestContent = c;
          }
        }

        lockedRewardContent = bestContent;
      } // ----------------------------------------
      // 12. Build summary_data
      // ----------------------------------------
      const summaryData = [
        {
          key: t("purchasing_quantity", lang),
          value: `${finalWeight.toFixed(4)} ${t("gm", lang)}`,
        },
        {
          key: t(isSilver ? "silver_rate" : "gold_rate", lang),
          value: `₹${Math.round(effectiveRate)}`,
        },
        {
          key: t("value", lang),
          value: `₹${baseAmount.toFixed(2)}`,
        },
      ];

      for (const charge of extraChargesBreakdown) {
        if (Number(charge.amount) > 0) {
          summaryData.push({
            key: charge.label,
            value: `₹${charge.amount}`,
          });
        }
      }

      // GST row
      if (taxFreeApplied) {
        summaryData.push({
          key: `GST (${gstPercent}%) — ${taxFreeLabel}`,
          value: `₹0.00`,
        });
      } else {
        summaryData.push({
          key: `GST (${gstPercent}%)`,
          value: `₹${gstAmount.toFixed(2)}`,
        });
      }

      // Bonus discount rows
      for (const offer of appliedOffers) {
        if (offer.type === "bonus") {
          summaryData.push({
            key: offer.label,
            value: `+₹${offer.discount} (bonus credit)`,
          });
        }
      }

      if (lockedRewardContent?.applied) {
        summaryData.push({
          key: "Coupon",
          value: `+₹${lockedRewardContent.reward_value.toFixed(2)} (credited after payment)`,
        });
      }
      const isCashInput = input_type === "cash" || input_type === "rupees";
      const headlineAmount = isCashInput ? cleanAmount : totalAmount;
      const headlineWeight = finalWeight;

      const fmtRupee = (n) =>
        `₹${Number(n).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
      // Final amount row
      summaryData.push({
        key: t("amount_to_be_paid", lang),
        value: `₹${Number(totalAmount).toFixed(2)}`,
      });

      // ----------------------------------------
      // 13. Benefit data
      // ----------------------------------------
      // ----------------------------------------
      // 13. Benefit data
      // ----------------------------------------
      const benefitSettings =
        (await prisma.amigoBenefitSettings?.findFirst?.({
          select: {
            benefitWeight: true,
            benefitAmount: true,
            durationMonths: true,
            showBenefits: true,
          },
        })) || null;

      const fixedWeight = Number(benefitSettings?.benefitWeight) || 0;
      const fixedAmount = Number(benefitSettings?.benefitAmount) || 0;
      const benefitMonths = Number(benefitSettings?.durationMonths) || 11;
      const settingsOn = Number(benefitSettings?.showBenefits || 0) === 1;
      const hasFixedBenefit = settingsOn && (fixedWeight > 0 || fixedAmount > 0);

      const RATE_GROWTH_PERCENT = 7;

      let showBenefits = settingsOn;
      let benefitNote = tf("benefit_duration_note", language, { months: benefitMonths });
      let weightYouGet = finalWeight.toFixed(4);
      let amountYouGet = totalAmount.toFixed(0);
      let benefitWeightOut = "";
      let benefitAmountOut = "";

      if (hasFixedBenefit) {

        weightYouGet = (finalWeight + fixedWeight).toFixed(4);
        amountYouGet = (totalAmount + fixedAmount).toFixed(0);
        benefitWeightOut = fixedWeight ? String(fixedWeight) : "";
        benefitAmountOut = fixedAmount ? String(fixedAmount) : "";
      } else if (effectiveRate > 0 && baseAmount > 0) {
        const monthlyGrowth = Math.pow(1 + RATE_GROWTH_PERCENT / 100, 1 / 12);

        let totalGrams = 0;
        for (let m = 0; m < benefitMonths; m++) {
          totalGrams += baseAmount / (effectiveRate * Math.pow(monthlyGrowth, m));
        }

        const valueMonth = benefitMonths + 1;
        const rateAfter = effectiveRate * Math.pow(monthlyGrowth, valueMonth);
        const totalPaid = totalAmount * benefitMonths;
        const projectedValue = totalGrams * rateAfter;
        const gain = Math.max(0, projectedValue - totalPaid);

        showBenefits = true;
        weightYouGet = totalGrams.toFixed(4);
        amountYouGet = projectedValue.toFixed(0);
        benefitAmountOut = gain.toFixed(0);
        benefitNote =
          `Save ₹${Math.round(totalAmount)} every month for ${benefitMonths} months. ` +
          `If the ${isSilver ? "silver" : "gold"} rate rises ${RATE_GROWTH_PERCENT}% a year, ` +
          `you could have ${totalGrams.toFixed(4)} gm worth about ₹${Math.round(projectedValue).toLocaleString("en-IN")} ` +
          `in month ${valueMonth} (you pay ₹${Math.round(totalPaid).toLocaleString("en-IN")}). Estimate only, not guaranteed.`;
      }

      let offerContent = null;
      let popupOfferContent = null;

      if (totalBonusDiscount > 0) {
        const offerLabel =
          appliedOffers.find((o) => o.type === "bonus")?.label || "Bonus Offer";
        const offerAmount = (Number(totalAmount) + totalBonusDiscount).toFixed(
          0,
        );

        offerContent = {
          title: `${offerLabel} ₹${totalBonusDiscount}`,
          paying_amount: `₹${totalAmount.toFixed(2)}`,
          offer_amount: `₹${(Number(totalAmount) + totalBonusDiscount).toFixed(2)}`, // total value user gets
        };

        popupOfferContent = {
          title: `${offerLabel} applied`,
          sub_title: offerLabel,
          paying_amount: totalAmount.toFixed(2),
          offer_amount: offerAmount,
        };
      }

      return res.status(200).json({
        status: true,
        text: "Success",
        message: "Summary Fetched successfully",
        data: {
          total_amount: fmtRupee(headlineAmount),
          gram: `${headlineWeight.toFixed(4)} ${t("gm", lang)}`,
          plan_id: String(plan_id),
          summary_data: summaryData,
          default_plan_type: "quick-savings",
          terms_conditions: charges?.termsConditions || "",
          show_upi: ["1", 1, true, "true"].includes(charges?.showUpi),

          ...(offerContent && { offer_content: offerContent }),
          ...(popupOfferContent && { popup_offer_content: popupOfferContent }),
          ...(lockedRewardContent && {
            locked_reward_content: lockedRewardContent,
          }),

          save_order_exist_content: showOrderAlert
            ? {
              title: t("save_order_exist_alert", language),
              content: tf("save_order_exist_content", language, {
                metal: t(
                  metal_type.toLowerCase() === "silver" ? "silver" : "gold",
                  language,
                ),
                existing: existingPurity,
                selected: selectedPurity,
              }),
            }
            : null,

          benefit_data: {
            show_benefits: showBenefits,
            note: benefitNote,
            weight_you_get: weightYouGet,
            amount_you_get: amountYouGet,
            benefit_weight: benefitWeightOut,
            benefit_amount: benefitAmountOut,
          },

          metal_rates: {
            "24kt_gold_rate": String(Math.round(baseGoldRate)),
            "22kt_gold_rate": String(Math.round(baseGoldRate * (22 / 24))),
            "18kt_gold_rate": String(Math.round(baseGoldRate * (18 / 24))),
            "14kt_gold_rate": String(Math.round(baseGoldRate * (14 / 24))),
            "9kt_gold_rate": String(Math.round(baseGoldRate * (9 / 24))),
            pure_silver_rate: String(Math.round(baseSilverRate)),
            sterling_silver_rate: String(Math.round(baseSilverRate * 0.925)),
          },

          metal_saving_content: (() => {
            const purityLabels = {
              PureSilver: t("pure_silver", language),
              Sterling: t("sterling_silver", language),
            };
            const purityDisplay = purityLabels[activePurity] || activePurity;

            return tf("metal_saving_content", language, {
              metal: isSilver
                ? purityDisplay
                : `${purityDisplay} ${t("gold", language)}`,
            });
          })(),
        },
      });
    } catch (err) {
      console.error("Quick savings summary error:", err);
      return res.status(500).json({
        text: "Error",
        message: "Failed to fetch summary",
        error: err.message,
      });
    }
  },
);

const pincodeMap = new Map();

(async () => {
  const csvPath = path.join(__dirname, "../node_modules/pincode/pinCode.csv");
  const lines = fs.readFileSync(csvPath, "utf8").split("\n");
  const headers = lines[0].split(",").map((h) => h.trim());
  // ← add this to see actual column names

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < headers.length) continue;

    const row = {};
    headers.forEach((h, idx) => (row[h] = (cols[idx] || "").trim()));

    const pin = row["pincode"]; // ← exact column name from CSV
    if (!pin) continue;
    if (!pincodeMap.has(pin)) pincodeMap.set(pin, []);
    pincodeMap.get(pin).push(row);
  }

  // ← log a sample to verify data loaded
  const sample = pincodeMap.get("625020");
})();

// ── route ─────────────────────────────────────────────────────
router.post(
  "/app-get-location-pincode",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { pincode: pin, lang = "en" } = req.body;

      if (!pin || String(pin).length !== 6) {
        return res.status(400).json({
          text: "Error",
          message: "Valid 6-digit pincode is required",
        });
      }

      const results = pincodeMap.get(String(pin));

      if (!results || results.length === 0) {
        return res
          .status(404)
          .json({ text: "Error", message: "No data found for this pincode" });
      }

      const first = results[0];
      const district = first.Districtname || "";
      const division = first.divisionname || "";
      const state = first.statename || "";
      const cities = results.map((r) => r.officename || "").filter(Boolean);

      return res.status(200).json({
        status: true,
        text: "Success",
        message: t("data_fetched_successfully", lang),
        data: { district, division, cities, state, country: "India" },
      });
    } catch (err) {
      console.error("Pincode lookup error:", err);
      return res
        .status(500)
        .json({ text: "Error", message: "Failed to fetch location data" });
    }
  },
);

const IMAGE_BASE = "https://www.dhandigi.dhandigigold.com/api";

const toDisplay = (metalType) => {
  const m = (metalType || "GOLD").toLowerCase();
  return m.charAt(0).toUpperCase() + m.slice(1);
};

const toKey = (metalType) => (metalType || "GOLD").toLowerCase();

const getTxnImage = (metalType) => {
  const m = toKey(metalType);
  return m === "silver"
    ? `${IMAGE_BASE}/uploads/silver-bars.png`
    : `${IMAGE_BASE}/uploads/gold-bars.png`;
};

const uploadsBase = () => {
  // strip trailing slash and any /api/uploads already in BASE_URL, so it is never doubled
  const root = String(process.env.BASE_URL || "")
    .replace(/\/+$/, "")
    .replace(/\/api\/uploads$/, "");
  return `${root}/api/uploads`;
};

const methodImageOf = (mode = "") => {
  const m = String(mode).toLowerCase();
  return m.includes("phonepe")
    ? "phonepe.png"
    : m.includes("upi")
      ? "upi.png"
      : m.includes("card")
        ? "card.png"
        : m.includes("net")
          ? "netbanking.png"
          : m.includes("wallet")
            ? "wallet.png"
            : m.includes("avenue")
              ? "ccavenue.png"
              : null;
};

function extractUtr(gatewayResponse) {
  if (!gatewayResponse) return null;
  try {
    const data =
      typeof gatewayResponse === "string"
        ? JSON.parse(gatewayResponse)
        : gatewayResponse;

    const find = (node) => {
      if (!node || typeof node !== "object") return null;
      for (const [k, v] of Object.entries(node)) {
        if (/^utr$/i.test(k) && v) return String(v);
        const hit = find(v);
        if (hit) return hit;
      }
      return null;
    };

    const body = data.payload || data;
    const pay =
      body.paymentDetails?.find((p) => p.state === "COMPLETED") ||
      body.paymentDetails?.[0];

    return (
      find(body) || pay?.rail?.upiTransactionId || pay?.transactionId || null
    );
  } catch {
    return null;
  }
}

const gatewayLabelOf = (name = "") => {
  const g = String(name).toLowerCase();
  if (g.includes("phonepe")) return "PhonePe";
  if (g.includes("avenue")) return "CCAvenue";
  if (g.includes("upi")) return "UPI";
  return name ? String(name) : "";
};

const TXN_ICON_MAP = {
  save_gold: "save-gold-icon",
  save_silver: "save-silver-icon",
  sip_gold: "sip-gold-icon",
  sip_silver: "sip-silver-icon",
  buy_gold: "purchase-orders-iocns", // matches your file name (typo "iocns")
  sell_gold: "sell-gold-icon",
  sell_silver: "sell-silver-icon",
  interest: "interest-icon",
  offer_bonus: "offer-bonus-icon",
  referral_bonus: "referral-bonus-icon",
  welcome_bonus: "welcome-bonus-icon",
  spin_bonus: "spin-bonus-icon",
  scratch_card: "Icon-1",
};

const ICON_URL_BASE = "https://dhandigi.dhandigigold.com/api/uploads";

const getOrderTypeIcon = (transType, metalType) => {
  const name = TXN_ICON_MAP[transType] ?? `save-${toKey(metalType)}-icon`;
  return `${ICON_URL_BASE}/${name}.png`;
};
async function getEligibleScratchCards(where, userId) {
  const [cards, paidOrders] = await Promise.all([
    prisma.amigoUserScratchCard.findMany({
      where,
      orderBy: { createdAt: "desc" },
    }),
    prisma.digigoldOrder.findMany({
      where: { userId, paymentStatus: { in: ["paid", "Paid"] } },
      select: { amount: true, totalAmount: true, createdAt: true },
    }),
  ]);

  return cards.filter((card) => {
    const s = card.snapshot || {};
    if (s.checkoutMethod !== "AFTER_MIN_AMOUNT") return true;

    const min = Number(s.minAmount || 0);
    return paidOrders.some(
      (o) =>
        o.createdAt >= card.createdAt &&
        Number(o.totalAmount ?? o.amount) >= min,
    );
  });
}

router.post("/app-get-transactions", async (req, res) => {
  try {
    const {
      user_id,
      filter_type,
      filterType,
      bonusFilterType = "all",
      referralFilterType = "all",
      metal_type,          // "all" | "gold" | "silver"
      purity,              // "all" | "24kt" | "22kt"
      filter_key_type,
      filter_key,
      from_date,
      to_date,
      sort_by = "all_prices",
      page = 1,
      limit = 10,
      lang = "en",
    } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "User ID is required" });
    }

    const cleanUserId = Number(user_id);

    // Clamp pagination
    const safePage = Math.max(parseInt(page, 10) || 1, 1);
    const take = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
    const skip = (safePage - 1) * take;

    // valid DigiTxnType enum values only
    const BONUS_TXN_TYPES = [
      "welcome_bonus",
      "offer_bonus",
      "referral_bonus",
      "spin_bonus",
    ];
    const BONUS_ORDER_TYPES = ["register", "reg_bonus"];

    const metalIn = (m) => {
      const lower = String(m).toLowerCase();
      return { in: [lower, lower.toUpperCase()] };
    };

    const normMetal = (v) => {
      const s = String(v ?? "").trim().toLowerCase();
      return s === "gold" || s === "silver" ? s : null; // "all"/empty → no filter
    };

    const normPurity = (v) => {
      const s = String(v ?? "").trim().toLowerCase().replace(/kt?$/, ""); // "24kt" → "24"
      return s === "24" || s === "22" ? s : null;
    };

    // match "24KT", "24kt", "24K", "24k"
    const purityVariants = (p) => [`${p}KT`, `${p}kt`, `${p}K`, `${p}k`];
    const purityIn = (p) => ({ in: purityVariants(p) });

    const caseVariants = (s) => [
      s.toLowerCase(),
      s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(),
      s.toUpperCase(),
    ];

    const metalSel = normMetal(metal_type);
    // Silver has no 24KT/22KT, so ignore purity when Silver is selected
    const puritySel = metalSel === "silver" ? null : normPurity(purity);

    const walletMetalPurity = [
      ...(metalSel ? [{ metalType: metalIn(metalSel) }] : []),
      ...(puritySel ? [{ purity: purityIn(puritySel) }] : []),
    ];

    const testAccountCond = {
      OR: [{ testAccount: null }, { testAccount: { not: "test" } }],
    };

    // ── Filters ───────────────────────────────────────────────
    const FILTER_ALIAS = {
      welcome_bonus: "welcome",
      offer_bonus: "offer",
      spin_bonus: "spin",
      referral_bonus: "referral",
      purchase_order: "buy_gold",
      chit_installment: "chit", // CHIT
    };

    const rawFilter = String(filter_type ?? filterType ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    const ft = FILTER_ALIAS[rawFilter] ?? rawFilter;
    const bonusFilter = String(bonusFilterType ?? "all").toLowerCase();
    const referralFilter = String(referralFilterType ?? "all").toLowerCase();

    // Define early so they are available in the where block and Promise.all
    const scratchOnly = ft === "scratch_card";
    const showScratch = !ft || ft === "all" || scratchOnly;
    const chitOnly = ft === "chit"; // CHIT

    // ── 1. Where clauses ──────────────────────────────────────
    const filterMap = {
      save_gold: {
        txnType: "wallet_amount",
        metalType: metalIn("gold"),
        orderType: "save",
        creditType: "credit",
      },
      save_silver: {
        txnType: "wallet_amount",
        metalType: metalIn("silver"),
        orderType: "save",
        creditType: "credit",
      },
      sip_gold: {
        txnType: "wallet_amount",
        metalType: metalIn("gold"),
        orderType: "sip",
        creditType: "credit",
      },
      sip_silver: {
        txnType: "wallet_amount",
        metalType: metalIn("silver"),
        orderType: "sip",
        creditType: "credit",
      },
      buy_gold: {
        txnType: "wallet_amount",
        metalType: metalIn("gold"),
        orderType: "buy",
        creditType: "credit",
      },
      sell_gold: {
        txnType: "wallet_amount",
        metalType: metalIn("gold"),
        orderType: "sell",
        creditType: "debit",
      },
      sell_silver: {
        txnType: "wallet_amount",
        metalType: metalIn("silver"),
        orderType: "sell",
        creditType: "debit",
      },
      scratch_card: null, // handled by showScratch flag, not a DB filter
      chit: null,         // CHIT — handled by showChit flag, not a DB filter
      interest: { txnType: "interest", creditType: "credit" },
      referral: {
        creditType: "credit",
        OR: [
          { txnType: "referral_bonus" },
          { txnType: "offer_bonus", orderType: "reg_bonus" },
        ],
      },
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

    const where = {
      userId: cleanUserId,
      AND: [testAccountCond, ...walletMetalPurity],
    };

    if (scratchOnly || chitOnly) {
      where.id = -1; // CHIT: no wallet txns in chit-only mode
    } else if (ft && ft !== "all" && filterMap[ft]) {
      Object.assign(where, filterMap[ft]);
    } else {
      where.AND.push({
        OR: [{ txnType: "wallet_amount" }, { txnType: "spin_bonus" }],
      });
    }

    // SIP filter
    const VALID_SIP_KEY_TYPES = ["sip", "subscription_id"];
    const sipFilterId =
      VALID_SIP_KEY_TYPES.includes(
        String(filter_key_type || "").toLowerCase(),
      ) &&
        Number.isInteger(Number(filter_key)) &&
        Number(filter_key) > 0
        ? Number(filter_key)
        : null;

    if (sipFilterId) {
      where.txnType = "wallet_amount";
      where.orderType = "sip";
      where.refOrder = { sipSubscriptionDbId: sipFilterId };
    }

    // CHIT: chit has no purity / SIP concept → hide when those filters are set
    const showChit =
      (!ft || ft === "all" || chitOnly) && !puritySel && !sipFilterId;

    // Date range
    let createdAtFilter;
    if (from_date || to_date) {
      createdAtFilter = {};
      if (from_date) createdAtFilter.gte = new Date(from_date);
      if (to_date) {
        const end = new Date(to_date);
        end.setHours(23, 59, 59, 999);
        createdAtFilter.lte = end;
      }
      where.createdAt = createdAtFilter;
    }

    // ── Sort ──────────────────────────────────────────────────
    const sortKey = String(sort_by || "all_prices")
      .trim()
      .toLowerCase();
    const ORDER_BY_MAP = {
      all_prices: [{ createdAt: "desc" }, { id: "desc" }],
      price_low_to_high: [
        { amount: "asc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      price_high_to_low: [
        { amount: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
    };
    const appliedSort = ORDER_BY_MAP[sortKey] ? sortKey : "all_prices";
    const orderBy = ORDER_BY_MAP[appliedSort];

    // ── Bonus tab conditions ──────────────────────────────────
    const welcomeCond = {
      OR: [{ txnType: "welcome_bonus" }, { orderType: "register" }],
    };
    const offerCond = {
      txnType: "offer_bonus",
      OR: [{ orderType: null }, { orderType: { not: "reg_bonus" } }],
    };
    const spinCond = { txnType: "spin_bonus" };

    let bonusConds;
    if (bonusFilter === "welcome") bonusConds = [welcomeCond];
    else if (bonusFilter === "offer") bonusConds = [offerCond];
    else if (bonusFilter === "spin") bonusConds = [spinCond];
    else bonusConds = [welcomeCond, offerCond, spinCond];

    const bonusWhere = {
      userId: cleanUserId,
      AND: [testAccountCond, { OR: bonusConds }, ...walletMetalPurity],
      creditType: "credit",
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    };

    // ── Referral tab conditions ───────────────────────────────
    const REFERRAL_ORDER_MAP = {
      digigold: ["save", "sip"],
      ecommerce: ["buy"],
    };
    const referralConds = [
      {
        txnType: "referral_bonus",
        ...(REFERRAL_ORDER_MAP[referralFilter] && {
          orderType: { in: REFERRAL_ORDER_MAP[referralFilter] },
        }),
      },
    ];
    if (referralFilter === "all") {
      referralConds.push({ txnType: "offer_bonus", orderType: "reg_bonus" });
    }
    const referralWhere = {
      userId: cleanUserId,
      AND: [testAccountCond, { OR: referralConds }, ...walletMetalPurity],
      creditType: "credit",
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    };

    // ── Lang keys ─────────────────────────────────────────────
    const langKeys = [
      "gold_and_silver",
      "bonus",
      "my_gold_savings",
      "my_silver_savings",
      "no_transactions",
      "no_orders_yet",
      "transactions",
      "gold",
      "winnings",
      "no_data_available",
      "my_savings",
      "my_winnings",
      "save_now",
      "filter",
      "whatsapp",
      "order_number",
      "gm",
      "referral_bonus",
      "my_bonus_savings",
      "referral_savings",
    ];

    const txnInclude = {
      refOrder: {
        select: {
          orderNo: true,
          orderType: true,
          goldGrams: true,
          gst: true,
          totalAmount: true,
          goldRate: true,
          txnId: true,
          sipInstallmentNo: true,
          gatewayName: true,
          gatewayResponse: true,
        },
      },
    };

    const scratchConds = [];
    if (metalSel) {
      scratchConds.push({
        OR: caseVariants(metalSel).map((v) => ({
          snapshot: { path: ["purity", "metalType"], equals: v },
        })),
      });
    }
    if (puritySel) {
      scratchConds.push({
        OR: purityVariants(puritySel).map((v) => ({
          snapshot: { path: ["purity", "purityName"], equals: v },
        })),
      });
    }

    const scratchWhere = {
      userId: cleanUserId,
      status: "SCRATCHED", // pending / expired-unscratched cards are hidden
      ...(createdAtFilter && { createdAt: createdAtFilter }),
      ...(scratchConds.length && { AND: scratchConds }),
    };

    // ── CHIT where / orderBy ──────────────────────────────────
    const chitWhere = {
      chitOrder: {
        userId: cleanUserId,
        ...(metalSel && { metalType: { in: caseVariants(metalSel) } }),
      },
      ...(createdAtFilter && { createdAt: createdAtFilter }),
    };
    const chitOrderBy =
      appliedSort === "price_low_to_high"
        ? [{ amount: "asc" }, { createdAt: "desc" }, { id: "desc" }]
        : appliedSort === "price_high_to_low"
          ? [{ amount: "desc" }, { createdAt: "desc" }, { id: "desc" }]
          : [{ createdAt: "desc" }, { id: "desc" }];
    const chitInclude = {
      chitOrder: {
        select: {
          id: true,
          passbookNumber: true,
          schemeId: true,
          metalType: true,
          status: true,
          paymentMode: true,
        },
      },
    };

    // ── 2. Fetch in parallel (order must match destructure exactly) ──
    const [
      txns,
      totalCount,
      latestSnapshot,
      langData,
      bonusTxns,
      bonusCount,
      referralTxns,
      referralCount,
      eligibleScratch,
      mcxRates,
      totals,
      chitTxns,
      chitTotal,
    ] = await Promise.all([
      // 0 — wallet txns
      prisma.digiWalletTransaction.findMany({
        where,
        orderBy,
        skip,
        take,
        include: txnInclude,
      }),
      // 1
      prisma.digiWalletTransaction.count({ where }),

      // 2 — latest balance snapshot per metal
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

      // 3
      prisma.amigoAppTranslation.findMany({ where: { key: { in: langKeys } } }),

      // 4 — bonus tab
      prisma.digiWalletTransaction.findMany({
        where: bonusWhere,
        orderBy,
        skip,
        take,
        include: txnInclude,
      }),
      // 5
      prisma.digiWalletTransaction.count({ where: bonusWhere }),

      // 6 — referral tab
      prisma.digiWalletTransaction.findMany({
        where: referralWhere,
        orderBy,
        skip,
        take,
        include: txnInclude,
      }),
      // 7
      prisma.digiWalletTransaction.count({ where: referralWhere }),

      // 8 — scratch cards
      // 8 — eligible scratch cards
      getEligibleScratchCards(scratchWhere, cleanUserId),

      // 10 — live MCX rate
      getMcxRates().catch((e) => {
        console.error("MCX rate fetch failed:", e.message);
        return null;
      }),

      // 11 — wallet balances
      getWalletTotals(prisma, cleanUserId),

      // 12 — CHIT transactions (paged when chit-only; page 1 only inside "All")
      showChit
        ? prisma.amigoChitTransaction.findMany({
          where: chitWhere,
          orderBy: chitOrderBy,
          skip: chitOnly ? skip : 0,
          take: chitOnly ? take : safePage === 1 ? 1000 : 0,
          include: chitInclude,
        })
        : Promise.resolve([]),
      // 13
      showChit
        ? prisma.amigoChitTransaction.count({ where: chitWhere })
        : Promise.resolve(0),
    ]);

    const scratchTotal = eligibleScratch.length;
    const scratchCards = scratchOnly
      ? eligibleScratch.slice(skip, skip + take)
      : safePage === 1 ? eligibleScratch : [];

    // CHIT — plan names
    const chitSchemeIds = [
      ...new Set(chitTxns.map((t) => t.chitOrder?.schemeId).filter(Boolean)),
    ];
    const chitPlans =
      chitSchemeIds.length > 0
        ? await prisma.amigoChitPlan.findMany({
          where: { id: { in: chitSchemeIds } },
          select: { id: true, planName: true },
        })
        : [];
    const chitPlanMap = new Map(chitPlans.map((p) => [p.id, p.planName]));

    // ── Live rates ────────────────────────────────────────────
    const gold24Rate = Number(mcxRates?.gold?.["24K"] || 0);
    const silver24Rate = Number(mcxRates?.silver || 0);
    const rupeesToGrams = (r) =>
      gold24Rate > 0 ? Number(r || 0) / gold24Rate : 0;
    const silverCashToGrams = (r) =>
      silver24Rate > 0 ? Number(r || 0) / silver24Rate : 0;

    const bonusGramsOf = (txn) => {
      const stored = Number(txn.goldGrams || 0);
      if (stored > 0) return stored;
      return String(txn.metalType).toLowerCase().includes("silver")
        ? silverCashToGrams(txn.amount)
        : rupeesToGrams(txn.amount);
    };

    // ── 3. Balances ───────────────────────────────────────────
    const goldBalance =
      totals.gold.grams + rupeesToGrams(totals.gold.bonusCash);
    const silverBalance =
      totals.silver.grams + silverCashToGrams(totals.silver.bonusCash);

    const goldSnapshot = latestSnapshot.find((r) => r.metal_type === "gold");
    const silverSnapshot = latestSnapshot.find(
      (r) => r.metal_type === "silver",
    );
    const goldBase = Math.max(
      0,
      Number(goldSnapshot?.interest_base_after ?? 0),
    );
    const silverBase = Math.max(
      0,
      Number(silverSnapshot?.interest_base_after ?? 0),
    );

    // ── 4. Bonus totals ───────────────────────────────────────
    const bonusRows = await prisma.digiWalletTransaction.groupBy({
      by: ["txnType", "orderType", "metalType"],
      where: {
        userId: cleanUserId,
        creditType: "credit",
        OR: [
          { txnType: { in: BONUS_TXN_TYPES } },
          { orderType: { in: BONUS_ORDER_TYPES } },
        ],
      },
      _sum: { amount: true, goldGrams: true },
    });

    const isReferralRow = (r) =>
      r.txnType === "referral_bonus" ||
      (r.txnType === "offer_bonus" && r.orderType === "reg_bonus");

    const sumBonus = (predicate, metal) =>
      bonusRows
        .filter(
          (r) =>
            (!predicate || predicate(r)) &&
            (!metal || String(r.metalType).toLowerCase() === metal),
        )
        .reduce(
          (s, r) => ({
            amount: s.amount + Number(r._sum.amount ?? 0),
            grams: s.grams + Number(r._sum.goldGrams ?? 0),
          }),
          { amount: 0, grams: 0 },
        );

    const totalBonus = sumBonus(null);
    const totalReferral = sumBonus(isReferralRow);

    // ── 5. Lang ───────────────────────────────────────────────
    const validLangCols = ["en", "ta", "hi", "ml", "te", "kn", "gu", "mr"];
    const normalizedLang = normalizeLang(lang);
    const selectedLang = validLangCols.includes(normalizedLang)
      ? normalizedLang
      : "en";

    const langMap = {};
    for (const row of langData) {
      langMap[row.key] = row[selectedLang] || row["en"] || row.key;
    }
    const formatLangValue = (v) =>
      v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const getLang = (key) => formatLangValue(langMap[key] || key);

    // ── 6. Formatters ─────────────────────────────────────────
    const formatDate = (date) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).formatToParts(new Date(date));
      const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
      return `${p.day}-${p.month}-${p.year} / ${p.hour}:${p.minute} ${String(p.dayPeriod).toLowerCase()}`;
    };

    const fmtCardDate = (d) =>
      new Date(d)
        .toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .replace(/\s([ap]m)$/i, (_, m) => m.toLowerCase());

    const fmt2 = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const txnLabelMap = {
      wallet_amount: (row) => {
        const type = row.refOrder?.orderType ?? row.orderType ?? "save";
        const metal = toDisplay(row.metalType);
        return (
          {
            save: `Save ${metal}`,
            sip: `SIP ${metal}`,
            buy: "Purchase Order",
            sell: `Sell ${metal}`,
          }[type] ?? type
        );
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
        return (
          {
            save: `save_${metal}`,
            sip: `sip_${metal}`,
            buy: "buy_gold",
            sell: `sell_${metal}`,
          }[type] ?? type
        );
      },
      offer_bonus: () => "offer_bonus",
      referral_bonus: () => "referral_bonus",
      welcome_bonus: () => "welcome_bonus",
      spin_bonus: () => "spin_bonus",
      interest: () => "interest",
    };

    const attachCard = (base, txn, grams) => {
      const ref = txn.refOrder;
      const metal = toDisplay(txn.metalType);
      const orderType = ref?.orderType ?? txn.orderType;
      const isCredit = txn.creditType === "credit";
      const sign = isCredit ? "+" : "-";
      const g = Math.abs(Number(grams || 0)).toFixed(4);
      const dateStr = fmtCardDate(txn.createdAt);
      const paid = ref?.totalAmount ?? txn.amount;

      const utr = extractUtr(ref?.gatewayResponse);
      const txnIdStr = utr || ref?.txnId || "-";
      const gateway = ref?.gatewayName || "";
      const methodImg = methodImageOf(gateway);

      let title = base.order_type;
      let tag = base.order_type;

      if (txn.txnType === "wallet_amount") {
        if (orderType === "sip") {
          title = `SIP Savings - ${metal}`;
          tag = `SIP #${ref?.sipInstallmentNo || 1}`;
        } else if (orderType === "save") {
          title = `Quick Savings - ${metal}`;
          tag = "Quick";
        } else if (orderType === "buy") {
          title = "Purchase Order";
          tag = "Purchase";
        } else if (orderType === "sell") {
          title = `Sell ${metal}`;
          tag = "Sell";
        }
      }

      const parsedNotes = (() => {
        try {
          return JSON.parse(txn.notes || "");
        } catch {
          return null;
        }
      })();
    const isSell = orderType === "sell";
const isReversal = parsedNotes?.action === "sell_rejected_reversal";
const isApprovedSell = parsedNotes?.action === "sell_approved";
const isPendingSell = parsedNotes?.action === "sell_pending";

// adds a row only when it has a real value (skips "", null, "-")
const details = [];
const addDetail = (key, value, value_type) => {
  const v = value == null ? "" : String(value).trim();
  if (!v || v === "-") return;
  details.push({ key, value: v, ...(value_type && { value_type }) });
};

const sellOrderId = parsedNotes?.order_id || ref?.orderNo || null;
const realTxnId = utr || ref?.txnId || null; // no "-" fallback any more
const amountShown = Math.abs(Number(paid || 0));
const goldPrice = ref?.goldRate ? `₹${fmt2(ref.goldRate)}/g` : "";

if (isSell) {
  const sellStatus = isReversal
    ? "Rejected"
    : isApprovedSell
      ? "Approved"
      : isPendingSell
        ? "Pending Approval"
        : "";

  addDetail("Order ID", sellOrderId, "copy");
  addDetail(`${metal} Price`, goldPrice);
  addDetail(
    isReversal ? `${metal} Credited Back` : `${metal} Sold`,
    `${sign}${g}g`,
    "highlight",
  );
  addDetail(isReversal ? "Sell Amount" : "Amount Received", `₹${fmt2(amountShown)}`);
  addDetail("Status", sellStatus);
  addDetail("Date & Time", dateStr);
  addDetail("Transaction ID", realTxnId, "copy");
} else {
  addDetail(`${metal} Price`, goldPrice);
  addDetail(
    `${metal} ${isCredit ? "Saved" : "Deducted"}`,
    `${sign}${g}g`,
    "highlight",
  );
  addDetail(isCredit ? "Amount Paid" : "Amount Received", `₹${fmt2(amountShown)}`);
  addDetail("Date & Time", dateStr);
  addDetail("Transaction ID", realTxnId, "copy");
}

      if (isReversal)
        details.push({
          key: "Note",
          value: parsedNotes?.admin_note
            ? `Rejected — ${parsedNotes.admin_note}`
            : "Sell order rejected — gold credited back to wallet",
        });
      if (isApprovedSell)
        details.push({
          key: "Note",
          value: parsedNotes?.admin_note
            ? `Approved — ${parsedNotes.admin_note}`
            : "Sell order approved — amount transferred to bank account",
        });
      if (isPendingSell)
        details.push({ key: "Note", value: "Awaiting admin approval" });

      return {
        ...base,
        title,
        date_time: dateStr,
        weight: `${sign}${g} g`,
        tag_name: tag,
        img_url: getOrderTypeIcon(base.trans_type, txn.metalType),
        transaction_image: getOrderTypeIcon(base.trans_type, txn.metalType),
        payment_method_image_url: methodImg
          ? `${uploadsBase()}/${methodImg}`
          : "",
        details,
      };
    };


    const mapTxnBase = (txn) => ({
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
      gst_amount: txn.refOrder ? String(Number(txn.refOrder?.gst ?? 0)) : "0",
      total_paid: txn.refOrder
        ? String(Number(txn.refOrder?.totalAmount ?? txn.amount))
        : String(txn.amount),
      metal_type: txn.metalType,
      transaction_image: getTxnImage(txn.metalType),
      balance_after:
        BONUS_TXN_TYPES.includes(txn.txnType) ||
          BONUS_ORDER_TYPES.includes(txn.orderType)
          ? "0"
          : String(txn.balanceAfter),
      interest_base: txn.interestBase ? String(txn.interestBase) : null,
      interest_rate: txn.interestRate ? String(txn.interestRate) : null,
    });

    const mapTxn = (txn) => {
      const base = mapTxnBase(txn);
      if (txn.txnType === "spin_bonus") {
        base.order_type = "Spin Bonus";
        base.trans_type = "spin_bonus";
        base.transaction_type = "Spin Bonus";
        const grams = bonusGramsOf(txn);
        const card = attachCard(base, txn, grams);
        card.title = "Spin Bonus";
        card.tag_name = "Spin";
        card.details = [
          { key: "Bonus Amount", value: `₹${fmt2(txn.amount)}` },
          {
            key: `${toDisplay(txn.metalType)} Equivalent`,
            value: `+${grams.toFixed(4)}g`,
          },
          { key: "Date & Time", value: fmtCardDate(txn.createdAt) },
          { key: "Type", value: "Spin Bonus" },
        ];
        return card;
      }
      return attachCard(base, txn, txn.goldGrams);
    };

    const mapBonusTxn = (txn) => {
      const base = mapTxnBase(txn);
      if (txn.orderType === "register") {
        base.order_type = base.transaction_type = "Welcome Bonus";
        base.trans_type = "welcome_bonus";
      }
      if (txn.txnType === "offer_bonus" && txn.orderType === "reg_bonus") {
        base.order_type = base.transaction_type = "Referral Bonus";
        base.trans_type = "referral_bonus";
      }
      const bonusGrams = bonusGramsOf(txn);
      const card = attachCard(base, txn, bonusGrams);
      card.title = base.order_type;
      card.tag_name = "Bonus";
      card.details = [
        { key: "Bonus amount", value: `₹${fmt2(txn.amount)}` },
        {
          key: `${toDisplay(txn.metalType)} equivalent`,
          value: `+${bonusGrams.toFixed(4)}g`,
        },
        { key: "Date & Time", value: fmtCardDate(txn.createdAt) },
        { key: "Type", value: base.order_type },
      ];
      return {
        ...card,
        notes: txn.notes ?? "",
        bonus_source: txn.orderType ?? "",
        bonus_grams: bonusGrams.toFixed(4),
      };
    };

    const mapScratchCard = (sc) => {
      const s =
        sc.snapshot && typeof sc.snapshot === "object" ? sc.snapshot : {};
      const isScratched = sc.status === "SCRATCHED";
      const isExpired =
        sc.status === "EXPIRED" ||
        (!isScratched && new Date(sc.expiresAt) < new Date());
      const statusLabel = isScratched
        ? "Scratched"
        : isExpired
          ? "Expired"
          : "Pending Scratch";
      const flatAmt = s.finalAmount ?? s.configuredAmount ?? s.amount ?? 0;
      const metal = s.purity?.metalType ?? null;

      const details = [
        { key: "Card Name", value: s.name || "-" },
        {
          key: "Scratch Type",
          value: String(s.scratchType || "").replace(/_/g, " "),
        },
        { key: "Reward Amount", value: `₹${fmt2(flatAmt)}` },
        ...(metal ? [{ key: "Metal", value: metal }] : []),
        ...(s.purity?.purityName
          ? [{ key: "Purity", value: s.purity.purityName }]
          : []),
        ...(s.checkoutMethod === "AFTER_MIN_AMOUNT"
          ? [{ key: "Min Transaction", value: `₹${fmt2(s.minAmount)}` }]
          : []),
        { key: "Status", value: statusLabel },
        { key: "Date & Time", value: fmtCardDate(sc.createdAt) },
      ];

      return {
        id: `scratch-${sc.id}`,
        order_number: "",
        order_type: "Scratch Card",
        trans_type: "scratch_card",
        transaction_type: "Scratch Card",
        credit_type: "credit",
        status: sc.status,
        order_date: formatDate(sc.createdAt),
        amount: String(flatAmt),
        gold_grams: "0",
        gst_amount: "0",
        total_paid: "0",
        metal_type: metal || "gold",
        transaction_image: getOrderTypeIcon("scratch_card"),
        balance_after: "0",
        interest_base: null,
        interest_rate: null,
        title: s.name || "Scratch Card",
        date_time: fmtCardDate(sc.createdAt),
        weight: isScratched ? `+₹${fmt2(flatAmt)}` : "Pending",
        tag_name: statusLabel,
        img_url: s.image
          ? s.image.startsWith("http")
            ? s.image
            : `https://dhandigi.dhandigigold.com/api/uploads/${s.image}`
          : getOrderTypeIcon("scratch_card"),
        payment_method_image_url: "",
        details,
        _raw: sc.createdAt, // used for sort, stripped before response
      };
    };

    // ── CHIT helpers (same rules as the chit APIs) ───────────
    const displayPaymentMethod = (...raws) => {
      const raw = raws.find((r) => r && String(r).trim()) || "";
      const v = String(raw)
        .toLowerCase()
        .replace(/[^a-z]/g, "");

      if (!v) return "UPI";
      if (v === "adminorder") return "Admin-Order";
      if (v.includes("netbanking")) return "Net Banking";
      if (
        v.includes("bank") ||
        v.includes("manual") ||
        v.includes("neft") ||
        v.includes("imps") ||
        v.includes("rtgs")
      )
        return "Bank Transfer";
      if (v.includes("card") || v.includes("ccavenue")) return "Card";
      if (
        v.includes("upi") ||
        v.includes("phonepe") ||
        v.includes("gpay") ||
        v.includes("paytm")
      )
        return "UPI";
      return "Online";
    };

    const parseJson = (v) => {
      if (!v) return {};
      if (typeof v !== "string") return v;
      try {
        return JSON.parse(v) || {};
      } catch {
        return {};
      }
    };

    // Purchased weight to 4 decimals. The column keeps only 3, so when the stored
    // value is just a rounding of amount / rate, use the 4-decimal figure.
    const txWeight = (t) => {
      const stored = Number(t.weight || 0);
      const rate = Number(t.todayRate || 0);
      if (rate <= 0) return stored;
      const exact = Number((Number(t.amount || 0) / rate).toFixed(4));
      return Math.abs(stored - exact) <= 0.0005 ? exact : stored;
    };

    const methodOf = (t, order) => {
      const tp = parseJson(t.paymentMode);
      const op = parseJson(order.paymentMode);
      return displayPaymentMethod(tp.method, tp.instrument, tp.gateway, tp.type, op.type);
    };

    // Chit transaction ID = bank reference number saved in paymentMode
    const txnRefOf = (t) => {
      const p = parseJson(t.paymentMode);
      return String(p.bankRefNo || p.transactionId || t.id);
    };

    // ── CHIT mapper ───────────────────────────────────────────
    const mapChitTxn = (ct) => {
      const order = ct.chitOrder || {};
      const metalRaw = order.metalType || "gold";
      const metal = toDisplay(metalRaw);
      const planName = chitPlanMap.get(order.schemeId) || "";
      const weightNum = txWeight(ct);
      const paymentMethod = methodOf(ct, order);
      const icon =
        getOrderTypeIcon("chit", metalRaw) || getTxnImage(metalRaw);

      const details = [
        ...(planName ? [{ key: "Plan", value: planName }] : []),
        {
          key: "Passbook No",
          value: order.passbookNumber || "-",
          value_type: "copy",
        },
        ...(Number(ct.todayRate || 0) > 0
          ? [{ key: `${metal} Price`, value: `₹${fmt2(ct.todayRate)}/g` }]
          : []),
        ...(weightNum > 0
          ? [
            {
              key: `${metal} Saved`,
              value: `+${weightNum.toFixed(4)}g`,
              value_type: "highlight",
            },
          ]
          : []),
        { key: "Amount Paid", value: `₹${fmt2(ct.amount)}` },
        ...(paymentMethod
          ? [{ key: "Payment Method", value: paymentMethod }]
          : []),
        { key: "Date & Time", value: fmtCardDate(ct.createdAt) },
        { key: "Transaction ID", value: txnRefOf(ct), value_type: "copy" },
      ];

      return {
        id: `chit-${ct.id}`,
        order_number: order.passbookNumber || "",
        order_type: "Chit Installment",
        trans_type: "chit",
        transaction_type: "Chit Installment",
        credit_type: "credit",
        status: "success",
        order_date: formatDate(ct.createdAt),
        amount: String(ct.amount),
        gold_grams: String(weightNum || 0),
        gst_amount: "0",
        total_paid: String(ct.amount),
        metal_type: metalRaw,
        transaction_image: icon,
        balance_after: "0",
        interest_base: null,
        interest_rate: null,
        title: planName ? `Chit - ${planName}` : "Chit Installment",
        date_time: fmtCardDate(ct.createdAt),
        weight: weightNum > 0 ? `+${weightNum.toFixed(4)} g` : `₹${fmt2(ct.amount)}`,
        tag_name: "Chit",
        img_url: icon,
        payment_method_image_url: "",
        details,
        _raw: ct.createdAt,
      };
    };

    // ── Merge & sort ──────────────────────────────────────────
    const mappedTxns =
      scratchOnly || chitOnly
        ? []
        : txns.map((txn) => ({ ...mapTxn(txn), _raw: txn.createdAt }));
    const mappedScratch = showScratch ? scratchCards.map(mapScratchCard) : [];
    const mappedChit = showChit ? chitTxns.map(mapChitTxn) : [];

    const merged = [...mappedTxns, ...mappedScratch, ...mappedChit];
    // chit-only keeps the DB price sort; everything else sorts by date
    if (!chitOnly) {
      merged.sort((a, b) => new Date(b._raw) - new Date(a._raw));
    }
    const transactionsData = merged.map(({ _raw, ...rest }) => rest);

    const combinedTotal =
      (scratchOnly || chitOnly ? 0 : totalCount) +
      (showScratch ? scratchTotal : 0) +
      (showChit ? chitTotal : 0);

    const bonusData = bonusTxns.map(mapBonusTxn);
    const referralBonusData = referralTxns.map(mapBonusTxn);

    const buildPagination = (total) => ({
      total,
      page: safePage,
      limit: take,
      total_pages: Math.ceil(total / take),
    });

    // ── 7. Response ───────────────────────────────────────────
    return res.status(200).json({
      status: true,
      text: "Success",
      message: "Transactions fetched successfully",
      data: {
        lang_data: {
          gold_and_silver: getLang("gold_and_silver"),
          bonus: getLang("bonus"),
          my_gold_savings: getLang("my_gold_savings"),
          my_silver_savings: getLang("my_silver_savings"),
          no_transactions: getLang("no_transactions"),
          no_orders_yet: getLang("no_orders_yet"),
          transactions: getLang("transactions"),
          gold: getLang("gold"),
          winnings: getLang("winnings"),
          no_data_available: getLang("no_data_available"),
          my_savings: getLang("my_savings"),
          my_winnings: getLang("my_winnings"),
          save_now: getLang("save_now"),
          filter: getLang("filter"),
          whatsapp: getLang("whatsapp"),
          order_number: getLang("order_number"),
          gm: getLang("gm"),
          referral_bonus: getLang("referral_bonus"),
          my_bonus_savings: getLang("my_bonus_savings"),
          referral_savings: getLang("referral_savings"),
        },

        savings_data: {
          gold_wallet_balance: goldBalance.toFixed(4),
          gold_interest_base: goldBase.toFixed(4),
          silver_wallet_balance: silverBalance.toFixed(4),
          silver_interest_base: silverBase.toFixed(4),
        },

        bonus_savings: rupeesToGrams(totalBonus.amount).toFixed(4),
        gold_referral_savings: sumBonus(isReferralRow, "gold").grams.toFixed(4),
        silver_referral_savings: sumBonus(
          isReferralRow,
          "silver",
        ).grams.toFixed(4),
        referral_savings: rupeesToGrams(totalReferral.amount).toFixed(4),

        // Tab 1
        transactions_data: transactionsData,
        pagination: buildPagination(combinedTotal),

        // Tab 2
        bonus_data: bonusData,
        bonus_pagination: buildPagination(bonusCount),

        // Tab 3
        referral_bonus_data: referralBonusData,
        referral_pagination: buildPagination(referralCount),

        filter_data: [
          { key: "", value: "All" },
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
          { key: "scratch_card", value: "Scratch Card" },
          { key: "chit", value: "Chit" }, // CHIT
        ],
        metal_filter_data: {
          id: "metal",
          title: "Metal",
          selectionType: "single",
          selectedValue: metalSel ?? "all",
          options: [
            { label: "All", value: "all" },
            { label: "Gold", value: "gold" },
            { label: "Silver", value: "silver" },
          ],
        },

        purity_filter_data: {
          id: "purity",
          title: "Purity",
          selectionType: "single",
          selectedValue: puritySel ? `${puritySel}kt` : "all",
          options: [
            { label: "All", value: "all" },
            { label: "24KT", value: "24kt" },
            { label: "22KT", value: "22kt" },
          ],
        },
        sort_by: {
          id: "sort_by",
          title: "Sort By",
          selectionType: "single",
          selectedValue: appliedSort,
          options: [
            { label: "All Prices", value: "all_prices" },
            { label: "Low to High", value: "price_low_to_high" },
            { label: "High to Low", value: "price_high_to_low" },
          ],
        },

        transaction_filters: [
          {
            id: "savings",
            title: "Savings",
            selectionType: "multiple",
            options: [
              { label: "All", value: "all" },
              { label: "Savings", value: "savings" },
              { label: "Daily Saving", value: "daily_saving" },
              { label: "Weekly Saving", value: "weekly_saving" },
              { label: "Monthly Saving", value: "monthly_saving" },
              {
                label: "Weekly Savings Manual",
                value: "weekly_savings_manual",
              },
              {
                label: "Monthly Savings Manual",
                value: "monthly_savings_manual",
              },
              { label: "Weekly Savings Setup", value: "weekly_savings_setup" },
              { label: "Monthly Saving Setup", value: "monthly_saving_setup" },
              { label: "Instant Saving", value: "instant_saving" },
              { label: "Shubh Muhurat", value: "shubh_muhurat" },
            ],
          },
          {
            id: "sell_gold_silver",
            title: "Sell Gold & Silver",
            selectionType: "multiple",
            options: [{ label: "All", value: "all" }],
          },
          {
            id: "chit",
            title: "Chit",
            selectionType: "multiple",
            options: [
              { label: "All", value: "all" },
              { label: "Chit Installment", value: "chit" }, // CHIT
            ],
          },
          {
            id: "purchase",
            title: "Purchase",
            selectionType: "multiple",
            options: [{ label: "All", value: "all" }],
          },
          {
            id: "bonus_rewards",
            title: "Bonus & Rewards",
            selectionType: "multiple",
            options: [
              { label: "All", value: "all" },
              { label: "Welcome Bonus", value: "welcome_bonus" },
              { label: "Wallet Bonus", value: "wallet_bonus" },
              {
                label: "Spin Bonus",
                value: "spin_bonus",
                expandable: true,
                expandedByDefault: true,
                children: [
                  { label: "Daily Spin Bonus", value: "daily_spin_bonus" },
                  { label: "Contest Spin Bonus", value: "contest_spin_bonus" },
                  { label: "Winning Bonus", value: "winning_bonus" },
                ],
              },
              {
                label: "Rewards",
                value: "rewards",
                expandable: true,
                expandedByDefault: true,
                children: [
                  { label: "Scratch Rewards", value: "scratch_rewards" },
                  { label: "Milestone Rewards", value: "milestone_rewards" },
                ],
              },
            ],
          },
          {
            id: "referral",
            title: "Referral",
            selectionType: "multiple",
            options: [{ label: "All", value: "all" }],
          },
        ],

        bonus_filter_data: [
          { key: "all", value: "All" },
          { key: "offer", value: "Offer" },
          { key: "welcome", value: "Welcome" },
          { key: "spin", value: "Spin" },
        ],

        referral_bonus_filter_data: [
          { key: "all", value: "All" },
          { key: "digigold", value: "Digigold" },
          { key: "ecommerce", value: "Ecommerce" },
        ],
      },
    });
  } catch (err) {
    console.error("Get transactions error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
      maintenance: false,
    });
  }
});


const ORDER_FILTERS = [
  {
    id: "savings",
    title: "Savings",
    selectionType: "multiple",
    options: [
      { label: "All", value: "all" },
      { label: "Instant Saving", value: "instant_saving" },
      { label: "Daily Saving", value: "daily_saving" },
      { label: "Weekly Saving", value: "weekly_saving" },
      { label: "Monthly Saving", value: "monthly_saving" },
    ],
  },
  {
    id: "sell_gold_silver",
    title: "Sell Gold & Silver",
    selectionType: "multiple",
    options: [
      { label: "All", value: "all" },
      { label: "Sell Gold", value: "sell_gold" },
      { label: "Sell Silver", value: "sell_silver" },
    ],
  },
  {
    id: "purchase",
    title: "Purchase",
    selectionType: "multiple",
    options: [{ label: "All", value: "all" }],
  },
];
const orderTitle = (orderType, metal) => {
  const m =
    String(metal || "gold").toLowerCase() === "silver" ? "Silver" : "Gold";
  const label =
    {
      save: "Quick savings",
      sip: "Sip savings",
      sell: "Sell order",
      buy_gold: "Purchase order",
    }[orderType] || "Order";
  return `${m} - ${label}`;
};

router.post("/app-order-list", async (req, res) => {
  try {
    const user_id = req.body.user_id || req.user?.id;
    const lang = req.body.lang || "en";

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "User ID is required" });
    }
    const userId = Number(user_id);

    const page = Math.max(1, Number(req.body.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.body.limit || 10)));
    const skip = (page - 1) * limit;
    const fetchN = skip + limit; // fetch enough from each source to merge pages correctly

    const {
      filter_type,
      filterType,
      metal_type,
      filter_key_type,
      filter_key,
      from_date,
      to_date,
      sort_by = "all_prices",
    } = req.body;

    // ── Filters (same keys as /app-get-transactions) ──────────
    const metalIn = (m) => {
      const lower = String(m).toLowerCase();
      return { in: [lower, lower.toUpperCase()] };
    };

    const rawFilter = String(filter_type ?? filterType ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    const ft = rawFilter === "purchase_order" ? "buy_gold" : rawFilter;

    const DIGI_FILTERS = {
      save_gold: { orderType: "save", metal: "gold" },
      save_silver: { orderType: "save", metal: "silver" },
      sip_gold: { orderType: "sip", metal: "gold" },
      sip_silver: { orderType: "sip", metal: "silver" },
      sell_gold: { orderType: "sell", metal: "gold" },
      sell_silver: { orderType: "sell", metal: "silver" },
    };
    const NON_ORDER_FILTERS = [
      "interest",
      "referral",
      "offer",
      "spin",
      "welcome",
    ];

    const sipFilterId =
      String(filter_key_type || "").toLowerCase() === "sip" &&
        Number.isInteger(Number(filter_key)) &&
        Number(filter_key) > 0
        ? Number(filter_key)
        : null;

    // Date range
    let dateRange;
    if (from_date || to_date) {
      dateRange = {};
      const from = from_date ? new Date(from_date) : null;
      if (from && !isNaN(from.getTime())) dateRange.gte = from;
      if (to_date) {
        const end = new Date(to_date);
        if (!isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          dateRange.lte = end;
        }
      }
      if (!Object.keys(dateRange).length) dateRange = undefined;
    }

    // Which sources are included
    let useDigi = true;
    let useAmigo = true;
    const digiExtra = {};
    const wantedMetal = metal_type ? String(metal_type).toLowerCase() : null;

    if (NON_ORDER_FILTERS.includes(ft)) {
      useDigi = false;
      useAmigo = false;
    } else if (ft === "buy_gold") {
      useDigi = false; // purchases live in amigoOrders
    } else if (DIGI_FILTERS[ft]) {
      useAmigo = false;
      digiExtra.orderType = DIGI_FILTERS[ft].orderType;
      digiExtra.metalType = metalIn(DIGI_FILTERS[ft].metal);
    } else if (wantedMetal) {
      digiExtra.metalType = metalIn(wantedMetal);
      if (wantedMetal !== "gold") useAmigo = false; // amigo orders are gold only
    }
    // ── Grouped multi-select filters ──────────────────────────
    let rawGroups = req.body.filters;
    if (typeof rawGroups === "string") {
      try {
        rawGroups = JSON.parse(rawGroups);
      } catch {
        rawGroups = null;
      }
    }
    if (!rawGroups || typeof rawGroups !== "object") rawGroups = {};

    const sel = (id) => {
      const v = rawGroups[id];
      if (v == null) return [];
      return (Array.isArray(v) ? v : [v])
        .filter(
          (x) =>
            x != null &&
            String(x).trim() !== "" &&
            String(x).toLowerCase() !== "null",
        )
        .map((x) => String(x).toLowerCase());
    };
    const savingsSel = sel("savings");
    const sellSel = sel("sell_gold_silver");
    const purchaseSel = sel("purchase");

    if (savingsSel.length || sellSel.length || purchaseSel.length) {
      const digiConds = [];
      const freqIn = (...list) => ({
        in: list.flatMap((f) => [
          f,
          f.toUpperCase(),
          f.charAt(0).toUpperCase() + f.slice(1),
        ]),
      });

      const FREQ = {
        daily_saving: ["day", "daily"],
        weekly_saving: ["week", "weekly"],
        monthly_saving: ["month", "monthly"],
      };
      for (const [key, freqs] of Object.entries(FREQ)) {
        if (savingsSel.includes(key)) {
          digiConds.push({ orderType: "sip", sipFrequency: freqIn(...freqs) });
        }
      }

      // Savings
      if (savingsSel.includes("all") || savingsSel.includes("savings")) {
        digiConds.push({ orderType: { in: ["save", "sip"] } });
      } else {
        if (savingsSel.includes("instant_saving"))
          digiConds.push({ orderType: "save" });
        const FREQ = {
          daily_saving: "daily",
          weekly_saving: "weekly",
          monthly_saving: "monthly",
        };
        for (const [key, freq] of Object.entries(FREQ)) {
          if (savingsSel.includes(key)) {
            digiConds.push({ orderType: "sip", sipFrequency: freqIn(freq) });
          }
        }
      }

      // Sell
      if (sellSel.includes("all")) {
        digiConds.push({ orderType: "sell" });
      } else {
        if (sellSel.includes("sell_gold"))
          digiConds.push({ orderType: "sell", metalType: metalIn("gold") });
        if (sellSel.includes("sell_silver"))
          digiConds.push({ orderType: "sell", metalType: metalIn("silver") });
      }

      useDigi = digiConds.length > 0;
      useAmigo =
        purchaseSel.length > 0 && (!wantedMetal || wantedMetal === "gold");
      if (useDigi) digiExtra.AND = [{ OR: digiConds }];
    }
    if (sipFilterId) {
      useAmigo = false;
      digiExtra.orderType = "sip";
      digiExtra.sipSubscriptionDbId = sipFilterId;
    }

    // ── Sort ──────────────────────────────────────────────────
    const sortKey = String(sort_by || "all_prices")
      .trim()
      .toLowerCase();
    const SORTERS = {
      all_prices: (a, b) => b.ts - a.ts,
      price_low_to_high: (a, b) => a.amt - b.amt || b.ts - a.ts,
      price_high_to_low: (a, b) => b.amt - a.amt || b.ts - a.ts,
    };
    const appliedSort = SORTERS[sortKey] ? sortKey : "all_prices";

    const DIGI_ORDER_BY = {
      all_prices: [{ orderDate: "desc" }, { id: "desc" }],
      price_low_to_high: [
        { amount: "asc" },
        { orderDate: "desc" },
        { id: "desc" },
      ],
      price_high_to_low: [
        { amount: "desc" },
        { orderDate: "desc" },
        { id: "desc" },
      ],
    }[appliedSort];
    const AMIGO_ORDER_BY = {
      all_prices: [{ created: "desc" }, { id: "desc" }],
      price_low_to_high: [
        { subTotal: "asc" },
        { created: "desc" },
        { id: "desc" },
      ],
      price_high_to_low: [
        { subTotal: "desc" },
        { created: "desc" },
        { id: "desc" },
      ],
    }[appliedSort];

    // ── Where clauses ─────────────────────────────────────────
    const digiWhere = {
      userId,
      OR: [
        { paymentStatus: { in: ["paid", "success"] } },
        { orderType: "sell", paymentStatus: "pending" },
      ],
      ...digiExtra,
      ...(dateRange && { orderDate: dateRange }),
    };

    const amigoWhere = {
      userId,
      paymentStatus: 1,
      orderType: "buy_gold",
      ...(dateRange && { created: dateRange }),
    };

    // ── Fetch ─────────────────────────────────────────────────
    const [digiRows, digiCount, amigoRows, amigoCount] = await Promise.all([
      useDigi
        ? prisma.digigoldOrder.findMany({
          where: digiWhere,
          orderBy: DIGI_ORDER_BY,
          take: fetchN,
          include: {
            user: true,
            subscription: {
              select: {
                id: true,
                paidInstallments: true,
                totalInstallments: true,
                frequency: true,
                nextDueDate: true,
                status: true,
              },
            },
          },
        })
        : [],
      useDigi ? prisma.digigoldOrder.count({ where: digiWhere }) : 0,
      useAmigo
        ? prisma.amigoOrders.findMany({
          where: amigoWhere,
          orderBy: AMIGO_ORDER_BY,
          take: fetchN,
        })
        : [],
      useAmigo ? prisma.amigoOrders.count({ where: amigoWhere }) : 0,
    ]);

    // ── Merge both sources, sort, then take this page ─────────
    const merged = [
      ...digiRows.map((o) => ({
        src: "digi",
        o,
        ts: new Date(o.orderDate).getTime() || 0,
        amt: Number(o.amount || 0),
      })),
      ...amigoRows.map((o) => ({
        src: "amigo",
        o,
        ts: new Date(o.created).getTime() || 0,
        amt: Number(o.subTotal || 0),
      })),
    ].sort(SORTERS[appliedSort]);

    const pageRows = merged.slice(skip, skip + limit);
    const digiOrders = pageRows.filter((r) => r.src === "digi").map((r) => r.o);
    const amigoOrders = pageRows
      .filter((r) => r.src === "amigo")
      .map((r) => r.o);

    // ── Fetch order items for this page's amigo orders ────────
    const amigoOrderIds = amigoOrders.map((o) => String(o.id));

    const allOrderItems = amigoOrderIds.length
      ? await prisma.amigoOrderItems.findMany({
        where: { orderId: { in: amigoOrderIds } },
      })
      : [];

    // ── Fetch ICS Pro product details for non-redeem items ────
    const icsProductIds = [
      ...new Set(
        allOrderItems
          .filter(
            (item) =>
              item.productId &&
              !String(item.productId).startsWith("redeem") &&
              isNaN(Number(item.productId)) === false,
          )
          .map((item) => String(item.productId)),
      ),
    ];

    // Fetch product details from ICS Pro for each unique product
    const icsProductMap = {};
    await Promise.all(
      icsProductIds.map(async (pid) => {
        try {
          const res = await fetch(
            "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                apiKey: process.env.ICSPRO_API_KEY,
                product_id: pid,
              }),
            },
          );
          const data = await res.json();
          if (data?.text === "Success") {
            icsProductMap[pid] = data?.data?.product_detail;
          }
        } catch (e) {
          console.error(`Failed to fetch product ${pid}:`, e.message);
        }
      }),
    );

    // Group order items by orderId
    const itemsByOrderId = {};
    for (const item of allOrderItems) {
      if (!itemsByOrderId[item.orderId]) itemsByOrderId[item.orderId] = [];
      itemsByOrderId[item.orderId].push(item);
    }

    const totalCount = digiCount + amigoCount;
    const totalPages = Math.ceil(totalCount / limit);

    // ── Format date ───────────────────────────────────────────
    const formatDate = (dateVal) => {
      const d = new Date(dateVal);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      const hours = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      const h12 = hours % 12 || 12;
      return `${day}-${month}-${year} / ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
    };

    const digiFormatted = digiOrders.map((order) => {
      const isSilver = order.metalType.toLowerCase() === "silver";
      const isSip = order.orderType === "sip";

      const productImg = isSilver
        ? "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png"
        : "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";

      const productName = orderTitle(order.orderType, order.metalType);

      const billingCity = order.user?.city || "";
      const billingPin = order.user?.pincode || "";
      const billing =
        billingCity && billingPin ? `${billingCity},${billingPin}` : "";

      const paymentMethod = displayPaymentMethod(
        order.paymentType,
        order.gatewayName,
      );

      const orderStatus =
        order.paymentStatus === "paid" || order.paymentStatus === "success"
          ? "Completed"
          : order.orderType === "sell" && order.paymentStatus === "pending"
            ? "Pending Approval"
            : order.orderStatus
              ? order.orderStatus.charAt(0).toUpperCase() +
              order.orderStatus.slice(1)
              : "Pending";

      const sipProgress =
        isSip && order.sipInstallmentNo && order.sipTotalInstallments
          ? `${order.sipInstallmentNo}/${order.sipTotalInstallments}`
          : null;

      const sipNextDue =
        isSip && order.subscription?.nextDueDate
          ? new Date(order.subscription.nextDueDate).toISOString().split("T")[0]
          : null;

      return {
        order_details: {
          order_id: order.orderNo,
          created: formatDate(order.orderDate),
          metal_type: order.metalType,
          carat_type: order.caratType || "",
          gold: order.goldGrams?.toString() || "0",
          quantity: "1",
          price: order.amount.toString(),
          tax: order.gst?.toString() || "0",
          total: order.totalAmount?.toString() || order.amount.toString(),
          payment_type: paymentMethod,
          order_status: orderStatus,
          billing,
          order_type: order.orderType,
          order_title: productName,
          source: "digi",
          ...(isSip && {
            sip_installment: sipProgress,
            sip_next_due_date: sipNextDue,
            sip_frequency: order.sipFrequency,
            sip_subscription_id: order.sipSubscriptionDbId,
          }),
        },
        order_items: [
          {
            product_name: productName,
            productimg: productImg,
            gold: order.goldGrams.toString(),
            price: order.amount.toString(),
            quantity: "1",
            tax: order.gst?.toString() || "0",
            total: order.totalAmount?.toString() || order.amount.toString(),
            carat_type: order.caratType || "",
          },
        ],
      };
    });

    // ── Format amigo orders with real order items ─────────────
    const amigoFormatted = amigoOrders.map((order) => {
      const shippingAddr = (() => {
        try {
          const parsed = JSON.parse(order.shippingAddress || "{}");
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          return {};
        }
      })();

      const billing = [shippingAddr.city, shippingAddr.pincode]
        .filter(Boolean)
        .join(", ");

      // ── Get real order items ──────────────────────────────
      const items = itemsByOrderId[order.id] || [];

      const order_items = items.length
        ? items.map((item) => {
          const pid = String(item.productId || "");
          const isRedeem =
            pid.startsWith("redeem") ||
            pid === "0" ||
            item.data === "redeem_weight";
          const icsProduct = icsProductMap[pid];

          // Product name
          let productName = "Gold Product";
          if (isRedeem) {
            productName = `Redeem ${item.goldType || "GOLD"} by Weight`;
          } else if (icsProduct?.product_name) {
            productName = icsProduct.product_name;
          }

          // Product image
          let productImg =
            "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";
          if (!isRedeem && icsProduct?.pro_img) {
            productImg = icsProduct.pro_img;
          }

          return {
            product_id: pid,
            product_name: productName,
            productimg: productImg,
            gold: String(item.gold || "0"),
            gold_type: String(item.goldType || ""),
            price: String(item.price || "0"),
            quantity: String(item.quantity || "1"),
            tax: String(item.tax || "0"),
            total: String(item.total || "0"),
            is_redeem: isRedeem ? "1" : "0",
          };
        })
        : [
          {
            product_id: "",
            product_name: "Gold Product",
            productimg:
              "https://dhandigi.dhandigigold.com/api/uploads/Gold-Bar.png",
            gold: String(order.gold || "0"),
            gold_type: "",
            price: String(order.subTotal || "0"),
            quantity: "1",
            tax: String(order.tax || "0"),
            total: String(order.total || "0"),
            is_redeem: "0",
          },
        ];

      return {
        order_details: {
          order_id: order.orderNumber,
          created: formatDate(order.created),
          metal_type: order.metalType || "GOLD",
          carat_type: order.caratType || "",
          gold: String(order.gold || "0"),
          quantity: String(items.length || "1"), // ← real item count
          price: String(order.subTotal || "0"),
          tax: String(order.tax || "0"),
          total: String(order.total || "0"),
          payment_type:
            order.paymentGatewayType || order.paymentType || "online",
          order_status: order.orderStatus || "Pending",
          billing,
          order_type: "buy_gold",
          order_title: orderTitle("buy_gold", order.metalType),
          source: "amigo",
          delivery_method: order.deliveryMethod || "pickup",
          shipping_status: order.shippingStatus || "",
        },
        order_items,
      };
    });

    // ── Merge ─────────────────────────────────────────────────
    const digiFmt = new Map(digiOrders.map((o, i) => [o.id, digiFormatted[i]]));
    const amigoFmt = new Map(
      amigoOrders.map((o, i) => [o.id, amigoFormatted[i]]),
    );
    const ordersData = pageRows.map((r) =>
      r.src === "digi" ? digiFmt.get(r.o.id) : amigoFmt.get(r.o.id),
    );

    return res.status(200).json({
      text: "Success",
      message: "Order list fetched successfully",
      data: {
        lang_data: {
          sku: t("sku", lang),
          weight: t("weight", lang),
          quantity: t("quantity", lang),
          order: t("order", lang),
          delivery: t("delivery", lang),
          billing: t("billing", lang),
          payment_method: t("payment_method", lang),
          ordered: t("ordered", lang),
          order_total: t("order_total", lang),
          view_order: t("view_order", lang),
          no_orders_yet: t("no_orders_yet", lang),
        },
        orders_data: ordersData,

        filter_data: [
          {
            id: "savings",
            title: "Savings",
            selectionType: "multiple",
            options: [
              { label: "All", value: "all" },
              { label: "Instant Saving", value: "instant_saving" },
              { label: "Daily Saving", value: "daily_saving" },
              { label: "Weekly Saving", value: "weekly_saving" },
              { label: "Monthly Saving", value: "monthly_saving" },
            ],
          },
          {
            id: "sell_gold_silver",
            title: "Sell Gold & Silver",
            selectionType: "multiple",
            options: [
              { label: "All", value: "all" },
              { label: "Sell Gold", value: "sell_gold" },
              { label: "Sell Silver", value: "sell_silver" },
            ],
          },
          {
            id: "purchase",
            title: "Purchase",
            selectionType: "multiple",
            options: [{ label: "All", value: "all" }],
          },
        ],
        sort_by: {
          id: "sort_by",
          title: "Sort By",
          selectionType: "single",
          selectedValue: appliedSort,
          options: [
            { label: "All Prices", value: "all_prices" },
            { label: "Low to High", value: "price_low_to_high" },
            { label: "High to Low", value: "price_high_to_low" },
          ],
        },
        pagination: {
          total: totalCount,
          per_page: limit,
          current_page: page,
          total_pages: totalPages,
          has_next_page: page < totalPages,
        },
      },
    });
  } catch (err) {
    console.error("Order list error:", err);
    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch order list",
      error: err.message,
    });
  }
});

const isGiftCardOrder = (o) => {
  if (!o) return false;
  const type = String(o.orderType || "").toLowerCase();
  const gateway = String(o.paymentType || "").toLowerCase();
  return (
    type === "gift_card" ||
    type === "giftcard" ||
    o.isGiftCard === true ||
    o.isGiftCard === 1 ||
    Boolean(o.giftCardId) ||
    Boolean(o.giftCardCode) ||
    gateway === "gift_card"
  );
};
const GIFT_CARD_KEYS = ["gift_card", "total", "wallet_deduction", "amount_to_pay"];


const buildGiftCardSummary = (o) => {
  const total = Number(o.totalAmount || o.amount || 0);

  // CHANGE: use your real wallet-paid field here
  const walletPaid = Math.min(
    total,
    Number(o.walletAmount ?? o.walletDeduction ?? 0),
  );
  const toPay = Math.max(0, total - walletPaid);

  return [
    { key: "gift_card", name: "Gift Card", value: total.toFixed(2) },
    { key: "total", name: "Total", value: total.toFixed(2) },
    {
      key: "wallet_deduction",
      name: "Wallet Deduction",
      value: `-${walletPaid.toFixed(2)}`,
    },
    { key: "amount_to_pay", name: "Amount to Pay", value: toPay.toFixed(2) },
  ];
};

const buildShipmentTracking = (order) => {
  let details = {};
  try {
    details =
      typeof order.shipmentDetails === "string"
        ? JSON.parse(order.shipmentDetails || "{}")
        : order.shipmentDetails || {};
  } catch {
    details = {};
  }
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    details = {};
  }

  const docket = String(order.trackingId || details.docketNumber || "").trim();
  if (!docket) return null; // no shipment created yet

  const tracking = details.tracking || {};
  const cancelled = details.cancellation?.cancelled === true;

  return {
    provider: "Sequel Global",
    docket_number: docket,
    shipment_status: cancelled
      ? "SCANCELLED"
      : tracking.shipmentStatus || "SCREATED",
    shipment_status_label: cancelled
      ? "Cancelled"
      : tracking.shipmentStatusLabel || "Shipment Created",
    estimated_delivery: details.estimatedDelivery || "",
    last_updated: tracking.lastTrackedAt || "",
    history: (Array.isArray(tracking.trackingHistory)
      ? tracking.trackingHistory
      : []
    ).map((h) => ({
      description: h.description || "",
      location: h.location || "",
      date_time: h.date_time || "",
    })),
  };
};

router.post("/app-order-detail", async (req, res) => {
  try {
    const { order_id, user_id: bodyUserId, lang = "en" } = req.body;
    const user_id = bodyUserId || req.user?.id;

    if (!order_id) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "order_id is required",
      });
    }

    // ── Try digigoldOrder first ───────────────────────────────
    let order = null;
    let source = "digi";

    order = await prisma.digigoldOrder.findFirst({
      where: { orderNo: order_id },
      include: { user: true },
    });

    // ── Fallback to amigoOrders ───────────────────────────────
    if (!order) {
      const amigoOrder = await prisma.amigoOrders.findFirst({
        where: { orderNumber: order_id, userId: Number(user_id) },
      });

      if (amigoOrder) {
        source = "amigo";
        order = amigoOrder;
      }
    }

    if (!order) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Order not found" });
    }

    if (order.userId !== Number(user_id)) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Unauthorized" });
    }

    // ── Live rates ────────────────────────────────────────────
    let rates = {};
    try {
      const mcxRates = await getMcxRates();
      rates = {
        boardRateGold: mcxRates.gold["24K"],
        boardRateSilver: mcxRates.silver,
      };
    } catch (e) {
      console.warn("Rate fetch failed:", e.message);
    }

    const formatDate = (dateVal) => {
      const d = new Date(dateVal);
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      const hours = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, "0");
      const ampm = hours >= 12 ? "pm" : "am";
      const h12 = hours % 12 || 12;
      return `${day}-${month}-${year} / ${String(h12).padStart(2, "0")}:${mins} ${ampm}`;
    };

    const orderTitle = (orderType, metal) => {
      const m =
        String(metal || "gold").toLowerCase() === "silver" ? "Silver" : "Gold";
      const label =
        {
          save: "Quick savings",
          sip: "Sip savings",
          sell: "Sell order",
          buy_gold: "Purchase order",
        }[orderType] || "Order";
      return `${m} - ${label}`;
    };

    // ── Format digi order detail ──────────────────────────────
    if (source === "digi") {
      const productName = orderTitle(order.orderType, order.metalType);
      const productImg =
        order.metalType.toLowerCase() === "silver"
          ? "https://dhandigi.dhandigigold.com/api/uploads/silver-bars.png"
          : "https://dhandigi.dhandigigold.com/api/uploads/gold-bars.png";

      const paymentMethod =
        order.paymentType === "Admin-Order"
          ? "Admin-Order"
          : order.paymentType || order.gatewayName || "Upi";

      const orderStatus =
        order.paymentStatus === "paid" || order.paymentStatus === "success"
          ? "Completed"
          : order.orderType === "sell" && order.paymentStatus === "pending"
            ? "Pending Approval"
            : order.orderStatus
              ? order.orderStatus.charAt(0).toUpperCase() +
              order.orderStatus.slice(1)
              : "Pending";

      const billingCity = order.user?.city || "";
      const billingPin = order.user?.pincode || "";
      const billing =
        billingCity && billingPin ? `${billingCity},${billingPin}` : "";
      const isPaid = ["paid", "success"].includes(
        String(order.paymentStatus || "").toLowerCase(),
      );
      const hasInvoice = isPaid && ["save", "sip"].includes(order.orderType);
      let invoiceLink = "";
      if (hasInvoice) {
        try {
          invoiceLink = buildInvoiceUrl(order) || "";
        } catch (e) {
          console.error("Order detail: invoice url failed:", e.message);
        }
      }
      const subTotal = Number(order.amount);
      const totalGst = Number(order.gst || 0);
      const totalAmt = Number(order.totalAmount || order.amount);
      const gstPct =
        subTotal > 0 && totalGst > 0 ? (totalGst / subTotal) * 100 : 0;
      const halfPct = (gstPct / 2).toFixed(1);
      const cgst = (totalGst / 2).toFixed(2);
      const sgst = (totalGst / 2).toFixed(2);

      return res.status(200).json({
        text: "Success",
        message: "Order Detail fetched successfully",
        data: {
          details: {
            order_id: order.orderNo,
            created: formatDate(order.orderDate),
            metal_type: order.metalType,
            carat_type: order.caratType || "",
            gold: Number(order.goldGrams).toFixed(4),
            quantity: "1",
            price: subTotal.toFixed(2),
            tax: totalGst.toFixed(2),
            total: totalAmt.toFixed(2),
            payment_gateway_type: displayPaymentMethod(
              order.paymentGatewayType,
              order.paymentType,
            ),
            payment_type: displayPaymentMethod(
              order.paymentGatewayType,
              order.paymentType,
            ),
            order_status: orderStatus,
            buy_gold_payment_status:
              order.paymentStatus === "success" ? "Paid" : "Pending",
            save_gold_payment_status:
              order.paymentStatus === "success" ? "Paid" : "Pending",
            shipping_address: "",
            billing_address: billing,
            full_name: order.user?.name || "",
            useremail: order.user?.email || "",
            usermobile: order.user?.mobile || "",
            tracking_id: order.txnId || "",
            gateway_name: displayPaymentMethod(
              order.paymentGatewayType,
              order.paymentType,
            ),
            plan_id: order.planId ? String(order.planId) : "0",
            plan_name: order.planName || null,
            product_name: productName,
            productimg: productImg,
            source: "digi",
            transaction_status: [
              {
                step: "Payment",
                status:
                  order.paymentStatus === "paid" ||
                    order.paymentStatus === "success"
                    ? 1
                    : 0,
                date: formatDate(order.orderDate),
              },
              {
                step: "Gold Order",
                status:
                  order.paymentStatus === "paid" ||
                    order.paymentStatus === "success"
                    ? 1
                    : 0,
                date: formatDate(order.orderDate),
              },
              {
                step: "Gold Purchase",
                status:
                  order.paymentStatus === "paid" ||
                    order.paymentStatus === "success"
                    ? 1
                    : 0,
                date: formatDate(order.orderDate),
              },
            ],
            metal_rates: JSON.stringify({
              current_24k_gold_rate: String(rates?.boardRateGold || ""),
              current_silver_rate: String(rates?.boardRateSilver || ""),
            }),
          },
          items: [
            {
              product_name: productName,
              productimg: productImg,
              gold: Number(order.goldGrams).toFixed(4),
              price: subTotal.toFixed(2),
              quantity: "1",
              amount: subTotal.toFixed(2),
              tax: totalGst.toFixed(2),
              total: totalAmt.toFixed(2),
            },
          ],
          summary: isGiftCardOrder(order)
            ? buildGiftCardSummary(order)
            : [
              {
                key: "sub_total",
                name: t("sub_total", lang),
                value: subTotal.toFixed(2),
              },
              ...(totalGst > 0
                ? [
                  {
                    key: "cgst",
                    name: `${t("cgst", lang)}(${halfPct}%)`,
                    value: cgst,
                  },
                  {
                    key: "sgst",
                    name: `${t("sgst", lang)}(${halfPct}%)`,
                    value: sgst,
                  },
                ]
                : []),
              {
                key: "grand_total",
                name: t("grand_total", lang),
                value: totalAmt.toFixed(2),
              },
            ],
          payment_history: [],
          show_invoice: invoiceLink ? "1" : "0", // ← CHANGE (was "0")
          invoice_link: invoiceLink, // ← CHANGE (was "")
        },
      });
    }

    // ── Format amigo order detail (buy_gold) ──────────────────
    const shippingAddr = (() => {
      try {
        return JSON.parse(order.shippingAddress || "{}");
      } catch {
        return {};
      }
    })();
    const billingAddr = (() => {
      try {
        return JSON.parse(order.billingAddress || "{}");
      } catch {
        return {};
      }
    })();
    const summaryArr = (() => {
      try {
        return JSON.parse(order.summary || "[]");
      } catch {
        return [];
      }
    })();

    const subTotal = Number(order.subTotal || 0);
    const totalAmt = Number(order.total || 0);
    const taxAmt = Number(order.tax || 0);
    const halfPct = "1.5";
    const cgst = (taxAmt / 2).toFixed(2);
    const sgst = (taxAmt / 2).toFixed(2);
    const orderStatus =
      order.paymentStatus == 1 ? "Completed" : order.orderStatus || "Pending";

    // ⬇ paste the gift card block here, inside the route
    const GIFT_CARD_KEYS = [
      "gift_card",
      "total",
      "wallet_deduction",
      "amount_to_pay",
    ];

    const mappedSummary = summaryArr
      .filter((s) => s && s.name)
      .map((s) => ({
        key: s.key || s.name.toLowerCase().replace(/ /g, "_"),
        name: s.name,
        value: s.value,
      }));

    const isGiftCard = mappedSummary.some(
      (s) => s.key === "gift_card" && Number(s.value) > 0,
    );

    const finalSummary = isGiftCard
      ? mappedSummary.filter((s) => GIFT_CARD_KEYS.includes(s.key))
      : mappedSummary;

    const productName = isGiftCard ? "Gift Card" : "Gold Product";

    return res.status(200).json({
      text: "Success",
      message: "Order Detail fetched successfully",
      data: {
        details: {
          order_id: order.orderNumber,
          created: formatDate(order.created),
          metal_type: order.metalType || "GOLD",
          carat_type: order.caratType || "",
          gold: String(order.gold || "0"),
          quantity: String(order.quantity || "1"),
          price: String(subTotal),
          tax: String(taxAmt),
          total: String(totalAmt),
          payment_gateway_type: displayPaymentMethod(
            order.paymentGatewayType,
            order.paymentType,
          ),
          payment_type: displayPaymentMethod(
            order.paymentGatewayType,
            order.paymentType,
          ),
          order_status: orderStatus,
          buy_gold_payment_status: order.buyGoldPaymentStatus || "Pending",
          save_gold_payment_status: "—",
          shipping_address: JSON.stringify(shippingAddr),
          billing_address: JSON.stringify(billingAddr),
          full_name: shippingAddr.name || "",
          useremail: "",
          usermobile: shippingAddr.phone || "",
          tracking_id: order.paymentOrderId || "",
          gateway_name: displayPaymentMethod(
            order.paymentGatewayType,
            order.paymentType,
          ),
          plan_id: "0",
          plan_name: null,
          product_name: "Gold Product",
          productimg: "https://dhandigi.dhandigigold.com/api/uploads/Gold-Bar.png",
          source: "amigo",
          transaction_status: [
            {
              step: "Payment",
              status: order.paymentStatus == 1 ? 1 : 0,
              date: formatDate(order.created),
            },
            {
              step: "Gold Order",
              status: order.orderStatus === "completed" ? 1 : 0,
              date: formatDate(order.created),
            },
            {
              step: "Gold Purchase",
              status:
                order.shippingStatus === "delivered" ||
                  order.orderStatus === "completed"
                  ? 1
                  : 0,
              date: formatDate(order.created),
            },
          ],
          delivery_method: order.deliveryMethod || "pickup",
          shipping_status: order.shippingStatus || "",
          coupon_code: order.couponCode || "",
          notes: order.notes || "",
          metal_rates: JSON.stringify({
            current_24k_gold_rate: String(rates?.boardRateGold || ""),
            current_silver_rate: String(rates?.boardRateSilver || ""),
          }),
        },
        items: [
          {
            product_name: "Gold Product",
            productimg:
              "https://dhandigi.dhandigigold.com/api/uploads/Gold-Bar.png",
            gold: String(order.gold || "0"),
            price: String(subTotal),
            quantity: String(order.quantity || "1"),
            amount: String(subTotal),
            tax: String(taxAmt),
            total: String(totalAmt),
            carat_type: "",
          },
        ],
        summary: finalSummary.length
          ? finalSummary
          : [
            {
              key: "sub_total",
              name: t("sub_total", lang),
              value: String(subTotal),
            },
            {
              key: "cgst",
              name: `${t("cgst", lang)}(${halfPct}%)`,
              value: cgst,
            },
            {
              key: "sgst",
              name: `${t("sgst", lang)}(${halfPct}%)`,
              value: sgst,
            },
            {
              key: "grand_total",
              name: t("grand_total", lang),
              value: String(totalAmt),
            },
          ],
        shipment_tracking: buildShipmentTracking(order),
        payment_history: [],
        show_invoice: "0",
        invoice_link: "",
      },
    });
  } catch (err) {
    console.error("Order detail error:", err);
    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch order detail",
      error: err.message,
    });
  }
});

router.post("/app-chit-data", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    // ── Plan filters (All / Cash / Weight + Scheme dropdown) ──
    const typeFilter = String(req.body.plan_type || "all").trim().toLowerCase();
    const schemeFilter = String(req.body.scheme || "all").trim().toLowerCase();

    // ── Validate User ID ──────────────────────────────────────
    if (!user_id) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Invalid user ID",
        maintenance: false,
      });
    }

    // ── Parallel DB Fetch ─────────────────────────────────────
    const [user, districts, chitPlans, subadmins] = await Promise.all([
      // User + all relations
      prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: {
          id: true,
          status: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          whatsappNumber: true,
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
              district: true,
              division: true,
              state: true,
              country: true,
              postalCode: true,
            },
          },
          kyc: {
            select: {
              aadharNumberFrontPhoto: true,
              aadharNumberBackPhoto: true,
              panNumberFrontPhoto: true,
              panNumberBackPhoto: true,
            },
          },
          bank: {
            select: {
              bankAcountHolderName: true,
              bankName: true,
              bankIfscCode: true,
              bankBranch: true,
              bankAccountNumber: true,
              bankUpiId: true,
            },
          },
          nominee: {
            select: {
              nomineeName: true,
              nomineeGender: true,
              nomineeRelationship: true,
              nomineeMobileNumber: true,
              nomineeEmail: true,
              nomineePhoto: true,
              nomineeAadharCardFront: true,
              nomineeAadharCardBack: true,
              nomineePanCardFront: true,
              nomineePanCardBack: true,
              nomineeBankAcountHolderName: true,
              nomineeBankName: true,
              nomineeBankIfscCode: true,
              nomineeBankAccountNumber: true,
              nomineeBankUpiId: true,
              nomineeAddress: true,
              nomineeDistrict: true,
              nomineeState: true,
              nomineeCountry: true,
              nomineeDivision: true,
              nomineePostalCode: true,
              nomineeLocality: true,
              nomineeCity: true,
            },
          },
          billingAddress: {
            select: {
              billAddFullName: true,
              billAddCompanyName: true,
              billAddStreetAddress: true,
              billAddDistrict: true,
              billAddDivision: true,
              billAddLocality: true,
              billAddCity: true,
              billAddState: true,
              billAddCountry: true,
              billAddPostalCode: true,
            },
          },
        },
      }),

      // Districts
      prisma.amigoDistrict.findMany({
        where: { status: "Active" },
        orderBy: { id: "asc" },
        select: {
          id: true,
          stateId: true,
          districtCode: true,
          name: true,
          seourl: true,
          status: true,
          featured: true,
          dateAdded: true,
        },
      }),

      // Chit Plans (all columns, so type / scheme can be read)
      prisma.amigoChitPlan.findMany({
        where: { status: 0 },
        orderBy: { id: "asc" },
      }),

      // Salespersons from subadmin
      prisma.amigoSubadmin.findMany({
        where: { status: "1" },
        orderBy: { id: "asc" },
        select: {
          id: true,
          name: true,
        },
      }),
    ]);

    // ── Validate User ─────────────────────────────────────────
    if (!user) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User not found",
        maintenance: false,
      });
    }

    if (String(user.status) !== "1") {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Account is disabled",
        maintenance: false,
      });
    }

    const addr = user.address;
    const profile = user.profile;
    const kyc = user.kyc;
    const bank = user.bank;
    const nominee = user.nominee;
    const billing = user.billingAddress;

    // ── Gold Rate ─────────────────────────────────────────────
    let goldRate = "";
    try {
      goldRate = String((await getMcxRates()).gold["24K"] || "");
    } catch (e) {
      console.warn("Rate fetch failed:", e.message);
    }

    // ── Images (folder comes from Image Prefix Management) ───
    const media = (_type, file) => (file ? getImageUrl(file) : "");

    // ── District Data ─────────────────────────────────────────
    const districtData = districts.map((d) => ({
      id: String(d.id),
      state_id: String(d.stateId || ""),
      district_code: String(d.districtCode || ""),
      name: d.name || "",
      seourl: d.seourl || "",
      status: d.status || "",
      featured: String(d.featured || "0"),
      description: "",
      dateAdded: d.dateAdded
        ? new Date(d.dateAdded).toISOString().replace("T", " ").substring(0, 19)
        : "",
    }));

    // ── Plan Data + Filters ───────────────────────────────────
    // Change these two lines to your real AmigoChitPlan column names
    const typeOf = (p) => String(p.planType ?? p.type ?? "").toLowerCase();
    const schemeOf = (p) =>
      String(p.schemeName ?? p.scheme ?? p.planName ?? "").trim();

    const allPlans = chitPlans.map((p) => ({
      id: String(p.id),
      name: p.planName || "",
      content: p.description || p.benefits || "",
      plan_type: typeOf(p).includes("weight")
        ? "weight"
        : /cash|amount/.test(typeOf(p))
          ? "cash"
          : "",
      scheme: schemeOf(p),
    }));

    const planData = allPlans.filter(
      (p) =>
        (typeFilter === "all" || p.plan_type === typeFilter) &&
        (schemeFilter === "all" || p.scheme.toLowerCase() === schemeFilter),
    );

    const schemeList = [
      "all",
      ...new Set(allPlans.map((p) => p.scheme).filter(Boolean)),
    ];

    // ── Salesperson List ──────────────────────────────────────
    const salespersonList = [
      { key: "0", label: "Self" },
      ...subadmins.map((s) => ({
        key: String(s.id),
        label: String(s.name || ""),
      })),
    ];

    // ── Customer Data ─────────────────────────────────────────
    const customerData = {
      full_name: user.fullName || "",
      email: user.email || "",
      thumbnail: media("profile", user.profilePicture) || "",
      address: addr?.address || "",
      locality: addr?.locality || "",
      city: addr?.city || "",
      district: addr?.district || "",
      division: addr?.division || "",
      state: addr?.state || "",
      country: addr?.country || "",
      postal_code: String(addr?.postalCode || ""),
      phone_number: user.phoneNumber || "",
      whatsapp_number: user.whatsappNumber || "",
      birthday: (() => {
        const raw = profile?.birthday;
        if (!raw) return "";
        const d = new Date(raw);
        if (isNaN(d.getTime())) return raw;
        return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
      })(),
      gender: profile?.gender || "",

      // KYC
      aadhar_number_front_photo: media("kyc", kyc?.aadharNumberFrontPhoto) || "",
      aadhar_number_back_photo: media("kyc", kyc?.aadharNumberBackPhoto) || "",
      pan_number_front_photo: media("kyc", kyc?.panNumberFrontPhoto) || "",
      pan_number_back_photo: media("kyc", kyc?.panNumberBackPhoto) || "",

      // Bank
      bank_acount_holder_name: bank?.bankAcountHolderName || "",
      bank_name: bank?.bankName || "",
      bank_ifsc_code: bank?.bankIfscCode || "",
      bank_branch: bank?.bankBranch || "",
      bank_account_number: bank?.bankAccountNumber || "",
      bank_upi_id: bank?.bankUpiId || "",

      // Nominee
      nominee_name: nominee?.nomineeName || "",
      nominee_gender: nominee?.nomineeGender || "",
      nominee_relationship: nominee?.nomineeRelationship || "",
      nominee_mobile_number: nominee?.nomineeMobileNumber || "",
      nominee_email: nominee?.nomineeEmail || "",
      nominee_bank_acount_holder_name:
        nominee?.nomineeBankAcountHolderName || "",
      nominee_bank_name: nominee?.nomineeBankName || "",
      nominee_bank_ifsc_code: nominee?.nomineeBankIfscCode || "",
      nominee_bank_account_number: nominee?.nomineeBankAccountNumber || "",
      nominee_bank_upi_id: nominee?.nomineeBankUpiId || "",
      nominee_address: nominee?.nomineeAddress || "",
      nominee_district: nominee?.nomineeDistrict || "",
      nominee_state: nominee?.nomineeState || "",
      nominee_country: nominee?.nomineeCountry || "",
      nominee_division: nominee?.nomineeDivision || "",
      nominee_postal_code: nominee?.nomineePostalCode || "",
      nominee_locality: nominee?.nomineeLocality || "",
      nominee_city: nominee?.nomineeCity || "",
      nominee_photo: media("nominee", nominee?.nomineePhoto) || "",
      nominee_aadhar_card_front: media("nominee", nominee?.nomineeAadharCardFront) || "",
      nominee_aadhar_card_back: media("nominee", nominee?.nomineeAadharCardBack) || "",
      nominee_pan_card_front: media("nominee", nominee?.nomineePanCardFront) || "",
      nominee_pan_card_back: media("nominee", nominee?.nomineePanCardBack) || "",

      // Billing
      bill_add_full_name: billing?.billAddFullName || "",
      bill_add_company_name: billing?.billAddCompanyName || "",
      bill_add_street_address: billing?.billAddStreetAddress || "",
      bill_add_district: billing?.billAddDistrict || "",
      bill_add_division: billing?.billAddDivision || "",
      bill_add_locality: billing?.billAddLocality || "",
      bill_add_city: billing?.billAddCity || "",
      bill_add_state: billing?.billAddState || "",
      bill_add_country: billing?.billAddCountry || "",
      bill_add_postal_code: billing?.billAddPostalCode || "",
    };

    // ── Summary ───────────────────────────────────────────────
    const summary = [
      { key: "plan_name", name: t("plan_name", lang), value: null },
      { key: "plan_type", name: "Plan Type", value: " " },
      { key: "duration", name: t("duration", lang), value: " " },
      { key: "amont", name: "Amount", value: null },
    ];

    // ── Lang Data ─────────────────────────────────────────────
    const langData = {
      customer_registration_form: t("customer_registration_form", lang),
      customer_form: t("customer_form", lang),
      full_name: t("full_name", lang),
      guardian_name: t("guardian_name", lang),
      mobile_number: t("mobile_number", lang),
      whatsapp_number: t("whatsapp_number", lang),
      email: t("email", lang),
      gender: t("gender", lang),
      date_of_birth: t("date_of_birth", lang),
      pincode: t("pincode", lang),
      state: t("state", lang),
      city: t("city", lang),
      district: t("district", lang),
      circle: t("circle", lang),
      area: t("area", lang),
      division: t("division", lang),
      postal_code: t("postal_code", lang),
      address_1: t("address_1", lang),
      address_2: t("address_2", lang),
      landmark: t("landmark", lang),
      customer_photo: t("customer_photo", lang),
      id_proof_photo: t("id_proof_photo", lang),
      id_proof_photo_front: t("id_proof_photo_front", lang),
      id_proof_photo_back: t("id_proof_photo_back", lang),
      aadhar_card: t("aadhar_card", lang),
      pan_card: t("pan_card", lang),
      next: t("next", lang),
      nominee_registration_form: t("nominee_registration_form", lang),
      nominee_form: t("nominee_form", lang),
      nominee_name: t("nominee_name", lang),
      relationship: t("relationship", lang),
      nominee_photo: t("nominee_photo", lang),
      plan: t("plan", lang),
      select_your_plan: t("select_your_plan", lang),
      daily_gold_plan: t("daily_gold_plan", lang),
      weekly_gold_plan: t("weekly_gold_plan", lang),
      monthly_gold_plan: t("monthly_gold_plan", lang),
      duration: t("duration", lang),
      "payable_(in_months)": t("payable_in_months", lang),
      payment_mode: t("payment_mode", lang),
      customer_details: t("customer_details", lang),
      customer_name: t("customer_name", lang),
      customer_id: t("customer_id", lang),
      customer_address: t("customer_address", lang),
      plan_summary: t("plan_summary", lang),
      plan_name: t("plan_name", lang),
      daily_due: t("daily_due", lang),
      due_count: t("due_count", lang),
      total_payable: t("total_payable", lang),
      terms_and_conditions: t("terms_and_conditions", lang),
      upi_details: t("upi_details", lang),
      upload_screenshot: t("upload_screenshot", lang),
      your_payment_screenshot: t("your_payment_screenshot", lang),
      add_transaction_id: t("add_transaction_id", lang),
      payment_transaction_id: t("payment_transaction_id", lang),
      male: t("male", lang),
      female: t("female", lang),
      others: t("others", lang),
      name_required: t("name_required", lang),
      whatsapp_required: t("whatsapp_required", lang),
      gender_required: t("gender_required", lang),
      pincode_required: t("pincode_required", lang),
      city_required: t("city_required", lang),
      dob_required: t("dob_required", lang),
      address_required: t("address_required", lang),
      photo_required: t("photo_required", lang),
      aadhaar_front_required: t("aadhaar_front_required", lang),
      aadhaar_back_required: t("aadhaar_back_required", lang),
      pan_front_required: t("pan_front_required", lang),
      pan_back_required: t("pan_back_required", lang),
      plan_required: t("plan_required", lang),
      payment_mode_required: t("payment_mode_required", lang),
      terms_agreement_required: t("terms_agreement_required", lang),
      customer_photo_required: t("customer_photo_required", lang),
      aadhaar_card_required: t("aadhaar_card_required", lang),
      pan_card_required: t("pan_card_required", lang),
      payment_screenshot_required: t("payment_screenshot_required", lang),
      id_proof_front_required: t("id_proof_front_required", lang),
      id_proof_back_required: t("id_proof_back_required", lang),
      id_type_required: t("id_type_required", lang),
      join: t("join", lang),
      joined: t("joined", lang),
      close: t("close", lang),
      change: t("change", lang),
      online: t("online", lang),
      cash: t("cash", lang),
      number_validated_required: t("number_validated_required", lang),
      back: t("back", lang),
      submit: t("submit", lang),
      download_receipt: t("download_receipt", lang),
      click_here_more_details: t("click_here_more_details", lang),
      leave_customer_form: t("leave_customer_form", lang),
      yes: t("yes", lang),
      no: t("no", lang),
      weekly_due: t("weekly_due", lang),
      monthly_due: t("monthly_due", lang),
      gift: t("gift", lang),
      account_details: t("account_details", lang),
      do_you_want_gift: t("do_you_want_gift", lang),
      choose_gift: t("choose_gift", lang),
      upload_proof: t("upload_proof", lang),
      skip: t("skip", lang),
    };

    // ── Response ──────────────────────────────────────────────
    return res.status(200).json({
      text: "Customer Data Fetched Successfully",
      data: {
        district_data: districtData,
        plan_data: planData,
        plan_count: planData.length,
        plan_type_filters: ["all", "cash", "weight"],
        scheme_filters: schemeList,
        payment_modes: ["Online", "Cash"],
        gold_rate: goldRate,
        customer_data: customerData,
        salespersonList: salespersonList,
        summary: summary,
        content: "Your targeted amount is ",
        target: "",
        lang_data: langData,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("Quick Chit Data Error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

const toId = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
router.post("/app-plan-list", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id } = req.body;

    // ── Validate User ─────────────────────────────────────────
    if (!user_id) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "User ID is required" });
    }
    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Invalid user ID" });
    }
    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res
        .status(200)
        .json({ status: true, success: false, message: "User not found" });
    }
    if (String(user.status) !== "1") {
      return res
        .status(200)
        .json({ status: true, success: false, message: "Account is disabled" });
    }

    // ── Parallel Fetch ────────────────────────────────────────
    const [plans, purities, ratesRaw] = await Promise.all([
      prisma.plan.findMany({
        where: {
          status: "published",
          planType: { not: "standard" },
        },
        orderBy: { id: "asc" },
        select: {
          id: true,
          metalType: true,
          planType: true,
          planName: true,
          subscriptionPeriodValue: true,
          subscriptionPeriodUnit: true,
          sipFrequency: true, // ← ADD
          amountFrom: true,
          amountTo: true,
          quickAmounts: true,
          popularAmounts: true, // ← ADD
          purities: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      // purityType table — needed to look up purityValue for price calc
      prisma.purityType.findMany({
        where: { status: "active" },
        orderBy: { sortOrder: "asc" },
      }),

      getMcxRates().catch(() => null),
    ]);

    // ── Rates ─────────────────────────────────────────────────
    const rates = {
      boardRateGold: Number(ratesRaw?.gold?.["24K"] || 0),
      boardRateSilver: Number(ratesRaw?.silver || 0),
    };

    // ── Format Plan ───────────────────────────────────────────
    const formatPlan = (plan) => {
      const metalType = String(plan.metalType || "").toLowerCase();
      const planMetals = buildPlanMetals(plan, purities, rates); // ← from plan.purities

      return {
        id: String(plan.id),
        plan_name: String(plan.planName || ""),
        plan_type: String(plan.planType || "subscription"),
        sub_interval: String(plan.subscriptionPeriodValue || "1"),
        subscription_period: String(plan.subscriptionPeriodValue || "1"),
        sip_frequency: String(plan.sipFrequency || "month"), // ← ADD
        currency: "₹",
        plan_amount_from: String(plan.amountFrom || "0"),
        plan_amount_to: String(plan.amountTo || "0"),
        quick_amount: Array.isArray(plan.quickAmounts)
          ? plan.quickAmounts.join(",")
          : String(plan.quickAmounts || ""),
        popular: Array.isArray(plan.popularAmounts) // ← ADD
          ? plan.popularAmounts.map(String).join(",")
          : String(plan.popularAmounts || ""),
        plan_gold_from: "0",
        plan_gold_to: "100",
        quick_gold: "",
        quick_silver: null,
        status: plan.status === "published" ? "1" : "0",
        created: plan.createdAt
          ? new Date(plan.createdAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        modified: plan.updatedAt
          ? new Date(plan.updatedAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        payment_plan_id: "",
        subscription_plan: "0",
        metal_type: String(plan.metalType || ""),
        // Only attach the relevant metals key
        ...(metalType === "gold" ? { gold_metals: planMetals } : {}),
        ...(metalType === "silver" ? { silver_metals: planMetals } : {}),
      };
    };

    // ── Split Gold / Silver ───────────────────────────────────
    const goldPlanData = plans
      .filter((p) => String(p.metalType).toLowerCase() === "gold")
      .map(formatPlan);
    const silverPlanData = plans
      .filter((p) => String(p.metalType).toLowerCase() === "silver")
      .map(formatPlan);

    return res.status(200).json({
      text: "Success",
      message: "Plan list fetched successfully",
      data: {
        gold_plan_data: goldPlanData,
        silver_plan_data: silverPlanData,
      },
      maintenance: false,
    });
  } catch (err) {
    console.error("Plan list error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/app-plans-section", requireAppUserAuth, async (req, res) => {
  try {
    const language = normalizeLang(req.body?.lang || req.body?.language);
    const userId = toId(req.body?.user_id) || toId(req.user?.id) || null; // adjust to how your auth middleware stores the user
    const now = new Date();

    // Rename these if your Plan columns are called something else
    const W = { from: "weightFrom", to: "weightTo", quick: "quickWeights" };

    const dt = (d) =>
      d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";
    const list = (v) =>
      Array.isArray(v) ? v.map(String).join(",") : String(v ?? "");
    const img = (v) =>
      !v
        ? ""
        : String(v).startsWith("http")
          ? v
          : `https://dhandigi.dhandigigold.com/api/uploads/${v}`;

    const rupee = (n) =>
      `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    const parseDate = (s) => {
      if (!s) return null;
      const d = new Date(s);
      return isNaN(d) ? null : d;
    };
    const fmtDate = (d) => {
      const dt2 = parseDate(d);
      return dt2
        ? dt2
          .toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })
          .split("/")
          .join("-")
        : "";
    };

    /* ------------------------------------------------------------
     * Plans
     * ---------------------------------------------------------- */
    const plans = await prisma.plan.findMany({
      where: { status: "published" },
      orderBy: { id: "asc" },
    });

    const card = (p) => ({
      id: String(p.id),
      plan_name: String(p.planName || ""),
      plan_type: String(p.planType || "subscription"),
      sub_interval: "1",
      subscription_period: String(p.subscriptionPeriodValue || "1"),
      currency: "₹",
      plan_amount_from: String(p.amountFrom ?? "0"),
      plan_amount_to: String(p.amountTo ?? "0"),
      quick_amount: list(p.quickAmounts),
      popular: list(p.popularAmounts),
      plan_gold_from: String(p[W.from] ?? "0"),
      plan_gold_to: String(p[W.to] ?? "0"),
      quick_gold: list(p[W.quick]),
      quick_silver: null,
      status: String(p.status || "published"),
      created: dt(p.createdAt),
      modified: dt(p.updatedAt),
      payment_plan_id: "",
      subscription_plan: "0",
      metal_type: String(p.metalType || ""),
      image: img(p.image),
      badge_text: String(p.badgeText || ""),
    });

    const isStandard = (p) =>
      String(p.planType || "").toLowerCase() === "standard";

    /* ------------------------------------------------------------
     * Best offer (Save Gold offers only)
     * ---------------------------------------------------------- */
    // Percentage rewards are converted to rupees using the offer's min amount,
    // or this amount when there is no minimum, so all offers can be compared
    const REF_AMOUNT = 1000;

    const rewardValue = ({ amountType, amount, cap, minAmount }) => {
      const amt = Number(amount) || 0;
      if (String(amountType || "").toUpperCase() === "PERCENTAGE") {
        let v = ((Number(minAmount) || REF_AMOUNT) * amt) / 100;
        if (cap && Number(cap) > 0) v = Math.min(v, Number(cap));
        return v;
      }
      return amt;
    };

    const candidates = [];
    const addCandidate = (o) => {
      if (o.value > 0) candidates.push(o);
    };

    const [
      bonusSettings,
      userCoupons,
      scratchCards,
      lockedRewards,
      activeBanner,
    ] = await Promise.all([
      prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where: { status: { in: ["1", "active", "Active", "published"] } },
      }),
      userId
        ? prisma.amigoUserCoupon
          .findMany({ where: { userId, status: "ISSUED" } })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),
      userId
        ? prisma.amigoUserScratchCard.findMany({
          where: { userId, status: "SCRATCHED", expiresAt: { gt: now } },
        })
        : Promise.resolve([]),
      userId
        ? prisma.amigoLockedReward
          .findMany({ where: { userId, status: "LOCKED" } })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),
      // ← ADD: live or upcoming published contest, soonest start first
      prisma.amigoContest.findFirst({
        where: { status: "published", endDate: { gt: now } },
        orderBy: { startDate: "asc" },
      }),
    ]);

    // Bonus settings referenced by won coupons
    const wonBonusIds = [
      ...new Set(userCoupons.map((c) => c.bonusSettingId).filter(Boolean)),
    ];
    const wonBonusMap = new Map(
      (wonBonusIds.length
        ? await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: { id: { in: wonBonusIds } },
        })
        : []
      ).map((b) => [b.id, b]),
    );

    // Spin boxes behind won coupons / locked rewards: keep only DIGIGOLD ones (not ECOMMERCE)
    const slotIds = [
      ...new Set(
        [...userCoupons, ...lockedRewards]
          .filter((r) => r.source === "spin" && r.sourceId)
          .map((r) => r.sourceId),
      ),
    ];
    const slotMap = new Map(
      (slotIds.length
        ? await prisma.amigoSpinSlot.findMany({
          where: { id: { in: slotIds } },
        })
        : []
      ).map((s) => [s.id, s]),
    );
    const isSaveGoldSpin = (sourceId) =>
      slotMap.get(sourceId)?.offerType !== "ECOMMERCE";

    // 1. Public bonus offers
    for (const b of bonusSettings) {
      const from = parseDate(b.fromDate);
      const to = parseDate(b.toDate);
      if (from && from > now) continue;
      if (to) {
        to.setHours(23, 59, 59, 999);
        if (to < now) continue;
      }
      const minAmount = Number(b.minimumOrderAmount) || null;
      addCandidate({
        id: `bonus-${b.id}`,
        source: "bonus",
        code: b.label || `BONUS${b.id}`,
        description:
          b.description ||
          `Get extra worth ${rupee(b.bonusAmount)}${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: to,
        value: Number(b.bonusAmount) || 0,
      });
    }

    // 2. Won spin coupons
    for (const uc of userCoupons) {
      if (!isSaveGoldSpin(uc.sourceId)) continue;
      const snap = uc.snapshot || {};
      const b = wonBonusMap.get(uc.bonusSettingId);
      const minAmount =
        Number(snap.minimumOrderAmount ?? b?.minimumOrderAmount) || null;
      const bonusAmt = Number(snap.bonusAmount ?? b?.bonusAmount) || 0;
      addCandidate({
        id: `won-coupon-${uc.id}`,
        source: "spin_coupon",
        code: snap.code || snap.label || b?.label || `WIN${uc.id}`,
        description:
          snap.description ||
          b?.description ||
          `Get extra gold worth ${rupee(bonusAmt)}${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: uc.expiresAt,
        value: bonusAmt,
      });
    }

    // 3. Scratched cards (shop-only cards are skipped)
    for (const sc of scratchCards) {
      const s = sc.snapshot || {};
      const sType = String(s.scratchType || "OFFERS").toUpperCase();
      if (sType === "PURCHASE_ORDER") continue;
      const minAmount =
        String(s.checkoutMethod).toUpperCase() === "AFTER_MIN_AMOUNT"
          ? Number(s.minAmount) || null
          : null;
      addCandidate({
        id: `scratch-${sc.id}`,
        source: "scratch_card",
        code: s.code || s.name || `SCRATCH${sc.id}`,
        description:
          s.description ||
          `Get ${String(s.amountType).toUpperCase() === "PERCENTAGE"
            ? `${Number(s.amount)}%`
            : rupee(s.amount)
          }${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: sc.expiresAt,
        value: rewardValue({
          amountType: s.amountType,
          amount: s.amount,
          cap: s.maxAmountCap,
          minAmount,
        }),
      });
    }

    // 4. Locked rewards
    for (const lr of lockedRewards) {
      if (!isSaveGoldSpin(lr.sourceId)) continue;
      const minAmount = Number(lr.minAmount) || null;
      addCandidate({
        id: `locked-${lr.id}`,
        source: "locked_reward",
        code: `REWARD${lr.id}`,
        description: `Pay a minimum of ${rupee(minAmount)} to unlock ${String(lr.amountType).toUpperCase() === "PERCENTAGE"
          ? `${Number(lr.amount)}%`
          : rupee(lr.amount)
          } reward.`,
        minAmount,
        expiresAt: lr.expiresAt,
        value: rewardValue({
          amountType: lr.amountType,
          amount: lr.amount,
          cap: lr.maxAmountCap,
          minAmount,
        }),
      });
    }

    // Highest value wins; on a tie, the one expiring sooner (no expiry last)
    candidates.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      const ae = a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity;
      const be = b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity;
      return ae - be;
    });

    const top = candidates[0];
    const bestOffer = top
      ? {
        id: top.id,
        source: top.source,
        code: top.code,
        description: top.description,
        reward_value: Math.round(top.value * 100) / 100,
        min_amount: top.minAmount,
        expires_at: top.expiresAt
          ? new Date(top.expiresAt).toISOString()
          : "",
        expiry_date: fmtDate(top.expiresAt),
        days_left: top.expiresAt
          ? Math.max(0, Math.ceil((new Date(top.expiresAt) - now) / 86400000))
          : null,
      }
      : null;

    const contestBanner = activeBanner
      ? {
        id: String(activeBanner.id),
        title: activeBanner.title,
        banner_image: img(activeBanner.bannerImage),
        navigation: activeBanner.navigation || null, // ✅ already there
      }
      : null;

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Plans fetched successfully",
      maintenance: false,
      data: {
        plans: {
          standard: plans.filter(isStandard).map(card),
          subscription: plans.filter((p) => !isStandard(p)).map(card),
        },
        best_offer: bestOffer,
        banner_image_url: activeBanner ? img(activeBanner.bannerImage) : null,
        banner_navigation: activeBanner
          ? activeBanner.navigation || null
          : null,
      },
    });
  } catch (err) {
    console.error("Plans section error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/app-plans-section", requireAppUserAuth, async (req, res) => {
  try {
    const language = normalizeLang(req.body?.lang || req.body?.language);
    const userId = toId(req.body?.user_id) || toId(req.user?.id) || null; // adjust to how your auth middleware stores the user
    const now = new Date();

    // Rename these if your Plan columns are called something else
    const W = { from: "weightFrom", to: "weightTo", quick: "quickWeights" };

    const dt = (d) =>
      d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";
    const list = (v) =>
      Array.isArray(v) ? v.map(String).join(",") : String(v ?? "");
    const img = (v) =>
      !v
        ? ""
        : String(v).startsWith("http")
          ? v
          : `https://dhandigi.dhandigigold.com/api/uploads/${v}`;

    const rupee = (n) =>
      `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    const parseDate = (s) => {
      if (!s) return null;
      const d = new Date(s);
      return isNaN(d) ? null : d;
    };
    const fmtDate = (d) => {
      const dt2 = parseDate(d);
      return dt2
        ? dt2
          .toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })
          .split("/")
          .join("-")
        : "";
    };

    /* ------------------------------------------------------------
     * Plans
     * ---------------------------------------------------------- */
    const plans = await prisma.plan.findMany({
      where: { status: "published" },
      orderBy: { id: "asc" },
    });

    const card = (p) => ({
      id: String(p.id),
      plan_name: String(p.planName || ""),
      plan_type: String(p.planType || "subscription"),
      sub_interval: "1",
      subscription_period: String(p.subscriptionPeriodValue || "1"),
      currency: "₹",
      plan_amount_from: String(p.amountFrom ?? "0"),
      plan_amount_to: String(p.amountTo ?? "0"),
      quick_amount: list(p.quickAmounts),
      popular: list(p.popularAmounts),
      plan_gold_from: String(p[W.from] ?? "0"),
      plan_gold_to: String(p[W.to] ?? "0"),
      quick_gold: list(p[W.quick]),
      quick_silver: null,
      status: String(p.status || "published"),
      created: dt(p.createdAt),
      modified: dt(p.updatedAt),
      payment_plan_id: "",
      subscription_plan: "0",
      metal_type: String(p.metalType || ""),
      image: img(p.image),
      badge_text: String(p.badgeText || ""),
    });

    const isStandard = (p) =>
      String(p.planType || "").toLowerCase() === "standard";

    /* ------------------------------------------------------------
     * Best offer (Save Gold offers only)
     * ---------------------------------------------------------- */
    // Percentage rewards are converted to rupees using the offer's min amount,
    // or this amount when there is no minimum, so all offers can be compared
    const REF_AMOUNT = 1000;

    const rewardValue = ({ amountType, amount, cap, minAmount }) => {
      const amt = Number(amount) || 0;
      if (String(amountType || "").toUpperCase() === "PERCENTAGE") {
        let v = ((Number(minAmount) || REF_AMOUNT) * amt) / 100;
        if (cap && Number(cap) > 0) v = Math.min(v, Number(cap));
        return v;
      }
      return amt;
    };

    const candidates = [];
    const addCandidate = (o) => {
      if (o.value > 0) candidates.push(o);
    };

    const [
      bonusSettings,
      userCoupons,
      scratchCards,
      lockedRewards,
      activeBanner,
    ] = await Promise.all([
      prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where: { status: { in: ["1", "active", "Active", "published"] } },
      }),
      userId
        ? prisma.amigoUserCoupon
          .findMany({ where: { userId, status: "ISSUED" } })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),
      userId
        ? prisma.amigoUserScratchCard.findMany({
          where: { userId, status: "SCRATCHED", expiresAt: { gt: now } },
        })
        : Promise.resolve([]),
      userId
        ? prisma.amigoLockedReward
          .findMany({ where: { userId, status: "LOCKED" } })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),
      // ← ADD: live or upcoming published contest, soonest start first
      prisma.amigoContest.findFirst({
        where: { status: "published", endDate: { gt: now } },
        orderBy: { startDate: "asc" },
      }),
    ]);

    // Bonus settings referenced by won coupons
    const wonBonusIds = [
      ...new Set(userCoupons.map((c) => c.bonusSettingId).filter(Boolean)),
    ];
    const wonBonusMap = new Map(
      (wonBonusIds.length
        ? await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: { id: { in: wonBonusIds } },
        })
        : []
      ).map((b) => [b.id, b]),
    );

    // Spin boxes behind won coupons / locked rewards: keep only DIGIGOLD ones (not ECOMMERCE)
    const slotIds = [
      ...new Set(
        [...userCoupons, ...lockedRewards]
          .filter((r) => r.source === "spin" && r.sourceId)
          .map((r) => r.sourceId),
      ),
    ];
    const slotMap = new Map(
      (slotIds.length
        ? await prisma.amigoSpinSlot.findMany({
          where: { id: { in: slotIds } },
        })
        : []
      ).map((s) => [s.id, s]),
    );
    const isSaveGoldSpin = (sourceId) =>
      slotMap.get(sourceId)?.offerType !== "ECOMMERCE";

    // 1. Public bonus offers
    for (const b of bonusSettings) {
      const from = parseDate(b.fromDate);
      const to = parseDate(b.toDate);
      if (from && from > now) continue;
      if (to) {
        to.setHours(23, 59, 59, 999);
        if (to < now) continue;
      }
      const minAmount = Number(b.minimumOrderAmount) || null;
      addCandidate({
        id: `bonus-${b.id}`,
        source: "bonus",
        code: b.label || `BONUS${b.id}`,
        description:
          b.description ||
          `Get extra worth ${rupee(b.bonusAmount)}${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: to,
        value: Number(b.bonusAmount) || 0,
      });
    }

    // 2. Won spin coupons
    for (const uc of userCoupons) {
      if (!isSaveGoldSpin(uc.sourceId)) continue;
      const snap = uc.snapshot || {};
      const b = wonBonusMap.get(uc.bonusSettingId);
      const minAmount =
        Number(snap.minimumOrderAmount ?? b?.minimumOrderAmount) || null;
      const bonusAmt = Number(snap.bonusAmount ?? b?.bonusAmount) || 0;
      addCandidate({
        id: `won-coupon-${uc.id}`,
        source: "spin_coupon",
        code: snap.code || snap.label || b?.label || `WIN${uc.id}`,
        description:
          snap.description ||
          b?.description ||
          `Get extra gold worth ${rupee(bonusAmt)}${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: uc.expiresAt,
        value: bonusAmt,
      });
    }

    // 3. Scratched cards (shop-only cards are skipped)
    for (const sc of scratchCards) {
      const s = sc.snapshot || {};
      const sType = String(s.scratchType || "OFFERS").toUpperCase();
      if (sType === "PURCHASE_ORDER") continue;
      const minAmount =
        String(s.checkoutMethod).toUpperCase() === "AFTER_MIN_AMOUNT"
          ? Number(s.minAmount) || null
          : null;
      addCandidate({
        id: `scratch-${sc.id}`,
        source: "scratch_card",
        code: s.code || s.name || `SCRATCH${sc.id}`,
        description:
          s.description ||
          `Get ${String(s.amountType).toUpperCase() === "PERCENTAGE"
            ? `${Number(s.amount)}%`
            : rupee(s.amount)
          }${minAmount ? ` on a minimum transaction of ${rupee(minAmount)}` : ""}.`,
        minAmount,
        expiresAt: sc.expiresAt,
        value: rewardValue({
          amountType: s.amountType,
          amount: s.amount,
          cap: s.maxAmountCap,
          minAmount,
        }),
      });
    }

    // 4. Locked rewards
    for (const lr of lockedRewards) {
      if (!isSaveGoldSpin(lr.sourceId)) continue;
      const minAmount = Number(lr.minAmount) || null;
      addCandidate({
        id: `locked-${lr.id}`,
        source: "locked_reward",
        code: `REWARD${lr.id}`,
        description: `Pay a minimum of ${rupee(minAmount)} to unlock ${String(lr.amountType).toUpperCase() === "PERCENTAGE"
          ? `${Number(lr.amount)}%`
          : rupee(lr.amount)
          } reward.`,
        minAmount,
        expiresAt: lr.expiresAt,
        value: rewardValue({
          amountType: lr.amountType,
          amount: lr.amount,
          cap: lr.maxAmountCap,
          minAmount,
        }),
      });
    }

    // Highest value wins; on a tie, the one expiring sooner (no expiry last)
    candidates.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      const ae = a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity;
      const be = b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity;
      return ae - be;
    });

    const top = candidates[0];
    const bestOffer = top
      ? {
        id: top.id,
        source: top.source,
        code: top.code,
        description: top.description,
        reward_value: Math.round(top.value * 100) / 100,
        min_amount: top.minAmount,
        expires_at: top.expiresAt
          ? new Date(top.expiresAt).toISOString()
          : "",
        expiry_date: fmtDate(top.expiresAt),
        days_left: top.expiresAt
          ? Math.max(0, Math.ceil((new Date(top.expiresAt) - now) / 86400000))
          : null,
      }
      : null;

    const contestBanner = activeBanner
      ? {
        id: String(activeBanner.id),
        title: activeBanner.title,
        banner_image: img(activeBanner.bannerImage),
        navigation: activeBanner.navigation || null, // ✅ already there
      }
      : null;

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Plans fetched successfully",
      maintenance: false,
      data: {
        plans: {
          standard: plans.filter(isStandard).map(card),
          subscription: plans.filter((p) => !isStandard(p)).map(card),
        },
        best_offer: bestOffer,
        banner_image_url: activeBanner ? img(activeBanner.bannerImage) : null,
        banner_navigation: activeBanner
          ? activeBanner.navigation || null
          : null,
      },
    });
  } catch (err) {
    console.error("Plans section error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

router.post("/app-user-savings", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Valid user_id is required." });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { goldSavings: true, silverSavings: true, walletBalances: true },
    });

    if (!user) {
      return res.status(404).json({ text: "User not found." });
    }

    const totals = await getWalletTotals(prisma, userId);

    const gold = totals.gold.grams;
    const silver = totals.silver.grams;

    return res.status(200).json({
      text: "Success",
      data: {
        gold: gold.toFixed(4),
        silver: silver.toFixed(4),
      },
    });
  } catch (error) {
    console.error("User savings error:", error);
    return res.status(500).json({ text: "Failed to fetch savings." });
  }
});

router.post(
  "/app-sell-gold-condition",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { user_id, lang } = req.body;

      const userId = Number(user_id);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ text: "Valid user_id is required." });
      }

      const [user, totals, mcxRates, mcxSellRates, userGoldOrder] =
        await Promise.all([
          prisma.amigoUsers.findUnique({
            where: { id: userId },
            select: {
              goldSavings: true,
              silverSavings: true,
              walletBalances: true,
              bank: {
                select: {
                  bankName: true,
                  bankAcountHolderName: true,
                  bankIfscCode: true,
                  bankAccountNumber: true,
                  bankBranch: true,
                  bankUpdated: true,
                },
              },
            },
          }),
          getWalletTotals(prisma, userId),
          getMcxRates(),
          getMcxSellRates(),
          prisma.digigoldOrder.findFirst({
            where: {
              userId,
              metalType: { in: ["gold", "GOLD"] },
              orderType: { in: ["save", "sip"] },
            },
            orderBy: { id: "asc" },
            select: { caratType: true },
          }),
        ]);

      if (!user) {
        return res.status(404).json({ text: "User not found." });
      }

      const userCarat = userGoldOrder?.caratType || "24K";
      const goldSavings = totals.gold.grams;
      const silverSavings = totals.silver.grams;

      const walletGoldRate = mcxRates.gold[userCarat] || mcxRates.gold["24K"];
      const walletSilverRate = mcxRates.silver;

      const totalSaveAmount = goldSavings * walletGoldRate;
      const totalSaveSilverAmount = silverSavings * walletSilverRate;

      const sellGoldRate =
        mcxSellRates.gold[userCarat] || mcxSellRates.gold["24K"];
      const sellSilverRate = mcxSellRates.silver;

      const bank = user.bank;
      const userBankDetails = [
        {
          key: "bank_name",
          name: t("bank_name", lang),
          value: bank?.bankName || null,
        },
        {
          key: "bank_acount_holder_name",
          name: t("account_holder_name", lang),
          value: bank?.bankAcountHolderName || null,
        },
        {
          key: "bank_ifsc_code",
          name: t("ifsc_code", lang),
          value: bank?.bankIfscCode || null,
        },
        {
          key: "bank_account_number",
          name: t("account_number", lang),
          value: bank?.bankAccountNumber || null,
        },
        {
          key: "bank_branch",
          name: t("bank_branch", lang),
          value: bank?.bankBranch || null,
        },
      ];

      const navigateEditBank = bank?.bankUpdated === 1 ? "0" : "1";

      return res.status(200).json({
        text: "Success",
        message: "Sell gold details fetched successfully",
        data: {
          savings_data: {
            total_save_gold: goldSavings.toFixed(4),
            total_save_amount: totalSaveAmount.toFixed(2),
            total_save_silver: silverSavings.toFixed(4),
            total_save_silver_amount: totalSaveSilverAmount.toFixed(2),
          },
          maximum_redeem_gold_amount: totalSaveAmount.toFixed(2),
          maximum_redeem_silver_amount: totalSaveSilverAmount.toFixed(2),
          gold_savings: goldSavings.toFixed(4),
          silver_savings: silverSavings.toFixed(4),
          user_bank_details: userBankDetails,
          navigate_edit_bank: navigateEditBank,
          sell_gold_rate: sellGoldRate.toFixed(2),
          sell_silver_rate: sellSilverRate.toFixed(2),
        },
      });
    } catch (error) {
      console.error("Sell gold list error:", error);
      return res.status(500).json({ text: error.message });
    }
  },
);

router.post("/app-our-scheme-chit", requireAppUserAuth, async (req, res) => {
  try {
    const { frequency_id, pay_type, lang = "en" } = req.body;

    // ── Frequency filters (nested structure) ──────────────────
    const frequencyFilters = [
      { id: 1, key: "all", label: t("all", lang) },
      {
        id: 2,
        key: "recurring",
        label: t("recurring", lang),
        children: [
          { id: 3, key: "daily", label: t("daily", lang) },
          { id: 4, key: "weekly", label: t("weekly", lang) },
          { id: 5, key: "monthly", label: t("monthly", lang) },
        ],
      },
      { id: 6, key: "flexible", label: t("flexible", lang) },
      { id: 7, key: "onetime", label: t("one_time", lang) },
    ];

    // ── ID → frequency key(s) map ─────────────────────────────
    // id 2 (recurring) matches all its children
    const freqIdToKeys = {
      2: ["daily", "weekly", "monthly"], // recurring = all children
      3: ["daily"],
      4: ["weekly"],
      5: ["monthly"],
      6: ["flexible"],
      7: ["onetime"],
    };

    const freqKeyToId = {
      daily: 3,
      weekly: 4,
      monthly: 5,
      flexible: 6,
      onetime: 7,
      "one-time": 7,
    };

    // ── Build Prisma where clause ─────────────────────────────
    const where = { status: 0 };

    if (pay_type && pay_type !== "all") {
      where.planType = { equals: pay_type, mode: "insensitive" };
    }

    const fid = Number(frequency_id);
    if (fid && fid !== 1) {
      const keys = freqIdToKeys[fid];
      if (keys?.length === 1) {
        // single key — use has
        where.planFrequency = { has: keys[0] };
      } else if (keys?.length > 1) {
        // multiple keys (recurring) — OR across all children
        where.OR = keys.map((k) => ({ planFrequency: { has: k } }));
      }
    }

    const plans = await prisma.amigoChitPlan.findMany({
      where,
      orderBy: { id: "asc" },
      select: {
        id: true,
        planType: true,
        planName: true,
        metalType: true,
        purity: true,
        planFrequency: true,
        image: true,
        status: true,
      },
    });

    const payTypes = [
      { key: "all", value: "All" },
      { key: "cash", value: t("cash", lang) },
      { key: "weight", value: t("weight", lang) },
    ];

    const formatImg = (img) => {
      if (!img) return "";
      if (img.startsWith("http")) return img;
      return `${process.env.BASE_URL}/${img}`;
    };

    const formattedPlans = plans.map((plan) => {
      const freqRaw = Array.isArray(plan.planFrequency)
        ? (plan.planFrequency[0] || "").toLowerCase().trim()
        : String(plan.planFrequency || "")
          .toLowerCase()
          .trim();

      return {
        id: plan.id,
        type: plan.planType || "",
        title: plan.planName || "",
        sub_title: "",
        image: formatImg(plan.image),
        metal_type: plan.metalType || "",
        purity: plan.purity || "",
        frequency: freqRaw,
        frequency_id: freqKeyToId[freqRaw] || 1,
        status: plan.status,
      };
    });

    return res.status(200).json({
      text: "Success",
      message: "Scheme Types fetched successfully",
      data: {
        pay_types: payTypes,
        frequency_filters: frequencyFilters,
        plans: formattedPlans,
        active_filters: {
          frequency_id: fid || 1,
          pay_type: pay_type || "all",
        },
      },
    });
  } catch (err) {
    console.error("app-chit-scheme-type error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-chit-offer-details", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, plan_id, lang = "en" } = req.body;

    if (!user_id || !plan_id) {
      return res
        .status(200)
        .json({ text: "Error", message: "user_id and plan_id are required" });
    }

    const planIdNum = Number(plan_id);
    const userId = Number(user_id);

    // ── Fetch plan + external APIs in parallel ────────────────
    const [plan, giftsRes, offersRes] = await Promise.all([
      prisma.amigoChitPlan.findUnique({
        where: { id: planIdNum },
        select: {
          id: true,
          giftEnabled: true,
          giftMandatory: true,
          giftId: true,
          giftVoucherEnabled: true,
          giftVoucherId: true,
          offerEnabled: true,
          offerProductId: true,
        },
      }),

      // External gifts API
      fetch("https://icspro.in/api/?url=get-all-gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
      })
        .then((r) => r.json())
        .catch(() => ({ data: [] })),

      // External offers API
      fetch("https://icspro.in/api/?url=get-all-offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
      })
        .then((r) => r.json())
        .catch(() => ({ data: [] })),
    ]);

    if (!plan) {
      return res.status(200).json({ text: "Error", message: "Plan not found" });
    }

    // ── Raw lists ─────────────────────────────────────────────
    const allGifts = giftsRes?.data || [];
    const allOffers = offersRes?.data || [];

    // ── Image helper ──────────────────────────────────────────
    const formatImg = (img) => {
      if (!img) return "";
      if (img.startsWith("http")) return img;
      return `https://icspro.in/uploads/${img}`;
    };

    // ── Format gift item (gift_id field) ──────────────────────
    const formatGift = (g) => ({
      id: String(g.gift_id || g._id || ""),
      title: g.Name || "",
      description: g.description || "",
      price: String(g.Price || "0"),
      image: formatImg(g.Image || ""),
    });

    // ── Format offer item (pro_id field) ──────────────────────
    const formatOffer = (o) => ({
      id: String(o.pro_id || o._id || ""),
      title: o.Name || "",
      description: o.description || "",
      price: String(o.Price || "0"),
      image: formatImg(o.Image || ""),
      weight: String(o.Weight || ""),
    });

    // ── Gift data — filter by plan.giftId (e.g. "GFT-0001") ──
    let giftData = [];
    if (plan.giftEnabled) {
      if (plan.giftId) {
        const giftCodes = String(plan.giftId)
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean);
        giftData = allGifts
          .filter((g) => giftCodes.includes(g.gift_id))
          .map(formatGift);
      } else {
        giftData = allGifts.map(formatGift);
      }
    }

    // ── Voucher data — from AmigoCouponCode table ─────────────
    let voucherData = null;
    if (plan.giftVoucherEnabled && plan.giftVoucherId) {
      const coupon = await prisma.amigoCouponCode.findUnique({
        where: { id: Number(plan.giftVoucherId) },
      });
      if (coupon) {
        voucherData = {
          id: String(coupon.id),
          title: coupon.couponLabel, // ← was couponCode
          description: coupon.description || "",
          price: String(coupon.priceValue || "0"),
          discount_type: coupon.discountType,
          coupon_type: coupon.couponType,
          duration_value: coupon.durationValue, // ← was couponValidFrom (doesn't exist)
          duration_type: coupon.durationType, // ← was couponValidTill (doesn't exist)
          image: "",
        };
      }
    }

    // ── Offer product data — filter by plan.offerProductId ────
    // (e.g. "OFF-0001")
    let offerProductData = null;
    if (plan.offerEnabled && plan.offerProductId) {
      const offerCodes = String(plan.offerProductId)
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      const product = allOffers.find((o) => offerCodes.includes(o.pro_id));
      if (product) offerProductData = formatOffer(product);
    }

    return res.status(200).json({
      text: "Success",
      message: "Chit offer details fetched successfully",
      data: {
        lang_data: {
          chit_offer_plan_title: t("chit_offer_plan_title", lang),
          chit_voucher_plan_title: t("chit_voucher_plan_title", lang),
        },
        gift_data: giftData,
        gift_mandatory: plan.giftMandatory ? "1" : "0",
        voucher_data: voucherData,
        offer_product_data: offerProductData,
      },
    });
  } catch (err) {
    console.error("app-chit-offer-details error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-chit-plan-detail", requireAppUserAuth, async (req, res) => {
  try {
    const { plan_group_id: plan_id, user_id, lang = "en" } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }
    if (!plan_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "plan_group_id is required." });
    }

    // ── Fetch plan ────────────────────────────────────────────
    const plan = await prisma.amigoChitPlan.findFirst({
      where: { id: Number(plan_id), status: 0 },
    });

    if (!plan) {
      return res
        .status(404)
        .json({ text: "Error", message: "Plan not found." });
    }

    // ── Normalize purity to display label ─────────────────────
    const purityNormalize = {
      "22k": "22 Kt",
      "22K": "22 Kt",
      "24k": "24 Kt",
      "24K": "24 Kt",
      "18k": "18 Kt",
      "18K": "18 Kt",
      "14k": "14 Kt", // ✅ add
      "14K": "14 Kt", // ✅ add
      999: "999",
    };
    const planPurityLabel = plan.purity
      ? purityNormalize[plan.purity] || plan.purity
      : null;

    // ── Metal types ───────────────────────────────────────────
    const metalTypes =
      plan.metalType === "all" ? ["gold", "silver"] : [plan.metalType];

    // ── Build purities ────────────────────────────────────────
    const purities = { gold: [], silver: [] };
    const purityMap = {};

    for (const metalType of metalTypes) {
      if (plan.purity && plan.purity !== "all") {
        const label = planPurityLabel || plan.purity;
        purities[metalType] = [label];
        purityMap[label] = {
          karatLabel: label,
          purityName: plan.purity,
          metalType,
        };
      } else {
        const defaults =
          metalType === "gold" ? ["24 Kt", "22 Kt", "18 Kt"] : ["999"];
        purities[metalType] = defaults;
        for (const d of defaults) {
          purityMap[d] = { karatLabel: d, purityName: d, metalType };
        }
      }
    }

    // ── Fetch live rates ──────────────────────────────────────
    const mcxRates = await getMcxRates();

    // ── Price map (normalized label → price) ──────────────────
    const goldRate = mcxRates.gold["24K"];

    const prices = {
      "24 Kt": String(goldRate),
      "22 Kt": String(Math.round(goldRate * (22 / 24))),
      "18 Kt": String(Math.round(goldRate * (18 / 24))),
      "14 Kt": String(Math.round(goldRate * (14 / 24))), // ✅ add
      "9 Kt": String(Math.round(goldRate * (9 / 24))), // ✅ optional
      999: String(mcxRates.silver),
    };

    const offerImage = `${process.env.BASE_URL}/assets/images/app/no-wastage-gst.png`;

    const fa = plan.frequencyAmounts || {};

    // ── Helper: fetch only current plan's amounts ─────────────
    const fetchPlans = async (frequency) => {
      const row = await prisma.amigoChitPlan.findFirst({
        where: {
          id: Number(plan_id),
          planFrequency: { has: frequency },
          status: 0,
        },
        select: { id: true, frequencyAmounts: true },
      });

      if (!row) return [];

      const freqData = row.frequencyAmounts?.[frequency] || {};
      const amounts = freqData.amounts;

      // ✅ If amounts array exists, expand each as separate plan entry
      if (Array.isArray(amounts) && amounts.length > 0) {
        return amounts.map((amt) => ({
          id: String(row.id),
          amount: String(amt),
        }));
      }

      // Fallback: single flat amount
      return [
        {
          id: String(row.id),
          amount: String(freqData.amount || "0"),
        },
      ];
    };

    // ── Helper: payment options ───────────────────────────────
    const buildPaymentOptions = (paymentMethod) => {
      if (!paymentMethod || paymentMethod === "all") {
        return [{ value: "manual", label: "Manual" }];
      }
      return [
        {
          value: paymentMethod,
          label: paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1),
        },
      ];
    };

    // ── Build durations ───────────────────────────────────────
    const buildDurations = async () => {
      const durations = [];

      for (const freq of ["daily", "weekly", "monthly"]) {
        const cfg = fa[freq] || {};
        if (!cfg.enabled) continue;

        const plans = await fetchPlans(freq);

        durations.push({
          title: freq,
          showInput: cfg.customAmount === true ? "1" : "0",
          duration_period: freq === "monthly" ? "11 Months" : "",
          duration_data: {
            plans,
            payment_option: buildPaymentOptions(cfg.paymentMethod),
          },
          amount_limit: {
            min: Number(cfg.minAmount) || 0,
            max: Number(cfg.maxAmount) || 0,
          },
        });
      }

      const flex = fa.flexible || {};
      if (flex.enabled) {
        const plans = await fetchPlans("flexible");
        durations.push({
          title: "Flexible",
          showInput: "1",
          duration_data: {
            plans,
            payment_option: [{ value: "manual", label: "Manual" }],
          },
          amount_limit: {
            min: Number(flex.minAmount) || 0,
            max: Number(flex.maxAmount) || 0,
          },
        });
      }

      const onetime = fa.onetime || {};
      if (onetime.enabled) {
        const plans = await fetchPlans("onetime");
        durations.push({
          title: "Onetime",
          showInput: "1",
          duration_data: {
            plans,
            payment_option: [{ value: "manual", label: "Manual" }],
          },
          amount_limit: {
            min: Number(onetime.minAmount) || 0,
            max: Number(onetime.maxAmount) || 0,
          },
        });
      }

      return durations;
    };

    // ── Assemble response ─────────────────────────────────────
    const data = [];
    const durations = await buildDurations(); // ✅ build once, reuse

    for (const metalType of metalTypes) {
      const metalData = [];

      for (const karatLabel of purities[metalType] || []) {
        const purityRow = purityMap[karatLabel];

        const entry = {
          quality: karatLabel,
          offer_content: "Enter / Choose Amount",
          offer_image: offerImage,
          price: prices[karatLabel] || "0", // ✅ normalized label matches prices map
          durations,
        };

        if (metalType === "gold") {
          entry.content = `Will be saved in ${karatLabel} Gold`;
        }
        if (metalType === "silver") {
          entry.content = "Will be saved in silver";
        }

        metalData.push(entry);
      }

      data.push({
        title: metalType,
        metal_data: metalData,
      });
    }

    // ── Chit count ────────────────────────────────────────────
    const chitCount = await prisma.amigoChitOrder
      .count({ where: { schemeId: Number(plan_id), status: "1" } })
      .catch(() => 0);

    // ── Return ────────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: t("fetched_successfully", lang),
      plan_group_id: String(plan_id), // ✅ matches expected response
      chit_count: chitCount,
      isPersonal: plan?.isPersonal,
      personalChitType: plan?.personalChitType,
      isNominee: plan?.isNominee,
      nomineeChitType: plan?.nomineeChitType,
      data,
    });
  } catch (err) {
    console.error("app-chit-plan-detail error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post(
  "/app-chit-scheme-details",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { plan_id, user_id, lang } = req.body;

      if (!user_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "user_id is required." });
      }
      if (!plan_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "plan_id is required." });
      }

      // ── Fetch plan ────────────────────────────────────────────
      const plan = await prisma.amigoChitPlan.findFirst({
        where: { id: Number(plan_id), status: 0 },
      });

      if (!plan) {
        return res
          .status(404)
          .json({ text: "Error", message: "Plan not found." });
      }

      return res.status(200).json({
        text: "Success",
        message: "Plan Detail fetched successfully",
        data: {
          plan_data: {
            description: plan.description || "",
            benefits: plan.benefits || "",
          },
        },
      });
    } catch (err) {
      console.error("app-chit-scheme-details error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.post("/app-chit-customer-dues", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, id: order_id, lang = "en" } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required" });
    }

    if (order_id === undefined || order_id === null || order_id === "") {
      return res.status(400).json({ text: "Error", message: "id is required" });
    }

    const cleanUserId = Number(user_id);
    const cleanOrderId = Number(order_id);

    if (isNaN(cleanUserId) || isNaN(cleanOrderId)) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id or id is invalid" });
    }

    const orders = await prisma.amigoChitOrder.findMany({
      where: {
        userId: cleanUserId, // keeps the order tied to this user
        id: cleanOrderId,
        status: "active",
      },
      orderBy: { id: "desc" },
      include: { transactions: { orderBy: { paidDate: "asc" } } },
    });

    // ── 2. Filter out onetime plans ───────────────────────────
    const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];
    const plans = await prisma.amigoChitPlan.findMany({
      where: { id: { in: planIds } },
      select: { id: true, planFrequency: true },
    });

    const onetimePlanIds = new Set(
      plans
        .filter((p) => {
          const freq = Array.isArray(p.planFrequency) ? p.planFrequency : [];
          return freq.includes("onetime");
        })
        .map((p) => p.id),
    );

    const filteredOrders = orders.filter(
      (o) => !onetimePlanIds.has(o.schemeId),
    );

    if (!filteredOrders.length) {
      return res.status(200).json({
        text: "Success",
        message: "No active orders found",
        data: null,
      });
    }

    // ── 3. Fetch live gold rate once ──────────────────────────
    let goldRate = "0",
      goldRateFetched = false;
    try {
      const rate = (await getMcxRates()).gold["24K"];
      if (rate) {
        goldRate = String(rate);
        goldRateFetched = true;
      }
    } catch (e) {
      console.error("Rate fetch failed:", e);
    }

    // ── 3. Helpers ────────────────────────────────────────────
    const safeNum = (v) => {
      const n = Number(v);
      return isNaN(n) ? 0 : n;
    };
    const generateTmpId = (orderId, idx) =>
      `${Math.random().toString(16).slice(2)}_${Date.now()}_${orderId}_${idx}`;

    const advanceDate = (base, freq, times = 1) => {
      const d = new Date(base);
      for (let i = 0; i < times; i++) {
        if (freq === "monthly") d.setMonth(d.getMonth() + 1);
        else if (freq === "weekly") d.setDate(d.getDate() + 7);
        else if (freq === "daily") d.setDate(d.getDate() + 1);
      }
      return d;
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // ── 4. Process each order ─────────────────────────────────
    const data = await Promise.all(
      filteredOrders.map(async (order) => {
        // ── 4a. Fetch plan ──────────────────────────────────────
        const plan = order.schemeId
          ? await prisma.amigoChitPlan.findFirst({
            where: { id: order.schemeId },
            select: {
              id: true,
              planName: true,
              metalType: true,
              planFrequency: true,
              frequencyAmounts: true,
              pastDueCountLimit: true,
              advanceDueCountLimit: true,
            },
          })
          : null;

        // ── 4b. Fetch paid/partial due items ────────────────────
        const paidDueItems = await prisma.amigoChitOrdersDueItems.findMany({
          where: {
            orderId: order.id,
            paymentStatus: { in: ["paid", "partial"] },
          },
          orderBy: { paidDueDate: "asc" },
        });

        // ── 4c. Plan config ─────────────────────────────────────
        const planFrequency = Array.isArray(plan?.planFrequency)
          ? plan.planFrequency
          : [];
        const isFlexible = planFrequency.includes("flexible");
        const isOnetime = planFrequency.includes("onetime");
        const fa = plan?.frequencyAmounts || {};

        const paymentModeJson =
          typeof order.paymentMode === "string"
            ? JSON.parse(order.paymentMode)
            : order.paymentMode || {};

        // Autopay chit whose UPI mandate is still live. Cancelled / expired /
        // failed / completed mandates are manual from now on.
        const subStatus = String(paymentModeJson?.subscriptionStatus || "").toLowerCase();
        const isAutopay =
          !!paymentModeJson?.autopay &&
          !["cancelled", "revoked", "expired", "failed", "completed"].includes(subStatus);
        const canReactivate = ["cancelled", "revoked", "expired", "failed"].includes(subStatus);
        const activeFreq =
          paymentModeJson?.durationType || planFrequency[0] || "monthly";
        const freqCfg = fa[activeFreq] || {};

        const planAmount = String(
          paymentModeJson?.instalmentAmount ||
          freqCfg?.amounts?.[0] ||
          freqCfg?.amount ||
          freqCfg?.maxAmount ||
          order.totalPayable ||
          "0",
        );

        const minPayableAmount = String(freqCfg?.minAmount || "");
        const amountInMultiples = Number(freqCfg?.amountInMultiples || 1);
        const pastDueCountLimit = Number(plan?.pastDueCountLimit || 0);
        const advanceDueCountLimit = Number(
          plan?.advanceDueCountLimit || 10000,
        );

        // ── 4d. Transaction totals ──────────────────────────────
        const transactions = order.transactions || [];
        const totalPaidAmount = transactions.reduce(
          (sum, t) => sum + safeNum(t.amount),
          0,
        );
        const totalPaidGold = transactions.reduce(
          (sum, t) => sum + safeNum(t.weight),
          0,
        );

        // ── 4e. Generate dues in-memory ─────────────────────────
        const joinDate = new Date(order.date);
        const durationPeriod =
          safeNum(paymentModeJson?.durationPeriod) ||
          safeNum(freqCfg?.duration) ||   // ← this is what your plan stores: "duration": 100
          0;

        const paidMap = new Map();
        paidDueItems.forEach((item) => {
          const key = new Date(item.paidDueDate).toISOString().slice(0, 10);
          paidMap.set(key, item);
        });

        let duesFormatted = null;

        if (!isFlexible && !isOnetime && durationPeriod > 0) {
          const instalment = safeNum(planAmount);
          let pastUnpaidCount = 0;
          duesFormatted = [];

          for (let i = 0; i < durationPeriod; i++) {
            const dueDate = advanceDate(joinDate, activeFreq, i + 1);
            dueDate.setHours(0, 0, 0, 0);

            const dueDateKey = dueDate.toISOString().slice(0, 10);
            const paidRecord = paidMap.get(dueDateKey);

            const paidAmt = safeNum(paidRecord?.paidAmount || 0);
            const balanceAmt = safeNum(paidRecord?.balanceAmount || 0);
            const isPaid =
              paidRecord?.paymentStatus === "paid" ||
              (balanceAmt === 0 && paidAmt > 0);
            const isPartial = !isPaid && paidAmt > 0;
            const progress =
              instalment > 0 ? Math.round((paidAmt / instalment) * 100) : 0;
            const payableAmt = isPaid
              ? 0
              : balanceAmt > 0
                ? balanceAmt
                : instalment - paidAmt;

            const isPast = dueDate <= today;
            const isFuture = dueDate > today;

            let checkable = false;
            if (isPaid) {
              checkable = false;
            } else if (isPast) {
              pastUnpaidCount++;
              checkable =
                pastDueCountLimit === 0 || pastUnpaidCount <= pastDueCountLimit;
            } else if (isFuture) {
              const futureDuesBeforeThis = duesFormatted.filter(
                (fd) => fd._isFuture && fd.paid_status !== "1",
              ).length;
              checkable =
                advanceDueCountLimit > 0 &&
                futureDuesBeforeThis < advanceDueCountLimit;
            }

            duesFormatted.push({
              tmp_id: generateTmpId(order.id, i),
              checkable,
              installment_no: String(i + 1),
              paid_status: isPaid ? "1" : "0",
              date_value: formatDate(dueDate), // ✅ format
              date: formatDate(dueDate), // ✅ format
              amount: String(instalment),
              paid_amount: paidAmt > 0 ? String(paidAmt) : "",
              progress: String(progress),
              payable_amount: String(payableAmt),
              max_amount_to_pay: String(instalment),
              _isFuture: isFuture,
            });
          }

          duesFormatted = duesFormatted.map(({ _isFuture, ...rest }) => rest);
        }

        // ── 4f. Aggregates ──────────────────────────────────────
        const paidDuesCount = duesFormatted
          ? duesFormatted.filter((d) => d.paid_status === "1").length
          : paidDueItems.filter((d) => d.paymentStatus === "paid").length;

        const minAmountToPay = String(freqCfg?.minAmount || "0");

        const maxAmountToPay = duesFormatted
          ? duesFormatted
            .filter((d) => d.checkable && d.paid_status !== "1")
            .reduce((sum, d) => sum + safeNum(d.payable_amount), 0)
          : safeNum(planAmount) * (advanceDueCountLimit || 1);

        // ── 4g. Display fields ──────────────────────────────────
        const metalType = plan?.metalType || "";
        const cashOrMetalType =
          metalType === "weight"
            ? "Weight Plan"
            : metalType === "gold"
              ? "Gold Plan"
              : metalType === "silver"
                ? "Silver Plan"
                : "Cash Plan";

        const actualPlanAmount = safeNum(planAmount);
        const excessAmount =
          isFlexible || isOnetime
            ? totalPaidAmount > actualPlanAmount
              ? totalPaidAmount - actualPlanAmount
              : 0
            : 0;
        const excessContent =
          excessAmount > 0
            ? `Already you have paid ${totalPaidAmount}. Your excess amount is ${excessAmount}. Please enter a valid amount.`
            : "";

        const planName = plan
          ? `${(plan.planName || "").trim()}-${activeFreq.toUpperCase()}`
          : "";
        const planGroup = planFrequency.join(",");
        const showGoldrate =
          metalType === "gold" && goldRateFetched ? "1" : "0";
        const showPartialAmount = safeNum(freqCfg?.minAmount) > 0 ? "1" : "0";
        const showAdvanceAmount = advanceDueCountLimit > 0 ? "1" : "0";
        const showInstallments = isFlexible || isOnetime ? "0" : "1";
        const flexiblePlan = isFlexible ? "1" : "0";

        return {
          order_id: String(order.id),
          plan_name: planName,
          account_no: order.passbookNumber || "",
          passbook_name: order.passbookNumber || "",
          paid_installment: paidDuesCount > 0 ? String(paidDuesCount) : "-",
          next_due_date: duesFormatted
            ? duesFormatted.find((d) => d.paid_status !== "1")?.date || ""
            : "",
          account_status: order.status === "1" ? t("active", lang) : "Pending",
          plan_group: planGroup,
          payment_amount: String(paymentModeJson?.instalmentAmount || "0"),
          plan_amount: planAmount,
          plan_weight: totalPaidGold.toFixed(3),
          plan_type: activeFreq,
          cash_or_metal_type: cashOrMetalType,
          maximum_partial_amount: String(freqCfg?.maxAmount || "0"),
          paid_amount: String(totalPaidAmount),
          paid_gold: totalPaidGold.toFixed(4),
          show_partial_amount: showPartialAmount,
          show_advance_amount: showAdvanceAmount,
          showGoldrate,
          eGold: null,
          flexiblePlan,
          autopay: isAutopay, // kept for older app builds (boolean)
          subscription: isAutopay ? "1" : "0", // "1" = joined with a subscription (UPI mandate), "0" = manual
          gold_rate: goldRate,
          showInstallments,
          minimum_amount_to_pay: String(minAmountToPay),
          dues: duesFormatted,
          minimum_partial_amount: minPayableAmount,
          maximum_amount_to_pay: String(maxAmountToPay),
          checkMultiples: amountInMultiples > 1 ? "1" : "0",
          amountInMultiples,
          excesscontent: excessContent,
          sipdata: {
            showCancelButton: isAutopay ? "1" : "0",
            showRestartButton: canReactivate ? "1" : "0",
            cancelSubscriptionContent: "You are about to cancel. Are you sure?",
            restartSubscriptionContent: "You are about to restart. Are you sure?",
          },
        };
      }),
    );

    // ── 5. Return all orders ──────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: t("fetched_successfully", lang),
      data: data[0],
    });
  } catch (err) {
    console.error("app-chit-customer-dues error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});


router.post("/app-chit-my-schemes", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang = "en" } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const cleanUserId = Number(user_id);

    // ── Fetch only active orders for this user ────────────────
    const orders = await prisma.amigoChitOrder.findMany({
      where: {
        userId: cleanUserId,
        status: { in: ["active", "1"] },
      },
      orderBy: { id: "desc" },
      include: {
        transactions: {
          orderBy: { paidDate: "asc" },
        },
      },
    });

    if (!orders.length) {
      return res.status(200).json({
        text: "Fetched successfully",
        data: { ledger_data: [], lang_data: getLangData(lang) },
      });
    }

    // ── Fetch all plan IDs at once ────────────────────────────
    const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];

    const plans = await prisma.amigoChitPlan.findMany({
      where: { id: { in: planIds } },
    });

    const planMap = {};
    for (const p of plans) planMap[p.id] = p;

    // ── Fetch live gold rate ──────────────────────────────────
    let goldRate = "0";
    try {
      const rate = (await getMcxRates()).gold["24K"];
      if (rate) goldRate = String(rate);
    } catch (e) {
      console.error("Rate fetch failed:", e.message);
    }

    // ── Helpers ───────────────────────────────────────────────
    const formatDateTime = (dateStr) => {
      if (!dateStr) return "";
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return (
        d.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }) +
        " / " +
        d.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
    };

    // ── Build ledger_data ─────────────────────────────────────
    const ledger_data = orders.map((order) => {
      const plan = order.schemeId ? planMap[order.schemeId] : null;

      const planFrequency = Array.isArray(plan?.planFrequency)
        ? plan.planFrequency
        : [];
      const activeFreq = planFrequency[0] || "monthly";
      const fa = plan?.frequencyAmounts || {};
      const freqCfg = fa[activeFreq] || {};

      const isFlexible = planFrequency.includes("flexible");
      const isOnetime = planFrequency.includes("onetime");

      // ── Read paymentMode JSON ─────────────────────────────
      const paymentModeJson =
        typeof order.paymentMode === "string"
          ? JSON.parse(order.paymentMode)
          : order.paymentMode || {};

      // ── Plan amount ───────────────────────────────────────
      const planAmount = String(
        paymentModeJson?.instalmentAmount ||
        freqCfg?.amounts?.[0] ||
        freqCfg?.amount ||
        freqCfg?.maxAmount ||
        order.totalPayable ||
        "0",
      );

      // ── Compute totals from transactions ──────────────────
      const transactions = order.transactions || [];
      const totalPaidAmount = transactions.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0,
      );
      const totalPaidGold = transactions.reduce(
        (sum, t) => sum + Number(t.weight || 0),
        0,
      );
      const paidCount = transactions.length;
      const installments = paidCount > 0 ? `${paidCount}/-` : "-";

      // ── Plan name ─────────────────────────────────────────
      const planName = plan
        ? `${(plan.planName || "").trim()}-${activeFreq.toUpperCase()}-${planAmount}`
        : order.passbookNumber || "";

      // ── Plan type label ───────────────────────────────────
      const planType = `${activeFreq} ${plan?.metalType === "weight"
        ? "Weight Plan"
        : plan?.metalType === "gold"
          ? "Gold Plan"
          : plan?.metalType === "silver"
            ? "Silver Plan"
            : "Cash Plan"
        }`;

      const advanceDueCountLimit = Number(plan?.advanceDueCountLimit || 0);
      const showGoldrate =
        plan?.metalType === "gold" && goldRate !== "0" ? "1" : "0";

      return {
        id: String(order.id),
        plan_name: planName,
        passbook_name: order.passbookNumber || "",
        account_number: order.passbookNumber || "",
        installments,
        paid_amount: String(totalPaidAmount),
        payment_mode: paymentModeJson?.type || "manual",
        plan_started: formatDateTime(order.createdAt),
        status: "active",
        plan_amount: planAmount,
        duration_type: paymentModeJson?.durationType || activeFreq,
        bonus_gold: "",
        total_gold: totalPaidGold.toFixed(3),
        show_advance_amount: advanceDueCountLimit > 0 ? "1" : "",
        showGoldrate,
        showGoldSummary: "",
        eGold: "",
        flexiblePlan: isFlexible ? "1" : "0",
        gold_rate: goldRate,
        paid_gold: totalPaidGold.toFixed(4),
        showInstallments: isFlexible || isOnetime ? "0" : "1",
        plan_type: planType,
      };
    });

    return res.status(200).json({
      text: "Fetched successfully",
      data: {
        ledger_data,
        lang_data: getLangData(lang),
      },
    });
  } catch (err) {
    console.error("app-chit-my-schemes error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// Keep your existing imports (router, prisma, getMcxRates, getLangData, t,
// requireAppUserAuth) above this code.

// ── Shared helpers ──────────────────────────────────────────
// Keep your existing imports (router, prisma, getMcxRates, getLangData, t,
// requireAppUserAuth) above this code.

// ── Shared helpers ──────────────────────────────────────────
// Keep your existing imports (router, prisma, getMcxRates, getLangData, t,
// requireAppUserAuth) above this code.

// ── Shared helpers ──────────────────────────────────────────
const displayPaymentMethod = (...raws) => {
  const raw = raws.find((r) => r && String(r).trim()) || "";
  const v = String(raw)
    .toLowerCase()
    .replace(/[^a-z]/g, "");

  if (!v) return "UPI";
  if (v === "adminorder") return "Admin-Order";
  if (v.includes("netbanking")) return "Net Banking";
  if (
    v.includes("bank") ||
    v.includes("manual") ||
    v.includes("neft") ||
    v.includes("imps") ||
    v.includes("rtgs")
  )
    return "Bank Transfer";
  if (v.includes("card") || v.includes("ccavenue")) return "Card";
  if (
    v.includes("upi") ||
    v.includes("phonepe") ||
    v.includes("gpay") ||
    v.includes("paytm")
  )
    return "UPI";
  return "Online";
};

const parseJson = (v) => {
  if (!v) return {};
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v) || {};
  } catch {
    return {};
  }
};

// Purchased weight to 4 decimals. The column keeps only 3, so when the stored
// value is just a rounding of amount / rate, use the 4-decimal figure.
const txWeight = (t) => {
  const stored = Number(t.weight || 0);
  const rate = Number(t.todayRate || 0);
  if (rate <= 0) return stored;
  const exact = Number((Number(t.amount || 0) / rate).toFixed(4));
  return Math.abs(stored - exact) <= 0.0005 ? exact : stored;
};

const methodOf = (t, order) => {
  const tp = parseJson(t.paymentMode);
  const op = parseJson(order.paymentMode);
  return displayPaymentMethod(tp.method, tp.instrument, tp.gateway, tp.type, op.type);
};

// Chit transaction ID = bank reference number saved in paymentMode
const txnRefOf = (t) => {
  const p = parseJson(t.paymentMode);
  return String(p.bankRefNo || p.transactionId || t.id);
};

const getTotalInstallments = (pm, order, fallback = 0) => {
  const each = Number(pm.instalmentAmount || order.instalmentAmount || 0);
  const byAmount = each > 0 ? Math.round(Number(order.totalPayable || 0) / each) : 0;
  return Number(pm.totalInstalments || pm.durationPeriod || byAmount || fallback || 0);
};

const addPeriods = (start, freq, n) => {
  const d = new Date(start);
  if (freq === "daily") d.setUTCDate(d.getUTCDate() + n);
  else if (freq === "weekly") d.setUTCDate(d.getUTCDate() + n * 7);
  else if (freq === "monthly") {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d;
};

// Position in the schedule of the first due date after the last payment
const nextDueIndex = (start, freq, transactions) => {
  let n = transactions.length;
  const last = transactions[n - 1]?.paidDate;
  if (["daily", "weekly", "monthly"].includes(freq) && last) {
    while (addPeriods(start, freq, n) <= new Date(last)) n++;
  }
  return n;
};

const toDMY = (v) =>
  v ? new Date(v).toISOString().slice(0, 10).split("-").reverse().join("-") : "01-01-1970";

// ── API 1: My joined schemes ────────────────────────────────
router.post("/app-chit-my-join-schemes", async (req, res) => {
  try {
    const {
      user_id,
      lang = "en",
      search = "",
      chit_filter = "all",
      sort_by = "newest",
    } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const cleanUserId = Number(user_id);

    // ── Fetch active orders ───────────────────────────────────
    const orders = await prisma.amigoChitOrder.findMany({
      where: {
        userId: cleanUserId,
        status: { in: ["active", "0"] },
      },
      orderBy: { id: "desc" },
      include: {
        transactions: {
          orderBy: [{ paidDate: "asc" }, { id: "asc" }],
        },
      },
    });

    // ── Fetch all plans at once ───────────────────────────────
    const planIds = [...new Set(orders.map((o) => o.schemeId).filter(Boolean))];
    const plans = await prisma.amigoChitPlan.findMany({
      where: { id: { in: planIds } },
    });
    const planMap = {};
    for (const p of plans) planMap[p.id] = p;

    const allOrders = await prisma.amigoChitOrder.findMany({
      where: { userId: cleanUserId },
      include: { transactions: { select: { weight: true, amount: true, todayRate: true } } },
    });
    const allPlanIds = [...new Set(allOrders.map((o) => o.schemeId).filter(Boolean))];
    const allPlans = allPlanIds.length
      ? await prisma.amigoChitPlan.findMany({
        where: { id: { in: allPlanIds } },
        select: { id: true, metalType: true },
      })
      : [];
    const metalByPlan = Object.fromEntries(
      allPlans.map((p) => [p.id, String(p.metalType || "gold").toLowerCase()]),
    );
    const metalOf = (o) =>
      String(o.metalType || metalByPlan[o.schemeId] || "gold").toLowerCase();
    const isActive = (o) => ["active", "0"].includes(String(o.status).toLowerCase());
    const gramsOf = (o) => (o.transactions || []).reduce((s, t) => s + txWeight(t), 0);
    const pad2 = (n) => String(n).padStart(2, "0");

    const activeOrders = allOrders.filter(isActive);
    const chitSummary = {
      gold_savings: allOrders
        .filter((o) => metalOf(o) === "gold")
        .reduce((s, o) => s + gramsOf(o), 0)
        .toFixed(4),
      silver_savings: allOrders
        .filter((o) => metalOf(o) === "silver")
        .reduce((s, o) => s + gramsOf(o), 0)
        .toFixed(4),
      total_plans: pad2(allOrders.length),
      active_plans: pad2(activeOrders.length),
      inactive_plans: pad2(allOrders.length - activeOrders.length),
      gold_plans: String(activeOrders.filter((o) => metalOf(o) === "gold").length),
      silver_plans: String(activeOrders.filter((o) => metalOf(o) === "silver").length),
    };

    // ── Live gold rate ────────────────────────────────────────
    let goldRate = "0";
    try {
      const rate = (await getMcxRates()).gold["24K"];
      if (rate) goldRate = String(rate);
    } catch (e) {
      console.error("Rate fetch failed:", e.message);
    }

    // ── Helpers ───────────────────────────────────────────────
    const fmtDate = (d) => {
      if (!d) return "";
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return String(d);
      return dt.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    };

    const fmtDateTime = (d) => {
      if (!d) return "";
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return String(d);
      return (
        dt.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }) +
        " / " +
        dt.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        })
      );
    };

    const getNextDueDate = (order, plan, paidCount) => {
      try {
        const planFrequency = Array.isArray(plan?.planFrequency)
          ? plan.planFrequency
          : [];
        const activeFreq = planFrequency[0] || "monthly";
        const start = new Date(order.date || order.createdAt);
        if (isNaN(start.getTime())) return "";
        const next = new Date(start);
        if (activeFreq === "daily") next.setDate(next.getDate() + paidCount);
        else if (activeFreq === "weekly")
          next.setDate(next.getDate() + paidCount * 7);
        else if (activeFreq === "monthly")
          next.setMonth(next.getMonth() + paidCount);
        else if (activeFreq === "yearly")
          next.setFullYear(next.getFullYear() + paidCount);
        else return "";
        return fmtDate(next);
      } catch {
        return "";
      }
    };

    // ── Build myChits ─────────────────────────────────────────
    let myChits = orders.map((order) => {
      const plan = order.schemeId ? planMap[order.schemeId] : null;

      const planFrequency = Array.isArray(plan?.planFrequency)
        ? plan.planFrequency
        : [];
      const activeFreq = planFrequency[0] || "monthly";

      const fa = plan?.frequencyAmounts || {};
      const freqCfg = fa[activeFreq] || {};

      const paymentModeJson =
        typeof order.paymentMode === "string"
          ? JSON.parse(order.paymentMode)
          : order.paymentMode || {};

      const planAmount = String(
        paymentModeJson?.instalmentAmount ||
        freqCfg?.amounts?.[0] ||
        freqCfg?.amount ||
        freqCfg?.maxAmount ||
        order.instalmentAmount ||
        order.totalPayable ||
        "0",
      );

      const transactions = order.transactions || [];
      const paidCount = transactions.length;

      const totalInstallments = getTotalInstallments(
        paymentModeJson,
        order,
        freqCfg?.installments || plan?.duration,
      );

      const totalPaidAmount = transactions.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0,
      );
      const totalPaidGold = transactions.reduce((sum, t) => sum + txWeight(t), 0);

      const progressNum =
        totalInstallments > 0
          ? Math.min(100, Math.round((paidCount / totalInstallments) * 100))
          : 0;

      const planName = plan
        ? `${(plan.planName || "").trim()}-${activeFreq.toUpperCase()}-${planAmount}`
        : order.passbookNumber || "";

      const accountNumber = order.passbookNumber
        ? `A/C ${order.passbookNumber}${plan?.planCode ? ` • Plan ID ${plan.planCode}` : ""}`
        : "";

      const nextDueDate = getNextDueDate(
        order,
        plan,
        nextDueIndex(order.date || order.createdAt, activeFreq, transactions),
      );

      return {
        id: String(order.id),
        planName,
        amountPerDay: `₹${planAmount}`,
        nextDueDate,
        progress: String(progressNum),
        status: "active",
        accountNumber,
        paidInstallments: String(paidCount).padStart(2, "0"),
        totalInstallments: String(totalInstallments).padStart(2, "0"),
        paymentReference: order.passbookNumber
          ? `A/C ${order.passbookNumber}`
          : "",
        planStartDate: fmtDateTime(order.createdAt),
        totalPaidAmount: String(totalPaidAmount.toFixed(2)),
        totalPaidGold: totalPaidGold.toFixed(4),
        goldRate,
        durationType: paymentModeJson?.durationType || activeFreq,
        metalType: order.metalType || plan?.metalType || "gold",
        // internal fields for filter/sort (not exposed but used below)
        _activeFreq: activeFreq,
        _planAmountNum: Number(planAmount) || 0,
        _progressNum: progressNum,
        _createdAt: order.createdAt,
      };
    });

    // ── 1. FILTER by plan frequency ───────────────────────────
    if (chit_filter !== "all") {
      myChits = myChits.filter((chit) => {
        const freq = chit._activeFreq.toLowerCase();
        if (chit_filter === "scheduled") {
          return ["daily", "weekly", "monthly"].includes(freq);
        }
        if (chit_filter === "flexible") {
          return freq === "flexible";
        }
        if (chit_filter === "onetime") {
          return ["onetime", "one_time", "yearly"].includes(freq);
        }
        return true;
      });
    }

    // ── 2. SEARCH by planName or accountNumber ────────────────
    if (search.trim()) {
      const keyword = search.trim().toLowerCase();
      myChits = myChits.filter(
        (chit) =>
          chit.planName.toLowerCase().includes(keyword) ||
          chit.accountNumber.toLowerCase().includes(keyword) ||
          chit.durationType.toLowerCase().includes(keyword),
      );
    }

    // ── 3. SORT ───────────────────────────────────────────────
    myChits.sort((a, b) => {
      switch (sort_by) {
        case "oldest":
          return new Date(a._createdAt) - new Date(b._createdAt);
        case "amount_high":
          return b._planAmountNum - a._planAmountNum;
        case "amount_low":
          return a._planAmountNum - b._planAmountNum;
        case "progress_high":
          return b._progressNum - a._progressNum;
        case "progress_low":
          return a._progressNum - b._progressNum;
        case "newest":
        default:
          return new Date(b._createdAt) - new Date(a._createdAt);
      }
    });

    // ── Remove internal fields before response ────────────────
    myChits = myChits.map(
      ({ _activeFreq, _planAmountNum, _progressNum, _createdAt, ...chit }) =>
        chit,
    );

    // ── Build recentTransactions ──────────────────────────────
    // Filter transactions to only orders remaining after filter/search
    const filteredOrderIds = new Set(myChits.map((c) => c.id));

    const allTransactions = orders
      .filter((order) => filteredOrderIds.has(String(order.id)))
      .flatMap((order) => {
        const plan = order.schemeId ? planMap[order.schemeId] : null;
        const planName = plan
          ? `${(plan.planName || "").trim()}`
          : order.passbookNumber || "";

        return (order.transactions || []).map((t, idx) => ({
          id: String(t.id),
          title: planName,
          installment: `Installment ${String(idx + 1).padStart(2, "0")} • ${fmtDate(t.paidDate)}`,
          date: t.paidDate ? new Date(t.paidDate).toISOString().split("T")[0] : "",
          amount: `₹${Number(t.amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
          status: "Paid",
          transactionId: `Transaction ID: ${txnRefOf(t)}`,
          paymentMethod: methodOf(t, order),
          orderId: String(order.id),
          orderPassbook: order.passbookNumber || "",
          weight: `${txWeight(t).toFixed(4)} g`,
          goldRate: t.todayRate ? `₹${t.todayRate}` : "",
        }));
      });

    allTransactions.sort((a, b) => (a.date < b.date ? 1 : -1));

    return res.status(200).json({
      text: "Success",
      data: {
        myChits,
        chitSummary,
        recentTransactions: allTransactions,
        langData: getLangData(lang),
        // send back available filter/sort options for frontend
        filterOptions: {
          filters: [
            { label: "All", value: "all" },
            { label: "Daily / Weekly / Monthly", value: "scheduled" },
            { label: "Flexible", value: "flexible" },
            { label: "OneTime", value: "onetime" },
          ],
          sortOptions: [
            { label: "Newest First", value: "newest" },
            { label: "Oldest First", value: "oldest" },
            { label: "Amount: High to Low", value: "amount_high" },
            { label: "Amount: Low to High", value: "amount_low" },
            { label: "Progress: High to Low", value: "progress_high" },
            { label: "Progress: Low to High", value: "progress_low" },
          ],
        },
      },
    });
  } catch (err) {
    console.error("app-chit-my-schemes error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ── API 2: Ledger detail ────────────────────────────────────
router.post(
  "/app-chit-customer-ledger-detail",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { user_id, id, chit_close_detail, lang = "en" } = req.body;

      if (!user_id || !id) {
        return res.status(400).json({
          text: "Error",
          message: "user_id and id are required.",
        });
      }

      const cleanUserId = Number(user_id);
      const cleanOrderId = Number(id);

      // ── 1. Fetch user ─────────────────────────────────────────
      const user = await prisma.amigoUsers.findFirst({
        where: { id: cleanUserId },
        select: { id: true, fullName: true, status: true },
      });

      if (!user) {
        return res
          .status(404)
          .json({ text: "Error", message: "User not found." });
      }

      // ── 2. Fetch chit order with transactions ─────────────────
      const chitOrder = await prisma.amigoChitOrder.findFirst({
        where: { id: cleanOrderId, userId: cleanUserId },
        include: {
          transactions: {
            orderBy: [{ paidDate: "asc" }, { id: "asc" }],
          },
        },
      });

      if (!chitOrder) {
        return res
          .status(404)
          .json({ text: "Error", message: "Chit order not found." });
      }

      // ── 3. Fetch plan details ─────────────────────────────────
      const chitPlan = await prisma.amigoChitPlan.findFirst({
        where: { id: chitOrder.schemeId },
      });

      // ── 4. Parse plan frequency + amounts ────────────────────
      const frequencyAmounts =
        typeof chitPlan?.frequencyAmounts === "string"
          ? JSON.parse(chitPlan.frequencyAmounts)
          : chitPlan?.frequencyAmounts || {};

      const paymentModeJson =
        typeof chitOrder.paymentMode === "string"
          ? JSON.parse(chitOrder.paymentMode)
          : chitOrder.paymentMode || {};

      // ✅ Get freq from paymentMode first, fallback to plan
      const freq =
        paymentModeJson?.durationType ||
        chitPlan?.planFrequency?.[0] ||
        "flexible";

      // ── 5. Fetch live gold rate ───────────────────────────────
      let goldRate = "0";
      try {
        goldRate = String((await getMcxRates()).gold["24K"] || "0");
      } catch (e) {
        console.warn("Rate fetch failed:", e.message);
      }

      // ── 6. Compute transaction totals ─────────────────────────
      const transactions = chitOrder.transactions || [];
      const totalPaidAmount = transactions.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0,
      );
      const totalPaidGold = transactions.reduce((sum, t) => sum + txWeight(t), 0);

      const installmentsPaid = transactions.length;

      // ── 7. Compute plan amount per installment ────────────────
      const planFreq = freq; // ✅ use freq from paymentMode
      const freqConfig = frequencyAmounts[planFreq] || {};
      const planAmount = Number(chitOrder.totalPayable || 0);

      // ── 7b. Chit type (subscription = automatic, else manual) ─
      const paymentMethod = String(
        paymentModeJson?.paymentMethod || freqConfig?.paymentMethod || "",
      )
        .trim()
        .toLowerCase();
      const chit_type = paymentMethod.startsWith("auto")
        ? "subscription"
        : "manual";

      // ── 8-9. Duration and dates ───────────────────────────────
      const isScheduled = ["daily", "weekly", "monthly"].includes(freq);
      const defaultCount = { daily: 330, weekly: 52, monthly: 11 }[freq] || 1;
      const duration_period = isScheduled
        ? getTotalInstallments(paymentModeJson, chitOrder, defaultCount)
        : 1;

      const totalPayable = Number(chitOrder.totalPayable || 0);
      const pendingAmount = Math.max(0, totalPayable - totalPaidAmount);

      const months = isScheduled
        ? 0
        : Number(paymentModeJson?.durationPeriod || freqConfig.duration || 0);
      const maturity =
        chitOrder.date && (isScheduled || months > 0)
          ? addPeriods(
            chitOrder.date,
            isScheduled ? freq : "monthly",
            isScheduled ? duration_period : months,
          )
          : null;

      const planStarted = toDMY(chitOrder.date);
      const maturityDate = toDMY(maturity);
      const lapseDate = maturity ? toDMY(addPeriods(maturity, "monthly", 1)) : "01-01-1970";
      const unit = { daily: "Days", weekly: "Weeks", monthly: "Months" }[freq];
      const planDuration = isScheduled
        ? `${duration_period} ${unit}`
        : months > 0 ? `${months} Months` : "";

      // ── 10. Plan type label ───────────────────────────────────
      const planTypeLabel = chitPlan?.planType
        ? ` ${chitPlan.planType.charAt(0).toUpperCase() + chitPlan.planType.slice(1)} Plan`
        : " Cash Plan";

      // ── 11. Flexible plan flag ────────────────────────────────
      const isFlexible = ["flexible", "onetime"].includes(planFreq) ? "1" : "0";

      // ── 12. Show gold summary flag ────────────────────────────
      const showGoldSummary = chitPlan?.planType === "weight" ? "1" : "";

      // ── 13. Alert maturity ────────────────────────────────────
      let alertMaturity = "0";
      if (maturity) {
        const diffDays = Math.ceil((maturity - new Date()) / 86400000);
        if (diffDays >= 0 && diffDays <= 30) alertMaturity = "1";
      }

      // ── 14. Build transaction_data ────────────────────────────
      const passbook = chitOrder.passbookNumber || "";
      let paidSoFar = 0;

      const paidRows = transactions.map((t, index) => {
        paidSoFar += Number(t.amount || 0);
        return {
          s_no: String(index + 1),          // installment number
          installment_no: `${passbook}-${String(index + 1).padStart(2, "0")}`,
          paid_status: 1,
          paid_amount: String(Number(t.amount || 0)),
          gold_weight: txWeight(t).toFixed(4),
          gold_rate: String(Number(t.todayRate || 0)),
          payment_method: methodOf(t, chitOrder),
          transaction_id: txnRefOf(t),
          balance_amount: String(Math.max(0, totalPayable - paidSoFar)),
          date: toDMY(t.paidDate),          // paid date
          amount: String(Number(t.amount || 0)),
        };
      });

      const dueRows = [];
      if (isScheduled && chitOrder.date && ["active", "1"].includes(chitOrder.status)) {
        const each = Number(paymentModeJson.instalmentAmount || chitOrder.instalmentAmount || 0);
        let slot = nextDueIndex(chitOrder.date, freq, transactions);
        for (let n = installmentsPaid + 1; n <= duration_period; n++, slot++) {
          dueRows.push({
            s_no: String(n),
            installment_no: `${passbook}-${String(n).padStart(2, "0")}`,
            paid_status: 0,
            paid_amount: "0",
            gold_weight: "0.0000",
            gold_rate: "0",
            payment_method: "",
            transaction_id: "",
            balance_amount: String(pendingAmount),
            date: toDMY(addPeriods(chitOrder.date, freq, slot)), // due date
            amount: String(each),
          });
        }
      }

      const transaction_data = [...paidRows, ...dueRows];

      // ── 15. Build ledger_data ─────────────────────────────────
      const ledger_data = {
        id: String(chitOrder.id),
        customer_name: user.fullName || "Admin",
        plan_name: chitPlan?.planName || "",
        passbook_name: chitOrder.passbookNumber || "",
        account_number: chitOrder.passbookNumber || "",
        payment_mode: displayPaymentMethod(paymentModeJson?.type),
        installments_paid:
          installmentsPaid > 0 ? `${installmentsPaid}/${duration_period}` : "-",
        plan_amount: String(planAmount),
        plan_type: planTypeLabel,
        paid_amount: String(totalPaidAmount),
        pending_amount: pendingAmount > 0 ? String(pendingAmount) : "-",
        payable_amount: String(totalPaidAmount),
        plan_started: planStarted,
        maturity_date: maturityDate,
        lapse_date: lapseDate,
        status: chitOrder.status || "",
        gift_status: "No",
        bonus_gold: "",
        total_gold: totalPaidGold.toFixed(4),
        show_advance_amount: "",
        showGoldrate: "1",
        showGoldSummary: showGoldSummary,
        eGold: "",
        flexiblePlan: isFlexible,
        gold_rate: goldRate,
        paid_gold: totalPaidGold.toFixed(4),
        showInstallments: "0",
        SlipGoldTitle: "",
        plan_benefits: chitPlan?.benefits || "",
        plan_duration: planDuration,
        alertMaturity: alertMaturity,
        // ✅ read from paymentMode first, fallback to freqConfig
        minimum_amount_to_pay: paymentModeJson?.instalmentAmount
          ? String(paymentModeJson.instalmentAmount)
          : freqConfig?.minAmount
            ? String(freqConfig.minAmount)
            : "",
        chit_status:
          chitOrder.status === "active"
            ? t("active", lang)
            : chitOrder.status === "1"
              ? t("active", lang)
              : chitOrder.status === "pending"
                ? "Pending"
                : chitOrder.status === "0"
                  ? "Closed" // ← add this
                  : "-",
      };

      // ── 16. Return response ───────────────────────────────────
      return res.status(200).json({
        text: "Fetched successfully",
        data: {
          chit_type,
          ledger_data,
          transaction_data,
          advanced_transaction_data: [],
          total_amount: String(totalPaidAmount),
          advanced_amount: "0",
          grand_total: String(totalPaidAmount),
        },
      });
    } catch (err) {
      console.error("app-chit-customer-ledger-detail error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

function getLangData(lang = "en") {
  return {
    view_ledger_data_login_here: t("view_ledger_data_login_here", lang),
    my_ledger: t("my_ledger", lang),
    name: t("name", lang),
    ledger: t("ledger", lang),
    view_details: t("view_details", lang),
    plan_start_date: t("plan_start_date", lang),
    grand_total: t("grand_total", lang),
    closechit: t("closechit", lang),
  };
}

const SELL_ACK_PURPOSES = {
  gold: "sell_gold_sent_acknowledgement",
  silver: "sell_silver_sent_acknowledgement",
};
const ADMIN_SELL_PURPOSE = "admin_sell_gold_received_notify";

function logNotifyResult(label, result) {
  if (!result?.success) {
    console.error(
      `${label} FAILED:`,
      result?.message || result?.error || "",
      JSON.stringify(result?.deliveryErrors || []),
    );
  } else if (result?.deliveryErrors?.length) {
    console.warn(
      `${label} partially sent:`,
      JSON.stringify(result.deliveryErrors),
    );
  } else {
    console.log(`${label} sent via:`, result.deliveryMethod);
  }
}

async function sendSellRequestNotifications({
  user,
  order,
  orderNo,
  metalType, // "gold" | "silver"
  sellGrams,
  sellAmount,
  invoicePdf,
  deviceInfo = {},
}) {
  const metal = metalType === "silver" ? "silver" : "gold";
  const metalLabel = metal === "silver" ? "Silver" : "Gold";
  const customerName = user.fullName || "";
  const mobile = user.phoneNumber || "";
  const weightText = `${sellGrams} g`;
  const amountText = String(sellAmount);
  const finalOrderNo = String(order.orderNo || orderNo || "");

  // ── 1. Customer template (WhatsApp / SMS / Email) + invoice PDF ──
  try {
    const result = await sendNotification({
      message_type: "template",
      purpose: SELL_ACK_PURPOSES[metal],
      userId: Number(user.id),
      email: user.email || undefined,
      mobileNumber: mobile || undefined,
      values: {
        GRAMS: String(sellGrams),
        ORDER_ID: finalOrderNo,
        ORDER_NO: finalOrderNo, // also used for the WhatsApp PDF filename
        MOBILE_NUMBER: mobile,
        WEIGHT: weightText,
        AMOUNT: amountText, // the template already prints the ₹
        BUTTON_SUFFIX: finalOrderNo, // only used if the WhatsApp button has a {{1}} URL
      },
      applicationType: "customer_application",
      source: deviceInfo,
      attachments: invoicePdf
        ? [
          {
            filename: `Invoice-${finalOrderNo}.pdf`,
            content: invoicePdf,
            contentType: "application/pdf",
          },
        ]
        : [],
      invoicePdf: invoicePdf || null,
    });
    logNotifyResult("Sell customer template", result);
  } catch (err) {
    console.error("Sell customer template exception:", err.message);
  }

  // ── 2. Customer push ──
  try {
    const result = await sendNotification({
      message_type: "push",
      purpose: SELL_ACK_PURPOSES[metal],
      userId: Number(user.id),
      values: {
        NAME: customerName,
        GRAMS: String(sellGrams),
        ORDER_NO: finalOrderNo,
        METAL: metalLabel,
        WEIGHT: String(sellGrams),
        AMOUNT: amountText,
        STATUS: String(order.orderStatus || order.paymentStatus || "pending"),
      },
      data: {
        orderId: String(order.id),
        orderNo: finalOrderNo,
        type: "DIGIGOLD_SELL_ORDER_CREATED",
        metal,
      },
      applicationType: "customer_application",
      source: deviceInfo,
    });
    logNotifyResult("Sell customer push", result);
  } catch (err) {
    console.error("Sell customer push exception:", err.message);
  }

  // ── 3. Admin WhatsApp (no invoice PDF) ──
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const todayCount = await prisma.digigoldOrder.count({
      where: {
        orderType: "sell",
        metalType: { in: [metal, metal.toUpperCase()] },
        createdAt: { gte: startOfToday },
      },
    });

    const adminAmount = `₹${amountText}`;

    const result = await sendNotification({
      message_type: "template",
      purpose: ADMIN_SELL_PURPOSE,
      // No userId on purpose: the same message goes to every admin number
      // and must not pick up the customer's profile values.
      values: {
        // named placeholders
        GOLD_OR_SILVER: metalLabel,
        TODAY_SELL_COUNT: `#${todayCount}`,
        ADMIN_USERNAME: "Admin",
        // fields the service infers from the template labels
        ORDER_NO: finalOrderNo,
        MOBILE_NUMBER: mobile,
        // plain names
        CUSTOMER_NAME: customerName,
        ORDER_ID: finalOrderNo,
        WEIGHT: weightText,
        AMOUNT: adminAmount,
        // positional {{1}}..{{5}}
        1: customerName,
        2: finalOrderNo,
        3: mobile,
        4: weightText,
        5: adminAmount,
        BUTTON_SUFFIX: finalOrderNo,
      },
      source: deviceInfo,
      sendAdminNotification: true, // sends to the admin WhatsApp numbers
      adminOnly: true, // skips customer channels for this call
    });
    logNotifyResult("Sell admin notification", result);
  } catch (err) {
    console.error("Sell admin notification exception:", err.message);
  }

  // Admin web push (fire-and-forget)
  notifyAdminOrderEvent("SELL", {
    customerName,
    metal,
    amount: sellAmount,
    grams: sellGrams,
    mobile,
    orderNo: finalOrderNo,
  });
}

router.post("/app-sell-gold", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      amount = "",
      gold = "",
      type,
      device_diagnostics_info = {},
    } = req.body;

    const metal_type = String(type || "").toLowerCase();
    const metal_type_db = metal_type.toUpperCase();

    if (!user_id || !metal_type) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id and type are required." });
    }

    const cleanUserId = Number(user_id);

    // ── 1. Fetch user + config + live rate in parallel ─────────
    const [
      user,
      bankDetails,
      kycDetails,
      withdrawalLimit,
      redeemSettings,
      mcxRates,
    ] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId } }),
      prisma.amigoUserBank.findFirst({ where: { userId: cleanUserId } }),
      prisma.amigoUserKyc.findFirst({ where: { userId: cleanUserId } }),
      prisma.amigoWithdrawalLimitList.findFirst({
        where: { userId: cleanUserId },
      }),
      prisma.amigoRedeemSettings.findFirst({ where: { id: 1 } }),
      getMcxSellRates(),
    ]);

    if (!user) {
      return res
        .status(404)
        .json({ text: "Error", message: "User not found." });
    }

    if (!redeemSettings) {
      return res
        .status(500)
        .json({ text: "Error", message: "Redeem settings not configured." });
    }

    // ── 2. Pick rate (MCX SELL) ────────────────────────────────
    const userSaveOrderSell = await prisma.digigoldOrder.findFirst({
      where: {
        userId: cleanUserId,
        metalType: { in: ["gold", "GOLD"] },
        orderType: { in: ["save", "sip"] },
      },
      orderBy: { id: "asc" },
      select: { caratType: true },
    });

    const savedCaratSell = userSaveOrderSell?.caratType || "24K";
    const goldSellRate = mcxRates.gold[savedCaratSell] || mcxRates.gold["24K"];
    const baseSilverRate = mcxRates.silver;
    const currentRate = metal_type === "silver" ? baseSilverRate : goldSellRate;

    if (!currentRate) {
      return res
        .status(500)
        .json({ text: "Error", message: "Live rate not available." });
    }

    // ── 3. Bank details check ──────────────────────────────────
    const hasBank =
      bankDetails?.bankAcountHolderName?.trim() &&
      bankDetails?.bankIfscCode?.trim() &&
      bankDetails?.bankAccountNumber?.trim();

    if (!hasBank) {
      return res.status(200).json({
        text: "Error",
        message: "Need Bank Account Details. Please update in account section",
      });
    }

    // ── 4. KYC variables ───────────────────────────────────────
    const filled = (v) => (typeof v === "string" ? v.trim().length > 0 : !!v);

    const hasAadhar =
      filled(kycDetails?.aadharNumber) ||
      (filled(kycDetails?.aadharNumberFrontPhoto) &&
        filled(kycDetails?.aadharNumberBackPhoto));

    const hasPan =
      filled(kycDetails?.panNumber) ||
      (filled(kycDetails?.panNumberFrontPhoto) &&
        filled(kycDetails?.panNumberBackPhoto));

    // ── 5. Compute user wallet balance ─────────────────────────
    const totals = await getWalletTotals(prisma, cleanUserId);
    const totalWalletGrams = totals[metal_type]?.grams ?? 0;

    // ── 6. Compute grams and amount based on input type ────────
    let sellGrams = 0;
    let sellAmount = 0;
    const inputIsCash = amount !== "" && Number(amount) > 0;

    if (inputIsCash) {
      sellGrams = parseFloat((Number(amount) / currentRate).toFixed(4));
      sellAmount = Math.round(Number(amount));

      if (sellGrams > totalWalletGrams) {
        return res.status(200).json({
          text: "Error",
          message: `Insufficient balance. ₹${amount} requires ${sellGrams}g but your wallet has ${totalWalletGrams.toFixed(4)}g`,
        });
      }
    } else if (gold !== "" && Number(gold) > 0) {
      sellGrams = parseFloat(Number(gold).toFixed(4));
      sellAmount = Math.round(sellGrams * currentRate);

      if (sellGrams > totalWalletGrams) {
        return res.status(200).json({
          text: "Error",
          message: `${metal_type === "silver" ? "Silver" : "Gold"} should not be greater than your wallet (${totalWalletGrams.toFixed(4)}g)`,
        });
      }
    } else {
      return res.status(200).json({
        text: "Error",
        message:
          metal_type === "silver"
            ? "Silver should be entered"
            : "Gold should be entered",
      });
    }

    // ── 6b. KYC restriction check ──────────────────────────────
    const restrictionType =
      metal_type === "silver" ? "SELL_SILVER" : "SELL_GOLD";

    const kycSettings = await prisma.amigoKycSettings.findUnique({
      where: { type: restrictionType },
    });

    if (
      kycSettings &&
      Number(kycSettings.kycMandatory) === 1 &&
      sellAmount > Number(kycSettings.minimumAmount)
    ) {
      const missing = [];
      if (kycSettings.aadhaarMandatory && !hasAadhar) missing.push("Aadhaar");
      if (kycSettings.panMandatory && !hasPan) missing.push("PAN");
      if (kycSettings.bankMandatory && !hasBank) missing.push("Bank");

      if (missing.length) {
        return res.status(200).json({
          text: "Error",
          message: `Please complete ${missing.join(", ")} verification to sell above ₹${Number(kycSettings.minimumAmount)}`,
          data: { redirect: "kyc", navigate: "kyc", missing_kyc: missing },
        });
      }
    }

    // ── 7. Withdrawal limit check ──────────────────────────────
    if (withdrawalLimit) {
      const now = new Date();
      const dayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const weekStart = new Date(dayStart);
      weekStart.setDate(dayStart.getDate() - dayStart.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 7);

      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

      const rangeStart = weekStart < monthStart ? weekStart : monthStart;
      const rangeEnd = weekEnd > monthEnd ? weekEnd : monthEnd;

      const previousRequests = await prisma.amigoWithdrawalRequests.findMany({
        where: {
          userId: cleanUserId,
          created: { gte: rangeStart, lt: rangeEnd },
          withdrawalStatus: { notIn: [2] },
        },
        select: { amount: true, created: true },
      });

      const sumBetween = (from, to) =>
        previousRequests
          .filter((r) => r.created >= from && r.created < to)
          .reduce((sum, r) => sum + Number(r.amount || 0), 0);

      const limits = [
        {
          name: "Daily",
          limit: withdrawalLimit.dailyLimit,
          used: sumBetween(dayStart, dayEnd),
        },
        {
          name: "Weekly",
          limit: withdrawalLimit.weeklyLimit,
          used: sumBetween(weekStart, weekEnd),
        },
        {
          name: "Monthly",
          limit: withdrawalLimit.monthlyLimit,
          used: sumBetween(monthStart, monthEnd),
        },
      ];

      for (const { name, limit, used } of limits) {
        if (limit > 0 && used + sellAmount > limit) {
          const remaining = Math.max(limit - used, 0);
          return res.status(200).json({
            text: "Error",
            message: `${name} withdrawal limit reached. Limit ₹${limit}, remaining ₹${remaining}`,
          });
        }
      }
    }

    // ── 8 & 9. Min/max validation ──────────────────────────────
    if (metal_type === "gold") {
      if (inputIsCash) {
        const minAmt = Number(redeemSettings?.minimumSellGoldAmount || 0);
        const maxAmt = Number(redeemSettings?.maximumSellGoldAmount || 0);
        if (minAmt > 0 && sellAmount < minAmt)
          return res.status(200).json({
            text: "Error",
            message: `Gold sell amount should not be less than ₹${minAmt}`,
          });
        if (maxAmt > 0 && sellAmount > maxAmt)
          return res.status(200).json({
            text: "Error",
            message: `Gold sell amount should not be greater than ₹${maxAmt}`,
          });
      } else {
        const minWeight = Number(redeemSettings?.minimumSellGoldWeight || 0);
        const maxWeight = Number(redeemSettings?.maximumSellGoldWeight || 0);
        if (minWeight > 0 && sellGrams < minWeight)
          return res.status(200).json({
            text: "Error",
            message: `Gold should not be less than (${minWeight}g)`,
          });
        if (maxWeight > 0 && sellGrams > maxWeight)
          return res.status(200).json({
            text: "Error",
            message: `Gold should not be greater than (${maxWeight}g)`,
          });
      }
    }

    if (metal_type === "silver") {
      if (inputIsCash) {
        const minAmt = Number(redeemSettings?.minimumSellSilverAmount || 0);
        const maxAmt = Number(redeemSettings?.maximumSellSilverAmount || 0);
        if (minAmt > 0 && sellAmount < minAmt)
          return res.status(200).json({
            text: "Error",
            message: `Silver sell amount should not be less than ₹${minAmt}`,
          });
        if (maxAmt > 0 && sellAmount > maxAmt)
          return res.status(200).json({
            text: "Error",
            message: `Silver sell amount should not be greater than ₹${maxAmt}`,
          });
      } else {
        const minWeight = Number(redeemSettings?.minimumSellSilverWeight || 0);
        const maxWeight = Number(redeemSettings?.maximumSellSilverWeight || 0);
        if (minWeight > 0 && sellGrams < minWeight)
          return res.status(200).json({
            text: "Error",
            message: `Silver should not be less than (${minWeight}g)`,
          });
        if (maxWeight > 0 && sellGrams > maxWeight)
          return res.status(200).json({
            text: "Error",
            message: `Silver should not be greater than (${maxWeight}g)`,
          });
      }
    }

    // ── 10. GST + totals ───────────────────────────────────────
    const taxAmount = 0;
    const grandTotal = parseFloat((sellAmount + taxAmount).toFixed(2));

    // ── 11. Generate order number ──────────────────────────────
    let orderNo = "";

    // ── 12-14. Order + wallet debit + withdrawal request ───────
    const order = await prisma.$transaction(async (tx) => {
      // Row-level lock via a no-op update to serialize concurrent sells
      await tx.amigoUsers.update({
        where: { id: cleanUserId },
        data:
          metal_type_db === "SILVER"
            ? { silverSavings: { increment: 0 } }
            : { goldSavings: { increment: 0 } },
      });

      // Re-check balance inside the transaction using the shared utility
      const lockedTotals = await getWalletTotals(tx, cleanUserId);
      const lockedWalletGrams = lockedTotals[metal_type]?.grams ?? 0;

      if (sellGrams > lockedWalletGrams) {
        const balanceErr = new Error(
          `Insufficient balance. Your wallet has ${lockedWalletGrams.toFixed(4)}g`,
        );
        balanceErr.userFacing = true;
        throw balanceErr;
      }

      // Generate a unique request number from invoice settings.
      const invoiceTitleValue =
        metal_type === "silver"
          ? "digisilver_sell_order"
          : "digigold_sell_order";

      const invoiceSettings = await tx.amigoChitOrderPrefix.findFirst({
        where: { titleValue: invoiceTitleValue },
      });

      if (!invoiceSettings) {
        throw new Error(`Invoice settings not found: ${invoiceTitleValue}`);
      }

      // Increment atomically and get the updated counter.
      const updatedSettings = await tx.amigoChitOrderPrefix.update({
        where: { id: invoiceSettings.id },
        data: {
          currentNumber: { increment: 1 },
        },
      });

      const startingNumber = Number(invoiceSettings.startingNumber || 1);

      // Handle the configured starting number.
      const nextNumber = Math.max(
        Number(updatedSettings.currentNumber),
        startingNumber,
      );

      if (nextNumber !== Number(updatedSettings.currentNumber)) {
        await tx.amigoChitOrderPrefix.update({
          where: { id: invoiceSettings.id },
          data: { currentNumber: nextNumber },
        });
      }

      orderNo = buildRequestNumber(invoiceSettings, nextNumber, new Date());

      const createdOrder = await tx.digigoldOrder.create({
        data: {
          userId: cleanUserId,
          orderNo,
          orderType: "sell",
          metalType: metal_type_db,
          goldRate: currentRate,
          goldGrams: sellGrams,
          amount: sellAmount,
          gst: taxAmount,
          totalAmount: grandTotal,
          paymentType: "manual",
          paymentStatus: "pending",
          orderStatus: "pending",
        },
      });

      await tx.digiWalletTransaction.create({
        data: {
          userId: cleanUserId,
          transactionId: await generateTxnId(tx), // from Prefix Management -> TRANSACTION
          metalType: metal_type_db,
          txnType: "wallet_amount",
          creditType: "debit",
          goldGrams: -sellGrams,
          amount: -sellAmount,
          goldRate: currentRate,
          balanceAfter: lockedWalletGrams - sellGrams,
          interestBaseAfter: 0,
          orderType: "sell",
          refOrderId: createdOrder.id,
          item: `Sell ${metal_type_db}`,
          status: "pending",
          notes: JSON.stringify({
            order_id: orderNo,
            action: "sell_pending",
            message: `Sell request ${sellGrams}g of ${metal_type_db} at ₹${currentRate}/g — awaiting admin approval`,
          }),
        },
      });

      await tx.amigoWithdrawalRequests.create({
        data: {
          userId: cleanUserId,
          orderId: createdOrder.id,
          withdrawalStatus: 0,
          amount: String(sellAmount),
          created: new Date(),
        },
      });

      return createdOrder;
    });

    // ── 15. Sync denormalised savings columns ──────────────────
    const [goldBalance, silverBalance] = await Promise.all([
      getWalletTotals(prisma, cleanUserId).then((t) => t.gold.grams),
      getWalletTotals(prisma, cleanUserId).then((t) => t.silver.grams),
    ]);
    // ↑ One call is enough; kept as two awaits to match original shape.
    // Optionally: const postTotals = await getWalletTotals(prisma, cleanUserId);
    //             const goldBalance = postTotals.gold.grams;
    //             const silverBalance = postTotals.silver.grams;

    await prisma.amigoUsers.update({
      where: { id: cleanUserId },
      data:
        metal_type_db === "SILVER"
          ? { silverSavings: silverBalance }
          : { goldSavings: goldBalance },
    });

    // ── User activity ──────────────────────────────────────────
    try {
      await createUserActivity({
        activityType:
          metal_type === "gold"
            ? inputIsCash
              ? "SELLGOLD_CASH_ORDER"
              : "SELLGOLD_WEIGHT_ORDER"
            : inputIsCash
              ? "SELLSILVER_CASH_ORDER"
              : "SELLSILVER_WEIGHT_ORDER",
        userId: cleanUserId,
        orderId: Number(order.id),
        source: device_diagnostics_info,
      });
    } catch (activityErr) {
      console.error("Sell order activity failed:", activityErr.message);
    }

    // ── 16. Invoice + Notifications ────────────────────────────
    let invoicePdf = null;

    const invoiceType =
      metal_type === "silver" ? "digisilver_sell_order" : "digigold_sell_order";

    try {
      invoicePdf = await generateInvoicePdf({
        type: invoiceType,
        data: {
          customerName: user.fullName || "",
          customerId: user.customerId || user.id || "",
          phoneNumber: user.phoneNumber || "",
          email: user.email || "",
          address: user.address || "",
          invoiceNumber: order.orderNo || orderNo,
          invoiceDate: order.createdAt || new Date(),
          orderNo: order.orderNo || orderNo,
          requestDate: order.createdAt || new Date(),
          metalType: order.metalType || metal_type_db,
          caratType: order.caratType || savedCaratSell || "",
          goldRate: order.goldRate,
          goldGrams: order.goldGrams,
          amount: order.amount,
          gst: order.gst,
          totalAmount: order.totalAmount,
          paymentStatus: order.paymentStatus || "pending",
          orderStatus: order.orderStatus || "pending",
          paymentType: order.paymentType || "manual",
          txnId: order.txnId || "",
          withdrawalStatus: "Pending",
        },
      });
    } catch (invoiceErr) {
      console.error("Sell invoice generation failed:", invoiceErr.message);
    }

    await sendSellRequestNotifications({
      user,
      order,
      orderNo,
      metalType: metal_type,
      sellGrams,
      sellAmount,
      invoicePdf,
      deviceInfo: device_diagnostics_info,
    });

    return res.status(200).json({
      text: "Success",
      message:
        "Requested successfully. Amount will be transferred to your bank account.",
      data: {
        order_id: orderNo,
        sell_grams: String(sellGrams),
        sell_amount: String(sellAmount),
        live_rate: String(currentRate),
        total_wallet_amount: String((goldBalance * goldSellRate).toFixed(2)),
        total_wallet_gold: String(goldBalance.toFixed(4)),
        total_wallet_silver_amount: String(
          (silverBalance * baseSilverRate).toFixed(2),
        ),
        total_wallet_silver: String(silverBalance.toFixed(4)),
      },
    });
  } catch (err) {
    if (err?.userFacing) {
      return res.status(200).json({ text: "Error", message: err.message });
    }
    console.error("app-sell-gold error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post(
  "/app-chit-customer-dues-total-amount",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { user_id, inputdues: dues = [], lang = "en" } = req.body;

      if (!user_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "user_id is required." });
      }

      if (!Array.isArray(dues) || dues.length === 0) {
        return res
          .status(400)
          .json({ text: "Error", message: "dues array is required." });
      }

      // Each due is "orderId#date#amount" — extract the amount (3rd part)
      let totalAmount = 0;

      for (const due of dues) {
        const parts = due.split("#");
        if (parts.length >= 2) {
          const amount = Number(parts[1]); // ← was parts[2], now parts[1]
          if (!isNaN(amount)) totalAmount += amount;
        }
      }

      return res.status(200).json({
        status: true,
        text: "Success",
        message: t("data_fetched_successfully", lang),
        data: {
          total_amount: String(totalAmount),
        },
      });
    } catch (err) {
      console.error("app-chit-customer-dues-total-amount error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.post(
  "/app-chit-customer-form-summary",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        plan_id,
        duration,
        plan_amount: planAmount,
        chit_order_id,
        lang = "en",
      } = req.body;

      if (!user_id || !plan_id) {
        return res.status(400).json({
          text: "Error",
          message: "user_id and plan_id are required.",
        });
      }

      const cleanUserId = Number(user_id);

      // ── 1. Validate user ──────────────────────────────────────
      const user = await prisma.amigoUsers.findFirst({
        where: { id: cleanUserId },
      });

      if (!user) {
        return res
          .status(404)
          .json({ text: "Error", message: "User not found." });
      }

      // ── 2. Fetch plan ─────────────────────────────────────────
      const chitPlan = await prisma.amigoChitPlan.findFirst({
        where: { id: Number(plan_id) },
      });

      if (!chitPlan) {
        return res
          .status(404)
          .json({ text: "Error", message: "Plan not found." });
      }

      // ── 3. Parse frequencyAmounts JSON ────────────────────────
      const frequencyAmounts =
        typeof chitPlan.frequencyAmounts === "string"
          ? JSON.parse(chitPlan.frequencyAmounts)
          : chitPlan.frequencyAmounts || {};

      // ── 4. Resolve frequency ──────────────────────────────────
      const freq = (
        duration ||
        chitPlan.planFrequency?.[0] ||
        ""
      ).toLowerCase();

      if (!freq) {
        return res.status(400).json({
          text: "Error",
          message: "duration is required.",
        });
      }

      // ── 5. Get freqConfig — defined at top level scope ────────
      const freqConfig = frequencyAmounts[freq];

      if (!freqConfig) {
        return res.status(400).json({
          text: "Error",
          message: `Frequency "${freq}" not available for this plan.`,
        });
      }

      // ── 6. Resolve payment amount ─────────────────────────────
      let plan_payment_amount = 0;

      if (chit_order_id) {
        // From existing chit order
        const chitOrder = await prisma.amigoChitOrder.findFirst({
          where: { id: Number(chit_order_id), userId: cleanUserId },
        });

        if (!chitOrder) {
          return res.status(404).json({
            text: "Error",
            message: "Chit order not found for this user.",
          });
        }

        plan_payment_amount = Number(chitOrder.totalPayable || 0);
      } else {
        // From request body
        plan_payment_amount = Number(planAmount || 0);

        if (!plan_payment_amount) {
          return res.status(400).json({
            text: "Error",
            message: "planAmount is required.",
          });
        }

        // ── 7. Validate amount against freqConfig ─────────────
        if (freq === "flexible" || freq === "onetime") {
          if (
            plan_payment_amount < Number(freqConfig.minAmount || 0) ||
            (Number(freqConfig.maxAmount) > 0 &&
              plan_payment_amount > Number(freqConfig.maxAmount))
          ) {
            return res.status(400).json({
              text: "Error",
              message: `Amount must be between ${freqConfig.minAmount} and ${freqConfig.maxAmount}.`,
            });
          }
        } else {
          // daily / weekly / monthly
          if (freqConfig.customAmount) {
            if (
              plan_payment_amount < Number(freqConfig.minAmount || 0) ||
              plan_payment_amount > Number(freqConfig.maxAmount || 0)
            ) {
              return res.status(400).json({
                text: "Error",
                message: `Amount must be between ${freqConfig.minAmount} and ${freqConfig.maxAmount}.`,
              });
            }
          } else {
            // Must match one of fixed amounts[]
            const validAmounts = (freqConfig.amounts || []).map(Number);
            if (!validAmounts.includes(plan_payment_amount)) {
              return res.status(400).json({
                text: "Error",
                message: `Amount must be one of: ${validAmounts.join(", ")}.`,
              });
            }
          }
        }
      }

      // ── 8. Get duration from freqConfig ───────────────────────
      // ── 8. Get duration from freqConfig ───────────────────────
      const durationInMonths = Number(freqConfig.duration || 0);

      let duration_period = 0;
      let duration_period_type = "";

      if (freq === "daily") {
        // ✅ fallback to 11 months if no duration set
        const months = durationInMonths || 11;
        duration_period = months * 30;
        duration_period_type = "Days";
      } else if (freq === "weekly") {
        const months = durationInMonths || 11;
        duration_period = months * 4;
        duration_period_type = "Weeks";
      } else if (freq === "monthly") {
        duration_period = durationInMonths || 11;
        duration_period_type = "Months";
      } else if (freq === "flexible" || freq === "onetime") {
        duration_period = 1;
        duration_period_type = "Payment";
      } else {
        return res.status(400).json({
          text: "Error",
          message: `Unsupported frequency: ${freq}`,
        });
      }

      // ── 9. Build summary ──────────────────────────────────────
      const target_amount = plan_payment_amount * duration_period;
      const plan_duration_text = `${duration_period} ${duration_period_type}`;

      const summary = [
        {
          key: "plan_name",
          name: t("plan_name", lang),
          value: chitPlan.planName,
        },
        {
          key: "plan_type",
          name: "Plan Type",
          value: `${chitPlan.metalType} ${chitPlan.purity || ""}`.trim(),
        },
        {
          key: "duration",
          name: t("duration", lang),
          value: plan_duration_text,
        },
        {
          key: "amount",
          name: "Amount",
          value: String(plan_payment_amount),
        },
      ];

      const content = `Your ${freq} targeted amount is ${plan_payment_amount}`;

      // ── 10. Return response ───────────────────────────────────
      return res.status(200).json({
        text: "Summary Fetched Successfully",
        data: {
          target: String(target_amount),
          summary,
          content,
        },
      });
    } catch (err) {
      console.error("app-chit-customer-form-summary error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

const chitFormFields = upload.fields([
  { name: "photo", maxCount: 1 },
  { name: "aadhar_card_front", maxCount: 1 },
  { name: "aadhar_card_back", maxCount: 1 },
  { name: "pan_card_front", maxCount: 1 },
  { name: "pan_card_back", maxCount: 1 },
]);

const formatBirthday = (birthday) => {
  if (!birthday) return null;
  if (birthday.includes("/")) {
    const [d, m, y] = birthday.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return String(birthday).substring(0, 10);
};
const chitUpload = (req, res, next) =>
  chitFormFields(req, res, (err) => {
    if (err) {
      return res.status(400).json({ text: "Error", message: err.message, code: err.code, field: err.field });
    }
    next();
  });

router.post(
  "/app-chit-insert-customer-form-basic-data",
  requireAppUserAuth,
  chitUpload,
  async (req, res) => {
    try {
      const {
        user_id, full_name, whatsapp_number, email, gender, state, birthday,
        address, postal_code, customer_id_type, district, division, city, area,
        nominee_name, nominee_mobile_number, nominee_relationship, nominee_gender,
        nominee_address, nominee_city, nominee_postal_code, nominee_state,
        nominee_country, nominee_district, nominee_division,
        nominee_bank_acount_holder_name, nominee_bank_name, nominee_bank_ifsc_code,
        nominee_bank_account_number, nominee_bank_upi_id,
        bank_acount_holder_name, bank_name, bank_ifsc_code, bank_account_number,
        bank_upi_id, pan_number, aadhar_number,
      } = req.body;

      if (!user_id) {
        return res.status(400).json({ text: "Error", message: "user_id is required." });
      }

      const cleanUserId = Number(user_id);

      const user = await prisma.amigoUsers.findFirst({ where: { id: cleanUserId } });
      if (!user) {
        return res.status(404).json({ text: "Error", message: "User not found." });
      }

      const baseUrl = (process.env.BASE_URL || "https://www.dhandigi.dhandigigold.com")
        .replace(/\/api\/?$/, "");
      const fileUrl = (f) =>
        f?.[0]?.filename ? `${baseUrl}/api/uploads/${f[0].filename}` : null;

      const photo = fileUrl(req.files?.photo);
      const aadharCardFront = fileUrl(req.files?.aadhar_card_front);
      const aadharCardBack = fileUrl(req.files?.aadhar_card_back);
      const panCardFront = fileUrl(req.files?.pan_card_front);
      const panCardBack = fileUrl(req.files?.pan_card_back);

      const ops = [
        // 1. user (name, whatsapp, email, photo)
        photo || full_name || whatsapp_number || email
          ? prisma.amigoUsers.update({
            where: { id: cleanUserId },
            data: {
              ...(full_name && { fullName: full_name }),
              ...(whatsapp_number && { whatsappNumber: whatsapp_number }),
              ...(email && { email }),
              ...(photo && { profilePicture: photo }),
            },
          })
          : null,

        // 2. profile
        birthday || gender
          ? prisma.amigoUserProfile.upsert({
            where: { userId: cleanUserId },
            create: {
              userId: cleanUserId,
              birthday: formatBirthday(birthday),
              gender: gender || null,
            },
            update: {
              ...(birthday && { birthday: formatBirthday(birthday) }),
              ...(gender && { gender }),
            },
          })
          : null,

        // 3. KYC (one block only)
        aadharCardFront || aadharCardBack || panCardFront || panCardBack ||
          pan_number || aadhar_number || customer_id_type
          ? prisma.amigoUserKyc.upsert({
            where: { userId: cleanUserId },
            create: {
              userId: cleanUserId,
              aadharNumber: aadhar_number || null,
              panNumber: pan_number ? pan_number.toUpperCase() : null,
              kycType: customer_id_type || null,
              aadharNumberFrontPhoto: aadharCardFront,
              aadharNumberBackPhoto: aadharCardBack,
              panNumberFrontPhoto: panCardFront,
              panNumberBackPhoto: panCardBack,
              status: "1",
            },
            update: {
              ...(aadhar_number && { aadharNumber: aadhar_number }),
              ...(pan_number && { panNumber: pan_number.toUpperCase() }),
              ...(customer_id_type && { kycType: customer_id_type }),
              ...(aadharCardFront && { aadharNumberFrontPhoto: aadharCardFront }),
              ...(aadharCardBack && { aadharNumberBackPhoto: aadharCardBack }),
              ...(panCardFront && { panNumberFrontPhoto: panCardFront }),
              ...(panCardBack && { panNumberBackPhoto: panCardBack }),
            },
          })
          : null,

        // 4. address
        address || state || postal_code || district || division || city || area
          ? prisma.amigoUserAddress.upsert({
            where: { userId: cleanUserId },
            create: {
              userId: cleanUserId,
              address: address || null,
              state: state || null,
              postalCode: postal_code ? parseInt(postal_code, 10) : null,
              district: district || null,
              division: division || null,
              city: city || null,
              locality: area || null,
            },
            update: {
              ...(address && { address }),
              ...(state && { state }),
              ...(postal_code && { postalCode: parseInt(postal_code, 10) }),
              ...(district && { district }),
              ...(division && { division }),
              ...(city && { city }),
              ...(area && { locality: area }),
            },
          })
          : null,

        // 5. nominee
        nominee_name
          ? prisma.amigoUserNominee.upsert({
            where: { userId: cleanUserId },
            create: {
              userId: cleanUserId,
              nomineeName: nominee_name,
              nomineeGender: nominee_gender || null,
              nomineeMobileNumber: nominee_mobile_number || null,
              nomineeRelationship: nominee_relationship || null,
              nomineeAddress: nominee_address || null,
              nomineeCity: nominee_city || null,
              nomineePostalCode: nominee_postal_code || null,
              nomineeState: nominee_state || null,
              nomineeCountry: nominee_country || null,
              nomineeDistrict: nominee_district || null,
              nomineeDivision: nominee_division || null,
              nomineeBankAcountHolderName: nominee_bank_acount_holder_name || null,
              nomineeBankName: nominee_bank_name || null,
              nomineeBankIfscCode: nominee_bank_ifsc_code || null,
              nomineeBankAccountNumber: nominee_bank_account_number || null,
              nomineeBankUpiId: nominee_bank_upi_id || null,
            },
            update: {
              nomineeName: nominee_name,
              ...(nominee_gender && { nomineeGender: nominee_gender }),
              ...(nominee_mobile_number && { nomineeMobileNumber: nominee_mobile_number }),
              ...(nominee_relationship && { nomineeRelationship: nominee_relationship }),
              ...(nominee_address && { nomineeAddress: nominee_address }),
              ...(nominee_city && { nomineeCity: nominee_city }),
              ...(nominee_postal_code && { nomineePostalCode: nominee_postal_code }),
              ...(nominee_state && { nomineeState: nominee_state }),
              ...(nominee_country && { nomineeCountry: nominee_country }),
              ...(nominee_district && { nomineeDistrict: nominee_district }),
              ...(nominee_division && { nomineeDivision: nominee_division }),
              ...(nominee_bank_acount_holder_name && {
                nomineeBankAcountHolderName: nominee_bank_acount_holder_name,
              }),
              ...(nominee_bank_name && { nomineeBankName: nominee_bank_name }),
              ...(nominee_bank_ifsc_code && { nomineeBankIfscCode: nominee_bank_ifsc_code }),
              ...(nominee_bank_account_number && {
                nomineeBankAccountNumber: nominee_bank_account_number,
              }),
              ...(nominee_bank_upi_id && { nomineeBankUpiId: nominee_bank_upi_id }),
            },
          })
          : null,

        // 6. bank
        bank_acount_holder_name || bank_name || bank_account_number
          ? prisma.amigoUserBank.upsert({
            where: { userId: cleanUserId },
            create: {
              userId: cleanUserId,
              bankAcountHolderName: bank_acount_holder_name || null,
              bankName: bank_name || null,
              bankIfscCode: bank_ifsc_code || null,
              bankAccountNumber: bank_account_number || null,
              bankUpiId: bank_upi_id || null,
            },
            update: {
              ...(bank_acount_holder_name && { bankAcountHolderName: bank_acount_holder_name }),
              ...(bank_name && { bankName: bank_name }),
              ...(bank_ifsc_code && { bankIfscCode: bank_ifsc_code }),
              ...(bank_account_number && { bankAccountNumber: bank_account_number }),
              ...(bank_upi_id && { bankUpiId: bank_upi_id }),
            },
          })
          : null,
      ].filter(Boolean);

      if (ops.length === 0) {
        return res.status(400).json({ text: "Error", message: "No data received to update." });
      }

      await prisma.$transaction(ops);

      return res.status(200).json({
        text: "Success",
        message: "Data Updated Successfully",
      });
    } catch (err) {
      console.error("app-chit-insert-customer-form-basic-data error:", err);
      return res.status(500).json({
        text: "Error",
        message: err.message,
        code: err.code,
        meta: err.meta,
      });
    }
  },
);


router.post("/app-qr-image", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    if (!user_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id is required.",
      });
    }

    const cleanUserId = Number(user_id);

    // ── 1. Validate user ──────────────────────────────────────
    const user = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
    });

    if (!user) {
      return res
        .status(404)
        .json({ text: "Error", message: "User not found." });
    }

    // ── 2. Fetch enabled payment gateway ──────────────────────
    const enabledGateway = await prisma.amigoPaygateway.findFirst({
      where: { status: 1 },
      orderBy: { id: "asc" },
      select: {
        id: true,
        gatewayName: true,
        paymode: true,
        logo: true,
        notes: true,
        keyName: true,
        keyValue: true,
        status: true,
      },
    });

    if (!enabledGateway) {
      return res.status(404).json({
        text: "Error",
        message: "No active payment gateway found.",
      });
    }

    // ── 3. Extract QR image from gateway config ───────────────
    //   keyName/keyValue arrays hold gateway config key-value pairs.
    //   One of the keys is expected to be "qr_image" (or similar).
    const keys = enabledGateway.keyName || [];
    const values = enabledGateway.keyValue || [];
    const gwConfig = {};
    keys.forEach((k, i) => {
      gwConfig[k] = values[i];
    });

    // "logo" column on the model is the QR / gateway logo image path
    const qrImage =
      gwConfig["qr_image"] ||
      gwConfig["qr_code"] ||
      enabledGateway.logo ||
      null;

    if (!qrImage) {
      return res.status(404).json({
        text: "Error",
        message: "QR image not configured.",
      });
    }

    // Resolve to absolute URL if a relative path is stored
    const imageUrl = qrImage.startsWith("http")
      ? qrImage
      : `${process.env.BASE_URL}/${qrImage.replace(/^\//, "")}`;

    // ── 4. Build localised content ────────────────────────────

    const content = {
      title: t("qr_title", lang),
      subtitle: t("qr_subtitle", lang),
      content: t("qr_content", lang),
      image: imageUrl,
    };

    // ── 5. Return response ────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Qr Picture fetched successfully",
      data: content,
    });
  } catch (err) {
    console.error("app-qr-image error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});


router.post("/app-gold-rates", requireAppUserAuth, async (req, res) => {
  try {
    // ── 1. Fetch live rates (MCX) ─────────────────────────────
    const mcxRates = await getMcxRates();

    const rate24 = mcxRates.gold["24K"];
    const rate22 = mcxRates.gold["22K"];
    const rate18 = mcxRates.gold["18K"];
    const rateSilver = mcxRates.silver;

    if (!rate22 || rate22 <= 0) {
      return res.status(500).json({
        text: "Error",
        message: "Invalid gold rate received from provider.",
      });
    }

    // ── 3. Save to DB ─────────────────────────────────────────
    const savedRate = await prisma.amigoGoldRateHistory.create({
      data: {
        twentytwo: String(rate22),
        twentyfour: String(rate24),
        eighteen: String(rate18),
        silver: String(rateSilver),
      },
    });

    // ── 4. Return rates ───────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Gold Rates fetched successfully",
      data: {
        save_gold_rate: String(rate22),
        silver_rate: String(rateSilver),
      },
    });
  } catch (err) {
    console.error("app-gold-rates error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

router.post("/app-category-group", requireAppUserAuth, async (req, res) => {
  try {
    // ── 1. Fetch category group from ICS Pro ──────────────────
    const categoryResponse = await fetch(
      `https://icspro.in/api/?url=app-category-group&apiKey=${process.env.ICSPRO_API_KEY}`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      },
    );

    const raw = await categoryResponse.text();
    const categoryResult = JSON.parse(raw);

    // ── 2. Check response ─────────────────────────────────────
    if (categoryResult?.text !== "Success") {
      return res.status(500).json({
        text: "Error",
        message: categoryResult?.message || "Unable to fetch category groups.",
      });
    }

    // ── 3. Extract categories and sizes ───────────────────────
    const categories = categoryResult?.data?.category || [];
    const sizes = categoryResult?.data?.size || [];

    if (!categories.length) {
      return res.status(404).json({
        text: "Error",
        message: "No categories found.",
      });
    }

    // ── 4. Return response ────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Category list fetched successfully",
      data: { category: categories, size: sizes },
    });
  } catch (err) {
    console.error("app-category-group error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

// router.post("/app-products-list", requireAppUserAuth, async (req, res) => {
//   try {
//     const {
//       category = "",
//       sort_by = "",
//       size = "",
//       currentpage = "1",
//       search_term = "",
//       user_id, // ← add this
//     } = req.body;

//     // ── 1. Fetch products from ICS Pro ────────────────────────
//     const productResponse = await fetch(
//       "https://dhanbill.dhandigigold.com/api/?url=app-products",
//       {
//         method: "POST",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
//       },
//     );

//     const raw = await productResponse.text();
//     const productResult = JSON.parse(raw);

//     if (productResult?.text !== "Success") {
//       return res.status(500).json({
//         text: "Error",
//         message: productResult?.message || "Unable to fetch products.",
//       });
//     }

//     let products = productResult?.data?.product_data || [];

//     if (!Array.isArray(products)) {
//       products = [];
//     }

//     const showRatings = productResult?.data?.show_ratings || "0";
//     const comingSoon = productResult?.data?.coming_soon || "0";

//     // ── 2. Filter by category ─────────────────────────────────
//     if (category) {
//       const cat = String(category).trim();
//       products = products.filter(
//         (p) => String(p.category_id || p.category || "").trim() === cat,
//       );
//     }

//     // ── 3. Filter by search_term ──────────────────────────────
//     if (search_term) {
//       const term = search_term.toLowerCase().trim();
//       products = products.filter(
//         (p) =>
//           String(p.product_name || "")
//             .toLowerCase()
//             .includes(term) ||
//           String(p.description || "")
//             .toLowerCase()
//             .includes(term),
//       );
//     }

//     // ── 4. Sort ───────────────────────────────────────────────
//     if (sort_by === "asc" || sort_by === "desc") {
//       products = [...products].sort((a, b) => {
//         const priceA = Number(a.sale_price || a.reg_price || 0);
//         const priceB = Number(b.sale_price || b.reg_price || 0);
//         return sort_by === "asc" ? priceA - priceB : priceB - priceA;
//       });
//     }

//     // ── 5. Paginate ───────────────────────────────────────────
//     const pageSize = Number(size) > 0 ? Number(size) : 10;
//     const page = Number(currentpage) > 0 ? Number(currentpage) : 1;
//     const totalItems = products.length;
//     const totalPages = Math.ceil(totalItems / pageSize);
//     const offset = (page - 1) * pageSize;
//     const paginated = products.slice(offset, offset + pageSize);

//     // ── 6. Wishlist check ─────────────────────────────────────
//     let likedIds = new Set();

//     if (user_id) {
//       const parsedUserId = parseInt(user_id, 10);
//       if (!isNaN(parsedUserId)) {
//         const productIds = paginated.map((p) => String(p.id || p.product_id));
//         const wishlisted = await prisma.amigoWishlist.findMany({
//           where: {
//             userId: String(parsedUserId),
//             pId: { in: productIds },
//           },
//           select: { pId: true },
//         });
//         likedIds = new Set(wishlisted.map((w) => w.pId));
//       }
//     }

//     // ── 7. Return ─────────────────────────────────────────────
//     return res.status(200).json({
//       text: "Success",
//       message: "Product list fetched successfully",
//       data: {
//         product_data: paginated.map((p) => ({
//           ...p,
//           liked: likedIds.has(String(p.id || p.product_id)) ? "1" : "0",
//         })),
//         show_ratings: showRatings,
//         coming_soon: comingSoon,
//       },
//       pagination: {
//         totalRecords: totalItems,
//         totalPages,
//         currentPage: page,
//         limit: pageSize,
//       },
//     });
//   } catch (err) {
//     console.error("app-products error:", err);
//     return res.status(500).json({
//       text: "Error",
//       message: err.message,
//     });
//   }
// });


router.post("/app-products-list", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      category = "",
      subcategory = [],
      sort_by = "",
      size = "", // model size filter (same meaning as /app-products)
      currentpage = 1,
      page: pageInput,
      limit: limitInput = 10,
      search_term = "",
    } = req.body;

    const page = parseInt(pageInput ?? currentpage, 10) || 1;
    const limit = parseInt(limitInput, 10) || 10;

    // ── 1. Fetch ONE page from ICS Pro with all filters forwarded ──
    const productResponse = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-products",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          category,
          subcategory: Array.isArray(subcategory) ? subcategory : [],
          sort_by,
          size,
          search_term,
          page,
          limit,
        }),
      },
    );

    const raw = await productResponse.text();

    let productResult;
    try {
      productResult = JSON.parse(raw);
    } catch (e) {
      console.error("app-products-list: invalid JSON from ICS Pro:", raw.slice(0, 200));
      return res.status(502).json({
        text: "Error",
        message: "Invalid response from product server.",
      });
    }

    if (productResult?.text !== "Success") {
      return res.status(500).json({
        text: "Error",
        message: productResult?.message || "Unable to fetch products.",
      });
    }

    const products = Array.isArray(productResult?.data?.product_data)
      ? productResult.data.product_data
      : [];

    const showRatings = productResult?.data?.show_ratings || "0";
    const comingSoon = productResult?.data?.coming_soon || "0";

    // Upstream already paginated. Use its numbers directly.
    const up = productResult?.pagination || {};
    const totalRecords = Number(up.totalRecords) || products.length;
    const totalPages = Number(up.totalPages) || Math.ceil(totalRecords / limit);

    // ── 2. Wishlist check (only for the items on this page) ────────
    let likedIds = new Set();

    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);
      if (!isNaN(parsedUserId) && products.length > 0) {
        const productIds = products.map((p) => String(p.product_id || p.id));
        const wishlisted = await prisma.amigoWishlist.findMany({
          where: {
            userId: String(parsedUserId),
            pId: { in: productIds },
          },
          select: { pId: true },
        });
        likedIds = new Set(wishlisted.map((w) => w.pId));
      }
    }

    // ── 3. Return ──────────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Product list fetched successfully",
      data: {
        product_data: products.map((p) => ({
          ...p,
          liked: likedIds.has(String(p.product_id || p.id)) ? "1" : "0",
        })),
        show_ratings: showRatings,
        coming_soon: comingSoon,
      },
      pagination: {
        totalRecords,
        totalPages,
        currentPage: Number(up.currentPage) || page,
        limit: Number(up.limit) || limit,
      },
    });
  } catch (err) {
    console.error("app-products-list error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});
router.post("/app-product-details", requireAppUserAuth, async (req, res) => {
  try {
    const { product_id, user_id } = req.body;

    if (!product_id) {
      return res.status(400).json({
        text: "Error",
        message: "product_id is required.",
      });
    }

    const productResponse = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          product_id,
        }),
      },
    );

    const raw = await productResponse.text();
    console.log("PRODUCTS RAW:", raw.substring(0, 500));
    const productResult = JSON.parse(raw);

    if (productResult?.text !== "Success") {
      return res.status(500).json({
        text: "Error",
        message: productResult?.message || "Unable to fetch product details.",
      });
    }

    let cart_qty = 0;
    let liked = "0";

    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);

      if (!isNaN(parsedUserId)) {
        const similarIds = (
          productResult?.data?.similar_products_data || []
        ).map((p) => String(p.id));

        const [cartItem, wishlistItem, similarWishlists] = await Promise.all([
          prisma.amigoShoppingCarts.findFirst({
            where: {
              userId: parsedUserId,
              productId: String(product_id),
              ...NOT_WISHLIST,
            },
            select: { quantity: true },
          }),
          prisma.amigoWishlist.findFirst({
            where: {
              userId: String(parsedUserId),
              pId: String(product_id),
            },
            select: { id: true },
          }),

          prisma.amigoWishlist.findMany({
            where: {
              userId: String(parsedUserId),
              pId: { in: similarIds },
            },
            select: { pId: true },
          }),
        ]);

        cart_qty = cartItem ? Number(cartItem.quantity) || 1 : 0;
        liked = wishlistItem ? "1" : "0";

        const likedSimilarIds = new Set(similarWishlists.map((w) => w.pId));

        if (productResult?.data?.similar_products_data) {
          productResult.data.similar_products_data =
            productResult.data.similar_products_data.map((p) => ({
              ...p,
              liked: likedSimilarIds.has(String(p.id)) ? "1" : "0",
            }));
        }
      }
    }

    return res.status(200).json({
      text: "Success",
      message: "Product details fetched successfully",
      data: {
        ...productResult?.data,
        product_detail: {
          ...(productResult?.data?.product_detail || {}),
          liked,
        },
        cart_qty,
      },
    });
  } catch (err) {
    console.error("app-product-details error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

// ── Fetch with timeout helper ─────────────────────────────────
const fetchWithTimeout = (url, options, ms = 8000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
};

// ── Helper: generateSalesPartialPaymentData ───────────────
async function generateSalesPartialPaymentData(orderAmountToPay) {
  const settings = await prisma.amigoPartialPaymentSetting.findFirst({
    orderBy: { id: "asc" },
  });

  const maxAmountBuyOrder = Number(settings?.partialPaymentMaxAmount || 0);

  if (!maxAmountBuyOrder || orderAmountToPay <= maxAmountBuyOrder) {
    return [];
  }

  const partialTitle = settings?.partialPaymentTitle || "Partial Payment";
  const partialContent = settings?.partialPaymentContent || "";

  // Build rows
  const countLakh = Math.floor(orderAmountToPay / maxAmountBuyOrder);
  const balanceAmt = parseFloat(
    (orderAmountToPay % maxAmountBuyOrder).toFixed(2),
  );

  let rows = "";
  for (let i = 1; i <= countLakh; i++) {
    rows += `<tr><td>${i}</td><td>₹${maxAmountBuyOrder.toLocaleString("en-IN")}</td></tr>`;
  }
  if (balanceAmt > 0) {
    rows += `<tr><td>${countLakh + 1}</td><td>₹${balanceAmt.toLocaleString("en-IN")}</td></tr>`;
  }

  const payContent = `
    <table width="100%">
      <thead><tr><th>S.No</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  return [
    {
      title: partialTitle,
      content: partialContent,
      paycontent: payContent,
      checkbox_content: "Use Partial Payment",
    },
  ];
}

const ACTIVE_CART_FILTER = {
  isChecked: true, // ← correct, keep as true
  OR: [{ cartType: null }, { cartType: { not: "2" } }],
};

const NOT_WISHLIST = {
  OR: [{ cartType: null }, { cartType: { not: "2" } }],
};

// ── Helper: build cart summary with optional wallet ───────
async function buildCartSummary({
  userId,
  applyWallet = false,
  deliveryMethod,
  couponCode,
  chargesConfig,
  liveRates,
  lang = "en",
}) {
  const cartItems = await prisma.amigoShoppingCarts.findMany({
    where: { userId, ...ACTIVE_CART_FILTER },
  });

  const activeCartItems = cartItems;

  // ── Delivery charges (with free-delivery threshold applied AFTER loop) ──
  let deliveryCharges = 0;
  if (deliveryMethod === "delivery") {
    const isFreeDelivery = chargesConfig?.freeDelivery === true;
    deliveryCharges = isFreeDelivery
      ? 0
      : Number(chargesConfig?.deliveryCharge || 0);
  }

  const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
  const cgstRate = buyGstRate / 2;
  const sgstRate = buyGstRate / 2;

  const buyCharges = Array.isArray(chargesConfig?.buyCharges)
    ? chargesConfig.buyCharges
    : [];

  const baseGoldRate = Number(liveRates?.boardRateGold || 0);
  const rateSilver = Number(liveRates?.boardRateSilver || 0);
  let rate24k = baseGoldRate;

  let totalSaveGold = 0;
  let totalSaveSilver = 0;
  let usedWalletGold = 0;
  let usedWalletGoldAmount = 0;
  let usedWalletSilver = 0;
  let usedWalletSilverAmount = 0;
  let giftCardAmount = 0;

  if (applyWallet) {
    const wallet = await getUserWalletBalance(userId);
    totalSaveGold = wallet.gold;
    totalSaveSilver = wallet.silver;
    rate24k = baseGoldRate * (wallet.purityMult || 1); // ✅ carat adjusted
  }

  let actualGoldCharges = 0;
  let actualSilverCharges = 0;
  let totalMakingCharges = 0;
  let taxCharges = 0;
  let baseTotal = 0;

  for (const item of activeCartItems) {
    const itemTotal = Number(item.total || 0);
    const itemQty = Number(item.quantity || 1);
    const itemWeight = Number(item.weight || 0) * itemQty;
    const itemMaking = Number(item.makingCharges || 0) * itemQty;
    const metalType = String(item.metalType || "").toUpperCase();
    const itemType = String(item.itemType || "");

    let thisWalletDeduction = 0;
    let actualGoldWeightCharges = 0;
    let actualSilverWeightCharges = 0;

    if (applyWallet && (itemType === "redeem_weight" || itemType === "buy")) {
      if (metalType === "GOLD") {
        const metalRate = rate24k;
        const productGrams = itemWeight;

        if (totalSaveGold >= productGrams) {
          usedWalletGold += productGrams;
          usedWalletGoldAmount += productGrams * metalRate;
          thisWalletDeduction = productGrams * metalRate;
          totalSaveGold -= productGrams;
          actualGoldWeightCharges = itemWeight * metalRate;
        } else if (totalSaveGold > 0) {
          usedWalletGold += totalSaveGold;
          usedWalletGoldAmount += totalSaveGold * metalRate;
          thisWalletDeduction = totalSaveGold * metalRate;
          actualGoldWeightCharges = itemWeight * metalRate;
          totalSaveGold = 0;
        } else {
          actualGoldWeightCharges = itemWeight * metalRate;
        }

        actualGoldCharges += actualGoldWeightCharges;
      } else if (metalType === "SILVER") {
        const metalRate = rateSilver;
        const productGrams = itemWeight;

        if (totalSaveSilver >= productGrams) {
          usedWalletSilver += productGrams;
          usedWalletSilverAmount += productGrams * metalRate;
          thisWalletDeduction = productGrams * metalRate;
          totalSaveSilver -= productGrams;
          actualSilverWeightCharges = itemWeight * metalRate;
        } else if (totalSaveSilver > 0) {
          usedWalletSilver += totalSaveSilver;
          usedWalletSilverAmount += totalSaveSilver * metalRate;
          thisWalletDeduction = totalSaveSilver * metalRate;
          actualSilverWeightCharges = itemWeight * metalRate;
          totalSaveSilver = 0;
        } else {
          actualSilverWeightCharges = itemWeight * metalRate;
        }

        actualSilverCharges += actualSilverWeightCharges;
      }
    } else {
      if (item.giftId > 0) {
        giftCardAmount += itemTotal;
      } else {
        if (metalType === "GOLD") {
          actualGoldCharges += itemTotal;
        } else if (metalType === "SILVER") {
          actualSilverCharges += itemTotal;
        } else {
          actualGoldCharges += itemTotal;
        }
      }
    }

    totalMakingCharges += itemMaking;

    let metalCharge = 0;
    if (actualGoldWeightCharges > 0) {
      metalCharge = actualGoldWeightCharges - thisWalletDeduction;
    } else if (actualSilverWeightCharges > 0) {
      metalCharge = actualSilverWeightCharges - thisWalletDeduction;
    } else {
      metalCharge = itemTotal;
    }

    const itemExtraCharges = buyCharges.reduce((sum, charge) => {
      return (
        sum +
        parseFloat(((metalCharge * Number(charge.value || 0)) / 100).toFixed(2))
      );
    }, 0);

    const subTotal = metalCharge + itemMaking + itemExtraCharges;
    const taxAmount = parseFloat(((subTotal * buyGstRate) / 100).toFixed(2));
    taxCharges += taxAmount;
    baseTotal += subTotal;
  }

  // ── After loop: apply free-delivery threshold ─────────────

  if (
    giftCardAmount > 0 &&
    actualGoldCharges === 0 &&
    actualSilverCharges === 0
  ) {
    deliveryCharges = 0;
  }

  // ── Coupon discount ───────────────────────────────────────
  let couponDiscount = 0;
  let coupon_code_data = null;

  if (couponCode) {
    const couponData = await prisma.amigoCouponCode.findFirst({
      where: { couponCode, status: { in: [1, "1", "active"] } },
    });

    if (couponData) {
      const alreadyUsed = await prisma.amigoCouponUser.findFirst({
        where: { userId, couponId: couponData.id },
      });

      if (!alreadyUsed) {
        if (couponData.discountType === 1) {
          couponDiscount = (baseTotal * Number(couponData.priceValue)) / 100;
        } else {
          couponDiscount = Number(couponData.priceValue || 0);
        }

        coupon_code_data = {
          coupon_id: couponData.id,
          coupon_code: couponData.couponCode,
          discount_type: couponData.discountType,
          discount_value: couponData.priceValue,
          discount_amount: couponDiscount.toFixed(2),
          message: `Coupon applied! You saved ₹${couponDiscount.toFixed(2)}`,
        };
      }
    }
  }

  // ── Totals ────────────────────────────────────────────────
  const cgst = parseFloat((taxCharges / 2).toFixed(2));
  const sgst = parseFloat((taxCharges / 2).toFixed(2));
  const salesTotal = parseFloat((baseTotal + taxCharges).toFixed(2));
  const finalTotal = parseFloat(
    (salesTotal + deliveryCharges - couponDiscount).toFixed(2),
  );

  // ── Build summary rows ────────────────────────────────────
  const summary = [];

  if (actualGoldCharges > 0) {
    summary.push({
      key: "actual_gold",
      name: t("actual_gold", lang),
      value: actualGoldCharges.toFixed(2),
    });
  }
  if (actualSilverCharges > 0) {
    summary.push({
      key: "actual_silver",
      name: t("actual_silver", lang),
      value: actualSilverCharges.toFixed(2),
    });
  }
  if (giftCardAmount > 0) {
    summary.push({
      key: "gift_card",
      name: t("gift_card", lang),
      value: giftCardAmount.toFixed(2),
    });
  }

  buyCharges.forEach((charge) => {
    const val = parseFloat(
      (
        ((actualGoldCharges + actualSilverCharges) *
          Number(charge.value || 0)) /
        100
      ).toFixed(2),
    );
    if (val > 0) {
      summary.push({
        key: charge.name?.toLowerCase().replace(/\s+/g, "_") || "extra_charge",
        name: charge.name || "Extra Charge",
        value: val.toFixed(2),
      });
    }
  });

  if (totalMakingCharges > 0) {
    summary.push({
      key: "making_charges",
      name: t("making_charges", lang),
      value: totalMakingCharges.toFixed(2),
    });
  }
  if (usedWalletGoldAmount > 0) {
    summary.push({
      key: "used_wallet_gold_amount",
      name: "Advanced Receipt(Gold)",
      value: usedWalletGoldAmount.toFixed(2),
    });
  }
  if (usedWalletSilverAmount > 0) {
    summary.push({
      key: "used_wallet_silver_amount",
      name: "Advanced Receipt(Silver)",
      value: usedWalletSilverAmount.toFixed(2),
    });
  }
  if (cgst > 0) {
    summary.push({
      key: "cgst",
      name: `${t("cgst", lang)}(${cgstRate}%)`,
      value: cgst.toFixed(2),
    });
    summary.push({
      key: "sgst",
      name: `${t("sgst", lang)}(${sgstRate}%)`,
      value: sgst.toFixed(2),
    });
  }

  // ── Coupon row (before totals) ────────────────────────────
  if (couponDiscount > 0) {
    summary.push({
      key: "promo_discount",
      name: `Promo Discount (${couponCode})`,
      value: `-${couponDiscount.toFixed(2)}`,
    });
  }

  summary.push({
    key: "sales_total",
    name: t("sales_total", lang),
    value: salesTotal.toFixed(2),
  });
  summary.push({
    key: "delivery_charges",
    name: t("delivery_charges", lang),
    value: deliveryCharges.toFixed(2),
  });
  summary.push({
    key: "grand_total",
    name: t("grand_total", lang),
    value: finalTotal.toFixed(2),
  });

  return {
    summary,
    grandTotal: finalTotal,
    coupon_code_data,
    usedWalletGold,
    usedWalletGoldAmount,
    usedWalletSilver,
    usedWalletSilverAmount,
  };
}

router.post("/app-cart-add-update", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      product_id,
      quantity,
      cart_type,
      type,
      redeem_weight,
      weight,
      gift_card,
      size = "0",
      lang = "en",
    } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const cleanUserId = parseInt(user_id, 10);
    const metal_type = String(type || "gold").toLowerCase();
    const metal_type_db = metal_type.toUpperCase();

    const [user, chargesConfig] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId } }),
      prisma.amigoMetalOtherCharges.findFirst({ orderBy: { id: "desc" } }),
    ]);

    if (!user) {
      return res
        .status(404)
        .json({ text: "Error", message: "User not found." });
    }

    let notification_message = "";

    if (cart_type == 0) {
      if (!product_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "product_id is required." });
      }

      const fromSaved = req.body.from_saved == 1 || req.body.saved == 1;

      if (fromSaved) {
        // delete button on the Saved-for-later screen
        await prisma.amigoShoppingCarts.deleteMany({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            cartType: "2",
          },
        });
        notification_message = "Saved product removed successfully";
      } else {
        const removed = await prisma.amigoShoppingCarts.deleteMany({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            ...NOT_WISHLIST,
          },
        });
        // nothing in the cart, so the item was in saved-for-later
        if (removed.count === 0) {
          await prisma.amigoShoppingCarts.deleteMany({
            where: {
              userId: cleanUserId,
              productId: String(product_id),
              cartType: "2",
            },
          });
        }
        notification_message = "Cart product removed successfully";
      }
    }

    // ══════════════════════════════════════════════════════════
    // CASE B: cart_type == 2 → Move to wishlist
    // ══════════════════════════════════════════════════════════
    else if (cart_type == 2) {
      if (!product_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "product_id is required." });
      }

      const alreadySaved = await prisma.amigoShoppingCarts.findFirst({
        where: {
          userId: cleanUserId,
          productId: String(product_id),
          cartType: "2",
        },
      });

      if (alreadySaved) {
        await prisma.amigoShoppingCarts.deleteMany({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            ...NOT_WISHLIST,
          },
        });
      } else {
        await prisma.amigoShoppingCarts.updateMany({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            ...NOT_WISHLIST,
          },
          data: { cartType: "2" },
        });
      }

      notification_message = "Cart product moved successfully";
    }

    // ══════════════════════════════════════════════════════════
    // CASE C: cart_type == 1 → Add/Update cart
    // ══════════════════════════════════════════════════════════
    else if (cart_type == 1) {
      const isRedeemRequest =
        redeem_weight == 1 || (String(product_id) === "0" && !(gift_card == 1));

      const isPlainProduct =
        product_id &&
        String(product_id) !== "0" &&
        !isRedeemRequest &&
        !(gift_card == 1);

      if (isPlainProduct && !quantity) {
        const wishRow = await prisma.amigoShoppingCarts.findFirst({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            cartType: "2",
          },
        });

        if (!wishRow) {
          return res
            .status(400)
            .json({ text: "Error", message: "quantity is required." });
        }

        const cartRow = await prisma.amigoShoppingCarts.findFirst({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            ...NOT_WISHLIST,
          },
        });

        if (cartRow) {
          // already in the cart → +1, then remove the saved copy
          await prisma.$executeRaw`
        UPDATE amigo_shopping_carts
        SET quantity = quantity + 1,
            indtotal = price * (quantity + 1),
            total    = price * (quantity + 1),
            modified = ${new Date()}
        WHERE id = ${cartRow.id}
      `;
          await prisma.amigoShoppingCarts.update({
            where: { id: cartRow.id },
            data: { isChecked: true },
          });
          await prisma.amigoShoppingCarts.delete({ where: { id: wishRow.id } });
        } else {
          // not in the cart → turn the saved row itself into a cart row
          // (it keeps its product_image, so no image copy is needed)
          await prisma.amigoShoppingCarts.update({
            where: { id: wishRow.id },
            data: { cartType: null, isChecked: true, modified: new Date() },
          });
        }

        notification_message = "Cart product moved successfully";
      } else if (isRedeemRequest) {
        const hasWeight = Number(weight || 0) > 0;
        const hasQty =
          quantity !== undefined &&
          quantity !== null &&
          String(quantity).trim() !== "";

        // quantity-only request (no type, no weight) → use the user's existing redeem row
        const existingRedeem = await prisma.amigoShoppingCarts.findFirst({
          where: {
            userId: cleanUserId,
            itemType: "redeem_weight",
            ...(type || hasWeight ? { metalType: metal_type_db } : {}),
          },
          orderBy: { id: "desc" },
        });

        if (!existingRedeem && !hasWeight) {
          return res
            .status(200)
            .json({ text: "Error", message: "Redeem item not found in cart." });
        }

        const redeemMetalDb = String(
          existingRedeem?.metalType || metal_type_db,
        ).toUpperCase();
        const redeemWeightGrams = hasWeight
          ? Number(weight)
          : Number(existingRedeem.weight || 0);
        const redeemQty = hasQty
          ? Math.max(1, parseInt(quantity, 10) || 1)
          : Math.max(1, Number(existingRedeem?.quantity || 1));

        if (!(redeemWeightGrams > 0)) {
          return res.status(200).json({
            text: "Error",
            message: "Weight should be greater than 0.",
          });
        }

        const mcxRates = await getMcxRates();
        const currentRate =
          redeemMetalDb === "SILVER" ? mcxRates.silver : mcxRates.gold["24K"];

        if (!currentRate) {
          return res
            .status(500)
            .json({ text: "Error", message: "Live rate not available." });
        }

        // amount = weight × rate × quantity
        const redeemAmount = parseFloat(
          (redeemWeightGrams * currentRate * redeemQty).toFixed(2),
        );

        if (existingRedeem) {
          await prisma.$executeRaw`
  UPDATE amigo_shopping_carts
  SET weight     = ${redeemWeightGrams},
      quantity   = ${redeemQty},
      price      = ${currentRate},
      indtotal   = ${redeemAmount},
      total      = ${redeemAmount},
      cart_type  = ${null},
      is_checked = ${true},
      modified   = ${new Date()}
  WHERE id = ${existingRedeem.id}
`;
        } else {
          await prisma.$executeRaw`
  INSERT INTO amigo_shopping_carts (
    created, modified, user_id, sell_id, product_id, product_name,
    weight, metal_type, purity, making_charges, making_charge_type,
    price, quantity, "discountAmount", indtotal, total,
    is_coupon_used, "couponID", "couponCode", coupontype, cate_id,
    shipping_cost, product_shipping_cost, tax, product_tax_cost,
    attribute_values, item_type, gift_id, is_checked, cart_type
  ) VALUES (
    ${new Date()}, ${new Date()}, ${cleanUserId}, ${"0"},
    ${"0"}, ${`Redeem ${redeemMetalDb} by Weight`},
    ${redeemWeightGrams}, ${redeemMetalDb}, ${null},
    ${null}, ${null},
    ${currentRate}, ${redeemQty}, ${0}, ${redeemAmount}, ${redeemAmount},
    ${"0"}, ${0}, ${""}, ${""}, ${""},
    ${0}, ${0}, ${0}, ${0},
    ${""}, ${"redeem_weight"}, ${0}, ${true}, ${null}
  )
`;
        }

        notification_message = "Product added successfully";
      }

      // ── C2. Gift card ─────────────────────────────────────
      // ── C2. Gift card ─────────────────────────────────────
      else if (gift_card == 1 || gift_card === "1") {
        const {
          gift_template_type,
          gift_amount,
          gift_recipient_name,
          gift_recipient_mail,
          gift_recipient_whatsapp,
          gift_title,
          gift_description,
        } = req.body;

        const giftAmount = parseFloat(Number(gift_amount || 0).toFixed(2));

        if (giftAmount <= 0) {
          return res.status(200).json({
            text: "Error",
            message: "gift_amount should be greater than 0.",
          });
        }

        const attributeValues = JSON.stringify({
          template_type: gift_template_type || "",
          recipient_name: gift_recipient_name || "",
          recipient_mail: gift_recipient_mail || "",
          recipient_whatsapp: gift_recipient_whatsapp || "",
          gift_title: gift_title || "",
          gift_description: gift_description || "",
        });

        await prisma.$executeRaw`
          INSERT INTO amigo_shopping_carts (
            created,
            modified,
            user_id,
            sell_id,
            product_id,
            product_name,
            weight,
            metal_type,
            purity,
            making_charges,
            making_charge_type,
            price,
            quantity,
            "discountAmount",
            indtotal,
            total,
            is_coupon_used,
            "couponID",
            "couponCode",
            coupontype,
            cate_id,
            shipping_cost,
            product_shipping_cost,
            tax,
            product_tax_cost,
            attribute_values,
            item_type,
            gift_id,
            is_checked
          )
          VALUES (
            ${new Date()},
            ${new Date()},
            ${cleanUserId},
            ${"0"},
            ${"0"},
            ${gift_title || "Gift Card"},
            ${null},
            ${null},
            ${null},
            ${null},
            ${null},
            ${giftAmount},
            ${1},
            ${0},
            ${giftAmount},
            ${giftAmount},
            ${"0"},
            ${0},
            ${""},
            ${""},
            ${""},
            ${0},
            ${0},
            ${0},
            ${0},
            ${attributeValues},
            ${"gift_card"},
            ${1},
            ${true}
          )
        `;

        notification_message = "Product added successfully";
      }

      // ── C3. Normal product add ────────────────────────────
      else if (product_id) {
        if (!quantity) {
          return res.status(400).json({
            text: "Error",
            message: "quantity is required.",
          });
        }

        const productResponse = await fetchWithTimeout(
          "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              apiKey: process.env.ICSPRO_API_KEY,
              product_id,
            }),
          },
        );

        const raw = await productResponse.text();

        let productResult;

        try {
          productResult = JSON.parse(raw);
        } catch {
          return res.status(502).json({
            text: "Error",
            message: "ICS Pro returned an invalid response.",
          });
        }

        if (productResult?.text !== "Success") {
          return res.status(400).json({
            text: "Error",
            message: productResult?.message || "Product not found.",
          });
        }

        const product = productResult?.data?.product_detail;

        if (!product) {
          return res.status(400).json({
            text: "Error",
            message: "Product details not found.",
          });
        }

        const salePrice = Number(product.sale_price || 0);
        const makingCharges = Number(product.making_charges || 0);
        const productWeight = Number(product.weight || 0);
        const productImage =
          String(
            product.pro_img || product.product_image || product.image || "",
          ) || null;
        const qty = Number(quantity);

        const existing = await prisma.amigoShoppingCarts.findFirst({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            ...NOT_WISHLIST,
          },
        });

        if (existing) {
          const newQty = qty;

          await prisma.$executeRaw`
    UPDATE amigo_shopping_carts
    SET
      quantity = ${newQty},
      price = ${salePrice},
      indtotal = ${salePrice * newQty},
      total = ${salePrice * newQty},
      product_image = ${productImage},
      modified = ${new Date()}
    WHERE id = ${existing.id}
  `;
          await prisma.amigoShoppingCarts.update({
            where: { id: existing.id },
            data: { isChecked: true },
          });
        } else {
          await prisma.$executeRaw`
  INSERT INTO amigo_shopping_carts (
    created,
    modified,
    user_id,
    sell_id,
    product_id,
    product_name,
    weight,
    metal_type,
    purity,
    making_charges,
    making_charge_type,
    price,
    quantity,
    "discountAmount",
    indtotal,
    total,
    is_coupon_used,
    "couponID",
    "couponCode",
    coupontype,
    cate_id,
    shipping_cost,
    product_shipping_cost,
    tax,
    product_tax_cost,
    attribute_values,
    item_type,
    gift_id,
    is_checked,
    product_image
  )
  VALUES (
    ${new Date()},
    ${new Date()},
    ${cleanUserId},
    ${String(product.product_code || "0")},
    ${String(product_id)},
    ${String(product.product_name || "")},
    ${productWeight || null},
    ${product.metal_type || null},
    ${product.gold_type || null},
    ${makingCharges || null},
    ${product.making_charge_type || null},
    ${salePrice},
    ${qty},
    ${0},
    ${salePrice * qty},
    ${salePrice * qty},
    ${"0"},
    ${0},
    ${""},
    ${""},
    ${String(product.category_id || "")},
    ${0},
    ${0},
    ${0},
    ${0},
    ${""},
    ${"buy"},
    ${0},
    ${true},
    ${productImage}
  )
`;
        }
        await prisma.amigoShoppingCarts.deleteMany({
          where: {
            userId: cleanUserId,
            productId: String(product_id),
            cartType: "2",
          },
        });

        notification_message = "Product added successfully";
      } else {
        return res.status(400).json({
          text: "Error",
          message: "product_id or redeem_weight is required.",
        });
      }
    } else {
      return res
        .status(400)
        .json({ text: "Error", message: "Invalid cart_type." });
    }

    // ── 3. Fetch all cart items ───────────────────────────────
    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: { userId: cleanUserId, ...ACTIVE_CART_FILTER },
    });

    // ── 4. Fetch live rates ───────────────────────────────────
    const mcxRates = await getMcxRates();
    const liveRates = {
      boardRateGold: mcxRates.gold["24K"],
      boardRateSilver: mcxRates.silver,
    };

    // ── 5. Build summary ──────────────────────────────────────
    const applyWallet = req.body.apply_wallet == 1;

    const { summary: cartSummary, grandTotal: cartGrandTotal } =
      await buildCartSummary({
        userId: cleanUserId,
        applyWallet,
        chargesConfig,
        liveRates,
        lang,
      });

    // ── 6. Return ─────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: notification_message,
      data: null,
      summary: cartSummary,
      partial_payments: await generateSalesPartialPaymentData(cartGrandTotal),
      cart_count: String(cartItems.length),
    });
  } catch (err) {
    if (err.name === "AbortError") {
      return res.status(504).json({
        text: "Error",
        message: "ICS Pro request timed out. Try again.",
      });
    }
    console.error("app-cart-add-update error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// Redeem product images (set to your real image URLs)
const REDEEM_IMAGES = {
  gold: `${process.env.BASE_URL || ""}/api/uploads/redeem-gold.png`,
  silver: `${process.env.BASE_URL || ""}/api/uploads/redeem-silver.png`,
};

const isRedeemItem = (item) =>
  String(item.itemType || "")
    .toLowerCase()
    .includes("redeem");

const serializeCartShipping = (a) => ({
  id: String(a.id),
  address_type: a.addressType || "home",
  label: a.label || "",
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

const serializeViewCartShipping = (a) => ({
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

// router.post("/app-cart-lists", async (req, res) => {
//   try {
//     const {
//       user_id,
//       lang = "en",
//       delivery_method,
//       used_wallet = 0,
//       gold_wallet = 0,
//       silver_wallet = 0,
//       coupon_code = "",
//       shipping_address_id,
//     } = req.body;

//     const useGoldWallet = [1, "1", true, "true"].includes(gold_wallet);
//     const useSilverWallet = [1, "1", true, "true"].includes(silver_wallet);
//     // fallback: if old used_wallet sent, treat as gold
//     const useWallet = [1, "1", true, "true"].includes(used_wallet);
//     const applyGoldWallet = useGoldWallet || useWallet;
//     const applySilverWallet = useSilverWallet;

//     if (!user_id) {
//       return res.status(400).json({
//         text: "Error",
//         message: "user_id is required.",
//       });
//     }

//     // ── 0. Normalize payload flags ────────────────────────────
//     const method = String(delivery_method || "")
//       .toLowerCase()
//       .trim();

//     // door delivery → delivery + packing charges apply
//     // store-pickup  → both are 0
//     const isDoorDelivery = [
//       "online",
//       "delivery",
//       "door-delivery",
//       "door_delivery",
//     ].includes(method);

//     // used_wallet can arrive as 1, "1", true or "true"

//     // ── 1. Fetch cart items ───────────────────────────────────
//     const cartItems = await prisma.amigoShoppingCarts.findMany({
//       where: {
//         userId: parseInt(user_id, 10),
//         OR: [{ cartType: null }, { cartType: { not: "2" } }],
//       },
//       orderBy: { created: "desc" },
//     });

//     const imageRows = await prisma.$queryRaw`
//       SELECT id, product_image FROM amigo_shopping_carts
//       WHERE user_id = ${parseInt(user_id, 10)}
//     `;
//     const imageMap = new Map(
//       imageRows.map((r) => [Number(r.id), r.product_image]),
//     );

//     // Gift items -> first image from gift card settings
//     const isGiftItem = (item) =>
//       String(item.itemType || "").toLowerCase() === "gift" ||
//       Number(item.giftId || 0) > 0;

//     const giftItems = cartItems.filter(isGiftItem);

//     const giftSettingId = (item) => Number(item.giftId || item.productId || 0);

//     const giftSettingIds = [
//       ...new Set(giftItems.map(giftSettingId).filter(Boolean)),
//     ];

//     const giftSettings = giftSettingIds.length
//       ? await prisma.amigoGiftCardSettings.findMany({
//         where: { id: { in: giftSettingIds } },
//         select: { id: true, images: true },
//       })
//       : [];

//     const giftImageMap = new Map(
//       giftSettings.map((g) => [
//         g.id,
//         g.images?.length ? getImageUrl(g.images[0]) : "",
//       ]),
//     );

//     // Gift items -> first image from gift card settings
//     for (const item of cartItems) {
//       if (isGiftItem(item)) {
//         const img = giftImageMap.get(giftSettingId(item));
//         if (img) imageMap.set(Number(item.id), img);
//       }
//     }
//     // Redeem items -> redeem-gold / redeem-silver image
//     for (const item of cartItems) {
//       if (isRedeemItem(item)) {
//         imageMap.set(
//           Number(item.id),
//           String(item.metalType || "").toLowerCase() === "silver"
//             ? REDEEM_IMAGES.silver
//             : REDEEM_IMAGES.gold,
//         );
//       }
//     }

//     console.log(
//       giftItems.map((i) => ({
//         id: i.id,
//         itemType: i.itemType,
//         giftId: i.giftId,
//         productId: i.productId,
//         img: imageMap.get(Number(i.id)),
//       })),
//     );

//     // ── 2. Fetch charges config ───────────────────────────────
//     const chargesConfig = await prisma.amigoMetalOtherCharges.findFirst({
//       orderBy: { id: "desc" },
//     });

//     const isFreeDelivery =
//       chargesConfig?.freeDelivery === true || chargesConfig?.freeDelivery == 1;

//     // delivery charge → door delivery only
//     const deliveryCharges = isDoorDelivery
//       ? isFreeDelivery
//         ? 0
//         : Number(chargesConfig?.deliveryCharge || 0)
//       : 0;

//     const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
//     const cgstRate = buyGstRate / 2;
//     const sgstRate = buyGstRate / 2;

//     const buyCharges = Array.isArray(chargesConfig?.buyCharges)
//       ? chargesConfig.buyCharges.filter((c) => Number(c.value) > 0)
//       : [];

//     // ── 3. Fetch live gold rate ────────────────────────────────
//     let liveGoldRate = 0;
//     let liveSilverRate = 0;

//     try {
//       const mcxRates = await getMcxRates();
//       liveGoldRate = mcxRates.gold["24K"];
//       liveSilverRate = mcxRates.silver;
//     } catch (rateErr) {
//       console.error("Gold rate fetch error:", rateErr.message);
//     }

//     // ── 4. Fetch user, addresses, wallet data ─────────────────
//     const user = await prisma.amigoUsers.findFirst({
//       where: { id: Number(user_id) },
//       select: {
//         walletBalances: true,
//         goldSavings: true,
//         silverSavings: true,
//         // CHANGED: all addresses (all columns), primary first
//         shippingAddresses: {
//           orderBy: [{ primary: "desc" }, { id: "asc" }],
//         },
//         billingAddress: {
//           select: {
//             billAddFullName: true,
//             billAddStreetAddress: true,
//             billAddLocality: true,
//             billAddCity: true,
//             billAddState: true,
//             billAddCountry: true,
//             billAddPostalCode: true,
//           },
//         },
//       },
//     });

//     let walletData = {};
//     try {
//       walletData = JSON.parse(user?.walletBalances || "{}");
//     } catch {
//       walletData = {};
//     }

//     // CHANGED: full list + selected address (selected id, else primary)
//     const shippingList = user?.shippingAddresses || [];
//     const selectedShipping =
//       shippingList.find((a) => String(a.id) === String(shipping_address_id)) ||
//       shippingList[0];

//     const shippingStr = selectedShipping
//       ? [
//         selectedShipping.address1,
//         selectedShipping.address2,
//         selectedShipping.city,
//         selectedShipping.state,
//         selectedShipping.country,
//         selectedShipping.postalCode,
//       ]
//         .filter(Boolean)
//         .join(", ")
//       : "";

//     const billing = user?.billingAddress;
//     const billingStr = billing
//       ? [
//         billing.billAddFullName,
//         billing.billAddStreetAddress,
//         billing.billAddLocality,
//         billing.billAddCity,
//         billing.billAddState,
//         billing.billAddCountry,
//         billing.billAddPostalCode,
//       ]
//         .filter(Boolean)
//         .join(", ")
//       : "";

//     // ── 5. Fetch gift card ────────────────────────────────────
//     const giftCard = await prisma.amigoGiftcards
//       .findFirst({
//         where: {
//           userId: Number(user_id),
//           cardStatus: "active",
//           paymentStatus: "completed",
//         },
//       })
//       .catch(() => null);

//     const giftCardAmount = Number(giftCard?.priceValue || 0);

//     // ── 6. Fetch available coupons ────────────────────────────
//     let couponList = [];
//     try {
//       const todayStr = new Date().toLocaleDateString("en-CA", {
//         timeZone: "Asia/Kolkata",
//       });

//       // works for Date objects and strings
//       const toStr = (d) => {
//         if (!d) return null;
//         if (typeof d === "string") return d.slice(0, 10);
//         const dt = new Date(d);
//         return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
//       };

//       const uid = Number(user_id);

//       const allLive = await prisma.amigoCouponCode.findMany({
//         where: { status: 0 }, // 0 = Active
//         include: {
//           couponUsers: { select: { userId: true } },
//           couponProducts: { select: { productId: true } },
//         },
//       });

//       console.log("coupons live:", allLive.length, "| today:", todayStr);

//       couponList = allLive
//         .filter((c) => {
//           // date range
//           const from = toStr(c.fromDate);
//           const to = toStr(c.toDate);
//           if (from && from > todayStr) return false;
//           if (to && to < todayStr) return false;

//           // customer scope
//           if (c.customerScope === "particular") {
//             if (!c.couponUsers.some((u) => u.userId === uid)) return false;
//           }

//           return true;
//         })
//         .map((c) => ({
//           coupon_id: String(c.id),
//           coupon_code: c.couponLabel,
//           coupon_type: c.couponType,
//           discount_type: c.discountType === 1 ? "percentage" : "flat",
//           discount_value: c.priceValue
//             ? Number(c.priceValue).toFixed(2)
//             : "0.00",
//           description: c.description || "",
//           from_date: toStr(c.fromDate),
//           to_date: toStr(c.toDate),
//           customer_scope: c.customerScope || "all",
//           product_ids: c.couponProducts.map((p) => String(p.productId)),
//           is_applicable: true,
//         }));

//       console.log("coupons for this user:", couponList.length);
//     } catch (couponErr) {
//       console.error("Coupon fetch error:", couponErr);
//       couponList = [];
//     }

//     // ── 7. Hydrate cart items with live gold rate ─────────────
//     const [userSaveOrderCart, userSaveOrderCartSilver] = await Promise.all([
//       prisma.digigoldOrder.findFirst({
//         where: {
//           userId: Number(user_id),
//           metalType: { in: ["gold", "GOLD"] },
//           orderType: { in: ["save", "sip"] },
//         },
//         orderBy: { id: "asc" },
//         select: { caratType: true },
//       }),
//       prisma.digigoldOrder.findFirst({
//         where: {
//           userId: Number(user_id),
//           metalType: { in: ["silver", "SILVER"] },
//           orderType: { in: ["save", "sip"] },
//         },
//         orderBy: { id: "asc" },
//         select: { caratType: true },
//       }),
//     ]);
//     const purityMapCart = {
//       "24K": 1,
//       "22K": 22 / 24,
//       "18K": 18 / 24,
//       "14K": 14 / 24,
//       "9K": 9 / 24,
//     };
//     const userPurityMult =
//       purityMapCart[userSaveOrderCart?.caratType || "24K"] || 1;

//     const hydratedItems = cartItems.map((item) => {
//       const weight = Number(item.weight || 0);
//       const metalType = (item.metalType || "").toLowerCase();
//       const purity = Number(item.purity || 0);

//       let liveRate = 0;
//       if (metalType === "gold") {
//         liveRate = liveGoldRate * userPurityMult;
//       } else if (metalType === "silver") {
//         const purityPct = purity > 0 ? purity : 100;
//         liveRate = liveSilverRate * (purityPct / 100);
//       }

//       const itemQty = Number(item.quantity || 1);
//       const livePrice = parseFloat((weight * liveRate * itemQty).toFixed(2));
//       const makingCharge = Number(item.makingCharges || 0) * itemQty;
//       const liveIndtotal = parseFloat((livePrice + makingCharge).toFixed(2));
//       const liveTotal = parseFloat(
//         (liveIndtotal - Number(item.discountAmount || 0)).toFixed(2),
//       );

//       return {
//         id: String(item.id),
//         created: item.created
//           ? new Date(item.created)
//             .toISOString()
//             .replace("T", " ")
//             .substring(0, 19)
//           : "",
//         modified: item.modified
//           ? new Date(item.modified)
//             .toISOString()
//             .replace("T", " ")
//             .substring(0, 19)
//           : "",
//         tmp_cart_id: item.tmpCartId || "",
//         user_id: String(item.userId || ""),
//         product_id: String(item.productId || ""),
//         product_item_id: "0",
//         cate_id: item.cateId || "",
//         product_type: item.itemType || "",
//         wastage_discount_amount: "0",
//         product_discount: "",
//         product_discount_amount: "",
//         wastage_discount: "0",
//         product_weight: weight.toFixed(4),
//         gold_type: item.purity || "0",
//         metal_type: item.metalType || "",
//         gold: weight.toFixed(4),
//         gold_rate: liveRate > 0 ? liveRate.toFixed(2) : "",
//         price:
//           livePrice > 0
//             ? livePrice.toFixed(2)
//             : Number(item.price || 0).toFixed(2),
//         reg_price: "",
//         sale_price: "",
//         offer_price: "",
//         sku: item.sellId || "",
//         weight: "",
//         quantity: String(item.quantity || "1"),
//         indtotal:
//           liveIndtotal > 0
//             ? liveIndtotal.toFixed(2)
//             : Number(item.indtotal || 0).toFixed(2),
//         amount:
//           livePrice > 0
//             ? livePrice.toFixed(2)
//             : Number(item.price || 0).toFixed(2),
//         total:
//           liveTotal > 0
//             ? liveTotal.toFixed(2)
//             : Number(item.total || 0).toFixed(2),
//         product_shipping_cost: Number(item.productShippingCost || 0).toFixed(2),
//         othercharges: "0",
//         wastage: "0",
//         wastagecharges: "0",
//         product_tax_cost: Number(item.productTaxCost || 0).toFixed(2),
//         discountAmount: Number(item.discountAmount || 0).toFixed(2),
//         giftdiscountAmount: "",
//         other_charges_values: "[]",
//         attribute_value: "0",
//         attribute_value_id: "0",
//         attributes: item.attributeValues || "",
//         customized_product_image: "",
//         data: "",
//         cart_type: item.cartType || "1",
//         gift_id: "0",
//         is_checked: item.isChecked === true || item.isChecked === 1 ? "1" : "0",
//         item_type: item.itemType || "product",
//         dust_percent_amount: "",
//         dust_percent: "",
//         wastage_type: "",
//         making_charge_type: item.makingChargeType || "",
//         making_charges: item.makingCharges
//           ? Number(item.makingCharges).toFixed(2)
//           : "",
//         discount: "",
//         pro_img: imageMap.get(Number(item.id)) || "",
//         product_name: item.productName || "",
//         product_sku: item.productName || "",
//         instant_product_weight: "",
//         is_gift: isGiftItem(item), // changed (new flag: gift card item in cart)
//       };
//     });

//     // ── 8. Build summary ──────────────────────────────────────
//     const checkedItems = hydratedItems.filter(
//       (item) => item.is_checked === "1",
//     );

//     // changed: split checked items into metal items and gift-card items
//     const metalItems = checkedItems.filter((item) => !item.is_gift); // changed
//     const giftCartItems = checkedItems.filter((item) => item.is_gift); // changed

//     // changed: actualGold is now METAL items only (gift cards excluded)
//     const actualGold = metalItems.reduce(
//       (sum, item) => sum + Number(item.total || 0),
//       0,
//     );

//     // changed: gift cards purchased in this cart (no GST)
//     const giftCartAmount = giftCartItems.reduce(
//       (sum, item) => sum + Number(item.total || 0),
//       0,
//     );

//     // ── Coupon discount ───────────────────────────────────────
//     let couponDiscount = 0;
//     let appliedCoupon = null;
//     let couponMessage = "";

//     const enteredCode = String(coupon_code || "")
//       .trim()
//       .toLowerCase();
//     if (enteredCode) {
//       // couponList is already filtered by status, date range and customer scope
//       appliedCoupon = couponList.find(
//         (c) =>
//           String(c.coupon_code || "")
//             .trim()
//             .toLowerCase() === enteredCode,
//       );

//       if (!appliedCoupon) {
//         couponMessage = "Invalid or expired coupon";
//       } else {
//         // product-specific coupon → only those items count; otherwise all metal items
//         const scoped = appliedCoupon.product_ids.length > 0;
//         const eligibleBase = metalItems
//           .filter(
//             (i) => !scoped || appliedCoupon.product_ids.includes(i.product_id),
//           )
//           .reduce((s, i) => s + Number(i.total || 0), 0);

//         const val = Number(appliedCoupon.discount_value || 0);
//         const raw =
//           appliedCoupon.discount_type === "percentage"
//             ? (eligibleBase * val) / 100
//             : val;

//         couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

//         if (couponDiscount <= 0) {
//           appliedCoupon = null;
//           couponMessage = "Coupon not applicable to items in your cart";
//         }
//       }
//     }

//     // gift card can't push the taxable amount below zero
//     const taxableAmount = Math.max(
//       0,
//       actualGold - giftCardAmount - couponDiscount,
//     );

//     const cgst = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
//     const sgst = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));

//     // packing / extra charges — door delivery ONLY (store-pickup → none)
//     // changed: also skipped when there are no metal items (gift-card-only cart)
//     // packing / extra charges — door delivery ONLY (store-pickup → none)
//     // rows with amount <= 0 are dropped (not shown in summary)
//     const extraChargeRows =
//       isDoorDelivery && metalItems.length > 0
//         ? buyCharges
//           .map((charge) => {
//             const val = Number(charge.value || 0);
//             const isPercent = charge.type
//               ? ["percent", "percentage", "%"].includes(
//                 String(charge.type).toLowerCase(),
//               )
//               : true;
//             const amt = isPercent ? (taxableAmount * val) / 100 : val;
//             return {
//               key:
//                 charge.name?.toLowerCase().replace(/\s+/g, "_") ||
//                 "extra_charge",
//               name: charge.name || "Extra Charge",
//               value: parseFloat(amt.toFixed(2)).toFixed(2),
//             };
//           })
//           .filter((r) => Number(r.value) > 0) // hide if <= 0
//         : [];

//     const extraChargesTotal = extraChargeRows.reduce(
//       (sum, r) => sum + Number(r.value),
//       0,
//     );

//     // changed: gift card amount is added AFTER tax (untaxed)
//     const salesTotal = parseFloat(
//       (
//         taxableAmount +
//         cgst +
//         sgst +
//         extraChargesTotal +
//         giftCartAmount
//       ).toFixed(2), // changed
//     );

//     // delivery charge → door delivery only, and only when metal items are checked
//     const effectiveDeliveryCharges =
//       isDoorDelivery && metalItems.length > 0 ? deliveryCharges : 0; // changed

//     const grandTotal = parseFloat(
//       (salesTotal + effectiveDeliveryCharges).toFixed(2),
//     );

//     // ── 9. Wallet ─────────────────────────────────────────────
//     const walletTotals = await getWalletTotals(prisma, Number(user_id));
//     const totalGoldGrams = walletTotals.gold.grams;
//     const totalSilverGrams = walletTotals.silver.grams;

//     // wallet deduction — applied on grandTotal (includes delivery + packing
//     // for door delivery, and 0 of both for store-pickup)
//     let usedGoldWalletAmount = 0;
//     let usedSilverWalletAmount = 0;

//     if (
//       applyGoldWallet &&
//       checkedItems.length > 0 &&
//       totalGoldGrams > 0 &&
//       grandTotal > 0
//     ) {
//       const goldEffectiveRate = liveGoldRate * userPurityMult;
//       const goldWalletBalance = parseFloat(
//         (totalGoldGrams * goldEffectiveRate).toFixed(2),
//       );

//       if (goldWalletBalance > 0) {
//         usedGoldWalletAmount = Math.min(goldWalletBalance, grandTotal);
//         const remainder = grandTotal - usedGoldWalletAmount;
//         if (remainder > 0 && remainder < 1) {
//           usedGoldWalletAmount =
//             goldWalletBalance >= grandTotal ? grandTotal : grandTotal - 1;
//         }
//         usedGoldWalletAmount = parseFloat(usedGoldWalletAmount.toFixed(2));
//       }
//     }

//     const afterGoldDeduction = parseFloat(
//       Math.max(0, grandTotal - usedGoldWalletAmount).toFixed(2),
//     );

//     if (
//       applySilverWallet &&
//       checkedItems.length > 0 &&
//       totalSilverGrams > 0 &&
//       afterGoldDeduction > 0
//     ) {
//       const silverWalletBalance = parseFloat(
//         (totalSilverGrams * liveSilverRate).toFixed(2),
//       );

//       if (silverWalletBalance > 0) {
//         usedSilverWalletAmount = Math.min(
//           silverWalletBalance,
//           afterGoldDeduction,
//         );
//         const remainder = afterGoldDeduction - usedSilverWalletAmount;
//         if (remainder > 0 && remainder < 1) {
//           usedSilverWalletAmount =
//             silverWalletBalance >= afterGoldDeduction
//               ? afterGoldDeduction
//               : afterGoldDeduction - 1;
//         }
//         usedSilverWalletAmount = parseFloat(usedSilverWalletAmount.toFixed(2));
//       }
//     }

//     const usedWalletAmount = parseFloat(
//       (usedGoldWalletAmount + usedSilverWalletAmount).toFixed(2),
//     );
//     const amountToPay = parseFloat(
//       Math.max(0, grandTotal - usedWalletAmount).toFixed(2),
//     );

//     const summary = [
//       {
//         key: "actual_gold",
//         name: t("actual_gold", lang),
//         value: actualGold.toFixed(2),
//       },

//       // changed: gift card purchased in this cart (shown only if present)
//       ...(giftCartAmount > 0
//         ? [
//           {
//             key: "gift_card",
//             name: t("gift_card", lang),
//             value: giftCartAmount.toFixed(2),
//           },
//         ]
//         : []),

//       // changed: previously-owned gift card used as discount now has its own key
//       ...(giftCardAmount > 0
//         ? [
//           {
//             key: "gift_card_discount",
//             name: "Gift Card Discount",
//             value: `-${giftCardAmount.toFixed(2)}`,
//           },
//         ]
//         : []),
//       ...(couponDiscount > 0
//         ? [
//           {
//             key: "coupon_discount",
//             name: `Coupon (${appliedCoupon.coupon_code})`,
//             value: `-${couponDiscount.toFixed(2)}`,
//           },
//         ]
//         : []),

//       // packing / extra charges (empty for store-pickup)
//       ...extraChargeRows,

//       {
//         key: "cgst",
//         name: `${t("cgst", lang)}(${cgstRate}%)`,
//         value: cgst.toFixed(2),
//       },
//       {
//         key: "sgst",
//         name: `${t("sgst", lang)}(${sgstRate}%)`,
//         value: sgst.toFixed(2),
//       },

//       // delivery charge row (door delivery only)
//       ...(isDoorDelivery && metalItems.length > 0
//         ? [
//           {
//             key: "delivery_charges",
//             name: t("delivery_charges", lang),
//             value: effectiveDeliveryCharges.toFixed(2),
//           },
//         ]
//         : []),

//       {
//         key: "grand_total",
//         name: t("grand_total", lang),
//         value: grandTotal.toFixed(2),
//       },

//       // wallet deduction (only when used_wallet = 1 and balance applied)
//       ...(usedGoldWalletAmount > 0
//         ? [
//           {
//             key: "gold_wallet_deduction",
//             name: "Gold Wallet Deduction",
//             value: `-${usedGoldWalletAmount.toFixed(2)}`,
//           },
//         ]
//         : []),
//       ...(usedSilverWalletAmount > 0
//         ? [
//           {
//             key: "silver_wallet_deduction",
//             name: "Silver Wallet Deduction",
//             value: `-${usedSilverWalletAmount.toFixed(2)}`,
//           },
//         ]
//         : []),
//       ...(usedWalletAmount > 0
//         ? [
//           {
//             key: "amount_to_pay",
//             name: "Amount to Pay",
//             value: amountToPay.toFixed(2),
//           },
//         ]
//         : []),
//     ];

//     const cartProductIds = metalItems
//       .map((i) => i.product_id)
//       .filter((id) => id && id !== "0");
//     const cartCateIds = metalItems.map((i) => i.cate_id).filter(Boolean);

//     const filteredCouponList = couponList.filter((c) => {
//       if (c.product_ids.length === 0) return true; // no restriction → show all
//       const hasMatchingProduct = c.product_ids.some((pid) =>
//         cartProductIds.includes(pid),
//       );
//       const hasMatchingCate = (c.cate_ids || []).some((cid) =>
//         cartCateIds.includes(cid),
//       );
//       return hasMatchingProduct || hasMatchingCate;
//     });
//     const goldCarat = userSaveOrderCart?.caratType || "24K";
//     const silverCaratRaw = userSaveOrderCartSilver?.caratType || "PureSilver";
//     const silverCarat =
//       silverCaratRaw === "PureSilver"
//         ? "999"
//         : silverCaratRaw === "Sterling"
//           ? "925"
//           : silverCaratRaw;
//     // ── 10. Return ────────────────────────────────────────────
//     return res.status(200).json({
//       text: "Success",
//       message: "Cart list fetched successfully",
//       data: hydratedItems,
//       summary,
//       grand_total: grandTotal.toFixed(2),
//       delivery_method: isDoorDelivery ? "online" : "store-pickup",
//       used_wallet: applyGoldWallet || applySilverWallet,
//       used_wallet_amount: usedWalletAmount.toFixed(2),
//       used_gold_wallet: applyGoldWallet,
//       used_gold_wallet_amount: usedGoldWalletAmount.toFixed(2),
//       used_silver_wallet: applySilverWallet,
//       used_silver_wallet_amount: usedSilverWalletAmount.toFixed(2),
//       amount_to_pay: amountToPay.toFixed(2),
//       gift_only_cart: checkedItems.length > 0 && metalItems.length === 0,
//       gift_card_cart_amount: giftCartAmount.toFixed(2),
//       live_rates: {
//         gold_rate: liveGoldRate.toFixed(2),
//         silver_rate: liveSilverRate.toFixed(2),
//         fetched_at: new Date().toISOString(),
//       },
//       similar_products: [],
//       partial_payments: null,
//       purchase_gold_content: "",
//       contact_details: {
//         site_contact_number: "",
//         site_contact_whatsapp: "",
//       },
//       // NEW: all saved addresses in list format
//       shipping_addresses: shippingList.map(serializeCartShipping),
//       user_details: {
//         gold_in_wallet: `${totalGoldGrams.toFixed(4)} (${goldCarat})`,
//         silver_in_wallet: `${totalSilverGrams.toFixed(4)} (${silverCarat})`,
//         amount_in_wallet: String(
//           walletData?.amount || walletData?.cash || walletData?.balance || "0",
//         ),
//         referral_bonus_amount: "0.00",
//         shipping_address: shippingStr,
//         shipping_address_id: selectedShipping
//           ? String(selectedShipping.id)
//           : "", // NEW
//         billing_address: billingStr,
//       },
//       delivery_options: [
//         { key: "online", value: t("door_delivery", lang) },
//         { key: "store-pickup", value: t("store_pickup", lang) },
//       ],
//       isShowPartialPayment: "1",
//       coupon_code_data:
//         filteredCouponList.length > 0 ? filteredCouponList : null,
//       coupon_code_available: filteredCouponList.length > 0 ? "1" : "0",
//       coupon_code: appliedCoupon ? appliedCoupon.coupon_code : "",
//       coupon_discount: couponDiscount.toFixed(2),
//       coupon_message: couponMessage,
//       coupon_code_note: t("enter_coupon_code", lang),
//       use_wallet_notes: t("use_wallet_notes", lang),
//       use_referral_notes: t("use_referral_notes", lang),
//       use_wallet_option_enabled: "1",
//       checked_products: String(checkedItems.length),
//     });
//   } catch (err) {
//     console.error("app-cart-lists error:", err);
//     return res.status(500).json({
//       text: "Error",
//       message: err.message,
//     });
//   }
// });

router.post("/app-cart-lists", async (req, res) => {
  try {
    const {
      user_id,
      lang = "en",
      delivery_method,
      used_wallet = 0,
      gold_wallet = 0,
      silver_wallet = 0,
      coupon_code = "",
      shipping_address_id,
    } = req.body;

    const useGoldWallet = [1, "1", true, "true"].includes(gold_wallet);
    const useSilverWallet = [1, "1", true, "true"].includes(silver_wallet);
    // fallback: if old used_wallet sent, treat as gold
    const useWallet = [1, "1", true, "true"].includes(used_wallet);
    const applyGoldWallet = useGoldWallet || useWallet;
    const applySilverWallet = useSilverWallet;

    if (!user_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id is required.",
      });
    }

    // ── 0. Normalize payload flags ────────────────────────────
    const method = String(delivery_method || "")
      .toLowerCase()
      .trim();

    // door delivery → delivery + packing charges apply
    // store-pickup  → both are 0
    const isDoorDelivery = [
      "online",
      "delivery",
      "door-delivery",
      "door_delivery",
    ].includes(method);

    // used_wallet can arrive as 1, "1", true or "true"

    // ── 1. Fetch cart items ───────────────────────────────────
    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: {
        userId: parseInt(user_id, 10),
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
      orderBy: { created: "desc" },
    });

    const imageRows = await prisma.$queryRaw`
      SELECT id, product_image FROM amigo_shopping_carts
      WHERE user_id = ${parseInt(user_id, 10)}
    `;
    const imageMap = new Map(
      imageRows.map((r) => [Number(r.id), r.product_image]),
    );

    // Gift items -> first image from gift card settings
    const isGiftItem = (item) =>
      String(item.itemType || "").toLowerCase() === "gift" ||
      Number(item.giftId || 0) > 0;

    const giftItems = cartItems.filter(isGiftItem);

    const giftSettingId = (item) => Number(item.giftId || item.productId || 0);

    const giftSettingIds = [
      ...new Set(giftItems.map(giftSettingId).filter(Boolean)),
    ];

    const giftSettings = giftSettingIds.length
      ? await prisma.amigoGiftCardSettings.findMany({
        where: { id: { in: giftSettingIds } },
        select: { id: true, images: true },
      })
      : [];

    const giftImageMap = new Map(
      giftSettings.map((g) => [
        g.id,
        g.images?.length ? getImageUrl(g.images[0]) : "",
      ]),
    );

    // Gift items -> first image from gift card settings
    for (const item of cartItems) {
      if (isGiftItem(item)) {
        const img = giftImageMap.get(giftSettingId(item));
        if (img) imageMap.set(Number(item.id), img);
      }
    }
    // Redeem items -> redeem-gold / redeem-silver image
    for (const item of cartItems) {
      if (isRedeemItem(item)) {
        imageMap.set(
          Number(item.id),
          String(item.metalType || "").toLowerCase() === "silver"
            ? REDEEM_IMAGES.silver
            : REDEEM_IMAGES.gold,
        );
      }
    }

    console.log(
      giftItems.map((i) => ({
        id: i.id,
        itemType: i.itemType,
        giftId: i.giftId,
        productId: i.productId,
        img: imageMap.get(Number(i.id)),
      })),
    );

    // ── 2. Fetch charges config ───────────────────────────────
    const chargesConfig = await prisma.amigoMetalOtherCharges.findFirst({
      orderBy: { id: "desc" },
    });

    const isFreeDelivery =
      chargesConfig?.freeDelivery === true || chargesConfig?.freeDelivery == 1;

    // delivery charge → door delivery only
    const deliveryCharges = isDoorDelivery
      ? isFreeDelivery
        ? 0
        : Number(chargesConfig?.deliveryCharge || 0)
      : 0;

    const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
    const cgstRate = buyGstRate / 2;
    const sgstRate = buyGstRate / 2;

    const buyCharges = Array.isArray(chargesConfig?.buyCharges)
      ? chargesConfig.buyCharges.filter((c) => Number(c.value) > 0)
      : [];

    // ── 3. Fetch live gold rate ────────────────────────────────
    let liveGoldRate = 0;
    let liveSilverRate = 0;

    try {
      const mcxRates = await getMcxRates();
      liveGoldRate = mcxRates.gold["24K"];
      liveSilverRate = mcxRates.silver;
    } catch (rateErr) {
      console.error("Gold rate fetch error:", rateErr.message);
    }

    // ── 4. Fetch user, addresses, wallet data ─────────────────
    const user = await prisma.amigoUsers.findFirst({
      where: { id: Number(user_id) },
      select: {
        walletBalances: true,
        goldSavings: true,
        silverSavings: true,
        // CHANGED: all addresses (all columns), primary first
        shippingAddresses: {
          orderBy: [{ primary: "desc" }, { id: "asc" }],
        },
        billingAddress: {
          select: {
            billAddFullName: true,
            billAddStreetAddress: true,
            billAddLocality: true,
            billAddCity: true,
            billAddState: true,
            billAddCountry: true,
            billAddPostalCode: true,
          },
        },
      },
    });

    let walletData = {};
    try {
      walletData = JSON.parse(user?.walletBalances || "{}");
    } catch {
      walletData = {};
    }

    // CHANGED: full list + selected address (selected id, else primary)
    const shippingList = user?.shippingAddresses || [];
    const selectedShipping =
      shippingList.find((a) => String(a.id) === String(shipping_address_id)) ||
      shippingList[0];

    const shippingStr = selectedShipping
      ? [
        selectedShipping.address1,
        selectedShipping.address2,
        selectedShipping.city,
        selectedShipping.state,
        selectedShipping.country,
        selectedShipping.postalCode,
      ]
        .filter(Boolean)
        .join(", ")
      : "";

    const billing = user?.billingAddress;
    const billingStr = billing
      ? [
        billing.billAddFullName,
        billing.billAddStreetAddress,
        billing.billAddLocality,
        billing.billAddCity,
        billing.billAddState,
        billing.billAddCountry,
        billing.billAddPostalCode,
      ]
        .filter(Boolean)
        .join(", ")
      : "";

    // ── 5. Fetch gift card ────────────────────────────────────
    const giftCard = await prisma.amigoGiftcards
      .findFirst({
        where: {
          userId: Number(user_id),
          cardStatus: "active",
          paymentStatus: "completed",
        },
      })
      .catch(() => null);

    const giftCardAmount = Number(giftCard?.priceValue || 0);

    // ── 6. Fetch available coupons ────────────────────────────
    let couponList = [];
    try {
      const todayStr = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      });

      // works for Date objects and strings
      const toStr = (d) => {
        if (!d) return null;
        if (typeof d === "string") return d.slice(0, 10);
        const dt = new Date(d);
        return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
      };

      const uid = Number(user_id);

      const allLive = await prisma.amigoCouponCode.findMany({
        where: { status: 0 }, // 0 = Active
        include: {
          couponUsers: { select: { userId: true } },
          couponProducts: { select: { productId: true } },
        },
      });

      console.log("coupons live:", allLive.length, "| today:", todayStr);

      couponList = allLive
        .filter((c) => {
          // date range
          const from = toStr(c.fromDate);
          const to = toStr(c.toDate);
          if (from && from > todayStr) return false;
          if (to && to < todayStr) return false;

          // customer scope
          if (c.customerScope === "particular") {
            if (!c.couponUsers.some((u) => u.userId === uid)) return false;
          }

          return true;
        })
        .map((c) => ({
          coupon_id: String(c.id),
          coupon_code: c.couponLabel,
          coupon_type: c.couponType,
          discount_type: c.discountType === 1 ? "percentage" : "flat",
          discount_value: c.priceValue
            ? Number(c.priceValue).toFixed(2)
            : "0.00",
          description: c.description || "",
          from_date: toStr(c.fromDate),
          to_date: toStr(c.toDate),
          customer_scope: c.customerScope || "all",
          product_ids: c.couponProducts.map((p) => String(p.productId)),
          is_applicable: true,
        }));

      console.log("coupons for this user:", couponList.length);
    } catch (couponErr) {
      console.error("Coupon fetch error:", couponErr);
      couponList = [];
    }

    // ── 7. Hydrate cart items with live gold rate ─────────────
    const [userSaveOrderCart, userSaveOrderCartSilver] = await Promise.all([
      prisma.digigoldOrder.findFirst({
        where: {
          userId: Number(user_id),
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
      prisma.digigoldOrder.findFirst({
        where: {
          userId: Number(user_id),
          metalType: { in: ["silver", "SILVER"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
    ]);
    const purityMapCart = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
    };
    const userPurityMult =
      purityMapCart[userSaveOrderCart?.caratType || "24K"] || 1;

    const hydratedItems = cartItems.map((item) => {
      const weight = Number(item.weight || 0);
      const metalType = (item.metalType || "").toLowerCase();
      const purity = Number(item.purity || 0);

      let liveRate = 0;
      if (metalType === "gold") {
        liveRate = liveGoldRate * userPurityMult;
      } else if (metalType === "silver") {
        const purityPct = purity > 0 ? purity : 100;
        liveRate = liveSilverRate * (purityPct / 100);
      }

      const itemQty = Number(item.quantity || 1);
      const livePrice = parseFloat((weight * liveRate * itemQty).toFixed(2));
      const makingCharge = Number(item.makingCharges || 0) * itemQty;
      const liveIndtotal = parseFloat((livePrice + makingCharge).toFixed(2));
      const liveTotal = parseFloat(
        (liveIndtotal - Number(item.discountAmount || 0)).toFixed(2),
      );

      return {
        id: String(item.id),
        created: item.created
          ? new Date(item.created)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        modified: item.modified
          ? new Date(item.modified)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        tmp_cart_id: item.tmpCartId || "",
        user_id: String(item.userId || ""),
        product_id: String(item.productId || ""),
        product_item_id: "0",
        cate_id: item.cateId || "",
        product_type: item.itemType || "",
        wastage_discount_amount: "0",
        product_discount: "",
        product_discount_amount: "",
        wastage_discount: "0",
        product_weight: weight.toFixed(4),
        gold_type: item.purity || "0",
        metal_type: item.metalType || "",
        gold: weight.toFixed(4),
        gold_rate: liveRate > 0 ? liveRate.toFixed(2) : "",
        price:
          livePrice > 0
            ? livePrice.toFixed(2)
            : Number(item.price || 0).toFixed(2),
        reg_price: "",
        sale_price: "",
        offer_price: "",
        sku: item.sellId || "",
        weight: "",
        quantity: String(item.quantity || "1"),
        indtotal:
          liveIndtotal > 0
            ? liveIndtotal.toFixed(2)
            : Number(item.indtotal || 0).toFixed(2),
        amount:
          livePrice > 0
            ? livePrice.toFixed(2)
            : Number(item.price || 0).toFixed(2),
        total:
          liveTotal > 0
            ? liveTotal.toFixed(2)
            : Number(item.total || 0).toFixed(2),
        product_shipping_cost: Number(item.productShippingCost || 0).toFixed(2),
        othercharges: "0",
        wastage: "0",
        wastagecharges: "0",
        product_tax_cost: Number(item.productTaxCost || 0).toFixed(2),
        discountAmount: Number(item.discountAmount || 0).toFixed(2),
        giftdiscountAmount: "",
        other_charges_values: "[]",
        attribute_value: "0",
        attribute_value_id: "0",
        attributes: item.attributeValues || "",
        customized_product_image: "",
        data: "",
        cart_type: item.cartType || "1",
        gift_id: "0",
        is_checked: item.isChecked === true || item.isChecked === 1 ? "1" : "0",
        item_type: item.itemType || "product",
        dust_percent_amount: "",
        dust_percent: "",
        wastage_type: "",
        making_charge_type: item.makingChargeType || "",
        making_charges: item.makingCharges
          ? Number(item.makingCharges).toFixed(2)
          : "",
        discount: "",
        pro_img: imageMap.get(Number(item.id)) || "",
        product_name: item.productName || "",
        product_sku: item.productName || "",
        instant_product_weight: "",
        is_gift: isGiftItem(item), // changed (new flag: gift card item in cart)
      };
    });

    // ── 8. Build summary ──────────────────────────────────────
    const checkedItems = hydratedItems.filter(
      (item) => item.is_checked === "1",
    );

    // changed: split checked items into metal items and gift-card items
    const metalItems = checkedItems.filter((item) => !item.is_gift); // changed
    const giftCartItems = checkedItems.filter((item) => item.is_gift); // changed

    // changed: actualGold is now METAL items only (gift cards excluded)
    const actualGold = metalItems.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0,
    );

    // changed: gift cards purchased in this cart (no GST)
    const giftCartAmount = giftCartItems.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0,
    );

    // ── Coupon discount ───────────────────────────────────────
    let couponDiscount = 0;
    let appliedCoupon = null;
    let couponMessage = "";

    const enteredCode = String(coupon_code || "")
      .trim()
      .toLowerCase();
    if (enteredCode) {
      // couponList is already filtered by status, date range and customer scope
      appliedCoupon = couponList.find(
        (c) =>
          String(c.coupon_code || "")
            .trim()
            .toLowerCase() === enteredCode,
      );

      if (!appliedCoupon) {
        couponMessage = "Invalid or expired coupon";
      } else {
        // product-specific coupon → only those items count; otherwise all metal items
        const scoped = appliedCoupon.product_ids.length > 0;
        const eligibleBase = metalItems
          .filter(
            (i) => !scoped || appliedCoupon.product_ids.includes(i.product_id),
          )
          .reduce((s, i) => s + Number(i.total || 0), 0);

        const val = Number(appliedCoupon.discount_value || 0);
        const raw =
          appliedCoupon.discount_type === "percentage"
            ? (eligibleBase * val) / 100
            : val;

        couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

        if (couponDiscount <= 0) {
          appliedCoupon = null;
          couponMessage = "Coupon not applicable to items in your cart";
        }
      }
    }

    // gift card can't push the taxable amount below zero
    const taxableAmount = Math.max(
      0,
      actualGold - giftCardAmount - couponDiscount,
    );

    const cgst = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
    const sgst = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));

    // packing / extra charges — door delivery ONLY (store-pickup → none)
    // changed: also skipped when there are no metal items (gift-card-only cart)
    // packing / extra charges — door delivery ONLY (store-pickup → none)
    // rows with amount <= 0 are dropped (not shown in summary)
    const extraChargeRows =
      isDoorDelivery && metalItems.length > 0
        ? buyCharges
          .map((charge) => {
            const val = Number(charge.value || 0);
            const isPercent = charge.type
              ? ["percent", "percentage", "%"].includes(
                String(charge.type).toLowerCase(),
              )
              : true;
            const amt = isPercent ? (taxableAmount * val) / 100 : val;
            return {
              key:
                charge.name?.toLowerCase().replace(/\s+/g, "_") ||
                "extra_charge",
              name: charge.name || "Extra Charge",
              value: parseFloat(amt.toFixed(2)).toFixed(2),
            };
          })
          .filter((r) => Number(r.value) > 0) // hide if <= 0
        : [];

    const extraChargesTotal = extraChargeRows.reduce(
      (sum, r) => sum + Number(r.value),
      0,
    );

    // changed: gift card amount is added AFTER tax (untaxed)
    const salesTotal = parseFloat(
      (
        taxableAmount +
        cgst +
        sgst +
        extraChargesTotal +
        giftCartAmount
      ).toFixed(2), // changed
    );

    // delivery charge → door delivery only, and only when metal items are checked
    const effectiveDeliveryCharges =
      isDoorDelivery && metalItems.length > 0 ? deliveryCharges : 0; // changed

    const grandTotal = parseFloat(
      (salesTotal + effectiveDeliveryCharges).toFixed(2),
    );

    // ── 9. Wallet ─────────────────────────────────────────────
    const walletTotals = await getWalletTotals(prisma, Number(user_id));
    const totalGoldGrams = walletTotals.gold.grams;
    const totalSilverGrams = walletTotals.silver.grams;

    // wallet deduction — applied on grandTotal (includes delivery + packing
    // for door delivery, and 0 of both for store-pickup)
    let usedGoldWalletAmount = 0;
    let usedSilverWalletAmount = 0;

    if (
      applyGoldWallet &&
      checkedItems.length > 0 &&
      totalGoldGrams > 0 &&
      grandTotal > 0
    ) {
      const goldEffectiveRate = liveGoldRate * userPurityMult;
      const goldWalletBalance = parseFloat(
        (totalGoldGrams * goldEffectiveRate).toFixed(2),
      );

      if (goldWalletBalance > 0) {
        usedGoldWalletAmount = Math.min(goldWalletBalance, grandTotal);
        const remainder = grandTotal - usedGoldWalletAmount;
        if (remainder > 0 && remainder < 1) {
          usedGoldWalletAmount =
            goldWalletBalance >= grandTotal ? grandTotal : grandTotal - 1;
        }
        usedGoldWalletAmount = parseFloat(usedGoldWalletAmount.toFixed(2));
      }
    }

    const afterGoldDeduction = parseFloat(
      Math.max(0, grandTotal - usedGoldWalletAmount).toFixed(2),
    );

    if (
      applySilverWallet &&
      checkedItems.length > 0 &&
      totalSilverGrams > 0 &&
      afterGoldDeduction > 0
    ) {
      const silverWalletBalance = parseFloat(
        (totalSilverGrams * liveSilverRate).toFixed(2),
      );

      if (silverWalletBalance > 0) {
        usedSilverWalletAmount = Math.min(
          silverWalletBalance,
          afterGoldDeduction,
        );
        const remainder = afterGoldDeduction - usedSilverWalletAmount;
        if (remainder > 0 && remainder < 1) {
          usedSilverWalletAmount =
            silverWalletBalance >= afterGoldDeduction
              ? afterGoldDeduction
              : afterGoldDeduction - 1;
        }
        usedSilverWalletAmount = parseFloat(usedSilverWalletAmount.toFixed(2));
      }
    }

    const usedWalletAmount = parseFloat(
      (usedGoldWalletAmount + usedSilverWalletAmount).toFixed(2),
    );
    const amountToPay = parseFloat(
      Math.max(0, grandTotal - usedWalletAmount).toFixed(2),
    );

    const summary = [
      {
        key: "actual_gold",
        name: t("actual_gold", lang),
        value: actualGold.toFixed(2),
      },

      // changed: gift card purchased in this cart (shown only if present)
      ...(giftCartAmount > 0
        ? [
          {
            key: "gift_card",
            name: t("gift_card", lang),
            value: giftCartAmount.toFixed(2),
          },
        ]
        : []),

      // changed: previously-owned gift card used as discount now has its own key
      ...(giftCardAmount > 0
        ? [
          {
            key: "gift_card_discount",
            name: "Gift Card Discount",
            value: `-${giftCardAmount.toFixed(2)}`,
          },
        ]
        : []),
      ...(couponDiscount > 0
        ? [
          {
            key: "coupon_discount",
            name: `Coupon (${appliedCoupon.coupon_code})`,
            value: `-${couponDiscount.toFixed(2)}`,
          },
        ]
        : []),

      // packing / extra charges (empty for store-pickup)
      ...extraChargeRows,

      {
        key: "cgst",
        name: `${t("cgst", lang)}(${cgstRate}%)`,
        value: cgst.toFixed(2),
      },
      {
        key: "sgst",
        name: `${t("sgst", lang)}(${sgstRate}%)`,
        value: sgst.toFixed(2),
      },

      // delivery charge row (door delivery only)
      ...(isDoorDelivery && metalItems.length > 0
        ? [
          {
            key: "delivery_charges",
            name: t("delivery_charges", lang),
            value: effectiveDeliveryCharges.toFixed(2),
          },
        ]
        : []),

      {
        key: "grand_total",
        name: t("grand_total", lang),
        value: grandTotal.toFixed(2),
      },

      // wallet deduction (only when used_wallet = 1 and balance applied)
      ...(usedGoldWalletAmount > 0
        ? [
          {
            key: "gold_wallet_deduction",
            name: "Gold Wallet Deduction",
            value: `-${usedGoldWalletAmount.toFixed(2)}`,
          },
        ]
        : []),
      ...(usedSilverWalletAmount > 0
        ? [
          {
            key: "silver_wallet_deduction",
            name: "Silver Wallet Deduction",
            value: `-${usedSilverWalletAmount.toFixed(2)}`,
          },
        ]
        : []),
      ...(usedWalletAmount > 0
        ? [
          {
            key: "amount_to_pay",
            name: "Amount to Pay",
            value: amountToPay.toFixed(2),
          },
        ]
        : []),
    ];

    const cartProductIds = metalItems
      .map((i) => i.product_id)
      .filter((id) => id && id !== "0");
    const cartCateIds = metalItems.map((i) => i.cate_id).filter(Boolean);

    const filteredCouponList = couponList.filter((c) => {
      if (c.product_ids.length === 0) return true; // no restriction → show all
      const hasMatchingProduct = c.product_ids.some((pid) =>
        cartProductIds.includes(pid),
      );
      const hasMatchingCate = (c.cate_ids || []).some((cid) =>
        cartCateIds.includes(cid),
      );
      return hasMatchingProduct || hasMatchingCate;
    });
    const goldCarat = userSaveOrderCart?.caratType || "24K";
    const silverCaratRaw = userSaveOrderCartSilver?.caratType || "PureSilver";
    const silverCarat =
      silverCaratRaw === "PureSilver"
        ? "999"
        : silverCaratRaw === "Sterling"
          ? "925"
          : silverCaratRaw;
    // ── 10. Return ────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Cart list fetched successfully",
      data: hydratedItems,
      summary,
      grand_total: grandTotal.toFixed(2),
      delivery_method: isDoorDelivery ? "online" : "store-pickup",
      used_wallet: applyGoldWallet || applySilverWallet,
      used_wallet_amount: usedWalletAmount.toFixed(2),
      used_gold_wallet: applyGoldWallet,
      used_gold_wallet_amount: usedGoldWalletAmount.toFixed(2),
      used_silver_wallet: applySilverWallet,
      used_silver_wallet_amount: usedSilverWalletAmount.toFixed(2),
      amount_to_pay: amountToPay.toFixed(2),
      gift_only_cart: checkedItems.length > 0 && metalItems.length === 0,
      gift_card_cart_amount: giftCartAmount.toFixed(2),
      live_rates: {
        gold_rate: liveGoldRate.toFixed(2),
        silver_rate: liveSilverRate.toFixed(2),
        fetched_at: new Date().toISOString(),
      },
      similar_products: [],
      partial_payments: null,
      purchase_gold_content: "",
      contact_details: {
        site_contact_number: "",
        site_contact_whatsapp: "",
      },
      // NEW: all saved addresses in list format
      shipping_addresses: shippingList.map(serializeCartShipping),
      user_details: {
        gold_in_wallet: `${totalGoldGrams.toFixed(4)} (${goldCarat})`,
        silver_in_wallet: `${totalSilverGrams.toFixed(4)} (${silverCarat})`,
        amount_in_wallet: String(
          walletData?.amount || walletData?.cash || walletData?.balance || "0",
        ),
        referral_bonus_amount: "0.00",
        shipping_address: shippingStr,
        shipping_address_id: selectedShipping
          ? String(selectedShipping.id)
          : "", // NEW
        billing_address: billingStr,
      },
      delivery_options: [
        { key: "online", value: t("door_delivery", lang) },
        { key: "store-pickup", value: t("store_pickup", lang) },
      ],
      isShowPartialPayment: "1",
      coupon_code_data:
        filteredCouponList.length > 0 ? filteredCouponList : null,
      coupon_code_available: filteredCouponList.length > 0 ? "1" : "0",
      coupon_code: appliedCoupon ? appliedCoupon.coupon_code : "",
      coupon_discount: couponDiscount.toFixed(2),
      coupon_message: couponMessage,
      coupon_code_note: t("enter_coupon_code", lang),
      use_wallet_notes: t("use_wallet_notes", lang),
      use_referral_notes: t("use_referral_notes", lang),
      use_wallet_option_enabled: "1",
      checked_products: String(checkedItems.length),
      cart_empty_image: "",
      // cart_empty_title: "Your Cart is Empty",
      // cart_empty_subtitle: "Looks like you haven't added anything to your cart yet.",
      // cart_empty_button_text: "Shop Now",
      // cart_empty_navigation: "home",
      cart_empty_title: "Your Cart is Empty!",
      cart_empty_subtitle: "Looks like you haven't added anything to your cart yet. Explore our products and find something you love.",
      cart_empty_button_text: "Continue Shopping",
      cart_empty_navigation: "ecommerce-home"
    });
  } catch (err) {
    console.error("app-cart-lists error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

router.post("/app-view-cart-lists", async (req, res) => {
  try {
    // NEW: shipping_address_id (optional) = address picked in the app
    const { user_id, lang = "en", shipping_address_id } = req.body;

    if (!user_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id is required.",
      });
    }

    // ── 1. Fetch cart items ───────────────────────────────────
    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: {
        userId: parseInt(user_id, 10),
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
      orderBy: { created: "desc" },
    });

    const imageRows = await prisma.$queryRaw`
      SELECT id, product_image FROM amigo_shopping_carts
      WHERE user_id = ${parseInt(user_id, 10)}
    `;
    const imageMap = new Map(
      imageRows.map((r) => [Number(r.id), r.product_image]),
    );

    // Gift items -> first image from gift card settings
    const isGiftItem = (item) =>
      String(item.itemType || "").toLowerCase() === "gift" ||
      Number(item.giftId || 0) > 0;

    const giftItems = cartItems.filter(isGiftItem);

    const giftSettingId = (item) => Number(item.giftId || item.productId || 0);

    const giftSettingIds = [
      ...new Set(giftItems.map(giftSettingId).filter(Boolean)),
    ];

    const giftSettings = giftSettingIds.length
      ? await prisma.amigoGiftCardSettings.findMany({
        where: { id: { in: giftSettingIds } },
        select: { id: true, images: true },
      })
      : [];

    const giftImageMap = new Map(
      giftSettings.map((g) => [
        g.id,
        g.images?.length ? getImageUrl(g.images[0]) : "",
      ]),
    );

    for (const item of cartItems) {
      if (isRedeemItem(item)) {
        imageMap.set(
          Number(item.id),
          String(item.metalType || "").toLowerCase() === "silver"
            ? REDEEM_IMAGES.silver
            : REDEEM_IMAGES.gold,
        );
      }
    }
    // Gift items -> first image from gift card settings
    for (const item of cartItems) {
      if (isGiftItem(item)) {
        const img = giftImageMap.get(giftSettingId(item));
        if (img) imageMap.set(Number(item.id), img);
      }
    }

    console.log(
      giftItems.map((i) => ({
        id: i.id,
        itemType: i.itemType,
        giftId: i.giftId,
        productId: i.productId,
        img: imageMap.get(Number(i.id)),
      })),
    );

    // ── 2. Fetch charges config ───────────────────────────────
    const chargesConfig = await prisma.amigoMetalOtherCharges.findFirst({
      orderBy: { id: "desc" },
    });

    const deliveryCharges = chargesConfig?.freeDelivery
      ? 0
      : Number(chargesConfig?.deliveryCharge || 0);

    const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
    const cgstRate = buyGstRate / 2;
    const sgstRate = buyGstRate / 2;

    const buyCharges = Array.isArray(chargesConfig?.buyCharges)
      ? chargesConfig.buyCharges
      : [];

    // ── 3. Fetch live gold rate ────────────────────────────────
    let liveGoldRate = 0;
    let liveSilverRate = 0;

    try {
      const mcxRates = await getMcxRates();
      liveGoldRate = mcxRates.gold["24K"];
      liveSilverRate = mcxRates.silver;
    } catch (rateErr) {
      console.error("Gold rate fetch error:", rateErr.message);
    }

    const user = await prisma.amigoUsers.findFirst({
      where: { id: Number(user_id) },
      select: {
        walletBalances: true,
        goldSavings: true,
        silverSavings: true,
        // CHANGED: all addresses (all columns), primary first
        shippingAddresses: {
          orderBy: [{ primary: "desc" }, { id: "asc" }],
        },
        billingAddress: {
          select: {
            billAddFullName: true,
            billAddStreetAddress: true,
            billAddLocality: true,
            billAddCity: true,
            billAddState: true,
            billAddCountry: true,
            billAddPostalCode: true,
          },
        },
      },
    });

    let walletData = {};
    try {
      walletData = JSON.parse(user?.walletBalances || "{}");
    } catch {
      walletData = {};
    }

    // CHANGED: full list + selected address (selected id, else primary)
    const shippingList = user?.shippingAddresses || [];
    const selectedShipping =
      shippingList.find((a) => String(a.id) === String(shipping_address_id)) ||
      shippingList[0];

    const shippingStr = selectedShipping
      ? [
        selectedShipping.address1,
        selectedShipping.address2,
        selectedShipping.city,
        selectedShipping.state,
        selectedShipping.country,
        selectedShipping.postalCode,
      ]
        .filter(Boolean)
        .join(", ")
      : "";

    const billing = user?.billingAddress;
    const billingStr = billing
      ? [
        billing.billAddFullName,
        billing.billAddStreetAddress,
        billing.billAddLocality,
        billing.billAddCity,
        billing.billAddState,
        billing.billAddCountry,
        billing.billAddPostalCode,
      ]
        .filter(Boolean)
        .join(", ")
      : "";

    // ── 5. Fetch gift card ────────────────────────────────────
    const giftCard = await prisma.amigoGiftcards
      .findFirst({
        where: {
          userId: Number(user_id),
          cardStatus: "active",
          paymentStatus: "completed",
        },
      })
      .catch(() => null);

    const giftCardAmount = Number(giftCard?.priceValue || 0);

    // ── 6. Fetch available coupons ────────────────────────────
    // ── 6. Fetch available coupons ────────────────────────────
    let couponList = [];
    try {
      const todayStr = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      });

      // works for Date objects and strings
      const toStr = (d) => {
        if (!d) return null;
        if (typeof d === "string") return d.slice(0, 10);
        const dt = new Date(d);
        return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
      };

      const uid = Number(user_id);

      const allLive = await prisma.amigoCouponCode.findMany({
        where: { status: 0 }, // 0 = Active
        include: {
          couponUsers: { select: { userId: true } },
          couponProducts: { select: { productId: true } },
        },
      });

      console.log("coupons live:", allLive.length, "| today:", todayStr);

      couponList = allLive
        .filter((c) => {
          // date range
          const from = toStr(c.fromDate);
          const to = toStr(c.toDate);
          if (from && from > todayStr) return false;
          if (to && to < todayStr) return false;

          // customer scope
          if (c.customerScope === "particular") {
            if (!c.couponUsers.some((u) => u.userId === uid)) return false;
          }

          return true;
        })
        .map((c) => ({
          coupon_id: String(c.id),
          coupon_code: c.couponLabel,
          coupon_type: c.couponType,
          discount_type: c.discountType === 1 ? "percentage" : "flat",
          discount_value: c.priceValue
            ? Number(c.priceValue).toFixed(2)
            : "0.00",
          description: c.description || "",
          from_date: toStr(c.fromDate),
          to_date: toStr(c.toDate),
          customer_scope: c.customerScope || "all",
          product_ids: c.couponProducts.map((p) => String(p.productId)),
          is_applicable: true,
        }));

      console.log("coupons for this user:", couponList.length);
    } catch (couponErr) {
      console.error("Coupon fetch error:", couponErr);
      couponList = [];
    }

    // ── 7. Hydrate cart items with live gold rate ─────────────
    const userSaveOrderCart = await prisma.digigoldOrder.findFirst({
      where: {
        userId: Number(user_id),
        metalType: { in: ["gold", "GOLD"] },
        orderType: { in: ["save", "sip"] },
      },
      orderBy: { id: "asc" },
      select: { caratType: true },
    });
    const purityMapCart = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
    };
    const userPurityMult =
      purityMapCart[userSaveOrderCart?.caratType || "24K"] || 1;

    const hydratedItems = cartItems.map((item) => {
      const weight = Number(item.weight || 0);
      const metalType = (item.metalType || "").toLowerCase();
      const purity = Number(item.purity || 0);

      // e.g. 91.6 for 22K

      // Calculate live price based on metal type
      let liveRate = 0;
      if (metalType === "gold") {
        liveRate = liveGoldRate * userPurityMult;
      } else if (metalType === "silver") {
        const purityPct = purity > 0 ? purity : 100;
        liveRate = liveSilverRate * (purityPct / 100);
      }

      const itemQty = Number(item.quantity || 1);
      const livePrice = parseFloat((weight * liveRate * itemQty).toFixed(2));
      const makingCharge = Number(item.makingCharges || 0) * itemQty;
      const liveIndtotal = parseFloat((livePrice + makingCharge).toFixed(2));
      const liveTotal = parseFloat(
        (liveIndtotal - Number(item.discountAmount || 0)).toFixed(2),
      );

      return {
        id: String(item.id),
        created: item.created
          ? new Date(item.created)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        modified: item.modified
          ? new Date(item.modified)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        tmp_cart_id: item.tmpCartId || "",
        user_id: String(item.userId || ""),
        product_id: String(item.productId || ""),
        product_item_id: "0",
        cate_id: item.cateId || "",
        product_type: item.itemType || "",
        wastage_discount_amount: "0",
        product_discount: "",
        product_discount_amount: "",
        wastage_discount: "0",
        product_weight: weight.toFixed(4),
        gold_type: item.purity || "0",
        metal_type: item.metalType || "",
        gold: weight.toFixed(4),
        gold_rate: liveRate > 0 ? liveRate.toFixed(2) : "", // ← live rate
        price:
          livePrice > 0
            ? livePrice.toFixed(2)
            : Number(item.price || 0).toFixed(2), // ← live price
        reg_price: "",
        sale_price: "",
        offer_price: "",
        sku: item.sellId || "",
        weight: "",
        quantity: String(item.quantity || "1"),
        indtotal:
          liveIndtotal > 0
            ? liveIndtotal.toFixed(2)
            : Number(item.indtotal || 0).toFixed(2),
        amount:
          livePrice > 0
            ? livePrice.toFixed(2)
            : Number(item.price || 0).toFixed(2),
        total:
          liveTotal > 0
            ? liveTotal.toFixed(2)
            : Number(item.total || 0).toFixed(2),
        product_shipping_cost: Number(item.productShippingCost || 0).toFixed(2),
        othercharges: "0",
        wastage: "0",
        wastagecharges: "0",
        product_tax_cost: Number(item.productTaxCost || 0).toFixed(2),
        discountAmount: Number(item.discountAmount || 0).toFixed(2),
        giftdiscountAmount: "",
        other_charges_values: "[]",
        attribute_value: "0",
        attribute_value_id: "0",
        attributes: item.attributeValues || "",
        customized_product_image: "",
        data: "",
        cart_type: item.itemType === "buy" ? "1" : "2",
        gift_id: "0",
        is_checked:
          item.isChecked === true ||
            item.isChecked === 1 ||
            item.isChecked === "1"
            ? "1"
            : "0",
        item_type: item.itemType || "product",
        dust_percent_amount: "",
        dust_percent: "",
        wastage_type: "",
        making_charge_type: item.makingChargeType || "",
        making_charges: item.makingCharges
          ? Number(item.makingCharges).toFixed(2)
          : "",
        discount: "",
        pro_img: imageMap.get(Number(item.id)) || "",
        product_name: item.productName || "",
        product_sku: item.productName || "",
        instant_product_weight: "",
        is_gift: isGiftItem(item), // changed (new flag: gift card item in cart)
      };
    });

    // ── 8. Build summary ──────────────────────────────────────

    // changed: split into metal items and gift-card items
    const metalItems = hydratedItems.filter((item) => !item.is_gift); // changed
    const giftCartItems = hydratedItems.filter((item) => item.is_gift); // changed

    // changed: actualGold is METAL items only (gift cards excluded)
    const actualGold = metalItems.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0,
    );

    // changed: gift cards purchased in this cart (no GST)
    const giftCartAmount = giftCartItems.reduce(
      (sum, item) => sum + Number(item.total || 0),
      0,
    );

    const taxableAmount = actualGold - giftCardAmount;

    const cgst = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
    const sgst = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));

    // build rows once, hide any with amount <= 0
    const extraChargeRows = buyCharges
      .map((charge) => ({
        key: charge.name?.toLowerCase().replace(/\s+/g, "_") || "extra_charge",
        name: charge.name || "Extra Charge",
        value: parseFloat(
          ((taxableAmount * Number(charge.value || 0)) / 100).toFixed(2),
        ).toFixed(2),
      }))
      .filter((r) => Number(r.value) > 0); // hide if <= 0

    // total comes AFTER the rows exist
    const extraChargesTotal = extraChargeRows.reduce(
      (sum, r) => sum + Number(r.value),
      0,
    );

    // changed: gift card amount added AFTER tax (untaxed)
    const salesTotal = parseFloat(
      (
        taxableAmount +
        cgst +
        sgst +
        extraChargesTotal +
        giftCartAmount
      ).toFixed(2), // changed
    );

    // changed: delivery only when there is at least one metal item
    const grandTotal = parseFloat(
      (salesTotal + (metalItems.length > 0 ? deliveryCharges : 0)).toFixed(2), // changed
    );

    const summary = [
      {
        key: "actual_gold",
        name: t("actual_gold", lang),
        value: actualGold.toFixed(2),
      },

      // changed: gift card purchased in this cart
      ...(giftCartAmount > 0
        ? [
          {
            key: "gift_card",
            name: t("gift_card", lang),
            value: giftCartAmount.toFixed(2),
          },
        ]
        : []),

      // changed: previously-owned gift card used as discount (separate key)
      ...(giftCardAmount > 0
        ? [
          {
            key: "gift_card_discount",
            name: "Gift Card Discount",
            value: `-${giftCardAmount.toFixed(2)}`,
          },
        ]
        : []),

      ...extraChargeRows,
      {
        key: "cgst",
        name: `${t("cgst", lang)}(${cgstRate}%)`,
        value: cgst.toFixed(2),
      },
      {
        key: "sgst",
        name: `${t("sgst", lang)}(${sgstRate}%)`,
        value: sgst.toFixed(2),
      },
      {
        key: "delivery_charges",
        name: t("delivery_charges", lang),
        value: (metalItems.length > 0 ? deliveryCharges : 0).toFixed(2),
      }, // changed
      {
        key: "grand_total",
        name: t("grand_total", lang),
        value: grandTotal.toFixed(2),
      },
    ];

    // aggregate from transactions like app-view-profile does
    const walletTotals = await getWalletTotals(prisma, Number(user_id));
    const totalGoldGrams = walletTotals.gold.grams;
    const totalSilverGrams = walletTotals.silver.grams;

    // ── 9. Return ─────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Cart list fetched successfully",
      data: hydratedItems,
      summary,
      live_rates: {
        gold_rate: liveGoldRate.toFixed(2),
        silver_rate: liveSilverRate.toFixed(2),
        fetched_at: new Date().toISOString(),
      },
      similar_products: [],
      partial_payments: null,
      purchase_gold_content: "",
      contact_details: {
        site_contact_number: "",
        site_contact_whatsapp: "",
      },
      // NEW: all saved addresses in list format
      shipping_addresses: shippingList.map(serializeViewCartShipping),
      user_details: {
        gold_in_wallet: totalGoldGrams.toFixed(4),
        silver_in_wallet: totalSilverGrams.toFixed(4),
        amount_in_wallet: String(
          walletData?.amount || walletData?.cash || walletData?.balance || "0",
        ),
        referral_bonus_amount: "0.00",
        shipping_address: shippingStr,
        shipping_address_id: selectedShipping
          ? String(selectedShipping.id)
          : "", // NEW
        billing_address: billingStr,
      },
      delivery_options: [
        { key: "online", value: t("door_delivery", lang) },
        { key: "store-pickup", value: t("store_pickup", lang) },
      ],
      isShowPartialPayment: "1",
      coupon_code_data: couponList.length > 0 ? couponList : null,
      coupon_code_available: couponList.length > 0 ? "1" : "0",
      coupon_code: "",
      coupon_code_note: t("enter_coupon_code", lang),
      use_wallet_notes: t("use_wallet_notes", lang),
      use_referral_notes: t("use_referral_notes", lang),
      use_wallet_option_enabled: "1",
      checked_products: String(hydratedItems.length),
    });
  } catch (err) {
    console.error("app-cart-lists error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

router.post("/app-metal-rate-history", requireAppUserAuth, async (req, res) => {
  try {
    const { filter = "1-m", lang = "en" } = req.body;

    // ── Filter → date range ───────────────────────────────────────
    const filterToDays = (f) => {
      switch (f) {
        case "1-w":
          return 7;
        case "1-m":
          return 30;
        case "3-m":
          return 90;
        case "6-m":
          return 180;
        case "1-y":
          return 365;
        default:
          return 30;
      }
    };

    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);

    const days = filterToDays(filter);
    const sinceIst = new Date(Date.now() + IST_OFFSET_MS);
    sinceIst.setUTCDate(sinceIst.getUTCDate() - days);
    const since = new Date(
      Date.UTC(
        sinceIst.getUTCFullYear(),
        sinceIst.getUTCMonth(),
        sinceIst.getUTCDate(),
        0,
        0,
        0,
      ) - IST_OFFSET_MS,
    );

    // ── Today boundaries ──────────────────────────────────────────
    // ── Today boundaries (IST-aware) ──────────────────────────────

    const startOfDay = new Date(
      Date.UTC(
        nowIst.getUTCFullYear(),
        nowIst.getUTCMonth(),
        nowIst.getUTCDate(),
        0,
        0,
        0,
      ) - IST_OFFSET_MS,
    );
    const endOfDay = new Date(
      Date.UTC(
        nowIst.getUTCFullYear(),
        nowIst.getUTCMonth(),
        nowIst.getUTCDate(),
        23,
        59,
        59,
      ) - IST_OFFSET_MS,
    );

    // ── Fetch purity types from DB ────────────────────────────────
    const [goldPurities, silverPurities] = await Promise.all([
      prisma.purityType.findMany({
        where: { metalType: "gold", status: "active" },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.purityType.findMany({
        where: { metalType: "silver", status: "active" },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    // ── Check today's rate in DB ──────────────────────────────────
    const [todayGold, todaySilver] = await Promise.all([
      prisma.metalRateHistory.findFirst({
        where: {
          metalType: "gold",
          recordedAt: { gte: startOfDay, lte: endOfDay },
        },
        orderBy: { recordedAt: "desc" },
      }),
      prisma.metalRateHistory.findFirst({
        where: {
          metalType: "silver",
          recordedAt: { gte: startOfDay, lte: endOfDay },
        },
        orderBy: { recordedAt: "desc" },
      }),
    ]);

    // ── Fetch MCX rates (never throws; returns zeros on failure) ──
    const [mcxRates, mcxSellRates] = await Promise.all([
      getMcxRates(),
      getMcxSellRates(),
    ]);

    // TEMP: check keys and units, remove after verifying
    // console.log("MCX gold:", mcxRates.gold, "MCX silver:", mcxRates.silver);

    // ── Silver helper: works if silver is a number OR an object ───
    const silverBase = (s) =>
      s && typeof s === "object" ? Number(s["999"] || 0) : Number(s || 0);

    // ── If today not saved, insert MCX rate into DB ───────────────
    // The > 0 guard prevents saving a zero row when the fetch failed.
    const goldSave = Number(mcxRates?.gold?.["24K"] || 0);
    const goldSell = mcxSellRates?.gold?.["24K"];
    const silverSave = silverBase(mcxRates?.silver);
    const silverSell = silverBase(mcxSellRates?.silver);

    await Promise.all(
      [
        !todayGold && goldSave > 0
          ? prisma.metalRateHistory.create({
            data: {
              metalType: "gold",
              rateUpdateType: "auto",
              rate: goldSave,
              sellRate: goldSell,
              updatedBy: "system",
            },
          })
          : null,
        !todaySilver && silverSave > 0
          ? prisma.metalRateHistory.create({
            data: {
              metalType: "silver",
              rateUpdateType: "auto",
              rate: silverSave,
              sellRate: silverSell,
              updatedBy: "system",
            },
          })
          : null,
      ].filter(Boolean),
    );

    // ── Fetch history from DB for selected filter ─────────────────
    const [goldHistory, silverHistory] = await Promise.all([
      prisma.metalRateHistory.findMany({
        where: { metalType: "gold", recordedAt: { gte: since } },
        orderBy: { recordedAt: "asc" },
      }),
      prisma.metalRateHistory.findMany({
        where: { metalType: "silver", recordedAt: { gte: since } },
        orderBy: { recordedAt: "asc" },
      }),
    ]);

    // ── Format date helper ────────────────────────────────────────
    const fmtDate = (d) => {
      const dt = new Date(d);
      const dd = String(dt.getDate()).padStart(2, "0");
      const mm = String(dt.getMonth() + 1).padStart(2, "0");
      const yy = dt.getFullYear();
      return `${dd}-${mm}-${yy}`;
    };

    // ── Purity multiplier helper (e.g. "22/24" → 0.9167) ─────────
    const getPurityMultiplier = (purityValue) => {
      if (!purityValue) return 1;
      if (purityValue.includes("/")) {
        const [num, den] = purityValue.split("/").map(Number);
        return den ? num / den : 1;
      }
      const parsed = parseFloat(purityValue);
      return isNaN(parsed) ? 1 : parsed;
    };

    // ── Base rates (live MCX first, DB history as fallback) ───────
    const latestGold = goldHistory[goldHistory.length - 1];
    const latestSilver = silverHistory[silverHistory.length - 1];

    const liveGold24 = Number(mcxRates?.gold?.["24K"] || 0);
    const liveSilver = silverBase(mcxRates?.silver);

    const base24Gold =
      liveGold24 > 0 ? liveGold24 : Number(latestGold?.rate || 0);
    const base24Silver =
      liveSilver > 0 ? liveSilver : Number(latestSilver?.rate || 0);

    // ── Sell rates (already fetched above) ────────────────────────
    const sellGold = String(mcxSellRates?.gold?.["22K"] || 0);
    const sellSilver = String(silverBase(mcxSellRates?.silver) || 0);

    // ── "22 Kt" / "22kt" / "22K" → "22K" (key used in mcxRates.gold) ──
    const toKaratKey = (p) => {
      const src = p.karatLabel || p.purityName || "";
      const n = String(src).match(/\d+/)?.[0];
      return n ? `${n}K` : null;
    };

    // ── Live gold price per karat: MCX first, multiplier fallback ──
    // Live karat values are per gram; * 100 puts them in the same unit
    // as the 24K base so the later "/ 100" gives the per-gram price.
    const getLiveGoldPrice = (p) => {
      const key = toKaratKey(p);
      const live = key ? Number(mcxRates?.gold?.[key] || 0) : 0;
      if (live > 0) return live * 100;
      return base24Gold * getPurityMultiplier(p.purityValue);
    };

    // ── Build gold_price_data ─────────────────────────────────────
    const gold_price_data = goldPurities.map((p) => {
      const multiplier = getPurityMultiplier(p.purityValue);
      const current_price = String(Math.round(getLiveGoldPrice(p) / 100));
      return {
        title: p.karatLabel || p.purityName,
        current_price,
        history: goldHistory.map((r, i) => ({
          day: i + 1,
          date: fmtDate(r.recordedAt),
          price: String(Math.round((Number(r.rate) * multiplier) / 100)),
        })),
      };
    });

    // ── Live silver price per purity ──────────────────────────────
    // Works if mcxRates.silver is a number OR an object like { "999": 95, "925": 88 }
    const getLiveSilverPrice = (p) => {
      const silver = mcxRates?.silver;

      // Case 1: MCX returns an object keyed by purity
      if (silver && typeof silver === "object") {
        const candidates = [
          p.purityName,
          p.karatLabel,
          p.purityValue,
          String(p.purityName || "").match(/\d+/)?.[0],
          String(p.purityValue || "").match(/\d+/)?.[0],
        ].filter(Boolean);

        for (const key of candidates) {
          const live = Number(silver[key] || 0);
          if (live > 0) return live * 100; // per-gram → base unit
        }
      }

      // Case 2: single MCX number → apply purity multiplier
      return base24Silver * getPurityMultiplier(p.purityValue);
    };

    // ── Build silver_price_data ───────────────────────────────────
    const silver_price_data = silverPurities.length
      ? silverPurities.map((p) => {
        const multiplier = getPurityMultiplier(p.purityValue);
        const current_price = String(Math.round(getLiveSilverPrice(p) / 100));
        return {
          title: p.karatLabel || p.purityName,
          current_price,
          history: silverHistory.map((r, i) => ({
            day: i + 1,
            date: fmtDate(r.recordedAt),
            price: String(Math.round((Number(r.rate) * multiplier) / 100)),
          })),
        };
      })
      : [
        {
          title: t("silver", lang),
          current_price: String(Math.round(base24Silver / 100)),
          history: silverHistory.map((r, i) => ({
            day: i + 1,
            date: fmtDate(r.recordedAt),
            price: String(Math.round(Number(r.rate) / 100)),
          })),
        },
      ];

    // ── Derive legacy price_data fields ───────────────────────────
    const gold22Purity = goldPurities.find(
      (p) => p.purityName === "22kt" || p.karatLabel === "22 Kt",
    );
    const gold24Purity = goldPurities.find(
      (p) => p.purityName === "24kt" || p.karatLabel === "24 Kt",
    );
    const gold22Multi = gold22Purity
      ? getPurityMultiplier(gold22Purity.purityValue)
      : 22 / 24;
    const gold24Multi = gold24Purity
      ? getPurityMultiplier(gold24Purity.purityValue)
      : 1;

    // Live per-gram * 100 keeps the same unit the old multiplier code returned
    const live22 = Number(mcxRates?.gold?.["22K"] || 0);
    const live24 = Number(mcxRates?.gold?.["24K"] || 0);

    const goldRate22 = String(
      Math.round(live22 > 0 ? live22 * 100 : base24Gold * gold22Multi),
    );
    const goldRate24 = String(
      Math.round(live24 > 0 ? live24 : base24Gold * gold24Multi),
    );
    const silverRate = String(base24Silver);

    return res.status(200).json({
      text: "Success",
      message: "Metal Rate History fetched successfully",
      data: {
        gold_price_data,
        silver_price_data,
        price_data: {
          gold_rate_22kt: goldRate22,
          gold_rate_24kt: goldRate24,
          gold_rate: goldRate22,
          silver_rate: silverRate,
          sell_gold_rate: sellGold,
          sell_silver_rate: sellSilver,
        },
        gold_price_data_filter: [
          { key: "1-w", value: "1 W" },
          { key: "1-m", value: "1 M" },
          { key: "3-m", value: "3 M" },
          { key: "6-m", value: "6 M" },
          { key: "1-y", value: "1 Y" },
        ],
      },
    });
  } catch (err) {
    console.error("app-metal-rate-history error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post(
  "/app-chit-customer-dues-summary",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        inputdues,
        dues,
        addition_amount,
        lang = "en",
      } = req.body;

      // ✅ normalize to arrays even if null/undefined/string sent
      const inputduesList = Array.isArray(inputdues) ? inputdues : [];
      const duesList = Array.isArray(dues) ? dues : [];
      const additionAmtList = Array.isArray(addition_amount)
        ? addition_amount
        : [];

      if (!user_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "user_id is required." });
      }

      let totalAmount = 0;
      const due_summary = [];
      const advance_summary = [];

      // ── 1. Process inputdues (orderId#amount) ─────────────────
      const inputDueMap = {};
      for (const due of inputduesList) {
        const parts = due.split("#");
        if (parts.length < 2) continue;
        const orderId = Number(parts[0]);
        const amount = Number(parts[1]);
        if (!isNaN(orderId) && !isNaN(amount)) {
          inputDueMap[orderId] = (inputDueMap[orderId] || 0) + amount;
          totalAmount += amount;
        }
      }

      for (const [orderIdStr, dueAmountFromUser] of Object.entries(
        inputDueMap,
      )) {
        const orderId = Number(orderIdStr);

        const order = await prisma.amigoChitOrder.findUnique({
          where: { id: orderId },
        });
        if (!order) continue;

        const plan = order.schemeId
          ? await prisma.amigoChitPlan.findFirst({
            where: { id: order.schemeId },
          })
          : null;

        const paymentModeJson =
          typeof order.paymentMode === "string"
            ? JSON.parse(order.paymentMode)
            : order.paymentMode || {};

        const planType =
          paymentModeJson?.type || paymentModeJson?.durationType || "monthly";
        const planAmount = Number(
          order.instalmentAmount || order.totalPayable || 0,
        );
        const passbookNumber = order.passbookNumber || String(order.id);
        const planName = plan?.planName || "";

        // flexible plan → single entry with today's date
        if (planType === "flexible" || planType === "manual") {
          due_summary.push({
            passbook_number: String(passbookNumber),
            plan_name: planName,
            due_items: [
              {
                date: new Date().toLocaleDateString("en-GB"),
                amount: String(dueAmountFromUser),
              },
            ],
          });
          continue;
        }

        // non-flexible → distribute across due items
        const dueItems = await prisma.amigoChitOrdersDueItems.findMany({
          where: { orderId },
          orderBy: { paidDueDate: "asc" },
        });

        let remaining = dueAmountFromUser;
        const due_dates = [];

        for (const item of dueItems) {
          if (remaining <= 0) break;

          const paidAmt = Number(item.paidAmount || 0);
          const totalAmt = Number(item.amount || planAmount);
          const isPaid = item.paymentStatus === "paid" || paidAmt >= totalAmt;

          if (isPaid) continue;

          const balance = totalAmt - paidAmt;

          if (remaining >= balance) {
            due_dates.push({
              date: new Date(item.paidDueDate).toLocaleDateString("en-GB"),
              amount: String(balance),
            });
            remaining -= balance;
          } else {
            due_dates.push({
              date: new Date(item.paidDueDate).toLocaleDateString("en-GB"),
              amount: String(remaining),
            });
            remaining = 0;
          }
        }

        due_summary.push({
          passbook_number: String(passbookNumber),
          plan_name: planName,
          due_items: due_dates,
        });
      }

      // ── 2. Process dues (orderId#date#amount) ─────────────────
      const dueMap = {};
      for (const due of duesList) {
        const parts = due.split("#");
        if (parts.length < 3) continue;
        const orderId = Number(parts[0]);
        const date = parts[1];
        const amount = Number(parts[2]);
        if (!dueMap[orderId]) dueMap[orderId] = [];
        dueMap[orderId].push({ date, amount });
      }

      for (const [orderIdStr, dueList] of Object.entries(dueMap)) {
        const orderId = Number(orderIdStr);

        const order = await prisma.amigoChitOrder.findUnique({
          where: { id: orderId },
        });
        if (!order) continue;

        const plan = order.schemeId
          ? await prisma.amigoChitPlan.findFirst({
            where: { id: order.schemeId },
          })
          : null;

        const planAmount = Number(
          order.instalmentAmount || order.totalPayable || 0,
        );
        const passbookNumber = order.passbookNumber || String(order.id);
        const planName = plan?.planName || "";

        const due_dates = [];
        for (const item of dueList) {
          const payAmount =
            Number(item.amount) > 0 ? Number(item.amount) : planAmount;
          due_dates.push({
            date: new Date(item.date).toLocaleDateString("en-GB"),
            amount: String(payAmount),
          });
          totalAmount += payAmount;
        }

        due_summary.push({
          passbook_number: String(passbookNumber),
          plan_name: planName,
          due_items: due_dates,
        });
      }

      // ── 3. Process addition_amount (orderId#amount) ───────────
      const advanceMap = {};
      for (const item of additionAmtList) {
        const parts = item.split("#");
        if (parts.length < 2) continue;
        const orderId = Number(parts[0]);
        const amount = Number(parts[1]);
        if (!isNaN(orderId) && !isNaN(amount)) {
          advanceMap[orderId] = amount;
          totalAmount += amount;
        }
      }

      for (const [orderIdStr, amount] of Object.entries(advanceMap)) {
        const orderId = Number(orderIdStr);

        const order = await prisma.amigoChitOrder.findUnique({
          where: { id: orderId },
        });
        if (!order) continue;

        const plan = order.schemeId
          ? await prisma.amigoChitPlan.findFirst({
            where: { id: order.schemeId },
          })
          : null;

        advance_summary.push({
          passbook_number: String(order.passbookNumber || order.id),
          plan_name: plan?.planName || "",
          amount: String(amount),
        });
      }

      return res.status(200).json({
        text: "Success",
        message: t("data_fetched_successfully", lang),
        data: {
          summary_data: due_summary,
          advance_summary_data: advance_summary,
          total_amount: String(totalAmount),
        },
      });
    } catch (err) {
      console.error("app-chit-customer-dues-summary error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.post(
  "/app-chit-scheme-details-page",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { user_id, plan_id, lang = "en" } = req.body;

      if (!plan_id) {
        return res
          .status(200)
          .json({ text: "Error", message: "plan_id is required" });
      }

      // ── Fetch plan ────────────────────────────────────────────
      const plan = await prisma.amigoChitPlan.findFirst({
        where: { id: parseInt(plan_id) }, // no status filter
      });

      if (!plan) {
        return res
          .status(200)
          .json({ text: "Error", message: "Plan not found" });
      }

      // ── Frequency config ──────────────────────────────────────
      const freqRaw = Array.isArray(plan.planFrequency)
        ? (plan.planFrequency[0] || "").toLowerCase().trim()
        : String(plan.planFrequency || "")
          .toLowerCase()
          .trim();

      const fa = plan.frequencyAmounts || {};
      const freqCfg = fa[freqRaw] || {};

      const planAmount = String(
        freqCfg?.amounts?.[0] || freqCfg?.amount || freqCfg?.minAmount || "",
      );
      const minAmount = String(freqCfg?.minAmount || "");
      const maxAmount = String(freqCfg?.maxAmount || "");
      const duration = String(freqCfg?.duration || "11");
      const customAmount = freqCfg?.customAmount ? "1" : "0";

      // ── Display flags ─────────────────────────────────────────
      const isFlexOrOne = ["flexible", "onetime"].includes(freqRaw);
      const isWeight = plan.metalType === "weight";

      const showInput = isFlexOrOne ? "1" : "0";
      const showGoldRate = isWeight ? "1" : "0";
      const showPlanAmount = isFlexOrOne ? "0" : "1";

      // ── Image helper ──────────────────────────────────────────
      const formatImg = (img) => {
        if (!img) return "";
        if (img.startsWith("http")) return img;
        return `${process.env.BASE_URL}/${img}`;
      };

      // ── Build plan_data (same shape as app-chit-schemes) ──────
      const planData = {
        id: String(plan.id),
        group_id: "",
        plan_code: "",
        short_code: "",
        plan_name: plan.planName || "",
        group_code: "",
        pay_other_dues: "0",
        lapse_date_extension: "0",
        duration,
        plan_type: freqRaw,
        custom_frequency: "",
        category: "",
        plan_amount: planAmount,
        due_count_limit: String(plan.pastDueCountLimit || "0"),
        description: plan.description || "",
        is_gift_enabled: plan.giftEnabled ? "1" : "0",
        is_gift_mandatory: plan.giftMandatory ? "1" : "0",
        gift: plan.giftId || "",
        is_gift_voucher_enabled: plan.giftVoucherEnabled ? "1" : "0",
        gift_voucher: String(plan.giftVoucherId || "0"),
        is_offer_enabled: plan.offerEnabled ? "1" : "0",
        offer_product: plan.offerProductId || "0",
        status: String(plan.status),
        past_due_limit: String(plan.pastDueCountLimit || "0"),
        advanced_due_limit: String(plan.advanceDueCountLimit || "0"),
        amount_limit: "",
        issue_gift: "",
        bonus_eligible_percent: "",
        starting_bonus: "",
        bonus_percent: "",
        passbook_content: "",
        benefits: plan.benefits || "",
        is_metal: plan.metalType ? "1" : "0",
        metal_type: plan.metalType || "",
        purity: plan.purity || "",
        apply_gst: "after",
        created: plan.createdAt
          ? new Date(plan.createdAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        modified: plan.updatedAt
          ? new Date(plan.updatedAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        plan_weight: "",
        show_order: "",
        flexible_minimum_amount: minAmount,
        custom_minimum_amount: customAmount,
        flexible_maximum_amount: maxAmount,
        custom_maximum_amount: "",
        show: String(plan.status),
        image: formatImg(plan.image),
        apply_on_wastage: plan.applyOnWastage ? "1" : "0",
        apply_no_making_charges: plan.applyNoMakingCharges ? "1" : "0",

        // ── display flags ─────────────────────────────────────
        showInput,
        showGoldrate: showGoldRate,
        minimumAmount: minAmount,
        sub_title: "",
        showDuration: "1",
        showDuelimit: String(plan.pastDueCountLimit || ""),
        showPayable: "1",
        showBenefits: plan.benefits ? "1" : "",
        showPlanAmount,
      };

      return res.status(200).json({
        text: "Success",
        message: "Plan Detail fetched successfully",
        data: { plan_data: planData },
      });
    } catch (err) {
      console.error("app-chit-scheme-details-page error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

router.post("/app-chit-schemes", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, type, lang = "en" } = req.body;

    if (!user_id || !type) {
      return res
        .status(200)
        .json({ text: "Error", message: "user_id and type are required." });
    }

    // ── Map type → planFrequency & flags ──────────────────────
    let planFrequency = "";
    let isWeight = false;
    let showInput = "0";
    let showGoldRate = "0";
    let showPayable = "1";
    let showDuration = "1";
    let showPlanAmount = "1";

    switch (type) {
      // ── legacy full-type keys ─────────────────────────────
      case "daily_gold_plan":
        planFrequency = "daily";
        break;
      case "weekly_gold_plan":
        planFrequency = "weekly";
        break;
      case "monthly_gold_plan":
        planFrequency = "monthly";
        break;
      case "onetime_gold_plan":
        planFrequency = "onetime";
        showInput = "1";
        showPlanAmount = "0";
        break;
      case "flexible_gold_plan":
        planFrequency = "flexible";
        showInput = "1";
        showPlanAmount = "0";
        break;
      case "daily_gold_weight_plan":
        planFrequency = "daily";
        isWeight = true;
        showGoldRate = "1";
        break;
      case "weekly_gold_weight_plan":
        planFrequency = "weekly";
        isWeight = true;
        showGoldRate = "1";
        break;
      case "monthly_gold_weight_plan":
        planFrequency = "monthly";
        isWeight = true;
        showGoldRate = "1";
        break;
      case "onetime_gold_weight_plan":
        planFrequency = "onetime";
        isWeight = true;
        showGoldRate = "1";
        break;
      case "flexible_gold_weight_plan":
        planFrequency = "flexible";
        isWeight = true;
        showGoldRate = "1";
        break;

      // ── pay_type style keys from app-our-scheme-chit ──────
      case "cash":
        planFrequency = ""; // fetch all frequencies
        isWeight = false;
        break;
      case "weight":
        planFrequency = ""; // fetch all frequencies
        isWeight = true;
        showGoldRate = "1";
        break;
      case "all":
        planFrequency = ""; // no frequency filter
        isWeight = null; // no metal filter
        break;

      default:
        return res
          .status(200)
          .json({ text: "Error", message: "Invalid type." });
    }

    // ── Build where clause ────────────────────────────────────
    const where = { status: 0 };

    if (planFrequency) {
      where.planFrequency = { has: planFrequency };
    }

    if (isWeight === true) {
      where.metalType = "weight";
    } else if (isWeight === false) {
      where.metalType = { not: "weight" };
    }
    // isWeight === null → no metalType filter (all)

    // ── Fetch plans ───────────────────────────────────────────
    const plans = await prisma.amigoChitPlan.findMany({
      where,
      orderBy: { id: "asc" },
    });

    // ── Image helper ──────────────────────────────────────────
    const formatImg = (img) => {
      if (!img) return "";
      if (img.startsWith("http")) return img;
      return `${process.env.BASE_URL}/${img}`;
    };

    // ── Build response ────────────────────────────────────────
    const data = plans.map((plan) => {
      const fa = plan.frequencyAmounts || {};
      const freqKey =
        planFrequency ||
        (Array.isArray(plan.planFrequency)
          ? plan.planFrequency[0]
          : plan.planFrequency) ||
        "";
      const freqCfg = fa[freqKey] || {};

      const planAmount = String(
        freqCfg?.amounts?.[0] || freqCfg?.amount || freqCfg?.minAmount || "",
      );
      const minAmount = String(freqCfg?.minAmount || "");
      const maxAmount = String(freqCfg?.maxAmount || "");
      const duration = String(freqCfg?.duration || "11");
      const customAmount = freqCfg?.customAmount ? "1" : "0";

      const freqRaw = (
        Array.isArray(plan.planFrequency)
          ? plan.planFrequency[0]
          : plan.planFrequency || ""
      )
        .toLowerCase()
        .trim();

      // recalc flags per-plan when type is cash/weight/all
      const isFlexOrOne = ["flexible", "onetime"].includes(freqRaw);
      const effectiveShowInput = planFrequency
        ? showInput
        : isFlexOrOne
          ? "1"
          : "0";
      const effectiveShowPlanAmount = planFrequency
        ? showPlanAmount
        : isFlexOrOne
          ? "0"
          : "1";

      return {
        id: String(plan.id),
        group_id: "",
        plan_code: "",
        short_code: "",
        plan_name: plan.planName || "",
        group_code: "",
        pay_other_dues: "0",
        lapse_date_extension: "0",
        duration,
        plan_type: freqRaw,
        custom_frequency: "",
        category: "",
        plan_amount: planAmount,
        due_count_limit: String(plan.pastDueCountLimit || "0"),
        description: plan.description || "",
        is_gift_enabled: plan.giftEnabled ? "1" : "0",
        is_gift_mandatory: plan.giftMandatory ? "1" : "0",
        gift: plan.giftId || "",
        is_gift_voucher_enabled: plan.giftVoucherEnabled ? "1" : "0",
        gift_voucher: String(plan.giftVoucherId || "0"),
        is_offer_enabled: plan.offerEnabled ? "1" : "0",
        offer_product: plan.offerProductId || "0",
        status: String(plan.status),
        past_due_limit: String(plan.pastDueCountLimit || "0"),
        advanced_due_limit: String(plan.advanceDueCountLimit || "0"),
        amount_limit: "",
        issue_gift: "",
        bonus_eligible_percent: "",
        starting_bonus: "",
        bonus_percent: "",
        passbook_content: "",
        benefits: plan.benefits || "",
        is_metal: plan.metalType ? "1" : "0",
        metal_type: plan.metalType || "",
        purity: plan.purity || "",
        apply_gst: "after",
        created: plan.createdAt
          ? new Date(plan.createdAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        modified: plan.updatedAt
          ? new Date(plan.updatedAt)
            .toISOString()
            .replace("T", " ")
            .substring(0, 19)
          : "",
        plan_weight: "",
        show_order: "",
        flexible_minimum_amount: minAmount,
        custom_minimum_amount: customAmount,
        flexible_maximum_amount: maxAmount,
        custom_maximum_amount: "",
        show: String(plan.status),
        image: formatImg(plan.image),

        // ── display flags ─────────────────────────────────────
        showInput: effectiveShowInput,
        showGoldrate: isWeight ? "1" : "0",
        minimumAmount: minAmount,
        sub_title: "",
        showDuration,
        showDuelimit: String(plan.pastDueCountLimit || ""),
        showPayable,
        showBenefits: plan.benefits ? "1" : "",
        showPlanAmount: effectiveShowPlanAmount,
      };
    });

    return res.status(200).json({
      text: "Success",
      message: "Scheme Types fetched successfully",
      data,
    });
  } catch (err) {
    console.error("app-chit-schemes error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-chit-passbooks", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang = "en" } = req.body || {};

    if (!user_id) {
      return res.status(400).json({
        text: "Error",
        message: "User ID is required",
      });
    }

    const cleanUserId = Number(user_id);

    const orders = await prisma.amigoChitOrder.findMany({
      where: {
        userId: cleanUserId,
      },
      orderBy: {
        id: "desc",
      },
      select: {
        id: true,
        passbookNumber: true,
        schemeId: true,
        instalmentAmount: true,
        status: true,
        date: true,
        // ← metalType intentionally omitted (not yet in DB)
      },
    });

    // ── Fetch plan names separately via schemeId ──────────────
    const schemeIds = [...new Set(orders.map((o) => o.schemeId))];

    const chitPlans = await prisma.amigoChitPlan.findMany({
      where: {
        id: { in: schemeIds },
      },
      select: {
        id: true,
        planName: true, // adjust field name if different
      },
    });

    const planMap = Object.fromEntries(
      chitPlans.map((p) => [p.id, p.planName]),
    );

    const data = orders.map((order) => ({
      id: String(order.id),
      plan_name: planMap[order.schemeId] || "",
      account_no: order.passbookNumber || "",
      group_code: "",
      plan_amount: String(order.instalmentAmount ?? "0"),
      download_link: "",
    }));

    return res.status(200).json({
      text: "Fetched successfully",
      data,
    });
  } catch (error) {
    console.error("Chit passbooks error:", error);
    return res.status(500).json({
      text: "Error",
      message: error.message,
    });
  }
});

router.post("/app-user-feedback-list", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, current_page = 1, per_page = 10 } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const customerId = Number(user_id);
    const page = Number(current_page);
    const limit = Number(per_page);
    const skip = (page - 1) * limit;

    // ── Validate user ─────────────────────────────────────────
    const userExists = await prisma.amigoUsers.findUnique({
      where: { id: customerId },
      select: { id: true, fullName: true },
    });
    if (!userExists) {
      return res
        .status(200)
        .json({ text: "Error", message: "Incorrect login details." });
    }

    const baseUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");
    const DEFAULT_IMG = `${baseUrl}/api/uploads/no-user-image.png`;
    const MALE_IMG = `${baseUrl}/api/uploads/male.png`;
    const FEMALE_IMG = `${baseUrl}/api/uploads/female.png`;

    // ── Image helpers (same logic as home page reviews) ───────
    const resolveImage = (url) => {
      const u = String(url || "").trim();
      if (!u) return null;
      return u.startsWith("http") ? u : `${baseUrl}/${u.replace(/^\/+/, "")}`;
    };

    const genderImage = (g) => {
      const v = String(g || "")
        .trim()
        .toLowerCase();
      if (v === "male" || v === "m") return MALE_IMG;
      if (v === "female" || v === "f") return FEMALE_IMG;
      return null;
    };

    // gender image → profile / review picture → default
    const pickImage = (gender, ...pics) =>
      genderImage(gender) ||
      pics.map(resolveImage).find(Boolean) ||
      DEFAULT_IMG;

    const keyOf = (name) =>
      String(name || "")
        .trim()
        .toLowerCase();

    // one pass for all review names → { pic, gender } by lower-cased name
    const getUserMaps = async (records) => {
      const names = [
        ...new Set(
          records
            .filter(Boolean)
            .map((r) => String(r.name || "").trim())
            .filter(Boolean),
        ),
      ];

      const picByName = new Map();
      const genderByName = new Map();
      if (!names.length) return { picByName, genderByName };

      const users = await prisma.amigoUsers.findMany({
        where: {
          OR: names.map((n) => ({
            fullName: { equals: n, mode: "insensitive" },
          })),
        },
        select: { id: true, fullName: true, profilePicture: true },
      });

      const idByName = new Map();
      for (const u of users) {
        const k = keyOf(u.fullName);
        if (!idByName.has(k)) idByName.set(k, Number(u.id));
        if (u.profilePicture && !picByName.has(k)) {
          picByName.set(k, u.profilePicture);
        }
      }

      if (idByName.size) {
        const profiles = await prisma.amigoUserProfile.findMany({
          where: { userId: { in: [...idByName.values()] } },
          select: { userId: true, gender: true },
        });
        const genderById = new Map(
          profiles.map((p) => [Number(p.userId), p.gender]),
        );
        for (const [k, uid] of idByName) {
          genderByName.set(k, genderById.get(uid) || null);
        }
      }

      return { picByName, genderByName };
    };

    const formatReview = (review, maps) => {
      const k = keyOf(review.name);

      const d = new Date(review.created_at);
      const created = [
        String(d.getDate()).padStart(2, "0"),
        String(d.getMonth() + 1).padStart(2, "0"),
        d.getFullYear(),
      ].join("-");

      return {
        user_name: review.name,
        image: pickImage(
          maps.genderByName.get(k),
          maps.picByName.get(k), // user profile picture
          review.user_image_url, // review image
        ),
        feedback: review.review_content,
        rating: Number(review.rating).toFixed(1),
        created,
      };
    };

    // ── My Review (match by name of logged-in user) ───────────
    const myReviewRecord = await prisma.review.findFirst({
      where: { name: userExists.fullName, status: true },
      orderBy: { created_at: "desc" },
    });

    // ── Paginated reviews ─────────────────────────────────────
    const [reviews, totalCount] = await prisma.$transaction([
      prisma.review.findMany({
        where: { status: true },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      }),
      prisma.review.count({ where: { status: true } }),
    ]);

    const maps = await getUserMaps([myReviewRecord, ...reviews]);

    // ── Average rating ────────────────────────────────────────
    const ratingAgg = await prisma.review.aggregate({
      where: { status: true },
      _avg: { rating: true },
    });

    const totalRatings = ratingAgg._avg.rating
      ? Number(ratingAgg._avg.rating).toFixed(1)
      : "0.0";

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
      data: {
        reviewExist: myReviewRecord ? 1 : 0,
        myReview: myReviewRecord ? formatReview(myReviewRecord, maps) : null,
        reviews: reviews.map((r) => formatReview(r, maps)),
        totalReviews: String(totalCount),
        totalRatings,
      },
    });
  } catch (err) {
    console.error("app-user-feedback-list error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-submit-feedback", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, feedback, rating } = req.body;

    // ── Validate inputs ───────────────────────────────────────
    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }
    if (!feedback?.trim()) {
      return res
        .status(400)
        .json({ text: "Error", message: "Feedback is required." });
    }
    if (!rating) {
      return res
        .status(400)
        .json({ text: "Error", message: "Rating is required." });
    }

    const customerId = Number(user_id);
    const ratingValue = Number(rating);

    if (isNaN(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      return res
        .status(400)
        .json({ text: "Error", message: "Rating must be between 1 and 5." });
    }

    // ── Validate user ─────────────────────────────────────────
    const userExists = await prisma.amigoUsers.findUnique({
      where: { id: customerId },
      select: { id: true, fullName: true },
    });
    if (!userExists) {
      return res
        .status(200)
        .json({ text: "Error", message: "Incorrect login details." });
    }

    // ── Check if user already submitted a review ──────────────
    const existingReview = await prisma.review.findFirst({
      where: { name: userExists.fullName },
    });

    if (existingReview) {
      // ── Update existing review ──────────────────────────────
      await prisma.review.update({
        where: { id: existingReview.id },
        data: {
          review_content: feedback.trim(),
          rating: Math.round(ratingValue),
          updated_at: new Date(),
        },
      });
    } else {
      // ── Create new review ───────────────────────────────────
      await prisma.review.create({
        data: {
          review_title: "App Review",
          rating: Math.round(ratingValue),
          name: userExists.fullName || "User",
          reviewer_position: "Customer",
          review_content: feedback.trim(),
          status: true,
        },
      });
    }

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
    });
  } catch (err) {
    console.error("app-submit-feedback error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-use-wallet-checkout", async (req, res) => {
  try {
    const {
      user_id,
      delivery_method,
      coupon_code,
      gold_wallet = 0,
      silver_wallet = 0,
      lang = "en",
    } = req.body;

    const applyGoldWallet = [1, "1", true, "true"].includes(gold_wallet);
    const applySilverWallet = [1, "1", true, "true"].includes(silver_wallet);

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required" });
    }

    const cleanUserId = Number(user_id);

    const method = String(delivery_method || "")
      .toLowerCase()
      .trim();
    const isDoorDelivery = [
      "online",
      "delivery",
      "door-delivery",
      "door_delivery",
    ].includes(method);

    const isGiftItem = (item) =>
      String(item.itemType || "").toLowerCase() === "gift" ||
      Number(item.giftId || 0) > 0;

    // ── 1. Validate user ──────────────────────────────────────
    const user = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
    });

    if (!user) {
      return res
        .status(401)
        .json({ text: "Error", message: "Invalid credentials" });
    }

    // ── 2. Get checked cart items ─────────────────────────────
    const cartItems = await prisma.amigoShoppingCarts.findMany({
      where: {
        userId: cleanUserId,
        isChecked: true,
        OR: [{ cartType: null }, { cartType: { not: "2" } }],
      },
      orderBy: { created: "desc" },
    });

    if (!cartItems || cartItems.length === 0) {
      return res.status(200).json({
        text: "Success",
        message: "No Products in Cart",
      });
    }

    // ── 3. Wallet balances + live rates ───────────────────────
    const [walletTotals, userGoldOrder, mcxRates] = await Promise.all([
      getWalletTotals(prisma, cleanUserId),
      prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
      getMcxRates(),
    ]);

    const totalGoldGrams = walletTotals.gold.grams;
    const totalSilverGrams = walletTotals.silver.grams;

    const baseGoldRate = mcxRates.gold["24K"];
    const baseSilverRate = mcxRates.silver;

    const purityMap = {
      "24K": 1,
      "22K": 22 / 24,
      "18K": 18 / 24,
      "14K": 14 / 24,
      "9K": 9 / 24,
    };
    const userCarat = userGoldOrder?.caratType || "24K";
    const purityMultiplier = purityMap[userCarat] || 1;
    const effectiveRate = baseGoldRate * purityMultiplier;

    const goldWalletAmount = parseFloat(
      (totalGoldGrams * effectiveRate).toFixed(2),
    );
    const silverWalletAmount = parseFloat(
      (totalSilverGrams * baseSilverRate).toFixed(2),
    );

    const walletGrams = totalGoldGrams;
    const walletAmount = goldWalletAmount;

    // ── 4. Compute cart summary (same formula as cart-lists) ──
    const cartSummaryItems = cartItems.map((item) => {
      const qty = Number(item.quantity || 1);
      const weight = Number(item.productWeight || item.weight || 0);
      const metalType = (item.metalType || "").toLowerCase();
      const purity = Number(item.purity || 0);
      const makingCharge = Number(item.makingCharges || 0);
      const discountAmt = Number(item.discountAmount || 0);
      const tax = Number(item.productTaxCost || 0);

      let liveRate = 0;
      if (metalType === "gold") {
        liveRate = baseGoldRate * purityMultiplier;
      } else if (metalType === "silver") {
        const purityPct = purity > 0 ? purity : 100;
        liveRate = baseSilverRate * (purityPct / 100);
      }

      const livePrice = parseFloat((weight * liveRate * qty).toFixed(2));
      const liveIndtotal = parseFloat(
        (livePrice + makingCharge * qty).toFixed(2),
      );
      const liveTotal = parseFloat((liveIndtotal - discountAmt).toFixed(2));

      const price = livePrice > 0 ? livePrice : Number(item.price || 0);
      const itemTotal = liveTotal > 0 ? liveTotal : Number(item.total || 0);
      const itemTax = (itemTotal * tax) / 100;

      // item total is NOT multiplied by qty — cart-lists and buy-gold don't

      return {
        product_id: item.productId,
        product_name: item.productName ?? "",
        product_image: "",
        quantity: qty,
        price: price.toFixed(2),
        tax: tax.toFixed(2),
        tax_amount: itemTax.toFixed(2),
        discount: discountAmt.toFixed(2),
        making_charge: makingCharge.toFixed(2),
        wastage: "0.00",
        total: itemTotal.toFixed(2),
        is_gift: isGiftItem(item),
      };
    });

    const metalSummaryItems = cartSummaryItems.filter((i) => !i.is_gift);
    const giftSummaryItems = cartSummaryItems.filter((i) => i.is_gift);
    const hasMetal = metalSummaryItems.length > 0;

    const subTotal = parseFloat(
      metalSummaryItems.reduce((s, i) => s + Number(i.total), 0).toFixed(2),
    );
    const giftCartAmount = parseFloat(
      giftSummaryItems.reduce((s, i) => s + Number(i.total), 0).toFixed(2),
    );

    // ── 5. Charges config ─────────────────────────────────────
    const chargesConfig = await prisma.amigoMetalOtherCharges.findFirst({
      orderBy: { id: "desc" },
    });

    const isFreeDelivery =
      chargesConfig?.freeDelivery === true || chargesConfig?.freeDelivery == 1;

    // delivery charge → door delivery only
    const deliveryCharge =
      isDoorDelivery && hasMetal
        ? isFreeDelivery
          ? 0
          : Number(chargesConfig?.deliveryCharge || 0)
        : 0;

    const buyGstRate = Number(chargesConfig?.buyMetalTax || 0);
    const cgstRate = buyGstRate / 2;
    const sgstRate = buyGstRate / 2;

    const buyCharges = Array.isArray(chargesConfig?.buyCharges)
      ? chargesConfig.buyCharges.filter((c) => Number(c.value) > 0)
      : [];

    // ── 6. Coupons (same list + format as /app-cart-lists) ────
    const todayStr = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });
    const toStr = (d) => {
      if (!d) return null;
      if (typeof d === "string") return d.slice(0, 10);
      const dt = new Date(d);
      return isNaN(dt.getTime()) ? null : dt.toISOString().split("T")[0];
    };

    let couponList = [];
    try {
      const allLive = await prisma.amigoCouponCode.findMany({
        where: { status: 0 }, // 0 = Active
        include: {
          couponUsers: { select: { userId: true } },
          couponProducts: { select: { productId: true } },
        },
      });

      couponList = allLive
        .filter((c) => {
          const from = toStr(c.fromDate);
          const to = toStr(c.toDate);
          if (from && from > todayStr) return false;
          if (to && to < todayStr) return false;
          if (c.customerScope === "particular") {
            if (!c.couponUsers.some((u) => u.userId === cleanUserId))
              return false;
          }
          return true;
        })
        .map((c) => ({
          coupon_id: String(c.id),
          coupon_code: c.couponLabel,
          coupon_type: c.couponType,
          discount_type: c.discountType === 1 ? "percentage" : "flat",
          discount_value: c.priceValue
            ? Number(c.priceValue).toFixed(2)
            : "0.00",
          description: c.description || "",
          from_date: toStr(c.fromDate),
          to_date: toStr(c.toDate),
          customer_scope: c.customerScope || "all",
          product_ids: c.couponProducts.map((p) => String(p.productId)),
          is_applicable: true,
        }));
    } catch (couponErr) {
      console.error("Coupon fetch error:", couponErr);
      couponList = [];
    }

    // only coupons that fit what is in the cart
    const cartProductIds = metalSummaryItems
      .map((i) => String(i.product_id || ""))
      .filter((id) => id && id !== "0");

    const availableCoupons = couponList.filter(
      (c) =>
        c.product_ids.length === 0 ||
        c.product_ids.some((pid) => cartProductIds.includes(pid)),
    );

    // apply the entered coupon
    let couponDiscount = 0;
    let appliedCoupon = null;
    let couponMessage = "";

    const enteredCode = String(coupon_code || "")
      .trim()
      .toLowerCase();
    if (enteredCode) {
      appliedCoupon = availableCoupons.find(
        (c) =>
          String(c.coupon_code || "")
            .trim()
            .toLowerCase() === enteredCode,
      );

      if (!appliedCoupon) {
        couponMessage = "Invalid or expired coupon";
      } else {
        const scoped = appliedCoupon.product_ids.length > 0;
        const eligibleBase = metalSummaryItems
          .filter(
            (i) =>
              !scoped ||
              appliedCoupon.product_ids.includes(String(i.product_id)),
          )
          .reduce((s, i) => s + Number(i.total || 0), 0);

        const val = Number(appliedCoupon.discount_value || 0);
        const raw =
          appliedCoupon.discount_type === "percentage"
            ? (eligibleBase * val) / 100
            : val;

        couponDiscount = parseFloat(Math.min(raw, eligibleBase).toFixed(2));

        if (couponDiscount <= 0) {
          appliedCoupon = null;
          couponMessage = "Coupon not applicable to items in your cart";
        } else {
          couponMessage = `Coupon applied! You saved ₹${couponDiscount.toFixed(2)}`;
        }
      }
    }

    // ── 7. Gift card + taxable amount + extra charges ─────────
    const giftCard = await prisma.amigoGiftcards
      .findFirst({
        where: {
          userId: cleanUserId,
          cardStatus: "active",
          paymentStatus: "completed",
        },
      })
      .catch(() => null);
    const giftCardAmount = Number(giftCard?.priceValue || 0);

    const taxableAmount = Math.max(
      0,
      subTotal - giftCardAmount - couponDiscount,
    );

    // packing / extra charges → door delivery only (flat or percent)
    const extraChargeRows =
      isDoorDelivery && hasMetal
        ? buyCharges
          .map((charge) => {
            const val = Number(charge.value || 0);
            const isPercent = charge.type
              ? ["percent", "percentage", "%"].includes(
                String(charge.type).toLowerCase(),
              )
              : true;
            const amt = isPercent ? (taxableAmount * val) / 100 : val;
            return {
              key:
                charge.name?.toLowerCase().replace(/\s+/g, "_") ||
                "extra_charge",
              name: charge.name || "Extra Charge",
              value: parseFloat(amt.toFixed(2)).toFixed(2),
            };
          })
          .filter((r) => Number(r.value) > 0)
        : [];

    const extraChargesTotal = extraChargeRows.reduce(
      (sum, r) => sum + Number(r.value),
      0,
    );

    const cgst = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
    const sgst = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));

    const grandTotal = parseFloat(
      (
        taxableAmount +
        cgst +
        sgst +
        extraChargesTotal +
        giftCartAmount + // NEW
        deliveryCharge
      ).toFixed(2),
    );

    // ── 8. Wallet deduction (deducted from grandTotal) ────────
    let goldWalletUsed = 0;
    let silverWalletUsed = 0;

    if (applyGoldWallet && goldWalletAmount > 0 && grandTotal > 0) {
      goldWalletUsed = Math.min(goldWalletAmount, grandTotal);
      const remainder = grandTotal - goldWalletUsed;
      if (remainder > 0 && remainder < 1) {
        goldWalletUsed =
          goldWalletAmount >= grandTotal
            ? grandTotal
            : parseFloat((grandTotal - 1).toFixed(2));
      }
      goldWalletUsed = parseFloat(goldWalletUsed.toFixed(2));
    }

    const afterGoldDeduction = parseFloat(
      Math.max(0, grandTotal - goldWalletUsed).toFixed(2),
    );

    if (applySilverWallet && silverWalletAmount > 0 && afterGoldDeduction > 0) {
      silverWalletUsed = Math.min(silverWalletAmount, afterGoldDeduction);
      const remainder = afterGoldDeduction - silverWalletUsed;
      if (remainder > 0 && remainder < 1) {
        silverWalletUsed =
          silverWalletAmount >= afterGoldDeduction
            ? afterGoldDeduction
            : parseFloat((afterGoldDeduction - 1).toFixed(2));
      }
      silverWalletUsed = parseFloat(silverWalletUsed.toFixed(2));
    }

    const walletUsed = parseFloat(
      (goldWalletUsed + silverWalletUsed).toFixed(2),
    );
    const amountToPay = parseFloat(
      Math.max(0, grandTotal - walletUsed).toFixed(2),
    );

    // ── 9. Partial payments ───────────────────────────────────
    const partialPayments = [];
    if (goldWalletUsed > 0) {
      partialPayments.push({
        payment_type: "gold_wallet",
        label: "Gold Wallet",
        amount: goldWalletUsed.toFixed(2),
        wallet_grams: totalGoldGrams.toFixed(4),
        wallet_amount: goldWalletAmount.toFixed(2),
      });
    }
    if (silverWalletUsed > 0) {
      partialPayments.push({
        payment_type: "silver_wallet",
        label: "Silver Wallet",
        amount: silverWalletUsed.toFixed(2),
        wallet_grams: totalSilverGrams.toFixed(4),
        wallet_amount: silverWalletAmount.toFixed(2),
      });
    }
    if (amountToPay > 0) {
      partialPayments.push({
        payment_type: "online",
        label: "Online Payment",
        amount: amountToPay.toFixed(2),
      });
    }

    // ── 10. Shipping & billing address ────────────────────────
    const [shippingAddress, billingAddress] = await Promise.all([
      prisma.amigoShippingAddress
        .findFirst({
          where: { userId: cleanUserId },
          orderBy: [{ primary: "desc" }, { id: "desc" }],
          select: {
            id: true,
            fullName: true,
            address1: true,
            address2: true,
            city: true,
            state: true,
            country: true,
            postalCode: true,
            phone: true,
          },
        })
        .catch((e) => {
          console.error("shipping address fetch error:", e.message);
          return null;
        }),
      prisma.amigoUserBillingAddress
        .findFirst({
          where: { userId: cleanUserId },
          select: {
            billAddFullName: true,
            billAddStreetAddress: true,
            billAddLocality: true,
            billAddCity: true,
            billAddState: true,
            billAddCountry: true,
            billAddPostalCode: true,
          },
        })
        .catch((e) => {
          console.error("billing address fetch error:", e.message);
          return null;
        }),
    ]);

    // ── 11. Build summary (same order as app-cart-lists) ──────
    const summary = [
      ...(giftCartAmount > 0
        ? [
          {
            key: "gift_card",
            name: t("gift_card", lang),
            value: giftCartAmount.toFixed(2),
          },
        ]
        : []),
      {
        key: "sub_total",
        name: t("sub_total", lang),
        value: subTotal.toFixed(2),
      },

      ...(couponDiscount > 0 && appliedCoupon
        ? [
          {
            key: "coupon_discount",
            name: `Coupon (${appliedCoupon.coupon_code})`,
            value: `-${couponDiscount.toFixed(2)}`,
          },
        ]
        : []),

      // packing / extra charges (empty for store-pickup)
      ...extraChargeRows,

      {
        key: "cgst",
        name: `${t("cgst", lang)}(${cgstRate}%)`,
        value: cgst.toFixed(2),
      },
      {
        key: "sgst",
        name: `${t("sgst", lang)}(${sgstRate}%)`,
        value: sgst.toFixed(2),
      },

      // delivery row (door delivery only)
      ...(isDoorDelivery && hasMetal
        ? [
          {
            key: "delivery_charge",
            name: t("delivery_charges", lang),
            value: deliveryCharge.toFixed(2),
          },
        ]
        : []),

      {
        key: "grand_total",
        name: t("grand_total", lang),
        value: grandTotal.toFixed(2),
      },

      ...(goldWalletUsed > 0
        ? [
          {
            key: "gold_wallet_deduction",
            name: "Gold Wallet Deduction",
            value: `-${goldWalletUsed.toFixed(2)}`,
          },
        ]
        : []),
      ...(silverWalletUsed > 0
        ? [
          {
            key: "silver_wallet_deduction",
            name: "Silver Wallet Deduction",
            value: `-${silverWalletUsed.toFixed(2)}`,
          },
        ]
        : []),
      ...(walletUsed > 0
        ? [
          {
            key: "amount_to_pay",
            name: "Amount to Pay",
            value: amountToPay.toFixed(2),
          },
        ]
        : []),
    ];

    // ── 12. Response ──────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Wallet used successfully",
      data: {
        summary,
        partial_payments: partialPayments,

        // list of available coupons — same format as /app-cart-lists
        coupon_code_data: availableCoupons.length > 0 ? availableCoupons : null,
        coupon_code_available: availableCoupons.length > 0 ? "1" : "0",
        coupon_code: appliedCoupon ? appliedCoupon.coupon_code : "",
        coupon_discount: couponDiscount.toFixed(2),
        coupon_message: couponMessage,

        cart_items: cartSummaryItems,
        wallet_balance: goldWalletAmount.toFixed(2),
        wallet_grams: totalGoldGrams.toFixed(4),
        wallet_gold_grams: totalGoldGrams.toFixed(4),
        wallet_silver_grams: totalSilverGrams.toFixed(4),
        wallet_gold_amount: goldWalletAmount.toFixed(2),
        wallet_silver_amount: silverWalletAmount.toFixed(2),
        grand_total: grandTotal.toFixed(2),
        gold_wallet_used: goldWalletUsed.toFixed(2),
        silver_wallet_used: silverWalletUsed.toFixed(2),
        wallet_used: walletUsed.toFixed(2),
        amount_to_pay: amountToPay.toFixed(2),
        remaining_amount: amountToPay.toFixed(2),
        delivery_method: isDoorDelivery && hasMetal ? "online" : "store-pickup",
        gift_card_cart_amount: giftCartAmount.toFixed(2),

        user_shipping_address: shippingAddress
          ? [
            shippingAddress.fullName ?? user.fullName,
            shippingAddress.address1,
            shippingAddress.address2,
            shippingAddress.city,
            shippingAddress.state,
            shippingAddress.country,
            shippingAddress.postalCode,
            shippingAddress.phone ?? user.phoneNumber,
          ]
            .filter(Boolean)
            .join(", ")
          : null,

        user_billing_address: billingAddress
          ? [
            billingAddress.billAddFullName,
            billingAddress.billAddStreetAddress,
            billingAddress.billAddLocality,
            billingAddress.billAddCity,
            billingAddress.billAddState,
            billingAddress.billAddCountry,
            billingAddress.billAddPostalCode,
          ]
            .filter(Boolean)
            .join(", ")
          : null,
      },
    });
  } catch (err) {
    console.error("app-use-wallet-checkout error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

function generateChitCloseSlipRefNo() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CCR-${ts}-${rand}`;
}

router.post("/app-submit-chit-close", requireAppUserAuth, async (req, res) => {
  try {
    const {
      id,
      user_id,
      updated_addition_amount = "",
      updated_deduction_amount = "",
      closing_status = 0,
      bill_no = "",
      notes = "",
      lang = "en",
    } = req.body;

    if (!id) {
      return res.status(400).json({ text: "Error", message: "id is required" });
    }

    const orderId = Number(id);
    const customerId = Number(user_id) || 0;
    const isFinalClose = Number(closing_status) === 1;
    const createdBy = req.admin?.id ?? 0;
    const isSubadmin = req.admin?.isSubadmin ?? false;

    // ── 1. Fetch order ────────────────────────────────────────
    const order = await prisma.amigoChitOrder.findFirst({
      where: { id: orderId },
    });
    if (!order) {
      return res
        .status(404)
        .json({ text: "Error", message: "Order not found" });
    }

    // ── 2. Fetch scheme ───────────────────────────────────────
    const scheme = order.schemeId
      ? await prisma.amigoChitPlan.findFirst({ where: { id: order.schemeId } })
      : null;

    // ── 3. Sum paid amount + count installments ───────────────
    const txnAgg = await prisma.amigoChitTransaction.aggregate({
      where: { chitOrderId: orderId },
      _sum: { amount: true },
    });
    const paidAmount = Number(txnAgg._sum.amount || 0);

    const txnCount = await prisma.amigoChitTransaction.count({
      where: { chitOrderId: orderId },
    });
    const totalInstallments = getTotalInstallments(order);
    const isEarlyClose = totalInstallments > 0 && txnCount < totalInstallments;

    // ── 4. Benefit deductions (only on early close) ───────────
    let giftAmount = 0,
      giftTitle = "",
      offerAmount = 0,
      offerTitle = "";
    if (isEarlyClose && scheme) {
      ({ giftAmount, giftTitle, offerAmount, offerTitle } =
        await fetchBenefitDeductions(scheme));
    }

    const wastageAmount =
      isEarlyClose && scheme?.applyNoWastage === false
        ? Number(scheme?.wastageDiscount || 0)
        : 0;

    const autoDeduction = giftAmount + offerAmount + wastageAmount;

    // ── 5. Pull prior admin edits from existing closing request
    const existingForSummary =
      await prisma.amigoChitOrderClosingRequest.findFirst({
        where: { orderId },
        orderBy: { id: "desc" },
      });

    let additionAmount = 0;
    let deductionAmount = 0; // admin manual deduction

    if (existingForSummary?.summary) {
      try {
        const prev = JSON.parse(existingForSummary.summary);
        additionAmount = Number(prev.addition || 0);
        deductionAmount = Number(prev.deduction || 0);
      } catch {
        /* ignore */
      }
    }

    // ── 6. Apply overrides from request ──────────────────────
    if (updated_addition_amount !== "" && updated_addition_amount !== null) {
      additionAmount = Number(updated_addition_amount);
    }
    if (updated_deduction_amount !== "" && updated_deduction_amount !== null) {
      deductionAmount = Number(updated_deduction_amount);
    }

    const totalDeduction = deductionAmount + autoDeduction;
    const closingAmount = paidAmount + additionAmount - totalDeduction;

    // ── 7. Build summary JSON ─────────────────────────────────
    const summaryJson = {
      paid_amount: String(paidAmount),
      advanced_amount: "0",
      addition: String(additionAmount),
      deduction: String(deductionAmount), // admin manual only
      auto_deduction: String(autoDeduction), // gift+offer+wastage
      gift_deduction: String(giftAmount),
      gift_title: giftTitle,
      offer_deduction: String(offerAmount),
      offer_title: offerTitle,
      wastage_deduction: String(wastageAmount),
      closing_amount: String(closingAmount),
      is_early_close: isEarlyClose,
      total_installments: totalInstallments,
      paid_installments: txnCount,
    };

    // ── 8. Find existing pending slip ─────────────────────────
    let existingSlip = null;
    if (isFinalClose) {
      existingSlip =
        existingForSummary?.status === 0
          ? existingForSummary
          : await prisma.amigoChitOrderClosingRequest.findFirst({
            where: { orderId, status: 0 },
          });
    } else {
      // draft: always reuse pending slip if exists
      existingSlip =
        existingForSummary?.status === 0 ? existingForSummary : null;
    }

    const slipRefNoNew = generateChitCloseSlipRefNo();
    let slipRefNo = slipRefNoNew;
    const isNew = !existingSlip?.id;

    // ── 9. Insert or update ───────────────────────────────────
    if (isNew) {
      await prisma.amigoChitOrderClosingRequest.create({
        data: {
          summary: JSON.stringify(summaryJson),
          orderId,
          refNo: slipRefNo,
          paidAmount: String(paidAmount),
          closingAmount: String(closingAmount),
          customerId,
          employeeId: 0,
          status: isFinalClose ? 1 : 0,
          created: new Date().toISOString().slice(0, 19).replace("T", " "),
          isSubadmin: isSubadmin ? 1 : 0,
          createdBy,
          ...(isFinalClose && {
            billNo: bill_no || null,
            notes: notes || null,
            billCreated: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          }),
        },
      });
    } else {
      slipRefNo = existingSlip.refNo;

      await prisma.amigoChitOrderClosingRequest.update({
        where: { id: existingSlip.id },
        data: {
          summary: JSON.stringify(summaryJson),
          paidAmount: String(paidAmount),
          closingAmount: String(closingAmount),
          customerId,
          isSubadmin: isSubadmin ? 1 : 0,
          createdBy,
          status: isFinalClose ? 1 : 0,
          ...(isFinalClose && {
            billNo: bill_no || existingSlip.billNo || null,
            notes: notes || existingSlip.notes || null,
            billCreated: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
          }),
        },
      });
    }

    // ── 10. Mark order closed if finalising ──────────────────
    if (isFinalClose) {
      await prisma.amigoChitOrder.update({
        where: { id: orderId },
        data: { status: "0" },
      });
    }

    return res.status(200).json({
      text: "Success",
      message: isFinalClose
        ? "Chit order closed successfully"
        : "Chit closing draft saved",
      data: {
        ref_no: slipRefNo,
        paid_amount: paidAmount.toFixed(2),
        auto_deduction: autoDeduction.toFixed(2),
        addition_amount: additionAmount.toFixed(2),
        deduction_amount: deductionAmount.toFixed(2),
        closing_amount: closingAmount.toFixed(2),
        is_early_close: isEarlyClose,
        total_installments: totalInstallments,
        paid_installments: txnCount,
      },
    });
  } catch (err) {
    console.error("[app-submit-chit-close]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-gift-card-settings", requireAppUserAuth, async (req, res) => {
  try {
    // ── 1. Fetch gift card settings ───────────────────────────
    const settings = await prisma.amigoGiftCardSettings.findFirst({
      orderBy: { id: "desc" },
    });

    if (!settings) {
      return res.status(404).json({
        text: "Error",
        message: "Gift card settings not found",
      });
    }

    // ── 2. Compute min/max from amounts array ─────────────────
    const amounts = Array.isArray(settings.amounts) ? settings.amounts : [];
    const sorted = [...amounts].sort((a, b) => a - b);
    const minAmount = sorted.length > 0 ? String(sorted[0]) : "0";
    const maxAmount =
      sorted.length > 0 ? String(sorted[sorted.length - 1]) : "0";

    // ── 3. Build images array ─────────────────────────────────
    //   images stored as plain filenames e.g. ["birthday.png", "anniversary.png"]
    //   value = base URL + filename
    const baseImageUrl = process.env.GIFT_CARD_IMAGE_BASE_URL;

    const images = Array.isArray(settings.images)
      ? settings.images
        .filter((img) => img && img.trim())
        .map((img) => {
          const filename = img.trim();
          // If already a full URL, use as-is; otherwise build from BASE_URL
          const value = filename.startsWith("http")
            ? filename
            : `${process.env.BASE_URL}/api/uploads/${filename}`;
          return { key: filename, value };
        })
      : [];

    // ── 4. Build response ─────────────────────────────────────
    return res.status(200).json({
      text: "Gift Card fetched successfully",
      data: {
        max_amount: maxAmount,
        min_amount: minAmount,
        default_amount: String(settings.defaultAmount || minAmount),
        title: settings.title || "",
        description: settings.description || "",
        expiry_days: settings.expiryDays || 0,
        amount: amounts.map(String),
        images,
      },
    });
  } catch (err) {
    console.error("[app-gift-card-settings]", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

const formatDateTime = (date) => {
  if (!date) return "-";
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const utrFromNotes = (notes) => {
  const m = String(notes || "").match(/UTR:\s*(\d+)/i);
  return m ? m[1] : null;
};

router.post(
  "/app-subscription-details",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        metal_type,
        filter,
        current_page = 1,
        per_page = 15,
      } = req.body;

      if (!user_id) {
        return res
          .status(200)
          .json({ status: false, success: false, message: "user_id required" });
      }

      const userId = Number(user_id);
      const page = Math.max(Number(current_page) || 1, 1);
      const limit = Math.max(Number(per_page) || 15, 1);
      const skip = (page - 1) * limit;
      const metal = (metal_type || "gold").toLowerCase();

      // ── Helpers ───────────────────────────────────────────────────────────────
      // Which subscription statuses count as "joined" (add "pending" to show unpaid setups)
      const JOINED_STATUSES = [
        "active",
        "completed",
        "paused",
        "cancelled",
        "revoked",
      ];

      const ICON_BASE = process.env.BASE_URL || "";
      const iconFor = (metalKey) =>
        `${ICON_BASE}/uploads/icons/${metalKey === "SILVER" ? "silver" : "gold"}-sip.png`;
      const txnImg = (metalKey) =>
        `${ICON_BASE}/uploads/icons/${metalKey === "SILVER" ? "silver" : "gold"}-txn.png`;

      const modeFromFrequency = (f) => {
        const v = String(f || "").toLowerCase();
        if (v === "day" || v === "daily") return "daily";
        if (v === "week" || v === "weekly" || v === "Weekly") return "weekly";
        if (v === "year" || v === "yearly") return "yearly";
        if (v === "month" || v === "monthly") return "monthly";
        return v; // return raw value so nothing is silently swallowed
      };

      const fmt2 = (n) =>
        Number(n || 0).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

      // "8 Oct 2026, 4:10pm" (India time)
      const fmtTxnDate = (d) =>
        new Date(d)
          .toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          })
          .replace(/\s([ap]m)$/i, (_, m) => m.toLowerCase());

      // ── User info ─────────────────────────────────────────────────────────────
      const user = await prisma.amigoUsers.findUnique({
        where: { id: userId },
        select: { fullName: true, email: true, phoneNumber: true },
      });

      const baseUser = {
        full_name: user?.fullName || "-",
        useremail: user?.email || "-",
        usermobile: user?.phoneNumber || "-",
      };

      // ── Subscription shapes ───────────────────────────────────────────────────
      const shapeSub = (sub) => ({
        ...baseUser,
        metal_type: String(sub.metalType).toUpperCase(),
        plan_name: sub.planName || "-",
        sub_status: sub.status === "active" ? "1" : "2",
        sub_date: formatDateTime(sub.startDate),
        due_date: sub.nextDueDate ? formatDateTime(sub.nextDueDate) : "-",
        sub_end_date: sub.endDate ? formatDateTime(sub.endDate) : "-",
        sub_amount: String(sub.totalAmount || sub.amount || "-"),
        payment_subscription_id: String(sub.id),
        subscription_id: String(sub.id),
        paid_installments: sub.paidInstallments || 0,
        total_installments: sub.totalInstallments || 0,
        total_grams_accumulated: Number(sub.totalGramsAccumulated || 0).toFixed(
          4,
        ),
        total_amount_paid: Number(sub.totalAmountPaid || 0).toFixed(2),
      });

      const emptySub = (metalKey) => ({
        ...baseUser,
        metal_type: metalKey.toUpperCase(),
        plan_name: "-",
        sub_status: "2",
        sub_date: "-",
        due_date: "-",
        sub_end_date: "-",
        sub_amount: "-",
        payment_subscription_id: "-",
        subscription_id: "-",
        paid_installments: 0,
        total_installments: 0,
        total_grams_accumulated: "0.0000",
        total_amount_paid: "0.00",
      });

      // ── All joined subscriptions (both metals) in ONE query ───────────────────
      const allSubs = await prisma.digigoldSipSubscription.findMany({
        where: { userId, status: { in: JOINED_STATUSES } },
        orderBy: { createdAt: "desc" },
      });

      const mySipPlans = allSubs
        .filter(
          (s) => String(s.metalType).toUpperCase() === metal.toUpperCase(),
        )
        .sort((a, b) =>
          a.status === "active" ? -1 : b.status === "active" ? 1 : 0,
        )
        .map((sub) => ({
          ...shapeSub(sub),
          icon_url: iconFor(String(sub.metalType).toUpperCase()),
          mode: modeFromFrequency(sub.frequency),
        }));
      const latestFor = (metalKey) => {
        const key = metalKey.toUpperCase();
        const matches = allSubs.filter(
          (s) => String(s.metalType).toUpperCase() === key,
        );
        return matches.find((s) => s.status === "active") || matches[0] || null;
      };
      const goldLatest = latestFor("gold");
      const silverLatest = latestFor("silver");

      // ── Wallet balances (single source of truth) ──────────────────────────────
      const wallet = await getWalletTotals(prisma, userId);
      const sel = metal === "silver" ? wallet.silver : wallet.gold;

      // ── Transactions (paginated, selected metal) ──────────────────────────────
      const whereClause = {
        userId,
        metalType: metal.toUpperCase(),
        paymentStatus: { in: ["success", "paid"] },
      };
      if (filter === "save_gold") whereClause.orderType = "sip";
      if (filter === "wallet") whereClause.orderType = "save";

      const [rows, total] = await Promise.all([
        prisma.digiTransaction.findMany({
          where: whereClause,
          orderBy: { createdAt: "desc" },
          skip,
          take: limit,
        }),
        prisma.digiTransaction.count({ where: whereClause }),
      ]);

      const orderNos = rows.map((r) => r.orderNo);

      // 1) Orders table: gateway_response first, then gateway_order_id if it is a 12-digit UTR
      const orderRows = await prisma.digigoldOrder.findMany({
        where: { orderNo: { in: orderNos } },
        select: { orderNo: true, gatewayResponse: true, gatewayOrderId: true },
      });

      const utrByOrderNo = new Map();
      for (const o of orderRows) {
        const fromResponse = extractUtr(o.gatewayResponse);
        const fromGatewayId = /^\d{12}$/.test(String(o.gatewayOrderId || ""))
          ? o.gatewayOrderId
          : null;
        const utr = fromResponse || fromGatewayId;
        if (utr) utrByOrderNo.set(o.orderNo, utr);
      }

      // 2) Fill gaps from wallet notes ("UTR: 123...") for orders still missing a UTR
      const missing = orderNos.filter((n) => !utrByOrderNo.has(n));
      if (missing.length) {
        const walletRows = await prisma.digiWalletTransaction.findMany({
          where: { userId, refOrder: { orderNo: { in: missing } } },
          select: { notes: true, refOrder: { select: { orderNo: true } } },
        });
        for (const w of walletRows) {
          const utr = utrFromNotes(w.notes);
          if (utr && w.refOrder?.orderNo)
            utrByOrderNo.set(w.refOrder.orderNo, utr);
        }
      }

      // Existing flat format (backward compatible)
      const formatTxn = (t) => ({
        order_id: t.orderNo,
        created: new Date(t.createdAt)
          .toLocaleString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })
          .replace(",", " /"),
        gold: Number(t.goldGrams).toFixed(4),
        price: Number(t.totalAmount).toFixed(2),
        order_type: t.orderType === "sip" ? "SIP" : "Quickly",
        transaction_id:
          extractUtr(t.gatewayResponse) ||
          utrByOrderNo.get(t.orderNo) ||
          t.txnId ||
          null,
        sip_inst_no: t.sipInstNo || null,
      });
      // New card format with expandable details
      const metalLabel = metal === "silver" ? "Silver" : "Gold";
      const formatCard = (t) => {
        const isSip = t.orderType === "sip";
        console.log("[txn-id]", t.orderNo, {
          utr: extractUtr(t.gatewayResponse),
          txnId: t.txnId,
          hasResponse: !!t.gatewayResponse,
        });

        // UTR first, fall back to the order's txnId
        const txnIdStr =
          extractUtr(t.gatewayResponse) ||
          utrByOrderNo.get(t.orderNo) ||
          t.txnId ||
          "-";

        return {
          title: `${isSip ? "SIP Savings" : "Quick Savings"} - ${metalLabel}`,
          date_time: fmtTxnDate(t.createdAt),
          amount: Number(t.totalAmount).toFixed(2),
          weight: `+${Number(t.goldGrams).toFixed(4)} g`,
          tag_name: isSip ? `SIP #${t.sipInstNo || 1}` : "Quick",
          img_url: txnImg(metal.toUpperCase()),
          details: [
            { key: `${metalLabel} Price`, value: `₹${fmt2(t.goldRate)}/g` },
            {
              key: `${metalLabel} Saved`,
              value: `+${Number(t.goldGrams).toFixed(4)}g`,
            },
            { key: "Amount Paid", value: `₹${fmt2(t.totalAmount)}` },
            { key: "Date & Time", value: fmtTxnDate(t.createdAt) },
            { key: "Transaction ID", value: txnIdStr }, // no "#" prefix, same as the other API
          ],
        };
      };

      const flat = rows.map(formatTxn);

      return res.status(200).json({
        text: "Success",
        message: "Subscription transactions fetched successfully",
        data: {
          my_gold_savings: `${wallet.gold.grams.toFixed(4)} gm`,
          my_silver_savings: `${wallet.silver.grams.toFixed(4)} gm`,
          my_sip_plans: mySipPlans,
          transactions: rows.map(formatCard),

          subscriptions: {
            gold: goldLatest ? shapeSub(goldLatest) : emptySub("gold"),
            silver: silverLatest ? shapeSub(silverLatest) : emptySub("silver"),
          },
          gold_savings: metal === "gold" ? flat : [],
          silver_savings: metal === "silver" ? flat : [],
          total_records: total,
          current_page: page,
          per_page: limit,
          total_pages: Math.ceil(total / limit),
          wallet_balance: {
            grams: sel.grams.toFixed(4),
            amount: sel.invested.toFixed(2),
          },
          filter: [
            { key: "", label: "All" },
            { key: "save_gold", label: "SIP" },
            { key: "wallet", label: "Quick" },
          ],
        },
        maintenance: false,
      });
    } catch (err) {
      console.error("[subscription-details]", err);
      return res
        .status(500)
        .json({ status: false, success: false, message: err.message });
    }
  },
);

const PHONEPE_URLS = {
  live: {
    authToken: "https://api.phonepe.com/apis/identity-manager/v1/oauth/token",
    validateUpi: "https://api.phonepe.com/apis/pg/v2/validate/upi",
  },
  sandbox: {
    authToken: "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token",
    validateUpi:
      "https://api-preprod.phonepe.com/apis/pg-sandbox/v2/validate/upi",
  },
};

const normalizeKey = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

async function getPhonepeCredentials({ upiDetails = false } = {}) {
  const gw = await prisma.amigoPaygateway.findFirst({
    where: { gatewayName: { contains: "phonepe", mode: "insensitive" } },
  });
  if (!gw) throw new Error("PhonePe gateway configuration not found");

  const getKey = (name) => {
    const idx = (gw.keyName || []).findIndex(
      (k) => normalizeKey(k) === normalizeKey(name),
    );
    return idx !== -1 ? gw.keyValue[idx] : null;
  };

  let isLive = String(gw.paymode).toLowerCase() === "live";
  let merchantId, clientId, clientSecret;

  if (upiDetails) {
    // PHP uses a separate production merchant for the UPI name check.
    // Production credentials only work on production URLs, so force live.
    isLive = true;
    merchantId = process.env.PHONEPE_UPI_MERCHANT_ID;
    clientId = process.env.PHONEPE_UPI_CLIENT_ID;
    clientSecret = process.env.PHONEPE_UPI_CLIENT_SECRET;
  } else {
    merchantId = getKey("Merchant Id");
    clientId = getKey("Client ID");
    clientSecret = getKey("Client Secret");
  }

  if (!clientId || !clientSecret) {
    throw new Error("PhonePe client credentials missing");
  }

  const urls = isLive ? PHONEPE_URLS.live : PHONEPE_URLS.sandbox;

  return {
    isLive,
    merchantId,
    clientId,
    clientSecret,
    clientVersion: "1",
    authTokenUrl: urls.authToken,
    validateUpiUrl: urls.validateUpi,
  };
}

const _ppTokenCache = new Map();

async function generatePhonePeToken(creds) {
  const cacheKey = `${creds.isLive ? "live" : "sandbox"}:${creds.clientId}`;
  const cached = _ppTokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 30_000) return cached.token;

  const res = await fetch(creds.authTokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_version: creds.clientVersion,
      client_secret: creds.clientSecret,
      grant_type: "client_credentials",
    }).toString(),
    signal: AbortSignal.timeout(30_000),
  });

  const data = await res.json().catch(() => ({}));
  if (!data.access_token) {
    throw new Error(`PhonePe token generation failed (${res.status})`);
  }

  _ppTokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  });
  return data.access_token;
}

// ============================================================
// Other helpers
// ============================================================
const INVESTMENT_RESTRICTION_TYPE = "SELL_GOLD";

function titleCaseLower(str = "") {
  return String(str)
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ============================================================
// ============================================================
// ── Name matching helpers (put near the top of the file, outside the route) ──
const NAME_MATCH_THRESHOLD = 0.2; // minimum 20% of the name must match

const normalizeName = (name = "") =>
  String(name)
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|dr|shri|smt|sri|kumari)\b\.?/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

const levenshtein = (a, b) => {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
};

// Share of words that match (exact, or off by one letter for typos)
const nameMatchRatio = (bankName, registeredName) => {
  const bankWords = normalizeName(bankName);
  const regWords = normalizeName(registeredName);
  if (!bankWords.length || !regWords.length) return 0;

  const used = new Set();
  let matched = 0;
  for (const bw of bankWords) {
    const idx = regWords.findIndex(
      (rw, i) =>
        !used.has(i) &&
        (rw === bw ||
          (Math.min(rw.length, bw.length) > 3 && levenshtein(rw, bw) <= 1)),
    );
    if (idx !== -1) {
      used.add(idx);
      matched++;
    }
  }
  return matched / Math.max(bankWords.length, regWords.length);
};

router.post("/get-ifsc-code", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, ifsc_code, account_number } = req.body || {};

    if (!user_id || !ifsc_code || !account_number) {
      return res.status(200).json({
        text: "Error",
        message: "user_id, ifsc_code and account_number are required.",
      });
    }

    const cleanUserId = Number(user_id);
    const ifscCode = String(ifsc_code).trim();
    const accountNumber = String(account_number).trim();

    // ── 1. User ──────────────────────────────────────────────
    const userData = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
    });
    if (!userData) {
      return res
        .status(401)
        .json({ text: "Error", message: "Incorrect credentials." });
    }
    const fullName = userData.fullName || "";

    // ── 2. Bank details from IFSC ────────────────────────────
    let bankResponse = null;
    try {
      const ifscRes = await fetch(
        `https://ifsc.razorpay.com/${encodeURIComponent(ifscCode)}`,
        { method: "GET", signal: AbortSignal.timeout(30_000) },
      );
      if (ifscRes.ok) {
        bankResponse = await ifscRes.json().catch(() => null);
      }
    } catch (e) {
      console.error("IFSC lookup failed:", e.message);
    }

    if (!bankResponse || !bankResponse.BANK) {
      return res
        .status(400)
        .json({ text: "Error", message: "Invalid IFSC Code" });
    }

    // ── 3. Format bank details ───────────────────────────────
    let errorMessage = "";
    const bankName = titleCaseLower(bankResponse.BANK);
    const bankBranch = titleCaseLower(bankResponse.BRANCH);
    const bankState = titleCaseLower(bankResponse.STATE);

    let bankDetailsHtml = "";
    if (bankBranch !== "N" && bankBranch !== "") {
      bankDetailsHtml = `${bankName}, ${bankBranch}`;
    } else {
      errorMessage = "Please enter Valid IFSC Code";
    }

    // ── 4. Default status ────────────────────────────────────
    let isUpdateEnabled = 1;

    // ── 5. Validate account holder name with PhonePe ─────────
    const upiId = `${accountNumber}@${ifscCode}.ifsc.npci`;

    let customerNameFromBank = "";
    let phonepeCallFailed = false;
    let nameMatched = false; // bank holder name is only returned when this is true

    try {
      const creds = await getPhonepeCredentials({ upiDetails: true });
      const accessToken = await generatePhonePeToken(creds);

      const upiRes = await fetch(creds.validateUpiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `O-Bearer ${accessToken}`,
        },
        body: JSON.stringify({ type: "VPA", vpa: upiId }),
        signal: AbortSignal.timeout(30_000),
      });

      const upiText = await upiRes.text();
      console.log("[PhonePe UPI Validate] HTTP:", upiRes.status);

      if (!upiRes.ok) {
        console.error("PhonePe UPI validation failed:", upiRes.status, upiText);
        if (upiRes.status === 401) _ppTokenCache.clear(); // drop stale token
        phonepeCallFailed = true;
      } else {
        let upiResponse = null;
        try {
          upiResponse = JSON.parse(upiText);
        } catch {
          upiResponse = null;
        }
        customerNameFromBank = upiResponse?.name ?? "";
        if (!upiResponse) phonepeCallFailed = true;
      }
    } catch (e) {
      console.error("PhonePe UPI validation failed:", e.message);
      phonepeCallFailed = true;
    }

    if (phonepeCallFailed) {
      isUpdateEnabled = 0;
      if (!errorMessage) {
        errorMessage =
          "Unable to verify account holder name right now. Please try again.";
      }
    }
    // Name matching removed: the holder name from the bank is still returned
    // in `customer_name`, but a mismatch no longer blocks the update.
    nameMatched = true;

    // ── 7. Restrict state ────────────────────────────────────
    const restrictionSettings = await prisma.amigoKycSettings.findUnique({
      where: { type: INVESTMENT_RESTRICTION_TYPE },
    });

    const allowedStates = (restrictionSettings?.allowedStates || []).map((s) =>
      s.toLowerCase().replace(/_/g, " ").trim(),
    );

    if (
      allowedStates.length > 0 &&
      !allowedStates.includes(bankState.toLowerCase().trim())
    ) {
      isUpdateEnabled = 0;
      if (!errorMessage) {
        errorMessage = "Your current location is not supported.";
      }
    }

    // ── 8. Notes ─────────────────────────────────────────────
    const notes =
      "Users must provide accurate bank details matching their registered account information; " +
      "mismatched or false details may lead to rejection, account restriction, or legal action.";

    // ── 9. Response ──────────────────────────────────────────
    //    return res.status(200).json({
    //   text: "Success",
    //   data: {
    //     is_update_enabled: isUpdateEnabled,
    //     error_message: errorMessage,
    //     bank_details: nameMatched ? bankDetailsHtml : "",
    //     customer_name: nameMatched ? customerNameFromBank : "",
    //     notes,
    //   },
    // });
    return res.status(200).json({
      text: "Success",
      data: {
        is_update_enabled: isUpdateEnabled,
        error_message: errorMessage,
        bank_details: bankDetailsHtml,
        customer_name: customerNameFromBank,
        name_matched: nameMatched,
        notes,
      },
    });
  } catch (err) {
    console.error("get-ifsc-code error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

function titleCaseLower(str = "") {
  return String(str)
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

router.post("/get-ifsc-code-nominee", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, ifsc_code, account_number } = req.body || {};

    if (!user_id || !ifsc_code || !account_number) {
      return res.status(200).json({
        text: "Error",
        message: "user_id, ifsc_code and account_number are required.",
      });
    }

    const cleanUserId = Number(user_id);
    const ifscCode = String(ifsc_code).trim();
    const accountNumber = String(account_number).trim();

    // ── 1. User ──────────────────────────────────────────────
    const userData = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
    });
    if (!userData) {
      return res
        .status(401)
        .json({ text: "Error", message: "Incorrect credentials." });
    }

    // ── 2. Bank details from IFSC ────────────────────────────
    let bankResponse = null;
    try {
      const ifscRes = await fetch(
        `https://ifsc.razorpay.com/${encodeURIComponent(ifscCode)}`,
        { method: "GET", signal: AbortSignal.timeout(30_000) },
      );
      if (ifscRes.ok) {
        bankResponse = await ifscRes.json().catch(() => null);
      }
    } catch (e) {
      console.error("IFSC lookup failed:", e.message);
    }

    if (!bankResponse || !bankResponse.BANK) {
      return res
        .status(400)
        .json({ text: "Error", message: "Invalid IFSC Code" });
    }

    // ── 3. Format bank details ───────────────────────────────
    let errorMessage = "";
    const bankName = titleCaseLower(bankResponse.BANK);
    const bankBranch = titleCaseLower(bankResponse.BRANCH);
    const bankState = titleCaseLower(bankResponse.STATE);

    let bankDetailsHtml = "";
    if (bankBranch !== "N" && bankBranch !== "") {
      bankDetailsHtml = `${bankName}, ${bankBranch}`;
    } else {
      errorMessage = "Please enter Valid IFSC Code";
    }

    // ── 4. Default status ────────────────────────────────────
    let isUpdateEnabled = 1;

    // ── 5. Fetch account holder name from PhonePe (no name validation) ──
    const upiId = `${accountNumber}@${ifscCode}.ifsc.npci`;

    let customerNameFromBank = "";
    let phonepeCallFailed = false;

    try {
      const creds = await getPhonepeCredentials({ upiDetails: true });
      const accessToken = await generatePhonePeToken(creds);

      const upiRes = await fetch(creds.validateUpiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `O-Bearer ${accessToken}`,
        },
        body: JSON.stringify({ type: "VPA", vpa: upiId }),
        signal: AbortSignal.timeout(30_000),
      });

      const upiText = await upiRes.text();
      console.log("[PhonePe UPI Validate] HTTP:", upiRes.status);

      if (!upiRes.ok) {
        console.error("PhonePe UPI validation failed:", upiRes.status, upiText);
        if (upiRes.status === 401) _ppTokenCache.clear(); // drop stale token
        phonepeCallFailed = true;
      } else {
        let upiResponse = null;
        try {
          upiResponse = JSON.parse(upiText);
        } catch {
          upiResponse = null;
        }
        customerNameFromBank = upiResponse?.name ?? "";
        if (!upiResponse) phonepeCallFailed = true;
      }
    } catch (e) {
      console.error("PhonePe UPI validation failed:", e.message);
      phonepeCallFailed = true;
    }

    if (phonepeCallFailed) {
      isUpdateEnabled = 0;
      if (!errorMessage) {
        errorMessage =
          "Unable to verify account holder name right now. Please try again.";
      }
    }

    // ── 6. Restrict state ────────────────────────────────────
    const restrictionSettings = await prisma.amigoKycSettings.findUnique({
      where: { type: INVESTMENT_RESTRICTION_TYPE },
    });

    const allowedStates = (restrictionSettings?.allowedStates || []).map((s) =>
      s.toLowerCase().replace(/_/g, " ").trim(),
    );

    if (
      allowedStates.length > 0 &&
      !allowedStates.includes(bankState.toLowerCase().trim())
    ) {
      isUpdateEnabled = 0;
      if (!errorMessage) {
        errorMessage = "Your current location is not supported.";
      }
    }

    // ── 7. Notes ─────────────────────────────────────────────
    const notes =
      "Users must provide accurate bank details matching their registered account information; " +
      "mismatched or false details may lead to rejection, account restriction, or legal action.";

    // ── 8. Response ──────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      data: {
        is_update_enabled: isUpdateEnabled,
        error_message: errorMessage,
        bank_details: bankDetailsHtml,
        customer_name: customerNameFromBank,
        notes,
      },
    });
  } catch (err) {
    console.error("get-ifsc-code error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});
// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

// PHP: replaceNullEmpty()  → turn null/undefined into ""
const replaceNullEmpty = (obj) =>
  Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [
      k,
      v === null || v === undefined ? "" : v,
    ]),
  );

// PHP: get_product_price_detail() → fetch product details from ICS Pro
// (same API your cart route already uses)
async function getProductDetail(productItemId) {
  try {
    const response = await fetchWithTimeout(
      "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          product_id: productItemId,
        }),
      },
    );
    const result = JSON.parse(await response.text());
    if (result?.text !== "Success") return null;
    return result?.data?.product_detail || null;
  } catch (err) {
    console.error("Wishlist product detail error:", productItemId, err.message);
    return null;
  }
}

async function buildWishlist(userId, { keepDiscount }) {
  const favourites = await prisma.amigoWishlist.findMany({
    where: { userId: String(userId) },
    orderBy: { id: "desc" },
  });

  const imageBase = process.env.PRODUCT_IMAGE_BASE_URL || "";

  const items = await Promise.all(
    favourites.map(async (fav) => {
      const productItemId = String(fav.pId); // ← pId is the ICS Pro string ID
      const product = await getProductDetail(productItemId);
      if (!product) return null;

      const discount = Number(product.discount || 0);
      const img = product.pro_img || product.product_image || "";

      return replaceNullEmpty({
        ...product,
        sale_price: String(product.sale_price ?? ""),
        reg_price: discount > 0 ? String(product.reg_price ?? "") : "",
        discount: keepDiscount ? String(product.discount ?? "") : "",
        pro_img: img ? `${imageBase}${img}` : "",
        ratings: "0",
        product_id: productItemId,
      });
    }),
  );

  return items.filter(Boolean);
}

router.post("/app-product-favourite", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, product_id } = req.body;

    if (!user_id || !product_id) {
      return res.status(400).json({
        text: "Error",
        message: "user_id and product_id are required.",
      });
    }

    const cleanUserId = Number(user_id);
    const productItemId = String(product_id).trim();

    // 1. Validate user
    const user = await prisma.amigoUsers.findFirst({
      where: { id: cleanUserId },
      select: { id: true },
    });
    if (!user) {
      return res
        .status(404)
        .json({ text: "Error", message: "User not found." });
    }

    // 2. Is it already a favourite?
    const existing = await prisma.amigoWishlist.findFirst({
      where: {
        userId: String(cleanUserId),
        pId: productItemId,
      },
    });

    let message;
    if (existing) {
      await prisma.amigoWishlist.deleteMany({
        where: {
          userId: String(cleanUserId),
          pId: productItemId,
        },
      });
      message = "Removed from favourite successfully";
    } else {
      await prisma.amigoWishlist.create({
        data: {
          userId: String(cleanUserId),
          pId: productItemId,
          favorite: "1",
          time: new Date(),
        },
      });
      message = "Added to favourite successfully";
    }

    // 3. Return the updated wishlist
    const productData = await buildWishlist(cleanUserId, {
      keepDiscount: true,
    });

    return res.status(200).json({
      text: "Success",
      message,
      data: { total_wishlist: productData },
    });
  } catch (err) {
    console.error("app-product-favourite error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});
// ─────────────────────────────────────────────────────────────
// GET WISHLIST   (PHP: user_wishlist)
// ─────────────────────────────────────────────────────────────
router.post("/app-user-wishlist", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id } = req.body;

    if (!user_id) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id is required." });
    }

    const productData = await buildWishlist(Number(user_id), {
      keepDiscount: false,
    });

    return res.status(200).json({
      text: "Success",
      message: "Wishlist fetched successfully", // PHP had a copy-paste "Added to favourite" message here
      data: { product_data: productData },
    });
  } catch (err) {
    console.error("app-user-wishlist error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// SAVED FOR LATER LIST
// ─────────────────────────────────────────────────────────────
router.post(
  "/app-user-saved-products",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const { user_id } = req.body;
      if (!user_id) {
        return res
          .status(400)
          .json({ text: "Error", message: "user_id is required." });
      }

      const cleanUserId = parseInt(user_id, 10);
      const imageBase = process.env.PRODUCT_IMAGE_BASE_URL || "";

      // 1. Saved rows (cartType = "2")
      const savedItems = await prisma.amigoShoppingCarts.findMany({
        where: { userId: cleanUserId, cartType: "2" },
        orderBy: { created: "desc" },
      });

      // 2. product_image isn't in the Prisma model, so read it raw (same as cart list)
      const imageRows = await prisma.$queryRaw`
  SELECT id, product_image FROM amigo_shopping_carts
  WHERE user_id = ${cleanUserId}
`;
      const imageMap = new Map(
        imageRows.map((r) => [Number(r.id), r.product_image]),
      );

      const fmtDate = (d) =>
        d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";

      const data = savedItems.map((item) => {
        const rawImg = imageMap.get(Number(item.id)) || "";
        const pro_img = rawImg
          ? /^https?:\/\//i.test(rawImg)
            ? rawImg
            : `${imageBase}${rawImg}`
          : "";

        const weight = Number(item.weight || 0);

        return {
          id: String(item.id),
          created: fmtDate(item.created),
          modified: fmtDate(item.modified),
          tmp_cart_id: item.tmpCartId || "",
          user_id: String(item.userId || ""),
          product_id: String(item.productId || ""),
          product_item_id: String(item.productId || ""),
          cate_id: item.cateId || "",
          product_type: item.itemType || "",
          wastage_discount_amount: "0",
          product_discount: "0.00",
          product_discount_amount: "0",
          wastage_discount: "",
          product_weight: weight.toFixed(2),
          gold_type: item.purity || "",
          metal_type: String(item.metalType || "").toLowerCase(),
          gold: "0",
          gold_rate: "",
          price: Number(item.price || 0).toFixed(2),
          reg_price: "",
          sale_price: item.price ? Number(item.price).toFixed(2) : "",
          offer_price: "",
          sku: item.sellId || "",
          weight: "0",
          quantity: String(item.quantity || "1"),
          indtotal: Number(item.indtotal || 0).toFixed(2),
          amount: Number(item.price || 0).toFixed(2),
          total: Number(item.total || 0).toFixed(2),
          product_shipping_cost: Number(item.productShippingCost || 0).toFixed(
            2,
          ),
          othercharges: "",
          wastage: "0",
          wastagecharges: "0",
          product_tax_cost: Number(item.productTaxCost || 0).toFixed(2),
          discountAmount: item.discountAmount
            ? Number(item.discountAmount).toFixed(2)
            : "",
          giftdiscountAmount: "",
          other_charges_values: "[]",
          attribute_value: "",
          attribute_value_id: "0",
          attributes: item.attributeValues || "",
          customized_product_image: "",
          data: "",
          cart_type: "2",
          gift_id: String(item.giftId || 0),
          is_checked: item.isChecked ? "1" : "0",
          item_type: item.itemType || "product",
          dust_percent_amount: "0",
          dust_percent: "0",
          wastage_type: "",
          making_charge_type: item.makingChargeType || "",
          making_charges: item.makingCharges
            ? Number(item.makingCharges).toFixed(2)
            : "0",
          discount: "",
          pro_img,
          product_name: item.productName || "",
          product_sku: item.sellId || "",
        };
      });

      return res.status(200).json({
        text: "Success",
        message: "Saved products fetched successfully",
        data,
        contact_details: {
          site_contact_number: process.env.SITE_CONTACT_NUMBER || "9791404069",
          site_contact_whatsapp:
            process.env.SITE_CONTACT_WHATSAPP || "9791404069",
        },
      });
    } catch (err) {
      console.error("app-user-saved-products error:", err);
      return res.status(500).json({ text: "Error", message: err.message });
    }
  },
);

const clean = (v, max) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};

router.post("/app-contact-us", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, fullname, email, country_code, phone, subject, message } =
      req.body;

    const msg = clean(message, 65535);
    const mail = clean(email, 50);
    const ph = clean(phone, 16);

    if (!msg) {
      return res
        .status(400)
        .json({ text: "Error", message: "Message is required" });
    }
    if (!mail && !ph) {
      return res.status(400).json({
        text: "Error",
        message: "Email or phone number is required",
      });
    }
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      return res
        .status(400)
        .json({ text: "Error", message: "Invalid email address" });
    }

    const uid = Number(user_id);

    await prisma.amigoContactUs.create({
      data: {
        userId: Number.isInteger(uid) && uid > 0 ? uid : null, // "3718" -> 3718
        fullname: clean(fullname, 20),
        email: mail,
        country_code: clean(country_code, 8),
        phone: ph,
        subject: clean(subject, 50),
        message: msg,
      },
    });

    return res.status(200).json({
      text: "Success",
      message: "Thank you for contacting us! We will contact you ASAP.",
    });
  } catch (err) {
    console.error("app-contact-us error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

/**
 * POST /app-offers
 *
 * Body (all optional except user_id for personal/won offers):
 *   user_id       : number
 *   lang          : string
 *   type          : "shop" | "save_gold"   -> checkout context (used for is_eligible)
 *   amount        : number                  -> current order / payment amount
 *   category_ids  : string[]                -> product categories in the cart (shop)
 *   product_ids   : string[]                -> products in the cart (shop)
 *
 * Sources merged into one list:
 *   1. AmigoCouponCode (+ categories / products / users)  -> "shop" offers
 *   2. AmigoDigiOrderExtraBonusSettings                   -> "save_gold" offers
 *   3. AmigoUserCoupon      (won on spin wheel)           -> save_gold (code from bonus setting)
 *   4. AmigoUserScratchCard (won / issued scratch cards)  -> by scratchType
 *   5. AmigoLockedReward    (spin "pay min amount" reward)-> save_gold
 */

const tOr = (key, lang, fallback) => fallback;

/**
 * POST /app-offers
 *
 * Body (all optional except user_id for personal/won offers):
 *   user_id       : number
 *   lang          : string
 *   type          : "shop" | "save_gold"   -> checkout context (used for is_eligible)
 *   amount        : number                  -> current order / payment amount
 *   category_ids  : string[]                -> product categories in the cart (shop)
 *   product_ids   : string[]                -> products in the cart (shop)
 *
 * Sources merged into one list:
 *   1. AmigoCouponCode (+ categories / products / users)  -> "shop" offers
 *   2. AmigoDigiOrderExtraBonusSettings                   -> "save_gold" offers
 *   3. AmigoUserCoupon      (won on spin wheel)           -> save_gold (code from bonus setting)
 *   4. AmigoUserScratchCard (won / issued scratch cards)  -> by scratchType
 *   5. AmigoLockedReward    (spin "pay min amount" reward)-> save_gold
 */

const FILTER_ICONS = {
  shop: process.env.OFFER_ICON_SHOP || "",
  save_gold: process.env.OFFER_ICON_SAVE_GOLD || "",
};

const toImageUrl = (v) => {
  if (!v) return "";
  return String(v).startsWith("http")
    ? v
    : `https://dhandigi.dhandigigold.com/api/uploads/${v}`;
};

router.post("/app-offers-list", async (req, res) => {
  try {
    const {
      user_id: rawUserId = null,
      type: ctxType = null,
      amount: rawAmount = null,
      category_ids: ctxCategoryIds = [],
      product_ids: ctxProductIds = [],
    } = req.body || {};

    const userId = rawUserId ? Number(rawUserId) : null;
    const ctxAmount =
      rawAmount !== null && rawAmount !== "" ? Number(rawAmount) : null;

    const language = normalizeLang(
      req.body?.lang ||
      req.body?.language ||
      req.query?.lang ||
      req.headers["accept-language"],
    );

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    /* ------------------------------------------------------------
     * Helpers
     * ---------------------------------------------------------- */
    const rupee = (n) =>
      `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

    const fmtDate = (d) => {
      if (!d) return "";
      const dt = new Date(d);
      if (isNaN(dt)) return "";
      return dt
        .toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
        .split("/")
        .join("-");
    };

    const parseDate = (s) => {
      if (!s) return null;
      const d = new Date(s);
      return isNaN(d) ? null : d;
    };

    const daysLeft = (d) =>
      d ? Math.max(0, Math.ceil((new Date(d) - now) / 86400000)) : null;

    const expiryDetail = (d) => {
      const f = fmtDate(d);
      return f ? `${tOr("offer_valid_till", language, "Valid till")} ${f}` : "";
    };

    const rewardText = (amountType, amount, cap) => {
      const isPct = String(amountType).toUpperCase() === "PERCENTAGE";
      const base = isPct ? `${Number(amount)}%` : rupee(amount);
      const capTxt =
        isPct && cap
          ? ` (${tOr("offer_up_to", language, "up to")} ${rupee(cap)})`
          : "";
      return `${base}${capTxt}`;
    };

    // Rupee value of a reward. FLAT is the amount itself.
    // PERCENTAGE needs a base: the cart amount if it meets the minimum, else the minimum.
    const rewardValue = (amountType, amount, cap, minAmount) => {
      const amt = Number(amount);
      if (!Number.isFinite(amt)) return null;

      if (String(amountType).toUpperCase() !== "PERCENTAGE") {
        return Math.round(amt * 100) / 100;
      }

      const min = Number(minAmount) || 0;
      const base = ctxAmount !== null && ctxAmount >= min ? ctxAmount : min;
      if (!(base > 0)) return null; // no base amount, so the value is unknown

      let v = (base * amt) / 100;
      if (cap) v = Math.min(v, Number(cap));
      return Math.round(v * 100) / 100;
    };

    // Eligibility from the checkout context
    const checkEligible = ({
      categories,
      minAmount,
      productIds,
      categoryIds,
    }) => {
      if (ctxType && !categories.includes(ctxType)) return false;
      if (minAmount && ctxAmount !== null && ctxAmount < Number(minAmount))
        return false;
      if (ctxType === "shop") {
        if (productIds?.length || categoryIds?.length) {
          const okProd =
            productIds?.length &&
            ctxProductIds.some((p) => productIds.includes(String(p)));
          const okCat =
            categoryIds?.length &&
            ctxCategoryIds.some((c) => categoryIds.includes(String(c)));
          if (!okProd && !okCat) return false;
        }
      }
      return true;
    };

    const toOffer = (o) => ({
      id: o.id,
      code: o.code,
      description: o.description,
      details: o.details.filter(Boolean),
      categories: o.categories,
      icon: o.icon || "",
      image: o.image || "",
      is_won: !!o.isWon,
      source: o.source,
      min_amount: o.minAmount ?? 0,
      reward_value: o.rewardValue ?? 0,
      expires_at: o.expiresAt ? new Date(o.expiresAt).toISOString() : "",
      expiry_date: fmtDate(o.expiresAt),
      days_left: daysLeft(o.expiresAt),
      // info-only offers (already credited) can never be applied at checkout
      is_eligible: o.infoOnly ? false : checkEligible(o),
      already_credited: !!o.infoOnly,
    });

    /* ------------------------------------------------------------
     * Queries (all in parallel)
     * ---------------------------------------------------------- */
    const [
      couponCodes,
      bonusSettings,
      userCoupons,
      userScratchCards,
      lockedRewards,
      spinWalletWins,
    ] = await Promise.all([
      // 1. Product/category coupons (public, or assigned to this user)
      prisma.amigoCouponCode.findMany({
        include: {
          couponCategories: true,
          couponProducts: true,
          couponUsers: userId ? { where: { userId } } : false,
        },
        orderBy: { id: "desc" },
      }),

      // 2. Save-gold bonus offers (dates are strings, filtered below)
      prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where: { status: { in: ["1", "active", "Active", "published"] } },
        orderBy: { id: "desc" },
      }),

      // 3. Coupons won (spin wheel)
      userId
        ? prisma.amigoUserCoupon
          .findMany({
            where: { userId, status: "ISSUED" },
            orderBy: { id: "desc" },
          })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),

      // 4. Scratch cards issued / scratched but still valid
      userId
        ? prisma.amigoUserScratchCard.findMany({
          where: {
            userId,
            OR: [
              { status: "ISSUED", expiresAt: { gt: now } }, // not scratched yet: must still be valid
              { status: "SCRATCHED" },                       // scratched: keep as history, any expiry
            ],
          },
          orderBy: { id: "desc" },
          take: 50,
        })
        : Promise.resolve([]),

      // 5. Locked rewards (pay min amount to unlock)
      userId
        ? prisma.amigoLockedReward
          .findMany({
            where: { userId, status: "LOCKED" },
            orderBy: { id: "desc" },
          })
          .then((rows) =>
            rows.filter((r) => !r.expiresAt || new Date(r.expiresAt) > now),
          )
        : Promise.resolve([]),

      // 6. Spin wins already added to the wallet (shown for information)
      userId
        ? prisma.amigoSpinResult.findMany({
          where: { userId, rewardType: "WALLET_METAL" },
          orderBy: { id: "desc" },
          take: 20,
        })
        : Promise.resolve([]),
    ]);

    // Bonus settings referenced by won coupons
    const wonBonusIds = [...new Set(userCoupons.map((c) => c.bonusSettingId))];
    const wonBonusMap = new Map(
      (wonBonusIds.length
        ? await prisma.amigoDigiOrderExtraBonusSettings.findMany({
          where: { id: { in: wonBonusIds } },
        })
        : []
      ).map((b) => [b.id, b]),
    );

    // Spin boxes behind won coupons / locked rewards (gives digigold vs ecommerce)
    const spinSlotIds = [
      ...new Set(
        [...userCoupons, ...lockedRewards]
          .filter((r) => r.source === "spin" && r.sourceId)
          .map((r) => r.sourceId),
      ),
    ];
    const spinSlotMap = new Map(
      (spinSlotIds.length
        ? await prisma.amigoSpinSlot.findMany({
          where: { id: { in: spinSlotIds } },
        })
        : []
      ).map((s) => [s.id, s]),
    );
    // ECOMMERCE -> shop, DIGIGOLD (or unknown) -> save_gold
    const spinCats = (sourceId) =>
      spinSlotMap.get(sourceId)?.offerType === "ECOMMERCE"
        ? ["shop"]
        : ["save_gold"];

    const offers = [];

    // Debug: send "debug": true in the request body to see what each source returned
    const debugInfo = {
      user_id: userId,
      raw_counts: {
        coupon_codes: couponCodes.length,
        bonus_settings: bonusSettings.length,
        user_coupons: userCoupons.length,
        user_scratch_cards: userScratchCards.length,
        locked_rewards: lockedRewards.length,
        spin_wallet_wins: spinWalletWins.length,
      },
      coupon_scopes: couponCodes.map((c) => ({
        id: c.id,
        label: c.couponLabel,
        status: c.status,
        from: c.fromDate,
        to: c.toDate,
        duration: `${c.durationValue ?? ""} ${c.durationType ?? ""}`.trim(),
        scope: c.customerScope,
        assigned_to_user: !!(c.couponUsers && c.couponUsers.length),
      })),
      bonus_dates: bonusSettings.map((b) => ({
        id: b.id,
        from: b.fromDate,
        to: b.toDate,
      })),
    };
    console.log("[app-offers] debug:", JSON.stringify(debugInfo));

    /* ------------------------------------------------------------
     * 1. COUPON CODES -> shop
     * ---------------------------------------------------------- */
    for (const c of couponCodes) {
      if (Number(c.status) !== 0) continue;
      if (c.fromDate && new Date(c.fromDate) > now) continue;
      if (c.toDate && new Date(c.toDate) < startOfToday) continue;

      const scope = String(c.customerScope || "ALL").toUpperCase();
      if (scope !== "ALL" && !(c.couponUsers && c.couponUsers.length)) continue;

      let couponExpiry = c.toDate || null;
      if (!couponExpiry && c.durationValue && c.couponUsers?.[0]?.createdAt) {
        const d = new Date(c.couponUsers[0].createdAt);
        const n = Number(c.durationValue);
        const u = String(c.durationType || "days").toLowerCase();
        if (u.startsWith("m")) d.setMonth(d.getMonth() + n);
        else if (u.startsWith("y")) d.setFullYear(d.getFullYear() + n);
        else d.setDate(d.getDate() + n);
        couponExpiry = d;
        if (d < now) continue;
      }

      const isPct = Number(c.discountType) === 2;
      const reward = isPct
        ? `${Number(c.priceValue || 0)}%`
        : rupee(c.priceValue);

      offers.push({
        id: `coupon-${c.id}`,
        source: "coupon",
        code: c.couponLabel,
        description:
          c.description ||
          `${tOr("offer_get", language, "Get")} **${reward} ${tOr("offer_off", language, "off")}**`,
        details: [expiryDetail(couponExpiry)],
        categories: ["shop"],
        productIds: c.couponProducts.map((p) => String(p.productId)),
        categoryIds: c.couponCategories.map((p) => String(p.categoryId)),
        minAmount: Number(c.minOrderAmount) || null,
        rewardValue: rewardValue(
          isPct ? "PERCENTAGE" : "FLAT",
          c.priceValue,
          null,
          Number(c.minOrderAmount) || null,
        ),
        expiresAt: couponExpiry,
        isWon: scope !== "ALL",
      });
    }

    /* ------------------------------------------------------------
     * 2. BONUS SETTINGS -> save_gold
     * ---------------------------------------------------------- */
    for (const b of bonusSettings) {
      const from = parseDate(b.fromDate);
      const to = parseDate(b.toDate);
      if (from && from > now) continue;
      if (to) {
        to.setHours(23, 59, 59, 999);
        if (to < now) continue;
      }

      const metal = b.metalType ? ` ${String(b.metalType).toLowerCase()}` : "";

      offers.push({
        id: `bonus-${b.id}`,
        source: "bonus",
        code: b.label || `BONUS${b.id}`,
        description:
          b.description ||
          `${tOr("offer_get_extra", language, "Get")} **extra${metal} worth ${rupee(b.bonusAmount)}** ${tOr("offer_on_min_txn", language, "on a minimum transaction of")} ${rupee(b.minimumOrderAmount)}.`,
        details: [
          expiryDetail(to),
          b.taxFree
            ? tOr("offer_tax_free", language, "Bonus is tax free.")
            : "",
          b.isCumulative
            ? tOr(
              "offer_cumulative",
              language,
              "Can be combined with other offers.",
            )
            : "",
        ],
        categories: ["save_gold"],
        minAmount: Number(b.minimumOrderAmount) || null,
        rewardValue: rewardValue("FLAT", b.bonusAmount),
        expiresAt: to,
      });
    }

    /* ------------------------------------------------------------
     * 3. WON COUPONS (spin) -> shop or save_gold (from the box offer type)
     * ---------------------------------------------------------- */
    for (const uc of userCoupons) {
      const snap = uc.snapshot || {};
      const b = wonBonusMap.get(uc.bonusSettingId);
      const minAmt =
        Number(snap.minimumOrderAmount ?? b?.minimumOrderAmount) || null;
      const bonusAmt = snap.bonusAmount ?? b?.bonusAmount;

      offers.push({
        id: `won-coupon-${uc.id}`,
        source: "spin_coupon",
        isWon: true,
        code: snap.code || snap.label || b?.label || `WIN${uc.id}`,
        description:
          snap.description ||
          b?.description ||
          `${tOr("offer_get_extra", language, "Get")} **extra gold worth ${rupee(bonusAmt)}**${minAmt ? ` ${tOr("offer_on_min_txn", language, "on a minimum transaction of")} ${rupee(minAmt)}` : ""}.`,
        details: [
          tOr("offer_won_spin", language, "Won from Spin & Win."),
          expiryDetail(uc.expiresAt),
        ],
        categories: spinCats(uc.sourceId),
        image: snap.image || "",
        minAmount: minAmt,
        rewardValue: rewardValue("FLAT", bonusAmt),
        expiresAt: uc.expiresAt,
      });
    }

    /* ------------------------------------------------------------
     * 4. USER SCRATCH CARDS
     * ---------------------------------------------------------- */
    const scratchCats = (t) => {
      switch (t) {
        case "PURCHASE_ORDER":
          return ["shop"];
        case "SAVE_GOLD":
        case "SAVE_SILVER":
        case "CHIT":
          return ["save_gold"];
        default: // OFFERS, GIFT, SPIN
          return ["shop", "save_gold"];
      }
    };

    for (const sc of userScratchCards) {
      const s = sc.snapshot || {};
      const sType = String(s.scratchType || "OFFERS").toUpperCase();
      const method = String(s.checkoutMethod).toUpperCase();
      const scratched = sc.status === "SCRATCHED";

      // Better luck: nothing to show
      if (method === "BETTER_LUCK") continue;

      // Scratched + locked: already shown in section 5 (locked rewards), skip to avoid a duplicate
      if (scratched && method === "AFTER_MIN_AMOUNT") continue;

      // Scratched + IMMEDIATE: already credited, show as information only
      if (scratched && method === "IMMEDIATE") {
        const metalName =
          sType === "SAVE_GOLD" ? " gold" : sType === "SAVE_SILVER" ? " silver" : "";
        offers.push({
          id: `scratch-wallet-${sc.id}`,
          source: "scratch_wallet",
          isWon: true,
          infoOnly: true,
          code: `SCRATCH${sc.id}`,
          description:
            s.description ||
            `${tOr("offer_get", language, "You won")} **${rupee(s.finalAmount)}${metalName}**.`,
          details: [
            tOr("offer_won_scratch", language, "Won from a scratch card."),
            tOr("offer_added_wallet", language, "Already added to your wallet."),
          ],
          categories: ["shop", "save_gold"], // visible under every filter
          minAmount: null,
          rewardValue: Number(s.finalAmount) || null,
          expiresAt: null,
          image: toImageUrl(s.image),
        });
        continue;
      }

      // Not scratched yet (ISSUED): same as before
      const minAmt = method === "AFTER_MIN_AMOUNT" ? Number(s.minAmount) || null : null;

      offers.push({
        id: `scratch-${sc.id}`,
        source: "scratch_card",
        isWon: true,
        code: `SCRATCH${sc.id}`,
        description:
          s.description ||
          `${tOr("offer_get", language, "Get")} **${rewardText(s.amountType, s.configuredAmount, s.maxAmountCap)}**${minAmt ? ` ${tOr("offer_on_min_txn", language, "on a minimum transaction of")} ${rupee(minAmt)}` : ""}.`,
        details: [
          tOr("offer_scratch_pending", language, "Scratch your card to reveal the reward."),
          expiryDetail(sc.expiresAt),
        ],
        categories: scratchCats(sType),
        minAmount: minAmt,
        rewardValue: Number(s.finalAmount) || null,
        expiresAt: sc.expiresAt,
        image: toImageUrl(s.image),
      });
    }

    /* ------------------------------------------------------------
     * 5. LOCKED REWARDS (spin) -> shop or save_gold (from the box offer type)
     * ---------------------------------------------------------- */
    for (const lr of lockedRewards) {
      offers.push({
        id: `locked-${lr.id}`,
        source: "locked_reward",
        isWon: true,
        code: `REWARD${lr.id}`,
        description: `${tOr("offer_pay_min", language, "Pay a minimum of")} **${rupee(lr.minAmount)}** ${tOr("offer_to_unlock", language, "to unlock")} **${rewardText(lr.amountType, lr.amount, lr.maxAmountCap)}** ${tOr("offer_reward", language, "reward")}.`,
        details: [
          tOr("offer_won_spin", language, "Won from Spin & Win."),
          expiryDetail(lr.expiresAt),
        ],
        categories: spinCats(lr.sourceId),
        minAmount: Number(lr.minAmount) || null,
        rewardValue: rewardValue(
          lr.amountType,
          lr.amount,
          lr.maxAmountCap,
          lr.minAmount,
        ),
        expiresAt: lr.expiresAt,
      });
    }

    /* ------------------------------------------------------------
     * 6. SPIN WINS ADDED TO THE WALLET (information only)
     * ---------------------------------------------------------- */
    for (const sr of spinWalletWins) {
      const snap = sr.snapshot || {};
      if (!snap.claimed) continue; // only after the reward was really credited
      const d = snap.detail || {};
      const metal = d.metal_type ? String(d.metal_type) : "gold";

      offers.push({
        id: `spin-wallet-${sr.id}`,
        source: "spin_wallet",
        isWon: true,
        infoOnly: true,
        code: snap.slotLabel || `SPIN${sr.id}`,
        description:
          snap.winningContent ||
          `${tOr("offer_get", language, "You won")} **${rupee(d.amount)} ${metal}**${d.grams ? ` (${d.grams} g)` : ""}.`,
        details: [
          tOr("offer_won_spin", language, "Won from Spin & Win."),
          tOr("offer_added_wallet", language, "Already added to your wallet."),
        ],
        categories: ["shop", "save_gold"], // visible under every filter
        minAmount: null,
        rewardValue: Number(d.amount) || null,
        expiresAt: null,
      });
    }

    /* ------------------------------------------------------------
     * Build response
     * ---------------------------------------------------------- */
    // Won first, then soonest expiry, then no-expiry last
    const sorted = offers.map(toOffer).sort((a, b) => {
      if (a.is_won !== b.is_won) return a.is_won ? -1 : 1;
      const ae = a.expires_at || "9999";
      const be = b.expires_at || "9999";
      return ae.localeCompare(be);
    });

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "Offers fetched successfully",
      data: {
        language,
        texts: {
          title: tOr("offers_available_title", language, "Available Offers"),
          searchHint: tOr(
            "offers_search_hint",
            language,
            "Type offer code here...",
          ),
          apply: tOr("offers_apply", language, "APPLY"),
          viewDetails: tOr("offers_view_details", language, "View Details"),
          all: tOr("offers_all", language, "All"),
          emptyTitle: tOr(
            "offers_empty_title",
            language,
            "No offers available",
          ),
          emptyMessage: tOr(
            "offers_empty_message",
            language,
            "Check back later for exciting offers.",
          ),
          noMatchTitle: tOr(
            "offers_no_match_title",
            language,
            "No matching offers",
          ),
          noMatchMessage: tOr(
            "offers_no_match_message",
            language,
            "Try a different code or filter.",
          ),
          notApplicable: tOr(
            "offers_not_applicable",
            language,
            "This offer is not applicable on your order",
          ),
        },
        filters: [
          {
            id: "shop",
            label: tOr("offers_filter_shop", language, "Shop"),
            icon: FILTER_ICONS.shop,
          },
          {
            id: "save_gold",
            label: tOr("offers_filter_save_gold", language, "Save Gold"),
            icon: FILTER_ICONS.save_gold,
          },
        ],
        offers: sorted,
        ...(req.body?.debug ? { debug: debugInfo } : {}),
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("App offers error:", error);
    return res.status(500).json({
      success: false,
      text: "Error",
      message: error.message,
      data: {},
      maintenance: false,
    });
  }
});

router.post("/app-productss", async (req, res) => {
  try {
    const {
      category = "",
      subcategory = [],
      sort_by = "",
      size = "",
      currentpage = "1",
      page: pageInput,
      limit: limitInput = "10",
      search_term = "",
      include_sold = false,
      user_id,
    } = req.body;

    const page = pageInput ?? currentpage;
    const limit = limitInput;

    // ── 1. Fetch from billing API ─────────────────────────────
    const productResponse = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-productss",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          category,
          subcategory,
          sort_by,
          size,
          currentpage: page,
          limit,
          search_term,
          include_sold,
          user_id,
        }),
      },
    );

    const raw = await productResponse.text();
    const productResult = JSON.parse(raw);

    if (productResult?.text !== "Success") {
      return res.status(500).json({
        text: "Error",
        message: productResult?.message || "Unable to fetch products.",
      });
    }

    let products = productResult?.data?.product_data || [];
    if (!Array.isArray(products)) {
      products = [];
    }

    // ── 2. Check Wishlist ─────────────────────────────────────
    let likedIds = new Set();
    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);
      if (!isNaN(parsedUserId)) {
        // Collect product_id and pro_model_id if available
        const targetIds = products
          .flatMap((p) => [
            String(p.product_id || p.id || ""),
            String(p.pro_model_id || ""),
          ])
          .filter(Boolean);

        if (targetIds.length > 0) {
          const wishlisted = await prisma.amigoWishlist.findMany({
            where: {
              userId: String(parsedUserId),
              pId: { in: targetIds },
            },
            select: { pId: true },
          });
          likedIds = new Set(wishlisted.map((w) => String(w.pId)));
        }
      }
    }

    // ── 3. Return decorated response ──────────────────────────
    return res.status(200).json({
      text: "Success",
      message: productResult?.message || "Product list fetched successfully",
      data: {
        ...productResult?.data,
        product_data: products.map((p) => {
          const id = String(p.product_id || p.id || "");
          const modelId = String(p.pro_model_id || "");
          const isLiked =
            likedIds.has(id) || (modelId && likedIds.has(modelId));
          return {
            ...p,
            liked: isLiked ? "1" : "0",
          };
        }),
      },
      pagination: productResult?.pagination || {},
    });
  } catch (err) {
    console.error("app-productss error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});

router.post("/app-product-detailss", async (req, res) => {
  try {
    const { product_id, pro_model_id, user_id, debug } = req.body;

    const targetId = product_id || pro_model_id;

    if (!targetId) {
      return res.status(400).json({
        text: "Error",
        message: "product_id is required.",
      });
    }

    // ── 1. Fetch from billing API ─────────────────────────────
    const productResponse = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-product-detailss",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          product_id: targetId,
          pro_model_id,
          user_id,
          debug,
        }),
      },
    );

    const raw = await productResponse.text();
    const productResult = JSON.parse(raw);

    if (productResult?.text !== "Success") {
      return res.status(500).json({
        text: "Error",
        message: productResult?.message || "Unable to fetch product details.",
      });
    }

    let cart_qty = 0;
    let liked = "0";

    // ── 2. Check Cart & Wishlist ──────────────────────────────
    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);

      if (!isNaN(parsedUserId)) {
        // Collect related cards (similar, up_selling, best_sellers)
        const similarIds = (
          productResult?.data?.similar_products_data || []
        ).map((p) => String(p.product_id || p.id));
        const upSellingIds = (
          productResult?.data?.up_selling_data?.products || []
        ).map((p) => String(p.product_id || p.id));
        const bestSellerIds = (
          productResult?.data?.best_sellers_data?.products || []
        ).map((p) => String(p.product_id || p.id));

        const allRelatedIds = [
          ...new Set([...similarIds, ...upSellingIds, ...bestSellerIds]),
        ].filter(Boolean);

        const [cartItem, wishlistItem, relatedWishlists] = await Promise.all([
          prisma.amigoShoppingCarts.findFirst({
            where: {
              userId: parsedUserId,
              productId: String(targetId),
              ...(typeof NOT_WISHLIST !== "undefined" ? NOT_WISHLIST : {}),
            },
            select: { quantity: true },
          }),
          prisma.amigoWishlist.findFirst({
            where: {
              userId: String(parsedUserId),
              pId: String(targetId),
            },
            select: { id: true },
          }),
          allRelatedIds.length > 0
            ? prisma.amigoWishlist.findMany({
              where: {
                userId: String(parsedUserId),
                pId: { in: allRelatedIds },
              },
              select: { pId: true },
            })
            : Promise.resolve([]),
        ]);

        cart_qty = cartItem ? Number(cartItem.quantity) || 1 : 0;
        liked = wishlistItem ? "1" : "0";

        const likedRelatedIds = new Set(
          relatedWishlists.map((w) => String(w.pId)),
        );

        const markLiked = (p) => ({
          ...p,
          liked: likedRelatedIds.has(String(p.product_id || p.id)) ? "1" : "0",
        });

        // Decorate similar products
        if (Array.isArray(productResult?.data?.similar_products_data)) {
          productResult.data.similar_products_data =
            productResult.data.similar_products_data.map(markLiked);
        }

        // Decorate up-selling products
        if (Array.isArray(productResult?.data?.up_selling_data?.products)) {
          productResult.data.up_selling_data.products =
            productResult.data.up_selling_data.products.map(markLiked);
        }

        // Decorate best-seller products
        if (Array.isArray(productResult?.data?.best_sellers_data?.products)) {
          productResult.data.best_sellers_data.products =
            productResult.data.best_sellers_data.products.map(markLiked);
        }
      }
    }

    // ── 3. Return final response ──────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: productResult?.message || "Product details fetched successfully",
      data: {
        ...productResult?.data,
        product_detail: {
          ...(productResult?.data?.product_detail || {}),
          liked,
        },
        cart_qty,
      },
    });
  } catch (err) {
    console.error("app-product-detailss error:", err);
    return res.status(500).json({
      text: "Error",
      message: err.message,
    });
  }
});


module.exports = router;