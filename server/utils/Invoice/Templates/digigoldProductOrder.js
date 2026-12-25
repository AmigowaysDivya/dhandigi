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

// ============================================================
// PAGE
// ============================================================

const PAGE = {
  left: 40,
  right: 555,
  width: 515,
  footerY: 772,
};

const COLORS = {
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  soft: "#F9FAFB",
  green: "#166534",
  amber: "#B45309",
  red: "#B91C1C",
};

// ============================================================
// SOCIALS
// ============================================================

const SOCIALS = [
  {
    key: "facebookLink",
    id: "facebook",
    letter: "f",
    color: "#1877F2",
  },
  {
    key: "twitterLink",
    id: "twitter",
    letter: "X",
    color: "#111111",
  },
  {
    key: "instagramLink",
    id: "instagram",
    letter: "ig",
    color: "#E4405F",
  },
  {
    key: "youtubeLink",
    id: "youtube",
    letter: "",
    color: "#FF0000",
  },
  {
    key: "pinterestLink",
    id: "pinterest",
    letter: "P",
    color: "#E60023",
  },
  {
    key: "linkedinLink",
    id: "linkedin",
    letter: "in",
    color: "#0A66C2",
  },
];

// ============================================================
// HELPERS
// ============================================================

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  String(v).trim() === "" ||
  String(v).trim() === "-";

const firstValue = (...values) => values.find((v) => !isEmpty(v));

const cap = (v) => {
  const s = String(v ?? "").trim();

  if (!s) return "";

  return s.charAt(0).toUpperCase() + s.slice(1);
};

const isTrue = (v) =>
  v === true ||
  v === 1 ||
  ["1", "true", "yes"].includes(String(v).toLowerCase());

function stringifyAddress(value) {
  if (isEmpty(value)) return "";

  if (typeof value === "string") {
    return value.trim();
  }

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
        const key = v.toLowerCase();

        if (seen.has(key)) return false;

        seen.add(key);
        return true;
      });

    if (fromKnown.length > 0) {
      return fromKnown.join(", ");
    }

    return Object.values(value)
      .filter((v) => !isEmpty(v) && typeof v !== "object")
      .map((v) => String(v).trim())
      .join(", ");
  }

  return String(value);
}

function formatDateTime(value) {
  if (isEmpty(value)) return "-";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) {
    return String(value);
  }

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

// ============================================================
// IMAGE
// ============================================================

function loadImageBuffer(imagePath) {
  return new Promise((resolve) => {
    if (!imagePath) {
      return resolve(null);
    }

    if (Buffer.isBuffer(imagePath)) {
      return resolve(imagePath);
    }

    const imageValue = String(imagePath).trim();

    if (!imageValue) {
      return resolve(null);
    }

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
        if (fs.existsSync(filePath)) {
          return resolve(fs.readFileSync(filePath));
        }
      } catch (error) {
        // continue
      }
    }

    resolve(null);
  });
}

