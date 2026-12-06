import type { ChannelMode, Device, Iface, StpPort, StpVlan, Topology } from "./types";
import { findIface, isTrunk, peerOf, physUp, portInVlan, vlanExists } from "./net";

/* ---------- EtherChannel ---------- */

export const poName = (group: number) => `Port-channel${group}`;

export function channelProtocol(mode: ChannelMode) {
  return mode === "active" || mode === "passive" ? "LACP" : mode === "desirable" || mode === "auto" ? "PAgP" : "-";
}

function compatible(a: ChannelMode, b: ChannelMode) {
  if (a === "on" || b === "on") return a === "on" && b === "on";
  if (channelProtocol(a) !== channelProtocol(b)) return false;
  // At least one side must actively negotiate.
  return a === "active" || b === "active" || a === "desirable" || b === "desirable";
}

const SP_KEYS = ["mode", "accessVlan", "nativeVlan", "allowed"] as const;

export function members(dev: Device, group: number) {
  return dev.ios!.cfg.ifaces.filter((ifc) => ifc.kind === "ethernet" && ifc.channel?.group === group);
}

/** Work out which member ports are bundled into their port-channel. */
export function recomputeEtherChannel(t: Topology) {
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios) continue;
    for (const po of dev.ios.cfg.ifaces.filter((ifc) => ifc.kind === "portchannel")) {
      const group = Number(po.name.replace("Port-channel", ""));
      let peerDevice: string | undefined;
      for (const port of members(dev, group)) {
        port.chFlag = "D";
        if (!physUp(t, dev, port)) continue;
        const peer = peerOf(t, dev.id, port.name);
        const peerDev = peer ? t.devices[peer.device] : undefined;
        const remote = peerDev?.ios ? findIface(peerDev, peer!.iface) : undefined;

        const matches = !!po.switchport && !!port.switchport && SP_KEYS.every((key) => port.switchport![key] === po.switchport![key]);
        if (!matches) {
          port.chFlag = "s";
          continue;
        }
        if (!remote?.channel || !compatible(port.channel!.mode, remote.channel.mode)) {
          port.chFlag = port.channel!.mode === "on" ? "s" : "I";
          continue;
        }
        // Every bundled link must lead to the same neighbour switch.
        peerDevice ??= peer!.device;
        port.chFlag = peer!.device === peerDevice ? "P" : "s";
      }
      if (po.switchport) po.switchport.dtpTrunk = members(dev, group).some((port) => port.chFlag === "P" && port.switchport?.dtpTrunk);
      po.bandwidth = Math.max(1, members(dev, group).filter((port) => port.chFlag === "P").reduce((sum, port) => sum + port.bandwidth, 0));
    }
  }
}

export function poUp(dev: Device, po: Iface) {
  const group = Number(po.name.replace("Port-channel", ""));
  return !po.shutdown && members(dev, group).some((port) => port.chFlag === "P");
}

/** The interface STP and MAC learning see: the port-channel for bundled members. */
export function logicalPort(dev: Device, port: Iface): Iface {
  if (port.channel && port.chFlag === "P") return findIface(dev, poName(port.channel.group)) ?? port;
  return port;
}

/** Physical links a switch can send a frame out of, one per logical port. */
export function forwardingPorts(dev: Device) {
  const out: { logical: Iface; phys: Iface }[] = [];
  const usedGroups = new Set<number>();
  for (const port of dev.ios!.cfg.ifaces) {
    if (port.kind !== "ethernet" || !port.switchport) continue;
    if (port.channel && port.chFlag === "P") {
      if (usedGroups.has(port.channel.group)) continue;
      usedGroups.add(port.channel.group);
    }
    out.push({ logical: logicalPort(dev, port), phys: port });
  }
  return out;
}

