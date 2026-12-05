import type { Topology } from "./types";
import { recomputeDtp } from "./net";
import { applyBpduGuard, recomputeEtherChannel, recomputeStp } from "./l2proto";
import { recomputeL3 } from "./l3proto";

/**
 * Run the control-plane protocols after every change: DTP, EtherChannel
 * bundling, BPDU guard, spanning tree, HSRP and OSPF adjacencies.
 * Protocol state changes are logged to each device's console.
 */
export function converge(t: Topology, log = true) {
  for (let pass = 0; pass < 3; pass++) {
    recomputeDtp(t);
    recomputeEtherChannel(t);
    if (!applyBpduGuard(t)) break;
  }
  recomputeStp(t);
  recomputeL3(t, log);
}
