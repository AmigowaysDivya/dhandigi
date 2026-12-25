import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";

// One entry per box. `secret: true` fields are masked by the server.
const PROVIDERS = [
  {
    id: "postman",
    title: "Postman",
    description: "API key used for authorized API testing.",
    fields: [{ name: "apiKey", label: "API Key", secret: true }],
  },
  {
    id: "metalRate",
    title: "Metal Rate",
    description: "Credentials for the metal rate (UAE) API.",
    fields: [
      {
        name: "baseUrl",
        label: "API Base URL",
        placeholder: "https://api.example.com/v1",
      },
      { name: "email", label: "Email", type: "email" },
      { name: "password", label: "Password", secret: true },
      { name: "apiKey", label: "API Key", secret: true },
      { name: "expiryDate", label: "Expiry Date", type: "date" },
    ],
  },
  {
    id: "currency",
    title: "Currency",
    description: "API key for currency conversion rates.",
    fields: [{ name: "apiKey", label: "API Key", secret: true }],
  },
  {
    id: "screening",
    title: "Screening",
    description: "Credentials for the screening service.",
    fields: [
      {
        name: "baseUrl",
        label: "API Base URL",
        placeholder: "https://api.example.com/v1",
      },
      { name: "email", label: "Email", type: "email" },
      { name: "password", label: "Password", secret: true },
      { name: "apiKey", label: "API Key", secret: true },
      { name: "expiryDate", label: "Expiry Date", type: "date" },
    ],
  },
];

// Server may return an ISO timestamp; <input type="date"> needs yyyy-MM-dd
const toDateInput = (value) => (value ? String(value).slice(0, 10) : "");

const EXPIRY_WARNING_DAYS = 30;

// Returns { label, className } or null when no expiry is set
const getExpiryStatus = (value) => {
  if (!value) return null;

  const expiry = new Date(`${toDateInput(value)}T23:59:59`);
  if (Number.isNaN(expiry.getTime())) return null;

  const daysLeft = Math.ceil((expiry - new Date()) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return {
      label: "Expired",
      className: "border-red-200 bg-red-50 text-red-700",
    };
  }
  if (daysLeft <= EXPIRY_WARNING_DAYS) {
    return {
      label: `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
      className: "border-amber-200 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Active",
    className: "border-green-200 bg-green-50 text-green-700",
  };
};

const emptyForm = (provider) =>
  Object.fromEntries(provider.fields.map((f) => [f.name, ""]));

function ProviderCard({ provider, saved, onSave }) {
  const [form, setForm] = useState(emptyForm(provider));
  const [initial, setInitial] = useState(emptyForm(provider));
  const [visible, setVisible] = useState({});
  const [saving, setSaving] = useState(false);

  // saved = { baseUrl: "...", email: "...", password: "...", apiKey: "..." }
  useEffect(() => {
    const next = emptyForm(provider);
    provider.fields.forEach((f) => {
      next[f.name] =
        f.type === "date"
          ? toDateInput(saved?.[f.name])
          : saved?.[f.name] || "";
    });
    setForm(next);
    setInitial(next);
    setVisible({});
  }, [saved, provider]);

  const hasChanges = provider.fields.some(
    (f) => form[f.name] !== initial[f.name],
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasChanges) return;
    setSaving(true);
    try {
      const payload = {};
      provider.fields.forEach((f) => {
        payload[f.name] = form[f.name].trim();
      });
      await onSave(provider.id, payload);
    } finally {
      setSaving(false);
    }
  };

  // Badge reflects the saved value, not unsaved edits
  const expiryStatus = getExpiryStatus(initial.expiryDate);

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-lg font-semibold text-slate-800">
          {provider.title}
        </h4>

        {expiryStatus && (
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${expiryStatus.className}`}
          >
            {expiryStatus.label}
          </span>
        )}
      </div>
      <p className="mt-0.5 mb-4 text-sm text-slate-500">
        {provider.description}
      </p>

      <div className="space-y-4">
        {provider.fields.map((f) => {
          return (
            <div key={f.name}>
              <label
                htmlFor={`${provider.id}-${f.name}`}
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {f.label}
              </label>
              <div className="relative">
                <input
                  id={`${provider.id}-${f.name}`}
                  type={
                    f.secret && !visible[f.name] ? "password" : f.type || "text"
                  }
                  value={form[f.name]}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, [f.name]: e.target.value }))
                  }
                  placeholder={
                    f.placeholder || `Enter ${f.label.toLowerCase()}`
                  }
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-12 text-sm outline-none transition focus:border-primary-600 focus:ring-2 focus:ring-primary-100"
                />
                {f.secret && (
                  <button
                    type="button"
                    onClick={() =>
                      setVisible((p) => ({ ...p, [f.name]: !p[f.name] }))
                    }
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700"
                    aria-label={visible[f.name] ? "Hide" : "Show"}
                  >
                    {visible[f.name] ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
        <button
          type="submit"
          disabled={!hasChanges || saving}
          className="rounded-lg bg-green-600 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}

export default function ApiKeySettings() {
  const navigate = useNavigate();
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);

  const baseUrl = GetbaseUrl_Url("apiKey-settings");

  const request = useCallback(
    async (url, options = {}) => {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        throw new Error("No token");
      }
      const response = await fetch(url, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Request failed.");
      return result;
    },
    [navigate],
  );

  const load = useCallback(async () => {
    try {
      const result = await request(`${baseUrl}/list`, { method: "POST" });
      setData(result.data || {});
    } catch (error) {
      if (error.message !== "No token") {
        toast.error(error.message || "Failed to load API settings.");
      }
    } finally {
      setLoading(false);
    }
  }, [request, baseUrl]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (providerId, payload) => {
    try {
      const result = await request(baseUrl, {
        method: "POST",
        body: JSON.stringify({ provider: providerId, config: payload }),
      });
      toast.success(result.message || "Saved successfully.");
      await load();
    } catch (error) {
      if (error.message !== "No token") {
        toast.error(error.message || "Failed to save.");
      }
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
          <KeyRound size={22} />
        </div>
        <div>
          <h3 className="text-2xl font-semibold text-slate-800">
            API Key Settings
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Keep these credentials confidential. Only authorized users should
            have access to this page.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading...</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {PROVIDERS.map((p) => (
            <ProviderCard
              key={p.id}
              provider={p}
              saved={data[p.id]}
              onSave={handleSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}