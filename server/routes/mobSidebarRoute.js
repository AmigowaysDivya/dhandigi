const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { getTestAccount } = require("../utils/testAccount");

// ============================================================
// DEFAULT SIDEBAR ITEMS
// ============================================================

const DEFAULT_SIDEBAR_STRUCTURE = [
  {
    title: "DigiGold/Silver",
    sub_menu: [
      {
        key: "digigold_silver",
        value: "DigiGold/Silver",
      },
      {
        key: "redeem_digigold_silver",
        value: "Redeem Gold & Silver",
      },
      {
        key: "savings_calculator_digigold_silver",
        value: "Savings Calculator DigiGold/Silver",
      },
      {
        key: "my_transactions",
        value: "My Transactions",
      },
      {
        key: "reports",
        value: "Reports",
      },
    ],
  },

  {
    title: "Saving Schemes",
    sub_menu: [
      {
        key: "join_saving_scheme",
        value: "Join Saving Scheme",
      },
      {
        key: "my_saving_schemes",
        value: "My Scheme Savings",
      },
      {
        key: "our_saving_schemes",
        value: "Our Saving Schemes",
      },
      {
        key: "pay_dues",
        value: "Pay Dues",
      },
    ],
  },

  {
    title: "Loans",
    sub_menu: [
      {
        key: "my_loans",
        value: "My Loans",
      },
      {
        key: "apply_loan",
        value: "Apply Loan",
      },
      {
        key: "loan_calculator",
        value: "Gold Loan Calculator",
      },
    ],
  },

  {
    title: "Shop",
    sub_menu: [
      {
        key: "my_orders",
        value: "My Orders",
      },
      {
        key: "save_for_later",
        value: "Save for Later",
      },
      {
        key: "wish_list",
        value: "Wishlist",
      },
    ],
  },

  {
    title: "My Account",
    sub_menu: [
      {
        key: "my_account",
        value: "My Account",
      },
      {
        key: "change_mpin",
        value: "Change Mpin",
      },
      {
        key: "delete_my_account",
        value: "Delete My Account",
      },
      {
        key: "referral_program",
        value: "Referral Program (Earn Gold & Money)",
      },
    ],
  },

  {
    title: "Others",
    sub_menu: [
      {
        key: "notifications",
        value: "Notifications",
      },
      {
        key: "notification_settings",
        value: "Notification Settings",
      },
      {
        key: "logged_in_devices",
        value: "Logged Devices",
      },
      {
        key: "about_us",
        value: "About Us",
      },
      {
        key: "contact_us",
        value: "Contact Us",
      },
      {
        key: "terms_conditions",
        value: "Terms & Conditions",
      },
      {
        key: "our_store_locator",
        value: "Our Store Locator",
      },
      {
        key: "privacy_policy",
        value: "Privacy Policy",
      },
      {
        key: "shipping_delivery",
        value: "Shipping & Delivery",
      },
      {
        key: "cancellation_policy",
        value: "Cancellation Policy",
      },
    ],
  },
];

router.post(
  "/mobile-sidebar-menu/seed-defaults",
  requireAdminAuth,
  async (req, res) => {
    try {
      const existingCount =
        await prisma.amigoMobileSidebarMenu.count();

      if (existingCount > 0) {
        return res.status(400).json({
          success: false,
          message:
            "Sidebar menu already has items",
        });
      }

      const result =
        await prisma.$transaction(async (tx) => {
          const createdSections = [];

          for (
            let sectionIndex = 0;
            sectionIndex <
            DEFAULT_SIDEBAR_STRUCTURE.length;
            sectionIndex++
          ) {
            const sectionData =
              DEFAULT_SIDEBAR_STRUCTURE[
                sectionIndex
              ];

            const section =
              await tx.amigoMobileSidebarSection.create(
                {
                  data: {
                    name: sectionData.title,
                    sortOrder: sectionIndex,
                  },
                }
              );

            const createdItems = [];

            for (
              let itemIndex = 0;
              itemIndex <
              sectionData.sub_menu.length;
              itemIndex++
            ) {
              const defaultItem =
                sectionData.sub_menu[
                  itemIndex
                ];

              const item =
                await tx.amigoMobileSidebarMenu.create(
                  {
                    data: {
                      menuKey:
                        defaultItem.key,

                      label:
                        defaultItem.value,

                      /*
                       * Your current table requires
                       * iconName/navigation.
                       *
                       * These can be edited later
                       * through your Edit modal.
                       */
                      iconName:
                        defaultItem.key,

                      navigation: "",

                      status: "1",

                      sortOrder: itemIndex,

                      sectionId:
                        section.id,
                    },
                  }
                );

              createdItems.push(item);
            }

            createdSections.push({
              ...section,
              items: createdItems,
            });
          }

          return createdSections;
        });

      return res.status(200).json({
        success: true,
        message:
          "Default sidebar menu loaded successfully",
        data: result,
      });
    } catch (error) {
      console.error(
        "Seed sidebar defaults error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to load default sidebar menu",
      });
    }
  }
);

