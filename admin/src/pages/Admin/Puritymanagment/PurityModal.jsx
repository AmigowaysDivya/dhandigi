import { useEffect, useState } from "react";
import { X, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

const GOLD_PURITIES   = ["24K", "22K", "18K", "14K", "9K"];
const SILVER_PURITIES = ["Pure Silver", "Sterling"];

const PURITY_VALUES = {
  "24K": "99.99", "22K": "91.67", "18K": "75.00",
  "14K": "58.33", "9K": "37.50",
  "Pure Silver": "99.90", "Sterling": "92.50",
};

function getPurities(metal) {
  return metal === "gold" ? GOLD_PURITIES : SILVER_PURITIES;
}

function emptyForm() {
  return {
    metalType:   "gold",
    purityName:  "24K",
    purityValue: "99.99",
    karatLabel:  "24K",
    sortOrder:   "",
    status:      "active",
  };
}

function formFromRow(row) {
  return {
    metalType:   row.metalType,
    purityName:  row.purityName,
    purityValue: row.purityValue,
    karatLabel:  row.karatLabel ?? "",
    sortOrder:   row.sortOrder ?? "",
    status:      row.status,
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

function Select({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

function ToggleSwitch({ checked, onChange }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent
          transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-green-500/40
          ${checked ? "bg-green-600" : "bg-gray-300"}`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md
            transform transition-transform duration-200
            ${checked ? "translate-x-5" : "translate-x-0"}`}
        />
      </button>
      <span className={`text-sm font-medium ${checked ? "text-green-700" : "text-gray-500"}`}>
        {checked ? "Active" : "Inactive"}
      </span>
    </div>
  );
}

export default function PurityModal({ open, onClose, isEdit, data, onSuccess }) {
  const [form,   setForm]   = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState(null);

  useEffect(() => {
    if (open) {
      setForm(isEdit && data ? formFromRow(data) : emptyForm());
      setError(null);
    }
  }, [open, isEdit, data]);

  const set = (patch) => {
    setForm((f) => {
      const next = { ...f, ...patch };
      if (patch.metalType) {
        const purities     = getPurities(patch.metalType);
        next.purityName    = purities[0];
        next.purityValue   = PURITY_VALUES[purities[0]] ?? "";
        next.karatLabel    = patch.metalType === "gold" ? purities[0] : "";
      }
      if (patch.purityName) {
        next.purityValue   = PURITY_VALUES[patch.purityName] ?? f.purityValue;
        next.karatLabel    = next.metalType === "gold" ? patch.purityName : "";
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const token = localStorage.getItem("token");
    if (!token) { toast.error("Session expired."); return; }

    const endpoint = isEdit ? "purity-update" : "purity-create";
    const payload  = {
      ...(isEdit && { id: data.id }),
      metalType:   form.metalType,
      purityName:  form.purityName,
      purityValue: form.purityValue,
      karatLabel:  form.karatLabel || null,
      sortOrder:   form.sortOrder  || null,
      status:      form.status,
    };

    try {
      const res  = await fetch(GetbaseUrl_Url(endpoint), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json?.message || "Could not save.");
        return;
      }

      toast.success(isEdit ? "Purity updated." : "Purity created.");
      onSuccess?.();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const purities = getPurities(form.metalType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">

        {/* header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Purity" : "Add Purity"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {isEdit ? "Update purity details below." : "Add a new gold or silver purity type."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="size-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition"
          >
            <X size={14} />
          </button>
        </div>

        {/* body */}
        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">

          <Field label="Metal Type">
            <Select
              value={form.metalType}
              onChange={(v) => set({ metalType: v })}
              options={[
                { value: "gold",   label: "Gold"   },
                { value: "silver", label: "Silver" },
              ]}
            />
          </Field>

          <Field label="Purity Name">
            <Select
              value={form.purityName}
              onChange={(v) => set({ purityName: v })}
              options={purities.map((p) => ({ value: p, label: p }))}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Purity Value (%)" hint="Auto-filled, editable">
              <Input
                type="text"
                value={form.purityValue}
                onChange={(e) => set({ purityValue: e.target.value })}
                placeholder="e.g. 99.99"
                required
              />
            </Field>
            <Field label="Karat Label" hint="Gold only">
              <Input
                type="text"
                value={form.karatLabel}
                onChange={(e) => set({ karatLabel: e.target.value })}
                placeholder="e.g. 24K"
              />
            </Field>
          </div>

          <Field label="Sort Order" hint="Controls display order">
            <Input
              type="number"
              min="1"
              value={form.sortOrder}
              onChange={(e) => set({ sortOrder: e.target.value })}
              placeholder="e.g. 1"
            />
          </Field>

          <Field label="Status">
            <ToggleSwitch
              checked={form.status === "active"}
              onChange={(v) => set({ status: v ? "active" : "inactive" })}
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
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold
                bg-green-800 hover:bg-green-900 text-white disabled:opacity-50 transition"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {isEdit ? "Save Changes" : "Add Purity"}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm border border-gray-200
                hover:bg-gray-50 text-gray-600 disabled:opacity-50 transition"
            >
              <X size={14} /> Cancel
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}