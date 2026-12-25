import { useEffect, useState, useMemo } from "react";
import { X, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { GetbaseUrl_Url } from "../../api/Urls";
import { toast } from "sonner";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

const PERIOD_UNIT_OPTIONS = [
  { value: "day", label: "Day(s)" },
  { value: "week", label: "Week(s)" },
  { value: "month", label: "Month(s)" },
];

const PLAN_TYPE_OPTIONS = [
  { value: "standard", label: "Standard" },
  { value: "subscription", label: "Subscription" },
];

const PLAN_MODE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "amount", label: "Cash" },
  { value: "weight", label: "Weight" },
];
const SIP_FREQUENCY_OPTIONS = [
  { value: "day",   label: "Daily"   },
  { value: "week",  label: "Weekly"  },
  { value: "month", label: "Monthly" },
];

function emptyForm() {
  return {
    metal_type: "gold",
    plan_type: "standard",
    plan_mode: "amount",
    plan_name: "",
    subscription_period_value: 1,
    subscription_period_unit: "year",
     sip_frequency: "day",   
    amount_from: "",
    amount_to: "",
    quick_amounts: "",
    popular_amounts: [], 
    weight_from: "",
    weight_to: "",
    quick_weights: "",
    purities: [],
    status: "unpublished",
  };
}

function formFromPlan(plan) {
  return {
    metal_type: plan.metalType,
    plan_type: plan.planType ?? "standard",
    plan_mode: plan.planMode ?? "amount",
    plan_name: plan.planName,
    subscription_period_value: plan.subscriptionPeriodValue,
    subscription_period_unit: plan.subscriptionPeriodUnit,
     sip_frequency:             plan.sipFrequency ?? "day",   // ← NEW
    amount_from: plan.amountFrom,
    amount_to: plan.amountTo,
    quick_amounts: Array.isArray(plan.quickAmounts)
      ? plan.quickAmounts.join(",")
      : (plan.quickAmounts ?? ""),
    weight_from: plan.weightFrom ?? "",
    weight_to: plan.weightTo ?? "",
    quick_weights: Array.isArray(plan.quickWeights)
      ? plan.quickWeights.join(",")
      : (plan.quickWeights ?? ""),
      popular_amounts: Array.isArray(plan.popularAmounts)
  ? plan.popularAmounts.map(String)
  : [],
    purities: plan.purities ?? [],
    status: plan.status,
  };
}

function Field({ label, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-gray-400">{hint}</p>}
    </div>
  );
}

function Input({ className = "", ...props }) {
  return (
    <input
      {...props}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500
        disabled:opacity-50 ${className}`}
    />
  );
}

function Select({ value, onChange, options, className = "" }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500 ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  labelOn = "Published",
  labelOff = "Unpublished",
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent
          transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-green-500/40
          ${checked ? "bg-green-600" : "bg-gray-300"}`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md
            transform transition-transform duration-200 ease-in-out
            ${checked ? "translate-x-5" : "translate-x-0"}`}
        />
      </button>
      <span
        className={`text-sm font-medium ${checked ? "text-green-700" : "text-gray-500"}`}
      >
        {checked ? labelOn : labelOff}
      </span>
    </div>
  );
}

// ── Purity Multi Select ───────────────────────────────────────────────────────
function PurityMultiSelect({ metalType, selected, onChange }) {
  const [purities, setPurities] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!metalType) return;
    let cancelled = false;
    setLoading(true);
    const token = localStorage.getItem("token");
    fetch(GetbaseUrl_Url("purity-list"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ metal_type: metalType, status: "active" }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled) setPurities(json.data || []);
      })
      .catch(() => {
        if (!cancelled) setPurities([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [metalType]);

  const toggle = (purityName) => {
    if (selected.includes(purityName)) {
      onChange(selected.filter((p) => p !== purityName));
    } else {
      onChange([...selected, purityName]);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-400 py-2">
        <Loader2 size={12} className="animate-spin" /> Loading purities...
      </div>
    );
  }

  if (!purities.length) {
    return (
      <p className="text-xs text-gray-400 py-2">
        No purities found for selected metal.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {purities.map((p) => {
        const isSelected = selected.includes(p.purityName);
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => toggle(p.purityName)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition
              ${
                isSelected
                  ? "bg-green-700 text-white border-green-700"
                  : "bg-gray-50 text-gray-600 border-gray-200 hover:border-green-400 hover:text-green-700"
              }`}
          >
            {p.karatLabel || p.purityName}
          </button>
        );
      })}
    </div>
  );
}

