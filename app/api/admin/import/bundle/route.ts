import { NextResponse } from "next/server";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { MAX_BUNDLE_BYTES, importBundle, planBundle, readBundle } from "@/lib/content/bundle";

/**
 * Upload a course file. The body is the file's text.
 *   POST /api/admin/import/bundle            check the file and report what would change
 *   POST /api/admin/import/bundle?apply=1    import it
 * This route is left out of proxy.ts (whose body limit is 10 MB) and does its own checks.
 */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BUNDLE_BYTES) return NextResponse.json({ error: "Course files can be at most 50 MB." }, { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BUNDLE_BYTES) return NextResponse.json({ error: "Course files can be at most 50 MB." }, { status: 413 });

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "This file isn't a Packetwise course file (it isn't valid JSON)." }, { status: 400 });
  }
  const read = readBundle(data);
  if ("problems" in read) return NextResponse.json({ error: "This course file can't be imported.", problems: read.problems }, { status: 400 });
  const { bundle } = read;
  const about = {
    course: bundle.course.fullName,
    slug: bundle.course.slug,
    exportedAt: bundle.exportedAt,
  };

  try {
    if (new URL(request.url).searchParams.get("apply") !== "1") {
      const plan = await planBundle(bundle);
      return NextResponse.json({ ...about, ...plan });
    }
    const result = await importBundle(bundle, admin);
    if (!result.applied) return NextResponse.json({ error: result.blockers.join(" "), ...about, ...result }, { status: 409 });
    return NextResponse.json({ ...about, ...result });
  } catch (error) {
    console.error("Course file import error:", error);
    return NextResponse.json({ error: "The import failed and nothing was saved. Check the server terminal for details." }, { status: 500 });
  }
}
