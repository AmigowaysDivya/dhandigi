const express = require("express");
const prisma = require("../prisma");
const router = express.Router();

const DEEPLINK_BASE = "/deeplink/";
const SLUG_MAX_LENGTH = 100; // matches VarChar(100)

// "save-gold" or "/deeplink/save-gold" -> "save-gold"
const toSlugName = (value) =>
    String(value || "")
        .trim()
        .toLowerCase()
        .replace(/^\/?deeplink\//, "")
        .replace(/^\/+|\/+$/g, "");

// Public API
// /deep-links/save-gold
// /deep-links/product/6ae1e826111bb3711f035fda
router.get(["/deep-links/:slug", "/deep-links/:slug/:id"], async (req, res) => {
    try {
        const slug = `${DEEPLINK_BASE}${toSlugName(req.params.slug)}`;
        const itemId = req.params.id || null;

        if (itemId && !/^[a-zA-Z0-9_-]{1,64}$/.test(itemId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid ID",
            });
        }

        const deepLink = await prisma.deepLinkManagement.findFirst({
            where: { slug, status: 1 },
        });

        if (!deepLink) {
            return res.status(404).json({
                success: false,
                message: "Deep link not found",
            });
        }

        const [settings, applicationLinks] = await Promise.all([
            prisma.amigoAdminSetting.findFirst({
                select: { websiteLogo: true },
            }),
            prisma.amigoApplicationLinks.findFirst({
                select: { androidAppUrl: true, iosAppUrl: true },
            }),
        ]);

        return res.status(200).json({
            success: true,
            data: {
                title: deepLink.title,
                slug: deepLink.slug,
                itemId,
                url: `${deepLink.slug}${itemId ? `/${itemId}` : ""}`,
                description: deepLink.description,
                footerContent: deepLink.footerContent || null,
                websiteLogo: settings?.websiteLogo || null,
                androidAppUrl: applicationLinks?.androidAppUrl || null,
                iosAppUrl: applicationLinks?.iosAppUrl || null,
            },
        });
    } catch (error) {
        console.error("Deep link API error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch deep link details",
        });
    }
});

// List Deep Links
router.post("/list-deep-links", async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            sortField = "id",
            sortOrder = "desc",
            filters = {},
        } = req.body;

        const allowedFields = [
            "id",
            "title",
            "slug",
            "description",
            "footerContent",
            "status",
        ];

        const field = allowedFields.includes(sortField) ? sortField : "id";
        const order = sortOrder === "asc" ? "asc" : "desc";
        const search = filters.search?.trim() || "";

        const where = search
            ? {
                OR: [
                    { title: { contains: search, mode: "insensitive" } },
                    { slug: { contains: search, mode: "insensitive" } },
                ],
            }
            : {};

        const currentPage = Math.max(1, Number(page) || 1);
        const pageLimit = Math.max(1, Number(limit) || 10);

        const [data, total] = await Promise.all([
            prisma.deepLinkManagement.findMany({
                where,
                orderBy: { [field]: order },
                skip: (currentPage - 1) * pageLimit,
                take: pageLimit,
            }),
            prisma.deepLinkManagement.count({ where }),
        ]);

        return res.status(200).json({
            success: true,
            data,
            pagination: {
                total,
                totalPages: Math.ceil(total / pageLimit),
            },
        });
    } catch (error) {
        console.error("List deep links error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load deep links",
        });
    }
});

// Save Deep Link
router.post("/save-deep-link", async (req, res) => {
    try {
        const { id, title, slug, description, footerContent, status } = req.body;
        const slugName = toSlugName(slug);

        if (!title?.trim() || !slugName || !description?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Title, slug and description are required",
            });
        }

        if (!/^[a-z0-9_-]+$/.test(slugName)) {
            return res.status(400).json({
                success: false,
                message: "Slug can only contain letters, numbers, - and _",
            });
        }

        const fullSlug = `${DEEPLINK_BASE}${slugName}`;

        if (fullSlug.length > SLUG_MAX_LENGTH || title.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "Title or slug is too long",
            });
        }

        const numericId = id ? Number(id) : null;

        if (id && (!Number.isInteger(numericId) || numericId <= 0)) {
            return res.status(400).json({
                success: false,
                message: "Invalid deep link ID",
            });
        }

        const existing = await prisma.deepLinkManagement.findFirst({
            where: {
                slug: fullSlug,
                ...(numericId ? { NOT: { id: numericId } } : {}),
            },
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                message: "This slug already exists",
            });
        }

        const record = {
            title: title.trim(),
            slug: fullSlug,
            description: description.trim(),
            footerContent: footerContent?.trim() || null,
            status: Number(status ?? 1),
        };

        if (numericId) {
            await prisma.deepLinkManagement.update({
                where: { id: numericId },
                data: record,
            });
        } else {
            await prisma.deepLinkManagement.create({ data: record });
        }

        return res.status(200).json({
            success: true,
            message: numericId
                ? "Deep link updated successfully"
                : "Deep link created successfully",
        });
    } catch (error) {
        console.error("Save deep link error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to save deep link",
        });
    }
});

// Delete Deep Link
router.post("/delete-deep-link", async (req, res) => {
    try {
        const id = Number(req.body.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid deep link ID is required",
            });
        }

        await prisma.deepLinkManagement.delete({ where: { id } });

        return res.status(200).json({
            success: true,
            message: "Deep link deleted successfully",
        });
    } catch (error) {
        console.error("Delete deep link error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete deep link",
        });
    }
});

module.exports = router;