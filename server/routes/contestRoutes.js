const express = require("express");
const router = express.Router();

const fs = require("fs");
const path = require("path");

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload } = require("../middleware/upload");
const { issueScratchCard } = require("./scratch");
const { applyScratchReward } = require("../utils/rewardWallet");

// ============================================================
// CONTESTS  (SCRATCH, SPIN and COUPON)
//
// Payment mode
//   ONE_TIME  one payment of at least minAmount qualifies (usual flow)
//   MULTIPLE  the user pays on several days between startDate and endDate.
//             A day counts when that day's payments reach dailyMinAmount.
//             isContinuous = true : every day of the window must be paid,
//                                   one missed day fails the user
//             isContinuous = false: requiredDays days must be paid, missed
//                                   days are fine while that is still reachable
//
// Reward (given once, when the user qualifies / completes)
//   SCRATCH  scratch card issued  (card pays IMMEDIATE wallet money or a GIFT)
//   SPIN     the user gets spins, a spin that lands on the contest wins
//   COUPON   a coupon code is assigned to the user
//
// Prisma: AmigoContest needs
//   bannerImage String?, navigation String?,
//   paymentMode String @default("ONE_TIME"), requiredDays Int?,
//   isContinuous Boolean @default(false), dailyMinAmount Decimal?, couponCodeId Int?
//   and the model AmigoContestPayDay (contestId, userId, payDate @db.Date, amount)
// ============================================================

const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const BASE_URL = "https://dhandigi.dhandigigold.com/api/uploads";

const CONTEST_TYPES = ["SCRATCH", "SPIN", "COUPON"];
const REWARD_TYPES = ["IMMEDIATE", "GIFT"]; // COUPON contests use rewardType "COUPON"
const MONEY_REWARDS = ["IMMEDIATE"];
const PAYMENT_MODES = ["ONE_TIME", "MULTIPLE"];
const PUBLISH_STATUS = ["published", "unpublished"];

// ==========================================
// HELPERS
// ==========================================

const round5 = (n) => Number(Number(n).toFixed(5));
const DAY_MS = 24 * 60 * 60 * 1000;

// Calendar used for "days". UAE = 240 (UTC+4), India = 330.
// Keep it the same as the spin wheel file.
const TZ_OFFSET_MIN = Number(process.env.CONTEST_TZ_OFFSET_MIN || 330); // India

const dayString = (d) => new Date(new Date(d).getTime() + TZ_OFFSET_MIN * 60000).toISOString().slice(0, 10);
const spinDateString = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null);

function isSpinWindowOpen(c, now = new Date()) {
  if (!c || c.contestType !== "SPIN") return false;
  if (c.status !== "published" || !c.isStarted || c.winnerAnnounced) return false;
  if (now < c.startDate) return false;
  if (c.spinDate) return dayString(now) === spinDateString(c.spinDate);
  return now <= c.endDate;
}

