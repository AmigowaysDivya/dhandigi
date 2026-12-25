const crypto = require("crypto");
const { getMcxRates } = require("./mcxRates");
const { getWalletTotals } = require("./walletBalance");
const { getTestAccount } = require("./testAccount");
const { sendNotification } = require("./otpService2");

const PURITY_FACTOR = { "24K": 1, "22K": 22 / 24, "18K": 18 / 24, "14K": 14 / 24, "9K": 9 / 24 };

const round4 = (n) => Number(Number(n).toFixed(4));
const round5 = (n) => Number(Number(n).toFixed(5));
const round2 = (n) => Number(Number(n).toFixed(2));
const isSilver = (m) => String(m || "").toLowerCase().includes("silver");

async function getRewardSettings(tx) {
  const s = await tx.amigoMetalOtherCharges.findUnique({ where: { id: 1 } });
  return {
    spinGst: s?.spinGstEnabled === true,
    scratchGst: s?.scratchGstEnabled === true,
    gstPercent: Number(s?.metalTax) || 0,
    rateMode: String(s?.bonusRateMode || "LIVE").toUpperCase() === "DATE" ? "DATE" : "LIVE",
  };
}

function splitBonusGst(settings, orderType, amt) {
  const on =
    orderType === "spin" ? settings.spinGst : orderType === "scratch" ? settings.scratchGst : false;
  if (!on || !(settings.gstPercent > 0)) {
    return { gstPercent: 0, gstAmount: 0, creditAmount: amt };
  }
  const creditAmount = round2(amt / (1 + settings.gstPercent / 100));
  return { gstPercent: settings.gstPercent, gstAmount: round2(amt - creditAmount), creditAmount };
}

// Rupees per gram for the metal (gold is scaled by purity, silver is one rate)
async function unitRate(metalKey, purity) {
  const rates = await getMcxRates();
  let rate;
  if (metalKey === "silver") {
    rate = Number(rates?.silver);
  } else {
    const f = PURITY_FACTOR[purity?.karatLabel] || PURITY_FACTOR[purity?.purityName] || 1;
    rate = Number(rates?.gold?.["24K"]) * f;
  }
  if (!(rate > 0)) throw new Error("Live rate is not available right now");
  return rate;
}

/**
 * Credit a reward to the wallet and the transaction history.
 *  metal   "gold" | "silver" -> a metal bonus, follows the admin settings:
 *            GST   (spin / scratch toggle ON) -> GST is taken out of the bonus first
 *            LIVE  -> saved as grams at today's rate (value moves with the live rate)
 *            DATE  -> saved as a fixed rupee amount in bonus cash (value stays the same)
 *          null              -> plain cash bonus (0 grams, shows as bonus cash), no GST
 *  Safe to call twice with the same transactionId: the second call does nothing.
 *
 *  Returns grams (what is stored, 0 in DATE mode) and equivalentGrams (the bonus in grams at
 *  today's rate, for showing to the user in either mode).
 */
