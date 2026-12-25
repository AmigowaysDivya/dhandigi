// utils/interestCron.js

const prisma                                      = require("../prisma");
const router                                      = require("express").Router();
const { checkInterval, getPeriodRate, getPeriodStart } = require("../utils/interestConfig");

// ─────────────────────────────────────────────
// Core Processor
// ─────────────────────────────────────────────

async function processInterest(forceRun = false) {
  const now     = new Date();
  const results = [];

  const settings = await prisma.digiInterestSetting.findMany({
    where: { enabled: true },
  });

  if (!settings || settings.length === 0) {
    console.log("[Interest] No enabled settings. Skipping.");
    return { skipped: true, reason: "No enabled interest settings." };
  }

  for (const setting of settings) {
    const {
      id:             settingId,
      interestType,
      ratePercent,
      interval,
      totalPercent,
      fromDate,
      toDate,
      customInterval,
      metalType,
    } = setting;

    const activeInterval = interval || customInterval;

    if (!forceRun && !checkInterval(activeInterval, now)) {
      console.log(`[Interest] Setting ${settingId} not due today (${activeInterval}). Skipping.`);
      results.push({ settingId, skipped: true, reason: `Not due (${activeInterval})` });
      continue;
    }

    if (interestType === "customize") {
      if (fromDate && now < new Date(fromDate)) {
        results.push({ settingId, skipped: true, reason: "Not started yet" });
        continue;
      }
      if (toDate && now > new Date(toDate)) {
        results.push({ settingId, skipped: true, reason: "Duration ended" });
        continue;
      }
    }

    const userList = await prisma.digiWalletTransaction.findMany({
      where: {
        metalType,
        txnType:    "wallet_amount",
        creditType: "credit",
        status:     "success",
      },
      distinct: ["userId"],
      select:   { userId: true },
    });

    if (!userList.length) {
      results.push({ settingId, skipped: true, reason: `No users for ${metalType}` });
      continue;
    }

    let totalInterestAdded = 0;
    let usersProcessed     = 0;
    const userResults      = [];

    for (const { userId } of userList) {
      try {
        const lastTxn = await prisma.digiWalletTransaction.findFirst({
          where:   { userId, metalType },
          orderBy: { createdAt: "desc" },
          select:  { balanceAfter: true, interestBaseAfter: true },
        });

        if (!lastTxn) continue;

        const interestBase   = Number(lastTxn.interestBaseAfter || 0);
        const currentBalance = Number(lastTxn.balanceAfter      || 0);

        if (interestBase <= 0) continue;

        let interestAmount = 0;

        if (interestType === "simple") {
          interestAmount = parseFloat(
            (interestBase * (Number(ratePercent) / 100)).toFixed(4)
          );
        } else {
          const periodRate = getPeriodRate(
            Number(totalPercent), fromDate, toDate, customInterval
          );
          interestAmount = parseFloat(
            (interestBase * (periodRate / 100)).toFixed(4)
          );
        }

        if (interestAmount <= 0) continue;

        const newBalance      = parseFloat((currentBalance + interestAmount).toFixed(4));
        const newInterestBase = parseFloat((interestBase   + interestAmount).toFixed(4));

        await prisma.digiWalletTransaction.create({
          data: {
            userId,
            metalType,
            txnType:              "interest",
            creditType:           "credit",
            status:               "success",
            amount:               interestAmount,
            goldGrams:            0,
            balanceAfter:         newBalance,
            interestBaseAfter:    newInterestBase,
            refInterestSettingId: settingId,
            interestType:         interestType === "simple" ? "simple" : "compound",
            interestRate:         interestType === "simple" ? ratePercent : null,
            interestBase:         interestBase,
            interestPeriodStart:  getPeriodStart(activeInterval, now),
            interestPeriodEnd:    now,
            notes: `Interest | base:${interestBase} | amount:${interestAmount} | type:${interestType}`,
          },
        });

        userResults.push({ userId, interestBase, interestAmount, newBalance, newInterestBase });
        totalInterestAdded += interestAmount;
        usersProcessed++;

      } catch (userErr) {
        console.error(`[Interest] Error userId ${userId}:`, userErr.message);
        userResults.push({ userId, error: userErr.message });
      }
    }

    await prisma.digiInterestAccrualLog.create({
      data: {
        interestSettingId:  settingId,
        interestType:       interestType === "simple" ? "simple" : "compound",
        interval:           activeInterval || "daily",
        rateUsed:           Number(ratePercent || totalPercent || 0),
        usersProcessed,
        totalInterestAdded,
        periodStart:        getPeriodStart(activeInterval, now),
        periodEnd:          now,
        status:             "success",
      },
    });

    console.log(`[Interest] Setting ${settingId} done — users:${usersProcessed}, total:${totalInterestAdded}`);
    results.push({ settingId, metalType, interestType, activeInterval, usersProcessed, totalInterestAdded, userResults });
  }

  return { success: true, results };
}
// ─────────────────────────────────────────────
// Bonus Processor
// ─────────────────────────────────────────────

