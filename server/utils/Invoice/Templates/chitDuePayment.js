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

// ============================================================
// COLORS
// ============================================================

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
// SMALL HELPERS
// ============================================================

const isEmpty = (value) =>
  value === undefined ||
  value === null ||
  String(value).trim() === "" ||
  String(value).trim() === "-";

const firstValue = (...values) => values.find((value) => !isEmpty(value));

const cap = (value) => {
  const str = String(value ?? "").trim();

  if (!str) return "";

  return str.charAt(0).toUpperCase() + str.slice(1);
};

const isTrue = (value) =>
  value === true ||
  value === 1 ||
  ["1", "true", "yes"].includes(String(value).toLowerCase());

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
// IMAGE LOADER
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

  return SOCIALS.filter((social) => !isEmpty(links?.[social.key])).map(
    (social) => {
      let buffer = null;

      for (const dir of dirs) {
        const file = path.join(dir, `${social.id}.png`);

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
        ...social,
        url: String(links[social.key]).trim(),
        buffer,
      };
    },
  );
}

// ============================================================
// TEXT HELPERS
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

function paymentStatusInfo(status) {
  const value = String(status ?? "")
    .trim()
    .toLowerCase();

  if (["success", "paid", "completed"].includes(value)) {
    return {
      label: value === "success" ? "Success" : cap(status),
      color: COLORS.green,
    };
  }

  if (["failed", "failure", "cancelled", "canceled"].includes(value)) {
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
  {
    company,
    logoBuffer,
    receiptNumber,
    receiptDate,
    title = "CHIT DUE PAYMENT",
  },
) {
  const { doc, color } = ctx;

  const top = 36;

  const logoW = 110;
  const logoH = 50;

  const rightX = 365;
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
      console.error("Invoice logo error:", error.message);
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
// SECTION HEADING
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
// KEY / VALUE CARD
// ============================================================

const KV_PAD = 12;
const KV_LABEL_W = 78;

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
    setFont(ctx, "bold", 7.5, "#FFFFFF");

    doc.text(column.label.toUpperCase(), column.x + pad, y + 7, {
      width: column.w - pad * 2,
      align: column.align || "left",
      characterSpacing: 0.4,
      lineBreak: false,
    });
  });

  y += headerH;

  rows.forEach((row, index) => {
    const heights = row.map((cell, ci) =>
      textHeight(
        ctx,
        cell,
        cols[ci].align === "right" ? "bold" : "regular",
        8.5,
        cols[ci].w - pad * 2,
      ),
    );

    const rowH = Math.max(16, ...heights) + 12;

    if (index % 2 === 1) {
      doc.rect(PAGE.left, y, PAGE.width, rowH).fill(COLORS.soft);
    }

    row.forEach((cell, ci) => {
      setFont(
        ctx,
        cols[ci].align === "right" ? "bold" : "regular",
        8.5,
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
    console.error("Watermark image error:", error.message);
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

  const initialWidth = doc.widthOfString(label);

  const size = initialWidth > 380 ? (100 * 380) / initialWidth : 100;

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
// PAGE 1
// ============================================================

function renderDuePaymentPage(
  ctx,
  { data, company, logoBuffer, signature, receiptNumber, receiptDate },
) {
  const { doc } = ctx;

  let y = renderHeader(ctx, {
    company,
    logoBuffer,
    receiptNumber,
    receiptDate,
    title: "CHIT DUE PAYMENT",
  });

  const gap = 15;

  const colW = (PAGE.width - gap) / 2;

  // ==========================================================
  // BILLED TO
  // ==========================================================

  const customerRows = [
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
      value: stringifyAddress(data.address) || "-",
    },
  ];

  // ==========================================================
  // CHIT DETAILS
  // ==========================================================

  const chitRows = [
    {
      label: "Passbook No",
      value: data.passbookNumber || "-",
    },
    {
      label: "Scheme",
      value: data.schemeName || "-",
    },
    {
      label: "Metal",
      value: cap(data.metalType) || "-",
    },
    {
      label: "Weight",
      value: `${formatNumber(data.weight || 0, 3)} g`,
    },
    {
      label: "Sales Person",
      value: data.salesPerson || "-",
    },
  ];

  const cardH = Math.max(
    measureKV(ctx, customerRows, colW),
    measureKV(ctx, chitRows, colW),
  );

  drawKV(ctx, PAGE.left, y, colW, cardH, "Billed To", customerRows);

  drawKV(ctx, PAGE.left + colW + gap, y, colW, cardH, "Chit Details", chitRows);

  y += cardH + 20;

  // ==========================================================
  // DUE OVERVIEW
  // ==========================================================

  y = sectionHeading(ctx, "Due Overview", y);

  const dueStatus = paymentStatusInfo(data.paymentStatus);

  y =
    drawStatStrip(ctx, y, [
      {
        label: "Due Number",
        value: data.dueNumber || "-",
      },
      {
        label: "Due Amount",
        value: money(ctx, data.dueAmount || 0),
      },
      {
        label: "Amount Paid",
        value: money(ctx, data.amount || 0),
      },
      {
        label: "Balance",
        value: money(ctx, data.balanceAmount || 0),
      },
    ]) + 20;

  // ==========================================================
  // DUE DETAILS
  // ==========================================================

  y = sectionHeading(ctx, "Due Details", y);

  const dueRows = [
    [
      "Due Number",
      data.dueNumber || "-",
      "Due Date",
      data.dueDate ? formatDate(data.dueDate) : "-",
    ],
    [
      "Paid Date",
      data.paidDate ? formatDate(data.paidDate) : "-",
      "Gold Rate",
      money(ctx, data.goldRate || 0),
    ],
    [
      "Due Amount",
      money(ctx, data.dueAmount || data.amount || 0),
      "Remaining",
      money(ctx, data.balanceAmount || 0),
    ],
  ];

  y =
    drawTable(
      ctx,
      y,
      [
        {
          label: "Field",
          w: 85,
        },
        {
          label: "Value",
          w: 170,
          align: "right",
        },
        {
          label: "Field",
          w: 90,
        },
        {
          label: "Value",
          w: 170,
          align: "right",
        },
      ],
      dueRows,
    ) + 20;

  // ==========================================================
  // PAYMENT DETAILS
  // ==========================================================

  y = sectionHeading(ctx, "Payment Details", y);

  const paymentRows = [
    {
      label: "Payment Method",
      value: data.paymentMethod || "-",
    },
    {
      label: "Payment Mode",
      value: data.paymentMode || "-",
    },
    {
      label: "Payment Status",
      value: data.paymentStatus || "Success",
      color: dueStatus?.color || COLORS.green,
    },
    {
      label: "Transaction Status",
      value: cap(data.transactionStatus) || "Success",
    },
    !isEmpty(data.transactionId) && {
      label: "Transaction ID",
      value: data.transactionId,
    },
    !isEmpty(data.bankName) && {
      label: "Bank Name",
      value: data.bankName,
    },
    !isEmpty(data.bankAccount) && {
      label: "Bank Account",
      value: data.bankAccount,
    },
  ].filter(Boolean);

  const paymentW = 270;
  const totalsX = 335;
  const totalsW = PAGE.right - totalsX;

  const paymentH = measureKV(ctx, paymentRows, paymentW, 100);

  drawKV(
    ctx,
    PAGE.left,
    y,
    paymentW,
    paymentH,
    "Payment Information",
    paymentRows,
    100,
  );

  // ==========================================================
  // TOTAL BOX
  // ==========================================================

  let totalY = y;

  setFont(ctx, "regular", 9, COLORS.muted);

  doc.text("Due Amount", totalsX, totalY, {
    width: totalsW / 2,
    lineBreak: false,
  });

  setFont(ctx, "bold", 9, COLORS.text);

  doc.text(
    money(ctx, data.dueAmount || data.amount || 0),
    totalsX + totalsW / 2,
    totalY,
    {
      width: totalsW / 2,
      align: "right",
      lineBreak: false,
    },
  );

  totalY += 20;

  setFont(ctx, "regular", 9, COLORS.muted);

  doc.text("Amount Paid", totalsX, totalY, {
    width: totalsW / 2,
    lineBreak: false,
  });

  setFont(ctx, "bold", 9, COLORS.text);

  doc.text(money(ctx, data.amount || 0), totalsX + totalsW / 2, totalY, {
    width: totalsW / 2,
    align: "right",
    lineBreak: false,
  });

  totalY += 22;

  doc.roundedRect(totalsX, totalY, totalsW, 50, 6).fill(ctx.color);

  setFont(ctx, "regular", 8, "#FFFFFF");

  doc.text("AMOUNT PAID", totalsX + 14, totalY + 11, {
    width: totalsW - 28,
    characterSpacing: 0.8,
    lineBreak: false,
  });

  setFont(ctx, "bold", 16, "#FFFFFF");

  doc.text(money(ctx, data.amount || 0), totalsX + 14, totalY + 24, {
    width: totalsW - 28,
    align: "right",
    lineBreak: false,
  });

  let bottom = Math.max(y + paymentH, totalY + 50);

  bottom += 20;

  // ==========================================================
  // PAYMENT BREAKDOWN
  // ==========================================================

  if (Array.isArray(data.payments) && data.payments.length > 0) {
    if (bottom > 640) {
      doc.addPage();
      bottom = 60;
    }

    let breakdownY = sectionHeading(ctx, "Payment Breakdown", bottom);

    const paymentRowsForTable = data.payments.map((payment, index) => [
      String(index + 1),
      cap(payment.type || payment.payment_mode) || "-",
      money(ctx, payment.amount || 0),
      payment.transaction_id || "-",
      payment.bank_name || "-",
    ]);

    breakdownY =
      drawTable(
        ctx,
        breakdownY,
        [
          {
            label: "#",
            w: 40,
            align: "center",
          },
          {
            label: "Mode",
            w: 110,
          },
          {
            label: "Amount",
            w: 100,
            align: "right",
          },
          {
            label: "Transaction ID",
            w: 145,
          },
          {
            label: "Bank",
            w: 120,
          },
        ],
        paymentRowsForTable,
      ) + 20;

    bottom = breakdownY;
  }

  // ==========================================================
  // COLLECTION SUMMARY
  // ==========================================================

  if (bottom > 665) {
    doc.addPage();
    bottom = 60;
  }

  const summaryY = sectionHeading(ctx, "Collection Summary", bottom);

  const summaryRows = [
    {
      label: "Collected By",
      value: data.salesPerson || "-",
    },
    {
      label: "Payment Status",
      value: data.paymentStatus || "Success",
      color: COLORS.green,
    },
    {
      label: "Transaction Status",
      value: data.transactionStatus || "Success",
    },
  ];

  const summaryH = measureKV(ctx, summaryRows, PAGE.width, 110);

  drawKV(
    ctx,
    PAGE.left,
    summaryY,
    PAGE.width,
    summaryH,
    "Collection",
    summaryRows,
    110,
  );

  drawSignature(ctx, Math.max(summaryY + summaryH + 20, 650), signature);

  setFont(ctx, "regular", 7.5, COLORS.muted);

  doc.text(
    "This receipt confirms collection of the specified Chit due payment.",
    PAGE.left,
    PAGE.footerY - 34,
    {
      width: 370,
      height: 28,
      ellipsis: true,
      lineGap: 2,
    },
  );
}

// ============================================================
// PAGE 2 - TERMS
// ============================================================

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

      doc.text(line, PAGE.left, y, {
        width: PAGE.width,
        lineGap: 3,
      });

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

// ============================================================
// MAIN
// ============================================================

async function generateChitDuePaymentInvoice(data, settings = {}) {
  const {
    invoiceSettings = {},
    siteSettings = {},
    signature = null,
  } = settings;

  // ==========================================================
  // SOCIAL MEDIA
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
  // INVOICE COLOR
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
  // LOAD IMAGES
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

  const paymentStatus = paymentStatusInfo(data.paymentStatus || "Success");

  const statusWatermark =
    statusWatermarkEnabled && paymentStatus
      ? {
          label: paymentStatus.label,
          color: paymentStatus.color,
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
  // RECEIPT NUMBER
  // ==========================================================

  const receiptNumber =
    firstValue(data.receiptNumber, data.receiptNo, data.passbookNumber) || "-";

  // ==========================================================
  // RECEIPT DATE
  // ==========================================================

  const receiptDate = firstValue(data.receiptDate, data.paidDate, new Date());

  // ==========================================================
  // PDF DOCUMENT
  // ==========================================================

  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    bufferPages: true,

    info: {
      Title: `Chit Due Payment Receipt ${
        receiptNumber !== "-" ? receiptNumber : ""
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
  // PAGE 1
  // ==========================================================

  renderDuePaymentPage(ctx, {
    data,
    company,
    logoBuffer,
    signature: signatureInfo,
    receiptNumber,
    receiptDate,
  });

  // ==========================================================
  // PAGE 2
  // ==========================================================

  renderTermsPage(ctx, {
    company,
    logoBuffer,
    signature: signatureInfo,

    termsAndCondition: invoiceSettings.termsAndCondition || "",

    receiptNumber,
    receiptDate,
  });

  // ==========================================================
  // WATERMARK + FOOTER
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
  generateChitDuePaymentInvoice,
};
