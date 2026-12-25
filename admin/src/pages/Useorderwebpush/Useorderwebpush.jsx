import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

// Separate worker + scope so it never replaces /support-push-sw.js
// (one scope can only hold one service worker).
const SW_URL = "/order-push-sw.js";
const SW_SCOPE = "/order-push/";

const isSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const decodeVapidKey = (key) => {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const base64 = `${key}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from(rawData, (c) => c.charCodeAt(0));
};

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

async function call(path, options = {}) {
  const response = await fetch(GetbaseUrl_Url(path), {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.message || "Request failed");
  }
  return result;
}

// pushManager.subscribe() needs an ACTIVE worker, so wait for it.
const waitForActive = (registration) =>
  new Promise((resolve, reject) => {
    if (registration.active) return resolve(registration);
    const worker = registration.installing || registration.waiting;
    if (!worker) return reject(new Error("Service worker failed to install"));

    const onChange = () => {
      if (worker.state === "activated") {
        worker.removeEventListener("statechange", onChange);
        resolve(registration);
      } else if (worker.state === "redundant") {
        reject(new Error("Service worker install failed"));
      }
    };
    worker.addEventListener("statechange", onChange);
  });

// Registers the worker, subscribes this browser and saves it on the server.
async function subscribeThisBrowser() {
  const { publicKey } = await call("admin-webpush-public-key");

  const registration = await waitForActive(
    await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }),
  );

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidKey(publicKey),
    });
  }

  await call("admin-webpush-subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription }),
  });

  return subscription;
}

/**
 * Browser notifications for new Save / Sell / Buy / SIP / Chit join orders.
 *
 * status: "off" | "unsupported" | "denied" | "disabled" | "enabled"
 */
export default function useOrderWebPush({ enabled = true, listen = true } = {}) {
  const navigate = useNavigate();
  const [status, setStatus] = useState("off");

  // Clicking a notification focuses this tab; the worker then asks us to open
  // the right page without a reload.
useEffect(() => {
  if (!enabled || !listen || !("serviceWorker" in navigator)) return undefined;

  const onMessage = (event) => {
  if (event.data?.type === "ORDER_PUSH_NAVIGATE" && event.data.url) {
    navigate(event.data.url);
  }
};
navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [enabled, listen, navigate]);

  // On load: if the browser already allowed notifications (e.g. for support
  // chat), subscribe silently so the admin does not have to click anything.
  useEffect(() => {
    if (!enabled) {
      setStatus("off");
      return;
    }
    if (!isSupported()) {
      setStatus("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    if (Notification.permission !== "granted") {
      setStatus("disabled");
      return;
    }

    let active = true;
    subscribeThisBrowser()
      .then(() => active && setStatus("enabled"))
      .catch((error) => {
        console.error("Order web push sync error:", error);
        if (active) setStatus("disabled");
      });

    return () => {
      active = false;
    };
  }, [enabled]);

  // Must be called from a click (browser rule for the permission prompt).
  const enable = useCallback(async () => {
    if (!isSupported()) {
      toast.error("This browser does not support web push notifications");
      return false;
    }

    try {
      const permission =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;

      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "disabled");
        if (permission === "denied") {
          toast.error("Notifications are blocked. Allow them in the browser site settings.");
        }
        return false;
      }

      await subscribeThisBrowser();
      setStatus("enabled");
      toast.success("Order notifications enabled");
      return true;
    } catch (error) {
      console.error("Order web push setup error:", error);
      toast.error(error.message || "Unable to enable order notifications");
      return false;
    }
  }, []);

  const disable = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration(SW_SCOPE);
      const subscription = await registration?.pushManager.getSubscription();

      if (subscription) {
        await call("admin-webpush-unsubscribe", {
          method: "POST",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => {});
        await subscription.unsubscribe();
      }
      setStatus("disabled");
      toast.success("Order notifications turned off");
    } catch (error) {
      console.error("Order web push disable error:", error);
      toast.error("Unable to turn off order notifications");
    }
  }, []);

  const sendTest = useCallback(async () => {
    try {
      const result = await call("admin-webpush-test", { method: "POST", body: "{}" });
      const r = result.result || {};
      if (r.success) toast.success("Test notification sent");
      else toast.error(r.message || "Test notification was not sent");
    } catch (error) {
      toast.error(error.message || "Test notification failed");
    }
  }, []);

  return { status, enable, disable, sendTest };
}