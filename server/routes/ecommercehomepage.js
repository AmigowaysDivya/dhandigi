/*
==========================================================
 ECOMMERCE HOMEPAGE BUILDER  (admin CRUD + app home API)
==========================================================

Prisma model (already in schema.prisma):
  AmigoEcommerceHomepageSection -> table amigo_ecommerce_homepage_section

Mount it:
  app.use("/api", require("./routes/ecommerceHomepage"));

Admin endpoints (all POST, requireAdminAuth)
  /ecommerce/homepage/sections/list | get | create | update | delete | toggle | reorder
  /ecommerce/homepage/references/products | categories

App endpoint (no auth, same style as /app-home-page)
  /app-ecommerce-home
  body: { user_id?, lang? }   (lang can also come from query or Accept-Language)

Response shape (same envelope as /app-home-page):
  { success, text, message, data: { id, language, cart_count, wish_list_count, home_sections }, maintenance }

Image priority for picked categories / products:
  the item's own image -> data.common_image -> the image from ICS Pro

Navigation rule (every section):
  the value saved in the DB (a slug such as "shop-screen") wins.
  Empty -> the default route (product/<id> or category/<id>).
==========================================================
*/

const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");

/*
 * ------------------------------------------------------------------
 * SHARED HELPERS FROM YOUR HOME ROUTE
 * Copy the exact require/import lines for these from the file that
 * contains router.post("/app-home-page", ...). The path below is a
 * placeholder. If a helper lives in that same file, move it to a
 * shared util or export it.
 *   normalizeLang(value)  -> supported language code
 *   L(value, language)    -> translated text from a string or { en, ta, ... }
 *   NOT_WISHLIST          -> prisma where-fragment used for cart_count
 * ------------------------------------------------------------------
 */
const { normalizeLang, L, NOT_WISHLIST } = require("../utils/homeHelpers");

// ==========================================
// SECTION TYPES  (what customData.data holds for each type)
// ==========================================
//
// search                 data: { hint }
// category_list          data: { items: [{ categoryId, image?, title?, navigation? }], bg:{type,value}, fg_color, common_image? }   title = section.title
// couple_section         data: { buttons:[..], common_image?, items: [{ productId, image?, title?, bg, fg_color, badge_text, badge_bg, badge_fg, navigation? }] }
// grid_section           data: { items: [{ width_percent, title, subtitle, button_text, tag, image, bg, bg2, fg_color, button_bg, button_fg, navigation }] }
// explore_by_gender      data: { items: [{ categoryId, image?, title?, subtitle?, navigation? }], common_image? }
// banner_with_image      data: { tag, image, button_text, navigation, bg, fg_color, tag_bg, tag_fg, button_bg, button_fg, image_bg }
//                        title / subtitle = section.title / section.subtitle
// explore_by_design_list data: { items: [{ categoryId, image?, title?, navigation? }], bg, fg_color, common_image? }
// shop_by_price          data: { filters: [{ id, label, minPrice, maxPrice, limit, productIds?, productNavigations?: { [productId]: slug } }] }
// coin_list              data: { items: [{ productId, image?, title?, navigation? }], button_text, common_image? }
// search_screen          data: { title, hint, shortcut_category_ids:[..], banner_source:"offers"|"custom"|"both",
//                                banners:[{ title, subtitle, buttonLabel, image, navigation }],
//                                trending_title, trending_button_label, trending_category_ids:[..] }
//                        Only used by /app-ecommerce-search. Single use. Skipped by /app-ecommerce-home.
// single_banner          data: { bg, navigation_text, navigation_key, subtitle_color, title_color, description_color, navigation_color }
//                        subtitle / title / description = section fields

const SECTION_TYPES = [
  "search",
  "category_list",
  "couple_section",
  "grid_section",
  "explore_by_gender",
  "banner_with_image",
  "explore_by_design_list",
  "shop_by_price",
  "coin_list",
  "single_banner",
  "search_screen",
];

// Types that can be added more than once (key gets a timestamp on the frontend)
const MULTI_USE_TYPES = [
  "category_list",
  "couple_section",
  "grid_section",
  "explore_by_gender",
  "banner_with_image",
  "explore_by_design_list",
  "shop_by_price",
  "coin_list",
  "single_banner",
];

// These types store only the ids the admin picked. The app route reads the
// live name / image / price from ICS Pro on every request.
const CATEGORY_SOURCED = [
  "category_list",
  "explore_by_gender",
  "explore_by_design_list",
];
const PRODUCT_SOURCED = ["shop_by_price", "coin_list", "couple_section"];

// Fails with a clear message when the running Prisma client has no ecommerce model
const TABLE = () => {
  const table = prisma.amigoEcommerceHomepageSection;
  if (!table) {
    throw new Error(
      "Prisma client has no AmigoEcommerceHomepageSection model. Run `npx prisma generate` in this project and restart the server.",
    );
  }
  return table;
};

// ==========================================
// SMALL HELPERS
// ==========================================

