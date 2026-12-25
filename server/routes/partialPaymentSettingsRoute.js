const express = require("express");
const { PrismaClient } = require("@prisma/client");

const router = express.Router();
const prisma = new PrismaClient();

/* =========================================================
   GET PARTIAL PAYMENT SETTINGS
   POST /get-partial-payment-settings
========================================================= */

router.post(
  "/get-partial-payment-settings",
  async (req, res) => {
    try {
      const settings =
        await prisma.amigoPartialPaymentSetting.findFirst({
          orderBy: {
            id: "asc",
          },
        });

      if (!settings) {
        return res.status(200).json({
          success: true,
          data: {
            partialPaymentTitle: "",
            partialPaymentContent: "",
            partialPaymentMaxAmount: "",
          },
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          partialPaymentTitle:
            settings.partialPaymentTitle || "",

          partialPaymentContent:
            settings.partialPaymentContent || "",

          partialPaymentMaxAmount:
            settings.partialPaymentMaxAmount
              ? settings.partialPaymentMaxAmount.toString()
              : "",
        },
      });
    } catch (error) {
      console.error(
        "Get partial payment settings error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch partial payment settings",
        error: error.message,
      });
    }
  }
);


/* =========================================================
   UPDATE PARTIAL PAYMENT SETTINGS
   POST /save-partial-payment-settings
========================================================= */

router.post(
  "/save-partial-payment-settings",
  async (req, res) => {
    try {
      const {
        partialPaymentTitle,
        partialPaymentContent,
        partialPaymentMaxAmount,
      } = req.body;

      const updateData = {};

      /* -----------------------------------------------
         TITLE
      ------------------------------------------------ */

      if (partialPaymentTitle !== undefined) {
        updateData.partialPaymentTitle =
          String(partialPaymentTitle).trim();
      }

      /* -----------------------------------------------
         CONTENT
      ------------------------------------------------ */

      if (partialPaymentContent !== undefined) {
        updateData.partialPaymentContent =
          String(partialPaymentContent).trim();
      }

      /* -----------------------------------------------
         MAX AMOUNT
      ------------------------------------------------ */

      if (partialPaymentMaxAmount !== undefined) {
        if (
          partialPaymentMaxAmount === "" ||
          partialPaymentMaxAmount === null
        ) {
          return res.status(400).json({
            success: false,
            message: "Maximum amount is required",
          });
        }

        const amount = Number(partialPaymentMaxAmount);

        if (Number.isNaN(amount) || amount < 0) {
          return res.status(400).json({
            success: false,
            message: "Invalid maximum amount",
          });
        }

        updateData.partialPaymentMaxAmount =
          amount.toFixed(2);
      }

      /* -----------------------------------------------
         NO DATA TO SAVE
      ------------------------------------------------ */

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({
          success: false,
          message: "No changes to save",
        });
      }

      /* -----------------------------------------------
         CHECK EXISTING RECORD
      ------------------------------------------------ */

      const existing =
        await prisma.amigoPartialPaymentSetting.findFirst({
          orderBy: {
            id: "asc",
          },
        });

      let savedData;

      /* -----------------------------------------------
         RECORD EXISTS → UPDATE
      ------------------------------------------------ */

      if (existing) {
        savedData =
          await prisma.amigoPartialPaymentSetting.update({
            where: {
              id: existing.id,
            },
            data: updateData,
          });
      }

      /* -----------------------------------------------
         RECORD DOES NOT EXIST → CREATE
      ------------------------------------------------ */

      else {
        /*
         * Since the frontend may send only dirty fields,
         * provide defaults for fields that were not sent.
         */

        savedData =
          await prisma.amigoPartialPaymentSetting.create({
            data: {
              partialPaymentTitle:
                updateData.partialPaymentTitle ?? "",

              partialPaymentContent:
                updateData.partialPaymentContent ?? "",

              partialPaymentMaxAmount:
                updateData.partialPaymentMaxAmount ?? "0.00",
            },
          });
      }

      /* -----------------------------------------------
         RESPONSE
      ------------------------------------------------ */

      return res.status(200).json({
        success: true,

        message: existing
          ? "Partial payment settings updated successfully"
          : "Partial payment settings created successfully",

        data: {
          partialPaymentTitle:
            savedData.partialPaymentTitle || "",

          partialPaymentContent:
            savedData.partialPaymentContent || "",

          partialPaymentMaxAmount:
            savedData.partialPaymentMaxAmount
              ? savedData.partialPaymentMaxAmount.toString()
              : "",
        },
      });
    } catch (error) {
      console.error(
        "Save partial payment settings error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to save partial payment settings",
        error: error.message,
      });
    }
  }
);

module.exports = router;