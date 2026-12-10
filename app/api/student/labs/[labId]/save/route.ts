import { NextResponse } from "next/server";
import { guardLab } from "@/lib/billing/access";
import { findLab } from "@/lib/netsim/labs";
import { getStudent } from "@/lib/student-auth";
import { storeLabSave } from "@/lib/labs/save";
import { overLimit, tooManyRequests } from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ labId: string }> };

/**
 * Live save for a standalone lab: the browser sends the configuration a moment after each
 * change, so the student picks up where they left off after a lost connection, a closed tab
 * or a different device. Body: { snapshot: Lab.snapshot() | null, savedAt: ms }.
 */
export async function PUT(request: Request, { params }: RouteParams) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { labId } = await params;
  const spec = findLab(labId);
  if (!spec) return NextResponse.json({ error: "Lab not found." }, { status: 404 });
  const locked = await guardLab(spec.id);
  if (locked) return locked;
  // One save every couple of seconds per lab is the normal rate; this only stops floods.
  if (overLimit([{ key: `lab-save:${student.id}`, limit: 120, windowMs: 60_000 }])) return tooManyRequests();

  const raw = await request.text();
  if (raw.length > 2_000_000) return NextResponse.json({ error: "Submission too large." }, { status: 413 });
  let body: { snapshot?: unknown; savedAt?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }
  const savedAt = Number(body.savedAt);
  if (!Number.isFinite(savedAt) || savedAt <= 0 || !("snapshot" in body)) return NextResponse.json({ error: "Invalid submission." }, { status: 400 });

  const result = await storeLabSave(student.id, spec, body.snapshot, savedAt);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, stored: result.stored });
}
