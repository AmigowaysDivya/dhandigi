const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const fs = require("fs");
const path = require("path");
const { upload, getImageUrl } = require("../middleware/upload");
const { normalizeLang, L, NOT_WISHLIST,tOr } = require("../utils/homeHelpers");
const { applyScratchReward, notifyRewardCredits } = require("../utils/rewardWallet"); // your real path

// ==========================================
// IMAGE UPLOAD
// Saved to uploads/scratch_card/<file>. The DB stores only the file name,
// the API returns the full URL as `imageUrl`.
// ==========================================

const IMAGE_FOLDER = "scratch_card"; // keep for removeImageFile path
const scratchUpload = upload; // saves directly to uploads/ root

const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const BASE_URL = "https://dhandigi.dhandigigold.com/api/uploads";


// Runs multer for the single "image" field and turns upload errors into clean 400s
// Accepts two optional files: "image" (cover) and "hiddenImage" (revealed)
function handleImageUpload(req, res, next) {
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "hiddenImage", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "Image must be 10 MB or smaller" : err.message,
      });
    }
    next();
  });
}

// ==========================================
// ISSUE OFFERS CARD TO ALL USERS
// Call this after creating/activating an OFFERS type scratch card.
// Skips users who already have this card issued.
// ==========================================

async function issueOffersCardToAllUsers(scratchCardId, { batchSize = 100 } = {}) {
  const now = new Date();

  const card = await prisma.amigoScratchCard.findUnique({
    where: { id: scratchCardId },
    include: { purity: { select: PURITY_SELECT } },
  });

  if (!card || card.scratchType !== "OFFERS") {
    throw new Error("Card not found or is not an OFFERS type card");
  }
  if (card.status !== "active" || now < card.startDate || now > card.endDate) {
    throw new Error("Card is not currently active");
  }

  // Find users who already have this card (skip them)
  const alreadyIssued = await prisma.amigoUserScratchCard.findMany({
    where: { scratchCardId },
    select: { userId: true },
  });
  const alreadyIssuedIds = new Set(alreadyIssued.map((r) => r.userId));

  // Stream all active users in batches
  let cursor = 0;
  let totalIssued = 0;
  let totalSkipped = 0;
  let totalFailed = 0;

  while (true) {
    const users = await prisma.amigoUsers.findMany({
      where: { id: { gt: cursor } },
      orderBy: { id: "asc" },
      take: batchSize,
      select: { id: true },
    });

    if (users.length === 0) break;

    for (const user of users) {
      if (alreadyIssuedIds.has(user.id)) {
        totalSkipped++;
        continue;
      }

      try {
        await prisma.$transaction(async (tx) => {
          await issueScratchCard(tx, {
            userId: user.id,
            scratchCardId: card.id,
          });
        });
        totalIssued++;
      } catch (err) {
        totalFailed++;
        console.error(`[issueOffersCard] failed for user ${user.id}:`, err.message);
      }
    }

    cursor = users[users.length - 1].id;
  }

  return { totalIssued, totalSkipped, totalFailed };
}

// file name or full URL -> full URL
function toImageUrl(v) {
  if (!v) return "";
  return String(v).startsWith("http") ? v : `${BASE_URL}/${v}`;
}

router.post("/scratch-issue-to-all", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }

    // Respond immediately — bulk issue can take time
    res.json({ success: true, message: "Bulk issue started in background", id });

    // Run async after response is sent
    issueOffersCardToAllUsers(id)
      .then((r) => console.log(`[scratch-issue-to-all] card ${id} done:`, r))
      .catch((e) => console.error(`[scratch-issue-to-all] card ${id} error:`, e.message));

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});


function removeImageFile(imageValue) {
  if (!imageValue) return;
  const filename = imageValue.startsWith("http")
    ? path.basename(new URL(imageValue).pathname)
    : path.basename(imageValue);
  const filePath = path.join(UPLOAD_ROOT, filename); // no subfolder
  fs.unlink(filePath, () => {});
}

function withImageUrl(card) {
  return card
    ? { ...card, imageUrl: card.image || "", hiddenImageUrl: card.hiddenImage || "" }
    : card;
}

// ==========================================
// CONSTANTS + HELPERS
// ==========================================

const SCRATCH_TYPES = [
   "WELCOME",
  "OFFERS",
  "GIFT",
  "SPIN",
  "PURCHASE_ORDER",
  "SAVE_GOLD",
  "SAVE_SILVER",
  "CHIT",
  "CONTEST",
];
const AMOUNT_TYPES = ["FLAT", "PERCENTAGE"];
const CHECKOUT_METHODS = ["IMMEDIATE", "AFTER_MIN_AMOUNT", "BETTER_LUCK"];
const CARD_STATUS = ["active", "inactive"]; // same casing as purity_types