// ============================================================
// FONTS
// ============================================================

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

      return {
        regular: "Body",
        bold: "BodyBold",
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

// ============================================================
// SOCIAL ICONS
// ============================================================

function loadSocialIcons(links) {
  const dirs = [
    path.join(__dirname, "social-icons"),
    path.join(__dirname, "..", "social-icons"),
    path.join(process.cwd(), "assets", "social-icons"),
    path.join(process.cwd(), "social-icons"),
  ];

  return SOCIALS.filter((s) => !isEmpty(links?.[s.key])).map((s) => {
    let buffer = null;

    for (const dir of dirs) {
      const file = path.join(dir, `${s.id}.png`);

      try {
        if (fs.existsSync(file)) {
          buffer = fs.readFileSync(file);
          break;
        }
      } catch (error) {
        // continue
      }
    }

    return {
      ...s,
      url: String(links[s.key]).trim(),
      buffer,
    };
  });
}

// ============================================================
// TEXT
// ============================================================

function setFont(ctx, weight, size, color) {
  return ctx.doc
    .font(weight === "bold" ? ctx.f.bold : ctx.f.regular)
    .fontSize(size)
    .fillColor(color);
}

function textHeight(ctx, text, weight, size, width) {
  setFont(ctx, weight, size, COLORS.text);

  return ctx.doc.heightOfString(String(text ?? ""), {
    width,
  });
}

function money(ctx, value) {
  const formatted = String(formatCurrency(value ?? 0));

  if (ctx.f.unicode) {
    return formatted;
  }

  return formatted.replace(/\u20B9\s*/g, "Rs. ");
}

// ============================================================
// STATUS
// ============================================================

function statusInfo(status) {
  const value = String(status ?? "")
    .trim()
    .toLowerCase();

  if (["paid", "success", "completed", "processing"].includes(value)) {
    return {
      label: cap(status),
      color:
        value === "paid" || value === "success" || value === "completed"
          ? COLORS.green
          : COLORS.amber,
    };
  }

  if (["failed", "cancelled", "canceled"].includes(value)) {
    return {
      label: cap(status),
      color: COLORS.red,
    };
  }

  return {
    label: cap(status) || "Pending",
    color: COLORS.amber,
  };
}

// ============================================================
// HEADER
// ============================================================

function renderHeader(
  ctx,
  { company, logoBuffer, invoiceNumber, invoiceDate, title = "PRODUCT ORDER" },
) {
  const { doc, color } = ctx;

  const top = 36;

  const logoW = 110;
  const logoH = 50;

  const rightX = 370;
  const rightW = PAGE.right - rightX;

  const leftW = rightX - PAGE.left - 15;

  let y = top;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, PAGE.left, y, {
        fit: [logoW, logoH],
      });

      y += logoH + 8;
    } catch (error) {
      console.error("Logo error:", error.message);
    }
  }

  setFont(ctx, "bold", 15, color);

  const nameH = doc.heightOfString(company.name, {
    width: leftW,
  });

  doc.text(company.name, PAGE.left, y, {
    width: leftW,
  });

  y += nameH + 3;

  const small = [];

  if (company.address) {
    small.push(company.address);
  }

  const contact = [
    company.mobile && `Mobile: ${company.mobile}`,
    company.email && `Email: ${company.email}`,
  ]
    .filter(Boolean)
    .join("   |   ");

  if (contact) {
    small.push(contact);
  }

  if (company.gst) {
    small.push(`GSTIN: ${company.gst}`);
  }

  small.forEach((line) => {
    setFont(ctx, "regular", 8, COLORS.muted);

    const h = doc.heightOfString(line, {
      width: leftW,
    });

    doc.text(line, PAGE.left, y, {
      width: leftW,
    });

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

  doc.text(`Invoice No: ${invoiceNumber || "-"}`, rightX, ry, {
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

// ============================================================
// FOOTER
// ============================================================

function drawSocialBadge(ctx, social, x, y, size) {
  const { doc } = ctx;

  const r = size / 2;

  doc.save();

  doc.circle(x + r, y + r, r).fill(social.color);

  if (social.id === "youtube") {
    doc
      .polygon(
        [x + size * 0.4, y + size * 0.28],
        [x + size * 0.4, y + size * 0.72],
        [x + size * 0.74, y + size * 0.5],
      )
      .fill("#FFFFFF");
  } else {
    setFont(ctx, "bold", social.letter.length > 1 ? 5.5 : 7, "#FFFFFF");

    doc.text(social.letter, x, y + size * 0.5 - 3, {
      width: size,
      align: "center",
      lineBreak: false,
    });
  }

  doc.restore();
}

function renderFooter(ctx, pageNumber, totalPages) {
  const { doc, footer } = ctx;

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

  if (footer.socials.length) {
    const size = 14;
    const gap = 8;
    const label = "Follow us";

    setFont(ctx, "bold", 8, COLORS.text);

    const labelW = doc.widthOfString(label);

    const iconsW =
      footer.socials.length * size + (footer.socials.length - 1) * gap;

    const totalW = labelW + 10 + iconsW;

    let x = PAGE.left + (PAGE.width - totalW) / 2;

    doc.text(label, x, rowY + 3, {
      lineBreak: false,
    });

    x += labelW + 10;

    footer.socials.forEach((social) => {
      if (social.buffer) {
        try {
          doc.image(social.buffer, x, rowY, {
            fit: [size, size],
          });
        } catch (error) {
          drawSocialBadge(ctx, social, x, rowY, size);
        }
      } else {
        drawSocialBadge(ctx, social, x, rowY, size);
      }

      doc.link(x, rowY, size, size, social.url);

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

// ============================================================
// SECTION
// ============================================================

function sectionHeading(ctx, label, y) {
  setFont(ctx, "bold", 9, ctx.color);

  ctx.doc.text(label.toUpperCase(), PAGE.left, y, {
    width: PAGE.width,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  return y + 17;
}

// ============================================================
// KV CARD
// ============================================================

const KV_PAD = 12;
const KV_LABEL_W = 72;

function measureKV(ctx, rows, width, labelW = KV_LABEL_W) {
  const valueW = width - KV_PAD * 2 - labelW;

  const body = rows.reduce(
    (sum, row) =>
      sum +
      Math.max(11, textHeight(ctx, row.value, "regular", 8.5, valueW)) +
      6,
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

    doc.text(String(row.value ?? "-"), x + KV_PAD + labelW, cy, {
      width: valueW,
    });

    cy += Math.max(11, valueH) + 6;
  });
}

// ============================================================
// STAT STRIP
// ============================================================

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

    doc.text(String(item.value || "-"), x + 14, y + 26, {
      width: cellW - 28,
      height: 16,
      ellipsis: true,
    });
  });

  return y + h;
}

// ============================================================
// TABLE
// ============================================================

function drawTable(ctx, y, columns, rows) {
  const { doc, color } = ctx;

  const pad = 8;
  const headerH = 22;

  let cx = PAGE.left;

  const cols = columns.map((column) => {
    const col = {
      ...column,
      x: cx,
    };

    cx += column.w;

    return col;
  });

  doc.rect(PAGE.left, y, PAGE.width, headerH).fill(color);

  cols.forEach((column) => {
    setFont(ctx, "bold", 7.3, "#FFFFFF");

    doc.text(column.label.toUpperCase(), column.x + pad, y + 7, {
      width: column.w - pad * 2,
      align: column.align || "left",
      characterSpacing: 0.4,
      lineBreak: false,
    });
  });

  y += headerH;

  rows.forEach((row, index) => {
    const rowHeights = row.map((cell, ci) =>
      textHeight(
        ctx,
        cell,
        cols[ci].align === "right" ? "bold" : "regular",
        8.3,
        cols[ci].w - pad * 2,
      ),
    );

    const rowH = Math.max(16, ...rowHeights) + 12;

    if (index % 2 === 1) {
      doc.rect(PAGE.left, y, PAGE.width, rowH).fill(COLORS.soft);
    }

    row.forEach((cell, ci) => {
      setFont(
        ctx,
        cols[ci].align === "right" ? "bold" : "regular",
        8.3,
        COLORS.text,
      );

      doc.text(String(cell ?? "-"), cols[ci].x + pad, y + 6, {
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

// ============================================================
// SIGNATURE
// ============================================================

function drawSignature(ctx, y, { buffer, name, title }) {
  if (!buffer && !name) {
    return y;
  }

  const { doc } = ctx;

  const boxX = 395;
  const boxW = 160;

  if (buffer) {
    try {
      doc.image(buffer, boxX + (boxW - 100) / 2, y, {
        fit: [100, 40],
      });
    } catch (error) {
      console.error("Signature error:", error.message);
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

// ============================================================
// WATERMARK
// ============================================================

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
    console.error("Watermark error:", error.message);
  }
}

// ============================================================
// STATUS WATERMARK
// ============================================================

function drawStatusWatermark(ctx) {
  const { doc, statusWatermark } = ctx;

  if (!statusWatermark) {
    return;
  }

  const label = statusWatermark.label.toUpperCase();

  const cx = doc.page.width / 2;

  const cy = doc.page.height / 2;

  doc.font(ctx.f.bold).fontSize(100);

  const baseWidth = doc.widthOfString(label);

  const size = baseWidth > 380 ? (100 * 380) / baseWidth : 100;

  doc.font(ctx.f.bold).fontSize(size);

  const width = doc.widthOfString(label);

  const height = doc.heightOfString(label, {
    width: width + 50,
  });

  const padding = size * 0.22;

  try {
    doc.save();

    doc.opacity(0.13);

    doc.rotate(-30, {
      origin: [cx, cy],
    });

    doc
      .roundedRect(
        cx - width / 2 - padding,
        cy - height / 2 - padding / 2,
        width + padding * 2,
        height + padding,
        14,
      )
      .lineWidth(Math.max(3, size * 0.05))
      .stroke(statusWatermark.color);

    doc.fillColor(statusWatermark.color);

    doc.text(label, cx - width / 2, cy - height / 2, {
      width: width + 50,
      lineBreak: false,
    });

    doc.restore();
  } catch (error) {
    console.error("Status watermark error:", error.message);
  }
}

// ============================================================
// TERMS
// ============================================================

function toParagraphs(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length > 1 && !/^(\d+[.)]|[-•*])\s/.test(lines[0])) {
    return lines.map((line, index) => `${index + 1}. ${line}`);
  }

  return lines;
}

// ============================================================
// MAIN PAGE
// ============================================================

function renderProductOrderPage(
  ctx,
  { data, company, logoBuffer, signature, invoiceNumber, invoiceDate },
) {
  const { doc } = ctx;

  let y = renderHeader(ctx, {
    company,
    logoBuffer,
    invoiceNumber,
    invoiceDate,
    title: "PRODUCT ORDER",
  });

  const gap = 15;
  const colW = (PAGE.width - gap) / 2;

  // ==========================================================
  // CUSTOMER
  // ==========================================================

  const billedRows = [
    {
      label: "Name",
      value: data.customerName || "-",
    },
    {
      label: "Customer ID",
      value: data.customerId || "-",
    },
    {
      label: "Phone",
      value: data.phoneNumber || "-",
    },
    {
      label: "Email",
      value: data.email || "-",
    },
    {
      label: "Address",
      value: stringifyAddress(data.billingAddress) || "-",
    },
  ];

  const shipping = data.shippingAddress;

  const shippingRows = shipping
    ? [
        {
          label: "Name",
          value: shipping.name || "-",
        },
        {
          label: "Phone",
          value: shipping.phone || "-",
        },
        {
          label: "Address",
          value: stringifyAddress(shipping.address) || "-",
        },
        {
          label: "City",
          value: shipping.city || "-",
        },
        {
          label: "State",
          value: shipping.state || "-",
        },
        {
          label: "Pincode",
          value: shipping.pincode || "-",
        },
      ]
    : [
        {
          label: "Address",
          value: "Pickup",
        },
      ];

  const cardH = Math.max(
    measureKV(ctx, billedRows, colW),
    measureKV(ctx, shippingRows, colW),
  );

  drawKV(ctx, PAGE.left, y, colW, cardH, "Billed To", billedRows);

  drawKV(
    ctx,
    PAGE.left + colW + gap,
    y,
    colW,
    cardH,
    "Shipping To",
    shippingRows,
  );

  y += cardH + 20;

  // ==========================================================
  // ORDER SUMMARY STRIP
  // ==========================================================

  y = sectionHeading(ctx, "Order Overview", y);

  y =
    drawStatStrip(ctx, y, [
      {
        label: "Metal",
        value: cap(data.metalType || "Gold"),
      },
      {
        label: "Gold Weight",
        value: `${formatNumber(data.gold || 0, 3)} g`,
      },
      {
        label: "Gold Rate",
        value: money(ctx, data.goldRate || 0),
      },
      {
        label: "Delivery",
        value: cap(data.deliveryMethod || "pickup"),
      },
    ]) + 20;

  // ==========================================================
  // PRODUCT DETAILS
  // ==========================================================

  y = sectionHeading(ctx, "Product Details", y);

  const items = Array.isArray(data.items) ? data.items : [];

  const itemRows = items.map((item) => [
    item.productName || item.productId || "-",

    item.sku || "-",

    String(item.quantity || 1),

    `${formatNumber(item.gold || 0, 3)} g`,

    money(ctx, item.amount || 0),

    money(ctx, item.total || 0),
  ]);

  if (itemRows.length === 0) {
    itemRows.push(["-", "-", "0", "0.000 g", money(ctx, 0), money(ctx, 0)]);
  }

  y =
    drawTable(
      ctx,
      y,
      [
        {
          label: "Product",
          w: 160,
        },
        {
          label: "SKU",
          w: 65,
        },
        {
          label: "Qty",
          w: 42,
          align: "center",
        },
        {
          label: "Gold",
          w: 68,
          align: "right",
        },
        {
          label: "Amount",
          w: 85,
          align: "right",
        },
        {
          label: "Total",
          w: 95,
          align: "right",
        },
      ],
      itemRows,
    ) + 20;

  // ==========================================================
  // PAYMENT + TOTAL
  // ==========================================================

  if (y > 670) {
    doc.addPage();
    y = 60;
  }

  y = sectionHeading(ctx, "Payment Summary", y);

  const infoRows = [
    {
      label: "Payment Type",
      value: cap(data.paymentType) || "-",
    },

    {
      label: "Payment Status",
      value: cap(data.paymentStatus) || "-",
      color:
        String(data.paymentStatus || "").toLowerCase() === "paid"
          ? COLORS.green
          : String(data.paymentStatus || "").toLowerCase() === "failed"
            ? COLORS.red
            : COLORS.amber,
    },

    {
      label: "Order Status",
      value: cap(data.orderStatus) || "-",
    },

    !isEmpty(data.trackingId) && {
      label: "Tracking ID",
      value: data.trackingId,
    },

    !isEmpty(data.couponCode) && {
      label: "Coupon",
      value: data.couponCode,
    },
  ].filter(Boolean);

  const infoW = 270;
  const totalsX = 335;
  const totalsW = PAGE.right - totalsX;

  const infoH = measureKV(ctx, infoRows, infoW, 90);

  drawKV(ctx, PAGE.left, y, infoW, infoH, "Payment Information", infoRows, 90);

  // ==========================================================
  // TOTALS
  // ==========================================================

  const amount = Number(data.subTotal) || 0;

  const wastage = Number(data.wastageCharges) || 0;

  const hallmark = Number(data.hallmarkCharges) || 0;

  const stone = Number(data.stoneCharges) || 0;

  const netTotal = Number(data.netTotal) || 0;

  const offerAmount = Number(data.offerAmount) || 0;

  const tax = Number(data.tax) || 0;

  const otherCharges = Number(data.otherCharges) || 0;

  const shippingCost = Number(data.shippingCost) || 0;

  const grandTotal = Number(data.total) || 0;

  const walletAmount = Number(data.usedWalletAmount) || 0;

  const pendingAmount = Number(data.pendingAmount) || 0;

  let cy = y;

  const addTotalRow = (label, value, negative = false, bold = false) => {
    setFont(
      ctx,
      bold ? "bold" : "regular",
      8.5,
      bold ? COLORS.text : COLORS.muted,
    );

    doc.text(label, totalsX, cy, {
      width: totalsW / 2,
      lineBreak: false,
    });

    setFont(ctx, "bold", bold ? 9.5 : 8.5, COLORS.text);

    const formatted = negative ? `-${money(ctx, value)}` : money(ctx, value);

    doc.text(formatted, totalsX + totalsW / 2, cy, {
      width: totalsW / 2,
      align: "right",
      lineBreak: false,
    });

    cy += bold ? 21 : 17;
  };

  addTotalRow("Sub Total", amount);

  if (wastage > 0) {
    addTotalRow("Wastage Charges", wastage);
  }

  if (hallmark > 0) {
    addTotalRow("Hallmark Charges", hallmark);
  }

  if (stone > 0) {
    addTotalRow("Stone Charges", stone);
  }

  addTotalRow("Net Total", netTotal);

  if (offerAmount > 0) {
    addTotalRow("Offer Amount", offerAmount, true);
  }

  addTotalRow("Tax", tax);

  if (otherCharges > 0) {
    addTotalRow("Other Charges", otherCharges);
  }

  if (shippingCost > 0) {
    addTotalRow("Shipping Cost", shippingCost);
  }

  doc.roundedRect(totalsX, cy + 3, totalsW, 50, 6).fill(ctx.color);

  setFont(ctx, "regular", 8, "#FFFFFF");

  doc.text("GRAND TOTAL", totalsX + 14, cy + 14, {
    width: totalsW - 28,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  setFont(ctx, "bold", 16, "#FFFFFF");

  doc.text(money(ctx, grandTotal), totalsX + 14, cy + 27, {
    width: totalsW - 28,
    align: "right",
    lineBreak: false,
  });

  const totalsBottom = cy + 53;

  let bottom = Math.max(y + infoH, totalsBottom);

  // ==========================================================
  // WALLET
  // ==========================================================

  if (walletAmount > 0) {
    setFont(ctx, "regular", 8.5, COLORS.muted);

    doc.text("Wallet Deduction", totalsX, bottom + 10, {
      width: totalsW / 2,
      lineBreak: false,
    });

    setFont(ctx, "bold", 8.5, COLORS.green);

    doc.text(
      `-${money(ctx, walletAmount)}`,
      totalsX + totalsW / 2,
      bottom + 10,
      {
        width: totalsW / 2,
        align: "right",
        lineBreak: false,
      },
    );

    setFont(ctx, "regular", 8.5, COLORS.muted);

    doc.text("Amount To Pay", totalsX, bottom + 27, {
      width: totalsW / 2,
      lineBreak: false,
    });

    setFont(ctx, "bold", 9, COLORS.text);

    doc.text(money(ctx, pendingAmount), totalsX + totalsW / 2, bottom + 27, {
      width: totalsW / 2,
      align: "right",
      lineBreak: false,
    });

    bottom += 44;
  }

  // ==========================================================
  // DELIVERY DETAILS
  // ==========================================================

  if (bottom > 645) {
    doc.addPage();
    bottom = 60;
  }

  let nextY = Math.max(bottom, y + infoH) + 20;

  nextY = sectionHeading(ctx, "Delivery Details", nextY);

  const deliveryRows = [
    {
      label: "Method",
      value: cap(data.deliveryMethod) || "-",
    },
    {
      label: "Period",
      value: data.deliveryPeriod ? `${data.deliveryPeriod} days` : "-",
    },
    {
      label: "Tracking",
      value: data.trackingId || "-",
    },
  ];

  const deliveryH = measureKV(ctx, deliveryRows, PAGE.width, 100);

  drawKV(
    ctx,
    PAGE.left,
    nextY,
    PAGE.width,
    deliveryH,
    "Delivery",
    deliveryRows,
    100,
  );

  nextY += deliveryH + 20;

  // ==========================================================
  // NOTES
  // ==========================================================

  if (!isEmpty(data.notes)) {
    nextY = sectionHeading(ctx, "Notes", nextY);

    setFont(ctx, "regular", 8.5, COLORS.text);

    doc.text(String(data.notes), PAGE.left, nextY, {
      width: PAGE.width,
      lineGap: 3,
    });

    nextY = doc.y + 10;
  }

  drawSignature(ctx, Math.max(nextY + 20, 660), signature);

  setFont(ctx, "regular", 7.5, COLORS.muted);

  doc.text(
    "This is a system-generated order invoice. No physical signature is required.",
    PAGE.left,
    PAGE.footerY - 34,
    {
      width: 360,
      height: 28,
      ellipsis: true,
    },
  );
}

// ============================================================
// TERMS PAGE
// ============================================================

function renderTermsPage(
  ctx,
  {
    company,
    logoBuffer,
    signature,
    termsAndCondition,
    invoiceNumber,
    invoiceDate,
  },
) {
  const { doc } = ctx;

  doc.addPage();

  let y = renderHeader(ctx, {
    company,
    logoBuffer,
    invoiceNumber,
    invoiceDate,
    title: "TERMS",
  });

  y = sectionHeading(ctx, "Terms & Conditions", y);

  const terms = toParagraphs(termsAndCondition);

  if (terms.length > 0) {
    for (const line of terms) {
      setFont(ctx, "regular", 9, "#374151");

      doc.text(line, PAGE.left, y, {
        width: PAGE.width,
        lineGap: 3,
      });

      y = doc.y + 6;
    }
  } else {
    setFont(ctx, "regular", 9, COLORS.muted);

    doc.text("No terms and conditions have been configured.", PAGE.left, y, {
      width: PAGE.width,
    });

    y = doc.y + 6;
  }

  drawSignature(ctx, y + 40, signature);
}

// ============================================================
// MAIN
// ============================================================

async function generateDigigoldProductOrderInvoice(data, settings = {}) {
  const {
    invoiceSettings = {},
    siteSettings = {},
    signature = null,
  } = settings;

  // ==========================================================
  // SOCIAL LINKS
  // ==========================================================

  const socialLinks =
    settings.socialMediaSettings?.data || settings.socialMediaSettings || {};

  // ==========================================================
  // COMPANY
  // ==========================================================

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

  // ==========================================================
  // COLOR
  // ==========================================================

  const invoiceColor = invoiceSettings.invoiceColor || "#166534";

  // ==========================================================
  // LOGO
  // ==========================================================

  const invoiceLogo =
    invoiceSettings.invoiceLogo || siteSettings.websiteLogo || null;

  // ==========================================================
  // WATERMARK
  // ==========================================================

  const watermarkSource =
    invoiceSettings.watermarkLogo ||
    invoiceSettings.waterMarkLogo ||
    invoiceSettings.watermark ||
    invoiceSettings.invoiceWatermark ||
    siteSettings.watermarkLogo ||
    siteSettings.waterMarkLogo ||
    null;

  // ==========================================================
  // LOAD COMMON IMAGES
  // ==========================================================

  const [logoBuffer, signatureBuffer, watermarkBuffer] = await Promise.all([
    loadImageBuffer(invoiceLogo),
    loadImageBuffer(signature?.image || null),
    loadImageBuffer(watermarkSource),
  ]);

  // ==========================================================
  // STATUS WATERMARK
  // ==========================================================

  const statusWatermarkEnabled = [
    invoiceSettings.showPaymentStatusWatermark,
    invoiceSettings.paymentStatusWatermark,
    invoiceSettings.showPaymentStatus,
    invoiceSettings.enablePaymentStatusWatermark,
  ].some(isTrue);

  const status = firstValue(data.orderStatus, data.paymentStatus);

  const currentStatus = statusInfo(status);

  const statusWatermark =
    statusWatermarkEnabled && currentStatus
      ? {
          label: currentStatus.label,
          color: currentStatus.color,
        }
      : null;

  // ==========================================================
  // SIGNATURE
  // ==========================================================

  const signatureInfo = {
    buffer: signatureBuffer,

    name: signature?.name || "",

    title: signature?.title || "Authorized Signatory",
  };

  // ==========================================================
  // INVOICE NUMBER
  // ==========================================================

  const invoiceNumber = firstValue(data.invoiceNumber, data.orderNo) || "-";

  const invoiceDate = firstValue(data.invoiceDate, data.orderDate, new Date());

  // ==========================================================
  // PDF DOCUMENT
  // ==========================================================

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,

    info: {
      Title: `Product Order Invoice ${
        invoiceNumber !== "-" ? invoiceNumber : ""
      }`.trim(),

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

  // ==========================================================
  // PAGE 1+
  // ==========================================================

  renderProductOrderPage(ctx, {
    data,
    company,
    logoBuffer,
    signature: signatureInfo,
    invoiceNumber,
    invoiceDate,
  });

  // ==========================================================
  // TERMS PAGE
  // ==========================================================

  renderTermsPage(ctx, {
    company,
    logoBuffer,
    signature: signatureInfo,

    termsAndCondition: invoiceSettings.termsAndCondition || "",

    invoiceNumber,
    invoiceDate,
  });

  // ==========================================================
  // WATERMARK / FOOTER
  // ==========================================================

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
  generateDigigoldProductOrderInvoice,
};