export function showEtherchannelSummary(dev: Device) {
  const pos = dev.ios!.cfg.ifaces.filter((ifc) => ifc.kind === "portchannel");
  const out = [
    "Flags:  D - down        P - bundled in port-channel",
    "        I - stand-alone s - suspended",
    "        H - Hot-standby (LACP only)",
    "        R - Layer3      S - Layer2",
    "        U - in use      f - failed to allocate aggregator",
    "",
    "        M - not in use, minimum links not met",
    "        u - unsuitable for bundling",
    "        w - waiting to be aggregated",
    "        d - default port",
    "",
    "",
    `Number of channel-groups in use: ${pos.length}`,
    `Number of aggregators:           ${pos.length}`,
    "",
    "Group  Port-channel  Protocol    Ports",
    "------+-------------+-----------+-----------------------------------------------",
  ];
  for (const po of pos) {
    const group = Number(po.name.replace("Port-channel", ""));
    const ports = members(dev, group);
    const proto = ports[0]?.channel ? channelProtocol(ports[0].channel.mode) : "-";
    const flags = poUp(dev, po) ? "SU" : "SD";
    const list = ports.map((port) => `${short(port.name)}(${port.chFlag ?? "D"})`).join(" ");
    out.push(`${String(group).padEnd(7)}${`Po${group}(${flags})`.padEnd(14)}${proto.padEnd(12)}${list}`);
  }
  return out;
}

const short = (name: string) => name.replace(/^GigabitEthernet/, "Gi").replace(/^FastEthernet/, "Fa").replace(/^Port-channel/, "Po");

/* ---------- Spanning tree (PVST+ / Rapid PVST+) ---------- */

export function bridgeMac(dev: Device) {
  return dev.ios!.cfg.ifaces.find((ifc) => ifc.name === "Vlan1")?.mac ?? dev.ios!.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ?? "000a.415b.7c01";
}

export function bridgePriority(dev: Device, vlan: number) {
  return dev.ios!.cfg.stpPriority?.[vlan] ?? 32768;
}

function portCost(dev: Device, port: Iface) {
  if (port.switchport?.stpCost) return port.switchport.stpCost;
  if (port.kind === "portchannel") {
    const group = Number(port.name.replace("Port-channel", ""));
    const bundled = members(dev, group).filter((item) => item.chFlag === "P");
    const gig = bundled[0]?.name.startsWith("Gigabit");
    const count = bundled.length;
    if (gig) return count >= 2 ? 3 : 4;
    return [19, 19, 12, 9, 8][Math.min(count, 4)] ?? 8;
  }
  const speed = port.speed !== "auto" ? Number(port.speed) : port.name.startsWith("Gigabit") ? 1000 : 100;
  return speed >= 1000 ? 4 : speed >= 100 ? 19 : 100;
}

export function portNumber(dev: Device, port: Iface) {
  if (port.kind === "portchannel") return 64 + Number(port.name.replace("Port-channel", ""));
  const ethernet = dev.ios!.cfg.ifaces.filter((ifc) => ifc.kind === "ethernet");
  return ethernet.indexOf(port) + 1;
}

const portPriority = (port: Iface) => port.switchport?.stpPriority ?? 128;

type Bid = [number, string];
const cmpBid = (a: Bid, b: Bid) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
const portId = (port: Iface, dev: Device) => portPriority(port) * 1000 + portNumber(dev, port);

interface Lp {
  dev: Device;
  port: Iface; // logical
  phys: Iface;
  peer?: { dev: Device; port: Iface };
}

function logicalPortsInVlan(t: Topology, dev: Device, vlan: number): Lp[] {
  const out: Lp[] = [];
  for (const { logical, phys } of forwardingPorts(dev)) {
    if (!physUp(t, dev, phys) || !portInVlan(logical, vlan)) continue;
    if (logical.kind === "portchannel" && logical.shutdown) continue;
    const end = peerOf(t, dev.id, phys.name);
    const peerDev = end ? t.devices[end.device] : undefined;
    const remote = peerDev?.ios ? findIface(peerDev, end!.iface) : undefined;
    let peer: Lp["peer"];
    // BPDU filter on either end: no BPDUs cross the link, so STP doesn't see the neighbor.
    if (peerDev?.kind === "switch" && remote?.switchport && vlanExists(peerDev, vlan) && !phys.switchport?.bpduFilter && !remote.switchport.bpduFilter) {
      const remoteLogical = logicalPort(peerDev, remote);
      if (portInVlan(remoteLogical, vlan)) peer = { dev: peerDev, port: remoteLogical };
    }
    out.push({ dev, port: logical, phys, peer });
  }
  return out;
}

