const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const {
  getWebBannerImageUrl,
  getBannerImageUrl,
  getImageUrl,
} = require("../middleware/upload");
const { uploadFile } = require("../middleware/upload");

// ---------- Homepage Section image upload (uploads/homepage_sections/) ----------
// const homepageSectionDir = path.join("api/uploads", "homepage_sections");

// const homepageSectionDir = path.join("uploads", "homepage_sections");
const homepageSectionDir = path.join(
  __dirname,
  "..",
  "uploads",
  "homepage_sections",
);
if (!fs.existsSync(homepageSectionDir)) {
  fs.mkdirSync(homepageSectionDir, { recursive: true });
}

const homepageSectionStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, homepageSectionDir + "/");
  },
  filename: (req, file, cb) => {
    const desired = (req.body?.filename || "").trim();
    const ext = path.extname(file.originalname) || ".jpg";

    const base = desired
      ? desired
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
      : Date.now().toString();

    cb(null, `${base}-${Date.now()}${ext}`);
  },
});

const homepageSectionFileFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg",
    "image/png",
    "image/jpg",
    "image/gif",
    "image/webp",
    "application/octet-stream", // ← in case the same PHP proxy hits this route
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only image files allowed: " + file.mimetype));
  }
};

const uploadHomepageSectionImage = multer({
  storage: homepageSectionStorage,
  fileFilter: homepageSectionFileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getHomepageSectionImageUrl(filename) {
  if (!filename) return null;
  if (filename.startsWith("http")) return filename;

  const baseUrl = process.env.BASE_URL || "https://dhandigi.dhandigigold.com";
  return `${baseUrl}/api/uploads/homepage_sections/${filename}`;
}

// function getHomepageSectionImageUrl(filename) {
//   if (!filename) return null;
//   if (filename.startsWith("http")) return filename;

//   // Make sure it includes BOTH 'api/uploads' and the 'homepage_sections' subfolder
//   const baseUrl = process.env.BASE_URL || "http://localhost:5055";
//   return `${baseUrl}/api/uploads/homepage_sections/${filename}`;
// }
const iconDir = path.join("uploads", "assets", "icons");

if (!fs.existsSync(iconDir)) {
  fs.mkdirSync(iconDir, { recursive: true });
}

const iconStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, iconDir + "/");
  },

  filename: (req, file, cb) => {
    const desired = (req.body?.filename || "").trim();

    const ext = path.extname(file.originalname) || ".png";

    const base = desired
      ? desired
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
      : Date.now().toString();

    cb(null, `${base}-${Date.now()}${ext}`);
  },
});

const iconFileFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg",
    "image/png",
    "image/jpg",
    "image/webp",
    "image/svg+xml",
    "application/octet-stream",
  ];

  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only image/icon files allowed: " + file.mimetype));
  }
};

const uploadIcon = multer({
  storage: iconStorage,
  fileFilter: iconFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

function getIconUrl(filename) {
  if (!filename) return null;

  if (filename.startsWith("http://") || filename.startsWith("https://")) {
    return filename;
  }

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";

  return `${baseUrl}/api/uploads/assets/icons/${filename}`;
}

router.post(
  "/upload-icon",
  requireAdminAuth,
  uploadIcon.single("icon"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Icon image is required",
        });
      }

      const iconUrl = getIconUrl(req.file.filename);

      return res.json({
        success: true,
        message: "Icon uploaded successfully",
        data: {
          filename: req.file.filename,
          url: iconUrl,
        },
      });
    } catch (error) {
      console.error("ICON UPLOAD ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to upload icon",
        error: error.message,
      });
    }
  },
);

router.post(
  "/web-homepage/sections/upload-image",
  requireAdminAuth,
  uploadHomepageSectionImage.single("image"),
  (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Image is required",
        });
      }
      //
      let fileCount = 0;
      try {
        fileCount = fs.readdirSync(homepageSectionDir).length;
      } catch (e) {
        console.log("upload error", e);
      }

      //
      return res.status(200).json({
        success: true,
        message: "Image uploaded successfully",
        data: {
          filename: req.file.filename,
          url: getHomepageSectionImageUrl(req.file.filename),
        },
        debug: {
          saved_to_path: req.file.path,
          file_exists: fs.existsSync(req.file.path),
          folder_file_count: fileCount,
        },
      });
    } catch (err) {
      if (req.file) {
        const filePath = path.join(homepageSectionDir, req.file.filename);
        fs.unlink(filePath, (unlinkErr) => {
          if (unlinkErr && unlinkErr.code !== "ENOENT") {
            console.error("Failed to delete image file:", unlinkErr);
          }
        });
      }
      console.error("Upload homepage section image error:", err);
      return res.status(500).json({
        success: false,
        message: "Server error",
      });
    }
  },
);

