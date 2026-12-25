import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { usePermissions } from "../../utils/usePermissions";

// ==========================================
// CONSTANTS
// ==========================================

const CONTEST_TYPES = [
  { value: "SCRATCH", label: "Scratch card (instant)" },
  { value: "SPIN", label: "Spin (instant)" },
  { value: "COUPON", label: "Coupon" },
];

const REWARD_TYPES = [
  { value: "IMMEDIATE", label: "Immediate (to wallet)" },
  { value: "GIFT", label: "Gift" },
];

const PAYMENT_MODES = [
  { value: "ONE_TIME", label: "One time payment" },
  { value: "MULTIPLE", label: "Multiple payments (daily)" },
];

const STATE_STYLE = {
  UPCOMING: { label: "Upcoming", cls: "bg-blue-50 border-blue-200 text-blue-700" },
  LIVE: { label: "Live", cls: "bg-green-50 border-green-200 text-green-700" },
  ENDED: { label: "Ended", cls: "bg-amber-50 border-amber-200 text-amber-700" },
  RESULT_ANNOUNCED: { label: "Result announced", cls: "bg-gray-100 border-gray-200 text-gray-700" },
};

const WINNER_STATUS = {
  PENDING: { label: "Picked", cls: "bg-amber-50 border-amber-200 text-amber-700" },
  CREDITED: { label: "Credited", cls: "bg-green-50 border-green-200 text-green-700" },
  GIFT_PENDING: { label: "Gift to hand over", cls: "bg-blue-50 border-blue-200 text-blue-700" },
  COUPON_ISSUED: { label: "Coupon given", cls: "bg-green-50 border-green-200 text-green-700" },
};

const typeLabel = (v) => CONTEST_TYPES.find((t) => t.value === v)?.label.split(" (")[0] || v;

const emptyForm = {
  title: "",
  contestType: "SCRATCH",
  paymentMode: "ONE_TIME",
  isContinuous: false,
  requiredDays: "",
  dailyMinAmount: "",
  minAmount: "",
  winnersCount: "1",
  scratchCardId: "",
  couponCodeId: "",
  rewardType: "IMMEDIATE",
  navigation: "",
  rewardAmount: "",
  giftTitle: "",
  giftContent: "",
  startDate: "",
  endDate: "",
  announcementDate: "",
  spinDate: "",
  buttonText: "Participate Now",
  isStarted: false,
  status: "unpublished",
};

const inputCls =
  "w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10";

const labelCls = "block text-sm font-medium text-gray-700 mb-1.5";

// ==========================================
// HELPERS
// ==========================================

const pad = (n) => String(n).padStart(2, "0");

function toInputDay(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const toInputSpinDay = (v) => (v ? String(v).slice(0, 10) : "");

const formatDate = (iso) => formatSystemDate(iso, "-");

const formatSpinDay = (v) =>
  formatSystemDate(new Date(String(v).slice(0, 10) + "T00:00:00"), "-");

const isEmptyHtml = (html) =>
  !String(html || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

const money = (n) => `₹${Number(n || 0).toLocaleString("en-US")}`;

function rewardText(c) {
  if (c.contestType === "COUPON") return "Coupon";
  if (c.rewardType === "IMMEDIATE") return `${money(c.rewardAmount)} to wallet`;
  return c.giftTitle || "Gift";
}

function eligibilityText(c) {
  if (c.paymentMode === "MULTIPLE") {
    const min = Number(c.dailyMinAmount) > 0 ? ` of ${money(c.dailyMinAmount)}` : "";
    return c.isContinuous
      ? `Pay every day${min}, ${c.requiredDays} days`
      : `Pay on ${c.requiredDays} days${min}`;
  }
  return `Payment of ${money(c.minAmount)} or more`;
}

function imageProblem(file) {
  if (!file.type.startsWith("image/")) return "Please choose an image file";
  if (file.size > 10 * 1024 * 1024) return "Image must be 10 MB or smaller";
  return null;
}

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
// RICH TEXT
// ==========================================

const TOOLS = [
  { cmd: "bold", label: "B", cls: "font-bold" },
  { cmd: "italic", label: "I", cls: "italic" },
  { cmd: "underline", label: "U", cls: "underline" },
  { cmd: "insertUnorderedList", label: "Bullets", cls: "" },
  { cmd: "insertOrderedList", label: "Numbers", cls: "" },
];

function RichText({ value, onChange, placeholder, minHeight = 110 }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = value || "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => {
    const html = ref.current?.innerHTML || "";
    onChange(isEmptyHtml(html) ? "" : html);
  };

  const run = (cmd) => {
    ref.current?.focus();
    document.execCommand(cmd, false, null);
    emit();
  };

  return (
    <div className="rounded-lg border border-gray-300 bg-white focus-within:border-green-600 focus-within:ring-2 focus-within:ring-green-600/10">
      <div className="flex flex-wrap gap-1 border-b border-gray-200 bg-gray-50 px-2 py-1.5 rounded-t-lg">
        {TOOLS.map((t) => (
          <button
            key={t.cmd}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(t.cmd)}
            className={`h-7 min-w-[28px] rounded px-2 text-xs text-gray-700 hover:bg-gray-200 ${t.cls}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        data-placeholder={placeholder}
        style={{ minHeight }}
        className="px-3 py-2 text-sm text-gray-700 outline-none empty:before:text-gray-400 empty:before:content-[attr(data-placeholder)] [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5"
      />
    </div>
  );
}

// ==========================================
// SMALL PIECES
// ==========================================

function Badge({ cls, children }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-medium ${cls}`}>{children}</span>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
        checked ? "bg-green-600" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

// ==========================================
// CREATE / EDIT MODAL
// ==========================================

function ContestModal({ contest, onClose, onSaved }) {
  const navigate = useNavigate();
  const isEdit = !!contest;

  const [form, setForm] = useState(() =>
    contest
      ? {
          title: contest.title || "",
          contestType: contest.contestType,
          paymentMode: contest.paymentMode || "ONE_TIME",
          isContinuous: !!contest.isContinuous,
          requiredDays: contest.requiredDays != null ? String(contest.requiredDays) : "",
          dailyMinAmount: contest.dailyMinAmount != null ? String(contest.dailyMinAmount) : "",
          minAmount: contest.minAmount != null ? String(contest.minAmount) : "",
          winnersCount: String(contest.winnersCount ?? "1"),
          scratchCardId: contest.scratchCardId != null ? String(contest.scratchCardId) : "",
          couponCodeId: contest.couponCodeId != null ? String(contest.couponCodeId) : "",
          rewardType: contest.rewardType === "GIFT" ? "GIFT" : "IMMEDIATE",
          rewardAmount: contest.rewardAmount != null ? String(contest.rewardAmount) : "",
          giftTitle: contest.giftTitle || "",
          giftContent: contest.giftContent || "",
          navigation: contest.navigation || "",
          startDate: toInputDay(contest.startDate),
          endDate: toInputDay(contest.endDate),
          announcementDate: toInputDay(contest.announcementDate),
          spinDate: toInputSpinDay(contest.spinDate),
          buttonText: contest.buttonText || "",
          isStarted: !!contest.isStarted,
          status: contest.status || "unpublished",
        }
      : emptyForm
  );

  const [cards, setCards] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [navOptions, setNavOptions] = useState([]);
  const [saving, setSaving] = useState(false);

  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(contest?.giftImageUrl || null);
  const [removeImage, setRemoveImage] = useState(false);

  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState(contest?.bannerImageUrl || null);
  const [removeBanner, setRemoveBanner] = useState(false);

  const isScratch = form.contestType === "SCRATCH";
  const isSpin = form.contestType === "SPIN";
  const isCoupon = form.contestType === "COUPON";
  const isMulti = form.paymentMode === "MULTIPLE";
  const isMoney = !isCoupon && form.rewardType === "IMMEDIATE";
  const isGift = !isCoupon && form.rewardType === "GIFT";
const totalDays =
  form.startDate && form.endDate && form.endDate >= form.startDate
    ? Math.round((Date.parse(form.endDate) - Date.parse(form.startDate)) / 86400000) + 1
    : 0;
  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  const setValue = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  // Active scratch cards for a SCRATCH contest
  useEffect(() => {
    if (!isScratch) {
      setCards([]);
      return;
    }
    let cancelled = false;

    (async () => {
      try {
        const data = await api("scratch-list", { status: "active", scratchType: "CONTEST", limit: 100 }, navigate);
        if (cancelled || !data) return;

        if (data.success) {
          let list = data.data || [];
          if (contest?.scratchCardId && !list.some((c) => c.id === contest.scratchCardId)) {
            list = [...list, { id: contest.scratchCardId, name: `Scratch card #${contest.scratchCardId} (inactive)` }];
          }
          setCards(list);
        } else {
          toast.error(data.message || "Failed to load scratch cards");
        }
      } catch (err) {
        console.error(err);
        toast.error("Failed to load scratch cards");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScratch]);

  // Coupons for a COUPON contest (change the endpoint to your admin coupon list)
  useEffect(() => {
    if (!isCoupon) return;
    let cancelled = false;

    (async () => {
      try {
        const data = await api("coupon-list", { limit: 200 }, navigate);
        if (cancelled || !data) return;
        if (data.success) setCoupons(data.data || []);
        else toast.error(data.message || "Failed to load coupons");
      } catch (err) {
        console.error(err);
        toast.error("Failed to load coupons");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCoupon]);

  useEffect(() => {
    (async () => {
      try {
        const data = await api("list-all-navigation", {}, navigate);
        if (data?.success) setNavOptions(data.data || []);
      } catch (err) {
        console.error(err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTypeChange = (e) => {
    const next = e.target.value;
    setForm((prev) => ({ ...prev, contestType: next, scratchCardId: "", couponCodeId: "" }));
  };

  const handleImagePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return toast.error(problem);
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
    setRemoveImage(false);
  };

  const handleImageRemove = () => {
    setImageFile(null);
    setPreview(null);
    setRemoveImage(true);
  };

  const handleBannerPick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return toast.error(problem);
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
    setRemoveBanner(false);
  };

  const handleBannerRemove = () => {
    setBannerFile(null);
    setBannerPreview(null);
    setRemoveBanner(true);
  };

   const validate = () => {
    if (!form.title.trim()) return "Title is required";
    if (!form.buttonText.trim()) return "Button text is required";

    if (!isMulti && !(Number(form.minAmount) > 0)) return "Minimum payment amount must be greater than 0";
    if (isMulti && form.isContinuous && !(Number(form.dailyMinAmount) > 0)) {
      return "Daily minimum amount is required for a continuous contest";
    }

    if (!Number.isInteger(Number(form.winnersCount)) || Number(form.winnersCount) < 1) {
      return "Number of winners must be a whole number of 1 or more";
    }

    if (isScratch && !form.scratchCardId) return "Please select a scratch card";
    if (isCoupon && !form.couponCodeId) return "Please select a coupon";

    if (isMoney && !(Number(form.rewardAmount) > 0)) return "Reward amount must be greater than 0";
    if (isGift) {
      if (!form.giftTitle.trim()) return "Gift title is required";
      if (!preview) return "Gift image is required";
      if (isEmptyHtml(form.giftContent)) return "Gift description is required";
    }

    if (!form.startDate || !form.endDate) return "Start and end date are required";
    if (form.endDate < form.startDate) return "End date cannot be before start date";
    if (!form.announcementDate) return "Winner announcement date is required";
    if (form.announcementDate < form.endDate) return "Announcement date cannot be before the end date";

    if (isMulti && totalDays < 2) return "Start and end date must cover at least 2 days";

if (isMulti && !form.isContinuous) {
  const n = Number(form.requiredDays);
  if (!Number.isInteger(n) || n < 2 || n > totalDays) {
    return `Number of days to pay must be between 2 and ${totalDays}`;
  }
}

    if (isSpin) {
      if (!form.spinDate) return "Spin date is required";
      if (form.spinDate < form.startDate) return "Spin date cannot be before the start date";
      if (form.spinDate > form.announcementDate) return "Spin date cannot be after the announcement date";
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const problem = validate();
    if (problem) return toast.error(problem);

    try {
      setSaving(true);

      const fd = new FormData();
      if (isEdit) fd.append("id", contest.id);

      fd.append("title", form.title.trim());
      fd.append("buttonText", form.buttonText.trim());
      fd.append("navigation", form.navigation.trim());
      fd.append("contestType", form.contestType);

      fd.append("paymentMode", form.paymentMode);
      fd.append("isContinuous", String(isMulti && form.isContinuous));
fd.append("requiredDays", isMulti && !form.isContinuous ? form.requiredDays : "");
      fd.append("dailyMinAmount", isMulti ? form.dailyMinAmount : "");
      fd.append("minAmount", isMulti ? "" : form.minAmount);

      fd.append("winnersCount", form.winnersCount);
      fd.append("scratchCardId", isScratch ? form.scratchCardId : "");
      fd.append("couponCodeId", isCoupon ? form.couponCodeId : "");

      fd.append("rewardType", isCoupon ? "COUPON" : form.rewardType);
      fd.append("rewardAmount", isMoney ? form.rewardAmount : "");
      fd.append("giftTitle", isGift ? form.giftTitle.trim() : "");
      fd.append("giftContent", isGift ? form.giftContent : "");

      fd.append("isStarted", String(form.isStarted));
      fd.append("startDate", form.startDate);
      fd.append("endDate", form.endDate);
      fd.append("announcementDate", form.announcementDate);
      fd.append("spinDate", isSpin ? form.spinDate : "");
      fd.append("status", form.status);

      if (isGift && imageFile) fd.append("giftImage", imageFile);
      else if (!isGift || removeImage) fd.append("removeGiftImage", "true");

      if (bannerFile) fd.append("bannerImage", bannerFile);
      else if (removeBanner) fd.append("removeBannerImage", "true");

      const data = await api(isEdit ? "contest-update" : "contest-create", fd, navigate);
      if (!data) return;

      if (data.success) {
        toast.success(isEdit ? "Contest updated" : "Contest created");
        onSaved();
      } else {
        toast.error(data.message || "Failed to save contest");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const req = <span className="text-red-500 ml-1">*</span>;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-bold text-green-700">{isEdit ? "Edit Contest" : "Add Contest"}</h2>
          <button type="button" onClick={onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          <div className="px-6 py-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* TITLE */}
            <div className="md:col-span-2">
              <label className={labelCls}>Title{req}</label>
              <input className={inputCls} value={form.title} onChange={setField("title")} placeholder="Save 10 days and win a Christmas surprise" />
            </div>

            {/* BANNER IMAGE */}
            <div className="md:col-span-2">
              <label className={labelCls}>Banner Image</label>
              <div className="flex items-center gap-3">
                {bannerPreview ? (
                  <img src={bannerPreview} alt="banner" className="h-20 w-40 rounded-lg border border-gray-200 object-cover" />
                ) : (
                  <div className="h-20 w-40 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
                    None
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <label className="cursor-pointer text-sm font-medium text-green-700 hover:text-green-800">
                    {bannerPreview ? "Change banner" : "Choose banner"}
                    <input type="file" accept="image/*" onChange={handleBannerPick} className="hidden" />
                  </label>
                  {bannerPreview && (
                    <button type="button" onClick={handleBannerRemove} className="text-left text-xs text-red-500 hover:text-red-700">
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Optional. Shown on the app banner. If left empty, the gift image is used (when the reward is a gift).
              </p>
            </div>

            {/* TYPE */}
            <div>
              <label className={labelCls}>Contest Type{req}</label>
              <select className={inputCls} value={form.contestType} onChange={handleTypeChange}>
                {CONTEST_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {isScratch && (
              <div>
                <label className={labelCls}>Scratch Card{req}</label>
                <select className={inputCls} value={form.scratchCardId} onChange={setField("scratchCardId")}>
                  <option value="">Select scratch card</option>
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Only scratch cards of type Contest are listed. A qualifying user gets this card.
                </p>
              </div>
            )}

            {isCoupon && (
              <div>
                <label className={labelCls}>Coupon{req}</label>
                <select className={inputCls} value={form.couponCodeId} onChange={setField("couponCodeId")}>
                  <option value="">Select coupon</option>
                  {coupons.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.couponLabel}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Given to the user when they qualify. Set the coupon's customers to "selected" so only winners can use it.
                </p>
              </div>
            )}

            {/* PAYMENT MODE */}
            <div>
              <label className={labelCls}>Payment{req}</label>
              <select className={inputCls} value={form.paymentMode} onChange={setField("paymentMode")}>
                {PAYMENT_MODES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                {isMulti
                  ? "The user pays on several days between the start and end date."
                  : "A single payment of the minimum amount qualifies."}
              </p>
            </div>

            {isMulti ? (
              <>
                <div>
                  <label className={labelCls}>Continuous payment</label>
                  <div className="flex items-center gap-3 h-10">
                    <Switch
                      checked={form.isContinuous}
                      label="Continuous"
                      onChange={() => setForm((p) => ({ ...p, isContinuous: !p.isContinuous }))}
                    />
                    <span className="text-sm text-gray-600">{form.isContinuous ? "Yes" : "No"}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {form.isContinuous
                      ? "Every day from start to end date must be paid. One missed day fails the user."
                      : "Missed days are allowed while the days needed can still be reached."}
                  </p>
                </div>

                <div>
                  <label className={labelCls}>Daily Minimum Amount{form.isContinuous && req}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputCls}
                    value={form.dailyMinAmount}
                    onChange={setField("dailyMinAmount")}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="0 = any payment counts"
                  />
                </div>

               {!form.isContinuous && (
  <div>
    <label className={labelCls}>Number of Days to Pay{req}</label>
    <input
      type="number"
      min="2"
      max={totalDays || undefined}
      step="1"
      className={inputCls}
      value={form.requiredDays}
      onChange={setField("requiredDays")}
      onWheel={(e) => e.currentTarget.blur()}
      disabled={!totalDays}
      placeholder={totalDays ? `Choose from 2 to ${totalDays}` : "Select start and end date first"}
    />
    <p className="text-xs text-gray-500 mt-1">
      {totalDays
        ? `Total ${totalDays} days. Choose how many days the user must pay within these days.`
        : "Total days are calculated from the start and end date."}
    </p>
  </div>
)}
              </>
            ) : (
              <div>
                <label className={labelCls}>Minimum Payment Amount (AED){req}</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className={inputCls}
                  value={form.minAmount}
                  onChange={setField("minAmount")}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="e.g. 500"
                />
                <p className="text-xs text-gray-500 mt-1">A payment of at least this amount qualifies for the reward.</p>
              </div>
            )}

            {/* WINNERS */}
            <div>
              <label className={labelCls}>Number of Winners{req}</label>
              <input
                type="number"
                min="1"
                step="1"
                className={inputCls}
                value={form.winnersCount}
                onChange={setField("winnersCount")}
                onWheel={(e) => e.currentTarget.blur()}
              />
              <p className="text-xs text-gray-500 mt-1">Prizes stop once this many users have won.</p>
            </div>

            {/* REWARD (not for coupon contests) */}
            {!isCoupon && (
              <>
                <div>
                  <label className={labelCls}>Reward{req}</label>
                  <select className={inputCls} value={form.rewardType} onChange={setField("rewardType")}>
                    {REWARD_TYPES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    {form.rewardType === "IMMEDIATE" && "The amount is added to the winner's wallet right away."}
                    {form.rewardType === "GIFT" && "The winner gets the gift below. You hand it over."}
                  </p>
                </div>

                {isMoney ? (
                  <div>
                    <label className={labelCls}>Wallet Amount (AED){req}</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      className={inputCls}
                      value={form.rewardAmount}
                      onChange={setField("rewardAmount")}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="e.g. 100"
                    />
                  </div>
                ) : (
                  <div className="hidden md:block" />
                )}
              </>
            )}

            {/* GIFT */}
            {isGift && (
              <>
                <div className="md:col-span-2">
                  <label className={labelCls}>Gift Title{req}</label>
                  <input className={inputCls} value={form.giftTitle} onChange={setField("giftTitle")} placeholder="e.g. 1 gram gold coin" />
                </div>

                <div className="md:col-span-2">
                  <label className={labelCls}>Gift Image{req}</label>
                  <div className="flex items-center gap-3">
                    {preview ? (
                      <img src={preview} alt="gift" className="h-20 w-20 rounded-lg border border-gray-200 object-cover" />
                    ) : (
                      <div className="h-20 w-20 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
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

                <div className="md:col-span-2">
                  <label className={labelCls}>Gift Description{req}</label>
                  <RichText value={form.giftContent} onChange={setValue("giftContent")} placeholder="Describe the gift the winner receives" />
                </div>
              </>
            )}

            {/* DATES */}
            <div>
              <label className={labelCls}>Start Date{req}</label>
              <input type="date" className={inputCls} value={form.startDate} onChange={setField("startDate")} />
            </div>

            <div>
              <label className={labelCls}>End Date{req}</label>
              <input type="date" className={inputCls} value={form.endDate} onChange={setField("endDate")} />
              <p className="text-xs text-gray-500 mt-1">The contest runs through the end of this day.</p>
            </div>

            <div>
              <label className={labelCls}>Winner Announcement Date{req}</label>
              <input type="date" className={inputCls} value={form.announcementDate} onChange={setField("announcementDate")} />
            </div>

            {isSpin && (
              <div>
                <label className={labelCls}>Spin Date{req}</label>
                <input
                  type="date"
                  className={inputCls}
                  value={form.spinDate}
                  min={form.startDate || undefined}
                  max={form.announcementDate || undefined}
                  onChange={setField("spinDate")}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Members who qualified can spin only on this day. The spins come from the wheel's "Spins per member".
                </p>
              </div>
            )}

            <div>
              <label className={labelCls}>Button Text{req}</label>
              <input className={inputCls} value={form.buttonText} onChange={setField("buttonText")} placeholder="Participate Now" />
            </div>

            <div>
              <label className={labelCls}>Navigation (Banner Link)</label>
              <select className={inputCls} value={form.navigation} onChange={setField("navigation")}>
                <option value="">None</option>
                {navOptions.map((n) => (
                  <option key={n.id} value={n.slug}>
                    {n.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">Optional. Screen the app opens when the user taps the banner.</p>
            </div>

            {/* STARTED + STATUS */}
            <div>
              <label className={labelCls}>Started</label>
              <div className="flex items-center gap-3 h-10">
                <Switch
                  checked={form.isStarted}
                  label="Started"
                  onChange={() => setForm((prev) => ({ ...prev, isStarted: !prev.isStarted }))}
                />
                <span className="text-sm text-gray-600">{form.isStarted ? "Yes" : "No"}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">Payments are counted only while this is on and the dates match.</p>
            </div>

            <div>
              <label className={labelCls}>Status</label>
              <select className={inputCls} value={form.status} onChange={setField("status")}>
                <option value="published">Published</option>
                <option value="unpublished">Unpublished</option>
              </select>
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

const customerLink = (id) => `/customers/view/${id}`;

function CustomerCell({ row }) {
  return (
    <div>
      <Link to={customerLink(row.userId)} className="font-medium text-green-700 hover:text-green-900 hover:underline">
        {row.userName || `User #${row.userId}`}
      </Link>
      <p className="text-xs text-gray-500">{row.customerId || `ID ${row.userId}`}</p>
    </div>
  );
}

// ==========================================
// ENTRIES, WINNERS AND ANNOUNCE
// ==========================================

function ResultsModal({ contest, onClose, onChanged }) {
  const navigate = useNavigate();

  const [tab, setTab] = useState("winners");
  const [winners, setWinners] = useState([]);
  const [entries, setEntries] = useState([]);
  const [entryPage, setEntryPage] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [announced, setAnnounced] = useState(!!contest.winnerAnnounced);

  const now = new Date();
  const ended = now > new Date(contest.endDate);
  const dateArrived = now >= new Date(contest.announcementDate);
  const canAnnounce = ended && dateArrived;

  const loadWinners = useCallback(async () => {
    const data = await api("contest-winners", { id: contest.id }, navigate);
    if (data?.success) setWinners(data.data || []);
    else if (data) toast.error(data.message || "Failed to load winners");
  }, [contest.id, navigate]);

  const loadEntries = useCallback(
    async (page = 1) => {
      const data = await api("contest-entries", { id: contest.id, page, limit: 20 }, navigate);
      if (data?.success) {
        setEntries(data.data || []);
        setEntryPage(data.pagination);
      } else if (data) {
        toast.error(data.message || "Failed to load entries");
      }
    },
    [contest.id, navigate]
  );

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        await Promise.all([loadWinners(), loadEntries(1)]);
      } catch (err) {
        console.error(err);
        toast.error("Failed to load contest results");
      } finally {
        setLoading(false);
      }
    })();
  }, [loadWinners, loadEntries]);

  const handleAnnounce = async () => {
    if (!window.confirm("Announce the winners? This cannot be undone.")) return;

    try {
      setBusy(true);
      const data = await api("contest-announce", { id: contest.id }, navigate);
      if (!data) return;

      if (data.success) {
        toast.success("Winners announced");
        setAnnounced(true);
        await loadWinners();
        onChanged();
      } else {
        toast.error(data.message || "Failed to announce winners");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const tabCls = (key) =>
    `px-4 h-9 text-sm font-medium border-b-2 transition-colors ${
      tab === key ? "border-green-700 text-green-700" : "border-transparent text-gray-500 hover:text-gray-800"
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-green-700">{contest.title}</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {typeLabel(contest.contestType)} · {contest.winnersIssued} of {contest.winnersCount} winners · {rewardText(contest)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700">
            ×
          </button>
        </div>

        <div className="px-6 py-3 border-b border-gray-100 flex flex-wrap items-center gap-3">
          {announced ? (
            <Badge cls="bg-gray-100 border-gray-200 text-gray-700">Result announced</Badge>
          ) : !canAnnounce ? (
            <span className="text-sm text-gray-500">
              Winners can be announced after {formatDate(ended ? contest.announcementDate : contest.endDate)}.
            </span>
          ) : (
            <button
              type="button"
              onClick={handleAnnounce}
              disabled={busy || winners.length === 0}
              className="px-5 h-10 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
            >
              Announce winners
            </button>
          )}
        </div>

        <div className="px-6 border-b border-gray-100 flex gap-2">
          <button type="button" onClick={() => setTab("winners")} className={tabCls("winners")}>
            Winners ({winners.length})
          </button>
          <button type="button" onClick={() => setTab("entries")} className={tabCls("entries")}>
            Entries ({entryPage.total})
          </button>
        </div>

        <div className="overflow-y-auto min-h-[200px]">
          {loading && <p className="px-6 py-10 text-center text-gray-500">Loading...</p>}

          {!loading && tab === "winners" && (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
                <tr>
                  <th className="px-6 py-3">Rank</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {winners.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-gray-500">
                      No winners yet. They appear as users qualify.
                    </td>
                  </tr>
                )}
                {winners.map((w, i) => {
                  const st = WINNER_STATUS[w.status] || { label: w.status, cls: "bg-gray-100 border-gray-200 text-gray-700" };
                  return (
                    <tr key={w.id}>
                      <td className="px-6 py-3 text-gray-700">{w.rank ?? i + 1}</td>
                      <td className="px-4 py-3"><CustomerCell row={w} /></td>
                      <td className="px-4 py-3 text-gray-700">{w.email || "-"}</td>
                      <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{formatPhoneNumber(w, "-")}</td>
                      <td className="px-4 py-3 text-gray-700">{money(w.amount)}</td>
                      <td className="px-4 py-3"><Badge cls={st.cls}>{st.label}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {!loading && tab === "entries" && (
            <>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
                  <tr>
                    <th className="px-6 py-3">Customer</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Payments</th>
                    <th className="px-4 py-3">Total amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {entries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-gray-500">No entries yet.</td>
                    </tr>
                  )}
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-6 py-3"><CustomerCell row={e} /></td>
                      <td className="px-4 py-3 text-gray-700">{e.email || "-"}</td>
                      <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{formatPhoneNumber(e, "-")}</td>
                      <td className="px-4 py-3 text-gray-700">{e.entriesCount}</td>
                      <td className="px-4 py-3 text-gray-700">{money(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {entryPage.totalPages > 1 && (
                <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
                  <span>
                    Page {entryPage.page} of {entryPage.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={entryPage.page <= 1}
                      onClick={() => loadEntries(entryPage.page - 1)}
                      className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={entryPage.page >= entryPage.totalPages}
                      onClick={() => loadEntries(entryPage.page + 1)}
                      className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function Contests() {
  const navigate = useNavigate();

  const { canView, canAdd, canEdit, canDelete, isAdmin } = usePermissions("Offer Management - Contests");

  const showView = isAdmin || canView;
  const showAdd = isAdmin || canAdd;
  const showEdit = isAdmin || canEdit;
  const showDelete = isAdmin || canDelete;

  const [contests, setContests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [modal, setModal] = useState(null);
  const [results, setResults] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, typeFilter, statusFilter]);

  const getContests = useCallback(async () => {
    if (!showView) return;
    try {
      setLoading(true);

      const data = await api(
        "contest-list",
        { search: debouncedSearch, contestType: typeFilter, status: statusFilter, page, limit: 20 },
        navigate
      );
      if (!data) return;

      if (data.success) {
        setContests(data.data || []);
        setPagination(data.pagination);
      } else {
        toast.error(data.message || "Failed to load contests");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to load contests");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, statusFilter, page, navigate, showView]);

  useEffect(() => {
    getContests();
  }, [getContests]);

  const hasFilters = search || typeFilter || statusFilter;

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("");
    setStatusFilter("");
  };

  const handleTogglePublish = async (c) => {
    if (!showEdit) return toast.error("You don't have permission to edit.");
    const next = c.status === "published" ? "unpublished" : "published";

    try {
      const data = await api("contest-status", { id: c.id, status: next }, navigate);
      if (!data) return;

      if (data.success) {
        toast.success(`Contest is now ${next}`);
        getContests();
      } else {
        toast.error(data.message || "Failed to update status");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete "${c.title}"? This cannot be undone.`)) return;

    try {
      const data = await api("contest-delete", { id: c.id }, navigate);
      if (!data) return;

      if (data.success) {
        toast.success("Contest deleted");
        getContests();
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
    getContests();
  };

  if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-[26px] font-bold text-green-700">Contests</h1>
          <p className="mt-1 text-sm text-gray-500">
            Create scratch, spin and coupon contests, track winners and announce results.
          </p>
        </div>

        {showAdd && (
          <button
            type="button"
            onClick={() => setModal({})}
            className="px-5 h-10 rounded-lg bg-green-700 hover:bg-green-800 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            + Add Contest
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* FILTERS */}
        <div className="grid grid-cols-1 gap-3 border-b border-gray-100 px-4 py-4 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center lg:px-6">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title"
            className={`${inputCls} w-full lg:max-w-xs`}
          />

          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${inputCls} w-full lg:max-w-[240px]`}>
            <option value="">All types</option>
            {CONTEST_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} w-full lg:max-w-[170px]`}>
            <option value="">All status</option>
            <option value="published">Published</option>
            <option value="unpublished">Unpublished</option>
          </select>

          {hasFilters && (
            <button type="button" onClick={clearFilters} className="text-left text-sm font-medium text-gray-500 hover:text-gray-800">
              Clear filters
            </button>
          )}

          <span className="text-xs text-gray-500 sm:col-span-2 lg:ml-auto">
            {pagination.total} contest{pagination.total === 1 ? "" : "s"}
          </span>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-6 py-3">Contest</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reward</th>
                <th className="px-4 py-3">Winners</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Published</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading && contests.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-gray-500">Loading...</td>
                </tr>
              )}

              {!loading && contests.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-gray-500">
                    {hasFilters ? "No contests match your filters." : "No contests yet. Add your first contest."}
                  </td>
                </tr>
              )}

              {contests.map((c) => {
                const st = STATE_STYLE[c.state] || STATE_STYLE.ENDED;
                return (
                  <tr key={c.id} className={`hover:bg-gray-50/60 ${loading ? "opacity-60" : ""}`}>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        {c.bannerImageUrl ? (
                          <img
                            src={c.bannerImageUrl}
                            alt={`${c.title} banner`}
                            className="h-12 w-20 shrink-0 rounded-lg border border-gray-200 object-cover"
                          />
                        ) : (
                          <div className="h-12 w-20 shrink-0 rounded-lg bg-gray-100" />
                        )}
                        <div>
                          <p className="font-semibold text-gray-800 max-w-[240px]">{c.title}</p>
                          <p className="text-xs text-gray-500">{eligibilityText(c)}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <Badge cls="bg-green-50 border-green-200 text-green-700">{typeLabel(c.contestType)}</Badge>
                      <p className="mt-1 text-xs text-gray-500">
                        {c.paymentMode === "MULTIPLE" ? (c.isContinuous ? "Daily, continuous" : "Multiple days") : "One time"}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      {c.contestType !== "COUPON" && c.rewardType === "GIFT" ? (
                        <div className="flex items-center gap-3">
                          {c.giftImageUrl ? (
                            <img src={c.giftImageUrl} alt={c.giftTitle} className="h-12 w-12 rounded-lg border border-gray-200 object-cover" />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-gray-100" />
                          )}
                          <p className="font-medium text-gray-800 max-w-[160px]">{c.giftTitle || "-"}</p>
                        </div>
                      ) : (
                        <p className="font-medium text-gray-800 max-w-[180px]">{rewardText(c)}</p>
                      )}
                    </td>

                    <td className="px-4 py-3 text-gray-700">
                      {c.winnersIssued} / {c.winnersCount}
                      <p className="text-xs text-gray-500">{c.participants} entered</p>
                    </td>

                    <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                      <p>{formatDate(c.startDate)}</p>
                      <p className="text-xs text-gray-500">to {formatDate(c.endDate)}</p>
                      {c.contestType === "SPIN" && (
                        <p className="text-xs font-medium text-green-700">Spin {formatSpinDay(c.spinDate)}</p>
                      )}
                      <p className="text-xs text-gray-500">Result {formatDate(c.announcementDate)}</p>
                    </td>

                    <td className="px-4 py-3">
                      <Badge cls={st.cls}>{st.label}</Badge>
                      {!c.isStarted && c.state !== "RESULT_ANNOUNCED" && <p className="mt-1 text-xs text-gray-500">Not started</p>}
                    </td>

                    <td className="px-4 py-3">
                      <Switch checked={c.status === "published"} label="Published" onChange={() => handleTogglePublish(c)} />
                    </td>

                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setResults(c)} className="text-sm font-medium text-green-700 hover:text-green-900 mr-4">
                        Results
                      </button>
                      {showEdit && (
                        <button type="button" onClick={() => setModal(c)} className="text-sm font-medium text-green-700 hover:text-green-900 mr-4">
                          Edit
                        </button>
                      )}
                      {showDelete && (
                        <button type="button" onClick={() => handleDelete(c)} className="text-sm font-medium text-red-500 hover:text-red-700">
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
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

      {modal && <ContestModal contest={modal.id ? modal : null} onClose={() => setModal(null)} onSaved={handleSaved} />}

      {results && <ResultsModal contest={results} onClose={() => setResults(null)} onChanged={getContests} />}
    </div>
  );
}