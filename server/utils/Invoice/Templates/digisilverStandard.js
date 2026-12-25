const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const { formatCurrency, formatNumber } = require("../invoiceHelpers");

/* =========================================================
   CONSTANTS
========================================================= */

const PAGE = {
  left: 40,
  right: 555,
  width: 515,
  footerY: 700,
};

const COLORS = {
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  soft: "#F9FAFB",
  silver: "#64748B",
  silverDark: "#334155",
  green: "#166534",
  amber: "#B45309",
  red: "#B91C1C",
};

/* =========================================================
   HELPERS
========================================================= */

const isEmpty = (value) =>
  value === undefined ||
  value === null ||
  String(value).trim() === "" ||
  String(value).trim() === "-";

const firstValue = (...values) => values.find((v) => !isEmpty(v));

const cap = (value) => {
  const str = String(value ?? "").trim();
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
};

function money(ctx, value) {
  const formatted = String(formatCurrency(value ?? 0));

  return ctx.unicode ? formatted : formatted.replace(/\u20B9\s*/g, "Rs. ");
}

function formatDateTime(value) {
  if (isEmpty(value)) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function paymentStatusInfo(status) {
  const value = String(status ?? "")
    .trim()
    .toLowerCase();

  if (
    ["1", "true", "paid", "success", "completed", "approved"].includes(value)
  ) {
    return { label: "Paid", color: COLORS.green };
  }

  if (["failed", "cancelled", "canceled", "declined"].includes(value)) {
    return { label: "Failed", color: COLORS.red };
  }

  if (["0", "false", "pending", "unpaid"].includes(value)) {
    return { label: "Pending", color: COLORS.amber };
  }

  return { label: cap(status) || "Pending", color: COLORS.text };
}

function stringifyAddress(value) {
  if (isEmpty(value)) return "-";

  if (typeof value === "string") return value.trim();

  if (typeof value === "object") {
    return (
      Object.values(value)
        .filter((v) => !isEmpty(v) && typeof v !== "object")
        .map(String)
        .join(", ") || "-"
    );
  }

  return String(value);
}

function setupFonts(doc) {
  const directories = [
    path.join(__dirname, "fonts"),
    path.join(__dirname, "..", "fonts"),
    path.join(process.cwd(), "assets", "fonts"),
    path.join(process.cwd(), "fonts"),
  ];

  for (const directory of directories) {
    const regular = path.join(directory, "NotoSans-Regular.ttf");
    const bold = path.join(directory, "NotoSans-Bold.ttf");

    if (fs.existsSync(regular) && fs.existsSync(bold)) {
      doc.registerFont("SilverBody", regular);
      doc.registerFont("SilverBodyBold", bold);

      return {
        regular: "SilverBody",
        bold: "SilverBodyBold",
        unicode: true,
      };
    }
  }

  return {
    regular: "Helvetica",
    bold: "Helvetica-Bold",
    unicode: false,
  };
}

function loadImageBuffer(imagePath) {
  return new Promise((resolve) => {
    if (!imagePath) return resolve(null);

    if (Buffer.isBuffer(imagePath)) return resolve(imagePath);

    const value = String(imagePath).trim();

    if (!value) return resolve(null);

    if (/^https?:\/\//i.test(value)) {
      const client = value.startsWith("https://") ? https : http;

      const request = client.get(value, (response) => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          response.resume();
          return resolve(null);
        }

        const chunks = [];

        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => resolve(Buffer.concat(chunks)));
        response.on("error", () => resolve(null));
      });

      request.setTimeout(8000, () => {
        request.destroy();
        resolve(null);
      });

      request.on("error", () => resolve(null));

      return;
    }

    const normalized = value.replace(/\\/g, "/");

    const possiblePaths = [
      value,
      path.resolve(process.cwd(), normalized),
      path.resolve(process.cwd(), "uploads", path.basename(normalized)),
      path.resolve(__dirname, "..", normalized),
      path.resolve(__dirname, "..", "uploads", path.basename(normalized)),
    ];

    for (const filePath of possiblePaths) {
      try {
        if (fs.existsSync(filePath)) {
          return resolve(fs.readFileSync(filePath));
        }
      } catch (error) {
        // Try the next path.
      }
    }

    resolve(null);
  });
}