export default function PlanModal({
  open,
  onClose,
  isEdit,
  data: plan,
  onSuccess,
}) {
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [chipInput, setChipInput] = useState({
    amount: "",
    weight: "",
  });

  useEffect(() => {
    if (open) {
      setForm(isEdit && plan ? formFromPlan(plan) : emptyForm());
      setError(null);
      setChipInput({ amount: "", weight: "" });
    }
  }, [open, isEdit, plan]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const quickField =
    form.plan_mode === "weight" && form.plan_type === "standard"
      ? "quick_weights"
      : "quick_amounts";

  const addChip = (raw, field = quickField) => {
    const val = String(raw).trim();
    const num = Number(val);
    const isWeight = field === "quick_weights";

    if (!val || isNaN(num)) return;

    // validate against the plan's own from/to range
    const fromVal = Number(isWeight ? form.weight_from : form.amount_from);
    const toVal = Number(isWeight ? form.weight_to : form.amount_to);

    if (!form.amount_from && !form.weight_from) {
      // no range set yet — nothing to validate against
    }

    if (
      (isWeight ? form.weight_from !== "" : form.amount_from !== "") &&
      num < fromVal
    ) {
      toast.error(
        `Value must be at least ${fromVal}${isWeight ? "g" : ""} (From value).`,
      );
      return;
    }

    if (
      (isWeight ? form.weight_to !== "" : form.amount_to !== "") &&
      num > toVal
    ) {
      toast.error(
        `Value must not exceed ${toVal}${isWeight ? "g" : ""} (To value).`,
      );
      return;
    }

    const existing = form[field]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (existing.includes(val)) return;

    const updated = [...existing, val].join(",");
    set({ [field]: updated });

    setChipInput((prev) =>
      field === "quick_amounts"
        ? { ...prev, amount: "" }
        : { ...prev, weight: "" },
    );
  };

const removeChip = (chip, field = quickField) => {
  const updated = form[field]
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== chip)
    .join(",");

  set({
    [field]: updated,
    // ← NEW: if a quick_amount is removed, drop it from popular too
    ...(field === "quick_amounts" && {
      popular_amounts: form.popular_amounts.filter((p) => p !== chip),
    }),
  });
};

  const handleChipKeyDown = (e, field = quickField) => {
    const inputValue =
      field === "quick_amounts" ? chipInput.amount : chipInput.weight;

    if (["Enter", ",", " "].includes(e.key)) {
      e.preventDefault();
      addChip(inputValue, field);
    }

    if (e.key === "Backspace" && inputValue === "") {
      const chips = form[field]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      if (chips.length > 0) {
        removeChip(chips[chips.length - 1], field);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Session expired. Please log in again.");
      return;
    }

    setSaving(true);

    const device_diagnostics_info = await getDeviceDiagnosticsInfo();

    const endpoint = isEdit ? "plan-update" : "plan-create";
    const payload = {
      ...(isEdit && { id: plan.id }),
      metal_type: form.metal_type,
      plan_type: form.plan_type,
      plan_mode: form.plan_type === "standard" ? form.plan_mode : "amount",
      plan_name: form.plan_name,
      subscription_period_value:
        form.plan_type === "subscription"
          ? Number(form.subscription_period_value)
          : null,
      subscription_period_unit:
        form.plan_type === "subscription"
          ? form.subscription_period_unit
          : null,
      amount_from:
        form.plan_mode === "amount" ||
        form.plan_mode === "all" ||
        form.plan_type === "subscription"
          ? Number(form.amount_from || 0)
          : 0,
      amount_to:
        form.plan_mode === "amount" ||
        form.plan_mode === "all" ||
        form.plan_type === "subscription"
          ? Number(form.amount_to || 0)
          : 0,
      quick_amounts:
        form.plan_mode === "amount" ||
        form.plan_mode === "all" ||
        form.plan_type === "subscription"
          ? form.quick_amounts
          : "",
      weight_from:
        form.plan_type === "standard" &&
        (form.plan_mode === "weight" || form.plan_mode === "all")
          ? Number(form.weight_from || 0)
          : 0,
      weight_to:
        form.plan_type === "standard" &&
        (form.plan_mode === "weight" || form.plan_mode === "all")
          ? Number(form.weight_to || 0)
          : 0,
      quick_weights:
        form.plan_type === "standard" &&
        (form.plan_mode === "weight" || form.plan_mode === "all")
          ? form.quick_weights
          : "",
          popular_amounts:
  form.plan_mode === "amount" ||
  form.plan_mode === "all" ||
  form.plan_type === "subscription"
    ? form.popular_amounts.map(Number)   // ← NEW
    : [],
      purities: form.purities,
      status: form.status,
      device_diagnostics_info
    };

    try {
      const res = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(
          json?.errors?.join(", ") || json?.message || "Could not save plan.",
        );
        return;
      }

      toast.success(
        isEdit ? "Plan updated successfully." : "Plan created successfully.",
      );
      onSuccess?.();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handlePlanModeChange = (v) => {
    set({
      plan_mode: v,
      // clear amount side when switching away from it
      ...(v === "weight" && {
        amount_from: "",
        amount_to: "",
        quick_amounts: "",
      }),
      // clear weight side when switching away from it
      ...(v === "amount" && {
        weight_from: "",
        weight_to: "",
        quick_weights: "",
      }),
      // "all" keeps both — nothing to clear
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Plan" : "Add Plan"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {isEdit
                ? "Update the plan details below."
                : "Configure a new digital gold/silver plan."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="size-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">
          <Field label="Metal">
            <Select
              value={form.metal_type}
              onChange={(v) => set({ metal_type: v, purities: [] })}
              options={[
                { value: "gold", label: "Gold" },
                { value: "silver", label: "Silver" },
              ]}
            />
          </Field>

          <Field label="Plan Name">
            <Input
              value={form.plan_name}
              onChange={(e) => set({ plan_name: e.target.value })}
              placeholder="e.g. Daily, Monthly"
              required
            />
          </Field>

          <Field label="Plan Type">
            <Select
              value={form.plan_type}
              onChange={(v) =>
                set({
                  plan_type: v,
                  plan_mode: v === "standard" ? form.plan_mode : "amount",
                  ...(v === "subscription" && {
                    weight_from: "",
                    weight_to: "",
                    quick_weights: "",
                  }),
                })
              }
              options={PLAN_TYPE_OPTIONS}
            />
          </Field>

          {form.plan_type === "standard" && (
            <Field label="Plan Mode">
              <Select
                value={form.plan_mode}
                onChange={handlePlanModeChange}
                options={PLAN_MODE_OPTIONS}
              />
            </Field>
          )}

          {form.plan_type === "subscription" && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 flex flex-col gap-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500">
                Subscription Settings
              </p>
              <Field label="Subscription Period">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    value={form.subscription_period_value}
                    onChange={(e) =>
                      set({ subscription_period_value: e.target.value })
                    }
                    onWheel={(e) => e.currentTarget.blur()}
                    min="1"
                    required
                  />
                  <Select
                    value={form.subscription_period_unit}
                    onChange={(v) => set({ subscription_period_unit: v })}
                    options={PERIOD_UNIT_OPTIONS}
                  />
                </div>
              </Field>
               <Field label="SIP Frequency" hint="How often the automatic debit runs">
      <Select
        value={form.sip_frequency}
        onChange={(v) => set({ sip_frequency: v })}
        options={SIP_FREQUENCY_OPTIONS}
      />
    </Field>
            </div>
          )}

          {/* ── Purity Multi Select ── */}
          <Field
            label="Purities"
            hint="Select one or more purities for this plan"
          >
            <PurityMultiSelect
              metalType={form.metal_type}
              selected={form.purities}
              onChange={(purities) => set({ purities })}
            />
          </Field>

          {/* AMOUNT FIELDS */}
          {(form.plan_type === "subscription" ||
            form.plan_mode === "amount" ||
            form.plan_mode === "all") && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount From (₹)">
                <Input
                  type="number"
                  value={form.amount_from}
                  onChange={(e) => set({ amount_from: e.target.value })}
                  placeholder="0"
                  onWheel={(e) => e.currentTarget.blur()}
                  min="1"
                  required
                />
              </Field>

              <Field label="Amount To (₹)">
                <Input
                  type="number"
                  value={form.amount_to}
                  onChange={(e) => set({ amount_to: e.target.value })}
                  placeholder="0"
                  onWheel={(e) => e.currentTarget.blur()}
                  min="1"
                  required
                />
              </Field>
            </div>
          )}

          {/* WEIGHT FIELDS */}
          {form.plan_type === "standard" &&
            (form.plan_mode === "weight" || form.plan_mode === "all") && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Weight From (g)">
                  <Input
                    type="number"
                    step="0.001"
                    value={form.weight_from}
                    onChange={(e) => set({ weight_from: e.target.value })}
                    placeholder="0.000"
                    onWheel={(e) => e.currentTarget.blur()}
                    min="0.001"
                    required
                  />
                </Field>

                <Field label="Weight To (g)">
                  <Input
                    type="number"
                    step="0.001"
                    value={form.weight_to}
                    onChange={(e) => set({ weight_to: e.target.value })}
                    placeholder="0.000"
                    onWheel={(e) => e.currentTarget.blur()}
                    min="0.001"
                    required
                  />
                </Field>
              </div>
            )}

          {/* =========================================================
              QUICK PLAN AMOUNTS
          ========================================================= */}

          {(form.plan_mode === "amount" ||
            form.plan_type === "subscription" ||
            form.plan_mode === "all") && (
            <Field
              label="Quick Plan Amounts (₹)"
              hint={`Enter a value between ₹${form.amount_from || 0} and ₹${form.amount_to || 0}`}
            >
              <div
                className="min-h-[2.5rem] w-full rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 flex flex-wrap gap-1.5 items-center focus-within:ring-2 focus-within:ring-green-500/40 focus-within:border-green-500 cursor-text"
                onClick={() =>
                  document.getElementById("amount-chip-input").focus()
                }
              >
                {form.quick_amounts
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((c) => (
                    <span
                      key={c}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-800 border border-green-200"
                    >
                      ₹{c}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeChip(c, "quick_amounts");
                        }}
                        className="text-green-600 hover:text-green-900"
                      >
                        ×
                      </button>
                    </span>
                  ))}

                <input
                  id="amount-chip-input"
                  type="number"
                  value={chipInput.amount}
                  disabled={!form.amount_from || !form.amount_to}
                  onChange={(e) => {
                    const value = e.target.value;

                    if (value === "" || Number(value) >= 1) {
                      setChipInput((prev) => ({
                        ...prev,
                        amount: value,
                      }));
                    }
                  }}
                  onKeyDown={(e) => handleChipKeyDown(e, "quick_amounts")}
                  onBlur={() => addChip(chipInput.amount, "quick_amounts")}
                  onWheel={(e) => e.currentTarget.blur()}
                  placeholder="e.g. 100"
                  min="1"
                  className="
                    flex-1 min-w-[80px] h-6
                    bg-transparent
                    text-sm
                    outline-none
                    placeholder:text-gray-400
                    [&::-webkit-inner-spin-button]:appearance-none
                    [&::-webkit-outer-spin-button]:appearance-none
                    [appearance:textfield]
                  "
                />
              </div>
            </Field>
          )}
{(form.plan_mode === "amount" ||
            form.plan_type === "subscription" ||
            form.plan_mode === "all") && (
            <Field
              label="Popular Amounts (₹)"
              hint="Click to mark which quick amounts are popular"
            >
              {(() => {
                const quickChips = form.quick_amounts
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);

                const togglePopular = (val) => {
                  set({
                    popular_amounts: form.popular_amounts.includes(val)
                      ? form.popular_amounts.filter((p) => p !== val)
                      : [...form.popular_amounts, val],
                  });
                };

                if (quickChips.length === 0) {
                  return (
                    <p className="text-[11px] text-gray-400 py-1 italic">
                      Add quick amounts above first — then mark which ones are popular.
                    </p>
                  );
                }

                return (
                  <div className="flex flex-wrap gap-2">
                    {quickChips.map((chip) => {
                      const isPopular = form.popular_amounts.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => togglePopular(chip)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition-all
                            ${isPopular
                              ? "bg-amber-400 text-amber-900 border-amber-400 shadow-sm"
                              : "bg-gray-50 text-gray-500 border-gray-200 hover:border-amber-300 hover:text-amber-600"
                            }`}
                        >
                          {isPopular && (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.37 2.448a1 1 0 00-.364 1.118l1.286 3.957c.3.921-.755 1.688-1.54 1.118L10 14.347l-3.37 2.448c-.784.57-1.838-.197-1.539-1.118l1.286-3.957a1 1 0 00-.364-1.118L2.643 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69l1.286-3.957z" />
                            </svg>
                          )}
                          ₹{chip}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </Field>
          )}
          {/* =========================================================
              QUICK PLAN WEIGHT
          ========================================================= */}

          {(form.plan_mode === "weight" || form.plan_mode === "all") &&
            form.plan_type === "standard" && (
              <Field
                label="Quick Plan Weight (g)"
                hint={`Enter a value between ${form.weight_from || 0}g and ${form.weight_to || 0}g`}
              >
                <div
                  className="min-h-[2.5rem] w-full rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 flex flex-wrap gap-1.5 items-center focus-within:ring-2 focus-within:ring-green-500/40 focus-within:border-green-500 cursor-text"
                  onClick={() =>
                    document.getElementById("weight-chip-input").focus()
                  }
                >
                  {form.quick_weights
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-green-100 text-green-800 border border-green-200"
                      >
                        {c}g
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeChip(c, "quick_weights");
                          }}
                          className="text-green-600 hover:text-green-900"
                        >
                          ×
                        </button>
                      </span>
                    ))}

                  <input
                    id="weight-chip-input"
                    type="number"
                    step="0.001"
                    value={chipInput.weight}
                    onChange={(e) => {
                      const value = e.target.value;

                      if (value === "" || Number(value) >= 0) {
                        setChipInput((prev) => ({
                          ...prev,
                          weight: value,
                        }));
                      }
                    }}
                    onKeyDown={(e) => handleChipKeyDown(e, "quick_weights")}
                    onBlur={() => addChip(chipInput.weight, "quick_weights")}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="e.g. 1.000"
                    min="0.001"
                    className="
            flex-1 min-w-[80px] h-6
            bg-transparent
            text-sm
            outline-none
            placeholder:text-gray-400
            [&::-webkit-inner-spin-button]:appearance-none
            [&::-webkit-outer-spin-button]:appearance-none
            [appearance:textfield]
          "
                  />
                </div>
              </Field>
            )}

          <Field label="Status">
            <ToggleSwitch
              checked={form.status === "published"}
              onChange={(val) =>
                set({ status: val ? "published" : "unpublished" })
              }
            />
          </Field>

          {error && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="flex-none" />
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold bg-green-800 hover:bg-green-900 text-white disabled:opacity-50 transition"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              {isEdit ? "Save Changes" : "Add Plan"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm border border-gray-200 hover:bg-gray-50 text-gray-600 disabled:opacity-50 transition"
            >
              <X size={14} /> Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
