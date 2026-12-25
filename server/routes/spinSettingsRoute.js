const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { getMcxRates } = require("../utils/mcxRates");
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { creditReward, newRewardRef ,notifyRewardCredits} = require("../utils/rewardWallet");
const { uploadFile, getImageUrl } = require("../middleware/upload");
const { issueScratchCard } = require("./scratch");
const { claimContestSpinWin, isSpinWindowOpen, spinDateString } = require("./contestRoutes"); // adjust the path if your contest file lives elsewhere
const { generateTxnId } = require("../utils/prefixTxnId");

const {
  getWalletTotals,
  GRAMS_FILTER,
  BONUS_TYPES,
  BONUS_ORDER_TYPES,
} = require("../utils/walletBalance");

const IMAGE_FOLDER = "spin_wheel";
const SCRATCH_IMAGE_FOLDER = "scratch_card";
// Folder where the coupon (special bonus settings) images are stored. Change it if yours differs.
const COUPON_IMAGE_FOLDER = "bonus_settings";
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const spinUpload = uploadFile(IMAGE_FOLDER, "image");

function handleImageUpload(req, res, next) {
  spinUpload.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "Image must be 10 MB or smaller" : err.message,
      });
    }
    next();
  });
}

const wheelUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOAD_ROOT, IMAGE_FOLDER);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomInt(1000000000)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isAudio = file.fieldname === "audio";
    const ok = file.mimetype.startsWith(isAudio ? "audio/" : "image/");
    cb(ok ? null : new Error(isAudio ? "Please choose an audio file" : "Please choose an image file"), ok);
  },
}).fields([{ name: "image", maxCount: 1 }, { name: "audio", maxCount: 1 }]);

function handleWheelUpload(req, res, next) {
  wheelUpload(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "File must be 10 MB or smaller" : err.message,
      });
    }
    next();
  });
}

function removeImageFile(filename) {
  if (!filename || String(filename).startsWith("http")) return;
  fs.unlink(path.join(UPLOAD_ROOT, IMAGE_FOLDER, path.basename(filename)), () => {});
}

const withImageUrl = (row) =>
  row
    ? {
        ...row,
        imageUrl: getImageUrl(row.image, IMAGE_FOLDER),
        audioUrl: row.winAudio ? getImageUrl(row.winAudio, IMAGE_FOLDER) : null,
      }
    : row;

// ==========================================
// CONSTANTS + HELPERS
// ==========================================

const SLOT_TYPES = ["WALLET_METAL", "REDEEM_AFTER_PAYMENT", "COUPON", "SCRATCH_CARD", "CONTEST", "NONE"];
const AMOUNT_TYPES = ["FLAT", "PERCENTAGE"];
const SCRATCH_TYPES = ["OFFERS", "GIFT", "SPIN", "PURCHASE_ORDER", "SAVE_GOLD", "SAVE_SILVER", "CHIT", "CONTEST"];
const VALIDITY_TYPES = ["ALL_TIME", "PARTICULAR"];
const EXPIRY_UNITS = ["DAYS", "MONTHS", "YEARS"];
const SPIN_PERIODS = ["DAY", "WEEK", "MONTH"];
const OFFER_TYPES = ["DIGIGOLD", "ECOMMERCE"];
const OFFER_METALS = ["gold", "silver"];
const OFFER_SLOT_TYPES = ["REDEEM_AFTER_PAYMENT", "COUPON", "SCRATCH_CARD"];
const WHEEL_TYPES = ["REGULAR", "CONTEST"];
// A contest wheel can only hold these box types
const CONTEST_WHEEL_SLOT_TYPES = ["CONTEST", "SCRATCH_CARD", "NONE"];
const MIN_SLOTS = 2;
const MAX_SLOTS = 12;

const round5 = (n) => Number(Number(n).toFixed(5));

function num(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN; // NaN = invalid
}

function toBool(v, def) {
  if (v === undefined || v === null || v === "") return def;
  return ["true", "1", "yes"].includes(String(v).toLowerCase());
}

function toDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

const isActiveStr = (s) => String(s || "").toLowerCase() === "active";
const hasNotEnded = (toDate, now = new Date()) => {
  if (!toDate) return true;
  const d = new Date(toDate);
  if (isNaN(d.getTime())) return false;
  // date-only strings (YYYY-MM-DD) stay valid through the whole last day
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(toDate).trim())) d.setUTCHours(23, 59, 59, 999);
  return d >= now;
};

// Adds N days / months / years to a date
function addToDate(from, value, unit) {
  const d = new Date(from);
  if (unit === "DAYS") d.setDate(d.getDate() + value);
  else if (unit === "MONTHS") d.setMonth(d.getMonth() + value);
  else d.setFullYear(d.getFullYear() + value);
  return d;
}

// When a reward from this box expires, or null when it never expires
function slotExpiry(slot, now) {
  return slot.hasExpiry && slot.expiryValue && slot.expiryUnit
    ? addToDate(now, slot.expiryValue, slot.expiryUnit)
    : null;
}

// A wheel is live when it is inside its dates.
// An ALL_TIME wheel has no dates (null), so it is always inside the window.
const liveWhere = (now) => ({
  AND: [
    { OR: [{ startDate: null }, { startDate: { lte: now } }] },
    { OR: [{ endDate: null }, { endDate: { gte: now } }] },
  ],
});

// One place for "which wheel is running".
// With wheel_id it uses that wheel. Without it, it picks the REGULAR wheel by default,
// so the existing app screens behave exactly as before.
// The contest screen sends wheel_type: "CONTEST".
function activeWheelWhere(body, now = new Date()) {
  const wid = parseInt(body?.wheel_id);
  const type = String(body?.wheel_type || "").toUpperCase() === "CONTEST" ? "CONTEST" : "REGULAR";
  return {
    status: "active",
    ...liveWhere(now),
    ...(Number.isInteger(wid) && wid > 0 ? { id: wid } : { wheelType: type }),
  };
}

// ==========================================
// VALIDATION
// ==========================================

function validateWheel(input, existing) {
  const name = String(input.name || "").trim();
  if (!name) return { error: "name is required" };

  const slotCount = num(input.slotCount);
  if (!(Number.isInteger(slotCount) && slotCount >= MIN_SLOTS && slotCount <= MAX_SLOTS)) {
    return { error: `slotCount must be a whole number from ${MIN_SLOTS} to ${MAX_SLOTS}` };
  }

  const validityType = String(input.validityType || "ALL_TIME").toUpperCase();
  if (!VALIDITY_TYPES.includes(validityType)) {
    return { error: "validityType must be ALL_TIME or PARTICULAR" };
  }

  // REGULAR: N spins per day / week / month.
  // CONTEST: N spins per member in total (only for members who qualified in the contest).
  const wheelType = String(input.wheelType || "REGULAR").toUpperCase();
  if (!WHEEL_TYPES.includes(wheelType)) return { error: "wheelType must be REGULAR or CONTEST" };

  let spinLimit;
  let spinPeriod;
  let spinsPerMember = null;

  if (wheelType === "CONTEST") {
    spinsPerMember = num(input.spinsPerMember);
    if (!(Number.isInteger(spinsPerMember) && spinsPerMember >= 1)) {
      return { error: "spinsPerMember must be a whole number of 1 or more" };
    }
    spinLimit = spinsPerMember; // keeps the old column consistent
    spinPeriod = "DAY"; // not used for contest wheels
  } else {
    spinLimit = num(input.spinLimit);
    if (!(Number.isInteger(spinLimit) && spinLimit >= 1)) {
      return { error: "spinLimit must be a whole number of 1 or more" };
    }
    spinPeriod = String(input.spinPeriod || "").toUpperCase();
    if (!SPIN_PERIODS.includes(spinPeriod)) {
      return { error: "spinPeriod must be DAY, WEEK or MONTH" };
    }
  }

  // Dates are only asked for (and saved) when the wheel runs on particular dates
  let startDate = null;
  let endDate = null;
  if (validityType === "PARTICULAR") {
    startDate = toDate(input.startDate);
    endDate = toDate(input.endDate);
    if (!startDate || !endDate) return { error: "valid startDate and endDate are required" };
    if (endDate <= startDate) return { error: "endDate must be after startDate" };
  }

  return {
    data: {
      name,
      description: input.description ? String(input.description).trim() : null,
      image: input.image ? String(input.image).trim() : null,
      winAudio: input.winAudio ? String(input.winAudio).trim() : null,
      slotCount,
      wheelType,
      spinLimit,
      spinPeriod,
      spinsPerMember,
      validityType,
      startDate,
      endDate,
    },
  };
}

