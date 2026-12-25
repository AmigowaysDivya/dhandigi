import { useEffect, useState, useRef, useCallback } from "react";
import {
  ArrowLeft, Search, Download, ChevronDown, FileText, Sheet, Printer,
  Loader2, X, RefreshCw, Coins, Wallet, CheckCircle2,
  Clock, XCircle, CalendarClock, ExternalLink, CalendarRange,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, useParams, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH, EMPTY_SUMMARY, StatCard, SortTh, nextSort, badge, cap,
  postReportApi, runExport, rangeLabel, fileStamp, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import { ColumnSelector, useColumnPrefs, buildExport } from "./ReportColumnSelector";

const REPORT_KEY = "sip-customer-detail";

// --------------------------------------------------
// COLUMN DEFINITIONS (add / remove columns here, no API change needed)
// --------------------------------------------------

const COLUMNS = [
  {
    id: "sno",
    label: "S.No",
    render: (o, x) => (x.page - 1) * x.limit + x.index + 1,
    export: [{ label: "S.No", width: 7, value: (o, i) => i + 1 }],
  },
  {
    id: "orderNo",
    label: "Order No",
    sortField: "orderNo",
    render: (o) => (
      <span className="font-semibold text-green-800 dark:text-green-400">
        {o.orderNo || "—"}
      </span>
    ),
    export: [{ label: "Installment Order No", width: 20, value: (o) => o.orderNo || "-" }],
  },
  {
    id: "metal",
    label: "Metal & Weight",
    sortField: "goldGrams",
    render: (o) => (
      <>
        <p className="font-medium text-slate-800 dark:text-slate-100">
          {cap(o.metalType) || "—"}
          {o.caratType ? ` · ${o.caratType}` : ""}
        </p>
        <p className="mt-1 text-xs text-slate-400">{formatNumber(o.goldGrams, 4)} g</p>
      </>
    ),
    export: [
      { label: "Metal", width: 12, value: (o) => cap(o.metalType) || "-" },
      { label: "Purity", width: 12, value: (o) => o.caratType || "-" },
      { label: "Weight (g)", width: 15, value: (o) => Number(o.goldGrams) || 0 },
    ],
  },
  {
    id: "rate",
    label: "Rate",
    sortField: "goldRate",
    align: "right",
    render: (o) => formatCurrency(o.goldRate),
    export: [{ label: "Gold Rate", width: 16, money: true, value: (o) => Number(o.goldRate) || 0 }],
  },
  {
    id: "total",
    label: "Total Amount",
    sortField: "totalAmount",
    align: "right",
    render: (o) => (
      <>
        <p className="font-bold text-green-800 dark:text-green-400">
          {formatCurrency(o.totalAmount)}
        </p>
        <p className="mt-1 text-xs text-slate-400">Base: {formatCurrency(o.amount)}</p>
        <p className="text-xs text-slate-400">GST: {formatCurrency(o.gst)}</p>
      </>
    ),
    export: [
      { label: "Base Amount", width: 16, money: true, value: (o) => Number(o.amount) || 0 },
      { label: "GST", width: 14, money: true, value: (o) => Number(o.gst) || 0 },
      { label: "Total Amount", width: 18, money: true, value: (o) => Number(o.totalAmount) || 0 },
    ],
  },
  {
    id: "paymentType",
    label: "Payment Type",
    render: (o) => (
      <span className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {cap(o.paymentType) || "—"}
      </span>
    ),
    export: [{ label: "Payment Type", width: 18, value: (o) => cap(o.paymentType) || "-" }],
  },
  {
    id: "paymentStatus",
    label: "Payment Status",
    render: (o) => (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${badge(
          o.paymentStatus
        )}`}
      >
        {cap(o.paymentStatus) || "Unknown"}
      </span>
    ),
    export: [{ label: "Payment Status", width: 18, value: (o) => cap(o.paymentStatus) || "-" }],
  },
  {
    id: "orderStatus",
    label: "Order Status",
    render: (o) => (
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
        {cap(o.orderStatus) || "—"}
      </span>
    ),
    export: [{ label: "Order Status", width: 18, value: (o) => cap(o.orderStatus) || "-" }],
  },
  {
    id: "gateway",
    label: "Gateway",
    render: (o) => (
      <>
        <p className="text-xs font-medium">{cap(o.gatewayName) || "—"}</p>
        <p className="mt-1 max-w-[160px] break-all font-mono text-[11px] text-slate-400">
          {o.gatewayOrderId || ""}
        </p>
      </>
    ),
    export: [
      { label: "Gateway", width: 16, value: (o) => cap(o.gatewayName) || "-" },
      { label: "Gateway Order ID", width: 24, value: (o) => o.gatewayOrderId || "-" },
    ],
  },
  {
    id: "txnId",
    label: "Transaction ID",
    render: (o) => (
      <span className="block max-w-[180px] break-all font-mono text-xs">{o.txnId || "—"}</span>
    ),
    export: [{ label: "Transaction ID", width: 26, value: (o) => o.txnId || "-" }],
  },
  {
    id: "orderDate",
    label: "Order Date",
    sortField: "createdAt",
    render: (o) => (
      <p className="whitespace-nowrap font-medium">{fmtDateTime(o.orderDate || o.createdAt)}</p>
    ),
    export: [{ label: "Order Date", width: 24, value: (o) => o.orderDate || "-" }],
  },
];

export default function SipGoldCustomerReport() {
  const navigate = useNavigate();
  const { userId } = useParams();

  // Column preferences
  const { prefs, visibleColumns, saveColumns, resetColumns, saving, canSaveAll } =
    useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [customer, setCustomer] = useState(null);
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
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
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedPayments, setSelectedPayments] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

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
      userId: Number(userId),
      search,
      metal_type: selectedMetals.join(","),
      payment_type: selectedPayments.join(","),
      payment_status: selectedStatuses,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [userId, search, selectedMetals, selectedPayments, selectedStatuses, dateRange, sortField, sortOrder]
  );

  const fetchDetail = useCallback(async () => {
    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "sip-customer-detail",
        { page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;
      if (!response.success) throw new Error(response.message || "Failed to load customer");

      setCustomer(response.customer || null);
      setOrders(response.data || []);
      setSummary({ ...EMPTY_SUMMARY, ...(response.summary || {}) });
      setTotalCount(Number(response.totalCount) || 0);
      setTotalPages(Math.max(1, Number(response.totalPages) || 1));
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("SIP Customer Detail:", error);
        toast.error(error.message || "Unable to load customer installments");
        setOrders([]);
      }
    } finally {
      if (currentRequest === requestIdRef.current) setLoading(false);
    }
  }, [page, limit, navigate, getFilterPayload]);

  useEffect(() => {
    fetchDetail();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchDetail]);

  useEffect(() => {
    setPage(1);
  }, [search, dateRange, selectedMetals, selectedPayments, selectedStatuses, limit, sortField, sortOrder]);

  const handleSort = (field) => {
    const [f, o] = nextSort(sortField, sortOrder, field);
    setSortField(f);
    setSortOrder(o);
  };

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedMetals([]);
    setSelectedPayments([]);
    setSelectedStatuses([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search || dateRange.from || dateRange.to || selectedMetals.length ||
    selectedPayments.length || selectedStatuses.length;

  // --------------------------------------------------
  // EXPORT (uses the visible columns, in the saved order)
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "sip-customer-detail",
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

      const c = response.customer || customer || {};
      const s = response.summary || EMPTY_SUMMARY;

      const { head, rows: exportRows, moneyCols, colWidths } = buildExport(visibleColumns, list);

      if (!head.length) {
        toast.info("Select at least one exportable column");
        return;
      }

      runExport({
        type,
        title: "SIP CUSTOMER INSTALLMENT TRANSACTIONS",
        meta: [
          `Customer: ${c.fullName || "-"} (${c.customerId || "-"})   |   Mobile: ${fmtPhone(c, "-")}   |   Email: ${c.email || "-"}`,
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total Installments: ${s.totalOrders}   |   Paid: ${s.paidOrders}   |   Pending: ${s.pendingOrders}   |   Failed: ${s.failedOrders}`,
          `Total Invested: Rs. ${formatNumber(s.paidAmount, 2)}   |   Gold Accumulated: ${formatNumber(s.goldGrams, 4)} g   |   Silver Accumulated: ${formatNumber(s.silverGrams, 4)} g`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "SIP Installments",
        fileName: `SIP_Installments_${c.customerId || userId}_${fileStamp(dateRange)}`,
      });

      if (type !== "print") toast.success(`${list.length} records exported successfully`);
    } catch (error) {
      console.error("Report export error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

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
              {customer?.fullName || "Customer"} · SIP Installments
            </h2>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-400 dark:text-slate-400">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {customer?.customerId || "—"}
              </span>
              {fmtPhone(customer) ? <span>{fmtPhone(customer)}</span> : null}
              {customer?.email ? <span>{customer.email}</span> : null}

              {customer?.id ? (
                <Link
                  to={CUSTOMER_VIEW_PATH(customer.id)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                >
                  Open customer profile <ExternalLink size={13} />
                </Link>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <ArrowLeft size={16} />
            Back to Report
          </button>
        </div>

        {/* STATS TILES */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Installments"
            value={Number(summary.totalOrders).toLocaleString("en-IN")}
            sub="Based on selected filters"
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
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Paid Installments"
            value={Number(summary.paidOrders).toLocaleString("en-IN")}
            sub={`Avg installment ${formatCurrency(summary.averageOrderValue)}`}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label="Pending Installments"
            value={Number(summary.pendingOrders).toLocaleString("en-IN")}
            icon={Clock}
            tone="amber"
          />
          <StatCard
            label="Failed / Skipped"
            value={Number(summary.failedOrders).toLocaleString("en-IN")}
            icon={XCircle}
            tone="red"
          />
          <StatCard
            label="Last Installment"
            value={summary.lastOrderAt ? fmtDateTime(summary.lastOrderAt) : "—"}
            sub={summary.firstOrderAt ? `First: ${fmtDateTime(summary.firstOrderAt)}` : ""}
            icon={CalendarClock}
            tone="slate"
          />
        </div>

        {/* FILTER PANEL */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">
          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Installment Filters
              </h3>
              <p className="mt-1 text-xs text-gray-400">
                Filters apply directly to transactions, totals, and file exports.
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
            <div>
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
                  placeholder="Order no, transaction ID..."
                  className={`${inputClass} pl-9`}
                />
              </div>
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
              {totalCount.toLocaleString("en-IN")} matching installments
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ColumnSelector
                title="SIP Installments"
                columns={COLUMNS}
                prefs={prefs}
                onSave={saveColumns}
                onReset={resetColumns}
                saving={saving}
                canSaveAll={canSaveAll}
              />

              <button
                type="button"
                onClick={fetchDetail}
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

        {/* TRANSACTIONS TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                All SIP Installment Orders
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Every SIP deduction & installment recorded for this customer
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {orders.length} records displayed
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
                        <Loader2 size={26} className="animate-spin text-indigo-600" />
                        <span className="text-sm">Loading installments...</span>
                      </div>
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <CalendarRange size={32} />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No SIP installments found
                        </p>
                        <p className="text-xs">Try changing your filters.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  orders.map((order, index) => (
                    <tr
                      key={order.id}
                      className="border-t border-slate-100 transition hover:bg-indigo-50/40 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(order, { page, limit, index })}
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
          <p>SIP · Customer Installment Transactions</p>
          <p>{customer?.customerId || ""}</p>
        </div>
      </div>
    </div>
  );
}