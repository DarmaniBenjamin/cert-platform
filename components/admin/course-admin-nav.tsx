import Link from "next/link";
import { ActiveScroller } from "@/components/ui/active-scroller";

type CourseAdminNavProps = {
  courseId: string;
  active: "overview" | "questions" | "assessments" | "objectives";
};

export function CourseAdminNav({
  courseId,
  active,
}: CourseAdminNavProps) {
  const tabs = [
    {
      label: "Modules & Lessons",
      href: `/admin/courses/${courseId}`,
      key: "overview",
    },
    {
      label: "Question Bank",
      href: `/admin/courses/${courseId}/questions`,
      key: "questions",
    },
    {
      label: "Assessments",
      href: `/admin/courses/${courseId}/assessments`,
      key: "assessments",
    },
    {
      label: "Objectives",
      href: `/admin/courses/${courseId}/objectives`,
      key: "objectives",
    },
  ] as const;

  return (
    <nav className="mt-8 flex gap-2 overflow-x-auto border-b border-border">
      {tabs.map((tab) => {
        const selected = active === tab.key;

        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={selected ? "page" : undefined}
            className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition ${
              selected
                ? "border-emerald-500 text-emerald-600 dark:text-emerald-400"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
      <ActiveScroller />
    </nav>
  );
}
