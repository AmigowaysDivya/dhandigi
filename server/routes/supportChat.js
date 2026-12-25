const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");
const { requireAdminAuth } = require("../middleware/adminAuth");
const {
  SUPPORT_ADMIN_ROOM,
  conversationRoom,
   customerPersonalRoom,
  adminPersonalRoom,
} = require("../socket/supportChatSocket");
const {
  configureWebPush,
  isConfigured,
  sendSupportPushNotification,
} = require("../utils/supportWebPush");

const SUPPORT_EMPLOYEE_LIST_URL =
  "https://dhanbill.dhandigigold.com/api/?url=kas-employee-lists";
const SUPPORT_EMPLOYEE_TASK_URL =
  "https://dhanbill.dhandigigold.com/api/?url=app-employee-create-task";

// Change adminAuth path if your middleware is located elsewhere.

// --------------------------------------------------
// COMMON HELPERS
// --------------------------------------------------

const sendError = (res, err, message = err.message) => {
  console.error("Support Chat Error:", err);

  return res.status(500).json({
    success: false,
    message,
  });
};

const getAdminId = (req) => {
  if (!req.user || req.user.type === "employee") {
    return null;
  }

  const id = Number(req.user.id);

  return Number.isInteger(id) && id > 0 ? id : null;
};

const getAdmin = async (req) => {
  const adminId = getAdminId(req);

  if (!adminId) return null;

  const admin = await prisma.user.findUnique({
    where: {
      id: adminId,
    },
    include: {
      role: true,
    },
  });

  if (!admin || admin.isActive !== true) {
    return null;
  }

  return admin;
};

const getConversation = async (conversationId) => {
  const id = Number(conversationId);

  if (!Number.isInteger(id) || id <= 0) return null;

  return prisma.amigoSupportConversation.findUnique({
    where: { id },
  });
};

const getSupportEmployees = async () => {
  try {
    console.log("SUPPORT_EMPLOYEE_LIST_URL:", SUPPORT_EMPLOYEE_LIST_URL);

    const response = await fetch(SUPPORT_EMPLOYEE_LIST_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
      },
    });

    const responseText = await response.text();

    console.log("EMPLOYEE API URL:", SUPPORT_EMPLOYEE_LIST_URL);
    console.log("EMPLOYEE API STATUS:", response.status);
    console.log(
      "EMPLOYEE API CONTENT TYPE:",
      response.headers.get("content-type"),
    );
    console.log("EMPLOYEE API RAW RESPONSE:", responseText);

    if (!response.ok) {
      throw new Error(`Employee API HTTP ${response.status}`);
    }

    let result;

    try {
      result = JSON.parse(responseText);
    } catch (error) {
      console.error("JSON PARSING ERROR:", error.message);
      throw new Error("Employee service returned invalid JSON");
    }

    const employees = Array.isArray(result?.employees)
      ? result.employees
      : Array.isArray(result?.data?.employees)
        ? result.data.employees
        : null;

    if (result?.success === false || !employees) {
      throw new Error("Employee service returned an invalid response");
    }

    return employees
      .map((employee) => {
        const id = String(employee?._id || employee?.employeeId || "").trim();

        const name = String(
          employee?.employeeName || employee?.name || "",
        ).trim();

        const department =
          String(employee?.department?.DepartmentName || "").trim() || "Others";

        return id && name ? { id, name, department } : null;
      })
      .filter(Boolean);
  } catch (error) {
    console.error("GET SUPPORT EMPLOYEES ACTUAL ERROR:", error);
    throw error;
  }
};

const createSupportEmployeeTask = async ({ admin, conversation, employee }) => {
  const selectedUsers = JSON.stringify([employee.id]);
  const formData = new FormData();

  formData.append("user_id", String(admin.id));
  formData.append("assign_to_type", "individual");
  formData.append("assign_to", employee.id);
  formData.append("assign_to_value", employee.id);
  formData.append("users", selectedUsers);
  formData.append("title", conversation.subject || "Customer Support");
  formData.append("description", conversation.lastMessagePreview || "");
  formData.append("assign_by", String(admin.id));
  formData.append("priority", "1");
  formData.append("due_date", "");
  formData.append("due_time", "");
  formData.append("selectedUsers", selectedUsers);

  const response = await fetch(SUPPORT_EMPLOYEE_TASK_URL, {
    method: "POST",
    body: formData,
  });
  const responseText = await response.text();

  let result;
  try {
    result = JSON.parse(responseText);
  } catch {
    throw new Error("Employee task service returned invalid JSON");
  }

  if (!response.ok || result?.success === false) {
    throw new Error(
      result?.message || `Employee task service returned HTTP ${response.status}`,
    );
  }

  return result;
};

