import { createHmac } from "node:crypto";
import type { LabSpec } from "./labs";

/** Flags are derived from a server-side secret so they never appear in the browser bundle. */
export function labFlag(lab: LabSpec, prefix = "PASSPATH") {
  const secret = process.env.LAB_FLAG_SECRET ?? "certpath-dev-flag-secret-change-me";
  const digest = createHmac("sha256", secret).update(`lab:${lab.id}`).digest("hex").slice(0, 12);
  return `${prefix}{${lab.flagWord}_${digest}}`;
}

/** Flags given out under the site's earlier names (PACKETWISE{...}, CERTPATH{...}) are still accepted. */
export function acceptedFlags(lab: LabSpec) {
  return [labFlag(lab), labFlag(lab, "PACKETWISE"), labFlag(lab, "CERTPATH")];
}
