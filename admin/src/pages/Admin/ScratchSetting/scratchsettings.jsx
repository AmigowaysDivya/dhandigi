import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ==========================================
// CONSTANTS
// ==========================================

const SCRATCH_TYPES = [
  { value: "OFFERS", label: "Offers" },
  { value: "WELCOME", label: "Welcome" },   // new
  { value: "GIFT", label: "Gift" },
  { value: "SPIN", label: "Spin" },
  { value: "PURCHASE_ORDER", label: "Purchase Order" },
  { value: "SAVE_GOLD", label: "Save Gold" },
  { value: "SAVE_SILVER", label: "Save Silver" },
  { value: "CHIT", label: "Chit" },
  { value: "CONTEST", label: "Contest" },
];

// Types that carry a transaction amount, so percentage makes sense
const PERCENT_ALLOWED = ["PURCHASE_ORDER", "SAVE_GOLD", "SAVE_SILVER", "CHIT"];
const METAL_TYPES = ["SAVE_GOLD", "SAVE_SILVER"];

const typeLabel = (v) => SCRATCH_TYPES.find((t) => t.value === v)?.label || v;

const emptyForm = {
  name: "",
  description: "",
  scratchType: "OFFERS",
  amountType: "FLAT",
  amount: "",
  maxAmountCap: "",
  checkoutMethod: "IMMEDIATE",
  minAmount: "",
  purityId: "",
  expiryDays: "7",
  startDate: "",
  endDate: "",
  maxClaims: "",
  status: "active",
};

const inputCls =
  "w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10";

// ==========================================
// HELPERS
// ==========================================

const pad = (n) => String(n).padStart(2, "0");

// ISO string -> value for <input type="datetime-local">
function toInputDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const formatDate = (iso) =>
  formatSystemDate(iso, "-");

function rewardText(c) {
  if (c.checkoutMethod === "BETTER_LUCK") return "No reward";
  if (c.amountType === "PERCENTAGE") {
    return `${c.amount}%${c.maxAmountCap ? ` (max ₹${c.maxAmountCap})` : ""}`;
  }
  return `₹${c.amount}`;
}

function checkoutText(c) {
  if (c.checkoutMethod === "IMMEDIATE") return "Immediate";
  if (c.checkoutMethod === "BETTER_LUCK") return "Better luck next time";
  return `After min ₹${c.minAmount}`;
}

// POST helper. Pass FormData for uploads (the browser sets the multipart header itself)
async function api(path, body, navigate) {
  const token = localStorage.getItem("token");

  if (!token) {
    toast("Token has expired");
    navigate("/login");
    return null;
  }

  const isForm = body instanceof FormData;

  const response = await fetch(GetbaseUrl_Url(path), {
    method: "POST",
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      Authorization: `Bearer ${token}`,
    },
    body: isForm ? body : JSON.stringify(body || {}),
  });

  return response.json();
}

// ==========================================
// CREATE / EDIT MODAL
// ==========================================

