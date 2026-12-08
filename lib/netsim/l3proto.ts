import type { Device, Hsrp, Iface, Topology } from "./types";
import { recomputeOspf } from "./ospf";
import { recomputeBgp } from "./bgp";
import { ifState } from "./net";
import { ipToInt, sameSubnet } from "./util";
import { members, poUp } from "./l2proto";

const short = (name: string) =>
  name.replace(/^GigabitEthernet/, "Gi").replace(/^FastEthernet/, "Fa").replace(/^Port-channel/, "Po").replace(/^Loopback/, "Lo").replace(/^Vlan/, "Vl");

/** Record a protocol state and log the given lines when it changes. */
function track(dev: Device, key: string, value: string, lines: (previous: string | undefined) => string[], log: boolean) {
  dev.proto ??= {};
  const previous = dev.proto[key];
  if (previous === value) return;
  dev.proto[key] = value;
  if (log && dev.screen) dev.screen.push(...lines(previous));
}

/* ---------- Port-channel link state logging ---------- */

function logPortChannels(t: Topology, log: boolean) {
  for (const dev of Object.values(t.devices)) {
    for (const po of dev.ios?.cfg.ifaces.filter((ifc) => ifc.kind === "portchannel") ?? []) {
      const up = poUp(dev, po);
      const hasMembers = members(dev, Number(po.name.replace("Port-channel", ""))).length > 0;
      track(
        dev,
        `po:${po.name}`,
        up ? "up" : "down",
        (previous) =>
          previous === undefined && !up
            ? []
            : !hasMembers && !up
              ? []
              : [
                  `%LINK-3-UPDOWN: Interface ${po.name}, changed state to ${up ? "up" : "down"}`,
                  `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${po.name}, changed state to ${up ? "up" : "down"}`,
                ],
        log
      );
    }
  }
}

/* ---------- HSRP ---------- */

interface HsrpMember {
  dev: Device;
  ifc: Iface;
  group: Hsrp;
}

const hsrpRank = (item: HsrpMember) => item.group.priority * 2 ** 32 + ipToInt(item.ifc.ip!);

function recomputeHsrp(t: Topology, log: boolean) {
  const all: HsrpMember[] = [];
  for (const dev of Object.values(t.devices)) {
    for (const ifc of dev.ios?.cfg.ifaces ?? []) {
      for (const group of ifc.hsrp ?? []) {
        const up = !!ifc.ip && !!ifc.mask && ifState(t, dev, ifc).protocol === "up";
        if (!up) {
          setHsrpState(dev, ifc, group, "Init", log);
          group.active = undefined;
          group.standby = undefined;
          continue;
        }
        all.push({ dev, ifc, group });
      }
    }
  }

  const done = new Set<HsrpMember>();
  for (const first of all) {
    if (done.has(first)) continue;
    const peers = all.filter(
      (item) =>
        !done.has(item) &&
        item.group.group === first.group.group &&
        sameSubnet(item.ifc.ip!, first.ifc.ip!, first.ifc.mask!) &&
        item.ifc.mask === first.ifc.mask
    );
    peers.forEach((item) => done.add(item));

    const ranked = [...peers].sort((a, b) => hsrpRank(b) - hsrpRank(a));
    const current = peers.find((item) => item.group.state === "Active");
    let active = ranked[0];
    // Without preempt a higher-priority router waits until the active router fails.
    if (current && current !== active && !(active.group.preempt && hsrpRank(active) > hsrpRank(current))) active = current;
    const standby = ranked.find((item) => item !== active);
    const vip = active.group.ip ?? peers.find((item) => item.group.ip)?.group.ip;

    for (const item of peers) {
      const state = item === active ? "Active" : item === standby ? "Standby" : "Listen";
      if (!item.group.ip && vip) item.group.learnedIp = vip;
      item.group.active = active.ifc.ip;
      item.group.standby = standby?.ifc.ip;
      setHsrpState(item.dev, item.ifc, item.group, state, log);
    }
  }
}

function setHsrpState(dev: Device, ifc: Iface, group: Hsrp, state: NonNullable<Hsrp["state"]>, log: boolean) {
  const from = group.state ?? "Init";
  group.state = state;
  if (from === state) return;
  if (!log || !dev.screen) return;
  const steps: Record<string, string> = { Active: "Standby", Standby: "Speak", Listen: "Speak", Init: from };
  const via = from === "Init" && state !== "Init" ? steps[state] : from;
  dev.screen.push(`%HSRP-6-STATECHANGE: ${short(ifc.name)} Grp ${group.group} state ${via} -> ${state}`);
}

export function hsrpVip(group: Hsrp) {
  return group.ip ?? group.learnedIp;
}

export function showStandbyBrief(dev: Device) {
  const out = [
    "                     P indicates configured to preempt.",
    "                     |",
    "Interface   Grp  Pri P State   Active          Standby         Virtual IP",
  ];
  for (const ifc of dev.ios!.cfg.ifaces) {
    for (const group of ifc.hsrp ?? []) {
      const state = group.state ?? "Init";
      const active = state === "Active" ? "local" : group.active ?? "unknown";
      const standby = state === "Standby" ? "local" : group.standby ?? "unknown";
      out.push(
        `${short(ifc.name).padEnd(12)}${String(group.group).padEnd(5)}${String(group.priority).padStart(3)} ${group.preempt ? "P" : " "} ${state.padEnd(8)}${active.padEnd(16)}${standby.padEnd(16)}${hsrpVip(group) ?? "unknown"}`
      );
    }
  }
  return out;
}

export function showStandby(dev: Device) {
  const out: string[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    for (const group of ifc.hsrp ?? []) {
      const state = group.state ?? "Init";
      const version = ifc.hsrpVersion ?? 1;
      const mac = version === 2 ? `0000.0c9f.f${group.group.toString(16).padStart(3, "0")}` : `0000.0c07.ac${group.group.toString(16).padStart(2, "0")}`;
      out.push(
        `${ifc.name} - Group ${group.group}${version === 2 ? " (version 2)" : ""}`,
        `  State is ${state}`,
        `  Virtual IP address is ${hsrpVip(group) ?? "unknown"}`,
        `  Active virtual MAC address is ${state === "Init" ? "unknown" : mac} (MAC ${state === "Active" ? "In Use" : "Not In Use"})`,
        `    Local virtual MAC address is ${mac} (v${version} default)`,
        "  Hello time 3 sec, hold time 10 sec",
        `  Preemption ${group.preempt ? "enabled" : "disabled"}`,
        `  Active router is ${state === "Active" ? "local" : group.active ?? "unknown"}`,
        `  Standby router is ${state === "Standby" ? "local" : group.standby ?? "unknown"}`,
        `  Priority ${group.priority} (${group.priority === 100 ? "default 100" : "configured " + group.priority})`,
        `  Group name is "hsrp-${short(ifc.name)}-${group.group}" (default)`,
        ""
      );
    }
  }
  return out;
}

/* ---------- OSPF (see ospf.ts) and BGP (see bgp.ts) ---------- */

export { ospfCost, ospfRouterId, showIpOspf, showOspfInterface, showOspfInterfaceBrief, showOspfNeighbor } from "./ospf";

/* ---------- entry point ---------- */

export function recomputeL3(t: Topology, log = true) {
  logPortChannels(t, log);
  recomputeHsrp(t, log);
  recomputeOspf(t, log);
  recomputeBgp(t, log);
}
