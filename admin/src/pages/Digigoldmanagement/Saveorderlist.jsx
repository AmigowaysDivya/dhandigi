import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Download,
  ChevronDown,
  FileText,
  FileDown,
  Sheet,
  Printer,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  X,
  AlertCircle,
  Search,
  Check,
  Copy,
  Pencil,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { usePermissions } from "../../utils/usePermissions";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import AdvancedDateRangePicker from "../../components/ui/AdvancedDateRangePicker";
import MultiSelectDropdown from "../../components/ui/MultiSelectDropdown";

const EDIT_ORDER_PATH = "/digigold-new-order";

const CUSTOMER_VIEW_PATH = (id) => `/customers/view/${id}`;

const parseDate = (d) => {
  if (!d) return null;
  if (d instanceof Date) return d;
  const m = String(d).match(
    /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM))?/i,
  );
  if (m) {
    let [, dd, mo, yyyy, hh = "0", mm = "0", ss = "0", ampm] = m;
    let hour = parseInt(hh, 10);
    if (ampm) {
      if (ampm.toUpperCase() === "PM" && hour !== 12) hour += 12;
      if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
    }
    return new Date(+yyyy, +mo - 1, +dd, hour, +mm, +ss);
  }
  return new Date(d);
};

const toYMD = (d) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`
    : undefined;

const fmtDate = (d) => formatSystemDate(parseDate(d), "—");

const fmtDateTime = (date) => { return formatSystemDate(parseDate(date), "—"); };

const dt = (d) => formatSystemDate(parseDate(d), "—");

const cap = (s) =>
  String(s ?? "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());

const fmtCarat = (c) => {
  if (!c) return "";
  const s = String(c).trim();
  return /^\d{1,2}$/.test(s) ? `${s}K` : s.toUpperCase();
};

const formatCurrency = (val) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);

const money = (v) =>
  v != null && v !== ""
    ? `₹${Number(v).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : "—";

const paise = (v) => (v != null && v !== "" ? money(Number(v) / 100) : "");

const pdfMoney = (val) =>
  `Rs. ${(Number(val) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

const parseJson = (v) => {
  if (!v) return null;
  if (typeof v === "object") return v;
  try {
    const j = JSON.parse(v);
    return typeof j === "string" ? parseJson(j) : j;
  } catch {
    return null;
  }
};

const fmtEpoch = (ms) => { return formatSystemDate(ms, "-"); };

const isSipOrder = (o) => String(o?.orderType || "").toLowerCase() === "sip";
const planLabel = (o) => (isSipOrder(o) ? "SIP" : "Quick Saving");

const PLAN_BADGE = {
  sip: "bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800",
  save: "bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
};

const STATUS_BADGE = {
  paid: "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  success:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  approved:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  pending:
    "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  failed:
    "bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
  rejected:
    "bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900",
};

const badge = (s = "") =>
  STATUS_BADGE[s.toLowerCase()] ??
  "bg-gray-100 text-gray-600 border border-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

const EXPORT_HEAD = [
  "S.No",
  "Order No",
  "Plan Type",
  "Customer Name",
  "Mobile Number",
  "Metal",
  "Weight (g)",
  "Rate",
  "Total Amount",
  "Payment Type",
  "Status",
  "Transaction ID",
  "Date",
];

const TONES = {
  green:
    "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800",
  amber:
    "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800",
  red: "bg-red-50 text-red-600 ring-red-200 dark:bg-red-950/40 dark:text-red-400 dark:ring-red-900",
  gray: "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
};

const toneOf = (s = "") => {
  const v = String(s).toLowerCase();
  if (["success", "paid", "approved", "completed"].includes(v)) return "green";
  if (["pending", "unpaid"].includes(v)) return "amber";
  if (["failed", "rejected", "cancelled"].includes(v)) return "red";
  return "gray";
};

function Chip({ label, prefix }) {
  if (!label) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${TONES[toneOf(label)]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {prefix ? `${prefix}: ` : ""}
      {label}
    </span>
  );
}

function CopyButton({ text, className = "" }) {
  const [done, setDone] = useState(false);
  if (!text) return null;
  return (
    <button
      type="button"
      title="Copy"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(String(text));
        setDone(true);
        toast.success("Copied");
        setTimeout(() => setDone(false), 1500);
      }}
      className={`shrink-0 rounded-md p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-green-700 dark:hover:bg-slate-700 dark:hover:text-emerald-400 ${className}`}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function CustomerIdLink({ user, onNavigate, copy = true }) {
  const id = user?.id ?? user?.userId;
  if (!user?.customerId) return <span>—</span>;
  return (
    <span className="inline-flex items-center gap-0.5">
      {id ? (
        <Link
          to={CUSTOMER_VIEW_PATH(id)}
          onClick={(e) => {
            e.stopPropagation();
            onNavigate?.();
          }}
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
          <Link
            to={link}
            className="min-w-0 break-all text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            {String(value)}
          </Link>
        ) : (
          <p
            className={`min-w-0 break-all text-sm font-medium text-gray-800 dark:text-slate-100 ${
              mono ? "font-mono text-[13px]" : ""
            }`}
          >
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
      <div
        className={`grid gap-x-8 gap-y-4 ${
          cols === 3
            ? "grid-cols-2 sm:grid-cols-3"
            : "grid-cols-1 sm:grid-cols-2"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

function IdBlock({ label, hint, value, multiline = false }) {
  return (
    <div className="rounded-xl border border-gray-200 p-4 dark:border-slate-700">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">
            {label}
          </p>
          <p className="text-xs text-gray-400 dark:text-slate-500">{hint}</p>
        </div>
        <CopyButton text={value} />
      </div>
      <p
        className={`mt-3 rounded-lg bg-gray-50 px-3 py-2 font-mono text-[13px] dark:bg-slate-900/60 ${
          multiline
            ? "max-h-48 overflow-auto whitespace-pre-wrap break-all"
            : "break-all"
        } ${
          value
            ? "text-gray-800 dark:text-slate-100"
            : "text-gray-400 dark:text-slate-500"
        }`}
      >
        {value || "Not available"}
      </p>
    </div>
  );
}

function GatewayDetails({ raw }) {
  const [showRaw, setShowRaw] = useState(false);
  const j = parseJson(raw);
  const root = j?.payload || j;

  if (!root || typeof root !== "object") {
    return (
      <IdBlock
        label="Gateway response"
        hint="Raw response saved for this order"
        value={raw}
        multiline
      />
    );
  }

  if (Array.isArray(root.payments)) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-gray-200 p-4 dark:border-slate-700">
          <p className="mb-1 text-sm font-semibold text-gray-800 dark:text-slate-100">
            Payments recorded by admin
          </p>
          <p className="mb-4 text-xs text-gray-400 dark:text-slate-500">
            Entered manually when the order was created
          </p>
          <div className="space-y-4">
            {root.payments.map((p, i) => (
              <div
                key={i}
                className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-gray-100 pt-4 first:border-t-0 first:pt-0 dark:border-slate-700 sm:grid-cols-2"
              >
                <Field label="Mode" value={cap(p.mode)} />
                <Field label="Amount" value={money(p.amount)} />
                <Field label="Transaction ID" value={p.txn_id} copy mono />
                <Field label="Bank account" value={p.bank_account} />
                <Field label="Bank name" value={p.bank_name} />
                <Field label="Notes" value={p.notes} />
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowRaw((p) => !p)}
          className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          {showRaw ? "Hide raw response" : "Show raw response"}
        </button>
        {showRaw && (
          <IdBlock label="Raw response" hint="Exactly as saved" value={raw} multiline />
        )}
      </div>
    );
  }

  const list = Array.isArray(root.paymentDetails) ? root.paymentDetails : [];
  const pd =
    list.find((d) => String(d?.state).toUpperCase() === "COMPLETED") ||
    list[0] ||
    {};
  const rail = pd.rail || {};
  const inst = pd.instrument || {};

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 p-4 dark:border-slate-700">
        <div className="mb-4 flex items-center justify-between">
          <div className="min-w-0 flex-1 lg:flex-none">
            <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">
              Gateway response
            </p>
            <p className="text-xs text-gray-400 dark:text-slate-500">
              Payment details sent by the gateway
            </p>
          </div>
          <Chip label={cap(root.state || pd.state)} />
        </div>

        <Group title="Order">
          <Field label="Merchant order ID" value={root.merchantOrderId} copy mono />
          <Field label="Gateway order ID" value={root.orderId} copy mono />
          <Field label="Amount" value={paise(root.amount)} />
          <Field label="Fee" value={paise(root.feeAmount)} />
          <Field label="Event" value={cap(j?.event?.replace(/\./g, " "))} />
        </Group>

        <Group title="Payment">
          <Field label="Transaction ID" value={pd.transactionId} copy mono />
          <Field label="Payment mode" value={cap(pd.paymentMode)} />
          <Field label="Paid at" value={fmtEpoch(pd.timestamp)} />
          <Field label="Status" value={cap(pd.state)} />
          <Field label="UTR" value={rail.utr} copy mono />
          <Field label="UPI transaction ID" value={rail.upiTransactionId} copy mono />
          <Field label="UPI ID (VPA)" value={rail.vpa} mono />
          <Field label="Mandate number (UMN)" value={rail.umn} copy mono />
        </Group>

        <Group title="Bank">
          <Field label="Account type" value={cap(inst.accountType)} />
          <Field label="Bank ID" value={inst.bankId} />
          <Field label="IFSC" value={inst.ifsc} mono />
          <Field label="Account number" value={inst.maskedAccountNumber} mono />
        </Group>
      </div>

      <button
        type="button"
        onClick={() => setShowRaw((p) => !p)}
        className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
      >
        {showRaw ? "Hide raw response" : "Show raw response"}
      </button>
      {showRaw && (
        <IdBlock label="Raw response" hint="Exactly as saved" value={raw} multiline />
      )}
    </div>
  );
}

// ---------- Approve Modal ----------
function ApproveModal({ order, onClose, onDone }) {
  const [txnId, setTxnId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (action) => {
    const token = localStorage.getItem("token");
    if (!token) { onClose(); return; }
    setBusy(true);
    setError("");
    try {
      const endpoint =
        action === "approve"
          ? "admin-approve-digi-order"
          : "admin-reject-digi-order";
      const response = await fetch(GetbaseUrl_Url(endpoint), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: order.id,
          transaction_id: txnId,
          admin_note: note,
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.message || "Request failed");
      if (json.success) {
        toast.success(json.message || `Order ${action}d successfully.`);
        onDone(action, order.id);
      } else {
        throw new Error(json.message || "Request failed");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#1c1f2b] dark:border dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b border-gray-100 dark:border-slate-700 flex items-start justify-between">
          <div>
            <p className="text-xs text-gray-400 dark:text-slate-400 font-medium uppercase tracking-wide">
              Order Review
            </p>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-slate-100">
              {order.orderNo}
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
              {formatCurrency(order.totalAmount)} · {cap(order.metalType)} ·{" "}
              {order.goldGrams ? `${Number(order.goldGrams).toFixed(4)} g` : ""}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1.5">
              Transaction / Reference ID
            </label>
            <input
              value={txnId}
              onChange={(e) => setTxnId(e.target.value)}
              placeholder="e.g. UTR1234567890"
              className="w-full border border-gray-200 dark:border-slate-700 dark:bg-[#151722] dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1.5">
              Admin Note
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note for audit trail…"
              className="w-full border border-gray-200 dark:border-slate-700 dark:bg-[#151722] dark:text-slate-100 rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>
          {error && (
            <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 rounded-lg">
              <AlertCircle size={14} /> {error}
            </div>
          )}
        </div>

        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={() => submit("reject")}
            disabled={busy}
            className="flex-1 flex items-center justify-center gap-2 border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 px-4 py-2.5 rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            <XCircle size={15} /> Reject
          </button>
          <button
            onClick={() => submit("approve")}
            disabled={busy}
            className="flex-1 flex items-center justify-center gap-2 bg-green-800 hover:bg-green-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            <CheckCircle size={15} /> {busy ? "Processing…" : "Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Spinner helper ----------
function Spinner({ size = 14 }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

// ---------- Order Detail Drawer ----------
const ORDER_TABS = [
  { key: "overview", label: "Overview" },
  { key: "payment", label: "Payment" },
  { key: "gateway", label: "Gateway" },
];

function OrderDrawer({ order, onClose, onDownload, downloadingId }) {
  const [tab, setTab] = useState("overview");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => setTab("overview"), [order?.id]);

  if (!order) return null;

  const user = order.user || {};
  const userId = user.id ?? user.userId;
  const base  = Number(order.amount) || 0;
  const gst   = Number(order.gst) || 0;
  const total = Number(order.totalAmount) || 0;
  const extra = +(total - base - gst).toFixed(2);
  const metal = order.metalType
    ? `${cap(order.metalType)}${order.caratType ? " " + fmtCarat(order.caratType) : ""}`
    : "Metal";

  const isDownloading = downloadingId === order.id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 flex h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1c1f2b]">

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
              {formatPhoneNumber(user) && <span>• {formatPhoneNumber(user)}</span>}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-700 dark:bg-slate-800 dark:text-slate-200">
                {order.orderNo}
                <CopyButton text={order.orderNo} className="!p-1" />
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  PLAN_BADGE[isSipOrder(order) ? "sip" : "save"]
                }`}
              >
                {planLabel(order)}
              </span>
              <Chip label={order.paymentStatus} prefix="Payment" />
              {order.orderStatus && <Chip label={order.orderStatus} prefix="Order" />}
            </div>
          </div>

          {/* Download invoice + Close */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onDownload?.(order)}
              disabled={isDownloading}
              title="Download invoice PDF"
              className="flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-800 transition hover:bg-green-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
            >
              {isDownloading ? <Spinner size={13} /> : <FileDown size={13} />}
              {isDownloading ? "Downloading…" : "Invoice"}
            </button>

            <button
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mx-6 grid grid-cols-3 divide-x divide-gray-200 rounded-xl bg-gray-50 py-3 dark:divide-slate-700 dark:bg-slate-900/50">
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Total amount</p>
            <p className="mt-0.5 text-xl font-bold text-green-800 dark:text-emerald-400">
              {money(order.totalAmount)}
            </p>
          </div>
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">{metal}</p>
            <p className="mt-0.5 text-xl font-bold text-gray-800 dark:text-slate-100">
              {order.goldGrams}{" "}
              <span className="text-sm font-medium text-gray-400">g</span>
            </p>
          </div>
          <div className="px-4">
            <p className="text-xs text-gray-400 dark:text-slate-500">Rate per gram</p>
            <p className="mt-0.5 text-xl font-bold text-gray-800 dark:text-slate-100">
              {money(order.goldRate)}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-200 px-6 dark:border-slate-700">
          {ORDER_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                tab === t.key
                  ? "border-green-700 text-green-800 dark:border-emerald-400 dark:text-emerald-400"
                  : "border-transparent text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {tab === "overview" && (
            <>
              <Group title="Customer">
                <Field
                  label="Customer ID"
                  value={user.customerId}
                  copy
                  link={userId ? CUSTOMER_VIEW_PATH(userId) : undefined}
                />
                <Field label="Name" value={user.fullName} />
                <Field label="Mobile" value={formatPhoneNumber(user)} />
                <Field label="Email" value={user.email} />
              </Group>
              <Group title="Order">
                <Field label="Order no" value={order.orderNo} copy mono />
                <Field label="Plan type" value={planLabel(order)} />
                {isSipOrder(order) && (
                  <Field label="SIP installment no" value={order.sipInstallmentNo} />
                )}
                <Field label="Metal" value={cap(order.metalType)} />
                <Field label="Purity" value={fmtCarat(order.caratType)} />
                <Field label="Order status" value={cap(order.orderStatus)} />
                <Field label="Order date" value={dt(order.orderDate || order.createdAt)} />
                <Field label="Created" value={dt(order.createdAt)} />
                <Field label="Last updated" value={dt(order.updatedAt)} />
              </Group>
            </>
          )}

          {tab === "payment" && (
            <>
              <section className="mb-7">
                <h4 className="mb-3 border-b border-gray-200 pb-2 text-base font-bold text-gray-900 dark:border-slate-700 dark:text-slate-50">
                  Amount
                </h4>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-gray-500 dark:text-slate-400">Base amount</dt>
                    <dd className="font-medium text-gray-800 dark:text-slate-100">{money(order.amount)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500 dark:text-slate-400">GST</dt>
                    <dd className="font-medium text-gray-800 dark:text-slate-100">{money(order.gst)}</dd>
                  </div>
                  {Math.abs(extra) > 0.005 && (
                    <div className="flex justify-between">
                      <dt className="text-gray-500 dark:text-slate-400">Charges / adjustments</dt>
                      <dd className="font-medium text-gray-800 dark:text-slate-100">{money(extra)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-dashed border-gray-300 pt-3 dark:border-slate-600">
                    <dt className="font-semibold text-gray-800 dark:text-slate-100">Total</dt>
                    <dd className="text-base font-bold text-green-800 dark:text-emerald-400">{money(order.totalAmount)}</dd>
                  </div>
                </dl>
              </section>

              <Group title="Metal purchased" cols={3}>
                <Field label="Metal" value={cap(order.metalType)} />
                <Field label="Purity" value={fmtCarat(order.caratType)} />
                <Field label="Rate per gram" value={money(order.goldRate)} />
                <Field label="Weight (g)" value={order.goldGrams} />
              </Group>

              <Group title="Transaction">
                <Field label="Payment status" value={cap(order.paymentStatus)} />
                <Field label="Payment type" value={cap(order.paymentType)} />
                <Field label="Gateway" value={cap(order.gatewayName)} />
                <Field label="Transaction ID" value={order.txnId} copy mono />
              </Group>
            </>
          )}

          {tab === "gateway" && (
            <div className="space-y-4">
              <IdBlock
                label="Transaction ID"
                hint="Bank UTR or payment reference"
                value={order.txnId}
              />
              <IdBlock
                label="Gateway order ID"
                hint="Reference created by the payment gateway"
                value={order.gatewayOrderId}
              />
              <GatewayDetails raw={order.gatewayResponse} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Main Page ----------
export default function SaveOrderList() {
  const navigate = useNavigate();
  const { canView, canEdit, canExcel, canPdf, canPrint, isAdmin } =
    usePermissions("Digigold Management - Save Order");

  // Data & pagination
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([]);
  const [phoneInput, setPhoneInput] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [selectedPlanTypes, setSelectedPlanTypes] = useState([]);
  const [selectedMetals, setSelectedMetals] = useState([]);
  const [selectedPayments, setSelectedPayments] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState(["approved"]);

  // Sorting
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  // Modals & drawers
  const [approveOrder, setApproveOrder] = useState(null);
  const [viewOrder, setViewOrder] = useState(null);
  const closeView = useCallback(() => setViewOrder(null), []);

  // Invoice download state
  const [downloadingId, setDownloadingId] = useState(null);

  // Dropdown states
  const [showColumns, setShowColumns] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportRef = useRef(null);
  const columnRef = useRef(null);
  const reqId = useRef(0);

  const [visibleColumns, setVisibleColumns] = useState({
    orderNo: true,
    planType: true,
    customer: true,
    metal: true,
    goldRate: true,
    amount: true,
    paymentType: true,
    paymentStatus: true,
    txnId: true,
    date: true,
  });

  const columns = [
    { key: "orderNo", label: "Order No" },
    { key: "planType", label: "Plan Type" },
    { key: "customer", label: "Customer" },
    { key: "metal", label: "Metal & Grams" },
    { key: "goldRate", label: "Gold Rate" },
    { key: "amount", label: "Total Amount" },
    { key: "paymentType", label: "Payment Type" },
    { key: "paymentStatus", label: "Payment Status" },
    { key: "txnId", label: "Transaction ID" },
    { key: "date", label: "Date" },
  ];

  const visibleCount = Object.values(visibleColumns).filter(Boolean).length;

  const handleColumnToggle = (key) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const t = setTimeout(() => setCustomerPhone(phoneInput.trim()), 400);
    return () => clearTimeout(t);
  }, [phoneInput]);

  const openEdit = (order) => {
    if (isSipOrder(order)) return;
    const editPayload = { ...order, prefillAmount: order.totalAmount };
    sessionStorage.setItem("editOrder", JSON.stringify(editPayload));
    navigate(`${EDIT_ORDER_PATH}?edit=${order.id}`, {
      state: { order: editPayload },
    });
  };

  useEffect(() => {
    const onDown = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target))
        setExportDropdownOpen(false);
      if (columnRef.current && !columnRef.current.contains(e.target))
        setShowColumns(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const postApi = useCallback(
    async (path, body) => {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Your session has expired. Please log in again.");
        localStorage.clear();
        navigate("/login");
        return null;
      }
      const res = await fetch(GetbaseUrl_Url(path), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      return res.json();
    },
    [navigate],
  );

  const getFilterPayload = useCallback(
    () => ({
      search,
      customerIds: selectedCustomerIds,
      customerPhone,
      plan_type: selectedPlanTypes.join(","),
      metal_type: selectedMetals.join(","),
      payment_type: selectedPayments.join(","),
      payment_status: selectedStatuses,
      date_from: toYMD(dateRange.from),
      date_to: toYMD(dateRange.to),
      sortField,
      sortOrder,
    }),
    [
      search, selectedCustomerIds, customerPhone,
      selectedPlanTypes, selectedMetals, selectedPayments,
      selectedStatuses, dateRange, sortField, sortOrder,
    ],
  );

  const fetchOrders = useCallback(async () => {
    const myId = ++reqId.current;
    setLoading(true);
    try {
      const data = await postApi("admin-save-order-list", {
        page,
        limit,
        ...getFilterPayload(),
      });
      if (myId !== reqId.current || !data) return;
      if (data.success) {
        setOrders(data.data || []);
        setTotalPages(data.totalPages || 1);
        setTotalCount(data.totalCount || 0);
      } else {
        toast.error(data.message || "Failed to load orders");
      }
    } catch (err) {
      console.error("Order fetch error:", err);
      toast.error("Failed to load orders");
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, [page, limit, postApi, getFilterPayload]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  useEffect(() => { setPage(1); }, [
    search, dateRange, selectedCustomerIds, customerPhone,
    selectedPlanTypes, selectedMetals, selectedPayments,
    selectedStatuses, limit, sortField, sortOrder,
  ]);

  // ── Invoice download ──────────────────────────────────────────────────────
  const downloadInvoice = useCallback(async (order) => {
    const token = localStorage.getItem("token");
    if (!token) return;

    setDownloadingId(order.id);
    try {
      const res = await fetch(
        GetbaseUrl_Url(`admin/digigold/order/${order.id}/invoice`),
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.message || "Invoice generation failed");
        return;
      }

      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `Invoice-${order.orderNo || order.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Invoice downloaded");
    } catch (err) {
      toast.error("Could not download invoice");
      console.error("Invoice download error:", err);
    } finally {
      setDownloadingId(null);
    }
  }, []);
  // ─────────────────────────────────────────────────────────────────────────

  const handleSort = (field) => {
    if (sortField !== field) { setSortField(field); setSortOrder("asc"); }
    else if (sortOrder === "asc") { setSortOrder("desc"); }
    else { setSortField(""); setSortOrder(""); }
  };

  const renderSortTh = (field, label, align = "left") => (
    <th
      onClick={() => handleSort(field)}
      className={`cursor-pointer select-none px-6 py-4 text-${align} text-sm font-semibold text-slate-700 dark:text-slate-200`}
    >
      <div className={`flex items-center gap-2 ${align === "right" ? "justify-end" : ""}`}>
        {label}
        {sortField === field
          ? sortOrder === "asc" ? "▲" : "▼"
          : <span className="text-gray-400 dark:text-slate-500">⇅</span>}
      </div>
    </th>
  );

  const handleApprovalDone = () => { setApproveOrder(null); fetchOrders(); };

  const isBank = (o) => {
    const pt = (o.paymentType || "").toLowerCase().replace(/[\s-]+/g, "_");
    return ["bank_transfer", "manual", "cash"].includes(pt);
  };

  const needsApproval = (o) => {
    if (isSipOrder(o)) return false;
    const status = (o.paymentStatus || "").toLowerCase();
    return isBank(o) && !["paid", "success", "approved", "rejected"].includes(status);
  };

  const isApproved = (o) => {
    if (isSipOrder(o)) return false;
    const status = (o.paymentStatus || "").toLowerCase();
    return isBank(o) && ["paid", "success", "approved"].includes(status);
  };

  // ---------- Exports ----------
  const rangeLabel = () => {
    const f = fmtDate(dateRange.from);
    const t = fmtDate(dateRange.to);
    if (f !== "—" && t !== "—") return `${f} to ${t}`;
    if (f !== "—") return `From ${f}`;
    if (t !== "—") return `Till ${t}`;
    return "All dates";
  };

  const fileStamp = () => {
    const f = toYMD(dateRange.from);
    const t = toYMD(dateRange.to);
    if (f && t) return `${f}_to_${t}`;
    if (f) return `from_${f}`;
    if (t) return `till_${t}`;
    return toYMD(new Date());
  };

  const fetchAllForExport = async () => {
    const data = await postApi("admin-save-order-list", {
      all: true,
      ...getFilterPayload(),
    });
    if (!data) return [];
    if (!data.success) { toast.error(data.message || "Export failed"); return []; }
    return data.data || [];
  };

  const baseExportRow = (order, i) => [
    i + 1,
    order.orderNo || "-",
    planLabel(order),
    order.user?.fullName || "-",
    formatPhoneNumber(order.user, "-"),
    cap(order.metalType) || "-",
    order.goldGrams ? Number(order.goldGrams).toFixed(4) : "-",
  ];

  const exportExcel = (list) => {
    const aoa = [
      ["Save Gold Orders"],
      [`Date Range: ${rangeLabel()}`],
      [`Generated on: ${fmtDate(new Date())}`],
      [],
      EXPORT_HEAD,
      ...list.map((o, i) => [
        ...baseExportRow(o, i),
        Number(o.goldRate) || 0,
        Number(o.totalAmount) || 0,
        cap(o.paymentType) || "-",
        cap(o.paymentStatus) || "-",
        o.txnId || "-",
        fmtDate(o.createdAt),
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [6, 16, 14, 22, 16, 10, 14, 14, 16, 16, 14, 26, 14].map((wch) => ({ wch }));
    ws["!merges"] = [0, 1, 2].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: EXPORT_HEAD.length - 1 },
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Save Orders");
    XLSX.writeFile(wb, `Save_Orders_${fileStamp()}.xlsx`);
  };

  const exportPdf = (list) => {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(16);
    doc.text("Save Gold Orders", 14, 14);
    doc.setFontSize(10);
    doc.text(`Date Range: ${rangeLabel()}`, 14, 21);
    doc.text(`Generated on: ${fmtDate(new Date())}`, 14, 27);
    autoTable(doc, {
      startY: 32,
      head: [EXPORT_HEAD],
      body: list.map((o, i) => [
        ...baseExportRow(o, i),
        pdfMoney(o.goldRate),
        pdfMoney(o.totalAmount),
        cap(o.paymentType) || "-",
        cap(o.paymentStatus) || "-",
        o.txnId || "-",
        fmtDate(o.createdAt),
      ]),
      styles: { fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [22, 101, 52] },
      columnStyles: { 7: { halign: "right" }, 8: { halign: "right" } },
    });
    const pages = doc.internal.getNumberOfPages();
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.text(`Page ${i} of ${pages}`, w - 14, h - 6, { align: "right" });
    }
    doc.save(`Save_Orders_${fileStamp()}.pdf`);
  };

  const exportPrint = (list) => {
    const rows = list
      .map(
        (o, i) => `<tr>
          ${baseExportRow(o, i).map((v) => `<td>${esc(v)}</td>`).join("")}
          <td class="r">${esc(formatCurrency(o.goldRate))}</td>
          <td class="r">${esc(formatCurrency(o.totalAmount))}</td>
          <td>${esc(cap(o.paymentType) || "-")}</td>
          <td>${esc(cap(o.paymentStatus) || "-")}</td>
          <td>${esc(o.txnId || "-")}</td>
          <td>${esc(fmtDate(o.createdAt))}</td>
        </tr>`,
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Save Gold Orders</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111}
        h2{margin:0 0 4px;color:#166534}
        p{margin:2px 0;font-size:12px;color:#444}
        table{width:100%;border-collapse:collapse;margin-top:14px;font-size:10px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db;word-break:break-all}
        .r{text-align:right}
        tr{page-break-inside:avoid}
        thead{display:table-header-group}
      </style></head><body>
      <h2>Save Gold Orders</h2>
      <p>Date Range: ${esc(rangeLabel())}</p>
      <p>Generated on: ${esc(fmtDate(new Date()))}</p>
      <table><thead><tr>${EXPORT_HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table>
      </body></html>`;

    const w = window.open("", "_blank");
    if (!w) { toast.error("Please allow pop-ups to print"); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const handleExport = async (type) => {
    setExportDropdownOpen(false);
    setExporting(true);
    try {
      const list = await fetchAllForExport();
      if (!list.length) { toast.info("No data to export"); return; }
      if (type === "excel") exportExcel(list);
      else if (type === "pdf") exportPdf(list);
      else if (type === "print") exportPrint(list);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setDateRange({ from: null, to: null });
    setSelectedCustomerIds([]);
    setPhoneInput("");
    setCustomerPhone("");
    setSelectedPlanTypes([]);
    setSelectedMetals([]);
    setSelectedPayments([]);
    setSelectedStatuses(["approved"]);
  };

  const labelClass =
    "block mb-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wider whitespace-nowrap";

  const thClass =
    "px-6 py-4 text-left text-sm font-semibold text-slate-700 dark:text-slate-200";

  return (
    <div className="text-slate-800 dark:text-slate-100">
      {/* Top Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">
            Save Gold Orders
          </h2>
          <p className="mt-0.5 text-sm text-gray-400 dark:text-slate-400">
            DigiGold · Quick Saving &amp; SIP
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="mb-5 grid grid-cols-1 gap-3 lg:flex lg:flex-wrap lg:items-end">
        <div className="w-full min-w-0 lg:max-w-xs lg:flex-1">
          <label className={labelClass}>Search</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search orders..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>
        </div>

        <div className="w-full lg:w-[220px]">
          <label className={labelClass}>Date Range</label>
          <div className="h-10 w-full [&>div]:w-full [&_button]:w-full">
            <AdvancedDateRangePicker
              defaultFrom={dateRange?.from}
              defaultTo={dateRange?.to}
              onApply={({ from, to }) => setDateRange({ from, to })}
            />
          </div>
        </div>

        <div className="w-full lg:w-[170px]">
          <MultiSelectDropdown
            label="Customers"
            placeholder="Choose customers"
            apiUrl="customer/dropdown-list"
            value={selectedCustomerIds}
            onChange={(ids) => setSelectedCustomerIds(ids)}
          />
        </div>

        <div className="w-full lg:w-[160px]">
          <MultiSelectDropdown
            label="Plan Type"
            placeholder="Choose plans"
            options={[
              { label: "Quick Saving", value: "save" },
              { label: "SIP", value: "sip" },
            ]}
            value={selectedPlanTypes}
            onChange={(plans) => setSelectedPlanTypes(plans)}
          />
        </div>

        <div className="w-full lg:w-[150px]">
          <MultiSelectDropdown
            label="Metal Type"
            placeholder="Choose metals"
            options={[
              { label: "Gold", value: "gold" },
              { label: "Silver", value: "silver" },
            ]}
            value={selectedMetals}
            onChange={(metals) => setSelectedMetals(metals)}
          />
        </div>

        <div className="w-full lg:w-[160px]">
          <MultiSelectDropdown
            label="Status"
            placeholder="Choose statuses"
            options={[
              { label: "Pending", value: "pending" },
              { label: "Approved", value: "approved" },
              { label: "Failed", value: "failed" },
              { label: "Rejected", value: "rejected" },
            ]}
            value={selectedStatuses}
            onChange={(statuses) => setSelectedStatuses(statuses)}
          />
        </div>

        <div className="w-full lg:w-[160px]">
          <MultiSelectDropdown
            label="Payment"
            placeholder="Choose payments"
            options={[
              { label: "Online / UPI", value: "online" },
              { label: "Bank Transfer", value: "bank_transfer" },
              { label: "Manual", value: "manual" },
              { label: "Cash", value: "cash" },
            ]}
            value={selectedPayments}
            onChange={(payments) => setSelectedPayments(payments)}
          />
        </div>

        <div className="flex w-full items-end gap-2 lg:ml-auto lg:w-auto">
          {/* Columns toggle */}
          <div ref={columnRef} className="relative min-w-0 flex-1 lg:flex-none">
            <label className={labelClass}>&nbsp;</label>
            <button
              type="button"
              onClick={() => setShowColumns((p) => !p)}
              className="h-10 w-full whitespace-nowrap rounded-xl border border-gray-200 bg-white px-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 lg:w-auto lg:px-4"
            >
              Columns
            </button>
            {showColumns && (
              <div className="absolute left-0 top-full z-50 mt-2 max-h-80 w-56 overflow-y-auto rounded-xl border border-gray-200 bg-white p-3 shadow-xl dark:border-gray-700 dark:bg-gray-800 sm:left-auto sm:right-0">
                <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Toggle Columns
                </div>
                {columns.map((col) => (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-700/50"
                  >
                    <input
                      type="checkbox"
                      checked={!!visibleColumns?.[col.key]}
                      onChange={() => handleColumnToggle(col.key)}
                      className="cursor-pointer rounded accent-green-700"
                    />
                    <span>{col.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Clear */}
          <div>
            <label className={`${labelClass} invisible`}>Clear</label>
            <button
              type="button"
              onClick={clearFilters}
              className="h-10 w-full whitespace-nowrap rounded-xl border border-gray-200 bg-white px-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 lg:w-auto lg:px-4"
            >
              Clear
            </button>
          </div>

          {/* Export */}
          {(isAdmin || canExcel || canPdf || canPrint) && (
            <div className="relative min-w-0 flex-1 lg:flex-none" ref={exportRef}>
              <label className={`${labelClass} invisible`}>Export</label>
              <button
                disabled={exporting}
                onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
                className="flex h-10 w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-green-800 px-2 text-sm font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 lg:w-auto lg:gap-2 lg:px-4"
              >
                <Download size={16} />
                {exporting ? "Exporting..." : "Export"}
                <ChevronDown size={14} />
              </button>
              {exportDropdownOpen && (
                <div className="absolute right-0 z-50 mt-2 w-48 rounded-xl border border-slate-200 bg-white py-2 shadow-xl dark:border-slate-700 dark:bg-[#1c1f2b]">
                  {(isAdmin || canPdf) && (
                    <button type="button" onClick={() => handleExport("pdf")}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
                      <FileText size={16} className="text-red-500" /> PDF
                    </button>
                  )}
                  {(isAdmin || canExcel) && (
                    <button type="button" onClick={() => handleExport("excel")}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
                      <Sheet size={16} className="text-emerald-600" /> Excel
                    </button>
                  )}
                  {(isAdmin || canPrint) && (
                    <button type="button" onClick={() => handleExport("print")}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#252836]">
                      <Printer size={16} className="text-blue-500" /> Print
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#1c1f2b]">
              <tr>
                <th className={thClass}>S.No</th>
                {visibleColumns.orderNo && renderSortTh("orderNo", "Order No")}
                {visibleColumns.planType && <th className={thClass}>Plan Type</th>}
                {visibleColumns.customer && <th className={thClass}>Customer</th>}
                {visibleColumns.metal && <th className={thClass}>Metal & Grams</th>}
                {visibleColumns.goldRate && renderSortTh("goldRate", "Gold Rate", "right")}
                {visibleColumns.amount && renderSortTh("totalAmount", "Total Amount", "right")}
                {visibleColumns.paymentType && <th className={thClass}>Payment</th>}
                {visibleColumns.paymentStatus && <th className={thClass}>Status</th>}
                {visibleColumns.txnId && <th className={thClass}>Transaction ID</th>}
                {visibleColumns.date && renderSortTh("createdAt", "Date")}
                <th className="px-6 py-4 text-center text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={visibleCount + 2} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={visibleCount + 2} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No orders found. Try adjusting filters.
                  </td>
                </tr>
              ) : (
                orders.map((order, index) => {
                  const sip = isSipOrder(order);
                  const isDownloadingThis = downloadingId === order.id;

                  return (
                    <tr
                      key={order.id}
                      className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#1c1f2b]"
                    >
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {(page - 1) * limit + index + 1}
                      </td>

                      {visibleColumns.orderNo && (
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-slate-100">
                          {order.orderNo || "—"}
                        </td>
                      )}

                      {visibleColumns.planType && (
                        <td className="px-6 py-4 text-sm">
                          <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${PLAN_BADGE[sip ? "sip" : "save"]}`}>
                            {planLabel(order)}
                          </span>
                          {sip && order.sipInstallmentNo && (
                            <span className="mt-1 block text-xs text-slate-400 dark:text-slate-500">
                              Installment #{order.sipInstallmentNo}
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.customer && (
                        <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {order.user?.fullName || "—"}
                          </p>
                          <p className="text-xs">
                            <CustomerIdLink user={order.user} copy={false} />
                          </p>
                          <p className="text-xs text-slate-400 dark:text-slate-500">
                            {formatPhoneNumber(order.user)}
                          </p>
                        </td>
                      )}

                      {visibleColumns.metal && (
                        <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {cap(order.metalType) || "—"}
                            {order.caratType ? ` · ${fmtCarat(order.caratType)}` : ""}
                          </span>
                          {order.goldGrams && (
                            <span className="block text-xs text-slate-400 dark:text-slate-500">
                              {Number(order.goldGrams).toFixed(4)} g
                            </span>
                          )}
                        </td>
                      )}

                      {visibleColumns.goldRate && (
                        <td className="px-6 py-4 text-right text-sm text-slate-700 dark:text-slate-300">
                          {formatCurrency(order.goldRate)}
                        </td>
                      )}

                      {visibleColumns.amount && (
                        <td className="px-6 py-4 text-right text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatCurrency(order.totalAmount)}
                        </td>
                      )}

                      {visibleColumns.paymentType && (
                        <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                          <span className="rounded-md border border-gray-200 bg-gray-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {cap(order.paymentType) || "—"}
                          </span>
                        </td>
                      )}

                      {visibleColumns.paymentStatus && (
                        <td className="px-6 py-4 text-sm">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badge(order.paymentStatus)}`}>
                            {order.paymentStatus || "—"}
                          </span>
                        </td>
                      )}

                      {visibleColumns.txnId && (
                        <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                          {order.txnId ? (
                            <span className="inline-flex items-center gap-0.5">
                              <span className="max-w-[180px] break-all font-mono text-xs">{order.txnId}</span>
                              <CopyButton text={order.txnId} className="!p-1" />
                            </span>
                          ) : "—"}
                        </td>
                      )}

                      {visibleColumns.date && (
                        <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300">
                          {fmtDateTime(order.createdAt)}
                        </td>
                      )}

                      {/* Actions */}
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">

                          {/* View */}
                          {(isAdmin || canView) && (
                            <button
                              onClick={() => setViewOrder(order)}
                              className="inline-flex items-center rounded-md p-1.5 text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                              title="View order details"
                            >
                              <Eye size={16} />
                            </button>
                          )}

                          {/* Download Invoice */}
                          {(isAdmin || canView) && (
                            <button
                              onClick={() => downloadInvoice(order)}
                              disabled={isDownloadingThis}
                              className="inline-flex items-center rounded-md p-1.5 text-green-700 transition hover:bg-green-50 disabled:opacity-40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                              title="Download invoice PDF"
                            >
                              {isDownloadingThis
                                ? <Spinner size={16} />
                                : <FileDown size={16} />}
                            </button>
                          )}

                          {/* Edit: Quick Saving only */}
                          {!sip && (isAdmin || canEdit) && (
                            <button
                              onClick={() => openEdit(order)}
                              className="inline-flex items-center rounded-md p-1.5 text-amber-600 transition hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40"
                              title="Edit order"
                            >
                              <Pencil size={16} />
                            </button>
                          )}

                          {needsApproval(order) && (isAdmin || canEdit) && (
                            <button
                              onClick={() => setApproveOrder(order)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              <Clock size={13} /> Review
                            </button>
                          )}

                          {isApproved(order) && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400">
                              <CheckCircle size={13} /> Approved
                            </span>
                          )}

                        </div>
                      </td>
                    </tr>
                  );
                })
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

      {/* Modals & Drawers */}
      {approveOrder && (
        <ApproveModal
          order={approveOrder}
          onClose={() => setApproveOrder(null)}
          onDone={handleApprovalDone}
        />
      )}

      {viewOrder && (
        <OrderDrawer
          order={viewOrder}
          onClose={closeView}
          onDownload={downloadInvoice}
          downloadingId={downloadingId}
        />
      )}
    </div>
  );
}