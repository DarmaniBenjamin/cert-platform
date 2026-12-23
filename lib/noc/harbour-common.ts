import type { Monitor, ShiftScenario } from "./engine";
import { HARBOUR_LAB } from "./harbour-network";
import * as c from "@/lib/netsim/checks";

/*
 * Everything the Harbour & Pine shifts share: the people, the network, the logins, the runbook,
 * the scripts and the monitoring checks. Each night of the week picks its own monitors and
 * incidents on top of this.
 */

export const POS = "10.0.10.20";

type Base = Pick<
  ShiftScenario,
  | "company"
  | "lab"
  | "people"
  | "sites"
  | "consoleDevices"
  | "poweredOn"
  | "workstation"
  | "management"
  | "oob"
  | "login"
  | "oobServer"
  | "vault"
  | "runbook"
  | "domain"
  | "files"
  | "causes"
  | "escalations"
  | "noHelp"
>;

export const HARBOUR_BASE: Base = {
  company: "Harbour & Pine Market",
  lab: HARBOUR_LAB,
  people: {
    renee: { name: "Renee Alleyne", role: "IT Manager" },
    marcus: { name: "Marcus Joseph", role: "Senior Network Engineer (on call)" },
    tasha: { name: "Tasha Mitchell", role: "Store Manager, Bayside" },
    devon: { name: "Devon Greaves", role: "Store Manager, Harbourfront" },
    carib: { name: "Carib Fibre NOC", role: "Carrier" },
    vendor: { name: "ScanRight Support", role: "Handheld vendor" },
  },
  sites: [
    { id: "hq", name: "Head office", devices: ["hqr", "hqsw", "possrv", "nms"] },
    { id: "bayside", name: "Bayside (Store 1)", devices: ["s1r", "s1sw", "t11", "t12", "t13", "hh1", "hh2", "hh3"] },
    { id: "harbourfront", name: "Harbourfront (Store 2)", devices: ["s2r", "s2sw", "t21", "t22"] },
  ],
  consoleDevices: ["hqr", "s1r", "s2r", "hqsw", "s1sw", "s2sw", "nms", "t11", "hh3", "t21"],
  poweredOn: ["t11", "t12", "t13"],
  workstation: "nms",
  management: { hqr: "10.0.10.1", hqsw: "10.0.10.2", s1r: "10.1.10.1", s1sw: "10.1.10.2", s2r: "10.2.10.1", s2sw: "10.2.10.2" },
  oob: ["hqr", "s1r", "s2r"],
  login: { user: "noc", password: "Noc-Shift-2026" },
  oobServer: { address: "10.0.10.60", user: "oob", password: "Cons0le-4G!" },
  vault: [
    { name: "Network devices (SSH)", url: "Routers and switches at every site", user: "noc", secret: "Noc-Shift-2026", note: "Privilege 15. Every change goes in the ticket notes." },
    { name: "Console server OOB-CS1", url: "10.0.10.60 (4G console server)", user: "oob", secret: "Cons0le-4G!", note: "Port 1 HQ-R1, port 2 S1-R1, port 3 S2-R1. Use it when SSH can't reach a router." },
    { name: "Carib Fibre carrier portal", url: "Account HP-20417", user: "harbourpine-noc", secret: "Ask Renee", note: "Circuits: CIR-1104 (Bayside), CIR-2210 (Harbourfront). Escalate from the ticket." },
    { name: "ServiceDesk", url: "helpdesk.harbourpine.local", user: "you", secret: "Single sign-on", note: "You're already signed in on this workstation." },
  ],
  runbook: [
    {
      title: "Your first shift",
      lines: [
        "1. Read the handover email from the last engineer and check the change calendar for tonight's changes.",
        "2. Open Netwatch (monitoring) and keep it on screen. Every alert opens a ticket in ServiceDesk.",
        "3. When a ticket opens: acknowledge it straight away, so the team and the stores know someone has it.",
        "4. Investigate, fix or escalate, write notes as you go, then resolve with the real root cause.",
        "5. Not sure? It's fine to call Marcus (on call), but try the runbook first.",
      ],
    },
    {
      title: "Logging in to the network",
      lines: [
        "Credentials are in the Vault app on your desktop. Never paste them into tickets or emails.",
        "SSH: open the SSH Client, double-click a saved session (or type noc@<address> in Quick connect), then log in as noc.",
        "From the Terminal you can also type: ssh noc@10.1.10.1",
        "If SSH times out, the device is cut off from HQ. Use its out-of-band console session (console server OOB-CS1, login oob).",
      ],
    },
    {
      title: "Where to look",
      lines: [
        "Interface down?           show ip interface brief · show interfaces description (circuit IDs are in the descriptions)",
        "One device offline?       show interfaces status (on the switch: is its port connected, disabled, in the right VLAN?)",
        "Wrong VLAN?               show vlan brief · show interfaces <port> switchport",
        "Store unreachable?        show ip ospf neighbor · show ip route · show ip ospf interface brief",
        "DHCP problems?            show ip dhcp pool · show ip dhcp binding · show running-config | include dhcp",
        "App fails but ping works? show access-lists · show ip interface <interface> (look for an access list applied)",
        "Something changed?        check the change calendar, then show running-config on that device",
      ],
    },
    {
      title: "Who fixes what",
      lines: [
        "We fix: anything configured on our routers and switches.",
        "Carib Fibre (carrier) fixes: the circuits between sites. Interface down/down with no change on our side = call the carrier with the circuit ID.",
        "ScanRight fixes: the handheld scanners themselves.",
        "Informational alerts (UPS self-tests, scheduled jobs): acknowledge, note it and close as informational.",
        "A change broke something? Put back only what broke tonight's service, note the change ID, and let the change owner redo the rest.",
      ],
    },
    {
      title: "End of shift",
      lines: [
        "Write a handover in ServiceDesk → Shift handover before you leave. A few lines is enough:",
        "What came in (ticket numbers), what you found, what you did, and anything the next shift should watch.",
        "Example: \"#4101 TILL-B2 offline: S1-SW1 Fa0/2 was shut during CHG-2181, re-enabled it, till trading again. Nothing open.\"",
      ],
    },
    {
      title: "Automation",
      lines: [
        "Scripts are in the Code app (noc-scripts). site_check.py gives a quick picture of every router.",
        "Put the noc password from the Vault into PASSWORD at the top of a script before you run it. Don't save it in shared files.",
      ],
    },
  ],
  domain: "harbourpine.local",
  files: [
    {
      name: "site_check.py",
      content: `# Quick health check of every router: interfaces and OSPF neighbours.
# Run it at the start of a shift, or whenever you want a fast picture of the network.
from netmiko import ConnectHandler

USERNAME = "noc"
PASSWORD = ""  # the noc password from the Vault (Network devices)

if not PASSWORD:
    raise SystemExit("Set PASSWORD first: open the Vault, copy the Network devices password and paste it between the quotes.")

ROUTERS = {
    "HQ-R1": "10.0.10.1",
    "S1-R1": "10.1.10.1",
    "S2-R1": "10.2.10.1",
}

for name, host in ROUTERS.items():
    print(f"===== {name} ({host}) =====")
    try:
        conn = ConnectHandler(device_type="cisco_ios", host=host, username=USERNAME, password=PASSWORD)
    except Exception as error:
        print(f"  UNREACHABLE: {error}")
        continue
    print(conn.send_command("show ip interface brief"))
    print(conn.send_command("show ip ospf neighbor"))
    conn.disconnect()
`,
    },
    {
      name: "dhcp_usage.py",
      content: `# How full is each store's DHCP pool?
from netmiko import ConnectHandler

USERNAME = "noc"
PASSWORD = ""  # the noc password from the Vault (Network devices)

conn = ConnectHandler(device_type="cisco_ios", host="10.1.10.1", username=USERNAME, password=PASSWORD)
print(conn.send_command("show ip dhcp pool"))
print(conn.send_command("show ip dhcp binding"))
conn.disconnect()
`,
    },
    {
      name: "README.md",
      content: `# NOC scripts

Python 3 with netmiko. Every router and switch accepts SSH as user noc
(password in the Vault: never commit it to a shared file).
Select a file and press Run (or Ctrl+Enter). Edit them, or write your own.
`,
    },
  ],

  causes: [
    { id: "carrier", label: "Carrier circuit outage" },
    { id: "dhcp", label: "DHCP pool exhausted / excluded range too large" },
    { id: "ospf", label: "OSPF misconfiguration" },
    { id: "acl", label: "ACL blocking application traffic" },
    { id: "noise", label: "Informational: no action needed" },
    { id: "power", label: "Power or UPS failure" },
    { id: "port-shut", label: "Switch port shut down (administratively down)" },
    { id: "vlan", label: "Switch port in the wrong VLAN" },
    { id: "routing", label: "Missing route / network not advertised" },
    { id: "hardware", label: "Faulty device, port or cable on our side" },
    { id: "self", label: "A change I made during this shift" },
    { id: "other", label: "Other" },
  ],

  escalations: [
    { id: "carrier", label: "Carrier: Carib Fibre NOC", who: "carib" },
    { id: "vendor", label: "Vendor: ScanRight Support", who: "vendor" },
    { id: "oncall", label: "On-call: Marcus Joseph", who: "marcus" },
    { id: "manager", label: "Inform: Renee Alleyne (IT Manager)", who: "renee" },
  ],
  noHelp: {
    carrier: "Carib Fibre NOC: We've checked your circuits CIR-1104 and CIR-2210 and both are clean on our side. Nothing for us here.",
    vendor: "ScanRight Support: That's not one of our devices, sorry. We only support the handheld scanners.",
    oncall: "Marcus: Have a good look first: what does the alert say, what changed tonight, and what does the router show? You can do this.",
    manager: "Renee: Thanks for keeping me posted.",
  },
};

