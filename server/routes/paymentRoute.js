const express = require("express");
const router = express.Router();
const prisma = require("../prisma");
const { upload, getImageUrl } = require("../middleware/upload");
const { createUserActivity } = require("../utils/userActivity");

/**
 * Create Payment Gateway
 */
router.post(
  "/payment-gateway/create",
  upload.single("logo"),
  async (req, res) => {
    try {
      const {
        gatewayName,
        paymode,
        notes,
        keyName,
        keyValue,
        status,
        standardStatus,
        sipStatus,
      } = req.body;

      const logo = req.file ? req.file.filename : "";

      const parsedKeyName = JSON.parse(keyName);
      const parsedKeyValue = JSON.parse(keyValue);

      // Required field validation
      if (!gatewayName?.trim()) {
        return res.status(400).json({
          success: false,
          message: "Gateway name is required.",
        });
      }

      if (!paymode) {
        return res.status(400).json({
          success: false,
          message: "Pay mode is required.",
        });
      }

      if (status === undefined || status === null || status === "") {
        return res.status(400).json({
          success: false,
          message: "Status is required.",
        });
      }

      // Duplicate validation
      const existingGateway = await prisma.amigoPaygateway.findFirst({
        where: {
          gatewayName: gatewayName.trim(),
        },
      });

      if (existingGateway) {
        return res.status(400).json({
          success: false,
          message: "Payment gateway already exists.",
        });
      }

      // Create Payment Gateway
      const gateway = await prisma.amigoPaygateway.create({
        data: {
          gatewayName: gatewayName.trim(),
          paymode,
          logo,
          notes,
          keyName: parsedKeyName,
          keyValue: parsedKeyValue,
          status: Number(status),
          standardStatus: Number(standardStatus),
          sipStatus: Number(sipStatus),
        },
      });

      try {
        await createUserActivity({
          activityType: "payment_gateway_created",
          userId: req.user?.id || null,
          orderId: null,
          source: {
            gatewayId: gateway.id,
            gatewayName: gateway.gatewayName,
            paymode: gateway.paymode,
          },
        });
      } catch (activityErr) {
        console.error(
          "Payment gateway activity creation failed:",
          activityErr.message,
        );
      }

      return res.json({
        success: true,
        message: "Payment gateway created successfully.",
        data: gateway,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },
);

/**
 * Get All Payment Gateways
 */
router.post("/payment-gateway/list", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      gatewayName,
      paymode,
      status,
      fromDate,
      toDate,
      sortField,
      sortOrder,
    } = req.body || {};

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.max(Number(limit) || 10, 1);

    const skip = (currentPage - 1) * pageLimit;

    const where = {};

    // -----------------------------------------
    // SEARCH
    // -----------------------------------------
    if (search?.trim()) {
      where.gatewayName = {
        contains: search.trim(),
        mode: "insensitive",
      };
    }

    // -----------------------------------------
    // GATEWAY NAME FILTER
    // -----------------------------------------
    if (gatewayName?.trim()) {
      where.gatewayName = {
        contains: gatewayName.trim(),
        mode: "insensitive",
      };
    }

    // -----------------------------------------
    // PAY MODE FILTER
    // -----------------------------------------
    if (paymode) {
      where.paymode = paymode;
    }

    // -----------------------------------------
    // STATUS FILTER
    // -----------------------------------------
    if (status !== "" && status !== undefined && status !== null) {
      where.status = Number(status);
    }

    // -----------------------------------------
    // DATE FILTER
    // -----------------------------------------
    if (fromDate || toDate) {
      where.createdAt = {};

      if (fromDate) {
        const startDate = new Date(fromDate);

        if (!isNaN(startDate.getTime())) {
          where.createdAt.gte = startDate;
        }
      }

      if (toDate) {
        const endDate = new Date(toDate);

        if (!isNaN(endDate.getTime())) {
          endDate.setHours(23, 59, 59, 999);
          where.createdAt.lte = endDate;
        }
      }
    }

    // -----------------------------------------
    // SORT
    // -----------------------------------------
    const allowedSortFields = [
      "id",
      "gatewayName",
      "paymode",
      "status",
      "standardStatus",
      "sipStatus",
      "createdAt",
      "updatedAt",
    ];

    let orderBy = {
      createdAt: "desc",
    };

    if (sortField && allowedSortFields.includes(sortField)) {
      orderBy = {
        [sortField]: String(sortOrder).toLowerCase() === "asc" ? "asc" : "desc",
      };
    }

    // -----------------------------------------
    // GET DATA
    // -----------------------------------------
    const [totalCount, gateways] = await prisma.$transaction([
      prisma.amigoPaygateway.count({
        where,
      }),

      prisma.amigoPaygateway.findMany({
        where,
        skip,
        take: pageLimit,
        orderBy,
      }),
    ]);

    // -----------------------------------------
    // FORMAT LOGO URL
    // -----------------------------------------
    const formattedGateways = gateways.map((gateway) => ({
      ...gateway,
      logo: gateway.logo ? getImageUrl(gateway.logo) : null,
    }));

    // -----------------------------------------
    // RESPONSE
    // -----------------------------------------
    return res.status(200).json({
      success: true,
      data: formattedGateways,
      pagination: {
        page: currentPage,
        limit: pageLimit,
        totalCount,
        totalPages: Math.ceil(totalCount / pageLimit),
      },
    });
  } catch (error) {
    console.error("Payment gateway list error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment gateways.",
      error: error.message,
    });
  }
});