function setFont(ctx, bold = false, size = 9, color = COLORS.text) {
  ctx.doc
    .font(bold ? ctx.fonts.bold : ctx.fonts.regular)
    .fontSize(size)
    .fillColor(color);
}

function drawLine(doc, y, color = COLORS.border) {
  doc
    .moveTo(PAGE.left, y)
    .lineTo(PAGE.right, y)
    .strokeColor(color)
    .lineWidth(0.7)
    .stroke();
}

function drawLabelValue(ctx, x, y, label, value, options = {}) {
  const { doc } = ctx;
  const labelWidth = options.labelWidth || 90;
  const valueWidth = options.valueWidth || 150;

  setFont(ctx, false, 8, COLORS.muted);

  doc.text(label, x, y, {
    width: labelWidth,
  });

  setFont(ctx, Boolean(options.bold), 8.5, options.color || COLORS.text);

  doc.text(String(value ?? "-"), x + labelWidth, y, {
    width: valueWidth,
  });
}

/* =========================================================
   HEADER
========================================================= */

function renderHeader(ctx, data, company, logoBuffer) {
  const { doc } = ctx;

  let y = 35;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, PAGE.left, y, {
        fit: [105, 48],
      });

      y += 55;
    } catch (error) {
      console.error("Silver invoice logo error:", error.message);
    }
  }

  setFont(ctx, true, 15, COLORS.silverDark);

  doc.text(company.name, PAGE.left, y, {
    width: 310,
  });

  y += 21;

  const companyLines = [
    company.address,
    company.mobile ? `Mobile: ${company.mobile}` : "",
    company.email ? `Email: ${company.email}` : "",
    company.gst ? `GSTIN: ${company.gst}` : "",
  ].filter(Boolean);

  companyLines.forEach((line) => {
    setFont(ctx, false, 8, COLORS.muted);

    doc.text(line, PAGE.left, y, {
      width: 315,
    });

    y += doc.heightOfString(line, { width: 315 }) + 3;
  });

  setFont(ctx, true, 19, COLORS.silverDark);

  doc.text("SILVER INVOICE", 370, 40, {
    width: 185,
    align: "right",
  });

  setFont(ctx, false, 8.5, COLORS.muted);

  doc.text(`Invoice No: ${data.orderNo || "-"}`, 365, 72, {
    width: 190,
    align: "right",
  });

  doc.text(
    `Date: ${formatDateTime(
      firstValue(data.orderDate, data.createdAt, new Date()),
    )}`,
    365,
    87,
    {
      width: 190,
      align: "right",
    },
  );

  doc.text("Metal: Silver", 365, 102, {
    width: 190,
    align: "right",
  });

  const bottom = Math.max(y, 120) + 10;

  drawLine(doc, bottom, COLORS.silver);

  return bottom + 18;
}

/* =========================================================
   CUSTOMER AND ORDER DETAILS
========================================================= */

function renderCustomerAndOrder(ctx, data, y) {
  const { doc } = ctx;

  const gap = 15;
  const columnWidth = (PAGE.width - gap) / 2;
  const boxHeight = 155;

  const leftX = PAGE.left;
  const rightX = PAGE.left + columnWidth + gap;

  [
    { x: leftX, title: "CUSTOMER DETAILS" },
    { x: rightX, title: "ORDER DETAILS" },
  ].forEach((box) => {
    doc
      .roundedRect(box.x, y, columnWidth, boxHeight, 6)
      .fillAndStroke(COLORS.soft, COLORS.border);

    setFont(ctx, true, 9, COLORS.silverDark);

    doc.text(box.title, box.x + 12, y + 12, {
      width: columnWidth - 24,
    });
  });

  const customerRows = [
    ["Name", data.customerName],
    ["Customer ID", data.customerId],
    ["Phone", data.phoneNumber],
    ["Email", data.email],
    ["Address", stringifyAddress(data.address)],
  ];

  let cy = y + 35;

  customerRows.forEach(([label, value]) => {
    if (isEmpty(value)) return;

    drawLabelValue(ctx, leftX + 12, cy, label, value, {
      labelWidth: 75,
      valueWidth: columnWidth - 100,
    });

    cy += 21;
  });

  const orderRows = [
    ["Order No", data.orderNo],
    ["Order Type", "Standard"],
    ["Metal", "Silver"],
    ["Plan", firstValue(data.planName, "Quick Savings")],
    ["Payment Type", data.paymentType],
  ];

  cy = y + 35;

  orderRows.forEach(([label, value]) => {
    if (isEmpty(value)) value = "-";

    drawLabelValue(ctx, rightX + 12, cy, label, value, {
      labelWidth: 75,
      valueWidth: columnWidth - 100,
    });

    cy += 21;
  });

  return y + boxHeight + 22;
}