function ScratchCardModal({ card, onClose, onSaved }) {
  const navigate = useNavigate();
  const isEdit = !!card;

  const [form, setForm] = useState(() =>
    card
      ? {
          name: card.name || "",
          description: card.description || "",
          scratchType: card.scratchType,
          amountType: card.amountType,
          amount: card.checkoutMethod === "BETTER_LUCK" ? "" : String(card.amount ?? ""),
          maxAmountCap: card.maxAmountCap != null ? String(card.maxAmountCap) : "",
          checkoutMethod: card.checkoutMethod,
          minAmount: card.minAmount != null ? String(card.minAmount) : "",
          purityId: card.purityId != null ? String(card.purityId) : "",
          expiryDays: String(card.expiryDays ?? "7"),
          startDate: toInputDate(card.startDate),
          endDate: toInputDate(card.endDate),
          maxClaims: card.maxClaims != null ? String(card.maxClaims) : "",
          status: card.status || "active",
        }
      : emptyForm
  );

  const [purities, setPurities] = useState([]);
  const [saving, setSaving] = useState(false);

  // image state
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(card?.imageUrl || null);
  const [removeImage, setRemoveImage] = useState(false);
// hidden image state (revealed after scratching)
const [hiddenFile, setHiddenFile] = useState(null);
const [hiddenPreview, setHiddenPreview] = useState(card?.hiddenImageUrl || null);
const [removeHidden, setRemoveHidden] = useState(false);
  const isMetal = METAL_TYPES.includes(form.scratchType);
  const isWelcome = form.scratchType === "WELCOME";
  const percentAllowed = PERCENT_ALLOWED.includes(form.scratchType);
  const isLuck = form.checkoutMethod === "BETTER_LUCK";

  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  // Load active purities whenever the type is gold or silver (not needed for better luck)
  useEffect(() => {
    if (!isMetal || isLuck) {
      setPurities([]);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const data = await api("scratch-purity-options", { scratchType: form.scratchType }, navigate);
        if (cancelled || !data) return;

        if (data.success) {
          let list = data.data || [];

          // keep the saved purity visible on edit, even if it is inactive now
          if (card?.purity && card.scratchType === form.scratchType && !list.some((p) => p.id === card.purity.id)) {
            list = [...list, { ...card.purity, purityName: `${card.purity.purityName} (inactive)` }];
          }

          setPurities(list);
        } else {
          toast.error(data.message || "Failed to load purities");
        }
      } catch (err) {
        console.error(err);
        toast.error("Failed to load purities");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.scratchType, isLuck]);

const handleTypeChange = (e) => {
  const next = e.target.value;
  setForm((prev) => ({
    ...prev,
    scratchType: next,
    purityId: "",
    amountType: PERCENT_ALLOWED.includes(next) ? prev.amountType : "FLAT",
    maxAmountCap: PERCENT_ALLOWED.includes(next) ? prev.maxAmountCap : "",
    checkoutMethod:
      next === "WELCOME" && prev.checkoutMethod === "BETTER_LUCK" ? "IMMEDIATE" : prev.checkoutMethod,
  }));
};

  const handleImagePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be 10 MB or smaller");
      return;
    }

    setImageFile(file);
    setPreview(URL.createObjectURL(file));
    setRemoveImage(false);
  };

  const handleImageRemove = () => {
    setImageFile(null);
    setPreview(null);
    setRemoveImage(true);
  };

  const validate = () => {
    if (!form.name.trim()) return "Name is required";

    // Better luck gives no reward, so there is no amount, minimum or purity to check
    if (!isLuck) {
      if (!(Number(form.amount) > 0)) return "Amount must be greater than 0";
      if (isWelcome && isLuck) return "Welcome cards cannot be Better luck next time";
      if (form.amountType === "PERCENTAGE" && Number(form.amount) > 100) return "Percentage cannot exceed 100";
      if (form.checkoutMethod === "AFTER_MIN_AMOUNT" && !(Number(form.minAmount) > 0)) {
        return "Minimum amount is required";
      }
      if (isMetal && !form.purityId) return "Please select a purity";
    }

    if (!(Number(form.expiryDays) >= 1)) return "Expiry days must be 1 or more";
    if (!form.startDate || !form.endDate) return "Start and end date are required";
    if (new Date(form.endDate) <= new Date(form.startDate)) return "End date must be after start date";
    if (form.maxClaims !== "" && !(Number(form.maxClaims) >= 1)) return "Maximum claims must be 1 or more";
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }

    try {
      setSaving(true);

      const fd = new FormData();
      if (isEdit) fd.append("id", card.id);

      fd.append("name", form.name.trim());
      fd.append("description", form.description.trim());
      fd.append("scratchType", form.scratchType);
      fd.append("amountType", isLuck ? "FLAT" : form.amountType);
      fd.append("amount", isLuck ? "0" : form.amount);
      fd.append("maxAmountCap", !isLuck && form.amountType === "PERCENTAGE" ? form.maxAmountCap : "");
      fd.append("checkoutMethod", form.checkoutMethod);
      fd.append("minAmount", form.checkoutMethod === "AFTER_MIN_AMOUNT" ? form.minAmount : "");
      fd.append("purityId", isMetal && !isLuck ? form.purityId : "");
      fd.append("expiryDays", form.expiryDays);
      fd.append("startDate", new Date(form.startDate).toISOString());
      fd.append("endDate", new Date(form.endDate).toISOString());
      fd.append("maxClaims", form.maxClaims);
      fd.append("status", form.status);

    if (imageFile) fd.append("image", imageFile);
else if (removeImage) fd.append("removeImage", "true");

if (hiddenFile) fd.append("hiddenImage", hiddenFile);
else if (removeHidden) fd.append("removeHiddenImage", "true");

      const data = await api(isEdit ? "scratch-update" : "scratch-create", fd, navigate);
      if (!data) return;

      if (data.success) {
        toast.success(isEdit ? "Scratch card updated" : "Scratch card created");
        onSaved();
      } else {
        toast.error(data.message || "Failed to save scratch card");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };
const handleHiddenPick = (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    toast.error("Please choose an image file");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast.error("Image must be 10 MB or smaller");
    return;
  }

  setHiddenFile(file);
  setHiddenPreview(URL.createObjectURL(file));
  setRemoveHidden(false);
};

