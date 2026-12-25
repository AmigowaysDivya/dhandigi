const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

// product filter  ->  metal
const PRODUCT_METAL = { digigold: "GOLD", digisilver: "SILVER" };

// type filter  ->  digigoldOrder.orderType values
// (buy_gold lives in amigoOrders, sip subscriptions in digigoldSipSubscription)
const TYPE_ORDER_TYPES = {
  quick_saving: ["save"],
  sip: ["sip"],
  sell: ["sell"],
};
const ORDER_TABLE_TYPES = ["save", "sip", "sell"];

const BONUS_TXN_TYPES = ["welcome_bonus", "offer_bonus", "referral_bonus", "spin_bonus"];

const USER_SELECT = {
  id: true,
  customerId: true,
  fullName: true,
  phoneNumber: true,
  email: true,
  status: true,
};

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

const num = (v) => Number(v || 0);
const r2 = (v) => Math.round(num(v) * 100) / 100;
const r4 = (v) => Math.round(num(v) * 10000) / 10000;

function toId(v) {
  const n = parseInt(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function fail(res, code, message) {
  return res.status(code).json({ success: false, message });
}

// "2026-11-01" -> start of day IST, end of day IST
function dayRange(from, to) {
  const out = {};
  if (from) {
    const d = new Date(`${String(from).slice(0, 10)}T00:00:00+05:30`);
    if (!isNaN(d)) out.gte = d;
  }
  if (to) {
    const d = new Date(`${String(to).slice(0, 10)}T23:59:59.999+05:30`);
    if (!isNaN(d)) out.lte = d;
  }
  return Object.keys(out).length ? out : null;
}

// Read and validate every filter once, so both routes behave the same
function readFilters(body) {
  const product = String(body.product || "all").toLowerCase();
  if (product !== "all" && !PRODUCT_METAL[product])
    return { error: "product must be one of: all, digigold, digisilver" };

  const type = String(body.type || "all").toLowerCase();
  if (type !== "all" && type !== "chit" && type !== "buy_gold" && !TYPE_ORDER_TYPES[type])
    return { error: "type must be one of: all, quick_saving, sip, sell, buy_gold, chit" };

  // metal_type wins over product when both are sent
  const metalRaw = String(body.metal_type || "").trim().toUpperCase();
  if (metalRaw && !["GOLD", "SILVER"].includes(metalRaw))
    return { error: "metal_type must be GOLD or SILVER" };
  const metal = metalRaw || PRODUCT_METAL[product] || null;

  const purity = String(body.purity || "").trim().toUpperCase() || null; // e.g. 24K, 22K

  return {
    f: {
      search: String(body.search || "").trim(),
      product,
      type,
      metal,
      purity,
      range: dayRange(body.from_date, body.to_date),
    },
  };
}

// "24K", "24", "24KT", "KT24" all mean the same purity
function purityVariants(p) {
  const n = String(p).replace(/\D/g, "");
  return n ? [`${n}K`, `${n}KT`, `KT${n}`, n, String(p)] : [String(p)];
}

// Where clause for PAID digigold orders that match the filters
function orderWhere(f, extra = {}) {
  return {
    paymentStatus: { in: ["success", "paid"] },
    orderType: { in: f.type === "all" ? ORDER_TABLE_TYPES : TYPE_ORDER_TYPES[f.type] },
    ...(f.metal ? { metalType: f.metal } : {}),
    ...(f.purity
      ? {
          OR: purityVariants(f.purity).map((v) => ({
            caratType: { equals: v, mode: "insensitive" },
          })),
        }
      : {}),
    ...(f.range ? { orderDate: f.range } : {}),
    ...extra,
  };
}

function chitWhere(f, extra = {}) {
  return {
    ...(f.metal ? { metalType: f.metal.toLowerCase() } : {}), // chit stores "gold" / "silver"
    ...extra,
  };
}

// Buy gold: amigoOrders, paid
function buyWhere(f, extra = {}) {
  return {
    orderType: "buy_gold",
    OR: [{ paymentStatus: 1 }, { buyGoldPaymentStatus: "Paid" }],
    ...(f.metal ? { metalType: { equals: f.metal, mode: "insensitive" } } : {}),
    ...(f.purity
      ? {
          AND: [
            {
              OR: purityVariants(f.purity).map((v) => ({
                caratType: { equals: v, mode: "insensitive" },
              })),
            },
          ],
        }
      : {}),
    ...(f.range ? { created: f.range } : {}),
    ...extra,
  };
}

// SIP subscriptions (the plan itself, not each installment)
function subWhere(f, extra = {}) {
  return {
    ...(f.metal ? { metalType: { equals: f.metal, mode: "insensitive" } } : {}),
    ...(f.purity
      ? {
          OR: purityVariants(f.purity).map((v) => ({
            caratType: { equals: v, mode: "insensitive" },
          })),
        }
      : {}),
    ...(f.range ? { startDate: f.range } : {}),
    ...extra,
  };
}

// which sources a type filter reads
const sources = (f) => ({
  orders: ["all", "quick_saving", "sip", "sell"].includes(f.type),
  buy: f.type === "all" || f.type === "buy_gold",
  subs: f.type === "all" || f.type === "sip",
  chit: (f.type === "all" || f.type === "chit") && !f.purity, // chit has no purity
});

// Customers to show: search + (optionally) "must have matching activity"
async function resolveUserWhere(f) {
  const and = [];

  if (f.search) {
    const s = f.search;
    const or = [
      { fullName: { contains: s, mode: "insensitive" } },
      { customerId: { contains: s, mode: "insensitive" } }, // id / series
      { phoneNumber: { contains: s } }, // number
      { email: { contains: s, mode: "insensitive" } },
    ];
    if (/^\d+$/.test(s) && s.length < 10) {
      or.push({ id: Number(s) });
      or.push({ customerSeries: Number(s) }); // customer series number
    }

    // series typed as an order / passbook number (e.g. DGS051026-1001, CHIT...)
    const [byOrder, byPassbook] = await Promise.all([
      prisma.digigoldOrder.findMany({
        where: { orderNo: { contains: s, mode: "insensitive" } },
        select: { userId: true },
        distinct: ["userId"],
        take: 200,
      }),
      prisma.amigoChitOrder.findMany({
        where: { passbookNumber: { contains: s, mode: "insensitive" } },
        select: { userId: true },
        distinct: ["userId"],
        take: 200,
      }),
    ]);
    const ids = [...new Set([...byOrder, ...byPassbook].map((r) => r.userId))];
    if (ids.length) or.push({ id: { in: ids } });

    and.push({ OR: or });
  }

  // Product / type / metal / purity / date filters -> only customers that have such activity
  const hasActivityFilter =
    f.product !== "all" || f.type !== "all" || f.metal || f.purity || f.range;

  if (hasActivityFilter) {
    const src = sources(f);
    const pick = (rows) => rows.map((r) => r.userId);

    const [orderUsers, buyUsers, subUsers, chitUsers] = await Promise.all([
      src.orders
        ? prisma.digigoldOrder.findMany({ where: orderWhere(f), select: { userId: true }, distinct: ["userId"] })
        : [],
      src.buy
        ? prisma.amigoOrders.findMany({ where: buyWhere(f), select: { userId: true }, distinct: ["userId"] })
        : [],
      src.subs
        ? prisma.digigoldSipSubscription.findMany({ where: subWhere(f), select: { userId: true }, distinct: ["userId"] })
        : [],
      src.chit
        ? prisma.amigoChitOrder.findMany({
            where: chitWhere(f, f.range ? { date: f.range } : {}),
            select: { userId: true },
            distinct: ["userId"],
          })
        : [],
    ]);

    const ids = [
      ...new Set([...pick(orderUsers), ...pick(buyUsers), ...pick(subUsers), ...pick(chitUsers)]),
    ];
    and.push({ id: { in: ids.length ? ids : [-1] } });
  }

  return and.length ? { AND: and } : {};
}

// ─────────────────────────────────────────────
// SUMMARY NUMBERS FOR A LIST OF CUSTOMERS (no N+1: one query per metric)
// ─────────────────────────────────────────────
async function buildSummaries(userIds, f) {
  const src = sources(f);
  const walletRange = f.range ? { createdAt: f.range } : {};

  const [orderGroups, buyOrders, subs, chitOrders, chitTxns, walletBalances, bonusGroups, scratchCards] =
    await Promise.all([
      // digigold orders: save / sip / sell, per customer, metal, order type
      src.orders
        ? prisma.digigoldOrder.groupBy({
            by: ["userId", "metalType", "orderType"],
            where: orderWhere(f, { userId: { in: userIds } }),
            _sum: { amount: true, totalAmount: true, goldGrams: true },
            _count: { _all: true },
          })
        : [],

      // buy gold (amigoOrders). "gold" is a string column, so it is summed below
      src.buy
        ? prisma.amigoOrders.findMany({
            where: buyWhere(f, { userId: { in: userIds } }),
            select: { userId: true, metalType: true, gold: true, sumtotal: true },
          })
        : [],

      // SIP subscriptions (digigoldSipSubscription)
      src.subs
        ? prisma.digigoldSipSubscription.findMany({
            where: subWhere(f, { userId: { in: userIds } }),
            select: {
              userId: true,
              metalType: true,
              status: true,
              amount: true,
              paidInstallments: true,
              totalInstallments: true,
              totalAmountPaid: true,
              totalGramsAccumulated: true,
            },
          })
        : [],

      // chit plans
      src.chit
        ? prisma.amigoChitOrder.findMany({
            where: chitWhere(f, { userId: { in: userIds }, ...(f.range ? { date: f.range } : {}) }),
            select: { id: true, userId: true, metalType: true, status: true, totalPayable: true },
          })
        : [],

      // chit money paid
      src.chit
        ? prisma.amigoChitTransaction.findMany({
            where: {
              chitOrder: chitWhere(f, { userId: { in: userIds } }),
              ...(f.range ? { paidDate: f.range } : {}),
            },
            select: { amount: true, weight: true, chitOrder: { select: { userId: true } } },
          })
        : [],

      // gold / silver currently in wallet (bonus rows are not part of the balance)
      prisma.digiWalletTransaction.groupBy({
        by: ["userId", "metalType"],
        where: {
          userId: { in: userIds },
          txnType: { notIn: BONUS_TXN_TYPES },
          OR: [{ testAccount: null }, { testAccount: { not: "test" } }],
        },
        _sum: { goldGrams: true },
      }),

      // welcome / offer / referral / spin bonus
      prisma.digiWalletTransaction.groupBy({
        by: ["userId", "txnType", "orderType"],
        where: {
          userId: { in: userIds },
          txnType: { in: BONUS_TXN_TYPES },
          creditType: "credit",
          OR: [{ testAccount: null }, { testAccount: { not: "test" } }],
          ...walletRange,
        },
        _sum: { amount: true, goldGrams: true },
        _count: { _all: true },
      }),

      // scratch cards (value sits inside the snapshot JSON, so summed here)
      prisma.amigoUserScratchCard.findMany({
        where: { userId: { in: userIds }, ...walletRange },
        select: { userId: true, status: true, snapshot: true },
      }),
    ]);

  const blank = () => ({
    saved: {
      total_amount: 0,
      gold_amount: 0,
      silver_amount: 0,
      gold_grams: 0,
      silver_grams: 0,
      orders: 0,
      by_type: {
        quick_saving: { amount: 0, orders: 0 },
        sip: { amount: 0, orders: 0 },
        buy_gold: { amount: 0, orders: 0 },
      },
    },
    sold: { amount: 0, grams: 0, orders: 0 }, // sell orders (not part of total_saved)
    sip_subscriptions: {
      total: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
      paid_installments: 0,
      total_installments: 0,
      amount_paid: 0,
      grams_accumulated: 0,
    },
    chit: { plans: 0, active_plans: 0, paid_amount: 0, paid_weight: 0 },
    wallet: { gold_grams: 0, silver_grams: 0 },
    rewards: {
      welcome_bonus: 0,
      offer_bonus: 0,
      spin_bonus: 0,
      referral_bonus: 0,
      scratch_card: { count: 0, scratched: 0, total_value: 0 },
      total: 0,
    },
  });
  const map = new Map(userIds.map((id) => [id, blank()]));

  const typeKey = (t) => (TYPE_ORDER_TYPES.sip.includes(t) ? "sip" : "quick_saving");

  const addSaved = (s, key, isGold, amt, grams, orders) => {
    s.total_amount += amt;
    s.orders += orders;
    if (isGold) {
      s.gold_amount += amt;
      s.gold_grams += grams;
    } else {
      s.silver_amount += amt;
      s.silver_grams += grams;
    }
    s.by_type[key].amount += amt;
    s.by_type[key].orders += orders;
  };

  for (const b of buyOrders) {
    const s = map.get(b.userId)?.saved;
    if (s)
      addSaved(s, "buy_gold", String(b.metalType).toUpperCase() === "GOLD", num(b.sumtotal), num(b.gold), 1);
  }

  for (const sub of subs) {
    const x = map.get(sub.userId)?.sip_subscriptions;
    if (!x) continue;
    x.total += 1;
    const st = String(sub.status).toLowerCase();
    if (st === "active") x.active += 1;
    else if (st === "completed") x.completed += 1;
    else if (st === "cancelled" || st === "canceled") x.cancelled += 1;
    x.paid_installments += num(sub.paidInstallments);
    x.total_installments += num(sub.totalInstallments);
    x.amount_paid += num(sub.totalAmountPaid);
    x.grams_accumulated += num(sub.totalGramsAccumulated);
  }

  for (const g of orderGroups) {
    if (g.orderType === "sell") {
      const sd = map.get(g.userId)?.sold;
      if (sd) {
        sd.amount += num(g._sum.amount);
        sd.grams += num(g._sum.goldGrams);
        sd.orders += g._count._all;
      }
      continue;
    }
    const s = map.get(g.userId)?.saved;
    if (!s) continue;
    const amt = num(g._sum.amount);
    const grams = num(g._sum.goldGrams);
    const isGold = String(g.metalType).toUpperCase() === "GOLD";
    addSaved(s, typeKey(g.orderType), isGold, amt, grams, g._count._all);
  }

  for (const c of chitOrders) {
    const x = map.get(c.userId)?.chit;
    if (!x) continue;
    x.plans += 1;
    if (["active", "1"].includes(String(c.status).toLowerCase())) x.active_plans += 1;
  }
  for (const t of chitTxns) {
    const x = map.get(t.chitOrder?.userId)?.chit;
    if (!x) continue;
    x.paid_amount += num(t.amount);
    x.paid_weight += num(t.weight);
  }

  for (const w of walletBalances) {
    const x = map.get(w.userId)?.wallet;
    if (!x) continue;
    if (String(w.metalType).toUpperCase() === "SILVER") x.silver_grams += num(w._sum.goldGrams);
    else x.gold_grams += num(w._sum.goldGrams);
  }

  for (const b of bonusGroups) {
    const rw = map.get(b.userId)?.rewards;
    if (!rw) continue;
    const amt = num(b._sum.amount);

    // register-time offer bonus is a referral reward (same rule as the app)
    if (b.txnType === "offer_bonus" && b.orderType === "reg_bonus") rw.referral_bonus += amt;
    else if (b.txnType === "welcome_bonus" || b.orderType === "register") rw.welcome_bonus += amt;
    else rw[b.txnType] += amt;
  }

  for (const sc of scratchCards) {
    const rw = map.get(sc.userId)?.rewards;
    if (!rw) continue;
    rw.scratch_card.count += 1;
    if (String(sc.status).toUpperCase() === "SCRATCHED") {
      rw.scratch_card.scratched += 1;
      rw.scratch_card.total_value += num(sc.snapshot?.finalAmount);
    }
  }

  // round + totals
  for (const v of map.values()) {
    const s = v.saved;
    ["total_amount", "gold_amount", "silver_amount"].forEach((k) => (s[k] = r2(s[k])));
    ["gold_grams", "silver_grams"].forEach((k) => (s[k] = r4(s[k])));
    Object.values(s.by_type).forEach((t) => (t.amount = r2(t.amount)));

    v.sold.amount = r2(v.sold.amount);
    v.sold.grams = r4(v.sold.grams);
    v.sip_subscriptions.amount_paid = r2(v.sip_subscriptions.amount_paid);
    v.sip_subscriptions.grams_accumulated = r4(v.sip_subscriptions.grams_accumulated);

    v.chit.paid_amount = r2(v.chit.paid_amount);
    v.chit.paid_weight = r4(v.chit.paid_weight);
    v.wallet.gold_grams = r4(v.wallet.gold_grams);
    v.wallet.silver_grams = r4(v.wallet.silver_grams);

    const rw = v.rewards;
    ["welcome_bonus", "offer_bonus", "spin_bonus", "referral_bonus"].forEach(
      (k) => (rw[k] = r2(rw[k])),
    );
    rw.scratch_card.total_value = r2(rw.scratch_card.total_value);
    rw.total = r2(
      rw.welcome_bonus +
        rw.offer_bonus +
        rw.spin_bonus +
        rw.referral_bonus +
        rw.scratch_card.total_value,
    );

    // headline number: save + sip + buy gold + chit money (sell is shown separately)
    v.total_saved = r2(s.total_amount + v.chit.paid_amount);
  }
  return map;
}

// ─────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────

function addCustomerLedgerRoutes(router, prisma, requireAdminAuth) {
  // CUSTOMER LEDGER LIST
  // body: {
  //   search?,                       name / customer id / series / mobile / email / order no / passbook no
  //   product?: all | digigold | digisilver,
  //   type?:    all | quick_saving | sip | sell | buy_gold | chit,
  //   metal_type?: GOLD | SILVER,
  //   purity?: "24K" | "22K" | ...,
  //   from_date?, to_date?,          YYYY-MM-DD (IST)
  //   sort_by?: latest | name | total_saved,
  //   page?, limit?
  // }
  router.post("/admin-customer-ledger", requireAdminAuth, async (req, res) => {
    try {
      const { f, error } = readFilters(req.body);
      if (error) return fail(res, 400, error);

      const page = Math.max(parseInt(req.body.page) || 1, 1);
      const limit = Math.min(Math.max(parseInt(req.body.limit) || 20, 1), 100);
      const sortBy = String(req.body.sort_by || "latest").toLowerCase();

      const where = await resolveUserWhere(f);

      const [total, users] = await Promise.all([
        prisma.amigoUsers.count({ where }),
        prisma.amigoUsers.findMany({
          where,
          select: USER_SELECT,
          orderBy: sortBy === "name" ? { fullName: "asc" } : { id: "desc" },
          // total_saved sorting needs every row, so it is done below
          ...(sortBy === "total_saved" ? {} : { skip: (page - 1) * limit, take: limit }),
        }),
      ]);

      const summaries = await buildSummaries(
        users.map((u) => u.id),
        f,
      );

      let rows = users.map((u) => ({
        id: u.id,
        customer_id: u.customerId || String(u.id),
        name: u.fullName || "",
        mobile: u.phoneNumber || "",
        email: u.email || "",
        status: u.status,
        ...summaries.get(u.id),
      }));

      if (sortBy === "total_saved") {
        rows.sort((a, b) => b.total_saved - a.total_saved);
        rows = rows.slice((page - 1) * limit, page * limit);
      }

      // Grand totals for the cards on top of the page (whole filtered result, not just this page)
      const totalsUserIds = await prisma.amigoUsers.findMany({ where, select: { id: true } });
      const totalsMap = await buildSummaries(
        totalsUserIds.map((u) => u.id),
        f,
      );
      const totals = {
        customers: total,
        total_saved: 0,
        digigold_amount: 0,
        digisilver_amount: 0,
        chit_paid: 0,
        buy_gold_amount: 0,
        sip_amount: 0,
        quick_saving_amount: 0,
        sold_amount: 0,
        active_sip_subscriptions: 0,
        spin_bonus: 0,
        referral_bonus: 0,
        scratch_value: 0,
        rewards_total: 0,
      };
      for (const v of totalsMap.values()) {
        totals.total_saved += v.total_saved;
        totals.digigold_amount += v.saved.gold_amount;
        totals.digisilver_amount += v.saved.silver_amount;
        totals.chit_paid += v.chit.paid_amount;
        totals.buy_gold_amount += v.saved.by_type.buy_gold.amount;
        totals.sip_amount += v.saved.by_type.sip.amount;
        totals.quick_saving_amount += v.saved.by_type.quick_saving.amount;
        totals.sold_amount += v.sold.amount;
        totals.active_sip_subscriptions += v.sip_subscriptions.active;
        totals.spin_bonus += v.rewards.spin_bonus;
        totals.referral_bonus += v.rewards.referral_bonus;
        totals.scratch_value += v.rewards.scratch_card.total_value;
        totals.rewards_total += v.rewards.total;
      }
      Object.keys(totals).forEach(
        (k) => !["customers", "active_sip_subscriptions"].includes(k) && (totals[k] = r2(totals[k])),
      );

      res.json({
        success: true,
        filters: {
          search: f.search,
          product: f.product,
          type: f.type,
          metal_type: f.metal,
          purity: f.purity,
        },
        totals,
        data: rows,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    } catch (err) {
      console.error("admin-customer-ledger error:", err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // ONE CUSTOMER: every entry behind the numbers
  // body: { user_id, entry?: all | orders | buy_gold | sip_subscriptions | chit | bonus | scratch, + same filters, page?, limit? }
  router.post("/admin-customer-ledger-detail", requireAdminAuth, async (req, res) => {
    try {
      const userId = toId(req.body.user_id);
      if (!userId) return fail(res, 400, "user_id is required");

      const { f, error } = readFilters(req.body);
      if (error) return fail(res, 400, error);

      const entry = String(req.body.entry || "all").toLowerCase();
      const page = Math.max(parseInt(req.body.page) || 1, 1);
      const limit = Math.min(Math.max(parseInt(req.body.limit) || 50, 1), 200);

      const user = await prisma.amigoUsers.findUnique({ where: { id: userId }, select: USER_SELECT });
      if (!user) return fail(res, 404, "Customer not found");

      const want = (k) => entry === "all" || entry === k;
      const rangeCreated = f.range ? { createdAt: f.range } : {};

      const src = sources(f);
      const paging = { take: limit, skip: (page - 1) * limit };

      const [summary, orders, buyOrders, subscriptions, chit, bonus, scratch] = await Promise.all([
        buildSummaries([userId], f),

        want("orders") && src.orders
          ? prisma.digigoldOrder.findMany({
              where: orderWhere(f, { userId }),
              orderBy: [{ orderDate: "desc" }, { id: "desc" }],
              take: limit,
              skip: (page - 1) * limit,
              select: {
                id: true,
                orderNo: true,
                orderType: true,
                metalType: true,
                caratType: true,
                goldRate: true,
                goldGrams: true,
                amount: true,
                gst: true,
                totalAmount: true,
                paymentType: true,
                orderDate: true,
                planName: true,
                sipInstallmentNo: true,
                sipTotalInstallments: true,
              },
            })
          : [],

        // buy gold  (amigoOrders)
        want("buy_gold") && src.buy
          ? prisma.amigoOrders.findMany({
              where: buyWhere(f, { userId }),
              orderBy: { id: "desc" },
              ...paging,
              select: {
                id: true,
                orderNumber: true,
                metalType: true,
                caratType: true,
                currentGoldRate: true,
                gold: true,
                sumtotal: true,
                tax: true,
                paymentType: true,
                orderStatus: true,
                buyGoldPaymentStatus: true,
                created: true,
              },
            })
          : [],

        // SIP subscriptions  (digigoldSipSubscription)
        want("sip_subscriptions") && src.subs
          ? prisma.digigoldSipSubscription.findMany({
              where: subWhere(f, { userId }),
              orderBy: { id: "desc" },
              ...paging,
            })
          : [],

        want("chit") && src.chit
          ? prisma.amigoChitOrder.findMany({
              where: chitWhere(f, { userId }),
              orderBy: { id: "desc" },
              take: limit,
              skip: (page - 1) * limit,
              include: { transactions: { orderBy: { paidDate: "asc" } } },
            })
          : [],

        want("bonus")
          ? prisma.digiWalletTransaction.findMany({
              where: {
                userId,
                txnType: { in: BONUS_TXN_TYPES },
                creditType: "credit",
                OR: [{ testAccount: null }, { testAccount: { not: "test" } }],
                ...rangeCreated,
              },
              orderBy: { createdAt: "desc" },
              take: limit,
              skip: (page - 1) * limit,
              select: {
                id: true,
                txnType: true,
                orderType: true,
                metalType: true,
                amount: true,
                goldGrams: true,
                item: true,
                notes: true,
                createdAt: true,
              },
            })
          : [],

        want("scratch")
          ? prisma.amigoUserScratchCard.findMany({
              where: { userId, ...rangeCreated },
              orderBy: { createdAt: "desc" },
              take: limit,
              skip: (page - 1) * limit,
            })
          : [],
      ]);

      res.json({
        success: true,
        customer: {
          id: user.id,
          customer_id: user.customerId || String(user.id),
          name: user.fullName || "",
          mobile: user.phoneNumber || "",
          email: user.email || "",
          status: user.status,
        },
        summary: summary.get(userId),
        orders: orders.map((o) => ({
          id: o.id,
          order_no: o.orderNo,
          type: TYPE_ORDER_TYPES.sip.includes(o.orderType)
            ? "sip"
            : TYPE_ORDER_TYPES.sell.includes(o.orderType)
              ? "sell"
              : "quick_saving",
          metal_type: o.metalType,
          purity: o.caratType || "",
          rate: num(o.goldRate),
          grams: r4(o.goldGrams),
          amount: r2(o.amount),
          gst: r2(o.gst),
          total_amount: r2(o.totalAmount),
          payment_type: o.paymentType,
          plan_name: o.planName || "",
          sip_installment:
            o.sipInstallmentNo != null ? `${o.sipInstallmentNo}/${o.sipTotalInstallments || "-"}` : "",
          date: o.orderDate,
        })),
        buy_gold: buyOrders.map((b) => ({
          id: b.id,
          order_no: b.orderNumber,
          metal_type: b.metalType,
          purity: b.caratType || "",
          rate: num(b.currentGoldRate),
          grams: r4(b.gold),
          amount: r2(b.sumtotal),
          tax: r2(b.tax),
          payment_type: b.paymentType,
          order_status: b.orderStatus,
          payment_status: b.buyGoldPaymentStatus,
          date: b.created,
        })),
        sip_subscriptions: subscriptions.map((x) => ({
          id: x.id,
          plan_name: x.planName || "",
          metal_type: x.metalType,
          purity: x.caratType || "",
          frequency: x.frequency,
          installment_amount: r2(x.totalAmount),
          paid_installments: x.paidInstallments,
          total_installments: x.totalInstallments,
          failed_installments: x.failedInstallments,
          amount_paid: r2(x.totalAmountPaid),
          grams_accumulated: r4(x.totalGramsAccumulated),
          next_due_date: x.nextDueDate,
          last_paid_date: x.lastPaidDate,
          gateway: x.gatewayName || x.paymentType,
          status: x.status,
          started: x.startDate,
        })),
        chit: chit.map((c) => {
          const paid = (c.transactions || []).reduce((s, t) => s + num(t.amount), 0);
          const weight = (c.transactions || []).reduce((s, t) => s + num(t.weight), 0);
          return {
            id: c.id,
            passbook_number: c.passbookNumber,
            metal_type: c.metalType,
            status: c.status,
            total_payable: r2(c.totalPayable),
            paid_amount: r2(paid),
            pending_amount: r2(Math.max(0, num(c.totalPayable) - paid)),
            paid_weight: r4(weight),
            started: c.date,
            installments_paid: (c.transactions || []).length,
            transactions: (c.transactions || []).map((t) => ({
              amount: r2(t.amount),
              weight: r4(t.weight),
              rate: num(t.todayRate),
              date: t.paidDate,
            })),
          };
        }),
        bonus: bonus.map((b) => ({
          id: b.id,
          kind:
            b.txnType === "offer_bonus" && b.orderType === "reg_bonus"
              ? "referral_bonus"
              : b.txnType === "welcome_bonus" || b.orderType === "register"
                ? "welcome_bonus"
                : b.txnType,
          metal_type: b.metalType,
          amount: r2(b.amount),
          grams: r4(b.goldGrams),
          item: b.item || "",
          notes: b.notes || "",
          date: b.createdAt,
        })),
        scratch_cards: scratch.map((s) => ({
          id: s.id,
          status: s.status,
          type: s.snapshot?.scratchType || "",
          value: r2(s.snapshot?.finalAmount),
          min_amount: r2(s.snapshot?.minAmount),
          expires_at: s.expiresAt,
          date: s.createdAt,
        })),
        pagination: { page, limit },
      });
    } catch (err) {
      console.error("admin-customer-ledger-detail error:", err);
      res.status(500).json({ success: false, message: err.message });
    }
  });
}

addCustomerLedgerRoutes(router, prisma, requireAdminAuth);

module.exports = router;
module.exports.addCustomerLedgerRoutes = addCustomerLedgerRoutes;