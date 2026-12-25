import { Landmark, Activity, Receipt, Users, UserCheck, UserPlus } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import {
  C, inr, int, compact, day,
  Card, Kpi, Bar, Row, Empty, TrendTip,
  useDashboard, DashboardShell, DetailSlot,
} from "../DashboardShared";

export default function ChitDashboard() {
  const dash = useDashboard();
  const { link } = dash;

  return (
    <DashboardShell title="Chit Dashboard" dash={dash}>
      {(d) => {
        const ch = d.chit;
        const trendData = d.trend.map((t) => ({ ...t, label: day(t.date) }));
        const inactive = Math.max(0, ch.ordersTotal - ch.ordersActive);
        const avg = ch.count ? ch.collection / ch.count : 0;
        const activePct = ch.ordersTotal ? Math.round((ch.ordersActive / ch.ordersTotal) * 100) : 0;
        const trendLabel = d.range.key === "today" || d.range.key === "yesterday" ? "Last 7 days" : d.range.key === "all" ? "Last 30 days" : d.range.label;

        return (
          <>
            {/* KPI row */}
            <div className="dg-grid-kpi">
              <Kpi label="Chit Collection" value={compact(ch.collection)} delta={ch.delta} sub={`${int(ch.count)} payments`} icon={Landmark} tone={{ soft: C.goldSoft, fg: C.gold }}
                {...link("Chit Collection", { type: "chit" })} />
              <Kpi label="Payments Received" value={int(ch.count)} sub={d.range.label} icon={Receipt} tone={{ soft: C.greenSoft, fg: C.green }} />
              <Kpi label="Average Payment" value={compact(avg)} sub="Collection per payment" icon={Activity} tone={{ soft: C.blueSoft, fg: C.blue }} />
              <Kpi label="Total Chit Accounts" value={int(ch.ordersTotal)} sub="All enrolments" icon={Users} tone={{ soft: "#f1ecfb", fg: "#6d28d9" }} />
              <Kpi label="Active Accounts" value={int(ch.ordersActive)} sub={`${activePct}% of total`} icon={UserCheck} tone={{ soft: C.greenSoft, fg: C.green }} />
              <Kpi label="New Enrolments" value={int(ch.ordersNew)} sub={d.range.label} icon={UserPlus} tone={{ soft: "#fff4e0", fg: "#b45309" }} />
            </div>

            <DetailSlot dash={dash} />

            {/* Trend + enrolment */}
            <div className="dg-grid-2-1">
              <Card title="Chit Collection Trend" icon={Activity} right={<span className="dg-muted">{trendLabel}</span>}>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={trendData} margin={{ left: 0, right: 8, top: 8 }}>
                    <defs>
                      <linearGradient id="gc" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C.gold} stopOpacity={0.25} /><stop offset="100%" stopColor={C.gold} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} width={62} tickFormatter={compact} />
                    <Tooltip content={<TrendTip />} />
                    <Area type="monotone" dataKey="chit" name="Chit collection" stroke={C.gold} strokeWidth={2} fill="url(#gc)" />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Chit Enrolment" icon={Users} right={<span className="dg-muted">Current</span>}>
                <Bar label="Active" value={ch.ordersActive} total={ch.ordersTotal} color={C.green} />
                <Bar label="Inactive / closed" value={inactive} total={ch.ordersTotal} color={C.slate} />
                <div className="dg-sep">Summary</div>
                <Row label="Total chit accounts" value={int(ch.ordersTotal)} />
                <Row label="Active" value={int(ch.ordersActive)} strong />
                <Row label={`New · ${d.range.label}`} value={int(ch.ordersNew)} />
                <Row label="Average payment" value={inr.format(avg)} />
              </Card>
            </div>

            {/* Latest payments */}
            <Card title="Latest Chit Payments" icon={Landmark} flush>
              <div className="dg-table-w">
                <table className="dg-table">
                  <thead><tr><th>Customer</th><th>Passbook</th><th>Date</th><th className="r">Amount</th></tr></thead>
                  <tbody>
                    {d.recent.chit.length === 0 && <tr><td colSpan={4}><Empty text="No chit payments" /></td></tr>}
                    {d.recent.chit.map((c) => (
                      <tr key={c.id}>
                        <td>{c.customer}</td>
                        <td className="mono">{c.passbook || "—"}</td>
                        <td className="nw">{day(c.date)}</td>
                        <td className="r b">{inr.format(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        );
      }}
    </DashboardShell>
  );
}