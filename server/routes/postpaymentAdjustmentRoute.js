const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// Helper
function nowString() {
  return new Date().toISOString();
}

function normalizeEnable(value) {
  if (value === true || value === 1 || value === "1" || value === "true" || value === "YES") {
    return "YES";
  }
  return "NO";
}

// =======================================
// GET
// =======================================

router.post(
  "/getpost-payment-adjustment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const data = await prisma.amigoPostPaymentAdjustment.findFirst({
        orderBy: {
          id: "asc",
        },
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

// =======================================
// UPSERT (Create if not exists)
// =======================================

// router.post(
//   "/savepost-payment-adjustment",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const {
//         enabled,
//         allowedPaymentMethods,
//         saveGold,
//         buyGold,
//       } = req.body;

//       const existing =
//         await prisma.amigoPostPaymentAdjustment.findFirst({
//           orderBy: {
//             id: "asc",
//           },
//         });

//       const adjustment =
//         await prisma.amigoPostPaymentAdjustment.upsert({
//           where: {
//             id: existing ? existing.id : 1,
//           },

//           update: {
//             enabled: normalizeEnable(enabled),
//             allowedPaymentMethods: allowedPaymentMethods ?? null,
//             saveGold: Number(saveGold || 0),
//             buyGold: Number(buyGold || 0),
//             modified: nowString(),
//           },

//           create: {
//             id: existing ? existing.id : 1,
//             enabled: normalizeEnable(enabled),
//             allowedPaymentMethods: allowedPaymentMethods ?? null,
//             saveGold: Number(saveGold || 0),
//             buyGold: Number(buyGold || 0),
//             created: nowString(),
//             modified: nowString(),
//           },
//         });

//       res.json({
//         success: true,
//         message: existing
//           ? "Settings updated successfully"
//           : "Settings saved successfully",
//         data: adjustment,
//       });
//     } catch (err) {
//       console.error(err);

//       res.status(500).json({
//         success: false,
//         message: "Server error",
//       });
//     }
//   }
// );
router.post(
  "/savepost-payment-adjustment",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        enabled,
        allowedPaymentMethods,
        saveGold,
        buyGold,
      } = req.body;

      const existing =
        await prisma.amigoPostPaymentAdjustment.findFirst({
          orderBy: {
            id: "asc",
          },
        });

      const updateData = {
        modified: nowString(),
        ...(enabled !== undefined && {
          enabled: normalizeEnable(enabled),
        }),
        ...(allowedPaymentMethods !== undefined && {
          allowedPaymentMethods,
        }),
        ...(saveGold !== undefined && {
          saveGold: Number(saveGold),
        }),
        ...(buyGold !== undefined && {
          buyGold: Number(buyGold),
        }),
      };

      const adjustment =
        await prisma.amigoPostPaymentAdjustment.upsert({
          where: {
            id: existing ? existing.id : 1,
          },

          update: updateData,

          create: {
            id: existing ? existing.id : 1,
            enabled:
              enabled !== undefined ? normalizeEnable(enabled) : "NO",
            allowedPaymentMethods: allowedPaymentMethods ?? null,
            saveGold: Number(saveGold || 0),
            buyGold: Number(buyGold || 0),
            created: nowString(),
            modified: nowString(),
          },
        });

      res.json({
        success: true,
        message: existing
          ? "Settings updated successfully"
          : "Settings saved successfully",
        data: adjustment,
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