const asArray = (v) => (Array.isArray(v) ? v : []);
const str = (v, fallback = "") =>
  v === undefined || v === null ? fallback : String(v);
const inr = (n) => `₹ ${Number(n).toLocaleString("en-IN")}`;

// Navigation: the value saved in the DB wins. If empty, use the default route.
const nav = (raw, fallback = "") => str(raw).trim() || fallback;

const parseJson = (value, fallback = {}) => {
  if (value && typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
};

// Same default look used when the admin leaves a colour empty
const withBg = (bg, fallback) =>
  bg && typeof bg === "object" && bg.value
    ? bg
    : { type: "color", value: fallback };

// Maps one product from ICS Pro to the card shape the app expects.
function mapProduct(p, likedIds) {
  const id = str(p.product_id ?? p.id);
  const sale = Number(p.sale_price) || 0;
  const reg = Number(p.reg_price) || 0;
  const price = sale || reg;
  const original = reg > price ? reg : null;
  const off = Number(p.discount) || 0;

  let discount = "";
  if (original && off > 0) {
    discount = p.dis_type === "%" ? `${off}% off` : `₹${off} off`;
  }

  const weightText = p.weight
    ? /[a-z]/i.test(String(p.weight))
      ? str(p.weight)
      : `${p.weight}g`
    : "";

  return {
    id,
    id_type: "product",
    name: str(p.product_name),
    image: str(p.pro_img),
    tag: off > 0 ? "On Offer" : "",
    purity: [str(p.purity), weightText].filter(Boolean).join(" • "),
    rating: Number(p.pro_avg_starrating) || 0,
    review_count: Number(p.pro_review_count) || 0,
    price: inr(price),
    original_price: original ? inr(original) : "",
    discount,
    is_wishlisted: likedIds.has(id),
    button_text: "Buy Now",
    navigation: `product/${id}`,
  };
}

// Loads the product list from ICS Pro
async function loadProducts() {
  try {
    const response = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-products",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: process.env.ICSPRO_API_KEY }),
      },
    );
    const result = JSON.parse(await response.text());
    if (result?.text !== "Success") return [];
    const list = result?.data?.product_data;
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error("Ecommerce home: product load failed:", err.message);
    return [];
  }
}

// Categories and their sub categories as one flat list.
// The ICS Pro endpoint is a GET (no body), unlike app-products which is a POST.
async function fetchCategories() {
  const response = await fetch(
    "https://dhanbill.dhandigigold.com/api/?url=app-category-group",
    { method: "GET" },
  );
  const raw = await response.text();

  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    console.error(
      "Ecommerce categories: not JSON. Status:",
      response.status,
      "Body:",
      raw.slice(0, 500),
    );
    throw new Error(`ICS Pro did not return JSON (HTTP ${response.status})`);
  }
  if (result?.text !== "Success") {
    console.error(
      "Ecommerce categories: ICS Pro replied:",
      JSON.stringify(result).slice(0, 500),
    );
    throw new Error(result?.message || "Unable to fetch categories");
  }

  const cats = asArray(
    result?.data?.category ?? result?.data?.categories ?? result?.data,
  );
  const data = [];
  cats.forEach((c) => {
    const cname = str(c.name ?? c.category_name);
    data.push({
      id: str(c.id ?? c._id ?? c.category_id),
      name: cname,
      image: str(c.image),
      parent: "",
    });
    asArray(c.subcatitems ?? c.subcategories).forEach((sub) => {
      data.push({
        id: str(sub.id ?? sub._id ?? sub.category_id),
        name: str(sub.name ?? sub.category_name),
        image: str(sub.image),
        parent: cname,
      });
    });
  });
  return data;
}

// ==========================================
// ADMIN: LIST
// body: { page?, limit?, status?, sectionType? }
// ==========================================
router.post(
  "/ecommerce/homepage/sections/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { status, sectionType } = req.body || {};
      const page = Math.max(Number(req.body?.page) || 1, 1);
      const limit = Math.min(Math.max(Number(req.body?.limit) || 20, 1), 100);

      const where = {};
      if (status !== undefined && status !== "") where.status = String(status);
      if (sectionType) where.sectionType = String(sectionType);

      const [data, total] = await Promise.all([
        TABLE().findMany({
          where,
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        TABLE().count({ where }),
      ]);

      res.json({
        success: true,
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (err) {
      console.error("List ecommerce sections error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to load ecommerce homepage sections",
      });
    }
  },
);

// ==========================================
// ADMIN: GET ONE
// body: { id }
// ==========================================
router.post(
  "/ecommerce/homepage/sections/get",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });

      const section = await TABLE().findUnique({ where: { id } });
      if (!section)
        return res
          .status(404)
          .json({ success: false, message: "Section not found" });

      res.json({ success: true, data: section });
    } catch (err) {
      console.error("Get ecommerce section error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to get section",
      });
    }
  },
);

