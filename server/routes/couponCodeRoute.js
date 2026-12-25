const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ============================================================
// COUPON TYPES
// "chit_scheme"         → duration only, discount, no dates, no maxCoupons
// "free_shipping"       → dates only, no discount, no maxCoupons
// "coupon_for_category" → dates, discount, maxCoupons, customer assign, categories
// "coupon_for_product"  → dates, discount, maxCoupons, customer assign, products
// ============================================================

const COUPON_TYPES = [
  "chit_scheme",
  "free_shipping",
  "coupon_for_category",
  "coupon_for_product",
];

const COUPON_TYPES_WITH_MAX = ["coupon_for_category", "coupon_for_product"];
const COUPON_TYPES_WITH_CUSTOMERS = [
  "coupon_for_category",
  "coupon_for_product",
];
const COUPON_TYPES_WITH_DURATION = ["chit_scheme"];
const COUPON_TYPES_WITH_DISCOUNT = [
  "chit_scheme",
  "coupon_for_category",
  "coupon_for_product",
];
const COUPON_TYPES_WITH_DATES = [
  "free_shipping",
  "coupon_for_category",
  "coupon_for_product",
];
const COUPON_TYPES_WITH_CATEGORIES = ["coupon_for_category"];
const COUPON_TYPES_WITH_PRODUCTS = ["coupon_for_product"];

