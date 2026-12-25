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

const PAGE = { left: 40, right: 555, width: 515, footerY: 772 };

const COLORS = {
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  soft: "#F9FAFB",
  green: "#166534",
  amber: "#B45309",
};

// Social media: key in the API response -> display info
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

    // Remote URL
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

    // Local file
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
   FONTS  (needed so the rupee symbol renders)
   Put NotoSans-Regular.ttf and NotoSans-Bold.ttf in one of:
   ./fonts, ../fonts, <project>/assets/fonts, <project>/fonts
   Without them we fall back to Helvetica and print "Rs."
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
   Optional: drop facebook.png, twitter.png, instagram.png,
   youtube.png, pinterest.png, linkedin.png into one of
   ./social-icons, ../social-icons, <project>/assets/social-icons
   If a file is missing, a simple drawn badge is used instead.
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

const isTrue = (v) =>
  v === true ||
  v === 1 ||
  ["1", "true", "yes"].includes(String(v).toLowerCase());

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

function methodLabel(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (s.toLowerCase() === "upi") return "UPI";
  return cap(s);
}

function paymentStatusInfo(status) {
  const v = String(status ?? "")
    .trim()
    .toLowerCase();
  if (!v) return null;
  if (["1", "true", "paid", "success", "completed"].includes(v)) {
    return { label: "Paid", color: COLORS.green };
  }
  if (["0", "false", "pending", "unpaid"].includes(v)) {
    return { label: "Pending", color: COLORS.amber };
  }
  return { label: cap(status), color: COLORS.text };
}

function resolveReceiptNumber(data, settings = {}) {
  const direct = firstValue(data.receiptNumber, data.receiptNo);
  if (direct) return String(direct);

  const source = settings.prefixSettings ?? settings.prefixManagement ?? null;
  if (!source) return "-";

  const norm = (v) =>
    String(v ?? "")
      .toLowerCase()
      .replace(/[\s-]/g, "_");

  const findEntry = (names) => {
    if (Array.isArray(source)) {
      return source.find((row) =>
        names.includes(norm(row.type ?? row.key ?? row.name ?? row.module)),
      );
    }
    for (const k of Object.keys(source)) {
      if (names.includes(norm(k))) {
        const v = source[k];
        return typeof v === "object" ? v : { prefix: v };
      }
    }
    return null;
  };

  const entry =
    findEntry(["chit_receipt", "chitreceipt"]) ||
    findEntry(["amigochitorderprefix", "amigo_chit_order_prefix"]);

  if (!entry) return "-";

  const prefix = String(entry.prefix ?? entry.value ?? "");
  const seq = firstValue(
    data.receiptSequence,
    data.receiptId,
    data.paymentId,
    data.orderId,
    data.id,
  );
  if (isEmpty(seq)) return "-";

  return `${prefix}${String(seq).padStart(Number(entry.padding) || 4, "0")}`;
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

function toParagraphs(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const alreadyMarked =
    lines.length > 0 && /^(\d+[.)]|[-\u2022*])\s/.test(lines[0]);
  if (lines.length > 1 && !alreadyMarked) {
    return lines.map((l, i) => `${i + 1}. ${l}`);
  }
  return lines;
}

/* =========================================================
   HEADER  (logo on top, company details below it)
========================================================= */

