
import Link from "next/link";

type CourseCardProps = {
  name: string;
  fullName: string;
  category: string;
  level: string;
  description: string;
  href?: string;
};

export function CourseCard({
  name,
  fullName,
  category,
  level,
  description,
  href = "/courses",
}: CourseCardProps) {
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-7 transition duration-300 hover:-translate-y-1 hover:border-emerald-400/40">
      <div className="mb-8 flex items-center justify-between gap-3">
        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-300">
          {category}
        </span>

        <span className="text-xs text-muted">{level}</span>
      </div>

      <h3 className="text-2xl font-semibold text-foreground">{name}</h3>

      <p className="mt-2 text-xs text-muted">{fullName}</p>

      <p className="mt-5 flex-1 text-sm leading-7 text-muted">
        {description}
      </p>

      <div className="mt-7 border-t border-border pt-5">
        <Link
          href={href}
          className="text-sm font-medium text-emerald-600 transition hover:text-emerald-500 dark:text-emerald-300 dark:hover:text-emerald-200"
        >
          Explore program <span className="ml-1">→</span>
        </Link>
      </div>
    </article>
  );
}
