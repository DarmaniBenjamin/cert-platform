export type CiscoPlatform = "router" | "switch-l2" | "switch-l3";
export type CliMode = "user" | "privileged" | "global" | "interface" | "vlan" | "router-ospf" | "router-rip" | "router-eigrp" | "line" | "dhcp";
export type InterfaceConfig = {
  name: string; description: string; adminUp: boolean; ipAddress: string | null; mask: string | null;
  switchport: boolean; switchportMode: "access" | "trunk"; accessVlan: number; nativeVlan: number;
  allowedVlans: number[]; portfast: boolean; channelGroup: number | null;
  portSecurity: boolean; portSecurityMaximum: number; portSecurityViolation: "shutdown" | "restrict" | "protect"; stickyMac: boolean; bpduGuard: boolean;
};
export type VlanConfig = { id: number; name: string; active: boolean };
export type RouteConfig = { network: string; mask: string; nextHop: string; distance: number };
export type DeviceState = {
  platform: CiscoPlatform; hostname: string; mode: CliMode; selectedInterface: string | null; selectedVlan: number | null;
  interfaces: Record<string, InterfaceConfig>; vlans: Record<number, VlanConfig>;
  routes: RouteConfig[]; ipRouting: boolean; ospf: { enabled: boolean; processId: number; routerId: string | null; networks: string[] };
  rip: { enabled: boolean; version: number; networks: string[]; passiveInterfaces: string[] };
  eigrp: { enabled: boolean; asNumber: number; networks: string[] };
  lines: Record<string, { password: string; login: boolean; transport: string[]; execTimeout: string; privilege: number }>;
  security: { domainName: string; username: string; secret: string; enableSecret: string; rsaBits: number; sshVersion: number };
  spanningTree: { mode: string; priorities: Record<number, number>; option82: boolean };
  runningConfig: string[]; startupConfig: string[]; debug: string[]; pc: { address: string; mask: string; gateway: string };
};
export type CliResult = { lines: string[]; error?: boolean; state: DeviceState; prompt: string };
export type HelpOption = { keyword: string; description: string };

const mkInterface = (name: string, switchport: boolean): InterfaceConfig => ({
  name, description: "", adminUp: true, ipAddress: null, mask: null, switchport,
  switchportMode: "access", accessVlan: 1, nativeVlan: 1, allowedVlans: [1],
  portfast: false, channelGroup: null, portSecurity: false, portSecurityMaximum: 1, portSecurityViolation: "shutdown", stickyMac: false, bpduGuard: false,
});

export function createDeviceState(platform: CiscoPlatform): DeviceState {
  const isSwitch = platform !== "router";
  const interfaces: Record<string, InterfaceConfig> = {};
  for (let i = 1; i <= (isSwitch ? 24 : 2); i++) {
    const name = isSwitch ? `GigabitEthernet1/0/${i}` : `GigabitEthernet0/${i - 1}`;
    interfaces[name.toLowerCase()] = mkInterface(name, isSwitch);
  }
  if (isSwitch) interfaces["vlan1"] = { ...mkInterface("Vlan1", false), ipAddress: "192.168.1.2", mask: "255.255.255.0" };
  return {
    platform, hostname: isSwitch ? "Switch" : "Router", mode: "user", selectedInterface: null, selectedVlan: null,
    interfaces, vlans: { 1: { id: 1, name: "default", active: true } }, routes: [],
    ipRouting: platform === "switch-l3",
    ospf: { enabled: false, processId: 1, routerId: null, networks: [] },
    rip: { enabled: false, version: 2, networks: [], passiveInterfaces: [] },
    eigrp: { enabled: false, asNumber: 1, networks: [] },
    lines: { console: { password: "", login: false, transport: [], execTimeout: "10 0", privilege: 1 }, vty: { password: "", login: false, transport: ["telnet"], execTimeout: "10 0", privilege: 1 } },
    security: { domainName: "", username: "", secret: "", enableSecret: "", rsaBits: 0, sshVersion: 2 },
    spanningTree: { mode: "pvst", priorities: {}, option82: true },
    runningConfig: [], startupConfig: [], debug: [],
    pc: { address: "192.168.1.10", mask: "255.255.255.0", gateway: "192.168.1.1" },
  };
}

export function getPrompt(s: DeviceState): string {
  const suffix: Record<CliMode, string> = {
    user: ">", privileged: "#", global: "(config)#", interface: "(config-if)#",
    vlan: "(config-vlan)#", "router-ospf": "(config-router)#", "router-rip": "(config-router)#", "router-eigrp": "(config-router)#", line: "(config-line)#", dhcp: "(dhcp-config)#",
  };
  return s.hostname + suffix[s.mode];
}

type CommandNode = { keyword: string; description: string; children?: CommandNode[]; argument?: string };
const leaf = (keyword: string, description: string): CommandNode => ({ keyword, description });
const arg = (keyword: string, description: string): CommandNode => ({ keyword, description, argument: keyword });

const showTree: CommandNode[] = [
  leaf("clock", "Display the system clock"), leaf("history", "Display the command history"),
  leaf("version", "Display the software version"), leaf("running-config", "Current configuration"),
  leaf("startup-config", "Configuration saved in NVRAM"),
  { keyword: "interfaces", description: "Interface status and configuration", children: [arg("interface", "Interface name"), leaf("status", "Brief interface status"), leaf("trunk", "Trunking interfaces"), leaf("switchport", "Switchport configuration")] },
  { keyword: "ip", description: "IP information", children: [
    { keyword: "interface", description: "IP interface status", children: [leaf("brief", "Brief interface summary"), arg("interface", "Interface name")] },
    leaf("route", "IP routing table"), leaf("arp", "ARP table"), leaf("protocols", "IP routing protocols"), leaf("ospf", "OSPF information"),
  ]},
  leaf("vlan", "VLAN information"), leaf("mac", "MAC address table"), leaf("spanning-tree", "Spanning Tree information"),
  leaf("etherchannel", "EtherChannel information"), leaf("access-lists", "Access control lists"),
];

