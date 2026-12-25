// cron/registerCrons.js
// All crons are declared here so the admin panel can manage them.
const prisma = require("../prisma");
const { register } = require("../utils/cronManager");
const { processInterest, processBonus } = require("../routes/interestCron");
const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");
const { fireContestNotificationsDue } = require("../routes/contestNotificationRoutes");
const {
  runSipAutopayJob,
  runSipReconcileJob,
  runSipUpcomingReminderJob,
  runChitAutopayJob,
  runChitAutopayReconcileJob,
  runChitUpcomingReminderJob,   // ← ADD
} = require("../routes/mobordersgateway");

// ---------- Metal rates (moved out of server.js) ----------
async function updateMetalRates() {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);

  const startOfDay = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate(), 0, 0, 0) - IST_OFFSET_MS
  );
  const endOfDay = new Date(
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate(), 23, 59, 59) - IST_OFFSET_MS
  );

  const [todayGold, todaySilver] = await Promise.all([
    prisma.metalRateHistory.findFirst({ where: { metalType: "gold",   recordedAt: { gte: startOfDay, lte: endOfDay } } }),
    prisma.metalRateHistory.findFirst({ where: { metalType: "silver", recordedAt: { gte: startOfDay, lte: endOfDay } } }),
  ]);

  if (todayGold && todaySilver) return { skipped: true, message: "Rates already saved for today" };

  const [mcxRates, mcxSellRates] = await Promise.all([getMcxRates(), getMcxSellRates()]);

  const silverBase = (s) =>
    s && typeof s === "object" ? Number(s["999"] || 0) : Number(s || 0);

  const goldSave   = Number(mcxRates?.gold?.["24K"] || 0);
  const goldSell   = Number(mcxSellRates?.gold?.["24K"] || 0);
  const silverSave = silverBase(mcxRates?.silver);
  const silverSell = silverBase(mcxSellRates?.silver);

  await Promise.all([
    !todayGold && goldSave > 0 && prisma.metalRateHistory.create({
      data: { metalType: "gold", rateUpdateType: "auto", updatedBy: "system", rate: goldSave, sellRate: goldSell },
    }),
    !todaySilver && silverSave > 0 && prisma.metalRateHistory.create({
      data: { metalType: "silver", rateUpdateType: "auto", updatedBy: "system", rate: silverSave, sellRate: silverSell },
    }),
  ].filter(Boolean));

  return { gold: goldSave, silver: silverSave };
}

