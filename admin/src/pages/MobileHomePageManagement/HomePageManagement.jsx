import { useState, useRef, useEffect, useCallback } from "react";
import {
  GripVertical,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  Plus,
  Image as ImageIcon,
  Search,
  Loader2,
  Check,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

const SECTIONS_BASE = `${GetbaseUrl_Url("")}homepage/sections`;

const ENDPOINTS = {
  list: `${SECTIONS_BASE}/list`,
  get: `${SECTIONS_BASE}/get`,
  create: `${SECTIONS_BASE}/create`,
  update: `${SECTIONS_BASE}/update`,
  delete: `${SECTIONS_BASE}/delete`,
  toggle: `${SECTIONS_BASE}/toggle`,
  uploadImage: `${SECTIONS_BASE}/upload-image`,
  banners: `${GetbaseUrl_Url("")}listmobile-sliders`,
  gallery: `${GetbaseUrl_Url("")}gallery-list`,
  reviews: `${GetbaseUrl_Url("")}review-list`,
  references: {
    product: `${GetbaseUrl_Url("")}homepage/references/product`,
    product_group: `${GetbaseUrl_Url("")}homepage/references/product-group`,
    product_category: `${GetbaseUrl_Url("")}homepage/references/category`,
    category_products: `${GetbaseUrl_Url("")}homepage/references/category-products`,
  },
};

// MASTER LIST: Add types here to make them repeatable
const MULTI_USE_TYPES = new Set([
  "custom_block",
  "product",
  "product_category",
  "products",
  "categories_data",
  "unified_grid", // <--- Master registration
  "single_banner",
  "slogan", // ⬅️ add
  "community", // 👈 ADD THIS
  "contact_data",
  "chit_scheme",
   "icon_data", // ⬅️ ADD THIS
    "contest_banner",   // ← ADD
]);



async function apiPost(url, body) {
  const token = localStorage.getItem("token");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body || {}),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.message || "Request failed");
  return result;
}

async function uploadSectionImage(file, desiredFilename) {
  const token = localStorage.getItem("token");
  const fd = new FormData();
  fd.append("image", file);
  if (desiredFilename) fd.append("filename", desiredFilename);
  const res = await fetch(ENDPOINTS.uploadImage, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.message || "Image upload failed");
  return result.data;
}

async function fetchBanners() {
  const token = localStorage.getItem("token");
  const res = await fetch(ENDPOINTS.banners, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ page: 1, limit: 100 }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.message || "Failed to fetch banners");
  let list = [];
  if (Array.isArray(result?.data)) list = result.data;
  else if (Array.isArray(result?.data?.data)) list = result.data.data;
  else if (Array.isArray(result?.data?.sliders)) list = result.data.sliders;
  else if (Array.isArray(result?.sliders)) list = result.sliders;
  return list;
}

async function fetchGalleryList() {
  const token = localStorage.getItem("token");

  const res = await fetch(ENDPOINTS.gallery, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ page: 1, limit: 100 }),
  });

  const result = await res.json();
  if (!res.ok) {
    throw new Error(result?.message || "Failed to load gallery");
  }
  const galleries = Array.isArray(result?.data) ? result.data : [];
  return galleries.map((item) => ({
    ...item,
    id: String(item.id ?? ""),
    file_size:
      item.file_size !== null && item.file_size !== undefined
        ? String(item.file_size)
        : null,
  }));
}

async function fetchReviewList() {
  const token = localStorage.getItem("token");
  const res = await fetch(ENDPOINTS.reviews, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({}),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result?.message || "Failed to load reviews");
  const reviews = Array.isArray(result?.data) ? result.data : [];
  return reviews.map((item) => ({
    ...item,
    id: String(item.id ?? ""),
  }));
}

function getReferenceId(item) {
  // Priority 1: explicit Group/Category IDs
  const id =
    item?.product_group_id ??
    item?.productGroupId ??
    item?.group_id ??
    item?.category_id ??
    item?.categoryId ??
    item?.category_group_id;
  if (id) return String(id);

  // Priority 2: Product Model ID
  if (item?.model?._id) return String(item.model._id);
  return String(item?.id ?? item?._id ?? item?.value ?? "");
}

function getReferenceName(item) {
  // Priority 1: Group/Category names
  const name =
    item?.productGroupName ??
    item?.product_group_name ??
    item?.group_name ??
    item?.categoryName ??
    item?.category_name ??
    item?.category_group_name;
  if (name) return name;

  // Priority 2: Product Model name
  if (item?.model?.modelName) return item.model.modelName;
  return item?.name ?? item?.title ?? item?.label ?? `#${getReferenceId(item)}`;
}

function getReferenceImage(item) {
  // Priority 1: Group/Category images
  const img =
    item?.productGroupImage ??
    item?.group_image ??
    item?.categoryImage ??
    item?.category_image;
  if (img) return img;

  // Priority 2: Product Model image
  if (item?.model?.imageUrl) return item.model.imageUrl;
  return item?.image ?? item?.image_url ?? "";
}

function getReferenceGroup(item) {
  return (
    item?.category?.categoryName ?? item?.productGroup?.productGroupName ?? null
  );
}

function deepFindArray(obj, depth = 0) {
  if (depth > 4 || obj === null || typeof obj !== "object") return null;
  if (Array.isArray(obj)) {
    if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null)
      return obj;
    return null;
  }
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (
      Array.isArray(val) &&
      val.length > 0 &&
      typeof val[0] === "object" &&
      val[0] !== null
    )
      return val;
  }
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val && typeof val === "object") {
      const found = deepFindArray(val, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function extractReferenceList(result) {
  const candidates = [
    result?.data,
    result?.data?.data,
    result?.data?.products,
    result?.data?.product,
    result?.data?.productGroups,
    result?.data?.product_groups,
    result?.data?.groups,
    result?.data?.categories,
    result?.data?.category,
    result?.data?.rows,
    result?.data?.list,
    result?.data?.items,
    result?.products,
    result?.productGroups,
    result?.product_groups,
    result?.groups,
    result?.categories,
    result?.category,
    result?.rows,
    result?.list,
    result?.items,
    result?.result,
  ];
  for (const value of candidates) {
    if (Array.isArray(value)) return value;
  }
  const found = deepFindArray(result);
  if (found) return found;
  return [];
}

// async function fetchReferenceList(refType, search = "") {
//   const url = ENDPOINTS.references[refType];
//   if (!url) throw new Error("Invalid reference type");
//   const token = localStorage.getItem("token");
//   const res = await fetch(url, {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json",
//       Accept: "application/json",
//       ...(token ? { Authorization: `Bearer ${token}` } : {}),
//     },
//     body: JSON.stringify({ page: 1, limit: 500, search }),
//   });
//   const result = await res.json();
//   if (!res.ok) throw new Error(result?.message || `Failed to load ${refType}`);
//   const list = extractReferenceList(result)
//     .map((item) => ({
//       ...item,
//       _id: String(getReferenceId(item) ?? ""),
//       _name: String(getReferenceName(item)),
//       _image: getReferenceImage(item),
//       _group: getReferenceGroup(item) ?? "",
//     }))
//     .filter((item) => item._id);
//   if (list.length === 0) {
//     console.warn(
//       `[fetchReferenceList] "${refType}" returned no usable items. Raw response:`,
//       result,
//     );
//   }
//   return list;
// }

async function fetchProductsWithPagination(page = 1, search = "") {
  const token = localStorage.getItem("token");
  const res = await fetch(ENDPOINTS.references.product, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ page, limit: 20, search }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result?.message || "Failed to load products");
  
  const list = (Array.isArray(result?.data) ? result.data : []).map((item) => ({
    ...item,
    _id: String(item._id || item.id),
    _name: String(item._name || item.name),
    _image: item._image || item.image || "",
    _group: item._group || item.category?.categoryName || "General",
  }));

  return {
    list,
    hasMore: Boolean(result?.pagination?.hasMore),
  };
}

async function fetchCategoryProducts(categoryId) {
  const token = localStorage.getItem("token");
  const res = await fetch(ENDPOINTS.references.category_products, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ categoryId }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result?.message || "Failed to load products");
  return extractReferenceList(result).map((item) => ({
    ...item,
    _id: String(getReferenceId(item) ?? ""),
    _name: String(getReferenceName(item)),
    _image: getReferenceImage(item),
    _group: getReferenceGroup(item) ?? "",
  }));
}

async function fetchPurityOptions() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("purity-list"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  const json = await res.json();
  const data = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
      ? json.data
      : [];
  return data.map((p) => ({
    id: String(p.id ?? p.purity_id ?? p.value),
    name: p.name ?? p.purity_name ?? p.label ?? `Purity #${p.id ?? ""}`,
  }));
}

async function fetchPlanOptions() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("plan-list"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data.map((p) => ({
    id: String(p.id),
    name: p.planName ?? p.plan_name ?? `Plan #${p.id}`,
    metal_type: p.metalType ?? p.metal_type ?? "", // ✅ check camelCase first
  }));
}

async function fetchStandardPlans() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("plan-list"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ plan_type: "standard" }),
  });
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data.map((p) => ({
    id: String(p.id),
    name: p.plan_name ?? p.planName ?? `Plan #${p.id}`,
    metalType: p.metalType ?? p.metal_type ?? "",
  }));
}
// After fetchStandardPlans function, add these two:

async function fetchGiftCardOptions() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("chit-plan/gift-card-options"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ limit: 100 }),
  });
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data.map((g) => ({
    id: String(g.value),
    name: g.label ?? `Gift Card #${g.value}`,
  }));
}

async function fetchChitPlanOptions() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("chit-plan/list"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ limit: 100, status: 0 }),
  });
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data.map((p) => ({
    id: String(p.id),
    name: p.planName ?? p.planType ?? `Plan #${p.id}`,
  }));
}


async function fetchNavigationOptions() {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url("list-all-navigation"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  });
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data.map((n) => ({
    id: String(n.slug || n.id),
    name: n.name || n.slug || `#${n.id}`,
  }));
}

async function fetchContestOptions() {
  const res = await apiPost(GetbaseUrl_Url("contest-list"), { limit: 100 });
  return (res.data || []).map((c) => ({
    id: String(c.id),
    name: `${c.title} (ID: ${c.id}, ${c.paymentMode || "ONE_TIME"})`,
  }));
}
const ASYNC_SOURCES = {
  purity: fetchPurityOptions,
  category: () => fetchReferenceList("product_category"),
  plan: fetchPlanOptions,
  standard_plan: () => fetchStandardPlans(),
  gift_card: fetchGiftCardOptions, // ✅ add this
  chit_plan: fetchChitPlanOptions, // ✅ add this
        navigation:     fetchNavigationOptions,   // ← ADD
  contest: fetchContestOptions,
};

function resolveImageUrl(url) {
  if (!url) return "";
  if (
    /^https?:\/\//i.test(url) ||
    url.startsWith("data:") ||
    url.startsWith("blob:")
  )
    return url;
  const base = GetbaseUrl_Url("").replace(/\/+$/, "");
  const path = url.startsWith("/") ? url : `/${url}`;
  return `${base}${path}`;
}