/* =========================================================
   SILVER SUMMARY
========================================================= */

function renderSilverSummary(ctx, data, y) {
  const { doc } = ctx;

  setFont(ctx, true, 10, COLORS.silverDark);

  doc.text("SILVER ORDER SUMMARY", PAGE.left, y, {
    width: PAGE.width,
  });

  y += 22;

  const items = [
    {
      label: "METAL",
      value: "Silver",
    },
    {
      label: "CARAT",
      value: cap(data.caratType) || "-",
    },
    {
      label: "RATE / GRAM",
      value: `${money(ctx, data.goldRate || 0)} / g`,
    },
    {
      label: "QUANTITY",
      value: `${formatNumber(data.goldGrams || 0, 3)} g`,
    },
  ];

  const cellWidth = PAGE.width / items.length;
  const boxHeight = 55;

  doc
    .roundedRect(PAGE.left, y, PAGE.width, boxHeight, 6)
    .fillAndStroke("#F1F5F9", COLORS.border);

  items.forEach((item, index) => {
    const x = PAGE.left + index * cellWidth;

    if (index > 0) {
      doc
        .moveTo(x, y + 8)
        .lineTo(x, y + boxHeight - 8)
        .strokeColor(COLORS.border)
        .stroke();
    }

    setFont(ctx, false, 7, COLORS.muted);

    doc.text(item.label, x + 10, y + 11, {
      width: cellWidth - 20,
      align: "center",
    });

    setFont(ctx, true, 10, COLORS.silverDark);

    doc.text(String(item.value), x + 8, y + 29, {
      width: cellWidth - 16,
      align: "center",
    });
  });

  return y + boxHeight + 22;
}

/* =========================================================
   PAYMENT DETAILS AND TOTALS
========================================================= */

function renderPaymentAndTotals(ctx, data, y) {
  const { doc } = ctx;

  const leftX = PAGE.left;
  const leftWidth = 270;
  const rightX = 335;
  const rightWidth = PAGE.right - rightX;

  const status = paymentStatusInfo(data.paymentStatus);

  const paymentRows = [
    ["Payment Type", cap(data.paymentType) || "-"],
    ["Status", status.label],
    ["Transaction ID", data.txnId || "-"],
  ];

  doc
    .roundedRect(leftX, y, leftWidth, 120, 6)
    .fillAndStroke(COLORS.soft, COLORS.border);

  setFont(ctx, true, 9, COLORS.silverDark);

  doc.text("PAYMENT DETAILS", leftX + 12, y + 12);

  let cy = y + 37;

  paymentRows.forEach(([label, value]) => {
    drawLabelValue(ctx, leftX + 12, cy, label, value, {
      labelWidth: 92,
      valueWidth: 145,
      bold: label === "Status",
      color: label === "Status" ? status.color : COLORS.text,
    });

    cy += 24;
  });

  let ty = y + 8;

  const totalRow = (label, value) => {
    setFont(ctx, false, 9, COLORS.muted);

    doc.text(label, rightX, ty, {
      width: rightWidth / 2,
    });

    setFont(ctx, true, 9, COLORS.text);

    doc.text(money(ctx, value), rightX, ty, {
      width: rightWidth,
      align: "right",
    });

    ty += 23;
  };

  if (Number(data.amount) > 0) {
    totalRow("Amount", data.amount);
  }

  if (Number(data.gst) > 0) {
    totalRow("GST", data.gst);
  }

  ty += 5;

  doc.roundedRect(rightX, ty, rightWidth, 50, 6).fill(COLORS.silverDark);

  setFont(ctx, false, 8, "#FFFFFF");

  doc.text("TOTAL AMOUNT", rightX + 12, ty + 9, {
    width: rightWidth - 24,
  });

  setFont(ctx, true, 15, "#FFFFFF");

  doc.text(
    money(ctx, data.totalAmount ?? data.amount ?? 0),
    rightX + 12,
    ty + 24,
    {
      width: rightWidth - 24,
      align: "right",
    },
  );

  return y + 130;
}

