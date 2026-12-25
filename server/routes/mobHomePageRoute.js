const express = require("express");
const router = express.Router();

const prisma = require("../prisma");
const { requireAdminAuth } = require("../middleware/adminAuth");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { getBannerImageUrl, getImageUrl } = require("../middleware/upload");
const {
  getWalletTotals,
  addBonusCash,
  GRAMS_FILTER,
  BONUS_TYPES,
} = require("../utils/walletBalance");
const { getMcxRates } = require("../utils/mcxRates");
const { getTestAccount } = require("../utils/testAccount");

const homepageSectionDir = path.join("uploads", "homepage_sections");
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
    "image/webp",
    "image/gif",          
    "video/mp4",          
    "video/webm",        
    "video/quicktime",    
    "application/octet-stream", 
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

  const baseUrl = process.env.BASE_URL || "https://www.dhandigigold.com";
  return `${baseUrl}/api/uploads/homepage_sections/${filename}`;
}


router.post(
  "/homepage/sections/upload-image",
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

      return res.status(200).json({
        success: true,
        message: "Image uploaded successfully",
        data: {
          filename: req.file.filename,
          url: getHomepageSectionImageUrl(req.file.filename),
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

/* =========================================================
   HELPERS
========================================================= */

function serializeDecimal(value) {
  if (value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

function serializeBigInt(value) {
  if (typeof value === "bigint") {
    return Number(value);
  }

  return value;
}

function serializeSlider(slider) {
  return {
    id: serializeBigInt(slider.id),
    type: slider.type,
    title: slider.title,
    description: slider.description,
    image: slider.image,
    link: slider.link,
    navigation: slider.navigation,

    bgColor: slider.bgColor,
    textColor: slider.textColor,
    buttonBgColor: slider.buttonBgColor,
    buttonTextColor: slider.buttonTextColor,

    status: slider.status,
    created: slider.created,
  };
}

function serializePlan(plan) {
  return {
    id: serializeBigInt(plan.id),
    planName: plan.planName,
    planType: plan.planType,

    subscriptionPeriod: plan.subscriptionPeriod,
    currency: plan.currency,

    amountFrom: plan.planAmountFrom,
    amountTo: plan.planAmountTo,

    quickAmount: plan.quickAmount,
    goldFrom: plan.planGoldFrom,
    goldTo: plan.planGoldTo,

    quickGold: plan.quickGold,
    quickSilver: plan.quickSilver,

    status: plan.status,
    popular: plan.popular,
    metalType: plan.metalType,
  };
}

const API_BASE = "https://dhanbill.dhandigigold.com/api/";
async function getDigiGoldRates() {
  try {
    const apiKey = process.env.ICSPRO_API_KEY;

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

// ===============================
// COMMON API FETCH FUNCTION
// ===============================
async function getHomepageReference(type, { limit = 5, search = "" } = {}) {
  try {
    const endpoints = {
      product: "jewelry-get-productmodel-full",
      getProduct: "jewelry-get-productmodel-full",
      productGroup: "jewel-get-product-groups",
      category: "jewel-get-all-categories",
    };

    const endpoint = endpoints[type];

    if (!endpoint) {
      throw new Error(`Invalid reference type: ${type}`);
    }

    const url = `${API_BASE}?url=${endpoint}`;
    console.log("url", url);

    const fetchOptions = {
      method: "POST",
      headers: {
        Accept: "application/json",
      },
    };

    // Only category currently requires request body
    if (type === "category") {
      fetchOptions.headers["Content-Type"] = "application/json";

      fetchOptions.body = JSON.stringify({
        limit: String(limit),
        search: String(search || ""),
      });
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      throw new Error(`Failed to fetch ${type}: ${response.status}`);
    }

    const result = await response.json();
    console.log("result for cate", result);

    // Extract array depending on API response
    const data =
      result?.data ||
      result?.products ||
      result?.groups ||
      result?.product_groups ||
      result?.categories ||
      result ||
      [];

    return data;
  } catch (error) {
    console.error(error);
    throw error;
  }
}

/* =========================================================
   GET PRODUCT FROM ICSPRO BY PRODUCT ID
========================================================= */

async function getProductByIdFromICSPro(productId) {
  try {
    if (!productId) {
      return null;
    }

    const apiKey = process.env.ICSPRO_API_KEY;

    if (!apiKey) {
      throw new Error("ICSPRO_API_KEY is not configured");
    }

    /*
     * IMPORTANT:
     * Use the same ICSPro product endpoint that
     * getProductList() is already using.
     */
    const response = await fetch(
      `${API_BASE}?url=jewelry-get-productmodel-detail`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: apiKey,
          product_id: String(productId),
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`ICSPro product API failed: ${response.status}`);
    }

    const result = await response.json();

    const products = result?.data || result?.products || result?.product || [];

    if (Array.isArray(products)) {
      return (
        products.find(
          (product) =>
            String(product.id ?? product.product_id ?? product.productId) ===
            String(productId),
        ) || null
      );
    }

    if (products && typeof products === "object") {
      return products;
    }

    return null;
  } catch (error) {
    console.error(`getProductByIdFromICSPro(${productId}) error:`, error);

    return null;
  }
}

async function getProductList(options = {}) {
  return getHomepageReference("product", options);
}

async function getProductGroups(options = {}) {
  return getHomepageReference("productGroup", options);
}

async function getProductCategories(options = {}) {
  return getHomepageReference("category", options);
}

async function getProductList(options = {}) {
  return getHomepageReference("product", options);
}

//GET PRODUCT FOR MOBILBUILDER PRODUCT SECTION
// Helper to fetch from app-products API
async function fetchAppProductsList({ page = 1, limit = 20, search = "" }) {
  try {
    const response = await fetch(
      "https://dhanbill.dhandigigold.com/api/?url=app-products",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          page: Number(page) || 1,
          limit: Number(limit) || 20,
          search: search || "",
        }),
      },
    );

    const result = JSON.parse(await response.text());
    if (result?.text !== "Success") {
      return { list: [], pagination: { hasMore: false, totalRecords: 0 } };
    }

    const rawList = Array.isArray(result?.data?.product_data)
      ? result.data.product_data
      : [];

    const pagination = result?.pagination || {};
    const currentPage = Number(pagination.currentPage || page);
    const totalPages = Number(pagination.totalPages || 1);

    const formattedList = rawList.map((p) => ({
      id: String(p.product_id ?? p.id ?? ""),
      _id: String(p.product_id ?? p.id ?? ""),
      name: String(p.product_name ?? ""),
      _name: String(p.product_name ?? ""),
      image: String(p.pro_img ?? ""),
      _image: String(p.pro_img ?? ""),
      category: {
        categoryName: p.category_name || p.product_name || "General",
      },
      price: Number(p.sale_price) || Number(p.reg_price) || 0,
    }));

    return {
      list: formattedList,
      pagination: {
        currentPage,
        totalPages,
        totalRecords: Number(pagination.totalRecords || formattedList.length),
        hasMore: currentPage < totalPages,
      },
    };
  } catch (err) {
    console.error("fetchAppProductsList error:", err.message);
    return { list: [], pagination: { hasMore: false, totalRecords: 0 } };
  }
}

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
//           where: {
//             id: {
//               in: planIds,
//             },
//           },
//           select: {
//             id: true,
//             planName: true,
//             metalType: true,
//           },
//         })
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
//               goldSubscriptions.reduce(
//                 (total, sub) => total + Number(sub.amount || 0),
//                 0,
//               ),
//             )
//           : "-",

//       gold_subscription_start_date:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//               .map((sub) => sub.startDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(a) - new Date(b))[0]
//               ?.toISOString()
//               .split("T")[0] || "-"
//           : "-",

//       gold_subscription_end_date:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//               .map((sub) => sub.endDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(b) - new Date(a))[0]
//               ?.toISOString()
//               .split("T")[0] || "-"
//           : "-",

//       gold_next_due:
//         goldSubscriptions.length > 0
//           ? goldSubscriptions
//               .filter((sub) => sub.nextDueDate)
//               .sort(
//                 (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
//               )[0]
//               ?.nextDueDate?.toISOString()
//               .split("T")[0] || "-"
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
//               silverSubscriptions.reduce(
//                 (total, sub) => total + Number(sub.amount || 0),
//                 0,
//               ),
//             )
//           : "-",

//       silver_subscription_start_date:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//               .map((sub) => sub.startDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(a) - new Date(b))[0]
//               ?.toISOString()
//               .split("T")[0] || "-"
//           : "-",

//       silver_subscription_end_date:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//               .map((sub) => sub.endDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(b) - new Date(a))[0]
//               ?.toISOString()
//               .split("T")[0] || "-"
//           : "-",

//       silver_next_due:
//         silverSubscriptions.length > 0
//           ? silverSubscriptions
//               .filter((sub) => sub.nextDueDate)
//               .sort(
//                 (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
//               )[0]
//               ?.nextDueDate?.toISOString()
//               .split("T")[0] || "-"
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

// Frequency label shown as `key`
const FREQ_LABELS = {
  daily: "Daily",
  day: "Daily",
  weekly: "Weekly",
  week: "Weekly",
  monthly: "Monthly",
  month: "Monthly",
};

const formatSubAmounts = (subs = [], language = "en") =>
  subs.map((s) => {
    const freqRaw = String(
      s.frequency || s.planType || s.durationType || "daily",
    ).toLowerCase();

    const freqKey = FREQ_LABELS[freqRaw] || "Daily";
    const amount = Number(s.amount ?? s.installmentAmount ?? s.sipAmount ?? 0);

    return {
      key: tOr(`freq_${freqKey.toLowerCase()}`, language, freqKey),
      value: `Rs ${amount}`,
      active: String(s.status).toLowerCase() === "active" ? 1 : 0,
    };
  });

async function getUserCardSliderData(
  userId,
  bg,
  title,
  subtitle,
  description,
  language = "en",
) {
  const userIdInt = Number(userId);

  if (!userIdInt || Number.isNaN(userIdInt)) {
    return [];
  }

  // ---------------------------------------------------------
  // USER
  // ---------------------------------------------------------
  const user = await prisma.amigoUsers.findUnique({
    where: { id: userIdInt },
    include: {
      profile: true,
      sipSubscriptions: true,
    },
  });

  if (!user) return [];

  const userBanners = await prisma.amigoMobileSlider.findMany({
    where: {
      status: "1",
      created: { gte: user.created ?? "" },
    },
    orderBy: { id: "desc" },
  });

  // ---------------------------------------------------------
  // WALLET TOTALS + USER CARAT (same as app-view-profile)
  // ---------------------------------------------------------
  const [totals, userGoldOrder, userSilverOrder] = await Promise.all([
    getWalletTotals(prisma, userIdInt),
    prisma.digigoldOrder.findFirst({
      where: {
        userId: userIdInt,
        metalType: { in: ["gold", "GOLD"] },
        orderType: { in: ["save", "sip"] },
      },
      orderBy: { id: "asc" },
      select: { caratType: true },
    }),
    prisma.digigoldOrder.findFirst({
      where: {
        userId: userIdInt,
        metalType: { in: ["silver", "SILVER"] },
        orderType: { in: ["save", "sip"] },
      },
      orderBy: { id: "asc" },
      select: { caratType: true },
    }),
  ]);

  let totalGoldSaved = totals.gold.grams;
  let totalSilverSaved = totals.silver.grams;
  const totalGoldAmount = totals.gold.invested; // bonus excluded
  const totalSilverAmount = totals.silver.invested;

  const userGoldCarat = userGoldOrder?.caratType || "24K";
  const userSilverCarat = userSilverOrder?.caratType || "PureSilver";

  // ---------------------------------------------------------
  // LIVE RATES (same as app-view-profile)
  // ---------------------------------------------------------
  let liveGoldRate = 0; // base 24K
  let liveSilverRate = 0; // base pure silver
  let effectiveGoldRate = 0;
  let effectiveSilverRate = 0;

  try {
    const rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });

    liveGoldRate = Number(rates.gold?.["24K"] || 0);
    liveSilverRate = Number(rates.silver || 0);

    // Provider's own rate for the user's karat / purity
    effectiveGoldRate = Number(rates.gold?.[userGoldCarat] ?? liveGoldRate);
    effectiveSilverRate = Number(
      (userSilverCarat === "Sterling" ? rates.sterlingSilver : rates.silver) ||
      0,
    );
    totalGoldSaved = addBonusCash(totals.gold, liveGoldRate);
    totalSilverSaved = addBonusCash(totals.silver, liveSilverRate);
  } catch (e) {
    console.warn("Rate fetch failed:", e.message);
  }

  // ---------------------------------------------------------
  // SUBSCRIPTIONS (DigiGold / DigiSilver SIP)
  // ---------------------------------------------------------
  const subscriptions = user.sipSubscriptions || [];

  const VISIBLE_STATUSES = ["active", "completed", "cancelled", "canceled"];

  const pickSubs = (metal) =>
    Object.values(
      subscriptions
        .filter(
          (s) =>
            String(s.metalType).toLowerCase() === metal &&
            VISIBLE_STATUSES.includes(String(s.status).toLowerCase()),
        )
        .reduce((acc, s) => {
          const key = s.planId || s.planName;
          const cur = acc[key];
          const isActive = (x) => String(x.status).toLowerCase() === "active";
          if (
            !cur ||
            (isActive(s) && !isActive(cur)) ||
            (isActive(s) === isActive(cur) &&
              new Date(s.createdAt) > new Date(cur.createdAt))
          ) {
            acc[key] = s;
          }
          return acc;
        }, {}),
    );

  const goldSubscriptions = pickSubs("gold");
  const silverSubscriptions = pickSubs("silver");

  const activeGold = goldSubscriptions.filter(
    (s) => String(s.status).toLowerCase() === "active",
  );
  const activeSilver = silverSubscriptions.filter(
    (s) => String(s.status).toLowerCase() === "active",
  );

  const planIds = [
    ...new Set(
      subscriptions
        .map((sub) => sub.planId)
        .filter((id) => id !== null && id !== undefined),
    ),
  ];

  const plans =
    planIds.length > 0
      ? await prisma.plan.findMany({
        where: { id: { in: planIds } },
        select: { id: true, planName: true, metalType: true },
      })
      : [];

  const planMap = new Map(plans.map((plan) => [plan.id, plan]));

  // ---------------------------------------------------------
  // LIVE VALUE + YOU SAVING (uses effective karat rates)
  // ---------------------------------------------------------
  const goldCurrentValue = parseFloat(
    (totalGoldSaved * effectiveGoldRate).toFixed(2),
  );
  const silverCurrentValue = parseFloat(
    (totalSilverSaved * effectiveSilverRate).toFixed(2),
  );
  const totalCurrentValue = parseFloat(
    (goldCurrentValue + silverCurrentValue).toFixed(2),
  );

  const totalInvested = parseFloat(
    (totalGoldAmount + totalSilverAmount).toFixed(2),
  );
  const youSavingProfit = parseFloat(
    (totalCurrentValue - totalInvested).toFixed(2),
  );

  const goldPnL = parseFloat((goldCurrentValue - totalGoldAmount).toFixed(2));
  const silverPnL = parseFloat(
    (silverCurrentValue - totalSilverAmount).toFixed(2),
  );

  // ---------------------------------------------------------
  // DUE / PAID TOTALS
  // ---------------------------------------------------------
  const totalDue = [...goldSubscriptions, ...silverSubscriptions].reduce(
    (t, s) => t + Number(s.totalInstallments || 0),
    0,
  );

  const [paidGoldSipTx, paidSilverSipTx] = await Promise.all([
    prisma.digiTransaction.findMany({
      where: {
        userId: userIdInt,
        metalType: "GOLD",
        orderType: "sip",
        paymentStatus: { in: ["paid", "success"] },
      },
      select: { goldGrams: true, amount: true },
    }),
    prisma.digiTransaction.findMany({
      where: {
        userId: userIdInt,
        metalType: "SILVER",
        orderType: "sip",
        paymentStatus: { in: ["paid", "success"] },
      },
      select: { goldGrams: true, amount: true },
    }),
  ]);

  const allSipTx = [...paidGoldSipTx, ...paidSilverSipTx];
  const paidAmount = allSipTx.reduce((t, tx) => t + Number(tx.amount || 0), 0);
  const paidWeight = allSipTx.reduce(
    (t, tx) => t + Number(tx.goldGrams || 0),
    0,
  );
  const paidDue = allSipTx.length;

  const paidDuePercentage =
    totalDue > 0 ? ((paidDue / totalDue) * 100).toFixed(2) : "";

  const goldPlanNames = [
    ...new Set(
      goldSubscriptions
        .map((s) => planMap.get(s.planId)?.planName || s.planName || "")
        .filter(Boolean),
    ),
  ];
  const silverPlanNames = [
    ...new Set(
      silverSubscriptions
        .map((s) => planMap.get(s.planId)?.planName || s.planName || "")
        .filter(Boolean),
    ),
  ];

  // ---------------------------------------------------------
  // BONUS
  // ---------------------------------------------------------
  const BONUS_TYPES = [
    "welcome_bonus",
    "offer_bonus",
    "referral_bonus",
    "spin_bonus",
  ];

  const bonusRows = await prisma.digiWalletTransaction.groupBy({
    by: ["txnType", "orderType", "metalType"],
    where: {
      userId: userIdInt,
      creditType: "credit",
      status: "success",
      OR: [
        { txnType: { in: BONUS_TYPES } },
        { orderType: { in: ["register", "reg_bonus"] } },
      ],
    },
    _sum: { amount: true, goldGrams: true },
  });

  const isReferralRow = (r) =>
    r.txnType === "referral_bonus" ||
    (r.txnType === "offer_bonus" && r.orderType === "reg_bonus");

  const sumBonus = (pred) =>
    bonusRows
      .filter((r) => !pred || pred(r))
      .reduce(
        (s, r) => ({
          amount: s.amount + Number(r._sum.amount ?? 0),
          grams: s.grams + Number(r._sum.goldGrams ?? 0),
        }),
        { amount: 0, grams: 0 },
      );

  const allBonus = sumBonus(null);
  const referralBonus = sumBonus(isReferralRow);

  const totalBonusAmount = allBonus.amount;
  const totalBonus = allBonus.grams;

  // ---------------------------------------------------------
  // CHIT ORDERS
  // ---------------------------------------------------------
  const chitOrders = await prisma.amigoChitOrder.findMany({
    where: {
      userId: userIdInt,
      status: { in: ["active", "1", "completed", "2"] },  // ← remove "pending"
      passbookNumber: { not: null },
    },
    orderBy: { id: "desc" },
    select: {
      id: true,
      schemeId: true,
      passbookNumber: true,
      status: true,
      date: true,
      instalmentAmount: true,
      paymentMode: true,
      totalPayable: true,
    },
  });

  const chitSchemeIds = [
    ...new Set(chitOrders.map((o) => o.schemeId).filter(Boolean)),
  ];
  const chitPlans =
    chitSchemeIds.length > 0
      ? await prisma.amigoChitPlan.findMany({
        where: { id: { in: chitSchemeIds } },
        select: {
          id: true,
          planName: true,
          planType: true,
          image: true,
          frequencyAmounts: true,
          planFrequency: true,
        },
      })
      : [];

  const chitPlanMap = new Map(chitPlans.map((p) => [p.id, p]));

  const chitOrderIds = chitOrders.map((o) => o.id);
  const chitTransactions =
    chitOrderIds.length > 0
      ? await prisma.amigoChitTransaction.findMany({
        where: { chitOrderId: { in: chitOrderIds } },
        select: {
          chitOrderId: true,
          amount: true,
          weight: true,
          paidDate: true,
        },
        orderBy: { paidDate: "asc" },
      })
      : [];

  const txByOrder = new Map();
  for (const tx of chitTransactions) {
    if (!txByOrder.has(tx.chitOrderId)) txByOrder.set(tx.chitOrderId, []);
    txByOrder.get(tx.chitOrderId).push(tx);
  }

  function formatChitDate(date, includeTime = false) {
    if (!date) return "";
    const d = new Date(date);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    if (!includeTime) return `${dd}-${mm}-${yyyy}`;
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "pm" : "am";
    hours = hours % 12 || 12;
    return `${dd}-${mm}-${yyyy} ${hours}:${mins} ${ampm}`;
  }

  // ---------------------------------------------------------
  // BUILD CHIT CARDS
  // ---------------------------------------------------------
  const chitCards = chitOrders.map((order) => {
    const plan = order.schemeId ? chitPlanMap.get(order.schemeId) : null;
    const txList = txByOrder.get(order.id) || [];

    const paidAmountChit = txList.reduce(
      (t, tx) => t + Number(tx.amount || 0),
      0,
    );
    const paidWeightChit = txList.reduce(
      (t, tx) => t + Number(tx.weight || 0),
      0,
    );
    const paidDueChit = txList.length;

    const paymentModeJson =
      typeof order.paymentMode === "string"
        ? (() => {
          try {
            return JSON.parse(order.paymentMode);
          } catch {
            return {};
          }
        })()
        : order.paymentMode || {};

    const freq =
      paymentModeJson?.durationType || plan?.planFrequency?.[0] || "monthly";
    const fa =
      typeof plan?.frequencyAmounts === "string"
        ? (() => {
          try {
            return JSON.parse(plan.frequencyAmounts);
          } catch {
            return {};
          }
        })()
        : plan?.frequencyAmounts || {};
    const freqCfg = fa[freq] || {};

    // subscription = automatic payment method, else manual
    const paymentMethod = String(
      paymentModeJson?.paymentMethod || freqCfg?.paymentMethod || "",
    )
      .trim()
      .toLowerCase();
    const chit_type = paymentMethod.startsWith("auto")
      ? "subscription"
      : "manual";

    const planAmount = String(
      paymentModeJson?.instalmentAmount ||
      order.instalmentAmount ||
      freqCfg?.amounts?.[0] ||
      freqCfg?.amount ||
      order.totalPayable ||
      "0",
    );

    const durationPeriod = Number(paymentModeJson?.durationPeriod || 0);
    const durationType = paymentModeJson?.durationType || "monthly";
    const durationInMonths =
      durationPeriod > 0
        ? durationType === "daily"
          ? Math.round(durationPeriod / 30)
          : durationType === "weekly"
            ? Math.round(durationPeriod / 4)
            : durationPeriod
        : 0;

    let maturityDate = "";
    let lapseDate = "";
    if (order.date && durationInMonths > 0) {
      const start = new Date(order.date);
      const maturity = new Date(start);
      maturity.setMonth(maturity.getMonth() + durationInMonths);
      maturityDate = formatChitDate(maturity, true);
      const lapse = new Date(maturity);
      lapse.setMonth(lapse.getMonth() + 1);
      lapseDate = formatChitDate(lapse, true);
    }

    const totalDueChit = durationPeriod;
    const paidDuePct =
      totalDueChit > 0
        ? ((paidDueChit / totalDueChit) * 100).toFixed(2)
        : "0.00";

    const chitStatus =
      order.status === "active" || order.status === "1"
        ? tOr("sip_status_active", language, "Active")
        : order.status === "completed" || order.status === "2"
          ? tOr("status_completed", language, "Completed")
          : order.status === "cancelled" || order.status === "0"
            ? tOr("sip_status_inactive", language, "Cancelled")
            : order.status === "pending"
              ? tOr("status_pending", language, "Pending")
              : "";

    const planTypeLabel = plan?.planType
      ? tOr(
        `plan_type_${plan.planType.trim().toLowerCase().replace(/\s+/g, "_")}`,
        language,
        `${plan.planType.charAt(0).toUpperCase() + plan.planType.slice(1)} Plan`,
      )
      : tOr("plan_type_cash", language, "Cash Plan");

    const cardBg = plan?.image || bg;

    return {
      type: "chit",
      chit_type, // "subscription" | "manual"
      bg: cardBg,

      id: String(order.id),
      customer_name: user.fullName || "",
      customer_mobile: user.phoneNumber || "",
      customer_id: user.customerId || "",
      image: user.profilePicture || "",

      chit_status: chitStatus,
      chit_start_date: formatChitDate(order.date, true),
      chit_maturity_date: maturityDate,
      chit_lapse_date: lapseDate,
      chit_next_due_date: "",
      chit_next_due_amount: "",

      passbook_number: order.passbookNumber || "",

      total_due: totalDueChit,
      paid_due: paidDueChit,
      paid_amount: paidAmountChit > 0 ? String(paidAmountChit) : "",
      paid_weight: paidWeightChit > 0 ? paidWeightChit.toFixed(4) : "",
      paid_due_percentage: paidDuePct,

      plan_name: plan?.planName || "",
      plan_amount: planAmount,
      plan_type: planTypeLabel,

      show_referral_bonus: referralBonus.amount > 0 ? "1" : "0",
      referral_bonus: referralBonus.amount.toFixed(2),
      show_bonus_savings: totalBonusAmount > 0 ? "1" : "0",

      // live value fields empty for chit cards
      live_gold_rate: "",
      live_silver_rate: "",
      current_gold_carat: "",
      current_silver_carat: "",
      current_effective_gold_rate: "",
      current_effective_silver_rate: "",
      gold_current_value: "",
      silver_current_value: "",
      current_gold_value: "",
      current_silver_value: "",
      total_current_value: "",
      gold_pnl: "",
      silver_pnl: "",
      total_invested: "",
      you_saving: "",
      you_saving_profit: "",

      // gold/silver fields empty for chit cards
      gold_subscription_amount: "",
      gold_subscription_start_date: "",
      gold_subscription_end_date: "",
      gold_next_due: "",
      gold_sip_status: "",
      total_save_gold: "",
      total_save_gold_amount: "",
      silver_subscription_amount: "",
      silver_subscription_start_date: "",
      silver_subscription_end_date: "",
      silver_next_due: "",
      silver_sip_status: "",
      total_save_silver: "",
      total_save_silver_amount: "",
      total_bonus_amount: "",
      total_bonus: "",
    };
  });

  // ---------------------------------------------------------
  // DIGIGOLD CARD
  // ---------------------------------------------------------
  const isoDate = (d) => (d ? new Date(d).toISOString().split("T")[0] : "-");

  const digiGoldCard = {
    title,
    subtitle,
    description,
    type: "digigold",
    chit_type: "",
    bg,

    customer_id: user.customerId || "",
    customer_name: user.fullName || "",
    customer_mobile: user.phoneNumber || "",
    customer_image: user.profilePicture || "",
    banners: userBanners.map((b) => ({
      image: b.image || "",
      link: b.link || "",
      title: b.title || "",
    })),

    gold_subscription_amount: (() => {
      const activeSub = goldSubscriptions.find(
        (s) => String(s.status).toLowerCase() === "active"
      );
      const sub = activeSub || goldSubscriptions[0];
      if (!sub) return "0";
      // Use planAmount (the fixed SIP amount user chose), not the net amount
      return String(
        sub.planAmount ||        // e.g. 10
        sub.subscriptionAmount ||
        sub.totalAmount ||       // might be net
        sub.amount ||            // net after GST
        "0"
      );
    })(),

    gold_subscription_start_date:
      goldSubscriptions.length > 0
        ? isoDate(
          goldSubscriptions
            .map((s) => s.startDate)
            .filter(Boolean)
            .sort((a, b) => new Date(a) - new Date(b))[0],
        )
        : "-",
    gold_subscription_end_date:
      goldSubscriptions.length > 0
        ? isoDate(
          goldSubscriptions
            .map((s) => s.endDate)
            .filter(Boolean)
            .sort((a, b) => new Date(b) - new Date(a))[0],
        )
        : "-",
    gold_next_due:
      goldSubscriptions.length > 0
        ? isoDate(
          goldSubscriptions
            .filter((s) => s.nextDueDate)
            .sort(
              (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
            )[0]?.nextDueDate,
        )
        : "-",
    gold_sip_status:
      activeGold.length > 0
        ? tOr("sip_status_active", language, "active")
        : goldSubscriptions.length > 0
          ? tOr(
            `sip_status_${goldSubscriptions[0].status?.toLowerCase()}`,
            language,
            goldSubscriptions[0].status || "",
          )
          : "",

    // Same as app-view-profile:
    // total_save_gold_amount = CURRENT MARKET VALUE (grams x effective rate)
    total_save_gold: totalGoldSaved.toFixed(4),
    total_save_gold_amount: goldCurrentValue.toFixed(2),

    silver_subscription_amount: (() => {
      const activeSub = silverSubscriptions.find(
        (s) => String(s.status).toLowerCase() === "active"
      );
      const sub = activeSub || silverSubscriptions[0];
      return sub ? String(sub.amount || sub.totalAmount || "0") : "0";
    })(),
    silver_subscription_start_date:
      silverSubscriptions.length > 0
        ? isoDate(
          silverSubscriptions
            .map((s) => s.startDate)
            .filter(Boolean)
            .sort((a, b) => new Date(a) - new Date(b))[0],
        )
        : "-",
    silver_subscription_end_date:
      silverSubscriptions.length > 0
        ? isoDate(
          silverSubscriptions
            .map((s) => s.endDate)
            .filter(Boolean)
            .sort((a, b) => new Date(b) - new Date(a))[0],
        )
        : "-",
    silver_next_due:
      silverSubscriptions.length > 0
        ? isoDate(
          silverSubscriptions
            .filter((s) => s.nextDueDate)
            .sort(
              (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
            )[0]?.nextDueDate,
        )
        : "-",
    silver_sip_status:
      activeSilver.length > 0
        ? tOr("sip_status_active", language, "active")
        : silverSubscriptions.length > 0
          ? tOr(
            `sip_status_${silverSubscriptions[0].status?.toLowerCase()}`,
            language,
            silverSubscriptions[0].status || "",
          )
          : "",

    total_save_silver: totalSilverSaved.toFixed(4),
    total_save_silver_amount: silverCurrentValue.toFixed(2),

    total_bonus_amount: totalBonusAmount.toFixed(2),
    total_bonus: totalBonus.toFixed(4),

    // ── Live value / You Saving ──────────────────────────────
    live_gold_rate: liveGoldRate.toFixed(2), // base 24K
    live_silver_rate: liveSilverRate.toFixed(2), // base silver
    current_gold_carat: tOr(
      `carat_${userGoldCarat.toLowerCase().replace(/\s+/g, "_")}`, // "24k", "22k"
      language,
      userGoldCarat,
    ),
    current_silver_carat: tOr(
      userSilverCarat === "Sterling"
        ? "carat_sterling_silver"
        : "carat_pure_silver",
      language,
      userSilverCarat,
    ),
    current_effective_gold_rate: String(Math.round(effectiveGoldRate)),
    current_effective_silver_rate: String(Math.round(effectiveSilverRate)),

    gold_current_value: goldCurrentValue.toFixed(2),
    silver_current_value: silverCurrentValue.toFixed(2),
    current_gold_value: `₹${goldCurrentValue.toFixed(2)}`,
    current_silver_value: `₹${silverCurrentValue.toFixed(2)}`,
    total_current_value: totalCurrentValue.toFixed(2),
    gold_pnl: goldPnL.toFixed(2),
    silver_pnl: silverPnL.toFixed(2),
    total_invested: totalInvested.toFixed(2), // amount actually invested
    you_saving: totalCurrentValue.toFixed(2),
    you_saving_profit: youSavingProfit.toFixed(2),

    // Chit fields empty on digigold card
    chit_status: "",
    chit_start_date: "",
    chit_maturity_date: "",
    chit_lapse_date: "",
    chit_next_due_date: "",
    chit_next_due_amount: "",

    id: "",
    plan_name: tOr("plan_name_digigold_silver", language, "DigiGold/Silver"),
    plan_amount: "",
    show_referral_bonus: referralBonus.amount > 0 ? "1" : "0",
    referral_bonus: referralBonus.amount.toFixed(2),
    show_bonus_savings: totalBonusAmount > 0 ? "1" : "0",
    passbook_number: "",

    total_due: totalDue,
    paid_due: paidDue,
    paid_amount: paidAmount > 0 ? paidAmount.toFixed(2) : "",
    paid_weight: paidWeight > 0 ? paidWeight.toFixed(4) : "",
    paid_due_percentage: paidDuePercentage,

    digigold_plan_name:
      goldPlanNames.length > 0
        ? goldPlanNames
          .map((n) =>
            tOr(
              `plan_name_${n.trim().toLowerCase().replace(/\s+/g, "_")}`,
              language,
              n,
            ),
          )
          .join(", ")
        : tOr("plan_name_digigold", language, "DigiGold"),

    digisilver_plan_name:
      silverPlanNames.length > 0
        ? silverPlanNames
          .map((n) =>
            tOr(
              `plan_name_${n.trim().toLowerCase().replace(/\s+/g, "_")}`,
              language,
              n,
            ),
          )
          .join(", ")
        : tOr("plan_name_digisilver", language, "DigiSilver"),
  };

  return [digiGoldCard, ...chitCards];
}

// const formatSubAmounts = (subs) =>
//   subs.length > 0
//     ? subs
//         .map((s) => {
//           const amt = Number(s.totalAmount ?? s.amount ?? 0);
//           const freq = String(s.frequency || "").toLowerCase();
//           return freq ? `${amt}/${freq}` : `${amt}`;
//         })
//         .join(", ")
//     : "-";

// async function getUserCardSliderData(userId, bg, title, subtitle, description, language = "en") {
//   const userIdInt = Number(userId);

//   if (!userIdInt || Number.isNaN(userIdInt)) {
//     return [];
//   }

//   // ---------------------------------------------------------
//   // USER
//   // ---------------------------------------------------------
//   const user = await prisma.amigoUsers.findUnique({
//     where: { id: userIdInt },
//     include: {
//       profile: true,
//       sipSubscriptions: true,
//     },
//   });

//   if (!user) return [];

//   const userBanners = await prisma.amigoMobileSlider.findMany({
//     where: {
//       status: "1",
//       created: { gte: user.created ?? "" },
//     },
//     orderBy: { id: "desc" },
//   });

//   // ---------------------------------------------------------
//   // WALLET TOTALS + USER CARAT (same as app-view-profile)
//   // ---------------------------------------------------------
//  const [totals, userGoldOrder, userSilverOrder] = await Promise.all([
//   getWalletTotals(prisma, userIdInt),
//   prisma.digigoldOrder.findFirst({
//     where: {
//       userId: userIdInt,
//       metalType: { in: ["gold", "GOLD"] },
//       orderType: { in: ["save", "sip"] },
//     },
//     orderBy: { id: "asc" },
//     select: { caratType: true },
//   }),
//   prisma.digigoldOrder.findFirst({
//     where: {
//       userId: userIdInt,
//       metalType: { in: ["silver", "SILVER"] },
//       orderType: { in: ["save", "sip"] },
//     },
//     orderBy: { id: "asc" },
//     select: { caratType: true },
//   }),
// ]);

// let totalGoldSaved = totals.gold.grams;
// let totalSilverSaved = totals.silver.grams;
// const totalGoldAmount = totals.gold.invested; // bonus excluded
// const totalSilverAmount = totals.silver.invested;

// const userGoldCarat = userGoldOrder?.caratType || "24K";
// const userSilverCarat = userSilverOrder?.caratType || "PureSilver";

//   // ---------------------------------------------------------
//   // LIVE RATES (same as app-view-profile)
//   // ---------------------------------------------------------
//   let liveGoldRate = 0; // base 24K
//   let liveSilverRate = 0; // base pure silver
//   let effectiveGoldRate = 0;
//   let effectiveSilverRate = 0;

//   try {
//     const rates = await getMcxRates({ maxAgeMs: 15 * 60 * 1000 });

//     liveGoldRate = Number(rates.gold?.["24K"] || 0);
//     liveSilverRate = Number(rates.silver || 0);

//     // Provider's own rate for the user's karat / purity
//     effectiveGoldRate = Number(rates.gold?.[userGoldCarat] ?? liveGoldRate);
//     effectiveSilverRate = Number(
//       (userSilverCarat === "Sterling" ? rates.sterlingSilver : rates.silver) ||
//         0,
//     );
//     totalGoldSaved = addBonusCash(totals.gold, liveGoldRate);
// totalSilverSaved = addBonusCash(totals.silver, liveSilverRate);
//   } catch (e) {
//     console.warn("Rate fetch failed:", e.message);
//   }

//   // ---------------------------------------------------------
//   // SUBSCRIPTIONS (DigiGold / DigiSilver SIP)
//   // ---------------------------------------------------------
//   const subscriptions = user.sipSubscriptions || [];

//   const VISIBLE_STATUSES = ["active", "completed", "cancelled", "canceled"];

//   const pickSubs = (metal) =>
//     Object.values(
//       subscriptions
//         .filter(
//           (s) =>
//             String(s.metalType).toLowerCase() === metal &&
//             VISIBLE_STATUSES.includes(String(s.status).toLowerCase()),
//         )
//         .reduce((acc, s) => {
//           const key = s.planId || s.planName;
//           const cur = acc[key];
//           const isActive = (x) => String(x.status).toLowerCase() === "active";
//           if (
//             !cur ||
//             (isActive(s) && !isActive(cur)) ||
//             (isActive(s) === isActive(cur) &&
//               new Date(s.createdAt) > new Date(cur.createdAt))
//           ) {
//             acc[key] = s;
//           }
//           return acc;
//         }, {}),
//     );

//   const goldSubscriptions = pickSubs("gold");
//   const silverSubscriptions = pickSubs("silver");

//   const activeGold = goldSubscriptions.filter(
//     (s) => String(s.status).toLowerCase() === "active",
//   );
//   const activeSilver = silverSubscriptions.filter(
//     (s) => String(s.status).toLowerCase() === "active",
//   );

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
//           where: { id: { in: planIds } },
//           select: { id: true, planName: true, metalType: true },
//         })
//       : [];

//   const planMap = new Map(plans.map((plan) => [plan.id, plan]));

//   // ---------------------------------------------------------
//   // LIVE VALUE + YOU SAVING (uses effective karat rates)
//   // ---------------------------------------------------------
//   const goldCurrentValue = parseFloat(
//     (totalGoldSaved * effectiveGoldRate).toFixed(2),
//   );
//   const silverCurrentValue = parseFloat(
//     (totalSilverSaved * effectiveSilverRate).toFixed(2),
//   );
//   const totalCurrentValue = parseFloat(
//     (goldCurrentValue + silverCurrentValue).toFixed(2),
//   );

//   const totalInvested = parseFloat(
//     (totalGoldAmount + totalSilverAmount).toFixed(2),
//   );
//   const youSavingProfit = parseFloat(
//     (totalCurrentValue - totalInvested).toFixed(2),
//   );

//   const goldPnL = parseFloat((goldCurrentValue - totalGoldAmount).toFixed(2));
//   const silverPnL = parseFloat(
//     (silverCurrentValue - totalSilverAmount).toFixed(2),
//   );

//   // ---------------------------------------------------------
//   // DUE / PAID TOTALS
//   // ---------------------------------------------------------
//   const totalDue = [...goldSubscriptions, ...silverSubscriptions].reduce(
//     (t, s) => t + Number(s.totalInstallments || 0),
//     0,
//   );

//   const [paidGoldSipTx, paidSilverSipTx] = await Promise.all([
//     prisma.digiTransaction.findMany({
//       where: {
//         userId: userIdInt,
//         metalType: "GOLD",
//         orderType: "sip",
//         paymentStatus: { in: ["paid", "success"] },
//       },
//       select: { goldGrams: true, amount: true },
//     }),
//     prisma.digiTransaction.findMany({
//       where: {
//         userId: userIdInt,
//         metalType: "SILVER",
//         orderType: "sip",
//         paymentStatus: { in: ["paid", "success"] },
//       },
//       select: { goldGrams: true, amount: true },
//     }),
//   ]);

//   const allSipTx = [...paidGoldSipTx, ...paidSilverSipTx];
//   const paidAmount = allSipTx.reduce((t, tx) => t + Number(tx.amount || 0), 0);
//   const paidWeight = allSipTx.reduce(
//     (t, tx) => t + Number(tx.goldGrams || 0),
//     0,
//   );
//   const paidDue = allSipTx.length;

//   const paidDuePercentage =
//     totalDue > 0 ? ((paidDue / totalDue) * 100).toFixed(2) : "";

//   const goldPlanNames = [
//     ...new Set(
//       goldSubscriptions
//         .map((s) => planMap.get(s.planId)?.planName || s.planName || "")
//         .filter(Boolean),
//     ),
//   ];
//   const silverPlanNames = [
//     ...new Set(
//       silverSubscriptions
//         .map((s) => planMap.get(s.planId)?.planName || s.planName || "")
//         .filter(Boolean),
//     ),
//   ];

//   // ---------------------------------------------------------
//   // BONUS
//   // ---------------------------------------------------------
//   const BONUS_TYPES = [
//     "welcome_bonus",
//     "offer_bonus",
//     "referral_bonus",
//     "spin_bonus",
//   ];

//  const bonusRows = await prisma.digiWalletTransaction.groupBy({
//   by: ["txnType", "orderType", "metalType"],
//   where: {
//     userId: userIdInt,
//     creditType: "credit",
//     status: "success",
//     OR: [
//       { txnType: { in: BONUS_TYPES } },
//       { orderType: { in: ["register", "reg_bonus"] } },
//     ],
//   },
//   _sum: { amount: true, goldGrams: true },
// });

// const isReferralRow = (r) =>
//   r.txnType === "referral_bonus" ||
//   (r.txnType === "offer_bonus" && r.orderType === "reg_bonus");

// const sumBonus = (pred) =>
//   bonusRows
//     .filter((r) => !pred || pred(r))
//     .reduce(
//       (s, r) => ({
//         amount: s.amount + Number(r._sum.amount ?? 0),
//         grams: s.grams + Number(r._sum.goldGrams ?? 0),
//       }),
//       { amount: 0, grams: 0 },
//     );

// const allBonus = sumBonus(null);
// const referralBonus = sumBonus(isReferralRow);

//   const totalBonusAmount = allBonus.amount;
//   const totalBonus = allBonus.grams;

//   // ---------------------------------------------------------
//   // CHIT ORDERS
//   // ---------------------------------------------------------
//   const chitOrders = await prisma.amigoChitOrder.findMany({
//     where: {
//       userId: userIdInt,
//       status: { in: ["1", "pending"] },
//       passbookNumber: { not: null },
//     },
//     orderBy: { id: "desc" },
//     select: {
//       id: true,
//       schemeId: true,
//       passbookNumber: true,
//       status: true,
//       date: true,
//       instalmentAmount: true,
//       paymentMode: true,
//       totalPayable: true,
//     },
//   });

//   const chitSchemeIds = [
//     ...new Set(chitOrders.map((o) => o.schemeId).filter(Boolean)),
//   ];
//   const chitPlans =
//     chitSchemeIds.length > 0
//       ? await prisma.amigoChitPlan.findMany({
//           where: { id: { in: chitSchemeIds } },
//           select: {
//             id: true,
//             planName: true,
//             planType: true,
//             image: true,
//             frequencyAmounts: true,
//             planFrequency: true,
//           },
//         })
//       : [];

//   const chitPlanMap = new Map(chitPlans.map((p) => [p.id, p]));

//   const chitOrderIds = chitOrders.map((o) => o.id);
//   const chitTransactions =
//     chitOrderIds.length > 0
//       ? await prisma.amigoChitTransaction.findMany({
//           where: { chitOrderId: { in: chitOrderIds } },
//           select: {
//             chitOrderId: true,
//             amount: true,
//             weight: true,
//             paidDate: true,
//           },
//           orderBy: { paidDate: "asc" },
//         })
//       : [];

//   const txByOrder = new Map();
//   for (const tx of chitTransactions) {
//     if (!txByOrder.has(tx.chitOrderId)) txByOrder.set(tx.chitOrderId, []);
//     txByOrder.get(tx.chitOrderId).push(tx);
//   }

//   function formatChitDate(date, includeTime = false) {
//     if (!date) return "";
//     const d = new Date(date);
//     const dd = String(d.getDate()).padStart(2, "0");
//     const mm = String(d.getMonth() + 1).padStart(2, "0");
//     const yyyy = d.getFullYear();
//     if (!includeTime) return `${dd}-${mm}-${yyyy}`;
//     let hours = d.getHours();
//     const mins = String(d.getMinutes()).padStart(2, "0");
//     const ampm = hours >= 12 ? "pm" : "am";
//     hours = hours % 12 || 12;
//     return `${dd}-${mm}-${yyyy} ${hours}:${mins} ${ampm}`;
//   }

//   // ---------------------------------------------------------
//   // BUILD CHIT CARDS
//   // ---------------------------------------------------------
//   const chitCards = chitOrders.map((order) => {
//     const plan = order.schemeId ? chitPlanMap.get(order.schemeId) : null;
//     const txList = txByOrder.get(order.id) || [];

//     const paidAmountChit = txList.reduce(
//       (t, tx) => t + Number(tx.amount || 0),
//       0,
//     );
//     const paidWeightChit = txList.reduce(
//       (t, tx) => t + Number(tx.weight || 0),
//       0,
//     );
//     const paidDueChit = txList.length;

//     const paymentModeJson =
//       typeof order.paymentMode === "string"
//         ? (() => {
//             try {
//               return JSON.parse(order.paymentMode);
//             } catch {
//               return {};
//             }
//           })()
//         : order.paymentMode || {};

//     const freq =
//       paymentModeJson?.durationType || plan?.planFrequency?.[0] || "monthly";
//     const fa =
//       typeof plan?.frequencyAmounts === "string"
//         ? (() => {
//             try {
//               return JSON.parse(plan.frequencyAmounts);
//             } catch {
//               return {};
//             }
//           })()
//         : plan?.frequencyAmounts || {};
//     const freqCfg = fa[freq] || {};

//     const planAmount = String(
//       paymentModeJson?.instalmentAmount ||
//         order.instalmentAmount ||
//         freqCfg?.amounts?.[0] ||
//         freqCfg?.amount ||
//         order.totalPayable ||
//         "0",
//     );

//     const durationPeriod = Number(paymentModeJson?.durationPeriod || 0);
//     const durationType = paymentModeJson?.durationType || "monthly";
//     const durationInMonths =
//       durationPeriod > 0
//         ? durationType === "daily"
//           ? Math.round(durationPeriod / 30)
//           : durationType === "weekly"
//             ? Math.round(durationPeriod / 4)
//             : durationPeriod
//         : 0;

//     let maturityDate = "";
//     let lapseDate = "";
//     if (order.date && durationInMonths > 0) {
//       const start = new Date(order.date);
//       const maturity = new Date(start);
//       maturity.setMonth(maturity.getMonth() + durationInMonths);
//       maturityDate = formatChitDate(maturity, true);
//       const lapse = new Date(maturity);
//       lapse.setMonth(lapse.getMonth() + 1);
//       lapseDate = formatChitDate(lapse, true);
//     }

//     const totalDueChit = durationPeriod;
//     const paidDuePct =
//       totalDueChit > 0
//         ? ((paidDueChit / totalDueChit) * 100).toFixed(2)
//         : "0.00";

//    const chitStatus =
//   order.status === "1"
//     ? tOr("sip_status_active", language, "Active")
//     : order.status?.toLowerCase() === "pending"
//       ? tOr("status_pending", language, "Pending")
//       : order.status === "0"
//         ? tOr("sip_status_inactive", language, "Inactive")
//         : "";

//    const planTypeLabel = plan?.planType
//   ? tOr(
//       `plan_type_${plan.planType.trim().toLowerCase().replace(/\s+/g, "_")}`,
//       language,
//       `${plan.planType.charAt(0).toUpperCase() + plan.planType.slice(1)} Plan`,
//     )
//   : tOr("plan_type_cash", language, "Cash Plan");

//     const cardBg = plan?.image || bg;

//     return {
//       type: "chit",
//       bg: cardBg,

//       id: String(order.id),
//       customer_name: user.fullName || "",
//       customer_mobile: user.phoneNumber || "",
//       customer_id: user.customerId || "",
//       image: user.profilePicture || "",

//       chit_status: chitStatus,
//       chit_start_date: formatChitDate(order.date, true),
//       chit_maturity_date: maturityDate,
//       chit_lapse_date: lapseDate,
//       chit_next_due_date: "",
//       chit_next_due_amount: "",

//       passbook_number: order.passbookNumber || "",

//       total_due: totalDueChit,
//       paid_due: paidDueChit,
//       paid_amount: paidAmountChit > 0 ? String(paidAmountChit) : "",
//       paid_weight: paidWeightChit > 0 ? paidWeightChit.toFixed(4) : "",
//       paid_due_percentage: paidDuePct,

//       plan_name: plan?.planName || "",
//       plan_amount: planAmount,
//       plan_type: planTypeLabel,

//       show_referral_bonus: referralBonus.amount > 0 ? "1" : "0",
//       referral_bonus: referralBonus.amount.toFixed(2),
//       show_bonus_savings: totalBonusAmount > 0 ? "1" : "0",

//       // live value fields empty for chit cards
//       live_gold_rate: "",
//       live_silver_rate: "",
//       current_gold_carat: "",
//       current_silver_carat: "",
//       current_effective_gold_rate: "",
//       current_effective_silver_rate: "",
//       gold_current_value: "",
//       silver_current_value: "",
//       current_gold_value: "",
//       current_silver_value: "",
//       total_current_value: "",
//       gold_pnl: "",
//       silver_pnl: "",
//       total_invested: "",
//       you_saving: "",
//       you_saving_profit: "",

//       // gold/silver fields empty for chit cards
//       gold_subscription_amount: "",
//       gold_subscription_start_date: "",
//       gold_subscription_end_date: "",
//       gold_next_due: "",
//       gold_sip_status: "",
//       total_save_gold: "",
//       total_save_gold_amount: "",
//       silver_subscription_amount: "",
//       silver_subscription_start_date: "",
//       silver_subscription_end_date: "",
//       silver_next_due: "",
//       silver_sip_status: "",
//       total_save_silver: "",
//       total_save_silver_amount: "",
//       total_bonus_amount: "",
//       total_bonus: "",
//     };
//   });

//   // ---------------------------------------------------------
//   // DIGIGOLD CARD
//   // ---------------------------------------------------------
//   const isoDate = (d) => (d ? new Date(d).toISOString().split("T")[0] : "-");

//   const digiGoldCard = {
//     title,
//     subtitle,
//     description,
//     type: "digigold",
//     bg,

//     customer_id: user.customerId || "",
//     customer_name: user.fullName || "",
//     customer_mobile: user.phoneNumber || "",
//     customer_image: user.profilePicture || "",
//     banners: userBanners.map((b) => ({
//       image: b.image || "",
//       link: b.link || "",
//       title: b.title || "",
//     })),

//    gold_subscription_amount: formatSubAmounts(goldSubscriptions),

//     gold_subscription_start_date:
//       goldSubscriptions.length > 0
//         ? isoDate(
//             goldSubscriptions
//               .map((s) => s.startDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(a) - new Date(b))[0],
//           )
//         : "-",
//     gold_subscription_end_date:
//       goldSubscriptions.length > 0
//         ? isoDate(
//             goldSubscriptions
//               .map((s) => s.endDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(b) - new Date(a))[0],
//           )
//         : "-",
//     gold_next_due:
//       goldSubscriptions.length > 0
//         ? isoDate(
//             goldSubscriptions
//               .filter((s) => s.nextDueDate)
//               .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate))[0]
//               ?.nextDueDate,
//           )
//         : "-",
//   gold_sip_status:
//   activeGold.length > 0
//     ? tOr("sip_status_active", language, "active")
//     : goldSubscriptions.length > 0
//       ? tOr(`sip_status_${goldSubscriptions[0].status?.toLowerCase()}`, language, goldSubscriptions[0].status || "")
//       : "",

//     // Same as app-view-profile:
//     // total_save_gold_amount = CURRENT MARKET VALUE (grams x effective rate)
//     total_save_gold: totalGoldSaved.toFixed(4),
//     total_save_gold_amount: goldCurrentValue.toFixed(2),

//   silver_subscription_amount: formatSubAmounts(silverSubscriptions),
//     silver_subscription_start_date:
//       silverSubscriptions.length > 0
//         ? isoDate(
//             silverSubscriptions
//               .map((s) => s.startDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(a) - new Date(b))[0],
//           )
//         : "-",
//     silver_subscription_end_date:
//       silverSubscriptions.length > 0
//         ? isoDate(
//             silverSubscriptions
//               .map((s) => s.endDate)
//               .filter(Boolean)
//               .sort((a, b) => new Date(b) - new Date(a))[0],
//           )
//         : "-",
//     silver_next_due:
//       silverSubscriptions.length > 0
//         ? isoDate(
//             silverSubscriptions
//               .filter((s) => s.nextDueDate)
//               .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate))[0]
//               ?.nextDueDate,
//           )
//         : "-",
//    silver_sip_status:
//   activeSilver.length > 0
//     ? tOr("sip_status_active", language, "active")
//     : silverSubscriptions.length > 0
//       ? tOr(`sip_status_${silverSubscriptions[0].status?.toLowerCase()}`, language, silverSubscriptions[0].status || "")
//       : "",

//     total_save_silver: totalSilverSaved.toFixed(4),
//     total_save_silver_amount: silverCurrentValue.toFixed(2),

//     total_bonus_amount: totalBonusAmount.toFixed(2),
//     total_bonus: totalBonus.toFixed(4),

//     // ── Live value / You Saving ──────────────────────────────
//     live_gold_rate: liveGoldRate.toFixed(2), // base 24K
//     live_silver_rate: liveSilverRate.toFixed(2), // base silver
//    current_gold_carat: tOr(
//   `carat_${userGoldCarat.toLowerCase().replace(/\s+/g, "_")}`,  // "24k", "22k"
//   language,
//   userGoldCarat,
// ),
// current_silver_carat: tOr(
//   userSilverCarat === "Sterling" ? "carat_sterling_silver" : "carat_pure_silver",
//   language,
//   userSilverCarat,
// ),
//     current_effective_gold_rate: String(Math.round(effectiveGoldRate)),
//     current_effective_silver_rate: String(Math.round(effectiveSilverRate)),

//     gold_current_value: goldCurrentValue.toFixed(2),
//     silver_current_value: silverCurrentValue.toFixed(2),
//     current_gold_value: `₹${goldCurrentValue.toFixed(2)}`,
//     current_silver_value: `₹${silverCurrentValue.toFixed(2)}`,
//     total_current_value: totalCurrentValue.toFixed(2),
//     gold_pnl: goldPnL.toFixed(2),
//     silver_pnl: silverPnL.toFixed(2),
//     total_invested: totalInvested.toFixed(2), // amount actually invested
//     you_saving: totalCurrentValue.toFixed(2),
//     you_saving_profit: youSavingProfit.toFixed(2),

//     // Chit fields empty on digigold card
//     chit_status: "",
//     chit_start_date: "",
//     chit_maturity_date: "",
//     chit_lapse_date: "",
//     chit_next_due_date: "",
//     chit_next_due_amount: "",

//     id: "",
//   plan_name: tOr("plan_name_digigold_silver", language, "DigiGold/Silver"),
//     plan_amount: "",
//     show_referral_bonus: referralBonus.amount > 0 ? "1" : "0",
//     referral_bonus: referralBonus.amount.toFixed(2),
//     show_bonus_savings: totalBonusAmount > 0 ? "1" : "0",
//     passbook_number: "",

//     total_due: totalDue,
//     paid_due: paidDue,
//     paid_amount: paidAmount > 0 ? paidAmount.toFixed(2) : "",
//     paid_weight: paidWeight > 0 ? paidWeight.toFixed(4) : "",
//     paid_due_percentage: paidDuePercentage,

//     digigold_plan_name:
//   goldPlanNames.length > 0
//     ? goldPlanNames
//         .map((n) =>
//           tOr(
//             `plan_name_${n.trim().toLowerCase().replace(/\s+/g, "_")}`,
//             language,
//             n,
//           ),
//         )
//         .join(", ")
//     : tOr("plan_name_digigold", language, "DigiGold"),

// digisilver_plan_name:
//   silverPlanNames.length > 0
//     ? silverPlanNames
//         .map((n) =>
//           tOr(
//             `plan_name_${n.trim().toLowerCase().replace(/\s+/g, "_")}`,
//             language,
//             n,
//           ),
//         )
//         .join(", ")
//     : tOr("plan_name_digisilver", language, "DigiSilver"),
//   };

//   return [digiGoldCard, ...chitCards];
// }

router.post(
  "/homepage/references/category",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};

      const categories = await getHomepageReference("category", {
        limit,
        search,
      });

      return res.status(200).json({
        success: true,
        data: Array.isArray(categories) ? categories : [],
      });
    } catch (error) {
      console.error("List categories error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to load categories",
      });
    }
  },
);

