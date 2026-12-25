/* Order notifications worker (Save / Sell / Buy / SIP / Chit join).
 * Lives in /public so it is served at /order-push-sw.js.
 * Separate from /support-push-sw.js on purpose (one scope = one worker). */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    console.error("Unable to parse order notification:", error);
  }

  const title = payload.title || "New order";
  const options = {
    body: payload.body || "",
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: payload.tag || "order-notification",
    renotify: true,
    requireInteraction: true,
    data: { url: payload.url || "/", ...(payload.data || {}) }, // ← url lands here
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clients) => {
        const existingClient = clients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        );

        if (existingClient) {
          // Tab already open — tell React to navigate without reload
          existingClient.postMessage({
            type: "ORDER_PUSH_NAVIGATE",
            url: `${target.pathname}${target.search}${target.hash}`,
          });
          try {
            return await existingClient.focus();
          } catch {
            return self.clients.openWindow(target.href);
          }
        }

        // No open tab — open directly at the right page
        return self.clients.openWindow(target.href);
      }),
  );
});

