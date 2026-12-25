import { useEffect, useState, useRef, useCallback } from "react";
import {
  ArrowLeft, Search, Download, ChevronDown, FileText, Sheet, Printer,
  Loader2, X, RefreshCw, Coins, Wallet, BookOpen, CheckCircle2,
  CalendarClock, ExternalLink, Layers,
} from "lucide-react";

import { toast } from "sonner";
import { useNavigate, useParams, Link } from "react-router-dom";

import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

import {
  CUSTOMER_VIEW_PATH, StatCard, SortTh, nextSort,
  postReportApi, runExport, rangeLabel, fileStamp, fmtDate, fmtDateTime, toYMD,
  formatCurrency, formatNumber, fmtPhone, labelClass, inputClass, thClass, tdClass,
} from "./SaveReportShared";

import {
  CHIT_EMPTY_SUMMARY, PAY_METHOD_OPTIONS, METAL_OPTIONS, useSchemeOptions,
} from "./ChitReportShared";

import { ColumnSelector, useColumnPrefs, buildExport } from "./ReportColumnSelector";

const REPORT_KEY = "chit-customer-detail";

// Helper to safely format paymentMode (which is an object from backend)
const formatPaymentMode = (pm) => {
  if (!pm) return "";
  if (typeof pm === "string") return pm;
  if (typeof pm === "object") {
    if (pm.mode && pm.utr) return `${pm.mode.toUpperCase()} · ${pm.utr}`;
    if (pm.mode && pm.receipt_no) return `${pm.mode.toUpperCase()} · ${pm.receipt_no}`;
    if (pm.mode && pm.gateway) return `${pm.mode.toUpperCase()} · ${pm.gateway}`;
    return pm.mode || pm.utr || pm.receipt_no || "";
  }
  return String(pm);
};

const passbookOf = (t) =>
  t.passbookSeries ? `${t.passbookSeries}-${t.passbookNumber}` : t.passbookNumber || "";

// --------------------------------------------------
// COLUMN DEFINITIONS for the installment payments table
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
    id: "passbook",
    label: "Passbook No",
    render: (t) => (
      <span className="font-semibold text-green-800 dark:text-emerald-400">
        {passbookOf(t) || "—"}
      </span>
    ),
    export: [{ label: "Passbook No", width: 18, value: (t) => passbookOf(t) || "-" }],
  },
  {
    id: "scheme",
    label: "Scheme",
    render: (t) => (
      <span className="font-medium text-slate-800 dark:text-slate-200">
        {t.schemeName || "—"}
      </span>
    ),
    export: [{ label: "Scheme Name", width: 24, value: (t) => t.schemeName || "-" }],
  },
  {
    id: "metal",
    label: "Metal",
    render: (t) => (
      <span className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
        {t.metalType || "—"}
      </span>
    ),
    export: [{ label: "Metal", width: 12, value: (t) => (t.metalType ? t.metalType.toUpperCase() : "-") }],
  },
  {
    id: "amount",
    label: "Amount Paid",
    sortField: "amount",
    align: "right",
    render: (t) => (
      <span className="font-bold text-green-800 dark:text-emerald-400">
        {formatCurrency(t.amount)}
      </span>
    ),
    export: [
      { label: "Installment (Rs.)", width: 18, money: true, value: (t) => Number(t.amount) || 0 },
    ],
  },
  {
    id: "weight",
    label: "Weight (g)",
    sortField: "weight",
    align: "right",
    render: (t) => (
      <span className="font-medium text-amber-700 dark:text-amber-400">
        {formatNumber(t.weight, 3)} g
      </span>
    ),
    export: [{ label: "Weight Saved (g)", width: 16, value: (t) => Number(t.weight) || 0 }],
  },
  {
    id: "rate",
    label: "Rate",
    sortField: "todayRate",
    align: "right",
    render: (t) => <span className="font-medium">{formatCurrency(t.todayRate)}</span>,
    export: [{ label: "Rate (Rs.)", width: 16, money: true, value: (t) => Number(t.todayRate) || 0 }],
  },
  {
    id: "paymentDetails",
    label: "Payment Details",
    render: (t) => {
      const modeText = formatPaymentMode(t.paymentMode);
      return (
        <>
          <span className="inline-block rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {t.paymentMethod || "—"}
          </span>
          {modeText && (
            <p className="mt-1 text-[11px] font-mono text-slate-400">{modeText}</p>
          )}
        </>
      );
    },
    export: [
      { label: "Payment Method", width: 16, value: (t) => t.paymentMethod || "-" },
      { label: "Payment Mode", width: 18, value: (t) => formatPaymentMode(t.paymentMode) || "-" },
    ],
  },
  {
    id: "collectedBy",
    label: "Collected By",
    render: (t) => (
      <span className="text-xs text-slate-600 dark:text-slate-300">{t.collectedBy || "—"}</span>
    ),
    export: [{ label: "Collected By", width: 18, value: (t) => t.collectedBy || "-" }],
  },
  {
    id: "salesPerson",
    label: "Sales Person",
    render: (t) => (
      <span className="text-xs text-slate-600 dark:text-slate-300">{t.salesPerson || "—"}</span>
    ),
    export: [{ label: "Sales Person", width: 18, value: (t) => t.salesPerson || "-" }],
  },
  {
    id: "dueDate",
    label: "Due Date",
    sortField: "dueDate",
    render: (t) => (
      <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
        {t.dueDate ? fmtDate(t.dueDate) : "—"}
      </span>
    ),
    export: [{ label: "Due Date", width: 16, value: (t) => (t.dueDate ? fmtDate(t.dueDate) : "-") }],
  },
  {
    id: "paidDate",
    label: "Paid Date & Time",
    sortField: "paidDate",
    render: (t) => (
      <>
        <p className="whitespace-nowrap font-medium">{t.paidDate ? fmtDate(t.paidDate) : "—"}</p>
        {t.paidTime && <p className="text-[11px] text-slate-400">{t.paidTime}</p>}
      </>
    ),
    export: [
      {
        label: "Paid Date",
        width: 22,
        value: (t) =>
          t.paidDate ? `${fmtDate(t.paidDate)}${t.paidTime ? " " + t.paidTime : ""}` : "-",
      },
    ],
  },
];

