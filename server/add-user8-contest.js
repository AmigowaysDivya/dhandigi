require("dotenv").config();

const prisma = require("./prisma");
const { recordContestEntry, dayString } = require("./routes/contestRoutes");

const USER_ID = 8;
const APPLY = process.argv.includes("--apply");

async function main() {
  const order = await prisma.digigoldOrder.findFirst({
    where: {
      userId: USER_ID,
      orderType: { in: ["save", "sip"] },
      paymentStatus: { in: ["success", "paid"] },
    },
    orderBy: { updatedAt: "desc" },
  });
  if (!order) return console.log("No paid order found for user", USER_ID);

  const amount = Number(order.totalAmount ?? order.amount);
  const paidAt = order.updatedAt;
  const day = dayString(paidAt);

  console.log({ orderNo: order.orderNo, amount, paidDate: day });

  // do not count the same day twice
  const existing = await prisma.amigoContestPayDay.findMany({
    where: { userId: USER_ID, payDate: new Date(day) },
  });
  if (existing.length) {
    return console.log("Already recorded for this day, nothing added:", existing);
  }

  if (!APPLY) return console.log("Preview only. Run again with --apply to add it.");

  const result = await prisma.$transaction(
    (tx) =>
      recordContestEntry(tx, {
        userId: USER_ID,
        amount,
        weight: Number(order.goldGrams),
        paidAt,
      }),
    { timeout: 20000 }
  );

  console.log(JSON.stringify(result, null, 2));
  if (!result.joined.length) {
    console.log("Nothing added: no published, started contest covers", day);
  }
}

main()
  .catch((e) => console.error("Failed:", e.message))
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });