const express = require("express");
const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

const { uploadFile } = require("../middleware/upload");
const { requireWebUserAuth } = require("../middleware/webAuth")
const { getImageUrl } = require("../middleware/upload");

const categoryImageUpload = uploadFile("blog_category", "image");
const blogImageUpload = uploadFile("blog_settings", "image");

const router = express.Router();

// Valid active statuses
const VALID_STATUSES = ["0", "1"];

// Convert ID to a valid positive integer
const parseId = (id) => {
  const parsed = Number(id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

// Validate create/update status
const normalizeStatus = (status, fallback = "0") => {
  const value = status == null ? fallback : String(status);
  return VALID_STATUSES.includes(value) ? value : null;
};

// =====================================================
// BLOG CATEGORY: CREATE / UPDATE
// POST /blog-category/save
// =====================================================

router.post(
  "/blog-category/save",
  requireAdminAuth,
  categoryImageUpload.single("image"),
  async (req, res) => {
    try {
      const {
        id,
        name,
        image,
        removeImage,
        status,
        metaTitle,
        metaKeyword,
        metaDescription,
      } = req.body;

      const isUpdate = id !== undefined && id !== null && id !== "";

      if (isUpdate && !parseId(id)) {
        return res.status(400).json({
          status: false,
          message: "Invalid category ID",
        });
      }

      if (!isUpdate && !name?.trim()) {
        return res.status(400).json({
          status: false,
          message: "Category name is required",
        });
      }

      const existing = isUpdate
        ? await prisma.amigoBlogCategory.findUnique({
          where: { id: Number(id) },
        })
        : null;

      if (isUpdate && !existing) {
        return res.status(404).json({
          status: false,
          message: "Category not found",
        });
      }

      if (isUpdate && existing.status === "2") {
        return res.status(400).json({
          status: false,
          message: "Deleted categories cannot be updated",
        });
      }

      const nextStatus = normalizeStatus(
        status,
        isUpdate ? existing.status || "0" : "0",
      );

      if (!nextStatus) {
        return res.status(400).json({
          status: false,
          message: "Status must be 0 (inactive) or 1 (active)",
        });
      }

      const data = {};

      // Update only fields supplied in the request
      if (name !== undefined) {
        if (!name?.trim()) {
          return res.status(400).json({
            status: false,
            message: "Category name is required",
          });
        }

        data.name = name.trim();
      }

      // Image handling
      if (req.file) {
        data.image = req.file.filename;
      } else if (removeImage === "true") {
        data.image = null;
      } else if (image !== undefined) {
        data.image = image || null;
      }

      if (metaTitle !== undefined) {
        data.metaTitle = metaTitle || null;
      }

      if (metaKeyword !== undefined) {
        try {
          data.metaKeyword =
            typeof metaKeyword === "string"
              ? JSON.parse(metaKeyword)
              : metaKeyword;
        } catch {
          return res.status(400).json({
            status: false,
            message: "Invalid metaKeyword JSON",
          });
        }
      }

      if (metaDescription !== undefined) {
        data.metaDescription = metaDescription || null;
      }

      data.status = nextStatus;

      const result = isUpdate
        ? await prisma.amigoBlogCategory.update({
          where: { id: Number(id) },
          data,
        })
        : await prisma.amigoBlogCategory.create({
          data: {
            name: name.trim(),
            ...data,
          },
        });

      return res.status(isUpdate ? 200 : 201).json({
        status: true,
        message: isUpdate
          ? "Category updated successfully"
          : "Category created successfully",
        data: result,
      });
    } catch (error) {
      console.error("Blog category save error:", error);

      return res.status(500).json({
        status: false,
        message: "Failed to save blog category",
        error: error.message,
      });
    }
  },
);

// =====================================================
// BLOG CATEGORY: GET BY STATUS
// POST /blog-category/list
// Body: { "status": "1" } (optional)
// =====================================================

router.post("/blog-category/list", requireAdminAuth, async (req, res) => {
  try {
    const { status } = req.body || {};

    if (status !== undefined && !["0", "1", "2"].includes(String(status))) {
      return res.status(400).json({
        status: false,
        message: "Status must be 0, 1 or 2",
      });
    }

    const where =
      status !== undefined
        ? { status: String(status) }
        : { status: { in: ["0", "1"] } };

    const categories = await prisma.amigoBlogCategory.findMany({
      where,
      orderBy: { id: "desc" },
    });

    const data = categories.map((category) => ({
      ...category,
      image: category.image
        ? getImageUrl(category.image, "blog_category")
        : null,
    }));

    return res.json({
      status: true,
      message: "Categories fetched successfully",
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Blog category list error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch blog categories",
    });
  }
});

router.post("/blog-category/lst", async (req, res) => {
  try {
    const { status } = req.body || {};

    if (status !== undefined && !["0", "1", "2"].includes(String(status))) {
      return res.status(400).json({
        status: false,
        message: "Status must be 0, 1 or 2",
      });
    }

    const where =
      status !== undefined
        ? { status: String(status) }
        : { status: { in: ["0", "1"] } };

    const categories = await prisma.amigoBlogCategory.findMany({
      where,
      orderBy: { id: "desc" },
    });

    const data = categories.map((category) => ({
      ...category,
      image: category.image
        ? getImageUrl(category.image, "blog_category")
        : null,
    }));

    return res.json({
      status: true,
      message: "Categories fetched successfully",
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Blog category list error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch blog categories",
    });
  }
});
// =====================================================
// BLOG CATEGORY: SOFT DELETE
// POST /blog-category/delete
// Body: { "id": 1 }
// =====================================================

router.post("/blog-category/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseId(req.body.id);

    if (!id) {
      return res.status(400).json({
        status: false,
        message: "Valid category ID is required",
      });
    }

    const existing = await prisma.amigoBlogCategory.findUnique({
      where: { id },
    });

    if (!existing || existing.status === "2") {
      return res.status(404).json({
        status: false,
        message: "Category not found or already deleted",
      });
    }

    const data = await prisma.amigoBlogCategory.update({
      where: { id },
      data: { status: "2" },
    });

    return res.json({
      status: true,
      message: "Category deleted successfully",
      data,
    });
  } catch (error) {
    console.error("Blog category delete error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to delete category",
    });
  }
});

// =====================================================
// BLOG SETTINGS: CREATE / UPDATE
// POST /blog-settings/save
// =====================================================

router.post(
  "/blog-settings/save",
  blogImageUpload.single("image"),
  async (req, res) => {
    try {
      const {
        id,
        newsTitle,
        seoUrl,
        category,
        image,
        removeImage,
        newsContent,
        tags,
        employee,
        status,
        metaTitle,
        metaKeyword,
        metaDescription,
        createdAt
      } = req.body;

      const isUpdate = id !== undefined && id !== null && id !== "";

      if (isUpdate && !parseId(id)) {
        return res.status(400).json({
          status: false,
          message: "Invalid blog post ID",
        });
      }

      if (!isUpdate && !newsTitle?.trim()) {
        return res.status(400).json({
          status: false,
          message: "News title is required",
        });
      }

      const existing = isUpdate
        ? await prisma.amigoBlogSettings.findUnique({
          where: { id: Number(id) },
        })
        : null;

      if (isUpdate && !existing) {
        return res.status(404).json({
          status: false,
          message: "Blog post not found",
        });
      }

      if (isUpdate && existing.status === "2") {
        return res.status(400).json({
          status: false,
          message: "Deleted blog posts cannot be updated",
        });
      }

      // Parse and validate date.
      let parsedCreatedAt;

      if (createdAt !== undefined && createdAt !== "") {
        if (
          typeof createdAt !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(createdAt)
        ) {
          return res.status(400).json({
            status: false,
            message: "Created date must be in YYYY-MM-DD format",
          });
        }

        const [year, month, day] = createdAt.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));

        // Reject invalid dates such as 2026-02-31.
        if (
          date.getUTCFullYear() !== year ||
          date.getUTCMonth() !== month - 1 ||
          date.getUTCDate() !== day
        ) {
          return res.status(400).json({
            status: false,
            message: "Please provide a valid created date",
          });
        }

        parsedCreatedAt = date;
      }

      // FormData sends arrays as JSON strings.
      const parseJsonArray = (value, fieldName) => {
        if (value === undefined || value === null) return undefined;

        let parsed = value;

        if (typeof value === "string") {
          try {
            parsed = JSON.parse(value);
          } catch {
            throw new Error(`${fieldName} must be a valid JSON array`);
          }
        }

        if (!Array.isArray(parsed)) {
          throw new Error(`${fieldName} must be an array`);
        }

        return parsed;
      };

      let parsedCategory;
      let parsedTags;

      try {
        parsedCategory = parseJsonArray(category, "Category");
        parsedTags = parseJsonArray(tags, "Tags");
      } catch (error) {
        return res.status(400).json({
          status: false,
          message: error.message,
        });
      }

      // Category must contain IDs, not category objects.
      if (
        parsedCategory !== undefined &&
        !parsedCategory.every(
          (categoryId) =>
            (typeof categoryId === "string" ||
              typeof categoryId === "number") &&
            String(categoryId).trim() !== "" &&
            Number.isInteger(Number(categoryId)) &&
            Number(categoryId) > 0,
        )
      ) {
        return res.status(400).json({
          status: false,
          message: "Category must be an array of valid category IDs",
        });
      }

      if (
        parsedTags !== undefined &&
        !parsedTags.every((tag) => typeof tag === "string")
      ) {
        return res.status(400).json({
          status: false,
          message: "Every tag must be a string",
        });
      }

      const nextStatus = normalizeStatus(
        status,
        isUpdate ? existing.status || "0" : "0",
      );

      if (!nextStatus) {
        return res.status(400).json({
          status: false,
          message: "Status must be 0 (draft) or 1 (published)",
        });
      }

      const data = {};

      if (newsTitle !== undefined) {
        data.newsTitle = newsTitle.trim() || null;
      }

      if (metaKeyword !== undefined) {
        data.metaKeyword = metaKeyword.trim() || null;
      }

      if (metaDescription !== undefined) {
        data.metaDescription = metaDescription.trim() || null;
      }

      if (metaTitle !== undefined) {
        data.metaTitle = metaTitle.trim() || null;
      }
      if (seoUrl !== undefined) {
        data.seoUrl = seoUrl || null;
      }

      if (parsedCategory !== undefined) {
        // Store IDs consistently as strings in the JSON array.
        data.category = parsedCategory.map(String);
      }

      if (req.file) {
        data.image = req.file.filename;
      } else if (removeImage === "true") {
        data.image = null;
      } else if (image !== undefined) {
        data.image = image || null;
      }

      if (newsContent !== undefined) {
        data.newsContent = newsContent || null;
      }

      if (parsedTags !== undefined) {
        data.tags = parsedTags;
      }

      if (employee !== undefined) {
        data.employee = employee || null;
      }

      // Update createdAt only when a date is supplied.
      if (parsedCreatedAt !== undefined) {
        data.createdAt = parsedCreatedAt;
      }

      // Always set status, preserving it on partial updates.
      data.status = nextStatus;

      const result = isUpdate
        ? await prisma.amigoBlogSettings.update({
          where: { id: Number(id) },
          data,
        })
        : await prisma.amigoBlogSettings.create({
          data: {
            newsTitle: newsTitle.trim(),
            ...data,
          },
        });

      return res.status(isUpdate ? 200 : 201).json({
        status: true,
        message: isUpdate
          ? "Blog post updated successfully"
          : "Blog post created successfully",
        data: result,
      });
    } catch (error) {
      console.error("Blog settings save error:", error);

      return res.status(500).json({
        status: false,
        message: "Failed to save blog post",
      });
    }
  },
);

// =====================================================
// BLOG SETTINGS: GET BY STATUS
// POST /blog-settings/list
// Body: { "status": "1" } (optional)
// =====================================================

router.post("/blog-settings/list", requireAdminAuth, async (req, res) => {
  try {
    const { status } = req.body || {};

    if (status !== undefined && !["0", "1", "2"].includes(String(status))) {
      return res.status(400).json({
        status: false,
        message: "Status must be 0, 1 or 2",
      });
    }

    const where =
      status !== undefined
        ? { status: String(status) }
        : { status: { in: ["0", "1"] } };

    const blogs = await prisma.amigoBlogSettings.findMany({
      where,
      orderBy: { id: "desc" },
      include: {
        _count: {
          select: { comments: true },
        },
      },
    });

    const data = blogs.map(({ _count, ...blog }) => ({
      ...blog,
      commentCount: _count.comments,
      image: blog.image ? getImageUrl(blog.image, "blog_settings") : null,
    }));

    return res.json({
      status: true,
      message: "Blog posts fetched successfully",
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Blog settings list error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch blog posts",
    });
  }
});

router.post("/blog-comment/list", requireAdminAuth, async (req, res) => {
  try {
    const blogId = parseId(req.body.blogId);

    if (!blogId) {
      return res.status(400).json({
        status: false,
        message: "Valid blog post ID is required",
      });
    }

    const comments = await prisma.amigoBlogComment.findMany({
      where: { blogId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        blogId: true,
        userId: true,
        name: true,
        email: true,
        comment: true,
        status: true,
        createdAt: true,
      },
    });

    return res.json({
      status: true,
      message: "Blog comments fetched successfully",
      count: comments.length,
      data: comments,
    });
  } catch (error) {
    console.error("Blog comments list error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch blog comments",
    });
  }
});

router.post("/blog-comment/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseId(req.body.id);
    const blogId = parseId(req.body.blogId);

    if (!id || !blogId) {
      return res.status(400).json({
        status: false,
        message: "Valid comment and blog post IDs are required",
      });
    }

    const result = await prisma.amigoBlogComment.deleteMany({
      where: { id, blogId },
    });

    if (result.count === 0) {
      return res.status(404).json({
        status: false,
        message: "Blog comment not found",
      });
    }

    return res.json({
      status: true,
      message: "Blog comment deleted successfully",
    });
  } catch (error) {
    console.error("Blog comment delete error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to delete blog comment",
    });
  }
});

router.post("/blog-settings/lst", async (req, res) => {
  try {
    const { status } = req.body || {};

    if (status !== undefined && !["0", "1", "2"].includes(String(status))) {
      return res.status(400).json({
        status: false,
        message: "Status must be 0, 1 or 2",
      });
    }

    const where =
      status !== undefined
        ? { status: String(status) }
        : { status: { in: ["0", "1"] } };

    const blogs = await prisma.amigoBlogSettings.findMany({
      where,
      orderBy: { id: "desc" },
    });

    const data = blogs.map((blog) => ({
      ...blog,
      image: blog.image ? getImageUrl(blog.image, "blog_settings") : null,
    }));

    return res.json({
      status: true,
      message: "Blog posts fetched successfully",
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Blog settings list error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch blog posts",
    });
  }
});
// =====================================================
// BLOG SETTINGS: SOFT DELETE
// POST /blog-settings/delete
// Body: { "id": 1 }
// =====================================================

router.post("/blog-settings/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = parseId(req.body.id);

    if (!id) {
      return res.status(400).json({
        status: false,
        message: "Valid blog post ID is required",
      });
    }

    const existing = await prisma.amigoBlogSettings.findUnique({
      where: { id },
    });

    if (!existing || existing.status === "2") {
      return res.status(404).json({
        status: false,
        message: "Blog post not found or already deleted",
      });
    }

    const data = await prisma.amigoBlogSettings.update({
      where: { id },
      data: { status: "2" },
    });

    return res.json({
      status: true,
      message: "Blog post deleted successfully",
      data,
    });
  } catch (error) {
    console.error("Blog settings delete error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to delete blog post",
    });
  }
});

