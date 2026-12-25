const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

// ---------- Helpers ----------

// metaTag / metaDescription / description / metaTitle are stored as Bytes
// in the DB. The frontend only ever deals with plain strings — these
// helpers convert at the boundary so nothing else has to think about it.
function toBuffer(value) {
  return Buffer.from(value === undefined || value === null ? "" : String(value), "utf-8");
}

function fromBuffer(value) {
  if (!value) return "";
  return Buffer.from(value).toString("utf-8");
}

const SORTABLE_FIELDS = new Set([
  "id",
  "pageName",
  "pageTitle",
  "category",
  "status",
]);

function toDisplayRow(row, parentNameById) {
  return {
    id: row.id,
    pageName: row.pageName,
    pageTitle: row.pageTitle,
    seourl: row.seourl,
    hiddenPage: row.hiddenPage,
    category: row.category,
    parent: row.parent,
    parentName: row.parent ? parentNameById.get(row.parent) || "" : "",
    status: row.status,
    metaTag: fromBuffer(row.metaTag),
    metaDescription: fromBuffer(row.metaDescription),
    description: fromBuffer(row.description),
    metaTitle: fromBuffer(row.metaTitle),
  };
}

// ---------- Parent dropdown options ----------

router.get("/cms-parent-options", requireAdminAuth, async (req, res) => {
  try {
    const excludeId = req.query.excludeId ? Number(req.query.excludeId) : null;

    const pages = await prisma.amigoCms.findMany({
      where: excludeId ? { id: { not: excludeId } } : {},
      select: { id: true, pageName: true },
      orderBy: { pageName: "asc" },
    });

    res.json({ success: true, pages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------- List (search + sort + pagination) ----------

router.post("/list-cms", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortField = "id",
      sortOrder = "desc",
      filters = {},
    } = req.body || {};

    const pageNum = Math.max(1, Number(page) || 1);
    const pageSize = Math.max(1, Number(limit) || 10);
    const order = sortOrder === "asc" ? "asc" : "desc";
    const orderByField = SORTABLE_FIELDS.has(sortField) ? sortField : "id";

    const { search = "", category = "", status = "", hiddenPage = "" } = filters;
    const trimmedSearch = String(search || "").trim();

    const where = {
      ...(trimmedSearch
        ? {
            OR: [
              { pageName: { contains: trimmedSearch, mode: "insensitive" } },
              { pageTitle: { contains: trimmedSearch, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(category ? { category } : {}),
      ...(status ? { status } : {}),
      ...(hiddenPage ? { hiddenPage } : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.amigoCms.count({ where }),
      prisma.amigoCms.findMany({
        where,
        orderBy: { [orderByField]: order },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const parentIds = [...new Set(rows.map((r) => r.parent).filter((p) => p))];
    const parents = parentIds.length
      ? await prisma.amigoCms.findMany({
          where: { id: { in: parentIds } },
          select: { id: true, pageName: true },
        })
      : [];
    const parentNameById = new Map(parents.map((p) => [p.id, p.pageName]));

    const data = rows.map((row) => toDisplayRow(row, parentNameById));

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
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------- Save (create or update) ----------
// Nothing here is required by the UI — every field falls back to a safe
// default so the NOT NULL columns in the schema are still satisfied.

router.post("/save-cms", requireAdminAuth, async (req, res) => {
  try {
    const {
      id,
      pageName,
      pageTitle,
      seourl,
      hiddenPage,
      category,
      parent,
      status,
      description,
      metaTitle,
      metaTag,
      metaDescription,
    } = req.body;

    const data = {
      pageName: pageName || "",
      pageTitle: pageTitle || "",
      seourl: seourl || "",
      hiddenPage: hiddenPage || "NO",
      category: category || "",
      parent: parent ? Number(parent) : 0,
      status: status || "1",
      description: toBuffer(description),
      metaTitle: toBuffer(metaTitle),
      metaTag: toBuffer(metaTag),
      metaDescription: toBuffer(metaDescription),
    };

    if (!Number.isInteger(data.parent)) {
      return res.status(400).json({
        success: false,
        message: "parent must be a whole number",
      });
    }

    let saved;

    if (id) {
      saved = await prisma.amigoCms.update({
        where: { id: Number(id) },
        data,
      });
    } else {
      saved = await prisma.amigoCms.create({ data });
    }

    res.json({
      success: true,
      message: "Page saved successfully",
      data: toDisplayRow(saved, new Map()),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------- Delete ----------

router.post("/delete-cms", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, message: "id is required" });
    }

    await prisma.amigoCms.delete({ where: { id: Number(id) } });

    res.json({ success: true, message: "Page deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});


// router.post("/cms/app-:seourl", async (req, res) => {
//   try {
//     const { seourl } = req.params;
//     const { user_id, seourl: bodySeoUrl } = req.body;
//     if (!seourl || !String(seourl).trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "SEO URL is required in API URL",
//       });
//     }

//     if (!bodySeoUrl || !String(bodySeoUrl).trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "seourl is required in request body",
//       });
//     }

//     const urlSeo = String(seourl).trim();
//     const requestSeo = String(bodySeoUrl).trim();

//     if (urlSeo !== requestSeo) {
//       return res.status(400).json({
//         success: false,
//         message: "SEO URL mismatch",
//       });
//     }

// const page = await prisma.amigoCms.findFirst({
//   where: {
//     seourl: urlSeo,
//     status: "1",  // ← must be a string
//   },
// });

//     if (!page) {
//       return res.status(404).json({
//         success: false,
//         message: "CMS page not found",
//       });
//     }

//     // Find parent name if the page has a parent
//     let parentName = "";

//     if (page.parent) {
//       const parentPage = await prisma.amigoCms.findUnique({
//         where: {
//           id: Number(page.parent),
//         },
//         select: {
//           id: true,
//           pageName: true,
//           seourl: true,
//         },
//       });

//       if (parentPage) {
//         parentName = parentPage.pageName || "";
//       }
//     }

//     res.json({
//       text: "success",
//       message: "Page data fetched successfully",
//       data:  fromBuffer(page.description),
//     });
//   } catch (err) {
//     console.error("Dynamic CMS Page API Error:", err);

//     res.status(500).json({
//       success: false,
//       message: "Failed to load CMS page",
//       error: err.message,
//     });
//   }
// });

router.post("/cms/app-staticpages", async (req, res) => {
  try {
    const { user_id, seourl } = req.body;

    if (!seourl || !String(seourl).trim()) {
      return res.status(400).json({
        success: false,
        message: "seourl is required in request body",
      });
    }

    const urlSeo = String(seourl).trim();

    const page = await prisma.amigoCms.findFirst({
      where: {
        seourl: urlSeo,
        status: "1",
      },
    });

    if (!page) {
      return res.status(404).json({
        success: false,
        message: "CMS page not found",
      });
    }

    res.json({
      text: "success",
      message: "Page data fetched successfully",
      data: fromBuffer(page.description),
    });
  } catch (err) {
    console.error("Dynamic CMS Page API Error:", err);

    res.status(500).json({
      success: false,
      message: "Failed to load CMS page",
      error: err.message,
    });
  }
});

module.exports = router;