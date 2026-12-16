import type { BgpNeighbor, BgpPath, BgpPeerState, Device, IosConfig, Topology } from "./types";
import { l2Reach, l3Ifaces, lookup, routingTable, type L3If } from "./net";
import { routesPackets } from "./catalog";
import { classfulPrefix, ipToInt, maskToPrefix, networkOf, prefixToMask, sameSubnet } from "./util";
import { prefixPermits, routeMapForRoute } from "./policy";

/*
 * BGP between directly connected neighbours. A session comes up when both
 * routers name each other's interface address with the right remote AS. Paths
 * are exchanged until nothing changes, and each router picks a best path with
 * the usual order: weight, local preference, locally originated, AS path
 * length, origin, MED (same neighbouring AS only), eBGP over iBGP, lowest
 * router ID, lowest neighbour address.
 */

const running = (dev: Device) => !!dev.ios?.cfg.bgp && routesPackets(dev);

export function bgpRouterId(t: Topology, dev: Device) {
  const configured = dev.ios!.cfg.bgp?.routerId;
  if (configured) return configured;
  const ifaces = l3Ifaces(t, dev).filter((ifc) => !ifc.virtual);
  const loopbacks = ifaces.filter((ifc) => ifc.name.startsWith("Loopback"));
  const pool = loopbacks.length ? loopbacks : ifaces;
  if (!pool.length) return "0.0.0.0";
  return pool.map((ifc) => ifc.ip).sort((a, b) => ipToInt(b) - ipToInt(a))[0];
}

interface Session {
  dev: Device;
  nbr: BgpNeighbor;
  local: L3If;
  peer: Device;
  peerNbr: BgpNeighbor;
  ebgp: boolean;
}

function track(dev: Device, key: string, value: string | undefined, lines: string[], log: boolean) {
  dev.proto ??= {};
  const previous = dev.proto[key];
  if (previous === value) return;
  if (value === undefined) delete dev.proto[key];
  else dev.proto[key] = value;
  if (log && lines.length && dev.screen) dev.screen.push(...lines);
}

const asHex = (asn: number) => asn.toString(16).toUpperCase().padStart(4, "0");

function sessions(t: Topology, log: boolean) {
  const up: Session[] = [];
  const states = new Map<Device, BgpPeerState[]>();
  for (const dev of Object.values(t.devices)) {
    if (!running(dev)) continue;
    const bgp = dev.ios!.cfg.bgp!;
    const list: BgpPeerState[] = [];
    for (const nbr of bgp.neighbors) {
      const state: BgpPeerState = { ip: nbr.ip, remoteAs: nbr.remoteAs, state: "Active", received: 0 };
      list.push(state);
      if (nbr.shutdown) {
        state.state = "Idle (Admin)";
        continue;
      }
      const local = l3Ifaces(t, dev).find((ifc) => !ifc.virtual && sameSubnet(ifc.ip, nbr.ip, ifc.mask) && ifc.ip !== nbr.ip);
      if (!local) {
        state.state = "Idle";
        continue;
      }
      state.localIp = local.ip;
      const peer = Object.values(t.devices).find((other) => other !== dev && l3Ifaces(t, other).some((ifc) => ifc.ip === nbr.ip && !ifc.virtual));
      const remote = peer ? l3Ifaces(t, peer).find((ifc) => ifc.ip === nbr.ip)! : undefined;
      if (!peer || !remote || !running(peer) || !l2Reach(t, { dev, ifc: local }, { dev: peer, ifc: remote })) continue;
      const peerBgp = peer.ios!.cfg.bgp!;
      const peerNbr = peerBgp.neighbors.find((item) => item.ip === local.ip);
      if (!peerNbr || peerNbr.shutdown) continue;
      // The OPEN message carries the sender's AS: each side checks it against its remote-as.
      const wrongHere = nbr.remoteAs !== peerBgp.asn;
      const wrongThere = peerNbr.remoteAs !== bgp.asn;
      track(
        dev,
        `bgpwrong:${nbr.ip}`,
        wrongHere ? String(peerBgp.asn) : wrongThere ? `peer:${bgp.asn}` : undefined,
        wrongHere
          ? [`%BGP-3-NOTIFICATION: sent to neighbor ${nbr.ip} passive 2/2 (peer in wrong AS) 2 bytes ${asHex(peerBgp.asn)}`]
          : wrongThere
            ? [`%BGP-3-NOTIFICATION: received from neighbor ${nbr.ip} active 2/2 (peer in wrong AS) 2 bytes ${asHex(bgp.asn)}`]
            : [],
        log
      );
      if (wrongHere || wrongThere) {
        state.state = "Idle";
        continue;
      }
      if (bgpRouterId(t, dev) === bgpRouterId(t, peer)) continue;
      state.state = "Established";
      state.rid = bgpRouterId(t, peer);
      up.push({ dev, nbr, local, peer, peerNbr, ebgp: peerBgp.asn !== bgp.asn });
    }
    states.set(dev, list);
  }
  return { up, states };
}

const key = (path: { network: string; prefix: number }) => `${path.network}/${path.prefix}`;

/** BGP best-path comparison: negative when a is better. */
function compare(a: BgpPath, b: BgpPath) {
  if (a.weight !== b.weight) return b.weight - a.weight;
  if (a.localPref !== b.localPref) return b.localPref - a.localPref;
  const localA = a.from === "0.0.0.0" ? 1 : 0;
  const localB = b.from === "0.0.0.0" ? 1 : 0;
  if (localA !== localB) return localB - localA;
  if (a.asPath.length !== b.asPath.length) return a.asPath.length - b.asPath.length;
  if (a.asPath[0] !== undefined && a.asPath[0] === b.asPath[0] && (a.med ?? 0) !== (b.med ?? 0)) return (a.med ?? 0) - (b.med ?? 0);
  if (a.ebgp !== b.ebgp) return a.ebgp ? -1 : 1;
  if (a.fromRid !== b.fromRid) return ipToInt(a.fromRid) - ipToInt(b.fromRid);
  return ipToInt(a.from) - ipToInt(b.from);
}

function nextHopReachable(t: Topology, dev: Device, nextHop: string) {
  if (nextHop === "0.0.0.0") return true;
  return !!lookup(routingTable(t, dev, { noBgp: true }), nextHop);
}

