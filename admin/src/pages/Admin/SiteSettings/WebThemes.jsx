import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const COLOR_SECTIONS = [
  {
    title: "Brand palette",
    fields: [
      { key: "primary", label: "Primary", cssVar: "--primary" },
      { key: "primaryDark", label: "Primary dark", cssVar: "--primary-dark" },
      { key: "primaryLight", label: "Primary light", cssVar: "--primary-light" },
      { key: "accent", label: "Accent", cssVar: "--accent" },
      { key: "accentDark", label: "Accent dark", cssVar: "--accent-dark" },
    ],
  },
  {
    title: "Surfaces & borders",
    fields: [
      { key: "background", label: "Screen background", cssVar: "--background" },
      { key: "viewBackground", label: "View background", cssVar: "--view-bg" },
      { key: "cardBackground", label: "Card background", cssVar: "--card-bg" },
      { key: "modalBg", label: "Modal overlay", cssVar: "--modal-bg", rgba: true },
      { key: "border", label: "Border", cssVar: "--border" },
    ],
  },
  {
    title: "Text & tabs",
    fields: [
      { key: "foreground", label: "Foreground", cssVar: "--foreground" },
      { key: "text", label: "Body text", cssVar: "--text" },
      { key: "textDark", label: "Dark text", cssVar: "--text-dark" },
      { key: "textPrimary", label: "Primary text", cssVar: "--text-primary" },
      { key: "textMuted", label: "Muted text", cssVar: "--text-muted" },
      { key: "tabActive", label: "Tab active", cssVar: "--tab-active" },
      { key: "tabInActive", label: "Tab inactive", cssVar: "--tab-inactive", rgba: true },
    ],
  },
  {
    title: "Buttons & inputs",
    fields: [
      { key: "buttonBg", label: "Button background", cssVar: "--button-bg" },
      { key: "buttonText", label: "Button text", cssVar: "--button-text" },
      { key: "inputBackground", label: "Input background", cssVar: "--input-bg" },
      { key: "dropDownBg", label: "Dropdown background", cssVar: "--dropdown-bg" },
      { key: "validation", label: "Validation / error text", cssVar: "--validation" },
    ],
  },
  {
    title: "Base palette",
    fields: [
      { key: "black", label: "Black", cssVar: "--black" },
      { key: "white", label: "White", cssVar: "--white" },
      { key: "ashGrey", label: "Ash grey", cssVar: "--ash-grey" },
      { key: "red", label: "Red", cssVar: "--red" },
      { key: "green", label: "Green", cssVar: "--green" },
    ],
  },
];

const ALL_FIELD_KEYS = COLOR_SECTIONS.flatMap((s) => s.fields.map((f) => f.key));

const toPickerHex = (val) => {
  if (!val || typeof val !== "string") return "#000000";
  const s = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return "#" + s.slice(1).split("").map((c) => c + c).join("");
  }
  const match = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (match) {
    const hex = [match[1], match[2], match[3]]
      .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0"))
      .join("");
    return `#${hex}`;
  }
  return "#000000";
};

const api = async (path, body) => {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url(`site-settings/web-themes/${path}`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body || {}),
  });
  const result = await res.json();
  if (!res.ok || !result.success) throw new Error(result.message || "Request failed.");
  return result;
};

const blankForm = () => ({
  name: "",
  colors: Object.fromEntries(ALL_FIELD_KEYS.map((k) => [k, ""])),
  customColors: [],
});

const toForm = (t) => ({
  id: t.id,
  name: t.name || "",
  colors: Object.fromEntries(ALL_FIELD_KEYS.map((k) => [k, t.colors?.[k] || ""])),
  customColors: Object.entries(t.customColors || {}).map(([key, value]) => ({
    key,
    value: value || "",
  })),
});

