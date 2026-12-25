import { formatSystemDate } from "@/utils/commonfunctions";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Eye, Search, ChevronLeft, ChevronRight, X, Printer,
  User, FileText, AlertCircle, CheckCircle, Clock,
  Send, ShieldCheck, Pencil, Save, IndianRupee,
} from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

/* ── helpers ─────────────────────────────────────────────── */
const fmtAmt = (v) =>
  v != null ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2 })}` : "—";

const statusStyle = (s = "") => {
  if (s === "Closed") return "bg-emerald-50 text-emerald-700 border border-emerald-200";
  return "bg-amber-50 text-amber-700 border border-amber-200";
};

/* ── Print Slip ──────────────────────────────────────────── */
function printSlip(detail) {
  const win = window.open("", "_blank", "width=600,height=700");
  win.document.write(`
    <html>
    <head>
      <title>Chit Closing Slip — ${detail.slip_no}</title>
      <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { font-family: 'Segoe UI', sans-serif; padding: 32px; color: #1a1a1a; font-size: 13px; }
        .header { text-align: center; border-bottom: 2px solid #166534; padding-bottom: 16px; margin-bottom: 20px; }
        .header h1 { font-size: 20px; font-weight: 700; color: #166534; letter-spacing: -0.5px; }
        .header p  { font-size: 11px; color: #6b7280; margin-top: 4px; }
        .slip-no   { font-size: 12px; font-weight: 600; color: #374151; margin-top: 6px; }
        .section   { margin-bottom: 18px; }
        .section-title { font-size: 10px; font-weight: 700; text-transform: uppercase;
                         letter-spacing: 0.08em; color: #9ca3af; margin-bottom: 8px; }
        .row { display: flex; justify-content: space-between; padding: 5px 0;
               border-bottom: 1px solid #f3f4f6; }
        .row .label { color: #6b7280; }
        .row .value { font-weight: 600; color: #111827; }
        .total-row  { display: flex; justify-content: space-between; padding: 10px 0;
                      border-top: 2px solid #166534; margin-top: 6px; }
        .total-row .label { font-weight: 700; font-size: 14px; color: #166534; }
        .total-row .value { font-weight: 800; font-size: 16px; color: #166534; }
        .deduct .value { color: #dc2626; }
        .badge { display:inline-block; padding: 2px 8px; border-radius: 999px;
                 font-size:10px; font-weight:700; background:#dcfce7; color:#166534; }
        .footer { margin-top: 32px; text-align: center; font-size: 10px; color: #9ca3af; }
        .sig { margin-top: 40px; display: flex; justify-content: space-between; }
        .sig-line { text-align: center; }
        .sig-line div { border-top: 1px solid #374151; width: 140px; padding-top: 4px;
                        font-size: 10px; color: #6b7280; }
        @media print { body { padding: 20px; } }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Chit Closing Slip</h1>
        <div class="slip-no">Slip No: ${detail.slip_no || "—"}</div>
        <p>${formatSystemDate(detail.close_date || new Date(), "-")}</p>
      </div>

      <div class="section">
        <div class="section-title">Customer</div>
        <div class="row"><span class="label">Name</span><span class="value">${detail.customer_name || "—"}</span></div>
        <div class="row"><span class="label">Mobile</span><span class="value">${detail.customer_phone || "—"}</span></div>
        <div class="row"><span class="label">Passbook No.</span><span class="value">${detail.passbook_number || "—"}</span></div>
        <div class="row"><span class="label">Plan</span><span class="value">${detail.plan_name || "—"}</span></div>
      </div>

      <div class="section">
        <div class="section-title">Payment Summary</div>
        <div class="row"><span class="label">Join Date</span><span class="value">${detail.join_date || "—"}</span></div>
        <div class="row"><span class="label">Close Date</span><span class="value">${detail.close_date || "—"}</span></div>
        <div class="row"><span class="label">Installments Paid</span><span class="value">${detail.paid_installments || 0} / ${detail.total_installments || 0}</span></div>
        ${detail.is_early_close ? '<div class="row"><span class="label">Closure Type</span><span class="value" style="color:#dc2626">Early Closure</span></div>' : ""}
      </div>

      <div class="section">
        <div class="section-title">Breakdown</div>
        ${(detail.breakdown || []).map(r => `
          <div class="row ${r.type === "deduct" ? "deduct" : ""}">
            <span class="label">${r.label}</span>
            <span class="value">${r.type === "deduct" ? "− " : ""}${fmtAmt(r.amount)}</span>
          </div>
        `).join("")}
        <div class="total-row">
          <span class="label">Net Closing Amount</span>
          <span class="value">${fmtAmt(detail.net_closing_amount)}</span>
        </div>
      </div>

      <div class="sig">
        <div class="sig-line"><div>Authorised Signatory</div></div>
        <div class="sig-line"><div>Customer Signature</div></div>
      </div>

      <div class="footer">
        This is a computer-generated closing slip. No signature required if digitally verified.
      </div>
    </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 400);
}

/* ── View / Edit Modal ───────────────────────────────────── */
function ClosingModal({ id, onClose, onClosed }) {
  const [detail,      setDetail]      = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [tab,         setTab]         = useState("detail"); // detail | edit | otp
  const [addition,    setAddition]    = useState("0");
  const [deduction,   setDeduction]   = useState("0");
  const [billNo,      setBillNo]      = useState("");
  const [notes,       setNotes]       = useState("");
  const [saving,      setSaving]      = useState(false);
  const [otpSent,     setOtpSent]     = useState(false);
  const [otpVal,      setOtpVal]      = useState("");
  const [sendingOtp,  setSendingOtp]  = useState(false);
  const [approving,   setApproving]   = useState(false);
  const token = localStorage.getItem("token");

  // fetch detail
  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-view"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.text === "Success") {
        setDetail(json.data);
        setAddition(json.data.addition_amount  || "0");
        setDeduction(json.data.deduction_amount || "0");
        setBillNo(json.data.bill_no   || "");
        setNotes(json.data.notes      || "");
      } else toast.error(json.message || "Failed to load");
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [id, token]);

  useEffect(() => { loadDetail(); }, [loadDetail]);

  // save amounts
  const saveAmounts = async () => {
    setSaving(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-update-amounts"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id, addition_amount: addition, deduction_amount: deduction, bill_no: billNo, notes }),
      });
      const json = await res.json();
      if (json.text === "Success") {
        toast.success("Amounts updated");
        await loadDetail();
        setTab("detail");
      } else toast.error(json.message);
    } catch (e) { toast.error(e.message); }
    finally { setSaving(false); }
  };

  // send OTP
  const sendOtp = async () => {
    setSendingOtp(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-send-otp"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.text === "Success") { setOtpSent(true); toast.success(json.message); }
      else toast.error(json.message);
    } catch (e) { toast.error(e.message); }
    finally { setSendingOtp(false); }
  };

  // approve / close
  const approve = async () => {
    if (!otpVal.trim()) { toast.error("Enter OTP"); return; }
    setApproving(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-approve"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ id, otp: otpVal, bill_no: billNo, notes }),
      });
      const json = await res.json();
      if (json.text === "Success") {
        toast.success("Chit closed successfully");
        await loadDetail();
        onClosed?.();
        setTab("detail");
      } else toast.error(json.message);
    } catch (e) { toast.error(e.message); }
    finally { setApproving(false); }
  };

  const isClosed = detail?.status === "Closed";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">

        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
              <FileText size={15} className="text-green-700" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">
                {detail ? `Slip #${detail.slip_no}` : "Closing Request"}
              </h3>
              {detail && (
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusStyle(detail.status)}`}>
                  {detail.status}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {detail && isClosed && (
              <button onClick={() => printSlip(detail)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition">
                <Printer size={13} /> Print Slip
              </button>
            )}
            <button onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Tabs — only show if not closed */}
        {!isClosed && detail && (
          <div className="flex border-b border-gray-100 px-6">
            {[
              { key: "detail", label: "Details", icon: Eye },
              { key: "edit",   label: "Edit Amounts", icon: Pencil },
              { key: "otp",    label: "Close Chit",   icon: ShieldCheck },
            ].map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition ${
                  tab === key
                    ? "border-green-600 text-green-700"
                    : "border-transparent text-gray-400 hover:text-gray-600"
                }`}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <div className="space-y-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-8 bg-gray-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : !detail ? (
            <div className="text-center py-12 text-gray-400 text-sm">Failed to load detail.</div>
          ) : (

            /* ── DETAIL TAB ─────────────────────────────── */
            (tab === "detail" || isClosed) ? (
              <div className="space-y-5">

                {/* Customer + Plan */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Customer</p>
                    <p className="text-sm font-semibold text-gray-800">{detail.customer_name}</p>
                    <p className="text-xs text-gray-500">{detail.customer_phone}</p>
                    <p className="text-xs text-gray-400">{detail.passbook_number}</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Plan</p>
                    <p className="text-sm font-semibold text-gray-800">{detail.plan_name}</p>
                    <p className="text-xs text-gray-500">
                      {detail.paid_installments}/{detail.total_installments} installments
                    </p>
                    {detail.is_early_close && (
                      <span className="inline-flex items-center gap-1 text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                        <AlertCircle size={10} /> Early closure
                      </span>
                    )}
                  </div>
                </div>

                {/* Breakdown */}
                <div className="border border-gray-100 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <p className="text-xs font-semibold text-gray-600">Payment Breakdown</p>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {(detail.breakdown || []).map((row, i) => (
                      <div key={i} className={`flex justify-between px-4 py-2.5 text-sm ${
                        row.type === "total"
                          ? "bg-green-50 font-semibold text-green-800"
                          : row.type === "deduct"
                          ? "text-red-600"
                          : "text-gray-700"
                      }`}>
                        <span>{row.label}</span>
                        <span>{row.type === "deduct" ? "−" : ""} {fmtAmt(row.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Transactions */}
                {detail.transactions?.length > 0 && (
                  <div className="border border-gray-100 rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                      <p className="text-xs font-semibold text-gray-600">Installment History</p>
                      <span className="text-xs text-gray-400">{detail.transactions.length} payments</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-gray-50">
                      {detail.transactions.map((t, i) => (
                        <div key={i} className="flex items-center justify-between px-4 py-2.5 text-xs">
                          <div>
                            <p className="text-gray-700 font-medium">
                              {formatSystemDate(t.paid_date, "-")}
                            </p>
                            <p className="text-gray-400 capitalize">{t.payment_method}</p>
                          </div>
                          <span className="font-semibold text-gray-800">{fmtAmt(t.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                {detail.notes && (
                  <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-xs text-amber-700">
                    <span className="font-semibold">Notes: </span>{detail.notes}
                  </div>
                )}
              </div>

            /* ── EDIT TAB ───────────────────────────────── */
            ) : tab === "edit" ? (
              <div className="space-y-4">
                <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-700">
                  Adjust addition or deduction amounts before closing. Auto-deductions (gift, offer, wastage) are applied separately on closure.
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1.5">Addition Amount</label>
                    <div className="relative">
                      <IndianRupee size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input type="number" value={addition} onChange={e => setAddition(e.target.value)}
                        className="w-full pl-7 pr-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1.5">Deduction Amount</label>
                    <div className="relative">
                      <IndianRupee size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input type="number" value={deduction} onChange={e => setDeduction(e.target.value)}
                        className="w-full pl-7 pr-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
                      />
                    </div>
                  </div>
                </div>

            

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">Notes</label>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400 resize-none"
                    placeholder="Optional notes"
                  />
                </div>

                {/* Preview */}
                <div className="bg-gray-50 rounded-xl p-4 text-sm space-y-1.5">
                  <div className="flex justify-between text-gray-600">
                    <span>Total Paid</span>
                    <span className="font-medium">{fmtAmt(detail.total_paid)}</span>
                  </div>
                  <div className="flex justify-between text-green-700">
                    <span>+ Addition</span>
                    <span className="font-medium">{fmtAmt(addition)}</span>
                  </div>
                  <div className="flex justify-between text-red-600">
                    <span>− Deduction</span>
                    <span className="font-medium">{fmtAmt(deduction)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-gray-900 border-t border-gray-200 pt-2 mt-2">
                    <span>Est. Closing</span>
                    <span>{fmtAmt(Number(detail.total_paid) + Number(addition) - Number(deduction))}</span>
                  </div>
                </div>

                <button onClick={saveAmounts} disabled={saving}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-700 text-white text-sm font-medium hover:bg-green-800 disabled:opacity-60 transition">
                  <Save size={14} />
                  {saving ? "Saving…" : "Save Amounts"}
                </button>
              </div>

            /* ── OTP / CLOSE TAB ────────────────────────── */
            ) : (
              <div className="space-y-5">
                <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-4 text-sm text-amber-800 space-y-1">
                  <p className="font-semibold">Ready to close this chit?</p>
                  <p className="text-xs">An OTP will be sent to the customer's registered mobile. Enter it below to confirm closure.</p>
                </div>

                {/* Summary before close */}
                <div className="border border-gray-100 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <p className="text-xs font-semibold text-gray-600">Final Closing Summary</p>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {[
                      ["Total Paid",      detail.total_paid,         "text-gray-700"],
                      ["+ Addition",      detail.addition_amount,    "text-green-700"],
                      ["− Deduction",     detail.deduction_amount,   "text-red-600"],
                      ["Net Closing",     detail.net_closing_amount, "text-green-800 font-semibold"],
                    ].map(([label, val, cls]) => (
                      <div key={label} className={`flex justify-between px-4 py-2.5 text-sm ${cls}`}>
                        <span>{label}</span>
                        <span>{fmtAmt(val)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* OTP send */}
                {!otpSent ? (
                  <button onClick={sendOtp} disabled={sendingOtp}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-green-600 text-green-700 text-sm font-semibold hover:bg-green-50 disabled:opacity-60 transition">
                    <Send size={14} />
                    {sendingOtp ? "Sending OTP…" : "Send OTP to Customer"}
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 px-3 py-2 rounded-lg">
                      <CheckCircle size={13} /> OTP sent to customer. Valid for 5 minutes.
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1.5">Enter OTP</label>
                      <input
                        value={otpVal}
                        onChange={e => setOtpVal(e.target.value)}
                        maxLength={6}
                        placeholder="6-digit OTP"
                        className="w-full px-4 py-3 text-center text-xl font-bold tracking-[0.4em] border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={sendOtp} disabled={sendingOtp}
                        className="flex-1 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-500 hover:bg-gray-50 disabled:opacity-60 transition">
                        {sendingOtp ? "Resending…" : "Resend OTP"}
                      </button>
                      <button onClick={approve} disabled={approving || !otpVal}
                        className="flex-2 flex-[2] flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:opacity-60 transition">
                        <ShieldCheck size={14} />
                        {approving ? "Closing…" : "Confirm & Close Chit"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main List Page ──────────────────────────────────────── */
export default function ChitClosingList() {
  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(false);
  const [search,     setSearch]     = useState("");
  const [fromDate,   setFromDate]   = useState("");
  const [toDate,     setToDate]     = useState("");
  const [page,       setPage]       = useState(1);
  const [limit,      setLimit]      = useState(10);
  const [modalId,    setModalId]    = useState(null);
  const token = localStorage.getItem("token");

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-list"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ search, from_date: fromDate, to_date: toDate }),
      });
      const json = await res.json();
      if (json.text === "Success") setItems(json.data || []);
      else toast.error(json.message || "Failed to fetch");
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [search, fromDate, toDate, token]);

  useEffect(() => { fetchList(); }, [fetchList]);
  useEffect(() => { setPage(1); }, [search, fromDate, toDate]);

  const paginated   = items.slice((page - 1) * limit, page * limit);
  const totalPages  = Math.ceil(items.length / limit) || 1;

  const clearFilters = () => { setSearch(""); setFromDate(""); setToDate(""); };

  return (
    <>

      {/* Modal */}
      {modalId && (
        <ClosingModal
          id={modalId}
          onClose={() => setModalId(null)}
          onClosed={fetchList}
        />
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-green-800">Chit Closing Requests</h2>
          <p className="text-sm text-gray-400 mt-0.5">Review, edit amounts, verify OTP and close chits</p>
        </div>
        <span className="text-xs text-gray-400 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm">
          {items.length} requests
        </span>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 flex flex-wrap gap-3 items-center shadow-sm">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search name, passbook, slip no…"
            className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
          />
        </div>
        <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 text-gray-500"
        />
        <span className="text-gray-400 text-sm">to</span>
        <input type="date" value={toDate} onChange={e => setToDate(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 text-gray-500"
        />
        {(search || fromDate || toDate) && (
          <button onClick={clearFilters}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-red-500 transition">
            <X size={13} /> Clear
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-xs text-gray-500 uppercase tracking-wide font-semibold">
                <th className="px-4 py-3 text-left w-10">#</th>
                <th className="px-4 py-3 text-left">Slip No</th>
                <th className="px-4 py-3 text-left">Passbook</th>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Plan</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Addition</th>
                <th className="px-4 py-3 text-right">Deduction</th>
                <th className="px-4 py-3 text-right">Net Closing</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    {[...Array(12)].map((_, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-3 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={12} className="text-center py-20">
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <FileText size={32} className="text-gray-200" />
                      <p className="text-sm">No closing requests found.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginated.map((item, i) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition">
                    <td className="px-4 py-3 text-gray-400 text-xs">{(page - 1) * limit + i + 1}</td>
                    <td className="px-4 py-3 font-semibold text-gray-800 text-xs">{item.slip_no}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{item.passbook_number || "—"}</td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-gray-800">{item.customer_name}</p>
                      <p className="text-xs text-gray-400">{item.customer_phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{item.plan_name || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-gray-800">{fmtAmt(item.paid_amount)}</td>
                    <td className="px-4 py-3 text-right text-xs text-green-700">{fmtAmt(item.addition_amount)}</td>
                    <td className="px-4 py-3 text-right text-xs text-red-600">{fmtAmt(item.deduction_amount)}</td>
                    <td className="px-4 py-3 text-right text-xs font-semibold text-gray-900">{fmtAmt(item.net_closing)}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">{item.date}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${statusStyle(item.status)}`}>
                        {item.status === "Closed"
                          ? <CheckCircle size={10} />
                          : <Clock size={10} />}
                        {item.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        {/* View */}
                        <button onClick={() => setModalId(item.id)}
                          title="View Details"
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-500 transition">
                          <Eye size={14} />
                        </button>
                        {/* Edit — only if pending */}
                        {item.status !== "Closed" && (
                          <button onClick={() => { setModalId(item.id); }}
                            title="Edit Amounts"
                            className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-500 transition">
                            <Pencil size={14} />
                          </button>
                        )}
                        {/* Print — only if closed */}
                        {item.status === "Closed" && (
                          <button
                            title="Print Slip"
                            onClick={async () => {
                              // quick fetch for print
                              try {
                                const res  = await fetch(GetbaseUrl_Url("app-chit-closing-view"), {
                                  method:  "POST",
                                  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                                  body:    JSON.stringify({ id: item.id }),
                                });
                                const json = await res.json();
                                if (json.text === "Success") printSlip(json.data);
                                else toast.error("Failed to load slip data");
                              } catch (e) { toast.error(e.message); }
                            }}
                            className="p-1.5 rounded-lg hover:bg-green-50 text-green-600 transition">
                            <Printer size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Rows per page</span>
            <select value={limit} onChange={e => { setLimit(Number(e.target.value)); setPage(1); }}
              className="border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none">
              {[10, 25, 50, 100].map(n => <option key={n}>{n}</option>)}
            </select>
            <span className="text-xs text-gray-400 ml-2">
              {items.length > 0
                ? `${(page - 1) * limit + 1}–${Math.min(page * limit, items.length)} of ${items.length}`
                : "0 results"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 transition">
              <ChevronLeft size={14} />
            </button>
            {[...Array(Math.min(5, totalPages))].map((_, idx) => {
              const pg = totalPages <= 5 ? idx + 1
                : page <= 3 ? idx + 1
                : page >= totalPages - 2 ? totalPages - 4 + idx
                : page - 2 + idx;
              return (
                <button key={pg} onClick={() => setPage(pg)}
                  className={`w-7 h-7 rounded-lg text-xs font-medium transition ${
                    pg === page
                      ? "bg-green-700 text-white"
                      : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                  }`}>
                  {pg}
                </button>
              );
            })}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 transition">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}