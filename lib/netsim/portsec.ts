import type { Device, Iface, PortSecurity } from "./types";

export function defaultSecurity(): PortSecurity {
  return { enabled: false, max: 1, violation: "shutdown", sticky: false, staticMacs: [], stickyMacs: [], dynamicMacs: [], violations: 0 };
}

const shortPort = (name: string) => name.replace(/^FastEthernet/, "Fa").replace(/^GigabitEthernet/, "Gi");

function secured(ps: PortSecurity) {
  return [...ps.staticMacs, ...ps.stickyMacs, ...ps.dynamicMacs];
}

/**
 * Decide whether a frame from `mac` may enter a secure access port.
 * Learns addresses up to the maximum, then applies the violation mode.
 */
export function admitMac(sw: Device, port: Iface, mac: string, vlan: number): boolean {
  const ps = port.switchport?.security;
  if (!ps?.enabled || port.errDisabled) return !port.errDisabled;

  ps.lastMac = `${mac}:${vlan}`;
  if (secured(ps).includes(mac)) return true;

  if (secured(ps).length < ps.max) {
    if (ps.sticky) ps.stickyMacs.push(mac);
    else ps.dynamicMacs.push(mac);
    return true;
  }

  if (ps.violation === "protect") return false;
  ps.violations++;
  const log = (lines: string[]) => sw.screen?.push(...lines);

  if (ps.violation === "restrict") {
    log([`%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${mac} on port ${port.name}.`]);
    return false;
  }

  port.errDisabled = true;
  log([
    `%PM-4-ERR_DISABLE: psecure-violation error detected on ${shortPort(port.name)}, putting ${shortPort(port.name)} in err-disable state`,
    `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${mac} on port ${port.name}.`,
    `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${port.name}, changed state to down`,
    `%LINK-3-UPDOWN: Interface ${port.name}, changed state to down`,
  ]);
  return false;
}

export function securityConfig(ps: PortSecurity) {
  const out: string[] = [];
  if (ps.max !== 1) out.push(` switchport port-security maximum ${ps.max}`);
  for (const mac of ps.staticMacs) out.push(` switchport port-security mac-address ${mac}`);
  if (ps.sticky) out.push(" switchport port-security mac-address sticky");
  for (const mac of ps.stickyMacs) out.push(` switchport port-security mac-address sticky ${mac}`);
  if (ps.violation !== "shutdown") out.push(` switchport port-security violation ${ps.violation}`);
  if (ps.enabled) out.push(" switchport port-security");
  return out;
}

export function showPortSecurity(dev: Device) {
  const ports = dev.ios!.cfg.ifaces.filter((ifc) => ifc.switchport?.security?.enabled);
  const out = [
    "Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action",
    "                (Count)       (Count)          (Count)",
    "---------------------------------------------------------------------------",
  ];
  for (const port of ports) {
    const ps = port.switchport!.security!;
    const action = ps.violation[0].toUpperCase() + ps.violation.slice(1);
    out.push(
      `${shortPort(port.name).padStart(10)}${String(ps.max).padStart(15)}${String(secured(ps).length).padStart(13)}${String(ps.violations).padStart(19)}${action.padStart(17)}`
    );
  }
  out.push(
    "---------------------------------------------------------------------------",
    `Total Addresses in System (excluding one mac per port)     : ${Math.max(0, ports.reduce((total, port) => total + secured(port.switchport!.security!).length - 1, 0))}`,
    "Max Addresses limit in System (excluding one mac per port) : 8192"
  );
  return out;
}

export function showPortSecurityInterface(port: Iface, up: boolean) {
  const ps = port.switchport?.security ?? defaultSecurity();
  const status = !ps.enabled ? "Secure-down" : port.errDisabled ? "Secure-shutdown" : up ? "Secure-up" : "Secure-down";
  return [
    `Port Security              : ${ps.enabled ? "Enabled" : "Disabled"}`,
    `Port Status                : ${status}`,
    `Violation Mode             : ${ps.violation[0].toUpperCase() + ps.violation.slice(1)}`,
    "Aging Time                 : 0 mins",
    "Aging Type                 : Absolute",
    "SecureStatic Address Aging : Disabled",
    `Maximum MAC Addresses      : ${ps.max}`,
    `Total MAC Addresses        : ${secured(ps).length}`,
    `Configured MAC Addresses   : ${ps.staticMacs.length}`,
    `Sticky MAC Addresses       : ${ps.stickyMacs.length}`,
    `Last Source Address:Vlan   : ${ps.lastMac ?? "0000.0000.0000:0"}`,
    `Security Violation Count   : ${ps.violations}`,
  ];
}

export function showPortSecurityAddress(dev: Device) {
  const out = [
    "               Secure Mac Address Table",
    "-----------------------------------------------------------------------------",
    "Vlan    Mac Address       Type                          Ports   Remaining Age",
    "                                                                   (mins)",
    "----    -----------       ----                          -----   -------------",
  ];
  let total = 0;
  for (const port of dev.ios!.cfg.ifaces) {
    const ps = port.switchport?.security;
    if (!ps?.enabled) continue;
    const vlan = String(port.switchport!.accessVlan);
    const rows: [string, string][] = [
      ...ps.staticMacs.map((mac) => [mac, "SecureConfigured"] as [string, string]),
      ...ps.stickyMacs.map((mac) => [mac, "SecureSticky"] as [string, string]),
      ...ps.dynamicMacs.map((mac) => [mac, "SecureDynamic"] as [string, string]),
    ];
    for (const [mac, type] of rows) {
      total++;
      out.push(`${vlan.padStart(4)}    ${mac.padEnd(18)}${type.padEnd(30)}${shortPort(port.name).padEnd(10)}-`);
    }
  }
  out.push(
    "-----------------------------------------------------------------------------",
    `Total Addresses in System (excluding one mac per port)     : ${Math.max(0, total - dev.ios!.cfg.ifaces.filter((p) => p.switchport?.security?.enabled).length)}`,
    "Max Addresses limit in System (excluding one mac per port) : 8192"
  );
  return out;
}