// Validates one slot against its type. Unused fields are always saved as null.
async function validateSlot(input, wheel, selfId) {
  const label = String(input.label || "").trim();
  if (!label) return { error: "label is required" };

  const slotType = String(input.slotType || "").toUpperCase();
  if (!SLOT_TYPES.includes(slotType)) {
    return { error: `slotType must be one of: ${SLOT_TYPES.join(", ")}` };
  }

  // Contest wheel and regular wheel allow different box types
  if (wheel.wheelType === "CONTEST" && !CONTEST_WHEEL_SLOT_TYPES.includes(slotType)) {
    return { error: "A contest wheel only allows CONTEST, SCRATCH_CARD or NONE boxes" };
  }
  if (wheel.wheelType !== "CONTEST" && slotType === "CONTEST") {
    return { error: "CONTEST boxes are only allowed on a contest wheel" };
  }

  const position = num(input.position);
  if (!(Number.isInteger(position) && position >= 1 && position <= wheel.slotCount)) {
    return { error: `position must be a whole number from 1 to ${wheel.slotCount}` };
  }
  const clash = await prisma.amigoSpinSlot.findFirst({
    where: { wheelId: wheel.id, position, ...(selfId && { NOT: { id: selfId } }) },
  });
  if (clash) return { error: `position ${position} is already used by another slot` };

  const weight = num(input.weight);
  if (!(weight > 0 && weight <= 100)) {
    return { error: "weight (probability %) must be greater than 0 and at most 100" };
  }

  const d = {
    amountType: null, amount: null, maxAmountCap: null, minAmount: null,
    metalType: null, purityId: null, bonusSettingId: null, scratchCardId: null,
    hasExpiry: false, expiryValue: null, expiryUnit: null,
    offerType: null, offerMetalType: null, navigationId: null,
  };

  const amount = num(input.amount);
  const maxAmountCap = num(input.maxAmountCap);
  const minAmount = num(input.minAmount);
  const purityId = num(input.purityId);
  const bonusSettingId = num(input.bonusSettingId);
  const scratchCardId = num(input.scratchCardId);
  const expiryValue = num(input.expiryValue);

  for (const [k, v] of Object.entries({ amount, maxAmountCap, minAmount, purityId, bonusSettingId, scratchCardId, expiryValue })) {
    if (Number.isNaN(v)) return { error: `${k} must be a number` };
  }

  // "Will it expire?" Yes / No. Only REDEEM_AFTER_PAYMENT and COUPON boxes can expire.
  const parseExpiry = () => {
    if (!toBool(input.hasExpiry, false)) return { hasExpiry: false, expiryValue: null, expiryUnit: null };
    if (!(Number.isInteger(expiryValue) && expiryValue >= 1)) {
      return { error: "expiry number must be a whole number of 1 or more" };
    }
    const expiryUnit = String(input.expiryUnit || "").toUpperCase();
    if (!EXPIRY_UNITS.includes(expiryUnit)) {
      return { error: "expiry unit must be DAYS, MONTHS or YEARS" };
    }
    return { hasExpiry: true, expiryValue, expiryUnit };
  };

  // Where the offer applies: digigold (needs gold / silver) or ecommerce, plus the screen to open
  const parseOffer = async () => {
    const offerType = String(input.offerType || "").toUpperCase();
    if (!OFFER_TYPES.includes(offerType)) return { error: "offerType must be DIGIGOLD or ECOMMERCE" };

    let offerMetalType = null;
    if (offerType === "DIGIGOLD") {
      offerMetalType = String(input.offerMetalType || "").toLowerCase();
      if (!OFFER_METALS.includes(offerMetalType)) {
        return { error: "offerMetalType must be gold or silver for DIGIGOLD" };
      }
    }

    const navigationId = num(input.navigationId);
    if (!(Number.isInteger(navigationId) && navigationId > 0)) return { error: "navigationId is required" };
    const nav = await prisma.amigoNavigation.findUnique({ where: { id: navigationId } });
    if (!nav) return { error: "Selected navigation does not exist" };

    return { offerType, offerMetalType, navigationId };
  };

  if (slotType === "WALLET_METAL") {
    // Immediate credit to the wallet as gold or silver, flat rupee amount
    const metalType = String(input.metalType || "").toLowerCase();
    if (!["gold", "silver"].includes(metalType)) return { error: "metalType must be gold or silver" };
    if (!(Number.isInteger(purityId) && purityId > 0)) return { error: "purityId is required" };
    if (!(amount > 0)) return { error: "amount must be greater than 0" };

    const purity = await prisma.purityType.findUnique({ where: { id: purityId } });
    if (!purity) return { error: "Selected purity does not exist" };
    if (!isActiveStr(purity.status)) return { error: "Selected purity is inactive" };
    if (String(purity.metalType).toLowerCase() !== metalType) {
      return { error: `Selected purity is not a ${metalType} purity` };
    }

    Object.assign(d, { metalType, purityId, amountType: "FLAT", amount: round5(amount) });
  } else if (slotType === "REDEEM_AFTER_PAYMENT") {
    // Amount or percent, usable only after a payment of at least minAmount
    const amountType = String(input.amountType || "").toUpperCase();
    if (!AMOUNT_TYPES.includes(amountType)) return { error: "amountType must be FLAT or PERCENTAGE" };
    if (!(amount > 0)) return { error: "amount must be greater than 0" };
    if (amountType === "PERCENTAGE" && amount > 100) return { error: "percentage cannot exceed 100" };
    if (amountType === "PERCENTAGE" && maxAmountCap !== null && !(maxAmountCap > 0)) {
      return { error: "maxAmountCap must be greater than 0" };
    }
    if (!(minAmount > 0)) return { error: "minAmount is required for redeem after payment" };
    const ex = parseExpiry();
    if (ex.error) return { error: ex.error };

    const offer = await parseOffer();
    if (offer.error) return { error: offer.error };

    Object.assign(d, {
      amountType,
      amount: round5(amount),
      maxAmountCap: amountType === "PERCENTAGE" && maxAmountCap !== null ? round5(maxAmountCap) : null,
      minAmount: round5(minAmount),
      ...ex,
      ...offer,
    });
  } else if (slotType === "COUPON") {
    if (!(Number.isInteger(bonusSettingId) && bonusSettingId > 0)) return { error: "bonusSettingId is required" };
    const bs = await prisma.amigoDigiOrderExtraBonusSettings.findUnique({ where: { id: bonusSettingId } });
    if (!bs) return { error: "Selected bonus setting does not exist" };
    if (!isActiveStr(bs.status)) return { error: "Selected bonus setting is inactive" };
    if (!hasNotEnded(bs.toDate)) return { error: "Selected bonus setting has already ended" };
    const ex = parseExpiry();
    if (ex.error) return { error: ex.error };

    const offer = await parseOffer();
    if (offer.error) return { error: offer.error };

    Object.assign(d, { bonusSettingId, ...ex, ...offer });
  } else if (slotType === "SCRATCH_CARD") {
    // Any scratch card type on a regular wheel, only type CONTEST on a contest wheel.
    // The prize stays hidden until scratched.
    if (!(Number.isInteger(scratchCardId) && scratchCardId > 0)) return { error: "scratchCardId is required" };
    const card = await prisma.amigoScratchCard.findUnique({ where: { id: scratchCardId } });
    if (!card) return { error: "Selected scratch card does not exist" };
    if (card.status !== "active") return { error: "Selected scratch card is inactive" };
    if (card.amountType === "PERCENTAGE") {
      return { error: "A percentage scratch card needs an order amount, so it cannot be a spin slot. Use a FLAT card." };
    }
    if (wheel.wheelType === "CONTEST" && card.scratchType !== "CONTEST") {
      return { error: "A contest wheel needs a scratch card of type CONTEST" };
    }

    // A contest wheel has no navigation / offer target
    const offer = wheel.wheelType === "CONTEST" ? {} : await parseOffer();
    if (offer.error) return { error: offer.error };

    Object.assign(d, { scratchCardId, ...offer });
  }
  // CONTEST needs nothing else, the contest in contest management links to this box.
  // NONE ("better luck next time") needs nothing else.

  return {
    data: {
      wheelId: wheel.id,
      position,
      label,
      description: input.description ? String(input.description).trim() : null,
      winningContent: input.winningContent ? String(input.winningContent).trim() : null,
      image: input.image ? String(input.image).trim() : null,
      slotType,
      weight: round5(weight),
      isActive: toBool(input.isActive, true),
      ...d,
    },
  };
}

// A wheel can go live only when every box is filled and probabilities total 100
function readiness(wheel, slots) {
  const problems = [];
  const active = slots.filter((s) => s.isActive);

  if (active.length !== wheel.slotCount) {
    problems.push(`Needs ${wheel.slotCount} active slots, found ${active.length}`);
  }
  const positions = new Set(active.map((s) => s.position));
  for (let p = 1; p <= wheel.slotCount; p++) {
    if (!positions.has(p)) problems.push(`Position ${p} is empty`);
  }
  const weightSum = round5(active.reduce((sum, s) => sum + Number(s.weight), 0));
  if (Math.abs(weightSum - 100) > 0.001) {
    problems.push(`Probabilities total ${weightSum}%, they must total 100%`);
  }
  return { ok: problems.length === 0, problems, weightSum };
}