async function processBonus() {
  const now = new Date();

  // 1. fetch bonus settings
  const setting = await prisma.amigoBonusSettings.findUnique({
    where: { id: 1 },
  });

  if (!setting || setting.enabled !== "YES") {
    console.log("[Bonus] Not enabled. Skipping.");
    return { skipped: true, reason: "Bonus not enabled." };
  }

  const { bonus, interval, bonusType, compound } = setting;

  // 2. check interval
  if (!checkInterval(interval, now)) {
    console.log(`[Bonus] Not due today (${interval}). Skipping.`);
    return { skipped: true, reason: `Not due (${interval})` };
  }

  // 3. get distinct users
  const userList = await prisma.digiWalletTransaction.findMany({
    where: {
      txnType:    "wallet_amount",
      creditType: "credit",
      status:     "success",
    },
    distinct: ["userId"],
    select:   { userId: true, metalType: true },
  });

  if (!userList.length) {
    console.log("[Bonus] No users found. Skipping.");
    return { skipped: true, reason: "No users found." };
  }

  let totalBonusAdded = 0;
  let usersProcessed  = 0;
  const userResults   = [];

  // 4. per user calculate + insert
  for (const { userId, metalType } of userList) {
    try {
      const lastTxn = await prisma.digiWalletTransaction.findFirst({
        where:   { userId, metalType },
        orderBy: { createdAt: "desc" },
        select:  { balanceAfter: true, interestBaseAfter: true },
      });

      if (!lastTxn) continue;

      const currentBalance = Number(lastTxn.balanceAfter || 0);
      if (currentBalance <= 0) continue;

      let bonusAmount = 0;

      if (bonusType === "SIMPLE") {
        bonusAmount = parseFloat(
          (currentBalance * (Number(bonus) / 100)).toFixed(4)
        );
      } else if (bonusType === "COMPOUND") {
        const entries     = Array.isArray(compound) ? compound : [];
        const activeEntry = entries.find((e) => {
          const from = new Date(e.fromDate);
          const to   = new Date(e.toDate);
          return now >= from && now <= to;
        });

        if (!activeEntry) {
          userResults.push({ userId, metalType, skipped: true, reason: "No active compound entry" });
          continue;
        }

        bonusAmount = parseFloat(
          (currentBalance * (Number(activeEntry.percentage) / 100)).toFixed(4)
        );
      }

      if (bonusAmount <= 0) continue;

      await insertBonusPayment({
        userId,
        metalType,
        bonusAmount,
        txnType: "bonus",
        notes:   `Bonus | balance:${currentBalance} | amount:${bonusAmount} | rate:${bonus}% | type:${bonusType}`,
      });

      userResults.push({ userId, metalType, currentBalance, bonusAmount });
      totalBonusAdded += bonusAmount;
      usersProcessed++;

    } catch (userErr) {
      console.error(`[Bonus] Error userId ${userId}:`, userErr.message);
      userResults.push({ userId, error: userErr.message });
    }
  }

  console.log(`[Bonus] Done — users:${usersProcessed}, total:${totalBonusAdded}`);
  return { success: true, usersProcessed, totalBonusAdded, userResults };
}
// ─────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────

