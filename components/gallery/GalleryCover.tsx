import Image from "next/image";

type CoverPhoto = { id: string; src: string; blurDataURL: string; alt: string };

/**
 * The gallery's opening: the cover photo full-bleed (cover chosen in Lightroom
 * or on the admin page, else the first photo), with the title, date, note and
 * a "View photos" prompt over a bottom scrim. Password galleries never get
 * here before the password, so the photo is never shown to strangers.
 */
export function GalleryCover({
  photo,
  title,
  description,
  dateLabel,
  count,
}: {
  photo: CoverPhoto | undefined;
  title: string;
  description: string | null;
  dateLabel: string;
  count: number;
}) {
  const meta = [dateLabel, `${count} ${count === 1 ? "photo" : "photos"}`].filter(Boolean).join(" · ");

  if (!photo) {
    // No photos yet: a plain typographic opening.
    return (
      <header data-gallery-cover className="px-pad pt-16 pb-12">
        <p className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">Manuel Peña · Shared gallery</p>
        <h1 className="mt-6 mb-0 text-[clamp(44px,7vw,112px)] font-medium leading-[0.92] tracking-[-0.045em] [text-wrap:balance]">
          {title}
        </h1>
        {description && <p className="mt-6 mb-0 max-w-[60ch] whitespace-pre-line text-ink-2">{description}</p>}
      </header>
    );
  }

  return (
    <header
      data-gallery-cover
      data-cover-photo={photo.id}
      className="relative flex h-[100svh] min-h-[520px] flex-col justify-between overflow-hidden bg-viewer text-white"
    >
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        priority
        sizes="100vw"
        placeholder="blur"
        blurDataURL={photo.blurDataURL}
        className="object-cover"
      />
      {/* Scrims keep the type readable on any photo without dimming the whole frame. */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

      <p className="relative m-0 px-pad pt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-white/80">
        Manuel Peña · Shared gallery
      </p>

      <div className="relative px-pad pb-10 md:pb-14">
        {meta && <p className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-white/75">{meta}</p>}
        <h1 className="mt-4 mb-0 max-w-[18ch] text-[clamp(44px,8vw,128px)] font-medium leading-[0.92] tracking-[-0.045em] [text-wrap:balance]">
          {title}
        </h1>
        {description && (
          <p className="mt-5 mb-0 max-w-[52ch] whitespace-pre-line text-[clamp(16px,1.5vw,19px)] leading-[1.45] text-white/85">
            {description}
          </p>
        )}
        <a
          href="#photos"
          className="mt-8 inline-flex items-center gap-3 border border-white/70 px-5 py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-white transition-colors hover:bg-white hover:text-black"
        >
          View photos <span aria-hidden>↓</span>
        </a>
      </div>
    </header>
  );
}
