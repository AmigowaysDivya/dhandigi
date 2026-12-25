import {
  formatPhoneNumber,
  formatSystemDate,
} from "@/utils/commonfunctions";

import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Eye, Download, Search, Loader2, AlertTriangle, ChevronLeft, ChevronRight, Grid3x3,
} from "lucide-react";
import { Badge } from "@/shared/ui/components";
import { fetchOrders } from "@/features/digigold/api/ordersApi";

function formatMoney(n, opts = {}) {
  const num = Number(n) || 0;
  return num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2, ...opts });
}

function formatDateTime(d) { return formatSystemDate(d, "—"); }


const PAYMENT_TYPES = ["Upi", "Card", "NetBanking", "Cash", "Admin-Order"];

function FilterBar({ filters, onChange, onSubmit }) {
  const set = (patch) => onChange({ ...filters, ...patch });

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end px-5 pt-5 pb-4">
      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">Metal</label>
        <select
          value={filters.metal}
          onChange={(e) => set({ metal: e.target.value })}
          className="w-full h-10 px-3 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--gold)]/40"
        >
          <option value="">Choose</option>
          <option value="gold">Gold</option>
          <option value="silver">Silver</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">Payment Type</label>
        <select
          value={filters.payment_type}
          onChange={(e) => set({ payment_type: e.target.value })}
          className="w-full h-10 px-3 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--gold)]/40"
        >
          <option value="">All</option>
          {PAYMENT_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">From Date</label>
        <input
          type="date"
          value={filters.from}
          onChange={(e) => set({ from: e.target.value })}
          className="w-full h-10 px-3 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--gold)]/40"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-muted-foreground mb-1.5">To Date</label>
        <input
          type="date"
          value={filters.to}
          onChange={(e) => set({ to: e.target.value })}
          className="w-full h-10 px-3 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--gold)]/40"
        />
      </div>
      <button
        onClick={onSubmit}
        className="h-10 px-5 rounded-lg text-sm font-medium bg-gradient-to-br from-[var(--gold-soft)] to-[var(--gold-deep)] text-[var(--sidebar)] gold-ring"
      >
        Submit
      </button>
    </div>
  );
}

/* ---------- cell renderers ---------- */

function OrderDetailsCell({ o }) {
  return (
    <div className="text-sm leading-6">
      <div><span className="text-muted-foreground">Order No :</span> <span className="font-medium">{o.orderNo}</span></div>
      <div><span className="text-muted-foreground">Plan :</span> {o.planName}</div>
      <div><span className="text-muted-foreground">Metal :</span> {o.metalType === "gold" ? "Gold" : "Silver"}</div>
      <div><span className="text-muted-foreground">Rate :</span> ₹{formatMoney(o.goldRate)}/g · <span className="text-muted-foreground">Gm :</span> {o.goldGrams}g</div>
      <div className="text-xs text-muted-foreground">Date : {formatDateTime(o.orderDate)}</div>
    </div>
  );
}

function CustomerDetailsCell({ c }) {
  return (
    <div className="text-sm leading-6">
      <div className="font-medium">{c.name}</div>
      <div className="text-muted-foreground">ID : {c.code}</div>
      {formatPhoneNumber(c) && <div className="text-muted-foreground">Mobile : {formatPhoneNumber(c)}</div>}
      {c.email && <div className="text-muted-foreground">Email : {c.email}</div>}
    </div>
  );
}

function PaymentDetailsCell({ o }) {
  return (
    <div className="text-sm leading-6">
      <div><span className="text-muted-foreground">Amount :</span> {formatMoney(o.amount, { minimumFractionDigits: 2 })}</div>
      <div><span className="text-muted-foreground">Payment :</span> {o.paymentType}</div>
      <div className="text-xs text-muted-foreground">Txn ID : {o.txnId || "—"}</div>
      {o.orderType === "sip" && o.sipInstallmentNo && (
        <div className="text-xs text-muted-foreground">Installment : {o.sipInstallmentNo} / {o.sipTotalInstallments}</div>
      )}
    </div>
  );
}

function StatusDetailsCell({ o }) {
  const paymentTone = o.paymentStatus === "success" ? "success" : o.paymentStatus === "failed" ? "warn" : "info";
  const orderTone = o.orderStatus === "paid" ? "success" : o.orderStatus === "cancelled" ? "warn" : "muted";
  return (
    <div className="text-sm leading-7 space-y-1">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Payment :</span>
        <Badge tone={paymentTone}>{o.paymentStatus[0].toUpperCase() + o.paymentStatus.slice(1)}</Badge>
      </div>
      <div><span className="text-muted-foreground">Order :</span> <span className="capitalize">{o.orderStatus}</span></div>
    </div>
  );
}