const updateConversationLastMessage = async (
  tx,
  conversationId,
  message,
  senderType,
) => {
  const preview =
    message.length > 500 ? message.substring(0, 497) + "..." : message;

  await tx.amigoSupportConversation.update({
    where: { id: conversationId },
    data: {
      lastMessagePreview: preview,
      lastMessageAt: new Date(),
      ...(senderType === "ADMIN" ? { status: "ACTIVE" } : {}),
    },
  });
};

const validMessage = (message, messageType) => {
  if (!["TEXT", "IMAGE", "DOCUMENT"].includes(messageType)) {
    return false;
  }

  if (typeof message !== "string" || !message.trim()) {
    return false;
  }

  return true;
};

// ==================================================
// CUSTOMER APIs
// ==================================================

// --------------------------------------------------
// 1. CREATE SUPPORT CONVERSATION
// POST /app/support/create
// --------------------------------------------------

router.post("/app/support/create", requireAppUserAuth, async (req, res) => {
  try {
    const customerId = req.amigoUsers.id;

    const { subject, source = "CUSTOMER_REQUEST" } = req.body;

    if (!["CUSTOMER_REQUEST", "BOT_UNRESOLVED"].includes(source)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation source",
      });
    }

    // Return existing active conversation if available.
    const existing = await prisma.amigoSupportConversation.findFirst({
      where: {
        customerId,
        status: {
          in: ["WAITING", "ASSIGNED", "ACTIVE"],
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (existing) {
      return res.status(200).json({
        success: true,
        message: "Existing support conversation found",
        data: existing,
      });
    }

    const conversation = await prisma.amigoSupportConversation.create({
      data: {
        customerId,
        subject: subject
          ? String(subject).trim().substring(0, 255)
          : "Customer Support",
        source,
        status: "WAITING",
      },
    });

    const io = req.app.get("io");

       if (io) {
      io.in(customerPersonalRoom(customerId)).socketsJoin(
        conversationRoom(conversation.id),
      );

      io.to(SUPPORT_ADMIN_ROOM).emit("support:new-conversation", {
        conversation,
      });
    }

    sendSupportPushNotification(conversation).catch((error) => {
      console.error("Support web push delivery failed:", error);
    });

    return res.status(201).json({
      success: true,
      message: "Support conversation created successfully",
      data: conversation,
    });
  } catch (err) {
    return sendError(res, err, "Unable to create conversation");
  }
});

// --------------------------------------------------
// 2. CUSTOMER CONVERSATION HISTORY
// POST /app/support/my-conversations
// --------------------------------------------------

router.post(
  "/app/support/my-conversations",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const customerId = req.amigoUsers.id;

      const conversations = await prisma.amigoSupportConversation.findMany({
        where: { customerId },
        orderBy: {
          updatedAt: "desc",
        },
      });

      return res.json({
        success: true,
        data: conversations,
      });
    } catch (err) {
      return sendError(res, err);
    }
  },
);

// --------------------------------------------------
// 3. CUSTOMER MESSAGE HISTORY
// POST /app/support/messages
// --------------------------------------------------

router.post("/app/support/messages", requireAppUserAuth, async (req, res) => {
  try {
    const customerId = req.amigoUsers.id;
    const conversationId = Number(req.body.conversationId);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await prisma.amigoSupportConversation.findFirst({
      where: {
        id: conversationId,
        customerId,
      },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const page = Math.max(1, Number(req.body.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.body.limit) || 30));

    const [messages, total] = await Promise.all([
      prisma.amigoSupportMessage.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.amigoSupportMessage.count({
        where: { conversationId },
      }),
    ]);

    // Mark messages sent by admin as read by customer.
    const unreadAdminMessages = await prisma.amigoSupportMessage.findMany({
      where: {
        conversationId,
        senderType: "ADMIN",
        isRead: false,
      },
      select: { id: true },
    });

    if (unreadAdminMessages.length > 0) {
      const readAt = new Date();
      await prisma.amigoSupportMessage.updateMany({
        where: {
          conversationId,
          senderType: "ADMIN",
          isRead: false,
        },
        data: {
          isRead: true,
          readAt,
        },
      });

      const io = req.app.get("io");
      if (io) {
        io.to(conversationRoom(conversationId)).emit("support:messages-read", {
          conversationId,
          messageIds: unreadAdminMessages.map((message) => message.id),
          readAt: readAt.toISOString(),
        });
      }
    }

    return res.json({
      success: true,
      data: {
        conversation,
        messages: messages.reverse(),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return sendError(res, err);
  }
});

// --------------------------------------------------
// 4. CUSTOMER SEND MESSAGE
// POST /app/support/send-message
// --------------------------------------------------

router.post(
  "/app/support/send-message",
  requireAppUserAuth,
  async (req, res) => {
    try {
      const customerId = req.amigoUsers.id;

      const {
        conversationId,
        message,
        messageType = "TEXT",
        attachmentUrl,
        attachmentName,
      } = req.body;

      const id = Number(conversationId);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID",
        });
      }

      if (!validMessage(message, messageType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid message",
        });
      }

      const conversation = await prisma.amigoSupportConversation.findFirst({
        where: {
          id,
          customerId,
        },
      });

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "This conversation is already closed",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const savedMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId: id,
            senderType: "CUSTOMER",
            senderId: customerId,
            messageType,
            message: message.trim(),
            attachmentUrl: attachmentUrl || null,
            attachmentName: attachmentName || null,
          },
        });

        await updateConversationLastMessage(tx, id, message.trim(), "CUSTOMER");

        return savedMessage;
      });

      const io = req.app.get("io");

      if (io) {
        io.to(conversationRoom(id)).emit("support:message", result);

        io.to(SUPPORT_ADMIN_ROOM).emit("support:new-message", {
          conversationId: id,
          message: result,
        });
      }

      return res.status(201).json({
        success: true,
        message: "Message sent successfully",
        data: result,
      });
    } catch (err) {
      return sendError(res, err, "Unable to send message");
    }
  },
);

