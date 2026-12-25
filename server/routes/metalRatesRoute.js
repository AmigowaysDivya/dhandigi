const express = require("express");
const router = express.Router();

// const RATE_URL =
//   "https://dhanbill.dhandigigold.com/api/?url=digigold-rates";



const RATE_URL =
  "https://dhanbill.dhandigigold.com/api/?url=digigold-rates";

// ============================================================
// DEFAULT RESPONSE
// ============================================================

function getDefaultRates() {
  return {
    success: false,

    lastSyncedAt: null,

    notificationTime: [],

    rates: {
      "24kt_save_gold": 0,
      "22kt_save_gold": 0,
      "18kt_save_gold": 0,
      "14kt_save_gold": 0,
      "9kt_save_gold": 0,

      "24kt_sell_gold": 0,
      "22kt_sell_gold": 0,
      "18kt_sell_gold": 0,
      "14kt_sell_gold": 0,
      "9kt_sell_gold": 0,

      "pure_save_silver": 0,
      "sterling_save_silver": 0,

      "pure_sell_silver": 0,
      "sterling_sell_silver": 0,
    },

    sources: {
      "24kt": null,
      "22kt": null,
      "18kt": null,
      "14kt": null,
      "9kt": null,

      "pure_silver": null,
      "sterling_silver": null,
    },
  };
}

// ============================================================
// NORMALIZE NUMBER
// ============================================================

function toNumber(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

// ============================================================
// NORMALIZE BILLING API RESPONSE
// KEEP SAME FIELD STRUCTURE
// ============================================================

function normalizeBillingResponse(result) {
  const rates = result?.rates || {};
  const sources = result?.sources || {};

  return {
    success: true,

    lastSyncedAt:
      result?.lastSyncedAt || null,

    notificationTime:
      Array.isArray(result?.notificationTime)
        ? result.notificationTime
        : [],

    rates: {
      // ======================================================
      // GOLD SAVE
      // ======================================================

      "24kt_save_gold":
        toNumber(rates["24kt_save_gold"]),

      "22kt_save_gold":
        toNumber(rates["22kt_save_gold"]),

      "18kt_save_gold":
        toNumber(rates["18kt_save_gold"]),

      "14kt_save_gold":
        toNumber(rates["14kt_save_gold"]),

      "9kt_save_gold":
        toNumber(rates["9kt_save_gold"]),

      // ======================================================
      // GOLD SELL
      // ======================================================

      "24kt_sell_gold":
        toNumber(rates["24kt_sell_gold"]),

      "22kt_sell_gold":
        toNumber(rates["22kt_sell_gold"]),

      "18kt_sell_gold":
        toNumber(rates["18kt_sell_gold"]),

      "14kt_sell_gold":
        toNumber(rates["14kt_sell_gold"]),

      "9kt_sell_gold":
        toNumber(rates["9kt_sell_gold"]),

      // ======================================================
      // SILVER SAVE
      // ======================================================

      "pure_save_silver":
        toNumber(rates["pure_save_silver"]),

      "sterling_save_silver":
        toNumber(rates["sterling_save_silver"]),

      // ======================================================
      // SILVER SELL
      // ======================================================

      "pure_sell_silver":
        toNumber(rates["pure_sell_silver"]),

      "sterling_sell_silver":
        toNumber(rates["sterling_sell_silver"]),
    },

    sources: {
      // ======================================================
      // GOLD
      // ======================================================

      "24kt":
        sources["24kt"] || null,

      "22kt":
        sources["22kt"] || null,

      "18kt":
        sources["18kt"] || null,

      "14kt":
        sources["14kt"] || null,

      "9kt":
        sources["9kt"] || null,

      // ======================================================
      // SILVER
      // ======================================================

      "pure_silver":
        sources["pure_silver"] || null,

      "sterling_silver":
        sources["sterling_silver"] || null,
    },
  };
}

// ============================================================
// FETCH RATES FROM BILLING API
// NO CACHE
// ============================================================

async function fetchMetalRates() {
  const apiKey =
    process.env.ICSPRO_API_KEY;

  if (!apiKey) {
    console.error(
      "[METAL RATES ERROR] ICSPRO_API_KEY is not configured"
    );

    return null;
  }

  try {
    // ========================================================
    // CALL BILLING API
    // ========================================================

    const response = await fetch(
      RATE_URL,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify({
          apiKey,
        }),
      }
    );

    // ========================================================
    // CHECK HTTP STATUS
    // ========================================================

    if (!response.ok) {
      throw new Error(
        `Billing API HTTP ${response.status}`
      );
    }

    // ========================================================
    // READ BILLING RESPONSE
    // ========================================================

    const result =
      await response.json();

    console.log(
      "[BILLING API] Response:",
      JSON.stringify(
        result,
        null,
        2
      )
    );

    // ========================================================
    // VALIDATE
    // ========================================================

    if (
      !result ||
      result.success !== true ||
      !result.rates ||
      !result.sources
    ) {
      throw new Error(
        "Invalid Billing API response"
      );
    }

    // ========================================================
    // KEEP SAME STRUCTURE
    // ========================================================

    const normalized =
      normalizeBillingResponse(
        result
      );

    console.log(
      "[METAL RATES] Final Response:",
      JSON.stringify(
        normalized,
        null,
        2
      )
    );

    return normalized;
  } catch (error) {
    console.error(
      "[METAL RATES ERROR]",
      error
    );

    return null;
  }
}

// ============================================================
// GET METAL RATES
// ALWAYS FETCH FROM BILLING API
// NO CACHE
// ============================================================

async function getMetalRates() {
  const rates =
    await fetchMetalRates();

  if (
    rates &&
    rates.success === true
  ) {
    return rates;
  }

  return getDefaultRates();
}

// ============================================================
// GET /metal-rates
// ============================================================

router.get(
  "/metal-rates",
  async (req, res) => {
    try {
      // ======================================================
      // ALWAYS GET LATEST BILLING RATE
      // ======================================================

      const latest =
        await getMetalRates();

      console.log("latest", latest);


      // ======================================================
      // SUCCESS
      // ======================================================

      if (
        latest &&
        latest.success === true
      ) {
        return res.status(200).json(
          latest
        );
      }

      // ======================================================
      // BILLING API FAILED
      // ======================================================

      return res.status(500).json(
        getDefaultRates()
      );
    } catch (error) {
      console.error(
        "[METAL RATES ERROR]",
        error
      );

      return res.status(500).json(
        getDefaultRates()
      );
    }
  }
);

// ============================================================
// EXPORT HELPERS
// ============================================================

router.getMetalRates =
  getMetalRates;

router.fetchMetalRates =
  fetchMetalRates;

// ============================================================
// EXPORT ROUTER
// ============================================================

module.exports = router;