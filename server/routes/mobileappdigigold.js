const express = require("express")
const router = express.Router();
const prisma = require('../prisma')
const bcrypt = require("bcryptjs")
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { upload } = require("../middleware/upload")
const jwt = require("jsonwebtoken");

/**
 * Build the metals array from a plan's own `purities` JSON field.
 *
 * plan.purities is stored as e.g. [{ "karat": "24K" }, { "karat": "18K" }]
 * We match each entry against the purityType rows to get purityValue,
 * then compute a price from the live board rate.
 *
 * @param {object} plan        - raw plan row (must have .purities and .metalType)
 * @param {Array}  purities    - all active purityType rows
 * @param {object} rates       - { boardRateGold, boardRateSilver }
 * @returns {Array}            - [{ karat, content, price }]
 */
function buildPlanMetals(plan, purities, mcx) {
  const metalType = String(plan.metalType || "").toLowerCase();
  const isSilver = metalType === "silver";
  const planPurities = Array.isArray(plan.purities) ? plan.purities : [];

  if (planPurities.length === 0) return [];

  const norm = (s) => String(s || "").toLowerCase().replace(/[\s_\-]/g, "");

  // Direct MCX rate per carat label
  const rateTable = isSilver
    ? {
        puresilver: Number(mcx?.silver || 0),
        sterling: Number(mcx?.silver || 0) * 0.925,
      }
    : Object.fromEntries(
        Object.entries(mcx?.gold || {}).map(([k, v]) => [norm(k), Number(v || 0)]),
      );

  const base24 = isSilver ? Number(mcx?.silver || 0) : Number(mcx?.gold?.["24K"] || 0);
  const BASE_PURITY = isSilver ? 99.9 : 99.99;

  return planPurities
    .map((p) => {
      let karat, purityValue;

      if (typeof p === "string") {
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

      let priceNum = rateTable[norm(karat)];

      // Fallback: scale 24K by purityValue only if MCX has no direct rate
      if (!priceNum && base24 > 0) {
        priceNum =
          purityValue && purityValue > 0
            ? base24 * (purityValue / BASE_PURITY)
            : base24;
      }

           return { karat, content: "", price: String(Math.round(Number(priceNum || 0))) };
    })
    .filter(Boolean);
}

const PLAN_SELECT = {
  id: true,
  metalType: true,
  planType: true,
  planName: true,
  subscriptionPeriodValue: true,
  subscriptionPeriodUnit: true,
  amountFrom: true,
  amountTo: true,
  quickAmounts: true,
  status: true,
  createdAt: true,
}


const { getMcxRates } = require("../utils/mcxRates");
async function fetchCurrentRates() {
  const url = 'https://dhanbill.dhandigigold.com/api?url=list-rate-entries'

  let response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({}),
    redirect: 'manual',
  })

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')

    if (!location) {
      throw new Error('Rate API redirected without a location')
    }

    const redirectUrl = new URL(location, url).toString()

    response = await fetch(redirectUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({}),
    })
  }

  const json = await response.json()

  const rate = json?.data?.[0]

  if (!rate) {
    throw new Error('Gold rate not available')
  }

  return {
    boardRateGold: rate.boardRateGold,
    boardRateSilver: rate.boardRateSilver,
    cashRateGold: rate.cashRateGold,
    cashRateSilver: rate.cashRateSilver,
    rtgsRateGold: rate.rtgsRateGold,
    rtgsRateSilver: rate.rtgsRateSilver,
  }
}

router.post('/subscription-screen', async (req, res) => {
  try {
    // 1. Current rates
    const rates = await fetchCurrentRates()

    // 2. Active purities — both metals
    const purities = await prisma.purityType.findMany({
      where: {
        status: 'active',
      },
      orderBy: { sortOrder: 'asc' },
    })

    // 3. Published subscription plans — both metals
    const plans = await prisma.plan.findMany({
      where: {
        planType: 'subscription',
        status: 'published',
      },
      orderBy: { id: 'asc' },
      select: PLAN_SELECT,
    })

    res.json({
      data: {
        rates,
        purities,
        plans,
      }
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ message: 'Server error' })
  }
})

// router.post("/app-quick-savings", requireAppUserAuth, async (req, res) => {
//   try {
//     const {
//       user_id,
//       lang,
//     } = req.body;

//     // ----------------------------------------
//     // 1. Validate User ID
//     // ----------------------------------------

//     if (!user_id) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "User ID is required",
//         maintenance: false,
//       });
//     }

//     const userId = Number(user_id);

