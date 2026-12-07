import Link from "next/link";

export type Tab = { id: string; title: string; count?: number };

/** Page tabs as links (?tab=…), so each tab has a URL and works with Back. */
export function Tabs({ tabs, active, base }: { tabs: Tab[]; active: string; base: string }) {
  return (
    <nav aria-label="Sections" className="-mt-2 mb-8 flex gap-6 border-b border-line-hair">
      {tabs.map((t, i) => {
        const on = t.id === active;
        return (
          <Link
            key={t.id}
            href={i === 0 ? base : `${base}?tab=${t.id}`}
            aria-current={on ? "page" : undefined}
            scroll={false}
            className={`-mb-px border-b-2 pb-2.5 text-[14px] ${on ? "border-ink text-ink" : "border-transparent text-ink-3 hover:text-ink"}`}
          >
            {t.title}
            {t.count !== undefined && <span className="ml-1.5 font-mono text-[11px] text-ink-3 tabular-nums">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