async function creditReward(
  tx,
  { userId, metal = null, amount, purity = null, txnType, orderType, transactionId, notes = "" }
) {
  const amt = Number(amount);
  if (!(amt > 0)) throw new Error("Reward amount must be greater than 0");

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7003, ${userId}::int)`;

  const existing = await tx.digiWalletTransaction.findUnique({ where: { transactionId } });
  if (existing) {
    const g = Number(existing.goldGrams);
    const r = Number(existing.goldRate);
    const a = Number(existing.amount);
    return {
      already: true,
      txnId: String(existing.id),
      grams: g,
      equivalentGrams: g > 0 ? g : r > 0 ? round4(a / r) : 0,
      creditedAmount: a,
      rate: r,
      // no notify: already credited earlier, so no second notification
    };
  }

  const asMetal = !!metal;
  const metalKey = isSilver(metal) ? "silver" : "gold";

  const settings = await getRewardSettings(tx);

  // GST only applies to gold / silver bonuses (a plain cash bonus is not a metal purchase)
  const { gstPercent, gstAmount, creditAmount } = asMetal
    ? splitBonusGst(settings, orderType, amt)
    : { gstPercent: 0, gstAmount: 0, creditAmount: amt };

  let equivalentGrams = 0;
  let rate = 0;
  if (asMetal) {
    rate = await unitRate(metalKey, purity);
    equivalentGrams = round4(creditAmount / rate);
    if (!(equivalentGrams > 0)) throw new Error("Reward amount is too small to convert");
  } else {
    const rates = await getMcxRates().catch(() => null);
    rate = Number(rates?.gold?.["24K"]) || 0;
  }

  // LIVE: store grams. DATE: store 0 grams + the rupee amount, which walletBalance.js
  // counts as bonusCash and converts at the live rate, so the bonus stays the same in rupees.
  const asGrams = asMetal && settings.rateMode === "LIVE";
  const grams = asGrams ? equivalentGrams : 0;

  const totals = await getWalletTotals(tx, userId);
  const cur = metalKey === "silver" ? totals.silver : totals.gold;
  const balanceAfter = round4(cur.grams + grams);

  const t = await getTestAccount(userId);
  const testAccount = t?.isActive === true && t?.transaction === true ? "test" : "false";

  const noteParts = [notes];
  if (asMetal) noteParts.push(`Rate mode ${settings.rateMode}`);
  if (gstAmount > 0) noteParts.push(`GST ${gstPercent}% Rs ${gstAmount} included in Rs ${amt}`);
  const fullNotes = noteParts.filter(Boolean).join(" | ");

  const row = await tx.digiWalletTransaction.create({
    data: {
      userId,
      transactionId,
      metalType: metalKey,
      txnType,
      creditType: "credit",
      status: "success",
      goldGrams: grams,
      amount: creditAmount,
      goldRate: rate,
      balanceAfter,
      interestBaseAfter: balanceAfter,
      orderType,
      testAccount,
      notes: fullNotes,
    },
  });

  // the cached grams balance on the user only changes when grams were stored
  if (asGrams) {
    await tx.amigoUsers.update({
      where: { id: userId },
      data: metalKey === "silver" ? { silverSavings: balanceAfter } : { goldSavings: balanceAfter },
    });
  }

  // Contact details for the welcome template (WhatsApp / email need them)
  const contact =
    orderType === "welcome_scratch"
      ? await tx.amigoUsers.findUnique({
          where: { id: userId },
          select: { fullName: true, phoneNumber: true, email: true },
        })
      : null;

  return {
    already: false,
    txnId: String(row.id),
    grams,
    equivalentGrams,
    rate,
    balanceAfter,
    creditedAmount: creditAmount,
    gstPercent,
    gstAmount,
    rateMode: asMetal ? settings.rateMode : null,
    notify: {
      userId,
      asMetal,
      metalKey,
      grams: equivalentGrams,
      amt: creditAmount,
      txnType,
      orderType,
      balanceAfter,
      transactionId,
      contact,
    },
  };
}

/**
 * Sends the notification for a credited reward.
 *   welcome_scratch -> template (push + WhatsApp + email)
 *   everything else -> push only
 * Called through notifyRewardCredits(), which catches errors so they never reach the caller.
 */
async function _sendRewardCreditPush({
  userId,
  asMetal,
  metalKey,
  grams,
  amt,
  txnType,
  orderType,
  balanceAfter,
  transactionId,
  contact = null,
}) {
  const sourceLabel = (() => {
    if (orderType === "welcome_scratch") return "Welcome Bonus";
    if (orderType === "spin") return "Spin & Win";
    if (orderType === "scratch") return "Scratch Card";
    if (txnType === "spin_bonus") return "Spin & Win";
    if (txnType === "offer_bonus") return "Bonus Offer";
    return "Reward";
  })();

  const metalDisplay = metalKey === "silver" ? "Silver" : "Gold";
  const rewardAmount = `₹${Number(amt).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const pushValues = asMetal
    ? {
        REWARD_LABEL: sourceLabel,
        REWARD_AMOUNT: rewardAmount,
        REWARD_GRAMS: `${grams} g`,
        REWARD_METAL: metalDisplay,
        WALLET_BALANCE: `${balanceAfter} g`,
      }
    : {
        REWARD_LABEL: sourceLabel,
        REWARD_AMOUNT: rewardAmount,
        REWARD_GRAMS: "",
        REWARD_METAL: "",
        WALLET_BALANCE: `${balanceAfter} g`,
      };

  // ---- Welcome scratch: template -> push + WhatsApp ----
  if (orderType === "welcome_scratch") {
    await sendNotification({
      message_type: "template",
      purpose: "reward_credited_welcome",
      userId,
      email: contact?.email || undefined,
      mobileNumber: contact?.phoneNumber || undefined,
      values: {
        CUSTOMER_NAME: contact?.fullName || "", // {{1}}
        REWARD_AMOUNT: rewardAmount,            // {{2}}
        TRANSACTION_ID: transactionId,          // {{3}}
      },
      data: {
        type: "REWARD_CREDITED",
        txn_type: txnType,
        order_type: orderType,
        transaction_id: transactionId,
        amount: String(amt),
      },
      applicationType: "customer_application",
    });
    return;
  }

  // ---- Every other reward: push only ----
  await sendNotification({
    message_type: "push",
    purpose: asMetal ? "reward_credited_metal" : "reward_credited_cash",
    userId,
    values: pushValues,
    data: {
      type: "REWARD_CREDITED",
      txn_type: txnType,
      order_type: orderType,
      transaction_id: transactionId,
      metal: metalKey,
      grams: String(grams),
      amount: String(amt),
    },
  });
}