// ==========================================
// ADMIN: CREATE
// ==========================================
router.post(
  "/ecommerce/homepage/sections/create",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        sectionKey,
        sectionType,
        title,
        subtitle,
        description,
        customData,
        status = "1",
        sortOrder = 0,
      } = req.body || {};

      if (!sectionKey)
        return res
          .status(400)
          .json({ success: false, message: "sectionKey is required" });
      if (!sectionType)
        return res
          .status(400)
          .json({ success: false, message: "sectionType is required" });
      if (!SECTION_TYPES.includes(String(sectionType))) {
        return res.status(400).json({
          success: false,
          message: `sectionType must be one of: ${SECTION_TYPES.join(", ")}`,
        });
      }

      const existing = await TABLE().findUnique({
        where: { sectionKey: String(sectionKey) },
      });
      if (existing)
        return res
          .status(409)
          .json({ success: false, message: "Section key already exists" });

      // Single-use types: only one of them on the page
      if (!MULTI_USE_TYPES.includes(String(sectionType))) {
        const sameType = await TABLE().findFirst({
          where: { sectionType: String(sectionType) },
        });
        if (sameType)
          return res
            .status(409)
            .json({ success: false, message: "This section is already added" });
      }

      const section = await TABLE().create({
        data: {
          sectionKey: String(sectionKey),
          sectionType: String(sectionType),
          title: title || null,
          subtitle: subtitle || null,
          description: description || null,
          customData: customData !== undefined ? customData : null,
          status: String(status),
          sortOrder: Number(sortOrder) || 0,
        },
      });

      res.status(201).json({
        success: true,
        message: "Section created successfully",
        data: section,
      });
    } catch (err) {
      console.error("Create ecommerce section error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to create section",
      });
    }
  },
);

// ==========================================
// ADMIN: UPDATE (send only the fields that changed)
// ==========================================
router.post(
  "/ecommerce/homepage/sections/update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        id,
        sectionKey,
        sectionType,
        title,
        subtitle,
        description,
        customData,
        status,
        sortOrder,
      } = req.body || {};

      const sectionId = Number(id);
      if (!sectionId)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });

      const existing = await TABLE().findUnique({ where: { id: sectionId } });
      if (!existing)
        return res
          .status(404)
          .json({ success: false, message: "Section not found" });

      const data = {};
      if (sectionKey !== undefined) {
        const key = String(sectionKey);
        if (key !== existing.sectionKey) {
          const clash = await TABLE().findUnique({
            where: { sectionKey: key },
          });
          if (clash)
            return res
              .status(409)
              .json({ success: false, message: "Section key already exists" });
        }
        data.sectionKey = key;
      }
      if (sectionType !== undefined) {
        if (!SECTION_TYPES.includes(String(sectionType))) {
          return res
            .status(400)
            .json({ success: false, message: "Invalid sectionType" });
        }
        data.sectionType = String(sectionType);
      }
      if (title !== undefined) data.title = title || null;
      if (subtitle !== undefined) data.subtitle = subtitle || null;
      if (description !== undefined) data.description = description || null;
      if (customData !== undefined) data.customData = customData;
      if (status !== undefined) data.status = String(status);
      if (sortOrder !== undefined) data.sortOrder = Number(sortOrder) || 0;

      const updated = await TABLE().update({ where: { id: sectionId }, data });
      res.json({
        success: true,
        message: "Section updated successfully",
        data: updated,
      });
    } catch (err) {
      console.error("Update ecommerce section error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to update section",
      });
    }
  },
);

// ==========================================
// ADMIN: DELETE
// ==========================================
router.post(
  "/ecommerce/homepage/sections/delete",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });

      const existing = await TABLE().findUnique({ where: { id } });
      if (!existing)
        return res
          .status(404)
          .json({ success: false, message: "Section not found" });

      await TABLE().delete({ where: { id } });
      res.json({ success: true, message: "Section deleted successfully" });
    } catch (err) {
      console.error("Delete ecommerce section error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to delete section",
      });
    }
  },
);

// ==========================================
// ADMIN: TOGGLE PUBLISH / HIDE
// ==========================================
router.post(
  "/ecommerce/homepage/sections/toggle",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });

      const existing = await TABLE().findUnique({ where: { id } });
      if (!existing)
        return res
          .status(404)
          .json({ success: false, message: "Section not found" });

      const updated = await TABLE().update({
        where: { id },
        data: { status: existing.status === "1" ? "0" : "1" },
      });
      res.json({
        success: true,
        message: "Section status updated",
        data: updated,
      });
    } catch (err) {
      console.error("Toggle ecommerce section error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to toggle section",
      });
    }
  },
);

// ==========================================
// ADMIN: REORDER (one call after drag and drop)
// body: { ids: [5, 2, 9] }  -> first id becomes sortOrder 0
// ==========================================
router.post(
  "/ecommerce/homepage/sections/reorder",
  requireAdminAuth,
  async (req, res) => {
    try {
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
      if (ids.length === 0)
        return res
          .status(400)
          .json({ success: false, message: "ids array is required" });

      await prisma.$transaction(
        ids.map((id, index) =>
          TABLE().update({ where: { id }, data: { sortOrder: index } }),
        ),
      );
      res.json({ success: true, message: "Section order updated" });
    } catch (err) {
      console.error("Reorder ecommerce sections error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Failed to reorder sections",
      });
    }
  },
);

