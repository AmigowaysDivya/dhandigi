import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";

import { GetbaseUrl_Url } from "../../api/Urls";

// --------------------------------------------------
// ROUTES  (make sure these match your router)
// --------------------------------------------------

export const CUSTOMER_VIEW_PATH = (id) => `/customers/view/${id}`;
export const CUSTOMER_REPORT_PATH = (id) => `/save-order-report/customer/${id}`;

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const GREEN =
  "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
const AMBER =
  "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
const RED =
  "bg-red-50 text-red-600 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900";

const STATUS_BADGE = {
  paid: GREEN, success: GREEN, approved: GREEN,
  pending: AMBER,
  failed: RED, rejected: RED, cancelled: RED, canceled: RED,
};

export const badge = (status = "") =>
  STATUS_BADGE[String(status).toLowerCase()] ||
  "bg-gray-100 text-gray-600 border-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

export const labelClass =
  "mb-1.5 block whitespace-nowrap text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300";

export const inputClass =
  "h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 outline-none transition focus:border-green-700 focus:ring-2 focus:ring-green-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";

export const thClass =
  "whitespace-nowrap px-5 py-4 text-left text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300";

export const tdClass = "px-5 py-4 text-sm text-slate-700 dark:text-slate-300";

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

export const cap = (value) =>
  String(value ?? "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());

export const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

export const formatNumber = (value, digits = 2) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const fmtPhone = (record, fallback = "") =>
  formatPhoneNumber(record, fallback);

// Supports the API's DD-MM-YYYY 12-hour date format
export const parseDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;

  const match = String(value).match(
    /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM))?$/i
  );

  if (match) {
    const [, day, month, year, hh = "0", mm = "0", ss = "0", ampm] = match;
    let hour = Number(hh);

    if (ampm?.toUpperCase() === "PM" && hour !== 12) hour += 12;
    if (ampm?.toUpperCase() === "AM" && hour === 12) hour = 0;

    return new Date(
      Number(year), Number(month) - 1, Number(day),
      hour, Number(mm), Number(ss)
    );
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const fmtDate = (value) => { return formatSystemDate(parseDate(value), "—"); };

export const fmtDateTime = (value) => { return formatSystemDate(parseDate(value), "—"); };

export const toYMD = (date) => {
  if (!date) return undefined;

  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return undefined;

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
};

export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

export const rangeLabel = (dateRange) => {
  const from = fmtDate(dateRange.from);
  const to = fmtDate(dateRange.to);

  if (from !== "—" && to !== "—") return `${from} to ${to}`;
  if (from !== "—") return `From ${from}`;
  if (to !== "—") return `Till ${to}`;
  return "All dates";
};

export const fileStamp = (dateRange) => {
  const from = toYMD(dateRange.from);
  const to = toYMD(dateRange.to);

  if (from && to) return `${from}_to_${to}`;
  if (from) return `from_${from}`;
  if (to) return `till_${to}`;
  return toYMD(new Date());
};

export const EMPTY_SUMMARY = {
  totalCustomers: 0,
  totalOrders: 0,
  paidOrders: 0,
  pendingOrders: 0,
  failedOrders: 0,
  paidAmount: 0,
  paidBase: 0,
  paidGst: 0,
  goldGrams: 0,
  silverGrams: 0,
  goldAmount: 0,
  silverAmount: 0,
  averageOrderValue: 0,
  firstOrderAt: "",
  lastOrderAt: "",
};

// Sorting cycle: none -> asc -> desc -> none
export const nextSort = (sortField, sortOrder, field) => {
  if (sortField !== field) return [field, "asc"];
  if (sortOrder === "asc") return [field, "desc"];
  return ["", ""];
};

// --------------------------------------------------
// API
// --------------------------------------------------

export async function postReportApi(endpoint, body, navigate) {
  const token = localStorage.getItem("token");

  if (!token) {
    toast.error("Your session has expired. Please log in again.");
    navigate("/login");
    return null;
  }

  const response = await fetch(GetbaseUrl_Url(endpoint), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const json = await response.json();

  if (!response.ok) {
    throw new Error(json.message || "Failed to fetch report");
  }

  return json;
}

// --------------------------------------------------
// UI PIECES
// --------------------------------------------------

const TONES = {
  green: {
    value: "text-green-800 dark:text-emerald-400",
    icon: "bg-green-50 text-green-800 dark:bg-emerald-950/40 dark:text-emerald-400",
  },
  emerald: {
    value: "text-emerald-600 dark:text-emerald-400",
    icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400",
  },
  amber: {
    value: "text-amber-600 dark:text-amber-400",
    icon: "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400",
  },
  red: {
    value: "text-red-600 dark:text-red-400",
    icon: "bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400",
  },
  slate: {
    value: "text-slate-800 dark:text-slate-100",
    icon: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
};

export function StatCard({ label, value, sub, icon: Icon, tone = "green" }) {
  const t = TONES[tone] || TONES.green;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
            {label}
          </p>
          <h3 className={`mt-2 truncate text-xl font-bold ${t.value}`}>{value}</h3>
        </div>

        {Icon ? (
          <div className={`shrink-0 rounded-xl p-3 ${t.icon}`}>
            <Icon size={22} />
          </div>
        ) : null}
      </div>

      {sub ? <p className="mt-2 text-xs text-gray-400">{sub}</p> : null}
    </div>
  );
}

export function SortTh({ field, label, align = "left", sortField, sortOrder, onSort }) {
  return (
    <th
      onClick={() => onSort(field)}
      className={`cursor-pointer select-none whitespace-nowrap px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      <div className={`flex items-center gap-2 ${align === "right" ? "justify-end" : ""}`}>
        {label}

        {sortField === field ? (
          sortOrder === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />
        ) : (
          <ArrowUpDown size={14} className="opacity-40" />
        )}
      </div>
    </th>
  );
}

// --------------------------------------------------
// GENERIC EXPORT  (excel | pdf | print)
// --------------------------------------------------

export function runExport({
  type,
  title,
  meta = [],
  head,
  rows,
  moneyCols = [],
  colWidths = [],
  sheetName = "Report",
  fileName,
}) {
  // ---------- EXCEL ----------
  if (type === "excel") {
    const aoa = [[title], ...meta.map((m) => [m]), [], head, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    ws["!cols"] = head.map((_, i) => ({ wch: colWidths[i] || 16 }));
    ws["!merges"] = [0, ...meta.map((_, i) => i + 1)].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: head.length - 1 },
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    XLSX.writeFile(wb, `${fileName}.xlsx`);
    return;
  }

  // ---------- PDF ----------
  if (type === "pdf") {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3" });

    doc.setTextColor(22, 101, 52);
    doc.setFontSize(17);
    doc.text(title, 14, 15);

    doc.setTextColor(80, 80, 80);
    doc.setFontSize(9);
    meta.forEach((line, i) => doc.text(line, 14, 22 + i * 6));

    autoTable(doc, {
      startY: 22 + meta.length * 6 + 2,
      head: [head],
      body: rows.map((row) =>
        row.map((value, index) =>
          moneyCols.includes(index)
            ? `Rs. ${formatNumber(value, 2)}`
            : String(value ?? "-")
        )
      ),
      theme: "grid",
      styles: { fontSize: 6.5, cellPadding: 1.8, overflow: "linebreak", valign: "middle" },
      headStyles: { fillColor: [22, 101, 52], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [245, 250, 246] },
      margin: { left: 10, right: 10, bottom: 15 },
      didDrawPage: () => {
        const width = doc.internal.pageSize.getWidth();
        const height = doc.internal.pageSize.getHeight();

        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(`Page ${doc.internal.getNumberOfPages()}`, width - 14, height - 7, {
          align: "right",
        });
      },
    });

    doc.save(`${fileName}.pdf`);
    return;
  }

  // ---------- PRINT ----------
  const body = rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (value, i) =>
              `<td>${esc(moneyCols.includes(i) ? formatNumber(value, 2) : value)}</td>`
          )
          .join("")}</tr>`
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8" />
    <title>${esc(title)}</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 20px; color: #222; }
      h2 { color: #166534; margin-bottom: 5px; }
      p { font-size: 12px; margin: 3px 0; }
      table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 9px; }
      th { background: #166534; color: white; padding: 7px; border: 1px solid #ddd; text-align: left; }
      td { padding: 6px; border: 1px solid #ddd; word-break: break-word; }
      tr { page-break-inside: avoid; }
      thead { display: table-header-group; }
      @media print { body { padding: 5px; } }
    </style></head><body>
      <h2>${esc(title)}</h2>
      ${meta.map((m) => `<p>${esc(m)}</p>`).join("")}
      <table>
        <thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </body></html>`;

  const win = window.open("", "_blank");

  if (!win) {
    toast.error("Please allow pop-ups to print the report");
    return;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();

  setTimeout(() => win.print(), 400);
}