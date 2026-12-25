import { formatSystemDate } from "@/utils/commonfunctions";
import { useState, useEffect, useCallback, useRef } from "react";
import { GetbaseUrl_Url } from "../api/Urls"; // adjust path if you move this file
import {
  RefreshCw, TrendingUp, TrendingDown, AlertTriangle, AlertCircle, Info, ChevronRight,
} from "lucide-react";
import { ResponsiveContainer, LineChart, Line, YAxis } from "recharts";

/* ───────────── api ───────────── */
const authHeaders = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` });
export const api = async (path, query) => {
  const res = await fetch(GetbaseUrl_Url(path, query), { headers: authHeaders() });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
};

/* ───────────── config ───────────── */
export const C = {
  green: "#086656", greenSoft: "#e8f3f0", gold: "#b8860b", goldSoft: "#fbf4e2",
  blue: "#2563eb", blueSoft: "#eaf1fe", red: "#c2410c", redSoft: "#fdeee7",
  slate: "#64748b", ink: "#0f172a", line: "#e5e9ef", bg: "#f5f7fa",
};
export const RANGES = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "7 Days"], ["month", "This Month"], ["all", "All Time"]];
export const TYPE_META = { save: { label: "Save", color: C.green }, sip: { label: "SIP", color: C.blue }, buy: { label: "Buy", color: C.gold }, sell: { label: "Sell", color: C.red } };
export const BONUS_LABELS = { offer_bonus: "Offer bonus", referral_bonus: "Referral bonus", welcome_bonus: "Welcome bonus", spin_bonus: "Spin reward", interest: "Interest" };

/* ───────────── formatters ───────────── */
export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const int = (n) => Number(n || 0).toLocaleString("en-IN");
export const compact = (n) => {
  const v = Math.abs(Number(n || 0)), s = n < 0 ? "-" : "";
  if (v >= 1e7) return `${s}₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${s}₹${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${s}₹${(v / 1e3).toFixed(1)}K`;
  return `${s}₹${Math.round(v)}`;
};
export const grams = (n) => `${Number(n || 0).toFixed(3)} g`;
export const when = (d) => formatSystemDate(d, "—");
export const day = (d) => formatSystemDate(d, "—");
export const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1).toLowerCase() : "—");

/* ───────────── small components ───────────── */
export const Card = ({ title, icon: Icon, right, children, flush }) => (
  <section className="dg-card">
    {title && (
      <header className="dg-card-h">
        <div className="dg-card-t">{Icon && <Icon size={15} />}<span>{title}</span></div>
        {right}
      </header>
    )}
    <div className={flush ? "" : "dg-card-b"}>{children}</div>
  </section>
);

export const Delta = ({ value }) => {
  if (value == null || !isFinite(value)) return <span className="dg-delta flat">vs prev. period: n/a</span>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`dg-delta ${up ? "up" : "down"}`}>
      <Icon size={12} /> {Math.abs(value).toFixed(1)}%<em>vs prev. period</em>
    </span>
  );
};

export const Kpi = ({ label, value, sub, delta, icon: Icon, tone, onClick, active }) => (
  <div className={`dg-kpi ${onClick ? "click" : ""} ${active ? "active" : ""}`} onClick={onClick}>
    <div className="dg-kpi-top">
      <span className="dg-kpi-label">{label}</span>
      <span className="dg-kpi-ic" style={{ background: tone.soft, color: tone.fg }}><Icon size={16} /></span>
    </div>
    <div className="dg-kpi-val">{value}</div>
    {delta !== undefined ? <Delta value={delta} /> : <span className="dg-kpi-sub">{sub}</span>}
    {delta !== undefined && sub && <span className="dg-kpi-sub">{sub}</span>}
    {onClick && <span className="dg-kpi-link">View list <ChevronRight size={12} /></span>}
  </div>
);

export const Bar = ({ label, value, total, color, right, onClick, active }) => {
  const pct = total ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className={`dg-bar ${onClick ? "click" : ""} ${active ? "active" : ""}`} onClick={onClick}>
      <div className="dg-bar-h"><span>{label}</span><strong>{right ?? int(value)}</strong></div>
      <div className="dg-bar-t"><div style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  );
};

export const Pill = ({ status }) => {
  const s = String(status || "").toLowerCase();
  const cls = ["success", "paid", "active", "delivered", "completed"].includes(s) ? "ok"
    : ["pending", "processing"].includes(s) ? "warn"
    : ["failed", "cancelled", "canceled", "stopped"].includes(s) ? "bad" : "neutral";
  return <span className={`dg-pill ${cls}`}>{cap(status)}</span>;
};

export const Row = ({ label, value, strong }) => (
  <div className="dg-row"><span>{label}</span><b style={strong ? { color: C.green } : null}>{value}</b></div>
);

export const Empty = ({ text = "No data for this period" }) => <div className="dg-empty">{text}</div>;

export const Spark = ({ data, color }) => {
  if (!data || data.length < 2) return <div className="dg-spark-empty">—</div>;
  return (
    <ResponsiveContainer width="100%" height={38}>
      <LineChart data={data.map((v, i) => ({ i, v }))}>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
};

export const TrendTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="dg-tip">
      <div className="dg-tip-h">{label}</div>
      {payload.map((p) => <div key={p.dataKey} style={{ color: p.color }}>{p.name}: <b>{compact(p.value)}</b></div>)}
    </div>
  );
};

export const Skeleton = () => (
  <div className="dg-grid-kpi">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="dg-skel" style={{ height: 112 }} />)}</div>
);

/* ───────────── data normalising ───────────── */
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" ? v : {});

export const normalize = (x = {}) => ({
  ...x,
  range: x.range || { key: "today", label: "" },
  alerts: arr(x.alerts),
  trend: arr(x.trend),
  rates: obj(x.rates),
  crons: arr(x.crons),
  digigold: {
    inflow: 0, payouts: 0, inflowOrders: 0, payoutOrders: 0,
    ...obj(x.digigold),
    byType: obj(x.digigold?.byType),
    paymentStatus: arr(x.digigold?.paymentStatus),
  },
  chit: { collection: 0, count: 0, ordersTotal: 0, ordersActive: 0, ordersNew: 0, ...obj(x.chit) },
  members: { total: 0, active: 0, newInRange: 0, ...obj(x.members), newBySource: arr(x.members?.newBySource) },
  store: { revenue: 0, orders: 0, ...obj(x.store), statuses: arr(x.store?.statuses) },
  withdrawals: { pendingCount: 0, pendingAmount: 0, ...obj(x.withdrawals) },
  wallet: { holdings: obj(x.wallet?.holdings), bonus: arr(x.wallet?.bonus) },
  sip: {
    dueNow: { count: 0, amount: 0 }, next7Days: { count: 0, amount: 0 },
    lifetimePaid: 0, lifetimeGrams: 0,
    ...obj(x.sip), byStatus: arr(x.sip?.byStatus),
  },
  recent: { orders: arr(x.recent?.orders), chit: arr(x.recent?.chit), signups: arr(x.recent?.signups) },
});

/* ───────────── shared state hook ───────────── */
// Pass a different endpoint later if you build dedicated APIs, e.g. "admin/dashboard/chit".
export function useDashboard(endpoint = "admin/dashboard/overview") {
  const [range, setRange] = useState("today");
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [updated, setUpdated] = useState(null);
  const [detail, setDetail] = useState(null);
  const panelRef = useRef(null);

  const openDetail = (title, params) => {
    setDetail({ title, params });
    setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const closeDetail = () => setDetail(null);
  const link = (title, params) => ({
    onClick: () => openDetail(title, params),
    active: !!detail && JSON.stringify(detail.params) === JSON.stringify(params),
  });

  const load = useCallback(async (force) => {
    setLoading(true);
    try {
      const j = await api(endpoint, { range, ...(force ? { refresh: 1 } : {}) });
      setD(normalize(j.data)); setUpdated(new Date()); setErr("");
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, [range, endpoint]);

  useEffect(() => { load(); const t = setInterval(() => load(), 60000); return () => clearInterval(t); }, [load]);

  // close any open list when the range changes
  useEffect(() => { setDetail(null); }, [range]);

  return { range, setRange, d, loading, err, updated, load, detail, openDetail, closeDetail, link, panelRef };
}

/* ───────────── drill-down panel ───────────── */
const renderCell = (col, v) => {
  switch (col.type) {
    case "money": return inr.format(v || 0);
    case "grams": return grams(v);
    case "date": return when(v);
    case "day": return day(v);
    case "status": return <Pill status={v} />;
    default: return v === "" || v == null ? "—" : String(v);
  }
};

function DetailPanel({ detail, range, onClose }) {
  const [page, setPage] = useState(1);
  const [st, setSt] = useState({ loading: true, data: null, err: "" });

  useEffect(() => {
    let live = true;
    setSt((s) => ({ ...s, loading: true, err: "" }));
    api("admin/dashboard/details", { ...detail.params, range, page })
      .then((j) => live && setSt({ loading: false, data: j.data, err: "" }))
      .catch((e) => live && setSt({ loading: false, data: null, err: e.message }));
    return () => { live = false; };
  }, [page]); // remounted via key when detail/range changes

  const d = st.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <Card
      title={detail.title}
      icon={ChevronRight}
      flush
      right={<div className="dg-panel-r"><span className="dg-muted">{d ? `${int(d.total)} records` : ""}</span><button className="dg-btn" onClick={onClose}>Close</button></div>}
    >
      {st.err && <div className="dg-error" style={{ margin: 14 }}><AlertCircle size={16} /><span>{st.err}</span></div>}
      {st.loading && !d && <div className="dg-empty">Loading…</div>}
      {d && (
        <>
          <div className="dg-table-w" style={{ opacity: st.loading ? 0.5 : 1 }}>
            <table className="dg-table">
              <thead><tr>{d.columns.map((c) => <th key={c.key} className={c.right ? "r" : ""}>{c.label}</th>)}</tr></thead>
              <tbody>
                {d.rows.length === 0 && <tr><td colSpan={d.columns.length}><Empty text="No records" /></td></tr>}
                {d.rows.map((row) => (
                  <tr key={row.id}>
                    {d.columns.map((c) => <td key={c.key} className={c.right ? "r" : ""}>{renderCell(c, row[c.key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="dg-pager">
              <button className="dg-btn" disabled={page <= 1 || st.loading} onClick={() => setPage(page - 1)}>Prev</button>
              <span>Page {page} of {pages}</span>
              <button className="dg-btn" disabled={page >= pages || st.loading} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

// Drop this right under the KPI row on any dashboard page.
export const DetailSlot = ({ dash }) => (
  <div ref={dash.panelRef} style={{ scrollMarginTop: 12 }}>
    {dash.detail && (
      <div style={{ marginBottom: 16 }}>
        <DetailPanel
          key={JSON.stringify(dash.detail.params) + dash.range}
          detail={dash.detail}
          range={dash.range}
          onClose={dash.closeDetail}
        />
      </div>
    )}
  </div>
);

/* ───────────── page shell (header, range, errors, alerts) ───────────── */
export function DashboardShell({ title, dash, children }) {
  const { range, setRange, d, loading, err, updated, load } = dash;
  return (
    <div className="dg-root">
      <style>{CSS}</style>

      <header className="dg-top">
        <div>
          <h1>{title}</h1>
          <p>{d ? d.range.label : "Loading"}{updated && <> &middot; Updated {updated.toLocaleTimeString("en-IN")}</>}</p>
        </div>
        <div className="dg-top-r">
          <div className="dg-seg">
            {RANGES.map(([k, l]) => <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>)}
          </div>
          <button className="dg-btn" onClick={() => load(true)} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spin" : ""} /> Refresh
          </button>
        </div>
      </header>

      {err && (
        <div className="dg-error">
          <AlertCircle size={16} /> <span>{err}</span>
          <button onClick={() => load(true)}>Retry</button>
        </div>
      )}

      {!d && !err && <Skeleton />}

      {d && (
        <>
          {d.alerts.length > 0 && (
            <div className="dg-alerts">
              {d.alerts.map((a, i) => {
                const Icon = a.level === "critical" ? AlertCircle : a.level === "warning" ? AlertTriangle : Info;
                return (
                  <div key={i} className={`dg-alert ${a.level}`}>
                    <Icon size={15} />
                    <div><b>{a.title}</b>{a.detail && <span>{a.detail}</span>}</div>
                  </div>
                );
              })}
            </div>
          )}
          {children(d)}
        </>
      )}
    </div>
  );
}

/* ───────────── styles ───────────── */
export const CSS = `
.dg-root{--g:${C.green};background:${C.bg};min-height:100vh;padding:24px 28px 40px;font-family:'Inter','Segoe UI',system-ui,sans-serif;color:${C.ink};font-size:13px}
.dg-root *{box-sizing:border-box}
.dg-top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.dg-top h1{font-size:22px;font-weight:700;letter-spacing:-.01em;margin:0}
.dg-top p{margin:3px 0 0;color:#64748b}
.dg-top-r{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.dg-seg{display:flex;background:#fff;border:1px solid ${C.line};border-radius:9px;padding:3px}
.dg-seg button{border:0;background:transparent;padding:6px 12px;border-radius:6px;font-size:12px;font-weight:600;color:#64748b;cursor:pointer}
.dg-seg button.on{background:var(--g);color:#fff}
.dg-btn{display:flex;align-items:center;gap:6px;background:#fff;border:1px solid ${C.line};border-radius:9px;padding:8px 12px;font-size:12px;font-weight:600;color:${C.ink};cursor:pointer}
.dg-btn:disabled{opacity:.6;cursor:default}
.spin{animation:dgspin 1s linear infinite}@keyframes dgspin{to{transform:rotate(360deg)}}
.dg-error{display:flex;gap:10px;align-items:center;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:10px 14px;border-radius:10px;margin-bottom:14px}
.dg-error button{margin-left:auto;border:1px solid #fca5a5;background:#fff;border-radius:7px;padding:4px 10px;cursor:pointer;color:#991b1b;font-weight:600}
.dg-alerts{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px}
.dg-alert{display:flex;gap:9px;align-items:flex-start;padding:9px 13px;border-radius:10px;border:1px solid;font-size:12px}
.dg-alert div{display:flex;flex-direction:column}.dg-alert span{opacity:.8;margin-top:1px}
.dg-alert.critical{background:#fef2f2;border-color:#fecaca;color:#991b1b}
.dg-alert.warning{background:#fffbeb;border-color:#fde68a;color:#92400e}
.dg-alert.info{background:#eff6ff;border-color:#bfdbfe;color:#1e40af}
.dg-grid-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-bottom:16px}
.dg-grid-2-1{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px;margin-bottom:16px}
.dg-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:16px}
@media(max-width:1100px){.dg-grid-2-1,.dg-grid-3{grid-template-columns:1fr}}
.dg-card{background:#fff;border:1px solid ${C.line};border-radius:12px;box-shadow:0 1px 2px rgba(15,23,42,.03);overflow:hidden}
.dg-card-h{display:flex;justify-content:space-between;align-items:center;padding:13px 18px;border-bottom:1px solid #eef1f5}
.dg-card-t{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;color:#1e293b}
.dg-card-t svg{color:var(--g)}
.dg-card-b{padding:16px 18px}
.dg-muted{font-size:11px;color:#94a3b8;font-weight:500}
.dg-kpi{background:#fff;border:1px solid ${C.line};border-radius:12px;padding:15px 16px;display:flex;flex-direction:column;gap:6px;box-shadow:0 1px 2px rgba(15,23,42,.03)}
.dg-kpi-top{display:flex;justify-content:space-between;align-items:center}
.dg-kpi-label{font-size:12px;color:#64748b;font-weight:600}
.dg-kpi-ic{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center}
.dg-kpi-val{font-size:25px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
.dg-kpi-sub{font-size:11.5px;color:#94a3b8}
.dg-delta{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700}
.dg-delta em{font-style:normal;font-weight:500;color:#94a3b8;margin-left:3px}
.dg-delta.up{color:#15803d}.dg-delta.down{color:#b91c1c}.dg-delta.flat{color:#94a3b8;font-weight:500}
.dg-legend{display:flex;gap:18px;justify-content:center;margin-top:6px;font-size:11.5px;color:#64748b}
.dg-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px}
.dg-tip{background:#fff;border:1px solid ${C.line};border-radius:9px;padding:9px 12px;font-size:12px;box-shadow:0 6px 20px rgba(15,23,42,.1)}
.dg-tip-h{font-weight:700;margin-bottom:4px;color:#475569}
.dg-donut{position:relative}
.dg-donut-c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.dg-donut-c b{font-size:18px}.dg-donut-c span{font-size:11px;color:#94a3b8}
.dg-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f1f4f8;font-size:12.5px}
.dg-row:last-child{border-bottom:0}
.dg-row span{color:#475569;display:flex;flex-direction:column;gap:1px}
.dg-row span em{font-style:normal;font-size:11px;color:#94a3b8}
.dg-list .dg-row span{flex-direction:row;align-items:center;gap:6px}
.dg-list .dg-row span em{margin-left:4px}
.dot{width:9px;height:9px;border-radius:3px;display:inline-block}
.dg-sep{margin:14px 0 6px;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8}
.dg-bar{margin-bottom:11px}
.dg-bar-h{display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;color:#475569}
.dg-bar-t{height:6px;background:#eef1f5;border-radius:6px;overflow:hidden}
.dg-bar-t div{height:100%;border-radius:6px;transition:width .5s ease}
.dg-rates{display:grid;gap:12px}
.dg-rate{border:1px solid #eef1f5;border-radius:10px;padding:11px 13px}
.dg-rate-h{display:flex;justify-content:space-between;margin-bottom:6px}
.dg-rate-h span{font-size:11px;color:#94a3b8}
.dg-rate-v{display:flex;justify-content:space-between;font-size:12.5px;color:#64748b;margin-bottom:2px}
.dg-rate-v strong{color:${C.ink};font-size:15px}
.dg-spark-empty{height:38px;color:#cbd5e1;text-align:center;line-height:38px}
.dg-split{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.dg-split div{background:#f8fafc;border:1px solid #eef1f5;border-radius:9px;padding:10px 12px}
.dg-split span{display:block;font-size:11px;color:#94a3b8;margin-bottom:2px}.dg-split b{font-size:18px}
.dg-pill{font-size:11px;font-weight:700;padding:2px 9px;border-radius:20px;white-space:nowrap}
.dg-pill.ok{background:#dcfce7;color:#166534}.dg-pill.warn{background:#fef3c7;color:#92400e}
.dg-pill.bad{background:#fee2e2;color:#991b1b}.dg-pill.neutral{background:#eef1f5;color:#475569}
.dg-tag{font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px}
.dg-table-w{overflow-x:auto}
.dg-table{width:100%;border-collapse:collapse;font-size:12.5px}
.dg-table th{padding:10px 14px;text-align:left;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;background:#fafbfc;border-bottom:1px solid #eef1f5;white-space:nowrap}
.dg-table td{padding:11px 14px;border-bottom:1px solid #f1f4f8;vertical-align:middle}
.dg-table tr:hover td{background:#fafcfb}
.dg-table small{display:block;color:#94a3b8;font-size:11px}
.dg-table .r{text-align:right}.dg-table .b{font-weight:700}.dg-table .nw{white-space:nowrap;color:#64748b}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#334155}
.dg-stack{display:flex;flex-direction:column;gap:14px}
.dg-li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #f1f4f8}
.dg-li:last-child{border-bottom:0}
.dg-li b{display:block;font-size:12.5px}.dg-li small{color:#94a3b8;font-size:11px}
.dg-li strong{font-size:13px;color:${C.green}}
.dg-empty{padding:18px 8px;text-align:center;color:#94a3b8;font-size:12px}
.dg-skel{background:linear-gradient(90deg,#eef1f5,#f6f8fa,#eef1f5);background-size:200% 100%;animation:dgsk 1.3s infinite;border-radius:12px}
.dg-kpi.click,.dg-bar.click,.dg-row.click{cursor:pointer}
.dg-kpi.click{transition:box-shadow .15s,border-color .15s,transform .15s}
.dg-kpi.click:hover{border-color:var(--g);box-shadow:0 4px 14px rgba(8,102,86,.12);transform:translateY(-1px)}
.dg-kpi.active{border-color:var(--g);box-shadow:0 0 0 2px rgba(8,102,86,.18)}
.dg-kpi-link{display:inline-flex;align-items:center;gap:2px;font-size:11px;font-weight:600;color:var(--g);margin-top:2px}
.dg-bar.click:hover .dg-bar-h,.dg-row.click:hover{color:var(--g)}
.dg-bar.active .dg-bar-h span{color:var(--g);font-weight:700}
.dg-panel-r{display:flex;align-items:center;gap:10px}
.dg-pager{display:flex;justify-content:center;align-items:center;gap:14px;padding:12px;border-top:1px solid #eef1f5;color:#64748b}
@keyframes dgsk{to{background-position:-200% 0}}
`;