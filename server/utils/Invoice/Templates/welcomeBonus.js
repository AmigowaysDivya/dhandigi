const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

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
   SMALL HELPERS
========================================================= */

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  String(v).trim() === "" ||
  String(v).trim() === "-";

const firstValue = (...values) => values.find((v) => !isEmpty(v));

function formatINR(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function money(ctx, value) {
  const formatted = formatINR(value);
  return ctx.f.unicode ? formatted : formatted.replace(/\u20B9\s*/g, "Rs. ");
}

/** 09/10/2026 01:47 PM (India time) */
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
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get(
    "minute",
  )} ${get("dayPeriod").toUpperCase()}`;
}

function setFont(ctx, weight, size, color) {
  return ctx.doc
    .font(weight === "bold" ? ctx.f.bold : ctx.f.regular)
    .fontSize(size)
    .fillColor(color);
}

function textHeight(ctx, str, weight, size, width) {
  setFont(ctx, weight, size, COLORS.text);
  return ctx.doc.heightOfString(String(str), { width });
}

/* =========================================================
   IMAGE / FONT / ICON LOADERS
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
   HEADER
========================================================= */

function renderHeader(ctx, { company, logoBuffer, refNo, date }) {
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
      console.error("Welcome bonus logo error:", error.message);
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

  setFont(ctx, "bold", 19, color);
  doc.text("WELCOME BONUS", rightX - 60, top, {
    width: rightW + 60,
    align: "right",
    lineBreak: false,
  });

  let ry = top + 28;
  setFont(ctx, "regular", 8.5, COLORS.muted);
  doc.text(`Reference No: ${refNo || "-"}`, rightX, ry, {
    width: rightW,
    align: "right",
  });
  ry += 13;
  doc.text(`Date: ${formatDateTime(date)}`, rightX, ry, {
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
    "This is a system-generated document and does not require a signature.",
    PAGE.left,
    PAGE.footerY + 10,
    { width: PAGE.width, align: "center", lineBreak: false },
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

/* =========================================================
   PAGE
========================================================= */

function renderWelcomeBonusPage(
  ctx,
  { data, company, logoBuffer, signature, refNo, date },
) {
  const { doc, color } = ctx;

  let y = renderHeader(ctx, { company, logoBuffer, refNo, date });

  /* ---------- Customer + Bonus cards ---------- */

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
  ].filter(Boolean);

  const bonusRows = [
    { label: "Reference", value: refNo || "-" },
    { label: "Type", value: "Welcome Bonus" },
    { label: "Credited To", value: "Wallet" },
    { label: "Status", value: "Credited", color: COLORS.green },
  ];

  const cardH = Math.max(
    measureKV(ctx, customerRows, colW),
    measureKV(ctx, bonusRows, colW),
  );

  drawKV(ctx, PAGE.left, y, colW, cardH, "Customer Details", customerRows);
  drawKV(
    ctx,
    PAGE.left + colW + gap,
    y,
    colW,
    cardH,
    "Bonus Details",
    bonusRows,
  );

  y += cardH + 24;

  /* ---------- Bonus amount highlight ---------- */

  y = sectionHeading(ctx, "Bonus Summary", y);

  doc.roundedRect(PAGE.left, y, PAGE.width, 64, 6).fill(color);

  setFont(ctx, "regular", 8, "#FFFFFF");
  doc.text("WELCOME BONUS CREDITED", PAGE.left + 14, y + 14, {
    width: PAGE.width - 28,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  setFont(ctx, "bold", 20, "#FFFFFF");
  doc.text(money(ctx, data.bonusAmount), PAGE.left + 14, y + 28, {
    width: PAGE.width - 28,
    align: "right",
    lineBreak: false,
  });

  y += 64 + 20;

  /* ---------- Note ---------- */

  setFont(ctx, "regular", 8.5, COLORS.muted);
  doc.text(
    `Welcome to ${company.name}! The bonus above has been credited to your account on registration. ` +
      "Applicable terms and conditions of the company apply to the use of this bonus.",
    PAGE.left,
    y,
    { width: PAGE.width, lineGap: 3 },
  );

  drawSignature(ctx, 560, signature);
}

/* =========================================================
   MAIN FUNCTION
========================================================= */

async function generateWelcomeBonusInvoice(data, settings = {}) {
  const {
    invoiceSettings = {},
    siteSettings = {},
    signature = null,
  } = settings;

  const socialLinks =
    settings.socialMediaSettings?.data || settings.socialMediaSettings || {};

  const company = {
    name: siteSettings.companyName || "AMIGO DIGIGOLD",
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

  const watermarkSource =
    invoiceSettings.watermarkLogo ||
    invoiceSettings.waterMarkLogo ||
    invoiceSettings.watermark ||
    invoiceSettings.invoiceWatermark ||
    siteSettings.watermarkLogo ||
    siteSettings.waterMarkLogo ||
    null;

  const [logoBuffer, signatureBuffer, watermarkBuffer] = await Promise.all([
    loadImageBuffer(invoiceSettings.invoiceLogo || siteSettings.websiteLogo),
    loadImageBuffer(signature?.image || null),
    loadImageBuffer(watermarkSource),
  ]);

  const refNo = data.referenceNo || `WB-${data.customerId || ""}`;
  const date = firstValue(data.createdAt, new Date());

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,
    info: {
      Title: `Welcome Bonus ${refNo}`.trim(),
      Author: company.name,
    },
  });

  const ctx = {
    doc,
    color: invoiceColor,
    watermark: watermarkBuffer,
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

  renderWelcomeBonusPage(ctx, {
    data,
    company,
    logoBuffer,
    signature: {
      buffer: signatureBuffer,
      name: signature?.name || "",
      title: signature?.title || "Authorized Signatory",
    },
    refNo,
    date,
  });

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    drawWatermark(ctx);
    renderFooter(ctx);
  }

  doc.end();

  return done;
}

module.exports = { generateWelcomeBonusInvoice };