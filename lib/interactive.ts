import { isDrillName } from "@/lib/drills/questions";

/**
 * Interactive lesson tools, written in lesson content as "[interactive NAME]".
 * "speed" also takes drill kinds: "[interactive speed mask, subnet-facts]".
 */
export const INTERACTIVE = {
  binary: "Flip bits to build a number, then hit target numbers",
  anding: "See how a mask ANDs with an address, bit by bit",
  "block-size": "Step-by-step walkthrough of the block-size method",
  "cheat-sheet": "The subnetting table, then writing it from memory",
  "board-text": "Type the subnetting board like a text file, with the spacing checked",
  lpm: "Longest prefix match in a routing table, solved with the subnetting board",
  "board-builder": "Build the exam-day whiteboard table from scratch, then race a 30-second goal",
  guided: "Subnet an address one step at a time, with feedback on each step",
  speed: "Timed rounds with a personal best",
  vlsm: "Plan VLSM subnets on a visual address map",
  "ipv6-prefix": "See how an IPv6 /48 splits into /64 subnets",
} as const;

export type InteractiveName = keyof typeof INTERACTIVE;

const PATTERN = /^\[interactive\s+([a-z0-9-]+)(?:\s+([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*))?\]$/i;

export function parseInteractive(line: string): { name: InteractiveName; kinds: string[] } | null {
  const match = line.trim().match(PATTERN);
  if (!match) return null;
  const name = match[1].toLowerCase();
  if (!(name in INTERACTIVE)) return null;
  const kinds = match[2] ? match[2].split(",").map((kind) => kind.trim().toLowerCase()) : [];
  return { name: name as InteractiveName, kinds };
}

/** Why an "[interactive ...]" line is wrong, or null if it's fine. */
export function interactiveError(line: string): string | null {
  const match = line.trim().match(PATTERN);
  if (!match) return 'Interactive tools look like "[interactive block-size]" or "[interactive speed mask, subnet-facts]".';
  const name = match[1].toLowerCase();
  if (!(name in INTERACTIVE)) return `Unknown interactive tool "${name}". Use one of: ${Object.keys(INTERACTIVE).join(", ")}.`;
  const kinds = match[2] ? match[2].split(",").map((kind) => kind.trim().toLowerCase()) : [];
  if (kinds.length && name !== "speed") return `Only "speed" takes drill types; write "[interactive ${name}]".`;
  for (const kind of kinds) if (!isDrillName(kind)) return `Unknown drill type "${kind}".`;
  return null;
}