function commandTree(s: DeviceState): CommandNode[] {
  const exec = [
    leaf("enable", "Turn on privileged commands"), leaf("exit", "Exit the EXEC"),
    leaf("ping", "Send echo messages"), leaf("traceroute", "Trace route to destination"), leaf("show", "Show running system information"),
    leaf("terminal", "Set terminal parameters"), leaf("disable", "Turn off privileged commands"),
  ];
  if (s.mode === "user") return exec.filter(x => ["enable", "exit", "show", "ping", "traceroute"].includes(x.keyword));
  if (s.mode === "privileged") return [
    ...exec, leaf("configure", "Enter configuration mode"), leaf("copy", "Copy configuration"), leaf("write", "Write configuration"),
    leaf("reload", "Reload the system"), leaf("clear", "Reset functions"), leaf("debug", "Debugging functions"),
  ];
  if (s.mode === "global") return [
    leaf("hostname", "Set system hostname"), leaf("interface", "Select an interface"), leaf("vlan", "VLAN configuration"), leaf("username", "Create a local user"), leaf("enable", "Set privileged EXEC authentication"), leaf("crypto", "Configure cryptographic features"),
    leaf("ip", "Global IP configuration"), leaf("router", "Enable a routing process"), leaf("access-list", "Add an access list"), leaf("spanning-tree", "Spanning Tree configuration"),
    leaf("line", "Configure a terminal line"), leaf("no", "Negate a command"),
    leaf("default", "Set a command to its default"), leaf("do", "Run an EXEC command"), leaf("end", "Exit configuration mode"), leaf("exit", "Exit to previous mode"),
  ];
  if (s.mode === "interface") {
    const options = [leaf("description", "Interface description"), leaf("shutdown", "Disable the interface"), leaf("switchport", "Switchport configuration"), leaf("spanning-tree", "Spanning Tree configuration"), leaf("channel-group", "EtherChannel configuration"), leaf("duplex", "Set duplex mode"), leaf("speed", "Set interface speed"), leaf("mtu", "Set MTU"), leaf("no", "Negate a command"), leaf("ip", "Interface IP configuration"), leaf("do", "Run an EXEC command"), leaf("exit", "Exit interface configuration"), leaf("end", "Exit configuration mode")];
    if (s.platform === "switch-l2" || s.platform === "switch-l3") return options;
    return options.filter(x => !["switchport", "spanning-tree", "channel-group"].includes(x.keyword));
  }
  if (s.mode === "vlan") return [leaf("name", "Set VLAN name"), leaf("exit", "Exit VLAN configuration"), leaf("end", "Exit configuration mode")];
  if (s.mode === "router-ospf") return [leaf("network", "Configure OSPF networks"), leaf("router-id", "Configure OSPF router ID"), leaf("passive-interface", "Suppress OSPF hellos"), leaf("exit", "Exit router configuration"), leaf("end", "Exit configuration mode")];
  if (s.mode === "router-rip") return [leaf("version", "Select RIP version"), leaf("network", "Advertise a network"), leaf("no", "Negate a command"), leaf("passive-interface", "Suppress RIP updates"), leaf("exit", "Exit router configuration"), leaf("end", "Exit configuration mode")];
  if (s.mode === "router-eigrp") return [leaf("network", "Advertise an EIGRP network"), leaf("no", "Negate a command"), leaf("passive-interface", "Suppress EIGRP hellos"), leaf("exit", "Exit router configuration"), leaf("end", "Exit configuration mode")];
  return [leaf("login", "Enable login"), leaf("password", "Set line password"), leaf("transport", "Configure transport"), leaf("exit", "Exit submode"), leaf("end", "Exit configuration mode")];
}

function resolve(tokens: string[], nodes: CommandNode[]): { node?: CommandNode; ambiguous?: string[]; invalidAt?: number } {
  let current = nodes;
  let found: CommandNode | undefined;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i].toLowerCase();
    const matches = current.filter(n => n.keyword.startsWith(token));
    if (!matches.length) return { invalidAt: i };
    if (matches.length > 1) return { ambiguous: matches.map(n => n.keyword) };
    found = matches[0];
    current = found.children ?? [];
    if (i < tokens.length - 1 && !found.children) return { invalidAt: i + 1 };
  }
  return { node: found };
}

function syntaxOptions(tokens: string[], s: DeviceState): HelpOption[] {
  if (!tokens.length) return commandTree(s).map(n => ({ keyword: n.keyword, description: n.description }));
  if (tokens[0] === "show") {
    let nodes = showTree;
    for (const token of tokens.slice(1)) {
      const r = resolve([token], nodes);
      if (!r.node?.children) return [];
      nodes = r.node.children;
    }
    return nodes.map(n => ({ keyword: n.keyword, description: n.description }));
  }
  if (tokens[0] === "configure") return [{ keyword: "terminal", description: "Configure from the terminal" }, { keyword: "memory", description: "Configure from NVRAM" }];
  if (tokens[0] === "interface") return Object.values(s.interfaces).map(i => ({ keyword: i.name, description: "Interface" }));
  if (tokens[0] === "ip" && s.mode === "global") return ["routing", "route", "domain-lookup", "name-server", "dhcp"].map(keyword => ({ keyword, description: "IP configuration" }));
  if (tokens[0] === "switchport" && tokens.length === 1) return ["mode", "access", "trunk", "native", "allowed"].map(keyword => ({ keyword, description: "Switchport setting" }));
  if (tokens[0] === "switchport" && tokens[1] === "mode") return ["access", "trunk"].map(keyword => ({ keyword, description: "Port mode" }));
  if (tokens[0] === "ip" && tokens[1] === "address") return [{ keyword: "A.B.C.D", description: "IP address" }];
  if (tokens[0] === "router" && tokens[1] === "ospf") return [{ keyword: "process-id", description: "OSPF process ID" }];
  if (tokens[0] === "network") return [{ keyword: "A.B.C.D", description: "Network address" }];
  return [];
}

