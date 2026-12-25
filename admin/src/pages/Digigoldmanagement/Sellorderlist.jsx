import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";


import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  X,
  AlertCircle,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { usePermissions } from "../../utils/usePermissions";   // ← ADD
import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

/* ── helpers ─────────────────────────────────────────────────── */
const toYMD = (d) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`
    : undefined;

const fmtDate = (d) =>
  formatSystemDate(d, "—");

const fmtAmt = (v) =>
  v != null
    ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "—";

const pdfMoney = (v) =>
  `Rs. ${(Number(v) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]
  );

const STATUS_BADGE = {
  success:  "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  paid:     "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  approved: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  pending:  "bg-amber-50  text-amber-700  border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  rejected: "bg-red-50    text-red-600    border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
  failed:   "bg-red-50    text-red-600    border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
};

const badge = (s = "") =>
  STATUS_BADGE[s.toLowerCase()] ?? "bg-gray-100 text-gray-600 border border-gray-200 dark:bg-slate-800 dark:text-slate-300";

const EXPORT_HEAD = [
  "S.No",
  "Order No",
  "Order Type",
  "Customer Name",
  "Mobile Number",
  "Metal",
  "Weight (g)",
  "Gold Rate",
  "Total Amount",
  "Payment Type",
  "Status",
  "Date",
];

