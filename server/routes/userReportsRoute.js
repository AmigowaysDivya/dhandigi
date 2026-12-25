const express = require("express");
const router = express.Router();
const { DateTime } = require("luxon");
const PDFDocument = require("pdfkit");
const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");

function getTxnTypeLabel(txn) {
  const txnType = txn.txnType;
  const orderType = txn.orderType || "";

  if (txnType === "offer_bonus") return "Offer Bonus";
  if (txnType === "referral_bonus") return "Referral Bonus";
  if (txnType === "welcome_bonus") return "Welcome Bonus";
  if (txnType === "spin_bonus") return "Spin Bonus";
  if (txnType === "interest") return "Interest";

  // wallet_amount — use orderType to distinguish buy/sell/save/sip
  if (txnType === "wallet_amount") {
    const ot = orderType.toLowerCase();
    if (ot === "sell") return "Cash wallet";
    return "Wallet";
  }

  return "Wallet";
}

function formatDate(date) {
  if (!date) return "-";
  return DateTime.fromJSDate(new Date(date))
    .setZone("Asia/Kolkata")
    .toFormat("dd-MM-yyyy");
}

/**
 * Format decimal to fixed string; returns "-" when inactive
 */
function fmtGrams(val, isActive) {
  if (!isActive) return "-";
  const n = Number(val || 0);
  return n.toFixed(4);
}

function fmtAmount(val, isActive) {
  if (!isActive) return "-";
  const n = Number(val || 0);
  return n.toFixed(2);
}

function buildRow(txn) {
  const isCredit = txn.creditType === "credit";
  const isDebit = txn.creditType === "debit";
  const label = getTxnTypeLabel(txn);
  const metal = txn.metalType.toLowerCase();

  // Balance in INR = closing grams × rate at that transaction
  const balanceGrams = Number(txn.balanceAfter || 0);
  const goldRate = Number(txn.goldRate || 0);
  const balanceInr = balanceGrams * goldRate;

  return {
    date: formatDate(txn.createdAt),
    metal_type: metal,
    type: label,
    credit: isCredit ? fmtGrams(txn.goldGrams, true) : "0",
    debit: isDebit ? fmtGrams(txn.goldGrams, true) : "0",
    balance: balanceGrams.toFixed(4),
    credit_amount: isCredit ? fmtAmount(txn.amount, true) : "0.00",
    debit_amount: isDebit ? fmtAmount(txn.amount, true) : "0.00",
    balance_amount: fmtAmount(balanceInr, true),
    total_bonus_amount: "-",
    total_bonus_gold: "-",
  };
}

function buildWhere(userId, from_date, to_date) {
  const where = { userId };

  if (from_date || to_date) {
    where.createdAt = {};

    if (from_date) {
      where.createdAt.gte = DateTime.fromISO(from_date)
        .setZone("Asia/Kolkata")
        .startOf("day")
        .toUTC()
        .toJSDate();
    }

    if (to_date) {
      where.createdAt.lte = DateTime.fromISO(to_date)
        .setZone("Asia/Kolkata")
        .endOf("day")
        .toUTC()
        .toJSDate();
    }
  }

  return where;
}

/**
 * Resolve which metal types to query
 */
function resolveMetalTypes(metal_type) {
  if (!metal_type || metal_type.trim().toLowerCase() === "all") {
    return ["gold", "silver"];
  }
  return [metal_type.trim().toLowerCase()];
}

/**
 * Prisma select fields — shared by both endpoints
 */
const TXN_SELECT = {
  id: true,
  metalType: true,
  txnType: true,
  creditType: true,
  orderType: true,
  amount: true,
  goldGrams: true,
  goldRate: true,
  balanceAfter: true,
  createdAt: true,
};

// ================================================================
// POST /app-user-reports  — list
// ================================================================

const {
  getWalletTotals,
  BONUS_TYPES,
  BONUS_ORDER_TYPES,
} = require("../utils/walletBalance");

// ── Filter definitions (single source of truth) ───────────────────────────
const FILTER_DEFS = [
  {
    id: "metal",
    title: "Metal",
    options: [
      { label: "All", value: "all" },
      { label: "Gold", value: "gold" },
      { label: "Silver", value: "silver" },
    ],
  },
  {
    id: "bonus",
    title: "Bonus",
    options: [
      { label: "All", value: "all" },
      { label: "Welcome", value: "welcome" },
      { label: "Referral", value: "referral" },
      { label: "Spin", value: "spin" },
    ],
  },
  {
    id: "digigold",
    title: "DigiGold",
    options: [
      { label: "All", value: "all" },
      { label: "Save", value: "save" },
      { label: "SIP", value: "sip" },
    ],
  },
];