//const API_BASE = "https://dhanbill.dhandigigold.com/api/";
async function getDigiGoldRates() {
  try {
    const apiKey = process.env.ICSPRO_API_KEY;
    // const apiKey = "c3b0d97abf437f9ba91c0c78e0f1c2b3a4a5c78e6d7b3e0fe2c5b6a7e2b1d9b0e"

    if (!apiKey) {
      throw new Error("ICSPRO_API_KEY is not configured");
    }

    const response = await fetch(`${API_BASE}?url=digigold-rates`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        apiKey: apiKey,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch DigiGold rates: ${response.status}`);
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error("getDigiGoldRates error:", error);
    throw error;
  }
}

// async function getHomepageReference(type, { limit = 5, search = "" } = {}) {
//   try {
//     const endpoints = {
//       product: "jewelry-get-productmodel-full",
//       getProduct: "jewelry-get-productmodel-full",
//       productGroup: "jewel-get-product-groups",
//       category: "jewel-get-all-categories",
//     };

//     const endpoint = endpoints[type];

//     if (!endpoint) {
//       throw new Error(`Invalid reference type: ${type}`);
//     }

//     const url = `${API_BASE}?url=${endpoint}`;

//     const fetchOptions = {
//       method: "POST",
//       headers: {
//         Accept: "application/json",
//       },
//     };

//     // Only category currently requires request body
//     if (type === "category") {
//       fetchOptions.headers["Content-Type"] = "application/json";

//       fetchOptions.body = JSON.stringify({
//         limit: String(limit),
//         search: String(search || ""),
//       });
//     }

//     const response = await fetch(url, fetchOptions);

//     if (!response.ok) {
//       throw new Error(`Failed to fetch ${type}: ${response.status}`);
//     }

//     const result = await response.json();

//     // Extract array depending on API response
//     const data =
//       result?.data ||
//       result?.products ||
//       result?.groups ||
//       result?.product_groups ||
//       result?.categories ||
//       result ||
//       [];

//     return data;
//   } catch (error) {
//     console.error(error);
//     throw error;
//   }
// }

// async function getProductByIdFromICSPro(productId) {
//   try {
//     if (!productId) {
//       return null;
//     }

//     const apiKey = process.env.ICSPRO_API_KEY;

//     if (!apiKey) {
//       throw new Error("ICSPRO_API_KEY is not configured");
//     }

//     /*
//      * IMPORTANT:
//      * Use the same ICSPro product endpoint that
//      * getProductList() is already using.
//      */
//     const response = await fetch(
//       `${API_BASE}?url=jewelry-get-productmodel-detail`,
//       {
//         method: "POST",
//         headers: {
//           Accept: "application/json",
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({
//           apiKey: apiKey,
//           product_id: String(productId),
//         }),
//       },
//     );

//     if (!response.ok) {
//       throw new Error(`ICSPro product API failed: ${response.status}`);
//     }

//     const result = await response.json();

//     const products = result?.data || result?.products || result?.product || [];

//     if (Array.isArray(products)) {
//       return (
//         products.find(
//           (product) =>
//             String(product.id ?? product.product_id ?? product.productId) ===
//             String(productId),
//         ) || null
//       );
//     }

//     if (products && typeof products === "object") {
//       return products;
//     }

//     return null;
//   } catch (error) {
//     console.error(`getProductByIdFromICSPro(${productId}) error:`, error);

//     return null;
//   }
// }

// async function getProductCategories(options = {}) {
//   return getHomepageReference("category", options);
// }

// async function getUserCardSliderData(userId, bg, title, subtitle, description) {
//   const userIdInt = Number(userId);

//   if (!userIdInt || Number.isNaN(userIdInt)) {
//     return [];
//   }

//   // ---------------------------------------------------------
//   // USER
//   // ---------------------------------------------------------
//   const user = await prisma.amigoUsers.findUnique({
//     where: {
//       id: userIdInt,
//     },
//     include: {
//       profile: true,
//       sipSubscriptions: true,
//     },
//   });

//   if (!user) {
//     return [];
//   }

//   // ---------------------------------------------------------
//   // SUBSCRIPTIONS
//   // ---------------------------------------------------------
//   const subscriptions = user.sipSubscriptions || [];

//   const goldSubscriptions = subscriptions.filter(
//     (sub) => String(sub.metalType).toLowerCase() === "gold",
//   );

//   const silverSubscriptions = subscriptions.filter(
//     (sub) => String(sub.metalType).toLowerCase() === "silver",
//   );

//   // ---------------------------------------------------------
//   // PLAN NAMES
//   // ---------------------------------------------------------
//   const planIds = [
//     ...new Set(
//       subscriptions
//         .map((sub) => sub.planId)
//         .filter((id) => id !== null && id !== undefined),
//     ),
//   ];

//   const plans =
//     planIds.length > 0
//       ? await prisma.plan.findMany({
//         where: {
//           id: {
//             in: planIds,
//           },
//         },
//         select: {
//           id: true,
//           planName: true,
//           metalType: true,
//         },
//       })
//       : [];

//   const planMap = new Map(plans.map((plan) => [plan.id, plan]));

//   // ---------------------------------------------------------
//   // GOLD TOTALS
//   // ---------------------------------------------------------
//   const totalGoldSaved = goldSubscriptions.reduce(
//     (total, sub) => total + Number(sub.totalGramsAccumulated || 0),
//     0,
//   );

//   const totalGoldAmount = goldSubscriptions.reduce(
//     (total, sub) => total + Number(sub.totalAmountPaid || 0),
//     0,
//   );

//   // ---------------------------------------------------------
//   // SILVER TOTALS
//   // ---------------------------------------------------------
//   const totalSilverSaved = silverSubscriptions.reduce(
//     (total, sub) => total + Number(sub.totalGramsAccumulated || 0),
//     0,
//   );

//   const totalSilverAmount = silverSubscriptions.reduce(
//     (total, sub) => total + Number(sub.totalAmountPaid || 0),
//     0,
//   );

//   // ---------------------------------------------------------
//   // INSTALLMENT / DUE DETAILS
//   // ---------------------------------------------------------
//   const totalDue = subscriptions.reduce(
//     (total, sub) => total + Number(sub.totalInstallments || 0),
//     0,
//   );

//   const paidDue = subscriptions.reduce(
//     (total, sub) => total + Number(sub.paidInstallments || 0),
//     0,
//   );

//   const paidAmount = subscriptions.reduce(
//     (total, sub) => total + Number(sub.totalAmountPaid || 0),
//     0,
//   );

//   const paidWeight = subscriptions.reduce(
//     (total, sub) => total + Number(sub.totalGramsAccumulated || 0),
//     0,
//   );

//   const paidDuePercentage =
//     totalDue > 0 ? ((paidDue / totalDue) * 100).toFixed(2) : "";

//   // ---------------------------------------------------------
//   // NEXT DUE DATE
//   // ---------------------------------------------------------
//   const subscriptionsWithDueDate = subscriptions
//     .filter((sub) => sub.nextDueDate)
//     .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate));

//   const nextDueSubscription = subscriptionsWithDueDate[0] || null;

//   const nextDueDate = nextDueSubscription?.nextDueDate
//     ? new Date(nextDueSubscription.nextDueDate).toISOString().split("T")[0]
//     : "-";

//   // ---------------------------------------------------------
//   // PLAN NAMES
//   // ---------------------------------------------------------
//   const goldPlanNames = goldSubscriptions
//     .map((sub) => {
//       const plan = sub.planId ? planMap.get(sub.planId) : null;

//       return plan?.planName || sub.planName || "";
//     })
//     .filter(Boolean);

//   const silverPlanNames = silverSubscriptions
//     .map((sub) => {
//       const plan = sub.planId ? planMap.get(sub.planId) : null;

//       return plan?.planName || sub.planName || "";
//     })
//     .filter(Boolean);

//   // ---------------------------------------------------------
//   // BONUS
//   // ---------------------------------------------------------
//   const bonuses = await prisma.amigoUsersAllBonus.findMany({
//     where: {
//       userId: userIdInt,
//     },
//   });

//   const totalBonusAmount = bonuses.reduce(
//     (total, bonus) => total + Number(bonus.amount || 0),
//     0,
//   );

//   const totalBonus = bonuses.reduce(
//     (total, bonus) => total + Number(bonus.gold || 0),
//     0,
//   );

//   // ---------------------------------------------------------
//   // USER CARD
//   // ---------------------------------------------------------
//   return [
//     {
//       title: title,
//       subtitle: subtitle,
//       description: description,
//       type: "digigold",

//       bg: bg,

//       customer_id: user.customerId || "",
//       customer_name: user.fullName || "",
//       customer_mobile: user.phoneNumber || "",

//       customer_image: user.profilePicture || "",

//       // -----------------------------------------------------
//       // GOLD
//       // -----------------------------------------------------
//       gold_subscription_amount:
//         goldSubscriptions.length > 0
//           ? String(
//             goldSubscriptions.reduce(
//               (total, sub) => total + Number(sub.amount || 0),
//               0,
//             ),
//           )
//           : "-",

//       gold_subscription_start_date:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//             .map((sub) => sub.startDate)
//             .filter(Boolean)
//             .sort((a, b) => new Date(a) - new Date(b))[0]
//             ?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       gold_subscription_end_date:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//             .map((sub) => sub.endDate)
//             .filter(Boolean)
//             .sort((a, b) => new Date(b) - new Date(a))[0]
//             ?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       gold_next_due:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//             .filter((sub) => sub.nextDueDate)
//             .sort(
//               (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
//             )[0]
//             ?.nextDueDate?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       gold_sip_status:
//         goldSubscriptions.length > 0 ? goldSubscriptions[0].status || "" : "",

//       total_save_gold: totalGoldSaved.toFixed(4),

//       total_save_gold_amount: totalGoldAmount.toFixed(2),

//       // -----------------------------------------------------
//       // SILVER
//       // -----------------------------------------------------
//       silver_subscription_amount:
//         silverSubscriptions.length > 0
//           ? String(
//             silverSubscriptions.reduce(
//               (total, sub) => total + Number(sub.amount || 0),
//               0,
//             ),
//           )
//           : "-",

//       silver_subscription_start_date:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//             .map((sub) => sub.startDate)
//             .filter(Boolean)
//             .sort((a, b) => new Date(a) - new Date(b))[0]
//             ?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       silver_subscription_end_date:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//             .map((sub) => sub.endDate)
//             .filter(Boolean)
//             .sort((a, b) => new Date(b) - new Date(a))[0]
//             ?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       silver_next_due:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//             .filter((sub) => sub.nextDueDate)
//             .sort(
//               (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
//             )[0]
//             ?.nextDueDate?.toISOString()
//             .split("T")[0] || "-"
//           : "-",

//       silver_sip_status:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions[0].status || ""
//           : "",

//       total_save_silver: totalSilverSaved.toFixed(4),

//       total_save_silver_amount: totalSilverAmount.toFixed(2),

//       // -----------------------------------------------------
//       // BONUS
//       // -----------------------------------------------------
//       total_bonus_amount: totalBonusAmount.toFixed(2),

//       total_bonus: totalBonus.toFixed(4),

//       // -----------------------------------------------------
//       // CHIT
//       // -----------------------------------------------------
//       chit_status: "",
//       chit_start_date: "",
//       chit_maturity_date: "",
//       chit_lapse_date: "",
//       chit_next_due_date: "",
//       chit_next_due_amount: "",

//       // -----------------------------------------------------
//       // PLAN
//       // -----------------------------------------------------
//       id: "",

//       plan_name: "DigiGold/Silver",

//       plan_amount: "",

//       show_referral_bonus: "0",
//       referral_bonus: "0.00",

//       show_bonus_savings: "0",

//       passbook_number: null,

//       // -----------------------------------------------------
//       // PAYMENT
//       // -----------------------------------------------------
//       total_due: totalDue,

//       paid_due: paidDue,

//       paid_amount: paidAmount > 0 ? paidAmount.toFixed(2) : "",

//       paid_weight: paidWeight > 0 ? paidWeight.toFixed(4) : "",

//       paid_due_percentage: paidDuePercentage,

//       // -----------------------------------------------------
//       // PLAN LABELS
//       // -----------------------------------------------------
//       digigold_plan_name:
//         goldPlanNames.length > 0 ? goldPlanNames.join(", ") : "DigiGold",

//       digisilver_plan_name:
//         silverPlanNames.length > 0 ? silverPlanNames.join(", ") : "DigiSilver",
//     },
//   ];
// }

// router.post(
//   "/web-homepage/references/category",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const { search = "", limit = 50 } = req.body || {};

//       const categories = await getHomepageReference("category", {
//         limit,
//         search,
//       });

//       return res.status(200).json({
//         success: true,
//         data: Array.isArray(categories) ? categories : [],
//       });
//     } catch (error) {
//       console.error("List categories error:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Failed to load categories",
//       });
//     }
//   },
// );

// router.post(
//   "/web-homepage/references/product",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const { search = "", limit = 50 } = req.body || {};

//       const products = await getHomepageReference("product", {
//         limit,
//         search,
//       });

//       return res.status(200).json({
//         success: true,
//         data: Array.isArray(products) ? products : [],
//       });
//     } catch (error) {
//       console.error("List products error:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Failed to load products",
//       });
//     }
//   },
// );

// router.post(
//   "/web-homepage/references/product-group",
//   requireAdminAuth,
//   async (req, res) => {
//     try {
//       const { search = "", limit = 50 } = req.body || {};

//       const groups = await getHomepageReference("productGroup", {
//         limit,
//         search,
//       });

//       return res.status(200).json({
//         success: true,
//         data: Array.isArray(groups) ? groups : [],
//       });
//     } catch (error) {
//       console.error("List product groups error:", error);

//       return res.status(500).json({
//         success: false,
//         message: "Failed to load product groups",
//       });
//     }
//   },
// );

async function resolveSectionReference(customData) {
  if (!customData) {
    return null;
  }

  let data = customData;

  // If customData is stored as JSON string
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }

  if (!data || typeof data !== "object") {
    return null;
  }

  const referenceType =
    data.referenceType || data.reference_type || data.type || null;

  const referenceId = data.referenceId || data.reference_id || data.id || null;

  if (!referenceType || !referenceId) {
    return null;
  }

  let details = null;

  switch (referenceType) {
    case "product":
      details = await getProductById(referenceId);
      break;

    case "productGroup":
    case "product_group":
    case "product-group":
      details = await getProductGroupById(referenceId);
      break;

    case "category":
      details = await getCategoryById(referenceId);
      break;

    default:
      return null;
  }

  return {
    type: referenceType,
    id: referenceId,
    details,
  };
}

// async function getCategoryById(id) {
//   try {
//     const result = await getProductCategories();

//     const categories = result?.data || result?.categories || result || [];

//     if (!Array.isArray(categories)) {
//       return null;
//     }

//     return (
//       categories.find(
//         (category) =>
//           String(category.id) === String(id) ||
//           String(category.category_id) === String(id),
//       ) || null
//     );
//   } catch (error) {
//     console.error("getCategoryById error:", error);
//     return null;
//   }
// }

// =========================================================
// ICSPro / Sona Dhan ecommerce API helpers
// =========================================================
const API_BASE =
  process.env.ICSPRO_API_BASE || "https://dhanbill.dhandigigold.com/api/";

const ICS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const ICS_PAGE_LIMIT = 50;
const ICS_MAX_PAGES = 20;

const productCache = { data: null, at: 0, pending: null };

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function icsRequest(endpoint, body = {}) {
  const apiKey = process.env.ICSPRO_API_KEY;
  const payload = apiKey ? { apiKey, ...body } : body;

  const response = await fetch(`${API_BASE}?url=${endpoint}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`${endpoint} failed with status ${response.status}`);
  }

  const json = await response.json();

  if (json?.success === false) {
    throw new Error(json?.message || `${endpoint} returned success=false`);
  }

  return json;
}

// ---------------------------------------------------------
// Normalizers (keep raw pro_* fields + add friendly aliases)
// ---------------------------------------------------------
function normalizeProduct(raw = {}) {
  const id = String(raw.pro_id ?? raw.id ?? "");

  return {
    ...raw,
    id,
    product_id: id,
    name: raw.pro_model_name || raw.pro_name || "",
    group_name: raw.pro_name || "",
    category_name: raw.pro_category_name || "",
    slug: raw.pro_slug || "",
    image: raw.pro_image || "",
    purity: raw.pro_purity || "",
    weight: raw.pro_net_wt ?? null,
    price: raw.pro_sale_price ?? null,
    final_price: raw.pro_final_price ?? null,
  };
}

function buildGroups(products, keyField, labelField) {
  const map = new Map();

  for (const product of products) {
    const label = product[labelField];
    if (!label) continue;

    const id = slugify(label);
    if (!map.has(id)) {
      map.set(id, {
        id,
        name: label,
        image: product.image || "",
        product_count: 0,
      });
    }
    const entry = map.get(id);
    entry.product_count += 1;
    if (!entry.image && product.image) entry.image = product.image;
  }

  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function buildCategories(products) {
  return buildGroups(products, "category_name", "category_name").map((c) => ({
    ...c,
    category_id: c.id,
    category_name: c.name,
  }));
}

function buildProductGroups(products) {
  return buildGroups(products, "group_name", "group_name").map((g) => ({
    ...g,
    group_id: g.id,
    group_name: g.name,
  }));
}

function matchesSearch(item, search, fields) {
  const q = String(search || "").trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(item[f] ?? "").toLowerCase().includes(q));
}

