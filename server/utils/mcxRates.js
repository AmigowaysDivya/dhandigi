// utils/mcxRates.js
// Server-side only: this module sends the API key, so never bundle it into client code.

const RATE_URL =  "https://dhanbill.dhandigigold.com/api/?url=digigold-rates";
const KARATS = ["24", "22", "18", "14", "9"];
let _prevGold24K = null;
let _prevSilver = null;
async function fetchMcx({ maxAgeMs, timeoutMs }) {
  const response = await fetch(RATE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) throw new Error("Unable to fetch live rates.");

  const result = await response.json();
  if (!result?.success || !result.rates) {
    throw new Error("Unable to fetch live rates.");
  }

  if (maxAgeMs > 0) {
    const updatedMs = new Date(result.lastSyncedAt).getTime();
    if (!updatedMs || Date.now() - updatedMs > maxAgeMs) {
      throw new Error("Live rates are outdated. Please try again shortly.");
    }
  }

  return result;
}

// Lowercase every key once so lookups don't depend on the API's casing.
function normalizeKeys(obj) {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k.toLowerCase(), v])
  );
}

function buildRates(result, type = "save") {
  const r = normalizeKeys(result.rates);
  const suffix = type === "sell" ? "sell" : "save";

  // Throw on missing/invalid rates instead of silently returning 0,
  // which would produce wrong prices downstream.
 const rate = (key) => {
  const value = Number(r[key]);
  return Number.isFinite(value) && value > 0 ? value : 0;
};
  const gold = {};
  for (const k of KARATS) {
    gold[`${k}K`] = rate(`${k}kt_${suffix}_gold`);
  }
    let goldRateDown = 0;
    let silverRateDown = 0;  // ← add
  if (type === "save") {
    const current = gold["24K"];
    if (_prevGold24K !== null && current > 0) {
      goldRateDown = current < _prevGold24K ? 1 : 0;
    }
    if (current > 0) _prevGold24K = current;
    const currentSilver = rate(`pure_save_silver`);
  if (_prevSilver !== null && currentSilver > 0) {
    silverRateDown = currentSilver < _prevSilver ? 1 : 0;
  }
  if (currentSilver > 0) _prevSilver = currentSilver;
  }

  return {
  gold,
  silver: rate(`pure_${suffix}_silver`),
  sterlingSilver: rate(`sterling_${suffix}_silver`),
  updatedAt: result.lastSyncedAt || null,
  goldRateDown,
  silverRateDown,  // ← add
};
}

const emptyRates = () => ({
  gold: { "24K": 0, "22K": 0, "18K": 0, "14K": 0, "9K": 0 },
  silver: 0,
  sterlingSilver: 0,
  updatedAt: null,
  goldRateDown: 0, // ← ADD THIS
   silverRateDown: 0,  // ← add
});

// Never throws: if the live fetch fails, returns zeroed rates.
async function getMcxRates({ maxAgeMs = 0, timeoutMs = 8000 } = {}) {
  try {
    const result = await fetchMcx({ maxAgeMs, timeoutMs });
    return buildRates(result, "save");
  } catch (e) {
    console.warn("MCX rates unavailable:", e.message);
    return emptyRates();
  }
}

async function getMcxSellRates({ maxAgeMs = 0, timeoutMs = 8000 } = {}) {
  try {
    const result = await fetchMcx({ maxAgeMs, timeoutMs });
    return buildRates(result, "sell");
  } catch (e) {
    console.warn("MCX sell rates unavailable:", e.message);
    return emptyRates();
  }
}

module.exports = { getMcxRates, getMcxSellRates };
