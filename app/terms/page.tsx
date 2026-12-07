import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage
      path="/terms"
      title="Terms of Service"
      intro={`These terms cover your use of ${LEGAL.site}, an online training site for IT certifications run by ${LEGAL.owner} in ${LEGAL.country}. By creating an account or using the site, you agree to them.`}
    >
      <Section title="1. Your account">
        <ul>
          <li>Give your real name and an email address you can read. We use it for sign-in links, codes and important account notices.</li>
          <li>Keep your password to yourself. An account is for one person; please don&apos;t share it or sell access to it.</li>
          <li>You need to be at least 13 years old to use the site. If you are under 18, a parent or guardian must agree to these terms and to any paid plan.</li>
        </ul>
      </Section>

      <Section title="2. Using the site">
        <p>Please don&apos;t:</p>
        <ul>
          <li>copy, download in bulk, resell or republish lessons, questions, labs or exams;</li>
          <li>try to break into, overload, scan or disrupt the site, or get around access limits or the free-trial rules;</li>
          <li>use the site to harass anyone or to send spam.</li>
        </ul>
        <p>We may suspend or close accounts that break these rules. If we close an account with an active paid plan for a reason other than a breach of these terms, we refund the unused part of the current month.</p>
      </Section>

      <Section title="3. Course content and labs">
        <p>
          The lessons, questions, exams and lab scenarios belong to {LEGAL.site}. Your plan gives you a personal right to use them while your account is active; it doesn&apos;t transfer ownership.
        </p>
        <p>
          The labs are simulations. They behave like real network equipment for the tasks in each lab, but they are not real Cisco devices or Cisco software and may differ from them. {LEGAL.site} is an independent site and is not
          affiliated with or endorsed by Cisco. Cisco, CCNA and CCNP are trademarks of Cisco Systems, Inc.
        </p>
        <p>We work hard to keep the material accurate and up to date, but we can&apos;t promise that it covers everything on a certification exam or that you will pass one. Exam fees and vouchers are not included.</p>
      </Section>

      <Section title="4. Plans, trials and payments">
        <ul>
          <li>Some content is free. Full access needs a monthly plan, which may start with a free trial.</li>
          <li>A card is saved when the trial starts. When the trial ends, and every month after that, the plan&apos;s price is charged automatically until you cancel.</li>
          <li>You can cancel any time from the Billing page in your dashboard. You keep access until the end of the trial or the month you&apos;ve paid for, and you won&apos;t be charged again.</li>
          <li>If a payment fails, paid content is locked until the card is updated.</li>
          <li>
            Prices are shown before you subscribe. If we change the price of your plan, we&apos;ll email you at least 14 days before the new price applies. Refunds are covered by our{" "}
            <Link href="/refunds">Refund Policy</Link>.
          </li>
        </ul>
      </Section>

      <Section title="5. Availability and changes">
        <p>
          We aim to keep the site running at all times, but it may sometimes be unavailable for maintenance or because of problems outside our control. We may add, change or remove courses, labs and features over time.
        </p>
      </Section>

      <Section title="6. Limits on our responsibility">
        <p>
          The site is provided &ldquo;as is&rdquo;. As far as the law allows, we are not responsible for indirect losses such as lost earnings, lost opportunities or exam results, and our total responsibility to you is limited to the
          amount you paid us in the three months before the problem. Nothing in these terms takes away rights you have by law that can&apos;t be limited.
        </p>
      </Section>

      <Section title="7. Closing your account">
        <p>
          You can stop using the site at any time. To close your account and delete your data, <Link href="/contact?type=billing">contact us</Link> from the email address on the account. Cancel any paid plan first so you
          aren&apos;t charged again.
        </p>
      </Section>

      <Section title="8. Changes to these terms">
        <p>
          We may update these terms. The date at the top shows the latest version. For important changes, we&apos;ll tell you by email or on the site before they apply. Using the site after that means you accept the new terms.
        </p>
      </Section>

      <Section title="9. Law">
        <p>These terms are governed by the laws of {LEGAL.country}. If there is a disagreement, please contact us first; most problems can be sorted out quickly.</p>
      </Section>
    </LegalPage>
  );
}
