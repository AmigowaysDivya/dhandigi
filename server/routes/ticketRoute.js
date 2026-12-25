const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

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

async function createTicketListWithPrefix({
  userId,
  ticket = null,
  ticketData = null,
}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          let ticketRecord = ticket;

          // Admin flow: create a new ticket from submitted details.
          if (ticketData) {
            const category = await tx.amigoTicketCategory.findUnique({
              where: {
                id: ticketData.ticketCategoryId,
              },
              select: {
                id: true,
                title: true,
              },
            });

            if (!category) {
              const error = new Error("Ticket category not found.");
              error.statusCode = 404;
              throw error;
            }

            ticketRecord = await tx.amigoTicket.create({
              data: {
                subject: ticketData.subject,
                description: ticketData.description,
                ticketCategoryId: category.id,
              },
              include: {
                ticketCategory: {
                  select: {
                    id: true,
                    title: true,
                  },
                },
              },
            });
          }

          if (!ticketRecord?.id || !ticketRecord?.ticketCategory?.title) {
            throw new Error("Valid ticket details are required.");
          }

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
            where: {
              id: config.id,
            },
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
              where: {
                id: config.id,
              },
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
              ticketId: ticketRecord.id,
              category: ticketRecord.ticketCategory.title,
              subject: ticketRecord.subject,
              status: ticketData?.status || "AWAITING_AGENT",
              estimatedReview: ticketData?.estimatedReview || null,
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

const { getImageUrl } = require("../middleware/upload");
// Change this import path to your existing middleware file.

// --------------------------------------------------
// LIST TICKET CATEGORIES
// POST /ticket-category/list
// --------------------------------------------------
router.post("/ticket-category/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      status,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const searchText = String(search || "").trim();

    const where = {};

    if (searchText) {
      where.OR = [
        {
          title: {
            contains: searchText,
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: searchText,
            mode: "insensitive",
          },
        },
      ];
    }

    // Optional status filter: 1 = Active, 0 = Inactive.
    if (status !== undefined && status !== null && status !== "") {
      const parsedStatus = Number(status);

      if (![0, 1].includes(parsedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be 0 or 1",
        });
      }

      where.status = parsedStatus;
    }

    const allowedSortFields = [
      "id",
      "title",
      "status",
      "createdAt",
      "updatedAt",
    ];

    const safeSortField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";

    const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

    const [categories, totalCount] = await Promise.all([
      prisma.amigoTicketCategory.findMany({
        where,
        orderBy: {
          [safeSortField]: safeSortOrder,
        },
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),

      prisma.amigoTicketCategory.count({ where }),
    ]);

    const data = categories.map((category) => ({
      ...category,
      imageUrl: getImageUrl(category.image, "ticket-categories"),
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page: currentPage,
        limit: pageSize,
        totalCount,
        totalPages: Math.ceil(totalCount / pageSize),
      },
    });
  } catch (error) {
    console.error("Failed to fetch ticket categories:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket categories",
    });
  }
});

// --------------------------------------------------
// GET SINGLE TICKET CATEGORY
// POST /ticket-category/get
// --------------------------------------------------
router.post("/ticket-category/get", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid category ID is required",
      });
    }

    const category = await prisma.amigoTicketCategory.findUnique({
      where: { id },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Ticket category not found",
      });
    }

    const data = {
      ...category,
      imageUrl: getImageUrl(category.image, "ticket-categories"),
    };

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Failed to fetch ticket category:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket category",
    });
  }
});

const { uploadFile } = require("../middleware/upload");
// Change "../middleware/upload" to the actual path of your existing
// middleware file. Do not create a second upload middleware.

const ticketCategoryUpload = uploadFile("ticket-categories", "image").single(
  "image",
);