// router.post(
//   "/homepage/references/product",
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

router.post(
  "/homepage/references/product",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", page = 1, limit = 20 } = req.body || {};

      const { list, pagination } = await fetchAppProductsList({
        page,
        limit,
        search,
      });

      return res.status(200).json({
        success: true,
        data: list,
        pagination,
      });
    } catch (error) {
      console.error("List products error:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to load products",
      });
    }
  },
);

router.post(
  "/homepage/references/product-group",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};

      const groups = await getHomepageReference("productGroup", {
        limit,
        search,
      });

      return res.status(200).json({
        success: true,
        data: Array.isArray(groups) ? groups : [],
      });
    } catch (error) {
      console.error("List product groups error:", error);

      return res.status(500).json({
        success: false,
        message: "Failed to load product groups",
      });
    }
  },
);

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
/**
 * Get category by ID
 */
async function getCategoryById(id) {
  try {
    const result = await getProductCategories();

    const categories = result?.data || result?.categories || result || [];

    if (!Array.isArray(categories)) {
      return null;
    }

    return (
      categories.find(
        (category) =>
          String(category.id) === String(id) ||
          String(category.category_id) === String(id),
      ) || null
    );
  } catch (error) {
    console.error("getCategoryById error:", error);
    return null;
  }
}

// async function testExternalApis() {
//   try {
//     console.log("Categories:", await getProductCategories());
//     console.log("Product Groups:", await getProductGroups());
//     console.log("Product Models:", await getProductModel());
//     console.log("Products:", await getProductList());
//   } catch (error) {
//     console.error("External API test failed:", error);
//   }
// }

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

