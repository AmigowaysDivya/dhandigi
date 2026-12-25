
import { useEffect, useState, useCallback, useRef } from "react";
import {
  ArrowLeft, Loader2, RefreshCw, ExternalLink, Wallet, Search, X,
  Download, ChevronDown, FileText, Sheet, Printer, ClipboardList,
  CalendarClock, CheckCircle2, AlertTriangle, Scale, Coins,
  BadgeIndianRupee, Hourglass, Layers, Receipt,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, useParams, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  ColumnSelector,
  useColumnPrefs,
  buildExport,
} from "./ReportColumnSelector";

import {
  CUSTOMER_VIEW_PATH, StatCard, SortTh, nextSort, badge, cap, postReportApi,
  runExport, rangeLabel, fileStamp, fmtDate, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

// --------------------------------------------------
// REPORT COLUMN CONFIGURATION
// --------------------------------------------------

const REPORT_KEY = "chit_pay_due_detail";

const CHIT_CLOSING_DETAIL_PATH = (id) => `/chit-closing-report/${id}`;

const EMPTY_SUMMARY = {
  totalInstalments: 0,
  paidCount: 0,
  pendingCount: 0,
  completion: 0,
  instalmentAmount: 0,
  totalPayable: 0,
  paidAmount: 0,
  remainingAmount: 0,
  paidWeight: 0,
  avgRate: 0,
  dueCount: 0,
  dueAmount: 0,
  overdueCount: 0,
  overdueAmount: 0,
  maxOverdueDays: 0,
  nextDueDate: "",
  nextDueStatus: "",
  onTimeCount: 0,
  lateCount: 0,
  firstPaidDate: "",
  lastPaidDate: "",
  isCompleted: false,
};

const STATUS_OPTIONS = [
  { label: "Paid", value: "paid" },
  { label: "Overdue", value: "overdue" },
  { label: "Due Today", value: "today" },
  { label: "Upcoming", value: "upcoming" },
];

const STATUS_TEXT = {
  paid: "Paid",
  overdue: "Overdue",
  today: "Due Today",
  upcoming: "Upcoming",
};

const STATUS_BADGE = {
  paid:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  overdue:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300",
  today:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  upcoming:
    "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const timingText = (r) => {
  if (r.status === "paid") {
    return r.isLate
      ? `Late by ${r.lateDays} day${r.lateDays === 1 ? "" : "s"}`
      : "On time";
  }

  if (r.status === "overdue") {
    return `Overdue ${r.overdueDays} day${r.overdueDays === 1 ? "" : "s"}`;
  }

  return "-";
};

// Each column uses the same configuration pattern as the working list page.
// export can contain one or more export fields for a visible column.

const COLUMNS = [
  {
    id: "index",
    label: "No",
    sortField: "index",
    render: (r) => r.index,
    export: [
      {
        label: "No",
        width: 7,
        value: (r) => r.index,
      },
    ],
  },
  {
    id: "dueDate",
    label: "Due Date",
    sortField: "dueDate",
    render: (r) => (
      <span className="whitespace-nowrap font-medium">
        {r.dueDate ? fmtDate(r.dueDate) : "—"}
      </span>
    ),
    export: [
      {
        label: "Due Date",
        width: 14,
        value: (r) => r.dueDate || "-",
      },
    ],
  },
  {
    id: "status",
    label: "Status",
    sortField: "status",
    render: (r) => (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          STATUS_BADGE[r.status] || STATUS_BADGE.upcoming
        }`}
      >
        {STATUS_TEXT[r.status] || "-"}
      </span>
    ),
    export: [
      {
        label: "Status",
        width: 14,
        value: (r) => STATUS_TEXT[r.status] || "-",
      },
    ],
  },
  {
    id: "paidDate",
    label: "Paid Date",
    sortField: "paidDate",
    render: (r) =>
      r.status === "paid" && r.paidDate ? fmtDate(r.paidDate) : "—",
    export: [
      {
        label: "Paid Date",
        width: 14,
        value: (r) => r.paidDate || "-",
      },
    ],
  },
  {
    id: "amount",
    label: "Amount",
    sortField: "amount",
    align: "right",
    render: (r) =>
      r.status === "paid" ? (
        <span className="font-bold text-green-800 dark:text-emerald-400">
          {formatCurrency(r.amount)}
        </span>
      ) : (
        <span className="text-xs text-slate-400">
          {formatCurrency(r.expectedAmount)} expected
        </span>
      ),
    export: [
      {
        label: "Amount",
        width: 16,
        money: true,
        value: (r) =>
          r.status === "paid" ? Number(r.amount) || 0 : 0,
      },
    ],
  },
  {
    id: "weight",
    label: "Weight",
    sortField: "weight",
    align: "right",
    render: (r) =>
      r.status === "paid"
        ? `${formatNumber(r.weight, 3)} g`
        : "—",
    export: [
      {
        label: "Weight (g)",
        width: 14,
        value: (r) =>
          r.status === "paid" ? Number(r.weight) || 0 : 0,
      },
    ],
  },
  {
    id: "rate",
    label: "Rate",
    sortField: "todayRate",
    align: "right",
    render: (r) =>
      r.status === "paid" ? formatCurrency(r.todayRate) : "—",
    export: [
      {
        label: "Rate",
        width: 14,
        money: true,
        value: (r) =>
          r.status === "paid" ? Number(r.todayRate) || 0 : 0,
      },
    ],
  },
  {
    id: "paymentMethod",
    label: "Payment Method",
    sortField: "paymentMethod",
    render: (r) =>
      r.status === "paid" && r.paymentLabel ? (
        <span className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {r.paymentLabel}
        </span>
      ) : (
        "—"
      ),
    export: [
      {
        label: "Payment Method",
        width: 18,
        value: (r) => r.paymentLabel || "-",
      },
    ],
  },
  {
    id: "collectedBy",
    label: "Collected By",
    sortField: "collectedBy",
    render: (r) =>
      r.status === "paid" ? r.collectedBy || "—" : "—",
    export: [
      {
        label: "Collected By",
        width: 22,
        value: (r) => r.collectedBy || "-",
      },
    ],
  },
  {
    id: "timing",
    label: "Timing",
    render: (r) => {
      if (r.status === "paid") {
        return r.isLate ? (
          <span className="text-xs font-semibold text-red-600 dark:text-red-400">
            Late by {r.lateDays}d
          </span>
        ) : (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            On time
          </span>
        );
      }

      if (r.status === "overdue") {
        return (
          <span className="text-xs font-semibold text-red-600 dark:text-red-400">
            Overdue {r.overdueDays}d
          </span>
        );
      }

      return <span className="text-xs text-slate-400">—</span>;
    },
    export: [
      {
        label: "Timing",
        width: 18,
        value: (r) => timingText(r),
      },
    ],
  },
];

// --------------------------------------------------
// REUSABLE UI
// --------------------------------------------------

function Section({ title, subtitle, icon: Icon, children }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b]">
      <div className="mb-4 flex items-center gap-3">
        {Icon ? (
          <div className="rounded-xl bg-green-50 p-2.5 text-green-800 dark:bg-emerald-950/40 dark:text-emerald-400">
            <Icon size={18} />
          </div>
        ) : null}

        <div>
          <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-xs text-gray-400">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
        {label}
      </p>

      <div className="mt-1 break-words text-sm font-medium text-slate-800 dark:text-slate-100">
        {children === undefined || children === null || children === ""
          ? "—"
          : children}
      </div>
    </div>
  );
}

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export default function ChitPayDueDetail() {
  const navigate = useNavigate();
  const params = useParams();

  // Route parameter support: :id, :orderId, etc.
  const rawId =
    params.id ?? params.orderId ?? Object.values(params)[0];

  const orderId = parseInt(rawId, 10);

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
  // DATA
  // --------------------------------------------------

  const [passbook, setPassbook] = useState(null);
  const [closingRequest, setClosingRequest] = useState(null);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [methodOptions, setMethodOptions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Filters
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const [selectedStatuses, setSelectedStatuses] = useState([]);
  const [selectedMethods, setSelectedMethods] = useState([]);

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // Dropdowns
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  const exportRef = useRef(null);
  const requestIdRef = useRef(0);

  // --------------------------------------------------
  // CLOSE EXPORT DROPDOWN ON OUTSIDE CLICK
  // --------------------------------------------------

  useEffect(() => {
    const handler = (e) => {
      if (
        exportRef.current &&
        !exportRef.current.contains(e.target)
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
  // FILTER PAYLOAD
  // --------------------------------------------------

  const getFilterPayload = useCallback(
    () => ({
      search,
      status: selectedStatuses,
      payment_methods: selectedMethods,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [
      search,
      selectedStatuses,
      selectedMethods,
      dateRange,
      sortField,
      sortOrder,
    ]
  );

  // --------------------------------------------------
  // FETCH DETAIL
  // --------------------------------------------------

  const fetchDetail = useCallback(async () => {
    if (!Number.isInteger(orderId) || orderId <= 0) {
      console.error(
        "Chit Pay Due Detail: invalid id from route params",
        params
      );

      toast.error("Invalid passbook id in the URL");
      setPassbook(null);
      return;
    }

    const currentRequest = ++requestIdRef.current;

    setLoading(true);

    try {
      const response = await postReportApi(
        "chit-pay-due/detail",
        {
          id: orderId,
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
          response.message || "Failed to load pay due detail"
        );
      }

      setPassbook(response.passbook || null);
      setClosingRequest(response.closingRequest || null);
      setRows(response.data || []);

      setSummary({
        ...EMPTY_SUMMARY,
        ...(response.summary || {}),
      });

      setMethodOptions(
        response.filterOptions?.methods || []
      );

      setTotalCount(Number(response.totalCount) || 0);

      setTotalPages(
        Math.max(1, Number(response.totalPages) || 1)
      );
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Chit Pay Due Detail:", error);

        toast.error(
          error.message || "Unable to load pay due detail"
        );

        setPassbook(null);
      }
    } finally {
      if (currentRequest === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [
    orderId,
    page,
    limit,
    navigate,
    getFilterPayload,
    params,
  ]);

  useEffect(() => {
    fetchDetail();

    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchDetail]);

  // --------------------------------------------------
  // RESET PAGE WHEN FILTERS CHANGE
  // --------------------------------------------------

  useEffect(() => {
    setPage(1);
  }, [
    search,
    dateRange,
    selectedStatuses,
    selectedMethods,
    limit,
    sortField,
    sortOrder,
  ]);

  // --------------------------------------------------
  // SORTING
  // --------------------------------------------------

  const handleSort = (field) => {
    const [f, o] = nextSort(
      sortField,
      sortOrder,
      field
    );

    setSortField(f);
    setSortOrder(o);
  };

  // --------------------------------------------------
  // CLEAR FILTERS
  // --------------------------------------------------

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedStatuses([]);
    setSelectedMethods([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search ||
    dateRange.from ||
    dateRange.to ||
    selectedStatuses.length ||
    selectedMethods.length;

  // --------------------------------------------------
  // EXPORT
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);

    if (!visibleColumns.length) {
      toast.error("Please select at least one column to export");
      return;
    }

    setExporting(true);

    try {
      const response = await postReportApi(
        "chit-pay-due/detail",
        {
          id: orderId,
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
        toast.info("No records available for export");
        return;
      }

      const s = {
        ...EMPTY_SUMMARY,
        ...(response.summary || {}),
      };

      const p = response.passbook || passbook || {};

      // Export only selected columns in their saved order.
      const {
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
      } = buildExport(visibleColumns, list);

      runExport({
        type,
        title: `CHIT PAY DUE - PASSBOOK ${
          p.passbookNumber || `#${orderId}`
        }`,
        meta: [
          `Customer: ${p.fullName || "-"} (${p.customerId || "-"})   |   Scheme: ${p.schemeName || "-"}   |   Start: ${p.startDate || "-"}`,
          `Due Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Paid: ${s.paidCount} / ${s.totalInstalments || "-"}   |   Overdue: ${s.overdueCount}   |   On time: ${s.onTimeCount}   |   Late: ${s.lateCount}`,
          `Paid Amount: Rs. ${formatNumber(s.paidAmount, 2)}   |   Remaining: Rs. ${formatNumber(s.remainingAmount, 2)}   |   Overdue Amount: Rs. ${formatNumber(s.overdueAmount, 2)}`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "Pay Due Detail",
        fileName: `Chit_Pay_Due_${
          p.passbookNumber || orderId
        }_${fileStamp(dateRange)}`,
      });

      if (type !== "print") {
        toast.success(
          `${list.length} records exported successfully`
        );
      }
    } catch (error) {
      console.error(
        "Chit pay due detail export error:",
        error
      );

      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading && !passbook) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2
            size={28}
            className="animate-spin text-green-700"
          />
          <span className="text-sm">
            Loading pay due detail...
          </span>
        </div>
      </div>
    );
  }

  if (!passbook) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 p-6 text-slate-400">
        <ClipboardList size={36} />

        <p className="font-semibold text-slate-600 dark:text-slate-300">
          Passbook not found
        </p>

        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
        >
          <ArrowLeft size={16} />
          Go Back
        </button>
      </div>
    );
  }

  // --------------------------------------------------
  // UI HELPERS
  // --------------------------------------------------

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  const nextTone = summary.isCompleted
    ? "emerald"
    : summary.nextDueStatus === "overdue"
    ? "red"
    : summary.nextDueStatus === "today"
    ? "amber"
    : "slate";

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">

        {/* HEADER */}

        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
                Passbook {passbook.passbookNumber || `#${passbook.id}`}
                {passbook.passbookSeries
                  ? ` (${passbook.passbookSeries})`
                  : ""}
              </h2>

              {summary.isCompleted ? (
                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Fully Paid
                </span>
              ) : summary.overdueCount > 0 ? (
                <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                  Overdue · {summary.maxOverdueDays}d
                </span>
              ) : null}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-400 dark:text-slate-400">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {passbook.fullName || "Customer"}
              </span>

              {passbook.customerId ? (
                <span>{passbook.customerId}</span>
              ) : null}

              {fmtPhone(passbook) ? (
                <span>{fmtPhone(passbook)}</span>
              ) : null}

              {passbook.email ? (
                <span>{passbook.email}</span>
              ) : null}

              {passbook.userId ? (
                <Link
                  to={CUSTOMER_VIEW_PATH(passbook.userId)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                >
                  Open customer profile
                  <ExternalLink size={13} />
                </Link>
              ) : null}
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
              Back to Report
            </button>
          </div>
        </div>

        {/* DASHBOARD */}

        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Instalments Paid"
            value={`${summary.paidCount} / ${summary.totalInstalments || "—"}`}
            sub={`${summary.completion}% complete`}
            icon={CheckCircle2}
            tone="emerald"
          />

          <StatCard
            label="Paid Amount"
            value={formatCurrency(summary.paidAmount)}
            sub={
              summary.firstPaidDate
                ? `${fmtDate(summary.firstPaidDate)} → ${fmtDate(summary.lastPaidDate)}`
                : "No payments yet"
            }
            icon={BadgeIndianRupee}
            tone="green"
          />

          <StatCard
            label="Remaining Amount"
            value={formatCurrency(summary.remainingAmount)}
            sub={`Total payable ${formatCurrency(summary.totalPayable)}`}
            icon={Wallet}
            tone="amber"
          />

          <StatCard
            label={summary.isCompleted ? "Status" : "Next Due"}
            value={
              summary.isCompleted
                ? "Completed"
                : summary.nextDueDate
                ? fmtDate(summary.nextDueDate)
                : "—"
            }
            sub={
              summary.isCompleted
                ? "All instalments paid"
                : summary.nextDueStatus === "overdue"
                ? "Already overdue"
                : summary.nextDueStatus === "today"
                ? "Due today"
                : "Upcoming instalment"
            }
            icon={CalendarClock}
            tone={nextTone}
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Overdue Amount"
            value={formatCurrency(summary.overdueAmount)}
            sub={`${summary.overdueCount} overdue instalment${summary.overdueCount === 1 ? "" : "s"}`}
            icon={AlertTriangle}
            tone="red"
          />

          <StatCard
            label="On-time / Late"
            value={`${summary.onTimeCount} / ${summary.lateCount}`}
            sub="Paid on or before due date / after"
            icon={Hourglass}
            tone="slate"
          />

          <StatCard
            label="Weight Accumulated"
            value={`${formatNumber(summary.paidWeight, 3)} g`}
            sub="Metal bought through instalments"
            icon={Scale}
            tone="amber"
          />

          <StatCard
            label="Average Rate"
            value={formatCurrency(summary.avgRate)}
            sub="Per gram (amount ÷ weight)"
            icon={Coins}
            tone="amber"
          />
        </div>

        {/* INFO SECTIONS */}

        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Section
            title="Passbook & Scheme"
            subtitle="Chit order details"
            icon={ClipboardList}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Order ID">
                #{passbook.id}
              </Field>

              <Field label="Passbook Number">
                {passbook.passbookNumber}
                {passbook.passbookSeries
                  ? ` (Series ${passbook.passbookSeries})`
                  : ""}
              </Field>

              <Field label="Scheme">
                {passbook.schemeName}
              </Field>

              <Field label="Metal & Purity">
                {[cap(passbook.metalType), passbook.purity]
                  .filter(Boolean)
                  .join(" · ")}
              </Field>

              <Field label="Sales Person">
                {passbook.salesPerson}
              </Field>

              <Field label="Payment Method">
                {passbook.paymentMethod}
              </Field>

              <Field label="Start Date">
                {passbook.startDate
                  ? fmtDate(passbook.startDate)
                  : "—"}
              </Field>

              <Field label="Instalment Amount">
                {formatCurrency(summary.instalmentAmount)}
              </Field>
            </div>
          </Section>

          <Section
            title="Payment Progress"
            subtitle="Schedule at a glance"
            icon={Layers}
          >
            <div className="mb-4">
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {summary.paidCount} of {summary.totalInstalments || "—"} instalments paid
                </span>

                <span className="font-semibold">
                  {summary.completion}%
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-green-700 transition-all dark:bg-emerald-500"
                  style={{
                    width: `${Math.min(100, summary.completion)}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Pending Instalments">
                {summary.pendingCount ?? "—"}
              </Field>

              <Field label="Due Now (reached, unpaid)">
                {summary.dueCount} · {formatCurrency(summary.dueAmount)}
              </Field>

              <Field label="Total Payable">
                {formatCurrency(summary.totalPayable)}
              </Field>

              <Field label="Last Paid On">
                {summary.lastPaidDate
                  ? fmtDate(summary.lastPaidDate)
                  : "—"}
              </Field>
            </div>

            <div className="mt-5 border-t border-gray-100 pt-4 dark:border-slate-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Closing Request
              </p>

              {closingRequest ? (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link
                    to={CHIT_CLOSING_DETAIL_PATH(closingRequest.id)}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-green-800 hover:underline dark:text-emerald-400"
                  >
                    <Receipt size={14} />
                    {closingRequest.refNo}
                  </Link>

                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge(
                      closingRequest.statusLabel
                    )}`}
                  >
                    {closingRequest.statusLabel}
                  </span>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-400">
                  No closing request for this passbook
                </p>
              )}
            </div>
          </Section>
        </div>

        {/* FILTER PANEL */}

        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">
          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Schedule Filters
              </h3>

              <p className="mt-1 text-xs text-gray-400">
                Filters apply to the schedule table and exports. The dashboard above always covers the whole passbook. Date range filters by due date.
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
              <label className={labelClass}>
                Search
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
                  placeholder="Collected by, method, amount, date..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>
                Due Date Range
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
                label="Payment Method"
                placeholder="All methods"
                options={methodOptions}
                value={selectedMethods}
                onChange={setSelectedMethods}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching instalments
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {/* DYNAMIC COLUMN SELECTOR */}

              <ColumnSelector
                title="Chit Pay Due Detail"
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
                    setExportDropdownOpen((p) => !p)
                  }
                  className="flex h-10 items-center gap-2 rounded-xl bg-green-800 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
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

        {/* SCHEDULE TABLE */}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Instalment Schedule
              </h3>

              <p className="mt-1 text-xs text-slate-400">
                Every instalment of this passbook in order, with its payment if made.
              </p>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} instalments displayed
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px]">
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
                          col.align === "right"
                            ? "text-right"
                            : ""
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
                      colSpan={Math.max(visibleColumns.length, 1)}
                      className="py-14 text-center"
                    >
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Loader2
                          size={26}
                          className="animate-spin text-green-700"
                        />

                        <span className="text-sm">
                          Loading schedule...
                        </span>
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
                        <Wallet size={30} />

                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No instalments found
                        </p>

                        {hasFilters ? (
                          <p className="text-xs">
                            Try changing your filters.
                          </p>
                        ) : null}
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
                  rows.map((r) => (
                    <tr
                      key={r.index}
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${
                            col.align === "right"
                              ? "text-right"
                              : ""
                          }`}
                        >
                          {col.render
                            ? col.render(r, {
                                page,
                                limit,
                                index: r.index,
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
          <p>Chit Pay Due Detail</p>

          <p>
            {passbook.passbookNumber || `#${passbook.id}`}
          </p>
        </div>
      </div>
    </div>
  );
}
