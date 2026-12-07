import Link from "next/link";
import { label } from "./ui";

type Props = {
  title: React.ReactNode;
  /** One mono line under the title: counts, status. */
  meta?: React.ReactNode;
  /** Buttons on the right of the title. */
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  children: React.ReactNode;
};

/** The frame every admin page shares: back link, title row, then content. */
export function AdminPage({ title, meta, actions, back, children }: Props) {
  return (
    <main className="min-w-0 flex-1 px-5 pt-8 pb-24 md:px-10 md:pt-10">
      {back && (
        <Link href={back.href} className={`${label} text-ink-3 hover:text-ink`}>
          ← {back.label}
        </Link>
      )}
      <header className="mt-3 flex flex-wrap items-end justify-between gap-4 border-b border-line-hair pb-6">
        <div className="min-w-0">
          <h1 className="m-0 font-serif text-[clamp(30px,3.4vw,44px)] leading-[1.05] font-normal">{title}</h1>
          {meta && <p className={`m-0 mt-2 ${label} text-ink-3`}>{meta}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="mt-8">{children}</div>
    </main>
  );
}

/** A labelled block inside a page. */
export function Section({
  title,
  aside,
  children,
  className = "",
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${className.includes("mt-") ? "" : "mt-12 first:mt-0"} ${className}`}>
      <div className="flex items-baseline justify-between gap-4 border-b border-line-hair pb-2">
        <h2 className={`m-0 ${label} font-normal text-ink-2`}>{title}</h2>
        {aside && <span className={`${label} text-ink-3`}>{aside}</span>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