// --------------------------------------------------
// CREATE / UPDATE TICKET CATEGORY
// POST /ticket-category/save
// Content-Type: multipart/form-data
// --------------------------------------------------
router.post(
  "/ticket-category/save",
  requireAdminAuth,
  (req, res, next) => {
    ticketCategoryUpload(req, res, (uploadError) => {
      if (uploadError) {
        return res.status(400).json({
          success: false,
          message: uploadError.message || "Image upload failed",
        });
      }

      next();
    });
  },
  async (req, res) => {
    try {
      const { id, title, description = "", status } = req.body;

      const cleanTitle = String(title || "").trim();
      const cleanDescription = String(description || "").trim();

      if (!cleanTitle) {
        return res.status(400).json({
          success: false,
          message: "Category title is required",
        });
      }

      if (cleanTitle.length > 150) {
        return res.status(400).json({
          success: false,
          message: "Category title cannot exceed 150 characters",
        });
      }

      // Default to active when status is omitted on creation.
      let parsedStatus = 1;

      if (status !== undefined && status !== null && status !== "") {
        parsedStatus = Number(status);

        if (![0, 1].includes(parsedStatus)) {
          return res.status(400).json({
            success: false,
            message: "Status must be 0 or 1",
          });
        }
      }

      const isUpdate = id !== undefined && id !== null && id !== "";
      let data;

      if (isUpdate) {
        const categoryId = Number(id);

        if (!Number.isInteger(categoryId) || categoryId <= 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid category ID",
          });
        }

        const existing = await prisma.amigoTicketCategory.findUnique({
          where: { id: categoryId },
        });

        if (!existing) {
          return res.status(404).json({
            success: false,
            message: "Ticket category not found",
          });
        }

        data = await prisma.amigoTicketCategory.update({
          where: { id: categoryId },
          data: {
            title: cleanTitle,
            description: cleanDescription || null,
            image: req.file ? req.file.filename : existing.image,

            // Preserve the existing status if not supplied.
            ...(status !== undefined &&
              status !== null &&
              status !== "" && {
                status: parsedStatus,
              }),
          },
        });
      } else {
        if (!req.file) {
          return res.status(400).json({
            success: false,
            message: "Category image is required",
          });
        }

        data = await prisma.amigoTicketCategory.create({
          data: {
            title: cleanTitle,
            description: cleanDescription || null,
            image: req.file.filename,
            status: parsedStatus,
          },
        });
      }

      return res.status(200).json({
        success: true,
        message: isUpdate
          ? "Ticket category updated successfully"
          : "Ticket category created successfully",
        data: {
          ...data,
          imageUrl: getImageUrl(data.image, "ticket-categories"),
        },
      });
    } catch (error) {
      console.error("Failed to save ticket category:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to save ticket category",
      });
    }
  },
);

// --------------------------------------------------
// DELETE TICKET CATEGORY
// POST /ticket-category/delete
// --------------------------------------------------
router.post("/ticket-category/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid category ID is required",
      });
    }

    const existing = await prisma.amigoTicketCategory.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            tickets: true,
          },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Ticket category not found",
      });
    }

    if (existing._count.tickets > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete this category because tickets are linked to it",
      });
    }

    await prisma.amigoTicketCategory.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket category deleted successfully",
    });
  } catch (error) {
    console.error("Failed to delete ticket category:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete ticket category",
    });
  }
});

