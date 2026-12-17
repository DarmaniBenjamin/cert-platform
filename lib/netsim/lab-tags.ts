import type { LabSpec } from "./labs";

/**
 * Technology tags for the lab catalogue's filter, worked out from what a lab asks for
 * (title, summary, scenario and tasks), so every lab, old or new, is tagged the same way.
 */
export const TECHNOLOGIES: [tag: string, pattern: RegExp][] = [
  ["ACL", /\bACLs?\b|access[- ]list|access-group|access-class|wildcard/i],
  ["OSPF", /\bOSPF/i],
  ["NAT", /\bNAT\b|\bPAT\b|overload|port forward/i],
  ["Spanning tree", /spanning[- ]tree|\bSTP\b|\bRSTP\b|PVST|\bMST\b|root bridge|BPDU|root guard|portfast/i],
  ["VLANs & trunks", /\bVLANs?\b|trunk|802\.1Q|native VLAN|\bDTP\b/i],
  ["EtherChannel", /etherchannel|port-channel|\bLACP\b|\bPAgP\b|bundle/i],
  ["Inter-VLAN routing", /router-on-a-stick|subinterface|\bSVIs?\b|inter-VLAN|layer 3 switch/i],
  ["Static routing", /static route|default route|floating|host route|ip route\b/i],
  ["DHCP", /\bDHCP\b|helper-address|relay/i],
  ["IPv6", /IPv6|SLAAC|EUI-64|OSPFv3/i],
  ["FHRP", /\bHSRP\b|\bVRRP\b|\bGLBP\b|first[- ]hop redundancy|virtual (IP|gateway)/i],
  ["Layer 2 security", /port security|DHCP snooping|ARP inspection|\bDAI\b|sticky/i],
  ["Device access", /\bSSH\b|privilege|\bVTY\b|console password|banner|\bAAA\b|login local/i],
  ["Services", /\bNTP\b|syslog|SNMP|\bCDP\b|LLDP/i],
  ["Wireless", /wireless|\bWLC\b|\bWLAN\b|\bSSID\b|\bWPA|access point|\bAPs?\b/i],
  ["BGP & PBR", /\bBGP\b|route-map|policy[- ]based/i],
  ["Addressing", /subnetting|\bVLSM\b|addressing plan|subnet mask|IP address(es)? (by hand|on the PCs?)/i],
];

export type LabKind = "Build" | "Troubleshoot" | "Mega";

export function labKind(lab: Pick<LabSpec, "id" | "topic">): LabKind {
  if (lab.topic === "Master") return "Mega";
  if (lab.topic === "Troubleshooting" || /-fix$|^ts-/.test(lab.id)) return "Troubleshoot";
  return "Build";
}

export function labTags(lab: LabSpec): string[] {
  const text = [lab.title, lab.summary, lab.scenario, ...lab.tasks.map((task) => `${task.title} ${task.detail}`)].join("\n");
  return TECHNOLOGIES.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag);
}

/** What the catalogue needs about a lab (keeps the full lab data out of the browser bundle). */
export type LabCard = {
  id: string;
  title: string;
  summary: string;
  level: LabSpec["level"];
  topic: string;
  difficulty: LabSpec["difficulty"];
  minutes: number;
  taskCount: number;
  kind: LabKind;
  tags: string[];
};

export function labCard(lab: LabSpec): LabCard {
  return {
    id: lab.id,
    title: lab.title,
    summary: lab.summary,
    level: lab.level,
    topic: lab.topic,
    difficulty: lab.difficulty,
    minutes: lab.minutes,
    taskCount: lab.tasks.length,
    kind: labKind(lab),
    tags: labTags(lab),
  };
}