async function registerAllCrons() {
  await register({
    key: "metal-rates",
    name: "Daily Metal Rate Update",
    category: "rates",
  schedule: "58 11 * * *", 
    filePath: "cron/registerCrons.js → updateMetalRates()",
    description: "Fetches gold/silver board rates from icspro and stores them",
    handler: updateMetalRates,
  });

  await register({
    key: "interest-processor",
    name: "Interest Processor",
    category: "interest",
    schedule: "0 0 * * *",
    filePath: "routes/interestCron.js → processInterest()",
    description: "Daily interest calculation",
    handler: () => processInterest(false),
  });

  await register({
    key: "bonus-processor",
    name: "Bonus Processor",
    category: "bonus",
    schedule: "0 0 * * *",
    filePath: "routes/interestCron.js → processBonus()",
    description: "Daily bonus calculation",
    handler: () => processBonus(),
  });

await register({
  key: "contest_notifications",
  name: "Contest notifications",
  category: "contest",
  schedule: "* * * * *",
  filePath: "routes/contestNotificationRoutes.js",
  quiet: true,
  handler: () => fireContestNotificationsDue(prisma),
});

  await register({
    key: "gold-rate-notification",
    name: "Gold Rate Push Notification",
    category: "notification",
    schedule: "* * * * *",
    filePath: "utils/goldRateNotification.js → processGoldRateNotification()",
    description: "Every minute; sends push only when time matches the API's notificationTime list",
    quiet: true, // don't log the ~1,400 no-op runs per day
    handler: require("../utils/goldRateNotification").processGoldRateNotification,
  });

  await register({
    key: "customer-special-day",
    name: "Birthday & Anniversary Notifications",
    category: "notification",
    schedule: "0 0 * * *", // 12:00 AM IST (the old file had a test time, "44 20 * * *")
    filePath: "utils/anniversaryCron.js → run()",
    description: "Sends push + WhatsApp wishes to customers whose birthday or anniversary is today",
    handler: require("../utils/anniversaryCron").run,
  });

  

  // ---------- Payment gateway / autopay jobs (routes/mobordersgateway.js) ----------
  // Handlers are required lazily so the route file is loaded after server startup.
  await register({
    key: "gateway-order-reconcile",
    name: "Gateway Order Reconcile",
    category: "payments",
    schedule: "*/2 * * * *",
    filePath: "routes/mobordersgateway.js → reconcilePendingGatewayOrders()",
    description: "Checks pending CCAvenue/PhonePe orders (last 24h) with the gateway, marks paid ones and sends the paid notification",
    quiet: true, // no-op runs (nothing pending) are not logged
    handler: () => require("../routes/mobordersgateway").reconcilePendingGatewayOrders(),
  });

  await register({
    key: "sip-autopay",
    name: "SIP Autopay Debit",
    category: "sip",
    schedule: "0 * * * *",
    filePath: "routes/mobordersgateway.js → runSipAutopayJob()",
    description: "Hourly: triggers PhonePe autopay debits for due SIP installments",
    handler: () => require("../routes/mobordersgateway").runSipAutopayJob({ triggeredBy: "cron" }),
  });

  await register({
    key: "sip-reconcile",
    name: "SIP Debit Reconcile",
    category: "sip",
    schedule: "0 */6 * * *",
    filePath: "routes/mobordersgateway.js → runSipReconcileJob()",
    description: "Every 6 hours: resolves stuck SIP installments against PhonePe",
    handler: () => require("../routes/mobordersgateway").runSipReconcileJob(),
  });

  await register({
    key: "chit-autopay",
    name: "Chit Autopay Debit",
    category: "chit",
    schedule: "0 * * * *",
    filePath: "routes/mobordersgateway.js → runChitAutopayJob()",
    description: "Hourly: triggers PhonePe autopay debits for due chit installments",
    handler: () => require("../routes/mobordersgateway").runChitAutopayJob({ triggeredBy: "cron" }),
  });

   await register({
    key: "sip-upcoming-reminder",
    name: "SIP Upcoming Payment Reminder",
    category: "sip",
    schedule: "30 3 * * *",
    filePath: "routes/mobordersgateway.js → runSipUpcomingReminderJob()",
    description: "Daily at 9 AM IST: sends push + WhatsApp reminders to customers whose SIP auto-debit falls within the next 24 hours",
    handler: () => require("../routes/mobordersgateway").runSipUpcomingReminderJob({ triggeredBy: "cron" }),
  });

  await register({
  key: "chit-upcoming-reminder",
  name: "Chit Upcoming Payment Reminder",
  category: "chit",
  schedule: "30 3 * * *",
  filePath: "routes/mobordersgateway.js → runChitUpcomingReminderJob()",
  description: "Daily at 9 AM IST: sends push + WhatsApp reminders to customers whose chit auto-debit falls within the next 24 hours",
  handler: () => require("../routes/mobordersgateway").runChitUpcomingReminderJob({ triggeredBy: "cron" }),
});

  await register({
    key: "chit-autopay-reconcile",
    name: "Chit Autopay Reconcile",
    category: "chit",
    schedule: "0 */6 * * *",
    filePath: "routes/mobordersgateway.js → runChitAutopayReconcileJob()",
    description: "Every 6 hours: resolves pending chit autopay debits against PhonePe",
    handler: () => require("../routes/mobordersgateway").runChitAutopayReconcileJob(),
  });

  //   await register({
  //   key: "sip-cron",
  //   name: "Digigold SIP Processor",
  //   category: "sip",
  //   schedule: "30 11 * * *",
  //   filePath: "cron/Sipcron.js → run()",
  //   description: "Creates SIP orders and triggers payments for due subscriptions",
  //   handler: require("./Sipcron").run,
  // });
}

module.exports = { registerAllCrons };

/* ======================= server.js changes =======================
   1. DELETE: require("./cron/Sipcron"), the goldRateNotification require + startGoldRateNotificationCron() call,
      the anniversaryCron require + startAnniversaryCron() call, `const cron = require("node-cron")`, and every cron.schedule(...)
      block + the interestCron require at the bottom.
   2. ADD near the top:  const { registerAllCrons } = require("./cron/registerCrons");
   3. In httpServer.listen, after prisma.$connect():

        await prisma.$connect();
        await registerAllCrons();
        console.log("✅ Prisma connected to PostgreSQL successfully");
*/