import { NextResponse } from "next/server";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { prisma } from "@/lib/prisma";
import { exportCourse } from "@/lib/content/bundle";

type Params = { params: Promise<{ courseId: string }> };

/** Download the course as one file (see lib/content/bundle.ts). */
export async function GET(_request: Request, { params }: Params) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;
  const { courseId } = await params;

  const bundle = await exportCourse(courseId);
  if (!bundle) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  await recordAudit(prisma, admin, {
    action: "content.bundle-export",
    targetType: "course",
    targetId: courseId,
    summary: `Downloaded a course file for "${bundle.course.fullName}" (${bundle.lessons.length} lessons, ${bundle.questions.length} questions, ${bundle.media.length} images).`,
  });

  const date = bundle.exportedAt.slice(0, 10);
  return new Response(JSON.stringify(bundle), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${bundle.course.slug}-${date}.packetwise.json"`,
      "Cache-Control": "no-store",
    },
  });
}