// ---------------------------------------------------------
// Fetch ALL products (paginated) + cache
// ---------------------------------------------------------
async function fetchAllProducts({ force = false } = {}) {
  const fresh = productCache.data && Date.now() - productCache.at < ICS_CACHE_TTL;
  if (fresh && !force) return productCache.data;
  if (productCache.pending) return productCache.pending;

  productCache.pending = (async () => {
    const seen = new Map();
    let page = 1;
    let totalPages = 1;

    do {
      const result = await icsRequest("ecommerce-product-list", {
        page,
        limit: ICS_PAGE_LIMIT,
      });

      const rows = Array.isArray(result?.data) ? result.data : [];
      totalPages = Number(result?.pagination?.totalPages) || 1;

      const before = seen.size;
      for (const row of rows) {
        const normalized = normalizeProduct(row);
        if (normalized.id) seen.set(normalized.id, normalized);
      }

      // API ignored "page" and returned the same rows -> stop
      if (seen.size === before) break;

      page += 1;
    } while (page <= totalPages && page <= ICS_MAX_PAGES);

    productCache.data = [...seen.values()];
    productCache.at = Date.now();
    return productCache.data;
  })();

  try {
    return await productCache.pending;
  } catch (error) {
    // serve stale cache if we have it
    if (productCache.data) return productCache.data;
    throw error;
  } finally {
    productCache.pending = null;
  }
}

// ---------------------------------------------------------
// Homepage reference lookup (product / productGroup / category)
// ---------------------------------------------------------
async function getHomepageReference(type, { limit = 50, search = "" } = {}) {
  const products = await fetchAllProducts();
  const max = Math.max(1, Number(limit) || 50);

  switch (type) {
    case "product":
    case "getProduct":
      return products
        .filter((p) =>
          matchesSearch(p, search, [
            "name",
            "group_name",
            "category_name",
            "pro_sku",
            "slug",
          ]),
        )
        .slice(0, max);

    case "productGroup":
      return buildProductGroups(products)
        .filter((g) => matchesSearch(g, search, ["name"]))
        .slice(0, max);

    case "category":
      return buildCategories(products)
        .filter((c) => matchesSearch(c, search, ["name"]))
        .slice(0, max);

    default:
      throw new Error(`Invalid reference type: ${type}`);
  }
}

async function getProductCategories(options = {}) {
  return getHomepageReference("category", options);
}

async function getProductsByCategory(categoryId, { search = "", limit = 50 } = {}) {
  const products = await fetchAllProducts();
  const key = slugify(categoryId);

  return products
    .filter(
      (p) =>
        slugify(p.category_name) === key &&
        matchesSearch(p, search, ["name", "pro_sku", "slug"]),
    )
    .slice(0, Math.max(1, Number(limit) || 50));
}

// ---------------------------------------------------------
// Single product (ecommerce-product-details)
// ---------------------------------------------------------
async function getProductByIdFromICSPro(productId) {
  if (!productId) return null;

  try {
    const result = await icsRequest("ecommerce-product-details", {
      pro_id: String(productId),
      product_id: String(productId),
    });

    const detail = result?.data;

    if (detail && typeof detail === "object" && !Array.isArray(detail)) {
      return {
        ...normalizeProduct(detail),
        // details-only fields are already spread from `detail`
        // (pro_screenshots, pro_weight_variants, pro_price_breakup, ...)
        images: detail.pro_screenshots || [],
        description: detail.pro_desc || "",
        availability: detail.pro_availability || "",
      };
    }
  } catch (error) {
    console.error(`getProductByIdFromICSPro(${productId}) error:`, error.message);
  }

  // Fallback: use list data so the homepage never breaks
  try {
    const products = await fetchAllProducts();
    return (
      products.find(
        (p) => p.id === String(productId) || p.slug === String(productId),
      ) || null
    );
  } catch {
    return null;
  }
}

async function getProductById(id) {
  return getProductByIdFromICSPro(id);
}

async function getProductGroupById(id) {
  try {
    const products = await fetchAllProducts();
    const key = slugify(id);

    const items = products.filter((p) => slugify(p.group_name) === key);
    if (items.length === 0) return null;

    return {
      id: key,
      group_id: key,
      name: items[0].group_name,
      group_name: items[0].group_name,
      image: items.find((p) => p.image)?.image || "",
      product_count: items.length,
      products: items,
    };
  } catch (error) {
    console.error("getProductGroupById error:", error);
    return null;
  }
}

async function getCategoryById(id) {
  try {
    const products = await fetchAllProducts();
    const key = slugify(id);

    const items = products.filter((p) => slugify(p.category_name) === key);
    if (items.length === 0) return null;

    return {
      id: key,
      category_id: key,
      name: items[0].category_name,
      category_name: items[0].category_name,
      image: items.find((p) => p.image)?.image || "",
      product_count: items.length,
      products: items,
    };
  } catch (error) {
    console.error("getCategoryById error:", error);
    return null;
  }
}

// =========================================================
// ROUTES
// =========================================================
router.post(
  "/web-homepage/references/category",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};
      const data = await getHomepageReference("category", { limit, search });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("List categories error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to load categories" });
    }
  },
);

router.post(
  "/web-homepage/references/product",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};
      const data = await getHomepageReference("product", { limit, search });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("List products error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to load products" });
    }
  },
);

router.post(
  "/web-homepage/references/product-group",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};
      const data = await getHomepageReference("productGroup", { limit, search });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("List product groups error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to load product groups" });
    }
  },
);

// NEW: matches `references.category_products` in your frontend
router.post(
  "/web-homepage/references/category-products",
  requireAdminAuth,
  async (req, res) => {
    try {
      const {
        category_id,
        categoryId,
        id,
        search = "",
        limit = 50,
      } = req.body || {};

      const key = category_id || categoryId || id;

      if (!key) {
        return res
          .status(400)
          .json({ success: false, message: "category_id is required" });
      }

      const data = await getProductsByCategory(key, { search, limit });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error("List category products error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to load category products" });
    }
  },
);

// resolveSectionReference stays exactly as you have it; it now calls the
// new getProductById / getProductGroupById / getCategoryById above.
// getUserCardSliderData and getGalleryList are unchanged.

async function getGalleryList() {
  try {
    const galleries = await prisma.amigoGallery.findMany({
      // Ensure you aren't using a 'select' here that excludes file_url
      orderBy: [{ sort_order: "asc" }, { created_at: "asc" }],
    });

    return galleries.map((item) => ({
      ...item, // This spreads all fields (url, file_name, etc.)
      id: item.id.toString(),
      file_size: item.file_size ? item.file_size.toString() : null,
      file_url: item.file_url ? item.file_url.toString() : null,
    }));
  } catch (error) {
    console.error("getGalleryList error:", error);
    return [];
  }
}

/* =========================================================
   ADMIN - LIST HOMEPAGE SECTIONS
   POST /api/mobileapp/homepage/sections/list
========================================================= */

router.post(
  "/web-homepage/sections/list",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { page = 1, limit = 20, status, sectionType } = req.body || {};

      const pageNumber = Math.max(Number(page), 1);
      const limitNumber = Math.min(Math.max(Number(limit), 1), 100);

      const where = {};

      if (status !== undefined && status !== "") {
        where.status = String(status);
      }

      if (sectionType) {
        where.sectionType = String(sectionType);
      }

      const [sections, total] = await Promise.all([
        prisma.AmigoWebHomepageSection.findMany({
          where,
          orderBy: {
            sortOrder: "asc",
          },
          skip: (pageNumber - 1) * limitNumber,
          take: limitNumber,
        }),

        prisma.AmigoWebHomepageSection.count({
          where,
        }),
      ]);

      return res.status(200).json({
        success: true,

        data: sections,

        pagination: {
          page: pageNumber,
          limit: limitNumber,
          total,
          totalPages: Math.ceil(total / limitNumber),
        },
      });
    } catch (error) {
      console.error("List homepage sections error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to load homepage sections",
      });
    }
  },
);

/* =========================================================
   ADMIN - GET SINGLE SECTION
   POST /api/mobileapp/homepage/sections/get
========================================================= */

router.post(
  "/web-homepage/sections/get",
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

      const section = await prisma.AmigoWebHomepageSection.findUnique({
        where: {
          id,
        },
      });

      if (!section) {
        return res.status(404).json({
          success: false,
          message: "Homepage section not found",
        });
      }

      return res.status(200).json({
        success: true,
        data: section,
      });
    } catch (error) {
      console.error("Get homepage section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to get homepage section",
      });
    }
  },
);

/* =========================================================
   ADMIN - CREATE SECTION
   POST /api/web/homepage/sections/create
========================================================= */

router.post(
  "/web-homepage/sections/create",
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

      if (!sectionKey) {
        return res.status(400).json({
          success: false,
          message: "sectionKey is required",
        });
      }

      if (!sectionType) {
        return res.status(400).json({
          success: false,
          message: "sectionType is required",
        });
      }

      const existing = await prisma.AmigoWebHomepageSection.findUnique({
        where: {
          sectionKey: String(sectionKey),
        },
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: "Section key already exists",
        });
      }

      const section = await prisma.AmigoWebHomepageSection.create({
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

      return res.status(201).json({
        success: true,
        message: "Homepage section created successfully",
        data: section,
      });
    } catch (error) {
      console.error("Create homepage section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to create homepage section",
      });
    }
  },
);

/* =========================================================
   ADMIN - UPDATE SECTION
   POST /api/web/homepage/sections/update
========================================================= */

router.post(
  "/web-homepage/sections/update",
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

      if (!sectionId) {
        return res.status(400).json({
          success: false,
          message: "Section id is required",
        });
      }

      const existing = await prisma.AmigoWebHomepageSection.findUnique({
        where: {
          id: sectionId,
        },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Homepage section not found",
        });
      }

      const data = {};

      if (sectionKey !== undefined) {
        data.sectionKey = String(sectionKey);
      }

      if (sectionType !== undefined) {
        data.sectionType = String(sectionType);
      }

      if (title !== undefined) {
        data.title = title || null;
      }

      if (subtitle !== undefined) {
        data.subtitle = subtitle || null;
      }

      if (description !== undefined) {
        data.description = description || null;
      }

      if (customData !== undefined) {
        data.customData = customData;
      }

      if (status !== undefined) {
        data.status = String(status);
      }

      if (sortOrder !== undefined) {
        data.sortOrder = Number(sortOrder) || 0;
      }

      const updated = await prisma.AmigoWebHomepageSection.update({
        where: {
          id: sectionId,
        },
        data,
      });

      return res.status(200).json({
        success: true,
        message: "Homepage section updated successfully",
        data: updated,
      });
    } catch (error) {
      console.error("Update homepage section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to update homepage section",
      });
    }
  },
);

/* =========================================================
   ADMIN - DELETE SECTION
   POST /api/mobileapp/homepage/sections/delete
========================================================= */

router.post(
  "/web-homepage/sections/delete",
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

      const existing = await prisma.AmigoWebHomepageSection.findUnique({
        where: {
          id,
        },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Homepage section not found",
        });
      }

      await prisma.AmigoWebHomepageSection.delete({
        where: {
          id,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Homepage section deleted successfully",
      });
    } catch (error) {
      console.error("Delete homepage section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to delete homepage section",
      });
    }
  },
);