// Types that carry a transaction amount, so a percentage makes sense
const PERCENT_ALLOWED = ["PURCHASE_ORDER", "SAVE_GOLD", "SAVE_SILVER", "CHIT"];

const METAL_OF_TYPE = { SAVE_GOLD: "gold", SAVE_SILVER: "silver" };

const round5 = (n) => Number(Number(n).toFixed(5));
const DAY_MS = 24 * 60 * 60 * 1000;

function toNumOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN; // NaN = invalid
}

function toDateOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

// Validates a FULL card object (already merged with the existing one on update).
// Returns { error } or { data }.
async function validateCard(input, existing) {
  const name = String(input.name || "").trim();
  if (!name) return { error: "name is required" };

  const scratchType = String(input.scratchType || "").toUpperCase();
  if (!SCRATCH_TYPES.includes(scratchType)) {
    return { error: `scratchType must be one of: ${SCRATCH_TYPES.join(", ")}` };
  }

  const checkoutMethod = String(input.checkoutMethod || "").toUpperCase();
  if (!CHECKOUT_METHODS.includes(checkoutMethod)) {
    return { error: `checkoutMethod must be one of: ${CHECKOUT_METHODS.join(", ")}` };
  }
  const isLuck = checkoutMethod === "BETTER_LUCK";
if (scratchType === "WELCOME" && isLuck) {
  return { error: "WELCOME cards cannot use BETTER_LUCK. Use IMMEDIATE or AFTER_MIN_AMOUNT." };
}
  // Better luck next time gives no reward, so it is always saved as a flat 0
  const amountType = isLuck ? "FLAT" : String(input.amountType || "").toUpperCase();
  if (!AMOUNT_TYPES.includes(amountType)) {
    return { error: "amountType must be FLAT or PERCENTAGE" };
  }
  if (amountType === "PERCENTAGE" && !PERCENT_ALLOWED.includes(scratchType)) {
    return { error: `PERCENTAGE is not allowed for ${scratchType}. Use FLAT.` };
  }

  const status = String(input.status ?? "active").toLowerCase();
  if (!CARD_STATUS.includes(status)) {
    return { error: "status must be active or inactive" };
  }

  const amount = toNumOrNull(input.amount);
  const maxAmountCap = toNumOrNull(input.maxAmountCap);
  const minAmount = toNumOrNull(input.minAmount);
  const purityId = toNumOrNull(input.purityId);
  const expiryDays = toNumOrNull(input.expiryDays);
  const maxClaims = toNumOrNull(input.maxClaims);

  for (const [k, v] of Object.entries({ amount, maxAmountCap, minAmount, purityId, expiryDays, maxClaims })) {
    if (Number.isNaN(v)) return { error: `${k} must be a number` };
  }

  // Amount (not needed for better luck)
  if (!isLuck && !(amount > 0)) return { error: "amount must be greater than 0" };
  if (amountType === "PERCENTAGE" && amount > 100) {
    return { error: "percentage cannot exceed 100" };
  }
  if (amountType === "PERCENTAGE" && maxAmountCap !== null && maxAmountCap <= 0) {
    return { error: "maxAmountCap must be greater than 0" };
  }

  // Min amount (only for AFTER_MIN_AMOUNT)
  if (checkoutMethod === "AFTER_MIN_AMOUNT" && !(minAmount > 0)) {
    return { error: "minAmount is required when checkoutMethod is AFTER_MIN_AMOUNT" };
  }

  // Purity (only for SAVE_GOLD / SAVE_SILVER with a reward), taken from the purity master
  const metal = isLuck ? undefined : METAL_OF_TYPE[scratchType];
  if (metal) {
    if (!(Number.isInteger(purityId) && purityId > 0)) {
      return { error: "purityId is required for SAVE_GOLD and SAVE_SILVER" };
    }

    const purity = await prisma.purityType.findUnique({ where: { id: purityId } });
    if (!purity) return { error: "Selected purity does not exist" };
    if (String(purity.status).toLowerCase() !== "active") {
      return { error: "Selected purity is inactive" };
    }
    if (String(purity.metalType).toLowerCase() !== metal) {
      return { error: `Selected purity is not a ${metal} purity` };
    }
  } else if (!isLuck && purityId !== null) {
    return { error: "purityId is only allowed for SAVE_GOLD and SAVE_SILVER" };
  }

  // Expiry and campaign window
  if (!(Number.isInteger(expiryDays) && expiryDays >= 1)) {
    return { error: "expiryDays must be a whole number of 1 or more" };
  }

  const startDate = toDateOrNull(input.startDate);
  const endDate = toDateOrNull(input.endDate);
  if (!startDate || !endDate) return { error: "valid startDate and endDate are required" };
  if (endDate <= startDate) return { error: "endDate must be after startDate" };

  // Max claims (optional)
  if (maxClaims !== null) {
    if (!(Number.isInteger(maxClaims) && maxClaims >= 1)) {
      return { error: "maxClaims must be a whole number of 1 or more" };
    }
    if (existing && maxClaims < existing.claimsCount) {
      return { error: `maxClaims cannot be less than current claims (${existing.claimsCount})` };
    }
  }

  return {
    data: {
      name,
      image: input.image ? String(input.image).trim() : null,
      hiddenImage: input.hiddenImage ? String(input.hiddenImage).trim() : null,
      description: input.description ? String(input.description).trim() : null,
      scratchType,
      amountType,
      amount: isLuck ? 0 : round5(amount),
      maxAmountCap: amountType === "PERCENTAGE" && maxAmountCap !== null ? round5(maxAmountCap) : null,
      checkoutMethod,
      minAmount: checkoutMethod === "AFTER_MIN_AMOUNT" ? round5(minAmount) : null,
      purityId: metal ? purityId : null,
      expiryDays,
      startDate,
      endDate,
      maxClaims,
      status,
    },
  };
}

