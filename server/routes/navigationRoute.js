const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ---------- Helpers ----------

const SORTABLE_FIELDS = new Set(["id", "name", "slug", "createdAt", "updatedAt"]);

function slugify(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toDisplayRow(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ---------- List (search + sort + pagination) ----------

router.post("/list-navigation", requireAdminAuth, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortField = "id",
      sortOrder = "desc",
      filters = {},
    } = req.body;

    const pageNum = Math.max(1, Number(page) || 1);
    const pageSize = Math.max(1, Number(limit) || 10);
    const order = sortOrder === "asc" ? "asc" : "desc";
    const orderByField = SORTABLE_FIELDS.has(sortField) ? sortField : "id";

    const { search = "" } = filters;
    const trimmedSearch = String(search || "").trim();

    const where = trimmedSearch
      ? {
          OR: [
            { name: { contains: trimmedSearch, mode: "insensitive" } },
            { slug: { contains: trimmedSearch, mode: "insensitive" } },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      prisma.amigoNavigation.count({ where }),
      prisma.amigoNavigation.findMany({
        where,
        orderBy: { [orderByField]: order },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    res.json({
      success: true,
      data: rows.map(toDisplayRow),
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

router.post("/list-all-navigation", requireAdminAuth, async (req, res) => {
  try {
    const { filters = {} } = req.body;

    const { search = "" } = filters;
    const trimmedSearch = String(search || "").trim();

    const where = trimmedSearch
      ? {
          OR: [
            {
              name: {
                contains: trimmedSearch,
                mode: "insensitive",
              },
            },
            {
              slug: {
                contains: trimmedSearch,
                mode: "insensitive",
              },
            },
          ],
        }
      : {};

    const rows = await prisma.amigoNavigation.findMany({
      where,
      orderBy: {
        id: "desc",
      },
    });

    return res.json({
      success: true,
      data: rows.map(toDisplayRow),
    });
  } catch (err) {
    console.error("List navigation error:", err);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.post("/save-navigation", requireAdminAuth, async (req, res) => {
  try {
    const { id, name, slug } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Name is required" });
    }

    const data = {
      name: String(name).trim(),
      slug: slug && String(slug).trim() ? slugify(slug) : slugify(name),
    };

    let saved;

    if (id) {
      saved = await prisma.amigoNavigation.update({
        where: { id: Number(id) },
        data,
      });
    } else {
      saved = await prisma.amigoNavigation.create({ data });
    }

    res.json({
      success: true,
      message: "Navigation item saved successfully",
      data: toDisplayRow(saved),
    });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A navigation item with that slug already exists",
      });
    }
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});


router.post("/delete-navigation", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, message: "id is required" });
    }

    await prisma.amigoNavigation.delete({ where: { id: Number(id) } });

    res.json({ success: true, message: "Navigation item deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

module.exports = router;