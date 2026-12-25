const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { getMcxRates, getMcxSellRates } = require("../utils/mcxRates");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const{requireWebUserAuth} = require("../middleware/webAuth")
const { createUserActivity } = require("../utils/userActivity");
const { sendNotification } = require("../utils/otpService2");
const { notifyAdminOrderEvent } = require("../utils/adminWebPush");
const { requireAdminAuth } = require("../middleware/adminAuth");
const pincode = require("pincode");
const path = require("path");
const crypto = require("crypto");

// ── Helpers ─────────────────────────────────────────────────────────────────

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getCredentials(provider) {
  const row = await prisma.amigoApiKey.findUnique({ where: { provider } });
  return row?.config || {};
}

// ── OXR memory cache (INR-based, for syncCurrencyRates) ─────────────────────
const OXR_TTL_MS = 60 * 60 * 1000;       // 60 min — normal sync reuse
const OXR_FORCE_MIN_MS = 10 * 60 * 1000; // 10 min — after manual "refresh"
let oxrCache = { at: 0, rates: null };   // rates = { USD: x, AED: y, … } where 1 INR = x

// ── DB helpers (single-row upsert) ──────────────────────────────────────────

async function saveOxrToDb(data) {
  // data = raw OXR response: { base, timestamp, rates: { USD:1, INR:83, … } }
  const existing = await prisma.amigoOxrRateCache.findFirst({
    orderBy: { id: "asc" },
  });
  const payload = {
    base: data.base,
    rates: data.rates,
    fetchedAt: new Date(data.timestamp * 1000),
  };
  if (existing) {
    await prisma.amigoOxrRateCache.update({
      where: { id: existing.id },
      data: payload,
    });
  } else {
    await prisma.amigoOxrRateCache.create({ data: payload });
  }
}

async function loadOxrFromDb() {
  return prisma.amigoOxrRateCache.findFirst({ orderBy: { id: "asc" } });
}

// ── Core OXR fetcher: API → DB → throw ──────────────────────────────────────
// Returns { base, rates (USD-based raw), fetchedAt, source }

async function getOxrData(force = false) {
  // 1. Memory cache
  const limit = force ? OXR_FORCE_MIN_MS : OXR_TTL_MS;
  if (oxrCache.rates && Date.now() - oxrCache.at < limit) {
    // Reconstruct USD-based rates from INR-based memory cache
    // oxrCache.rates[X] = 1 INR in X  →  USD-based[X] = rates[X] / rates[USD]
    const inrInUsd = oxrCache.rates["USD"]; // 1 INR = inrInUsd USD
    const usdBased = {};
    for (const [code, v] of Object.entries(oxrCache.rates)) {
      usdBased[code] = Number(v) / Number(inrInUsd);
    }
    return { base: "USD", rates: usdBased, fetchedAt: new Date(oxrCache.at), source: "memory" };
  }

  // 2. Try live OXR API
  try {
    const { apiKey: appId } = await getCredentials("currency");
    if (appId) {
      const url = `https://openexchangerates.org/api/latest.json?app_id=${encodeURIComponent(appId)}`;
      const data = await fetchJson(url);

      if (!data?.rates?.INR) {
        throw new Error(data?.description || "OXR returned no INR rate");
      }

      // Persist all rates to DB (one row, upserted)
      await saveOxrToDb(data).catch((e) =>
        console.warn("OXR DB save failed:", e.message),
      );

      // Warm INR-based memory cache
      const inrBase = {};
      for (const [code, value] of Object.entries(data.rates)) {
        inrBase[code] = Number(value) / Number(data.rates.INR);
      }
      oxrCache = { at: Date.now(), rates: inrBase };

      return {
        base: "USD",
        rates: data.rates,
        fetchedAt: new Date(data.timestamp * 1000),
        source: "api",
      };
    }
  } catch (err) {
    console.warn("OXR API failed, falling back to DB:", err.message);
  }

  // 3. Fall back to DB
  const cached = await loadOxrFromDb();
  if (cached) {
    console.log("OXR: serving from DB cache, fetched at", cached.fetchedAt);

    // Warm INR-based memory cache from DB data
    const rawRates = cached.rates;
    if (rawRates?.INR) {
      const inrBase = {};
      for (const [code, value] of Object.entries(rawRates)) {
        inrBase[code] = Number(value) / Number(rawRates.INR);
      }
      oxrCache = { at: cached.fetchedAt.getTime(), rates: inrBase };
    }

    return {
      base: cached.base,
      rates: cached.rates,
      fetchedAt: cached.fetchedAt,
      source: "db",
    };
  }

  throw new Error("No OXR rates available (API down and no DB cache)");
}