/* =========================================================
   SIGNATURE
========================================================= */

function renderSignature(ctx, signature, y) {
  if (!signature?.buffer && !signature?.name) return;

  const { doc } = ctx;
  const x = 385;
  const width = 170;

  if (signature.buffer) {
    try {
      doc.image(signature.buffer, x + 35, y, {
        fit: [100, 35],
      });
    } catch (error) {
      console.error("Silver invoice signature error:", error.message);
    }
  }

  const lineY = y + 42;

  doc
    .moveTo(x, lineY)
    .lineTo(x + width, lineY)
    .strokeColor("#9CA3AF")
    .stroke();

  setFont(ctx, true, 8, COLORS.text);

  doc.text(signature.name || "Authorized Signatory", x, lineY + 5, {
    width,
    align: "center",
  });

  setFont(ctx, false, 7.5, COLORS.muted);

  doc.text(signature.title || "Authorized Signatory", x, lineY + 17, {
    width,
    align: "center",
  });
}

/* =========================================================
   TERMS AND CONDITIONS
========================================================= */

function renderTerms(ctx, data, company) {
  const { doc } = ctx;

  doc.addPage();

  let y = 48;

  setFont(ctx, true, 18, COLORS.silverDark);

  doc.text("TERMS & CONDITIONS", PAGE.left, y, {
    width: PAGE.width,
    align: "center",
  });

  y += 35;

  drawLine(doc, y, COLORS.silver);

  y += 22;

  const intro =
    data.termsIntro ||
    `Please read the following terms and conditions applicable to your silver transaction with ${company.name}.`;

  setFont(ctx, false, 9, COLORS.text);

  doc.text(intro, PAGE.left, y, {
    width: PAGE.width,
    lineGap: 4,
  });

  y +=
    doc.heightOfString(intro, {
      width: PAGE.width,
      lineGap: 4,
    }) + 18;

  const defaultTerms = [
    "This invoice is generated electronically and does not require a physical signature.",
    "The silver quantity is calculated using the applicable rate at the time of the transaction.",
    "The customer should verify the order number, quantity, rate, payment amount and transaction details.",
    "Applicable taxes and GST are displayed in the invoice where relevant.",
    "Successful transactions are subject to the company's applicable terms, conditions and policies.",
    "Cancellation, reversal or modification of a completed transaction is subject to the company's policies.",
    "The customer is responsible for providing accurate personal and transaction information.",
    "Any transaction dispute will be handled according to applicable company policies and governing laws.",
    `For support, contact ${company.mobile || company.email || company.name}.`,
  ];

  const terms =
    Array.isArray(data.termsAndConditions) && data.termsAndConditions.length > 0
      ? data.termsAndConditions
      : defaultTerms;

  terms.forEach((term, index) => {
    const text = String(term || "").trim();

    if (!text) return;

    if (y > 635) {
      doc.addPage();
      y = 50;
    }

    setFont(ctx, true, 9, COLORS.silverDark);

    doc.text(`${index + 1}.`, PAGE.left, y, {
      width: 20,
    });

    setFont(ctx, false, 9, COLORS.text);

    const termX = PAGE.left + 23;
    const termWidth = PAGE.width - 23;

    doc.text(text, termX, y, {
      width: termWidth,
      lineGap: 3,
    });

    y +=
      doc.heightOfString(text, {
        width: termWidth,
        lineGap: 3,
      }) + 10;
  });

  if (y < 650) {
    y += 12;

    drawLine(doc, y);

    y += 20;

    setFont(ctx, true, 9, COLORS.text);

    doc.text("Customer Acknowledgement", PAGE.left, y);

    y += 17;

    setFont(ctx, false, 8.5, COLORS.muted);

    doc.text(
      "By completing the transaction, the customer acknowledges the transaction details and applicable terms and conditions.",
      PAGE.left,
      y,
      {
        width: PAGE.width,
        lineGap: 3,
      },
    );
  }
}