/* =========================================================
   ADMIN - TOGGLE SECTION
   POST /api/mobileapp/homepage/sections/toggle
========================================================= */

router.post(
  "/web-homepage/sections/toggle",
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

      const existing = await prisma.AmigoWebHomepageSection.findUnique({
        where: {
          id,
        },
      });

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Homepage section not found",
        });
      }

      const newStatus = existing.status === "1" ? "0" : "1";

      const updated = await prisma.AmigoWebHomepageSection.update({
        where: {
          id,
        },
        data: {
          status: newStatus,
        },
      });

      return res.status(200).json({
        success: true,
        message: "Homepage section status updated",
        data: updated,
      });
    } catch (error) {
      console.error("Toggle homepage section error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to toggle homepage section",
      });
    }
  },
);

/* =========================================================
   PUBLIC MOBILE HOMEPAGE
   POST /api/mobileapp/app-home-page
========================================================= */

/* ============================================================
 * SECTION ANIMATION (module level)
 * ============================================================ */

const ANIMATION_DEFAULTS = {
  type: "none",
  duration: 0.6,
  delay: 0,
  once: true,
  amount: 0.2,
  easing: "easeOut",
};

const ALLOWED_EASINGS = new Set([
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
  "circOut",
  "backOut",
  "anticipate",
  "spring",
]);

const NEUTRAL_STATE = {
  opacity: 1,
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  blur: 0,
};

const hiddenState = (patch = {}) => ({
  ...NEUTRAL_STATE,
  opacity: 0,
  ...patch,
});

// Fallback motion for presets (used when older saved data has no hidden/visible)
const PRESET_VARIANTS = {
  none: { hidden: NEUTRAL_STATE, visible: NEUTRAL_STATE },
  custom: { hidden: hiddenState({ y: 30 }), visible: NEUTRAL_STATE },

  fade: { hidden: hiddenState(), visible: NEUTRAL_STATE },
  "fade-up": { hidden: hiddenState({ y: 50 }), visible: NEUTRAL_STATE },
  "fade-down": { hidden: hiddenState({ y: -50 }), visible: NEUTRAL_STATE },
  "fade-left": { hidden: hiddenState({ x: 50 }), visible: NEUTRAL_STATE },
  "fade-right": { hidden: hiddenState({ x: -50 }), visible: NEUTRAL_STATE },

  scale: { hidden: hiddenState({ scale: 0.85 }), visible: NEUTRAL_STATE },
  zoom: { hidden: hiddenState({ scale: 0.85 }), visible: NEUTRAL_STATE },

  "slide-up": { hidden: hiddenState({ y: 50 }), visible: NEUTRAL_STATE },
  "slide-down": { hidden: hiddenState({ y: -50 }), visible: NEUTRAL_STATE },
  "slide-left": { hidden: hiddenState({ x: 50 }), visible: NEUTRAL_STATE },
  "slide-right": { hidden: hiddenState({ x: -50 }), visible: NEUTRAL_STATE },
};

const ALLOWED_ANIMATIONS = new Set(Object.keys(PRESET_VARIANTS));

const MOTION_LIMITS = {
  opacity: [0, 1],
  x: [-500, 500],
  y: [-500, 500],
  scale: [0, 3],
  rotate: [-360, 360],
  blur: [0, 30],
};

