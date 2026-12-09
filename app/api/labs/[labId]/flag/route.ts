import { NextResponse } from "next/server";
import { guardLab } from "@/lib/billing/access";
import { findLab } from "@/lib/netsim/labs";
import { isLabFlag } from "@/lib/netsim/flag";
import { clientAddress } from "@/lib/request-security";
import { overLimit, tooManyRequests } from "@/lib/rate-limit";

type RouteParams = {
  params: Promise<{ labId: string }>;
};

export async function POST(request: Request, { params }: RouteParams) {
  const { labId } = await params;
  const spec = findLab(labId);
  if (!spec) return NextResponse.json({ error: "Lab not found." }, { status: 404 });
  const locked = await guardLab(spec.id);
  if (locked) return locked;
  // Flag guesses: 30 per 10 minutes from one address is far more than anyone pasting real flags needs.
  if (overLimit([{ key: `lab-flag:${clientAddress(request.headers)}`, limit: 30, windowMs: 10 * 60 * 1000 }])) return tooManyRequests();

  let submitted = "";
  try {
    const body = await request.json();
    submitted = String(body.flag ?? "").slice(0, 200);
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  return NextResponse.json({ correct: await isLabFlag(spec, submitted) });
}
