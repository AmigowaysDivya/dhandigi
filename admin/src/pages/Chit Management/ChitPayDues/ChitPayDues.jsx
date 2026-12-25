import { useState, useEffect, useCallback } from "react";
import {
  Search, ChevronLeft, ChevronRight, X, Eye,
  CheckCircle, Clock, AlertCircle, TrendingUp,
  IndianRupee, Coins, Calendar, User, FileText,
  ChevronDown, ChevronUp,
} from "lucide-react";
import { GetbaseUrl_Url } from "../../../api/Urls";
import { toast } from "sonner";

/* ── helpers ─────────────────────────────────────────────── */
const fmtAmt = (v) =>
  v != null
    ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`
    : "—";

const fmtWeight = (v) =>
  v != null ? `${Number(v).toFixed(4)} gm` : "—";

const statusConfig = {
  paid:    { label: "Paid",    cls: "bg-emerald-50 text-emerald-700 border border-emerald-200", icon: CheckCircle },
  partial: { label: "Partial", cls: "bg-amber-50 text-amber-700 border border-amber-200",       icon: AlertCircle },
  pending: { label: "Pending", cls: "bg-gray-100 text-gray-500 border border-gray-200",         icon: Clock },
};

const StatusBadge = ({ status }) => {
  const cfg = statusConfig[status] || statusConfig.pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${cfg.cls}`}>
      <Icon size={10} /> {cfg.label}
    </span>
  );
};

/* ── Progress Bar ─────────────────────────────────────────── */
const ProgressBar = ({ percent }) => (
  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
    <div
      className="h-2 rounded-full bg-green-600 transition-all duration-500"
      style={{ width: `${Math.min(100, Number(percent) || 0)}%` }}
    />
  </div>
);

/* ── Summary Cards ────────────────────────────────────────── */
const SummaryCard = ({ label, value, sub, color = "gray" }) => {
  const colors = {
    green:  "bg-emerald-50 border-emerald-100 text-emerald-700",
    red:    "bg-red-50 border-red-100 text-red-700",
    amber:  "bg-amber-50 border-amber-100 text-amber-700",
    gray:   "bg-gray-50 border-gray-100 text-gray-700",
    blue:   "bg-blue-50 border-blue-100 text-blue-700",
  };
  return (
    <div className={`rounded-xl border p-4 ${colors[color]}`}>
      <p className="text-xs font-medium opacity-70 mb-1">{label}</p>
      <p className="text-lg font-bold">{value}</p>
      {sub && <p className="text-xs opacity-60 mt-0.5">{sub}</p>}
    </div>
  );
};