function RemoteThumb({ src, alt, className, iconSize = 16 }) {
  const [errored, setErrored] = useState(false);
  const resolved = resolveImageUrl(src);
  useEffect(() => {
    setErrored(false);
  }, [src]);
  if (!resolved || errored) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-gray-100`}
      >
        <ImageIcon size={iconSize} className="text-gray-300" />
      </div>
    );
  }
  return (
    <img
      src={resolved}
      alt={alt || ""}
      className={className}
      onError={() => setErrored(true)}
    />
  );
}

function serializeBigInt(value) {
  if (typeof value === "bigint") return Number(value);
  return value;
}

function normalizeBanner(banner) {
  return {
    id: serializeBigInt(
      banner.id ??
      banner.slider_id ??
      banner.sliderId ??
      banner.banner_id ??
      banner.bannerId,
    ),
    title: banner.title || "",
    description: banner.description || banner.content || "",
    image: banner.image || banner.image_url || banner.imageUrl || "",
    type: banner.type || "",
    link: banner.link || "",
    navigation: banner.navigation || "",
    bgColor: banner.bgColor || banner.bg_color || "",
    textColor: banner.textColor || banner.text_color || "",
    buttonBgColor: banner.buttonBgColor || banner.button_bg_color || "",
    buttonTextColor: banner.buttonTextColor || banner.button_text_color || "",
    status: String(banner.status ?? "1"),
    created: banner.created || null,
  };
}

const FIELD_INPUT_CLASS =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

const REFERENCE_OPTIONS = [
  { key: "product", label: "Product" },
  { key: "product_group", label: "Product Group" },
  { key: "product_category", label: "Product Category" },
];

const REFERENCE_FIELD = {
  key: "reference",
  label: "Link To (optional)",
  type: "reference",
};

/* =========================================================
   SECTION SCHEMA
========================================================= */

const SECTION_SCHEMA = {
  products: {
    key: "products",
    label: "Products",
    description: "Homepage product listing — select multiple products",
    dataType: "productPicker", // ← special type handled separately
    fields: [],
  },

  // categories_data: {
  //   key: "categories_data",
  //   label: "Categories",
  //   description: "Homepage product categories",
  //   dataType: "list",
  //   cardLabel: "Category",
  //   fields: [
  //     REFERENCE_FIELD,
  //     { key: "key",         label: "Key",         type: "text"     },
  //     { key: "name",        label: "Name",        type: "text"     },
  //     { key: "explore", label: "explore", type: "text" },
  //     { key: "image",       label: "Image",       type: "image"    },
  //   ],
  // },

  unified_grid: {
    key: "unified_grid",
    label: "Categories / Groups Grid",
    description:
      "Select up to 4 Categories or Product Groups to display in a grid",
    dataType: "unifiedPicker",
    fields: [],
  },

  two_image_section: {
  key: "two_image_section",
  label: "Two Image Banner",
  description: "Two cards with image, GIF or video, title, sub title and navigation",
  dataType: "list",
  cardLabel: "Banner",
  maxItems: 2,
  fields: [
    { key: "media", label: "Image / GIF / Video", type: "media" },
    { key: "title", label: "Title", type: "text" },
    { key: "sub_title", label: "Sub Title", type: "text" },
    { key: "navigation", label: "Navigation", type: "asyncSingleSelect", source: "navigation" },
  ],
},

  single_banner: {
    key: "single_Banner",
    label: "single-Banner",
    description: "upload images for banner",
    dataType: "single",
    fields: [
      { key: "image", label: "Image", type: "image" },
      { key: "navigation", label: "Navigation", type: "text" },
    ],
  },

  coupon_list: {
  key: "coupon_list",
  label: "Coupon List",
  description: "Offers for you: shows active bonus coupons",
  dataType: "single",
  fields: [
    { key: "limit", label: "Max coupons", type: "number" },
    { key: "button_text", label: "Button Text", type: "text" },
    { key: "navigation", label: "Navigation", type: "asyncSingleSelect", source: "navigation" },
  ],
},

contest_banner: {
  key: "contest_banner",
  label: "Contest Banner",
  description: "Contest banner with image, navigation and value",
  dataType: "single",
  fields: [
    { key: "image",      label: "Image",      type: "image"            },
    {
      key:    "navigation",
      label:  "Navigation",
      type:   "asyncSingleSelect",
      source: "navigation",
    },
    { key: "value",      label: "Value",      type: "text"             },
  ],
},
  christmas_offer: {
    key: "christmas_offer",
    label: "Christmas Offer",
    description: "Festive offer card with countdown, coin rewards and button",
    dataType: "single",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "start_date_text", label: "Start Date Text", type: "text" },
      { key: "start_date_time", label: "Start Date & Time (IST)", type: "datetime" },
      { key: "countdown_title", label: "Countdown Title", type: "text" },
      { key: "days_label", label: "Days Label", type: "text" },
      { key: "hours_label", label: "Hours Label", type: "text" },
      { key: "mins_label", label: "Mins Label", type: "text" },
      { key: "secs_label", label: "Secs Label", type: "text" },
      { key: "content", label: "Content", type: "textarea" },
      { key: "highlight_text", label: "Highlight Text (must appear in Content)", type: "text" },
      { key: "reward_title", label: "Reward Title", type: "text" },
      { key: "or_text", label: "Or Text", type: "text" },
      { key: "gold_img", label: "Gold Coin Image", type: "image" },
      { key: "gold_label", label: "Gold Label", type: "text" },
      { key: "silver_img", label: "Silver Coin Image", type: "image" },
      { key: "silver_label", label: "Silver Label", type: "text" },
      { key: "santa_image", label: "Santa Image", type: "image" },
      { key: "tree_image", label: "Tree Image", type: "image" },
     { key: "contest_id", label: "Contest", type: "asyncSingleSelect", source: "contest" },
      { key: "santa_walk_img", label: "Santa Walking Image", type: "image" },
      { key: "santa_reward_img", label: "Santa Reward Image", type: "image" },
      { key: "gift_img", label: "Gift Image", type: "image" },
      { key: "bottom_santa_img", label: "Bottom Santa Image (GIF)", type: "image" },
      { key: "bg_start_color", label: "Bg Start Color", type: "color" },
      { key: "bg_end_color", label: "Bg End Color", type: "color" },
      { key: "text_color", label: "Text Color", type: "color" },
      { key: "accent_color", label: "Accent Color", type: "color" },
      { key: "wire_color", label: "Wire Color", type: "color" },
      { key: "cap_color", label: "Cap Color", type: "color" },
      { key: "light_colors", label: "Light Colors", type: "colorList" },
      { key: "timer_colors", label: "Timer Colors", type: "colorList" },
      { key: "button_text", label: "Button Text", type: "text" },
      { key: "button_color", label: "Button Color", type: "color" },
      { key: "button_text_color", label: "Button Text Color", type: "color" },
      { key: "navigation", label: "Navigation", type: "asyncSingleSelect", source: "navigation" },
    ],
  },

  slogan: {
    key: "slogan",
    label: "Slogan",
    description: "Slogan text with custom title and text color",
    dataType: "single",
    fields: [
      { key: "title", label: "Slogan Title", type: "text" },
      { key: "text_color", label: "Text Color", type: "color" },
    ],
  },

  price_drop_data: {
    key: "gold_price_data",
    label: "Price Drop",
    description: "Gold price drop callout card",
    dataType: "single",
    fields: [
      { key: "image", label: "Image", type: "image" },
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
      { key: "is_show", label: "Show", type: "number" },
    ],
  },

  rates: {
    key: "rates",
    label: "Rates",
    description: "Gold and silver rates",
    dataType: "single",
    fields: [
      { key: "gold_image", label: "Gold Image", type: "image" },
      { key: "silver_image", label: "Silver Image", type: "image" },
    ],
  },

  gallery: {
    key: "gallery",
    label: "Gallery",
    description: "Select items from the media gallery",
    dataType: "galleryPicker", // Changed from 'list'
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
    ],
  },

  banner: {
    key: "banner",
    label: "Banner",
    description: "Select existing banners and arrange their homepage order",
    dataType: "list",
    cardLabel: "Banner",
    isBannerSelector: true,
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
      { key: "description", label: "Description", type: "text" },
    ],
  },

  icon_data: {
    key: "icon_data",
    label: "Quick Action Icons",
    description: "Row of shortcut icons",
    dataType: "list",
    cardLabel: "Icon",
    fields: [
      { key: "key", label: "Key", type: "text" },
      { key: "title", label: "Title", type: "text" },
      { key: "image", label: "Icon Image", type: "image" },
    ],
  },

  quickpay: {
    key: "quickpay",
    label: "Quick Pay",
    description: "Quick payment plan",
    dataType: "quickPayPicker",
    fields: [
      {
        key: "plans",
        label: "Quick Pay Plans",
        type: "asyncSingleSelect",
        source: "standard_plan",
      },
    ],
  },

  user_card_slider_data: {
    key: "user_card_slider_data",
    label: "User Card Slider",
    description: "User DigiGold/Silver card slider",
    dataType: "list",
    cardLabel: "User Card",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
      { key: "image", label: "Icon Image", type: "image" },
    ],
  },

  plans: {
    key: "plans",
    label: "Plans",
    description: "DigiGold savings plans and chit plans",
    dataType: "planPicker",
    topFields: [
      { key: "digi_sec_top_head", label: "Top Heading", type: "text" },
      { key: "digi_sec_top_content", label: "Top Content", type: "textarea" },
      { key: "digi_sec_btm_head", label: "Bottom Heading", type: "text" },
      {
        key: "digi_sec_btm_content",
        label: "Bottom Content",
        type: "textarea",
      },
    ],
  },

  chit_card_banner: {
    key: "chit_card_banner",
    label: "Chit Card Banner",
    description: "Chit savings promotional banners",
    dataType: "chitPicker",
    // cardLabel: "Chit Banner",
    // fields: [
    //   { key: "title",      label: "Title",      type: "text"     },
    //   { key: "content",    label: "Content",    type: "textarea" },
    //   { key: "color",      label: "Text Color", type: "text"     },
    //   { key: "image",      label: "Image",      type: "image"    },
    //   { key: "chit_count", label: "Chit Count", type: "number"   },
    //   REFERENCE_FIELD,
    // ],


    
  },

  chit_scheme: {
    key: "chit_scheme",
    label: "Chit Scheme Banner",
    description: "Display chit scheme with amounts, popular badge, and button",
    dataType: "chitSchemePicker",
    fields: [],
  },
  
  gift_card: {
    key: "gift_card",
    label: "Gift Card",
    description: "Select a gift card from existing records",
    dataType: "giftCardPicker",
  },

  discover: {
    key: "discover",
    label: "Discover",
    description: "Feature highlight cards",
    dataType: "list",
    cardLabel: "Feature",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "content", label: "Content", type: "textarea" },
      { key: "image", label: "Image", type: "image" },
    ],
  },

  company_info: {
    key: "company_info",
    label: "Company Info",
    description: "Company information section",
    dataType: "single",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "content", label: "Content", type: "textarea" },
      { key: "image", label: "Image", type: "image" },
    ],
  },

  locate_us: {
    key: "locate_us",
    label: "Locate Us",
    description: "Company location information",
    dataType: "single",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
      { key: "content", label: "Address", type: "textarea" },
      { key: "image", label: "Image", type: "image" },
    ],
  },

  user_reviews: {
    key: "user_reviews",
    label: "User Reviews",
    description: "Customer reviews and rating summary",
    dataType: "reviewPicker",
    fields: [],
  },

  // contact_data: {
  //   key: "contact_data",
  //   label: "Contact Us",
  //   description: "Support contact information",
  //   dataType: "single",
  //   fields: [
  //     { key: "title", label: "Title", type: "text" },
  //     { key: "subtitle", label: "Subtitle", type: "text" },
  //     { key: "image", label: "Image", type: "image" },
  //   ],
  // },

  // ✅ 1. Upgraded Contact Us (Top Fields + Repeatable Cards)
  contact_data: {
    key: "contact_data",
    label: "Contact Us",
    description: "Support contact information with contact methods",
    dataType: "list",
    cardLabel: "Contact Method",
    topFields: [
      { key: "button_text", label: "Button Text", type: "text" },
      { key: "button_key", label: "Button Key / Route", type: "text" },
      { key: "image", label: "Banner Image", type: "image" },
    ],
    fields: [
      { key: "title", label: "Title (e.g. Call Us)", type: "text" },
      {
        key: "subtitle",
        label: "Subtitle (e.g. +91 9876543210)",
        type: "text",
      },
      { key: "image", label: "Icon Image", type: "image" },
      { key: "link", label: "Link (e.g. tel:... or mailto:...)", type: "text" },
      {
        key: "type",
        label: "Type (e.g. phone, email, whatsapp)",
        type: "text",
      },
    ],
  },

  // ✅ 2. New Community Section
  community: {
    key: "community",
    label: "Community",
    description: "Join our community section with link and custom colors",
    dataType: "single",
    fields: [
      { key: "image", label: "Banner Image", type: "image" },
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle", type: "text" },
      { key: "link", label: "Link URL", type: "text" },
      { key: "button_text", label: "Button Text", type: "text" },
      { key: "colors", label: "Colors", type: "colorList" },
    ],
  },

  social_connect_data: {
    key: "social_connect_data",
    label: "Social Links",
    description: "Social media links",
    dataType: "list",
    cardLabel: "Social Link",
    fields: [
      { key: "key", label: "Platform", type: "text" },
      { key: "link", label: "Link", type: "url" },
      { key: "image", label: "Icon Image", type: "image" },
    ],
  },
};

const CHRISTMAS_OFFER_DEFAULTS = {
  "title": "Christmas Coin Offer",
  "start_date_text": "Starts 15 December 2026",
  "start_date_time": "2026-12-15T00:00:00+05:30",
  "countdown_title": "Offer starts in",
  "days_label": "Days",
  "hours_label": "Hours",
  "mins_label": "Mins",
  "secs_label": "Secs",
  "content": "After 10 days of continuous saving, you will be eligible for this offer.",
  "highlight_text": "10 days",
  "reward_title": "You will get",
  "or_text": "or",
  "gold_img": "",
  "gold_label": "Gold coin",
  "silver_img": "",
  "silver_label": "Silver coin",
  "santa_image": "",
  "tree_image": "",
  "bg_start_color": "#0B525B",
  "bg_end_color": "#023A42",
  "text_color": "#FFFFFF",
  "accent_color": "#F6E58D",
  "wire_color": "#021F24",
  "cap_color": "#E0A93B",
  "light_colors": [
    "#FFE98A",
    "#FF6B6B",
    "#6FFFE9",
    "#FFB703"
  ],
  "timer_colors": [
    "#FFE98A",
    "#FF5C8A",
    "#5CE1E6",
    "#F4A02C"
  ],
  "button_text": "Start Saving",
  "button_color": "#F6E58D",
  "button_text_color": "#023A42",
  "navigation": {
    "id": "save-gold",
    "name": "save-gold"
  }
};

const DEFAULT_CUSTOM_DATA = (type) => {
  const schema = SECTION_SCHEMA[type];
  let data;
  if (schema?.dataType === "list") data = [];
  else if (schema?.dataType === "productPicker")
    data = []; // products = flat array of picked items
  else if (schema?.dataType === "galleryPicker") data = [];
  else if (schema?.dataType === "reviewPicker") data = [];
  else data = {};
  if (type === "christmas_offer") data = { ...CHRISTMAS_OFFER_DEFAULTS };
  return { bg: { type: "color", value: "#ffffff" }, topData: {}, data };
};

const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || `section_${Date.now()}`;

function rowToDraft(row) {
  let customData = row.customData;
  if (typeof customData === "string") {
    try {
      customData = JSON.parse(customData);
    } catch {
      customData = null;
    }
  }
  const schema = SECTION_SCHEMA[row.sectionType];
  const fallback = schema
    ? DEFAULT_CUSTOM_DATA(row.sectionType)
    : { bg: { type: "color", value: "#ffffff" }, topData: {}, data: [] };
  customData = customData || fallback;

  if (row.sectionType === "banner") {
    const bannerItems = Array.isArray(customData.items) ? customData.items : [];
    return {
      id: row.id,
      sectionKey: row.sectionKey,
      sectionType: row.sectionType,
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      status: String(row.status ?? "1"),
      sortOrder: Number(row.sortOrder ?? 0),
      customData: {
        bg: customData.bg || { type: "color", value: "#ffffff" },
        topData: customData.topData || {},
        data: bannerItems.map((item, index) => ({
          bannerId: Number(
            item.bannerId ?? item.id ?? item.sliderId ?? item.slider_id,
          ),
          sortOrder: Number(item.sortOrder ?? index),
        })),
      },
    };
  }

  const PICKER_TYPES = [
    "productPicker",
    "galleryPicker",
    "reviewPicker",
    "unifiedPicker",
    "chitPicker",
    "planPicker",
    "giftCardPicker",
    "quickPayPicker",
  ];
  if (schema && PICKER_TYPES.includes(schema.dataType)) {
    const items = Array.isArray(customData.items)
      ? customData.items
      : Array.isArray(customData.data)
        ? customData.data
        : [];
    return {
      id: row.id,
      sectionKey: row.sectionKey,
      sectionType: row.sectionType,
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      status: String(row.status ?? "1"),
      sortOrder: row.sortOrder ?? 0,
      customData: {
        bg: customData.bg || { type: "color", value: "#ffffff" },
        topData: customData.topData || {},
        data: items, // This holds the array of selected categories/groups
      },
    };
  }

  // productPicker sections store a flat array directly in data
  if (schema?.dataType === "productPicker") {
    const items = Array.isArray(customData.items)
      ? customData.items
      : Array.isArray(customData.data)
        ? customData.data
        : [];
    return {
      id: row.id,
      sectionKey: row.sectionKey,
      sectionType: row.sectionType,
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      status: String(row.status ?? "1"),
      sortOrder: row.sortOrder ?? 0,
      customData: {
        bg: customData.bg || { type: "color", value: "#ffffff" },
        topData: customData.topData || {},
        data: items,
      },
    };
  }
  if (schema?.dataType === "galleryPicker") {
    const items = Array.isArray(customData.items)
      ? customData.items
      : Array.isArray(customData.data)
        ? customData.data
        : [];
    return {
      id: row.id,
      sectionKey: row.sectionKey,
      sectionType: row.sectionType,
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      status: String(row.status ?? "1"),
      sortOrder: row.sortOrder ?? 0,
      customData: {
        bg: customData.bg || { type: "color", value: "#ffffff" },
        topData: customData.topData || {},
        data: items,
      },
    };
  }

  if (schema?.dataType === "reviewPicker") {
    const items = Array.isArray(customData.items)
      ? customData.items
      : Array.isArray(customData.data)
        ? customData.data
        : [];
    return {
      id: row.id,
      sectionKey: row.sectionKey,
      sectionType: row.sectionType,
      title: row.title || "",
      subtitle: row.subtitle || "",
      description: row.description || "",
      status: String(row.status ?? "1"),
      sortOrder: row.sortOrder ?? 0,
      customData: {
        bg: customData.bg || { type: "color", value: "#ffffff" },
        topData: customData.topData || {},
        data: items,
      },
    };
  }

  // const apiItems = Array.isArray(customData.items) ? customData.items : null;
  // let data;
  // if (schema?.dataType === "list") {
  //   data = (apiItems || customData.data || []).map((item) => ({
  //     _cid: item._cid ?? Date.now() + Math.random(),
  //     ...item,
  //   }));
  // } else {
  //   data = customData.data || {};
  // }

  //  Safe list resolver so neither old nor new data shows blank
  const apiItems = Array.isArray(customData.items)
    ? customData.items
    : Array.isArray(customData.data)
      ? customData.data
      : Array.isArray(customData?.data?.items)
        ? customData.data.items
        : [];

  let data;
  if (schema?.dataType === "list") {
    data = apiItems.map((item) => ({
      _cid: item._cid ?? Date.now() + Math.random(),
      ...item,
    }));
  } else {
    data =
      typeof customData.data === "object" && !Array.isArray(customData.data)
        ? customData.data
        : {};
  }

  return {
    id: row.id,
    sectionKey: row.sectionKey,
    sectionType: row.sectionType,
    title: row.title || "",
    subtitle: row.subtitle || "",
    description: row.description || "",
    status: String(row.status ?? "1"),
    sortOrder: row.sortOrder ?? 0,
    customData: {
      bg: customData.bg || { type: "color", value: "#ffffff" },
      topData: customData.topData || {},
      data,
    },
  };
}

function draftToPayload(draft) {
  const schema = SECTION_SCHEMA[draft.sectionType];

  if (draft.sectionType === "banner") {
    const items = Array.isArray(draft.customData.data)
      ? draft.customData.data.map((item, index) => ({
        bannerId: Number(item.bannerId),
        sortOrder: index,
      }))
      : [];
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        items,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  if (
    schema?.dataType === "productPicker" ||
    schema?.dataType === "galleryPicker"
  ) {
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        items: draft.customData.data,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  if (schema?.dataType === "reviewPicker") {
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        items: draft.customData.data,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  if (schema?.dataType === "planPicker") {
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        items: draft.customData.data,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  if (schema?.dataType === "giftCardPicker") {
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        items: draft.customData.data,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  if (schema?.dataType === "chitSchemePicker") {
    return {
      id: draft.id || undefined,
      sectionKey: draft.sectionKey,
      sectionType: draft.sectionType,
      title: draft.title,
      subtitle: draft.subtitle,
      description: draft.description,
      status: draft.status,
      sortOrder: draft.sortOrder,
      customData: {
        data: draft.customData.data,
        bg: draft.customData.bg,
        topData: draft.customData.topData,
      },
    };
  }

  let dataPart;
  if (schema?.dataType === "list") {
    const items = Array.isArray(draft.customData.data)
      ? draft.customData.data.map(({ _cid, ...rest }) => rest)
      : [];
    dataPart = { items };
  } else {
    dataPart = { data: draft.customData.data };
  }

  return {
    id: draft.id || undefined,
    sectionKey: draft.sectionKey,
    sectionType: draft.sectionType,
    title: draft.title,
    subtitle: draft.subtitle,
    description: draft.description,
    status: draft.status,
    sortOrder: draft.sortOrder,
    customData: {
      ...dataPart,
      bg: draft.customData.bg,
      topData: draft.customData.topData,
    },
  };
}

function Badge({ status }) {
  const published = status === "1";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${published ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${published ? "bg-emerald-500" : "bg-gray-400"}`}
      />
      {published ? "Published" : "Unpublished"}
    </span>
  );
}

