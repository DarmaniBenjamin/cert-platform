import type { LabDeviceSpec } from "../labs";
import * as c from "../checks";
import { MASK24, dev, ifc, on, pc, type Practice } from "./kit";

/*
 * Device access practice: SSH and local accounts on a router and a switch, then passwords,
 * privilege levels and line settings.
 */

const PLAN =
  "Network. R1 Gi0/1 is 192.168.1.1/24. SW1 is managed at 192.168.1.2 on VLAN 1 with default gateway 192.168.1.1. ADMIN-PC (192.168.1.10) is the IT administrator's PC and USER-PC (192.168.1.20) a normal desk.";

const devices = (r1: string[] = [], sw1: string[] = []): LabDeviceSpec[] => [
  pc("admin", "ADMIN-PC", "192.168.1.10", "192.168.1.1"),
  pc("user", "USER-PC", "192.168.1.20", "192.168.1.1"),
  dev("r1", "R1", "2911", [...ifc("gigabitethernet0/1", "192.168.1.1", MASK24), "exit", ...r1]),
  dev("sw1", "SW1", "2960", ["interface vlan 1", "ip address 192.168.1.2 255.255.255.0", "no shutdown", "exit", "ip default-gateway 192.168.1.1", ...sw1]),
];
const links: Practice["links"] = [
  ["r1", "GigabitEthernet0/1", "sw1", "GigabitEthernet0/1"],
  ["admin", "FastEthernet0", "sw1", "FastEthernet0/1"],
  ["user", "FastEthernet0", "sw1", "FastEthernet0/2"],
];
const base = { student: ["r1", "sw1"], links, start: "r1" };

const SSH = ["ip domain-name lab.local", "crypto key generate rsa modulus 2048", "ip ssh version 2", "username admin privilege 15 secret Admin-Pass-1", "line vty 0 15", "login local", "transport input ssh", "exit"];

