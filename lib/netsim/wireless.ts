import type { Device, Iface, Topology } from "./types";
import { defaultSwitchport } from "./catalog";
import { ifState, ping } from "./net";
import { applyLease } from "./pc";
import { sameSubnet } from "./util";

/**
 * Wireless on a Cisco Catalyst 9800 controller, at CCNA depth.
 *
 * Lightweight APs get an address by DHCP and look for a controller: one on their own subnet
 * (broadcast discovery) or one named in DHCP option 43. They join if they can reach its
 * wireless management interface. A joined AP broadcasts the WLANs its policy tag maps to an
 * enabled policy profile (APs without a tag use default-policy-tag, which maps WLAN IDs 1-16
 * to default-policy-profile). Wi-Fi clients sit in one AP's cell and join their saved SSID if
 * the security matches; in local mode their traffic is tunnelled (CAPWAP) to the controller and
 * switched out of its ports in the policy profile's VLAN. The simulator models that last part
 * as a virtual controller port per client (Capwap1, Capwap2...) in that VLAN.
 */

export interface WlanConfig {
  profile: string;
  id: number;
  ssid: string;
  shutdown: boolean;
  broadcast: boolean;
  /** "security wpa" and its versions. With wpa off the WLAN is open. */
  wpa: boolean;
  wpa2: boolean;
  wpa3: boolean;
  akmDot1x: boolean;
  akmPsk: boolean;
  akmSae: boolean;
  psk?: string;
  pmf: "disabled" | "optional" | "mandatory";
}

export interface PolicyProfile {
  name: string;
  description?: string;
  /** VLAN ID or VLAN name; "default" means VLAN 1. */
  vlan: string;
  shutdown: boolean;
}

export interface PolicyTag {
  name: string;
  description?: string;
  maps: { wlan: string; policy: string }[];
}

export interface WirelessConfig {
  wlans: WlanConfig[];
  policies: PolicyProfile[];
  tags: PolicyTag[];
  /** Static AP-to-tag assignments, by AP Ethernet MAC. */
  apTags: Record<string, string>;
  /** wireless management interface VlanN. */
  mgmt?: string;
}

/** A Wi-Fi client's saved network. */
export interface WifiProfile {
  ssid: string;
  security: "open" | "wpa2-psk" | "wpa3-sae";
  key?: string;
}

export interface ApState {
  kind: "ap";
  joined: boolean;
  /** Why it isn't joined, in the AP's own words. */
  reason?: string;
  wlc?: string;
  wlcIp?: string;
  tag?: string;
  /** SSIDs this AP is broadcasting (or serving hidden). */
  wlans?: { profile: string; id: number; ssid: string; policy: string; broadcast: boolean }[];
}

export interface ClientState {
  kind: "client";
  associated: boolean;
  reason?: string;
  ssid?: string;
  ap?: string;
  wlc?: string;
  vlan?: number;
  port?: string;
  wlanId?: number;
}

export interface WlcState {
  kind: "wlc";
  aps: { id: string; name: string; mac: string; ip: string; tag: string }[];
  clients: { id: string; mac: string; ap: string; wlanId: number; ssid: string; ip: string; vlan: number }[];
}

export type WirelessState = ApState | ClientState | WlcState;

export const DEFAULT_POLICY = "default-policy-profile";
export const DEFAULT_TAG = "default-policy-tag";

export function defaultWireless(): WirelessConfig {
  return {
    wlans: [],
    policies: [{ name: DEFAULT_POLICY, description: "default policy profile", vlan: "default", shutdown: false }],
    tags: [{ name: DEFAULT_TAG, description: "default policy-tag", maps: [] }],
    apTags: {},
  };
}

export function newWlan(profile: string, id: number, ssid: string): WlanConfig {
  return { profile, id, ssid, shutdown: true, broadcast: true, wpa: true, wpa2: true, wpa3: false, akmDot1x: true, akmPsk: false, akmSae: false, pmf: "disabled" };
}

/** What a WLAN offers clients, as the 9800 summarises it ("[WPA2][PSK][AES]"). */
export function securityLabel(wlan: WlanConfig) {
  if (!wlan.wpa || (!wlan.wpa2 && !wlan.wpa3)) return "[open]";
  const parts: string[] = [];
  if (wlan.wpa2) parts.push("[WPA2]");
  if (wlan.wpa3) parts.push("[WPA3]");
  if (wlan.akmDot1x) parts.push("[802.1x]");
  if (wlan.akmPsk) parts.push("[PSK]");
  if (wlan.akmSae) parts.push("[SAE]");
  parts.push("[AES]");
  return parts.join("");
}

