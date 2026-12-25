import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useState, useEffect, useRef, useCallback, Fragment } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Download, ChevronDown, FileText, Sheet, Printer,
  Eye, Search, X, Copy, Check, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";
import { usePermissions } from "../../utils/usePermissions";
// Route of the customer view page (CustomerViewPage uses :id = user DB id)
const CUSTOMER_VIEW_PATH = (id) => `/customers/view/${id}`;

// ═══════════════════════════════════════════════
// DATE HELPERS  → every date shows as "09 Oct 2026, 4:51 pm"
// ═══════════════════════════════════════════════
const parseDate = (d) => {
  if (!d) return null;
  if (d instanceof Date) return isNaN(d) ? null : d;
  const m = String(d).trim().match(
    /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );
  let out;
  if (m) {
    const [, dd, mo, yyyy, hh = "0", mm = "0", ss = "0", ampm] = m;
    let hour = parseInt(hh, 10);
    if (ampm) {
      const p = ampm.toUpperCase();
      if (p === "PM" && hour !== 12) hour += 12;
      if (p === "AM" && hour === 12) hour = 0;
    }
    out = new Date(+yyyy, +mo - 1, +dd, hour, +mm, +ss);
  } else {
    out = new Date(d);
  }
  return isNaN(out) ? null : out;
};

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtDateTime = (d) => {
  const p = parseDate(d);
  if (!p) return "—";
  const h = p.getHours();
  const h12 = h % 12 || 12;
  return `${String(p.getDate()).padStart(2, "0")} ${MONTHS[p.getMonth()]} ${p.getFullYear()}, ${h12}:${String(p.getMinutes()).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
};
// same format everywhere
const fmtDate = fmtDateTime;
const toYMD = (d) => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}` : undefined;
// date-only label used only for the export "date range" header
const fmtDay = (d) => { const p = parseDate(d); return p ? `${String(p.getDate()).padStart(2,"0")} ${MONTHS[p.getMonth()]} ${p.getFullYear()}` : "—"; };

// ═══════════════════════════════════════════════
// OTHER HELPERS
// ═══════════════════════════════════════════════
const fmtAmt = (v) => v != null && v !== "" ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[c]);

const TONES = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800",
  amber: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800",
  red:   "bg-red-50 text-red-600 ring-red-200 dark:bg-red-950/40 dark:text-red-400 dark:ring-red-900",
  blue:  "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-800",
  gray:  "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
};
const toneOf = (s = "") => {
  const v = String(s).toLowerCase();
  if (["live", "active", "success", "paid", "approved"].includes(v)) return "green";
  if (["pending", "unpaid"].includes(v)) return "amber";
if (["failed", "rejected", "cancelled", "revoked"].includes(v)) return "red";
  if (v === "completed") return "blue";
  return "gray";
};
const badge = (s = "") => `ring-1 ring-inset ${TONES[toneOf(s)]}`;

const initials = (name = "") => String(name).split(" ").filter(Boolean).slice(0,2).map(w => w[0].toUpperCase()).join("") || "?";
const fmtCarat = (c) => {
  if (!c) return "";
  const s = String(c).trim();
  return /^\d{1,2}$/.test(s) ? `${s}K` : s.toUpperCase();
};
// "revoked" -> "Revoked", "upi_intent" -> "Upi Intent", "gold" -> "Gold"
const cap = (s) =>
  String(s ?? "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());

const EXPORT_HEAD = [
  "S.No","Customer ID","Customer Name","Mobile","Plan","Frequency","Status",
  "Paid","Total","Amount Paid","Grams","Start Date","Next Due",
  "Cancelled At","Cancel Reason","Carat",
];

// ═══════════════════════════════════════════════
// SHARED UI BITS
// ═══════════════════════════════════════════════
function CopyButton({ text, className = "" }) {
  const [done, setDone] = useState(false);
  if (!text) return null;
  return (
    <button type="button" title="Copy"
      onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(String(text)); setDone(true); toast.success("Copied"); setTimeout(() => setDone(false), 1500); }}
      className={`shrink-0 rounded-md p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-green-700 dark:hover:bg-slate-700 dark:hover:text-emerald-400 ${className}`}>
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function Chip({ label, prefix }) {
  if (!label) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badge(label)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {prefix ? `${prefix}: ` : ""}{label}
    </span>
  );
}