// Adds names/images of the linked purity, bonus setting, scratch card and contest
async function attachRefs(slots) {
  const ids = (k) => [...new Set(slots.map((s) => s[k]).filter(Boolean))];
  const slotIds = slots.map((s) => s.id);

  const [purities, bonuses, cards, offerRows, contests] = await Promise.all([
    ids("purityId").length
      ? prisma.purityType.findMany({ where: { id: { in: ids("purityId") } } })
      : [],
    ids("bonusSettingId").length
      ? prisma.amigoDigiOrderExtraBonusSettings.findMany({ where: { id: { in: ids("bonusSettingId") } } })
      : [],
    ids("scratchCardId").length
      ? prisma.amigoScratchCard.findMany({ where: { id: { in: ids("scratchCardId") } } })
      : [],
    slotIds.length
      ? prisma.$queryRaw`
          SELECT id, offer_type, offer_metal_type, navigation_id
          FROM amigo_spin_slot
          WHERE id = ANY(${slotIds}::int[])
        `
      : [],
    slotIds.length
      ? prisma.amigoContest.findMany({
          where: { spinSlotId: { in: slotIds } },
          select: { id: true, title: true, spinSlotId: true, status: true },
        })
      : [],
  ]);
  const byId = (arr) => new Map(arr.map((x) => [x.id, x]));
  const P = byId(purities), B = byId(bonuses), C = byId(cards), O = byId(offerRows);

  const contestBySlot = new Map();
  for (const c of contests) {
    if (!contestBySlot.has(c.spinSlotId)) contestBySlot.set(c.spinSlotId, []);
    contestBySlot.get(c.spinSlotId).push({ id: c.id, title: c.title, status: c.status });
  }

  return slots.map((s) => {
    const card = C.get(s.scratchCardId);
    const offer = O.get(s.id);
    return {
      ...withImageUrl(s),
      offerType: offer?.offer_type ?? null,
      offerMetalType: offer?.offer_metal_type ?? null,
      navigationId: offer?.navigation_id ?? null,
      purity: P.get(s.purityId) || null,
      bonusSetting: B.get(s.bonusSettingId) || null,
      scratchCard: card
        ? { id: card.id, name: card.name, scratchType: card.scratchType, amountType: card.amountType, amount: card.amount, imageUrl: getImageUrl(card.image, "scratch_card") }
        : null,
      contests: contestBySlot.get(s.id) || [], // contests linked to this box (CONTEST boxes)
    };
  });
}

// ==========================================
// ADMIN: OPTIONS FOR THE FORM DROPDOWNS
// body: { scratchType? }  -> filters the scratch card list (e.g. "SPIN" or "CONTEST")
// ==========================================

