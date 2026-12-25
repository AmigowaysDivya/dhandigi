import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Settings2,
  Shield,
  X,
  FileText,
  Laptop,
  Smartphone,
  Monitor,
  CheckCircle2,
} from "lucide-react";
import { GetbaseUrl_Url } from "../../api/Urls";
import { getUserFromToken, getInitials } from "../../utils/auth";
import { confirmToggle, showToast } from "../../components/ui/ConfirmToggle";
import { forceLogout } from "../../hooks/useSessionGuard";

// ───────────── Theme Classes ─────────────
const BTN_PRIMARY =
  "flex items-center gap-2 rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60";
const BTN_OUTLINE =
  "flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-secondary";
const INPUT =
  "w-full h-10 px-3 rounded-lg bg-secondary/60 border border-border text-sm text-foreground outline-none transition focus:border-green-700 focus:ring-1 focus:ring-green-200 dark:focus:border-emerald-500 dark:focus:ring-emerald-900";
const BADGE_GREEN =
  "inline-flex items-center gap-1 rounded-md bg-green-50 text-green-700 dark:bg-emerald-900/30 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-bold";
const BADGE_GRAY =
  "inline-flex items-center rounded-md bg-secondary text-muted-foreground px-2 py-0.5 text-[11px] font-medium";

// ───────────── Shared helper ─────────────
const formatDate = (dateStr) => { return formatSystemDate(dateStr, "-"); };