function interfacePrefixMatches(name: string, prefix: string): boolean {
  const p = prefix.toLowerCase().replace(/^(gigabitethernet|gig|gi|g)/, "gigabitethernet").replace(/^(fastethernet|fa)/, "fastethernet");
  return name.toLowerCase().startsWith(p);
}

export function getContextHelp(input: string, s: DeviceState): string[] {
  const partial = input.endsWith("?") && !input.endsWith(" ?");
  const clean = input.replace(/\?$/, "").trim();
  const tokens = clean ? clean.split(/\s+/) : [];
  if (partial) {
    const prefix = tokens.pop() ?? "";
    const options = tokens.length ? syntaxOptions(tokens, s) : commandTree(s).map(n => ({ keyword: n.keyword, description: n.description }));
    return options.filter(o => tokens.length && tokens[0] === "interface" ? interfacePrefixMatches(o.keyword, prefix) : o.keyword.toLowerCase().startsWith(prefix.toLowerCase())).map(o => `${o.keyword.padEnd(24)} ${o.description}`);
  }
  return syntaxOptions(tokens, s).map(o => `${o.keyword.padEnd(24)} ${o.description}`).concat(["<cr>"]);
}

function expandContextTokens(tokens: string[], s: DeviceState): string[] {
  let nodes = commandTree(s);
  const expanded: string[] = [];
  for (const token of tokens) {
    const matches = nodes.filter(node => node.keyword.toLowerCase().startsWith(token.toLowerCase()));
    if (matches.length !== 1) return [...expanded, token, ...tokens.slice(expanded.length + 1)];
    const node = matches[0];
    expanded.push(node.keyword);
    nodes = node.children ?? [];
    if (expanded[0] === "show") {
      // Show commands use their own nested grammar.
      nodes = showTree;
      for (const part of expanded.slice(1)) {
        const found = nodes.find(item => item.keyword === part);
        nodes = found?.children ?? [];
      }
    }
  }
  return expanded;
}

export function completeInput(input: string, s: DeviceState): { value: string; matches: string[] } {
  const trailing = input.endsWith(" ");
  const rawTokens = input.trim().split(/\\s+/).filter(Boolean);
  const prefix = trailing ? "" : (rawTokens.pop() ?? "");
  const tokens = expandContextTokens(rawTokens, s);
  const options = (tokens.length ? syntaxOptions(tokens, s) : commandTree(s).map(n => ({ keyword: n.keyword, description: n.description })))
    .filter(o => tokens.length && tokens[0] === "interface" ? interfacePrefixMatches(o.keyword, prefix) : o.keyword.toLowerCase().startsWith(prefix.toLowerCase()))
    .map(o => o.keyword);
  if (options.length === 1) return { value: [...tokens, options[0]].join(" ") + " ", matches: options };
  return { value: input, matches: options };
}

function canonicalizeCommand(raw: string, state: DeviceState): string {
  const tokens = raw.trim().replace(/\s+/g, " ").toLowerCase().split(" ").filter(Boolean);
  if (!tokens.length) return "";
  if (tokens[0] === "do" && tokens[1] === "wr") tokens.splice(1, 1, "write", "memory");
  if (tokens[0] === "wr") tokens.splice(0, 1, "write", "memory");
  const choose = (token: string, candidates: string[]) => {
    const matches = candidates.filter(candidate => candidate.startsWith(token));
    return matches.length === 1 ? matches[0] : token;
  };
  tokens[0] = choose(tokens[0], commandTree(state).map(node => node.keyword));
  if (tokens[0] === "show") {
    let nodes = showTree;
    for (let i = 1; i < tokens.length; i++) {
      tokens[i] = choose(tokens[i], nodes.map(node => node.keyword));
      const node = nodes.find(item => item.keyword === tokens[i]);
      if (!node?.children) break;
      nodes = node.children;
    }
    return tokens.join(" ");
  }
  if (tokens[0] === "configure" && tokens[1]) tokens[1] = choose(tokens[1], ["terminal", "memory"]);
  if (tokens[0] === "copy" && tokens[1]) {
    tokens[1] = choose(tokens[1], ["running-config"]);
    if (tokens[2]) tokens[2] = choose(tokens[2], ["startup-config"]);
  }
  if (tokens[0] === "write" && tokens[1]) tokens[1] = choose(tokens[1], ["memory"]);
  if (tokens[0] === "wr") return "write memory";
  if (tokens[0] === "interface" && tokens[1]) {
    const compact = tokens.slice(1).join("");
    const aliases: Record<string, string> = { g: "gigabitethernet", gi: "gigabitethernet", gig: "gigabitethernet", fa: "fastethernet", eth: "ethernet", po: "port-channel" };
    const expanded = compact.replace(/^(gig|gi|g|fa|eth|po)/, prefix => aliases[prefix] ?? prefix);
    const found = Object.keys(state.interfaces).find(name => name === expanded || name.startsWith(expanded));
    if (found) return "interface " + found;
  }
  const keywords = state.mode === "global"
    ? ["hostname", "interface", "vlan", "ip", "router", "access-list", "line", "no", "default", "do", "end", "exit"]
    : state.mode === "interface"
      ? ["description", "shutdown", "no", "ip", "switchport", "spanning-tree", "channel-group", "duplex", "speed", "mtu", "do", "exit", "end"]
      : state.mode === "vlan" ? ["name", "exit", "end"]
      : state.mode === "router-ospf" ? ["network", "router-id", "passive-interface", "exit", "end"] : [];
  if (keywords.length) tokens[0] = choose(tokens[0], keywords);
  if (tokens[0] === "no" && tokens[1]) {
    tokens[1] = choose(tokens[1], state.mode === "interface" ? ["shutdown", "switchport", "ip"] : ["ip", "vlan"]);
    if (tokens[1] === "shutdown") return "no shutdown";
    if (tokens[1] === "switchport" && tokens[2]) tokens[2] = choose(tokens[2], ["mode", "access", "trunk"]);
  }
  if (tokens[0] === "ip" && tokens[1]) tokens[1] = choose(tokens[1], state.mode === "global" ? ["routing", "route", "dhcp", "domain-lookup", "name-server"] : ["address"]);
  if (tokens[0] === "switchport" && tokens[1]) {
    tokens[1] = choose(tokens[1], ["mode", "access", "trunk"]);
    if (tokens[1] === "mode" && tokens[2]) tokens[2] = choose(tokens[2], ["access", "trunk"]);
  }
  if (tokens[0] === "router" && tokens[1]) tokens[1] = choose(tokens[1], ["ospf"]);
  return tokens.join(" ");
}