// Customer ID as a hyperlink to the customer view page, with copy
function CustomerIdLink({ user, onNavigate, className = "", copy = true }) {
  if (!user?.customerId) return <span>—</span>;
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`}>
      {user.id ? (
        <Link
          to={CUSTOMER_VIEW_PATH(user.id)}
          onClick={(e) => { e.stopPropagation(); onNavigate?.(); }}
          className="font-medium text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
          title="Open customer"
        >
          {user.customerId}
        </Link>
      ) : (
        <span>{user.customerId}</span>
      )}
      {copy && <CopyButton text={user.customerId} className="!p-1" />}
    </span>
  );
}

function Field({ label, value, copy = false, mono = false, link }) {
  const has = value !== undefined && value !== null && value !== "";
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-400 dark:text-slate-500">{label}</p>
      <div className="mt-0.5 flex items-center gap-1">
        {link && has ? (
          <Link to={link} className="min-w-0 break-all text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">{String(value)}</Link>
        ) : (
          <p className={`min-w-0 break-all text-sm font-medium text-gray-800 dark:text-slate-100 ${mono ? "font-mono text-[13px]" : ""}`}>
            {has ? String(value) : "—"}
          </p>
        )}
        {copy && has && <CopyButton text={value} />}
      </div>
    </div>
  );
}

function Group({ title, children, cols = 2 }) {
  return (
    <section className="mb-7 last:mb-0">
      <h4 className="mb-3 border-b border-gray-200 pb-2 text-base font-bold text-gray-900 dark:border-slate-700 dark:text-slate-50">
        {title}
      </h4>
      <div className={`grid gap-x-8 gap-y-4 ${cols === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
        {children}
      </div>
    </section>
  );
}

