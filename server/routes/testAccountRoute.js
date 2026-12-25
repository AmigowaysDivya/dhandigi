const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ============================================================
// HELPERS
// ============================================================

const toBoolean = (value, defaultValue = false) => {
  if (value === true || value === 1 || value === "1" || value === "true") {
    return true;
  }

  if (value === false || value === 0 || value === "0" || value === "false") {
    return false;
  }

  return defaultValue;
};

const cleanString = (value) => {
  if (value === undefined || value === null) {
    return null;
  }

  const result = String(value).trim();

  return result || null;
};

const normalizeTestAccount = (account) => {
  if (!account) {
    return null;
  }

  return {
    id: account.id,
    userId: account.userId,
    isActive: account.isActive,
    sms: account.sms,
    email: account.email,
    whatsapp: account.whatsapp,
    mobilePush: account.mobilePush,
    webPush: account.webPush,
    staticOtp: account.staticOtp,
    staticMpin: account.staticMpin,
    saveOrder: account.saveOrder,
    buyOrder: account.buyOrder,
    sellOrder: account.sellOrder,
    chitOrder: account.chitOrder,
    transaction: account.transaction,
    ipAddress: account.ipAddress,
    payment_gateway_permissions: account.paymentGatewayPermissions ?? {
      digigold: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
      chit: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
      buy_order: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
    },
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,

    user: account.user
      ? {
          id: account.user.id,
          customerId: account.user.customerId,
          customerSeries: account.user.customerSeries,
          fullName: account.user.fullName,
          email: account.user.email,
          phoneNumber: account.user.phoneNumber,
          userType: account.user.userType,
        }
      : null,
  };
};

// ============================================================
// COMMON USER SELECT
// ============================================================

const userSelect = {
  id: true,
  customerId: true,
  customerSeries: true,
  fullName: true,
  email: true,
  phoneNumber: true,
  userType: true,
};

