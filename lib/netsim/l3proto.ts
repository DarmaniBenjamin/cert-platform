import type { Device, Hsrp, Iface, OspfNeighbor, OspfProcess, Topology } from "./types";
import { findIface, ifState, l2Reach, l3Ifaces, type L3If } from "./net";
import { routesPackets } from "./catalog";
import { ipToInt, maskToPrefix, networkOf, sameSubnet } from "./util";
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

/* ---------- OSPF ---------- */

export function ospfRouterId(t: Topology, dev: Device, pid: number) {
  const ospf = dev.ios!.cfg.ospf.find((item) => item.pid === pid);
  if (ospf?.routerId) return ospf.routerId;
  const ifaces = l3Ifaces(t, dev).filter((ifc) => !ifc.virtual);
  const loopbacks = ifaces.filter((ifc) => ifc.name.startsWith("Loopback"));
  const pool = loopbacks.length ? loopbacks : ifaces;
  if (!pool.length) return "0.0.0.0";
  return pool.map((ifc) => ifc.ip).sort((a, b) => ipToInt(b) - ipToInt(a))[0];
}

interface OspfIf {
  dev: Device;
  pid: number;
  ifc: L3If;
  iface: Iface;
  area: string;
  passive: boolean;
  cost: number;
  priority: number;
  rid: string;
}

function wildcardMatch(ip: string, address: string, wildcard: string) {
  const care = ~ipToInt(wildcard) >>> 0;
  return ((ipToInt(ip) & care) >>> 0) === ((ipToInt(address) & care) >>> 0);
}

export function ospfCost(ifc: Iface) {
  if (ifc.ospfCost) return ifc.ospfCost;
  if (ifc.kind === "loopback") return 1;
  return Math.max(1, Math.floor(100000 / Math.max(1, ifc.bandwidth)));
}

/** OSPF-enabled interfaces of every router in the topology. */
function ospfInterfaces(t: Topology): OspfIf[] {
  const out: OspfIf[] = [];
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios || !routesPackets(dev)) continue;
    for (const process of dev.ios.cfg.ospf) {
      const rid = ospfRouterId(t, dev, process.pid);
      if (rid === "0.0.0.0") continue;
      for (const ifc of l3Ifaces(t, dev)) {
        if (ifc.virtual) continue;
        const iface = findIface(dev, ifc.name)!;
        let area: string | undefined;
        if (iface.ospfArea?.pid === process.pid) area = iface.ospfArea.area;
        else area = process.networks.find((net) => wildcardMatch(ifc.ip, net.address, net.wildcard))?.area;
        if (area === undefined) continue;
        out.push({
          dev,
          pid: process.pid,
          ifc,
          iface,
          area,
          passive: process.passive.includes(ifc.name) || iface.kind === "loopback",
          cost: ospfCost(iface),
          priority: iface.ospfPriority ?? 1,
          rid,
        });
      }
    }
  }
  return out;
}

const ridCmp = (a: string, b: string) => ipToInt(a) - ipToInt(b);

interface Segment {
  key: string;
  members: OspfIf[];
  dr?: OspfIf;
  bdr?: OspfIf;
  /** Both ends configured with ip ospf network point-to-point: no DR or BDR. */
  p2p?: boolean;
}

