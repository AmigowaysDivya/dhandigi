const express = require("express");
const crypto = require("crypto");
const prisma = require("../prisma");

const router = express.Router();

router.get("/whatsapp/webhook", (req, res) => {
  const token = process.env.WHATSAPP_VERIFY_TOKEN ;
  console.log("Verify check, token loaded:", Boolean(token));

  if (
    token &&
    req.query["hub.mode"] === "subscribe" &&
    req.query["hub.verify_token"] === token
  ) {
    return res.status(200).send(req.query["hub.challenge"]);
  }
  return res.status(403).json({
  version: "v3",
  tokenLoaded: Boolean(token),
  modeOk: req.query["hub.mode"] === "subscribe",
  tokenMatches: req.query["hub.verify_token"] === token,
});
});

router.post("/whatsapp/webhook", async (req, res) => {
  try {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret || !req.rawBody) return res.sendStatus(401);

    const expected = Buffer.from(
      "sha256=" +
        crypto.createHmac("sha256", secret).update(req.rawBody).digest("hex"),
    );
    const received = Buffer.from(req.get("X-Hub-Signature-256") || "");
    if (
      received.length !== expected.length ||
      !crypto.timingSafeEqual(received, expected)
    ) {
      return res.sendStatus(401);
    }

    for (const entry of req.body?.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const { id, status, errors = [] } of change.value?.statuses ?? []) {
          console.log("WA status:", id, status, JSON.stringify(errors));
          if (!id) continue;

          // late updates must not move a status backwards
          const keep =
            { sent: ["delivered", "read"], delivered: ["read"] }[status] || [];

          await prisma.amigoWhatsappNotificationLog.updateMany({
            where: {
              apiResponse: { contains: id },
              notificationStatus: { notIn: keep },
            },
            data: {
              notificationStatus: status,
              apiResponse: JSON.stringify({ id, status, errors }),
            },
          });
        }
      }
    }
    return res.sendStatus(200);
  } catch (error) {
    console.error("WhatsApp webhook error:", error.message);
    return res.sendStatus(500);
  }
});

module.exports = router;