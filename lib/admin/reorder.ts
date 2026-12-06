import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Move a module or lesson one place up or down among its siblings. Positions
 * are renumbered 1..n in the same transaction, which also repairs duplicate or
 * missing positions left by older data.
 */
export async function moveItem(kind: "module" | "lesson", parentId: string, id: string, direction: "up" | "down") {
  return prisma.$transaction(async (tx) => {
    const siblings =
      kind === "module"
        ? await tx.module.findMany({ where: { courseId: parentId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } })
        : await tx.lesson.findMany({ where: { moduleId: parentId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } });

    const order = siblings.map((item) => item.id);
    const index = order.indexOf(id);
    if (index < 0) return null;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target >= 0 && target < order.length) [order[index], order[target]] = [order[target], order[index]];

    for (const [position, itemId] of order.entries()) {
      if (kind === "module") await tx.module.update({ where: { id: itemId }, data: { position: position + 1 } });
      else await tx.lesson.update({ where: { id: itemId }, data: { position: position + 1 } });
    }
    return order;
  });
}