// router.post("/app-sidebar-menu", async (req, res) => {
//   try {
//     const sections = await prisma.amigoMobileSidebarSection.findMany({
//       orderBy: { sortOrder: "asc" },
//     });

//     const items = await prisma.amigoMobileSidebarMenu.findMany({
//       where: { status: "1" },
//       orderBy: { sortOrder: "asc" },
//     });

//     // ─── Redeem settings ─────────────────────────────────────────
//     const redeemSettings = await prisma.amigoRedeemSettings.findFirst();

//     const itemsBySection = new Map();
//     for (const item of items) {
//       if (item.sectionId === null || item.sectionId === undefined) continue;
//       if (!itemsBySection.has(item.sectionId)) {
//         itemsBySection.set(item.sectionId, []);
//       }
//       itemsBySection.get(item.sectionId).push({
//         key: item.menuKey,
//         value: item.label,
//       });
//     }

//     const data = sections
//       .map((section) => ({
//         title: section.name,
//         sub_menu: itemsBySection.get(section.id) || [],
//       }))
//       .filter((section) => section.sub_menu.length > 0);

//     return res.status(200).json({
//       text: "Success",
//       message: "Fetched successfully",
//       data,
//       redeem_digigold_silver_options: redeemSettings ? {
//         redeem_by_weight: redeemSettings.redeemByWeight === 1,
//         redeem_by_cash:   redeemSettings.redeemByCash === 1,
//          redeem_by_products: redeemSettings.redeemByProducts === 1,
//         redeem_by_shop:   redeemSettings.redeemByShop === 1,
       
//       } : {
//         redeem_by_weight: false,
//         redeem_by_cash:   false,
//         redeem_by_products: false,
//         redeem_by_shop:   false,
       
//       },
//     });
//   } catch (error) {
//     console.error("Fetch app sidebar menu error:", error);
//     return res.status(500).json({
//       text: "Error",
//       message: "Failed to fetch sidebar menu",
//       data: [],
//     });
//   }
// });


// ── Already defined in your codebase — just ensure they're accessible ──

// 1. normalizeLang  → "ta-IN" / "TA" / "ta,en;q=0.9"  →  "ta"
const path = require("path");
const fs   = require("fs");

const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const filePath = path.join(__dirname, "../lang/translation", `${lang}.json`);
  try {
    langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`[i18n] Missing: ${lang}.json`);
    langTranslations[lang] = {};
  }
}

function normalizeLang(raw) {
  const l = String(raw || "en")
    .toLowerCase()
    .split(/[-_,;]/)[0]
    .trim();
  return SUPPORTED_LANGS.includes(l) ? l : "en";
}

// 2. tOr  → looks up key in JSON file, falls back to raw DB value
function tOr(key, lang, fallback = "") {
  const val = langTranslations[lang]?.[key] ?? langTranslations.en?.[key];
  return val !== undefined ? val : fallback;
}

// 3. L  → resolves { en: "...", ta: "..." } DB objects
function L(value, lang) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
  }
  return value ?? "";
}

