// utils/anniversaryCron.js — no cron.schedule() here anymore; scheduling lives in cron/registerCrons.js
const prisma = require("../prisma");
const { sendNotification } = require("./otpService2");

// ============================================================
// Get month/day from stored date
// Supports: YYYY-MM-DD, DD-MM-YYYY, other valid JS date formats
// ============================================================
const getMonthDay = (dateValue) => {
  if (!dateValue) return null;
  const dateString = String(dateValue).trim();

  let match = dateString.match(/^(\d{4})-(\d{2})-(\d{2})/); // YYYY-MM-DD
  if (match) return { month: match[2], day: match[3] };

  match = dateString.match(/^(\d{2})-(\d{2})-(\d{4})/); // DD-MM-YYYY
  if (match) return { month: match[2], day: match[1] };

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return null;
  return {
    month: String(date.getMonth() + 1).padStart(2, "0"),
    day: String(date.getDate()).padStart(2, "0"),
  };
};

// ============================================================
// Send push + template (WhatsApp) notification for one customer
// ============================================================
const sendSpecialDayNotification = async ({ customer, type, purpose }) => {
  try {
    const values = { USERNAME: customer.fullName || "Customer" };
    console.log(`[${type} CRON] ${type} found for user ${customer.id}`);

    let pushResult = null;
    try {
      pushResult = await sendNotification({
        message_type: "push",
        purpose,
        userId: customer.id,
        values,
        data: { type, userId: String(customer.id) },
      });
      if (pushResult?.success) console.log(`[${type} CRON] Push sent successfully - User ${customer.id}`);
      else console.error(`[${type} CRON] Push failed - User ${customer.id}:`, pushResult?.message);
    } catch (pushError) {
      console.error(`[${type} CRON] Push error - User ${customer.id}:`, pushError.message);
    }

    let templateResult = null;
    try {
      templateResult = await sendNotification({
        message_type: "template",
        purpose,
        userId: customer.id,
        email: customer.email,
        mobileNumber: customer.phoneNumber,
        values,
      });
      if (templateResult?.success) console.log(`[${type} CRON] Template notification sent successfully - User ${customer.id}`);
      else console.error(`[${type} CRON] Template notification failed - User ${customer.id}:`, templateResult?.message);
    } catch (templateError) {
      console.error(`[${type} CRON] Template notification error - User ${customer.id}:`, templateError.message);
    }

    return { success: pushResult?.success === true || templateResult?.success === true };
  } catch (error) {
    console.error(`[${type} CRON] Notification failed for user ${customer.id}:`, error.message);
    return { success: false };
  }
};

// ============================================================
// Shared processor for birthday / anniversary
// ============================================================
const processSpecialDay = async ({ customer, field, type, purpose, month, day }) => {
  try {
    const stored = customer.profile?.[field];
    if (!stored) return { applicable: false, success: false };

    const md = getMonthDay(stored);
    if (!md) {
      console.warn(`[${type} CRON] Invalid ${field} for user ${customer.id}:`, stored);
      return { applicable: false, success: false };
    }
    if (md.month !== month || md.day !== day) return { applicable: false, success: false };

    return { applicable: true, ...(await sendSpecialDayNotification({ customer, type, purpose })) };
  } catch (error) {
    console.error(`[${type} CRON] User ${customer.id} failed:`, error.message);
    return { applicable: true, success: false };
  }
};

// ============================================================
// Handler used by the cron manager
// ============================================================
async function run() {
  console.log(`[CUSTOMER SPECIAL DAY CRON] Started at ${new Date().toISOString()}`);

  const now = new Date(); // IST because server.js sets process.env.TZ
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  console.log(`[CUSTOMER SPECIAL DAY CRON] Checking date: ${month}-${day}`);

  const customers = await prisma.amigoUsers.findMany({
    where: {
      status: "1",
      profile: { OR: [{ birthday: { not: null } }, { anniversary: { not: null } }] },
    },
    select: {
      id: true, fullName: true, email: true, phoneNumber: true,
      profile: { select: { birthday: true, anniversary: true } },
    },
  });
  console.log(`[CUSTOMER SPECIAL DAY CRON] Found ${customers.length} customers`);

  const stats = { birthdaySent: 0, birthdayFailed: 0, anniversarySent: 0, anniversaryFailed: 0 };

  for (const customer of customers) {
    const b = await processSpecialDay({ customer, field: "birthday", type: "BIRTHDAY", purpose: "cUSTOMERBIRTHDAY", month, day });
    if (b.applicable) b.success ? stats.birthdaySent++ : stats.birthdayFailed++;

    const a = await processSpecialDay({ customer, field: "anniversary", type: "ANNIVERSARY", purpose: "cUSTOMERANNIVERSARY", month, day });
    if (a.applicable) a.success ? stats.anniversarySent++ : stats.anniversaryFailed++;
  }

  console.log(`[BIRTHDAY] Sent: ${stats.birthdaySent} | Failed: ${stats.birthdayFailed}`);
  console.log(`[ANNIVERSARY] Sent: ${stats.anniversarySent} | Failed: ${stats.anniversaryFailed}`);

  // `failed` > 0 → the manager records the run as PARTIAL
  return {
    checked: customers.length,
    ...stats,
    sent: stats.birthdaySent + stats.anniversarySent,
    failed: stats.birthdayFailed + stats.anniversaryFailed,
  };
}

module.exports = { run };