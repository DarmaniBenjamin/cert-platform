import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { CourseAdminNav } from "@/components/admin/course-admin-nav";
import { ObjectiveManager } from "@/components/admin/objective-manager";

export default async function CourseObjectivesPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      name: true,
      objectives: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (!course) notFound();

  return (
    <main className="space-y-8">
      <div>
        <p className="text-sm text-gray-500">{course.name} · Content management</p>
        <h1 className="mt-2 text-2xl font-bold">Certification Objectives</h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600">
          Maintain the official certification objectives in their published exam order.
          This reference list is independent of your modules, lessons and questions.
        </p>
      </div>

      <CourseAdminNav courseId={course.id} active="objectives" />

      <ObjectiveManager
        courseId={course.id}
        initialObjectives={course.objectives}
      />
    </main>
  );
}
