import type { Device, Topology } from "./types";
import { peerOf, portVlan, shortName } from "./net";

/*
 * show commands for DHCP snooping and dynamic ARP inspection. The behaviour
 * itself lives in net.ts: offers from untrusted ports are dropped when a
 * lease is handed out, and ARP from unbound hosts is dropped when a packet
 * is forwarded.
 */

const vlanText = (list: number[]) => (list.length ? list.join(",") : "none");

export function showSnooping(t: Topology, dev: Device) {
  const cfg = dev.ios!.cfg.snooping;
  const enabled = !!cfg?.enabled;
  const ports = dev.ios!.cfg.ifaces.filter((ifc) => ifc.switchport && (ifc.switchport.snoopTrust || ifc.switchport.snoopRate));
  return [
    `Switch DHCP snooping is ${enabled ? "enabled" : "disabled"}`,
    "Switch DHCP gleaning is disabled",
    `DHCP snooping is configured on following VLANs:`,
    vlanText(cfg?.vlans ?? []),
    `DHCP snooping is operational on following VLANs:`,
    enabled ? vlanText(cfg?.vlans ?? []) : "none",
    "DHCP snooping is configured on the following L3 Interfaces:",
    "",
    `Insertion of option 82 is ${cfg?.option82 === false ? "disabled" : "enabled"}`,
    "   circuit-id default format: vlan-mod-port",
    "   remote-id: " + (dev.ios!.cfg.ifaces.find((ifc) => ifc.name === "Vlan1")?.mac ?? "0000.0000.0000") + " (MAC)",
    "Option 82 on untrusted port is not allowed",
    "Verification of hwaddr field is enabled",
    "Verification of giaddr field is enabled",
    "DHCP snooping trust/rate is configured on the following Interfaces:",
    "",
    "Interface                  Trusted    Allow option    Rate limit (pps)",
    "-----------------------    -------    ------------    ----------------   ",
    ...ports.map(
      (ifc) =>
        `${ifc.name.padEnd(27)}${(ifc.switchport!.snoopTrust ? "yes" : "no").padEnd(11)}${(ifc.switchport!.snoopTrust ? "yes" : "no").padEnd(16)}${ifc.switchport!.snoopRate ?? "unlimited"}`
    ),
    "",
  ];
}

/** Bindings: PCs on this switch's untrusted access ports that got their address from DHCP. */
export function snoopingBindings(t: Topology, dev: Device) {
  const cfg = dev.ios!.cfg.snooping;
  if (!cfg?.enabled) return [];
  const out: { mac: string; ip: string; vlan: number; port: string }[] = [];
  for (const ifc of dev.ios!.cfg.ifaces) {
    if (!ifc.switchport || ifc.switchport.snoopTrust) continue;
    const vlan = portVlan(ifc);
    if (vlan === null || !cfg.vlans.includes(vlan)) continue;
    const end = peerOf(t, dev.id, ifc.name);
    const pc = end ? t.devices[end.device]?.pc : undefined;
    if (pc?.dhcp && pc.ip && !pc.ip.startsWith("169.254.")) out.push({ mac: pc.mac, ip: pc.ip, vlan, port: ifc.name });
  }
  return out;
}

export function showSnoopingBinding(t: Topology, dev: Device) {
  const rows = snoopingBindings(t, dev);
  const colon = (mac: string) => mac.replace(/\./g, "").toUpperCase().match(/.{2}/g)!.join(":");
  return [
    "MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface",
    "------------------  ---------------  ----------  -------------  ----  --------------------",
    ...rows.map((row) => `${colon(row.mac).padEnd(20)}${row.ip.padEnd(17)}86400       dhcp-snooping  ${String(row.vlan).padEnd(6)}${row.port}`),
    `Total number of bindings: ${rows.length}`,
    "",
  ];
}

export function showArpInspection(dev: Device) {
  const cfg = dev.ios!.cfg.snooping;
  const vlans = cfg?.dai ?? [];
  return [
    "",
    "Source Mac Validation      : Disabled",
    "Destination Mac Validation : Disabled",
    "IP Address Validation      : Disabled",
    "",
    " Vlan     Configuration    Operation   ACL Match          Static ACL",
    " ----     -------------    ---------   ---------          ----------",
    ...vlans.map((vlan) => ` ${String(vlan).padEnd(9)}Enabled          Active`),
    "",
  ];
}

export function showArpInspectionInterfaces(dev: Device) {
  const cfg = dev.ios!.cfg.snooping;
  return [
    "",
    " Interface        Trust State     Rate (pps)    Burst Interval",
    " ---------------  -----------     ----------    --------------",
    ...dev.ios!.cfg.ifaces
      .filter((ifc) => ifc.kind === "ethernet" && ifc.switchport)
      .map((ifc) => {
        const trusted = ifc.switchport!.daiTrust;
        const active = cfg?.dai.length;
        return ` ${shortName(ifc.name).padEnd(17)}${(trusted ? "Trusted" : "Untrusted").padEnd(16)}${(trusted ? "None" : active ? "15" : "15").padStart(10)}    ${trusted ? "N/A" : "1"}`;
      }),
    "",
  ];
}
