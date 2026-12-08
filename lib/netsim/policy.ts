import type { IosConfig, PrefixList, PrefixListEntry, RouteMap, RouteMapEntry } from "./types";
import { aclPermits, findAcl, type Packet } from "./acl";
import { ipToInt } from "./util";

/* ---------- prefix lists ---------- */

const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);

export function findPrefixList(cfg: IosConfig, name: string) {
  return cfg.prefixLists?.find((list) => list.name === name);
}

/** "10.1.0.0/16 le 24" style text for one entry. */
export function prefixEntryText(entry: PrefixListEntry) {
  return `${entry.network}/${entry.len}${entry.ge !== undefined ? ` ge ${entry.ge}` : ""}${entry.le !== undefined ? ` le ${entry.le}` : ""}`;
}

function entryMatches(entry: PrefixListEntry, network: string, len: number) {
  if (((ipToInt(network) & maskOf(entry.len)) >>> 0) !== ((ipToInt(entry.network) & maskOf(entry.len)) >>> 0)) return false;
  if (len < entry.len) return false;
  if (entry.ge === undefined && entry.le === undefined) return len === entry.len;
  const low = entry.ge ?? entry.len;
  const high = entry.le ?? 32;
  return len >= low && len <= high;
}

/**
 * Whether a prefix list permits a route. A missing list permits everything
 * (as IOS does when a filter names a list that doesn't exist); an existing
 * list ends with an implicit deny.
 */
export function prefixPermits(cfg: IosConfig, name: string | undefined, network: string, len: number) {
  if (!name) return true;
  const list = findPrefixList(cfg, name);
  if (!list) return true;
  for (const entry of [...list.entries].sort((a, b) => a.seq - b.seq)) {
    if (entryMatches(entry, network, len)) return entry.action === "permit";
  }
  return false;
}

export function prefixListConfig(cfg: IosConfig) {
  const out: string[] = [];
  for (const list of cfg.prefixLists ?? []) {
    for (const entry of [...list.entries].sort((a, b) => a.seq - b.seq)) out.push(`ip prefix-list ${list.name} seq ${entry.seq} ${entry.action} ${prefixEntryText(entry)}`);
  }
  return out.length ? [...out, "!"] : [];
}

export function showPrefixLists(cfg: IosConfig, only?: string) {
  const lists = (cfg.prefixLists ?? []).filter((list) => !only || list.name === only);
  const out: string[] = [];
  for (const list of lists) {
    out.push(`ip prefix-list ${list.name}: ${list.entries.length} entries`);
    for (const entry of [...list.entries].sort((a, b) => a.seq - b.seq)) out.push(`   seq ${entry.seq} ${entry.action} ${prefixEntryText(entry)}`);
  }
  return out;
}

/** Add an entry to a prefix list, creating the list; returns an error line or null. */
export function addPrefixEntry(cfg: IosConfig, name: string, entry: Omit<PrefixListEntry, "seq"> & { seq?: number }): string | null {
  const len = entry.len;
  if ((ipToInt(entry.network) & ~maskOf(len)) >>> 0) {
    return `% Invalid prefix range for ${entry.network}/${len}, make sure the len < ge-value <= le-value`;
  }
  if ((entry.ge !== undefined && entry.ge <= len) || (entry.le !== undefined && entry.le < (entry.ge ?? len)) || (entry.le !== undefined && entry.le < len)) {
    return `% Invalid prefix range for ${entry.network}/${len}, make sure the len < ge-value <= le-value`;
  }
  cfg.prefixLists ??= [];
  let list = findPrefixList(cfg, name);
  if (!list) {
    list = { name, entries: [] };
    cfg.prefixLists.push(list);
  }
  const seq = entry.seq ?? (list.entries.reduce((max, item) => Math.max(max, item.seq), 0) + 5);
  list.entries = list.entries.filter((item) => item.seq !== seq);
  list.entries.push({ seq, action: entry.action, network: entry.network, len, ge: entry.ge, le: entry.le });
  return null;
}

export function removePrefixList(cfg: IosConfig, name: string, seq?: number) {
  const list = findPrefixList(cfg, name);
  if (!list) return;
  if (seq === undefined) cfg.prefixLists = cfg.prefixLists!.filter((item) => item !== list);
  else list.entries = list.entries.filter((item) => item.seq !== seq);
}

/* ---------- route maps ---------- */

export function findRouteMap(cfg: IosConfig, name: string) {
  return cfg.routeMaps?.find((map) => map.name === name);
}

