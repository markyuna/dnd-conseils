export type Kpi = {
  label: string;
  value: string;
  current: number;
  previous: number;
  // "points" : écart en points (taux) ; "relative" : variation en %.
  mode?: "relative" | "points";
  // true quand une baisse est une bonne nouvelle (taux de rebond).
  inverse?: boolean;
  hint?: string;
};

function delta({ current, previous, mode = "relative", inverse = false }: Kpi) {
  if (!current && !previous) return { text: "stable", tone: "neutral" as const };
  if (!previous) return { text: "Nouveau", tone: "neutral" as const };

  const change = mode === "points" ? current - previous : ((current - previous) / previous) * 100;
  if (Math.abs(change) < 0.5) return { text: "stable", tone: "neutral" as const };

  const sign = change > 0 ? "+" : "−";
  const abs = Math.abs(change).toLocaleString("fr-FR", { maximumFractionDigits: mode === "points" ? 1 : 0 });
  const good = change > 0 !== inverse;
  return {
    text: `${sign}${abs}${mode === "points" ? " pt" : " %"}`,
    tone: good ? ("up" as const) : ("down" as const),
  };
}

export default function KpiGrid({ kpis }: { kpis: Kpi[] }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-[1.5rem] bg-white shadow-sm lg:grid-cols-4">
      {kpis.map((k) => {
        const d = delta(k);
        return (
          <div key={k.label} className="min-w-0 border-b border-r border-black/[0.06] p-4 sm:p-5">
            <p className="text-[13px] text-black/55">{k.label}</p>
            <p className="mt-1.5 text-2xl font-semibold sm:text-3xl tabular-nums text-[#17130f]">{k.value}</p>
            <p
              className={`mt-1.5 text-xs ${
                d.tone === "up" ? "text-emerald-700" : d.tone === "down" ? "text-red-700" : "text-black/45"
              }`}
              title="Comparé à la période précédente de même durée"
            >
              {d.tone === "up" ? "▲ " : d.tone === "down" ? "▼ " : ""}
              {d.text}
              {k.hint && <span className="text-black/40"> · {k.hint}</span>}
            </p>
          </div>
        );
      })}
    </div>
  );
}
