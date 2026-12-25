require("dotenv").config();
const prisma = require("../prisma");
const { pushNotification, sendWhatsApp } = require("../utils/otpService2");

const BASE = "https://dhandigigold.com";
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

async function sendToUser(userId, slug, index, total) {
  const user = await prisma.amigoUsers.findUnique({
    where: { id: userId },
    select: {
      phoneNumber: true,
      phoneCode: true,
      email: true,
      fullName: true,
    },
  });

  const results = { userId, slug, push: false, whatsapp: false, errors: [] };

  // --- Push Notification ---
  try {
    const pushResult = await pushNotification({
      userId,
      purpose: "deeplink_test",
      manualTitle: `Test ${index + 1}/${total}: ${slug}`,
      manualBody: `Tap to open ${slug}`,
      data: {
        navigation_key: slug,
        deep_link: `${BASE}/${slug}`,
      },
    });
    results.push = pushResult.success;
    if (!pushResult.success) {
      results.errors.push(`push: ${pushResult.error || pushResult.message}`);
    }
  } catch (err) {
    results.errors.push(`push: ${err.message}`);
  }

  // --- WhatsApp Notification ---
  if (user?.phoneNumber) {
    try {
      const waResult = await sendWhatsApp({
        mobileNumber: user.phoneNumber,
        countryCode: user.phoneCode || "91",
        purpose: "chit_upcoming_payment",
        userId,
        values: {
          NAME: user.fullName || "Customer",
          PLAN_NAME: "Gold Chit Plan",
          PASSBOOK_NUMBER: "PB-TEST-001",
          INSTALLMENT_NO: "1",
          TOTAL_INSTALMENTS: "12",
          AMOUNT: "1000",
          DUE_DATE: "10-Dec-2026",
        },
        templateOverride: {
          whatsappTemplateName: "chit_upcoming_payment",
          variables: [
            "NAME",
            "PLAN_NAME",
            "PASSBOOK_NUMBER",
            "INSTALLMENT_NO",
            "TOTAL_INSTALMENTS",
            "AMOUNT",
            "DUE_DATE",
            "DUE_DATE",
          ],
        },
      });
      results.whatsapp = waResult.success || false;
      if (!waResult.success) {
        results.errors.push(`whatsapp: ${waResult.message}`);
      }
    } catch (err) {
      results.errors.push(`whatsapp: ${err.message}`);
    }
  } else {
    results.errors.push("whatsapp: no phone number");
  }

  return results;
}

async function main() {
  const only = process.argv[2];

  if (only && !LINKS.includes(only)) {
    throw new Error(`Unknown slug: ${only}`);
  }

  const list = only ? [only] : LINKS;
  const summary = [];

  for (const [index, slug] of list.entries()) {
    console.log(`\n[${index + 1}/${list.length}] Testing slug: ${slug}`);

    const batchResults = await Promise.all(
      USER_IDS.map((userId) => sendToUser(userId, slug, index, list.length))
    );

    summary.push(...batchResults);

    if (index < list.length - 1) await sleep(DELAY_MS);
  }

  console.log("\n=== SUMMARY ===");
  console.table(
    summary.map((r) => ({
      userId: r.userId,
      slug: r.slug,
      push: r.push ? "✅" : "❌",
      whatsapp: r.whatsapp ? "✅" : "❌",
      errors: r.errors.join(" | ") || "",
    }))
  );
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });