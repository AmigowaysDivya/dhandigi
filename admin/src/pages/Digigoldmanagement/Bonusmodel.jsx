import { useEffect, useState } from "react";
import { X, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { GetbaseUrl_Url } from "../../api/Urls";
import { toast } from "sonner";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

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

function Input({ className = "", onWheel, ...props }) {
  return (
    <input
      {...props}
      onWheel={
        props.type === "number" ? (e) => e.currentTarget.blur() : onWheel
      }
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500
        disabled:opacity-50
        [&::-webkit-inner-spin-button]:appearance-none
        [&::-webkit-outer-spin-button]:appearance-none
        ${className}`}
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

function ToggleSwitch({ checked, onChange, colorClass = "bg-green-600", ringClass = "focus:ring-green-500/40" }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent
          transition-colors duration-200 focus:outline-none focus:ring-2 ${ringClass}
          ${checked ? colorClass : "bg-gray-300"}`}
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

export default function BonusModal({ open, onClose, isEdit, data, onSuccess }) {
  const [form, setForm] = useState({
    label: "",
    description: "",
    metalType: "gold",
    minimumOrderAmount: "",
    bonusAmount: "",
    fromDate: "",
    toDate: "",
    isCumulative: false,
    taxFree: false,
    status: "Active",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      if (isEdit && data) {
        setForm({
          label: data.label || "",
          description: data.description || "",
          metalType: data.metalType || "gold",
          minimumOrderAmount: data.minimumOrderAmount || "",
          bonusAmount: data.bonusAmount || "",
          fromDate: data.fromDate || "",
          toDate: data.toDate || "",
          isCumulative: data.isCumulative || false,
          taxFree: data.taxFree || false,
          status: data.status || "Active",
        });
      } else {
        setForm({
          label: "",
          description: "",
          metalType: "gold",
          minimumOrderAmount: "",
          bonusAmount: "",
          fromDate: "",
          toDate: "",
          isCumulative: false,
          taxFree: false,
          status: "Active",
        });
      }
      setError(null);
    }
  }, [open, isEdit, data]);

  const updateForm = (patch) => setForm((f) => ({ ...f, ...patch }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      form.minimumOrderAmount === "" ||
      form.bonusAmount === "" ||
      form.fromDate === "" ||
      form.toDate === ""
    ) {
      toast.error("Please fill all required fields.");
      return;
    }

    if (Number(form.minimumOrderAmount) <= 0) {
      toast.error("Minimum Order Amount must be greater than 0.");
      return;
    }

    if (Number(form.bonusAmount) <= 0) {
      toast.error("Bonus Amount must be greater than 0.");
      return;
    }

    if (form.toDate <= form.fromDate) {
      toast.error("To Date must be greater than From Date.");
      return;
    }

    setSaving(true);
    setError(null);
    const token = localStorage.getItem("token");
    const device_diagnostics_info = getDeviceDiagnosticsInfo();
    const endpoint = isEdit ? "bonus-settings-update" : "bonus-settings-create";

    const payload = {
      ...(isEdit && { id: data.id }),
      ...form,
      device_diagnostics_info
    };

    try {
      const res = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message || "Could not save.");
        return;
      }
      toast.success(isEdit ? "Bonus updated." : "Bonus created.");
      onSuccess?.();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Bonus Offer" : "Add Bonus Offer"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Configure reward amounts based on order value.
            </p>
          </div>
          <button onClick={onClose} className="size-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition">
            <X size={14} />
          </button>
        </div>

        {/* body */}
        <form onSubmit={handleSubmit} className="px-5 py-4 flex flex-col gap-4">
          <Field label="Label" hint="Enter the offer name">
            <Input type="text" value={form.label} onChange={(e) => updateForm({ label: e.target.value })} required />
          </Field>
          <Field label="Metal Type">
            <Select
              value={form.metalType}
              onChange={(v) => updateForm({ metalType: v })}
              options={[
                { value: "gold", label: "Gold" },
                { value: "silver", label: "Silver" },
                { value: "all", label: "All" },
              ]}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Min Order (₹)" hint="Amount required to trigger">
              <Input
                type="number"
                value={form.minimumOrderAmount}
                onChange={(e) => updateForm({ minimumOrderAmount: e.target.value })}
                placeholder="Enter Min Order"
                required />
            </Field>
            <Field label="Bonus Amount (₹)" hint="Amount to give">
              <Input
                type="number"
                min="0"
                step="1"
                value={form.bonusAmount}
                onChange={(e) =>
                  updateForm({ bonusAmount: e.target.value })
                }
                disabled={form.taxFree}
                required={!form.taxFree}
                placeholder={form.taxFree ? "0" : "Enter bonus amount"}
              />
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="taxFree"
              type="checkbox"
              checked={form.taxFree}
              onChange={(e) => {
                const checked = e.target.checked;

                updateForm({
                  taxFree: checked,
                  bonusAmount: checked ? "0" : "",
                });
              }}
              className="h-4 w-4 rounded border-gray-300 text-green-700 focus:ring-green-500"
            />

            <label
              htmlFor="taxFree"
              className="text-sm font-medium text-gray-700 cursor-pointer"
            >
              Tax Free
            </label>

            <span className="text-xs text-gray-400">
              No bonus amount will be applied
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="From Date">
              <Input
                type="date"
                min={new Date().toISOString().split("T")[0]}
                value={form.fromDate}
                onChange={(e) => {
                  updateForm({
                    fromDate: e.target.value,
                    // Clear To Date if it becomes invalid
                    toDate:
                      form.toDate && form.toDate > e.target.value
                        ? form.toDate
                        : "",
                  });
                }}
                required
              />
            </Field>

            <Field label="To Date">
              <Input
                type="date"
                min={
                  form.fromDate
                    ? new Date(
                      new Date(form.fromDate).getTime() + 24 * 60 * 60 * 1000
                    )
                      .toISOString()
                      .split("T")[0]
                    : new Date().toISOString().split("T")[0]
                }
                value={form.toDate}
                onChange={(e) => updateForm({ toDate: e.target.value })}
                required
                disabled={!form.fromDate}
              />
            </Field>
          </div>

          {/* <div className="bg-blue-50/50 border border-blue-100 p-3 rounded-xl gap-3 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Cumulative Bonus</span>
              <button
                type="button"
                onClick={() => updateForm({ isCumulative: !form.isCumulative })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent
                  transition-colors duration-200 ${form.isCumulative ? "bg-blue-600" : "bg-gray-300"}`}
              >
                <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md transform transition-transform duration-200
                  ${form.isCumulative ? "translate-x-5" : "translate-x-0"}`}
                />
              </button>
            </div>
            <p className={`text-[11px] leading-relaxed ${form.isCumulative ? "text-blue-700" : "text-gray-500"}`}>
              {form.isCumulative 
                ? "ON: Each tier gives its own bonus — e.g., ₹1000→₹100, ₹2000→₹200" 
                : "OFF: Only the base bonus applies regardless of how high the order is."}
            </p>
          </div> */}

          <Field label="Status">
            <ToggleSwitch checked={form.status === "Active"} onChange={(v) => updateForm({ status: v ? "Active" : "Inactive" })} />
          </Field>
          <Field
            label="Description"
            hint="Enter a short description for this bonus offer"
          >
            <textarea
              value={form.description}
              onChange={(e) =>
                updateForm({ description: e.target.value })
              }
              rows={3}
              placeholder="Enter bonus description"
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm resize-none
                focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500"
            />
          </Field>

          {error && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="flex-none" /> {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold bg-green-800 hover:bg-green-900 text-white disabled:opacity-50 transition"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {isEdit ? "Save Changes" : "Add Bonus"}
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