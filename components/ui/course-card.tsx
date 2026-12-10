import Link from "next/link";

type CourseCardProps = {
  name: string;
  fullName: string;
  category: string;
  level: string;
  description: string;
  href?: string;
  /** Shown when known: how many modules and published lessons the course has. */
  modules?: number;
  lessons?: number;
  /** A free course: badge and a "start" link instead of the outline link. */
  free?: boolean;
};

export function CourseCard({ name, fullName, category, level, description, href = "/courses", modules, lessons, free }: CourseCardProps) {
  const counts = [modules ? `${modules} module${modules === 1 ? "" : "s"}` : "", lessons ? `${lessons} lesson${lessons === 1 ? "" : "s"}` : ""].filter(Boolean);
  return (
    <article className="group flex h-full flex-col border-t-2 border-foreground/80 pb-8 pt-5">
      <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
        {category} <span className="mx-1 text-border">/</span> {level}
        {free && (
          <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">FREE · NO CARD</span>
        )}
      </p>

      <h3 className="mt-3 font-display text-[1.75rem] font-medium leading-tight">
        <Link href={href} className="decoration-emerald-500/60 decoration-2 underline-offset-4 transition group-hover:underline">
          {name}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-muted">{fullName}</p>

      <p className="mt-4 line-clamp-5 flex-1 text-[0.9375rem] leading-7 text-muted sm:line-clamp-none">{description}</p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        {counts.length > 0 && <span className="font-mono text-xs text-muted">{counts.join(" · ")}</span>}
        <Link href={href} className="font-medium text-emerald-700 transition hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300">
          {free ? "Start the free course" : "Open the course outline"} <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span>
        </Link>
      </div>
    </article>
  );
}
