const webPush = require("web-push");
const prisma = require("../prisma");

const isConfigured = () =>
  Boolean(
    process.env.VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT,
  );

const configureWebPush = () => {
  if (!isConfigured()) {
    throw new Error(
      "Web push requires VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT",
    );
  }

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
};

const sendSupportPushNotification = async (conversation) => {
  if (!isConfigured()) {
    console.error(
      "Support web push is not configured; new support request notification was not sent",
    );
    return;
  }

  configureWebPush();

  const subscriptions = await prisma.amigoSupportPushSubscription.findMany();
  const payload = JSON.stringify({
    title: "New support request",
    body: "A customer is waiting for help. Open the admin panel to respond.",
    url: "/support-chat",
    conversationId: conversation.id,
  });

  await Promise.all(
    subscriptions.map(async ({ endpoint, subscription }) => {
      try {
        await webPush.sendNotification(subscription, payload);
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await prisma.amigoSupportPushSubscription.deleteMany({
            where: { endpoint },
          });
          return;
        }

        console.error(
          `Unable to send support web push to subscription ${endpoint}:`,
          error,
        );
      }
    }),
  );
};

module.exports = {
  configureWebPush,
  isConfigured,
  sendSupportPushNotification,
};
