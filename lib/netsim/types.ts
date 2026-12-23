export type DeviceKind = "router" | "switch" | "pc";

export type DeviceFamily = "router" | "l2switch" | "l3switch";

export type ModelId = "2911" | "4331" | "2960" | "3560" | "3650" | "9800";

export type IosMode =
  | "user"
  | "priv"
  | "config"
  | "config-if"
  | "config-if-range"
  | "config-line"
  | "config-vlan"
  | "config-router"
  | "config-dhcp"
  | "config-std-nacl"
  | "config-ext-nacl"
  | "config-mst"
  | "config-rtr6"
  | "config-bgp"
  | "config-route-map"
  | "config-wlan"
  | "config-wireless-policy"
  | "config-policy-tag"
  | "config-ap-tag";

export type SwitchportMode = "access" | "trunk" | "dynamic auto" | "dynamic desirable";

export interface Switchport {
  mode: SwitchportMode;
  accessVlan: number;
  nativeVlan: number;
  allowed: string; // "all" or a VLAN list such as "10,20,30-40"
  nonegotiate: boolean;
  portfast: boolean;
  /** spanning-tree portfast trunk */
  portfastTrunk?: boolean;
  /**
   * switchport trunk encapsulation, on switches that also support ISL (Catalyst 3560). Unset
   * means the model's default: "negotiate" there, 802.1Q on dot1q-only switches.
   */
  encap?: "negotiate" | "isl" | "dot1q";
  /** Trunk encapsulation in use, worked out from both ends of the link (recomputed by the lab). */
  encapOper?: "isl" | "dot1q";
  /** The two ends of the link insist on different encapsulations, so no trunk forms. */
  encapMismatch?: boolean;
  /** Result of DTP negotiation for dynamic ports (recomputed by the lab). */
  dtpTrunk?: boolean;
  security?: PortSecurity;
  /** spanning-tree cost / port-priority / bpduguard on this port. */
  stpCost?: number;
  stpPriority?: number;
  bpduGuard?: boolean;
  /** switchport voice vlan N: the VLAN an attached IP phone tags its traffic with. */
  voiceVlan?: number;
  /** DHCP snooping / dynamic ARP inspection: trusted port. */
  snoopTrust?: boolean;
  snoopRate?: number;
  daiTrust?: boolean;
  /** spanning-tree guard root | loop. */
  guard?: "root" | "loop";
  /** spanning-tree bpdufilter enable. */
  bpduFilter?: boolean;
  /** spanning-tree mst N cost / port-priority, per MST instance. */
  mstCost?: Record<number, number>;
  mstPriority?: Record<number, number>;
  /** spanning-tree vlan N cost, per VLAN (PVST+ / Rapid PVST+). */
  vlanCost?: Record<number, number>;
}

/** spanning-tree mst configuration: the MST region. Switches must agree on all three to share instances. */
export interface MstRegion {
  name: string;
  revision: number;
  /** MST instance (1-4094) -> the VLANs mapped to it. Unmapped VLANs belong to instance 0 (the IST). */
  instances: Record<number, number[]>;
}

export type ChannelMode = "on" | "active" | "passive" | "desirable" | "auto";

export interface StpPort {
  role: "Root" | "Desg" | "Altn" | "Back";
  /** BKN: broken (root guard has put the port in the root-inconsistent state). */
  state: "FWD" | "BLK" | "BKN";
  cost: number;
  priority: number;
  number: number;
  edge: boolean;
  /** Root guard blocked this port because it received a superior BPDU. */
  rootInconsistent?: boolean;
  /** MST: the neighbour runs PVST+ or is in another MST region, so this port is on the region boundary. */
  boundary?: "pvst" | "region";
}

export interface StpVlan {
  rootPriority: number;
  rootMac: string;
  rootCost: number;
  rootPort?: string;
  priority: number;
  mac: string;
  ports: Record<string, StpPort>;
  /** MST mode: the instance this VLAN's tree belongs to (0 = IST). */
  instance?: number;
}

export interface Hsrp {
  group: number;
  ip?: string;
  priority: number;
  preempt: boolean;
  /** Computed: Active / Standby / Listen / Init. */
  state?: "Active" | "Standby" | "Listen" | "Init";
  active?: string;
  standby?: string;
  /** Virtual IP learned from the active router when not configured locally. */
  learnedIp?: string;
}

