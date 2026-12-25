
import { useEffect, useState, useRef, useCallback } from "react";
import {
  ArrowLeft, Search, Download, ChevronDown, FileText, Sheet, Printer,
  Loader2, X, RefreshCw, Wallet, Users, AlertTriangle, CalendarClock,
  ClipboardList, BadgeIndianRupee, Hourglass, CalendarCheck, Eye,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH, StatCard, SortTh, nextSort, cap,
  postReportApi, runExport, rangeLabel, fileStamp, fmtDate, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import { METAL_OPTIONS, useSchemeOptions } from "./ChitReportShared";

import {
  ColumnSelector,
  useColumnPrefs,
  buildExport,
} from "./ReportColumnSelector";

// --------------------------------------------------
// ROUTES
// --------------------------------------------------

export const CHIT_PAY_DUE_DETAIL_PATH = (id) => `/chit-pay-due-report/${id}`;

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const REPORT_KEY = "chit_pay_due_list";

const EMPTY_SUMMARY = {
  totalPassbooks: 0,
  totalCustomers: 0,
  overdueCount: 0,
  todayCount: 0,
  upcomingCount: 0,
  dueAmount: 0,
  overdueAmount: 0,
  instalmentsDue: 0,
  maxOverdueDays: 0,
};

const DUE_STATUS_OPTIONS = [
  { label: "Overdue", value: "overdue" },
  { label: "Due Today", value: "today" },
  { label: "Upcoming", value: "upcoming" },
];

const STATUS_TEXT = {
  overdue: "Overdue",
  today: "Due Today",
  upcoming: "Upcoming",
};

const STATUS_BADGE = {
  overdue:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300",
  today:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  upcoming:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
};

// --------------------------------------------------
// DYNAMIC COLUMNS
// --------------------------------------------------

const COLUMNS = [
  // 1. S.No
  {
    id: "sno",
    label: "S.No",
    render: (r, x) => (
      (x.page - 1) * x.limit + x.index + 1
    ),
    export: [
      {
        label: "S.No",
        width: 7,
        value: (r, i) => i + 1,
      },
    ],
  },

  // 2. Customer
  {
    id: "customer",
    label: "Customer",
    sortField: "customerName",
    render: (r, x) => (
      <div className="min-w-[170px]">
        <p className="font-semibold text-slate-800 dark:text-slate-100">
          {r.fullName || "—"}
        </p>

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

        <p className="text-xs text-slate-400">
          {fmtPhone(r)}
        </p>
      </div>
    ),
    export: [
      {
        label: "Customer ID",
        width: 16,
        value: (r) => r.customerId || "-",
      },
      {
        label: "Customer Name",
        width: 24,
        value: (r) => r.fullName || "-",
      },
      {
        label: "Mobile Number",
        width: 17,
        value: (r) => fmtPhone(r, "-"),
      },
    ],
  },

  // 3. Passbook & Scheme
  {
    id: "passbook_scheme",
    label: "Passbook & Scheme",
    sortField: "passbookNumber",
    render: (r) => (
      <>
        <Link
          to={CHIT_PAY_DUE_DETAIL_PATH(r.id)}
          className="font-semibold text-green-800 hover:underline dark:text-emerald-400"
        >
          {r.passbookNumber || `#${r.id}`}
          {r.passbookSeries ? ` (${r.passbookSeries})` : ""}
        </Link>

        <p className="mt-1 text-xs text-slate-400">
          {r.schemeName || "—"}
        </p>

        <p className="text-xs text-slate-400">
          {cap(r.metalType) || "—"}
          {r.purity ? ` · ${r.purity}` : ""}
        </p>
      </>
    ),
    export: [
      {
        label: "Passbook No",
        width: 18,
        value: (r) => r.passbookNumber || "-",
      },
      {
        label: "Scheme",
        width: 22,
        value: (r) => r.schemeName || "-",
      },
      {
        label: "Metal",
        width: 12,
        value: (r) => cap(r.metalType) || "-",
      },
      {
        label: "Purity",
        width: 12,
        value: (r) => r.purity || "-",
      },
      {
        label: "Start Date",
        width: 14,
        value: (r) => r.startDate || "-",
      },
    ],
  },

  // 4. Instalment
  {
    id: "instalment",
    label: "Instalment",
    sortField: "instalmentAmount",
    align: "right",
    render: (r) => (
      <>
        {formatCurrency(r.instalmentAmount)}
        <p className="mt-1 text-xs text-slate-400">
          {r.paymentMethod || ""}
        </p>
      </>
    ),
    export: [
      {
        label: "Instalment Amount",
        width: 16,
        money: true,
        value: (r) => Number(r.instalmentAmount) || 0,
      },
    ],
  },

  // 5. Paid
  {
    id: "paid",
    label: "Paid",
    sortField: "paidCount",
    render: (r) => (
      <>
        <p className="font-semibold">
          {r.paidCount}
          {r.totalInstalments ? ` / ${r.totalInstalments}` : ""}
        </p>

        <p className="mt-1 text-xs text-slate-400">
          {formatCurrency(r.paidAmount)} paid
        </p>
      </>
    ),
    export: [
      {
        label: "Paid Count",
        width: 12,
        value: (r) => r.paidCount || 0,
      },
      {
        label: "Total Instalments",
        width: 14,
        value: (r) => r.totalInstalments || "-",
      },
    ],
  },

  // 6. Last Paid
  {
    id: "last_paid",
    label: "Last Paid",
    sortField: "lastPaidDate",
    render: (r) => (
      <p className="whitespace-nowrap">
        {r.lastPaidDate ? fmtDate(r.lastPaidDate) : "—"}
      </p>
    ),
    export: [
      {
        label: "Last Paid",
        width: 14,
        value: (r) => r.lastPaidDate || "-",
      },
    ],
  },

  // 7. Next Due
  {
    id: "next_due",
    label: "Next Due",
    sortField: "nextDueDate",
    render: (r) => (
      <p className="whitespace-nowrap font-medium">
        {r.nextDueDate ? fmtDate(r.nextDueDate) : "—"}
      </p>
    ),
    export: [
      {
        label: "Next Due Date",
        width: 14,
        value: (r) => r.nextDueDate || "-",
      },
    ],
  },

  // 8. Due Count
  {
    id: "due_count",
    label: "Due Count",
    sortField: "dueCount",
    align: "right",
    render: (r) => (
      <span className="font-semibold">{r.dueCount}</span>
    ),
    export: [
      {
        label: "Instalments Due",
        width: 14,
        value: (r) => r.dueCount || 0,
      },
    ],
  },

  // 9. Due Amount
  {
    id: "due_amount",
    label: "Due Amount",
    sortField: "dueAmount",
    align: "right",
    render: (r) => (
      <span
        className={`font-bold ${
          r.dueStatus === "overdue"
            ? "text-red-600 dark:text-red-400"
            : "text-green-800 dark:text-emerald-400"
        }`}
      >
        {formatCurrency(r.dueAmount)}
      </span>
    ),
    export: [
      {
        label: "Due Amount",
        width: 16,
        money: true,
        value: (r) => Number(r.dueAmount) || 0,
      },
    ],
  },

  // 10. Status
  {
    id: "status",
    label: "Status",
    sortField: "overdueDays",
    render: (r) => (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${
          STATUS_BADGE[r.dueStatus] || ""
        }`}
      >
        {r.dueStatus === "overdue"
          ? `Overdue · ${r.overdueDays}d`
          : STATUS_TEXT[r.dueStatus] || "—"}
      </span>
    ),
    export: [
      {
        label: "Overdue Days",
        width: 12,
        value: (r) => r.overdueDays || 0,
      },
      {
        label: "Status",
        width: 14,
        value: (r) => STATUS_TEXT[r.dueStatus] || "-",
      },
      {
        label: "Sales Person",
        width: 20,
        value: (r) => r.salesPerson || "-",
      },
    ],
  },

  // 11. View
  {
    id: "view",
    label: "View",
    render: (r, x) => (
      <button
        type="button"
        onClick={() => x.openCustomer(r.id)}
        title="View pay due detail"
        className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
      >
        <Eye size={17} />
      </button>
    ),
    export: [],
  },
];

// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

export default function ChitPayDueReport() {
  const navigate = useNavigate();
  const schemeOptions = useSchemeOptions(navigate);

  const {
    prefs,
    visibleColumns,
    saveColumns,
    resetColumns,
    saving,
    canSaveAll,
  } = useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [rows, setRows] = useState([]);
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
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedSchemes, setSelectedSchemes] = useState([]);
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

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
      due_status: selectedStatuses,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [
      search,
      selectedCustomerIds,
      selectedSchemes,
      selectedMetals,
      selectedStatuses,
      dateRange,
      sortField,
      sortOrder,
    ]
  );

  const fetchReport = useCallback(async () => {
    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "chit-pay-due/list",
        { page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;

      if (!response.success) {
        throw new Error(response.message || "Failed to load report");
      }

      setRows(response.data || []);
      setTotalCount(Number(response.totalCount) || 0);
      setTotalPages(Math.max(1, Number(response.totalPages) || 1));
      setSummary({ ...EMPTY_SUMMARY, ...(response.summary || {}) });
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Chit Pay Due Report:", error);
        toast.error(error.message || "Unable to load pay due report");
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
    search,
    dateRange,
    selectedCustomerIds,
    selectedSchemes,
    selectedMetals,
    selectedStatuses,
    limit,
    sortField,
    sortOrder,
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
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search ||
    dateRange.from ||
    dateRange.to ||
    selectedCustomerIds.length ||
    selectedSchemes.length ||
    selectedMetals.length ||
    selectedStatuses.length;

  // --------------------------------------------------
  // EXPORT
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "chit-pay-due/list",
        { all: true, ...getFilterPayload() },
        navigate
      );

      if (!response) return;

      if (!response.success) {
        throw new Error(response.message || "Export failed");
      }

      const list = response.data || [];

      if (!list.length) {
        toast.info("No records available for export");
        return;
      }

      const {
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
      } = buildExport(visibleColumns, list);

      if (!head.length) {
        toast.info("Select at least one exportable column");
        return;
      }

      const s = { ...EMPTY_SUMMARY, ...(response.summary || {}) };

      runExport({
        type,
        title: "CHIT PAY DUE REPORT",
        meta: [
          `Next Due Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Passbooks: ${s.totalPassbooks}   |   Customers: ${s.totalCustomers}   |   Overdue: ${s.overdueCount}   |   Due Today: ${s.todayCount}   |   Upcoming: ${s.upcomingCount}`,
          `Total Due: Rs. ${formatNumber(s.dueAmount, 2)}   |   Overdue Amount: Rs. ${formatNumber(s.overdueAmount, 2)}   |   Instalments Due: ${s.instalmentsDue}`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "Pay Due",
        fileName: `Chit_Pay_Due_Report_${fileStamp(dateRange)}`,
      });

      if (type !== "print") {
        toast.success(`${list.length} records exported successfully`);
      }
    } catch (error) {
      console.error("Chit pay due export error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  const openPassbook = (id) => navigate(CHIT_PAY_DUE_DETAIL_PATH(id));

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">

        {/* HEADER */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
              Chit Pay Due Report
            </h2>

            <p className="mt-1 text-sm text-gray-400 dark:text-slate-400">
              Active passbooks with instalments due · click a passbook number to see the full schedule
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
            label="Active Passbooks"
            value={Number(summary.totalPassbooks).toLocaleString("en-IN")}
            sub="With instalments pending"
            icon={ClipboardList}
            tone="green"
          />

          <StatCard
            label="Customers"
            value={Number(summary.totalCustomers).toLocaleString("en-IN")}
            sub="Having a payment pending"
            icon={Users}
            tone="green"
          />

          <StatCard
            label="Total Due Amount"
            value={formatCurrency(summary.dueAmount)}
            sub={`${Number(summary.instalmentsDue).toLocaleString("en-IN")} instalments due`}
            icon={BadgeIndianRupee}
            tone="amber"
          />

          <StatCard
            label="Overdue Amount"
            value={formatCurrency(summary.overdueAmount)}
            sub={
              summary.maxOverdueDays
                ? `Longest overdue ${summary.maxOverdueDays} days`
                : "Nothing overdue"
            }
            icon={Wallet}
            tone="red"
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Overdue"
            value={Number(summary.overdueCount).toLocaleString("en-IN")}
            sub="Due date already passed"
            icon={AlertTriangle}
            tone="red"
          />

          <StatCard
            label="Due Today"
            value={Number(summary.todayCount).toLocaleString("en-IN")}
            sub="Payment due today"
            icon={CalendarClock}
            tone="amber"
          />

          <StatCard
            label="Upcoming"
            value={Number(summary.upcomingCount).toLocaleString("en-IN")}
            sub="Next due date in the future"
            icon={CalendarCheck}
            tone="emerald"
          />

          <StatCard
            label="Instalments Pending"
            value={Number(summary.instalmentsDue).toLocaleString("en-IN")}
            sub="Due date reached, not yet paid"
            icon={Hourglass}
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
                Filters apply to the dashboard, the table and exports. Date range filters by next due date.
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
                  placeholder="Customer name, ID, mobile, passbook no..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Next Due Date Range</label>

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
                label="Due Status"
                placeholder="All"
                options={DUE_STATUS_OPTIONS}
                value={selectedStatuses}
                onChange={setSelectedStatuses}
              />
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
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching passbooks
            </p>

            <div className="flex flex-wrap items-center gap-2">

              {/* COLUMNS */}
              <ColumnSelector
                title="Chit Pay Due Report"
                columns={COLUMNS}
                prefs={prefs}
                onSave={saveColumns}
                onReset={resetColumns}
                saving={saving}
                canSaveAll={canSaveAll}
              />

              {/* REFRESH */}
              <button
                type="button"
                onClick={fetchReport}
                disabled={loading}
                className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              {/* EXPORT */}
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
                    <button
                      type="button"
                      onClick={() => handleExport("pdf")}
                      className={exportItem}
                    >
                      <FileText size={16} className="text-red-500" />
                      Export PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport("excel")}
                      className={exportItem}
                    >
                      <Sheet size={16} className="text-emerald-600" />
                      Export Excel
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport("print")}
                      className={exportItem}
                    >
                      <Printer size={16} className="text-blue-500" />
                      Print Report
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Pay Due List
              </h3>

              <p className="mt-1 text-xs text-slate-400">
                One row per active passbook, longest overdue first by default.
              </p>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} passbooks displayed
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
                        className={`${thClass} ${
                          col.align === "right" ? "!text-right" : ""
                        }`}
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
                    <td
                      colSpan={visibleColumns.length}
                      className="py-16 text-center"
                    >
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Loader2
                          size={26}
                          className="animate-spin text-green-700"
                        />
                        <span className="text-sm">Loading report...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleColumns.length}
                      className="py-16 text-center"
                    >
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <ClipboardList size={32} />

                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No pending payments found
                        </p>

                        <p className="text-xs">
                          Try changing your report filters.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((row, index) => (
                    <tr
                      key={row.id}
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${
                            col.align === "right" ? "text-right" : ""
                          }`}
                        >
                          {col.render(row, {
                            page,
                            limit,
                            index,
                            openCustomer: openPassbook,
                          })}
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
          <p>Chit Pay Due Report</p>
          <p>Chit · Instalments · Due</p>
        </div>
      </div>
    </div>
  );
}
