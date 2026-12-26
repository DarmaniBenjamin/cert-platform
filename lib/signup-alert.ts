import "server-only";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { getEmailSettings, getSignupAlertTo } from "@/lib/settings";

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Email the admin when a student signs up (if an address is set in Admin → Settings). Never throws. */
export async function sendSignupAlert(student: { name: string; email: string }) {
  try {
    const to = await getSignupAlertTo();
    if (!to) return;
    const [settings, total] = await Promise.all([getEmailSettings(), prisma.student.count()]);
    const when = new Date().toLocaleString("en-US", { timeZone: "America/Grenada", dateStyle: "medium", timeStyle: "short" });
    const link = settings.siteUrl ? `${settings.siteUrl}/admin/students` : "";
    const lines = [
      `${student.name} just signed up for PassPath.`,
      "",
      `Name: ${student.name}`,
      `Email: ${student.email}`,
      `When: ${when} (Grenada time)`,
      `Students now: ${total}`,
      "",
      link ? `See them in Admin → Students: ${link}` : "See them in Admin → Students.",
    ];
    await sendMail({
      to,
      subject: `[PassPath] New sign-up: ${student.name.replace(/[\r\n]/g, " ").slice(0, 60)}`,
      text: lines.join("\n"),
      html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1b1f1d">${lines
        .map((line) => (line ? `<p style="margin:0 0 6px">${escape(line)}</p>` : "<br>"))
        .join("")}</div>`,
    });
  } catch (error) {
    console.error("Sign-up alert could not be sent:", error);
  }
}
