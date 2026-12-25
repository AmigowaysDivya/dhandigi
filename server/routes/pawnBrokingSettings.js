const express = require("express");
const prisma = require("../prisma.js");
// const { requireAppUserAuth } = require("../middleware/mobappAuth");

const router = express.Router();

// ==========================================================
// ASSUMPTION: purityId / purityValue columns are added to the
// amigoPawnBrokingSettings model, prefixed per type to match
// the existing convention (digitalGoldRate, digitalGoldLoan, etc).
// Add these to schema.prisma and migrate before this will work:
//
//   digitalGoldPurityId       Int?
//   digitalGoldPurityValue    String?
//   digitalSilverPurityId     Int?
//   digitalSilverPurityValue  String?
//   physicalGoldPurityId      Int?
//   physicalGoldPurityValue   String?
//   physicalSilverPurityId    Int?
//   physicalSilverPurityValue String?
// ==========================================================

const FIELD_MAP = {
  digital_gold: {
    rate: "digitalGoldRate",
    loan: "digitalGoldMinimumLoanAmount",
    security: "securityLockDigitalGoldWeight",
    month: "digitalGoldForceCloseMinimumMonth",
    close: "digitalGoldForceCloseCharges",
    interest: "digitalGoldMonthlyInterestRates",
    charges: "digitalGoldOtherCharges",
    purityId: "digitalGoldPurityId",
    purityValue: "digitalGoldPurityValue",
  },

  digital_silver: {
    rate: "digitalSilverRate",
    loan: "digitalSilverMinimumLoanAmount",
    security: "securityLockDigitalSilverWeight",
    month: "digitalSilverForceCloseMinimumMonth",
    close: "digitalSilverForceCloseCharges",
    interest: "digitalSilverMonthlyInterestRates",
    charges: "digitalSilverOtherCharges",
    purityId: "digitalSilverPurityId",
    purityValue: "digitalSilverPurityValue",
  },

  physical_gold: {
    rate: "physicalGoldRate",
    loan: "physicalGoldMinimumLoanAmount",
    month: "physicalGoldForceCloseMinimumMonth",
    close: "physicalGoldForceCloseCharges",
    interest: "physicalGoldMonthlyInterestRates",
    charges: "physicalGoldOtherCharges",
    purityId: "physicalGoldPurityId",
    purityValue: "physicalGoldPurityValue",
  },

  physical_silver: {
    rate: "physicalSilverRate",
    loan: "physicalSilverMinimumLoanAmount",
    month: "physicalSilverForceCloseMinimumMonth",
    close: "physicalSilverForceCloseCharges",
    interest: "physicalSilverMonthlyInterestRates",
    charges: "physicalSilverOtherCharges",
    purityId: "physicalSilverPurityId",
    purityValue: "physicalSilverPurityValue",
  },
};

const TYPES = Object.keys(FIELD_MAP);

const parseJson = (value, fallback = []) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

router.post("/pawn-broking-settings", async (req, res) => {
  try {
    const { type, purityId, ...body } = req.body;

    const pawnType = String(type || "").toLowerCase();

    // ========================================================
    // VALIDATE TYPE
    // ========================================================

    if (!TYPES.includes(pawnType)) {
      return res.status(200).json({
        status: true,
        success: false,
        maintenance: false,
      });
    }

    const f = FIELD_MAP[pawnType];

    // ========================================================
    // CHECK WHETHER THIS IS SAVE OR FETCH
    // A fetch may still carry purityId (to filter), so we key
    // off a save-only field (ratePerGm) rather than body length.
    // ========================================================

    const isSave = body.ratePerGm !== undefined;

    // ========================================================
    // SAVE
    // Every save creates a NEW database row, scoped to a
    // specific type + purity combination.
    // ========================================================
if (isSave) {
  const purityIdNum =
    purityId !== undefined && purityId !== null && purityId !== ""
      ? Number(purityId)
      : null;

  const saveData = {
    [f.rate]: String(body.ratePerGm ?? ""),
    [f.loan]: String(body.minimumLoanAmount ?? ""),
    [f.month]: String(body.minEligibilityMonthForForceClosure ?? ""),
    [f.close]: String(body.forceCloseCharges ?? ""),
    [f.purityId]: purityIdNum,
    [f.purityValue]: String(body.purityValue ?? ""),

    [f.interest]: JSON.stringify([
      {
        interval: body.interestRate?.interval || "monthly",
        monthsMaximum: Number(body.interestRate?.monthsMaximum) || 0,
        interestRatePercent:
          Number(body.interestRate?.interestRatePercent) || 0,
      },
    ]),

    [f.charges]: JSON.stringify(
      Array.isArray(body.otherCharges)
        ? body.otherCharges.map((x) => ({
            name: String(x.name || "").trim(),
            amount: Number(x.amount) || 0,
          }))
        : []
    ),
  };

  // Digital Gold / Digital Silver only
  if (f.security) {
    saveData[f.security] = String(body.securityLockWeight ?? "");
  }

  // Same type + same purity already saved? Then update it.
  const existing = await prisma.amigoPawnBrokingSettings.findFirst({
    where: {
      [f.rate]: { not: null },
      [f.purityId]: purityIdNum,
    },
    orderBy: { id: "desc" },
  });

  if (existing) {
    await prisma.amigoPawnBrokingSettings.update({
      where: { id: existing.id },
      data: saveData,
    });
  } else {
    await prisma.amigoPawnBrokingSettings.create({ data: saveData });
  }
}

    // ========================================================
    // FETCH RECORDS FOR ONLY SELECTED TYPE (+ PURITY IF GIVEN)
    // ========================================================

    const where = {
      [f.rate]: {
        not: null,
      },
    };

    if (purityId !== undefined && purityId !== null && purityId !== "") {
      where[f.purityId] = Number(purityId);
    }

    const settings =
      await prisma.amigoPawnBrokingSettings.findMany({
        where,
        orderBy: {
          id: "desc",
        },
      });

    // ========================================================
    // FORMAT RESPONSE
    // ========================================================

    const data = settings.map((item) => {
      const result = {
        id: item.id,
        type: pawnType,

        purityId: item[f.purityId],
        purityValue: item[f.purityValue],

        ratePerGm: item[f.rate],

        minimumLoanAmount: item[f.loan],

        minEligibilityMonthForForceClosure:
          item[f.month],

        forceCloseCharges: item[f.close],

interestRate: (() => {
  const list = parseJson(item[f.interest]);
  const ir = Array.isArray(list) ? list[0] : list;
  return {
    interval: ir?.interval ?? "monthly",
    monthsMaximum: ir?.monthsMaximum ?? "",
    interestRatePercent: ir?.interestRatePercent ?? "",
  };
})(),
        otherCharges: parseJson(
          item[f.charges]
        ),
      };

      if (f.security) {
        result.securityLockWeight =
          item[f.security];
      }

      return result;
    });

    // ========================================================
    // RESPONSE
    // A save always succeeds once the write above completes.
    // A pure fetch only succeeds if a matching row was actually
    // found, so switching to an unsaved type + purity combo
    // doesn't falsely report success with empty data.
    // ========================================================

    const isSuccess = isSave ? true : data.length > 0;

    return res.status(200).json({
      status: true,
      success: isSuccess,

      message: isSave
        ? "Pawn broking settings saved successfully"
        : isSuccess
          ? "Pawn broking settings fetched successfully"
          : "No settings found for this type and purity",

      data,

      maintenance: false,
    });
  } catch (err) {
    console.error(
      "Pawn broking settings error:",
      err
    );

    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});

module.exports = router;