const SORT_FIELDS = ["id", "subject", "status", "createdAt", "updatedAt"];

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// -----------------------------------------------------
// POST /ticket/list
// -----------------------------------------------------
router.post("/ticket/list", requireAdminAuth, async (req, res) => {
  try {
    const page = parsePositiveInt(req.body.page, 1);
    const limit = Math.min(parsePositiveInt(req.body.limit, 10), 100);

    const search = String(req.body.search || "").trim();
    const categoryId = req.body.categoryId ?? req.body.ticketCategoryId;
    const status = req.body.status;
    const fromDate = String(req.body.fromDate || "").trim();
    const toDate = String(req.body.toDate || "").trim();

    const sortField = SORT_FIELDS.includes(req.body.sortField)
      ? req.body.sortField
      : "createdAt";

    const sortOrder =
      String(req.body.sortOrder).toLowerCase() === "asc" ? "asc" : "desc";

    const where = {};

    // Search by subject or description.
    if (search) {
      where.OR = [
        {
          subject: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          description: {
            contains: search,
            mode: "insensitive",
          },
        },
      ];
    }

    // Filter by ticket category.
    if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
      const parsedCategoryId = Number(categoryId);

      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket category ID",
        });
      }

      where.ticketCategoryId = parsedCategoryId;
    }

    // Filter by status: 1 = Active, 0 = Inactive.
    if (status !== undefined && status !== null && status !== "") {
      const parsedStatus = Number(status);

      if (![0, 1].includes(parsedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be 0 or 1",
        });
      }

      where.status = parsedStatus;
    }

    // Validate YYYY-MM-DD dates.
    const isValidDate = (value) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
      }

      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    };

    if (fromDate && !isValidDate(fromDate)) {
      return res.status(400).json({
        success: false,
        message: "Invalid fromDate. Use YYYY-MM-DD format.",
      });
    }

    if (toDate && !isValidDate(toDate)) {
      return res.status(400).json({
        success: false,
        message: "Invalid toDate. Use YYYY-MM-DD format.",
      });
    }

    if (fromDate && toDate && fromDate > toDate) {
      return res.status(400).json({
        success: false,
        message: "fromDate cannot be later than toDate.",
      });
    }

    // Filter createdAt using India Standard Time (UTC+05:30).
    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        where.createdAt.gte = new Date(`${fromDate}T00:00:00.000+05:30`);
      }

      if (toDate) {
        const nextDay = new Date(`${toDate}T00:00:00.000+05:30`);

        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        where.createdAt.lt = nextDay;
      }
    }

    const [data, totalCount] = await Promise.all([
      prisma.amigoTicket.findMany({
        where,
        include: {
          ticketCategory: {
            select: {
              id: true,
              title: true,
              status: true,
            },
          },
        },
        orderBy: {
          [sortField]: sortOrder,
        },
        skip: (page - 1) * limit,
        take: limit,
      }),

      prisma.amigoTicket.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error) {
    console.error("Ticket list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch tickets",
    });
  }
});