function toNumber(value, fallback, min = -Infinity, max = Infinity) {
  if (value === "" || value === null || value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizeMotionState(state, base) {
  const source = isPlainObject(state) ? state : {};
  const result = {};

  for (const key of Object.keys(MOTION_LIMITS)) {
    const [min, max] = MOTION_LIMITS[key];
    result[key] = toNumber(
      source[key],
      base[key] ?? NEUTRAL_STATE[key],
      min,
      max,
    );
  }

  return result;
}

function parseCustomData(value) {
  if (isPlainObject(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return isPlainObject(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  return {};
}

function getSectionAnimation(section) {
  const customData = parseCustomData(section?.customData);
  const saved = customData?.animation;

  const noMotion = {
    ...ANIMATION_DEFAULTS,
    hidden: { ...NEUTRAL_STATE },
    visible: { ...NEUTRAL_STATE },
  };

  if (!isPlainObject(saved)) return noMotion;

  const type = ALLOWED_ANIMATIONS.has(saved.type) ? saved.type : "none";
  if (type === "none") return noMotion;

  const preset = PRESET_VARIANTS[type];

  return {
    type,
    duration: toNumber(saved.duration, ANIMATION_DEFAULTS.duration, 0, 10),
    delay: toNumber(saved.delay, ANIMATION_DEFAULTS.delay, 0, 10),
    once:
      typeof saved.once === "boolean" ? saved.once : ANIMATION_DEFAULTS.once,
    amount: toNumber(saved.amount, ANIMATION_DEFAULTS.amount, 0, 1),
    easing: ALLOWED_EASINGS.has(saved.easing)
      ? saved.easing
      : ANIMATION_DEFAULTS.easing,

    // Saved values win (covers custom and tweaked presets).
    // The preset is only the fallback for older records.
    hidden: normalizeMotionState(saved.hidden, preset.hidden),
    visible: normalizeMotionState(saved.visible, preset.visible),
  };
}

/* ============================================================
 * WEB HOME PAGE
 * ============================================================ */

router.post("/web-home-page", async (req, res) => {
  try {
    const { id = null, language = "en" } = req.body || {};

    /* ============================================================
     * HELPERS
     * ============================================================ */

    function parseJson(value, fallback = {}) {
      if (value === null || value === undefined) {
        return fallback;
      }

      if (typeof value === "object") {
        return value;
      }

      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch {
          return fallback;
        }
      }

      return fallback;
    }

    /**
     * Normalize CMS section name.
     * Example: rates_1787048546134 -> rates
     */
    function cleanSectionName(section) {
      const raw = String(section?.sectionType || section?.sectionKey || "")
        .trim()
        .toLowerCase();

      const withoutTimestamp = raw.replace(/_\d+$/, "");

      const SECTION_ALIASES = {
        price_drop_data: "price_drop_data",

        rates: "rates",
        metal_rate_section: "rates",
        gold_price_data: "rates",

        banner: "banner",
        banners: "banner",

        slider: "slider",

        icon_data: "icon_data",
        quick_action_icons: "icon_data",

        quickpay: "quickpay",
        quick_pay: "quickpay",

        user_card_slider_data: "user_card_slider_data",

        plans: "plans",

        chit_card_banner: "chit_card_banner",

        products: "products",

        categories_data: "categories_data",
        categories: "categories_data",

        gift_card: "gift_card",

        discover: "discover",

        company_info: "company_info",

        locate_us: "locate_us",

        user_reviews: "user_reviews",

        contact_data: "contact_data",
        contact_us: "contact_data",

        social_connect_data: "social_connect_data",
        social_connect: "social_connect_data",
        social_links: "social_connect_data",

        cartquantity: "cartquantity",

        gallery: "gallery",
      };

      return (
        SECTION_ALIASES[withoutTimestamp] ||
        SECTION_ALIASES[raw] ||
        withoutTimestamp
      );
    }

    function getSectionBg(customData) {
      const parsed = parseJson(customData, {});

      return (
        parsed?.bg || {
          type: "color",
          value: "#ffffff",
        }
      );
    }

    function getSectionData(customData) {
      const parsed = parseJson(customData, {});

      if (
        parsed &&
        typeof parsed === "object" &&
        parsed.data &&
        typeof parsed.data === "object" &&
        !Array.isArray(parsed.data)
      ) {
        return parsed.data;
      }

      return {};
    }

    function getSectionItems(customData) {
      const parsed = parseJson(customData, {});

      if (Array.isArray(parsed)) {
        return parsed;
      }

      if (Array.isArray(parsed?.items)) {
        return parsed.items;
      }

      if (Array.isArray(parsed?.data?.items)) {
        return parsed.data.items;
      }

      return [];
    }

    /**
     * Every homepage section gets its own DB primary ID.
     *
     * id          = AmigoWebHomepageSection primary key
     * section     = normalized component type
     * sectionKey  = original CMS section key
     * sectionType = original CMS section type
     */
    function getSectionMeta(section, sectionName) {
      return {
        id: String(section?.id ?? ""),
        section: sectionName,
        sectionKey: section?.sectionKey || "",
        sectionType: section?.sectionType || "",
        title: section?.title ?? "",
        subtitle: section?.subtitle ?? "",
        description: section?.description ?? "",
      };
    }

    /**
     * Safely get nested custom data.
     */
    function getCustomDataObject(section) {
      return parseJson(section?.customData, {});
    }

    /* ============================================================
     * FETCH HOMEPAGE DATA
     * ============================================================ */

    const [
      sections,
      banners,
      digiGoldRates,
      plans,
      chitPlans,
      giftCards,
      bonusSettings,
      contestSettings,
      popupNotifications,
      applicationLinks,
      mobileContent,
      navigation,
      galleries,
      reviews,
    ] = await Promise.all([
      /* Homepage sections */
      prisma.AmigoWebHomepageSection.findMany({
        where: {
          status: "1",
        },
        orderBy: [
          {
            sortOrder: "asc",
          },
          {
            id: "asc",
          },
        ],
      }),

      /* Banners */
      prisma.amigoHomeSlider.findMany({
        where: {
          status: "1",
        },
        orderBy: {
          id: "desc",
        },
      }),

      /* DigiGold rates */
      getDigiGoldRates(),

      /* Plans */
      prisma.plan.findMany({
        where: {
          status: {
            in: ["published", "active", "1"],
          },
        },
        orderBy: {
          id: "desc",
        },
        take: 20,
      }),

      /* Chit plans */
      prisma.amigoChitPlan.findMany({
        where: {
          status: {
            in: [1, 2],
          },
        },
        orderBy: {
          id: "desc",
        },
        take: 20,
      }),

      /* Gift cards */
      prisma.amigoGiftCardSettings.findMany({
        orderBy: {
          id: "desc",
        },
        take: 20,
      }),

      /* Bonus settings */
      prisma.amigoBonusSettings.findMany({
        orderBy: {
          id: "desc",
        },
        take: 1,
      }),

      /* Contest settings */
      prisma.amigoContestSettings.findMany({
        where: {
          status: "1",
        },
        orderBy: {
          id: "desc",
        },
        take: 1,
      }),

      /* Popup */
      prisma.amigoPopupNotifications.findMany({
        orderBy: {
          id: "desc",
        },
        take: 1,
      }),

      /* Application links */
      prisma.amigoApplicationLinks.findMany({
        orderBy: {
          id: "desc",
        },
        take: 1,
      }),

      /* Mobile content */
      prisma.amigoMobileContentNew.findMany({
        orderBy: {
          id: "desc",
        },
        take: 1,
      }),

      /* Navigation */
      prisma.amigoNavigation.findMany({
        orderBy: {
          id: "asc",
        },
      }),

      /* Gallery */
      getGalleryList(),
    ]);

    /* ============================================================
     * DIGIGOLD BOARD RATES
     * ============================================================ */

    const manualRates = digiGoldRates?.rates?.manual || {};

    const goldRate = manualRates.boardRateGold ?? 0;

    const silverRate = manualRates.boardRateSilver ?? 0;

    /* ============================================================
     * SERIALIZE PLANS
     * ============================================================ */

    const serializedPlans = plans.map((plan) => ({
      id: String(plan.id),

      plan_name: plan.planName,
      plan_type: plan.planType,

      sub_interval: plan.subInterval,
      subscription_period: plan.subscriptionPeriod,

      currency: plan.currency,

      plan_amount_from: plan.planAmountFrom,
      plan_amount_to: plan.planAmountTo,

      plan_silver_amount_from: plan.planSilverAmountFrom,
      plan_silver_amount_to: plan.planSilverAmountTo,

      quick_amount: plan.quickAmount,

      plan_gold_from: plan.planGoldFrom,
      plan_gold_to: plan.planGoldTo,

      plan_silver_from: plan.planSilverFrom,
      plan_silver_to: plan.planSilverTo,

      quick_gold: plan.quickGold,
      quick_silver: plan.quickSilver,

      status: plan.status,

      created: plan.created,
      modified: plan.modified,

      payment_plan_id: plan.paymentPlanId,

      subscription_plan: plan.subscriptionPlan,

      popular: plan.popular,

      metal_type: plan.metalType,

      image: plan.image || "",
    }));

    /* ============================================================
     * SERIALIZE CHIT PLANS
     * ============================================================ */

    const serializedChitPlans = chitPlans.map((plan) => ({
      id: String(plan.id),

      key: plan.key || plan.planType || plan.name || "",

      value: plan.value || plan.planName || plan.name || "",
    }));

    /* ============================================================
     * BUILD HOMEPAGE SECTIONS
     * ============================================================ */

    const homeSections = await Promise.all(
      sections.map(async (section) => {
        const sectionName = cleanSectionName(section);

        const parsedCustomData = getCustomDataObject(section);

        const sectionData = getSectionData(parsedCustomData);

        const sectionItems = getSectionItems(parsedCustomData);

        const bg = getSectionBg(parsedCustomData);

        /*
         * Reference resolution.
         * Keep this because other sections may use CMS references.
         */
        const reference = await resolveSectionReference(section.customData);

        /* ========================================================
         * PRICE DROP
         * ======================================================== */

        if (sectionName === "price_drop_data") {
          return {
            ...getSectionMeta(section, "price_drop_data"),

            bg,

            price_drop_data: {
              image: sectionData.image || parsedCustomData.image || "",

              title:
                sectionData.title ||
                parsedCustomData.title ||
                section.title ||
                "",

              subtitle:
                sectionData.subtitle ||
                parsedCustomData.subtitle ||
                section.subtitle ||
                "",

              is_show: sectionData.is_show ?? parsedCustomData.is_show ?? 1,
            },
          };
        }


        /* ========================================================
         * RATES
         * ======================================================== */

        if (sectionName === "rates") {
          return {
            ...getSectionMeta(section, "rates"),

            bg,

            // CMS Gold and Silver coin images
            gold_image:
              sectionData?.gold_image ??
              parsedCustomData?.gold_image ??
              "",

            silver_image:
              sectionData?.silver_image ??
              parsedCustomData?.silver_image ??
              "",

            rates: {
              gold_rate: {
                "22_gold_rate": {
                  price: String(goldRate ?? 0),
                },

                "24_gold_rate": {
                  price: String(
                    sectionData?.gold_rate?.["24_gold_rate"]?.price ??
                    goldRate ??
                    0
                  ),
                },
              },

              silver_rate: {
                silver_rate: String(silverRate ?? 0),
              },
            },
          };
        }


        /* ========================================================
         * SLIDER / BANNER
         * ======================================================== */

        if (sectionName === "slider" || sectionName === "banner") {
          const selectedBanners = Array.isArray(parsedCustomData?.items)
            ? parsedCustomData.items
            : Array.isArray(parsedCustomData?.data)
              ? parsedCustomData.data
              : Array.isArray(parsedCustomData)
                ? parsedCustomData
                : [];

          /*
           * If CMS has selected banner IDs:
           * [{ bannerId: 1, sortOrder: 0 }, { bannerId: 2, sortOrder: 1 }]
           * Rehydrate them from amigoHomeSlider.
           */
          const sliderItems = selectedBanners
            .map((selected) => {
              const bannerId =
                selected?.bannerId ?? selected?.id ?? selected?._id;

              if (!bannerId) {
                return null;
              }

              const banner = banners.find(
                (item) => String(item.id) === String(bannerId),
              );

              if (!banner) {
                return null;
              }

              return {
                /* Primary ID of actual banner */
                id: String(banner.id),

                /* Backward compatibility */
                bannerId: String(banner.id),

                image: getWebBannerImageUrl(banner.image) || "",

                mobileImage: getWebBannerImageUrl(banner.imageMob) || "",

                link: banner.link || "",

                navigation: banner.navigation || "",

                title: banner.title || "",

                content: banner.content || banner.description || "",

                button_value:
                  banner.buttonValue ||
                  banner.button_value ||
                  banner.buttonText ||
                  banner.button_text ||
                  banner.link ||
                  "",

                sortOrder: selected?.sortOrder ?? 0,
              };
            })
            .filter(Boolean)
            .sort(
              (a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0),
            );

          return {
            ...getSectionMeta(section, sectionName),

            bg,

            [sectionName]: sliderItems,
          };
        }

        /* ========================================================
         * ICON DATA
         * ======================================================== */

        if (sectionName === "icon_data") {
          return {
            ...getSectionMeta(section, "icon_data"),

            bg,

            icon_data: sectionItems.map((item, index) => ({
              id: String(item?.id ?? item?._id ?? item?.key ?? index),

              key: item.key || "",

              title: item.title || "",

              image: item.image || "",
            })),
          };
        }

        /* ========================================================
         * QUICK PAY
         * ======================================================== */

        if (sectionName === "quickpay") {
          const selectedPlanId = String(
            parsedCustomData?.data?.plans?.id ??
            parsedCustomData?.plans?.id ??
            "",
          );

          const quickPay = plans.find(
            (plan) => String(plan.id) === selectedPlanId,
          );

          let quickpay = null;

          if (quickPay) {
            quickpay = {
              id: String(quickPay.id),

              plan_name: quickPay.planName,

              plan_type: quickPay.planType,

              sub_interval: quickPay.subInterval,

              subscription_period: quickPay.subscriptionPeriodValue,

              currency: quickPay.currency,

              plan_amount_from: quickPay.amountFrom,

              plan_amount_to: quickPay.amountTo,

              plan_silver_amount_from: quickPay.planSilverAmountFrom,

              plan_silver_amount_to: quickPay.planSilverAmountTo,

              quick_amount: quickPay.quickAmounts,

              plan_gold_from: quickPay.planGoldFrom,

              plan_gold_to: quickPay.planGoldTo,

              plan_silver_from: quickPay.planSilverFrom,

              plan_silver_to: quickPay.planSilverTo,

              quick_gold: quickPay.quickGold,

              quick_silver: quickPay.quickSilver,

              status: quickPay.status,

              created: quickPay.createdAt,

              modified: quickPay.modifiedAt,

              payment_plan_id: quickPay.paymentPlanId,

              subscription_plan: quickPay.subscriptionPlan,

              popular: quickPay.popular,

              metal_type: quickPay.metalType,

              image: quickPay.image || "",

              badge_text: quickPay.badgeText || quickPay.badge_text || "",
            };
          }

          return {
            ...getSectionMeta(section, "quickpay"),

            bg,

            quickpay,
          };
        }

        /* ========================================================
         * USER CARD SLIDER
         * ======================================================== */

        if (sectionName === "user_card_slider_data") {
          const userCardSliderData = await getUserCardSliderData(
            bg,
            section.title ?? "",
            section.subtitle ?? "",
            section.description ?? "",
          );

          return {
            ...getSectionMeta(section, "user_card_slider_data"),

            bg,

            user_card_slider_data: userCardSliderData,
          };
        }

        /* ========================================================
         * PLANS
         * ======================================================== */

        if (sectionName === "plans") {
          const topData =
            parsedCustomData?.topData &&
              typeof parsedCustomData.topData === "object"
              ? parsedCustomData.topData
              : {};

          return {
            ...getSectionMeta(section, "plans"),

            bg,

            digi_sec_top_head:
              topData.digi_sec_top_head ??
              parsedCustomData.digi_sec_top_head ??
              "",

            digi_sec_top_content:
              topData.digi_sec_top_content ??
              parsedCustomData.digi_sec_top_content ??
              "",

            digi_sec_btm_head:
              topData.digi_sec_btm_head ??
              parsedCustomData.digi_sec_btm_head ??
              "",

            digi_sec_btm_content:
              topData.digi_sec_btm_content ??
              parsedCustomData.digi_sec_btm_content ??
              "",

            plans: serializedPlans,

            chit_plans: serializedChitPlans,

            chit_count: parsedCustomData.chit_count ?? 0,
          };
        }

        /* ========================================================
         * CHIT CARD BANNER (REHYDRATED)
         * Builder saves picker lists under `items`.
         * ======================================================== */

        if (sectionName === "chit_card_banner") {
          const hydratedBanners = sectionItems.map((promo) => ({
            id: String(promo.planId ?? ""),
            title: promo.displayTitle || "",
            content: promo.promoContent || "",
            bg_color: promo.bgColor || "#ffffff",
            text_color: promo.textColor || "#000000",
            image: promo.bannerImage || promo.image || "",
            navigation: "chit_plan_details",
          }));

          return {
            ...getSectionMeta(section, "chit_card_banner"),

            bg,

            chit_card_banner: hydratedBanners,
          };
        }

        /* ========================================================
         * PRODUCTS
         * ======================================================== */

        if (sectionName === "products" || section.sectionKey === "products") {
          const items = Array.isArray(parsedCustomData?.items)
            ? parsedCustomData.items
            : [];

          const productItems = [];

          for (const item of items) {
            const reference = item?.reference;

            if (!reference) {
              continue;
            }

            const productId =
              reference?.refDetail?.productName?._id ||
              reference?.refDetail?._id ||
              reference?.refId;

            if (!productId) {
              continue;
            }

            if (reference?.refType !== "product") {
              continue;
            }

            const product = await getProductByIdFromICSPro(productId);

            if (!product) {
              continue;
            }

            const finalProductId = product?._id || productId;

            productItems.push({
              /* Primary product ID */
              id: String(finalProductId),

              /* Backward compatibility */
              product_id: String(finalProductId),

              is_wishlisted: "",

              sku: product?.productCode || "",

              product_name:
                typeof product?.productName === "string"
                  ? product.productName
                  : product?.productName?.productName || "",

              sale_price: product?.salePrice || "",

              reg_price: product?.regularPrice || product?.regPrice || "",

              weight: product?.weight || "",

              pro_img:
                product?.imageUrl || product?._image || product?.Image || "",

              cat_name:
                product?.category?.categoryName || product?.categoryName || "",
            });
          }

          return {
            ...getSectionMeta(section, "products"),

            bg,

            products: productItems,
          };
        }

        /* ========================================================
         * CATEGORIES
         * ======================================================== */

        if (sectionName === "categories_data") {
          return {
            ...getSectionMeta(section, "categories_data"),

            bg,

            items: sectionItems.map((item, index) => ({
              id: String(item?.id ?? item?._id ?? item?.key ?? index),

              key: item.key || "",

              name: item.name || "",

              image: item.image || "",

              description: item.description || "",
            })),
          };
        }

        /* ========================================================
         * GIFT CARD
         * ======================================================== */

        if (sectionName === "gift_card") {
          return {
            ...getSectionMeta(section, "gift_card"),

            bg,

            gift_card: {
              image: sectionData.image || parsedCustomData.image || "",
            },
          };
        }

        /* ========================================================
         * DISCOVER
         * ======================================================== */

        if (sectionName === "discover") {
          return {
            ...getSectionMeta(section, "discover"),

            bg,

            discover: sectionItems.map((item, index) => ({
              id: String(item?.id ?? item?._id ?? index),

              title: item.title || "",

              content: item.content || "",

              image: item.image || "",
            })),
          };
        }

        /* ========================================================
         * COMPANY INFO
         * ======================================================== */

        if (sectionName === "company_info") {
          return {
            ...getSectionMeta(section, "company_info"),

            bg,

            company_info: {
              title: sectionData.title ?? section.title ?? "",

              content: sectionData.content ?? section.description ?? "",

              image: sectionData.image ?? "",
            },
          };
        }

        /* ========================================================
         * LOCATE US
         * ======================================================== */

        if (sectionName === "locate_us") {
          return {
            ...getSectionMeta(section, "locate_us"),

            bg,

            locate_us: {
              title: sectionData.title ?? section.title ?? "",

              subtitle: sectionData.subtitle ?? section.subtitle ?? "",

              content: sectionData.content ?? section.description ?? "",

              image: sectionData.image ?? "",
            },
          };
        }

        /* ========================================================
         * USER REVIEWS
         * ======================================================== */

        if (sectionName === "user_reviews") {
          const highRatedReviews = await prisma.Review.findMany({
            where: {
              status: true, // Only published reviews
              rating: {
                gt: 3, // Greater than 3
              },
            },
            orderBy: {
              created_at: "desc", // Newest first
            },
            take: 10, // Limit for performance
          });

          return {
            ...getSectionMeta(section, "user_reviews"),

            title:
              section.title || parsedCustomData?.data?.title || "User Reviews",

            bg,

            user_reviews: highRatedReviews.map((r) => ({
              id: r.id,
              user_name: r.user_name,
              rating: r.rating,
              feedback: r.review_content,
              image: r.image || r.user_image_url || "",
            })),
          };
        }

        /* ========================================================
         * CONTACT DATA
         * ======================================================== */

        if (sectionName === "contact_data") {
          return {
            ...getSectionMeta(section, "contact_data"),

            bg,

            contact_data: {
              title: sectionData.title ?? section.title ?? "",

              subtitle: sectionData.subtitle ?? section.subtitle ?? "",

              image: sectionData.image ?? "",

              items: Array.isArray(sectionData.items)
                ? sectionData.items
                : sectionItems,
            },
          };
        }

        /* ========================================================
         * SOCIAL CONNECT DATA
         * ======================================================== */

        if (sectionName === "social_connect_data") {
          const socialData = Array.isArray(sectionItems) ? sectionItems : [];

          return {
            ...getSectionMeta(section, "social_connect_data"),

            bg,

            social_connect_data: socialData.map((item, index) => ({
              id: String(item?.id ?? item?._id ?? item?.key ?? index),

              key: item.key || "",

              link: item.link || "",

              image: item.image || "",
            })),
          };
        }

        /* ========================================================
         * CART QUANTITY
         * ======================================================== */

        if (sectionName === "cartquantity") {
          return {
            ...getSectionMeta(section, "cartquantity"),

            bg,

            count: sectionData.count ?? parsedCustomData.count ?? "0",
          };
        }

        /* ========================================================
         * GALLERY (REHYDRATED & ORDERED)
         * ======================================================== */

        if (sectionName === "gallery") {
          const selectedRefs = Array.isArray(parsedCustomData?.items)
            ? parsedCustomData.items
            : [];

          const orderedGallery = selectedRefs
            .map((ref) => {
              const dbItem = galleries.find(
                (g) => String(g.id) === String(ref.id),
              );

              if (!dbItem) return null;

              return {
                id: dbItem.id,
                key: dbItem.file_name || dbItem.title || dbItem.name || "",
                type: dbItem.type || "",
                url:
                  dbItem.file_url ||
                  dbItem.url ||
                  dbItem.file_path ||
                  dbItem.image ||
                  dbItem.youtube_url ||
                  "",
              };
            })
            .filter(Boolean);

          return {
            ...getSectionMeta(section, "gallery"),

            bg,

            gallery: orderedGallery,
          };
        }

        /* ========================================================
         * UNIFIED GRID (categories / product groups)
         * Builder saves picker lists under `items`.
         * ======================================================== */

        if (sectionName === "unified_grid") {
          return {
            ...getSectionMeta(section, "categories_data"),

            bg,

            items: sectionItems.map((item) => ({
              id: item._id,
              type: item._type, // 'product_category' or 'product_group'
              title: item.displayTitle,
              image: item.displayImage,
              button_value: item.buttonValue || item.buttonText || "Explore",
              explore: item.buttonValue || item.buttonText || "Explore",
              // For mobile navigation
              navigation_target:
                item._type === "product_category"
                  ? "category_details"
                  : "group_details",
            })),
          };
        }

        /* ========================================================
         * FALLBACK
         *
         * Every unknown section STILL receives:
         * id, section, sectionKey, sectionType
         * ======================================================== */

        return {
          ...getSectionMeta(section, sectionName),

          bg,

          [sectionName]: sectionItems.length > 0 ? sectionItems : sectionData,
        };
      }),
    );

    /* ============================================================
     * FINAL RESPONSE
     * ============================================================ */

    return res.status(200).json({
      success: true,

      text: "Success",

      message: "Home fetched successfully",

      data: {
        id: id ? String(id) : null,

        language,

        home_sections: homeSections.map((homeSection, index) => ({
          ...homeSection,

          // Animation settings saved in the section's customData.
          animation: getSectionAnimation(sections[index]),
        })),
      },

      maintenance: false,
    });
  } catch (error) {
    console.error("Web homepage error:", error);

    return res.status(500).json({
      success: false,

      text: "Error",

      message: "Failed to load web homepage",

      error: process.env.NODE_ENV === "development" ? error.message : undefined,

      maintenance: false,
    });
  }
});

//---------------------------------------------------------------------------------------------
// footer api starts
//---------------------------------------------------------------------------------------------

const DEFAULT_FOOTER_ITEMS = [
  { menuKey: "home", label: "Home", iconName: "home", navigation: "/home" },
  {
    menuKey: "digigold_silver",
    label: "DigiGold/Silver",
    iconName: "coins",
    navigation: "/digigold-silver",
  },
  {
    menuKey: "my_orders",
    label: "My Orders",
    iconName: "box",
    navigation: "/my-orders",
  },
  {
    menuKey: "my_account",
    label: "My Account",
    iconName: "user",
    navigation: "/my-account",
  },
];

// ============================================================
// FOOTER MENU - SEED DEFAULTS
// Only inserts if the table is currently empty.
// Edit DEFAULT_FOOTER_ITEMS above to match what you actually want.
// ============================================================

router.post(
  "/web-footer-menu/seed-defaults",
  requireAdminAuth,
  async (req, res) => {
    try {
      const count = await prisma.amigoWebFooterMenu.count();

      if (count > 0) {
        return res.status(400).json({
          success: false,
          message: "Footer menu already has items",
        });
      }

      await prisma.amigoWebFooterMenu.createMany({
        data: DEFAULT_FOOTER_ITEMS.map((item, index) => ({
          menuKey: item.menuKey,
          label: item.label,
          iconName: item.iconName,
          navigation: item.navigation,
          status: "1",
          sortOrder: index,
        })),
      });

      const items = await prisma.amigoWebFooterMenu.findMany({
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
  },
);

const footerIconUpload = uploadFile("footer_menu_icons", "image");

function getFooterMenuIconUrl(filename) {
  if (!filename) return null;
  if (filename.startsWith("http")) return filename;
  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";
  return `${baseUrl}/api/uploads/footer_menu_icons/${filename}`;
}

function withIconUrl(item) {
  return { ...item, iconImage: getFooterMenuIconUrl(item.iconImage) };
}

// ---- helpers -------------------------------------------------
async function groupFooterMenu() {
  const [sections, items] = await Promise.all([
    prisma.amigoWebFooterMenuSection.findMany({
      orderBy: { sortOrder: "asc" },
    }),
    prisma.amigoWebFooterMenu.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  const bySection = new Map(sections.map((s) => [s.id, { ...s, items: [] }]));
  const unassigned = [];

  for (const rawItem of items) {
    const item = withIconUrl(rawItem);
    if (item.sectionId && bySection.has(item.sectionId)) {
      bySection.get(item.sectionId).items.push(item);
    } else {
      unassigned.push(item);
    }
  }

  return { sections: Array.from(bySection.values()), unassigned };
}

// ============================================================
// LIST (grouped by section)
// ============================================================
router.post("/web-footer-menu/list", requireAdminAuth, async (req, res) => {
  try {
    const data = await groupFooterMenu();
    return res.status(200).json({
      success: true,
      message: "Footer menu fetched successfully",
      data,
    });
  } catch (error) {
    console.error("List footer menu error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch footer menu" });
  }
});

router.post("/web-footer-menu-lst/list", async (req, res) => {
  try {
    const data = await groupFooterMenu();
    return res.status(200).json({
      success: true,
      message: "Footer menu fetched successfully",
      data,
    });
  } catch (error) {
    console.error("List footer menu error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch footer menu" });
  }
});
// ============================================================
// SECTIONS — create / update / delete / reorder
// ============================================================
router.post(
  "/web-footer-menu/sections/create",
  requireAdminAuth,
  async (req, res) => {
    try {
      const title = req.body?.title?.trim();
      if (!title) {
        return res
          .status(400)
          .json({ success: false, message: "Section title is required" });
      }

      const last = await prisma.amigoWebFooterMenuSection.findFirst({
        orderBy: { sortOrder: "desc" },
      });
      const sortOrder = last ? last.sortOrder + 1 : 0;

      const section = await prisma.amigoWebFooterMenuSection.create({
        data: { title, sortOrder },
      });

      return res.json({
        success: true,
        message: "Section created successfully",
        data: { ...section, items: [] },
      });
    } catch (error) {
      console.error("Create footer menu section error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to create section" });
    }
  },
);

router.post(
  "/web-footer-menu/sections/update",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      const title = req.body?.title?.trim();

      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });
      if (!title)
        return res
          .status(400)
          .json({ success: false, message: "Section title is required" });

      const section = await prisma.amigoWebFooterMenuSection.update({
        where: { id },
        data: { title },
      });
      return res.json({
        success: true,
        message: "Section updated successfully",
        data: section,
      });
    } catch (error) {
      console.error("Update footer menu section error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to update section" });
    }
  },
);

router.post(
  "/web-footer-menu/sections/delete",
  requireAdminAuth,
  async (req, res) => {
    try {
      const id = Number(req.body?.id);
      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Section id is required" });

      // onDelete: SetNull on the relation means items automatically fall back to Unassigned.
      await prisma.amigoWebFooterMenuSection.delete({ where: { id } });

      return res.json({
        success: true,
        message: "Section deleted successfully",
      });
    } catch (error) {
      console.error("Delete footer menu section error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to delete section" });
    }
  },
);

