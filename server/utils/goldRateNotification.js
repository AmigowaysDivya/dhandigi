// const prisma = require("../prisma");
// const { pushNotification } = require("./otpService2");

// const GOLD_RATE_API = "https://dhanbill.dhandigigold.com/api/?url=digigold-rates";
// const TIMEZONE = "Asia/Kolkata";

// // ---- settings ----
// const LOW_WINDOWS = [90, 60, 30, 15, 7]; // largest window that matches wins
// const MOVE_PERCENT = 0.5;                // min change vs yesterday to notify
// const MIN_HISTORY_DAYS = 3;              // no drop/high alerts before this many days of history
// const MAX_SYNC_AGE_MS = 15 * 60 * 1000;  // skip if rates are older than this
// const FALLBACK_TO_RATE_NOTIFICATION = true; // true = no big move -> send your old rate message

// const fmt = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

// function getCurrentTime() {
//   return new Intl.DateTimeFormat("en-GB", {
//     timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hour12: false,
//   }).format(new Date());
// }

// function getCurrentDate() {
//   return new Intl.DateTimeFormat("en-CA", {
//     timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
//   }).format(new Date());
// }

// async function fetchGoldRates() {
//   const response = await fetch(GOLD_RATE_API, {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
//   });
//   if (!response.ok) throw new Error(`Gold rate API failed with status ${response.status}`);
//   const result = await response.json();
//   if (!result?.success) throw new Error("Gold rate API returned success=false");
//   return result;
// }

// function getGoldRateValues(result) {
//   const rates = result?.rates || {};
//   const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
//   return {
//     MCX_24KT: num(rates["24kt_save_gold"]),
//     MCX_22KT: num(rates["22kt_save_gold"]),
//     MCX_18KT: num(rates["18kt_save_gold"]),
//     MCX_FINE_SILVER: num(rates["pure_save_silver"]),
//     MCX_STERLING_SILVER: num(rates["sterling_save_silver"]),
//   };
// }

// // ---------- NEW: history built from saved slot prices ----------
// async function getDailyPrices(today, days = 90) {
//   const rows = await prisma.amigoGoldPriceLog.findMany({
//     where: { date: { lt: today } }, // exclude today
//     orderBy: [{ date: "desc" }, { time: "desc" }],
//     take: days * 6,
//   });
//   const byDate = new Map();
//   for (const r of rows) {
//     const d = byDate.get(r.date);
//     if (!d) byDate.set(r.date, { date: r.date, low: r.price, high: r.price, close: r.price }); // first row = latest slot = close
//     else {
//       d.low = Math.min(d.low, r.price);
//       d.high = Math.max(d.high, r.price);
//     }
//   }
//   return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-days);
// }

// // ---------- NEW: decide drop / high / nothing ----------
// function decide(price, hist) {
//   if (hist.length < MIN_HISTORY_DAYS) return null;

//   for (const d of LOW_WINDOWS) {
//     const w = hist.slice(-d);
//     if (w.length < Math.min(d, MIN_HISTORY_DAYS)) continue;
//     if (price <= Math.min(...w.map((x) => x.low)))
//       return { type: "PRICE_DROP", purpose: "digigold_price_drop", message: `Lowest price in last ${d} days!` };
//   }

//   const prev = hist[hist.length - 1].close;
//   const changePct = ((price - prev) / prev) * 100;
//   if (changePct <= -MOVE_PERCENT)
//     return { type: "PRICE_DROP", purpose: "digigold_price_drop", message: "Best time to save in gold!" };

//   for (const d of LOW_WINDOWS) {
//     const w = hist.slice(-d);
//     if (w.length < Math.min(d, MIN_HISTORY_DAYS)) continue;
//     if (price >= Math.max(...w.map((x) => x.high)))
//       return { type: "PRICE_HIGH", purpose: "digigold_price_high", message: `Highest price in last ${d} days!` };
//   }

//   if (changePct >= MOVE_PERCENT)
//     return { type: "PRICE_HIGH", purpose: "digigold_price_high", message: `Up ₹${fmt(price - prev)} since yesterday.` };

//   return null;
// }

// async function getUsers() {
//   return prisma.amigoUsers.findMany({
//     where: { fcmToken: { not: null }, status: "1" },
//     select: { id: true, fullName: true, fcmToken: true },
//   });
// }

