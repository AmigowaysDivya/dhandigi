import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../../api/Urls";

const COLOR_FIELDS = [
  ["primary_color", "Primary Color"],
  ["secondary_color", "Secondary Color"],
  ["button_color", "Button Color"],
  ["on_primary", "On Primary"],
  ["on_secondary", "On Secondary"],
];
const GRADIENT_FIELDS = [
  ["primary_gradient", "Primary Gradient"],
  ["button_gradient", "Button Gradient"],
  ["button_bg_gradient", "Button Background Gradient"],
];

// blank form for a new theme (picker starting point only, never saved unless you save it)
const blankForm = () => ({
  name: "",
  ...Object.fromEntries(COLOR_FIELDS.map(([k]) => [k, "0xFF000000"])),
  ...Object.fromEntries(GRADIENT_FIELDS.map(([k]) => [k, ["0xFF000000", "0xFFFFFFFF"]])),
});

const toHex = (c) => "#" + String(c || "0xFF000000").slice(4, 10).toLowerCase();
const alphaOf = (c) => String(c || "0xFF000000").slice(2, 4).toUpperCase();
const toArgb = (hex, alpha) => "0x" + alpha + hex.slice(1).toUpperCase();
const gradientCss = (arr) => `linear-gradient(90deg, ${arr.map(toHex).join(", ")})`;

const api = async (path, body) => {
  const token = localStorage.getItem("token");
  const res = await fetch(GetbaseUrl_Url(`site-settings/app-themes/${path}`), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body || {}),
  });
  const result = await res.json();
  if (!res.ok || !result.success) throw new Error(result.message || "Request failed.");
  return result;
};

function ColorInput({ value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={toHex(value)}
        onChange={(e) => onChange(toArgb(e.target.value, alphaOf(value)))}
        className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-transparent p-0.5"
      />
      <input
        type="text"
        value={value}
        maxLength={10}
        onChange={(e) => onChange(e.target.value)}
        className="w-36 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-600 dark:bg-slate-800"
      />
    </div>
  );
}

export default function AppThemes() {
  const [themes, setThemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // null = list view, object = editor
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const result = await api("list");
      setThemes(result.data);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const run = async (fn, okMsg) => {
    try {
      const result = await fn();
      toast.success(result?.message || okMsg);
      await load();
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  };

  const save = async () => {
    setSaving(true);
    const ok = await run(() => api(form.id ? "update" : "create", form));
    setSaving(false);
    if (ok) setForm(null);
  };

  const remove = (t) => {
    if (!window.confirm(`Delete theme "${t.name}"?`)) return;
    run(() => api("delete", { id: t.id }));
  };

  const setField = (key, val) => setForm((f) => ({ ...f, [key]: val }));
  const setStop = (key, i, val) =>
    setForm((f) => ({ ...f, [key]: f[key].map((c, idx) => (idx === i ? val : c)) }));
  const addStop = (key) =>
    setForm((f) => (f[key].length >= 12 ? f : { ...f, [key]: [...f[key], f[key][f[key].length - 1]] }));
  const removeStop = (key, i) =>
    setForm((f) => (f[key].length <= 2 ? f : { ...f, [key]: f[key].filter((_, idx) => idx !== i) }));

  // ─── Editor ───
  if (form) {
    return (
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{form.id ? "Edit Theme" : "New Theme"}</h2>
          <button type="button" onClick={() => setForm(null)} className="text-sm text-slate-500 hover:underline">
            ← Back to themes
          </button>
        </div>

        <div className="max-w-sm">
          <label className="mb-1 block text-sm font-medium">Theme Name</label>
          <input
            type="text"
            value={form.name}
            maxLength={100}
            onChange={(e) => setField("name", e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {COLOR_FIELDS.map(([key, label]) => (
            <div key={key}>
              <label className="mb-1 block text-sm font-medium">{label}</label>
              <ColorInput value={form[key]} onChange={(v) => setField(key, v)} />
            </div>
          ))}
        </div>

        {GRADIENT_FIELDS.map(([key, label]) => (
          <div key={key} className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{label}</h3>
              <button
                type="button"
                onClick={() => addStop(key)}
                className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
              >
                + Add color
              </button>
            </div>
            <div className="h-8 rounded-md border border-slate-200" style={{ background: gradientCss(form[key]) }} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {form[key].map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <ColorInput value={c} onChange={(v) => setStop(key, i, v)} />
                  <button
                    type="button"
                    onClick={() => removeStop(key, i)}
                    disabled={form[key].length <= 2}
                    className="text-xs text-red-600 disabled:opacity-30"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-md bg-slate-900 px-5 py-2 text-sm font-medium text-green-300 disabled:opacity-60"
        >
          {saving ? "Saving..." : form.id ? "Update Theme" : "Create Theme"}
        </button>
      </div>
    );
  }

  // ─── List ───
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">App Themes</h2>
        <button
          type="button"
          onClick={() => setForm(blankForm())}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-green-300"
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
          {themes.map((t) => (
            <div key={t.id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{t.name}</h3>
                  {t.is_active && (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                      Active
                    </span>
                  )}
                </div>
              </div>

              <div className="mb-3 flex gap-1">
                {COLOR_FIELDS.map(([k, label]) => (
                  <div
                    key={k}
                    title={`${label}: ${t[k]}`}
                    className="h-7 w-7 rounded border border-slate-300"
                    style={{ background: toHex(t[k]) }}
                  />
                ))}
              </div>
              <div className="mb-1 h-4 rounded" style={{ background: gradientCss(t.primary_gradient) }} />
              <div className="mb-1 h-4 rounded" style={{ background: gradientCss(t.button_gradient) }} />
              <div className="mb-3 h-4 rounded" style={{ background: gradientCss(t.button_bg_gradient) }} />

              <div className="flex flex-wrap gap-2 text-xs">
                {!t.is_active && (
                  <button
                    type="button"
                    onClick={() => run(() => api("activate", { id: t.id }))}
                    className="rounded-md bg-green-700 px-3 py-1.5 text-white"
                  >
                    Set Active
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setForm(JSON.parse(JSON.stringify(t)))}
                  className="rounded-md border border-slate-300 px-3 py-1.5 dark:border-slate-600"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...JSON.parse(JSON.stringify(t)), id: undefined, name: `${t.name} copy` })}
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
          ))}
        </div>
      )}
    </div>
  );
}