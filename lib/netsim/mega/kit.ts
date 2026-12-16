import type { LabDeviceSpec, LabSpec } from "../labs";

/** Shared building blocks for the mega labs. */
export type Draft = Omit<LabSpec, "level" | "topic"> & { level?: LabSpec["level"] };

export const MASK24 = "255.255.255.0";
export const MASK30 = "255.255.255.252";

export const pc = (id: string, label: string, ip: string, gateway: string, mask = MASK24): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });
export const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });
/** A device straight out of the box: factory defaults, not even a hostname. Build labs use these. */
export const blank = (id: string, label: string, model: "2911" | "4331" | "2960" | "3560" | "3650" | "9800"): LabDeviceSpec => ({ id, label, model });

/** Every mega lab uses this enable secret, so troubleshooting labs can tell students what it is. */
export const SECRET = "PassPath1";
/** A device whose configuration is the build lab's solution with faults injected (filled in from mega-data). */
export const DERIVED = "@derived";
export const derived = (id: string, label: string, model: "2911" | "4331" | "2960" | "3560" | "3650" | "9800"): LabDeviceSpec => ({ id, label, model, preset: [DERIVED] });
export const configured = (id: string, label: string, model: "2911" | "4331" | "2960" | "3560" | "3650" | "9800", preset: string[]): LabDeviceSpec => ({
  id,
  label,
  model,
  preset: [`hostname ${label}`, ...preset],
});

/**
 * The internet provider: hands-off, already configured. It owns 8.8.8.8 (a "web server") and
 * 1.1.1.1, answers on the customer link, and only routes public addresses back.
 */
export const isp = (address = "203.0.113.1", mask = MASK30, iface = "GigabitEthernet0/0/0", extra: string[] = []): LabDeviceSpec => ({
  id: "isp",
  label: "ISP",
  model: "4331",
  preset: [
    "hostname ISP",
    `interface ${iface}`,
    `ip address ${address} ${mask}`,
    "no shutdown",
    "interface loopback 0",
    "ip address 8.8.8.8 255.255.255.255",
    "interface loopback 1",
    "ip address 1.1.1.1 255.255.255.255",
    "exit",
    ...extra,
  ],
});

