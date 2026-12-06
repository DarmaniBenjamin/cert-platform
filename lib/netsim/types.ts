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
  | "config-ext-nacl";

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
}

export type ChannelMode = "on" | "active" | "passive" | "desirable" | "auto";

export interface StpPort {
  role: "Root" | "Desg" | "Altn" | "Back";
  state: "FWD" | "BLK";
  cost: number;
  priority: number;
  number: number;
  edge: boolean;
}

export interface StpVlan {
  rootPriority: number;
  rootMac: string;
  rootCost: number;
  rootPort?: string;
  priority: number;
  mac: string;
  ports: Record<string, StpPort>;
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
  method: "unset" | "manual" | "NVRAM";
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
  stpMode?: "pvst" | "rapid-pvst";
  stpPriority?: Record<number, number>;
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
  history: string[];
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
