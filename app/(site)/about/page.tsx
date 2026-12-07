import Image from "next/image";
import { PageHeader } from "@/components/ui/PageHeader";
import { JsonLd } from "@/components/seo/JsonLd";
import type { Metadata } from "next";
import { getPerson, getSiteContent } from "@/lib/site-content";

// Copy is edited in /admin/site.
export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteContent();
  return { title: "About", description: seo.aboutDescription, alternates: { canonical: "/about" } };
}

export default async function AboutPage() {
  const [{ about }, person] = await Promise.all([getSiteContent(), getPerson()]);
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", ...person }} />
      <PageHeader
        label="About"
        mastCenter="Statement · Bio"
        mastRight={<span>Working since 2016</span>}
        title="Manuel Peña"
        lede={about.lede}
      />

      <section className="grid gap-12 px-pad py-pad-y md:grid-cols-[1fr_1.4fr] md:gap-16">
        <figure className="m-0 md:sticky md:top-[100px] md:self-start">
          <div className="relative aspect-[4/5] w-full overflow-hidden bg-bg-2">
            <Image
              src={about.headshot.src}
              alt="Manuel Peña"
              fill
              sizes="(min-width: 768px) 40vw, 100vw"
              className="object-cover"
            />
          </div>
          <figcaption className="mt-3 font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-3">
            {about.headshotCaption}
          </figcaption>
        </figure>

        <div className="flex flex-col gap-14">
          <section className="flex flex-col gap-4">
            <h2 className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              Artist statement
            </h2>
            <p className="m-0 font-sans font-light text-[clamp(20px,2.2vw,28px)] leading-[1.4] tracking-[-0.012em]">
              {about.statementLead}
            </p>
            <p className="m-0 font-sans font-light text-[17px] leading-[1.55] text-ink-2 whitespace-pre-line">
              {about.statement}
            </p>
          </section>

          <section className="flex flex-col gap-4 border-t border-line-hair pt-10">
            <h2 className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              Bio (short)
            </h2>
            <p className="m-0 font-sans font-light text-[17px] leading-[1.55] text-ink-2 whitespace-pre-line">
              {about.bio}
            </p>
          </section>

        </div>
      </section>
    </>
  );
}
