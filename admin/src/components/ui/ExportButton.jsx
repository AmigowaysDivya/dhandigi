import { useState } from "react";
import {
  Download,
  Loader2,
  FileSpreadsheet,
  FileText,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { GetbaseUrl_Url } from "../../api/Urls";

const ExportButton = ({
  endpoint,
  filters = {},
  columns = [],
  rows = [],
  fileName = "report",
  formatCell,
}) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const getHeaders = () => {
    const token = localStorage.getItem("token");
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const handleAuthFailure = () => {
    localStorage.clear();
    toast.error("Your session has expired. Please log in again.");
    navigate("/login");
  };

  const downloadBlob = async (url, downloadName) => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      handleAuthFailure();
      return;
    }

    const response = await fetch(url, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ ...filters, columns }),
    });

    if (response.status === 401) {
      handleAuthFailure();
      return;
    }

    if (!response.ok) {
      throw new Error("Export failed");
    }

    const blob = await response.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = objectUrl;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    a.remove();

    window.URL.revokeObjectURL(objectUrl);
  };

  const handleExportExcel = async () => {
    setOpen(false);

    try {
      setExporting(true);
      await downloadBlob(
        GetbaseUrl_Url(`${endpoint}/export`),
        `${fileName}.xlsx`,
      );
      toast.success("Report exported successfully.");
    } catch (error) {
      console.error("Excel export error:", error);
      toast.error(error?.message || "Failed to export Excel.");
    } finally {
      setExporting(false);
    }
  };

  const handleExportPDF = async () => {
    setOpen(false);

    try {
      setExporting(true);
      await downloadBlob(
        GetbaseUrl_Url(`${endpoint}/export-pdf`),
        `${fileName}.pdf`,
      );
      toast.success("Report exported successfully.");
    } catch (error) {
      console.error("PDF export error:", error);
      toast.error(error?.message || "Failed to export PDF.");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    setOpen(false);

    const printWindow = window.open("", "_blank");

    const getCell = (row, col) => {
      if (formatCell) {
        const custom = formatCell(row, col);
        if (custom !== undefined) return custom;
      }
      return row[col.key] ?? "-";
    };

    const bodyRows = rows
      .map(
        (row, i) => `
        <tr>
          <td>${i + 1}</td>
          ${columns.map((col) => `<td>${getCell(row, col)}</td>`).join("")}
        </tr>`,
      )
      .join("");

    printWindow.document.write(`
      <html>
        <head>
          <title>${fileName}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { color: #14532d; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
            th { background: #f3f4f6; }
          </style>
        </head>
        <body>
          <h2>${fileName}</h2>
          <table>
            <thead>
              <tr>
                <th>S.No</th>
                ${columns.map((c) => `<th>${c.label}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={exporting}
        className="
          inline-flex items-center gap-2 rounded-lg border border-green-800
          bg-white px-5 py-2.5 text-sm font-semibold text-green-800
          transition hover:bg-green-50
          disabled:cursor-not-allowed disabled:opacity-50
        "
      >
        {exporting ? (
          <Loader2 size={17} className="animate-spin" />
        ) : (
          <Download size={17} />
        )}
        Export
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />

          <div
            className="
              absolute right-0 z-20 mt-2 w-44 overflow-hidden rounded-lg
              border border-gray-200 bg-white shadow-lg
              dark:border-gray-700 dark:bg-gray-800
            "
          >
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <FileSpreadsheet size={15} />
              Excel
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <FileText size={15} />
              PDF
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <Printer size={15} />
              Print
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default ExportButton;
