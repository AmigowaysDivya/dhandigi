// utils/walletBalance.js
const GRAMS_FILTER = [
  { status: "success" },
  { status: null, creditType: "credit" },
  { status: "", creditType: "credit" },
  { status: "pending", creditType: "debit" },
];

const BONUS_TYPES = [
  "welcome_bonus",
  "offer_bonus",
  "referral_bonus",
  "spin_bonus",
];

// registration bonuses stored by orderType
const BONUS_ORDER_TYPES = ["register", "reg_bonus"];

const BONUS_ROW = {
  OR: [
    { txnType: { in: BONUS_TYPES } },
    { orderType: { in: BONUS_ORDER_TYPES } },
  ],
};

const NOT_BONUS = {
  AND: [
    { txnType: { notIn: BONUS_TYPES } },
    { OR: [{ orderType: null }, { orderType: { notIn: BONUS_ORDER_TYPES } }] },
  ],
};

// anything containing "silver" = silver, everything else = gold
// (handles "gold", "GOLD", "digigold", "GOLD_24K", null, etc.)
function net(rows, metal, field) {
  let credit = 0;
  let debit = 0;
  for (const r of rows) {
    const isSilver = String(r.metalType ?? "").toLowerCase().includes("silver");
    if (metal === "silver" && !isSilver) continue;
    if (metal === "gold" && isSilver) continue;
    const v = Number(r._sum[field] ?? 0);
    if (r.creditType === "credit") credit += v;
    else if (r.creditType === "debit") debit += Math.abs(v);
  }
  return credit - debit;
}

async function getWalletTotals(prisma, userId) {
  const [purchasedRows, bonusRows, investedRows, bonusCashRows] =
    await Promise.all([
      prisma.digiWalletTransaction.groupBy({
        by: ["metalType", "creditType"],
        where: { userId, AND: [{ OR: GRAMS_FILTER }, NOT_BONUS] },
        _sum: { goldGrams: true },
      }),
      prisma.digiWalletTransaction.groupBy({
        by: ["metalType", "creditType"],
        where: { userId, AND: [{ OR: GRAMS_FILTER }, BONUS_ROW] },
        _sum: { goldGrams: true },
      }),
      prisma.digiWalletTransaction.groupBy({
        by: ["metalType", "creditType"],
        where: { userId, status: "success", AND: [NOT_BONUS] },
        _sum: { amount: true },
      }),
      prisma.digiWalletTransaction.groupBy({
        by: ["metalType", "creditType"],
        where: {
          userId,
          status: "success",
          AND: [BONUS_ROW, { goldGrams: 0 }], // goldGrams is non-nullable
        },
        _sum: { amount: true },
      }),
    ]);

  const build = (metal) => {
    const purchasedGrams = net(purchasedRows, metal, "goldGrams");
    const bonusGrams = net(bonusRows, metal, "goldGrams");
    return {
      grams: purchasedGrams + bonusGrams,
      purchasedGrams,
      bonusGrams,
      invested: net(investedRows, metal, "amount"),
      bonusCash: net(bonusCashRows, metal, "amount"),
    };
  };

  return {
    gold: build("gold"),
    silver: build("silver"),
    bonusCash: net(bonusCashRows, null, "amount"),
  };
}

// total grams incl. cash-only bonus converted at the given ₹/gram rate
function addBonusCash(metalTotals, rate) {
  const r = Number(rate || 0);
  return metalTotals.grams + (r > 0 ? metalTotals.bonusCash / r : 0);
}

module.exports = {
  getWalletTotals,
  addBonusCash,
  GRAMS_FILTER,
  BONUS_TYPES,
  BONUS_ORDER_TYPES,
};