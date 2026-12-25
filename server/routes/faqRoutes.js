const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { DateTime } = require("luxon");
const path = require("path");
const fs = require("fs");

const { uploadFile, getImageUrl } = require("../middleware/upload"); // Adjust this path if needed

const faqVideoUpload = uploadFile("faq_answers", "video");

const contactUsImageUpload = uploadFile("faq_contact_us", "image");

router.post("/faq-category/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate,
      toDate,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    // Pagination
    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    // WHERE
    const where = {};

    // Search by category name
    if (search?.trim()) {
      where.name = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    // Date filter - Asia/Kolkata
    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const startDate = DateTime.fromISO(fromDate, {
          zone: "Asia/Kolkata",
        })
          .startOf("day")
          .toUTC()
          .toJSDate();

        where.createdAt.gte = startDate;
      }

      if (toDate) {
        const endDate = DateTime.fromISO(toDate, {
          zone: "Asia/Kolkata",
        })
          .endOf("day")
          .toUTC()
          .toJSDate();

        where.createdAt.lte = endDate;
      }
    }

    // Allowed sorting fields
    const allowedSortFields = ["name", "createdAt", "updatedAt"];

    const validSortField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";

    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    // Fetch categories and total count
    const [categories, totalCount] = await Promise.all([
      prisma.amigoFaqCategory.findMany({
        where,
        orderBy: {
          [validSortField]: validSortOrder,
        },
        skip,
        take: limitNumber,
        select: {
          id: true,
          name: true,
          createdAt: true,
          updatedAt: true,
        },
      }),

      prisma.amigoFaqCategory.count({
        where,
      }),
    ]);

    // Pagination
    const totalPages = Math.ceil(totalCount / limitNumber);

    return res.status(200).json({
      success: true,
      data: categories,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages,
        totalCount,
      },
    });
  } catch (error) {
    console.error("Failed to fetch FAQ categories:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch FAQ categories.",
    });
  }
});

