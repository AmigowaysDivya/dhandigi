import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useState } from "react";

const CHIP_LABEL = { gold_24k: "24K GOLD", gold_22k: "22K GOLD", gold_18k: "18K GOLD", silver: "SILVER" };
const ORDER = ["gold_22k", "gold_24k", "gold_18k", "silver"];
const REFRESH_MS = 60_000;

function formatMoney(n) {
  return (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function formatDateTime(d) { return formatSystemDate(d, "—"); }

// One shared, continuously-scrolling rate strip shown at the top of every
// Digigold screen (mounted once in MasterLayout, not per-page).
export function DigigoldRateTicker() {
  const [rates, setRates] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchMetalRates()
        .then((data) => {
          if (!alive) return;
          const byType = {};
          data.forEach((r) => { byType[r.metal_type] = r; });
          setRates(byType);
        })
        .catch((err) => {
          console.error("[DigigoldRateTicker] failed to load rates:", err.message);
        });
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!rates) return null;

  const lastUpdated = ORDER
    .map((mt) => rates[mt]?.updated_at)
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .reduce((max, t) => (t > max ? t : max), 0);

  const segment = (
    <span className="inline-flex items-center">
      {ORDER.filter((mt) => rates[mt]).map((mt) => (
        <span key={mt} className="inline-flex items-center gap-2 px-5">
          <span className="text-[11px] font-semibold tracking-wide text-[var(--sidebar)]/70">
            {CHIP_LABEL[mt]}
          </span>
          <span className="text-sm font-bold text-[var(--sidebar)]">
            ₹{formatMoney(rates[mt].rate)}
          </span>
          <span className="text-[var(--sidebar)]/30">•</span>
        </span>
      ))}
      {lastUpdated > 0 && (
        <span className="inline-flex items-center gap-1 px-5 text-[11px] text-[var(--sidebar)]/70">
          Updated on {formatDateTime(lastUpdated)}
          <span className="text-[var(--sidebar)]/30 pl-5">•</span>
        </span>
      )}
    </span>
  );

  return (
    <div className="relative overflow-hidden w-full bg-gradient-to-r from-[var(--gold-soft)] via-[var(--gold)] to-[var(--gold-deep)] border-b border-[color:var(--gold-deep)]">
      <div className="digigold-ticker-track flex items-center py-2 whitespace-nowrap" style={{ transform: "translateX(0)" }}>
        {segment}
        {segment}
      </div>
      <style>{`
        .digigold-ticker-track {
          width: max-content;
          animation: digigold-ticker-scroll 26s linear infinite;
        }
        .digigold-ticker-track:hover {
          animation-play-state: paused;
        }
        @keyframes digigold-ticker-scroll {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .digigold-ticker-track { animation: none; }
        }
      `}</style>
    </div>
  );
}