// Keep only valid values, default to "all"
const pickValue = (id, raw) => {
  const def = FILTER_DEFS.find((f) => f.id === id);
  const v = String(raw ?? "all").toLowerCase();
  return def.options.some((o) => o.value === v) ? v : "all";
};

const buildTransactionFilters = (selected) =>
  FILTER_DEFS.map((f) => ({
    id: f.id,
    title: f.title,
    selectedValue: selected[f.id],
    options: f.options,
  }));

// Prisma conditions for the bonus / digigold filters
const BONUS_CONDITION = {
  welcome: {
    OR: [
      { txnType: "welcome_bonus" },
      { orderType: { in: BONUS_ORDER_TYPES } },
    ],
  },
  referral: { txnType: "referral_bonus" },
  spin: { txnType: "spin_bonus" },
};

const DIGIGOLD_CONDITION = (type) => ({
  AND: [
    { txnType: { notIn: BONUS_TYPES } },
    {
      OR: [
        // wallet row's own orderType
        { orderType: { equals: type, mode: "insensitive" } },
        // fall back to the linked order's type
        {
          refOrder: {
            is: { orderType: { equals: type, mode: "insensitive" } },
          },
        },
      ],
    },
  ],
});

// Used by BOTH /app-user-reports and /app-user-reports/pdf
const buildReportFilters = (userId, src = {}) => {
  const selected = {
    metal: pickValue("metal", src.metal ?? src.metal_type),
    bonus: pickValue("bonus", src.bonus),
    digigold: pickValue("digigold", src.digigold),
  };

  const metalTypes = resolveMetalTypes(selected.metal);

  const typeConditions = [];
  if (selected.bonus !== "all")
    typeConditions.push(BONUS_CONDITION[selected.bonus]);
  if (selected.digigold !== "all")
    typeConditions.push(DIGIGOLD_CONDITION(selected.digigold));

  const finalWhere = {
    ...buildWhere(userId, src.from_date, src.to_date),
   metalType: { in: metalTypes, mode: "insensitive" },  // ← add this
    ...(typeConditions.length && { AND: [{ OR: typeConditions }] }),
  };

  return { selected, metalTypes, finalWhere };
};

router.post("/app-user-reports", async (req, res) => {
  try {
    const { user_id, from_date, to_date } = req.body;

    // ─── Validate user ───────────────────────────────────────────
    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Valid user_id is required." });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, customerId: true, phoneNumber: true },
    });
    if (!user) {
      return res.status(404).json({ text: "User not found." });
    }

    // ─── Selected filters (metal_type kept for old app versions) ─
    const selected = {
      metal: pickValue("metal", req.body.metal ?? req.body.metal_type),
      bonus: pickValue("bonus", req.body.bonus),
      digigold: pickValue("digigold", req.body.digigold),
    };

    const where = buildWhere(userId, from_date, to_date);
    const metalTypes = resolveMetalTypes(selected.metal);

    // Bonus + DigiGold are two row categories:
    //  - only one chosen  -> only that category
    //  - both chosen      -> show both (union)
    //  - both "all"       -> no restriction
    const typeConditions = [];
    if (selected.bonus !== "all")
      typeConditions.push(BONUS_CONDITION[selected.bonus]);
    if (selected.digigold !== "all")
      typeConditions.push(DIGIGOLD_CONDITION(selected.digigold));

    const finalWhere = {
      ...where,
      metalType: { in: metalTypes, mode: "insensitive" },  // ← add this
      ...(typeConditions.length && { AND: [{ OR: typeConditions }] }),
    };

    // ─── Transactions + full wallet balance (not affected by filters) ─
    const [transactions, wallet] = await Promise.all([
      prisma.digiWalletTransaction.findMany({
        where: finalWhere,
        orderBy: { createdAt: "asc" },
        select: TXN_SELECT,
      }),
      getWalletTotals(prisma, userId),
    ]);

    // ─── Group by metal ──────────────────────────────────────────
    const grouped = { gold: [], silver: [] };
    for (const txn of transactions) {
      const metal = String(txn.metalType).toLowerCase().includes("silver")
        ? "silver"
        : "gold";
      grouped[metal].push(buildRow(txn));
    }

    // ─── Wallet balance block ────────────────────────────────────
    const shapeBalance = (m) => ({
      total_grams: m.grams.toFixed(4),
      purchased_grams: m.purchasedGrams.toFixed(4),
      bonus_grams: m.bonusGrams.toFixed(4),
      total_invested: m.invested.toFixed(2),
      bonus_cash: m.bonusCash.toFixed(2),
    });

    const wallet_balance = {
      gold: shapeBalance(wallet.gold),
      silver: shapeBalance(wallet.silver),
    };

    // ─── PDF URL (carries the new filters too) ───────────────────
    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.headers["x-forwarded-host"] || req.get("host");

    const params = new URLSearchParams();
    params.set("user_id", user_id);
    if (from_date) params.set("from_date", from_date);
    if (to_date) params.set("to_date", to_date);
    params.set("metal", selected.metal);
    params.set("bonus", selected.bonus);
    params.set("digigold", selected.digigold);

    const reports_url = `${protocol}://${host}/api/uploads/pdf?${params.toString()}`;

    return res.status(200).json({
      text: "Fetched successfully",
      wallet_balance,
      data: { gold: grouped.gold, silver: grouped.silver },
      transaction_filters: buildTransactionFilters(selected),
      reports_url,
    });
  } catch (error) {
    console.error("User Reports Error:", error);
    return res.status(500).json({ text: error.message });
  }
});
// ================================================================
// POST /app-user-reports/pdf  — generate PDF ledger
// ================================================================