router.post("/homepage/sections/list", requireAdminAuth, async (req, res) => {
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
      prisma.amigoMobileHomepageSection.findMany({
        where,
        orderBy: {
          sortOrder: "asc",
        },
        skip: (pageNumber - 1) * limitNumber,
        take: limitNumber,
      }),

      prisma.amigoMobileHomepageSection.count({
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
});

/* =========================================================
   ADMIN - GET SINGLE SECTION
   POST /api/mobileapp/homepage/sections/get
========================================================= */

router.post("/homepage/sections/get", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Section id is required",
      });
    }

    const section = await prisma.amigoMobileHomepageSection.findUnique({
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
});

/* =========================================================
   ADMIN - CREATE SECTION
   POST /api/mobileapp/homepage/sections/create
========================================================= */

router.post("/homepage/sections/create", requireAdminAuth, async (req, res) => {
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

    const existing = await prisma.amigoMobileHomepageSection.findUnique({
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

    const section = await prisma.amigoMobileHomepageSection.create({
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
});

/* =========================================================
   ADMIN - UPDATE SECTION
   POST /api/mobileapp/homepage/sections/update
========================================================= */

router.post("/homepage/sections/update", requireAdminAuth, async (req, res) => {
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

    const existing = await prisma.amigoMobileHomepageSection.findUnique({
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

    const updated = await prisma.amigoMobileHomepageSection.update({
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
});

/* =========================================================
   ADMIN - DELETE SECTION
   POST /api/mobileapp/homepage/sections/delete
========================================================= */

router.post("/homepage/sections/delete", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Section id is required",
      });
    }

    const existing = await prisma.amigoMobileHomepageSection.findUnique({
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

    await prisma.amigoMobileHomepageSection.delete({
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
});

/* =========================================================
   ADMIN - TOGGLE SECTION
   POST /api/mobileapp/homepage/sections/toggle
========================================================= */

router.post("/homepage/sections/toggle", requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.body?.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Section id is required",
      });
    }

    const existing = await prisma.amigoMobileHomepageSection.findUnique({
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

    const updated = await prisma.amigoMobileHomepageSection.update({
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
});

// ── Language JSON loader ──────────────────────────────────────
/*
 * ============================================================
 * I18N SETUP (module level, keep next to your other requires)
 * ============================================================
 */

const SUPPORTED_LANGS = ["en", "ta", "hi", "ma", "ka", "te", "ar"];
const langTranslations = {};

for (const lang of SUPPORTED_LANGS) {
  const filePath = path.join(__dirname, "../lang/translation", `${lang}.json`);
  try {
    langTranslations[lang] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.warn(`[i18n] Missing or invalid: ${lang}.json (${filePath})`);
    langTranslations[lang] = {};
  }
}

/* "ta-IN", "TA", "ta,en;q=0.9" -> "ta". Unknown -> "en" */
function normalizeLang(raw) {
  const l = String(raw || "en")
    .toLowerCase()
    .split(/[-_,;]/)[0]
    .trim();
  return SUPPORTED_LANGS.includes(l) ? l : "en";
}

/* Translate a key. Falls back to English, then to the key itself. */
function t(key, lang = "en") {
  const val = langTranslations[lang]?.[key];
  if (val === undefined && lang !== "en") {
    console.warn(`[i18n] missing "${key}" for "${lang}"`);
  }
  return val ?? langTranslations.en?.[key] ?? key;
}

/* Translate a key, but return `fallback` (e.g. DB text) if key does not exist. */
function tOr(key, lang, fallback = "") {
  const val = langTranslations[lang]?.[key] ?? langTranslations.en?.[key];
  return val !== undefined ? val : fallback;
}

/*
 * Resolve a DB value that may be a plain string OR an object of
 * translations, e.g. { "en": "Rates", "ta": "விலை" }
 */
function L(value, lang) {
  // Case 1: multilang object from DB  { en: "...", ta: "..." }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
  }

  // Case 2: plain string — try to find a matching translation key
  if (typeof value === "string" && value.trim()) {
    // generate a lookup key from the string: "Today's Rates" → "today_s_rates"
    const autoKey = value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const translated =
      langTranslations[lang]?.[autoKey] ?? langTranslations[lang]?.[value];
    if (translated !== undefined) return translated;

    // fallback to English translation or original string
    return langTranslations.en?.[autoKey] ?? value;
  }

  return value ?? "";
}

/*
 * Section name -> translation key (add the keys to every lang JSON).
 * If the key is missing in the JSON, the DB title is used instead.
 */
const SECTION_TITLE_KEYS = {
  // existing entries +
  rates: "today_rates",
  plans: "our_plans",
  products: "products",
  company_info: "company_info",
  social_connect_data: "connect_with_us",
  user_reviews: "customer_reviews",
  banner: "banner",
  icon_data: "icon_data",
  quickpay: "quick_pay",
  gift_card: "gift_card",
  chit_card_banner: "chit_card_banner",
  discover: "discover",
  locate_us: "locate_us",
  categories_data: "categories",
  gallery: "gallery",
};

/*
 * ============================================================
 * GENERIC HELPERS
 * ============================================================
 */

function parseJson(value, fallback = {}) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function getMediaType(url) {
  const u = String(url || "")
    .split("?")[0]
    .toLowerCase();
  if (!u) return "";
  if (/\.(mp4|webm|mov)$/.test(u)) return "video";
  if (u.endsWith(".gif")) return "gif";
  return "image";
}

function cleanSectionName(section) {
  const raw = String(section?.sectionType || section?.sectionKey || "")
    .trim()
    .toLowerCase();

  // rates_1787048546134 -> rates
  const withoutTimestamp = raw.replace(/_\d+$/, "");

  const SECTION_ALIASES = {
    price_drop_data: "price_drop_data",
    rates: "rates",
    metal_rate_section: "rates",
    gold_price_data: "rates",
    banner: "banner",
    banners: "banner",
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
    community: "community",
    contest_banner: "contest_banner",   // ← ADD
    coupon_list: "coupon_list",
    christmas_offer: "christmas_offer",
    two_image_section: "two_image_section",
    coupons: "coupon_list",
  };

  return (
    SECTION_ALIASES[withoutTimestamp] ||
    SECTION_ALIASES[raw] ||
    withoutTimestamp
  );
}

function getSectionBg(customData) {
  const parsed = parseJson(customData, {});
  return parsed?.bg || { type: "color", value: "#ffffff" };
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
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed?.items)) return parsed.items;
  if (Array.isArray(parsed?.data?.items)) return parsed.data.items;
  return [];
}

function fmtDate(d) {
  return d ? new Date(d).toISOString().replace("T", " ").substring(0, 19) : "";
}

/*
 * ============================================================
 * ROUTE
 * ============================================================
 */

async function getProductDetail(productItemId) {
  try {
    const response = await fetchWithTimeout(
      "https://dhanbill.dhandigigold.com/api/?url=app-product-details",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: process.env.ICSPRO_API_KEY,
          product_id: productItemId,
        }),
      },
    );
    const result = JSON.parse(await response.text());
    if (result?.text !== "Success") return null;
    return result?.data?.product_detail || null;
  } catch (err) {
    console.error("Wishlist product detail error:", productItemId, err.message);
    return null;
  }
}

async function buildWishlist(userId, { keepDiscount }) {
  const favourites = await prisma.amigoWishlist.findMany({
    where: { userId: String(userId) },
    orderBy: { id: "desc" },
  });

  const imageBase = process.env.PRODUCT_IMAGE_BASE_URL || "";

  const items = await Promise.all(
    favourites.map(async (fav) => {
      const productItemId = String(fav.pId); // ← pId is the ICS Pro string ID
      const product = await getProductDetail(productItemId);
      if (!product) return null;

      const discount = Number(product.discount || 0);
      const img = product.pro_img || product.product_image || "";

      return replaceNullEmpty({
        ...product,
        sale_price: String(product.sale_price ?? ""),
        reg_price: discount > 0 ? String(product.reg_price ?? "") : "",
        discount: keepDiscount ? String(product.discount ?? "") : "",
        pro_img: img ? `${imageBase}${img}` : "",
        ratings: "0",
        product_id: productItemId,
      });
    }),
  );

  return items.filter(Boolean);
}

const NOT_WISHLIST = {
  OR: [{ cartType: null }, { cartType: { not: "2" } }],
};
const EXCLUDED_NOTIFICATION_TYPES = [
  "login_acknowledgement",
  "payment_failed",
  "digigold_rate",
  "digigold_price_drop",
  "digigold_price_high",
  "Login OTP",
];

const HIDDEN_NOTIFICATION_TYPES = [
  "login_acknowledgement", "payment_failed", "digigold_rate",
  "digigold_price_drop", "digigold_price_high", "Login OTP", "mobile_popup",
];

async function getNotificationCount(userId) {
  return prisma.amigoMobilePushNotificationLog.count({
    where: {
      userId,
      seen: false,
      applicationType: "customer_application",
      OR: [
        { notificationType: { notIn: HIDDEN_NOTIFICATION_TYPES } },
        { notificationType: null },
      ],
    },
  });
}

const parseSource = (raw) => {
  let v = raw;
  for (let i = 0; i < 3 && typeof v === "string"; i++) {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  return v && typeof v === "object" ? v : null;
};

const getPlatform = async (req, userId) => {
  try {
    if (!userId) return null;

    const rows = await prisma.amigoUserActivity.findMany({
      where: { userId: Number(userId) },
      orderBy: { id: "desc" },
      take: 100,
      select: { source: true },
    });

    for (const r of rows) {
      const s = parseSource(r.source);
      const p = String(s?.platform || "")
        .trim()
        .toLowerCase();
      if (p) return p;

      const os = String(s?.os_version || "")
        .trim()
        .toLowerCase();
      if (os.startsWith("android")) return "android";
      if (os.startsWith("ios")) return "ios";
    }
    return null;
  } catch (e) {
    console.error("getPlatform failed:", e.message);
    return null; // on any error: treat as not Android, hide Contest
  }
};

const isContestNav = (nav) => {
  const v = nav && typeof nav === "object" ? (nav.id ?? nav.slug) : nav;
  return String(v || "")
    .toLowerCase()
    .includes("contest");
};
const { loadContestProgress } = require("./contestRoutes");

router.post("/app-home-page", async (req, res) => {
  try {
    const { user_id: id = null } = req.body || {};

    // Reads body, query, or Accept-Language header. Always a supported code.
    const language = normalizeLang(
      req.body?.lang ||
      req.body?.language ||
      req.query?.lang ||
      req.headers["accept-language"],
    );

    const sectionTitle = (section, name) => {
      const dbTitle = L(section.title, language);
      if (dbTitle && dbTitle.trim()) return dbTitle; // Always prioritize database title if present!

      const key = SECTION_TITLE_KEYS[name];
      return key ? tOr(key, language, name) : name;
    };

    const head = (section, name, bg) => ({
      section: name,
      title: sectionTitle(section, name),
      subtitle: L(section.subtitle, language),
      description: L(section.description, language),
      bg,
    });

    const user = id
      ? await prisma.amigoUsers.findUnique({
        where: { id: Number(id) },
        select: {
          created: true,
          fullName: true,
        },
      })
      : null;
    const showContest = true;

    const kycDetails = id
      ? await prisma.amigoUserKyc.findUnique({
        where: {
          userId: Number(id),
        },
      })
      : null;

    // Inside-app force KYC verification
    const kycVerificationNeeded =
      !kycDetails ||
        (
          String(kycDetails.kycVerified) === "2" &&
          String(kycDetails.kycVerificationMode) === "0"
        )
        ? "1"
        : "0";

    const [
      testAccount,
      sections,
      banners,
      mcxRates,
      plans,
      chitPlans,
      giftCards,
      bonusSettings,
      contestSettings,
      popupNotifications,
      applicationLinks,
      mobileContent,
      couponCodes,
      couponBonusSettings,
      navigation,
      galleries,
      reviews,
      cartCount, // ← add
      wishlistCount, // ← add
      notificationCount,
    ] = await Promise.all([
      id ? getTestAccount(id) : Promise.resolve(null),

      prisma.amigoMobileHomepageSection.findMany({
        where: { status: "1" },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),



      prisma.amigoMobileSlider.findMany({
        where: { status: "1" },
        orderBy: { id: "desc" },
      }),

      getMcxRates().catch((e) => {
        console.error("MCX rate fetch failed:", e.message);
        return null;
      }),

      prisma.plan.findMany({
        where: { status: { in: ["published", "active", "1"] } },
        orderBy: { id: "desc" },
        take: 20,
      }),

      prisma.amigoChitPlan.findMany({
        where: { status: { in: [1, 2] } },
        orderBy: { id: "desc" },
        take: 20,
      }),

      prisma.amigoGiftCardSettings.findMany({
        orderBy: { id: "desc" },
        take: 20,
      }),

      prisma.amigoBonusSettings.findMany({ orderBy: { id: "desc" }, take: 1 }),

      prisma.amigoContestSettings.findMany({
        where: { status: "1" },
        orderBy: { id: "desc" },
        take: 1,
      }),

      prisma.amigoPopupNotifications.findMany({
        orderBy: { id: "desc" },
        take: 1,
      }),

      prisma.amigoApplicationLinks.findMany({
        orderBy: { id: "desc" },
        take: 1,
      }),

      prisma.amigoMobileContentNew.findMany({
        orderBy: { id: "desc" },
        take: 1,
      }),
      // Coupon codes
      prisma.amigoCouponCode.findMany({
        include: {
          couponCategories: true,
          couponProducts: true,
          couponUsers: id
            ? { where: { userId: Number(id) } }
            : false,
        },
        orderBy: { id: "desc" },
      }),

      // DigiGold bonus settings
      prisma.amigoDigiOrderExtraBonusSettings.findMany({
        where: {
          status: { in: ["1", "active", "Active", "published"] },
        },
        orderBy: { id: "desc" },
      }),
      prisma.amigoNavigation.findMany({ orderBy: { id: "asc" } }),

      getGalleryList(),

      prisma.review.findMany({
        where: { status: true, rating: { gt: 3 } },
        orderBy: { created_at: "desc" },
      }),

      id
        ? prisma.amigoShoppingCarts.count({
          where: { userId: Number(id), ...NOT_WISHLIST },
        })
        : Promise.resolve(0), // cartCount

      id
        ? prisma.amigoShoppingCarts.count({
          where: { userId: Number(id), cartType: "2" },
        })
        : Promise.resolve(0), // wishlistCount

      id ? getNotificationCount(Number(id)) : Promise.resolve(0), // notificationCount
    ]);



    // Sections marked for test accounts are returned only to active test users.
    // All other homepage sections remain visible to every user.
   const isActiveTestAccount = testAccount?.isActive === true;
const visibleSections = sections.filter((section) => {
  const customData = parseJson(section.customData, {});
  return (
    customData?.topData?.testAccountEnabled !== true || isActiveTestAccount
  );
});

console.log("Visible Section: ", visibleSections);

    /*
     * ============================================================
     * MCX RATES
     * ============================================================
     */
    const goldRate24 = Number(mcxRates?.gold?.["24K"] || 0);
    const goldRate22 = Number(mcxRates?.gold?.["22K"] || 0);
    const pureSilverRate = Number(mcxRates?.silver || 0);
    const sterlingSilverRate = Number(mcxRates?.sterlingSilver || 0);

    /*
     * ============================================================
     * PLAN SERIALIZER (used by "plans" section)
     * ============================================================
     */

    const serializePlan = (plan, sel = null) => ({
      id: String(plan.id),
      plan_name:
        L(sel?.displayTitle, language) ||
        tOr(
          `plan_name_${String(plan.planName).trim().toLowerCase().replace(/\s+/g, "_")}`,
          language,
          plan.planName,
        ),
      plan_type: plan.planType,
      sub_interval: String(plan.subInterval || "1"),
      subscription_period: String(plan.subscriptionPeriodValue || "1"),
      currency: "₹",
      plan_amount_from: String(plan.amountFrom || "0"),
      plan_amount_to: String(plan.amountTo || "0"),
      quick_amount: Array.isArray(plan.quickAmounts)
        ? plan.quickAmounts.map(String).join(",")
        : String(plan.quickAmounts || ""),
      popular: Array.isArray(plan.popularAmounts)
        ? plan.popularAmounts.map(String).join(",")
        : String(plan.popularAmounts || ""),
      plan_gold_from: String(plan.weightFrom || plan.planGoldFrom || "0"),
      plan_gold_to: String(plan.weightTo || plan.planGoldTo || "0"),
      quick_gold: Array.isArray(plan.quickWeights)
        ? plan.quickWeights.map(String).join(",")
        : String(plan.quickWeights || ""),
      quick_silver: plan.quickSilver || null,
      status: plan.status,
      created: fmtDate(plan.createdAt),
      modified: fmtDate(plan.updatedAt),
      payment_plan_id: plan.paymentPlanId || "",
      subscription_plan: String(plan.subscriptionPlan || "0"),

      metal_type: plan.metalType,
      image: sel?.image || plan.image || plan.planImage || "",
      badge_text: plan.badgeText || plan.badge_text || "",
    });

    const serializedPlans = plans.map((p) => serializePlan(p));

    const serializedChitPlans = chitPlans.map((plan) => ({
      key: plan.key || plan.planType || plan.name || "",
      value: plan.value || plan.planName || plan.name || "",
    }));

    const homeSections = await Promise.all(
      visibleSections.map(async (section) => {
        const sectionName = cleanSectionName(section);
        const parsedCustomData = parseJson(section.customData, {});
        const sectionData = getSectionData(parsedCustomData);
        const sectionItems = getSectionItems(parsedCustomData);
        const bg = getSectionBg(parsedCustomData);

        const reference = await resolveSectionReference(section.customData);

        /* -------------------- PRICE DROP -------------------- */
        if (sectionName === "price_drop_data") {
          return {
            ...head(section, sectionName, bg),
            price_drop_data: {
              image: sectionData.image || parsedCustomData.image || "",
              title:
                L(sectionData.title, language) ||
                L(parsedCustomData.title, language) ||
                L(section.title, language) ||
                "",
              subtitle:
                L(sectionData.subtitle, language) ||
                L(parsedCustomData.subtitle, language) ||
                L(section.subtitle, language) ||
                "",
              is_show: sectionData.is_show ?? parsedCustomData.is_show ?? 1,
            },
          };
        }

        /* -------------------- RATES -------------------- */
        if (sectionName === "rates") {
          return {
            ...head(section, sectionName, bg),
            rates: {
              gold_rate: {
                "22_gold_rate": String(goldRate22 ?? 0),
                "24_gold_rate": String(goldRate24 ?? 0),
                image_url: sectionData.gold_image || "",
              },
              silver_rate: {
                silver_rate: String(pureSilverRate ?? 0),
                sterling_silver_rate: String(sterlingSilverRate ?? 0),
                image_url: sectionData.silver_image || "",
              },
            },
          };
        }

        /* -------------------- BANNER -------------------- */
        if (sectionName === "banner") {
        const items = banners
        .map((banner) => ({
              image: getBannerImageUrl(banner.image) || "",
              link: banner.link || "",
              navigation: banner.navigation || "",
              title: L(banner.title, language) || "",
              content: L(banner.content || banner.description, language) || "",
              button_text: L(
                banner.buttonValue || banner.button_value || banner.link || "",
                language,
              ),
            }));

          return { ...head(section, sectionName, bg), items };
        }

        /* -------------------- ICON DATA -------------------- */
        if (sectionName === "icon_data") {
          return {
            ...head(section, sectionName, bg),
icon_data: sectionItems
  .map((item) => ({
                key: item.key || "",
                title: tOr(item.key, language, L(item.title, language) || ""),
                image: item.image || "",
              })),
          };
        }

        /* -------------------- TWO IMAGE SECTION -------------------- */
        if (sectionName === "two_image_section") {
          const items = sectionItems
  .slice(0, 2)
  .map((item) => {
              const navValue =
                item.navigation && typeof item.navigation === "object"
                  ? item.navigation.id
                  : item.navigation;
              const url = item.media || item.image || "";

              return {
                image: url,
                media_type: getMediaType(url), // "image" | "gif" | "video"
                navigation: navValue || "",
                title: L(item.title, language) || "",
                sub_title: L(item.sub_title, language) || "",
              };
            });

          return {
            ...head(section, "two_image_section", bg),
            two_image_banner_data: items,
          };
        }

        /* -------------------- QUICK PAY -------------------- */
        if (sectionName === "quickpay") {
          const selectedPlans = Array.isArray(parsedCustomData?.data)
            ? parsedCustomData.data
            : parsedCustomData?.plans?.id
              ? [
                {
                  planId: parsedCustomData.plans.id,
                  displayTitle: "",
                  promoContent: "",
                  image: "",
                },
              ]
              : [];

          const quickpayItems = selectedPlans
            .map((sel) => {
              const dbPlan = plans.find(
                (p) => String(p.id) === String(sel.planId),
              );
              if (!dbPlan) return null;

              const isSubscription = dbPlan.planType === "subscription";
              const isStandard = dbPlan.planType === "standard";

              const purities = Array.isArray(dbPlan.purities)
                ? dbPlan.purities
                : [];
              const quickAmounts = Array.isArray(dbPlan.quickAmounts)
                ? dbPlan.quickAmounts.map(String)
                : [];
              const quickWeights = Array.isArray(dbPlan.quickWeights)
                ? dbPlan.quickWeights.map(String)
                : [];

              return {
                id: String(dbPlan.id),
                plan_name: L(sel.displayTitle, language) || dbPlan.planName,
                description: L(sel.promoContent, language) || "",
                image: sel.image || dbPlan.image || dbPlan.planImage || "",
                plan_type: dbPlan.planType,
                plan_mode: dbPlan.planMode,
                metal_type: dbPlan.metalType,
                status: dbPlan.status,
                purities,
                plan_amount_from: String(dbPlan.amountFrom || "0"),
                plan_amount_to: String(dbPlan.amountTo || "0"),
                quick_amount: quickAmounts.join(","),
                popular: Array.isArray(dbPlan.popularAmounts)
                  ? dbPlan.popularAmounts.map(String).join(",")
                  : String(dbPlan.popularAmounts || ""),
                plan_gold_from: String(dbPlan.weightFrom || "0"),
                plan_gold_to: String(dbPlan.weightTo || "0"),
                quick_gold: quickWeights.join(","),

                ...(isSubscription && {
                  sub_interval: String(dbPlan.subInterval || "1"),
                  subscription_period: String(
                    dbPlan.subscriptionPeriodValue || "1",
                  ),
                  subscription_unit: dbPlan.subscriptionPeriodUnit || "month",
                }),

                ...(isStandard && { is_quick_saving: true }),

                currency: dbPlan.currency || "₹",
                payment_plan_id: dbPlan.paymentPlanId || "",
                subscription_plan: String(dbPlan.subscriptionPlan || "0"),

                badge_text: dbPlan.badgeText || dbPlan.badge_text || "",
                created: fmtDate(dbPlan.createdAt),
                modified: fmtDate(dbPlan.updatedAt),
              };
            })
            .filter(Boolean);

          const quickSavings = quickpayItems.filter(
            (p) => p.plan_type === "standard",
          );

          // ── Live price for quickpay ──
          // const fmtRate = (n) =>
          //   Number(n || 0).toLocaleString("en-IN", {
          //     maximumFractionDigits: 2,
          //   });

          // ── Live price for quickpay ──
          const fmtRate = (n) =>
            Number(n || 0).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            });

          const metal = String(quickSavings[0]?.metal_type || "").toLowerCase();
          const isSilver = metal.includes("silver");

          const liveRateValue = isSilver ? pureSilverRate : goldRate24;
          const isRateDown = isSilver
            ? !!mcxRates?.silverRateDown
            : !!mcxRates?.goldRateDown;

          return {
            ...head(section, sectionName, bg),
            quickpay: quickSavings[0]
              ? {
                ...quickSavings[0],
                plan_name: tOr(
                  `plan_name_${String(quickSavings[0].plan_name).trim().toLowerCase().replace(/\s+/g, "_")}`,
                  language,
                  quickSavings[0].plan_name,
                ),
                description: tOr(
                  "quickpay_description",
                  language,
                  quickSavings[0].description,
                ),
                live_label: tOr("live_price_label", language, "Live Price:"),
                live_value: `${fmtRate(liveRateValue)}/Gm`,
                increased_live: !isRateDown,
              }
              : null,
          };
        }

        /* -------------------- USER CARD SLIDER -------------------- */
        if (sectionName === "user_card_slider_data") {
          const userCardSliderData = await getUserCardSliderData(
            id,
            bg,
            sectionTitle(section, sectionName),
            L(section.subtitle, language),
            L(section.description, language),
            language, // ✅ pass language
          );

          return {
            ...head(section, sectionName, bg),
            user_card_slider_data: userCardSliderData,
          };
        }

        /* -------------------- PLANS -------------------- */
        if (sectionName === "plans") {
          const topData =
            parsedCustomData?.topData &&
              typeof parsedCustomData.topData === "object"
              ? parsedCustomData.topData
              : {};

          const selectedItems = Array.isArray(parsedCustomData?.items)
            ? parsedCustomData.items
            : Array.isArray(parsedCustomData?.data)
              ? parsedCustomData.data
              : [];

          const filteredPlans =
            selectedItems.length > 0
              ? selectedItems
                .map((sel) => {
                  const dbPlan = plans.find(
                    (p) => String(p.id) === String(sel.id),
                  );
                  return dbPlan ? serializePlan(dbPlan, sel) : null;
                })
                .filter(Boolean)
              : serializedPlans;

          // ── Separate by plan_type ──
          const standardPlans = filteredPlans.filter(
            (p) => p.plan_type === "standard",
          );
          const subscriptionPlans = filteredPlans.filter(
            (p) => p.plan_type === "subscription",
          );

          return {
            ...head(section, sectionName, bg),
            digi_sec_top_head: L(topData.digi_sec_top_head, language) || "",
            digi_sec_top_content:
              L(topData.digi_sec_top_content, language) || "",
            digi_sec_btm_head: L(topData.digi_sec_btm_head, language) || "",
            digi_sec_btm_content:
              L(topData.digi_sec_btm_content, language) || "",
            plans: {
              standard: standardPlans,
              subscription: subscriptionPlans,
            },
            chit_plans: serializedChitPlans,
            chit_count: parsedCustomData.chit_count ?? 0,
          };
        }

        /* -------------------- GIFT CARD -------------------- */
        if (sectionName === "gift_card") {
          const image =
            parsedCustomData?.image ||
            parsedCustomData?.data?.image ||
            parsedCustomData?.items?.[0]?.image ||
            parsedCustomData?.gift_card?.image ||
            sectionData?.image ||
            "";

          return {
            ...head(section, sectionName, bg),
            gift_card: { image },
          };
        }

        /* -------------------- CHIT CARD BANNER -------------------- */
        if (sectionName === "chit_card_banner") {
          const rawData = Array.isArray(parsedCustomData?.data)
            ? parsedCustomData.data
            : [];

          const hydratedBanners = rawData.map((promo) => ({
            id: promo.planId,
            title: L(promo.displayTitle, language) || "",
            content: L(promo.promoContent, language) || "",
            bg_color: promo.bgColor || "#ffffff",
            text_color: promo.textColor || "#000000",
            image: promo.bannerImage || promo.image || "",
            navigation: "chit_plan_details",
          }));

          return {
            ...head(section, sectionName, bg),
            chit_card_banner: hydratedBanners,
          };
        }

        /* -------------------- PRODUCTS -------------------- */
        if (sectionName === "products") {
          return {
            ...head(section, sectionName, bg),
            subtitle: tOr(
              "view_all",
              language,
              L(section.subtitle, language) || "",
            ),
            products: sectionItems.map((item) => {
              const rawName = L(item._name, language) || "";
              const rawCat = L(item._group, language) || "";
              const nameKey = rawName.trim().toLowerCase().replace(/\s+/g, "_");
              const catKey = rawCat.trim().toLowerCase().replace(/\s+/g, "_");
              return {
                is_wishlisted: 0,
                product_id: item._id || "",
                sku: item._sku || "",
                product_name: tOr(nameKey, language, rawName),
                sale_price: String(item._salePrice || ""),
                reg_price: String(item._regPrice || ""),
                weight: String(item._weight || ""),
                pro_img: item._image || "",
                cat_name: tOr(catKey, language, rawCat),
              };
            }),
          };
        }

        /* -------------------- CATEGORIES -------------------- */
        if (sectionName === "categories_data") {
          return {
            ...head(section, sectionName, bg),
            items: sectionItems.map((item) => ({
              key: item.key || "",
              name: L(item.name, language) || "",
              image: item.image || "",
              description: L(item.description, language) || "",
            })),
          };
        }

        /* -------------------- DISCOVER -------------------- */
        if (sectionName === "discover") {
          return {
            ...head(section, sectionName, bg),
            discover: sectionItems.map((item) => ({
              title: L(item.title, language) || "",
              content: L(item.content, language) || "",
              image: item.image || "",
            })),
          };
        }

        /* -------------------- COMPANY INFO -------------------- */
        if (sectionName === "company_info") {
          return {
            ...head(section, sectionName, bg),
            company_info: {
              title:
                L(sectionData.title, language) ||
                tOr(
                  "company_name",
                  language,
                  sectionTitle(section, sectionName),
                ),
              content:
                L(sectionData.content, language) ||
                L(section.description, language) ||
                tOr("company_about_content", language, ""),
              image: sectionData.image ?? "",
            },
          };
        }

        /* -------------------- LOCATE US -------------------- */
        if (sectionName === "locate_us") {
          return {
            ...head(section, sectionName, bg),
            locate_us: {
              title:
                L(sectionData.title, language) ||
                sectionTitle(section, sectionName),
              subtitle:
                L(sectionData.subtitle, language) ||
                L(section.subtitle, language) ||
                "",
              content:
                L(sectionData.content, language) ||
                L(section.description, language) ||
                "",
              image: sectionData.image ?? "",
            },
          };
        }

        /* -------------------- USER REVIEWS -------------------- */
        //       if (sectionName === "user_reviews") {
        //   const baseImageUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");
        //   const DEFAULT_IMG = `${baseImageUrl}/api/uploads/no-user-image.png`;

        //   const resolveImage = (url) => {
        //     const u = String(url || "").trim();
        //     if (!u) return null;
        //     return u.startsWith("http") ? u : `${baseImageUrl}/${u.replace(/^\/+/, "")}`;
        //   };

        //   const toSentenceCase = (str) => {
        //   const s = String(str || "").trim().toLowerCase();
        //   if (!s) return "";
        //   // capitalize first letter, and the first letter after . ! ? (+ spaces/newlines)
        //   return s.replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) => m.toUpperCase());
        // };

        //   const fmtReviewDate = (d) => {
        //     if (!d) return "";
        //     const dt = new Date(d);
        //     if (isNaN(dt)) return String(d);
        //     return dt
        //       .toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
        //       .split("/")
        //       .join("-");
        //   };

        //   // 1) App user reviews (linked by customer_id)
        //   const appReviewsRaw = await prisma.amigoReviews.findMany({
        //     where: { status: 1 },
        //     orderBy: { id: "desc" },
        //     take: 20,
        //   });
        //   const appReviews = appReviewsRaw.filter((r) => Number(r.rating) > 3).slice(0, 10);

        //   const customerIds = [
        //     ...new Set(appReviews.map((r) => Number(r.customerId)).filter(Boolean)),
        //   ];
        //   const reviewUsers = customerIds.length
        //     ? await prisma.amigoUsers.findMany({
        //         where: { id: { in: customerIds } },
        //         select: { id: true, fullName: true, profilePicture: true },
        //       })
        //     : [];
        //   const userById = new Map(reviewUsers.map((u) => [Number(u.id), u]));

        //   const appList = appReviews.map((r) => {
        //     const u = userById.get(Number(r.customerId));
        //     return {
        //       user_name: u?.fullName || null,
        //       image: resolveImage(u?.profilePicture) || DEFAULT_IMG,
        //        feedback: toSentenceCase(r.feedback) || "",
        //       rating: Number(r.rating).toFixed(1),
        //       created: fmtReviewDate(r.created),
        //     };
        //   });

        //   // 2) Testimonials (reviews table): user picture by name -> review image -> default
        //   const revNames = [
        //     ...new Set(reviews.map((r) => String(r.name || "").trim()).filter(Boolean)),
        //   ];
        //   const nameUsers = revNames.length
        //     ? await prisma.amigoUsers.findMany({
        //         where: {
        //           OR: revNames.map((n) => ({
        //             fullName: { equals: n, mode: "insensitive" },
        //           })),
        //         },
        //         select: { fullName: true, profilePicture: true },
        //       })
        //     : [];

        //   const picByName = new Map();
        //   for (const u of nameUsers) {
        //     const k = String(u.fullName || "").trim().toLowerCase();
        //     if (u.profilePicture && !picByName.has(k)) {
        //       picByName.set(k, u.profilePicture);
        //     }
        //   }
        //   const picFor = (name) =>
        //     picByName.get(String(name || "").trim().toLowerCase());

        //   const adminList = reviews.map((r) => ({
        //     user_name: r.name || null,
        //     image:
        //       resolveImage(picFor(r.name)) || // 1. user profile picture
        //       resolveImage(r.user_image_url) || // 2. review image
        //       DEFAULT_IMG, // 3. default
        //   feedback: toSentenceCase(r.review_content) || "",
        //     rating: Number(r.rating).toFixed(1),
        //     created: fmtReviewDate(r.created_at),
        //   }));

        //   const allReviews = [...appList, ...adminList].slice(0, 10);

        //   const totalRatings = allReviews.length
        //     ? (
        //         allReviews.reduce((s, r) => s + Number(r.rating), 0) / allReviews.length
        //       ).toFixed(1)
        //     : "0.0";

        //   // 3) Logged-in user's own review (app-submit-feedback saves to `reviews` by name)
        //   let myReview = null;
        //   if (id && user?.fullName) {
        //     const mine = await prisma.review.findFirst({
        //       where: { name: user.fullName, status: true },
        //       orderBy: { created_at: "desc" },
        //     });
        //     if (mine) {
        //       const me = await prisma.amigoUsers.findUnique({
        //         where: { id: Number(id) },
        //         select: { profilePicture: true },
        //       });
        //       myReview = {
        //         user_name: mine.name || null,
        //         image:
        //           resolveImage(me?.profilePicture) ||
        //           resolveImage(mine.user_image_url) ||
        //           DEFAULT_IMG,
        //      feedback: toSentenceCase(mine.review_content) || "",
        //         rating: Number(mine.rating).toFixed(1),
        //         created: fmtReviewDate(mine.created_at),
        //       };
        //     }
        //   }

        //   return {
        //     ...head(section, sectionName, bg),
        //     user_reviews: {
        //       title: t("customer_reviews", language),
        //       reviews: allReviews,
        //       myReview,
        //       button_text: t("update_review", language),
        //       summary: {
        //         totalReviews: String(allReviews.length),
        //         totalRatings,
        //       },
        //     },
        //   };
        // }

        /* -------------------- USER REVIEWS -------------------- */
        if (sectionName === "user_reviews") {
          const baseImageUrl = (process.env.BASE_URL || "").replace(/\/+$/, "");
          const DEFAULT_IMG = `${baseImageUrl}/api/uploads/no-user-image.png`;
          const MALE_IMG = `${baseImageUrl}/api/uploads/male.png`;
          const FEMALE_IMG = `${baseImageUrl}/api/uploads/female.png`;

          const resolveImage = (url) => {
            const u = String(url || "").trim();
            if (!u) return null;
            return u.startsWith("http")
              ? u
              : `${baseImageUrl}/${u.replace(/^\/+/, "")}`;
          };

          const genderImage = (g) => {
            const v = String(g || "")
              .trim()
              .toLowerCase();
            if (v === "male" || v === "m") return MALE_IMG;
            if (v === "female" || v === "f") return FEMALE_IMG;
            return null;
          };

          // gender image → profile / review picture → default
          const pickImage = (gender, ...pics) =>
            genderImage(gender) ||
            pics.map(resolveImage).find(Boolean) ||
            DEFAULT_IMG;

          const toSentenceCase = (str) => {
            const s = String(str || "")
              .trim()
              .toLowerCase();
            if (!s) return "";
            return s.replace(/(^\s*[a-z])|([.!?]\s+[a-z])/g, (m) =>
              m.toUpperCase(),
            );
          };

          const fmtReviewDate = (d) => {
            if (!d) return "";
            const dt = new Date(d);
            if (isNaN(dt)) return String(d);
            return dt
              .toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })
              .split("/")
              .join("-");
          };

          const keyOf = (name) =>
            String(name || "")
              .trim()
              .toLowerCase();

          // ── 1) App user reviews (linked by customer_id) ──────────────────────
          const appReviewsRaw = await prisma.amigoReviews.findMany({
            where: { status: 1 },
            orderBy: { id: "desc" },
          });
          const appReviews = appReviewsRaw.filter((r) => Number(r.rating) > 3);

          const customerIds = [
            ...new Set(
              appReviews.map((r) => Number(r.customerId)).filter(Boolean),
            ),
          ];

          const [reviewUsers, reviewProfiles] = customerIds.length
            ? await Promise.all([
              prisma.amigoUsers.findMany({
                where: { id: { in: customerIds } },
                select: { id: true, fullName: true, profilePicture: true },
              }),
              prisma.amigoUserProfile.findMany({
                where: { userId: { in: customerIds } },
                select: { userId: true, gender: true },
              }),
            ])
            : [[], []];

          const userById = new Map(reviewUsers.map((u) => [Number(u.id), u]));
          const genderById = new Map(
            reviewProfiles.map((p) => [Number(p.userId), p.gender]),
          );

          const appList = appReviews.map((r) => {
            const cid = Number(r.customerId);
            const u = userById.get(cid);
            return {
              user_name: u?.fullName || null,
              image: pickImage(genderById.get(cid), u?.profilePicture),
              feedback: toSentenceCase(r.feedback) || "",
              rating: Number(r.rating).toFixed(1),
              created: fmtReviewDate(r.created),
            };
          });

          // ── 2) Testimonials (reviews table), matched to users by name ────────
          const revNames = [
            ...new Set(
              reviews.map((r) => String(r.name || "").trim()).filter(Boolean),
            ),
          ];

          const nameUsers = revNames.length
            ? await prisma.amigoUsers.findMany({
              where: {
                OR: revNames.map((n) => ({
                  fullName: { equals: n, mode: "insensitive" },
                })),
              },
              select: { id: true, fullName: true, profilePicture: true },
            })
            : [];

          const picByName = new Map();
          const idByName = new Map();
          for (const u of nameUsers) {
            const k = keyOf(u.fullName);
            if (!idByName.has(k)) idByName.set(k, Number(u.id));
            if (u.profilePicture && !picByName.has(k)) {
              picByName.set(k, u.profilePicture);
            }
          }

          const nameProfiles = idByName.size
            ? await prisma.amigoUserProfile.findMany({
              where: { userId: { in: [...idByName.values()] } },
              select: { userId: true, gender: true },
            })
            : [];
          const genderByUserId = new Map(
            nameProfiles.map((p) => [Number(p.userId), p.gender]),
          );

          const adminList = reviews.map((r) => ({
            user_name: r.name || null,
            image: pickImage(
              genderByUserId.get(idByName.get(keyOf(r.name))),
              picByName.get(keyOf(r.name)), // user profile picture
              r.user_image_url, // review image
            ),
            feedback: toSentenceCase(r.review_content) || "",
            rating: Number(r.rating).toFixed(1),
            created: fmtReviewDate(r.created_at),
          }));

          // all reviews, no limit
          const allReviews = [...appList, ...adminList];

          const totalRatings = allReviews.length
            ? (
              allReviews.reduce((s, r) => s + Number(r.rating), 0) /
              allReviews.length
            ).toFixed(1)
            : "0.0";

          // ── 3) Logged-in user's own review ───────────────────────────────────
          let myReview = null;
          if (id && user?.fullName) {
            const mine = await prisma.review.findFirst({
              where: { name: user.fullName, status: true },
              orderBy: { created_at: "desc" },
            });
            if (mine) {
              const [me, myProfile] = await Promise.all([
                prisma.amigoUsers.findUnique({
                  where: { id: Number(id) },
                  select: { profilePicture: true },
                }),
                prisma.amigoUserProfile.findUnique({
                  where: { userId: Number(id) },
                  select: { gender: true },
                }),
              ]);

              myReview = {
                user_name: mine.name || null,
                image: pickImage(
                  myProfile?.gender,
                  me?.profilePicture,
                  mine.user_image_url,
                ),
                feedback: toSentenceCase(mine.review_content) || "",
                rating: Number(mine.rating).toFixed(1),
                created: fmtReviewDate(mine.created_at),
              };
            }
          }

          return {
            ...head(section, sectionName, bg),
            user_reviews: {
              title: t("customer_reviews", language),
              reviews: allReviews,
              myReview,
              button_text: t("update_review", language),
              summary: {
                totalReviews: String(allReviews.length),
                totalRatings,
              },
            },
          };
        }



        if (sectionName === "contact_data") {
          const topData = parsedCustomData?.topData || {};
          const itemsList =
            sectionItems.length > 0
              ? sectionItems
              : parsedCustomData?.items || [];

          return {
            ...head(section, "contact_data", bg),
            contact_data: {
              title: L(section.title, language) || "",
              subtitle: L(section.subtitle, language) || "",
              image: topData.image || sectionData.image || "",
              button_text: L(topData.button_text, language) || "Contact Now",
              button_key: topData.button_key || "contact-us",
              items: itemsList.map((item) => ({
                title: L(item.title, language) || "",
                subtitle: L(item.subtitle, language) || "",
                image: item.image || "",
                link: item.link || "",
                type: item.type || "",
              })),
            },
          };
        }

        /* -------------------- CHIT SCHEME -------------------- */
        if (sectionName === "chit_scheme") {
          const targets = Array.isArray(sectionData.amounts)
            ? sectionData.amounts.map(String)
            : [];

          const popular = sectionData.popularAmount
            ? String(sectionData.popularAmount)
            : "";

          const rupee = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

          return {
            ...head(section, "wedding_chit_section", bg),
            wedding_chit_section: {
              image_url: sectionData.image || "",
              currency: "₹",                                  // added                                      // raw, unchanged: ["100","500",...]
              targets: targets.map(rupee),            // added: ["₹100","₹500","₹1,000",...]
              popular,                                        // raw, unchanged
              popular_display: popular ? rupee(popular) : "", // added: "₹500"
              title: L(sectionData.title, language) || L(section.title, language) || "",
              subtitle: L(sectionData.subtitle, language) || L(section.subtitle, language) || "",
              button_text: L(sectionData.buttonText, language) || "Start Saving",
              button_color: sectionData.buttonColor || "#1E40AF",
              aspect_ratio: 1.5,
              plan_group_id: sectionData.planId ? Number(sectionData.planId) : null,
              nominee_detail_required: false,
              basic_detail_required: false,
            },
          };
        }

        /* -------------------- SOCIAL CONNECT -------------------- */
        if (sectionName === "social_connect_data") {
          const socialData = Array.isArray(sectionItems) ? sectionItems : [];

          return {
            ...head(section, sectionName, bg),
            social_connect_data: socialData.map((item) => ({
              key: item.key || "",
              link: item.link || "",
              image: item.image || "",
            })),
          };
        }

        /* -------------------- CART QUANTITY -------------------- */
        if (sectionName === "cartquantity") {
          return {
            ...head(section, sectionName, bg),
            count: sectionData.count ?? parsedCustomData.count ?? "0",
          };
        }

        /* -------------------- GALLERY -------------------- */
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

          return { ...head(section, sectionName, bg), gallery: orderedGallery };
        }

        /* -------------------- UNIFIED GRID -------------------- */
        if (sectionName === "unified_grid") {
          const selectedItems = Array.isArray(parsedCustomData?.data)
            ? parsedCustomData.data
            : [];

          return {
            section: "categories_data",
            title: sectionTitle(section, "categories_data"),
            subtitle: L(section.subtitle, language),
            bg,
            items: selectedItems.map((item) => ({
              id: item._id,
              type: item._type,
              title: L(item.displayTitle, language),
              image: item.displayImage,
              explore: L(item.buttonText, language),
              navigation_target:
                item._type === "product_category"
                  ? "category_details"
                  : "group_details",
            })),
          };
        }

        // if (sectionName === "community") {
        //   return {
        //     ...head(section, "community", bg),
        //     community: {
        //       image: sectionData.image || "",
        //       title: L(sectionData.title, language) || "",
        //       subtitle: L(sectionData.subtitle, language) || "",
        //       link: sectionData.link || "",
        //       button_text: L(sectionData.button_text, language) || "Join Now",
        //       colors: Array.isArray(sectionData.colors)
        //         ? sectionData.colors
        //         : [],
        //     },
        //   };
        // }

        /* -------------------- COUPON LIST -------------------- */

        if (sectionName === "coupon_list") {
          const now = new Date();

          const coupons = [
            ...couponBonusSettings
              .filter((b) => {
                if (b.fromDate && new Date(b.fromDate) > now) return false;

                if (b.toDate) {
                  const endDate = new Date(b.toDate);
                  endDate.setHours(23, 59, 59, 999);
                  if (endDate < now) return false;
                }

                return true;
              })
              .map((b) => {
                const metal = String(b.metalType || "gold").toLowerCase();

                return {
                  id: String(b.id),
                  title: `₹${Number(b.bonusAmount).toLocaleString("en-IN")}`,
                  sub_title: `Extra ${metal}`,
                  content:
                    b.description ||
                    `Minimum ${metal} purchase of ₹${Number(
                      b.minimumOrderAmount
                    ).toLocaleString("en-IN")}`,
                  button_text: "Apply",
                  name: b.label || `BONUS${b.id}`,
                  key: `${metal}_${b.id}`,
                  type: metal,
                  navigation: "offer_list",
                };
              }),

            ...couponCodes
              .filter((c) => {
                if (Number(c.status) !== 0) return false;
                if (c.fromDate && new Date(c.fromDate) > now) return false;

                if (c.toDate) {
                  const endDate = new Date(c.toDate);
                  endDate.setHours(23, 59, 59, 999);
                  if (endDate < now) return false;
                }

                const scope = String(c.customerScope || "ALL").toUpperCase();

                return scope === "ALL" || !!c.couponUsers?.length;
              })
              .map((c) => ({
                id: String(c.id),
                title:
                  Number(c.discountType) === 2
                    ? `${Number(c.priceValue)}%`
                    : `₹${Number(c.priceValue).toLocaleString("en-IN")}`,
                sub_title: "Special offer",
                content: c.description || "Exclusive coupon offer",
                button_text: "Apply",
                name: c.couponLabel || "",
                key: `coupon_${c.id}`,
                type: "coupon",
                navigation: "offer_list",
              })),
          ];

          return {
            ...head(section, sectionName, bg),

            coupon_list: {
              title:
                L(sectionData.title, language) ||
                "Offers For You",

              subtitle:
                L(sectionData.subtitle, language) ||
                "Limited time",

              coupons,
            },
          };
        }

        if (sectionName === "community") {
          // Format & normalize colors to always return an array with '#'
          const rawColors = sectionData.colors || parsedCustomData.colors || [];
          let colorArray = [];

          if (Array.isArray(rawColors)) {
            colorArray = rawColors;
          } else if (typeof rawColors === "string") {
            // Splits by comma, space, or newline
            colorArray = rawColors.trim().split(/[\s,]+/);
          }

          const formattedColors = colorArray
            .map((c) => String(c || "").trim())
            .filter(Boolean)
            .map((c) => (c.startsWith("#") ? c : `#${c}`));

          return {
            ...head(section, "community", bg),
            community: {
              image: sectionData.image || "",
              title: L(sectionData.title, language) || "",
              subtitle: L(sectionData.subtitle, language) || "",
              link: sectionData.link || "",
              button_text: L(sectionData.button_text, language) || "Join Now",
              colors: formattedColors,
            },
          };
        }

        /* -------------------- SLOGAN -------------------- */
        /* -------------------- SLOGAN -------------------- */
        if (sectionName === "slogan") {
          return {
            ...head(section, sectionName, bg),
            slogan: {
              title:
                L(sectionData.title, language) ||
                L(section.title, language) ||
                "",
              text_color: sectionData.text_color || "#000000",
            },
          };
        }

        /* -------------------- CHRISTMAS OFFER -------------------- */
      // ------------------------------------------------------------------
// In the home router file, at the top:
//   const { loadContestProgress } = require("./contest");   // adjust the path
//
// In /app-home-page, REPLACE the whole  if (sectionName === "christmas_offer") { ... }  block
// with this one.
//
// Optional keys in the section's custom_data (data):
//   contest_id            pin one contest (otherwise the latest published MULTIPLE contest)
//   santa_img, santa_walk_img, santa_reward_img, gift_img, tree_img, bottom_santa_img
//   and any of the text keys used below (each can be a translated object)
// ------------------------------------------------------------------

if (sectionName === "christmas_offer") {
  const d = sectionData;
  const text = (key, fallback) => L(d[key], language) || fallback;

  /* ---- 1) The user has started saving: return christmas_progress only ---- */
  if (id) {
    const found = await loadContestProgress(Number(id), d.contest_id?.id || d.contest_id || null);

    if (found) {
      const { progress: p } = found;
      const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
      const ord = (n) => ordinals[n - 1] || `${n}th`;
      const saved = p.savedDays.length;

      let message;
      if (p.completed) {
        message = text("completed_message", "You completed all your savings!\nYour special Christmas surprise is ready.");
      } else if (p.failed) {
        message = text("failed_message", "You missed a day.\nBetter luck next time!");
      } else if (saved <= 1) {
        message = text("first_message", "First saving completed and get one\nstep closer to a special Christmas surprise!");
      } else {
        message = `Your ${ord(saved)} savings is complete!\nSanta is taking his next little step towards your gift.`;
      }

      return {
        ...head(section, sectionName, bg),
        christmas_progress: {
          is_started: true,
          is_saved_today: p.savedToday,
          is_completed: p.completed,
          is_failed: p.failed,
          saved_days: p.savedDays,
          missed_days: p.missedDays,

          offer_text: `Day-${String(p.dayNo).padStart(2, "0")} Offer is live`,
          message,
          saved_title: text("saved_title", "Saved Today"),
          saved_subtitle: text("saved_subtitle", "Come back tomorrow"),
          save_button_text: text("save_button_text", "Save Today"),
          reward_button_text: text("reward_button_text", "View My Reward"),

          sheet_day_text: `Day ${p.dayNo} of ${p.total}`,
          sheet_title: p.completed
            ? text("sheet_title_done", "Your Christmas Surprise is Ready!")
            : p.dayNo === 1
              ? text("sheet_title_first", "Your Christmas Journey Begins!")
              : text("sheet_title_next", "Your Christmas Journey Continues!"),
          sheet_subtitle: text("sheet_subtitle", `Save for ${p.total} days and unlock a special Christmas surprise.`),
          progress_label: text("progress_label", "Journey Progress"),
          progress_text: `${saved} / ${p.total} Days Completed`,

          santa_img: d.santa_img || d.santa_image || "",
          santa_walk_img: d.santa_walk_img || "",
          santa_reward_img: d.santa_reward_img || "",
          gift_img: d.gift_img || "",
          tree_img: d.tree_img || d.tree_image || "",
          bottom_santa_img: d.bottom_santa_img || "",
        },
      };
    }
  }

  /* ---- 2) Not started yet: the usual christmas_offer card ---- */
  const colors = (value, fallback) => {
    const list = (Array.isArray(value) ? value : String(value || "").split(/[\s,]+/))
      .map((c) => String(c || "").trim())
      .filter(Boolean)
      .map((c) => (c.startsWith("#") ? c : `#${c}`));
    return list.length ? list : fallback;
  };
  const navValue =
    d.navigation && typeof d.navigation === "object" ? d.navigation.id : d.navigation;

  return {
    ...head(section, sectionName, bg),
    christmas_offer: {
      title: text("title", "Christmas Coin Offer"),
      start_date_text: text("start_date_text", "Starts 15 December 2026"),
      start_date_time: d.start_date_time || "2026-12-15T00:00:00+05:30",
      countdown_title: text("countdown_title", "Offer starts in"),
      days_label: text("days_label", "Days"),
      hours_label: text("hours_label", "Hours"),
      mins_label: text("mins_label", "Mins"),
      secs_label: text("secs_label", "Secs"),
      content: text("content", "After 10 days of continuous saving, you will be eligible for this offer."),
      highlight_text: text("highlight_text", "10 days"),
      reward_title: text("reward_title", "You will get"),
      or_text: text("or_text", "or"),
      gold_img: d.gold_img || "",
      gold_label: text("gold_label", "Gold coin"),
      silver_img: d.silver_img || "",
      silver_label: text("silver_label", "Silver coin"),
      santa_image: d.santa_image || "",
      tree_image: d.tree_image || "",
      bg_start_color: d.bg_start_color || "#0B525B",
      bg_end_color: d.bg_end_color || "#023A42",
      text_color: d.text_color || "#FFFFFF",
      accent_color: d.accent_color || "#F6E58D",
      wire_color: d.wire_color || "#021F24",
      cap_color: d.cap_color || "#E0A93B",
      light_colors: colors(d.light_colors, ["#FFE98A", "#FF6B6B", "#6FFFE9", "#FFB703"]),
      timer_colors: colors(d.timer_colors, ["#FFE98A", "#FF5C8A", "#5CE1E6", "#F4A02C"]),
      button_text: text("button_text", "Start Saving"),
      button_color: d.button_color || "#F6E58D",
      button_text_color: d.button_text_color || "#023A42",
      navigation: navValue || "save-gold",
    },
  };
}
        /* -------------------- CONTEST BANNER -------------------- */
        if (sectionName === "contest_banner") {
          const navValue =
            typeof sectionData.navigation === "object"
              ? sectionData.navigation?.id
              : sectionData.navigation;

          const navItem = navigation.find(
            (n) => n.slug === navValue || String(n.id) === String(navValue),
          );

          return {
            ...head(section, sectionName, bg),
            contest_banner: {
              image: sectionData.image || "",
              navigation: navValue || "",
              navigation_name: navItem?.name || "",
              navigation_slug: navItem?.slug || navValue || "",
              value: sectionData.value || "",
            },
          };
        }

        return {
          ...head(section, sectionName, bg),
          [sectionName]: sectionItems.length > 0 ? sectionItems : sectionData,
        };
      }),
    );

    /*
     * ============================================================
     * FINAL RESPONSE
     * ============================================================
     */

    return res.status(200).json({
      success: true,
      text: "Success",
      message: "Home fetched successfully",
      data: {
        id: id ? String(id) : null,
        language,
        show_review_popup: "0",
        cart_count: String(cartCount),
        wish_list_count: String(wishlistCount),
        user_notification_count: String(notificationCount), // add
        home_sections: homeSections,
      },
      maintenance: false,
    });
  } catch (error) {
    console.error("Mobile homepage error:", error);

    return res.status(500).json({
      success: false,
      text: "Error",
      message: error.message,
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
      maintenance: false,
    });
  }
});

router.post(
  "/chit-plan/gift-card-options",
  requireAdminAuth,
  async (req, res) => {
    try {
      const { search = "", limit = 50 } = req.body || {};

      const where = {};

      if (search?.trim()) {
        where.title = {
          contains: search.trim(),
          mode: "insensitive",
        };
      }

      const giftCards = await prisma.amigoGiftCardSettings.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: Number(limit) || 50,
        select: {
          id: true,
          title: true,
          defaultAmount: true,
          images: true,
        },
      });

      const options = giftCards.map((g) => ({
        value: String(g.id),
        label: g.title || `Gift Card #${g.id}`,
        amount: g.defaultAmount || "0",
        image: g.images?.[0] ? getImageUrl(g.images[0]) : null,
      }));

      return res.status(200).json({
        success: true,
        data: options,
      });
    } catch (err) {
      console.error("chit-plan/gift-card-options error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch gift card options.",
      });
    }
  },
);

module.exports = router;