// ── INR-based rates (used by syncCurrencyRates & RATE_SOURCES) ───────────────

async function getOxrInrRates(force = false) {
  const { rates } = await getOxrData(force);
  if (!rates?.INR) throw new Error("INR rate missing from OXR data");
  const inrBase = {};
  for (const [code, value] of Object.entries(rates)) {
    inrBase[code] = Number(value) / Number(rates.INR);
  }
  return inrBase;
}

// ── getAllInrRates: OXR first, then open.er-api.com ───────────────────────────

async function getAllInrRates() {
  try {
    return await getOxrInrRates(false);
  } catch (err) {
    const d = await fetchJson("https://open.er-api.com/v6/latest/INR");
    if (d && d.result === "success") return d.rates;
    throw err;
  }
}

// ── getRates: unified getter returning raw OXR-style object ─────────────────
// Used by /currency-list. Returns { base, rates, fetchedAt, source }.

async function getRates() {
  return getOxrData(false);
}

// ── Currency names (cached 24 h) ─────────────────────────────────────────────

let oxrNamesCache = { at: 0, names: null };

async function getCurrencyNames() {
  if (oxrNamesCache.names && Date.now() - oxrNamesCache.at < 24 * 60 * 60 * 1000) {
    return oxrNamesCache.names;
  }
  const names = await fetchJson("https://openexchangerates.org/api/currencies.json");
  oxrNamesCache = { at: Date.now(), names };
  return names;
}

// ── Multi-source currency sync ───────────────────────────────────────────────
// Rates stored as "1 INR = rate <currency>". Sources tried in order.

const RATE_SOURCES = [
  {
    name: "openexchangerates",
    get: (missing, force) => getOxrInrRates(force),
  },
  {
    name: "open.er-api.com",
    get: async () => {
      const d = await fetchJson("https://open.er-api.com/v6/latest/INR");
      return d && d.result === "success" ? d.rates : null;
    },
  },
  {
    name: "frankfurter",
    get: async (missing) => {
      const d = await fetchJson(
        `https://api.frankfurter.app/latest?from=INR&to=${missing.join(",")}`,
      );
      return d && d.rates ? d.rates : null;
    },
  },
];

let currencySyncRunning = false;