router.post("/coupon-code/list", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      couponType,
      sortField = "createdAt",
      sortOrder = "desc",
    } = req.body;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    const where = {};

    if (couponType && COUPON_TYPES.includes(couponType)) {
      where.couponType = couponType;
    }

    if (search?.trim()) {
      where.OR = [
        { couponLabel: { contains: search.trim(), mode: "insensitive" } },
        { couponType: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const allowedSortFields = [
      "couponLabel",
      "maxNoOfCoupons",
      "durationValue",
      "couponType",
      "discountType",
      "priceValue",
      "status",
      "createdAt",
    ];

    const validSortField = allowedSortFields.includes(sortField)
      ? sortField
      : "createdAt";
    const validSortOrder = sortOrder === "asc" ? "asc" : "desc";

    const [coupons, totalCount] = await Promise.all([
      prisma.amigoCouponCode.findMany({
        where,
        orderBy: { [validSortField]: validSortOrder },
        skip,
        take: limitNumber,
        include: {
          couponUsers: {
            include: {
              user: {
                select: {
                  id: true,
                  customerId: true,
                  fullName: true,
                  phoneNumber: true,
                },
              },
            },
          },
          couponCategories: true,
          couponProducts: true,
        },
      }),
      prisma.amigoCouponCode.count({ where }),
    ]);

    const totalPages = Math.ceil(totalCount / limitNumber);
    return res.status(200).json({
      success: true,
      data: coupons,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages,
        totalCount,
      },
    });
  } catch (error) {
    console.error("Failed to fetch coupon codes:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/coupon-code", requireAdminAuth, async (req, res) => {
  try {
    const {
      id,
      couponLabel,
      couponType,
      maxNoOfCoupons,
      durationValue,
      durationType,
      fromDate,
      toDate,
      discountType,
      priceValue,
      description,
      status,
      customerScope,
      userIds,
      categoryIds, // string[] — IDs from the external category API
      productIds, // string[] — IDs from the external product API
    } = req.body;

    // ----------------------------------------
    // Validate Coupon Label
    // ----------------------------------------

    if (!couponLabel || !couponLabel.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Coupon label is required." });
    }

    const cleanedCouponLabel = couponLabel.trim();

    // ----------------------------------------
    // Validate Coupon Type
    // ----------------------------------------

    if (!couponType || !COUPON_TYPES.includes(couponType)) {
      return res.status(400).json({
        success: false,
        message: `Coupon type must be one of: ${COUPON_TYPES.join(", ")}.`,
      });
    }

    const requiresMaxCoupons = COUPON_TYPES_WITH_MAX.includes(couponType);
    const requiresCustomers = COUPON_TYPES_WITH_CUSTOMERS.includes(couponType);
    const requiresDuration = COUPON_TYPES_WITH_DURATION.includes(couponType);
    const requiresDiscount = COUPON_TYPES_WITH_DISCOUNT.includes(couponType);
    const requiresDates = COUPON_TYPES_WITH_DATES.includes(couponType);
    const requiresCategories =
      COUPON_TYPES_WITH_CATEGORIES.includes(couponType);
    const requiresProducts = COUPON_TYPES_WITH_PRODUCTS.includes(couponType);

    // ----------------------------------------
    // Validate Max No. of Coupons
    // ----------------------------------------

    let parsedMaxNoOfCoupons = null;

    if (requiresMaxCoupons) {
      parsedMaxNoOfCoupons = Number(maxNoOfCoupons);
      if (
        !Number.isInteger(parsedMaxNoOfCoupons) ||
        parsedMaxNoOfCoupons <= 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Maximum number of coupons must be a valid positive integer.",
        });
      }
    }

    // ----------------------------------------
    // Validate Duration (chit_scheme only)
    // ----------------------------------------

    let parsedDurationValue = null;
    let parsedDurationType = null;

    if (requiresDuration) {
      parsedDurationValue = Number(durationValue);
      if (!Number.isInteger(parsedDurationValue) || parsedDurationValue <= 0) {
        return res.status(400).json({
          success: false,
          message: "Duration value must be a valid positive integer.",
        });
      }
      if (!["months", "years"].includes(durationType)) {
        return res.status(400).json({
          success: false,
          message: 'Duration type must be "months" or "years".',
        });
      }
      parsedDurationType = durationType;
    }

    // ----------------------------------------
    // Validate From / To Date
    // ----------------------------------------

    let parsedFromDate = null;
    let parsedToDate = null;

    if (requiresDates) {
      if (!fromDate) {
        return res
          .status(400)
          .json({ success: false, message: "From date is required." });
      }
      if (!toDate) {
        return res
          .status(400)
          .json({ success: false, message: "To date is required." });
      }
      parsedFromDate = new Date(fromDate);
      parsedToDate = new Date(toDate);

      if (isNaN(parsedFromDate.getTime())) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid from date." });
      }
      if (isNaN(parsedToDate.getTime())) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid to date." });
      }
      if (parsedFromDate > parsedToDate) {
        return res.status(400).json({
          success: false,
          message: "From date cannot be after to date.",
        });
      }
    }

    // ----------------------------------------
    // Validate Discount
    // ----------------------------------------

    let parsedDiscountType = null;
    let parsedPriceValue = null;

    if (requiresDiscount) {
      parsedDiscountType = Number(discountType);
      if (![0, 1].includes(parsedDiscountType)) {
        return res.status(400).json({
          success: false,
          message: "Discount type must be 0 (Flat) or 1 (Percentage).",
        });
      }
      parsedPriceValue = Number(priceValue);
      if (!Number.isFinite(parsedPriceValue) || parsedPriceValue < 0) {
        return res.status(400).json({
          success: false,
          message: "Price value must be a valid non-negative number.",
        });
      }
      if (parsedDiscountType === 1 && parsedPriceValue > 100) {
        return res.status(400).json({
          success: false,
          message: "Percentage discount cannot exceed 100.",
        });
      }
    }

    // ----------------------------------------
    // Validate Status
    // ----------------------------------------

    const parsedStatus =
      status === undefined || status === null || status === ""
        ? 0
        : Number(status);

    if (![0, 1].includes(parsedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Status must be 0 (Active) or 1 (Inactive).",
      });
    }

    // ----------------------------------------
    // Validate Customer Scope & User IDs
    // ----------------------------------------

    let parsedCustomerScope = null;
    let parsedUserIds = [];

    if (requiresCustomers) {
      if (!["all", "particular"].includes(customerScope)) {
        return res.status(400).json({
          success: false,
          message: 'Customer scope must be "all" or "particular".',
        });
      }

      parsedCustomerScope = customerScope;

      if (customerScope === "particular") {
        if (!Array.isArray(userIds) || userIds.length === 0) {
          return res.status(400).json({
            success: false,
            message:
              'At least one user must be selected when customer scope is "particular".',
          });
        }

        parsedUserIds = userIds.map(Number).filter(Number.isInteger);

        if (parsedUserIds.length !== userIds.length) {
          return res.status(400).json({
            success: false,
            message: "One or more user IDs are invalid.",
          });
        }

        const existingUsers = await prisma.amigoUsers.findMany({
          where: { id: { in: parsedUserIds } },
          select: { id: true },
        });

        if (existingUsers.length !== parsedUserIds.length) {
          return res.status(404).json({
            success: false,
            message: "One or more selected users were not found.",
          });
        }
      }
    }

    // ----------------------------------------
    // Validate Category IDs
    // ----------------------------------------

    let parsedCategoryIds = [];

    if (requiresCategories) {
      if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            "At least one category must be selected for coupon_for_category.",
        });
      }
      // Category IDs are external string IDs from the product API — store as-is
      parsedCategoryIds = categoryIds.map(String).filter(Boolean);
      if (parsedCategoryIds.length !== categoryIds.length) {
        return res.status(400).json({
          success: false,
          message: "One or more category IDs are invalid.",
        });
      }
    }

    // ----------------------------------------
    // Validate Product IDs
    // ----------------------------------------

    let parsedProductIds = [];

    if (requiresProducts) {
      if (!Array.isArray(productIds) || productIds.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            "At least one product must be selected for coupon_for_product.",
        });
      }
      // Product IDs are external string IDs from the product API — store as-is
      parsedProductIds = productIds.map(String).filter(Boolean);
      if (parsedProductIds.length !== productIds.length) {
        return res.status(400).json({
          success: false,
          message: "One or more product IDs are invalid.",
        });
      }
    }

    // ----------------------------------------
    // Build coupon data payload
    // ----------------------------------------

    const couponData = {
      couponLabel: cleanedCouponLabel,
      couponType,
      maxNoOfCoupons: parsedMaxNoOfCoupons,
      durationValue: parsedDurationValue,
      durationType: parsedDurationType,
      fromDate: parsedFromDate,
      toDate: parsedToDate,
      discountType: parsedDiscountType,
      priceValue: parsedPriceValue,
      description: description?.trim() || null,
      status: parsedStatus,
      customerScope: parsedCustomerScope,
    };

    // ============================================================
    // UPDATE
    // ============================================================

    if (id) {
      const couponId = Number(id);

      if (!Number.isInteger(couponId)) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid coupon code ID." });
      }

      const existingCoupon = await prisma.amigoCouponCode.findUnique({
        where: { id: couponId },
      });

      if (!existingCoupon) {
        return res
          .status(404)
          .json({ success: false, message: "Coupon not found." });
      }

      const duplicateCoupon = await prisma.amigoCouponCode.findFirst({
        where: {
          couponLabel: { equals: cleanedCouponLabel, mode: "insensitive" },
          NOT: { id: couponId },
        },
      });

      if (duplicateCoupon) {
        return res.status(409).json({
          success: false,
          message: "A coupon with this label already exists.",
        });
      }

      const updatedCoupon = await prisma.$transaction(async (tx) => {
        const coupon = await tx.amigoCouponCode.update({
          where: { id: couponId },
          data: couponData,
        });

        // Re-sync users
        await tx.amigoCouponUser.deleteMany({ where: { couponId } });
        if (
          requiresCustomers &&
          parsedCustomerScope === "particular" &&
          parsedUserIds.length > 0
        ) {
          await tx.amigoCouponUser.createMany({
            data: parsedUserIds.map((userId) => ({ couponId, userId })),
          });
        }

        // Re-sync categories
        await tx.amigoCouponCategory.deleteMany({ where: { couponId } });
        if (requiresCategories && parsedCategoryIds.length > 0) {
          await tx.amigoCouponCategory.createMany({
            data: parsedCategoryIds.map((categoryId) => ({
              couponId,
              categoryId,
            })),
          });
        }

        // Re-sync products
        await tx.amigoCouponProduct.deleteMany({ where: { couponId } });
        if (requiresProducts && parsedProductIds.length > 0) {
          await tx.amigoCouponProduct.createMany({
            data: parsedProductIds.map((productId) => ({
              couponId,
              productId,
            })),
          });
        }

        return coupon;
      });

      const result = await prisma.amigoCouponCode.findUnique({
        where: { id: updatedCoupon.id },
        include: {
          couponUsers: {
            include: {
              user: {
                select: {
                  id: true,
                  customerId: true,
                  fullName: true,
                  phoneNumber: true,
                },
              },
            },
          },
          couponCategories: true,
          couponProducts: true,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Coupon updated successfully.",
        data: result,
      });
    }

    // ============================================================
    // CREATE
    // ============================================================

    const existingCoupon = await prisma.amigoCouponCode.findFirst({
      where: {
        couponLabel: { equals: cleanedCouponLabel, mode: "insensitive" },
      },
    });

    if (existingCoupon) {
      return res.status(409).json({
        success: false,
        message: "A coupon with this label already exists.",
      });
    }

    const coupon = await prisma.$transaction(async (tx) => {
      const created = await tx.amigoCouponCode.create({ data: couponData });

      if (
        requiresCustomers &&
        parsedCustomerScope === "particular" &&
        parsedUserIds.length > 0
      ) {
        await tx.amigoCouponUser.createMany({
          data: parsedUserIds.map((userId) => ({
            couponId: created.id,
            userId,
          })),
        });
      }

      if (requiresCategories && parsedCategoryIds.length > 0) {
        await tx.amigoCouponCategory.createMany({
          data: parsedCategoryIds.map((categoryId) => ({
            couponId: created.id,
            categoryId,
          })),
        });
      }

      if (requiresProducts && parsedProductIds.length > 0) {
        await tx.amigoCouponProduct.createMany({
          data: parsedProductIds.map((productId) => ({
            couponId: created.id,
            productId,
          })),
        });
      }

      return created;
    });

    const result = await prisma.amigoCouponCode.findUnique({
      where: { id: coupon.id },
      include: {
        couponUsers: {
          include: {
            user: {
              select: {
                id: true,
                customerId: true,
                fullName: true,
                phoneNumber: true,
              },
            },
          },
        },
        couponCategories: true,
        couponProducts: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Coupon created successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Failed to create/update coupon code:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create/update coupon code.",
      error: error.message,
      code: error.code,
      meta: error.meta,
    });
  }
});