router.post(
  "/web-footer-menu/sections/reorder",
  requireAdminAuth,
  async (req, res) => {
    try {
      const items = req.body?.items;
      if (!Array.isArray(items) || items.length === 0) {
        return res
          .status(400)
          .json({ success: false, message: "Section order is required" });
      }

      await prisma.$transaction(
        items.map((s, index) =>
          prisma.amigoWebFooterMenuSection.update({
            where: { id: Number(s.id) },
            data: { sortOrder: index },
          }),
        ),
      );

      const data = await groupFooterMenu();
      return res.json({ success: true, message: "Section order saved", data });
    } catch (error) {
      console.error("Reorder footer menu sections error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to reorder sections" });
    }
  },
);

// ============================================================
// ITEMS — create  (multipart: fields + optional "icon" file)
// ============================================================
router.post(
  "/web-footer-menu/create",
  requireAdminAuth,
  footerIconUpload.single("icon"),
  async (req, res) => {
    try {
      const { menuKey, iconName, label, navigation, status, sectionId } =
        req.body;

      if (!menuKey?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Menu key is required" });
      if (!label?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Label is required" });

      const existing = await prisma.amigoWebFooterMenu.findUnique({
        where: { menuKey: menuKey.trim() },
      });
      if (existing)
        return res
          .status(409)
          .json({ success: false, message: "Menu key already exists" });

      const resolvedSectionId = sectionId ? Number(sectionId) : null;

      const last = await prisma.amigoWebFooterMenu.findFirst({
        where: { sectionId: resolvedSectionId },
        orderBy: { sortOrder: "desc" },
      });
      const sortOrder = last ? last.sortOrder + 1 : 0;

      const menu = await prisma.amigoWebFooterMenu.create({
        data: {
          menuKey: menuKey.trim(),
          iconName: iconName?.trim() || "",
          iconImage: req.file ? req.file.filename : null, // bare filename only
          label: label.trim(),
          navigation: navigation?.trim() || "",
          status: status === "0" ? "0" : "1",
          sortOrder,
          sectionId: resolvedSectionId,
        },
      });

      return res.json({
        success: true,
        message: "Footer menu created successfully",
        data: withIconUrl(menu),
      });
    } catch (error) {
      console.error("Create footer menu error:", error);
      return res
        .status(500)
        .json({ success: false, message: "Failed to create footer menu" });
    }
  },
);

// ============================================================
// ITEMS — update  (multipart: fields + optional new "icon" file)
// ============================================================
router.post(
  "/web-footer-menu/update",
  requireAdminAuth,
  footerIconUpload.single("icon"),
  async (req, res) => {
    try {
      const { id, menuKey, iconName, label, navigation, status, sectionId } =
        req.body;

      if (!id)
        return res
          .status(400)
          .json({ success: false, message: "Menu id is required" });
      if (!menuKey?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Menu key is required" });
      if (!iconName?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Icon name is required" });
      if (!label?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Label is required" });
      if (!navigation?.trim())
        return res
          .status(400)
          .json({ success: false, message: "Navigation is required" });

      const duplicate = await prisma.amigoWebFooterMenu.findFirst({
        where: { menuKey: menuKey.trim(), NOT: { id: Number(id) } },
      });
      if (duplicate)
        return res
          .status(409)
          .json({ success: false, message: "Menu key already exists" });

      // Only touch iconImage if a new file came in — otherwise keep whatever
      // filename is already saved, so editing other fields never wipes the icon.
      let iconImage;
      if (req.file) {
        iconImage = req.file.filename;
      } else {
        const existing = await prisma.amigoWebFooterMenu.findUnique({
          where: { id: Number(id) },
        });
        iconImage = existing?.iconImage || null;
      }

      const updated = await prisma.amigoWebFooterMenu.update({
        where: { id: Number(id) },
        data: {
          menuKey: menuKey.trim(),
          iconName: iconName.trim(),
          iconImage,
          label: label.trim(),
          navigation: navigation.trim(),
          status: status === "0" ? "0" : "1",
          sectionId: sectionId ? Number(sectionId) : null,
        },
      });

      return res.json({
        success: true,
        message: "Menu updated successfully",
        data: withIconUrl(updated),
      });
    } catch (error) {
      console.error("UPDATE FOOTER MENU ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to update footer menu",
        error: error.message,
      });
    }
  },
);

// ============================================================
// ITEMS — toggle status
// ============================================================
router.post("/web-footer-menu/toggle", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id)
      return res
        .status(400)
        .json({ success: false, message: "Footer menu id is required" });

    const existing = await prisma.amigoWebFooterMenu.findUnique({
      where: { id },
    });
    if (!existing)
      return res
        .status(404)
        .json({ success: false, message: "Footer menu not found" });

    const updated = await prisma.amigoWebFooterMenu.update({
      where: { id },
      data: { status: existing.status === "1" ? "0" : "1" },
    });

    return res.status(200).json({
      success: true,
      message: "Footer menu status updated",
      data: withIconUrl(updated),
    });
  } catch (error) {
    console.error("Toggle footer menu error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to toggle footer menu" });
  }
});

