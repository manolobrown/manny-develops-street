import type { Metadata } from "next";
import Image from "next/image";
import { findSeries } from "@/content/series";
import { seriesCover } from "@/lib/photos";

// Sign-in, second factor, forgot and reset: outside the admin shell, never indexed or cached.
export const metadata: Metadata = {
  title: { default: "Sign in · Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/** A frame from the work fills the left half; the form sits on the right. */
export default function AuthLayout(props: LayoutProps<"/admin">) {
  const series = findSeries("after-dark")!;
  const photo = seriesCover(series);
  return (
    <div data-theme="dark" className="grid min-h-dvh bg-bg text-ink md:grid-cols-[1.15fr_1fr]">
      <div className="relative hidden overflow-hidden bg-viewer md:block">
        <Image
          src={photo.src}
          alt=""
          fill
          priority
          sizes="55vw"
          placeholder="blur"
          blurDataURL={photo.blurDataURL}
          className="object-cover opacity-80"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-8 pt-24">
          <p className="m-0 font-serif text-[28px] leading-tight text-white">Manuel Peña</p>
          <p className="m-0 mt-1 font-mono text-[11px] tracking-[0.08em] text-white/70 uppercase">
            {photo.label} · {series.title}
          </p>
        </div>
      </div>
      <main className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-[380px]">{props.children}</div>
      </main>
    </div>
  );
}
