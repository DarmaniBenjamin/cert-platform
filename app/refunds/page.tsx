import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Refund Policy" };

export default function RefundsPage() {
  return (
    <LegalPage
      path="/refunds"
      title="Refund Policy"
      intro={`We want you to be happy with ${LEGAL.site}. This page explains how cancelling and refunds work for the monthly plan.`}
    >
      <Section title="1. Free trial">
        <p>If your plan starts with a free trial, you aren&apos;t charged during it. Cancel before the trial ends and you won&apos;t be charged at all. The Billing page in your dashboard shows the date of the first charge.</p>
      </Section>

      <Section title="2. Cancelling">
        <p>
          You can cancel any time from the Billing page. You keep full access until the end of the month you&apos;ve paid for, and no further payments are taken. You can restart the plan later from the same page.
        </p>
      </Section>

      <Section title="3. Refunds">
        <ul>
          <li>
            <strong>First payment:</strong> if you ask within {LEGAL.refundDays} days of your first payment (for example, if you forgot to cancel the trial), we&apos;ll refund it in full and end the plan.
          </li>
          <li><strong>Mistakes on our side:</strong> if you were charged twice, charged the wrong amount, or charged after cancelling, we refund the extra charge in full.</li>
          <li><strong>Other months:</strong> we don&apos;t refund the rest of a month you&apos;ve started, but cancelling stops all future payments.</li>
          <li><strong>Serious problems:</strong> if the site was unavailable or broken for a large part of a month you paid for, contact us and we&apos;ll put it right with a refund or free time.</li>
        </ul>
      </Section>

      <Section title="4. How to ask">
        <p>
          <Link href="/contact?type=billing">Contact us</Link> from the email address on your account and tell us which payment it&apos;s about. We reply within 2 business days. Approved refunds go back to the card that was
          charged; your bank may take 5–10 business days to show them.
        </p>
      </Section>

      <Section title="5. What isn't included">
        <p>Certification exam fees and vouchers are paid to the exam provider, not to us, so we can&apos;t refund them.</p>
      </Section>
    </LegalPage>
  );
}