router.post("/spin-options", requireAdminAuth, async (req, res) => {
  try {
    const now = new Date();
    const scratchType = req.body.scratchType ? String(req.body.scratchType).toUpperCase() : null;

    const [purities, bonusSettings, scratchCards, navigations] = await Promise.all([
      prisma.purityType.findMany({
        where: { status: { equals: "active", mode: "insensitive" } },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { id: true, metalType: true, purityName: true, purityValue: true, karatLabel: true },
      }),
      prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where: { status: { equals: "active", mode: "insensitive" } },
        orderBy: { id: "desc" },
      }),
      prisma.amigoScratchCard.findMany({
        where: {
          status: "active",
          amountType: "FLAT",
          endDate: { gte: now },
          ...(scratchType && { scratchType }),
        },
        orderBy: { id: "desc" },
        select: { id: true, name: true, image: true, scratchType: true, amount: true, checkoutMethod: true, minAmount: true, endDate: true },
      }),
      prisma.amigoNavigation.findMany({
        orderBy: { id: "desc" },
        select: { id: true, name: true, slug: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        wheelTypes: WHEEL_TYPES,
        // slot types for a REGULAR wheel
        slotTypes: [
          { value: "WALLET_METAL", label: "Add to wallet now (gold / silver)", fields: ["metalType", "purityId", "amount"] },
          { value: "REDEEM_AFTER_PAYMENT", label: "Redeem after payment", fields: ["amountType", "amount", "maxAmountCap", "minAmount", "hasExpiry", "expiryValue", "expiryUnit", "offerType", "offerMetalType", "navigationId"] },
          { value: "COUPON", label: "Coupon (special bonus settings)", fields: ["bonusSettingId", "hasExpiry", "expiryValue", "expiryUnit", "offerType", "offerMetalType", "navigationId"] },
          { value: "SCRATCH_CARD", label: "Scratch card", fields: ["scratchCardId", "offerType", "offerMetalType", "navigationId"] },
          { value: "NONE", label: "Better luck next time", fields: [] },
        ],
        // slot types for a CONTEST wheel
        contestSlotTypes: [
          { value: "CONTEST", label: "Contest win (linked from contest management)", fields: [] },
          { value: "SCRATCH_CARD", label: "Scratch card (type CONTEST)", fields: ["scratchCardId"] },
          { value: "NONE", label: "Better luck next time", fields: [] },
        ],
        amountTypes: AMOUNT_TYPES,
        validityTypes: VALIDITY_TYPES,
        expiryUnits: EXPIRY_UNITS,
        scratchTypes: SCRATCH_TYPES,
        offerTypes: OFFER_TYPES,
        offerMetals: OFFER_METALS,
        navigations,
        slotCountRange: { min: MIN_SLOTS, max: MAX_SLOTS },
        purities: {
          gold: purities.filter((p) => String(p.metalType).toLowerCase() === "gold"),
          silver: purities.filter((p) => String(p.metalType).toLowerCase() === "silver"),
        },
        bonusSettings,
        scratchCards: scratchCards.map((c) => ({ ...c, imageUrl: getImageUrl(c.image, "scratch_card") })),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// ADMIN: WHEEL  (list / get / save / status / delete)
// body (list): { status?, wheelType?, search?, page?, limit? }
// ==========================================

router.post("/spin-wheel-list", requireAdminAuth, async (req, res) => {
  try {
    const { status, search, wheelType } = req.body;
    const page = Math.max(parseInt(req.body.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.body.limit) || 20, 1), 100);

    const where = {};
    if (status) where.status = String(status).toLowerCase();
    if (wheelType) where.wheelType = String(wheelType).toUpperCase();
    if (search && String(search).trim()) {
      where.name = { contains: String(search).trim(), mode: "insensitive" };
    }

    const [total, rows] = await Promise.all([
      prisma.amigoSpinWheel.count({ where }),
      prisma.amigoSpinWheel.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { slots: true },
      }),
    ]);

    const data = rows.map(({ slots, ...w }) => {
      const filledCount = slots.filter((s) => s.isActive).length;
      // a contest wheel does not use winning positions
      const isReady =
        filledCount === w.slotCount && (w.wheelType === "CONTEST" || w.winningPositions?.length > 0);
      return { ...withImageUrl(w), slotsFilled: filledCount, isReady, winningPositions: w.winningPositions || [] };
    });

    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/spin-wheel-get", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }
    const wheel = await prisma.amigoSpinWheel.findUnique({
      where: { id },
      include: { slots: { orderBy: { position: "asc" } } },
    });
    if (!wheel) return res.status(404).json({ success: false, message: "Not found" });

    const { slots, ...w } = wheel;
    res.json({
      success: true,
      data: { ...withImageUrl(w), slots: await attachRefs(slots), readiness: readiness(w, slots) },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create (no id) or update (with id). multipart: image, removeImage=true to clear
router.post("/spin-wheel-save", requireAdminAuth, handleWheelUpload, async (req, res) => {
  const uploaded = req.files?.image?.[0]?.filename || null;
  const uploadedAudio = req.files?.audio?.[0]?.filename || null;
  const fail = (code, message) => {
    removeImageFile(uploaded);
    removeImageFile(uploadedAudio);
    return res.status(code).json({ success: false, message });
  };

  try {
    const id = req.body.id ? parseInt(req.body.id) : null;
    let existing = null;

    if (id) {
      existing = await prisma.amigoSpinWheel.findUnique({
        where: { id },
        include: { slots: true },
      });
      if (!existing) return fail(404, "Not found");
    }

    const removeImage = toBool(req.body.removeImage, false);
    const image = uploaded ?? (removeImage ? null : existing?.image ?? null);

    const removeAudio = toBool(req.body.removeAudio, false);
    const winAudio = uploadedAudio ?? (removeAudio ? null : existing?.winAudio ?? null);

    const merged = existing
      ? { ...existing, ...req.body, image, winAudio }
      : { ...req.body, image, winAudio };
    const { error, data } = validateWheel(merged, existing);
    if (error) return fail(400, error);

    if (existing) {
      if (existing.status === "active" && data.slotCount !== existing.slotCount) {
        return fail(400, "Deactivate the wheel before changing the number of boxes");
      }
      const maxPos = existing.slots.reduce((m, s) => Math.max(m, s.position), 0);
      if (data.slotCount < maxPos) {
        return fail(400, `Slot at position ${maxPos} exists. Remove it before reducing the box count`);
      }
      // The box types differ between the two kinds of wheel, so the type is locked once boxes exist
      if (String(data.wheelType) !== String(existing.wheelType) && existing.slots.length > 0) {
        return fail(400, "Remove the slots before changing the wheel type");
      }
    }

    const wheel = existing
      ? await prisma.amigoSpinWheel.update({ where: { id }, data })
      : await prisma.amigoSpinWheel.create({ data: { ...data, status: "draft" } });

    if (existing?.image && existing.image !== data.image) removeImageFile(existing.image);
    if (existing?.winAudio && existing.winAudio !== data.winAudio) removeImageFile(existing.winAudio);

    res.json({ success: true, message: existing ? "Updated successfully" : "Created successfully", data: withImageUrl(wheel) });
  } catch (err) {
    removeImageFile(uploaded);
    removeImageFile(uploadedAudio);
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// body: { id, status: "active" | "inactive" }
router.post("/spin-wheel-status", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    const status = String(req.body.status || "").toLowerCase();
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }
    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({ success: false, message: "status must be active or inactive" });
    }

    const wheel = await prisma.amigoSpinWheel.findUnique({ where: { id }, include: { slots: true } });
    if (!wheel) return res.status(404).json({ success: false, message: "Not found" });

    if (status === "active") {
      const filledCount = wheel.slots.filter((s) => s.isActive).length;
      if (filledCount !== wheel.slotCount) {
        return res.status(400).json({ success: false, message: `Fill all ${wheel.slotCount} boxes first` });
      }
      // A contest wheel has no winning positions, the weights decide the odds
      if (wheel.wheelType !== "CONTEST" && !wheel.winningPositions?.length) {
        return res.status(400).json({ success: false, message: "Select at least one winning box first" });
      }
      if (wheel.wheelType === "CONTEST" && !wheel.slots.some((s) => s.isActive && s.slotType === "NONE")) {
        return res.status(400).json({
          success: false,
          message: "Add a 'Better luck next time' box. It is used when a contest has no winners left.",
        });
      }
      // One REGULAR wheel and one CONTEST wheel can run at the same time
      const other = await prisma.amigoSpinWheel.findFirst({
        where: { status: "active", wheelType: wheel.wheelType, NOT: { id } },
      });
      if (other) {
        return res.status(400).json({
          success: false,
          message: `Wheel "${other.name}" is already active. Deactivate it first.`,
        });
      }
    }

    const data = await prisma.amigoSpinWheel.update({ where: { id }, data: { status } });
    res.json({ success: true, message: "Status updated", data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/spin-wheel-delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }
    const wheel = await prisma.amigoSpinWheel.findUnique({ where: { id }, include: { slots: true } });
    if (!wheel) return res.status(404).json({ success: false, message: "Not found" });

    if (wheel.status === "active") {
      return res.status(400).json({ success: false, message: "Deactivate the wheel before deleting" });
    }
    const played = await prisma.amigoSpinResult.count({ where: { wheelId: id } });
    if (played > 0) {
      return res.status(400).json({ success: false, message: "Users already spun this wheel. Set it to inactive instead." });
    }

    // A contest still pointing at one of these boxes would break
    const slotIds = wheel.slots.map((s) => s.id);
    if (slotIds.length) {
      const linked = await prisma.amigoContest.count({ where: { spinSlotId: { in: slotIds } } });
      if (linked > 0) {
        return res.status(400).json({ success: false, message: "A contest is linked to a box of this wheel. Unlink it first." });
      }
    }

    await prisma.$transaction([
      prisma.amigoSpinSlot.deleteMany({ where: { wheelId: id } }),
      prisma.amigoSpinWheel.delete({ where: { id } }),
    ]);
    wheel.slots.forEach((s) => removeImageFile(s.image));
    removeImageFile(wheel.image);
    removeImageFile(wheel.winAudio);

    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// ADMIN: SLOTS (one box of the wheel)
// ==========================================

// Create (no id) or update (with id). multipart: image, removeImage=true to clear
router.post("/spin-slot-save", requireAdminAuth, handleImageUpload, async (req, res) => {
  const uploaded = req.file ? req.file.filename : null;
  const fail = (code, message) => {
    removeImageFile(uploaded);
    return res.status(code).json({ success: false, message });
  };

  try {
    const id = req.body.id ? parseInt(req.body.id) : null;
    let existing = null;
    let wheelId = parseInt(req.body.wheelId);

    if (id) {
      existing = await prisma.amigoSpinSlot.findUnique({ where: { id } });
      if (!existing) return fail(404, "Slot not found");
      wheelId = existing.wheelId;
    }
    if (!Number.isInteger(wheelId) || wheelId <= 0) return fail(400, "valid wheelId is required");

    const wheel = await prisma.amigoSpinWheel.findUnique({ where: { id: wheelId } });
    if (!wheel) return fail(404, "Wheel not found");
    if (wheel.status === "active") return fail(400, "Deactivate the wheel before editing its slots");

    if (!existing) {
      const count = await prisma.amigoSpinSlot.count({ where: { wheelId } });
      if (count >= wheel.slotCount) return fail(400, `This wheel only has ${wheel.slotCount} boxes`);
    }

    const removeImage = toBool(req.body.removeImage, false);
    const image = uploaded ?? (removeImage ? null : existing?.image ?? null);

    // When updating, the type can change, so start from the body, not the old row
    const input = existing ? { ...existing, ...req.body, image } : { ...req.body, image };
    const { error, data } = await validateSlot(input, wheel, id);
    if (error) return fail(400, error);

    // A box that a contest points to must stay a CONTEST box
    if (existing && existing.slotType === "CONTEST" && data.slotType !== "CONTEST") {
      const linked = await prisma.amigoContest.count({ where: { spinSlotId: existing.id } });
      if (linked > 0) return fail(400, "A contest is linked to this box, so its type cannot be changed");
    }

    const { offerType, offerMetalType, navigationId, ...slotData } = data;

    const slot = existing
      ? await prisma.amigoSpinSlot.update({
          where: { id },
          data: (({ wheelId, ...rest }) => rest)(slotData),
        })
      : await prisma.amigoSpinSlot.create({ data: slotData });

    // Offer fields are not in the Prisma model, so save them with raw SQL
    await prisma.$executeRaw`
      UPDATE amigo_spin_slot
      SET offer_type       = ${offerType ?? null},
          offer_metal_type = ${offerMetalType ?? null},
          navigation_id    = ${navigationId ?? null}
      WHERE id = ${slot.id}
    `;

    if (existing?.image && existing.image !== data.image) removeImageFile(existing.image);

    const [withRefs] = await attachRefs([slot]);
    res.json({ success: true, message: existing ? "Slot updated" : "Slot created", data: withRefs });
  } catch (err) {
    removeImageFile(uploaded);
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/spin-slot-delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }
    const slot = await prisma.amigoSpinSlot.findUnique({ where: { id }, include: { wheel: true } });
    if (!slot) return res.status(404).json({ success: false, message: "Not found" });
    if (slot.wheel.status === "active") {
      return res.status(400).json({ success: false, message: "Deactivate the wheel before deleting its slots" });
    }

    const linked = await prisma.amigoContest.count({ where: { spinSlotId: id } });
    if (linked > 0) {
      return res.status(400).json({ success: false, message: "A contest is linked to this box. Unlink it first." });
    }

    await prisma.amigoSpinSlot.delete({ where: { id } });
    removeImageFile(slot.image);
    res.json({ success: true, message: "Slot deleted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ------------------------------------------
// SPIN LIMIT
//   REGULAR wheel: "N spins per day / week / month" (spinLimit + spinPeriod)
//   CONTEST wheel: "N spins per member in total" (spinsPerMember), and only for
//                  members who have an entry in a live SPIN contest on this wheel
// Periods are calendar based and reset at midnight in the timezone below:
//   DAY = every midnight, WEEK = every Monday, MONTH = the 1st of the month
// ------------------------------------------

const TZ_OFFSET_MIN = 330; // India (UTC+5:30). Change it if your customers are elsewhere.
// (keep it the same as TZ_OFFSET_MIN in contestRoutes.js)

// Start and end of the current day / week (Monday) / month, as real UTC dates
function periodWindow(period, now = new Date()) {
  const shift = TZ_OFFSET_MIN * 60000;
  const start = new Date(now.getTime() + shift); // local wall clock, read with the UTC getters
  start.setUTCHours(0, 0, 0, 0);

  if (period === "WEEK") {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7)); // back to Monday
  } else if (period === "MONTH") {
    start.setUTCDate(1);
  }

  const end = new Date(start);
  if (period === "WEEK") end.setUTCDate(end.getUTCDate() + 7);
  else if (period === "MONTH") end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 1);

  return { start: new Date(start.getTime() - shift), end: new Date(end.getTime() - shift) };
}

// The user's joined SPIN contests (published, started, result not announced) with their spin balance.
// `open` = today is the contest's spin day, so the user can spin now.
// `db` can be prisma or a transaction client.
async function getContestSpinState(db, userId) {
  const now = new Date();

  const contests = await db.amigoContest.findMany({
    where: {
      contestType: "SPIN", status: "published", isStarted: true, winnerAnnounced: false,
      startDate: { lte: now },
    },
    orderBy: { id: "asc" },
  });

  if (!contests.length) return [];

  const entries = await db.amigoContestEntry.findMany({
    where: { userId, contestId: { in: contests.map((c) => c.id) } },
  });

  const entryByContest = new Map(entries.map((e) => [e.contestId, e]));

  return contests
    .filter((c) => entryByContest.has(c.id))
    .map((c) => {
      const entry = entryByContest.get(c.id);
      const granted = entry.entriesCount || 0;
      const used = entry.spinsUsed || 0;

      return {
        contest: c,
        entry,
        open: isSpinWindowOpen(c, now),
        granted,
        used,
        left: Math.max(granted - used, 0),
      };
    });
}

// Contests the user joined whose spin day is today
async function getEligibleContests(db, userId, wheel) {
  const states = await getContestSpinState(db, userId);
  return states.filter((x) => x.open).map((x) => x.contest);
}

// How many spins the user has used and has left on this wheel.
// CONTEST wheel: spins come from the contests the user joined (added on join),
//                and can only be used on the contest's spin day.
// `db` can be prisma or a transaction client.
async function getSpinAllowance(db, userId, wheel) {
  if (wheel.wheelType === "CONTEST") {
    const states = await getContestSpinState(db, userId);
    const limit = states.reduce((n, x) => n + x.granted, 0);
    const used = states.reduce((n, x) => n + x.used, 0);
    const left = states.filter((x) => x.open).reduce((n, x) => n + x.left, 0); // only today's spin-day contests
    // next spin day (for "Spin on 6 Nov") while nothing is open yet
  const upcoming = states
  .filter((x) => !x.open && x.left > 0 && x.contest.spinDate)
  .map((x) => spinDateString(x.contest.spinDate))
  .sort()[0] || null;

return {
  limit,
  period: "TOTAL",
  used,
  left,
  start: null,
  end: null,
  nextSpinDate: upcoming,
  anyJoined: states.length > 0,
  anyOpen: states.some((x) => x.open),
};
  }

  const period = SPIN_PERIODS.includes(wheel.spinPeriod) ? wheel.spinPeriod : "DAY";
  const limit = Number(wheel.spinLimit) || 1;
  const { start, end } = periodWindow(period);

  const used = await db.amigoSpinResult.count({
    where: { userId, wheelId: wheel.id, createdAt: { gte: start, lt: end } },
  });

  return { limit, period, used, left: Math.max(limit - used, 0), start, end };
}

// Blocks the spin when the user is not eligible or has used up the spins.
// Runs inside the spin transaction. Returns { ok, error }.
async function consumeSpinChance(tx, userId, wheel) {
  // One spin at a time per user, so two quick taps cannot both slip under the limit (PostgreSQL)
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7001, ${userId}::int)`;

  if (wheel.wheelType === "CONTEST") {
    const states = await getContestSpinState(tx, userId);
    if (!states.length) {
      return { ok: false, error: "Make a qualifying payment in a live contest to unlock spins" };
    }

    const open = states.filter((x) => x.open);
    if (!open.length) {
      const next = states
        .filter((x) => x.contest.spinDate)
        .map((x) => spinDateString(x.contest.spinDate))
        .sort()[0];
      return { ok: false, error: next ? `Spin opens on ${next}. You can spin only on that day` : "Spinning is not open for your contest right now" };
    }

    // take the spin from the first contest that still has one
    const pick = open.find((x) => x.left > 0);
    if (!pick) return { ok: false, error: "You have used all your spins for this contest" };

    await tx.amigoContestEntry.update({
      where: { id: pick.entry.id },
      data: { spinsUsed: { increment: 1 } },
    });
    return { ok: true, contestId: pick.contest.id };
  }

  const a = await getSpinAllowance(tx, userId, wheel);
  if (a.left <= 0) {
    const times = a.limit === 1 ? "spin" : "spins";
    return {
      ok: false,
      error: `You have used all ${a.limit} ${times} for this ${a.period.toLowerCase()}`,
    };
  }
  return { ok: true };
}

// CONTEST wheel: is the spin button disabled, and what to tell the user.
// Spinning opens only on the contest's spin date.
function contestSpinDisabled(allowance) {
  if (allowance.left > 0) return { disabled: false, disabled_content: "" };

  // User has not joined any contest yet
  if (!allowance.anyJoined) {
    return {
      disabled: true,
      disabled_content: "🎯 Pay ₹499 & get your chance to WIN an iPhone 18 Pro! Make a qualifying payment to unlock your spin.",
    };
  }

  // User joined but spin window is not open yet
  if (!allowance.anyOpen) {
    if (allowance.nextSpinDate) {
      const label = new Date(`${allowance.nextSpinDate}T00:00:00Z`).toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
      });
      return {
        disabled: true,
        disabled_content: `🎡 Your spin is ready! Come back on ${label} to try your luck and WIN an iPhone 18 Pro. Don't miss it!`,
      };
    }
    return {
      disabled: true,
      disabled_content: "🎡 Your spin will be unlocked on the contest spin date. Stay tuned!",
    };
  }

  // User joined, spin window open, but no spins left
  return {
    disabled: true,
    disabled_content: "🎰 You've used all your spins for this contest. Better luck next time!",
  };
}

// Returns { type, detail, userCardId? } or null when this slot cannot be given right now
async function grantReward(tx, slot, userId, preferContestId = null) {
  const now = new Date();
  const expiresAt = slotExpiry(slot, now); // null = never expires

  if (slot.slotType === "NONE") return { type: "NONE", detail: {} };

  // A contest box: win the contest linked to it, if the user can still win
  if (slot.slotType === "CONTEST") {
    // claimContestSpinWin checks the entry, the spin day, one win per user and winners left
    const contests = await tx.amigoContest.findMany({
      where: {
        contestType: "SPIN", status: "published", isStarted: true, winnerAnnounced: false,
        startDate: { lte: now },
      },
      orderBy: { id: "asc" },
    });
    // the contest this spin was taken from goes first
    contests.sort((x, y) => (y.id === preferContestId) - (x.id === preferContestId));
    for (const c of contests) {
      // checks entry, one win per user, winners left and dates, then pays or marks the gift pending
      const w = await claimContestSpinWin(tx, { contestId: c.id, userId });
      if (w) {
        return {
          type: "CONTEST",
          detail: {
            contest_id: c.id,
            title: c.title,
            reward_type: c.rewardType,
            reward_amount: c.rewardAmount,
            status: w.status, // CREDITED | GIFT_PENDING
          },
        };
      }
    }
    return null; // nothing to win here, the caller falls back to "no reward"
  }

  if (slot.slotType === "WALLET_METAL") {
    const purity = await tx.purityType.findUnique({ where: { id: slot.purityId } });
    if (!purity || !isActiveStr(purity.status)) return null;

    const credited = await creditReward(tx, {
      userId,
      metal: slot.metalType,
      amount: Number(slot.amount),
      purity,
      txnType: "spin_bonus",
      orderType: "spin",
      transactionId: await generateTxnId(tx),
      notes: `Spin wheel bonus, slot ${slot.id}`,
    });
    return {
      type: "WALLET_METAL", notify: credited.notify,
      detail: {
        metal_type: slot.metalType,
        purity: purity.purityName,
        amount: Number(slot.amount),
        credited_amount: credited.creditedAmount,
        gst_percent: credited.gstPercent,
        gst_amount: credited.gstAmount,
        rate_mode: credited.rateMode,
        credited: true,
      },
    };
  }

  if (slot.slotType === "REDEEM_AFTER_PAYMENT") {
    await tx.amigoLockedReward.create({
      data: {
        userId,
        amountType: slot.amountType,
        amount: slot.amount,
        maxAmountCap: slot.maxAmountCap,
        minAmount: slot.minAmount,
        expiresAt, // null when the box has no expiry
        status: "LOCKED",
        source: "spin",
        sourceId: slot.id,
      },
    });
    return {
      type: "REDEEM_AFTER_PAYMENT",
      detail: {
        amount_type: slot.amountType,
        amount: Number(slot.amount),
        max_amount_cap: slot.maxAmountCap ? Number(slot.maxAmountCap) : null,
        min_amount: Number(slot.minAmount),
        expires_at: expiresAt,
      },
    };
  }

  if (slot.slotType === "COUPON") {
    const bs = await tx.amigoDigiOrderExtraBonusSettings.findUnique({ where: { id: slot.bonusSettingId } });
    if (!bs || !isActiveStr(bs.status)) return null;
    if (!hasNotEnded(bs.toDate, now)) return null;

    // The coupon can never outlive the bonus setting itself
    const bsEnd = bs.toDate ? new Date(bs.toDate) : null;
    const couponExpiry = bsEnd && (!expiresAt || bsEnd < expiresAt) ? bsEnd : expiresAt;

    await tx.amigoUserCoupon.create({
      data: {
        userId,
        bonusSettingId: bs.id,
        snapshot: {
          label: bs.label,
          description: bs.description,
          metalType: bs.metalType,
          minimumOrderAmount: bs.minimumOrderAmount,
          bonusAmount: bs.bonusAmount,
          taxFree: bs.taxFree,
          isCumulative: bs.isCumulative,
        },
        status: "ISSUED",
        expiresAt: couponExpiry,
        source: "spin",
        sourceId: slot.id,
      },
    });
    return {
      type: "COUPON",
      detail: { label: bs.label, min_order_amount: bs.minimumOrderAmount, bonus_amount: bs.bonusAmount, expires_at: couponExpiry },
    };
  }

  if (slot.slotType === "SCRATCH_CARD") {
    const userCard = await issueScratchCard(tx, { userId, scratchCardId: slot.scratchCardId });
    if (!userCard) return null; // inactive, out of claims or outside its dates
    return {
      type: "SCRATCH_CARD",
      detail: { user_card_id: userCard.id, expires_at: userCard.expiresAt }, // prize stays hidden until scratched
      userCardId: userCard.id,
    };
  }

  return null;
}

// Fair weighted pick using a secure random number
function pickWeighted(slots) {
  const scale = 1000;
  const total = Math.round(slots.reduce((s, x) => s + Number(x.weight), 0) * scale);
  let r = crypto.randomInt(0, total);
  for (const s of slots) {
    r -= Math.round(Number(s.weight) * scale);
    if (r < 0) return s;
  }
  return slots[slots.length - 1];
}

// One spin on a CONTEST wheel, shared by /app-spin-play and /app-spin-result.
// The server picks the box by weight. If the box cannot pay (contest full, user already won,
// card out of claims) the spin lands on the "no reward" box. Runs inside a transaction.
async function playContestSpin(tx, wheel, userId) {
  const chance = await consumeSpinChance(tx, userId, wheel);
  if (!chance.ok) return { code: 403, text: "No spins left", error: chance.error };

  if (!wheel.slots.length) {
    return { code: 400, text: "Wheel not ready", error: "This wheel has no boxes" };
  }

  let won = pickWeighted(wheel.slots);
  let granted = await grantReward(tx, won, userId, chance.contestId);
  if (!granted) {
    won = wheel.slots.find((s) => s.slotType === "NONE") || null;
    granted = { type: "NONE", detail: {} };
  }

  const record = await tx.amigoSpinResult.create({
    data: {
      userId,
      wheelId: wheel.id,
      slotId: won ? won.id : null,
      rewardType: granted.type,
      snapshot: {
        claimed: true,
        slotLabel: won?.label ?? null,
        position: won?.position ?? null,
        winningContent: won?.winningContent ?? null,
        detail: granted.detail,
      },
    },
  });

  if (granted.userCardId) {
    await tx.amigoUserScratchCard.update({
      where: { id: granted.userCardId },
      data: { spinResultId: record.id },
    });
  }

  const allowance = await getSpinAllowance(tx, userId, wheel); // includes the spin just saved
  return { code: 200, text: "Spin completed", wheel, won, granted, record, allowance };
}

// ==========================================
// APP: GET THE ACTIVE WHEEL (no probabilities or prize amounts are exposed)
// body: { wheel_id?, wheel_type? }   wheel_type: "REGULAR" (default) | "CONTEST"
// ==========================================

router.post("/app-spin-wheel", async (req, res) => {
  try {
    const now = new Date();

    const wheel = await prisma.amigoSpinWheel.findFirst({
      where: activeWheelWhere(req.body, now),
      include: { slots: { where: { isActive: true }, orderBy: { position: "asc" } } },
    });

    if (!wheel) {
      return res.status(404).json({ text: "No active spin wheel", data: null, error: "No spin wheel is running right now" });
    }

    const isContest = wheel.wheelType === "CONTEST";

    res.status(200).json({
      text: "Spin wheel fetched successfully",
      data: {
        id: wheel.id,
        name: wheel.name,
        description: wheel.description,
        image: getImageUrl(wheel.image, IMAGE_FOLDER),
        slot_count: wheel.slotCount,
        wheel_type: wheel.wheelType,
        validity_type: wheel.validityType,
        spin_limit: isContest ? wheel.spinsPerMember : wheel.spinLimit,
        spin_period: isContest ? "total" : String(wheel.spinPeriod || "DAY").toLowerCase(),
        ends_at: wheel.endDate, // null for an all-time wheel
        slots: wheel.slots.map((s) => ({
          id: s.id,
          position: s.position,
          label: s.label,
          description: s.description,
          image: getImageUrl(s.image, IMAGE_FOLDER),
          slot_type: s.slotType,
        })),
      },
    });
  } catch (err) {
    console.error("Error fetching spin wheel:", err);
    res.status(500).json({ text: "Server error", data: null, error: "An unexpected error occurred" });
  }
});

// ==========================================
// APP: SPIN
// body: { user_id, wheel_id?, wheel_type? }
// The server picks the winning box, the app only animates to the returned position.
// ==========================================

router.post("/app-spin-play", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Invalid user_id", data: null, error: "user_id must be a positive number" });
    }

    const out = await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const wheel = await tx.amigoSpinWheel.findFirst({
          where: activeWheelWhere(req.body, now),
          include: { slots: { where: { isActive: true }, orderBy: { position: "asc" } } },
        });
        if (!wheel) return { code: 404, text: "No active spin wheel", error: "No spin wheel is running right now" };

        // Contest wheel: only eligible members, spins per member, weighted pick, no reward as fallback
        if (wheel.wheelType === "CONTEST") return playContestSpin(tx, wheel, userId);

        // ---------- REGULAR wheel, unchanged ----------
        const chance = await consumeSpinChance(tx, userId, wheel);
        if (!chance.ok) return { code: 403, text: "No spins left", error: chance.error };

        // Only pick from admin-selected winning positions.
        // If a prize cannot be given (card out of claims, purity switched off...), pick again among the rest
        const winningSlots = wheel.slots.filter((s) =>
          (wheel.winningPositions || []).includes(s.position)
        );
        let pool = winningSlots.length > 0 ? [...winningSlots] : [...wheel.slots];
        let won = null;
        let granted = null;
        while (pool.length) {
          const pick = pool[crypto.randomInt(0, pool.length)];
          const g = await grantReward(tx, pick, userId);
          if (g) { won = pick; granted = g; break; }
          pool = pool.filter((s) => s.id !== pick.id);
        }

        if (!won) {
          won = wheel.slots.find((s) => s.slotType === "NONE") || null;
          granted = { type: "NONE", detail: {} };
        }

        const record = await tx.amigoSpinResult.create({
          data: {
            userId,
            wheelId: wheel.id,
            slotId: won ? won.id : null,
            rewardType: granted.type,
            snapshot: {
              slotLabel: won?.label ?? null,
              position: won?.position ?? null,
              winningContent: won?.winningContent ?? null,
              detail: granted.detail,
            },
          },
        });

        if (granted.userCardId) {
          await tx.amigoUserScratchCard.update({
            where: { id: granted.userCardId },
            data: { spinResultId: record.id },
          });
        }

        const allowance = await getSpinAllowance(tx, userId, wheel); // includes the spin just saved

        return { code: 200, text: "Spin completed", wheel, won, granted, record, allowance };
      },
      { timeout: 20000 }
    );

    if (out.code !== 200) {
      return res.status(out.code).json({ text: out.text, data: null, error: out.error });
    }

    res.status(200).json({
      text: out.text,
      data: {
        spin_id: out.record.id,
        wheel_id: out.wheel.id,
        wheel_type: out.wheel.wheelType,
        slot: out.won
          ? {
              id: out.won.id,
              position: out.won.position,
              label: out.won.label,
              description: out.won.description,
              image: getImageUrl(out.won.image, IMAGE_FOLDER),
            }
          : null,
        winning_content: out.won?.winningContent ?? null, // message to show the customer on a win
        reward_type: out.granted.type,
        reward: out.granted.detail,
        spins_left: out.allowance.left,
        spin_period: out.allowance.period.toLowerCase(), // day | week | month | total
        resets_at: out.allowance.end, // null for a contest wheel
      },
    });
  } catch (err) {
    console.error("Error spinning wheel:", err);
    res.status(500).json({ text: "Server error", data: null, error: "An unexpected error occurred while spinning" });
  }
});

// ==========================================
// APP: SPINS AVAILABLE (for "2 spins left this week" on the wheel screen)
// body: { user_id, wheel_id?, wheel_type? }
// ==========================================

router.post("/app-spin-available", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Invalid user_id", data: null, error: "user_id must be a positive number" });
    }

    const wheel = await prisma.amigoSpinWheel.findFirst({
      where: activeWheelWhere(req.body, new Date()),
    });
    if (!wheel) {
      return res.status(404).json({ text: "No active spin wheel", data: null, error: "No spin wheel is running right now" });
    }

    const a = await getSpinAllowance(prisma, userId, wheel);
    const eligible =
      wheel.wheelType === "CONTEST" ? a.left > 0 : true; // contest wheel: has a spin and today is the spin day

    res.status(200).json({
      text: "Spin availability fetched successfully",
      data: {
        wheel_id: wheel.id,
        wheel_type: wheel.wheelType,
        eligible,
        spin_limit: a.limit,
        spin_period: a.period.toLowerCase(), // day | week | month | total
        spins_used: a.used,
        spins_left: eligible ? a.left : 0,
        resets_at: a.end, // null for a contest wheel
        next_spin_date: a.nextSpinDate || null, // contest wheel: the day spins open (YYYY-MM-DD)
      },
    });
  } catch (err) {
    console.error("Error fetching spin availability:", err);
    res.status(500).json({ text: "Server error", data: null, error: "An unexpected error occurred" });
  }
});

