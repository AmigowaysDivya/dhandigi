import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

// ==========================================
// CONSTANTS
// ==========================================

// Boxes of a REGULAR wheel
const SLOT_TYPES = [
  { value: "WALLET_METAL", label: "Add to wallet now", hint: "Gold / silver credited instantly" },
  { value: "REDEEM_AFTER_PAYMENT", label: "Redeem after payment", hint: "Discount on the next payment" },
  { value: "COUPON", label: "Coupon", hint: "Uses a special bonus setting" },
  { value: "SCRATCH_CARD", label: "Scratch card", hint: "Prize hidden until scratched" },
  { value: "NONE", label: "Better luck next time", hint: "No reward" },
];

// Boxes of a CONTEST wheel
const CONTEST_SLOT_TYPES = [
  { value: "CONTEST", label: "Contest win", hint: "Linked from contest management" },
  { value: "SCRATCH_CARD", label: "Scratch card", hint: "Scratch card of type CONTEST" },
  { value: "NONE", label: "Better luck next time", hint: "No reward" },
];

const WHEEL_TYPES = [
  { value: "REGULAR", label: "Regular spin" },
  { value: "CONTEST", label: "Contest spin" },
];

const EXPIRY_UNITS = [
  { value: "DAYS", label: "Days" },
  { value: "MONTHS", label: "Months" },
  { value: "YEARS", label: "Years" },
];

const OFFER_TYPES = [
  { value: "DIGIGOLD", label: "Digigold" },
  { value: "ECOMMERCE", label: "Ecommerce" },
];

const slotTypeLabel = (v) =>
  [...SLOT_TYPES, ...CONTEST_SLOT_TYPES].find((t) => t.value === v)?.label || v;

const STATUS_STYLE = {
  active: "bg-green-50 border-green-200 text-green-700",
  inactive: "bg-gray-100 border-gray-200 text-gray-600",
  draft: "bg-amber-50 border-amber-200 text-amber-700",
};

const inputCls =
  "w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10 disabled:bg-gray-100 disabled:text-gray-400";
const textareaCls =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10 disabled:bg-gray-100";
const labelCls = "block text-sm font-medium text-gray-700 mb-1.5";
const btnPrimary =
  "px-5 h-10 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors";
const btnGhost =
  "px-5 h-10 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed";
const cardCls = "bg-white rounded-2xl border border-gray-200 shadow-sm";

// ==========================================
// HELPERS
// ==========================================

const pad = (n) => String(n).padStart(2, "0");

function toInputDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const formatDate = (iso) =>
  formatSystemDate(iso, "-");

const Req = () => <span className="text-red-500 ml-1">*</span>;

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

// "7 days", "1 month", "2 years" or "no expiry"
function expiryText(s) {
  if (!s.hasExpiry || !s.expiryValue) return "no expiry";
  const unit = (s.expiryUnit || "DAYS").toLowerCase();
  const word = Number(s.expiryValue) === 1 ? unit.replace(/s$/, "") : unit;
  return `${s.expiryValue} ${word}`;
}

// " · Digigold silver" / " · Ecommerce" / ""
function offerText(s) {
  if (!s.offerType) return "";
  return s.offerType === "DIGIGOLD"
    ? ` · Digigold${s.offerMetalType ? ` ${s.offerMetalType}` : ""}`
    : " · Ecommerce";
}

function slotSummary(s) {
  switch (s.slotType) {
    case "WALLET_METAL":
      return `₹${s.amount} ${s.metalType}${s.purity ? ` · ${s.purity.purityName}` : ""} (instant)`;
    case "REDEEM_AFTER_PAYMENT": {
      const val =
        s.amountType === "PERCENTAGE"
          ? `${s.amount}%${s.maxAmountCap ? ` (max ₹${s.maxAmountCap})` : ""}`
          : `₹${s.amount}`;
      return `${val} after paying ₹${s.minAmount} · ${expiryText(s)}${offerText(s)}`;
    }
    case "COUPON":
      return `${s.bonusSetting?.label || "Coupon"} · ${expiryText(s)}${offerText(s)}`;
    case "SCRATCH_CARD":
      return `${s.scratchCard?.name || "Scratch card"}${s.scratchCard ? ` (${s.scratchCard.scratchType})` : ""}${offerText(s)}`;
    case "CONTEST":
      return s.contests?.length
        ? `Contest: ${s.contests.map((c) => c.title).join(", ")}`
        : "No contest linked yet (link it in contest management)";
    default:
      return "Better luck next time";
  }
}

// Two or three buttons where exactly one is selected (used for Yes/No and All time/Particular)
function SegmentedChoice({ value, onChange, options, disabled }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`px-4 h-9 rounded-md text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${
              on ? "bg-green-700 text-white shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// "Will it expire?" Yes / No, then a number and Days / Months / Years
function ExpiryField({ form, setForm }) {
  return (
    <div>
      <label className={labelCls}>Will it expire?<Req /></label>
      <SegmentedChoice
        value={form.hasExpiry}
        onChange={(v) =>
          setForm((p) => ({
            ...p,
            hasExpiry: v,
            expiryValue: v ? p.expiryValue || "7" : "",
            expiryUnit: p.expiryUnit || "DAYS",
          }))
        }
        options={[
          { value: false, label: "No" },
          { value: true, label: "Yes" },
        ]}
      />

      {form.hasExpiry ? (
        <div className="mt-3 flex items-center gap-2 max-w-sm">
          <input
            type="number"
            min="1"
            step="1"
            className={inputCls}
            value={form.expiryValue}
            onChange={(e) => setForm((p) => ({ ...p, expiryValue: e.target.value }))}
            onWheel={(e) => e.currentTarget.blur()}
            placeholder="Number"
          />
          <select
            className={`${inputCls} max-w-[130px]`}
            value={form.expiryUnit}
            onChange={(e) => setForm((p) => ({ ...p, expiryUnit: e.target.value }))}
          >
            {EXPIRY_UNITS.map((u) => (
              <option key={u.value} value={u.value}>{u.label}</option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-xs text-gray-500 mt-1.5">The reward never expires.</p>
      )}
      {form.hasExpiry && (
        <p className="text-xs text-gray-500 mt-1.5">Time the user has to use it after winning.</p>
      )}
    </div>
  );
}

function ImagePicker({ label, required, preview, onPick, onRemove, disabled }) {
  const handle = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image file");
    if (file.size > 10 * 1024 * 1024) return toast.error("Image must be 10 MB or smaller");
    onPick(file);
  };
  return (
    <div>
      <label className={labelCls}>
        {label}
        {required && <Req />}
      </label>
      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt="preview" className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
        ) : (
          <div className="h-16 w-16 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
            None
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className={`text-sm font-medium text-green-700 ${disabled ? "opacity-40" : "cursor-pointer hover:text-green-800"}`}>
            {preview ? "Change image" : "Choose image"}
            <input type="file" accept="image/*" onChange={handle} disabled={disabled} className="hidden" />
          </label>
          {preview && !disabled && (
            <button type="button" onClick={onRemove} className="text-left text-xs text-red-500 hover:text-red-700">
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AudioPicker({ label, preview, onPick, onRemove, disabled }) {
  const handle = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("audio/")) return toast.error("Please choose an audio file");
    if (file.size > 10 * 1024 * 1024) return toast.error("Audio must be 10 MB or smaller");
    onPick(file);
  };
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="flex flex-col gap-2">
        {preview ? (
          <audio src={preview} controls className="h-10 w-full max-w-[260px]" />
        ) : (
          <p className="text-xs text-gray-400">No audio selected</p>
        )}
        <div className="flex items-center gap-3">
          <label className={`text-sm font-medium text-green-700 ${disabled ? "opacity-40" : "cursor-pointer hover:text-green-800"}`}>
            {preview ? "Change audio" : "Choose audio"}
            <input type="file" accept="audio/*" onChange={handle} disabled={disabled} className="hidden" />
          </label>
          {preview && !disabled && (
            <button type="button" onClick={onRemove} className="text-xs text-red-500 hover:text-red-700">
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[status] || STATUS_STYLE.draft}`}>
      {status}
    </span>
  );
}

