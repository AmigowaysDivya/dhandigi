// scripts/migrateWalletTransactions.js

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function migrate() {
  console.log("Starting migration...");

  // Get all paid orders sorted oldest first — so balance builds correctly
  const orders = await prisma.digigoldOrder.findMany({
    where:   { paymentStatus: "paid" },
    orderBy: { orderDate: "asc" },
    include: {
      transactions: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  console.log(`Found ${orders.length} paid orders`);

  // Process one user+metal at a time to keep running balance correct
  const userMetalMap = {};

  for (const order of orders) {
    const key      = `${order.userId}_${order.metalType}`;
    const isDebit  = order.orderType === "sell";
    const amount   = Number(order.totalAmount ?? order.amount ?? 0);

    if (!userMetalMap[key]) {
      userMetalMap[key] = { balanceAfter: 0, interestBaseAfter: 0 };
    }

    const prev = userMetalMap[key];

    const newBalance = isDebit
      ? prev.balanceAfter      - amount
      : prev.balanceAfter      + amount;

    const newBase = isDebit
      ? prev.interestBaseAfter - amount
      : prev.interestBaseAfter + amount;

    await prisma.digiWalletTransaction.create({
      data: {
        userId:    order.userId,
        metalType: order.metalType,

        txnType:    "wallet_amount",
        creditType: isDebit ? "debit" : "credit",
        orderType:  order.orderType,

        amount:    amount,
        goldGrams: Number(order.goldGrams ?? 0),
        goldRate:  Number(order.goldRate  ?? 0),

        balanceAfter:      newBalance,
        interestBaseAfter: newBase,

        refOrderId: order.id,
        refTxnId:   order.transactions?.[0]?.id ?? null,

        notes:     `Migrated: ${order.orderType} ${order.metalType} - ${order.orderNo}`,
        createdAt: order.orderDate,
      },
    });

    // Update running totals
    userMetalMap[key] = { balanceAfter: newBalance, interestBaseAfter: newBase };
    console.log(`  Inserted order ${order.orderNo} | balance: ${newBalance} | base: ${newBase}`);
  }

  console.log("Orders migration done.");

  // ── Migrate welcome bonus ──────────────────────────────
  const settings = await prisma.amigoReferralSettings.findFirst();
  if (settings?.welcomeBonusEnabled === "1") {
    const bonusAmount = Number(settings.welcomeBonusAmount ?? 0);

    if (bonusAmount > 0) {
      // Get all users who don't already have a welcome_bonus row
      const users = await prisma.amigoUsers.findMany({
        select: { id: true },
      });

      for (const user of users) {
        const exists = await prisma.digiWalletTransaction.findFirst({
          where: { userId: user.id, txnType: "welcome_bonus" },
        });
        if (exists) continue;

        // Get their earliest order date as the welcome bonus date
        const firstOrder = await prisma.digigoldOrder.findFirst({
          where:   { userId: user.id },
          orderBy: { orderDate: "asc" },
          select:  { orderDate: true },
        });

        const key  = `${user.id}_gold`;
        const prev = userMetalMap[key] ?? { balanceAfter: 0, interestBaseAfter: 0 };

        // Insert welcome bonus BEFORE first order (base never changes)
        await prisma.digiWalletTransaction.create({
          data: {
            userId:    user.id,
            metalType: "gold",

            txnType:    "welcome_bonus",
            creditType: "credit",
            orderType:  null,

            amount:    bonusAmount,
            goldGrams: 0,
            goldRate:  null,

            balanceAfter:      prev.balanceAfter + bonusAmount,
            interestBaseAfter: prev.interestBaseAfter, // base unchanged

            notes:     "Migrated: welcome bonus on registration",
            createdAt: firstOrder?.orderDate ?? new Date(),
          },
        });

        console.log(`  Welcome bonus inserted for user ${user.id}`);
      }
    }
  }

  // ── Migrate referral bonus ─────────────────────────────
  const referrals = await prisma.amigoReferralBonus.findMany({
    orderBy: { id: "asc" },
  });

  for (const ref of referrals) {
    const key  = `${ref.userId}_gold`;
    const prev = userMetalMap[key] ?? { balanceAfter: 0, interestBaseAfter: 0 };
    const amount = Number(ref.amount ?? 0);

    await prisma.digiWalletTransaction.create({
      data: {
        userId:    ref.userId,
        metalType: "gold",

        txnType:    "referral_bonus",
        creditType: "credit",
        orderType:  null,

        amount:    amount,
        goldGrams: Number(ref.gold ?? 0),
        goldRate:  null,

        balanceAfter:      prev.balanceAfter + amount,
        interestBaseAfter: prev.interestBaseAfter, // base unchanged

        refReferralBonusId: ref.id,
        notes: "Migrated: referral bonus",
      },
    });

    userMetalMap[key] = {
      balanceAfter:      prev.balanceAfter + amount,
      interestBaseAfter: prev.interestBaseAfter,
    };

    console.log(`  Referral bonus inserted for user ${ref.userId}`);
  }

  console.log("Migration complete.");
  await prisma.$disconnect();
}

migrate().catch((e) => {
  console.error(e);
  prisma.$disconnect();
  process.exit(1);
});