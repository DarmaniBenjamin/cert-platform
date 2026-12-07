import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard } from "@/lib/admin-auth";

/**
 * Admin actions on Contact-page messages:
 * { id, action: "done" | "new" }  mark handled / not handled
 * { id, action: "delete" }        remove it
 */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const action = body?.action;
  const existing = id ? await prisma.contactMessage.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!existing) return NextResponse.json({ error: "That message no longer exists." }, { status: 404 });

  if (action === "done" || action === "new") {
    await prisma.contactMessage.update({ where: { id }, data: { status: action } });
    return NextResponse.json({ message: action === "done" ? "Marked as handled." : "Moved back to new." });
  }
  if (action === "delete") {
    await prisma.contactMessage.delete({ where: { id } });
    return NextResponse.json({ message: "Message deleted." });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
