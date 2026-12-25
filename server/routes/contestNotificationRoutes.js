const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { sendNotification, getTemplate, renderTemplate, getTemplateVariableMapping } = require("../utils/otpService2");
const { payContestReward } = require("./contestRoutes"); // contest.js must export payContestReward
const fs = require("fs");
const { uploadFile, getImageUrl } = require("../middleware/upload"); // use the real path to upload.js
const notifImageUpload = uploadFile("contest-notif", "image", { unique: true });

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const NOTIF_TYPES = [
  "BEFORE_START",
  "ON_START",
  "ONGOING",
  "AFTER_START_PENDING_SPIN",
  "WINNER_ANNOUNCED",
  "CUSTOM_CONTENT",
];

const TARGETS = ["ALL_USERS", "ALL_ENTERED", "PENDING_SPIN", "WINNER", "CUSTOM_USERS"];

const DEFAULT_TARGET = {
  BEFORE_START: "ALL_USERS",
  ON_START: "ALL_USERS",
  ONGOING: "ALL_ENTERED",
  AFTER_START_PENDING_SPIN: "PENDING_SPIN",
  WINNER_ANNOUNCED: "WINNER",
  CUSTOM_CONTENT: "ALL_USERS",
};

const USER_SELECT = { id: true, fullName: true, phoneNumber: true, email: true };

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function toId(v) {
  const n = parseInt(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function fail(res, code, message) {
  return res.status(code).json({ success: false, message });
}

// "2026-11-01T10:00" (no zone) is treated as IST, so the server timezone never matters
function parseSchedule(v) {
  if (!v) return null;
  let s = String(v).trim().replace(" ", "T");
  if (!/([zZ]|[+-]\d{2}:?\d{2})$/.test(s)) {
    if (s.length === 16) s += ":00";
    s += "+05:30";
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

const fmtIST = (d) =>
  d
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(d))
    : "";

// A notification time must make sense for its type
function checkWindow(type, when, c) {
  if (type === "BEFORE_START" && when >= c.startDate)
    return "BEFORE_START time must be before the contest start";
  if (type === "ON_START" && when < c.startDate)
    return "ON_START time cannot be before the contest start";
  if (
    (type === "ONGOING" || type === "AFTER_START_PENDING_SPIN") &&
    (when < c.startDate || when > c.endDate)
  )
    return `${type} time must be between the contest start and end`;
  return null;
}

// ─────────────────────────────────────────────
// AUDIENCE
// ─────────────────────────────────────────────

// Entered users who have NOT spun yet. Re-calculated every time it is called,
// so a 1 PM run only sees people still pending at 1 PM.
async function getPendingSpinUserIds(prisma, contest) {
  const entries = await prisma.amigoContestEntry.findMany({
    where: { contestId: contest.id },
    select: { userId: true },
  });
  const enteredIds = entries.map((e) => e.userId);
  if (!enteredIds.length) return [];

  const winners = await prisma.amigoContestWinner.findMany({
    where: { contestId: contest.id },
    select: { userId: true },
  });
  const won = new Set(winners.map((w) => w.userId));

  // The wheel this contest spins on (found through its spin slot)
  let wheelId = null;
  if (contest.spinSlotId) {
    const slot = await prisma.amigoSpinSlot.findUnique({
      where: { id: contest.spinSlotId },
      select: { wheelId: true },
    });
    wheelId = slot?.wheelId ?? null;
  }

  const spun = await prisma.amigoSpinResult.findMany({
    where: {
      userId: { in: enteredIds },
      ...(wheelId ? { wheelId } : {}),
      createdAt: { gte: contest.startDate },
    },
    select: { userId: true },
    distinct: ["userId"],
  });
  const spunIds = new Set(spun.map((s) => s.userId));

  return enteredIds.filter((id) => !spunIds.has(id) && !won.has(id));
}

async function resolveTargetUsers(prisma, contest, target, customIds = []) {
  if (target === "CUSTOM_USERS") {
    const ids = (Array.isArray(customIds) ? customIds : [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return [];
    return prisma.amigoUsers.findMany({ where: { id: { in: ids } }, select: USER_SELECT });
  }
  if (target === "ALL_USERS") {
    return prisma.amigoUsers.findMany({ select: USER_SELECT });
  }

  let ids = [];
  if (target === "WINNER") {
    ids = (
      await prisma.amigoContestWinner.findMany({
        where: { contestId: contest.id },
        select: { userId: true },
      })
    ).map((w) => w.userId);
  } else if (target === "PENDING_SPIN") {
    ids = await getPendingSpinUserIds(prisma, contest);
  } else {
    ids = (
      await prisma.amigoContestEntry.findMany({
        where: { contestId: contest.id },
        select: { userId: true },
      })
    ).map((e) => e.userId);
  }

  if (!ids.length) return [];
  return prisma.amigoUsers.findMany({ where: { id: { in: ids } }, select: USER_SELECT });
}

// ─────────────────────────────────────────────
// FIRE ONE NOTIFICATION ROW
// Used by the cron and by the manual "Send now" route
// ─────────────────────────────────────────────
const PURPOSE_BY_TYPE = {
  BEFORE_START: "contest_before_start",
  ON_START: "contest_on_start",
  ONGOING: "contest_ongoing",
  AFTER_START_PENDING_SPIN: "contest_pending_spin",
  WINNER_ANNOUNCED: "contest_winner_announced",
  CUSTOM_CONTENT: "contest_notification",
};

const purposeFor = (type, withImage) => {
  const base = PURPOSE_BY_TYPE[type] || "contest_notification";
  return withImage ? `${base}_img` : base;
};

// WhatsApp header images must be JPG/PNG (max 5 MB)
async function loadImage(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const mimetype = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/jpeg", "image/png"].includes(mimetype))
    throw new Error(`WhatsApp needs JPG or PNG, got ${mimetype || "unknown"}`);
  const buffer = Buffer.from(await r.arrayBuffer());
  if (buffer.length > 5 * 1024 * 1024) throw new Error("Image is larger than 5 MB");
  return { buffer, originalname: url.split("/").pop().split("?")[0] || "image", mimetype };
}

  // UPLOAD IMAGE  multipart field "image"  ->  { success, url }
  router.post("/contest-notification-upload-image", requireAdminAuth, (req, res) => {
    notifImageUpload.single("image")(req, res, (err) => {
      if (err)
        return fail(res, 400, err.code === "LIMIT_FILE_SIZE" ? "Image is too large" : err.message);
      if (!req.file) return fail(res, 400, "image file is required");

      if (!["image/jpeg", "image/png"].includes(req.file.mimetype) || req.file.size > 5 * 1024 * 1024) {
        fs.unlink(req.file.path, () => {});
        return fail(res, 400, "Use a JPG or PNG under 5 MB");
      }

      res.json({ success: true, url: getImageUrl(req.file.filename, "contest-notif") });
    });
  });
 router.post("/contest-user-search", requireAdminAuth, async (req, res) => {
    try {
      const search = String(req.body.search || "").trim();
      if (search.length < 2) return res.json({ success: true, data: [] });
      const limit = Math.min(Math.max(parseInt(req.body.limit) || 20, 1), 50);

      const users = await prisma.amigoUsers.findMany({
        where: {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { phoneNumber: { contains: search } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        },
        select: USER_SELECT,
        take: limit,
      });
      res.json({
        success: true,
        data: users.map((u) => ({
          id: u.id,
          name: u.fullName || "",
          mobile: u.phoneNumber || "",
        })),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

async function fireNotification(prisma, notif) {
  // Atomic claim: two runs can never send the same row twice
  const claim = await prisma.amigoContestNotification.updateMany({
    where: { id: notif.id, status: "PENDING" },
    data: { status: "SENDING" },
  });
  if (claim.count === 0) return { skipped: true, reason: "already sent or running" };

  const finish = (data) =>
    prisma.amigoContestNotification.update({ where: { id: notif.id }, data });

  try {
    const contest = await prisma.amigoContest.findUnique({ where: { id: notif.contestId } });
    if (!contest) {
      await finish({ status: "FAILED", errorLog: "Contest not found" });
      return { skipped: true, reason: "contest not found" };
    }

    const now = new Date();

    // The winner message waits until the result is announced
    if (notif.type === "WINNER_ANNOUNCED" && !contest.winnerAnnounced) {
      await finish({ status: "PENDING" });
      return { skipped: true, reason: "winners not announced yet" };
    }


    // Audience is calculated NOW
const users = await resolveTargetUsers(prisma, contest, notif.target, notif.customUserIds);
    if (!users.length) {
      await finish({ status: "SENT", sentAt: now, sentCount: 0, errorLog: null });
      return { sent: 0, failed: 0 };
    }

    const ch = notif.channels || {};
    const channelList = [
      ch.sms && "sms",
      ch.whatsapp && "whatsapp",
      ch.email && "email",
      ch.push && "mobilePush",
    ].filter(Boolean);

    const customTitle =
      notif.type === "CUSTOM_CONTENT" ? String(notif.title || "").trim() : "";
    const whatsappTemplateName =
      notif.type === "CUSTOM_CONTENT" ? String(notif.whatsappTemplateName || "").trim() : "";
    const customMessage =
      notif.type === "CUSTOM_CONTENT" ? String(notif.message || "").trim() : "";
    const values = {
  CONTEST_TITLE: contest.title,
  MIN_AMOUNT: String(contest.minAmount),
  MESSAGE: customMessage || contest.title,
  START_DATE: fmtIST(contest.startDate),
  END_DATE: fmtIST(contest.endDate),
  ANNOUNCEMENT_DATE: fmtIST(contest.announcementDate) || fmtIST(contest.endDate),
};

const withImage = !!notif.withImage && !!notif.imageUrl;
const purpose = purposeFor(notif.type, withImage);
if (withImage) values.IMAGE_URL = notif.imageUrl;

// Download once per run, not once per user
let headerImage = null;
if (withImage && ch.whatsapp) {
  try {
    headerImage = await loadImage(notif.imageUrl);
  } catch (e) {
    await finish({ status: "FAILED", errorLog: `Image problem: ${e.message}` });
    return { skipped: true, reason: "image failed" };
  }
}

    const errors = [];
    let sent = 0;
    const BATCH = 10;

  for (let i = 0; i < users.length; i += BATCH) {
  await Promise.all(
    users.slice(i, i + BATCH).map(async (u) => {
      try {
       
       const userValues = {
  CONTEST_TITLE: values.CONTEST_TITLE,
  contest_title: values.CONTEST_TITLE,
  MIN_AMOUNT: values.MIN_AMOUNT,
  min_amount: values.MIN_AMOUNT,
  END_DATE: values.END_DATE,
  end_date: values.END_DATE,
  START_DATE: values.START_DATE,
  start_date: values.START_DATE,
  ANNOUNCEMENT_DATE: values.ANNOUNCEMENT_DATE,
  announcement_date: values.ANNOUNCEMENT_DATE,
  MESSAGE: values.MESSAGE,
  message: values.MESSAGE,
  CUSTOM_MESSAGE: values.MESSAGE,
  custom_message: values.MESSAGE,
  NAME: u.fullName || "",
  name: u.fullName || "",
};
        let userSent = false;
        const userErrors = [];

        // Push — use message_type "push" directly, bypasses getAllowedChannels
if (ch.push) {
  // Resolve title and body from the template if one exists,
  // otherwise fall back to contest details so push always fires.
  let pushTitle = null;
  let pushBody = null;
  try {
    const pushTpl =
      await getTemplate(purpose, "MOBILE_PUSH").catch(() => null) ||
      await getTemplate(purpose, "PUSH").catch(() => null);
    if (pushTpl) {
      const mapping = getTemplateVariableMapping(pushTpl, purpose);  // ← now works
      pushTitle = renderTemplate(pushTpl.subject, userValues, mapping);
      pushBody  = renderTemplate(pushTpl.message, userValues, mapping).replace(/\\n/g, "\n");
    }
  } catch (_) {}

  // Manual fallback when no push template is configured
  if (!pushTitle) {
    pushTitle = values.CONTEST_TITLE || "Contest Update";
    pushBody  = values.MESSAGE || pushTitle;
  }
  if (customTitle) {
    pushTitle = renderTemplate(customTitle, userValues);
  }
  if (customMessage) {
    pushBody = renderTemplate(customMessage, userValues).replace(/\\n/g, "\n");
  }

  const pushResult = await sendNotification({
    message_type: "push",
    purpose,
    userId: u.id,
    values: userValues,
    imageUrl: withImage ? notif.imageUrl : null,
    source: "contest_notification",
    manualTitle: pushTitle,   // ← ADD
    manualBody:  pushBody,    // ← ADD
  });
  if (pushResult?.success) userSent = true;
  else userErrors.push(`push: ${pushResult?.message || "failed"}`);
}

        // WhatsApp
if (ch.whatsapp && u.phoneNumber) {
  const waResult = await sendNotification({
    message_type: "template",
    purpose,
    userId: u.id,
    mobileNumber: u.phoneNumber,
    channels: ["whatsapp"],
    values: userValues,
    source: "contest_notification",
    headerImage: headerImage, // ← use pre-downloaded image
    whatsappTemplateName,
  });
  if (waResult?.success) userSent = true;
  else userErrors.push(`whatsapp: ${(waResult?.deliveryErrors || []).map(e => e.error).join("; ") || "failed"}`);
}

        // SMS
        if (ch.sms && u.phoneNumber) {
          const smsResult = await sendNotification({
            message_type: "template",
            purpose,
            userId: u.id,
            mobileNumber: u.phoneNumber,
            channels: ["sms"],
            values: userValues,
            customMessage,
            source: "contest_notification",
          });
          if (smsResult?.success) userSent = true;
          else userErrors.push(`sms: ${(smsResult?.deliveryErrors || []).map(e => e.error).join("; ") || "failed"}`);
        }

        // Email
        if (ch.email && u.email) {
          const emailResult = await sendNotification({
            message_type: "template",
            purpose,
            userId: u.id,
            email: u.email,
            channels: ["email"],
            values: userValues,
            customMessage,
            customTitle,
            source: "contest_notification",
          });
          if (emailResult?.success) userSent = true;
          else userErrors.push(`email: ${(emailResult?.deliveryErrors || []).map(e => e.error).join("; ") || "failed"}`);
        }

      if (userSent) sent++;
if (userErrors.length)
  errors.push(`user ${u.id}: ${userErrors.join(" | ")}`);
else if (!userSent)
  errors.push(`user ${u.id}: all channels failed`);

      } catch (err) {
        errors.push(`user ${u.id}: ${err.message}`);
      }
    })
  );
}

    await finish({
      status: sent === 0 ? "FAILED" : "SENT",
      sentAt: new Date(),
      sentCount: sent,
      errorLog: errors.length ? errors.slice(0, 20).join("\n") : null,
    });
    return { sent, failed: errors.length };
  } catch (err) {
    await finish({ status: "FAILED", errorLog: err.message }).catch(() => {});
    throw err;
  }
}

// ─────────────────────────────────────────────
// CRON ENTRY POINT (runs every minute)
// ─────────────────────────────────────────────


let cronRunning = false;

async function fireContestNotificationsDue(prisma) {
  console.log("[ContestNotif] cron tick at", new Date().toISOString());
  if (cronRunning) return { skipped: true, message: "Previous run still going" };
  cronRunning = true;

  try {
    const due = await prisma.amigoContestNotification.findMany({
      where: { status: "PENDING", scheduledAt: { lte: new Date() } },
      orderBy: { scheduledAt: "asc" },
      take: 50,
    });
    console.log("[ContestNotif] due rows:", due.length, due.map(d => ({ id: d.id, scheduledAt: d.scheduledAt })));
  } catch (e) {}

  try {
    // Rows stuck in SENDING (server restarted mid-send) -> FAILED
    await prisma.amigoContestNotification.updateMany({
      where: {
        status: "SENDING",
        updatedAt: { lt: new Date(Date.now() - 30 * 60 * 1000) },
      },
      data: {
        status: "FAILED",
        errorLog: "Interrupted (server restart or timeout)",
      },
    });

    const due = await prisma.amigoContestNotification.findMany({
      where: { status: "PENDING", scheduledAt: { lte: new Date() } },
      orderBy: { scheduledAt: "asc" },
      take: 50,
    });

    let fired = 0;
    let failed = 0;
    for (const notif of due) {
      try {
        const r = await fireNotification(prisma, notif);
        if (r.skipped) continue;
        fired++;
        if (r.failed > 0) failed++;
      } catch (err) {
        console.error(`[ContestNotif] id=${notif.id} error:`, err.message);
      }
    }
    return fired ? { fired, failed } : { skipped: true, message: "Nothing due" };
  } finally {
    cronRunning = false;
  }
}

// ─────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────

function addContestNotificationRoutes(router, prisma, requireAdminAuth) {
  // LIST  body: { contest_id }
  router.post("/contest-notification-list", requireAdminAuth, async (req, res) => {
    try {
      const contestId = toId(req.body.contest_id);
      if (!contestId) return fail(res, 400, "contest_id is required");

      const rows = await prisma.amigoContestNotification.findMany({
        where: { contestId },
        orderBy: { scheduledAt: "asc" },
      });
      res.json({ success: true, data: rows });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // SAVE  create (many times at once) or update (single time)
  // body: { id?, contest_id, type, scheduled_times: [...] | scheduled_at, channels, target?, message? }
  router.post("/contest-notification-save", requireAdminAuth, async (req, res) => {
    try {
      const { id, contest_id, type, scheduled_at, scheduled_times, channels = {}, target, title, whatsapp_template_name, message } =
        req.body;

      const contestId = toId(contest_id);
      if (!contestId) return fail(res, 400, "contest_id is required");

      const typeU = String(type || "").toUpperCase();
      if (!NOTIF_TYPES.includes(typeU))
        return fail(res, 400, `type must be one of: ${NOTIF_TYPES.join(", ")}`);
      const customMessage = String(message || "").trim();
      if (typeU === "CUSTOM_CONTENT" && !customMessage)
        return fail(res, 400, "message is required for CUSTOM_CONTENT");

      const targetU = String(target || DEFAULT_TARGET[typeU]).toUpperCase();
      if (!TARGETS.includes(targetU))
        return fail(res, 400, `target must be one of: ${TARGETS.join(", ")}`);

      const chans = {
        sms: !!channels.sms,
        whatsapp: !!channels.whatsapp,
        email: !!channels.email,
        push: !!channels.push,
      };
      if (!Object.values(chans).some(Boolean)) return fail(res, 400, "Select at least one channel");
      const customTitle = String(title || "").trim();
      const customWhatsappTemplateName = String(whatsapp_template_name || "").trim();
      if (typeU === "CUSTOM_CONTENT" && (chans.push || chans.email) && !customTitle)
        return fail(res, 400, "title is required for custom push or email notifications");
      if (typeU === "CUSTOM_CONTENT" && customTitle.length > 255)
        return fail(res, 400, "title must be 255 characters or fewer");
      if (typeU === "CUSTOM_CONTENT" && chans.whatsapp && !customWhatsappTemplateName)
        return fail(res, 400, "whatsapp_template_name is required for WhatsApp");
      if (typeU === "CUSTOM_CONTENT" && customWhatsappTemplateName.length > 255)
        return fail(res, 400, "whatsapp_template_name must be 255 characters or fewer");

      if (req.body.with_image === undefined)
  return fail(res, 400, "Choose with_image: true (image) or false (content only)");
const withImage = req.body.with_image === true || req.body.with_image === "true";
const imageUrl = withImage ? String(req.body.image_url || "").trim() : null;
if (withImage && !chans.push && !chans.whatsapp)
  return fail(res, 400, "Images are supported only for Push or WhatsApp");
if (withImage && !/^https:\/\/\S+$/i.test(imageUrl))
  return fail(res, 400, "image_url (public https link) is required when with_image is true");

const customUserIds =
  targetU === "CUSTOM_USERS"
    ? [...new Set((Array.isArray(req.body.custom_user_ids) ? req.body.custom_user_ids : [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0))]
    : null;
if (targetU === "CUSTOM_USERS" && !customUserIds.length)
  return fail(res, 400, "Select at least one user for Specific users");

      const contest = await prisma.amigoContest.findUnique({ where: { id: contestId } });
      if (!contest) return fail(res, 404, "Contest not found");
      if (typeU === "AFTER_START_PENDING_SPIN" && contest.contestType !== "SPIN")
        return fail(res, 400, "Pending-spin reminders only apply to SPIN contests");

      const notifId = toId(id);
      const rawTimes = notifId
        ? [scheduled_at]
        : Array.isArray(scheduled_times) && scheduled_times.length
          ? scheduled_times
          : [scheduled_at];

      const times = [];
      for (const raw of rawTimes) {
        const when = parseSchedule(raw);
        if (!when) return fail(res, 400, `Invalid date/time: ${raw}`);
        const problem = checkWindow(typeU, when, contest);
        if (problem) return fail(res, 400, `${problem} (${raw})`);
        times.push(when);
      }

      const base = {
        contestId,
        type: typeU,
        channels: chans,
         target: targetU,
  title: typeU === "CUSTOM_CONTENT" && (chans.push || chans.email) ? customTitle : null,
  whatsappTemplateName: typeU === "CUSTOM_CONTENT" && chans.whatsapp ? customWhatsappTemplateName : null,
  message: typeU === "CUSTOM_CONTENT" ? customMessage : null,
  withImage,
  imageUrl,
  customUserIds,
        status: "PENDING",
        sentAt: null,
        sentCount: 0,
        errorLog: null,
      };

      if (notifId) {
        const row = await prisma.amigoContestNotification.update({
          where: { id: notifId },
          data: { ...base, scheduledAt: times[0] },
        });
        return res.json({ success: true, message: "Updated", data: [row] });
      }

      const created = [];
      const skipped = [];
      for (const when of times) {
        const dup = await prisma.amigoContestNotification.findFirst({
          where: { contestId, type: typeU, target: targetU, scheduledAt: when },
        });
        if (dup) {
          skipped.push(when);
          continue;
        }
        created.push(
          await prisma.amigoContestNotification.create({ data: { ...base, scheduledAt: when } })
        );
      }

      res.json({
        success: true,
        message: `${created.length} scheduled${
          skipped.length ? `, ${skipped.length} duplicate(s) skipped` : ""
        }`,
        data: created,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // DELETE  body: { id }
  router.post("/contest-notification-delete", requireAdminAuth, async (req, res) => {
    try {
      const id = toId(req.body.id);
      if (!id) return fail(res, 400, "id is required");

      const row = await prisma.amigoContestNotification.findUnique({ where: { id } });
      if (!row) return fail(res, 404, "Not found");
      if (row.status === "SENDING") return fail(res, 400, "This notification is sending right now");

      await prisma.amigoContestNotification.delete({ where: { id } });
      res.json({ success: true, message: "Deleted" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // MANUAL SEND NOW  body: { id }
  router.post("/contest-notification-run", requireAdminAuth, async (req, res) => {
    try {
      const id = toId(req.body.id);
      if (!id) return fail(res, 400, "id is required");

      const notif = await prisma.amigoContestNotification.findUnique({ where: { id } });
      if (!notif) return fail(res, 404, "Not found");
      if (notif.status === "SENDING") return fail(res, 400, "This notification is sending right now");

      // reset so it can be sent again even if it was already SENT or FAILED
      await prisma.amigoContestNotification.update({
        where: { id },
        data: { status: "PENDING", sentAt: null, sentCount: 0, errorLog: null },
      });

      const result = await fireNotification(prisma, { ...notif, status: "PENDING" });
      res.json({ success: true, ...result });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // USER LIST FOR THE WINNER PICKER
  // body: { contest_id, filter: "ALL" | "PENDING_SPIN" | "WINNERS", search?, page?, limit? }
  router.post("/contest-eligible-users", requireAdminAuth, async (req, res) => {
    try {
      const contestId = toId(req.body.contest_id);
      if (!contestId) return fail(res, 400, "contest_id is required");

      const filter = String(req.body.filter || "ALL").toUpperCase();
      const search = String(req.body.search || "").trim();
      const page = Math.max(parseInt(req.body.page) || 1, 1);
      const limit = Math.min(Math.max(parseInt(req.body.limit) || 50, 1), 200);

      const contest = await prisma.amigoContest.findUnique({ where: { id: contestId } });
      if (!contest) return fail(res, 404, "Contest not found");

      const [entries, winners] = await Promise.all([
        prisma.amigoContestEntry.findMany({
          where: { contestId },
          select: { userId: true, totalAmount: true, entriesCount: true },
          orderBy: [{ totalAmount: "desc" }, { createdAt: "asc" }],
        }),
        prisma.amigoContestWinner.findMany({ where: { contestId }, select: { userId: true } }),
      ]);

      const winSet = new Set(winners.map((w) => w.userId));
      const pendingSet = new Set(
        contest.contestType === "SPIN" ? await getPendingSpinUserIds(prisma, contest) : []
      );

      let rows = entries.filter((e) =>
        filter === "WINNERS"
          ? winSet.has(e.userId)
          : filter === "PENDING_SPIN"
            ? pendingSet.has(e.userId)
            : true
      );

      const users = rows.length
        ? await prisma.amigoUsers.findMany({
            where: {
              id: { in: rows.map((r) => r.userId) },
              ...(search
                ? {
                    OR: [
                      { fullName: { contains: search, mode: "insensitive" } },
                      { phoneNumber: { contains: search } },
                    ],
                  }
                : {}),
            },
            select: USER_SELECT,
          })
        : [];
      const userMap = new Map(users.map((u) => [u.id, u]));
      rows = rows.filter((r) => userMap.has(r.userId));

      const total = rows.length;
      const data = rows.slice((page - 1) * limit, page * limit).map((r) => ({
        userId: r.userId,
        name: userMap.get(r.userId).fullName || "",
        mobile: userMap.get(r.userId).phoneNumber || "",
        totalAmount: r.totalAmount,
        entries: r.entriesCount,
        pendingSpin: pendingSet.has(r.userId),
        isWinner: winSet.has(r.userId),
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

  // MANUAL WINNER SELECTION
  // body: { contest_id, user_ids: [1, 2, 3], announce_now?: true }
  router.post("/contest-select-winners", requireAdminAuth, async (req, res) => {
    try {
      const contestId = toId(req.body.contest_id);
      if (!contestId) return fail(res, 400, "contest_id is required");

      const userIds = (Array.isArray(req.body.user_ids) ? req.body.user_ids : [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
      if (userIds.length === 0) return fail(res, 400, "user_ids must be a non-empty array");

      const contest = await prisma.amigoContest.findUnique({ where: { id: contestId } });
      if (!contest) return fail(res, 404, "Contest not found");
      if (contest.winnerAnnounced) return fail(res, 400, "Winners are already announced");

      const results = [];
      const errors = [];

      for (const userId of userIds) {
        try {
          const result = await prisma.$transaction(
            async (tx) => {
              const entry = await tx.amigoContestEntry.findUnique({
                where: { contestId_userId: { contestId, userId } },
              });
              if (!entry) return { skipped: true, reason: "no entry" };

              const already = await tx.amigoContestWinner.findUnique({
                where: { contestId_userId: { contestId, userId } },
              });
              if (already) return { skipped: true, reason: "already a winner" };

              // Claim a winner slot
              const slot = await tx.amigoContest.updateMany({
                where: { id: contestId, winnersIssued: { lt: contest.winnersCount } },
                data: { winnersIssued: { increment: 1 } },
              });
              if (slot.count === 0) return { skipped: true, reason: "no winner slots left" };

              const fresh = await tx.amigoContest.findUnique({ where: { id: contestId } });

              const winner = await tx.amigoContestWinner.create({
                data: {
                  contestId,
                  userId,
                  rank: fresh.winnersIssued,
                  snapshot: {
                    title: contest.title,
                    contestType: contest.contestType,
                    rewardType: contest.rewardType,
                    rewardAmount: contest.rewardAmount,
                    giftTitle: contest.giftTitle,
                    selectedByAdmin: true,
                  },
                  status: "PENDING",
                },
              });

              // Pay the reward (wallet now, or mark the gift)
              const status = await payContestReward(tx, contest, winner);
              const updated = await tx.amigoContestWinner.update({
                where: { id: winner.id },
                data: { status },
              });
              return { winner: updated };
            },
            { timeout: 20000 }
          );

          if (result.skipped) errors.push({ userId, reason: result.reason });
          else results.push({ userId, winnerId: result.winner.id, status: result.winner.status });
        } catch (err) {
          errors.push({ userId, reason: err.message });
        }
      }

      // Optionally announce right away (only after the contest has ended)
      let announced = false;
      let announceNote = null;
      if (req.body.announce_now && results.length > 0) {
        if (new Date() <= contest.endDate) {
          announceNote = "Winners saved, but not announced: the contest has not ended yet";
        } else {
          const flag = await prisma.amigoContest.updateMany({
            where: { id: contestId, winnerAnnounced: false },
            data: { winnerAnnounced: true },
          });
          announced = flag.count > 0;
        }
      }

      res.json({
        success: results.length > 0,
        message: `${results.length} winner(s) selected, ${errors.length} skipped${
          announced ? ", result announced" : ""
        }`,
        data: { winners: results, skipped: errors, announced, announceNote },
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false, message: err.message });
    }
  });
}

addContestNotificationRoutes(router, prisma, requireAdminAuth);

module.exports = router;
module.exports.addContestNotificationRoutes = addContestNotificationRoutes;
module.exports.fireContestNotificationsDue = fireContestNotificationsDue;