/** Can a client with this saved profile join this WLAN? Returns the failure reason, or null. */
function securityMismatch(wlan: WlanConfig, profile: WifiProfile): string | null {
  const open = !wlan.wpa || (!wlan.wpa2 && !wlan.wpa3);
  if (profile.security === "open") return open ? null : "The network requires a security key";
  if (open) return "The network is open but the saved profile expects a security key";
  if (profile.security === "wpa2-psk") {
    if (!wlan.wpa2 || !wlan.akmPsk) return "The network's security doesn't match the saved profile (WPA2-Personal)";
    if (!wlan.psk || wlan.psk !== profile.key) return "Authentication failed: the network security key isn't correct";
    return null;
  }
  // SAE needs PMF: mandatory for WPA3 only, optional in WPA2/WPA3 transition mode (WPA3 clients then use it).
  if (!wlan.wpa3 || !wlan.akmSae || wlan.pmf === "disabled") return "The network's security doesn't match the saved profile (WPA3-Personal)";
  if (!wlan.psk || wlan.psk !== profile.key) return "Authentication failed: the network security key isn't correct";
  return null;
}

/** The policy tag an AP uses, and the WLANs it serves through it. */
export function apWlans(wlc: Device, apMac: string) {
  const cfg = wlc.ios!.cfg.wireless ?? defaultWireless();
  const tagName = cfg.apTags[apMac] ?? DEFAULT_TAG;
  const tag = cfg.tags.find((item) => item.name === tagName);
  const maps =
    tagName === DEFAULT_TAG && !tag?.maps.length
      ? cfg.wlans.filter((wlan) => wlan.id >= 1 && wlan.id <= 16).map((wlan) => ({ wlan: wlan.profile, policy: DEFAULT_POLICY }))
      : tag?.maps ?? [];
  const out: { wlan: WlanConfig; policy: PolicyProfile }[] = [];
  for (const map of maps) {
    const wlan = cfg.wlans.find((item) => item.profile === map.wlan);
    const policy = cfg.policies.find((item) => item.name === map.policy);
    if (!wlan || !policy || wlan.shutdown || policy.shutdown) continue;
    out.push({ wlan, policy });
  }
  return { tag: tagName, known: !!tag, wlans: out };
}

/** The VLAN a policy profile puts clients in (by ID or by name), or null if it doesn't exist. */
function policyVlan(wlc: Device, policy: PolicyProfile): number | null {
  const value = policy.vlan === "default" ? "1" : policy.vlan;
  if (/^\d+$/.test(value)) return Number(value);
  return wlc.ios!.cfg.vlans.find((vlan) => vlan.name.toLowerCase() === value.toLowerCase())?.id ?? null;
}

/** The controller's wireless management address, if it has a working one. */
export function wlcManagement(t: Topology, wlc: Device) {
  const name = wlc.ios?.cfg.wireless?.mgmt;
  if (!name) return null;
  const ifc = wlc.ios!.cfg.ifaces.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!ifc?.ip || !ifc.mask || ifState(t, wlc, ifc).protocol !== "up") return null;
  return { ip: ifc.ip, mask: ifc.mask, name: ifc.name };
}

const isWlc = (dev: Device) => dev.ios?.modelId === "9800";
const usable = (ip?: string) => !!ip && !ip.startsWith("169.254.");

/** A ping that leaves no trace (no ARP or MAC entries, nothing on the live diagram). */
function quietReach(t: Topology, from: Device, ip: string) {
  const devices = JSON.parse(JSON.stringify(t.devices, (key, value) => (key === "pending" || key === "screen" ? undefined : value))) as Record<string, Device>;
  const copy: Topology = { devices, links: t.links };
  return ping(copy, copy.devices[from.id], ip).ok;
}

function clientPort(wlc: Device, index: number, vlan: number, mac: string): Iface {
  return {
    name: `Capwap${index}`,
    kind: "ethernet",
    mac,
    hardware: "Wireless client (CAPWAP)",
    bandwidth: 1000000,
    shutdown: false,
    method: "unset",
    duplex: "auto",
    speed: "auto",
    switchport: { ...defaultSwitchport(), mode: "access", accessVlan: vlan, portfast: true },
  };
}

