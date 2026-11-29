// src/app/admin/trafic/page.tsx

import { redirect } from "next/navigation";

import AdminNav from "@/components/admin/AdminNav";
import { EventsCard, FunnelCard } from "@/components/admin/trafic/ConversionCards";
import DataTable, { type Column } from "@/components/admin/trafic/DataTable";
import FiltersBar from "@/components/admin/trafic/FiltersBar";
import Heatmap from "@/components/admin/trafic/Heatmap";
import KpiGrid from "@/components/admin/trafic/KpiGrid";
import RealtimePanel from "@/components/admin/trafic/RealtimePanel";
import RecentVisits from "@/components/admin/trafic/RecentVisits";
import TabbedCard from "@/components/admin/trafic/TabbedCard";
import TrendChart from "@/components/admin/trafic/TrendChart";
import Navbar from "@/components/Navbar";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { CHANNELS } from "@/lib/analytics";
import {
  RANGES,
  countLeads,
  fetchOverview,
  fetchRealtime,
  fetchRecentVisits,
  parseFilters,
  periodFor,
  type DimRow,
  type Filters,
  type Overview,
  type Realtime,
  type RecentVisit,
} from "@/lib/analytics-admin";
import {
  DEVICE_LABELS,
  LANGUAGE_LABELS,
  countryName,
  duration,
  flag,
  nf,
  pct,
  placeCountry,
  placeLabel,
} from "@/lib/analytics-format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hrefWith(filters: Filters, patch: Partial<Filters>) {
  const next = { ...filters, ...patch };
  const params = new URLSearchParams({ range: next.range });
  if (next.device) params.set("device", next.device);
  if (next.country) params.set("country", next.country);
  if (next.channel) params.set("channel", next.channel);
  return `/admin/trafic?${params.toString()}`;
}

function share(n: number, total: number) {
  return total ? pct((n / total) * 100) : "—";
}