const syncCurrencyRates = async (force = false) => {
  if (currencySyncRunning) return { ok: false, message: "Sync already running" };
  currencySyncRunning = true;

  try {
    const currencies = await prisma.amigoCurrencySettings.findMany({
      where: { isActive: true, currencyCode: { not: "INR" } },
    });
    if (!currencies.length) return { ok: true, updated: 0, skipped: [] };

    const codes = currencies.map((c) => c.currencyCode);
    const found = {}; // code -> { rate, source }

    for (const src of RATE_SOURCES) {
      const missing = codes.filter((c) => !found[c]);
      if (!missing.length) break;
      try {
        const rates = await src.get(missing, force);
        if (!rates) continue;
        for (const code of missing) {
          const rate = Number(rates[code]);
          if (rate > 0) found[code] = { rate, source: src.name };
        }
      } catch (err) {
        console.error(`Rate source ${src.name} failed:`, err.message);
      }
    }

    const syncedAt = new Date();
    let updated = 0;
    const skipped = [];

    for (const currency of currencies) {
      const hit = found[currency.currencyCode];
      if (!hit) {
        skipped.push(currency.currencyCode);
        continue;
      }

      await prisma.amigoCurrencySettings.update({
        where: { id: currency.id },
        data: { rateToInr: hit.rate, updatedAt: syncedAt },
      });

      await prisma.amigoCurrencyRateHistory.create({
        data: {
          currencyCode: currency.currencyCode,
          rateToInr: hit.rate,
          source: hit.source,
          syncedAt,
        },
      });
      updated += 1;
    }

    if (skipped.length) {
      console.warn("Currency sync: no live rate for", skipped.join(", "));
    }
    console.log(`Currency rates synced at ${syncedAt.toISOString()} (${updated} updated)`);
    return { ok: true, updated, skipped, syncedAt };
  } catch (err) {
    console.error("Currency sync failed:", err.message);
    return { ok: false, message: err.message };
  } finally {
    currencySyncRunning = false;
  }
};

// Live-first: sync if last attempt > 5 min ago
const LIVE_MAX_AGE_MS = 5 * 60 * 1000;
let lastSyncAttempt = 0;

const refreshRatesIfStale = async () => {
  if (Date.now() - lastSyncAttempt < LIVE_MAX_AGE_MS) return;
  lastSyncAttempt = Date.now();
  await Promise.race([
    syncCurrencyRates(),
    new Promise((resolve) => setTimeout(resolve, 8000)),
  ]);
};

// ── Static country config ────────────────────────────────────────────────────

const COUNTRY_CONFIG = [
  { country: "United Arab Emirates", countryCode: "AE", phoneCode: "+971", currencyCode: "AED", currencySymbol: "د.إ" },
  { country: "India",                countryCode: "IN", phoneCode: "+91",  currencyCode: "INR", currencySymbol: "AED"   },
  { country: "United States",        countryCode: "US", phoneCode: "+1",   currencyCode: "USD", currencySymbol: "$"   },
  { country: "Europe",               countryCode: "EU", phoneCode: null,   currencyCode: "EUR", currencySymbol: "€"   },
];

// ── Allowed locations helper ─────────────────────────────────────────────────

const getAllowedLocations = async () => {
  const response = await fetch(
    "https://billing.aingoldwallet.ae/api/?url=get-locations",
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
    },
  );

  if (!response.ok) {
    throw new Error(`Locations API failed: ${response.status}`);
  }

  const result = await response.json();
  if (!result.success || !Array.isArray(result.data)) {
    throw new Error("Unable to fetch allowed locations");
  }

  return result.data.filter((item) => item.status === true);
};

// ── Routes ───────────────────────────────────────────────────────────────────

// Manual sync — admin panel / Postman
router.post("/admin/currency-rates/sync", requireAdminAuth, async (req, res) => {
  const result = await syncCurrencyRates(true);
  return res.status(result.ok ? 200 : 500).json({
    text: result.ok ? "Success" : "Error",
    data: result,
  });
});

