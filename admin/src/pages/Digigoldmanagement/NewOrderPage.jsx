import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCcw,
  CreditCard,
  Wallet,
  Banknote,
  User,
  Coins,
  ClipboardList,
  Calculator,
  IndianRupee,
  Check,
  Calendar,
  Layers,
  Phone,
  MapPin,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const GST_RATE = 1.5;
const REFRESH_MS = 60_000;
const ORDER_GATEWAY = "bank_transfer";
const PAYMENT_MODES = {
  CASH: "cash",
  ONLINE: "online payment",
  CARD: "card",
  UPI: "upi",
};

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function PaymentModeButton({ active, icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-xl border p-2 text-xs font-semibold transition ${
        active
          ? "border-green-800 bg-green-800 text-white"
          : "border-gray-300 bg-white text-gray-600 hover:border-green-300"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function derivePlanFrequency(plan) {
  if (!plan) return "monthly";
  if (plan.frequency) return plan.frequency;
  const unit = (plan.subscriptionPeriodUnit || "").toLowerCase();
  if (unit === "day" || unit === "days") return "daily";
  if (unit === "week" || unit === "weeks") return "weekly";
  if (unit === "month" || unit === "months") return "monthly";
  return "monthly";
}

function planPeriodLabel(plan) {
  const freq = derivePlanFrequency(plan);
  const val = Number(plan.subscriptionPeriodValue) || 1;
  const unit = (plan.subscriptionPeriodUnit || "").toLowerCase();
  const unitIsValid = unit && unit !== "year" && unit !== "years";
  if (unitIsValid) {
    return `Every ${val} ${plan.subscriptionPeriodUnit}`;
  }
  const map = { daily: "day", weekly: "week", monthly: "month" };
  return `Every 1 ${map[freq] || "month"}`;
}

function computeNextDueDate(frequency) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (frequency === "daily") d.setDate(d.getDate() + 1);
  else if (frequency === "weekly") d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function deriveInstallments(plan, frequency) {
  if (!plan?.tenureMonths) return 12;
  const months = Number(plan.tenureMonths);
  if (frequency === "daily") return months * 30;
  if (frequency === "weekly") return months * 4;
  return months;
}

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// ─────────────────────────────────────────────────────────────────────────────
// SMALL SHARED COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────
function Field({ label, required, hint, error, children }) {
  return (
    <div className="flex flex-col gap-1.5 w-full">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-red-500 flex items-center gap-1 mt-0.5">
          <AlertTriangle size={11} />
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-gray-400 mt-0.5">{hint}</p>
      ) : null}
    </div>
  );
}

function PillToggle({ options, value, onChange }) {
  return (
    <div className="inline-flex gap-1 bg-gray-100/90 p-1 rounded-xl border border-gray-200/80">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`w-full px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            value === o.value
              ? "bg-green-800 text-white shadow-sm"
              : "text-gray-600 hover:text-gray-900 hover:bg-gray-200/60"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RATE TICKER
// ─────────────────────────────────────────────────────────────────────────────
function RateTicker({ rates, loading }) {
  if (loading) {
    return (
      <div className="w-full bg-green-50 border-b border-green-100 py-2 px-4 flex items-center justify-center gap-2 text-xs text-green-800 font-medium">
        <Loader2 size={13} className="animate-spin" /> Fetching live market
        rates…
      </div>
    );
  }
  if (!rates) return null;

  const items = [
    { label: "24K GOLD", value: rates["24kt_save_gold"] ?? rates.boardRateGold24k ?? rates.boardRateGold },
    { label: "22K GOLD", value: rates["22kt_save_gold"] ?? rates.boardRateGold22k },
    { label: "18K GOLD", value: rates["18kt_save_gold"] ?? rates.boardRateGold18k },
    { label: "14K GOLD", value: rates["14kt_save_gold"] },
    { label: "9K GOLD", value: rates["9kt_save_gold"] },
    { label: "PURE SILVER", value: rates.pure_save_silver ?? rates.boardRateSilver },
    { label: "STERLING SILVER", value: rates.sterling_save_silver },
  ].filter((i) => i.value != null && Number(i.value) > 0);

  const segment = (
    <span className="inline-flex items-center">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-2 px-6">
          <span className="text-[11px] font-bold tracking-wider text-green-800/80">
            {item.label}
          </span>
          <span className="text-xs font-bold text-green-950">
            ₹{fmt(item.value)}/g
          </span>
          <span className="text-green-300">•</span>
        </span>
      ))}
    </span>
  );

  return (
    <div className="relative overflow-hidden w-full bg-emerald-50/70 border-b border-emerald-200/60">
      <div
        className="dg-ticker flex items-center py-2 whitespace-nowrap"
        style={{ width: "max-content" }}
      >
        {segment}
        {segment}
      </div>
      <style>{`
        .dg-ticker { animation: dg-scroll 30s linear infinite; }
        .dg-ticker:hover { animation-play-state: paused; }
        @keyframes dg-scroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @media (prefers-reduced-motion: reduce) { .dg-ticker { animation: none; } }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SECTION CARD
// ─────────────────────────────────────────────────────────────────────────────
function SectionCard({ title, subtitle, icon: Icon, rightAction, children }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-gray-100 bg-gray-50/40 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {Icon && (
            <div className="p-1.5 rounded-lg bg-green-50 text-green-800 border border-green-100">
              <Icon size={16} />
            </div>
          )}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-800">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-gray-400">{subtitle}</p>
            )}
          </div>
        </div>
        {rightAction}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

const emptyPaymentDraft = (mode = PAYMENT_MODES.CASH) => ({
  paymentMode: mode,
  amount: "",
  bankAccount: "",
  bankName: "",
  transactionId: "",
  notes: "",
});

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-MODE HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const parseJsonSafe = (v) => {
  if (!v) return null;
  if (typeof v === "object") return v;
  try {
    const j = JSON.parse(v);
    return typeof j === "string" ? parseJsonSafe(j) : j;
  } catch {
    return null;
  }
};

// order.paymentType -> one of the 4 form modes
const modeFromType = (t) => {
  const v = String(t || "").toLowerCase().replace(/[\s-]+/g, "_");
  if (v.includes("cash")) return PAYMENT_MODES.CASH;
  if (v.includes("card")) return PAYMENT_MODES.CARD;
  if (v.includes("bank") || v.includes("online") || v.includes("manual"))
    return PAYMENT_MODES.ONLINE;
  return PAYMENT_MODES.UPI; // upi / phonepe / any gateway payment
};

// form mode -> value accepted by admin-save-order-edit
const TYPE_FROM_MODE = {
  [PAYMENT_MODES.CASH]: "cash",
  [PAYMENT_MODES.ONLINE]: "bank_transfer",
  [PAYMENT_MODES.CARD]: "card",
  [PAYMENT_MODES.UPI]: "UPI",
};

const statusFromOrder = (s) => {
  const v = String(s || "").toLowerCase();
  if (["paid", "success", "approved", "completed"].includes(v)) return "paid";
  if (["failed", "rejected"].includes(v)) return "failed";
  return "pending";
};

// transaction id / UTR from the order or from the saved gateway response
const gatewayIds = (o) => {
  const j = parseJsonSafe(o?.gatewayResponse);
  const root = j?.payload || j || {};
  const list = Array.isArray(root.paymentDetails) ? root.paymentDetails : [];
  const pd =
    list.find((d) => String(d?.state).toUpperCase() === "COMPLETED") ||
    list[0] ||
    null;
  const manual = Array.isArray(root.payments) ? root.payments[0] : null;
  return {
    txnId: o?.txnId || pd?.transactionId || manual?.txn_id || "",
    utr: pd?.rail?.utr || "",
    upiTransactionId: pd?.rail?.upiTransactionId || "",
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function NewOrderPage() {
  const navigate = useNavigate();
  const location = useLocation();

  // ── Edit mode: order passed from the Save Order list ──
  const editOrder = useMemo(() => {
    if (location.state?.order) return location.state.order;
    try {
      const id = new URLSearchParams(location.search).get("edit");
      const raw = sessionStorage.getItem("editOrder");
      const o = raw ? JSON.parse(raw) : null;
      return o && String(o.id) === String(id) ? o : null;
    } catch {
      return null;
    }
  }, [location.state, location.search]);
  const isEdit = !!editOrder;
  const initialMode = editOrder
    ? modeFromType(editOrder.paymentType)
    : PAYMENT_MODES.CASH;
  const initialIds = editOrder ? gatewayIds(editOrder) : null;
  const initialStatus = editOrder
    ? statusFromOrder(editOrder.paymentStatus)
    : "paid";

  // ── Customer ──
  const [customer, setCustomer] = useState(
    editOrder?.user
      ? {
          id: editOrder.user.id ?? editOrder.user.userId ?? null,
          customerId: editOrder.user.customerId || "",
          fullName: editOrder.user.fullName || "",
          phoneNumber: editOrder.user.phoneNumber || "",
          address: "",
          verified: true,
        }
      : {
          id: null,
          customerId: "",
          fullName: "",
          phoneNumber: "",
          address: "",
          verified: false,
        },
  );
  const [mobileInput, setMobileInput] = useState(
    editOrder?.user?.phoneNumber || "",
  );
  const [lookupLoading, setLookupLoading] = useState(false);
  const [customerSearchResults, setCustomerSearchResults] = useState([]);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [lookupNote, setLookupNote] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // ── Rates ──
  const [rates, setRates] = useState(null);
  const [ratesLoading, setRatesLoading] = useState(false);

  // ── Metal / Purity ──
  const [metal, setMetal] = useState(
    editOrder?.metalType ? String(editOrder.metalType).toLowerCase() : "gold",
  );
  const [purities, setPurities] = useState([]);
  const [puritiesLoading, setPuritiesLoading] = useState(false);
  const [selectedPurity, setSelectedPurity] = useState(null);

  // ── Order type / Plans ──
  const [orderType, setOrderType] = useState("standard");
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);

  // ── Calc ──
  const [calcMode, setCalcMode] = useState("amount");
  const [inputValue, setInputValue] = useState(
    isEdit ? String(editOrder.totalAmount ?? "") : "",
  );
  const [gstEnabled, setGstEnabled] = useState(
    isEdit ? Number(editOrder.gst) > 0 : true,
  );
  const [amountError, setAmountError] = useState(null);

  // ── Payment (legacy) ──
  const [paymentMode, setPaymentMode] = useState("Admin-Order");
  const [txnId, setTxnId] = useState("");
  const [notes, setNotes] = useState("");

  // ── SIP — all derived from selected plan ──
  const [sipFrequency, setSipFrequency] = useState("monthly");
  const [sipInstallments, setSipInstallments] = useState(12);
  const sipNextDue = useMemo(
    () => computeNextDueDate(sipFrequency),
    [sipFrequency],
  );

  // ── Submit ──
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState(null);

  // ── Payment draft + added payments (edit mode: existing payment pre-added) ──
  const [paymentDraft, setPaymentDraft] = useState(
    emptyPaymentDraft(initialMode),
  );
const [payments, setPayments] = useState(
  isEdit
    ? [
        {
          ...emptyPaymentDraft(initialMode),
          amount: Number(Number(editOrder.totalAmount || 0).toFixed(2)),  // ← totalAmount
          transactionId: initialIds.txnId,
          id: `edit-${editOrder.id}`,
        },
      ]
    : [],
);
  const [paymentStatus, setPaymentStatus] = useState(initialStatus);

  const handleUpiBankChange = (id) => {
  setUpiBankId(id);
  const b = upiBanks.find((x) => String(x.id) === String(id));
  setPaymentDraft((prev) => ({
    ...prev,
    bankAccount: b ? b.posMachineName || b.bankAccount || "" : "",
    bankName: b ? b.connectedBankAccount || b.bankName || "" : "",
  }));
};



const openWhatsAppLink = () => {
  const phone = `${shareCountryCode}${shareNumber.replace(/\D/g, "").replace(/^0+/, "")}`;
  const text = `Pay via UPI: ${selectedUpiBank?.posMachineName || selectedUpiBank?.bankAccount || ""} (${selectedUpiBank?.connectedBankAccount || ""})\n${selectedUpiBank?.upiQrImage}`;
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank");
};

// ── POS / Bank accounts ──
const [posBanks, setPosBanks] = useState([]);
const [posLoading, setPosLoading] = useState(false);

const [upiBankId, setUpiBankId] = useState("");
const [shareNumber, setShareNumber] = useState("");
const [sharing, setSharing] = useState(false);
const [shareCountryCode, setShareCountryCode] = useState("91");
const upiBanks = useMemo(() => posBanks.filter((b) => b.upiQrImage), [posBanks]);
const selectedUpiBank = upiBanks.find((b) => String(b.id) === String(upiBankId));

  // ─────────────────────────────────────────────────────────────────────────
  // FETCH RATES
  // ─────────────────────────────────────────────────────────────────────────
  const fetchRates = useCallback(async () => {
    setRatesLoading(true);
    try {
      const res = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=digigold-rates",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apiKey:
              "c3b0d97abf437f9ba91c0c78e0f1c2b3a4a5c78e6d7b3e0fe2c5b6a7e2b1d9b0e",
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error();
      setRates(json.rates);
    } catch {
      toast.error("Could not fetch live rates");
    } finally {
      setRatesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
    const id = setInterval(fetchRates, REFRESH_MS);
    return () => clearInterval(id);
  }, [fetchRates]);


  const shareQr = async () => {
  if (!selectedUpiBank) return toast.error("Select a bank first");
  if (shareNumber.replace(/\D/g, "").length < 6)
    return toast.error("Enter a valid WhatsApp number");
  setSharing(true);
  try {
    const token = localStorage.getItem("token");
    const res = await fetch(GetbaseUrl_Url("pos-management/share-qr"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        posId: selectedUpiBank.id,
        mobileNumber: shareNumber,
        countryCode: shareCountryCode,
        customerName: customer.fullName || "Customer",
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.message || "Share failed");
    toast.success("QR sent on WhatsApp");
  } catch (e) {
    toast.error(e.message || "Could not send QR");
  } finally {
    setSharing(false);
  }
};

  const fetchPosBanks = useCallback(async () => {
    setPosLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(GetbaseUrl_Url("pos-management/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ page: 1, limit: 100 }),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.message || "Failed to fetch POS banks");
      setPosBanks(Array.isArray(json.data) ? json.data : []);
    } catch {
      setPosBanks([]);
    } finally {
      setPosLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPosBanks();
  }, [fetchPosBanks]);

  // ─────────────────────────────────────────────────────────────────────────
  // FETCH PURITIES
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    setPuritiesLoading(true);
    setSelectedPurity(null);
    setPurities([]);
    (async () => {
      try {
        const res = await fetch(GetbaseUrl_Url("purity-list"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ metalType: metal, status: "active" }),
        });
        const json = await res.json();

        if (!res.ok) throw new Error();
        const list = (json.data || []).filter(
          (p) => p.metalType === metal && p.status === "active",
        );
        if (alive) {
          setPurities(list);
          if (list.length) {
            const want = isEdit
              ? String(editOrder.caratType || "").toLowerCase()
              : "";
            const match = want
              ? list.find(
                  (p) =>
                    String(p.karatLabel || p.purityName || "").toLowerCase() ===
                    want,
                )
              : null;
            setSelectedPurity(match || list[0]);
          }
        }
      } catch {
        if (alive) setPurities([]);
      } finally {
        if (alive) setPuritiesLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metal]);

  // ─────────────────────────────────────────────────────────────────────────
  // FETCH PLANS — and auto-sync frequency/installments from first plan
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    setPlansLoading(true);
    setSelectedPlan(null);
    setPlans([]);
    (async () => {
      try {
        const planType = orderType === "sip" ? "subscription" : "standard";
        const res = await fetch(GetbaseUrl_Url("plan-list"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            metal_type: metal,
            plan_type: planType,
            status: "published",
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error();
        if (alive) {
          const list = json.data || [];
          setPlans(list);
          if (list.length > 0) {
            const wanted = isEdit
              ? list.find(
                  (p) =>
                    (editOrder.planId &&
                      String(p.id) === String(editOrder.planId)) ||
                    (editOrder.planName && p.planName === editOrder.planName),
                )
              : null;
            const first = wanted || list[0];
            setSelectedPlan(first);
            if (orderType === "sip") {
              const freq = derivePlanFrequency(first);
              setSipFrequency(freq);
              setSipInstallments(deriveInstallments(first, freq));
            }
          }
        }
      } catch {
        if (alive) setPlans([]);
      } finally {
        if (alive) setPlansLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metal, orderType]);

  // ─────────────────────────────────────────────────────────────────────────
  // DERIVED — live rate
  // ─────────────────────────────────────────────────────────────────────────
  const liveRate = useMemo(() => {
    if (!rates) return 0;
    if (metal === "gold") {
      const purityLabel = `${selectedPurity?.karatLabel || ""} ${selectedPurity?.purityName || ""}`;
      let karat = Number(
        purityLabel.match(/(?:^|\D)(24|22|18|14|9)(?:\D|$)/)?.[1],
      );
      if (![24, 22, 18, 14, 9].includes(karat)) {
        let purityValue = Number.parseFloat(selectedPurity?.purityValue);
        if (purityValue > 100) purityValue /= 10;
        karat =
          purityValue >= 98
            ? 24
            : purityValue >= 90
              ? 22
              : purityValue >= 74
                ? 18
                : purityValue >= 57
                  ? 14
                  : purityValue >= 36
                    ? 9
                    : 24;
      }
      return Number(rates[`${karat}kt_save_gold`] ?? rates.boardRateGold ?? 0);
    }

    const silverPurityLabel =
      `${selectedPurity?.karatLabel || ""} ${selectedPurity?.purityName || ""}`.toLowerCase();
    const rawSilverPurityValue = Number.parseFloat(selectedPurity?.purityValue);
    const silverPurityValue =
      rawSilverPurityValue > 100
        ? rawSilverPurityValue / 10
        : rawSilverPurityValue;
    const isSterling =
      silverPurityLabel.includes("sterling") ||
      (Number.isFinite(silverPurityValue) &&
        silverPurityValue > 0 &&
        silverPurityValue < 99);
    return Number(
      (isSterling ? rates.sterling_save_silver : rates.pure_save_silver) ??
        rates.boardRateSilver ??
        0,
    );
  }, [rates, metal, selectedPurity]);

  // In edit mode keep the order's original rate unless metal or purity changed
  const sameAsOriginal =
    isEdit &&
    metal === String(editOrder.metalType || "").toLowerCase() &&
    String(selectedPurity?.karatLabel || "").toLowerCase() ===
      String(editOrder.caratType || "").toLowerCase();
  const currentRate =
    sameAsOriginal && Number(editOrder.goldRate) > 0
      ? Number(editOrder.goldRate)
      : liveRate;

  // ─────────────────────────────────────────────────────────────────────────
  // DERIVED — totals
  // ─────────────────────────────────────────────────────────────────────────
  const totals = useMemo(() => {
    const val = parseFloat(inputValue) || 0;
    let amount = 0,
      grams = 0;
    if (calcMode === "amount") {
      amount = val;
      grams = currentRate > 0 ? val / currentRate : 0;
    } else {
      grams = val;
      amount = val * currentRate;
    }
    const cgst = gstEnabled ? amount * (GST_RATE / 100) : 0;
    const sgst = gstEnabled ? amount * (GST_RATE / 100) : 0;
    return { amount, grams, cgst, sgst, total: amount + cgst + sgst };
  }, [inputValue, calcMode, currentRate, gstEnabled]);

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  const netAmount = round2(totals.total - totals.cgst - totals.sgst);
  const paidTotal = round2(
    payments.reduce((s, p) => s + Number(p.amount || 0), 0),
  );
  const remaining = round2(netAmount - paidTotal);
  const isFullyPaid = netAmount > 0 && remaining === 0;

  // ─────────────────────────────────────────────────────────────────────────
  // PLAN RANGE VALIDATION
  // ─────────────────────────────────────────────────────────────────────────
  const planRange = useMemo(() => {
    if (!selectedPlan) return null;
    if (
      selectedPlan.planType === "standard" &&
      selectedPlan.planMode === "weight"
    ) {
      return {
        from: Number(selectedPlan.weightFrom ?? 0),
        to: Number(selectedPlan.weightTo ?? Infinity),
        mode: "weight",
      };
    }
    return {
      from: Number(selectedPlan.amountFrom ?? 0),
      to: Number(selectedPlan.amountTo ?? Infinity),
      mode: "amount",
    };
  }, [selectedPlan]);

  useEffect(() => {
    if (!planRange || !totals.amount) {
      setAmountError(null);
      return;
    }
    if (totals.amount < planRange.from) {
      setAmountError(
        `Minimum for ${selectedPlan.planName} is ₹${fmt(planRange.from)}`,
      );
    } else if (Number.isFinite(planRange.to) && totals.amount > planRange.to) {
      setAmountError(
        `Maximum for ${selectedPlan.planName} is ₹${fmt(planRange.to)}`,
      );
    } else {
      setAmountError(null);
    }
  }, [totals.amount, planRange, selectedPlan]);

  // ─────────────────────────────────────────────────────────────────────────
  // CUSTOMER LOOKUP
  // ─────────────────────────────────────────────────────────────────────────
  const searchCustomers = async (term) => {
    const normalized = String(term || "").trim();

    if (normalized.length < 2) {
      setCustomerSearchResults([]);
      return;
    }

    try {
      setCustomerSearchLoading(true);

      const token = localStorage.getItem("token");
      const res = await fetch(
        `${GetbaseUrl_Url("user")}?query=${encodeURIComponent(normalized)}`,
        {
          method: "GET",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.message || "No customer found");
      }

      const users = Array.isArray(json?.users)
        ? json.users
        : json?.users
          ? [json.users]
          : [];

      setCustomerSearchResults(users.filter(Boolean));
    } catch {
      setCustomerSearchResults([]);
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  useEffect(() => {
    if (isEdit) return undefined; // customer is fixed in edit mode
    if (!mobileInput.trim()) {
      setCustomerSearchResults([]);
      return undefined;
    }

    const timer = setTimeout(() => searchCustomers(mobileInput), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobileInput]);

  const handleCustomerSelect = (selectedUser) => {
    const phone = String(selectedUser.phoneNumber || "").replace(/\D/g, "");

    setCustomer({
      id: selectedUser.id ?? null,
      customerId: selectedUser.customerId ?? "",
      fullName: selectedUser.fullName ?? selectedUser.userName ?? "",
      phoneNumber: phone,
      address: selectedUser.address?.address || "",
      verified: true,
    });
    setMobileInput(
      phone || selectedUser.customerId || selectedUser.fullName || "",
    );
    setCustomerSearchResults([]);
    setShareNumber(phone.slice(-10));
setShareCountryCode("91");
    setLookupNote({
      tone: "success",
      text: `Matched: ${selectedUser.customerId || selectedUser.fullName || "Customer"}`,
    });
  };

  const updatePaymentDraft = (field, value) => {
    setPaymentDraft((prev) => ({ ...prev, [field]: value }));
  };

  const changePaymentMode = (mode) => {
    setPaymentDraft(emptyPaymentDraft(mode));
    setUpiBankId("");
  };

  const handleBankAccountChange = (value) => {
    const selected = posBanks.find((item) => item.posMachineName === value);
    setPaymentDraft((prev) => ({
      ...prev,
      bankAccount: value,
      bankName: selected?.connectedBankAccount || "",
    }));
  };

  const validatePaymentDraft = (draft = paymentDraft) => {
    const amt = Number(draft.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Please enter a valid payment amount");
      return false;
    }
    if (draft.paymentMode === PAYMENT_MODES.ONLINE) {
      if (!draft.bankAccount)
        return (
          toast.error("Bank account is required for online payment"),
          false
        );
      if (!draft.bankName)
        return (toast.error("Bank name is required for online payment"), false);
      if (!draft.transactionId)
        return (
          toast.error("Transaction ID is required for online payment"),
          false
        );
    }
    if (draft.paymentMode === PAYMENT_MODES.CARD) {
      if (!draft.bankName)
        return (toast.error("Bank name is required for card payment"), false);
      if (!draft.transactionId)
        return (
          toast.error("Transaction ID is required for card payment"),
          false
        );
    }
    if (draft.paymentMode === PAYMENT_MODES.UPI) {
      if (!draft.transactionId)
        return (
          toast.error("Transaction ID is required for UPI payment"),
          false
        );
    }
    return true;
  };

  const addPayment = () => {
    if (!netAmount) return toast.error("Enter the order amount first");
    if (!validatePaymentDraft()) return;

    const amt = round2(paymentDraft.amount);
    if (amt > remaining) {
      return toast.error(`Amount exceeds remaining ₹${fmt(remaining)}`);
    }

    setPayments((prev) => [
      ...prev,
      { ...paymentDraft, amount: amt, id: `${Date.now()}-${prev.length}` },
    ]);
    setPaymentDraft(emptyPaymentDraft(paymentDraft.paymentMode));
  };

  // In edit mode, removing a payment moves it back into the form so it can be changed
  const removePayment = (id) => {
    const p = payments.find((x) => x.id === id);
    if (isEdit && p) {
      setPaymentDraft({ ...emptyPaymentDraft(p.paymentMode), ...p, amount: p.amount });
    }
    setPayments((prev) => prev.filter((x) => x.id !== id));
  };

  const resetOrderForm = () => {
    setMobileInput("");
    setLookupNote(null);
    setCustomer({
      id: null,
      customerId: "",
      fullName: "",
      phoneNumber: "",
      address: "",
      verified: false,
    });
    setCustomerSearchResults([]);

    setSelectedPurity(purities.length ? purities[0] : null);
    setSelectedPlan(plans.length ? plans[0] : null);

    setCalcMode("amount");
    setInputValue("");
    setAmountError(null);

    setPayments([]);
    setPaymentDraft(emptyPaymentDraft(PAYMENT_MODES.CASH));
    setPaymentStatus("paid");
    setNotes("");

    if (orderType === "sip" && plans.length) {
      const freq = derivePlanFrequency(plans[0]);
      setSipFrequency(freq);
      setSipInstallments(deriveInstallments(plans[0], freq));
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // UPDATE ORDER (edit mode)
  // ─────────────────────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!selectedPurity) return toast.error("Please select a purity grade");
    if (!totals.amount) return toast.error("Please enter an amount or grams");
    if (!isFullyPaid)
      return toast.error(`Payments must total ₹${fmt(netAmount)}`);

    const token = localStorage.getItem("token");
    const primary = payments[0];
    const unchanged =
      sameAsOriginal && round2(totals.amount) === round2(editOrder.amount);
    const modeChanged = primary && primary.paymentMode !== initialMode;

    setSubmitting(true);
    try {
      const res = await fetch(GetbaseUrl_Url("admin-save-order-edit"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          order_id: editOrder.id,
          payment_status: paymentStatus,
          // keep the original type (e.g. PhonePe) unless the admin changed the mode
          payment_type: modeChanged
            ? TYPE_FROM_MODE[primary.paymentMode]
            : editOrder.paymentType,
          txn_id: primary?.transactionId || "",
          metal_type: metal,
          carat_type: selectedPurity?.karatLabel || editOrder.caratType || "",
          gold_rate: Number(currentRate).toFixed(2),
          gold_grams: unchanged ? editOrder.goldGrams : totals.grams.toFixed(4),
          amount: round2(totals.amount),
          gst: gstEnabled ? round2(totals.cgst + totals.sgst) : 0,
          total_amount: round2(totals.total),
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.message || "Update failed");
      toast.success(json.message || "Order updated successfully.");
      sessionStorage.removeItem("editOrder");
      navigate(-1);
    } catch (err) {
      toast.error(err.message || "Could not update order");
    } finally {
      setSubmitting(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // SUBMIT ORDER
  // ─────────────────────────────────────────────────────────────────────────
const handleSubmit = async () => {
  if (isEdit) return handleUpdate();

  if (!customer.verified)
    return toast.error("Please select or add a verified customer");
  if (!selectedPurity) return toast.error("Please select a purity grade");
  if (!selectedPlan) return toast.error("Please choose a plan");
  if (!totals.amount) return toast.error("Please enter an amount or grams");
  if (amountError) return toast.error(amountError);
  if (!isFullyPaid)
    return toast.error(`Payments must total ₹${fmt(netAmount)}`);

  const primary = payments[0];
  if (!primary) return toast.error("Add at least one payment");

  setSubmitting(true);
  setOrderResult(null);

  const token = localStorage.getItem("token");
  const authHeaders = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const device_diagnostics_info = getDeviceDiagnosticsInfo();

  let createdOrderNo = null;

  try {
    // Keep every payment line the admin entered
    const gatewayResponse = JSON.stringify({
      payments: payments.map((p) => ({
        mode: p.paymentMode,
        amount: p.amount,
        bank_account: p.bankAccount || null,
        bank_name: p.bankName || null,
        txn_id: p.transactionId || null,
        notes: p.notes || null,
      })),
    });

    // ── Step 1: create the pending order (standard or SIP, decided by plan) ──
    const createPayload = {
      user_id: customer.id,
      plan_id: selectedPlan.id,
      type: metal, // "gold" | "silver"
      karat: selectedPurity?.karatLabel || selectedPurity?.purityName || "24K",
      payment_gateway: ORDER_GATEWAY,
      // API takes EITHER amount (GST-inclusive) OR weight
      ...(calcMode === "amount"
        ? { amount: round2(gstEnabled ? totals.total : totals.amount) }
        : { weight: Number(totals.grams.toFixed(4)) }),
    };

    const createRes = await fetch(GetbaseUrl_Url("app-save-create-order"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createPayload),
    });
    const createJson = await createRes.json();

    // This API returns HTTP 200 even on failure, so check json.success
    if (!createRes.ok || !createJson.success)
      throw new Error(createJson.message || "Order creation failed");

    const created = createJson.data;
    createdOrderNo = created.order_no;

    // ── Step 2: confirm payment (marks paid/failed, credits wallet) ──
    const confirmRes = await fetch(GetbaseUrl_Url("admin-confirm-order"), {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({
        order_id: created.order_id,
        payment_status: paymentStatus, // "paid" | "failed"
        payment_type: TYPE_FROM_MODE[primary.paymentMode] || "cash",
        txn_id: primary.transactionId || null,
        gateway_response: gatewayResponse,
        notes: notes || null,
        device_diagnostics_info,
      }),
    });
    const confirmJson = await confirmRes.json();

    if (!confirmRes.ok)
      throw new Error(
        `Order ${createdOrderNo} was created but NOT confirmed: ${
          confirmJson.message || confirmJson.error || "error"
        }`,
      );

    const o = confirmJson.data;
    setOrderResult(o);
    toast.success(
      paymentStatus === "paid"
        ? `Order ${o.orderNo || createdOrderNo} created successfully!`
        : `Order ${o.orderNo || createdOrderNo} saved as failed`,
    );

    resetOrderForm();
  } catch (err) {
    toast.error(err.message || "Could not create order");
  } finally {
    setSubmitting(false);
  }
};

  // ─────────────────────────────────────────────────────────────────────────
  // RESET
  // ─────────────────────────────────────────────────────────────────────────
  const resetAll = () => {
    setOrderResult(null);
    setMobileInput("");
    setLookupNote(null);
    setCustomer({
      id: null,
      customerId: "",
      fullName: "",
      phoneNumber: "",
      address: "",
      verified: false,
    });
    setInputValue("");
    setTxnId("");
    setNotes("");
    setAmountError(null);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // CSS HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  const inputCls =
    "h-10 w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600 focus:bg-white transition";
  const readonlyCls =
    "h-10 w-full rounded-xl border border-gray-200 bg-gray-100/90 px-3 text-sm text-gray-500 cursor-not-allowed select-none font-medium";

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-900 font-sans pb-24">
      {/* Live Rates Ticker */}
      <RateTicker rates={rates} loading={ratesLoading} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ── Edit banner ── */}
        {isEdit && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Editing order
                </p>
                <p className="text-base font-bold text-amber-950">
                  {editOrder.orderNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="rounded-xl border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                Cancel edit
              </button>
            </div>

            {initialStatus === "paid" && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-amber-200 pt-3 sm:grid-cols-4">
                <div>
                  <p className="text-[11px] text-amber-700">Payment type</p>
                  <p className="text-sm font-semibold capitalize text-amber-950">
                    {String(editOrder.paymentType || "—").replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-amber-700">Transaction ID</p>
                  <p className="break-all font-mono text-[13px] font-semibold text-amber-950">
                    {initialIds.txnId || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-amber-700">UTR</p>
                  <p className="break-all font-mono text-[13px] font-semibold text-amber-950">
                    {initialIds.utr || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-amber-700">
                    UPI transaction ID
                  </p>
                  <p className="break-all font-mono text-[13px] font-semibold text-amber-950">
                    {initialIds.upiTransactionId || "—"}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Success Notice ── */}
        {orderResult && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-emerald-600 text-white">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <p className="font-bold text-emerald-950 text-sm">
                  Order <span className="underline">{orderResult.orderNo}</span>{" "}
                  Created Successfully!
                </p>
                <p className="text-xs text-emerald-800/80 mt-0.5">
                  {orderResult.goldGrams}g {orderResult.metalType} @ ₹
                  {fmt(orderResult.goldRate)}/g · Total ₹
                  {fmt(orderResult.totalAmount)} · Status:{" "}
                  <span className="uppercase font-semibold">
                    {orderResult.paymentStatus}
                  </span>
                </p>
              </div>
            </div>
            <button
              onClick={resetAll}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition"
              title="Dismiss"
            >
              <X size={18} />
            </button>
          </div>
        )}

        {/* ── ROW 1: Customer + Metal/Order Config ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Section 1 — Customer Details */}
          <div className="lg:col-span-5">
            <SectionCard
              title="Customer Details"
              subtitle={
                isEdit
                  ? "Customer of this order"
                  : "Search existing customer or add new"
              }
              icon={User}
            >
              <div className="space-y-4">
                <Field label="Search Customer" required>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone
                        size={14}
                        className="absolute left-3 top-3 text-gray-400"
                      />
                      <input
                        className={`${inputCls} pl-8 ${isEdit ? "cursor-not-allowed opacity-70" : ""}`}
                        type="search"
                        disabled={isEdit}
                        value={mobileInput}
                        onChange={(e) => {
                          setMobileInput(e.target.value);
                          setLookupNote(null);
                          if (customer.id) {
                            setCustomer({
                              id: null,
                              customerId: "",
                              fullName: "",
                              phoneNumber: "",
                              address: "",
                              verified: false,
                            });
                          }
                        }}
                        placeholder="Search by mobile, name, or customer ID"
                      />
                      {(lookupLoading || customerSearchLoading) && (
                        <Loader2
                          size={14}
                          className="animate-spin absolute right-3 top-3 text-green-700"
                        />
                      )}

                      {!customerSearchLoading &&
                        customerSearchResults.length > 0 && (
                          <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                            {customerSearchResults.map((user) => (
                              <button
                                key={user.id}
                                type="button"
                                onClick={() => handleCustomerSelect(user)}
                                className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left transition hover:bg-gray-50 last:border-b-0"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-gray-800">
                                    {user.fullName ||
                                      user.userName ||
                                      "Customer"}
                                  </p>
                                  <p className="text-[11px] text-gray-500">
                                    {user.customerId ||
                                      "Customer ID not available"}
                                  </p>
                                </div>
                                <p className="shrink-0 text-xs font-medium text-gray-700">
                                  {formatPhoneNumber(user) || "No mobile"}
                                </p>
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                    <button
                      type="button"
                      disabled={isEdit}
                      onClick={() => setShowModal(true)}
                      className="h-10 px-3.5 rounded-xl bg-green-800 hover:bg-green-900 text-white font-bold text-base flex items-center justify-center transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Add new customer"
                    >
                      +
                    </button>
                  </div>
                </Field>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Customer ID">
                    <input
                      className={readonlyCls}
                      readOnly
                      value={customer.customerId}
                      placeholder="Auto-filled"
                    />
                  </Field>
                  <Field label="Full Name">
                    <input
                      className={readonlyCls}
                      readOnly
                      value={customer.fullName}
                      placeholder="Auto-filled"
                    />
                  </Field>
                </div>

                <Field label="Registered Address">
                  <div className="relative">
                    <MapPin
                      size={14}
                      className="absolute left-3 top-3 text-gray-400"
                    />
                    <input
                      className={`${readonlyCls} pl-8`}
                      readOnly
                      value={customer.address}
                      placeholder="Address auto-fills on match"
                    />
                  </div>
                </Field>

                {lookupNote && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                      lookupNote.tone === "success"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-blue-50 text-blue-800 border-blue-200"
                    }`}
                  >
                    {lookupNote.tone === "success" ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <AlertTriangle size={14} />
                    )}
                    <span>{lookupNote.text}</span>
                  </div>
                )}
              </div>
            </SectionCard>
          </div>

          {/* Section 2 — Metal & Order Config */}
          <div className="lg:col-span-7">
            <SectionCard
              title="Metal & Order Configuration"
              subtitle="Select metal, purity, and transaction type"
              icon={Coins}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Left — Metal & Purity */}
                <div className="space-y-4">
                  <Field label="Metal Selection">
                    <PillToggle
                      options={[
                        { value: "gold", label: "🥇 Gold" },
                        { value: "silver", label: "🥈 Silver" },
                      ]}
                      value={metal}
                      onChange={(v) => {
                        setMetal(v);
                        setSelectedPurity(null);
                        setSelectedPlan(null);
                      }}
                    />
                  </Field>

                  <Field label="Purity Grade" required>
                    {puritiesLoading ? (
                      <div className="flex items-center gap-2 text-xs text-gray-400 py-2">
                        <Loader2 size={13} className="animate-spin" /> Loading
                        purities…
                      </div>
                    ) : purities.length === 0 ? (
                      <p className="text-xs text-gray-400 py-2">
                        No active purities for {metal}
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {purities.map((p) => {
                          const isSel = selectedPurity?.id === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPurity(p)}
                              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                                isSel
                                  ? "border-green-700 bg-green-50 text-green-900 shadow-sm"
                                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                              }`}
                            >
                              {p.karatLabel || p.purityName}
                              {p.purityValue && (
                                <span className="ml-1 text-[10px] font-normal opacity-70">
                                  ({p.purityValue}%)
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Field>

                  {selectedPurity && currentRate > 0 && (
                    <div className="p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs flex items-center justify-between">
                      <span className="text-emerald-800 font-semibold">
                        {metal.toUpperCase()} (
                        {selectedPurity.karatLabel || selectedPurity.purityName}
                        )
                        {sameAsOriginal && (
                          <span className="ml-1 font-normal opacity-70">
                            · order rate
                          </span>
                        )}
                      </span>
                      <span className="font-bold text-emerald-950">
                        ₹{fmt(currentRate)}/g
                      </span>
                    </div>
                  )}
                </div>

                {/* Right — Order Type */}
                <div className="space-y-4">
                  <Field label="Order Type">
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        {
                          value: "standard",
                          icon: "💳",
                          label: "Standard",
                          sub: "One-time purchase",
                        },
                        {
                          value: "sip",
                          icon: "🔄",
                          label: "SIP Plan",
                          sub: "Recurring installments",
                        },
                      ].map((ot) => {
                        const active = orderType === ot.value;
                        return (
                          <div
                            key={ot.value}
                            onClick={() => {
                              if (isEdit) return;
                              setOrderType(ot.value);
                              setSelectedPlan(null);
                            }}
                            className={`p-3 rounded-xl border transition-all flex flex-col justify-between ${
                              isEdit ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                            } ${
                              active
                                ? "border-green-700 bg-green-50/80 shadow-sm"
                                : "border-gray-200 bg-white hover:border-gray-300"
                            }`}
                          >
                            <div className="text-xl mb-1">{ot.icon}</div>
                            <div>
                              <p className="font-bold text-xs text-gray-800">
                                {ot.label}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                {ot.sub}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Field>
                </div>
              </div>
            </SectionCard>
          </div>
        </div>

        {/* ── SECTION 3: Plan Cards ── */}
        <SectionCard
          title="Available Plans"
          subtitle={`${metal.toUpperCase()} · ${orderType === "sip" ? "Subscription / SIP" : "Standard"} Schemes`}
          icon={ClipboardList}
          rightAction={
            selectedPlan && (
              <span className="text-[11px] font-semibold text-green-800 bg-green-100/70 border border-green-200 px-2.5 py-1 rounded-lg">
                Selected: {selectedPlan.planName}
              </span>
            )
          }
        >
          {plansLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-gray-400">
              <Loader2 size={15} className="animate-spin text-green-700" />{" "}
              Loading available plans…
            </div>
          ) : plans.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-400">
              No active plans configured for this metal and order type.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {plans.map((p) => {
                const isSelected = selectedPlan?.id === p.id;
                const periodLabel =
                  orderType === "sip" ? planPeriodLabel(p) : null;

                return (
                  <div
                    key={p.id}
                    onClick={() => {
                      setSelectedPlan(p);
                      setInputValue("");
                      setCalcMode(
                        p.planType === "standard" && p.planMode === "weight"
                          ? "grams"
                          : "amount",
                      );
                      if (orderType === "sip") {
                        const freq = derivePlanFrequency(p);
                        setSipFrequency(freq);
                        setSipInstallments(deriveInstallments(p, freq));
                      }
                    }}
                    className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                      isSelected
                        ? "border-green-700 bg-green-50/70 ring-1 ring-green-600/30 shadow-sm"
                        : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-bold text-xs text-gray-900 line-clamp-1">
                          {p.planName}
                        </h3>
                        <span
                          className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full text-white ${
                            orderType === "sip"
                              ? "bg-emerald-800"
                              : "bg-green-700"
                          }`}
                        >
                          {orderType === "sip" ? "SIP" : "STD"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-xs text-gray-600 mb-2 font-medium">
                        <span>
                          {p.planType === "standard" && p.planMode === "weight"
                            ? `${Number(p.weightFrom || 0).toFixed(3)}g`
                            : `₹${fmt(p.amountFrom)}`}
                        </span>
                        <span className="text-gray-300">—</span>
                        <span>
                          {p.planType === "standard" && p.planMode === "weight"
                            ? Number(p.weightTo) > 0
                              ? `${Number(p.weightTo).toFixed(3)}g`
                              : "No Max"
                            : Number(p.amountTo) > 0
                              ? `₹${fmt(p.amountTo)}`
                              : "No Max"}
                        </span>
                      </div>

                      {periodLabel && (
                        <div className="flex items-center gap-1.5 text-[10px] text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-2 py-1 mb-2 font-medium">
                          <Calendar size={11} />
                          <span>{periodLabel}</span>
                        </div>
                      )}

                      {p.tenureMonths && (
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-medium">
                          <Layers size={11} />
                          <span>{p.tenureMonths} months tenure</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-[11px]">
                      <span
                        className={
                          isSelected
                            ? "text-green-800 font-bold flex items-center gap-1"
                            : "text-gray-400 font-medium"
                        }
                      >
                        {isSelected ? (
                          <>
                            <Check size={12} /> Selected
                          </>
                        ) : (
                          "Click to select"
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        {/* ── ROW 2: Amount/Calc + Payment/SIP ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Section 4 — Amount & Calculation */}
          <div className="lg:col-span-6">
            <SectionCard
              title="Amount & Weight Calculation"
              subtitle="Enter payment amount or metal grams"
              icon={Calculator}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <PillToggle
                    options={[
                      { value: "amount", label: "Amount (₹)" },
                      { value: "grams", label: "Weight (g)" },
                    ]}
                    value={calcMode}
                    onChange={setCalcMode}
                  />

                  {/* GST toggle */}
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={gstEnabled}
                      onClick={() => setGstEnabled((v) => !v)}
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                        gstEnabled ? "bg-green-700" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-200 ${
                          gstEnabled ? "translate-x-4" : "translate-x-0"
                        }`}
                      />
                    </button>
                    <span className="text-xs font-semibold text-gray-700">
                      Apply GST (3%)
                    </span>
                  </label>
                </div>

                {/* Plan range */}
                {selectedPlan && planRange && (
                  <div className="text-[11px] text-gray-500 bg-gray-50 border border-gray-200/80 px-3 py-2 rounded-xl flex items-center justify-between">
                    <span>
                      Range for <strong>{selectedPlan.planName}</strong>:
                    </span>
                    <span className="font-bold text-green-900">
                      {planRange.mode === "weight"
                        ? `${Number(planRange.from).toFixed(3)}g – ${Number.isFinite(planRange.to) ? `${Number(planRange.to).toFixed(3)}g` : "No limit"}`
                        : `₹${fmt(planRange.from)} – ${Number.isFinite(planRange.to) ? `₹${fmt(planRange.to)}` : "No limit"}`}
                    </span>
                  </div>
                )}

                {/* Quick amount buttons */}
                {selectedPlan?.quickAmounts?.length > 0 &&
                  calcMode === "amount" && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPlan.quickAmounts.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setCalcMode("amount");
                            setInputValue(String(amt));
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-green-50 text-green-800 border border-green-200 hover:bg-green-100 transition"
                        >
                          +₹{Number(amt).toLocaleString("en-IN")}
                        </button>
                      ))}
                    </div>
                  )}

                {selectedPlan?.planMode === "weight" &&
                  selectedPlan?.quickWeights?.length > 0 &&
                  calcMode === "grams" && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPlan.quickWeights.map((weight) => (
                        <button
                          key={weight}
                          type="button"
                          onClick={() => setInputValue(String(weight))}
                          className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-800 transition hover:bg-green-100"
                        >
                          +{Number(weight).toFixed(3)}g
                        </button>
                      ))}
                    </div>
                  )}

                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label={
                      calcMode === "amount"
                        ? "Enter Amount (₹)"
                        : "Enter Weight (Grams)"
                    }
                    required
                    error={
                      !isEdit && calcMode === "amount" ? amountError : null
                    }
                  >
                    <input
                      className={`${inputCls} ${!isEdit && amountError ? "border-red-400 bg-red-50/50" : ""}`}
                      type="number"
                      step={calcMode === "amount" ? "0.01" : "0.0001"}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder={calcMode === "amount" ? "0.00" : "0.0000"}
                    />
                  </Field>

                  <Field
                    label={
                      calcMode === "amount"
                        ? "Calculated Weight"
                        : "Calculated Amount"
                    }
                  >
                    <input
                      className={readonlyCls}
                      readOnly
                      value={
                        calcMode === "amount"
                          ? totals.grams > 0
                            ? `${totals.grams.toFixed(4)} g`
                            : ""
                          : totals.amount > 0
                            ? `₹${fmt(totals.amount)}`
                            : ""
                      }
                      placeholder={calcMode === "amount" ? "0.0000 g" : "₹0.00"}
                    />
                  </Field>
                </div>

                {/* Breakdown */}
                <div className="border border-gray-200/90 rounded-xl overflow-hidden text-xs">
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 bg-gray-50/40 text-gray-500">
                    <span>Taxable Metal Value</span>
                    <span className="font-bold text-gray-800">
                      ₹{fmt(totals.amount - totals.cgst - totals.sgst)}
                    </span>
                  </div>
                  <div
                    className={`flex justify-between px-3.5 py-2 border-b border-gray-100 ${!gstEnabled ? "opacity-30" : ""}`}
                  >
                    <span className="text-gray-500">
                      CGST (1.5%) + SGST (1.5%)
                    </span>
                    <span className="font-semibold text-gray-800">
                      ₹{fmt(totals.cgst + totals.sgst)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5 bg-emerald-50/80 text-emerald-950 font-bold text-sm">
                    <span>Total Net Amount</span>
                    <span>
                      ₹{fmt(totals.total - totals.cgst - totals.sgst)}
                    </span>
                  </div>
                </div>
                

                {/* Add this inside the Amount & Weight Calculation SectionCard, after the breakdown div */}
{isEdit && initialStatus === "paid" && (
  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3 space-y-2">
    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
      Payment Info
    </p>
    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
      <div>
        <p className="text-gray-400">Payment Type</p>
        <p className="font-semibold text-gray-800 capitalize">
          {String(editOrder.paymentType || "—").replace(/_/g, " ")}
        </p>
      </div>
      <div>
        <p className="text-gray-400">Transaction ID</p>
        <p className="font-mono font-semibold text-gray-800 break-all">
          {initialIds.txnId || "—"}
        </p>
      </div>
      {initialIds.utr && (
        <div>
          <p className="text-gray-400">UTR</p>
          <p className="font-mono font-semibold text-gray-800">
            {initialIds.utr}
          </p>
        </div>
      )}
      {initialIds.upiTransactionId && (
        <div>
          <p className="text-gray-400">UPI Transaction ID</p>
          <p className="font-mono font-semibold text-gray-800 break-all">
            {initialIds.upiTransactionId}
          </p>
        </div>
      )}
    </div>
  </div>
)}
              </div>
            </SectionCard>
          </div>

          {/* Section 5 — Payment & Execution */}
          <div className="lg:col-span-6">
            <SectionCard
              title="Payment & Execution"
              subtitle="Choose payment mode & finalize order"
              icon={IndianRupee}
            >
              <div className="space-y-4">
                {/* Payment mode */}
                <Field label="Payment Mode" required>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <PaymentModeButton
                      active={paymentDraft.paymentMode === PAYMENT_MODES.CASH}
                      icon={<Banknote size={16} />}
                      label="Cash"
                      onClick={() => changePaymentMode(PAYMENT_MODES.CASH)}
                    />
                    <PaymentModeButton
                      active={paymentDraft.paymentMode === PAYMENT_MODES.ONLINE}
                      icon={<Wallet size={16} />}
                      label="Card"
                      onClick={() => changePaymentMode(PAYMENT_MODES.ONLINE)}
                    />
                    <PaymentModeButton
                      active={paymentDraft.paymentMode === PAYMENT_MODES.CARD}
                      icon={<CreditCard size={16} />}
                      label="Bank Account"
                      onClick={() => changePaymentMode(PAYMENT_MODES.CARD)}
                    />
                    <PaymentModeButton
                      active={paymentDraft.paymentMode === PAYMENT_MODES.UPI}
                      icon={<Wallet size={16} />}
                      label="UPI"
                      onClick={() => changePaymentMode(PAYMENT_MODES.UPI)}
                    />
                  </div>
                </Field>

                {/* CASH */}
                {paymentDraft.paymentMode === PAYMENT_MODES.CASH && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Amount" required>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={`${inputCls} pl-8`}
                          value={paymentDraft.amount}
                          onChange={(e) =>
                            updatePaymentDraft("amount", e.target.value)
                          }
                          placeholder="Amount"
                        />
                      </div>
                    </Field>
                    <Field label="Notes">
                      <input
                        className={inputCls}
                        value={paymentDraft.notes}
                        onChange={(e) =>
                          updatePaymentDraft("notes", e.target.value)
                        }
                        placeholder="Notes"
                      />
                    </Field>
                  </div>
                )}

                {/* ONLINE */}
                {paymentDraft.paymentMode === PAYMENT_MODES.ONLINE && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Bank Account" required>
                      <select
                        className={inputCls}
                        value={paymentDraft.bankAccount}
                        disabled={posLoading}
                        onChange={(e) =>
                          handleBankAccountChange(e.target.value)
                        }
                      >
                        <option value="">
                          {posLoading ? "Loading..." : "Choose Bank Account"}
                        </option>
                        {posBanks.map((item) => (
                          <option
                            key={item.id}
                            value={item.posMachineName || ""}
                          >
                            {item.posMachineName || ""}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field label="Bank Name">
                      <input
                        className={readonlyCls}
                        readOnly
                        value={paymentDraft.bankName}
                        placeholder="Auto filled"
                      />
                    </Field>

                    <Field label="Amount" required>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={`${inputCls} pl-8`}
                          value={paymentDraft.amount}
                          onChange={(e) =>
                            updatePaymentDraft("amount", e.target.value)
                          }
                          placeholder="Amount"
                        />
                      </div>
                    </Field>

                    <Field label="Transaction ID" required>
                      <input
                        className={inputCls}
                        value={paymentDraft.transactionId}
                        onChange={(e) =>
                          updatePaymentDraft("transactionId", e.target.value)
                        }
                        placeholder="Transaction ID"
                      />
                    </Field>

                    <div className="sm:col-span-2">
                      <Field label="Notes">
                        <input
                          className={inputCls}
                          value={paymentDraft.notes}
                          onChange={(e) =>
                            updatePaymentDraft("notes", e.target.value)
                          }
                          placeholder="Notes"
                        />
                      </Field>
                    </div>
                  </div>
                )}

                {/* CARD */}
                {paymentDraft.paymentMode === PAYMENT_MODES.CARD && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Amount" required>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={`${inputCls} pl-8`}
                          value={paymentDraft.amount}
                          onChange={(e) =>
                            updatePaymentDraft("amount", e.target.value)
                          }
                          placeholder="Amount"
                        />
                      </div>
                    </Field>

                    <Field label="Transaction ID" required>
                      <input
                        className={inputCls}
                        value={paymentDraft.transactionId}
                        onChange={(e) =>
                          updatePaymentDraft("transactionId", e.target.value)
                        }
                        placeholder="Transaction ID"
                      />
                    </Field>

                    <Field label="Bank Name" required>
                      <select
                        className={inputCls}
                        value={paymentDraft.bankName}
                        disabled={posLoading}
                        onChange={(e) =>
                          updatePaymentDraft("bankName", e.target.value)
                        }
                      >
                        <option value="">
                          {posLoading ? "Loading..." : "Choose Bank Name"}
                        </option>
                        {posBanks.map((item) => (
                          <option
                            key={item.id}
                            value={item.connectedBankAccount || ""}
                          >
                            {item.connectedBankAccount || "Unknown Bank"}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                )}

                {/* UPI */}
             {paymentDraft.paymentMode === PAYMENT_MODES.UPI && (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div className="sm:col-span-2">
      <Field label="UPI Account (QR)" required>
        <select
          className={inputCls}
          value={upiBankId}
          disabled={posLoading}
          onChange={(e) => handleUpiBankChange(e.target.value)}
        >
          <option value="">
            {posLoading
              ? "Loading..."
              : upiBanks.length === 0
                ? "No accounts with QR"
                : "Choose account"}
          </option>
          {upiBanks.map((b) => (
            <option key={b.id} value={b.id}>
              {(b.posMachineName || b.bankAccount) + " — " + (b.connectedBankAccount || b.bankName)}
            </option>
          ))}
        </select>
      </Field>
    </div>

    {selectedUpiBank && (
      <div className="sm:col-span-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3 flex flex-col sm:flex-row gap-4 items-center">
        <img
          src={selectedUpiBank.upiQrImage}
          alt="UPI QR"
          className="h-40 w-40 rounded-lg border border-gray-200 bg-white object-contain"
        />
        <div className="flex-1 w-full space-y-2">
          <div>
            <p className="text-sm font-bold text-gray-800">
              {selectedUpiBank.posMachineName || selectedUpiBank.bankAccount}
            </p>
            <p className="text-xs text-gray-500">
              {selectedUpiBank.connectedBankAccount || selectedUpiBank.bankName}
            </p>
          </div>
<Field label="WhatsApp Number">
  <div className="flex gap-2">
    <select
      className={`${inputCls} !w-28 shrink-0`}
      value={shareCountryCode}
      onChange={(e) => setShareCountryCode(e.target.value)}
    >
      <option value="91">🇮🇳 +91</option>
      <option value="971">🇦🇪 +971</option>
      <option value="1">🇺🇸 +1</option>
      <option value="44">🇬🇧 +44</option>
      <option value="966">🇸🇦 +966</option>
      <option value="65">🇸🇬 +65</option>
      <option value="60">🇲🇾 +60</option>
    </select>
    <input
      className={inputCls}
      type="tel"
      maxLength={15}
      value={shareNumber}
      onChange={(e) => setShareNumber(e.target.value)}
      placeholder="Mobile number"
    />
  </div>
</Field>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={shareQr}
              disabled={sharing}
              className="h-9 flex-1 rounded-xl bg-green-800 text-white text-xs font-bold hover:bg-green-900 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {sharing && <Loader2 size={12} className="animate-spin" />}
              Send QR on WhatsApp
            </button>
            <button
              type="button"
              onClick={openWhatsAppLink}
              className="h-9 px-3 rounded-xl border border-green-800 text-green-800 text-xs font-bold hover:bg-green-50"
              title="Fallback: opens WhatsApp with the QR link"
            >
              Open chat
            </button>
          </div>
        </div>
      </div>
    )}

    <Field label="Amount" required>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">₹</span>
        <input
          type="number" min="0" step="0.01"
          className={`${inputCls} pl-8`}
          value={paymentDraft.amount}
          onChange={(e) => updatePaymentDraft("amount", e.target.value)}
          placeholder="Amount"
        />
      </div>
    </Field>

    <Field label="Transaction ID" required>
      <input
        className={inputCls}
        value={paymentDraft.transactionId}
        onChange={(e) => updatePaymentDraft("transactionId", e.target.value)}
        placeholder="Transaction ID"
      />
    </Field>

    <div className="sm:col-span-2">
      <Field label="Notes">
        <input
          className={inputCls}
          value={paymentDraft.notes}
          onChange={(e) => updatePaymentDraft("notes", e.target.value)}
          placeholder="Notes"
        />
      </Field>
    </div>
  </div>
)}
                {/* Payment Status */}
                <Field label="Payment Status">
                  <select
                    className={inputCls}
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                  >
                    {isEdit && <option value="pending">⏳ Pending</option>}
                    <option value="paid">✅ Paid</option>
                    <option value="failed">❌ Failed</option>
                  </select>
                </Field>

                <button
                  type="button"
                  onClick={addPayment}
                  disabled={!netAmount || remaining <= 0}
                  className="w-full h-10 rounded-xl border border-green-800 text-green-800 font-bold text-xs hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  + Add Payment
                </button>

                {payments.length > 0 && (
                  <div className="border border-gray-200 rounded-xl overflow-hidden text-xs">
                    {payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-3.5 py-2 border-b border-gray-100 last:border-b-0"
                      >
                        <div>
                          <p className="font-semibold uppercase text-gray-800">
                            {p.paymentMode}
                          </p>
                          {p.transactionId && (
                            <p className="text-[10px] text-gray-400">
                              Txn: {p.transactionId}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-gray-800">
                            ₹{fmt(p.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removePayment(p.id)}
                            className="text-gray-400 hover:text-red-500 transition"
                            title={isEdit ? "Remove / edit this payment" : "Remove"}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border border-gray-200/90 rounded-xl overflow-hidden text-xs">
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 text-gray-500">
                    <span>Total Net Amount</span>
                    <span className="font-bold text-gray-800">
                      ₹{fmt(netAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 text-gray-500">
                    <span>Paid</span>
                    <span className="font-bold text-gray-800">
                      ₹{fmt(paidTotal)}
                    </span>
                  </div>
                  <div
                    className={`flex justify-between px-3.5 py-2 font-bold ${
                      isFullyPaid
                        ? "bg-emerald-50 text-emerald-900"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    <span>{remaining < 0 ? "Excess" : "Remaining"}</span>
                    <span>₹{fmt(Math.abs(remaining))}</span>
                  </div>
                </div>

                {/* SIP Configuration */}
                {orderType === "sip" && (
                  <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 space-y-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                      <RefreshCcw size={12} /> SIP Configuration Details
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <Field label="Frequency">
                        <input
                          className={readonlyCls}
                          readOnly
                          value={
                            sipFrequency.charAt(0).toUpperCase() +
                            sipFrequency.slice(1)
                          }
                        />
                      </Field>
                      <Field label="Installments">
                        <input
                          className={inputCls}
                          type="number"
                          min="1"
                          value={sipInstallments}
                          onChange={(e) => setSipInstallments(e.target.value)}
                        />
                      </Field>
                      <Field label="Installment #">
                        <input
                          className={readonlyCls}
                          readOnly
                          value="1"
                          title="First installment is always #1 on creation"
                        />
                      </Field>
                      <Field label="Next Due">
                        <input
                          className={readonlyCls}
                          readOnly
                          value={sipNextDue}
                        />
                      </Field>
                    </div>
                    <p className="text-[10px] text-blue-600/80 flex items-center gap-1">
                      <Calendar size={10} />
                      Cron will auto-debit on next due date ({sipNextDue}) and
                      every{" "}
                      {sipFrequency === "daily"
                        ? "day"
                        : sipFrequency === "weekly"
                          ? "week"
                          : "month"}{" "}
                      after.
                    </p>
                  </div>
                )}

                <Field label={isEdit ? "Admin Note (audit trail)" : "Order Notes"}>
                  <input
                    className={inputCls}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isEdit
                        ? "Reason for edit…"
                        : "Optional remarks or customer note"
                    }
                  />
                </Field>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || !isFullyPaid}
                  className="w-full h-11 rounded-xl bg-green-800 hover:bg-green-900 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {submitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}
                  <span>
                    {isEdit ? "Update Order" : "Create Order"} (₹
                    {fmt(netAmount)})
                  </span>
                </button>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>

      {/* ── Add Customer Modal ── */}
      {showModal && (
        <AddCustomerModal
          initialPhone={mobileInput}
          onSuccess={(user) => {
            setCustomer({
              id: user.id,
              customerId: user.customerId,
              fullName: user.fullName,
              phoneNumber: user.phoneNumber,
              address: user.address?.address || "",
              verified: true,
            });
            setMobileInput(user.phoneNumber);
            setLookupNote({
              tone: "success",
              text: `New customer created: ${user.customerId} · ${user.fullName}`,
            });
            setShowModal(false);
          }}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ADD CUSTOMER MODAL
// ─────────────────────────────────────────────────────────────────────────────
function AddCustomerModal({ initialPhone, onSuccess, onClose }) {
  const [form, setForm] = useState({
    full_name: "",
    phone: initialPhone || "",
    email: "",
    pincode: "",
    city: "",
    district: "",
    address: "",
  });
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [error, setError] = useState(null);
  const [cities, setCities] = useState([]);
  const [pincodeLoading, setPincodeLoading] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const iCls =
    "h-9 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600 transition";
  const rCls =
    "h-9 w-full rounded-xl border border-gray-200 bg-gray-100 px-3 text-sm text-gray-500 cursor-not-allowed";

  const handleSendOtp = async () => {
    if (!form.phone || form.phone.length !== 10)
      return toast.error("Enter a valid 10-digit phone number");
    setOtpLoading(true);
    setError(null);
    try {
      const res = await fetch(GetbaseUrl_Url("customer-send-otp"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: form.phone }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to send OTP");
      setOtpSent(true);
      toast.success(
        json.otp
          ? `OTP sent! (Dev OTP: ${json.otp})`
          : `OTP sent to ${form.phone}`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!otpSent) return toast.error("Please send OTP first");
    if (!otp) return toast.error("Please enter the 4-digit OTP");
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(GetbaseUrl_Url("customer-create"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, otp }),
      });
      const json = await res.json();
      if (!res.ok)
        throw new Error(
          json.error || json.errors?.join(", ") || "Failed to create customer",
        );
      setStep(2);
      setTimeout(() => onSuccess(json.data), 800);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-gray-100">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-sm font-bold text-gray-800">
              Add New Customer
            </h2>
            <p className="text-[11px] text-gray-400">
              Fill info and verify via OTP
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg grid place-items-center text-gray-400 hover:bg-gray-100 transition"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-5">
          {step === 2 ? (
            <div className="text-center py-8">
              <CheckCircle2 size={44} className="text-green-600 mx-auto mb-2" />
              <p className="text-base font-bold text-gray-900">
                Customer Registered!
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {form.full_name} · {form.phone}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    className={iCls}
                    value={form.full_name}
                    onChange={(e) => set({ full_name: e.target.value })}
                    placeholder="John Doe"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Email
                  </label>
                  <input
                    className={iCls}
                    type="email"
                    value={form.email}
                    onChange={(e) => set({ email: e.target.value })}
                    placeholder="name@email.com"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Mobile <span className="text-red-500">*</span>
                  </label>
                  <input
                    className={iCls}
                    type="tel"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    placeholder="10-digit phone"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Pincode <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      className={iCls}
                      maxLength={6}
                      value={form.pincode}
                      onChange={async (e) => {
                        const pin = e.target.value;
                        set({ pincode: pin, city: "", district: "" });
                        setCities([]);
                        if (pin.length === 6) {
                          setPincodeLoading(true);
                          try {
                            const res = await fetch(
                              `https://api.postalpincode.in/pincode/${pin}`,
                            );
                            const json = await res.json();
                            if (json[0]?.Status === "Success") {
                              const offices = json[0].PostOffice;
                              set({ district: offices[0].District });
                              setCities([
                                ...new Set(offices.map((o) => o.Name)),
                              ]);
                            }
                          } catch {
                            /* silent */
                          } finally {
                            setPincodeLoading(false);
                          }
                        }
                      }}
                      placeholder="6-digit PIN"
                      required
                    />
                    {pincodeLoading && (
                      <Loader2
                        size={13}
                        className="animate-spin absolute right-2.5 top-2.5 text-gray-400"
                      />
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    City <span className="text-red-500">*</span>
                  </label>
                  <select
                    className={iCls}
                    value={form.city}
                    onChange={(e) => set({ city: e.target.value })}
                    required
                  >
                    <option value="">
                      {cities.length === 0 ? "Enter PIN first" : "Select City"}
                    </option>
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    District
                  </label>
                  <input
                    className={rCls}
                    readOnly
                    value={form.district}
                    placeholder="Auto-filled"
                  />
                </div>

                <div className="col-span-2 flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Full Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    className={iCls}
                    value={form.address}
                    onChange={(e) => set({ address: e.target.value })}
                    placeholder="House, Street / Locality"
                    required
                  />
                </div>
              </div>

              {/* OTP */}
              <div className="pt-3 border-t border-gray-100 space-y-2">
                <label className="text-[10px] font-bold uppercase text-gray-500 block">
                  Verify OTP <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    className={`${iCls} text-center tracking-[0.3em] font-bold text-base flex-1`}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="____"
                    maxLength={4}
                  />
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={otpLoading}
                    className="h-9 px-3 border border-gray-200 rounded-xl text-xs font-bold hover:bg-gray-50 disabled:opacity-50 flex items-center gap-1.5 transition"
                  >
                    {otpLoading && (
                      <Loader2 size={12} className="animate-spin" />
                    )}
                    Send OTP
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-9 px-4 bg-green-800 hover:bg-green-900 text-white rounded-xl text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 transition"
                  >
                    {loading && <Loader2 size={12} className="animate-spin" />}
                    Create
                  </button>
                </div>
                <p className="text-[10px] text-gray-400">
                  {otpSent
                    ? `OTP sent to ${form.phone}`
                    : "Click 'Send OTP' to verify mobile"}
                </p>
              </div>

              {error && (
                <div className="p-2.5 rounded-xl text-xs text-red-600 bg-red-50 border border-red-200 flex items-center gap-1.5">
                  <AlertTriangle size={13} />
                  <span>{error}</span>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}