export default function ChitCustomerReportDetail() {
  const navigate = useNavigate();
  const params = useParams();
  // Supports both /customer/:userId or /customer/:id
  const userId = params.userId || params.id || params.customerId;
  const schemeOptions = useSchemeOptions(navigate);

  // Column preferences
  const { prefs, visibleColumns, saveColumns, resetColumns, saving, canSaveAll } =
    useColumnPrefs(REPORT_KEY, COLUMNS, navigate);

  // Data
  const [customer, setCustomer] = useState(null);
  const [chits, setChits] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(CHIT_EMPTY_SUMMARY);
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
  const [selectedSchemes, setSelectedSchemes] = useState([]);
  const [selectedMethods, setSelectedMethods] = useState([]);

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
      scheme_ids: selectedSchemes,
      payment_method: selectedMethods.join(","),
      date_from: toYMD(dateRange.from) || "",
      date_to: toYMD(dateRange.to) || "",
      sortField,
      sortOrder,
    }),
    [
      userId, search, selectedMetals, selectedSchemes, selectedMethods,
      dateRange, sortField, sortOrder,
    ]
  );

  const fetchDetail = useCallback(async () => {
    if (!userId) return;
    const currentRequest = ++requestIdRef.current;
    setLoading(true);

    try {
      const response = await postReportApi(
        "chit-report/customer-detail",
        { page, limit, ...getFilterPayload() },
        navigate
      );

      if (currentRequest !== requestIdRef.current || !response) return;
      if (!response.success) throw new Error(response.message || "Failed to load customer details");

      setCustomer(response.customer || null);
      setChits(response.chits || []);
      setTransactions(response.data || []);
      setSummary({ ...CHIT_EMPTY_SUMMARY, ...(response.summary || {}) });
      setTotalCount(Number(response.totalCount) || 0);
      setTotalPages(Math.max(1, Number(response.totalPages) || 1));
    } catch (error) {
      if (currentRequest === requestIdRef.current) {
        console.error("Chit Customer Detail Error:", error);
        toast.error(error.message || "Unable to load chit customer report");
        setTransactions([]);
      }
    } finally {
      if (currentRequest === requestIdRef.current) setLoading(false);
    }
  }, [userId, page, limit, navigate, getFilterPayload]);

  useEffect(() => {
    fetchDetail();
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchDetail]);

  useEffect(() => {
    setPage(1);
  }, [
    search, dateRange, selectedMetals, selectedSchemes, selectedMethods,
    limit, sortField, sortOrder,
  ]);

  const handleSort = (field) => {
    const [f, o] = nextSort(sortField, sortOrder, field);
    setSortField(f);
    setSortOrder(o);
  };

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedMetals([]);
    setSelectedSchemes([]);
    setSelectedMethods([]);
    setSortField("");
    setSortOrder("");
    setPage(1);
  };

  const hasFilters =
    search || dateRange.from || dateRange.to || selectedMetals.length ||
    selectedSchemes.length || selectedMethods.length;

  // --------------------------------------------------
  // EXPORT (uses the visible columns, in the saved order)
  // --------------------------------------------------

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);

    try {
      const response = await postReportApi(
        "chit-report/customer-detail",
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
      const s = response.summary || CHIT_EMPTY_SUMMARY;

      const { head, rows: exportRows, moneyCols, colWidths } = buildExport(visibleColumns, list);

      if (!head.length) {
        toast.info("Select at least one exportable column");
        return;
      }

      runExport({
        type,
        title: "CHIT CUSTOMER INSTALLMENTS REPORT",
        meta: [
          `Customer: ${c.fullName || "-"} (${c.customerId || "-"})   |   Mobile: ${fmtPhone(c, "-")}   |   Email: ${c.email || "-"}`,
          `Date Range: ${rangeLabel(dateRange)}`,
          `Generated on: ${fmtDateTime(new Date())}`,
          `Total Installments: ${list.length}   |   Enrolled Chits: ${s.enrolledChits || chits.length}`,
          `Total Paid: Rs. ${formatNumber(s.paidAmount, 2)}   |   Gold Saved: ${formatNumber(s.goldGrams, 3)} g   |   Silver Saved: ${formatNumber(s.silverGrams, 3)} g`,
        ],
        head,
        rows: exportRows,
        moneyCols,
        colWidths,
        sheetName: "Chit Installments",
        fileName: `Chit_Customer_${c.customerId || userId}_${fileStamp(dateRange)}`,
      });

      if (type !== "print") toast.success(`${list.length} installment records exported successfully`);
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
            <h2 className="text-2xl font-bold text-green-800 dark:text-emerald-400 sm:text-3xl">
              {customer?.fullName || "Customer"} · Chit Report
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
            Back to Customer List
          </button>
        </div>

        {/* DASHBOARD CARDS */}
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Enrolled Chits"
            value={Number(summary.enrolledChits).toLocaleString("en-IN")}
            sub="Active chit accounts"
            icon={BookOpen}
            tone="green"
          />
          <StatCard
            label="Total Paid Amount"
            value={formatCurrency(summary.paidAmount)}
            sub={`Avg installment ${formatCurrency(summary.averageInstallment)}`}
            icon={Wallet}
            tone="green"
          />
          <StatCard
            label="Gold Saved"
            value={`${formatNumber(summary.goldGrams, 3)} g`}
            sub={`${formatCurrency(summary.goldAmount)} paid`}
            icon={Coins}
            tone="amber"
          />
          <StatCard
            label="Silver Saved"
            value={`${formatNumber(summary.silverGrams, 3)} g`}
            sub={`${formatCurrency(summary.silverAmount)} paid`}
            icon={Coins}
            tone="slate"
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Paid Installments"
            value={Number(summary.paidInstallments).toLocaleString("en-IN")}
            sub="Successful payments"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            label="Last Payment"
            value={summary.lastPaymentAt ? fmtDate(summary.lastPaymentAt) : "—"}
            sub={summary.firstPaymentAt ? `First payment: ${fmtDate(summary.firstPaymentAt)}` : ""}
            icon={CalendarClock}
            tone="slate"
          />
        </div>

        {/* ENROLLED CHIT ACCOUNTS TABLE */}
        {chits.length > 0 && (
          <div className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <Layers size={18} className="text-green-800 dark:text-emerald-400" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Enrolled Chit Accounts ({chits.length})
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead className="bg-gray-50 text-xs uppercase tracking-wider text-slate-500 dark:bg-[#1c1f2b] dark:text-slate-400">
                  <tr>
                    <th className={thClass}>Passbook No</th>
                    <th className={thClass}>Scheme & Metal</th>
                    <th className={`${thClass} text-right`}>Monthly Installment</th>
                    <th className={`${thClass} text-right`}>Total Payable</th>
                    <th className={`${thClass} text-center`}>Paid Installments</th>
                    <th className={`${thClass} text-right`}>Total Paid</th>
                    <th className={`${thClass} text-right`}>Weight Saved</th>
                    <th className={thClass}>Sales Person</th>
                    <th className={thClass}>Last Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {chits.map((chit) => (
                    <tr
                      key={chit.id}
                      className="transition hover:bg-green-50/40 dark:hover:bg-[#1c1f2b]"
                    >
                      <td className={tdClass}>
                        <span className="font-semibold text-green-800 dark:text-emerald-400">
                          {chit.passbookSeries ? `${chit.passbookSeries}-${chit.passbookNumber}` : chit.passbookNumber || "—"}
                        </span>
                        {chit.startDate && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            Started: {fmtDate(chit.startDate)}
                          </p>
                        )}
                      </td>
                      <td className={tdClass}>
                        <p className="font-medium text-slate-800 dark:text-slate-100">
                          {chit.schemeName || "—"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {chit.metalType ? chit.metalType.toUpperCase() : ""}
                          {chit.purity ? ` · ${chit.purity}` : ""}
                        </p>
                      </td>
                      <td className={`${tdClass} text-right font-medium`}>
                        {formatCurrency(chit.instalmentAmount)}
                      </td>
                      <td className={`${tdClass} text-right font-medium text-slate-600 dark:text-slate-300`}>
                        {formatCurrency(chit.totalPayable)}
                      </td>
                      <td className={`${tdClass} text-center`}>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          {chit.paidInstallments} paid
                        </span>
                      </td>
                      <td className={`${tdClass} text-right font-bold text-green-800 dark:text-emerald-400`}>
                        {formatCurrency(chit.paidAmount)}
                      </td>
                      <td className={`${tdClass} text-right font-medium text-amber-700 dark:text-amber-400`}>
                        {formatNumber(chit.paidWeight, 3)} g
                      </td>
                      <td className={tdClass}>
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          {chit.salesPerson || "—"}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                          {chit.lastPaymentAt ? fmtDate(chit.lastPaymentAt) : "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FILTERS */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#1c1f2b] sm:p-5">
          <div className="mb-5 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-base font-bold text-gray-800 dark:text-slate-100">
                Installment Filters
              </h3>
              <p className="mt-1 text-xs text-gray-400">
                Filters apply to this customer's summary, installment transactions and exports.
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
                  placeholder="Passbook no, salesperson..."
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Payment Date Range</label>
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
                label="Payment Method"
                placeholder="Choose methods"
                options={PAY_METHOD_OPTIONS}
                value={selectedMethods}
                onChange={setSelectedMethods}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 dark:border-slate-700">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {totalCount.toLocaleString("en-IN")} matching installment payments
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ColumnSelector
                title="Chit Installments"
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

        {/* TRANSACTIONS TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Installment Payment Records
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Detailed transaction log for this customer's chit installments
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {transactions.length} records displayed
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
                        <span className="text-sm">Loading installments...</span>
                      </div>
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-16 text-center">
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <CheckCircle2 size={32} />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          No installment transactions found
                        </p>
                        <p className="text-xs">Try changing your filters.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx, index) => (
                    <tr
                      key={tx.id}
                      className="border-t border-slate-100 transition hover:bg-green-50/50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.id}
                          className={`${tdClass} ${col.align === "right" ? "text-right" : ""}`}
                        >
                          {col.render(tx, { page, limit, index })}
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
          <p>Chit Report · Customer Installment Details</p>
          <p>{customer?.customerId || ""}</p>
        </div>
      </div>
    </div>
  );
}