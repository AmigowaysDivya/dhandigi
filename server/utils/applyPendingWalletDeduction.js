// walletDeduction.js
// Deducts the wallet part of a buy-gold order ONLY after the order is paid.
// Safe to call many times (status check, webhook, admin approval): it deducts once.
//
// Usage:  await applyPendingWalletDeduction(prisma, order)
// `order` must be the amigoOrders row with paymentStatus === 1.
// Export style: change to `export` if your project uses ES modules.

const { getTestAccount } = require("./testAccount");

async function applyPendingWalletDeduction(prisma, order) {
  try {
    // 1. Only for paid orders
    if (!order || Number(order.paymentStatus) !== 1) return null;

    // 2. Read the pending wallet info saved at order creation
    let w = order.walletTransactions;
    if (typeof w === "string") {
      try {
        w = JSON.parse(w);
      } catch {
        w = null;
      }
    }
    // nothing pending, or already deducted (wallet_id present)
    if (!w || w.wallet_id || !(Number(w.gold) > 0)) return null;

    // 3. Idempotency: one deduction per order
    const txnKey = `WALLET-BUY-ORDER-${order.id}`;
    const existing = await prisma.digiWalletTransaction.findFirst({
      where: { transactionId: txnKey },
    });
    if (existing) return existing;

    // 4. Re-check the current wallet balance (it may have changed since order creation)
    const agg = await prisma.digiWalletTransaction.aggregate({
      where: {
        userId: order.userId,
        metalType: { in: ["gold", "GOLD"] },
        status: "success",
      },
      _sum: { goldGrams: true },
    });

    const walletGrams = Number(agg._sum.goldGrams ?? 0);
    const rate = Number(w.rate) || 0;

    if (walletGrams <= 0 || rate <= 0) {
      console.error(
        `[WALLET] Order ${order.id} paid but wallet has no balance to deduct`,
      );
      return null;
    }

    // never deduct more grams than available
    const plannedGold = Number(w.gold);
    const gold = Math.min(plannedGold, walletGrams);
    const amount =
      gold === plannedGold
        ? Number(w.amount)
        : parseFloat((gold * rate).toFixed(2));
    const balanceAfter = Math.max(0, walletGrams - gold);

    // 5. Create the debit (debits are stored as negative values)

    const testAccount = await getTestAccount(order.userId);

    const testAccountValue = testAccount?.isActive === true && testAccount?.transaction === true ? "test" : null;

    const txn = await prisma.digiWalletTransaction.create({
      data: {
        userId: order.userId,
        transactionId: txnKey,
        metalType: "GOLD",
        txnType: "wallet_amount",
        creditType: "debit",
        status: "success",
        goldGrams: -gold,
        amount: -amount,
        goldRate: rate,
        balanceAfter,
        interestBaseAfter: balanceAfter,
        orderType: "buy",
        refOrderId: null,
        notes: `Wallet used for buy order ${order.orderNumber}`,
        testAccount: testAccountValue,
      },
    });

    // 6. Mark the order's wallet info as deducted
    await prisma.amigoOrders.update({
      where: { id: order.id },
      data: {
        walletTransactions: JSON.stringify({
          ...w,
          wallet_id: txn.id.toString(),
          amount,
          gold,
          status: "deducted",
        }),
      },
    });

    return txn;
  } catch (err) {
    // A duplicate-key error here means another request already deducted it
    console.error("[WALLET] applyPendingWalletDeduction failed:", err.message);
    return null;
  }
}

module.exports = { applyPendingWalletDeduction };