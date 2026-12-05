import type { DeviceState, InterfaceConfig } from "./ios-engine";

export type LabEndpoint = "PC" | "Router" | "L2 Switch" | "L3 Switch";
export type LabTopology = {
  devices: Record<string, DeviceState>;
  pc: { address: string; mask: string; gateway: string; vlan: number; connected: boolean };
  links: Array<{ a: string; aPort: string; b: string; bPort: string; up: boolean }>;
};

export const DEFAULT_LAB_LINKS: LabTopology["links"] = [
  { a: "PC", aPort: "Ethernet", b: "L2 Switch", bPort: "gigabitethernet1/0/1", up: true },
  { a: "L2 Switch", aPort: "gigabitethernet1/0/2", b: "Router", bPort: "gigabitethernet0/0", up: true },
  { a: "L2 Switch", aPort: "gigabitethernet1/0/3", b: "L3 Switch", bPort: "gigabitethernet1/0/1", up: true },
];

const ipToInt = (ip: string): number | null => {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return (((p[0] * 256 + p[1]) * 256 + p[2]) * 256 + p[3]) >>> 0;
};
const maskBits = (mask: string): number => {
  const n = ipToInt(mask);
  if (n === null) return -1;
  const bits = n.toString(2).padStart(32, "0");
  if (!/^1*0*$/.test(bits)) return -1;
  return bits.indexOf("0") < 0 ? 32 : bits.indexOf("0");
};
export const sameSubnet = (a: string, b: string, mask: string): boolean => {
  const x = ipToInt(a), y = ipToInt(b), m = ipToInt(mask);
  return x !== null && y !== null && m !== null && (x & m) === (y & m);
};

function getPort(topology: LabTopology, device: string, port: string): InterfaceConfig | null {
  return topology.devices[device]?.interfaces[port.toLowerCase()] ?? null;
}
function portUp(topology: LabTopology, device: string, port: string): boolean {
  if (device === "PC") return topology.pc.connected;
  const p = getPort(topology, device, port);
  return !!p && p.adminUp;
}
function vlanFor(topology: LabTopology, device: string, port: string): number {
  if (device === "PC") return topology.pc.vlan;
  const p = getPort(topology, device, port);
  return p?.switchport ? p.accessVlan : 1;
}
function linkFor(topology: LabTopology, device: string, port: string) {
  return topology.links.find(l => l.up && ((l.a === device && l.aPort.toLowerCase() === port.toLowerCase()) || (l.b === device && l.bPort.toLowerCase() === port.toLowerCase())));
}
function other(link: NonNullable<ReturnType<typeof linkFor>>, device: string) {
  return link.a === device ? { device: link.b, port: link.bPort } : { device: link.a, port: link.aPort };
}
export function isLayer2Reachable(topology: LabTopology, from: string, to: string): boolean {
  const queue = [from], visited = new Set<string>([from]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current === to) return true;
    const edges = topology.links.filter(l => l.up && (l.a === current || l.b === current));
    for (const edge of edges) {
      const next = other(edge, current);
      if (visited.has(next.device) || !portUp(topology, current, current === edge.a ? edge.aPort : edge.bPort) || !portUp(topology, next.device, next.port)) continue;
      if (current !== "PC" && next.device !== "PC") {
        const a = getPort(topology, current, current === edge.a ? edge.aPort : edge.bPort);
        const b = getPort(topology, next.device, next.port);
        if (a?.switchport && b?.switchport && vlanFor(topology, current, current === edge.a ? edge.aPort : edge.bPort) !== vlanFor(topology, next.device, next.port)) continue;
      }
      visited.add(next.device); queue.push(next.device);
    }
  }
  return false;
}
function interfaceAddresses(state: DeviceState) {
  return Object.values(state.interfaces).filter(i => i.adminUp && i.ipAddress && i.mask).map(i => ({ ip: i.ipAddress!, mask: i.mask!, name: i.name }));
}
export function simulatePcPing(topology: LabTopology, target: string): string[] {
  const ip = topology.pc.address;
  if (!ipToInt(target)) return [`Ping request could not find host ${target}. Please check the name and try again.`];
  const hosts = Object.entries(topology.devices).flatMap(([name, state]) => interfaceAddresses(state).map(address => ({ device: name, ...address })));
  const destination = hosts.find(h => h.ip === target);
  const sent = 4;
  if (!destination) return [`Pinging ${target} with 32 bytes of data:`, ...Array(sent).fill("Request timed out."), "", "Ping statistics:", `    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),`];
  const local = sameSubnet(ip, target, topology.pc.mask);
  const reachable = local
    ? isLayer2Reachable(topology, "PC", destination.device) && (destination.device !== "Router" || sameSubnet(ip, target, topology.pc.mask))
    : !!topology.pc.gateway && hosts.some(h => h.ip === topology.pc.gateway) && isLayer2Reachable(topology, "PC", hosts.find(h => h.ip === topology.pc.gateway)!.device) && destination.device === hosts.find(h => h.ip === topology.pc.gateway)!.device;
  const replies = reachable ? 4 : 0;
  return [`Pinging ${target} with 32 bytes of data:`, ...Array.from({ length: 4 }, (_, i) => reachable ? `Reply from ${target}: bytes=32 time<1ms TTL=${destination.device === "Router" ? 255 : 128}` : "Request timed out."), "", "Ping statistics:", `    Packets: Sent = 4, Received = ${replies}, Lost = ${4 - replies} (${reachable ? 0 : 100}% loss),`];
}
export function simulateRouterPing(topology: LabTopology, sourceDevice: string, target: string): string[] {
  const source = topology.devices[sourceDevice];
  if (!source) return ["% Invalid source device."];
  const own = interfaceAddresses(source);
  const destination = Object.entries(topology.devices).flatMap(([device, state]) => interfaceAddresses(state).map(a => ({ device, ...a }))).find(a => a.ip === target);
  const route = source.routes.find(r => sameSubnet(target, r.network, r.mask));
  const connected = own.find(a => sameSubnet(a.ip, target, a.mask));
  const reachable = !!destination && (destination.device === sourceDevice || (!!connected && isLayer2Reachable(topology, sourceDevice, destination.device)) || (!!route && isLayer2Reachable(topology, sourceDevice, destination.device)));
  return [`Type escape sequence to abort.`, `Sending 5, 100-byte ICMP Echos to ${target}, timeout is 2 seconds:`, reachable ? "!!!!!" : ".....", `Success rate is ${reachable ? 100 : 0} percent (${reachable ? "5/5" : "0/5"})`];
}
export function getTopologySummary(topology: LabTopology) {
  return topology.links.map(l => ({ ...l, operational: l.up && portUp(topology, l.a, l.aPort) && portUp(topology, l.b, l.bPort) }));
}
