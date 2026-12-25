const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { upload, getImageUrl } = require("../middleware/upload");
const { DateTime } = require("luxon");

// ========================================
// GIFT CARD LIST
// ========================================

router.post("/gift-card/list", requireAdminAuth, async (req, res) => {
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

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const pageNumber = Math.max(
      Number(page) || 1,
      1
    );

    const limitNumber = Math.max(
      Number(limit) || 10,
      1
    );

    const skip =
      (pageNumber - 1) * limitNumber;

    // ----------------------------------------
    // WHERE
    // ----------------------------------------

    const where = {};

    // ----------------------------------------
    // Search by title
    // ----------------------------------------

    if (search?.trim()) {
      where.title = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    // ----------------------------------------
    // Date filter - Asia/Kolkata
    // ----------------------------------------

    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const startDate = DateTime.fromISO(fromDate)
          .setZone("Asia/Kolkata")
          .startOf("day")
          .toUTC()
          .toJSDate();

        where.createdAt.gte = startDate;
      }

      if (toDate) {
        const endDate = DateTime.fromISO(toDate)
          .setZone("Asia/Kolkata")
          .endOf("day")
          .toUTC()
          .toJSDate();

        where.createdAt.lte = endDate;
      }
    }

    // ----------------------------------------
    // Allowed sorting fields
    // ----------------------------------------

    const allowedSortFields = [
      "title",
      "defaultAmount",
      "expiryDays",
      "createdAt",
    ];

    const validSortField =
      allowedSortFields.includes(sortField)
        ? sortField
        : "createdAt";

    const validSortOrder =
      sortOrder === "asc"
        ? "asc"
        : "desc";

    // ----------------------------------------
    // Fetch data
    // ----------------------------------------

    const [giftCards, totalCount] =
      await Promise.all([
        prisma.amigoGiftCardSettings.findMany({
          where,

          orderBy: {
            [validSortField]: validSortOrder,
          },

          skip,
          take: limitNumber,
        }),

        prisma.amigoGiftCardSettings.count({
          where,
        }),
      ]);

    // ----------------------------------------
    // Add image URLs
    // ----------------------------------------

    const formattedGiftCards =
      giftCards.map((giftCard) => ({
        ...giftCard,

        images:
          giftCard.images?.map(
            (image) => getImageUrl(image)
          ) || [],
      }));

    // ----------------------------------------
    // Pagination
    // ----------------------------------------

    const totalPages = Math.ceil(
      totalCount / limitNumber
    );

    return res.status(200).json({
      success: true,
      data: formattedGiftCards,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages,
        totalCount,
      },
    });
  } catch (error) {
    console.error(
      "Failed to fetch gift cards:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch gift cards.",
    });
  }
}
);

// ========================================
// CREATE / UPDATE GIFT CARD
// ========================================

