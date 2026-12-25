// routes/redeemSettingsRoute.js

const express = require("express");
const router = express.Router();

const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

/* =========================================================
   HELPERS
========================================================= */

/**
 * Convert frontend yes/no value to database 1/0
 */
const toIntFlag = (value) => {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (value === "yes" || value === true || value === 1 || value === "1") {
    return 1;
  }

  if (value === "no" || value === false || value === 0 || value === "0") {
    return 0;
  }

  return undefined;
};


/**
 * Convert database 1/0 to frontend yes/no
 */
const toYesNo = (value) => {
  return Number(value) === 1 ? "yes" : "no";
};


/**
 * Validate string amount / weight
 *
 * Your Prisma fields are VARCHAR(10), so values are stored as strings.
 */
const validateNumberField = (value, fieldName) => {
  if (value === undefined) {
    return {
      provided: false,
    };
  }

  if (value === null || String(value).trim() === "") {
    return {
      error: `${fieldName} is required`,
    };
  }

  const stringValue = String(value).trim();

  if (stringValue.length > 10) {
    return {
      error: `${fieldName} cannot exceed 10 characters`,
    };
  }

  const numberValue = Number(stringValue);

  if (!Number.isFinite(numberValue)) {
    return {
      error: `Invalid ${fieldName}`,
    };
  }

  if (numberValue < 0) {
    return {
      error: `${fieldName} cannot be negative`,
    };
  }

  return {
    provided: true,
    value: stringValue,
  };
};


/**
 * Format database record for frontend
 */
const formatRedeemSettings = (settings) => {
  if (!settings) {
    return null;
  }

  return {
    redeemByWeight: toYesNo(
      settings.redeemByWeight
    ),

    redeemByCash: toYesNo(
      settings.redeemByCash
    ),

    redeemByProducts: toYesNo(
      settings.redeemByProducts
    ),

    redeemByShop: toYesNo(
      settings.redeemByShop
    ),

    minimumSellGoldAmount:
      settings.minimumSellGoldAmount ?? "",

    maximumSellGoldAmount:
      settings.maximumSellGoldAmount ?? "",

    minimumSellSilverAmount:
      settings.minimumSellSilverAmount ?? "",

    maximumSellSilverAmount:
      settings.maximumSellSilverAmount ?? "",

    minimumSellGoldWeight:
      settings.minimumSellGoldWeight ?? "",

    maximumSellGoldWeight:
      settings.maximumSellGoldWeight ?? "",

    minimumSellSilverWeight:
      settings.minimumSellSilverWeight ?? "",

    maximumSellSilverWeight:
      settings.maximumSellSilverWeight ?? "",
  };
};


/* =========================================================
   GET REDEEM SETTINGS
   POST /get-redeem-settings
========================================================= */

router.post(
  "/get-redeem-settings",
  async (req, res) => {
    try {
      const settings =
        await prisma.amigoRedeemSettings.findFirst({
          orderBy: {
            id: "asc",
          },
        });

      /* -----------------------------------------------
         NO RECORD

         We don't create here.
         The save API will create it.
      ------------------------------------------------ */

      if (!settings) {
        return res.status(200).json({
          success: true,
          message:
            "Redeem settings record not found",

          data: {
            redeemByWeight: "no",
            redeemByCash: "no",
            redeemByProducts: "no",
            redeemByShop: "no",

            minimumSellGoldAmount: "0",
            maximumSellGoldAmount: "0",

            minimumSellSilverAmount: "0",
            maximumSellSilverAmount: "0",

            minimumSellGoldWeight: "0.0",
            maximumSellGoldWeight: "0",

            minimumSellSilverWeight: "0",
            maximumSellSilverWeight: "0",
          },
        });
      }

      /* -----------------------------------------------
         RECORD FOUND
      ------------------------------------------------ */

      return res.status(200).json({
        success: true,
        message:
          "Redeem settings fetched successfully",

        data: formatRedeemSettings(settings),
      });
    } catch (error) {
      console.error(
        "Get redeem settings error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch redeem settings",
        error: error.message,
      });
    }
  }
);


