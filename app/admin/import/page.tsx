import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";
import { hasErrors, listPackages, loadPackage, objectiveCoverage } from "@/lib/content/package";
import { previewImport, summarise, type ItemAction, type PlanItem } from "@/lib/content/importer";
import { ImportButton } from "@/components/admin/import-button";
import { BundleImport } from "@/components/admin/bundle-import";

export const instant = false;

const ACTION_LABEL: Record<ItemAction, { text: string; style: string }> = {
  create: { text: "New", style: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  update: { text: "Update draft", style: "bg-sky-500/10 text-sky-700 dark:text-sky-400" },
  unchanged: { text: "Already imported", style: "bg-background text-muted" },
  "keep-edited": { text: "Kept: edited in admin", style: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  "keep-published": { text: "Kept: published", style: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  deleted: { text: "Skipped: deleted in admin", style: "bg-background text-muted" },
};

function ItemRow({ item }: { item: PlanItem }) {
  const label = ACTION_LABEL[item.action];
  return (
    <li className="flex items-start justify-between gap-4 px-6 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="mr-2 text-xs uppercase tracking-wide text-muted">{item.kind}</span>
        {item.label}
      </span>
      <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${label.style}`}>{label.text}</span>
    </li>
  );
}

/** Result of the import that just ran, read back from the audit log. */
async function ImportedNotice({ slug }: { slug: string }) {
  // Found through the importer's record, so it still works after the course's slug is changed in the admin.
  const record = await prisma.contentImport.findUnique({ where: { key: `${slug}/course/course` }, select: { recordId: true } });
  const course = await prisma.course.findUnique({ where: record ? { id: record.recordId } : { slug }, select: { id: true } });
  const entry = course
    ? await prisma.adminAuditLog.findFirst({
        where: { action: "content.import", targetType: "course", targetId: course.id },
        orderBy: { createdAt: "desc" },
      })
    : null;
  if (!course) return null;
  return (
    <div role="status" className="border-b border-border bg-emerald-500/10 px-6 py-4 text-sm text-emerald-700 dark:text-emerald-400">
      <p className="font-semibold">Import complete. Everything new was saved as an unpublished draft.</p>
      {entry && <p className="mt-1">{entry.summary}</p>}
      <Link href={`/admin/courses/${course.id}`} className="mt-2 inline-block font-semibold underline underline-offset-2">
        Open the course to review and publish →
      </Link>
    </div>
  );
}

async function PackageCard({ slug, justImported }: { slug: string; justImported: boolean }) {
  const pkg = await loadPackage(slug);
  const preview = await previewImport(pkg);
  const errors = preview.problems.filter((problem) => problem.level === "error");
  const warnings = preview.problems.filter((problem) => problem.level === "warning");
  const totals = summarise(preview.items);
  const pendingChanges = preview.items.filter((item) => item.action === "create" || item.action === "update").length;
  const lessons = pkg.modules.reduce((sum, mod) => sum + mod.lessons.length, 0);
  const questions = pkg.modules.reduce((sum, mod) => sum + mod.questions.length, 0);
  const visible = preview.items.filter((item) => item.kind !== "objective");
  const coverage = objectiveCoverage(pkg);
  const percent = coverage.total ? Math.round((coverage.covered / coverage.total) * 100) : 0;

  return (
    <section className="mt-8 rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-border px-6 py-5">
        <div>
          <p className="kicker">content/courses/{slug}</p>
          <h2 className="mt-2 text-xl font-bold">{pkg.details.fullName || slug}</h2>
          <p className="mt-1 text-sm text-muted">
            {pkg.modules.length} modules · {lessons} lessons · {questions} bank questions · {pkg.objectives.length} objectives
          </p>
        </div>
        <ImportButton
          slug={slug}
          disabled={hasErrors(pkg) || errors.length > 0}
          pendingChanges={pendingChanges}
          publishedUpdates={preview.items.filter((item) => item.action === "keep-published").length}
        />
      </div>

      {justImported && <ImportedNotice slug={slug} />}

      <div className="grid gap-3 border-b border-border px-6 py-5 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {totals.map((row) => (
          <div key={row.kind} className="rounded-xl bg-background/60 p-3">
            <p className="text-xs capitalize text-muted">{row.kind === "quiz" ? "Module quizzes" : `${row.kind}s`}</p>
            <p className="mt-1 font-semibold">
              {row.create} new{row.update ? ` · ${row.update} update` : ""}
            </p>
            {(row.unchanged > 0 || row.kept > 0) && (
              <p className="mt-0.5 text-xs text-muted">
                {row.unchanged ? `${row.unchanged} already in` : ""}
                {row.unchanged && row.kept ? " · " : ""}
                {row.kept ? `${row.kept} kept as is` : ""}
              </p>
            )}
          </div>
        ))}
      </div>

      {coverage.total > 0 && (
        <details className="border-b border-border px-6 py-4">
          <summary className="cursor-pointer text-sm">
            <span className="font-semibold">Exam objective coverage: {coverage.covered} of {coverage.total} ({percent}%)</span>
            <span className="text-muted"> · objectives taught by at least one lesson in this package</span>
          </summary>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-background">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
          </div>
          {coverage.missing.length > 0 && (
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
              {coverage.missing.map((objective) => (
                <li key={objective.code}>
                  <span className="font-mono text-foreground">{objective.code}</span> {objective.title}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      {errors.length > 0 && (
        <div className="border-b border-border px-6 py-5">
          <h3 className="text-sm font-semibold text-red-500">
            {errors.length} problem{errors.length === 1 ? "" : "s"} to fix before importing
          </h3>
          <ul className="mt-3 space-y-1.5 text-sm">
            {errors.map((problem, index) => (
              <li key={index} className="rounded-lg bg-red-500/5 px-3 py-2">
                <span className="font-mono text-xs text-muted">
                  {problem.file}
                  {problem.line ? `:${problem.line}` : ""}
                </span>
                <br />
                {problem.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <details className="border-b border-border px-6 py-4">
          <summary className="cursor-pointer text-sm font-semibold text-amber-600 dark:text-amber-400">
            {warnings.length} reminder{warnings.length === 1 ? "" : "s"} (don&apos;t block the import)
          </summary>
          <ul className="mt-3 space-y-1.5 text-sm">
            {warnings.map((problem, index) => (
              <li key={index} className="text-muted">
                <span className="font-mono text-xs">
                  {problem.file}
                  {problem.line ? `:${problem.line}` : ""}
                </span>{" "}
                {problem.message}
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="px-0 py-3">
        <summary className="cursor-pointer px-6 py-1 text-sm font-semibold">What will happen ({visible.length} items)</summary>
        <ul className="mt-2 divide-y divide-border">
          {visible.map((item) => (
            <ItemRow key={`${item.kind}-${item.key}`} item={item} />
          ))}
        </ul>
      </details>
    </section>
  );
}

/** Shown while a package is read and compared with the database, so the page opens straight away. */
function PackageCardLoading({ slug }: { slug: string }) {
  return (
    <section aria-busy className="mt-8 rounded-2xl border border-border bg-surface px-6 py-5">
      <p className="kicker">content/courses/{slug}</p>
      <div className="mt-3 h-6 w-64 max-w-full animate-pulse rounded-md bg-background" />
      <p className="mt-3 text-sm text-muted">Checking the package against the database…</p>
    </section>
  );
}

export default async function AdminImportPage({ searchParams }: { searchParams: Promise<{ imported?: string }> }) {
  await requireAdminPage();
  const { imported } = await searchParams;
  // Reads files and the database per request.
  await io();
  const slugs = await listPackages();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-6 py-12 lg:px-10">
        <p className="kicker">Admin management</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Import courses</h1>
        <p className="mt-3 max-w-3xl text-sm text-muted">
          Course packages in the project&apos;s <code className="rounded bg-surface px-1.5 py-0.5 text-xs">content/courses</code> folder. Everything is checked
          first; new lessons and questions are saved as unpublished drafts. Lessons you have edited or published are never overwritten, and student
          records are never touched.
        </p>

        <BundleImport />

        <h2 className="mt-12 text-lg font-semibold">Course packages in content/courses</h2>
        {slugs.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
            No course packages found in content/courses.
          </div>
        ) : (
          slugs.map((slug) => (
            <Suspense key={slug} fallback={<PackageCardLoading slug={slug} />}>
              <PackageCard slug={slug} justImported={imported === slug} />
            </Suspense>
          ))
        )}

        <div className="mt-8">
          <Link href="/admin" className="text-sm font-medium text-emerald-600 hover:text-emerald-500 dark:text-emerald-400">
            ← Back to admin
          </Link>
        </div>
      </div>
    </main>
  );
}