function TypeBadge({ type }) {
  const contest = type === "CONTEST";
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        contest ? "bg-purple-50 border-purple-200 text-purple-700" : "bg-blue-50 border-blue-200 text-blue-700"
      }`}
    >
      {contest ? "Contest" : "Regular"}
    </span>
  );
}

// ==========================================
// BOX FORM
// Regular wheel: no probability (winning boxes decide).
// Contest wheel: each box has a probability %, all boxes must total 100.
// ==========================================

const emptySlot = {
  label: "",
  description: "",
  winningContent: "",
  slotType: "WALLET_METAL",
  weight: "",
  isActive: true,
  metalType: "gold",
  purityId: "",
  amountType: "FLAT",
  amount: "",
  maxAmountCap: "",
  minAmount: "",
  hasExpiry: false,
  expiryValue: "",
  expiryUnit: "DAYS",
  bonusSettingId: "",
  scratchCardId: "",
  offerType: "DIGIGOLD",
  offerMetalType: "gold",
  navigationId: "",
};

function slotToForm(slot, isContestWheel) {
  if (!slot) {
    return { ...emptySlot, slotType: isContestWheel ? "CONTEST" : "WALLET_METAL" };
  }
  return {
    label: slot.label || "",
    description: slot.description || "",
    winningContent: slot.winningContent || "",
    slotType: slot.slotType,
    weight: slot.weight != null ? String(Number(slot.weight)) : "",
    isActive: slot.isActive,
    metalType: slot.metalType || "gold",
    purityId: slot.purityId != null ? String(slot.purityId) : "",
    amountType: slot.amountType || "FLAT",
    amount: slot.amount != null ? String(slot.amount) : "",
    maxAmountCap: slot.maxAmountCap != null ? String(slot.maxAmountCap) : "",
    minAmount: slot.minAmount != null ? String(slot.minAmount) : "",
    hasExpiry: !!slot.hasExpiry,
    expiryValue: slot.expiryValue != null ? String(slot.expiryValue) : "",
    expiryUnit: slot.expiryUnit || "DAYS",
    bonusSettingId: slot.bonusSettingId != null ? String(slot.bonusSettingId) : "",
    scratchCardId: slot.scratchCardId != null ? String(slot.scratchCardId) : "",
    offerType: slot.offerType || "DIGIGOLD",
    offerMetalType: slot.offerMetalType || "gold",
    navigationId: slot.navigationId != null ? String(slot.navigationId) : "",
  };
}

function SlotForm({ wheel, position, slot, locked, otherWeightTotal, onCancel, onSaved }) {
  const navigate = useNavigate();
  const isEdit = !!slot;
  const isContestWheel = wheel.wheelType === "CONTEST";
  const typeList = isContestWheel ? CONTEST_SLOT_TYPES : SLOT_TYPES;

  const [form, setForm] = useState(() => slotToForm(slot, isContestWheel));
  const [options, setOptions] = useState({
    purities: { gold: [], silver: [] },
    bonusSettings: [],
    scratchCards: [],
    navigations: [],
  });
  // A contest wheel only offers scratch cards of type CONTEST
  const scratchFilter = isContestWheel ? "CONTEST" : "SPIN";
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(slot?.imageUrl || null);
  const [removeImage, setRemoveImage] = useState(false);

  const setField = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
  const type = form.slotType;
  const usesExpiry = !isContestWheel && (type === "REDEEM_AFTER_PAYMENT" || type === "COUPON");
  const usesOffer = !isContestWheel && (usesExpiry || type === "SCRATCH_CARD");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api("spin-options", { scratchType: scratchFilter }, navigate);
        if (cancelled || !data) return;
        if (data.success) setOptions(data.data);
        else toast.error(data.message || "Failed to load options");
      } catch (err) {
        console.error(err);
        toast.error("Failed to load options");
      }
    })();
    return () => { cancelled = true; };
  }, [scratchFilter]);

  const chooseType = (next) => {
    if (next === form.slotType) return;
    setForm((p) => ({
      ...p,
      slotType: next,
      metalType: "gold",
      purityId: "",
      amountType: "FLAT",
      amount: "",
      maxAmountCap: "",
      minAmount: "",
      hasExpiry: false,
      expiryValue: "",
      expiryUnit: "DAYS",
      bonusSettingId: "",
      scratchCardId: "",
      offerType: "DIGIGOLD",
      offerMetalType: "gold",
      navigationId: "",
    }));
  };

  const purityList = (() => {
    const list = options.purities?.[form.metalType] || [];
    if (slot?.purity && slot.metalType === form.metalType && !list.some((p) => p.id === slot.purity.id)) {
      return [...list, { ...slot.purity, purityName: `${slot.purity.purityName} (inactive)` }];
    }
    return list;
  })();

  const bonusList = (() => {
    const list = options.bonusSettings || [];
    if (slot?.bonusSetting && !list.some((b) => b.id === slot.bonusSetting.id)) {
      return [...list, { ...slot.bonusSetting, label: `${slot.bonusSetting.label} (inactive / ended)` }];
    }
    return list;
  })();

  const cardList = (() => {
    const list = options.scratchCards || [];
    if (slot?.scratchCard && !list.some((c) => c.id === slot.scratchCard.id)) {
      return [...list, { ...slot.scratchCard, name: `${slot.scratchCard.name} (current)` }];
    }
    return list;
  })();

  const navList = options.navigations || [];

  const selectedBonus = bonusList.find((b) => String(b.id) === form.bonusSettingId);
  const selectedCard = cardList.find((c) => String(c.id) === form.scratchCardId);

  const weightNum = Number(form.weight);
  const weightTotal = Math.round((otherWeightTotal + (form.isActive ? weightNum || 0 : 0)) * 1000) / 1000;

  const validate = () => {
    if (!form.label.trim()) return "Label is required";
    if (isContestWheel && !(weightNum > 0 && weightNum <= 100)) {
      return "Probability must be greater than 0 and at most 100";
    }
    if (type === "WALLET_METAL") {
      if (!form.purityId) return "Select a purity";
      if (!(Number(form.amount) > 0)) return "Amount must be greater than 0";
    }
    if (type === "REDEEM_AFTER_PAYMENT") {
      if (!(Number(form.amount) > 0)) return "Amount must be greater than 0";
      if (form.amountType === "PERCENTAGE" && Number(form.amount) > 100) return "Percentage cannot exceed 100";
      if (!(Number(form.minAmount) > 0)) return "Minimum payment amount is required";
    }
    if (type === "COUPON" && !form.bonusSettingId) return "Select a bonus setting";
    if (usesExpiry && form.hasExpiry) {
      const n = Number(form.expiryValue);
      if (!(Number.isInteger(n) && n >= 1)) return "Expiry number must be a whole number of 1 or more";
    }
    if (usesOffer) {
      if (form.offerType === "DIGIGOLD" && !form.offerMetalType) return "Select gold or silver";
      if (!form.navigationId) return "Select where the offer opens (navigation)";
    }
    if (type === "SCRATCH_CARD" && !form.scratchCardId) return "Select a scratch card";
    return null;
  };

  const submit = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) return toast.error(problem);

    try {
      setSaving(true);
      const fd = new FormData();
      if (isEdit) fd.append("id", slot.id);
      else fd.append("wheelId", wheel.id);

      fd.append("label", form.label.trim());
      fd.append("description", form.description.trim());
      fd.append("winningContent", form.winningContent.trim());
      fd.append("slotType", type);
      fd.append("position", String(position));
      // Regular wheel: fixed equal weight, the winning boxes decide.
      // Contest wheel: the probability the admin typed.
      fd.append("weight", isContestWheel ? form.weight : "1");
      fd.append("isActive", String(form.isActive));

      fd.append("metalType", type === "WALLET_METAL" ? form.metalType : "");
      fd.append("purityId", type === "WALLET_METAL" ? form.purityId : "");
      fd.append("amountType", type === "REDEEM_AFTER_PAYMENT" ? form.amountType : "");
      fd.append("amount", type === "WALLET_METAL" || type === "REDEEM_AFTER_PAYMENT" ? form.amount : "");
      fd.append("maxAmountCap", type === "REDEEM_AFTER_PAYMENT" && form.amountType === "PERCENTAGE" ? form.maxAmountCap : "");
      fd.append("minAmount", type === "REDEEM_AFTER_PAYMENT" ? form.minAmount : "");

      const expires = usesExpiry && form.hasExpiry;
      fd.append("hasExpiry", String(expires));
      fd.append("expiryValue", expires ? form.expiryValue : "");
      fd.append("expiryUnit", expires ? form.expiryUnit : "");

      fd.append("bonusSettingId", type === "COUPON" ? form.bonusSettingId : "");
      fd.append("scratchCardId", type === "SCRATCH_CARD" ? form.scratchCardId : "");

      // Offer: not used on a contest wheel
      fd.append("offerType", usesOffer ? form.offerType : "");
      fd.append("offerMetalType", usesOffer && form.offerType === "DIGIGOLD" ? form.offerMetalType : "");
      fd.append("navigationId", usesOffer ? form.navigationId : "");

      if (imageFile) fd.append("image", imageFile);
      else if (removeImage) fd.append("removeImage", "true");

      const data = await api("spin-slot-save", fd, navigate);
      if (!data) return;
      if (data.success) {
        toast.success(isEdit ? `Box ${position} updated` : `Box ${position} added`);
        onSaved();
      } else toast.error(data.message || "Failed to save box");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const detailsStep = type !== "NONE";
  const displayStepNo = isContestWheel ? (detailsStep ? "4" : "3") : detailsStep ? "3" : "2";

  return (
    <form onSubmit={submit} className={`${cardCls} flex flex-col`}>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-green-700">
            {isEdit ? "Edit" : "Add"} Box {position}
          </h3>
          <p className="text-xs text-gray-500">Pick the reward and fill its details.</p>
        </div>
        <button type="button" onClick={onCancel} className="text-2xl leading-none text-gray-400 hover:text-gray-700">
          ×
        </button>
      </div>

      <fieldset disabled={locked} className="px-5 py-5 space-y-5 min-w-0">
        {/* 1. REWARD TYPE */}
        <div>
          <p className="text-sm font-semibold text-gray-800 mb-2">
            1. What does the customer win?<Req />
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {typeList.map((t) => {
              const on = t.value === type;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => chooseType(t.value)}
                  className={`text-left rounded-lg border px-3 py-2.5 transition ${
                    on ? "border-green-600 bg-green-50 ring-2 ring-green-600/10" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <p className={`text-sm font-semibold ${on ? "text-green-700" : "text-gray-800"}`}>{t.label}</p>
                  <p className="text-xs text-gray-500">{t.hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. PROBABILITY (contest wheel only) */}
        {isContestWheel && (
          <div>
            <p className="text-sm font-semibold text-gray-800 mb-2">2. Probability<Req /></p>
            <div className="max-w-xs">
              <label className={labelCls}>Chance of landing here (%)</label>
              <input
                type="number" min="0" max="100" step="0.001" className={inputCls}
                value={form.weight} onChange={setField("weight")}
                onWheel={(e) => e.currentTarget.blur()}
                placeholder="e.g. 10"
              />
              <p className={`text-xs mt-1.5 ${Math.abs(weightTotal - 100) < 0.001 ? "text-green-700" : "text-amber-600"}`}>
                All boxes together: {weightTotal}% (must total 100% to activate)
              </p>
            </div>
          </div>
        )}

        {/* REWARD DETAILS */}
        {detailsStep && (
          <div>
            <p className="text-sm font-semibold text-gray-800 mb-2">{isContestWheel ? "3" : "2"}. Reward details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {type === "CONTEST" && (
                <div className="sm:col-span-2 rounded-lg border border-purple-200 bg-purple-50 p-3 text-sm text-purple-800">
                  <p className="font-medium">This box is won through a contest.</p>
                  <p className="text-xs mt-1">
                    Save this box, then open Contest management, create a SPIN contest and pick this box.
                    Members win only if they qualified, have winners left and have not won before. Otherwise the spin
                    lands on "Better luck next time".
                  </p>
                  {slot?.contests?.length > 0 && (
                    <p className="text-xs mt-2 font-medium">
                      Linked contests: {slot.contests.map((c) => `${c.title} (${c.status})`).join(", ")}
                    </p>
                  )}
                </div>
              )}

              {type === "WALLET_METAL" && (
                <>
                  <div>
                    <label className={labelCls}>Metal<Req /></label>
                    <select
                      className={inputCls}
                      value={form.metalType}
                      onChange={(e) => setForm((p) => ({ ...p, metalType: e.target.value, purityId: "" }))}
                    >
                      <option value="gold">Gold</option>
                      <option value="silver">Silver</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Purity<Req /></label>
                    <select className={inputCls} value={form.purityId} onChange={setField("purityId")}>
                      <option value="">Select purity</option>
                      {purityList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.purityName}{p.karatLabel ? ` (${p.karatLabel})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Amount (₹)<Req /></label>
                    <input
                      type="number" min="0" step="0.01" className={inputCls}
                      value={form.amount} onChange={setField("amount")}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="Credited to wallet immediately as metal"
                    />
                  </div>
                </>
              )}

              {type === "REDEEM_AFTER_PAYMENT" && (
                <>
                  <div>
                    <label className={labelCls}>Amount Type</label>
                    <select className={inputCls} value={form.amountType} onChange={setField("amountType")}>
                      <option value="FLAT">Flat amount</option>
                      <option value="PERCENTAGE">Percentage</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>
                      {form.amountType === "PERCENTAGE" ? "Percentage" : "Amount (₹)"}<Req />
                    </label>
                    <input
                      type="number" min="0" step="0.01" className={inputCls}
                      value={form.amount} onChange={setField("amount")}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder={form.amountType === "PERCENTAGE" ? "e.g. 5" : "e.g. 100"}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelCls}>Minimum Payment (₹)<Req /></label>
                    <input
                      type="number" min="0" step="0.01" className={inputCls}
                      value={form.minAmount} onChange={setField("minAmount")}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="User must pay at least this"
                    />
                  </div>
                </>
              )}

              {type === "COUPON" && (
                <div className="sm:col-span-2">
                  <label className={labelCls}>Special Bonus Setting<Req /></label>
                  <select
                    className={inputCls}
                    value={form.bonusSettingId}
                    onChange={(e) => {
                      const selected = bonusList.find((b) => String(b.id) === e.target.value);
                      setForm((p) => ({
                        ...p,
                        bonusSettingId: e.target.value,
                        label: selected ? selected.label : p.label,
                      }));
                    }}
                  >
                    <option value="">Select bonus setting</option>
                    {bonusList.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                        {b.minimumOrderAmount != null ? ` · min ₹${b.minimumOrderAmount}` : ""}
                        {b.bonusAmount != null ? ` · bonus ${b.bonusAmount}` : ""}
                      </option>
                    ))}
                  </select>
                  {selectedBonus && (
                    <p className="text-xs text-gray-500 mt-1">
                      {selectedBonus.metalType ? `${selectedBonus.metalType} · ` : ""}
                      {selectedBonus.toDate
                        ? `bonus setting ends ${formatDate(selectedBonus.toDate)}, the coupon never outlives it`
                        : "no end date"}
                    </p>
                  )}
                </div>
              )}

              {type === "SCRATCH_CARD" && (
                <>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Scratch Card<Req /></label>
                    <select
                      className={inputCls}
                      value={form.scratchCardId}
                      onChange={(e) => {
                        const selected = cardList.find((c) => String(c.id) === e.target.value);
                        setForm((p) => ({
                          ...p,
                          scratchCardId: e.target.value,
                          label: selected ? selected.name : p.label,
                        }));
                        if (selected?.imageUrl) {
                          setPreview(selected.imageUrl);
                          setImageFile(null);
                          setRemoveImage(false);
                        }
                      }}
                    >
                      <option value="">Select scratch card</option>
                      {cardList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.scratchType}{c.amount != null ? ` · ₹${c.amount}` : ""}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-500 mt-1">
                      {isContestWheel
                        ? "Only active, in-date FLAT scratch cards of type CONTEST are listed."
                        : "Only active, in-date FLAT cards are listed. The prize stays hidden until scratched."}
                    </p>
                  </div>
                  {selectedCard?.imageUrl && (
                    <div className="sm:col-span-2 flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <img src={selectedCard.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                      <p className="text-sm text-gray-700">{selectedCard.name}</p>
                    </div>
                  )}
                </>
              )}

              {/* Will it expire? Yes / No, then number + days / months / years */}
              {usesExpiry && (
                <div className="sm:col-span-2">
                  <ExpiryField form={form} setForm={setForm} />
                </div>
              )}

              {/* Offer for: Digigold (gold / silver) or Ecommerce, and where the app opens */}
              {usesOffer && (
                <>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Offer for<Req /></label>
                    <SegmentedChoice
                      value={form.offerType}
                      onChange={(v) =>
                        setForm((p) => ({
                          ...p,
                          offerType: v,
                          offerMetalType: v === "DIGIGOLD" ? p.offerMetalType || "gold" : "",
                        }))
                      }
                      options={OFFER_TYPES}
                    />
                  </div>

                  {form.offerType === "DIGIGOLD" && (
                    <div>
                      <label className={labelCls}>Metal<Req /></label>
                      <select className={inputCls} value={form.offerMetalType} onChange={setField("offerMetalType")}>
                        <option value="gold">Gold</option>
                        <option value="silver">Silver</option>
                      </select>
                    </div>
                  )}

                  <div className={form.offerType === "DIGIGOLD" ? "" : "sm:col-span-2"}>
                    <label className={labelCls}>Navigation<Req /></label>
                    <select className={inputCls} value={form.navigationId} onChange={setField("navigationId")}>
                      <option value="">Select navigation</option>
                      {navList.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}{n.slug ? ` (${n.slug})` : ""}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-gray-500 mt-1">The screen the app opens when the customer taps to claim.</p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* DISPLAY */}
        <div>
          <p className="text-sm font-semibold text-gray-800 mb-2">{displayStepNo}. How it looks</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Box Label<Req /></label>
              <input className={inputCls} value={form.label} onChange={setField("label")} placeholder="₹50 Gold" />
            </div>

            <div>
              <label className={labelCls}>Status</label>
              <select
                className={inputCls}
                value={form.isActive ? "active" : "inactive"}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.value === "active" }))}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {/* Optional image */}
            <ImagePicker
              label="Box Image (optional)"
              required={false}
              disabled={locked}
              preview={preview}
              onPick={(f) => { setImageFile(f); setPreview(URL.createObjectURL(f)); setRemoveImage(false); }}
              onRemove={() => { setImageFile(null); setPreview(null); setRemoveImage(true); }}
            />

            {/* Optional description */}
            <div>
              <label className={labelCls}>Description (optional)</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={setField("description")}
                placeholder="Short text shown on the wheel"
                className={textareaCls}
              />
            </div>

            {/* Winning content: shown to the customer when this box is won */}
            <div className="sm:col-span-2">
              <label className={labelCls}>Winning Content (optional)</label>
              <textarea
                rows={3}
                value={form.winningContent}
                onChange={setField("winningContent")}
                placeholder="Message shown when the customer wins this box, e.g. Congratulations! You won ₹50 of gold."
                className={textareaCls}
              />
              <p className="text-xs text-gray-500 mt-1">Shown on the result screen after the spin lands here.</p>
            </div>
          </div>
        </div>
      </fieldset>

      <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className={btnGhost}>Cancel</button>
        <button type="submit" disabled={saving || locked} className={btnPrimary}>
          {saving ? "Saving..." : isEdit ? "Update box" : "Add box"}
        </button>
      </div>
    </form>
  );
}

// ==========================================
// WINNING POSITIONS SELECTOR (regular wheel only)
// Admin picks which box numbers the spin can land on
// ==========================================

function WinningPositions({ slotCount, slots, winningPositions, onChange, locked }) {
  const filled = slots.filter((s) => s.isActive);
  const filledPositions = new Set(filled.map((s) => s.position));

  const toggle = (p) => {
    if (locked) return;
    if (!filledPositions.has(p)) return; // can't select empty box
    const next = winningPositions.includes(p)
      ? winningPositions.filter((x) => x !== p)
      : [...winningPositions, p];
    onChange(next);
  };

  return (
    <div>
      <p className="text-sm font-semibold text-gray-800 mb-1">
        Winning Boxes
        <span className="ml-2 text-xs font-normal text-gray-500">
          — choose which boxes the spin can land on. At least 1 required to activate.
        </span>
      </p>
      <div className="flex flex-wrap gap-2 mt-2">
        {Array.from({ length: slotCount }, (_, i) => i + 1).map((p) => {
          const isFilled = filledPositions.has(p);
          const isWinner = winningPositions.includes(p);
          return (
            <button
              key={p}
              type="button"
              disabled={locked || !isFilled}
              onClick={() => toggle(p)}
              title={!isFilled ? "Fill this box first" : isWinner ? "Click to remove" : "Click to mark as winning"}
              className={`h-10 w-10 rounded-lg border text-sm font-bold transition
                ${isWinner
                  ? "border-green-600 bg-green-600 text-white shadow-sm"
                  : isFilled
                  ? "border-gray-300 bg-white text-gray-700 hover:border-green-500 hover:text-green-700"
                  : "border-dashed border-gray-200 bg-gray-50 text-gray-300 cursor-not-allowed"
                }`}
            >
              {p}
            </button>
          );
        })}
      </div>
      {winningPositions.length > 0 && (
        <p className="text-xs text-green-700 mt-2 font-medium">
          Spin will randomly stop on: box {[...winningPositions].sort((a, b) => a - b).join(", box ")}
        </p>
      )}
      {winningPositions.length === 0 && (
        <p className="text-xs text-amber-600 mt-2">No winning boxes selected. Select at least one to activate the wheel.</p>
      )}
    </div>
  );
}

// ==========================================
// WHEEL EDITOR
// ==========================================

function WheelEditor({ wheelId, onBack, onChanged }) {
  const navigate = useNavigate();
  const [currentId, setCurrentId] = useState(wheelId);
  const [wheel, setWheel] = useState(null);
  const [loading, setLoading] = useState(!!wheelId);

  const [form, setForm] = useState({
    name: "",
    description: "",
    slotCount: "8",
    wheelType: "REGULAR",
    validityType: "ALL_TIME",
    spinLimit: "1",
    spinPeriod: "DAY",
    spinsPerMember: "1",
    startDate: "",
    endDate: "",
  });
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [audioPreview, setAudioPreview] = useState(null);
  const [removeAudio, setRemoveAudio] = useState(false);

  // Winning positions, saved with their own button (regular wheel only)
  const [winningPositions, setWinningPositions] = useState([]);
  const [savingWinners, setSavingWinners] = useState(false);

  const [selected, setSelected] = useState(null);

  const isNew = !currentId;
  const isActive = wheel?.status === "active";
  const setField = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const fillForm = (w) => {
    setForm({
      name: w.name || "",
      description: w.description || "",
      slotCount: String(w.slotCount ?? "8"),
      wheelType: w.wheelType || "REGULAR",
      validityType: w.validityType || (w.startDate ? "PARTICULAR" : "ALL_TIME"),
      startDate: toInputDate(w.startDate),
      endDate: toInputDate(w.endDate),
      spinLimit: String(w.spinLimit ?? "1"),
      spinPeriod: w.spinPeriod || "DAY",
      spinsPerMember: String(w.spinsPerMember ?? w.spinLimit ?? "1"),
    });
    setPreview(w.imageUrl || null);
    setImageFile(null);
    setRemoveImage(false);
    setAudioPreview(w.audioUrl || null);
    setAudioFile(null);
    setRemoveAudio(false);
    setWinningPositions(w.winningPositions || []);
  };

  const load = useCallback(
    async (initial) => {
      if (!currentId) return;
      try {
        setLoading(true);
        const data = await api("spin-wheel-get", { id: currentId }, navigate);
        if (!data) return;
        if (data.success) {
          setWheel(data.data);
          if (initial) fillForm(data.data);
        } else toast.error(data.message || "Failed to load wheel");
      } catch (err) {
        console.error(err);
        toast.error("Failed to load wheel");
      } finally {
        setLoading(false);
      }
    },
    [currentId, navigate]
  );

  useEffect(() => { load(true); }, [load]);

  const formIsContest = form.wheelType === "CONTEST";

  const validate = () => {
    if (!form.name.trim()) return "Name is required";
    const n = Number(form.slotCount);
    if (!(Number.isInteger(n) && n >= 2 && n <= 12)) return "Number of boxes must be from 2 to 12";
    if (formIsContest) {
      const per = Number(form.spinsPerMember);
      if (!(Number.isInteger(per) && per >= 1)) return "Spins per member must be a whole number of 1 or more";
    } else {
      const spins = Number(form.spinLimit);
      if (!(Number.isInteger(spins) && spins >= 1)) return "Available spins must be a whole number of 1 or more";
    }
    if (form.validityType === "PARTICULAR") {
      if (!form.startDate || !form.endDate) return "Start and end date are required";
      if (new Date(form.endDate) <= new Date(form.startDate)) return "End date must be after start date";
    }
    return null;
  };

  const saveDetails = async (e) => {
    e.preventDefault();
    const problem = validate();
    if (problem) return toast.error(problem);

    try {
      setSaving(true);
      const fd = new FormData();
      if (currentId) fd.append("id", currentId);
      fd.append("name", form.name.trim());
      fd.append("description", form.description.trim());
      fd.append("slotCount", form.slotCount);
      fd.append("wheelType", form.wheelType);
      if (formIsContest) {
        fd.append("spinsPerMember", form.spinsPerMember);
      } else {
        fd.append("spinLimit", form.spinLimit);
        fd.append("spinPeriod", form.spinPeriod);
      }
      fd.append("validityType", form.validityType);
      if (form.validityType === "PARTICULAR") {
        fd.append("startDate", new Date(form.startDate).toISOString());
        fd.append("endDate", new Date(form.endDate).toISOString());
      }
      if (imageFile) fd.append("image", imageFile);
      else if (removeImage) fd.append("removeImage", "true");
      if (audioFile) fd.append("audio", audioFile);
      else if (removeAudio) fd.append("removeAudio", "true");

      const data = await api("spin-wheel-save", fd, navigate);
      if (!data) return;
      if (data.success) {
        toast.success(isNew ? "Wheel created. Now fill its boxes below." : "Wheel details saved");
        onChanged();
        if (isNew && data.data?.id) setCurrentId(data.data.id);
        else load(true);
      } else toast.error(data.message || "Failed to save wheel");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const saveWinningPositions = async () => {
    if (winningPositions.length === 0) return toast.error("Select at least one winning box");
    try {
      setSavingWinners(true);
      const data = await api("spin-wheel-winning-positions", { id: currentId, winningPositions }, navigate);
      if (!data) return;
      if (data.success) {
        toast.success("Winning boxes saved");
        load(false);
        onChanged();
      } else toast.error(data.message || "Failed to save winning boxes");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setSavingWinners(false);
    }
  };

  const refresh = () => { load(false); onChanged(); };

  const slots = wheel?.slots || [];
  const savedType = wheel?.wheelType || "REGULAR"; // the type the saved wheel really has
  const isContestWheel = savedType === "CONTEST";
  const slotCount = wheel?.slotCount || Number(form.slotCount) || 0;
  const filled = slots.filter((s) => s.isActive).length;
  const positions = Array.from({ length: slotCount }, (_, i) => i + 1);
  const slotAt = (p) => slots.find((s) => s.position === p) || null;

  const activeSlots = slots.filter((s) => s.isActive);
  const weightTotal = Math.round(activeSlots.reduce((sum, s) => sum + Number(s.weight || 0), 0) * 1000) / 1000;
  const hasNoneBox = activeSlots.some((s) => s.slotType === "NONE");

  // Regular: all boxes filled + at least 1 winning box.
  // Contest: all boxes filled + probabilities total 100 + a "better luck" box.
  const isReady = isContestWheel
    ? filled === slotCount && slotCount > 0 && Math.abs(weightTotal - 100) < 0.001 && hasNoneBox
    : filled === slotCount && slotCount > 0 && winningPositions.length > 0;

  const notReadyReason = isContestWheel
    ? "Fill all boxes, make probabilities total 100% and add a 'Better luck next time' box to activate"
    : "Fill all boxes and select winning boxes to activate";

  const deleteSlot = async (s) => {
    if (!window.confirm(`Delete box ${s.position} "${s.label}"?`)) return;
    try {
      const data = await api("spin-slot-delete", { id: s.id }, navigate);
      if (!data) return;
      if (data.success) {
        toast.success("Box deleted");
        if (selected?.slot?.id === s.id) setSelected(null);
        setWinningPositions((prev) => prev.filter((p) => p !== s.position));
        refresh();
      } else toast.error(data.message || "Failed to delete");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const setWheelStatus = async (status) => {
    if (status === "active" && !isContestWheel && winningPositions.length === 0) {
      return toast.error("Select at least one winning box before activating");
    }
    if (status === "active" && isContestWheel) {
      if (Math.abs(weightTotal - 100) > 0.001) return toast.error(`Probabilities total ${weightTotal}%, they must total 100%`);
      if (!hasNoneBox) return toast.error("Add a 'Better luck next time' box first");
    }
    try {
      const data = await api("spin-wheel-status", { id: currentId, status }, navigate);
      if (!data) return;
      if (data.success) {
        toast.success(`Wheel is now ${status}`);
        if (status === "active") setSelected(null);
        refresh();
      } else toast.error(data.message || "Failed to update status");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  // The type can only change while the wheel has no boxes
  const typeLocked = isActive || slots.length > 0;

  // The wheel type picked in the form above is not saved yet. The boxes follow the SAVED type,
  // so adding boxes is blocked until the details are saved.
  const typeUnsaved = !isNew && !!wheel && form.wheelType !== savedType;

  return (
    <div className="w-full">
      {/* HEADER */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onBack} className={btnGhost}>← Back</button>
        <div className="mr-auto">
          <h1 className="text-[26px] font-bold text-green-700 leading-tight">
            {isNew ? "Add Spin Wheel" : wheel?.name || "Spin Wheel"}
          </h1>
          <p className="text-sm text-gray-500">
            {isNew
              ? "Step 1: save the wheel details. Step 2: fill its boxes."
              : isContestWheel
              ? "Edit details, fill boxes with probabilities, then activate."
              : "Edit details, fill boxes, pick winning boxes, then activate."}
          </p>
        </div>
        {wheel && <TypeBadge type={savedType} />}
        {wheel && <StatusBadge status={wheel.status} />}
        {!isNew && (
          isActive ? (
            <button type="button" onClick={() => setWheelStatus("inactive")} className={btnGhost}>
              Deactivate wheel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setWheelStatus("active")}
              disabled={!isReady}
              title={!isReady ? notReadyReason : ""}
              className="px-5 h-10 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              Activate wheel
            </button>
          )
        )}
      </div>

      {isActive && (
        <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm text-amber-800">
          This wheel is live. Deactivate it to change boxes{isContestWheel ? "" : " or winning positions"}.
        </p>
      )}

      {/* STEP 1: DETAILS */}
      <form onSubmit={saveDetails} className={`${cardCls} mb-5`}>
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-800">1. Wheel details</h2>
        </div>
        <div className="px-6 py-5 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className={labelCls}>Wheel Name<Req /></label>
            <input className={inputCls} value={form.name} onChange={setField("name")} placeholder="Diwali Spin" />
          </div>
          <div>
            <label className={labelCls}>Number of Boxes (2 – 12)<Req /></label>
            <input
              type="number" min="2" max="12" step="1" className={inputCls}
              value={form.slotCount} onChange={setField("slotCount")}
              onWheel={(e) => e.currentTarget.blur()} disabled={isActive}
            />
          </div>
          <div className="md:row-span-3 space-y-4">
            <ImagePicker
              label="Wheel Image (optional)"
              required={false}
              preview={preview}
              onPick={(f) => { setImageFile(f); setPreview(URL.createObjectURL(f)); setRemoveImage(false); }}
              onRemove={() => { setImageFile(null); setPreview(null); setRemoveImage(true); }}
            />
            <AudioPicker
              label="Wheel Win Audio (optional)"
              disabled={isActive}
              preview={audioPreview}
              onPick={(f) => { setAudioFile(f); setAudioPreview(URL.createObjectURL(f)); setRemoveAudio(false); }}
              onRemove={() => { setAudioFile(null); setAudioPreview(null); setRemoveAudio(true); }}
            />
          </div>

          {/* WHEEL TYPE: regular or contest */}
          <div className="md:col-span-3">
            <label className={labelCls}>Wheel type<Req /></label>
            <SegmentedChoice
              value={form.wheelType}
              onChange={(v) => setForm((p) => ({ ...p, wheelType: v }))}
              options={WHEEL_TYPES}
              disabled={typeLocked}
            />
            <p className="text-xs text-gray-500 mt-1.5">
              {formIsContest
                ? "Only members who qualified in a live spin contest can spin. Boxes: contest win, scratch card (type contest) or no reward."
                : "Open to every customer. Spins are limited per day, week or month."}
              {typeLocked && !isNew && " The type cannot change once the wheel has boxes."}
            </p>
          </div>

          {/* VALIDITY: all time or particular dates */}
          <div className="md:col-span-3">
            <label className={labelCls}>When does the wheel run?<Req /></label>
            <SegmentedChoice
              value={form.validityType}
              onChange={(v) => setForm((p) => ({ ...p, validityType: v }))}
              options={[
                { value: "ALL_TIME", label: "All time" },
                { value: "PARTICULAR", label: "Particular dates" },
              ]}
            />

            {form.validityType === "PARTICULAR" ? (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Start Date<Req /></label>
                  <input type="datetime-local" className={inputCls} value={form.startDate} onChange={setField("startDate")} />
                </div>
                <div>
                  <label className={labelCls}>End Date<Req /></label>
                  <input type="datetime-local" className={inputCls} value={form.endDate} onChange={setField("endDate")} />
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-500 mt-1.5">The wheel runs all the time while it is active.</p>
            )}
          </div>

          {/* SPINS */}
          {formIsContest ? (
            <div className="md:col-span-4">
              <label className={labelCls}>Spins per member<Req /></label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number" min="1" step="1"
                  className={`${inputCls} max-w-[120px]`}
                  value={form.spinsPerMember}
                  onChange={setField("spinsPerMember")}
                  onWheel={(e) => e.currentTarget.blur()}
                />
                <span className="text-sm text-gray-600">
                  {Number(form.spinsPerMember) === 1 ? "spin" : "spins"} in total for each qualified member
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1.5">
                Counted for the whole contest, it does not reset. A member qualifies by paying at least the minimum amount
                of a spin contest linked to a box of this wheel.
              </p>
            </div>
          ) : (
            <div className="md:col-span-4">
              <label className={labelCls}>Available Spins<Req /></label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number" min="1" step="1"
                  className={`${inputCls} max-w-[120px]`}
                  value={form.spinLimit}
                  onChange={setField("spinLimit")}
                  onWheel={(e) => e.currentTarget.blur()}
                />
                <span className="text-sm text-gray-600">
                  {Number(form.spinLimit) === 1 ? "spin" : "spins"} per
                </span>
                <select className={`${inputCls} max-w-[140px]`} value={form.spinPeriod} onChange={setField("spinPeriod")}>
                  <option value="DAY">Day</option>
                  <option value="WEEK">Week</option>
                  <option value="MONTH">Month</option>
                </select>
              </div>
              <p className="text-xs text-gray-500 mt-1.5">
                {form.spinPeriod === "DAY" && "Each customer's count resets every day at midnight (India time)."}
                {form.spinPeriod === "WEEK" && "Each customer's count resets every Monday at midnight (India time)."}
                {form.spinPeriod === "MONTH" && "Each customer's count resets on the 1st of every month at midnight (India time)."}
              </p>
            </div>
          )}

          <div className="md:col-span-4">
            <label className={labelCls}>Description (optional)</label>
            <input
              className={inputCls} value={form.description} onChange={setField("description")}
              placeholder="Short text shown to the customer"
            />
          </div>
        </div>
        <div className="px-6 py-3 border-t border-gray-100 flex justify-end">
          <button type="submit" disabled={saving} className={btnPrimary}>
            {saving ? "Saving..." : isNew ? "Create wheel" : "Save details"}
          </button>
        </div>
      </form>

      {/* STEP 2: BOXES */}
      <div className={`${cardCls} mb-5`}>
        <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <h2 className="text-base font-bold text-gray-800">2. Boxes</h2>
          {!isNew && (
            <span className="text-sm text-gray-500">{filled} / {slotCount} filled</span>
          )}
          {!isNew && isContestWheel && (
            <span
              className={`ml-auto text-sm font-medium ${
                Math.abs(weightTotal - 100) < 0.001 ? "text-green-700" : "text-amber-600"
              }`}
            >
              Probability total: {weightTotal}% {Math.abs(weightTotal - 100) < 0.001 ? "" : "(must be 100%)"}
            </span>
          )}
        </div>

        {isNew ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">Save the wheel details above to start adding boxes.</div>
        ) : loading && !wheel ? (
          <div className="px-6 py-12 text-center text-sm text-gray-500">Loading...</div>
        ) : (
          <div className="px-6 py-5">
            {typeUnsaved && (
              <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm text-amber-800">
                You changed the wheel type to {form.wheelType === "CONTEST" ? "Contest spin" : "Regular spin"} but have not
                saved it. Click "Save details" above first, then the box options will switch to match.
              </p>
            )}
            {isContestWheel && !hasNoneBox && (
              <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm text-amber-800">
                Add one "Better luck next time" box. It is used when a contest has no winners left or the member already won.
              </p>
            )}
            <div className={`grid grid-cols-1 gap-5 ${selected ? "lg:grid-cols-5" : ""}`}>
              {/* BOX LIST */}
              <div className={`space-y-2 ${selected ? "lg:col-span-2" : ""}`}>
                {positions.map((p) => {
                  const s = slotAt(p);
                  const isSel = selected?.position === p;
                  const isWinner = !isContestWheel && winningPositions.includes(p);
                  return (
                    <div
                      key={p}
                      className={`rounded-xl border p-3 flex items-center gap-3 transition ${
                        isSel ? "border-green-600 bg-green-50/50 ring-2 ring-green-600/10" : "border-gray-200"
                      } ${s ? "" : "border-dashed bg-gray-50/50"}`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        isWinner ? "bg-green-600 text-white" : "bg-gray-100 text-gray-600"
                      }`}>
                        {p}
                      </span>

                      {s ? (
                        <>
                          {s.imageUrl ? (
                            <img src={s.imageUrl} alt={s.label} className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 object-cover" />
                          ) : (
                            <div className="h-12 w-12 shrink-0 rounded-lg bg-gray-100 flex items-center justify-center text-xs text-gray-400">—</div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-gray-800 flex items-center gap-2">
                              {s.label}
                              {isWinner && <span className="text-xs font-medium text-green-600 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">Winning</span>}
                              {isContestWheel && (
                                <span className="text-xs font-medium text-purple-700 bg-purple-50 border border-purple-200 rounded-full px-2 py-0.5">
                                  {Number(s.weight)}%
                                </span>
                              )}
                              {!s.isActive && <span className="text-xs font-medium text-gray-400">(inactive)</span>}
                            </p>
                            <p className="truncate text-xs text-gray-500">
                              {slotTypeLabel(s.slotType)} · {slotSummary(s)}
                            </p>
                          </div>
                          <div className="shrink-0 flex gap-3 text-sm">
                            <button
                              type="button"
                              onClick={() => setSelected({ position: p, slot: s })}
                              className="font-medium text-green-700 hover:text-green-900"
                            >
                              {isActive ? "View" : "Edit"}
                            </button>
                            <button
                              type="button"
                              disabled={isActive}
                              onClick={() => deleteSlot(s)}
                              className="font-medium text-red-500 hover:text-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="flex-1 text-sm text-gray-400">Empty box</p>
                          <button
                            type="button"
                            disabled={isActive || typeUnsaved}
                            title={typeUnsaved ? "Save the wheel details first" : ""}
                            onClick={() => setSelected({ position: p, slot: null })}
                            className="shrink-0 rounded-lg border border-green-700 px-3 h-8 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            + Add
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* BOX FORM */}
              {selected && (
                <div className="lg:col-span-3">
                  <div className="lg:sticky lg:top-4">
                    <SlotForm
                      key={`${selected.position}-${selected.slot?.id || "new"}`}
                      wheel={{ id: currentId, slotCount, wheelType: savedType }}
                      position={selected.position}
                      slot={selected.slot}
                      locked={isActive}
                      otherWeightTotal={
                        Math.round(
                          activeSlots
                            .filter((s) => s.id !== selected.slot?.id)
                            .reduce((sum, s) => sum + Number(s.weight || 0), 0) * 1000
                        ) / 1000
                      }
                      onCancel={() => setSelected(null)}
                      onSaved={() => { setSelected(null); refresh(); }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* STEP 3: WINNING POSITIONS (regular) / HOW IT WORKS (contest) */}
      {!isNew && wheel && !isContestWheel && (
        <div className={`${cardCls} mb-5`}>
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-base font-bold text-gray-800">3. Winning boxes</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              The spin will randomly stop on one of these boxes. Green = winning, gray = decorative (spin passes through).
            </p>
          </div>
          <div className="px-6 py-5">
            <WinningPositions
              slotCount={slotCount}
              slots={slots}
              winningPositions={winningPositions}
              onChange={setWinningPositions}
              locked={isActive}
            />
            {!isActive && (
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={saveWinningPositions} disabled={savingWinners} className={btnPrimary}>
                  {savingWinners ? "Saving..." : "Save winning boxes"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {!isNew && wheel && isContestWheel && (
        <div className={`${cardCls} mb-5`}>
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-base font-bold text-gray-800">3. How this contest wheel works</h2>
          </div>
          <div className="px-6 py-5 text-sm text-gray-600 space-y-1.5">
            <p>1. Create a spin contest in Contest management and select one of this wheel's "Contest win" boxes.</p>
            <p>2. Members who pay at least the contest's minimum amount are entered and unlock their spins.</p>
            <p>3. Each spin lands on a box by its probability. A contest box pays only while winners are left and the member has not won, otherwise the member gets "Better luck next time".</p>
            <p>4. Scratch card boxes give the member a contest scratch card.</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function SpinWheel() {
  const navigate = useNavigate();

  const [wheels, setWheels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debouncedSearch, statusFilter, typeFilter]);

  const getWheels = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api(
        "spin-wheel-list",
        { search: debouncedSearch, status: statusFilter, wheelType: typeFilter, page, limit: 20 },
        navigate
      );
      if (!data) return;
      if (data.success) {
        setWheels(data.data || []);
        setPagination(data.pagination);
      } else toast.error(data.message || "Failed to load spin wheels");
    } catch (err) {
      console.error(err);
      toast.error("Failed to load spin wheels");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, typeFilter, page, navigate]);

  useEffect(() => { getWheels(); }, [getWheels]);

  const hasFilters = search || statusFilter || typeFilter;

  const toggleStatus = async (w) => {
    const next = w.status === "active" ? "inactive" : "active";
    try {
      const data = await api("spin-wheel-status", { id: w.id, status: next }, navigate);
      if (!data) return;
      if (data.success) { toast.success(`Wheel is now ${next}`); getWheels(); }
      else toast.error(data.message || "Failed to update status");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  const handleDelete = async (w) => {
    if (!window.confirm(`Delete "${w.name}" and all its boxes? This cannot be undone.`)) return;
    try {
      const data = await api("spin-wheel-delete", { id: w.id }, navigate);
      if (!data) return;
      if (data.success) { toast.success("Wheel deleted"); getWheels(); }
      else toast.error(data.message || "Failed to delete");
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    }
  };

  if (editor) {
    return (
      <WheelEditor
        key={editor.id || "new"}
        wheelId={editor.id}
        onBack={() => { setEditor(null); getWheels(); }}
        onChanged={getWheels}
      />
    );
  }

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-[26px] font-bold text-green-700">Spin Wheel</h1>
          <p className="mt-1 text-sm text-gray-500">
            Set up a regular or contest wheel, fill its boxes, then activate it. One regular and one contest wheel can run at the same time.
          </p>
        </div>
        <button type="button" onClick={() => setEditor({ id: null })} className={btnPrimary}>+ Add Spin Wheel</button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <input
            type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name" className={`${inputCls} max-w-xs`}
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${inputCls} max-w-[160px]`}>
            <option value="">All types</option>
            <option value="REGULAR">Regular</option>
            <option value="CONTEST">Contest</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} max-w-[160px]`}>
            <option value="">All status</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setSearch(""); setStatusFilter(""); setTypeFilter(""); }}
              className="text-sm font-medium text-gray-500 hover:text-gray-800"
            >
              Clear filters
            </button>
          )}
          <span className="ml-auto text-xs text-gray-500">{pagination.total} wheel{pagination.total === 1 ? "" : "s"}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-6 py-3">Wheel</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Boxes</th>
                <th className="px-4 py-3">Winning Boxes</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && wheels.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-gray-500">Loading...</td></tr>
              )}
              {!loading && wheels.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-gray-500">
                  {hasFilters ? "No spin wheels match your filters." : "No spin wheels yet."}
                </td></tr>
              )}
              {wheels.map((w) => {
                const live = w.status === "active";
                const canToggle = live || w.isReady;
                const isContest = w.wheelType === "CONTEST";
                const particular = w.validityType === "PARTICULAR" && w.startDate && w.endDate;
                return (
                  <tr key={w.id} className={`hover:bg-gray-50/60 ${loading ? "opacity-60" : ""}`}>
                    <td className="px-6 py-3">
                      <button type="button" onClick={() => setEditor({ id: w.id })} className="flex items-center gap-3 text-left">
                        {w.imageUrl ? (
                          <img src={w.imageUrl} alt={w.name} className="h-11 w-11 rounded-lg border border-gray-200 object-cover" />
                        ) : (
                          <div className="h-11 w-11 rounded-lg bg-gray-100" />
                        )}
                        <div>
                          <p className="font-semibold text-gray-800 hover:text-green-700">{w.name}</p>
                          {w.description && <p className="text-xs text-gray-500 line-clamp-1 max-w-[220px]">{w.description}</p>}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <TypeBadge type={w.wheelType} />
                      {isContest && w.spinsPerMember != null && (
                        <p className="text-xs text-gray-500 mt-1">
                          {w.spinsPerMember} spin{Number(w.spinsPerMember) === 1 ? "" : "s"} / member
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {w.slotsFilled} / {w.slotCount}
                      {w.slotsFilled < w.slotCount && <p className="text-xs font-medium text-amber-600">Incomplete</p>}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {isContest ? (
                        <span className="text-xs text-gray-400">By probability</span>
                      ) : w.winningPositions?.length > 0 ? (
                        <span className="text-green-700 font-medium">Box {w.winningPositions.join(", ")}</span>
                      ) : (
                        <span className="text-amber-600 text-xs">None selected</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {particular ? (
                        <>
                          <p>{formatDate(w.startDate)}</p>
                          <p className="text-xs text-gray-500">to {formatDate(w.endDate)}</p>
                          {new Date(w.endDate) < new Date() && <p className="text-xs font-medium text-red-500">Ended</p>}
                        </>
                      ) : (
                        <p>All time</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button" role="switch" aria-checked={live}
                          disabled={!canToggle}
                          title={
                            !canToggle
                              ? isContest
                                ? "Fill all boxes, total 100% probability and add a 'Better luck next time' box to activate"
                                : "Fill all boxes and select winning boxes to activate"
                              : ""
                          }
                          onClick={() => toggleStatus(w)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${live ? "bg-green-600" : "bg-gray-300"}`}
                        >
                          <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${live ? "translate-x-5" : "translate-x-0.5"}`} />
                        </button>
                        <StatusBadge status={w.status} />
                      </div>
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setEditor({ id: w.id })} className="text-sm font-medium text-green-700 hover:text-green-900 mr-4">
                        Manage
                      </button>
                      <button type="button" onClick={() => handleDelete(w)} className="text-sm font-medium text-red-500 hover:text-red-700">
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">Previous</button>
              <button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)} className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}