// ───────────── 1. ACTIVE LOGGED-IN SESSIONS TABLE (Login Activity Tab) ─────────────
const ActiveSessionsTable = () => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loggingOutKey, setLoggingOutKey] = useState(null);

  const fetchSessions = useCallback(async (isPolling = false) => {
    try {
      if (!isPolling) setLoading(true);

      const token = localStorage.getItem("token");
      if (!token) return forceLogout();

      const res = await fetch(GetbaseUrl_Url("user/sessions"), {
        headers: { Authorization: `Bearer ${token}` },
      });

      // 401 = this device's session was revoked
      if (res.status === 401) return forceLogout();

      const result = await res.json();
      if (result.status) {
        setSessions(result.data || []);
      } else if (!isPolling) {
        showToast({
          icon: "error",
          title: result.message || "Failed to load active sessions",
        });
      }
    } catch (e) {
      if (!isPolling) {
        console.error(e);
        showToast({ icon: "error", title: "Failed to load active sessions" });
      }
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Keep the table fresh (logout detection itself is handled by the layout hook)
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) fetchSessions(true);
    }, 10000);
    return () => clearInterval(id);
  }, [fetchSessions]);

  const handleLogout = async (session) => {
    const isSelf = session.isCurrentSession;

    const ok = await confirmToggle({
      title: isSelf ? "Log out this device?" : "Force log out this session?",
      text: isSelf
        ? "You will be redirected to the login screen."
        : "This device will be immediately disconnected from your account.",
      confirmText: "Logout",
    });

    if (!ok) return;

    try {
      setLoggingOutKey(session.sessionKey);
      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("user/sessions/logout"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionKey: session.sessionKey,
          id: session.id,
        }),
      });

      const result = await res.json();
      if (result.status) {
        showToast({ title: "Device logged out successfully" });
        if (isSelf) {
          localStorage.clear();
          window.location.href = "/login";
          return;
        }
        fetchSessions();
      } else {
        showToast({
          icon: "error",
          title: result.message || "Failed to log out device",
        });
      }
    } catch (e) {
      console.error(e);
      showToast({ icon: "error", title: "Something went wrong" });
    } finally {
      setLoggingOutKey(null);
    }
  };

  const getDeviceIcon = (deviceType) => {
    const t = (deviceType || "").toLowerCase();
    if (t.includes("mobile") || t.includes("android") || t.includes("iphone")) {
      return <Smartphone className="w-4 h-4 text-muted-foreground" />;
    }
    if (t.includes("desktop") || t.includes("pc")) {
      return <Monitor className="w-4 h-4 text-muted-foreground" />;
    }
    return <Laptop className="w-4 h-4 text-muted-foreground" />;
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[750px] text-sm">
          <thead>
            <tr className="bg-secondary/50 border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-5 py-3.5 w-14">#</th>
              <th className="px-4 py-3.5">Device & Browser</th>
              <th className="px-4 py-3.5">IP Address</th>
              <th className="px-4 py-3.5">Login Time</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-14 text-center">
                  <Loader2 className="mx-auto w-6 h-6 animate-spin text-green-700 dark:text-emerald-400" />
                </td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-14 text-center text-muted-foreground"
                >
                  <FileText className="mx-auto w-8 h-8 mb-2 opacity-40" />
                  No active logged-in devices found
                </td>
              </tr>
            ) : (
              sessions.map((s, i) => {
                const isLoggingOut = loggingOutKey === s.sessionKey;
                return (
                  <tr
                    key={s.sessionKey || s.id || i}
                    className="hover:bg-secondary/30 transition-colors"
                  >
                    <td className="px-5 py-4 text-muted-foreground font-medium">
                      {i + 1}
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="p-1.5 rounded-md bg-secondary/80 border border-border">
                          {getDeviceIcon(s.deviceType)}
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {s.browser || "Google Chrome"}
                          </p>
                          <p className="text-xs text-muted-foreground capitalize">
                            {s.platform || "Windows"} •{" "}
                            {s.deviceType || "Desktop"}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 font-mono text-xs text-muted-foreground">
                      {s.ipAddress || "::1"}
                    </td>

                    <td className="px-4 py-4 whitespace-nowrap text-muted-foreground">
                      {formatDate(s.createdAt)}
                    </td>

                    <td className="px-4 py-4">
                      {s.isCurrentSession ? (
                        <span className={BADGE_GREEN}>
                          <CheckCircle2 className="w-3 h-3" /> Current Device
                        </span>
                      ) : (
                        <span className={BADGE_GRAY}>Active Session</span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        disabled={isLoggingOut}
                        onClick={() => handleLogout(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-900/50 transition disabled:opacity-50"
                      >
                        {isLoggingOut ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LogOut className="w-3.5 h-3.5" />
                        )}
                        <span>Logout</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && sessions.length > 0 && (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground bg-secondary/20">
          <span>Total {sessions.length} active device(s) logged in</span>
        </div>
      )}
    </div>
  );
};

// ───────────── 2. OTHER ACTIVITY TABLE (Other Activity Tab) ─────────────
const OtherActivityTable = ({ userId }) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    total: 0,
    total_pages: 1,
    has_next: false,
  });
  const limit = 10;

  const load = useCallback(
    async (p = 1) => {
      try {
        setLoading(true);
        const token = localStorage.getItem("token");

        const res = await fetch(GetbaseUrl_Url("activity/admin-logs"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            user_id: Number(userId),
            page: p,
            limit,
            category: "OTHER",
          }),
        });

        if (res.status === 401) {
          forceLogout("Session expired. Please log in again.");
          return;
        }

        const result = await res.json();
        if (result.status) {
          setRows(result.data?.logs || []);
          setMeta(
            result.data?.pagination || {
              total: 0,
              total_pages: 1,
              has_next: false,
            },
          );
          setPage(p);
        }
      } catch (e) {
        console.error(e);
        showToast({ icon: "error", title: "Failed to load activity" });
      } finally {
        setLoading(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    if (userId) load(1);
  }, [userId, load]);

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="bg-secondary/50 border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-5 py-3 w-14">#</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Module</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Date & Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-14 text-center">
                  <Loader2 className="mx-auto w-6 h-6 animate-spin text-green-700 dark:text-emerald-400" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="py-14 text-center text-muted-foreground"
                >
                  <FileText className="mx-auto w-8 h-8 mb-2 opacity-40" />
                  No other activity found
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr
                  key={r.id || i}
                  className="hover:bg-secondary/30 transition-colors"
                >
                  <td className="px-5 py-3 text-muted-foreground">
                    {(page - 1) * limit + i + 1}
                  </td>
                  <td className="px-4 py-3">
                    <span className={BADGE_GREEN}>
                      {r.activity || r.action || "-"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-foreground font-medium">
                    {r.module || r.page || "-"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-w-[320px] truncate">
                    {r.description || r.details || "-"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                    {formatDate(r.createdAt || r.created_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {meta.total > 0 && (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span>{meta.total} records</span>
          <div className="flex items-center gap-3">
            <button
              disabled={page <= 1 || loading}
              onClick={() => load(page - 1)}
              className="p-1.5 rounded-md border border-border hover:bg-secondary disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>
              Page {page} of {meta.total_pages || 1}
            </span>
            <button
              disabled={!meta.has_next || loading}
              onClick={() => load(page + 1)}
              className="p-1.5 rounded-md border border-border hover:bg-secondary disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// ───────────── 3. EDIT PROFILE MODAL ─────────────
const EditProfileModal = ({ user, onClose, onSaved }) => {
  const [form, setForm] = useState({
    name: user.name || "",
    email: user.email || "",
    mobile: user.mobile || "",
  });
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast({ icon: "error", title: "Name is required" });
      return;
    }

    try {
      setSaving(true);
      const token = localStorage.getItem("token");

      const res = await fetch(GetbaseUrl_Url("admin/update-profile"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: Number(user.id), ...form }),
      });
      const result = await res.json();

      if (!result.status) {
        showToast({
          icon: "error",
          title: result.message || "Update failed",
        });
        return;
      }
      if (result.data?.token) localStorage.setItem("token", result.data.token);

      showToast({ title: "Profile updated" });
      onSaved(form);
      onClose();
    } catch (err) {
      console.error(err);
      showToast({ icon: "error", title: "Something went wrong" });
    } finally {
      setSaving(false);
    }
  };

  const field = (label, key, type = "text") => (
    <div>
      <label className="block text-xs font-semibold text-muted-foreground mb-1">
        {label}
      </label>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={INPUT}
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="font-semibold text-foreground">Edit Profile</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          {field("Full Name", "name")}
          {field("Email", "email", "email")}
          {field("Mobile", "mobile", "tel")}
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-border">
          <button type="button" onClick={onClose} className={BTN_OUTLINE}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={BTN_PRIMARY}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
          </button>
        </div>
      </form>
    </div>
  );
};

// ───────────── 4. MAIN PAGE COMPONENT ─────────────
const MyProfile = () => {
  const [user, setUser] = useState(() => getUserFromToken());
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("LOGIN");

  if (!user) {
    return (
      <div className="p-6 text-muted-foreground">
        Unable to load profile. Please log in again.
      </div>
    );
  }

  const tabs = [
    { key: "LOGIN", label: "Login Activity", icon: LogIn },
    { key: "OTHER", label: "Other Activity", icon: Settings2 },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Profile Header Card */}
      <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="w-20 h-20 rounded-full bg-green-100 text-green-800 dark:bg-emerald-900/40 dark:text-emerald-400 text-2xl font-bold flex items-center justify-center shrink-0">
          {getInitials(user.name)}
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <h2 className="text-xl font-bold text-foreground capitalize truncate">
            {user.name}
          </h2>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Shield className="w-4 h-4" />{" "}
            <span className="capitalize">{user.role}</span>
          </p>
          {user.email && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground truncate">
              <Mail className="w-4 h-4" /> {user.email}
            </p>
          )}
          {user.mobile && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Phone className="w-4 h-4" /> {formatPhoneNumber(user)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => setEditing(true)} className={BTN_PRIMARY}>
            <Pencil className="w-4 h-4" /> Edit Profile
          </button>
          <Link to="/change-password" className={BTN_OUTLINE}>
            <KeyRound className="w-4 h-4" /> Change Password
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div>
        <div className="flex gap-1 border-b border-border mb-4">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === key
                  ? "border-green-800 text-green-800 dark:border-emerald-400 dark:text-emerald-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {/* LOGIN: active devices with logout | OTHER: non-login activity */}
        {tab === "LOGIN" ? (
          <ActiveSessionsTable />
        ) : (
          <OtherActivityTable userId={user.id} />
        )}
      </div>

      {editing && (
        <EditProfileModal
          user={user}
          onClose={() => setEditing(false)}
          onSaved={(data) => setUser((u) => ({ ...u, ...data }))}
        />
      )}
    </div>
  );
};

export default MyProfile;