export function recomputeBgp(t: Topology, log: boolean) {
  const { up, states } = sessions(t, log);
  const devices = Object.values(t.devices).filter(running);

  // Locally originated networks: the exact prefix must already be in the routing table.
  const local = new Map<Device, BgpPath[]>();
  for (const dev of devices) {
    const bgp = dev.ios!.cfg.bgp!;
    const table = routingTable(t, dev, { noBgp: true });
    const list: BgpPath[] = [];
    for (const net of bgp.networks) {
      const prefix = maskToPrefix(net.mask) ?? 32;
      if (!table.some((entry) => entry.network === net.network && entry.prefix === prefix && entry.code !== "L")) continue;
      const entry = table.find((item) => item.network === net.network && item.prefix === prefix)!;
      list.push({ network: net.network, prefix, from: "0.0.0.0", fromRid: bgpRouterId(t, dev), nextHop: "0.0.0.0", asPath: [], med: entry.metric ?? 0, localPref: 100, weight: 32768, ebgp: false });
    }
    local.set(dev, list);
  }

  const reachable = new Map<string, boolean>();
  const usable = (dev: Device, nextHop: string) => {
    const id = `${dev.id}|${nextHop}`;
    if (!reachable.has(id)) reachable.set(id, nextHopReachable(t, dev, nextHop));
    return reachable.get(id)!;
  };
  const chooseBest = (adj: Map<Device, BgpPath[]>) => {
    const result = new Map<Device, Map<string, BgpPath>>();
    for (const dev of devices) {
      const groups = new Map<string, BgpPath[]>();
      for (const path of [...local.get(dev)!, ...(adj.get(dev) ?? [])]) {
        if (!usable(dev, path.nextHop)) continue;
        groups.set(key(path), [...(groups.get(key(path)) ?? []), path]);
      }
      const chosen = new Map<string, BgpPath>();
      for (const [prefix, paths] of groups) chosen.set(prefix, [...paths].sort(compare)[0]);
      result.set(dev, chosen);
    }
    return result;
  };

  let adjIn = new Map<Device, BgpPath[]>();
  let best = new Map<Device, Map<string, BgpPath>>();
  let signature = "";
  for (let round = 0; round < 40; round++) {
    best = chooseBest(adjIn);

    // Advertise every best path over every session.
    const next = new Map<Device, BgpPath[]>();
    for (const session of up) {
      const { dev, nbr, local: localIf, peer, peerNbr, ebgp } = session;
      const cfg = dev.ios!.cfg;
      const peerCfg = peer.ios!.cfg;
      for (const path of best.get(dev)!.values()) {
        const fromIbgp = path.from !== "0.0.0.0" && !path.ebgp;
        if (!ebgp && fromIbgp) continue; // iBGP split horizon
        if (!prefixPermits(cfg, nbr.prefixListOut, path.network, path.prefix)) continue;
        const out = nbr.routeMapOut ? routeMapForRoute(cfg, nbr.routeMapOut, path.network, path.prefix) : undefined;
        if (nbr.routeMapOut && !out) continue;
        const prepend = out?.setPrepend ?? [];
        const sent = {
          asPath: ebgp ? [cfg.bgp!.asn, ...prepend, ...path.asPath] : [...prepend, ...path.asPath],
          nextHop: ebgp || nbr.nextHopSelf || path.nextHop === "0.0.0.0" ? localIf.ip : path.nextHop,
          med: out?.setMed ?? (ebgp ? (path.from === "0.0.0.0" ? path.med : undefined) : path.med),
          localPref: ebgp ? 100 : (out?.setLocalPref ?? path.localPref),
        };

        // The receiving side: loop check, then its inbound filters and policy.
        if (ebgp && sent.asPath.includes(peerCfg.bgp!.asn)) continue;
        if (!prefixPermits(peerCfg, peerNbr.prefixListIn, path.network, path.prefix)) continue;
        const inMap = peerNbr.routeMapIn ? routeMapForRoute(peerCfg, peerNbr.routeMapIn, path.network, path.prefix) : undefined;
        if (peerNbr.routeMapIn && !inMap) continue;
        const received: BgpPath = {
          network: path.network,
          prefix: path.prefix,
          from: localIf.ip,
          fromRid: bgpRouterId(t, dev),
          nextHop: sent.nextHop,
          asPath: sent.asPath,
          med: inMap?.setMed ?? sent.med,
          localPref: inMap?.setLocalPref ?? sent.localPref,
          weight: inMap?.setWeight ?? peerNbr.weight ?? 0,
          ebgp,
        };
        next.set(peer, [...(next.get(peer) ?? []), received]);
      }
    }
    adjIn = next;
    const now = JSON.stringify([...adjIn].map(([dev, paths]) => [dev.id, paths.map((path) => [key(path), path.from, path.asPath.join(" "), path.localPref, path.weight, path.med])]));
    if (now === signature) break;
    signature = now;
  }
  best = chooseBest(adjIn);

  // What each router offers each neighbor, after its own outbound filters (before the peer's).
  const advertised = new Map<Device, Record<string, BgpPath[]>>();
  for (const session of up) {
    const { dev, nbr, ebgp } = session;
    const cfg = dev.ios!.cfg;
    const list: BgpPath[] = [];
    for (const path of best.get(dev)!.values()) {
      if (!ebgp && path.from !== "0.0.0.0" && !path.ebgp) continue;
      if (!prefixPermits(cfg, nbr.prefixListOut, path.network, path.prefix)) continue;
      if (nbr.routeMapOut && !routeMapForRoute(cfg, nbr.routeMapOut, path.network, path.prefix)) continue;
      list.push(path);
    }
    advertised.set(dev, { ...(advertised.get(dev) ?? {}), [nbr.ip]: list });
  }


  for (const dev of Object.values(t.devices)) {
    if (!running(dev)) {
      if (dev.bgp) {
        for (const peer of dev.bgp.peers) track(dev, `bgpup:${peer.ip}`, undefined, [], log);
        dev.bgp = undefined;
      }
      continue;
    }
    const peers = states.get(dev) ?? [];
    for (const peer of peers) {
      const isUp = peer.state === "Established";
      const was = dev.proto?.[`bgpup:${peer.ip}`] === "up";
      const lines = dev.ios!.cfg.bgp!.logNeighborChanges
        ? isUp && !was
          ? [`%BGP-5-ADJCHANGE: neighbor ${peer.ip} Up `]
          : !isUp && was
            ? [`%BGP-5-ADJCHANGE: neighbor ${peer.ip} Down Peer closed the session`]
            : []
        : [];
      track(dev, `bgpup:${peer.ip}`, isUp ? "up" : undefined, lines, log);
      peer.received = (adjIn.get(dev) ?? []).filter((path) => path.from === peer.ip).length;
    }
    // Forget sessions to neighbours that were removed from the configuration.
    for (const name of Object.keys(dev.proto ?? {})) {
      if (name.startsWith("bgpup:") && !peers.some((peer) => `bgpup:${peer.ip}` === name)) {
        if (log && dev.screen && dev.ios!.cfg.bgp!.logNeighborChanges) dev.screen.push(`%BGP-5-ADJCHANGE: neighbor ${name.slice(6)} Down Neighbor deleted`);
        delete dev.proto![name];
      }
    }
    const chosen = best.get(dev) ?? new Map();
    const paths = [...local.get(dev)!, ...(adjIn.get(dev) ?? [])].map((path) => ({ ...path, best: chosen.get(key(path)) === path }));
    dev.bgp = { rid: bgpRouterId(t, dev), asn: dev.ios!.cfg.bgp!.asn, peers, paths, advertised: advertised.get(dev) ?? {} };
  }
}

