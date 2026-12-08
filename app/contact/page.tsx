import Link from "next/link";
import { getStudent } from "@/lib/student-auth";
import { isContactKind } from "@/lib/contact";
import { StudentFrame } from "@/components/student/student-frame";
import { ContactForm } from "@/components/contact/contact-form";
import { captchaFor } from "@/lib/recaptcha";
import { SiteFooter } from "@/components/ui/site-footer";

export const instant = false;
export const metadata = { title: "Contact and help" };

type Props = { searchParams: Promise<{ type?: string; from?: string }> };

export default async function ContactPage({ searchParams }: Props) {
  const params = await searchParams;
  const student = await getStudent();
  const kind = isContactKind(params.type) ? params.type : "question";
  // Only pages on this site, shown back to the visitor and saved with the message.
  const page = typeof params.from === "string" && params.from.startsWith("/") && !params.from.startsWith("//") ? params.from.slice(0, 300) : "";

  return (
    <>
      <StudentFrame>
        <div className="mx-auto max-w-3xl">
          <p className="kicker">Help</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{kind === "problem" ? "Report a problem" : "Contact us"}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
            Found a bug, a wrong answer, or a lab that doesn&apos;t behave like it should? Have a question about your plan? Send it here and it comes straight to us. We usually reply within 2 business days.
          </p>
          <div className="mt-8">
            <ContactForm kind={kind} page={page} student={student ? { name: student.name, email: student.email } : null} captcha={student ? null : await captchaFor("contact")} />
          </div>
          <p className="mt-6 text-xs leading-6 text-muted">
            For plans and refunds, see the <Link href="/refunds" className="underline underline-offset-2">Refund Policy</Link>. How we handle your information is in the{" "}
            <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
          </p>
        </div>
      </StudentFrame>
      {!student && <SiteFooter />}
    </>
  );
}