// body: { id, winningPositions: [1, 6] }   (REGULAR wheels only)
router.post("/spin-wheel-winning-positions", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    const winningPositions = Array.isArray(req.body.winningPositions)
      ? req.body.winningPositions.map(Number).filter(Number.isInteger)
      : [];

    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({ success: false, message: "valid id is required" });
    if (winningPositions.length === 0)
      return res.status(400).json({ success: false, message: "Select at least one winning box" });

    const wheel = await prisma.amigoSpinWheel.findUnique({ where: { id } });
    if (!wheel) return res.status(404).json({ success: false, message: "Not found" });
    if (wheel.wheelType === "CONTEST") {
      return res.status(400).json({
        success: false,
        message: "A contest wheel does not use winning boxes, the box probabilities decide the odds",
      });
    }

    // Validate all positions exist as active slots
    const slots = await prisma.amigoSpinSlot.findMany({ where: { wheelId: id, isActive: true } });
    const validPositions = new Set(slots.map((s) => s.position));
    const invalid = winningPositions.filter((p) => !validPositions.has(p));
    if (invalid.length > 0)
      return res.status(400).json({ success: false, message: `Box ${invalid.join(", ")} is empty or inactive` });

    const data = await prisma.amigoSpinWheel.update({
      where: { id },
      data: { winningPositions },
    });

    res.json({ success: true, message: "Winning boxes saved", data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// APP: SPIN SETTINGS
// body: { user_id, wheel_id?, wheel_type? }
//
// options         one per box, in wheel order
//                   scratch card box -> { type: "image", value: <image url from the scratch card table> }
//                   coupon box       -> { type: "image", value: <image url from the coupon table> }
//                   every other box  -> { type: "text",  value: <Box Label> }
//                 (a scratch card / coupon without an image falls back to its label as text)
// maximum_options ids of the boxes selected as winning boxes
//                 (contest wheel: every box except "no reward")
// spin_available  spins the user still has (0 when not eligible for a contest wheel)
// spin_completed  spins the user has played (today for a regular wheel, in total for a contest wheel)
// eligible        contest wheel: false until the user has a qualifying payment in a live contest
// ==========================================

// "30 days left" for a dated wheel, empty string for an all-time wheel
function wheelDuration(wheel, now = new Date()) {
  if (wheel.validityType !== "PARTICULAR" || !wheel.endDate) return "";

  const msLeft = new Date(wheel.endDate).getTime() - now.getTime();
  if (msLeft <= 0) return "";

  const days = Math.ceil(msLeft / 86400000); // partial days count as a full day
  return `${days} ${days === 1 ? "day" : "days"} left`;
}

// "3 spins per week" / "2 spins in total" for the wheel screen
function spinLimitLabel(limit, period) {
  const spins = limit === 1 ? "spin" : "spins";
  return period === "TOTAL" ? `${limit} ${spins} in total` : `${limit} ${spins} per ${period.toLowerCase()}`;
}


router.post("/app-spin-settings", async (req, res) => {
  try {
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({ text: "Invalid request", data: null, error: "user_id is required" });
    }

    const userId = Number(user_id);
    if (isNaN(userId) || userId <= 0) {
      return res.status(400).json({ text: "Invalid user_id", data: null, error: "user_id must be a positive number" });
    }

    const user = await prisma.amigoUsers.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ text: "User not found", data: null, error: "The specified user does not exist" });
    }

    // The wheel that is active and inside its dates (an ALL_TIME wheel has no dates)
    const now = new Date();
    const wheel = await prisma.amigoSpinWheel.findFirst({
      where: activeWheelWhere(req.body, now),
      include: { slots: { where: { isActive: true }, orderBy: { position: "asc" } } },
    });

    // No wheel running right now: answer with an empty wheel, not an error
    if (!wheel || wheel.slots.length === 0) {
      const emptyIsContest = String(req.body.wheel_type || "").toUpperCase() === "CONTEST";
      return res.status(200).json({
        text: "Spin settings loaded",
        data: {
          name: "",
          description: "",
          win_audio: null,
          duration: "",
          wheel_type: emptyIsContest ? "CONTEST" : "REGULAR",
          eligible: false,
          options: [],
          // contest wheel sends probability, regular wheel sends maximum_options
          ...(emptyIsContest ? { probability: [] } : { maximum_options: [] }),
          spin_available: 0,
          spin_completed: 0,
        },
      });
    }

    const isContest = wheel.wheelType === "CONTEST";

    // ---- options ----
    const ids = (key) => [...new Set(wheel.slots.map((s) => s[key]).filter(Boolean))];
    const scratchIds = ids("scratchCardId");
    const bonusIds = ids("bonusSettingId");

    const [scratchCards, bonusSettings] = await Promise.all([
      scratchIds.length ? prisma.amigoScratchCard.findMany({ where: { id: { in: scratchIds } } }) : [],
      bonusIds.length ? prisma.amigoDigiOrderExtraBonusSettings.findMany({ where: { id: { in: bonusIds } } }) : [],
    ]);
    const cardById = new Map(scratchCards.map((c) => [c.id, c]));
    const bonusById = new Map(bonusSettings.map((b) => [b.id, b]));

    const options = wheel.slots.map((s) => {
      let url = null;

      if (s.slotType === "SCRATCH_CARD") {
        url = getImageUrl(cardById.get(s.scratchCardId)?.image, SCRATCH_IMAGE_FOLDER);
      } else if (s.slotType === "COUPON") {
        url = getImageUrl(bonusById.get(s.bonusSettingId)?.image, COUPON_IMAGE_FOLDER);
      }

      const base = url
        ? { id: s.id, type: "image", value: url, label: s.label }
        : { id: s.id, type: "text", value: s.label, label: s.label };

      // CONTEST wheel: also send the box's own image (null when the box has none)
      return isContest ? { ...base, image: s.image ? getImageUrl(s.image, IMAGE_FOLDER) : null } : base;
    });

    // ---- REGULAR wheel: maximum_options = ids of the winning boxes (unchanged) ----
    // ---- CONTEST wheel: probability = each box's chance in %, sent instead of maximum_options ----
    const winning = new Set(wheel.winningPositions || []);
    const maximumOptions = isContest
      ? []
      : wheel.slots.filter((s) => winning.has(s.position)).map((s) => s.id);
    const probability = isContest
      ? wheel.slots.map((s) => ({
          id: s.id,
          label: s.label,
          image: s.image ? getImageUrl(s.image, IMAGE_FOLDER) : null,
          probability: Number(s.weight),
        }))
      : [];

    // ---- spin available and spin completed ----
    const allowance = await getSpinAllowance(prisma, userId, wheel);
    const eligible = isContest ? allowance.left > 0 : true; // contest wheel: has a spin and today is the spin day

    let spinCompleted;
    if (isContest || allowance.period === "DAY") {
      spinCompleted = allowance.used;
    } else {
      const today = periodWindow("DAY");
      spinCompleted = await prisma.amigoSpinResult.count({
        where: { userId, wheelId: wheel.id, createdAt: { gte: today.start, lt: today.end } },
      });
    }

    res.status(200).json({
      text: "Spin settings loaded",
      data: {
        wheel_id: wheel.id,
        wheel_type: wheel.wheelType,
        name: wheel.name,
        description: wheel.description || "",
        win_audio: getImageUrl(wheel.winAudio, IMAGE_FOLDER),
        duration: wheelDuration(wheel),
        options,
        ...(isContest ? { probability } : { maximum_options: maximumOptions }),
        eligible,
        spin_total: allowance.limit,
        spin_total_label: spinLimitLabel(allowance.limit, allowance.period),
        spin_used: allowance.used,
        spin_available: eligible ? allowance.left : 0,
        spin_completed: spinCompleted,
        spin_period: allowance.period.toLowerCase(), // day | week | month | total
        next_spin_date: allowance.nextSpinDate || null, // contest wheel: the day spins open (YYYY-MM-DD)
        ...(isContest ? contestSpinDisabled(allowance) : {}), // contest wheel: disabled + disabled_content
      },
    });
  } catch (err) {
    console.error("Error fetching spin settings:", err);
    res.status(500).json({
      text: "Server error",
      data: null,
      error: err.message,
    });
  }
});

