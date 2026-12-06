import { NextResponse } from "next/server";
import {
  checkAdminPassword,
  clearSignInFailures,
  createAdminSession,
  recordSignInFailure,
  signInBlocked,
  signInKeys,
} from "@/lib/admin-auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  const address = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const keys = signInKeys(email, address);

  if (signInBlocked(keys)) {
    return NextResponse.json({ error: "Too many failed attempts. Try again in 15 minutes." }, { status: 429 });
  }
  if (!email || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const admin = await checkAdminPassword(email, password);
    if (!admin) {
      recordSignInFailure(keys);
      console.warn(`Admin sign-in failed for ${email}: no admin with that email, or wrong password.`);
      return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    }

    clearSignInFailures(keys);
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
    const secure = (forwardedProto ?? new URL(request.url).protocol.replace(":", "")) === "https";
    await createAdminSession(admin.id, secure);
    return NextResponse.json({ ok: true });
  } catch (error) {
    // Usually the database is missing the Admin tables (run `npx prisma migrate deploy`)
    // or the Prisma client is out of date (run `npx prisma generate`, then restart the server).
    console.error("Admin sign-in error:", error);
    return NextResponse.json(
      { error: "Sign-in failed on the server. Check the terminal running the site for \"Admin sign-in error\"." },
      { status: 500 }
    );
  }
}
