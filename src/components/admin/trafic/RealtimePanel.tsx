"use client";

import { useEffect, useState } from "react";

import { countryName, deviceIcon, flag, nf } from "@/lib/analytics-format";
import type { Realtime } from "@/lib/analytics-admin";

const REFRESH_MS = 30_000;

export default function RealtimePanel({ initial }: { initial: Realtime | null }) {
  const [data, setData] = useState<Realtime | null>(initial);
  // Heure fournie par la base (identique serveur/navigateur : pas d'écart d'hydratation).
  const [updatedAt, setUpdatedAt] = useState<string | null>(initial?.now ?? null);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/admin/trafic/realtime", { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as Realtime;
        if (!cancelled) {
          setData(json);
          setUpdatedAt(json.now);
        }
      } catch {
        /* réseau indisponible : on réessaiera */
      }
    }

    const id = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const perMinute = data?.per_minute ?? [];
  const max = Math.max(...perMinute.map((m) => m.pageviews), 1);

  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold text-[#17130f]">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          </span>
          En ce moment
        </h2>
        <p className="text-right text-xs text-black/40">
          Actualisé toutes les 30 s
          {updatedAt && (
            <>
              <br />
              {new Date(updatedAt).toLocaleTimeString("fr-FR", {
                timeZone: "Europe/Paris",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </>
          )}
        </p>
      </div>

      {!data ? (
        <p className="mt-4 text-sm text-black/45">Données temps réel indisponibles.</p>
      ) : (
        <div className="mt-4 grid gap-6 lg:grid-cols-[220px_1fr_1fr]">
          <div>
            <p className="text-5xl font-semibold tabular-nums text-[#17130f]">{nf(data.active)}</p>
            <p className="mt-1 text-sm text-black/55">
              visiteur{data.active > 1 ? "s" : ""} actif{data.active > 1 ? "s" : ""} (5 dernières minutes)
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs text-black/45">Pages vues par minute · 30 dernières minutes</p>
            <div className="flex h-24 items-end gap-[3px]">
              {perMinute.map((m) => (
                <span
                  key={m.t}
                  className="flex-1 rounded-t bg-[#17130f]/80"
                  style={{ height: m.pageviews ? `${Math.max((m.pageviews / max) * 100, 8)}%` : "2px", opacity: m.pageviews ? 1 : 0.25 }}
                  title={`${new Date(m.t).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })} : ${m.pageviews} page(s)`}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-black/40">
              <span>−30 min</span>
              <span>maintenant</span>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.12em] text-black/40">Pages consultées</p>
            {data.visitors.length === 0 ? (
              <p className="text-sm text-black/45">Personne pour le moment.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {data.visitors.map((v, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span title={countryName(v.country)}>{flag(v.country)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-[#17130f]">{v.path}</span>
                    <span className="shrink-0 text-xs text-black/45">
                      {deviceIcon(v.device)} {v.city ?? countryName(v.country)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