/** Every monitoring check on the Harbour & Pine network. Each shift picks the ones it uses. */
const MONITOR_LIST: Monitor[] = [
    { id: "s1-reach", source: "S1-R1", site: "bayside", severity: "critical", message: "Bayside store router not responding to ping", failing: (_, s) => !s.reaches("nms", "10.1.10.1") },
    { id: "s2-reach", source: "S2-R1", site: "harbourfront", severity: "critical", message: "Harbourfront store router not responding to ping", failing: (_, s) => !s.reaches("nms", "10.2.10.1") },
    { id: "wan1", source: "HQ-R1 Gi0/1", site: "bayside", severity: "major", message: "Interface down (CIR-1104 to Bayside)", failing: (lab) => !c.ifaceUp("hqr", "GigabitEthernet0/1")(lab) },
    { id: "wan2", source: "HQ-R1 Gi0/2", site: "harbourfront", severity: "major", message: "Interface down (CIR-2210 to Harbourfront)", failing: (lab) => !c.ifaceUp("hqr", "GigabitEthernet0/2")(lab) },
    { id: "ospf", source: "HQ-R1", site: "hq", severity: "major", message: "OSPF neighbor count below 2", failing: (lab) => !c.ospfFull("hqr", 2)(lab) },
    { id: "pos-b", source: "TILL-B1", site: "bayside", severity: "critical", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t11", POS, 8443) },
    { id: "pos-h", source: "TILL-H1", site: "harbourfront", severity: "critical", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t21", POS, 8443) },
    {
      id: "scan3",
      source: "SCAN-B3",
      site: "bayside",
      severity: "minor",
      message: "Handheld has no IP address (DHCP failed)",
      failing: (lab, s) => {
        const ip = lab.devices.hh3.pc!.ip;
        return s.hasFlag("scanners") && (!ip || ip.startsWith("169.254."));
      },
    },
    { id: "till-b2", source: "TILL-B2", site: "bayside", severity: "major", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t12", POS, 8443) },
    { id: "till-b3", source: "TILL-B3", site: "bayside", severity: "major", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t13", POS, 8443) },
    { id: "till-h2", source: "TILL-H2", site: "harbourfront", severity: "major", message: "POS transaction test failed (POS-SRV tcp/8443)", failing: (_, s) => !s.tcp("t22", POS, 8443) },
    { id: "ups", source: "HQ-UPS1", site: "hq", severity: "info", message: "Battery self-test started (scheduled monthly test)", failing: (_, s) => s.hasFlag("ups") && !s.ticketFor("ups")?.resolvedAt },
];

export const MONITORS: Record<string, Monitor> = Object.fromEntries(MONITOR_LIST.map((monitor) => [monitor.id, monitor]));
