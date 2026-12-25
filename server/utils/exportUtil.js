const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");

/**
 * Streams an Excel file built from generic columns + rows.
 *
 * columns: [{ key, label, width? }]
 * rows: array of plain objects (already shaped for display — do formatting before calling this)
 */
async function sendExcel(res, { fileName, columns, rows }) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Report");

  sheet.columns = [
    { header: "S.No", key: "__sno", width: 8 },
    ...columns.map((c) => ({
      header: c.label,
      key: c.key,
      width: c.width || 22,
    })),
  ];

  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEFEFEF" },
  };

  rows.forEach((row, i) => {
    sheet.addRow({ __sno: i + 1, ...row });
  });

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename=${fileName}.xlsx`);

  await workbook.xlsx.write(res);
  res.end();
}

/**
 * Streams a PDF table built from generic columns + rows.
 *
 * columns: [{ key, label, width? }]
 * rows: array of plain objects (already shaped for display)
 */
function sendPdf(res, { fileName, title, columns, rows }) {
  const doc = new PDFDocument({ margin: 30, size: "A4", layout: "landscape" });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=${fileName}.pdf`);

  doc.pipe(res);

  doc
    .fontSize(18)
    .fillColor("#14532d")
    .text(title || fileName);
  doc.moveDown(0.5);

  const allCols = [{ key: "__sno", label: "S.No", width: 40 }, ...columns];

  // distribute width evenly if not provided, capped to page width
  const pageWidth =
    doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const explicitTotal = allCols.reduce((sum, c) => sum + (c.width || 0), 0);
  const unsetCount = allCols.filter((c) => !c.width).length;
  const remaining = Math.max(pageWidth - explicitTotal, 0);
  const autoWidth = unsetCount ? remaining / unsetCount : 0;

  const colWidths = allCols.map((c) => c.width || autoWidth);
  const startX = doc.x;
  let y = doc.y + 10;

  const drawRow = (values, isHeader = false) => {
    let x = startX;

    doc.fontSize(9).fillColor(isHeader ? "#111827" : "#374151");

    values.forEach((val, i) => {
      doc.text(String(val ?? "-"), x, y, {
        width: colWidths[i],
        ellipsis: true,
      });
      x += colWidths[i];
    });

    y += 20;

    if (y > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      y = doc.page.margins.top;
    }
  };

  drawRow(
    allCols.map((c) => c.label),
    true,
  );

  doc
    .moveTo(startX, y - 5)
    .lineTo(startX + colWidths.reduce((a, b) => a + b, 0), y - 5)
    .strokeColor("#d1d5db")
    .stroke();

  rows.forEach((row, i) => {
    drawRow([i + 1, ...columns.map((c) => row[c.key])]);
  });

  doc.end();
}

function buildExportFileName(base) {
  const now = new Date();

  // Convert current UTC time to IST (UTC+5:30)
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + IST_OFFSET_MS);

  const pad = (n) => String(n).padStart(2, "0");

  const datePart = `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())}`;
  const timePart = `${pad(istDate.getUTCHours())}-${pad(istDate.getUTCMinutes())}-${pad(istDate.getUTCSeconds())}`;

  return `${base}-${datePart}_${timePart}`;
}

module.exports = { sendExcel, sendPdf, buildExportFileName };