const PURITY_SELECT = {
  id: true,
  metalType: true,
  purityName: true,
  purityValue: true,
  karatLabel: true,
  status: true,
};

// ==========================================
// ADMIN: PURITY DROPDOWN (active purities only)
// body: { scratchType }  ->  SAVE_GOLD gives gold purities, SAVE_SILVER gives silver
// ==========================================

router.post("/scratch-purity-options", requireAdminAuth, async (req, res) => {
  try {
    const scratchType = String(req.body.scratchType || "").toUpperCase();
    const metal = METAL_OF_TYPE[scratchType];

    if (!metal) {
      return res.status(400).json({
        success: false,
        message: "scratchType must be SAVE_GOLD or SAVE_SILVER",
      });
    }

    const data = await prisma.purityType.findMany({
      where: {
        metalType: { equals: metal, mode: "insensitive" },
        status: { equals: "active", mode: "insensitive" },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: PURITY_SELECT,
    });

    res.json({ success: true, data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ADMIN: LIST (filters + search + pagination)
// body: { scratchType?, status?, checkoutMethod?, search?, page?, limit? }
// ==========================================

router.post("/scratch-list", requireAdminAuth, async (req, res) => {
  try {
    const { scratchType, status, checkoutMethod, search } = req.body;
    const page = Math.max(parseInt(req.body.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.body.limit) || 20, 1), 100);

    const where = {};
    if (scratchType) where.scratchType = String(scratchType).toUpperCase();
    if (checkoutMethod) where.checkoutMethod = String(checkoutMethod).toUpperCase();
    if (status) where.status = String(status).toLowerCase();
    if (search && String(search).trim()) {
      where.name = { contains: String(search).trim(), mode: "insensitive" };
    }

    const [total, rows] = await Promise.all([
      prisma.amigoScratchCard.count({ where }),
      prisma.amigoScratchCard.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { purity: { select: PURITY_SELECT } },
      }),
    ]);

    const now = new Date();
    const data = rows.map((c) => ({
      ...withImageUrl(c),
      // handy flags for the admin table
      isLive: c.status === "active" && now >= c.startDate && now <= c.endDate,
      isExpired: now > c.endDate,
      claimsLeft: c.maxClaims != null ? Math.max(c.maxClaims - c.claimsCount, 0) : null,
    }));

    res.json({
      success: true,
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// ADMIN: GET ONE
// ==========================================

router.post("/scratch-get", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }

    const data = await prisma.amigoScratchCard.findUnique({
      where: { id },
      include: { purity: { select: PURITY_SELECT } },
    });

    if (!data) return res.status(404).json({ success: false, message: "Not found" });

    res.json({ success: true, data: withImageUrl(data) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ADMIN: CREATE
// ==========================================

router.post("/scratch-create", requireAdminAuth, handleImageUpload, async (req, res) => {
  const uploaded = req.files?.image?.[0]?.filename || null;
  const uploadedHidden = req.files?.hiddenImage?.[0]?.filename || null;

  const cleanup = () => {
    removeImageFile(uploaded);
    removeImageFile(uploadedHidden);
  };

  try {
    const { error, data } = await validateCard(
      {
        ...req.body,
        image: uploaded ? `${BASE_URL}/${uploaded}` : null,
        hiddenImage: uploadedHidden ? `${BASE_URL}/${uploadedHidden}` : null,
      },
      null
    );
    if (error) {
      cleanup();
      return res.status(400).json({ success: false, message: error });
    }

    const card = await prisma.amigoScratchCard.create({
      data,
      include: { purity: { select: PURITY_SELECT } },
    });
    if (card.scratchType === "OFFERS" && card.status === "active") {
  issueOffersCardToAllUsers(card.id)
    .then((r) => console.log(`[scratch-create] auto-issued OFFERS card ${card.id}:`, r))
    .catch((e) => console.error(`[scratch-create] auto-issue failed:`, e.message));
}

    res.json({ success: true, message: "Created successfully", data: withImageUrl(card) });
  } catch (err) {
    cleanup();
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// ADMIN: UPDATE (partial body is fine, merged with the saved card)
// Image: send a new file to replace it, send removeImage=true to clear it,
// or send nothing to keep the current one.
// ==========================================

router.post("/scratch-update", requireAdminAuth, handleImageUpload, async (req, res) => {
  const uploaded = req.files?.image?.[0]?.filename || null;
  const uploadedHidden = req.files?.hiddenImage?.[0]?.filename || null;

  const fail = (code, message) => {
    removeImageFile(uploaded);
    removeImageFile(uploadedHidden);
    return res.status(code).json({ success: false, message });
  };

  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) return fail(400, "valid id is required");

    const existing = await prisma.amigoScratchCard.findUnique({ where: { id } });
    if (!existing) return fail(404, "Not found");

    const removeImage = String(req.body.removeImage).toLowerCase() === "true";
    const removeHidden = String(req.body.removeHiddenImage).toLowerCase() === "true";

    const image = uploaded
      ? `${BASE_URL}/${uploaded}`
      : removeImage ? null : existing.image;

    const hiddenImage = uploadedHidden
      ? `${BASE_URL}/${uploadedHidden}`
      : removeHidden ? null : existing.hiddenImage;

    const { error, data } = await validateCard(
      { ...existing, ...req.body, image, hiddenImage },
      existing
    );
    if (error) return fail(400, error);

    // ... keep your active-spin-slot check unchanged ...

    if (existing.status === "active" && data.status === "inactive") {
  const used = await prisma.amigoSpinSlot.count({
    where: { scratchCardId: id, isActive: true },
  });
  if (used > 0) {
    return fail(400, "This card is used by an active spin slot. Change the slot first.");
  }
}

const card = await prisma.amigoScratchCard.update({
  where: { id },
  data,
  include: { purity: { select: PURITY_SELECT } },
});

// new files are saved, so the old ones can go
if (existing.image && existing.image !== data.image) removeImageFile(existing.image);
if (existing.hiddenImage && existing.hiddenImage !== data.hiddenImage) {
  removeImageFile(existing.hiddenImage);
}

// If this is an active OFFERS card, issue it to any users who don't have it yet
if (card.scratchType === "OFFERS" && card.status === "active") {
  issueOffersCardToAllUsers(card.id)
    .then((r) => console.log(`[scratch-update] re-issued OFFERS card ${card.id}:`, r))
    .catch((e) => console.error(`[scratch-update] re-issue failed:`, e.message));
}

res.json({ success: true, message: "Updated successfully", data: withImageUrl(card) });
  } catch (err) {
    removeImageFile(uploaded);
    removeImageFile(uploadedHidden);
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});
// ==========================================
// ADMIN: STATUS TOGGLE
// body: { id, status: "active" | "inactive" }
// ==========================================

router.post("/scratch-status", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    const status = String(req.body.status || "").toLowerCase();

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }
    if (!CARD_STATUS.includes(status)) {
      return res.status(400).json({ success: false, message: "status must be active or inactive" });
    }

    const existing = await prisma.amigoScratchCard.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: "Not found" });

    if (status === "inactive") {
      const used = await prisma.amigoSpinSlot.count({
        where: { scratchCardId: id, isActive: true },
      });
      if (used > 0) {
        return res.status(400).json({
          success: false,
          message: "This card is used by an active spin slot. Change the slot first.",
        });
      }
    }

    const data = await prisma.amigoScratchCard.update({ where: { id }, data: { status } });

    if (status === "active" && existing.scratchType === "OFFERS") {
  issueOffersCardToAllUsers(id)
    .then((r) => console.log(`[scratch-status] auto-issued OFFERS card ${id}:`, r))
    .catch((e) => console.error(`[scratch-status] auto-issue failed:`, e.message));
}

    res.json({ success: true, message: "Status updated", data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ADMIN: DELETE
// ==========================================

router.post("/scratch-delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "valid id is required" });
    }

    const slotUse = await prisma.amigoSpinSlot.count({ where: { scratchCardId: id } });
    if (slotUse > 0) {
      return res.status(400).json({
        success: false,
        message: "This card is linked to a spin slot. Unlink it first.",
      });
    }

    const issued = await prisma.amigoUserScratchCard.count({ where: { scratchCardId: id } });
    if (issued > 0) {
      return res.status(400).json({
        success: false,
        message: "Cards were already issued to users. Set it to inactive instead of deleting.",
      });
    }

    const card = await prisma.amigoScratchCard.findUnique({ where: { id } });
    if (!card) return res.status(404).json({ success: false, message: "Not found" });

    await prisma.amigoScratchCard.delete({ where: { id } });
    removeImageFile(card.image);
    removeImageFile(card.hiddenImage); // add this

    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ISSUE (call inside your own transaction, e.g. spin / order / save gold / chit payment)
//
//   await prisma.$transaction(async (tx) => {
//     const card = await issueScratchCard(tx, {
//       userId,
//       scratchCardId,
//       txnAmount,          // required for PERCENTAGE cards (order value, saved amount, installment)
//       spinResultId,       // optional
//     });
//     if (!card) { /* fallback: re-pick slot or default reward */ }
//   });
// ==========================================

async function issueScratchCard(tx, { userId, scratchCardId, txnAmount = null, spinResultId = null, registeredAt = null }) {
  const now = new Date();

  const card = await tx.amigoScratchCard.findUnique({
    where: { id: scratchCardId },
    include: { purity: { select: PURITY_SELECT } },
  });

  if (!card || card.status !== "active" || now < card.startDate || now > card.endDate) {
    return null;
  }

  // A gold/silver card is useless if its purity was switched off
  if (card.purityId && (!card.purity || String(card.purity.status).toLowerCase() !== "active")) {
    return null;
  }

  const isWelcome = card.scratchType === "WELCOME";
  const startFrom = isWelcome && registeredAt ? new Date(registeredAt) : now;
  const expiresAt = new Date(startFrom.getTime() + card.expiryDays * DAY_MS);

  if (isWelcome) {
    // already past expiry (old user, or registered too long ago)
    if (expiresAt <= now) return null;

    // one welcome card per user
    const welcomeIds = (
      await tx.amigoScratchCard.findMany({ where: { scratchType: "WELCOME" }, select: { id: true } })
    ).map((c) => c.id);
    const already = await tx.amigoUserScratchCard.findFirst({
      where: { userId, scratchCardId: { in: welcomeIds } },
      select: { id: true },
    });
    if (already) return null;
  }

  // Compute the final amount ONCE
  let finalAmount;
  if (card.amountType === "FLAT") {
    finalAmount = card.amount;
  } else {
    const base = Number(txnAmount);
    if (!Number.isFinite(base) || base <= 0) return null; // percent needs a base amount
    finalAmount = (base * card.amount) / 100;
    if (card.maxAmountCap) finalAmount = Math.min(finalAmount, card.maxAmountCap);
  }
  finalAmount = round5(finalAmount);

  // Atomic claim so two users can never take the last claim
  const claim = await tx.amigoScratchCard.updateMany({
    where: {
      id: card.id,
      ...(card.maxClaims != null && { claimsCount: { lt: card.maxClaims } }),
    },
    data: { claimsCount: { increment: 1 } },
  });
  if (claim.count === 0) return null;

  return tx.amigoUserScratchCard.create({
    data: {
      userId,
      scratchCardId: card.id,
      spinResultId,
      snapshot: {
        name: card.name,
        image: card.image,
         hiddenImage: card.hiddenImage,
        description: card.description,
        scratchType: card.scratchType,
        amountType: card.amountType,
        configuredAmount: card.amount,
        finalAmount,
        checkoutMethod: card.checkoutMethod,
        minAmount: card.minAmount,
        purity: card.purity
          ? {
              id: card.purity.id,
              metalType: card.purity.metalType,
              purityName: card.purity.purityName,
              purityValue: card.purity.purityValue,
              karatLabel: card.purity.karatLabel,
            }
          : null,
      },
      status: "ISSUED",
       expiresAt,  
    },
  });
}

async function issueWelcomeCard(tx, { userId, registeredAt = new Date() }) {
  const now = new Date();
  const card = await tx.amigoScratchCard.findFirst({
    where: {
      scratchType: "WELCOME",
      status: "active",
      startDate: { lte: now },
      endDate: { gte: now },
    },
    orderBy: { id: "desc" },
  });
  if (!card) return null;
  return issueScratchCard(tx, { userId, scratchCardId: card.id, registeredAt });
}

async function notifyWelcomeCardIssued(userId, card) {
  const user = await prisma.amigoUsers.findUnique({
    where: { id: userId },
    select: { fullName: true },
  });
  const expiry = new Date(card.expiresAt)
    .toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" })
    .split("/").join("-");

  await sendNotification({
    message_type: "push",
    purpose: "welcome_scratch_card_issued",
    userId,
    values: { CUSTOMER_NAME: user?.fullName || "there", EXPIRY_DATE: expiry },
    data: {
      type: "SCRATCH_CARD_ISSUED",
      order_type: "welcome_scratch",
      scratch_card_id: String(card.id),
    },
  });
}
// ==========================================
// REWARD HANDLERS
// Replace the bodies with your real wallet functions.
// They receive the transaction client so everything rolls back together.
// ==========================================

async function creditCashToWallet(tx, userId, amount, ref) {
  // TODO: await walletService.credit(tx, { userId, amount, source: "scratch_card", ref });
}

async function creditMetalToWallet(tx, userId, { metalType, purity, amountInRupees }, ref) {

}

async function createLockedReward(tx, data) {
}

async function applyReward(tx, userCard) {
  const s = userCard.snapshot;
  const ref = userCard.id;

  if (s.checkoutMethod === "BETTER_LUCK") return; // nothing to give

  const isMetal = s.scratchType === "SAVE_GOLD" || s.scratchType === "SAVE_SILVER";

  if (s.checkoutMethod === "AFTER_MIN_AMOUNT") {
    // Wallet is not touched now. It unlocks when the user pays at least minAmount before expiry.
    await createLockedReward(tx, {
      userId: userCard.userId,
      amount: s.finalAmount,
      minAmount: s.minAmount,
      metalType: isMetal ? s.purity?.metalType : null,
      purityId: isMetal ? s.purity?.id : null,
      expiresAt: userCard.expiresAt,
      ref,
    });
    return;
  }

  // IMMEDIATE
  if (isMetal) {
    await creditMetalToWallet(
      tx,
      userCard.userId,
      { metalType: s.purity.metalType, purity: s.purity, amountInRupees: s.finalAmount },
      ref
    );
  } else {
    await creditCashToWallet(tx, userCard.userId, s.finalAmount, ref);
  }
}
function publicCard(c) {
  const s = c.snapshot || {};
  const revealed = c.status === "SCRATCHED";
  const expired = c.status === "ISSUED" && c.expiresAt < new Date();

  return {
    id: c.id,
    name: s.name,
image: s.image || "",
hidden_image: revealed ? s.hiddenImage || "" : null,
    description: s.description,
    scratch_type: s.scratchType,
    status: expired ? "EXPIRED" : c.status,
    expires_at: c.expiresAt,
    scratched_at: c.scratchedAt,
    // the prize stays hidden until it is scratched
    reward: revealed
      ? {
          better_luck: s.checkoutMethod === "BETTER_LUCK",
          amount: s.checkoutMethod === "BETTER_LUCK" ? null : s.finalAmount,
          checkout_method: s.checkoutMethod,
          min_amount: s.minAmount ?? null,
          metal_type: s.purity?.metalType ?? null,
          purity: s.purity?.purityName ?? null,
        }
      : null,
  };
}

router.post("/app-my-scratch-cards", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        text: "Invalid user_id",
        data: null,
        error: "user_id must be a positive number",
      });
    }

    const cards = await prisma.amigoUserScratchCard.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({
      text: "Scratch cards fetched successfully",
      data: cards.map(publicCard),
    });
  } catch (err) {
    console.error("Error fetching scratch cards:", err);
    res.status(500).json({
      text: "Server error",
      data: null,
      error: "An unexpected error occurred while fetching scratch cards",
    });
  }
});

router.post("/app-scratch-reveal", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const cardId = Number(req.body.card_id);

    if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(cardId) || cardId <= 0) {
      return res.status(400).json({
        text: "Invalid request",
        data: null,
        error: "user_id and card_id must be positive numbers",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Only ONE request can flip ISSUED -> SCRATCHED, so a double tap never pays twice
      const claimed = await tx.amigoUserScratchCard.updateMany({
        where: { id: cardId, userId, status: "ISSUED", expiresAt: { gt: new Date() } },
        data: { status: "SCRATCHED", scratchedAt: new Date() },
      });

      const card = await tx.amigoUserScratchCard.findUnique({ where: { id: cardId } });

      if (!card || card.userId !== userId) {
        return { code: 404, text: "Scratch card not found", error: "Card does not exist" };
      }

      if (claimed.count === 0) {
        if (card.status === "SCRATCHED") {
          return { code: 200, text: "Scratch card already revealed", card, already: true };
        }
        return { code: 400, text: "Scratch card expired", error: "This card has expired" };
      }

await applyScratchReward(tx, card);

      return { code: 200, text: "Scratch card revealed", card, already: false };
    });

    if (result.code !== 200) {
      return res.status(result.code).json({ text: result.text, data: null, error: result.error });
    }

    res.status(200).json({
      text: result.text,
      data: {
        already_revealed: result.already,
        ...publicCard({ ...result.card, status: "SCRATCHED" }),
      },
    });
  } catch (err) {
    console.error("Error revealing scratch card:", err);
    res.status(500).json({
      text: "Server error",
      data: null,
      error: "An unexpected error occurred while revealing the scratch card",
    });
  }
});


async function expireScratchCards() {
  const r = await prisma.amigoUserScratchCard.updateMany({
    where: { status: "ISSUED", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return r.count;
}



router.post("/app-scratch-cards-list", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }

    const language = normalizeLang(
      req.body?.lang ||
        req.body?.language ||
        req.query?.lang ||
        req.headers["accept-language"],
    );

    const now = new Date();

    const rupee = (n) =>
      `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

    const fmtDate = (d) =>
      new Date(d)
        .toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
        .split("/")
        .join("-");

    const cards = await prisma.amigoUserScratchCard.findMany({
      where: {
        userId,
        status: { in: ["ISSUED", "SCRATCHED"] },
        expiresAt: { gt: now },
      },
    });

    cards.sort((a, b) => {
      if (a.status !== b.status) return a.status === "ISSUED" ? -1 : 1;
      return new Date(a.expiresAt) - new Date(b.expiresAt);
    });

    const rewards = cards.map((sc) => {
      const s = sc.snapshot && typeof sc.snapshot === "object" ? sc.snapshot : {};
      const type = String(s.scratchType || "OFFERS").toUpperCase();

      const isPct = String(s.amountType).toUpperCase() === "PERCENTAGE";
      // The saved card has finalAmount / configuredAmount, not amount
      const flatAmt = s.finalAmount ?? s.configuredAmount ?? s.amount;
      const pctVal = s.configuredAmount ?? s.amount;
      const base = isPct ? `${Number(pctVal)}%` : rupee(flatAmt);
      const reward =
        isPct && s.maxAmountCap
          ? `${base} (${tOr("offer_up_to", language, "up to")} ${rupee(s.maxAmountCap)})`
          : base;

      const metal =
        type === "SAVE_GOLD"
          ? tOr("scratch_metal_gold", language, "Gold")
          : type === "SAVE_SILVER"
            ? tOr("scratch_metal_silver", language, "Silver")
            : "";

      const minAmt =
        String(s.checkoutMethod).toUpperCase() === "AFTER_MIN_AMOUNT"
          ? Number(s.minAmount) || null
          : null;

      const ctaLabel =
        {
           WELCOME: tOr("scratch_cta_welcome", language, "Claim bonus"),   // add
          SAVE_GOLD: tOr("scratch_cta_save_gold", language, "Save in digi gold"),
          SAVE_SILVER: tOr("scratch_cta_save_silver", language, "Save in digi silver"),
          PURCHASE_ORDER: tOr("scratch_cta_shop", language, "Shop now"),
          CHIT: tOr("scratch_cta_chit", language, "Join chit"),
        }[type] || tOr("scratch_cta_default", language, "Use now");

      const daysLeft = Math.max(Math.ceil((new Date(sc.expiresAt) - now) / 86400000), 1);
      const isScratched = sc.status === "SCRATCHED";

      const navigationSlug = {
  SAVE_GOLD:      { slug: "save-gold",   name: "Save Gold" },
  SAVE_SILVER:    { slug: "save-silver", name: "Save Silver" },
  PURCHASE_ORDER: { slug: "shop",        name: "Shop" },
  CHIT:           { slug: "chit",        name: "Chit" },
  WELCOME:        { slug: "save-gold",   name: "Save Gold" },
}[type] ?? null;

      return {
        id: String(sc.id),
        type: "scratch_card",
        scratchType: type,
        title: s.name || "",
         description: s.description || "",
         hiddenImage: toImageUrl(s.hiddenImage),
       image: s.image
  ? s.image.startsWith("http")
    ? s.image
    : `https://dhandigi.dhandigigold.com/api/uploads/${s.image}`
  : "",
        expiryLabel: `${daysLeft}d ${tOr("scratch_left", language, "left")}`,
        expiresAt: new Date(sc.expiresAt).toISOString(),
        revealTitle: [reward, metal].filter(Boolean).join(" "),
        revealSubtitle: s.description || "",
        ctaLabel,
        detailLines: [
          minAmt
            ? `${tOr("offer_on_min_txn", language, "Valid on a minimum transaction of")} ${rupee(minAmt)}`
            : "",
          `${tOr("offer_valid_till", language, "Valid till")} ${fmtDate(sc.expiresAt)}`,
          isScratched ? tOr("offer_won_scratch", language, "Won from a scratch card.") : "",
        ].filter(Boolean),
        isScratched,
          offer_code: `SCRATCH${sc.id}`,
  navigation: navigationSlug,
      };
    });

    return res.status(200).json({
      status: true,
      success: true,
      text: "Success",
      message: "Scratch cards fetched successfully",
      maintenance: false,
      data: {
        language,
        screen: {
          type: "scratch_card_rewards",
          title: tOr("scratch_title", language, "Your rewards"),
          totalRewards: rewards.length,
          theme: {
            backgroundColor: "#F5F5F5",
            primaryColor: "#F5B942",
            secondaryColor: "#E8F3EB",
            textColor: "#1E1E1E",
            lightTextColor: "#FFFFFF",
          },
        },
        rewards,
      },
    });
  } catch (err) {
    console.error("Scratch cards list error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});


router.post("/app-scratch-card-scratch", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id);
    const cardId = Number(req.body?.id ?? req.body?.scratch_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "User ID is required",
        maintenance: false,
      });
    }
    if (!Number.isInteger(cardId) || cardId <= 0) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Scratch card ID is required",
        maintenance: false,
      });
    }

    const now = new Date();

    // Only this user's own card can be scratched
    const card = await prisma.amigoUserScratchCard.findFirst({
      where: { id: cardId, userId },
    });

    if (!card) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "Scratch card not found",
        maintenance: false,
      });
    }

    // Scratching twice is not an error
  if (card.status === "SCRATCHED") {
  const s = card.snapshot && typeof card.snapshot === "object" ? card.snapshot : {};
  return res.status(200).json({
    status: true,
    success: true,
    text: "Success",
    message: "Scratch card already scratched",
    maintenance: false,
    data: {
      id: String(card.id),
      isScratched: true,
      already_scratched: true,
hiddenImage: toImageUrl(s.hiddenImage),
image: toImageUrl(s.image),          // added
      scratched_at: card.scratchedAt ? new Date(card.scratchedAt).toISOString() : "",
    },
  });
}

    if (card.status !== "ISSUED" || new Date(card.expiresAt) <= now) {
      return res.status(200).json({
        status: true,
        success: false,
        message: "This scratch card has expired",
        maintenance: false,
      });
    }

    // The status in the where clause stops two taps from both updating it
    const out = await prisma.$transaction(
  async (tx) => {
    const claimed = await tx.amigoUserScratchCard.updateMany({
      where: { id: cardId, userId, status: "ISSUED", expiresAt: { gt: now } },
      data: { status: "SCRATCHED", scratchedAt: now },
    });
    if (claimed.count === 0) return { already: true, reward: null };

    const fresh = await tx.amigoUserScratchCard.findUnique({ where: { id: cardId } });
    const reward = await applyScratchReward(tx, fresh);
    return { already: false, reward };
  },
  { timeout: 20000 }
);
if (!out.already && out.reward?.type === "credited" && out.reward.notify) {
  // after commit; don't block the response
  notifyRewardCredits(out.reward).catch((e) =>
    console.error("[scratch] reward push failed:", e.message));
}

const snap = card.snapshot && typeof card.snapshot === "object" ? card.snapshot : {};

return res.status(200).json({
  status: true,
  success: true,
  text: "Success",
  message: out.already ? "Scratch card already scratched" : "Scratch card scratched successfully",
  maintenance: false,
  data: {
    id: String(card.id),
    isScratched: true,
    already_scratched: out.already,
    reward_status: out.reward?.type || "none", // credited | locked | none
    hiddenImage: toImageUrl(snap.hiddenImage),  // added
    image: toImageUrl(snap.image),              // added
    scratched_at: now.toISOString(),
  },
});
  } catch (err) {
    console.error("Scratch card scratch error:", err);
    return res.status(500).json({
      status: false,
      success: false,
      message: err.message,
      maintenance: false,
    });
  }
});


module.exports = router;
module.exports.issueOffersCardToAllUsers = issueOffersCardToAllUsers
module.exports.issueScratchCard = issueScratchCard;
module.exports.issueWelcomeCard = issueWelcomeCard;  
module.exports.expireScratchCards = expireScratchCards;
module.exports.notifyWelcomeCardIssued = notifyWelcomeCardIssued; // add