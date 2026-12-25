function formatCurrency(value) {
  const number = Number(value || 0);

  return `₹${number.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatNumber(value, decimals = 3) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function addLine(doc, y = doc.y, x1 = 50, x2 = 545) {
  doc.moveTo(x1, y).lineTo(x2, y).strokeColor("#D1D5DB").stroke();
}

function addLabelValue(doc, label, value) {
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor("#374151")
    .text(label, {
      continued: true,
    })
    .font("Helvetica")
    .fillColor("#111827")
    .text(`  ${value || "-"}`);
}

function addFlowLabelValue(doc, label, value) {
  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor("#374151")
    .text(label, {
      continued: true,
    })
    .font("Helvetica")
    .fillColor("#111827")
    .text(`  ${value || "-"}`);
}

const displayPaymentMethod = (...raws) => {
  const raw = raws.find((r) => r && String(r).trim()) || "";
  const v = String(raw).toLowerCase().replace(/[^a-z]/g, "");

  if (!v) return "UPI";
  if (v === "adminorder") return "Admin-Order";
  if (v.includes("netbanking")) return "Net Banking";
  if (v.includes("bank") || v.includes("manual") || v.includes("neft") ||
    v.includes("imps") || v.includes("rtgs")) return "Bank Transfer";
  if (v.includes("card") || v.includes("ccavenue")) return "Card";
  if (v.includes("upi") || v.includes("phonepe") || v.includes("gpay") ||
    v.includes("paytm")) return "UPI";
  return "Online";
};

function extractUtr(gatewayResponse) {
  if (!gatewayResponse) return null;
  try {
    const data =
      typeof gatewayResponse === "string"
        ? JSON.parse(gatewayResponse)
        : gatewayResponse;
    const body = data.payload || data;
    const pay =
      body.paymentDetails?.find((p) => p.state === "COMPLETED") ||
      body.paymentDetails?.[0];
    return (
      pay?.rail?.utr ||
      pay?.rail?.upiTransactionId ||
      pay?.transactionId ||
      null
    );
  } catch {
    return null;
  }
}

module.exports = {
  formatCurrency,
  formatNumber,
  formatDate,
  addLine,
  addLabelValue,
  addFlowLabelValue,
  displayPaymentMethod,
  extractUtr,
};