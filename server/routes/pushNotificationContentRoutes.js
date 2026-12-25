const express = require("express");
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

const router = express.Router();

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });

const normalizeStatus = (value) => {
  if (value === undefined) return undefined;
  const status = String(value);
  return status === "0" || status === "1" ? status : null;
};

router.post(
  "/push-notification-content/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const data = await prisma.amigoPushNotificationContent.findMany({
        orderBy: { id: "desc" },
      });
      res.json({ success: true, data });
    } catch (error) {
      console.error("Push notification content list error:", error);
      fail(res, 500, "Unable to load push notification content");
    }
  },
);

router.post(
  "/push-notification-content/save",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { id: rawId, name, title, content, status: rawStatus } = req.body || {};
      const id = rawId === undefined ? null : parseId(rawId);
      if (rawId !== undefined && !id) return fail(res, 400, "Invalid content ID");

      const status = normalizeStatus(rawStatus);
      if (status === null) return fail(res, 400, "Status must be active or inactive");

      const data = {};
      if (name !== undefined) {
        if (typeof name !== "string" || !name.trim()) {
          return fail(res, 400, "Name is required");
        }
        if (name.trim().length > 150) {
          return fail(res, 400, "Name must be 150 characters or fewer");
        }
        data.name = name.trim();
      }
      if (title !== undefined) {
        if (typeof title !== "string" || !title.trim()) {
          return fail(res, 400, "Title is required");
        }
        if (title.trim().length > 255) {
          return fail(res, 400, "Title must be 255 characters or fewer");
        }
        data.title = title.trim();
      }
      if (content !== undefined) {
        if (typeof content !== "string" || !content.trim()) {
          return fail(res, 400, "Content is required");
        }
        data.content = content.trim();
      }
      if (status !== undefined) data.status = status;

      if (id) {
        if (Object.keys(data).length === 0) {
          return fail(res, 400, "No content fields provided");
        }
        const result = await prisma.amigoPushNotificationContent.update({
          where: { id },
          data,
        });
        return res.json({
          success: true,
          message: "Push notification content updated",
          data: result,
        });
      }

      if (!data.name || !data.title || !data.content) {
        return fail(res, 400, "Name, title, and content are required");
      }
      const result = await prisma.amigoPushNotificationContent.create({
        data: { ...data, status: status ?? "1" },
      });
      res.json({
        success: true,
        message: "Push notification content created",
        data: result,
      });
    } catch (error) {
      if (error.code === "P2025") {
        return fail(res, 404, "Push notification content not found");
      }
      console.error("Push notification content save error:", error);
      fail(res, 500, "Unable to save push notification content");
    }
  },
);

router.post(
  "/push-notification-content/delete",
  requireAdminAuth,
  async (req, res) => {
    const id = parseId(req.body?.id);
    if (!id) return fail(res, 400, "Invalid content ID");

    try {
      await prisma.amigoPushNotificationContent.delete({ where: { id } });
      res.json({ success: true, message: "Push notification content deleted" });
    } catch (error) {
      if (error.code === "P2025") {
        return fail(res, 404, "Push notification content not found");
      }
      console.error("Push notification content delete error:", error);
      fail(res, 500, "Unable to delete push notification content");
    }
  },
);

module.exports = router;