router.post("/app-sidebar-menu", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id) || null;
    const language = normalizeLang(
      req.body?.lang ||
      req.body?.language ||
      req.query?.lang ||
      req.headers["accept-language"],
    );

    const [sections, items, redeemSettings, testAccount] = await Promise.all([
      prisma.amigoMobileSidebarSection.findMany({
        orderBy: { sortOrder: "asc" },
      }),
      prisma.amigoMobileSidebarMenu.findMany({
        where: { status: "1" },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.amigoRedeemSettings.findFirst(),
      userId ? getTestAccount(userId) : Promise.resolve(null),
    ]);

    console.log("test account: ", testAccount);

    const isActiveTestAccount =
      testAccount?.isActive === true ||
      Number(testAccount?.isActive) === 1;

    const visibleSections = sections.filter(
      (section) =>
        section.testAccountEnabled !== true || isActiveTestAccount
    );

    const visibleItems = items.filter(
      (item) =>
        item.testAccountEnabled !== true || isActiveTestAccount
    );

    const itemsBySection = new Map();
    for (const item of visibleItems) {
      if (item.sectionId === null || item.sectionId === undefined) continue;
      if (!itemsBySection.has(item.sectionId)) {
        itemsBySection.set(item.sectionId, []);
      }
      itemsBySection.get(item.sectionId).push({
        key: item.menuKey,
        value: tOr(
          `menu_${String(item.menuKey).trim().toLowerCase().replace(/[\s/&]+/g, "_")}`,
          language,
          L(item.label, language) || item.label || "",
        ),
      });
    }

    const data = visibleSections
      .map((section) => ({
        title: tOr(
          `sidebar_section_${String(section.name).trim().toLowerCase().replace(/[\s/&]+/g, "_")}`,
          language,
          L(section.name, language) || section.name || "",
        ),
        sub_menu: itemsBySection.get(section.id) || [],
      }))
      .filter((section) => section.sub_menu.length > 0);

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      language,
      data,
      redeem_digigold_silver_options: redeemSettings
        ? {
            redeem_by_weight:   redeemSettings.redeemByWeight === 1,
            redeem_by_cash:     redeemSettings.redeemByCash === 1,
            redeem_by_products: redeemSettings.redeemByProducts === 1,
            redeem_by_shop:     redeemSettings.redeemByShop === 1,
          }
        : {
            redeem_by_weight:   false,
            redeem_by_cash:     false,
            redeem_by_products: false,
            redeem_by_shop:     false,
          },
    });
  } catch (error) {
    console.error("Fetch app sidebar menu error:", error);
    return res.status(500).json({
      text: "Error",
      message: error.message,
      data: [],
    });
  }
});


router.post(
  "/mobile-sidebar-menu/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const sections = await prisma.amigoMobileSidebarSection.findMany({
        orderBy: {
          sortOrder: "asc",
        },
      });

      const items = await prisma.amigoMobileSidebarMenu.findMany({
        orderBy: {
          sortOrder: "asc",
        },
      });

      const sectionMap = new Map();

      sections.forEach((section) => {
        sectionMap.set(section.id, {
          id: section.id,
          name: section.name,
          testAccountEnabled: section.testAccountEnabled === true,
          items: [],
        });
      });

      const unassigned = [];

      for (const item of items) {
        if (item.sectionId === null || item.sectionId === undefined) {
          unassigned.push(item);
          continue;
        }

        const section = sectionMap.get(item.sectionId);

        if (section) {
          section.items.push(item);
        } else {
          // Safety: if section no longer exists,
          // show item under Unassigned.
          unassigned.push(item);
        }
      }

      return res.status(200).json({
        success: true,
        message: "Sidebar menu fetched successfully",
        data: {
          sections: Array.from(sectionMap.values()),
          unassigned,
        },
      });
    } catch (error) {
      console.error("List sidebar menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch sidebar menu",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/section/create",
  requireAdminAuth,
  async (req, res) => {
    try {
      const name = String(req.body?.name || "").trim();

      if (!name) {
        return res.status(400).json({
          success: false,
          message: "Section name is required",
        });
      }

      const lastSection =
        await prisma.amigoMobileSidebarSection.findFirst({
          orderBy: {
            sortOrder: "desc",
          },
        });

      const sortOrder = lastSection
        ? Number(lastSection.sortOrder) + 1
        : 0;

      const section =
        await prisma.amigoMobileSidebarSection.create({
          data: {
            name,
            sortOrder,
          },
        });

      return res.status(200).json({
        success: true,
        message: "Section created successfully",
        data: section,
      });
    } catch (error) {
      console.error("Create sidebar section error:", error);

      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/section/rename",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      const name = String(req.body?.name || "").trim();

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Section id is required",
        });
      }

      if (!name) {
        return res.status(400).json({
          success: false,
          message: "Section name is required",
        });
      }

      const existing =
        await prisma.amigoMobileSidebarSection.findUnique({
          where: {
            id,
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Section not found",
        });
      }

      const updated =
        await prisma.amigoMobileSidebarSection.update({
          where: {
            id,
          },
          data: {
            name,
          },
        });

      return res.status(200).json({
        success: true,
        message: "Section renamed successfully",
        data: updated,
      });
    } catch (error) {
      console.error("Rename sidebar section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to rename section",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/section/update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Section id is required",
        });
      }

      if (typeof req.body?.testAccountEnabled !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "testAccountEnabled must be a boolean",
        });
      }

      const section = await prisma.amigoMobileSidebarSection.update({
        where: { id },
        data: { testAccountEnabled: req.body.testAccountEnabled },
      });

      return res.status(200).json({
        success: true,
        message: "Sidebar section updated successfully",
        data: section,
      });
    } catch (error) {
      console.error("Update sidebar section error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to update section",
      });
    }
  },
);