const CHECKOUT_TYPE = {
  WALLET_METAL: "wallet_metal",
  REDEEM_AFTER_PAYMENT: "redeem_after_payment",
  COUPON: "coupon",
  SCRATCH_CARD: "scratch_card",
  CONTEST: "contest",
  NONE: "none",
};

// ==========================================
// APP: SPIN RESULT (claims the reward for the box the wheel landed on)
// body: { user_id, id }   id = box id
// REGULAR wheel: claims exactly that box (must be a winning box).
// CONTEST wheel: the server picks the box itself and returns it, the app animates to the returned id.
// ==========================================

router.post("/app-spin-result", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const slotId = parseInt(req.body.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ text: "Invalid user_id", data: null, error: "user_id must be a positive number" });
    }
    if (!Number.isInteger(slotId) || slotId <= 0) {
      return res.status(400).json({ text: "Invalid id", data: null, error: "id must be a positive number" });
    }

    const slotRaw = await prisma.amigoSpinSlot.findUnique({ where: { id: slotId } });
    if (!slotRaw) {
      return res.status(404).json({ text: "Box not found", data: null, error: "The specified box does not exist" });
    }

    const now = new Date();
    // The wheel this box belongs to, it must be running
    const wheel = await prisma.amigoSpinWheel.findFirst({
      where: { id: slotRaw.wheelId, status: "active", ...liveWhere(now) },
      include: { slots: { where: { isActive: true }, orderBy: { position: "asc" } } },
    });
    if (!wheel) {
      return res.status(400).json({ text: "No active wheel", data: null, error: "No spin wheel is running right now" });
    }

    // ---------- CONTEST wheel ----------
    if (wheel.wheelType === "CONTEST") {
      const result = await prisma.$transaction((tx) => playContestSpin(tx, wheel, userId), { timeout: 20000 });

      if (result.code !== 200) {
        return res.status(result.code).json({ text: result.text, data: null, error: result.error });
      }

       if (result.granted?.notify) {
    notifyRewardCredits(result.granted.notify).catch((e) =>
      console.error("[contest-spin] reward push failed:", e.message));
  }

      const s = result.won;
      return res.status(200).json({
        text: "Spin result loaded",
        data: {
          id: s?.id ?? null,
          label: s?.label ?? null,
          slot_type: s?.slotType ?? "NONE",
          spin_bonus_content: s?.winningContent ?? null,
          image: s ? getImageUrl(s.image, IMAGE_FOLDER) : null,
          type: CHECKOUT_TYPE[result.granted.type] || "none",
          offer_type: null,
          metal_type: null,
          navigation: null,
          already_claimed: false,
          reward: result.granted.detail,
          spins_left: result.allowance.left,
        },
      });
    }

    // ---------- REGULAR wheel, unchanged ----------

    // winning positions are position numbers, convert to slot ids for comparison
    const winningSlotIds = await prisma.amigoSpinSlot
      .findMany({
        where: { wheelId: wheel.id, position: { in: wheel.winningPositions || [] } },
        select: { id: true },
      })
      .then((rows) => rows.map((r) => r.id));

    if (winningSlotIds.length > 0 && !winningSlotIds.includes(slotRaw.id)) {
      return res.status(400).json({ text: "Invalid slot", data: null, error: "This box is not a winning position" });
    }

    // (The spin limit is checked inside the transaction below, with the same
    //  rule /app-spin-settings uses, so the two always agree.)

    const [offerRow] = await prisma.$queryRaw`
      SELECT offer_type, offer_metal_type, navigation_id
      FROM amigo_spin_slot WHERE id = ${slotId}
    `;

    // Spread into plain object so all fields are accessible
    const slot = {
      ...slotRaw,
      offerType: offerRow?.offer_type ?? null,
      offerMetalType: offerRow?.offer_metal_type ?? null,
      navigationId: offerRow?.navigation_id ?? null,
    };

    const out = await prisma.$transaction(
      async (tx) => {
        // one claim at a time per user, so a double tap cannot grant the reward twice
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(7002, ${userId}::int)`;

        // Spins left in the current day / week / month (same rule as /app-spin-settings)
        const allowance = await getSpinAllowance(tx, userId, wheel);
        if (allowance.left <= 0) {
          return {
            code: 403,
            text: "No spins left",
            error: `You have used all ${allowance.limit} spin(s) for this ${allowance.period.toLowerCase()}`,
          };
        }

        // Double tap guard: same box claimed in the last 5 seconds counts as the same spin
        const recent = await tx.amigoSpinResult.findFirst({
          where: {
            userId,
            wheelId: wheel.id,
            slotId: slot.id,
            createdAt: { gte: new Date(Date.now() - 5000) },
          },
          orderBy: { id: "desc" },
        });
        const recentSnap =
          recent?.snapshot && typeof recent.snapshot === "object" ? recent.snapshot : {};
        if (recent && recentSnap.claimed) {
          return { code: 200, claimedNow: false, reward: recentSnap.detail || {} };
        }

        // Every spin gets its own row, this is what the spin counter reads
        const spin = await tx.amigoSpinResult.create({
          data: {
            userId,
            wheelId: wheel.id,
            slotId: slot.id,
            rewardType: slot.slotType,
            snapshot: { claimed: false, detail: {} },
          },
        });

        const nowTx = new Date();

        // expiry of the reward, null = never expires
        let expiresAt = null;
        if (slot.hasExpiry && slot.expiryValue && slot.expiryUnit) {
          expiresAt = new Date(nowTx);
          if (slot.expiryUnit === "DAYS") expiresAt.setDate(expiresAt.getDate() + slot.expiryValue);
          else if (slot.expiryUnit === "MONTHS") expiresAt.setMonth(expiresAt.getMonth() + slot.expiryValue);
          else expiresAt.setFullYear(expiresAt.getFullYear() + slot.expiryValue);
        }

        let reward = {};
        let notify = null;

        // ---------- ADD TO WALLET NOW ----------
        if (slot.slotType === "WALLET_METAL") {
          const purity = await tx.purityType.findUnique({ where: { id: slot.purityId } });
          if (!purity) throw new Error("Purity not found for this box");

          const credited = await creditReward(tx, {
            userId,
            metal: slot.metalType,
            amount: Number(slot.amount),
            purity,
            txnType: "spin_bonus",
            orderType: "spin",
            transactionId: await generateTxnId(tx),
            notes: `Spin wheel bonus, box ${slot.position}`,
          });
          notify = credited.notify || null; 
          reward = {
            metal_type: slot.metalType,
            purity: purity.purityName,
            amount: Number(slot.amount),
            // what the user actually got after GST (same as amount when GST is off)
            credited_amount: credited.creditedAmount,
            gst_percent: credited.gstPercent ?? 0,
            gst_amount: credited.gstAmount ?? 0,
            // bonus in grams at today's rate; in DATE mode the wallet keeps it as a fixed rupee amount
            grams: credited.equivalentGrams,
            rate_mode: credited.rateMode ?? null,
            rate: parseFloat(credited.rate.toFixed(2)),
            wallet_txn_id: credited.txnId,
            credited: true,
          };
        }

        // ---------- REDEEM AFTER PAYMENT (held until the minimum is paid) ----------
        else if (slot.slotType === "REDEEM_AFTER_PAYMENT") {
          const locked = await tx.amigoLockedReward.create({
            data: {
              userId,
              amountType: slot.amountType,
              amount: slot.amount,
              maxAmountCap: slot.maxAmountCap,
              minAmount: slot.minAmount,
              expiresAt: expiresAt || new Date("2099-12-31T23:59:59.000Z"),
              status: "LOCKED",
              source: "spin",
              sourceId: slot.id,
            },
          });
          reward = {
            locked_reward_id: locked.id,
            amount_type: slot.amountType,
            amount: Number(slot.amount),
            max_amount_cap: slot.maxAmountCap ? Number(slot.maxAmountCap) : null,
            min_amount: Number(slot.minAmount),
            expires_at: expiresAt,
            status: "locked",
          };
        }

        // ---------- COUPON ----------
        else if (slot.slotType === "COUPON") {
          const bs = await tx.amigoDigiOrderExtraBonusSettings.findUnique({ where: { id: slot.bonusSettingId } });
          if (!bs) throw new Error("Bonus setting not found for this box");

          const bsEnd = bs.toDate ? new Date(bs.toDate) : null;
          const couponExpiry = bsEnd && (!expiresAt || bsEnd < expiresAt) ? bsEnd : expiresAt;

          const coupon = await tx.amigoUserCoupon.create({
            data: {
              userId,
              bonusSettingId: bs.id,
              snapshot: {
                label: bs.label,
                description: bs.description,
                metalType: bs.metalType,
                minimumOrderAmount: bs.minimumOrderAmount,
                bonusAmount: bs.bonusAmount,
                taxFree: bs.taxFree,
                isCumulative: bs.isCumulative,
              },
              status: "ISSUED",
              expiresAt: couponExpiry || new Date("2099-12-31T23:59:59.000Z"),
              source: "spin",
              sourceId: slot.id,
            },
          });
          reward = {
            user_coupon_id: coupon.id,
            label: bs.label,
            min_order_amount: bs.minimumOrderAmount,
            bonus_amount: bs.bonusAmount,
            expires_at: couponExpiry,
          };
        }

        // ---------- SCRATCH CARD ----------
        else if (slot.slotType === "SCRATCH_CARD") {
          const userCard = await issueScratchCard(tx, { userId, scratchCardId: slot.scratchCardId });
          if (!userCard) throw new Error("Scratch card is not available right now");

          await tx.amigoUserScratchCard.update({
            where: { id: userCard.id },
            data: { spinResultId: spin.id },
          });
          reward = { user_card_id: userCard.id, expires_at: userCard.expiresAt };
        }

        // mark as claimed so the same spin is never granted twice
        await tx.amigoSpinResult.update({
          where: { id: spin.id },
          data: {
            rewardType: slot.slotType,
            snapshot: { claimed: true, claimedAt: nowTx.toISOString(), detail: reward },
          },
        });

     return { code: 200, claimedNow: true, reward, notify };
      },
      { timeout: 20000 }
    );

    if (out.code !== 200) {
      return res.status(out.code).json({ text: out.text, data: null, error: out.error });
    }

    if (out.claimedNow && out.notify) {
  // after commit; don't block the response
  notifyRewardCredits(out.notify).catch((e) =>
    console.error("[spin] reward push failed:", e.message));
}

    const nav = slot.navigationId
      ? await prisma.amigoNavigation.findUnique({
          where: { id: slot.navigationId },
          select: { id: true, name: true, slug: true },
        })
      : null;

    res.status(200).json({
      text: "Spin result loaded",
      data: {
        id: slot.id,
        label: slot.label || null,
        slot_type: slot.slotType || null,
        spin_bonus_content: slot.winningContent || null,
        image: getImageUrl(slot.image, IMAGE_FOLDER),
        type: CHECKOUT_TYPE[slot.slotType] || "none",
        offer_type: slot.offerType ? slot.offerType.toLowerCase() : null,
        metal_type: slot.offerMetalType || null,
        navigation: nav,
        already_claimed: !out.claimedNow,
        reward: out.reward,
      },
    });
  } catch (err) {
    console.error("Error fetching spin result:", err);
    res.status(500).json({ text: "Server error", data: null, error: err.message });
  }
});

module.exports = router;