import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { getAccess } from "@/lib/billing/access";
import { certificateUrl, nextCourseAfter } from "@/lib/certificates";
import { StudentFrame } from "@/components/student/student-frame";
import { CertificateActions } from "@/components/certificates/certificate-actions";
import { Logo } from "@/components/ui/logo";

export const instant = false;

/** Certificate codes look like PP-7KQ2-M9XD; anything else is not a certificate. */
const CODE = /^PP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

async function load(id: string) {
  await io();
  if (!CODE.test(id)) return null;
  return prisma.certificate.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      issuedAt: true,
      studentId: true,
      course: {
        select: {
          slug: true,
          name: true,
          fullName: true,
          isFree: true,
          modules: { select: { lessons: { where: { isPublished: true }, select: { labId: true } } } },
        },
      },
    },
  });
}

const issued = (date: Date) => date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const certificate = await load((await params).id);
  if (!certificate) return { title: "Certificate not found · PassPath" };
  return {
    title: `${certificate.name} · ${certificate.course.name} certificate · PassPath`,
    description: `${certificate.name} completed ${certificate.course.fullName} on PassPath, ${issued(certificate.issuedAt)}.`,
    // The page is for people given the link (an employer checking it); it isn't listed in search engines.
    robots: { index: false, follow: false },
  };
}

/**
 * A certificate of completion. Anyone with the link sees it and that it's genuine; the student
 * who earned it also gets the LinkedIn, print and share buttons, and the next step.
 */
export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const certificate = await load((await params).id);
  if (!certificate) notFound();

  const viewer = await getStudent();
  const owner = viewer?.id === certificate.studentId;
  const { course } = certificate;
  const lessons = course.modules.flatMap((module) => module.lessons);
  const labs = lessons.filter((lesson) => lesson.labId).length;
  const url = certificateUrl(certificate.id);
  const date = issued(certificate.issuedAt);

  const addToProfile =
    "https://www.linkedin.com/profile/add?" +
    new URLSearchParams({
      startTask: "CERTIFICATION_NAME",
      name: course.fullName,
      organizationName: "PassPath",
      issueYear: String(certificate.issuedAt.getUTCFullYear()),
      issueMonth: String(certificate.issuedAt.getUTCMonth() + 1),
      certUrl: url,
      certId: certificate.id,
    });
  const share = `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url })}`;

  // After a free course, the owner is shown the course it leads into.
  const next = owner && course.isFree ? await nextCourseAfter(course.slug) : null;
  const access = next && viewer ? await getAccess(viewer.id) : null;
  const trialOffer = !!access && access.billingOn && access.level === "none" && !access.subscription && access.settings.trialDays > 0;

  return (
    <StudentFrame>
      {/* Printing shows the certificate alone, on one landscape page. */}
      <style>{`@media print {
  @page { size: landscape; margin: 0; }
  body * { visibility: hidden !important; }
  #certificate, #certificate * { visibility: visible !important; }
  #certificate { position: fixed; inset: 0; margin: 0; border-radius: 0; box-shadow: none; display: flex; flex-direction: column; justify-content: center; }
}`}</style>
      <div className="mx-auto max-w-4xl">
        <article
          id="certificate"
          className="relative overflow-hidden rounded-lg border border-border bg-white px-6 py-10 text-center text-[#0b1411] shadow-sm sm:px-14 sm:py-14 [print-color-adjust:exact]"
        >
          <div aria-hidden className="pointer-events-none absolute inset-3 rounded border-2 border-emerald-600/70 sm:inset-4" />
          <div aria-hidden className="pointer-events-none absolute inset-5 rounded border border-emerald-600/30 sm:inset-6" />
          <div className="relative">
            <div className="flex justify-center text-2xl font-bold tracking-tight [&_span_span_span]:text-emerald-600!">
              <Logo />
            </div>
            <p className="mt-8 font-mono text-[0.6875rem] uppercase tracking-[0.3em] text-emerald-700">Certificate of completion</p>
            <p className="mt-6 text-sm text-[#4b5d56]">This certifies that</p>
            <h1 className="mt-3 break-words font-display text-4xl leading-tight sm:text-5xl">{certificate.name}</h1>
            <p className="mt-5 text-sm text-[#4b5d56]">has successfully completed</p>
            <p className="mt-2 text-xl font-semibold sm:text-2xl">{course.fullName}</p>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-[#4b5d56]">
              {course.modules.length} modules · {lessons.length} lessons{labs ? ` · ${labs} hands-on labs graded on Cisco IOS commands` : ""}, with every module quiz passed.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-6 border-t border-[#d7e3de] pt-6 text-xs sm:flex-row sm:gap-16">
              <div>
                <p className="font-mono uppercase tracking-wider text-[#6b7f77]">Issued</p>
                <p className="mt-1 text-sm font-semibold">{date}</p>
              </div>
              <div>
                <p className="font-mono uppercase tracking-wider text-[#6b7f77]">Certificate ID</p>
                <p className="mt-1 font-mono text-sm font-semibold">{certificate.id}</p>
              </div>
              <div>
                <p className="font-mono uppercase tracking-wider text-[#6b7f77]">Verify at</p>
                <p className="mt-1 break-all text-sm font-semibold">{url.replace(/^https?:\/\//, "")}</p>
              </div>
            </div>
          </div>
        </article>

        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <span className="text-emerald-600 dark:text-emerald-400">✓</span> Genuine: issued by PassPath to {certificate.name} on {date}.
        </p>

        {owner && (
          <section className="mt-8">
            <h2 className="text-xl font-semibold">Show it off</h2>
            <p className="mt-1 mb-4 text-sm text-muted">
              Add it to the Licenses &amp; certifications section of your LinkedIn profile: the ID and link are filled in for you, so anyone can check it.
            </p>
            <CertificateActions addToProfile={addToProfile} share={share} url={url} />
          </section>
        )}

        {next && (
          <section className="mt-10 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-6 sm:p-8">
            <p className="kicker">Your next step</p>
            <h2 className="mt-3 text-2xl sm:text-3xl">You&apos;ve already started {next.name}.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
              Addressing, switches, routers, DHCP and your first configurations are the foundation of the CCNA exam, and you&apos;ve built
              them with real commands. The {next.fullName} course picks up right here: VLANs to solve the guest Wi-Fi problem, subnetting,
              OSPF, security, wireless and automation, with a lab for every lesson and timed mock exams. Your account and progress carry over.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              {trialOffer ? (
                <Link href="/dashboard/billing" className="rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
                  Start your {access!.settings.trialDays}-day free trial
                </Link>
              ) : null}
              <Link
                href={`/courses/${next.slug}`}
                className={
                  trialOffer
                    ? "text-link text-sm font-medium"
                    : "rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                }
              >
                See what&apos;s in {next.name}
              </Link>
            </div>
          </section>
        )}

        {!owner && (
          <p className="mt-8 text-sm text-muted">
            Want one of your own?{" "}
            <Link href={`/courses/${course.slug}`} className="text-link">
              {course.isFree ? `${course.name} is free` : `See the ${course.name} course`}
            </Link>
            .
          </p>
        )}
      </div>
    </StudentFrame>
  );
}
