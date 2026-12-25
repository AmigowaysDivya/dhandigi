const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");


router.post(
  "/get-mobile-content-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const data = await prisma.amigoMobileContentNew.findUnique({
        where: { id: 1 },
      });

      res.json({
        success: true,
        data,
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  }
);

router.post(
  "/save-mobile-content-settings",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        purchaseGoldContent,
        sellGoldContent,
        buyGoldOfferLabel,
        purchaseGoldContentAlt,
        savingsCalculatorContent,
        deleteAccountContent,
        deleteAccountAlertContent,
        inviteContent,
          shareInviteContent
      } = req.body;

      const updateData = {
        ...(purchaseGoldContent !== undefined && {
          purchaseGoldContent,
        }),
        ...(sellGoldContent !== undefined && {
          sellGoldContent,
        }),
        ...(buyGoldOfferLabel !== undefined && {
          buyGoldOfferLabel,
        }),
        ...(purchaseGoldContentAlt !== undefined && {
          purchaseGoldContentAlt,
        }),
        ...(savingsCalculatorContent !== undefined && {
          savingsCalculatorContent,
        }),
        ...(deleteAccountContent !== undefined && {
          deleteAccountContent,
        }),
        ...(deleteAccountAlertContent !== undefined && {
          deleteAccountAlertContent,
        }),
        
        ...(inviteContent !== undefined && { inviteContent }),
 
   ...(shareInviteContent !== undefined && { shareInviteContent }),
      };

      const settings = await prisma.amigoMobileContentNew.upsert({
        where: { id: 1 },

        update: updateData,

        create: {
          id: 1,
          purchaseGoldContent: purchaseGoldContent ?? null,
          sellGoldContent: sellGoldContent ?? null,
          buyGoldOfferLabel: buyGoldOfferLabel ?? null,
          purchaseGoldContentAlt: purchaseGoldContentAlt ?? null,
          savingsCalculatorContent: savingsCalculatorContent ?? null,
          deleteAccountContent: deleteAccountContent ?? null,
          deleteAccountAlertContent: deleteAccountAlertContent ?? null,
          inviteContent: inviteContent ?? null,
            shareInviteContent: shareInviteContent ?? null,
        },
      });

      res.json({
        success: true,
        message: "Settings saved successfully",
        data: settings,
      });
    } catch (err) {
      console.error(err);

      res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  }
);

module.exports = router;