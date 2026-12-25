import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { usePermissions } from "../../utils/usePermissions";
// ─────────────────────────────────────────────
// API HELPER (same pattern as contestmanage.jsx)
// ─────────────────────────────────────────────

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

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────

const NOTIF_TYPES = [
  { value: "BEFORE_START",             label: "Before start" },
  { value: "ON_START",                 label: "On start" },
  { value: "ONGOING",                  label: "Ongoing (during contest)" },
  { value: "AFTER_START_PENDING_SPIN", label: "After start — pending spin users" },
  { value: "WINNER_ANNOUNCED",         label: "Winner announced" },
  { value: "CUSTOM_CONTENT",           label: "Custom content" },
];

const TARGETS = [
  { value: "ALL_USERS",    label: "All app users" },
    { value: "CUSTOM_USERS", label: "Specific users (choose below)" },
  { value: "ALL_ENTERED",  label: "All entered users" },
  { value: "PENDING_SPIN", label: "Users who haven't spun yet (checked at send time)" },
  { value: "WINNER",       label: "Winners only" },
];

// Default audience for each type (admin can still change it)
const DEFAULT_TARGET = {
  BEFORE_START:             "ALL_USERS",
  ON_START:                 "ALL_USERS",
  ONGOING:                  "ALL_ENTERED",
  AFTER_START_PENDING_SPIN: "PENDING_SPIN",
  WINNER_ANNOUNCED:         "WINNER",
  CUSTOM_CONTENT:           "ALL_USERS",
};

const CHANNELS = ["sms", "whatsapp", "email", "push"];

const STATUS_CLS = {
  PENDING: "bg-amber-50 border-amber-200 text-amber-700",
  SENDING: "bg-blue-50 border-blue-200 text-blue-700",
  SENT:    "bg-green-50 border-green-200 text-green-700",
  FAILED:  "bg-red-50 border-red-200 text-red-700",
};

const WINNER_STATUS = {
  PENDING:      { label: "Picked",            cls: "bg-amber-50 border-amber-200 text-amber-700" },
  CREDITED:     { label: "Credited",          cls: "bg-green-50 border-green-200 text-green-700" },
  GIFT_PENDING: { label: "Gift to hand over", cls: "bg-blue-50 border-blue-200 text-blue-700" },
};

const inputCls =
  "w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/10";
const labelCls = "block text-xs font-medium text-gray-600 mb-1";

// All times are shown and entered in IST (the server also reads them as IST)
const IST = "Asia/Kolkata";

function fmt(iso) { return formatSystemDate(iso, "—"); }

// ISO -> "YYYY-MM-DDTHH:mm" in IST, for <input type="datetime-local">
function toISTInput(iso) {
  if (!iso) return "";
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: IST,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
  return s.replace(" ", "T");
}