// ==================================================
// ADMIN APIs
// ==================================================

router.get("/admin/support/push-config", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    if (!isConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Support web push is not configured on the server",
      });
    }

    configureWebPush();

    return res.json({
      success: true,
      data: { publicKey: process.env.VAPID_PUBLIC_KEY },
    });
  } catch (err) {
    return sendError(res, err, "Unable to load web push configuration");
  }
});

router.post(
  "/admin/support/push-subscription",
  requireAdminAuth,
  async (req, res) => {
    try {
      // Debug: log what req.user looks like
      console.log("PUSH SUB req.user:", JSON.stringify(req.user));

      const admin = await getAdmin(req);
      console.log("PUSH SUB admin resolved:", admin?.id ?? "NULL");

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      if (!isConfigured()) {
        configureWebPush(); // ensure VAPID is initialized
      }

      const { subscription } = req.body;
      const endpoint = subscription?.endpoint;

      let endpointUrl;
      try {
        endpointUrl = new URL(endpoint);
      } catch {
        endpointUrl = null;
      }

      if (
        !subscription ||
        typeof endpoint !== "string" ||
        !endpointUrl ||
        (endpointUrl.protocol !== "https:" &&
          !["localhost", "127.0.0.1"].includes(endpointUrl.hostname)) ||
        typeof subscription.keys?.p256dh !== "string" ||
        typeof subscription.keys?.auth !== "string"
      ) {
        console.log("PUSH SUB validation failed:", {
          hasSubscription: !!subscription,
          endpoint,
          protocol: endpointUrl?.protocol,
          hostname: endpointUrl?.hostname,
          p256dh: typeof subscription?.keys?.p256dh,
          auth: typeof subscription?.keys?.auth,
        });
        return res.status(400).json({
          success: false,
          message: "Invalid web push subscription",
        });
      }

      await prisma.amigoSupportPushSubscription.upsert({
        where: { endpoint },
        create: {
          adminId: admin.id,
          endpoint,
          subscription,
        },
        update: {
          adminId: admin.id,
          subscription,
        },
      });

      return res.json({
        success: true,
        message: "Support notifications enabled",
      });
    } catch (err) {
      return sendError(res, err, err.message);
    }
  },
);

router.delete(
  "/admin/support/push-subscription",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const endpoint = req.body?.endpoint;

      if (typeof endpoint !== "string" || !endpoint) {
        return res.status(400).json({
          success: false,
          message: "A subscription endpoint is required",
        });
      }

      await prisma.amigoSupportPushSubscription.deleteMany({
        where: { endpoint, adminId: admin.id },
      });

      return res.json({
        success: true,
        message: "Support notifications disabled",
      });
    } catch (err) {
      return sendError(res, err, "Unable to remove web push subscription");
    }
  },
);

// --------------------------------------------------
// 5. ADMIN CONVERSATION LIST
// POST /admin/support/list
// --------------------------------------------------