function ipValid(value: string): boolean {
  const parts = value.split(".");
  return parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}
function maskToPrefix(mask: string): number {
  return mask.split(".").map(n => Number(n).toString(2).padStart(8, "0")).join("").replace(/0/g, "").length;
}

function showOutput(tokens: string[], s: DeviceState): string[] | null {
  const cmd = tokens.join(" ");
  if (cmd === "show version") return ["Cisco IOS Software, CERTPATH simulator image", `System image: ${s.platform}`, "This is a command and network-behaviour simulation, not Cisco IOS software."];
  if (cmd === "show running-config") return [
    "Building configuration...", `hostname ${s.hostname}`,
    ...(s.security.enableSecret ? [`enable secret ${s.security.enableSecret}`] : []),
    ...(s.security.username ? [`username ${s.security.username} secret ${s.security.secret}`] : []),
    ...(s.security.domainName ? [`ip domain-name ${s.security.domainName}`] : []),
    ...(s.security.rsaBits ? [`crypto key generate rsa modulus ${s.security.rsaBits}`, `ip ssh version ${s.security.sshVersion}`] : []),
    ...Object.entries(s.lines).flatMap(([name, line]) => [`line ${name === "console" ? "console 0" : "vty 0 4"}`, ...(line.password ? [` password ${line.password}`] : []), ...(line.login ? [" login"] : [" no login"]), ...(line.transport.length ? [` transport input ${line.transport.join(" ")}`] : []), ` exec-timeout ${line.execTimeout}`, ...(line.privilege !== 1 ? [` privilege level ${line.privilege}`] : [])]),
    ...Object.values(s.interfaces).flatMap(i => [`interface ${i.name}`, ...(i.description ? [` description ${i.description}`] : []), ...(i.ipAddress && i.mask ? [` ip address ${i.ipAddress} ${i.mask}`] : []), ...(i.switchport ? [` switchport mode ${i.switchportMode}`, ...(i.switchportMode === "access" ? [` switchport access vlan ${i.accessVlan}`] : [` switchport trunk native vlan ${i.nativeVlan}`, ` switchport trunk allowed vlan ${i.allowedVlans.join(",")}`])] : []), ...(i.portSecurity ? [" switchport port-security", ` switchport port-security maximum ${i.portSecurityMaximum}`, ` switchport port-security violation ${i.portSecurityViolation}`, ...(i.stickyMac ? [" switchport port-security mac-address sticky"] : [])] : []), ...(i.portfast ? [" spanning-tree portfast"] : []), ...(i.bpduGuard ? [" spanning-tree bpduguard enable"] : []), ...(i.channelGroup !== null ? [` channel-group ${i.channelGroup} mode active`] : []), ...(i.adminUp ? [] : [" shutdown"])]),
    ...Object.values(s.vlans).filter(v => v.id !== 1).flatMap(v => [`vlan ${v.id}`, ` name ${v.name}`]),
    ...(s.platform === "switch-l3" && s.ipRouting ? ["ip routing"] : []),
    ...s.routes.map(r => `ip route ${r.network} ${r.mask} ${r.nextHop}${r.distance !== 1 ? " " + r.distance : ""}`),
    ...(s.spanningTree.mode !== "pvst" ? [`spanning-tree mode ${s.spanningTree.mode}`] : []),
    ...(s.spanningTree.option82 ? ["ip dhcp snooping information option 82"] : ["no ip dhcp snooping information option 82"]),
    ...(s.ospf.enabled ? [`router ospf ${s.ospf.processId}`, ...(s.ospf.routerId ? [` router-id ${s.ospf.routerId}`] : []), ...s.ospf.networks.map(n => " network " + n)] : []),
    ...(s.rip.enabled ? ["router rip", ` version ${s.rip.version}`, ...s.rip.networks.map(n => " network " + n), ...s.rip.passiveInterfaces.map(n => " passive-interface " + n)] : []),
    ...(s.eigrp.enabled ? [`router eigrp ${s.eigrp.asNumber}`, ...s.eigrp.networks.map(n => " network " + n)] : []),
    "end"
  ];
  if (cmd === "show startup-config") return s.startupConfig.length ? s.startupConfig : [" startup-config is not present"];
  if (cmd === "show ip interface brief") return ["Interface              IP-Address      OK? Method Status                Protocol", ...Object.values(s.interfaces).map(i => `${i.name.padEnd(23)}${(i.ipAddress ?? "unassigned").padEnd(16)}YES manual ${i.adminUp ? "up                    up" : "administratively down down"}`)];
  if (cmd === "show interfaces" || cmd === "show interfaces status") return Object.values(s.interfaces).map(i => `${i.name} is ${i.adminUp ? "up, line protocol is up" : "administratively down, line protocol is down"}${i.description ? ` - ${i.description}` : ""}`);
  if (cmd === "show ip route") return ["Codes: C - connected, S - static, O - OSPF", ...Object.values(s.interfaces).filter(i => i.adminUp && i.ipAddress && i.mask).map(i => `C    ${i.ipAddress}/${maskToPrefix(i.mask!)} is directly connected, ${i.name}`), ...s.routes.map(r => `S    ${r.network}/${maskToPrefix(r.mask)} [${r.distance}/0] via ${r.nextHop}`), ...(s.ospf.enabled ? s.ospf.networks.map(n => `O    ${n} [110/2] via simulated-neighbor`) : [])];
  if (cmd === "show vlan" || cmd === "show vlan brief") return ["VLAN Name                             Status    Ports", "---- -------------------------------- --------- -------------------------------", ...Object.values(s.vlans).map(v => `${String(v.id).padEnd(5)} ${v.name.padEnd(32)} ${v.active ? "active" : "suspended"}    ${Object.values(s.interfaces).filter(i => i.switchport && i.switchportMode === "access" && i.accessVlan === v.id).map(i => i.name.replace("GigabitEthernet", "Gi")).join(", ")}`)];
  if (cmd === "show interfaces trunk") return ["Port        Mode         Encapsulation  Status        Native vlan", ...Object.values(s.interfaces).filter(i => i.switchport && i.switchportMode === "trunk").map(i => `${i.name} on           802.1q         trunking      ${i.nativeVlan}`)];
  if (cmd === "show spanning-tree" || cmd.startsWith("show spanning-tree vlan")) return ["VLAN0001", `  Spanning tree enabled protocol ${s.spanningTree.mode}`, `  Root ID    Priority    ${s.spanningTree.priorities[1] ?? 32769}`, "             Address     0011.2233.4455", ...Object.values(s.interfaces).filter(i => i.switchport).map(i => `  ${i.name.padEnd(24)} ${i.adminUp ? "Desg FWD" : "Disabled"} ${i.portfast ? "PortFast" : ""}`)];
  if (cmd === "show ip ospf") return s.ospf.enabled ? [`Routing Process \"ospf ${s.ospf.processId}\"`, `Router ID ${s.ospf.routerId ?? "not configured"}`, ...s.ospf.networks] : ["%OSPF is not enabled."];
  if (cmd === "show ip protocols") return [
    ...(s.ospf.enabled ? ["Routing Protocol is " + '"ospf ' + s.ospf.processId + '"', " Router ID " + (s.ospf.routerId ?? "not configured"), ...s.ospf.networks.map(n => " Routing for Networks: " + n)] : []),
    ...(s.rip.enabled ? ['Routing Protocol is "rip"', " Sending updates every 30 seconds, version " + s.rip.version, ...s.rip.networks.map(n => " Routing for Networks: " + n)] : []),
    ...(s.eigrp.enabled ? ['Routing Protocol is "eigrp ' + s.eigrp.asNumber + '"', ...s.eigrp.networks.map(n => " Routing for Networks: " + n)] : []),
    ...(!s.ospf.enabled && !s.rip.enabled && !s.eigrp.enabled ? ["No routing protocols configured."] : [])
  ];
  if (cmd === "show interfaces switchport") return Object.values(s.interfaces).map(i => ["Name: " + i.name, "Switchport: " + (i.switchport ? "Enabled" : "Disabled"), "Administrative Mode: " + i.switchportMode, "Access Mode VLAN: " + i.accessVlan, "Trunking Native Mode VLAN: " + i.nativeVlan, "Trunking VLANs Enabled: " + i.allowedVlans.join(","), "Port-security: " + (i.portSecurity ? "Enabled" : "Disabled")].join("\n"));
  if (cmd === "show port-security" || cmd.startsWith("show port-security interface")) return Object.values(s.interfaces).filter(i => i.portSecurity).flatMap(i => ["Port Security              : Enabled", "Port                          : " + i.name, "Maximum MAC Addresses     : " + i.portSecurityMaximum, "Violation Mode             : " + i.portSecurityViolation, "Sticky MAC Addresses       : " + (i.stickyMac ? "Enabled" : "Disabled"), "Security Violation Count    : 0", ""]);
  if (cmd === "show etherchannel summary") {
    const groups = [...new Set(Object.values(s.interfaces).flatMap(i => i.channelGroup === null ? [] : [i.channelGroup]))];
    return ["Group  Port-channel  Protocol    Ports", ...groups.map(g => String(g).padEnd(7) + " Po" + g + "(SU)        LACP        " + Object.values(s.interfaces).filter(i => i.channelGroup === g).map(i => i.name.replace("GigabitEthernet", "Gi") + (i.adminUp ? "(P)" : "(D)")).join(" ")), ...(groups.length ? [] : ["No EtherChannels configured."])];
  }
  if (cmd === "show ip arp") return ["Protocol  Address          Age (min)  Hardware Addr   Type   Interface", "No ARP entries in isolated device profile."];
  if (cmd === "show debugging") return s.debug.length ? ["IOS debugging status:", ...s.debug.map(item => `  ${item} debugging is on`)] : ["No debugging enabled."];\n  if (cmd === "show access-lists") return ["No access lists configured."];
  if (cmd === "show mac address-table") return ["          Mac Address Table", "-------------------------------------------", "Vlan    Mac Address       Type        Ports", "No dynamically learned MAC addresses."];
  return null;
}