// -----------------------------------------------------
// POST /ticket/get
// Body: { id }
// -----------------------------------------------------
router.post("/ticket/get", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket ID is required",
      });
    }

    const ticket = await prisma.amigoTicket.findUnique({
      where: { id },
      include: {
        ticketCategory: {
          select: {
            id: true,
            title: true,
            status: true,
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

    return res.status(200).json({
      success: true,
      data: ticket,
    });
  } catch (error) {
    console.error("Ticket get error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket",
    });
  }
});

// -----------------------------------------------------
// POST /ticket/save
// Supports both create and update.
// Body: id (optional), subject, description,
//       ticketCategoryId, status (optional)
// -----------------------------------------------------
router.post("/ticket/save", requireAdminAuth, async (req, res) => {
  try {
    const { id, subject, description, status } = req.body;

    const categoryIdValue =
      req.body.ticketCategoryId ?? req.body.ticket_category_id;

    const cleanSubject = String(subject || "").trim();
    const cleanDescription = String(description || "").trim();

    if (!cleanSubject) {
      return res.status(400).json({
        success: false,
        message: "Subject is required",
      });
    }

    if (cleanSubject.length > 255) {
      return res.status(400).json({
        success: false,
        message: "Subject cannot exceed 255 characters",
      });
    }

    if (!cleanDescription) {
      return res.status(400).json({
        success: false,
        message: "Description is required",
      });
    }

    const categoryId = Number(categoryIdValue);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket category is required",
      });
    }

    const isUpdate = id !== undefined && id !== null && id !== "";

    let ticketId = null;

    if (isUpdate) {
      ticketId = Number(id);

      if (!Number.isInteger(ticketId) || ticketId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid ticket ID is required",
        });
      }
    }

    // Validate status only when supplied.
    let parsedStatus;

    if (status !== undefined && status !== null && status !== "") {
      parsedStatus = Number(status);

      if (![0, 1].includes(parsedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Status must be 0 or 1",
        });
      }
    }

    // Confirm the ticket exists when updating.
    let existingTicket = null;

    if (isUpdate) {
      existingTicket = await prisma.amigoTicket.findUnique({
        where: { id: ticketId },
        select: {
          id: true,
          status: true,
          ticketCategoryId: true,
        },
      });

      if (!existingTicket) {
        return res.status(404).json({
          success: false,
          message: "Ticket not found",
        });
      }
    }

    // Validate the selected category.
    const category = await prisma.amigoTicketCategory.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        status: true,
      },
    });

    if (!category) {
      return res.status(400).json({
        success: false,
        message: "Ticket category not found",
      });
    }

    // Do not assign an inactive category to a new ticket or
    // switch an existing ticket to an inactive category.
    const categoryChanged =
      !isUpdate || existingTicket.ticketCategoryId !== categoryId;

    if (categoryChanged && category.status !== 1) {
      return res.status(400).json({
        success: false,
        message: "Cannot assign an inactive ticket category",
      });
    }

    const ticketData = {
      subject: cleanSubject,
      description: cleanDescription,
      ticketCategory: {
        connect: { id: categoryId },
      },
    };

    if (isUpdate) {
      // Keep existing status if status is not supplied.
      if (parsedStatus !== undefined) {
        ticketData.status = parsedStatus;
      }
    } else {
      // New tickets are active by default.
      ticketData.status = parsedStatus ?? 1;
    }

    const ticket = isUpdate
      ? await prisma.amigoTicket.update({
          where: { id: ticketId },
          data: ticketData,
          include: {
            ticketCategory: {
              select: {
                id: true,
                title: true,
                status: true,
              },
            },
          },
        })
      : await prisma.amigoTicket.create({
          data: ticketData,
          include: {
            ticketCategory: {
              select: {
                id: true,
                title: true,
                status: true,
              },
            },
          },
        });

    return res.status(200).json({
      success: true,
      message: isUpdate
        ? "Ticket updated successfully"
        : "Ticket created successfully",
      data: ticket,
    });
  } catch (error) {
    console.error("Ticket save error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save ticket",
    });
  }
});
// -----------------------------------------------------
// POST /ticket/delete
// Body: { id }
// -----------------------------------------------------
router.post("/ticket/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket ID is required",
      });
    }

    const existingTicket = await prisma.amigoTicket.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existingTicket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    await prisma.amigoTicket.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket deleted successfully",
    });
  } catch (error) {
    console.error("Ticket delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete ticket",
    });
  }
});

const ALLOWED_STATUSES = [
  "AWAITING_AGENT",
  "IN_PROGRESS",
  "RESOLVED",
  "CANCELLED",
];

const ticketInclude = {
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
};

