import type { Device, IosConfig, Topology } from "./types";
import { ownerOf, ping } from "./net";

/*
 * Network management services for the CCNA "IP Services" topics: NTP client
 * and server, syslog, and SNMP. The simulator has no real clock or UDP, so
 * these work from configuration and reachability: an NTP client is
 * synchronized when it can reach a server that is itself synchronized.
 */

export interface ServicesConfig {
  ntpServers: string[];
  /** "ntp master N": this device is an authoritative time source at stratum N. */
  ntpMaster?: number;
  loggingHosts: string[];
  /** "logging trap": the most severe level number (0-7) sent to syslog servers. Default 6. */
  loggingTrap?: number;
  /** "logging buffered" is on by default; false after "no logging buffered". */
  loggingBuffered?: boolean;
  timestampsLog?: boolean;
  timestampsDebug?: boolean;
  snmpCommunities: { name: string; access: "ro" | "rw"; acl?: string }[];
  snmpLocation?: string;
  snmpContact?: string;
  snmpHosts: { address: string; community: string; version: "1" | "2c" }[];
}

export function services(cfg: IosConfig): ServicesConfig {
  cfg.services ??= { ntpServers: [], loggingHosts: [], snmpCommunities: [], snmpHosts: [] };
  return cfg.services;
}

export const SEVERITIES = ["emergencies", "alerts", "critical", "errors", "warnings", "notifications", "informational", "debugging"] as const;

/* ---------- NTP ---------- */

export interface NtpState {
  synced: boolean;
  stratum: number;
  /** "127.127.1.1" for the local master clock, or the server's address. */
  reference?: string;
}

export function ntpState(t: Topology, dev: Device, depth = 0): NtpState {
  const svc = dev.ios?.cfg.services;
  if (!svc || depth > 8) return { synced: false, stratum: 16 };
  let best: NtpState | null = null;
  for (const address of svc.ntpServers) {
    const owner = ownerOf(t, address);
    if (!owner || owner.dev === dev || !owner.dev.ios || !ping(t, dev, address).ok) continue;
    const upstream = ntpState(t, owner.dev, depth + 1);
    if (!upstream.synced || upstream.stratum >= 15) continue;
    if (!best || upstream.stratum + 1 < best.stratum) best = { synced: true, stratum: upstream.stratum + 1, reference: address };
  }
  if (best) return best;
  if (svc.ntpMaster !== undefined) return { synced: true, stratum: svc.ntpMaster, reference: "127.127.1.1" };
  return { synced: false, stratum: 16 };
}

export function showNtpStatus(t: Topology, dev: Device) {
  const state = ntpState(t, dev);
  if (!state.synced) {
    return [
      "Clock is unsynchronized, stratum 16, no reference clock",
      "nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24",
      "reference time is 00000000.00000000 (00:00:00.000 UTC Mon Jan 1 1900)",
      "clock offset is 0.0000 msec, root delay is 0.00 msec",
      "root dispersion is 0.00 msec, peer dispersion is 0.00 msec",
      "",
    ];
  }
  return [
    `Clock is synchronized, stratum ${state.stratum}, reference is ${state.reference}`,
    "nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**24",
    "reference time is E8F2A1C3.4A3D70A3 (10:31:47.290 UTC Sun Dec 6 2026)",
    `clock offset is 0.0000 msec, root delay is ${state.reference === "127.127.1.1" ? "0.00" : "1.00"} msec`,
    "root dispersion is 0.02 msec, peer dispersion is 0.02 msec",
    "",
  ];
}

export function showNtpAssociations(t: Topology, dev: Device) {
  const svc = dev.ios!.cfg.services;
  const state = ntpState(t, dev);
  const out = ["", "  address         ref clock       st   when   poll reach  delay  offset   disp"];
  if (svc?.ntpMaster !== undefined) {
    const sys = state.reference === "127.127.1.1" ? "*" : " ";
    out.push(`${sys}~127.127.1.1      .LOCL.          ${String(svc.ntpMaster - 1).padStart(2)}     12     16   377  0.000   0.000  0.240`);
  }
  for (const address of svc?.ntpServers ?? []) {
    const owner = ownerOf(t, address);
    const reachable = !!owner?.dev.ios && ping(t, dev, address).ok;
    const upstream = reachable ? ntpState(t, owner!.dev) : { synced: false, stratum: 16, reference: undefined };
    const ref = upstream.synced ? (upstream.reference === "127.127.1.1" ? "127.127.1.1" : upstream.reference!) : ".INIT.";
    const mark = state.reference === address ? "*" : reachable && upstream.synced ? "+" : " ";
    out.push(
      `${mark}~${address.padEnd(16)}${ref.padEnd(16)}${String(upstream.synced ? upstream.stratum : 16).padStart(2)}     ${reachable ? "34" : " -"}     64   ${reachable ? "377" : "  0"}  ${reachable ? "1.000" : "0.000"}   0.000  ${reachable ? "0.450" : "15937."}`
    );
  }
  out.push(" * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured", "");
  return out;
}

/* ---------- syslog ---------- */

