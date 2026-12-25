const express = require("express");
const prisma = require("../prisma");
const router = express.Router();

const {
  sendExcel,
  sendPdf,
  buildExportFileName,
} = require("../utils/exportUtil");

// Shared shaping so excel/pdf/print all agree
function shapeCustomerRow(c) {
  return {
    customerId: c.customerId || "-",
    fullName: c.fullName || "-",
    phoneNumber: c.phoneNumber || "-",
    email: c.email || "-",
    status: String(c.status) === "1" ? "Active" : "Inactive",
    isVerified: String(c.isVerified) === "1" ? "Verified" : "Not Verified",
    referBy: c.referByCustomer?.fullName || "No Referral",
    created: c.created ? new Date(c.created).toLocaleDateString("en-IN") : "-",
  };
}

const EXPORT_COLUMN_LABELS = {
  customerId: "Customer ID",
  fullName: "Customer Name",
  phoneNumber: "Mobile",
  email: "Email",
  status: "Status",
  isVerified: "Verified",
  referBy: "Refer By",
  created: "Created",
};

async function fetchCustomersForExport(body) {
  const {
    search = "",
    fromDate,
    toDate,
    source,
    status,
    verified,
  } = body || {};

  const where = { loginUserType: "customer", status: { not: "2" } };

  if (search && search.trim()) {
    const s = search.trim();
    where.OR = [
      { customerId: { contains: s, mode: "insensitive" } },
      { fullName: { contains: s, mode: "insensitive" } },
      { phoneNumber: { contains: s, mode: "insensitive" } },
      { email: { contains: s, mode: "insensitive" } },
    ];
  }

  if (fromDate || toDate) {
    where.created = {};
    if (fromDate) where.created.gte = new Date(`${fromDate}T00:00:00`);
    if (toDate) where.created.lte = new Date(`${toDate}T23:59:59.999`);
  }

  if (source === "chit") where.chitOrders = { some: {} };
  else if (source === "digigold") where.digigoldOrders = { some: {} };
  else if (source) where.source = source.toUpperCase();

  if (status !== undefined && status !== "") where.status = String(status);
  if (verified !== undefined && verified !== "")
    where.isVerified = String(verified);

  return prisma.amigoUsers.findMany({
    where,
    orderBy: { created: "desc" },
    select: {
      customerId: true,
      fullName: true,
      phoneNumber: true,
      email: true,
      status: true,
      isVerified: true,
      referByCustomer: { select: { fullName: true } },
      created: true,
    },
  });
}

router.post("/customer/export", async (req, res) => {
  try {
    const customers = await fetchCustomersForExport(req.body);

    const requestedColumns = req.body?.columns;
    const columns = requestedColumns?.length
      ? requestedColumns
      : Object.keys(EXPORT_COLUMN_LABELS).map((key) => ({
          key,
          label: EXPORT_COLUMN_LABELS[key],
        }));

    await sendExcel(res, {
      fileName: buildExportFileName("customer-list"),
      columns,
      rows: customers.map(shapeCustomerRow),
    });
  } catch (err) {
    console.error("Customer export error:", err);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Failed to export",
        error: err.message,
      });
    }
    res.end();
  }
});

router.post("/customer/export-pdf", async (req, res) => {
  try {
    const customers = await fetchCustomersForExport(req.body);

    const requestedColumns = req.body?.columns;
    const columns = requestedColumns?.length
      ? requestedColumns
      : Object.keys(EXPORT_COLUMN_LABELS).map((key) => ({
          key,
          label: EXPORT_COLUMN_LABELS[key],
        }));

    sendPdf(res, {
      fileName: buildExportFileName("customer-list"),
      title: "Customer Report",
      columns,
      rows: customers.map(shapeCustomerRow),
    });
  } catch (err) {
    console.error("Customer PDF export error:", err);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Failed to export",
        error: err.message,
      });
    }
    res.end();
  }
});

// ============================================================
// TEST ACCOUNT EXPORT
// ============================================================

const EXPORT_TEST_ACCOUNT_COLUMN_LABELS = {
  customer: "Customer",
  mobile: "Mobile",
  notifications: "Notifications",
  staticOtp: "Static OTP",
  staticMpin: "Static MPIN",
  permissions: "Permissions",
  ipAddress: "IP Address",
  status: "Status",
};

