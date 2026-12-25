const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ---------- Helpers ----------

const OWN_TABLE_SORT_FIELDS = new Set([
  "id",
  "dailyLimit",
  "weeklyLimit",
  "monthlyLimit",
]);

const JOINED_SORT_FIELDS = new Set(["userName", "mobileNumber"]);

const LIMIT_TYPE_TO_FIELD = {
  DAILY: "dailyLimit",
  WEEKLY: "weeklyLimit",
  MONTHLY: "monthlyLimit",
};

function toPositiveInt(value, fieldName) {
  const num = Number(value);

  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    throw new Error(`${fieldName} must be a whole number that is 0 or greater`);
  }

  return num;
}

function normalizeLimitType(value) {
  const upper = String(value || "").toUpperCase();

  if (LIMIT_TYPE_TO_FIELD[upper]) {
    return upper;
  }

  return null;
}

// Fetches the users behind a set of userIds and returns a Map<id, user>
// so the withdrawal-limit rows can be joined with name/mobile for display.
async function getUsersMapByIds(userIds) {
  if (userIds.length === 0) return new Map();

  const users = await prisma.amigoUsers.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      fullName: true,
      userName: true,
      phoneNumber: true,
    },
  });

  return new Map(users.map((u) => [u.id, u]));
}

function toDisplayRow(row, usersMap) {
  const user = usersMap.get(row.userId);

  return {
    id: row.id,
    userId: row.userId,
    userName: user?.fullName || user?.userName || "Unknown User",
    mobileNumber: user?.phoneNumber || "-",
    dailyLimit: row.dailyLimit,
    weeklyLimit: row.weeklyLimit,
    monthlyLimit: row.monthlyLimit,
  };
}

// ---------- Default user list (shown when the user picker is focused, before typing) ----------