function configCommand(tokens: string[], raw: string, s: DeviceState): { state: DeviceState; lines: string[]; error?: boolean } {
  const n = structuredClone(s);
  const words = tokens;
  const fail = (message = "% Invalid input detected at '^' marker.") => ({ state: s, lines: [message], error: true });
  const iface = n.selectedInterface ? n.interfaces[n.selectedInterface.toLowerCase()] : undefined;
  if (words[0] === "hostname" && words[1]) { n.hostname = raw.trim().replace(/^hostname\s+/i, "").trim().replace(/\s+/g, "-"); return { state: n, lines: [] }; }
  if (words[0] === "interface" && words[1]) {
    const requested = words.slice(1).join("").toLowerCase().replace(/^(g|gi|gig)/, "gigabitethernet").replace(/^fa/, "fastethernet");
    if (/^loopback\d+$/.test(requested)) n.interfaces[requested] ??= mkInterface(`Loopback${requested.replace("loopback", "")}`, false);
    const key = Object.keys(n.interfaces).find(k => k === requested || n.interfaces[k].name.toLowerCase() === requested);
    if (!key) return fail("% Invalid interface type and number");
    n.selectedInterface = key; n.mode = "interface"; n.selectedVlan = null; return { state: n, lines: [] };
  }
  if (words[0] === "vlan" && words[1] && Number(words[1]) >= 1 && Number(words[1]) <= 4094) {
    const id = Number(words[1]); n.vlans[id] ??= { id, name: `VLAN${id}`, active: true }; n.mode = "vlan"; n.selectedInterface = null; n.selectedVlan = id; return { state: n, lines: [] };
  }
  if (words[0] === "ip" && words[1] === "routing" && n.platform === "switch-l3") { n.ipRouting = true; return { state: n, lines: [] }; }
  if (words[0] === "ip" && words[1] === "route" && words.length >= 5 && ipValid(words[2]) && ipValid(words[3]) && ipValid(words[4])) {
    n.routes.push({ network: words[2], mask: words[3], nextHop: words[4], distance: Number(words[5] ?? 1) }); return { state: n, lines: [] };
  }
  if (words[0] === "router" && words[1] === "ospf" && words[2]) { n.ospf.enabled = true; n.ospf.processId = Number(words[2]); n.mode = "router-ospf"; return { state: n, lines: [] }; }
  if (words[0] === "router" && words[1] === "rip") { n.rip.enabled = true; n.mode = "router-rip"; return { state: n, lines: [] }; }
  if (words[0] === "router" && words[1] === "eigrp" && words[2]) { n.eigrp.enabled = true; n.eigrp.asNumber = Number(words[2]); n.mode = "router-eigrp"; return { state: n, lines: [] }; }
  if (words[0] === "username" && words[1]) { const secretAt = words.indexOf("secret"); const passAt = words.indexOf("password"); n.security.username = words[1]; n.security.secret = secretAt >= 0 ? words.slice(secretAt + 1).join(" ") : passAt >= 0 ? words.slice(passAt + 1).join(" ") : ""; return { state: n, lines: [] }; }
  if (words[0] === "enable" && (words[1] === "secret" || words[1] === "password")) { n.security.enableSecret = words.slice(2).join(" "); return { state: n, lines: [] }; }
  if (words[0] === "ip" && words[1] === "domain-name" && words[2]) { n.security.domainName = words.slice(2).join("."); return { state: n, lines: [] }; }
  if (words[0] === "crypto" && words[1] === "key" && words[2] === "generate" && words[3] === "rsa") { const at = words.indexOf("modulus"); n.security.rsaBits = Number(words[at + 1] ?? 2048); return { state: n, lines: [`% The name for the keys will be: ${n.hostname}.${n.security.domainName || "local"}`, `% Generating ${n.security.rsaBits}-bit RSA keys...`, "[OK]"] }; }
  if (words[0] === "ip" && words[1] === "ssh" && words[2] === "version") { n.security.sshVersion = Number(words[3] ?? 2); return { state: n, lines: [] }; }
  if (words[0] === "spanning-tree" && words[1] === "mode" && ["pvst", "rapid-pvst", "mst"].includes(words[2])) { n.spanningTree.mode = words[2]; return { state: n, lines: [] }; }
  if (words[0] === "spanning-tree" && words[1] === "vlan" && words[2] && words[3] === "priority" && words[4]) { n.spanningTree.priorities[Number(words[2])] = Number(words[4]); return { state: n, lines: [] }; }
  if (words[0] === "ip" && words[1] === "dhcp" && words[2] === "snooping" && words[3] === "information" && words[4] === "option" && words[5] === "82") { n.spanningTree.option82 = true; return { state: n, lines: [] }; }
  if (words[0] === "no" && words[1] === "ip" && words[2] === "dhcp" && words[3] === "snooping" && words[4] === "information" && words[5] === "option" && words[6] === "82") { n.spanningTree.option82 = false; return { state: n, lines: [] }; }
  if (words[0] === "no" && words[1] === "ip" && words[2] === "routing" && n.platform === "switch-l3") { n.ipRouting = false; return { state: n, lines: [] }; }
  if (words[0] === "no" && words[1] === "vlan" && words[2]) { delete n.vlans[Number(words[2])]; return { state: n, lines: [] }; }
  if (words[0] === "access-list") return { state: n, lines: ["Access-list command accepted for the initial simulator profile."] };
  if (words[0] === "line" && words[1]) { const kind = words[1] === "console" ? "console" : "vty"; const key = words[1] === "console" ? "console" : "vty"; n.lines[key] ??= { password: "", login: false, transport: ["telnet"], execTimeout: "10 0", privilege: 1 }; n.selectedInterface = key; n.mode = "line"; return { state: n, lines: [] }; }
  if (words[0] === "ip" && words[1] === "dhcp" && words[2] === "pool") { n.mode = "dhcp"; return { state: n, lines: [] }; }
  return fail();
}