router.post("/coupon-code/delete", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: "Coupon code ID is required." });
    }

    const couponId = Number(id);

    if (!Number.isInteger(couponId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid coupon code ID." });
    }

    const existingCoupon = await prisma.amigoCouponCode.findUnique({
      where: { id: couponId },
    });

    if (!existingCoupon) {
      return res
        .status(404)
        .json({ success: false, message: "Coupon code not found." });
    }

    await prisma.$transaction(async (tx) => {
      await tx.amigoCouponUser.deleteMany({ where: { couponId } });
      await tx.amigoCouponCategory.deleteMany({ where: { couponId } });
      await tx.amigoCouponProduct.deleteMany({ where: { couponId } });
      await tx.amigoCouponCode.delete({ where: { id: couponId } });
    });

    return res
      .status(200)
      .json({ success: true, message: "Coupon code deleted successfully." });
  } catch (error) {
    console.error("Failed to delete coupon code:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete coupon code." });
  }
});

router.post("/coupon-code/users/search", requireAdminAuth, async (req, res) => {
  try {
    const { search = "", page = 1, limit = 20 } = req.body;

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 20, 1);
    const skip = (pageNumber - 1) * limitNumber;

    const where = {};

    if (search?.trim()) {
      where.OR = [
        { fullName: { contains: search.trim(), mode: "insensitive" } },
        { customerId: { contains: search.trim(), mode: "insensitive" } },
        { phoneNumber: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const [users, totalCount] = await Promise.all([
      prisma.amigoUsers.findMany({
        where,
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
        },
        orderBy: { id: "asc" },
        skip,
        take: limitNumber,
      }),
      prisma.amigoUsers.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(totalCount / limitNumber),
        totalCount,
      },
    });
  } catch (error) {
    console.error("Failed to search users:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to search users." });
  }
});

