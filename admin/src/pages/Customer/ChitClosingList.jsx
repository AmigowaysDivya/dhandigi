import { useEffect, useState, useRef, useCallback } from "react";
import {
  ArrowLeft, Search, Download, ChevronDown, FileText, Sheet, Printer,
  Loader2, X, RefreshCw, Wallet, Users, Eye, CheckCircle2, Clock, XCircle,
  ClipboardList, Gift, TrendingUp,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH, StatCard, SortTh, nextSort, badge, cap,
  postReportApi, runExport, rangeLabel, fileStamp, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import { METAL_OPTIONS, useSchemeOptions } from "./ChitReportShared";

import { ColumnSelector, useColumnPrefs, buildExport } from "./ReportColumnSelector";

// --------------------------------------------------
// ROUTES  (make sure this matches your router)
// --------------------------------------------------

export const CHIT_CLOSING_DETAIL_PATH = (id) => `/chit-closing-report/${id}`;

const REPORT_KEY = "chit-closing-report";

// --------------------------------------------------
// CONSTANTS & HELPERS
// --------------------------------------------------

const CLOSING_EMPTY_SUMMARY = {
  totalRequests: 0,
  totalCustomers: 0,
  pendingRequests: 0,
  approvedRequests: 0,
  rejectedRequests: 0,
  otherRequests: 0,
  paidAmount: 0,
  closingAmount: 0,
  difference: 0,
  benefitApplied: 0,
  benefitWeight: 0,
};

// Backend stores status as a number: 0 = Pending, 1 = Approved, 2 = Rejected
const STATUS_OPTIONS = [
  { label: "Pending", value: "0" },
  { label: "Approved", value: "1" },
  { label: "Rejected", value: "2" },
];

const BENEFIT_OPTIONS = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];

// "created" comes from the API as text "YYYY-MM-DD HH:MM:SS"
const fmtStamp = (value) => {
  if (!value) return "—";
  const out = fmtDateTime(String(value).replace(" ", "T"));
  return out === "—" ? String(value) : out;
};

const diffClass = (value) => {
  const n = Number(value) || 0;
  if (n > 0) return "text-emerald-600 dark:text-emerald-400";
  if (n < 0) return "text-red-600 dark:text-red-400";
  return "text-slate-600 dark:text-slate-300";
};

// --------------------------------------------------
// COLUMN DEFINITIONS (add / remove columns here, no API change needed)
// --------------------------------------------------

