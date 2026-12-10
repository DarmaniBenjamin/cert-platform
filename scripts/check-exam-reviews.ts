/**
 * Replays every exam lab's model answers (lib/netsim/exam-lab-review.ts) in a fresh lab and
 * checks that each task passes once its answer is in, and that no command is rejected.
 * Run with: npx tsx scripts/check-exam-reviews.ts
 */
import { Lab } from "../lib/netsim/lab";
import { EXAM_LABS } from "../lib/netsim/exam-labs";
import { EXAM_LAB_REVIEWS } from "../lib/netsim/exam-lab-review";

let failed = 0;
for (const spec of EXAM_LABS) {
  const reviews = EXAM_LAB_REVIEWS[spec.id];
  if (!reviews || reviews.length !== spec.tasks.length) {
    console.log(`✗ ${spec.id}: ${reviews?.length ?? 0} reviews for ${spec.tasks.length} tasks`);
    failed++;
    continue;
  }
  const lab = new Lab(spec, 0);
  for (const id of lab.order) if (lab.device(id).ios) lab.submit(id, "no");
  reviews.forEach((review, index) => {
    for (const block of review.answer) {
      for (const line of block.lines) {
        if (line.startsWith("!")) continue;
        const before = lab.device(block.on).screen.length;
        lab.submit(block.on, line);
        const out = lab.device(block.on).screen.slice(before).join("\n");
        if (/% (Invalid|Incomplete|Ambiguous|Unknown)|not recognized/i.test(out)) {
          console.log(`✗ ${spec.id} task ${index + 1}: "${line}" on ${block.on}\n${out}`);
          failed++;
        }
      }
    }
    const passed = lab.progress()[index];
    if (!passed) {
      console.log(`✗ ${spec.id} task ${index + 1} (${spec.tasks[index].title}) does not pass after its model answer`);
      failed++;
    }
  });
  const all = lab.progress();
  console.log(`${all.every(Boolean) ? "✓" : "✗"} ${spec.id}: ${all.filter(Boolean).length}/${all.length}`);
  if (!all.every(Boolean)) failed++;
}
if (failed) process.exit(1);