router.post("/admin/support/list", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    const { status, search, page = 1, limit = 20 } = req.body;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));

    const where = {};

    if (
      status &&
      ["WAITING", "ASSIGNED", "ACTIVE", "RESOLVED", "CLOSED"].includes(status)
    ) {
      where.status = status;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();

      where.customer = {
        OR: [
          {
            fullName: {
              contains: keyword,
              mode: "insensitive",
            },
          },
          {
            phoneNumber: {
              contains: keyword,
            },
          },
          {
            customerId: {
              contains: keyword,
              mode: "insensitive",
            },
          },
        ],
      };
    }

    const [conversations, total] = await Promise.all([
      prisma.amigoSupportConversation.findMany({
        where,
        include: {
          customer: {
            select: {
              id: true,
              customerId: true,
              fullName: true,
              phoneCode: true,
              phoneNumber: true,
              profilePicture: true,
            },
          },
          assignedAdmin: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          messages: {
            orderBy: {
              createdAt: "desc",
            },
            take: 1,
          },
        },
        orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),
      prisma.amigoSupportConversation.count({ where }),
    ]);

    const data = await Promise.all(
      conversations.map(async (conversation) => {
        const unreadCount = await prisma.amigoSupportMessage.count({
          where: {
            conversationId: conversation.id,
            senderType: "CUSTOMER",
            isRead: false,
          },
        });

        return {
          ...conversation,
          unreadCount,
          lastMessage: conversation.messages[0] || null,
        };
      }),
    );

    return res.json({
      success: true,
      data,
      pagination: {
        total,
        page: currentPage,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    return sendError(res, err);
  }
});

// --------------------------------------------------
// 6. ADMIN CONVERSATION DETAILS
// POST /admin/support/details
// --------------------------------------------------

router.post("/admin/support/details", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    const conversationId = Number(req.body.conversationId);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await prisma.amigoSupportConversation.findUnique({
      where: { id: conversationId },
      include: {
        customer: {
          select: {
            id: true,
            customerId: true,
            fullName: true,
            phoneCode: true,
            phoneNumber: true,
            email: true,
            profilePicture: true,
            status: true,
          },
        },
        assignedAdmin: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        assignments: {
          include: {
            assignedAdmin: {
              select: {
                id: true,
                name: true,
              },
            },
            assignedByAdmin: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: "desc",
          },
        },
      },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    return res.json({
      success: true,
      data: conversation,
    });
  } catch (err) {
    return sendError(res, err);
  }
});

// --------------------------------------------------
// 7. ADMIN ASSIGN CONVERSATION
// POST /admin/support/assign
// --------------------------------------------------

router.post("/admin/support/assign", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    const conversationId = Number(req.body.conversationId);
    const assignedAdminId = Number(req.body.assignedAdminId || admin.id);

    if (
      !Number.isInteger(conversationId) ||
      conversationId <= 0 ||
      !Number.isInteger(assignedAdminId) ||
      assignedAdminId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation or admin ID",
      });
    }

    const targetAdmin = await prisma.user.findFirst({
      where: {
        id: assignedAdminId,
        isActive: true,
      },
    });

    if (!targetAdmin) {
      return res.status(404).json({
        success: false,
        message: "Assigned admin not found or disabled",
      });
    }

    const conversation = await getConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
      return res.status(400).json({
        success: false,
        message: "Cannot assign a closed conversation",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.amigoSupportConversation.update({
        where: { id: conversationId },
        data: {
          assignedAdminId,
          status: "ASSIGNED",
        },
      });

      await tx.amigoSupportAssignment.create({
        data: {
          conversationId,
          assignedAdminId,
          assignedByAdminId: admin.id,
        },
      });

      return updated;
    });

    const io = req.app.get("io");
    if (io) {
      io.to(SUPPORT_ADMIN_ROOM).emit("support:assigned", {
        conversationId,
        conversation: result,
      });
      io.to(conversationRoom(conversationId)).emit("support:assigned", {
        conversationId,
        conversation: result,
      });
    }

    return res.json({
      success: true,
      message: "Conversation assigned successfully",
      data: result,
    });
  } catch (err) {
    return sendError(res, err);
  }
});

// --------------------------------------------------
// 8. ADMIN MESSAGE HISTORY
// POST /admin/support/messages
// --------------------------------------------------