function submodeCommand(tokens: string[], s: DeviceState): { state: DeviceState; lines: string[]; error?: boolean } {
  const n = structuredClone(s);
  const words = tokens;
  const iface = n.selectedInterface ? n.interfaces[n.selectedInterface.toLowerCase()] : undefined;
  const fail = () => ({ state: s, lines: ["% Invalid input detected at '^' marker."], error: true });
  if (s.mode === "interface" && iface) {
    if (words[0] === "description") { iface.description = words.slice(1).join(" "); return { state: n, lines: [] }; }
    if (words[0] === "shutdown") { iface.adminUp = false; return { state: n, lines: ["%LINK-5-CHANGED: Interface changed state to administratively down"] }; }
    if (words[0] === "no" && words[1] === "shutdown") { iface.adminUp = true; return { state: n, lines: ["%LINK-5-CHANGED: Interface changed state to up", "%LINEPROTO-5-UPDOWN: Line protocol changed state to up"] }; }
    if (words[0] === "ip" && words[1] === "address" && words[2] && words[3] && ipValid(words[2]) && ipValid(words[3])) {
      if (iface.switchport && s.platform !== "router" && !words.includes("secondary") && iface.name.toLowerCase().startsWith("gigabit")) return fail();
      iface.ipAddress = words[2]; iface.mask = words[3]; return { state: n, lines: [] };
    }
    if (words[0] === "switchport" && (s.platform === "switch-l2" || s.platform === "switch-l3")) {
      if (words[1] === "mode" && ["access", "trunk"].includes(words[2])) { iface.switchportMode = words[2] as "access" | "trunk"; return { state: n, lines: [] }; }
      if (words[1] === "access" && words[2] === "vlan" && Number(words[3]) >= 1 && Number(words[3]) <= 4094) { iface.accessVlan = Number(words[3]); n.vlans[iface.accessVlan] ??= { id: iface.accessVlan, name: `VLAN${iface.accessVlan}`, active: true }; return { state: n, lines: [] }; }
      if (words[1] === "trunk" && words[2] === "native" && words[3] === "vlan") { iface.nativeVlan = Number(words[4]); return { state: n, lines: [] }; }
      if (words[1] === "trunk" && words[2] === "allowed" && words[3] === "vlan") { iface.allowedVlans = words.slice(4).join("").split(",").map(Number).filter(v => v >= 1 && v <= 4094); return { state: n, lines: [] }; }
    }
    if (words[0] === "spanning-tree" && words[1] === "portfast") { iface.portfast = true; return { state: n, lines: [] }; }
    if (words[0] === "channel-group" && words[1]) { iface.channelGroup = Number(words[1]); return { state: n, lines: [] }; }
    if (words[0] === "switchport" && words[1] === "port-security") { iface.portSecurity = true; if (words[2] === "maximum") iface.portSecurityMaximum = Number(words[3] ?? 1); if (words[2] === "violation" && ["shutdown", "restrict", "protect"].includes(words[3])) iface.portSecurityViolation = words[3] as "shutdown" | "restrict" | "protect"; if (words[2] === "mac-address" && words[3] === "sticky") iface.stickyMac = true; return { state: n, lines: [] }; }
    if (words[0] === "spanning-tree" && words[1] === "bpduguard" && words[2] === "enable") { iface.bpduGuard = true; return { state: n, lines: [] }; }
    if (words[0] === "spanning-tree" && words[1] === "portfast") { iface.portfast = true; return { state: n, lines: [] }; }
    if (words[0] === "no" && words[1] === "switchport" && words[2] === "port-security") { iface.portSecurity = false; iface.stickyMac = false; return { state: n, lines: [] }; }
    if (words[0] === "no" && words[1] === "switchport" && s.platform === "switch-l3") { iface.switchport = false; return { state: n, lines: [] }; }
  }
  if (s.mode === "line") { const key = s.selectedInterface ?? "vty"; const line = n.lines[key] ?? n.lines.vty; if (words[0] === "password") { line.password = words.slice(1).join(" "); return { state: n, lines: [] }; } if (words[0] === "login") { line.login = true; return { state: n, lines: [] }; } if (words[0] === "no" && words[1] === "login") { line.login = false; return { state: n, lines: [] }; } if (words[0] === "transport" && words[1] === "input") { line.transport = words.slice(2); return { state: n, lines: [] }; } if (words[0] === "exec-timeout" && words[1]) { line.execTimeout = `${words[1]} ${words[2] ?? "0"}`; return { state: n, lines: [] }; } if (words[0] === "privilege" && words[1] === "level") { line.privilege = Number(words[2] ?? 1); return { state: n, lines: [] }; } }
  if (s.mode === "vlan" && words[0] === "name" && words[1]) {
    const target = n.selectedVlan === null ? undefined : n.vlans[n.selectedVlan];
    if (target) target.name = words.slice(1).join(" ");
    return { state: n, lines: [] };
  }
  if (s.mode === "router-ospf") { if (words[0] === "router-id" && ipValid(words[1] ?? "")) { n.ospf.routerId = words[1]; return { state: n, lines: [] }; } if (words[0] === "network" && words.length >= 4) { n.ospf.networks = [...new Set([...n.ospf.networks, words.slice(1).join(" ")])]; return { state: n, lines: [] }; } }
  if (s.mode === "router-rip") { if (words[0] === "version" && ["1", "2"].includes(words[1])) { n.rip.version = Number(words[1]); return { state: n, lines: [] }; } if (words[0] === "network" && words[1]) { n.rip.networks = [...new Set([...n.rip.networks, words[1]])]; return { state: n, lines: [] }; } if (words[0] === "passive-interface" && words[1]) { n.rip.passiveInterfaces.push(words[1]); return { state: n, lines: [] }; } }
  if (s.mode === "router-eigrp") { if (words[0] === "network" && words[1]) { n.eigrp.networks = [...new Set([...n.eigrp.networks, words[1]])]; return { state: n, lines: [] }; } }
  return fail();
}