//     if (!Number.isInteger(userId)) {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Invalid user ID",
//         maintenance: false,
//       });
//     }

//     // ----------------------------------------
//     // 2. Language
//     // ----------------------------------------

//     const language = lang || "en";

//     // ----------------------------------------
//     // 3. Check User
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
//     // 4. Check User Status
//     // ----------------------------------------

//     if (String(user.status) !== "1") {
//       return res.status(200).json({
//         status: true,
//         success: false,
//         message: "Account is disabled",
//         maintenance: false,
//       });
//     }

//     // ----------------------------------------
//     // 5. Current Rates
//     // ----------------------------------------

//     const rates = await fetchCurrentRates();

//     // ----------------------------------------
//     // 6. Active Purities
//     // ----------------------------------------

//     const purities = await prisma.purityType.findMany({
//       where: {
//         status: "active",
//       },
//       orderBy: {
//         sortOrder: "asc",
//       },
//     });

//     // ----------------------------------------
//     // 7. Published Standard Plans
//     // ----------------------------------------

//     const plans = await prisma.plan.findMany({
//       where: {
//         planType: "standard",
//         status: "published",
//       },
//       orderBy: {
//         id: "asc",
//       },
//       select: PLAN_SELECT,
//     });

//     // ----------------------------------------
//     // 8. Find Gold / Silver Plans
//     // ----------------------------------------

//     const goldPlan =
//       plans.find(
//         (plan) => String(plan.metalType).toLowerCase() === "gold"
//       ) || null;

//     const silverPlan =
//       plans.find(
//         (plan) => String(plan.metalType).toLowerCase() === "silver"
//       ) || null;

//     // ----------------------------------------
//     // 9. Format Gold Price
//     // ----------------------------------------

//     const goldPrice = String(
//       rates.boardRateGold || 0
//     );

//     const silverPrice = String(
//       rates.boardRateSilver || 0
//     );

//     // ----------------------------------------
//     // 10. Format Gold Metals
//     // ----------------------------------------

//     const goldMetals = purities
//       .filter(
//         (purity) =>
//           String(purity.metalType).toLowerCase() === "gold"
//       )
//       .map((purity) => {
//         let price = goldPrice;

//         // Calculate purity price based on purity value
//         if (purity.purityValue) {
//           const purityValue = Number(
//             purity.purityValue
//           );

//           if (
//             !isNaN(purityValue) &&
//             purityValue > 0 &&
//             purityValue !== 99.99
//           ) {
//             price = (
//               Number(rates.boardRateGold) *
//               (purityValue / 99.99)
//             ).toFixed(2);
//           }
//         }

//         return {
//           karat:
//             purity.karatLabel ||
//             purity.purityName ||
//             "",
//           content: "",
//           price: String(price),
//         };
//       });

//     // ----------------------------------------
//     // 11. Format Silver Metals
//     // ----------------------------------------

//     const silverMetals = purities
//       .filter(
//         (purity) =>
//           String(purity.metalType).toLowerCase() === "silver"
//       )
//       .map((purity) => {
//         let price = silverPrice;

//         if (purity.purityValue) {
//           const purityValue = Number(
//             purity.purityValue
//           );

//           if (
//             !isNaN(purityValue) &&
//             purityValue > 0 &&
//             purityValue !== 99.9
//           ) {
//             price = (
//               Number(rates.boardRateSilver) *
//               (purityValue / 99.9)
//             ).toFixed(2);
//           }
//         }

//         return {
//           karat:
//             purity.karatLabel ||
//             purity.purityName ||
//             "",
//           content: "",
//           price: String(price),
//         };
//       });

//     // ----------------------------------------
//     // 12. Format Plan Helper
//     // ----------------------------------------

//     const formatPlan = (plan) => {
//       if (!plan) {
//         return {};
//       }

//       return {
//         id: String(plan.id || ""),
//         plan_name: String(plan.planName || ""),
//         plan_type: "quickly",

//         sub_interval: String(
//           plan.subscriptionPeriodValue || "0"
//         ),

//         subscription_period: String(
//           plan.subscriptionPeriodValue || "1"
//         ),

//         currency: "₹",

//         plan_amount_from: String(
//           plan.amountFrom || "0"
//         ),

//         plan_amount_to: String(
//           plan.amountTo || "100"
//         ),

//         quick_amount: Array.isArray(plan.quickAmounts)
//           ? plan.quickAmounts.join(",")
//           : String(plan.quickAmounts || ""),

