import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import TableToolbar from "../../components/ui/TableToolbar";
import ReferralViewModal from "./Referralviewmodal";

// ---------- helpers ----------
const toYMD = (d) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    : undefined;

const fmtDate = (d) =>
  formatSystemDate(d, "");

const formatCurrency = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);

// jsPDF's default font has no ₹ glyph, so PDF uses "Rs."
const pdfMoney = (val) =>
  `Rs. ${(Number(val) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

// "Used For" removed from exports
const EXPORT_HEAD = [
  "S.No",
  "Cust ID",
  "Full Name",
  "Mobile Number",
  "Referees Info",
  "Total Amount",
  "Used Amount",
  "Balance Amount",
];

// "Level 1: 2, Level 2: 1, Level 3: 4 ..." (only levels that have referees)
const refereesText = (r) =>
  (r.levels || []).map((l) => `Level ${l.level}: ${l.count}`).join(", ") || "-";

export default function ReferralList() {
  const navigate = useNavigate();
  const [referrals, setReferrals] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);

  // Filters & Search
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // View popup
  const [viewCustomer, setViewCustomer] = useState(null); // { customer, level }

  // Export dropdown
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef(null);
  const reqId = useRef(0);

  // Column Visibility ("usedFor" removed)
  const [visibleColumns, setVisibleColumns] = useState({
    custId: true,
    fullName: true,
    mobile: true,
    refereesInfo: true,
    totalAmount: true,
    usedAmount: true,
    balanceAmount: true,
    created: true,
  });

  const columns = [
    { key: "custId", label: "Cust ID" },
    { key: "fullName", label: "Full Name" },
    { key: "mobile", label: "Mobile Number" },
    { key: "refereesInfo", label: "Referees Info" },
    { key: "totalAmount", label: "Total Amount" },
    { key: "usedAmount", label: "Used Amount" },
    { key: "balanceAmount", label: "Balance Amount" },
    { key: "created", label: "Created At" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  // Close export dropdown when clicking outside
  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // ---------- API ----------
  const postApi = async (path, body) => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Your session has expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return null;
    }
    const res = await fetch(GetbaseUrl_Url(path), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    return res.json();
  };

  const filterBody = () => ({
    search,
    fromDate: toYMD(dateRange.from),
    toDate: toYMD(dateRange.to),
    customerIds: selectedCustomerIds,
    sortField,
    sortOrder,
  });

  const fetchReferrals = async () => {
    const myId = ++reqId.current;
    setLoading(true);
    try {
      const data = await postApi("referral/list", {
        page,
        limit,
        ...filterBody(),
      });
      if (myId !== reqId.current || !data) return; // ignore stale response
      if (data.success) {
        setReferrals(data.data || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalCount(data.pagination?.totalCount ?? data.total ?? 0);
      } else {
        toast.error(data.message || "Failed to load referrals");
      }
    } catch (error) {
      console.error("Referral fetch error:", error);
      toast.error("Failed to load referrals");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  };

  // go back to page 1 whenever a filter changes
  useEffect(() => {
    setPage(1);
  }, [search, dateRange, selectedCustomerIds, limit, sortField, sortOrder]);

  useEffect(() => {
    fetchReferrals();
  }, [
    page,
    limit,
    search,
    dateRange,
    selectedCustomerIds,
    sortField,
    sortOrder,
  ]);

  // ---------- sorting ----------
  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
    } else if (sortOrder === "asc") {
      setSortOrder("desc");
    } else {
      setSortField("");
      setSortOrder("");
    }
  };

  const renderSortTh = (field, label, align = "left") => (
    <th
      onClick={() => handleSort(field)}
      className={`cursor-pointer select-none px-6 py-4 text-${align} text-sm font-semibold text-slate-700 dark:text-slate-200`}
    >
      <div
        className={`flex items-center gap-2 ${align === "right" ? "justify-end" : ""}`}
      >
        {label}
        {sortField === field ? (
          sortOrder === "asc" ? (
            "▲"
          ) : (
            "▼"
          )
        ) : (
          <span className="text-gray-400 dark:text-slate-500">⇅</span>
        )}
      </div>
    </th>
  );

  // ---------- export ----------
  const rangeLabel = () => {
    const f = fmtDate(dateRange.from);
    const t = fmtDate(dateRange.to);
    if (f && t) return `${f} to ${t}`;
    if (f) return `From ${f}`;
    if (t) return `Till ${t}`;
    return "All dates";
  };

  const fileStamp = () => {
    const f = toYMD(dateRange.from);
    const t = toYMD(dateRange.to);
    if (f && t) return `${f}_to_${t}`;
    if (f) return `from_${f}`;
    if (t) return `till_${t}`;
    return toYMD(new Date());
  };

  const fetchAllForExport = async () => {
    const data = await postApi("referral/list", { all: true, ...filterBody() });
    if (!data) return [];
    if (!data.success) {
      toast.error(data.message || "Export failed");
      return [];
    }
    return data.data || [];
  };

  const baseRow = (r, i) => [
    i + 1,
    r.custId || "-",
    r.fullName || "-",
    formatPhoneNumber(r, "-"),
    refereesText(r),
  ];

  const exportExcel = (list) => {
    const title = "Referral Report";
    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${fmtDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((r, i) => [
        ...baseRow(r, i),
        Number(r.totalAmount) || 0,
        Number(r.usedAmount) || 0,
        Number(r.balanceAmount) || 0,
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6, 14, 22, 16, 34, 16, 16, 16].map((wch) => ({ wch }));
    ws["!merges"] = [0, 1, 2].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: EXPORT_HEAD.length - 1 },
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Referrals");
    XLSX.writeFile(wb, `Referral_Report_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });
    doc.setFontSize(16);
    doc.text("Referral Report", 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated on: ${fmtDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((r, i) => [
        ...baseRow(r, i),
        pdfMoney(r.totalAmount),
        pdfMoney(r.usedAmount),
        pdfMoney(r.balanceAmount),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [22, 101, 52] },
      columnStyles: {
        5: { halign: "right" },
        6: { halign: "right" },
        7: { halign: "right" },
      },
    });

    const pages = doc.internal.getNumberOfPages();
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pages}`, w - 14, h - 6, { align: "right" });
    }
    doc.save(`Referral_Report_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list
      .map(
        (r, i) => `<tr>
          ${baseRow(r, i)
            .map((v) => `<td>${esc(v)}</td>`)
            .join("")}
          <td class="r">${esc(formatCurrency(r.totalAmount))}</td>
          <td class="r">${esc(formatCurrency(r.usedAmount))}</td>
          <td class="r">${esc(formatCurrency(r.balanceAmount))}</td>
        </tr>`,
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Referral Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111}
        h2{margin:0 0 4px;color:#166534}
        p{margin:2px 0;font-size:12px;color:#444}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:11px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db}
        .r{text-align:right}.c{text-align:center}
        tr{page-break-inside:avoid}
        thead{display:table-header-group}
      </style></head><body>
      <h2>Referral Report</h2>
      <p>Date Range: ${esc(rangeLabel())}</p>
      <p>Generated on: ${esc(fmtDate(new Date()))}</p>
      <table><thead><tr>${EXPORT_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Please allow pop-ups to print");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);
    try {
      const list = await fetchAllForExport();
      if (!list.length) {
        toast.info("No data to export");
        return;
      }
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else if (type === "print") exportPrint(list);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className=" text-slate-800 dark:text-slate-100">
      {/* Top Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
          Referral List
        </h2>
      </div>

      <div className="flex justify-between items-center gap-4">
        {/* Filter and Search Toolbar */}
        <div className="flex-1">
          <TableToolbar
            search={search}
            setSearch={setSearch}
            filters={[
              {
                key: "customerIds",
                type: "multiselect",
                label: "Customers",
                placeholder: "Choose customers",
                apiUrl: "customer/dropdown-list",
                value: selectedCustomerIds,
                onChange: (ids) => setSelectedCustomerIds(ids),
              },
            ]}
            dateRange={dateRange}
            setDateRange={setDateRange}
            columns={columns}
            visibleColumns={visibleColumns}
            setVisibleColumns={setVisibleColumns}
            onClear={() => {
              setSearch("");
              setDateRange({ from: null, to: null });
              setSelectedCustomerIds([]);
            }}
          />
        </div>

        {/* Export Button */}
        <div className="relative mb-5" ref={exportRef}>
          <button
            disabled={exporting}
            onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
            className="flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2.5 text-white transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-sm text-sm font-medium"
          >
            <Download size={17} />
            {exporting ? "Exporting..." : "Export"}
            <ChevronDown size={15} />
          </button>

          {exportDropdownOpen && (
            <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-lg py-2 z-40 dark:border-slate-700 dark:bg-[#1c1f2b]">
              <button
                type="button"
                onClick={() => handleExport("pdf")}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]"
              >
                <FileText size={16} className="text-red-500" /> PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport("excel")}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]"
              >
                <Sheet size={16} className="text-emerald-600" /> Excel
              </button>
              <button
                type="button"
                onClick={() => handleExport("print")}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]"
              >
                <Printer size={16} className="text-blue-500" /> Print
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                  S.No
                </th>

                {visibleColumns.custId && renderSortTh("custId", "Cust ID")}
                {visibleColumns.fullName &&
                  renderSortTh("fullName", "Full Name")}

                {visibleColumns.mobile && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Mobile Number
                  </th>
                )}

                {visibleColumns.refereesInfo && (
                  <th className="px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Referees Info
                  </th>
                )}

                {visibleColumns.totalAmount &&
                  renderSortTh("totalAmount", "Total Amount", "right")}
                {visibleColumns.usedAmount &&
                  renderSortTh("usedAmount", "Used Amount", "right")}
                {visibleColumns.balanceAmount &&
                  renderSortTh("balanceAmount", "Balance Amount", "right")}
                {visibleColumns.created &&
                  renderSortTh("created", "Created", "right")}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={visibleCount + 1}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Loading...
                  </td>
                </tr>
              ) : referrals.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleCount + 1}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No Referral Data Found
                  </td>
                </tr>
              ) : (
                referrals.map((r, index) => (
                  <tr
                    key={r.id}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                  >
                    <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                      {(page - 1) * limit + index + 1}
                    </td>

                    {visibleColumns.custId && (
                      <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {r.custId || "-"}
                      </td>
                    )}

                    {visibleColumns.fullName && (
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {r.fullName || "-"}
                      </td>
                    )}

                    {visibleColumns.mobile && (
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {formatPhoneNumber(r, "-")}
                      </td>
                    )}

                    {/* Referees Info: Level badge with VIEW EYE ICON */}
                    {visibleColumns.refereesInfo && (
                      <td className="px-6 py-4 text-sm">
                        {(r.levels || []).length === 0 ? (
                          <span className="text-slate-400 dark:text-slate-500">
                            -
                          </span>
                        ) : (
                          <div className="flex max-h-28 flex-col gap-1.5 overflow-y-auto pr-2">
                            {r.levels.map(({ level, count }) => (
                              <button
                                key={level}
                                type="button"
                                onClick={() =>
                                  setViewCustomer({ customer: r, level })
                                }
                                className="inline-flex items-center gap-1.5 w-fit rounded-md px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 transition"
                                title={`View Level ${level} referees`}
                              >
                                <Eye
                                  size={13}
                                  className="text-emerald-600 dark:text-emerald-400"
                                />
                                <span>
                                  Level {level}: {count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    )}

                    {visibleColumns.totalAmount && (
                      <td className="px-6 py-4 text-right text-sm font-medium text-slate-700 dark:text-slate-300">
                        {formatCurrency(r.totalAmount)}
                      </td>
                    )}

                    {visibleColumns.usedAmount && (
                      <td className="px-6 py-4 text-right text-sm text-slate-700 dark:text-slate-300">
                        {formatCurrency(r.usedAmount)}
                      </td>
                    )}

                    {visibleColumns.balanceAmount && (
                      <td className="px-6 py-4 text-right text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(r.balanceAmount)}
                      </td>
                    )}

                    {visibleColumns.created && (
                      <td className="px-6 py-4 text-right text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(r.created)}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      {/* View popup */}
      {viewCustomer && (
        <ReferralViewModal
          customer={viewCustomer.customer}
          initialLevel={viewCustomer.level}
          onClose={() => setViewCustomer(null)}
        />
      )}
    </div>
  );
}