/** Best BGP paths for the routing table (eBGP AD 20, iBGP AD 200). */
export function bgpRibRoutes(dev: Device) {
  return (dev.bgp?.paths ?? [])
    .filter((path) => path.best && path.from !== "0.0.0.0")
    .map((path) => ({ network: path.network, prefix: path.prefix, nextHop: path.nextHop, distance: path.ebgp ? 20 : 200, metric: path.med ?? 0 }));
}

/* ---------- show commands ---------- */

const uptime = (ip: string) => `00:0${ipToInt(ip) % 6}:${String(10 + (ipToInt(ip) % 49)).padStart(2, "0")}`;

const netText = (path: { network: string; prefix: number }) => (path.prefix === classfulPrefix(path.network) ? path.network : `${path.network}/${path.prefix}`);

export function showBgpSummary(t: Topology, dev: Device) {
  const bgp = dev.bgp;
  const cfg = dev.ios!.cfg.bgp;
  if (!cfg) return ["% BGP not active"];
  if (!bgp) return [];
  const prefixes = new Set(bgp.paths.map(key)).size;
  const out = [
    `BGP router identifier ${bgp.rid}, local AS number ${bgp.asn}`,
    `BGP table version is ${prefixes + 1}, main routing table version ${prefixes + 1}`,
  ];
  if (bgp.paths.length) {
    out.push(
      `${prefixes} network entries using ${prefixes * 248} bytes of memory`,
      `${bgp.paths.length} path entries using ${bgp.paths.length * 136} bytes of memory`,
      `${prefixes} BGP path attribute entries using ${prefixes * 128} bytes of memory`,
      "0 BGP route-map cache entries using 0 bytes of memory",
      "0 BGP filter-list cache entries using 0 bytes of memory",
      `BGP using ${prefixes * 376 + bgp.paths.length * 136} total bytes of memory`,
      "BGP activity " + `${prefixes}/0 prefixes, ${bgp.paths.length}/0 paths, scan interval 60 secs`
    );
  }
  out.push("", "Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd");
  for (const peer of bgp.peers) {
    const established = peer.state === "Established";
    const msgs = established ? 8 + (ipToInt(peer.ip) % 9) : 0;
    out.push(
      `${peer.ip.padEnd(16)}4 ${String(peer.remoteAs).padStart(12)} ${String(msgs).padStart(7)} ${String(msgs > 0 ? msgs - 1 : 0).padStart(7)} ${String(established ? prefixes + 1 : 1).padStart(8)}    0    0 ${(established ? uptime(peer.ip) : "never").padEnd(9)}${established ? String(peer.received).padStart(8) : peer.state}`
    );
  }
  return out;
}

const STATUS_HEADER = [
  "Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,",
  "              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter,",
  "              x best-external, a additional-path, c RIB-compressed,",
  "              t secondary path, L long-lived-stale,",
  "Origin codes: i - IGP, e - EGP, ? - incomplete",
  "RPKI validation codes: V valid, I invalid, N Not found",
];

