import { useEffect, useState, useCallback, useRef } from "react";
import {
  ArrowLeft, Loader2, RefreshCw, ExternalLink, Wallet, TrendingUp, Gift,
  Receipt, Layers, ClipboardList, CalendarClock, Search, X, Download,
  ChevronDown, FileText, Sheet, Printer, CheckCircle2, Clock, Scale, Coins,
  BadgeIndianRupee, GitCompareArrows,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, useParams, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH, StatCard, SortTh, nextSort, badge, cap, postReportApi,
  runExport, rangeLabel, fileStamp, fmtDate, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import { ColumnSelector, useColumnPrefs, buildExport } from "./ReportColumnSelector";

const REPORT_KEY = "chit-closing-detail";

// --------------------------------------------------
// CONSTANTS & HELPERS
// --------------------------------------------------

// "created" etc. come from the API as text "YYYY-MM-DD HH:MM:SS"
const fmtStamp = (value) => {
  if (!value) return "—";
  const out = fmtDateTime(String(value).replace(" ", "T"));
  return out === "—" ? String(value) : out;
};

const diffTone = (value) => {
  const n = Number(value) || 0;
  if (n > 0) return "emerald";
  if (n < 0) return "red";
  return "slate";
};

// values match what the API stores: cash / ZERO (manual) / ONE (automatic)
const PAYMENT_METHOD_OPTIONS = [
  { label: "Cash", value: "cash" },
  { label: "Manual", value: "ZERO" },
  { label: "Automatic", value: "ONE" },
];

const EMPTY_SUMMARY = {
  count: 0, amount: 0, weight: 0, avgRate: 0, avgInstalment: 0,
  onTimeCount: 0, lateCount: 0, firstPaymentAt: "", lastPaymentAt: "", methodMix: [],
};

const timingText = (t) =>
  t.isLate ? `Late by ${t.lateDays} day${t.lateDays === 1 ? "" : "s"}` : "On time";

// --------------------------------------------------
// COLUMN DEFINITIONS for the instalment payments table
// (add / remove columns here, no API change needed)
// --------------------------------------------------

const COLUMNS = [
  {
    id: "sno",
    label: "S.No",
    render: (t, x) => (x.page - 1) * x.limit + x.index + 1,
    export: [{ label: "S.No", width: 7, value: (t, i) => i + 1 }],
  },
  {
    id: "dueDate",
    label: "Due Date",
    sortField: "dueDate",
    render: (t) => (t.dueDate ? fmtDate(t.dueDate) : "—"),
    export: [{ label: "Due Date", width: 14, value: (t) => t.dueDate || "-" }],
  },
  {
    id: "paidDate",
    label: "Paid Date",
    sortField: "paidDate",
    render: (t) => (t.paidDate ? fmtDate(t.paidDate) : "—"),
    export: [{ label: "Paid Date", width: 14, value: (t) => t.paidDate || "-" }],
  },
  {
    id: "amount",
    label: "Amount",
    sortField: "amount",
    align: "right",
    render: (t) => (
      <span className="font-bold text-green-800 dark:text-emerald-400">
        {formatCurrency(t.amount)}
      </span>
    ),
    export: [{ label: "Amount", width: 16, money: true, value: (t) => Number(t.amount) || 0 }],
  },
  {
    id: "weight",
    label: "Weight",
    sortField: "weight",
    align: "right",
    render: (t) => `${formatNumber(t.weight, 3)} g`,
    export: [{ label: "Weight (g)", width: 14, value: (t) => Number(t.weight) || 0 }],
  },
  {
    id: "rate",
    label: "Rate",
    sortField: "todayRate",
    align: "right",
    render: (t) => formatCurrency(t.todayRate),
    export: [{ label: "Rate", width: 14, money: true, value: (t) => Number(t.todayRate) || 0 }],
  },
  {
    id: "paymentMethod",
    label: "Payment Method",
    sortField: "paymentMethod",
    render: (t) => (
      <span className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {t.paymentLabel || "—"}
      </span>
    ),
    export: [{ label: "Payment Method", width: 18, value: (t) => t.paymentLabel || "-" }],
  },
  {
    id: "collectedBy",
    label: "Collected By",
    sortField: "collectedBy",
    render: (t) => t.collectedBy || "—",
    export: [{ label: "Collected By", width: 22, value: (t) => t.collectedBy || "-" }],
  },
  {
    id: "timing",
    label: "Timing",
    render: (t) =>
      t.isLate ? (
        <span className="inline-flex whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          Late · {t.lateDays}d
        </span>
      ) : (
        <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          On time
        </span>
      ),
    export: [{ label: "Timing", width: 16, value: (t) => timingText(t) }],
  },
];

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
          <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">{title}</h3>
          {subtitle ? <p className="text-xs text-gray-400">{subtitle}</p> : null}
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
        {children === undefined || children === null || children === "" ? "—" : children}
      </div>
    </div>
  );
}