// // ---------- NEW: price drop / high alert ----------
// async function sendPriceAlert(result, notificationTime, alert, price) {
//   const users = await getUsers();
//   console.log(`[Gold Rate] ${alert.type} alert, users: ${users.length}`);
//   if (!users.length) return { type: alert.type, total: 0, success: 0, failed: 0, notificationTime };

//   let success = 0, failed = 0;
//   for (const user of users) {
//     try {
//       const response = await pushNotification({
//         userId: user.id,
//         purpose: alert.purpose,
//         values: {
//           USERNAME: (user.fullName || "").split(" ")[0] || "Customer",
//           PRICE: fmt(price),
//           MESSAGE: alert.message,
//         },
//         data: {
//           type: alert.type.toLowerCase(),
//           notification_time: notificationTime,
//           date: getCurrentDate(),
//           price: String(price),
//         },
//         applicationType: "customer_application",
//         source: { type: "gold_rate_cron", notificationTime },
//       });
//       response?.success ? success++ : failed++;
//     } catch (error) {
//       failed++;
//       console.error(`[Gold Rate] Push failed for user ${user.id}:`, error.message);
//     }
//   }
//   return { type: alert.type, total: users.length, success, failed, notificationTime };
// }

// // ---------- your old notification (unchanged logic) ----------
// async function sendGoldRateNotification(result, notificationTime) {
//   const values = getGoldRateValues(result);
//   const users = await getUsers();
//   console.log(`[Gold Rate] Users found: ${users.length}`);
//   if (!users.length) return { total: 0, success: 0, failed: 0, notificationTime };

//   let success = 0, failed = 0;
//   for (const user of users) {
//     try {
//       const response = await pushNotification({
//         userId: user.id,
//         purpose: "digigold_rate",
//         values: { ...values, USERNAME: user.fullName || "Customer" },
//         data: {
//           type: "gold_rate",
//           notification_time: notificationTime,
//           date: getCurrentDate(),
//           mcx_24kt: String(values.MCX_24KT),
//           mcx_22kt: String(values.MCX_22KT),
//           mcx_18kt: String(values.MCX_18KT),
//           mcx_fine_silver: String(values.MCX_FINE_SILVER),
//           mcx_sterling_silver: String(values.MCX_STERLING_SILVER),
//         },
//         applicationType: "customer_application",
//         source: { type: "gold_rate_cron", notificationTime },
//       });
//       response?.success ? success++ : failed++;
//     } catch (error) {
//       failed++;
//       console.error(`[Gold Rate] Push failed for user ${user.id}:`, error.message);
//     }
//   }
//   return { total: users.length, success, failed, notificationTime };
// }

// // Runs every minute; real work only when current time matches a configured time.
// async function processGoldRateNotification() {
//   const currentTime = getCurrentTime();
//   const result = await fetchGoldRates();

//   const notificationTimes = Array.isArray(result.notificationTime) ? result.notificationTime : [];
//   if (!notificationTimes.length) return { skipped: true, message: "No notificationTime configured" };

//   const matchedTime = notificationTimes.find((t) => String(t).trim() === currentTime);
//   if (!matchedTime) return { skipped: true, message: `No match at ${currentTime}` };

//   // NEW: claim the slot so it can never send twice
//   const date = getCurrentDate();
//   const slotKey = `${date}_${matchedTime}`;
//   try {
//     await prisma.amigoNotificationLog.create({ data: { slotKey } });
//   } catch (e) {
//     if (e.code === "P2002") return { skipped: true, message: "Slot already processed" };
//     throw e;
//   }

//   if (Date.now() - new Date(result.lastSyncedAt).getTime() > MAX_SYNC_AGE_MS)
//     return { skipped: true, message: "Rates are stale, not notifying" };

//   const price = Number(result.rates?.["24kt_save_gold"]) || 0;
//   if (!price) return { skipped: true, message: "No 24KT price" };

//   // NEW: save this slot's price (history for future days)
//   await prisma.amigoGoldPriceLog.upsert({
//     where: { date_time: { date, time: matchedTime } },
//     update: { price },
//     create: { date, time: matchedTime, price },
//   });

//   const hist = await getDailyPrices(date);
//   const alert = decide(price, hist);