const handleHiddenRemove = () => {
  setHiddenFile(null);
  setHiddenPreview(null);
  setRemoveHidden(true);
};
  const labelCls = "block text-sm font-medium text-gray-700 mb-1.5";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-green-700">
            {isEdit ? "Edit Scratch Card" : "Add Scratch Card"}
          </h2>
          <button type="button" onClick={onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          <div className="px-6 py-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* NAME */}
            <div>
              <label className={labelCls}>
                Name<span className="text-red-500 ml-1">*</span>
              </label>
              <input className={inputCls} value={form.name} onChange={setField("name")} placeholder="Diwali Scratch Card" />
            </div>

            {/* SCRATCH TYPE */}
            <div>
              <label className={labelCls}>
                Scratch Type<span className="text-red-500 ml-1">*</span>
              </label>
              <select className={inputCls} value={form.scratchType} onChange={handleTypeChange}>
                {SCRATCH_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* AMOUNT TYPE + AMOUNT (hidden for better luck, there is no reward) */}
            {!isLuck && (
              <>
                <div>
                  <label className={labelCls}>Amount Type</label>
                  <select className={inputCls} value={form.amountType} onChange={setField("amountType")}>
                    <option value="FLAT">Flat</option>
                    <option value="PERCENTAGE" disabled={!percentAllowed}>
                      Percentage{!percentAllowed ? " (not for this type)" : ""}
                    </option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>
                    {form.amountType === "PERCENTAGE" ? "Percentage" : "Amount"}
                    <span className="text-red-500 ml-1">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputCls}
                    value={form.amount}
                    onChange={setField("amount")}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder={form.amountType === "PERCENTAGE" ? "e.g. 5" : "e.g. 100"}
                  />
                </div>
              </>
            )}

            {/* CHECKOUT METHOD */}
            <div>
              <label className={labelCls}>Checkout Method</label>
              <select className={inputCls} value={form.checkoutMethod} onChange={setField("checkoutMethod")}>
                <option value="IMMEDIATE">Immediate</option>
                <option value="AFTER_MIN_AMOUNT">After minimum amount</option>
                 {!isWelcome && <option value="BETTER_LUCK">Better luck next time</option>}
              </select>
            </div>

            {isLuck && (
              <div className="md:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                The customer scratches the card and sees "Better luck next time". No reward is given.
              </div>
            )}

            {/* MIN AMOUNT */}
            {form.checkoutMethod === "AFTER_MIN_AMOUNT" && (
              <div>
                <label className={labelCls}>
                  Minimum Amount<span className="text-red-500 ml-1">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputCls}
                  value={form.minAmount}
                  onChange={setField("minAmount")}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="User must pay at least this"
                />
              </div>
            )}

            {/* PURITY (gold / silver only, and only when there is a reward) */}
            {isMetal && !isLuck && (
              <div>
                <label className={labelCls}>
                  Purity<span className="text-red-500 ml-1">*</span>
                </label>
                <select className={inputCls} value={form.purityId} onChange={setField("purityId")}>
                  <option value="">Select purity</option>
                  {purities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.purityName}
                      {p.karatLabel ? ` (${p.karatLabel})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* EXPIRY DAYS */}
            <div>
            <label className={labelCls}>
  {isWelcome ? "Expiry (days after registration)" : "Expiry Days"}
  <span className="text-red-500 ml-1">*</span>
</label>
              <input
                type="number"
                min="1"
                step="1"
                className={inputCls}
                value={form.expiryDays}
                onChange={setField("expiryDays")}
                onWheel={(e) => e.currentTarget.blur()}
              />
            <p className="text-xs text-gray-500 mt-1">
  {isWelcome
    ? "Card expires this many days after the user registers."
    : "Days a user has to scratch and use the card."}
</p>
            </div>

            {/* MAX CLAIMS */}
            <div>
              <label className={labelCls}>Maximum Claims (optional)</label>
              <input
                type="number"
                min="1"
                step="1"
                className={inputCls}
                value={form.maxClaims}
                onChange={setField("maxClaims")}
                onWheel={(e) => e.currentTarget.blur()}
                placeholder="Blank = unlimited"
              />
            </div>

            {/* DATES */}
            <div>
              <label className={labelCls}>
                Start Date<span className="text-red-500 ml-1">*</span>
              </label>
              <input type="datetime-local" className={inputCls} value={form.startDate} onChange={setField("startDate")} />
            </div>

            <div>
              <label className={labelCls}>
                End Date<span className="text-red-500 ml-1">*</span>
              </label>
              <input type="datetime-local" className={inputCls} value={form.endDate} onChange={setField("endDate")} />
            </div>

            {/* STATUS */}
            <div>
              <label className={labelCls}>Status</label>
              <select className={inputCls} value={form.status} onChange={setField("status")}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {/* IMAGE */}
            <div>
              <label className={labelCls}>Image</label>
              <div className="flex items-center gap-3">
                {preview ? (
                  <img src={preview} alt="preview" className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
                ) : (
                  <div className="h-16 w-16 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
                    None
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label className="cursor-pointer text-sm font-medium text-green-700 hover:text-green-800">
                    {preview ? "Change image" : "Choose image"}
                    <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
                  </label>
                  {preview && (
                    <button type="button" onClick={handleImageRemove} className="text-left text-xs text-red-500 hover:text-red-700">
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* HIDDEN IMAGE */}
<div>
  <label className={labelCls}>Hidden Image</label>
  <div className="flex items-center gap-3">
    {hiddenPreview ? (
      <img
        src={hiddenPreview}
        alt="hidden preview"
        className="h-16 w-16 rounded-lg border border-gray-200 object-cover"
      />
    ) : (
      <div className="h-16 w-16 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
        None
      </div>
    )}

    <div className="flex flex-col gap-1">
      <label className="cursor-pointer text-sm font-medium text-green-700 hover:text-green-800">
        {hiddenPreview ? "Change image" : "Choose image"}
        <input type="file" accept="image/*" onChange={handleHiddenPick} className="hidden" />
      </label>
      {hiddenPreview && (
        <button
          type="button"
          onClick={handleHiddenRemove}
          className="text-left text-xs text-red-500 hover:text-red-700"
        >
          Remove
        </button>
      )}
    </div>
  </div>
  <p className="text-xs text-gray-500 mt-1">Revealed under the scratch layer.</p>
</div>

            {/* DESCRIPTION */}
            <div className="md:col-span-2">
              <label className={labelCls}>Description</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={setField("description")}
                placeholder="Short text shown to the customer"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10"
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 h-10 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 h-10 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
            >
              {saving ? "Saving..." : isEdit ? "Update" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function ScratchCards() {
  const navigate = useNavigate();

  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

  // filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  // modal: null = closed, {} = create, card = edit
  const [modal, setModal] = useState(null);

  // wait 400ms after typing before searching
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  // any filter change goes back to page 1
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, typeFilter, statusFilter]);

  const getCards = useCallback(async () => {
    try {
      setLoading(true);

      const data = await api(
        "scratch-list",
        {
          search: debouncedSearch,
          scratchType: typeFilter,
          status: statusFilter,
          page,
          limit: 20,
        },
        navigate
      );

      if (!data) return;

      if (data.success) {
        setCards(data.data || []);
        setPagination(data.pagination);
      } else {
        toast.error(data.message || "Failed to load scratch cards");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load scratch cards");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, statusFilter, page, navigate]);

  useEffect(() => {
    getCards();
  }, [getCards]);

  const hasFilters = search || typeFilter || statusFilter;

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("");
    setStatusFilter("");
  };

  const handleToggleStatus = async (card) => {
    const next = card.status === "active" ? "inactive" : "active";

    try {
      const data = await api("scratch-status", { id: card.id, status: next }, navigate);
      if (!data) return;

      if (data.success) {
        toast.success(`Card is now ${next}`);
        // keep the list in sync with the status filter
        getCards();
      } else {
        toast.error(data.message || "Failed to update status");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const handleDelete = async (card) => {
    if (!window.confirm(`Delete "${card.name}"? This cannot be undone.`)) return;

    try {
      const data = await api("scratch-delete", { id: card.id }, navigate);
      if (!data) return;

      if (data.success) {
        toast.success("Scratch card deleted");
        getCards();
      } else {
        toast.error(data.message || "Failed to delete");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const handleSaved = () => {
    setModal(null);
    getCards();
  };

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-[26px] font-bold text-green-700">Scratch Cards</h1>
          <p className="mt-1 text-sm text-gray-500">Create and manage scratch card rewards.</p>
        </div>

        <button
          type="button"
          onClick={() => setModal({})}
          className="px-5 h-10 rounded-lg bg-green-700 hover:bg-green-800 text-white text-sm font-semibold shadow-sm transition-colors"
        >
          + Add Scratch Card
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* =====================================
            FILTERS
        ====================================== */}
        <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name"
            className={`${inputCls} max-w-xs`}
          />

          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${inputCls} max-w-[200px]`}>
            <option value="">All types</option>
            {SCRATCH_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} max-w-[160px]`}>
            <option value="">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          {hasFilters && (
            <button type="button" onClick={clearFilters} className="text-sm font-medium text-gray-500 hover:text-gray-800">
              Clear filters
            </button>
          )}

          <span className="ml-auto text-xs text-gray-500">
            {pagination.total} card{pagination.total === 1 ? "" : "s"}
          </span>
        </div>

        {/* =====================================
            TABLE
        ====================================== */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-6 py-3">Card</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reward</th>
                <th className="px-4 py-3">Checkout</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Claims</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading && cards.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              )}

              {!loading && cards.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-gray-500">
                    {hasFilters ? "No scratch cards match your filters." : "No scratch cards yet."}
                  </td>
                </tr>
              )}

              {cards.map((c) => (
                <tr key={c.id} className={`hover:bg-gray-50/60 ${loading ? "opacity-60" : ""}`}>
                  <td className="px-6 py-3">
                 <div className="flex items-center gap-1">
  {c.imageUrl ? (
    <img src={c.imageUrl} alt={c.name} className="h-11 w-11 rounded-lg border border-gray-200 object-cover" />
  ) : (
    <div className="h-11 w-11 rounded-lg bg-gray-100" />
  )}
  {c.hiddenImageUrl && (
    <img
      src={c.hiddenImageUrl}
      alt={`${c.name} hidden`}
      title="Hidden image"
      className="h-11 w-11 rounded-lg border border-green-200 object-cover"
    />
  )}
</div>
                  </td>

                  <td className="px-4 py-3">
                    <span className="inline-block rounded-full bg-green-50 border border-green-200 px-2.5 py-1 text-xs font-medium text-green-700">
                      {typeLabel(c.scratchType)}
                    </span>
                    {c.purity && (
                      <p className="mt-1 text-xs text-gray-500">
                        {c.purity.purityName}
                        {c.purity.karatLabel ? ` (${c.purity.karatLabel})` : ""}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-3 font-medium text-gray-800">{rewardText(c)}</td>

                  <td className="px-4 py-3 text-gray-700">{checkoutText(c)}</td>

                  <td className="px-4 py-3 text-gray-700">
                    <p>{formatDate(c.startDate)}</p>
                    <p className="text-xs text-gray-500">to {formatDate(c.endDate)}</p>
                    {c.isExpired && <p className="text-xs font-medium text-red-500">Expired</p>}
                  </td>

                  <td className="px-4 py-3 text-gray-700">
                    {c.claimsCount}
                    {c.maxClaims != null ? ` / ${c.maxClaims}` : ""}
                    {c.claimsLeft === 0 && <p className="text-xs font-medium text-red-500">Full</p>}
                  </td>

                  <td className="px-4 py-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={c.status === "active"}
                      onClick={() => handleToggleStatus(c)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
                        c.status === "active" ? "bg-green-600" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                          c.status === "active" ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </td>

                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => setModal(c)} className="text-sm font-medium text-green-700 hover:text-green-900 mr-4">
                      Edit
                    </button>
                    <button type="button" onClick={() => handleDelete(c)} className="text-sm font-medium text-red-500 hover:text-red-700">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* =====================================
            PAGINATION
        ====================================== */}
        {pagination.totalPages > 1 && (
          <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {modal && (
        <ScratchCardModal
          card={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}