export function showBgp(t: Topology, dev: Device) {
  const bgp = dev.bgp;
  if (!dev.ios!.cfg.bgp) return ["% BGP not active"];
  if (!bgp || !bgp.paths.length) return [];
  const prefixes = [...new Set(bgp.paths.map(key))].sort((a, b) => ipToInt(a.split("/")[0]) - ipToInt(b.split("/")[0]) || Number(a.split("/")[1]) - Number(b.split("/")[1]));
  const out = [`BGP table version is ${prefixes.length + 1}, local router ID is ${bgp.rid}`, ...STATUS_HEADER, "", "     Network          Next Hop            Metric LocPrf Weight Path"];
  for (const prefix of prefixes) {
    const paths = bgp.paths.filter((path) => key(path) === prefix).sort((a, b) => (a.best ? -1 : b.best ? 1 : compare(a, b)));
    paths.forEach((path, index) => {
      const valid = nextHopReachable(t, dev, path.nextHop);
      const status = ` ${valid ? "*" : " "}${path.best ? ">" : " "}${path.from !== "0.0.0.0" && !path.ebgp ? "i" : " "} `;
      const network = index === 0 ? netText(path) : "";
      const metric = path.med !== undefined ? String(path.med) : "";
      const localPref = path.from === "0.0.0.0" || path.ebgp ? (path.localPref !== 100 ? String(path.localPref) : "") : String(path.localPref);
      out.push(`${status}${network.padEnd(17)}${path.nextHop.padEnd(20)}${metric.padStart(6)} ${localPref.padStart(6)} ${String(path.weight).padStart(6)} ${[...path.asPath, "i"].join(" ")}`);
    });
  }
  return out;
}

/** show ip bgp A.B.C.D: every path to one network and why the best one won. */
export function showBgpPrefix(t: Topology, dev: Device, address: string) {
  const bgp = dev.bgp;
  if (!dev.ios!.cfg.bgp) return ["% BGP not active"];
  const matches = (bgp?.paths ?? []).filter((path) => path.network === address || networkOf(address, prefixToMask(path.prefix)) === path.network);
  if (!matches.length) return ["% Network not in table"];
  const longest = Math.max(...matches.map((path) => path.prefix));
  const paths = matches.filter((path) => path.prefix === longest).sort((a, b) => compare(a, b));
  const bestIndex = paths.findIndex((path) => path.best);
  const out = [
    `BGP routing table entry for ${paths[0].network}/${paths[0].prefix}, version ${paths.length + 2}`,
    `Paths: (${paths.length} available, ${bestIndex >= 0 ? `best #${bestIndex + 1}` : "no best path"}, table default)`,
    "  Advertised to update-groups:",
    "     1",
  ];
  for (const path of paths) {
    const local = path.from === "0.0.0.0";
    out.push(
      "  Refresh Epoch 1",
      `  ${path.asPath.length ? path.asPath.join(" ") : "Local"}`,
      local ? `    0.0.0.0 from 0.0.0.0 (${bgp!.rid})` : `    ${path.nextHop} from ${path.from} (${path.fromRid})`,
      `      Origin IGP, ${path.med !== undefined ? `metric ${path.med}, ` : ""}localpref ${path.localPref}${path.weight ? `, weight ${path.weight}` : ""}, ${nextHopReachable(t, dev, path.nextHop) ? "valid, " : ""}${local ? "sourced, local" : path.ebgp ? "external" : "internal"}${path.best ? ", best" : ""}`,
      "      rx pathid: 0, tx pathid: " + (path.best ? "0x0" : "0")
    );
  }
  return out;
}

/** show ip bgp neighbors X advertised-routes | routes: a BGP table limited to what goes to / came from one peer. */
export function showBgpNeighborRoutes(t: Topology, dev: Device, ip: string, which: "advertised" | "routes") {
  const bgp = dev.bgp;
  if (!dev.ios!.cfg.bgp) return ["% BGP not active"];
  if (!dev.ios!.cfg.bgp.neighbors.some((item) => item.ip === ip)) return ["% No such neighbor or address family"];
  const list = which === "advertised" ? (bgp?.advertised?.[ip] ?? []) : (bgp?.paths ?? []).filter((path) => path.from === ip);
  const out = [`BGP table version is ${(bgp?.paths.length ?? 0) + 1}, local router ID is ${bgp?.rid ?? "0.0.0.0"}`, ...STATUS_HEADER, "", "     Network          Next Hop            Metric LocPrf Weight Path"];
  for (const path of [...list].sort((a, b) => ipToInt(a.network) - ipToInt(b.network) || a.prefix - b.prefix)) {
    // Only best paths are advertised, so every advertised route is a best one.
    const status = ` ${nextHopReachable(t, dev, path.nextHop) ? "*" : " "}${which === "advertised" || path.best ? ">" : " "}${path.from !== "0.0.0.0" && !path.ebgp ? "i" : " "} `;
    const metric = path.med !== undefined ? String(path.med) : "";
    const localPref = path.from === "0.0.0.0" || path.ebgp ? (path.localPref !== 100 ? String(path.localPref) : "") : String(path.localPref);
    out.push(`${status}${netText(path).padEnd(17)}${path.nextHop.padEnd(20)}${metric.padStart(6)} ${localPref.padStart(6)} ${String(path.weight).padStart(6)} ${[...path.asPath, "i"].join(" ")}`);
  }
  out.push("", `Total number of prefixes ${list.length} `);
  return out;
}

