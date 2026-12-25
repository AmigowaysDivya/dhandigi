import { ArrowDownLeft, ArrowUpRight, Ticket, UserPlus, Trophy } from "lucide-react";

const activities = [
  { icon: ArrowDownLeft, label: "Deposit from John D.", amount: "+$500.00", time: "2 min ago", type: "success" },
  { icon: UserPlus, label: "New user registered", amount: "user_8291", time: "5 min ago", type: "info" },
  { icon: Ticket, label: "Mega Lottery ticket sold", amount: "x42 tickets", time: "8 min ago", type: "primary" },
  { icon: Trophy, label: "Winner declared - Daily Draw", amount: "$2,500", time: "15 min ago", type: "warning" },
  { icon: ArrowUpRight, label: "Withdrawal approved", amount: "-$1,200", time: "22 min ago", type: "destructive" },
  { icon: Ticket, label: "Color game bet placed", amount: "$150.00", time: "30 min ago", type: "primary" },
];

const iconBg = {
  success: "bg-success/15 text-success",
  info: "bg-info/15 text-info",
  primary: "bg-primary/15 text-primary",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
};

export default function RecentActivity() {
  return (
    <div className="glass-card p-5">
      <h3 className="text-sm font-semibold text-foreground mb-4">Recent Activity</h3>
      <div className="space-y-3">
        {activities.map((a, i) => (
          <div key={i} className="flex items-center gap-3 py-2">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconBg[a.type]}`}>
              <a.icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-foreground truncate">{a.label}</p>
              <p className="text-xs text-muted-foreground">{a.time}</p>
            </div>
            <span className="text-sm font-medium text-foreground">{a.amount}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
