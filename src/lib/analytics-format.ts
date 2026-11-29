// src/lib/analytics-format.ts
// Formatage partagé (serveur et client) pour le tableau de bord trafic.

const numberFmt = new Intl.NumberFormat("fr-FR");
const countryNames = new Intl.DisplayNames(["fr"], { type: "region" });

export function nf(n: number | null | undefined) {
  return numberFmt.format(n ?? 0);
}

export function pct(n: number | null | undefined, digits = 0) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${n.toLocaleString("fr-FR", { maximumFractionDigits: digits })} %`;
}

export function duration(seconds: number | null | undefined) {
  if (!seconds) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r ? `${m} min ${String(r).padStart(2, "0")}` : `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

export function flag(code: string | null | undefined) {
  if (!code || !/^[A-Z]{2}$/i.test(code)) return "🌐";
  return String.fromCodePoint(
    ...code.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
  );
}

export function countryName(code: string | null | undefined) {
  if (!code || code === "??") return "Inconnu";
  try {
    return countryNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

// Codes de région renvoyés par Vercel (ISO 3166-2) pour la France.
const FR_REGIONS: Record<string, string> = {
  IDF: "Île-de-France",
  ARA: "Auvergne-Rhône-Alpes",
  BFC: "Bourgogne-Franche-Comté",
  BRE: "Bretagne",
  CVL: "Centre-Val de Loire",
  COR: "Corse",
  "20R": "Corse",
  GES: "Grand Est",
  HDF: "Hauts-de-France",
  NOR: "Normandie",
  NAQ: "Nouvelle-Aquitaine",
  OCC: "Occitanie",
  PDL: "Pays de la Loire",
  PAC: "Provence-Alpes-Côte d’Azur",
  "77": "Seine-et-Marne",
  "75": "Paris",
  "78": "Yvelines",
  "91": "Essonne",
  "92": "Hauts-de-Seine",
  "93": "Seine-Saint-Denis",
  "94": "Val-de-Marne",
  "95": "Val-d’Oise",
};

// "IDF|FR" -> "Île-de-France, France" ; "Paris|FR" -> "Paris, France"
export function placeLabel(value: string, kind: "region" | "city") {
  const [place, country] = value.split("|");
  const name = kind === "region" && country === "FR" ? FR_REGIONS[place] ?? place : place;
  return country ? `${name}, ${countryName(country)}` : name;
}

export function placeCountry(value: string) {
  return value.split("|")[1] ?? null;
}

export const EVENT_LABELS: Record<string, string> = {
  lead_submitted: "Demande de devis envoyée",
  quote_started: "Formulaire de devis commencé",
  cta_click: "Clic vers la page devis",
  phone_click: "Clic sur le téléphone",
  email_click: "Clic sur l’adresse e-mail",
};

export const GOAL_EVENTS = new Set(["lead_submitted", "phone_click", "email_click"]);

export const DEVICE_LABELS: Record<string, string> = {
  mobile: "Mobile",
  ordinateur: "Ordinateur",
  tablette: "Tablette",
  inconnu: "Inconnu",
};

export const LANGUAGE_LABELS: Record<string, string> = {
  fr: "Français",
  en: "Anglais",
  es: "Espagnol",
  de: "Allemand",
  it: "Italien",
  pt: "Portugais",
  nl: "Néerlandais",
  ar: "Arabe",
  zh: "Chinois",
  "??": "Inconnue",
};

export function deviceIcon(device: string | null | undefined) {
  if (device === "mobile") return "📱";
  if (device === "tablette") return "📲";
  return "💻";
}
