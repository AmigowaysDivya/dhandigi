import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Search,
  Printer,
  FileText,
  Sheet,
  X,
  User,
  TrendingUp,
  TrendingDown,
  Wallet,
  Coins,
  Gift,
  PiggyBank,
  ArrowUpDown,
  Phone,
  Mail,
  CalendarDays,
} from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { GetbaseUrl_Url } from "../../api/Urls";
import TablePagination from "../../components/ui/TablePagination";
import { usePermissions } from "../../utils/usePermissions";


const CUSTOMER_VIEW_PATH = (id) => `/customers/view/${id}`;
const FETCH_SIZE = 200;

// ---------- Helpers ----------
const num = (v) => Number(v) || 0;

const inr = (v) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num(v));

const pdfMoney = (v) =>
  `Rs. ${num(v).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const g4 = (v) => num(v).toFixed(4);

const cap = (s) =>
  String(s ?? "")
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

// any date -> "YYYY-MM-DD" in IST
const istDay = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x) ? "" : x.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

const showDay = (ymd) => {
  if (!ymd) return "—";
  const [y, m, d] = ymd.split("-");
  return `${d}-${m}-${y}`;
};

const isSilver = (m) => String(m ?? "").toLowerCase().includes("silver");
const metalName = (m, p) => `${isSilver(m) ? "Silver" : "Gold"}${p ? " " + p : ""}`;

// "24K", "24KT", "KT24", "24" -> "24"
const purityKey = (p) => String(p ?? "").replace(/\D/g, "");

// "24" -> "24K" for gold, "999" stays "999" for silver
const purityLabel = (k) => (Number(k) > 24 ? k : `${k}K`);

const pad = (n) => String(n).padStart(2, "0");

// date presets, all in IST
function presetRange(key) {
  const today = istDay(new Date());
  const [y, m] = today.split("-").map(Number);
  if (key === "month") return { from: `${y}-${pad(m)}-01`, to: today };
  if (key === "last_month") {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    const last = new Date(py, pm, 0).getDate();
    return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(last)}` };
  }
  if (key === "fy") return { from: `${m >= 4 ? y : y - 1}-04-01`, to: today };
  if (key === "30") {
    const d = new Date(Date.now() - 29 * 86400000);
    return { from: istDay(d), to: today };
  }
  return { from: "", to: "" };
}

