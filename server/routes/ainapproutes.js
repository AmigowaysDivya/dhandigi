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

const floor2 = (n) => Math.floor(Number(n || 0) * 100 + 1e-6) / 100;
const floor4 = (n) => Math.floor(Number(n || 0) * 10000 + 1e-6) / 10000;

const getRedeemLimits = async (metal) => {
  const s = await prisma.amigoRedeemSettings.findFirst({ orderBy: { id: "asc" } });
  const isSilver = metal === "silver";
  return {
    min: Number(isSilver ? s?.minimumSellSilverAmount : s?.minimumSellGoldAmount) || 0,
    max: Number(isSilver ? s?.maximumSellSilverAmount : s?.maximumSellGoldAmount) || 0, // 0 = no limit
  };
};

router.post("/app-redeem-to-cash-wallet", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      type,        // "gold" or "silver"
      amount = "", // cash amount OR
      gold = "",   // grams
      device_diagnostics_info = {},
    } = req.body;

    const metal_type = String(type || "").toLowerCase();
    const metal_type_db = metal_type.toUpperCase();

    if (!user_id || !metal_type || !["gold", "silver"].includes(metal_type)) {
      return res.status(400).json({ text: "Error", message: "user_id and type (gold/silver) are required." });
    }

    const cleanUserId = Number(user_id);

    // ── 1. Fetch user + live rates ─────────────────────────────
    const [user, mcxRates, userSaveOrder] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId } }),
      getMcxRates(),
      prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: metal_type === "silver" ? { in: ["silver", "SILVER"] } : { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
    ]);

    if (!user) {
      return res.status(404).json({ text: "Error", message: "User not found." });
    }

    // ── 2. Pick live rate ──────────────────────────────────────
    const userCarat = userSaveOrder?.caratType || "24K";
    const liveRate = metal_type === "silver"
      ? mcxRates.silver
      : (mcxRates.gold[userCarat] || mcxRates.gold["24K"]);

    if (!liveRate) {
      return res.status(500).json({ text: "Error", message: "Live rate not available." });
    }

    // ── 3. Compute grams and cash amount ───────────────────────
    const totals = await getWalletTotals(prisma, cleanUserId);
    const totalWalletGrams = totals[metal_type]?.grams ?? 0;

    let redeemGrams = 0;
    let redeemCash = 0;
    const inputIsCash = amount !== "" && Number(amount) > 0;

    if (inputIsCash) {
      redeemGrams = parseFloat((Number(amount) / liveRate).toFixed(4));
      redeemCash = parseFloat(Number(amount).toFixed(2));
    } else if (gold !== "" && Number(gold) > 0) {
      redeemGrams = parseFloat(Number(gold).toFixed(4));
      redeemCash = parseFloat((redeemGrams * liveRate).toFixed(2));
    } else {
      return res.status(200).json({
        text: "Error",
        message: `Enter ${metal_type === "silver" ? "silver" : "gold"} grams or amount.`,
      });
    }

    // ── 4. Balance check ───────────────────────────────────────
    if (redeemGrams > totalWalletGrams) {
      return res.status(200).json({
        text: "Error",
        message: `Insufficient balance. Your wallet has ${totalWalletGrams.toFixed(4)}g`,
      });
    }

    if (redeemGrams <= 0 || redeemCash <= 0) {
      return res.status(200).json({
        text: "Error",
        message: "Invalid amount.",
      });
    }
    const { min: minAmount, max: maxAmount } = await getRedeemLimits(metal_type);

