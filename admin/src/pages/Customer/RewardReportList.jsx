
import {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";

import {
  ArrowLeft,
  Search,
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
  Loader2,
  X,
  RefreshCw,
  Gift,
  Trophy,
  RotateCw,
  Users,
  Eye,
  Sparkles,
  Coins,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  ColumnSelector,
  useColumnPrefs,
  buildExport,
} from "./ReportColumnSelector";

import {
  StatCard,
  SortTh,
  nextSort,
  postReportApi,
  runExport,
  rangeLabel,
  fileStamp,
  fmtDate,
  fmtDateTime,
  toYMD,
  formatCurrency,
  formatNumber,
  fmtPhone,
  labelClass,
  inputClass,
  thClass,
  tdClass,
} from "./SaveReportShared";

import {
  REWARD_REPORT_DETAIL_PATH,
  REWARD_SOURCE_OPTIONS,
  REWARD_STATUS_OPTIONS,
  REWARD_EMPTY_SUMMARY,
} from "./RewardReportShared";

// --------------------------------------------------
// REPORT CONFIG
// --------------------------------------------------

const REPORT_KEY = "reward_report_list";

const EMPTY_FILTERS = {
  from: null,
  to: null,
};

// --------------------------------------------------
// COMPONENT
// --------------------------------------------------

export default function RewardReportList() {
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [summary, setSummary] = useState(REWARD_EMPTY_SUMMARY);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState(EMPTY_FILTERS);

  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedSources, setSelectedSources] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  const [sortField, setSortField] = useState("lastRewardDate");
  const [sortOrder, setSortOrder] = useState("desc");

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

  // --------------------------------------------------
  // CUSTOMER NAVIGATION
  // --------------------------------------------------

  const openCustomer = useCallback(
    (userId) => {
      if (!userId) {
        toast.error("Customer ID is missing");
        return;
      }

      navigate(REWARD_REPORT_DETAIL_PATH(userId));
    },
    [navigate]
  );

  // --------------------------------------------------
  // SORTING
  // --------------------------------------------------

  const handleSort = useCallback(
    (field) => {
      const [nextField, nextOrder] = nextSort(
        sortField,
        sortOrder,
        field
      );

      setSortField(nextField);
      setSortOrder(nextOrder);
    },
    [sortField, sortOrder]
  );

  // --------------------------------------------------
  // DYNAMIC REPORT COLUMNS
  // --------------------------------------------------

  const columns = useMemo(
    () => [
      {
        id: "serialNumber",
        label: "S.No",
        align: "center",

        render: (row, ctx) => (
          <span>
            {(ctx.page - 1) * ctx.limit + ctx.index + 1}
          </span>
        ),

        export: [
          {
            label: "S.No",
            width: 7,
            value: (row, index) => index + 1,
          },
        ],
      },

      {
        id: "customer",
        label: "Customer",
        sortField: "customerName",

        render: (r) => (
          <div className="min-w-[180px]">
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {r.fullName || "—"}
            </p>

            <p className="mt-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
              {r.customerId || `User ID: ${r.userId || "—"}`}
            </p>
          </div>
        ),

        export: [
          {
            label: "Customer ID",
            width: 16,
            value: (r) => r.customerId || r.userId || "-",
          },
          {
            label: "Customer Name",
            width: 22,
            value: (r) => r.fullName || "-",
          },
        ],
      },

      {
        id: "mobileNumber",
        label: "Mobile Number",

        render: (r) => (
          <span>{fmtPhone(r, "—")}</span>
        ),

        export: [
          {
            label: "Mobile Number",
            width: 16,
            value: (r) => fmtPhone(r, "-"),
          },
        ],
      },

      {
        id: "totalRewards",
        label: "Total Rewards",
        sortField: "totalRewards",

        render: (r) => (
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
            {Number(r.totalRewards || 0).toLocaleString("en-IN")}
          </span>
        ),

        export: [
          {
            label: "Total Rewards",
            width: 14,
            value: (r) => Number(r.totalRewards) || 0,
          },
        ],
      },

      {
        id: "totalValue",
        label: "Total Value",
        align: "right",
        sortField: "totalValue",

        render: (r) => (
          <span className="font-bold text-green-800 dark:text-emerald-400">
            {formatCurrency(r.totalValue || 0)}
          </span>
        ),

        export: [
          {
            label: "Total Value (Rs.)",
            width: 18,
            money: true,
            value: (r) => Number(r.totalValue) || 0,
          },
        ],
      },

      {
        id: "spin",
        label: "Spin",

        render: (r) => (
          <span>{Number(r.bySource?.spin?.count || 0)}</span>
        ),

        export: [
          {
            label: "Spin",
            width: 10,
            value: (r) => Number(r.bySource?.spin?.count) || 0,
          },
        ],
      },

      {
        id: "scratch",
        label: "Scratch",

        render: (r) => (
          <span>{Number(r.bySource?.scratch?.count || 0)}</span>
        ),

        export: [
          {
            label: "Scratch",
            width: 10,
            value: (r) => Number(r.bySource?.scratch?.count) || 0,
          },
        ],
      },

      {
        id: "contest",
        label: "Contest",

        render: (r) => (
          <span>{Number(r.bySource?.contest?.count || 0)}</span>
        ),

        export: [
          {
            label: "Contest",
            width: 10,
            value: (r) => Number(r.bySource?.contest?.count) || 0,
          },
        ],
      },

      {
        id: "referral",
        label: "Referral",

        render: (r) => (
          <span>{Number(r.bySource?.referral?.count || 0)}</span>
        ),

        export: [
          {
            label: "Referral",
            width: 10,
            value: (r) => Number(r.bySource?.referral?.count) || 0,
          },
        ],
      },

      {
        id: "lastRewardDate",
        label: "Last Reward",
        sortField: "lastRewardDate",

        render: (r) => (
          <span className="whitespace-nowrap">
            {r.lastRewardDate
              ? fmtDate(r.lastRewardDate)
              : "—"}
          </span>
        ),

        export: [
          {
            label: "Last Reward Date",
            width: 16,
            value: (r) =>
              r.lastRewardDate
                ? fmtDate(r.lastRewardDate)
                : "-",
          },
        ],
      },

      {
        id: "actions",
        label: "Actions",
        align: "center",

        render: (r) => (
          <button
            type="button"
            title="View customer reward history"
            onClick={(e) => {
              e.stopPropagation();
              openCustomer(r.userId);
            }}
            className="rounded-lg p-2 text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
          >
            <Eye size={17} />
          </button>
        ),

        // Actions are not included in file exports.
        export: [],
      },
    ],
    [page, limit, openCustomer]
  );

  // --------------------------------------------------
  // COLUMN PREFERENCES
  // --------------------------------------------------

  const {
    prefs,
    visibleColumns,
    saveColumns,
    resetColumns,
    saving,
    canSaveAll,
  } = useColumnPrefs(REPORT_KEY, columns, navigate);

  // --------------------------------------------------
  // CLOSE EXPORT DROPDOWN
  // --------------------------------------------------

  useEffect(() => {
    const handler = (event) => {
      if (
        exportRef.current &&
        !exportRef.current.contains(event.target)
      ) {
        setExportDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handler);

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, []);

  // --------------------------------------------------
  // API FILTER PAYLOAD
  // --------------------------------------------------

  const getFilterPayload = useCallback(
    () => ({
      search,
      customerIds: selectedCustomerIds,
      sources: selectedSources,
      status: selectedStatuses,

      fromDate: toYMD(dateRange.from) || "",
      toDate: toYMD(dateRange.to) || "",

      sortField,
      sortOrder,
    }),
    [
      search,
      selectedCustomerIds,
      selectedSources,
      selectedStatuses,
      dateRange,
      sortField,
      sortOrder,
    ]
  );

  // --------------------------------------------------
  // FETCH CUSTOMER-WISE REPORT
  // --------------------------------------------------

  const fetchReport = useCallback(async () => {
    const currentRequest = ++requestIdRef.current;

    setLoading(true);

    try {
      const response = await postReportApi(
        "reward-report/list",
        {
          page,
          limit,
          ...getFilterPayload(),
        },
        navigate
      );

      if (
        currentRequest !== requestIdRef.current ||
        !response
      ) {
        return;
      }

      if (!response.success) {
        throw new Error(
          response.message || "Failed to load reward report"
        );
      }

      setRows(response.data || []);

      setTotalCount(Number(response.totalCount) || 0);

      setTotalPages(
        Math.max(1, Number(response.totalPages) || 1)
      );

      setSummary({
        ...REWARD_EMPTY_SUMMARY,
        ...(response.summary || {}),
      });
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Reward Report:", error);

        toast.error(
          error.message || "Unable to load reward report"
        );

        setRows([]);
        setTotalCount(0);
        setTotalPages(1);
      }
    } finally {
      if (currentRequest === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [page, limit, navigate, getFilterPayload]);

  useEffect(() => {
    fetchReport();

    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchReport]);

  // --------------------------------------------------
  // RESET PAGINATION WHEN FILTERS CHANGE
  // --------------------------------------------------

  useEffect(() => {
    setPage(1);
  }, [
    search,
    dateRange,
    selectedCustomerIds,
    selectedSources,
    selectedStatuses,
    limit,
    sortField,
    sortOrder,
  ]);

  // --------------------------------------------------
  // CLEAR FILTERS
  // --------------------------------------------------

  const clearFilters = () => {
    setSearch("");
    setDateRange(EMPTY_FILTERS);
    setSelectedCustomerIds([]);
    setSelectedSources([]);
    setSelectedStatuses([]);

    setSortField("lastRewardDate");
    setSortOrder("desc");

    setPage(1);
  };

  const hasFilters = Boolean(
    search ||
    dateRange.from ||
    dateRange.to ||
    selectedCustomerIds.length ||
    selectedSources.length ||
    selectedStatuses.length
  );

  // --------------------------------------------------
  // EXPORT CUSTOMER-WISE REPORT
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "reward-report/list",
        {
          all: true,
          ...getFilterPayload(),
        },
        navigate
      );

      if (!response) return;

      if (!response.success) {
        throw new Error(
          response.message || "Export failed"
        );
      }

      const list = response.data || [];

      if (!list.length) {
        toast.info("No customers available for export");
        return;
      }

      // Build export data using currently visible columns.
      const exportData = buildExport(
        visibleColumns,
        list
      );

      if (!exportData.head.length) {
        toast.info("Please select at least one exportable column");
        return;
      }

      const s = {
        ...REWARD_EMPTY_SUMMARY,
        ...(response.summary || {}),
      };

      runExport({
        type,
        title: "CUSTOMER-WISE REWARD REPORT",

        meta: [
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total Customers: ${s.totalCustomers || 0}`,
          `Total Reward Events: ${s.totalRewards || 0}`,
          `Total Reward Value: Rs. ${formatNumber(s.totalValue || 0, 2)}`,
        ],

        head: exportData.head,
        rows: exportData.rows,

        moneyCols: exportData.moneyCols,
        colWidths: exportData.colWidths,

        sheetName: "Customer Rewards",

        fileName: `Customer_Reward_Report_${fileStamp(dateRange)}`,
      });

      if (type !== "print") {
        toast.success(
          `${list.length} customers exported successfully`
        );
      }
    } catch (error) {
      console.error("Reward Export:", error);

      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // STYLES
  // --------------------------------------------------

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
            <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
              Reward & Gamification Report
            </h2>

            <p className="mt-1 text-sm text-gray-400 dark:text-slate-400">
              Customer-wise summary of Spin Wheel, Scratch Cards,
              Contests and Referral Rewards.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <ArrowLeft size={16} />
            Back
          </button>
        </div>

        {/* SUMMARY */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Customers"
            value={Number(summary.totalCustomers || 0).toLocaleString("en-IN")}
            sub="Customers with rewards"
            icon={Users}
            tone="green"
          />

          <StatCard
            label="Total Rewards Given"
            value={Number(summary.totalRewards || 0).toLocaleString("en-IN")}
            sub="Individual reward events"
            icon={Gift}
            tone="emerald"
          />

          <StatCard
            label="Total Reward Value"
            value={formatCurrency(summary.totalValue || 0)}
            sub="Across all reward channels"
            icon={Coins}
            tone="amber"
          />

          <StatCard
            label="Spin Wheel"
            value={Number(summary.bySource?.spin?.count || 0).toLocaleString("en-IN")}
            sub={`Value: ${formatCurrency(summary.bySource?.spin?.value || 0)}`}
            icon={RotateCw}
            tone="purple"
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Scratch Cards"
            value={summary.bySource?.scratch?.count || 0}
            sub={`Value: ${formatCurrency(summary.bySource?.scratch?.value || 0)}`}
            icon={Sparkles}
            tone="amber"
          />

          <StatCard
            label="Contest Winners"
            value={summary.bySource?.contest?.count || 0}
            sub={`Value: ${formatCurrency(summary.bySource?.contest?.value || 0)}`}
            icon={Trophy}
            tone="blue"
          />

          <StatCard
            label="Referral Rewards"
            value={summary.bySource?.referral?.count || 0}
            sub={`Value: ${formatCurrency(summary.bySource?.referral?.value || 0)}`}
            icon={Users}
            tone="slate"
          />
        </div>

        {/* FILTERS */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">

          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Filter Customers & Rewards
              </h3>

              <p className="mt-1 text-xs text-gray-400">
                Search customers and filter their reward activities.
              </p>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1.5 text-sm font-semibold text-red-600 hover:text-red-700 dark:text-red-400"
              >
                <X size={15} />
                Clear Filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">

            <div className="xl:col-span-2">
              <label className={labelClass}>
                Search Customer
              </label>

              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Customer name, ID, mobile, reward or campaign..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>
                Reward Date Range
              </label>

              <div className="h-10 w-full [&>div]:w-full [&_button]:w-full">
                <AdvancedDateRangePicker
                  defaultFrom={dateRange.from}
                  defaultTo={dateRange.to}
                  onApply={({ from, to }) =>
                    setDateRange({ from, to })
                  }
                />
              </div>
            </div>

            <MultiSelectDropdown
              label="Reward Channels"
              placeholder="All channels"
              options={REWARD_SOURCE_OPTIONS}
              value={selectedSources}
              onChange={setSelectedSources}
            />

            <MultiSelectDropdown
              label="Customers"
              placeholder="Choose customers"
              apiUrl="customer/dropdown-list"
              value={selectedCustomerIds}
              onChange={setSelectedCustomerIds}
            />

            <MultiSelectDropdown
              label="Reward Status"
              placeholder="All statuses"
              options={REWARD_STATUS_OPTIONS}
              value={selectedStatuses}
              onChange={setSelectedStatuses}
            />
          </div>

          {/* FILTER FOOTER */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">

            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} customers matching filters
            </p>

            <div className="flex flex-wrap items-center gap-2">

              {/* DYNAMIC COLUMN SELECTOR */}
              <ColumnSelector
                title="Reward Report Columns"
                columns={columns}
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
                className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
                Refresh
              </button>

              {/* EXPORT DROPDOWN */}
              <div className="relative" ref={exportRef}>
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={() =>
                    setExportDropdownOpen((p) => !p)
                  }
                  className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600"
                >
                  {exporting ? (
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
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
                      <FileText
                        size={16}
                        className="text-red-500"
                      />
                      Export PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport("excel")}
                      className={exportItem}
                    >
                      <Sheet
                        size={16}
                        className="text-emerald-600"
                      />
                      Export Excel
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExport("print")}
                      className={exportItem}
                    >
                      <Printer
                        size={16}
                        className="text-blue-500"
                      />
                      Print Report
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* CUSTOMER TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Customer Reward Summary
              </h3>

              <p className="mt-1 text-xs text-slate-400">
                Each customer is displayed once. Open a customer to see
                their complete reward history.
              </p>
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} customers displayed
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">

              {/* DYNAMIC TABLE HEADER */}
              <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
                <tr>
                  {visibleColumns.map((column) => (
                    <th
                      key={column.id}
                      className={thClass}
                    >
                      {column.sortField ? (
                        <SortTh
                          field={column.sortField}
                          label={column.label}
                          align={column.align}
                          sortField={sortField}
                          sortOrder={sortOrder}
                          onSort={handleSort}
                        />
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>

              {/* DYNAMIC TABLE BODY */}
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={Math.max(visibleColumns.length, 1)}
                      className="py-16 text-center"
                    >
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Loader2
                          size={26}
                          className="animate-spin text-green-700"
                        />
                        <span className="text-sm">
                          Loading customers...
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(visibleColumns.length, 1)}
                      className="py-16 text-center"
                    >
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Gift size={32} />

                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No reward customers found
                        </p>

                        <p className="text-xs">
                          Try adjusting your filters.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : visibleColumns.length === 0 ? (
                  <tr>
                    <td
                      colSpan={1}
                      className="py-16 text-center text-sm text-slate-400"
                    >
                      No columns selected. Choose columns to display.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, index) => (
                    <tr
                      key={r.key || r.userId || index}
                      onClick={() => openCustomer(r.userId)}
                      className="cursor-pointer border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((column) => (
                        <td
                          key={column.id}
                          className={`${tdClass} ${
                            column.align === "right"
                              ? "text-right"
                              : column.align === "center"
                                ? "text-center"
                                : ""
                          }`}
                        >
                          {column.render
                            ? column.render(r, {
                                page,
                                limit,
                                index,
                              })
                            : "—"}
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

        {/* FOOTER */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
          <p>Customer-wise Gamification & Rewards</p>
          <p>Spin · Scratch · Contest · Referral</p>
        </div>
      </div>
    </div>
  );
}