/** Recompute APs, associations and the controllers' client ports. Run after every change. */
export function recomputeWireless(t: Topology) {
  const devices = Object.values(t.devices);
  const wlcs = devices.filter(isWlc);
  const aps = devices.filter((dev) => dev.pc?.role === "ap");
  const clients = devices.filter((dev) => dev.pc?.role === "wifi");
  if (!wlcs.length && !aps.length && !clients.length) return;

  const before = new Map(clients.map((dev) => [dev.id, dev.wireless?.kind === "client" && dev.wireless.associated]));
  t.links = t.links.filter((link) => !link.wireless);
  for (const wlc of wlcs) {
    wlc.wifiPorts = [];
    wlc.wireless = { kind: "wlc", aps: [], clients: [] };
  }

  /* ---- APs ---- */
  for (const ap of aps) {
    const pc = ap.pc!;
    // An AP that hasn't joined keeps cycling through discovery, which renews its lease (and so
    // picks up an option 43 added since). A joined AP keeps its address.
    const wasJoined = ap.wireless?.kind === "ap" && ap.wireless.joined;
    if (pc.dhcp && (!usable(pc.ip) || !wasJoined)) applyLease(t, ap);
    const state: ApState = { kind: "ap", joined: false };
    ap.wireless = state;
    if (!usable(pc.ip)) {
      state.reason = "No IP address: DHCP got no answer";
      continue;
    }
    // Discovery: a controller on the AP's own subnet (broadcast), or one from DHCP option 43.
    const candidates = wlcs
      .map((wlc) => ({ wlc, mgmt: wlcManagement(t, wlc) }))
      .filter((item): item is { wlc: Device; mgmt: NonNullable<ReturnType<typeof wlcManagement>> } => !!item.mgmt)
      .filter(({ mgmt }) => sameSubnet(mgmt.ip, pc.ip, pc.mask) || (pc.option43 ?? []).includes(mgmt.ip));
    if (!candidates.length) {
      state.reason = "No controller found: none on the AP's subnet and none in DHCP option 43";
      continue;
    }
    const found = candidates.find(({ mgmt }) => quietReach(t, ap, mgmt.ip));
    if (!found) {
      state.reason = `Controller ${candidates[0].mgmt.ip} is unreachable`;
      continue;
    }
    const served = apWlans(found.wlc, pc.mac);
    Object.assign(state, {
      joined: true,
      wlc: found.wlc.id,
      wlcIp: found.mgmt.ip,
      tag: served.tag,
      wlans: served.wlans.map(({ wlan, policy }) => ({ profile: wlan.profile, id: wlan.id, ssid: wlan.ssid, policy: policy.name, broadcast: wlan.broadcast })),
    });
    (found.wlc.wireless as WlcState).aps.push({ id: ap.id, name: pc.hostname, mac: pc.mac, ip: pc.ip, tag: served.tag });
  }

  /* ---- clients ---- */
  for (const client of clients) {
    const pc = client.pc!;
    const state: ClientState = { kind: "client", associated: false };
    client.wireless = state;
    const ap = pc.near ? t.devices[pc.near] : undefined;
    const apState = ap?.wireless?.kind === "ap" ? ap.wireless : undefined;
    if (pc.wifiOff) {
      state.reason = "Disconnected";
      continue;
    }
    if (!pc.wifi) {
      state.reason = "No saved Wi-Fi network";
      continue;
    }
    if (!ap || !apState?.joined) {
      state.reason = `The network "${pc.wifi.ssid}" isn't available`;
      continue;
    }
    const wlc = t.devices[apState.wlc!];
    const offered = apWlans(wlc, ap.pc!.mac).wlans.find(({ wlan }) => wlan.ssid === pc.wifi!.ssid);
    if (!offered) {
      state.reason = `The network "${pc.wifi.ssid}" isn't available`;
      continue;
    }
    const mismatch = securityMismatch(offered.wlan, pc.wifi);
    if (mismatch) {
      state.reason = mismatch;
      continue;
    }
    const vlan = policyVlan(wlc, offered.policy) ?? 1;
    const wlcState = wlc.wireless as WlcState;
    const port = clientPort(wlc, wlcState.clients.length + 1, vlan, `${wlc.ios!.cfg.ifaces[0]?.mac.slice(0, 10) ?? "00a2.ee00."}${(wlcState.clients.length + 1).toString(16).padStart(2, "0")}`);
    wlc.wifiPorts!.push(port);
    t.links.push({ a: { device: client.id, iface: pc.ifaceName }, b: { device: wlc.id, iface: port.name }, wireless: true });
    Object.assign(state, { associated: true, ssid: offered.wlan.ssid, ap: ap.id, wlc: wlc.id, vlan, port: port.name, wlanId: offered.wlan.id });
    // A client that has just joined asks for an address.
    if (pc.dhcp && (!before.get(client.id) || !usable(pc.ip))) applyLease(t, client);
    wlcState.clients.push({ id: client.id, mac: pc.mac, ap: ap.pc!.hostname, wlanId: offered.wlan.id, ssid: offered.wlan.ssid, ip: pc.ip, vlan });
  }
}

/** Short text for a client's state, used by netsh and the controller GUI. */
export function clientReason(dev: Device) {
  const state = dev.wireless;
  if (state?.kind !== "client") return "";
  return state.associated ? `Connected to ${state.ssid}` : state.reason ?? "Disconnected";
}

export function wirelessOf(dev: Device): WirelessConfig {
  const ios = dev.ios!;
  ios.cfg.wireless ??= defaultWireless();
  return ios.cfg.wireless;
}

export function isWirelessController(dev: Device) {
  return isWlc(dev);
}

/** AP MAC as the 9800 shows it. */
export function radioMac(mac: string) {
  return mac.slice(0, -1) + "0";
}
