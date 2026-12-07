"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { label } from "./ui";

export type NavItem = { href: string; title: string; count?: number; /** Red badge: something failed. */ alarm?: boolean };

/**
 * Admin navigation. A fixed left rail on desktop; a scrolling strip across
 * the top on small screens, so every section stays one tap away.
 */
export function Sidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <nav
      aria-label="Admin"
      className="sticky top-0 z-30 flex items-center gap-1 overflow-x-auto border-b border-line-hair bg-bg px-4 py-2 md:h-dvh md:w-56 md:shrink-0 md:flex-col md:items-stretch md:gap-0 md:overflow-visible md:border-r md:border-b-0 md:px-0 md:py-6"
    >
      <Link href="/admin" className="mr-3 shrink-0 font-serif text-lg md:mr-0 md:mb-8 md:px-6">
        Manuel Peña <span className={`${label} ml-1 text-ink-3`}>Admin</span>
      </Link>

      {items.map((item) => {
        const on = active(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={`flex shrink-0 items-center justify-between gap-3 px-3 py-1.5 text-[14px] md:border-l-2 md:px-6 md:py-2 ${
              on ? "text-ink md:border-ink" : "text-ink-2 hover:text-ink md:border-transparent"
            }`}
          >
            {item.title}
            {!!item.count && (
              <span
                className={`${label} px-1.5 py-px text-[10px] tabular-nums ${item.alarm ? "bg-accent text-white" : "bg-dark text-dark-fg"}`}
              >
                {item.count}
              </span>
            )}
          </Link>
        );
      })}

      <a
        href="/"
        target="_blank"
        rel="noreferrer"
        className={`${label} ml-auto shrink-0 px-3 text-ink-3 hover:text-ink md:mt-auto md:ml-0 md:px-6`}
      >
        View site ↗
      </a>
    </nav>
  );
}
