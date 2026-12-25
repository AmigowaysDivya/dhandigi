import { useEffect, useState, useRef, useCallback } from "react";
import {
  ArrowLeft, Search, Download, ChevronDown, FileText, Sheet, Printer,
  Loader2, X, RefreshCw, Coins, Wallet, Users, Eye,
  CheckCircle2, Clock, XCircle, CalendarRange,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  EMPTY_SUMMARY, StatCard, SortTh, nextSort,
  postReportApi, runExport, rangeLabel, fileStamp, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import { ColumnSelector, useColumnPrefs, buildExport } from "./ReportColumnSelector";

const SIP_CUSTOMER_REPORT_PATH = (userId) => `/sip-order-report/customer/${userId}`;

const REPORT_KEY = "sip-customer-report";

// --------------------------------------------------
// COLUMN DEFINITIONS (add / remove columns here, no API change needed)
// --------------------------------------------------

const COLUMNS = [
  {
    id: "sno",
    label: "S.No",
    render: (c, x) => (x.page - 1) * x.limit + x.index + 1,
    export: [{ label: "S.No", width: 7, value: (c, i) => i + 1 }],
  },
  {
    id: "customer",
    label: "Customer",
    sortField: "customerName",
    render: (c) => (
      <div className="min-w-[180px]">
        <p className="font-semibold text-slate-800 dark:text-slate-100">{c.fullName || "—"}</p>
        <p className="mt-1 text-xs">
          <Link
            to={SIP_CUSTOMER_REPORT_PATH(c.userId)}
            className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            {c.customerId || "View Customer"}
          </Link>
        </p>
        <p className="text-xs text-slate-400">{fmtPhone(c)}</p>
      </div>
    ),
    export: [
      { label: "Customer ID", width: 16, value: (c) => c.customerId || "-" },
      { label: "Customer Name", width: 24, value: (c) => c.fullName || "-" },
      { label: "Mobile Number", width: 17, value: (c) => fmtPhone(c, "-") },
      { label: "Email", width: 28, value: (c) => c.email || "-" },
    ],
  },
  {
    id: "totalOrders",
    label: "Installments",
    sortField: "totalOrders",
    render: (c) => <span className="font-semibold">{c.totalOrders}</span>,
    export: [{ label: "Total Installments", width: 17, value: (c) => c.totalOrders }],
  },
  {
    id: "status",
    label: "Paid / Pending / Failed",
    render: (c) => (
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          {c.paidOrders} paid
        </span>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {c.pendingOrders} pending
        </span>
        <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400">
          {c.failedOrders} failed
        </span>
      </div>
    ),
    export: [
      { label: "Paid Installments", width: 17, value: (c) => c.paidOrders },
      { label: "Pending Installments", width: 20, value: (c) => c.pendingOrders },
      { label: "Failed / Cancelled", width: 17, value: (c) => c.failedOrders },
    ],
  },
  {
    id: "goldGrams",
    label: "Gold Accumulated",
    sortField: "goldGrams",
    render: (c) => `${formatNumber(c.goldGrams, 4)} g`,
    export: [{ label: "Gold Accumulated (g)", width: 20, value: (c) => Number(c.goldGrams) || 0 }],
  },
  {
    id: "silverGrams",
    label: "Silver Accumulated",
    sortField: "silverGrams",
    render: (c) => `${formatNumber(c.silverGrams, 4)} g`,
    export: [{ label: "Silver Accumulated (g)", width: 21, value: (c) => Number(c.silverGrams) || 0 }],
  },
  {
    id: "paidAmount",
    label: "Total Invested",
    sortField: "paidAmount",
    align: "right",
    render: (c) => (
      <>
        <p className="font-bold text-green-800 dark:text-green-400">
          {formatCurrency(c.paidAmount)}
        </p>
        <p className="mt-1 text-xs text-slate-400">GST: {formatCurrency(c.paidGst)}</p>
      </>
    ),
    export: [
      { label: "Invested Base Amount", width: 20, money: true, value: (c) => Number(c.paidBase) || 0 },
      { label: "Invested GST", width: 14, money: true, value: (c) => Number(c.paidGst) || 0 },
      { label: "Total Invested Amount", width: 20, money: true, value: (c) => Number(c.paidAmount) || 0 },
    ],
  },
  {
    id: "firstOrderAt",
    label: "First Installment",
    sortField: "firstOrderAt",
    render: (c) => <p className="whitespace-nowrap font-medium">{fmtDateTime(c.firstOrderAt)}</p>,
    export: [{ label: "First Installment", width: 24, value: (c) => c.firstOrderAt || "-" }],
  },
  {
    id: "lastOrderAt",
    label: "Last Installment",
    sortField: "lastOrderAt",
    render: (c) => <p className="whitespace-nowrap font-medium">{fmtDateTime(c.lastOrderAt)}</p>,
    export: [{ label: "Last Installment", width: 24, value: (c) => c.lastOrderAt || "-" }],
  },
  {
    id: "view",
    label: "View",
    render: (c, x) => (
      <button
        type="button"
        onClick={() => x.openCustomer(c.userId)}
        title="View customer installments"
        className="rounded-lg p-2 text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/30"
      >
        <Eye size={17} />
      </button>
    ),
    export: [],
  },
];

export default function SipGoldOrderReport() {
  const navigate = useNavigate();

  // Column preferences
  const { prefs, visibleColumns, saveColumns, resetColumns, saving, canSaveAll } =
    useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pendingBankCount, setPendingBankCount] = useState(0);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Filters
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [phoneInput, setPhoneInput] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedPayments, setSelectedPayments] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

  // Phone debounce
  useEffect(() => {
    const timer = setTimeout(() => setCustomerPhone(phoneInput.trim()), 400);
    return () => clearTimeout(timer);
  }, [phoneInput]);

  // Outside click for export dropdown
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
      customerPhone,
      metal_type: selectedMetals.join(","),
      payment_type: selectedPayments.join(","),
      payment_status: selectedStatuses,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [
      search, selectedCustomerIds, customerPhone, selectedMetals,
      selectedPayments, selectedStatuses, dateRange, sortField, sortOrder,
    ]
  );

  const fetchReport = useCallback(async () => {
    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "sip-customer-report",
        { page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;
      if (!response.success) throw new Error(response.message || "Failed to load report");

      setRows(response.data || []);
      setTotalCount(Number(response.totalCount) || 0);
      setTotalPages(Math.max(1, Number(response.totalPages) || 1));
      setPendingBankCount(Number(response.pendingBankCount) || 0);
      setSummary({ ...EMPTY_SUMMARY, ...(response.summary || {}) });
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("SIP Customer Report:", error);
        toast.error(error.message || "Unable to load SIP report");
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

  useEffect(() => {
    setPage(1);
  }, [
    search, dateRange, selectedCustomerIds, customerPhone, selectedMetals,
    selectedPayments, selectedStatuses, limit, sortField, sortOrder,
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
    setPhoneInput("");
    setCustomerPhone("");
    setSelectedMetals([]);
    setSelectedPayments([]);
    setSelectedStatuses([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search || phoneInput || dateRange.from || dateRange.to ||
    selectedCustomerIds.length || selectedMetals.length ||
    selectedPayments.length || selectedStatuses.length;

  // --------------------------------------------------
  // EXPORT (uses the visible columns, in the saved order)
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "sip-customer-report",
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

      const s = response.summary || EMPTY_SUMMARY;

      runExport({
        type,
        title: "SIP (GOLD / SILVER) CUSTOMER REPORT",
        meta: [
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total SIP Customers: ${list.length}   |   Total Installments: ${s.totalOrders}   |   Total Invested: Rs. ${formatNumber(s.paidAmount, 2)}`,
          `Gold Accumulated: ${formatNumber(s.goldGrams, 4)} g   |   Silver Accumulated: ${formatNumber(s.silverGrams, 4)} g`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "SIP Report",
        fileName: `SIP_Customer_Report_${fileStamp(dateRange)}`,
      });

      if (type !== "print") toast.success(`${list.length} customers exported successfully`);
    } catch (error) {
      console.error("Report export error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const openCustomer = (userId) => navigate(SIP_CUSTOMER_REPORT_PATH(userId));

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">
        {/* HEADER */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-green-800 dark:text-green-400 sm:text-3xl">
              SIP (Gold & Silver) Report
            </h2>
            <p className="mt-1 text-sm text-gray-400 dark:text-slate-400">
              Customer-wise installment overview · click customer ID or action button to inspect all installments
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

        {/* DASHBOARD STATS */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="SIP Customers"
            value={Number(summary.totalCustomers).toLocaleString("en-IN")}
            sub="Customers with active/past SIPs"
            icon={Users}
            tone="purple"
          />
          <StatCard
            label="Total Installments"
            value={Number(summary.totalOrders).toLocaleString("en-IN")}
            sub="Based on active filters"
            icon={CalendarRange}
            tone="purple"
          />
          <StatCard
            label="Total Invested Amount"
            value={formatCurrency(summary.paidAmount)}
            sub={`Base ${formatCurrency(summary.paidBase)} + GST ${formatCurrency(summary.paidGst)}`}
            icon={Wallet}
            tone="purple"
          />
          <StatCard
            label="Pending Bank Installments"
            value={pendingBankCount.toLocaleString("en-IN")}
            sub="Manual or Bank transfer approvals pending"
            icon={Clock}
            tone="amber"
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Gold Accumulated"
            value={`${formatNumber(summary.goldGrams, 4)} g`}
            sub={`${formatCurrency(summary.goldAmount)} invested`}
            icon={Coins}
            tone="amber"
          />
          <StatCard
            label="Silver Accumulated"
            value={`${formatNumber(summary.silverGrams, 4)} g`}
            sub={`${formatCurrency(summary.silverAmount)} invested`}
            icon={Coins}
            tone="slate"
          />
          <StatCard
            label="Paid Installments"
            value={Number(summary.paidOrders).toLocaleString("en-IN")}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label="Pending / Failed"
            value={`${Number(summary.pendingOrders).toLocaleString("en-IN")} / ${Number(
              summary.failedOrders
            ).toLocaleString("en-IN")}`}
            sub="Pending / Failed or skipped"
            icon={XCircle}
            tone="red"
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
                Filters apply directly across metrics, installment counts, and exports.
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
                  placeholder="Customer name, ID, phone, installment order no, txn ID..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Customer Mobile</label>
              <input
                type="text"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Enter mobile number"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Date Range</label>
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
                label="Metal Type"
                placeholder="Choose metals"
                options={[
                  { label: "Gold", value: "gold" },
                  { label: "Silver", value: "silver" },
                ]}
                value={selectedMetals}
                onChange={setSelectedMetals}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Payment Type"
                placeholder="Choose payments"
                options={[
                  { label: "Online / UPI / Auto-Debit", value: "online" },
                  { label: "Bank Transfer", value: "bank_transfer" },
                  { label: "Manual", value: "manual" },
                  { label: "Cash", value: "cash" },
                ]}
                value={selectedPayments}
                onChange={setSelectedPayments}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Payment Status"
                placeholder="All statuses"
                options={[
                  { label: "Pending", value: "pending" },
                  { label: "Approved", value: "approved" },
                  { label: "Paid", value: "paid" },
                  { label: "Success", value: "success" },
                  { label: "Failed", value: "failed" },
                  { label: "Cancelled", value: "cancelled" },
                  { label: "Rejected", value: "rejected" },
                ]}
                value={selectedStatuses}
                onChange={setSelectedStatuses}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching customers
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ColumnSelector
                title="SIP Report"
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
                  className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60 dark:bg-green-600 dark:hover:bg-green-500"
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

        {/* CUSTOMERS TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Customer-wise SIP Investments
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                One row per customer. Click the customer ID to see their complete installment history.
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} customers displayed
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
                        <Loader2 size={26} className="animate-spin text-indigo-700" />
                        <span className="text-sm">Loading SIP report...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Users size={32} />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No SIP customers found
                        </p>
                        <p className="text-xs">Try adjusting your filters or date range.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((c, index) => (
                    <tr
                      key={c.userId}
                      className="border-t border-slate-100 transition hover:bg-indigo-50/40 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(c, { page, limit, index, openCustomer })}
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
          <p>SIP Report</p>
          <p>Recurring Gold & Silver Installments</p>
        </div>
      </div>
    </div>
  );
}