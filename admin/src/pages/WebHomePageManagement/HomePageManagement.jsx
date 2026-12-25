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
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import RichTextEditor from "../../components/ui/RichTextEditor";
const SECTIONS_BASE = `${GetbaseUrl_Url("")}web-homepage/sections`;

const ENDPOINTS = {
  list: `${SECTIONS_BASE}/list`,
  get: `${SECTIONS_BASE}/get`,
  create: `${SECTIONS_BASE}/create`,
  update: `${SECTIONS_BASE}/update`,
  delete: `${SECTIONS_BASE}/delete`,
  toggle: `${SECTIONS_BASE}/toggle`,
  uploadImage: `${SECTIONS_BASE}/upload-image`,
  banners: `${GetbaseUrl_Url("")}list-home-sliders`,
  gallery: `${GetbaseUrl_Url("")}gallery-list`,
  reviews: `${GetbaseUrl_Url("")}review-list`,
  references: {
    product: `${GetbaseUrl_Url("")}web-homepage/references/product`,
    product_group: `${GetbaseUrl_Url("")}web-homepage/references/product-group`,
    product_category: `${GetbaseUrl_Url("")}web-homepage/references/category`,
    category_products: `${GetbaseUrl_Url("")}web-homepage/references/category-products`,
  },
};

// MASTER LIST: Add types here to make them repeatable
const MULTI_USE_TYPES = new Set([
  "custom_block",
  "product",
  "product_category",
  "products",
  "categories_data",
  "unified_grid",
  "custom_block",
  "static_content",
  "static_template",
  "list",
  "grid",
  "slider",
  "tabs",
  "product_grid",
  "product_slider",
  "product_tabs",
  "category_grid",
  "category_slider",
  "gallery",
  "banner",
  "icon_data",
  "quickpay",
  "user_card_slider_data",
  "plans",
  "chit_card_banner",
  "gift_card",
  "discover",
  "company_info",
  "locate_us",
  "user_reviews",
  "contact_data",
  "social_connect_data",
]);


const DEFAULT_ANIMATION = {
  type: "none",
  duration: 0.6,
  delay: 0,
  once: true,
  amount: 0.2,
  easing: "easeOut",

  hidden: { opacity: 0, x: 0, y: 30, scale: 1, rotate: 0, blur: 0 },
  visible: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, blur: 0 },
};

const ANIMATION_OPTIONS = [
  { value: "none", label: "No Animation" },
  { value: "fade", label: "Fade In" },
  { value: "fade-up", label: "Fade Up" },
  { value: "fade-down", label: "Fade Down" },
  { value: "fade-left", label: "Fade Left" },
  { value: "fade-right", label: "Fade Right" },
  { value: "scale", label: "Scale In" },
  { value: "zoom", label: "Zoom In" },
  { value: "slide-up", label: "Slide Up" },
  { value: "slide-down", label: "Slide Down" },
  { value: "slide-left", label: "Slide Left" },
  { value: "slide-right", label: "Slide Right" },
  { value: "custom", label: "Custom Motion" }, // NEW
];

const EASING_OPTIONS = [
  { value: "linear", label: "Linear" },
  { value: "easeIn", label: "Ease In" },
  { value: "easeOut", label: "Ease Out" },
  { value: "easeInOut", label: "Ease In Out" },
  { value: "circOut", label: "Smooth (Circ Out)" },
  { value: "backOut", label: "Overshoot (Back Out)" },
  { value: "anticipate", label: "Anticipate" },
  { value: "spring", label: "Spring" },
];

const CSS_EASING = {
  linear: "linear",
  easeIn: "ease-in",
  easeOut: "ease-out",
  easeInOut: "ease-in-out",
  circOut: "cubic-bezier(0, 0.55, 0.45, 1)",
  backOut: "cubic-bezier(0.34, 1.56, 0.64, 1)",
  anticipate: "cubic-bezier(0.36, 0, 0.66, -0.56)",
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
};

// Cleans "" / NaN values (from empty number boxes) before saving
const sanitizeAnimation = (anim = {}) => {
  const clean = (state = {}, fallback) =>
    Object.fromEntries(
      Object.keys({ ...fallback, ...state }).map((k) => {
        const n = Number(state[k]);
        const bad = state[k] === "" || state[k] == null || Number.isNaN(n);
        return [k, bad ? (fallback[k] ?? 0) : n];
      }),
    );

  return {
    ...DEFAULT_ANIMATION,
    ...anim,
    hidden: clean(anim.hidden, DEFAULT_ANIMATION.hidden),
    visible: clean(anim.visible, DEFAULT_ANIMATION.visible),
  };
};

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

  // SENIOR TIP: Always append text fields BEFORE the file field
  // so Multer can populate req.body before processing the file.
  if (desiredFilename) fd.append("filename", desiredFilename);
  fd.append("image", file);

  const res = await fetch(ENDPOINTS.uploadImage, {
    method: "POST",
    headers: {
      // Do NOT set 'Content-Type': 'application/json' here
      Authorization: `Bearer ${token}`,
    },
    body: fd,
  });

  const result = await res.json();

  // If backend returns status 400 or 500, this will catch the specific message
  if (!res.ok) {
    throw new Error(result.message || "Server rejected the upload");
  }

  // Your backend returns { success: true, data: { url: "..." } }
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

// function getReferenceImage(item) {
//   // Priority 1: Group/Category images
//   const img =
//     item?.productGroupImage ??
//     item?.group_image ??
//     item?.categoryImage ??
//     item?.category_image;
//   if (img) return img;

//   // Priority 2: Product Model image
//   if (item?.model?.imageUrl) return item.model.imageUrl;
//   return item?.image ?? item?.image_url ?? "";
// }

function getReferenceImage(item) {
  // Look for full working URL first
  if (item?.imageUrl) return item.imageUrl;
  if (item?.image_url) return item.image_url;
  if (item?.model?.imageUrl) return item.model.imageUrl;

  // Fallback to filename
  return (
    item?.productGroupImage ||
    item?.group_image ||
    item?.categoryImage ||
    item?.category_image ||
    item?.image ||
    ""
  );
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

async function fetchReferenceList(refType, search = "") {
  const url = ENDPOINTS.references[refType];
  if (!url) throw new Error("Invalid reference type");
  const token = localStorage.getItem("token");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ page: 1, limit: 500, search }),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result?.message || `Failed to load ${refType}`);
  const list = extractReferenceList(result)
    .map((item) => ({
      ...item,
      _id: String(getReferenceId(item) ?? ""),
      _name: String(getReferenceName(item)),
      _image: getReferenceImage(item),
      _group: getReferenceGroup(item) ?? "",
    }))
    .filter((item) => item._id);
  if (list.length === 0) {
    console.warn(
      `[fetchReferenceList] "${refType}" returned no usable items. Raw response:`,
      result,
    );
  }
  return list;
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
    name: p.plan_name ?? p.planName ?? `Plan #${p.id}`,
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
  }));
}

const ASYNC_SOURCES = {
  purity: fetchPurityOptions,
  category: () => fetchReferenceList("product_category"),
  plan: fetchPlanOptions,
  standard_plan: () => fetchStandardPlans(),
};

