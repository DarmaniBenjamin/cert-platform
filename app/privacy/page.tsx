import Link from "next/link";
import { LegalPage, Section } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      path="/privacy"
      title="Privacy Policy"
      intro={`This page explains what ${LEGAL.site} stores about you, why, and what you can ask us to do with it. We only collect what the site needs to work. We don't sell your information or show ads.`}
    >
      <Section title="1. What we store">
        <ul>
          <li><strong>Your account:</strong> your name, email address, and your password in scrambled (hashed) form that can&apos;t be turned back into the password.</li>
          <li><strong>Your learning:</strong> which lessons, labs and exams you&apos;ve done, your answers and scores, and when you did them, so you can pick up where you left off.</li>
          <li>
            <strong>Your plan:</strong> its status and dates, your payments, and the card&apos;s brand, last four digits and expiry date. The full card number is handled by the payment company and is never stored by {LEGAL.site}.
          </li>
          <li><strong>Messages you send us</strong> from the Contact page, with the page you sent them from and your browser type, so we can look into problems.</li>
          <li><strong>Technical records:</strong> like most websites, our server keeps short-term logs of requests, including IP addresses, to keep the site secure and fix problems.</li>
        </ul>
      </Section>

      <Section title="2. Cookies and storage in your browser">
        <p>
          We use one cookie to keep you signed in (it lasts up to 14 days). Your browser also keeps a few settings and some lab and lesson progress so the site works smoothly, such as whether sounds are on. We don&apos;t use
          advertising or tracking cookies.
        </p>
      </Section>

      <Section title="3. How we use it">
        <ul>
          <li>to run your account, save your progress and show your results;</li>
          <li>to send emails you need: confirmation codes, password resets, and notices about your plan or these policies;</li>
          <li>to take payments and prevent abuse such as repeated free trials;</li>
          <li>to answer your messages and improve the courses.</li>
        </ul>
        <p>We don&apos;t send marketing emails unless you agree to them first.</p>
      </Section>

      <Section title="4. Who else handles it">
        <p>A few companies run parts of the service for us and only get what they need for that job:</p>
        <ul>
          <li><strong>Akamai (Linode)</strong> hosts the server where the site and its database run.</li>
          <li><strong>Google (Gmail)</strong> delivers the emails the site sends.</li>
          <li><strong>A payment company</strong> processes card payments once paid plans are live.</li>
        </ul>
        <p>We may also share information if the law requires it.</p>
      </Section>

      <Section title="5. How long we keep it">
        <p>
          We keep your account and progress while your account is open. When you ask us to delete it, we remove it from the site; copies in our backups are cleared within 14 days. Payment records may be kept longer where
          the law requires it for accounting.
        </p>
      </Section>

      <Section title="6. Your choices">
        <p>You can change your name and password on the Account page. You can also ask us to:</p>
        <ul>
          <li>send you a copy of the information we hold about you;</li>
          <li>correct something that&apos;s wrong;</li>
          <li>delete your account and its data.</li>
        </ul>
        <p>
          <Link href="/contact?type=billing">Contact us</Link> from the email address on your account and we&apos;ll reply within 30 days.
        </p>
      </Section>

      <Section title="7. Keeping it safe">
        <p>
          Passwords are hashed, sign-in attempts are limited, and only a hash of each sign-in session and email code is stored. No system is perfectly secure, but if something ever goes wrong that affects your information,
          we&apos;ll tell you by email.
        </p>
      </Section>

      <Section title="8. Children">
        <p>The site is not meant for children under 13, and we don&apos;t knowingly collect information about them.</p>
      </Section>

      <Section title="9. Changes">
        <p>If we change this policy, the date at the top changes too. For important changes we&apos;ll let you know by email or on the site.</p>
      </Section>
    </LegalPage>
  );
}
