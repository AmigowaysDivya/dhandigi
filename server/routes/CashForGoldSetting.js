const express = require("express");
const prisma = require("../prisma.js");
// const { requireAppUserAuth } = require("../middleware/mobappAuth");

const router = express.Router();

const FIELD_MAP = {
  digital_gold: {
    rate: "digitalGoldRate",
    loan: "digitalGoldMinimumLoanAmount",
    security: "securityLockDigitalGoldWeight",
    month: "digitalGoldForceCloseMinimumMonth",
    close: "digitalGoldForceCloseCharges",
    interest: "digitalGoldMonthlyInterestRates",
    charges: "digitalGoldOtherCharges",
  },

  digital_silver: {
    rate: "digitalSilverRate",
    loan: "digitalSilverMinimumLoanAmount",
    security: "securityLockDigitalSilverWeight",
    month: "digitalSilverForceCloseMinimumMonth",
    close: "digitalSilverForceCloseCharges",
    interest: "digitalSilverMonthlyInterestRates",
    charges: "digitalSilverOtherCharges",
  },

  physical_gold: {
    rate: "physicalGoldRate",
    loan: "physicalGoldMinimumLoanAmount",
    month: "physicalGoldForceCloseMinimumMonth",
    close: "physicalGoldForceCloseCharges",
    interest: "physicalGoldMonthlyInterestRates",
    charges: "physicalGoldOtherCharges",
  },

  physical_silver: {
    rate: "physicalSilverRate",
    loan: "physicalSilverMinimumLoanAmount",
    month: "physicalSilverForceCloseMinimumMonth",
    close: "physicalSilverForceCloseCharges",
    interest: "physicalSilverMonthlyInterestRates",
    charges: "physicalSilverOtherCharges",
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

router.post("/cash-for-gold-settings", async (req, res) => {
  try {
    const { type, ...body } = req.body;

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
    // ========================================================

    const isSave = Object.keys(body).length > 0;

    // ========================================================
    // SAVE
    // Every save creates a NEW database row
    // ========================================================

    if (isSave) {
      const createData = {
        [f.rate]: String(body.ratePerGm ?? ""),
        [f.loan]: String(body.minimumLoanAmount ?? ""),

        [f.month]: String(
          body.minEligibilityMonthForForceClosure ?? ""
        ),

        [f.close]: String(body.forceCloseCharges ?? ""),

        [f.interest]: JSON.stringify([
          {
            interval:
              body.interestRate?.interval || "monthly",

            monthsMaximum:
              Number(body.interestRate?.monthsMaximum) || 0,

            interestRatePercent:
              Number(
                body.interestRate?.interestRatePercent
              ) || 0,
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
        createData[f.security] = String(
          body.securityLockWeight ?? ""
        );
      }

      console.log("CREATE DATA:", createData);

      await prisma.amigoPawnBrokingSettings.create({
        data: createData,
      });
    }

    // ========================================================
    // FETCH RECORDS FOR ONLY SELECTED TYPE
    // ========================================================

    const settings =
      await prisma.amigoPawnBrokingSettings.findMany({
        where: {
          [f.rate]: {
            not: null,
          },
        },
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

        ratePerGm: item[f.rate],

        minimumLoanAmount: item[f.loan],

        minEligibilityMonthForForceClosure:
          item[f.month],

        forceCloseCharges: item[f.close],

        interestRate: parseJson(
          item[f.interest]
        ),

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
    // ========================================================

    return res.status(200).json({
      status: true,
      success: true,

      message: isSave
        ? "Pawn broking settings saved successfully"
        : "Pawn broking settings fetched successfully",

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