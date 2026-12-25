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
  Loader2,
  ArrowUp,
  ArrowDown,
  Search,
  Check,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { GetbaseUrl_Url } from "../../api/Urls";
import { confirmToggle } from "../../components/ui/ConfirmToggle";

/* =========================================================
   ENDPOINTS  (match ecommerceHomepage.js on the backend)
========================================================= */

const BASE = `${GetbaseUrl_Url("")}ecommerce/homepage/sections`;

const ENDPOINTS = {
  list: `${BASE}/list`,
  create: `${BASE}/create`,
  update: `${BASE}/update`,
  delete: `${BASE}/delete`,
  toggle: `${BASE}/toggle`,
  reorder: `${BASE}/reorder`,
  products: `${GetbaseUrl_Url("")}ecommerce/homepage/references/products`,
  categories: `${GetbaseUrl_Url("")}ecommerce/homepage/references/categories`,
  navigations: GetbaseUrl_Url("list-navigation"),
  // reuse the upload route you already have for the mobile homepage builder
  uploadImage: `${GetbaseUrl_Url("")}homepage/sections/upload-image`,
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

async function uploadImage(file) {
  const token = localStorage.getItem("token");
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(ENDPOINTS.uploadImage, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.message || "Image upload failed");
  return result.data;
}

/* =========================================================
   SECTION SCHEMA
   dataType "single" -> data is one object { ...fields }
   dataType "list"   -> data is { [listKey]: [ {...fields} ] }
   dataType "sourceList" -> admin only picks ids from the category or product
                        API. data is { items: [{ categoryId | productId, ...itemFields }], ...sectionFields }
   uses              -> which of the section's own title / subtitle /
                        description the app reads for this type

   Navigation: every picked product / category has its own Navigation
   dropdown. The saved value is the navigation slug (e.g. "shop-screen").
   Empty = the app opens the product (product/<id>) or category (category/<id>).
========================================================= */

const NAV = { key: "navigation", label: "Navigation", type: "navigation" };

// Per item navigation for picked products
const NAV_PRODUCT = {
  key: "navigation",
  label: "Navigation (optional, default opens the product)",
  type: "navigation",
  emptyLabel: "Default (opens the product)",
};

// Per item navigation for picked categories
const NAV_CATEGORY = {
  key: "navigation",
  label: "Navigation (optional, default opens the category)",
  type: "navigation",
  emptyLabel: "Default (opens the category)",
};

// One image for the whole section. Priority: item image, then this, then the API image.
const COMMON_IMAGE = {
  key: "common_image",
  label: "Common image (optional, used for every item without its own image)",
  type: "image",
};

const SECTION_SCHEMA = {
  search: {
    label: "Search Bar",
    description: "Search box at the top of the ecommerce home",
    dataType: "single",
    uses: [],
    multi: false,
    fields: [
      { key: "hint", label: "Search hint", type: "text" },
      {
        key: "navigation",
        label: "Navigation (optional, opens when the search bar is tapped)",
        type: "navigation",
        emptyLabel: "None (app default)",
      },
    ],
  },

  category_list: {
    label: "Shop by Category",
    description: "Pick categories from your product categories",
    dataType: "sourceList",
    source: "category",
    cardLabel: "Category",
    uses: ["title"],
    multi: true,
    sectionFields: [
      { key: "bg", label: "Tile background", type: "bgPicker" },
      { key: "fg_color", label: "Text color", type: "color" },
      COMMON_IMAGE,
    ],
    itemFields: [
      { key: "image", label: "Custom image", type: "image" },
      { key: "title", label: "Display title (optional, default is the category name)", type: "text" },
      NAV_CATEGORY,
    ],
  },

  couple_section: {
    label: "Couple Collection",
    description: "Pick products to show as gold / silver cards",
    dataType: "sourceList",
    source: "product",
    cardLabel: "Product",
    uses: ["title"],
    multi: true,
    defaults: { buttons: ["For Him", "For Her"] },
    sectionFields: [
      { key: "buttons", label: "Buttons (shown on every card)", type: "stringList" },
      COMMON_IMAGE,
    ],
    itemFields: [
      { key: "image", label: "Custom image", type: "image" },
      { key: "title", label: "Display title (optional, default is the product name)", type: "text" },
      { key: "badge_text", label: "Badge text (e.g. 24K / 22K)", type: "text" },
      NAV_PRODUCT,
      { key: "bg", label: "Card background", type: "color" },
      { key: "fg_color", label: "Text color", type: "color" },
      { key: "badge_bg", label: "Badge background", type: "color" },
      { key: "badge_fg", label: "Badge text color", type: "color" },
    ],
  },

  grid_section: {
    label: "Promo Grid",
    description: "Full width and split promo tiles",
    dataType: "list",
    listKey: "items",
    cardLabel: "Tile",
    uses: [],
    multi: true,
    fields: [
      { key: "width_percent", label: "Width % (100, 60, 40...)", type: "number" },
      { key: "title", label: "Title", type: "text" },
      { key: "subtitle", label: "Subtitle (optional)", type: "text" },
      { key: "tag", label: "Tag (optional)", type: "text" },
      { key: "button_text", label: "Button text", type: "text" },
      { key: "image", label: "Image", type: "image" },
      { key: "bg", label: "Background", type: "color" },
      { key: "bg2", label: "Background 2 (optional)", type: "color" },
      { key: "fg_color", label: "Text color", type: "color" },
      { key: "button_bg", label: "Button background", type: "color" },
      { key: "button_fg", label: "Button text color", type: "color" },
      NAV,
    ],
  },

  explore_by_gender: {
    label: "Explore by Gender",
    description: "Pick categories to show as tiles",
    dataType: "sourceList",
    source: "category",
    cardLabel: "Category",
    uses: ["title"],
    multi: true,
    sectionFields: [COMMON_IMAGE],
    itemFields: [
      { key: "image", label: "Custom image", type: "image" },
      { key: "title", label: "Display title (optional, default is the category name)", type: "text" },
      { key: "subtitle", label: "Subtitle (optional, e.g. Upto 50% Off)", type: "text" },
      NAV_CATEGORY,
    ],
  },

  banner_with_image: {
    label: "Banner with Image",
    description: "Tag, title, subtitle, image and button",
    dataType: "single",
    uses: ["title", "subtitle"],
    multi: true,
    fields: [
      { key: "tag", label: "Tag", type: "text" },
      { key: "button_text", label: "Button text", type: "text" },
      { key: "image", label: "Image", type: "image" },
      NAV,
      { key: "bg", label: "Background", type: "color" },
      { key: "fg_color", label: "Text color", type: "color" },
      { key: "tag_bg", label: "Tag background", type: "color" },
      { key: "tag_fg", label: "Tag text color", type: "color" },
      { key: "button_bg", label: "Button background", type: "color" },
      { key: "button_fg", label: "Button text color", type: "color" },
      { key: "image_bg", label: "Image background", type: "color" },
    ],
  },

  explore_by_design_list: {
    label: "Explore by Design",
    description: "Pick categories to show as design tiles",
    dataType: "sourceList",
    source: "category",
    cardLabel: "Category",
    uses: ["title"],
    multi: true,
    sectionFields: [
      { key: "bg", label: "Tile background", type: "color" },
      { key: "fg_color", label: "Text color", type: "color" },
      COMMON_IMAGE,
    ],
    itemFields: [
      { key: "image", label: "Custom image", type: "image" },
      { key: "title", label: "Display title (optional, default is the category name)", type: "text" },
      NAV_CATEGORY,
    ],
  },

  shop_by_price: {
    label: "Shop by Price",
    description: "Price tabs. Products are filled in automatically",
    dataType: "list",
    listKey: "filters",
    cardLabel: "Price tab",
    uses: ["title"],
    multi: true,
    fields: [
      { key: "label", label: "Tab label (e.g. Under ₹5,000)", type: "text" },
      { key: "minPrice", label: "Min price", type: "number" },
      { key: "maxPrice", label: "Max price (empty = no limit)", type: "number" },
      { key: "limit", label: "Max products (default 10)", type: "number" },
      {
        key: "productIds",
        // navigation for each picked product is saved next to the ids as { [productId]: slug }
        extraKey: "productNavigations",
        label: "Pick products (optional, overrides the price range)",
        type: "productPicker",
      },
    ],
  },

  coin_list: {
    label: "Coins",
    description: "Pick products from your product list",
    dataType: "sourceList",
    source: "product",
    cardLabel: "Product",
    uses: ["title", "subtitle"],
    multi: true,
    sectionFields: [
      { key: "button_text", label: "Button text", type: "text" },
      COMMON_IMAGE,
    ],
    itemFields: [
      { key: "image", label: "Custom image", type: "image" },
      { key: "title", label: "Display title (optional, default is the product name)", type: "text" },
      NAV_PRODUCT,
    ],
  },

  single_banner: {
    label: "Single Banner",
    description: "Full width banner with text and link",
    dataType: "single",
    uses: ["title", "subtitle", "description"],
    multi: true,
    fields: [
      { key: "bg", label: "Background image", type: "image" },
      { key: "navigation_text", label: "Link text", type: "text" },
      { key: "navigation_key", label: "Link navigation", type: "navigation" },
      { key: "subtitle_color", label: "Subtitle color", type: "color" },
      { key: "title_color", label: "Title color", type: "color" },
      { key: "description_color", label: "Description color", type: "color" },
      { key: "navigation_color", label: "Link color", type: "color" },
    ],
  },

  // Content of the app search screen (/app-ecommerce-search). Add it once.
  // Anything left empty falls back to automatic content on the server.
  search_screen: {
    label: "Search Screen",
    description: "Search screen: shortcuts, banners and trending categories",
    dataType: "single",
    uses: [],
    multi: false,
    defaults: {
      title: "Search",
      hint: "Search for 'Chains'",
      banner_source: "offers",
      trending_title: "Trending Categories",
      trending_button_label: "SHOP NOW",
    },
    fields: [
      { key: "title", label: "Screen title", type: "text" },
      { key: "hint", label: "Search hint", type: "text" },
      {
        key: "shortcut_category_ids",
        label: "Category shortcuts (optional, empty = first categories automatically)",
        type: "categoryPicker",
      },
      {
        key: "banner_source",
        label: "Banners",
        type: "select",
        options: [
          { value: "offers", label: "Shop offers (automatic)" },
          { value: "custom", label: "Custom banners only" },
          { value: "both", label: "Custom banners, then shop offers" },
        ],
      },
      {
        key: "banners",
        label: "Custom banners",
        type: "objectList",
        cardLabel: "Banner",
        showWhen: (v) => v.banner_source === "custom" || v.banner_source === "both",
        itemFields: [
          { key: "title", label: "Title (e.g. FLAT 10% OFF)", type: "text" },
          { key: "subtitle", label: "Subtitle", type: "text" },
          { key: "buttonLabel", label: "Button text (default SHOP NOW)", type: "text" },
          { key: "image", label: "Image", type: "image" },
          NAV,
        ],
      },
      { key: "trending_title", label: "Trending section title", type: "text" },
      { key: "trending_button_label", label: "Trending button text", type: "text" },
      {
        key: "trending_category_ids",
        label: "Trending categories (optional, empty = first categories automatically)",
        type: "categoryPicker",
      },
    ],
  },
};

const FULL_WIDTH = ["image", "bgPicker", "stringList", "productPicker", "categoryPicker", "objectList"];
const FIELD_CLASS =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";

/* =========================================================
   DRAFT <-> ROW
========================================================= */

const uid = () => Date.now() + Math.random();

function blankCard(schema) {
  const card = { _cid: uid() };
  schema.fields.forEach((f) => {
    card[f.key] =
      f.type === "stringList" || f.type === "productPicker"
        ? []
        : f.type === "bgPicker"
        ? { type: "color", value: "#056266" }
        : "";
    if (f.extraKey) card[f.extraKey] = {};
  });
  return card;
}

function defaultData(type) {
  const schema = SECTION_SCHEMA[type];
  if (schema.dataType === "list") return { [schema.listKey]: [] };
  if (schema.dataType === "sourceList") return { items: [], ...(schema.defaults || {}) };
  return { ...(schema.defaults || {}) };
}

function rowToDraft(row) {
  let cd = row.customData;
  if (typeof cd === "string") {
    try {
      cd = JSON.parse(cd);
    } catch {
      cd = null;
    }
  }
  const schema = SECTION_SCHEMA[row.sectionType];
  let data = cd?.data && typeof cd.data === "object" ? cd.data : defaultData(row.sectionType);

  if (schema?.dataType === "list") {
    const list = Array.isArray(data[schema.listKey]) ? data[schema.listKey] : [];
    data = { ...data, [schema.listKey]: list.map((i) => ({ _cid: uid(), ...i })) };
  }

  if (schema?.dataType === "sourceList") {
    const idKey = schema.source === "category" ? "categoryId" : "productId";
    const items = Array.isArray(data.items) ? data.items.filter((i) => i && i[idKey]) : [];
    data = { ...data, items };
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
    data,
  };
}

function draftToPayload(draft) {
  const schema = SECTION_SCHEMA[draft.sectionType];
  let data = draft.data;
  if (schema.dataType === "list") {
    data = {
      [schema.listKey]: (draft.data[schema.listKey] || []).map(({ _cid, ...rest }, i) => ({
        id: String(i + 1),
        ...rest,
      })),
    };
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
    customData: { data },
  };
}

/* =========================================================
   SMALL UI PIECES
========================================================= */

function Badge({ status }) {
  const published = status === "1";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
        published ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${published ? "bg-emerald-500" : "bg-gray-400"}`} />
      {published ? "Published" : "Unpublished"}
    </span>
  );
}

function ImageUploadField({ value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef(null);

  const handlePick = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadImage(file);
      onChange(uploaded.url);
      toast.success("Image uploaded");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex items-start gap-3">
      <div className="w-16 h-16 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 relative">
        {value ? (
          <img src={value} alt="" className="w-full h-full object-cover" />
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
            className={`${FIELD_CLASS} disabled:bg-gray-100 disabled:text-gray-500`}
            value={value || ""}
            placeholder="No image uploaded yet"
            disabled
            readOnly
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="p-2 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 shrink-0"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {uploading ? "Uploading..." : "Choose file"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handlePick(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}

function ColorField({ value, onChange }) {
  const valid = /^#[0-9a-f]{6}$/i.test(value || "");
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        className="w-10 h-10 rounded-lg border border-gray-300 cursor-pointer p-0.5 shrink-0"
        value={valid ? value : "#000000"}
        onChange={(e) => onChange(e.target.value)}
      />
      <input
        type="text"
        className={`${FIELD_CLASS} font-mono`}
        value={value || ""}
        placeholder="#000000"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// { type: "color" | "image", value }
function BgPickerField({ value, onChange }) {
  const bg = value && typeof value === "object" ? value : { type: "color", value: "#056266" };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {["color", "image"].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange({ type: t, value: t === "color" ? "#056266" : "" })}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              bg.type === t
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
            }`}
          >
            {t === "color" ? "Color" : "Image"}
          </button>
        ))}
      </div>
      {bg.type === "color" ? (
        <ColorField value={bg.value} onChange={(v) => onChange({ type: "color", value: v })} />
      ) : (
        <ImageUploadField value={bg.value} onChange={(v) => onChange({ type: "image", value: v })} />
      )}
    </div>
  );
}

