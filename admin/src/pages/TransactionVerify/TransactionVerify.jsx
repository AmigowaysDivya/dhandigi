import { formatSystemDate } from "@/utils/commonfunctions";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";

// ==========================================
// CONSTANTS
// ==========================================

const TABS = [
  { key: "digigold", label: "DigiGold / Silver" },
  { key: "sip", label: "SIP" },
  { key: "chit", label: "Chit" },
];

const ORDER_TYPES = {
  digigold: [
    { key: "single", label: "Single Order" },
    { key: "bulk", label: "Bulk Check" },
  ],
  sip: [
    { key: "bulk", label: "Bulk Check" },
    { key: "autopay", label: "Autopay" },
  ],
  chit: [
    { key: "bulk", label: "Bulk Check" },
    { key: "autopay", label: "Autopay" },
  ],
};

const SEARCH_BY = [
  { key: "order_no", label: "Order No", placeholder: "e.g. DGS281026-1470" },
  { key: "utr", label: "UTR", placeholder: "12-digit UTR" },
  { key: "transaction_id", label: "Transaction ID", placeholder: "PhonePe transaction ID" },
];

const RESULT_STATUSES = [
  { value: "reconciled", label: "Reconciled", cls: "bg-green-50 border-green-200 text-green-700" },
  { value: "bulk_reconciled", label: "Bulk Reconciled", cls: "bg-green-50 border-green-200 text-green-700" },
  { value: "sip_bulk_reconciled", label: "SIP Reconciled", cls: "bg-green-50 border-green-200 text-green-700" },
  { value: "chit_bulk_reconciled", label: "Chit Reconciled", cls: "bg-green-50 border-green-200 text-green-700" },
  { value: "already_paid", label: "Already paid", cls: "bg-blue-50 border-blue-200 text-blue-700" },
  { value: "not_completed", label: "Not completed", cls: "bg-amber-50 border-amber-200 text-amber-700" },
  { value: "amount_mismatch", label: "Amount mismatch", cls: "bg-red-50 border-red-200 text-red-700" },
  { value: "not_found", label: "Not found", cls: "bg-gray-100 border-gray-200 text-gray-600" },
  { value: "error", label: "Error", cls: "bg-red-50 border-red-200 text-red-700" },
];

const statusMeta = (v) =>
  RESULT_STATUSES.find((s) => s.value === v) || RESULT_STATUSES[RESULT_STATUSES.length - 1];

const inputCls =
  "w-full h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/10";

// ==========================================
// HELPERS
// ==========================================

const formatDateTime = (iso) =>
  formatSystemDate(iso, "-");

