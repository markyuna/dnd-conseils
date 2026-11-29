import type { RecentVisit } from "@/lib/analytics-admin";
import {
  EVENT_LABELS,
  GOAL_EVENTS,
  countryName,
  deviceIcon,
  duration,
  flag,
} from "@/lib/analytics-format";

function timeAgo(iso: string, now: number) {
  const diff = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (diff < 60) return "à l’instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  return new Date(iso).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hhmm(iso: string) {
  return new Date(iso).toLocaleTimeString("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const VISIBLE = 10;

function VisitItem({ v, now }: { v: RecentVisit; now: number }) {
  const total = v.pages.reduce((sum, p) => sum + (p.duration ?? 0), 0);
  const converted = v.events.some((e) => e.name === "lead_submitted");
  const place = [v.city, countryName(v.country)].filter(Boolean).join(", ");
  const via =
    v.channel === "Accès direct"
      ? "Accès direct"
      : `${v.source ?? v.channel}${v.source && v.source !== v.channel ? ` (${v.channel})` : ""}`;

  type Step =
    | { kind: "page"; at: string; path: string; duration: number | null; scroll: number | null }
    | { kind: "event"; at: string; name: string; path: string };
  const steps: Step[] = [
    ...v.pages.map((p) => ({ kind: "page" as const, ...p })),
    ...v.events.map((e) => ({ kind: "event" as const, ...e })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <li>
      <details className="group py-3">
        <summary className="flex cursor-pointer list-none items-start gap-3">
          <span className="mt-0.5 text-black/35 transition group-open:rotate-90">›</span>
          <span className="text-xl leading-none" title={countryName(v.country)}>
            {flag(v.country)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-[#17130f]">
              {v.pages[0]?.path ?? "/"}
              {converted && (
                <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                  Demande envoyée
                </span>
              )}
            </span>
            <span className="block text-xs text-black/50">
              {place} · {deviceIcon(v.device)} {v.browser} / {v.os} · via {via}
              {v.utm_campaign ? ` · campagne « ${v.utm_campaign} »` : ""}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-black/45">
            {timeAgo(v.ended, now)}
            <br />
            {v.pages.length} page{v.pages.length > 1 ? "s" : ""}
            {total > 0 ? ` · ${duration(total)}` : ""}
          </span>
        </summary>

        <ol className="ml-9 mt-3 space-y-1.5 border-l border-black/10 pl-4 text-sm">
          {steps.map((s, j) =>
            s.kind === "page" ? (
              <li key={j} className="flex flex-wrap items-baseline gap-x-3">
                <span className="w-11 shrink-0 tabular-nums text-xs text-black/40">{hhmm(s.at)}</span>
                <span className="font-medium text-[#303030]">{s.path}</span>
                <span className="text-xs text-black/45">
                  {s.duration ? duration(s.duration) : "durée inconnue"}
                  {s.scroll !== null ? ` · lu à ${s.scroll} %` : ""}
                </span>
              </li>
            ) : (
              <li key={j} className="flex flex-wrap items-baseline gap-x-3">
                <span className="w-11 shrink-0 tabular-nums text-xs text-black/40">{hhmm(s.at)}</span>
                <span className="rounded-full bg-[#f6f2ee] px-2.5 py-0.5 text-xs text-[#6f5b43]">
                  {GOAL_EVENTS.has(s.name) ? "◎ " : ""}
                  {EVENT_LABELS[s.name] ?? s.name}
                </span>
              </li>
            )
          )}
        </ol>
      </details>
    </li>
  );
}

export default function RecentVisits({ visits, now }: { visits: RecentVisit[]; now: number }) {
  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-[#17130f]">Dernières visites</h2>
      <p className="mt-0.5 text-sm text-black/50">
        7 derniers jours, tous filtres confondus. Ouvrez une visite pour voir son parcours page par page.
      </p>

      {visits.length === 0 ? (
        <p className="mt-4 text-sm text-black/40">Aucune visite récente.</p>
      ) : (
        <>
<ul className="mt-4 divide-y divide-black/[0.06]">
  {visits.slice(0, VISIBLE).map((v, i) => (
    <VisitItem key={`${v.started}-${i}`} v={v} now={now} />
  ))}
</ul>
{visits.length > VISIBLE && (
  <details className="group/more">
    <summary className="mt-2 cursor-pointer list-none rounded-full px-3 py-2 text-center text-sm text-[#8a6f52] hover:bg-[#f6f2ee]">
      <span className="group-open/more:hidden">Afficher {visits.length - VISIBLE} visites de plus</span>
      <span className="hidden group-open/more:inline">Masquer</span>
    </summary>
    <ul className="divide-y divide-black/[0.06]">
      {visits.slice(VISIBLE).map((v, i) => (
        <VisitItem key={`${v.started}-more-${i}`} v={v} now={now} />
      ))}
    </ul>
  </details>
)}
        </>
      )}
    </section>
  );
}