/**
 * Scratch card reward, called right after the card flips ISSUED -> SCRATCHED.
 *   BETTER_LUCK      -> nothing
 *   IMMEDIATE        -> credited to the wallet and transactions now
 *   AFTER_MIN_AMOUNT -> saved as a locked reward, credited by unlockLockedRewards() after payment
 *
 * After the transaction commits, the caller must run:
 *   if (result?.type === "credited") await notifyRewardCredits(result);
 */
async function applyScratchReward(tx, userCard) {
  const s = userCard.snapshot && typeof userCard.snapshot === "object" ? userCard.snapshot : {};
  const method = String(s.checkoutMethod || "").toUpperCase();

  if (method === "BETTER_LUCK") return { type: "none" };

  const amount = Number(s.finalAmount);
  if (!(amount > 0)) throw new Error("Scratch card has no reward amount");

  if (method === "AFTER_MIN_AMOUNT") {
    const locked = await tx.amigoLockedReward.create({
      data: {
        userId: userCard.userId,
        amountType: "FLAT", // percentage was already worked out into finalAmount when the card was issued
        amount,
        maxAmountCap: null,
        minAmount: s.minAmount,
        expiresAt: userCard.expiresAt,
        status: "LOCKED",
        source: "scratch_card",
        sourceId: userCard.id,
      },
    });
    return { type: "locked", lockedId: locked.id };
  }

  // IMMEDIATE
  const isMetal = s.scratchType === "SAVE_GOLD" || s.scratchType === "SAVE_SILVER";
  if (isMetal && !s.purity) throw new Error("Scratch card is missing its purity");

  const credited = await creditReward(tx, {
    userId: userCard.userId,
    metal: isMetal ? s.purity.metalType : null,
    amount,
    purity: isMetal ? s.purity : null,
    txnType: "offer_bonus",
    orderType: s.scratchType === "WELCOME" ? "welcome_scratch" : "scratch",
    transactionId: `SCRATCH-${userCard.id}`,
    notes: `Scratch card reward: ${s.name || userCard.id}`,
  });
  return { type: "credited", ...credited };
}