const COLUMNS = [
  {
    id: "sno",
    label: "S.No",
    render: (r, x) => (x.page - 1) * x.limit + x.index + 1,
    export: [{ label: "S.No", width: 7, value: (r, i) => i + 1 }],
  },
  {
    id: "refNo",
    label: "Ref No",
    sortField: "refNo",
    render: (r) => (
      <>
        <Link
          to={CHIT_CLOSING_DETAIL_PATH(r.id)}
          className="font-semibold text-green-800 hover:underline dark:text-emerald-400"
        >
          {r.refNo || `#${r.id}`}
        </Link>
        <p className="mt-1 text-xs text-slate-400">Order #{r.orderId ?? "—"}</p>
      </>
    ),
    export: [{ label: "Ref No", width: 18, value: (r) => r.refNo || "-" }],
  },
  {
    id: "customer",
    label: "Customer",
    sortField: "customerName",
    render: (r) => (
      <div className="min-w-[170px]">
        <p className="font-semibold text-slate-800 dark:text-slate-100">{r.fullName || "—"}</p>
        {r.userId ? (
          <p className="mt-1 text-xs">
            <Link
              to={CUSTOMER_VIEW_PATH(r.userId)}
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              {r.customerId || "View Customer"}
            </Link>
          </p>
        ) : null}
        <p className="text-xs text-slate-400">{fmtPhone(r)}</p>
      </div>
    ),
    export: [
      { label: "Customer ID", width: 16, value: (r) => r.customerId || "-" },
      { label: "Customer Name", width: 24, value: (r) => r.fullName || "-" },
      { label: "Mobile Number", width: 17, value: (r) => fmtPhone(r, "-") },
    ],
  },
  {
    id: "passbook",
    label: "Passbook & Scheme",
    sortField: "passbookNumber",
    render: (r) => (
      <>
        <p className="font-medium text-slate-800 dark:text-slate-100">{r.passbookNumber || "—"}</p>
        <p className="mt-1 text-xs text-slate-400">{r.schemeName || "—"}</p>
        <p className="text-xs text-slate-400">
          {cap(r.metalType) || "—"}
          {r.purity ? ` · ${r.purity}` : ""}
        </p>
      </>
    ),
    export: [
      { label: "Passbook No", width: 18, value: (r) => r.passbookNumber || "-" },
      { label: "Scheme", width: 22, value: (r) => r.schemeName || "-" },
      { label: "Metal", width: 12, value: (r) => cap(r.metalType) || "-" },
      { label: "Purity", width: 12, value: (r) => r.purity || "-" },
    ],
  },
  {
    id: "paidAmount",
    label: "Paid",
    sortField: "paidAmount",
    align: "right",
    render: (r) => formatCurrency(r.paidAmount),
    export: [{ label: "Paid Amount", width: 16, money: true, value: (r) => Number(r.paidAmount) || 0 }],
  },
  {
    id: "closingAmount",
    label: "Closing",
    sortField: "closingAmount",
    align: "right",
    render: (r) => (
      <span className="font-bold text-green-800 dark:text-emerald-400">
        {formatCurrency(r.closingAmount)}
      </span>
    ),
    export: [{ label: "Closing Amount", width: 16, money: true, value: (r) => Number(r.closingAmount) || 0 }],
  },
  {
    id: "difference",
    label: "Difference",
    sortField: "difference",
    align: "right",
    render: (r) => (
      <span className={`font-semibold ${diffClass(r.difference)}`}>
        {formatCurrency(r.difference)}
      </span>
    ),
    export: [{ label: "Difference", width: 16, money: true, value: (r) => Number(r.difference) || 0 }],
  },
  {
    id: "benefits",
    label: "Benefits",
    render: (r) =>
      r.applyBenefits ? (
        <>
          <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            Applied
          </span>
          <p className="mt-1 text-xs text-slate-400">{formatNumber(r.benefitWeight, 3)} g</p>
        </>
      ) : (
        <span className="text-xs text-slate-400">No</span>
      ),
    export: [
      { label: "Renewals", width: 10, value: (r) => r.renewalCount || 0 },
      { label: "Apply Benefits", width: 14, value: (r) => (r.applyBenefits ? "Yes" : "No") },
      { label: "Benefit Weight (g)", width: 18, value: (r) => Number(r.benefitWeight) || 0 },
      {
        label: "Wastage Discount",
        width: 16,
        money: true,
        value: (r) => Number(r.benefitWastageDiscount) || 0,
      },
    ],
  },
  {
    id: "bill",
    label: "Bill",
    render: (r) =>
      r.billNo ? (
        <>
          <p className="font-medium">{r.billNo}</p>
          <p className="mt-1 text-xs text-slate-400">
            {[r.billBranch, r.billDate].filter(Boolean).join(" · ")}
          </p>
        </>
      ) : (
        <span className="text-xs text-slate-400">—</span>
      ),
    export: [
      { label: "Bill No", width: 16, value: (r) => r.billNo || "-" },
      { label: "Bill Date", width: 14, value: (r) => r.billDate || "-" },
      { label: "Bill Branch", width: 18, value: (r) => r.billBranch || "-" },
    ],
  },
  {
    id: "status",
    label: "Status",
    sortField: "status",
    render: (r) => (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${badge(
          r.statusLabel
        )}`}
      >
        {r.statusLabel || "Unknown"}
      </span>
    ),
    export: [{ label: "Status", width: 14, value: (r) => r.statusLabel || "-" }],
  },
  {
    id: "created",
    label: "Requested On",
    sortField: "created",
    render: (r) => <p className="whitespace-nowrap font-medium">{fmtStamp(r.created)}</p>,
    export: [{ label: "Created", width: 22, value: (r) => r.created || "-" }],
  },
  {
    id: "view",
    label: "View",
    render: (r, x) => (
      <button
        type="button"
        onClick={() => x.openRequest(r.id)}
        title="View closing request"
        className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
      >
        <Eye size={17} />
      </button>
    ),
    export: [],
  },
];

export default function ChitClosingReport() {
  const navigate = useNavigate();
  const schemeOptions = useSchemeOptions(navigate);

  // Column preferences
  const { prefs, visibleColumns, saveColumns, resetColumns, saving, canSaveAll } =
    useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(CLOSING_EMPTY_SUMMARY);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Filters
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedSchemes, setSelectedSchemes] = useState([]);
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]); // empty = all
  const [selectedBenefits, setSelectedBenefits] = useState([]); // empty = all

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

  // Close export dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const getFilterPayload = useCallback(
    () => ({
      search,
      customerIds: selectedCustomerIds,
      scheme_ids: selectedSchemes,
      metal_type: selectedMetals.join(","),
      status: selectedStatuses,
      apply_benefits: selectedBenefits,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [
      search, selectedCustomerIds, selectedSchemes, selectedMetals,
      selectedStatuses, selectedBenefits, dateRange, sortField, sortOrder,
    ]
  );

  const fetchReport = useCallback(async () => {
    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "chit-closing/list",
        { page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;
      if (!response.success) throw new Error(response.message || "Failed to load report");

      setRows(response.data || []);
      setTotalCount(Number(response.totalCount) || 0);
      setTotalPages(Math.max(1, Number(response.totalPages) || 1));
      setSummary({ ...CLOSING_EMPTY_SUMMARY, ...(response.summary || {}) });
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Chit Closing Report:", error);
        toast.error(error.message || "Unable to load chit closing report");
        setRows([]);
      }
    } finally {
      if (currentRequest === requestIdRef.current) setLoading(false);
    }
  }, [page, limit, navigate, getFilterPayload]);

  useEffect(() => {
    fetchReport();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchReport]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [
    search, dateRange, selectedCustomerIds, selectedSchemes, selectedMetals,
    selectedStatuses, selectedBenefits, limit, sortField, sortOrder,
  ]);

  const handleSort = (field) => {
    const [f, o] = nextSort(sortField, sortOrder, field);
    setSortField(f);
    setSortOrder(o);
  };

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedCustomerIds([]);
    setSelectedSchemes([]);
    setSelectedMetals([]);
    setSelectedStatuses([]);
    setSelectedBenefits([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search || dateRange.from || dateRange.to || selectedCustomerIds.length ||
    selectedSchemes.length || selectedMetals.length ||
    selectedStatuses.length || selectedBenefits.length;

  // --------------------------------------------------
  // EXPORT (uses the visible columns, in the saved order)
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "chit-closing/list",
        { all: true, ...getFilterPayload() },
        navigate
      );

      if (!response) return;
      if (!response.success) throw new Error(response.message || "Export failed");

      const list = response.data || [];

      if (!list.length) {
        toast.info("No records available for export");
        return;
      }

      const { head, rows: exportRows, moneyCols, colWidths } = buildExport(visibleColumns, list);

      if (!head.length) {
        toast.info("Select at least one exportable column");
        return;
      }

      const s = { ...CLOSING_EMPTY_SUMMARY, ...(response.summary || {}) };

      runExport({
        type,
        title: "CHIT CLOSING REQUEST REPORT",
        meta: [
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total Requests: ${s.totalRequests}   |   Customers: ${s.totalCustomers}   |   Pending: ${s.pendingRequests}   |   Approved: ${s.approvedRequests}   |   Rejected: ${s.rejectedRequests}`,
          `Paid: Rs. ${formatNumber(s.paidAmount, 2)}   |   Closing: Rs. ${formatNumber(s.closingAmount, 2)}   |   Difference: Rs. ${formatNumber(s.difference, 2)}`,
          `Benefits Applied: ${s.benefitApplied}   |   Benefit Weight: ${formatNumber(s.benefitWeight, 3)} g`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "Chit Closing",
        fileName: `Chit_Closing_Report_${fileStamp(dateRange)}`,
      });

      if (type !== "print") toast.success(`${list.length} records exported successfully`);
    } catch (error) {
      console.error("Chit closing export error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  const openRequest = (id) => navigate(CHIT_CLOSING_DETAIL_PATH(id));

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">
        {/* HEADER */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
              Chit Closing Report
            </h2>
            <p className="mt-1 text-sm text-gray-400 dark:text-slate-400">
              Closing requests overview · click a reference number to see full details
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <ArrowLeft size={16} />
            Back
          </button>
        </div>

        {/* DASHBOARD */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Requests"
            value={Number(summary.totalRequests).toLocaleString("en-IN")}
            sub="Based on selected filters"
            icon={ClipboardList}
            tone="green"
          />
          <StatCard
            label="Total Customers"
            value={Number(summary.totalCustomers).toLocaleString("en-IN")}
            sub="Customers with closing requests"
            icon={Users}
            tone="green"
          />
          <StatCard
            label="Total Paid Amount"
            value={formatCurrency(summary.paidAmount)}
            sub="Amount paid into the chits"
            icon={Wallet}
            tone="green"
          />
          <StatCard
            label="Total Closing Amount"
            value={formatCurrency(summary.closingAmount)}
            sub={`Difference ${formatCurrency(summary.difference)}`}
            icon={TrendingUp}
            tone="amber"
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Pending"
            value={Number(summary.pendingRequests).toLocaleString("en-IN")}
            sub="Waiting for approval"
            icon={Clock}
            tone="amber"
          />
          <StatCard
            label="Approved"
            value={Number(summary.approvedRequests).toLocaleString("en-IN")}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label="Rejected"
            value={Number(summary.rejectedRequests).toLocaleString("en-IN")}
            sub={
              Number(summary.otherRequests)
                ? `${Number(summary.otherRequests).toLocaleString("en-IN")} with other status`
                : ""
            }
            icon={XCircle}
            tone="red"
          />
          <StatCard
            label="Benefits Applied"
            value={Number(summary.benefitApplied).toLocaleString("en-IN")}
            sub={`${formatNumber(summary.benefitWeight, 3)} g benefit weight`}
            icon={Gift}
            tone="slate"
          />
        </div>

        {/* FILTER PANEL */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">
          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Report Filters
              </h3>
              <p className="mt-1 text-xs text-gray-400">
                Filters apply to the dashboard, the request list and exports. Date range filters by request date.
              </p>
            </div>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1.5 text-sm font-semibold text-red-600 hover:text-red-700 dark:text-red-400"
              >
                <X size={15} />
                Clear Filters
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <div className="xl:col-span-2">
              <label className={labelClass}>Search</label>
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Customer name, ID, mobile, passbook no, ref no, bill no..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Request Date Range</label>
              <div className="h-10 w-full [&>div]:w-full [&_button]:w-full">
                <AdvancedDateRangePicker
                  defaultFrom={dateRange.from}
                  defaultTo={dateRange.to}
                  onApply={({ from, to }) => setDateRange({ from, to })}
                />
              </div>
            </div>

            <div>
              <MultiSelectDropdown
                label="Customers"
                placeholder="Choose customers"
                apiUrl="customer/dropdown-list"
                value={selectedCustomerIds}
                onChange={setSelectedCustomerIds}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Scheme"
                placeholder="Choose schemes"
                options={schemeOptions}
                value={selectedSchemes}
                onChange={setSelectedSchemes}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Metal Type"
                placeholder="Choose metals"
                options={METAL_OPTIONS}
                value={selectedMetals}
                onChange={setSelectedMetals}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Status"
                placeholder="All statuses"
                options={STATUS_OPTIONS}
                value={selectedStatuses}
                onChange={setSelectedStatuses}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Apply Benefits"
                placeholder="Yes / No"
                options={BENEFIT_OPTIONS}
                value={selectedBenefits}
                onChange={setSelectedBenefits}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching requests
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ColumnSelector
                title="Chit Closing Report"
                columns={COLUMNS}
                prefs={prefs}
                onSave={saveColumns}
                onReset={resetColumns}
                saving={saving}
                canSaveAll={canSaveAll}
              />

              <button
                type="button"
                onClick={fetchReport}
                disabled={loading}
                className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                Refresh
              </button>

              <div className="relative" ref={exportRef}>
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={() => setExportDropdownOpen((p) => !p)}
                  className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {exporting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Download size={16} />
                  )}
                  {exporting ? "Exporting..." : "Export"}
                  <ChevronDown size={14} />
                </button>

                {exportDropdownOpen && (
                  <div className="absolute right-0 z-40 mt-2 w-48 rounded-xl border border-slate-200 bg-white py-2 shadow-xl dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <button type="button" onClick={() => handleExport("pdf")} className={exportItem}>
                      <FileText size={16} className="text-red-500" />
                      Export PDF
                    </button>
                    <button type="button" onClick={() => handleExport("excel")} className={exportItem}>
                      <Sheet size={16} className="text-emerald-600" />
                      Export Excel
                    </button>
                    <button type="button" onClick={() => handleExport("print")} className={exportItem}>
                      <Printer size={16} className="text-blue-500" />
                      Print Report
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* REQUESTS TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                All Closing Requests
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                One row per closing request, newest first by default.
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} requests displayed
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
                <tr>
                  {visibleColumns.map((col) =>
                    col.sortField ? (
                      <SortTh
                        key={col.id}
                        field={col.sortField}
                        label={col.label}
                        align={col.align}
                        sortField={sortField}
                        sortOrder={sortOrder}
                        onSort={handleSort}
                      />
                    ) : (
                      <th
                        key={col.id}
                        className={`${thClass} ${col.align === "right" ? "!text-right" : ""}`}
                      >
                        {col.label}
                      </th>
                    )
                  )}
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Loader2 size={26} className="animate-spin text-green-700" />
                        <span className="text-sm">Loading report...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <ClipboardList size={32} />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No closing requests found
                        </p>
                        <p className="text-xs">Try changing your report filters.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((r, index) => (
                    <tr
                      key={r.id}
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(r, { page, limit, index, openRequest })}
                        </td>
                      ))}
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
          <p>Chit Closing Report</p>
          <p>Chit · Closing · Benefits</p>
        </div>
      </div>
    </div>
  );
}