/**
 * Get Payment Gateway By Id
 */
router.post("/payment-gateway/details", async (req, res) => {
  try {
    const { id } = req.body;

    const gateway = await prisma.amigoPaygateway.findUnique({
      where: {
        id: Number(id),
      },
    });

    if (!gateway) {
      return res.json({
        success: false,
        message: "Payment gateway not found.",
      });
    }

    return res.json({
      success: true,
      data: gateway,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

/**
 * Update Payment Gateway
 */
router.post(
  "/payment-gateway/update/:id",
  upload.single("logo"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment gateway id.",
        });
      }

      const { gatewayName, paymode, notes, keyName, keyValue, status } =
        req.body;

      // Check if payment gateway exists
      const existingGateway = await prisma.amigoPaygateway.findUnique({
        where: {
          id,
        },
      });

      if (!existingGateway) {
        return res.status(404).json({
          success: false,
          message: "Payment gateway not found.",
        });
      }

      // Duplicate validation
      if (gatewayName?.trim()) {
        const duplicateGateway = await prisma.amigoPaygateway.findFirst({
          where: {
            gatewayName: gatewayName.trim(),
            NOT: {
              id,
            },
          },
        });

        if (duplicateGateway) {
          return res.status(400).json({
            success: false,
            message: "Payment gateway already exists.",
          });
        }
      }

      // Keep old logo if new logo is not uploaded
      let logo = existingGateway.logo;

      if (req.file) {
        logo = req.file.filename;
      }

      const updateData = {};

      if (gatewayName !== undefined)
        updateData.gatewayName = gatewayName.trim();

      if (paymode !== undefined) updateData.paymode = paymode;

      updateData.logo = logo;

      if (notes !== undefined) updateData.notes = notes;

      if (keyName !== undefined) updateData.keyName = JSON.parse(keyName);

      if (keyValue !== undefined) updateData.keyValue = JSON.parse(keyValue);

      if (status !== undefined) updateData.status = Number(status);

      const gateway = await prisma.amigoPaygateway.update({
        where: {
          id,
        },
        data: updateData,
      });

      try {
        await createUserActivity({
          activityType: "payment_gateway_updated",
          userId: req.user?.id || null,
          orderId: null,
          source: {
            gatewayId: gateway.id,
            gatewayName: gateway.gatewayName,
            paymode: gateway.paymode,
          },
        });
      } catch (activityErr) {
        console.error(
          "Payment gateway update activity failed:",
          activityErr.message,
        );
      }

      return res.json({
        success: true,
        message: "Payment gateway updated successfully.",
        data: gateway,
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },
);

router.post("/payment-gateway/update-status/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    const gateway = await prisma.amigoPaygateway.update({
      where: { id },
      data: {
        status: Number(status),
      },
    });

    try {
      await createUserActivity({
        activityType: "payment_gateway_status_updated",
        userId: req.user?.id || null,
        orderId: null,
        source: {
          gatewayId: gateway.id,
          gatewayName: gateway.gatewayName,
          status: Number(status),
        },
      });
    } catch (activityErr) {
      console.error(
        "Payment gateway status activity failed:",
        activityErr.message,
      );
    }

    return res.json({
      success: true,
      message: `Payment Gateway ${
        Number(status) === 0 ? "published" : "unpublished"
      } successfully.`,
      data: gateway,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

router.post("/payment-gateway/update-feature/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { field, value } = req.body;

    if (!["standardStatus", "sipStatus"].includes(field)) {
      return res.status(400).json({
        success: false,
        message: "Invalid field.",
      });
    }

    const gateway = await prisma.amigoPaygateway.update({
      where: { id },
      data: {
        [field]: Number(value),
      },
    });

    try {
      await createUserActivity({
        activityType: "payment_gateway_feature_updated",
        userId: req.user?.id || null,
        orderId: null,
        source: {
          gatewayId: gateway.id,
          gatewayName: gateway.gatewayName,
          field,
          value: Number(value),
        },
      });
    } catch (activityErr) {
      console.error(
        "Payment gateway feature activity failed:",
        activityErr.message,
      );
    }

    return res.json({
      success: true,
      message: "Status updated successfully.",
      data: gateway,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

/**
 * Delete Payment Gateway
 */
router.post("/payment-gateway/delete/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment gateway id.",
      });
    }

    // Check if the gateway exists
    const gateway = await prisma.amigoPaygateway.findUnique({
      where: { id },
    });

    if (!gateway) {
      return res.status(404).json({
        success: false,
        message: "Payment gateway not found.",
      });
    }

    await prisma.amigoPaygateway.delete({
      where: { id },
    });

    return res.json({
      success: true,
      message: "Payment gateway deleted successfully.",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