function ProgressBar({ done, total }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-slate-700">
        <div className="h-full rounded-full bg-green-700 transition-all dark:bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
        {done} of {total || "—"} installments paid{total ? ` (${pct}%)` : ""}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════
// SUBSCRIPTION DETAIL DRAWER  (tabs, like Save Order drawer)
// ═══════════════════════════════════════════════
const SUB_TABS = [
  { key: "overview", label: "Overview" },
  { key: "transactions", label: "Transactions" },
];

function SubscriptionDetailDrawer({ sub, onClose }) {
  const [tab, setTab] = useState("overview");
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [txPage, setTxPage] = useState(1);
  const [txTotal, setTxTotal] = useState(0);
  const [openTx, setOpenTx] = useState(null);
  const [txRange, setTxRange] = useState({ from: null, to: null });
  const TX_LIMIT = 10;

  

  const fetchDetail = useCallback(async (p = 1) => {
    const token = localStorage.getItem("token");
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("admin-sip-subscription-detail"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({
  subscription_id: sub.subscriptionId,
  page: p,
  limit: TX_LIMIT,
  from_date: toYMD(txRange.from),
  to_date: toYMD(txRange.to),
}),
      });
      const json = await res.json();
      if (json.success) {
        setDetail(json.data);
        setTxTotal(json.data.totalTransactions || 0);
        setTxPage(json.data.page || 1);
      } else {
        toast.error(json.message || "Failed to load details.");
      }
    } catch (e) {
      toast.error("Failed to load subscription details.");
    } finally {
      setLoading(false);
    }
  }, [sub.subscriptionId, txRange]);

  useEffect(() => { fetchDetail(1); }, [fetchDetail]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const user = detail?.user || sub.user || {};
  const status = detail?.status || sub.status;
const isCancelled = ["cancelled", "revoked"].includes(String(status || "").toLowerCase());
  const totalTxPages = Math.ceil(txTotal / TX_LIMIT);
  const pager = totalTxPages > 1 && (
    <div className="mt-3 flex items-center justify-between text-sm">
      <span className="text-xs text-gray-400 dark:text-slate-500">Page {txPage} of {totalTxPages}</span>
      <div className="flex gap-2">
        <button disabled={txPage <= 1 || loading} onClick={() => { setOpenTx(null); fetchDetail(txPage - 1); }}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Prev</button>
        <button disabled={txPage >= totalTxPages || loading} onClick={() => { setOpenTx(null); fetchDetail(txPage + 1); }}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800">Next</button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1c1f2b]">

        {/* Header */}
        <div className="flex items-start gap-4 px-6 pt-5 pb-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-800 text-base font-semibold text-white dark:bg-emerald-600">
            {initials(user.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-semibold text-gray-900 dark:text-slate-50">
              {user.fullName || "Customer"}
            </h3>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-gray-500 dark:text-slate-400">
              <CustomerIdLink user={user} onNavigate={onClose} />
              {formatPhoneNumber(user) && <span>•  {formatPhoneNumber(user)}</span>}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-700 dark:bg-slate-800 dark:text-slate-200">
                Sub #{sub.subscriptionId}
                <CopyButton text={String(sub.subscriptionId)} className="!p-1" />
              </span>
              <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-slate-800 dark:text-slate-200">
                {sub.planName}
              </span>
              <Chip label={status} prefix="Status" />
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium capitalize text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                {sub.frequency}
              </span>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-slate-700 dark:hover:text-slate-200">
            <X size={20} />
          </button>
        </div>

        {/* Summary strip */}
        <div className="mx-6 grid grid-cols-2 divide-x divide-gray-200 rounded-xl bg-gray-50 py-3 dark:divide-slate-700 dark:bg-slate-900/50 sm:grid-cols-4">
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Total paid</p>
            <p className="mt-0.5 text-xl font-bold text-green-800 dark:text-emerald-400">{fmtAmt(detail?.totalAmountPaid ?? sub.totalAmountPaid)}</p>
          </div>
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Grams accumulated</p>
            <p className="mt-0.5 text-xl font-bold text-gray-800 dark:text-slate-100">
              {detail?.totalGramsAccumulated ?? sub.totalGramsAccumulated} <span className="text-sm font-medium text-gray-400">g</span>
            </p>
          </div>
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Installments</p>
            <p className="mt-0.5 text-xl font-bold text-gray-800 dark:text-slate-100">
              {detail?.paidInstallments ?? sub.paidInstallments} / {detail?.totalInstallments ?? sub.totalInstallments ?? "∞"}
            </p>
          </div>
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Wallet balance</p>
            <p className="mt-0.5 text-xl font-bold text-gray-800 dark:text-slate-100">
              {detail ? detail.currentWalletBalance : "—"} <span className="text-sm font-medium text-gray-400">g</span>
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-200 px-6 dark:border-slate-700">
          {SUB_TABS.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                tab === t.key
                  ? "border-green-700 text-green-800 dark:border-emerald-400 dark:text-emerald-400"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}>
              {t.label}
              {t.key === "transactions" && txTotal > 0 && (
                <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500 dark:bg-slate-800 dark:text-slate-400">{txTotal}</span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {loading && !detail ? (
            <div className="flex items-center justify-center py-20 text-gray-400 dark:text-slate-500">Loading…</div>
          ) : !detail ? null : (
            <>
              {/* ───────── OVERVIEW ───────── */}
              {tab === "overview" && (
                <>
                  {isCancelled && (
                    <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
                <p className="text-sm font-semibold text-red-700 dark:text-red-400">
  {String(status).toLowerCase() === "revoked" ? "Subscription revoked" : "Subscription cancelled"}
</p>
                      <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field label="Cancelled At" value={fmtDateTime(detail.cancelledAt)} />
                        <Field label="Reason" value={detail.cancelReason} />
                      </div>
                    </div>
                  )}

                  <Group title="Customer">
                    <Field label="Customer ID" value={detail.user?.customerId} copy link={detail.user?.id ? CUSTOMER_VIEW_PATH(detail.user.id) : undefined} />
                    <Field label="Name" value={detail.user?.fullName} />
                    <Field label="Mobile" value={formatPhoneNumber(detail.user)} />
                    <Field label="Email" value={detail.user?.email} />
                  </Group>

                  <Group title="Subscription">
                    <Field label="Subscription ID" value={detail.subscriptionId} copy mono />
                    <Field label="Plan name" value={detail.planName} />
                 <Field label="Metal" value={cap(detail.metalType)} />
<Field label="Purity" value={fmtCarat(detail.caratType)} />
<Field label="Frequency" value={cap(detail.frequency)} />
<Field label="Status" value={cap(detail.status)} />
<Field label="Payment type" value={cap(detail.paymentType)} />
                    <Field label="PhonePe subscription ID" value={detail.phonepeMerchantSubscriptionId || detail.mandateId} copy mono />
                    <Field label="PhonePe mandate ID" value={detail.phonepeSubscriptionId} copy mono />
                    <Field label="Start date" value={fmtDateTime(detail.startDate)} />
                    <Field label="Next due" value={fmtDateTime(detail.nextDueDate)} />
                    <Field label="Last paid" value={fmtDateTime(detail.lastPaidDate)} />
                    <Field label="End date" value={fmtDateTime(detail.endDate)} />
                    {isCancelled && <Field label="Cancelled at" value={fmtDateTime(detail.cancelledAt)} />}
                    {isCancelled && <Field label="Cancel reason" value={detail.cancelReason} />}
                  </Group>
                </>
              )}

              {/* ───────── TRANSACTIONS (compact, click a row to expand) ───────── */}
              {tab === "transactions" && (
                <section>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-2 dark:border-slate-700">
  <h4 className="text-sm font-semibold text-gray-700 dark:text-slate-200">
    Installment Transactions
    <span className="ml-2 text-xs font-normal text-gray-400">({txTotal} total)</span>
  </h4>
  <div className="flex items-center gap-2">
    <div className="h-9 w-[220px] [&>div]:w-full [&_button]:w-full">
      <AdvancedDateRangePicker
        defaultFrom={txRange.from}
        defaultTo={txRange.to}
        onApply={({ from, to }) => { setOpenTx(null); setTxRange({ from, to }); }}
      />
    </div>
    {(txRange.from || txRange.to) && (
      <button type="button" onClick={() => { setOpenTx(null); setTxRange({ from: null, to: null }); }}
        className="h-9 rounded-lg border border-gray-200 px-3 text-xs text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
        Clear
      </button>
    )}
  </div>
</div>
                  {detail.transactions?.length === 0 ? (
                   <p className="py-10 text-center text-sm text-gray-400 dark:text-slate-500">
  {txRange.from || txRange.to ? "No transactions in this date range." : "No transactions yet."}
</p>
                  ) : (
                    <div className={`overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700 ${loading ? "opacity-60" : ""}`}>
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-slate-900/60">
                          <tr className="text-xs uppercase tracking-wide text-gray-500 dark:text-slate-400">
                            <th className="w-8 px-2 py-3"></th>
                            <th className="px-4 py-3 text-left">#</th>
                            <th className="px-4 py-3 text-left">Order No</th>
                            <th className="px-4 py-3 text-left">Paid Date</th>
                            <th className="px-4 py-3 text-right">Rate</th>
                            <th className="px-4 py-3 text-right">Grams</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3 text-left">Txn ID</th>
                            <th className="px-4 py-3 text-left">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                          {detail.transactions.map((tx, i) => {
                            console.log("Tx: ", tx);
                            const key = tx.orderId || i;
                            const open = openTx === key;
                            return (
                              <Fragment key={key}>
                                <tr onClick={() => setOpenTx(open ? null : key)}
                                  className="cursor-pointer transition hover:bg-gray-50/60 dark:hover:bg-slate-800/40">
                                  <td className="px-2 py-3 text-gray-400"><ChevronRight size={14} className={`transition ${open ? "rotate-90" : ""}`} /></td>
                                  <td className="px-4 py-3 text-xs text-gray-400">{tx.installmentNo ?? ((txPage - 1) * TX_LIMIT + i + 1)}</td>
                                  <td className="px-4 py-3 font-mono text-xs text-gray-700 dark:text-slate-300">
                                    <div className="flex items-center gap-1">
                                      <span>{tx.orderNo || "—"}</span>
                                      {tx.orderNo && <CopyButton text={tx.orderNo} className="!p-0.5" />}
                                    </div>
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500 dark:text-slate-400">{fmtDateTime(tx.paidDate)}</td>
                                  <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">{fmtAmt(tx.goldRate)}</td>
                                  <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">{tx.goldGrams} g</td>
                                  <td className="px-4 py-3 text-right text-sm font-semibold text-gray-800 dark:text-slate-100">{fmtAmt(tx.totalAmount)}</td>
                                  <td className="max-w-[140px] px-4 py-3 font-mono text-xs text-gray-500 dark:text-slate-400">
                                    <div className="flex items-center gap-1">
                                      <span className="truncate">{tx.txnId || "—"}</span>
                                      {tx.txnId && <CopyButton text={tx.txnId} className="!p-0.5" />}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3"><Chip label={tx.paymentStatus || "—"} /></td>
                                </tr>
                                {open && (
                                  <tr className="bg-gray-50/60 dark:bg-slate-900/40">
                                    <td colSpan={9} className="px-6 py-4">
                                      <div className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
                                        <Field label="Base amount" value={fmtAmt(tx.amount)} />
                                        <Field label="GST" value={fmtAmt(tx.gst)} />
                                        <Field label="Total amount" value={fmtAmt(tx.totalAmount)} />
                                      <Field label="Order status" value={cap(tx.orderStatus)} />
                                      <Field label="Payment type" value={cap(tx.paymentType)} />
                                      <Field label="Gateway" value={cap(tx.gatewayName)} />
                                      <Field label="Metal" value={`${cap(tx.metalType)} ${fmtCarat(tx.caratType)}`.trim()} />
                                        <Field label="Order date" value={fmtDateTime(tx.orderDate)} />
                                                                                <Field label="Paid date" value={fmtDateTime(tx.paidDate)} />
                                        <Field label="PhonePe merchant order ID" value={tx.phonepeMerchantOrderId} copy mono />
                                        <Field label="PhonePe order ID" value={tx.gatewayOrderId} copy mono />
                                        <Field label="UTR" value={tx.utr} copy mono />
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {pager}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════
export default function Siporderlist() {
  const navigate = useNavigate();
const { canView, canExcel, canPdf, canPrint, isAdmin } =
  usePermissions("Digigold Management - Sip Order");

const showView = isAdmin || canView;
const showExcel = isAdmin || canExcel;
const showPdf = isAdmin || canPdf;
const showPrint = isAdmin || canPrint;
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [viewSub, setViewSub] = useState(null);

  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);
  const [selectedFrequencies, setSelectedFrequencies] = useState([]);

  const [showColumns, setShowColumns] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const columnRef = useRef(null);
  const exportRef = useRef(null);
  const reqId = useRef(0);
  const closeView = useCallback(() => setViewSub(null), []);

  const [visibleColumns, setVisibleColumns] = useState({
    subId: true, customer: true, plan: true, frequency: true, progress: true,
    totalPaid: true, grams: true, startDate: true, nextDue: true, status: true,
  });

  const columns = [
    { key: "subId", label: "Sub ID" },
    { key: "customer", label: "Customer" },
    { key: "plan", label: "Plan" },
    { key: "frequency", label: "Frequency" },
    { key: "progress", label: "Progress" },
    { key: "totalPaid", label: "Total Paid" },
    { key: "grams", label: "Grams" },
    { key: "startDate", label: "Start Date" },
    { key: "nextDue", label: "Next Due" },
    { key: "status", label: "Status" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) setExportDropdownOpen(false);
      if (columnRef.current && !columnRef.current.contains(e.target)) setShowColumns(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const getFilterPayload = useCallback(() => ({
    search,
    customerIds: selectedCustomerIds,
    status: selectedStatuses.join(","),
    frequency: selectedFrequencies.join(","),
    from_date: toYMD(dateRange.from),
    to_date: toYMD(dateRange.to),
  }), [search, selectedCustomerIds, selectedStatuses, selectedFrequencies, dateRange]);

  const fetchOrders = useCallback(async () => {
      if (!showView) return;        
    const token = localStorage.getItem("token");
    if (!token) { toast.error("Session expired."); localStorage.clear(); navigate("/login"); return; }
    const myId = ++reqId.current;
    setLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("admin-sip-order-list"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ page, limit, ...getFilterPayload() }),
      });
      const json = await res.json();
      if (myId !== reqId.current) return;
      if (json.success) {
        setOrders(json.data || []);
        setTotalPages(json.totalPages || 1);
        setTotalCount(json.totalCount || 0);
      } else {
        toast.error(json.message || "Failed to load SIP subscriptions.");
      }
    } catch (err) {
      toast.error(err.message || "Something went wrong.");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [page, limit, getFilterPayload, navigate, showView]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);
  useEffect(() => { setPage(1); }, [search, dateRange, selectedCustomerIds, selectedStatuses, selectedFrequencies, limit]);

  // Exports
  const rangeLabel = () => { const f = fmtDay(dateRange.from); const t = fmtDay(dateRange.to); if (f!=="—"&&t!=="—") return `${f} to ${t}`; if (f!=="—") return `From ${f}`; if (t!=="—") return `Till ${t}`; return "All dates"; };
  const fileStamp = () => { const f = toYMD(dateRange.from); const t = toYMD(dateRange.to); if (f&&t) return `${f}_to_${t}`; if (f) return `from_${f}`; if (t) return `till_${t}`; return toYMD(new Date()); };

  const fetchAllForExport = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(GetbaseUrl_Url("admin-sip-order-list"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ all: true, ...getFilterPayload() }),
      });
      const json = await res.json();
      return json.success ? (json.data || []) : orders;
    } catch { return orders; }
  };

  const baseRow = (o, i) => [
    i + 1,
    o.user?.customerId || "—",
    o.user?.fullName || "—",
    formatPhoneNumber(o.user, "—"),
    o.planName || "—",
    o.frequency || "—",
    o.status || "—",
    o.paidInstallments ?? 0,
    o.totalInstallments || "—",
    fmtAmt(o.totalAmountPaid),
    `${o.totalGramsAccumulated || "0"} g`,
    fmtDateTime(o.startDate),
    o.status === "cancelled" || o.status === "completed" ? "—" : fmtDateTime(o.nextDueDate),
    o.status === "cancelled" ? fmtDateTime(o.cancelledAt) : "—",
    o.status === "cancelled" ? (o.cancelReason || "—") : "—",
    fmtCarat(o.caratType) || "—",
  ];

  const exportExcel = (list) => {
    const aoa = [["SIP Subscriptions Report"], [`Date Range: ${rangeLabel()}`], [`Generated: ${fmtDateTime(new Date())}`], [], EXPORT_HEAD, ...list.map(baseRow)];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6,16,20,14,18,12,12,8,8,14,10,22,22,22,40,8].map(wch=>({wch}));
    ws["!merges"] = [0,1,2].map(r=>({s:{r,c:0},e:{r,c:EXPORT_HEAD.length-1}}));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SIP Subscriptions");
    XLSX.writeFile(wb, `SIP_Subscriptions_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16); doc.text("SIP Subscriptions Report", 14, 14);
    doc.setFontSize(10); doc.text(`Date Range: ${rangeLabel()}`, 14, 21); doc.text(`Generated: ${fmtDateTime(new Date())}`, 14, 27);
    autoTable(doc, { startY: 32, head: [EXPORT_HEAD], body: list.map(baseRow), styles: { fontSize: 7, cellPadding: 2 }, headStyles: { fillColor: [22, 101, 52] } });
    const pages = doc.internal.getNumberOfPages(); const w = doc.internal.pageSize.getWidth(); const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8); for (let i=1;i<=pages;i++) { doc.setPage(i); doc.text(`Page ${i} of ${pages}`, w-14, h-6, { align:"right" }); }
    doc.save(`SIP_Subscriptions_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list.map((o,i) => `<tr>${baseRow(o,i).map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>SIP Subscriptions</title><style>body{font-family:Arial,sans-serif;padding:20px}h2{color:#166534}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:10px}th{background:#166534;color:#fff;text-align:left;padding:5px;border:1px solid #d1d5db}td{padding:5px;border:1px solid #d1d5db}thead{display:table-header-group}</style></head><body><h2>SIP Subscriptions Report</h2><p>Date Range: ${esc(rangeLabel())}</p><table><thead><tr>${EXPORT_HEAD.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></body></html>`;
    const w = window.open("","_blank"); if (!w) return toast.error("Allow pop-ups to print");
    w.document.open(); w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>w.print(),300);
  };

  const handleExport = async (type) => {
     const allowed = { excel: showExcel, pdf: showPdf, print: showPrint }[type];   // ← ADD
  if (!allowed) return toast.error("You don't have permission to export.");     // ← ADD
    setExportDropdownOpen(false); setExporting(true);
    try {
      const list = await fetchAllForExport();
      if (!list.length) return toast.info("No data to export");
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else if (type === "print") exportPrint(list);
    } catch (err) { toast.error("Export failed"); }
    finally { setExporting(false); }
  };

  const labelClass = "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";
const exportOptions = [
  ["pdf", "PDF", "text-red-500", showPdf],
  ["excel", "Excel", "text-emerald-600", showExcel],
  ["print", "Print", "text-blue-500", showPrint],
].filter((o) => o[3]);

if (!showView) {
  return (
    <div className="p-8 text-center text-slate-500 dark:text-slate-400">
      You don't have permission to view this page.
    </div>
  );
}
  return (
    <div className="min-h-screen text-slate-800 dark:text-slate-100">
      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">SIP Subscriptions</h2>
          <p className="text-sm text-gray-400 dark:text-slate-400 mt-0.5">One row per plan — click a row to see installment history</p>
        </div>
        <span className="text-xs font-semibold text-gray-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 px-3.5 py-2 rounded-xl shadow-sm">
          {totalCount} subscriptions
        </span>
      </div>

      {/* Toolbar */}
      <div className="grid grid-cols-1 gap-3 mb-5 lg:flex lg:flex-wrap lg:items-end">
        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input type="text" placeholder="Name, plan, mandate..." value={search} onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 border border-gray-200 dark:border-gray-700 rounded-xl pl-9 pr-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm" />
          </div>
        </div>

        <div className="w-full lg:w-[220px]">
          <label className={labelClass}>Date Range</label>
          <div className="w-full h-10 [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker defaultFrom={dateRange?.from} defaultTo={dateRange?.to} onApply={({ from, to }) => setDateRange({ from, to })} />
          </div>
        </div>

        <div className="w-full lg:w-[170px]">
          <MultiSelectDropdown label="Customers" placeholder="Choose customers" apiUrl="customer/dropdown-list" value={selectedCustomerIds} onChange={setSelectedCustomerIds} />
        </div>

        <div className="w-full lg:w-[150px]">
          <MultiSelectDropdown label="Status" placeholder="Plan status"
            options={[{ label: "Active", value: "active" }, { label: "Completed", value: "completed" }, { label: "Cancelled", value: "cancelled" }, { label: "Pending", value: "pending" }]}
            value={selectedStatuses} onChange={setSelectedStatuses} />
        </div>

        <div className="w-full lg:w-[150px]">
          <MultiSelectDropdown label="Frequency" placeholder="All frequencies"
            options={[{ label: "Daily", value: "daily" }, { label: "Weekly", value: "weekly" }, { label: "Monthly", value: "monthly" }]}
            value={selectedFrequencies} onChange={setSelectedFrequencies} />
        </div>

        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          <div ref={columnRef} className="relative min-w-0 flex-1 lg:flex-none">
            <label className={labelClass}>Columns</label>
            <button type="button" onClick={() => setShowColumns(p => !p)}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 text-sm font-medium transition lg:w-auto lg:px-4">
              Columns
            </button>
            {showColumns && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-56 max-h-80 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl p-3 z-50">
                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-1">Toggle Columns</div>
                {columns.map((col) => (
                  <label key={col.key} className="flex items-center gap-2 py-1.5 px-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer text-sm">
                    <input type="checkbox" checked={!!visibleColumns[col.key]} onChange={() => setVisibleColumns(p => ({ ...p, [col.key]: !p[col.key] }))} className="rounded text-green-700 accent-green-700 cursor-pointer" />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 lg:flex-none">
            <label className={`${labelClass} invisible`}>Clear</label>
            <button type="button" onClick={() => { setSearch(""); setDateRange({ from: null, to: null }); setSelectedCustomerIds([]); setSelectedStatuses([]); setSelectedFrequencies([]); }}
              className="h-10 w-full whitespace-nowrap px-2 border border-gray-200 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 text-sm font-medium transition lg:w-auto lg:px-4">
              Clear
            </button>
          </div>

      {exportOptions.length > 0 && (
  <div className="relative min-w-0 flex-1 lg:flex-none" ref={exportRef}>
    <label className={`${labelClass} invisible`}>Export</label>
    <button disabled={exporting} onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
      className="flex h-10 w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-green-800 px-2 text-sm font-medium text-white hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 lg:w-auto lg:gap-2 lg:px-4">
      <Download size={16} /> {exporting ? "Exporting..." : "Export"} <ChevronDown size={14} />
    </button>
    {exportDropdownOpen && (
      <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-xl py-2 z-50 dark:border-slate-700 dark:bg-[#1c1f2b]">
        {exportOptions.map(([type, label, cls]) => (
          <button key={type} type="button" onClick={() => handleExport(type)}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
            {type === "pdf" ? <FileText size={16} className={cls} /> : type === "excel" ? <Sheet size={16} className={cls} /> : <Printer size={16} className={cls} />}
            {label}
          </button>
        ))}
      </div>
    )}
  </div>
)}                                                         {/* ← ADD closing */}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#151722] border border-gray-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b] border-b border-gray-200 dark:border-slate-700">
              <tr className="text-xs text-gray-500 dark:text-slate-400 uppercase tracking-wide font-semibold">
                <th className="px-6 py-4 text-left w-12">#</th>
                {visibleColumns.subId && <th className="px-6 py-4 text-left">Sub ID</th>}
                {visibleColumns.customer && <th className="px-6 py-4 text-left">Customer</th>}
                {visibleColumns.plan && <th className="px-6 py-4 text-left">Plan</th>}
                {visibleColumns.frequency && <th className="px-6 py-4 text-left">Frequency</th>}
                {visibleColumns.progress && <th className="px-6 py-4 text-left">Progress</th>}
                {visibleColumns.totalPaid && <th className="px-6 py-4 text-right">Total Paid</th>}
                {visibleColumns.grams && <th className="px-6 py-4 text-right">Grams</th>}
                {visibleColumns.startDate && <th className="px-6 py-4 text-left">Start Date</th>}
                {visibleColumns.nextDue && <th className="px-6 py-4 text-left">Next Due</th>}
                {visibleColumns.status && <th className="px-6 py-4 text-left">Status</th>}
                <th className="px-6 py-4 text-center">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={visibleCount + 2} className="text-center py-12 text-gray-400">Loading…</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={visibleCount + 2} className="text-center py-16 text-gray-400">No SIP subscriptions found.</td></tr>
              ) : orders.map((o, i) => (
                <tr key={o.subscriptionId || i}
                  className="hover:bg-gray-50/60 dark:hover:bg-[#1c1f2b] transition cursor-pointer"
                  onClick={() => setViewSub(o)}>
                  <td className="px-6 py-4 text-gray-400 text-xs">{(page-1)*limit+i+1}</td>

                  {visibleColumns.subId && (
                    <td className="px-6 py-4 font-mono text-xs text-gray-700 dark:text-slate-300">
                      #{o.subscriptionId}
                    </td>
                  )}

                  {visibleColumns.customer && (
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-800 dark:text-slate-200">{o.user?.fullName || "—"}</p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">
                        <CustomerIdLink user={o.user} copy={false} />
                      </p>
                      <p className="text-xs text-gray-400 dark:text-slate-500">{formatPhoneNumber(o.user)}</p>
                    </td>
                  )}

                  {visibleColumns.plan && (
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-800 dark:text-slate-200">{o.planName || "—"}</p>
                      <p className="text-xs text-gray-400 capitalize">
                        {[o.metalType, fmtCarat(o.caratType)].filter(Boolean).join(" • ")}
                      </p>
                    </td>
                  )}

                  {visibleColumns.frequency && (
                    <td className="px-6 py-4">
                      <span className="rounded-md bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300 capitalize">
                        {o.frequency || "—"}
                      </span>
                    </td>
                  )}

                  {visibleColumns.progress && (
                    <td className="px-6 py-4 min-w-[140px]">
                      <ProgressBar done={o.paidInstallments ?? 0} total={o.totalInstallments} />
                    </td>
                  )}

                  {visibleColumns.totalPaid && (
                    <td className="px-6 py-4 text-right font-semibold text-gray-800 dark:text-slate-100">{fmtAmt(o.totalAmountPaid)}</td>
                  )}

                  {visibleColumns.grams && (
                    <td className="px-6 py-4 text-right text-gray-700 dark:text-slate-300">{o.totalGramsAccumulated || "0"} g</td>
                  )}

                  {visibleColumns.startDate && (
                    <td className="px-6 py-4 text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">{fmtDateTime(o.startDate)}</td>
                  )}

                  {visibleColumns.nextDue && (
                    <td className="px-6 py-4 text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">
                      {o.status === "cancelled" || o.status === "completed" ? "—" : fmtDateTime(o.nextDueDate)}
                    </td>
                  )}

                  {visibleColumns.status && (
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${badge(o.status)}`}>
                        {o.status || "—"}
                      </span>
                    </td>
                  )}

                  <td className="px-6 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => setViewSub(o)}
                      className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 dark:hover:bg-blue-950/40 transition inline-flex items-center gap-1 text-xs">
                      <Eye size={15} /> <ChevronRight size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination page={page} totalPages={totalPages} totalCount={totalCount} limit={limit} onPageChange={setPage} onLimitChange={setLimit} />
      </div>

      {viewSub && <SubscriptionDetailDrawer sub={viewSub} onClose={closeView} />}
    </div>
  );
}