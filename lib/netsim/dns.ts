import type { Device, Topology } from "./types";
import { connect } from "./net";
import { isIp } from "./util";

/** A name looked up through the PC's DNS server (UDP 53, so ACLs and routing apply). */
export type Resolved = { ok: true; ip: string; name?: string } | { ok: false; reason: "noserver" | "timeout" | "notfound" };

/** The A records a DNS server answers with: a router with ip dns server and ip host entries. */
export function dnsRecords(dev: Device): Record<string, string> {
  if (dev.ios?.cfg.dnsServer) return dev.ios.cfg.hosts ?? {};
  return {};
}

export function lookupName(server: Device, name: string) {
  const records = dnsRecords(server);
  const wanted = name.toLowerCase().replace(/\.$/, "");
  const domain = server.ios?.cfg.domainName?.toLowerCase();
  if (records[wanted]) return records[wanted];
  // A host name answers for its fully qualified name in the server's domain too.
  if (domain && wanted.endsWith(`.${domain}`) && records[wanted.slice(0, -domain.length - 1)]) return records[wanted.slice(0, -domain.length - 1)];
  return undefined;
}

/** Resolve host for a PC: an IP address is used as it is; a name goes to the PC's DNS server. */
export function resolve(t: Topology, pc: Device, host: string): Resolved {
  if (isIp(host)) return { ok: true, ip: host };
  const server = pc.pc?.dns;
  if (!server || !isIp(server)) return { ok: false, reason: "noserver" };
  const answer = connect(t, pc, server, "udp", 53);
  if (!answer.ok || !answer.target) return { ok: false, reason: "timeout" };
  const ip = lookupName(answer.target.dev, host);
  return ip ? { ok: true, ip, name: host } : { ok: false, reason: "notfound" };
}