export interface PortSecurity {
  enabled: boolean;
  max: number;
  violation: "protect" | "restrict" | "shutdown";
  sticky: boolean;
  staticMacs: string[];
  stickyMacs: string[];
  dynamicMacs: string[];
  violations: number;
  lastMac?: string;
}

export interface Iface {
  name: string;
  kind: "ethernet" | "svi" | "loopback" | "subif" | "portchannel";
  mac: string;
  hardware: string;
  bandwidth: number; // Kbit/sec
  /** "bandwidth N" (Kbit/sec): what routing protocols use instead of the interface's speed. */
  bandwidthCfg?: number;
  /** "ip mtu N": the IP MTU (1500 when unset). OSPF neighbors must agree on it. */
  mtu?: number;
  shutdown: boolean;
  description?: string;
  ip?: string;
  mask?: string;
  method: "unset" | "manual" | "NVRAM" | "DHCP";
  /** "ip address dhcp": the router is a DHCP client on this interface. */
  dhcpClient?: boolean;
  /** Default gateway learned from DHCP (installed as a default route, AD 254). */
  dhcpGateway?: string;
  duplex: "auto" | "full" | "half";
  speed: "auto" | "10" | "100" | "1000";
  switchport?: Switchport;
  errDisabled?: boolean;
  errReason?: string;
  channel?: { group: number; mode: ChannelMode };
  /** Computed EtherChannel member flag: P bundled, I stand-alone, s suspended, D down. */
  chFlag?: "P" | "I" | "s" | "D";
  hsrp?: Hsrp[];
  hsrpVersion?: 1 | 2;
  ospfCost?: number;
  ospfPriority?: number;
  /** "ip ospf network point-to-point": no DR/BDR election on this link. */
  ospfNetwork?: "point-to-point";
  /** Interface-level "ip ospf <pid> area <area>". */
  ospfArea?: { pid: number; area: string };
  /** "ip ospf hello-interval" / "ip ospf dead-interval" (defaults 10 and 40 on broadcast and point-to-point links). */
  ospfHello?: number;
  ospfDead?: number;
  /** OSPFv3: "ipv6 ospf <pid> area <area>", "ipv6 ospf cost". */
  ospf6?: { pid: number; area: string };
  ospf6Cost?: number;
  /** "ip policy route-map NAME": policy-based routing for packets arriving on this interface. */
  policy?: string;
  /** Subinterfaces: parent physical interface and 802.1Q VLAN. */
  parent?: string;
  dot1q?: number;
  dot1qNative?: boolean;
  helpers?: string[];
  aclIn?: string;
  aclOut?: string;
  nat?: "inside" | "outside";
  /** IPv6 addresses configured on the interface. */
  ipv6?: Ipv6IfConfig;
  /** "no cdp enable" sets this to false. */
  cdp?: boolean;
  /** "no lldp transmit" / "no lldp receive" set these to false. */
  lldpTx?: boolean;
  lldpRx?: boolean;
}

export interface Ipv6Address {
  /** The address (or, with eui64, the prefix) as configured, in compressed lowercase form. */
  addr: string;
  prefix: number;
  eui64?: boolean;
  linkLocal?: boolean;
}

export interface Ipv6IfConfig {
  addrs: Ipv6Address[];
  /** "ipv6 enable": a link-local address without any global address. */
  enabled?: boolean;
  /** "ipv6 address autoconfig": learn a /64 prefix from a router advertisement (SLAAC). */
  autoconfig?: boolean;
}

export interface Ipv6StaticRoute {
  network: string;
  prefix: number;
  nextHop?: string;
  exitIface?: string;
  distance: number;
}

export interface AclAddress {
  addr: string;
  wild: string;
  any?: boolean;
}