router.post("/admin/support/messages", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    const conversationId = Number(req.body.conversationId);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await getConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Check primary admin
    const isPrimaryAdmin =
      Number(conversation.assignedAdminId) === Number(admin.id);

    // Check active participant
    const participant = await prisma.amigoSupportParticipant.findUnique({
      where: {
        conversationId_adminId: {
          conversationId,
          adminId: admin.id,
        },
      },
    });

    const isActiveParticipant = participant?.status === "ACTIVE";

    if (!isPrimaryAdmin && !isActiveParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to view this conversation",
      });
    }

    const page = Math.max(1, Number(req.body.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.body.limit) || 30));

    const [messages, total] = await Promise.all([
      prisma.amigoSupportMessage.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),

      prisma.amigoSupportMessage.count({
        where: { conversationId },
      }),
    ]);

    // Collect admin sender IDs
    const adminSenderIds = [
      ...new Set(
        messages
          .filter(
            (message) => message.senderType === "ADMIN" && message.senderId,
          )
          .map((message) => Number(message.senderId)),
      ),
    ];

    // Fetch admin names
    const senderAdmins = adminSenderIds.length
      ? await prisma.user.findMany({
          where: {
            id: {
              in: adminSenderIds,
            },
          },
          select: {
            id: true,
            name: true,
          },
        })
      : [];

    const adminNameMap = new Map(
      senderAdmins.map((item) => [Number(item.id), item.name]),
    );

    // Attach sender information
    const formattedMessages = messages.reverse().map((message) => ({
      ...message,
      senderName:
        message.senderType === "ADMIN"
          ? adminNameMap.get(Number(message.senderId)) || "Admin"
          : message.senderType === "CUSTOMER"
            ? "Customer"
            : "System",
    }));

    // Mark customer messages as read
    await prisma.amigoSupportMessage.updateMany({
      where: {
        conversationId,
        senderType: "CUSTOMER",
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return res.json({
      success: true,
      message: "Messages fetched successfully",
      data: {
        conversation,
        messages: formattedMessages,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error("SUPPORT MESSAGES ERROR:", err);
    return sendError(res, err);
  }
});

// --------------------------------------------------
// 9. ADMIN SEND MESSAGE
// POST /admin/support/send-message
// --------------------------------------------------

router.post(
  "/admin/support/send-message",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const {
        conversationId,
        message,
        messageType = "TEXT",
        attachmentUrl,
        attachmentName,
      } = req.body;

      const id = Number(conversationId);

      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID",
        });
      }

      if (!validMessage(message, messageType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid message",
        });
      }

      const conversation = await getConversation(id);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "Conversation is already closed",
        });
      }

      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);

      const participant = await prisma.amigoSupportParticipant.findUnique({
        where: {
          conversationId_adminId: {
            conversationId: id,
            adminId: admin.id,
          },
        },
      });

      const isActiveParticipant = participant?.status === "ACTIVE";

      if (!isPrimaryAdmin && !isActiveParticipant) {
        return res.status(403).json({
          success: false,
          message: "You are not a participant in this conversation",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const savedMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId: id,
            senderType: "ADMIN",
            senderId: admin.id,
            messageType,
            message: message.trim(),
            attachmentUrl: attachmentUrl || null,
            attachmentName: attachmentName || null,
          },
        });

        await tx.amigoSupportConversation.update({
          where: { id },
          data: {
            assignedAdminId: conversation.assignedAdminId || admin.id,
            status: "ACTIVE",
          },
        });

        if (!conversation.assignedAdminId) {
          await tx.amigoSupportAssignment.create({
            data: {
              conversationId: id,
              assignedAdminId: admin.id,
              assignedByAdminId: admin.id,
              note: "Automatically assigned when admin replied",
            },
          });
        }

        await updateConversationLastMessage(tx, id, message.trim(), "ADMIN");

        return savedMessage;
      });

      const io = req.app.get("io");

      if (io) {
        io.to(conversationRoom(id)).emit("support:message", result);

        io.to(SUPPORT_ADMIN_ROOM).emit("support:new-message", {
          conversationId: id,
          message: result,
        });
      } else {
        console.error("Support Socket.IO instance is not initialized");
      }

      return res.status(201).json({
        success: true,
        message: "Message sent successfully",
        data: result,
      });
    } catch (err) {
      return sendError(res, err, "Unable to send message");
    }
  },
);

// --------------------------------------------------
// 10. ADMIN RESOLVE CONVERSATION
// POST /admin/support/resolve
// --------------------------------------------------

router.post("/admin/support/resolve", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    const conversationId = Number(req.body.conversationId);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await getConversation(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (
      conversation.assignedAdminId &&
      conversation.assignedAdminId !== admin.id
    ) {
      return res.status(403).json({
        success: false,
        message: "This conversation is assigned to another admin",
      });
    }

    const updated = await prisma.amigoSupportConversation.update({
      where: { id: conversationId },
      data: {
        status: "RESOLVED",
        resolvedAt: new Date(),
      },
    });

    const io = req.app.get("io");
    if (io) {
      io.to(SUPPORT_ADMIN_ROOM).emit("support:resolved", {
        conversationId,
        conversation: updated,
      });
      io.to(conversationRoom(conversationId)).emit("support:resolved", {
        conversationId,
        conversation: updated,
      });
    }

    return res.json({
      success: true,
      message: "Conversation resolved successfully",
      data: updated,
    });
  } catch (err) {
    return sendError(res, err);
  }
});

router.post("/admin/support/employees", requireAdminAuth, async (req, res) => {
  try {
    const admin = await getAdmin(req);

    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "Regular admin access required",
      });
    }

    return res.json({
      success: true,
      data: {
        employees: await getSupportEmployees(),
      },
    });
  } catch (error) {
    console.error("SUPPORT EMPLOYEE LIST ERROR:", error);
    return res.status(502).json({
      success: false,
      message: "Unable to load employees",
      error: error.message,
    });
  }
});