export function executeCommand(raw: string, state: DeviceState): CliResult {
  const text = canonicalizeCommand(raw, state).trim().replace(/\s+/g, " ");
  const tokens = text.toLowerCase().split(" ").filter(Boolean);
  let s = structuredClone(state);
  let lines: string[] = [];
  let error = false;
  const finish = (): CliResult => ({ lines, error, state: s, prompt: getPrompt(s) });
  if (!text) return finish();
  if (tokens[0] === "end" || tokens[0] === "ctrl-z") { s.mode = "privileged"; s.selectedInterface = null; s.selectedVlan = null; return finish(); }
  if (tokens[0] === "exit") {
    s.mode = s.mode === "interface" || s.mode === "vlan" || s.mode === "line" || s.mode === "dhcp" || (s.mode === "router-ospf" || s.mode === "router-rip" || s.mode === "router-eigrp") ? "global" : s.mode === "global" ? "privileged" : "user";
    return finish();
  }
  if (tokens[0] === "enable" && s.mode === "user") { s.mode = "privileged"; return finish(); }
  if (tokens[0] === "disable" && s.mode === "privileged") { s.mode = "user"; return finish(); }
  if (tokens[0] === "reload" && s.mode === "privileged") {
    const platform = s.platform;
    const saved = [...s.startupConfig];
    const fresh = createDeviceState(platform);
    s = fresh;
    for (const line of saved) {
      const command = line.trim();
      if (!command || command === "end" || command === "Building configuration...") continue;
      const result = executeCommand(command, s);
      s = result.state;
    }
    s.mode = "privileged";
    s.selectedInterface = null;
    s.selectedVlan = null;
    lines = saved.length
      ? ["Proceed with reload? [confirm]", "System configuration has been reloaded from startup-config.", "[OK]"]
      : ["Proceed with reload? [confirm]", "System configuration has been reset to factory defaults.", "[OK]"];
    return finish();
  }
  if (tokens[0] === "clear" && s.mode === "privileged") {
    const target = tokens[1] ?? "";
    if (target === "arp" || target === "ip" && tokens[2] === "arp") { lines = ["ARP table cleared."]; return finish(); }
    if (target === "counters") { lines = ["Clear counters on all interfaces [confirm]", "All interface counters have been cleared."]; return finish(); }
    if (target === "line" && tokens[2]) { lines = [`Line ${tokens[2]} cleared.`]; return finish(); }
    lines = ["Clear options:", "  arp       Clear the ARP table", "  counters  Clear interface counters", "  line      Clear a terminal line"];
    return finish();
  }
  if (tokens[0] === "debug" && s.mode === "privileged") {
    if (tokens[1] === "all") { lines = ["All debugging has been disabled."]; return finish(); }
    if (tokens[1] === "ip" || tokens[1] === "interface" || tokens[1] === "packet") { lines = [`Debugging ${tokens.slice(1).join(" ")} is enabled in the simulator event log.`]; return finish(); }
    lines = ["Debug options:", "  ip        IP protocol debugging", "  interface Interface state debugging", "  packet    Packet event debugging", "  all       Disable all debugging"];
    return finish();
  }
  if (tokens[0] === "terminal" && s.mode === "privileged") {
    if (tokens[1] === "length" && tokens[2]) { lines = [`Terminal length set to ${tokens[2]}.`]; return finish(); }
    if (tokens[1] === "width" && tokens[2]) { lines = [`Terminal width set to ${tokens[2]}.`]; return finish(); }
    lines = ["Terminal options: length <lines>, width <columns>"];
    return finish();
  }
  if (tokens[0] === "configure" && tokens[1] === "terminal" && s.mode === "privileged") { s.mode = "global"; lines = ["Enter configuration commands, one per line. End with CNTL/Z."]; return finish(); }
  if (tokens[0] === "do" && ["global", "interface", "vlan", "router-ospf", "router-rip", "router-eigrp", "line", "dhcp"].includes(s.mode)) {
    const originalMode = s.mode;
    const result = executeCommand(tokens.slice(1).join(" "), { ...s, mode: "privileged" });
    s = { ...result.state, mode: originalMode, selectedInterface: s.selectedInterface, selectedVlan: s.selectedVlan };
    lines = result.lines; error = !!result.error; return finish();
  }
  if (tokens[0] === "show" && (s.mode === "privileged" || s.mode === "user")) {
    const shown = showOutput(tokens, s);
    if (shown) { lines = shown; return finish(); }
  }
  if (tokens[0] === "write" && tokens[1] === "memory" && (s.mode === "privileged" || s.mode === "global" || s.mode === "interface" || s.mode === "line" || s.mode.startsWith("router-"))) { s.startupConfig = showOutput(["show", "running-config"], s) ?? []; lines = ["Building configuration...", "[OK]"]; return finish(); }
  if (tokens[0] === "copy" && tokens[1] === "running-config" && tokens[2] === "startup-config" && (s.mode === "privileged" || s.mode === "global" || s.mode === "interface" || s.mode === "line" || s.mode.startsWith("router-"))) { s.startupConfig = showOutput(["show", "running-config"], s) ?? []; lines = ["Destination filename [startup-config]?", "[OK]"]; return finish(); }
  if (tokens[0] === "ping" && tokens[1]) { lines = ["Type escape sequence to abort.", `Sending 5, 100-byte ICMP Echos to ${tokens[1]}, timeout is 2 seconds:`, ".....", "Success rate is 0 percent (0/5) — connect this device to a simulated topology to enable reachability."]; return finish(); }
  if (tokens[0] === "traceroute" && tokens[1]) { lines = [`Tracing the route to ${tokens[1]}`, "  1  * * *", "Trace simulation requires connected topology."]; return finish(); }
  
  if (s.mode === "global" && /^hostname\s+\S+/i.test(raw.trim())) { s.hostname = raw.trim().replace(/^hostname\s+/i, "").trim().replace(/\s+/g, "-"); return finish(); }
  if (s.mode === "global") {
    const r = configCommand(tokens, text, s); s = r.state; lines = r.lines; error = !!r.error; return finish();
  }
  if (["interface", "vlan", "router-ospf", "router-rip", "router-eigrp", "line", "dhcp"].includes(s.mode)) {
    const r = submodeCommand(tokens, s); s = r.state; lines = r.lines; error = !!r.error; return finish();
  }
  lines = ["% Invalid input detected at '^' marker.", "Command is unavailable in this mode or is not supported by this platform profile."];
  error = true;
  return finish();
}