//   let summary;
//   if (alert) {
//     summary = await sendPriceAlert(result, matchedTime, alert, price);
//   } else if (FALLBACK_TO_RATE_NOTIFICATION) {
//     summary = { type: "RATE", ...(await sendGoldRateNotification(result, matchedTime)) };
//   } else {
//     return { skipped: true, message: `No alert-worthy move at ${price}` };
//   }

//   await prisma.amigoNotificationLog.update({
//     where: { slotKey },
//     data: { type: summary.type, price, sentCount: summary.success },
//   });
//   return summary; // failed > 0 shows as PARTIAL in your cron manager
// }

// module.exports = { processGoldRateNotification };


const prisma = require("../prisma");
const { pushNotification } = require("./otpService2");

const GOLD_RATE_API = "https://dhanbill.dhandigigold.com/api/?url=digigold-rates";
const TIMEZONE = "Asia/Kolkata";

// ---------------- settings ----------------
const LOW_WINDOWS = [90, 60, 30, 15, 7];     // largest window that matches wins
const MOVE_PERCENT = 0.5;                    // change vs yesterday's close that triggers an alert
const SLOT_MOVE_PERCENT = 0.5;               // change vs previous slot that triggers an alert
const MIN_HISTORY_DAYS = 3;                  // days of history needed for "lowest/highest in N days"
const MAX_SYNC_AGE_MS = 15 * 60 * 1000;      // skip if rates are older than this
const REPEAT_PERCENT = 0.2;                  // skip if same alert type and price moved less than this since the last alert
const FALLBACK_TO_RATE_NOTIFICATION = true;  // true = no alert-worthy move -> send the normal rate message

const fmt = (n) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function getCurrentTime() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date());
}

function getCurrentDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

// async function fetchGoldRates() {
//   const response = await fetch(GOLD_RATE_API, {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
//   });
//   if (!response.ok) throw new Error(`Gold rate API failed with status ${response.status}`);
//   const result = await response.json();
//   if (!result?.success) throw new Error("Gold rate API returned success=false");
//   return result;
// }

async function fetchGoldRates() {
  const MAX_RETRIES = 2;
  const TIMEOUT_MS = 20000;

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(GOLD_RATE_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(
          `Gold rate API failed with status ${response.status}`
        );
      }

      const result = await response.json();

      if (!result?.success) {
        throw new Error("Gold rate API returned success=false");
      }

      return result;
    } catch (error) {
      console.error(
        `[Cron:gold-rate-notification] Gold rate API attempt ${attempt}/${MAX_RETRIES + 1} failed:`,
        error.cause?.code || error.message
      );

      if (attempt === MAX_RETRIES + 1) {
        throw error;
      }

      // Wait 2 seconds before retrying.
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } finally {
      clearTimeout(timeout);
    }
  }
}

function getGoldRateValues(result) {
  const rates = result?.rates || {};
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    MCX_24KT: num(rates["24kt_save_gold"]),
    MCX_22KT: num(rates["22kt_save_gold"]),
    MCX_18KT: num(rates["18kt_save_gold"]),
    MCX_FINE_SILVER: num(rates["pure_save_silver"]),
    MCX_STERLING_SILVER: num(rates["sterling_save_silver"]),
  };
}

// ---------------- price history ----------------

// Price saved at the slot just before this one (yesterday's last slot, or earlier today)
async function getPreviousPrice(date, time) {
  const row = await prisma.amigoGoldPriceLog.findFirst({
    where: { OR: [{ date: { lt: date } }, { date, time: { lt: time } }] },
    orderBy: [{ date: "desc" }, { time: "desc" }],
  });
  return row?.price ?? null;
}