/* =========================================================
   SAVE REDEEM SETTINGS
   POST /save-redeem-settings
========================================================= */

router.post(
  "/save-redeem-settings",
  async (req, res) => {
    try {
      const {
        redeemByWeight,
        redeemByCash,
        redeemByProducts,
        redeemByShop,

        minimumSellGoldAmount,
        maximumSellGoldAmount,

        minimumSellSilverAmount,
        maximumSellSilverAmount,

        minimumSellGoldWeight,
        maximumSellGoldWeight,

        minimumSellSilverWeight,
        maximumSellSilverWeight,
      } = req.body;


      const updateData = {};

      /* =================================================
         REDEEM BY WEIGHT
      ================================================= */

      if (redeemByWeight !== undefined) {
        const value = toIntFlag(
          redeemByWeight
        );

        if (value === undefined) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid Redeem By Weight value",
          });
        }

        updateData.redeemByWeight = value;
      }


      /* =================================================
         REDEEM BY CASH
      ================================================= */

      if (redeemByCash !== undefined) {
        const value = toIntFlag(
          redeemByCash
        );

        if (value === undefined) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid Redeem By Cash value",
          });
        }

        updateData.redeemByCash = value;
      }


      /* =================================================
         REDEEM BY PRODUCTS
      ================================================= */

      if (redeemByProducts !== undefined) {
        const value = toIntFlag(
          redeemByProducts
        );

        if (value === undefined) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid Redeem By Products value",
          });
        }

        updateData.redeemByProducts = value;
      }


      /* =================================================
         REDEEM BY SHOP
      ================================================= */

      if (redeemByShop !== undefined) {
        const value = toIntFlag(
          redeemByShop
        );

        if (value === undefined) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid Redeem By Shop value",
          });
        }

        updateData.redeemByShop = value;
      }


      /* =================================================
         MINIMUM SELL GOLD AMOUNT
      ================================================= */

      const minGoldAmount =
        validateNumberField(
          minimumSellGoldAmount,
          "Minimum Sell Gold Amount"
        );

      if (minGoldAmount.error) {
        return res.status(400).json({
          success: false,
          message: minGoldAmount.error,
        });
      }

      if (minGoldAmount.provided) {
        updateData.minimumSellGoldAmount =
          minGoldAmount.value;
      }


      /* =================================================
         MAXIMUM SELL GOLD AMOUNT
      ================================================= */

      const maxGoldAmount =
        validateNumberField(
          maximumSellGoldAmount,
          "Maximum Sell Gold Amount"
        );

      if (maxGoldAmount.error) {
        return res.status(400).json({
          success: false,
          message: maxGoldAmount.error,
        });
      }

      if (maxGoldAmount.provided) {
        updateData.maximumSellGoldAmount =
          maxGoldAmount.value;
      }


      /* =================================================
         MINIMUM SELL SILVER AMOUNT
      ================================================= */

      const minSilverAmount =
        validateNumberField(
          minimumSellSilverAmount,
          "Minimum Sell Silver Amount"
        );

      if (minSilverAmount.error) {
        return res.status(400).json({
          success: false,
          message: minSilverAmount.error,
        });
      }

      if (minSilverAmount.provided) {
        updateData.minimumSellSilverAmount =
          minSilverAmount.value;
      }


      /* =================================================
         MAXIMUM SELL SILVER AMOUNT
      ================================================= */

      const maxSilverAmount =
        validateNumberField(
          maximumSellSilverAmount,
          "Maximum Sell Silver Amount"
        );

      if (maxSilverAmount.error) {
        return res.status(400).json({
          success: false,
          message: maxSilverAmount.error,
        });
      }

      if (maxSilverAmount.provided) {
        updateData.maximumSellSilverAmount =
          maxSilverAmount.value;
      }


      /* =================================================
         MINIMUM SELL GOLD WEIGHT
      ================================================= */

      const minGoldWeight =
        validateNumberField(
          minimumSellGoldWeight,
          "Minimum Sell Gold Weight"
        );

      if (minGoldWeight.error) {
        return res.status(400).json({
          success: false,
          message: minGoldWeight.error,
        });
      }

      if (minGoldWeight.provided) {
        updateData.minimumSellGoldWeight =
          minGoldWeight.value;
      }


      /* =================================================
         MAXIMUM SELL GOLD WEIGHT
      ================================================= */

      const maxGoldWeight =
        validateNumberField(
          maximumSellGoldWeight,
          "Maximum Sell Gold Weight"
        );

      if (maxGoldWeight.error) {
        return res.status(400).json({
          success: false,
          message: maxGoldWeight.error,
        });
      }

      if (maxGoldWeight.provided) {
        updateData.maximumSellGoldWeight =
          maxGoldWeight.value;
      }


      /* =================================================
         MINIMUM SELL SILVER WEIGHT
      ================================================= */

      const minSilverWeight =
        validateNumberField(
          minimumSellSilverWeight,
          "Minimum Sell Silver Weight"
        );

      if (minSilverWeight.error) {
        return res.status(400).json({
          success: false,
          message: minSilverWeight.error,
        });
      }

      if (minSilverWeight.provided) {
        updateData.minimumSellSilverWeight =
          minSilverWeight.value;
      }


      /* =================================================
         MAXIMUM SELL SILVER WEIGHT
      ================================================= */

      const maxSilverWeight =
        validateNumberField(
          maximumSellSilverWeight,
          "Maximum Sell Silver Weight"
        );

      if (maxSilverWeight.error) {
        return res.status(400).json({
          success: false,
          message: maxSilverWeight.error,
        });
      }

      if (maxSilverWeight.provided) {
        updateData.maximumSellSilverWeight =
          maxSilverWeight.value;
      }


      /* =================================================
         NO CHANGES
      ================================================= */

      if (
        Object.keys(updateData).length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: "No changes to save",
        });
      }


      /* =================================================
         FIND EXISTING RECORD
      ================================================= */

      const existing =
        await prisma.amigoRedeemSettings.findFirst({
          orderBy: {
            id: "asc",
          },
        });


      /* =================================================
         CREATE IF RECORD DOES NOT EXIST
      ================================================= */

      if (!existing) {
        const createData = {
          redeemByWeight:
            updateData.redeemByWeight ??
            1,

          redeemByCash:
            updateData.redeemByCash ??
            1,

          redeemByProducts:
            updateData.redeemByProducts ??
            1,

          redeemByShop:
            updateData.redeemByShop ??
            1,

          minimumSellGoldAmount:
            updateData.minimumSellGoldAmount ??
            "1000",

          maximumSellGoldAmount:
            updateData.maximumSellGoldAmount ??
            "200000",

          minimumSellSilverAmount:
            updateData.minimumSellSilverAmount ??
            "1000",

          maximumSellSilverAmount:
            updateData.maximumSellSilverAmount ??
            "200000",

          minimumSellGoldWeight:
            updateData.minimumSellGoldWeight ??
            "0.100",

          maximumSellGoldWeight:
            updateData.maximumSellGoldWeight ??
            "1000",

          minimumSellSilverWeight:
            updateData.minimumSellSilverWeight ??
            "1",

          maximumSellSilverWeight:
            updateData.maximumSellSilverWeight ??
            "10000",
        };


        const created =
          await prisma.amigoRedeemSettings.create({
            data: createData,
          });


        return res.status(201).json({
          success: true,
          message:
            "Redeem settings created successfully",

          data:
            formatRedeemSettings(created),
        });
      }


      /* =================================================
         UPDATE EXISTING RECORD
      ================================================= */

      const updated =
        await prisma.amigoRedeemSettings.update({
          where: {
            id: existing.id,
          },

          data: updateData,
        });


      /* =================================================
         RESPONSE
      ================================================= */

      return res.status(200).json({
        success: true,
        message:
          "Redeem settings updated successfully",

        data:
          formatRedeemSettings(updated),
      });
    } catch (error) {
      console.error(
        "Save redeem settings error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to save redeem settings",
        error: error.message,
      });
    }
  }
);


module.exports = router;