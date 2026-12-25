const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { getImageUrl } = require("../middleware/upload");

// ---------------------------------------------------------
// Model mapping
// ---------------------------------------------------------

const getModel = (channel) => {
  switch (String(channel || "").toLowerCase()) {
    case "sms":
      return prisma.amigoSmsNotificationLog;

    case "whatsapp":
      return prisma.amigoWhatsappNotificationLog;

    case "email":
      return prisma.amigoEmailNotificationLog;

    case "mobilepush":
      return prisma.amigoMobilePushNotificationLog;

    case "webpush":
      return prisma.amigoWebPushNotificationLog;

    default:
      return null;
  }
};

// ---------------------------------------------------------
// Channel validation
// ---------------------------------------------------------

const VALID_CHANNELS = ["sms", "whatsapp", "email", "mobilePush", "webPush"];

// ---------------------------------------------------------
// Date helper
// ---------------------------------------------------------

const getDateFilter = (fromDate, toDate) => {
  const createdAt = {};

  if (fromDate) {
    const start = new Date(`${fromDate}T00:00:00.000`);

    if (!Number.isNaN(start.getTime())) {
      createdAt.gte = start;
    }
  }

  if (toDate) {
    const end = new Date(`${toDate}T23:59:59.999`);

    if (!Number.isNaN(end.getTime())) {
      createdAt.lte = end;
    }
  }

  return Object.keys(createdAt).length > 0 ? { createdAt } : {};
};

// ---------------------------------------------------------
// Build WHERE
// ---------------------------------------------------------

const buildWhere = async ({
  search,
  fromDate,
  toDate,
  status,
  type,
  applicationType,
}) => {
  const where = {
    ...getDateFilter(fromDate, toDate),
  };

  // Exact filters
  if (status) {
    where.notificationStatus = status;
  }

  if (type) {
    where.notificationType = type;
  }

  if (applicationType) {
    where.applicationType = applicationType;
  }

  // Free-text search
  if (search && String(search).trim()) {
    const value = String(search).trim();

    // -----------------------------------------
    // Search customers
    // -----------------------------------------
    const matchingUsers = await prisma.amigoUsers.findMany({
      where: {
        OR: [
          {
            fullName: {
              contains: value,
              mode: "insensitive",
            },
          },
          {
            email: {
              contains: value,
              mode: "insensitive",
            },
          },
          {
            phoneNumber: {
              contains: value,
              mode: "insensitive",
            },
          },
          {
            customerId: {
              contains: value,
              mode: "insensitive",
            },
          },
        ],
      },
      select: {
        id: true,
      },
    });

    const matchingUserIds = matchingUsers.map((user) => user.id);

    // -----------------------------------------
    // Notification application enum values
    // -----------------------------------------
    const applicationTypes = [
      "customer_application",
      "customer_website",
      "collection_application",
      "store_application",
      "marketing_application",
      "digigold_admin_pane",
    ];

    const matchingApplicationTypes = applicationTypes.filter((item) =>
      item.toLowerCase().includes(value.toLowerCase()),
    );

    // -----------------------------------------
    // Notification log search
    // -----------------------------------------
    where.OR = [
      {
        notificationType: {
          contains: value,
          mode: "insensitive",
        },
      },
      {
        notificationStatus: {
          contains: value,
          mode: "insensitive",
        },
      },
      {
        notificationContent: {
          contains: value,
          mode: "insensitive",
        },
      },
    ];

    // -----------------------------------------
    // Search by numeric user ID
    // -----------------------------------------
    if (/^\d+$/.test(value)) {
      where.OR.push({
        userId: Number(value),
      });
    }

    // -----------------------------------------
    // Search by customer details
    // -----------------------------------------
    if (matchingUserIds.length > 0) {
      where.OR.push({
        userId: {
          in: matchingUserIds,
        },
      });
    }

    // -----------------------------------------
    // Search application type safely
    // Prisma enum cannot use `contains`
    // -----------------------------------------
    if (matchingApplicationTypes.length > 0) {
      where.OR.push({
        applicationType: {
          in: matchingApplicationTypes,
        },
      });
    }
  }

  return where;
};

// ---------------------------------------------------------
// POST /api/notification-log/list
// ---------------------------------------------------------