/* =========================================================
   FOOTER
========================================================= */

function renderFooter(ctx, company) {
  const { doc } = ctx;

  const oldBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;

  drawLine(doc, PAGE.footerY);

  setFont(ctx, false, 8, COLORS.muted);

  doc.text(
    "This is a system-generated silver invoice and does not require a signature.",
    PAGE.left,
    PAGE.footerY + 10,
    {
      width: PAGE.width,
      align: "center",
    },
  );

  const contact = [
    company.mobile && `Mobile: ${company.mobile}`,
    company.email && `Email: ${company.email}`,
    company.website && `Website: ${company.website}`,
  ]
    .filter(Boolean)
    .join(" | ");

  if (contact) {
    doc.text(contact, PAGE.left, PAGE.footerY + 25, {
      width: PAGE.width,
      align: "center",
    });
  }

  doc.page.margins.bottom = oldBottom;
}

/* =========================================================
   MAIN GENERATOR
========================================================= */

async function generateDigisilverStandardInvoice(data = {}, settings = {}) {
  const {
    invoiceSettings = {},
    siteSettings = {},
    signature = null,
  } = settings;

  // This template is specifically for silver.
  data = {
    ...data,
    metalType: "silver",
  };

  const company = {
    name: siteSettings.companyName || "AMIGO DIGIGOLD",
    address: siteSettings.companyRegisteredOfficeAddress || "",
    gst: siteSettings.companyGSTNumber || "",
    mobile: siteSettings.companyContactMobileNumber || "",
    email: siteSettings.companyContactEmail || siteSettings.emailAddress || "",
    website:
      firstValue(
        siteSettings.websiteUrl,
        siteSettings.websiteURL,
        siteSettings.websiteLink,
        siteSettings.companyWebsite,
        siteSettings.website,
        siteSettings.companyUrl,
      ) || "",
  };

  const logoSource =
    invoiceSettings.invoiceLogo || siteSettings.websiteLogo || null;

  const [logoBuffer, signatureBuffer] = await Promise.all([
    loadImageBuffer(logoSource),
    loadImageBuffer(signature?.image || null),
  ]);

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,
    info: {
      Title: `DigiSilver Standard Invoice ${data.orderNo || ""}`.trim(),
      Author: company.name,
      Subject: "DigiSilver Standard Order Invoice",
    },
  });

  const fonts = setupFonts(doc);

  const ctx = {
    doc,
    fonts,
    unicode: fonts.unicode,
  };

  const buffers = [];

  doc.on("data", (chunk) => buffers.push(chunk));

  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);
  });

  try {
    let y = renderHeader(ctx, data, company, logoBuffer);

    y = renderCustomerAndOrder(ctx, data, y);

    y = renderSilverSummary(ctx, data, y);

    y = renderPaymentAndTotals(ctx, data, y);

    renderSignature(
      ctx,
      {
        buffer: signatureBuffer,
        name: signature?.name || "",
        title: signature?.title || "Authorized Signatory",
      },
      Math.max(y + 25, 550),
    );

    renderTerms(ctx, data, company);

    // Add footer to every page.
    const range = doc.bufferedPageRange();

    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      renderFooter(ctx, company);
    }

    doc.end();

    return await done;
  } catch (error) {
    doc.destroy();
    throw error;
  }
}

module.exports = {
  generateDigisilverStandardInvoice,
};
