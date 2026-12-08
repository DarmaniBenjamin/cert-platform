export type DeviceKind = "router" | "switch" | "pc";

export type DeviceFamily = "router" | "l2switch" | "l3switch";

export type ModelId = "2911" | "4331" | "2960" | "3650";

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
  | "config-mst";

export type SwitchportMode = "access" | "trunk" | "dynamic auto" | "dynamic desirable";

export interface Switchport {
  mode: SwitchportMode;
  accessVlan: number;
  nativeVlan: number;
  allowed: string; // "all" or a VLAN list such as "10,20,30-40"
  nonegotiate: boolean;
  portfast: boolean;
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
  port?: { op: "eq" | "neq" | "gt" | "lt"; value: number };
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
}

export interface IosConfig {
  hostname: string;
  enableSecret?: string;
  enablePassword?: string;
  servicePasswordEncryption: boolean;
  domainLookup: boolean;
  domainName?: string;
  bannerMotd?: string;
  users: { name: string; privilege?: number; secret?: string; password?: string }[];
  ifaces: Iface[];
  con: LineConfig;
  vty: LineConfig;
  vtyLast: number;
  routes: StaticRoute[];
  vlans: { id: number; name: string }[];
  defaultGateway?: string;
  ospf: OspfProcess[];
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
  ospfRoutes?: { code: "O" | "O IA" | "O*E2"; network: string; prefix: number; nextHop: string; iface: string; metric: number }[];
  screen: string[];
  pending: Pending | null;
  bootedAt: number;
  /**
   * Commands the student ran successfully, spelled out in full
   * ("show ip interface brief" even if they typed "sh ip int br"), so labs can
   * check that something was looked at, not only configured.
   */
  ran?: string[];
}

export interface LinkEnd {
  device: string;
  iface: string;
}

export interface Link {
  a: LinkEnd;
  b: LinkEnd;
}

export interface Topology {
  devices: Record<string, Device>;
  links: Link[];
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
