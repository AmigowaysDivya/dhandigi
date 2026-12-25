"use strict";

const webpush = require("web-push");
const crypto = require("crypto");
const prisma = require("../prisma");

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
const SUBJECT = process.env.VAPID_SUBJECT || "mailto:admin@dhandigigold.com";

let ready = false;
if (PUBLIC_KEY && PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
    ready = true;
  } catch (e) {
    console.error("[admin-webpush] invalid VAPID config:", e.message);
  }
} else {
  console.warn("[admin-webpush] VAPID keys missing - web push disabled.");
}

// Page opened when the admin clicks the notification. Edit these paths to
// match your admin panel routes.
// Add to LINKS object
// Update LINKS
const LINKS = {
  SAVE:            "/digigold-saveorder",
  SIP_JOIN:        "/digigold-siporder",
  SIP_INSTALLMENT: "/digigold-siporder",
  SELL:            "/digigold-sellorder",
  BUY:             "/digigold-buyorder",
  CHIT_JOIN:       "/chit-list",
  KYC_UPDATED:     "/kyc-verify",
  KYC_FORCE_VERIFY: "/kyc-verify", 
  test:            "/",
};

// Update notifyAdminKycEvent
// ── Add this new function at the bottom, before module.exports ───
function notifyAdminKycEvent(d = {}) {
  try {
    const name = d.customerName || "Customer";
    const kycType = String(d.kycType || "KYC").toUpperCase();
    const userId = d.userId ? `User #${d.userId}` : "";

    const title = `KYC ${kycType} uploaded`;
    const body = [name, userId, "Pending verification"]
      .filter(Boolean)
      .join(" \u2022 ");

    sendAdminWebPush({
      title,
      body,
      url: LINKS.KYC_UPDATED,          // "/customers" ← goes into payload.url
      tag: `KYC-${d.userId}-${kycType}`,
      dedupeKey: `KYC:${d.userId}:${kycType}`,
      data: { kind: "KYC_UPDATED", userId: d.userId || null, kycType },
    }).catch(() => {});
  } catch (e) {
    console.error("[admin-webpush] notifyAdminKycEvent:", e.message);
  }
}

function notifyAdminKycForceVerify(d = {}) {
  try {
    const name = d.customerName || "Customer";
    const kycType = String(d.kycType || "KYC").toUpperCase();

    const title = `KYC Re-upload after Force Verify`;
    const body = [name, kycType, "Re-uploaded • Pending verification"]
      .filter(Boolean)
      .join(" \u2022 ");

    sendAdminWebPush({
      title,
      body,
      url: LINKS.KYC_FORCE_VERIFY,
      tag: `KYC-FORCE-${kycType}-${Date.now()}`,
      dedupeKey: `KYC_FORCE:${name}:${kycType}:${Date.now()}`,
      data: { kind: "KYC_FORCE_VERIFY", kycType },
    }).catch(() => {});
  } catch (e) {
    console.error("[admin-webpush] notifyAdminKycForceVerify:", e.message);
  }
}

// ── Update module.exports ────────────────────────────────────────

