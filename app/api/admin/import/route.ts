import { NextResponse } from "next/server";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { listPackages, loadPackage } from "@/lib/content/package";
import { runImport, summarise } from "@/lib/content/importer";

/** Import a course package from content/courses/<slug> as drafts. */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const slug = typeof body.slug === "string" ? body.slug : "";
  if (!(await listPackages()).includes(slug)) {
    return NextResponse.json({ error: "That course package wasn't found in content/courses." }, { status: 404 });
  }

  try {
    const pkg = await loadPackage(slug);
    const result = await runImport(pkg, admin, { updatePublished: body.updatePublished === true });
    if (!result.applied) {
      const errors = result.problems.filter((problem) => problem.level === "error");
      return NextResponse.json(
        { error: `Nothing was imported: ${errors.length} problem${errors.length === 1 ? "" : "s"} must be fixed first.`, problems: errors },
        { status: 400 }
      );
    }
    return NextResponse.json({ courseId: result.courseId, summary: summarise(result.items) });
  } catch (error) {
    console.error("Course import error:", error);
    return NextResponse.json({ error: "The import failed and nothing was saved. Check the server terminal for details." }, { status: 500 });
  }
}