const ACTIVE_STATUS = 0; // status 0 = active

const toArray = (v) =>
  []
    .concat(v ?? [])
    .map((x) => String(x).trim())
    .filter(Boolean);

// today's date (IST) as UTC-midnight, to compare with @db.Date columns
function getToday() {
  const ymd = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  return new Date(`${ymd}T00:00:00.000Z`);
}

router.post("/ecommerce-match-coupon-offers", async (req, res) => {
  try {
    const productIds = toArray(req.body.product_id);
    const categoryIds = toArray(req.body.category_id);

    // 1. customer PK (optional)
    let customerId = null;
    const raw = req.body.customer_id;
    if (raw !== undefined && raw !== null && raw !== "") {
      customerId = Number(raw);
      if (!Number.isInteger(customerId) || customerId <= 0) {
        return res.status(400).json({
          success: false,
          message: "customer_id must be a positive integer",
        });
      }
    }

    // 2. need at least product or category
    if (!productIds.length && !categoryIds.length) {
      return res.status(400).json({
        success: false,
        message: "Send at least one of product_id or category_id",
      });
    }

    // 3. coupons linked to the given products / categories
    const [productLinks, categoryLinks] = await Promise.all([
      productIds.length
        ? prisma.amigoCouponProduct.findMany({
            where: { productId: { in: productIds } },
            select: { couponId: true, productId: true },
          })
        : [],
      categoryIds.length
        ? prisma.amigoCouponCategory.findMany({
            where: { categoryId: { in: categoryIds } },
            select: { couponId: true, categoryId: true },
          })
        : [],
    ]);

    const matchedIds = [
      ...new Set([...productLinks, ...categoryLinks].map((l) => l.couponId)),
    ];

    if (!matchedIds.length) {
      return res.json({
        success: true,
        data: { customer_id: customerId, total_offers: 0, offers: [] },
      });
    }

    // 4. active + started + not expired (today's date)
    const today = getToday();
    const coupons = await prisma.amigoCouponCode.findMany({
      where: {
        id: { in: matchedIds },
        status: ACTIVE_STATUS,
        AND: [
          { OR: [{ fromDate: null }, { fromDate: { lte: today } }] },
          { OR: [{ toDate: null }, { toDate: { gte: today } }] },
        ],
      },
    });

    // 5. customer filter: "all" OR customer is in amigo_coupon_users
    const particularIds = coupons
      .filter((c) => c.customerScope === "particular")
      .map((c) => c.id);

    let allowedParticular = new Set();
    if (particularIds.length && customerId) {
      const rows = await prisma.amigoCouponUser.findMany({
        where: { couponId: { in: particularIds }, userId: customerId },
        select: { couponId: true },
      });
      allowedParticular = new Set(rows.map((r) => r.couponId));
    }

    // 6. response (no dates returned)
    const offers = coupons
      .filter((c) => c.customerScope === "all" || allowedParticular.has(c.id))
      .map((c) => ({
        coupon_id: c.id,
        coupon_label: c.couponLabel,
        coupon_type: c.couponType,
        customer_scope: c.customerScope,
        discount_type: c.discountType,
        price_value: Number(c.priceValue ?? 0),
        description: c.description,
        matched_product_ids: productLinks
          .filter((l) => l.couponId === c.id)
          .map((l) => l.productId),
        matched_category_ids: categoryLinks
          .filter((l) => l.couponId === c.id)
          .map((l) => l.categoryId),
      }));

    return res.json({
      success: true,
      data: { customer_id: customerId, total_offers: offers.length, offers },
    });
  } catch (err) {
    console.error("ecommerce-match-coupon-offers error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
});

module.exports = router;