/* ---------- main page ---------- */

const PAGE_SIZES = [10, 25, 50, 100];

export function OrdersListPage({ orderType, title }) {
  const [filters, setFilters] = useState({ metal: "", payment_type: "", from: "", to: "" });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchOrders({ type: orderType, ...appliedFilters, search, page, limit })
      .then((res) => {
        setRows(res.data);
        setPagination(res.pagination);
      })
      .catch((err) => setError(err.message || "Could not load orders."))
      .finally(() => setLoading(false));
  }, [orderType, appliedFilters, search, page, limit]);

  useEffect(() => { load(); }, [load]);

  // debounce free-text search
  useEffect(() => {
    const t = setTimeout(() => setPage(1), 300);
    return () => clearTimeout(t);
  }, [search]);

  const handleSubmit = () => {
    setAppliedFilters(filters);
    setPage(1);
  };

  return (
    <>
      <div className="rounded-2xl overflow-hidden border border-border">
        <div className="bg-[var(--sidebar)] text-white px-5 py-3 flex items-center gap-2">
          <Grid3x3 className="size-4 text-[var(--gold)]" />
          <span className="text-sm font-semibold tracking-wide uppercase">{title}</span>
        </div>

        <div className="bg-card">
          <FilterBar filters={filters} onChange={setFilters} onSubmit={handleSubmit} />

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="h-9 pl-9 pr-3 rounded-lg bg-background border border-border text-sm w-56 focus:outline-none focus:ring-2 focus:ring-[color:var(--gold)]/40"
              />
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              Show
              <select
                value={limit}
                onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                className="h-9 px-2 rounded-lg bg-background border border-border text-sm focus:outline-none"
              >
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              entries
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-[var(--destructive)] px-5 pb-4">
              <AlertTriangle className="size-4" /> {error}
              <button onClick={load} className="underline">Try again</button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground px-5 pb-8">
              <Loader2 className="size-4 animate-spin" /> Loading orders…
            </div>
          ) : rows.length === 0 ? (
            <div className="text-sm text-muted-foreground px-5 pb-8">No orders found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground border-t border-border">
                    <th className="px-5 py-3 font-medium">S No</th>
                    <th className="px-3 py-3 font-medium">Order Details</th>
                    <th className="px-3 py-3 font-medium">Customer Details</th>
                    <th className="px-3 py-3 font-medium">Billing Address</th>
                    <th className="px-3 py-3 font-medium">Payment Details</th>
                    <th className="px-3 py-3 font-medium">Status Details</th>
                    <th className="px-3 py-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o, i) => (
                    <tr key={o.id} className="border-t border-border hover:bg-accent/40 transition align-top">
                      <td className="px-5 py-3 text-muted-foreground">{(page - 1) * limit + i + 1}</td>
                      <td className="px-3 py-3"><OrderDetailsCell o={o} /></td>
                      <td className="px-3 py-3"><CustomerDetailsCell c={o.customer} /></td>
                      <td className="px-3 py-3 text-muted-foreground max-w-[180px]">{o.customer.billingAddress || "—"}</td>
                      <td className="px-3 py-3"><PaymentDetailsCell o={o} /></td>
                      <td className="px-3 py-3"><StatusDetailsCell o={o} /></td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <button title="View" className="hover:text-[var(--gold)]"><Eye className="size-4" /></button>
                          <button title="Download" className="hover:text-[var(--gold)]"><Download className="size-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between px-5 py-4 border-t border-border text-sm text-muted-foreground">
            <div>
              {pagination.total === 0
                ? "0 entries"
                : `Showing ${(page - 1) * limit + 1}–${Math.min(page * limit, pagination.total)} of ${pagination.total} entries`}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                className="size-8 grid place-items-center rounded-lg border border-border disabled:opacity-40 hover:bg-accent/40"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="px-2">Page {page} of {pagination.totalPages}</span>
              <button
                onClick={() => setPage((p) => Math.min(p + 1, pagination.totalPages))}
                disabled={page >= pagination.totalPages}
                className="size-8 grid place-items-center rounded-lg border border-border disabled:opacity-40 hover:bg-accent/40"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export function SaveOrdersListPage() {
  return <OrdersListPage orderType="save" title="Save Gold Order List" />;
}

export function SipOrdersListPage() {
  return <OrdersListPage orderType="sip" title="SIP Gold Order List" />;
}
