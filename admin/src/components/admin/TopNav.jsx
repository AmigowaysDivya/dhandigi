import {
  Bell,
  MessageCircle,
  Search,
  ChevronDown,
  Sun,
  Moon,
  Menu,
  User,
  KeyRound,
  LogOut,
  Loader2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { getInitials, getUserFromToken } from "../../utils/auth";
import { confirmToggle } from "../../components/ui/ConfirmToggle";
import { logoutCurrentSession } from "../../hooks/useSessionGuard";
import { GetbaseUrl_Url, baseUrl } from "../../api/Urls";
import { toast } from "sonner";
import useOrderWebPush from "../../pages/Useorderwebpush/Useorderwebpush";
import LanguageSwitcher from "./LanguageSwitcher"; // 🌐 Google Translate language switcher (same folder as TopNav)

const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

const decodeVapidKey = (key) => {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const base64 = `${key}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);

  return Uint8Array.from(rawData, (character) => character.charCodeAt(0));
};

export default function TopNav({ setMobileOpen }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [waitingSupportCount, setWaitingSupportCount] = useState(0);
  const menuRef = useRef(null);

  const user = getUserFromToken() || { name: "Admin", email: "" };
  const isEmployee = getStoredUser().user_type === "employee";
  const { status: orderPushStatus, enable: enableOrderPush } =
    useOrderWebPush({ enabled: !isEmployee });

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
  };

  // close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (isEmployee) return undefined;

    const token = localStorage.getItem("token");
    if (!token) return undefined;

    let active = true;
    const refreshWaitingCount = async () => {
      try {
        const response = await fetch(GetbaseUrl_Url("admin/support/list"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: "WAITING", page: 1, limit: 1 }),
        });
        const result = await response.json();

        if (!response.ok || result.success === false) {
          throw new Error(result.message || "Unable to load support requests");
        }

        if (active) {
          setWaitingSupportCount(Number(result.pagination?.total) || 0);
        }
      } catch (error) {
        console.error("Waiting support count error:", error);
      }
    };

    const socket = io(baseUrl.replace(/\/api\/?$/, ""), {
      transports: ["polling", "websocket"],
      auth: { token },
      reconnection: true,
    });

    refreshWaitingCount();
    socket.on("support:new-conversation", refreshWaitingCount);
    socket.on("support:new-message", refreshWaitingCount);
    socket.on("support:resolved", refreshWaitingCount);
    socket.on("support:assigned", refreshWaitingCount);

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [isEmployee]);

  const openSupportChat = async () => {
    navigate("/support-chat");

    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      toast.error("This browser does not support web push notifications");
      return;
    }

    try {
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;

      if (permission !== "granted") return;

      const token = localStorage.getItem("token");
      const configResponse = await fetch(
        GetbaseUrl_Url("admin/support/push-config"),
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const config = await configResponse.json();

      if (!configResponse.ok || config.success === false) {
        throw new Error(config.message || "Unable to configure notifications");
      }

      const registration = await navigator.serviceWorker.register(
        "/support-push-sw.js",
      );
      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(config.data.publicKey),
        });
      }

      const saveResponse = await fetch(
        GetbaseUrl_Url("admin/support/push-subscription"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ subscription }),
        },
      );
      const result = await saveResponse.json();

      if (!saveResponse.ok || result.success === false) {
        throw new Error(result.message || "Unable to enable notifications");
      }
    } catch (error) {
      console.error("Support web push setup error:", error);
      toast.error(error.message || "Unable to enable support notifications");
    }
  };

  const go = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setMenuOpen(false);

    const ok = await confirmToggle({
      title: "Log out?",
      text: "You will be redirected to the login screen.",
      confirmText: "Logout",
    });
    if (!ok) return;

    setLoggingOut(true);
    await logoutCurrentSession();
  };

  return (
    <header className="h-16 border-b border-border bg-card/40 backdrop-blur-xl sticky top-0 z-40 flex items-center justify-between px-6">
      {/* LEFT */}
      <div className="flex items-center gap-4">
        {/* 🍔 MOBILE MENU BUTTON - Only visible on small screens */}
        <button
          onClick={() => setMobileOpen(true)}
          className="p-2 md:hidden rounded-lg bg-secondary/60 border border-border text-muted-foreground hover:text-foreground transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Search Bar - Hidden on very small screens or reduced width */}
        <div className="relative hidden sm:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search anything..."
            className="w-40 md:w-72 h-9 pl-9 pr-4 rounded-lg bg-secondary/60 border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all"
          />
        </div>
      </div>

      {/* RIGHT */}
      <div className="flex items-center gap-3">
        {/* 🌐 LANGUAGE (Google Translate) */}
        <LanguageSwitcher />

        {!isEmployee && (
          <button
            type="button"
            onClick={openSupportChat}
            aria-label={`${waitingSupportCount} waiting support requests. Open support chat`}
            title="Support chat requests"
            className="relative w-9 h-9 rounded-lg bg-secondary/60 border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            {waitingSupportCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground flex items-center justify-center animate-pulse">
                {waitingSupportCount > 99 ? "99+" : waitingSupportCount}
              </span>
            )}
          </button>
        )}

        {/* 🌙 THEME TOGGLE */}
        <button
          onClick={toggleTheme}
          className="w-9 h-9 rounded-lg bg-secondary/60 border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        >
          <Sun className="w-4 h-4 dark:hidden" />
          <Moon className="w-4 h-4 hidden dark:block" />
        </button>

        {/* 🔔 General notifications */}
        <button
          type="button"
          onClick={() => {
            navigate("/order-notifications");
            if (orderPushStatus === "disabled") enableOrderPush();
          }}
          aria-label="Open general notifications"
          title={
            orderPushStatus === "enabled"
              ? "General notifications (order alerts on)"
              : orderPushStatus === "disabled"
                ? "General notifications (click to enable order alerts)"
                : "General notifications"
          }
          className="relative w-9 h-9 rounded-lg bg-secondary/60 border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        >
          <Bell className="w-4 h-4" />
          {orderPushStatus === "enabled" && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-green-500" />
          )}
          {orderPushStatus === "disabled" && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
          )}
        </button>

        {/* 👤 Profile */}
        <div className="relative" ref={menuRef}>
          <div
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/60 border border-border cursor-pointer hover:bg-secondary transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
              {getInitials(user.name)}
            </div>
            <span className="text-sm font-medium text-foreground hidden sm:block capitalize max-w-[120px] truncate">
              {user.name}
            </span>
            <ChevronDown
              className={`w-3 h-3 text-muted-foreground transition-transform ${menuOpen ? "rotate-180" : ""}`}
            />
          </div>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-lg border border-border bg-card shadow-lg overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-border">
                <p className="text-sm font-semibold text-foreground capitalize truncate">
                  {user.name}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {user.email}
                </p>
              </div>
              <button
                onClick={() => go("/my-profile")}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors"
              >
                <User className="w-4 h-4" /> My Profile
              </button>
              <button
                onClick={() => go("/change-password")}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-secondary transition-colors"
              >
                <KeyRound className="w-4 h-4" /> Change Password
              </button>

              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-600 border-t border-border hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 transition-colors disabled:opacity-60"
              >
                {loggingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}