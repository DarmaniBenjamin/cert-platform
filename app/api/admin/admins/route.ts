import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PASSWORD_RULE, adminGuard, getAdmin, hashPassword, passwordOk } from "@/lib/admin-auth";

/** Add another admin account. */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 100) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!name) return NextResponse.json({ error: "A name is required." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (!passwordOk(password)) return NextResponse.json({ error: PASSWORD_RULE }, { status: 400 });
  if (await prisma.admin.findUnique({ where: { email } })) {
    return NextResponse.json({ error: "An admin with that email already exists." }, { status: 409 });
  }

  const admin = await prisma.admin.create({
    data: { name, email, passwordHash: await hashPassword(password) },
    select: { id: true, name: true, email: true, createdAt: true },
  });
  return NextResponse.json({ admin }, { status: 201 });
}

/** Remove an admin account (not your own, and never the last one). */
export async function DELETE(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const me = (await getAdmin())!;

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "Admin ID is required." }, { status: 400 });
  if (id === me.id) return NextResponse.json({ error: "You cannot remove your own account." }, { status: 400 });
  if ((await prisma.admin.count()) <= 1) return NextResponse.json({ error: "At least one admin must remain." }, { status: 400 });

  const result = await prisma.admin.deleteMany({ where: { id } });
  if (!result.count) return NextResponse.json({ error: "Admin not found." }, { status: 404 });
  return NextResponse.json({ success: true });
}