router.post(
  "/admin/support/assign-employee",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const conversationId = Number(req.body.conversationId);
      const employeeId = String(req.body.employeeId || "").trim();

      if (
        !Number.isInteger(conversationId) ||
        conversationId <= 0 ||
        !employeeId ||
        employeeId.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation or employee ID",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "Cannot raise a ticket for a closed conversation",
        });
      }

      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);
      const currentParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
        });

      if (!isPrimaryAdmin && currentParticipant?.status !== "ACTIVE") {
        return res.status(403).json({
          success: false,
          message: "You are not a participant in this conversation",
        });
      }

      const employees = await getSupportEmployees();
      const employee = employees.find((item) => item.id === employeeId);

      if (!employee) {
        return res.status(404).json({
          success: false,
          message: "Employee not found",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedConversation = await tx.amigoSupportConversation.update({
          where: { id: conversationId },
          data: {
            employeeAssigneeId: employee.id,
            employeeAssigneeName: employee.name,
            employeeAssigneeDepartment: employee.department,
          },
        });
        const systemMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId,
            senderType: "SYSTEM",
            senderId: admin.id,
            messageType: "SYSTEM",
            message: `Ticket raised for ${employee.name} (${employee.department}).`,
          },
        });

        await updateConversationLastMessage(
          tx,
          conversationId,
          systemMessage.message,
          "SYSTEM",
        );

        return { conversation: updatedConversation, systemMessage };
      });

      const io = req.app.get("io");

      if (io) {
        const event = {
          conversationId,
          conversation: result.conversation,
        };
        io.to(SUPPORT_ADMIN_ROOM).emit("support:employee-assigned", event);
        io.to(conversationRoom(conversationId)).emit(
          "support:employee-assigned",
          event,
        );
        io.to(conversationRoom(conversationId)).emit(
          "support:message",
          result.systemMessage,
        );
      }

      try {
        await createSupportEmployeeTask({ admin, conversation, employee });
      } catch (error) {
        console.error("SUPPORT EMPLOYEE TASK CREATE ERROR:", error);
        return res.status(502).json({
          success: false,
          message:
            "Ticket was assigned locally, but employee task creation failed.",
          data: result.conversation,
        });
      }

      return res.json({
        success: true,
        message: "Ticket raised successfully",
        data: result.conversation,
      });
    } catch (error) {
      if (error.message?.startsWith("Employee service")) {
        console.error("SUPPORT EMPLOYEE ASSIGNMENT ERROR:", error);
        return res.status(502).json({
          success: false,
          message: "Unable to verify employee",
        });
      }

      return sendError(res, error, "Unable to raise ticket");
    }
  },
);

router.post(
  "/admin/support/add-participant",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const conversationId = Number(req.body.conversationId);
      const targetAdminId = Number(req.body.adminId);

      if (
        !Number.isInteger(conversationId) ||
        conversationId <= 0 ||
        !Number.isInteger(targetAdminId) ||
        targetAdminId <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation or admin ID",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "Cannot add admins to a closed conversation",
        });
      }

      // Only the primary admin or an active participant can add admins.
      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);

      const currentParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
        });

      const isActiveParticipant = currentParticipant?.status === "ACTIVE";

      if (!isPrimaryAdmin && !isActiveParticipant) {
        return res.status(403).json({
          success: false,
          message: "Only conversation participants can add admins",
        });
      }

      const targetAdmin = await prisma.user.findFirst({
        where: {
          id: targetAdminId,
          isActive: true,
        },
        include: {
          role: true,
        },
      });

      if (!targetAdmin) {
        return res.status(404).json({
          success: false,
          message: "Admin not found or disabled",
        });
      }

      if (targetAdminId === Number(conversation.assignedAdminId)) {
        return res.status(409).json({
          success: false,
          message: "This admin is already the primary admin",
        });
      }

      const existingParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: targetAdminId,
            },
          },
        });

      if (existingParticipant?.status === "ACTIVE") {
        return res.status(409).json({
          success: false,
          message: "This admin is already participating",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        let participant;

        if (existingParticipant) {
          participant = await tx.amigoSupportParticipant.update({
            where: {
              id: existingParticipant.id,
            },
            data: {
              status: "ACTIVE",
              role: "MEMBER",
              addedByAdminId: admin.id,
              removedByAdminId: null,
              joinedAt: new Date(),
              leftAt: null,
            },
          });
        } else {
          participant = await tx.amigoSupportParticipant.create({
            data: {
              conversationId,
              adminId: targetAdminId,
              addedByAdminId: admin.id,
              role: "MEMBER",
              status: "ACTIVE",
            },
          });
        }

        const systemMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId,
            senderType: "SYSTEM",
            senderId: admin.id,
            messageType: "SYSTEM",
            message: `${targetAdmin.name} joined the conversation.`,
          },
        });

        await updateConversationLastMessage(
          tx,
          conversationId,
          `${targetAdmin.name} joined the conversation.`,
          "SYSTEM",
        );

        return {
          participant,
          systemMessage,
        };
      });

      const io = req.app.get("io");

      if (io) {
        io.to(adminPersonalRoom(targetAdminId)).emit(
          "support:participant-added",
          {
            conversationId,
            participant: {
              id: result.participant.id,
              adminId: targetAdmin.id,
              name: targetAdmin.name,
              email: targetAdmin.email,
              role: result.participant.role,
              status: result.participant.status,
            },
          },
        );

        // Notify everyone currently inside the conversation.
        io.to(conversationRoom(conversationId)).emit(
          "support:participant-added",
          {
            conversationId,
            participant: {
              id: result.participant.id,
              adminId: targetAdmin.id,
              name: targetAdmin.name,
              email: targetAdmin.email,
              role: result.participant.role,
              status: result.participant.status,
            },
          },
        );

        io.to(conversationRoom(conversationId)).emit(
          "support:message",
          result.systemMessage,
        );
      }

      return res.status(201).json({
        success: true,
        message: "Admin added to conversation successfully",
        data: {
          participant: result.participant,
          systemMessage: result.systemMessage,
        },
      });
    } catch (err) {
      console.error("ADD SUPPORT PARTICIPANT ERROR:", err);
      return sendError(res, err, "Unable to add admin");
    }
  },
);

