// utils/postPaymentAdjustment.js
//
// Post Payment Adjustment for DigiGold save / SIP orders.
//
// The customer pays the order total (base + GST) exactly as before. After the
// gateway confirms the payment we look at HOW they paid. If that method is
// ticked in Admin > Metal's Other Charges > DigiGold / Silver > Post Payment
// Adjustment, the configured charges are deducted from the amount that is
// credited to the wallet.
//
// Example: customer pays 10 (base 9 + GST 1), charge 2, method enabled
//          -> wallet is credited 7.

const prisma = require("../prisma");

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const round6 = (n) => Math.round((Number(n) + Number.EPSILON) * 1e6) / 1e6;

const norm = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// ─────────────────────────────────────────────────────────────────────────────
// 1. Detect the payment method keys used by the admin screen
//    (card, credit_card, debit_card, net_banking, upi_collect, upi_pay,
//     upi_intent, upi, admin_order, bonus)
//
//    Returns the keys that describe this payment, most specific first.
//    e.g. "UPI_INTENT" -> ["upi_intent", "upi"]
//         "Credit Card" -> ["credit_card", "card"]
// ─────────────────────────────────────────────────────────────────────────────
function detectMethodKeys(rawMode) {
  const t = norm(rawMode);
  if (!t) return [];

  if (/\bupi\b|unified payments|\bgpay\b|google pay|\bbhim\b|\bvpa\b/.test(t)) {
    if (/\bcollect\b/.test(t)) return ["upi_collect", "upi"];
    if (/\bintent\b/.test(t)) return ["upi_intent", "upi"];
    if (/\bqr\b|\bpay\b/.test(t)) return ["upi_pay", "upi"];
    return ["upi"];
  }

  if (/\bcredit\b|\bcrdc\b|\bcc\b/.test(t)) return ["credit_card", "card"];
  if (/\bdebit\b|\bdbcrd\b|\bdc\b/.test(t)) return ["debit_card", "card"];
  if (/\bcard\b/.test(t)) return ["card"];

  if (/net banking|netbanking|internet banking|\bnb\b/.test(t))
    return ["net_banking"];

  if (/admin order|\badmin\b/.test(t)) return ["admin_order"];
  if (/\bbonus\b/.test(t)) return ["bonus"];

  return [];
}

// Pull every field that can describe the method out of a gateway response
// (CCAvenue params object, or PhonePe webhook / order-status payload).
function extractModesFromResponse(gatewayResponse) {
  let data = gatewayResponse;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  if (!data || typeof data !== "object") return [];

  const body = data.payload || data;
  const modes = [];

  // CCAvenue
  if (body.payment_mode) modes.push(body.payment_mode);
  if (body.card_name) modes.push(body.card_name);

  // PhonePe
  const details = Array.isArray(body.paymentDetails) ? body.paymentDetails : [];
  const pay = details.find((p) => p?.state === "COMPLETED") || details[0];
  if (pay) {
    if (pay.paymentMode) modes.push(pay.paymentMode);
    if (pay.rail?.type) modes.push(pay.rail.type);
    if (pay.instrument?.type) modes.push(pay.instrument.type);
  }
  if (body.paymentInstrument?.type) modes.push(body.paymentInstrument.type);
  if (body.paymentMode) modes.push(body.paymentMode);

  return modes;
}

function resolveMethodKeys({ paymentMode, gatewayResponse }) {
  const candidates = [paymentMode, ...extractModesFromResponse(gatewayResponse)];
  for (const c of candidates) {
    const keys = detectMethodKeys(c);
    if (keys.length) return keys;
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Charges
//    The admin screen stores [{ name, value }]. A charge is a flat rupee amount
//    unless it carries type: "percent" (same rule the create-order code used).
// ─────────────────────────────────────────────────────────────────────────────
function computeCharges(charges, baseAmount) {
  const items = [];
  if (!Array.isArray(charges)) return { items, total: 0 };

  for (const c of charges) {
    const name = String(c?.name || "").trim();
    const value = Number(c?.value);
    if (!name || !Number.isFinite(value) || value <= 0) continue;

    const amount =
      c.type === "percent" ? (baseAmount * value) / 100 : value;

    items.push({ name, amount: round2(amount) });
  }

  return { items, total: round2(items.reduce((s, i) => s + i.amount, 0)) };
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Main entry
//
//    Call this once the gateway has confirmed payment and BEFORE the wallet
//    is credited. It updates the order object in place so the existing wallet
//    code keeps working:
//
//      order.goldGrams            -> grams after charges
//      order.walletCreditAmount   -> rupees credited to the wallet
//      order.postPaymentCharges   -> breakdown (for receipts / audit)
//
//    order.amount, order.gst and order.totalAmount are NOT changed, so the
//    gateway amount check and the transaction ledger still match what the
//    customer paid.
// ─────────────────────────────────────────────────────────────────────────────
async function applySavePostPaymentAdjustment(
  order,
  { paymentMode, gatewayResponse, persist = true } = {},
) {
  const none = (reason) => ({ applied: false, reason });

  try {
    if (order.postPaymentCharges) return order.postPaymentCharges; // already applied

    const settings = await prisma.amigoMetalOtherCharges.findFirst();
    if (!settings || !settings.saveAdjEnabled) return none("disabled");

    const enabledMethods = toArray(settings.saveAdjMethods);
    if (enabledMethods.length === 0) return none("no methods selected");

    const keys = resolveMethodKeys({ paymentMode, gatewayResponse });
    if (keys.length === 0) {
      console.warn(
        `[post-payment] ${order.orderNo}: payment method not recognised`,
        paymentMode,
      );
      return none("method not recognised");
    }

    const matched = keys.find((k) => enabledMethods.includes(k));
    if (!matched) return none("method not enabled");

    const base = Number(order.amount);
    const rate = Number(order.goldRate);
    if (!(base > 0) || !(rate > 0)) return none("invalid order amount or rate");

    const { items, total } = computeCharges(settings.saveCharges, base);
    if (total <= 0) return none("no charges configured");

    const charged = Math.min(total, base); // never credit a negative amount
    const netAmount = round2(base - charged);
    const netGrams = round6(netAmount / rate);

    const result = {
      applied: true,
      method: matched,
      items,
      total: charged,
      grossAmount: round2(base),
      netAmount,
      netGrams,
    };

    Object.assign(order, {
      goldGrams: netGrams,
      walletCreditAmount: netAmount,
      postPaymentCharges: result,
    });

    if (persist && order.id) {
      await prisma.digigoldOrder.update({
        where: { id: order.id },
        data: { goldGrams: netGrams },
      });
    }

    console.log(
      `[post-payment] ${order.orderNo} via ${matched}: ` +
        `${result.grossAmount} - ${charged} = ${netAmount} (${netGrams} g)`,
    );

    return result;
  } catch (err) {
    // Never block a successful payment because of this feature.
    console.error("[post-payment] adjustment failed:", err.message);
    return none("error");
  }
}

module.exports = {
  applySavePostPaymentAdjustment,
  detectMethodKeys,
  extractModesFromResponse,
  resolveMethodKeys,
  computeCharges,
};