export interface AclEntry {
  seq: number;
  action: "permit" | "deny" | "remark";
  remark?: string;
  proto?: "ip" | "icmp" | "tcp" | "udp";
  src?: AclAddress;
  dst?: AclAddress;
  port?: { op: "eq" | "neq" | "gt" | "lt" | "range"; value: number; to?: number };
  /** tcp/udp entries: the source port test (written after the source address). */
  srcPort?: { op: "eq" | "neq" | "gt" | "lt" | "range"; value: number; to?: number };
  /** tcp entries: match only replies in an existing connection (ACK or RST set). */
  established?: boolean;
  /** icmp entries: match only this ICMP message type. */
  icmpType?: "echo" | "echo-reply" | "unreachable";
  hits: number;
}

export interface Acl {
  name: string;
  kind: "standard" | "extended";
  /** Numbered ACLs are shown as "access-list N ..." in the running config. */
  numbered: boolean;
  entries: AclEntry[];
}

export interface DhcpPool {
  name: string;
  /** option 43: the wireless controllers' management addresses handed to lightweight APs. */
  option43?: string[];
  network?: string;
  mask?: string;
  gateway?: string;
  dns?: string;
  domain?: string;
}

export interface LineConfig {
  password?: string;
  login: "none" | "password" | "local";
  loggingSync: boolean;
  execTimeout?: [number, number];
  transportInput?: string;
  /** access-class N in: which sources may open a VTY session. */
  accessClass?: string;
}

export interface StaticRoute {
  network: string;
  mask: string;
  nextHop?: string;
  exitIface?: string;
  distance: number;
}

export interface OspfProcess {
  pid: number;
  routerId?: string;
  networks: { address: string; wildcard: string; area: string }[];
  passive: string[];
  defaultOriginate?: boolean;
  /** "default-information originate always": advertise a default even without one in the routing table. */
  defaultAlways?: boolean;
  /** "auto-cost reference-bandwidth N" in Mbit/s (100 when unset). */
  refBw?: number;
  /** "passive-interface default": every interface is passive except those in nonPassive. */
  passiveDefault?: boolean;
  nonPassive?: string[];
  /** "area A range NET MASK [not-advertise]" (ABR summarization). */
  ranges?: OspfRange[];
  /** "area A filter-list prefix NAME in|out" (ABR type-3 filtering). */
  filters?: { area: string; list: string; dir: "in" | "out" }[];
  /** "distribute-list prefix NAME in": keeps matching OSPF routes out of this router's routing table. */
  distributeIn?: string;
}

export interface OspfRange {
  area: string;
  network: string;
  mask: string;
  advertise: boolean;
}

/** "ipv6 router ospf N" (OSPFv3). */
export interface Ospf6Process {
  pid: number;
  routerId?: string;
  passive: string[];
}

export interface PrefixListEntry {
  seq: number;
  action: "permit" | "deny";
  network: string;
  len: number;
  ge?: number;
  le?: number;
}

export interface PrefixList {
  name: string;
  entries: PrefixListEntry[];
}

export interface RouteMapEntry {
  seq: number;
  action: "permit" | "deny";
  description?: string;
  matchAcl?: string[];
  matchPrefix?: string[];
  setLocalPref?: number;
  setWeight?: number;
  setMed?: number;
  setPrepend?: number[];
  setNextHop?: string[];
}

export interface RouteMap {
  name: string;
  entries: RouteMapEntry[];
}

export interface BgpNeighbor {
  ip: string;
  remoteAs: number;
  description?: string;
  shutdown?: boolean;
  weight?: number;
  nextHopSelf?: boolean;
  routeMapIn?: string;
  routeMapOut?: string;
  prefixListIn?: string;
  prefixListOut?: string;
}

export interface BgpConfig {
  asn: number;
  routerId?: string;
  logNeighborChanges: boolean;
  neighbors: BgpNeighbor[];
  networks: { network: string; mask: string }[];
}

