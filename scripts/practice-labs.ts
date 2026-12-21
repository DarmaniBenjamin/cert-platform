/**
 * Proves every practice lab can be solved, and writes its hints and generated configs
 * (lib/netsim/practice-data.ts). See scripts/lab-suite.ts.
 *
 *   npx tsx scripts/practice-labs.ts [lab-id ...]
 */
import path from "node:path";
import { runSuite } from "./lab-suite";
import { PRACTICE_DERIVED, PRACTICE_FAULTS, PRACTICE_LABS, PRACTICE_SOLUTIONS } from "../lib/netsim/practice-labs";
import { PRACTICE_HINTS, PRACTICE_PRESETS } from "../lib/netsim/practice-data";

const failed = runSuite(
  {
    labs: PRACTICE_LABS,
    solutions: PRACTICE_SOLUTIONS,
    faults: PRACTICE_FAULTS,
    derived: PRACTICE_DERIVED,
    hints: PRACTICE_HINTS,
    presets: PRACTICE_PRESETS,
    dataFile: path.join(__dirname, "../lib/netsim/practice-data.ts"),
    hintsName: "PRACTICE_HINTS",
    presetsName: "PRACTICE_PRESETS",
    source: "scripts/practice-labs.ts from lib/netsim/practice/*.ts",
  },
  process.argv.slice(2)
);
process.exit(failed ? 1 : 0);
