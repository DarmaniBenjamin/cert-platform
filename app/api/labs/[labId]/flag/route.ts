import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { guardLab } from "@/lib/billing/access";
import { findLab } from "@/lib/netsim/labs";
import { acceptedFlags } from "@/lib/netsim/flag";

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

  const given = Buffer.from(submitted);
  const correct = acceptedFlags(spec).some((flag) => {
    const expected = Buffer.from(flag);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  return NextResponse.json({ correct });
}