// One row per previous day: { date, low, high, close }, oldest -> newest, excluding today
async function getDailyPrices(today, days = 90) {
  const rows = await prisma.amigoGoldPriceLog.findMany({
    where: { date: { lt: today } },
    orderBy: [{ date: "desc" }, { time: "desc" }],
    take: days * 48,
  });
  const byDate = new Map();
  for (const r of rows) {
    const d = byDate.get(r.date);
    if (!d) byDate.set(r.date, { date: r.date, low: r.price, high: r.price, close: r.price }); // first row = latest slot = close
    else {
      d.low = Math.min(d.low, r.price);
      d.high = Math.max(d.high, r.price);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-days);
}

// ---------------- decide: drop / high / nothing ----------------
function decide(price, hist, prevPrice) {
  // A) lowest / highest in the last N days (needs history)
  if (hist.length >= MIN_HISTORY_DAYS) {
    for (const d of LOW_WINDOWS) {
      const w = hist.slice(-d);
      if (w.length < Math.min(d, MIN_HISTORY_DAYS)) continue;
      if (price <= Math.min(...w.map((x) => x.low)))
        return { type: "PRICE_DROP", purpose: "digigold_price_drop", message: `Lowest price in last ${d} days!` };
    }
    for (const d of LOW_WINDOWS) {
      const w = hist.slice(-d);
      if (w.length < Math.min(d, MIN_HISTORY_DAYS)) continue;
      if (price >= Math.max(...w.map((x) => x.high)))
        return { type: "PRICE_HIGH", purpose: "digigold_price_high", message: `Highest price in last ${d} days!` };
    }
  }

  // B) move since the previous slot (works from the 2nd slot ever saved)
  if (prevPrice) {
    const pct = ((price - prevPrice) / prevPrice) * 100;
    if (pct <= -SLOT_MOVE_PERCENT)
      return {
        type: "PRICE_DROP",
        purpose: "digigold_price_drop",
        message: `Down ₹${fmt(prevPrice - price)} since last update. Best time to save in gold!`,
      };
    if (pct >= SLOT_MOVE_PERCENT)
      return {
        type: "PRICE_HIGH",
        purpose: "digigold_price_high",
        message: `Up ₹${fmt(price - prevPrice)} since last update.`,
      };
  }

  // C) move vs yesterday's close
  if (hist.length >= MIN_HISTORY_DAYS) {
    const prev = hist[hist.length - 1].close;
    const pct = ((price - prev) / prev) * 100;
    if (pct <= -MOVE_PERCENT)
      return { type: "PRICE_DROP", purpose: "digigold_price_drop", message: "Best time to save in gold!" };
    if (pct >= MOVE_PERCENT)
      return { type: "PRICE_HIGH", purpose: "digigold_price_high", message: `Up ₹${fmt(price - prev)} since yesterday.` };
  }

  return null;
}

async function getUsers() {
  return prisma.amigoUsers.findMany({
    where: { fcmToken: { not: null }, status: "1" },
    select: { id: true, fullName: true, fcmToken: true },
  });
}


// async function getUsers() {
//   return prisma.amigoUsers.findMany({
//     where: {
//       id: 47,
//       fcmToken: { not: null },
//       status: "1",
//     },
//     select: { id: true, fullName: true, fcmToken: true },
//   });
// }

// ---------------- send: price drop / high alert ----------------
async function sendPriceAlert(notificationTime, alert, price) {
  const users = await getUsers();
  console.log(`[Gold Rate] ${alert.type} alert, users: ${users.length}`);
  if (!users.length) return { type: alert.type, total: 0, success: 0, failed: 0, notificationTime };

  let success = 0, failed = 0;
  for (const user of users) {
    try {
      const response = await pushNotification({
        userId: user.id,
        purpose: alert.purpose,
        values: {
          USERNAME: (user.fullName || "").split(" ")[0] || "Customer",
          PRICE: fmt(price),
          MESSAGE: alert.message,
        },
        data: {
          type: alert.type.toLowerCase(),
          notification_time: notificationTime,
          date: getCurrentDate(),
          price: String(price),
        },
        applicationType: "customer_application",
        source: { type: "gold_rate_cron", notificationTime },
      });
      response?.success ? success++ : failed++; 
    } catch (error) {
      failed++;
      console.error(`[Gold Rate] Push failed for user ${user.id}:`, error.message);
    }
  }
  return { type: alert.type, total: users.length, success, failed, notificationTime };
}

// ---------------- send: normal rate notification (your old one) ----------------
const TEST_MODE = true;      // set false for production
const TEST_USER_ID = 71;

async function sendGoldRateNotification(result, notificationTime, isFirstNotification) {
  const values = getGoldRateValues(result);
  const users = await getUsers();
  console.log(`[Gold Rate] Users found: ${users.length}`);
  if (!users.length) return { total: 0, success: 0, failed: 0, notificationTime };

  const purpose = isFirstNotification ? "digigold_rate" : "digigold_current_rate";

  console.log(`[Gold Rate] Selected template: ${purpose}`);

  let success = 0, failed = 0;
  for (const user of users) {
    try {
      const response = await pushNotification({
        userId: user.id,
        purpose,
        values: { ...values, USERNAME: user.fullName || "Customer" },
        data: {
          type: "gold_rate",
          notification_time: notificationTime,
          date: getCurrentDate(),
          MCX_24KT: String(values.MCX_24KT),
          MCX_22KT: String(values.MCX_22KT),
          MCX_18KT: String(values.MCX_18KT),
          MCX_FINE_SILVER: String(values.MCX_FINE_SILVER),
          MCX_STERLING_SILVER: String(values.MCX_STERLING_SILVER),
        },
        applicationType: "customer_application",
        source: { type: "gold_rate_cron", notificationTime },
      });
      response?.success ? success++ : failed++;
    } catch (error) {
      failed++;
      console.error(`[Gold Rate] Push failed for user ${user.id}:`, error.message);
    }
  }
  return { total: users.length, success, failed, notificationTime, purpose };
}

async function processGoldRateNotification() {
  const currentTime = getCurrentTime();
  const result = await fetchGoldRates();

  const notificationTimes = Array.isArray(result.notificationTime) ? result.notificationTime : [];
  if (!notificationTimes.length) return { skipped: true, message: "No notificationTime configured" };

  const matchedTime = notificationTimes.find((t) => String(t).trim() === currentTime);
  if (!matchedTime) return { skipped: true, message: `No match at ${currentTime}` };

  const sortedNotificationTimes = notificationTimes.map((t) => String(t).trim()).sort((a, b) => {
    const [ah, am] = a.split(":").map(Number);
    const [bh, bm] = b.split(":").map(Number);

    return (ah * 60 + am) - (bh * 60 + bm);
  });

  const isFirstNotification = String(matchedTime).trim() === sortedNotificationTimes[0];

  // claim the slot so it can never send twice
  const date = getCurrentDate();
  const slotKey = `${date}_${matchedTime}`;
  try {
    await prisma.amigoNotificationLog.create({ data: { slotKey } });
  } catch (e) {
    if (e.code === "P2002") return { skipped: true, message: "Slot already processed" };
    throw e;
  }

  if (Date.now() - new Date(result.lastSyncedAt).getTime() > MAX_SYNC_AGE_MS)
    return { skipped: true, message: "Rates are stale, not notifying" };

  const price = Number(result.rates?.["24kt_save_gold"]) || 0;
  if (!price) return { skipped: true, message: "No 24KT price" };

  // read the previous slot BEFORE saving this one
  const prevPrice = await getPreviousPrice(date, matchedTime);

  // save this slot's price (history for later slots and days)
  await prisma.amigoGoldPriceLog.upsert({
    where: { date_time: { date, time: matchedTime } },
    update: { price },
    create: { date, time: matchedTime, price },
  });

  const hist = await getDailyPrices(date);
  let alert = decide(price, hist, prevPrice);

  // don't repeat the same alert if the price barely moved since the last one sent
  if (alert) {
    const last = await prisma.amigoNotificationLog.findFirst({
      where: { type: alert.type },
      orderBy: { id: "desc" },
    });
    if (last?.price && (Math.abs(price - last.price) / last.price) * 100 < REPEAT_PERCENT) alert = null;
  }

  // 1. Always send the normal rate notification.
  const rateSummary = await sendGoldRateNotification(
    result,
    matchedTime,
    isFirstNotification
  );

  // 2. Send price alert additionally, if applicable.
  let alertSummary = null;

  if (alert) {
    alertSummary = await sendPriceAlert(matchedTime, alert, price);
  }

  const totalSuccess = rateSummary.success + (alertSummary?.success || 0);

  await prisma.amigoNotificationLog.update({
    where: { slotKey },
    data: { 
      type: alert?.type ?? "RATE",
      price, 
      sentCount: totalSuccess
    },
  });
  return {
    rateNotification: rateSummary,
    priceAlert: alertSummary,
  };
}

module.exports = { processGoldRateNotification, sendGoldRateNotification };