import { NextResponse } from "next/server";
import { guardLab } from "@/lib/billing/access";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import { findLab } from "@/lib/netsim/labs";
import { labFlag } from "@/lib/netsim/flag";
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
  // Grading runs the whole simulated network, so it's limited per address (students only call it when a lab is finished).
  if (overLimit([{ key: `lab-verify:${clientAddress(request.headers)}`, limit: 30, windowMs: 60 * 1000 }])) return tooManyRequests();

  const raw = await request.text();
  if (raw.length > 2_000_000) return NextResponse.json({ error: "Submission too large." }, { status: 413 });

  let snapshot: LabSnapshot;
  try {
    snapshot = JSON.parse(raw).snapshot;
    if (!snapshot || typeof snapshot !== "object") throw new Error("missing snapshot");
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }

  let progress: boolean[];
  try {
    progress = Lab.fromSnapshot(spec, snapshot).progress();
  } catch {
    return NextResponse.json({ error: "Could not grade this submission." }, { status: 400 });
  }

  const completed = progress.every(Boolean);
  return NextResponse.json({
    completed,
    progress,
    flag: completed ? await labFlag(spec) : null,
  });
}
