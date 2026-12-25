

import { formatPhoneNumber } from "@/utils/commonfunctions";
import {
  Coins, ArrowDownLeft, Activity, Clock, Repeat, Gem, TrendingUp, Wallet,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import {
  C, TYPE_META, BONUS_LABELS, inr, int, compact, grams, when, day, cap,
  Card, Kpi, Bar, Pill, Row, Empty, Spark, TrendTip,
  useDashboard, DashboardShell, DetailSlot,
} from "../DashboardShared";

export default function DigigoldDashboard() {
  const dash = useDashboard();
  const { openDetail, link } = dash;

  return (
    <DashboardShell title="Digigold Dashboard" dash={dash}>
      {(d) => {
        const mix = Object.entries(d.digigold.byType)
          .map(([k, v]) => ({ key: k, name: TYPE_META[k]?.label || cap(k), value: v.gross, color: TYPE_META[k]?.color || C.slate, orders: v.orders }))
          .filter((x) => x.value > 0);
        const mixTotal = mix.reduce((s, x) => s + x.value, 0);
        const payTotal = d.digigold.paymentStatus.reduce((s, x) => s + x.count, 0);
        const sipTotal = d.sip.byStatus.reduce((s, x) => s + x.count, 0);
        const trendData = d.trend.map((t) => ({ ...t, label: day(t.date) }));
        const net = d.digigold.inflow - d.digigold.payouts;
        const trendLabel = d.range.key === "today" || d.range.key === "yesterday" ? "Last 7 days" : d.range.key === "all" ? "Last 30 days" : d.range.label;

        return (
          <>
            {/* KPI row */}
            <div className="dg-grid-kpi">
              <Kpi label="Digital Gold Inflow" value={compact(d.digigold.inflow)} delta={d.digigold.inflowDelta} sub={`${int(d.digigold.inflowOrders)} paid orders`} icon={Coins} tone={{ soft: C.greenSoft, fg: C.green }}
                {...link("Digital Gold Inflow", { type: "digigold", scope: "inflow" })} />
              <Kpi label="Customer Payouts (Sell)" value={compact(d.digigold.payouts)} delta={d.digigold.payoutsDelta} sub={`${int(d.digigold.payoutOrders)} sell orders`} icon={ArrowDownLeft} tone={{ soft: C.redSoft, fg: C.red }}
                {...link("Customer Payouts (Sell)", { type: "digigold", scope: "payout" })} />
              <Kpi label="Net Flow" value={compact(net)} sub="Inflow minus payouts" icon={Activity} tone={{ soft: C.blueSoft, fg: C.blue }} />
              <Kpi label="Pending Withdrawals" value={int(d.withdrawals.pendingCount)} sub={`${compact(d.withdrawals.pendingAmount)} awaiting action`} icon={Clock} tone={{ soft: "#fff4e0", fg: "#b45309" }}
                {...link("Pending Withdrawals", { type: "withdrawals" })} />
              <Kpi label="SIP Due Now" value={int(d.sip.dueNow.count)} sub={`${compact(d.sip.dueNow.amount)} to collect`} icon={Repeat} tone={{ soft: C.goldSoft, fg: C.gold }} />
              <Kpi label="SIP Collected (Lifetime)" value={compact(d.sip.lifetimePaid)} sub={`${grams(d.sip.lifetimeGrams)} accumulated`} icon={Gem} tone={{ soft: "#f1ecfb", fg: "#6d28d9" }} />
            </div>

            <DetailSlot dash={dash} />

            {/* Trend + mix */}
            <div className="dg-grid-2-1">
              <Card title="Cash Flow Trend" icon={Activity} right={<span className="dg-muted">{trendLabel}</span>}>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={trendData} margin={{ left: 0, right: 8, top: 8 }}>
                    <defs>
                      {[["g1", C.green], ["g3", C.red]].map(([id, c]) => (
                        <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.22} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid stroke={C.line} vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} width={62} tickFormatter={compact} />
                    <Tooltip content={<TrendTip />} />
                    <Area type="monotone" dataKey="inflow" name="Inflow" stroke={C.green} strokeWidth={2} fill="url(#g1)" />
                    <Area type="monotone" dataKey="payouts" name="Payouts" stroke={C.red} strokeWidth={2} fill="url(#g3)" />
                  </AreaChart>
                </ResponsiveContainer>
                <div className="dg-legend">
                  <span><i style={{ background: C.green }} />Inflow</span>
                  <span><i style={{ background: C.red }} />Payouts</span>
                </div>
              </Card>

              <Card title="Digital Gold by Order Type" icon={Gem}>
                {mix.length === 0 ? <Empty /> : (
                  <>
                    <div className="dg-donut">
                      <ResponsiveContainer width="100%" height={190}>
                        <PieChart>
                          <Pie data={mix} dataKey="value" innerRadius={58} outerRadius={84} paddingAngle={3} stroke="none">
                            {mix.map((x) => (
                              <Cell key={x.name} fill={x.color} style={{ cursor: "pointer" }}
                                onClick={() => openDetail(`${x.name} orders`, { type: "digigold", orderType: x.key })} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v) => inr.format(v)} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="dg-donut-c"><b>{compact(mixTotal)}</b><span>gross value</span></div>
                    </div>
                    <div className="dg-list">
                      {mix.map((x) => (
                        <div className="dg-row click" key={x.name}
                          onClick={() => openDetail(`${x.name} orders`, { type: "digigold", orderType: x.key })}>
                          <span><i className="dot" style={{ background: x.color }} />{x.name} <em>{int(x.orders)} orders</em></span>
                          <b>{compact(x.value)}</b>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card>
            </div>

            {/* Rates / Wallet / SIP */}
            <div className="dg-grid-3">
              <Card title="Metal Rates" icon={TrendingUp}>
                {Object.keys(d.rates).length === 0 ? <Empty text="No rates configured" /> : (
                  <div className="dg-rates">
                    {Object.entries(d.rates).map(([metal, r]) => {
                      const color = metal.toLowerCase().includes("gold") ? C.gold : C.slate;
                      return (
                        <div className="dg-rate" key={metal}>
                          <div className="dg-rate-h"><b>{cap(metal)}</b><span>{when(r.updatedAt)}</span></div>
                          <div className="dg-rate-v"><span>Buy</span><strong>{inr.format(r.rate)}</strong></div>
                          <div className="dg-rate-v"><span>Sell</span><strong>{inr.format(r.sellRate)}</strong></div>
                          <Spark data={r.history} color={color} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card title="Customer Wallet Holdings" icon={Wallet} right={<span className="dg-muted">Current</span>}>
                {Object.keys(d.wallet.holdings).length === 0 ? <Empty text="No wallet activity" /> : Object.entries(d.wallet.holdings).map(([m, v]) => (
                  <Row key={m} label={`${cap(m)} balance`} value={grams(v.grams)} strong />
                ))}
                <div className="dg-sep">Bonuses &amp; interest credited &middot; {d.range.label}</div>
                {d.wallet.bonus.length === 0 ? <Empty text="None in this period" /> : d.wallet.bonus.map((b) => (
                  <Row key={b.type} label={BONUS_LABELS[b.type] || cap(b.type)} value={`${compact(b.amount)} · ${int(b.count)}`} />
                ))}
              </Card>

              <Card title="SIP Overview" icon={Repeat} right={<span className="dg-muted">Current</span>}>
                <Row label="Due now" value={`${int(d.sip.dueNow.count)} · ${compact(d.sip.dueNow.amount)}`} strong />
                <Row label="Due in next 7 days" value={`${int(d.sip.next7Days.count)} · ${compact(d.sip.next7Days.amount)}`} />
                <Row label="Lifetime collected" value={compact(d.sip.lifetimePaid)} />
                <Row label="Lifetime accumulated" value={grams(d.sip.lifetimeGrams)} />
                <div className="dg-sep">Subscriptions by status</div>
                {d.sip.byStatus.length === 0 ? <Empty text="No subscriptions" /> : d.sip.byStatus.map((s) => (
                  <Bar key={s.status} label={cap(s.status)} value={s.count} total={sipTotal}
                    color={s.status === "active" ? C.green : s.status === "completed" ? C.blue : C.slate}
                    {...link(`SIP · ${cap(s.status)}`, { type: "sip", status: s.status })} />
                ))}
              </Card>
            </div>

            {/* Payments + recent */}
            <div className="dg-grid-2-1">
              <Card title="Recent Digital Gold Transactions" icon={Coins} flush>
                <div className="dg-table-w">
                  <table className="dg-table">
                    <thead><tr><th>Order</th><th>Customer</th><th>Type</th><th>Metal</th><th className="r">Amount</th><th className="r">Weight</th><th>Status</th><th>Date</th></tr></thead>
                    <tbody>
                      {d.recent.orders.length === 0 && <tr><td colSpan={8}><Empty text="No transactions yet" /></td></tr>}
                      {d.recent.orders.map((o) => (
                        <tr key={o.id}>
                          <td className="mono">{o.orderNo}</td>
                          <td><div>{o.customer}</div><small>{formatPhoneNumber(o)}</small></td>
                          <td><span className="dg-tag" style={{ color: TYPE_META[o.type]?.color, background: (TYPE_META[o.type]?.color || C.slate) + "14" }}>{TYPE_META[o.type]?.label || cap(o.type)}</span></td>
                          <td>{cap(o.metal)}</td>
                          <td className="r b">{inr.format(o.amount)}</td>
                          <td className="r">{grams(o.grams)}</td>
                          <td><Pill status={o.status} /></td>
                          <td className="nw">{when(o.date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card title="Digital Gold Payments" icon={Coins}>
                {d.digigold.paymentStatus.length === 0 ? <Empty /> : d.digigold.paymentStatus.map((s) => (
                  <Bar key={s.status} label={cap(s.status)} value={s.count} total={payTotal}
                    color={s.status === "success" ? C.green : s.status === "failed" ? C.red : C.gold}
                    {...link(`Payments · ${cap(s.status)}`, { type: "digigold", paymentStatus: s.status })} />
                ))}
              </Card>
            </div>
          </>
        );
      }}
    </DashboardShell>
  );
}