function parsePositiveInt(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

// --------------------------------------------------
// 1. LIST TICKETS
// POST /admin-ticket-list
// Body: { page, limit, search, status, fromDate, toDate }
// --------------------------------------------------

router.post("/admin-ticket-list", requireAdminAuth, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.body.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.body.limit) || 10));

    const { search, status, fromDate, toDate } = req.body;

    const where = {};

    if (status && status !== "ALL") {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket status",
        });
      }

      where.status = status;
    }

    if (search && String(search).trim()) {
      const keyword = String(search).trim();

      where.OR = [
        { referenceNo: { contains: keyword } },
        { subject: { contains: keyword } },
        { category: { contains: keyword } },
      ];
    }

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00.000+05:30`);

        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid fromDate",
          });
        }

        where.createdAt.gte = start;
      }

      if (toDate) {
        const end = new Date(`${toDate}T23:59:59.999+05:30`);

        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid toDate",
          });
        }

        where.createdAt.lte = end;
      }
    }

    const [tickets, total] = await prisma.$transaction([
      prisma.amigoTicketList.findMany({
        where,
        include: ticketInclude,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.amigoTicketList.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Tickets fetched successfully",
      data: tickets,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Admin ticket list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch tickets",
    });
  }
});

// --------------------------------------------------
// 2. GET TICKET DETAILS
// POST /admin-ticket-detail
// Body: { id }
// --------------------------------------------------

router.post("/admin-ticket-detail", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket ID is required",
      });
    }

    const ticket = await prisma.amigoTicketList.findUnique({
      where: { id },
      include: ticketInclude,
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Ticket details fetched successfully",
      data: ticket,
    });
  } catch (error) {
    console.error("Admin ticket detail error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket details",
    });
  }
});

// --------------------------------------------------
// CREATE ADMIN TICKET
// POST /admin-ticket-create
// Body:
// {
//   user_id,
//   ticket_category_id,
//   subject,
//   description,
//   status?,
//   estimated_review?
// }
// --------------------------------------------------

router.post("/admin-ticket-create", requireAdminAuth, async (req, res) => {
  try {
    const userId = parsePositiveInt(req.body.user_id);
    const ticketCategoryId = parsePositiveInt(req.body.ticket_category_id);

    const subject =
      typeof req.body.subject === "string" ? req.body.subject.trim() : "";

    const description =
      typeof req.body.description === "string"
        ? req.body.description.trim()
        : "";

    const status = req.body.status || "AWAITING_AGENT";

    const estimatedReview =
      typeof req.body.estimated_review === "string"
        ? req.body.estimated_review.trim() || null
        : null;

    if (!userId || !ticketCategoryId) {
      return res.status(400).json({
        success: false,
        message: "Valid user_id and ticket_category_id are required.",
      });
    }

    if (!subject || subject.length > 255) {
      return res.status(400).json({
        success: false,
        message: "Subject is required and must not exceed 255 characters.",
      });
    }

    if (!description) {
      return res.status(400).json({
        success: false,
        message: "Ticket description is required.",
      });
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ticket status.",
      });
    }

    if (estimatedReview && estimatedReview.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Estimated review must not exceed 100 characters.",
      });
    }

    const customer = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    const ticket = await createTicketListWithPrefix({
      userId,
      ticketData: {
        ticketCategoryId,
        subject,
        description,
        status,
        estimatedReview,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Ticket created successfully.",
      data: ticket,
    });
  } catch (error) {
    console.error("Admin ticket create error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Failed to create ticket.",
    });
  }
});

// --------------------------------------------------
// UPDATE ADMIN TICKET
// POST /admin-ticket-update
// Body: { id, status?, estimated_review? }
// --------------------------------------------------

router.post("/admin-ticket-update", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body.id);
    const { status, estimated_review } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket ID is required.",
      });
    }

    const data = {};

    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid ticket status.",
        });
      }

      data.status = status;
    }

    if (estimated_review !== undefined) {
      if (estimated_review !== null && typeof estimated_review !== "string") {
        return res.status(400).json({
          success: false,
          message: "Estimated review must be a string or null.",
        });
      }

      const value =
        typeof estimated_review === "string" ? estimated_review.trim() : "";

      if (value.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Estimated review must not exceed 100 characters.",
        });
      }

      data.estimatedReview = value || null;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided to update.",
      });
    }

    const existing = await prisma.amigoTicketList.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found.",
      });
    }

    const updated = await prisma.amigoTicketList.update({
      where: {
        id,
      },
      data,
      include: ticketInclude,
    });

    return res.status(200).json({
      success: true,
      message: "Ticket updated successfully.",
      data: updated,
    });
  } catch (error) {
    console.error("Admin ticket update error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update ticket.",
    });
  }
});

// --------------------------------------------------
// 5. DELETE TICKET
// POST /admin-ticket-delete
// Body: { id }
// --------------------------------------------------

router.post("/admin-ticket-delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parsePositiveInt(req.body.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket ID is required",
      });
    }

    const existing = await prisma.amigoTicketList.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existingTicket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    await prisma.amigoTicketList.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket deleted successfully",
    });
  } catch (error) {
    console.error("Admin ticket delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete ticket",
    });
  }
});

module.exports = router;