function recomputeOspf(t: Topology, log: boolean) {
  const ifs = ospfInterfaces(t);

  // Group active (non-passive) interfaces into shared segments.
  const segments: Segment[] = [];
  for (const item of ifs.filter((entry) => !entry.passive)) {
    const net = `${networkOf(item.ifc.ip, item.ifc.mask)}/${item.ifc.mask}/${item.area}`;
    let segment = segments.find(
      (seg) =>
        seg.key === net &&
        seg.members.some((other) => other.dev !== item.dev && l2Reach(t, { dev: other.dev, ifc: other.ifc }, { dev: item.dev, ifc: item.ifc }))
    );
    if (!segment) {
      segment = { key: net, members: [] };
      segments.push(segment);
    }
    segment.members.push(item);
  }

  for (const seg of segments) {
    if (seg.members.length === 2 && seg.members.every((item) => item.iface.ospfNetwork === "point-to-point")) {
      seg.p2p = true;
      for (const item of seg.members) if (item.dev.proto) delete item.dev.proto[`ospfrole:${item.ifc.name}`];
      continue;
    }
    if (seg.members.length < 2) {
      for (const item of seg.members) if (item.dev.proto) delete item.dev.proto[`ospfrole:${item.ifc.name}`];
      continue;
    }
    const eligible = seg.members.filter((item) => item.priority > 0);
    const rank = (a: OspfIf, b: OspfIf) => b.priority - a.priority || ridCmp(b.rid, a.rid);
    // DR election is not pre-emptive: an existing DR keeps the role.
    const sticky = (role: "DR" | "BDR") =>
      eligible.find((item) => item.dev.proto?.[`ospfrole:${item.ifc.name}`] === role);
    seg.dr = sticky("DR") ?? [...eligible].sort(rank)[0];
    seg.bdr = [...eligible.filter((item) => item !== seg.dr)].sort((a, b) => {
      const keep = (item: OspfIf) => (item.dev.proto?.[`ospfrole:${item.ifc.name}`] === "BDR" ? 1 : 0);
      return keep(b) - keep(a) || rank(a, b);
    })[0];
    for (const item of seg.members) {
      item.dev.proto ??= {};
      item.dev.proto[`ospfrole:${item.ifc.name}`] = item === seg.dr ? "DR" : item === seg.bdr ? "BDR" : "DROTHER";
    }
  }

  // Neighbour tables and adjacency logging.
  const role = (seg: Segment, item: OspfIf) => (seg.p2p ? "  -" : item === seg.dr ? "DR" : item === seg.bdr ? "BDR" : "DROTHER");
  for (const dev of Object.values(t.devices)) {
    if (!dev.ios) continue;
    const nbrs: OspfNeighbor[] = [];
    for (const seg of segments) {
      for (const mine of seg.members.filter((item) => item.dev === dev)) {
        for (const other of seg.members.filter((item) => item.dev !== dev && item.pid !== undefined)) {
          const full = seg.p2p || seg.dr === mine || seg.bdr === mine || seg.dr === other || seg.bdr === other;
          nbrs.push({
            pid: mine.pid,
            routerId: other.rid,
            priority: other.priority,
            state: `${full ? "FULL" : "2WAY"}/${role(seg, other)}`,
            address: other.ifc.ip,
            iface: mine.ifc.name,
          });
        }
      }
    }
    const before = new Map((dev.ospfNbrs ?? []).map((nbr) => [`${nbr.routerId}|${nbr.iface}`, nbr]));
    const after = new Map(nbrs.map((nbr) => [`${nbr.routerId}|${nbr.iface}`, nbr]));
    if (log && dev.screen) {
      for (const [key, nbr] of after) {
        if (!before.has(key) && nbr.state.startsWith("FULL")) {
          dev.screen.push(`%OSPF-5-ADJCHG: Process ${nbr.pid}, Nbr ${nbr.routerId} on ${nbr.iface} from LOADING to FULL, Loading Done`);
        }
      }
      for (const [key, nbr] of before) {
        if (!after.has(key) && nbr.state.startsWith("FULL")) {
          dev.screen.push(`%OSPF-5-ADJCHG: Process ${nbr.pid}, Nbr ${nbr.routerId} on ${nbr.iface} from FULL to DOWN, Neighbor Down: Interface down or detached`);
        }
      }
    }
    dev.ospfNbrs = nbrs;
  }

  // Shortest-path first over routers and transit segments.
  const routers = [...new Set(ifs.map((item) => item.dev))];
  const transit = segments.filter((seg) => seg.members.length >= 2 && (seg.dr || seg.p2p));

  for (const self of routers) {
    const dist = new Map<string, number>([[`r:${self.id}`, 0]]);
    const first = new Map<string, { nextHop: string; iface: string }>();
    const visited = new Set<string>();

    const edges = (node: string): { to: string; cost: number; via?: { nextHop: string; iface: string } }[] => {
      if (node.startsWith("r:")) {
        const id = node.slice(2);
        return transit.flatMap((seg) =>
          seg.members.filter((item) => item.dev.id === id).map((item) => ({ to: `s:${seg.key}:${transit.indexOf(seg)}`, cost: item.cost }))
        );
      }
      const seg = transit[Number(node.split(":").pop())];
      return seg.members.map((item) => ({ to: `r:${item.dev.id}`, cost: 0, via: { nextHop: item.ifc.ip, iface: "" } }));
    };

    while (true) {
      let current: string | undefined;
      for (const [node, value] of dist) if (!visited.has(node) && (current === undefined || value < dist.get(current)!)) current = node;
      if (current === undefined) break;
      visited.add(current);
      for (const edge of edges(current)) {
        const value = dist.get(current)! + edge.cost;
        if (value >= (dist.get(edge.to) ?? Infinity)) continue;
        dist.set(edge.to, value);
        if (current === `r:${self.id}`) {
          // Leaving self onto a segment: remember the outgoing interface.
          const seg = transit[Number(edge.to.split(":").pop())];
          const mine = seg.members.find((item) => item.dev === self)!;
          first.set(edge.to, { nextHop: "", iface: mine.ifc.name });
        } else if (current.startsWith("s:") && first.get(current)?.nextHop === "") {
          const seg = transit[Number(current.split(":").pop())];
          const hop = seg.members.find((item) => `r:${item.dev.id}` === edge.to)!;
          first.set(edge.to, { nextHop: hop.ifc.ip, iface: first.get(current)!.iface });
        } else {
          first.set(edge.to, first.get(current)!);
        }
      }
    }

    const myAreas = new Set(ifs.filter((item) => item.dev === self).map((item) => item.area));
    const connected = new Set(l3Ifaces(t, self).map((ifc) => `${networkOf(ifc.ip, ifc.mask)}/${maskToPrefix(ifc.mask)}`));
    const best = new Map<string, NonNullable<Device["ospfRoutes"]>[number]>();

    for (const item of ifs) {
      if (item.dev === self) continue;
      const node = `r:${item.dev.id}`;
      const reach = dist.get(node);
      const hop = first.get(node);
      if (reach === undefined || !hop?.nextHop) continue;
      const loop = item.iface.kind === "loopback";
      const prefix = loop ? 32 : maskToPrefix(item.ifc.mask) ?? 32;
      const network = loop ? item.ifc.ip : networkOf(item.ifc.ip, item.ifc.mask);
      const key = `${network}/${prefix}`;
      if (connected.has(key)) continue;
      const metric = reach + item.cost;
      const existing = best.get(key);
      if (existing && existing.metric <= metric) continue;
      best.set(key, { code: myAreas.has(item.area) ? "O" : "O IA", network, prefix, nextHop: hop.nextHop, iface: hop.iface, metric });
    }

    for (const other of routers) {
      if (other === self) continue;
      const originates = other.ios!.cfg.ospf.some((process: OspfProcess) => process.defaultOriginate) &&
        other.ios!.cfg.routes.some((route) => route.network === "0.0.0.0" && route.mask === "0.0.0.0");
      const hop = first.get(`r:${other.id}`);
      if (!originates || !hop?.nextHop) continue;
      const existing = best.get("0.0.0.0/0");
      const reach = dist.get(`r:${other.id}`)!;
      if (existing && (existing as { reach?: number }).reach! <= reach) continue;
      best.set("0.0.0.0/0", { code: "O*E2", network: "0.0.0.0", prefix: 0, nextHop: hop.nextHop, iface: hop.iface, metric: 1, ...({ reach } as object) });
    }

    self.ospfRoutes = [...best.values()].map(({ code, network, prefix, nextHop, iface, metric }) => ({ code, network, prefix, nextHop, iface, metric }));
  }

  for (const dev of Object.values(t.devices)) if (dev.ios && !routers.includes(dev)) dev.ospfRoutes = [];
  return ifs;
}

