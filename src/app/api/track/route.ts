// src/app/api/track/route.ts
// Réception des pages vues, du temps passé / défilement et des événements.
// Public, mais validé et filtré.

import { NextResponse } from "next/server";

import {
  classifyTraffic,
  cleanInt,
  cleanString,
  cleanUuid,
  hostFromUrl,
  isBot,
  parseUserAgent,
  visitorHash,
} from "@/lib/analytics";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRODUCTION_HOST = "dndconseils.fr";
const ALLOWED_EVENTS = new Set([
  "lead_submitted",
  "cta_click",
  "phone_click",
  "email_click",
  "quote_started",
]);

function ok() {
  // Toujours 204 : le client n'a pas à connaître le résultat.
  return new NextResponse(null, { status: 204 });
}

function decode(v: string | null) {
  if (!v) return null;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export async function POST(req: Request) {
  try {
    const userAgent = req.headers.get("user-agent");
    if (isBot(userAgent)) return ok();

    // Seul le site de production alimente les statistiques (pas les previews
    // Vercel ni le développement local), sauf si ANALYTICS_TRACK_ALL_HOSTS=1.
    const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "").replace(/^www\./, "");
    if (process.env.ANALYTICS_TRACK_ALL_HOSTS !== "1" && !host.endsWith(PRODUCTION_HOST)) {
      return ok();
    }

    const raw = await req.json().catch(() => null);
    if (!raw || typeof raw !== "object") return ok();
    const body = raw as Record<string, unknown>;

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
      req.headers.get("x-real-ip") ??
      "unknown";
    const hash = visitorHash(ip, userAgent!);

    // Temps passé et défilement : mise à jour de la page vue correspondante.
    if (body.type === "engagement") {
      const pvId = cleanUuid(body.pv_id);
      const duration = cleanInt(body.duration, 0, 1800);
      const scroll = cleanInt(body.scroll, 0, 100);
      if (!pvId || duration === null) return ok();

      const { error } = await supabaseAdmin
        .from("analytics_events")
        .update({ duration_s: duration, scroll_pct: scroll })
        .eq("pv_id", pvId)
        .eq("visitor_hash", hash);
      if (error) console.error("analytics engagement error:", error.message);
      return ok();
    }

    const path = cleanString(body.path, 300);
    if (!path || !path.startsWith("/")) return ok();
    // Jamais de suivi de l'espace admin ni des routes techniques.
    if (path.startsWith("/admin") || path.startsWith("/api")) return ok();

    const type = body.type === "event" ? "event" : "pageview";
    const eventName = cleanString(body.name, 50);
    if (type === "event" && (!eventName || !ALLOWED_EVENTS.has(eventName))) {
      return ok();
    }

    let referrerHost = hostFromUrl(cleanString(body.referrer, 500));
    const internal =
      type === "event" ||
      (!!referrerHost && (referrerHost === host || referrerHost.endsWith(PRODUCTION_HOST)));
    if (internal) referrerHost = null;

    const utmSource = cleanString(body.utm_source, 100);
    const utmMedium = cleanString(body.utm_medium, 100);
    const utmCampaign = cleanString(body.utm_campaign, 100);
    const { channel, source } = classifyTraffic({
      referrerHost,
      utmSource,
      utmMedium,
      internal,
    });

    const ua = parseUserAgent(userAgent!);
    const language = cleanString(
      req.headers.get("accept-language")?.split(",")[0]?.split("-")[0],
      8
    );

    const { error } = await supabaseAdmin.from("analytics_events").insert({
      event_type: type,
      event_name: type === "event" ? eventName : null,
      path,
      pv_id: type === "pageview" ? cleanUuid(body.pv_id) : null,
      visitor_hash: hash,
      referrer_host: referrerHost,
      source,
      channel,
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      // En-têtes de géolocalisation fournis par Vercel (aucune IP conservée).
      country: req.headers.get("x-vercel-ip-country"),
      region: decode(req.headers.get("x-vercel-ip-country-region")),
      city: decode(req.headers.get("x-vercel-ip-city")),
      device: ua.device,
      browser: ua.browser,
      os: ua.os,
      language,
    });

    if (error) console.error("analytics insert error:", error.message);
  } catch (err) {
    console.error("analytics track error:", err);
  }

  return ok();
}