function renderHeader(
  ctx,
  { company, logoBuffer, receiptNumber, receiptDate, title = "CHIT RECEIPT" },
) {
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

  setFont(ctx, "bold", 19, color);
  doc.text(title, rightX, top, {
    width: rightW,
    align: "right",
    lineBreak: false,
  });

  let ry = top + 28;
  setFont(ctx, "regular", 8.5, COLORS.muted);
  doc.text(`Receipt No: ${receiptNumber || "-"}`, rightX, ry, {
    width: rightW,
    align: "right",
  });
  ry += 13;
  doc.text(`Date: ${formatDateTime(receiptDate)}`, rightX, ry, {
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

function renderFooter(ctx, pageNumber, totalPages) {
  const { doc, footer } = ctx;

  console.log("Invoice Footer: ", footer);

  const originalBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;

  doc
    .moveTo(PAGE.left, PAGE.footerY)
    .lineTo(PAGE.right, PAGE.footerY)
    .strokeColor(COLORS.border)
    .lineWidth(0.5)
    .stroke();

  const contactLine = [
    footer.mobile && `Mobile: ${footer.mobile}`,
    footer.email && `Email: ${footer.email}`,
    footer.website && `Website: ${footer.website}`,
  ]
    .filter(Boolean)
    .join("   |   ");

  if (contactLine) {
    setFont(ctx, "regular", 8, COLORS.muted);
    doc.text(contactLine, PAGE.left, PAGE.footerY + 8, {
      width: PAGE.width,
      align: "center",
      lineBreak: false,
    });
  }

  const rowY = PAGE.footerY + 24;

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

    setFont(ctx, "bold", 8, COLORS.text);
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

  setFont(ctx, "regular", 7.5, COLORS.muted);
  doc.text(`Page ${pageNumber} of ${totalPages}`, 430, rowY + 3, {
    width: 125,
    align: "right",
    lineBreak: false,
  });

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
const KV_LABEL_W = 66;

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

function drawTable(ctx, y, columns, rows) {
  const { doc, color } = ctx;
  const pad = 10;
  const headerH = 22;

  let cx = PAGE.left;
  const cols = columns.map((c) => {
    const col = { ...c, x: cx };
    cx += c.w;
    return col;
  });

  doc.rect(PAGE.left, y, PAGE.width, headerH).fill(color);
  cols.forEach((c) => {
    setFont(ctx, "bold", 7.5, "#FFFFFF");
    doc.text(c.label.toUpperCase(), c.x + pad, y + 7, {
      width: c.w - pad * 2,
      align: c.align || "left",
      characterSpacing: 0.5,
      lineBreak: false,
    });
  });
  y += headerH;

  rows.forEach((row, i) => {
    const rowH =
      Math.max(
        ...row.map((cell, ci) =>
          textHeight(
            ctx,
            cell,
            cols[ci].align === "right" ? "bold" : "regular",
            9,
            cols[ci].w - pad * 2,
          ),
        ),
      ) + 12;

    if (i % 2 === 1) {
      doc.rect(PAGE.left, y, PAGE.width, rowH).fill(COLORS.soft);
    }

    row.forEach((cell, ci) => {
      setFont(
        ctx,
        cols[ci].align === "right" ? "bold" : "regular",
        9,
        COLORS.text,
      );
      doc.text(String(cell), cols[ci].x + pad, y + 6, {
        width: cols[ci].w - pad * 2,
        align: cols[ci].align || "left",
      });
    });

    doc
      .moveTo(PAGE.left, y + rowH)
      .lineTo(PAGE.right, y + rowH)
      .strokeColor(COLORS.border)
      .lineWidth(0.5)
      .stroke();

    y += rowH;
  });

  return y;
}

function drawTotals(ctx, x, y, width, { initialPayment, totalPayable }) {
  const { doc, color } = ctx;
  let cy = y;

  if (
    Number(initialPayment) > 0 &&
    Number(initialPayment) !== Number(totalPayable)
  ) {
    setFont(ctx, "regular", 9, COLORS.muted);
    doc.text("Initial Payment", x, cy, { width: width / 2, lineBreak: false });
    setFont(ctx, "bold", 9, COLORS.text);
    doc.text(money(ctx, initialPayment), x + width / 2, cy, {
      width: width / 2,
      align: "right",
      lineBreak: false,
    });
    cy += 22;
  }

  doc.roundedRect(x, cy, width, 50, 6).fill(color);

  setFont(ctx, "regular", 8, "#FFFFFF");
  doc.text("TOTAL PAYABLE", x + 14, cy + 11, {
    width: width - 28,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  setFont(ctx, "bold", 16, "#FFFFFF");
  doc.text(money(ctx, totalPayable), x + 14, cy + 24, {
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
   PAGE 1 - RECEIPT
========================================================= */

function renderReceiptPage(
  ctx,
  { data, company, logoBuffer, signature, receiptNumber, receiptDate, notes },
) {
  const { doc } = ctx;

  let y = renderHeader(ctx, {
    company,
    logoBuffer,
    receiptNumber,
    receiptDate,
  });

  const gap = 15;
  const colW = (PAGE.width - gap) / 2;

  const customerRows = [
    { label: "Name", value: data.customerName || "-" },
    { label: "Customer ID", value: data.customerId || "-" },
    { label: "Phone", value: data.phoneNumber || "-" },
    { label: "Email", value: data.email || "-" },
    {
      label: "Address",
      value:
        stringifyAddress(firstValue(data.address, data.customerAddress)) || "-",
    },
  ];

  const joinedDate = firstValue(data.joinedDate, data.joinDate, data.orderDate);
  const maturityDate = firstValue(data.maturityDate, data.endDate);

  const schemeRows = [
    { label: "Passbook No", value: data.passbookNumber || "-" },
    { label: "Joined Date", value: joinedDate ? formatDate(joinedDate) : "-" },
    {
      label: "Maturity Date",
      value: maturityDate ? formatDate(maturityDate) : "-",
    },
    {
      label: "Plan Name",
      value: firstValue(data.planName, data.schemeName) || "-",
    },
  ];

  const cardH = Math.max(
    measureKV(ctx, customerRows, colW),
    measureKV(ctx, schemeRows, colW),
  );

  drawKV(ctx, PAGE.left, y, colW, cardH, "Billed To", customerRows);
  drawKV(
    ctx,
    PAGE.left + colW + gap,
    y,
    colW,
    cardH,
    "Scheme Details",
    schemeRows,
  );

  y += cardH + 20;

  const stats = [
    {
      label: "Plan Name",
      value: cap(firstValue(data.planName, data.schemeName)),
    },
    { label: "Plan Type", value: cap(data.planType) },
    { label: "Metal Type", value: cap(data.metalType) },
    { label: "Purity", value: String(data.purity ?? "").trim() },
  ].filter((s) => !isEmpty(s.value));

  if (stats.length > 0) {
    y = sectionHeading(ctx, "Chit Plan", y);
    y = drawStatStrip(ctx, y, stats) + 20;
  }

  let payments = Array.isArray(data.payments) ? data.payments : [];
  if (payments.length === 0 && Number(data.paidAmount) > 0) {
    payments = [
      {
        type: data.paymentMode,
        amount: data.paidAmount,
        notes: data.paymentNotes,
      },
    ];
  }

  if (payments.length > 0) {
    y = sectionHeading(ctx, "Payments", y);

    const rows = payments.map((p, i) => {
      const instalmentNo = firstValue(
        p.instalment_no,
        p.installment_no,
        p.instalmentNo,
        p.installmentNo,
        data.instalmentNo,
        data.installmentNo,
        i + 1,
      );

      const weight = firstValue(p.weight, data.weight);
      const rate = firstValue(p.metalRate, p.metal_rate, data.todayRate);
      const note = firstValue(
        p.notes,
        p.note,
        p.payment_notes,
        data.paymentNotes,
      );

      return [
        String(instalmentNo),
        money(ctx, p.amount ?? data.paidAmount ?? 0),
        money(ctx, rate ?? 0),
        weight !== undefined ? `${formatNumber(weight)} g` : "-",
        note ? String(note) : "-",
      ];
    });

    y =
      drawTable(
        ctx,
        y,
        [
          { label: "Instalment No", w: 75 },
          { label: "Amount", w: 100, align: "right" },
          { label: "Metal Rate", w: 95, align: "right" },
          { label: "Weight", w: 80, align: "right" },
          { label: "Notes", w: 165 },
        ],
        rows,
      ) + 20;
  }

  const extras = [];

  if (data.gift) {
    const name = data.gift.name || data.gift.giftName || "-";
    extras.push([
      "Gift",
      data.gift.barcode ? `${name}\nBarcode: ${data.gift.barcode}` : name,
      data.gift.delivered !== undefined
        ? isTrue(data.gift.delivered)
          ? "Delivered"
          : "Not delivered"
        : "-",
    ]);
  }

  if (data.giftVoucher) {
    extras.push([
      "Gift Voucher",
      data.giftVoucher.voucherName || data.giftVoucher.couponCode || "-",
      money(ctx, data.giftVoucher.voucherPrice || 0),
    ]);
  }

  if (data.offerProduct) {
    extras.push([
      "Offer Product",
      data.offerProduct.productName || "-",
      money(ctx, data.offerProduct.productPrice || 0),
    ]);
  }

  if (extras.length > 0) {
    y = sectionHeading(ctx, "Gifts & Offers", y);
    y =
      drawTable(
        ctx,
        y,
        [
          { label: "Type", w: 120 },
          { label: "Item", w: 265 },
          { label: "Value / Status", w: 130, align: "right" },
        ],
        extras,
      ) + 20;
  }

  const transactionId = firstValue(
    data.transactionId,
    ...payments.map((p) => p.transaction_id),
  );

  const methodValue = String(data.paymentMethod ?? "")
    .trim()
    .toLowerCase();
  let paymentMode = "";
  if (["automatic", "auto", "online"].includes(methodValue)) {
    paymentMode = "Online";
  } else if (["manual", "offline"].includes(methodValue)) {
    paymentMode = "Offline";
  }

  const paymentMethods = [
    ...new Set(
      payments
        .map((p) => methodLabel(p.type || p.payment_mode))
        .filter(Boolean),
    ),
  ];
  if (paymentMethods.length === 0 && !isEmpty(data.paymentMode)) {
    paymentMethods.push(methodLabel(data.paymentMode));
  }

  const infoRows = [
    !isEmpty(data.salesPerson) && {
      label: "Collected By",
      value: String(data.salesPerson),
    },
    !isEmpty(transactionId) && {
      label: "Transaction ID",
      value: String(transactionId),
    },
    paymentMode && { label: "Payment Mode", value: paymentMode },
    paymentMethods.length > 0 && {
      label: "Payment Method",
      value: paymentMethods.join(", "),
    },
  ].filter(Boolean);

  const infoW = 270;
  const infoLabelW = 92;
  const totalsX = 335;
  const totalsW = PAGE.right - totalsX;

  let summaryH = 0;

  if (infoRows.length > 0) {
    const h = measureKV(ctx, infoRows, infoW, infoLabelW);
    drawKV(ctx, PAGE.left, y, infoW, h, "Payment Info", infoRows, infoLabelW);
    summaryH = h;
  }

  const totalsH = drawTotals(ctx, totalsX, y, totalsW, {
    initialPayment: data.paidAmount,
    totalPayable: data.totalPayable || 0,
  });

  y += Math.max(summaryH, totalsH);

  drawSignature(ctx, Math.max(y + 30, 650), signature);

  if (!isEmpty(notes)) {
    setFont(ctx, "regular", 8, COLORS.muted);
    doc.text(String(notes), PAGE.left, PAGE.footerY - 34, {
      width: 340,
      height: 28,
      ellipsis: true,
      lineGap: 2,
    });
  }
}

/* =========================================================
   PAGE 2 - TERMS & CONDITIONS  (same CHIT RECEIPT header)
========================================================= */

function renderTermsPage(
  ctx,
  {
    company,
    logoBuffer,
    signature,
    termsAndCondition,
    receiptNumber,
    receiptDate,
  },
) {
  const { doc } = ctx;

  doc.addPage();

  let y = renderHeader(ctx, {
    company,
    logoBuffer,
    receiptNumber,
    receiptDate,
    title: "TERMS",
  });

  y = sectionHeading(ctx, "Terms & Conditions", y);

  const terms = toParagraphs(termsAndCondition);

  if (terms.length > 0) {
    terms.forEach((line) => {
      setFont(ctx, "regular", 9, "#374151");
      doc.text(line, PAGE.left, y, { width: PAGE.width, lineGap: 3 });
      y = doc.y + 6;
    });
  } else {
    setFont(ctx, "regular", 9, COLORS.muted);
    doc.text("No terms and conditions have been configured.", PAGE.left, y, {
      width: PAGE.width,
    });
    y = doc.y + 6;
  }

  drawSignature(ctx, y + 40, signature);
}

/* =========================================================
   MAIN FUNCTION
========================================================= */

async function generateChitOrderInvoice(data, settings = {}) {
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
  const invoiceLogo =
    invoiceSettings.invoiceLogo || siteSettings.websiteLogo || null;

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
  ].some((v) => isTrue(v));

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

  const receiptNumber = resolveReceiptNumber(data, settings);
  const receiptDate = firstValue(
    data.receiptDate,
    data.paymentDate,
    data.orderDate,
    new Date(),
  );

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,
    info: {
      Title:
        `Chit Receipt ${receiptNumber !== "-" ? receiptNumber : ""}`.trim(),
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

  renderReceiptPage(ctx, {
    data,
    company,
    logoBuffer,
    signature: signatureInfo,
    receiptNumber,
    receiptDate,
    notes: invoiceSettings.notes || "",
  });

  renderTermsPage(ctx, {
    company,
    logoBuffer,
    signature: signatureInfo,
    termsAndCondition: invoiceSettings.termsAndCondition || "",
    receiptNumber,
    receiptDate,
  });

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    drawWatermark(ctx);
    drawStatusWatermark(ctx);
    renderFooter(ctx, i + 1, range.count);
  }

  doc.end();

  return done;
}

module.exports = {
  generateChitOrderInvoice,
  generateChitReceipt: generateChitOrderInvoice,
};