const inr = (v) =>
  v === null || v === undefined || v === ""
    ? "-"
    : `₹${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const grams = (v) =>
  v === null || v === undefined || v === "" ? "-" : `${Number(v).toFixed(4)} g`;

async function api(path, body, navigate) {
  const token = localStorage.getItem("token");
  if (!token) {
    toast("Token has expired");
    navigate("/login");
    return null;
  }
  const response = await fetch(GetbaseUrl_Url(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body || {}),
  });
  return response.json();
}

// ==========================================
// SINGLE ORDER RESULT PANEL
// ==========================================

function ResultPanel({ result, onDismiss }) {
  const ok = result.ok;
  const d = result.data;

  const rows = d
    ? [
        ["Order No", d.order_no],
        ["User ID", d.user_id],
        ["Metal", d.metal_type],
        ["Quantity credited", grams(d.gold_grams)],
        ["Amount", inr(d.amount)],
        ["Total (with GST)", inr(d.total_amount)],
        ["Transaction ID", d.txn_id],
        ["UTR", d.utr || "-"],
        ["New balance", grams(d.new_gold_balance)],
      ]
    : result.order_no
    ? [["Order No", result.order_no]]
    : [];

  return (
    <div className={`mt-5 rounded-xl border px-5 py-4 ${ok ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`font-semibold ${ok ? "text-green-800" : "text-red-800"}`}>
            {ok ? "Reconcile finished" : "Reconcile did not complete"}
          </p>
          <p className={`mt-0.5 text-sm ${ok ? "text-green-700" : "text-red-700"}`}>{result.message}</p>
        </div>
        <button type="button" onClick={onDismiss} className="text-xl leading-none text-gray-400 hover:text-gray-700">×</button>
      </div>
      {rows.length > 0 && (
        <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-black/5 pb-1.5 text-sm">
              <dt className="text-gray-500">{k}</dt>
              <dd className="font-medium text-gray-800 break-all text-right">{v ?? "-"}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

// ==========================================
// BULK RESULT PANEL
// ==========================================

function BulkResultPanel({ result, endpoint, navigate, onDone, onDismiss }) {
  const s = result.summary || {};
  const [expanded, setExpanded] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [fixResult, setFixResult] = useState(null);

  const handleFixAll = async () => {
    const confirmed = window.confirm(
      `This will fix ${s.mismatchFound ?? s.completed ?? 0} order(s) in the database.\n\nAre you sure?`
    );
    if (!confirmed) return;

    try {
      setFixing(true);
      const data = await api(endpoint, {
        from: result.summary?.dateRange?.from,
        to: result.summary?.dateRange?.to,
        dryRun: false,
        limit: 200,
      }, navigate);

      if (!data) return;

      if (data.success) {
        setFixResult(data);
        toast.success(`Fixed ${data.summary?.autoFixed ?? 0} order(s) successfully`);
        onDone();
      } else {
        toast.error(data.message || "Fix failed");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setFixing(false);
    }
  };

  const displayResult = fixResult || result;
  const displaySummary = displayResult.summary || {};
  const isFixed = !!fixResult;

  return (
    <div className={`mt-5 rounded-xl border px-5 py-4 ${isFixed ? "border-green-200 bg-green-50" : "border-blue-200 bg-blue-50"}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`font-semibold ${isFixed ? "text-green-800" : "text-blue-800"}`}>
            {isFixed
              ? `✓ Fixed ${displaySummary.autoFixed ?? 0} order(s) successfully`
              : `Dry run complete — ${s.mismatchFound ?? s.completed ?? 0} mismatch(es) found`}
          </p>
          <p className={`mt-0.5 text-sm ${isFixed ? "text-green-700" : "text-blue-700"}`}>
            {isFixed ? "All matched orders saved to DB and wallets credited." : "No changes saved yet."}
          </p>
        </div>
        <button type="button" onClick={onDismiss} className="text-xl leading-none text-gray-400 hover:text-gray-700">×</button>
      </div>

      {/* Summary grid */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Unpaid in DB", displaySummary.totalUnpaid ?? displaySummary.totalStuck ?? "-"],
          ["Checked", displaySummary.totalChecked ?? "-"],
          ["Mismatches", displaySummary.mismatchFound ?? displaySummary.completed ?? "-"],
          ["Auto-fixed", displaySummary.autoFixed ?? "-"],
          ["PhonePe total", displaySummary.phonepeTotal ? inr(displaySummary.phonepeTotal) : "-"],
          ["Our total", displaySummary.ourTotal ? inr(displaySummary.ourTotal) : "-"],
          ["Difference", displaySummary.difference ? inr(displaySummary.difference) : "-"],
          ["Errors", displaySummary.errors ?? "-"],
        ].map(([k, v]) => (
          <div key={k} className={`rounded-lg border px-3 py-2 ${isFixed ? "bg-white border-green-100" : "bg-white border-blue-100"}`}>
            <p className="text-xs text-gray-500">{k}</p>
            <p className="font-semibold text-gray-800 mt-0.5">{v}</p>
          </div>
        ))}
      </div>

      {/* Fix All button — only show on dry run with mismatches */}
      {!isFixed && (s.mismatchFound > 0 || s.completed > 0) && (
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={handleFixAll}
            disabled={fixing}
            className="px-6 py-2 rounded-lg bg-green-700 hover:bg-green-800 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
          >
            {fixing ? "Saving to DB..." : `Fix All ${s.mismatchFound ?? s.completed} Orders`}
          </button>
          <p className="text-xs text-gray-500">
            Only orders where PhonePe amount matches will be fixed.
          </p>
        </div>
      )}

      {/* Amount mismatch warning */}
      {!isFixed && (s.amountMismatches > 0) && (
        <p className="mt-2 text-xs text-amber-700">
          ⚠ {s.amountMismatches} order(s) have amount mismatches and will be skipped.
        </p>
      )}

      {/* Detail rows */}
      {((displayResult.mismatches?.length > 0) || (displayResult.results?.length > 0)) && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setExpanded((x) => !x)}
            className={`text-sm font-medium ${isFixed ? "text-green-700 hover:text-green-900" : "text-blue-700 hover:text-blue-900"}`}
          >
            {expanded ? "Hide" : "Show"} detail rows ({(displayResult.mismatches || displayResult.results || []).length})
          </button>

          {expanded && (
            <div className="mt-3 overflow-x-auto rounded-lg border border-blue-100">
              <table className="w-full text-xs">
                <thead className="bg-blue-100 text-left">
                  <tr>
                    <th className="px-3 py-2">Order No</th>
                    <th className="px-3 py-2">User</th>
                    <th className="px-3 py-2">Our Status</th>
                    <th className="px-3 py-2">PhonePe</th>
                    <th className="px-3 py-2">Our Amount</th>
                    <th className="px-3 py-2">PP Amount</th>
                    <th className="px-3 py-2">Amount Match</th>
                    <th className="px-3 py-2">UTR</th>
                    <th className="px-3 py-2">Fixed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-50">
                  {(displayResult.mismatches || displayResult.results || []).map((m, i) => (
                    <tr key={i} className="hover:bg-blue-50/50">
                      <td className="px-3 py-2 font-mono">{m.orderNo || m.mId || "-"}</td>
                      <td className="px-3 py-2">{m.userId || "-"}</td>
                      <td className="px-3 py-2">{m.ourStatus || "-"}</td>
                      <td className="px-3 py-2">{m.phonepeState || m.state || "-"}</td>
                      <td className="px-3 py-2">{m.ourAmount ? inr(m.ourAmount) : "-"}</td>
                      <td className="px-3 py-2">{m.phonePeAmount ? inr(m.phonePeAmount) : "-"}</td>
                      <td className="px-3 py-2">
                        {m.amountMatch === true ? (
                          <span className="text-green-600 font-semibold">✓</span>
                        ) : m.amountMatch === false ? (
                          <span className="text-red-500 font-semibold">✗</span>
                        ) : "-"}
                      </td>
                      <td className="px-3 py-2 font-mono">{m.utr || "-"}</td>
                      <td className="px-3 py-2">
                        {m.fixed ? (
                          <span className="text-green-600 font-semibold">✓ Yes</span>
                        ) : (
                          <span className="text-gray-400">No</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
// ==========================================
// SINGLE ORDER FORM (DigiGold only)
// ==========================================

function SingleOrderForm({ navigate, onDone }) {
  const [searchBy, setSearchBy] = useState("order_no");
  const [txnId, setTxnId] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const id = txnId.trim();
    if (!id) { toast.error("Enter an ID"); return; }

    try {
      setRunning(true);
      setResult(null);

      const check = await api("admin-reconcile-by-txn", { [searchBy]: id, preview: true }, navigate);
      if (!check) return;

      if (check.text !== "Preview") {
        const ok = check.text === "Success";
        setResult({ ...check, ok });
        ok ? toast.success(check.message) : toast.error(check.message);
        onDone();
        return;
      }

      const d = check.data;
      const confirmed = window.confirm(
        `Order: ${d.order_no}\nUser: ${d.user_id}\n${d.metal_type}: ${grams(d.gold_grams)}\n` +
        `Order total: ${inr(d.total_amount)}\nPhonePe paid: ${inr(d.paid_amount)}\n\nSave and credit wallet?`
      );
      if (!confirmed) return;

      const data = await api("admin-reconcile-by-txn", { [searchBy]: id }, navigate);
      if (!data) return;

      const ok = data.text === "Success";
      setResult({ ...data, ok });
      ok ? toast.success(data.message || "Done") : toast.error(data.message || "Failed");
      if (ok) { setTxnId(""); onDone(); }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
        <div className="w-full md:w-44">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Search by</label>
          <select className={inputCls} value={searchBy} onChange={(e) => setSearchBy(e.target.value)}>
            {SEARCH_BY.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>

        <div className="w-full min-w-0 md:max-w-xl md:flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {SEARCH_BY.find((s) => s.key === searchBy)?.label}
            <span className="text-red-500 ml-1">*</span>
          </label>
          <input
            className={inputCls}
            value={txnId}
            onChange={(e) => setTxnId(e.target.value)}
            placeholder={SEARCH_BY.find((s) => s.key === searchBy)?.placeholder}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          disabled={running || !txnId.trim()}
          className="h-10 w-full rounded-lg bg-green-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-gray-300 md:w-auto"
        >
          {running ? "Checking..." : "Reconcile"}
        </button>
      </form>

      <p className="mt-3 text-xs text-gray-500">
        Looks up the order on PhonePe, confirms the amount, then marks it paid and credits the wallet.
      </p>

      {result && <ResultPanel result={result} onDismiss={() => setResult(null)} />}
    </div>
  );
}

// ==========================================
// BULK FORM (DigiGold / SIP / Chit + Autopay)
// ==========================================

function BulkForm({ endpoint, navigate, onDone, extraFields = null }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [dryRun, setDryRun] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!from || !to) { toast.error("Select a date range"); return; }

    if (!dryRun) {
      const confirmed = window.confirm(
        "This will auto-fix all mismatches where PhonePe amount matches.\n\nAre you sure?"
      );
      if (!confirmed) return;
    }

    try {
      setRunning(true);
      setResult(null);
      const data = await api(endpoint, { from, to, dryRun, limit: 200 }, navigate);
      if (!data) return;

      if (data.success) {
        setResult(data);
        toast.success(
          dryRun
            ? `Found ${data.summary?.mismatchFound ?? data.summary?.completed ?? 0} mismatch(es)`
            : `Fixed ${data.summary?.autoFixed ?? 0} order(s)`
        );
        if (!dryRun) onDone();
      } else {
        toast.error(data.message || "Bulk check failed");
      }
    } catch (err) {
      console.error(err);
      toast.error("Something went wrong");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:flex md:flex-wrap md:items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">From</label>
          <input type="date" className={`${inputCls} w-full md:w-40`} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">To</label>
          <input type="date" className={`${inputCls} w-full md:w-40`} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>

        {extraFields}

        <div className="flex items-center gap-2 h-10">
          <input
            type="checkbox"
            id="dryRun"
            checked={dryRun}
            onChange={(e) => setDryRun(e.target.checked)}
            className="h-4 w-4 accent-green-700"
          />
          <label htmlFor="dryRun" className="text-sm text-gray-700 select-none">Dry run (report only)</label>
        </div>

        <button
          type="submit"
          disabled={running || !from || !to}
          className="h-10 w-full rounded-lg bg-green-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-gray-300 md:w-auto"
        >
          {running ? "Checking PhonePe..." : dryRun ? "Check" : "Fix"}
        </button>
      </form>

      <p className="mt-3 text-xs text-gray-500">
        {dryRun
          ? "Dry run: checks PhonePe for all unpaid orders in this range. No DB changes."
          : "Live run: auto-fixes orders where PhonePe shows paid and amounts match."}
      </p>

      {result && (
  <BulkResultPanel
    result={result}
    endpoint={endpoint}       // ← pass endpoint
    navigate={navigate}       // ← pass navigate
    onDone={onDone}           // ← pass onDone        
    onDismiss={() => setResult(null)}
  />
)}
    </div>
  );
}

// ==========================================
// HISTORY TABLE
// ==========================================

function HistoryTable({ navigate }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => { setPage(1); }, [debouncedSearch, statusFilter]);

  const getHistory = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api(
        "admin-reconcile-history",
        { search: debouncedSearch, status: statusFilter, page, limit: 20 },
        navigate
      );
      if (!data) return;
      if (data.success) {
        setLogs(data.data || []);
        setPagination(data.pagination);
      } else {
        toast.error(data.message || "Failed to load history");
      }
    } catch (err) {
      toast.error("Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, navigate]);

  useEffect(() => { getHistory(); }, [getHistory]);

  const hasFilters = search || statusFilter;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold text-gray-800 mr-2">Reconcile history</h2>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search UTR, txn ID, order no"
          className={`${inputCls} max-w-xs`}
        />

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} max-w-[200px]`}>
          <option value="">All results</option>
          {RESULT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>

        {hasFilters && (
          <button type="button" onClick={() => { setSearch(""); setStatusFilter(""); }} className="text-sm text-gray-500 hover:text-gray-800">
            Clear
          </button>
        )}

        <button type="button" onClick={getHistory} className="text-sm font-medium text-green-700 hover:text-green-900">
          Refresh
        </button>

        <span className="ml-auto text-xs text-gray-500">{pagination.total} entr{pagination.total === 1 ? "y" : "ies"}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-6 py-3">When</th>
              <th className="px-4 py-3">Transaction ID</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Metal / Amount</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3">Message</th>
              <th className="px-6 py-3">Run by</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100">
            {loading && logs.length === 0 && (
              <tr><td colSpan={7} className="px-6 py-10 text-center text-gray-500">Loading...</td></tr>
            )}
            {!loading && logs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center text-gray-500">
                  {hasFilters ? "No entries match your filters." : "No reconciliations yet."}
                </td>
              </tr>
            )}
            {logs.map((l) => {
              const meta = statusMeta(l.status);
              return (
                <tr key={l.id} className={`hover:bg-gray-50/60 ${loading ? "opacity-60" : ""}`}>
                  <td className="px-6 py-3 whitespace-nowrap text-gray-700">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-700 break-all max-w-[180px]">{l.transactionId}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-800">{l.orderNo || "-"}</p>
                    {l.userId && <p className="text-xs text-gray-500">User {l.userId}</p>}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {l.goldGrams ? (
                      <>
                        <p className="font-medium">{grams(l.goldGrams)}</p>
                        <p className="text-xs text-gray-500">{l.metalType ? `${l.metalType} · ` : ""}{inr(l.amount)}</p>
                      </>
                    ) : (
                      <span className="text-gray-400">{inr(l.amount)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-medium ${meta.cls}`}>{meta.label}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 max-w-[280px]">
                    <p className="line-clamp-2">{l.message || "-"}</p>
                    {l.utr && <p className="text-xs text-gray-400 mt-0.5">UTR {l.utr}</p>}
                  </td>
                  <td className="px-6 py-3 text-gray-700 whitespace-nowrap">{l.adminName || (l.adminId ? `Admin ${l.adminId}` : "-")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="px-6 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-600">
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => p - 1)}
              className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="px-4 h-9 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function ReconcilePayment() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("digigold");
  const [activeType, setActiveType] = useState("single");
  const [historyKey, setHistoryKey] = useState(0);

  // Reset sub-type when tab changes
  useEffect(() => {
    setActiveType(ORDER_TYPES[activeTab][0].key);
  }, [activeTab]);

  const refreshHistory = () => setHistoryKey((k) => k + 1);

  // Map tab+type to backend endpoint
  const getEndpoint = () => {
    if (activeTab === "digigold" && activeType === "bulk") return "admin-reconcile-bulk-check";
    if (activeTab === "sip" && activeType === "bulk") return "admin-reconcile-sip-bulk-check";
    if (activeTab === "sip" && activeType === "autopay") return "admin-reconcile-sip-autopay-bulk-check";
    if (activeTab === "chit" && activeType === "bulk") return "admin-reconcile-chit-bulk-check";
    if (activeTab === "chit" && activeType === "autopay") return "admin-reconcile-chit-autopay-bulk-check";
    return null;
  };

  return (
    <div className="w-full">
      <div className="mb-5">
        <h1 className="text-[26px] font-bold text-green-700">Reconcile Payment</h1>
        <p className="mt-1 text-sm text-gray-500">
          Fix orders that PhonePe shows as paid but the app still shows as pending.
        </p>
      </div>

      {/* ── Tab bar ── */}
      <div className="flex gap-1 mb-4 bg-gray-100 rounded-xl p-1 w-fit">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "bg-white text-green-700 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Sub-type bar ── */}
      <div className="flex gap-2 mb-5">
        {ORDER_TYPES[activeTab].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveType(t.key)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
              activeType === t.key
                ? "bg-green-700 text-white border-green-700"
                : "bg-white text-gray-600 border-gray-300 hover:border-green-600"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Form card ── */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-6 py-5 mb-6">
        {activeTab === "digigold" && activeType === "single" && (
          <SingleOrderForm navigate={navigate} onDone={refreshHistory} />
        )}
        {getEndpoint() && (
          <BulkForm
            key={`${activeTab}-${activeType}`}
            endpoint={getEndpoint()}
            navigate={navigate}
            onDone={refreshHistory}
          />
        )}
      </div>

      {/* ── History ── */}
      <HistoryTable key={historyKey} navigate={navigate} />
    </div>
  );
}