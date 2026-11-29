import type { Overview } from "@/lib/analytics-admin";
import { EVENT_LABELS, GOAL_EVENTS, nf, pct } from "@/lib/analytics-format";

export function EventsCard({ events, visitors }: { events: Overview["events"]; visitors: number }) {
  const max = Math.max(...events.map((e) => e.total), 1);

  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-[#17130f]">Événements &amp; conversions</h2>
      <p className="mt-0.5 text-sm text-black/50">Actions réalisées sur le site. ◎ = objectif de conversion.</p>

      {events.length === 0 ? (
        <p className="mt-4 text-sm text-black/40">Aucun événement sur cette période.</p>
      ) : (
        <div className="mt-4">
          <div className="flex gap-3 px-3 pb-2 text-[11px] uppercase tracking-[0.12em] text-black/40">
            <span className="flex-1">Événement</span>
            <span className="w-14 text-right">Total</span>
            <span className="w-24 whitespace-nowrap text-right">% visiteurs</span>
          </div>
          <ul className="space-y-1.5">
            {events.map((e) => (
              <li key={e.label}>
                <details className="group">
                  <summary className="relative flex cursor-pointer list-none items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm">
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 rounded-xl bg-[#b49a7c]/[0.18]"
                      style={{ width: `${Math.max((e.total / max) * 100, 2)}%` }}
                    />
                    <span className="relative flex min-w-0 flex-1 items-center gap-2 text-[#303030]">
                      <span className="text-black/35 transition group-open:rotate-90">›</span>
                      <span className="truncate">{EVENT_LABELS[e.label] ?? e.label}</span>
                      {GOAL_EVENTS.has(e.label) && <span title="Objectif de conversion">◎</span>}
                    </span>
                    <span className="relative w-14 text-right font-semibold tabular-nums text-[#17130f]">
                      {nf(e.total)}
                    </span>
                    <span className="relative w-24 text-right tabular-nums text-black/55">
                      {visitors ? pct((e.visitors / visitors) * 100, 1) : "—"}
                    </span>
                  </summary>
                  <ul className="mb-2 ml-9 mt-1 space-y-1 text-xs text-black/55">
                    {e.pages.map((p) => (
                      <li key={p.label} className="flex justify-between gap-3 pr-3">
                        <span className="truncate">{p.label}</span>
                        <span className="tabular-nums">{nf(p.total)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function FunnelCard({ steps }: { steps: Overview["funnel"] }) {
  const top = Math.max(steps[0]?.visitors ?? 0, 1);

  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-[#17130f]">Tunnel de conversion</h2>
      <p className="mt-0.5 text-sm text-black/50">Du premier passage à la demande de devis.</p>

      <ul className="mt-5 space-y-4">
        {steps.map((s, i) => {
          const prev = i > 0 ? steps[i - 1].visitors : null;
          const fromPrev = prev ? Math.round((s.visitors / prev) * 100) : null;
          return (
            <li key={s.step}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-[#303030]">{s.label}</span>
                <span className="tabular-nums text-[#17130f]">
                  <strong className="font-semibold">{nf(s.visitors)}</strong>
                  {fromPrev !== null && (
                    <span className="ml-2 text-xs text-black/45">{fromPrev} % de l’étape précédente</span>
                  )}
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#f6f2ee]">
                <div
                  className="h-full rounded-full bg-[#17130f]"
                  style={{ width: `${Math.max((s.visitors / top) * 100, s.visitors ? 2 : 0)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
