/*
 * Shared admin class names. The admin uses the site's Gallery Dark tokens:
 * square corners, hairline dividers, mono labels. Street-red (accent) is kept
 * for destructive actions and errors only; the primary action is inverted ink.
 */

export const label = "font-mono text-[11px] uppercase tracking-[0.08em]";

type Variant = "primary" | "quiet" | "danger" | "ghost";

const base =
  "inline-flex items-center justify-center gap-2 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors duration-[var(--dur-fast)] disabled:cursor-not-allowed disabled:opacity-40";

const variants: Record<Variant, string> = {
  primary: "bg-dark text-dark-fg hover:bg-ink-2",
  quiet: "border border-line-soft text-ink hover:border-ink",
  danger: "bg-accent text-white hover:brightness-110",
  ghost: "text-ink-2 hover:text-ink",
};

export const btn = (variant: Variant = "quiet", extra = "") => `${base} ${variants[variant]} ${extra}`.trim();

export const input =
  "w-full border border-line-soft bg-bg px-3 py-2 text-[15px] text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none";

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
