import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getEmailSettings, type EmailSettings } from "@/lib/settings";

/**
 * Outgoing email over SMTP. Works with any provider that offers SMTP (Gmail or
 * Google Workspace with an app password, Zoho, Outlook, Brevo, Resend,
 * Mailgun, Amazon SES…). The server details are set in Admin → Settings → Email.
 *
 * Without an email server, emails are not sent; in development the message
 * and its link are printed in the server terminal instead so you can still test.
 */

let cached: { signature: string; transporter: Transporter } | null = null;

export function mailReady(settings: EmailSettings) {
  return !!(settings.host && settings.fromAddress);
}

function transport(settings: EmailSettings) {
  const signature = JSON.stringify([settings.host, settings.port, settings.user, settings.password]);
  if (cached?.signature !== signature) {
    cached = {
      signature,
      transporter: nodemailer.createTransport({
        host: settings.host,
        port: settings.port,
        secure: settings.port === 465,
        auth: settings.user ? { user: settings.user, pass: settings.password } : undefined,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 30_000,
      }),
    };
  }
  return cached.transporter;
}

function fromHeader(settings: EmailSettings) {
  const name = settings.fromName.replace(/["\r\n<>]/g, "").trim();
  return name ? `"${name}" <${settings.fromAddress}>` : settings.fromAddress;
}

export type Mail = { to: string; subject: string; text: string; html: string; replyTo?: string };

/** Send an email. Returns false (and logs why) when it couldn't be sent. */
export async function sendMail(mail: Mail) {
  const settings = await getEmailSettings();
  if (!mailReady(settings)) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[email server not set up: printing instead of sending]\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
      return true;
    }
    console.error(`Email to ${mail.to} was not sent: set up the email server in Admin → Settings.`);
    return false;
  }
  try {
    await transport(settings).sendMail({ from: fromHeader(settings), ...mail });
    return true;
  } catch (error) {
    console.error(`Email to ${mail.to} could not be sent:`, error);
    return false;
  }
}

/** Send a test email and report the server's exact answer, for the settings page. */
export async function sendTestMail(to: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const settings = await getEmailSettings();
  if (!mailReady(settings)) return { ok: false, error: "Save the email server and the sender address first." };
  try {
    await transport(settings).sendMail({
      from: fromHeader(settings),
      to,
      subject: "Packetwise test email",
      text: "This is a test email from your Packetwise site. If you can read it, email is set up correctly.",
      html: "<p>This is a test email from your <b>Packetwise</b> site. If you can read it, email is set up correctly.</p>",
    });
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (settings.host === "smtp.gmail.com" && /\b535\b|Username and Password not accepted|BadCredentials/i.test(message)) {
      return {
        ok: false,
        error: "Google refused the sign-in. Check the Gmail address, and use an app password (from myaccount.google.com/apppasswords), not the account's normal password. 2-Step Verification must be on for the account.",
      };
    }
    return { ok: false, error: message.slice(0, 400) };
  }
}

/**
 * The site's public address for links in emails. In production it must be set
 * (Admin → Settings → Email): building links from the request's Host header
 * would let someone make the site email a reset link that points to their own server.
 */
export async function publicUrl(request: Request) {
  const { siteUrl } = await getEmailSettings();
  if (siteUrl) return siteUrl;
  if (process.env.NODE_ENV === "production") return null;
  return new URL(request.url).origin;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A plain, readable email with a code and/or one button. */
export function linkEmail(opts: { to: string; subject: string; greeting: string; lines: string[]; code?: string; button?: string; url?: string; footer: string }): Mail {
  const hasLink = !!(opts.button && opts.url);
  const text = [
    opts.greeting,
    "",
    ...opts.lines,
    ...(opts.code ? ["", `Your code: ${opts.code}`] : []),
    ...(hasLink ? ["", `${opts.button}: ${opts.url}`] : []),
    "",
    opts.footer,
    "",
    "Packetwise",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:#1b1f1d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:800;letter-spacing:-0.5px">Packet<span style="color:#10b981">wise</span></td></tr>
<tr><td style="padding-top:24px;font-size:15px;line-height:1.6">
<p style="margin:0 0 12px">${escape(opts.greeting)}</p>
${opts.lines.map((line) => `<p style="margin:0 0 12px">${escape(line)}</p>`).join("")}
${opts.code ? `<p style="margin:24px 0;text-align:center"><span style="display:inline-block;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:14px 22px;font-family:'SFMono-Regular',Consolas,'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#064e3b">${escape(opts.code)}</span></p>` : ""}
${hasLink ? `<p style="margin:24px 0"><a href="${escape(opts.url!)}" style="display:inline-block;background:#10b981;color:#04130d;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${escape(opts.button!)}</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#5c6460">If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">${escape(opts.url!)}</span></p>` : ""}
<p style="margin:16px 0 0;font-size:13px;color:#5c6460">${escape(opts.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to: opts.to, subject: opts.subject, text, html };
}
