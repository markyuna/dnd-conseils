// src/lib/analytics.ts
// Helpers serveur pour la mesure d'audience first-party (sans cookie, sans IP stockée).

import "server-only";
import { createHash } from "crypto";

const BOT_REGEX =
  /bot|crawler|spider|crawl|slurp|headless|lighthouse|pagespeed|gtmetrix|facebookexternalhit|whatsapp|preview|monitor|uptime|curl|wget|python-requests|axios|node-fetch|go-http|java\/|httpclient|vercel-screenshot/i;

export function isBot(userAgent: string | null): boolean {
  if (!userAgent) return true;
  return BOT_REGEX.test(userAgent);
}

export function parseUserAgent(ua: string) {
  const device = /ipad|tablet|playbook|silk/i.test(ua)
    ? "tablette"
    : /mobi|iphone|android/i.test(ua)
      ? "mobile"
      : "ordinateur";

  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /samsungbrowser/i.test(ua)
        ? "Samsung Internet"
        : /firefox|fxios/i.test(ua)
          ? "Firefox"
          : /chrome|crios/i.test(ua)
            ? "Chrome"
            : /safari/i.test(ua)
              ? "Safari"
              : "Autre";

  const os = /windows/i.test(ua)
    ? "Windows"
    : /iphone|ipad|ipod/i.test(ua)
      ? "iOS"
      : /android/i.test(ua)
        ? "Android"
        : /mac os x|macintosh/i.test(ua)
          ? "macOS"
          : /linux/i.test(ua)
            ? "Linux"
            : "Autre";

  return { device, browser, os };
}

// ---------------------------------------------------------------------------
// Canaux d'acquisition
// ---------------------------------------------------------------------------

export const CHANNELS = [
  "Accès direct",
  "Recherche naturelle",
  "Recherche payante",
  "Assistants IA",
  "Réseaux sociaux",
  "Email",
  "Campagnes",
  "Sites référents",
] as const;

export type Channel = (typeof CHANNELS)[number] | "Interne";

// L'ordre compte : les assistants IA avant les moteurs (gemini.google.com…).
const AI_ASSISTANTS: [string, string][] = [
  ["chatgpt", "ChatGPT"],
  ["openai", "ChatGPT"],
  ["perplexity", "Perplexity"],
  ["claude.ai", "Claude"],
  ["gemini", "Gemini"],
  ["bard.google.com", "Gemini"],
  ["copilot", "Copilot"],
  ["mistral", "Mistral Le Chat"],
  ["deepseek", "DeepSeek"],
  ["grok", "Grok"],
  ["meta.ai", "Meta AI"],
  ["you.com", "You.com"],
  ["phind", "Phind"],
];

const SEARCH_ENGINES: [string, string][] = [
  ["google", "Google"],
  ["bing", "Bing"],
  ["duckduckgo", "DuckDuckGo"],
  ["qwant", "Qwant"],
  ["ecosia", "Ecosia"],
  ["yahoo", "Yahoo"],
  ["brave", "Brave"],
  ["yandex", "Yandex"],
  ["baidu", "Baidu"],
  ["startpage", "Startpage"],
  ["lilo", "Lilo"],
];

const SOCIALS: [string, string][] = [
  ["instagram", "Instagram"],
  ["ig", "Instagram"],
  ["facebook", "Facebook"],
  ["fb", "Facebook"],
  ["fb.com", "Facebook"],
  ["fb.me", "Facebook"],
  ["linkedin", "LinkedIn"],
  ["lnkd.in", "LinkedIn"],
  ["t.co", "X / Twitter"],
  ["twitter", "X / Twitter"],
  ["x.com", "X / Twitter"],
  ["youtube", "YouTube"],
  ["youtu.be", "YouTube"],
  ["tiktok", "TikTok"],
  ["pinterest", "Pinterest"],
  ["reddit", "Reddit"],
  ["threads", "Threads"],
  ["snapchat", "Snapchat"],
  ["whatsapp", "WhatsApp"],
  ["messenger", "Messenger"],
  ["telegram", "Telegram"],
  ["bsky", "Bluesky"],
];

const PAID_MEDIUMS = /^(cpc|ppc|paid|paidsearch|paid_search|sea|ads?)$/i;
const EMAIL_MEDIUMS = /mail|newsletter/i;

// Clé avec un point : domaine exact ou sous-domaine (t.co ne matche pas microsoft.com).
// Clé sans point : un des libellés du domaine (google -> www.google.fr, com.google.android…).
function match(value: string, list: [string, string][]): string | null {
  const v = value.toLowerCase().trim();
  const labels = v.split(/[.\s/]+/);
  for (const [key, label] of list) {
    if (key.includes(".")) {
      if (v === key || v.endsWith(`.${key}`)) return label;
    } else if (labels.includes(key)) {
      return label;
    }
  }
  return null;
}

export function classifyTraffic(input: {
  referrerHost: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  internal: boolean;
}): { channel: Channel; source: string } {
  const { referrerHost, utmSource, utmMedium, internal } = input;

  if (internal) return { channel: "Interne", source: "Interne" };

  if (utmSource || utmMedium) {
    const src = utmSource ?? "";
    const ai = src ? match(src, AI_ASSISTANTS) : null;
    if (ai) return { channel: "Assistants IA", source: ai };

    if (utmMedium && PAID_MEDIUMS.test(utmMedium)) {
      return {
        channel: "Recherche payante",
        source: (src && match(src, SEARCH_ENGINES)) || src || "Annonces",
      };
    }
    if (utmMedium && EMAIL_MEDIUMS.test(utmMedium)) {
      return { channel: "Email", source: src || "Email" };
    }
    const social = src ? match(src, SOCIALS) : null;
    if (social) return { channel: "Réseaux sociaux", source: social };
    const search = src ? match(src, SEARCH_ENGINES) : null;
    if (search) return { channel: "Recherche naturelle", source: search };
    if (src) return { channel: "Campagnes", source: src };
  }

  if (!referrerHost) return { channel: "Accès direct", source: "Direct" };

  const ai = match(referrerHost, AI_ASSISTANTS);
  if (ai) return { channel: "Assistants IA", source: ai };
  // Webmails avant les moteurs (mail.google.com n'est pas une recherche Google).
  if (/(^|\.)(mail|webmail)\.|outlook\.|gmail\./i.test(referrerHost)) {
    return { channel: "Email", source: "Email" };
  }
  const search = match(referrerHost, SEARCH_ENGINES);
  if (search) return { channel: "Recherche naturelle", source: search };
  const social = match(referrerHost, SOCIALS);
  if (social) return { channel: "Réseaux sociaux", source: social };
  return { channel: "Sites référents", source: referrerHost };
}

// ---------------------------------------------------------------------------

// Hash quotidien : le sel change chaque jour (Europe/Paris), donc un visiteur
// n'est pas reconnaissable d'un jour à l'autre et l'IP n'est jamais stockée.
export function visitorHash(ip: string, userAgent: string): string {
  const day = new Intl.DateTimeFormat("fr-CA", {
    timeZone: "Europe/Paris",
  }).format(new Date());
  const secret =
    process.env.ANALYTICS_SALT ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "dnd-analytics";

  return createHash("sha256")
    .update(`${secret}:${day}:${ip}:${userAgent}`)
    .digest("hex")
    .slice(0, 32);
}

export function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed || null;
}

export function cleanInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, Math.round(value)));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function cleanUuid(value: unknown): string | null {
  return typeof value === "string" && UUID_RE.test(value) ? value.toLowerCase() : null;
}

export function hostFromUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}