//         plan_gold_from: "0",
//         plan_gold_to: "100",

//         quick_gold: "",
//         quick_silver: "",

//         status: "1",

//         created: plan.createdAt
//           ? new Date(plan.createdAt)
//               .toISOString()
//               .replace("T", " ")
//               .substring(0, 19)
//           : "",

//         modified: plan.updatedAt
//           ? new Date(plan.updatedAt)
//               .toISOString()
//               .replace("T", " ")
//               .substring(0, 19)
//           : "",

//         payment_plan_id: "",
//         subscription_plan: "0",
//         popular: "0",

//         metal_type: String(
//           plan.metalType || ""
//         ),
//       };
//     };

//     // ----------------------------------------
//     // 13. Language Data
//     // ----------------------------------------
//     // You can later replace this with DB language content.

//     const langData = {
//       quick_savings: "Quick Savings",
//       view_summary: "View Summary",
//       pay_now: "Pay Now",
//       gold_price: "Gold Price",
//     };

//     // ----------------------------------------
//     // 14. Final Response
//     // ----------------------------------------

//     return res.status(200).json({
//       status: true,
//       success: true,
//       text: "Success",
//       message: "Fetched successfully",
//       maintenance: false,

//       data: {
//         // ------------------------------------
//         // Gold Price
//         // ------------------------------------

//         gold_data: {
//           gold_price: goldPrice,
//           gold_last_updated: "",
//         },

//         // ------------------------------------
//         // Silver Price
//         // ------------------------------------

//         silver_data: {
//           silver_price: silverPrice,
//           silver_last_updated: "",
//         },

//         // ------------------------------------
//         // Gold Plan
//         // ------------------------------------

//         gold_plan_data: formatPlan(goldPlan),

//         // ------------------------------------
//         // Silver Plan
//         // ------------------------------------

//         silver_plan_data: formatPlan(silverPlan),

//         // ------------------------------------
//         // Language
//         // ------------------------------------

//         lang_data: langData,

//         // ------------------------------------
//         // Gold Metals
//         // ------------------------------------

//         gold_metals: goldMetals,

//         // ------------------------------------
//         // Silver Metals
//         // ------------------------------------

//         silver_metals: silverMetals,
//       },
//     });

//   } catch (err) {
//     console.error(
//       "Quick Savings Error:",
//       err
//     );

//     return res.status(500).json({
//       status: false,
//       success: false,
//       message: "Server error",
//       maintenance: false,
//     });
//   }
// });