/* =========================================================
   REFERENCE LISTS (navigation, products, categories)
   Each list loads once and is shared by every field on the page.
========================================================= */

let navPromise = null;
let productPromise = null;
let categoryPromise = null;

const loadNavigations = () => {
  if (!navPromise) {
    navPromise = apiPost(ENDPOINTS.navigations, { page: 1, limit: 500 })
      .then((res) =>
        (Array.isArray(res?.data) ? res.data : [])
          .map((r) => ({
            id: String(r.id),
            name: r.name ?? r.title ?? "",
            slug: r.slug ?? r.navigation ?? "",
          }))
          .filter((n) => n.slug),
      )
      .catch((err) => {
        navPromise = null;
        throw err;
      });
  }
  return navPromise;
};

const loadProducts = () => {
  if (!productPromise) {
    productPromise = apiPost(ENDPOINTS.products, {})
      .then((res) => (Array.isArray(res?.data) ? res.data : []))
      .catch((err) => {
        productPromise = null;
        throw err;
      });
  }
  return productPromise;
};

const loadCategories = () => {
  if (!categoryPromise) {
    categoryPromise = apiPost(ENDPOINTS.categories, {})
      .then((res) => (Array.isArray(res?.data) ? res.data : []))
      .catch((err) => {
        categoryPromise = null;
        throw err;
      });
  }
  return categoryPromise;
};

