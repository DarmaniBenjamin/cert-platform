/**
 * Daily goals. Each student picks one for themselves; it's personal and there is nothing to
 * compare against anyone else. A day counts when every part of the goal was done that day.
 */

export type GoalId = "light" | "steady" | "focused";

export type Goal = { id: GoalId; name: string; minutes: string; review: boolean; lessons: number; labs: number };

export const GOALS: Goal[] = [
  { id: "light", name: "Easy pace", minutes: "about 5 minutes", review: true, lessons: 0, labs: 0 },
  { id: "steady", name: "Steady", minutes: "about 20 minutes", review: true, lessons: 1, labs: 0 },
  { id: "focused", name: "Deep focus", minutes: "about 45 minutes", review: true, lessons: 1, labs: 1 },
];

export const goalById = (id: string | null | undefined) => GOALS.find((goal) => goal.id === id) ?? null;

/** What the goal asks for, in words. */
export function goalParts(goal: Goal) {
  const parts: string[] = [];
  if (goal.review) parts.push("the daily review");
  if (goal.lessons) parts.push(goal.lessons === 1 ? "a lesson" : `${goal.lessons} lessons`);
  if (goal.labs) parts.push(goal.labs === 1 ? "a lab" : `${goal.labs} labs`);
  return parts;
}
