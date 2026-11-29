// src/lib/analytics-admin.ts
// Lecture des statistiques pour l'espace admin (serveur uniquement).

import "server-only";

import { supabaseAdmin } from "@/lib/supabase-admin";

export type DimRow = {
  label: string;
  visitors: number;
  visits: number;
  bounce: number;
  leads: number;
  avg_duration: number | null;
};

export type Overview = {
  bucket: "hour" | "day";
  kpis: {
    visitors: number;
    visits: number;
    pageviews: number;
    pages_per_visit: number;
    avg_duration: number;
    bounce_rate: number;
    lead_visits: number;
    conversion_rate: number;
  };
  series: { t: string; visitors: number; visits: number; pageviews: number }[];
  heatmap: { dow: number; hour: number; visits: number }[];
  dims: Partial<Record<
    | "channel" | "source" | "referrer" | "utm_source" | "utm_medium" | "utm_campaign"
    | "country" | "region" | "city" | "device" | "browser" | "os" | "language",
    DimRow[]
  >>;
  top_pages: { label: string; views: number; visitors: number; avg_time: number | null; avg_scroll: number | null }[];
  entry_pages: { label: string; visits: number; bounce: number; leads: number }[];
  exit_pages: { label: string; exits: number; exit_rate: number | null }[];
  events: { label: string; total: number; visitors: number; pages: { label: string; total: number }[] }[];
  funnel: { step: string; label: string; visitors: number }[];
  options: { countries: string[]; devices: string[] };
};

export type Realtime = {
  now: string;
  active: number;
  per_minute: { t: string; pageviews: number }[];
  pages: { label: string; visitors: number }[];
  visitors: {
    path: string; at: string; country: string | null; city: string | null;
    device: string | null; browser: string | null; os: string | null;
  }[];
};

export type RecentVisit = {
  started: string;
  ended: string;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  language: string | null;
  channel: string;
  source: string | null;
  referrer: string | null;
  utm_campaign: string | null;
  pages: { path: string; at: string; duration: number | null; scroll: number | null }[];
  events: { name: string; at: string; path: string }[];
};

export const RANGES = [
  { value: "1", label: "24 h", days: 1, bucket: "hour" as const },
  { value: "7", label: "7 jours", days: 7, bucket: "day" as const },
  { value: "30", label: "30 jours", days: 30, bucket: "day" as const },
  { value: "90", label: "90 jours", days: 90, bucket: "day" as const },
  { value: "365", label: "12 mois", days: 365, bucket: "day" as const },
];

export type Filters = {
  range: string;
  device: string | null;
  country: string | null;
  channel: string | null;
};

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => {
    const v = sp[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s && s.length <= 60 ? s : null;
  };
  const range = RANGES.some((r) => r.value === one("range")) ? one("range")! : "30";
  return { range, device: one("device"), country: one("country"), channel: one("channel") };
}

export function periodFor(filters: Filters, now = new Date()) {
  const cfg = RANGES.find((r) => r.value === filters.range) ?? RANGES[2];
  const ms = cfg.days * 24 * 60 * 60 * 1000;
  const to = now;
  const from = new Date(to.getTime() - ms);
  const prevFrom = new Date(from.getTime() - ms);
  return { cfg, from, to, prevFrom };
}

export async function fetchOverview(filters: Filters, from: Date, to: Date, bucket: "hour" | "day") {
  return supabaseAdmin.rpc("analytics_overview", {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    p_bucket: bucket,
    p_device: filters.device,
    p_country: filters.country,
    p_channel: filters.channel,
  });
}

export async function fetchRealtime() {
  return supabaseAdmin.rpc("analytics_realtime");
}

export async function fetchRecentVisits(limit = 25) {
  return supabaseAdmin.rpc("analytics_recent_visits", { p_limit: limit });
}

export async function countLeads(from: Date, to: Date) {
  const { count } = await supabaseAdmin
    .from("contact_requests")
    .select("id", { count: "exact", head: true })
    .gte("created_at", from.toISOString())
    .lt("created_at", to.toISOString());
  return count ?? 0;
}