// Loads a shared list into state and shows one toast if it fails
function useReference(loader, label) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    loader()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err.message || `Failed to load ${label}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loader, label]);
  return { items, loading };
}

// Stores the navigation slug (e.g. "shop-screen"), picked from the navigation list.
// Empty = use the default route (emptyLabel says which one).
function NavigationSelect({ value, onChange, emptyLabel = "Select navigation" }) {
  const { items, loading } = useReference(loadNavigations, "navigations");
  const known = items.some((n) => n.slug === value);

  return (
    <select
      className={FIELD_CLASS}
      value={value || ""}
      disabled={loading}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{loading ? "Loading..." : emptyLabel}</option>
      {value && !known && !loading && <option value={value}>{value} (not in list)</option>}
      {items.map((n) => (
        <option key={n.id} value={n.slug}>
          {n.name ? `${n.name} (${n.slug})` : n.slug}
        </option>
      ))}
    </select>
  );
}

// Stores an array of product ids. With none picked, the price range is used.
// Every picked product has its own navigation, saved as { [productId]: slug }
// through onExtraChange (the filter's productNavigations key).
function ProductPickerField({ value, onChange, extra, onExtraChange }) {
  const { items, loading } = useReference(loadProducts, "products");
  const picked = Array.isArray(value) ? value.map(String) : [];
  const navs = extra && typeof extra === "object" ? extra : {};
  const byId = new Map(items.map((p) => [p.id, p]));

  const setNav = (id, slug) => {
    if (!onExtraChange) return;
    const next = { ...navs };
    if (slug) next[id] = slug;
    else delete next[id];
    onExtraChange(next);
  };

  return (
    <div className="space-y-2">
      <select
        className={FIELD_CLASS}
        value=""
        disabled={loading}
        onChange={(e) => e.target.value && onChange([...picked, e.target.value])}
      >
        <option value="">{loading ? "Loading products..." : "Add a product"}</option>
        {items
          .filter((p) => !picked.includes(p.id))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} (₹{p.price})
            </option>
          ))}
      </select>

      {picked.length === 0 ? (
        <p className="text-xs text-gray-400">No products picked. Products are chosen by the price range.</p>
      ) : (
        <div className="space-y-2">
          {picked.map((id) => {
            const p = byId.get(id);
            return (
              <div
                key={id}
                className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-emerald-200 bg-emerald-50/60"
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800 min-w-[8rem]">
                  {p?.image ? (
                    <img src={p.image} alt="" className="w-6 h-6 rounded object-cover" />
                  ) : (
                    <ImageIcon size={14} className="text-emerald-400" />
                  )}
                  {p?.name || id}
                </span>
                <div className="flex-1 min-w-[12rem]">
                  <NavigationSelect
                    value={navs[id] || ""}
                    emptyLabel="Default (opens the product)"
                    onChange={(slug) => setNav(id, slug)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onChange(picked.filter((x) => x !== id))}
                  className="p-1 text-emerald-400 hover:text-red-500"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Fills a category card (title, image, categoryId) from the ICS Pro category list
function CategoryFill({ onPick }) {
  const { items, loading } = useReference(loadCategories, "categories");

  return (
    <div className="mb-4">
      <label className="block text-xs font-medium text-gray-600 mb-1.5">Fill from a category</label>
      <select
        className={FIELD_CLASS}
        value=""
        disabled={loading}
        onChange={(e) => {
          const cat = items.find((c) => c.id === e.target.value);
          if (cat) onPick(cat);
        }}
      >
        <option value="">
          {loading ? "Loading categories..." : items.length === 0 ? "No categories found" : "Select category"}
        </option>
        {items.map((c) => (
          <option key={c.id} value={c.id}>
            {c.parent ? `${c.parent} › ${c.name}` : c.name}
          </option>
        ))}
      </select>
      {!loading && items.length === 0 && (
        <p className="mt-1.5 text-xs text-red-500">
          The category list is empty. Check the server log for "Ecommerce categories".
        </p>
      )}
    </div>
  );
}

// Multi-select from the category or product API: a tile grid to select
// (with Select all / Clear), then one configuration card per selected item.
// The app reads the live name, image and price for each picked id.
// Image priority: the item's own image, then the section's common image, then the API image.
// Every configuration card has its own Navigation dropdown.
function SourceListEditor({ schema, data, onChange }) {
  const isCategory = schema.source === "category";
  const idKey = isCategory ? "categoryId" : "productId";
  const { items: all, loading } = useReference(isCategory ? loadCategories : loadProducts, schema.source);
  const [search, setSearch] = useState("");

  const selected = Array.isArray(data.items) ? data.items : [];
  const byId = new Map(all.map((x) => [x.id, x]));
  const isPicked = (id) => selected.some((s) => String(s[idKey]) === String(id));
  const subLabel = (x) => (isCategory ? x.parent : `₹${x.price}`);

  const q = search.trim().toLowerCase();
  const filtered = all.filter(
    (x) => !q || x.name.toLowerCase().includes(q) || (x.parent || "").toLowerCase().includes(q),
  );

  const toggle = (id) =>
    onChange({
      items: isPicked(id)
        ? selected.filter((s) => String(s[idKey]) !== String(id))
        : [...selected, { [idKey]: id }],
    });

  // Adds every item currently shown (respects the search box)
  const selectAll = () => {
    const missing = filtered.filter((x) => !isPicked(x.id)).map((x) => ({ [idKey]: x.id }));
    onChange({ items: [...selected, ...missing] });
  };

  const clearAll = () => onChange({ items: [] });

  const patchItem = (id, patch) =>
    onChange({ items: selected.map((s) => (String(s[idKey]) === String(id) ? { ...s, ...patch } : s)) });

  const move = (i, dir) => {
    const to = i + dir;
    if (to < 0 || to >= selected.length) return;
    const next = [...selected];
    [next[i], next[to]] = [next[to], next[i]];
    onChange({ items: next });
  };

  const noun = isCategory ? "categories" : "products";
  const imageField = (schema.itemFields || []).find((f) => f.type === "image");
  const otherFields = (schema.itemFields || []).filter((f) => f.type !== "image");

  return (
    <div className="space-y-4">
      {schema.sectionFields?.length > 0 && (
        <FieldGroup
          fields={schema.sectionFields}
          values={data}
          onChange={(key, val) => onChange({ [key]: val })}
        />
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
          Select {noun} ({selected.length} picked)
        </h3>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={selectAll}
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            Select all{q ? " shown" : ""}
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-medium text-red-500 hover:text-red-600"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          className="w-full text-xs border rounded-lg pl-9 pr-3 py-2"
          placeholder={`Search ${noun}...`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-2 border rounded-xl bg-gray-50">
        {loading ? (
          <div className="col-span-full py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" /> Loading {noun}...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-4 text-center text-xs text-gray-400">No {noun} found</div>
        ) : (
          filtered.map((x) => {
            const active = isPicked(x.id);
            return (
              <button
                key={x.id}
                type="button"
                onClick={() => toggle(x.id)}
                className={`p-2 rounded-lg border text-center transition-all ${
                  active
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : "bg-white border-gray-200 hover:border-blue-300"
                }`}
              >
                <div className="text-[10px] font-bold truncate text-gray-800">{x.name}</div>
                {subLabel(x) && (
                  <div className="text-[8px] text-gray-400 uppercase mt-0.5 truncate">{subLabel(x)}</div>
                )}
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
          <h3 className="text-xs font-bold text-gray-700 uppercase">{schema.cardLabel} configurations</h3>
          {selected.map((sel, i) => {
            const id = sel[idKey];
            const ref = byId.get(String(id));
            return (
              <div
                key={id}
                className="p-4 border rounded-2xl bg-white shadow-sm relative border-l-4 border-l-blue-500"
              >
                <div className="flex items-start justify-between mb-3 gap-2">
                  <p className="text-xs font-semibold text-gray-600">
                    {ref ? ref.name : loading ? "Loading..." : `${id} (no longer in the list)`}{" "}
                    {ref && subLabel(ref) && (
                      <span className="text-[9px] uppercase text-gray-400">({subLabel(ref)})</span>
                    )}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      className="p-0.5 text-gray-300 hover:text-gray-600 disabled:opacity-30"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === selected.length - 1}
                      className="p-0.5 text-gray-300 hover:text-gray-600 disabled:opacity-30"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(id)}
                      className="p-0.5 text-gray-300 hover:text-red-500"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {imageField && (
                    <div className="md:col-span-1">
                      <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                        {imageField.label}
                      </label>
                      <ImageUploadField
                        value={sel.image || ""}
                        onChange={(v) => patchItem(id, { image: v })}
                      />
                      <p className="text-[10px] text-gray-400 mt-1.5">
                        Optional. Empty uses the common image, then the {isCategory ? "category" : "product"} image.
                      </p>
                    </div>
                  )}
                  <div
                    className={`${imageField ? "md:col-span-2" : "md:col-span-3"} grid grid-cols-1 sm:grid-cols-2 gap-3`}
                  >
                    {otherFields.map((f) => (
                      <div key={f.key}>
                        <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">
                          {f.label}
                        </label>
                        <Field field={f} value={sel[f.key]} onChange={(v) => patchItem(id, { [f.key]: v })} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Stores an array of category ids in the order picked (used by the search screen).
function CategoryPickerField({ value, onChange }) {
  const { items, loading } = useReference(loadCategories, "categories");
  const picked = Array.isArray(value) ? value.map(String) : [];
  const byId = new Map(items.map((c) => [String(c.id), c]));

  const move = (i, dir) => {
    const to = i + dir;
    if (to < 0 || to >= picked.length) return;
    const next = [...picked];
    [next[i], next[to]] = [next[to], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <select
        className={FIELD_CLASS}
        value=""
        disabled={loading}
        onChange={(e) => e.target.value && onChange([...picked, e.target.value])}
      >
        <option value="">{loading ? "Loading categories..." : "Add a category"}</option>
        {items
          .filter((c) => !picked.includes(String(c.id)))
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.parent ? `${c.parent} › ${c.name}` : c.name}
            </option>
          ))}
      </select>

      {picked.length === 0 ? (
        <p className="text-xs text-gray-400">None picked. The first categories are used automatically.</p>
      ) : (
        <div className="space-y-1.5">
          {picked.map((id, i) => {
            const c = byId.get(id);
            return (
              <div
                key={id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60"
              >
                <span className="flex-1 text-xs text-emerald-800 truncate">
                  {c ? (c.parent ? `${c.parent} › ${c.name}` : c.name) : `${id} (no longer in the list)`}
                </span>
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  className="p-0.5 text-emerald-400 hover:text-emerald-700 disabled:opacity-30"
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === picked.length - 1}
                  className="p-0.5 text-emerald-400 hover:text-emerald-700 disabled:opacity-30"
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(picked.filter((x) => x !== id))}
                  className="p-0.5 text-emerald-400 hover:text-red-500"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// A list of small cards, each with the fields in field.itemFields (used for custom banners).
function ObjectListField({ field, value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const label = field.cardLabel || "Item";

  const blank = () => Object.fromEntries(field.itemFields.map((f) => [f.key, ""]));
  const patch = (i, key, val) => onChange(list.map((it, idx) => (idx === i ? { ...it, [key]: val } : it)));
  const move = (i, dir) => {
    const to = i + dir;
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    [next[i], next[to]] = [next[to], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {list.length === 0 && (
        <p className="text-xs text-gray-400 italic">No {label.toLowerCase()}s yet. Use Add to create one.</p>
      )}
      {list.map((item, i) => (
        <div key={i} className="rounded-xl border border-gray-200 p-4 bg-gray-50/60">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-gray-500">
              {label} {i + 1}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                className="p-1 rounded-md text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === list.length - 1}
                className="p-1 rounded-md text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                onClick={() => onChange(list.filter((_, idx) => idx !== i))}
                className="p-1 rounded-md text-red-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          <FieldGroup fields={field.itemFields} values={item} onChange={(key, val) => patch(i, key, val)} />
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...list, blank()])}
        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
      >
        <Plus size={14} /> Add {label.toLowerCase()}
      </button>
    </div>
  );
}

// extra / onExtraChange: only used by productPicker, for the per product navigation map
function Field({ field, value, onChange, extra, onExtraChange }) {
  switch (field.type) {
    case "image":
      return <ImageUploadField value={value} onChange={onChange} />;
    case "color":
      return <ColorField value={value} onChange={onChange} />;
    case "navigation":
      return <NavigationSelect value={value} onChange={onChange} emptyLabel={field.emptyLabel} />;
    case "productPicker":
      return (
        <ProductPickerField
          value={value}
          onChange={onChange}
          extra={extra}
          onExtraChange={onExtraChange}
        />
      );
    case "bgPicker":
      return <BgPickerField value={value} onChange={onChange} />;
    case "categoryPicker":
      return <CategoryPickerField value={value} onChange={onChange} />;
    case "objectList":
      return <ObjectListField field={field} value={value} onChange={onChange} />;
    case "select": {
      const opts = field.options || [];
      return (
        <select
          className={FIELD_CLASS}
          value={value || opts[0]?.value || ""}
          onChange={(e) => onChange(e.target.value)}
        >
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }
    case "number":
      return (
        <input
          type="number"
          className={FIELD_CLASS}
          value={value ?? ""}
          placeholder={field.label}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "stringList": {
      const list = Array.isArray(value) ? value : [];
      return (
        <div className="space-y-2">
          {list.map((item, i) => (
            <div key={i} className="flex gap-2">
              <input
                type="text"
                className={FIELD_CLASS}
                value={item}
                placeholder={`Button ${i + 1}`}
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
            <Plus size={14} /> Add button
          </button>
        </div>
      );
    }
    default:
      return (
        <input
          type="text"
          className={FIELD_CLASS}
          value={value || ""}
          placeholder={field.label}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

function FieldGroup({ fields, values, onChange }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {fields.filter((f) => !f.showWhen || f.showWhen(values || {})).map((f) => (
        <div key={f.key} className={FULL_WIDTH.includes(f.type) ? "sm:col-span-2" : ""}>
          <label className="block text-xs font-medium text-gray-600 mb-1.5">{f.label}</label>
          <Field
            field={f}
            value={values?.[f.key]}
            onChange={(v) => onChange(f.key, v)}
            extra={f.extraKey ? values?.[f.extraKey] : undefined}
            onExtraChange={f.extraKey ? (v) => onChange(f.extraKey, v) : undefined}
          />
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   EDIT MODAL
========================================================= */

const TEXT_FIELDS = [
  { key: "title", label: "Section title", placeholder: "e.g. Shop by category" },
  { key: "subtitle", label: "Section subtitle", placeholder: "e.g. 999 Pure Gold" },
  { key: "description", label: "Section description", placeholder: "Short description" },
];

function EditModal({ section, onClose, onSave, saving }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(section)));
  const schema = SECTION_SCHEMA[draft.sectionType];
  const listKey = schema.listKey;
  const cards = schema.dataType === "list" ? draft.data[listKey] || [] : [];

  const setData = (patch) => setDraft((d) => ({ ...d, data: { ...d.data, ...patch } }));
  const setCards = (next) => setData({ [listKey]: next });

  const updateCard = (cid, key, val) =>
    setCards(cards.map((c) => (c._cid === cid ? { ...c, [key]: val } : c)));

  const patchCard = (cid, patch) =>
    setCards(cards.map((c) => (c._cid === cid ? { ...c, ...patch } : c)));

  const moveCard = (index, dir) => {
    const to = index + dir;
    if (to < 0 || to >= cards.length) return;
    const next = [...cards];
    [next[index], next[to]] = [next[to], next[index]];
    setCards(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white rounded-t-2xl">
          <div>
            <h2 className="text-base font-semibold text-gray-900">
              {section.id ? "Edit section" : "New section"}
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">{schema.label}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {schema.uses.length > 0 && (
            <div className="grid grid-cols-1 gap-4">
              {TEXT_FIELDS.filter((t) => schema.uses.includes(t.key)).map((t) => (
                <div key={t.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t.label}</label>
                  {t.key === "description" ? (
                    <textarea
                      value={draft[t.key] || ""}
                      onChange={(e) => setDraft((d) => ({ ...d, [t.key]: e.target.value }))}
                      placeholder={t.placeholder}
                      className="w-full min-h-[80px] p-3 rounded-xl border border-gray-300 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-y"
                    />
                  ) : (
                    <input
                      type="text"
                      value={draft[t.key] || ""}
                      onChange={(e) => setDraft((d) => ({ ...d, [t.key]: e.target.value }))}
                      placeholder={t.placeholder}
                      className="w-full h-11 px-3 rounded-xl border border-gray-300 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {schema.uses.length > 0 && <div className="border-t border-gray-100" />}

          {schema.dataType === "single" && (
            <FieldGroup
              fields={schema.fields}
              values={draft.data}
              onChange={(key, val) => setData({ [key]: val })}
            />
          )}

          {schema.dataType === "sourceList" && (
            <SourceListEditor schema={schema} data={draft.data} onChange={setData} />
          )}

          {schema.dataType === "list" && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {schema.cardLabel}s ({cards.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setCards([...cards, blankCard(schema)])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <Plus size={14} /> Add {schema.cardLabel.toLowerCase()}
                </button>
              </div>

              {cards.length === 0 && (
                <p className="text-sm text-gray-400 italic">
                  No {schema.cardLabel.toLowerCase()}s yet. Use Add to create the first one.
                </p>
              )}

              <div className="space-y-3">
                {cards.map((card, i) => (
                  <div key={card._cid} className="rounded-xl border border-gray-200 p-4 bg-gray-50/60">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-gray-500">
                        {schema.cardLabel} {i + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveCard(i, -1)}
                          disabled={i === 0}
                          className="p-1 rounded-md text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCard(i, 1)}
                          disabled={i === cards.length - 1}
                          className="p-1 rounded-md text-gray-400 hover:bg-white hover:text-gray-700 disabled:opacity-30"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCards(cards.filter((c) => c._cid !== card._cid))}
                          className="p-1 rounded-md text-red-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {schema.picker === "category" && (
                      <CategoryFill
                        onPick={(cat) =>
                          patchCard(card._cid, {
                            title: cat.name,
                            image: cat.image || card.image || "",
                            categoryId: cat.id,
                          })
                        }
                      />
                    )}
                    <FieldGroup
                      fields={schema.fields}
                      values={card}
                      onChange={(key, val) => updateCard(card._cid, key, val)}
                    />
                  </div>
                ))}
              </div>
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
            {saving ? "Saving..." : "Save section"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   AVAILABLE SECTIONS PANEL
========================================================= */

function AvailableSections({ sections, onAdd }) {
  const addedTypes = new Set(sections.map((s) => s.sectionType));
  const available = Object.entries(SECTION_SCHEMA).filter(
    ([type, schema]) => schema.multi || !addedTypes.has(type),
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-900">Available sections</h2>
        <p className="text-xs text-gray-400 mt-1">Sections you can add to the ecommerce home</p>
      </div>
      <div className="p-3 w-80">
        {available.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">All sections have been added</p>
        ) : (
          <div className="space-y-2">
            {available.map(([type, schema]) => (
              <button
                key={type}
                type="button"
                onClick={() => onAdd(type)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-emerald-50 hover:border-emerald-200 transition-colors text-left group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-800">{schema.label}</span>
                    {schema.multi && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-500">
                        repeatable
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5 truncate">{schema.description}</p>
                </div>
                <Plus size={16} className="shrink-0 text-gray-400 group-hover:text-emerald-600" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   PAGE
========================================================= */

export default function EcommerceBuilder() {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingDraft, setEditingDraft] = useState(null);
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);

  const loadSections = useCallback(async () => {
    try {
      setLoading(true);
      const result = await apiPost(ENDPOINTS.list, { page: 1, limit: 100 });
      setSections(
        (result.data || [])
          .filter((row) => SECTION_SCHEMA[row.sectionType])
          .map(rowToDraft)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSections();
  }, [loadSections]);

  const handleDragEnd = async () => {
    const from = dragItem.current;
    const to = dragOverItem.current;
    dragItem.current = null;
    dragOverItem.current = null;
    if (from === null || to === null || from === to) return;

    const list = [...sections];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setSections(list.map((s, i) => ({ ...s, sortOrder: i })));

    try {
      await apiPost(ENDPOINTS.reorder, { ids: list.map((s) => s.id) });
      toast.success("Section order updated");
    } catch (err) {
      toast.error(err.message);
      loadSections();
    }
  };

  const toggleStatus = async (section) => {
    const confirmed = await confirmToggle({
      title: "Change section status?",
      text: `Are you sure you want to change the status? ${
        section.status === "1" ? "It will be unpublished." : "It will be published."
      }`,
      confirmText: "Change status",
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
      title: "Delete section?",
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
    setEditingDraft({
      id: null,
      sectionKey: schema.multi ? `${type}_${Date.now()}` : type,
      sectionType: type,
      title: "",
      subtitle: "",
      description: "",
      status: "1",
      sortOrder: sections.length,
      data: defaultData(type),
    });
  };

  const saveSection = async (draft) => {
    const schema = SECTION_SCHEMA[draft.sectionType];

    if (schema.dataType === "list") {
      const items = draft.data[schema.listKey] || [];
      if (items.length === 0) {
        toast.error(`Add at least one ${schema.cardLabel.toLowerCase()}`);
        return;
      }
      if (draft.sectionType === "shop_by_price" && items.some((i) => !String(i.label || "").trim())) {
        toast.error("Every price tab needs a label");
        return;
      }
    }

    if (schema.dataType === "sourceList" && (draft.data.items || []).length === 0) {
      toast.error(`Select at least one ${schema.cardLabel.toLowerCase()}`);
      return;
    }

    try {
      setSaving(true);
      const endpoint = draft.id ? ENDPOINTS.update : ENDPOINTS.create;
      const result = await apiPost(endpoint, draftToPayload(draft));
      toast.success(result.message);
      setEditingDraft(null);
      await loadSections();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const countFor = (section) => {
    const schema = SECTION_SCHEMA[section.sectionType];
    if (schema.dataType !== "list" && schema.dataType !== "sourceList") return null;
    const n = (section.data?.[schema.dataType === "list" ? schema.listKey : "items"] || []).length;
    return `${n} ${schema.cardLabel.toLowerCase()}${n === 1 ? "" : "s"}`;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col">
      <div className="px-5 py-4 border-b border-gray-100 bg-white rounded-t-2xl">
        <h1 className="text-3xl font-bold text-teal-700">Ecommerce Builder</h1>
        <p className="text-xs text-gray-400 mt-1">Add sections to the ecommerce home</p>
      </div>

      <div className="p-2 grid md:flex justify-between gap-10">
        <div>
          <AvailableSections sections={sections} onAdd={openNewSection} />
        </div>

        <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100 w-full">
          {loading ? (
            <div className="py-16 text-center text-gray-500">Loading...</div>
          ) : sections.length === 0 ? (
            <div className="py-16 text-center text-gray-500">
              No sections yet. Pick one from the list to add it.
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {sections.map((section, idx) => {
                const schema = SECTION_SCHEMA[section.sectionType];
                const published = section.status === "1";
                const count = countFor(section);

                return (
                  <div
                    key={section.id}
                    draggable
                    onDragStart={() => (dragItem.current = idx)}
                    onDragEnter={() => (dragOverItem.current = idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center gap-3 rounded-xl border border-gray-100 px-4 py-3.5 transition-colors ${
                      published ? "bg-gray-50/70" : "bg-gray-50/30 opacity-70"
                    }`}
                  >
                    <button className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 cursor-grab active:cursor-grabbing">
                      <GripVertical size={15} />
                    </button>

                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span className="font-semibold text-sm text-gray-800 whitespace-nowrap truncate">
                        {section.title || schema.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-600 whitespace-nowrap">
                        {schema.label}
                      </span>
                      {count && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-600 whitespace-nowrap">
                          {count}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border ${
                          published
                            ? "border-gray-300 text-gray-700 hover:bg-white"
                            : "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                        }`}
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
        />
      )}
    </div>
  );
}