const PRESETS = [
  { key: "30", label: "Last 30 days" },
  { key: "month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "fy", label: "This FY" },
  { key: "all", label: "All time" },
];

const PRODUCTS = [
  { value: "all", label: "Gold & Silver" },
  { value: "digigold", label: "Gold" },
  { value: "digisilver", label: "Silver" },
];

// type chip -> ledger kind
const TYPE_CHIPS = [
  { value: "all", label: "All", kind: null },
  { value: "quick_saving", label: "Quick Saving", kind: "Quick Saving" },
  { value: "sip", label: "SIP", kind: "SIP" },
  { value: "buy_gold", label: "Buy Gold", kind: "Buy Gold" },
  { value: "chit", label: "Chit", kind: "Chit" },
  { value: "sell", label: "Sell", kind: "Sell" },
  { value: "reward", label: "Rewards", kind: "Reward" },
];

const DEFAULT_FILTERS = { from: "", to: "", product: "all", purity: "all", type: "all" };

// ---------- Turn API data into ledger lines ----------
function buildEntries(raw) {
  const out = [];
  const push = (e) =>
    out.push({ ...e, day: istDay(e.date), ts: new Date(e.date).getTime() || 0 });

 (raw.orders || []).forEach((o) => {
  const metal = metalName(o.metal_type, o.purity);
  const rate = num(o.rate) ? ` @ ${inr(o.rate)}/g` : "";
  if (o.type === "sell") {
    push({
      date: o.date,
      kind: "Sell",
      ref: o.order_no,
      part: `Sold ${metal}${rate}`,
      metal: o.metal_type,
      purity: o.purity || "",          // ← ensure never undefined
      grams: -num(o.grams),
      inn: 0,
      out: num(o.total_amount) || num(o.amount),
      reward: 0,
    });
  } else {
    const label = o.type === "sip" ? "SIP" : "Quick Saving";
    const inst = o.sip_installment ? ` (installment ${o.sip_installment})` : "";
    const gst = num(o.gst) ? ` · incl. GST ${inr(o.gst)}` : "";
    push({
      date: o.date,
      kind: label,
      ref: o.order_no,
      part: `${metal}${rate}${inst}${gst}`,
      metal: o.metal_type,
      purity: o.purity || "",          // ← ensure never undefined
      grams: num(o.grams),
      inn: num(o.total_amount) || num(o.amount),
      out: 0,
      reward: 0,
    });
  }
});

  (raw.buy_gold || []).forEach((b) => {
    push({
      date: b.date,
      kind: "Buy Gold",
      ref: b.order_no,
      part: `${metalName(b.metal_type, b.purity)}${num(b.rate) ? ` @ ${inr(b.rate)}/g` : ""}`,
      metal: b.metal_type,
      purity: b.purity,
      grams: num(b.grams),
      inn: num(b.amount),
      out: 0,
      reward: 0,
    });
  });

  (raw.chit || []).forEach((c) => {
    (c.transactions || []).forEach((t, i) => {
      push({
        date: t.date,
        kind: "Chit",
        ref: c.passbook_number,
        part: `Installment ${i + 1} – ${cap(c.metal_type)}${num(t.rate) ? ` @ ${inr(t.rate)}/g` : ""}`,
        metal: c.metal_type,
        grams: num(t.weight),
        inn: num(t.amount),
        out: 0,
        reward: 0,
      });
    });
  });

  (raw.bonus || []).forEach((b) => {
    push({
      date: b.date,
      kind: "Reward",
      ref: "",
      part: `${cap(b.kind)}${b.item ? ` – ${b.item}` : ""}${b.notes ? ` (${b.notes})` : ""}`,
      metal: b.metal_type,
      grams: num(b.grams),
      inn: 0,
      out: 0,
      reward: num(b.amount),
    });
  });

  (raw.scratch_cards || []).forEach((s) => {
    if (String(s.status).toUpperCase() !== "SCRATCHED" || !num(s.value)) return;
    push({
      date: s.date,
      kind: "Reward",
      ref: "",
      part: `Scratch card${s.type ? ` – ${cap(s.type)}` : ""}`,
      metal: "",
      noMetal: true,
      grams: 0,
      inn: 0,
      out: 0,
      reward: num(s.value),
    });
  });

  return out.sort((a, b) => a.ts - b.ts);
}

// every filter runs here, so nothing depends on the server
function buildLedger(entries, f) {
  const { from, to, product, purity, type } = f;

  const productOk = (e) => {
    if (product === "all") return true;
    if (e.noMetal) return false;
    return product === "digisilver" ? isSilver(e.metal) : !isSilver(e.metal);
  };
  // chit, bonus and scratch-card rows have no purity, so they are hidden when a purity is picked
  const purityOk = (e) => purity === "all" || purityKey(e.purity) === purity;
  const rangeOk = (e) =>
    (!from || (e.day && e.day >= from)) && (!to || (e.day && e.day <= to));
  const kind = TYPE_CHIPS.find((t) => t.value === type)?.kind;
  const typeOk = (e) => !kind || e.kind === kind;

  const byProduct = entries.filter((e) => productOk(e) && purityOk(e));

  // chip counts: product + purity + dates applied, type not applied
  const chips = {};
  TYPE_CHIPS.forEach((t) => (chips[t.value] = { count: 0, amount: 0 }));
  byProduct.filter(rangeOk).forEach((e) => {
    const key = TYPE_CHIPS.find((t) => t.kind === e.kind)?.value;
    const amt = e.kind === "Sell" ? e.out : e.kind === "Reward" ? e.reward : e.inn;
    chips.all.count += 1;
    chips.all.amount += e.inn;
    if (key) {
      chips[key].count += 1;
      chips[key].amount += amt;
    }
  });

  const selected = byProduct.filter(typeOk);
  const before = from ? selected.filter((e) => e.day && e.day < from) : [];
  const period = selected.filter(rangeOk);

  const opening = before.reduce((s, e) => s + e.inn - e.out, 0);
  let bal = opening;
  const lines = period.map((e) => {
    bal += e.inn - e.out;
    return { ...e, balance: bal };
  });

  const totals = { inn: 0, out: 0, reward: 0, goldGrams: 0, silverGrams: 0, closing: bal };
  period.forEach((e) => {
    totals.inn += e.inn;
    totals.out += e.out;
    totals.reward += e.reward;
    if (e.kind === "Reward") return; // reward grams are not "bought"
    if (isSilver(e.metal)) totals.silverGrams += e.grams;
    else totals.goldGrams += e.grams;
  });

  return { opening, lines, totals, chips };
}

// ---------- Small UI ----------
const inputClass =
  "h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";

const labelClass =
  "block mb-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap";

const KIND_BADGE = {
  "Quick Saving": "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-800",
  SIP: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:ring-violet-800",
  "Buy Gold": "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800",
  Chit: "bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-800",
  Sell: "bg-red-50 text-red-600 ring-red-200 dark:bg-red-950/40 dark:text-red-400 dark:ring-red-900",
  Reward: "bg-pink-50 text-pink-700 ring-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:ring-pink-800",
};

const CARD_TONE = {
  green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400",
  red: "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400",
  blue: "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400",
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  pink: "bg-pink-50 text-pink-600 dark:bg-pink-950/40 dark:text-pink-400",
};

function StatCard({ icon: Icon, tone, label, value, hint, big }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#151722]">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${CARD_TONE[tone]}`}>
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          {label}
        </p>
        <p
          className={`mt-0.5 truncate font-bold text-slate-900 dark:text-slate-100 ${
            big ? "text-2xl text-green-800 dark:text-emerald-400" : "text-xl"
          }`}
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 truncate text-xs text-gray-400 dark:text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

// ---------- Page ----------
export default function CustomerLedger() {
  const navigate = useNavigate();
const { canView, canExcel, canPdf, canPrint, isAdmin } = usePermissions("Reports - Customer Ledger");
  // search
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const searchId = useRef(0);

  // customer + data
  const [customer, setCustomer] = useState(null);
  const [raw, setRaw] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(false);
  const loadId = useRef(0);

  // filters (all live) + paging
  const [f, setF] = useState(DEFAULT_FILTERS);
  const [newestFirst, setNewestFirst] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const setFilter = (patch) => {
    setF((p) => ({ ...p, ...patch }));
    setPage(1);
  };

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

  // ----- search (only runs once something is typed) -----
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    const myId = ++searchId.current;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const data = await postApi("admin-customer-ledger", { search: q, page: 1, limit: 10 });
        if (myId !== searchId.current || !data) return;
        if (data.success) setResults(data.data || []);
        else toast.error(data.message || "Search failed");
      } catch {
        if (myId === searchId.current) toast.error("Search failed");
      } finally {
        if (myId === searchId.current) setSearching(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [query, postApi]);

  // ----- load the customer's full history once (filters run in the browser) -----
  useEffect(() => {
    if (!customer) return;
    const myId = ++loadId.current;
    setLoading(true);

    (async () => {
      try {
        const acc = { orders: [], buy_gold: [], chit: [], bonus: [], scratch_cards: [] };
        let walletNow = null;

        for (let p = 1; p <= 25; p++) {
          const res = await postApi("admin-customer-ledger-detail", {
            user_id: customer.id,
            entry: "all",
            page: p,
            limit: FETCH_SIZE,
          });
          if (myId !== loadId.current || !res) return;
          if (!res.success) {
            toast.error(res.message || "Failed to load ledger");
            return;
          }
          if (p === 1) walletNow = res.summary?.wallet || null;
          Object.keys(acc).forEach((k) => acc[k].push(...(res[k] || [])));
          if (!Object.keys(acc).some((k) => (res[k] || []).length >= FETCH_SIZE)) break;
        }
        setRaw(acc);
        setWallet(walletNow);
      } catch (err) {
        console.error("Ledger load error:", err);
        if (myId === loadId.current) toast.error("Failed to load ledger");
      } finally {
        if (myId === loadId.current) setLoading(false);
      }
    })();
  }, [customer, postApi]);

  const entries = useMemo(() => (raw ? buildEntries(raw) : []), [raw]);
  const ledger = useMemo(() => buildLedger(entries, f), [entries, f]);
  const { opening, lines, totals, chips } = ledger;

  // purities this customer actually has (gold only / silver only follows the Product filter)
  const purityOptions = useMemo(() => {
    const set = new Set();
    entries.forEach((e) => {
      if (f.product === "digisilver" && !isSilver(e.metal)) return;
      if (f.product === "digigold" && isSilver(e.metal)) return;
      const k = purityKey(e.purity);
      if (k) set.add(k);
    });
    return [...set].sort((a, b) => Number(b) - Number(a));
  }, [entries, f.product]);

  const rangeInvalid = f.from && f.to && f.from > f.to;

  // pagination over the visible lines (balances are already running totals)
  const ordered = useMemo(() => (newestFirst ? [...lines].reverse() : lines), [lines, newestFirst]);
  const totalPages = Math.max(1, Math.ceil(ordered.length / limit));
  const safePage = Math.min(page, totalPages);
  const pageLines = ordered.slice((safePage - 1) * limit, safePage * limit);

  const pickCustomer = (c) => {
    setCustomer(c);
    setRaw(null);
    setWallet(null);
    setResults(null);
    setQuery("");
    setF(DEFAULT_FILTERS);
    setPage(1);
  };

  const closeCustomer = () => {
    setCustomer(null);
    setRaw(null);
    setWallet(null);
    setF(DEFAULT_FILTERS);
    setPage(1);
  };

  const filtersActive =
    f.from || f.to || f.product !== "all" || f.purity !== "all" || f.type !== "all";

  // ---------- Exports (always the full filtered ledger, oldest first) ----------
  const periodLabel = () => {
    if (f.from && f.to) return `${showDay(f.from)} to ${showDay(f.to)}`;
    if (f.from) return `From ${showDay(f.from)}`;
    if (f.to) return `Till ${showDay(f.to)}`;
    return "All dates";
  };

  const filterLabel = () =>
    `Product: ${PRODUCTS.find((p) => p.value === f.product)?.label} | Purity: ${
      f.purity === "all" ? "All" : purityLabel(f.purity)
    } | Transactions: ${TYPE_CHIPS.find((t) => t.value === f.type)?.label}`;

  const fileName = (ext) => `Ledger_${customer.customer_id}_${istDay(new Date())}.${ext}`;

  const exportExcel = () => {
    const aoa = [
      ["Customer Ledger Report"],
      [`Customer ID: ${customer.customer_id}`],
      [`Name: ${customer.name}`],
      [`Mobile: ${formatPhoneNumber(customer, "-")}  Email: ${customer.email}`],
      [`Period: ${periodLabel()}`],
      [filterLabel()],
      [],
      ["Date", "Ref No", "Type", "Particulars", "Grams", "Paid In", "Paid Out", "Reward", "Balance"],
      ["", "", "", "Opening Balance", "", 0, 0, 0, opening],
      ...lines.map((l) => [
        showDay(l.day),
        l.ref || "",
        l.kind,
        l.part,
        Number(l.grams.toFixed(4)),
        l.inn,
        l.out,
        l.reward,
        l.balance,
      ]),
      ["", "", "", "Total", "", totals.inn, totals.out, totals.reward, totals.closing],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [12, 20, 14, 60, 12, 14, 14, 14, 16].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ledger");
    XLSX.writeFile(wb, fileName("xlsx"));
  };

 const exportPdf = () => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  // ── Header background ──
  doc.setFillColor(22, 101, 52);
  doc.rect(0, 0, 297, 28, "F");

  // ── Company / report title ──
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("Customer Ledger Report", 14, 11);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Dhan Gold & Diamonds", 14, 18);
  doc.text(`Generated: ${formatSystemDate(new Date(), "-")}`, 14, 24);

  // ── Customer info card ──
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(0, 30, 297, 30, 2, 2, "F");
  doc.setDrawColor(187, 247, 208);
  doc.roundedRect(0, 30, 297, 30, 2, 2, "S");

  doc.setTextColor(22, 101, 52);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(customer.name || "Customer", 14, 40);

  doc.setTextColor(55, 65, 81);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");

  // Left column
  doc.setFont("helvetica", "bold");
  doc.text("Customer ID:", 14, 47);
  doc.text("Mobile:", 14, 53);
  doc.setFont("helvetica", "normal");
  doc.text(customer.customer_id || "-", 42, 47);
  doc.text(formatPhoneNumber(customer, "-"), 42, 53);

  // Right column
  doc.setFont("helvetica", "bold");
  doc.text("Email:", 110, 47);
  doc.text("Period:", 110, 53);
  doc.setFont("helvetica", "normal");
  doc.text(customer.email || "-", 125, 47);
  doc.text(periodLabel(), 125, 53);

  // Far right column
  doc.setFont("helvetica", "bold");
  doc.text("Filters:", 210, 47);
  doc.setFont("helvetica", "normal");
  const filterText = doc.splitTextToSize(filterLabel(), 75);
  doc.text(filterText, 210, 47);

  // ── Summary boxes ──
  const summaryY = 64;
  const boxes = [
    { label: "Total Paid In", value: pdfMoney(totals.inn), color: [22, 163, 74] },
    { label: "Total Paid Out", value: pdfMoney(totals.out), color: [220, 38, 38] },
    { label: "Net Balance", value: pdfMoney(totals.closing), color: [22, 101, 52] },
    { label: "Rewards Earned", value: pdfMoney(totals.reward), color: [219, 39, 119] },
    { label: "Gold Bought", value: `${g4(totals.goldGrams)} g`, color: [180, 83, 9] },
    { label: "Silver Bought", value: `${g4(totals.silverGrams)} g`, color: [71, 85, 105] },
  ];

  const boxW = (297 - 28) / boxes.length;
  boxes.forEach((b, i) => {
    const x = 14 + i * boxW;
    doc.setFillColor(...b.color);
    doc.roundedRect(x, summaryY, boxW - 2, 14, 1, 1, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.text(b.label, x + (boxW - 2) / 2, summaryY + 5, { align: "center" });
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.text(b.value, x + (boxW - 2) / 2, summaryY + 11, { align: "center" });
  });

  // ── Table ──
  autoTable(doc, {
    startY: summaryY + 18,
    head: [["Date", "Ref No", "Type", "Particulars", "Grams", "Paid In", "Paid Out", "Reward", "Balance"]],
    body: [
      ["", "", "", "Opening Balance", "", "", "", "", pdfMoney(opening)],
      ...lines.map((l) => [
        showDay(l.day),
        l.ref || "",
        l.kind,
        l.part,
        l.grams ? g4(l.grams) : "",
        l.inn ? pdfMoney(l.inn) : "",
        l.out ? pdfMoney(l.out) : "",
        l.reward ? pdfMoney(l.reward) : "",
        pdfMoney(l.balance),
      ]),
    ],
    foot: [
      [
        "", "", "",
        `Total (${lines.length} entries)`,
        "",
        pdfMoney(totals.inn),
        pdfMoney(totals.out),
        pdfMoney(totals.reward),
        pdfMoney(totals.closing),
      ],
    ],
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [22, 101, 52],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: [240, 253, 244],
      textColor: [22, 101, 52],
      fontStyle: "bold",
    },
    // opening balance row
    bodyStyles: { textColor: [30, 30, 30] },
    didParseCell(data) {
      // Opening balance row -> italic gray
      if (data.section === "body" && data.row.index === 0) {
        data.cell.styles.fontStyle = "italic";
        data.cell.styles.fillColor = [249, 250, 251];
        data.cell.styles.textColor = [107, 114, 128];
      }
      // Sell rows -> light red
      if (data.section === "body" && data.row.raw?.[2] === "Sell") {
        data.cell.styles.fillColor = [255, 241, 242];
      }
      // Reward rows -> light pink
      if (data.section === "body" && data.row.raw?.[2] === "Reward") {
        data.cell.styles.fillColor = [253, 242, 248];
      }
    },
    columnStyles: {
      0: { cellWidth: 22 },                          // Date
      1: { cellWidth: 32, font: "courier", fontSize: 6.5 }, // Ref
      2: { cellWidth: 22 },                          // Type
      3: { cellWidth: "auto" },                      // Particulars
      4: { halign: "right", cellWidth: 18 },         // Grams
      5: { halign: "right", cellWidth: 26 },         // Paid In
      6: { halign: "right", cellWidth: 26 },         // Paid Out
      7: { halign: "right", cellWidth: 22 },         // Reward
      8: { halign: "right", cellWidth: 28, fontStyle: "bold" }, // Balance
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // ── Page numbers ──
  const pages = doc.internal.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  doc.setFontSize(7.5);

  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    // footer line
    doc.setDrawColor(200, 200, 200);
    doc.line(14, h - 10, w - 14, h - 10);
    doc.setTextColor(150, 150, 150);
    doc.setFont("helvetica", "normal");
    doc.text("Dhan Gold & Diamonds · Confidential", 14, h - 5);
    doc.text(`Page ${i} of ${pages}`, w - 14, h - 5, { align: "right" });
  }

  doc.save(fileName("pdf"));
};

  const exportPrint = () => {
    const rows = lines
      .map(
        (l) => `<tr>
          <td>${esc(showDay(l.day))}</td>
          <td>${esc(l.ref || "")}</td>
          <td>${esc(l.kind)} – ${esc(l.part)}</td>
          <td class="r">${esc(g4(l.grams))}</td>
          <td class="r">${l.inn ? esc(inr(l.inn)) : ""}</td>
          <td class="r">${l.out ? esc(inr(l.out)) : ""}</td>
          <td class="r">${l.reward ? esc(inr(l.reward)) : ""}</td>
          <td class="r b">${esc(inr(l.balance))}</td>
        </tr>`,
      )
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Customer Ledger</title>
      <style>
        @page{size:A4 landscape;margin:10mm}
        body{font-family:Arial,sans-serif;padding:16px;color:#111}
        h2{margin:0 0 8px;color:#166534}
        .meta{font-size:12px;line-height:1.7;color:#333;margin-bottom:6px}
        .meta b{display:inline-block;width:110px;color:#666}
        table{width:100%;border-collapse:collapse;margin-top:10px;font-size:11px}
        th{background:#166534;color:#fff;text-align:left;padding:6px;border:1px solid #d1d5db}
        td{padding:6px;border:1px solid #d1d5db}
        .r{text-align:right}.b{font-weight:bold}
        .t td{background:#f0fdf4;font-weight:bold}
        .o td{background:#f9fafb;font-style:italic}
        tr{page-break-inside:avoid}thead{display:table-header-group}
      </style></head><body>
      <h2>Customer Ledger Report</h2>
      <div class="meta">
        <div><b>Customer ID</b>${esc(customer.customer_id)}</div>
        <div><b>Name</b>${esc(customer.name)}</div>
        <div><b>Mobile</b>${esc(formatPhoneNumber(customer, "-"))}</div>
        <div><b>Email</b>${esc(customer.email)}</div>
        <div><b>Period</b>${esc(periodLabel())}</div>
        <div><b>Filters</b>${esc(filterLabel())}</div>
      </div>
      <table>
        <thead><tr><th>Date</th><th>Ref No</th><th>Particulars</th><th>Grams</th><th>Paid In</th><th>Paid Out</th><th>Reward</th><th>Balance</th></tr></thead>
        <tbody>
          <tr class="o"><td></td><td></td><td>Opening Balance</td><td></td><td></td><td></td><td></td><td class="r">${esc(inr(opening))}</td></tr>
          ${rows}
          <tr class="t"><td></td><td></td><td>Total</td><td></td>
            <td class="r">${esc(inr(totals.inn))}</td><td class="r">${esc(inr(totals.out))}</td>
            <td class="r">${esc(inr(totals.reward))}</td><td class="r">${esc(inr(totals.closing))}</td></tr>
        </tbody>
      </table></body></html>`;

    const w = window.open("", "_blank");
    if (!w) {
      toast.error("Please allow pop-ups to print");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const th =
    "sticky top-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap dark:bg-[#1c1f2b] dark:text-slate-400";
  const thR = th.replace("text-left", "text-right");
  const td = "px-4 py-3 text-sm text-slate-700 dark:text-slate-300";
  const tdR = `${td} text-right whitespace-nowrap tabular-nums`;
  const exportBtn =
    "flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 lg:w-auto lg:px-4";

  return (
    <div className="text-slate-800 dark:text-slate-100">
      {/* Header */}
      <div className="mb-5">
        <h2 className="text-3xl font-bold text-green-800 dark:text-emerald-400">Ledger Report</h2>
        <p className="mt-0.5 text-sm text-gray-400 dark:text-slate-400">
          Search a customer to see every payment, sale and reward in one statement
        </p>
      </div>

      {/* Search */}
      <div className="mb-6 max-w-2xl">
        <label className={labelClass}>Find a customer</label>
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            autoFocus
            placeholder="Type name, mobile number, email or customer ID…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results?.length === 1) pickCustomer(results[0]);
            }}
            className="h-12 w-full rounded-2xl border border-gray-200 bg-white pl-10 pr-10 text-sm text-gray-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {query.trim().length >= 2 && (
          <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-[#1c1f2b]">
            {searching ? (
              <p className="px-4 py-4 text-sm text-slate-500">Searching…</p>
            ) : results && results.length === 0 ? (
              <p className="px-4 py-4 text-sm text-slate-500">
                No customer found for “{query.trim()}”.
              </p>
            ) : (
              results?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pickCustomer(c)}
                  className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-[#252836]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100 text-sm font-semibold text-green-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {initials(c.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {c.name || "—"}
                    </span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {c.customer_id} · {formatPhoneNumber(c) || "no mobile"}
                      {c.email ? ` · ${c.email}` : ""}
                    </span>
                  </span>
                  <span className="text-xs font-medium text-green-700 dark:text-emerald-400">
                    Open ledger →
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Empty state */}
      {!customer && !query && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 py-20 text-center dark:border-slate-700">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-green-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            <User size={24} />
          </span>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            No customer selected
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            Search above to open a customer's ledger.
          </p>
        </div>
      )}

      {customer && (
        <>
          {/* Customer banner */}
          <div className="mb-5 overflow-hidden rounded-2xl bg-gradient-to-r from-green-800 to-emerald-600 p-5 text-white shadow-sm">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 text-lg font-bold">
                {initials(customer.name)}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-xl font-semibold">{customer.name || "Customer"}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
                  <Link
                    to={CUSTOMER_VIEW_PATH(customer.id)}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {customer.customer_id}
                  </Link>
                  {formatPhoneNumber(customer) && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={13} /> {formatPhoneNumber(customer)}
                    </span>
                  )}
                  {customer.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail size={13} /> {customer.email}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={13} /> {periodLabel()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCustomer}
                className="rounded-xl bg-white/15 px-4 py-2 text-sm font-medium transition hover:bg-white/25"
              >
                Change customer
              </button>
            </div>
          </div>

          {/* Totals */}
          {raw && (
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                icon={PiggyBank}
                tone="green"
                big
                label="Net saved"
                value={inr(totals.closing)}
                hint="Paid in − paid out"
              />
              <StatCard
                icon={TrendingUp}
                tone="blue"
                label="Total paid in"
                value={inr(totals.inn)}
                hint="Savings, SIP, buy gold, chit"
              />
              <StatCard
                icon={TrendingDown}
                tone="red"
                label="Total paid out"
                value={inr(totals.out)}
                hint="Gold / silver sold back"
              />
              <StatCard
                icon={Coins}
                tone="amber"
                label="Gold bought"
                value={`${g4(totals.goldGrams)} g`}
                hint={wallet ? `In wallet now: ${g4(wallet.gold_grams)} g` : undefined}
              />
              <StatCard
                icon={Wallet}
                tone="slate"
                label="Silver bought"
                value={`${g4(totals.silverGrams)} g`}
                hint={wallet ? `In wallet now: ${g4(wallet.silver_grams)} g` : undefined}
              />
              <StatCard
                icon={Gift}
                tone="pink"
                label="Rewards earned"
                value={inr(totals.reward)}
                hint="Bonus, referral, spin, scratch card"
              />
            </div>
          )}

          {/* Filters */}
          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-[#151722]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
              <div className="w-full lg:w-[160px]">
                <label className={labelClass}>From</label>
                <input
                  type="date"
                  value={f.from}
                  max={f.to || undefined}
                  onChange={(e) => setFilter({ from: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="w-full lg:w-[160px]">
                <label className={labelClass}>To</label>
                <input
                  type="date"
                  value={f.to}
                  min={f.from || undefined}
                  onChange={(e) => setFilter({ to: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="w-full lg:w-[160px]">
                <label className={labelClass}>METAL</label>
                <select
                  value={f.product}
                  onChange={(e) => setFilter({ product: e.target.value, purity: "all" })}
                  className={inputClass}
                >
                  {PRODUCTS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-full lg:w-[160px]">
                <label className={labelClass}>Purity</label>
                <select
                  value={f.purity}
                  onChange={(e) => setFilter({ purity: e.target.value })}
                  className={inputClass}
                >
                  <option value="all">All purities</option>
                  {purityOptions.map((p) => (
                    <option key={p} value={p}>
                      {purityLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!filtersActive}
                onClick={() => {
                  setF(DEFAULT_FILTERS);
                  setPage(1);
                }}
                className="h-10 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-600 transition hover:bg-gray-100 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                Clear
              </button>

              <div className="ml-auto flex w-full items-center gap-2 sm:col-span-2 lg:w-auto">
  {(isAdmin || canPrint) && (
    <button type="button" disabled={loading || !raw} onClick={exportPrint} className={`${exportBtn} min-w-0 flex-1 lg:flex-none`}>
      <Printer size={15} /> Print
    </button>
  )}
  {(isAdmin || canPdf) && (
    <button type="button" disabled={loading || !raw} onClick={exportPdf} className={`${exportBtn} min-w-0 flex-1 lg:flex-none`}>
      <FileText size={15} className="text-red-500" /> PDF
    </button>
  )}
  {(isAdmin || canExcel) && (
    <button
      type="button"
      disabled={loading || !raw}
      onClick={exportExcel}
      className="flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-green-800 px-2 text-sm font-medium text-white shadow-sm transition hover:bg-green-900 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500 lg:flex-none lg:px-4"
    >
      <Sheet size={15} /> Excel
    </button>
  )}
</div>
            </div>

            {/* quick date ranges */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-gray-400">Quick range:</span>
              {PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setFilter(presetRange(p.key))}
                  className="rounded-full border border-gray-200 px-3 py-1 text-xs font-medium text-gray-600 transition hover:border-green-600 hover:text-green-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-400"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {rangeInvalid && (
              <p className="mt-3 text-xs font-medium text-red-600">
                From date is after To date, so nothing can match. Please fix the dates.
              </p>
            )}

            {/* transaction type chips with counts */}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-700">
              {TYPE_CHIPS.map((t) => {
                const active = f.type === t.value;
                const c = chips[t.value] || { count: 0, amount: 0 };
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setFilter({ type: t.value })}
                    className={`rounded-xl border px-3.5 py-2 text-left transition ${
                      active
                        ? "border-green-700 bg-green-800 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-600"
                        : "border-gray-200 bg-white text-gray-700 hover:border-green-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <span className="block text-xs font-semibold">
                      {t.label}
                      <span
                        className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                          active ? "bg-white/20" : "bg-gray-100 dark:bg-slate-700"
                        }`}
                      >
                        {c.count}
                      </span>
                    </span>
                    <span className={`block text-xs ${active ? "text-white/80" : "text-gray-400"}`}>
                      {inr(c.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Statement */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#151722]">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-700">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Statement
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {ordered.length} {ordered.length === 1 ? "entry" : "entries"}
                </span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setNewestFirst((v) => !v);
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowUpDown size={13} /> {newestFirst ? "Newest first" : "Oldest first"}
              </button>
            </div>

            <div className="max-h-[65vh] overflow-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={th}>Date</th>
                    <th className={th}>Ref No</th>
                    <th className={th}>Particulars</th>
                    <th className={thR}>Grams</th>
                    <th className={thR}>Paid In</th>
                    <th className={thR}>Paid Out</th>
                    <th className={thR}>Reward</th>
                    <th className={thR}>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                        Loading ledger…
                      </td>
                    </tr>
                  ) : (
                    <>
                      {safePage === 1 && !newestFirst && (
                        <tr className="bg-gray-50/70 dark:bg-slate-900/40">
                          <td className={td}></td>
                          <td className={td}></td>
                          <td className={`${td} font-medium italic`}>Opening Balance</td>
                          <td className={tdR}></td>
                          <td className={tdR}></td>
                          <td className={tdR}></td>
                          <td className={tdR}></td>
                          <td className={`${tdR} font-semibold`}>{inr(opening)}</td>
                        </tr>
                      )}

                      {pageLines.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                            No transactions match these filters.
                          </td>
                        </tr>
                      ) : (
                        pageLines.map((l, i) => (
                          <tr
                            key={i}
                            className="border-t border-slate-100 transition even:bg-slate-50/50 hover:bg-green-50/40 dark:border-slate-700 dark:even:bg-slate-900/20 dark:hover:bg-[#1c1f2b]"
                          >
                            <td className={`${td} whitespace-nowrap`}>{showDay(l.day)}</td>
                            <td className={`${td} font-mono text-xs`}>{l.ref || "—"}</td>
                            <td className={td}>
                              <span
                                className={`mr-2 inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                                  KIND_BADGE[l.kind] || ""
                                }`}
                              >
                                {l.kind}
                              </span>
                              {l.part}
                            </td>
                            <td className={`${tdR} ${l.grams < 0 ? "text-red-600" : ""}`}>
                              {l.grams ? g4(l.grams) : "—"}
                            </td>
                            <td className={`${tdR} ${l.inn ? "font-medium text-emerald-700 dark:text-emerald-400" : ""}`}>
                              {l.inn ? inr(l.inn) : "—"}
                            </td>
                            <td className={`${tdR} ${l.out ? "font-medium text-red-600" : ""}`}>
                              {l.out ? inr(l.out) : "—"}
                            </td>
                            <td className={`${tdR} ${l.reward ? "font-medium text-pink-600" : ""}`}>
                              {l.reward ? inr(l.reward) : "—"}
                            </td>
                            <td className={`${tdR} font-semibold text-slate-900 dark:text-slate-100`}>
                              {inr(l.balance)}
                            </td>
                          </tr>
                        ))
                      )}
                    </>
                  )}
                </tbody>
                {!loading && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-green-50 dark:border-slate-600 dark:bg-emerald-950/30">
                      <td className={td}></td>
                      <td className={td}></td>
                      <td className={`${td} font-bold`}>Total ({ordered.length} entries)</td>
                      <td className={tdR}></td>
                      <td className={`${tdR} font-bold`}>{inr(totals.inn)}</td>
                      <td className={`${tdR} font-bold`}>{inr(totals.out)}</td>
                      <td className={`${tdR} font-bold`}>{inr(totals.reward)}</td>
                      <td className={`${tdR} font-bold text-green-800 dark:text-emerald-400`}>
                        {inr(totals.closing)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <TablePagination
              page={safePage}
              totalPages={totalPages}
              totalCount={ordered.length}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
            />
          </div>

          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            <b>Paid In</b> = money the customer paid. <b>Paid Out</b> = money for gold or silver sold back.{" "}
            <b>Balance</b> = paid in − paid out, as a running total. <b>Reward</b> (bonus, referral, spin,
            scratch card) is shown for reference and is not added to the balance. The Total row covers every
            entry in the filter, not just this page.
          </p>
        </>
      )}
    </div>
  );
}