/** Severity number of a log message such as "%LINK-3-UPDOWN: ...". */
export function severityOf(line: string) {
  const match = line.match(/^%[A-Z0-9_]+-(\d)-/);
  return match ? Number(match[1]) : null;
}

export function showLogging(dev: Device, synced = false) {
  const svc = services(dev.ios!.cfg);
  const trap = svc.loggingTrap ?? 6;
  const messages = (dev.screen ?? []).filter((line) => severityOf(line) !== null);
  const sent = messages.filter((line) => severityOf(line)! <= trap).length;
  // Timestamps are illustrative but always in order; the leading * means the clock is not NTP-synchronized.
  const stamp = (line: string, i: number) => {
    if (!svc.timestampsLog) return line;
    const ms = 5000 + i * 3217 + ((line.length * 37) % 900);
    const sec = Math.floor(ms / 1000);
    const time = `10:${String(31 + Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
    return `${synced ? "" : "*"}Dec  6 ${time}: ${line}`;
  };
  return [
    "Syslog logging: enabled (0 messages dropped, 0 messages rate-limited,",
    "                0 flushes, 0 overruns, xml disabled, filtering disabled)",
    "",
    "No Active Message Discriminator.",
    "",
    "    Console logging: level debugging, " + messages.length + " messages logged, xml disabled,",
    "                     filtering disabled",
    "    Monitor logging: level debugging, 0 messages logged, xml disabled,",
    "                     filtering disabled",
    `    Buffer logging:  ${svc.loggingBuffered === false ? "disabled" : `level debugging, ${messages.length} messages logged`}, xml disabled,`,
    "                    filtering disabled",
    "",
    `    Logging Exception size (4096 bytes)`,
    `    Count and timestamp logging messages: disabled`,
    `    Persistent logging: disabled`,
    "",
    "No active filter modules.",
    "",
    `    Trap logging: level ${SEVERITIES[trap]}, ${sent} message lines logged`,
    ...svc.loggingHosts.flatMap((host) => [
      `        Logging to ${host}  (udp port 514, audit disabled,`,
      "              link up),",
      `              ${sent} message lines logged,`,
      "              0 message lines rate-limited,",
      "              0 message lines dropped-by-MD,",
      "              xml disabled, sequence number disabled",
      "              filtering disabled",
    ]),
    "",
    `Log Buffer (8192 bytes):`,
    "",
    ...(svc.loggingBuffered === false ? [] : messages.slice(-30).map((line, i) => stamp(line, i))),
    "",
  ];
}

/* ---------- SNMP ---------- */

export function showSnmpCommunity(dev: Device) {
  const svc = services(dev.ios!.cfg);
  const out: string[] = [];
  for (const item of svc.snmpCommunities) {
    out.push(
      "",
      `Community name: ${item.name}`,
      "Community Index: " + item.name,
      `Community SecurityName: ${item.name}`,
      `storage-type: nonvolatile        active   access: ${item.access === "rw" ? "read-write" : "read-only"}${item.acl ? `  access-list: ${item.acl}` : ""}`
    );
  }
  out.push("");
  return out;
}

export function showSnmp(dev: Device) {
  const svc = services(dev.ios!.cfg);
  if (!svc.snmpCommunities.length) return ["%SNMP agent not enabled"];
  return [
    `Chassis: ${dev.ios!.serial}`,
    ...(svc.snmpContact ? [`Contact: ${svc.snmpContact}`] : []),
    ...(svc.snmpLocation ? [`Location: ${svc.snmpLocation}`] : []),
    "0 SNMP packets input",
    "    0 Bad SNMP version errors",
    "    0 Unknown community name",
    "0 SNMP packets output",
    "",
    ...(svc.snmpHosts.length
      ? ["SNMP logging: enabled", ...svc.snmpHosts.map((host) => `    Logging to ${host.address}.162, 0/10, 0 sent, 0 dropped.`)]
      : ["SNMP logging: disabled"]),
    "",
  ];
}

/* ---------- running-config ---------- */

export function servicesConfigLines(cfg: IosConfig) {
  const svc = cfg.services;
  if (!svc) return [];
  const out: string[] = [];
  if (svc.loggingTrap !== undefined) out.push(`logging trap ${SEVERITIES[svc.loggingTrap]}`);
  for (const host of svc.loggingHosts) out.push(`logging host ${host}`);
  for (const item of svc.snmpCommunities) out.push(`snmp-server community ${item.name} ${item.access.toUpperCase()}${item.acl ? ` ${item.acl}` : ""}`);
  if (svc.snmpLocation) out.push(`snmp-server location ${svc.snmpLocation}`);
  if (svc.snmpContact) out.push(`snmp-server contact ${svc.snmpContact}`);
  for (const host of svc.snmpHosts) out.push(`snmp-server host ${host.address} version ${host.version} ${host.community}`);
  if (out.length) out.push("!");
  if (svc.ntpMaster !== undefined) out.push(svc.ntpMaster === 8 ? "ntp master" : `ntp master ${svc.ntpMaster}`);
  for (const server of svc.ntpServers) out.push(`ntp server ${server}`);
  return out;
}