router.post("/test-account/save", requireAdminAuth, async (req, res) => {
  try {
    const {
      id = null,
      user_id,
      is_active = true,
      sms = false,
      email = false,
      whatsapp = false,
      mobile_push = false,
      web_push = false,
      static_otp = null,
      static_mpin = null,
      save_order = false,
      buy_order = false,
      sell_order = false,
      chit_order = false,
      transaction = false,
      ip_address = null,
      payment_gateway_permissions = {},
    } = req.body;

    // --------------------------------------------------------
    // VALIDATE USER ID
    // --------------------------------------------------------

    const userId = Number(user_id);

    if (!userId || Number.isNaN(userId)) {
      return res.status(400).json({
        success: false,
        message: "Valid customer is required.",
      });
    }

    // --------------------------------------------------------
    // FIND USER
    // --------------------------------------------------------

    const user = await prisma.amigoUsers.findUnique({
      where: {
        id: userId,
      },
      select: userSelect,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Customer not found.",
      });
    }

    // --------------------------------------------------------
    // STATIC OTP VALIDATION
    // --------------------------------------------------------

    const staticOtp = cleanString(static_otp);

    if (staticOtp && !/^\d{4}$/.test(staticOtp)) {
      return res.status(400).json({
        success: false,
        message: "Static OTP must contain exactly 4 digits.",
      });
    }

    // --------------------------------------------------------
    // STATIC MPIN VALIDATION
    // --------------------------------------------------------

    const staticMpin = cleanString(static_mpin);

    if (staticMpin && !/^\d{4}$/.test(staticMpin)) {
      return res.status(400).json({
        success: false,
        message: "Static MPIN must contain exactly 4 digits.",
      });
    }

    const defaultGatewayPermissions = {
      digigold: {
        standard: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
        sip: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
      },
      chit: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
      buy_order: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
    };

    if (
      !payment_gateway_permissions ||
      typeof payment_gateway_permissions !== "object" ||
      Array.isArray(payment_gateway_permissions)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment gateway permissions.",
      });
    }

    const normalizedGatewayPermissions = {
      digigold: {
        standard: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
        sip: {
          phonepe: false,
          ccavenue: false,
          razorpay: false,
        },
      },
      chit: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
      buy_order: {
        phonepe: false,
        ccavenue: false,
        razorpay: false,
      },
    };

    // --------------------------------------------------------
    // NORMALIZE DIGIGOLD STANDARD AND SIP PERMISSIONS
    // --------------------------------------------------------

    const digigoldPermissions = payment_gateway_permissions.digigold ?? {};

    if (
      typeof digigoldPermissions !== "object" ||
      digigoldPermissions === null ||
      Array.isArray(digigoldPermissions)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid Digigold payment gateway permissions.",
      });
    }

    for (const orderType of ["standard", "sip"]) {
      const submittedOrderPermissions = digigoldPermissions[orderType] ?? {};

      if (
        typeof submittedOrderPermissions !== "object" ||
        submittedOrderPermissions === null ||
        Array.isArray(submittedOrderPermissions)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid Digigold ${orderType} permissions.`,
        });
      }

      for (const gateway of ["phonepe", "ccavenue", "razorpay"]) {
        normalizedGatewayPermissions.digigold[orderType][gateway] = toBoolean(
          submittedOrderPermissions[gateway] ?? false,
        );
      }
    }

    // --------------------------------------------------------
    // NORMALIZE CHIT AND BUY ORDER PERMISSIONS
    // --------------------------------------------------------

    for (const module of ["chit", "buy_order"]) {
      const submittedGateways = payment_gateway_permissions[module] ?? {};

      if (
        typeof submittedGateways !== "object" ||
        submittedGateways === null ||
        Array.isArray(submittedGateways)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid payment gateway permissions for ${module}.`,
        });
      }

      for (const gateway of ["phonepe", "ccavenue", "razorpay"]) {
        normalizedGatewayPermissions[module][gateway] = toBoolean(
          submittedGateways[gateway] ?? false,
        );
      }
    }

    // --------------------------------------------------------
    // PREPARE TEST ACCOUNT DATA
    // --------------------------------------------------------

    const testAccountData = {
      isActive: toBoolean(is_active),
      sms: toBoolean(sms),
      email: toBoolean(email),
      whatsapp: toBoolean(whatsapp),
      mobilePush: toBoolean(mobile_push),
      webPush: toBoolean(web_push),

      staticOtp,
      staticMpin,

      saveOrder: toBoolean(save_order),
      buyOrder: toBoolean(buy_order),
      sellOrder: toBoolean(sell_order),
      chitOrder: toBoolean(chit_order),
      transaction: toBoolean(transaction),

      ipAddress: Array.isArray(ip_address) ? ip_address : [],

      paymentGatewayPermissions: normalizedGatewayPermissions,
    };

    // --------------------------------------------------------
    // FIND EXISTING TEST ACCOUNT
    // --------------------------------------------------------
    //
    // If editing:
    //   id is available -> find by id
    //
    // If adding:
    //   no id -> find by userId
    //
    // This prevents duplicate test accounts for the same customer.
    // --------------------------------------------------------

    let existingTestAccount = null;

    if (id) {
      existingTestAccount = await prisma.amigoTestAccount.findUnique({
        where: {
          id: Number(id),
        },
      });

      if (!existingTestAccount) {
        return res.status(404).json({
          success: false,
          message: "Test account not found.",
        });
      }

      // ------------------------------------------------------
      // PREVENT MOVING THIS ACCOUNT TO ANOTHER CUSTOMER
      // IF THAT CUSTOMER ALREADY HAS A TEST ACCOUNT
      // ------------------------------------------------------

      if (existingTestAccount.userId !== userId) {
        const customerTestAccount = await prisma.amigoTestAccount.findUnique({
          where: {
            userId,
          },
        });

        if (customerTestAccount) {
          return res.status(409).json({
            success: false,
            message: "This customer already has a test account.",
          });
        }
      }
    } else {
      // ------------------------------------------------------
      // CREATE MODE
      // ------------------------------------------------------

      existingTestAccount = await prisma.amigoTestAccount.findUnique({
        where: {
          userId,
        },
      });
    }

    // ========================================================
    // UPDATE EXISTING
    // ========================================================

    if (existingTestAccount) {
      const updated = await prisma.$transaction(async (tx) => {
        // Update test account
        const testAccount = await tx.amigoTestAccount.update({
          where: {
            id: existingTestAccount.id,
          },

          data: {
            userId,
            ...testAccountData,
          },

          include: {
            user: {
              select: userSelect,
            },
          },
        });

        // ----------------------------------------------------
        // MARK USER AS TEST USER
        // ----------------------------------------------------

        await tx.amigoUsers.update({
          where: {
            id: userId,
          },

          data: {
            userType: "test",
          },
        });

        return testAccount;
      });

      return res.status(200).json({
        success: true,
        message: "Test account updated successfully.",
        data: normalizeTestAccount(updated),
      });
    }

    // ========================================================
    // CREATE NEW
    // ========================================================

    const created = await prisma.$transaction(async (tx) => {
      // Create test account
      const testAccount = await tx.amigoTestAccount.create({
        data: {
          userId,
          ...testAccountData,
        },

        include: {
          user: {
            select: userSelect,
          },
        },
      });

      // ------------------------------------------------------
      // MARK USER AS TEST USER
      // ------------------------------------------------------

      await tx.amigoUsers.update({
        where: {
          id: userId,
        },

        data: {
          userType: "test",
        },
      });

      return testAccount;
    });

    return res.status(201).json({
      success: true,
      message: "Test account created successfully.",
      data: normalizeTestAccount(created),
    });
  } catch (error) {
    console.error("Test account save error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save test account.",
      error: error.message,
    });
  }
});