/* ── Approve Modal ───────────────────────────────────────────── */
function ApproveModal({ order, onClose, onDone }) {
  const [txnId, setTxnId] = useState("");
  const [note,  setNote]  = useState("");
  const [busy,  setBusy]  = useState(false);
  const [error, setError] = useState("");

  const submit = async (action) => {
    const token = localStorage.getItem("token");
    if (!token) { onClose(); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch(GetbaseUrl_Url("admin-approve-sell-order"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ order_id: order.id, transaction_id: txnId, admin_note: note, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Request failed");
      if (json.success) {
        toast.success(json.message || `Order ${action}d successfully.`);
        onDone(action, order.id);
      } else {
        throw new Error(json.message || "Request failed");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#1c1f2b] dark:border dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b border-gray-100 dark:border-slate-700 flex items-start justify-between">
          <div>
            <p className="text-xs text-gray-400 dark:text-slate-400 font-medium uppercase tracking-wide mb-0.5">Sell Order Review</p>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-slate-100">{order.orderNo}</h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
              {fmtAmt(order.totalAmount)} · {order.metalType?.toUpperCase()} · {Number(order.goldGrams).toFixed(4)} g
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 mt-1">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1.5">Transaction / Reference ID</label>
            <input
              value={txnId}
              onChange={(e) => setTxnId(e.target.value)}
              placeholder="e.g. UTR1234567890"
              className="w-full border border-gray-200 dark:border-slate-700 dark:bg-[#151722] dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1.5">Admin Note</label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional audit trail note…"
              className="w-full border border-gray-200 dark:border-slate-700 dark:bg-[#151722] dark:text-slate-100 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>
          {error && (
            <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
              <AlertCircle size={14} /> {error}
            </div>
          )}
        </div>

        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={() => submit("reject")}
            disabled={busy}
            className="flex-1 flex items-center justify-center gap-2 border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 px-4 py-2.5 rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            <XCircle size={15} /> Reject
          </button>
          <button
            onClick={() => submit("approve")}
            disabled={busy}
            className="flex-1 flex items-center justify-center gap-2 bg-green-800 hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            <CheckCircle size={15} /> {busy ? "Processing…" : "Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── View Drawer ─────────────────────────────────────────────── */
function OrderDrawer({ order, onClose }) {
  if (!order) return null;
  const rows = [
    ["Order No",       order.orderNo],
    ["Order Type",     order.orderType || "sell"],
    ["Metal",          order.metalType?.toUpperCase()],
    ["Gold Grams",     `${Number(order.goldGrams).toFixed(4)} g`],
    ["Gold Rate",      fmtAmt(order.goldRate)],
    ["Amount",         fmtAmt(order.amount)],
    ["Total Amount",   fmtAmt(order.totalAmount)],
    ["Payment Type",   (order.paymentType || "—").replace(/_/g, " ")],
    ["Payment Status", order.paymentStatus],
    ["Order Status",   order.orderStatus || "—"],
    ["Txn ID",         order.txnId || "—"],
    ["Admin Note",     order.gatewayResponse || "—"],
    ["Created",        fmtDate(order.createdAt)],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#1c1f2b] w-full max-w-sm h-full shadow-2xl flex flex-col z-10 border-l border-gray-200 dark:border-slate-700">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-slate-700">
          <div>
            <p className="text-xs text-gray-400 dark:text-slate-400 uppercase tracking-wide font-medium">Sell Order Details</p>
            <h3 className="text-base font-semibold text-gray-800 dark:text-slate-100 mt-0.5">{order.orderNo}</h3>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {rows.map(([label, val]) => (
            <div key={label} className="flex justify-between text-sm py-2 border-b border-gray-50 dark:border-slate-800">
              <span className="text-gray-400 dark:text-slate-400 font-medium">{label}</span>
              <span className="text-gray-800 dark:text-slate-200 font-medium text-right max-w-[55%] break-words">{val || "—"}</span>
            </div>
          ))}
          {order.user && (
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-700">
              <p className="text-xs text-gray-400 dark:text-slate-400 uppercase tracking-wide font-medium mb-2">Customer</p>
              <p className="text-sm text-gray-800 dark:text-slate-200 font-medium">{order.user.fullName || "—"}</p>
              <p className="text-sm text-gray-500 dark:text-slate-400">{formatPhoneNumber(order.user)}</p>
              <p className="text-sm text-gray-500 dark:text-slate-400">{order.user.email}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ──────────────────────────────────────────── */
export default function SellOrderList() {
  const navigate = useNavigate();
  const { canView, canEdit, canExcel, canPdf, canPrint, isAdmin } =
    usePermissions("Digigold Management - Sell Order");
      const showView = isAdmin || canView;
  const showEdit = isAdmin || canEdit;
  const showExcel = isAdmin || canExcel;
  const showPdf = isAdmin || canPdf;
  const showPrint = isAdmin || canPrint;
  // Tab State ("all" | "pending")
  const [tab, setTab] = useState("all");

  // Data & Pagination
  const [orders,       setOrders]       = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [page,         setPage]         = useState(1);
  const [limit,        setLimit]        = useState(10);
  const [totalPages,   setTotalPages]   = useState(1);
  const [totalCount,   setTotalCount]   = useState(0);
  const [pendingCount, setPendingCount] = useState(0);

  // Filters
  const [search,              setSearch]              = useState("");
  const [dateRange,           setDateRange]           = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedMetals,      setSelectedMetals]      = useState([]);
  const [selectedPayments,    setSelectedPayments]    = useState([]);

  // Modals & Drawers
  const [approveOrder, setApproveOrder] = useState(null);
  const [viewOrder,    setViewOrder]    = useState(null);

  // Dropdown States
  const [showColumns,        setShowColumns]        = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting,          setExporting]          = useState(false);

  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId     = useRef(0);

  // Column Visibility
  const [visibleColumns, setVisibleColumns] = useState({
    orderNo:  true,
    customer: true,
    metal:    true,
    amount:   true,
    payment:  true,
    status:   true,
    date:     true,
  });

  const columns = [
    { key: "orderNo",  label: "Order No" },
    { key: "customer", label: "Customer" },
    { key: "metal",    label: "Metal & Grams" },
    { key: "amount",   label: "Amount" },
    { key: "payment",  label: "Payment Type" },
    { key: "status",   label: "Status" },
    { key: "date",     label: "Date" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Close dropdowns on click outside
  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportDropdownOpen(false);
      }
      if (columnRef.current && !columnRef.current.contains(e.target)) {
        setShowColumns(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  /* ── Payload Builder ────────────────────────────────────────── */
  const getFilterPayload = useCallback(() => {
    return tab === "pending"
      ? {
          page,
          limit,
          search,
          customerIds:    selectedCustomerIds,
          metal_type:     selectedMetals.join(","),
          payment_type:   selectedPayments.join(","),
          payment_status: "pending",
          date_from:      toYMD(dateRange.from),
          date_to:        toYMD(dateRange.to),
        }
      : {
          page,
          limit,
          search,
          customerIds:    selectedCustomerIds,
          metal_type:     selectedMetals.join(","),
          payment_type:   selectedPayments.join(","),
          payment_status: "approved", // approved only for main tab
          date_from:      toYMD(dateRange.from),
          date_to:        toYMD(dateRange.to),
        };
  }, [tab, page, limit, search, selectedCustomerIds, selectedMetals, selectedPayments, dateRange]);

  /* ── Fetch Orders ───────────────────────────────────────────── */
  const fetchOrders = useCallback(async () => {
     if (!showView) return;          
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Session expired. Please log in again.");
      localStorage.clear();
      navigate("/login");
      return;
    }

    const myId = ++reqId.current;
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("admin-sell-order-list"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify(getFilterPayload()),
      });
      const result = await res.json();
      if (myId !== reqId.current) return;

      if (result.success) {
        setOrders(result.data || []);
        setTotalPages(result.totalPages || 1);
        setTotalCount(result.totalCount || 0);
        setPendingCount(result.pendingCount ?? 0);
      } else {
        toast.error(result.message || "Failed to fetch orders.");
      }
    } catch (err) {
      toast.error(err.message || "Something went wrong.");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [getFilterPayload, navigate,showView]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, dateRange, selectedCustomerIds, selectedMetals, selectedPayments, limit]);

  const isBank = (o) => {
    const pt = (o.paymentType || "").toLowerCase().replace(/[\s-]+/g, "_");
    return ["bank_transfer", "manual", "cash", "upi"].includes(pt);
  };

  const needsApproval = (o) => {
    const status = (o.paymentStatus || "").toLowerCase();
    return isBank(o) && !["success", "paid", "approved", "rejected"].includes(status);
  };

  const handleApprovalDone = (action, orderId) => {
    setApproveOrder(null);
    if (tab === "pending") {
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      setTotalCount((c) => Math.max(0, c - 1));
      setPendingCount((c) => Math.max(0, c - 1));
    } else {
      fetchOrders();
    }
  };

  /* ── Export Helpers ─────────────────────────────────────────── */
  const rangeLabel = () => {
    const f = fmtDate(dateRange.from);
    const t = fmtDate(dateRange.to);
    if (f !== "—" && t !== "—") return `${f} to ${t}`;
    if (f !== "—") return `From ${f}`;
    if (t !== "—") return `Till ${t}`;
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
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("admin-sell-order-list"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ all: true, ...getFilterPayload() }),
      });
      const result = await res.json();
      if (result.success) return result.data || [];
      return orders;
    } catch {
      return orders;
    }
  };

  const baseExportRow = (order, i) => [
    i + 1,
    order.orderNo || "-",
    order.orderType || "sell",
    order.user?.fullName || "-",
    formatPhoneNumber(order.user, "-"),
    order.metalType?.toUpperCase() || "-",
    order.goldGrams ? Number(order.goldGrams).toFixed(4) : "-",
  ];

  const exportExcel = (list) => {
    const title = `Sell Gold Orders (${tab === "pending" ? "Pending Approvals" : "Approved Orders"})`;
    const aoa = [
      [title],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${fmtDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((o, i) => [
        ...baseExportRow(o, i),
        Number(o.goldRate) || 0,
        Number(o.totalAmount) || 0,
        (o.paymentType || "-").replace(/_/g, " "),
        o.paymentStatus || "-",
        fmtDate(o.createdAt),
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6, 18, 12, 20, 16, 10, 12, 14, 16, 16, 14, 14].map((wch) => ({ wch }));
    ws["!merges"] = [0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: EXPORT_HEAD.length - 1 } }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sell Orders");
    XLSX.writeFile(wb, `Sell_Orders_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16);
    doc.text(`Sell Gold Orders (${tab === "pending" ? "Pending" : "Approved"})`, 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated on: ${fmtDate(new Date())}`, 14, 27);

    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((o, i) => [
        ...baseExportRow(o, i),
        pdfMoney(o.goldRate),
        pdfMoney(o.totalAmount),
        (o.paymentType || "-").replace(/_/g, " "),
        o.paymentStatus || "-",
        fmtDate(o.createdAt),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [22, 101, 52] },
      columnStyles: {
        7: { halign: "right" },
        8: { halign: "right" },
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
    doc.save(`Sell_Orders_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list
      .map(
        (o, i) => `<tr>
          ${baseExportRow(o, i)
            .map((v) => `<td>${esc(v)}</td>`)
            .join("")}
          <td class="r">${esc(fmtAmt(o.goldRate))}</td>
          <td class="r">${esc(fmtAmt(o.totalAmount))}</td>
          <td>${esc((o.paymentType || "-").replace(/_/g, " "))}</td>
          <td>${esc(o.paymentStatus || "-")}</td>
          <td>${esc(fmtDate(o.createdAt))}</td>
        </tr>`
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Sell Gold Orders</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111}
        h2{margin:0 0 4px;color:#166534}
        p{margin:2px 0;font-size:12px;color:#444}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:11px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db}
        .r{text-align:right}
        tr{page-break-inside:avoid}
        thead{display:table-header-group}
      </style></head><body>
      <h2>Sell Gold Orders (${tab === "pending" ? "Pending Approvals" : "Approved Orders"})</h2>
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
    const allowed = { excel: showExcel, pdf: showPdf, print: showPrint }[type];   // ← ADD
  if (!allowed) return toast.error("You don't have permission to export.");     // ← ADD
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

  const labelClass =
    "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";
const exportOptions = [
  ["pdf", "PDF", "text-red-500", showPdf],
  ["excel", "Excel", "text-emerald-600", showExcel],
  ["print", "Print", "text-blue-500", showPrint],
].filter((o) => o[3]);

if (!showView) {
  return (
    <div className="p-8 text-center text-slate-500 dark:text-slate-400">
      You don't have permission to view this page.
    </div>
  );
}
  return (
    <div className="min-h-screen text-slate-800 dark:text-slate-100">
      {/* Top Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">Sell Gold Orders</h2>
          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">Manage sell requests, payouts, and audit trails</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200 dark:border-slate-700 mb-5">
        {[
          { key: "all",     label: "Approved Orders" },
          { key: "pending", label: "Pending Approvals", count: pendingCount },
        ].map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition -mb-px flex items-center gap-2 ${
              tab === key
                ? "border-green-800 text-green-800 dark:border-emerald-400 dark:text-emerald-400 font-semibold"
                : "border-transparent text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200"
            }`}
          >
            {label}
            {count > 0 && (
              <span className="bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-xs font-semibold px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* DIRECT INLINE TOOLBAR                                                     */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 gap-3 mb-5 lg:flex lg:flex-wrap lg:items-end">
        {/* 1. Search */}
        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search order, customer…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl pl-9 pr-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
            />
          </div>
        </div>

        {/* 2. Date Range */}
        <div className="w-full lg:w-[220px]">
          <label className={labelClass}>Date Range</label>
          <div className="w-full h-10 [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker
              defaultFrom={dateRange?.from}
              defaultTo={dateRange?.to}
              onApply={({ from, to }) => setDateRange({ from, to })}
            />
          </div>
        </div>

        {/* 3. Customers MultiSelect */}
        <div className="w-full lg:w-[170px]">
          <MultiSelectDropdown
            label="Customers"
            placeholder="Choose customers"
            apiUrl="customer/dropdown-list"
            value={selectedCustomerIds}
            onChange={(ids) => setSelectedCustomerIds(ids)}
          />
        </div>

        {/* 4. Metal MultiSelect */}
        <div className="w-full lg:w-[140px]">
          <MultiSelectDropdown
            label="Metal"
            placeholder="Choose metals"
            options={[
              { label: "Gold", value: "gold" },
              { label: "Silver", value: "silver" },
            ]}
            value={selectedMetals}
            onChange={(metals) => setSelectedMetals(metals)}
          />
        </div>

        {/* 5. Payment MultiSelect */}
        {tab === "all" && (
          <div className="w-full lg:w-[160px]">
            <MultiSelectDropdown
              label="Payment"
              placeholder="Choose payments"
              options={[
                { label: "Bank Transfer", value: "bank_transfer" },
                { label: "UPI", value: "upi" },
                { label: "Manual", value: "manual" },
                { label: "Cash", value: "cash" },
              ]}
              value={selectedPayments}
              onChange={(payments) => setSelectedPayments(payments)}
            />
          </div>
        )}

        {/* 6. Action Buttons Grouped to Right */}
        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          {/* Columns Selector Dropdown */}
          <div ref={columnRef} className="relative min-w-0 flex-1 lg:flex-none">
            <label className={labelClass}>Columns</label>
            <button
              type="button"
              onClick={() => setShowColumns((prev) => !prev)}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition lg:w-auto lg:px-4"
            >
              Columns
            </button>

            {showColumns && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-56 max-h-80 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 rounded-xl shadow-xl p-3 z-50">
                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-1">
                  Toggle Columns
                </div>
                {columns.map((column) => (
                  <label
                    key={column.key}
                    className="flex items-center gap-2 py-1.5 px-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={!!visibleColumns?.[column.key]}
                      onChange={() => handleColumnToggle(column.key)}
                      className="rounded text-green-700 accent-green-700 cursor-pointer"
                    />
                    <span>{column.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Clear Filters Button */}
          <div className="min-w-0 flex-1 lg:flex-none">
            <label className={`${labelClass} invisible`}>Clear</label>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDateRange({ from: null, to: null });
                setSelectedCustomerIds([]);
                setSelectedMetals([]);
                setSelectedPayments([]);
              }}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium transition lg:w-auto lg:px-4"
            >
              Clear
            </button>
          </div>

          {/* Export Dropdown Button */}
    
{exportOptions.length > 0 && (
  <div className="relative min-w-0 flex-1 lg:flex-none" ref={exportRef}>
    <label className={`${labelClass} invisible`}>Export</label>
    <button
      disabled={exporting}
      onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
      className="flex h-10 w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-green-800 px-2 text-sm font-medium text-white transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-sm lg:w-auto lg:gap-2 lg:px-4"
    >
      <Download size={16} />
      {exporting ? "Exporting..." : "Export"}
      <ChevronDown size={14} />
    </button>

    {exportDropdownOpen && (
      <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-xl py-2 z-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
        {exportOptions.map(([type, label, cls]) => (
          <button
            key={type}
            type="button"
            onClick={() => handleExport(type)}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]"
          >
            {type === "pdf" ? <FileText size={16} className={cls} /> : type === "excel" ? <Sheet size={16} className={cls} /> : <Printer size={16} className={cls} />}
            {label}
          </button>
        ))}
      </div>
    )}
  </div>
)}                                                               {/* ← ADD closing */}
        </div>
      </div>
      {/* ========================================================================= */}

      {/* Main Table */}
      <div className="bg-white dark:bg-[#151722] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b] border-b border-gray-200 dark:border-slate-700">
              <tr className="text-xs text-gray-500 dark:text-slate-400 uppercase tracking-wide font-semibold">
                <th className="px-6 py-4 text-left w-10">#</th>
                {visibleColumns.orderNo && <th className="px-6 py-4 text-left">Order</th>}
                {visibleColumns.customer && <th className="px-6 py-4 text-left">Customer</th>}
                {visibleColumns.metal && <th className="px-6 py-4 text-left">Metal & Grams</th>}
                {visibleColumns.amount && <th className="px-6 py-4 text-right">Amount</th>}
                {visibleColumns.payment && <th className="px-6 py-4 text-left">Payment</th>}
                {visibleColumns.status && <th className="px-6 py-4 text-left">Status</th>}
                {visibleColumns.date && <th className="px-6 py-4 text-left">Date</th>}
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-50 dark:divide-slate-800">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    <td colSpan={visibleCount + 2} className="px-6 py-4">
                      <div className="h-4 bg-gray-100 dark:bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={visibleCount + 2} className="text-center py-16">
                    <div className="flex flex-col items-center gap-2 text-gray-400 dark:text-slate-500">
                      {tab === "pending" ? (
                        <>
                          <CheckCircle size={32} className="text-green-500" />
                          <p className="text-sm">No pending sell requests found.</p>
                        </>
                      ) : (
                        <p className="text-sm">No approved orders found matching your filters.</p>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order, i) => (
                  <tr key={order.id} className="hover:bg-gray-50/60 dark:hover:bg-[#1c1f2b] transition">
                    <td className="px-6 py-4 text-gray-400 dark:text-slate-500 text-xs">
                      {(page - 1) * limit + i + 1}
                    </td>

                    {/* Order */}
                    {visibleColumns.orderNo && (
                      <td className="px-6 py-4">
                        <p className="font-semibold text-gray-900 dark:text-slate-100 text-xs">{order.orderNo}</p>
                        <p className="text-gray-400 dark:text-slate-500 text-xs mt-0.5 capitalize">{order.orderType || "sell"}</p>
                      </td>
                    )}

                    {/* Customer */}
                    {visibleColumns.customer && (
                      <td className="px-6 py-4">
                        <p className="text-gray-900 dark:text-slate-100 font-medium text-xs">{order.user?.fullName || "—"}</p>
                        <p className="text-gray-400 dark:text-slate-500 text-xs mt-0.5">{formatPhoneNumber(order.user)}</p>
                      </td>
                    )}

                    {/* Metal */}
                    {visibleColumns.metal && (
                      <td className="px-6 py-4">
                        <p className="text-gray-800 dark:text-slate-200 font-medium text-xs uppercase">{order.metalType || "—"}</p>
                        <p className="text-gray-400 dark:text-slate-500 text-xs mt-0.5">{Number(order.goldGrams).toFixed(4)} g</p>
                      </td>
                    )}

                    {/* Amount */}
                    {visibleColumns.amount && (
                      <td className="px-6 py-4 text-right">
                        <p className="font-semibold text-gray-900 dark:text-slate-100 text-xs">{fmtAmt(order.totalAmount)}</p>
                        <p className="text-gray-400 dark:text-slate-500 text-xs mt-0.5">@ {fmtAmt(order.goldRate)}/g</p>
                      </td>
                    )}

                    {/* Payment */}
                    {visibleColumns.payment && (
                      <td className="px-6 py-4">
                        <span className="text-xs capitalize text-gray-600 dark:text-slate-300 bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 px-2.5 py-1 rounded-md">
                          {(order.paymentType || "—").replace(/_/g, " ")}
                        </span>
                      </td>
                    )}

                    {/* Status */}
                    {visibleColumns.status && (
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${badge(order.paymentStatus)}`}>
                          {order.paymentStatus || "—"}
                        </span>
                      </td>
                    )}

                    {/* Date */}
                    {visibleColumns.date && (
                      <td className="px-6 py-4 text-xs text-gray-500 dark:text-slate-400">{fmtDate(order.createdAt)}</td>
                    )}

                    {/* Actions */}
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setViewOrder(order)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-500 dark:hover:bg-blue-950/40 transition"
                          title="View order details"
                        >
                          <Eye size={15} />
                        </button>
                      {showEdit && needsApproval(order) && (         
                          <button
                            onClick={() => setApproveOrder(order)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 text-xs font-semibold transition border border-amber-200"
                          >
                            <Clock size={12} /> Review
                          </button>
                        )}
                        {["success", "paid", "approved"].includes((order.paymentStatus || "").toLowerCase()) && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-400 text-xs font-medium border border-emerald-200">
                            <CheckCircle size={12} /> Approved
                          </span>
                        )}
                        {(order.paymentStatus || "").toLowerCase() === "rejected" && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-50 text-red-600 dark:bg-red-950/30 dark:border-red-900 dark:text-red-400 text-xs font-medium border border-red-200">
                            <XCircle size={12} /> Rejected
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      {/* Modals & Drawers */}
      {approveOrder && (
        <ApproveModal
          order={approveOrder}
          onClose={() => setApproveOrder(null)}
          onDone={handleApprovalDone}
        />
      )}
      {viewOrder && (
        <OrderDrawer
          order={viewOrder}
          onClose={() => setViewOrder(null)}
        />
      )}
    </div>
  );
}