import { TrendingUp, TrendingDown } from "lucide-react";
import { motion } from "framer-motion";

const colorMap = {
  primary: { bg: "bg-primary/15", text: "text-primary", glow: "shadow-[0_0_40px_-10px_hsl(258_90%_66%/0.3)]" },
  accent: { bg: "bg-accent/15", text: "text-accent", glow: "shadow-[0_0_40px_-10px_hsl(210_100%_60%/0.3)]" },
  success: { bg: "bg-success/15", text: "text-success", glow: "shadow-[0_0_40px_-10px_hsl(152_69%_50%/0.3)]" },
  warning: { bg: "bg-warning/15", text: "text-warning", glow: "shadow-[0_0_40px_-10px_hsl(38_92%_50%/0.3)]" },
};

export default function StatCard({ title, value, change, trend, icon: Icon, color }) {
  const c = colorMap[color];
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="stat-card glass-card-hover"
    >
      <div className="flex items-start justify-between mb-4">
        <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center`}>
          <Icon className={`w-5 h-5 ${c.text}`} />
        </div>
        <div className={`flex items-center gap-1 text-xs font-medium ${trend === "up" ? "text-success" : "text-destructive"}`}>
          {trend === "up" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
          {change}
        </div>
      </div>
      <p className="text-2xl font-bold text-foreground tracking-tight">{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{title}</p>
    </motion.div>
  );
}