router.post("/test-account/list", async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "", status = "" } = req.body;

    // --------------------------------------------------------
    // PAGINATION
    // --------------------------------------------------------

    const pageNumber = Math.max(1, Number(page) || 1);

    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 10));

    const skip = (pageNumber - 1) * pageLimit;

    // --------------------------------------------------------
    // WHERE
    // --------------------------------------------------------

    const where = {};

    // --------------------------------------------------------
    // STATUS
    // --------------------------------------------------------

    if (status !== "" && status !== null && status !== undefined) {
      where.isActive = toBoolean(status);
    }

    // --------------------------------------------------------
    // SEARCH CUSTOMER
    // --------------------------------------------------------

    const searchText = String(search || "").trim();

    if (searchText) {
      where.user = {
        OR: [
          {
            fullName: {
              contains: searchText,
              mode: "insensitive",
            },
          },

          {
            customerId: {
              contains: searchText,
              mode: "insensitive",
            },
          },

          {
            phoneNumber: {
              contains: searchText,
              mode: "insensitive",
            },
          },

          {
            email: {
              contains: searchText,
              mode: "insensitive",
            },
          },
        ],
      };
    }

    // --------------------------------------------------------
    // QUERY
    // --------------------------------------------------------

    const [total, records] = await Promise.all([
      prisma.amigoTestAccount.count({
        where,
      }),

      prisma.amigoTestAccount.findMany({
        where,
        skip,
        take: pageLimit,
        orderBy: {
          id: "desc",
        },

        include: {
          user: {
            select: userSelect,
          },
        },
      }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Test accounts fetched successfully.",
      data: {
        records: records.map(normalizeTestAccount),
        total,
        page: pageNumber,
        limit: pageLimit,
        totalPages: Math.ceil(total / pageLimit),
      },
    });
  } catch (error) {
    console.error("Test account list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch test accounts.",
      error: error.message,
    });
  }
});

router.post("/test-account/get", requireAdminAuth, async (req, res) => {
  try {
    const { id, user_id } = req.body;

    const accountId =
      id !== undefined && id !== null && id !== "" ? Number(id) : null;

    const userId =
      user_id !== undefined && user_id !== null && user_id !== ""
        ? Number(user_id)
        : null;

    if (accountId && !Number.isNaN(accountId)) {
      const testAccount = await prisma.amigoTestAccount.findUnique({
        where: {
          id: accountId,
        },

        include: {
          user: {
            select: userSelect,
          },
        },
      });

      if (!testAccount) {
        return res.status(404).json({
          success: false,
          message: "Test account not found.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Test account fetched successfully.",
        data: normalizeTestAccount(testAccount),
      });
    }

    if (userId && !Number.isNaN(userId)) {
      const testAccount = await prisma.amigoTestAccount.findUnique({
        where: {
          userId,
        },

        include: {
          user: {
            select: userSelect,
          },
        },
      });

      if (!testAccount) {
        return res.status(404).json({
          success: false,
          message: "Test account not found.",
        });
      }

      return res.status(200).json({
        success: true,
        message: "Test account fetched successfully.",
        data: normalizeTestAccount(testAccount),
      });
    }

    return res.status(400).json({
      success: false,
      message: "Test account ID or customer ID is required.",
    });
  } catch (error) {
    console.error("Test account get error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch test account.",
      error: error.message,
    });
  }
});

router.post("/test-account/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body.id);

    if (!id || Number.isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "Valid test account ID is required.",
      });
    }

    // --------------------------------------------------------
    // FIND TEST ACCOUNT
    // --------------------------------------------------------

    const testAccount = await prisma.amigoTestAccount.findUnique({
      where: {
        id,
      },

      include: {
        user: {
          select: userSelect,
        },
      },
    });

    if (!testAccount) {
      return res.status(404).json({
        success: false,
        message: "Test account not found.",
      });
    }

    // --------------------------------------------------------
    // DELETE + RESTORE USER TYPE
    // --------------------------------------------------------

    await prisma.$transaction(async (tx) => {
      await tx.amigoTestAccount.delete({
        where: {
          id,
        },
      });

      await tx.amigoUsers.update({
        where: {
          id: testAccount.userId,
        },

        data: {
          userType: "customer",
        },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Test account deleted successfully.",
    });
  } catch (error) {
    console.error("Test account delete error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete test account.",
      error: error.message,
    });
  }
});

router.post("/test-account/transactions", requireAdminAuth, async (req, res) => {
  try {
    const { testAccountId } = req.body;

    const accountId = Number(testAccountId);

    if (
      !testAccountId ||
      !Number.isInteger(accountId) ||
      accountId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid test account ID is required.",
      });
    }

    // 1. Find the test account
    const testAccount = await prisma.amigoTestAccount.findUnique({
      where: {
        id: accountId,
      },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!testAccount) {
      return res.status(404).json({
        success: false,
        message: "Test account not found.",
      });
    }

    // 2. Find transactions belonging to the associated customer
    const transactions = await prisma.digiWalletTransaction.findMany({
      where: {
        userId: testAccount.userId,
        testAccount: "test"
      },
      orderBy: {
        id: "desc",
      },
    });

    // 3. Return the result
    return res.status(200).json({
      success: true,
      message: "Test account transactions fetched successfully.",
      data: {
        testAccountId: testAccount.id,
        userId: testAccount.userId,
        total: transactions.length,
        records: transactions,
      },
    });
  } catch (error) {
    console.error("Get test account transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch test account transactions.",
    });
  }
});

module.exports = router;
