const prisma = require("../../prisma");


const {
  generateDigigoldStandardInvoice,
} = require("./Templates/digigoldStandard");
const {
  generateDigigoldProductOrderInvoice,
} = require("./Templates/digigoldProductOrder");

// const {
//   generateDigisilverStandardInvoice,
// } = require("./Templates/digisilverStandard");

// Optional templates: use them when the file exists, otherwise fall back to the standard layout
function optionalTemplate(file, fnName) {
  try {
    return require(file)[fnName] || null;
  } catch (e) {
    if (e.code !== "MODULE_NOT_FOUND") throw e;
    return null;
  }
}
const generateDigigoldSipInvoice = optionalTemplate("./Templates/digigoldSip", "generateDigigoldSipInvoice");
const generateChitPaymentInvoice = optionalTemplate("./Templates/chitDuePayment", "generateChitDuePaymentInvoice");

// const { generateDigisilverSipInvoice } = require("./Templates/digisilverSip");

// const { generateDigigoldSellInvoice } = require("./Templates/digigoldSell");

// const { generateChitOrderInvoice } = require("./Templates/chitOrder");

// const { generateChitDuePaymentInvoice } = require("./Templates/chitDuePayment");

// const { generateWelcomeBonusInvoice } = require("./Templates/welcomeBonus");

// const {
//   generateDigigoldProductOrderInvoice,
// } = require("./Templates/digigoldProductOrder");

// ============================================================
// INVOICE SETTINGS
// ============================================================

async function getInvoiceSettings(titleValue) {
  if (!titleValue) return null;

  return prisma.amigoChitOrderPrefix.findFirst({
    where: { titleValue },
    orderBy: { id: "asc" },
  });
}

// ADD THE HELPERS HERE
function formatDateForInvoice(date = new Date()) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);

  return `${day}${month}${year}`;
}

function buildRequestNumber(settings, number, date = new Date()) {
  const format = settings.orderFormat || [];
  const separators = settings.orderSeparators || [];

  const values = {
    prefix: settings.prefix || "",
    "date-month-year": formatDateForInvoice(date),
    autoincrementnumber: String(number),
    suffix: settings.suffix || "",
  };

  const parts = [];

  format.forEach((item, index) => {
    if (!item || String(item).toLowerCase() === "none") return;

    const value = values[String(item).toLowerCase()];
    if (!value) return;

    if (parts.length > 0) {
      const separator = separators[index - 1];

      if (separator && separator !== "NONE") {
        parts.push(separator);
      }
    }

    parts.push(value);
  });

  return parts.join("");
}

async function getSiteSettings() {
  return prisma.amigoAdminSetting.findFirst({
    orderBy: { id: "asc" },
  });
}

async function getSocialMediaSettings() {
  try {
    return await prisma.amigoSocialMediaSettings.findFirst({
      orderBy: { id: "asc" },
    });
  } catch (e) {
    console.error("Social media settings load failed:", e.message);
    return null;
  }
}

async function getSignature(signatureId) {
  if (!signatureId) return null;

  const id = Number(signatureId);

  if (!Number.isInteger(id) || id <= 0) return null;

  return prisma.amigoSignature.findUnique({
    where: { id },
  });
}

// ============================================================
// HELPERS
// ============================================================

// function getMetal(data = {}) {
//   return String(data.metalType || "gold").toLowerCase() === "silver"
//     ? "silver"
//     : "gold";
// }

// ============================================================
// GET INVOICE SETTINGS KEY
// Must match amigoChitOrderPrefix.titleValue
// ============================================================

// function getInvoiceKey(type, data = {}) {
//   const metal = getMetal(data);

//   switch (type) {
//     case "DIGIGOLD_STANDARD":
//       return metal === "silver"
//         ? "digisilver_standard_order"
//         : "digigold_standard_order";

//     case "DIGIGOLD_SIP":
//       return metal === "silver" ? "digisilver_sip_order" : "digigold_sip_order";

//     case "DIGIGOLD_SELL":
//     case "DIGISILVER_SELL":
//       return metal === "silver"
//         ? "digisilver_sell_order"
//         : "digigold_sell_order";