function toId(value) {
  const n = parseInt(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function toNumOrNull(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN; // NaN = invalid
}

function toBool(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  return ["true", "1", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function toDate(value, endOfDay = false) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const str = String(value).trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(str);
  const time = endOfDay ? "23:59:59.999" : "00:00:00.000";
  const dt = new Date(isDateOnly ? `${str}T${time}+05:30` : str);
  return isNaN(dt.getTime()) ? null : dt;
}

function getPaging(body, defaultLimit = 20) {
  const page = Math.max(parseInt(body.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(body.limit) || defaultLimit, 1), 100);
  return { page, limit };
}

function toImageUrl(v) {
  if (!v) return "";
  return String(v).startsWith("http") ? v : `${BASE_URL}/${v}`;
}

function withImageUrl(c) {
  return c
    ? { ...c, giftImageUrl: toImageUrl(c.giftImage), bannerImageUrl: toImageUrl(c.bannerImage) }
    : c;
}

function bannerUrl(c) {
  return toImageUrl(c.bannerImage || c.giftImage);
}

function removeImageFile(imageValue) {
  if (!imageValue) return;
  const filename = imageValue.startsWith("http")
    ? path.basename(new URL(imageValue).pathname)
    : path.basename(imageValue);
  fs.unlink(path.join(UPLOAD_ROOT, filename), () => {});
}

function handleImageUpload(req, res, next) {
  upload.fields([
    { name: "giftImage", maxCount: 1 },
    { name: "bannerImage", maxCount: 1 },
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

function uploadedFiles(req) {
  const f = req.files || {};
  return {
    gift: f.giftImage?.[0]?.filename || null,
    banner: f.bannerImage?.[0]?.filename || null,
  };
}

function userLabel(u) {
  if (!u) return "";
  return String(
    [u.fullName, u.lastName].filter(Boolean).join(" ") || u.userName || u.phoneNumber || ""
  ).trim();
}

function maskName(u) {
  const s = userLabel(u);
  return s ? `${s.slice(0, 2)}***` : "User";
}

function userInfo(u) {
  return {
    userName: userLabel(u),
    email: u?.email || "",
    phone: u?.phoneNumber ? `${u.phoneCode || ""}${u.phoneNumber}` : "",
    customerId: u?.customerId || "",
  };
}

async function loadUsers(ids) {
  if (!ids.length) return new Map();
  const users = await prisma.amigoUsers.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, fullName: true, lastName: true, userName: true,
      email: true, phoneCode: true, phoneNumber: true, customerId: true,
    },
  });
  return new Map(users.map((u) => [u.id, u]));
}

function contestState(c, now = new Date()) {
  if (c.winnerAnnounced) return "RESULT_ANNOUNCED";
  if (now > c.endDate) return "ENDED";
  if (now < c.startDate || !c.isStarted) return "UPCOMING";
  return "LIVE";
}

const startOfDay = (d) => new Date(`${dayString(d)}T00:00:00.000+05:30`);

function contestRewardSnapshot(c, base = {}) {
  const money = MONEY_REWARDS.includes(c.rewardType);
  const isGift = c.rewardType === "GIFT";

  return {
    ...base,
    name: c.title,
    description: isGift ? c.giftContent || "" : base.description || "",
    hiddenImage: isGift && c.giftImage ? toImageUrl(c.giftImage) : base.hiddenImage || "",
    scratchType: "CONTEST",
    amountType: "FLAT",
    configuredAmount: money ? c.rewardAmount : 0,
    finalAmount: money ? c.rewardAmount : 0,
    checkoutMethod: money ? "IMMEDIATE" : "BETTER_LUCK",
    minAmount: null,
    purity: null,
    contest: {
      id: c.id,
      rewardType: c.rewardType,
      gift: isGift
        ? { title: c.giftTitle || "", description: c.giftContent || "", image: toImageUrl(c.giftImage) }
        : null,
    },
  };
}

function scratchWinnerStatus(c) {
  return c.rewardType === "GIFT" ? "GIFT_PENDING" : "CREDITED";
}

async function payContestReward(tx, c, winner) {
  if (c.rewardType === "GIFT") return "GIFT_PENDING";

  await applyScratchReward(tx, {
    id: winner.id,
    userId: winner.userId,
    snapshot: contestRewardSnapshot(c),
    expiresAt: new Date(Date.now() + 30 * DAY_MS),
  });

  return "CREDITED";
}

const appOk = (res, message, data) =>
  res.status(200).json({ status: true, success: true, text: "Success", message, maintenance: false, data });
const appFail = (res, message) =>
  res.status(200).json({ status: true, success: false, message, maintenance: false });
const appError = (res, err) =>
  res.status(500).json({ status: false, success: false, message: err.message, maintenance: false });

// ==========================================
// VALIDATION
// ==========================================

async function validateContest(input, existing) {
  const title = String(input.title || "").trim();
  if (!title) return { error: "title is required" };

  const buttonText = String(input.buttonText || "").trim();
  if (!buttonText) return { error: "buttonText is required" };

  const contestType = String(input.contestType || "").toUpperCase();
  if (!CONTEST_TYPES.includes(contestType)) {
    return { error: `contestType must be one of: ${CONTEST_TYPES.join(", ")}` };
  }

  const status = String(input.status ?? "unpublished").toLowerCase();
  if (!PUBLISH_STATUS.includes(status)) {
    return { error: "status must be published or unpublished" };
  }

  const minAmount = toNumOrNull(input.minAmount);
  const winnersCount = toNumOrNull(input.winnersCount);
  const scratchCardId = toNumOrNull(input.scratchCardId);
  const spinSlotId = toNumOrNull(input.spinSlotId);
  const dailyMin = toNumOrNull(input.dailyMinAmount);
  const requiredDaysIn = toNumOrNull(input.requiredDays);
  const couponCodeId = toNumOrNull(input.couponCodeId);

  for (const [k, v] of Object.entries({
    minAmount, winnersCount, scratchCardId, spinSlotId, dailyMin, requiredDaysIn, couponCodeId,
  })) {
    if (Number.isNaN(v)) return { error: `${k} must be a number` };
  }

  // Payment mode
  const paymentMode = String(input.paymentMode || "ONE_TIME").toUpperCase();
  if (!PAYMENT_MODES.includes(paymentMode)) return { error: "paymentMode must be ONE_TIME or MULTIPLE" };
  const isMulti = paymentMode === "MULTIPLE";
  const isContinuous = isMulti && toBool(input.isContinuous, false);

  if (!isMulti && !(minAmount > 0)) return { error: "minAmount must be greater than 0" };
  if (isContinuous && !(dailyMin > 0)) return { error: "dailyMinAmount is required for a continuous contest" };

  // Winners
  if (!(Number.isInteger(winnersCount) && winnersCount >= 1)) {
    return { error: "winnersCount must be a whole number of 1 or more" };
  }
  if (existing && winnersCount < existing.winnersIssued) {
    return { error: `winnersCount cannot be less than winners already taken (${existing.winnersIssued})` };
  }

  // Reward (COUPON contests have no wallet / gift reward)
  let rewardType = String(input.rewardType || "").toUpperCase();
  if (contestType === "COUPON") rewardType = "COUPON";
  else if (!REWARD_TYPES.includes(rewardType)) {
    return { error: `rewardType must be one of: ${REWARD_TYPES.join(", ")}` };
  }

  const rewardAmount = toNumOrNull(input.rewardAmount);
  if (Number.isNaN(rewardAmount)) return { error: "rewardAmount must be a number" };

  const hasMoney = MONEY_REWARDS.includes(rewardType);
  if (hasMoney && !(rewardAmount > 0)) return { error: "rewardAmount must be greater than 0" };

  const giftTitle = input.giftTitle ? String(input.giftTitle).trim() : "";
  const giftContent = input.giftContent ? String(input.giftContent).trim() : "";
  const giftImage = input.giftImage ? String(input.giftImage).trim() : "";
  if (rewardType === "GIFT") {
    if (!giftTitle) return { error: "giftTitle is required for a gift" };
    if (!giftContent) return { error: "giftContent (description) is required for a gift" };
    if (!giftImage) return { error: "giftImage is required for a gift" };
  }

  const bannerImage = input.bannerImage ? String(input.bannerImage).trim() : "";
  const navigation = input.navigation ? String(input.navigation).trim() : "";

  // Scratch card link
  if (contestType === "SCRATCH") {
    if (!(Number.isInteger(scratchCardId) && scratchCardId > 0)) {
      return { error: "scratchCardId is required for a SCRATCH contest" };
    }
    const card = await prisma.amigoScratchCard.findUnique({ where: { id: scratchCardId } });
    if (!card) return { error: "Selected scratch card does not exist" };
    if (card.scratchType !== "CONTEST") return { error: "Selected scratch card must be of type CONTEST" };
    if ((!existing || existing.scratchCardId !== scratchCardId) && card.status !== "active") {
      return { error: "Selected scratch card is inactive" };
    }
  }

  // Coupon link
  if (contestType === "COUPON") {
    if (!(Number.isInteger(couponCodeId) && couponCodeId > 0)) {
      return { error: "couponCodeId is required for a COUPON contest" };
    }
    const coupon = await prisma.amigoCouponCode.findUnique({ where: { id: couponCodeId } });
    if (!coupon) return { error: "Selected coupon does not exist" };
  }

  // Dates
  const startDate = toDate(input.startDate);
  const endDate = toDate(input.endDate, true);
  if (!startDate || !endDate) return { error: "valid startDate and endDate are required" };
  if (endDate <= startDate) return { error: "endDate must be after startDate" };

  const announcementDate = toDate(input.announcementDate);
  if (!announcementDate) return { error: "announcementDate is required" };
  if (announcementDate < startOfDay(endDate)) {
    return { error: "announcementDate cannot be before endDate" };
  }

  // Days to pay (MULTIPLE only)
  const windowDays =
    Math.round((Date.parse(dayString(endDate)) - Date.parse(dayString(startDate))) / DAY_MS) + 1;
 let requiredDays = null;
if (isMulti) {
  if (isContinuous) {
    requiredDays = windowDays; // every day must be paid
  } else {
    if (!(Number.isInteger(requiredDaysIn) && requiredDaysIn >= 2 && requiredDaysIn <= windowDays)) {
      return { error: `requiredDays must be between 2 and ${windowDays}` };
    }
    requiredDays = requiredDaysIn;
  }
}

  // Spin day (SPIN contest only)
  let spinDate = null;
  if (contestType === "SPIN") {
    const raw = input.spinDate;
    const s = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw || "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(new Date(s).getTime())) {
      return { error: "spinDate is required for a SPIN contest (YYYY-MM-DD)" };
    }
    if (s < dayString(startDate)) return { error: "spinDate cannot be before the start date" };
    if (s > dayString(announcementDate)) return { error: "spinDate cannot be after the announcement date" };
    spinDate = new Date(s);
  }

  return {
    data: {
      title,
      buttonText,
      contestType,

      paymentMode,
      isContinuous,
      requiredDays,
      dailyMinAmount: isMulti && dailyMin > 0 ? round5(dailyMin) : null,
      minAmount: isMulti ? round5(dailyMin > 0 ? dailyMin : 0) : round5(minAmount),

      rewardType,
      rewardAmount: hasMoney ? round5(rewardAmount) : null,
      giftTitle: rewardType === "GIFT" ? giftTitle : null,
      giftContent: rewardType === "GIFT" ? giftContent : null,
      giftImage: rewardType === "GIFT" ? giftImage : null,
      bannerImage: bannerImage || null,
      navigation: navigation || null,

      winnersCount,
      scratchCardId: contestType === "SCRATCH" ? scratchCardId : null,
      spinSlotId: contestType === "SPIN" ? spinSlotId : null,
      couponCodeId: contestType === "COUPON" ? couponCodeId : null,
      spinDate,

      isStarted: toBool(input.isStarted, false),
      startDate,
      endDate,
      announcementDate,
      status,
    },
  };
}

// ==========================================
// ADMIN: LIST
// ==========================================

router.post("/contest-list", requireAdminAuth, async (req, res) => {
  try {
    const { contestType, status, search } = req.body;
    const { page, limit } = getPaging(req.body);

    const where = {};
    if (contestType) where.contestType = String(contestType).toUpperCase();
    if (status) where.status = String(status).toLowerCase();
    if (search && String(search).trim()) {
      where.title = { contains: String(search).trim(), mode: "insensitive" };
    }

    const [total, rows] = await Promise.all([
      prisma.amigoContest.count({ where }),
      prisma.amigoContest.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const counts = rows.length
      ? await prisma.amigoContestEntry.groupBy({
          by: ["contestId"],
          where: { contestId: { in: rows.map((r) => r.id) } },
          _count: { _all: true },
        })
      : [];
    const participants = new Map(counts.map((c) => [c.contestId, c._count._all]));

    const now = new Date();
    const data = rows.map((c) => ({
      ...withImageUrl(c),
      state: contestState(c, now),
      isLive: c.status === "published" && c.isStarted && now >= c.startDate && now <= c.endDate,
      participants: participants.get(c.id) || 0,
      winnersLeft: Math.max(c.winnersCount - c.winnersIssued, 0),
    }));

    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/contest-get", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });

    const contest = await prisma.amigoContest.findUnique({ where: { id } });
    if (!contest) return res.status(404).json({ success: false, message: "Not found" });

    const [participants, winners] = await Promise.all([
      prisma.amigoContestEntry.count({ where: { contestId: id } }),
      prisma.amigoContestWinner.count({ where: { contestId: id } }),
    ]);

    res.json({
      success: true,
      data: { ...withImageUrl(contest), state: contestState(contest), participants, winners },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ADMIN: CREATE / UPDATE / STATUS / DELETE
// ==========================================

router.post("/contest-create", requireAdminAuth, handleImageUpload, async (req, res) => {
  const { gift, banner } = uploadedFiles(req);
  const cleanup = () => {
    removeImageFile(gift);
    removeImageFile(banner);
  };

  try {
    const { error, data } = await validateContest(
      {
        ...req.body,
        giftImage: gift ? `${BASE_URL}/${gift}` : null,
        bannerImage: banner ? `${BASE_URL}/${banner}` : null,
      },
      null
    );
    if (error) {
      cleanup();
      return res.status(400).json({ success: false, message: error });
    }

    const contest = await prisma.amigoContest.create({ data });
    res.json({ success: true, message: "Created successfully", data: withImageUrl(contest) });
  } catch (err) {
    cleanup();
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/contest-update", requireAdminAuth, handleImageUpload, async (req, res) => {
  const { gift, banner } = uploadedFiles(req);
  const cleanup = () => {
    removeImageFile(gift);
    removeImageFile(banner);
  };
  const fail = (code, message) => {
    cleanup();
    return res.status(code).json({ success: false, message });
  };

  try {
    const id = toId(req.body.id);
    if (!id) return fail(400, "valid id is required");

    const existing = await prisma.amigoContest.findUnique({ where: { id } });
    if (!existing) return fail(404, "Not found");

    const removeImage = String(req.body.removeGiftImage).toLowerCase() === "true";
    const giftImage = gift ? `${BASE_URL}/${gift}` : removeImage ? null : existing.giftImage;

    const removeBanner = String(req.body.removeBannerImage).toLowerCase() === "true";
    const bannerImage = banner ? `${BASE_URL}/${banner}` : removeBanner ? null : existing.bannerImage;

    const { error, data } = await validateContest(
      { ...existing, ...req.body, giftImage, bannerImage },
      existing
    );
    if (error) return fail(400, error);

    if (data.contestType !== existing.contestType || data.paymentMode !== existing.paymentMode) {
      const entered = await prisma.amigoContestEntry.count({ where: { contestId: id } });
      if (entered > 0) return fail(400, "Entries already exist, so the contest type and payment mode cannot be changed");
    }

    if (existing.winnerAnnounced) {
      const locked = [
        "contestType", "minAmount", "winnersCount", "scratchCardId", "spinSlotId", "couponCodeId",
        "rewardType", "rewardAmount", "paymentMode", "requiredDays", "isContinuous",
      ];
      if (
        locked.some((k) => data[k] !== existing[k]) ||
        spinDateString(data.spinDate) !== spinDateString(existing.spinDate)
      ) {
        return fail(400, "Winners are announced, so the rules can no longer be changed");
      }
    }

    const contest = await prisma.amigoContest.update({ where: { id }, data });

    if (existing.giftImage && existing.giftImage !== data.giftImage) removeImageFile(existing.giftImage);
    if (existing.bannerImage && existing.bannerImage !== data.bannerImage) removeImageFile(existing.bannerImage);

    res.json({ success: true, message: "Updated successfully", data: withImageUrl(contest) });
  } catch (err) {
    cleanup();
    console.error(err);
    res.status(500).json({ success: false, message: "Server error", error: err.message });
  }
});

router.post("/contest-status", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    const status = String(req.body.status || "").toLowerCase();

    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });
    if (!PUBLISH_STATUS.includes(status)) {
      return res.status(400).json({ success: false, message: "status must be published or unpublished" });
    }

    const existing = await prisma.amigoContest.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: "Not found" });

    const data = await prisma.amigoContest.update({ where: { id }, data: { status } });
    res.json({ success: true, message: "Status updated", data: withImageUrl(data) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

router.post("/contest-delete", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });

    const contest = await prisma.amigoContest.findUnique({ where: { id } });
    if (!contest) return res.status(404).json({ success: false, message: "Not found" });

    const [entries, winners] = await Promise.all([
      prisma.amigoContestEntry.count({ where: { contestId: id } }),
      prisma.amigoContestWinner.count({ where: { contestId: id } }),
    ]);
    if (entries > 0 || winners > 0) {
      return res.status(400).json({
        success: false,
        message: "This contest already has entries or winners. Unpublish it instead of deleting.",
      });
    }

    await prisma.amigoContest.delete({ where: { id } });
    removeImageFile(contest.giftImage);
    removeImageFile(contest.bannerImage);

    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ==========================================
// ADMIN: ENTRIES / WINNERS / ANNOUNCE
// ==========================================

router.post("/contest-entries", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });
    const { page, limit } = getPaging(req.body);

    const where = { contestId: id };
    const [total, rows] = await Promise.all([
      prisma.amigoContestEntry.count({ where }),
      prisma.amigoContestEntry.findMany({
        where,
        orderBy: [{ totalAmount: "desc" }, { createdAt: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const users = await loadUsers(rows.map((r) => r.userId));
    const data = rows.map((r) => ({ ...r, ...userInfo(users.get(r.userId)), amount: r.totalAmount }));

    res.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/contest-winners", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });

    const rows = await prisma.amigoContestWinner.findMany({
      where: { contestId: id },
      orderBy: [{ rank: "asc" }, { id: "asc" }],
    });

    const userIds = rows.map((r) => r.userId);
    const [users, entries] = await Promise.all([
      loadUsers(userIds),
      prisma.amigoContestEntry.findMany({
        where: { contestId: id, userId: { in: userIds } },
        select: { userId: true, totalAmount: true },
      }),
    ]);
    const amountByUser = new Map(entries.map((e) => [e.userId, e.totalAmount]));

    const data = rows.map((r) => ({
      ...r,
      ...userInfo(users.get(r.userId)),
      amount: amountByUser.get(r.userId) ?? 0,
    }));

    res.json({ success: true, data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/contest-announce", requireAdminAuth, async (req, res) => {
  try {
    const id = toId(req.body.id);
    if (!id) return res.status(400).json({ success: false, message: "valid id is required" });

    const contest = await prisma.amigoContest.findUnique({ where: { id } });
    if (!contest) return res.status(404).json({ success: false, message: "Not found" });

    if (contest.winnerAnnounced) {
      return res.status(400).json({ success: false, message: "Winners are already announced" });
    }

    const now = new Date();
    if (now <= contest.endDate) {
      return res.status(400).json({ success: false, message: "The contest has not ended yet" });
    }
    if (now < startOfDay(contest.announcementDate)) {
      return res.status(400).json({ success: false, message: "The announcement date has not arrived yet" });
    }

    const winnerCount = await prisma.amigoContestWinner.count({ where: { contestId: id } });
    if (winnerCount === 0) {
      return res.status(400).json({ success: false, message: "There are no winners to announce" });
    }

    const flag = await prisma.amigoContest.updateMany({
      where: { id, winnerAnnounced: false },
      data: { winnerAnnounced: true },
    });
    if (flag.count === 0) {
      return res.status(400).json({ success: false, message: "Winners are already announced" });
    }

    res.json({ success: true, message: "Winners announced", data: { winners: winnerCount } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// MULTI-PAYMENT PROGRESS
// Pure function, also used by the home page.
//   rows = [{ payDate, amount }] for one user and one contest
// ==========================================

function computeProgress(c, rows, now = new Date()) {
  const start = dayString(c.startDate);
  const end = dayString(c.endDate);
  const today = dayString(now);
    const todayAmount = rows
    .filter((r) => spinDateString(r.payDate) === today)
    .reduce((sum, r) => sum + Number(r.amount), 0);
  const min = Number(c.dailyMinAmount) || 0;
  const total = c.requiredDays || 1;
  const windowDays = Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;

  // a day counts when that day's payments reach the daily minimum
  const paid = new Set(
    rows
      .filter((r) => Number(r.amount) > 0 && Number(r.amount) >= min)
      .map((r) => spinDateString(r.payDate))
  );
  const savedToday = paid.has(today);

  const last = today < end ? today : end;
  const savedDays = [];
  const missedDays = [];
  let n = 0;
  if (today >= start) {
    for (let t = Date.parse(start); t <= Date.parse(last); t += DAY_MS) {
      n++;
      const ds = new Date(t).toISOString().slice(0, 10);
      if (paid.has(ds)) savedDays.push(n);
      else if (ds < today) missedDays.push(n); // today is not missed until it ends
    }
  }

  const inWindow = today >= start && today <= end;
  const remaining =
    today > end ? 0 : today < start ? windowDays : windowDays - n + (inWindow && !savedToday ? 1 : 0);

  const reached = savedDays.length >= total;
  // continuous: any missed day fails. otherwise: fails only when the target is out of reach
  const failed = !reached && (c.isContinuous ? missedDays.length > 0 : savedDays.length + remaining < total);

  return {
    dayNo: Math.min(Math.max(n, 1), windowDays),
    total,
    windowDays,
    savedDays,
    missedDays,
    savedToday,
    todayAmount,
    started: paid.size > 0,
    completed: reached && !failed,
    failed,
  };
}

// For the home page: the user's progress, or null when they have not started saving
async function loadContestProgress(userId, contestId = null) {
  const c = contestId
    ? await prisma.amigoContest.findUnique({ where: { id: Number(contestId) } })
    : await prisma.amigoContest.findFirst({
        where: { status: "published", paymentMode: "MULTIPLE" },
        orderBy: { startDate: "desc" },
      });
  if (!c || c.paymentMode !== "MULTIPLE") return null;

  const rows = await prisma.amigoContestPayDay.findMany({ where: { contestId: c.id, userId } });
  if (!rows.length) return null;
  const progress = computeProgress(c, rows);
  if (!progress.started) return null; // no day has reached the minimum yet
  return { contest: c, progress };
}

// ==========================================
// REWARD HELPERS
// ==========================================

async function spinsForContest(tx, c) {
  const slot = c.spinSlotId
    ? await tx.amigoSpinSlot.findUnique({ where: { id: c.spinSlotId }, select: { wheelId: true } })
    : null;
  const wheel = slot
    ? await tx.amigoSpinWheel.findUnique({ where: { id: slot.wheelId }, select: { spinsPerMember: true } })
    : await tx.amigoSpinWheel.findFirst({
        where: { wheelType: "CONTEST", status: "active" },
        orderBy: { id: "desc" },
        select: { spinsPerMember: true },
      });
  return Number(wheel?.spinsPerMember) || 1;
}

// takes one winner slot atomically; false when none is left or the user already won
async function claimWinnerSlot(tx, c, userId) {
  const already = await tx.amigoContestWinner.findUnique({
    where: { contestId_userId: { contestId: c.id, userId } },
  });
  if (already) return false;
  const slot = await tx.amigoContest.updateMany({
    where: { id: c.id, winnersIssued: { lt: c.winnersCount } },
    data: { winnersIssued: { increment: 1 } },
  });
  return slot.count > 0;
}

async function awardScratch(tx, c, userId, a, out) {
  if (!(await claimWinnerSlot(tx, c, userId))) return;

  const card = await issueScratchCard(tx, { userId, scratchCardId: c.scratchCardId, txnAmount: a });
  if (!card) {
    await tx.amigoContest.update({ where: { id: c.id }, data: { winnersIssued: { decrement: 1 } } });
    return;
  }
  const cardSnapshot = contestRewardSnapshot(c, card.snapshot || {});
  await tx.amigoUserScratchCard.update({ where: { id: card.id }, data: { snapshot: cardSnapshot } });

  await tx.amigoContestWinner.create({
    data: {
      contestId: c.id,
      userId,
      rank: c.winnersIssued + 1,
      snapshot: {
        title: c.title,
        contestType: "SCRATCH",
        rewardType: c.rewardType,
        rewardAmount: c.rewardAmount,
        giftTitle: c.giftTitle,
        userScratchCardId: card.id,
      },
      status: scratchWinnerStatus(c),
    },
  });
  out.scratchCards.push({ ...card, snapshot: cardSnapshot });
}

async function awardCoupon(tx, c, userId, out) {
  if (!c.couponCodeId) return;
  if (!(await claimWinnerSlot(tx, c, userId))) return;

  // assigns the coupon to the user (the coupon's customer scope must be "selected")
  await tx.amigoCouponUser.create({ data: { couponId: c.couponCodeId, userId } });

  await tx.amigoContestWinner.create({
    data: {
      contestId: c.id,
      userId,
      rank: c.winnersIssued + 1,
      snapshot: { title: c.title, contestType: "COUPON", couponCodeId: c.couponCodeId },
      status: "COUPON_ISSUED",
    },
  });
  (out.coupons ||= []).push({ contestId: c.id, couponCodeId: c.couponCodeId });
}

// ONE_TIME qualifying payment, or completion of a MULTIPLE contest
async function awardOnComplete(tx, c, userId, a, out) {
  if (c.contestType === "SCRATCH") return awardScratch(tx, c, userId, a, out);
  if (c.contestType === "COUPON") return awardCoupon(tx, c, userId, out);
}

async function recordMultiPayment(tx, c, { userId, a, w, now, out }) {
  const payDate = new Date(dayString(now)); // UTC midnight of the contest day

  await tx.amigoContestPayDay.upsert({
    where: { contestId_userId_payDate: { contestId: c.id, userId, payDate } },
    create: { contestId: c.id, userId, payDate, amount: a },
    update: { amount: { increment: a } },
  });

  await tx.amigoContestEntry.upsert({
    where: { contestId_userId: { contestId: c.id, userId } },
    create: { contestId: c.id, userId, entriesCount: 1, totalAmount: a, totalWeight: w, spinsGranted: 0, spinsUsed: 0 },
    update: { entriesCount: { increment: 1 }, totalAmount: { increment: a }, totalWeight: { increment: w } },
  });
  out.joined.push(c.id);

  const rows = await tx.amigoContestPayDay.findMany({ where: { contestId: c.id, userId } });
  const p = computeProgress(c, rows, now);
  (out.progress ||= []).push({ contestId: c.id, ...p });
  if (!p.completed) return;

  if (c.contestType === "SPIN") {
    const entry = await tx.amigoContestEntry.findUnique({
      where: { contestId_userId: { contestId: c.id, userId } },
    });
    if (entry.spinsGranted === 0) {
      const spins = await spinsForContest(tx, c);
      await tx.amigoContestEntry.update({ where: { id: entry.id }, data: { spinsGranted: spins } });
      out.spinsGranted = (out.spinsGranted || 0) + spins;
    }
    return;
  }
  await awardOnComplete(tx, c, userId, a, out);
}

// ==========================================
// HOOK: RECORD A PAYMENT
// Call inside the transaction of any payment that should count:
//   const contest = await recordContestEntry(tx, { userId, amount, weight });
//   // contest.scratchCards = cards issued, contest.coupons = coupons given,
//   // contest.progress     = multi-payment progress
// ==========================================

async function recordContestEntry(tx, { userId, weight = 0, amount = 0, paidAt = new Date() }) {
  const now = paidAt;
  const w = Number(weight) || 0;
  const a = Number(amount) || 0;

  const contests = await tx.amigoContest.findMany({
    where: {
      status: "published",
      isStarted: true,
      winnerAnnounced: false,
      startDate: { lte: now },
      endDate: { gte: now },
    },
  });

  const out = { joined: [], scratchCards: [] };

  for (const c of contests) {
    // MULTIPLE: every payment feeds the daily progress
    if (c.paymentMode === "MULTIPLE") {
      if (a > 0) await recordMultiPayment(tx, c, { userId, a, w, now, out });
      continue;
    }

    // ONE_TIME: one payment of at least minAmount qualifies
    if (a < Number(c.minAmount)) continue;

    let spinsToGrant = 0;
    if (c.contestType === "SPIN") {
      const joined = await tx.amigoContestEntry.findUnique({
        where: { contestId_userId: { contestId: c.id, userId } },
        select: { id: true },
      });
      if (!joined) spinsToGrant = await spinsForContest(tx, c);
    }

    await tx.amigoContestEntry.upsert({
      where: { contestId_userId: { contestId: c.id, userId } },
      create: {
        contestId: c.id, userId, entriesCount: 1, totalAmount: a, totalWeight: w,
        spinsGranted: spinsToGrant, spinsUsed: 0,
      },
      update: {
        entriesCount: { increment: 1 },
        totalAmount: { increment: a },
        totalWeight: { increment: w },
      },
    });
    out.joined.push(c.id);
    if (spinsToGrant > 0) out.spinsGranted = (out.spinsGranted || 0) + spinsToGrant;

    await awardOnComplete(tx, c, userId, a, out);
  }

  return out;
}

// ==========================================
// HOOK: SPIN WIN
// ==========================================

async function claimContestSpinWin(tx, { contestId, userId }) {
  const now = new Date();
  const c = await tx.amigoContest.findUnique({ where: { id: contestId } });

  if (!c || !isSpinWindowOpen(c, now)) return null;

  const entry = await tx.amigoContestEntry.findUnique({
    where: { contestId_userId: { contestId, userId } },
  });
  if (!entry) return null;
  // multi-payment: the user must have completed the days first
  if (c.paymentMode === "MULTIPLE" && !(entry.spinsGranted > 0)) return null;

  const already = await tx.amigoContestWinner.findUnique({
    where: { contestId_userId: { contestId, userId } },
  });
  if (already) return null;

  const slot = await tx.amigoContest.updateMany({
    where: { id: contestId, winnersIssued: { lt: c.winnersCount } },
    data: { winnersIssued: { increment: 1 } },
  });
  if (slot.count === 0) return null;

  const winner = await tx.amigoContestWinner.create({
    data: {
      contestId,
      userId,
      rank: c.winnersIssued + 1,
      snapshot: {
        title: c.title,
        contestType: "SPIN",
        rewardType: c.rewardType,
        rewardAmount: c.rewardAmount,
        giftTitle: c.giftTitle,
      },
      status: "PENDING",
    },
  });

  const status = await payContestReward(tx, c, winner);
  return tx.amigoContestWinner.update({ where: { id: winner.id }, data: { status } });
}

// ==========================================
// APP: SHARED SHAPES
// ==========================================

function baseItem(c, now, joined, isWinner) {
  return {
    id: String(c.id),
    title: c.title,
    image: toImageUrl(c.giftImage),
    bannerImage: bannerUrl(c),
    buttonText: c.buttonText,
    contestType: c.contestType,
    state: contestState(c, now),
    startDate: c.startDate.toISOString(),
    endDate: c.endDate.toISOString(),
    announcementDate: c.announcementDate.toISOString(),
    minAmount: c.minAmount,
    paymentMode: c.paymentMode,
    isContinuous: !!c.isContinuous,
    requiredDays: c.requiredDays ?? null,
    dailyMinAmount: c.dailyMinAmount ?? null,
    winnersCount: c.winnersCount,
    spinDate: c.contestType === "SPIN" ? spinDateString(c.spinDate) : null,
    joined,
    isWinner,
  };
}

router.post("/app-contest-list", async (req, res) => {
  try {
    const userId = toId(req.body?.user_id);
    if (!userId) return appFail(res, "User ID is required");

    const now = new Date();
    const contests = await prisma.amigoContest.findMany({
      where: { status: "published" },
      orderBy: { startDate: "desc" },
      take: 50,
    });

    const ids = contests.map((c) => c.id);
    const [entries, wins] = await Promise.all([
      prisma.amigoContestEntry.findMany({
        where: { userId, contestId: { in: ids } },
        select: { contestId: true },
      }),
      prisma.amigoContestWinner.findMany({
        where: { userId, contestId: { in: ids } },
        select: { contestId: true },
      }),
    ]);
    const joinedSet = new Set(entries.map((e) => e.contestId));
    const winSet = new Set(wins.map((w) => w.contestId));

    const order = { LIVE: 0, UPCOMING: 1, ENDED: 2, RESULT_ANNOUNCED: 3 };
    const data = contests
      .map((c) => baseItem(c, now, joinedSet.has(c.id), winSet.has(c.id)))
      .sort((a, b) => order[a.state] - order[b.state]);

    return appOk(res, "Contests fetched successfully", { total: data.length, contests: data });
  } catch (err) {
    console.error("Contest list error:", err);
    return appError(res, err);
  }
});

router.post("/app-contest-detail", async (req, res) => {
  try {
    const userId = toId(req.body?.user_id);
    const contestId = toId(req.body?.contest_id);
    if (!userId) return appFail(res, "User ID is required");
    if (!contestId) return appFail(res, "Contest ID is required");

    const c = await prisma.amigoContest.findUnique({ where: { id: contestId } });
    if (!c || c.status !== "published") return appFail(res, "Contest not found");

    const [entry, win, payRows] = await Promise.all([
      prisma.amigoContestEntry.findUnique({ where: { contestId_userId: { contestId, userId } } }),
      prisma.amigoContestWinner.findUnique({ where: { contestId_userId: { contestId, userId } } }),
      c.paymentMode === "MULTIPLE"
        ? prisma.amigoContestPayDay.findMany({ where: { contestId, userId } })
        : Promise.resolve([]),
    ]);

    const now = new Date();
    const p = c.paymentMode === "MULTIPLE" && payRows.length ? computeProgress(c, payRows, now) : null;

    return appOk(res, "Contest fetched successfully", {
      ...baseItem(c, now, !!entry, !!win),
      eligibility: { minAmount: c.minAmount },
      reward: {
        type: c.rewardType,
        amount: MONEY_REWARDS.includes(c.rewardType) ? c.rewardAmount : null,
      },
      gift:
        c.rewardType === "GIFT"
          ? { title: c.giftTitle || "", content: c.giftContent || "", image: toImageUrl(c.giftImage) }
          : null,
      progress: entry ? { entries: entry.entriesCount, totalAmount: entry.totalAmount } : null,
      days: p
        ? {
            total: p.total,
            saved: p.savedDays,
            missed: p.missedDays,
            saved_today: p.savedToday,
            completed: p.completed,
            failed: p.failed,
          }
        : null,
         today: c.paymentMode === "MULTIPLE"
        ? {
            paid: `₹${(p?.todayAmount || 0).toLocaleString("en-IN")}`,
            minimum: `₹${Number(c.dailyMinAmount || 0).toLocaleString("en-IN")}`,
            remaining: `₹${Math.max(Number(c.dailyMinAmount || 0) - (p?.todayAmount || 0), 0).toLocaleString("en-IN")}`,
            done: !!p?.savedToday,
          }
        : null,
      spins: entry
        ? { granted: entry.spinsGranted, used: entry.spinsUsed, left: Math.max(entry.spinsGranted - entry.spinsUsed, 0) }
        : null,
    });
  } catch (err) {
    console.error("Contest detail error:", err);
    return appError(res, err);
  }
});

router.post("/app-contest-winners", async (req, res) => {
  try {
    const contestId = toId(req.body?.contest_id);
    if (!contestId) return appFail(res, "Contest ID is required");

    const c = await prisma.amigoContest.findUnique({ where: { id: contestId } });
    if (!c || c.status !== "published") return appFail(res, "Contest not found");
    if (!c.winnerAnnounced) return appFail(res, "Winners are not announced yet");

    const rows = await prisma.amigoContestWinner.findMany({
      where: { contestId },
      orderBy: [{ rank: "asc" }, { id: "asc" }],
    });
    const users = await loadUsers(rows.map((r) => r.userId));

    return appOk(res, "Winners fetched successfully", {
      contestId: String(c.id),
      title: c.title,
      rewardType: c.rewardType,
      rewardAmount: MONEY_REWARDS.includes(c.rewardType) ? c.rewardAmount : null,
      gift: c.rewardType === "GIFT" ? { title: c.giftTitle || "", image: toImageUrl(c.giftImage) } : null,
      winners: rows.map((r, i) => ({
        rank: r.rank ?? i + 1,
        name: maskName(users.get(r.userId)),
      })),
    });
  } catch (err) {
    console.error("Contest winners error:", err);
    return appError(res, err);
  }
});

// ------------------------------------------------------------
// APP: BANNER
// ------------------------------------------------------------

const DISPLAY_TZ = process.env.CONTEST_DISPLAY_TZ || "Asia/Kolkata";

function dateParts(value) {
  const d = new Date(value);
  const fmt = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: DISPLAY_TZ, ...opts }).format(d);
  return {
    day: fmt({ day: "2-digit" }),
    month: fmt({ month: "short" }).toUpperCase(),
    year: fmt({ year: "numeric" }),
    iso: d.toISOString(),
  };
}

function getContestState(start, end, announce, now) {
  if (now < start) return "UPCOMING";
  if (now <= end) return "LIVE";
  if (now < announce) return "ENDED";
  return "RESULT_ANNOUNCED";
}

router.post("/app-contest-banner", async (req, res) => {
  try {
    const userId = toId(req.body?.user_id);
    const now = new Date();

    const c = await prisma.amigoContest.findFirst({
      where: { status: "published", endDate: { gt: now } },
      orderBy: { startDate: "asc" },
    });
    if (!c) return appFail(res, "No upcoming contest found");

    const contestId = c.id;
    const start = new Date(c.startDate);
    const end = new Date(c.endDate);
    const announce = new Date(c.announcementDate);
    const state = getContestState(start, end, announce, now);

    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    let offerLabel;
    if (state === "UPCOMING") {
      offerLabel = `Offer starts in ${plural(Math.max(Math.ceil((start - now) / DAY_MS), 1), "day")}`;
    } else if (state === "LIVE") {
      const days = Math.ceil((end - now) / DAY_MS);
      offerLabel = days <= 1 ? "Offer ends today" : `Offer ends in ${plural(days, "day")}`;
    } else if (state === "ENDED") {
      offerLabel = "Offer ended";
    } else {
      offerLabel = "Result announced";
    }

    let joined = false;
    let isWinner = false;
    if (userId) {
      const [entry, win] = await Promise.all([
        prisma.amigoContestEntry.findUnique({ where: { contestId_userId: { contestId, userId } } }),
        prisma.amigoContestWinner.findUnique({ where: { contestId_userId: { contestId, userId } } }),
      ]);
      joined = !!entry;
      isWinner = !!win;
    }

    const button = {
      text: c.buttonText,
      enabled: state === "LIVE",
      action: state === "RESULT_ANNOUNCED" ? "view_winners" : "join",
    };

    return appOk(res, "Contest banner fetched successfully", {
      id: String(c.id),
      title: c.title,
      image: toImageUrl(c.giftImage),
      banner_image: bannerUrl(c),
      contest_type: c.contestType,
      payment_mode: c.paymentMode,
      navigation: c.navigation || null,
      state,
      offer_label: offerLabel,
      min_amount: c.minAmount,
      joined,
      is_winner: isWinner,
      button,
      dates: {
        start: { label: "START", ...dateParts(start) },
        end: { label: "END", ...dateParts(end) },
        announcement: { label: "ANNOUNCEMENT", sub_label: "Result Date", ...dateParts(announce) },
      },
    });
  } catch (err) {
    console.error("Contest banner error:", err);
    return appError(res, err);
  }
});

module.exports = router;
module.exports.recordContestEntry = recordContestEntry;
module.exports.claimContestSpinWin = claimContestSpinWin;
module.exports.payContestReward = payContestReward;
module.exports.isSpinWindowOpen = isSpinWindowOpen;
module.exports.spinDateString = spinDateString;
module.exports.dayString = dayString;
module.exports.computeProgress = computeProgress;
module.exports.loadContestProgress = loadContestProgress;