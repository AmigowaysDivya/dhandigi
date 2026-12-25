const prisma = require("../prisma");
const express = require("express");
const router = express.Router();
const { requireAppUserAuth } = require("../middleware/mobappAuth");

router.post("/app-user-notifications-list",  async (req, res) => {
  try {
    const {
      user_id,
      applicationType = "customer_application",
      fromDate = "",
      status = "",
    } = req.body;

    // ----------------------------------------
    // Build where condition
    // ----------------------------------------

    const whereCondition = {};

    // ----------------------------------------
    // userId filter
    // ----------------------------------------

    if (user_id) {
      const cleanUserId = Number(user_id);

      if (isNaN(cleanUserId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID",
        });
      }

      // Check user exists
      const user = await prisma.amigoUsers.findUnique({
        where: { id: cleanUserId },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      whereCondition.userId = cleanUserId;
    }

    // ----------------------------------------
    // applicationType filter
    // ----------------------------------------

    if (applicationType) {
      whereCondition.applicationType = applicationType;
    }

    // ----------------------------------------
    // status filter
    // ----------------------------------------

    if (status) {
      const allowedStatuses = ["success", "failed"];

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status. Must be 'success' or 'failed'",
        });
      }

      whereCondition.notificationStatus = status;
    }

    // ----------------------------------------
    // fromDate filter
    // ----------------------------------------

    if (fromDate) {
      const parsedDate = new Date(fromDate);

      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid fromDate format",
        });
      }

      whereCondition.createdAt = {
        gte: parsedDate,
      };
    }

whereCondition.OR = [
  {
    notificationType: {
      notIn: ["login_acknowledgement", "payment_failed", "digigold_rate", "digigold_price_drop", "digigold_price_high", "Login OTP", "mobile_popup"],
    },
  },
  {
    notificationType: null,
  },
];

    // ----------------------------------------
    // Fetch from amigo_mobile_push_notification_log
    // ----------------------------------------

    const logs = await prisma.amigoMobilePushNotificationLog.findMany({
      where: whereCondition,
      orderBy: { createdAt: "desc" },
    });



   const notifications = logs.map((log) => {
  const content = log.notificationContent
    ? JSON.parse(log.notificationContent)
    : {};

  return {
    id:             String(log.id),
    userId:         log.userId ? String(log.userId) : null,
    title:          content?.title ? String(content.title) : null,
    content:        content?.body ? String(content.body) : null,
 image: log.notificationImage || null,
   seen:           log.seen ?? false,          // 👈 add this
    status:         log.notificationStatus === "success" ? "1" : "0",
    notificationId: log.notificationType ? String(log.notificationType) : null,
    created: log.createdAt
  ? (() => {
      const d = new Date(log.createdAt);
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const yyyy = d.getFullYear();
      let hh = d.getHours();
      const min = String(d.getMinutes()).padStart(2, "0");
      const ampm = hh >= 12 ? "PM" : "AM";
      hh = hh % 12 || 12;
      return `${dd}/${mm}/${yyyy} ${String(hh).padStart(2, "0")}:${min} ${ampm}`;
    })()
  : null,
  };
});

    // ----------------------------------------
    // Response
    // ----------------------------------------

    return res.status(200).json({
      success: true,
      message: "Notifications fetched successfully",
      data: notifications,
    });

  } catch (err) {
    console.error("Fetch notifications error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
      error: err.message,
    });
  }
});

router.post("/app-user-notifications-settings", requireAppUserAuth, async (req, res) => {
    try {
      const { user_id } = req.body;

      if (!user_id) {
        return res.status(400).json({ success: false, message: "User ID is required" });
      }

      const cleanUserId = Number(user_id);

      if (isNaN(cleanUserId)) {
        return res.status(400).json({ success: false, message: "Invalid user ID" });
      }

      const user = await prisma.amigoUsers.findUnique({ where: { id: cleanUserId } });

      if (!user) {
        return res.status(404).json({ success: false, message: "User not found" });
      }

      const settings = await prisma.amigoUserNotificationSettings.findFirst({
        where: { userId: cleanUserId },
      });

      const notificationSettings = [
        {
          key: "gold_rate",
          label: "Gold Rate",
          description: "Alerts about gold rate changes",
          channels: [
            {
              key: "push_notification_gold_rate",
              type: "push",
              label: "Push",
              value: String(settings?.pushNotificationGoldRate ?? 0),
            },
          ],
          inputs: [
            {
              key: "push_notification_gold_rate_threshold",
              label: "Notify when reach",
              type: "input",
              value: String(settings?.pushNotificationGoldRateThreshold ?? 0),
            },
          ],
        },
        {
          key: "new_order",
          label: "New Digigold/silver Order",
          description: "Updates when a new order is placed",
          channels: [
            {
              key: "push_notification_new_order",
              type: "push",
              label: "Push",
              value: String(settings?.pushNotificationNewOrder ?? 0),
            },
            {
              key: "whatsapp_notification_new_order",
              type: "whatsapp",
              label: "Whatsapp",
              value: String(settings?.whatsappNotificationNewOrder ?? 0),
            },
            {
              key: "email_notification_new_order",
              type: "email",
              label: "Email",
              value: String(settings?.emailNotificationNewOrder ?? 0),
            },
          ],
          inputs: [],
        },
      ];

      return res.status(200).json({
        success: true,
        message: "Notification settings fetched successfully",
        data: notificationSettings,
        maintenance: false,
      });

    } catch (err) {
      console.error("Notification settings list error:", err);
      return res.status(500).json({ success: false, message: "Failed to fetch notification settings" });
    }
  }
);


