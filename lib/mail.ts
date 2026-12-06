import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Outgoing email over SMTP. Works with any provider that offers SMTP (Gmail or
 * Google Workspace with an app password, Zoho, Brevo, Resend, Mailgun, Amazon SES…).
 *
 * .env settings:
 *   APP_URL=https://your-domain        public address used in email links
 *   SMTP_HOST=smtp.example.com
 *   SMTP_PORT=587                      465 for implicit TLS, 587 for STARTTLS
 *   SMTP_USER=...
 *   SMTP_PASS=...
 *   MAIL_FROM="CERTPATH <no-reply@your-domain>"
 *
 * Without SMTP settings, emails are not sent; in development the message and
 * its link are printed in the server terminal instead so you can still test.
 */

let transporter: Transporter | null = null;

export function mailConfigured() {
  return !!(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

function transport() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
    });
  }
  return transporter;
}

export type Mail = { to: string; subject: string; text: string; html: string };

/** Send an email. Returns false (and logs why) when it couldn't be sent. */
export async function sendMail(mail: Mail) {
  if (!mailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[mail not configured: printing instead of sending]\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
      return true;
    }
    console.error(`Email to ${mail.to} was not sent: SMTP_HOST and MAIL_FROM are not set in .env.`);
    return false;
  }
  try {
    await transport().sendMail({ from: process.env.MAIL_FROM, ...mail });
    return true;
  } catch (error) {
    console.error(`Email to ${mail.to} could not be sent:`, error);
    return false;
  }
}

/**
 * The site's public address for links in emails. In production it must come
 * from APP_URL: building links from the request's Host header would let
 * someone make the site email a reset link that points to their own server.
 */
export function publicUrl(request: Request) {
  const configured = process.env.APP_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") return null;
  return new URL(request.url).origin;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A plain, readable email with one button. */
export function linkEmail(opts: { to: string; subject: string; greeting: string; lines: string[]; button: string; url: string; footer: string }): Mail {
  const text = [opts.greeting, "", ...opts.lines, "", `${opts.button}: ${opts.url}`, "", opts.footer, "", "CERTPATH"].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:#1b1f1d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:800;letter-spacing:-0.5px"><span style="color:#10b981">CERT</span>PATH</td></tr>
<tr><td style="padding-top:24px;font-size:15px;line-height:1.6">
<p style="margin:0 0 12px">${escape(opts.greeting)}</p>
${opts.lines.map((line) => `<p style="margin:0 0 12px">${escape(line)}</p>`).join("")}
<p style="margin:24px 0"><a href="${escape(opts.url)}" style="display:inline-block;background:#10b981;color:#04130d;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${escape(opts.button)}</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#5c6460">If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">${escape(opts.url)}</span></p>
<p style="margin:16px 0 0;font-size:13px;color:#5c6460">${escape(opts.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to: opts.to, subject: opts.subject, text, html };
}