router.post("/blog-search", async (req, res) => {
  const emptyData = (query = "") => ({
    query,
    totalBlogs: 0,
    totalCategories: 0,
    blogs: [],
    categories: [],
    bestMatch: null,
  });

  try {
    /* ----------------------------- Configuration ----------------------------- */
    const BLOG_MIN_SCORE = 10; // single body mention = 13, so it now qualifies
    const CATEGORY_MIN_SCORE = 15;
    const DEFAULT_LIMIT = 20;
    const MAX_LIMIT = 50;
    const MAX_CATEGORY_RESULTS = 10;
    const MAX_BODY_OCCURRENCES = 10;

    // Words that mean the same thing in search. Add more pairs as needed.
    const SYNONYMS = [
      ["digigold", "digital gold"],
      ["digisilver", "digital silver"],
    ];

    const STOP_WORDS = new Set([
      "a", "an", "the", "and", "or", "but", "if", "then",
      "is", "am", "are", "was", "were", "be", "been", "being",
      "of", "to", "in", "on", "at", "by", "for", "from",
      "with", "about", "as", "it", "its", "this", "that",
      "these", "those", "what", "which", "who", "how", "why",
      "when", "where", "can", "could", "should", "would",
      "will", "do", "does", "did", "have", "has", "had",
      "i", "you", "he", "she", "we", "they", "my", "your",
      "our", "their", "me", "us", "them",
    ]);

    /* ------------------------------ Helpers ---------------------------------- */

    const decodeHtml = (value = "") => {
      let text = String(value);

      // Content may be HTML-encoded (even double-encoded) inside <pre><code>.
      for (let i = 0; i < 3; i++) {
        const decoded = text
          .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
          .replace(/&amp;/gi, "&")
          .replace(/&lt;/gi, "<")
          .replace(/&gt;/gi, ">")
          .replace(/&quot;/gi, '"')
          .replace(/&apos;|&#39;/gi, "'")
          .replace(/&#(\d+);/g, (match, decimal) => {
            const code = Number(decimal);
            try {
              return code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
            } catch {
              return match;
            }
          })
          .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
            const code = parseInt(hex, 16);
            try {
              return code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
            } catch {
              return match;
            }
          });

        if (decoded === text) break;
        text = decoded;
      }

      return text;
    };

    const stripHtml = (value = "") =>
      decodeHtml(value)
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/https?:\/\/\S+/gi, " ")
        .replace(/&[a-z][a-z0-9#]*;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

    // Normalizes text that has ALREADY been stripped of HTML.
    const normalizePlain = (value = "") =>
      String(value)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .replace(/-/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const normalize = (value = "") => normalizePlain(stripHtml(value));

    const getString = (value) => {
      if (value === null || value === undefined) return "";

      if (typeof value === "string" || typeof value === "number") {
        return String(value);
      }

      if (Array.isArray(value)) {
        return value.map(getString).filter(Boolean).join(" ");
      }

      if (typeof value === "object") {
        return Object.values(value).map(getString).filter(Boolean).join(" ");
      }

      return "";
    };

    const getArray = (value) => {
      if (Array.isArray(value)) return value;

      if (typeof value === "string") {
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return value.trim() ? [value] : [];
        }
      }

      return [];
    };

    const getTokens = (value) =>
      normalize(value)
        .split(/\s+/)
        .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

    const unique = (items) => [...new Set(items)];

    const getCategoryIds = (value) =>
      getArray(value)
        .map((item) => String(item).trim())
        .filter(Boolean);

    const makeUrl = (seoUrl) => {
      const slug = String(seoUrl || "")
        .trim()
        .replace(/^\/+|\/+$/g, "");

      return slug ? `/blog/${slug}` : null;
    };

    // Prepares a field once: normalized text + word list.
    const prepare = (rawValue, { alreadyStripped = false } = {}) => {
      const text = alreadyStripped
        ? normalizePlain(rawValue)
        : normalize(rawValue);

      return {
        text,
        words: text ? text.split(" ").filter(Boolean) : [],
      };
    };

    // Whole-word match, or prefix match for tokens of 3+ characters.
    const tokenInField = (field, token) =>
      field.words.some(
        (word) =>
          word === token || (token.length >= 3 && word.startsWith(token))
      );

    // Counts phrase occurrences. The phrase must START at a word boundary and
    // must END at a word boundary too, unless the last token is 3+ characters
    // (then it may be a prefix, e.g. "digi" -> "digital"). This fixes "di"
    // matching every word that starts with "di".
    const countPhrase = (field, tokens) => {
      if (!field || !field.text || tokens.length === 0) return 0;

      const needle = ` ${tokens.join(" ")}`;
      const haystack = ` ${field.text} `;
      const prefixAllowed = tokens[tokens.length - 1].length >= 3;

      let count = 0;
      let position = 0;

      while ((position = haystack.indexOf(needle, position)) !== -1) {
        const next = haystack[position + needle.length];
        if (prefixAllowed || next === " ") count++;
        position += needle.length;
      }

      return count;
    };

    const scoreField = (field, tokens, weight) => {
      if (!field || !field.text) {
        return { score: 0, matchedTokens: [] };
      }

      let score = 0;
      const matchedTokens = [];

      for (const token of tokens) {
        if (tokenInField(field, token)) {
          score += weight;
          matchedTokens.push(token);
        }
      }

      // Reward a complete phrase match (only meaningful for multi-word queries).
      if (tokens.length > 1 && countPhrase(field, tokens) > 0) {
        score += weight;
      }

      return { score, matchedTokens: unique(matchedTokens) };
    };

    // Builds the original token list plus synonym variants.
    const buildVariants = (tokens) => {
      const base = tokens.join(" ");
      const variants = new Map([[base, tokens]]);

      for (const [a, b] of SYNONYMS) {
        for (const [from, to] of [[a, b], [b, a]]) {
          const pattern = new RegExp(`(^| )${from}( |$)`);

          if (pattern.test(base)) {
            const replaced = base.replace(
              pattern,
              (match, before, after) => `${before}${to}${after}`
            );
            variants.set(replaced, replaced.split(" "));
          }
        }
      }

      return [...variants.values()];
    };

    /* ----------------------------- Request Input ----------------------------- */

    const keyword =
      typeof req.body?.keyword === "string"
        ? req.body.keyword.trim()
        : typeof req.body?.q === "string"
          ? req.body.q.trim()
          : "";

    const query = keyword.slice(0, 200);
    const normalizedQuery = normalize(query);
    const tokens = unique(getTokens(query));
    const variants = buildVariants(tokens);

    const requestedLimit = Number.parseInt(req.body?.limit, 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(MAX_LIMIT, Math.max(1, requestedLimit))
      : DEFAULT_LIMIT;

    if (tokens.length === 0 || normalizedQuery.length < 2) {
      return res.status(200).json({
        status: true,
        message: "Please enter a valid search keyword.",
        data: emptyData(query),
        maintenance: false,
      });
    }

    /* ------------------------------ Fetch Data ------------------------------- */

    const [blogRows, categoryRows] = await Promise.all([
      prisma.amigoBlogSettings.findMany({
        where: {
          status: "1",
        },
        select: {
          id: true,
          newsTitle: true,
          seoUrl: true,
          category: true,
          image: true,
          newsContent: true,
          tags: true,
          metaTitle: true,
          metaKeyword: true,
          metaDescription: true,
          createdAt: true,
          updatedAt: true,
          status: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      }),

      prisma.amigoBlogCategory.findMany({
        where: {
          status: "1",
        },
        select: {
          id: true,
          name: true,
          image: true,
          metaTitle: true,
          metaKeyword: true,
          metaDescription: true,
          status: true,
        },
        orderBy: {
          id: "desc",
        },
      }),
    ]);

    /* ------------------------- Prepare Category Index ------------------------ */

    const categoryMap = new Map();

    const indexedCategories = categoryRows.map((category) => {
      categoryMap.set(String(category.id), category.name || "");

      const searchableText = [
        getString(category.name),
        getString(category.metaTitle),
        getArray(category.metaKeyword).map(getString).join(" "),
        getString(category.metaDescription),
      ].join(" ");

      return {
        id: category.id,
        name: category.name,
        image: category.image || null,
        searchable: prepare(searchableText),
      };
    });

    /* ------------------------------ Search Blogs ----------------------------- */

    const matchedBlogs = blogRows
      .map((blog) => {
        const categoryIds = getCategoryIds(blog.category);
        const categoryNameList = categoryIds
          .map((id) => categoryMap.get(id) || "")
          .filter(Boolean);

        // Prepare every field once, then score it against each query variant.
        const preparedFields = [
          { name: "title", weight: 30, data: prepare(getString(blog.newsTitle)) },
          { name: "seoUrl", weight: 25, data: prepare(getString(blog.seoUrl)) },
          { name: "metaTitle", weight: 20, data: prepare(getString(blog.metaTitle)) },
          {
            name: "tags",
            weight: 18,
            data: prepare(getArray(blog.tags).map(getString).join(" ")),
          },
          {
            name: "keywords",
            weight: 18,
            data: prepare(getArray(blog.metaKeyword).map(getString).join(" ")),
          },
          {
            name: "description",
            weight: 12,
            data: prepare(getString(blog.metaDescription)),
          },
          {
            name: "category",
            weight: 10,
            data: prepare(categoryNameList.join(" ")),
          },
        ];

        const body = prepare(stripHtml(getString(blog.newsContent)), {
          alreadyStripped: true,
        });

        let best = null;

        for (const variantTokens of variants) {
          let score = 0;
          const matchedOn = [];
          const strongMatchedTokens = new Set();

          for (const field of preparedFields) {
            const result = scoreField(field.data, variantTokens, field.weight);

            if (result.score > 0) {
              score += result.score;
              matchedOn.push(field.name);
              result.matchedTokens.forEach((token) =>
                strongMatchedTokens.add(token)
              );
            }
          }

          // Every token must be found in title/metadata fields...
          const strongAllTokens = variantTokens.every((token) =>
            strongMatchedTokens.has(token)
          );

          // ...or the complete phrase must appear in the body.
          const bodyOccurrences = countPhrase(body, variantTokens);

          if (!strongAllTokens && bodyOccurrences === 0) continue;

          if (bodyOccurrences > 0) {
            score +=
              10 + Math.min(bodyOccurrences, MAX_BODY_OCCURRENCES) * 3;
            matchedOn.push("body");
          }

          if (score < BLOG_MIN_SCORE) continue;

          if (
            !best ||
            score > best.score ||
            (score === best.score && strongAllTokens && !best._hasStrongMatch)
          ) {
            best = {
              score,
              matchedOn: unique(matchedOn),
              _hasStrongMatch: strongAllTokens,
            };
          }
        }

        if (!best) return null;

        return {
          id: blog.id,
          newsTitle: getString(blog.newsTitle),
          seoUrl: getString(blog.seoUrl),
          image: blog.image || null,
          category: categoryIds,
          categoryNames: categoryNameList,
          createdAt: blog.createdAt,
          updatedAt: blog.updatedAt,
          url: makeUrl(getString(blog.seoUrl)),
          score: best.score,
          matchedOn: best.matchedOn,
          matchedTokens: tokens,
          _hasStrongMatch: best._hasStrongMatch,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        // Strong title/metadata matches rank before body-only matches.
        if (a._hasStrongMatch !== b._hasStrongMatch) {
          return a._hasStrongMatch ? -1 : 1;
        }

        if (b.score !== a.score) {
          return b.score - a.score;
        }

        return new Date(b.createdAt) - new Date(a.createdAt);
      });

    const totalBlogs = matchedBlogs.length;

    const blogs = matchedBlogs.slice(0, limit).map((blog) => {
      const { _hasStrongMatch, ...publicBlog } = blog;
      return publicBlog;
    });

    /* --------------------------- Search Categories --------------------------- */

    const matchedCategories = indexedCategories
      .map((category) => {
        let best = { score: 0, matchedTokens: [], all: false };

        for (const variantTokens of variants) {
          const result = scoreField(category.searchable, variantTokens, 15);
          const all = variantTokens.every((token) =>
            result.matchedTokens.includes(token)
          );

          if (all && result.score > best.score) {
            best = { score: result.score, matchedTokens: variantTokens, all };
          }
        }

        return {
          id: category.id,
          name: category.name,
          image: category.image,
          score: best.score,
          matchedTokens: best.matchedTokens,
        };
      })
      .filter((category) => category.score >= CATEGORY_MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_CATEGORY_RESULTS);

    /* ------------------------------ Best Match -------------------------------- */

    const bestBlog = blogs[0] || null;
    const bestCategory = matchedCategories[0] || null;

    let bestMatch = null;

    if (bestBlog && (!bestCategory || bestBlog.score >= bestCategory.score)) {
      bestMatch = {
        type: "blog",
        id: bestBlog.id,
        title: bestBlog.newsTitle,
        url: bestBlog.url,
        score: bestBlog.score,
      };
    } else if (bestCategory) {
      bestMatch = {
        type: "category",
        id: bestCategory.id,
        title: bestCategory.name,
        url: `/blog-category/${bestCategory.id}`,
        score: bestCategory.score,
      };
    }

    /* -------------------------------- Response ------------------------------- */

    return res.status(200).json({
      status: true,
      message: "Search results fetched successfully.",
      data: {
        query,
        totalBlogs,
        totalCategories: matchedCategories.length,
        blogs,
        categories: matchedCategories,
        bestMatch,
        ...(req.body?.debug === true
          ? {
            debug: {
              tokens,
              variants: variants.map((variant) => variant.join(" ")),
              activeBlogsIndexed: blogRows.length,
              activeCategoriesIndexed: categoryRows.length,
              matchedBlogs: totalBlogs,
              returnedBlogs: blogs.length,
              matchedCategories: matchedCategories.length,
              blogMinimumScore: BLOG_MIN_SCORE,
              categoryMinimumScore: CATEGORY_MIN_SCORE,
            },
          }
          : {}),
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("POST /blog-search error:", error);

    return res.status(500).json({
      status: false,
      message: "Unable to search blogs at this time.",
      data: emptyData(
        typeof req.body?.keyword === "string"
          ? req.body.keyword.trim()
          : typeof req.body?.q === "string"
            ? req.body.q.trim()
            : ""
      ),
      maintenance: false,
    });
  }
});

router.post("/blog-comment/create", requireWebUserAuth, async (req, res) => {
  try {
    const { blogId, name, email, comment } = req.body;

    // Get the authenticated customer's ID.
    // Your middleware must verify the token and set req.user.id.
    const userId = Number(req.user?.id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        status: false,
        message: "Please log in to comment.",
        data: null,
        maintenance: false,
      });
    }

    // Validate blog ID
    const parsedBlogId = Number(blogId);

    if (!Number.isInteger(parsedBlogId) || parsedBlogId <= 0) {
      return res.status(400).json({
        status: false,
        message: "Please provide a valid blog ID.",
        data: null,
        maintenance: false,
      });
    }

    // Validate required fields
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof comment !== "string"
    ) {
      return res.status(400).json({
        status: false,
        message: "Name, email, and comment are required.",
        data: null,
        maintenance: false,
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanComment = comment.trim();

    // Validate name
    if (cleanName.length < 2 || cleanName.length > 150) {
      return res.status(400).json({
        status: false,
        message: "Name must be between 2 and 150 characters.",
        data: null,
        maintenance: false,
      });
    }

    // Validate email
    if (
      cleanEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        status: false,
        message: "Please provide a valid email address.",
        data: null,
        maintenance: false,
      });
    }

    // Validate comment length
    if (cleanComment.length < 2 || cleanComment.length > 10000) {
      return res.status(400).json({
        status: false,
        message: "Comment must be between 2 and 10000 characters.",
        data: null,
        maintenance: false,
      });
    }

    // Block URLs, domains, IP addresses, and common link formats.
    const urlPattern =
      /(?:https?:\/\/|ftp:\/\/|www\.)\S+|(?:^|[\s(<])(?:[a-z0-9-]+\.)+(?:com|in|net|org|io|co|edu|gov|info|biz|app|dev|xyz|me|ly|ai|uk|us|site|online|store|tech|website|cloud|blog|live|shop|mobi|pro|tv|gg|link|click|top|vip|icu|pw|tk|ml|ga|cf|gq)(?::\d+)?(?:[/?#][^\s]*)?(?=$|[\s)>.,!?;])/i;

    const ipUrlPattern =
      /(?:^|[\s(<])(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:[/?#][^\s]*)?(?=$|[\s)>.,!?;])/i;

    if (urlPattern.test(cleanComment) || ipUrlPattern.test(cleanComment)) {
      return res.status(400).json({
        status: false,
        message: "URLs and links are not allowed in comments.",
        data: null,
        maintenance: false,
      });
    }

    // Check customer exists
    const customer = await prisma.amigoUsers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
      },
    });

    if (!customer) {
      return res.status(401).json({
        status: false,
        message: "Customer account not found. Please log in again.",
        data: null,
        maintenance: false,
      });
    }

    // Check blog exists
    const blog = await prisma.amigoBlogSettings.findUnique({
      where: {
        id: Number(blogId),
      },
      select: {
        id: true,
        newsTitle: true,
        status: true,
      },
    });

    if (!blog) {
      return res.status(404).json({
        status: false,
        message: "Blog not found.",
        data: null,
        maintenance: false,
      });
    }

    // Create comment with pending approval
    const newComment = await prisma.amigoBlogComment.create({
      data: {
        blogId: parsedBlogId,
        userId: customer.id,
        name: cleanName,
        email: cleanEmail,
        comment: cleanComment,
        status: "0",
      },
      select: {
        id: true,
        blogId: true,
        userId: true,
        name: true,
        email: true,
        comment: true,
        status: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      status: true,
      message: "Comment submitted successfully and is awaiting admin approval.",
      data: {
        blog: {
          id: blog.id,
          newsTitle: blog.newsTitle,
        },
        comment: newComment,
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Create Blog Comment Error:", error);

    return res.status(500).json({
      status: false,
      message: "Unable to submit your comment. Please try again later.",
      data: null,
      maintenance: false,
    });
  }
});


module.exports = router;
