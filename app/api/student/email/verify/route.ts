import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeToken } from "@/lib/student-tokens";

/** Confirm an email address from the emailed link (the page posts here when the student presses the button). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  try {
    const student = await consumeToken(token, "verify");
    if (!student) {
      return NextResponse.json({ error: "This link has expired or was already used. Log in and send a new one from your dashboard." }, { status: 400 });
    }
    await prisma.student.update({ where: { id: student.id }, data: { emailVerifiedAt: new Date() } });
    return NextResponse.json({ message: "Thanks! Your email address is confirmed." });
  } catch (error) {
    console.error("Email verification failed:", error);
    return NextResponse.json({ error: "Unable to confirm your email." }, { status: 500 });
  }
}
