
import { useEffect, useState, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Loader2,
  RefreshCw,
  ExternalLink,
  Gift,
  RotateCw,
  Coins,
  Download,
  ChevronDown,
  FileText,
  Sheet,
  Printer,
  Sparkles,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, useParams, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH,
  StatCard,
  badge,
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
  thClass,
  tdClass,
  labelClass,
} from "./SaveReportShared";

import {
  REWARD_SOURCE_OPTIONS,
  REWARD_STATUS_OPTIONS,
  getSourceBadge,
} from "./RewardReportShared";

import {
  ColumnSelector,
  useColumnPrefs,
  buildExport,
} from "./ReportColumnSelector";

// --------------------------------------------------
// REPORT CONFIGURATION
// --------------------------------------------------

const REPORT_KEY = "reward_report_customer_detail";

// --------------------------------------------------
// COLUMN CONFIGURATION
// --------------------------------------------------

const COLUMNS = [
  {
    id: "serialNumber",
    label: "S.No",

    render: (r, ctx) => {
      return (ctx?.page - 1) * ctx?.limit + ctx?.index + 1;
    },

    export: [
      {
        label: "S.No",
        width: 7,
        value: (r, index) => index + 1,
      },
    ],
  },

  {
    id: "date",
    label: "Date",

    render: (r) => {
      return r.date ? fmtDate(r.date) : "—";
    },

    export: [
      {
        label: "Date",
        width: 16,
        value: (r) => r.date ? fmtDate(r.date) : "-",
      },
    ],
  },

  {
    id: "source",
    label: "Channel",

    render: (r) => (
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getSourceBadge(
          r.source
        )}`}
      >
        {r.sourceLabel || r.source || "—"}
      </span>
    ),

    export: [
      {
        label: "Channel",
        width: 16,
        value: (r) => r.sourceLabel || r.source || "-",
      },
    ],
  },

  {
    id: "campaign",
    label: "Campaign",

    render: (r) => r.campaign || "—",

    export: [
      {
        label: "Campaign / Event",
        width: 26,
        value: (r) => r.campaign || "-",
      },
    ],
  },

  {
    id: "rewardName",
    label: "Reward Name",

    render: (r) => (
      <span className="font-medium text-slate-800 dark:text-slate-100">
        {r.rewardName || "—"}
      </span>
    ),

    export: [
      {
        label: "Reward Name",
        width: 26,
        value: (r) => r.rewardName || "-",
      },
    ],
  },

  {
    id: "rewardType",
    label: "Type",

    render: (r) => (
      <span className="text-xs uppercase text-slate-400">
        {r.rewardType || "—"}
      </span>
    ),

    export: [
      {
        label: "Type",
        width: 18,
        value: (r) => r.rewardType || "-",
      },
    ],
  },

  {
    id: "rewardValue",
    label: "Value",
    align: "right",

    render: (r) => (
      <span className="font-bold text-green-800 dark:text-emerald-400">
        {Number(r.rewardValue) > 0
          ? formatCurrency(r.rewardValue)
          : "—"}
      </span>
    ),

    export: [
      {
        label: "Value (Rs.)",
        width: 16,
        money: true,
        value: (r) => Number(r.rewardValue) || 0,
      },
    ],
  },

  {
    id: "status",
    label: "Status",

    render: (r) => (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge(
          r.status
        )}`}
      >
        {r.status || "—"}
      </span>
    ),

    export: [
      {
        label: "Status",
        width: 16,
        value: (r) => r.status || "-",
      },
    ],
  },
];

// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