router.post(
  "/admin/support/participants",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const conversationId = Number(req.body.conversationId);

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);

      const currentParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
        });

      const isActiveParticipant = currentParticipant?.status === "ACTIVE";

      if (!isPrimaryAdmin && !isActiveParticipant) {
        return res.status(403).json({
          success: false,
          message: "You are not a participant in this conversation",
        });
      }

      // Fetch active participants
      const participants = await prisma.amigoSupportParticipant.findMany({
        where: {
          conversationId,
          status: "ACTIVE",
        },
        include: {
          admin: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          addedBy: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: {
          joinedAt: "asc",
        },
      });

      // Fetch primary admin separately
      let primaryAdmin = null;

      if (conversation.assignedAdminId) {
        primaryAdmin = await prisma.user.findUnique({
          where: {
            id: Number(conversation.assignedAdminId),
          },
          select: {
            id: true,
            name: true,
            email: true,
          },
        });
      }

      // Build final participant list
      const finalParticipants = [];

      if (primaryAdmin) {
        finalParticipants.push({
          id: `primary-${primaryAdmin.id}`,
          conversationId,
          adminId: primaryAdmin.id,
          role: "PRIMARY",
          status: "ACTIVE",
          admin: primaryAdmin,
          addedBy: null,
          joinedAt: conversation.createdAt,
          leftAt: null,
        });
      }

      // Add other active participants, avoiding primary duplication
      participants.forEach((participant) => {
        if (
          Number(participant.adminId) !== Number(conversation.assignedAdminId)
        ) {
          finalParticipants.push({
            ...participant,
            role: "MEMBER",
          });
        }
      });

      return res.json({
        success: true,
        message: "Participants fetched successfully",
        data: finalParticipants,
      });
    } catch (err) {
      console.error("SUPPORT PARTICIPANTS ERROR:", err);
      return sendError(res, err);
    }
  },
);
router.post(
  "/admin/support/remove-participant",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized admin",
        });
      }

      const conversationId = Number(req.body.conversationId);
      const targetAdminId = Number(req.body.adminId);

      if (
        !Number.isInteger(conversationId) ||
        conversationId <= 0 ||
        !Number.isInteger(targetAdminId) ||
        targetAdminId <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Valid conversationId and adminId are required",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "This conversation is already closed",
        });
      }

      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);

      const requesterParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
        });

      const isActiveParticipant = requesterParticipant?.status === "ACTIVE";

      if (!isPrimaryAdmin && !isActiveParticipant) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to manage this conversation",
        });
      }

      if (Number(conversation.assignedAdminId) === targetAdminId) {
        return res.status(400).json({
          success: false,
          message: "The primary admin cannot be removed",
        });
      }

      const targetParticipant = await prisma.amigoSupportParticipant.findUnique(
        {
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: targetAdminId,
            },
          },
          include: {
            admin: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      );

      if (!targetParticipant || targetParticipant.status !== "ACTIVE") {
        return res.status(404).json({
          success: false,
          message: "Active participant not found",
        });
      }

      const systemText = `${targetParticipant.admin.name} was removed from the conversation.`;

      const result = await prisma.$transaction(async (tx) => {
        const participant = await tx.amigoSupportParticipant.update({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: targetAdminId,
            },
          },
          data: {
            status: "REMOVED",
            removedByAdminId: admin.id,
            leftAt: new Date(),
          },
        });

        const systemMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId,
            senderType: "SYSTEM",
            senderId: admin.id,
            messageType: "SYSTEM",
            message: systemText,
          },
        });

        await updateConversationLastMessage(
          tx,
          conversationId,
          systemText,
          "SYSTEM",
        );

        return { participant, systemMessage };
      });

      const io = req.app.get("io");

      if (io) {
        // Notify everyone currently in the conversation.
        io.to(conversationRoom(conversationId)).emit(
          "support:participant-removed",
          {
            conversationId,
            adminId: targetAdminId,
          },
        );

        io.to(conversationRoom(conversationId)).emit(
          "support:message",
          result.systemMessage,
        );

        // Remove all active socket sessions belonging to this admin
        // from this conversation room.
        await io
          .in(adminPersonalRoom(targetAdminId))
          .socketsLeave(conversationRoom(conversationId));
      }

      return res.json({
        success: true,
        message: "Admin removed from conversation successfully",
        data: result,
      });
    } catch (error) {
      console.error("REMOVE SUPPORT PARTICIPANT ERROR:", error);
      return sendError(res, error, "Failed to remove participant");
    }
  },
);

