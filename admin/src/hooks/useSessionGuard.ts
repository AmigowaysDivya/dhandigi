import { useEffect, useRef } from "react";
import { GetbaseUrl_Url } from "../api/Urls";
import { showToast } from "../components/ui/ConfirmToggle";

let terminating = false; 

// Clears the local session and redirects to /login.
// Also exported so other files (e.g. MyProfile) can reuse it.
export const forceLogout = (
  message = "This session has been logged out from another device.",
) => {
  if (terminating) return;
  terminating = true;

  localStorage.clear();
  showToast({ icon: "error", title: message });

  setTimeout(() => {
    terminating = false;
    window.location.href = "/login";
  }, 1200);
};

// Polls the server; if this device's session was revoked (401), logs out.
export const useSessionGuard = (intervalMs = 4000) => {
  const busy = useRef(false);

  useEffect(() => {
    const check = async () => {
      if (busy.current || document.hidden) return; // skip overlap / hidden tab

      const token = localStorage.getItem("token");
      if (!token) return forceLogout("Session expired. Please log in again.");

      busy.current = true;
      try {
        const res = await fetch(GetbaseUrl_Url("user/sessions"), {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) forceLogout();
      } catch {
        // network error: ignore, try again on next tick
      } finally {
        busy.current = false;
      }
    };

    check(); // run once immediately
    const id = setInterval(check, intervalMs);

    // check right away when the user returns to the tab
    const onVisible = () => !document.hidden && check();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);
};


export const logoutCurrentSession = async () => {
  terminating = true; // stops the guard from showing "logged out from another device"

  try {
    const token = localStorage.getItem("token");
    if (token) {
      const headers = { Authorization: `Bearer ${token}` };

      const listRes = await fetch(GetbaseUrl_Url("user/sessions"), { headers });
      if (listRes.ok) {
        const result = await listRes.json();
        const current = (result.data || []).find((s: any) => s.isCurrentSession);

        if (current) {
          await fetch(GetbaseUrl_Url("user/sessions/logout"), {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionKey: current.sessionKey,
              id: current.id,
            }),
          });
        }
      }
    }
  } catch (e) {
    console.error(e);
  } finally {
    localStorage.clear();
    window.location.href = "/login";
  }
};