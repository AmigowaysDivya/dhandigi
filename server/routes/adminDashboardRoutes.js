// routes/adminDashboardRoutes.js  (auto-loaded by server.js → GET /api/admin/dashboard/overview?range=today)
const express = require("express");
const router = express.Router();
const { Prisma } = require("@prisma/client");
const prisma = require("../prisma");
const {requireAdminAuth}  = require("../middleware/adminAuth"); // same placeholder as the cron routes

router.use("/admin/dashboard", requireAdminAuth);

// amigo_withdrawal_requests.withdrawal_status: confirm which value means "pending" in your data
const WITHDRAW_PENDING = 0;

/* ───────────────────────── helpers ───────────────────────── */
const num = (v) => (v == null ? 0 : Number(v));
const D = (v) => (v instanceof Date ? v : new Date(v)); // accept Date | ISO string | timestamp
const sod = (v = new Date()) => { const d = D(v); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }; // IST (process.env.TZ)
const addDays = (v, n) => { const x = new Date(D(v)); x.setDate(x.getDate() + n); return x; };
const dateOnly = (v) => { const d = D(v); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); }; // for @db.Date columns
const ymd = (v) => { const d = D(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// Prisma stores DateTime as UTC "timestamp without tz" → send explicit UTC text
const ts = (v) => Prisma.sql`${D(v).toISOString().slice(0, 19).replace("T", " ")}::timestamp`;
const rawRange = (col, r) =>
  r && r.from
    ? Prisma.sql`AND ${Prisma.raw(`"${col}"`)} >= ${ts(r.from)} AND ${Prisma.raw(`"${col}"`)} < ${ts(r.to)}`
    : Prisma.empty;
const ormRange = (field, r) => (r && r.from ? { [field]: { gte: r.from, lt: r.to } } : {});
// text → numeric safely (amount columns stored as VARCHAR)
const NUM = (c) => Prisma.raw(`CASE WHEN "${c}" ~ '^[0-9]+$|^[0-9]+[.][0-9]+$' THEN "${c}"::numeric END`);
const delta = (cur, prev) => (prev ? ((cur - prev) / prev) * 100 : null);

function getRange(key) {
  const today = sod();
  const tomorrow = addDays(today, 1);
  let from, to, label;
  switch (key) {
    case "yesterday": from = addDays(today, -1); to = today; label = "Yesterday"; break;
    case "week":      from = addDays(today, -6); to = tomorrow; label = "Last 7 days"; break;
    case "month":     from = new Date(today.getFullYear(), today.getMonth(), 1); to = tomorrow; label = "This month"; break;
    case "all":       return { key: "all", label: "All time", from: null, to: null, prev: null };
    default:          key = "today"; from = today; to = tomorrow; label = "Today";
  }
  let prev;
  if (key === "month") {
    const pf = new Date(from.getFullYear(), from.getMonth() - 1, 1);
    prev = { from: pf, to: new Date(pf.getTime() + (to - from)) };
  } else {
    prev = { from: new Date(from.getTime() - (to - from)), to: from };
  }
  return { key, label, from, to, prev };
}

/* ───────────────────────── queries ───────────────────────── */
async function digiSummary(r) {
  const rows = await prisma.$queryRaw`
    SELECT order_type AS "orderType", metal_type AS "metalType",
           COUNT(*)::int AS orders,
           COALESCE(SUM(COALESCE(total_amount, amount)),0)::float AS gross,
           COALESCE(SUM(gold_grams),0)::float AS grams
    FROM digigold_orders
    WHERE payment_status = 'success' ${rawRange("order_date", r)}
    GROUP BY 1, 2`;
  const byType = {};
  let inflow = 0, payouts = 0, inflowOrders = 0, payoutOrders = 0;
  for (const x of rows) {
    const t = (byType[x.orderType] ||= { orders: 0, gross: 0, grams: 0 });
    t.orders += x.orders; t.gross += x.gross; t.grams += x.grams;
    if (x.orderType === "sell") { payouts += x.gross; payoutOrders += x.orders; }
    else { inflow += x.gross; inflowOrders += x.orders; }
  }
  return { inflow, payouts, inflowOrders, payoutOrders, byType };
}

async function chitSummary(r) {
  const where = r && r.from ? { paidDate: { gte: dateOnly(r.from), lt: dateOnly(r.to) } } : {};
  const a = await prisma.amigoChitTransaction.aggregate({ where, _sum: { amount: true }, _count: { _all: true } });
  return { amount: num(a._sum.amount), count: a._count._all };
}

async function storeSummary(r) {
  const [row] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS orders, COALESCE(SUM(${NUM("total")}),0)::float AS revenue
    FROM amigo_orders WHERE 1=1 ${rawRange("created", r)}`;
  return { orders: row?.orders || 0, revenue: row?.revenue || 0 };
}

function trendWindow(r) {
  const tomorrow = addDays(sod(), 1);
  if (r.key === "week" || r.key === "month") return { from: r.from, to: r.to };
  if (r.key === "all") return { from: addDays(tomorrow, -30), to: tomorrow };
  return { from: addDays(r.to, -7), to: r.to };
}

/* ───────────── live rates: MCX + MJDTA (ICSPRO) ───────────── */
// let tickerCache = { t: 0, data: null };
// const TICKER_TTL = 30 * 1000;

// const GOLD_KARATS = ["24KT", "22KT", "18KT", "14KT", "9KT"];
// const SILVER_KEYS = [["fineSilver", "Silver Fine"], ["sterlingSilver", "Silver Sterling"]];

// function buildRateGroup(src, prefix) {
//   const items = [];
//   if (!src) return { items, updatedAt: null };
//   for (const k of GOLD_KARATS) {
//     if (src.gold?.[k] == null) continue;
//     items.push({ key: `${prefix}-gold-${k}`, label: `Gold ${k}`, metal: "gold", buy: num(src.gold[k]), sell: num(src.sell?.gold?.[k]) });
//   }
//   for (const [k, label] of SILVER_KEYS) {
//     if (src.silver?.[k] == null) continue;
//     items.push({ key: `${prefix}-silver-${k}`, label, metal: "silver", buy: num(src.silver[k]), sell: num(src.sell?.silver?.[k]) });
//   }
//   return { items, updatedAt: src.updatedAt || null };
// }

// router.get("/admin/dashboard/ticker", async (req, res) => {
//   try {
//     if (!req.query.refresh && tickerCache.data && Date.now() - tickerCache.t < TICKER_TTL) {
//       return res.json({ success: true, data: tickerCache.data });
//     }

//     const rateRes = await fetch("https://dhanbill.dhandigigold.com/api/?url=digigold-rates", {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
//     });
//     const j = await rateRes.json();
//     if (!rateRes.ok || !j.success) throw new Error(j.error || `ICSPRO request failed (${rateRes.status})`);

//     const mcx = buildRateGroup(j.rates?.mcx, "mcx");
//     const mjdta = buildRateGroup(j.rates?.mjdta, "mjdta");

//     const data = {
//       items: mcx.items,                 // ticker keeps using MCX
//       updatedAt: mcx.updatedAt,
//       lastSyncedAt: j.lastSyncedAt || null,
//       groups: {
//         mcx:   { label: "MCX",   ...mcx },
//         mjdta: { label: "MJDTA", ...mjdta },
//       },
//     };
//     tickerCache = { t: Date.now(), data };
//     res.json({ success: true, data });
//   } catch (e) {
//     console.error("[Dashboard ticker] error:", e);
//     if (tickerCache.data) return res.json({ success: true, data: tickerCache.data, stale: true });
//     res.status(500).json({ success: false, error: e.message });
//   }
// });

/* ───────────── live rates (ICSPRO digigold-rates) ───────────── */
let liveCache = { t: 0, data: null };
const LIVE_TTL = 30 * 1000;

const KARATS = ["24", "22", "18", "14", "9"];
const SILVERS = [["pure", "Silver Pure"], ["sterling", "Silver Sterling"]];

async function fetchLiveRates(force) {
  if (!force && liveCache.data && Date.now() - liveCache.t < LIVE_TTL) return liveCache.data;

  const resp = await fetch("https://dhanbill.dhandigigold.com/api/?url=digigold-rates", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
  });
  const j = await resp.json();
  if (!resp.ok || !j.success) throw new Error(j.error || `ICSPRO request failed (${resp.status})`);

  const R = j.rates || {};
  const S = j.sources || {};
  const items = [];

  for (const k of KARATS) {
    const buy = R[`${k}kt_save_gold`], sell = R[`${k}kt_sell_gold`];
    if (buy == null && sell == null) continue;
    items.push({ key: `gold-${k}KT`, label: `Gold ${k}KT`, metal: "gold", buy: num(buy), sell: num(sell), source: S[`${k}kt`] || null });
  }
  for (const [id, label] of SILVERS) {
    const buy = R[`${id}_save_silver`], sell = R[`${id}_sell_silver`];
    if (buy == null && sell == null) continue;
    items.push({ key: `silver-${id}`, label, metal: "silver", buy: num(buy), sell: num(sell), source: S[`${id}_silver`] || null });
  }

  // group by source (mcx / mjdta / manual) so existing ticker code using `groups` keeps working
  const groups = {};
  for (const it of items) {
    const g = it.source || "other";
    (groups[g] ||= { label: g.toUpperCase(), items: [], updatedAt: j.lastSyncedAt || null }).items.push(it);
  }

  const data = {
    items,
    updatedAt: j.lastSyncedAt || null,
    lastSyncedAt: j.lastSyncedAt || null,
    notificationTime: j.notificationTime || [],
    groups,
  };
  liveCache = { t: Date.now(), data };
  return data;
}

const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");

router.get("/admin/dashboard/ticker", async (req, res) => {
  try {
    res.json({ success: true, data: await fetchLiveRates(!!req.query.refresh) });
  } catch (e) {
    console.error("[Dashboard ticker] error:", e);
    if (liveCache.data) return res.json({ success: true, data: liveCache.data, stale: true });
    res.status(500).json({ success: false, error: e.message });
  }
});


async function trend(r) {
  const w = trendWindow(r);
  const [digi, chit] = await Promise.all([
    prisma.$queryRaw`
      SELECT to_char((order_date AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date,'YYYY-MM-DD') AS d,
        COALESCE(SUM(CASE WHEN order_type <> 'sell' THEN COALESCE(total_amount, amount) ELSE 0 END),0)::float AS inflow,
        COALESCE(SUM(CASE WHEN order_type = 'sell' THEN COALESCE(total_amount, amount) ELSE 0 END),0)::float AS payouts
      FROM digigold_orders
      WHERE payment_status = 'success' AND order_date >= ${ts(w.from)} AND order_date < ${ts(w.to)}
      GROUP BY 1`,
    prisma.$queryRaw`
      SELECT to_char("paidDate",'YYYY-MM-DD') AS d, COALESCE(SUM(amount),0)::float AS chit
      FROM amigo_chit_transaction
      WHERE "paidDate" >= ${ymd(w.from)}::date AND "paidDate" < ${ymd(w.to)}::date
      GROUP BY 1`,
  ]);
  const map = new Map();
  for (let d = new Date(w.from); d < w.to; d = addDays(d, 1)) map.set(ymd(d), { date: ymd(d), inflow: 0, payouts: 0, chit: 0 });
  digi.forEach((x) => map.has(x.d) && Object.assign(map.get(x.d), { inflow: x.inflow, payouts: x.payouts }));
  chit.forEach((x) => map.has(x.d) && (map.get(x.d).chit = x.chit));
  return [...map.values()];
}

async function dbRates() {
  const [current, hist] = await Promise.all([
    prisma.metalRate.findMany({ select: { metalType: true, rate: true, sellRate: true, updatedAt: true } }),
    prisma.metalRateHistory.findMany({
      where: { recordedAt: { gte: addDays(sod(), -14) } },
      orderBy: { recordedAt: "asc" },
      select: { metalType: true, rate: true, recordedAt: true },
    }),
  ]);
  const out = {};
  for (const m of current) out[m.metalType] = { rate: num(m.rate), sellRate: num(m.sellRate), updatedAt: m.updatedAt, history: [] };
  const perDay = {};
  for (const h of hist) (perDay[h.metalType] ||= {})[ymd(h.recordedAt)] = num(h.rate); // last value per day wins
  for (const [metal, days] of Object.entries(perDay)) {
    out[metal] ||= { rate: 0, sellRate: 0, updatedAt: null, history: [] };
    out[metal].history = Object.keys(days).sort().map((k) => days[k]);
  }
  return out;
}

async function rates() {
  try {
    const live = await fetchLiveRates();
    const out = {};
    for (const it of live.items) {
      out[it.label] = {
        rate: it.buy,
        sellRate: it.sell,
        updatedAt: live.lastSyncedAt,
        source: it.source,
        history: [],
      };
    }
    if (Object.keys(out).length) return out;
  } catch (e) {
    console.error("[Dashboard rates] live fetch failed, using DB:", e.message);
  }
  return dbRates(); // fallback to metal_rates table
}

/* ───────────────────────── endpoint ───────────────────────── */
const cache = new Map();
const TTL = 30 * 1000;

router.get("/admin/dashboard/overview", async (req, res) => {
  try {
    const r = getRange(String(req.query.range || "today"));
    const hit = cache.get(r.key);
    if (!req.query.refresh && hit && Date.now() - hit.t < TTL) return res.json({ success: true, data: hit.data });

    const today = sod();
    const dToday = dateOnly(today);
    const dWeek = dateOnly(addDays(today, 7));

    const [
      digi, digiPrev, chit, chitPrev, store, storePrev, trendData, rateData,
      payStatus, storeStatus,
      usersTotal, usersByStatus, usersNew, usersNewPrev, usersNewBySource,
      walletGroups, walletBonus,
      sipStatus, sipLife, sipDue, sipUpcoming,
      chitOrdersTotal, chitOrdersActive, chitOrdersNew,
      withdrawRows,
      recentOrders, recentSignups, recentChit, crons,
    ] = await Promise.all([
      digiSummary(r), r.prev ? digiSummary(r.prev) : null,
      chitSummary(r), r.prev ? chitSummary(r.prev) : null,
      storeSummary(r), r.prev ? storeSummary(r.prev) : null,
      trend(r), rates(),
      prisma.digigoldOrder.groupBy({ by: ["paymentStatus"], where: ormRange("orderDate", r), _count: { _all: true } }),
      prisma.amigoOrders.groupBy({ by: ["orderStatus"], where: ormRange("created", r), _count: { _all: true } }),

      prisma.amigoUsers.count(),
      prisma.amigoUsers.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.amigoUsers.count({ where: ormRange("created", r) }),
      r.prev ? prisma.amigoUsers.count({ where: ormRange("created", r.prev) }) : null,
      prisma.amigoUsers.groupBy({ by: ["source"], where: ormRange("created", r), _count: { _all: true } }),

      prisma.digiWalletTransaction.groupBy({ by: ["metalType", "creditType"], _sum: { goldGrams: true, amount: true } }),
      prisma.digiWalletTransaction.groupBy({
        by: ["txnType"],
        where: { creditType: "credit", txnType: { not: "wallet_amount" }, ...ormRange("createdAt", r) },
        _sum: { amount: true, goldGrams: true }, _count: { _all: true },
      }),

      prisma.digigoldSipSubscription.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.digigoldSipSubscription.aggregate({ _sum: { totalAmountPaid: true, totalGramsAccumulated: true } }),
      prisma.digigoldSipSubscription.aggregate({ where: { status: "active", nextDueDate: { lte: dToday } }, _count: { _all: true }, _sum: { totalAmount: true } }),
      prisma.digigoldSipSubscription.aggregate({ where: { status: "active", nextDueDate: { gt: dToday, lte: dWeek } }, _count: { _all: true }, _sum: { totalAmount: true } }),

      prisma.amigoChitOrder.count(),
      prisma.amigoChitOrder.count({ where: { status: "1" } }),
      prisma.amigoChitOrder.count({ where: ormRange("createdAt", r) }),

      prisma.$queryRaw`
        SELECT withdrawal_status AS status, COUNT(*)::int AS count, COALESCE(SUM(${NUM("amount")}),0)::float AS amount
        FROM amigo_withdrawal_requests GROUP BY 1`,

      prisma.digigoldOrder.findMany({
        take: 8, orderBy: { orderDate: "desc" },
        select: { id: true, orderNo: true, orderType: true, metalType: true, amount: true, totalAmount: true, goldGrams: true, paymentStatus: true, orderDate: true, user: { select: { fullName: true, phoneNumber: true, phoneCode: true } } },
      }),
      prisma.amigoUsers.findMany({ take: 6, orderBy: { id: "desc" }, select: { id: true, fullName: true, phoneNumber: true, phoneCode: true, created: true, source: true } }),
      prisma.amigoChitTransaction.findMany({
        take: 6, orderBy: { id: "desc" },
        select: { id: true, amount: true, paidDate: true, chitOrder: { select: { passbookNumber: true, user: { select: { fullName: true } } } } },
      }),
    //   prisma.amigoCronRegistry.findMany({ orderBy: { id: "asc" }, select: { key: true, name: true, isEnabled: true, isRunning: true, lastStatus: true, lastRunAt: true, stopReason: true } }),
    ]);

    /* wallet holdings (net = credits − debits) */
    const wallet = {};
    for (const g of walletGroups) {
      const m = (wallet[g.metalType] ||= { grams: 0, amount: 0 });
      const sign = g.creditType === "credit" ? 1 : -1;
      m.grams += sign * num(g._sum.goldGrams);
      m.amount += sign * num(g._sum.amount);
    }

    const pending = withdrawRows.find((x) => x.status === WITHDRAW_PENDING);
    const failedPayments = payStatus.find((x) => x.paymentStatus === "failed")?._count._all || 0;
    const staleRate = Object.values(rateData).some((x) => x.updatedAt && Date.now() - D(x.updatedAt) > 26 * 3600 * 1000);

    /* alerts */
    const alerts = [];
    // const failedCrons = crons.filter((c) => c.lastStatus === "FAILED");
    // const stoppedCrons = crons.filter((c) => !c.isEnabled);
    // if (failedCrons.length) alerts.push({ level: "critical", title: `${failedCrons.length} cron job(s) failed on last run`, detail: failedCrons.map((c) => c.name).join(", ") });
    // if (stoppedCrons.length) alerts.push({ level: "warning", title: `${stoppedCrons.length} cron job(s) stopped`, detail: stoppedCrons.map((c) => c.name).join(", ") });
    if (pending?.count) alerts.push({ level: "warning", title: `${pending.count} pending withdrawal request(s)`, detail: null });
    if (failedPayments) alerts.push({ level: "warning", title: `${failedPayments} failed payment(s) in selected period`, detail: null });
    if (staleRate) alerts.push({ level: "critical", title: "Metal rates not updated in over 24 hours", detail: null });
    if (sipDue._count._all) alerts.push({ level: "info", title: `${sipDue._count._all} SIP installment(s) due`, detail: null });

    const data = {
      range: { key: r.key, label: r.label, from: r.from, to: r.to },
      generatedAt: new Date(),
      alerts,
      digigold: {
        ...digi,
        inflowDelta: digiPrev ? delta(digi.inflow, digiPrev.inflow) : null,
        payoutsDelta: digiPrev ? delta(digi.payouts, digiPrev.payouts) : null,
        paymentStatus: payStatus.map((x) => ({ status: x.paymentStatus, count: x._count._all })),
      },
      chit: {
        collection: chit.amount, count: chit.count,
        delta: chitPrev ? delta(chit.amount, chitPrev.amount) : null,
        ordersTotal: chitOrdersTotal, ordersActive: chitOrdersActive, ordersNew: chitOrdersNew,
      },
      store: {
        ...store,
        delta: storePrev ? delta(store.revenue, storePrev.revenue) : null,
        statuses: storeStatus.map((x) => ({ status: x.orderStatus, count: x._count._all })),
      },
      members: {
        total: usersTotal,
        active: usersByStatus.find((x) => x.status === "1")?._count._all || 0,
        newInRange: usersNew,
        delta: usersNewPrev != null ? delta(usersNew, usersNewPrev) : null,
        newBySource: usersNewBySource.map((x) => ({ source: x.source || "unknown", count: x._count._all })),
      },
      wallet: {
        holdings: wallet,
        bonus: walletBonus.map((x) => ({ type: x.txnType, amount: num(x._sum.amount), grams: num(x._sum.goldGrams), count: x._count._all })),
      },
      sip: {
        byStatus: sipStatus.map((x) => ({ status: x.status, count: x._count._all })),
        lifetimePaid: num(sipLife._sum.totalAmountPaid),
        lifetimeGrams: num(sipLife._sum.totalGramsAccumulated),
        dueNow: { count: sipDue._count._all, amount: num(sipDue._sum.totalAmount) },
        next7Days: { count: sipUpcoming._count._all, amount: num(sipUpcoming._sum.totalAmount) },
      },
      withdrawals: { pendingCount: pending?.count || 0, pendingAmount: pending?.amount || 0 },
      rates: rateData,
      trend: trendData,
      recent: {
        orders: recentOrders.map((o) => ({ id: o.id, orderNo: o.orderNo, type: o.orderType, metal: o.metalType, amount: num(o.totalAmount ?? o.amount), grams: num(o.goldGrams), status: o.paymentStatus, date: o.orderDate, customer: o.user?.fullName || "—", phone: o.user?.phoneNumber || "", phoneCode: o.user?.phoneCode || "", phoneCode: o.user?.phoneCode || "" })),
        signups: recentSignups.map((u) => ({ id: u.id, name: u.fullName || "—", phone: u.phoneNumber || "", phoneCode: u.phoneCode || "", date: u.created, source: u.source })),
        chit: recentChit.map((c) => ({ id: c.id, amount: num(c.amount), date: c.paidDate, customer: c.chitOrder?.user?.fullName || "—", passbook: c.chitOrder?.passbookNumber || "" })),
      },
      crons,
    };

    cache.set(r.key, { t: Date.now(), data });
    res.json({ success: true, data });
  } catch (e) {
    console.error("[Dashboard] error:", e);
    res.status(500).json({ success: false, error: e.message });
  }
});

/* ───────────── drill-down lists ───────────── */
const PAGE = 25;

const userMap = async (ids) => {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  const us = await prisma.amigoUsers.findMany({
    where: { id: { in: list } },
    select: { id: true, fullName: true, phoneNumber: true, phoneCode: true },
  });
  return Object.fromEntries(us.map((u) => [u.id, u]));
};

router.get("/admin/dashboard/details", async (req, res) => {
  try {
    const q = req.query;
    const r = getRange(String(q.range || "today"));
    const type = String(q.type || "");
    const page = Math.max(1, parseInt(q.page) || 1);
    const skip = (page - 1) * PAGE;
    let out;

    switch (type) {
      case "digigold": {
        const where = { ...ormRange("orderDate", r) };
        if (q.scope === "inflow") { where.paymentStatus = "success"; where.orderType = { not: "sell" }; }
        if (q.scope === "payout") { where.paymentStatus = "success"; where.orderType = "sell"; }
        if (q.orderType) { where.orderType = String(q.orderType); where.paymentStatus = "success"; }
        if (q.paymentStatus) where.paymentStatus = String(q.paymentStatus);

        const [total, rows] = await Promise.all([
          prisma.digigoldOrder.count({ where }),
          prisma.digigoldOrder.findMany({
            where, skip, take: PAGE, orderBy: { orderDate: "desc" },
            select: { id: true, orderNo: true, orderType: true, metalType: true, amount: true, totalAmount: true, goldGrams: true, paymentStatus: true, orderDate: true, user: { select: { fullName: true, phoneNumber: true, phoneCode: true } } },
          }),
        ]);
        out = {
          total,
          columns: [
            { key: "orderNo", label: "Order" }, { key: "customer", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" },
            { key: "type", label: "Type" }, { key: "metal", label: "Metal" },
            { key: "amount", label: "Amount", type: "money", right: true },
            { key: "grams", label: "Weight", type: "grams", right: true },
            { key: "status", label: "Status", type: "status" }, { key: "date", label: "Date", type: "date" },
          ],
          rows: rows.map((o) => ({ id: o.id, orderNo: o.orderNo, customer: o.user?.fullName || "—", phone: o.user?.phoneNumber || "", phoneCode: o.user?.phoneCode || "", type: o.orderType, metal: o.metalType, amount: num(o.totalAmount ?? o.amount), grams: num(o.goldGrams), status: o.paymentStatus, date: o.orderDate })),
        };
        break;
      }

      case "chit": {
        const where = r.from ? { paidDate: { gte: dateOnly(r.from), lt: dateOnly(r.to) } } : {};
        const [total, rows] = await Promise.all([
          prisma.amigoChitTransaction.count({ where }),
          prisma.amigoChitTransaction.findMany({
            where, skip, take: PAGE, orderBy: { id: "desc" },
            select: { id: true, amount: true, paidDate: true, dueDate: true, collectedBy: true, chitOrder: { select: { passbookNumber: true, user: { select: { fullName: true, phoneNumber: true, phoneCode: true } } } } },
          }),
        ]);
        out = {
          total,
          columns: [
            { key: "passbook", label: "Passbook" }, { key: "customer", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" },
            { key: "amount", label: "Amount", type: "money", right: true },
            { key: "dueDate", label: "Due", type: "day" }, { key: "paidDate", label: "Paid", type: "day" },
            { key: "collectedBy", label: "Collected by" },
          ],
          rows: rows.map((c) => ({ id: c.id, passbook: c.chitOrder?.passbookNumber || "—", customer: c.chitOrder?.user?.fullName || "—", phone: c.chitOrder?.user?.phoneNumber || "", phoneCode: c.chitOrder?.user?.phoneCode || "", amount: num(c.amount), dueDate: c.dueDate, paidDate: c.paidDate, collectedBy: c.collectedBy })),
        };
        break;
      }

      case "members": {
        const where = { ...ormRange("created", r) };
        if (q.source) where.source = String(q.source) === "unknown" ? null : String(q.source).toUpperCase();
        const [total, rows] = await Promise.all([
          prisma.amigoUsers.count({ where }),
          prisma.amigoUsers.findMany({
            where, skip, take: PAGE, orderBy: { id: "desc" },
            select: { id: true, customerId: true, fullName: true, phoneNumber: true, phoneCode: true, email: true, source: true, status: true, created: true },
          }),
        ]);
        out = {
          total,
          columns: [
            { key: "customerId", label: "Customer ID" }, { key: "name", label: "Name" }, { key: "phone", label: "Phone", type: "phone" },
            { key: "email", label: "Email" }, { key: "source", label: "Source" },
            { key: "status", label: "Status", type: "status" }, { key: "date", label: "Joined", type: "date" },
          ],
          rows: rows.map((u) => ({ id: u.id, customerId: u.customerId || "—", name: u.fullName || "—", phone: u.phoneNumber || "", phoneCode: u.phoneCode || "", email: u.email || "—", source: u.source || "—", status: u.status === "1" ? "active" : "inactive", date: u.created })),
        };
        break;
      }

      case "store": {
        const where = { ...ormRange("created", r) };
        if (q.status) where.orderStatus = String(q.status);
        const [total, rows] = await Promise.all([
          prisma.amigoOrders.count({ where }),
          prisma.amigoOrders.findMany({
            where, skip, take: PAGE, orderBy: { id: "desc" },
            select: { id: true, orderNumber: true, userId: true, total: true, orderStatus: true, paymentType: true, created: true },
          }),
        ]);
        const users = await userMap(rows.map((o) => o.userId));
        out = {
          total,
          columns: [
            { key: "orderNo", label: "Order" }, { key: "customer", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" },
            { key: "amount", label: "Total", type: "money", right: true }, { key: "payment", label: "Payment" },
            { key: "status", label: "Status", type: "status" }, { key: "date", label: "Date", type: "date" },
          ],
          rows: rows.map((o) => ({ id: o.id, orderNo: o.orderNumber || `#${o.id}`, customer: users[o.userId]?.fullName || "—", phone: users[o.userId]?.phoneNumber || "", phoneCode: users[o.userId]?.phoneCode || "", amount: num(o.total), payment: o.paymentType, status: o.orderStatus, date: o.created })),
        };
        break;
      }

      case "withdrawals": {
        const where = { withdrawalStatus: WITHDRAW_PENDING };
        const [total, rows] = await Promise.all([
          prisma.amigoWithdrawalRequests.count({ where }),
          prisma.amigoWithdrawalRequests.findMany({ where, skip, take: PAGE, orderBy: { id: "desc" } }),
        ]);
        const users = await userMap(rows.map((w) => w.userId));
        out = {
          total,
          columns: [
            { key: "id", label: "Request" }, { key: "customer", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" },
            { key: "amount", label: "Amount", type: "money", right: true }, { key: "date", label: "Requested", type: "date" },
          ],
          rows: rows.map((w) => ({ id: w.id, customer: users[w.userId]?.fullName || "—", phone: users[w.userId]?.phoneNumber || "", phoneCode: users[w.userId]?.phoneCode || "", amount: num(w.amount), date: w.created })),
        };
        break;
      }

      case "sip": {
        const where = q.status ? { status: String(q.status) } : {};
        const [total, rows] = await Promise.all([
          prisma.digigoldSipSubscription.count({ where }),
          prisma.digigoldSipSubscription.findMany({
            where, skip, take: PAGE, orderBy: { id: "desc" },
            select: { id: true, planName: true, metalType: true, frequency: true, totalAmount: true, paidInstallments: true, totalInstallments: true, nextDueDate: true, status: true, user: { select: { fullName: true, phoneNumber: true, phoneCode: true } } },
          }),
        ]);
        out = {
          total,
          columns: [
            { key: "customer", label: "Customer" }, { key: "phone", label: "Phone", type: "phone" }, { key: "plan", label: "Plan" },
            { key: "metal", label: "Metal" }, { key: "frequency", label: "Frequency" },
            { key: "amount", label: "Installment", type: "money", right: true },
            { key: "progress", label: "Paid" }, { key: "nextDue", label: "Next due", type: "day" },
            { key: "status", label: "Status", type: "status" },
          ],
          rows: rows.map((s) => ({ id: s.id, customer: s.user?.fullName || "—", phone: s.user?.phoneNumber || "", phoneCode: s.user?.phoneCode || "", plan: s.planName || "—", metal: s.metalType, frequency: s.frequency, amount: num(s.totalAmount), progress: `${s.paidInstallments}/${s.totalInstallments}`, nextDue: s.nextDueDate, status: s.status })),
        };
        break;
      }

      default:
        return res.status(400).json({ success: false, error: "Unknown detail type" });
    }

    res.json({ success: true, data: { ...out, page, pageSize: PAGE } });
  } catch (e) {
    console.error("[Dashboard details] error:", e);
    res.status(500).json({ success: false, error: e.message });
  }
});

module.exports = router;