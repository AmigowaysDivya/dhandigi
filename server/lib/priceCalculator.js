const PURITY_FACTORS = {
  "24K": 1,
  "22K": 0.916,
  "18K": 0.75,
  "14K": 0.583,
  "916": 0.916,
};

function normalizePurityKey(purity) {
  if (!purity && purity !== 0) return null;

  const raw = String(purity).trim().toUpperCase();
  if (!raw) return null;

  if (raw.includes("24")) return "24K";
  if (raw.includes("22")) return "22K";
  if (raw.includes("18")) return "18K";
  if (raw.includes("14")) return "14K";
  if (raw === "916") return "916";

  return raw;
}

function normalizeMetalType(metalType) {
  const raw = cleanString(metalType).toLowerCase();

  if (raw === "gold") return "gold";
  if (raw === "silver") return "silver";

  return raw;
}

function cleanString(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function resolveRate({
  normalizedRates,
  metalType,
  purity,
}) {
  if (!normalizedRates || !metalType || !purity) {
    return {
      error: "Rate lookup requires metal type and purity",
    };
  }

  const normalizedMetalType =
    normalizeMetalType(metalType);

  const normalizedPurity =
    normalizePurityKey(purity);

  if (!normalizedPurity) {
    return {
      error: "Purity could not be resolved",
    };
  }

  // ============================================================
  // IMPORTANT
  // getMetalRates() returns:
  //
  // normalizedRates.rates = {
  //   "24kt_sell_gold": ...,
  //   "22kt_sell_gold": ...,
  //   "18kt_sell_gold": ...,
  //   "14kt_sell_gold": ...,
  //   "9kt_sell_gold": ...,
  //   "pure_sell_silver": ...,
  //   "sterling_sell_silver": ...
  // }
  // ============================================================

  const rates = normalizedRates.rates || {};

  let rateKey = null;

  // ============================================================
  // GOLD
  // ============================================================

  if (normalizedMetalType === "gold") {
    switch (normalizedPurity) {
      case "24K":
        rateKey = "24kt_sell_gold";
        break;

      case "22K":
        rateKey = "22kt_sell_gold";
        break;

      case "18K":
        rateKey = "18kt_sell_gold";
        break;

      case "14K":
        rateKey = "14kt_sell_gold";
        break;

      case "9K":
        rateKey = "9kt_sell_gold";
        break;

      default:
        return {
          error: `Rate unavailable for gold purity ${purity}`,
        };
    }
  }

  // ============================================================
  // SILVER
  // ============================================================

  else if (normalizedMetalType === "silver") {
    const silverPurity =
      String(normalizedPurity)
        .trim()
        .toLowerCase();

    if (
      silverPurity === "pure" ||
      silverPurity === "999" ||
      silverPurity === "999.0" ||
      silverPurity === "999.9"
    ) {
      rateKey = "pure_sell_silver";
    } else if (
      silverPurity === "sterling" ||
      silverPurity === "925"
    ) {
      rateKey = "sterling_sell_silver";
    } else {
      return {
        error: `Rate unavailable for silver purity ${purity}`,
      };
    }
  }

  // ============================================================
  // UNKNOWN METAL
  // ============================================================

  else {
    return {
      error: `No rate available for metal type: ${String(
        metalType
      ).toUpperCase()}`,
    };
  }

  // ============================================================
  // GET RATE
  // ============================================================

  const ratePerGram =
    Number(rates[rateKey]);

  if (
    !Number.isFinite(ratePerGram) ||
    ratePerGram <= 0
  ) {
    return {
      error: `No rate available for ${rateKey}`,
    };
  }

  // ============================================================
  // RETURN
  // ============================================================

  return {
    ratePerGram,
    rateKey,
  };
}

function calculatePrice({
  weight,
  metalType,
  purity,
  makingCharges,
  makingChargeType,
  gstPercent,
  normalizedRates,
}) {
  const parsedWeight = toNumber(weight);
  const parsedMakingCharges = toNumber(makingCharges);
  const parsedGstPercent = toNumber(gstPercent, 3);

  if (!parsedWeight || parsedWeight <= 0) {
    return {
      error: "Weight must be greater than 0",
    };
  }

  const resolvedRate = resolveRate({
    normalizedRates,
    metalType,
    purity,
  });

  if (resolvedRate.error) {
    return {
      error: resolvedRate.error,
    };
  }

  const ratePerGram = Number(resolvedRate.ratePerGram);

  if (!ratePerGram || ratePerGram <= 0) {
    return {
      error: "Rate per gram could not be resolved",
    };
  }

  const metalValue = parsedWeight * ratePerGram;
  let makingChargesValue = parsedMakingCharges;

  if (cleanString(makingChargeType).toLowerCase() === "percentage") {
    makingChargesValue = (metalValue * parsedMakingCharges) / 100;
  }

  const subtotal = metalValue + makingChargesValue;
  const gst = (subtotal * parsedGstPercent) / 100;
  const total = subtotal + gst;

  return {
    ratePerGram,
    metalValue,
    makingCharges: makingChargesValue,
    gst,
    total,
  };
}

module.exports = {
  PURITY_FACTORS,
  resolveRate,
  calculatePrice,
};