export function recomputeStp(t: Topology) {
  const switches = Object.values(t.devices).filter((dev) => dev.kind === "switch" && dev.ios);
  for (const sw of switches) sw.stp = {};

  const vlans = new Set<number>();
  for (const sw of switches) for (const item of sw.ios!.cfg.vlans) if (item.id < 1002) vlans.add(item.id);

  for (const vlan of vlans) {
    const nodes = switches.filter((sw) => vlanExists(sw, vlan));
    const bid = (dev: Device): Bid => [bridgePriority(dev, vlan) + vlan, bridgeMac(dev)];
    // Root guard: a guarded port that would become a root port is cut off
    // (root-inconsistent) and the election runs again without that link.
    const inconsistent = new Set<string>();
    const key = (dev: Device, port: Iface) => `${dev.id}|${port.name}`;
    for (let attempt = 0; attempt < 8; attempt++) {
      const all = new Map<string, Lp[]>(nodes.map((sw) => [sw.id, logicalPortsInVlan(t, sw, vlan)]));
      const ports = new Map<string, Lp[]>(
        nodes.map((sw) => [
          sw.id,
          all.get(sw.id)!.map((lp) => (lp.peer && (inconsistent.has(key(sw, lp.port)) || inconsistent.has(key(lp.peer.dev, lp.peer.port))) ? { ...lp, peer: undefined } : lp)),
        ])
      );
      let violated = false;

      // Components of switches joined by links in this VLAN.
      const seen = new Set<string>();
      for (const start of nodes) {
        if (seen.has(start.id)) continue;
        const component: Device[] = [];
        const queue = [start];
        seen.add(start.id);
        while (queue.length) {
          const sw = queue.shift()!;
          component.push(sw);
          for (const lp of ports.get(sw.id) ?? []) {
            if (lp.peer && !seen.has(lp.peer.dev.id) && ports.has(lp.peer.dev.id)) {
              seen.add(lp.peer.dev.id);
              queue.push(lp.peer.dev);
            }
          }
        }

        const root = component.reduce((best, sw) => (cmpBid(bid(sw), bid(best)) < 0 ? sw : best));
        const cost = new Map<string, number>(component.map((sw) => [sw.id, sw === root ? 0 : Infinity]));
        for (let round = 0; round < component.length; round++) {
          for (const sw of component) {
            for (const lp of ports.get(sw.id) ?? []) {
              if (!lp.peer) continue;
              const via = cost.get(lp.peer.dev.id)! + portCost(sw, lp.port);
              if (via < cost.get(sw.id)!) cost.set(sw.id, via);
            }
          }
        }

        const rootPort = new Map<string, Lp>();
        for (const sw of component) {
          if (sw === root) continue;
          let best: { lp: Lp; key: [number, Bid, number, number] } | null = null;
          for (const lp of ports.get(sw.id) ?? []) {
            if (!lp.peer) continue;
            const key: [number, Bid, number, number] = [
              cost.get(lp.peer.dev.id)! + portCost(sw, lp.port),
              bid(lp.peer.dev),
              portId(lp.peer.port, lp.peer.dev),
              portId(lp.port, sw),
            ];
            const better =
              !best ||
              key[0] - best.key[0] ||
              cmpBid(key[1], best.key[1]) ||
              key[2] - best.key[2] ||
              key[3] - best.key[3];
            if (!best || (better as number) < 0) best = { lp, key };
          }
          if (best) rootPort.set(sw.id, best.lp);
        }

        for (const sw of component) {
          const lp = rootPort.get(sw.id);
          if (lp && portGuard(sw, lp) === "root") {
            inconsistent.add(key(sw, lp.port));
            violated = true;
          }
        }
        if (violated) continue;

        for (const sw of component) {
          const record: StpVlan = {
            rootPriority: bid(root)[0],
            rootMac: bid(root)[1],
            rootCost: cost.get(sw.id)!,
            rootPort: rootPort.get(sw.id)?.port.name,
            priority: bid(sw)[0],
            mac: bid(sw)[1],
            ports: {},
          };
          for (const lp of ports.get(sw.id) ?? []) {
            const base = { cost: portCost(sw, lp.port), priority: portPriority(lp.port), number: portNumber(sw, lp.port), edge: isEdge(sw, lp.phys) };
            if (inconsistent.has(key(sw, lp.port))) {
              record.ports[lp.port.name] = { ...base, role: "Desg", state: "BKN", rootInconsistent: true };
              continue;
            }
            let role: StpPort["role"] = "Desg";
            if (lp.peer) {
              if (rootPort.get(sw.id) === lp) role = "Root";
              else {
                const mine: [number, Bid, number] = [cost.get(sw.id)!, bid(sw), portId(lp.port, sw)];
                const theirs: [number, Bid, number] = [cost.get(lp.peer.dev.id)!, bid(lp.peer.dev), portId(lp.peer.port, lp.peer.dev)];
                const order = mine[0] - theirs[0] || cmpBid(mine[1], theirs[1]) || mine[2] - theirs[2];
                if (order > 0) role = lp.peer.dev === sw ? "Back" : "Altn";
              }
            }
            record.ports[lp.port.name] = { ...base, role, state: role === "Altn" || role === "Back" ? "BLK" : "FWD" };
          }
          sw.stp![vlan] = record;
        }
      }
      if (!violated) break;
    }
  }
}

