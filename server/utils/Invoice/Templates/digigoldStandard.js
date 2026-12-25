const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const {
  formatCurrency,
  formatNumber,
  formatDate,
} = require("../invoiceHelpers");


/* =========================================================
   CONSTANTS
========================================================= */

const PAGE = { left: 40, right: 555, width: 515, footerY: 700 };

const COLORS = {
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  soft: "#F9FAFB",
  green: "#166534",
  amber: "#B45309",
  red: "#B91C1C",
};

const SOCIALS = [
  { key: "facebookLink", id: "facebook", letter: "f", color: "#1877F2" },
  { key: "twitterLink", id: "twitter", letter: "X", color: "#111111" },
  { key: "instagramLink", id: "instagram", letter: "ig", color: "#E4405F" },
  { key: "youtubeLink", id: "youtube", letter: "", color: "#FF0000" },
  { key: "pinterestLink", id: "pinterest", letter: "P", color: "#E60023" },
  { key: "linkedinLink", id: "linkedin", letter: "in", color: "#0A66C2" },
];

/* =========================================================
   IMAGE HELPER
========================================================= */

function loadImageBuffer(imagePath) {
  return new Promise((resolve) => {
    if (!imagePath) return resolve(null);
    if (Buffer.isBuffer(imagePath)) return resolve(imagePath);

    const imageValue = String(imagePath).trim();
    if (!imageValue) return resolve(null);

    if (/^https?:\/\//i.test(imageValue)) {
      const client = imageValue.startsWith("https://") ? https : http;

      const request = client.get(imageValue, (response) => {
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

    const normalizedPath = imageValue.replace(/\\/g, "/");
    const possiblePaths = [
      imageValue,
      path.join(process.cwd(), normalizedPath),
      path.join(process.cwd(), "uploads", path.basename(normalizedPath)),
      path.join(__dirname, "..", normalizedPath),
      path.join(__dirname, "..", "uploads", path.basename(normalizedPath)),
    ];

    for (const filePath of possiblePaths) {
      try {
        if (fs.existsSync(filePath)) return resolve(fs.readFileSync(filePath));
      } catch (error) {
        // keep searching
      }
    }

    resolve(null);
  });
}

/* =========================================================
   FONTS (Unicode, for the rupee sign)
========================================================= */

function setupFonts(doc) {
  const dirs = [
    path.join(__dirname, "fonts"),
    path.join(__dirname, "..", "fonts"),
    path.join(process.cwd(), "assets", "fonts"),
    path.join(process.cwd(), "fonts"),
  ];

  for (const dir of dirs) {
    const regular = path.join(dir, "NotoSans-Regular.ttf");
    const bold = path.join(dir, "NotoSans-Bold.ttf");
    if (fs.existsSync(regular) && fs.existsSync(bold)) {
      doc.registerFont("Body", regular);
      doc.registerFont("BodyBold", bold);
      return { regular: "Body", bold: "BodyBold", unicode: true };
    }
  }

  return { regular: "Helvetica", bold: "Helvetica-Bold", unicode: false };
}

/* =========================================================
   SOCIAL ICONS
========================================================= */

function loadSocialIcons(links) {
  const dirs = [
    path.join(__dirname, "social-icons"),
    path.join(__dirname, "..", "social-icons"),
    path.join(process.cwd(), "assets", "social-icons"),
    path.join(process.cwd(), "social-icons"),
  ];

  return SOCIALS.filter((s) => !isEmpty(links[s.key])).map((s) => {
    let buffer = null;
    for (const dir of dirs) {
      const file = path.join(dir, `${s.id}.png`);
      try {
        if (fs.existsSync(file)) {
          buffer = fs.readFileSync(file);
          break;
        }
      } catch (error) {
        // keep searching
      }
    }
    return { ...s, url: String(links[s.key]).trim(), buffer };
  });
}

/* =========================================================
   SMALL HELPERS
========================================================= */

const cap = (v) => {
  const s = String(v ?? "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
};

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  String(v).trim() === "" ||
  String(v).trim() === "-";

const firstValue = (...values) => values.find((v) => !isEmpty(v));

function stringifyAddress(value) {
  if (isEmpty(value)) return "";
  if (typeof value === "string") return value.trim();

  if (typeof value === "object") {
    const knownOrder = [
      "address",
      "doorNo",
      "door_no",
      "flatNo",
      "buildingName",
      "street",
      "streetAddress",
      "locality",
      "area",
      "landmark",
      "city",
      "division",
      "district",
      "state",
      "pincode",
      "zip",
      "zipCode",
      "postalCode",
      "country",
    ];

    const seen = new Set();
    const fromKnown = knownOrder
      .map((key) => value[key])
      .filter((v) => !isEmpty(v))
      .map((v) => String(v).trim())
      .filter((v) => {
        const k = v.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });

    if (fromKnown.length > 0) return fromKnown.join(", ");

    const fromAny = Object.values(value).filter(
      (v) => !isEmpty(v) && typeof v !== "object",
    );
    return fromAny.join(", ");
  }

  return String(value);
}

/** 28/09/2026 06:56 PM (India time) */
function formatDateTime(value) {
  if (isEmpty(value)) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(d);

  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")} ${get(
    "dayPeriod",
  ).toUpperCase()}`;
}

function paymentStatusInfo(status) {
  const v = String(status ?? "")
    .trim()
    .toLowerCase();
  if (!v) return null;
  if (["1", "true", "paid", "success", "completed"].includes(v)) {
    return { label: "Paid", color: COLORS.green };
  }
  if (["failed", "cancelled", "canceled", "declined"].includes(v)) {
    return { label: "Failed", color: COLORS.red };
  }
  if (["0", "false", "pending", "unpaid"].includes(v)) {
    return { label: "Pending", color: COLORS.amber };
  }
  return { label: cap(status), color: COLORS.text };
}

function setFont(ctx, weight, size, color) {
  return ctx.doc
    .font(weight === "bold" ? ctx.f.bold : ctx.f.regular)
    .fontSize(size)
    .fillColor(color);
}

function textHeight(ctx, str, weight, size, width, extra = {}) {
  setFont(ctx, weight, size, COLORS.text);
  return ctx.doc.heightOfString(String(str), { width, ...extra });
}

function money(ctx, value) {
  const formatted = String(formatCurrency(value ?? 0));
  return ctx.f.unicode ? formatted : formatted.replace(/\u20B9\s*/g, "Rs. ");
}

/* =========================================================
   HEADER (logo above company details)
========================================================= */

function renderHeader(ctx, { company, logoBuffer, orderNo, invoiceDate, settings }) {
  console.log("Settings: ", settings);
  console.log("Settings title: ", settings.invoiceSettings.title);
  const { doc, color } = ctx;
  const top = 36;
  const logoW = 110;
  const logoH = 50;
  const rightX = 380;
  const rightW = PAGE.right - rightX;
  const leftW = rightX - 15 - PAGE.left;

  let y = top;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, PAGE.left, y, { fit: [logoW, logoH] });
      y += logoH + 8;
    } catch (error) {
      console.error("Invoice logo error:", error.message);
    }
  }

  setFont(ctx, "bold", 15, color);
  const nameH = doc.heightOfString(company.name, { width: leftW });
  doc.text(company.name, PAGE.left, y, { width: leftW });
  y += nameH + 3;

  const small = [];
  if (company.address) small.push(company.address);

  const contact = [
    company.mobile && `Mobile: ${company.mobile}`,
    company.email && `Email: ${company.email}`,
  ]
    .filter(Boolean)
    .join("   |   ");
  if (contact) small.push(contact);
  if (company.gst) small.push(`GSTIN: ${company.gst}`);

  small.forEach((line) => {
    setFont(ctx, "regular", 8, COLORS.muted);
    const h = doc.heightOfString(line, { width: leftW });
    doc.text(line, PAGE.left, y, { width: leftW });
    y += h + 2;
  });
  
const settingsTitle = String(settings?.invoiceSettings?.title || "INVOICE");
const titleX = 300;
const titleW = PAGE.right - titleX;

let titleSize = 19;
setFont(ctx, "bold", titleSize, color);
while (titleSize > 11 && doc.widthOfString(settingsTitle) > titleW) {
  titleSize -= 0.5;
  doc.fontSize(titleSize);
}

doc.text(settingsTitle, titleX, top, {
  width: titleW,
  align: "right",
  lineBreak: false,
});

  let ry = top + 28;
  setFont(ctx, "regular", 8.5, COLORS.muted);
  doc.text(`Invoice No: ${orderNo || "-"}`, rightX, ry, {
    width: rightW,
    align: "right",
  });
  ry += 13;
  doc.text(`Date: ${formatDateTime(invoiceDate)}`, rightX, ry, {
    width: rightW,
    align: "right",
  });
  ry += 13;

  const bottom = Math.max(y, ry) + 8;

  doc
    .moveTo(PAGE.left, bottom)
    .lineTo(PAGE.right, bottom)
    .strokeColor(color)
    .lineWidth(1.5)
    .stroke();

  return bottom + 18;
}

/* =========================================================
   FOOTER
========================================================= */

function drawSocialBadge(ctx, s, x, y, size) {
  const { doc } = ctx;
  const r = size / 2;

  doc.save();
  doc.circle(x + r, y + r, r).fill(s.color);

  if (s.id === "youtube") {
    doc
      .polygon(
        [x + size * 0.4, y + size * 0.28],
        [x + size * 0.4, y + size * 0.72],
        [x + size * 0.74, y + size * 0.5],
      )
      .fill("#FFFFFF");
  } else {
    setFont(ctx, "bold", s.letter.length > 1 ? 5.5 : 7, "#FFFFFF");
    doc.text(s.letter, x, y + size * 0.5 - (s.letter.length > 1 ? 3 : 3.6), {
      width: size,
      align: "center",
      lineBreak: false,
    });
  }
  doc.restore();
}

function renderFooter(ctx) {
  const { doc, footer } = ctx;

  const originalBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;

  doc
    .moveTo(PAGE.left, PAGE.footerY)
    .lineTo(PAGE.right, PAGE.footerY)
    .strokeColor(COLORS.border)
    .lineWidth(0.5)
    .stroke();

  setFont(ctx, "regular", 8, COLORS.muted);
  doc.text(
    "This is a system-generated invoice and does not require a signature.",
    PAGE.left,
    PAGE.footerY + 10,
    {
      width: PAGE.width,
      align: "center",
      lineBreak: false,
    },
  );

  const contactLine = [
    footer.mobile && `Mobile: ${footer.mobile}`,
    footer.email && `Email: ${footer.email}`,
    footer.website && `Website: ${footer.website}`,
  ]
    .filter(Boolean)
    .join("   |   ");

  if (contactLine) {
    setFont(ctx, "regular", 8, COLORS.muted);
    doc.text(contactLine, PAGE.left, PAGE.footerY + 26, {
      width: PAGE.width,
      align: "center",
      lineBreak: false,
    });
  }

  const rowY = PAGE.footerY + 42;

  if (footer.socials.length > 0) {
    const size = 14;
    const gap = 8;
    const label = "Follow us";

    setFont(ctx, "bold", 8, COLORS.text);
    const labelW = doc.widthOfString(label);
    const iconsW =
      footer.socials.length * size + (footer.socials.length - 1) * gap;
    const totalW = labelW + 10 + iconsW;

    let x = PAGE.left + (PAGE.width - totalW) / 2;

    doc.text(label, x, rowY + 3, { lineBreak: false });
    x += labelW + 10;

    footer.socials.forEach((s) => {
      if (s.buffer) {
        try {
          doc.image(s.buffer, x, rowY, { fit: [size, size] });
        } catch (error) {
          drawSocialBadge(ctx, s, x, rowY, size);
        }
      } else {
        drawSocialBadge(ctx, s, x, rowY, size);
      }
      doc.link(x, rowY, size, size, s.url);
      x += size + gap;
    });
  }

  doc.page.margins.bottom = originalBottom;
}

/* =========================================================
   BUILDING BLOCKS
========================================================= */

function sectionHeading(ctx, label, y) {
  setFont(ctx, "bold", 9, ctx.color);
  ctx.doc.text(label.toUpperCase(), PAGE.left, y, {
    width: PAGE.width,
    characterSpacing: 0.8,
    lineBreak: false,
  });
  return y + 17;
}

const KV_PAD = 12;
const KV_LABEL_W = 70;

function measureKV(ctx, rows, width, labelW = KV_LABEL_W) {
  const valueW = width - KV_PAD * 2 - labelW;
  const body = rows.reduce(
    (sum, r) =>
      sum + Math.max(11, textHeight(ctx, r.value, "regular", 8.5, valueW)) + 6,
    0,
  );
  return KV_PAD + 16 + body + KV_PAD - 6;
}

function drawKV(ctx, x, y, width, height, title, rows, labelW = KV_LABEL_W) {
  const { doc, color } = ctx;
  const valueW = width - KV_PAD * 2 - labelW;

  doc.save();
  doc
    .roundedRect(x, y, width, height, 6)
    .lineWidth(0.6)
    .fillAndStroke(COLORS.soft, COLORS.border);
  doc.restore();

  setFont(ctx, "bold", 8, color);
  doc.text(title.toUpperCase(), x + KV_PAD, y + KV_PAD, {
    width: width - KV_PAD * 2,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  let cy = y + KV_PAD + 16;

  rows.forEach((row) => {
    const valueH = textHeight(ctx, row.value, "regular", 8.5, valueW);

    setFont(ctx, "regular", 8, COLORS.muted);
    doc.text(row.label, x + KV_PAD, cy + 0.8, {
      width: labelW - 6,
      lineBreak: false,
    });

    setFont(ctx, row.color ? "bold" : "regular", 8.5, row.color || COLORS.text);
    doc.text(String(row.value), x + KV_PAD + labelW, cy, { width: valueW });

    cy += Math.max(11, valueH) + 6;
  });
}

function drawStatStrip(ctx, y, items) {
  const { doc } = ctx;
  const h = 48;
  const cellW = PAGE.width / items.length;

  doc.save();
  doc
    .roundedRect(PAGE.left, y, PAGE.width, h, 6)
    .lineWidth(0.6)
    .fillAndStroke(COLORS.soft, COLORS.border);
  doc.restore();

  items.forEach((item, i) => {
    const x = PAGE.left + i * cellW;

    if (i > 0) {
      doc
        .moveTo(x, y + 9)
        .lineTo(x, y + h - 9)
        .strokeColor(COLORS.border)
        .lineWidth(0.6)
        .stroke();
    }

    setFont(ctx, "regular", 7.5, COLORS.muted);
    doc.text(item.label.toUpperCase(), x + 14, y + 11, {
      width: cellW - 28,
      characterSpacing: 0.5,
      lineBreak: false,
    });

    setFont(ctx, "bold", 12, COLORS.text);
    doc.text(String(item.value), x + 14, y + 26, {
      width: cellW - 28,
      height: 16,
      ellipsis: true,
    });
  });

  return y + h;
}

function drawTotals(ctx, x, y, width, { amount, gst, total }) {
  const { doc, color } = ctx;
  let cy = y;

  const lineRow = (label, value) => {
    setFont(ctx, "regular", 9, COLORS.muted);
    doc.text(label, x, cy, { width: width / 2, lineBreak: false });
    setFont(ctx, "bold", 9, COLORS.text);
    doc.text(value, x + width / 2, cy, {
      width: width / 2,
      align: "right",
      lineBreak: false,
    });
    cy += 18;
  };

  if (Number(amount) > 0) lineRow("Amount", money(ctx, amount));
  if (Number(gst) > 0) lineRow("GST", money(ctx, gst));

  cy += 4;

  doc.roundedRect(x, cy, width, 50, 6).fill(color);

  setFont(ctx, "regular", 8, "#FFFFFF");
  doc.text("TOTAL AMOUNT", x + 14, cy + 11, {
    width: width - 28,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  setFont(ctx, "bold", 16, "#FFFFFF");
  doc.text(money(ctx, total), x + 14, cy + 24, {
    width: width - 28,
    align: "right",
    lineBreak: false,
  });

  return cy + 50 - y;
}

function drawSignature(ctx, y, { buffer, name, title }) {
  if (!buffer && !name) return y;

  const { doc } = ctx;
  const boxX = 395;
  const boxW = 160;

  if (buffer) {
    try {
      doc.image(buffer, boxX + (boxW - 100) / 2, y, { fit: [100, 40] });
    } catch (error) {
      console.error("Signature image error:", error.message);
    }
  }

  const lineY = y + 46;

  doc
    .moveTo(boxX, lineY)
    .lineTo(boxX + boxW, lineY)
    .strokeColor("#9CA3AF")
    .lineWidth(0.6)
    .stroke();

  setFont(ctx, "bold", 8.5, COLORS.text);
  doc.text(name || "Authorized Signatory", boxX, lineY + 6, {
    width: boxW,
    align: "center",
    lineBreak: false,
  });

  setFont(ctx, "regular", 7.5, COLORS.muted);
  doc.text(title || "Authorized Signatory", boxX, lineY + 18, {
    width: boxW,
    align: "center",
    lineBreak: false,
  });

  return lineY + 32;
}

function drawWatermark(ctx) {
  const { doc, watermark } = ctx;
  if (!watermark) return;

  const boxW = 340;
  const boxH = 340;
  const x = (doc.page.width - boxW) / 2;
  const y = (doc.page.height - boxH) / 2;

  try {
    doc.save();
    doc.opacity(0.08);
    doc.image(watermark, x, y, {
      fit: [boxW, boxH],
      align: "center",
      valign: "center",
    });
    doc.restore();
  } catch (error) {
    console.error("Watermark image error:", error.message);
  }
}

function drawStatusWatermark(ctx) {
  const { doc, statusWatermark } = ctx;
  if (!statusWatermark) return;

  const label = statusWatermark.label.toUpperCase();
  const cx = doc.page.width / 2;
  const cy = doc.page.height / 2;

  doc.font(ctx.f.bold).fontSize(100);
  const w100 = doc.widthOfString(label);
  const size = w100 > 380 ? (100 * 380) / w100 : 100;

  doc.font(ctx.f.bold).fontSize(size);
  const w = doc.widthOfString(label);
  const h = doc.heightOfString(label, { width: w + 50 });
  const pad = size * 0.22;

  try {
    doc.save();
    doc.opacity(0.13);
    doc.rotate(-30, { origin: [cx, cy] });

    doc
      .roundedRect(
        cx - w / 2 - pad,
        cy - h / 2 - pad / 2,
        w + pad * 2,
        h + pad,
        14,
      )
      .lineWidth(Math.max(3, size * 0.05))
      .stroke(statusWatermark.color);

    doc.fillColor(statusWatermark.color);
    doc.text(label, cx - w / 2, cy - h / 2, {
      width: w + 50,
      lineBreak: false,
    });
    doc.restore();
  } catch (error) {
    console.error("Status watermark error:", error.message);
  }
}

/* =========================================================
   PAGE - INVOICE
========================================================= */

function renderInvoicePage(
  ctx,
  { data, company, logoBuffer, signature, orderNo, invoiceDate, invoiceKey, settings },
) {
  const { doc } = ctx;

  let y = renderHeader(ctx, { company, logoBuffer, orderNo, invoiceDate, invoiceKey, settings });

  /* ---------- Customer + Order cards ---------- */

  const gap = 15;
  const colW = (PAGE.width - gap) / 2;

  const customerRows = [
    { label: "Name", value: data.customerName || "-" },
    !isEmpty(data.customerId) && {
      label: "Customer ID",
      value: data.customerId,
    },
    { label: "Phone", value: data.phoneNumber || "-" },
    { label: "Email", value: data.email || "-" },
    !isEmpty(data.address) && {
      label: "Address",
      value: stringifyAddress(data.address),
    },
  ].filter(Boolean);

  const orderRows = [
    { label: "Order No", value: data.orderNo || "-" },
    { label: "Plan", value: firstValue(data.planName, "Quick Savings") },
    { label: "Payment Type", value: data.paymentType || "-" },
  ];

  const cardH = Math.max(
    measureKV(ctx, customerRows, colW),
    measureKV(ctx, orderRows, colW),
  );

  drawKV(ctx, PAGE.left, y, colW, cardH, "Customer Details", customerRows);
  drawKV(
    ctx,
    PAGE.left + colW + gap,
    y,
    colW,
    cardH,
    "Order Details",
    orderRows,
  );

  y += cardH + 20;

  /* ---------- Order summary strip ---------- */

  const stats = [
    { label: "Metal", value: cap(data.metalType) },
    { label: "Carat", value: cap(data.caratType) },
    { label: "Rate", value: `${money(ctx, data.goldRate || 0)} / g` },
{ label: "Quantity", value: `${formatNumber(data.goldGrams || 0, 4)} g` },
  ].filter((s) => !isEmpty(s.value));

  if (stats.length > 0) {
    y = sectionHeading(ctx, "Order Summary", y);
    y = drawStatStrip(ctx, y, stats) + 20;
  }

  /* ---------- Payment info (left) + totals (right) ---------- */

  const status = paymentStatusInfo(data.paymentStatus);

  const infoRows = [
    !isEmpty(data.paymentType) && {
      label: "Payment Type",
      value: cap(data.paymentType),
    },
    status && { label: "Status", value: status.label, color: status.color },
    !isEmpty(data.txnId) && {
      label: "Transaction ID",
      value: String(data.txnId),
    },
  ].filter(Boolean);

  const infoW = 270;
  const infoLabelW = 92;
  const totalsX = 335;
  const totalsW = PAGE.right - totalsX;

  let summaryH = 0;

  if (infoRows.length > 0) {
    const h = measureKV(ctx, infoRows, infoW, infoLabelW);
    drawKV(
      ctx,
      PAGE.left,
      y,
      infoW,
      h,
      "Payment Details",
      infoRows,
      infoLabelW,
    );
    summaryH = h;
  }

  const totalsH = drawTotals(ctx, totalsX, y, totalsW, {
    amount: data.amount,
    gst: data.gst,
    total: data.totalAmount || data.amount || 0,
  });

  y += Math.max(summaryH, totalsH);

  /* ---------- Signature ---------- */

  drawSignature(ctx, Math.max(y + 30, 560), signature);
}

/* =========================================================
   PAGE 2 - TERMS & CONDITIONS
========================================================= */

function renderTermsAndConditionsPage(ctx, { invoiceSettings, company }) {

  console.log("Invoice Settings: ", invoiceSettings);
  const { doc } = ctx;

  doc.addPage();

  let y = 50;

  // ---------- Header ----------
  setFont(ctx, "bold", 20, ctx.color);

  doc.text("TERMS & CONDITIONS", PAGE.left, y, {
    width: PAGE.width,
    align: "center",
  });

  y += 35;

  doc
    .moveTo(PAGE.left, y)
    .lineTo(PAGE.right, y)
    .strokeColor(ctx.color)
    .lineWidth(1.2)
    .stroke();

  y += 25;

  // ---------- Intro ----------
  const intro =
    String(invoiceSettings.termsIntro || "").trim() ||
    `Please read the following terms and conditions carefully before using the services provided by ${
      company.name || "the company"
    }.`;

  setFont(ctx, "regular", 9, COLORS.text);

  doc.text(intro, PAGE.left, y, {
    width: PAGE.width,
    lineGap: 4,
  });

  y +=
    doc.heightOfString(intro, {
      width: PAGE.width,
      lineGap: 4,
    }) + 20;

  // ---------- CKEditor HTML Content ----------
  // ---------- Terms & Conditions Text ----------
const termsText = String(invoiceSettings.termsAndCondition || "").trim();

console.log("Terms and condition: ", termsText);

if (termsText) {
  const paragraphs = termsText
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean);

  setFont(ctx, "regular", 9, COLORS.text);

  for (const paragraph of paragraphs) {
    const textHeight = doc.heightOfString(paragraph, {
      width: PAGE.width,
      lineGap: 4,
    });

    // Add a new page when content approaches the footer.
    if (y + textHeight > 700) {
      doc.addPage();
      y = 50;
    }

    doc.text(paragraph, PAGE.left, y, {
      width: PAGE.width,
      lineGap: 4,
      align: "left",
    });

    y += textHeight + 8;
  }
}

  // ---------- Customer Acknowledgement ----------
  const acknowledgement = String(
    invoiceSettings.customerAcknowledgement || ""
  ).trim();

  if (acknowledgement) {
    const acknowledgementHeight = doc.heightOfString(
      acknowledgement,
      {
        width: PAGE.width,
        lineGap: 4,
      }
    );

    if (y + acknowledgementHeight + 45 > 700) {
      doc.addPage();
      y = 50;
    }

    y += 15;

    doc
      .moveTo(PAGE.left, y)
      .lineTo(PAGE.right, y)
      .strokeColor(COLORS.border)
      .lineWidth(0.6)
      .stroke();

    y += 20;

    setFont(ctx, "bold", 9, COLORS.text);

    doc.text("Customer Acknowledgement", PAGE.left, y, {
      width: PAGE.width,
    });

    y += 18;

    setFont(ctx, "regular", 8.5, COLORS.muted);

    doc.text(acknowledgement, PAGE.left, y, {
      width: PAGE.width,
      lineGap: 4,
    });
  }
}


/* =========================================================
   MAIN FUNCTION
========================================================= */

async function generateDigigoldStandardInvoice(data, settings = {}, invoiceKey) {
  console.log("Invoice Settings: ", settings);
  const {
    invoiceSettings = {},
    siteSettings = {},
    signature = null,
  } = settings;

  const socialLinks =
    settings.socialMediaSettings?.data || settings.socialMediaSettings || {};

  const company = {
    name: siteSettings.companyName || "Dhan DIGIGOLD",
    address: siteSettings.companyRegisteredOfficeAddress || "",
    gst: siteSettings.companyGSTNumber || "",
    mobile: siteSettings.companyContactMobileNumber || "",
    email: siteSettings.companyContactEmail || siteSettings.emailAddress || "",
    website: firstValue(
      siteSettings.websiteUrl,
      siteSettings.websiteURL,
      siteSettings.websiteLink,
      siteSettings.companyWebsite,
      siteSettings.website,
      siteSettings.companyUrl,
    ),
  };

  const invoiceColor = invoiceSettings.invoiceColor || "#166534";
  const invoiceLogo =
    invoiceSettings.invoiceLogo || null;

  const watermarkSource =
    invoiceSettings.watermarkLogo ||
    invoiceSettings.waterMarkLogo ||
    invoiceSettings.watermark ||
    invoiceSettings.invoiceWatermark ||
    siteSettings.watermarkLogo ||
    siteSettings.waterMarkLogo ||
    null;

  const [logoBuffer, signatureBuffer, watermarkBuffer] = await Promise.all([
    loadImageBuffer(invoiceLogo),
    loadImageBuffer(signature?.image || null),
    loadImageBuffer(watermarkSource),
  ]);

  const statusWatermarkEnabled = [
    invoiceSettings.showPaymentStatusWatermark,
    invoiceSettings.paymentStatusWatermark,
    invoiceSettings.showPaymentStatus,
    invoiceSettings.enablePaymentStatusWatermark,
  ].some(
    (v) =>
      v === true ||
      v === 1 ||
      ["1", "true", "yes"].includes(String(v).toLowerCase()),
  );

  const statusInfo = paymentStatusInfo(data.paymentStatus);
  const statusWatermark =
    statusWatermarkEnabled && statusInfo
      ? { label: statusInfo.label, color: statusInfo.color }
      : null;

  const signatureInfo = {
    buffer: signatureBuffer,
    name: signature?.name || "",
    title: signature?.title || "Authorized Signatory",
  };

  // No order date is currently sent by the /standard-create router - add
  // `orderDate: order.createdAt` (or similar) there for an accurate date.
  // Falls back to "now" (PDF generation time) in the meantime.
  const invoiceDate = firstValue(data.orderDate, data.createdAt, new Date());

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,
    info: {
      Title: `${invoiceKey.toUpperCase()} Invoice ${data.orderNo || ""}`.trim(),
      Author: company.name,
    },
  });

  const ctx = {
    doc,
    color: invoiceColor,
    companyName: company.name,
    watermark: watermarkBuffer,
    statusWatermark,
    f: setupFonts(doc),
    footer: {
      mobile: company.mobile,
      email: company.email,
      website: company.website,
      socials: loadSocialIcons(socialLinks),
    },
  };

  const buffers = [];
  doc.on("data", (chunk) => buffers.push(chunk));

  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);
  });

  renderInvoicePage(ctx, {
    invoiceKey,
    settings,
    data,
    company,
    logoBuffer,
    signature: signatureInfo,
    orderNo: data.orderNo,
    invoiceDate,
  });

  renderTermsAndConditionsPage(ctx, {
    invoiceSettings,
    company,
  });

  const range = doc.bufferedPageRange();
  
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    drawWatermark(ctx);
    drawStatusWatermark(ctx);
    renderFooter(ctx);
  }

  doc.end();

  return done;
}

module.exports = {
  generateDigigoldStandardInvoice,
};
