import { useEffect, useState } from "react";
import { X, Loader2, CheckCircle2, AlertTriangle, Upload, Trash2 } from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const PIN_API_URL = "https://api.postalpincode.in/pincode";

const getInitialBusinessHours = () =>
  DAYS.map((day) => ({
    day,
    closed: day !== "Monday",
    slots: [{ open: "09:00 AM", close: "06:00 PM" }],
  }));

function formatTime12Hour(time) {
  if (!time) return "09:00 AM";
  const str = String(time).trim();
  const match12 = str.match(/^(0?[1-9]|1[0-2]):([0-5][0-9])\s*(AM|PM)$/i);
  if (match12) {
    return `${match12[1].padStart(2, "0")}:${match12[2]} ${match12[3].toUpperCase()}`;
  }
  return str;
}

function normalizeHoursFromBackend(hours) {
  let parsed = hours;
  try {
    if (typeof hours === "string") parsed = JSON.parse(hours);
  } catch {
    parsed = [];
  }
  if (!Array.isArray(parsed)) parsed = [];

  return DAYS.map((dayName) => {
    const existing = parsed.find(
      (item) => String(item?.day || "").toLowerCase() === dayName.toLowerCase()
    );
    if (!existing) {
      return {
        day: dayName,
        closed: true,
        slots: [{ open: "09:00 AM", close: "06:00 PM" }],
      };
    }
    return {
      day: dayName,
      closed: false,
      slots:
        Array.isArray(existing.slots) && existing.slots.length > 0
          ? existing.slots.map((s) => ({
            open: formatTime12Hour(s.open),
            close: formatTime12Hour(s.close),
          }))
          : [{ open: "09:00 AM", close: "06:00 PM" }],
    };
  });
}

function emptyForm() {
  return {
    name: "",
    address: "",
    city: "",
    locality: "",
    postal_code: "",
    contact_person: "",
    contact_number: "",
    whatsapp_number: "",
    email: "",
    embed_url: "",
  };
}