router.post("/faq-category/save", requireAdminAuth, async (req, res) => {
  try {
    const { id, name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name is required",
      });
    }

    const categoryName = name.trim();

    // Update category
    if (id) {
      const categoryId = Number(id);

      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
      }

      const existingCategory = await prisma.amigoFaqCategory.findUnique({
        where: { id: categoryId },
      });

      if (!existingCategory) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }

      const duplicate = await prisma.amigoFaqCategory.findFirst({
        where: {
          name: categoryName,
          NOT: { id: categoryId },
        },
      });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "Category name already exists",
        });
      }

      const updatedCategory = await prisma.amigoFaqCategory.update({
        where: { id: categoryId },
        data: { name: categoryName },
      });

      return res.status(200).json({
        success: true,
        message: "Category updated successfully",
        data: updatedCategory,
      });
    }

    // Create category
    const existingCategory = await prisma.amigoFaqCategory.findUnique({
      where: { name: categoryName },
    });

    if (existingCategory) {
      return res.status(409).json({
        success: false,
        message: "Category name already exists",
      });
    }

    const newCategory = await prisma.amigoFaqCategory.create({
      data: { name: categoryName },
    });

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: newCategory,
    });
  } catch (error) {
    console.error("FAQ category save error:", error);

    // Handle concurrent duplicate-name requests
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Category name already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

router.post("/faq-category/delete", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;
    const categoryId = Number(id);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid category ID is required",
      });
    }

    const category = await prisma.amigoFaqCategory.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "FAQ category not found",
      });
    }

    await prisma.amigoFaqCategory.delete({
      where: { id: categoryId },
    });

    return res.status(200).json({
      success: true,
      message: "FAQ category deleted successfully",
    });
  } catch (error) {
    console.error("FAQ category delete error:", error);

    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message: "Unable to delete category because it has related records",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// List FAQ questions and answers
router.post("/faq-question-answer/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      categoryId,
      fromDate,
      toDate,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));

    const searchText = String(search || "").trim();

    const allowedSortFields = [
      "id",
      "question",
      "answer",
      "answerType",
      "createdAt",
      "updatedAt",
    ];

    const orderByField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";

    const order = sortOrder === "asc" ? "asc" : "desc";

    const where = {
      ...(searchText
        ? {
            OR: [
              {
                question: {
                  contains: searchText,
                  mode: "insensitive",
                },
              },
              {
                answer: {
                  contains: searchText,
                  mode: "insensitive",
                },
              },
              {
                category: {
                  is: {
                    name: {
                      contains: searchText,
                      mode: "insensitive",
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(categoryId && Number(categoryId) > 0
        ? { categoryId: Number(categoryId) }
        : {}),
    };

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const start = DateTime.fromISO(fromDate, {
          zone: "Asia/Kolkata",
        }).startOf("day");

        if (!start.isValid) {
          return res.status(400).json({
            success: false,
            message: "Invalid fromDate",
          });
        }

        where.createdAt.gte = start.toJSDate();
      }

      if (toDate) {
        const end = DateTime.fromISO(toDate, {
          zone: "Asia/Kolkata",
        }).endOf("day");

        if (!end.isValid) {
          return res.status(400).json({
            success: false,
            message: "Invalid toDate",
          });
        }

        where.createdAt.lte = end.toJSDate();
      }
    }

    const [records, totalCount] = await Promise.all([
      prisma.amigoFaqQuestionAndAnswer.findMany({
        where,
        include: {
          category: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: {
          [orderByField]: order,
        },
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),

      prisma.amigoFaqQuestionAndAnswer.count({ where }),
    ]);

    // Convert stored video filenames into full URLs.
    const { getImageUrl } = require("../middleware/upload");

    const data = records.map((item) => ({
      ...item,
      answerVideo: item.answerVideo
        ? getImageUrl(item.answerVideo, "faq_answers")
        : null,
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
    console.error("Failed to fetch FAQ questions and answers:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

router.post(
  "/faq-question-answer/save",
  requireAdminAuth,
  faqVideoUpload.single("answerVideo"),
  async (req, res) => {
    try {
      const {
        id,
        categoryId,
        question,
        answerType = "TEXT",
        answer,
      } = req.body;

      if (!["TEXT", "VIDEO"].includes(answerType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid answer type",
        });
      }

      if (!String(question || "").trim()) {
        return res.status(400).json({
          success: false,
          message: "Question is required",
        });
      }

      const existing = id
        ? await prisma.amigoFaqQuestionAndAnswer.findUnique({
            where: { id: Number(id) },
          })
        : null;

      if (id && !existing) {
        return res.status(404).json({
          success: false,
          message: "FAQ not found",
        });
      }

      if (answerType === "TEXT" && !String(answer || "").trim()) {
        return res.status(400).json({
          success: false,
          message: "Answer text is required",
        });
      }

      if (answerType === "VIDEO" && !req.file && !existing?.answerVideo) {
        return res.status(400).json({
          success: false,
          message: "Please upload an answer video",
        });
      }

      const data = {
        categoryId: categoryId ? Number(categoryId) : null,
        question: String(question).trim(),
        answerType,
        answer: answerType === "TEXT" ? String(answer || "").trim() : null,
        answerVideo:
          answerType === "VIDEO"
            ? req.file?.filename || existing?.answerVideo || null
            : null,
      };

      const saved = existing
        ? await prisma.amigoFaqQuestionAndAnswer.update({
            where: { id: Number(id) },
            data,
          })
        : await prisma.amigoFaqQuestionAndAnswer.create({ data });

      return res.status(200).json({
        success: true,
        message: existing
          ? "FAQ updated successfully"
          : "FAQ created successfully",
        data: {
          ...saved,
          answerVideo: getImageUrl(saved.answerVideo, "faq_answers"),
        },
      });
    } catch (error) {
      console.error("FAQ save error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to save FAQ",
      });
    }
  },
);

router.post(
  "/faq-question-answer/delete",
  requireAdminAuth,
  async (req, res) => {
    try {
      const faqId = Number(req.body.id);

      if (!Number.isInteger(faqId) || faqId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Valid FAQ ID is required",
        });
      }

      const existing = await prisma.amigoFaqQuestionAndAnswer.findUnique({
        where: { id: faqId },
        select: { id: true },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "FAQ record not found",
        });
      }

      await prisma.amigoFaqQuestionAndAnswer.delete({
        where: { id: faqId },
      });

      return res.status(200).json({
        success: true,
        message: "FAQ deleted successfully",
      });
    } catch (error) {
      console.error("Failed to delete FAQ:", error);

      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  },
);

const CONTACT_US_SORT_FIELDS = [
  "id",
  "title",
  "subTitle",
  "createdAt",
  "updatedAt",
];

// LIST
router.post("/faq-contact-us/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      fromDate,
      toDate,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const where = {};

    const keyword = String(search || "").trim();

    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { subTitle: { contains: keyword } },
        { description: { contains: keyword } },
      ];
    }

    // Inclusive date range, using the server's local timezone.
    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00.000`);
        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid fromDate",
          });
        }
        where.createdAt.gte = start;
      }

      if (toDate) {
        const end = new Date(`${toDate}T23:59:59.999`);
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid toDate",
          });
        }
        where.createdAt.lte = end;
      }
    }

    const safeSortField = CONTACT_US_SORT_FIELDS.includes(sortField)
      ? sortField
      : "createdAt";

    const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

    const [data, totalCount] = await Promise.all([
      prisma.amigoFaqContactUs.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { [safeSortField]: safeSortOrder },
      }),
      prisma.amigoFaqContactUs.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Contact Us records fetched successfully",
      data: data.map((record) => ({
        ...record,
        image: getImageUrl(record.image, "faq_contact_us"),
      })),
      pagination: {
        page: currentPage,
        limit: pageSize,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      },
    });
  } catch (error) {
    console.error("Contact Us list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch Contact Us records",
    });
  }
});

// GET ONE
router.post("/faq-contact-us/get", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid Contact Us ID is required",
      });
    }

    const data = await prisma.amigoFaqContactUs.findUnique({
      where: { id },
    });

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Contact Us record not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        ...data,
        image: getImageUrl(data.image, "faq_contact_us"),
      },
    });
  } catch (error) {
    console.error("Contact Us get error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch Contact Us record",
    });
  }
});

// CREATE / UPDATE

router.post(
  "/faq-contact-us/save",
  requireAdminAuth,
  contactUsImageUpload.single("image"),
  async (req, res) => {
    try {
      const { id, navigationId, title, subTitle, value, description, removeImage } = req.body;

      const cleanTitle = String(title || "").trim();

      if (!cleanTitle) {
        return res.status(400).json({
          success: false,
          message: "Title is required",
        });
      }

      const navId = Number(navigationId);

      if (!Number.isInteger(navId) || navId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Navigation is required",
        });
      }

      const navigation = await prisma.amigoNavigation.findUnique({
        where: { id: navId },
      });

      if (!navigation) {
        return res.status(404).json({
          success: false,
          message: "Navigation not found",
        });
      }

      let existing = null;
      let recordId = null;

      if (id !== undefined && id !== null && id !== "") {
        recordId = Number(id);

        if (!Number.isInteger(recordId) || recordId <= 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid Contact Us ID",
          });
        }

        existing = await prisma.amigoFaqContactUs.findUnique({
          where: { id: recordId },
        });

        if (!existing) {
          return res.status(404).json({
            success: false,
            message: "Contact Us record not found",
          });
        }
      }

      let image = existing?.image || null;

      if (req.file) {
        image = req.file.filename;
      } else if (removeImage === "true") {
        image = null;
      }

      const payload = {
        navigationId: navId,
        title: cleanTitle,
        subTitle: String(subTitle || "").trim(),
        value: String(value || "").trim(),
        description: String(description || "").trim(),
        image
      };

      const include = {
        navigation: { select: { id: true, name: true, slug: true } },
      };

      const data = existing
        ? await prisma.amigoFaqContactUs.update({
            where: { id: recordId },
            data: payload,
            include
          })
        : await prisma.amigoFaqContactUs.create({
            data: payload,
            include
          });

      return res.status(200).json({
        success: true,
        message: existing
          ? "Contact Us updated successfully"
          : "Contact Us created successfully",
        data: {
          ...data,
          image: getImageUrl(data.image, "faq_contact_us"),
        },
      });
    } catch (error) {
      console.error("Contact Us save error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to save Contact Us record",
      });
    }
  },
);

// DELETE
router.post("/faq-contact-us/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid Contact Us ID is required",
      });
    }

    const existing = await prisma.amigoFaqContactUs.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Contact Us record not found",
      });
    }

    await prisma.amigoFaqContactUs.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Contact Us deleted successfully",
    });
  } catch (error) {
    console.error("Contact Us delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete Contact Us record",
    });
  }
});

module.exports = router;
