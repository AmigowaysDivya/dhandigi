const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAppUserAuth } = require("../middleware/mobappAuth");

// --------------------------------------------------
// DATE FORMATTER (IST)
// --------------------------------------------------
function getTicketDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  return `${values.day}${values.month}${String(values.year).slice(-2)}`;
}

// --------------------------------------------------
// GENERATE TICKET ID FROM PREFIX CONFIGURATION
// --------------------------------------------------
function buildTicketId(config, number) {
  const formats = Array.isArray(config.orderFormat) ? config.orderFormat : [];

  const separators = Array.isArray(config.orderSeparators)
    ? config.orderSeparators
    : [];

  const values = {
    prefix: config.prefix || "",
    "date-month-year": getTicketDate(),
    autoincrementnumber: String(number),
    suffix: config.suffix || "",
  };

  const output = [];

  formats.forEach((format, index) => {
    const key = String(format || "").toLowerCase();

    if (!key || key === "none") return;

    const value = values[key];

    if (value === undefined || value === "") return;

    output.push(value);

    const separator = separators[index];

    const hasNextComponent = formats.slice(index + 1).some((next) => {
      const nextKey = String(next || "").toLowerCase();

      return (
        nextKey !== "" &&
        nextKey !== "none" &&
        values[nextKey] !== undefined &&
        values[nextKey] !== ""
      );
    });

    if (
      hasNextComponent &&
      separator &&
      String(separator).toUpperCase() !== "NONE"
    ) {
      output.push(String(separator));
    }
  });

  return output.join("");
}

async function createTicketListWithPrefix({ userId, ticket }) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const config = await tx.amigoChitOrderPrefix.findFirst({
            where: {
              titleValue: "ticket-list",
            },
            orderBy: {
              id: "asc",
            },
          });

          if (!config) {
            const error = new Error(
              'Prefix configuration "ticket-list" was not found.',
            );
            error.statusCode = 404;
            throw error;
          }

          const startingNumber = Number.parseInt(
            String(config.startingNumber),
            10,
          );

          if (!Number.isSafeInteger(startingNumber) || startingNumber < 1) {
            throw new Error("Invalid ticket starting number.");
          }

          const updatedConfig = await tx.amigoChitOrderPrefix.update({
            where: { id: config.id },
            data: {
              currentNumber: {
                increment: 1,
              },
            },
          });

          const nextNumber = Math.max(
            Number(updatedConfig.currentNumber),
            startingNumber,
          );

          if (Number(updatedConfig.currentNumber) < startingNumber) {
            await tx.amigoChitOrderPrefix.update({
              where: { id: config.id },
              data: {
                currentNumber: nextNumber,
              },
            });
          }

          const referenceNo = buildTicketId(config, nextNumber);

          if (!referenceNo) {
            throw new Error(
              "Could not generate ticket reference. Check prefix configuration.",
            );
          }

          return await tx.amigoTicketList.create({
            data: {
              userId,
              referenceNo,
              category: ticket.ticketCategory.title,
              subject: ticket.subject,
              status: "AWAITING_AGENT",
              ticket: {
                connect: {
                  id: ticket.id,
                },
              },
            },
            include: {
              ticket: {
                select: {
                  id: true,
                  description: true,
                  ticketCategoryId: true,
                  ticketCategory: {
                    select: {
                      id: true,
                      title: true,
                    },
                  },
                },
              },
            },
          });
        },
        {
          isolationLevel: "Serializable",
        },
      );
    } catch (error) {
      if (error.code === "P2034" && attempt < 3) {
        continue;
      }

      throw error;
    }
  }

  throw new Error("Could not generate ticket reference. Please try again.");
}

// ----------------------------------------------------
// 1. APP TICKET CATEGORY
// POST /app-ticket-category
// ----------------------------------------------------

router.post("/app-ticket-category", requireAppUserAuth, async (req, res) => {
  try {
    const data = await prisma.amigoTicketCategory.findMany({
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        description: true,
        image: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket categories fetched successfully",
      data,
    });
  } catch (error) {
    console.error("App ticket category error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket categories",
    });
  }
});

// ----------------------------------------------------
// 2. APP TICKET DETAILS
// POST /app-ticket-details
// Body: { category_id: 1 }
// ----------------------------------------------------

