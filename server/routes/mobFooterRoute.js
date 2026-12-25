const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const { getTestAccount } = require("../utils/testAccount");



const DEFAULT_FOOTER_ITEMS = [
  { menuKey: "home", label: "Home", iconName: "home", navigation: "/home" },
  { menuKey: "digigold_silver", label: "DigiGold/Silver", iconName: "coins", navigation: "/digigold-silver" },
  { menuKey: "my_orders", label: "My Orders", iconName: "box", navigation: "/my-orders" },
  { menuKey: "my_account", label: "My Account", iconName: "user", navigation: "/my-account" },
];

// ============================================================
// FOOTER MENU - SEED DEFAULTS
// Only inserts if the table is currently empty.
// Edit DEFAULT_FOOTER_ITEMS above to match what you actually want.
// ============================================================

router.post(  "/mobile-footer-menu/seed-defaults",
  requireAdminAuth,
  async (req, res) => {
    try {
      const count = await prisma.amigoMobileFooterMenu.count();

      if (count > 0) {
        return res.status(400).json({
          success: false,
          message: "Footer menu already has items",
        });
      }

      await prisma.amigoMobileFooterMenu.createMany({
  data: DEFAULT_FOOTER_ITEMS.map((item, index) => ({
    menuKey: item.menuKey,
    label: item.label,
    iconName: item.iconName,
    navigation: item.navigation,
    status: "1",
    sortOrder: index,
  })),
});

      const items = await prisma.amigoMobileFooterMenu.findMany({
        orderBy: { sortOrder: "asc" },
      });

      return res.status(200).json({
        success: true,
        message: "Default footer menu created",
        data: items,
      });
    } catch (error) {
      console.error("Seed footer menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to seed footer menu",
      });
    }
  }
);


// ============================================================
// FOOTER MENU - LIST  (new — needed by the admin frontend)
// ============================================================

router.post(  "/mobile-footer-menu/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const items = await prisma.amigoMobileFooterMenu.findMany({
        orderBy: {
          sortOrder: "asc",
        },
      });

      return res.status(200).json({
        success: true,
        message: "Footer menu fetched successfully",
        data: items,
      });
    } catch (error) {
      console.error("List footer menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to fetch footer menu",
      });
    }
  }
);

// ============================================================
// FOOTER MENU - TOGGLE
// ============================================================

router.post(  "/mobile-footer-menu/toggle",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);

      if (!id) {
        return res.status(400).json({
          success: false,
          message: "Footer menu id is required",
        });
      }

      const existing = await prisma.amigoMobileFooterMenu.findUnique({
        where: { id },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Footer menu not found",
        });
      }

      const newStatus = existing.status === "1" ? "0" : "1";

      const updated = await prisma.amigoMobileFooterMenu.update({
        where: { id },
        data: { status: newStatus },
      });

      return res.status(200).json({
        success: true,
        message: "Footer menu status updated",
        data: updated,
      });
    } catch (error) {
      console.error("Toggle footer menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to toggle footer menu",
      });
    }
  }
);



// ============================================================
// FOOTER MENU - REORDER
// ============================================================

router.post(  "/mobile-footer-menu/reorder",
  requireAdminAuth,
  async (req, res) => {
    try {
      const items = req.body?.items;

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Footer menu items are required",
        });
      }

      await prisma.$transaction(
        items.map((item, index) =>
          prisma.amigoMobileFooterMenu.update({
            where: { id: Number(item.id) },
            data: { sortOrder: index },
          })
        )
      );

      const updated = await prisma.amigoMobileFooterMenu.findMany({
        orderBy: { sortOrder: "asc" },
      });

      return res.status(200).json({
        success: true,
        message: "Footer menu arrangement updated",
        data: updated,
      });
    } catch (error) {
      console.error("Reorder footer menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to reorder footer menu",
      });
    }
  }
);

// ============================================================
// FOOTER MENU - UPDATE
// ============================================================

