import { nf } from "@/lib/analytics-format";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const SCALE = ["#f1ece6", "#e8dccd", "#dcc7ad", "#cbb08e", "#b49a7c", "#957a5c", "#6b553f", "#17130f"];

export default function Heatmap({ data }: { data: { dow: number; hour: number; visits: number }[] }) {
  const grid = new Map(data.map((d) => [`${d.dow}-${d.hour}`, d.visits]));
  const max = Math.max(...data.map((d) => d.visits), 0);
  const peak = data.reduce<{ dow: number; hour: number; visits: number } | null>(
    (best, d) => (!best || d.visits > best.visits ? d : best),
    null
  );

  const level = (n: number) => (n === 0 || max === 0 ? 0 : Math.max(1, Math.ceil((n / max) * (SCALE.length - 1))));

  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-[#17130f]">Quand vos visiteurs viennent</h2>
      <p className="mt-0.5 text-sm text-black/50">Visites par jour et par heure (heure de Paris)</p>
      {peak && (
        <p className="mt-3 text-sm text-[#303030]">
          Pic : <strong>{DAYS[peak.dow - 1]}</strong> · vers <strong>{peak.hour} h</strong>
        </p>
      )}

      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[460px]">
          {DAYS.map((day, di) => (
            <div key={day} className="mb-1 flex items-center gap-1">
              <span className="w-9 shrink-0 text-xs text-black/50">{day.slice(0, 3)}.</span>
              {Array.from({ length: 24 }, (_, h) => {
                const n = grid.get(`${di + 1}-${h}`) ?? 0;
                return (
                  <span
                    key={h}
                    className="h-6 flex-1 rounded-[5px]"
                    style={{ backgroundColor: SCALE[level(n)] }}
                    title={`${day} ${h} h – ${h + 1} h : ${nf(n)} visite${n > 1 ? "s" : ""}`}
                  />
                );
              })}
            </div>
          ))}
          <div className="ml-10 mt-1 flex justify-between text-[11px] text-black/40">
            <span>0 h</span>
            <span>6 h</span>
            <span>12 h</span>
            <span>18 h</span>
            <span>23 h</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-1.5 text-xs text-black/45">
        Moins
        {SCALE.map((c) => (
          <i key={c} className="inline-block h-3 w-3 rounded-[3px]" style={{ backgroundColor: c }} />
        ))}
        Plus
      </div>
    </section>
  );
}
