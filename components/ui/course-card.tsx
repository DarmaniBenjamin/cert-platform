import Link from "next/link";
import { CourseIcon, courseTone } from "@/components/ui/course-icon";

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

/** A course as a glass card with its icon, tinted and lit in the icon's colour. The whole card is the link. */
export function CourseCard({ name, fullName, category, level, description, href = "/courses", modules, lessons, free }: CourseCardProps) {
  const counts = [modules ? `${modules} module${modules === 1 ? "" : "s"}` : "", lessons ? `${lessons} lesson${lessons === 1 ? "" : "s"}` : ""].filter(Boolean);
  return (
    <article className="spot spot-lift tone group flex h-full flex-col p-6 sm:p-7" style={{ "--glow-a": courseTone(name, category) } as React.CSSProperties}>
      <CourseIcon name={name} category={category} size={52} />
      <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 font-mono text-[0.6875rem] uppercase tracking-wide text-muted">
        <span>{category}</span>
        <span className="tone-text opacity-60">/</span>
        <span>{level}</span>
        {free && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">FREE · NO CARD</span>}
      </p>

      <h3 className="mt-3 font-display text-2xl font-semibold leading-tight">
        <Link href={href} className="after:absolute after:inset-0 after:rounded-[inherit]">
          {name}
        </Link>
      </h3>
      <p className="mt-1.5 text-sm text-muted">{fullName}</p>

      <div className="mt-4 flex-1">
        <p className="line-clamp-3 text-[0.9375rem] leading-7 text-muted">{description}</p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        {counts.length > 0 && <span className="font-mono text-xs text-muted">{counts.join(" · ")}</span>}
        <span className="tone-text ml-auto font-medium">
          {free ? "Start the free course" : "Open the course outline"} <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1.5">→</span>
        </span>
      </div>
    </article>
  );
}