export interface IosConfig {
  hostname: string;
  enableSecret?: string;
  /** enable algorithm-type: 8 (sha256) or 9 (scrypt); unset is type 5 (MD5). */
  enableSecretType?: 5 | 8 | 9;
  enablePassword?: string;
  servicePasswordEncryption: boolean;
  domainLookup: boolean;
  domainName?: string;
  /** ip dns server: the router answers DNS queries from its ip host table. */
  dnsServer?: boolean;
  /** ip host NAME ADDRESS entries. */
  hosts?: Record<string, string>;
  bannerMotd?: string;
  /** type: how the secret is stored (5 = MD5, the default; 8 = SHA-256; 9 = scrypt). */
  users: { name: string; privilege?: number; secret?: string; type?: 5 | 8 | 9; password?: string }[];
  ifaces: Iface[];
  con: LineConfig;
  vty: LineConfig;
  vtyLast: number;
  routes: StaticRoute[];
  vlans: { id: number; name: string }[];
  defaultGateway?: string;
  ospf: OspfProcess[];
  ospf6?: Ospf6Process[];
  bgp?: BgpConfig;
  prefixLists?: PrefixList[];
  routeMaps?: RouteMap[];
  dhcpPools: DhcpPool[];
  acls: Acl[];
  nat?: import("./nat").NatConfig;
  dhcpExcluded: [string, string][];
  sshVersion?: 1 | 2;
  rsaBits?: number;
  ipRouting: boolean;
  stpMode?: "pvst" | "rapid-pvst" | "mst";
  stpPriority?: Record<number, number>;
  /** MST region and per-instance bridge priority ("spanning-tree mst 1 priority 24576"). */
  mst?: MstRegion;
  mstPriority?: Record<number, number>;
  /** port-channel load-balance method (switches). */
  poLoadBalance?: string;
  /** "spanning-tree portfast default" and "spanning-tree portfast bpduguard default". */
  portfastDefault?: boolean;
  bpduGuardDefault?: boolean;
  /** "ipv6 unicast-routing". */
  ipv6Routing?: boolean;
  ipv6Routes?: Ipv6StaticRoute[];
  /** CDP runs by default ("no cdp run" sets false); LLDP is off until "lldp run". */
  cdpRun?: boolean;
  lldpRun?: boolean;
  /** DHCP snooping and dynamic ARP inspection (switches). */
  snooping?: { enabled: boolean; vlans: number[]; dai: number[]; option82: boolean };
  /** NTP, syslog and SNMP. */
  services?: import("./services").ServicesConfig;
  /** Catalyst 9800 wireless controller configuration. */
  wireless?: import("./wireless").WirelessConfig;
}

export interface Pending {
  prompt: string;
  secret?: boolean;
  handle: (input: string) => string[] | void;
}

export interface IosSession {
  mode: IosMode;
  ifSel: string[];
  lineSel: "con" | "vty";
  vlanSel: number;
  ospfSel: number;
  dhcpSel?: string;
  aclSel?: string;
  /** spanning-tree mst configuration: the region being edited, applied on exit. */
  mstEdit?: MstRegion;
  /** ipv6 router ospf N being configured. */
  ospf6Sel?: number;
  /** route-map NAME SEQ being configured. */
  rmSel?: { name: string; seq: number };
  /** WLC: the WLAN profile, policy profile, policy tag or AP (MAC) being configured. */
  wlanSel?: string;
  wpolSel?: string;
  wtagSel?: string;
  apSel?: string;
  history: string[];
  /** A remote (SSH/Telnet) session: enable needs a configured enable secret. */
  vty?: boolean;
  vtyUser?: string;
  vtyFrom?: string;
}

export interface IosDevice {
  kind: "router" | "switch";
  family: DeviceFamily;
  modelId: ModelId;
  model: string;
  serial: string;
  cfg: IosConfig;
  factory: IosConfig;
  startup: IosConfig | null;
  session: IosSession;
}

export interface PcConfig {
  hostname: string;
  ip: string;
  mask: string;
  gateway: string;
  dns: string;
  mac: string;
  ifaceName: string;
  dhcp?: boolean;
  dhcpServer?: string;
  /** A lightweight access point, or a Wi-Fi client (laptop or phone). */
  role?: "ap" | "wifi";
  /** Wi-Fi clients: the saved network they join, and the AP whose cell they sit in. */
  wifi?: import("./wireless").WifiProfile;
  near?: string;
  /** DHCP option 43 from the last lease (lightweight APs use it to find their controller). */
  option43?: string[];
  /** Wi-Fi clients: switched off with netsh wlan disconnect until connect. */
  wifiOff?: boolean;
  /** Servers: the TCP/UDP ports they answer on (80 web, 443 HTTPS, 53 DNS...). */
  services?: number[];
}

export interface MacEntry {
  vlan: number;
  mac: string;
  port: string;
}