router.post("/app-ticket-details", requireAppUserAuth, async (req, res) => {
  try {
    const categoryId = Number(req.body.category_id);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid category_id is required",
      });
    }

    const category = await prisma.amigoTicketCategory.findUnique({
      where: { id: categoryId },
      select: { id: true, title: true },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Ticket category not found",
      });
    }

    const data = await prisma.amigoTicket.findMany({
      where: { ticketCategoryId: categoryId },
      select: {
        id: true,
        subject: true,
        description: true,
        ticketCategoryId: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket details fetched successfully",
      category,
      data,
    });
  } catch (error) {
    console.error("App ticket details error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket details",
    });
  }
});

// ----------------------------------------------------
// 3. APP TICKET SUBMIT
// POST /app-ticket-submit
// Body: { ticket_id: 1 }
// ----------------------------------------------------

router.post("/app-ticket-submit", requireAppUserAuth, async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const ticketId = Number(req.body.ticket_id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id is required",
      });
    }

    if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket_id is required",
      });
    }

    const ticket = await prisma.amigoTicket.findUnique({
      where: { id: ticketId },
      include: {
        ticketCategory: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    const data = await createTicketListWithPrefix({
      userId,
      ticket,
    });

    return res.status(201).json({
      success: true,
      message: "Ticket submitted successfully",
      data,
    });
  } catch (error) {
    console.error("App ticket submit error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message:
        error.statusCode === 404 ? error.message : "Failed to submit ticket",
    });
  }
});

// ----------------------------------------------------
// 4. APP TICKET DETAIL GET
// POST /app-ticket-detail-get
// Body: { id: 1 }
// ----------------------------------------------------

router.post("/app-ticket-detail-get", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const id = Number(req.body.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id is required",
      });
    }

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid id is required",
      });
    }

    const data = await prisma.amigoTicketList.findFirst({
      where: {
        id,
        userId,
      },
      include: {
        ticket: {
          select: {
            id: true,
            description: true,
            ticketCategoryId: true,
            ticketCategory: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
    });

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Submitted ticket not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Submitted ticket fetched successfully",
      data,
    });
  } catch (error) {
    console.error("App ticket detail get error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch submitted ticket",
    });
  }
});

// ----------------------------------------------------
// 5. APP TICKET LIST
// POST /app-ticket-list
// ----------------------------------------------------

router.post("/app-ticket-list", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id is required",
      });
    }

    const data = await prisma.amigoTicketList.findMany({
      where: { userId },
      include: {
        ticket: {
          select: {
            id: true,
            description: true,
            ticketCategoryId: true,
            ticketCategory: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      message: "Submitted tickets fetched successfully",
      data,
    });
  } catch (error) {
    console.error("App ticket list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch submitted tickets",
    });
  }
});

// ----------------------------------------------------
// 6. APP TICKET CANCEL
// POST /app-ticket-cancel
// Body: { id: 1 }
// ----------------------------------------------------

router.post("/app-ticket-cancel", async (req, res) => {
  try {
    const userId = Number(req.body.user_id);
    const id = Number(req.body.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id is required",
      });
    }

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid id is required",
      });
    }

    const existingTicket = await prisma.amigoTicketList.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!existingTicket) {
      return res.status(404).json({
        success: false,
        message: "Submitted ticket not found",
      });
    }

    if (existingTicket.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Ticket is already cancelled",
      });
    }

    if (existingTicket.status === "RESOLVED") {
      return res.status(400).json({
        success: false,
        message: "Resolved tickets cannot be cancelled",
      });
    }

    const result = await prisma.amigoTicketList.updateMany({
      where: {
        id,
        userId,
        status: {
          in: ["AWAITING_AGENT", "IN_PROGRESS"],
        },
      },
      data: {
        status: "CANCELLED",
      },
    });

    if (result.count === 0) {
      return res.status(400).json({
        success: false,
        message: "Ticket cannot be cancelled in its current status",
      });
    }

    const data = await prisma.amigoTicketList.findFirst({
      where: {
        id,
        userId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket cancelled successfully",
      data,
    });
  } catch (error) {
    console.error("App ticket cancel error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel ticket",
    });
  }
});

module.exports = router;
