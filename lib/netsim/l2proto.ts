import type { ChannelMode, Device, Iface, MstRegion, StpPort, StpVlan, Topology } from "./types";
import { compressVlans } from "./util";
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

export function showEtherchannelLoadBalance(dev: Device) {
  const method = dev.ios!.cfg.poLoadBalance ?? "src-mac";
  const label: Record<string, string> = {
    "src-mac": "Source MAC address",
    "dst-mac": "Destination MAC address",
    "src-dst-mac": "Source XOR Destination MAC address",
    "src-ip": "Source IP address",
    "dst-ip": "Destination IP address",
    "src-dst-ip": "Source XOR Destination IP address",
  };
  return [
    "EtherChannel Load-Balancing Configuration:",
    `        ${method}`,
    "",
    "EtherChannel Load-Balancing Addresses Used Per-Protocol:",
    `Non-IP: ${method.includes("ip") ? "Source XOR Destination MAC address" : label[method]}`,
    `  IPv4: ${label[method]}`,
    `  IPv6: ${label[method]}`,
  ];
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
  for (const port of [...dev.ios!.cfg.ifaces, ...(dev.wifiPorts ?? [])]) {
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
  const cfg = dev.ios!.cfg;
  if (cfg.stpMode === "mst") return cfg.mstPriority?.[stpInstance(dev, vlan)] ?? 32768;
  return cfg.stpPriority?.[vlan] ?? 32768;
}

/* ---------- MST ---------- */

const regionKey = (dev: Device) => {
  const region = dev.ios!.cfg.mst;
  const instances = Object.entries(region?.instances ?? {})
    .filter(([, vlans]) => vlans.length)
    .map(([id, vlans]) => `${id}:${[...vlans].sort((a, b) => a - b).join(",")}`)
    .sort();
  return `${region?.name ?? ""}|${region?.revision ?? 0}|${instances.join(";")}`;
};

/** The MST instance a VLAN is mapped to in this switch's region (0, the IST, when it isn't mapped). */
export function mstInstanceOf(dev: Device, vlan: number) {
  for (const [id, vlans] of Object.entries(dev.ios!.cfg.mst?.instances ?? {})) if (vlans.includes(vlan)) return Number(id);
  return 0;
}

/**
 * Switches only share MST instances inside one region (same name, revision and
 * VLAN-to-instance mapping). This simulator models the common mistake: when the
 * MST switches don't all agree, the instances can't cross the boundary, so every
 * VLAN falls back to the CIST (instance 0) and per-instance load sharing is lost.
 */
let regionsAgree = true;

/** The spanning tree a VLAN follows on this switch: its VLAN (PVST) or its MST instance. */
export function stpInstance(dev: Device, vlan: number) {
  if (dev.ios!.cfg.stpMode !== "mst") return vlan;
  return regionsAgree ? mstInstanceOf(dev, vlan) : 0;
}

const sysId = (dev: Device, vlan: number) => (dev.ios!.cfg.stpMode === "mst" ? stpInstance(dev, vlan) : vlan);

function portCost(dev: Device, port: Iface, vlan: number) {
  const mst = dev.ios!.cfg.stpMode === "mst";
  const sp = port.switchport;
  if (mst && sp?.mstCost?.[stpInstance(dev, vlan)] !== undefined) return sp.mstCost[stpInstance(dev, vlan)];
  if (!mst && sp?.vlanCost?.[vlan] !== undefined) return sp.vlanCost[vlan];
  if (sp?.stpCost) return sp.stpCost;
  // MST uses the 32-bit (long) path costs of 802.1D-2004; PVST+ uses the short ones.
  if (port.kind === "portchannel") {
    const group = Number(port.name.replace("Port-channel", ""));
    const bundled = members(dev, group).filter((item) => item.chFlag === "P");
    const gig = bundled[0]?.name.startsWith("Gigabit");
    const count = Math.max(1, bundled.length);
    if (mst) return Math.round((gig ? 20000 : 200000) / count);
    if (gig) return count >= 2 ? 3 : 4;
    return [19, 19, 12, 9, 8][Math.min(count, 4)] ?? 8;
  }
  const speed = port.speed !== "auto" ? Number(port.speed) : port.name.startsWith("Gigabit") ? 1000 : 100;
  if (mst) return speed >= 1000 ? 20000 : speed >= 100 ? 200000 : 2000000;
  return speed >= 1000 ? 4 : speed >= 100 ? 19 : 100;
}

export function portNumber(dev: Device, port: Iface) {
  if (port.kind === "portchannel") return 64 + Number(port.name.replace("Port-channel", ""));
  const ethernet = dev.ios!.cfg.ifaces.filter((ifc) => ifc.kind === "ethernet");
  return ethernet.indexOf(port) + 1;
}

const portPriority = (dev: Device, port: Iface, vlan: number) => {
  const sp = port.switchport;
  if (dev.ios!.cfg.stpMode === "mst" && sp?.mstPriority?.[stpInstance(dev, vlan)] !== undefined) return sp.mstPriority[stpInstance(dev, vlan)];
  return sp?.stpPriority ?? 128;
};

type Bid = [number, string];
const cmpBid = (a: Bid, b: Bid) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
const portId = (port: Iface, dev: Device, vlan: number) => portPriority(dev, port, vlan) * 1000 + portNumber(dev, port);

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
  const mstKeys = new Set(switches.filter((sw) => sw.ios!.cfg.stpMode === "mst").map(regionKey));
  regionsAgree = mstKeys.size <= 1;

  const vlans = new Set<number>();
  for (const sw of switches) for (const item of sw.ios!.cfg.vlans) if (item.id < 1002) vlans.add(item.id);

  for (const vlan of vlans) {
    const nodes = switches.filter((sw) => vlanExists(sw, vlan));
    const bid = (dev: Device): Bid => [bridgePriority(dev, vlan) + sysId(dev, vlan), bridgeMac(dev)];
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
              const via = cost.get(lp.peer.dev.id)! + portCost(sw, lp.port, vlan);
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
              cost.get(lp.peer.dev.id)! + portCost(sw, lp.port, vlan),
              bid(lp.peer.dev),
              portId(lp.peer.port, lp.peer.dev, vlan),
              portId(lp.port, sw, vlan),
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
            ...(sw.ios!.cfg.stpMode === "mst" ? { instance: stpInstance(sw, vlan) } : {}),
          };
          for (const lp of ports.get(sw.id) ?? []) {
            const boundary: StpPort["boundary"] =
              sw.ios!.cfg.stpMode !== "mst" || !lp.peer
                ? undefined
                : lp.peer.dev.ios!.cfg.stpMode !== "mst"
                  ? "pvst"
                  : regionKey(lp.peer.dev) !== regionKey(sw)
                    ? "region"
                    : undefined;
            const base = {
              cost: portCost(sw, lp.port, vlan),
              priority: portPriority(sw, lp.port, vlan),
              number: portNumber(sw, lp.port),
              edge: isEdge(sw, lp.phys),
              ...(boundary ? { boundary } : {}),
            };
            if (inconsistent.has(key(sw, lp.port))) {
              record.ports[lp.port.name] = { ...base, role: "Desg", state: "BKN", rootInconsistent: true };
              continue;
            }
            let role: StpPort["role"] = "Desg";
            if (lp.peer) {
              if (rootPort.get(sw.id) === lp) role = "Root";
              else {
                const mine: [number, Bid, number] = [cost.get(sw.id)!, bid(sw), portId(lp.port, sw, vlan)];
                const theirs: [number, Bid, number] = [cost.get(lp.peer.dev.id)!, bid(lp.peer.dev), portId(lp.peer.port, lp.peer.dev, vlan)];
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

const isMst = (dev: Device) => dev.ios!.cfg.stpMode === "mst";

/**
 * The spanning trees a switch runs: one per VLAN (PVST+), or one per MST
 * instance, using the lowest VLAN of the instance as its record.
 */
function trees(dev: Device, only?: number) {
  const vlans = Object.keys(dev.stp ?? {})
    .map(Number)
    .filter((vlan) => Object.keys(dev.stp![vlan].ports).length)
    .sort((a, b) => a - b);
  if (!isMst(dev)) {
    return vlans.filter((vlan) => only === undefined || vlan === only).map((vlan) => ({ label: vlanLabel(vlan), id: vlan, vlans: [vlan], record: dev.stp![vlan] }));
  }
  const byInstance = new Map<number, number[]>();
  for (const vlan of vlans) {
    const instance = dev.stp![vlan].instance ?? 0;
    byInstance.set(instance, [...(byInstance.get(instance) ?? []), vlan]);
  }
  const wanted = only === undefined ? undefined : dev.stp?.[only]?.instance;
  return [...byInstance]
    .sort((a, b) => a[0] - b[0])
    .filter(([instance]) => only === undefined || instance === wanted)
    .map(([instance, list]) => ({ label: `MST${instance}`, id: instance, vlans: list, record: dev.stp![list[0]] }));
}

function portLine(dev: Device, port: Iface, p: StpPort) {
  const type = `P2p${p.edge ? " Edge" : ""}${p.boundary === "pvst" ? " Bound(PVST)" : ""}${p.rootInconsistent ? " *ROOT_Inc" : ""}`;
  return `${short(port.name).padEnd(20)}${p.role} ${p.state === "BKN" ? "BKN*" : `${p.state} `}${String(p.cost).padEnd(p.state === "BKN" ? 9 : 10)}${`${p.priority}.${p.number}`.padEnd(9)}${type}`;
}

function portOrder(dev: Device, record: StpVlan) {
  return Object.keys(record.ports)
    .map((name) => findIface(dev, name)!)
    .sort((a, b) => (a.kind === "portchannel" ? 1 : 0) - (b.kind === "portchannel" ? 1 : 0) || portNumber(dev, a) - portNumber(dev, b));
}

export function showSpanningTree(dev: Device, only?: number) {
  const out: string[] = [];
  const mode = isMst(dev) ? "mstp" : dev.ios!.cfg.stpMode === "rapid-pvst" ? "rstp" : "ieee";

  for (const { label, id, record } of trees(dev, only)) {
    const isRoot = record.rootMac === record.mac && record.rootPriority === record.priority;
    const rootPort = record.rootPort ? findIface(dev, record.rootPort) : undefined;
    out.push(
      label,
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
      `  Bridge ID  Priority    ${record.priority}  (priority ${record.priority - id} sys-id-ext ${id})`,
      `             Address     ${record.mac}`,
      "             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec",
      ...(isMst(dev) ? [] : ["             Aging Time  300 sec"]),
      "",
      "Interface           Role Sts Cost      Prio.Nbr Type",
      "------------------- ---- --- --------- -------- --------------------------------"
    );
    for (const port of portOrder(dev, record)) out.push(portLine(dev, port, record.ports[port.name]));
    out.push("");
  }
  if (!out.length) return only === undefined ? ["No spanning tree instance exists."] : [`Spanning tree instance(s) for vlan ${only} does not exist.`];
  return out;
}

/* ---------- MST show commands ---------- */

/** VLANs mapped to each instance; instance 0 gets every VLAN not mapped elsewhere. */
function instanceVlans(region: MstRegion | undefined) {
  const mapped = Object.entries(region?.instances ?? {})
    .map(([id, vlans]) => [Number(id), [...vlans].sort((a, b) => a - b)] as const)
    .filter(([, vlans]) => vlans.length)
    .sort((a, b) => a[0] - b[0]);
  const taken = new Set(mapped.flatMap(([, vlans]) => vlans));
  const rest: number[] = [];
  for (let vlan = 1; vlan <= 4094; vlan++) if (!taken.has(vlan)) rest.push(vlan);
  return [[0, rest] as const, ...mapped];
}

export function showMstRegion(region: MstRegion | undefined) {
  const list = instanceVlans(region);
  return [
    `Name      [${region?.name ?? ""}]`,
    `Revision  ${String(region?.revision ?? 0).padEnd(6)}Instances configured ${list.length}`,
    "",
    "Instance  Vlans mapped",
    "--------  ---------------------------------------------------------------------",
    ...list.map(([id, vlans]) => `${String(id).padEnd(10)}${compressVlans(vlans)}`),
    "-------------------------------------------------------------------------------",
  ];
}

export function showSpanningTreeMst(dev: Device, only?: number) {
  if (!isMst(dev)) return ["% Switch is not in mst mode"];
  const out: string[] = [];
  const mapped = new Map(instanceVlans(dev.ios!.cfg.mst));
  for (const { id, record } of trees(dev)) {
    if (only !== undefined && id !== only) continue;
    const isRoot = record.rootMac === record.mac && record.rootPriority === record.priority;
    const rootPort = record.rootPort ? findIface(dev, record.rootPort) : undefined;
    out.push(
      "",
      `##### MST${id}    vlans mapped:   ${compressVlans([...(mapped.get(id) ?? [])])}`,
      `Bridge        address ${record.mac}  priority      ${record.priority} (${record.priority - id} sysid ${id})`,
      isRoot
        ? `Root          this switch for ${id === 0 ? "the CIST" : `MST${id}`}`
        : `Root          address ${record.rootMac}  priority      ${record.rootPriority} (${record.rootPriority - id} sysid ${id})`,
      ...(isRoot ? [] : [`              port    ${short(rootPort?.name ?? "").padEnd(17)}cost          ${record.rootCost}`]),
      ...(id === 0
        ? [
            "Operational   hello time 2 , forward delay 15, max age 20, txholdcount 6",
            "Configured    hello time 2 , forward delay 15, max age 20, max hops    20",
          ]
        : []),
      "",
      "Interface        Role Sts Cost      Prio.Nbr Type",
      "---------------- ---- --- --------- -------- --------------------------------"
    );
    for (const port of portOrder(dev, record)) {
      const p = record.ports[port.name];
      const bound = p.boundary === "pvst" ? " Bound(PVST)" : p.boundary === "region" ? " Bound(RSTP)" : "";
      out.push(
        `${short(port.name).padEnd(17)}${p.role} ${p.state === "BKN" ? "BKN*" : `${p.state} `}${String(p.cost).padEnd(p.state === "BKN" ? 9 : 10)}${`${p.priority}.${p.number}`.padEnd(9)}P2p${p.edge ? " Edge" : ""}${bound}`
      );
    }
  }
  if (!out.length) return only === undefined ? ["No spanning tree instance exists."] : [`% MST instance ${only} does not exist`];
  return out;
}

/** show spanning-tree summary: the mode, global defaults and a count of port states per tree. */
export function showSpanningTreeSummary(dev: Device) {
  const cfg = dev.ios!.cfg;
  const mode = isMst(dev) ? "mst" : cfg.stpMode === "rapid-pvst" ? "rapid-pvst" : "pvst";
  const rootFor = trees(dev)
    .filter(({ record }) => record.rootMac === record.mac && record.rootPriority === record.priority)
    .map(({ label }) => label);
  const yes = (on: unknown) => (on ? "enabled" : "disabled");
  const out = [
    `Switch is in ${mode} mode`,
    `Root bridge for: ${rootFor.length ? rootFor.join(", ") : "none"}`,
    `EtherChannel misconfig guard            is enabled`,
    `Extended system ID                      is enabled`,
    `Portfast Default                        is ${yes(cfg.portfastDefault)}`,
    `PortFast BPDU Guard Default             is ${yes(cfg.bpduGuardDefault)}`,
    `Portfast BPDU Filter Default            is disabled`,
    `Loopguard Default                       is disabled`,
    `UplinkFast                              is disabled`,
    `BackboneFast                            is disabled`,
    `Pathcost method used                    is short`,
    "",
    "Name                   Blocking Listening Learning Forwarding STP Active",
    "---------------------- -------- --------- -------- ---------- ----------",
  ];
  let totals = [0, 0, 0, 0];
  for (const { label, record } of trees(dev)) {
    const ports = Object.values(record.ports);
    // The simulator converges instantly, so ports are only ever blocking or forwarding.
    const count = [ports.filter((port) => port.state !== "FWD").length, 0, 0, ports.filter((port) => port.state === "FWD").length];
    totals = totals.map((value, index) => value + count[index]);
    out.push(`${label.padEnd(23)}${String(count[0]).padStart(8)}${String(count[1]).padStart(10)}${String(count[2]).padStart(9)}${String(count[3]).padStart(11)}${String(ports.length).padStart(11)}`);
  }
  out.push("---------------------- -------- --------- -------- ---------- ----------");
  out.push(`${`${trees(dev).length} vlans`.padEnd(23)}${String(totals[0]).padStart(8)}${String(totals[1]).padStart(10)}${String(totals[2]).padStart(9)}${String(totals[3]).padStart(11)}${String(totals.reduce((a, b) => a + b, 0)).padStart(11)}`);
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
  for (const { label, record } of trees(dev)) {
    out.push(
      `${(isMst(dev) ? `MST${label.slice(3).padStart(4, "0")}` : label).padEnd(17)}${`${record.rootPriority} ${record.rootMac}`.padEnd(21)}${String(record.rootCost).padStart(9)}    2   20  15  ${record.rootPort ? short(record.rootPort) : ""}`
    );
  }
  return out;
}