router.post("/app-quick-savings", async (req, res) => {
  try {
    const { user_id, lang } = req.body;

    // ── Validate ──────────────────────────────────────────────
    if (!user_id) {
      return res.status(200).json({ status: true, success: false, message: "User ID is required", maintenance: false });
    }
    const userId = Number(user_id);
    if (!Number.isInteger(userId)) {
      return res.status(200).json({ status: true, success: false, message: "Invalid user ID", maintenance: false });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        // ← 'source' intentionally omitted (not yet in DB)
      },
    });
    if (!user) {
      return res.status(200).json({ status: true, success: false, message: "User not found", maintenance: false });
    }
    if (String(user.status) !== "1") {
      return res.status(200).json({ status: true, success: false, message: "Account is disabled", maintenance: false });
    }

    // ── Parallel Fetch ────────────────────────────────────────
    const [mcxRates, purities, plans] = await Promise.all([
      getMcxRates(),

      prisma.purityType.findMany({
        where: { status: "active" },
        orderBy: { sortOrder: "asc" },
      }),

      prisma.plan.findMany({
        where: { planType: "standard", status: "published" },
        orderBy: { id: "asc" },
        select: {
          id: true,
          planName: true,
          metalType: true,
          planType: true,
          amountFrom: true,
          amountTo: true,
          weightFrom: true,
          weightTo: true,
          quickAmounts: true,
          quickWeights: true,
           popularAmounts: true,  // ✅ ADD
          subscriptionPeriodValue: true,
          subscriptionPeriodUnit: true,
          purities: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    const goldRate = Number(mcxRates?.gold?.["24K"] || 0);
    const silverRate = Number(mcxRates?.silver || 0);

    // ── Find first gold / silver standard plan ────────────────
    const goldPlan = plans.find((p) => String(p.metalType).toLowerCase() === "gold") || null;
    const silverPlan = plans.find((p) => String(p.metalType).toLowerCase() === "silver") || null;

    // ── Format Plan ───────────────────────────────────────────
    const formatPlan = (plan) => {
      if (!plan) return {};
      const metalType = String(plan.metalType || "").toLowerCase();
      const planMetals = buildPlanMetals(plan, purities, mcxRates);

      const quickWeights = Array.isArray(plan.quickWeights)
        ? plan.quickWeights.map(String).join(",")
        : String(plan.quickWeights || "");

      return {
        id: String(plan.id),
        plan_name: String(plan.planName || ""),
        plan_type: "quickly",
        sub_interval: String(plan.subscriptionPeriodValue || "0"),
        sub_interval_unit: String(plan.subscriptionPeriodUnit || "year"),
        subscription_period: String(plan.subscriptionPeriodValue || "1"),
        subscription_period_unit: String(plan.subscriptionPeriodUnit || "year"),
        currency: "₹",
        plan_amount_from: String(plan.amountFrom || "0"),
        plan_amount_to: String(plan.amountTo || "100"),
        plan_weight_from: String(plan.weightFrom || "0"),
        plan_weight_to: String(plan.weightTo || "0"),
        quick_amount: Array.isArray(plan.quickAmounts)
          ? plan.quickAmounts.map(String).join(",")
          : String(plan.quickAmounts || ""),
         popular: Array.isArray(plan.popularAmounts)   // ← ADD
      ? plan.popularAmounts.map(String).join(",")
      : String(plan.popularAmounts || ""),
        metal_type:
          metalType === "gold" ? "Gold" :
          metalType === "silver" ? "Silver" :
          String(plan.metalType || ""),
        quick_gold: metalType === "gold" ? quickWeights : undefined,
        quick_silver: metalType === "silver" ? quickWeights : undefined,
        ...(metalType === "gold" ? { gold_metals: planMetals } : {}),
        ...(metalType === "silver" ? { silver_metals: planMetals } : {}),
      };
    };

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Fetched successfully",
      maintenance: false,
      data: {
        gold_data: { gold_price: String(goldRate), gold_last_updated: "" },
        silver_data: { silver_price: String(silverRate), silver_last_updated: "" },
        gold_plan_data: formatPlan(goldPlan),
        silver_plan_data: formatPlan(silverPlan),
        lang_data: {
          quick_savings: "Quick Savings",
          view_summary: "View Summary",
          pay_now: "Pay Now",
          gold_price: "Gold Price",
        },
      },
    });
  } catch (err) {
    console.error("Quick Savings Error:", err);
    return res.status(500).json({ status: false, success: false, message: err.message, maintenance: false });
  }
});

router.post("/app-admin-approve-bank-transfer", async (req, res) => {
  const { order_id } = req.body;

  const order = await prisma.digigoldOrder.findFirst({
    where: { id: Number(order_id) },
  });

  if (!order || order.paymentStatus !== "paid") {
    return res.status(400).json({ text: "Error", message: "Order not found or not paid." });
  }

  // Fetch today's rate
  const latestRate = await prisma.amigoGoldRateHistory.findFirst({
    orderBy: { id: "desc" },
  });

  const metalType = order.metalType?.toLowerCase() || "gold";
  const purity = order.purity || "22";
  const paidAmount = Number(order.amount || 0);

  const rateMap = {
    "22": Number(latestRate?.twentytwo || 0),
    "24": Number(latestRate?.twentyfour || 0),
    "18": Number(latestRate?.eighteen || 0),
    "silver": Number(latestRate?.silver || 0),
  };
  const todayRate = metalType === "silver" ? rateMap["silver"] : (rateMap[purity] || rateMap["22"]);
  const goldWeight = parseFloat((paidAmount / todayRate).toFixed(4));

  await prisma.$transaction(async (tx) => {
    // 1. Update order with rate + weight + mark approved
    await tx.digigoldOrder.update({
      where: { id: order.id },
      data: {
        todayRate,
        weight: goldWeight,
        paymentStatus: "approved",  // new status after admin approval
      },
    });

    // 2. Credit gold to user wallet
    if (metalType === "silver") {
      await tx.amigoUsers.update({
        where: { id: order.userId },
        data: { silverSavings: { increment: goldWeight } },
      });
    } else {
      await tx.amigoUsers.update({
        where: { id: order.userId },
        data: { goldSavings: { increment: goldWeight } },
      });
    }
  });

  return res.status(200).json({
    text: "Success",
    message: "Bank transfer approved. Gold credited to wallet.",
    data: {
      order_id: order.id,
      user_id: order.userId,
      gold_weight: goldWeight,
      today_rate: todayRate,
    },
  });
});
module.exports = router