router.get("/list-users-for-limit", requireAdminAuth, async (req, res) => {
  try {
    const users = await prisma.amigoUsers.findMany({
      select: {
        id: true,
        fullName: true,
        userName: true,
        phoneNumber: true,
      },
      orderBy: { created: "desc" },
    });

    res.json({
      success: true,
      users,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// ---------- List (with per-field filters, sorting, pagination) ----------

router.post(
  "/get-withdrawal-limit-list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        page = 1,
        limit = 50,
        sortField = "id",
        sortOrder = "desc",
        filters = {},
      } = req.body;

      const pageNum = Math.max(1, Number(page) || 1);
      const pageSize = Math.max(1, Number(limit) || 50);
      const order = sortOrder === "asc" ? "asc" : "desc";

      const {
        userName: userNameFilter,
        mobileNumber: mobileFilter,
        dailyLimitMin,
        weeklyLimitMin,
        monthlyLimitMin,
      } = filters;

      // Resolve userId filter if name/mobile filters are set, since those
      // fields live on amigoUsers, not on amigo_withdrawal_limit_list.
      let userIdFilter = null;

      if (
        (userNameFilter && userNameFilter.trim()) ||
        (mobileFilter && mobileFilter.trim())
      ) {
        const userWhereAnd = [];

        if (userNameFilter && userNameFilter.trim()) {
          userWhereAnd.push({
            OR: [
              {
                fullName: {
                  contains: userNameFilter.trim(),
                  mode: "insensitive",
                },
              },
              {
                userName: {
                  contains: userNameFilter.trim(),
                  mode: "insensitive",
                },
              },
            ],
          });
        }

        if (mobileFilter && mobileFilter.trim()) {
          userWhereAnd.push({
            OR: [
              {
                phoneNumber: {
                  contains: mobileFilter.trim(),
                  mode: "insensitive",
                },
              },
              {
                whatsappNumber: {
                  contains: mobileFilter.trim(),
                  mode: "insensitive",
                },
              },
            ],
          });
        }

        const matchedUsers = await prisma.amigoUsers.findMany({
          where: { AND: userWhereAnd },
          select: { id: true },
        });

        userIdFilter = matchedUsers.map((u) => u.id);

        if (userIdFilter.length === 0) {
          return res.json({
            success: true,
            data: [],
            pagination: {
              page: pageNum,
              limit: pageSize,
              total: 0,
              totalPages: 0,
            },
          });
        }
      }

      const where = {
        ...(userIdFilter ? { userId: { in: userIdFilter } } : {}),
        ...(dailyLimitMin !== undefined && dailyLimitMin !== ""
          ? { dailyLimit: { gte: Number(dailyLimitMin) } }
          : {}),
        ...(weeklyLimitMin !== undefined && weeklyLimitMin !== ""
          ? { weeklyLimit: { gte: Number(weeklyLimitMin) } }
          : {}),
        ...(monthlyLimitMin !== undefined && monthlyLimitMin !== ""
          ? { monthlyLimit: { gte: Number(monthlyLimitMin) } }
          : {}),
      };

      if (JOINED_SORT_FIELDS.has(sortField)) {
        // Sorting by a field that lives on the joined users table:
        // fetch the full filtered set, join, sort in memory, then paginate.
        const allRows = await prisma.amigoWithdrawalLimitList.findMany({
          where,
        });

        const usersMap = await getUsersMapByIds(allRows.map((r) => r.userId));
        const joined = allRows.map((row) => toDisplayRow(row, usersMap));

        joined.sort((a, b) => {
          const aVal = String(a[sortField] || "").toLowerCase();
          const bVal = String(b[sortField] || "").toLowerCase();

          if (aVal < bVal) return order === "asc" ? -1 : 1;
          if (aVal > bVal) return order === "asc" ? 1 : -1;
          return 0;
        });

        const total = joined.length;
        const start = (pageNum - 1) * pageSize;
        const data = joined.slice(start, start + pageSize);

        return res.json({
          success: true,
          data,
          pagination: {
            page: pageNum,
            limit: pageSize,
            total,
            totalPages: Math.ceil(total / pageSize),
          },
        });
      }

      // Sorting by a field on amigo_withdrawal_limit_list itself: DB-level sort + pagination.
      const orderByField = OWN_TABLE_SORT_FIELDS.has(sortField)
        ? sortField
        : "id";

      const [total, rows] = await Promise.all([
        prisma.amigoWithdrawalLimitList.count({ where }),
        prisma.amigoWithdrawalLimitList.findMany({
          where,
          orderBy: { [orderByField]: order },
          skip: (pageNum - 1) * pageSize,
          take: pageSize,
        }),
      ]);

      const usersMap = await getUsersMapByIds(rows.map((r) => r.userId));
      const data = rows.map((row) => toDisplayRow(row, usersMap));

      res.json({
        success: true,
        data,
        pagination: {
          page: pageNum,
          limit: pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  },
);

// ---------- Save (create or update a single limit type's value) ----------

router.post("/save-withdrawal-limit", requireAdminAuth, async (req, res) => {
  try {
    const { id, userId, limitType, limitValue } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "userId is required",
      });
    }

    const normalizedLimitType = normalizeLimitType(limitType);

    if (!normalizedLimitType) {
      return res.status(400).json({
        success: false,
        message: "limitType must be one of 'DAILY', 'WEEKLY' or 'MONTHLY'",
      });
    }

    let normalizedValue;

    try {
      normalizedValue = toPositiveInt(limitValue, "Limit value");
    } catch (validationErr) {
      return res.status(400).json({
        success: false,
        message: validationErr.message,
      });
    }

    const userIdNum = Number(userId);

    const user = await prisma.amigoUsers.findUnique({
      where: { id: userIdNum },
      select: { id: true },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Selected user was not found",
      });
    }

    const fieldToSet = LIMIT_TYPE_TO_FIELD[normalizedLimitType];

    // Only one limit type is active per user at a time — saving one
    // clears the other two back to 0 rather than leaving stale values
    // from a previous save sitting in the table/DB.
    const limitFieldsData = {
      dailyLimit: 0,
      weeklyLimit: 0,
      monthlyLimit: 0,
      [fieldToSet]: normalizedValue,
    };

    let saved;

    if (id) {
      // Editing an existing row — update the user (in case it changed)
      // and reset all three limit fields, keeping only the selected type's value.
      saved = await prisma.amigoWithdrawalLimitList.update({
        where: { id: Number(id) },
        data: {
          userId: userIdNum,
          ...limitFieldsData,
        },
      });
    } else {
      // Adding new — if this user already has a limit row, reset it to
      // the newly selected type instead of creating a duplicate row.
      const existing = await prisma.amigoWithdrawalLimitList.findFirst({
        where: { userId: userIdNum },
      });

      if (existing) {
        saved = await prisma.amigoWithdrawalLimitList.update({
          where: { id: existing.id },
          data: limitFieldsData,
        });
      } else {
        saved = await prisma.amigoWithdrawalLimitList.create({
          data: {
            userId: userIdNum,
            ...limitFieldsData,
          },
        });
      }
    }

    res.json({
      success: true,
      message: "Withdrawal limit saved successfully",
      data: saved,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// ---------- Delete ----------

router.post("/delete-withdrawal-limit", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "id is required",
      });
    }

    await prisma.amigoWithdrawalLimitList.delete({
      where: { id: Number(id) },
    });

    res.json({
      success: true,
      message: "Withdrawal limit deleted successfully",
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

module.exports = router;