// ==========================================
// ADMIN: REFERENCE LISTS FOR THE BUILDER (products + categories from ICS Pro)
// ==========================================
router.post(
  "/ecommerce/homepage/references/products",
  requireAdminAuth,
  async (req, res) => {
    try {
      const list = await loadProducts();
      res.json({
        success: true,
        data: list.map((p) => ({
          id: str(p.product_id ?? p.id),
          name: str(p.product_name),
          image: str(p.pro_img),
          price: Number(p.sale_price) || Number(p.reg_price) || 0,
        })),
      });
    } catch (err) {
      console.error("Ecommerce products reference error:", err);
      res
        .status(500)
        .json({ success: false, message: "Failed to load products" });
    }
  },
);

router.post(
  "/ecommerce/homepage/references/categories",
  requireAdminAuth,
  async (req, res) => {
    try {
      const data = await fetchCategories();
      res.json({ success: true, data, count: data.length });
    } catch (err) {
      console.error("Ecommerce categories reference error:", err);
      res.status(502).json({
        success: false,
        message: `Failed to load categories: ${err.message}`,
      });
    }
  },
);

// ==========================================
// APP: ECOMMERCE HOME
// body: { user_id?, lang? }
// Returns the same section shapes as ecommerce_home_json.json,
// wrapped in the same envelope as /app-home-page.
// ==========================================

const EXCLUDED_NOTIFICATION_TYPES = [
  "login_acknowledgement",
  "payment_failed",
  "digigold_rate",
  "digigold_price_drop",
  "digigold_price_high",
  "Login OTP",
];

