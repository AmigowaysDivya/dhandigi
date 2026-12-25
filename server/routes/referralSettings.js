const express = require("express");
const router = express.Router();
const QRCode = require("qrcode");
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const toDecimal = (val) =>
  val === "" || val === undefined || val === null ? null : val;

// ---- helpers: UI sends "yes"/"no", DB stores "0"/"1" as strings ----
function toBit(value) {
  if (value === undefined) return undefined;
  if (value !== "yes" && value !== "no") {
    throw new Error(`Invalid enable value: ${value}. Expected "yes" or "no".`);
  }
  return value === "yes" ? "1" : "0";
}

function fromBit(value) {
  if (value == null) return value;
  return value === "1" ? "yes" : "no";
}

// ---- helpers: UI sends [{label, value}], DB stores a single Json column as [{key, value}] ----
function toLevelsJson(levels) {
  if (levels === undefined) return undefined;
  return (levels || []).map((l) => ({ key: l.label, value: l.value }));
}

function fromLevelsJson(levelsJson) {
  if (!levelsJson) return [];
  return levelsJson.map((l) => ({ label: l.key, value: l.value }));
}

router.post("/get-referral-settings", requireAdminAuth, async (req, res) => {
  try {
    const row = await prisma.amigoReferralSettings.findUnique({
      where: { id: 1 },
    });

    if (!row) {
      return res.json({ success: true, data: null });
    }

    const data = {
      welcome_bonus_enabled: fromBit(row.welcomeBonusEnabled),
      welcome_bonus_amount: row.welcomeBonusAmount,

      reg_bonus_enabled: fromBit(row.regBonusEnabled),
      reg_bonus_type: row.regBonusType,
      reg_bonus_value: row.regBonusValue,
      reg_levels: fromLevelsJson(row.regLevels),

      save_bonus_enabled: fromBit(row.saveBonusEnabled),
      claim_save_bonus: row.claimSaveBonus,
      save_bonus_type: row.saveBonusType,
      save_bonus_value: row.saveBonusValue,
      min_save_amount: row.minSaveAmount,
      save_levels: fromLevelsJson(row.saveLevels),

      buy_bonus_enabled: fromBit(row.buyBonusEnabled),
      buy_bonus_type: row.buyBonusType,
      buy_bonus_value: row.buyBonusValue,
      min_buy_amount: row.minBuyAmount,
      buy_levels: fromLevelsJson(row.buyLevels),

      chit_bonus_enabled: fromBit(row.chitBonusEnabled),
      chit_bonus_type: row.chitBonusType,
      chit_bonus_value: row.chitBonusValue,
      min_chit_amount: row.minChitAmount,
      chit_levels: fromLevelsJson(row.chitLevels),

      redeem_by_weight: fromBit(row.redeemByWeight),
      redeem_by_cash: fromBit(row.redeemByCash),
      redeem_by_products: fromBit(row.redeemByProducts),
      redeem_by_shop: fromBit(row.redeemByShop),
      redeem_by_wallet: fromBit(row.redeemByWallet),

      minimum_withdraw_amount: row.minimumWithdrawAmount,
      minimum_withdraw_gold: row.minimumWithdrawGold,
      minimum_withdraw_silver: row.minimumWithdrawSilver,
      referral_base_url: row.referralBaseUrl ?? "",
    };

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.post("/get-referral-settings/server", async (req, res) => {
  try {
    const row = await prisma.amigoReferralSettings.findUnique({
      where: { id: 1 },
    });

    if (!row) {
      return res.json({ success: true, data: null });
    }

    const data = {
      welcome_bonus_enabled: fromBit(row.welcomeBonusEnabled),
      welcome_bonus_amount: row.welcomeBonusAmount,

      reg_bonus_enabled: fromBit(row.regBonusEnabled),
      reg_bonus_type: row.regBonusType,
      reg_bonus_value: row.regBonusValue,
      reg_levels: fromLevelsJson(row.regLevels),

      save_bonus_enabled: fromBit(row.saveBonusEnabled),
      claim_save_bonus: row.claimSaveBonus,
      save_bonus_type: row.saveBonusType,
      save_bonus_value: row.saveBonusValue,
      min_save_amount: row.minSaveAmount,
      save_levels: fromLevelsJson(row.saveLevels),

      buy_bonus_enabled: fromBit(row.buyBonusEnabled),
      buy_bonus_type: row.buyBonusType,
      buy_bonus_value: row.buyBonusValue,
      min_buy_amount: row.minBuyAmount,
      buy_levels: fromLevelsJson(row.buyLevels),

      chit_bonus_enabled: fromBit(row.chitBonusEnabled),
      chit_bonus_type: row.chitBonusType,
      chit_bonus_value: row.chitBonusValue,
      min_chit_amount: row.minChitAmount,
      chit_levels: fromLevelsJson(row.chitLevels),

      redeem_by_weight: fromBit(row.redeemByWeight),
      redeem_by_cash: fromBit(row.redeemByCash),
      redeem_by_products: fromBit(row.redeemByProducts),
      redeem_by_shop: fromBit(row.redeemByShop),
      redeem_by_wallet: fromBit(row.redeemByWallet),

      minimum_withdraw_amount: row.minimumWithdrawAmount,
      minimum_withdraw_gold: row.minimumWithdrawGold,
      minimum_withdraw_silver: row.minimumWithdrawSilver,
    };

    res.json({
      success: true,
      data,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.post("/save-referral-settings", requireAdminAuth, async (req, res) => {
  try {
    const {
      welcome_bonus_enabled,
      welcome_bonus_amount,

      reg_bonus_enabled,
      reg_bonus_type,
      reg_bonus_value,
      reg_levels,

      save_bonus_enabled,
      claim_save_bonus,
      save_bonus_type,
      save_bonus_value,
      min_save_amount,
      save_levels,

      buy_bonus_enabled,
      buy_bonus_type,
      buy_bonus_value,
      min_buy_amount,
      buy_levels,

      chit_bonus_enabled,
      chit_bonus_type,
      chit_bonus_value,
      min_chit_amount,
      chit_levels,

      redeem_by_weight,
      redeem_by_cash,
      redeem_by_products,
      redeem_by_shop,
      redeem_by_wallet,

      minimum_withdraw_amount,
      minimum_withdraw_gold,
      minimum_withdraw_silver,
      date_range_enabled,
      referral_base_url,
      start_date,
      end_date,
    } = req.body;

    const regLevelsJson = toLevelsJson(reg_levels);
    const saveLevelsJson = toLevelsJson(save_levels);
    const buyLevelsJson = toLevelsJson(buy_levels);
    const chitLevelsJson = toLevelsJson(chit_levels);

    const updateData = {
      ...(welcome_bonus_enabled !== undefined && {
        welcomeBonusEnabled: toBit(welcome_bonus_enabled),
      }),
      ...(welcome_bonus_amount !== undefined && {
        welcomeBonusAmount: welcome_bonus_amount,
      }),

      ...(reg_bonus_enabled !== undefined && {
        regBonusEnabled: toBit(reg_bonus_enabled),
      }),
      ...(reg_bonus_type !== undefined && {
        regBonusType: reg_bonus_type,
      }),
      ...(reg_bonus_value !== undefined && {
        regBonusValue: toDecimal(reg_bonus_value),
      }),
      ...(reg_levels !== undefined && {
        regLevels: regLevelsJson,
      }),

      ...(save_bonus_enabled !== undefined && {
        saveBonusEnabled: toBit(save_bonus_enabled),
      }),
      ...(claim_save_bonus !== undefined && {
        claimSaveBonus: claim_save_bonus,
      }),
      ...(save_bonus_type !== undefined && {
        saveBonusType: save_bonus_type,
      }),
      ...(save_bonus_value !== undefined && {
        saveBonusValue: toDecimal(save_bonus_value),
      }),
      ...(min_save_amount !== undefined && {
        minSaveAmount: toDecimal(min_save_amount),
      }),
      ...(save_levels !== undefined && {
        saveLevels: saveLevelsJson,
      }),

      ...(buy_bonus_enabled !== undefined && {
        buyBonusEnabled: toBit(buy_bonus_enabled),
      }),
      ...(buy_bonus_type !== undefined && {
        buyBonusType: buy_bonus_type,
      }),
      ...(buy_bonus_value !== undefined && {
        buyBonusValue: toDecimal(buy_bonus_value),
      }),
      ...(min_buy_amount !== undefined && {
        minBuyAmount: toDecimal(min_buy_amount),
      }),
      ...(buy_levels !== undefined && {
        buyLevels: buyLevelsJson,
      }),

      ...(chit_bonus_enabled !== undefined && {
        chitBonusEnabled: toBit(chit_bonus_enabled),
      }),
      ...(chit_bonus_type !== undefined && {
        chitBonusType: chit_bonus_type,
      }),
      ...(chit_bonus_value !== undefined && {
        chitBonusValue: toDecimal(chit_bonus_value),
      }),
      ...(min_chit_amount !== undefined && {
        minChitAmount: toDecimal(min_chit_amount),
      }),
      ...(chit_levels !== undefined && {
        chitLevels: chitLevelsJson,
      }),

      ...(redeem_by_weight !== undefined && {
        redeemByWeight: toBit(redeem_by_weight),
      }),
      ...(redeem_by_cash !== undefined && {
        redeemByCash: toBit(redeem_by_cash),
      }),
      ...(redeem_by_products !== undefined && {
        redeemByProducts: toBit(redeem_by_products),
      }),
      ...(redeem_by_shop !== undefined && {
        redeemByShop: toBit(redeem_by_shop),
      }),
      ...(redeem_by_wallet !== undefined && {
        redeemByWallet: toBit(redeem_by_wallet),
      }),

      ...(minimum_withdraw_amount !== undefined && {
        minimumWithdrawAmount: minimum_withdraw_amount,
      }),
      ...(minimum_withdraw_gold !== undefined && {
        minimumWithdrawGold: minimum_withdraw_gold,
      }),
      ...(minimum_withdraw_silver !== undefined && {
        minimumWithdrawSilver: minimum_withdraw_silver,
      }),

      ...(date_range_enabled !== undefined && {
        dateRangeEnabled: toBit(date_range_enabled),
      }),
      ...(referral_base_url !== undefined && {
        referralBaseUrl: referral_base_url,
      }),
      ...(start_date !== undefined && {
        startDate: start_date ? new Date(start_date) : null,
      }),
      ...(end_date !== undefined && {
        endDate: end_date ? new Date(end_date) : null,
      }),
    };

    const settings = await prisma.amigoReferralSettings.upsert({
      where: { id: 1 },

      update: updateData,

      create: {
        id: 1,
        welcomeBonusEnabled: toBit(welcome_bonus_enabled) ?? "0",
        welcomeBonusAmount: welcome_bonus_amount ?? null,

        regBonusEnabled: toBit(reg_bonus_enabled) ?? "0",
        regBonusType: reg_bonus_type ?? null,
        regBonusValue: toDecimal(reg_bonus_value),
        regLevels: regLevelsJson ?? [],

        saveBonusEnabled: toBit(save_bonus_enabled) ?? "0",
        claimSaveBonus: claim_save_bonus ?? "onetime",
        saveBonusType: save_bonus_type ?? null,
        saveBonusValue: toDecimal(save_bonus_value),
        minSaveAmount: toDecimal(min_save_amount),
        saveLevels: saveLevelsJson ?? [],

        buyBonusEnabled: toBit(buy_bonus_enabled) ?? "0",
        buyBonusType: buy_bonus_type ?? null,
        buyBonusValue: toDecimal(buy_bonus_value),
        minBuyAmount: toDecimal(min_buy_amount),
        buyLevels: buyLevelsJson ?? [],

        chitBonusEnabled: toBit(chit_bonus_enabled) ?? "0",
        chitBonusType: chit_bonus_type ?? null,
        chitBonusValue: toDecimal(chit_bonus_value),
        minChitAmount: toDecimal(min_chit_amount),
        chitLevels: chitLevelsJson ?? [],

        redeemByWeight: toBit(redeem_by_weight) ?? "0",
        redeemByCash: toBit(redeem_by_cash) ?? "0",
        redeemByProducts: toBit(redeem_by_products) ?? "0",
        redeemByShop: toBit(redeem_by_shop) ?? "0",
        redeemByWallet: toBit(redeem_by_wallet) ?? "0",

        minimumWithdrawAmount: minimum_withdraw_amount ?? "0",
        minimumWithdrawGold: minimum_withdraw_gold ?? "0",
        minimumWithdrawSilver: minimum_withdraw_silver ?? "0",
        referralBaseUrl: referral_base_url ?? null,
      },
    });

    res.json({
      success: true,
      message: "Settings saved successfully",
      data: settings,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// // ---------------------------------------------------------------------------
// // Resolves an orderId to its referral "type" — digigold / ecommerce / chit —
// // plus that order's current status. Cached per-request via orderTypeCache to
// // avoid duplicate DB lookups when multiple bonus rows share the same order.
// // ---------------------------------------------------------------------------
// async function resolveOrderType(orderId, orderTypeCache) {
//   if (!orderId) return null;
//   if (orderTypeCache.has(orderId)) return orderTypeCache.get(orderId);

//   const digiOrder = await prisma.digigoldOrder.findUnique({
//     where: { id: orderId },
//     select: { orderType: true, orderStatus: true },
//   });
//   if (digiOrder) {
//     const resolved = {
//       type: digiOrder.orderType === "buy" ? "ecommerce" : "digigold",
//       status: digiOrder.orderStatus, // "unpaid" | ... — confirm full set with your team
//     };
//     orderTypeCache.set(orderId, resolved);
//     return resolved;
//   }

//   const chitOrder = await prisma.amigoChitOrder.findUnique({
//     where: { id: orderId },
//     select: { status: true },
//   });
//   if (chitOrder) {
//     const resolved = { type: "chit", status: chitOrder.status }; // "1" = active by schema default
//     orderTypeCache.set(orderId, resolved);
//     return resolved;
//   }

//   orderTypeCache.set(orderId, null);
//   return null;
// }

// // ---------------------------------------------------------------------------
// // Decide the status label for a single referral row (after type filtering).
// // - No matching bonus rows -> they registered via the link, nothing else yet
// // - Matching order still pending/unpaid/processing -> "Processing"
// // - Bonus already earned  -> "Completed"
// // ---------------------------------------------------------------------------
// function resolveStatus({ hasMatchingRows, earned_amount, orderInfo }) {
//   if (!hasMatchingRows) return "Completed";
//   if (
//     orderInfo &&
//     ["unpaid", "pending", "processing"].includes(orderInfo.status)
//   )
//     return "Processing";
//   if (earned_amount > 0) return "Completed";
//   return "Completed";
// }

// // ---------------------------------------------------------------------------
// // Recursively build the referral downline for a user, following refer_by
// // connectivity in amigo_users, filtered by bonus "type" when one is given.
// // type: "all" | "digigold" | "ecommerce" | "chit"
// // maxDepth guards against runaway recursion on deep/broken chains.
// // ---------------------------------------------------------------------------
// async function buildReferralTree(
//   userId,
//   requestingUserId,
//   type,
//   orderTypeCache,
//   maxDepth = 5,
//   depth = 1,
// ) {
//   if (depth > maxDepth) return [];

//   const directReferrals = await prisma.amigoUsers.findMany({
//     where: { referBy: userId },
//     select: { id: true, customerId: true, fullName: true, created: true },
//     orderBy: { id: "asc" },
//   });

//   const result = [];
//   let s_no = 1;

//   for (const referral of directReferrals) {
//     // All bonus rows this specific referral earned for the ORIGINAL requesting user
//     const allBonusRows = await prisma.amigoReferralBonus.findMany({
//       where: { userId: requestingUserId, refereeUserId: referral.customerId },
//       orderBy: { id: "desc" },
//     });

//     // Resolve each row's real type (digigold/ecommerce/chit) via its order
//     const rowsWithType = await Promise.all(
//       allBonusRows.map(async (r) => ({
//         row: r,
//         orderInfo: await resolveOrderType(r.orderId, orderTypeCache),
//       })),
//     );

//     // Keep only rows matching the requested type ("all" = no filtering)
//     const matchingRows =
//       type === "all" || !type
//         ? rowsWithType
//         : rowsWithType.filter((r) => r.orderInfo?.type === type);

//     const earned_amount = matchingRows.reduce(
//       (sum, r) => sum + parseFloat(r.row.amount || "0"),
//       0,
//     );
//     const gold = matchingRows.reduce(
//       (sum, r) => sum + parseFloat(r.row.gold || "0"),
//       0,
//     );
//     const latestOrderInfo = matchingRows.length
//       ? matchingRows[0].orderInfo
//       : null;

//     const status = resolveStatus({
//       hasMatchingRows: matchingRows.length > 0,
//       earned_amount,
//       orderInfo: latestOrderInfo,
//     });

//     const sub_referrals = await buildReferralTree(
//       referral.id,
//       requestingUserId,
//       type,
//       orderTypeCache,
//       maxDepth,
//       depth + 1,
//     );

//     result.push({
//       created: referral.created
//         ? new Date(referral.created)
//             .toLocaleDateString("en-GB")
//             .split("/")
//             .join("-")
//         : "-",
//       referral_customer_id: referral.id,
//       referral_name: referral.fullName,
//       earned_amount: earned_amount.toFixed(2),
//       s_no: String(s_no++),
//       gold: gold.toFixed(4),
//       amount: earned_amount.toFixed(2),
//       status,
//       sub_referrals, // nested downline, same shape, recursively, same type filter applied
//       child: String(referral.id),
//       user_name: referral.fullName,
//       customer_id: referral.customerId,
//     });
//   }

//   return result;
// }

// // ---------------------------------------------------------------------------
// // Wallet balance summary: latest balanceAfter per metal = current balance,
// // sum of credit txns = credited, sum of debit txns = used.
// // NOTE: confirm your DigiCreditType enum values — assuming "credit"/"debit".
// // ---------------------------------------------------------------------------
// async function getWalletSummary(userId) {
//   const txns = await prisma.digiWalletTransaction.findMany({
//     where: { userId },
//     orderBy: { createdAt: "desc" },
//   });

//   const summary = {}; // per metalType: { balance, used, credited }

//   for (const t of txns) {
//     const metal = t.metalType; // "gold" | "silver"
//     if (!summary[metal]) {
//       summary[metal] = {
//         balance: parseFloat(t.balanceAfter),
//         used: 0,
//         credited: 0,
//       };
//     }
//     if (t.creditType === "credit") {
//       summary[metal].credited += parseFloat(t.amount);
//     } else {
//       summary[metal].used += parseFloat(t.amount);
//     }
//   }

//   return summary;
// }

// // ---------------------------------------------------------------------------
// // Route
// // ---------------------------------------------------------------------------
// router.post("/app-user-referral-bonus", async (req, res) => {
//   try {
//     const { user_id, current_page, per_page, type: typeRaw } = req.body;
//     const userId = Number(user_id);
//     const currentPage = parseInt(current_page) || 1;
//     const perPage = parseInt(per_page) || 10;
//     const type = typeRaw || "all"; // "all" | "digigold" | "ecommerce" | "chit"

//     if (!userId) {
//       return res.status(400).json({ text: "userId is required", data: null });
//     }

//     const user = await prisma.amigoUsers.findUnique({
//       where: { id: userId },
//       select: { id: true, customerId: true, fullName: true, referralKey: true },
//     });
//     if (!user) {
//       return res
//         .status(400)
//         .json({ text: "Incorrect credentials", data: null });
//     }

//     const [settings, adminSetting] = await Promise.all([
//       prisma.amigoReferralSettings.findUnique({ where: { id: 1 } }),
//       prisma.amigoAdminSetting.findFirst(),
//     ]);

//     // referral_types — dynamic, based on which bonus categories are enabled
//     const referral_types = [{ key: "all", value: "All" }];
//     if (settings?.regBonusEnabled === "1")
//       referral_types.push({ key: "registration", value: "Registration" });
//     if (settings?.saveBonusEnabled === "1")
//       referral_types.push({ key: "digigold", value: "Digigold" });
//     if (settings?.buyBonusEnabled === "1")
//       referral_types.push({ key: "ecommerce", value: "Ecommerce" });
//     if (settings?.chitBonusEnabled === "1")
//       referral_types.push({ key: "chit", value: "Chit" });

//     // Fresh cache per request — never share across users/requests
//     const orderTypeCache = new Map();

//     // Build the full connectivity tree (direct + all sub-referrals), filtered by type,
//     // then paginate the TOP level only (matches old PHP pagination behavior)
//     const fullTree = await buildReferralTree(
//       userId,
//       userId,
//       type,
//       orderTypeCache,
//     );
//     const total_referrals = fullTree.length; // direct referrals only
//     const start = (currentPage - 1) * perPage;
//     const referral_user_data = fullTree.slice(start, start + perPage);

//     const total_earned = fullTree.reduce(
//       (sum, r) => sum + parseFloat(r.earned_amount),
//       0,
//     );

//     // Real wallet balances — used ONLY to decide withdrawal eligibility below.
//     // (NOT shown directly in available_amount/gold/silver, which stay mirrored
//     // from settings per your earlier request.)
//     const wallet = await getWalletSummary(userId);
//     const goldWallet = wallet.gold || { balance: 0, used: 0, credited: 0 };
//     const silverWallet = wallet.silver || { balance: 0, used: 0, credited: 0 };

//     // ---- show_withdraw: threshold check against minimum_withdraw_* settings ----
//     const actualAmountBalance = total_earned; // referral cash earnings
//     const actualGoldBalance = goldWallet.balance; // from digi_wallet_transactions
//     const actualSilverBalance = silverWallet.balance;

//     const minAmount = parseFloat(settings?.minimumWithdrawAmount || "0");
//     const minGold = parseFloat(settings?.minimumWithdrawGold || "0");
//     const minSilver = parseFloat(settings?.minimumWithdrawSilver || "0");

//     const amountEligible =
//       settings?.redeemByWallet === "1" && actualAmountBalance >= minAmount;
//     const goldEligible =
//       settings?.redeemByWeight === "1" && actualGoldBalance >= minGold;
//     const silverEligible =
//       settings?.redeemByWeight === "1" && actualSilverBalance >= minSilver;

//     // OR logic: ANY one threshold met unlocks withdraw.
//     // Swap to && (AND) below if ALL three must be met simultaneously — confirm the real rule.
//     const show_withdraw =
//       amountEligible || goldEligible || silverEligible ? "1" : "0";
//     // const show_withdraw = (amountEligible && goldEligible && silverEligible) ? "1" : "0"; // AND version

//     const siteName = adminSetting?.companyName || "Dhan";
//     const baseUrl = (adminSetting?.companyUrl || "").replace(/\/$/, "");
//     const inviteLink = `${baseUrl}/site-settings/app-invite-friends/${user.referralKey}`;
//     const referralQr = await QRCode.toDataURL(inviteLink, {
//       width: 300,
//       margin: 1,
//     });

//     return res.status(200).json({
//       text: "Fetched successfully",
//       data: {
//         referral_settings: {
//           referral_key: user.referralKey,
//           save_gold: settings?.minimumWithdrawAmount ?? "0",
//           referral_bonus: settings?.regBonusValue?.toString() ?? "0.0000",
//           sitename: siteName,
//           invite_content: `I'm inviting you to use ${siteName}, You can purchase the gold by secure. Here's my referral code (${user.referralKey}). Click the link below and register your account.`,
//           show_referral_qr: "1",
//           referral_qr: referralQr,
//           invite_link: inviteLink,
//         },
//         total_referrals: String(total_referrals),
//         total_earned: total_earned.toFixed(2),
//         used_amount: (goldWallet.used + silverWallet.used).toFixed(2),

//         // Mirrored from settings, per your earlier request (not the live wallet balance)
//         available_amount: settings?.minimumWithdrawAmount ?? "0.00",
//         available_gold: settings?.minimumWithdrawGold ?? "0",
//         available_silver: settings?.minimumWithdrawSilver ?? "0",

//         show_withdraw, // now threshold-based, see logic above
//         show_gold: 0,
//         show_status: 1,
//         referral_types,
//         referral_user_data,
//       },
//       maintenance: adminSetting?.appMode === 1,
//     });
//   } catch (err) {
//     console.error(err);
//     return res.status(500).json({ success: false, message: "Server error" });
//   }
// });

function formatDate(date) {
  if (!date) return "-";
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}-${month}-${d.getFullYear()}`;
}

const EARN_TYPES = [
  "registration",
  "digigold",
  "digisilver",
  "ecommerce",
  "chit",
];

function emptyEarn() {
  return {
    registration: 0,
    digigold: 0,
    digisilver: 0,
    ecommerce: 0,
    chit: 0,
    gold: 0,
    total: 0,
  };
}

// Bonus notes look like:
//  "Level 2 registration bonus - new user 42 joined via referral"
//  "Level 1 save referral bonus - customer 42 order SAVE..."
// Keep that note format in the bonus code, this API reads it.
function parseBonusNote(notes) {
  const s = String(notes || "");
  const lv = s.match(/Level\s+(\d+)/i);
  const src = s.match(/(?:new user|customer)\s+(\d+)/i);
  return {
    level: lv ? parseInt(lv[1], 10) : null,
    sourceUserId: src ? parseInt(src[1], 10) : null,
  };
}

// how many referral levels are configured in settings (default 3)
function countLevels(...raws) {
  let max = 0;
  for (const raw of raws) {
    try {
      const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (Array.isArray(arr)) max = Math.max(max, arr.length);
    } catch (e) {
      // ignore bad json
    }
  }
  return max || 3;
}

// which referral "type" a wallet bonus row belongs to
function bonusRowType(row, metalByOrderId) {
  if (row.orderType === "reg_bonus") return "registration";
  if (row.orderType === "buy") return "ecommerce";
  if (row.orderType === "save" || row.orderType === "sip") {
    const metal = String(
      metalByOrderId.get(Number(row.refOrderId)) || "",
    ).toUpperCase();
    return metal === "SILVER" ? "digisilver" : "digigold";
  }
  return null;
}

// ---------------------------------------------------------------------------
// All referral bonuses EARNED by a user, grouped by type, level and source
// ---------------------------------------------------------------------------
async function getReferralEarnings(userId) {
  const rows = await prisma.digiWalletTransaction.findMany({
    where: {
      userId,
      creditType: "credit",
      OR: [
        { orderType: "reg_bonus" },
        {
          txnType: "referral_bonus",
          orderType: { in: ["save", "sip", "buy"] },
        },
      ],
    },
    orderBy: { id: "asc" },
  });

  const refOrderIds = [
    ...new Set(rows.map((r) => r.refOrderId).filter(Boolean)),
  ];
  const orders = refOrderIds.length
    ? await prisma.digigoldOrder.findMany({
        where: { id: { in: refOrderIds } },
        select: { id: true, metalType: true },
      })
    : [];
  const metalByOrderId = new Map(orders.map((o) => [o.id, o.metalType]));

  const byType = emptyEarn();
  const byLevel = {};
  const bySource = new Map(); // downline userId -> what this user earned from that person

  for (const r of rows) {
    const type = bonusRowType(r, metalByOrderId);
    if (!type) continue;

    const amount = parseFloat(r.amount || 0);
    const grams = parseFloat(r.goldGrams || 0);
    const { level, sourceUserId } = parseBonusNote(r.notes);

    byType[type] += amount;
    byType.total += amount;
    byType.gold += grams;
    if (level) byLevel[level] = (byLevel[level] || 0) + amount;

    if (sourceUserId) {
      if (!bySource.has(sourceUserId)) bySource.set(sourceUserId, emptyEarn());
      const e = bySource.get(sourceUserId);
      e[type] += amount;
      e.total += amount;
      e.gold += grams;
    }
  }

  return { byType, byLevel, bySource };
}

// ---------------------------------------------------------------------------
// Amount the user has USED (wallet debits)
// ---------------------------------------------------------------------------
async function getUsedAmount(userId) {
  const debit = await prisma.digiWalletTransaction.aggregate({
    where: { userId, creditType: "debit" },
    _sum: { amount: true },
  });
  return Math.abs(parseFloat(debit._sum.amount || 0));
}

// ---------------------------------------------------------------------------
// Downline by level using refer_by:
// levels[1] = direct referrals, levels[2] = their referrals, ...
// ---------------------------------------------------------------------------
async function getDownline(rootId, maxLevels) {
  const levels = {};
  const byParent = new Map();
  const seen = new Set([rootId]);
  let parents = [rootId];

  for (let depth = 1; depth <= maxLevels && parents.length; depth++) {
    const users = await prisma.amigoUsers.findMany({
      where: { referBy: { in: parents } },
      select: {
        id: true,
        customerId: true,
        fullName: true,
        phoneNumber: true,
        whatsappNumber: true,
        created: true,
        referBy: true,
      },
      orderBy: { id: "asc" },
    });

    const fresh = users.filter((u) => !seen.has(u.id));
    fresh.forEach((u) => {
      seen.add(u.id);
      if (!byParent.has(u.referBy)) byParent.set(u.referBy, []);
      byParent.get(u.referBy).push(u);
    });

    levels[depth] = fresh;
    parents = fresh.map((u) => u.id);
  }

  return { levels, byParent };
}

// keep only one type's numbers when the app filters by type
function pickType(e, type) {
  if (!type || type === "all") return e;
  const out = emptyEarn();
  out[type] = e[type] || 0;
  out.total = out[type];
  out.gold = e.gold;
  return out;
}

function nodeType(e) {
  if (e.chit > 0) return "chit";
  if (e.ecommerce > 0) return "ecommerce";
  if (e.digisilver > 0) return "digisilver";
  if (e.digigold > 0) return "digigold";
  return "registration";
}

// ---------------------------------------------------------------------------
// Nested referral tree in the response shape the app already uses
// ---------------------------------------------------------------------------
function buildTree(parentId, byParent, bySource, type) {
  const out = [];

  for (const u of byParent.get(parentId) || []) {
    const e = pickType(bySource.get(u.id) || emptyEarn(), type);
    const subs = buildTree(u.id, byParent, bySource, type);

    // when filtering by type, hide people with nothing of that type
    if (type !== "all" && e.total <= 0 && subs.length === 0) continue;

    const digiearned = e.digigold + e.digisilver;

    out.push({
      created: formatDate(u.created),
      referral_customer_id: String(u.customerId || u.id),
      referral_name: u.fullName || "",
      referee_user_id: String(u.id),
      digiearned: digiearned > 0 ? digiearned.toFixed(2) : "0",
      buy_referee_user_id: e.ecommerce > 0 ? String(u.id) : null,
      buy_earned: e.ecommerce > 0 ? e.ecommerce.toFixed(2) : "0",
      chit_referee_user_id: e.chit > 0 ? String(u.id) : null,
      chit_earned: e.chit > 0 ? e.chit.toFixed(2) : "0",
      registration_earned: e.registration.toFixed(2),
      earned_amount: e.total.toFixed(2),
      s_no: "",
      gold: e.gold.toFixed(4),
      amount: e.total.toFixed(2),
      status: "completed",
      type: nodeType(e),
      sub_referrals: subs,
      child: String(u.id),
      user_name: u.fullName || "",
      customer_id: String(u.customerId || u.id),
    });
  }

  out.forEach((n, i) => (n.s_no = String(i + 1)));
  return out;
}
async function getWithdrawOptions(settings) {
  if (!settings) return [];

  // 1. Fetch all referral redemption options directly from DB
  const navItems = await prisma.amigoNavigation.findMany({
    where: {
      slug: { contains: "for-referral" },
    },
    select: { id: true, name: true, slug: true },
    orderBy: { id: "asc" },
  });

  // 2. Filter: only return enabled ("1") and skip disabled ("0")
  return navItems.filter((nav) => {
    // Converts e.g. "redeem-by-weight-for-referral" -> "redeemByWeight" / "redeem_by_weight"
    const base = nav.slug.replace("-for-referral", "");
    const camelKey = base.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const snakeKey = base.replace(/-/g, "_");

    return String(settings[camelKey] ?? settings[snakeKey]) === "1";
  });
}

const firstLevelValue = (levels) => {
  const first = Array.isArray(levels) ? levels[0] : null;
  if (first == null) return null;
  if (typeof first === "object")
    return first.value ?? first.bonus ?? first.amount ?? null;
  return first;
};

const fmtBonus = (val, type) => {
  if (val == null || val === "") return "";
  return String(type).toLowerCase().includes("percent") ? `${val}%` : `₹${val}`;
};

// ===========================================================================
// ROUTE: POST /app-user-referral-bonus
// body: { user_id, current_page, per_page, type }
// type = all | registration | digigold | digisilver | ecommerce | chit
// ===========================================================================
router.post("/app-user-referral-bonus", async (req, res) => {
  try {
    const userId = Number(req.body.user_id ?? req.body.userId);
    const currentPage =
      parseInt(req.body.current_page || req.body.currentPage, 10) || 1;
    const perPage = parseInt(req.body.per_page || req.body.perPage, 10) || 10;
    const typeRaw = String(req.body.type || "all").toLowerCase();
    const type = EARN_TYPES.includes(typeRaw) ? typeRaw : "all";

    if (!userId) {
      return res.status(400).json({ text: "userId is required", data: null });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true, customerId: true, fullName: true, referralKey: true },
    });
    if (!user) {
      return res
        .status(400)
        .json({ text: "Incorrect credentials", data: null });
    }

    const [settings, adminSetting, mobileContent] = await Promise.all([
      prisma.amigoReferralSettings.findFirst(),
      prisma.amigoAdminSetting.findFirst(),
      prisma.amigoMobileContentNew.findFirst({ orderBy: { id: "desc" } }),
    ]);

    const isOn = (v) => String(v) === "1";

    const referral_types = [
      { key: "all", value: "All" },
      isOn(settings?.regBonusEnabled) && {
        key: "registration",
        value: "Registration",
      },
      isOn(settings?.saveBonusEnabled) && {
        key: "digigold",
        value: "Digigold",
      },
      isOn(settings?.saveBonusEnabled) && {
        key: "digisilver",
        value: "Digisilver",
      },
      isOn(settings?.buyBonusEnabled) && {
        key: "ecommerce",
        value: "Ecommerce",
      },
      isOn(settings?.chitBonusEnabled) && { key: "chit", value: "Chit" },
    ].filter(Boolean);

    const maxLevels = countLevels(
      settings?.regLevels,
      settings?.saveLevels,
      settings?.buyLevels,
      settings?.chitLevels,
    );

    const [earnings, usedAmount, downline, allOptions] = await Promise.all([
      getReferralEarnings(userId),
      getUsedAmount(userId),
      getDownline(userId, maxLevels),
      getWithdrawOptions(settings),
    ]);

    // referral tree (direct referrals paginated)
    const fullTree = buildTree(
      userId,
      downline.byParent,
      earnings.bySource,
      type,
    );
    const total_referrals = fullTree.length;
    const start = (currentPage - 1) * perPage;
    const referral_user_data = fullTree.slice(start, start + perPage);

    const total_earned_num =
      type === "all" ? earnings.byType.total : earnings.byType[type];

    // ---- withdraw rule -----------------------------------------------------
    // show only when the earned amount has reached the minimum withdraw amount
    // (available_amount = minimum_withdraw_amount) and at least one redeem
    // option is enabled
    const minWithdraw = parseFloat(settings?.minimumWithdrawAmount || 0);
    const totalEarnedAll = earnings.byType.total;
    const canWithdraw =
      allOptions.length > 0 &&
      totalEarnedAll > 0 &&
      totalEarnedAll >= minWithdraw;

    // invite link + QR
    const siteName = adminSetting?.companyName;
    const baseUrl = String(adminSetting?.companyUrl || "")
      .replace(/\/+$/, "")
      .replace(/\/site-settings\/site-settings$/, "");
    // const inviteLink = `${baseUrl}/invite-friends/${Buffer.from(String(user.referralKey)).toString("base64url")}`;
    // const referralQr = await QRCode.toDataURL(inviteLink, {
    //   width: 300,
    //   margin: 1,
    // });
    // const inviteLink = `${process.env.SONADhan_BASE_URL}/app-invite-friends/${user.referralKey}`;
    const inviteLink = `https://dhandigi.dhandigigold.com/api/app-invite-friends/${user.referralKey}`;
    const referralQr = await QRCode.toDataURL(inviteLink, {
      width: 300,
      margin: 1,
    });
    const defaultInvite = `I'm inviting you to use {SITE NAME}, You can purchase the gold by secure. Here's my referral code {LIVE REF Code}. Click the link below and register your account.`;

    const inviteTemplate =
      mobileContent?.inviteContent?.trim() || defaultInvite;

    const inviteContent = inviteTemplate
      .replace(/\{\s*LIVE REF Code\s*\}/gi, user.referralKey || "")
      .replace(/\{\s*SITE NAME\s*\}/gi, siteName || "");
    // 1) invite content + link
    const inviteContentWithLink = `${inviteContent}`;

    // 2) share content with variables replaced
    const welcomeBonus = isOn(settings?.welcomeBonusEnabled)
      ? fmtBonus(settings?.welcomeBonusAmount, "fixed")
      : "";

    const referralBonus = fmtBonus(
      firstLevelValue(settings?.regLevels) ?? settings?.regBonusValue,
      settings?.regBonusType,
    );

    const shareBaseUrl = settings?.referralBaseUrl?.trim() || "";
    const shareInviteLink =
      shareBaseUrl.endsWith("=") || shareBaseUrl.endsWith("/")
        ? `${shareBaseUrl}${user.referralKey}`
        : `${shareBaseUrl}/${user.referralKey}`;

    const defaultShare = `🎉 Join Our Gold Savings App & Enjoy Exciting Rewards! 🎁

Give your savings a golden start! ✨

🎁 {welcome_bonus} Welcome Bonus for eligible new users
💰 {referral_bonus} Referral Bonus for every successful referral
🌟 Start your gold savings journey with exciting benefits!

📲 Register today and invite your friends to be part of the golden journey!

🔗 Join Now: {referral_link}

*T&C apply.`;

    const shareTemplate =
      mobileContent?.shareInviteContent?.trim() || defaultShare;

    const inviteShareContent = shareTemplate
      .replace(/\{\s*welcome_bonus\s*\}/gi, welcomeBonus)
      .replace(/\{\s*referral_bonus\s*\}/gi, referralBonus)
      .replace(/\{\s*referral_link\s*\}/gi, shareInviteLink);

    return res.status(200).json({
      text: "Fetched successfully",
      data: {
        total_compound_interest: "0.00",
        referral_settings: {
          referral_key: user.referralKey || "",
          save_gold: (settings?.minimumWithdrawAmount ?? "1000").toString(),
          referral_bonus: (settings?.regBonusValue ?? "100").toString(),
          sitename: siteName,
          invite_content: inviteContentWithLink,
          invite_share_content: inviteShareContent,
          show_referral_qr: "1",
          referral_qr: referralQr,
          invite_link: inviteLink,
        },
        total_referrals: String(total_referrals),
        total_earned: total_earned_num.toFixed(2),
        used_amount: usedAmount.toFixed(3),
        // available_amount: (
        //   settings?.minimumWithdrawAmount ?? "1000"
        // ).toString(),
        // available_amount: total_earned_num.toFixed(2),
        available_amount: Math.max(
          0,
          earnings.byType.total - usedAmount,
        ).toFixed(2),
        available_gold: (settings?.minimumWithdrawGold ?? "0.32").toString(),
        available_silver: (settings?.minimumWithdrawSilver ?? "0.5").toString(),
        show_withdraw: canWithdraw ? "1" : "0",
        withdrawOptions: canWithdraw ? allOptions : [],
        show_gold: 0,
        show_status: 1,
        referral_types,
        referral_user_data,
      },
      maintenance: adminSetting?.appMode === 1,
    });
  } catch (err) {
    console.error("Referral Bonus Error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

router.get("/app-invite-friends/:code", (req, res) => {
  // allow only safe characters (the PHP version echoes the raw code, which is an XSS risk)
  const code = String(req.params.code || "").replace(/[^a-zA-Z0-9_-]/g, "");
  const ua = req.headers["user-agent"] || "";

  // const ANDROID_URL = process.env.ANDROID_APP_URL;
  // const IOS_URL = process.env.IOS_APP_URL;

  const ANDROID_URL =
    "https://play.google.com/store/apps/details?id=com.amigoways.Dhan";
  const IOS_URL = "https://apps.apple.com/us/app/Dhan-gold/id6762367337";

  // Android: straight redirect, same referrer format as PHP
  if (/android/i.test(ua)) {
    const referrer = encodeURIComponent(`referral_code=${code}`);
    return res.redirect(302, `${ANDROID_URL}&referrer=${referrer}`);
  }

  // iOS: page with button that copies "ref-<code>" then opens the App Store
  if (/iphone|ipad|ipod/i.test(ua)) {
    return res.send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Invite Friends & Earn Rewards</title>
  <style>
    body { font-family: -apple-system, 'Poppins', sans-serif; text-align: center; padding: 50px 16px; }
    h1 { font-size: 24px; }
    button { margin-top: 24px; padding: 14px 28px; font-size: 18px; border: 0; border-radius: 10px; background: #000; color: #fff; }
  </style>
</head>
<body>
  <h1>Tap the button below to download the app from the App Store.</h1>
  <input id="refInput" value="ref-${code}" readonly style="position:absolute;left:-9999px">
  <button onclick="copyRef()">Download on the App Store</button>

  <script>
    var IOS_URL = ${JSON.stringify(IOS_URL)};
    function go() { window.location.href = IOS_URL; }

    function copyRef() {
      var input = document.getElementById("refInput");
      input.select();
      input.setSelectionRange(0, 99999);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value).then(go).catch(function () {
          legacyCopy(input);
        });
      } else {
        legacyCopy(input);
      }
    }

    function legacyCopy(input) {
      try { document.execCommand("copy"); } catch (e) {}
      go(); // open the store either way
    }
  </script>
</body>
</html>`);
  }

  // Desktop / unknown: simple page with both store links
  res.send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <body style="font-family:sans-serif;text-align:center;padding:40px">
      <h3>Open this link on your phone to download the app</h3>
      <p><a href="${ANDROID_URL}">Google Play</a> | <a href="${IOS_URL}">App Store</a></p>
    </body>`);
});

// ---------------------------------------------------------------------------
// Total spend per referee — this is the friend's OWN order total, independent
// of which order actually triggered your bonus. Sums:
//   - DigigoldOrder.totalAmount (digigold saves/SIPs + ecommerce buys)
//   - AmigoChitOrder.totalPayable (chit)
// Only counts orders that actually went through (paymentStatus/status = paid).
// Returns Map(userId -> { paid, paidByType: { digigold, digisilver, ecommerce, chit } })
// ---------------------------------------------------------------------------
async function getSpentAmounts(userIds) {
  const result = new Map(
    userIds.map((id) => [
      id,
      {
        paid: 0,
        paidByType: {
          registration: 0,
          digigold: 0,
          digisilver: 0,
          ecommerce: 0,
          chit: 0,
        },
      },
    ]),
  );
  if (!userIds.length) return result;

  const [digiOrders, chitOrders] = await Promise.all([
    prisma.digigoldOrder.findMany({
      where: {
        userId: { in: userIds },
        paymentStatus: { in: ["paid", "success", "completed"] },
      },
      select: {
        userId: true,
        orderType: true,
        metalType: true,
        totalAmount: true,
        amount: true,
      },
    }),
    prisma.amigoChitOrder.findMany({
      where: { userId: { in: userIds } }, // AmigoChitOrder has no paymentStatus field — every row counted
      select: { userId: true, totalPayable: true, instalmentAmount: true },
    }),
  ]);

  for (const o of digiOrders) {
    const bucket = result.get(o.userId);
    if (!bucket) continue;
    const amt = parseFloat(o.totalAmount ?? o.amount ?? 0);
    const type =
      o.orderType === "buy"
        ? "ecommerce"
        : o.metalType === "silver"
          ? "digisilver"
          : "digigold";
    bucket.paid += amt;
    bucket.paidByType[type] += amt;
  }

  for (const o of chitOrders) {
    const bucket = result.get(o.userId);
    if (!bucket) continue;
    const amt = parseFloat(o.totalPayable ?? o.instalmentAmount ?? 0);
    bucket.paid += amt;
    bucket.paidByType.chit += amt;
  }

  return result;
}

// ===========================================================================
// ROUTE: POST /app-user-referral-model
// body: { userId, fromDate, toDate, perPage, currentPage, type }
// Returns level-wise totals: members / paid / incentive per level
// ===========================================================================
router.post("/app-user-referral-model", async (req, res) => {
  try {
    const userId = Number(req.body.userId ?? req.body.user_id);
    const perPage = parseInt(req.body.perPage) || 10;
    const currentPage = parseInt(req.body.currentPage) || 1;
    const typeRaw = String(req.body.type || "all").toLowerCase();
    const type = EARN_TYPES.includes(typeRaw) ? typeRaw : "all";
    const fromDate = req.body.fromDate ? new Date(req.body.fromDate) : null;
    const toDate = req.body.toDate ? new Date(req.body.toDate) : null;

    if (!userId) {
      return res
        .status(400)
        .json({ text: "Error", message: "userId is required", data: null });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      return res
        .status(400)
        .json({ text: "Error", message: "Incorrect credentials", data: null });
    }

    const settings = await prisma.amigoReferralSettings.findFirst();
    const maxLevels = countLevels(
      settings?.regLevels,
      settings?.saveLevels,
      settings?.buyLevels,
      settings?.chitLevels,
    );

    // downline.levels[depth] = array of users at that level (from document 8's helper)
    const [downline, earnings] = await Promise.all([
      getDownline(userId, maxLevels),
      getReferralEarnings(userId), // bySource: Map(refereeId -> {registration, digigold, digisilver, ecommerce, chit, gold, total})
    ]);

    const allUserIds = Object.values(downline.levels)
      .flat()
      .map((u) => u.id);
    const spendMap = await getSpentAmounts(allUserIds);

    const referralsdata = [];

    for (let level = 1; level <= maxLevels; level++) {
      const members = downline.levels[level] || [];
      if (!members.length) continue;

      let paid = 0;
      let incentive = 0;

      for (const m of members) {
        // optional date filter on the member's own join date
        if (fromDate && new Date(m.created) < fromDate) continue;
        if (toDate && new Date(m.created) > toDate) continue;

        const spend = spendMap.get(m.id) || { paid: 0, paidByType: {} };
        const earn = earnings.bySource.get(m.id) || emptyEarn();

        paid += type === "all" ? spend.paid : spend.paidByType[type] || 0;
        incentive += type === "all" ? earn.total : earn[type] || 0;
      }

      referralsdata.push({
        level: `Level ${level}`,
        members: String(members.length),
        paid: paid.toFixed(2),
        incentive: incentive.toFixed(3),
      });
    }

    // paginate the level rows themselves (rarely more than a handful of levels,
    // but kept consistent with the rest of your API's pagination pattern)
    const start = (currentPage - 1) * perPage;
    const pagedData = referralsdata.slice(start, start + perPage);

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
      data: { referralsdata: pagedData },
    });
  } catch (err) {
    console.error("Referral Model Error:", err);
    return res
      .status(500)
      .json({ text: "Error", message: "Server error", data: null });
  }
});

// ===========================================================================
// ROUTE: POST /app-user-referral-model-members
// body: { userId, level: "Level 1" | "Level 2" | ..., perPage, currentPage }
// ===========================================================================
router.post("/app-user-referral-model-members", async (req, res) => {
  try {
    const rootUserId = Number(req.body.userId ?? req.body.user_id);
    const targetLevel =
      parseInt(
        String(req.body.level || "Level 1").replace(/[^0-9]/g, ""),
        10,
      ) || 1;
    const perPage = parseInt(req.body.perPage || req.body.per_page, 10) || 10;
    const currentPage =
      parseInt(req.body.currentPage || req.body.current_page, 10) || 1;

    if (!rootUserId || isNaN(rootUserId)) {
      return res.status(400).json({ text: "userId is required", data: null });
    }

    const [earnings, downline] = await Promise.all([
      getReferralEarnings(rootUserId),
      getDownline(rootUserId, targetLevel),
    ]);

    const membersAtLevel = downline.levels[targetLevel] || [];
    const startIndex = (currentPage - 1) * perPage;
    const page = membersAtLevel.slice(startIndex, startIndex + perPage);
    const ids = page.map((m) => m.id);

    // how much each member has PAID (save/sip orders + buy orders), 2 queries
    const paidByUser = new Map();
    if (ids.length) {
      const [saveOrders, buyOrders] = await Promise.all([
        prisma.digigoldOrder.findMany({
          where: {
            userId: { in: ids },
            paymentStatus: { in: ["completed", "success", "paid", "Paid"] },
          },
          select: { userId: true, amount: true, totalAmount: true },
        }),
        prisma.amigoOrders.findMany({
          where: { userId: { in: ids }, paymentStatus: 1 },
          select: { userId: true, total: true },
        }),
      ]);

      for (const o of saveOrders) {
        paidByUser.set(
          o.userId,
          (paidByUser.get(o.userId) || 0) +
            parseFloat(o.totalAmount || o.amount || 0),
        );
      }
      for (const o of buyOrders) {
        paidByUser.set(
          o.userId,
          (paidByUser.get(o.userId) || 0) + parseFloat(o.total || 0),
        );
      }
    }

    const membersdata = page.map((m, idx) => {
      // what the ROOT user earned from this member
      const incentive = earnings.bySource.get(m.id)?.total || 0;

      return {
        id: String(startIndex + idx + 1),
        customer_id: String(m.customerId || m.id),
        name: m.fullName || "User",
        paid: (paidByUser.get(m.id) || 0).toFixed(2),
        incentive: incentive.toFixed(3),
        mobile_number: m.phoneNumber || m.whatsappNumber || "0000000",
        date: formatDate(m.created),
        level: String(targetLevel),
      };
    });

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
      data: {
        membersdata,
      },
    });
  } catch (error) {
    console.error("Referral Model Members API Error:", error);
    return res
      .status(500)
      .json({ text: "Internal Server Error", error: error.message });
  }
});

// const MAX_DEPTH = 50; // safety cap - walks level by level until nobody is left
// const EXPORT_CAP = 5000; // max rows returned when { all: true }

// // order_type / item -> text shown in the "Used For" column
// const PURPOSE_MAP = {
//   save: "Buy Gold (Savings)",
//   sip: "SIP",
//   buy: "Buy Gold",
//   buy_weight: "Buy By Weight",
//   buy_cash: "Buy By Cash",
//   sell: "Sell Gold",
//   chit: "Chit Payment",
// };
// const purposeOf = (orderType, item) =>
//   PURPOSE_MAP[String(orderType || "").toLowerCase()] ||
//   item ||
//   orderType ||
//   "Other";

// const num = (v) => (v === null || v === undefined ? 0 : Number(v));
// const mobileOf = (u) =>
//   `${u.phoneCode ? "+" + String(u.phoneCode).replace("+", "") + " " : ""}${u.phoneNumber || ""}`.trim();

// const SUCCESS = { status: "success" };

// // "YYYY-MM-DD" -> Date (start / end of that day)
// const parseDay = (v, end) => {
//   if (!v) return null;
//   const d = new Date(
//     `${String(v).slice(0, 10)}T${end ? "23:59:59.999" : "00:00:00.000"}`,
//   );
//   return isNaN(d) ? null : d;
// };

// // sort keys the front-end can send
// const DB_SORT = { custId: "customerId", fullName: "fullName" };
// const CALC_SORT = ["totalAmount", "usedAmount", "balanceAmount"];

// /**
//  * Walk refer_by level by level until there are no more referees (no fixed limit).
//  * returns Map<rootId, [{ level, users: [...] }]>  - only levels that have users
//  */
// async function getReferralLevels(rootIds, select) {
//   const result = new Map(rootIds.map((id) => [id, []]));
//   const visited = new Map(rootIds.map((id) => [id, new Set([id])])); // stops circular referrals
//   let frontier = new Map(rootIds.map((id) => [id, [id]])); // nodeId -> rootIds

//   for (let level = 1; level <= MAX_DEPTH; level++) {
//     const parentIds = [...frontier.keys()];
//     if (!parentIds.length) break;

//     const users = await prisma.amigoUsers.findMany({
//       where: { referBy: { in: parentIds } },
//       select: { id: true, referBy: true, ...select },
//       orderBy: { id: "asc" },
//     });

//     const next = new Map();
//     const bucket = new Map(); // rootId -> users found at this level
//     for (const u of users) {
//       for (const rootId of frontier.get(u.referBy) || []) {
//         const seen = visited.get(rootId);
//         if (seen.has(u.id)) continue;
//         seen.add(u.id);
//         if (!bucket.has(rootId)) bucket.set(rootId, []);
//         bucket.get(rootId).push(u);
//         if (!next.has(u.id)) next.set(u.id, []);
//         next.get(u.id).push(rootId);
//       }
//     }
//     for (const [rootId, list] of bucket)
//       result.get(rootId).push({ level, users: list });
//     frontier = next;
//   }
//   return result;
// }

// /** total earned (referral bonus credits) and used (debits) for many customers */
// async function getWalletTotals(ids) {
//   if (!ids.length) return { earned: new Map(), used: new Map() };
//   const [earnedRows, usedRows] = await Promise.all([
//     prisma.digiWalletTransaction.groupBy({
//       by: ["userId"],
//       where: {
//         userId: { in: ids },
//         creditType: "credit",
//         refReferralBonusId: { not: null },
//         ...SUCCESS,
//       },
//       _sum: { amount: true },
//     }),
//     prisma.digiWalletTransaction.groupBy({
//       by: ["userId"],
//       where: { userId: { in: ids }, creditType: "debit", ...SUCCESS },
//       _sum: { amount: true },
//     }),
//   ]);
//   return {
//     earned: new Map(earnedRows.map((r) => [r.userId, num(r._sum.amount)])),
//     used: new Map(
//       usedRows.map((r) => [r.userId, Math.abs(num(r._sum.amount))]),
//     ),
//   };
// }

// /** customers[] -> table rows (levels + amounts + usage) */
// async function buildRows(customers) {
//   if (!customers.length) return [];
//   const ids = customers.map((c) => c.id);

//   const [levelMap, totals, usageRows] = await Promise.all([
//     getReferralLevels(ids, {}),
//     getWalletTotals(ids),
//     prisma.digiWalletTransaction.groupBy({
//       by: ["userId", "orderType", "item", "metalType"],
//       where: { userId: { in: ids }, creditType: "debit", ...SUCCESS },
//       _sum: { amount: true, goldGrams: true },
//       _count: { _all: true },
//     }),
//   ]);

//   const usageMap = new Map();
//   usageRows.forEach((r) => {
//     if (!usageMap.has(r.userId)) usageMap.set(r.userId, []);
//     usageMap.get(r.userId).push({
//       purpose: purposeOf(r.orderType, r.item),
//       metal: r.metalType,
//       times: r._count._all,
//       amount: Math.abs(num(r._sum.amount)),
//       grams: Math.abs(num(r._sum.goldGrams)),
//     });
//   });

//   return customers.map((c) => {
//     const levels = levelMap
//       .get(c.id)
//       .map((l) => ({ level: l.level, count: l.users.length }));
//     const totalAmount = totals.earned.get(c.id) || 0;
//     const usedAmount = totals.used.get(c.id) || 0;
//     const usage = usageMap.get(c.id) || [];
//     return {
//       id: c.id,
//       custId: c.customerId,
//       fullName: c.fullName,
//       mobile: mobileOf(c),
//       levels, // e.g. [{level:1,count:2},{level:2,count:1}] - empty levels are skipped
//       refereesTotal: levels.reduce((n, l) => n + l.count, 0),
//       totalAmount,
//       usedAmount,
//       balanceAmount: Math.max(totalAmount - usedAmount, 0),
//       usedFor: [...new Set(usage.map((u) => u.purpose))].join(", ") || "-",
//       usage,
//     };
//   });
// }

// const CUSTOMER_SELECT = {
//   id: true,
//   customerId: true,
//   fullName: true,
//   phoneCode: true,
//   phoneNumber: true,
// };

// // ---------------------------------------------------------------
// // POST /referral/list
// // body: { page, limit, search, fromDate, toDate, customerIds, sortField, sortOrder, all }
// //   all: true  -> no paging (used by Excel / PDF / Print export)
// //   fromDate / toDate : "YYYY-MM-DD"  (filters on customer registration date)
// // ---------------------------------------------------------------
// router.post("/referral/list", async (req, res) => {
//   try {
//     const exportAll = req.body.all === true;
//     const page = Math.max(parseInt(req.body.page) || 1, 1);
//     const limit = Math.min(Math.max(parseInt(req.body.limit) || 10, 1), 100);
//     const search = (req.body.search || "").trim();
//     const from = parseDay(req.body.fromDate, false);
//     const to = parseDay(req.body.toDate, true);
//     const customerIds = (
//       Array.isArray(req.body.customerIds) ? req.body.customerIds : []
//     )
//       .map(Number)
//       .filter(Boolean);
//     const sortField = req.body.sortField || "";
//     const dir = req.body.sortOrder === "desc" ? "desc" : "asc";

//     const where = {
//       referredCustomers: { some: {} }, // only customers who referred someone
//       ...(customerIds.length && { id: { in: customerIds } }),
//       ...((from || to) && {
//         created: { ...(from && { gte: from }), ...(to && { lte: to }) },
//       }),
//       ...(search && {
//         OR: [
//           { fullName: { contains: search } },
//           { customerId: { contains: search } },
//           { phoneNumber: { contains: search } },
//         ],
//       }),
//     };

//     const total = await prisma.amigoUsers.count({ where });
//     let rows;

//     if (CALC_SORT.includes(sortField)) {
//       // amount sorting -> compute for all matches, sort in memory, then page
//       const all = await prisma.amigoUsers.findMany({
//         where,
//         select: CUSTOMER_SELECT,
//         orderBy: { id: "desc" },
//         take: EXPORT_CAP,
//       });
//       rows = await buildRows(all);
//       rows.sort((a, b) =>
//         dir === "asc"
//           ? a[sortField] - b[sortField]
//           : b[sortField] - a[sortField],
//       );
//       if (!exportAll) rows = rows.slice((page - 1) * limit, page * limit);
//     } else {
//       const orderBy = DB_SORT[sortField]
//         ? { [DB_SORT[sortField]]: dir }
//         : { id: "desc" };
//       const customers = await prisma.amigoUsers.findMany({
//         where,
//         select: CUSTOMER_SELECT,
//         orderBy,
//         ...(exportAll
//           ? { take: EXPORT_CAP }
//           : { skip: (page - 1) * limit, take: limit }),
//       });
//       rows = await buildRows(customers);
//     }

//     res.json({
//       success: true,
//       data: rows,
//       total,
//       page,
//       limit,
//       pagination: {
//         totalCount: total,
//         totalPages: exportAll ? 1 : Math.max(Math.ceil(total / limit), 1),
//       },
//     });
//   } catch (err) {
//     console.error("referral/list error:", err);
//     res.status(500).json({ success: false, message: "Internal server error" });
//   }
// });

// // ---------------------------------------------------------------
// // POST /referral/details   -> data for the "View" popup
// // body: { customerId: <amigo_users.id> }
// // returns every level that has referees (level 1 ... N) and each
// // referee's own total / used / balance amount
// // ---------------------------------------------------------------
// router.post("/referee-details", async (req, res) => {
//   try {
//     const { customerId, level } = req.body;
//     const parentId = parseInt(customerId, 10);

//     if (!parentId) {
//       return res
//         .status(400)
//         .json({ success: false, message: "Customer ID required" });
//     }

//     // 1. Traverse down to the requested referral level
//     let targetRefereeIds = [parentId];
//     for (let l = 1; l <= (level || 1); l++) {
//       const usersAtThisLevel = await prisma.amigoUsers.findMany({
//         where: { referBy: { in: targetRefereeIds } },
//         select: { id: true },
//       });
//       targetRefereeIds = usersAtThisLevel.map((u) => u.id);
//     }

//     if (targetRefereeIds.length === 0) {
//       return res
//         .status(200)
//         .json({ success: true, data: [], totalBonusForLevel: 0 });
//     }

//     // 2. Fetch referee user details
//     const referees = await prisma.amigoUsers.findMany({
//       where: { id: { in: targetRefereeIds } },
//       select: {
//         id: true,
//         customerId: true,
//         fullName: true,
//         phoneCode: true,
//         phoneNumber: true,
//         created: true,
//       },
//       orderBy: { created: "desc" },
//     });

//     // 3. Find bonuses received by the parent user (parentId)
//     const bonusTransactions = await prisma.digiWalletTransaction.findMany({
//       where: {
//         userId: parentId,
//         txnType: { in: ["referral_bonus", "welcome_bonus", "save", "chit"] },
//         creditType: "credit",
//       },
//       select: {
//         amount: true,
//         orderType: true,
//         notes: true,
//       },
//     });

//     let totalBonusForLevel = 0;

//     // 4. Map transactions & feature types to each referee
//     const formattedData = referees.map((ref) => {
//       // Find bonuses credited to the parent referencing this user
//       const matchingTxns = bonusTransactions.filter(
//         (tx) =>
//           tx.notes &&
//           (tx.notes.includes(ref.customerId) ||
//             tx.notes.includes(ref.fullName)),
//       );

//       const bonusReceived = matchingTxns.reduce(
//         (sum, t) => sum + parseFloat(t.amount || 0),
//         0,
//       );

//       // Detect feature activity types
//       const features = new Set(["register"]); // registration bonus is base
//       matchingTxns.forEach((tx) => {
//         if (tx.orderType === "save") features.add("save");
//         if (tx.orderType === "chit") features.add("chit");
//         if (tx.orderType === "buy") features.add("buy");
//       });

//       totalBonusForLevel += bonusReceived;

//       return {
//         id: ref.id,
//         customerId: ref.customerId,
//         fullName: ref.fullName,
//         phoneCode: ref.phoneCode,
//         phoneNumber: ref.phoneNumber,
//         created: ref.created,
//         features: Array.from(features),
//         bonusReceived: bonusReceived,
//       };
//     });

//     return res.status(200).json({
//       success: true,
//       data: formattedData,
//       totalBonusForLevel,
//     });
//   } catch (error) {
//     console.error("Referee details error:", error);
//     return res
//       .status(500)
//       .json({ success: false, message: "Internal server error" });
//   }
// });

const MAX_DEPTH = 50; // safety cap - walks level by level until nobody is left
const EXPORT_CAP = 5000; // max rows returned when { all: true }

// order_type / item -> text shown in the "Used For" column
const PURPOSE_MAP = {
  save: "Buy Gold (Savings)",
  sip: "SIP",
  buy: "Buy Gold",
  buy_weight: "Buy By Weight",
  buy_cash: "Buy By Cash",
  sell: "Sell Gold",
  chit: "Chit Payment",
};
const purposeOf = (orderType, item) =>
  PURPOSE_MAP[String(orderType || "").toLowerCase()] ||
  item ||
  orderType ||
  "Other";

const num = (v) => (v === null || v === undefined ? 0 : Number(v));
const round2 = (v) => Number((Number(v) || 0).toFixed(2));
const mobileOf = (u) =>
  `${u.phoneCode ? "+" + String(u.phoneCode).replace("+", "") + " " : ""}${u.phoneNumber || ""}`.trim();

// ---------------------------------------------------------------------------
// Which wallet rows count as REFERRAL BONUS earned by a referrer.
//  - registration level bonus : order_type = 'reg_bonus'
//  - save / sip / buy / chit   : txn_type = 'referral_bonus'
//  - old rows linked to amigo_referral_bonus (ref_referral_bonus_id)
// (welcome_bonus is the customer's OWN signup bonus, so it is not counted)
// ---------------------------------------------------------------------------
const BONUS_ROWS = [
  { orderType: "reg_bonus" },
  {
    txnType: "referral_bonus",
    orderType: { in: ["save", "sip", "buy", "chit"] },
  },
  { refReferralBonusId: { not: null } },
];

// wallet rows in this project are saved with status = NULL, so NULL counts
const STATUS_OK = {
  OR: [{ status: null }, { status: { in: ["success", "completed", "paid"] } }],
};

// "YYYY-MM-DD" -> Date (start / end of that day)
const parseDay = (v, end) => {
  if (!v) return null;
  const d = new Date(
    `${String(v).slice(0, 10)}T${end ? "23:59:59.999" : "00:00:00.000"}`,
  );
  return isNaN(d) ? null : d;
};

// sort keys the front-end can send
const DB_SORT = { custId: "customerId", fullName: "fullName" };
const CALC_SORT = ["totalAmount", "usedAmount", "balanceAmount"];

/**
 * Walk refer_by level by level until there are no more referees (no fixed limit).
 * returns Map<rootId, [{ level, users: [...] }]>  - only levels that have users
 */
async function getReferralLevels(rootIds, select) {
  const result = new Map(rootIds.map((id) => [id, []]));
  const visited = new Map(rootIds.map((id) => [id, new Set([id])])); // stops circular referrals
  let frontier = new Map(rootIds.map((id) => [id, [id]])); // nodeId -> rootIds

  for (let level = 1; level <= MAX_DEPTH; level++) {
    const parentIds = [...frontier.keys()];
    if (!parentIds.length) break;

    const users = await prisma.amigoUsers.findMany({
      where: { referBy: { in: parentIds } },
      select: { id: true, referBy: true, ...select },
      orderBy: { id: "asc" },
    });

    const next = new Map();
    const bucket = new Map(); // rootId -> users found at this level
    for (const u of users) {
      for (const rootId of frontier.get(u.referBy) || []) {
        const seen = visited.get(rootId);
        if (seen.has(u.id)) continue;
        seen.add(u.id);
        if (!bucket.has(rootId)) bucket.set(rootId, []);
        bucket.get(rootId).push(u);
        if (!next.has(u.id)) next.set(u.id, []);
        next.get(u.id).push(rootId);
      }
    }
    for (const [rootId, list] of bucket)
      result.get(rootId).push({ level, users: list });
    frontier = next;
  }
  return result;
}

/** total earned (referral bonus credits) and used (debits) for many customers */
async function getWalletTotals(ids) {
  if (!ids.length) return { earned: new Map(), used: new Map() };

  const [earnedRows, usedRows] = await Promise.all([
    prisma.digiWalletTransaction.groupBy({
      by: ["userId"],
      where: {
        userId: { in: ids },
        creditType: "credit",
        AND: [{ OR: BONUS_ROWS }, STATUS_OK],
      },
      _sum: { amount: true },
    }),
    prisma.digiWalletTransaction.groupBy({
      by: ["userId"],
      where: {
        userId: { in: ids },
        creditType: "debit",
        AND: [STATUS_OK],
      },
      _sum: { amount: true },
    }),
  ]);

  return {
    earned: new Map(earnedRows.map((r) => [r.userId, num(r._sum.amount)])),
    used: new Map(
      usedRows.map((r) => [r.userId, Math.abs(num(r._sum.amount))]),
    ),
  };
}

/** customers[] -> table rows (levels + amounts + usage) */
async function buildRows(customers) {
  if (!customers.length) return [];
  const ids = customers.map((c) => c.id);

  const [levelMap, totals, usageRows] = await Promise.all([
    getReferralLevels(ids, {}),
    getWalletTotals(ids),
    prisma.digiWalletTransaction.groupBy({
      by: ["userId", "orderType", "item", "metalType"],
      where: {
        userId: { in: ids },
        creditType: "debit",
        AND: [STATUS_OK],
      },
      _sum: { amount: true, goldGrams: true },
      _count: { _all: true },
    }),
  ]);

  const usageMap = new Map();
  usageRows.forEach((r) => {
    if (!usageMap.has(r.userId)) usageMap.set(r.userId, []);
    usageMap.get(r.userId).push({
      purpose: purposeOf(r.orderType, r.item),
      metal: r.metalType,
      times: r._count._all,
      amount: Math.abs(num(r._sum.amount)),
      grams: Math.abs(num(r._sum.goldGrams)),
    });
  });

  return customers.map((c) => {
    const levels = levelMap
      .get(c.id)
      .map((l) => ({ level: l.level, count: l.users.length }));
    const totalAmount = totals.earned.get(c.id) || 0;
    const usedAmount = totals.used.get(c.id) || 0;
    const usage = usageMap.get(c.id) || [];
    return {
      id: c.id,
      custId: c.customerId,
      fullName: c.fullName,
      mobile: mobileOf(c),
      levels, // e.g. [{level:1,count:2},{level:2,count:1}] - empty levels are skipped
      refereesTotal: levels.reduce((n, l) => n + l.count, 0),
      totalAmount,
      usedAmount,
      balanceAmount: Math.max(totalAmount - usedAmount, 0),
      usedFor: [...new Set(usage.map((u) => u.purpose))].join(", ") || "-",
      usage,
    };
  });
}

const CUSTOMER_SELECT = {
  id: true,
  customerId: true,
  fullName: true,
  phoneCode: true,
  phoneNumber: true,
};

// ---------------------------------------------------------------
// POST /referral/list
// body: { page, limit, search, fromDate, toDate, customerIds, sortField, sortOrder, all }
//   all: true  -> no paging (used by Excel / PDF / Print export)
//   fromDate / toDate : "YYYY-MM-DD"  (filters on customer registration date)
// ---------------------------------------------------------------
router.post("/referral/list", async (req, res) => {
  try {
    const exportAll = req.body.all === true;
    const page = Math.max(parseInt(req.body.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.body.limit) || 10, 1), 100);
    const search = (req.body.search || "").trim();
    const from = parseDay(req.body.fromDate, false);
    const to = parseDay(req.body.toDate, true);
    const customerIds = (
      Array.isArray(req.body.customerIds) ? req.body.customerIds : []
    )
      .map(Number)
      .filter(Boolean);
    const sortField = req.body.sortField || "";
    const dir = req.body.sortOrder === "desc" ? "desc" : "asc";

    const where = {
      referredCustomers: { some: {} }, // only customers who referred someone
      ...(customerIds.length && { id: { in: customerIds } }),
      ...((from || to) && {
        created: { ...(from && { gte: from }), ...(to && { lte: to }) },
      }),
      ...(search && {
        OR: [
          { fullName: { contains: search } },
          { customerId: { contains: search } },
          { phoneNumber: { contains: search } },
        ],
      }),
    };

    const total = await prisma.amigoUsers.count({ where });
    let rows;

    if (CALC_SORT.includes(sortField)) {
      // amount sorting -> compute for all matches, sort in memory, then page
      const all = await prisma.amigoUsers.findMany({
        where,
        select: CUSTOMER_SELECT,
        orderBy: { id: "desc" },
        take: EXPORT_CAP,
      });
      rows = await buildRows(all);
      rows.sort((a, b) =>
        dir === "asc"
          ? a[sortField] - b[sortField]
          : b[sortField] - a[sortField],
      );
      if (!exportAll) rows = rows.slice((page - 1) * limit, page * limit);
    } else {
      const orderBy = DB_SORT[sortField]
        ? { [DB_SORT[sortField]]: dir }
        : { id: "desc" };
      const customers = await prisma.amigoUsers.findMany({
        where,
        select: CUSTOMER_SELECT,
        orderBy,
        ...(exportAll
          ? { take: EXPORT_CAP }
          : { skip: (page - 1) * limit, take: limit }),
      });
      rows = await buildRows(customers);
    }

    res.json({
      success: true,
      data: rows,
      total,
      page,
      limit,
      pagination: {
        totalCount: total,
        totalPages: exportAll ? 1 : Math.max(Math.ceil(total / limit), 1),
      },
    });
  } catch (err) {
    console.error("referral/list error:", err);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// ---------------------------------------------------------------------------
// 1. Helper to map order_type + metal_type to user-friendly UI display labels
// ---------------------------------------------------------------------------
// ===========================================================================
// FEATURE & LABEL MAPPER
// Dynamically detects "Digi Gold" vs "Digi Silver" from metalType / item / notes
// ===========================================================================
function getFeatureInfo(orderType, metalType, item, notes) {
  const t = String(orderType || "").toLowerCase();
  const m = String(metalType || "").toLowerCase();
  const rawText = `${item || ""} ${notes || ""}`.toLowerCase();

  // 1. Registration Bonus
  if (t === "reg_bonus" || t === "register") {
    return {
      orderType: "reg_bonus",
      featureKey: "register",
      feature: "Registration",
    };
  }

  // 2. Digi Gold vs Digi Silver (Never combined)
  if (t === "save" || t === "sip") {
    const isSilver = m === "silver" || rawText.includes("silver");
    return {
      orderType: t,
      featureKey: isSilver ? "digi_silver" : "digi_gold",
      feature: isSilver ? "Digi Silver" : "Digi Gold",
    };
  }

  // 3. E-Commerce
  if (t === "buy" || t === "ecommerce") {
    return {
      orderType: "buy",
      featureKey: "ecommerce",
      feature: "E-Commerce",
    };
  }

  // 4. Chit Payment
  if (t === "chit") {
    return {
      orderType: "chit",
      featureKey: "chit",
      feature: "Chit Payment",
    };
  }

  return {
    orderType: t || "other",
    featureKey: t || "other",
    feature: orderType || "Other",
  };
}

// ---------------------------------------------------------------------------
// 2. Fetch every bonus transaction and keep them as separate records per referee
// ---------------------------------------------------------------------------
async function getBonusTransactionsByReferee(userId) {
  const rows = await prisma.digiWalletTransaction.findMany({
    where: {
      userId,
      creditType: "credit",
      AND: [{ OR: BONUS_ROWS }, STATUS_OK],
    },
    select: {
      id: true,
      amount: true,
      orderType: true,
      metalType: true,
      notes: true,
      createdAt: true,
    },
    orderBy: { id: "asc" },
  });

  // Map: refereeUserId -> Array of individual transaction objects
  const byReferee = new Map();

  for (const r of rows) {
    // Reads customer ID from notes like: "Level 2 save referral bonus - customer 42 order..."
    const match = String(r.notes || "").match(/(?:new user|customer)\s+(\d+)/i);
    if (!match) continue;
    const refereeId = parseInt(match[1], 10);

    if (!byReferee.has(refereeId)) {
      byReferee.set(refereeId, []);
    }
    byReferee.get(refereeId).push(r);
  }

  return byReferee;
}

// ---------------------------------------------------------------------------
// 3. New POST /referee-details (Splits each feature into its own table row)
// ---------------------------------------------------------------------------
router.post("/referee-details", async (req, res) => {
  try {
    const rootId = parseInt(req.body.customerId, 10);
    const onlyLevel = parseInt(req.body.level, 10) || null;

    if (!rootId) {
      return res
        .status(400)
        .json({ success: false, message: "Customer ID is required" });
    }

    const root = await prisma.amigoUsers.findUnique({
      where: { id: rootId },
      select: CUSTOMER_SELECT,
    });

    if (!root) {
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });
    }

    const [levelMap, txnsByReferee] = await Promise.all([
      getReferralLevels([rootId], { ...CUSTOMER_SELECT, created: true }),
      getBonusTransactionsByReferee(rootId),
    ]);

    const people = new Map([[root.id, root]]);
    const levels = [];
    let grandTotal = 0;

    for (const l of levelMap.get(rootId)) {
      const levelRows = [];

      for (const u of l.users) {
        const parent = people.get(u.referBy);
        const referredByText = parent
          ? `${parent.fullName || "-"} (${parent.customerId || "-"})`
          : "-";

        const txns = txnsByReferee.get(u.id) || [];

        if (txns.length > 0) {
          // EACH transaction creates 1 separate row
          for (const tx of txns) {
            const meta = getFeatureInfo(tx.orderType, tx.metalType);

            levelRows.push({
              txnId: tx.id,
              id: u.id,
              custId: u.customerId,
              fullName: u.fullName,
              mobile: mobileOf(u),
              referredBy: referredByText,
              joinedOn: u.created,
              orderType: meta.orderType,
              featureKey: meta.featureKey,
              feature: meta.feature, // "Registration", "Digi Gold / Silver", "E-Commerce"
              detail: meta.detail || null,
              bonusReceived: round2(tx.amount), // The exact amount for THIS feature only
              createdAt: tx.createdAt,
            });
          }
        } else {
          // If referee registered but hasn't bought anything yet (₹0 bonus)
          levelRows.push({
            txnId: null,
            id: u.id,
            custId: u.customerId,
            fullName: u.fullName,
            mobile: mobileOf(u),
            referredBy: referredByText,
            joinedOn: u.created,
            orderType: "register",
            featureKey: "register",
            feature: "Registration",
            detail: null,
            bonusReceived: 0.0,
            createdAt: u.created,
          });
        }
      }

      // Track users for next levels
      l.users.forEach((u) => people.set(u.id, u));

      const totalBonus = round2(
        levelRows.reduce((sum, r) => sum + r.bonusReceived, 0),
      );

      if (!onlyLevel || onlyLevel === l.level) {
        levels.push({
          level: l.level,
          totalBonus,
          totalReferees: l.users.length,
          rows: levelRows,
        });
        grandTotal += totalBonus;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        levels,
        totalBonus: round2(grandTotal),
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Referee details error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
});

// ---------- helpers (put above the route) ----------
const TXN_LABELS = {
  welcome_bonus: "Welcome Bonus",
  offer_bonus: "Order Bonus",
  referral_bonus: "Referral Bonus",
  wallet: "Wallet",
  subscription: "Subscription",
  interest: "Interest",
};

const txnLabel = (t) =>
  TXN_LABELS[t] ||
  String(t || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const fmtDate = (d) =>
  new Date(d)
    .toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })
    .replace(/\//g, "-");

// ---------- route ----------

//

// ---------------------------------------------------------------------------
// Total spend per referee — this is the friend's OWN order total, independent
// of which order actually triggered your bonus. Sums:
//   - DigigoldOrder.totalAmount (digigold saves/SIPs + ecommerce buys)
//   - AmigoChitOrder.totalPayable (chit)
// Only counts orders that actually went through (paymentStatus/status = paid).
// Returns Map(userId -> { paid, paidByType: { digigold, digisilver, ecommerce, chit } })
// ---------------------------------------------------------------------------
async function getSpentAmounts(userIds) {
  const result = new Map(
    userIds.map((id) => [
      id,
      {
        paid: 0,
        paidByType: {
          registration: 0,
          digigold: 0,
          digisilver: 0,
          ecommerce: 0,
          chit: 0,
        },
      },
    ]),
  );
  if (!userIds.length) return result;

  const [digiOrders, chitOrders] = await Promise.all([
    prisma.digigoldOrder.findMany({
      where: {
        userId: { in: userIds },
        paymentStatus: { in: ["paid", "success", "completed"] },
      },
      select: {
        userId: true,
        orderType: true,
        metalType: true,
        totalAmount: true,
        amount: true,
      },
    }),
    prisma.amigoChitOrder.findMany({
      where: { userId: { in: userIds } }, // AmigoChitOrder has no paymentStatus field — every row counted
      select: { userId: true, totalPayable: true, instalmentAmount: true },
    }),
  ]);

  for (const o of digiOrders) {
    const bucket = result.get(o.userId);
    if (!bucket) continue;
    const amt = parseFloat(o.totalAmount ?? o.amount ?? 0);
    const type =
      o.orderType === "buy"
        ? "ecommerce"
        : o.metalType === "silver"
          ? "digisilver"
          : "digigold";
    bucket.paid += amt;
    bucket.paidByType[type] += amt;
  }

  for (const o of chitOrders) {
    const bucket = result.get(o.userId);
    if (!bucket) continue;
    const amt = parseFloat(o.totalPayable ?? o.instalmentAmount ?? 0);
    bucket.paid += amt;
    bucket.paidByType.chit += amt;
  }

  return result;
}

// ===========================================================================
// ROUTE: POST /app-user-referral-model
// body: { userId, fromDate, toDate, perPage, currentPage, type }
// Returns level-wise totals: members / paid / incentive per level
// ===========================================================================
router.post("/app-user-referral-model", async (req, res) => {
  try {
    const userId = Number(req.body.userId ?? req.body.user_id);
    const perPage = parseInt(req.body.perPage) || 10;
    const currentPage = parseInt(req.body.currentPage) || 1;
    const typeRaw = String(req.body.type || "all").toLowerCase();
    const type = EARN_TYPES.includes(typeRaw) ? typeRaw : "all";
    const fromDate = req.body.fromDate ? new Date(req.body.fromDate) : null;
    const toDate = req.body.toDate ? new Date(req.body.toDate) : null;

    if (!userId) {
      return res
        .status(400)
        .json({ text: "Error", message: "userId is required", data: null });
    }

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      return res
        .status(400)
        .json({ text: "Error", message: "Incorrect credentials", data: null });
    }

    const settings = await prisma.amigoReferralSettings.findFirst();
    const maxLevels = countLevels(
      settings?.regLevels,
      settings?.saveLevels,
      settings?.buyLevels,
      settings?.chitLevels,
    );

    // downline.levels[depth] = array of users at that level (from document 8's helper)
    const [downline, earnings] = await Promise.all([
      getDownline(userId, maxLevels),
      getReferralEarnings(userId), // bySource: Map(refereeId -> {registration, digigold, digisilver, ecommerce, chit, gold, total})
    ]);

    const allUserIds = Object.values(downline.levels)
      .flat()
      .map((u) => u.id);
    const spendMap = await getSpentAmounts(allUserIds);

    const referralsdata = [];

    for (let level = 1; level <= maxLevels; level++) {
      const members = downline.levels[level] || [];
      if (!members.length) continue;

      let paid = 0;
      let incentive = 0;

      for (const m of members) {
        // optional date filter on the member's own join date
        if (fromDate && new Date(m.created) < fromDate) continue;
        if (toDate && new Date(m.created) > toDate) continue;

        const spend = spendMap.get(m.id) || { paid: 0, paidByType: {} };
        const earn = earnings.bySource.get(m.id) || emptyEarn();

        paid += type === "all" ? spend.paid : spend.paidByType[type] || 0;
        incentive += type === "all" ? earn.total : earn[type] || 0;
      }

      referralsdata.push({
        level: `Level ${level}`,
        members: String(members.length),
        paid: paid.toFixed(2),
        incentive: incentive.toFixed(3),
      });
    }

    // paginate the level rows themselves (rarely more than a handful of levels,
    // but kept consistent with the rest of your API's pagination pattern)
    const start = (currentPage - 1) * perPage;
    const pagedData = referralsdata.slice(start, start + perPage);

    return res.status(200).json({
      text: "Success",
      message: "Submitted successfully",
      data: { referralsdata: pagedData },
    });
  } catch (err) {
    console.error("Referral Model Error:", err);
    return res
      .status(500)
      .json({ text: "Error", message: "Server error", data: null });
  }
});

module.exports = router;
