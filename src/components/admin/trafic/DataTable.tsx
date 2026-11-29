import Link from "next/link";

export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  strong?: boolean;
};

// Tableau avec barre de fond proportionnelle à la valeur principale.
export default function DataTable<T>({
  rows,
  header,
  label,
  columns,
  barValue,
  href,
  empty = "Pas encore de données sur cette période.",
}: {
  rows: T[];
  header: string;
  label: (row: T) => React.ReactNode;
  columns: Column<T>[];
  barValue: (row: T) => number;
  href?: (row: T) => string | null;
  empty?: string;
}) {
  if (!rows.length) return <p className="text-sm text-black/40">{empty}</p>;
  const max = Math.max(...rows.map(barValue), 1);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[300px]">
        <div className="flex items-end gap-2 px-3 pb-2 text-[11px] uppercase tracking-[0.12em] text-black/40 sm:gap-3">
          <span className="hidden flex-1 sm:block">{header}</span>
          <span className="flex-1 sm:hidden" />
          {columns.map((c) => (
            <span key={c.key} className="w-16 shrink-0 text-right leading-tight sm:w-24 sm:whitespace-nowrap">
              {c.label}
            </span>
          ))}
        </div>

        <ul className="space-y-1.5">
          {rows.map((row, i) => {
            const link = href?.(row) ?? null;
            const content = (
              <>
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 rounded-xl bg-[#b49a7c]/[0.18]"
                  style={{ width: `${Math.max((barValue(row) / max) * 100, 2)}%` }}
                />
                {/* Mobile : libellé sur sa propre ligne, chiffres en dessous. */}
                <span className="relative min-w-0 basis-full truncate text-[#303030] sm:basis-auto sm:flex-1">
                  {label(row)}
                </span>
                <span className="relative flex-1 sm:hidden" />
                {columns.map((c) => (
                  <span
                    key={c.key}
                    className={`relative w-16 shrink-0 text-right tabular-nums sm:w-24 ${
                      c.strong ? "font-semibold text-[#17130f]" : "text-black/55"
                    }`}
                  >
                    {c.render(row)}
                  </span>
                ))}
              </>
            );

            const cls =
              "relative flex flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden rounded-xl px-3 py-2.5 text-sm sm:flex-nowrap sm:gap-3";

            return (
              <li key={i}>
                {link ? (
                  <Link href={link} className={`${cls} transition hover:bg-[#f6f2ee]`} title="Filtrer sur cette valeur">
                    {content}
                  </Link>
                ) : (
                  <div className={cls}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
