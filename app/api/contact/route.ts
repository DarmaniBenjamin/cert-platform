import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request-security";
import { contactKindLabel, isContactKind } from "@/lib/contact";
import { getEmailSettings } from "@/lib/settings";
import { sendMail } from "@/lib/mail";
import { captchaError } from "@/lib/recaptcha";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** A message from the Contact page: { kind, name, email, message, page?, website? (spam trap) }. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  // Bots fill every field, including this hidden one; pretend it worked.
  if (text(body?.website, 200)) return NextResponse.json({ message: "Thanks! Your message was sent." });

  const rules: Rule[] = [{ key: `contact:${clientAddress(request.headers)}`, limit: 5, windowMs: 60 * 60 * 1000 }];
  if (isLimited(rules)) return NextResponse.json({ error: "You've sent several messages already. Please try again in an hour." }, { status: 429 });

  const student = await getStudent();
  const kind = isContactKind(body?.kind) ? body.kind : "other";
  const name = text(body?.name, 100) || student?.name || "";
  const email = (text(body?.email, 200) || student?.email || "").toLowerCase();
  const message = text(body?.message, 5000);
  // The page the message was sent from, shown as a link in the admin inbox: only paths on this
  // site. "//other-site.com" and "/\other-site.com" also start with "/" but open another website.
  const rawPage = text(body?.page, 300);
  const page = /^\/(?![/\\])/.test(rawPage) ? rawPage : "";

  if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Please enter your email address so we can reply." }, { status: 400 });
  if (message.length < 10) return NextResponse.json({ error: "Please tell us a little more (at least 10 characters)." }, { status: 400 });

  // Signed-in students don't get the "I'm not a robot" box.
  if (!student) {
    const robot = await captchaError("contact", body?.captcha, clientAddress(request.headers));
    if (robot) return NextResponse.json({ error: robot }, { status: 400 });
  }

  countAttempt(rules);
  const saved = await prisma.contactMessage.create({
    data: {
      kind,
      name,
      email,
      studentId: student?.id ?? null,
      message,
      page: page || null,
      userAgent: text(request.headers.get("user-agent"), 300) || null,
    },
  });

  // A copy goes to the site's own mailbox; replying answers the sender directly.
  const settings = await getEmailSettings();
  if (settings.fromAddress) {
    const lines = [
      `${contactKindLabel(kind)} from ${name} <${email}>${student ? " (signed-in student)" : ""}`,
      page ? `Page: ${page}` : "",
      "",
      message,
      "",
      "Reply to this email to answer them. All messages: Admin → Messages.",
    ].filter((line, index) => line || index > 1);
    const escape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
    await sendMail({
      to: settings.fromAddress,
      replyTo: `"${name.replace(/["\r\n<>]/g, "")}" <${email}>`,
      subject: `[PassPath] ${contactKindLabel(kind)}: ${message.split("\n")[0].slice(0, 60)}`,
      text: lines.join("\n"),
      html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1b1f1d">${lines
        .map((line) => (line ? `<p style="margin:0 0 8px;white-space:pre-wrap">${escape(line)}</p>` : "<br>"))
        .join("")}</div>`,
    }).catch(() => false);
  }

  return NextResponse.json({ ok: true, id: saved.id, message: "Thanks! Your message was sent. We'll reply by email." });
}