function sanitizeFilename(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function ImageUploadField({ value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState("");
  const [extension, setExtension] = useState("");
  const [pendingFile, setPendingFile] = useState(null);
  const [localPreview, setLocalPreview] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  // AFTER — auto-upload immediately on file select
  const handlePick = async (file) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setLocalPreview(objectUrl);
    const dotIndex = file.name.lastIndexOf(".");
    const base = dotIndex > 0 ? file.name.slice(0, dotIndex) : file.name;
    const ext = dotIndex > 0 ? file.name.slice(dotIndex) : "";
    setFilename(base);
    setExtension(ext);
    setPendingFile(file);


    setUploading(true);
    try {
      const uploaded = await uploadSectionImage(file, sanitizeFilename(base));
      onChange(uploaded.url);
      toast.success("Image uploaded");
      setPendingFile(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async () => {
    if (!pendingFile) return;
    setUploading(true);
    try {
      const uploaded = await uploadSectionImage(pendingFile, filename);
      onChange(uploaded.url);
      toast.success("Image uploaded");
      setPendingFile(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleClear = () => {
    setLocalPreview(null);
    setPendingFile(null);
    setFilename("");
    setExtension("");
    onChange("");
  };
  const displaySrc = value || localPreview;
  const previewOrigin = (() => {
    if (!value) return "";
    try {
      return new URL(value).origin;
    } catch {
      return "";
    }
  })();
  const urlBoxValue = pendingFile
    ? `${previewOrigin || "..."}/api/uploads/homepage_sections/${sanitizeFilename(filename) || "untitled"}${extension} (preview)`
    : value || "";

  return (
    <div className="flex items-start gap-3">
      <div className="w-16 h-16 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 relative">
        {displaySrc ? (
          <img src={displaySrc} alt="" className="w-full h-full object-cover" />
        ) : (
          <ImageIcon size={18} className="text-gray-300" />
        )}
        {uploading && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 size={16} className="animate-spin text-white" />
          </div>
        )}
      </div>
      <div className="flex-1 space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            className={
              FIELD_INPUT_CLASS +
              " disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed" +
              (pendingFile ? " italic" : "")
            }
            value={urlBoxValue}
            placeholder="No image uploaded yet"
            disabled
            readOnly
          />
          {value && !pendingFile && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 shrink-0"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap"
          >
            Choose File
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handlePick(e.target.files?.[0])}
          />
        </div>
        {pendingFile && (
          <div className="flex gap-2 items-center">
            <input
              type="text"
              className={FIELD_INPUT_CLASS}
              placeholder="Filename"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
            />
            <span className="text-xs text-gray-400 whitespace-nowrap">
              {extension}
            </span>
            <button
              type="button"
              onClick={handleUpload}
              disabled={uploading || !filename.trim()}
              className="px-3 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {uploading ? "Uploading..." : "Upload"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const mediaKind = (url) => {
  const u = String(url || "").split("?")[0].toLowerCase();
  if (!u) return "";
  if (/\.(mp4|webm|mov)$/.test(u)) return "video";
  if (u.endsWith(".gif")) return "gif";
  return "image";
};

function MediaUploadField({ value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [localPreview, setLocalPreview] = useState(null);
  const [previewKind, setPreviewKind] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const handlePick = async (file) => {
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) {
      toast.error("Only image, GIF or video files are allowed");
      return;
    }
    const maxMb = isVideo ? 30 : 10;
    if (file.size > maxMb * 1024 * 1024) {
      toast.error(`File is too large (max ${maxMb} MB)`);
      return;
    }

    const dot = file.name.lastIndexOf(".");
    const base = dot > 0 ? file.name.slice(0, dot) : file.name;

    setLocalPreview(URL.createObjectURL(file));
    setPreviewKind(isVideo ? "video" : file.type === "image/gif" ? "gif" : "image");
    setUploading(true);
    try {
      const uploaded = await uploadSectionImage(file, sanitizeFilename(base));
      onChange(uploaded.url);
      toast.success("Uploaded");
    } catch (err) {
      toast.error(err.message);
      setLocalPreview(null);
    } finally {
      setUploading(false);
    }
  };

  const src = value || localPreview;
  const kind = value ? mediaKind(value) : previewKind;

  return (
    <div className="flex items-start gap-3">
      <div className="w-24 h-24 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 relative">
        {src ? (
          kind === "video" ? (
            <video src={src} muted loop playsInline autoPlay className="w-full h-full object-cover" />
          ) : (
            <img src={src} alt="" className="w-full h-full object-cover" />
          )
        ) : (
          <ImageIcon size={20} className="text-gray-300" />
        )}
        {uploading && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 size={16} className="animate-spin text-white" />
          </div>
        )}
      </div>

      <div className="flex-1 space-y-2">
        <input
          type="text"
          className={FIELD_INPUT_CLASS + " disabled:bg-gray-100 disabled:text-gray-500"}
          value={value || ""}
          placeholder="No file uploaded yet"
          disabled
          readOnly
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Choose Image / GIF / Video"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => { setLocalPreview(null); setPreviewKind(""); onChange(""); }}
              className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 size={15} />
            </button>
          )}
          {kind && (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-gray-100 text-gray-500">
              {kind}
            </span>
          )}
        </div>
        <p className="text-[11px] text-gray-400">
          Image or GIF up to 10 MB. Video (MP4 or WebM) up to 30 MB.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={(e) => { handlePick(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>
    </div>
  );
}

function AsyncSelectField({ field, value, onChange }) {
  const multiple = field.type === "asyncMultiSelect";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);        // ← ADD
  const containerRef = useRef(null);               // ← ADD

  // ← ADD: close on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  useEffect(() => {
    let cancelled = false;
    const loader = ASYNC_SOURCES[field.source];
    if (!loader) {
      setLoading(false);
      return;
    }
    setLoading(true);
    loader()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((err) => {
        if (!cancelled)
          toast.error(err.message || `Failed to load ${field.label}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [field.source, field.label]);

  const selectedList = multiple
    ? Array.isArray(value)
      ? value
      : []
    : value
      ? [value]
      : [];
  const isSelected = (id) =>
    selectedList.some((s) => String(s.id ?? s._id) === String(id));

  const toggle = (item) => {
    const id = String(item.id ?? item._id);
    const name = item.name ?? item._name;
    if (multiple) {
      if (isSelected(id)) {
        onChange(selectedList.filter((s) => String(s.id ?? s._id) !== id));
        return;
      }
      if (field.max && selectedList.length >= field.max) {
        toast.error(`You can select up to ${field.max}`);
        return;
      }
      onChange([...selectedList, { id, name }]);
    } else {
      onChange(isSelected(id) ? null : { id, name });
    }
  };

  const filtered = items.filter(
    (item) =>
      (item.name ?? item._name ?? "")
        .toLowerCase()
        .includes(search.trim().toLowerCase()) ||
      (item.metal_type ?? "")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );


  if (field.source === "plan" || field.source === "standard_plan") {
    return (
      <div className="space-y-2">
        <input
          type="text"
          className={FIELD_INPUT_CLASS}
          placeholder={`Search ${field.label.toLowerCase()}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-2 border rounded-xl bg-gray-50">
          {loading ? (
            <div className="col-span-4 py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Loading...
            </div>
          ) : filtered.length === 0 ? (
            <div className="col-span-4 py-4 text-center text-xs text-gray-400">
              No results
            </div>
          ) : (
            filtered.map((item) => {
              const id = String(item.id ?? item._id);
              const selected = isSelected(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggle(item)}
                  className={`p-2 rounded-lg border text-center transition-all ${selected
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : "bg-white border-gray-200 hover:border-blue-300"
                    }`}
                >
                  <div className="text-[10px] font-bold truncate text-gray-800">
                    {item.name}
                  </div>
                  {item.metal_type && (
                    <div className="text-[8px] text-gray-400 uppercase mt-0.5">
                      {item.metal_type}
                    </div>
                  )}
                  {selected && (
                    <div className="mt-1 flex justify-center">
                      <Check size={10} className="text-blue-600" />
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
        {/* Selected tag */}
        {selectedList.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedList.map((s) => (
              <span
                key={s.id}
                className="px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-700"
              >
                {s.name}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }


   return (
    <div className="space-y-2" ref={containerRef}>
      <input
        type="text"
        className={FIELD_INPUT_CLASS}
        placeholder={`Search ${field.label.toLowerCase()}...`}
        value={search}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
      />
      {open && (
        <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-50">
          {loading ? (
            <div className="py-6 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin" /> Loading...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-6 text-center text-sm text-gray-400">
              No results
            </div>
          ) : (
            filtered.map((item) => {
              const id = String(item.id ?? item._id);
              const name = item.name ?? item._name;
              const selected = isSelected(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => { toggle(item); if (!multiple) setOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left text-sm hover:bg-emerald-50 ${selected ? "bg-emerald-50" : "bg-white"}`}
                >
                  <span className="text-gray-700 truncate">{name}</span>
                  {selected && (
                    <Check size={15} className="text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
      {selectedList.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedList.map((s) => (
            <span
              key={s.id}
              className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-700"
            >
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}


function PlanPicker({ value, onChange }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    fetchPlanOptions()
      .then(setPlans)
      .catch(() => toast.error("Failed to load plans"))
      .finally(() => setLoading(false));
  }, []);

  const togglePlan = (plan) => {
    const isAlreadySelected = selected.some(
      (s) => String(s.id) === String(plan.id),
    );
    if (isAlreadySelected) {
      onChange(selected.filter((s) => String(s.id) !== String(plan.id)));
    } else {

      onChange([
        ...selected,
        {
          id: plan.id,
          name: plan.name,
          metal_type: plan.metal_type,
          displayTitle: plan.name,
          promoContent: "",
          image: "",
        },
      ]);
    }
  };

  const updateItem = (id, key, val) => {
    onChange(
      selected.map((s) =>
        String(s.id) === String(id) ? { ...s, [key]: val } : s,
      ),
    );
  };

  const isSelected = (id) => selected.some((s) => String(s.id) === String(id));

  const filtered = plans.filter(
    (p) =>
      !search.trim() ||
      (p.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (p.metal_type || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          className="w-full text-xs border rounded-lg pl-9 pr-3 py-2"
          placeholder="Search plans..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-2 border rounded-xl bg-gray-50">
        {loading ? (
          <div className="col-span-4 py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" /> Loading plans...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-4 py-4 text-center text-xs text-gray-400">
            No plans found
          </div>
        ) : (
          filtered.map((plan) => {
            const active = isSelected(plan.id);
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => togglePlan(plan)}
                className={`p-2 rounded-lg border text-center transition-all ${active ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "bg-white border-gray-200 hover:border-blue-300"}`}
              >
                <div className="text-[10px] font-bold truncate text-gray-800">
                  {plan.name}
                </div>
                <div className="text-[8px] text-gray-400 uppercase mt-0.5">
                  {plan.metal_type}
                </div>
                {active && (
                  <div className="mt-1 flex justify-center">
                    <Check size={10} className="text-blue-600" />
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>


      {selected.length > 0 && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-xs font-bold text-gray-700 uppercase">
            Plan Configurations
          </h3>
          {selected.map((item) => (
            <div
              key={item.id}
              className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-blue-500"
            >
              <button
                type="button"
                onClick={() => togglePlan(item)}
                className="absolute top-2 right-2 text-gray-300 hover:text-red-500"
              >
                <X size={16} />
              </button>
              <p className="text-xs font-semibold text-gray-600 mb-3">
                {item.name}{" "}
                <span className="text-[9px] uppercase text-gray-400">
                  ({item.metal_type})
                </span>
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                    Custom Image
                  </label>
                  <ImageUploadField
                    value={item.image || ""}
                    onChange={(v) => updateItem(item.id, "image", v)}
                  />
                </div>
                <div className="md:col-span-2 grid grid-cols-1 gap-3">
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Promo Title
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.displayTitle || ""}
                      onChange={(e) =>
                        updateItem(item.id, "displayTitle", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Description
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.promoContent || ""}
                      onChange={(e) =>
                        updateItem(item.id, "promoContent", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// function ProductMultiPicker({ value, onChange }) {
//   const [items, setItems] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [search, setSearch] = useState("");
//   const dragItem = useRef(null);
//   const dragOver = useRef(null);

//   const selected = Array.isArray(value) ? value : [];

//   useEffect(() => {
//     let cancelled = false;
//     setLoading(true);
//     fetchReferenceList("product")
//       .then((list) => {
//         if (!cancelled) setItems(list);
//       })
//       .catch((err) => {
//         if (!cancelled) toast.error(err.message);
//       })
//       .finally(() => {
//         if (!cancelled) setLoading(false);
//       });
//     return () => {
//       cancelled = true;
//     };
//   }, []);

//   const isSelected = (id) => selected.some((s) => s._id === id);

//   const toggle = (item) => {
//     if (isSelected(item._id)) {
//       onChange(selected.filter((s) => s._id !== item._id));
//     } else {
//       onChange([
//         ...selected,
//         {
//           _id: item._id,
//           _name: item._name,
//           _image: item._image,
//           _group: item._group,
//         },
//       ]);
//     }
//   };

//   const removeSelected = (id) => onChange(selected.filter((s) => s._id !== id));

//   // Drag reorder inside the selected list
//   const handleDragStart = (i) => {
//     dragItem.current = i;
//   };
//   const handleDragEnter = (i) => {
//     dragOver.current = i;
//   };
//   const handleDragEnd = () => {
//     const from = dragItem.current;
//     const to = dragOver.current;
//     dragItem.current = null;
//     dragOver.current = null;
//     if (from === null || to === null || from === to) return;
//     const next = [...selected];
//     const [moved] = next.splice(from, 1);
//     next.splice(to, 0, moved);
//     onChange(next);
//   };

//   // Group picker items by category
//   const filtered = items.filter(
//     (item) =>
//       !search.trim() ||
//       item._name.toLowerCase().includes(search.trim().toLowerCase()) ||
//       (item._group || "").toLowerCase().includes(search.trim().toLowerCase()),
//   );

//   const grouped = {};
//   filtered.forEach((item) => {
//     const g = item._group || "Other";
//     if (!grouped[g]) grouped[g] = [];
//     grouped[g].push(item);
//   });
//   const groupKeys = Object.keys(grouped).sort((a, b) =>
//     a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b),
//   );

//   return (
//     <div className="space-y-4">
//       {/* Selected products — draggable reorder strip */}
//       {selected.length > 0 && (
//         <div>
//           <div className="flex items-center justify-between mb-2">
//             <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
//               Selected ({selected.length})
//             </h4>
//             <button
//               type="button"
//               onClick={() => onChange([])}
//               className="text-[11px] text-red-400 hover:text-red-600"
//             >
//               Clear all
//             </button>
//           </div>
//           <div className="flex flex-wrap gap-2 p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
//             {selected.map((s, i) => (
//               <div
//                 key={s._id}
//                 draggable
//                 onDragStart={() => handleDragStart(i)}
//                 onDragEnter={() => handleDragEnter(i)}
//                 onDragOver={(e) => e.preventDefault()}
//                 onDragEnd={handleDragEnd}
//                 className="flex items-center gap-1.5 bg-white border border-emerald-200 rounded-lg px-2 py-1 cursor-grab active:cursor-grabbing shadow-sm"
//               >
//                 <GripVertical size={11} className="text-gray-300" />
//                 {s._image ? (
//                   <RemoteThumb
//                     src={s._image}
//                     alt={s._name}
//                     className="w-6 h-6 rounded object-cover"
//                     iconSize={10}
//                   />
//                 ) : (
//                   <div className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center">
//                     <ImageIcon size={10} className="text-gray-300" />
//                   </div>
//                 )}
//                 <span className="text-xs font-medium text-gray-700 max-w-[80px] truncate">
//                   {s._name}
//                 </span>
//                 {s._group && (
//                   <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-emerald-100 text-emerald-700">
//                     {s._group}
//                   </span>
//                 )}
//                 <button
//                   type="button"
//                   onClick={() => removeSelected(s._id)}
//                   className="ml-0.5 text-gray-300 hover:text-red-400"
//                 >
//                   <X size={11} />
//                 </button>
//               </div>
//             ))}
//           </div>
//         </div>
//       )}

//       {/* Search + grouped product grid */}
//       <div>
//         <div className="relative mb-3">
//           <Search
//             size={15}
//             className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
//           />
//           <input
//             type="text"
//             className="w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
//             placeholder="Search products or category..."
//             value={search}
//             onChange={(e) => setSearch(e.target.value)}
//           />
//         </div>

//         <div className="max-h-96 overflow-y-auto rounded-xl border border-gray-200">
//           {loading ? (
//             <div className="py-12 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
//               <Loader2 size={16} className="animate-spin text-emerald-600" />{" "}
//               Loading products...
//             </div>
//           ) : filtered.length === 0 ? (
//             <div className="py-12 text-center text-sm text-gray-400">
//               No products found.
//             </div>
//           ) : (
//             <div className="p-3 space-y-4">
//               {groupKeys.map((groupName) => (
//                 <div key={groupName}>
//                   <div className="flex items-center gap-2 mb-2">
//                     <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
//                       {groupName}
//                     </span>
//                     <div className="flex-1 h-px bg-emerald-100" />
//                     <span className="text-[10px] text-gray-400">
//                       {grouped[groupName].length}
//                     </span>
//                   </div>
//                   <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
//                     {grouped[groupName].map((item) => {
//                       const sel = isSelected(item._id);
//                       return (
//                         <button
//                           key={item._id}
//                           type="button"
//                           onClick={() => toggle(item)}
//                           className={`relative flex flex-col rounded-xl border overflow-hidden text-left transition-all ${sel
//                             ? "border-emerald-500 ring-2 ring-emerald-100"
//                             : "border-gray-200 hover:border-emerald-300"
//                             }`}
//                         >
//                           <div className="relative w-full aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
//                             {item._image ? (
//                               <RemoteThumb
//                                 src={item._image}
//                                 alt={item._name}
//                                 className="w-full h-full object-cover"
//                                 iconSize={18}
//                               />
//                             ) : (
//                               <span className="text-xs font-semibold text-gray-400">
//                                 PR
//                               </span>
//                             )}
//                             {sel && (
//                               <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
//                                 <Check size={11} />
//                               </div>
//                             )}
//                           </div>
//                           <div className="px-1.5 py-1">
//                             <div className="text-[10px] font-medium text-gray-800 truncate leading-tight">
//                               {item._name}
//                             </div>
//                           </div>
//                         </button>
//                       );
//                     })}
//                   </div>
//                 </div>
//               ))}
//             </div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }



function ProductMultiPicker({ value, onChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const dragItem = useRef(null);
  const dragOver = useRef(null);
  const selected = Array.isArray(value) ? value : [];

  // 1. Initial load & Search reset
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setPage(1);
      fetchProductsWithPagination(1, search)
        .then((res) => {
          if (!cancelled) {
            setItems(res.list);
            setHasMore(res.hasMore);
          }
        })
        .catch((err) => {
          if (!cancelled) toast.error(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  // 2. Load More Handler
  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await fetchProductsWithPagination(nextPage, search);
      setItems((prev) => [...prev, ...res.list]);
      setPage(nextPage);
      setHasMore(res.hasMore);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const isSelected = (id) => selected.some((s) => s._id === id);

  const toggle = (item) => {
    if (isSelected(item._id)) {
      onChange(selected.filter((s) => s._id !== item._id));
    } else {
      onChange([
        ...selected,
        {
          _id: item._id,
          _name: item._name,
          _image: item._image,
          _group: item._group,
        },
      ]);
    }
  };

  const removeSelected = (id) => onChange(selected.filter((s) => s._id !== id));

  const handleDragStart = (i) => { dragItem.current = i; };
  const handleDragEnter = (i) => { dragOver.current = i; };
  const handleDragEnd = () => {
    const from = dragItem.current;
    const to = dragOver.current;
    dragItem.current = null;
    dragOver.current = null;
    if (from === null || to === null || from === to) return;
    const next = [...selected];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const grouped = {};
  items.forEach((item) => {
    const g = item._group || "Other";
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(item);
  });
  const groupKeys = Object.keys(grouped).sort((a, b) =>
    a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b),
  );

  return (
    <div className="space-y-4">
      {/* Selected products drag strip */}
      {selected.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Selected ({selected.length})
            </h4>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] text-red-400 hover:text-red-600"
            >
              Clear all
            </button>
          </div>
          <div className="flex flex-wrap gap-2 p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
            {selected.map((s, i) => (
              <div
                key={s._id}
                draggable
                onDragStart={() => handleDragStart(i)}
                onDragEnter={() => handleDragEnter(i)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnd={handleDragEnd}
                className="flex items-center gap-1.5 bg-white border border-emerald-200 rounded-lg px-2 py-1 cursor-grab active:cursor-grabbing shadow-sm"
              >
                <GripVertical size={11} className="text-gray-300" />
                {s._image ? (
                  <RemoteThumb
                    src={s._image}
                    alt={s._name}
                    className="w-6 h-6 rounded object-cover"
                    iconSize={10}
                  />
                ) : (
                  <div className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center">
                    <ImageIcon size={10} className="text-gray-300" />
                  </div>
                )}
                <span className="text-xs font-medium text-gray-700 max-w-[80px] truncate">
                  {s._name}
                </span>
                {s._group && (
                  <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-emerald-100 text-emerald-700">
                    {s._group}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeSelected(s._id)}
                  className="ml-0.5 text-gray-300 hover:text-red-400"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Input */}
      <div>
        <div className="relative mb-2">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            className="w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            placeholder="Search products or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* --- LOAD MORE BUTTON (Directly Below Search Bar) --- */}
        <div className="flex items-center justify-between px-1 mb-3">
          <span className="text-xs text-gray-400">
            Loaded: <span className="font-semibold text-gray-700">{items.length}</span> items
          </span>

          <button
            type="button"
            onClick={handleLoadMore}
            disabled={!hasMore || loadingMore || loading}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all inline-flex items-center gap-1.5 ${
              hasMore
                ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                : "bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200"
            }`}
          >
            {loadingMore && <Loader2 size={13} className="animate-spin" />}
            {loadingMore ? "Loading..." : hasMore ? "Load More" : "All Products Loaded"}
          </button>
        </div>

        {/* Product Grid */}
        <div className="max-h-96 overflow-y-auto rounded-xl border border-gray-200">
          {loading ? (
            <div className="py-12 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-emerald-600" />
              Loading products...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              No products found.
            </div>
          ) : (
            <div className="p-3 space-y-4">
              {groupKeys.map((groupName) => (
                <div key={groupName}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      {groupName}
                    </span>
                    <div className="flex-1 h-px bg-emerald-100" />
                    <span className="text-[10px] text-gray-400">
                      {grouped[groupName].length}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {grouped[groupName].map((item) => {
                      const sel = isSelected(item._id);
                      return (
                        <button
                          key={item._id}
                          type="button"
                          onClick={() => toggle(item)}
                          className={`relative flex flex-col rounded-xl border overflow-hidden text-left transition-all ${
                            sel
                              ? "border-emerald-500 ring-2 ring-emerald-100"
                              : "border-gray-200 hover:border-emerald-300"
                          }`}
                        >
                          <div className="relative w-full aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                            {item._image ? (
                              <RemoteThumb
                                src={item._image}
                                alt={item._name}
                                className="w-full h-full object-cover"
                                iconSize={18}
                              />
                            ) : (
                              <span className="text-xs font-semibold text-gray-400">
                                PR
                              </span>
                            )}
                            {sel && (
                              <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                                <Check size={11} />
                              </div>
                            )}
                          </div>
                          <div className="px-1.5 py-1">
                            <div className="text-[10px] font-medium text-gray-800 truncate leading-tight">
                              {item._name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CategoryProductsPreview({ categoryId }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!categoryId) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchCategoryProducts(categoryId)
      .then((list) => {
        if (!cancelled) setProducts(list);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  if (!categoryId) return null;

  return (
    <div className="mt-3">
      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
        Products in this category
      </h4>
      {loading ? (
        <div className="text-sm text-gray-400 flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" /> Loading products...
        </div>
      ) : products.length === 0 ? (
        <div className="text-sm text-gray-400">
          No products found for this category.
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {products.map((p, i) => (
            <div
              key={p._id || i}
              className="rounded-xl border border-gray-100 overflow-hidden"
            >
              <div className="w-full aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                {p._image ? (
                  <RemoteThumb
                    src={p._image}
                    alt={p._name}
                    className="w-full h-full object-cover"
                    iconSize={16}
                  />
                ) : (
                  <ImageIcon size={16} className="text-gray-300" />
                )}
              </div>
              <div className="px-2 py-1.5 text-xs text-gray-600 truncate">
                {p._name}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Field({ field, value, onChange }) {
  const common = FIELD_INPUT_CLASS;
  if (field.type === "textarea")
    return (
      <textarea
        className={common + " min-h-[80px] resize-y"}
        value={value || ""}
        placeholder={field.label}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  if (field.type === "number")
    return (
      <input
        type="number"
        className={common}
        value={value ?? ""}
        placeholder={field.label}
        onChange={(e) => onChange(e.target.value)}
      />
    );

  if (field.type === "color") {
    const color = value || "#000000";
    return (
      <div className="flex items-center gap-2">
        <input
          type="color"
          className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
          value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000"}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          type="text"
          className={common + " font-mono w-36"}
          value={value || ""}
          placeholder="#000000"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }
  if (field.type === "datetime")
    return (
      <input
        type="datetime-local"
        className={common}
        value={String(value || "").slice(0, 16)}
        onChange={(e) =>
          onChange(e.target.value ? `${e.target.value}:00+05:30` : "")
        }
      />
    );
  if (field.type === "colorList") {
    const list = Array.isArray(value)
      ? value
      : String(value || "").split(/[\s,]+/).filter(Boolean);
    const setAt = (i, v) => onChange(list.map((c, idx) => (idx === i ? v : c)));
    return (
      <div className="space-y-2">
        {list.map((color, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="color"
              className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
              value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000"}
              onChange={(e) => setAt(i, e.target.value)}
            />
            <input
              type="text"
              className={common + " font-mono w-36"}
              value={color}
              onChange={(e) => setAt(i, e.target.value)}
            />
            <button
              type="button"
              onClick={() => onChange(list.filter((_, idx) => idx !== i))}
              className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange([...list, "#FFFFFF"])}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          <Plus size={14} /> Add Color
        </button>
      </div>
    );
  }
  if (field.type === "image")
    return <ImageUploadField value={value} onChange={onChange} />;
  if (field.type === "media")
  return <MediaUploadField value={value} onChange={onChange} />;
  if (field.type === "reference")
    return <ReferenceField value={value} onChange={onChange} />;
  if (field.type === "stringList") {
    const list = Array.isArray(value) ? value : [];
    return (
      <div className="space-y-2">
        {list.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              type="text"
              className={common}
              value={item}
              placeholder={`${field.label} ${i + 1}`}
              onChange={(e) => {
                const next = [...list];
                next[i] = e.target.value;
                onChange(next);
              }}
            />
            <button
              type="button"
              onClick={() => onChange(list.filter((_, idx) => idx !== i))}
              className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange([...list, ""])}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          <Plus size={14} /> Add {field.label.replace(/s$/, "")}
        </button>
      </div>
    );
  }
  if (field.type === "cta") {
    const cta =
      value && typeof value === "object"
        ? value
        : { name: "", navigation: "", bgColor: "#000000" };
    const set = (patch) => onChange({ ...cta, ...patch });
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          className={common}
          placeholder="Button Name"
          value={cta.name || ""}
          onChange={(e) => set({ name: e.target.value })}
        />
        <input
          type="text"
          className={common}
          placeholder="Navigation"
          value={cta.navigation || ""}
          onChange={(e) => set({ navigation: e.target.value })}
        />
        <div className="flex items-center gap-2">
          <input
            type="color"
            className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
            value={cta.bgColor || "#000000"}
            onChange={(e) => set({ bgColor: e.target.value })}
          />
          <input
            type="text"
            className={common + " font-mono"}
            value={cta.bgColor || ""}
            onChange={(e) => set({ bgColor: e.target.value })}
          />
        </div>
      </div>
    );
  }
  if (field.type === "asyncMultiSelect" || field.type === "asyncSingleSelect")
    return <AsyncSelectField field={field} value={value} onChange={onChange} />;
  return (
    <input
      type="text"
      className={common}
      value={value || ""}
      placeholder={field.label}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function ReferenceField({ value, onChange }) {
  const containerRef = useRef(null);
  const ref =
    value && typeof value === "object" ? value : { refType: "", refId: "" };
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState(ref.refDetail || null);
  const selectedOption = REFERENCE_OPTIONS.find((o) => o.key === ref.refType);

  useEffect(() => {
    setSelectedDetail(ref.refDetail || null);
  }, [ref.refDetail, ref.refId, ref.refType]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target))
        setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!ref.refType) {
      setItems([]);
      setSearch("");
      setOpen(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      fetchReferenceList(ref.refType, search)
        .then((list) => {
          if (!cancelled) setItems(list);
        })
        .catch((error) => {
          if (!cancelled)
            toast.error(error.message || "Failed to load references");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ref.refType, search]);

  const selectType = (type) => {
    if (type === ref.refType) return;
    onChange({ refType: type, refId: "", refDetail: null });
  };

  const clearReference = () => {
    onChange({ refType: "", refId: "", refDetail: null });
    setSelectedDetail(null);
    setSearch("");
    setOpen(false);
  };

  const selectItem = (item) => {
    onChange({
      refType: ref.refType,
      refId: String(item._id),
      refDetail: item,
    });
    setSelectedDetail(item);
    setSearch("");
    setOpen(false);
  };

  const filteredItems = items.filter((item) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return (
      item._name.toLowerCase().includes(query) ||
      item._id.toLowerCase().includes(query)
    );
  });

  const selectedItem =
    selectedDetail ||
    items.find((item) => String(item._id) === String(ref.refId));

  // Group filtered items by category for the dropdown
  const grouped = {};
  filteredItems.forEach((item) => {
    const g = item._group || "Other";
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(item);
  });
  const groupKeys = Object.keys(grouped).sort((a, b) =>
    a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b),
  );

  return (
    <div className="space-y-2" ref={containerRef}>
      <div className="flex flex-wrap gap-2">
        {REFERENCE_OPTIONS.map((option) => {
          const active = ref.refType === option.key;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => selectType(option.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${active ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-gray-600 border-gray-300 hover:bg-emerald-50 hover:border-emerald-300"}`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {!ref.refType && (
        <p className="text-xs text-gray-400">
          Select Product, Product Group or Product Category.
        </p>
      )}

      {ref.refType && (
        <div className="relative">
          <div className="relative">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              className="w-full rounded-lg border border-gray-300 pl-9 pr-20 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              value={
                open
                  ? search
                  : selectedItem
                    ? `${selectedItem._name} (ID: ${selectedItem._id})`
                    : search
              }
              placeholder={`Search ${selectedOption?.label || "reference"}...`}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setOpen(true);
              }}
            />
            {loading && (
              <Loader2
                size={16}
                className="absolute right-10 top-1/2 -translate-y-1/2 animate-spin text-emerald-600"
              />
            )}
            {ref.refId && !loading && (
              <button
                type="button"
                onClick={clearReference}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {open && (
            <div className="absolute z-30 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-xl overflow-hidden">
              <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-500">
                  Select {selectedOption?.label}
                </span>
                <span className="text-[11px] text-gray-400">
                  {filteredItems.length} result
                  {filteredItems.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="max-h-80 overflow-y-auto p-3">
                {loading ? (
                  <div className="py-8 text-center text-sm text-gray-400">
                    <Loader2
                      size={18}
                      className="mx-auto mb-2 animate-spin text-emerald-600"
                    />
                    Loading {selectedOption?.label?.toLowerCase()}s...
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="py-8 text-center text-sm text-gray-400">
                    No {selectedOption?.label?.toLowerCase()}s found.
                  </div>
                ) : (
                  groupKeys.map((groupName) => (
                    <div key={groupName}>
                      {groupKeys.length > 1 && (
                        <div className="flex items-center gap-2 mb-2 mt-1 first:mt-0">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            {groupName}
                          </span>
                          <div className="flex-1 h-px bg-emerald-100" />
                          <span className="text-[10px] text-gray-400">
                            {grouped[groupName].length}
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-3">
                        {grouped[groupName].map((item) => {
                          const selected =
                            String(item._id) === String(ref.refId);
                          return (
                            <button
                              key={`${ref.refType}-${item._id}`}
                              type="button"
                              onClick={() => selectItem(item)}
                              className={`relative flex flex-col rounded-xl border overflow-hidden text-left transition-all ${selected ? "border-emerald-500 ring-2 ring-emerald-100" : "border-gray-200 hover:border-emerald-300"}`}
                            >
                              <div className="relative w-full aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                                {item._image ? (
                                  <RemoteThumb
                                    src={item._image}
                                    alt={item._name}
                                    className="w-full h-full object-cover"
                                    iconSize={18}
                                  />
                                ) : (
                                  <span className="text-xs font-semibold text-gray-400">
                                    {selectedOption?.label
                                      ?.slice(0, 2)
                                      .toUpperCase()}
                                  </span>
                                )}
                                {selected && (
                                  <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                                    <Check size={12} />
                                  </div>
                                )}
                              </div>
                              <div className="px-2 py-1.5">
                                <div className="text-xs font-medium text-gray-800 truncate">
                                  {item._name}
                                </div>
                                <div className="text-[10px] text-gray-400 truncate">
                                  ID: {item._id}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {ref.refId && selectedItem && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-white border border-emerald-100 overflow-hidden shrink-0 flex items-center justify-center">
              {selectedItem._image ? (
                <RemoteThumb
                  src={selectedItem._image}
                  alt={selectedItem._name}
                  className="w-full h-full object-cover"
                  iconSize={22}
                />
              ) : (
                <span className="text-sm font-semibold text-emerald-500">
                  {selectedOption?.label?.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-emerald-700 uppercase tracking-wide">
                Selected {selectedOption?.label}
              </p>
              <p className="text-base font-semibold text-gray-800 truncate mt-1">
                {selectedItem._name}
              </p>
              {selectedItem._group && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 uppercase tracking-wide">
                  {selectedItem._group}
                </span>
              )}
              <p className="text-xs text-gray-500 mt-0.5">
                ID: {selectedItem._id}
              </p>
            </div>
            <button
              type="button"
              onClick={clearReference}
              className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const FULL_WIDTH_FIELD_TYPES = [
  "colorList",
  "textarea",
  "image",
  "reference",
  "stringList",
  "cta",
  "asyncMultiSelect",
  "asyncSingleSelect",
];

function FieldGroup({ fields, values, onChange }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {fields.map((f) => (
        <div
          key={f.key}
          className={
            FULL_WIDTH_FIELD_TYPES.includes(f.type) ? "sm:col-span-2" : ""
          }
        >
          <label className="block text-xs font-medium text-gray-600 mb-1.5">
            {f.label}
            {f.required && <span className="text-red-500"> *</span>}
          </label>
          <Field
            field={f}
            value={values?.[f.key]}
            onChange={(v) => onChange(f.key, v)}
          />
        </div>
      ))}
    </div>
  );
}

function BannerSelector({ banners, selectedBanners, setSelectedBanners }) {
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);
  const isSelected = (id) =>
    selectedBanners.some((item) => Number(item.bannerId) === Number(id));

  const toggleBanner = (banner) => {
    const id = Number(banner.id);
    if (isSelected(id)) {
      setSelectedBanners((current) =>
        current.filter((item) => Number(item.bannerId) !== id),
      );
      return;
    }
    setSelectedBanners((current) => [
      ...current,
      { bannerId: id, sortOrder: current.length },
    ]);
  };

  const handleDragStart = (index) => {
    dragItem.current = index;
  };
  const handleDragEnter = (index) => {
    dragOverItem.current = index;
  };
  const handleDragEnd = () => {
    const from = dragItem.current;
    const to = dragOverItem.current;
    dragItem.current = null;
    dragOverItem.current = null;
    if (from === null || to === null || from === to) return;
    setSelectedBanners((current) => {
      const list = [...current];
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      return list.map((item, index) => ({ ...item, sortOrder: index }));
    });
  };

  const getBanner = (id) =>
    banners.find((banner) => Number(banner.id) === Number(id));

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Available Banners
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Select the banners you want to display.
            </p>
          </div>
          <span className="text-xs font-medium text-blue-600">
            {selectedBanners.length} selected
          </span>
        </div>
        {banners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
            <ImageIcon size={28} className="mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-500">No banners found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {banners.map((banner) => {
              const selected = isSelected(banner.id);
              return (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => toggleBanner(banner)}
                  className={`text-left rounded-xl border overflow-hidden transition-all ${selected ? "border-blue-500 ring-2 ring-blue-100" : "border-gray-200 hover:border-gray-300"}`}
                >
                  <div className="relative h-28 bg-gray-100">
                    {banner.image ? (
                      <RemoteThumb
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover"
                        iconSize={24}
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <ImageIcon className="text-gray-300" />
                      </div>
                    )}
                    {selected && (
                      <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">
                        ✓
                      </div>
                    )}
                    {banner.status !== "1" && (
                      <div className="absolute bottom-2 left-2 px-2 py-1 rounded-md bg-black/60 text-white text-[10px]">
                        Inactive
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="font-medium text-sm text-gray-800 truncate">
                      {banner.title || `Banner #${banner.id}`}
                    </div>
                    {banner.description && (
                      <div className="text-xs text-gray-400 mt-1 line-clamp-2">
                        {banner.description}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-gray-100 pt-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Homepage Banner Order
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Drag the selected banners to arrange their order.
            </p>
          </div>
        </div>
        {selectedBanners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
            <p className="text-sm text-gray-400">No banners selected.</p>
            <p className="text-xs text-gray-400 mt-1">Select banners above.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedBanners.map((selected, index) => {
              const banner = getBanner(selected.bannerId);
              if (!banner) return null;
              return (
                <div
                  key={`${selected.bannerId}-${index}`}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragEnter={() => handleDragEnter(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnd={handleDragEnd}
                  className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-white"
                >
                  <button
                    type="button"
                    className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical size={16} />
                  </button>
                  <div className="w-16 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                    {banner.image ? (
                      <RemoteThumb
                        src={banner.image}
                        alt=""
                        className="w-full h-full object-cover"
                        iconSize={16}
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <ImageIcon size={16} className="text-gray-300" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-800 truncate">
                      {banner.title || `Banner #${banner.id}`}
                    </div>
                    <div className="text-xs text-gray-400">
                      Banner ID: {banner.id}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-semibold">
                      {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBanners((current) =>
                          current
                            .filter(
                              (item) =>
                                Number(item.bannerId) !== Number(banner.id),
                            )
                            .map((item, i) => ({ ...item, sortOrder: i })),
                        )
                      }
                      className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function GiftCardPicker({ value, onChange }) {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    fetchGiftCardOptions()
      .then(setCards)
      .catch(() => toast.error("Failed to load gift cards"))
      .finally(() => setLoading(false));
  }, []);

  const toggleCard = (card) => {
    const isAlreadySelected = selected.some(
      (s) => String(s.id) === String(card.id),
    );
    if (isAlreadySelected) {
      onChange(selected.filter((s) => String(s.id) !== String(card.id)));
    } else {
      // ✅ Add config fields when selecting
      onChange([
        ...selected,
        {
          id: card.id,
          name: card.name,
          displayTitle: card.name,
          promoContent: "",
          image: "",
        },
      ]);
    }
  };

  const updateItem = (id, key, val) => {
    onChange(
      selected.map((s) =>
        String(s.id) === String(id) ? { ...s, [key]: val } : s,
      ),
    );
  };

  const isSelected = (id) => selected.some((s) => String(s.id) === String(id));

  const filtered = cards.filter(
    (c) =>
      !search.trim() ||
      (c.name || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          className="w-full text-xs border rounded-lg pl-9 pr-3 py-2"
          placeholder="Search gift cards..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-2 border rounded-xl bg-gray-50">
        {loading ? (
          <div className="col-span-4 py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" /> Loading gift cards...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-4 py-4 text-center text-xs text-gray-400">
            No gift cards found
          </div>
        ) : (
          filtered.map((card) => {
            const active = isSelected(card.id);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => toggleCard(card)}
                className={`p-2 rounded-lg border text-center transition-all ${active ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100" : "bg-white border-gray-200 hover:border-emerald-300"}`}
              >
                <div className="text-[10px] font-bold truncate text-gray-800">
                  {card.name}
                </div>
                {active && (
                  <div className="mt-1 flex justify-center">
                    <Check size={10} className="text-emerald-600" />
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* ✅ Banner Configurations — same as ChitBannerPicker */}
      {selected.length > 0 && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-xs font-bold text-gray-700 uppercase">
            Gift Card Configurations
          </h3>
          {selected.map((item) => (
            <div
              key={item.id}
              className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-emerald-500"
            >
              <button
                type="button"
                onClick={() => toggleCard(item)}
                className="absolute top-2 right-2 text-gray-300 hover:text-red-500"
              >
                <X size={16} />
              </button>
              <p className="text-xs font-semibold text-gray-600 mb-3">
                {item.name}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                    Custom Image
                  </label>
                  <ImageUploadField
                    value={item.image || ""}
                    onChange={(v) => updateItem(item.id, "image", v)}
                  />
                </div>
                <div className="md:col-span-2 grid grid-cols-1 gap-3">
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Promo Title
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.displayTitle || ""}
                      onChange={(e) =>
                        updateItem(item.id, "displayTitle", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Description
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.promoContent || ""}
                      onChange={(e) =>
                        updateItem(item.id, "promoContent", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GallerySelector({ items, selectedItems, setSelectedItems }) {
  const [search, setSearch] = useState("");
  const dragItem = useRef(null);
  const dragOver = useRef(null);

  // Safety check: ensure selectedItems is always an array
  const safeSelected = Array.isArray(selectedItems) ? selectedItems : [];
  // Safety check: ensure items is always an array
  const safeItems = Array.isArray(items) ? items : [];

  const isSelected = (id) =>
    safeSelected.some((s) => String(s.id) === String(id));

  const toggle = (item) => {
    if (isSelected(item.id)) {
      setSelectedItems((curr) =>
        (Array.isArray(curr) ? curr : []).filter(
          (s) => String(s.id) !== String(item.id),
        ),
      );
    } else {
      setSelectedItems((curr) => [
        ...(Array.isArray(curr) ? curr : []),
        { id: item.id, sortOrder: (Array.isArray(curr) ? curr : []).length },
      ]);
    }
  };

  const handleDragStart = (i) => {
    dragItem.current = i;
  };
  const handleDragEnter = (i) => {
    dragOver.current = i;
  };
  const handleDragEnd = () => {
    const from = dragItem.current;
    const to = dragOver.current;
    dragItem.current = null;
    dragOver.current = null;
    if (from === null || to === null || from === to) return;
    setSelectedItems((curr) => {
      const list = [...(Array.isArray(curr) ? curr : [])];
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      return list.map((item, i) => ({ ...item, sortOrder: i }));
    });
  };

  const getItem = (id) =>
    safeItems.find((item) => String(item.id) === String(id));

  // CORRECTED: Single declaration with safety fallback
  const filtered = safeItems.filter(
    (item) =>
      !search.trim() ||
      (item.title ?? "").toLowerCase().includes(search.trim().toLowerCase()) ||
      (item.file_name ?? "")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Available Gallery Items
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Select the items you want to display.
            </p>
          </div>
          <span className="text-xs font-medium text-blue-600">
            {safeSelected.length} selected
          </span>
        </div>

        <div className="relative mb-3">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            className="w-full rounded-lg border border-gray-300 pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            placeholder="Search gallery..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Check if items are still being fetched */}
        {!items || items.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin text-emerald-600" />
            {Array.isArray(items)
              ? "No gallery items found."
              : "Loading gallery..."}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const sel = isSelected(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggle(item)}
                  className={`text-left rounded-xl border overflow-hidden transition-all ${sel
                    ? "border-emerald-500 ring-2 ring-emerald-100"
                    : "border-gray-200 hover:border-gray-300"
                    }`}
                >
                  <div className="relative h-28 bg-gray-100">
                    {item.file_url || item.url || item.image ? (
                      <RemoteThumb
                        src={item.file_url ?? item.url ?? item.image}
                        alt={item.title ?? ""}
                        className="w-full h-full object-cover"
                        iconSize={24}
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <ImageIcon size={24} className="text-gray-300" />
                      </div>
                    )}
                    {sel && (
                      <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check size={13} />
                      </div>
                    )}
                  </div>
                  <div className="p-2">
                    <div className="text-xs font-medium text-gray-800 truncate">
                      {item.title || item.file_name || `#${item.id}`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-gray-100 pt-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">
              Display Order
            </h3>
            <p className="text-xs text-gray-400 mt-1">Drag to reorder.</p>
          </div>
        </div>

        {safeSelected.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
            <p className="text-sm text-gray-400">No items selected.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {safeSelected.map((sel, index) => {
              const item = getItem(sel.id);
              if (!item) return null;
              return (
                <div
                  key={`${sel.id}-${index}`}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragEnter={() => handleDragEnter(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnd={handleDragEnd}
                  className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-white"
                >
                  <button
                    type="button"
                    className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical size={16} />
                  </button>
                  <div className="w-16 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                    <RemoteThumb
                      // src={GetbaseUrl_Url() item.file_url ?? item.url ?? item.image ?? ""}
                      src={`${GetbaseUrl_Url()}/uploads/${item.file_url ?? item.url ?? item.image ?? ""}`}
                      alt={item.title ?? ""}
                      className="w-full h-full object-cover"
                      iconSize={16}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-800 truncate">
                      {item.title || item.file_name || `#${item.id}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-xs font-semibold">
                      {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedItems((curr) =>
                          curr
                            .filter((s) => String(s.id) !== String(item.id))
                            .map((s, i) => ({ ...s, sortOrder: i })),
                        )
                      }
                      className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewSelector({ selectedItems, setSelectedItems }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const dragItem = useRef(null);
  const dragOver = useRef(null);

  useEffect(() => {
    fetchReviewList()
      .then(setItems)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  const safeSelected = Array.isArray(selectedItems) ? selectedItems : [];
  const isSelected = (id) =>
    safeSelected.some((s) => String(s.id) === String(id));

  const toggle = (item) => {
    if (isSelected(item.id)) {
      setSelectedItems(
        safeSelected.filter((s) => String(s.id) !== String(item.id)),
      );
    } else {
      setSelectedItems([
        ...safeSelected,
        { id: item.id, sortOrder: safeSelected.length },
      ]);
    }
  };

  const handleDragEnd = () => {
    const from = dragItem.current;
    const to = dragOver.current;
    if (from === null || to === null || from === to) return;
    const list = [...safeSelected];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setSelectedItems(list.map((item, i) => ({ ...item, sortOrder: i })));
  };

  const filtered = items.filter(
    (i) =>
      (i.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (i.review_content || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          type="text"
          className="w-full rounded-lg border border-gray-300 pl-9 py-2 text-sm"
          placeholder="Search reviews..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="max-h-80 overflow-y-auto space-y-2">
        {loading ? (
          <div className="text-center py-4">Loading reviews...</div>
        ) : (
          filtered.map((item) => (
            <button
              key={item.id}
              onClick={() => toggle(item)}
              className={`w-full text-left p-3 border rounded-xl flex items-start gap-3 ${isSelected(item.id) ? "border-emerald-500 bg-emerald-50" : "bg-white"}`}
            >
              <div className="flex-1">
                <div className="font-bold text-sm">
                  {item.name || "Anonymous"}
                </div>
                <div className="text-xs text-gray-500 line-clamp-1">
                  {item.review_content}
                </div>
              </div>
              {isSelected(item.id) && (
                <Check size={16} className="text-emerald-600" />
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function ChitBannerPicker({ value, onChange }) {
  const [plans, setPlans] = useState([]);
  console.log(plans);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const dragItem = useRef(null);
  const dragOver = useRef(null);

  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    const loadPlans = async () => {
      try {
        setLoading(true);
        // This hits your backend route for chit plans
        const res = await apiPost(GetbaseUrl_Url("chit-plan/list"), {
          page: 1,
          limit: 100,
          search,
        });
        setPlans(res.data || []);
      } catch (err) {
        toast.error("Failed to load chit plans");
      } finally {
        setLoading(false);
      }
    };
    loadPlans();
  }, [search]);

  const togglePlan = (plan) => {
    const isSelected = selected.some(
      (s) => String(s.planId) === String(plan.id),
    );
    if (isSelected) {
      onChange(selected.filter((s) => String(s.planId) !== String(plan.id)));
    } else {
      if (selected.length >= 4) {
        toast.error("Max 4 banners allowed");
        return;
      }
      onChange([
        ...selected,
        {
          planId: plan.id,
          planName: plan.planName,
          displayTitle: plan.name,
          promoContent: "Join this plan now",
          bgColor: "#FFF8E1",
          textColor: "#000000",
          bannerImage: "",
        },
      ]);
    }
  };

  const updateItem = (id, key, val) => {
    onChange(
      selected.map((s) =>
        String(s.planId) === String(id) ? { ...s, [key]: val } : s,
      ),
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            className="w-full text-xs border rounded-lg pl-9 pr-3 py-2"
            placeholder="Search Chit Plans..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto p-2 border rounded-xl bg-gray-50">
          {loading ? (
            <div className="col-span-4 py-4 text-center text-xs text-gray-400">
              Loading plans...
            </div>
          ) : (
            plans.map((plan) => {
              const active = selected.some(
                (s) => String(s.planId) === String(plan.id),
              );
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => togglePlan(plan)}
                  className={`p-2 rounded-lg border text-center transition-all ${active ? "border-amber-500 bg-amber-50 ring-2 ring-amber-100" : "bg-white border-gray-200"}`}
                >
                  <div className="text-[10px] font-bold truncate text-gray-800">
                    {plan.planName}
                  </div>
                  <div className="text-[8px] text-gray-400 uppercase">
                    {plan.metalType}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {selected.length > 0 && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-xs font-bold text-gray-700 uppercase">
            Banner Configurations
          </h3>
          {selected.map((item) => (
            <div
              key={item.planId}
              className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-amber-500"
            >
              <button
                type="button"
                onClick={() => togglePlan({ id: item.planId })}
                className="absolute top-2 right-2 text-gray-300 hover:text-red-500"
              >
                <X size={16} />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-1">
                  <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                    Custom Image
                  </label>
                  <ImageUploadField
                    value={GetbaseUrl_Url() + item.bannerImage}
                    onChange={(v) => updateItem(item.planId, "bannerImage", v)}
                  />
                </div>

                <div className="md:col-span-2 grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Promo Title
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.displayTitle}
                      onChange={(e) =>
                        updateItem(item.planId, "displayTitle", e.target.value)
                      }
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Description
                    </label>
                    <input
                      className="w-full text-xs border rounded-lg px-2 py-2"
                      value={item.promoContent}
                      onChange={(e) =>
                        updateItem(item.planId, "promoContent", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      BG Color
                    </label>
                    <input
                      type="color"
                      className="w-full h-8"
                      value={item.bgColor}
                      onChange={(e) =>
                        updateItem(item.planId, "bgColor", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                      Text Color
                    </label>
                    <input
                      type="color"
                      className="w-full h-8"
                      value={item.textColor}
                      onChange={(e) =>
                        updateItem(item.planId, "textColor", e.target.value)
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function QuickPayPickerEditor({ value, onChange }) {
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStandardPlans()
      .then(setPlans)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  // ✅ handle both old format { plans: { id } } and new format { data: [...] }
  const selected = Array.isArray(value?.data)
    ? value.data
    : value?.plans?.id
      ? [
        {
          planId: value.plans.id,
          displayTitle: "",
          promoContent: "",
          image: "",
        },
      ]
      : [];

  const isSelected = (id) =>
    selected.some((s) => String(s.planId) === String(id));

  const togglePlan = (plan) => {
    if (isSelected(plan.id)) {
      onChange({
        data: selected.filter((s) => String(s.planId) !== String(plan.id)),
      });
    } else {
      onChange({
        data: [
          ...selected,
          {
            planId: plan.id,
            displayTitle: plan.name,
            promoContent: "",
            image: "",
          },
        ],
      });
    }
  };

  const updateItem = (planId, key, val) => {
    onChange({
      data: selected.map((s) =>
        String(s.planId) === String(planId) ? { ...s, [key]: val } : s,
      ),
    });
  };

  const filtered = plans.filter((p) =>
    (p.name || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Plan selector */}
      <div>
        <label className="block text-xs font-semibold text-gray-500 mb-2">
          QUICK PAY PLANS
        </label>
        <input
          type="text"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm mb-2"
          placeholder="Search quick pay plans..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {loading ? (
            <div className="text-sm text-gray-400">Loading...</div>
          ) : filtered.length === 0 ? (
            <div className="text-sm text-gray-400">No plans found</div>
          ) : (
            filtered.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => togglePlan(plan)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${isSelected(plan.id)
                  ? "bg-amber-500 text-white border-amber-500"
                  : "bg-white text-gray-700 border-gray-300"
                  }`}
              >
                <div>{plan.name}</div>
                <div className="text-[10px] opacity-70 uppercase">
                  {plan.metalType || plan.metal_type}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Banner configurations for selected plans */}
      {selected.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-3">
            BANNER CONFIGURATIONS
          </label>
          <div className="space-y-4">
            {selected.map((item) => (
              <div
                key={item.planId}
                className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-amber-500"
              >
                <button
                  type="button"
                  onClick={() => togglePlan({ id: item.planId })}
                  className="absolute top-2 right-2 text-gray-300 hover:text-red-500"
                >
                  <X size={16} />
                </button>

                <div className="grid grid-cols-2 gap-4">
                  {/* Image */}
                  <div>
                    <label className="block text-[10px] font-semibold text-gray-400 mb-1">
                      CUSTOM IMAGE
                    </label>
                    <ImageUploadField
                      value={item.image || ""}
                      onChange={(v) => updateItem(item.planId, "image", v)}
                    />
                  </div>

                  {/* Title + Description */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-400 mb-1">
                        PROMO TITLE
                      </label>
                      <input
                        className="w-full text-xs border rounded-lg px-2 py-2"
                        value={item.displayTitle || ""}
                        onChange={(e) =>
                          updateItem(
                            item.planId,
                            "displayTitle",
                            e.target.value,
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-gray-400 mb-1">
                        DESCRIPTION
                      </label>
                      <input
                        className="w-full text-xs border rounded-lg px-2 py-2"
                        value={item.promoContent || ""}
                        onChange={(e) =>
                          updateItem(
                            item.planId,
                            "promoContent",
                            e.target.value,
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UnifiedMultiPicker({ value, onChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sourceType, setSourceType] = useState("product_category");

  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchReferenceList(sourceType, search)
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceType, search]);

  const isSelected = (id) => selected.some((s) => String(s._id) === String(id));

  const toggleSelection = (item) => {
    if (isSelected(item._id)) {
      onChange(selected.filter((s) => String(s._id) !== String(item._id)));
    } else {
      if (selected.length >= 4) {
        toast.error("Maximum 4 items allowed");
        return;
      }
      // When first selecting, use the image from the Group/Category if it exists
      onChange([
        ...selected,
        {
          _id: item._id,
          _name: item._name,
          _type: sourceType,
          displayTitle: item._name,
          displayImage: item._image || "", // Initial image from database
          buttonText: "Explore Now",
        },
      ]);
    }
  };

  // SENIOR TIP: Use a functional update to ensure we don't lose data during async uploads
  const updateItem = (id, key, val) => {
    const nextSelected = selected.map((s) =>
      String(s._id) === String(id) ? { ...s, [key]: val } : s,
    );
    onChange(nextSelected);
  };

  const filtered = items.filter((i) =>
    (i._name || "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* 1. SOURCE SELECTOR TABS */}
      <div className="flex items-center justify-between">
        <div className="bg-gray-100 p-1 rounded-xl flex gap-1 w-fit">
          <button
            type="button"
            onClick={() => setSourceType("product_category")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${sourceType === "product_category" ? "bg-white shadow-sm text-blue-600" : "text-gray-500"}`}
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => setSourceType("product_group")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${sourceType === "product_group" ? "bg-white shadow-sm text-blue-600" : "text-gray-500"}`}
          >
            Product Groups
          </button>
        </div>
        <div className="relative w-48">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            className="w-full text-xs border rounded-lg pl-9 pr-3 py-2 focus:ring-2 focus:ring-blue-500/20"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* 2. SELECTION GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto p-2 border rounded-xl bg-gray-50">
        {loading ? (
          <div className="col-span-full py-6 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" /> Loading items...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-6 text-center text-xs text-gray-400">
            No items found
          </div>
        ) : (
          filtered.map((item) => (
            <button
              key={item._id}
              type="button"
              onClick={() => toggleSelection(item)}
              className={`p-2 rounded-lg border text-center transition-all ${isSelected(item._id) ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "bg-white border-gray-200 hover:border-blue-300"}`}
            >
              <div className="text-[10px] font-bold truncate text-gray-700">
                {item._name}
              </div>
            </button>
          ))
        )}
      </div>

      {/* 3. INDIVIDUAL CONFIGURATION FORMS */}
      {selected.length > 0 && (
        <div className="space-y-4 border-t pt-4">
          <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
            Configure Selection ({selected.length}/4)
          </h3>
          <div className="grid grid-cols-1 gap-3">
            {selected.map((item) => (
              <div
                key={item._id}
                className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-blue-500"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-blue-50 text-blue-700 uppercase">
                    {item._type === "product_category" ? "Category" : "Group"}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleSelection(item)}
                    className="text-gray-300 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Custom Upload Field for this specific Group/Category */}
                  <div className="bg-gray-50 p-3 rounded-xl border border-dashed border-gray-200">
                    <label className="text-[10px] font-bold text-gray-400 uppercase mb-2 block">
                      Display Image (Upload custom or use default)
                    </label>
                    <ImageUploadField
                      value={item.displayImage}
                      onChange={(newUrl) => {
                        console.log("Uploaded Image URL:", newUrl);
                        updateItem(item._id, "displayImage", newUrl);
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">
                        Display Title
                      </label>
                      <input
                        className="w-full text-sm border rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500/20 outline-none"
                        placeholder="e.g. Featured Gold"
                        value={item.displayTitle}
                        onChange={(e) =>
                          updateItem(item._id, "displayTitle", e.target.value)
                        }
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">
                        Button Text
                      </label>
                      <input
                        className="w-full text-sm border rounded-xl px-3 py-2 focus:ring-2 focus:ring-blue-500/20 outline-none"
                        placeholder="e.g. Explore"
                        value={item.buttonText}
                        onChange={(e) =>
                          updateItem(item._id, "buttonText", e.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EditModal({ section, onClose, onSave, saving, banners, galleries }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(section)));
  const schema = SECTION_SCHEMA[draft.sectionType];

  const updateTop = (key, val) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        topData: { ...d.customData.topData, [key]: val },
      },
    }));
  const updateSingle = (key, val) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: { ...d.customData.data, [key]: val },
      },
    }));

  const addCard = () => {
  if (!schema.fields?.length) return;
  if (schema.maxItems && draft.customData.data.length >= schema.maxItems) {
    toast.error(`Maximum ${schema.maxItems} items allowed`);
    return;
  }
    const blank = {};
    schema.fields.forEach((f) => {
      blank[f.key] = "";
    });
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: [
          ...d.customData.data,
          { _cid: Date.now() + Math.random(), ...blank },
        ],
      },
    }));
  };

  const updateCard = (cid, key, val) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: d.customData.data.map((c) =>
          c._cid === cid ? { ...c, [key]: val } : c,
        ),
      },
    }));

  const removeCard = (cid) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: d.customData.data.filter((c) => c._cid !== cid),
      },
    }));

  const handleTitleChange = (title) => setDraft((d) => ({ ...d, title }));

  const selectedBanners =
    draft.sectionType === "banner" ? draft.customData.data || [] : [];
  const setSelectedBanners = (value) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: typeof value === "function" ? value(d.customData.data) : value,
      },
    }));

  // productPicker data is the array of selected products
  const setPickedProducts = (products) =>
    setDraft((d) => ({
      ...d,
      customData: { ...d.customData, data: products },
    }));

  const setPickedReviews = (val) =>
    setDraft((d) => ({
      ...d,
      customData: {
        ...d.customData,
        data: typeof val === "function" ? val(d.customData.data) : val,
      },
    }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white rounded-t-2xl">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              {section.id ? "Edit Section" : "New Section"}
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">{schema.label}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-amber-950">
                Test Account
              </h3>
              <p className="mt-0.5 text-xs text-amber-800">
                Mark this homepage section as available for test accounts.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.customData.topData?.testAccountEnabled === true}
              onClick={() =>
                updateTop(
                  "testAccountEnabled",
                  draft.customData.topData?.testAccountEnabled !== true,
                )
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 ${
                draft.customData.topData?.testAccountEnabled === true
                  ? "bg-amber-500"
                  : "bg-gray-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  draft.customData.topData?.testAccountEnabled === true
                    ? "translate-x-6"
                    : "translate-x-1"
                }`}
              />
              <span className="sr-only">Enable test account</span>
            </button>
          </div>

          <div className="space-y-4">
            {/* Global Section Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Section Title{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={draft.title || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, title: e.target.value }))
                }
                placeholder="e.g. Featured Products"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            {/* Global Section Subtitle */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Section Subtitle{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={draft.subtitle || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, subtitle: e.target.value }))
                }
                placeholder="e.g. Check out our latest arrivals"
                className="w-full h-11 px-3 rounded-xl border border-gray-300 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            {/* Global Section Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Section Description{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <textarea
                value={draft.description || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, description: e.target.value }))
                }
                placeholder="Enter a brief description for this section..."
                className="w-full min-h-[80px] p-3 rounded-xl border border-gray-300 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-2">
              Section Background
            </label>
            <div className="flex gap-2 mb-3">
              {["color", "image"].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      customData: {
                        ...d.customData,
                        bg: { type: t, value: t === "color" ? "#ffffff" : "" },
                      },
                    }))
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-colors ${draft.customData.bg.type === t ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
                >
                  {t === "color" ? "Color" : "Image"}
                </button>
              ))}
            </div>
            {draft.customData.bg.type === "color" ? (
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.customData.bg.value || "#ffffff"}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      customData: {
                        ...d.customData,
                        bg: { ...d.customData.bg, value: e.target.value },
                      },
                    }))
                  }
                  className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={draft.customData.bg.value || ""}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      customData: {
                        ...d.customData,
                        bg: { ...d.customData.bg, value: e.target.value },
                      },
                    }))
                  }
                  className="w-36 rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            ) : (
              <ImageUploadField
                value={draft.customData.bg.value}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    customData: {
                      ...d.customData,
                      bg: { ...d.customData.bg, value: v },
                    },
                  }))
                }
              />
            )}
          </div>

          <div className="border-t border-gray-100" />

          {schema.topFields && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Configuration
              </h3>
              <FieldGroup
                fields={schema.topFields}
                values={draft.customData.topData}
                onChange={updateTop}
              />
            </div>
          )}

          {draft.sectionType === "banner" && (
            <BannerSelector
              banners={banners}
              selectedBanners={selectedBanners}
              setSelectedBanners={setSelectedBanners}
            />
          )}

          {/* PRODUCT PICKER — special dataType */}
          {schema.dataType === "productPicker" && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Select Products
              </h3>
              <ProductMultiPicker
                value={draft.customData.data}
                onChange={setPickedProducts}
              />
            </div>
          )}

          {schema.dataType === "unifiedPicker" && (
            <UnifiedMultiPicker
              value={draft.customData.data}
              onChange={(val) =>
                setDraft((d) => ({
                  ...d,
                  customData: { ...d.customData, data: val },
                }))
              }
            />
          )}

          {schema.dataType === "chitPicker" && (
            <ChitBannerPicker
              value={draft.customData.data}
              onChange={(val) =>
                setDraft((d) => ({
                  ...d,
                  customData: { ...d.customData, data: val },
                }))
              }
            />
          )}
          {schema.dataType === "quickPayPicker" && (
            <QuickPayPickerEditor
              value={draft.customData}
              onChange={(val) =>
                setDraft((d) => ({
                  ...d,
                  customData: { ...d.customData, ...val },
                }))
              }
            />
          )}
          {schema.dataType === "planPicker" && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Select Plans
              </h3>
              <PlanPicker
                value={draft.customData.data}
                onChange={(val) =>
                  setDraft((d) => ({
                    ...d,
                    customData: { ...d.customData, data: val },
                  }))
                }
              />
            </div>
          )}
          {schema.dataType === "giftCardPicker" && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Select Gift Cards
              </h3>
              <GiftCardPicker
                value={draft.customData.data}
                onChange={(val) =>
                  setDraft((d) => ({
                    ...d,
                    customData: { ...d.customData, data: val },
                  }))
                }
              />
            </div>
          )}
          {schema.dataType === "galleryPicker" && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Select Gallery Items
              </h3>
              <GallerySelector
                selectedItems={draft.customData.data || []}
                setSelectedItems={(val) =>
                  setDraft((d) => ({
                    ...d,
                    customData: {
                      ...d.customData,
                      data:
                        typeof val === "function"
                          ? val(d.customData.data)
                          : val,
                    },
                  }))
                }
                items={galleries} // Use the galleries passed from props
              />
            </div>
          )}

          {schema.dataType === "reviewPicker" && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Select Reviews
              </h3>
              <ReviewSelector
                selectedItems={draft.customData.data}
                setSelectedItems={setPickedReviews}
              />
            </div>
          )}

          {schema.dataType === "chitSchemePicker" && (
            <ChitSchemePickerEditor
              value={draft.customData.data}
              onChange={(val) =>
                setDraft((d) => ({
                  ...d,
                  customData: { ...d.customData, data: val },
                }))
              }
            />
          )}

          {draft.sectionType !== "banner" &&
            schema.dataType !== "productPicker" &&
            schema.dataType !== "galleryPicker" &&
            schema.dataType !== "reviewPicker" &&
            schema.dataType !== "planPicker" &&
            schema.dataType !== "giftCardPicker" &&
            schema.dataType !== "chitPicker" &&
            schema.dataType !== "unifiedPicker" &&
            schema.dataType !== "chitSchemePicker" && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Section Data
                  </h3>
                  {schema.dataType === "list" && schema.fields?.length > 0 && (
                    
                    <button
                      type="button"
                      onClick={addCard}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      <Plus size={14} /> Add {schema.cardLabel}
                    </button>
                  )}
                </div>

                {schema.dataType === "none" && (
                  <p className="text-sm text-gray-400 italic">
                    This section has no additional list data — see Configuration
                    above.
                  </p>
                )}

                {schema.dataType === "single" && (
                  <FieldGroup
                    fields={schema.fields || []}
                    values={draft.customData.data}
                    onChange={updateSingle}
                  />
                )}

                {schema.dataType === "list" && (
                  <div className="space-y-3">
                    {draft.customData.data.length === 0 && (
                      <p className="text-sm text-gray-400 italic">
                        No {schema.cardLabel?.toLowerCase()}s yet.
                      </p>
                    )}
                    {draft.customData.data.map((card, i) => (
                      <div
                        key={card._cid}
                        className="relative rounded-xl border border-gray-200 p-4 bg-gray-50/60"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-gray-500">
                            {schema.cardLabel} {i + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCard(card._cid)}
                            className="p-1 rounded-md text-red-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <FieldGroup
                          fields={schema.fields || []}
                          values={card}
                          onChange={(key, val) =>
                            updateCard(card._cid, key, val)
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
        </div>

        <div className="sticky bottom-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-gray-100 bg-white rounded-b-2xl">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(draft)}
            disabled={saving || !draft.sectionKey}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            {saving ? "Saving..." : "Save Section"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ChitSchemePickerEditor({ value, onChange }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const data =
    value && typeof value === "object" && !Array.isArray(value) ? value : {};

  // 1. Fetch plans from API
  useEffect(() => {
    let active = true;
    async function loadChitPlans() {
      try {
        setLoading(true);
        const res = await apiPost(GetbaseUrl_Url("chit-plan/list"), {
          page: 1,
          limit: 100,
        });
        if (active) {
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.rows)
              ? res.data.rows
              : [];
          setPlans(list);
        }
      } catch (err) {
        if (active) toast.error("Failed to load chit schemes: " + err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadChitPlans();
    return () => {
      active = false;
    };
  }, []);

  // 2. Extract all amounts from frequencyAmounts JSON
  const extractAmounts = (freqData) => {
    if (!freqData) return [];
    let parsed = freqData;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return [];
      }
    }
    const amounts = new Set();
    Object.values(parsed).forEach((freq) => {
      if (Array.isArray(freq?.amounts)) {
        freq.amounts.forEach((a) => {
          if (a !== null && a !== undefined) amounts.add(Number(a));
        });
      }
    });
    return Array.from(amounts).sort((a, b) => a - b);
  };

  // 3. Select a scheme — only takes planId & amounts; keeps your custom inputs intact
  const handleSelectPlan = (plan) => {
    const rawFreq = plan.frequencyAmounts ?? plan.frequency_amounts;
    const allAmounts = extractAmounts(rawFreq);

    onChange({
      ...data,
      planId: plan.id, // Primary Key saved
      planName: plan.planName || plan.plan_name,
      metalType: plan.metalType || plan.metal_type || "",
      // User enters custom title, subtitle, image (does not overwrite with scheme data)
      image: data.image || "",
      title: data.title || "",
      subtitle: data.subtitle || "",
      amounts: allAmounts, // Amounts from the plan
      popularAmount: allAmounts[0] ?? null, // Default first amount as popular
      buttonText: data.buttonText || "Join Scheme",
      buttonColor: data.buttonColor || "#1E40AF",
      aspectRatio: "1.5", // Default 1.5
    });
  };

  const update = (key, val) => onChange({ ...data, [key]: val });

  const filtered = plans.filter((p) => {
    const name = (p.planName || p.plan_name || "").toLowerCase();
    return name.includes(search.toLowerCase());
  });

  return (
    <div className="space-y-5 border-t pt-4">
      {/* Search & Scheme Select */}
      <div>
        <label className="block text-xs font-bold text-gray-700 uppercase mb-2">
          Select Scheme from Database
        </label>
        <div className="relative mb-2">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            className="w-full text-xs border rounded-lg pl-9 pr-3 py-2"
            placeholder="Search schemes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 border rounded-xl bg-gray-50">
          {loading ? (
            <div className="col-span-full py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Loading schemes...
            </div>
          ) : filtered.length === 0 ? (
            <div className="col-span-full py-4 text-center text-xs text-gray-400">
              No schemes found
            </div>
          ) : (
            filtered.map((p) => {
              const active = Number(data.planId) === Number(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPlan(p)}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    active
                      ? "border-blue-600 bg-blue-50 ring-2 ring-blue-100"
                      : "bg-white border-gray-200 hover:border-blue-300"
                  }`}
                >
                  <div className="text-xs font-bold truncate text-gray-800">
                    {p.planName || p.plan_name}
                  </div>
                  <div className="text-[10px] text-gray-400 uppercase">
                    ID: {p.id} • {p.metalType || p.metal_type || "all"}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Configuration Form once Scheme is chosen */}
      {data.planId && (
        <div className="p-4 border rounded-2xl bg-white shadow-sm space-y-4 border-l-4 border-l-blue-600">
          <div className="flex items-center justify-between pb-2 border-b">
            <span className="text-xs font-bold text-gray-800 uppercase">
              Selected: {data.planName}
            </span>
            <span className="text-[10px] bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded">
              PK: {data.planId}
            </span>
          </div>

          {/* Image & Aspect Ratio */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Scheme Image (Upload here)
              </label>
              <ImageUploadField
                value={data.image || ""}
                onChange={(url) => update("image", url)}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Aspect Ratio
              </label>
              <select
                className="w-full text-xs border rounded-lg px-2.5 py-2 bg-white"
                value={data.aspectRatio || "1.5"}
                onChange={(e) => update("aspectRatio", e.target.value)}
              >
                <option value="1.5">1.5</option>
              </select>
            </div>
          </div>

          {/* Title & Subtitle entered by user */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Display Title
              </label>
              <input
                type="text"
                className="w-full text-xs border rounded-lg px-2.5 py-2"
                value={data.title || ""}
                placeholder="Enter title here..."
                onChange={(e) => update("title", e.target.value)}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Subtitle
              </label>
              <input
                type="text"
                className="w-full text-xs border rounded-lg px-2.5 py-2"
                value={data.subtitle || ""}
                placeholder="Enter subtitle here..."
                onChange={(e) => update("subtitle", e.target.value)}
              />
            </div>
          </div>

          {/* Amounts selection: Click ANYWHERE on badge to set as Popular */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-bold text-gray-500 uppercase">
                Amounts (Click any badge to select it as Popular)
              </label>
              {data.popularAmount && (
                <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                  Current Popular: ₹{data.popularAmount}
                </span>
              )}
            </div>

            {!data.amounts || data.amounts.length === 0 ? (
              <p className="text-xs text-gray-400 italic">
                No amounts configured in this scheme.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {data.amounts.map((amt) => {
                  const isPop = Number(data.popularAmount) === Number(amt);
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => update("popularAmount", amt)}
                      className={`flex items-center gap-2 border rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                        isPop
                          ? "border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-300 shadow-sm"
                          : "border-gray-200 bg-white text-gray-700 hover:border-amber-300 hover:bg-amber-50/40"
                      }`}
                    >
                      <span>₹{amt}</span>
                      {isPop ? (
                        <span className="text-[10px] bg-amber-500 text-white px-1.5 py-0.5 rounded font-bold uppercase">
                          Popular ★
                        </span>
                      ) : (
                        <span className="text-gray-300 text-sm">☆</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Button Text & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Button Text
              </label>
              <input
                type="text"
                className="w-full text-xs border rounded-lg px-2.5 py-2"
                value={data.buttonText || ""}
                placeholder="Join Scheme"
                onChange={(e) => update("buttonText", e.target.value)}
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                Button Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  className="w-9 h-8 rounded border p-0.5 cursor-pointer"
                  value={data.buttonColor || "#1E40AF"}
                  onChange={(e) => update("buttonColor", e.target.value)}
                />
                <input
                  type="text"
                  className="w-full text-xs border rounded-lg px-2.5 py-2 font-mono uppercase"
                  value={data.buttonColor || "#1E40AF"}
                  onChange={(e) => update("buttonColor", e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HomepageBuilder() {
  const [sections, setSections] = useState([]);
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingDraft, setEditingDraft] = useState(null);
  const [galleries, setGalleries] = useState([]);
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);

  const loadSections = useCallback(async () => {
    try {
      setLoading(true);
      const result = await apiPost(ENDPOINTS.list, { page: 1, limit: 100 });
      setSections(
        (result.data || [])
          .map(rowToDraft)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBanners = useCallback(async () => {
    try {
      setBannersLoading(true);
      const result = await fetchBanners();
      setBanners(
        result
          .map(normalizeBanner)
          .filter((b) => b.id !== null && b.id !== undefined),
      );
    } catch (err) {
      console.error("Banner load error:", err);
      toast.error(`Failed to load banners: ${err.message}`);
    } finally {
      setBannersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSections();
    loadBanners();
  }, [loadSections, loadBanners]);
  useEffect(() => {
    fetchGalleryList().then(setGalleries).catch(console.error);
  }, []);

  const handleDragStart = (idx) => {
    dragItem.current = idx;
  };
  const handleDragEnter = (idx) => {
    dragOverItem.current = idx;
  };
  const handleDragEnd = async () => {
    const from = dragItem.current;
    const to = dragOverItem.current;
    dragItem.current = null;
    dragOverItem.current = null;
    if (from === null || to === null || from === to) return;
    const list = [...sections];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    const reordered = list.map((section, index) => ({
      ...section,
      sortOrder: index,
    }));
    setSections(reordered);
    try {
      await Promise.all(
        reordered.map((section) =>
          apiPost(ENDPOINTS.update, {
            id: section.id,
            sortOrder: section.sortOrder,
          }),
        ),
      );
      toast.success("Section order updated");
    } catch (err) {
      toast.error(err.message);
      loadSections();
    }
  };

  const toggleStatus = async (section) => {
    const confirmed = await confirmToggle({
      title: "Change Section Status?",
      text: `Are you sure you want to change the status? ${section.status === "1" ? "It will be unpublished." : "It will be published."}`,
      confirmText: "Change Status",
    });
    if (!confirmed) return;
    try {
      const result = await apiPost(ENDPOINTS.toggle, { id: section.id });
      toast.success(result.message);
      loadSections();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const removeSection = async (id) => {
    const confirmed = await confirmToggle({
      title: "Delete Section?",
      text: "This action cannot be undone.",
      confirmText: "Delete",
    });
    if (!confirmed) return;
    try {
      const result = await apiPost(ENDPOINTS.delete, { id });
      toast.success(result.message);
      loadSections();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openNewSection = (type) => {
    const schema = SECTION_SCHEMA[type];
    const sectionKey = MULTI_USE_TYPES.has(type)
      ? `${schema.key || slugify(schema.label)}_${Date.now()}`
      : schema.key || slugify(schema.label);
    setEditingDraft({
      id: null,
      sectionKey,
      sectionType: type,
      title: "",
      subtitle: "",
      description: "",
      status: "1",
      sortOrder: sections.length,
      customData: DEFAULT_CUSTOM_DATA(type),
    });
  };

  const saveSection = async (draft) => {
    try {
      if (
        draft.sectionType === "banner" &&
        (!Array.isArray(draft.customData.data) ||
          draft.customData.data.length === 0)
      ) {
        toast.error("Please select at least one banner");
        return;
      }
      setSaving(true);
      const payload = draftToPayload(draft);
      const endpoint = draft.id ? ENDPOINTS.update : ENDPOINTS.create;
      const result = await apiPost(endpoint, payload);
      toast.success(result.message);
      setEditingDraft(null);
      await loadSections();
    } catch (err) {
      console.error("Save section error:", err);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const tagFor = (section) => {
    const t = section.customData?.topData || {};
    return t.parentCategory || t.parentSubcategory || t.tag || null;
  };

  function AvailableSections({ sections, onAdd }) {
    const addedTypes = new Set(
      sections
        .filter((s) => !MULTI_USE_TYPES.has(s.sectionType))
        .map((s) => s.sectionType),
    );
    const availableSections = Object.entries(SECTION_SCHEMA).filter(
      ([key]) => MULTI_USE_TYPES.has(key) || !addedTypes.has(key),
    );

    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">
            Available Sections
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Sections you can add to the homepage
          </p>
        </div>
        <div className="p-3 w-80">
          {availableSections.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-gray-400">
                All sections have been added
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {availableSections.map(([key, schema]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onAdd(key)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-emerald-50 hover:border-emerald-200 transition-colors text-left group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-800">
                        {schema.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500">
                        {schema.dataType === "productPicker"
                          ? "multi-pick"
                          : schema.dataType}
                      </span>
                      {MULTI_USE_TYPES.has(key) && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-500">
                          repeatable
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5 truncate">
                      {schema.description}
                    </p>
                  </div>
                  <Plus
                    size={16}
                    className="shrink-0 text-gray-400 group-hover:text-emerald-600"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col">
      <div className="px-5 py-4 border-b border-gray-100 bg-white rounded-t-2xl">
        <h1 className="text-3xl font-bold text-teal-700 ">Homepage Builder</h1>
        <p className="text-xs text-gray-400 mt-1">Add to homepage</p>
      </div>
      <div className="p-2 grid md:flex justify-between gap-10">
        <div className="">
          <AvailableSections sections={sections} onAdd={openNewSection} />
        </div>
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100 w-full">
          {loading ? (
            <div className="py-16 text-center text-gray-500">Loading...</div>
          ) : sections.length === 0 ? (
            <div className="py-16 text-center text-gray-500">
              No sections found
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {sections.map((section, idx) => {
                const schema = SECTION_SCHEMA[section.sectionType];
                if (!schema) return null;
                const tag = tagFor(section);
                const published = section.status === "1";
                const testAccountEnabled =
                  section.customData?.topData?.testAccountEnabled === true;
                const bannerCount =
                  section.sectionType === "banner"
                    ? Array.isArray(section.customData.data)
                      ? section.customData.data.length
                      : 0
                    : null;
                const productCount =
                  schema.dataType === "productPicker"
                    ? Array.isArray(section.customData.data)
                      ? section.customData.data.length
                      : 0
                    : null;

                return (
                  <div
                    key={section.id}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragEnter={() => handleDragEnter(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center gap-3 rounded-xl border border-gray-100 px-4 py-3.5 transition-colors ${published ? "bg-gray-50/70" : "bg-gray-50/30 opacity-70"}`}
                  >
                    <button className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 cursor-grab active:cursor-grabbing">
                      <GripVertical size={15} />
                    </button>
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span className="font-semibold text-sm text-gray-800 whitespace-nowrap">
                        {section.title || schema.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-600 whitespace-nowrap">
                        {schema.label}
                      </span>                      
                      {bannerCount !== null && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-600">
                          {bannerCount} banners
                        </span>
                      )}
                      {productCount !== null && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-600">
                          {productCount} products
                        </span>
                      )}
                      {tag && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-600 truncate max-w-[220px]">
                          {tag}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {testAccountEnabled && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 whitespace-nowrap">
                          Test Account
                        </span>
                      )}
                      <Badge status={section.status} />
                      <button
                        onClick={() => setEditingDraft(section)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-white"
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        onClick={() => toggleStatus(section)}
                        title={published ? "Unpublish" : "Publish"}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border ${published ? "border-gray-300 text-gray-700 hover:bg-white" : "border-emerald-300 text-emerald-700 hover:bg-emerald-50"}`}
                      >
                        {published ? <EyeOff size={13} /> : <Eye size={13} />}
                        {published ? "Hide" : "Publish"}
                      </button>
                      <button
                        onClick={() => removeSection(section.id)}
                        className="p-2 rounded-lg border border-red-200 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {editingDraft && (
        <EditModal
          section={editingDraft}
          onClose={() => setEditingDraft(null)}
          onSave={saveSection}
          saving={saving}
          banners={banners}
          galleries={galleries}
        />
      )}
      {bannersLoading && (
        <div className="fixed bottom-5 right-5 bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-3 text-sm text-gray-600">
          Loading banners...
        </div>
      )}
    </div>
  );
}