const getErrorMessage = (error) => {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Unable to load customer rewards"
  );
};

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export default function RewardReportDetail() {
  const navigate = useNavigate();
  const { id } = useParams();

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
  } = useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // --------------------------------------------------
  // CUSTOMER & REPORT DATA
  // --------------------------------------------------

  const [customer, setCustomer] = useState(null);
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // --------------------------------------------------
  // PAGINATION
  // --------------------------------------------------

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // --------------------------------------------------
  // FILTERS
  // --------------------------------------------------

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [selectedSources, setSelectedSources] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  // --------------------------------------------------
  // EXPORT
  // --------------------------------------------------

  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

  // --------------------------------------------------
  // VALIDATE USER ID
  // --------------------------------------------------

  const userId = Number(id);
  const validUserId = Number.isInteger(userId) && userId > 0;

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
  // REQUEST PAYLOAD
  // --------------------------------------------------

  const getPayload = useCallback(() => {
    return {
      userId,
      sources: selectedSources,
      status: selectedStatuses,
      fromDate: toYMD(dateRange.from) || "",
      toDate: toYMD(dateRange.to) || "",
    };
  }, [userId, selectedSources, selectedStatuses, dateRange]);

  // --------------------------------------------------
  // FETCH CUSTOMER REWARD DETAILS
  // --------------------------------------------------

  const fetchDetail = useCallback(async () => {
    if (!validUserId) {
      setLoadError("Invalid customer ID");
      setCustomer(null);
      setRows([]);
      setLoading(false);
      return;
    }

    const currentRequest = ++requestIdRef.current;

    setLoading(true);
    setLoadError("");

    try {
      const response = await postReportApi(
        "reward-report/detail",
        {
          page,
          limit,
          ...getPayload(),
        },
        navigate
      );

      if (currentRequest !== requestIdRef.current) {
        return;
      }

      if (!response) {
        throw new Error("No response received from server");
      }

      if (!response.success) {
        throw new Error(
          response.message || "Failed to load customer rewards"
        );
      }

      setCustomer(response.customer || null);
      setSummary(response.summary || null);

      setRows(
        Array.isArray(response.data) ? response.data : []
      );

      const pagination = response.pagination || {};

      const count =
        Number(
          response.totalCount ?? pagination.totalCount
        ) || 0;

      const pages =
        Number(
          response.totalPages ?? pagination.totalPages
        ) || 1;

      setTotalCount(count);
      setTotalPages(Math.max(1, pages));
    } catch (error) {
      if (currentRequest !== requestIdRef.current) {
        return;
      }

      console.error("Reward Detail Error:", error);

      setLoadError(getErrorMessage(error));
      setRows([]);
      setTotalCount(0);
      setTotalPages(1);

      toast.error(getErrorMessage(error));
    } finally {
      if (currentRequest === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [validUserId, page, limit, getPayload, navigate]);

  useEffect(() => {
    fetchDetail();

    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchDetail]);

  // --------------------------------------------------
  // FILTER HANDLERS
  // --------------------------------------------------

  const handleDateChange = useCallback(({ from, to }) => {
    setPage(1);
    setDateRange({ from, to });
  }, []);

  const handleSourceChange = useCallback((value) => {
    setPage(1);
    setSelectedSources(value);
  }, []);

  const handleStatusChange = useCallback((value) => {
    setPage(1);
    setSelectedStatuses(value);
  }, []);

  const handlePageChange = useCallback(
    (nextPage) => {
      const value = Number(nextPage);

      if (!Number.isInteger(value) || value < 1) {
        return;
      }

      setPage(Math.min(value, totalPages));
    },
    [totalPages]
  );

  const handleLimitChange = useCallback((nextLimit) => {
    const value = Number(nextLimit);

    if (!Number.isInteger(value) || value < 1) {
      return;
    }

    setPage(1);
    setLimit(value);
  }, []);

  // --------------------------------------------------
  // EXPORT CUSTOMER REWARDS
  // --------------------------------------------------

  const handleExport = async (type) => {
    if (exporting) return;

    setExportDropdownOpen(false);

    if (!visibleColumns.length) {
      toast.error("Please select at least one column to export");
      return;
    }

    setExporting(true);

    try {
      const response = await postReportApi(
        "reward-report/detail",
        {
          all: true,
          ...getPayload(),
        },
        navigate
      );

      if (!response) {
        throw new Error("No response received from server");
      }

      if (!response.success) {
        throw new Error(response.message || "Export failed");
      }

      const list = Array.isArray(response.data)
        ? response.data
        : [];

      if (!list.length) {
        toast.info("No records to export");
        return;
      }

      // Build export from visible columns only.
      // Saved column order is also respected.
      const {
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
      } = buildExport(visibleColumns, list);

      runExport({
        type,
        title: `CUSTOMER REWARDS - ${customer?.fullName || "CUSTOMER"}`,

        meta: [
          `Customer ID: ${customer?.customerId || id}   |   Phone: ${
            fmtPhone(customer, "-")
          }`,
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total Rewards: ${list.length}   |   Total Value: Rs. ${formatNumber(
            response.summary?.totalValue ?? summary?.totalValue ?? 0,
            2
          )}`,
        ],

        head,
        rows: exportRows,
        moneyCols,
        colWidths,

        sheetName: "Customer Rewards",

        fileName: `Customer_Rewards_${
          customer?.customerId || id
        }_${fileStamp(dateRange)}`,
      });

      if (type !== "print") {
        toast.success("Export completed");
      }
    } catch (error) {
      console.error("Reward Export Error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // EXPORT DROPDOWN STYLE
  // --------------------------------------------------

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  // --------------------------------------------------
  // SUMMARY SOURCE DATA
  // --------------------------------------------------

  const getSourceData = (key) => {
    const item = summary?.bySource?.[key];

    if (typeof item === "number") {
      return {
        count: item,
        value: 0,
      };
    }

    return {
      count: Number(item?.count || 0),
      value: Number(item?.value || 0),
    };
  };

  const spin = getSourceData("spin");
  const scratch = getSourceData("scratch");
  const referral = getSourceData("referral");
  const contest = getSourceData("contest");

  // --------------------------------------------------
  // INITIAL LOADING
  // --------------------------------------------------

  if (loading && !customer) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2
            size={28}
            className="animate-spin text-green-700"
          />

          <span className="text-sm">
            Loading customer rewards...
          </span>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // CUSTOMER NOT FOUND / API ERROR
  // --------------------------------------------------

  if (!customer) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 p-6 text-slate-400">
        {loadError ? (
          <RefreshCw size={36} />
        ) : (
          <Gift size={36} />
        )}

        <p className="font-semibold text-slate-600 dark:text-slate-300">
          {loadError || "Customer not found"}
        </p>

        <div className="flex items-center gap-2">
          {loadError && (
            <button
              type="button"
              onClick={fetchDetail}
              disabled={loading}
              className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              Retry
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
          >
            <ArrowLeft size={16} />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------
  // MAIN UI
  // --------------------------------------------------

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">

        {/* HEADER */}

        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
                {customer.fullName || "Customer"} Rewards
              </h2>

              {customer.customerId && (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                  {customer.customerId}
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-400 dark:text-slate-400">
              {fmtPhone(customer) && (
                <span>{fmtPhone(customer)}</span>
              )}

              {customer.email && (
                <span>{customer.email}</span>
              )}

              <Link
                to={CUSTOMER_VIEW_PATH(customer.id)}
                className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
              >
                Open profile
                <ExternalLink size={13} />
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchDetail}
              disabled={loading}
              className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
            >
              <ArrowLeft size={16} />
              Back
            </button>
          </div>
        </div>

        {/* SUMMARY CARDS */}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Rewards"
            value={Number(summary?.totalRewards || 0).toLocaleString("en-IN")}
            sub={`Last: ${
              summary?.lastRewardDate
                ? fmtDate(summary.lastRewardDate)
                : "—"
            }`}
            icon={Gift}
            tone="green"
          />

          <StatCard
            label="Total Value Won"
            value={formatCurrency(summary?.totalValue || 0)}
            sub="Cash & credited value"
            icon={Coins}
            tone="emerald"
          />

          <StatCard
            label="Spin Wheel"
            value={`${spin.count} won`}
            sub={`Value: ${formatCurrency(spin.value)}`}
            icon={RotateCw}
            tone="purple"
          />

          <StatCard
            label="Scratch & Referral"
            value={`${scratch.count} Scratch · ${referral.count} Ref`}
            sub={
              contest.count > 0
                ? `${contest.count} Contest won`
                : `Value: ${formatCurrency(
                    scratch.value + referral.value
                  )}`
            }
            icon={Sparkles}
            tone="amber"
          />
        </div>

        {/* FILTERS */}

        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b]">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

            {/* DATE RANGE */}

            <div>
              <label className={labelClass}>
                Date Range
              </label>

              <div className="h-10 w-full [&>div]:w-full [&_button]:w-full">
                <AdvancedDateRangePicker
                  defaultFrom={dateRange.from}
                  defaultTo={dateRange.to}
                  onApply={handleDateChange}
                />
              </div>
            </div>

            {/* SOURCE FILTER */}

            <div>
              <MultiSelectDropdown
                label="Channel"
                placeholder="All channels"
                options={REWARD_SOURCE_OPTIONS}
                value={selectedSources}
                onChange={handleSourceChange}
              />
            </div>

            {/* STATUS FILTER */}

            <div>
              <MultiSelectDropdown
                label="Status"
                placeholder="All statuses"
                options={REWARD_STATUS_OPTIONS}
                value={selectedStatuses}
                onChange={handleStatusChange}
              />
            </div>
          </div>

          {/* FILTER FOOTER */}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-slate-700">
            <span className="text-xs text-slate-400">
              {totalCount.toLocaleString("en-IN")} events recorded for this customer
            </span>

            <div className="flex flex-wrap items-center gap-2">

              {/* COLUMN SELECTOR */}

              <ColumnSelector
                title="Customer Rewards"
                columns={COLUMNS}
                prefs={prefs}
                onSave={saveColumns}
                onReset={resetColumns}
                saving={saving}
                canSaveAll={canSaveAll}
              />

              {/* EXPORT */}

              <div className="relative" ref={exportRef}>
                <button
                  type="button"
                  disabled={exporting || loading}
                  onClick={() =>
                    setExportDropdownOpen((previous) => !previous)
                  }
                  className="flex h-9 items-center gap-2 rounded-xl bg-green-800 px-3.5 text-xs font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  {exporting ? (
                    <Loader2
                      size={14}
                      className="animate-spin"
                    />
                  ) : (
                    <Download size={14} />
                  )}

                  {exporting ? "Exporting..." : "Export"}

                  <ChevronDown size={13} />
                </button>

                {exportDropdownOpen && (
                  <div className="absolute right-0 z-40 mt-2 w-44 rounded-xl border border-slate-200 bg-white py-2 shadow-xl dark:border-slate-700 dark:bg-[#1c1f2b]">
                    <button
                      type="button"
                      onClick={() => handleExport("pdf")}
                      className={exportItem}
                    >
                      <FileText
                        size={15}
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
                        size={15}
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
                        size={15}
                        className="text-blue-500"
                      />
                      Print
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* REWARD TABLE */}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
                <tr>
                  {visibleColumns.map((column) => (
                    <th
                      key={column.id}
                      className={`${thClass} ${
                        column.align === "right"
                          ? "text-right"
                          : ""
                      }`}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {loading && rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(visibleColumns.length, 1)}
                      className="py-14 text-center"
                    >
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Loader2
                          size={30}
                          className="animate-spin"
                        />

                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          Loading rewards...
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(visibleColumns.length, 1)}
                      className="py-14 text-center"
                    >
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Gift size={30} />

                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No rewards matching criteria
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : visibleColumns.length === 0 ? (
                  <tr>
                    <td
                      colSpan={1}
                      className="py-10 text-center text-sm text-slate-400"
                    >
                      No columns selected. Open Columns to choose the columns to display.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, index) => (
                    <tr
                      key={
                        r.key ||
                        r.refId ||
                        `${r.source}-${index}`
                      }
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((column) => (
                        <td
                          key={column.id}
                          className={`${tdClass} ${
                            column.align === "right"
                              ? "text-right"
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

          {/* PAGINATION */}

          <TablePagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            limit={limit}
            onPageChange={handlePageChange}
            onLimitChange={handleLimitChange}
          />
        </div>
      </div>
    </div>
  );
}