function shapeTestAccountRow(account) {
  const user = account.user || {};

  const notifications = [
    account.sms && "SMS",
    account.email && "Email",
    account.whatsapp && "WhatsApp",
    account.mobilePush && "Mobile Push",
    account.webPush && "Web Push",
  ].filter(Boolean);

  const permissions = [
    account.saveOrder && "Save Order",
    account.buyOrder && "Buy Order",
    account.sellOrder && "Sell Order",
    account.chitOrder && "Chit Order",
    account.transaction && "Transaction",
  ].filter(Boolean);

  return {
    customer: user.fullName || user.customerId || "-",

    mobile: user.phoneNumber || "-",

    notifications: notifications.length > 0 ? notifications.join(", ") : "None",

    staticOtp: account.staticOtp || "-",

    staticMpin: account.staticMpin || "-",

    permissions: permissions.length > 0 ? permissions.join(", ") : "None",

    ipAddress: account.ipAddress || "-",

    status: account.isActive ? "Active" : "Inactive",
  };
}

async function fetchTestAccountsForExport(body) {
  const { search = "", status } = body || {};

  const where = {};

  // ----------------------------------------------------------
  // STATUS
  // ----------------------------------------------------------

  if (status !== undefined && status !== "") {
    where.isActive =
      String(status) === "1" || String(status).toLowerCase() === "true";
  }

  // ----------------------------------------------------------
  // SEARCH
  // ----------------------------------------------------------

  if (search && search.trim()) {
    const s = search.trim();

    where.OR = [
      {
        user: {
          fullName: {
            contains: s,
            mode: "insensitive",
          },
        },
      },
      {
        user: {
          customerId: {
            contains: s,
            mode: "insensitive",
          },
        },
      },
      {
        user: {
          phoneNumber: {
            contains: s,
            mode: "insensitive",
          },
        },
      },
      {
        user: {
          email: {
            contains: s,
            mode: "insensitive",
          },
        },
      },
    ];
  }

  return prisma.amigoTestAccount.findMany({
    where,

    orderBy: {
      id: "desc",
    },

    include: {
      user: {
        select: {
          id: true,
          customerId: true,
          fullName: true,
          phoneNumber: true,
          email: true,
        },
      },
    },
  });
}

// ============================================================
// EXCEL EXPORT
// POST /api/test-account/export
// ============================================================

router.post("/test-account/export", async (req, res) => {
  try {
    const accounts = await fetchTestAccountsForExport(req.body);

    const requestedColumns = req.body?.columns;

    const columns = requestedColumns?.length
      ? requestedColumns
      : Object.keys(EXPORT_TEST_ACCOUNT_COLUMN_LABELS).map((key) => ({
          key,
          label: EXPORT_TEST_ACCOUNT_COLUMN_LABELS[key],
        }));

    await sendExcel(res, {
      fileName: buildExportFileName("test-account-list"),
      columns,
      rows: accounts.map(shapeTestAccountRow),
    });
  } catch (err) {
    console.error("Test account export error:", err);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Failed to export test accounts",
        error: err.message,
      });
    }

    res.end();
  }
});

// ============================================================
// PDF EXPORT
// POST /api/test-account/export-pdf
// ============================================================

router.post("/test-account/export-pdf", async (req, res) => {
  try {
    const accounts = await fetchTestAccountsForExport(req.body);

    const requestedColumns = req.body?.columns;

    const columns = requestedColumns?.length
      ? requestedColumns
      : Object.keys(EXPORT_TEST_ACCOUNT_COLUMN_LABELS).map((key) => ({
          key,
          label: EXPORT_TEST_ACCOUNT_COLUMN_LABELS[key],
        }));

    sendPdf(res, {
      fileName: buildExportFileName("test-account-list"),
      title: "Test Account Report",
      columns,
      rows: accounts.map(shapeTestAccountRow),
    });
  } catch (err) {
    console.error("Test account PDF export error:", err);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Failed to export test accounts",
        error: err.message,
      });
    }

    res.end();
  }
});

module.exports = router;