router.post("/app-currency-config", requireAppUserAuth, async (req, res) => {
  try {
    await refreshRatesIfStale();
    const currencies = await prisma.amigoCurrencySettings.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    const currenciesWithHistory = await Promise.all(
      currencies.map(async (c) => {
        const latestHistory = await prisma.amigoCurrencyRateHistory.findFirst({
          where: { currencyCode: c.currencyCode },
          orderBy: { syncedAt: "desc" },
        });

        return {
          id: String(c.id),
          code: c.currencyCode,
          symbol: c.symbol,
          name: c.name,
          rate_to_inr: String(c.rateToInr),
          last_synced_rate: String(latestHistory?.rateToInr || c.rateToInr),
          last_synced_at: latestHistory?.syncedAt?.toISOString() || null,
          source: latestHistory?.source || "manual",
          flag: c.flagUrl || "",
          is_default: c.isDefault ? "1" : "0",
          conversion_note:
            c.currencyCode === "INR"
              ? "1 INR = 1 INR"
              : `1 INR = ${c.rateToInr} ${c.currencyCode}`,
        };
      }),
    );

    return res.status(200).json({
      text: "Success",
      data: { currencies: currenciesWithHistory },
    });
  } catch (err) {
    console.error("app-currency-config error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/web-currency-config", requireWebUserAuth, async (req, res) => {
  try {
    await refreshRatesIfStale();
    const currencies = await prisma.amigoCurrencySettings.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    const currenciesWithHistory = await Promise.all(
      currencies.map(async (c) => {
        const latestHistory = await prisma.amigoCurrencyRateHistory.findFirst({
          where: { currencyCode: c.currencyCode },
          orderBy: { syncedAt: "desc" },
        });

        return {
          id: String(c.id),
          code: c.currencyCode,
          symbol: c.symbol,
          name: c.name,
          rate_to_inr: String(c.rateToInr),
          last_synced_rate: String(latestHistory?.rateToInr || c.rateToInr),
          last_synced_at: latestHistory?.syncedAt?.toISOString() || null,
          source: latestHistory?.source || "manual",
          flag: c.flagUrl || "",
          is_default: c.isDefault ? "1" : "0",
          conversion_note:
            c.currencyCode === "INR"
              ? "1 INR = 1 INR"
              : `1 INR = ${c.rateToInr} ${c.currencyCode}`,
        };
      }),
    );

    return res.status(200).json({
      text: "Success",
      data: { currencies: currenciesWithHistory },
    });
  } catch (err) {
    console.error("app-currency-config error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/admin/currency-rates/history", requireAdminAuth, async (req, res) => {
  try {
    const { currency_code = "", page = 1, limit = 20 } = req.body;

    const pageNum = Math.max(1, Number(page));
    const pageSize = Math.min(100, Math.max(1, Number(limit)));
    const where = currency_code
      ? { currencyCode: String(currency_code).toUpperCase() }
      : {};

    const [records, total] = await Promise.all([
      prisma.amigoCurrencyRateHistory.findMany({
        where,
        orderBy: { syncedAt: "desc" },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
      prisma.amigoCurrencyRateHistory.count({ where }),
    ]);

    return res.json({
      status: true,
      data: {
        records: records.map((r) => ({
          id: String(r.id),
          currency_code: r.currencyCode,
          rate_to_inr: String(r.rateToInr),
          source: r.source,
          synced_at: r.syncedAt.toISOString(),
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
    console.error("currency-rates-history error:", err);
    return res.status(500).json({ status: false, message: err.message });
  }
});

router.post("/admin/currency-config", requireAdminAuth, async (req, res) => {
  try {
    await refreshRatesIfStale();
    const currencies = await prisma.amigoCurrencySettings.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    console.log("Currencies backend: ", currencies);

    return res.status(200).json({
      text: "Success",
      data: {
        currencies: currencies.map((c) => ({
          id: String(c.id),
          code: c.currencyCode,
          symbol: c.symbol,
          name: c.name,
          rate_to_inr: String(c.rateToInr),
          rate_updated_at: c.updatedAt ? new Date(c.updatedAt).toISOString() : null,
          is_default: c.isDefault ? "1" : "0",
          rate_source:
            c.currencyCode === "INR" ||
            (c.updatedAt &&
              Date.now() - new Date(c.updatedAt).getTime() < LIVE_MAX_AGE_MS * 2)
              ? "live"
              : "last_synced",
        })),
      },
    });
  } catch (err) {
    console.error("admin-currency-config error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post("/currency-list", async (req, res) => {
  try {
    const { countries } = req.body || {};

    if (countries !== undefined && !Array.isArray(countries)) {
      return res
        .status(422)
        .json({ errors: ["countries must be an array of country codes"] });
    }

    const { base, rates, fetchedAt, source } = await getRates();

    const requested = Array.isArray(countries)
      ? countries.map((c) => String(c).toUpperCase())
      : null;

    const data = COUNTRY_CONFIG
      .filter((c) => !requested || requested.includes(c.countryCode))
      .map((c) => ({
        country: c.country,
        countryCode: c.countryCode,
        phoneCode: c.phoneCode,
        currencyCode: c.currencyCode,
        currencySymbol: c.currencySymbol,
        currencyValue: rates[c.currencyCode] ?? null, // 1 USD = X currency
      }));

    return res.status(200).json({
      base,
      updatedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
      source, // "api" | "db" | "memory"
      data,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
});

router.post("/admin/currency-all", requireAdminAuth, async (req, res) => {
  try {
    const { search = "", page = 1, limit = 10, code = "" } = req.body || {};
    const [rates, names] = await Promise.all([
      getAllInrRates(),
      getCurrencyNames().catch(() => ({})),
    ]);

    let list = Object.keys(rates)
      .filter((c) => Number(rates[c]) > 0)
      .map((c) => ({
        code: c,
        name: names[c] || c,
        rate_to_inr: c === "INR" ? "1" : String(rates[c]),
      }))
      .sort((a, b) =>
        a.code === "INR" ? -1 : b.code === "INR" ? 1 : a.code.localeCompare(b.code),
      );

    if (code) {
      const one = list.find((c) => c.code === String(code).toUpperCase());
      return res.status(200).json({ text: "Success", data: { currency: one || null } });
    }

    const q = String(search).trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
      );
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));
    const total = list.length;

    return res.status(200).json({
      text: "Success",
      data: {
        currencies: list.slice((pageNum - 1) * pageSize, pageNum * pageSize),
        updated_at: oxrCache.at ? new Date(oxrCache.at).toISOString() : null,
        pagination: {
          total,
          page: pageNum,
          limit: pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      },
    });
  } catch (err) {
    console.error("admin-currency-all error:", err);
    return res.status(500).json({ text: "Error", message: err.message });
  }
});

router.post(
  "/admin/currency-default/update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { currency_code, currency_name, currency_symbol, rate_to_inr } = req.body;

      if (
        !currency_code ||
        !currency_name ||
        !currency_symbol ||
        rate_to_inr === undefined ||
        !Number.isFinite(Number(rate_to_inr)) ||
        Number(rate_to_inr) <= 0
      ) {
        return res.status(400).json({ success: false, message: "Invalid currency details" });
      }

      const result = await prisma.$transaction(async (tx) => {
        let existing = await tx.amigoCurrencySettings.findFirst({
          where: { isDefault: true },
        });

        if (!existing) {
          existing = await tx.amigoCurrencySettings.findFirst({
            orderBy: { id: "asc" },
          });
        }

        let currency;

        if (existing) {
          await tx.amigoCurrencySettings.deleteMany({
            where: { id: { not: existing.id } },
          });

          currency = await tx.amigoCurrencySettings.update({
            where: { id: existing.id },
            data: {
              currencyCode: currency_code.toUpperCase(),
              name: currency_name,
              symbol: currency_symbol,
              rateToInr: Number(rate_to_inr),
              isActive: true,
              isDefault: true,
            },
          });
        } else {
          currency = await tx.amigoCurrencySettings.create({
            data: {
              currencyCode: currency_code.toUpperCase(),
              name: currency_name,
              symbol: currency_symbol,
              rateToInr: Number(rate_to_inr),
              isActive: true,
              isDefault: true,
            },
          });
        }

        return currency;
      });

      return res.status(200).json({
        success: true,
        message: "Default currency updated successfully",
        data: result,
      });
    } catch (error) {
      console.error("Update default currency error:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to update default currency",
      });
    }
  },
);

router.post("/app/currency-all", requireAppUserAuth, async (req, res) => {
  try {
    const { search = "", code = "" } = req.body || {};

    const [locations, rates, names, defaultCurrency] = await Promise.all([
      getAllowedLocations(),
      getAllInrRates(),
      getCurrencyNames().catch(() => ({})),
      prisma.amigoCurrencySettings.findFirst({
        where: { isDefault: true, isActive: true },
        select: {
          currencyCode: true,
          name: true,
          symbol: true,
          rateToInr: true,
        },
      }),
    ]);

    let currencies = locations.map((location) => {
      const currencyCode = String(location.currencyCode).toUpperCase();
      const rateToInr =
        currencyCode === "INR" ? 1 : Number(rates[currencyCode]) || null;

      return {
        country: location.countryName,
        country_code: location.countryCode,
        phone_code: location.phoneCode,
        flag_url: location.flagUrl,
        code: currencyCode,
        name: names[currencyCode] || currencyCode,
        symbol: location.currencySymbol,
        rate_to_inr: rateToInr === null ? null : String(rateToInr),
        inr_value: rateToInr === null ? null : String(1 / rateToInr),
      };
    });

    if (code) {
      const currency = currencies.find(
        (item) => item.code === String(code).toUpperCase(),
      );
      return res.status(200).json({
        success: true,
        data: { currency: currency || null, default_currency: defaultCurrency },
      });
    }

    const q = String(search).trim().toLowerCase();
    if (q) {
      currencies = currencies.filter(
        (item) =>
          item.code.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q),
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        currencies,
        default_currency: defaultCurrency,
        updated_at: oxrCache.at ? new Date(oxrCache.at).toISOString() : null,
      },
    });
  } catch (err) {
    console.error("app-currency-all error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch currencies",
    });
  }
});

router.post("/web/currency-all", async (req, res) => {
  try {
    const { search = "", code = "" } = req.body || {};

    const [locations, rates, names, defaultCurrency] = await Promise.all([
      getAllowedLocations(),
      getAllInrRates(),
      getCurrencyNames().catch(() => ({})),
      prisma.amigoCurrencySettings.findFirst({
        where: { isDefault: true, isActive: true },
        select: {
          currencyCode: true,
          name: true,
          symbol: true,
          rateToInr: true,
        },
      }),
    ]);

    let currencies = locations.map((location) => {
      const currencyCode = String(location.currencyCode).toUpperCase();
      const rateToInr =
        currencyCode === "INR" ? 1 : Number(rates[currencyCode]) || null;

      return {
        country: location.countryName,
        country_code: location.countryCode,
        phone_code: location.phoneCode,
        flag_url: location.flagUrl,
        code: currencyCode,
        name: names[currencyCode] || currencyCode,
        symbol: location.currencySymbol,
        rate_to_inr: rateToInr === null ? null : String(rateToInr),
        inr_value: rateToInr === null ? null : String(1 / rateToInr),
      };
    });

    if (code) {
      const currency = currencies.find(
        (item) => item.code === String(code).toUpperCase(),
      );
      return res.status(200).json({
        success: true,
        data: { currency: currency || null, default_currency: defaultCurrency },
      });
    }

    const q = String(search).trim().toLowerCase();
    if (q) {
      currencies = currencies.filter(
        (item) =>
          item.code.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q),
      );
    }

    return res.status(200).json({
      success: true,
      data: {
        currencies,
        default_currency: defaultCurrency,
        updated_at: oxrCache.at ? new Date(oxrCache.at).toISOString() : null,
      },
    });
  } catch (err) {
    console.error("app-currency-all error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch currencies",
    });
  }
});

// ── Startup sync ─────────────────────────────────────────────────────────────
// Set CURRENCY_SYNC=off in .env to disable (e.g. on a second instance).

if (process.env.CURRENCY_SYNC !== "off") {
  setTimeout(syncCurrencyRates, 15 * 1000).unref();
  setInterval(syncCurrencyRates, 6 * 60 * 60 * 1000).unref();
}

router.syncCurrencyRates = syncCurrencyRates;
module.exports = router;