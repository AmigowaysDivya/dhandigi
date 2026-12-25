const jwt = require("jsonwebtoken");
const prisma = require("../prisma");

const SUPPORT_ADMIN_ROOM = "support_admins";

const conversationRoom = (conversationId) =>
  `support_conversation_${conversationId}`;
const customerPersonalRoom = (customerId) => `support_customer_${customerId}`;
const adminPersonalRoom = (adminId) => `support_admin_${adminId}`;

const getToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  const headerToken = socket.handshake.headers?.authorization;

  const token = authToken || headerToken;

  if (!token) return null;

  return token.startsWith("Bearer ") ? token.split(" ")[1] : token;
};

// Authenticate customer or regular admin.
const authenticateSocket = async (socket, next) => {
  try {

    const token = getToken(socket);

    if (!token) {
      return next(new Error("Authentication token required"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Customer authentication
    if (decoded.type === "app_user") {
      const user = await prisma.amigoUsers.findUnique({
        where: { id: Number(decoded.userId) },
      });

      if (!user || String(user.status) !== "1") {
        return next(new Error("Customer account not found or disabled"));
      }

      const testUser = await prisma.amigoTestAccount.findUnique({
        where: { userId: user.id },
      });

      const isActiveTestUser = testUser?.isActive === true;

      if (
        !isActiveTestUser &&
        (!decoded.sessionId ||
          !user.activeSessionId ||
          decoded.sessionId !== user.activeSessionId)
      ) {
        return next(new Error("SESSION_REPLACED"));
      }

      socket.data.auth = {
        type: "customer",
        id: user.id,
      };

      return next();
    }

    // Employee tokens are not supported.
    if (decoded.type === "employee") {
      return next(new Error("Employee socket access is not enabled"));
    }

    // Regular admin authentication - actual admin table is User.
    if (!decoded.id) {
      return next(new Error("Invalid admin token"));
    }

    const admin = await prisma.user.findUnique({
      where: {
        id: Number(decoded.id),
      },
      include: {
        role: true,
      },
    });

    if (!admin || admin.isActive !== true) {
      return next(new Error("Admin account not found or disabled"));
    }

    socket.data.auth = {
      type: "admin",
      id: admin.id,
    };

    return next();
  } catch (error) {
    console.error("Support socket authentication error:", error.message);

    return next(new Error("Socket authentication failed"));
  }
};

const setupSupportChatSocket = (io) => {
  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    const currentUser = socket.data.auth;

    console.log(
      `Support socket connected: ${currentUser.type} ${currentUser.id}`,
    );

    // Every authenticated admin joins notification rooms.
   if (currentUser.type === "admin") {
      socket.join(SUPPORT_ADMIN_ROOM);
      socket.join(adminPersonalRoom(currentUser.id));
    }

    if (currentUser.type === "customer") {
      socket.join(customerPersonalRoom(currentUser.id));

      prisma.amigoSupportConversation
        .findMany({
          where: {
            customerId: currentUser.id,
            status: { in: ["WAITING", "ASSIGNED", "ACTIVE"] },
          },
          select: { id: true },
        })
        .then((rows) =>
          rows.forEach((c) => socket.join(conversationRoom(c.id))),
        )
        .catch((e) => console.error("Customer auto-join error:", e));
    }

    // Join a particular support conversation.
    socket.on("support:join", async (payload = {}, callback) => {
       console.log("support:join received", payload, typeof callback);
      try {
        const conversationId = Number(payload.conversationId);

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
          return callback?.({
            success: false,
            message: "Invalid conversation ID",
          });
        }

        const conversation = await prisma.amigoSupportConversation.findUnique({
          where: { id: conversationId },
          select: {
            id: true,
            customerId: true,
            assignedAdminId: true,
          },
        });

        if (!conversation) {
          return callback?.({
            success: false,
            message: "Conversation not found",
          });
        }

        // Customer can join only their own conversation.
        if (currentUser.type === "customer") {
          if (conversation.customerId !== currentUser.id) {
            return callback?.({
              success: false,
              message: "You are not authorized for this conversation",
            });
          }
        }

        // Admin can join only if primary admin or active participant.
     if (currentUser.type === "admin") {
  const isPrimaryAdmin =
    Number(conversation.assignedAdminId) === Number(currentUser.id);
  const isUnassigned = !conversation.assignedAdminId;

  let isActiveParticipant = false;

  if (!isPrimaryAdmin && !isUnassigned) {
    const participant = await prisma.amigoSupportParticipant.findUnique({
      where: {
        conversationId_adminId: {
          conversationId,
          adminId: currentUser.id,
        },
      },
      select: { status: true },
    });
    isActiveParticipant = participant?.status === "ACTIVE";
  }

  if (!isPrimaryAdmin && !isUnassigned && !isActiveParticipant) {
    return callback?.({
      success: false,
      message: "You are not a participant in this conversation",
    });
  }
}

        const room = conversationRoom(conversationId);

        await socket.join(room);

        return callback?.({
          success: true,
          message: "Joined support conversation",
          conversationId,
        });
      } catch (error) {
        console.error("Support join error:", error);

        return callback?.({
          success: false,
          message: "Unable to join conversation",
        });
      }
    });

    // Leave a conversation.
    socket.on("support:leave", async (payload = {}, callback) => {
      try {
        const conversationId = Number(payload.conversationId);

        if (!Number.isInteger(conversationId) || conversationId <= 0) {
          return callback?.({
            success: false,
            message: "Invalid conversation ID",
          });
        }

        const room = conversationRoom(conversationId);

        // Only leave a room this socket has already joined.
        if (!socket.rooms.has(room)) {
          return callback?.({
            success: false,
            message: "You have not joined this conversation",
          });
        }

        await socket.leave(room);

        return callback?.({
          success: true,
          message: "Left support conversation",
        });
      } catch (error) {
        console.error("Support leave error:", error);

        return callback?.({
          success: false,
          message: "Unable to leave conversation",
        });
      }
    });

    // Typing indicator.
    socket.on("support:typing", (payload = {}) => {
      const conversationId = Number(payload.conversationId);
      const isTyping = Boolean(payload.isTyping);

      if (!Number.isInteger(conversationId) || conversationId <= 0) {
        return;
      }

      const room = conversationRoom(conversationId);

      // Only joined members can send typing events.
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit("support:typing", {
        conversationId,
        senderType: currentUser.type,
        senderId: currentUser.id,
        isTyping,
      });
    });

    socket.on("disconnect", (reason) => {
      console.log(
        `Support socket disconnected: ${currentUser.type} ${currentUser.id}`,
        reason,
      );
    });
  });
};

module.exports = {
  setupSupportChatSocket,
  SUPPORT_ADMIN_ROOM,
  conversationRoom,
  adminPersonalRoom,
    customerPersonalRoom,   // NEW
};