export function showOspfNeighbor(dev: Device) {
  const out = ["", "Neighbor ID     Pri   State           Dead Time   Address         Interface"];
  for (const nbr of dev.ospfNbrs ?? []) {
    const dead = `00:00:${String(31 + (ipToInt(nbr.routerId) % 9)).padStart(2, "0")}`;
    out.push(`${nbr.routerId.padEnd(16)}${String(nbr.priority).padStart(3)}   ${nbr.state.padEnd(16)}${dead.padEnd(12)}${nbr.address.padEnd(16)}${nbr.iface}`);
  }
  return out;
}

export function showOspfInterfaceBrief(t: Topology, dev: Device) {
  const out = ["Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C"];
  for (const item of ospfInterfaces(t).filter((entry) => entry.dev === dev)) {
    const nbrs = (dev.ospfNbrs ?? []).filter((nbr) => nbr.iface === item.ifc.name);
    const full = nbrs.filter((nbr) => nbr.state.startsWith("FULL")).length;
    const state = item.iface.kind === "loopback" ? "LOOP" : item.iface.ospfNetwork === "point-to-point" ? "P2P" : !nbrs.length ? (item.passive ? "DR" : "DR") : dev.proto?.[`ospfrole:${item.ifc.name}`] ?? "DR";
    const label = state === "DROTHER" ? "DROTH" : state;
    out.push(
      `${short(item.ifc.name).padEnd(13)}${String(item.pid).padEnd(6)}${item.area.padEnd(16)}${`${item.ifc.ip}/${maskToPrefix(item.ifc.mask)}`.padEnd(19)}${String(item.cost).padEnd(6)}${label.padEnd(6)}${full}/${nbrs.length}`
    );
  }
  return out;
}

