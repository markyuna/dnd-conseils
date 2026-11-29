import { nf } from "@/lib/analytics-format";

type Point = { t: string; value: number };

const W = 1000;
const H = 220;

function niceMax(n: number) {
  if (n <= 2) return 2;
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const f = n / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

function formatT(t: string, bucket: "hour" | "day", long = false) {
  // t est une heure locale de Paris sans fuseau : on l'affiche telle quelle.
  const d = new Date(`${t}Z`);
  if (bucket === "hour") {
    return d.toLocaleString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", ...(long ? { weekday: "short", day: "numeric" } : {}) });
  }
  return d.toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", ...(long ? { weekday: "short" } : {}) });
}

function path(points: number[], max: number) {
  if (!points.length) return "";
  const step = points.length > 1 ? W / (points.length - 1) : 0;
  return points
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`)
    .join(" ");
}

export default function TrendChart({
  current,
  previous,
  bucket,
  unit,
}: {
  current: Point[];
  previous: Point[];
  bucket: "hour" | "day";
  unit: string;
}) {
  const prevValues = current.map((_, i) => previous[i]?.value ?? 0);
  const curValues = current.map((p) => p.value);
  const max = niceMax(Math.max(...curValues, ...prevValues, 1));
  const line = path(curValues, max);
  const area = line ? `${line} L${W},${H} L0,${H} Z` : "";
  const n = current.length;
  const labelIdx = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : current.map((_, i) => i);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-5 text-xs text-black/60">
        <span className="flex items-center gap-2">
          <i className="inline-block h-0.5 w-5 rounded bg-[#17130f]" /> Période sélectionnée
        </span>
        <span className="flex items-center gap-2">
          <i className="inline-block h-0.5 w-5 rounded border-t-2 border-dashed border-[#b49a7c]" /> Période précédente
        </span>
      </div>

      <div className="flex gap-3">
        <div className="flex h-[200px] w-8 flex-col justify-between text-right text-[11px] tabular-nums text-black/40">
          <span>{nf(max)}</span>
          <span>{nf(Math.round(max / 2))}</span>
          <span>0</span>
        </div>

        <div className="relative h-[200px] flex-1">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            role="img"
            aria-label={`Évolution des ${unit}`}
          >
            {[0, 0.5, 1].map((f) => (
              <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#000" strokeOpacity={0.06} vectorEffect="non-scaling-stroke" />
            ))}
            <path d={path(prevValues, max)} fill="none" stroke="#b49a7c" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
            <path d={area} fill="#17130f" fillOpacity={0.06} />
            <path d={line} fill="none" stroke="#17130f" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {current.map((p, i) => {
              const w = n > 1 ? W / (n - 1) : W;
              const x = n > 1 ? i * w - w / 2 : 0;
              return (
                <rect key={p.t} x={x} y={0} width={w} height={H} fill="transparent">
                  <title>
                    {`${formatT(p.t, bucket, true)} : ${nf(p.value)} ${unit} (période précédente : ${nf(prevValues[i])})`}
                  </title>
                </rect>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="ml-11 mt-2 flex justify-between text-[11px] text-black/45">
        {labelIdx.map((i) => (
          <span key={i}>{current[i] ? formatT(current[i].t, bucket) : ""}</span>
        ))}
      </div>
    </div>
  );
}