/** PortFast: configured on the port, or "spanning-tree portfast default" on an access port. */
export function isEdge(dev: Device, port: Iface) {
  const sp = port.switchport;
  if (!sp) return false;
  return sp.portfast || (!!dev.ios?.cfg.portfastDefault && !isTrunk(port));
}

function portGuard(dev: Device, lp: Lp) {
  return lp.phys.switchport?.guard ?? lp.port.switchport?.guard;
}

/** False when STP has this (logical) port blocking in the VLAN. */
export function stpForwards(dev: Device, port: Iface, vlan: number) {
  const record = dev.stp?.[vlan]?.ports[logicalPort(dev, port).name];
  return !record || record.state === "FWD";
}

/** BPDU guard: a switch on the far end of a guarded port err-disables it. */
export function applyBpduGuard(t: Topology) {
  let changed = false;
  for (const dev of Object.values(t.devices)) {
    if (dev.kind !== "switch" || !dev.ios) continue;
    for (const port of dev.ios.cfg.ifaces) {
      const guarded = port.switchport?.bpduGuard || (dev.ios.cfg.bpduGuardDefault && isEdge(dev, port));
      if (!guarded || port.switchport?.bpduFilter || port.errDisabled || !physUp(t, dev, port)) continue;
      const end = peerOf(t, dev.id, port.name);
      const peerDev = end ? t.devices[end.device] : undefined;
      const remote = peerDev?.ios ? findIface(peerDev, end!.iface) : undefined;
      if (peerDev?.kind !== "switch" || !remote?.switchport) continue;
      port.errDisabled = true;
      port.errReason = "bpduguard";
      changed = true;
      dev.screen?.push(
        `%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${port.name} with BPDU Guard enabled. Disabling port.`,
        `%PM-4-ERR_DISABLE: bpduguard error detected on ${short(port.name)}, putting ${short(port.name)} in err-disable state`,
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${port.name}, changed state to down`,
        `%LINK-3-UPDOWN: Interface ${port.name}, changed state to down`
      );
    }
  }
  return changed;
}

function vlanLabel(vlan: number) {
  return `VLAN${String(vlan).padStart(4, "0")}`;
}

export function showSpanningTree(dev: Device, only?: number) {
  const out: string[] = [];
  const mode = dev.ios!.cfg.stpMode === "rapid-pvst" ? "rstp" : "ieee";
  const vlans = Object.keys(dev.stp ?? {})
    .map(Number)
    .filter((vlan) => only === undefined || vlan === only)
    .sort((a, b) => a - b);

  for (const vlan of vlans) {
    const record = dev.stp![vlan];
    const names = Object.keys(record.ports);
    if (!names.length) continue;
    const isRoot = record.rootMac === record.mac && record.rootPriority === record.priority;
    const rootPort = record.rootPort ? findIface(dev, record.rootPort) : undefined;
    out.push(
      vlanLabel(vlan),
      `  Spanning tree enabled protocol ${mode}`,
      `  Root ID    Priority    ${record.rootPriority}`,
      `             Address     ${record.rootMac}`,
      ...(isRoot
        ? ["             This bridge is the root"]
        : [
            `             Cost        ${record.rootCost}`,
            `             Port        ${rootPort ? portNumber(dev, rootPort) : 0} (${record.rootPort})`,
          ]),
      "             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec",
      "",
      `  Bridge ID  Priority    ${record.priority}  (priority ${record.priority - vlan} sys-id-ext ${vlan})`,
      `             Address     ${record.mac}`,
      "             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec",
      "             Aging Time  300 sec",
      "",
      "Interface           Role Sts Cost      Prio.Nbr Type",
      "------------------- ---- --- --------- -------- --------------------------------"
    );
    const order = names
      .map((name) => findIface(dev, name)!)
      .sort((a, b) => (a.kind === "portchannel" ? 1 : 0) - (b.kind === "portchannel" ? 1 : 0) || portNumber(dev, a) - portNumber(dev, b));
    for (const port of order) {
      const p = record.ports[port.name];
      out.push(
        `${short(port.name).padEnd(20)}${p.role} ${p.state === "BKN" ? "BKN*" : `${p.state} `}${String(p.cost).padEnd(p.state === "BKN" ? 9 : 10)}${`${p.priority}.${p.number}`.padEnd(9)}P2p${p.edge ? " Edge" : ""}${p.rootInconsistent ? " *ROOT_Inc" : ""}`
      );
    }
    out.push("");
  }
  if (!out.length) return only === undefined ? ["No spanning tree instance exists."] : [`Spanning tree instance(s) for vlan ${only} does not exist.`];
  return out;
}

export function showInconsistentPorts(dev: Device) {
  const out = [
    "Name                 Interface                Inconsistency",
    "-------------------- ------------------------ ------------------",
  ];
  let count = 0;
  for (const vlan of Object.keys(dev.stp ?? {}).map(Number).sort((a, b) => a - b)) {
    for (const [name, port] of Object.entries(dev.stp![vlan].ports)) {
      if (!port.rootInconsistent) continue;
      count++;
      out.push(`${vlanLabel(vlan).padEnd(21)}${name.padEnd(25)}Root Inconsistent`);
    }
  }
  out.push("", `Number of inconsistent ports (segments) in the system : ${count}`, "");
  return out;
}

export function showSpanningTreeRoot(dev: Device) {
  const out = [
    "                                        Root    Hello Max Fwd",
    "Vlan                   Root ID          Cost    Time  Age Dly  Root Port",
    "---------------- -------------------- --------- ----- --- ---  ------------",
  ];
  for (const vlan of Object.keys(dev.stp ?? {}).map(Number).sort((a, b) => a - b)) {
    const record = dev.stp![vlan];
    if (!Object.keys(record.ports).length) continue;
    out.push(
      `${vlanLabel(vlan).padEnd(17)}${`${record.rootPriority} ${record.rootMac}`.padEnd(21)}${String(record.rootCost).padStart(9)}    2   20  15  ${record.rootPort ? short(record.rootPort) : ""}`
    );
  }
  return out;
}
