import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { guardLab } from "@/lib/billing/access";
import { findLab } from "@/lib/netsim/labs";
import { labFlag } from "@/lib/netsim/flag";

type RouteParams = {
  params: Promise<{ labId: string }>;
};

export async function POST(request: Request, { params }: RouteParams) {
  const { labId } = await params;
  const spec = findLab(labId);
  if (!spec) return NextResponse.json({ error: "Lab not found." }, { status: 404 });
  const locked = await guardLab(spec.id);
  if (locked) return locked;

  let submitted = "";
  try {
    const body = await request.json();
    submitted = String(body.flag ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  const expected = Buffer.from(labFlag(spec));
  const given = Buffer.from(submitted);
  const correct = given.length === expected.length && timingSafeEqual(given, expected);
  return NextResponse.json({ correct });
}
