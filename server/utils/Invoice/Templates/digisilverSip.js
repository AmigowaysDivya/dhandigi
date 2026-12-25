const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

const {
  formatCurrency,
  formatNumber,
  formatDate,
} = require("../invoiceHelpers");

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
  green: "#166534",
  red: "#B91C1C",
  amber: "#B45309",
};

function firstValue(...values) {
  return values.find(
    (value) =>
      value !== undefined &&
      value !== null &&
      String(value).trim() !== "" &&
      String(value).trim() !== "-",
  );
}

function isEmpty(value) {
  return (
    value === undefined ||
    value === null ||
    String(value).trim() === "" ||
    String(value).trim() === "-"
  );
}

function money(value) {
  return String(formatCurrency(value ?? 0));
}

function getStatus(status) {
  const value = String(status ?? "").toLowerCase();

  if (["paid", "success", "completed", "1", "true"].includes(value)) {
    return { label: "Paid", color: COLORS.green };
  }

  if (["failed", "cancelled", "canceled"].includes(value)) {
    return { label: "Failed", color: COLORS.red };
  }

  return { label: "Pending", color: COLORS.amber };
}

function setupFonts(doc) {
  const fontDirs = [
    path.join(__dirname, "fonts"),
    path.join(__dirname, "..", "fonts"),
    path.join(process.cwd(), "fonts"),
    path.join(process.cwd(), "assets", "fonts"),
  ];

  for (const dir of fontDirs) {
    const regular = path.join(dir, "NotoSans-Regular.ttf");
    const bold = path.join(dir, "NotoSans-Bold.ttf");

    if (fs.existsSync(regular) && fs.existsSync(bold)) {
      doc.registerFont("Body", regular);
      doc.registerFont("BodyBold", bold);

      return {
        regular: "Body",
        bold: "BodyBold",
      };
    }
  }

  return {
    regular: "Helvetica",
    bold: "Helvetica-Bold",
  };
}

function loadImage(imagePath) {
  if (!imagePath || typeof imagePath !== "string") {
    return null;
  }

  const candidates = [
    imagePath,
    path.resolve(process.cwd(), imagePath),
    path.join(process.cwd(), "uploads", path.basename(imagePath)),
    path.join(__dirname, "..", imagePath),
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    } catch (error) {
      // Continue searching for the image.
    }
  }

  return null;
}

function setFont(doc, fonts, bold = false, size = 9, color = COLORS.text) {
  doc
    .font(bold ? fonts.bold : fonts.regular)
    .fontSize(size)
    .fillColor(color);
}

function drawLabelValue(doc, fonts, label, value, x, y, width) {
  setFont(doc, fonts, true, 8, COLORS.muted);
  doc.text(`${label}:`, x, y, {
    width: 100,
    lineBreak: false,
  });

  setFont(doc, fonts, false, 8.5, COLORS.text);
  doc.text(String(firstValue(value, "-")), x + 105, y, {
    width: width - 105,
  });

  return y + 19;
}

function drawHeader(doc, fonts, data, company, logoBuffer) {
  let y = 35;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, PAGE.left, y, {
        fit: [100, 45],
      });

      y += 53;
    } catch (error) {
      console.error("Silver SIP invoice logo error:", error.message);
    }
  }

  setFont(doc, fonts, true, 15, COLORS.silver);
  doc.text(company.name, PAGE.left, y, {
    width: 310,
  });

  y += 22;

  const companyDetails = [
    company.address,
    company.mobile ? `Mobile: ${company.mobile}` : "",
    company.email ? `Email: ${company.email}` : "",
    company.gst ? `GSTIN: ${company.gst}` : "",
  ].filter(Boolean);

  companyDetails.forEach((line) => {
    setFont(doc, fonts, false, 8, COLORS.muted);
    doc.text(line, PAGE.left, y, {
      width: 310,
    });

    y += 13;
  });

  setFont(doc, fonts, true, 19, COLORS.silver);
  doc.text("SILVER SIP INVOICE", 360, 38, {
    width: 195,
    align: "right",
  });

  setFont(doc, fonts, false, 8.5, COLORS.muted);
  doc.text(
    `Invoice No: ${firstValue(data.orderNo, data.invoiceNo, "-")}`,
    350,
    70,
    { width: 205, align: "right" },
  );

  doc.text(
    `Date: ${formatDate(
      firstValue(data.orderDate, data.createdAt, new Date()),
    )}`,
    350,
    84,
    { width: 205, align: "right" },
  );

  const bottom = Math.max(y, 105) + 10;

  doc
    .moveTo(PAGE.left, bottom)
    .lineTo(PAGE.right, bottom)
    .strokeColor(COLORS.silver)
    .lineWidth(1.5)
    .stroke();

  return bottom + 20;
}

