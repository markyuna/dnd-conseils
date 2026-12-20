// src/lib/antispam.ts
//
// Défenses anti-spam du formulaire de contact (sans service externe) :
// - champ piège (honeypot) rempli par les robots qui remplissent tout le formulaire ;
// - délai minimal entre l'affichage de la page et l'envoi (les robots qui postent
//   directement du JSON sur l'API n'envoient pas ce jeton ou envoient trop vite) ;
// - limite d'envois par IP (en mémoire : « au mieux » sur du serverless, chaque
//   instance a son propre compteur).

const MIN_FILL_MS = 2500;
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

const IP_LIMIT = 5;
const IP_WINDOW_MS = 60 * 60 * 1000;

export const EMAIL_LIMIT_PER_HOUR = 3;

const ipHits = new Map<string, number[]>();

export type SpamVerdict = "ok" | "bot" | "stale-form";

/**
 * "bot"        : à ignorer silencieusement (on répond succès sans rien enregistrer).
 * "stale-form" : jeton absent/invalide (ancien onglet ouvert avant la mise en ligne) :
 *                on répond par une erreur honnête pour ne pas perdre un vrai lead.
 */
export function checkBotSignals(body: Record<string, unknown>): SpamVerdict {
  const honeypot = body.website;
  if (typeof honeypot === "string" && honeypot.trim() !== "") return "bot";

  const startedAt = body.startedAt;
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt) || startedAt <= 0) {
    return "stale-form";
  }

  const elapsed = Date.now() - startedAt;
  if (elapsed < MIN_FILL_MS) return "bot";
  if (elapsed > MAX_FORM_AGE_MS) return "stale-form";

  return "ok";
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Retourne true si l'IP a dépassé la limite (et enregistre la tentative sinon). */
export function isIpRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);

  if (recent.length >= IP_LIMIT) {
    ipHits.set(ip, recent);
    return true;
  }

  recent.push(now);
  ipHits.set(ip, recent);

  // Évite que la Map grossisse indéfiniment.
  if (ipHits.size > 5000) {
    for (const [key, hits] of ipHits) {
      if (hits.every((t) => now - t >= IP_WINDOW_MS)) ipHits.delete(key);
    }
  }

  return false;
}

export function isPlausibleEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}