export default async function AdminTraficPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin");
  }

  const filters = parseFilters(await searchParams);
  const { cfg, from, to, prevFrom } = periodFor(filters);

  const [curRes, prevRes, leads, realtimeRes, recentRes] = await Promise.all([
    fetchOverview(filters, from, to, cfg.bucket),
    fetchOverview(filters, prevFrom, from, cfg.bucket),
    countLeads(from, to),
    fetchRealtime(),
    fetchRecentVisits(25),
  ]);

  const cur = curRes.data as Overview | null;
  const prev = prevRes.data as Overview | null;
  const realtime = (realtimeRes.data as Realtime | null) ?? null;
  const recent = (recentRes.data as RecentVisit[] | null) ?? [];
  const now = to.getTime();

  const visitorsTotal = cur?.kpis.visitors ?? 0;

  // Colonnes réutilisées par les tableaux.
  const acquisitionCols: Column<DimRow>[] = [
    { key: "visitors", label: "Visiteurs", render: (r) => nf(r.visitors), strong: true },
    { key: "bounce", label: "Rebond", render: (r) => pct(r.bounce) },
    { key: "leads", label: "Demandes", render: (r) => (r.leads ? nf(r.leads) : "—") },
  ];
  const shareCols: Column<DimRow>[] = [
    { key: "visitors", label: "Visiteurs", render: (r) => nf(r.visitors), strong: true },
    { key: "share", label: "Part", render: (r) => share(r.visitors, visitorsTotal) },
  ];
  const geoCols: Column<DimRow>[] = [
    ...shareCols,
    { key: "leads", label: "Demandes", render: (r) => (r.leads ? nf(r.leads) : "—") },
  ];

  const dimTable = (
    rows: DimRow[] | undefined,
    header: string,
    cols: Column<DimRow>[],
    opts: { label?: (r: DimRow) => React.ReactNode; href?: (r: DimRow) => string | null; empty?: string } = {}
  ) => (
    <DataTable
      rows={rows ?? []}
      header={header}
      columns={cols}
      barValue={(r) => r.visitors}
      label={opts.label ?? ((r) => r.label)}
      href={opts.href}
      empty={opts.empty}
    />
  );

  const prevSeries = prev?.series ?? [];
  const chartFor = (key: "visitors" | "visits" | "pageviews", unit: string) => (
    <TrendChart
      bucket={cfg.bucket}
      unit={unit}
      current={(cur?.series ?? []).map((p) => ({ t: p.t, value: p[key] }))}
      previous={prevSeries.map((p) => ({ t: p.t, value: p[key] }))}
    />
  );

  const activeFilters = [
    filters.channel && `canal « ${filters.channel} »`,
    filters.country && `pays « ${countryName(filters.country)} »`,
    filters.device && `appareil « ${DEVICE_LABELS[filters.device] ?? filters.device} »`,
  ].filter(Boolean);

  return (
    <>
      <Navbar variant="minimal" />

      <main className="min-h-screen bg-[#f6f2ee] px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-7xl space-y-6">
          <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="mb-2 text-sm uppercase tracking-[0.3em] text-[#b49a7c]">Admin</p>
              <h1 className="text-4xl font-semibold text-[#17130f]">Trafic du site</h1>
              <p className="mt-2 text-sm text-black/55">
                Mesure d’audience interne, sans cookie et sans adresse IP conservée.
              </p>
            </div>
            <AdminNav active="trafic" />
          </header>

          <FiltersBar
            current={filters}
            ranges={RANGES.map((r) => ({ value: r.value, label: r.label }))}
            channels={CHANNELS.map((c) => ({ value: c, label: c }))}
            devices={(cur?.options.devices ?? ["mobile", "ordinateur", "tablette"]).map((d) => ({
              value: d,
              label: DEVICE_LABELS[d] ?? d,
            }))}
            countries={(cur?.options.countries ?? []).map((c) => ({
              value: c,
              label: `${flag(c)} ${countryName(c)}`,
            }))}
          />

          {activeFilters.length > 0 && (
            <p className="text-sm text-[#6f5b43]">Filtré sur {activeFilters.join(", ")}.</p>
          )}

          <RealtimePanel initial={realtime} />

          {curRes.error || !cur ? (
            <div className="rounded-[1.5rem] bg-white p-8 text-sm text-[#303030] shadow-sm">
              <p className="mb-2 font-semibold text-[#17130f]">
                Les statistiques détaillées ne sont pas encore disponibles.
              </p>
              <p>
                Exécutez la migration <code>supabase/migrations/20261129_analytics_v2.sql</code> dans le SQL
                Editor de Supabase, puis rechargez cette page.
              </p>
              {curRes.error && <p className="mt-3 text-xs text-black/40">{curRes.error.message}</p>}
            </div>
          ) : (
            <>
              <KpiGrid
                kpis={[
                  { label: "Visiteurs uniques", value: nf(cur.kpis.visitors), current: cur.kpis.visitors, previous: prev?.kpis.visitors ?? 0 },
                  { label: "Visites", value: nf(cur.kpis.visits), current: cur.kpis.visits, previous: prev?.kpis.visits ?? 0 },
                  { label: "Pages vues", value: nf(cur.kpis.pageviews), current: cur.kpis.pageviews, previous: prev?.kpis.pageviews ?? 0 },
                  {
                    label: "Pages / visite",
                    value: cur.kpis.pages_per_visit.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
                    current: cur.kpis.pages_per_visit,
                    previous: prev?.kpis.pages_per_visit ?? 0,
                  },
                  { label: "Durée moyenne", value: duration(cur.kpis.avg_duration), current: cur.kpis.avg_duration, previous: prev?.kpis.avg_duration ?? 0 },
                  {
                    label: "Taux de rebond",
                    value: pct(cur.kpis.bounce_rate),
                    current: cur.kpis.bounce_rate,
                    previous: prev?.kpis.bounce_rate ?? 0,
                    mode: "points",
                    inverse: true,
                  },
                  {
                    label: "Demandes envoyées",
                    value: nf(cur.kpis.lead_visits),
                    current: cur.kpis.lead_visits,
                    previous: prev?.kpis.lead_visits ?? 0,
                    hint: activeFilters.length ? undefined : `${nf(leads)} dans le CRM`,
                  },
                  {
                    label: "Taux de conversion",
                    value: pct(cur.kpis.conversion_rate, 1),
                    current: cur.kpis.conversion_rate,
                    previous: prev?.kpis.conversion_rate ?? 0,
                    mode: "points",
                  },
                ]}
              />

              <TabbedCard
                title="Évolution"
                subtitle={`${cfg.label} · comparé à la période précédente`}
                tabs={[
                  { key: "visitors", label: "Visiteurs", content: chartFor("visitors", "visiteurs") },
                  { key: "visits", label: "Visites", content: chartFor("visits", "visites") },
                  { key: "pageviews", label: "Pages vues", content: chartFor("pageviews", "pages vues") },
                ]}
              />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Heatmap data={cur.heatmap} />
                <FunnelCard steps={cur.funnel} />
              </div>

              <TabbedCard
                title="Pages"
                subtitle="Contenus consultés"
                footer="Temps moyen = attention réelle (onglet visible). Lecture = profondeur de défilement moyenne. Taux de sortie = part des vues de la page qui terminent la visite."
                tabs={[
                  {
                    key: "top",
                    label: "Les plus vues",
                    content: (
                      <DataTable
                        rows={cur.top_pages}
                        header="Page"
                        barValue={(r) => r.views}
                        label={(r) => r.label}
                        columns={[
                          { key: "views", label: "Vues", render: (r) => nf(r.views), strong: true },
                          { key: "visitors", label: "Visiteurs", render: (r) => nf(r.visitors) },
                          { key: "time", label: "Temps moy.", render: (r) => duration(r.avg_time) },
                          { key: "scroll", label: "Lecture", render: (r) => (r.avg_scroll === null ? "—" : pct(r.avg_scroll)) },
                        ]}
                      />
                    ),
                  },
                  {
                    key: "entry",
                    label: "Entrée",
                    content: (
                      <DataTable
                        rows={cur.entry_pages}
                        header="Page d’entrée"
                        barValue={(r) => r.visits}
                        label={(r) => r.label}
                        columns={[
                          { key: "visits", label: "Visites", render: (r) => nf(r.visits), strong: true },
                          { key: "bounce", label: "Rebond", render: (r) => pct(r.bounce) },
                          { key: "leads", label: "Demandes", render: (r) => (r.leads ? nf(r.leads) : "—") },
                        ]}
                      />
                    ),
                  },
                  {
                    key: "exit",
                    label: "Sortie",
                    content: (
                      <DataTable
                        rows={cur.exit_pages}
                        header="Page de sortie"
                        barValue={(r) => r.exits}
                        label={(r) => r.label}
                        columns={[
                          { key: "exits", label: "Sorties", render: (r) => nf(r.exits), strong: true },
                          { key: "rate", label: "Taux", render: (r) => pct(r.exit_rate) },
                        ]}
                      />
                    ),
                  },
                ]}
              />

              <TabbedCard
                title="Acquisition"
                subtitle="D’où viennent vos visiteurs (canal de la page d’entrée). Cliquez sur un canal pour filtrer."
                footer="« Assistants IA » regroupe ChatGPT, Perplexity, Claude, Gemini, Copilot… Ajoutez ?utm_source=… à vos liens (Google Business, Instagram, e-mails) pour les suivre précisément."
                tabs={[
                  {
                    key: "channel",
                    label: "Canaux",
                    content: dimTable(cur.dims.channel, "Canal", acquisitionCols, {
                      href: (r) => hrefWith(filters, { channel: r.label }),
                    }),
                  },
                  { key: "source", label: "Sources", content: dimTable(cur.dims.source, "Source", acquisitionCols) },
                  {
                    key: "referrer",
                    label: "Référents",
                    content: dimTable(cur.dims.referrer, "Site référent", acquisitionCols, {
                      empty: "Aucun site référent sur cette période.",
                    }),
                  },
                  {
                    key: "utm_source",
                    label: "Source UTM",
                    content: dimTable(cur.dims.utm_source, "utm_source", acquisitionCols, {
                      empty: "Aucun lien taggé utm_source.",
                    }),
                  },
                  {
                    key: "utm_medium",
                    label: "Support UTM",
                    content: dimTable(cur.dims.utm_medium, "utm_medium", acquisitionCols, {
                      empty: "Aucun lien taggé utm_medium.",
                    }),
                  },
                  {
                    key: "utm_campaign",
                    label: "Campagnes",
                    content: dimTable(cur.dims.utm_campaign, "utm_campaign", acquisitionCols, {
                      empty: "Aucune campagne UTM.",
                    }),
                  },
                ]}
              />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <TabbedCard
                  title="Géographie"
                  subtitle={`${nf(visitorsTotal)} visiteur${visitorsTotal > 1 ? "s" : ""}`}
                  tabs={[
                    {
                      key: "country",
                      label: "Pays",
                      content: dimTable(cur.dims.country, "Pays", geoCols, {
                        label: (r) => `${flag(r.label)} ${countryName(r.label)}`,
                        href: (r) => (r.label === "??" ? null : hrefWith(filters, { country: r.label })),
                      }),
                    },
                    {
                      key: "region",
                      label: "Régions",
                      content: dimTable(cur.dims.region, "Région", geoCols, {
                        label: (r) => `${flag(placeCountry(r.label))} ${placeLabel(r.label, "region")}`,
                      }),
                    },
                    {
                      key: "city",
                      label: "Villes",
                      content: dimTable(cur.dims.city, "Ville", geoCols, {
                        label: (r) => `${flag(placeCountry(r.label))} ${placeLabel(r.label, "city")}`,
                      }),
                    },
                  ]}
                />

                <TabbedCard
                  title="Technologie"
                  subtitle="Appareils, logiciels et langues"
                  tabs={[
                    {
                      key: "device",
                      label: "Appareils",
                      content: dimTable(cur.dims.device, "Appareil", shareCols, {
                        label: (r) => DEVICE_LABELS[r.label] ?? r.label,
                        href: (r) => (r.label === "inconnu" ? null : hrefWith(filters, { device: r.label })),
                      }),
                    },
                    { key: "browser", label: "Navigateurs", content: dimTable(cur.dims.browser, "Navigateur", shareCols) },
                    { key: "os", label: "Systèmes", content: dimTable(cur.dims.os, "Système", shareCols) },
                    {
                      key: "language",
                      label: "Langues",
                      content: dimTable(cur.dims.language, "Langue du navigateur", shareCols, {
                        label: (r) => LANGUAGE_LABELS[r.label] ?? r.label,
                      }),
                    },
                  ]}
                />
              </div>

              <EventsCard events={cur.events} visitors={visitorsTotal} />
            </>
          )}

          <RecentVisits visits={recent} now={now} />

          <p className="pb-6 text-center text-xs text-black/40">
            Une visite = pages consultées sans pause de plus de 30 min. Un visiteur est compté une fois par jour
            (identifiant renouvelé quotidiennement, par respect de la vie privée).
          </p>
        </div>
      </main>
    </>
  );
}
