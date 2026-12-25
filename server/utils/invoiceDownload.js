// utils/invoiceDownload.js
const crypto = require("crypto");
const prisma = require("../prisma");                    // adjust to your prisma import
const { generateInvoicePdf } = require("../utils/Invoice/invoiceService"); // adjust to where it lives
const { displayPaymentMethod, extractUtr } = require("../utils/Invoice/invoiceHelpers");
const SECRET =
  process.env.INVOICE_LINK_SECRET || process.env.JWT_SECRET || "change-me";

const PAID_STATUSES = ["paid", "success", "completed", "approved"];


const sign = (orderId, exp) =>
  crypto.createHmac("sha256", SECRET).update(`${orderId}.${exp}`).digest("hex");

function buildInvoiceUrl(order, ttlDays = 30) {
  const exp = Date.now() + ttlDays * 24 * 60 * 60 * 1000;
  return `${process.env.BASE_URL}/api/digigold/order/${order.id}/invoice?exp=${exp}&sig=${sign(order.id, exp)}`;
}

function verifyInvoiceLink(orderId, exp, sig) {
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const a = Buffer.from(sign(orderId, exp));
  const b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- invoice data ---------- */

async function buildInvoiceData(order) {
  const isSip = order.orderType === "sip";

const [customer, address, shipping, billing, subscription, txn] = await Promise.all([
  prisma.amigoUsers.findUnique({ where: { id: order.userId } }),
  prisma.amigoUserAddress.findFirst({ where: { userId: order.userId } }),
  prisma.amigoShippingAddress
    .findFirst({
      where: { userId: order.userId },
      orderBy: [{ primary: "desc" }, { id: "desc" }],
    })
    .catch(() => null),
  prisma.amigoUserBillingAddress
    .findFirst({ where: { userId: order.userId } })
    .catch(() => null),
    isSip && order.sipSubscriptionDbId
      ? prisma.digigoldSipSubscription.findUnique({
          where: { id: order.sipSubscriptionDbId },
        })
      : null,
    prisma.digiTransaction
      .findFirst({
        where: { orderId: order.id },
        orderBy: { id: "desc" },
        select: { paymentType: true, gatewayName: true, gatewayResponse: true },
      })
      .catch(() => null),
  ]);
const joinAddr = (...xs) =>
  xs
    .filter((x) => x !== null && x !== undefined && String(x).trim() !== "")
    .map(String)
    .join(", ");

const profileAddr = joinAddr(
  address?.address, address?.locality, address?.area, address?.landmark,
  address?.city, address?.district, address?.state,
  address?.postalCode, address?.country,
);
const shippingAddr = shipping
  ? joinAddr(shipping.address1, shipping.address2, shipping.city,
      shipping.state, shipping.postalCode, shipping.country)
  : "";
const billingAddr = billing
  ? joinAddr(billing.billAddStreetAddress, billing.billAddLocality,
      billing.billAddCity, billing.billAddState,
      billing.billAddPostalCode, billing.billAddCountry)
  : "";

// use the most complete address on file
const fullAddress =
  [billingAddr, shippingAddr, profileAddr].sort((a, b) => b.length - a.length)[0] ||
  customer?.address ||
  "";

  const isSilver = String(order.metalType || "").toLowerCase() === "silver";

  const type = isSip
  ? (isSilver ? "digisilver_sip_order" : "digigold_sip_order")
  : (isSilver ? "digisilver_standard_order" : "digigold_standard_order");

  const data = {
    customerName: customer?.fullName || "",
    customerId: customer?.customerId || customer?.id || "",
    phoneNumber: customer?.phoneNumber || "",
    email: customer?.email || "",
address: fullAddress,

    orderNo: order.orderNo || "",
    orderDate: order.createdAt,
    paymentStatus: order.paymentStatus,
txnId:
  extractUtr(order.gatewayResponse) ||
  order.gatewayOrderId ||
  order.txnId ||
  "",
paymentType: displayPaymentMethod(
  txn?.paymentType, order.paymentType, txn?.gatewayName, order.gatewayName
),

    planName: order.planName || subscription?.planName || "",
    metalType: order.metalType || "",
    caratType: order.caratType || "",
    goldRate: order.goldRate,
    goldGrams: order.goldGrams,
    amount: order.amount,
    gst: order.gst,
    totalAmount: order.totalAmount,
    gatewayName: txn?.gatewayName || order.gatewayName || "",

    ...(isSip &&
      subscription && {
        subscriptionId: subscription.id,
        frequency: subscription.frequency || "",
        installmentNo: order.sipInstallmentNo || 1,
        totalInstallments:
          order.sipTotalInstallments || subscription.totalInstallments || 0,
        startDate: subscription.startDate,
        nextDueDate: subscription.nextDueDate,
      }),
  };

  return { type, data };
}

/* ---------- shared sender (no auth here; callers must authorise) ---------- */

async function sendInvoice(req, res) {
  const orderId = Number(req.params.id);
  const { inline } = req.query;

  const order = await prisma.digigoldOrder.findUnique({ where: { id: orderId } });
  if (!order) {
    return res.status(404).json({ status: false, message: "Order not found." });
  }

  const paid = PAID_STATUSES.includes(
    String(order.paymentStatus || "").toLowerCase().trim(),
  );
  if (!paid) {
    return res.status(409).json({
      status: false,
      message: "Invoice is available only after successful payment.",
    });
  }

  const { type, data } = await buildInvoiceData(order);
  const pdf = await generateInvoicePdf({ type, data });
  if (!Buffer.isBuffer(pdf)) throw new Error("Invoice PDF could not be generated.");

  const fileName = `Invoice-${String(order.orderNo).replace(/[^\w.-]/g, "_")}.pdf`;

  res.set({
    "Content-Type": "application/pdf",
    "Content-Length": pdf.length,
    "Content-Disposition": `${inline === "1" ? "inline" : "attachment"}; filename="${fileName}"`,
    "Cache-Control": "private, no-store",
  });
  return res.status(200).send(pdf);
}

function fail(res, err) {
  console.error("[order-invoice]", err);
  // never send err.stack to the client
  return res.status(500).json({ status: false, message: "Could not generate invoice." });
}

/* ---------- route handlers ---------- */

// Public: customer / app link, protected by the signed ?exp&sig link
async function invoiceDownloadHandler(req, res) {
  try {
    const orderId = Number(req.params.id);
    const { exp, sig } = req.query;

    if (!Number.isInteger(orderId)) {
      return res.status(400).json({ status: false, message: "Invalid order id." });
    }
    if (!verifyInvoiceLink(orderId, exp, sig)) {
      return res
        .status(403)
        .json({ status: false, message: "Invoice link is invalid or has expired." });
    }
    return await sendInvoice(req, res);
  } catch (err) {
    return fail(res, err);
  }
}

// Admin panel: NO signed link. Mount ONLY behind your admin auth middleware.
async function adminInvoiceDownloadHandler(req, res) {
  try {
    if (!Number.isInteger(Number(req.params.id))) {
      return res.status(400).json({ status: false, message: "Invalid order id." });
    }
    return await sendInvoice(req, res);
  } catch (err) {
    return fail(res, err);
  }
}

module.exports = {
  buildInvoiceUrl,
  buildInvoiceData,
  invoiceDownloadHandler,
  adminInvoiceDownloadHandler,
};