/* ── Installment Detail Modal ─────────────────────────────── */
function InstallmentModal({ userId, orderId, onClose }) {
  const [data,     setData]     = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [expanded, setExpanded] = useState({});
  const token = localStorage.getItem("token");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ user_id: userId });
      if (orderId) params.append("order_id", orderId);

      const res  = await fetch(
        `${GetbaseUrl_Url("app-chit-customer-installment-details")}?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const json = await res.json();
      if (json.text === "Success") setData(json.data);
      else toast.error(json.message || "Failed to load");
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [userId, orderId, token]);

  useEffect(() => { load(); }, [load]);

  const toggleOrder = (id) =>
    setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
              <Coins size={15} className="text-green-700" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">Installment Details</h3>
              <p className="text-xs text-gray-400">Payment progress per order</p>
            </div>
          </div>
          <button onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-32 bg-gray-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : !data?.length ? (
            <div className="text-center py-16 text-gray-400 text-sm">
              <FileText size={32} className="mx-auto mb-2 text-gray-200" />
              No orders found.
            </div>
          ) : (
            data.map((order) => {
              const isOpen = expanded[order.order_id] !== false; // default open
              const s      = order.summary;

              return (
                <div key={order.order_id}
                  className="border border-gray-200 rounded-xl overflow-hidden">

                  {/* Order Header — clickable to collapse */}
                  <button
                    onClick={() => toggleOrder(order.order_id)}
                    className="w-full flex items-center justify-between px-5 py-4 bg-gray-50 hover:bg-gray-100 transition text-left">
                    <div className="flex items-center gap-4">
                      <div>
                        <p className="text-sm font-semibold text-gray-800">
                          {order.passbook_number || `Order #${order.order_id}`}
                        </p>
                        <p className="text-xs text-gray-400">
                          {order.plan_name} · {order.plan_type} · {order.metal_type} {order.purity}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {/* mini progress */}
                      <div className="hidden sm:flex flex-col items-end gap-1 min-w-[120px]">
                        <p className="text-xs text-gray-500">
                          {s.paid_installments}/{s.total_installments} paid
                          ({s.progress_percent}%)
                        </p>
                        <ProgressBar percent={s.progress_percent} />
                      </div>
                      {isOpen
                        ? <ChevronUp size={16} className="text-gray-400 flex-shrink-0" />
                        : <ChevronDown size={16} className="text-gray-400 flex-shrink-0" />}
                    </div>
                  </button>

                  {isOpen && (
                    <>
                      {/* Summary Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-4 border-b border-gray-100">
                        <SummaryCard label="Total Due"       value={fmtAmt(s.total_due)}         color="gray"  />
                        <SummaryCard label="Total Paid"      value={fmtAmt(s.total_paid)}        color="green" sub={`${s.paid_installments} installments`} />
                        <SummaryCard label="Balance"         value={fmtAmt(s.total_balance)}     color="red"   sub={`${s.pending_installments} pending`} />
                        <SummaryCard label="Gold Accumulated" value={fmtWeight(s.total_gold_weight)} color="amber" sub={`@ ₹${Number(order.current_rate).toLocaleString("en-IN")}/gm`} />
                      </div>

                      {/* Progress bar full */}
                      <div className="px-5 py-3 border-b border-gray-100 flex items-center gap-3">
                        <ProgressBar percent={s.progress_percent} />
                        <span className="text-xs font-semibold text-green-700 whitespace-nowrap">
                          {s.progress_percent}%
                        </span>
                        {s.partial_installments > 0 && (
                          <span className="text-xs text-amber-600 whitespace-nowrap">
                            {s.partial_installments} partial
                          </span>
                        )}
                      </div>

                      {/* Installment Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50 border-b border-gray-100">
                            <tr className="text-gray-400 uppercase tracking-wide font-semibold">
                              <th className="px-4 py-2.5 text-left w-8">#</th>
                              <th className="px-4 py-2.5 text-left">Due Date</th>
                              <th className="px-4 py-2.5 text-right">Due Amt</th>
                              <th className="px-4 py-2.5 text-right">Paid Amt</th>
                              <th className="px-4 py-2.5 text-right">Balance</th>
                              <th className="px-4 py-2.5 text-right">Gold Rate</th>
                              <th className="px-4 py-2.5 text-right">Gold Wt</th>
                              <th className="px-4 py-2.5 text-left">Pay Type</th>
                              <th className="px-4 py-2.5 text-left">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {order.installments.map((inst) => (
                              <tr key={inst.installment_no}
                                className={`hover:bg-gray-50/60 transition ${
                                  inst.status === "paid"    ? "bg-emerald-50/30" :
                                  inst.status === "partial" ? "bg-amber-50/30"   : ""
                                }`}>
                                <td className="px-4 py-2.5 text-gray-400">{inst.installment_no}</td>
                                <td className="px-4 py-2.5 text-gray-600 font-medium">
                                  <div className="flex items-center gap-1">
                                    <Calendar size={10} className="text-gray-300" />
                                    {inst.due_date || "—"}
                                  </div>
                                </td>
                                <td className="px-4 py-2.5 text-right text-gray-700 font-medium">
                                  {fmtAmt(inst.due_amount)}
                                </td>
                                <td className={`px-4 py-2.5 text-right font-semibold ${
                                  Number(inst.paid_amount) > 0 ? "text-emerald-700" : "text-gray-300"
                                }`}>
                                  {Number(inst.paid_amount) > 0 ? fmtAmt(inst.paid_amount) : "—"}
                                </td>
                                <td className={`px-4 py-2.5 text-right ${
                                  Number(inst.balance_amount) > 0 ? "text-red-500" : "text-gray-300"
                                }`}>
                                  {Number(inst.balance_amount) > 0 ? fmtAmt(inst.balance_amount) : "—"}
                                </td>
                                <td className="px-4 py-2.5 text-right text-gray-500">
                                  ₹{Number(inst.gold_rate).toLocaleString("en-IN")}
                                </td>
                                <td className="px-4 py-2.5 text-right text-amber-700 font-medium">
                                  {Number(inst.gold_weight) > 0 ? fmtWeight(inst.gold_weight) : "—"}
                                </td>
                                <td className="px-4 py-2.5 text-gray-500 capitalize">
                                  {inst.payment_type || "—"}
                                </td>
                                <td className="px-4 py-2.5">
                                  <StatusBadge status={inst.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          {/* Footer totals */}
                          <tfoot className="border-t-2 border-gray-200 bg-gray-50">
                            <tr className="text-xs font-semibold text-gray-700">
                              <td colSpan={2} className="px-4 py-2.5">Totals</td>
                              <td className="px-4 py-2.5 text-right">{fmtAmt(s.total_due)}</td>
                              <td className="px-4 py-2.5 text-right text-emerald-700">{fmtAmt(s.total_paid)}</td>
                              <td className="px-4 py-2.5 text-right text-red-500">{fmtAmt(s.total_balance)}</td>
                              <td className="px-4 py-2.5 text-right">—</td>
                              <td className="px-4 py-2.5 text-right text-amber-700">{fmtWeight(s.total_gold_weight)}</td>
                              <td colSpan={2} />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Main List Page ──────────────────────────────────────── */
export default function ChitInstallmentDetails() {
  const [customers, setCustomers] = useState([]);
  const [loading,   setLoading]   = useState(false);
  const [search,    setSearch]    = useState("");
  const [page,      setPage]      = useState(1);
  const [limit,     setLimit]     = useState(10);
  const [modal,     setModal]     = useState(null); // { userId, orderId }
  const token = localStorage.getItem("token");

  // Fetch customer list (reuse chit closing list or a deduplicated customer+order list)
  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch(GetbaseUrl_Url("app-chit-closing-list"), {
        method:  "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ search }),
      });
      const json = await res.json();
      if (json.text === "Success") setCustomers(json.data || []);
      else toast.error(json.message || "Failed to fetch");
    } catch (e) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [search, token]);

  useEffect(() => { fetchList(); }, [fetchList]);
  useEffect(() => { setPage(1); }, [search]);

  const paginated  = customers.slice((page - 1) * limit, page * limit);
  const totalPages = Math.ceil(customers.length / limit) || 1;

  return (
    <>

      {/* Modal */}
      {modal && (
        <InstallmentModal
          userId={modal.userId}
          orderId={modal.orderId}
          onClose={() => setModal(null)}
        />
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-green-800">Chit Installment Details</h2>
          <p className="text-sm text-gray-400 mt-0.5">
            View month-wise payment progress, gold weight, and balances per customer
          </p>
        </div>
        <span className="text-xs text-gray-400 bg-white border border-gray-200 px-3 py-1.5 rounded-lg shadow-sm">
          {customers.length} records
        </span>
      </div>

      {/* Filter */}
      <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4 flex flex-wrap gap-3 items-center shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search name, passbook…"
            className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400"
          />
        </div>
        {search && (
          <button onClick={() => setSearch("")}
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
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Passbook</th>
                <th className="px-4 py-3 text-left">Plan</th>
                <th className="px-4 py-3 text-right">Paid Amt</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-center">Installments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i}>
                    {[...Array(8)].map((_, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-3 bg-gray-100 rounded animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-20">
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <FileText size={32} className="text-gray-200" />
                      <p className="text-sm">No records found.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginated.map((item, i) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition">
                    <td className="px-4 py-3 text-gray-400 text-xs">{(page - 1) * limit + i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-green-50 flex items-center justify-center flex-shrink-0">
                          <User size={12} className="text-green-700" />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-gray-800">{item.customer_name}</p>
                          <p className="text-xs text-gray-400">{item.customer_phone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 font-medium">
                      {item.passbook_number || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{item.plan_name || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs font-medium text-emerald-700">
                      {fmtAmt(item.paid_amount)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-red-500">
                      {fmtAmt(item.net_closing ?? (Number(item.paid_amount || 0)))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status === "Closed" ? "paid" : "pending"} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => setModal({ userId: item.customer_id || item.user_id, orderId: item.order_id })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-700 text-xs font-medium hover:bg-green-100 transition">
                        <TrendingUp size={12} />
                        View Progress
                      </button>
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
              {customers.length > 0
                ? `${(page - 1) * limit + 1}–${Math.min(page * limit, customers.length)} of ${customers.length}`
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