router.post("/app-update-user-notifications-settings", requireAppUserAuth, async (req, res) => {
  try {
    const { user_id, data } = req.body;

    // ----------------------------------------
    // 1. Validate User ID
    // ----------------------------------------

    if (!user_id) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const cleanUserId = Number(user_id);

    if (isNaN(cleanUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    // ----------------------------------------
    // 2. Validate Data
    // ----------------------------------------

    if (!Array.isArray(data)) {
      return res.status(400).json({
        success: false,
        message: "Data must be an array",
      });
    }

    if (data.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Notification settings data is required",
      });
    }

    // ----------------------------------------
    // 3. Check User Exists
    // ----------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: cleanUserId,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // ----------------------------------------
    // 4. Allowed Database Fields
    // ----------------------------------------

    const allowedFields = [
      "push_notification_gold_rate",
      "push_notification_gold_rate_threshold",
      "push_notification_new_order",
      "whatsapp_notification_gold_rate",
      "whatsapp_notification_new_order",
      "email_notification_gold_rate",
      "email_notification_new_order",
    ];

    // ----------------------------------------
    // 5. Convert snake_case -> Prisma field
    // ----------------------------------------

    const fieldMapping = {
      push_notification_gold_rate:
        "pushNotificationGoldRate",

      push_notification_gold_rate_threshold:
        "pushNotificationGoldRateThreshold",

      push_notification_new_order:
        "pushNotificationNewOrder",

      whatsapp_notification_gold_rate:
        "whatsappNotificationGoldRate",

      whatsapp_notification_new_order:
        "whatsappNotificationNewOrder",

      email_notification_gold_rate:
        "emailNotificationGoldRate",

      email_notification_new_order:
        "emailNotificationNewOrder",
    };

    // ----------------------------------------
    // 6. Build Update Data
    // ----------------------------------------

    const updateData = {};

    for (const item of data) {
      if (typeof item !== "string") {
        return res.status(400).json({
          success: false,
          message:
            "Each notification setting must be a string",
        });
      }

      // Split only at the first #
      const separatorIndex = item.indexOf("#");

      if (separatorIndex === -1) {
        return res.status(400).json({
          success: false,
          message:
            `Invalid notification setting format: ${item}`,
        });
      }

      const fieldName = item
        .substring(0, separatorIndex)
        .trim();

      const valueString = item
        .substring(separatorIndex + 1)
        .trim();

      // ----------------------------------------
      // Validate Field
      // ----------------------------------------

      if (!allowedFields.includes(fieldName)) {
        return res.status(400).json({
          success: false,
          message:
            `Invalid notification setting: ${fieldName}`,
        });
      }

      // ----------------------------------------
      // Validate Value
      // ----------------------------------------

      if (valueString === "") {
        return res.status(400).json({
          success: false,
          message:
            `Value is required for ${fieldName}`,
        });
      }

      const value = Number(valueString);

      if (!Number.isInteger(value)) {
        return res.status(400).json({
          success: false,
          message:
            `Invalid value for ${fieldName}. Value must be an integer.`,
        });
      }

      // ----------------------------------------
      // Convert to Prisma field
      // ----------------------------------------

      const prismaField = fieldMapping[fieldName];

      updateData[prismaField] = value;
    }

    // ----------------------------------------
    // 7. Find Existing Settings
    // ----------------------------------------

    const existingSettings =
      await prisma.amigoUserNotificationSettings.findUnique({
        where: {
          userId: cleanUserId,
        },
      });

    let notificationSettings;

    // ----------------------------------------
    // 8. Update Existing Settings
    // ----------------------------------------

    if (existingSettings) {
      notificationSettings =
        await prisma.amigoUserNotificationSettings.update({
          where: {
            id: existingSettings.id,
          },
          data: updateData,
        });
    }

    // ----------------------------------------
    // 9. Create New Settings
    // ----------------------------------------

    else {
      notificationSettings =
        await prisma.amigoUserNotificationSettings.create({
          data: {
            userId: cleanUserId,
            ...updateData,
          },
        });
    }

    // ----------------------------------------
    // 10. Success Response
    // ----------------------------------------

    return res.status(200).json({
      success: true,
      message:
        "Notification settings updated successfully",
      data: notificationSettings,
    });

  } catch (err) {
    console.error(
      "Notification settings update error:",
      err
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update notification settings",
    });
  }
}
);

// Mark notification as seen
router.post("/app-user-notifications-mark-seen", async (req, res) => {
  try {
    const { user_id, notification_id, seen = true } = req.body;

    if (!user_id || !notification_id) {
      return res.status(400).json({ success: false, message: "user_id and notification_id are required" });
    }

    const log = await prisma.amigoMobilePushNotificationLog.findFirst({
      where: {
        id: Number(notification_id),
        userId: Number(user_id),
      },
    });

    if (!log) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }

    await prisma.amigoMobilePushNotificationLog.update({
      where: { id: Number(notification_id) },
      data: { seen: Boolean(seen) },
    });

    return res.status(200).json({ success: true, message: "Notification marked as seen" });
  } catch (err) {
    console.error("Mark seen error:", err);
    return res.status(500).json({ success: false, message: "Failed to update notification" });
  }
});

module.exports = router;