/** The route-map entry being edited ("route-map NAME permit 10"), created if needed. */
export function routeMapEntry(cfg: IosConfig, name: string, seq: number, action: "permit" | "deny") {
  cfg.routeMaps ??= [];
  let map = findRouteMap(cfg, name);
  if (!map) {
    map = { name, entries: [] };
    cfg.routeMaps.push(map);
  }
  let entry = map.entries.find((item) => item.seq === seq);
  if (!entry) {
    entry = { seq, action };
    map.entries.push(entry);
    map.entries.sort((a, b) => a.seq - b.seq);
  }
  entry.action = action;
  return entry;
}

/** The first route-map entry whose match clauses all succeed (no match clause matches everything). */
function firstMatch(map: RouteMap, test: (entry: RouteMapEntry) => boolean) {
  return [...map.entries].sort((a, b) => a.seq - b.seq).find(test);
}

/**
 * Apply a route map to a route: null when denied (an explicit deny, or no
 * entry matched), otherwise the matching entry whose set clauses apply. A
 * missing route map denies everything, as on IOS.
 */
export function routeMapForRoute(cfg: IosConfig, name: string, network: string, len: number): RouteMapEntry | null {
  const map = findRouteMap(cfg, name);
  if (!map) return null;
  const entry = firstMatch(map, (item) => {
    if (item.matchPrefix?.length && !item.matchPrefix.some((list) => findPrefixList(cfg, list) && prefixPermits(cfg, list, network, len))) return false;
    if (item.matchAcl?.length && !item.matchAcl.some((acl) => findAcl(cfg, acl) && aclPermits(cfg, acl, { src: network, dst: network, proto: "icmp" }, false))) return false;
    return true;
  });
  return entry && entry.action === "permit" ? entry : null;
}

/** Policy routing: the route-map entry that matches a packet, if it permits (deny = route normally). */
export function routeMapForPacket(cfg: IosConfig, name: string, packet: Packet): RouteMapEntry | null {
  const map = findRouteMap(cfg, name);
  if (!map) return null;
  const entry = firstMatch(map, (item) => {
    if (item.matchAcl?.length && !item.matchAcl.some((acl) => findAcl(cfg, acl) && aclPermits(cfg, acl, packet, false))) return false;
    return true;
  });
  return entry && entry.action === "permit" ? entry : null;
}

export function routeMapConfig(cfg: IosConfig) {
  const out: string[] = [];
  for (const map of cfg.routeMaps ?? []) {
    for (const entry of map.entries) {
      out.push(`route-map ${map.name} ${entry.action} ${entry.seq}`);
      if (entry.description) out.push(` description ${entry.description}`);
      if (entry.matchAcl?.length) out.push(` match ip address ${entry.matchAcl.join(" ")}`);
      if (entry.matchPrefix?.length) out.push(` match ip address prefix-list ${entry.matchPrefix.join(" ")}`);
      if (entry.setMed !== undefined) out.push(` set metric ${entry.setMed}`);
      if (entry.setLocalPref !== undefined) out.push(` set local-preference ${entry.setLocalPref}`);
      if (entry.setWeight !== undefined) out.push(` set weight ${entry.setWeight}`);
      if (entry.setPrepend?.length) out.push(` set as-path prepend ${entry.setPrepend.join(" ")}`);
      if (entry.setNextHop?.length) out.push(` set ip next-hop ${entry.setNextHop.join(" ")}`);
      out.push("!");
    }
  }
  return out;
}

export function showRouteMaps(cfg: IosConfig, hits: Record<string, number> | undefined, only?: string) {
  const out: string[] = [];
  for (const map of (cfg.routeMaps ?? []).filter((item) => !only || item.name === only)) {
    for (const entry of map.entries) {
      out.push(`route-map ${map.name}, ${entry.action}, sequence ${entry.seq}`, "  Match clauses:");
      if (entry.matchAcl?.length) out.push(`    ip address (access-lists): ${entry.matchAcl.join(" ")} `);
      if (entry.matchPrefix?.length) out.push(`    ip address prefix-lists: ${entry.matchPrefix.join(" ")} `);
      out.push("  Set clauses:");
      if (entry.setMed !== undefined) out.push(`    metric ${entry.setMed}`);
      if (entry.setLocalPref !== undefined) out.push(`    local-preference ${entry.setLocalPref}`);
      if (entry.setWeight !== undefined) out.push(`    weight ${entry.setWeight}`);
      if (entry.setPrepend?.length) out.push(`    as-path prepend ${entry.setPrepend.join(" ")}`);
      if (entry.setNextHop?.length) out.push(`    ip next-hop ${entry.setNextHop.join(" ")}`);
      const count = hits?.[`${map.name} ${entry.seq}`] ?? 0;
      out.push(`  Policy routing matches: ${count} packets, ${count * 60} bytes`);
    }
  }
  return out;
}