export interface Device {
  id: string;
  label: string;
  kind: DeviceKind;
  ios?: IosDevice;
  pc?: PcConfig;
  arp: Record<string, string>;
  macTable: MacEntry[];
  dhcpBindings?: { ip: string; mac: string; pool: string }[];
  natTable?: import("./nat").NatEntry[];
  natId?: number;
  stp?: Record<number, StpVlan>;
  /** IPv6 neighbor cache: address -> "MAC interface", filled by pings like the ARP cache. */
  nd?: Record<string, string>;
  /** Last converged protocol state, used to log changes (adjacencies, HSRP, port-channels). */
  proto?: Record<string, string>;
  ospfNbrs?: OspfNeighbor[];
  ospfRoutes?: OspfRoute[];
  /** OSPF link-state database as this router sees it (for show ip ospf database). */
  ospfDb?: OspfDb;
  ospf6Nbrs?: OspfNeighbor[];
  ospf6Routes?: OspfRoute[];
  /** BGP sessions and the BGP table, computed by the control plane. */
  bgp?: BgpState;
  /** WLC: one port per associated Wi-Fi client (Capwap1...), recomputed with the radio state. */
  wifiPorts?: Iface[];
  /** Wireless state: an AP's join status, a client's association, a WLC's APs and clients. */
  wireless?: import("./wireless").WirelessState;
  /** Packets policy-routed by each route-map entry ("NAME seq"). */
  pbrHits?: Record<string, number>;
  screen: string[];
  pending: Pending | null;
  bootedAt: number;
  /**
   * Commands the student ran successfully, spelled out in full
   * ("show ip interface brief" even if they typed "sh ip int br"), so labs can
   * check that something was looked at, not only configured.
   */
  ran?: string[];
  /**
   * Addresses the student pinged (or traced) successfully from this device, e.g.
   * "192.168.1.11" or "2001:db8:1::10". A lab's last "verify" task only passes once the
   * student has run the test themselves, not just when the network would pass it.
   */
  proved?: string[];
}

export interface LinkEnd {
  device: string;
  iface: string;
}

export interface Link {
  a: LinkEnd;
  b: LinkEnd;
  /** A Wi-Fi association (client to controller), rebuilt whenever the network changes. */
  wireless?: boolean;
  /** The cable or circuit has failed (a carrier outage in the NOC shifts): both ends go down/down. */
  down?: boolean;
}

export interface Topology {
  devices: Record<string, Device>;
  links: Link[];
}

export interface OspfRoute {
  code: "O" | "O IA" | "O*E2" | "OI";
  network: string;
  prefix: number;
  /** Empty for a summary discard route (iface Null0). */
  nextHop: string;
  iface: string;
  metric: number;
}

export interface OspfDb {
  rid: string;
  pid: number;
  areas: {
    area: string;
    routers: { rid: string; links: number }[];
    nets: { id: string; adv: string }[];
    summaries: { id: string; adv: string; metric: number }[];
  }[];
  externals: { id: string; adv: string }[];
}

export interface BgpPath {
  network: string;
  prefix: number;
  /** Peer address the path came from; "0.0.0.0" for locally originated networks. */
  from: string;
  fromRid: string;
  nextHop: string;
  asPath: number[];
  med?: number;
  localPref: number;
  weight: number;
  ebgp: boolean;
  best?: boolean;
}

export interface BgpPeerState {
  ip: string;
  remoteAs: number;
  state: "Idle" | "Active" | "Established" | "Idle (Admin)";
  localIp?: string;
  rid?: string;
  received: number;
}

export interface BgpState {
  rid: string;
  asn: number;
  peers: BgpPeerState[];
  /** Every path in the BGP table, best ones flagged. */
  paths: BgpPath[];
  /** Per neighbor IP: the local best paths that pass its outbound filters (show ip bgp neighbors X advertised-routes). */
  advertised?: Record<string, BgpPath[]>;
}

export interface OspfNeighbor {
  pid: number;
  routerId: string;
  priority: number;
  /** FULL/DR, FULL/BDR, FULL/DROTHER, 2WAY/DROTHER, FULL/- */
  state: string;
  address: string;
  iface: string;
}