// ============================================================
// ITEMS — delete  (was missing — frontend called a function that didn't exist)
// ============================================================
router.post("/web-footer-menu/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);
    if (!id)
      return res
        .status(400)
        .json({ success: false, message: "Footer menu id is required" });

    await prisma.amigoWebFooterMenu.delete({ where: { id } });
    return res.json({
      success: true,
      message: "Footer menu deleted successfully",
    });
  } catch (error) {
    console.error("Delete footer menu error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete footer menu" });
  }
});

// ============================================================
// ITEMS — reorder (handles drag within a section AND across sections)
// body: { items: [{ id, sectionId }, ...] } in final visual order,
// grouped column-by-column (unassigned first, then each section).
// ============================================================
router.post("/web-footer-menu/reorder", requireAdminAuth, async (req, res) => {
  try {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "Footer menu items are required" });
    }

    const counters = {};
    const updates = items.map((item) => {
      const key = item.sectionId ?? "unassigned";
      counters[key] = (counters[key] ?? -1) + 1;
      return prisma.amigoWebFooterMenu.update({
        where: { id: Number(item.id) },
        data: {
          sectionId: item.sectionId ? Number(item.sectionId) : null,
          sortOrder: counters[key],
        },
      });
    });

    await prisma.$transaction(updates);

    const data = await groupFooterMenu();
    return res.status(200).json({
      success: true,
      message: "Footer menu arrangement updated",
      data,
    });
  } catch (error) {
    console.error("Reorder footer menu error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to reorder footer menu" });
  }
});

// ============================================================
// PUBLIC — grouped by section, active items only
// ============================================================
router.post("/web-footer-menu", async (req, res) => {
  try {
    const [sections, menus] = await Promise.all([
      prisma.amigoWebFooterMenuSection.findMany({
        orderBy: { sortOrder: "asc" },
      }),
      prisma.amigoWebFooterMenu.findMany({
        where: { status: "1" },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    const settings = await prisma.amigoFooterWidget.findFirst({
      orderBy: { id: "asc" },
    });

    const bySection = new Map(
      sections.map((s) => [s.id, { key: s.id, title: s.title, items: [] }]),
    );
    const unassigned = [];

    for (const menu of menus) {
      const row = {
        key: menu.menuKey,
        value: menu.label,
        navigation: menu.navigation,
      };
      if (menu.sectionId && bySection.has(menu.sectionId)) {
        bySection.get(menu.sectionId).items.push(row);
      } else {
        unassigned.push(row);
      }
    }

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data: { sections: Array.from(bySection.values()), unassigned },
      widget: settings,
    });
  } catch (error) {
    console.error("Fetch web footer menu error:", error);
    return res.status(500).json({
      text: "Error",
      message: "Failed to fetch footer menu",
      data: [],
    });
  }
});

//---------------------------------------------------------------------------------------------

// Header api starts

//---------------------------------------------------------------------------------------------

const DEFAULT_HEADER_ITEMS = [
  { menuKey: "home", label: "Home", iconName: "home", navigation: "/home" },
  {
    menuKey: "digigold_silver",
    label: "DigiGold/Silver",
    iconName: "coins",
    navigation: "/digigold-silver",
  },
];

// ============================================================
// FOOTER MENU - SEED DEFAULTS
// Only inserts if the table is currently empty.
// Edit DEFAULT_FOOTER_ITEMS above to match what you actually want.
// ============================================================

router.post(
  "/web-header-menu/seed-defaults",
  requireAdminAuth,
  async (req, res) => {
    try {
      const count = await prisma.amigoWebHeaderMenu.count();

      if (count > 0) {
        return res.status(400).json({
          success: false,
          message: "Footer menu already has items",
        });
      }

      await prisma.amigoWebHeaderMenu.createMany({
        data: DEFAULT_HEADER_ITEMS.map((item, index) => ({
          menuKey: item.menuKey,
          label: item.label,
          iconName: item.iconName,
          navigation: item.navigation,
          status: "1",
          sortOrder: index,
        })),
      });

      const items = await prisma.amigoWebHeaderMenu.findMany({
        orderBy: { sortOrder: "asc" },
      });

      return res.status(200).json({
        success: true,
        message: "Default header menu created",
        data: items,
      });
    } catch (error) {
      console.error("Seed header menu error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to seed header menu",
      });
    }
  },
);

// ============================================================
// header MENU - LIST  (new — needed by the admin frontend)
// ============================================================

router.post("/web-header-menu/list", requireAdminAuth, async (req, res) => {
  try {
    const items = await prisma.amigoWebHeaderMenu.findMany({
      orderBy: {
        sortOrder: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      message: "header menu fetched successfully",
      data: items,
    });
  } catch (error) {
    console.error("List header menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch header menu",
    });
  }
});

// ============================================================
// header MENU - TOGGLE
// ============================================================

router.post("/web-header-menu/toggle", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "header menu id is required",
      });
    }

    const existing = await prisma.amigoWebHeaderMenu.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "header menu not found",
      });
    }

    const newStatus = existing.status === "1" ? "0" : "1";

    const updated = await prisma.amigoWebHeaderMenu.update({
      where: { id },
      data: { status: newStatus },
    });

    return res.status(200).json({
      success: true,
      message: "header menu status updated",
      data: updated,
    });
  } catch (error) {
    console.error("Toggle header menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to toggle header menu",
    });
  }
});

// ============================================================
// header MENU - REORDER
// ============================================================

router.post("/web-header-menu/reorder", requireAdminAuth, async (req, res) => {
  try {
    const items = req.body?.items;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "header menu items are required",
      });
    }

    await prisma.$transaction(
      items.map((item, index) =>
        prisma.amigoWebHeaderMenu.update({
          where: { id: Number(item.id) },
          data: { sortOrder: index },
        }),
      ),
    );

    const updated = await prisma.amigoWebHeaderMenu.findMany({
      orderBy: { sortOrder: "asc" },
    });

    return res.status(200).json({
      success: true,
      message: "header menu arrangement updated",
      data: updated,
    });
  } catch (error) {
    console.error("Reorder header menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reorder header menu",
    });
  }
});