export default function ChitClosingDetail() {
  const navigate = useNavigate();
  const params = useParams();

  // Works whatever the route param is called (:id, :requestId, :closingId ...)
  const rawId =
    params.id ?? params.requestId ?? params.closingId ?? Object.values(params)[0];
  const requestId = parseInt(rawId, 10);

  // Column preferences (must stay above the early returns below)
  const { prefs, visibleColumns, saveColumns, resetColumns, saving, canSaveAll } =
    useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [data, setData] = useState(null);
  const [order, setOrder] = useState(null);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [overall, setOverall] = useState({ count: 0, amount: 0 });
  const [collectorOptions, setCollectorOptions] = useState([]);
  const [loading, setLoading] = useState(true); // true so we never flash "not found" before the first fetch
  const [exporting, setExporting] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Filters (instalment payments)
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedMethods, setSelectedMethods] = useState([]);
  const [selectedCollectors, setSelectedCollectors] = useState([]);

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
      payment_methods: selectedMethods,
      collected_by: selectedCollectors,
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [search, selectedMethods, selectedCollectors, dateRange, sortField, sortOrder]
  );

  const fetchDetail = useCallback(async () => {
    if (!Number.isInteger(requestId) || requestId <= 0) {
      console.error("Chit Closing Detail: invalid id from route params", params);
      toast.error("Invalid closing request id in the URL");
      setData(null);
      setLoading(false);
      return;
    }

    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "chit-closing/detail",
        { id: requestId, page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;
      if (!response.success) throw new Error(response.message || "Failed to load closing request");

      const inst = response.installments;

      setData(response.data || null);
      setOrder(response.order || null);
      setRows(inst?.list || []);
      setSummary({ ...EMPTY_SUMMARY, ...(inst?.summary || {}) });
      setOverall(inst?.overall || { count: 0, amount: 0 });
      setCollectorOptions(inst?.filterOptions?.collectors || []);
      setTotalCount(Number(inst?.totalCount) || 0);
      setTotalPages(Math.max(1, Number(inst?.totalPages) || 1));
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Chit Closing Detail:", error);
        toast.error(error.message || "Unable to load closing request");
        setData(null);
      }
    } finally {
      if (currentRequest === requestIdRef.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, page, limit, navigate, getFilterPayload]);

  useEffect(() => {
    fetchDetail();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchDetail]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [search, dateRange, selectedMethods, selectedCollectors, limit, sortField, sortOrder]);

  const handleSort = (field) => {
    const [f, o] = nextSort(sortField, sortOrder, field);
    setSortField(f);
    setSortOrder(o);
  };

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedMethods([]);
    setSelectedCollectors([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search || dateRange.from || dateRange.to ||
    selectedMethods.length || selectedCollectors.length;

  // --------------------------------------------------
  // EXPORT (uses the visible columns, in the saved order)
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "chit-closing/detail",
        { id: requestId, all: true, ...getFilterPayload() },
        navigate
      );

      if (!response) return;
      if (!response.success) throw new Error(response.message || "Export failed");

      const list = response.installments?.list || [];

      if (!list.length) {
        toast.info("No records available for export");
        return;
      }

      const s = { ...EMPTY_SUMMARY, ...(response.installments?.summary || {}) };

      const { head, rows: exportRows, moneyCols, colWidths } = buildExport(visibleColumns, list);

      if (!head.length) {
        toast.info("Select at least one exportable column");
        return;
      }

      runExport({
        type,
        title: `CHIT CLOSING - INSTALMENT PAYMENTS (${data?.refNo || `#${data?.id}`})`,
        meta: [
          `Customer: ${data?.fullName || "-"} (${data?.customerId || "-"})   |   Passbook: ${data?.passbookNumber || "-"}   |   Scheme: ${data?.schemeName || "-"}`,
          `Paid Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Payments: ${s.count}   |   On time: ${s.onTimeCount}   |   Late: ${s.lateCount}`,
          `Total Paid: Rs. ${formatNumber(s.amount, 2)}   |   Weight: ${formatNumber(s.weight, 3)} g   |   Avg Rate: Rs. ${formatNumber(s.avgRate, 2)}`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "Instalments",
        fileName: `Chit_Closing_${data?.refNo || data?.id}_Instalments_${fileStamp(dateRange)}`,
      });

      if (type !== "print") toast.success(`${list.length} records exported successfully`);
    } catch (error) {
      console.error("Chit closing instalment export error:", error);
      toast.error(error.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading && !data) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 size={28} className="animate-spin text-green-700" />
          <span className="text-sm">Loading closing request...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 p-6 text-slate-400">
        <ClipboardList size={36} />
        <p className="font-semibold text-slate-600 dark:text-slate-300">
          Closing request not found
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
  // UI
  // --------------------------------------------------

  const exportItem =
    "flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]";

  // request's paid amount vs the real sum of all instalment payments
  const reconcileDiff = Number(data.paidAmount) - Number(overall.amount || 0);
  const reconcileOk = Math.abs(reconcileDiff) < 0.01;

  const mixText = summary.methodMix.length
    ? summary.methodMix.map((m) => `${m.label} ${m.count}`).join(" · ")
    : "No payments";

  return (
    <div className="min-h-screen w-full p-4 text-slate-800 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[1800px]">
        {/* HEADER */}
        <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
                Closing Request {data.refNo || `#${data.id}`}
              </h2>
              <span
                className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${badge(
                  data.statusLabel
                )}`}
              >
                {data.statusLabel}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-400 dark:text-slate-400">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {data.fullName || "Customer"}
              </span>
              {data.customerId ? <span>{data.customerId}</span> : null}
              {fmtPhone(data) ? <span>{fmtPhone(data)}</span> : null}
              {data.email ? <span>{data.email}</span> : null}

              {data.userId ? (
                <Link
                  to={CUSTOMER_VIEW_PATH(data.userId)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                >
                  Open customer profile <ExternalLink size={13} />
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
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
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

        {/* REQUEST AMOUNT CARDS */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Paid Amount"
            value={formatCurrency(data.paidAmount)}
            sub={`${data.renewalCount} renewal${data.renewalCount === 1 ? "" : "s"} linked`}
            icon={Wallet}
            tone="green"
          />
          <StatCard
            label="Closing Amount"
            value={formatCurrency(data.closingAmount)}
            sub="Amount settled on closing"
            icon={TrendingUp}
            tone="amber"
          />
          <StatCard
            label="Difference"
            value={formatCurrency(data.difference)}
            sub="Closing amount − paid amount"
            icon={Layers}
            tone={diffTone(data.difference)}
          />
          <StatCard
            label="Benefit Weight"
            value={data.applyBenefits ? `${formatNumber(data.benefitWeight, 3)} g` : "Not applied"}
            sub={
              data.applyBenefits
                ? `Wastage discount ${formatCurrency(data.benefitWastageDiscount)}`
                : "Benefits were not applied"
            }
            icon={Gift}
            tone="slate"
          />
        </div>

        {/* INFO SECTIONS */}
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Section title="Passbook & Scheme" subtitle="Chit order this request belongs to" icon={ClipboardList}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Order ID">#{data.orderId ?? "—"}</Field>
              <Field label="Passbook Number">
                {data.passbookNumber}
                {data.passbookSeries ? ` (Series ${data.passbookSeries})` : ""}
              </Field>
              <Field label="Scheme">{data.schemeName}</Field>
              <Field label="Metal & Purity">
                {[cap(data.metalType), data.purity].filter(Boolean).join(" · ")}
              </Field>
              <Field label="Sales Person">{order?.salesPerson}</Field>
              <Field label="Payment Method">{order?.paymentMethod}</Field>
              <Field label="Instalment Amount">
                {order ? formatCurrency(order.instalmentAmount) : "—"}
              </Field>
              <Field label="Total Payable">
                {order ? formatCurrency(order.totalPayable) : "—"}
              </Field>
              <Field label="Start Date">{order?.startDate ? fmtDate(order.startDate) : "—"}</Field>
            </div>
          </Section>

          <Section title="Closing Details" subtitle="Request, bill and benefits" icon={Receipt}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Reference No">{data.refNo}</Field>
              <Field label="Requested On">{fmtStamp(data.created)}</Field>
              <Field label="Bill No">{data.billNo}</Field>
              <Field label="Bill Date">{data.billDate}</Field>
              <Field label="Bill Branch">{data.billBranch}</Field>
              <Field label="Bill Created">{data.billCreated ? fmtStamp(data.billCreated) : "—"}</Field>
              <Field label="Sales Order ID">{data.salesOrderId}</Field>
              <Field label="Employee ID">{data.employeeId}</Field>
              <Field label="Apply Benefits">{data.applyBenefits ? "Yes" : "No"}</Field>
              <Field label="Renewal IDs">
                {data.renewalIds?.length ? data.renewalIds.join(", ") : "—"}
              </Field>
            </div>

            {(data.summary || data.notes || data.benefitsNotes) && (
              <div className="mt-5 space-y-4 border-t border-gray-100 pt-4 dark:border-slate-700">
                {data.summary ? <Field label="Summary">{data.summary}</Field> : null}
                {data.notes ? <Field label="Notes">{data.notes}</Field> : null}
                {data.benefitsNotes ? <Field label="Benefit Notes">{data.benefitsNotes}</Field> : null}
              </div>
            )}
          </Section>
        </div>

        {/* INSTALMENT DASHBOARD */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Payments Made"
            value={Number(summary.count).toLocaleString("en-IN")}
            sub={mixText}
            icon={ClipboardList}
            tone="green"
          />
          <StatCard
            label="Total Paid"
            value={formatCurrency(summary.amount)}
            sub={
              summary.firstPaymentAt
                ? `${fmtDate(summary.firstPaymentAt)} → ${fmtDate(summary.lastPaymentAt)}`
                : "Based on selected filters"
            }
            icon={BadgeIndianRupee}
            tone="green"
          />
          <StatCard
            label="Weight Accumulated"
            value={`${formatNumber(summary.weight, 3)} g`}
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

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="On-time Payments"
            value={Number(summary.onTimeCount).toLocaleString("en-IN")}
            sub="Paid on or before the due date"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label="Late Payments"
            value={Number(summary.lateCount).toLocaleString("en-IN")}
            sub="Paid after the due date"
            icon={Clock}
            tone="red"
          />
          <StatCard
            label="Average Instalment"
            value={formatCurrency(summary.avgInstalment)}
            sub={order ? `Scheme instalment ${formatCurrency(order.instalmentAmount)}` : ""}
            icon={TrendingUp}
            tone="slate"
          />
          <StatCard
            label="Request vs Payments"
            value={reconcileOk ? "Matches" : formatCurrency(reconcileDiff)}
            sub={`Request ${formatCurrency(data.paidAmount)} · Payments ${formatCurrency(overall.amount)}`}
            icon={GitCompareArrows}
            tone={reconcileOk ? "emerald" : "amber"}
          />
        </div>

        {/* FILTER PANEL */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">
          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Instalment Filters
              </h3>
              <p className="mt-1 text-xs text-gray-400">
                Filters apply to the payments dashboard, the table and exports. Date range filters by paid date.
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
                  placeholder="Collected by, method, amount, date..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Paid Date Range</label>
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
                label="Payment Method"
                placeholder="All methods"
                options={PAYMENT_METHOD_OPTIONS}
                value={selectedMethods}
                onChange={setSelectedMethods}
              />
            </div>

            <div>
              <MultiSelectDropdown
                label="Collected By"
                placeholder="All collectors"
                options={collectorOptions}
                value={selectedCollectors}
                onChange={setSelectedCollectors}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching payments
              {overall.count ? ` of ${overall.count.toLocaleString("en-IN")}` : ""}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ColumnSelector
                title="Instalment Payments"
                columns={COLUMNS}
                prefs={prefs}
                onSave={saveColumns}
                onReset={resetColumns}
                saving={saving}
                canSaveAll={canSaveAll}
              />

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

        {/* INSTALMENTS TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Instalment Payments
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Every payment made on this passbook, latest paid first by default.
              </p>
            </div>
            <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <CalendarClock size={13} />
              {rows.length} payments displayed
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px]">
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
                    <td colSpan={visibleColumns.length} className="py-14 text-center">
                      <div className="flex flex-col items-center gap-3 text-slate-400">
                        <Loader2 size={26} className="animate-spin text-green-700" />
                        <span className="text-sm">Loading payments...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-14 text-center">
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Wallet size={30} />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No instalment payments found
                        </p>
                        {hasFilters ? <p className="text-xs">Try changing your filters.</p> : null}
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((t, index) => (
                    <tr
                      key={t.id}
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(t, { page, limit, index })}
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
          <p>Chit Closing Request</p>
          <p>{data.refNo || `#${data.id}`}</p>
        </div>
      </div>
    </div>
  );
}