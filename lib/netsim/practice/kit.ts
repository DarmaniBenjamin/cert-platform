import type { LabDeviceSpec, LabSpec, LabTask } from "../labs";
import type { Fault, Step } from "../mega-solutions";

/**
 * Practice labs: one technology at a time (ACLs, OSPF, NAT, spanning tree...), each as a pair.
 * The build lab starts from a network that already works apart from the technology being
 * practised; the troubleshooting lab starts from the finished build lab with faults injected.
 * Each task carries its own worked solution (`do`), which scripts/practice-labs.ts types into
 * the simulator to prove the lab works and to make the hints.
 */
export type PracticeTask = Omit<LabTask, "hint" | "check"> & { check: LabTask["check"]; do: Step[] };

type LabText = Pick<LabSpec, "title" | "difficulty" | "minutes" | "summary" | "scenario" | "flagWord">;

export type Practice = {
  /** The build lab's id; the troubleshooting lab is `${id}-fix`. */
  id: string;
  topic: Exclude<LabSpec["topic"], "Troubleshooting" | "Master">;
  /** Devices the student configures. In the troubleshooting lab they start from the build lab's finished config. */
  student: string[];
  devices: LabDeviceSpec[];
  links: LabSpec["links"];
  start?: string;
  build: LabText & { tasks: PracticeTask[] };
  fix?: LabText & { tasks: PracticeTask[]; faults: Fault[]; start?: string };
};

export const MASK24 = "255.255.255.0";
export const MASK25 = "255.255.255.128";
export const MASK26 = "255.255.255.192";
export const MASK30 = "255.255.255.252";

export const on = (id: string, ...lines: string[]): Step[] => lines.map((line) => [id, line] as Step);

export const pc = (id: string, label: string, ip: string, gateway: string, mask = MASK24): LabDeviceSpec => ({ id, label, model: "pc", ip, mask, gateway });
export const dhcpPc = (id: string, label: string): LabDeviceSpec => ({ id, label, model: "pc", ip: "", mask: "", gateway: "", dhcp: true });
/** A server answering on these TCP/UDP ports (80 web, 443 HTTPS, 53 DNS, 22 SSH...). */
export const server = (id: string, label: string, ip: string, gateway: string, services: number[], mask = MASK24): LabDeviceSpec => ({
  id,
  label,
  model: "pc",
  ip,
  mask,
  gateway,
  services,
});

type Model = "2911" | "4331" | "2960" | "3560" | "3650" | "9800";
/** A router or switch that already has its basic configuration (the part this lab isn't about). */
export const dev = (id: string, label: string, model: Model, lines: string[] = []): LabDeviceSpec => ({
  id,
  label,
  model,
  preset: [`hostname ${label}`, "no ip domain-lookup", ...lines],
});

/** Interface lines: interface, address, no shutdown. */
export const ifc = (name: string, address: string, mask: string, ...extra: string[]) => [`interface ${name}`, `ip address ${address} ${mask}`, ...extra, "no shutdown"];
