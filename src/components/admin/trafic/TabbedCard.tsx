"use client";

import { useState } from "react";

export type Tab = { key: string; label: string; content: React.ReactNode };

export default function TabbedCard({
  title,
  subtitle,
  tabs,
  footer,
}: {
  title: string;
  subtitle?: string;
  tabs: Tab[];
  footer?: React.ReactNode;
}) {
  const [active, setActive] = useState(tabs[0]?.key);
  const current = tabs.find((t) => t.key === active) ?? tabs[0];

  return (
    <section className="min-w-0 rounded-[1.5rem] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-[#17130f]">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-black/50">{subtitle}</p>}

      {tabs.length > 1 && (
        <div
          role="tablist"
          aria-label={title}
          className="mt-4 inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-[#f6f2ee] p-1"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === current?.key}
              onClick={() => setActive(t.key)}
              className={`rounded-xl px-3.5 py-1.5 text-sm transition ${
                t.key === current?.key
                  ? "bg-white font-medium text-[#17130f] shadow-sm"
                  : "text-black/55 hover:text-[#17130f]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div role="tabpanel" className="mt-5">
        {current?.content}
      </div>

      {footer && <div className="mt-4 text-xs text-black/45">{footer}</div>}
    </section>
  );
}