const getNotificationCount = async (
  userId,
  applicationType = "customer_application",
) => {
  try {
    return await prisma.amigoMobilePushNotificationLog.count({
      where: {
        userId: Number(userId),
        applicationType,
        AND: [
          // unseen (the list treats null as false: `log.seen ?? false`)
          { OR: [{ seen: false }, { seen: null }] },
          // same exclusions as the list API
          {
            OR: [
              { notificationType: { notIn: EXCLUDED_NOTIFICATION_TYPES } },
              { notificationType: null },
            ],
          },
        ],
      },
    });
  } catch (e) {
    console.error("getNotificationCount failed:", e.message);
    return 0;
  }
};
router.post("/app-ecommerce-home", async (req, res) => {
  try {
    const { user_id: id = null } = req.body || {};

    // Reads body, query, or Accept-Language header. Always a supported code.
    const language = normalizeLang(
      req.body?.lang ||
        req.body?.language ||
        req.query?.lang ||
        req.headers["accept-language"],
    );
    console.log("[app-ecommerce-home] language:", language);

    const userId = Number(id);
    const hasUser = Number.isInteger(userId) && userId > 0;

    // ---- Everything the page needs, fetched in parallel ----
    const rows = await TABLE().findMany({
      where: { status: "1" },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });

    const needsProducts = rows.some((r) =>
      PRODUCT_SOURCED.includes(r.sectionType),
    );
    const needsCategories = rows.some((r) =>
      CATEGORY_SOURCED.includes(r.sectionType),
    );
    const [products, categories, cartCount, wishlistCount, notificationCount] =
      await Promise.all([
        needsProducts ? loadProducts() : Promise.resolve([]),

        needsCategories
          ? fetchCategories().catch((e) => {
              console.error("Ecommerce home: category load failed:", e.message);
              return [];
            })
          : Promise.resolve([]),

        hasUser
          ? prisma.amigoShoppingCarts
              .count({ where: { userId, ...NOT_WISHLIST } })
              .catch(() => 0)
          : Promise.resolve(0),

        hasUser
          ? prisma.amigoShoppingCarts
              .count({ where: { userId, cartType: "2" } })
              .catch(() => 0)
          : Promise.resolve(0),

        hasUser ? getNotificationCount(userId) : Promise.resolve(0),
      ]);

    const catById = new Map(categories.map((c) => [c.id, c]));

    // Wishlist hearts for the logged in user (never breaks the page if it fails)
    let likedIds = new Set();
    if (needsProducts && hasUser && products.length) {
      try {
        const ids = products.map((p) => str(p.product_id ?? p.id));
        const wishlisted = await prisma.amigoWishlist.findMany({
          where: { userId: String(userId), pId: { in: ids } },
          select: { pId: true },
        });
        likedIds = new Set(wishlisted.map((w) => w.pId));
      } catch (e) {
        console.error("Ecommerce home: wishlist load failed:", e.message);
      }
    }

    // ---- Small helpers bound to this request ----
    const productById = (pid) =>
      products.find((x) => str(x.product_id ?? x.id) === str(pid));

    // Picked categories -> live name + image. Missing categories are skipped.
    // Image priority: item image, then common image, then the API image.
    // Navigation: saved slug from the builder, else category/<id>.
    const categoryTiles = (d) =>
      asArray(d.items)
        .map((i) => {
          const cat = catById.get(str(i.categoryId));
          if (!cat) return null;
          return {
            id: cat.id,
            title: L(i.title, language) || cat.name,
            image: str(i.image) || str(d.common_image) || cat.image,
            navigation: nav(i.navigation, `category/${cat.id}`),
            category_id: cat.id,
            subtitle: L(i.subtitle, language) || "",
          };
        })
        .filter(Boolean);

    // ---- One saved row -> one home section (or null to skip it) ----
    const buildSection = (row) => {
      const cd = parseJson(row.customData, {});
      const d = cd.data && typeof cd.data === "object" ? cd.data : {};

      const title = L(row.title, language) || "";
      const subtitle = L(row.subtitle, language) || "";
      const description = L(row.description, language) || "";

      switch (row.sectionType) {
        case "search":
          return {
            section: "search",
            hint: L(d.hint, language) || "Search jewellery, rings, coins...",
            navigation: nav(d.navigation),
          };

        case "category_list": {
          const items = categoryTiles(d).map((t) => ({
            id: t.id,
            title: t.title,
            image: t.image,
            bg: withBg(d.bg, "#056266"),
            fg_color: str(d.fg_color, "#FFE9A0"),
            navigation: t.navigation,
            category_id: t.category_id,
          }));
          if (!items.length) return null;
          return {
            section: "category_list",
            title,
            items: items.map((i) => ({ ...i, id_type: "category" })),
          };
        }

        case "couple_section": {
          const buttons = asArray(d.buttons)
            .map((b) => L(b, language) || String(b))
            .filter(Boolean);

          const couple_items = asArray(d.items)
            .map((i) => {
              const p = productById(i.productId);
              const customNav = str(i.navigation).trim();

              // No product and no custom navigation -> nothing to show or open
              if (!p && !customNav) return null;

              const pid = p ? str(p.product_id ?? p.id) : str(i.productId);
              return {
                id: pid,
                id_type: "product",
                title: L(i.title, language) || (p ? str(p.product_name) : ""),
                image:
                  str(i.image) ||
                  str(d.common_image) ||
                  (p ? str(p.pro_img) : ""),
                bg: str(i.bg, "#FFF8DC"),
                fg_color: str(i.fg_color, "#0B4F4F"),
                badge_text: L(i.badge_text, language) || "",
                badge_bg: str(i.badge_bg, "#0B4F4F"),
                badge_fg: str(i.badge_fg, "#FFE9A0"),
                buttons,
                navigation: nav(i.navigation, p ? `product/${pid}` : ""),
              };
            })
            .filter(Boolean);
          if (!couple_items.length) return null;
          return { section: "couple_section", title, couple_items };
        }

        case "grid_section": {
          const grid_items = asArray(d.items).map((i) => {
            const item = {
              width_percent: Number(i.width_percent) || 100,
              title: L(i.title, language) || "",
              button_text: L(i.button_text, language) || "",
              image: str(i.image),
              bg: str(i.bg, "#064B4F"),
              fg_color: str(i.fg_color, "#FFFFFF"),
              button_bg: str(i.button_bg, "#FFE985"),
              button_fg: str(i.button_fg, "#064B4F"),
              navigation: nav(i.navigation),
            };
            if (i.subtitle) item.subtitle = L(i.subtitle, language) || "";
            if (i.tag) item.tag = L(i.tag, language) || "";
            if (i.bg2) item.bg2 = str(i.bg2);
            return item;
          });
          if (!grid_items.length) return null;
          return { section: "grid_section", grid_items };
        }

        case "explore_by_gender": {
          const items = categoryTiles(d).map((t) => {
            const item = {
              id: t.id,
              id_type: "category",
              image: t.image,
              title: t.title,
              navigation: t.navigation,
            };
            if (t.subtitle) item.subtitle = t.subtitle;
            return item;
          });
          if (!items.length) return null;
          return {
            section: "explore_by_gender",
            explore_by_gender: { title, items },
          };
        }

        case "banner_with_image":
          return {
            section: "banner_with_image",
            banner_with_image: {
              tag: L(d.tag, language) || "",
              title,
              subtitle,
              image: str(d.image),
              button_text: L(d.button_text, language) || "",
              navigation: nav(d.navigation),
              bg: str(d.bg, "#F5F8F7"),
              fg_color: str(d.fg_color, "#064B4F"),
              tag_bg: str(d.tag_bg, "#FFF3D6"),
              tag_fg: str(d.tag_fg, "#B45309"),
              button_bg: str(d.button_bg, "#02464E"),
              button_fg: str(d.button_fg, "#FFFFFF"),
              image_bg: str(d.image_bg, "#FBF1C7"),
            },
          };

        case "explore_by_design_list": {
          const items = categoryTiles(d).map((t) => ({
            id: t.id,
            title: t.title,
            image: t.image,
            bg: str(d.bg, "#04484D"),
            fg_color: str(d.fg_color, "#FFFFFF"),
            navigation: t.navigation,
          }));
          if (!items.length) return null;
          return {
            section: "explore_by_design_list",
            explore_by_design: {
              title,
              items: items.map((i) => ({ ...i, id_type: "category" })),
            },
          };
        }

        case "shop_by_price": {
          const filters = asArray(d.filters)
            .map((f, idx) => {
              const min =
                f.minPrice === "" || f.minPrice == null
                  ? 0
                  : Number(f.minPrice);
              const max =
                f.maxPrice === "" || f.maxPrice == null
                  ? Infinity
                  : Number(f.maxPrice);
              const limit = Math.min(Math.max(Number(f.limit) || 10, 1), 50);

              // Per product navigation saved from the builder: { [productId]: slug }
              const productNavs =
                f.productNavigations && typeof f.productNavigations === "object"
                  ? f.productNavigations
                  : {};

              // Products picked by hand win. With none picked, the price range decides.
              const pickedIds = asArray(f.productIds).map(String);
              const source = pickedIds.length
                ? pickedIds.map((pid) => productById(pid)).filter(Boolean)
                : products.filter((p) => {
                    const price = Number(p.sale_price || p.reg_price || 0);
                    return price > 0 && price >= min && price <= max;
                  });

              return {
                id: str(f.id, idx + 1),
                label: L(f.label, language) || "",
                products: source.slice(0, limit).map((p) => {
                  const card = mapProduct(p, likedIds);
                  card.navigation = nav(productNavs[card.id], card.navigation);
                  return card;
                }),
              };
            })
            .filter((f) => f.products.length > 0); // hide empty price tabs
          if (!filters.length) return null;
          return {
            section: "shop_by_price",
            shop_by_price: { title, filters },
          };
        }

        case "coin_list": {
          const buttonText = L(d.button_text, language) || "Buy Now";
          const items = asArray(d.items)
            .map((i) => {
              const p = productById(i.productId);
              const customNav = str(i.navigation).trim();

              // No product and no custom navigation -> nothing to show or open
              if (!p && !customNav) return null;

              const pid = p ? str(p.product_id ?? p.id) : str(i.productId);
              return {
                id: pid,
                id_type: "product",
                image:
                  str(i.image) ||
                  str(d.common_image) ||
                  (p ? str(p.pro_img) : ""),
                title: L(i.title, language) || (p ? str(p.product_name) : ""),
                button_text: buttonText,
                navigation: nav(i.navigation, p ? `product/${pid}` : ""),
              };
            })
            .filter(Boolean);
          if (!items.length) return null;
          return {
            section: "coin_list",
            coin_list: { title, subtitle, items },
          };
        }

        case "single_banner":
          return {
            section: "single_banner",
            single_banner: {
              bg: str(d.bg),
              subtitle,
              title,
              description,
              navigation_text: L(d.navigation_text, language) || "",
              navigation_key: nav(d.navigation_key),
              navigation: nav(d.navigation_key),
              subtitle_color: str(d.subtitle_color, "#FFE680"),
              title_color: str(d.title_color, "#FFFFFF"),
              description_color: str(d.description_color, "#E6E0D0"),
              navigation_color: str(d.navigation_color, "#FFE680"),
            },
          };

        default:
          return null;
      }
    };

    // A broken section never takes the whole page down
    const home_sections = rows
      .map((row) => {
        try {
          return buildSection(row);
        } catch (e) {
          console.error(
            `Ecommerce home: section ${row.sectionKey} failed:`,
            e.message,
          );
          return null;
        }
      })
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "Ecommerce home fetched successfully",
      data: {
        id: hasUser ? String(userId) : null,
        language,
        cart_count: String(cartCount),
        wish_list_count: String(wishlistCount),
        user_notification_count: String(notificationCount), // add

        home_sections,
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Ecommerce home error:", error);

    return res.status(500).json({
      success: false,
      text: "Error",
      message: error.message,
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
      maintenance: false,
    });
  }
});

// Shop offers -> banner cards (same rules as /app-offers-list with type = "shop")
async function loadShopOfferBanners(userId, language) {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const rupee = (n) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const plain = (s) => String(s || "").replace(/\*\*/g, ""); // strip markdown bold
  const fmtDate = (d) => {
    const dt = d ? new Date(d) : null;
    return dt && !isNaN(dt)
      ? dt.toLocaleDateString("en-GB").split("/").join("-")
      : "";
  };

  const [couponCodes, scratchCards, wonCoupons, lockedRewards] =
    await Promise.all([
      prisma.amigoCouponCode
        .findMany({
          include: { couponUsers: userId ? { where: { userId } } : false },
          orderBy: { id: "desc" },
        })
        .catch(() => []),

      userId
        ? prisma.amigoUserScratchCard
            .findMany({
              where: {
                userId,
                status: { in: ["ISSUED", "SCRATCHED"] },
                expiresAt: { gt: now },
              },
              orderBy: { expiresAt: "asc" },
            })
            .catch(() => [])
        : [],

      userId
        ? prisma.amigoUserCoupon
            .findMany({
              where: { userId, status: "ISSUED" },
              orderBy: { id: "desc" },
            })
            .then((r) =>
              r.filter((x) => !x.expiresAt || new Date(x.expiresAt) > now),
            )
            .catch(() => [])
        : [],

      userId
        ? prisma.amigoLockedReward
            .findMany({
              where: { userId, status: "LOCKED" },
              orderBy: { id: "desc" },
            })
            .then((r) =>
              r.filter((x) => !x.expiresAt || new Date(x.expiresAt) > now),
            )
            .catch(() => [])
        : [],
    ]);

  // Spin boxes decide shop (ECOMMERCE) vs save_gold
  const slotIds = [
    ...new Set(
      [...wonCoupons, ...lockedRewards]
        .filter((r) => r.source === "spin" && r.sourceId)
        .map((r) => r.sourceId),
    ),
  ];
  const slots = slotIds.length
    ? await prisma.amigoSpinSlot
        .findMany({ where: { id: { in: slotIds } } })
        .catch(() => [])
    : [];
  const isShopSlot = (sid) =>
    slots.find((s) => s.id === sid)?.offerType === "ECOMMERCE";

  const banners = [];
  const push = (o) =>
    banners.push({
      id: o.id,
      id_type: "offer",
      code: o.code,
      title: o.code,
      subtitle: plain(o.description),
      image: o.image || "",
      expiry_date: fmtDate(o.expiresAt),
      is_won: !!o.isWon,
      buttonLabel: "VIEW OFFER",
      navigation: "offers",
    });

  // 1. Coupon codes
  for (const c of couponCodes) {
    if (Number(c.status) !== 0) continue;
    if (c.fromDate && new Date(c.fromDate) > now) continue;
    if (c.toDate && new Date(c.toDate) < startOfToday) continue;

    const scope = String(c.customerScope || "ALL").toUpperCase();
    if (scope !== "ALL" && !(c.couponUsers && c.couponUsers.length)) continue;

    const reward =
      Number(c.discountType) === 2
        ? `${Number(c.priceValue || 0)}%`
        : rupee(c.priceValue);

    push({
      id: `coupon-${c.id}`,
      code: c.couponLabel,
      description: c.description || `Get ${reward} off`,
      expiresAt: c.toDate,
      isWon: scope !== "ALL",
    });
  }

  // 2. Spin coupons won (shop boxes only)
  for (const uc of wonCoupons) {
    if (!isShopSlot(uc.sourceId)) continue;
    const snap = uc.snapshot || {};
    push({
      id: `won-coupon-${uc.id}`,
      code: snap.code || snap.label || `WIN${uc.id}`,
      description: snap.description || "Won from Spin & Win.",
      image: snap.image || "",
      expiresAt: uc.expiresAt,
      isWon: true,
    });
  }

  // 3. Scratch cards that apply to shop
  for (const sc of scratchCards) {
    const s = sc.snapshot || {};
    const t = String(s.scratchType || "OFFERS").toUpperCase();
    if (["SAVE_GOLD", "SAVE_SILVER", "CHIT"].includes(t)) continue; // not shop

    push({
      id: `scratch-${sc.id}`,
      code: s.code || s.name || `SCRATCH${sc.id}`,
      description: s.description || "Scratch your card to reveal the reward.",
      image: s.image
        ? s.image.startsWith("http")
          ? s.image
          : `https://dhandigi.dhandigigold.com/api/uploads/${s.image}`
        : "",
      expiresAt: sc.expiresAt,
      isWon: true,
    });
  }

  // 4. Locked rewards (shop boxes only)
  for (const lr of lockedRewards) {
    if (!isShopSlot(lr.sourceId)) continue;
    push({
      id: `locked-${lr.id}`,
      code: `REWARD${lr.id}`,
      description: `Pay a minimum of ${rupee(lr.minAmount)} to unlock your reward.`,
      expiresAt: lr.expiresAt,
      isWon: true,
    });
  }

  // Won first, then soonest expiry
  return banners
    .sort((a, b) => (a.is_won !== b.is_won ? (a.is_won ? -1 : 1) : 0))
    .slice(0, 10);
}

router.post("/app-ecommerce-search", async (req, res) => {
  try {
    const { user_id: id = null, query = "", lang } = req.body || {};

    const language = normalizeLang(
      lang ||
        req.body?.language ||
        req.query?.lang ||
        req.headers["accept-language"],
    );

    const userId = Number(id);
    const hasUser = Number.isInteger(userId) && userId > 0;
    const searchTerm = String(query || "")
      .trim()
      .toLowerCase();

    // ── 1. Fetch categories + products in parallel ──────────
    const [categories, products] = await Promise.all([
      fetchCategories().catch(() => []),
      loadProducts().catch(() => []),
    ]);

    // ── 2. Wishlist ids ──────────────────────────────────────
    let likedIds = new Set();
    if (hasUser && products.length) {
      try {
        const ids = products.map((p) => str(p.product_id ?? p.id));
        const wishlisted = await prisma.amigoWishlist.findMany({
          where: { userId: String(userId), pId: { in: ids } },
          select: { pId: true },
        });
        likedIds = new Set(wishlisted.map((w) => w.pId));
      } catch (e) {
        console.error("Search: wishlist load failed:", e.message);
      }
    }

    // ── 3. Search screen settings from the builder ───────────
    // One "search_screen" row. Missing or unpublished -> everything is automatic.
    let cfg = {};
    try {
      const cfgRow = await TABLE().findFirst({
        where: { status: "1", sectionType: "search_screen" },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      });
      if (cfgRow) {
        const cd = parseJson(cfgRow.customData, {});
        cfg = cd.data && typeof cd.data === "object" ? cd.data : {};
      }
    } catch (e) {
      console.error("Search: screen config load failed:", e.message);
    }

    const catById = new Map(categories.map((c) => [str(c.id), c]));
    // Picked ids -> live categories, in the order picked. Missing ones are skipped.
    const pickCategories = (ids) =>
      asArray(ids)
        .map((cid) => catById.get(str(cid)))
        .filter(Boolean);

    // ── 4. Category shortcuts (chips at top) ─────────────────
    const pickedShortcuts = pickCategories(cfg.shortcut_category_ids);
    const categoryShortcuts = pickedShortcuts.length
      ? [...new Set(pickedShortcuts.map((c) => c.name).filter(Boolean))]
      : [...new Set(categories.map((c) => c.name).filter(Boolean))].slice(
          0,
          10,
        );

    // ── 5. Banners: shop offers, custom banners, or both ─────
    const bannerSource = ["offers", "custom", "both"].includes(
      cfg.banner_source,
    )
      ? cfg.banner_source
      : "offers";

    const customBanners = asArray(cfg.banners)
      .map((b, i) => ({
        id: `banner-${i + 1}`,
        id_type: "banner",
        title: L(b.title, language) || "",
        subtitle: L(b.subtitle, language) || "",
        image: str(b.image),
        buttonLabel: L(b.buttonLabel, language) || "SHOP NOW",
        navigation: nav(b.navigation),
      }))
      .filter((b) => b.title || b.image);

    let offerBanners = [];
    if (bannerSource !== "custom") {
      offerBanners = await loadShopOfferBanners(
        hasUser ? userId : null,
        language,
      ).catch((e) => {
        console.error("Search: shop offers failed:", e.message);
        return [];
      });
    }

    const banners =
      bannerSource === "custom"
        ? customBanners
        : bannerSource === "both"
          ? [...customBanners, ...offerBanners]
          : offerBanners;

    // ── 6. Trending categories ───────────────────────────────
    const pickedTrending = pickCategories(cfg.trending_category_ids);
    const trendingSource = pickedTrending.length
      ? pickedTrending
      : categories.slice(0, 10);
    const trendingButton = L(cfg.trending_button_label, language) || "SHOP NOW";

  const categoryImageOverrides =
  cfg.category_images && typeof cfg.category_images === "object"
    ? cfg.category_images
    : {};

const trendingCategories = trendingSource.map((c) => ({
  id: c.id,
  id_type: "category",
  title: c.name,
  image: categoryImageOverrides[c.id] || c.image || "",
  buttonLabel: trendingButton,
  navigation: `category/${c.id}`,
}));

    // ── 7. Search results (only when query present) ──────────
    let searchResults = null;

    if (searchTerm) {
      const matchedCategories = categories
        .filter((c) => c.name.toLowerCase().includes(searchTerm))
        .slice(0, 20)
        .map((c) => ({
          id: c.id,
          id_type: "category",
          name: c.name,
          image: c.image,
          parent: c.parent || "",
          navigation: `category/${c.id}`,
        }));

      const matchedProducts = products
        .filter((p) => {
          const name = String(p.product_name || "").toLowerCase();
          const purity = String(p.purity || "").toLowerCase();
          const category = String(p.category_name || "").toLowerCase();
          return (
            name.includes(searchTerm) ||
            purity.includes(searchTerm) ||
            category.includes(searchTerm)
          );
        })
        .slice(0, 20)
        .map((p) => mapProduct(p, likedIds));

      searchResults = {
        query: searchTerm,
        categories: matchedCategories,
        products: matchedProducts,
        total_categories: matchedCategories.length,
        total_products: matchedProducts.length,
      };
    }

    // ── 8. Response ──────────────────────────────────────────
    return res.status(200).json({
      status: true,
      success: true,
      message: "E-commerce search screen data fetched successfully",
      data: {
        screen: {
          type: "ecommerce_search",
          title: L(cfg.title, language) || "Search",
          search: {
            hint: L(cfg.hint, language) || "Search for 'Chains'",
          },
          categoryShortcuts,
          banners,
          trendingCategoriesTitle:
            L(cfg.trending_title, language) || "Trending Categories",
          trendingCategories,
          // only present when query is sent
          ...(searchResults && { searchResults }),
        },
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Ecommerce search error:", error);
    return res.status(500).json({
      success: false,
      text: "Error",
      message: error.message,
      maintenance: false,
    });
  }
});

module.exports = router;