// ============================================================
// header MENU - UPDATE
// ============================================================

router.post("/web-header-menu/update", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "header menu id is required",
      });
    }

    const existing = await prisma.amigoWebHeaderMenu.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "header menu not found",
      });
    }

    const { iconName, label, navigation } = req.body;

    const updated = await prisma.amigoWebHeaderMenu.update({
      where: { id },
      data: {
        ...(iconName !== undefined && { iconName: String(iconName) }),
        ...(label !== undefined && { label: String(label) }),
        ...(navigation !== undefined && { navigation: String(navigation) }),
      },
    });

    return res.status(200).json({
      success: true,
      message: "header menu updated successfully",
      data: updated,
    });
  } catch (error) {
    console.error("Update header menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update header menu",
    });
  }
});

router.post("/web-header-menu/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Header menu ID is required",
      });
    }

    const existing = await prisma.amigoWebHeaderMenu.findUnique({
      where: { id },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Header menu not found",
      });
    }

    await prisma.amigoWebHeaderMenu.delete({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Header menu deleted successfully",
    });
  } catch (error) {
    console.error("Delete header menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete header menu",
    });
  }
});

// --------------------------------------------------
// CREATE SIDEBAR MENU
// --------------------------------------------------

router.post("/web-header-menu/create", requireAdminAuth, async (req, res) => {
  try {
    const { menuKey, iconName, label, navigation, status } = req.body;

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

    const existing = await prisma.amigoWebHeaderMenu.findUnique({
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

    const lastMenu = await prisma.amigoWebHeaderMenu.findFirst({
      orderBy: {
        sortOrder: "desc",
      },
    });

    const sortOrder = lastMenu ? Number(lastMenu.sortOrder) + 1 : 0;

    const menu = await prisma.amigoWebHeaderMenu.create({
      data: {
        menuKey: menuKey.trim(),
        iconName: iconName?.trim() || "",
        label: label.trim(),
        navigation: navigation?.trim() || null,
        status: status === "0" ? "0" : "1",
        sortOrder,
      },
    });

    return res.json({
      success: true,
      message: "header menu created successfully",
      data: menu,
    });
  } catch (error) {
    console.error("CREATE header MENU:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create header menu",
    });
  }
});

// Same shape for the footer, in case the app needs it too.
router.post("/web-header-menu", async (req, res) => {
  try {
    const menus = await prisma.amigoWebHeaderMenu.findMany({
      where: {
        status: "1",
      },
      orderBy: {
        sortOrder: "asc",
      },
    });

    const settings = await prisma.amigoAdminSetting.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    const data = menus.map((menu) => ({
      key: menu.menuKey,
      value: menu.label,
      navigation: menu.navigation,
    }));

    return res.status(200).json({
      text: "Success",
      message: "Fetched successfully",
      data,
      website_logo: getImageUrl(settings.websiteLogo),
      website_mobile_logo: getImageUrl(settings.websiteMobileLogo),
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
  "/web-sidebar-menu/seed-defaults",
  requireAdminAuth,
  async (req, res) => {
    try {
      const existingMenuCount = await prisma.amigoWebSidebarMenu.count();

      const existingSectionCount = await prisma.amigoWebSidebarSection.count();

      // Don't seed if either already contains data
      if (existingMenuCount > 0 || existingSectionCount > 0) {
        return res.status(400).json({
          success: false,
          message: "Sidebar menu already has items or sections",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const createdSections = [];

        for (
          let sectionIndex = 0;
          sectionIndex < DEFAULT_SIDEBAR_STRUCTURE.length;
          sectionIndex++
        ) {
          const sectionData = DEFAULT_SIDEBAR_STRUCTURE[sectionIndex];

          // =========================================================
          // 1. CREATE SECTION
          // =========================================================
          const section = await tx.amigoWebSidebarSection.create({
            data: {
              name: sectionData.title,

              // Required by your Prisma model
              iconName: "folder",
              iconImage: null,

              sortOrder: sectionIndex,
            },
          });

          // =========================================================
          // 2. CREATE MENU ITEMS INSIDE THAT SECTION
          // =========================================================
          const createdItems = [];

          for (
            let itemIndex = 0;
            itemIndex < sectionData.sub_menu.length;
            itemIndex++
          ) {
            const defaultItem = sectionData.sub_menu[itemIndex];

            const menuItem = await tx.amigoWebSidebarMenu.create({
              data: {
                menuKey: defaultItem.key,

                label: defaultItem.value,

                // Default icon
                iconName: defaultItem.key,

                // You can edit this later from the UI
                iconImage: null,

                // Default navigation
                navigation: `/${defaultItem.key}`,

                status: "1",

                sortOrder: itemIndex,

                // Connect menu item to the section
                sectionId: section.id,
              },
            });

            createdItems.push(menuItem);
          }

          // =========================================================
          // 3. RETURN SECTION + ITS ITEMS
          // =========================================================
          createdSections.push({
            ...section,
            items: createdItems,
          });
        }

        return createdSections;
      });

      return res.status(200).json({
        success: true,
        message: "Default sidebar menu loaded successfully",
        data: result,
      });
    } catch (error) {
      console.error("Seed sidebar defaults error:", error);

      return res.status(500).json({
        success: false,
        message: error.message || "Failed to load default sidebar menu",
      });
    }
  },
);
// router.post("/web-sidebar-menu", async (req, res) => {
//   try {
//     const sections = await prisma.amigoWebSidebarSection.findMany({
//       orderBy: {
//         sortOrder: "asc",
//       },
//     });

//     const items = await prisma.amigoWebSidebarMenu.findMany({
//       where: {
//         status: "1",
//       },
//       orderBy: {
//         sortOrder: "asc",
//       },
//     });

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

router.post("/web-sidebar-menu", async (req, res) => {
  try {
    const sections = await prisma.amigoWebSidebarSection.findMany({
      orderBy: {
        sortOrder: "asc",
      },
    });

    const items = await prisma.amigoWebSidebarMenu.findMany({
      orderBy: {
        sortOrder: "asc",
      },
    });

    const sectionMap = new Map();

    sections.forEach((section) => {
      sectionMap.set(section.id, {
        id: section.id,
        name: section.name,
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
});

router.post("/web-sidebar-menu/list", requireAdminAuth, async (req, res) => {
  try {
    const sections = await prisma.amigoWebSidebarSection.findMany({
      orderBy: {
        sortOrder: "asc",
      },
    });

    const items = await prisma.amigoWebSidebarMenu.findMany({
      orderBy: {
        sortOrder: "asc",
      },
    });

    const sectionMap = new Map();

    sections.forEach((section) => {
      sectionMap.set(section.id, {
        id: section.id,
        name: section.name,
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
});

router.post(
  "/web-sidebar-menu/section/create",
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

      const lastSection = await prisma.amigoWebSidebarSection.findFirst({
        orderBy: {
          sortOrder: "desc",
        },
      });

      const sortOrder = lastSection ? Number(lastSection.sortOrder) + 1 : 0;

      const section = await prisma.amigoWebSidebarSection.create({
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
        message: "Failed to create section",
      });
    }
  },
);

router.post(
  "/web-sidebar-menu/section/rename",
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

      const existing = await prisma.amigoWebSidebarSection.findUnique({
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

      const updated = await prisma.amigoWebSidebarSection.update({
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
  },
);

router.post(
  "/web-sidebar-menu/section/delete",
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

      const existing = await prisma.amigoWebSidebarSection.findUnique({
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
        await tx.amigoWebSidebarMenu.updateMany({
          where: {
            sectionId: id,
          },
          data: {
            sectionId: null,
          },
        });

        // Delete the section.
        await tx.amigoWebSidebarSection.delete({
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
  },
);

router.post(
  "/web-sidebar-menu/section/reorder",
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

          return prisma.amigoWebSidebarSection.update({
            where: {
              id,
            },
            data: {
              sortOrder: index,
            },
          });
        }),
      );

      const updated = await prisma.amigoWebSidebarSection.findMany({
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
  },
);

router.post("/web-sidebar-menu/reorder", requireAdminAuth, async (req, res) => {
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

        if (item.sectionId !== null && item.sectionId !== undefined) {
          sectionId = Number(item.sectionId);

          if (!sectionId) {
            throw new Error("Invalid section id");
          }
        }

        return prisma.amigoWebSidebarMenu.update({
          where: {
            id,
          },
          data: {
            sectionId,
            sortOrder: Number(item.sortOrder) || 0,
          },
        });
      }),
    );

    const updated = await prisma.amigoWebSidebarMenu.findMany({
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
});

router.post("/web-sidebar-menu/toggle", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Sidebar menu id is required",
      });
    }

    const existing = await prisma.amigoWebSidebarMenu.findUnique({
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

    const updated = await prisma.amigoWebSidebarMenu.update({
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
});

router.post("/web-sidebar-menu/update", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Sidebar menu id is required",
      });
    }

    const existing = await prisma.amigoWebSidebarMenu.findUnique({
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

    const updated = await prisma.amigoWebSidebarMenu.update({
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
});

router.post("/web-sidebar-menu/create", requireAdminAuth, async (req, res) => {
  try {
    const {
      sectionId,
      menuKey,
      iconName,
      iconImage,
      label,
      navigation,
      status,
    } = req.body;

    if (!sectionId) {
      return res.status(400).json({
        success: false,
        message: "Section is required",
      });
    }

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

    const existing = await prisma.amigoWebSidebarMenu.findUnique({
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

    // Get last menu ONLY in this section
    const lastItem = await prisma.amigoWebSidebarMenu.findFirst({
      where: {
        sectionId: Number(sectionId),
      },
      orderBy: {
        sortOrder: "desc",
      },
    });

    const sortOrder = lastItem ? lastItem.sortOrder + 1 : 0;

    const menu = await prisma.amigoWebFooterMenu.create({
      data: {
        sectionId: Number(sectionId),

        menuKey: menuKey.trim(),
        iconName: iconName?.trim() || "",
        iconImage: iconImage?.trim() || null,
        label: label.trim(),
        navigation: navigation?.trim() || "",
        status: status === "0" ? "0" : "1",
        sortOrder,
      },
    });

    return res.json({
      success: true,
      message: "Menu created successfully",
      data: menu,
    });
  } catch (error) {
    console.error("CREATE MENU ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create menu",
      error: error.message,
    });
  }
});

router.post("/web-sidebar-menu/delete", requireAdminAuth, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Menu ID is required",
      });
    }

    const menu = await prisma.amigoMobileHeaderMenu.findUnique({
      where: {
        id: Number(id),
      },
    });

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Menu item not found",
      });
    }

    await prisma.amigoMobileHeaderMenu.delete({
      where: {
        id: Number(id),
      },
    });

    return res.json({
      success: true,
      message: "Menu item deleted successfully",
    });
  } catch (error) {
    console.error("Delete menu error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete menu item",
      error: error.message,
    });
  }
});

module.exports = router;