//     case "DIGIGOLD_PRODUCT_ORDER":
//       return "digigold_buy_order";

//     case "WELCOME_BONUS":
//       return "welcome_bonus";

//     case "CHIT_ORDER":
//       return "chit_order";

//     case "CHIT_DUE_PAYMENT":
//       return "chit_due_payment";

//     default:
//       return null;
//   }
// }

// ============================================================
// GENERATE INVOICE PDF
// ============================================================
function buildCompany(s) {
  s = s || {};
  const phone = [s.companyContactPhoneCode, s.companyContactMobileNumber]
    .filter(Boolean).join(" ").trim();
  return {
    name: s.companyName || "",
    address: String(s.companyRegisteredOfficeAddress || "")
      .replace(/\s*\n\s*/g, ", ").trim(),
    phone,
    email: s.companyContactEmail || s.emailAddress || "",
    gstin: s.companyGSTNumber || "",
  };
}''
async function generateInvoicePdf({ type, data = {} }) {
  if (!type) {
    throw new Error("Invoice type is required");
  }
  const invoiceKey = type;

  // Load the correct invoice branding/settings.
  const [invoiceSettings, siteSettings, socialMediaSettings] =
    await Promise.all([
      getInvoiceSettings(invoiceKey),
      getSiteSettings(),
      getSocialMediaSettings(),
    ]);

  if (!invoiceSettings) {
    console.warn(`Invoice settings not found for title: ${invoiceKey}`);
  }

  const signature = await getSignature(invoiceSettings?.signatureId);
const commonSettings = {
  invoiceSettings,
  siteSettings,
  company: buildCompany(siteSettings),
  signature,
  socialMediaSettings,
};

  // Buy orders (the gateway sends "digigold_buy" / "digisilver_buy")
  if (["digigold_buy_order", "digigold_buy", "digisilver_buy", "digisilver_buy_order"].includes(type)) {
    return generateDigigoldProductOrderInvoice(data, commonSettings);
  }

  // SIP: own template when present, otherwise the standard layout
  if (type.endsWith("_sip_order")) {
    return generateDigigoldSipInvoice
      ? generateDigigoldSipInvoice(data, commonSettings)
      : generateDigigoldStandardInvoice(data, commonSettings, invoiceKey);
  }

  // Chit join / dues / autopay payment
  if (type === "chit_order" || type === "chit_due_payment") {
    return generateChitPaymentInvoice
      ? generateChitPaymentInvoice(data, commonSettings)
      : generateDigigoldStandardInvoice(data, commonSettings, invoiceKey);
  }

  return generateDigigoldStandardInvoice(data, commonSettings, invoiceKey);


  // // ==========================================================
  // // GENERATE THE CORRECT TEMPLATE
  // // ==========================================================

  // switch (type) {
  //   case "DIGIGOLD_STANDARD":
  //     return metal === "silver"
  //       ? generateDigisilverStandardInvoice(data, commonSettings)
  //       : generateDigigoldStandardInvoice(data, commonSettings);

  //   case "DIGIGOLD_SIP":
  //     return metal === "silver"
  //       ? generateDigisilverSipInvoice(data, commonSettings)
  //       : generateDigigoldSipInvoice(data, commonSettings);

  //   case "DIGIGOLD_SELL":
  //   case "DIGISILVER_SELL":
  //     // Shared sell layout; settings are selected by metal.
  //     return generateDigigoldSellInvoice(data, commonSettings);

  //   case "CHIT_ORDER":
  //     return generateChitOrderInvoice(data, commonSettings);

  //   case "CHIT_DUE_PAYMENT":
  //     return generateChitDuePaymentInvoice(data, commonSettings);

  //   case "DIGIGOLD_PRODUCT_ORDER":
  //     return generateDigigoldProductOrderInvoice(data, commonSettings);

  //   case "WELCOME_BONUS":
  //     return generateWelcomeBonusInvoice(data, commonSettings);

  //   default:
  //     throw new Error(`Unsupported invoice type: ${type}`);
  // }

}

module.exports = {
  generateInvoicePdf,
  buildRequestNumber,
};