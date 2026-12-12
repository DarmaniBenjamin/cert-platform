import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";
import { getAccess, canUseLab, lockedResponse } from "@/lib/billing/access";
import { findAutomationLab } from "@/lib/netsim/automation-labs";
import { labd, remoteLabsConfigured } from "@/lib/remote-labs";

/**
 * A student's remote lab (runs on the server; reached from their own computer).
 *   GET               the running lab, its logins, ports and task progress (404 when none)
 *   GET ?vpn=1        the WireGuard configuration file for the running lab
 *   POST { labId }    start a lab (replacing any running one)
 *   DELETE            stop it
 */

const unavailable = () => NextResponse.json({ error: "Remote labs aren't available right now. Try again in a few minutes." }, { status: 503 });

async function signedIn() {
  const student = await getStudent();
  return student ? student : null;
}

export async function GET(request: Request) {
  const student = await signedIn();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!remoteLabsConfigured()) return unavailable();
  const vpn = new URL(request.url).searchParams.get("vpn") === "1";
  const response = await labd(`/labs/${encodeURIComponent(student.id)}${vpn ? "/vpn" : ""}`);
  if (!response) return unavailable();
  if (vpn) {
    if (!response.ok) return NextResponse.json({ error: response.status === 409 ? "The VPN isn't set up on this server yet." : "Start a lab first." }, { status: response.status });
    return new NextResponse(await response.text(), {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": 'attachment; filename="passpath-lab.conf"', "Cache-Control": "no-store" },
    });
  }
  if (response.status === 404) return NextResponse.json({ running: false });
  return NextResponse.json({ running: true, ...(await response.json()) }, { status: response.ok ? 200 : response.status });
}

export async function POST(request: Request) {
  const student = await signedIn();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!remoteLabsConfigured()) return unavailable();
  const body = await request.json().catch(() => null);
  const labId = typeof body?.labId === "string" ? body.labId : "";
  const access = await getAccess(student.id);
  // The automation networks come with any active plan or trial; other labs follow the usual lab rules.
  const allowed = findAutomationLab(labId) ? access.level !== "none" : await canUseLab(access, labId);
  if (!allowed) return lockedResponse(access);
  const response = await labd(`/labs/${encodeURIComponent(student.id)}`, { method: "POST", body: JSON.stringify({ labId }) });
  if (!response) return unavailable();
  if (response.status === 503) return NextResponse.json({ error: "Every remote lab is in use right now. Please try again in a few minutes.", busy: true }, { status: 503 });
  if (!response.ok) return NextResponse.json({ error: "That lab can't run remotely." }, { status: 400 });
  return NextResponse.json({ running: true, ...(await response.json()) });
}

export async function DELETE() {
  const student = await signedIn();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const response = await labd(`/labs/${encodeURIComponent(student.id)}`, { method: "DELETE" });
  if (!response) return unavailable();
  return NextResponse.json({ ok: true });
}