function ColorField({ label, cssVar, value, onChange, rgba }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline gap-2">
        <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{label}</span>
        <code className="font-mono text-xs text-slate-400">{cssVar}</code>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
        <input
          type="color"
          value={toPickerHex(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-9 shrink-0 cursor-pointer rounded border border-slate-200 bg-transparent p-0"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={rgba ? "Optional (e.g. rgba(0,0,0,0.4))" : "Optional (e.g. #rrggbb)"}
          className="w-full bg-transparent font-mono text-xs text-slate-700 outline-none dark:text-slate-200"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            title="Clear"
            className="text-xs text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        )}
      </div>
      {rgba && <p className="mt-1 text-[11px] text-slate-400">Supports any CSS color / rgba()</p>}
    </div>
  );
}

function LivePreview({ colors }) {
  return (
    <div className="sticky top-6">
      <p className="mb-2 text-xs font-medium text-slate-500">Live preview</p>
      <div
        className="overflow-hidden rounded-2xl border-2 shadow-sm"
        style={{
          backgroundColor: colors.background || undefined,
          borderColor: colors.primaryDark || undefined,
        }}
      >
        <div
          className="flex items-center justify-between px-4 py-3"
          style={{ backgroundColor: colors.primary || undefined }}
        >
          <span className="text-sm font-semibold" style={{ color: colors.buttonText || undefined }}>
            Preview
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor: colors.accent || undefined,
              color: colors.textDark || undefined,
            }}
          >
            Tag
          </span>
        </div>

        <div className="space-y-3 p-4" style={{ backgroundColor: colors.viewBackground || undefined }}>
          <div
            className="rounded-xl border p-3"
            style={{
              backgroundColor: colors.cardBackground || undefined,
              borderColor: colors.border || undefined,
            }}
          >
            <p className="text-sm font-semibold" style={{ color: colors.textPrimary || undefined }}>
              Card Title
            </p>
            <p className="mt-0.5 text-xs" style={{ color: colors.accentDark || undefined }}>
              Accent highlight text
            </p>
          </div>

          <input
            readOnly
            value="Search..."
            className="w-full rounded-lg px-3 py-2 text-xs outline-none"
            style={{
              backgroundColor: colors.inputBackground || undefined,
              color: colors.text || undefined,
            }}
          />

          <p className="text-xs font-medium" style={{ color: colors.validation || undefined }}>
            Validation error text
          </p>

          <button
            type="button"
            className="w-full rounded-lg py-2 text-xs font-semibold"
            style={{
              backgroundColor: colors.buttonBg || undefined,
              color: colors.buttonText || undefined,
            }}
          >
            Action Button
          </button>

          <div className="flex items-center gap-4 pt-1 text-xs">
            <span style={{ color: colors.green || undefined }}>● Done</span>
            <span style={{ color: colors.red || undefined }}>● Overdue</span>
          </div>
        </div>

        <div
          className="flex justify-around border-t py-2.5 text-xs"
          style={{
            borderColor: colors.border || undefined,
            backgroundColor: colors.background || undefined,
          }}
        >
          <span className="font-semibold" style={{ color: colors.tabActive || undefined }}>
            Home
          </span>
          <span style={{ color: colors.tabInActive || undefined }}>Tasks</span>
          <span style={{ color: colors.tabInActive || undefined }}>Profile</span>
        </div>
      </div>
    </div>
  );
}