function drawCard(doc, fonts, x, y, width, title, rows) {
  const rowHeight = 22;
  const height = 35 + rows.length * rowHeight;

  doc
    .roundedRect(x, y, width, height, 6)
    .fillAndStroke(COLORS.soft, COLORS.border);

  setFont(doc, fonts, true, 9, COLORS.silver);
  doc.text(title.toUpperCase(), x + 12, y + 12, {
    width: width - 24,
  });

  let cy = y + 33;

  rows.forEach(([label, value]) => {
    cy = drawLabelValue(doc, fonts, label, value, x + 12, cy, width - 24);
  });

  return height;
}

function drawSilverSummary(doc, fonts, data, y) {
  setFont(doc, fonts, true, 10, COLORS.silver);
  doc.text("SILVER SIP SUMMARY", PAGE.left, y);

  y += 22;

  const items = [
    {
      label: "METAL",
      value: "Silver",
    },
    {
      label: "SILVER RATE",
      value: `${money(firstValue(data.goldRate, data.silverRate, 0))} / g`,
    },
    {
      label: "QUANTITY",
      value: `${formatNumber(
        firstValue(data.goldGrams, data.silverGrams, data.quantity, 0),
        3,
      )} g`,
    },
    {
      label: "SIP FREQUENCY",
      value: firstValue(
        data.frequency,
        data.sipFrequency,
        data.installmentFrequency,
        "-",
      ),
    },
  ];

  const cellWidth = PAGE.width / items.length;
  const height = 56;

  doc
    .roundedRect(PAGE.left, y, PAGE.width, height, 6)
    .fillAndStroke(COLORS.soft, COLORS.border);

  items.forEach((item, index) => {
    const x = PAGE.left + index * cellWidth + 10;

    setFont(doc, fonts, false, 7, COLORS.muted);
    doc.text(item.label, x, y + 11, {
      width: cellWidth - 20,
      lineBreak: false,
    });

    setFont(doc, fonts, true, 9, COLORS.text);
    doc.text(String(item.value), x, y + 29, {
      width: cellWidth - 20,
      height: 20,
      ellipsis: true,
    });
  });

  return y + height + 22;
}

function drawTotals(doc, fonts, data, y) {
  const x = 335;
  const width = 220;

  const amount = Number(firstValue(data.amount, data.totalAmount, 0));

  const gst = Number(firstValue(data.gst, 0));

  setFont(doc, fonts, false, 9, COLORS.muted);
  doc.text("Amount", x, y, { width: 100 });

  setFont(doc, fonts, true, 9);
  doc.text(money(amount), x + 100, y, {
    width: width - 100,
    align: "right",
  });

  y += 20;

  if (gst > 0) {
    setFont(doc, fonts, false, 9, COLORS.muted);
    doc.text("GST", x, y, { width: 100 });

    setFont(doc, fonts, true, 9);
    doc.text(money(gst), x + 100, y, {
      width: width - 100,
      align: "right",
    });

    y += 20;
  }

  const total = Number(firstValue(data.totalAmount, amount + gst));

  doc.roundedRect(x, y + 3, width, 48, 6).fill(COLORS.silver);

  setFont(doc, fonts, false, 8, "#FFFFFF");
  doc.text("TOTAL AMOUNT", x + 12, y + 12, {
    width: width - 24,
  });

  setFont(doc, fonts, true, 15, "#FFFFFF");
  doc.text(money(total), x + 12, y + 26, {
    width: width - 24,
    align: "right",
  });

  return y + 58;
}

function drawFooter(doc, fonts, company, socialSettings = {}) {
  const y = PAGE.footerY;

  doc
    .moveTo(PAGE.left, y)
    .lineTo(PAGE.right, y)
    .strokeColor(COLORS.border)
    .lineWidth(0.6)
    .stroke();

  setFont(doc, fonts, false, 8, COLORS.muted);
  doc.text(
    "This is a system-generated invoice and does not require a signature.",
    PAGE.left,
    y + 10,
    {
      width: PAGE.width,
      align: "center",
    },
  );

  const contact = [
    company.mobile ? `Mobile: ${company.mobile}` : "",
    company.email ? `Email: ${company.email}` : "",
    company.website ? `Website: ${company.website}` : "",
  ].filter(Boolean);

  if (contact.length) {
    doc.text(contact.join(" | "), PAGE.left, y + 26, {
      width: PAGE.width,
      align: "center",
    });
  }

  const socialLinks = [
    socialSettings.facebookLink,
    socialSettings.twitterLink,
    socialSettings.instagramLink,
    socialSettings.youtubeLink,
    socialSettings.linkedinLink,
  ].filter(Boolean);

  if (socialLinks.length) {
    doc.text(socialLinks.join(" | "), PAGE.left, y + 42, {
      width: PAGE.width,
      align: "center",
      link: socialLinks[0],
    });
  }
}