export const ACCESS_PRACTICE: Practice[] = [
  /* ---------- 1. SSH ---------- */
  {
    ...base,
    id: "p-access-ssh",
    topic: "Security",
    devices: devices(),
    build: {
      title: "Device access practice: SSH only",
      difficulty: "Easy",
      minutes: 15,
      summary: "Everything SSH needs on a router and a switch: a domain name, RSA keys, version 2, a local account and VTY lines that refuse Telnet.",
      scenario: `R1 and SW1 can only be managed from their consoles. Set up SSH version 2 on both, with the local user admin (privilege 15, secret Admin-Pass-1), and make sure Telnet is refused. ${PLAN}`,
      flagWord: "ssh_only",
      tasks: [
        {
          title: "Keys need a name",
          detail: "On both devices: ip domain-name lab.local (the hostname and domain name the key is named after), then crypto key generate rsa modulus 2048, then ip ssh version 2.",
          check: c.all(c.domainAndKeys("r1"), c.domainAndKeys("sw1"), c.sshV2("r1"), c.sshV2("sw1")),
          do: [...on("r1", ...SSH.slice(0, 3)), ...on("sw1", ...SSH.slice(0, 3))],
        },
        {
          title: "A local account",
          detail: "username admin privilege 15 secret Admin-Pass-1 on both. privilege 15 logs the admin straight into privileged EXEC.",
          check: c.all(c.userPrivilegeIs("r1", "admin", 15), c.userPrivilegeIs("sw1", "admin", 15)),
          do: [...on("r1", SSH[3]), ...on("sw1", SSH[3])],
        },
        {
          title: "SSH-only VTY lines",
          detail: "line vty 0 15: login local and transport input ssh, on both.",
          check: c.all(c.vtySshOnly("r1"), c.vtySshOnly("sw1")),
          do: [...on("r1", ...SSH.slice(4)), ...on("sw1", ...SSH.slice(4))],
        },
        {
          title: "Verify",
          detail: "From ADMIN-PC: ssh -l admin 192.168.1.1 and ssh -l admin 192.168.1.2 (password Admin-Pass-1, then exit). telnet 192.168.1.1 is refused.",
          check: c.all(c.portReaches("admin", "192.168.1.1", 22), c.portReaches("admin", "192.168.1.2", 22), c.portBlocked("admin", "192.168.1.1", 23)),
          do: on("admin", "ssh -l admin 192.168.1.1", "Admin-Pass-1", "exit", "ssh -l admin 192.168.1.2", "Admin-Pass-1", "exit", "telnet 192.168.1.1"),
        },
      ],
    },
    fix: {
      title: "Device access troubleshooting: SSH refused",
      difficulty: "Easy",
      minutes: 15,
      summary: "No RSA keys on the router, and a switch whose VTY lines accept only Telnet and check no usernames.",
      scenario: `Both R1 and SW1 should accept SSH v2 only, with the local user admin (secret Admin-Pass-1). SSH to R1 is refused, and SW1 accepts Telnet but refuses SSH. ${PLAN}`,
      flagWord: "ssh_fixed",
      faults: [
        { device: "r1", find: "crypto key generate rsa modulus 2048", with: [] },
        { device: "sw1", find: "transport input ssh", with: ["transport input telnet"] },
        { device: "sw1", find: "login local", with: ["login"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show ip ssh and show running-config | section vty on both devices.",
          check: c.all(c.ran("r1", /^show ip ssh/), c.ran("sw1", /^show (ip ssh|running-config)/)),
          do: [...on("r1", "show ip ssh", "show running-config | section vty"), ...on("sw1", "show ip ssh", "show running-config | section vty")],
        },
        {
          title: "R1 has no keys",
          detail: "show ip ssh says SSH is disabled: there's no RSA key pair.",
          check: c.all(c.domainAndKeys("r1"), c.portReaches("admin", "192.168.1.1", 22)),
          do: on("r1", "crypto key generate rsa modulus 2048"),
        },
        {
          title: "SW1's VTY lines",
          detail: "They allow Telnet only, and check a line password instead of local usernames.",
          check: c.all(c.vtySshOnly("sw1"), c.vtyLoginLocal("sw1"), c.portBlocked("admin", "192.168.1.2", 23)),
          do: on("sw1", "line vty 0 15", "login local", "transport input ssh"),
        },
        {
          title: "Verify",
          detail: "From ADMIN-PC: ssh -l admin to 192.168.1.1 and 192.168.1.2 (then exit).",
          check: c.all(c.portReaches("admin", "192.168.1.1", 22), c.portReaches("admin", "192.168.1.2", 22)),
          do: on("admin", "ssh -l admin 192.168.1.1", "Admin-Pass-1", "exit", "ssh -l admin 192.168.1.2", "Admin-Pass-1", "exit"),
        },
      ],
    },
  },

  /* ---------- 2. Passwords and privilege ---------- */
  {
    ...base,
    id: "p-access-passwords",
    topic: "Security",
    devices: devices(SSH, SSH),
    build: {
      title: "Device access practice: passwords and privilege levels",
      difficulty: "Medium",
      minutes: 20,
      summary: "An enable secret, a console password with a timeout, encrypted passwords, a read-mostly helpdesk account and a login banner.",
      scenario: `SSH works on R1 (user admin), but the console is open to anyone, and the helpdesk needs its own account that can look but not configure. Secure R1. ${PLAN}`,
      flagWord: "passwords",
      tasks: [
        {
          title: "Enable secret",
          detail: "enable secret Cisco-Enable-1. A secret is hashed; never use enable password, which is stored in clear text or weak type 7.",
          check: c.all(c.enableSecretSet("r1"), c.noEnablePassword("r1")),
          do: on("r1", "enable secret Cisco-Enable-1"),
        },
        {
          title: "Lock the console",
          detail: "line con 0: password Cisco-Con-1, login, exec-timeout 5 0 and logging synchronous. Then service password-encryption so the console password isn't readable in show running-config.",
          check: c.all(c.secured("r1"), c.execTimeoutIs("r1", "con", 5), c.loggingSync("r1", "con")),
          do: on("r1", "line con 0", "password Cisco-Con-1", "login", "exec-timeout 5 0", "logging synchronous", "exit", "service password-encryption"),
        },
        {
          title: "A helpdesk account",
          detail: "username helpdesk privilege 1 algorithm-type scrypt secret Help-Desk-1. Privilege 1 can run show commands but not enable or configure (without the enable secret).",
          check: c.userPrivilegeIs("r1", "helpdesk", 1),
          do: on("r1", "username helpdesk privilege 1 algorithm-type scrypt secret Help-Desk-1"),
        },
        {
          title: "A warning",
          detail: "banner motd #Authorised staff only.# (any delimiter character works if it isn't in the text).",
          check: c.bannerSet("r1"),
          do: on("r1", "banner motd #Authorised staff only.#"),
        },
        {
          title: "Verify",
          detail: "From USER-PC, ssh -l helpdesk 192.168.1.1: you land at R1> (user EXEC); show privilege says level 1. exit, then check show running-config on R1: the console password shows as type 7.",
          check: c.all(c.portReaches("user", "192.168.1.1", 22), c.ran("r1", /^show running-config/)),
          do: [...on("user", "ssh -l helpdesk 192.168.1.1", "Help-Desk-1", "show privilege", "exit"), ...on("r1", "show running-config")],
        },
      ],
    },
    fix: {
      title: "Device access troubleshooting: the audit report",
      difficulty: "Medium",
      minutes: 15,
      summary: "A clear-text enable password, no password encryption, a helpdesk account with full rights and a console that never times out.",
      scenario: `R1 should have an enable secret (no enable password), encrypted passwords, a console with a 5-minute timeout and a helpdesk account at privilege 1. The audit found four problems. ${PLAN}`,
      flagWord: "passwords_fixed",
      faults: [
        { device: "r1", add: ["enable password cisco"] },
        { device: "r1", find: "service password-encryption", with: [] },
        { device: "r1", find: "username helpdesk privilege 1 algorithm-type scrypt secret Help-Desk-1", with: ["username helpdesk privilege 15 algorithm-type scrypt secret Help-Desk-1"] },
        { device: "r1", find: "exec-timeout 5 0", with: ["exec-timeout 0 0"] },
      ],
      tasks: [
        {
          title: "Look first",
          detail: "show running-config on R1: look at the enable lines, the username lines and line con 0.",
          check: c.ran("r1", /^show running-config/),
          do: on("r1", "show running-config"),
        },
        {
          title: "A clear-text enable password",
          detail: "With an enable secret configured the password isn't used, but it still sits in the config in clear text. Remove it.",
          check: c.noEnablePassword("r1"),
          do: on("r1", "no enable password"),
        },
        {
          title: "Readable passwords",
          detail: "Turn password encryption back on.",
          check: c.passwordEncryption("r1"),
          do: on("r1", "service password-encryption"),
        },
        {
          title: "The helpdesk is all-powerful",
          detail: "Give helpdesk privilege 1 again (re-enter the whole username line).",
          check: c.userPrivilegeIs("r1", "helpdesk", 1),
          do: on("r1", "username helpdesk privilege 1 algorithm-type scrypt secret Help-Desk-1"),
        },
        {
          title: "The console never logs out",
          detail: "exec-timeout 0 0 means never. Set 5 minutes.",
          check: c.execTimeoutIs("r1", "con", 5),
          do: on("r1", "line con 0", "exec-timeout 5 0"),
        },
        {
          title: "Verify",
          detail: "From USER-PC, ssh -l helpdesk 192.168.1.1 and run show privilege (level 1), then exit.",
          check: c.portReaches("user", "192.168.1.1", 22),
          do: on("user", "ssh -l helpdesk 192.168.1.1", "Help-Desk-1", "show privilege", "exit"),
        },
      ],
    },
  },
];