function Badge({ cls, children }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

// ─────────────────────────────────────────────
// NOTIFICATION FORM
// New notification: several date/times can be added at once.
// Editing: a single date/time.
// ─────────────────────────────────────────────

const emptyNotif = {
  type: "BEFORE_START",
  times: [""],
  channels: { sms: false, whatsapp: true, email: false, push: true },
  target: DEFAULT_TARGET.BEFORE_START,
  title: "",
  whatsappTemplateName: "",
  message: "",
  withImage: false,   // ADD
  imageUrl: "",       // ADD
    customUsers: [],
};

function NotifForm({ initial, contest, isEdit, onSave, onCancel, saving, navigate }) {
  const [form, setForm] = useState(initial || emptyNotif);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) { toast.error("JPG or PNG only"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be under 5 MB"); return; }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const data = await api("contest-notification-upload-image", fd, navigate);
      if (data?.success) setForm((p) => ({ ...p, imageUrl: data.url }));
      else toast.error(data?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

    const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState([]);

  useEffect(() => {
    if (form.target !== "CUSTOM_USERS" || userSearch.trim().length < 2) {
      setUserResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const data = await api("contest-user-search", { search: userSearch.trim() }, navigate);
      if (data?.success) setUserResults(data.data || []);
    }, 300);
    return () => clearTimeout(t);
  }, [userSearch, form.target, navigate]);

  const addUser = (u) =>
    setForm((p) =>
      p.customUsers.some((x) => x.id === u.id) ? p : { ...p, customUsers: [...p.customUsers, u] }
    );
  const removeUser = (id) =>
    setForm((p) => ({ ...p, customUsers: p.customUsers.filter((x) => x.id !== id) }));


  // Pending-spin reminders only make sense for SPIN contests
  const typeOptions = NOTIF_TYPES.filter(
    (t) => t.value !== "AFTER_START_PENDING_SPIN" || contest.contestType === "SPIN"
  );

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));
  const supportsImageChannel = form.channels.push || form.channels.whatsapp;

  const changeType = (e) => {
    const type = e.target.value;
    setForm((p) => ({
      ...p,
      type,
      target: DEFAULT_TARGET[type] || p.target,
      title: type === "CUSTOM_CONTENT" ? p.title : "",
      whatsappTemplateName: type === "CUSTOM_CONTENT" ? p.whatsappTemplateName : "",
      message: type === "CUSTOM_CONTENT" ? p.message : "",
    }));
  };

  const toggleChannel = (ch) =>
    setForm((p) => {
      const channels = { ...p.channels, [ch]: !p.channels[ch] };
      return {
        ...p,
        channels,
        ...(!channels.push && !channels.whatsapp
          ? { withImage: false, imageUrl: "" }
          : {}),
        ...(!channels.push && !channels.email ? { title: "" } : {}),
        ...(!channels.whatsapp ? { whatsappTemplateName: "" } : {}),
      };
    });

  const setTime = (i, val) =>
    setForm((p) => ({ ...p, times: p.times.map((t, idx) => (idx === i ? val : t)) }));
  const addTime = () => setForm((p) => ({ ...p, times: [...p.times, ""] }));
  const removeTime = (i) =>
    setForm((p) => ({ ...p, times: p.times.filter((_, idx) => idx !== i) }));

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Notification Type</label>
          <select className={inputCls} value={form.type} onChange={changeType}>
            {typeOptions.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Send To</label>
          <select className={inputCls} value={form.target} onChange={set("target")}>
            {TARGETS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

                {form.target === "CUSTOM_USERS" && (
          <div className="sm:col-span-2 space-y-2">
            <label className={labelCls}>Select users</label>
            <input
              className={`${inputCls} max-w-lg`}
              placeholder="Search by name, mobile or email (min 2 letters)"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />

            {userResults.length > 0 && (
              <div className="max-w-lg rounded-lg border border-gray-200 bg-white divide-y divide-gray-100 max-h-48 overflow-auto">
                {userResults.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => addUser(u)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                  >
                    <span className="font-medium text-gray-800">{u.name || `User #${u.id}`}</span>
                    <span className="text-xs text-gray-500"> · {formatPhoneNumber(u) || `ID ${u.id}`}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {form.customUsers.map((u) => (
                <span
                  key={u.id}
                  className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs text-green-800"
                >
                  {u.name || `User #${u.id}`}
                  <button
                    type="button"
                    onClick={() => removeUser(u.id)}
                    className="text-green-700 hover:text-red-600"
                  >
                    ×
                  </button>
                </span>
              ))}
              {form.customUsers.length === 0 && (
                <p className="text-xs text-gray-400">No users selected yet.</p>
              )}
            </div>
          </div>
        )}

        {/* DATE / TIMES */}
        <div className="sm:col-span-2">
          <label className={labelCls}>
            {isEdit ? "Scheduled Date & Time (IST)" : "Date & Times (IST) — add as many as you need"}
          </label>
          <div className="space-y-2">
            {form.times.map((t, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  className={`${inputCls} max-w-xs`}
                  value={t}
                  onChange={(e) => setTime(i, e.target.value)}
                />
                {!isEdit && form.times.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTime(i)}
                    className="text-xs font-medium text-red-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          {!isEdit && (
            <button
              type="button"
              onClick={addTime}
              className="mt-2 text-xs font-medium text-green-700 hover:text-green-900"
            >
              + Add another time
            </button>
          )}
          {form.target === "PENDING_SPIN" && (
            <p className="text-xs text-gray-400 mt-2">
              Each time re-checks who has still not spun at that moment, so people who spun
              earlier are not messaged again.
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls}>Channels</label>
          <div className="flex flex-wrap gap-4 items-center">
            {CHANNELS.map((ch) => (
              <label key={ch} className="flex items-center gap-1.5 cursor-pointer text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={!!form.channels[ch]}
                  onChange={() => toggleChannel(ch)}
                  className="rounded"
                />
                {ch.charAt(0).toUpperCase() + ch.slice(1)}
              </label>
            ))}
          </div>
        </div>
      </div>
      {supportsImageChannel && (
        <div>
          <label className={labelCls}>Does this notification need an image?</label>
          <div className="flex flex-wrap gap-6 items-center">
            <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
              <input
                type="radio"
                name="withImage"
                checked={!form.withImage}
                onChange={() => setForm((p) => ({ ...p, withImage: false, imageUrl: "" }))}
              />
              Content only
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700">
              <input
                type="radio"
                name="withImage"
                checked={!!form.withImage}
                onChange={() => setForm((p) => ({ ...p, withImage: true }))}
              />
              With image
            </label>
          </div>

          {form.withImage && (
            <div className="mt-3 space-y-2">
              <label className="inline-flex items-center gap-2 px-4 h-9 rounded-lg border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-50 cursor-pointer">
                {uploading ? "Uploading…" : "Upload image (JPG/PNG)"}
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  disabled={uploading}
                  onChange={handleFile}
                />
              </label>

              <input
                className={`${inputCls} max-w-lg`}
                placeholder="upload image"
                value={form.imageUrl}
                onChange={set("imageUrl")}
              />

              {/^https:\/\/\S+$/i.test(form.imageUrl.trim()) && (
                <img
                  src={form.imageUrl.trim()}
                  alt="preview"
                  className="max-h-40 rounded-lg border border-gray-200"
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                  onLoad={(e) => { e.currentTarget.style.display = "block"; }}
                />
              )}
            </div>
          )}
        </div>
      )}
      {!supportsImageChannel && (
        <p className="text-xs text-gray-400">
          Select Push or WhatsApp to enable image notifications.
        </p>
      )}
      {form.type === "CUSTOM_CONTENT" && (
        <>
          {(form.channels.push || form.channels.email) && (
            <div>
              <label className={labelCls}>Title</label>
              <input
                className={inputCls}
                value={form.title}
                onChange={set("title")}
                placeholder="Enter the title"
                maxLength={255}
                required
              />
              <p className="text-xs text-gray-400 mt-1">
                Used as the Push heading and Email subject.
              </p>
            </div>
          )}
          {form.channels.whatsapp && (
            <div>
              <label className={labelCls}>WhatsApp Template Name</label>
              <input
                className={inputCls}
                value={form.whatsappTemplateName}
                onChange={set("whatsappTemplateName")}
                placeholder="Enter an approved Meta template name"
                maxLength={255}
                required
              />
              <p className="text-xs text-gray-400 mt-1">
                Use a template already approved in Meta with placeholders compatible with this notification.
              </p>
            </div>
          )}
          <div>
            <label className={labelCls}>Custom Message</label>
            <textarea
              rows={3}
              className={`${inputCls} h-auto py-2`}
              value={form.message}
              onChange={set("message")}
              placeholder="Write the notification content to send"
              required
            />
            <p className="text-xs text-gray-400 mt-1">
              This replaces the SMS, email, and push body. WhatsApp uses it only if the approved
              template has a message placeholder.
            </p>
          </div>
        </>
      )}

      <div className="flex gap-2 justify-end">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 h-9 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="button"
    disabled={saving || uploading}
          onClick={() => onSave(form)}
          className="px-5 h-9 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white text-sm font-semibold"
        >
          {saving ? "Saving…" : isEdit ? "Save" : "Schedule"}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// NOTIFICATIONS TAB
// ─────────────────────────────────────────────

function NotificationsTab({ contest, navigate }) {

   const { canAdd, canEdit, canDelete, isAdmin } =
    usePermissions("Offer Management - Contests Notifications");
  const showAdd = isAdmin || canAdd;
  const showEdit = isAdmin || canEdit;
  const showDelete = isAdmin || canDelete;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api("contest-notification-list", { contest_id: contest.id }, navigate);
      if (data?.success) setRows(data.data || []);
      else if (data) toast.error(data.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [contest.id, navigate]);

  useEffect(() => { load(); }, [load]);

  const handleSave = async (form) => {
    const isEdit = editing && editing !== "new";
    const times = form.times.filter(Boolean);

    if (times.length === 0) { toast.error("Please set at least one date and time"); return; }
    if (new Set(times).size !== times.length) { toast.error("Two of the times are the same"); return; }
    if (!Object.values(form.channels).some(Boolean)) { toast.error("Select at least one channel"); return; }
    if (form.withImage && !form.channels.push && !form.channels.whatsapp) {
      toast.error("Select Push or WhatsApp to send an image");
      return;
    }
    const imageUrl = (form.imageUrl || "").trim();
    if (form.withImage && !/^https:\/\/\S+$/i.test(imageUrl)) {
      toast.error("Enter a public https image link, or choose Content only");
      return;
    }
    if (form.target === "CUSTOM_USERS" && form.customUsers.length === 0) {
      toast.error("Select at least one user");
      return;
    }
    if (form.type === "CUSTOM_CONTENT" && !form.message.trim()) {
      toast.error("Enter the custom message");
      return;
    }
    if (form.type === "CUSTOM_CONTENT" && (form.channels.push || form.channels.email) && !form.title.trim()) {
      toast.error("Enter the title for Push or Email");
      return;
    }
    if (form.type === "CUSTOM_CONTENT" && form.channels.whatsapp && !form.whatsappTemplateName.trim()) {
      toast.error("Enter an approved WhatsApp template name");
      return;
    }

    setSaving(true);
    try {
      // Times are sent as typed ("2026-11-02T10:00"); the server reads them as IST
      const payload = {
        contest_id: contest.id,
        type: form.type,
        channels: form.channels,
        target: form.target,
        title: form.type === "CUSTOM_CONTENT" && (form.channels.push || form.channels.email) ? form.title.trim() : "",
        whatsapp_template_name: form.type === "CUSTOM_CONTENT" && form.channels.whatsapp
          ? form.whatsappTemplateName.trim()
          : "",
        message: form.type === "CUSTOM_CONTENT" ? form.message.trim() : "",
          with_image: !!form.withImage,                    // ADD
        image_url: form.withImage ? imageUrl : "",       // ADD
        ...(isEdit
          ? { id: editing.id, scheduled_at: times[0] }
          : { scheduled_times: times }),
         custom_user_ids: form.target === "CUSTOM_USERS" ? form.customUsers.map((u) => u.id) : [],
      };
      const data = await api("contest-notification-save", payload, navigate);
      if (data?.success) {
        toast.success(data.message || (isEdit ? "Updated" : "Notification scheduled"));
        setEditing(null);
        load();
      } else {
        toast.error(data?.message || "Failed to save");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this scheduled notification?")) return;
    const data = await api("contest-notification-delete", { id }, navigate);
    if (data?.success) { toast.success("Deleted"); load(); }
    else toast.error(data?.message || "Failed");
  };

  const handleRun = async (id) => {
    if (!window.confirm("Send this notification now to all matching users?")) return;
    setRunning(id);
    try {
      const data = await api("contest-notification-run", { id }, navigate);
      if (!data?.success) {
        toast.error(data?.message || "Failed");
      } else if (data.skipped) {
        toast(`Not sent: ${data.reason || "skipped"}`);
      } else {
        toast.success(`Sent to ${data.sent ?? 0} user(s)${data.failed ? `, ${data.failed} failed` : ""}`);
      }
      load();
    } finally {
      setRunning(null);
    }
  };

  const initialForEdit = (row) => ({
    type: row.type,
    times: [toISTInput(row.scheduledAt)],
    channels: row.channels || { sms: false, whatsapp: true, email: false, push: true },
    target: row.target,
    title: row.type === "CUSTOM_CONTENT" && (row.channels?.push || row.channels?.email) ? row.title || "" : "",
    whatsappTemplateName: row.type === "CUSTOM_CONTENT" && row.channels?.whatsapp
      ? row.whatsappTemplateName || ""
      : "",
    message: row.type === "CUSTOM_CONTENT" ? row.message || "" : "",
       withImage: !!row.withImage && !!(row.channels?.push || row.channels?.whatsapp),
    imageUrl: !!(row.channels?.push || row.channels?.whatsapp) ? row.imageUrl || "" : "",
        customUsers: Array.isArray(row.customUserIds)
      ? row.customUserIds.map((id) => ({ id, name: "", mobile: "" }))
      : [],
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Schedule notifications at several times. The server checks every minute and sends the ones that are due.
        </p>
       {showAdd && (
  <button
    type="button"
    onClick={() => setEditing("new")}
    className="px-4 h-9 rounded-lg bg-green-700 hover:bg-green-800 text-white text-sm font-semibold"
  >
    + Add Notification
  </button>
)}
      </div>

      {editing === "new" && (
        <NotifForm
          initial={emptyNotif}
          contest={contest}
          isEdit={false}
          onSave={handleSave}
          onCancel={() => setEditing(null)}
          saving={saving}
            navigate={navigate}
        />
      )}

      {loading && <p className="text-center py-8 text-gray-400 text-sm">Loading…</p>}

      {!loading && rows.length === 0 && editing !== "new" && (
        <div className="text-center py-12 text-gray-400">
          <p className="text-sm">No scheduled notifications yet.</p>
          <p className="text-xs mt-1">Click "+ Add Notification" to schedule one.</p>
        </div>
      )}

      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.id}>
            {editing?.id === row.id ? (
              <NotifForm
                initial={initialForEdit(row)}
                contest={contest}
                isEdit
                onSave={handleSave}
                onCancel={() => setEditing(null)}
                saving={saving}
                  navigate={navigate}
              />
            ) : (
              <div className="rounded-xl border border-gray-200 bg-white p-4 flex flex-wrap items-start gap-4">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-gray-800">
                      {NOTIF_TYPES.find((t) => t.value === row.type)?.label || row.type}
                    </span>
                    <Badge cls={STATUS_CLS[row.status] || STATUS_CLS.PENDING}>
                      {row.status}
                    </Badge>
                  </div>

                  <p className="text-xs text-gray-500">
                    Scheduled: <span className="text-gray-700 font-medium">{fmt(row.scheduledAt)}</span>
                    {row.sentAt && (
                      <> · Sent: <span className="text-gray-700">{fmt(row.sentAt)}</span>
                      {" "}({row.sentCount} users)</>
                    )}
                  </p>

                  <p className="text-xs text-gray-500">
                 To: <span className="text-gray-700">
  {TARGETS.find((t) => t.value === row.target)?.label || row.target}
  {row.target === "CUSTOM_USERS" && Array.isArray(row.customUserIds) && ` (${row.customUserIds.length})`}
</span>
                    &nbsp;·&nbsp;
                    Channels: <span className="text-gray-700">
                      {Object.entries(row.channels || {}).filter(([, v]) => v).map(([k]) => k).join(", ") || "none"}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500">
                    Format:{" "}
                    <span className="text-gray-700">
                      {row.withImage ? "With image" : "Content only"}
                    </span>
                    {row.withImage && row.imageUrl && (
                      <>
                        {" · "}
                        <a href={row.imageUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                          view image
                        </a>
                      </>
                    )}
                  </p>

                  {row.message && (
                    <p className="text-xs text-gray-500 italic">"{row.message}"</p>
                  )}
                  {row.title && (
                    <p className="text-xs text-gray-500">Title: {row.title}</p>
                  )}
                  {row.whatsappTemplateName && (
                    <p className="text-xs text-gray-500">WhatsApp template: {row.whatsappTemplateName}</p>
                  )}
                  {row.errorLog && (
                    <p className="text-xs text-red-500 whitespace-pre-line">{row.errorLog}</p>
                  )}
                </div>

               <div className="flex gap-3 items-center shrink-0 pt-1">
  {showEdit && (
    <button
      type="button"
      disabled={running === row.id || row.status === "SENDING"}
      onClick={() => handleRun(row.id)}
      className="text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
    >
      {running === row.id ? "Sending…" : "Send now"}
    </button>
  )}
  {showEdit && (
    <button
      type="button"
      onClick={() => setEditing(row)}
      className="text-xs font-medium text-green-700 hover:text-green-900"
    >
      Edit
    </button>
  )}
  {showDelete && (
    <button
      type="button"
      onClick={() => handleDelete(row.id)}
      className="text-xs font-medium text-red-500 hover:text-red-700"
    >
      Delete
    </button>
  )}
</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// SELECT WINNERS TAB (multi-select)
// Filters: pending spin / all entries / winners
// ─────────────────────────────────────────────

const WINNER_FILTERS = [
  { key: "PENDING_SPIN", label: "Pending spin" },
  { key: "ALL",          label: "All entries" },
  { key: "WINNERS",      label: "Winners" },
];

function SelectWinnersTab({ contest, navigate, onChanged }) {
  
   const { canEdit, isAdmin } = usePermissions("Offer Management - Contests Notifications");
  const showEdit = isAdmin || canEdit;
  
  const [filter, setFilter] = useState(contest.contestType === "SPIN" ? "PENDING_SPIN" : "ALL");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [winners, setWinners] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [announce, setAnnounce] = useState(true);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadWinners = useCallback(async () => {
    const wData = await api("contest-winners", { id: contest.id }, navigate);
    if (wData?.success) setWinners(wData.data || []);
  }, [contest.id, navigate]);

  const loadUsers = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const data = await api(
        "contest-eligible-users",
        { contest_id: contest.id, filter, search, page: p, limit: 50 },
        navigate
      );
      if (data?.success) {
        setRows(data.data || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotal(data.pagination?.total || 0);
        setPage(p);
      } else if (data) {
        toast.error(data.message || "Failed to load users");
      }
    } finally {
      setLoading(false);
    }
  }, [contest.id, filter, search, navigate]);

  useEffect(() => { loadWinners(); }, [loadWinners]);

  // search is debounced; filter change reloads from page 1
  useEffect(() => {
    const t = setTimeout(() => loadUsers(1), 300);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const winnerMap = new Map(winners.map((w) => [w.userId, w]));
  const selectable = rows.filter((r) => !r.isWinner && !winnerMap.has(r.userId));
  const allOnPage = selectable.length > 0 && selectable.every((r) => selected.has(r.userId));

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      selectable.forEach((r) => (allOnPage ? next.delete(r.userId) : next.add(r.userId)));
      return next;
    });

  const handleSelectWinners = async () => {
     if (!showEdit) return toast.error("You don't have permission to select winners.");
    if (selected.size === 0) { toast.error("Select at least one user"); return; }
    if (!window.confirm(
      `Make ${selected.size} user(s) winners? Rewards are granted immediately${announce ? " and the result is announced" : ""}.`
    )) return;

    setSaving(true);
    try {
      const data = await api(
        "contest-select-winners",
        { contest_id: contest.id, user_ids: [...selected], announce_now: announce },
        navigate
      );
      if (data?.success) {
        toast.success(data.message || "Winners selected");
        if (data.data?.announceNote) toast(data.data.announceNote);
        const skipped = data.data?.skipped || [];
        if (skipped.length) {
          toast(`Skipped: ${skipped.slice(0, 3).map((s) => `#${s.userId} (${s.reason})`).join(", ")}${skipped.length > 3 ? "…" : ""}`);
        }
        setSelected(new Set());
        onChanged();
      } else {
        toast.error(data?.message || "Failed");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* FILTERS + SEARCH */}
      <div className="flex flex-wrap items-center gap-2">
        {WINNER_FILTERS
          .filter((f) => f.key !== "PENDING_SPIN" || contest.contestType === "SPIN")
          .map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-3 h-9 rounded-lg text-xs font-medium border ${
                filter === f.key
                  ? "bg-green-700 text-white border-green-700"
                  : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        <input
          className={`${inputCls} w-full max-w-none sm:w-auto sm:max-w-xs`}
          placeholder="Search name or mobile"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* SUMMARY + ACTION */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {total} user{total !== 1 ? "s" : ""} in this list · {winners.length} winner{winners.length !== 1 ? "s" : ""} so far · {selected.size} selected
        </p>
       {showEdit && selected.size > 0 && (
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={announce}
                onChange={(e) => setAnnounce(e.target.checked)}
                className="rounded"
              />
              Announce now
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={handleSelectWinners}
              className="px-5 h-9 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 text-white text-sm font-semibold"
            >
              {saving ? "Processing…" : `Make ${selected.size} winner${selected.size !== 1 ? "s" : ""}`}
            </button>
          </div>
        )}
      </div>
      {announce && selected.size > 0 && (
        <p className="text-xs text-gray-400">
          "Announce now" only works after the contest has ended. Before that the winners are saved
          and you can announce later.
        </p>
      )}

      {loading && <p className="text-center py-8 text-gray-400 text-sm">Loading…</p>}

      {!loading && (
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allOnPage}
                    disabled={selectable.length === 0}
                    onChange={toggleAll}
                    className="rounded"
                  />
                </th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Payments</th>
                <th className="px-4 py-3">Total Amount</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                    No users found.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const winner = winnerMap.get(r.userId);
                const isWinner = r.isWinner || !!winner;
                const isSelected = selected.has(r.userId);
                const st = winner
                  ? WINNER_STATUS[winner.status] || { label: winner.status, cls: "bg-gray-100 border-gray-200 text-gray-600" }
                  : null;

                return (
                  <tr
                    key={r.userId}
                    className={`${isWinner ? "opacity-60" : "cursor-pointer hover:bg-gray-50"} ${isSelected ? "bg-green-50" : ""}`}
                    onClick={() => !isWinner && toggle(r.userId)}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isWinner}
                        onChange={() => toggle(r.userId)}
                        onClick={(ev) => ev.stopPropagation()}
                        className="rounded"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{r.name || `User #${r.userId}`}</p>
                      <p className="text-xs text-gray-500">{formatPhoneNumber(r) || `ID ${r.userId}`}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{r.entries}</td>
                    <td className="px-4 py-3 text-gray-700">
                      ₹{Number(r.totalAmount).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      {st ? (
                        <Badge cls={st.cls}>{st.label}</Badge>
                      ) : r.pendingSpin ? (
                        <Badge cls="bg-amber-50 border-amber-200 text-amber-700">Not spun</Badge>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-gray-600 pt-1">
          <span>Page {page} of {totalPages} (selections are kept across pages)</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => loadUsers(page - 1)}
              className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => loadUsers(page + 1)}
              className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────

export default function ContestNotifications() {
  const navigate = useNavigate();
const { canView, isAdmin } = usePermissions("Offer Management - Contests Notifications");
  const showView = isAdmin || canView;

  const [contests, setContests] = useState([]);
  const [loadingContests, setLoadingContests] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState("notifications");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadContests = useCallback(async () => {
    if (!showView) return;
    setLoadingContests(true);
    try {
      const data = await api("contest-list", { limit: 100 }, navigate);
      if (data?.success) setContests(data.data || []);
      else toast.error(data?.message || "Failed to load contests");
    } finally {
      setLoadingContests(false);
    }
  }, [navigate,showView]);

  useEffect(() => { loadContests(); }, [loadContests]);

  const contest = contests.find((c) => String(c.id) === String(selectedId)) || null;

  const tabCls = (key) =>
    `px-5 h-10 text-sm font-medium border-b-2 transition-colors ${
      tab === key
        ? "border-green-700 text-green-700"
        : "border-transparent text-gray-500 hover:text-gray-800"
    }`;
if (!showView) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400">
        You don't have permission to view this page.
      </div>
    );
  }
  return (
    <div className="w-full">
      {/* PAGE HEADER */}
      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-green-700">Contest Notifications</h1>
        <p className="mt-1 text-sm text-gray-500">
          Schedule notifications at multiple times and manually select winners for a contest.
        </p>
      </div>

      {/* CONTEST SELECTOR */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-5">
        <label className="block text-sm font-medium text-gray-700 mb-2">Select Contest</label>
        {loadingContests ? (
          <p className="text-sm text-gray-400">Loading contests…</p>
        ) : (
          <select
            className="w-full max-w-lg h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-600/10"
            value={selectedId}
            onChange={(e) => { setSelectedId(e.target.value); setTab("notifications"); }}
          >
            <option value="">— Choose a contest —</option>
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.state || c.status})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* CONTENT */}
      {!contest ? (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-16 text-center text-gray-400">
          <p className="text-base font-medium">No contest selected</p>
          <p className="text-sm mt-1">Choose a contest above to manage its notifications and winners.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {/* CONTEST SUMMARY */}
          <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-4 justify-between">
            <div>
              <p className="font-semibold text-gray-800">{contest.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {contest.contestType} · Min ₹{Number(contest.minAmount).toLocaleString("en-IN")}
                {" "}· {contest.winnersIssued ?? 0}/{contest.winnersCount} winners
                {" "}· {contest.participants ?? 0} entered
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                Start {fmt(contest.startDate)} · End {fmt(contest.endDate)} · Result {fmt(contest.announcementDate)}
              </p>
            </div>
            <span className={`inline-block rounded-full border px-3 py-1 text-xs font-medium ${
              contest.state === "LIVE"
                ? "bg-green-50 border-green-200 text-green-700"
                : contest.state === "UPCOMING"
                ? "bg-blue-50 border-blue-200 text-blue-700"
                : contest.state === "ENDED"
                ? "bg-amber-50 border-amber-200 text-amber-700"
                : "bg-gray-100 border-gray-200 text-gray-600"
            }`}>
              {contest.state || contest.status}
            </span>
          </div>

          {/* TABS */}
          <div className="px-6 border-b border-gray-100 flex gap-1">
            <button type="button" onClick={() => setTab("notifications")} className={tabCls("notifications")}>
              Scheduled Notifications
            </button>
            <button type="button" onClick={() => setTab("winners")} className={tabCls("winners")}>
              Select Winners
            </button>
          </div>

          {/* TAB CONTENT */}
          <div className="p-6">
            {tab === "notifications" && (
              <NotificationsTab
                key={`notif-${contest.id}`}
                contest={contest}
                navigate={navigate}
              />
            )}
            {tab === "winners" && (
              <SelectWinnersTab
                key={`winners-${contest.id}-${refreshKey}`}
                contest={contest}
                navigate={navigate}
                onChanged={() => {
                  setRefreshKey((k) => k + 1);
                  loadContests(); // refresh winners count in the summary
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}