router.get("/app-user-reports/pdf", async (req, res) => {
  try {
    const { user_id, from_date, to_date } = req.query;

    // ─── Validate user ───────────────────────────────────────────
    const userId = Number(user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Valid user_id is required." });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        customerId: true,
        phoneNumber: true,
        email: true,
      },
    });
    if (!user) {
      return res.status(404).json({ text: "User not found." });
    }

    // ─── Same filters as the screen (shared helper) ──────────────
    const { selected, finalWhere } = buildReportFilters(userId, req.query);

    // ─── Fetch transactions + full wallet balance ────────────────
    const [transactions, wallet] = await Promise.all([
      prisma.digiWalletTransaction.findMany({
        where: finalWhere,
        orderBy: { createdAt: "asc" },
        select: TXN_SELECT,
      }),
      getWalletTotals(prisma, userId),
    ]);

    // ─── Group by metal ──────────────────────────────────────────
    const grouped = { gold: [], silver: [] };
    for (const txn of transactions) {
      const metal = String(txn.metalType).toLowerCase().includes("silver")
        ? "silver"
        : "gold";
      grouped[metal].push(buildRow(txn));
    }

    const sections =
      selected.metal === "all" ? ["gold", "silver"] : [selected.metal];

    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

    // ─── Build PDF ───────────────────────────────────────────────
    const doc = new PDFDocument({ margin: 30, size: "A4" });

    const timestamp = DateTime.now()
      .setZone("Asia/Kolkata")
      .toFormat("yyyy-MM-dd-HH-mm-ss");

    const fileName = `amigodigigold-${from_date || "all"}-to-${
      to_date || "all"
    }-ledger-${timestamp}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    doc.pipe(res);

    // ── Header ───────────────────────────────────────────────────
    const reportTitle =
      selected.metal === "all"
        ? "Gold & Silver Wallet Ledger Report"
        : `${cap(selected.metal)} Wallet Ledger Report`;

    doc.fontSize(16).font("Helvetica-Bold").text(reportTitle, { align: "center" });
    doc.moveDown(0.3);

    doc
      .fontSize(9)
      .font("Helvetica")
      .text(
        `Customer: ${user.fullName || "-"}   |   ID: ${
          user.customerId || user.id
        }   |   Mobile: ${user.phoneNumber || "-"}`,
        { align: "center" },
      );

    doc.text(`Period: ${from_date || "All"} to ${to_date || "All"}`, {
      align: "center",
    });

    const filterText = [
      selected.metal !== "all" && `Metal: ${cap(selected.metal)}`,
      selected.bonus !== "all" && `Bonus: ${cap(selected.bonus)}`,
      selected.digigold !== "all" && `DigiGold: ${selected.digigold.toUpperCase()}`,
    ]
      .filter(Boolean)
      .join("   |   ");
    if (filterText) doc.text(`Filters: ${filterText}`, { align: "center" });

    doc.moveDown(0.5).moveTo(30, doc.y).lineTo(565, doc.y).stroke();
    doc.moveDown(0.5);

    // ── Wallet balance (full balance, ignores filters) ───────────
    doc.font("Helvetica-Bold").fontSize(10).text("Wallet Balance", 30, doc.y);
    doc.moveDown(0.3);

    for (const m of sections) {
      const w = wallet[m];
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(`${cap(m)}: `, 30, doc.y, { continued: true })
        .font("Helvetica")
        .text(
          `Total ${w.grams.toFixed(4)} g   |   Purchased ${w.purchasedGrams.toFixed(4)} g   |   ` +
            `Bonus ${w.bonusGrams.toFixed(4)} g   |   Invested Rs.${w.invested.toFixed(2)}` +
            (w.bonusCash > 0 ? `   |   Bonus Cash Rs.${w.bonusCash.toFixed(2)}` : ""),
        );
    }

    doc.moveDown(0.5).moveTo(30, doc.y).lineTo(565, doc.y).stroke();
    doc.moveDown(0.5);

    // ── Table column config (keys match buildRow fields) ─────────
    const cols = {
      date: { x: 30, w: 65, label: "Date", align: "left" },
      type: { x: 95, w: 70, label: "Type", align: "left" },
      credit: { x: 165, w: 65, label: "Credit (g)", align: "right" },
      debit: { x: 230, w: 65, label: "Debit (g)", align: "right" },
      balance: { x: 295, w: 70, label: "Balance (g)", align: "right" },
      credit_amount: { x: 365, w: 55, label: "Cr Amt(Rs)", align: "right" },
      debit_amount: { x: 420, w: 55, label: "De Amt(Rs)", align: "right" },
      balance_amount: { x: 475, w: 60, label: "Bal Amt(Rs)", align: "right" },
    };

    const drawTableHeader = () => {
      doc.font("Helvetica-Bold").fontSize(8);
      const headerY = doc.y;

      doc.rect(30, headerY, 535, 16).fill("#f0f0f0").fillColor("black");

      for (const col of Object.values(cols)) {
        doc.text(col.label, col.x, headerY + 3, {
          width: col.w,
          align: col.align,
          lineBreak: false,
        });
      }

      doc.y = headerY + 18;
    };

    const drawRow = (row, idx) => {
      const rowY = doc.y;
      const rowHeight = 14;

      if (idx % 2 === 1) {
        doc.rect(30, rowY, 535, rowHeight).fill("#fafafa").fillColor("black");
      }

      doc.font("Helvetica").fontSize(7.5);

      for (const [key, col] of Object.entries(cols)) {
        doc.text(String(row[key] ?? ""), col.x, rowY + 2, {
          width: col.w,
          align: col.align,
          lineBreak: false,
        });
      }

      doc.y = rowY + rowHeight;

      doc
        .moveTo(30, doc.y)
        .lineTo(565, doc.y)
        .strokeColor("#e0e0e0")
        .stroke()
        .strokeColor("black");
    };

    // ── Render each metal section ────────────────────────────────
    for (const metal of sections) {
      const rows = grouped[metal] || [];
      if (!rows.length) continue;

      if (doc.y > 700) doc.addPage();

      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(`${cap(metal)} Ledger`, 30, doc.y);

      doc.moveDown(0.4);
      drawTableHeader();

      rows.forEach((row, idx) => {
        if (doc.y > 760) {
          doc.addPage();
          drawTableHeader();
        }
        drawRow(row, idx);
      });

      // ── Summary ──────────────────────────────────────────────
      const sum = (key, zero) =>
        rows.reduce((s, r) => s + (r[key] === zero ? 0 : Number(r[key])), 0);

      const totalCreditGrams = sum("credit", "0");
      const totalDebitGrams = sum("debit", "0");
      const totalCreditAmt = sum("credit_amount", "0.00");
      const totalDebitAmt = sum("debit_amount", "0.00");
      const last = rows[rows.length - 1];
      const finalBalanceGrams = Number(last.balance);
      const finalBalanceAmt = Number(last.balance_amount);

      doc.moveDown(0.3);
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(
          `Total Credit: ${totalCreditGrams.toFixed(4)} g  (Rs.${totalCreditAmt.toFixed(2)})   |   ` +
            `Total Debit: ${totalDebitGrams.toFixed(4)} g  (Rs.${totalDebitAmt.toFixed(2)})   |   ` +
            `Closing Balance: ${finalBalanceGrams.toFixed(4)} g  (Rs.${finalBalanceAmt.toFixed(2)})`,
          30,
          doc.y,
          { align: "right", width: 535 },
        );

      doc.moveDown(1);
    }

    // ── No data message ──────────────────────────────────────────
    const hasData = sections.some((m) => (grouped[m] || []).length > 0);
    if (!hasData) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("gray")
        .text("No transactions found for the selected filters.", {
          align: "center",
        });
    }

    // ── Footer ───────────────────────────────────────────────────
    doc
      .fontSize(8)
      .font("Helvetica")
      .fillColor("gray")
      .text(
        `Generated on ${DateTime.now()
          .setZone("Asia/Kolkata")
          .toFormat("dd-MM-yyyy HH:mm:ss")} IST`,
        30,
        doc.page.height - 40,
        { align: "center", width: 535 },
      );

    doc.end();
  } catch (error) {
    console.error("User Reports PDF Error:", error);
    if (!res.headersSent) {
      return res.status(500).json({ text: "Failed to generate PDF." });
    }
  }
});

module.exports = router;