async function generateDigisilverSipInvoice(data = {}, settings = {}) {
  const invoiceSettings = settings.invoiceSettings || {};
  const siteSettings = settings.siteSettings || {};
  const signature = settings.signature || null;

  const company = {
    name: firstValue(siteSettings.companyName, "AMIGO DIGIGOLD"),
    address: firstValue(siteSettings.companyRegisteredOfficeAddress, ""),
    mobile: firstValue(siteSettings.companyContactMobileNumber, ""),
    email: firstValue(
      siteSettings.companyContactEmail,
      siteSettings.emailAddress,
      "",
    ),
    gst: firstValue(siteSettings.companyGSTNumber, ""),
    website: firstValue(
      siteSettings.websiteUrl,
      siteSettings.websiteURL,
      siteSettings.websiteLink,
      "",
    ),
  };

  const logoBuffer = loadImage(
    firstValue(invoiceSettings.invoiceLogo, siteSettings.websiteLogo, ""),
  );

  const signatureBuffer = loadImage(firstValue(signature?.image, ""));

  const watermarkBuffer = loadImage(
    firstValue(
      invoiceSettings.watermarkLogo,
      invoiceSettings.waterMarkLogo,
      invoiceSettings.watermark,
      "",
    ),
  );

  const doc = new PDFDocument({
    size: "A4",
    margins: {
      top: 40,
      bottom: 40,
      left: 40,
      right: 40,
    },
    info: {
      Title: `Silver SIP Invoice ${data.orderNo || ""}`,
      Author: company.name,
    },
  });

  const fonts = setupFonts(doc);
  const chunks = [];

  doc.on("data", (chunk) => chunks.push(chunk));

  const completed = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  let y = drawHeader(doc, fonts, data, company, logoBuffer);

  const customerRows = [
    ["Name", firstValue(data.customerName, data.fullName, data.name, "-")],
    ["Customer ID", firstValue(data.customerId, "-")],
    ["Phone", firstValue(data.phoneNumber, data.mobileNumber, "-")],
    ["Email", firstValue(data.email, "-")],
  ];

  const sipRows = [
    ["Order No", firstValue(data.orderNo, "-")],
    ["SIP Plan", firstValue(data.planName, data.plan, "Silver SIP")],
    [
      "Frequency",
      firstValue(
        data.frequency,
        data.sipFrequency,
        data.installmentFrequency,
        "-",
      ),
    ],
    ["Payment Type", firstValue(data.paymentType, data.paymentMode, "-")],
  ];

  const cardWidth = (PAGE.width - 15) / 2;

  const customerHeight = drawCard(
    doc,
    fonts,
    PAGE.left,
    y,
    cardWidth,
    "Customer Details",
    customerRows,
  );

  const sipHeight = drawCard(
    doc,
    fonts,
    PAGE.left + cardWidth + 15,
    y,
    cardWidth,
    "SIP Details",
    sipRows,
  );

  y += Math.max(customerHeight, sipHeight) + 22;

  y = drawSilverSummary(doc, fonts, data, y);

  const status = getStatus(data.paymentStatus);

  const paymentRows = [
    ["Payment Status", status.label],
    ["Transaction ID", firstValue(data.txnId, data.transactionId, "-")],
    [
      "Installment Amount",
      money(firstValue(data.installmentAmount, data.amount, 0)),
    ],
    ["Next Due Date", formatDate(firstValue(data.nextDueDate, ""))],
  ];

  const paymentHeight = drawCard(
    doc,
    fonts,
    PAGE.left,
    y,
    270,
    "Payment Details",
    paymentRows,
  );

  const totalsEnd = drawTotals(doc, fonts, data, y + 5);

  y = Math.max(y + paymentHeight, totalsEnd);

  if (signatureBuffer || signature?.name) {
    const signatureY = Math.max(y + 25, 550);

    if (signatureBuffer) {
      try {
        doc.image(signatureBuffer, 410, signatureY, {
          fit: [100, 35],
        });
      } catch (error) {
        console.error("Signature image error:", error.message);
      }
    }

    doc
      .moveTo(395, signatureY + 40)
      .lineTo(555, signatureY + 40)
      .strokeColor(COLORS.border)
      .stroke();

    setFont(doc, fonts, true, 8);
    doc.text(
      firstValue(signature?.name, "Authorized Signatory"),
      395,
      signatureY + 45,
      {
        width: 160,
        align: "center",
      },
    );

    setFont(doc, fonts, false, 7.5, COLORS.muted);
    doc.text(
      firstValue(signature?.title, "Authorized Signatory"),
      395,
      signatureY + 57,
      {
        width: 160,
        align: "center",
      },
    );
  }

  if (watermarkBuffer) {
    try {
      doc.save();
      doc.opacity(0.08);
      doc.image(watermarkBuffer, 130, 250, {
        fit: [330, 330],
        align: "center",
      });
      doc.restore();
    } catch (error) {
      console.error("Watermark error:", error.message);
    }
  }

  drawFooter(
    doc,
    fonts,
    company,
    settings.socialMediaSettings?.data || settings.socialMediaSettings || {},
  );

  doc.end();

  return completed;
}

module.exports = {
  generateDigisilverSipInvoice,
};
