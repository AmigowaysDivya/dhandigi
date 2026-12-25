const prisma = require("../prisma");
const express = require("express");
const net = require("net");
const { createActivityLog } = require("../utils/activityLogger");

const router = express.Router();

router.post("/logout", async (req, res) => {
  console.log("Logout route entered");

  try {
    const { user_id, source, device_diagnostics_info = {} } = req.body || {};

    console.log("User ID:", user_id);
    console.log("Source:", source);
    console.log("Device Info:", device_diagnostics_info);

    // Validate source
    const allowedSources = ["APP", "WEBSITE", "ADMIN_PANEL"];

    if (!source) {
      return res.status(400).json({
        success: false,
        message: "Source is required",
      });
    }

    if (!allowedSources.includes(source)) {
      return res.status(400).json({
        success: false,
        message: "Invalid source",
      });
    }

    // Validate user ID
    if (!user_id) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const userId = Number(user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // Get IP address from backend request
    let ip = req.ip || req.socket?.remoteAddress || null;

    // Convert IPv4-mapped IPv6 address to normal IPv4
    if (ip?.startsWith("::ffff:")) {
      ip = ip.substring(7);
    }

    const ipV4 = net.isIPv4(ip) ? ip : null;
    const ipV6 = net.isIPv6(ip) ? ip : null;

    console.log("IP Address:", {
      ip,
      ipV4,
      ipV6,
    });

    await prisma.amigoUsers.update({
      where: { id: userId },
      data: {
        fcmToken: null,
        lastLogoutDate: new Date(),
      },
    });

    // Create activity log
    await createActivityLog({
      userId,
      activity: "LOGOUT",
      source,

      requestInfo: {
        ip_v4: ipV4,
        ip_v6: ipV6,
        app_version: device_diagnostics_info.app_version || null,
        device_id: device_diagnostics_info.device_id || null,
        device_model: device_diagnostics_info.device_model || null,
        device_type: device_diagnostics_info.device_type || null,
        os_version: device_diagnostics_info.os_version || null,
        platform: device_diagnostics_info.platform || null,
        browser: device_diagnostics_info.browser || null,
        browser_version: device_diagnostics_info.browser_version || null,
        user_agent:
          device_diagnostics_info.user_agent ||
          req.headers["user-agent"] ||
          null,
        screen_resolution: device_diagnostics_info.screen_resolution || null,
        language: device_diagnostics_info.language || null,
        timezone: device_diagnostics_info.timezone || null,
        device_memory: device_diagnostics_info.device_memory ?? null,
        cpu_cores: device_diagnostics_info.cpu_cores ?? null,
        latitude: device_diagnostics_info.latitude ?? null,
        longitude: device_diagnostics_info.longitude ?? null,
      },
    });

    console.log(
      `Logout activity created successfully | User: ${userId} | Source: ${source}`,
    );

    return res.status(200).json({
      success: true,
      message: "Logout activity recorded successfully",
    });
  } catch (error) {
    console.error("LOGOUT ACTIVITY ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record logout activity",
    });
  }
});

module.exports = router;
