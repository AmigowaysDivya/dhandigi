const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// Helpers
function normalizeEnable(value) {
  const upper = String(value).toUpperCase();

  if (
    value === true ||
    value === 1 ||
    upper === "1" ||
    upper === "TRUE" ||
    upper === "YES"
  ) {
    return "YES";
  }

  if (
    value === false ||
    value === 0 ||
    upper === "0" ||
    upper === "FALSE" ||
    upper === "NO"
  ) {
    return "NO";
  }

  return null;
}

function normalizeInterval(value) {
  const upper = String(value || "").toUpperCase();

  if (upper === "WEEKLY" || upper === "DAILY" || upper === "MONTHLY") {
    return upper;
  }

  return null;
}

function normalizeBonusType(value) {
  const upper = String(value || "").toUpperCase();

  if (upper === "SIMPLE" || upper === "COMPOUND") {
    return upper;
  }

  return null;
}

// Validates and normalizes an array of compound entries.
// Computes totalDays (inclusive of both endpoints) for each entry
// so it is persisted in the DB, not just calculated on the frontend.
// Returns null if the array (or any entry within it) is invalid.
function normalizeCompoundEntries(value) {
  if (!Array.isArray(value)) return null;

  const entries = [];

  for (const entry of value) {
    if (
      !entry ||
      !entry.fromDate ||
      !entry.toDate ||
      entry.percentage === undefined ||
      entry.percentage === null ||
      entry.percentage === ""
    ) {
      return null;
    }

    const fromDate = new Date(entry.fromDate);
    const toDate = new Date(entry.toDate);
    const percentageNum = Number(entry.percentage);

    if (
      Number.isNaN(fromDate.getTime()) ||
      Number.isNaN(toDate.getTime()) ||
      toDate < fromDate ||
      Number.isNaN(percentageNum)
    ) {
      return null;
    }

    const diffMs = toDate.getTime() - fromDate.getTime();
    const totalDays = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1; // inclusive

    entries.push({
      fromDate: entry.fromDate,
      toDate: entry.toDate,
      totalDays,
      percentage: percentageNum,
    });
  }

  return entries;
}

router.post("/get-bonus-settings", requireAdminAuth, async (req, res) => {
  try {
    const data = await prisma.amigoBonusSettings.findUnique({
      where: { id: 1 },
    });

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.post("/save-bonus-settings", requireAdminAuth, async (req, res) => {
  try {
    const { enabled, interval, bonus, bonusType, compound } = req.body;

    let normalizedEnabled;
    if (enabled !== undefined) {
      normalizedEnabled = normalizeEnable(enabled);

      if (normalizedEnabled === null) {
        return res.status(400).json({
          success: false,
          message: "enabled must be either 'YES' or 'NO'",
        });
      }
    }

    let normalizedInterval;
    if (interval !== undefined) {
      normalizedInterval = normalizeInterval(interval);

      if (normalizedInterval === null) {
        return res.status(400).json({
          success: false,
          message: "interval must be 'DAILY', 'WEEKLY' or 'MONTHLY'",
        });
      }
    }

    let normalizedBonusType;
    if (bonusType !== undefined) {
      normalizedBonusType = normalizeBonusType(bonusType);

      if (normalizedBonusType === null) {
        return res.status(400).json({
          success: false,
          message: "bonusType must be either 'SIMPLE' or 'COMPOUND'",
        });
      }
    }

    let normalizedCompound;
    if (compound !== undefined) {
      normalizedCompound = normalizeCompoundEntries(compound);

      if (normalizedCompound === null) {
        return res.status(400).json({
          success: false,
          message:
            "Each compound entry requires a valid fromDate, toDate (on or after fromDate), and percentage",
        });
      }
    }

    const updateData = {
      ...(normalizedEnabled !== undefined && {
        enabled: normalizedEnabled,
      }),
      ...(normalizedInterval !== undefined && {
        interval: normalizedInterval,
      }),
      ...(bonus !== undefined && {
        bonus: bonus === null || bonus === "" ? null : String(bonus),
      }),
      ...(normalizedBonusType !== undefined && {
        bonusType: normalizedBonusType,
      }),
      ...(normalizedCompound !== undefined && {
        compound: normalizedCompound,
      }),
    };

    const settings = await prisma.amigoBonusSettings.upsert({
      where: { id: 1 },

      update: updateData,

      create: {
        id: 1,
        enabled: normalizedEnabled ?? "NO",
        interval: normalizedInterval ?? "DAILY",
        bonus:
          bonus !== undefined && bonus !== null && bonus !== ""
            ? String(bonus)
            : null,
        bonusType: normalizedBonusType ?? "SIMPLE",
        compound: normalizedCompound ?? [],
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
});

module.exports = router;