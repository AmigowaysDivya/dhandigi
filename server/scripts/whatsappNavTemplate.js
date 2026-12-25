/**
 * WhatsApp template with a navigation (URL) button.
 *
 * Usage (place in your scripts/ folder):
 *   node scripts/whatsappNavTemplate.js create           submit the template to Meta
 *   node scripts/whatsappNavTemplate.js status           check approval status
 *   node scripts/whatsappNavTemplate.js send save-gold   send one link
 *   node scripts/whatsappNavTemplate.js send all         send every link
 */
require("dotenv").config();
const prisma = require("../prisma");

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v26.0"}`;
// Same button base as your bulk sender
const BASE = process.env.WHATSAPP_BUTTON_URL_BASE || "https://dhandigigold.com/";
const TEMPLATE_NAME = process.env.WA_NAV_TEMPLATE || "sona_navigation_link_v1";
const LANGUAGE = "en_US";
const CATEGORY = "MARKETING";
const DELAY_MS = 5000;
const USER_IDS = [8, 71, 454];

const LINKS = [
  "save-gold",
  "buy-gold",
  "online-shopping",
  "shop",
  "invite-friends",
  "spin",
  "systematic-investment",
  "sell-gold",
  "gifting",
  "savings-calculator",
  "product/6ae1e826111bb3711f035fda",
  "cart",
  "wish-list",
  "save-for-later",
  "checkout",
  "coupon-code",
  "orders",
  "plans",
  "add-customer",
  "home",
  "graph",
  "my-saving-schemes",
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// "product/6ae1..." -> "Product", "my-saving-schemes" -> "My Saving Schemes"
const pageName = (slug) =>
  slug
    .split("/")[0]
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

async function graph(path, token, body) {
  const response = await fetch(`${GRAPH}/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok || data.error) {
    const e = data.error || {};
    throw new Error(
      [e.code, e.message, e.error_data?.details, e.error_user_msg]
        .filter(Boolean)
        .join(" | ") || `HTTP ${response.status}`,
    );
  }
  return data;
}

async function getContext() {
  const s = await prisma.amigoWhatsappSettings.findFirst();
  if (
    !s?.fbAccessToken ||
    !s.whatsappAppId ||
    !s.appSecret ||
    !s.whatsappBusinessAccountId
  ) {
    throw new Error("WhatsApp Meta credentials are not configured.");
  }

  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: s.whatsappAppId,
    client_secret: s.appSecret,
    fb_exchange_token: s.fbAccessToken,
  });
  const response = await fetch(`${GRAPH}/oauth/access_token?${params}`);
  const data = await response.json();
  if (!data.access_token) {
    throw new Error(data.error?.message || "Unable to authenticate with Meta.");
  }
  return { token: data.access_token, wabaId: s.whatsappBusinessAccountId };
}

async function findTemplate({ token, wabaId }) {
  const params = new URLSearchParams({
    name: TEMPLATE_NAME,
    fields: "name,status,category,language,rejected_reason",
  });
  const data = await graph(`${wabaId}/message_templates?${params}`, token);
  return data.data?.find((t) => t.name === TEMPLATE_NAME) || null;
}

async function createTemplate(ctx) {
  const existing = await findTemplate(ctx);
  if (existing) {
    console.log("Template already exists:", existing);
    return;
  }

  const result = await graph(`${ctx.wabaId}/message_templates`, ctx.token, {
    name: TEMPLATE_NAME,
    language: LANGUAGE,
    category: CATEGORY,
    components: [
      { type: "HEADER", format: "TEXT", text: "Sona Dhan" },
      {
        type: "BODY",
        text: "Hello {{1}}, your {{2}} page is ready to view. Tap the button below to open it in Sona Dhan.",
        example: { body_text: [["Customer", "Save Gold"]] },
      },
      {
        type: "BUTTONS",
        buttons: [
          {
            type: "URL",
            text: "Open Now",
            url: `${BASE}{{1}}`, // the slug is filled in at send time
            example: [`${BASE}save-gold`],
          },
        ],
      },
    ],
  });
  console.log("Submitted:", result);
}

async function getPhoneNumberId({ token, wabaId }) {
  if (process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return process.env.WHATSAPP_PHONE_NUMBER_ID;
  }
  const { data = [] } = await graph(`${wabaId}/phone_numbers`, token);
  if (data.length !== 1) {
    console.table(
      data.map((p) => ({ id: p.id, number: p.display_phone_number })),
    );
    throw new Error("Set WHATSAPP_PHONE_NUMBER_ID in .env to the sender's id.");
  }
  return data[0].id;
}

async function sendLinks(ctx, target) {
  if (target !== "all" && !LINKS.includes(target)) {
    throw new Error(`Give "all" or one of: ${LINKS.join(", ")}`);
  }

  const template = await findTemplate(ctx);
  if (template?.status !== "APPROVED") {
    throw new Error(`Template status is ${template?.status || "NOT_FOUND"}.`);
  }

  const phoneNumberId = await getPhoneNumberId(ctx);
  const users = await prisma.amigoUsers.findMany({
    where: { id: { in: USER_IDS } },
    select: { id: true, fullName: true, phoneCode: true, phoneNumber: true },
  });
  const slugs = target === "all" ? LINKS : [target];
  const summary = [];

  for (const [index, slug] of slugs.entries()) {
    for (const user of users) {
      const row = { userId: user.id, slug, accepted: false, detail: "" };
      try {
        const phone = String(user.phoneNumber || "").replace(/\D/g, "");
        if (!phone) throw new Error("No phone number");
        const code = String(user.phoneCode || "91").replace(/\D/g, "");
        const to = phone.length === 10 ? `${code}${phone}` : phone;

        const result = await graph(`${phoneNumberId}/messages`, ctx.token, {
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: TEMPLATE_NAME,
            language: { code: LANGUAGE },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: user.fullName?.trim() || "Customer" },
                  { type: "text", text: pageName(slug) },
                ],
              },
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: slug }],
              },
            ],
          },
        });
        row.accepted = true;
        row.detail = result.messages?.[0]?.id || "";
      } catch (error) {
        row.detail = error.message;
      }
      summary.push(row);
    }
    if (index < slugs.length - 1) await sleep(DELAY_MS);
  }

  console.table(summary);
}

// Read-only: shows the sender numbers and which apps receive webhooks
async function checkSender({ token, wabaId }) {
  const fields =
    "id,display_phone_number,verified_name,status,quality_rating,platform_type,code_verification_status,health_status";
  console.log(
    JSON.stringify(
      await graph(`${wabaId}/phone_numbers?fields=${fields}`, token),
      null,
      2,
    ),
  );
  console.log(
    "Webhook apps:",
    JSON.stringify(await graph(`${wabaId}/subscribed_apps`, token), null, 2),
  );
}

async function main() {
  const [command, target] = process.argv.slice(2);
  if (!["create", "status", "send", "check"].includes(command)) {
    throw new Error("Use: create | status | check | send <slug|all>");
  }

  const ctx = await getContext();
  if (command === "create") await createTemplate(ctx);
  if (command === "status") console.log(await findTemplate(ctx));
  if (command === "check") await checkSender(ctx);
  if (command === "send") await sendLinks(ctx, target);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());