router.post("/admin-run-interest", async (req, res) => {
  try {
    const forceRun = req.body?.force === true;
    const result   = await processInterest(forceRun);
    return res.status(200).json({
      text:    "Success",
      message: forceRun ? "Interest processed (forced)" : "Interest processed (interval-checked)",
      data:    result,
    });
  } catch (err) {
    console.error("admin-run-interest error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-interest-logs", async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.body;
    const skip = (Number(page) - 1) * Number(limit);

    const [logs, total] = await Promise.all([
      prisma.digiInterestAccrualLog.findMany({
        skip,
        take:    Number(limit),
        orderBy: { runAt: "desc" },
        include: {
          setting: {
            select: { metalType: true, interestType: true, ratePercent: true, totalPercent: true },
          },
        },
      }),
      prisma.digiInterestAccrualLog.count(),
    ]);

    return res.status(200).json({
      text:    "Success",
      message: "Interest logs fetched",
      data: {
        logs: logs.map((l) => ({
          id:              String(l.id),
          setting_id:      String(l.interestSettingId),
          metal_type:      l.setting?.metalType || "",
          interest_type:   l.interestType,
          interval:        l.interval,
          rate_used:       String(l.rateUsed),
          users_processed: l.usersProcessed,
          total_interest:  String(l.totalInterestAdded),
          period_start:    l.periodStart,
          period_end:      l.periodEnd,
          status:          l.status,
          error_info:      l.errorInfo || "",
          run_at:          l.runAt,
        })),
        pagination: {
          total,
          page:  Number(page),
          limit: Number(limit),
          pages: Math.ceil(total / Number(limit)),
        },
      },
    });
  } catch (err) {
    console.error("admin-interest-logs error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin-user-interest-transactions", async (req, res) => {
  try {
    const { user_id, metalType } = req.body;
    if (!user_id) return res.status(400).json({ text: "Error", message: "user_id required" });

    const txns = await prisma.digiWalletTransaction.findMany({
      where: {
        userId:  Number(user_id),
        txnType: "interest",
        ...(metalType && { metalType }),
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      text:    "Success",
      message: "User interest transactions fetched",
      data: txns.map((t) => ({
        id:                  String(t.id),
        metal_type:          t.metalType,
        interest_type:       t.interestType        || "",
        interest_rate:       String(t.interestRate  || ""),
        interest_base:       String(t.interestBase  || ""),
        amount:              String(t.amount),
        balance_after:       String(t.balanceAfter),
        interest_base_after: String(t.interestBaseAfter),
        period_start:        t.interestPeriodStart  || "",
        period_end:          t.interestPeriodEnd    || "",
        notes:               t.notes               || "",
        created_at:          t.createdAt,
      })),
    });
  } catch (err) {
    console.error("admin-user-interest-transactions error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// ─────────────────────────────────────────────
// Payment + Bonus Helpers
// ─────────────────────────────────────────────

async function insertWalletPayment({
  userId, metalType, paymentAmount,
  goldGrams, goldRate, orderType,
  refOrderId, transactionId,
}) {
  const interestEnabled = await prisma.digiInterestSetting.findFirst({
    where: { enabled: true, metalType },
  });

  const lastTxn = await prisma.digiWalletTransaction.findFirst({
    where:   { userId, metalType },
    orderBy: { createdAt: "desc" },
    select:  { balanceAfter: true, interestBaseAfter: true },
  });

  const prevBalance      = Number(lastTxn?.balanceAfter      || 0);
  const prevInterestBase = Number(lastTxn?.interestBaseAfter || 0);
  const newBalance       = parseFloat((prevBalance + paymentAmount).toFixed(4));
  const newInterestBase  = interestEnabled
    ? parseFloat((prevInterestBase + paymentAmount).toFixed(4))
    : prevInterestBase;

  return prisma.digiWalletTransaction.create({
    data: {
      userId, metalType, transactionId,
      txnType:           "wallet_amount",
      creditType:        "credit",
      status:            "success",
      amount:            paymentAmount,
      goldGrams:         goldGrams  || 0,
      goldRate:          goldRate   || null,
      orderType:         orderType  || null,
      refOrderId:        refOrderId || null,
      balanceAfter:      newBalance,
      interestBaseAfter: newInterestBase,
    },
  });
}

async function insertBonusPayment({
  userId, metalType, bonusAmount, txnType, notes,
}) {
  const lastTxn = await prisma.digiWalletTransaction.findFirst({
    where:   { userId, metalType },
    orderBy: { createdAt: "desc" },
    select:  { balanceAfter: true, interestBaseAfter: true },
  });

  const prevBalance      = Number(lastTxn?.balanceAfter      || 0);
  const prevInterestBase = Number(lastTxn?.interestBaseAfter || 0);
  const newBalance       = parseFloat((prevBalance + bonusAmount).toFixed(4));

  return prisma.digiWalletTransaction.create({
    data: {
      userId, metalType, txnType,
      creditType:        "credit",
      status:            "success",
      amount:            bonusAmount,
      goldGrams:         0,
      balanceAfter:      newBalance,
      interestBaseAfter: prevInterestBase, // ✅ bonus never added to base
      notes,
    },
  });
}

// export router as default for auto-loading
module.exports = router;

// named exports for use in other files
module.exports.processInterest    = processInterest;
module.exports.insertWalletPayment = insertWalletPayment;
module.exports.insertBonusPayment  = insertBonusPayment;
module.exports.processBonus        = processBonus;  