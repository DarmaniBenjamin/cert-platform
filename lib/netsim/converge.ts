import type { Topology } from "./types";
import { findIface, isTrunk, leaseFor, linkMode, physUp, recomputeDtp } from "./net";
import { applyBpduGuard, recomputeEtherChannel, recomputeStp } from "./l2proto";
import { recomputeL3 } from "./l3proto";

/**
 * Run the control-plane protocols after every change: DTP, EtherChannel
 * bundling, BPDU guard, spanning tree, HSRP and OSPF adjacencies.
 * Protocol state changes are logged to each device's console.
 */import { recomputeWireless } from "./wireless";

export function converge(t: Topology, log = true) {
  for (let pass = 0; pass < 3; pass++) {
    recomputeDtp(t);
    recomputeEtherChannel(t);
    if (!applyBpduGuard(t)) break;
  }
  recomputeStp(t);
  reportRootGuard(t, log);
  dhcpClients(t, log);
  recomputeL3(t, log);
  reportDuplexMismatch(t, log);
  recomputeWireless(t);
}

/** Router interfaces with "ip address dhcp" request an address until they get one. */
function dhcpClients(t: Topology, log: boolean) {
  for (const dev of Object.values(t.devices)) {
    for (const ifc of dev.ios?.cfg.ifaces ?? []) {
      if (!ifc.dhcpClient || ifc.ip || !physUp(t, dev, ifc)) continue;
      const lease = leaseFor(t, dev, ifc.name, ifc.mac);
      if (!lease) continue;
      ifc.ip = lease.ip;
      ifc.mask = lease.mask;
      ifc.method = "DHCP";
      ifc.dhcpGateway = lease.gateway || undefined;
      if (log) {
        dev.screen.push(
          `%DHCP-6-ADDRESS_ASSIGN: Interface ${ifc.name} assigned DHCP address ${lease.ip}, mask ${lease.mask}, hostname ${dev.ios!.cfg.hostname}`,
          ""
        );
      }
    }
  }
}

/** Root guard logs when it blocks a port and when the port recovers. */
function reportRootGuard(t: Topology, log: boolean) {
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios || dev.kind !== "switch") continue;
    const now = new Set<string>();
    for (const [vlan, record] of Object.entries(dev.stp ?? {})) {
      for (const [port, state] of Object.entries(record.ports)) if (state.rootInconsistent) now.add(`${port}|${vlan}`);
    }
    dev.proto ??= {};
    const before = new Set((dev.proto.rootguard ?? "").split(",").filter(Boolean));
    dev.proto.rootguard = [...now].join(",");
    if (!log) continue;
    const label = (vlan: string) => `VLAN${vlan.padStart(4, "0")}`;
    for (const item of now) {
      if (before.has(item)) continue;
      const [port, vlan] = item.split("|");
      dev.screen.push(`%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port ${port} on ${label(vlan)}.`);
    }
    for (const item of before) {
      if (now.has(item)) continue;
      const [port, vlan] = item.split("|");
      dev.screen.push(`%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ${port} on ${label(vlan)}.`);
    }
  }
}

/** CDP notices a duplex mismatch between two Cisco devices and logs it on both. */
function reportDuplexMismatch(t: Topology, log: boolean) {
  for (const link of t.links) {
    const ends = [link.a, link.b].map((end) => {
      const dev = t.devices[end.device];
      const ifc = dev?.ios ? findIface(dev, end.iface) : undefined;
      return dev && ifc ? { dev, ifc } : null;
    });
    if (!ends[0] || !ends[1]) continue;
    for (const [mine, theirs] of [[ends[0], ends[1]], [ends[1], ends[0]]] as const) {
      reportNativeMismatch(mine, theirs, log && physUp(t, mine.dev, mine.ifc));
      const key = `duplex:${mine.ifc.name}`;
      const mode = physUp(t, mine.dev, mine.ifc) ? linkMode(t, mine.dev, mine.ifc) : null;
      const cdp = (end: typeof mine) => end.dev.ios!.cfg.cdpRun !== false && end.ifc.cdp !== false;
      const mismatch = !!mode?.mismatch && cdp(mine) && cdp(theirs);
      mine.dev.proto ??= {};
      const was = mine.dev.proto[key];
      mine.dev.proto[key] = mismatch ? "mismatch" : "ok";
      if (!mismatch || was === "mismatch" || !log) continue;
      mine.dev.screen.push(
        `%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on ${mine.ifc.name} (not ${mode!.peerDuplex} duplex), with ${theirs.dev.ios!.cfg.hostname} ${theirs.ifc.name} (${mode!.peerDuplex} duplex).`
      );
    }
  }
}

type End = { dev: import("./types").Device; ifc: import("./types").Iface };

/** CDP compares native VLANs on the two ends of a trunk. */
function reportNativeMismatch(mine: End, theirs: End, log: boolean) {
  const key = `native:${mine.ifc.name}`;
  const cdp = (end: End) => end.dev.ios!.cfg.cdpRun !== false && end.ifc.cdp !== false;
  const a = mine.ifc.switchport;
  const b = theirs.ifc.switchport;
  const mismatch = !!a && !!b && isTrunk(mine.ifc) && isTrunk(theirs.ifc) && a.nativeVlan !== b.nativeVlan && cdp(mine) && cdp(theirs);
  mine.dev.proto ??= {};
  const was = mine.dev.proto[key];
  mine.dev.proto[key] = mismatch ? "mismatch" : "ok";
  if (!mismatch || was === "mismatch" || !log) return;
  mine.dev.screen.push(
    `%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ${mine.ifc.name} (${a!.nativeVlan}), with ${theirs.dev.ios!.cfg.hostname} ${theirs.ifc.name} (${b!.nativeVlan}).`
  );
}
