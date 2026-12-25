import { formatPhoneNumber } from "@/utils/commonfunctions";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  Phone,
  User,
  Wallet,
  Landmark,
  IndianRupee,
  MapPin,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { GetbaseUrl_Url } from "../../api/Urls";
import { getDeviceDiagnosticsInfo } from "../../utils/deviceInfo";

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const g4 = (n) => Number(n || 0).toFixed(4);

const inputCls =
  "h-10 w-full rounded-xl border border-gray-200 bg-gray-50/80 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600 focus:bg-white transition";
const readonlyCls =
  "h-10 w-full rounded-xl border border-gray-200 bg-gray-100/90 px-3 text-sm text-gray-500 cursor-not-allowed select-none font-medium";

const emptyCustomer = {
  id: null,
  customerId: "",
  fullName: "",
  phoneNumber: "",
  address: "",
  verified: false,
};

// ─────────────────────────────────────────────────────────────────────────────
// SHARED COMPONENTS (same look as NewOrderPage)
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

// Live SELL rate ticker (same look as the New Order page)
function RateTicker({ rates, loading }) {
  if (loading && !rates) {
    return (
      <div className="w-full bg-green-50 border-b border-green-100 py-2 px-4 flex items-center justify-center gap-2 text-xs text-green-800 font-medium">
        <Loader2 size={13} className="animate-spin" /> Fetching live sell
        rates…
      </div>
    );
  }
  if (!rates) return null;

  const items = [
    ...Object.entries(rates.gold || {}).map(([carat, value]) => ({
      label: `${carat} GOLD`,
      value,
    })),
    { label: "SILVER", value: rates.silver },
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

// Selectable wallet tile
function WalletTile({ icon, label, data, active, deductGrams, onClick }) {
  const after = data.grams - deductGrams;
  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-xl border cursor-pointer transition-all ${
        active
          ? "border-green-700 bg-green-50/70 ring-1 ring-green-600/30 shadow-sm"
          : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <p className="font-bold text-xs text-gray-800">
          {icon} {label}
        </p>
        {active && (
          <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full text-white bg-green-700">
            SELLING
          </span>
        )}
      </div>
      <p className="text-xl font-bold text-gray-900">{g4(data.grams)} g</p>
      <p className="text-[11px] text-gray-500 mt-0.5">
        ₹{fmt(data.value)} at ₹{fmt(data.sellRate)}/g
      </p>
      {active && deductGrams > 0 && (
        <p
          className={`mt-2 pt-2 border-t border-gray-100 text-[11px] font-semibold ${
            after < 0 ? "text-red-600" : "text-amber-700"
          }`}
        >
          − {g4(deductGrams)} g → balance {g4(after)} g
        </p>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function SellOrderPage() {
  const [customer, setCustomer] = useState(emptyCustomer);
  const [mobileInput, setMobileInput] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [lookupNote, setLookupNote] = useState(null);

  const [wallet, setWallet] = useState(null);
  const [walletLoading, setWalletLoading] = useState(false);

  const [metal, setMetal] = useState("gold");
  const [calcMode, setCalcMode] = useState("amount");
  const [inputValue, setInputValue] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState(null);

  // ── live sell rates (ticker), refreshed every minute ──
  const [rates, setRates] = useState(null);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [showBankForm, setShowBankForm] = useState(false);
const [bankForm, setBankForm] = useState({
  holder: "", ifsc: "", account: "", confirm: "",
});
const [bankSubmitting, setBankSubmitting] = useState(false);

const [bankVerify, setBankVerify] = useState(null); // { bank_details, customer_name, is_update_enabled, error_message }
const [bankVerifying, setBankVerifying] = useState(false);

  const fetchRates = useCallback(async () => {
    setRatesLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("sell-rates"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const json = await res.json();
      if (!res.ok) throw new Error();
      setRates(json.data);
    } catch {
      toast.error("Could not fetch live rates");
    } finally {
      setRatesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
    const id = setInterval(fetchRates, 60_000);
    return () => clearInterval(id);
  }, [fetchRates]);

  // ── customer search ──
  useEffect(() => {
    const term = mobileInput.trim();
    if (customer.verified || term.length < 2) {
      setResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const token = localStorage.getItem("token");
        const res = await fetch(
          `${GetbaseUrl_Url("user")}?query=${encodeURIComponent(term)}`,
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        const json = await res.json();
        if (!res.ok) throw new Error();
        const users = Array.isArray(json?.users)
          ? json.users
          : json?.users
            ? [json.users]
            : [];
        setResults(users.filter(Boolean));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [mobileInput, customer.verified]);

  // ── wallet + sell rules ──
  const loadWallet = useCallback(async (userId) => {
    setWalletLoading(true);
    try {
      const res = await fetch(GetbaseUrl_Url("sell-condition"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Could not load wallet");
      setWallet(json.data);
    } catch (err) {
      setWallet(null);
      toast.error(err.message);
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const handleCustomerSelect = (u) => {
    const phone = String(u.phoneNumber || "").replace(/\D/g, "");
    setCustomer({
      id: u.id ?? null,
      customerId: u.customerId ?? "",
      fullName: u.fullName ?? u.userName ?? "",
      phoneNumber: phone,
      address: u.address?.address || "",
      verified: true,
    });
    setMobileInput(phone || u.customerId || u.fullName || "");
    setResults([]);
    setLookupNote({
      tone: "success",
      text: `Matched: ${u.customerId || u.fullName || "Customer"}`,
    });
    setInputValue("");
    setOrderResult(null);
    loadWallet(u.id);
  };

  const handleBankSave = async () => {
  if (!bankForm.holder.trim()) return toast.error("Account holder name is required");
  if (!bankForm.ifsc.trim()) return toast.error("IFSC code is required");
  if (!bankForm.account.trim()) return toast.error("Account number is required");
  if (bankForm.account !== bankForm.confirm) return toast.error("Account numbers do not match");

  setBankSubmitting(true);
  try {
    const res = await fetch(GetbaseUrl_Url("app-update-bank-details"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: customer.id,
        bank_acount_holder_name: bankForm.holder,
        bank_ifsc_code: bankForm.ifsc,
        bank_account_number: bankForm.account,
        bank_account_number_confim: bankForm.confirm,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.message || "Failed to save bank details");
    toast.success("Bank details saved successfully");
    setShowBankForm(false);
    setBankForm({ holder: "", ifsc: "", account: "", confirm: "" });
    loadWallet(customer.id); // ✅ refresh wallet so hasBank becomes true
  } catch (err) {
    toast.error(err.message);
  } finally {
    setBankSubmitting(false);
  }
};

useEffect(() => {
  if (bankVerify?.customer_name) {
    setBankForm((p) => ({ ...p, holder: bankVerify.customer_name }));
  }
}, [bankVerify]);

const handleVerifyIfsc = async () => {
  if (!bankForm.ifsc.trim() || !bankForm.account.trim()) return;
  setBankVerifying(true);
  setBankVerify(null);
  try {
    const token = localStorage.getItem("token"); // ✅ add token
    const res = await fetch(GetbaseUrl_Url("get-ifsc-code"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}), // ✅
      },
      body: JSON.stringify({
        user_id: customer.id,
        ifsc_code: bankForm.ifsc,
        account_number: bankForm.account,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || "Verification failed");
    setBankVerify(json.data);
  } catch (err) {
    toast.error(err.message);
  } finally {
    setBankVerifying(false);
  }
};

  const clearCustomer = () => {
    setCustomer(emptyCustomer);
    setWallet(null);
    setLookupNote(null);
    setInputValue("");
  };

  // ── calc + validation (mirrors /sell-create) ──
  const side = wallet?.[metal];
  const rate = side?.sellRate || 0;
  const metalLabel = metal === "gold" ? "Gold" : "Silver";

  const calc = useMemo(() => {
    const v = parseFloat(inputValue) || 0;
    if (!v || !rate) return { grams: 0, amount: 0 };
    if (calcMode === "amount")
      return { grams: parseFloat((v / rate).toFixed(4)), amount: Math.round(v) };
    const grams = parseFloat(v.toFixed(4));
    return { grams, amount: Math.round(grams * rate) };
  }, [inputValue, calcMode, rate]);

  const error = useMemo(() => {
    if (!side || !calc.grams) return null;
    if (calc.grams > side.grams)
      return `Exceeds wallet balance (${g4(side.grams)} g)`;
    const r = side.rules;
    if (calcMode === "amount") {
      if (r.minAmount > 0 && calc.amount < r.minAmount)
        return `Minimum sell amount is ₹${fmt(r.minAmount)}`;
      if (r.maxAmount > 0 && calc.amount > r.maxAmount)
        return `Maximum sell amount is ₹${fmt(r.maxAmount)}`;
    } else {
      if (r.minWeight > 0 && calc.grams < r.minWeight)
        return `Minimum sell weight is ${r.minWeight} g`;
      if (r.maxWeight > 0 && calc.grams > r.maxWeight)
        return `Maximum sell weight is ${r.maxWeight} g`;
    }
    return null;
  }, [side, calc, calcMode]);

  const canSubmit =
    customer.verified &&
    wallet?.bank.hasBank &&
    calc.grams > 0 &&
    !error &&
    !submitting;

  const handleSubmit = async () => {
    if (!customer.verified) return toast.error("Please select a customer");
    if (!wallet?.bank.hasBank)
      return toast.error("Customer has no bank account details");
    if (!calc.grams) return toast.error("Please enter an amount or grams");
    if (error) return toast.error(error);

    setSubmitting(true);
    setOrderResult(null);
    try {
      const payload = {
        user_id: customer.id,
        metal_type: metal,
        notes: notes || null,
        device_diagnostics_info: getDeviceDiagnosticsInfo(),
        ...(calcMode === "amount"
          ? { amount: calc.amount }
          : { grams: calc.grams }),
      };
      const res = await fetch(GetbaseUrl_Url("sell-create"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok)
        throw new Error(
          json.message || json.errors?.join(", ") || "Sell order failed",
        );

      setOrderResult(json.data);
      toast.success(`Sell order ${json.data.order.orderNo} created`);
      setInputValue("");
      setNotes("");
      loadWallet(customer.id); // refresh so the debited balance shows
    } catch (err) {
      toast.error(err.message || "Could not create sell order");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setOrderResult(null);
    setMobileInput("");
    clearCustomer();
    setNotes("");
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-900 font-sans pb-24">
      {/* Live Sell Rates Ticker */}
      <RateTicker rates={rates} loading={ratesLoading} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* ── Success Notice ── */}
        {orderResult && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-emerald-600 text-white">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <p className="font-bold text-emerald-950 text-sm">
                  Sell order{" "}
                  <span className="underline">{orderResult.order.orderNo}</span>{" "}
                  created
                </p>
                <p className="text-xs text-emerald-800/80 mt-0.5">
                  {g4(orderResult.sellGrams)}g {orderResult.order.metalType} @ ₹
                  {fmt(orderResult.liveRate)}/g · Payout ₹
                  {fmt(orderResult.sellAmount)} · Wallet now{" "}
                  {g4(orderResult.walletBalanceAfter)}g · Payout pending
                  approval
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

        {/* ── ROW 1: Customer Details + Wallet Detail ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Customer Details */}
          <div className="lg:col-span-5">
            <SectionCard
              title="Customer Details"
              subtitle="Search existing customer"
              icon={User}
            >
              <div className="space-y-4">
                <Field label="Search Customer" required>
                  <div className="relative">
                    <Phone
                      size={14}
                      className="absolute left-3 top-3 text-gray-400"
                    />
                    <input
                      className={`${inputCls} pl-8`}
                      type="search"
                      value={mobileInput}
                      onChange={(e) => {
                        setMobileInput(e.target.value);
                        setLookupNote(null);
                        if (customer.id) clearCustomer();
                      }}
                      placeholder="Search by mobile, name, or customer ID"
                    />
                    {searching && (
                      <Loader2
                        size={14}
                        className="animate-spin absolute right-3 top-3 text-green-700"
                      />
                    )}
                    {!searching && results.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                        {results.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleCustomerSelect(u)}
                            className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left transition hover:bg-gray-50 last:border-b-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-gray-800">
                                {u.fullName || u.userName || "Customer"}
                              </p>
                              <p className="text-[11px] text-gray-500">
                                {u.customerId || "Customer ID not available"}
                              </p>
                            </div>
                            <p className="shrink-0 text-xs font-medium text-gray-700">
                              {formatPhoneNumber(u) || "No mobile"}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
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
                  <div className="p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border bg-emerald-50 text-emerald-800 border-emerald-200">
                    <CheckCircle2 size={14} />
                    <span>{lookupNote.text}</span>
                  </div>
                )}
              </div>
            </SectionCard>
          </div>

          {/* Wallet Detail */}
          <div className="lg:col-span-7">
            <SectionCard
              title="Customer Wallet Detail"
              subtitle="Pending sells are already deducted. Pick the metal to sell."
              icon={Wallet}
              rightAction={
                walletLoading && wallet ? (
                  <Loader2 size={14} className="animate-spin text-green-700" />
                ) : null
              }
            >
              {!customer.verified ? (
                <div className="text-center py-8 text-xs text-gray-400">
                  Select a customer to see their gold and silver wallet.
                </div>
              ) : walletLoading && !wallet ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-gray-400">
                  <Loader2 size={15} className="animate-spin text-green-700" />
                  Loading wallet…
                </div>
              ) : wallet ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <WalletTile
                      icon="🥇"
                      label="Gold Wallet"
                      data={wallet.gold}
                      active={metal === "gold"}
                      deductGrams={metal === "gold" ? calc.grams : 0}
                      onClick={() => {
                        setMetal("gold");
                        setInputValue("");
                      }}
                    />
                    <WalletTile
                      icon="🥈"
                      label="Silver Wallet"
                      data={wallet.silver}
                      active={metal === "silver"}
                      deductGrams={metal === "silver" ? calc.grams : 0}
                      onClick={() => {
                        setMetal("silver");
                        setInputValue("");
                      }}
                    />
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      wallet.bank.hasBank
                        ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                        : "bg-red-50 border-red-200 text-red-700"
                    }`}
                  >
                    <Landmark size={14} className="shrink-0" />
                   {wallet.bank.hasBank ? (
  <div className="p-3 rounded-xl border text-xs flex items-center gap-2 bg-emerald-50/80 border-emerald-200 text-emerald-900">
    <Landmark size={14} className="shrink-0" />
    <span>
      Payout to <strong>{wallet.bank.accountHolder}</strong> ·{" "}
      {wallet.bank.bankName || "Bank"} · {wallet.bank.accountNumber} · {wallet.bank.ifsc}
    </span>
  </div>
) : (
  <div className="space-y-3">
    <div className="p-3 rounded-xl border text-xs flex items-center justify-between gap-2 bg-red-50 border-red-200 text-red-700">
      <div className="flex items-center gap-2">
        <Landmark size={14} className="shrink-0" />
        <span>No bank account on file. Add bank details before creating a sell order.</span>
      </div>
      <button
        type="button"
        onClick={() => setShowBankForm((p) => !p)}
        className="shrink-0 px-3 py-1 rounded-lg bg-red-700 text-white text-[11px] font-bold hover:bg-red-800 transition"
      >
        {showBankForm ? "Cancel" : "Add Bank"}
      </button>
    </div>

   {showBankForm && (
  <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/60 space-y-3">
    <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">Add Bank Details</p>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Account Holder Name" required>
        <input
          className={inputCls}
          value={bankForm.holder}
          onChange={(e) => setBankForm((p) => ({ ...p, holder: e.target.value }))}
          placeholder="Full name as per bank"
        />
      </Field>

      <Field label="IFSC Code" required>
        <input
          className={inputCls}
          value={bankForm.ifsc}
          onChange={(e) => {
            setBankForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }));
            setBankVerify(null);
          }}
          placeholder="e.g. SBIN0001234"
        />
      </Field>

      <Field label="Account Number" required>
        <input
          className={inputCls}
          type="password"
          value={bankForm.account}
          onChange={(e) => {
            setBankForm((p) => ({ ...p, account: e.target.value }));
            setBankVerify(null);
          }}
          placeholder="Account number"
        />
      </Field>

      <Field label="Confirm Account Number" required>
        <input
          className={inputCls}
          value={bankForm.confirm}
          onChange={(e) => setBankForm((p) => ({ ...p, confirm: e.target.value }))}
          placeholder="Re-enter account number"
        />
      </Field>
    </div>

    {/* ── Verify IFSC button ── */}
    <button
      type="button"
      onClick={handleVerifyIfsc}
      disabled={!bankForm.ifsc.trim() || !bankForm.account.trim() || bankVerifying}
      className="w-full h-9 rounded-xl border border-green-700 text-green-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-green-50 transition disabled:opacity-40"
    >
      {bankVerifying
        ? <><Loader2 size={13} className="animate-spin" /> Verifying…</>
        : <><CheckCircle2 size={13} /> Verify IFSC & Account</>
      }
    </button>

    {/* ── Verify result ── */}
    {bankVerify && (
      <div className={`p-3 rounded-xl border text-xs space-y-1 ${
        bankVerify.is_update_enabled
          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
          : "bg-red-50 border-red-200 text-red-700"
      }`}>
        {bankVerify.bank_details && (
          <p><span className="font-semibold">Bank:</span> {bankVerify.bank_details}</p>
        )}
        {bankVerify.customer_name && (
          <p><span className="font-semibold">Account Holder:</span> {bankVerify.customer_name}</p>
        )}
        {bankVerify.error_message && (
          <p className="flex items-center gap-1 font-semibold">
            <AlertTriangle size={12} /> {bankVerify.error_message}
          </p>
        )}
        {bankVerify.notes && (
          <p className="text-gray-500 mt-1">{bankVerify.notes}</p>
        )}
      </div>
    )}

    {/* ── Save button — only enabled when verified ── */}
    <button
      type="button"
      onClick={handleBankSave}
      disabled={bankSubmitting || !bankVerify?.is_update_enabled}
      className="w-full h-10 rounded-xl bg-green-800 hover:bg-green-900 text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {bankSubmitting
        ? <Loader2 size={15} className="animate-spin" />
        : <Landmark size={15} />
      }
      Save Bank Details
    </button>
  </div>
)}
  </div>
)}
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-xs text-red-500">
                  Could not load wallet. Re-select the customer to retry.
                </div>
              )}
            </SectionCard>
          </div>
        </div>

        {/* ── ROW 2: Payment & Execution ── */}
        <SectionCard
          title="Payment & Execution"
          subtitle={`Sell ${metalLabel.toLowerCase()} from wallet & finalize order`}
          icon={IndianRupee}
          rightAction={
            side && (
              <span className="text-[11px] font-semibold text-green-800 bg-green-100/70 border border-green-200 px-2.5 py-1 rounded-lg">
                {metalLabel} sell rate ₹{fmt(rate)}/g
              </span>
            )
          }
        >
          {!customer.verified || !wallet ? (
            <div className="text-center py-6 text-xs text-gray-400">
              Select a customer to enter the sell amount.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Left — input */}
              <div className="space-y-4">
                <Field label="Metal">
                  <PillToggle
                    options={[
                      { value: "gold", label: "🥇 Gold" },
                      { value: "silver", label: "🥈 Silver" },
                    ]}
                    value={metal}
                    onChange={(v) => {
                      setMetal(v);
                      setInputValue("");
                    }}
                  />
                </Field>

                <Field label="Sell By">
                  <PillToggle
                    options={[
                      { value: "amount", label: "Amount (₹)" },
                      { value: "grams", label: "Weight (g)" },
                    ]}
                    value={calcMode}
                    onChange={(m) => {
                      setCalcMode(m);
                      setInputValue("");
                    }}
                  />
                </Field>

                {(() => {
                  const r = side.rules;
                  const [lo, hi] =
                    calcMode === "amount"
                      ? [r.minAmount, r.maxAmount]
                      : [r.minWeight, r.maxWeight];
                  if (!lo && !hi) return null;
                  const f = (n) =>
                    calcMode === "amount" ? `₹${fmt(n)}` : `${Number(n).toFixed(3)}g`;
                  return (
                    <div className="text-[11px] text-gray-500 bg-gray-50 border border-gray-200/80 px-3 py-2 rounded-xl flex items-center justify-between">
                      <span>Allowed range</span>
                      <span className="font-bold text-green-900">
                        {lo ? f(lo) : "No min"} – {hi ? f(hi) : "No limit"}
                      </span>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 gap-3">
                  <Field
                    label={
                      calcMode === "amount"
                        ? "Enter Amount (₹)"
                        : "Enter Weight (Grams)"
                    }
                    required
                    error={error}
                  >
                    <input
                      className={`${inputCls} ${error ? "border-red-400 bg-red-50/50" : ""}`}
                      type="number"
                      min="0"
                      step={calcMode === "amount" ? "1" : "0.0001"}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder={calcMode === "amount" ? "0" : "0.0000"}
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
                        calc.grams
                          ? calcMode === "amount"
                            ? `${g4(calc.grams)} g`
                            : `₹${fmt(calc.amount)}`
                          : ""
                      }
                      placeholder={calcMode === "amount" ? "0.0000 g" : "₹0.00"}
                    />
                  </Field>
                </div>

                <Field label="Order Notes">
                  <input
                    className={inputCls}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional remarks or customer note"
                  />
                </Field>
              </div>

              {/* Right — summary + submit */}
              <div className="space-y-4">
                <div className="border border-gray-200/90 rounded-xl overflow-hidden text-xs">
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 text-gray-500">
                    <span>Wallet Balance</span>
                    <span className="font-bold text-gray-800">
                      {g4(side.grams)} g
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 text-gray-500">
                    <span>Sell Rate</span>
                    <span className="font-bold text-gray-800">
                      ₹{fmt(rate)}/g
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 border-b border-gray-100 text-gray-500">
                    <span>Wallet Debit</span>
                    <span className="font-bold text-gray-800">
                      {g4(calc.grams)} g
                    </span>
                  </div>
                  <div
                    className={`flex justify-between px-3.5 py-2 border-b border-gray-100 ${
                      side.grams - calc.grams < 0
                        ? "bg-red-50 text-red-700"
                        : "text-gray-500"
                    }`}
                  >
                    <span>Balance After Sell</span>
                    <span className="font-bold">
                      {g4(side.grams - calc.grams)} g
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5 bg-emerald-50/80 text-emerald-950 font-bold text-sm">
                    <span>Total Payout</span>
                    <span>₹{fmt(calc.amount)}</span>
                  </div>
                </div>

                <p className="text-[11px] text-gray-400">
                  The wallet is debited now. The payout stays pending until it
                  is approved in withdrawals.
                </p>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  className="w-full h-11 rounded-xl bg-green-800 hover:bg-green-900 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {submitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}
                  <span>Create Sell Order (₹{fmt(calc.amount)})</span>
                </button>
              </div>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}