/* ── Shared UI Sub-Components ── */
function Field({ label, required, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">
        {label} {required && <span className="text-red-500">*</span>}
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
        disabled:opacity-50 transition ${className}`}
    />
  );
}

function Select({ value, onChange, options, className = "", disabled = false }) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={`h-9 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm
        focus:outline-none focus:ring-2 focus:ring-green-500/40 focus:border-green-500
        disabled:opacity-50 transition ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function convertToMinutes(time) {
  if (!time) return 0;

  const match = time.match(/^(\d{2}):(\d{2})\s(AM|PM)$/i);
  if (!match) return 0;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3].toUpperCase();

  if (period === "AM") {
    if (hour === 12) hour = 0;
  } else {
    if (hour !== 12) hour += 12;
  }

  return hour * 60 + minute;
}

const TimePicker12 = ({ value, onChange }) => {
  const [timeHour = "09", timeMinute = "00", timePeriod = "AM"] = value ? value.split(/[: ]/) : [];

  const handle = (type, val) => {
    const h = type === "hour" ? val : timeHour;
    const m = type === "minute" ? val : timeMinute;
    const p = type === "period" ? val : timePeriod;
    onChange(`${h}:${m} ${p}`);
  };

  return (
    <div className="flex items-center gap-1">
      <select
        value={timeHour}
        onChange={(e) => handle("hour", e.target.value)}
        className="h-8 rounded-md border border-gray-200 bg-white px-1.5 text-xs outline-none focus:border-green-500"
      >
        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
      <span className="text-gray-400 text-xs">:</span>
      <select
        value={timeMinute}
        onChange={(e) => handle("minute", e.target.value)}
        className="h-8 rounded-md border border-gray-200 bg-white px-1.5 text-xs outline-none focus:border-green-500"
      >
        {["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
      <select
        value={timePeriod}
        onChange={(e) => handle("period", e.target.value)}
        className="h-8 rounded-md border border-gray-200 bg-white px-1.5 text-xs font-semibold outline-none focus:border-green-500"
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

export default function StoreModal({ open, onClose, isEdit, data: store, onSuccess }) {
  const [form, setForm] = useState(emptyForm());
  const [businessHours, setBusinessHours] = useState(getInitialBusinessHours());
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [localities, setLocalities] = useState([]);
  const [pinLoading, setPinLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setImageFile(null);
      if (isEdit && store) {
        setForm({
          name: store.name || "",
          address: store.address || "",
          city: store.city || "",
          locality: store.locality || "",
          postal_code: store.postal_code || "",
          contact_person: store.contact_person || "",
          contact_number: store.contact_number || "",
          whatsapp_number: store.whatsapp_number || "",
          email: store.email || "",
          embed_url: store.embed_url || "",
        });
        setBusinessHours(normalizeHoursFromBackend(store.business_hours));
        setImagePreview(store.img || "");
        if (store.postal_code) {
          fetchLocalities(store.postal_code, store.locality);
        }
      } else {
        setForm(emptyForm());
        setBusinessHours(getInitialBusinessHours());
        setImagePreview("");
        setLocalities([]);
      }
    }
  }, [open, isEdit, store]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const fetchLocalities = async (pincode, defaultLocality = "") => {
    if (!/^\d{6}$/.test(pincode)) return;
    try {
      setPinLoading(true);
      const res = await fetch(`${PIN_API_URL}/${pincode}`);
      const json = await res.json();
      if (json?.[0]?.Status === "Success" && json[0]?.PostOffice) {
        const offices = json[0].PostOffice;
        const unique = [...new Set(offices.map((o) => o.Name).filter(Boolean))];
        setLocalities(unique);
        set({
          city: offices[0]?.District || "",
          locality: defaultLocality && unique.includes(defaultLocality) ? defaultLocality : unique[0] || "",
        });
      }
    } catch {
      // ignore
    } finally {
      setPinLoading(false);
    }
  };

  const handlePostalCodeChange = (e) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 6);
    set({ postal_code: val });
    if (val.length === 6) {
      fetchLocalities(val);
    } else {
      setLocalities([]);
      set({ city: "", locality: "" });
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleClosedToggle = (dayIdx) => {
    setBusinessHours((prev) =>
      prev.map((d, i) => (i === dayIdx ? { ...d, closed: !d.closed } : d))
    );
  };

  const handleSlotTimeChange = (dayIdx, field, val) => {
    setBusinessHours((prev) =>
      prev.map((d, i) => {
        if (i !== dayIdx) return d;

        const currentSlot = d.slots[0];

        const newOpen =
          field === "open" ? val : currentSlot.open;

        const newClose =
          field === "close" ? val : currentSlot.close;

        // Closing time must be greater than opening time
        if (convertToMinutes(newClose) <= convertToMinutes(newOpen)) {
          toast.error("Closing time must be later than opening time.");
          return d;
        }

        return {
          ...d,
          slots: [
            {
              ...currentSlot,
              [field]: val,
            },
          ],
        };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const invalidDay = businessHours.find((d) => {
      if (d.closed) return false;

      const openTime = convertToMinutes(d.slots[0].open);
      const closeTime = convertToMinutes(d.slots[0].close);

      return closeTime <= openTime;
    });

    if (invalidDay) {
      toast.error(
        `${invalidDay.day}: Closing time must be later than opening time.`
      );
      return;
    }
    setSaving(true);
    setError(null);

    const token = localStorage.getItem("token");

    const openHours = businessHours
      .filter((d) => !d.closed)
      .map((d) => ({
        day: d.day,
        slots: [{ open: d.slots[0].open, close: d.slots[0].close }],
      }));

    const fd = new FormData();
    if (isEdit && store?.id) {
      fd.append("id", store.id.toString());
    }
    fd.append("name", form.name.trim());
    fd.append("address", form.address.trim());
    fd.append("city", form.city.trim());
    fd.append("locality", form.locality.trim());
    fd.append("postal_code", form.postal_code.trim());
    fd.append("contact_person", form.contact_person.trim());
    fd.append("contact_number", form.contact_number.trim());
    fd.append("whatsapp_number", form.whatsapp_number.trim());
    fd.append("email", form.email.trim());
    fd.append("embed_url", form.embed_url.trim());
    fd.append("business_hours", JSON.stringify(openHours));

    if (imageFile) {
      fd.append("img", imageFile);
    }

    const endpoint = isEdit ? "store-update" : "store-create";

    try {
      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers,
        body: fd,
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json?.message || "Could not save store.");
        return;
      }

      toast.success(isEdit ? "Store updated successfully." : "Store created successfully.");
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div>
            <h2 className="text-sm font-semibold text-gray-800">
              {isEdit ? "Edit Store" : "Add Store"}
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {isEdit ? "Update the store details below." : "Enter store information and business hours."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="px-6 py-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Store Name" required>
              <Input
                value={form.name}
                onChange={(e) => {
                  const value = e.target.value.replace(/[0-9]/g, "");
                  set({ name: value })
                }}
                placeholder="e.g. Flagship Store"
                required
              />
            </Field>

            <Field label="Postal Code" required hint={pinLoading ? "Searching pincode..." : ""}>
              <Input
                value={form.postal_code}
                onChange={handlePostalCodeChange}
                maxLength={6}
                placeholder="6-digit PIN"
                required
              />
            </Field>

            <Field label="City" required>
              <Input value={form.city} readOnly placeholder="Auto-filled from PIN" required />
            </Field>

            <Field label="Locality" required>
              {localities.length > 0 ? (
                <Select
                  value={form.locality}
                  onChange={(val) => set({ locality: val })}
                  options={localities.map((l) => ({ value: l, label: l }))}
                />
              ) : (
                <Input
                  value={form.locality}
                  onChange={(e) => set({ locality: e.target.value })}
                  placeholder="Locality name"
                  required
                />
              )}
            </Field>

            <div className="md:col-span-2">
              <Field label="Address" required>
                <Input
                  value={form.address}
                  onChange={(e) => set({ address: e.target.value })}
                  placeholder="Full store address"
                  required
                />
              </Field>
            </div>

            <Field label="Contact Person">
              <Input
                value={form.contact_person}
                onChange={(e) => set({ contact_person: e.target.value })}
                placeholder="Manager / Owner name"
              />
            </Field>

            <Field label="Contact Number">
              <Input
                type="tel"
                inputMode="numeric"
                value={form.contact_number}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "").slice(0, 10);
                  set({ contact_number: value });
                }}
                placeholder="10-digit number"
                maxLength={10}
                pattern="[0-9]{10}"
                title="Contact number must contain exactly 10 digits"
              />
            </Field>

            <Field label="WhatsApp Number">
              <Input
                type="tel"
                inputMode="numeric"
                value={form.whatsapp_number}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, "").slice(0, 10);
                  set({ whatsapp_number: value })
                }}
                placeholder="10-digit WhatsApp number"
                maxLength={10}
              />
            </Field>

            <Field label="Email Address">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => set({ email: e.target.value })}
                placeholder="store@example.com"
              />
            </Field>

            <div className="md:col-span-2">
              <Field label="Google Maps Embed URL">
                <Input
                  type="url"
                  value={form.embed_url}
                  onChange={(e) => set({ embed_url: e.target.value })}
                  placeholder="https://maps.google.com/..."
                />
              </Field>
            </div>
          </div>

          {/* Store Image Upload */}
          <Field label="Store Image">
            <div className="flex items-center gap-4 border border-dashed border-gray-200 rounded-xl p-3 bg-gray-50">
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Store Preview"
                  className="h-14 w-20 object-cover rounded-lg border border-gray-200"
                />
              ) : (
                <div className="h-14 w-20 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400 text-xs">
                  No Image
                </div>
              )}
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 shadow-sm transition">
                <Upload size={13} />
                Upload Image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
            </div>
          </Field>

          {/* Business Hours */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 flex flex-col gap-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">
              Business Hours
            </p>
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {businessHours.map((d, idx) => (
                <div
                  key={d.day}
                  className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-gray-100 shadow-sm text-xs"
                >
                  <span className="w-24 font-semibold text-gray-700">{d.day}</span>
                  <label className="flex items-center gap-1.5 cursor-pointer text-gray-500">
                    <input
                      type="checkbox"
                      checked={d.closed}
                      onChange={() => handleClosedToggle(idx)}
                      className="rounded accent-green-600 size-3.5"
                    />
                    Closed
                  </label>
                  {!d.closed ? (
                    <div className="flex items-center gap-1.5">
                      <TimePicker12
                        value={d.slots[0].open}
                        onChange={(v) => handleSlotTimeChange(idx, "open", v)}
                      />
                      <span className="text-gray-400">-</span>
                      <TimePicker12
                        value={d.slots[0].close}
                        onChange={(v) => handleSlotTimeChange(idx, "close", v)}
                      />
                    </div>
                  ) : (
                    <span className="text-gray-400 italic">Day Off</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="flex-none" />
              {error}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold bg-green-800 hover:bg-green-900 text-white disabled:opacity-50 transition shadow-sm"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              {isEdit ? "Save Changes" : "Add Store"}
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