export function showIpOspf(t: Topology, dev: Device) {
  const out: string[] = [];
  const ifs = ospfInterfaces(t).filter((entry) => entry.dev === dev);
  for (const process of dev.ios!.cfg.ospf) {
    const mine = ifs.filter((item) => item.pid === process.pid);
    const areas = [...new Set(mine.map((item) => item.area))];
    out.push(
      ` Routing Process "ospf ${process.pid}" with ID ${ospfRouterId(t, dev, process.pid)}`,
      " Start time: 00:00:12.345, Time elapsed: 00:12:34.567",
      " Supports only single TOS(TOS0) routes",
      " Supports opaque LSA",
      ...(areas.length > 1 ? [" It is an area border router"] : []),
      " Router is not originating router-LSAs with maximum metric",
      " Initial SPF schedule delay 5000 msecs",
      " Minimum hold time between two consecutive SPFs 10000 msecs",
      " Maximum wait time between two consecutive SPFs 10000 msecs",
      " Reference bandwidth unit is 100 mbps",
      ` Number of areas in this router is ${areas.length}. ${areas.length} normal 0 stub 0 nssa`,
      ...areas.flatMap((area) => [
        `    Area ${area === "0" ? "BACKBONE(0)" : area}`,
        `        Number of interfaces in this area is ${mine.filter((item) => item.area === area).length}`,
        "        Area has no authentication",
      ]),
      ""
    );
  }
  return out;
}

/** show ip ospf interface [name]: network type, state and the DR/BDR on each OSPF interface. */
export function showOspfInterface(t: Topology, dev: Device, only?: string) {
  const out: string[] = [];
  const ifs = ospfInterfaces(t).filter((entry) => entry.dev === dev && (!only || entry.ifc.name === only));
  const rid = (name: string) => ifs.find((item) => item.ifc.name === name)?.rid ?? "0.0.0.0";
  for (const item of ifs) {
    const loop = item.iface.kind === "loopback";
    const p2p = item.iface.ospfNetwork === "point-to-point";
    const nbrs = (dev.ospfNbrs ?? []).filter((nbr) => nbr.iface === item.ifc.name);
    const role = dev.proto?.[`ospfrole:${item.ifc.name}`] ?? (nbrs.length ? "DROTHER" : "DR");
    const dr = role === "DR" ? { id: rid(item.ifc.name), ip: item.ifc.ip } : (() => {
      const nbr = nbrs.find((entry) => entry.state.endsWith("/DR"));
      return nbr ? { id: nbr.routerId, ip: nbr.address } : null;
    })();
    const bdr = role === "BDR" ? { id: rid(item.ifc.name), ip: item.ifc.ip } : (() => {
      const nbr = nbrs.find((entry) => entry.state.endsWith("/BDR"));
      return nbr ? { id: nbr.routerId, ip: nbr.address } : null;
    })();
    out.push(
      `${item.ifc.name} is up, line protocol is up`,
      `  Internet Address ${item.ifc.ip}/${maskToPrefix(item.ifc.mask)}, Area ${item.area}, Attached via Network Statement`,
      `  Process ID ${item.pid}, Router ID ${item.rid}, Network Type ${loop ? "LOOPBACK" : p2p ? "POINT_TO_POINT" : "BROADCAST"}, Cost: ${item.cost}`
    );
    if (loop) {
      out.push("  Loopback interface is treated as a stub Host", "");
      continue;
    }
    if (p2p) out.push(`  Transmit Delay is 1 sec, State POINT_TO_POINT`);
    else {
      out.push(`  Transmit Delay is 1 sec, State ${role}, Priority ${item.priority}`);
      if (dr) out.push(`  Designated Router (ID) ${dr.id}, Interface address ${dr.ip}`);
      else out.push("  No designated router on this network");
      if (bdr) out.push(`  Backup Designated router (ID) ${bdr.id}, Interface address ${bdr.ip}`);
      else out.push("  No backup designated router on this network");
    }
    out.push(
      "  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5",
      ...(item.passive ? ["  No Hellos (Passive interface)"] : ["    Hello due in 00:00:04"]),
      `  Neighbor Count is ${nbrs.length}, Adjacent neighbor count is ${nbrs.filter((nbr) => nbr.state.startsWith("FULL")).length}`,
      ""
    );
  }
  return out;
}

/* ---------- entry point ---------- */

export function recomputeL3(t: Topology, log = true) {
  logPortChannels(t, log);
  recomputeHsrp(t, log);
  recomputeOspf(t, log);
}
