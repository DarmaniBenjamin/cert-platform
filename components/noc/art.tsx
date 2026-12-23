"use client";

import { artSrc, portraitOf } from "@/lib/noc/art";

/**
 * A story illustration, 16:9. Lazy-loaded, with a small and a large WebP so a phone or a slow
 * PC never downloads more than it shows. Until the picture exists, a calm placeholder with the
 * scene's title takes its place.
 */
export function StoryImage({ name, alt, title, eager, className = "" }: { name: string; alt: string; title: string; eager?: boolean; className?: string }) {
  const src = artSrc(name);
  if (!src)
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative flex aspect-video w-full items-end overflow-hidden rounded-xl bg-[radial-gradient(ellipse_at_30%_20%,#1f5f6b_0%,transparent_60%),radial-gradient(ellipse_at_80%_90%,#7a4b1f_0%,transparent_55%),linear-gradient(150deg,#0f2a33,#1a1f2e)] ${className}`}
      >
        <span className="m-4 rounded-full bg-black/35 px-3 py-1 text-[0.6875rem] font-medium tracking-wide text-white/75">{title}</span>
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src.full}
      srcSet={`${src.small} 800w, ${src.full} 1600w`}
      sizes={SIZES}
      alt={alt}
      width={1600}
      height={900}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`aspect-video w-full rounded-xl bg-[#14232b] object-cover ${className}`}
    />
  );
}

const SIZES = "(max-width: 900px) 100vw, 800px";

/**
 * Fetch a story picture ahead of time, in the same size the card will ask for (the browser
 * picks from the same srcset), and resolve once it's decoded, or after `wait` ms regardless.
 */
export function preloadStory(name: string, wait = 2500): Promise<void> {
  const src = artSrc(name);
  if (!src || typeof window === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const image = new Image();
    image.sizes = SIZES;
    image.srcset = `${src.small} 800w, ${src.full} 1600w`;
    image.src = src.full;
    const timer = window.setTimeout(resolve, wait);
    image
      .decode()
      .catch(() => undefined)
      .finally(() => {
        window.clearTimeout(timer);
        resolve();
      });
  });
}

const TONES: Record<string, string> = { marcus: "bg-amber-500 text-black", renee: "bg-rose-700 text-white", tasha: "bg-emerald-600 text-white" };

/** A person's round avatar: their portrait when it exists, otherwise their initials. */
export function Avatar({ person, name, size = "h-8 w-8" }: { person: string; name: string; size?: string }) {
  const src = portraitOf(person);
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2);
  if (src)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src.small} alt="" width={64} height={64} loading="lazy" decoding="async" className={`${size} shrink-0 rounded-full object-cover`} />;
  return <span className={`flex ${size} shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-bold ${TONES[person] ?? "bg-slate-500 text-white"}`}>{initials}</span>;
}
