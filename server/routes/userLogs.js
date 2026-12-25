const prisma = require("../prisma");
const express = require("express");
const router = express.Router();
const { requireAdminAuth } = require("../middleware/adminAuth");

router.post(
  "/customer/activity",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        user_id,
        page = 1,
        limit = 10,
        search = "",
        fromDate,
        toDate,
      } = req.body || {};

      if (!user_id) {
        return res.status(400).json({
          status: false,
          message: "user_id is required",
        });
      }

      console.log("Customer activity request:", {
        user_id,
        userIdType: typeof user_id,
        fromDate,
        toDate,
        search,
      });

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

      // IMPORTANT:
      // Change this to String(user_id) if your
      // Prisma userId field is String.
      const where = {
        userId: Number(user_id),
      };

      // ----------------------------------------
      // Search
      // ----------------------------------------
      if (search && search.trim()) {
        const searchValue = search.trim();

        where.OR = [
          {
            activityType: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
          {
            source: {
              contains: searchValue,
              mode: "insensitive",
            },
          },
        ];
      }

      // ----------------------------------------
      // Date Filter
      // ----------------------------------------
      if (fromDate || toDate) {
        where.createdDate = {};

        if (fromDate) {
          const from = new Date(
            `${fromDate}T00:00:00+05:30`
          );

          if (!Number.isNaN(from.getTime())) {
            where.createdDate.gte = from;
          }
        }

        if (toDate) {
          const to = new Date(
            `${toDate}T23:59:59.999+05:30`
          );

          if (!Number.isNaN(to.getTime())) {
            where.createdDate.lte = to;
          }
        }
      }

      console.log(
        "Activity Prisma where:",
        JSON.stringify(
          where,
          null,
          2
        )
      );

      // ----------------------------------------
      // Fetch Activities + Count
      // ----------------------------------------
      const [
        activities,
        total,
      ] = await Promise.all([
        prisma.amigoUserActivity.findMany({
          where,
          orderBy: {
            createdDate: "desc",
          },
          skip,
          take: limitNumber,
        }),

        prisma.amigoUserActivity.count({
          where,
        }),
      ]);

      return res.status(200).json({
        status: true,
        message:
          "Customer activities fetched successfully",
        data: {
          activities,
          pagination: {
            total,
            page: pageNumber,
            limit: limitNumber,
            total_pages: Math.ceil(
              total / limitNumber
            ),
            has_next:
              pageNumber * limitNumber <
              total,
          },
        },
      });
    } catch (error) {
      console.error(
        "Customer activity fetch error:",
        error
      );

      return res.status(500).json({
        status: false,
        message:
          "Failed to fetch customer activities",
        error: error.message,
      });
    }
  }
);

// CUSTOMER LOG LIST
router.post("/customer/logs", requireAdminAuth, async (req, res) => {
  try {
    const {
      user_id,
      page = 1,
      limit = 10,
      search = "",
      source = "",
      activity = "",
      fromDate,
      toDate,
    } = req.body || {};

    if (!user_id) {
      return res.status(400).json({
        status: false,
        message: "user_id is required",
      });
    }

    console.log("Customer logs request:", {
      user_id,
      userIdType: typeof user_id,
      fromDate,
      toDate,
      search,
      source,
      activity,
    });

    const pageNumber = Math.max(Number(page) || 1, 1);
    const limitNumber = Math.max(Number(limit) || 10, 1);
    const skip = (pageNumber - 1) * limitNumber;

    // IMPORTANT:
    // Make sure this matches your Prisma schema type.
    // If userId is Int -> Number(user_id)
    // If userId is String -> String(user_id)
    const where = {
      userId: Number(user_id),
    };

    // ----------------------------------------
    // Search
    // ----------------------------------------
    if (search && search.trim()) {
      const searchValue = search.trim();

      where.OR = [
        {
          activity: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          source: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          ipV4: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          ipV6: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
        {
          userAgent: {
            contains: searchValue,
            mode: "insensitive",
          },
        },
      ];
    }

    // ----------------------------------------
    // Source
    // ----------------------------------------
    if (source && source.trim()) {
      where.source = source.trim();
    }

    // ----------------------------------------
    // Activity
    // ----------------------------------------
    if (activity && activity.trim()) {
      where.activity = activity.trim();
    }

    // ----------------------------------------
    // Date Filter
    // ----------------------------------------
    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const from = new Date(`${fromDate}T00:00:00+05:30`);

        if (!Number.isNaN(from.getTime())) {
          where.createdAt.gte = from;
        }
      }

      if (toDate) {
        const to = new Date(`${toDate}T23:59:59.999+05:30`);

        if (!Number.isNaN(to.getTime())) {
          where.createdAt.lte = to;
        }
      }
    }

    console.log("Final Prisma where:", JSON.stringify(where, null, 2));

    // ----------------------------------------
    // Fetch Logs + Count
    // ----------------------------------------
    const [logs, total] = await Promise.all([
      prisma.amigoActivityLog.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limitNumber,
      }),

      prisma.amigoActivityLog.count({
        where,
      }),
    ]);

    return res.status(200).json({
      status: true,
      message: "Customer logs fetched successfully",
      data: {
        logs,
        pagination: {
          total,
          page: pageNumber,
          limit: limitNumber,
          total_pages: Math.ceil(total / limitNumber),
          has_next: pageNumber * limitNumber < total,
        },
      },
    });
  } catch (error) {
    console.error("Customer logs fetch error:", error);

    return res.status(500).json({
      status: false,
      message: "Failed to fetch customer logs",
      error: error.message,
    });
  }
});

module.exports = router;