router.post("/gift-card", requireAdminAuth, upload.array("images", 20), async (req, res) => {
    try {
      const {
        id,
        title,
        description,
        amounts,
        defaultAmount,
        expiryDays,
        existingImages,
      } = req.body;

      // ----------------------------------------
      // Validate title
      // ----------------------------------------

      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          message: "Title is required.",
        });
      }

      // ----------------------------------------
      // Parse amounts
      // ----------------------------------------

      let parsedAmounts;

      try {
        parsedAmounts =
          typeof amounts === "string"
            ? JSON.parse(amounts)
            : amounts;
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: "Invalid amounts format.",
        });
      }

      // ----------------------------------------
      // Validate amounts
      // ----------------------------------------

      if (
        !Array.isArray(parsedAmounts) ||
        parsedAmounts.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "At least one amount is required.",
        });
      }

      const cleanedAmounts = [
        ...new Set(
          parsedAmounts
            .map(Number)
            .filter(
              (amount) =>
                Number.isFinite(amount) &&
                amount > 0
            )
        ),
      ];

      if (cleanedAmounts.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            "Amounts must contain valid numbers.",
        });
      }

      // ----------------------------------------
      // Validate default amount
      // ----------------------------------------

      const parsedDefaultAmount =
        Number(defaultAmount);

      if (
        !Number.isFinite(parsedDefaultAmount) ||
        parsedDefaultAmount <= 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Default amount must be valid.",
        });
      }

      // ----------------------------------------
      // Validate expiry days
      // ----------------------------------------

      const parsedExpiryDays =
        Number(expiryDays);

      if (
        !Number.isInteger(parsedExpiryDays) ||
        parsedExpiryDays < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Expiry days must be a valid non-negative integer.",
        });
      }

      // ========================================
      // NEW UPLOADED IMAGE NAMES
      // ========================================

      const uploadedImages =
        req.files?.map(
          (file) => file.filename
        ) || [];

      // ========================================
      // UPDATE
      // ========================================

      if (id) {
        const giftCardId = Number(id);

        // ----------------------------------------
        // Validate ID
        // ----------------------------------------

        if (!Number.isInteger(giftCardId)) {
          return res.status(400).json({
            success: false,
            message: "Invalid gift card ID.",
          });
        }

        // ----------------------------------------
        // Find existing gift card
        // ----------------------------------------

        const existingGiftCard =
          await prisma.amigoGiftCardSettings.findUnique(
            {
              where: {
                id: giftCardId,
              },
            }
          );

        if (!existingGiftCard) {
          return res.status(404).json({
            success: false,
            message: "Gift card not found.",
          });
        }

        // ========================================
        // PARSE EXISTING IMAGES
        // ========================================

        let parsedExistingImages = [];

        try {
          parsedExistingImages =
            typeof existingImages === "string"
              ? JSON.parse(existingImages)
              : existingImages || [];
        } catch (error) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid existing images format.",
          });
        }

        // ----------------------------------------
        // Validate existing images
        // ----------------------------------------

        if (!Array.isArray(parsedExistingImages)) {
          return res.status(400).json({
            success: false,
            message:
              "Existing images must be an array.",
          });
        }

        // ========================================
        // REMOVE IMAGES
        // ========================================
        //
        // Only allow images that already belong
        // to this gift card.
        //
        // This also automatically removes images
        // that the user deleted from the UI.
        // ========================================

        const currentImages =
          existingGiftCard.images || [];

        const validExistingImages =
          parsedExistingImages.filter(
            (image) =>
              currentImages.includes(image)
          );

        // ========================================
        // FINAL IMAGE ARRAY
        // ========================================

        const images = [
          ...validExistingImages,
          ...uploadedImages,
        ];

        // ----------------------------------------
        // Update Gift Card
        // ----------------------------------------

        const updatedGiftCard =
          await prisma.amigoGiftCardSettings.update(
            {
              where: {
                id: giftCardId,
              },

              data: {
                title: title.trim(),

                description:
                  description?.trim() || null,

                amounts: cleanedAmounts,

                defaultAmount:
                  parsedDefaultAmount,

                expiryDays:
                  parsedExpiryDays,

                images,
              },
            }
          );

        // ----------------------------------------
        // Response
        // ----------------------------------------

        return res.status(200).json({
          success: true,

          message:
            "Gift card updated successfully.",

          data: {
            ...updatedGiftCard,

            images:
              updatedGiftCard.images?.map(
                (image) =>
                  getImageUrl(image)
              ) || [],
          },
        });
      }

      // ========================================
      // CREATE
      // ========================================

      const giftCard =
        await prisma.amigoGiftCardSettings.create({
          data: {
            title: title.trim(),

            description:
              description?.trim() || null,

            amounts: cleanedAmounts,

            defaultAmount:
              parsedDefaultAmount,

            expiryDays:
              parsedExpiryDays,

            images: uploadedImages,
          },
        });

      // ----------------------------------------
      // Response
      // ----------------------------------------

      return res.status(201).json({
        success: true,

        message:
          "Gift card created successfully.",

        data: {
          ...giftCard,

          images:
            giftCard.images?.map(
              (image) =>
                getImageUrl(image)
            ) || [],
        },
      });
    } catch (error) {
      console.error(
        "Failed to create/update gift card:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to create/update gift card.",
      });
    }
  }
);

// ========================================
// DELETE GIFT CARD
// ========================================

router.post(
  "/gift-card/delete/:id",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!id) {
        return res.status(400).json({
          success: false,
          message:
            "Gift card ID is required.",
        });
      }

      const giftCardId = Number(id);

      if (!Number.isInteger(giftCardId)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid gift card ID.",
        });
      }

      // ----------------------------------------
      // Check existing record
      // ----------------------------------------

      const existingGiftCard =
        await prisma.amigoGiftCardSettings.findUnique(
          {
            where: {
              id: giftCardId,
            },
          }
        );

      if (!existingGiftCard) {
        return res.status(404).json({
          success: false,
          message: "Gift card not found.",
        });
      }

      // ----------------------------------------
      // Delete
      // ----------------------------------------

      await prisma.amigoGiftCardSettings.delete({
        where: {
          id: giftCardId,
        },
      });

      return res.status(200).json({
        success: true,
        message:
          "Gift card deleted successfully.",
      });
    } catch (error) {
      console.error(
        "Failed to delete gift card:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to delete gift card.",
      });
    }
  }
);

module.exports = router;