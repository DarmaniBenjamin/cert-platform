import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";

export const instant = false;

export default async function LearnPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      name: true,
      fullName: true,
      isPublished: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          title: true,
          position: true,
          lessons: {
            where: { isPublished: true },
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              content: true,
              position: true,
            },
          },
        },
      },
    },
  });

  if (!course || !course.isPublished) {
    notFound();
  }

  const publishedModules = course.modules.filter(
    (module) => module.lessons.length > 0
  );

  return (
    <LessonWorkspace
      courseName={course.name}
      courseFullName={course.fullName}
      modules={publishedModules}
    />
  );
}