export default function WebThemes() {
  const [themes, setThemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await api("list");
      setThemes(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setColor = (key, val) =>
    setForm((f) => ({ ...f, colors: { ...f.colors, [key]: val } }));

  const addCustomColor = () =>
    setForm((f) => ({
      ...f,
      customColors: [...f.customColors, { key: "", value: "" }],
    }));

  const updateCustomColor = (idx, patch) =>
    setForm((f) => ({
      ...f,
      customColors: f.customColors.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));

  const removeCustomColor = (idx) =>
    setForm((f) => ({
      ...f,
      customColors: f.customColors.filter((_, i) => i !== idx),
    }));

  const save = async () => {
    const colors = Object.fromEntries(
      Object.entries(form.colors)
        .map(([k, v]) => [k, String(v ?? "").trim()])
        .filter(([, v]) => v !== "")
    );

    const customObj = {};
    for (const item of form.customColors) {
      const k = String(item.key ?? "").trim();
      const v = String(item.value ?? "").trim();
      if (k && v) {
        customObj[k] = v;
      }
    }

    try {
      setSaving(true);
      const res = await api(form.id ? "update" : "create", {
        id: form.id,
        name: form.name.trim() || "Untitled Theme",
        colors,
        customColors: customObj,
      });
      toast.success(res.message);
      setForm(null);
      await load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const activate = async (id) => {
    try {
      const res = await api("activate", { id });
      toast.success(res.message);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const remove = async (t) => {
    if (!window.confirm(`Delete theme "${t.name}"?`)) return;
    try {
      const res = await api("delete", { id: t.id });
      toast.success(res.message);
      await load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (form) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
          <h2 className="text-lg font-semibold">
            {form.id ? `Edit Theme: ${form.name || "Untitled Theme"}` : "Create New Theme"}
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? "Saving..." : form.id ? "Save Theme" : "Create Theme"}
            </button>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
          <div className="space-y-8">
            <div className="max-w-sm">
              <label className="mb-1 block text-sm font-medium">Theme Name</label>
              <input
                type="text"
                value={form.name}
                maxLength={100}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Theme name (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
              />
            </div>

            {COLOR_SECTIONS.map((section) => (
              <div
                key={section.title}
                className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-700"
              >
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {section.title}
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {section.fields.map((field) => (
                    <ColorField
                      key={field.key}
                      label={field.label}
                      cssVar={field.cssVar}
                      rgba={field.rgba}
                      value={form.colors[field.key]}
                      onChange={(val) => setColor(field.key, val)}
                    />
                  ))}
                </div>
              </div>
            ))}

            {/* Custom / Extra Colors */}
            <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-700">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Custom colors
                </h3>
                <p className="text-xs text-slate-400">
                  Add extra fields. Injected as <code className="font-mono">--custom-&lt;fieldName&gt;</code> and included in <code className="font-mono">allColors</code>.
                </p>
              </div>

              <div className="space-y-2.5">
                {form.customColors.map((item, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={item.key}
                      onChange={(e) => updateCustomColor(idx, { key: e.target.value })}
                      placeholder="fieldName"
                      className="w-48 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <div className="flex w-52 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                      <input
                        type="color"
                        value={toPickerHex(item.value)}
                        onChange={(e) => updateCustomColor(idx, { value: e.target.value })}
                        className="h-6 w-8 cursor-pointer rounded border border-slate-200 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        value={item.value}
                        onChange={(e) => updateCustomColor(idx, { value: e.target.value })}
                        placeholder="Optional color"
                        className="w-full bg-transparent font-mono text-xs outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCustomColor(idx)}
                      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-500 hover:text-red-600 dark:border-slate-700"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addCustomColor}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800"
              >
                + Add color
              </button>
            </div>
          </div>

          <LivePreview colors={form.colors} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Web Themes</h2>
        <button
          type="button"
          onClick={() => setForm(blankForm())}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          + New Theme
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : themes.length === 0 ? (
        <p className="text-sm text-slate-500">No themes yet. Create one to get started.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {themes.map((t) => {
            const swatches = Object.entries(t.allColors || t.colors || {});
            return (
              <div key={t.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{t.name}</h3>
                    {t.is_active && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                        Active
                      </span>
                    )}
                  </div>
                </div>

                {swatches.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {swatches.map(([k, hex]) => (
                      <div
                        key={k}
                        title={`${k}: ${hex}`}
                        className="h-6 w-6 rounded border border-slate-300"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 text-xs">
                  {!t.is_active && (
                    <button
                      type="button"
                      onClick={() => activate(t.id)}
                      className="rounded-md bg-green-700 px-3 py-1.5 text-white"
                    >
                      Set Active
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setForm(toForm(t))}
                    className="rounded-md border border-slate-300 px-3 py-1.5 dark:border-slate-600"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...toForm(t), id: undefined, name: `${t.name} copy` })}
                    className="rounded-md border border-slate-300 px-3 py-1.5 dark:border-slate-600"
                  >
                    Duplicate
                  </button>
                  {!t.is_active && (
                    <button
                      type="button"
                      onClick={() => remove(t)}
                      className="rounded-md border border-red-300 px-3 py-1.5 text-red-600"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}