if (minAmount > 0 && redeemCash < minAmount) {
  return res.status(200).json({
    text: "Error",
    message: `Minimum redeem amount is ₹${minAmount}.`,
  });
}
if (maxAmount > 0 && redeemCash > maxAmount) {
  return res.status(200).json({
    text: "Error",
    message: `Maximum redeem amount is ₹${maxAmount}.`,
  });
}

    // ── 5. Do transaction ──────────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      // Row lock
      await tx.amigoUsers.update({
        where: { id: cleanUserId },
        data: metal_type === "silver"
          ? { silverSavings: { increment: 0 } }
          : { goldSavings: { increment: 0 } },
      });

      // Re-check inside transaction
      const lockedTotals = await getWalletTotals(tx, cleanUserId);
      const lockedGrams = lockedTotals[metal_type]?.grams ?? 0;

      if (redeemGrams > lockedGrams) {
        const err = new Error(`Insufficient balance. Your wallet has ${lockedGrams.toFixed(4)}g`);
        err.userFacing = true;
        throw err;
      }

      // Debit from gold/silver wallet
      const debitTxn = await tx.digiWalletTransaction.create({
        data: {
          userId: cleanUserId,
          transactionId: `REDEEM-DEBIT-${Date.now()}-${cleanUserId}`,
          metalType: metal_type_db,
          txnType: "redeem_wallet_amount",      // ✅ normal type so grams are deducted
          creditType: "debit",
          goldGrams: -redeemGrams,
          amount: -redeemCash,
          goldRate: liveRate,
          balanceAfter: lockedGrams - redeemGrams,
          interestBaseAfter: 0,
          orderType: "redeem",
          item: `Redeem ${metal_type_db} to Cash Wallet`,
          status: "success",             // ✅ success so GRAMS_FILTER picks it up
          notes: JSON.stringify({
            action: "redeem_to_cash",
            grams: redeemGrams,
            rate: liveRate,
            cash: redeemCash,
          }),
        },
      });

      // Credit to cash wallet
      const creditTxn = await tx.digiWalletTransaction.create({
        data: {
          userId: cleanUserId,
          transactionId: `REDEEM-CREDIT-${Date.now()}-${cleanUserId}`,
          metalType: metal_type_db,
          txnType: "redeem_to_cash",     // ✅ cash wallet credit
          creditType: "credit",
          goldGrams: 0,
          amount: redeemCash,
          goldRate: liveRate,
          balanceAfter: 0,
          interestBaseAfter: 0,
          orderType: "redeem",
          item: `Cash from ${metal_type_db} Redeem`,
          status: "success",
          notes: JSON.stringify({
            action: "cash_credit",
            grams: redeemGrams,
            rate: liveRate,
            cash: redeemCash,
            ref_txn: debitTxn.id,
          }),
        },
      });

      // Save to redeem cash wallet table
      const redeemRecord = await tx.amigoRedeemCashWallet.create({
        data: {
          userId: cleanUserId,
          metalType: metal_type_db,
          caratType: userCarat,
          grams: redeemGrams,
          liveRate,
          cashAmount: redeemCash,
          status: "transferred",
          debitTxnId: debitTxn.id,
          creditTxnId: creditTxn.id,
        },
      });

      return { redeemRecord, debitTxn, creditTxn };
    });

    // ── 6. Sync denormalized savings ───────────────────────────
    const postTotals = await getWalletTotals(prisma, cleanUserId);
    await prisma.amigoUsers.update({
      where: { id: cleanUserId },
      data: metal_type === "silver"
        ? { silverSavings: postTotals.silver.grams }
        : { goldSavings: postTotals.gold.grams },
    });

    // ── 7. Response ────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: `${redeemGrams}g of ${metal_type_db} redeemed to cash wallet successfully.`,
      data: {
        redeem_id: String(result.redeemRecord.id),
        metal_type: metal_type_db,
        grams: String(redeemGrams),
        live_rate: String(liveRate),
        cash_amount: String(redeemCash),
        status: "transferred",
        total_wallet_gold: postTotals.gold.grams.toFixed(4),
        total_wallet_silver: postTotals.silver.grams.toFixed(4),
      },
    });
  } catch (err) {
    if (err?.userFacing) {
      return res.status(200).json({ text: "Error", message: err.message });
    }
    console.error("app-redeem-to-cash-wallet error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-redeem-to-cash-wallet-info", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, type = "gold", limit = 3 } = req.body;
    const cleanUserId = Number(user_id);
    const metal = String(type || "gold").toLowerCase();

    if (!cleanUserId || !["gold", "silver"].includes(metal)) {
      return res
        .status(400)
        .json({ text: "Error", message: "user_id and type (gold/silver) are required." });
    }

    const take = Math.min(Math.max(parseInt(limit, 10) || 3, 1), 20);
    const metalDb = metal.toUpperCase();
    const metalName = metal.charAt(0).toUpperCase() + metal.slice(1);

    const [user, mcxRates, goldOrder, totals, records, limits] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId }, select: { id: true } }),
      getMcxRates().catch((e) => {
        console.error("MCX rate fetch failed:", e.message);
        return null;
      }),
      prisma.digigoldOrder.findFirst({
        where: {
          userId: cleanUserId,
          metalType: { in: ["gold", "GOLD"] },
          orderType: { in: ["save", "sip"] },
        },
        orderBy: { id: "asc" },
        select: { caratType: true },
      }),
      getWalletTotals(prisma, cleanUserId),
      prisma.amigoRedeemCashWallet.findMany({
        where: { userId: cleanUserId, metalType: metalDb },
        orderBy: { createdAt: "desc" },
        take,
      }),
      getRedeemLimits(metal),
    ]);

    if (!user) {
      return res.status(404).json({ text: "Error", message: "User not found." });
    }

    const { min: minAmount, max: maxAmount } = limits;

    // ── Rates + balances ──────────────────────────────────────
    const goldCarat = goldOrder?.caratType || "24K";
    const metals = {
      gold: {
        grams: Number(totals.gold?.grams ?? 0),
        rate: Number(mcxRates?.gold?.[goldCarat] || mcxRates?.gold?.["24K"] || 0),
        purity: goldCarat,
      },
      silver: {
        grams: Number(totals.silver?.grams ?? 0),
        rate: Number(mcxRates?.silver || 0),
        purity: "999",
      },
    };

    const metalSummary = (m) => {
      const { grams, rate, purity } = metals[m];
      return {
        metal_type: m.toUpperCase(),
        name: m.charAt(0).toUpperCase() + m.slice(1),
        grams: grams.toFixed(4),
        purity,
        label: `${grams.toFixed(4)}gm (${purity})`,
        live_rate: rate.toFixed(2),
        max_amount: floor2(grams * rate).toFixed(2),
        selected: m === metal,
      };
    };

    // With:
const rawGrams = Number(totals[metal]?.grams ?? 0);
const sel = {
  ...metals[metal],
  grams: rawGrams < 0.0001 ? 0 : rawGrams,
};

    console.log("redeem debug", {
  cleanUserId, metal,
  grams: sel.grams, rate: sel.rate,
  totals: JSON.stringify(totals),
});

const dbg = await prisma.digiWalletTransaction.groupBy({
  by: ["metalType", "creditType", "status", "txnType", "orderType"],
  where: { userId: cleanUserId },
  _sum: { goldGrams: true, amount: true },
  _count: true,
});
console.table(dbg);

    // ── 25 / 50 / 75 / 100 % buttons ──────────────────────────
    const percentOptions = [25, 50, 75, 100].map((p) => {
      const grams = floor4((sel.grams * p) / 100);
      const amount = floor2(grams * sel.rate);
      return {
        percent: p,
        label: `${p}%`,
        grams: grams.toFixed(4),
        amount: amount.toFixed(2),
        enabled: amount > 0 && amount >= minAmount && (maxAmount <= 0 || amount <= maxAmount),
      };
    });

    // ── Recent transactions ───────────────────────────────────
    const debitIds = records.map((r) => r.debitTxnId).filter(Boolean);
    const debitTxns = debitIds.length
      ? await prisma.digiWalletTransaction.findMany({
          where: { id: { in: debitIds } },
          select: { id: true, transactionId: true },
        })
      : [];
    const txnIdById = new Map(debitTxns.map((t) => [t.id, t.transactionId]));

    const fmt2 = (n) =>
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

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

    const recentTransactions = records.map((r) => {
      const statusLabel =
        String(r.status || "").charAt(0).toUpperCase() + String(r.status || "").slice(1);
      const dateStr = fmtCardDate(r.createdAt);
      const txnIdStr = txnIdById.get(r.debitTxnId) || String(r.id);

      return {
        id: String(r.id),
        title: "Redeem to Cash Wallet",
        date_time: dateStr,
        status: r.status,
        status_label: statusLabel,
        amount: `₹${fmt2(r.cashAmount)}`,
        details: [
          { key: `${metalName} Price`, value: `₹${fmt2(r.liveRate)}/g` },
          {
            key: `${metalName} Redeemed`,
            value: `-${Number(r.grams).toFixed(4)}g`,
            value_type: "highlight",
          },
          { key: "Amount", value: `₹${fmt2(r.cashAmount)}` },
          { key: "Date & Time", value: dateStr },
          { key: "Transaction ID", value: txnIdStr, value_type: "copy" },
        ],
      };
    });

    // ── Response ──────────────────────────────────────────────
    return res.status(200).json({
      text: "Success",
      message: "Redeem screen fetched successfully",
      data: {
        selected_metal: metalDb,
        has_balance: sel.grams >= 0.0001,  // ← ad
        currency: "₹",
        min_amount: String(minAmount),
        max_amount: String(maxAmount),
        min_amount_label: `Min. ₹${minAmount}`,
        live_rate: sel.rate.toFixed(2),
        metals: [metalSummary("gold"), metalSummary("silver")],
        percent_options: percentOptions,
        recent_transactions: recentTransactions,
        terms_text: "By redeeming, you agree to our",
        terms_label: "Terms & Conditions",
      },
    });
  } catch (err) {
    console.error("app-redeem-to-cash-wallet-info error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-redeem-cash-wallet-history", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, type = "", page = 1, limit = 20 } = req.body;
    const cleanUserId = Number(user_id);

    const where = { userId: cleanUserId };
    if (type && ["gold", "silver"].includes(String(type).toLowerCase())) {
      where.metalType = String(type).toUpperCase();
    }

    const pageNum = Math.max(1, Number(page));
    const pageSize = Math.min(100, Math.max(1, Number(limit)));

    const [records, total] = await Promise.all([
      prisma.amigoRedeemCashWallet.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      prisma.amigoRedeemCashWallet.count({ where }),
    ]);

    return res.status(200).json({
      text: "Success",
      data: {
        records: records.map((r) => ({
          id: String(r.id),
          metal_type: r.metalType,
          carat_type: r.caratType || "",
          grams: String(r.grams),
          live_rate: String(r.liveRate),
          cash_amount: String(r.cashAmount),
          status: r.status,
          date: r.createdAt.toISOString().replace("T", " ").substring(0, 19),
        })),
        pagination: {
          total,
          page: pageNum,
          limit: pageSize,
          totalPages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (err) {
    console.error("redeem-cash-wallet-history error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-cash-wallet", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, lang } = req.body;
    const cleanUserId = Number(user_id);

    const [user, bankDetails] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId } }),
      prisma.amigoUserBank.findFirst({ where: { userId: cleanUserId } }),
    ]);

    if (!user) {
      return res.status(404).json({ text: "Error", message: "User not found." });
    }

    // Get cash wallet balance from redeem_to_cash transactions
    const cashWalletData = await prisma.digiWalletTransaction.aggregate({
      where: {
        userId: cleanUserId,
        txnType: "redeem_to_cash",
        status: "success",
      },
      _sum: { amount: true },
    });

    // Also subtract any cash wallet withdrawals
    const cashWithdrawData = await prisma.digiWalletTransaction.aggregate({
      where: {
        userId: cleanUserId,
        txnType: "cash_wallet_withdraw",
        status: { in: ["success", "pending"] },
      },
      _sum: { amount: true },
    });

    const totalCashIn = Number(cashWalletData._sum.amount || 0);
    const totalCashOut = Math.abs(Number(cashWithdrawData._sum.amount || 0));
    const cashWalletBalance = parseFloat((totalCashIn - totalCashOut).toFixed(2));

    const hasBank =
      bankDetails?.bankAcountHolderName?.trim() &&
      bankDetails?.bankIfscCode?.trim() &&
      bankDetails?.bankAccountNumber?.trim();

    return res.status(200).json({
      text: "Success",
      message: "Cash wallet fetched successfully",
      data: {
        cash_wallet_balance: cashWalletBalance.toFixed(2),
        has_bank: hasBank ? "1" : "0",
        bank_details: hasBank ? {
          bank_name: bankDetails?.bankName || "",
          account_holder: bankDetails?.bankAcountHolderName || "",
          account_number: bankDetails?.bankAccountNumber || "",
          ifsc_code: bankDetails?.bankIfscCode || "",
          branch: bankDetails?.bankBranch || "",
        } : null,
        navigate_edit_bank: bankDetails?.bankUpdated === 1 ? "0" : "1",
      },
    });
  } catch (err) {
    console.error("app-cash-wallet error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/app-cash-wallet-withdraw", requireAppUserAuth, async (req, res) => {
  try {
    const {
      user_id,
      amount,
      device_diagnostics_info = {},
    } = req.body;

    const cleanUserId = Number(user_id);
    const withdrawAmount = parseFloat(Number(amount || 0).toFixed(2));

    if (!user_id || !amount || withdrawAmount <= 0) {
      return res.status(400).json({ text: "Error", message: "user_id and amount are required." });
    }

    const [user, bankDetails, withdrawalLimit] = await Promise.all([
      prisma.amigoUsers.findFirst({ where: { id: cleanUserId } }),
      prisma.amigoUserBank.findFirst({ where: { userId: cleanUserId } }),
      prisma.amigoWithdrawalLimitList.findFirst({ where: { userId: cleanUserId } }),
    ]);

    if (!user) {
      return res.status(404).json({ text: "Error", message: "User not found." });
    }

    // ── Bank check ─────────────────────────────────────────────
    const hasBank =
      bankDetails?.bankAcountHolderName?.trim() &&
      bankDetails?.bankIfscCode?.trim() &&
      bankDetails?.bankAccountNumber?.trim();

    if (!hasBank) {
      return res.status(200).json({
        text: "Error",
        message: "Please add bank account details before withdrawing.",
      });
    }

    // ── Cash wallet balance check ──────────────────────────────
    const cashWalletData = await prisma.digiWalletTransaction.aggregate({
      where: {
        userId: cleanUserId,
        txnType: "redeem_to_cash",
        status: "success",
      },
      _sum: { amount: true },
    });

    const cashWithdrawData = await prisma.digiWalletTransaction.aggregate({
      where: {
        userId: cleanUserId,
        txnType: "cash_wallet_withdraw",
        status: { in: ["success", "pending"] },
      },
      _sum: { amount: true },
    });

    const totalCashIn = Number(cashWalletData._sum.amount || 0);
    const totalCashOut = Math.abs(Number(cashWithdrawData._sum.amount || 0));
    const cashWalletBalance = parseFloat((totalCashIn - totalCashOut).toFixed(2));

    if (withdrawAmount > cashWalletBalance) {
      return res.status(200).json({
        text: "Error",
        message: `Insufficient cash wallet balance. Available: ${cashWalletBalance.toFixed(2)}`,
      });
    }

    // ── Withdrawal limit check ─────────────────────────────────
    if (withdrawalLimit) {
      const now = new Date();
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
      const weekStart = new Date(dayStart); weekStart.setDate(dayStart.getDate() - dayStart.getDay());
      const weekEnd = new Date(weekStart); weekEnd.setDate(weekStart.getDate() + 7);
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
        { name: "Daily", limit: withdrawalLimit.dailyLimit, used: sumBetween(dayStart, dayEnd) },
        { name: "Weekly", limit: withdrawalLimit.weeklyLimit, used: sumBetween(weekStart, weekEnd) },
        { name: "Monthly", limit: withdrawalLimit.monthlyLimit, used: sumBetween(monthStart, monthEnd) },
      ];

      for (const { name, limit, used } of limits) {
        if (limit > 0 && used + withdrawAmount > limit) {
          const remaining = Math.max(limit - used, 0);
          return res.status(200).json({
            text: "Error",
            message: `${name} withdrawal limit reached. Limit ₹${limit}, remaining ₹${remaining}`,
          });
        }
      }
    }

    // ── Transaction ────────────────────────────────────────────
    const result = await prisma.$transaction(async (tx) => {
      const txn = await tx.digiWalletTransaction.create({
        data: {
          userId: cleanUserId,
          transactionId: `CWDRAW-${Date.now()}-${cleanUserId}`,
          txnType: "cash_wallet_withdraw",
           metalType: "gold",            // ← ADD
          creditType: "debit",
          goldGrams: 0,
          amount: -withdrawAmount,
          goldRate: 0,
          balanceAfter: cashWalletBalance - withdrawAmount,
          interestBaseAfter: 0,
          orderType: "cash_out",
          item: "Cash Wallet Withdrawal",
          status: "pending",
          notes: JSON.stringify({
            action: "cash_wallet_withdraw",
            amount: withdrawAmount,
            bank: bankDetails.bankAccountNumber,
          }),
        },
      });

      await tx.amigoWithdrawalRequests.create({
        data: {
          userId: cleanUserId,
          orderId: txn.id,
          withdrawalStatus: 0,
          amount: String(withdrawAmount),
          created: new Date(),
        },
      });

      return txn;
    });

    return res.status(200).json({
      text: "Success",
      message: "Withdrawal request submitted. Amount will be transferred to your bank account within 24 hours to 4 business days.",
      data: {
        txn_id: String(result.id),
        withdraw_amount: String(withdrawAmount),
        remaining_balance: String((cashWalletBalance - withdrawAmount).toFixed(2)),
      },
    });
  } catch (err) {
    console.error("app-cash-wallet-withdraw error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

const fmtCashDate = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d); // unparseable, return as stored
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dubai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
      .formatToParts(dt)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
};

router.post("/app-cash-wallet-history", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, page = 1, limit = 20 } = req.body;
    const cleanUserId = Number(user_id);
    const pageNum = Math.max(1, Number(page));
    const pageSize = Math.min(100, Math.max(1, Number(limit)));

    const [records, total] = await Promise.all([
      prisma.digiWalletTransaction.findMany({
        where: {
          userId: cleanUserId,
          txnType: { in: ["redeem_to_cash", "cash_wallet_withdraw"] },
        },
        orderBy: { createdAt: "desc" },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      prisma.digiWalletTransaction.count({
        where: {
          userId: cleanUserId,
          txnType: { in: ["redeem_to_cash", "cash_wallet_withdraw"] },
        },
      }),
    ]);

    return res.status(200).json({
      text: "Success",
      data: {
        records: records.map((r) => ({
          id: String(r.id),
          type: r.txnType === "redeem_to_cash" ? "Credit" : "Debit",
          amount: String(Math.abs(Number(r.amount))),
          status: r.status,
          item: r.item || "",
        date: fmtCashDate(r.createdAt),
        })),
        pagination: {
          total,
          page: pageNum,
          limit: pageSize,
          totalPages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (err) {
    console.error("app-cash-wallet-history error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

// Base URL where gateway logos are hosted (set in .env, or edit the fallback)
const UPLOADS_BASE = (
  process.env.UPLOADS_BASE_URL || "https://dhandigi.dhandigigold.com/api/uploads"
).replace(/\/+$/, "");

const paymentImageUrl = (logo) => {
  const l = String(logo || "").trim();
  if (!l) return "";
  if (/^https?:\/\//i.test(l)) return l;
  return `${UPLOADS_BASE}/${l.replace(/^\/+/, "")}`;
};

router.post("/app-payment-methods", requireAppUserAuth, async (req, res) => {
  try {
    const { lang = "en", payment_type = "standard" } = req.body;
    const rawUserId = req.body.userId ?? req.body.user_id;

    const userId = Number(rawUserId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res
        .status(400)
        .json({ text: "Error", message: "userId is required" });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });

    if (!user) {
      return res.status(404).json({ text: "Error", message: "User not found." });
    }
    if (String(user.status) !== "1") {
      return res
        .status(403)
        .json({ text: "Error", message: "Account is disabled." });
    }

    // "standard" = normal payments, "sip" = SIP auto-pay
    const isSip = String(payment_type).toLowerCase() === "sip";

    const gateways = await prisma.amigoPaygateway.findMany({
      where: {
        status: 0,
        ...(isSip ? { sipStatus: 0 } : { standardStatus: 0 }),
      },
      orderBy: { id: "desc" },
      // keyName / keyValue hold gateway secrets: never select them
      select: {
        id: true,
        gatewayName: true,
        paymode: true,
        logo: true,
      },
    });

    const data = gateways.map((g) => {
const image = paymentImageUrl(g.logo);
      return {
        id: String(g.id),
        recommended: "1",
        title: g.gatewayName,
        paymode: g.paymode,
        description: "",
        image,
        details: { image },
      };
    });

    return res.status(200).json({
      text: "Success",
      message: "Summary Fetched successfully",
      data,
    });
  } catch (err) {
    console.error("app-payment-methods error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

module.exports = router;
