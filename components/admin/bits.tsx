import { label } from "./ui";

type Tone = "neutral" | "strong" | "danger";

const tones: Record<Tone, string> = {
  neutral: "border border-line-soft text-ink-2",
  strong: "bg-dark text-dark-fg",
  danger: "bg-accent text-white",
};

/** Small status tag: "Password", "Cover", "Pending", "Edited". */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`${label} inline-block px-1.5 py-px text-[10px] whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

/** What to show when a list is empty, with the next step to take. */
export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="border border-dashed border-line-soft px-6 py-14 text-center">
      <p className="m-0 text-[17px] text-ink">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-[14px] text-ink-3">{children}</div>}
    </div>
  );
}

/** A one-line result message after a redirect ("Gallery deleted."). */
export function Notice({ tone = "neutral", children }: { tone?: "neutral" | "danger"; children: React.ReactNode }) {
  return (
    <p
      role="status"
      className={`mb-8 border-l-2 px-4 py-2 text-[14px] ${tone === "danger" ? "border-accent text-ink" : "border-ink text-ink-2"}`}
    >
      {children}
    </p>
  );
}
