/**
 * Proves every mega lab can be solved, and writes its hints and generated configs
 * (lib/netsim/mega-data.ts). See scripts/lab-suite.ts.
 *
 *   npx tsx scripts/mega-labs.ts [lab-id ...]
 */
import path from "node:path";
import { runSuite } from "./lab-suite";
import { DERIVED_DEVICES, MEGA_LABS } from "../lib/netsim/mega-labs";
import { MEGA_FAULTS, MEGA_SOLUTIONS } from "../lib/netsim/mega-solutions";
import { MEGA_HINTS, MEGA_PRESETS } from "../lib/netsim/mega-data";

const failed = runSuite(
  {
    labs: MEGA_LABS,
    solutions: MEGA_SOLUTIONS,
    faults: MEGA_FAULTS,
    derived: DERIVED_DEVICES,
    hints: MEGA_HINTS,
    presets: MEGA_PRESETS,
    dataFile: path.join(__dirname, "../lib/netsim/mega-data.ts"),
    hintsName: "MEGA_HINTS",
    presetsName: "MEGA_PRESETS",
    source: "scripts/mega-labs.ts from lib/netsim/mega-solutions.ts",
  },
  process.argv.slice(2)
);
process.exit(failed ? 1 : 0);