export function showBgpNeighbors(t: Topology, dev: Device, only?: string) {
  const cfg = dev.ios!.cfg.bgp;
  if (!cfg) return ["% BGP not active"];
  const out: string[] = [];
  for (const nbr of cfg.neighbors.filter((item) => !only || item.ip === only)) {
    const peer = dev.bgp?.peers.find((item) => item.ip === nbr.ip);
    const established = peer?.state === "Established";
    out.push(
      `BGP neighbor is ${nbr.ip},  remote AS ${nbr.remoteAs}, ${nbr.remoteAs === cfg.asn ? "internal" : "external"} link`,
      ...(nbr.description ? [` Description: ${nbr.description}`] : []),
      `  BGP version 4, remote router ID ${established ? peer!.rid : "0.0.0.0"}`,
      `  BGP state = ${peer?.state ?? "Idle"}${established ? `, up for ${uptime(nbr.ip)}` : ""}`,
      "  Last read 00:00:21, last write 00:00:19, hold time is 180, keepalive interval is 60 seconds",
      "",
      " For address family: IPv4 Unicast",
      ...(nbr.weight !== undefined ? [`  Default weight ${nbr.weight}`] : []),
      ...(nbr.nextHopSelf ? ["  NEXT_HOP is always this router for eBGP paths"] : []),
      ...(nbr.prefixListIn ? [`  Incoming update prefix filter list is ${nbr.prefixListIn}`] : []),
      ...(nbr.prefixListOut ? [`  Outgoing update prefix filter list is ${nbr.prefixListOut}`] : []),
      ...(nbr.routeMapIn ? [`  Route map for incoming advertisements is ${nbr.routeMapIn}`] : []),
      ...(nbr.routeMapOut ? [`  Route map for outgoing advertisements is ${nbr.routeMapOut}`] : []),
      `  Prefixes Current: ${established ? peer!.received : 0} received`,
      "",
      `  Connections established ${established ? 1 : 0}; dropped 0`,
      ...(peer?.localIp ? [`Local host: ${peer.localIp}, Local port: 179`, `Foreign host: ${nbr.ip}, Foreign port: ${30000 + (ipToInt(nbr.ip) % 30000)}`] : []),
      ""
    );
  }
  if (only && !out.length) return [`% No such neighbor or address family`];
  return out;
}

export function bgpConfig(cfg: IosConfig) {
  const bgp = cfg.bgp;
  if (!bgp) return [];
  const out = [`router bgp ${bgp.asn}`];
  if (bgp.routerId) out.push(` bgp router-id ${bgp.routerId}`);
  if (bgp.logNeighborChanges) out.push(" bgp log-neighbor-changes");
  for (const net of bgp.networks) {
    const prefix = maskToPrefix(net.mask) ?? 32;
    out.push(prefix === classfulPrefix(net.network) ? ` network ${net.network}` : ` network ${net.network} mask ${net.mask}`);
  }
  for (const nbr of bgp.neighbors) {
    out.push(` neighbor ${nbr.ip} remote-as ${nbr.remoteAs}`);
    if (nbr.description) out.push(` neighbor ${nbr.ip} description ${nbr.description}`);
    if (nbr.shutdown) out.push(` neighbor ${nbr.ip} shutdown`);
    if (nbr.nextHopSelf) out.push(` neighbor ${nbr.ip} next-hop-self`);
    if (nbr.weight !== undefined) out.push(` neighbor ${nbr.ip} weight ${nbr.weight}`);
    if (nbr.prefixListIn) out.push(` neighbor ${nbr.ip} prefix-list ${nbr.prefixListIn} in`);
    if (nbr.prefixListOut) out.push(` neighbor ${nbr.ip} prefix-list ${nbr.prefixListOut} out`);
    if (nbr.routeMapIn) out.push(` neighbor ${nbr.ip} route-map ${nbr.routeMapIn} in`);
    if (nbr.routeMapOut) out.push(` neighbor ${nbr.ip} route-map ${nbr.routeMapOut} out`);
  }
  out.push("!");
  return out;
}