function resolveImageUrl(url) {
  if (!url) return "";
  // If it's already a full URL (http...), return it
  if (/^https?:\/\//i.test(url)) return url;

  // Otherwise, append your base URL
  const base = GetbaseUrl_Url("").replace(/\/+$/, "");
  const cleanPath = url.startsWith("/") ? url : `/${url}`;
  return `${base}${cleanPath}`;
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


function getAnimationVariants(type, reducedMotion = false) {
  const defaultVariants = {
    hidden: {
      opacity: 0,
      x: 0,
      y: 30,
      scale: 1,
      rotate: 0,
    },
    visible: {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      rotate: 0,
    },
  };

  if (reducedMotion || !type || type === "none") {
    return {
      hidden: {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotate: 0,
      },
      visible: {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotate: 0,
      },
    };
  }

  const animations = {
    fade: {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
    },

    fade_in: {
      hidden: { opacity: 0 },
      visible: { opacity: 1 },
    },

    fade_up: {
      hidden: { opacity: 0, y: 50 },
      visible: { opacity: 1, y: 0 },
    },

    fade_down: {
      hidden: { opacity: 0, y: -50 },
      visible: { opacity: 1, y: 0 },
    },

    fade_left: {
      hidden: { opacity: 0, x: 50 },
      visible: { opacity: 1, x: 0 },
    },

    fade_right: {
      hidden: { opacity: 0, x: -50 },
      visible: { opacity: 1, x: 0 },
    },

    slide_up: {
      hidden: { opacity: 0, y: 50 },
      visible: { opacity: 1, y: 0 },
    },

    slide_down: {
      hidden: { opacity: 0, y: -50 },
      visible: { opacity: 1, y: 0 },
    },

    slide_left: {
      hidden: { opacity: 0, x: 50 },
      visible: { opacity: 1, x: 0 },
    },

    slide_right: {
      hidden: { opacity: 0, x: -50 },
      visible: { opacity: 1, x: 0 },
    },

    scale: {
      hidden: { opacity: 0, scale: 0.85 },
      visible: { opacity: 1, scale: 1 },
    },

    zoom: {
      hidden: { opacity: 0, scale: 0.85 },
      visible: { opacity: 1, scale: 1 },
    },

    zoom_in: {
      hidden: { opacity: 0, scale: 0.85 },
      visible: { opacity: 1, scale: 1 },
    },

    rotate: {
      hidden: { opacity: 0, rotate: -5 },
      visible: { opacity: 1, rotate: 0 },
    },
  };

  const normalizedType = String(type)
    .toLowerCase()
    .replace(/-/g, "_");

  const selected = animations[normalizedType];

  if (!selected) {
    return defaultVariants;
  }

  return {
    hidden: {
      ...defaultVariants.hidden,
      ...selected.hidden,
    },
    visible: {
      ...defaultVariants.visible,
      ...selected.visible,
    },
  };
}

const MOTION_PROPS = [
  { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.05 },
  { key: "x", label: "Horizontal Axis (X px)", min: -500, max: 500, step: 1 },
  { key: "y", label: "Vertical Axis (Y px)", min: -500, max: 500, step: 1 },
  { key: "scale", label: "Scale", min: 0, max: 3, step: 0.05 },
  { key: "rotate", label: "Rotate (deg)", min: -360, max: 360, step: 1 },
  { key: "blur", label: "Blur (px)", min: 0, max: 30, step: 1 },
];

function AnimationVariantFields({
  title,
  hint,
  variantKey,
  animation,
  setPathValue,
}) {
  return (
    <div className="rounded-2xl border border-purple-100 bg-white p-5 space-y-4">
      <div>
        <h4 className="text-sm font-bold text-gray-800">{title}</h4>
        {hint && <p className="text-[11px] text-gray-400 mt-0.5">{hint}</p>}
      </div>

      <div className="space-y-4">
        {MOTION_PROPS.map((p) => {
          const current =
            animation?.[variantKey]?.[p.key] ??
            DEFAULT_ANIMATION[variantKey][p.key] ??
            0;

          const set = (v) =>
            setPathValue(`customData.animation.${variantKey}.${p.key}`, v);

          return (
            <div key={p.key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                  {p.label}
                </label>
                <input
                  type="number"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={current}
                  onChange={(e) =>
                    set(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  className="w-20 border border-gray-300 rounded-lg px-2 py-1 text-xs text-right focus:ring-2 focus:ring-purple-500/20 outline-none"
                />
              </div>
              <input
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                value={Number(current) || 0}
                onChange={(e) => set(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AnimationPreview({ animation }) {
  const [played, setPlayed] = useState(false);

  const replay = useCallback(() => {
    setPlayed(false);
    setTimeout(() => setPlayed(true), 80);
  }, []);

  useEffect(() => {
    replay();
  }, [replay]);

  const state = played
    ? { ...DEFAULT_ANIMATION.visible, ...(animation?.visible || {}) }
    : { ...DEFAULT_ANIMATION.hidden, ...(animation?.hidden || {}) };

  const duration = Number(animation?.duration ?? DEFAULT_ANIMATION.duration);
  const delay = Number(animation?.delay ?? DEFAULT_ANIMATION.delay);
  const ease = CSS_EASING[animation?.easing || "easeOut"];

  return (
    <div className="rounded-2xl border border-purple-100 bg-white p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-gray-800">Live Preview</h4>
        <button
          type="button"
          onClick={replay}
          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
        >
          Replay
        </button>
      </div>

      <div className="h-44 rounded-xl bg-gray-50 border border-dashed border-gray-200 overflow-hidden flex items-center justify-center">
        <div
          className="w-32 h-20 rounded-xl bg-gradient-to-br from-blue-500 to-teal-500 text-white text-xs font-bold flex items-center justify-center shadow-lg"
          style={{
            opacity: Number(state.opacity) || 0,
            transform: `translate(${Number(state.x) || 0}px, ${Number(state.y) || 0}px) scale(${Number(state.scale) || 0}) rotate(${Number(state.rotate) || 0}deg)`,
            filter: `blur(${Number(state.blur) || 0}px)`,
            transition: played
              ? `all ${duration}s ${ease} ${delay}s`
              : "none",
          }}
        >
          Section
        </div>
      </div>
    </div>
  );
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
const SECTION_LAYOUT = {
  width: {
    type: "select", // Change to select
    label: "Section Width",
    options: [
      { value: "full", label: "Full Width" },
      { value: "container", label: "Centered Container" },
    ],
    default: "container",
  },
  autoplay: {
    type: "toggle", // Change to toggle
    label: "Autoplay Slider",
    toggleLabel: "Enable sliding automatically",
    default: true,
  },

  size: {
    type: "select",
    label: "Section Size",
    options: [
      {
        value: "full",
        label: "Full Page",
      },
      {
        value: "half",
        label: "Half Page",
      },
    ],
    default: "full",
  },
  cta: {
    type: "object",
    label: "CTA Button",

    fields: [
      {
        key: "enabled",
        type: "boolean",
        label: "Show CTA",
        default: false,
      },

      {
        key: "text",
        type: "text",
        label: "CTA Text",
        default: "View More",
      },

      {
        key: "link",
        type: "text",
        label: "CTA Link",
        default: "",
      },

      {
        key: "backgroundColor",
        type: "color",
        label: "CTA Background Color",
        default: "#086656",
      },

      {
        key: "textColor",
        type: "color",
        label: "CTA Text Color",
        default: "#ffffff",
      },
    ],
  },
};

const DISPLAY_FIELDS = {
  displayType: {
    type: "select",
    label: "Display Type",
    options: [
      {
        value: "cards",
        label: "Cards",
      },
      {
        value: "grid",
        label: "Grid",
      },
    ],
    default: "cards",
  },

  displayCount: {
    type: "number",
    label: "Number of Cards",
    default: 4,
    min: 1,
    max: 50,

    showWhen: {
      field: "displayType",
      value: "cards",
    },
  },

  gridCount: {
    type: "number",
    label: "Number of Grids",
    default: 2,
    min: 1,
    max: 12,

    showWhen: {
      field: "displayType",
      value: "grid",
    },
  },
};

const SECTION_SCHEMA = {
  /* =========================================================
  STATIC CONTENT
========================================================= */

  static_content: {
    label: "Static Content",

    description: "Static text, image and button content",

    dataType: "single",

    layout: {
      ...SECTION_LAYOUT,
    },

    fields: [
      {
        key: "description",
        label: "Description",
        type: "textarea",
      },

      // {
      //   key: "image",
      //   label: "Image",
      //   type: "image",
      // },
      {
        key: "images",
        label: "Gallery Images",
        type: "multiImage",
        max: 10,
      },

      {
        key: "buttonText",
        label: "Button Text",
        type: "text",
      },

      {
        key: "buttonLink",
        label: "Button Link",
        type: "text",
      },
    ],
  },

    static_content: {
    label: "Static Content",

    description: "Static text, image and button content",

    dataType: "single",

    layout: {
      ...SECTION_LAYOUT,
    },

    fields: [
      {
        key: "description",
        label: "Description",
        type: "textarea",
      },

      // {
      //   key: "image",
      //   label: "Image",
      //   type: "image",
      // },
      {
        key: "images",
        label: "Gallery Images",
        type: "multiImage",
        max: 10,
      },

      {
        key: "buttonText",
        label: "Button Text",
        type: "text",
      },

      {
        key: "buttonLink",
        label: "Button Link",
        type: "text",
      },
    ],
  },

  /* =========================================================
  OUR BRANDS
  Left: 2x2 grid (4 images, each with its own link)
  Right: 1 big image with its own link
========================================================= */

  our_brands: {
    label: "Our Brands",

    description:
      "Left side 4-image grid (each image with its own link) and right side single image with link",

    dataType: "single",

    layout: {
      ...SECTION_LAYOUT,
    },

    fields: [
      /* ---------- Section heading ---------- */
      {
        key: "title",
        label: "Section Title",
        type: "text",
      },

      /* ---------- LEFT GRID : Image 1 (Top-Left) ---------- */
      {
        key: "left_image_1",
        label: "Left Grid - Image 1 (Top Left)",
        type: "image",
      },
      {
        key: "left_image_1_link",
        label: "Left Grid - Image 1 Link",
        type: "text",
      },

      /* ---------- LEFT GRID : Image 2 (Top-Right) ---------- */
      {
        key: "left_image_2",
        label: "Left Grid - Image 2 (Top Right)",
        type: "image",
      },
      {
        key: "left_image_2_link",
        label: "Left Grid - Image 2 Link",
        type: "text",
      },

      /* ---------- LEFT GRID : Image 3 (Bottom-Left) ---------- */
      {
        key: "left_image_3",
        label: "Left Grid - Image 3 (Bottom Left)",
        type: "image",
      },
      {
        key: "left_image_3_link",
        label: "Left Grid - Image 3 Link",
        type: "text",
      },

      /* ---------- LEFT GRID : Image 4 (Bottom-Right) ---------- */
      {
        key: "left_image_4",
        label: "Left Grid - Image 4 (Bottom Right)",
        type: "image",
      },
      {
        key: "left_image_4_link",
        label: "Left Grid - Image 4 Link",
        type: "text",
      },

      /* ---------- RIGHT GRID : Single big image ---------- */
      {
        key: "right_image",
        label: "Right Grid - Image",
        type: "image",
      },
      {
        key: "right_image_link",
        label: "Right Grid - Image Link",
        type: "text",
      },
    ],
  },

  occasions_gif_showcase: {
    key: "occasions_gif_showcase",
    label: "Occasions GIF Showcase",
    description: "GIF upload cards with category, Explore Now button, and link",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      {
        key: "eyebrow",
        label: "Eyebrow Tag",
        type: "text",
        default: "CURATED STYLE GUIDE",
      },
      {
        key: "title",
        label: "Main Title",
        type: "text",
        default: "Signature Looks for Every Occasion",
      },
      {
        key: "looks",
        label: "Occasion GIF Cards",
        type: "nestedList",
        fields: [
          {
            key: "gif",
            label: "GIF / Image",
            type: "image",
            accept: "image/gif,image/webp,image/png,image/jpeg",
          },
          {
            key: "category",
            label: "Category Tag",
            type: "text",
            default: "Festive",
          },
          {
            key: "title",
            label: "Look Title",
            type: "text",
          },
          {
            key: "subtitle",
            label: "Subtitle",
            type: "text",
          },
          {
            key: "buttonText",
            label: "Button Text",
            type: "text",
            default: "Explore Now",
          },
          {
            key: "buttonLink",
            label: "Button Link",
            type: "text",
          },
        ],
      },
    ],
  },

    git_card: {
    key: "home_page_gift_card",
    label: "Home Gift Card",
    description: "Image upload cards with category, Explore Now button, and link",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      {
        key: "eyebrow",
        label: "Eyebrow Tag",
        type: "text",
        default: "CURATED STYLE GUIDE",
      },
      {
        key: "title",
        label: "Main Title",
        type: "text",
        default: "Signature Looks for Every Occasion",
      },
      {
        key: "looks",
        label: "Occasion GIF Cards",
        type: "nestedList",
        fields: [
          {
            key: "image",
            label: "GIF / Image",
            type: "image",
            accept: "image/gif,image/webp,image/png,image/jpeg",
          },
          {
            key: "category",
            label: "Category Tag",
            type: "text",
            default: "Festive",
          },
          {
            key: "title",
            label: "Title",
            type: "text",
          },
          {
            key: "subtitle",
            label: "Subtitle",
            type: "text",
          },
          {
            key: "buttonText",
            label: "Button Text",
            type: "text",
            default: "Explore Now",
          },
          {
            key: "buttonLink",
            label: "Button Link",
            type: "text",
          },
        ],
      },
    ],
  },
  /* =========================================================
STATIC CONTENT
========================================================= */

  static_template: {
    label: "Static Template",

    description: "Static text, image and button content",

    dataType: "single",

    layout: {
      ...SECTION_LAYOUT,
    },

    fields: [
      {
        key: "description",
        label: "Description",
        type: "textarea",
      },

      // {
      //   key: "image",
      //   label: "Image",
      //   type: "image",
      // },
      {
        key: "images",
        label: "Gallery Images",
        type: "multiImage",
        max: 10,
      },

      {
        key: "buttonText",
        label: "Button Text",
        type: "text",
      },

      {
        key: "buttonLink",
        label: "Button Link",
        type: "text",
      },
    ],
  },

  hero_showcase: {
    key: "hero_showcase",
    label: "Hero Showcase",
    description: "Multi-content showcase with 3+ buttons, multiple images, and background controls",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      {
        key: "badgeText",
        label: "Top Badge / Small Tagline",
        type: "text",
      },
      {
        key: "heading",
        label: "Main Heading",
        type: "textarea",
      },
      {
        key: "description",
        label: "Description Text",
        type: "textarea",
      },
      {
        key: "showcaseImages",
        label: "Multiple Showcase Images",
        type: "multiImage",
        max: 5,
      },
      {
        key: "buttons",
        label: "Action Buttons (3 or more)",
        type: "nestedList",
        fields: [
          { key: "label", label: "Button Label / Alt", type: "text" },
          { key: "link", label: "Button URL / Link", type: "text" },
          { key: "image", label: "Button Icon / Image (optional)", type: "image" },
          { key: "bgColor", label: "Button Background Color", type: "text" }
        ]
      }
    ],
  },
  digi_gold_hero: {
    key: "digi_gold_hero",
    label: "Digi Gold Hero (QR Showcase)",
    description: "App showcase section with phone mockup, check bullets, and download QR codes",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      {
        key: "topBadge",
        label: "Top Pill Badge Text",
        type: "text",
        default: "24K 99.9% PURE GOLD | LIVE COMMODITY BACKED"
      },
      {
        key: "subHeader",
        label: "Subtitle / Overline",
        type: "text",
        default: "THE NEW STANDARD IN WEALTH"
      },
      {
        key: "heading",
        label: "Main Heading (HTML or Text)",
        type: "textarea",
        default: "Save Today. Wear Your Dream Tomorrow."
      },
      {
        key: "description",
        label: "Description Text",
        type: "textarea",
      },
      {
        key: "phoneMockupImage",
        label: "Phone Mockup Image (Left Side)",
        type: "image",
      },
      {
        key: "bulletPoints",
        label: "Feature Bullet Points (3 items)",
        type: "nestedList",
        fields: [
          { key: "text", label: "Feature Text", type: "text" }
        ]
      },
      {
        key: "qrSectionTitle",
        label: "QR Callout Title",
        type: "text",
        default: "Scan the QR code to download the app"
      },
      {
        key: "qrCodes",
        label: "Download QR Codes & Buttons",
        type: "nestedList",
        fields: [
          { key: "qrImage", label: "QR Code Image", type: "image" },
          { key: "storeBadge", label: "Store Badge Image (Google Play / App Store)", type: "image" },
          { key: "link", label: "Store Link URL", type: "text" }
        ]
      }
    ],
  },
  app_showcase: {
    key: "app_showcase",
    label: "App Showcase Section",
    description: "App showcase with header, phones on podium, and 3 savings cards",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      { key: "logoImage", label: "Logo Image", type: "image" },
      { key: "buttonText", label: "Header Button Text", type: "text", default: "Our Mobile App" },
      { key: "subtitle", label: "Subtitle / Tagline", type: "text", default: "Your simple journey from saving to jewellery" },
      { key: "title", label: "Main Title", type: "text", default: "Dhan Gold & Silver" },
      { key: "description", label: "Description Text", type: "textarea" },
      { key: "leftPhoneImage", label: "Left Phone Image", type: "image" },
      { key: "centerPhoneImage", label: "Center Phone Image", type: "image" },
      { key: "rightPhoneImage", label: "Right Phone Image", type: "image" },
      { key: "podiumImage", label: "Podium Stand Image", type: "image" },
      {
        key: "savingsCards",
        label: "3 Savings Cards (Daily, Weekly, Monthly)",
        type: "nestedList",
        fields: [
          { key: "image", label: "Card Image", type: "image" },
          { key: "alt", label: "Card Alt Text", type: "text" }
        ]
      }
    ],
  },


  /* =========================================================
  HOW IT WORKS (Process Steps with Phone Mockups)
========================================================= */
  how_it_works: {
    key: "how_it_works",
    label: "How It Works",
    description: "Process step cards with numbers, titles, descriptions, and slider/layout controls",
    dataType: "list",
    cardLabel: "Process Step",
    layout: {
      ...SECTION_LAYOUT,
      cards: {
        type: "number",
        label: "Steps Per Row",
        default: 2,
        min: 1,
        max: 4,
      },
      autoplay: { type: "toggle", label: "Autoplay Highlights", default: false },
      showArrows: { type: "toggle", label: "Show Arrows", default: true },
      showDots: { type: "toggle", label: "Show Dots", default: true },
    },
    fields: [
      {
        key: "stepNumber",
        label: "Step Number (e.g. 01, 02)",
        type: "text",
        required: true,
      },
      {
        key: "title",
        label: "Step Title (e.g. REGISTER)",
        type: "text",
        required: true,
      },
      {
        key: "description",
        label: "Step Description",
        type: "textarea",
      },
      {
        key: "image",
        label: "Step Icon / Illustration",
        type: "image",
      },
    ],
  },

  /* =========================================================
  FAQ (Frequently Asked Questions with Illustration & Accordion)
========================================================= */
  faq: {
    key: "faq",
    label: "Frequently Asked Questions",
    description: "FAQ section with left-side showcase illustration and dynamic question-answer accordion items",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
    },
    fields: [
      {
        key: "caption",
        label: "Top Caption / Tagline",
        type: "text",
        default: "GOT QUESTIONS?",
      },
      {
        key: "illustrationImage",
        label: "Left Showcase Image (Woman with phone & gold bars)",
        type: "image",
      },
      {
        key: "faqItems",
        label: "FAQ Questions & Answers List",
        type: "nestedList",
        fields: [
          { key: "question", label: "Question", type: "text", required: true },
          { key: "answer", label: "Answer Text", type: "textarea", required: true },
        ],
      },
    ],
  },
  blog_section: {
    key: "blog_section",
    label: "Blog Section",
    description: "Dynamic blog feed displaying latest articles from blog settings",
    dataType: "single",
    layout: {
      ...SECTION_LAYOUT,
      cards: {
        type: "number",
        label: "Posts Display Limit",
        default: 4,
        min: 1,
        max: 12,
      },
      showViewAll: {
        type: "toggle",
        label: "Show 'View More' Button",
        default: true,
      },
    },
    fields: [
      {
        key: "sectionLabel",
        label: "Section Subtitle / Eyebrow",
        type: "text",
        default: "Blog",
      },
      {
        key: "sectionTitle",
        label: "Section Heading",
        type: "textarea",
        default: "Latest Technology, Extensions & Clone Script News",
      },
      {
        key: "sectionDescription",
        label: "Section Description",
        type: "textarea",
        default: "Explore our latest articles, business insights, and informative content.",
      },
      {
        key: "categoryFilter",
        label: "Filter by Category (Optional)",
        type: "asyncSingleSelect",
        source: "blog_category",
      },
    ],
  },
  /* =========================================================
  LIST
========================================================= */

  list: {
    key: "list",

    label: "List",

    description: "Display content items as cards or grid",

    dataType: "list",

    layout: {
      ...SECTION_LAYOUT,
      ...DISPLAY_FIELDS,
    },

    fields: [
      {
        key: "title",
        label: "Title",
        type: "text",
      },

      {
        key: "subtitle",
        label: "Subtitle",
        type: "text",
      },

      {
        key: "description",
        label: "Description",
        type: "textarea",
      },

      {
        key: "image",
        label: "Image",
        type: "image",
      },

      {
        key: "link",
        label: "Link",
        type: "text",
      },
    ],
  },

  /* =========================================================
  GRID
========================================================= */

  grid: {
    key: "grid",

    label: "Grid",

    description: "Display content items using cards or grid",

    dataType: "list",

    layout: {
      ...SECTION_LAYOUT,
      ...DISPLAY_FIELDS,
    },

    fields: [
      {
        key: "title",
        label: "Title",
        type: "text",
      },

      {
        key: "subtitle",
        label: "Subtitle",
        type: "text",
      },

      {
        key: "description",
        label: "Description",
        type: "textarea",
      },

      {
        key: "image",
        label: "Image",
        type: "image",
      },

      {
        key: "link",
        label: "Link",
        type: "text",
      },
    ],
  },

  /* =========================================================
  SLIDER
========================================================= */

  // slider: {
  //   key: "slider",

  //   label: "Slider",

  //   description:
  //     "Display multiple content items in a slider",

  //   dataType: "",

  //   layout: {
  //     ...SECTION_LAYOUT,

  //     cards: {
  //       type: "number",
  //       label: "Cards Visible",
  //       default: 4,
  //       min: 1,
  //       max: 12,
  //     },

  //     autoplay: {
  //       type: "boolean",
  //       label: "Autoplay",
  //       default: true,
  //     },

  //     showArrows: {
  //       type: "boolean",
  //       label: "Show Arrows",
  //       default: true,
  //     },

  //     showDots: {
  //       type: "boolean",
  //       label: "Show Dots",
  //       default: true,
  //     },
  //   },

  //   fields: [
  //     {
  //       key: "title",
  //       label: "Title",
  //       type: "text",
  //     },

  //     {
  //       key: "subtitle",
  //       label: "Subtitle",
  //       type: "text",
  //     },

  //     {
  //       key: "description",
  //       label: "Description",
  //       type: "textarea",
  //     },

  //     {
  //       key: "image",
  //       label: "Image",
  //       type: "image",
  //     },

  //     {
  //       key: "link",
  //       label: "Link",
  //       type: "text",
  //     },
  //   ],
  // },

  slider: {
    key: "slider",
    label: "Slider",
    description: "Display multiple content items in a slider",
    dataType: "list", // Changed from ""
    isBannerSelector: true, // ADD THIS: This is the keyword trigger
    layout: {
      ...SECTION_LAYOUT,
      cards: {
        type: "number",
        label: "Cards Visible",
        default: 4,
        min: 1,
        max: 12,
      },
      autoplay: { type: "toggle", label: "Autoplay", default: true },
      showArrows: { type: "toggle", label: "Show Arrows", default: true },
      showDots: { type: "toggle", label: "Show Dots", default: true },
    },
    fields: [], // Clear these, as we are picking existing banners now
  },



  tabs: {
    key: "tabs",
    label: "Tabs",
    description: "Display different content sources inside tabs",
    dataType: "list",
    cardLabel: "Tab Item",
    layout: { ...SECTION_LAYOUT },
    fields: [
      { key: "tabTitle", label: "Tab Title", type: "text", required: true },
      {
        key: "contentType",
        label: "Content Type",
        type: "select",
        options: [
          { value: "products", label: "Products (Manual Selection)" },
          { value: "category", label: "Category (Dynamic)" },
          { value: "custom", label: "Custom Data (Manual List)" },
        ],
        default: "products",
      },
      // 1. Shows the Visual Product Picker grid if "products" is selected
      {
        key: "product_data",
        label: "Select Products",
        type: "productPicker", // KEYWORD: Triggers the visual image grid
        showWhen: { field: "contentType", value: "products" },
      },
      // 2. Shows Category Select if "category" is selected
      {
        key: "category_id",
        label: "Select Category",
        type: "asyncSingleSelect",
        source: "category",
        showWhen: { field: "contentType", value: "category" },
      },
      {
        key: "group_id",
        label: "Select Group",
        type: "asyncSingleSelect",
        source: "category",
        showWhen: { field: "contentType", value: "group" },
      },
      // 3. Shows an "Add Item" button for custom content if "custom" is selected
      {
        key: "custom_data",
        label: "Custom Content List",
        type: "nestedList", // KEYWORD: Allows adding rows of image/text inside the tab
        showWhen: { field: "contentType", value: "custom" },
        fields: [
          { key: "title", label: "Title", type: "text" },
          { key: "image", label: "Image", type: "image" },
          { key: "link", label: "Link", type: "text" },
        ],
      },
    ],
  },

  /* =========================================================
       ADVANCED HERO SLIDER (3-IMAGE SLOTS & TOGGLE)
       ========================================================= */
  hero_slider: {
    key: "hero_slider",
    label: "Hero Slider (3-Image & Toggle)",
    description: "Hero slider with per-slide enable/disable toggle, left, center, and right image slots, alignments, and multiple buttons",
    dataType: "list",
    cardLabel: "Slide Item",
    layout: {
      ...SECTION_LAYOUT,
      autoplay: { type: "toggle", label: "Autoplay Slides", default: true },
      showArrows: { type: "toggle", label: "Show Navigation Arrows", default: true },
      showDots: { type: "toggle", label: "Show Pagination Dots", default: true },
    },
    fields: [
      {
        key: "enabled",
        label: "Slide Status",
        type: "toggle",
        toggleLabel: "Enable this slide",
        default: true,
      },
      // {
      //   key: "layoutAlignment",
      //   label: "Content & Image Alignment",
      //   type: "select",
      //   options: [
      //     { value: "left_text_right_image", label: "Left Text / Right Image" },
      //     { value: "right_text_left_image", label: "Right Text / Left Image" },
      //     { value: "center_stacked", label: "Center Stacked (Full Width BG)" },
      //     { value: "three_column_layout", label: "Left, Center & Right Images Layout" },
      //   ],
      //   default: "left_text_right_image",
      // },
      {
        key: "badgeText",
        label: "Slide Badge / Top Tagline",
        type: "text",
      },
      {
        key: "title",
        label: "Slide Main Heading",
        type: "textarea",
        required: true,
      },
      {
        key: "subtitle",
        label: "Slide Subtitle",
        type: "text",
      },
      {
        key: "description",
        label: "Slide Description Content",
        type: "textarea",
      },
      {
        key: "bgType",
        label: "Slide Background Type",
        type: "select",
        options: [
          { value: "color", label: "Solid Color" },
          { value: "image", label: "Background Image" },
        ],
        default: "color",
      },
      {
        key: "bgColor",
        label: "Slide Background Color",
        type: "color",
        default: "#ffffff",
      },
      {
        key: "bgImage",
        label: "Slide Background Image",
        type: "image",
      },
      {
        key: "leftImage",
        label: "Left Side Image",
        type: "image",
      },
      {
        key: "centerImage",
        label: "Center Image",
        type: "image",
      },
      {
        key: "rightImage",
        label: "Right Side Image",
        type: "image",
      },
      {
        key: "buttons",
        label: "Multiple Slide Action Buttons",
        type: "nestedList",
        fields: [
          { key: "label", label: "Button Title / Text", type: "text" },
          { key: "link", label: "Button Destination Link", type: "text" },
          { key: "bgColor", label: "Button Background Color", type: "text" },
          { key: "textColor", label: "Button Text Color", type: "text" },
          { key: "iconImage", label: "Button Icon/Image (Optional)", type: "image" },
        ],
      },
    ],
  },

  /* =========================================================
  PRODUCT GRID
========================================================= */

  product_grid: {
    key: "product_grid",

    label: "Product Grid",

    description: "Display existing products",

    dataType: "productPicker",

    layout: {
      ...SECTION_LAYOUT,
      ...DISPLAY_FIELDS,

      products: {
        type: "number",
        label: "Number of Products",
        default: 8,
        min: 1,
        max: 100,
      },
    },

    fields: [],
  },

  /* =========================================================
  PRODUCT SLIDER
========================================================= */

  product_slider: {
    key: "product_slider",

    label: "Product Slider",

    description: "Display existing products in a slider",

    dataType: "productPicker",

    layout: {
      ...SECTION_LAYOUT,

      cards: {
        type: "number",
        label: "Cards Visible",
        default: 4,
        min: 1,
        max: 12,
      },

      products: {
        type: "number",
        label: "Number of Products",
        default: 8,
        min: 1,
        max: 100,
      },
    },

    fields: [],
  },

  /* =========================================================
  CATEGORY GRID
========================================================= */

  category_grid: {
    key: "category_grid",

    label: "Category Grid",

    description: "Display existing categories",

    dataType: "unifiedPicker",

    layout: {
      ...SECTION_LAYOUT,

      ...DISPLAY_FIELDS,

      cards: {
        type: "number",
        label: "Cards Visible",
        default: 4,
        min: 1,
        max: 12,
      },
    },

    fields: [],
  },

  gift_card: {
    key: "gift_card",

    label: "Gift Card",

    description: "Display selected gift cards on the homepage",

    dataType: "giftCardPicker",

    layout: {
      ...SECTION_LAYOUT,
    },

    fields: [],
  },
  /* =========================================================
  CATEGORY SLIDER
========================================================= */

  category_slider: {
    key: "category_slider",

    label: "Category Slider",

    description: "Display existing categories in a slider",

    dataType: "unifiedPicker",

    layout: {
      ...SECTION_LAYOUT,

      cards: {
        type: "number",
        label: "Cards Visible",
        default: 4,
        min: 1,
        max: 12,
      },
    },

    fields: [],
  },

  products: {
    key: "products",
    label: "Products",
    description: "Homepage product listing — select multiple products",
    dataType: "productPicker", // ← special type handled separately
    fields: [],
  },

  unified_grid: {
    key: "unified_grid",
    label: "Categories / Groups Grid",
    description:
      "Select up to 4 Categories or Product Groups to display in a grid",
    dataType: "unifiedPicker",
    fields: [],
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
    description: "Gold and silver rates with coin images",
    dataType: "single",
    fields: [
      {
        key: "gold_image",
        label: "Gold Coin Image",
        type: "image",
        required: false,
      },
      {
        key: "silver_image",
        label: "Silver Coin Image",
        type: "image",
        required: false,
      },
    ],
  },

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
  return { bg: { type: "color", value: "#ffffff" }, topData: {}, animation: { ...DEFAULT_ANIMATION }, data };
};



const openNewSection = (type) => {
  const schema = SECTION_SCHEMA[type];

  // Create a unique key by appending a short timestamp-based hash
  // This allows "unified_grid" to become "unified_grid_x9k2"
  const uniqueId = Math.random().toString(36).substring(2, 6);
  const sectionKey = MULTI_USE_TYPES.has(type) ? `${type}_${uniqueId}` : type;

  setEditingDraft({
    id: null, // New sections have no database ID yet
    sectionKey,
    sectionType: type,
    title: "",
    status: "1",
    sortOrder: sections.length,
    customData: DEFAULT_CUSTOM_DATA(type),
  });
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

  // Fields shared by every section type
  const base = {
    id: row.id,
    sectionKey: row.sectionKey,
    sectionType: row.sectionType,
    title: row.title || "",
    subtitle: row.subtitle || "",
    description: row.description || "",
    status: String(row.status ?? "1"),
    sortOrder: Number(row.sortOrder ?? 0),
  };

  // customData parts shared by every section type.
  // layout + animation were being dropped before, which caused the reset.
  const common = {
    bg: customData.bg || { type: "color", value: "#ffffff" },
    topData: customData.topData || {},
    layout: customData.layout || {},
    ...(customData.animation ? { animation: customData.animation } : {}),
  };

  /* ---------- BANNER ---------- */
  if (row.sectionType === "banner") {
    const bannerItems = Array.isArray(customData.items) ? customData.items : [];
    return {
      ...base,
      customData: {
        ...common,
        data: bannerItems.map((item, index) => ({
          bannerId: Number(
            item.bannerId ?? item.id ?? item.sliderId ?? item.slider_id,
          ),
          sortOrder: Number(item.sortOrder ?? index),
        })),
      },
    };
  }

  /* ---------- PICKER TYPES (products, gallery, review, unified, chit, gift card) ---------- */
  const PICKER_TYPES = [
    "productPicker",
    "galleryPicker",
    "reviewPicker",
    "unifiedPicker",
    "chitPicker",
    "giftCardPicker",
  ];

  if (schema && PICKER_TYPES.includes(schema.dataType)) {
    const items = Array.isArray(customData.items)
      ? customData.items
      : Array.isArray(customData.data)
        ? customData.data
        : [];
    return {
      ...base,
      customData: { ...common, data: items },
    };
  }

  /* ---------- LIST / SINGLE ---------- */
  let data;
  if (schema?.dataType === "list") {
    const apiItems = Array.isArray(customData.items) ? customData.items : null;
    data = (apiItems || customData.data || []).map((item) => ({
      _cid: item._cid ?? Date.now() + Math.random(),
      ...item,
    }));
  } else {
    data = customData.data || {};
  }

  return {
    ...base,
    customData: { ...common, data },
  };
}

function draftToPayload(draft) {
  const schema = SECTION_SCHEMA[draft.sectionType];

  const customData = {
    bg: draft.customData?.bg || {
      type: "color",
      value: "#ffffff",
    },

    topData: draft.customData?.topData || {},

    layout: draft.customData?.layout || {},

    animation: {
      ...sanitizeAnimation,
      ...(draft.customData?.animation || {}),
    },
  };

  if (
    schema?.dataType === "list" ||
    schema?.dataType?.includes("Picker")
  ) {
    customData.items = Array.isArray(draft.customData?.data)
      ? draft.customData.data.map(({ _cid, ...rest }) => rest)
      : [];
  } else {
    customData.data = draft.customData?.data || {};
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

    customData: JSON.stringify(customData),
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
  const inputRef = useRef(null);

  const onFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const nameWithoutExt = file.name.split(".").slice(0, -1).join(".");

      // Call the helper
      const data = await uploadSectionImage(file, nameWithoutExt);

      // Based on your backend: data = { filename: "...", url: "..." }
      if (data && data.url) {
        onChange(data.url); // Update your section state
        toast.success("Image uploaded successfully");
      }
    } catch (err) {
      console.error("Upload Error:", err);
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
      {/* Preview Box */}
      <div className="w-16 h-16 rounded-lg bg-white border flex items-center justify-center overflow-hidden shrink-0 relative">
        {value ? (
          <img
            src={resolveImageUrl(value)}
            className="w-full h-full object-cover"
            alt="Preview"
          />
        ) : (
          <ImageIcon size={20} className="text-gray-300" />
        )}

        {uploading && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
            <Loader2 size={16} className="animate-spin text-teal-600" />
          </div>
        )}
      </div>

      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            placeholder="No image selected"
            value={value || ""}
            className="flex-1 text-[10px] bg-white border rounded-md px-2 py-1 text-gray-400 truncate"
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="p-1 text-red-400 hover:text-red-600"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="px-4 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
        >
          {uploading ? "Uploading..." : value ? "Change Image" : "Choose Image"}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onFileSelect}
        />
      </div>
    </div>
  );
}

function MultiImageUploadField({ value, onChange, max = 10 }) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef(null);
  const images = Array.isArray(value) ? value : value ? [value] : [];

  const onFilesSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (images.length + files.length > max) {
      toast.error(`You can only upload up to ${max} images`);
      return;
    }

    setUploading(true);
    try {
      // Upload each file using the existing single upload endpoint
      const uploadPromises = files.map((file) => {
        const nameWithoutExt = file.name.split(".").slice(0, -1).join(".");
        return uploadSectionImage(file, nameWithoutExt);
      });

      const results = await Promise.all(uploadPromises);
      const newUrls = results.map((r) => r?.url).filter(Boolean);
      onChange([...images, ...newUrls]);
      toast.success(`${newUrls.length} image(s) uploaded successfully`);
    } catch (err) {
      console.error("Multi upload error:", err);
      toast.error(err.message || "Failed to upload some images");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeImage = (index) => {
    onChange(images.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3 p-3 bg-gray-50 rounded-xl border border-dashed border-gray-300">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-500">
          Images ({images.length}/{max})
        </span>
        <button
          type="button"
          disabled={uploading || images.length >= max}
          onClick={() => inputRef.current?.click()}
          className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50 flex items-center gap-1.5"
        >
          {uploading ? (
            <>
              <Loader2 size={13} className="animate-spin text-teal-600" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <Plus size={13} />
              <span>Add Images</span>
            </>
          )}
        </button>
      </div>

      {/* Image Previews */}
      {images.length > 0 ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {images.map((imgUrl, idx) => (
            <div
              key={idx}
              className="relative group aspect-square rounded-lg border bg-white overflow-hidden"
            >
              <img
                src={resolveImageUrl(imgUrl)}
                alt={`Image ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeImage(idx)}
                className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-4 text-center text-xs text-gray-400 italic">
          No images uploaded yet.
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={onFilesSelect}
      />
    </div>
  );
}

function AsyncSelectField({ field, value, onChange }) {
  const multiple = field.type === "asyncMultiSelect";
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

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

  const filtered = items.filter((item) =>
    (item.name ?? item._name ?? "")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-2">
      <input
        type="text"
        className={FIELD_INPUT_CLASS}
        placeholder={`Search ${field.label.toLowerCase()}...`}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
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
                onClick={() => toggle(item)}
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

/* =========================================================
    PRODUCT MULTI-PICKER
    Fetches all products and shows them as a grouped image grid.
    Selected products are stored as a flat array of clean objects:
    { _id, _name, _image, _group }
    Order can be rearranged by drag.
  ========================================================= */

function ProductMultiPicker({ value, onChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const dragItem = useRef(null);
  const dragOver = useRef(null);

  const selected = Array.isArray(value) ? value : [];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchReferenceList("product")
      .then((list) => {
        if (!cancelled) setItems(list);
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
  }, []);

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

  // Drag reorder inside the selected list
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
    const next = [...selected];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  // Group picker items by category
  const filtered = items.filter(
    (item) =>
      !search.trim() ||
      item._name.toLowerCase().includes(search.trim().toLowerCase()) ||
      (item._group || "").toLowerCase().includes(search.trim().toLowerCase()),
  );

  const grouped = {};
  filtered.forEach((item) => {
    const g = item._group || "Other";
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(item);
  });
  const groupKeys = Object.keys(grouped).sort((a, b) =>
    a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b),
  );

  return (
    <div className="space-y-4">
      {/* Selected products — draggable reorder strip */}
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

      {/* Search + grouped product grid */}
      <div>
        <div className="relative mb-3">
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

        <div className="max-h-96 overflow-y-auto rounded-xl border border-gray-200">
          {loading ? (
            <div className="py-12 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-emerald-600" />{" "}
              Loading products...
            </div>
          ) : filtered.length === 0 ? (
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
                          className={`relative flex flex-col rounded-xl border overflow-hidden text-left transition-all ${sel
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
  if (field.type === "image")
    return <ImageUploadField value={value} onChange={onChange} />;
  if (field.type === "multiImage" || field.type === "images")
    return (
      <MultiImageUploadField
        value={value}
        onChange={onChange}
        max={field.max}
      />
    );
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
  "textarea",
  "image",
  "reference",
  "stringList",
  "cta",
  "asyncMultiSelect",
  "asyncSingleSelect",
  "multiImage",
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
// function BannerSelector({ banners, selectedBanners, setSelectedBanners }) {
//   const dragItem = useRef(null);
//   const dragOverItem = useRef(null);
//   const isSelected = (id) => selectedBanners.some((item) => Number(item.bannerId) === Number(id));

//   const toggleBanner = (banner) => {
//     const id = Number(banner.id);
//     if (isSelected(id)) { setSelectedBanners((current) => current.filter((item) => Number(item.bannerId) !== id)); return; }
//     setSelectedBanners((current) => [...current, { bannerId: id, sortOrder: current.length }]);
//   };

//   const handleDragStart = (index) => { dragItem.current = index; };
//   const handleDragEnter = (index) => { dragOverItem.current = index; };
//   const handleDragEnd = () => {
//     const from = dragItem.current; const to = dragOverItem.current;
//     dragItem.current = null; dragOverItem.current = null;
//     if (from === null || to === null || from === to) return;
//     setSelectedBanners((current) => {
//       const list = [...current];
//       const [moved] = list.splice(from, 1);
//       list.splice(to, 0, moved);
//       return list.map((item, index) => ({ ...item, sortOrder: index }));
//     });
//   };

//   const getBanner = (id) => banners.find((banner) => Number(banner.id) === Number(id));

//   return (
//     <div className="space-y-6">
//       <div>
//         <div className="flex items-center justify-between mb-3">
//           <div>
//             <h3 className="text-sm font-semibold text-gray-800">Available Banners</h3>
//             <p className="text-xs text-gray-400 mt-1">Select the banners you want to display.</p>
//           </div>
//           <span className="text-xs font-medium text-blue-600">{selectedBanners.length} selected</span>
//         </div>
//         {banners.length === 0 ? (
//           <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
//             <ImageIcon size={28} className="mx-auto text-gray-300 mb-2" />
//             <p className="text-sm text-gray-500">No banners found.</p>
//           </div>
//         ) : (
//           <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
//             {banners.map((banner) => {
//               const selected = isSelected(banner.id);
//               return (
//                 <button key={banner.id} type="button" onClick={() => toggleBanner(banner)}
//                   className={`text-left rounded-xl border overflow-hidden transition-all ${selected ? "border-blue-500 ring-2 ring-blue-100" : "border-gray-200 hover:border-gray-300"}`}>
//                   <div className="relative h-28 bg-gray-100">
//                     {banner.image ? (
//                       <RemoteThumb src={banner.image} alt={banner.title} className="w-full h-full object-cover" iconSize={24} />
//                     ) : (
//                       <div className="flex items-center justify-center h-full"><ImageIcon className="text-gray-300" /></div>
//                     )}
//                     {selected && <div className="absolute top-2 right-2 w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold">✓</div>}
//                     {banner.status !== "1" && <div className="absolute bottom-2 left-2 px-2 py-1 rounded-md bg-black/60 text-white text-[10px]">Inactive</div>}
//                   </div>
//                   <div className="p-3">
//                     <div className="font-medium text-sm text-gray-800 truncate">{banner.title || `Banner #${banner.id}`}</div>
//                     {banner.description && <div className="text-xs text-gray-400 mt-1 line-clamp-2">{banner.description}</div>}
//                   </div>
//                 </button>
//               );
//             })}
//           </div>
//         )}
//       </div>

//       <div className="border-t border-gray-100 pt-5">
//         <div className="flex items-center justify-between mb-3">
//           <div>
//             <h3 className="text-sm font-semibold text-gray-800">Homepage Banner Order</h3>
//             <p className="text-xs text-gray-400 mt-1">Drag the selected banners to arrange their order.</p>
//           </div>
//         </div>
//         {selectedBanners.length === 0 ? (
//           <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
//             <p className="text-sm text-gray-400">No banners selected.</p>
//             <p className="text-xs text-gray-400 mt-1">Select banners above.</p>
//           </div>
//         ) : (
//           <div className="space-y-2">
//             {selectedBanners.map((selected, index) => {
//               const banner = getBanner(selected.bannerId);
//               if (!banner) return null;
//               return (
//                 <div key={`${selected.bannerId}-${index}`} draggable
//                   onDragStart={() => handleDragStart(index)} onDragEnter={() => handleDragEnter(index)}
//                   onDragOver={(e) => e.preventDefault()} onDragEnd={handleDragEnd}
//                   className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-white">
//                   <button type="button" className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 cursor-grab active:cursor-grabbing"><GripVertical size={16} /></button>
//                   <div className="w-16 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
//                     {banner.image ? <RemoteThumb src={banner.image} alt="" className="w-full h-full object-cover" iconSize={16} />
//                       : <div className="flex items-center justify-center h-full"><ImageIcon size={16} className="text-gray-300" /></div>}
//                   </div>
//                   <div className="flex-1 min-w-0">
//                     <div className="text-sm font-medium text-gray-800 truncate">{banner.title || `Banner #${banner.id}`}</div>
//                     <div className="text-xs text-gray-400">Banner ID: {banner.id}</div>
//                   </div>
//                   <div className="flex items-center gap-2">
//                     <span className="w-7 h-7 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-semibold">{index + 1}</span>
//                     <button type="button"
//                       onClick={() => setSelectedBanners((current) => current.filter((item) => Number(item.bannerId) !== Number(banner.id)).map((item, i) => ({ ...item, sortOrder: i })))}
//                       className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
//                   </div>
//                 </div>
//               );
//             })}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

function BannerSelector({ banners, selectedBanners, setSelectedBanners }) {
  // SENIOR FIX: Force array type to prevent "some is not a function" crash
  const safeSelected = Array.isArray(selectedBanners) ? selectedBanners : [];

  const dragItem = useRef(null);
  const dragOverItem = useRef(null);

  const isSelected = (id) =>
    safeSelected.some((item) => Number(item.bannerId) === Number(id));

  const toggleBanner = (banner) => {
    const id = Number(banner.id);
    if (isSelected(id)) {
      setSelectedBanners(
        safeSelected.filter((item) => Number(item.bannerId) !== id),
      );
      return;
    }
    setSelectedBanners([
      ...safeSelected,
      { bannerId: id, sortOrder: safeSelected.length },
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
    if (from === null || to === null || from === to) return;
    const list = [...safeSelected];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setSelectedBanners(
      list.map((item, index) => ({ ...item, sortOrder: index })),
    );
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const getBanner = (id) =>
    banners.find((banner) => Number(banner.id) === Number(id));

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-sm font-semibold text-gray-800">
            Available Banners
          </h3>
          <span className="text-xs font-medium text-blue-600">
            {safeSelected.length} selected
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[300px] overflow-y-auto p-1">
          {banners.map((banner) => {
            const selected = isSelected(banner.id);
            return (
              <button
                key={banner.id}
                type="button"
                onClick={() => toggleBanner(banner)}
                className={`text-left rounded-xl border transition-all overflow-hidden ${selected ? "border-blue-500 ring-2 ring-blue-50" : "border-gray-200"}`}
              >
                <div className="aspect-video bg-gray-100 relative">
                  {banner.image ? (
                    <RemoteThumb
                      src={banner.image}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="absolute inset-0 m-auto text-gray-300" />
                  )}
                  {selected && (
                    <div className="absolute top-1 right-1 bg-blue-600 text-white rounded-full p-0.5">
                      <Check size={12} />
                    </div>
                  )}
                </div>
                <div className="p-2 text-[10px] font-bold truncate">
                  {banner.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t pt-4">
        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 px-1">
          Display Order
        </h3>
        <div className="space-y-2">
          {safeSelected.map((selected, index) => {
            const banner = getBanner(selected.bannerId);
            if (!banner) return null;
            return (
              <div
                key={selected.bannerId}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragEnter={() => handleDragEnter(index)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnd={handleDragEnd}
                className="flex items-center gap-3 p-2 bg-gray-50 border rounded-xl group cursor-grab active:cursor-grabbing"
              >
                <GripVertical size={14} className="text-gray-400" />
                <div className="w-10 h-10 rounded-lg overflow-hidden border bg-white shrink-0">
                  <RemoteThumb
                    src={banner.image}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-xs font-bold text-gray-700 flex-1 truncate">
                  {banner.title}
                </span>
                <button
                  type="button"
                  onClick={() => toggleBanner(banner)}
                  className="p-2 text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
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
              console.log("Rendering item:", item);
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
      (i.user_name || "").toLowerCase().includes(search.toLowerCase()) ||
      (i.feedback || "").toLowerCase().includes(search.toLowerCase()),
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
                <div className="font-bold text-sm">{item.user_name}</div>
                <div className="text-xs text-gray-500 line-clamp-1">
                  {item.feedback}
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
      onChange([
        ...selected,
        {
          planId: plan.id,
          planName: plan.planName,
          displayTitle: plan.planName,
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
            Configure Selection ({selected.length})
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

//   const UniversalInput = ({ field, value, onChange, sectionData }) => {
//   if (field.showWhen) {
//     const parentVal = sectionData?.[field.showWhen.field];
//     if (parentVal !== field.showWhen.value) return null;
//   }

//   // SENIOR FIX: Define Label here so it's always included in the return
//   const Label = field.label ? (
//     <label className="block text-[10px] font-black text-gray-500 uppercase mb-1.5 tracking-widest">
//       {field.label} {field.required && <span className="text-red-500">*</span>}
//     </label>
//   ) : null;

//   let inputElement;

//   switch (field.type) {
//     case "select": // Keyword: Dropdown
//       inputElement = (
//         <div className="relative">
//           <select
//             className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2.5 text-sm appearance-none focus:ring-2 focus:ring-blue-500/20 outline-none cursor-pointer"
//             value={value || field.default || ""}
//             onChange={(e) => onChange(e.target.value)}
//           >
//             <option value="" disabled>Select...</option>
//             {field.options?.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
//           </select>
//           <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={14} />
//         </div>
//       );
//       break;

//     case "toggle": // Keyword: Toggle
//     case "boolean":
//       inputElement = (
//         <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200">
//           <span className="text-xs font-bold text-gray-600">{field.toggleLabel || "Enable"}</span>
//           <button
//             type="button"
//             onClick={() => onChange(!value)}
//             className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${value ? 'bg-emerald-500' : 'bg-gray-300'}`}
//           >
//             <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${value ? 'translate-x-6' : 'translate-x-1'}`} />
//           </button>
//         </div>
//       );
//       break;

//     case "textarea":
//       inputElement = <textarea className="w-full border border-gray-300 rounded-xl p-3 text-sm min-h-[100px] focus:ring-2 focus:ring-blue-500/10 outline-none" value={value || ""} onChange={e => onChange(e.target.value)} placeholder="..." />;
//       break;

//     case "number":
//       inputElement = <input type="number" className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/10 outline-none" value={value ?? ""} onChange={e => onChange(Number(e.target.value))} />;
//       break;

//     case "image":
//       inputElement = <ImageUploadField value={value} onChange={onChange} />;
//       break;

//     case "reference":
//       inputElement = <ReferenceField value={value} onChange={onChange} />;
//       break;

//     case "asyncMultiSelect":
//     case "asyncSingleSelect":
//       inputElement = (
//         <AsyncSelectField
//           field={field}
//           value={value}
//           onChange={onChange}
//         />
//       );
//       break;

//     default:
//       inputElement = <input type="text" className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/10 outline-none" value={value || ""} onChange={e => onChange(e.target.value)} placeholder="..." />;
//   }

//   return (
//     <div className="w-full space-y-1">
//       {Label}
//       {inputElement}
//     </div>
//   );
// };

const UniversalInput = ({ field, value, onChange, sectionData }) => {
  // 1. Handle Conditional Visibility (showWhen)
  if (field.showWhen) {
    const parentVal = sectionData?.[field.showWhen.field];
    if (parentVal !== field.showWhen.value) return null;
  }

  // 2. Define the Label
  const Label = field.label ? (
    <label className="block text-[10px] font-black text-gray-500 uppercase mb-1.5 tracking-widest">
      {field.label} {field.required && <span className="text-red-500">*</span>}
    </label>
  ) : null;

  let inputElement;

  // 3. The Switch Engine
  switch (field.type) {
    // --- NEW: VISUAL PRODUCT PICKER (For Tabs) ---
    case "productPicker":
      inputElement = (
        <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
          <ProductMultiPicker value={value} onChange={onChange} />
        </div>
      );
      break;

    case "nestedList":
      const list = Array.isArray(value) ? value : [];
      inputElement = (
        <div className="space-y-4 mt-2">
          {list.length > 0 ? (
            list.map((item, idx) => (
              <div
                key={idx}
                className="p-4 bg-gray-50/50 border border-gray-200 rounded-xl relative group"
              >
                {/* Delete Item Button */}
                <button
                  type="button"
                  onClick={() => onChange(list.filter((_, i) => i !== idx))}
                  className="absolute -top-2 -right-2 bg-red-500 text-white shadow-md rounded-full p-1 hover:bg-red-600 transition-all z-10"
                >
                  <X size={14} />
                </button>

                {/* Recursive Input Rendering */}
                <div className="grid grid-cols-1  gap-4">
                  {field.fields.map((f) => (
                    <UniversalInput
                      key={f.key}
                      field={f}
                      value={item[f.key]}
                      onChange={(v) => {
                        const next = [...list];
                        next[idx] = { ...next[idx], [f.key]: v };
                        onChange(next);
                      }}
                      sectionData={item}
                    />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="py-4 text-center text-gray-400 text-xs italic border border-dashed border-gray-200 rounded-xl">
              No items added yet.
            </div>
          )}

          {/* THE MISSING ADD BUTTON */}
          <button
            type="button"
            onClick={() => {
              // SENIOR FIX: Check length before adding custom row
              if (list.length >= 10) {
                toast.error("Maximum 10 custom items allowed per tab");
                return;
              }
              onChange([...list, {}]);
            }}
            className="w-full py-3 border-2 border-dashed border-teal-200 rounded-xl text-[10px] font-black uppercase tracking-widest text-teal-600 hover:border-teal-400 hover:bg-teal-50 transition-all flex items-center justify-center gap-2"
          >
            <Plus size={14} /> Add New Custom Row
          </button>
        </div>
      );
      break;
    // --- EXISTING: DROPDOWN ---
    case "select":
      inputElement = (
        <div className="relative">
          <select
            className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2.5 text-sm appearance-none focus:ring-2 focus:ring-blue-500/20 outline-none cursor-pointer"
            value={value || field.default || ""}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="" disabled>
              Select...
            </option>
            {field.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            size={14}
          />
        </div>
      );
      break;

    // --- EXISTING: TOGGLE ---
    case "toggle":
    case "boolean":
      inputElement = (
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200">
          <span className="text-xs font-bold text-gray-600">
            {field.toggleLabel || "Enable"}
          </span>
          <button
            type="button"
            onClick={() => onChange(value === undefined ? true : !value)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${value ? "bg-emerald-500" : "bg-gray-300"}`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${value ? "translate-x-6" : "translate-x-1"}`}
            />
          </button>
        </div>
      );
      break;

    case "textarea":
      inputElement = (
        <textarea
          className="w-full border border-gray-300 rounded-xl p-3 text-sm min-h-[100px] focus:ring-2 focus:ring-blue-500/10 outline-none"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="..."
        />
      );
      break;

    case "number":
      inputElement = (
        <input
          type="number"
          className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/10 outline-none"
          value={value ?? ""}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      );
      break;

    case "image":
      inputElement = <ImageUploadField value={value} onChange={onChange} />;
      break;

    case "multiImage":
    case "images":
      inputElement = (
        <MultiImageUploadField
          value={value}
          onChange={onChange}
          max={field.max || 10}
        />
      );
      break;

    case "asyncMultiSelect":
    case "asyncSingleSelect":
      inputElement = (
        <AsyncSelectField field={field} value={value} onChange={onChange} />
      );
      break;

    case "reference":
      inputElement = <ReferenceField value={value} onChange={onChange} />;
      break;

    default:
      inputElement = (
        <input
          type="text"
          className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-blue-500/10 outline-none"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="..."
        />
      );
  }

  // 4. Final Output
  return (
    <div className="w-full space-y-1">
      {Label}
      {inputElement}
    </div>
  );
};
/**
 * FULL MODAL CODE
 */
//   function EditModal({ section, onClose, onSave, saving, banners, galleries }) {
//     // We use rowToDraft to normalize the existing data into our builder format
//     const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(rowToDraft(section))));
//     const schema = SECTION_SCHEMA[draft.sectionType];

//     // Helper to update state via path string (e.g., "customData.layout.width")

//     const setPathValue = (path, val) => {
//     setDraft((prev) => {
//       const newDraft = { ...prev };
//       const keys = path.split(".");
//       let current = newDraft;

//       // Traverses the object: customData -> layout -> width
//       for (let i = 0; i < keys.length - 1; i++) {
//         current[keys[i]] = { ...current[keys[i]] };
//         current = current[keys[i]];
//       }

//       current[keys[keys.length - 1]] = val;
//       return newDraft;
//     });
//   };

//     const addListItem = () => {

//         if (draft.customData.data.length >= 5) {
//     toast.error("Maximum 5 tabs allowed per section");
//     return;
//   }
//       const newItem = { _cid: Date.now() + Math.random() };
//       schema.fields.forEach((f) => (newItem[f.key] = ""));
//       setPathValue("customData.data", [...draft.customData.data, newItem]);
//     };

//     if (!schema) return null;

// //     return (
// //       <div
// //         className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
// //         onClick={onClose}
// //       >
// //         <div
// //           className="w-full max-w-4xl max-h-[92vh] bg-white rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200"
// //           onClick={(e) => e.stopPropagation()}
// //         >
// //           {/* HEADER */}
// //           <div className="px-8 py-6 border-b flex items-center justify-between bg-gray-50/50">
// //             <div>
// //               <h2 className="text-xl font-black text-gray-800 tracking-tight">
// //                 {schema.label}
// //               </h2>
// //               <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">
// //                 Section Configuration
// //               </p>
// //             </div>
// //             <button
// //               onClick={onClose}
// //               className="p-3 hover:bg-gray-200 rounded-full transition-colors text-gray-400"
// //             >
// //               <X size={24} />
// //             </button>
// //           </div>

// //           {/* MODAL BODY */}
// //           <div className="flex-1 overflow-y-auto p-8 space-y-10 custom-scrollbar">
// //             {/* SECTION 1: GLOBAL IDENTIFIERS & CONTENT METADATA */}
// //             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">

// //               {/* Main heading of the section */}
// //               <UniversalInput
// //                 field={{ label: "Display Title", type: "text" }}
// //                 value={draft.title}
// //                 onChange={(v) => setPathValue("title", v)}
// //               />

// //               {/* Sub-heading/Intro line */}
// //               <div className="md:col-span-2">
// //                 <UniversalInput
// //                   field={{ label: "Section Subtitle", type: "text" }}
// //                   value={draft.subtitle}
// //                   onChange={(v) => setPathValue("subtitle", v)}
// //                 />
// //               </div>

// //               {/* NEW PLACEMENT: Section Description (Keyword: textarea) */}
// //               {/* This is where you would put "Gold and silver rates" */}
// //               <div className="md:col-span-2">
// //                 <UniversalInput
// //                   field={{
// //                     label: "Section Description",
// //                     type: "textarea",
// //                     placeholder: "e.g. Gold and silver rates",
// //                   }}
// //                   value={draft.description}
// //                   onChange={(v) => setPathValue("description", v)}
// //                 />
// //               </div>
// //             </div>

// //             {/* SECTION 2: LAYOUT & DISPLAY (Automatic keyword rendering) */}
// //             {schema.layout && (
// //               <div className="p-6 bg-blue-50/40 rounded-[2rem] border border-blue-100/50 space-y-6">
// //                 <div className="flex items-center gap-2 mb-2">
// //                   <div className="w-1 h-4 bg-blue-500 rounded-full" />
// //                   <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest">
// //                     Layout & Behavior
// //                   </h3>
// //                 </div>
// //                 <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
// //                   {Object.entries(schema.layout || {}).map(([key, config]) => (
// //                     <UniversalInput
// //                       key={key}
// //                       field={{ ...config, label: config.label || key }}
// //                       value={draft.customData.layout?.[key] ?? config.default}
// //                       onChange={(val) =>
// //                         setPathValue(`customData.layout.${key}`, val)
// //                       }
// //                       sectionData={draft.customData.layout}
// //                     />
// //                   ))}
// //                   {schema.fields?.map((f) => (
// //                     <UniversalInput
// //                       key={f.key}
// //                       field={f}
// //                       value={draft.customData.data?.[f.key]}
// //                       onChange={(val) =>
// //                         setPathValue(`customData.data.${f.key}`, val)
// //                       }
// //                     />
// //                   ))}
// //                 </div>
// //               </div>
// //             )}

// //             {/* SECTION 3: APPEARANCE / BACKGROUND */}
// //             <div className="space-y-4">
// //               <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
// //                 Section Style
// //               </h3>
// //               <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50/50 p-6 rounded-[2rem] border border-gray-100">
// //                 <UniversalInput
// //                   field={{
// //                     label: "Background Type",
// //                     type: "select",
// //                     options: [
// //                       { label: "Solid Color", value: "color" },
// //                       { label: "Background Image", value: "image" },
// //                     ],
// //                   }}
// //                   value={draft.customData.bg?.type}
// //                   onChange={(v) => setPathValue("customData.bg.type", v)}
// //                 />
// //                 <UniversalInput
// //                   field={{
// //                     label: "Background Value",
// //                     type: draft.customData.bg?.type || "color",
// //                   }}
// //                   value={draft.customData.bg?.value}
// //                   onChange={(v) => setPathValue("customData.bg.value", v)}
// //                 />
// //               </div>
// //             </div>

// //             {/* SECTION 4: CONTENT DATA (The brain of the section) */}
// //             <div className="space-y-6">
// //               <div className="flex items-center justify-between px-1">
// //                 <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest">
// //                   Content & Items
// //                 </h3>
// //                 {schema.dataType === "list" && (
// //                   <button
// //                     type="button"
// //                     onClick={addListItem}
// //                     className="text-xs font-black text-blue-600 hover:text-blue-700 flex items-center gap-1"
// //                   >
// //                     <Plus size={14} /> ADD {schema.cardLabel || "ITEM"}
// //                   </button>
// //                 )}
// //               </div>

// //               {/* Specialized Pickers */}
// //               {schema.dataType === "productPicker" && (
// //                 <ProductMultiPicker
// //                   value={draft.customData.data}
// //                   onChange={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}
// //               {schema.dataType === "unifiedPicker" && (
// //                 <UnifiedMultiPicker
// //                   value={draft.customData.data}
// //                   onChange={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}
// //               {schema.dataType === "galleryPicker" && (
// //                 <GallerySelector
// //                   items={galleries}
// //                   selectedItems={draft.customData.data}
// //                   setSelectedItems={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}
// //               {schema.dataType === "chitPicker" && (
// //                 <ChitBannerPicker
// //                   value={draft.customData.data}
// //                   onChange={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}
// //               {schema.dataType === "reviewPicker" && (
// //                 <ReviewSelector
// //                   selectedItems={draft.customData.data}
// //                   setSelectedItems={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}

// //               {/* Banner Section (Special Case) */}
// //               {draft.sectionType === "banner" && (
// //                 <BannerSelector
// //                   banners={banners}
// //                   selectedBanners={draft.customData.data}
// //                   setSelectedBanners={(v) => setPathValue("customData.data", v)}
// //                 />
// //               )}

// //               {/* Keyword Field Mapping for Single Objects */}
// //               {schema.dataType === "single" && (
// //                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm">
// //                   {schema.fields?.map((f) => (
// //                     <UniversalInput
// //                       key={f.key}
// //                       field={f}
// //                       value={draft.customData.data?.[f.key]}
// //                       onChange={(v) =>
// //                         setPathValue(`customData.data.${f.key}`, v)
// //                       }
// //                       sectionData={draft.customData.data}
// //                     />
// //                   ))}
// //                 </div>
// //               )}

// //               {/* Keyword Field Mapping for Lists */}
// //               {schema.dataType === "list" && draft.sectionType !== "banner" && (
// //                 <div className="space-y-4">
// //                   {draft.customData.data.map((item, idx) => (
// //                     <div
// //                       key={item._cid || idx}
// //                       className="group relative p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm hover:border-blue-200 transition-all"
// //                     >
// //                       <button
// //                         onClick={() =>
// //                           setPathValue(
// //                             "customData.data",
// //                             draft.customData.data.filter((_, i) => i !== idx),
// //                           )
// //                         }
// //                         className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
// //                       >
// //                         <Trash2 size={18} />
// //                       </button>
// //                       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
// //                         {schema.fields?.map((f) => (
// //                           <UniversalInput
// //                             key={f.key}
// //                             field={f}
// //                             value={item[f.key]}
// //                             onChange={(v) => {
// //                               const next = [...draft.customData.data];
// //                               next[idx] = { ...next[idx], [f.key]: v };
// //                               setPathValue("customData.data", next);
// //                             }}
// //                             sectionData={item}
// //                           />
// //                         ))}
// //                       </div>
// //                     </div>
// //                   ))}
// //                 </div>
// //               )}

// //               {/* Inside EditModal -> List Data loop */}
// // {schema.dataType === "list" && (
// //   <div className="space-y-4">
// //     {draft.customData.data.map((item, idx) => (
// //       <div key={item._cid || idx} className="p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm relative group">
// //         <button
// //            onClick={() => setPathValue("customData.data", draft.customData.data.filter((_, i) => i !== idx))}
// //            className="absolute top-4 right-4 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
// //         >
// //           <Trash2 size={16} />
// //         </button>

// //         <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
// //           {schema.fields.map((f) => (
// //             <UniversalInput
// //               key={f.key}
// //               field={f}
// //               value={item[f.key]} // Current value of the field in this specific tab
// //               onChange={(v) => {
// //                 const next = [...draft.customData.data];
// //                 next[idx] = { ...next[idx], [f.key]: v };
// //                 setPathValue("customData.data", next);
// //               }}
// //               sectionData={item} // SENIOR TIP: Pass the current 'tab' object so 'showWhen' knows what 'contentType' is selected
// //             />
// //           ))}
// //         </div>
// //       </div>
// //     ))}
// //   </div>
// // )}
// //             </div>
// //           </div>

// //           {/* FOOTER */}
// //           <div className="px-8 py-6 border-t bg-gray-50 flex justify-end items-center gap-4">
// //             <button
// //               onClick={onClose}
// //               disabled={saving}
// //               className="px-6 py-2 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
// //             >
// //               Discard Changes
// //             </button>
// //             <button
// //               onClick={() => onSave(draft)}
// //               disabled={saving}
// //               className="bg-blue-600 text-white px-10 py-3 rounded-2xl font-black text-sm shadow-xl shadow-blue-200 hover:bg-blue-700 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2"
// //             >
// //               {saving ? (
// //                 <Loader2 className="animate-spin" size={18} />
// //               ) : (
// //                 <Check size={18} />
// //               )}
// //               {saving ? "Publishing..." : "Update Section"}
// //             </button>
// //           </div>
// //         </div>
// //       </div>
// //     );

// return (
//   <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
//     <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200" onClick={(e) => e.stopPropagation()}>

//       {/* HEADER */}
//       <div className="px-8 py-6 border-b flex items-center justify-between bg-gray-50/50">
//         <div>
//           <h2 className="text-xl font-black text-gray-800 tracking-tight">{schema.label}</h2>
//           <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Section Configuration</p>
//         </div>
//         <button onClick={onClose} className="p-3 hover:bg-gray-200 rounded-full transition-colors text-gray-400">
//           <X size={24} />
//         </button>
//       </div>

//       {/* MODAL BODY */}
//       <div className="flex-1 overflow-y-auto p-8 space-y-10 custom-scrollbar">

//         {/* SECTION 1: METADATA (Title/Subtitle) */}
//         <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
//           <UniversalInput
//             field={{ label: "Section Title", type: "text" }}
//             value={draft.title}
//             onChange={(v) => setPathValue("title", v)}
//           />
//           <div className="md:col-span-2">
//             <UniversalInput
//               field={{ label: "Section Subtitle", type: "text" }}
//               value={draft.subtitle}
//               onChange={(v) => setPathValue("subtitle", v)}
//             />
//           </div>
//           <div className="md:col-span-2">
//             <UniversalInput
//               field={{ label: "Section Description", type: "textarea" }}
//               value={draft.description}
//               onChange={(v) => setPathValue("description", v)}
//             />
//           </div>
//         </div>

//         {/* SECTION 2: LAYOUT & BEHAVIOR (Blue Box - ONLY Layout Settings) */}
//         {schema.layout && (
//           <div className="p-6 bg-blue-50/40 rounded-[2rem] border border-blue-100/50 space-y-6">
//             <div className="flex items-center gap-2 mb-2">
//               <div className="w-1 h-4 bg-blue-500 rounded-full" />
//               <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest">Layout & Behavior</h3>
//             </div>
//             <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
//               {Object.entries(schema.layout || {}).map(([key, config]) => (
//                 <UniversalInput
//                   key={key}
//                   field={{ ...config, label: config.label || key }}
//                   value={draft.customData.layout?.[key] ?? config.default}
//                   onChange={(val) => setPathValue(`customData.layout.${key}`, val)}
//                   sectionData={draft.customData.layout}
//                 />
//               ))}
//               {/* SENIOR FIX: Removed the {schema.fields?.map...} loop from here! */}
//             </div>
//           </div>
//         )}

//         {/* SECTION 3: CONTENT & ITEMS (The dynamic data list) */}
//         <div className="space-y-6">
//           <div className="flex items-center justify-between px-1">
//             <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest">Content & Items</h3>
//             {schema.dataType === "list" && (
//               <button type="button" onClick={addListItem} className="text-xs font-black text-blue-600 hover:text-blue-700 flex items-center gap-1">
//                 <Plus size={14} /> ADD {schema.cardLabel || "ITEM"}
//               </button>
//             )}
//           </div>

//           {/* Render List Items (This is where the Tab fields belong) */}
//           {schema.dataType === "list" && (
//             <div className="space-y-4">
//               {draft.customData.data.map((item, idx) => (
//                 <div key={item._cid || idx} className="group relative p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm hover:border-blue-200 transition-all">
//                   <button
//                     onClick={() => setPathValue("customData.data", draft.customData.data.filter((_, i) => i !== idx))}
//                     className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
//                   >
//                     <Trash2 size={18} />
//                   </button>
//                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
//                     {schema.fields?.map((f) => (
//                       <UniversalInput
//                         key={f.key}
//                         field={f}
//                         value={item[f.key]}
//                         onChange={(v) => {
//                           const next = [...draft.customData.data];
//                           next[idx] = { ...next[idx], [f.key]: v };
//                           setPathValue("customData.data", next);
//                         }}
//                         sectionData={item}
//                       />
//                     ))}
//                   </div>
//                 </div>
//               ))}
//             </div>
//           )}

//           {/* Handling 'Single' Data types (Like Rates or Static Content) */}
//           {schema.dataType === "single" && (
//             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm">
//               {schema.fields?.map((f) => (
//                 <UniversalInput key={f.key} field={f} value={draft.customData.data?.[f.key]} onChange={(v) => setPathValue(`customData.data.${f.key}`, v)} sectionData={draft.customData.data} />
//               ))}
//             </div>
//           )}

//           {/* Specialized Pickers logic remains the same */}
//           {/* ... (keep BannerSelector, ProductMultiPicker, etc. logic) */}
//         </div>
//       </div>

//       {/* FOOTER */}
//       <div className="px-8 py-6 border-t bg-gray-50 flex justify-end items-center gap-4">
//         <button onClick={onClose} disabled={saving} className="px-6 py-2 text-sm font-bold text-gray-400">Discard</button>
//         <button onClick={() => onSave(draft)} disabled={saving} className="bg-blue-600 text-white px-10 py-3 rounded-2xl font-black text-sm shadow-xl shadow-blue-200">
//           {saving ? "Publishing..." : "Update Section"}
//         </button>
//       </div>
//     </div>
//   </div>
// );
//   }

function EditModal({ section, onClose, onSave, saving, banners, galleries }) {
  // 1. Initialize data using rowToDraft to ensure objects/arrays are correct

  const [draft, setDraft] = useState(() => {
    const source = rowToDraft(section);

    const savedAnimation = source.customData?.animation || {};

    return {
      ...JSON.parse(JSON.stringify(source)),

      customData: {
        ...(source.customData || {}),

        animation: {
          ...DEFAULT_ANIMATION,
          ...savedAnimation,

          hidden: {
            ...DEFAULT_ANIMATION.hidden,
            ...(savedAnimation.hidden || {}),
          },

          visible: {
            ...DEFAULT_ANIMATION.visible,
            ...(savedAnimation.visible || {}),
          },
        },
      },
    };
  });
  const schema = SECTION_SCHEMA[draft.sectionType];

  // 2. Senior State Manager: Update values by string path (e.g., "customData.layout.width")
  const setPathValue = (path, val) => {
    setDraft((prev) => {
      const newDraft = { ...prev };
      const keys = path.split(".");
      let current = newDraft;
      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = { ...current[keys[i]] };
        current = current[keys[i]];
      }
      current[keys[keys.length - 1]] = val;
      return newDraft;
    });
  };

  // 3. Logic to add new items to lists (Tabs, Icons, etc.) with Max 5 Constraint
  const addListItem = () => {
    const currentData = Array.isArray(draft.customData.data)
      ? draft.customData.data
      : [];

    if (currentData.length >= 6) {
      toast.error("Maximum 6 items allowed for this section");
      return;
    }

    const newItem = { _cid: Date.now() + Math.random(), enabled: true };
    schema.fields.forEach((f) => (newItem[f.key] = ""));
    setPathValue("customData.data", [...currentData, newItem]);
  };

  if (!schema) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-white rounded-[2.5rem] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-8 py-6 border-b flex items-center justify-between bg-gray-50/50">
          <div>
            <h2 className="text-xl font-black text-gray-800 tracking-tight">
              {schema.label}
            </h2>
            <p className="text-xs text-teal-600 font-bold uppercase tracking-widest mt-1">
              Section Configuration
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-3 hover:bg-gray-200 rounded-full transition-colors text-gray-400"
          >
            <X size={24} />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 overflow-y-auto p-8 space-y-10 custom-scrollbar">
          {/* ZONE 1: METADATA (Title, Subtitle, and Description moved here) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
            <UniversalInput
              field={{ label: "Display Title", type: "text" }}
              value={draft.title}
              onChange={(v) => setPathValue("title", v)}
            />
            <UniversalInput
              field={{ label: "Section Subtitle", type: "text" }}
              value={draft.subtitle}
              onChange={(v) => setPathValue("subtitle", v)}
            />
            {/* Global Section Description */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Section Description{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <RichTextEditor
                value={draft.description || ""}
                onChange={(html) => setDraft((d) => ({ ...d, description: html }))}
                placeholder="Enter a brief description for this section..."
              />
            </div>
          </div>

          {/* ZONE 2: LAYOUT & BEHAVIOR (Blue Box - Logic only) */}
          {schema.layout && (
            <div className="p-6 bg-blue-50/40 rounded-[2rem] border border-blue-100/50 space-y-6">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-1 h-4 bg-blue-500 rounded-full" />
                <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest">
                  Layout & Behavior
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {Object.entries(schema.layout || {}).map(([key, config]) => (
                  <UniversalInput
                    key={key}
                    field={{ ...config, label: config.label || key }}
                    value={draft.customData.layout?.[key] ?? config.default}
                    onChange={(val) =>
                      setPathValue(`customData.layout.${key}`, val)
                    }
                    sectionData={draft.customData.layout}
                  />
                ))}
              </div>
            </div>
          )}
          {/* =========================================================
                                      ANIMATION
          ========================================================= */}

          <div className="p-6 bg-purple-50/40 rounded-[2rem] border border-purple-100/50 space-y-6">
            <div className="flex items-center gap-2">
              <div className="w-1 h-4 bg-blue-500 rounded-full" />
              <div>
                <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest">
                  Section Animation
                </h3>
                <p className="text-[11px] text-gray-400 mt-1">
                  Choose how this section appears when users scroll to it.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Animation */}
              <UniversalInput
                field={{
                  label: "Animation",
                  type: "select",
                  options: ANIMATION_OPTIONS,
                }}
                value={
                  draft.customData?.animation?.type ?? DEFAULT_ANIMATION.type
                }
                onChange={(value) => {
                  setDraft((prev) => {
                    const prevAnim = prev.customData?.animation || {};

                    // Custom: keep the current hidden/visible values so the user
                    // can start from any preset and tweak it.
                    if (value === "custom") {
                      return {
                        ...prev,
                        customData: {
                          ...prev.customData,
                          animation: {
                            ...DEFAULT_ANIMATION,
                            ...prevAnim,
                            type: "custom",
                            hidden: {
                              ...DEFAULT_ANIMATION.hidden,
                              ...(prevAnim.hidden || {}),
                            },
                            visible: {
                              ...DEFAULT_ANIMATION.visible,
                              ...(prevAnim.visible || {}),
                            },
                          },
                        },
                      };
                    }

                    // Presets: overwrite hidden/visible
                    const variants = getAnimationVariants(value);
                    return {
                      ...prev,
                      customData: {
                        ...prev.customData,
                        animation: {
                          ...DEFAULT_ANIMATION,
                          ...prevAnim,
                          type: value,
                          hidden: variants.hidden,
                          visible: variants.visible,
                        },
                      },
                    };
                  });
                }}
              />

              {/* Duration */}
              <UniversalInput
                field={{
                  label: "Duration (seconds)",
                  type: "number",
                  min: 0.1,
                  max: 3,
                  step: 0.1,
                }}
                value={
                  draft.customData?.animation?.duration ??
                  DEFAULT_ANIMATION.duration
                }
                onChange={(value) =>
                  setPathValue("customData.animation.duration", Number(value))
                }
              />

              {/* Delay */}
              <UniversalInput
                field={{
                  label: "Delay (seconds)",
                  type: "number",
                  min: 0,
                  max: 5,
                  step: 0.1,
                }}
                value={
                  draft.customData?.animation?.delay ?? DEFAULT_ANIMATION.delay
                }
                onChange={(value) =>
                  setPathValue("customData.animation.delay", Number(value))
                }
              />

              {/* Animate Once */}
              <UniversalInput
                field={{ label: "Animate Once", type: "toggle" }}
                value={
                  draft.customData?.animation?.once ?? DEFAULT_ANIMATION.once
                }
                onChange={(value) =>
                  setPathValue("customData.animation.once", Boolean(value))
                }
              />

              {/* Viewport Amount */}
              <UniversalInput
                field={{
                  label: "Viewport Amount",
                  type: "number",
                  min: 0.05,
                  max: 1,
                  step: 0.05,
                }}
                value={
                  draft.customData?.animation?.amount ??
                  DEFAULT_ANIMATION.amount
                }
                onChange={(value) =>
                  setPathValue("customData.animation.amount", Number(value))
                }
              />
            </div>

            <div className="rounded-2xl bg-white border border-purple-100 px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-gray-700">
                    Selected Animation
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {
                      ANIMATION_OPTIONS.find(
                        (item) =>
                          item.value ===
                          (draft.customData?.animation?.type ||
                            DEFAULT_ANIMATION.type),
                      )?.label
                    }
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-purple-50 text-blue-600 text-xs font-bold">
                  {draft.customData?.animation?.type || "none"}
                </span>
              </div>
            </div>

            {/* ================= CUSTOM MOTION (NEW) ================= */}
            {(draft.customData?.animation?.type || "none") !== "none" && (
              <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <AnimationVariantFields
                    title="Hidden State (Start)"
                    hint="How the section looks before it scrolls into view."
                    variantKey="hidden"
                    animation={draft.customData?.animation}
                    setPathValue={setPathValue}
                  />
                  <AnimationVariantFields
                    title="Visible State (End)"
                    hint="How the section looks once it is in view."
                    variantKey="visible"
                    animation={draft.customData?.animation}
                    setPathValue={setPathValue}
                  />
                </div>

                <div className="max-w-xs">
                  <UniversalInput
                    field={{
                      label: "Easing",
                      type: "select",
                      options: EASING_OPTIONS,
                    }}
                    value={
                      draft.customData?.animation?.easing ??
                      DEFAULT_ANIMATION.easing
                    }
                    onChange={(value) =>
                      setPathValue("customData.animation.easing", value)
                    }
                  />
                </div>

                <AnimationPreview animation={draft.customData?.animation} />
              </div>
            )}
          </div>
          {/* ZONE 3: APPEARANCE (Background Settings) */}
          <div className="space-y-4">
            <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">
              Section Style
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50/50 p-6 rounded-[2rem] border border-gray-100">
              <UniversalInput
                field={{
                  label: "Background Type",
                  type: "select",
                  options: [
                    { label: "Solid Color", value: "color" },
                    { label: "Background Image", value: "image" },
                  ],
                }}
                value={draft.customData.bg?.type}
                onChange={(v) => setPathValue("customData.bg.type", v)}
              />
              <UniversalInput
                field={{
                  label: "Background Value",
                  type: draft.customData.bg?.type || "color",
                }}
                value={draft.customData.bg?.value}
                onChange={(v) => setPathValue("customData.bg.value", v)}
              />
            </div>
          </div>

          {/* ZONE 4: CONTENT DATA (Pickers and Lists) */}
          <div className="space-y-6">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest">
                Content & Items
              </h3>
              {schema.dataType === "list" && (
                <button
                  type="button"
                  onClick={addListItem}
                  className="text-xs font-black text-teal-600 hover:text-teal-700 flex items-center gap-1"
                >
                  <Plus size={14} /> ADD {schema.cardLabel || "ITEM"}
                </button>
              )}
            </div>

            {/* specialized Visual Pickers */}
            {schema.dataType === "productPicker" && (
              <div className="animate-in fade-in slide-in-from-bottom-2">
                <ProductMultiPicker
                  value={draft.customData.data}
                  onChange={(v) => setPathValue("customData.data", v)}
                />
              </div>
            )}

            {schema.dataType === "unifiedPicker" && (
              <div className="animate-in fade-in slide-in-from-bottom-2">
                <UnifiedMultiPicker
                  value={draft.customData.data}
                  onChange={(v) => setPathValue("customData.data", v)}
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
              <GallerySelector
                items={galleries}
                selectedItems={draft.customData.data}
                setSelectedItems={(v) => setPathValue("customData.data", v)}
              />
            )}

            {(draft.sectionType === "banner" || schema.isBannerSelector) && (
              <BannerSelector
                banners={banners}
                selectedBanners={draft.customData.data}
                setSelectedBanners={(v) => setPathValue("customData.data", v)}
              />
            )}

            {/* Dynamic List Rendering (Tabs, Icons, etc.) */}
            {schema.dataType === "list" && draft.sectionType !== "banner" && (
              <div className="space-y-4">
                {draft.customData.data.map((item, idx) => (
                  <div
                    key={item._cid || idx}
                    className="group relative p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm hover:border-teal-200 transition-all"
                  >
                    <button
                      onClick={() =>
                        setPathValue(
                          "customData.data",
                          draft.customData.data.filter((_, i) => i !== idx),
                        )
                      }
                      className="absolute top-4 right-4 p-2 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 size={18} />
                    </button>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {schema.fields?.map((f) => (
                        <UniversalInput
                          key={f.key}
                          field={f}
                          value={item[f.key]}
                          onChange={(v) => {
                            const next = [...draft.customData.data];
                            next[idx] = { ...next[idx], [f.key]: v };
                            setPathValue("customData.data", next);
                          }}
                          sectionData={item}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Single Object Data (Rates, Static Content) */}
            {schema.dataType === "single" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 bg-white border border-gray-100 rounded-[2rem] shadow-sm">
                {schema.fields?.map((f) => (
                  <UniversalInput
                    key={f.key}
                    field={f}
                    value={draft.customData.data?.[f.key]}
                    onChange={(v) =>
                      setPathValue(`customData.data.${f.key}`, v)
                    }
                    sectionData={draft.customData.data}
                  />
                ))}

              </div>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-8 py-6 border-t bg-gray-50 flex justify-end items-center gap-4">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-6 py-2 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
          >
            Discard Changes
          </button>
          <button
            onClick={() => onSave(draft)}
            disabled={saving}
            className="bg-blue-600 text-white px-10 py-3 rounded-2xl font-black text-sm shadow-xl shadow-blue-200 hover:bg-blue-700 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? (
              <Loader2 className="animate-spin" size={18} />
            ) : (
              <Check size={18} />
            )}
            {saving ? "Publishing..." : "Update Section"}
          </button>
        </div>
      </div>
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
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-blue-600">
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
                      <Badge status={section.status} />
                      <button
                        onClick={() => {
                          const normalizedSection = {
                            ...section,

                            customData: {
                              ...(section.customData || {}),

                              animation: {
                                ...DEFAULT_ANIMATION,
                                ...(section.customData?.animation || {}),
                              },
                            },
                          };

                          setEditingDraft(normalizedSection);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-white"
                      >
                        <Pencil size={13} />
                        Edit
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
          section={editingDraft} // This is the raw row from DB
          onClose={() => setEditingDraft(null)}
          onSave={saveSection}
          saving={saving}
          banners={banners}
          galleries={galleries}
        />
      )}

      {/* Background Banner Loading indicator */}
      {bannersLoading && (
        <div className="fixed bottom-10 left-10 z-50 bg-black text-white px-4 py-2 rounded-full text-xs flex items-center gap-2">
          <Loader2 className="animate-spin" size={12} /> Syncing Assets...
        </div>
      )}
    </div>
  );
}
