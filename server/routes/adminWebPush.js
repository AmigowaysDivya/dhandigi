"use strict";
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });

const webpush = require("web-push");
const crypto = require("crypto");
const prisma = require("../prisma");
const express = require("express");

// ── 1. EDIT: your real admin auth middleware ───────────────────
// Copy the import from any existing admin-only route file.
const { requireAdminAuth } = require("../middleware/adminAuth");

// ── 2. EDIT: the file that holds the web push sender ───────────
// (the file with saveSubscription / sendAdminWebPush)
const {
  PUBLIC_KEY,
  isConfigured,
  saveSubscription,
  removeSubscription,
  sendAdminWebPush,
} = require("../utils/adminWebPush");

const router = express.Router();

router.get("/admin-webpush-public-key", requireAdminAuth, (req, res) => {
  if (!isConfigured()) {
    return res
      .status(503)
      .json({ success: false, message: "Web push not configured on server." });
  }
  res.json({ success: true, publicKey: PUBLIC_KEY });
});

router.post("/admin-webpush-subscribe", requireAdminAuth, async (req, res) => {
  try {
    await saveSubscription({
      subscription: req.body?.subscription,
      adminId: req.user?.id ?? null,
      userAgent: req.headers["user-agent"],
    });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.post("/admin-webpush-unsubscribe", requireAdminAuth, async (req, res) => {
  try {
    await removeSubscription(req.body?.endpoint);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

router.post("/admin-webpush-test", requireAdminAuth, async (req, res) => {
  try {
    const r = await sendAdminWebPush({
      title: "Test notification",
      body: "Admin web push is working.",
      tag: "webpush-test",
      data: { kind: "test" },
    });

    // The hook reads result.success and result.message
    res.json({
      success: true,
      result: {
        success: r.sent > 0,
        message:
          r.skipped === "no_subscribers"
            ? "No subscribed browsers. Click Enable first."
            : r.skipped === "not_configured"
              ? "VAPID keys missing on the server."
              : r.error || (r.sent > 0 ? "Sent" : "Not delivered"),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Add this route temporarily to check
router.get("/admin-webpush-debug", requireAdminAuth, (req, res) => {
  res.json({
    ready: isConfigured(),
    hasPublicKey: !!process.env.VAPID_PUBLIC_KEY,
    hasPrivateKey: !!process.env.VAPID_PRIVATE_KEY,
    hasSubject: !!process.env.VAPID_SUBJECT,
  });
});


router.get("/admin-webpush-history", requireAdminAuth, async (req, res) => {
  try {
    const rows = await prisma.amigoWebPushNotificationLog.findMany({
      where: { applicationType: "digigold_admin_panel" },
      orderBy: { id: "desc" },
      take: 100,
    });

    const list = rows.map((r) => {
      let p = {};
      try { p = JSON.parse(r.notificationContent || "{}"); } catch {}
      return {
        id: r.id,
        type: r.notificationType,
        title: p.title || "",
        body: p.body || "",
        status: r.notificationStatus,
        createdAt: r.createdAt,
      };
    });

    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;