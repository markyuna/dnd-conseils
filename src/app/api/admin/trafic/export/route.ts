// src/app/api/admin/trafic/export/route.ts
// Export CSV (séparateur « ; », UTF-8 avec BOM pour Excel) des données brutes de la période.

import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/admin-auth";
import { parseFilters, periodFor } from "@/lib/analytics-admin";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_ROWS = 50_000;

const COLUMNS = [
  "date",
  "type",
  "evenement",
  "page",
  "canal",
  "source",
  "referent",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "pays",
  "region",
  "ville",
  "appareil",
  "navigateur",
  "systeme",
  "langue",
  "duree_s",
  "lecture_pct",
] as const;

type Row = {
  created_at: string;
  event_type: string;
  event_name: string | null;
  path: string;
  channel: string | null;
  source: string | null;
  referrer_host: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
  language: string | null;
  duration_s: number | null;
  scroll_pct: number | null;
};

function cell(value: unknown) {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // Neutralise les formules (injection CSV dans Excel).
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function parisDate(iso: string) {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Paris" });
}

export async function GET(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const url = new URL(req.url);
  const filters = parseFilters(Object.fromEntries(url.searchParams));
  const { from, to } = periodFor(filters);

  const rows: Row[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    let query = supabaseAdmin
      .from("analytics_events")
      .select(
        "created_at,event_type,event_name,path,channel,source,referrer_host,utm_source,utm_medium,utm_campaign,country,region,city,device,browser,os,language,duration_s,scroll_pct"
      )
      .gte("created_at", from.toISOString())
      .lt("created_at", to.toISOString())
      .order("created_at", { ascending: true })
      .range(offset, offset + PAGE - 1);

    if (filters.device) query = query.eq("device", filters.device);
    if (filters.country) query = query.eq("country", filters.country);
    // Le filtre canal porte sur la page d'entrée côté tableau de bord ;
    // dans l'export brut on filtre ligne par ligne.
    if (filters.channel) query = query.eq("channel", filters.channel);

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }

  const lines = [
    COLUMNS.join(";"),
    ...rows.map((r) =>
      [
        parisDate(r.created_at),
        r.event_type === "pageview" ? "page vue" : "événement",
        r.event_name,
        r.path,
        r.channel,
        r.source,
        r.referrer_host,
        r.utm_source,
        r.utm_medium,
        r.utm_campaign,
        r.country,
        r.region,
        r.city,
        r.device,
        r.browser,
        r.os,
        r.language,
        r.duration_s,
        r.scroll_pct,
      ]
        .map(cell)
        .join(";")
    ),
  ];

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(`﻿${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="trafic-dndconseils-${filters.range}j-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