router.post(
  "/mobile-sidebar-menu/section/delete",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Section id is required",
        });
      }

      const existing =
        await prisma.amigoMobileSidebarSection.findUnique({
          where: {
            id,
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Section not found",
        });
      }

      await prisma.$transaction(async (tx) => {
        // Move all items from this section to Unassigned.
        await tx.amigoMobileSidebarMenu.updateMany({
          where: {
            sectionId: id,
          },
          data: {
            sectionId: null,
          },
        });

        // Delete the section.
        await tx.amigoMobileSidebarSection.delete({
          where: {
            id,
          },
        });
      });

      return res.status(200).json({
        success: true,
        message: "Section deleted successfully",
      });
    } catch (error) {
      console.error("Delete sidebar section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to delete section",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/section/reorder",
  requireAdminAuth,
  async (req, res) => {
    try {
      const sections = req.body?.sections;

      if (!Array.isArray(sections)) {
        return res.status(400).json({
          success: false,
          message: "Sections are required",
        });
      }

      await prisma.$transaction(
        sections.map((section, index) => {
          const id = Number(section.id);

          if (!id) {
            throw new Error("Invalid section id");
          }

          return prisma.amigoMobileSidebarSection.update({
            where: {
              id,
            },
            data: {
              sortOrder: index,
            },
          });
        })
      );

      const updated =
        await prisma.amigoMobileSidebarSection.findMany({
          orderBy: {
            sortOrder: "asc",
          },
        });

      return res.status(200).json({
        success: true,
        message: "Section order updated successfully",
        data: updated,
      });
    } catch (error) {
      console.error("Reorder sidebar sections error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to reorder sections",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/reorder",
  requireAdminAuth,
  async (req, res) => {
    try {
      const items = req.body?.items;

      if (!Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          message: "Sidebar menu items are required",
        });
      }

      await prisma.$transaction(
        items.map((item) => {
          const id = Number(item.id);

          if (!id) {
            throw new Error("Invalid sidebar menu item id");
          }

          let sectionId = null;

          if (
            item.sectionId !== null &&
            item.sectionId !== undefined
          ) {
            sectionId = Number(item.sectionId);

            if (!sectionId) {
              throw new Error("Invalid section id");
            }
          }

          return prisma.amigoMobileSidebarMenu.update({
            where: {
              id,
            },
            data: {
              sectionId,
              sortOrder: Number(item.sortOrder) || 0,
            },
          });
        })
      );

      const updated =
        await prisma.amigoMobileSidebarMenu.findMany({
          orderBy: {
            sortOrder: "asc",
          },
        });

      return res.status(200).json({
        success: true,
        message: "Sidebar menu arrangement updated successfully",
        data: updated,
      });
    } catch (error) {
      console.error("Reorder sidebar menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to reorder sidebar menu",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/toggle",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Sidebar menu id is required",
        });
      }

      const existing =
        await prisma.amigoMobileSidebarMenu.findUnique({
          where: {
            id,
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Sidebar menu item not found",
        });
      }

      const newStatus = existing.status === "1" ? "0" : "1";

      const updated =
        await prisma.amigoMobileSidebarMenu.update({
          where: {
            id,
          },
          data: {
            status: newStatus,
          },
        });

      return res.status(200).json({
        success: true,
        message: "Sidebar menu status updated",
        data: updated,
      });
    } catch (error) {
      console.error("Toggle sidebar menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to toggle sidebar menu",
      });
    }
  }
);

router.post(
  "/mobile-sidebar-menu/update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Sidebar menu id is required",
        });
      }

      const existing =
        await prisma.amigoMobileSidebarMenu.findUnique({
          where: {
            id,
          },
        });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Sidebar menu item not found",
        });
      }

      const data = {};

      if (req.body.label !== undefined) {
        data.label = String(req.body.label).trim();
      }

      if (req.body.iconName !== undefined) {
        data.iconName = String(req.body.iconName).trim();
      }

      if (req.body.navigation !== undefined) {
        data.navigation = String(req.body.navigation).trim();
      }

      if (req.body.testAccountEnabled !== undefined) {
        if (typeof req.body.testAccountEnabled !== "boolean") {
          return res.status(400).json({
            success: false,
            message: "testAccountEnabled must be a boolean",
          });
        }
        data.testAccountEnabled = req.body.testAccountEnabled;
      }

      const updated =
        await prisma.amigoMobileSidebarMenu.update({
          where: {
            id,
          },
          data,
        });

      return res.status(200).json({
        success: true,
        message: "Sidebar menu updated successfully",
        data: updated,
      });
    } catch (error) {
      console.error("Update sidebar menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to update sidebar menu",
      });
    }
  }
);

module.exports = router;    