router.post(
  "/admin/support/leave-conversation",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized admin",
        });
      }

      const conversationId = Number(req.body.conversationId);

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid conversationId is required",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      if (["RESOLVED", "CLOSED"].includes(conversation.status)) {
        return res.status(400).json({
          success: false,
          message: "This conversation is already closed",
        });
      }

      if (Number(conversation.assignedAdminId) === Number(admin.id)) {
        return res.status(400).json({
          success: false,
          message:
            "The primary admin cannot leave. Transfer primary assignment first.",
        });
      }

      const participant = await prisma.amigoSupportParticipant.findUnique({
        where: {
          conversationId_adminId: {
            conversationId,
            adminId: admin.id,
          },
        },
        include: {
          admin: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!participant || participant.status !== "ACTIVE") {
        return res.status(403).json({
          success: false,
          message: "You are not an active participant in this conversation",
        });
      }

      const systemText = `${admin.name} left the conversation.`;

      const result = await prisma.$transaction(async (tx) => {
        const updatedParticipant = await tx.amigoSupportParticipant.update({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
          data: {
            status: "LEFT",
            leftAt: new Date(),
          },
        });

        const systemMessage = await tx.amigoSupportMessage.create({
          data: {
            conversationId,
            senderType: "SYSTEM",
            senderId: admin.id,
            messageType: "SYSTEM",
            message: systemText,
          },
        });

        await updateConversationLastMessage(
          tx,
          conversationId,
          systemText,
          "SYSTEM",
        );

        return { participant: updatedParticipant, systemMessage };
      });

      const io = req.app.get("io");

      if (io) {
        io.to(conversationRoom(conversationId)).emit(
          "support:participant-left",
          {
            conversationId,
            adminId: admin.id,
          },
        );

        io.to(conversationRoom(conversationId)).emit(
          "support:message",
          result.systemMessage,
        );

        await io
          .in(adminPersonalRoom(admin.id))
          .socketsLeave(conversationRoom(conversationId));
      }

      return res.json({
        success: true,
        message: "You left the conversation successfully",
        data: result,
      });
    } catch (error) {
      console.error("LEAVE SUPPORT CONVERSATION ERROR:", error);
      return sendError(res, error, "Failed to leave conversation");
    }
  },
);

router.post(
  "/admin/support/available-admins",
  requireAdminAuth,
  async (req, res) => {
    try {
      const admin = await getAdmin(req);

      if (!admin) {
        return res.status(403).json({
          success: false,
          message: "Regular admin access required",
        });
      }

      const conversationId = Number(req.body.conversationId);
      const search = String(req.body.search || "").trim();

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid conversation ID",
        });
      }

      const conversation = await getConversation(conversationId);

      if (!conversation) {
        return res.status(404).json({
          success: false,
          message: "Conversation not found",
        });
      }

      const currentParticipant =
        await prisma.amigoSupportParticipant.findUnique({
          where: {
            conversationId_adminId: {
              conversationId,
              adminId: admin.id,
            },
          },
        });

      const isPrimaryAdmin =
        Number(conversation.assignedAdminId) === Number(admin.id);

      if (!isPrimaryAdmin && currentParticipant?.status !== "ACTIVE") {
        return res.status(403).json({
          success: false,
          message: "You are not a participant in this conversation",
        });
      }

      const existingParticipants =
        await prisma.amigoSupportParticipant.findMany({
          where: {
            conversationId,
            status: "ACTIVE",
          },
          select: {
            adminId: true,
          },
        });

      const excludedAdminIds = [
        ...existingParticipants.map((item) => item.adminId),
        ...(conversation.assignedAdminId
          ? [Number(conversation.assignedAdminId)]
          : []),
      ];

      const availableAdmins = await prisma.user.findMany({
        where: {
          isActive: true,
          id: {
            notIn: excludedAdminIds,
          },
          ...(search
            ? {
                OR: [
                  {
                    name: {
                      contains: search,
                      mode: "insensitive",
                    },
                  },
                  {
                    email: {
                      contains: search,
                      mode: "insensitive",
                    },
                  },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
        orderBy: {
          name: "asc",
        },
        take: 20,
      });

      return res.json({
        success: true,
        message: "Available admins fetched successfully",
        data: availableAdmins,
      });
    } catch (err) {
      console.error("AVAILABLE SUPPORT ADMINS ERROR:", err);
      return sendError(res, err);
    }
  },
);

module.exports = router;
