"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { trackEvent } from "@/lib/track";

// Mesure d'audience first-party : aucun cookie, aucune IP stockée.
// - Page vue + temps d'attention réel (onglet visible) + profondeur de défilement.
// - Clics téléphone / email / vers /devis et début de saisie du devis.
// - Ignore l'espace admin, le "Do Not Track" et les navigateurs marqués "dnd_no_track".
//   Pour t'exclure de tes propres visites : localStorage.setItem("dnd_no_track", "1")

type PageState = {
  pvId: string;
  visibleMs: number;
  visibleSince: number | null;
  maxScroll: number;
};

type TrackerState = {
  page: PageState | null;
  lastPath: string | null;
  lastUrl: string | null;
};

function canTrack(): boolean {
  if (navigator.doNotTrack === "1") return false;
  try {
    if (localStorage.getItem("dnd_no_track")) return false;
  } catch {
    /* stockage indisponible : on continue */
  }
  return true;
}

function send(payload: Record<string, unknown>) {
  const body = JSON.stringify(payload);
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
  } else {
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  }
}

function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function scrollPct(): number {
  const doc = document.documentElement;
  const total = doc.scrollHeight;
  if (!total) return 100;
  return Math.min(100, Math.round(((window.scrollY + window.innerHeight) / total) * 100));
}

function pause(page: PageState) {
  if (page.visibleSince !== null) {
    page.visibleMs += performance.now() - page.visibleSince;
    page.visibleSince = null;
  }
}

// Envoie le temps cumulé (peut être appelé plusieurs fois : la valeur est écrasée).
function flushEngagement(page: PageState) {
  pause(page);
  if (page.visibleMs < 1000) return;
  send({
    type: "engagement",
    pv_id: page.pvId,
    duration: Math.round(page.visibleMs / 1000),
    scroll: page.maxScroll,
  });
}

export default function PageViewTracker() {
  const pathname = usePathname();
  const state = useRef<TrackerState>({ page: null, lastPath: null, lastUrl: null });

  // Nouvelle page vue à chaque changement de route.
  useEffect(() => {
    const s = state.current;
    if (!pathname || s.lastPath === pathname) return;

    if (s.page) flushEngagement(s.page);
    s.page = null;

    // 1re page : référent réel. Pages suivantes : navigation interne.
    const referrer = s.lastUrl ?? (document.referrer || null);
    s.lastPath = pathname;
    s.lastUrl = window.location.href;

    if (pathname.startsWith("/admin") || !canTrack()) return;

    const pvId = newId();
    s.page = {
      pvId,
      visibleMs: 0,
      visibleSince: document.visibilityState === "visible" ? performance.now() : null,
      maxScroll: scrollPct(),
    };

    const params = new URLSearchParams(window.location.search);
    send({
      type: "pageview",
      pv_id: pvId,
      path: pathname,
      referrer,
      utm_source: params.get("utm_source"),
      utm_medium: params.get("utm_medium"),
      utm_campaign: params.get("utm_campaign"),
    });
  }, [pathname]);

  // Attention, défilement et conversions : écouteurs globaux, posés une fois.
  useEffect(() => {
    const s = state.current;
    let ticking = false;

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        if (s.page) s.page.maxScroll = Math.max(s.page.maxScroll, scrollPct());
      });
    }

    function onVisibility() {
      if (!s.page) return;
      if (document.visibilityState === "hidden") {
        flushEngagement(s.page);
      } else if (s.page.visibleSince === null) {
        s.page.visibleSince = performance.now();
      }
    }

    function onPageHide() {
      if (s.page) flushEngagement(s.page);
    }

    function onClick(event: MouseEvent) {
      if (window.location.pathname.startsWith("/admin")) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      const href = anchor?.getAttribute("href");
      if (!href) return;

      if (href.startsWith("tel:")) {
        trackEvent("phone_click");
      } else if (href.startsWith("mailto:")) {
        trackEvent("email_click");
      } else {
        try {
          const url = new URL(href, window.location.origin);
          if (
            url.origin === window.location.origin &&
            url.pathname === "/devis" &&
            window.location.pathname !== "/devis"
          ) {
            trackEvent("cta_click");
          }
        } catch {
          /* href invalide : on ignore */
        }
      }
    }

    let quoteStartedOn: string | null = null;
    function onInput(event: Event) {
      if (window.location.pathname !== "/devis") return;
      if (quoteStartedOn === s.page?.pvId) return;
      if (!(event.target as Element | null)?.closest?.("form")) return;
      quoteStartedOn = s.page?.pvId ?? "sans-id";
      trackEvent("quote_started");
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("click", onClick);
    document.addEventListener("input", onInput);
    document.addEventListener("change", onInput);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("click", onClick);
      document.removeEventListener("input", onInput);
      document.removeEventListener("change", onInput);
    };
  }, []);

  return null;
}
