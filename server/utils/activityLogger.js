const prisma = require("../prisma");

const createActivityLog = async ({
  userId = null,
  activity,
  source = null,
  requestInfo = {},
}) => {
  try {
    await prisma.amigoActivityLog.create({
      data: {
        userId,
        activity,
        source,
        ipV4: requestInfo.ip_v4 || null,
        ipV6: requestInfo.ip_v6 || null,
        deviceId: requestInfo.device_id || null,
        deviceModel: requestInfo.device_model || null,
        deviceType: requestInfo.device_type || null,
        osVersion: requestInfo.os_version || null,
        platform: requestInfo.platform || null,
        browser: requestInfo.browser || null,
        browserVersion: requestInfo.browser_version || null,
        userAgent: requestInfo.user_agent || null,
        appVersion: requestInfo.app_version || null,
        screenResolution: requestInfo.screen_resolution || null,
        language: requestInfo.language || null,
        timezone: requestInfo.timezone || null,
        deviceMemory: requestInfo.device_memory || null,
        cpuCores: requestInfo.cpu_cores || null,
        latitude: requestInfo.latitude ?? null,
        longitude: requestInfo.longitude ?? null,
        createdAt: new Date(),
      },
    });

    console.log(`Activity logged: ${activity} | ${source} | User: ${userId}`);
  } catch (error) {
    console.error("Activity log error:", error);
  }
};

module.exports = {
  createActivityLog,
};
