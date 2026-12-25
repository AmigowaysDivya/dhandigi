self.addEventListener("push", (event) => {
  let payload = {};

  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    console.error("Unable to parse support notification:", error);
  }

  const title = payload.title || "New support request";
  const options = {
    body: payload.body || "A customer requested human support",
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: payload.conversationId
      ? `support-${payload.conversationId}`
      : "support-request",
    data: { url: payload.url || "/support-chat" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(
    event.notification.data?.url || "/support-chat",
    self.location.origin,
  ).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(
      (clients) => {
        const existingClient = clients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        );

        if (existingClient) {
          return existingClient.navigate(targetUrl).then((client) => {
            if (client) return client.focus();
            return self.clients.openWindow(targetUrl);
          });
        }

        return self.clients.openWindow(targetUrl);
      },
    ),
  );
});
