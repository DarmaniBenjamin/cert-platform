
import { notFound } from "next/navigation";
import { LessonWorkspace } from "@/components/learning/lesson-workspace";

export const instant = false;

const supportedCourses = [
  "ccna",
  "ccnp",
  "security-plus",
  "a-plus",
  "network-plus",
];

export default async function LearnPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!supportedCourses.includes(slug)) {
    notFound();
  }

  return <LessonWorkspace courseSlug={slug} />;
}
