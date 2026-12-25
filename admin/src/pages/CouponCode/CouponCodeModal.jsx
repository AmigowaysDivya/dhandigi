import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useCallback, useEffect, useState, useRef } from "react";
import {
  X,
  Search,
  UserCheck,
  ChevronDown,
  ChevronRight,
  Package,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { GetbaseUrl_Url } from "../../api/Urls";
import ToggleSwitch from "../../components/ui/ToggleSwitch";

const COUPON_TYPES = [
  { value: "chit_scheme", label: "Chit Scheme" },
  { value: "free_shipping", label: "Free Shipping" },
  { value: "coupon_for_category", label: "Coupon for Category" },
  { value: "coupon_for_product", label: "Coupon for Product" },
];

const TYPES_WITH_MAX = ["coupon_for_category", "coupon_for_product"];
const TYPES_WITH_CUSTOMERS = ["coupon_for_category", "coupon_for_product"];
const TYPES_WITH_DURATION = ["chit_scheme"];
const TYPES_WITH_DISCOUNT = [
  "chit_scheme",
  "coupon_for_category",
  "coupon_for_product",
];
const TYPES_WITH_DATES = [
  "free_shipping",
  "coupon_for_category",
  "coupon_for_product",
];

const defaultForm = {
  couponLabel: "",
  couponType: "chit_scheme",
  maxNoOfCoupons: "",
  durationValue: "",
  durationType: "months",
  fromDate: "",
  toDate: "",
  discountType: "0",
  priceValue: "",
  description: "",
  status: "0",
  customerScope: "all",
};

// ── Category Multi-Select Component ───────────────────────────────────────────
function CategoryMultiSelect({ selectedCategories, onChange }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expandedGroups, setExpanded] = useState({});
  const [search, setSearch] = useState("");
  // ✅ FIX: dropdown open/close state + outside-click ref
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const fetchCategories = async () => {
      setLoading(true);
      try {
        const res = await fetch("http://localhost:5088/app-category-group", {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });
        const result = await res.json();
        if (result.text === "Success") {
          setCategories(result.data?.category || []);
          const expanded = {};
          (result.data?.category || []).forEach((cat) => {
            expanded[cat.id] = true;
          });
          setExpanded(expanded);
        }
      } catch {
        toast.error("Failed to load categories.");
      } finally {
        setLoading(false);
      }
    };
    fetchCategories();
  }, []);

  const toggleGroup = (id) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  const isSelected = (id) => selectedCategories.some((c) => c.id === id);

  const toggleCategory = (cat, isSubcat = false, parentName = "") => {
    if (isSelected(cat.id)) {
      onChange(selectedCategories.filter((c) => c.id !== cat.id));
    } else {
      onChange([
        ...selectedCategories,
        { ...cat, parentName: isSubcat ? parentName : null },
      ]);
    }
  };

  const toggleSelectAll = (group) => {
    const allSubIds = group.subcatitems.map((s) => s.id);
    const allSelected = allSubIds.every((id) =>
      selectedCategories.some((c) => c.id === id),
    );
    if (allSelected) {
      onChange(selectedCategories.filter((c) => !allSubIds.includes(c.id)));
    } else {
      const newItems = group.subcatitems
        .filter((s) => !selectedCategories.some((c) => c.id === s.id))
        .map((s) => ({ ...s, parentName: group.name }));
      onChange([...selectedCategories, ...newItems]);
    }
  };

  const filtered = categories.filter((group) => {
    const q = search.toLowerCase();
    return (
      group.name.toLowerCase().includes(q) ||
      (group.subcatitems || []).some((s) => s.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-3" ref={wrapperRef}>
      {/* Selected pills */}
      {selectedCategories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedCategories.map((cat) => (
            <span
              key={cat.id}
              className="flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800 dark:bg-green-900/50 dark:text-green-200"
            >
              <Tag size={11} />
              {cat.parentName ? `${cat.parentName} › ` : ""}
              {cat.name}
              <button
                type="button"
                onClick={() =>
                  onChange(selectedCategories.filter((c) => c.id !== cat.id))
                }
                className="ml-1 text-green-600 hover:text-red-500 transition"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* ✅ Trigger button — click to open/close dropdown */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between rounded-xl border bg-white px-4 py-2.5 text-sm text-gray-500 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
      >
        <span
          className={
            selectedCategories.length > 0 ? "text-gray-700 font-medium" : ""
          }
        >
          {selectedCategories.length > 0
            ? `${selectedCategories.length} subcategor${selectedCategories.length === 1 ? "y" : "ies"} selected`
            : "Search & select categories..."}
        </span>
        <ChevronDown
          size={14}
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* ✅ Dropdown panel — only visible when open */}
      {open && (
        <div className="space-y-2 rounded-xl border bg-white p-2 shadow-lg dark:border-slate-600 dark:bg-slate-800">
          {/* Search */}
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
              className="w-full rounded-xl border bg-white pl-9 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Category tree */}
          <div className="max-h-64 overflow-y-auto rounded-xl border bg-white dark:border-slate-600 dark:bg-slate-900">
            {loading && (
              <div className="flex items-center justify-center py-8 text-sm text-gray-400">
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-green-500 border-t-transparent" />
                Loading categories...
              </div>
            )}
            {!loading && filtered.length === 0 && (
              <div className="py-6 text-center text-sm text-gray-400">
                No categories found.
              </div>
            )}
            {!loading &&
              filtered.map((group) => {
                const subcats = (group.subcatitems || []).filter(
                  (s) =>
                    !search ||
                    s.name.toLowerCase().includes(search.toLowerCase()) ||
                    group.name.toLowerCase().includes(search.toLowerCase()),
                );
                const allSubSelected =
                  subcats.length > 0 && subcats.every((s) => isSelected(s.id));
                const someSubSelected = subcats.some((s) => isSelected(s.id));

                return (
                  <div
                    key={group.id}
                    className="border-b border-gray-100 last:border-0 dark:border-slate-700"
                  >
                    {/* Group header */}
                    <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        className="text-gray-400 hover:text-gray-600 transition"
                      >
                        {expandedGroups[group.id] ? (
                          <ChevronDown size={14} />
                        ) : (
                          <ChevronRight size={14} />
                        )}
                      </button>
                      <label className="flex flex-1 items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allSubSelected}
                          ref={(el) => {
                            if (el)
                              el.indeterminate =
                                !allSubSelected && someSubSelected;
                          }}
                          onChange={() => toggleSelectAll(group)}
                          className="accent-green-600 h-3.5 w-3.5"
                        />
                        <span className="text-sm font-semibold text-gray-700 dark:text-slate-200">
                          {group.name}
                        </span>
                        <span className="text-xs text-gray-400">
                          ({subcats.length})
                        </span>
                      </label>
                    </div>

                    {/* Subcategories */}
                    {expandedGroups[group.id] &&
                      subcats.map((sub) => (
                        <label
                          key={sub.id}
                          className={`flex items-center gap-2 pl-9 pr-3 py-2 cursor-pointer hover:bg-gray-50 transition
                        ${isSelected(sub.id) ? "bg-green-50 dark:bg-green-900/30" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected(sub.id)}
                            onChange={() =>
                              toggleCategory(sub, true, group.name)
                            }
                            className="accent-green-600 h-3.5 w-3.5"
                          />
                          <span className="text-sm text-gray-600 dark:text-slate-300">
                            {sub.name}
                          </span>
                          {isSelected(sub.id) && (
                            <span className="ml-auto text-xs font-semibold text-green-600">
                              ✓
                            </span>
                          )}
                        </label>
                      ))}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      <p className="text-xs text-gray-400">
        {selectedCategories.length > 0
          ? `${selectedCategories.length} subcategor${selectedCategories.length === 1 ? "y" : "ies"} selected`
          : "Select one or more subcategories."}
      </p>
    </div>
  );
}

// ── Product Multi-Select Component ────────────────────────────────────────────
function ProductMultiSelect({ selectedProducts, onChange }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [fetched, setFetched] = useState(false);
  // ✅ FIX: dropdown open/close state + outside-click ref
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          "https://dhanbill.dhandigigold.com/api/?url=app-products",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: "1", lang: "en" }),
          },
        );
        const result = await res.json();
        if (result.text === "Success") {
          setProducts(result.data?.product_data || []);
        }
      } catch {
        toast.error("Failed to load products.");
      } finally {
        setLoading(false);
        setFetched(true);
      }
    };
    fetchProducts();
  }, []);

  const isSelected = (id) => selectedProducts.some((p) => p.product_id === id);

  const toggleProduct = (product) => {
    if (isSelected(product.product_id)) {
      onChange(
        selectedProducts.filter((p) => p.product_id !== product.product_id),
      );
    } else {
      onChange([...selectedProducts, product]);
    }
  };

  const filtered = products.filter((p) =>
    p.product_name?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-3" ref={wrapperRef}>
      {/* Selected pills */}
      {selectedProducts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedProducts.map((p) => (
            <span
              key={p.product_id}
              className="flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800 dark:bg-green-900/50 dark:text-green-200"
            >
              <Package size={11} />
              {p.product_name}
              <button
                type="button"
                onClick={() =>
                  onChange(
                    selectedProducts.filter(
                      (x) => x.product_id !== p.product_id,
                    ),
                  )
                }
                className="ml-1 text-green-600 hover:text-red-500 transition"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* ✅ Trigger button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between rounded-xl border bg-white px-4 py-2.5 text-sm text-gray-500 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
      >
        <span
          className={
            selectedProducts.length > 0 ? "text-gray-700 font-medium" : ""
          }
        >
          {selectedProducts.length > 0
            ? `${selectedProducts.length} product${selectedProducts.length === 1 ? "" : "s"} selected`
            : "Search & select products..."}
        </span>
        <ChevronDown
          size={14}
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* ✅ Dropdown panel */}
      {open && (
        <div className="space-y-2 rounded-xl border bg-white p-2 shadow-lg dark:border-slate-600 dark:bg-slate-800">
          {/* Search */}
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name..."
              className="w-full rounded-xl border bg-white pl-9 pr-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Product list */}
          <div className="max-h-64 overflow-y-auto rounded-xl border bg-white dark:border-slate-600 dark:bg-slate-900">
            {loading && (
              <div className="flex items-center justify-center py-8 text-sm text-gray-400">
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-green-500 border-t-transparent" />
                Loading products...
              </div>
            )}
            {!loading && fetched && filtered.length === 0 && (
              <div className="py-6 text-center text-sm text-gray-400">
                No products found.
              </div>
            )}
            {!loading &&
              filtered.map((product) => {
                const selected = isSelected(product.product_id);
                return (
                  <label
                    key={product.product_id}
                    className={`flex items-center gap-3 px-4 py-3 border-b last:border-0 cursor-pointer transition hover:bg-gray-50
                    ${selected ? "bg-green-50" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleProduct(product)}
                      className="accent-green-600 h-3.5 w-3.5 shrink-0"
                    />
                    <div className="flex flex-1 items-center justify-between min-w-0">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-gray-800 dark:text-slate-100">
                          {product.product_name}
                        </div>
                        {product.sale_price && (
                          <div className="text-xs text-gray-400">
                            ₹{product.sale_price}
                          </div>
                        )}
                      </div>
                      {selected && (
                        <span className="ml-2 shrink-0 text-xs font-semibold text-green-600">
                          ✓ Selected
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
          </div>
        </div>
      )}

      <p className="text-xs text-gray-400">
        {selectedProducts.length > 0
          ? `${selectedProducts.length} product${selectedProducts.length === 1 ? "" : "s"} selected`
          : "Select one or more products."}
      </p>
    </div>
  );
}

// ── Main Modal ─────────────────────────────────────────────────────────────────
export default function CouponCodeModal({
  open,
  onClose,
  isEdit,
  data,
  onSuccess,
}) {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(defaultForm);
  const [submitLoading, setSubmitLoading] = useState(false);

  // User search state
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [userLoading, setUserLoading] = useState(false);
  const searchTimeout = useRef(null);
  // ✅ FIX: outside-click ref for user search dropdown
  const userSearchRef = useRef(null);

  // Category & Product selections
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);

  const requiresMax = TYPES_WITH_MAX.includes(formData.couponType);
  const requiresCustomers = TYPES_WITH_CUSTOMERS.includes(formData.couponType);
  const requiresDuration = TYPES_WITH_DURATION.includes(formData.couponType);
  const requiresDiscount = TYPES_WITH_DISCOUNT.includes(formData.couponType);
  const requiresDates = TYPES_WITH_DATES.includes(formData.couponType);

  const isForCategory = formData.couponType === "coupon_for_category";
  const isForProduct = formData.couponType === "coupon_for_product";

  // ✅ FIX: Close user search results on outside click
  useEffect(() => {
    const handler = (e) => {
      if (userSearchRef.current && !userSearchRef.current.contains(e.target)) {
        setUserResults([]);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Load edit data ────────────────────────────────────────
  useEffect(() => {
    if (!open) return;
    if (data) {
      setFormData({
        couponLabel: data.couponLabel || "",
        couponType: data.couponType || "chit_scheme",
        maxNoOfCoupons: data.maxNoOfCoupons ?? "",
        durationValue: data.durationValue ?? "",
        durationType: data.durationType || "months",
        fromDate: data.fromDate || "",
        toDate: data.toDate || "",
        discountType: String(data.discountType ?? "0"),
        priceValue: data.priceValue ?? "",
        description: data.description || "",
        status: String(data.status ?? "0"),
        customerScope: data.customerScope || "all",
      });
      const assigned = (data.couponUsers || [])
        .map((cu) => cu.user)
        .filter(Boolean);
      setSelectedUsers(assigned);
      setSelectedCategories(
        (data.couponCategories || []).map((c) => ({
          id: c.categoryId,
          name: c.categoryId,
        })),
      );
      setSelectedProducts(
        (data.couponProducts || []).map((p) => ({
          product_id: p.productId,
          product_name: p.productId,
        })),
      );
    } else {
      setFormData({ ...defaultForm });
      setSelectedUsers([]);
      setSelectedCategories([]);
      setSelectedProducts([]);
    }
    setUserSearch("");
    setUserResults([]);
  }, [data, open]);

  // ── User search (debounced) ───────────────────────────────
  const searchUsers = async (q) => {
    if (!q.trim()) {
      setUserResults([]);
      return;
    }
    setUserLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(GetbaseUrl_Url("coupon-code/users/search"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ search: q, limit: 20 }),
      });
      const result = await res.json();
      if (result.success) setUserResults(result.data || []);
    } catch {
      /* silent */
    } finally {
      setUserLoading(false);
    }
  };

  const handleUserSearchChange = (e) => {
    const val = e.target.value;
    setUserSearch(val);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => searchUsers(val), 400);
  };

  const toggleUser = (user) => {
    setSelectedUsers((prev) =>
      prev.find((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, user],
    );
  };
  const removeUser = (userId) =>
    setSelectedUsers((prev) => prev.filter((u) => u.id !== userId));
  const handleNumberWheel = (e) => {
    e.currentTarget.blur();
  };
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // ── Submit ────────────────────────────────────────────────
  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Session expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return;
      }

      if (!formData.couponLabel.trim())
        return toast.error("Coupon label is required.");
      if (!formData.couponType) return toast.error("Coupon type is required.");
      if (!formData.description) return toast.error("Description is required.");

      if (requiresMax) {
        const max = Number(formData.maxNoOfCoupons);
        if (!Number.isInteger(max) || max <= 0)
          return toast.error(
            "Maximum number of coupons must be a valid positive number.",
          );
      }

      if (requiresDuration) {
        const dv = Number(formData.durationValue);
        if (!Number.isInteger(dv) || dv <= 0)
          return toast.error("Duration value must be a valid positive number.");
        if (!["months", "years"].includes(formData.durationType))
          return toast.error("Duration type must be months or years.");
      }

      if (requiresDates) {
        if (!formData.fromDate) return toast.error("From date is required.");
        if (!formData.toDate) return toast.error("To date is required.");
        if (new Date(formData.fromDate) > new Date(formData.toDate))
          return toast.error("From date cannot be after to date.");
      }

      if (requiresDiscount) {
        const discountType = Number(formData.discountType);
        const priceValue = Number(formData.priceValue);
        if (![0, 1].includes(discountType))
          return toast.error("Invalid discount type.");
        if (!Number.isFinite(priceValue) || priceValue < 0)
          return toast.error("Price value must be valid.");
        if (discountType === 1 && priceValue > 100)
          return toast.error("Percentage cannot exceed 100.");
      }

      if (isForCategory && selectedCategories.length === 0)
        return toast.error("Please select at least one category.");

      if (isForProduct && selectedProducts.length === 0)
        return toast.error("Please select at least one product.");

      const status = Number(formData.status);

      if (
        requiresCustomers &&
        formData.customerScope === "particular" &&
        selectedUsers.length === 0
      )
        return toast.error("Please select at least one customer.");

      const payload = {
        ...(isEdit && data?.id ? { id: data.id } : {}),
        couponLabel: formData.couponLabel.trim(),
        couponType: formData.couponType,
        maxNoOfCoupons: requiresMax ? Number(formData.maxNoOfCoupons) : null,
        durationValue: requiresDuration ? Number(formData.durationValue) : null,
        durationType: requiresDuration ? formData.durationType : null,
        fromDate: requiresDates ? formData.fromDate : null,
        toDate: requiresDates ? formData.toDate : null,
        discountType: requiresDiscount ? Number(formData.discountType) : null,
        priceValue: requiresDiscount ? Number(formData.priceValue) : null,
        description: formData.description.trim() || null,
        status,
        customerScope: requiresCustomers ? formData.customerScope : null,
        userIds:
          requiresCustomers && formData.customerScope === "particular"
            ? selectedUsers.map((u) => u.id)
            : [],
        categoryIds: isForCategory ? selectedCategories.map((c) => c.id) : [],
        productIds: isForProduct
          ? selectedProducts.map((p) => p.product_id)
          : [],
      };

      setSubmitLoading(true);
      try {
        const res = await fetch(GetbaseUrl_Url("coupon-code"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.message || "Failed to save.");
        if (result.success) {
          toast.success(
            result.message ||
              (isEdit ? "Updated successfully." : "Created successfully."),
          );
          onSuccess();
          onClose();
        } else {
          toast.error(result.message || "Failed to save coupon.");
        }
      } catch (err) {
        toast.error(err.message || "Something went wrong.");
      } finally {
        setSubmitLoading(false);
      }
    },
    [
      formData,
      isEdit,
      data,
      navigate,
      onSuccess,
      onClose,
      requiresMax,
      requiresCustomers,
      requiresDuration,
      requiresDates,
      requiresDiscount,
      selectedUsers,
      selectedCategories,
      selectedProducts,
      isForCategory,
      isForProduct,
    ],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white text-gray-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="space-y-6 p-8">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 pb-6 dark:border-slate-700">
            <h3 className="text-2xl font-bold text-gray-900 dark:text-white">
              {isEdit ? "Edit Coupon" : "Add Coupon"}
            </h3>
            <button
              type="button"
              onClick={onClose}
              disabled={submitLoading}
              className="rounded-xl p-2 transition hover:bg-gray-100 dark:hover:bg-slate-800"
            >
              <X size={24} className="text-gray-500 dark:text-slate-400" />
            </button>
          </div>

          <div className="space-y-5">
            {/* Coupon Label */}
            <div>
              <label className="mb-2 block text-sm font-medium">
                Coupon Label <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="couponLabel"
                value={formData.couponLabel}
                onChange={handleChange}
                placeholder="e.g. 500-voucher, chit-offer-2026"
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <p className="mt-1.5 text-xs text-gray-400">
                Enter a descriptive label for this coupon.
              </p>
            </div>

            {/* Coupon Type */}
            <div>
              <label className="mb-2 block text-sm font-medium">
                Coupon Type <span className="text-red-500">*</span>
              </label>
              <select
                name="couponType"
                value={formData.couponType}
                onChange={handleChange}
                className="w-full rounded-xl border bg-white px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              >
                {COUPON_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Max No. of Coupons */}
            {requiresMax && (
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Maximum No. of Coupons <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  name="maxNoOfCoupons"
                  value={formData.maxNoOfCoupons}
                  onChange={handleChange}
                  placeholder="Enter maximum number"
                  onWheel={handleNumberWheel}
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            )}

            {/* Duration — chit_scheme only */}
            {requiresDuration && (
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Duration <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min="1"
                    name="durationValue"
                    value={formData.durationValue}
                    onChange={handleChange}
                    placeholder="e.g. 3"
                    onWheel={handleNumberWheel}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <select
                    name="durationType"
                    value={formData.durationType}
                    onChange={handleChange}
                    className="w-40 rounded-xl border bg-white px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="months">Months</option>
                    <option value="years">Years</option>
                  </select>
                </div>
                <p className="mt-1.5 text-xs text-gray-400">
                  Offer applies from completion of chit scheme for this
                  duration.
                </p>
              </div>
            )}

            {/* From / To Date */}
            {requiresDates && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    From Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="fromDate"
                    value={formData.fromDate}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    To Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="toDate"
                    value={formData.toDate}
                    onChange={handleChange}
                    className="w-full rounded-xl border px-4 py-3 outline-none transition focus:ring-2 focus:ring-green-500"
                  />
                </div>
              </div>
            )}

            {/* ── Category Multi-Select ── */}
            {isForCategory && (
              <div className="space-y-3 rounded-xl border border-purple-100 bg-purple-50 p-5 dark:border-purple-900/60 dark:bg-purple-950/30">
                <div className="flex items-center gap-2">
                  <Tag size={15} className="text-purple-600" />
                  <span className="text-sm font-semibold text-gray-700">
                    Select Categories <span className="text-red-500">*</span>
                  </span>
                </div>
                <CategoryMultiSelect
                  selectedCategories={selectedCategories}
                  onChange={setSelectedCategories}
                />
              </div>
            )}

            {/* ── Product Multi-Select ── */}
            {isForProduct && (
              <div className="space-y-3 rounded-xl border border-orange-100 bg-orange-50 p-5 dark:border-orange-900/60 dark:bg-orange-950/30">
                <div className="flex items-center gap-2">
                  <Package size={15} className="text-orange-600" />
                  <span className="text-sm font-semibold text-gray-700">
                    Select Products <span className="text-red-500">*</span>
                  </span>
                </div>
                <ProductMultiSelect
                  selectedProducts={selectedProducts}
                  onChange={setSelectedProducts}
                />
              </div>
            )}

            {/* Discount Configuration */}
            {requiresDiscount && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-5 dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-4 text-sm font-semibold text-gray-700">
                  Discount Configuration
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      Discount Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="discountType"
                      value={formData.discountType}
                      onChange={handleChange}
                      className="w-full rounded-xl border bg-white px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="0">Flat</option>
                      <option value="1">Percentage</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      {formData.discountType === "1"
                        ? "Discount %"
                        : "Amount (₹)"}
                      <span className="text-red-500"> *</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      name="priceValue"
                      value={formData.priceValue}
                      onChange={handleChange}
                      onWheel={handleNumberWheel}
                      placeholder={
                        formData.discountType === "1" ? "e.g. 10" : "e.g. 500"
                      }
                      className="w-full rounded-xl border bg-white px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Customer Scope */}
            {requiresCustomers && (
              <div className="space-y-4 rounded-xl border border-blue-100 bg-blue-50 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
                <div className="text-sm font-semibold text-gray-700">
                  Customer Assignment
                </div>

                <div className="flex gap-4">
                  {["all", "particular"].map((scope) => (
                    <label
                      key={scope}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="customerScope"
                        value={scope}
                        checked={formData.customerScope === scope}
                        onChange={handleChange}
                        className="accent-green-600"
                      />
                      <span className="text-sm font-medium capitalize">
                        {scope === "all"
                          ? "All Customers"
                          : "Particular Customers"}
                      </span>
                    </label>
                  ))}
                </div>

                {formData.customerScope === "particular" && (
                  // ✅ FIX: ref attached here so outside clicks close the results
                  <div className="space-y-3" ref={userSearchRef}>
                    {selectedUsers.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {selectedUsers.map((u) => (
                          <span
                            key={u.id}
                            className="flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm text-green-800 font-medium"
                          >
                            <UserCheck size={13} />
                            {u.fullName}{" "}
                            <span className="text-green-600 text-xs">
                              ({u.customerId})
                            </span>
                            <button
                              type="button"
                              onClick={() => removeUser(u.id)}
                              className="ml-1 text-green-600 hover:text-red-500 transition"
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="relative">
                      <Search
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={handleUserSearchChange}
                        placeholder="Search by name, customer ID, or phone..."
                        className="w-full rounded-xl border bg-white pl-9 pr-4 py-3 text-sm text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </div>

                    {(userLoading || userResults.length > 0) && (
                      <div className="max-h-52 overflow-y-auto rounded-xl border bg-white shadow-md">
                        {userLoading && (
                          <div className="px-4 py-3 text-sm text-gray-400">
                            Searching...
                          </div>
                        )}
                        {!userLoading &&
                          userResults.map((u) => {
                            const isSelectedUser = !!selectedUsers.find(
                              (s) => s.id === u.id,
                            );
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => toggleUser(u)}
                                className={`w-full flex items-center justify-between px-4 py-3 text-sm transition hover:bg-gray-50 border-b last:border-0
                                ${isSelectedUser ? "bg-green-50" : ""}`}
                              >
                                <div className="text-left">
                                  <div className="font-medium text-gray-800">
                                    {u.fullName}
                                  </div>
                                  <div className="text-xs text-gray-400">
                                    {u.customerId} · {formatPhoneNumber(u)}
                                  </div>
                                </div>
                                {isSelectedUser && (
                                  <span className="text-xs text-green-600 font-semibold">
                                    Selected
                                  </span>
                                )}
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            <div>
              <label className="mb-2 block text-sm font-medium">
                Description
              </label>
              <textarea
                rows={3}
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Enter coupon description (optional)"
                className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:ring-2 focus:ring-green-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Status */}
            <div>
              <label className="mb-2 block text-sm font-medium">Status</label>
              <ToggleSwitch
                label=""
                leftLabel="Unpublish"
                rightLabel="Publish"
                checked={Number(formData.status) === 0}
                onChange={(checked) =>
                  setFormData((prev) => ({
                    ...prev,
                    status: checked ? "0" : "1",
                  }))
                }
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-gray-200 pt-6 dark:border-slate-700">
            <button
              type="button"
              onClick={onClose}
              disabled={submitLoading}
              className="rounded-xl border border-gray-300 px-8 py-3 font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitLoading}
              className="flex items-center gap-2 rounded-xl bg-green-700 px-8 py-3 font-medium text-white shadow-sm transition hover:bg-green-800 disabled:bg-green-400"
            >
              {submitLoading ? (
                <>
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Saving...
                </>
              ) : isEdit ? (
                "Update"
              ) : (
                "Save"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