router.post("/notification-log/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      channel,
      page = 1,
      limit = 10,
      search = "",
      fromDate = "",
      toDate = "",
      status = "",
      type = "",
      templateType = "",
      templateName = "",
      applicationType = "",
    } = req.body || {};

    // ---------------------------------------------------------
    // Validate channel
    // ---------------------------------------------------------

    if (!VALID_CHANNELS.includes(channel)) {
      return res.status(400).json({
        status: false,
        message: "Invalid notification channel",
      });
    }

    // ---------------------------------------------------------
    // Get model
    // ---------------------------------------------------------

    const model = getModel(channel);

    if (!model) {
      return res.status(400).json({
        status: false,
        message: "Notification log model not found",
      });
    }

    // ---------------------------------------------------------
    // Pagination
    // ---------------------------------------------------------

    const currentPage = Math.max(Number(page) || 1, 1);

    const pageLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const skip = (currentPage - 1) * pageLimit;

    // ---------------------------------------------------------
    // WHERE
    // ---------------------------------------------------------

    const where = await buildWhere({
      search,
      fromDate,
      toDate,
      status,
      type,
      applicationType,
    });

    // ---------------------------------------------------------
    // Template Type
    // ---------------------------------------------------------
    // Only WhatsApp has:
    //
    // type = AUTOMATED | DYNAMIC
    //
    // Do not apply this to SMS / Email / Push models.
    // ---------------------------------------------------------

    if (channel === "whatsapp" && templateType) {
      const allowedTemplateTypes = ["AUTOMATED", "DYNAMIC"];

      if (!allowedTemplateTypes.includes(templateType)) {
        return res.status(400).json({
          status: false,
          message: "Invalid WhatsApp template type",
        });
      }

      where.type = templateType;
    }

    if (channel === "whatsapp" && templateName) {
      where.notificationType = templateName
    }

    // ---------------------------------------------------------
    // Get logs + total
    // ---------------------------------------------------------

    const [logs, total] = await Promise.all([
      model.findMany({
        where,

        orderBy: {
          createdAt: "desc",
        },

        skip,
        take: pageLimit,
      }),

      model.count({
        where,
      }),
    ]);

    // ---------------------------------------------------------
    // Get customer IDs
    // ---------------------------------------------------------

    const userIds = [
      ...new Set(
        logs
          .map((item) => item.userId)
          .filter((id) => id !== null && id !== undefined)
          .map((id) => Number(id))
          .filter((id) => !Number.isNaN(id)),
      ),
    ];

    // ---------------------------------------------------------
    // Get customer details
    // ---------------------------------------------------------

    let users = [];

    if (userIds.length > 0) {
      users = await prisma.amigoUsers.findMany({
        where: {
          id: {
            in: userIds,
          },
        },

        select: {
          id: true,
          customerId: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          profilePicture: true,
          status: true,
        },
      });
    }

    // ---------------------------------------------------------
    // Create user map
    // ---------------------------------------------------------

    const userMap = new Map(users.map((user) => [Number(user.id), user]));

    // ---------------------------------------------------------
    // Attach customer details
    // ---------------------------------------------------------

    const formattedLogs = logs.map((log) => {
      const user = log.userId ? userMap.get(Number(log.userId)) || null : null;

      return {
        ...log,

        user: user
          ? {
              ...user,
              profilePicture: user.profilePicture
                ? getImageUrl(user.profilePicture)
                : null,
            }
          : null,
      };
    });

    // ---------------------------------------------------------
    // Pagination
    // ---------------------------------------------------------

    const totalPages = total > 0 ? Math.ceil(total / pageLimit) : 0;

    // ---------------------------------------------------------
    // Response
    // ---------------------------------------------------------

    return res.status(200).json({
      status: true,
      message: "Notification logs fetched successfully",

      data: {
        logs: formattedLogs,

        pagination: {
          page: currentPage,
          limit: pageLimit,
          total,
          total_pages: totalPages,
          has_next: currentPage < totalPages,
          has_previous: currentPage > 1,
        },
      },
    });
  } catch (error) {
    console.error("Notification log list error:", error);

    return res.status(500).json({
      status: false,
      message: "Failed to fetch notification logs",
      error: error.message,
    });
  }
});

// ---------------------------------------------------------
// POST /api/notification-log/types
// ---------------------------------------------------------

router.post("/notification-log/types", requireAdminAuth, async (req, res) => {
  try {
    const { channel } = req.body || {};

    if (!VALID_CHANNELS.includes(channel)) {
      return res.status(400).json({
        status: false,
        message: "Invalid notification channel",
      });
    }

    const model = getModel(channel);

    if (!model) {
      return res.status(400).json({
        status: false,
        message: "Notification log model not found",
      });
    }

    const rows = await model.findMany({
      where: {
        notificationType: {
          not: null,
        },
      },

      select: {
        notificationType: true,
      },

      distinct: ["notificationType"],

      orderBy: {
        notificationType: "asc",
      },
    });

    const types = rows.map((item) => item.notificationType).filter(Boolean);

    return res.status(200).json({
      status: true,

      data: {
        types,
      },
    });
  } catch (error) {
    console.error("Notification types error:", error);

    return res.status(500).json({
      status: false,
      message: "Failed to fetch notification types",
      error: error.message,
    });
  }
});

module.exports = router;
