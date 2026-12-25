import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const data = [
  { name: "Jan", revenue: 4200, users: 2400 },
  { name: "Feb", revenue: 5800, users: 2800 },
  { name: "Mar", revenue: 7200, users: 3200 },
  { name: "Apr", revenue: 6100, users: 3500 },
  { name: "May", revenue: 8900, users: 4100 },
  { name: "Jun", revenue: 11200, users: 4800 },
  { name: "Jul", revenue: 9800, users: 5200 },
  { name: "Aug", revenue: 13500, users: 5900 },
  { name: "Sep", revenue: 12100, users: 6300 },
  { name: "Oct", revenue: 15800, users: 7100 },
  { name: "Nov", revenue: 14200, users: 7600 },
  { name: "Dec", revenue: 18500, users: 8200 },
];

export default function RevenueChart() {
  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Revenue Overview</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Monthly revenue & user growth</p>
        </div>
        <div className="flex gap-4 text-xs">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-primary" />Revenue</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-accent" />Users</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(258,90%,66%)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="hsl(258,90%,66%)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="userGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(210,100%,60%)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="hsl(210,100%,60%)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(230,20%,18%)" />
          <XAxis dataKey="name" tick={{ fill: "hsl(220,15%,55%)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "hsl(220,15%,55%)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              background: "hsl(230,25%,11%)",
              border: "1px solid hsl(230,20%,20%)",
              borderRadius: "8px",
              fontSize: "12px",
              color: "hsl(220,20%,95%)",
            }}
          />
          <Area type="monotone" dataKey="revenue" stroke="hsl(258,90%,66%)" fill="url(#revGrad)" strokeWidth={2} />
          <Area type="monotone" dataKey="users" stroke="hsl(210,100%,60%)" fill="url(#userGrad)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