router.post(  "/mobile-footer-menu/update",
 requireAdminAuth, async (req, res) => {
  try {
    const {
      id,
      menuKey,
      iconName,
      iconImage,
      label,
      navigation,
      status,
      testAccountEnabled,
    } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Menu id is required",
      });
    }

    if (!menuKey?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Menu key is required",
      });
    }

    if (!iconName?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Icon name is required",
      });
    }

    if (!label?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Label is required",
      });
    }

    if (!navigation?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Navigation is required",
      });
    }

    // Check if another menu already uses this menuKey
    const existing =
      await prisma.amigoMobileFooterMenu.findFirst({
        where: {
          menuKey: menuKey.trim(),
          NOT: {
            id: Number(id),
          },
        },
      });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Menu key already exists",
      });
    }

    const updated =
      await prisma.amigoMobileFooterMenu.update({
        where: {
          id: Number(id),
        },
        data: {
          menuKey: menuKey.trim(),
          iconName: iconName.trim(),
          iconImage: iconImage?.trim() || null,
          label: label.trim(),
          navigation: navigation.trim(),
          status: status === "0" ? "0" : "1",
          ...(typeof testAccountEnabled === "boolean"
            ? { testAccountEnabled }
            : {}),
        },
      });

    return res.json({
      success: true,
      message: "Menu updated successfully",
      data: updated,
    });
  } catch (error) {
    console.error("UPDATE FOOTER MENU ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update footer menu",
      error: error.message,
    });
  }
});

// --------------------------------------------------
// CREATE SIDEBAR MENU
// --------------------------------------------------

router.post("/mobile-footer-menu/create", requireAdminAuth, async (req, res) => {
  try {
    const {
      menuKey,
      iconName,
      label,
      navigation,
      status,
      testAccountEnabled,
    } = req.body;

    if (!menuKey?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Menu key is required",
      });
    }

    if (!label?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Label is required",
      });
    }

    const existing = await prisma.amigoMobileFooterMenu.findUnique({
      where: {
        menuKey: menuKey.trim(),
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Menu key already exists",
      });
    }

    const lastMenu =
      await prisma.amigoMobileFooterMenu.findFirst({
        orderBy: {
          sortOrder: "desc",
        },
      });

    const sortOrder = lastMenu
      ? Number(lastMenu.sortOrder) + 1
      : 0;

    const menu =
      await prisma.amigoMobileFooterMenu.create({
        data: {
          menuKey: menuKey.trim(),
          iconName: iconName?.trim() || "",
          label: label.trim(),
          navigation: navigation?.trim() || null,
          status: status === "0" ? "0" : "1",
          testAccountEnabled: testAccountEnabled === true,
          sortOrder,
        },
      });

    return res.json({
      success: true,
      message: "footer menu created successfully",
      data: menu,
    });
  } catch (error) {
    console.error("CREATE footer MENU:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create footer menu",
    });
  }
});

// Same shape for the footer, in case the app needs it too.
router.post("/app-footer-menu", async (req, res) => {
  try {
    const userId = Number(req.body?.user_id) || null;
    const [menus, testAccount] = await Promise.all([
      prisma.amigoMobileFooterMenu.findMany({
        where: {
          status: "1",
        },
        orderBy: {
          sortOrder: "asc",
        },
      }),
      userId ? getTestAccount(userId) : Promise.resolve(null),
    ]);

    const isActiveTestAccount = testAccount?.isActive === true;
    const visibleMenus = menus.filter(
      (menu) => !menu.testAccountEnabled || isActiveTestAccount,
    );

    const data = visibleMenus.map((menu) => ({
      key: menu.menuKey,
      value: menu.label,
      navigation: menu.navigation
    }));

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data,
    });
  } catch (error) {
    console.error("Fetch app footer menu error:", error);

    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch footer menu",
      data: [],
    });
  }
});

module.exports = router;