// Writes to the same log table otpService2.js uses for channel "webpush".
async function logWebPush({ type, content, status, response }) {
  try {
    await prisma.amigoWebPushNotificationLog.create({
      data: {
        notificationType: String(type || "admin_web_push"),
        userId: null,
        applicationType: "digigold_admin_panel",
        notificationContent: content ? String(content) : null,
        source: "admin_web_push",
        notificationStatus: status,
        apiResponse: response ? JSON.stringify(response) : null,
      },
    });
  } catch (e) {
    console.error("[admin-webpush] log failed:", e.message);
  }
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const inr = (n) =>
  "\u20B9" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const cap = (s) => {
  const v = String(s || "");
  return v ? v[0].toUpperCase() + v.slice(1).toLowerCase() : "";
};

// Same order can reach us from several paths (callback + webhook + status
// check). Remember what we already pushed for 10 minutes.
const recent = new Map();
const DEDUPE_MS = 10 * 60 * 1000;
function alreadySent(key) {
  if (!key) return false;
  const now = Date.now();
  for (const [k, t] of recent) if (now - t > DEDUPE_MS) recent.delete(k);
  if (recent.has(key)) return true;
  recent.set(key, now);
  return false;
}

async function saveSubscription({ subscription, adminId = null, userAgent = null }) {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new Error("Invalid push subscription");

  const endpointHash = sha(endpoint);
  const data = {
    endpoint,
    p256dh,
    auth,
    adminId: adminId != null ? Number(adminId) : null,
    userAgent: userAgent ? String(userAgent).slice(0, 500) : null,
  };
  return prisma.adminPushSubscription.upsert({
    where: { endpointHash },
    create: { endpointHash, ...data },
    update: data,
  });
}

async function removeSubscription(endpoint) {
  if (!endpoint) return;
  await prisma.adminPushSubscription
    .deleteMany({ where: { endpointHash: sha(endpoint) } })
    .catch(() => {});
}

/** Send one notification to every subscribed admin browser. Never throws. */
async function sendAdminWebPush({ title, body, url = "/", tag, dedupeKey, data = {} }) {
  try {
    if (!ready) return { sent: 0, skipped: "not_configured" };
    if (alreadySent(dedupeKey)) return { sent: 0, skipped: "duplicate" };

    const subs = await prisma.adminPushSubscription.findMany();
    if (!subs.length) return { sent: 0, skipped: "no_subscribers" };

    const payload = JSON.stringify({ title, body, url, tag, data, ts: Date.now() });
    let sent = 0;

    await Promise.allSettled(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 60 * 60, urgency: "high" },
          );
          sent += 1;
        } catch (err) {
          // 404 / 410 = browser unsubscribed or subscription expired
          if (err.statusCode === 404 || err.statusCode === 410) {
            await prisma.adminPushSubscription
              .delete({ where: { id: s.id } })
              .catch(() => {});
          } else {
            console.error("[admin-webpush] send failed:", err.statusCode, err.message);
          }
        }
      }),
    );
    await logWebPush({
      type: data?.kind || tag,
      content: payload,
      status: sent > 0 ? "success" : "failed",
      response: { subscribers: subs.length, delivered: sent },
    });
    return { sent };
  } catch (err) {
    console.error("[admin-webpush] error:", err.message);
    return { sent: 0, error: err.message };
  }
}

/**
 * Build + send the notification for an order event. Fire-and-forget:
 * returns immediately, so callers must NOT await it.
 *
 * kind: SAVE | SIP_JOIN | SIP_INSTALLMENT | SELL | BUY | CHIT_JOIN
 */
function notifyAdminOrderEvent(kind, d = {}) {
  try {
    const metal = cap(d.metal);
    const name = d.customerName || "Customer";
    const order = d.orderNo ? `#${d.orderNo}` : "";
    const grams = d.grams != null && d.grams !== "" ? `${Number(d.grams).toFixed(4)} g` : "";
    const parts = (...xs) => xs.filter(Boolean).join(" \u2022 ");

    let title, body;
    switch (kind) {
      case "SAVE":
        title = `New ${metal} Save order`;
        body = parts(name, inr(d.amount), grams, order);
        break;
      case "SIP_JOIN":
        title = `New ${metal} SIP joined`;
        body = parts(
          name,
          inr(d.amount),
          d.totalInstallments ? `Installment 1/${d.totalInstallments}` : "",
          order,
        );
        break;
      case "SIP_INSTALLMENT":
        title = `${metal} SIP installment paid`;
        body = parts(
          name,
          inr(d.amount),
          d.installmentNo
            ? `Installment ${d.installmentNo}${d.totalInstallments ? "/" + d.totalInstallments : ""}`
            : "",
          order,
        );
        break;
      case "SELL":
        title = `New ${metal} Sell request`;
        body = parts(name, inr(d.amount), grams, d.mobile, order);
        break;
      case "BUY":
        title = `New ${metal} Buy order`;
        body = parts(name, inr(d.amount), grams, order);
        break;
      case "CHIT_JOIN":
        title = "New Chit joined";
        body = parts(
          name,
          d.planName,
          inr(d.amount),
          d.passbookNumber ? `Passbook ${d.passbookNumber}` : "",
        );
        break;
      default:
        return;
    }

    const ref = d.orderNo || d.chitOrderId || "";
    sendAdminWebPush({
      title,
      body,
      url: LINKS[kind] || "/",
      tag: `${kind}-${ref}`, // same tag replaces instead of stacking
      dedupeKey: `${kind}:${ref}`,
      data: { kind, orderNo: d.orderNo || null, chitOrderId: d.chitOrderId || null },
    }).catch(() => {});
  } catch (e) {
    console.error("[admin-webpush] notifyAdminOrderEvent:", e.message);
  }
}

module.exports = {
  PUBLIC_KEY,
  isConfigured: () => ready,
  saveSubscription,
  removeSubscription,
  sendAdminWebPush,
  notifyAdminOrderEvent,
  notifyAdminKycEvent,   // ← add this
  notifyAdminKycForceVerify,  // ← add this
};