// Where a locked reward may be used and how it is paid out
async function resolveScope(tx, lr) {
  const cash = { metal: null, credit: "cash", purity: null };

  if (lr.source === "spin") {
    const [slot] = await tx.$queryRaw`
      SELECT offer_type, offer_metal_type FROM amigo_spin_slot WHERE id = ${lr.sourceId}
    `;
    const ecommerce = slot?.offer_type === "ECOMMERCE";
    const metal =
      !ecommerce && slot?.offer_metal_type ? String(slot.offer_metal_type).toLowerCase() : null;
    return {
      kind: ecommerce ? "ecommerce" : "digigold",
      metal,
      credit: metal ? "metal" : "cash",
      purity: null,
    };
  }

  if (lr.source === "scratch_card") {
    const uc = await tx.amigoUserScratchCard.findUnique({ where: { id: lr.sourceId } });
    const s = uc?.snapshot && typeof uc.snapshot === "object" ? uc.snapshot : {};
    const t = String(s.scratchType || "").toUpperCase();

    if (t === "SAVE_GOLD") return { kind: "digigold", metal: "gold", credit: "metal", purity: s.purity || null };
    if (t === "SAVE_SILVER") return { kind: "digigold", metal: "silver", credit: "metal", purity: s.purity || null };
    if (t === "PURCHASE_ORDER") return { kind: "ecommerce", ...cash };
    if (t === "CHIT") return { kind: "chit", ...cash };
    if (t === "WELCOME") return { kind: "digigold", welcome: true, ...cash }; // unlocks on any digigold payment
    return { kind: null, ...cash };
  }

  return { kind: null, ...cash };
}

/**
 * Call after a payment succeeds. Credits the locked rewards of this user whose
 * minimum amount this payment reached.
 *   kind          "digigold" | "ecommerce" | "chit"
 *   metal         "gold" | "silver"  (digigold orders only)
 *   orderAmount   the amount the user paid (used for the minimum and for percentage rewards)
 *   onlyRewardId  the reward applied at checkout (REWARD{id}); when set, only that one is credited
 *
 * After the transaction commits, the caller must run: await notifyRewardCredits(result);
 */
async function unlockLockedRewards(
  tx,
  { userId, orderAmount, kind, metal = null, orderId = null, onlyRewardId = null }
) {
  const paid = Number(orderAmount);
  if (!(paid > 0)) return [];

  const now = new Date();
  const rows = await tx.amigoLockedReward.findMany({
    where: {
      userId,
      status: "LOCKED",
      minAmount: { lte: paid },
      ...(onlyRewardId ? { id: Number(onlyRewardId) } : {}),
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { id: "asc" },
  });

  const unlocked = [];

  for (const lr of rows) {
    const scope = await resolveScope(tx, lr);
    if (scope.kind && kind && scope.kind !== kind) continue;
    if (scope.metal && metal && scope.metal !== String(metal).toLowerCase()) continue;

    // Only one request can flip LOCKED -> REDEEMED, so a reward is never paid twice
    const claimed = await tx.amigoLockedReward.updateMany({
      where: { id: lr.id, status: "LOCKED" },
      data: { status: "REDEEMED" },
    });
    if (claimed.count === 0) continue;

    let amount = Number(lr.amount);
    if (String(lr.amountType).toUpperCase() === "PERCENTAGE") {
      amount = (paid * Number(lr.amount)) / 100;
      if (lr.maxAmountCap) amount = Math.min(amount, Number(lr.maxAmountCap));
    }
    amount = round5(amount);
    if (!(amount > 0)) continue;

    const fromSpin = lr.source === "spin";
    const credited = await creditReward(tx, {
      userId,
      metal: scope.credit === "metal" ? scope.metal : null,
      amount,
      purity: scope.purity,
      txnType: fromSpin ? "spin_bonus" : "offer_bonus",
      orderType: fromSpin ? "spin" : scope.welcome ? "welcome_scratch" : "scratch",
      transactionId: `LOCKED-${lr.id}`,
      notes: `Unlocked reward ${lr.id}${orderId ? ` after order ${orderId}` : ""}`,
    });

    unlocked.push({ lockedRewardId: lr.id, amount, ...credited });
  }

  return unlocked;
}

// Unique id for rewards granted outside a spin record (see grantReward in the spin file)
const newRewardRef = (prefix) => `${prefix}-${crypto.randomBytes(6).toString("hex")}`;

// Send after the transaction commits, never inside it
async function notifyRewardCredits(results = []) {
  for (const r of [].concat(results)) {
    if (r?.notify) {
      await _sendRewardCreditPush(r.notify).catch((e) =>
        console.error("[rewards] notification failed:", e.message)
      );
    }
  }
}

module.exports = {
  creditReward,
  applyScratchReward,
  unlockLockedRewards,
  newRewardRef,
  notifyRewardCredits,
  resolveScope,
};