"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Option = { value: string; label: string };

export default function FiltersBar({
  current,
  ranges,
  devices,
  countries,
  channels,
}: {
  current: { range: string; device: string | null; country: string | null; channel: string | null };
  ranges: Option[];
  devices: Option[];
  countries: Option[];
  channels: Option[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function urlWith(patch: Partial<typeof current>) {
    const next = { ...current, ...patch };
    const params = new URLSearchParams();
    params.set("range", next.range);
    if (next.device) params.set("device", next.device);
    if (next.country) params.set("country", next.country);
    if (next.channel) params.set("channel", next.channel);
    return `/admin/trafic?${params.toString()}`;
  }

  function go(patch: Partial<typeof current>) {
    startTransition(() => router.push(urlWith(patch)));
  }

  const exportParams = new URLSearchParams(urlWith({}).split("?")[1]);
  const hasFilter = current.device || current.country || current.channel;

  const select =
    "rounded-full border border-black/10 bg-white px-4 py-2 text-sm text-[#17130f] outline-none focus:border-[#b49a7c]";

  return (
    <div className={`space-y-4 transition-opacity ${pending ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        {ranges.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => go({ range: r.value })}
            className={`rounded-full px-4 py-2 text-sm transition ${
              r.value === current.range
                ? "bg-[#17130f] text-white"
                : "bg-white text-[#17130f] hover:bg-[#17130f]/5"
            }`}
          >
            {r.label}
          </button>
        ))}

        <a
          href={`/api/admin/trafic/export?${exportParams.toString()}`}
          className="ml-auto rounded-full border border-black/10 bg-white px-4 py-2 text-sm text-[#17130f] transition hover:bg-[#17130f]/5"
        >
          ⬇ Exporter (CSV)
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="f-channel">Canal</label>
        <select
          id="f-channel"
          className={select}
          value={current.channel ?? ""}
          onChange={(e) => go({ channel: e.target.value || null })}
        >
          <option value="">Tous les canaux</option>
          {channels.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="f-country">Pays</label>
        <select
          id="f-country"
          className={select}
          value={current.country ?? ""}
          onChange={(e) => go({ country: e.target.value || null })}
        >
          <option value="">Tous les pays</option>
          {countries.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="f-device">Appareil</label>
        <select
          id="f-device"
          className={select}
          value={current.device ?? ""}
          onChange={(e) => go({ device: e.target.value || null })}
        >
          <option value="">Tous les appareils</option>
          {devices.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        {hasFilter && (
          <Link
            href={urlWith({ device: null, country: null, channel: null })}
            className="rounded-full px-3 py-2 text-sm text-[#8a6f52] underline-offset-4 hover:underline"
          >
            Effacer les filtres
          </Link>
        )}
      </div>
    </div>
  );
}
