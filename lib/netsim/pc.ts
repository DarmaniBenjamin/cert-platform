import type { Device, Topology } from "./types";
import { dhcpLease, findIface, peerOf, physUp, ping } from "./net";
import { isIp, maskToPrefix, noteProof } from "./util";
import { format6, kindOf6, linkLocalFor, parse6, pcIpv6, ping6 } from "./ipv6";
import { pcCurl, pcFtp, pcNslookup, pcSsh, pcTelnet, remoteOf, remoteSubmit } from "./remote";
import { resolve } from "./dns";
import { apSubmit } from "./ap";

export const PC_PROMPT = "C:\\>";

function dashedMac(mac: string) {
  return mac.replace(/\./g, "").toUpperCase().match(/.{2}/g)!.join("-");
}

function linkLocal(mac: string) {
  return `${format6(linkLocalFor(mac))}%12`;
}

/** "Ethernet" for wired PCs, "Wi-Fi" for laptops and phones. */
const adapter = (dev: Device) => (dev.pc!.role === "wifi" ? "Wi-Fi" : "Ethernet");
const adapterTitle = (dev: Device) => (dev.pc!.role === "wifi" ? "Wireless LAN adapter Wi-Fi:" : "Ethernet adapter Ethernet:");

function mediaConnected(t: Topology, dev: Device) {
  const peer = peerOf(t, dev.id, dev.pc!.ifaceName);
  if (!peer) return false;
  const peerDev = t.devices[peer.device];
  if (!peerDev.ios) return true;
  const port = findIface(peerDev, peer.iface);
  return !!port && physUp(t, peerDev, port);
}

function ipconfig(t: Topology, dev: Device, all: boolean) {
  const pc = dev.pc!;
  const out = ["", "Windows IP Configuration", ""];

  if (all) {
    out.push(
      `   Host Name . . . . . . . . . . . . : ${pc.hostname}`,
      "   Primary Dns Suffix  . . . . . . . : ",
      "   Node Type . . . . . . . . . . . . : Hybrid",
      "   IP Routing Enabled. . . . . . . . : No",
      "   WINS Proxy Enabled. . . . . . . . : No",
      ""
    );
  }

  out.push(adapterTitle(dev), "");

  if (!mediaConnected(t, dev)) {
    out.push(
      "   Media State . . . . . . . . . . . : Media disconnected",
      "   Connection-specific DNS Suffix  . : "
    );
    if (all) {
      out.push(
        `   Description . . . . . . . . . . . : ${pc.role === "wifi" ? "Intel(R) Wi-Fi 6 AX201 160MHz" : "Intel(R) Ethernet Connection I219-V"}`,
        `   Physical Address. . . . . . . . . : ${dashedMac(pc.mac)}`,
        "   DHCP Enabled. . . . . . . . . . . : No",
        "   Autoconfiguration Enabled . . . . : Yes"
      );
    }
    return out;
  }

  out.push("   Connection-specific DNS Suffix  . : ");
  if (all) {
    out.push(
      `   Description . . . . . . . . . . . : ${pc.role === "wifi" ? "Intel(R) Wi-Fi 6 AX201 160MHz" : "Intel(R) Ethernet Connection I219-V"}`,
      `   Physical Address. . . . . . . . . : ${dashedMac(pc.mac)}`,
      `   DHCP Enabled. . . . . . . . . . . : ${pc.dhcp ? "Yes" : "No"}`,
      "   Autoconfiguration Enabled . . . . : Yes"
    );
  }

  const preferred = all ? "(Preferred)" : "";
  const v6 = pcIpv6(t, dev);
  if (v6.address) out.push(`   IPv6 Address. . . . . . . . . . . : ${format6(v6.address.value)}${preferred}`);
  out.push(`   Link-local IPv6 Address . . . . . : ${linkLocal(pc.mac)}${preferred}`);
  const gateway6 = v6.gateway !== null ? `${format6(v6.gateway)}%12` : null;

  if (!pc.ip) {
    out.push(`   Default Gateway . . . . . . . . . : ${gateway6 ?? ""}`);
    return out;
  }
  if (pc.ip.startsWith("169.254.")) {
    out.push(`   Autoconfiguration IPv4 Address. . : ${pc.ip}${preferred}`);
  } else {
    out.push(`   IPv4 Address. . . . . . . . . . . : ${pc.ip || "0.0.0.0"}${preferred}`);
  }
  out.push(
    `   Subnet Mask . . . . . . . . . . . : ${pc.mask || "0.0.0.0"}`,
    ...(gateway6
      ? [`   Default Gateway . . . . . . . . . : ${gateway6}`, ...(pc.gateway ? [`                                       ${pc.gateway}`] : [])]
      : [`   Default Gateway . . . . . . . . . : ${pc.gateway}`])
  );

  if (all) {
    if (pc.dhcpServer) out.push(`   DHCP Server . . . . . . . . . . . : ${pc.dhcpServer}`);
    out.push(
      `   DNS Servers . . . . . . . . . . . : ${pc.dns || "fec0:0:0:ffff::1%1"}`,
      "   NetBIOS over Tcpip. . . . . . . . : Enabled"
    );
  }
  return out;
}

function windowsPing(t: Topology, dev: Device, args: string[]) {
  let count = 4;
  let host = "";

  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (/^[-/]n$/i.test(arg)) {
      count = Math.min(Math.max(Number(args[++index]) || 4, 1), 20);
    } else if (/^[-/]t$/i.test(arg)) {
      count = 4;
    } else if (!arg.startsWith("-") && !arg.startsWith("/")) {
      host = arg;
    }
  }

  if (!host) {
    return [
      "",
      "Usage: ping [-t] [-a] [-n count] [-l size] [-f] [-i TTL] [-v TOS]",
      "            [-r count] [-s count] [[-j host-list] | [-k host-list]]",
      "            [-w timeout] [-R] [-S srcaddr] [-c compartment] [-p]",
      "            [-4] [-6] target_name",
    ];
  }

  // Windows accepts a zone index on link-local addresses: fe80::1%12.
  if (parse6(host.replace(/%\d+$/, "")) !== null) return windowsPing6(t, dev, host.replace(/%\d+$/, ""), count);
  // A name is looked up through the PC's DNS server first.
  let label = host;
  if (!isIp(host)) {
    const found = resolve(t, dev, host);
    if (!found.ok) return [`Ping request could not find host ${host}. Please check the name and try again.`];
    noteProof(dev, `dns:${host.toLowerCase()}`);
    label = `${host} [${found.ip}]`;
    host = found.ip;
  }

  const out = ["", `Pinging ${label} with 32 bytes of data:`];
  const stats = (received: number) => {
    const lost = count - received;
    return [
      "",
      `Ping statistics for ${host}:`,
      `    Packets: Sent = ${count}, Received = ${received}, Lost = ${lost} (${Math.round((lost / count) * 100)}% loss),`,
    ];
  };

  if (!mediaConnected(t, dev) || !dev.pc!.ip) {
    out.push(...Array(count).fill("PING: transmit failed. General failure."), ...stats(0));
    return out;
  }

  const result = ping(t, dev, host);

  if (result.ok) {
    noteProof(dev, host);
    const target = Object.values(t.devices).find((item) =>
      item.pc ? item.pc.ip === host : item.ios?.cfg.ifaces.some((ifc) => ifc.ip === host)
    );
    const baseTtl = target?.kind === "pc" ? 128 : 255;
    const ttl = target?.id === dev.id ? 128 : baseTtl - Math.max(result.hops.length - 1, 0);
    const firstLost = result.arpMiss && result.hops.length > 1 ? 1 : 0;

    for (let index = 0; index < count; index++) {
      out.push(index < firstLost ? "Request timed out." : `Reply from ${host}: bytes=32 time<1ms TTL=${ttl}`);
    }
    out.push(
      ...stats(count - firstLost),
      "Approximate round trip times in milli-seconds:",
      "    Minimum = 0ms, Maximum = 0ms, Average = 0ms"
    );
    return out;
  }

  if (result.reason === "acl") {
    out.push(...Array(count).fill(`Reply from ${result.blockedBy}: Destination net unreachable.`), ...stats(count));
  } else if (result.reason === "noroute") {
    out.push(...Array(count).fill("PING: transmit failed. General failure."), ...stats(0));
  } else if (result.reason === "firsthop") {
    out.push(...Array(count).fill(`Reply from ${dev.pc!.ip}: Destination host unreachable.`), ...stats(count));
  } else {
    out.push(...Array(count).fill("Request timed out."), ...stats(0));
  }
  return out;
}

function windowsPing6(t: Topology, dev: Device, host: string, count: number) {
  const dst = parse6(host)!;
  const shown = format6(dst);
  const out = ["", `Pinging ${shown} with 32 bytes of data:`];
  const stats = (received: number) => [
    "",
    `Ping statistics for ${shown}:`,
    `    Packets: Sent = ${count}, Received = ${received}, Lost = ${count - received} (${Math.round(((count - received) / count) * 100)}% loss),`,
  ];
  if (!mediaConnected(t, dev)) {
    out.push(...Array(count).fill("PING: transmit failed. General failure."), ...stats(0));
    return out;
  }
  const result = ping6(t, dev, dst, kindOf6(dst) === "link-local" ? dev.pc!.ifaceName : undefined);
  if (result.ok) {
    noteProof(dev, shown);
    out.push(...Array(count).fill(`Reply from ${shown}: time<1ms`), ...stats(count), "Approximate round trip times in milli-seconds:", "    Minimum = 0ms, Maximum = 0ms, Average = 0ms");
  } else if (result.reason === "noroute") {
    out.push(...Array(count).fill("PING: transmit failed. General failure."), ...stats(0));
  } else if (result.reason === "firsthop") {
    out.push(...Array(count).fill("Destination host unreachable."), ...stats(count));
  } else {
    out.push(...Array(count).fill("Request timed out."), ...stats(0));
  }
  return out;
}

function tracert(t: Topology, dev: Device, host?: string) {
  if (!host) {
    return [
      "",
      "Usage: tracert [-d] [-h maximum_hops] [-j host-list] [-w timeout]",
      "               [-R] [-S srcaddr] [-4] [-6] target_name",
    ];
  }
  if (parse6(host) !== null) {
    const dst = parse6(host)!;
    const result = ping6(t, dev, dst);
    if (result.reason === "noroute" || !mediaConnected(t, dev)) return ["Unable to contact IP driver. General failure."];
    const out = ["", `Tracing route to ${format6(dst)} over a maximum of 30 hops`, ""];
    result.hops.forEach((hop, index) => out.push(`  ${index + 1}    <1 ms    <1 ms    <1 ms  ${hop}`));
    if (result.ok) noteProof(dev, format6(dst));
    if (!result.ok) for (let hop = result.hops.length + 1; hop <= 30; hop++) out.push(`${String(hop).padStart(3)}     *        *        *     Request timed out.`);
    out.push("", "Trace complete.");
    return out;
  }
  let label = host;
  if (!isIp(host)) {
    const found = resolve(t, dev, host);
    if (!found.ok) return [`Unable to resolve target system name ${host}.`];
    label = `${host} [${found.ip}]`;
    host = found.ip;
  }
  if (!mediaConnected(t, dev) || !dev.pc!.ip) return ["Unable to contact IP driver. General failure."];

  const result = ping(t, dev, host);
  if (result.reason === "noroute") return ["Unable to contact IP driver. General failure."];

  const out = ["", `Tracing route to ${label} over a maximum of 30 hops`, ""];
  if (result.reason === "firsthop") {
    out.push(`  1  ${dev.pc!.ip}  reports: Destination host unreachable.`, "", "Trace complete.");
    return out;
  }
  result.hops.forEach((hop, index) => out.push(`  ${index + 1}    <1 ms    <1 ms    <1 ms  ${hop}`));
  if (result.reason === "acl") {
    out.push(`  ${result.hops.length + 1}  ${result.blockedBy}  reports: Destination net unreachable.`, "", "Trace complete.");
    return out;
  }
  if (result.ok) noteProof(dev, host);
  if (!result.ok) {
    for (let hop = result.hops.length + 1; hop <= 30; hop++) {
      out.push(`${String(hop).padStart(3)}     *        *        *     Request timed out.`);
    }
  }
  out.push("", "Trace complete.");
  return out;
}

function arp(dev: Device, args: string[]) {
  const flag = (args[0] ?? "").toLowerCase();
  if (flag === "-d" || flag === "/d") {
    dev.arp = {};
    return [];
  }
  if (flag !== "-a" && flag !== "/a" && flag !== "-g") {
    return [
      "",
      "Displays and modifies the IP-to-Physical address translation tables used by",
      "address resolution protocol (ARP).",
      "",
      "ARP -s inet_addr eth_addr [if_addr]",
      "ARP -d inet_addr [if_addr]",
      "ARP -a [inet_addr] [-N if_addr] [-v]",
    ];
  }

  const entries = Object.entries(dev.arp);
  if (!entries.length) return ["No ARP Entries Found."];
  return [
    "",
    `Interface: ${dev.pc!.ip} --- 0xb`,
    "  Internet Address      Physical Address      Type",
    ...entries.map(([ip, mac]) => `  ${ip.padEnd(22)}${dashedMac(mac).toLowerCase().padEnd(22)}dynamic`),
  ];
}

/** netsh wlan: Wi-Fi state on laptops and phones. */
function netshWlan(t: Topology, dev: Device, line: string): string[] {
  const pc = dev.pc!;
  if (pc.role !== "wifi") return ["The Wireless AutoConfig Service (wlansvc) is not running."];
  const state = dev.wireless?.kind === "client" ? dev.wireless : undefined;
  const ap = pc.near ? t.devices[pc.near] : undefined;
  const apState = ap?.wireless?.kind === "ap" ? ap.wireless : undefined;
  const auth = (security?: string) => (security === "wpa3-sae" ? "WPA3-Personal" : security === "wpa2-psk" ? "WPA2-Personal" : "Open");
  const arg = (name: string) => line.match(new RegExp(`${name}=(?:"([^"]+)"|(\\S+))`, "i"))?.slice(1).find(Boolean);

  if (/^netsh\s+wlan\s+show\s+interfaces?\s*$/i.test(line)) {
    const connected = !!state?.associated;
    return [
      "",
      "There is 1 interface on the system:",
      "",
      "    Name                   : Wi-Fi",
      "    Description            : Intel(R) Wi-Fi 6 AX201 160MHz",
      `    Physical address       : ${pc.mac.replace(/\./g, "").match(/.{2}/g)!.join(":")}`,
      `    State                  : ${connected ? "connected" : "disconnected"}`,
      ...(connected && ap
        ? [
            `    SSID                   : ${state!.ssid}`,
            `    BSSID                  : ${(ap.pc!.mac.slice(0, -1) + "0").replace(/\./g, "").match(/.{2}/g)!.join(":")}`,
            "    Network type           : Infrastructure",
            "    Radio type             : 802.11ax",
            `    Authentication         : ${auth(pc.wifi?.security)}`,
            `    Cipher                 : ${pc.wifi?.security === "open" ? "None" : "CCMP"}`,
            "    Channel                : 36",
            "    Signal                 : 92%",
            `    Profile                : ${pc.wifi?.ssid}`,
          ]
        : []),
      "",
    ];
  }
  if (/^netsh\s+wlan\s+show\s+networks?\s*/i.test(line)) {
    const visible = apState?.joined ? (apState.wlans ?? []).filter((wlan) => wlan.broadcast) : [];
    const out = ["", "Interface name : Wi-Fi", `There ${visible.length === 1 ? "is 1 network" : `are ${visible.length} networks`} currently visible.`, ""];
    const wlc = apState?.wlc ? t.devices[apState.wlc] : undefined;
    visible.forEach((item, index) => {
      const wlan = wlc?.ios?.cfg.wireless?.wlans.find((entry) => entry.profile === item.profile);
      const open = !wlan?.wpa || (!wlan.wpa2 && !wlan.wpa3);
      const kind = open ? "Open" : wlan?.wpa3 && !wlan.wpa2 ? "WPA3-Personal" : wlan?.akmDot1x && !wlan.akmPsk && !wlan.akmSae ? "WPA2-Enterprise" : "WPA2-Personal";
      out.push(`SSID ${index + 1} : ${item.ssid}`, "    Network type            : Infrastructure", `    Authentication          : ${kind}`, `    Encryption              : ${open ? "None" : "CCMP"}`, "");
    });
    return out;
  }
  if (/^netsh\s+wlan\s+show\s+profiles?\s*$/i.test(line)) {
    return ["", "Profiles on interface Wi-Fi:", "", "User profiles", "-------------", ...(pc.wifi ? [`    All User Profile     : ${pc.wifi.ssid}`] : ["    <None>"]), ""];
  }
  if (/^netsh\s+wlan\s+connect\b/i.test(line)) {
    const name = arg("name") ?? arg("ssid");
    if (!name || !pc.wifi || name !== pc.wifi.ssid) return [`There is no profile "${name ?? ""}" assigned to the specified interface.`];
    pc.wifiOff = false;
    return ["Connection request was completed successfully."];
  }
  if (/^netsh\s+wlan\s+disconnect\b/i.test(line)) {
    pc.wifiOff = true;
    return ['Disconnection request was completed successfully for interface "Wi-Fi".'];
  }
  if (/^netsh\s+wlan\s+set\s+profileparameter\b/i.test(line)) {
    const name = arg("name");
    const key = arg("keyMaterial");
    if (!name || !pc.wifi || name !== pc.wifi.ssid) return [`Profile "${name ?? ""}" is not found on any interface.`];
    if (key !== undefined) pc.wifi = { ...pc.wifi, key };
    return [`Profile "${name}" on interface "Wi-Fi" updated successfully.`];
  }
  return ["The following command was not found: " + line.replace(/^netsh\s+/i, "") + "."];
}

/** Why a Wi-Fi client isn't connected, after a connect attempt. */
export function wifiConnectResult(dev: Device) {
  const state = dev.wireless?.kind === "client" ? dev.wireless : undefined;
  if (!state || state.associated) return [];
  return [`Unable to connect to "${dev.pc!.wifi?.ssid ?? ""}": ${state.reason ?? "the network didn't answer"}.`];
}

function netsh(t: Topology, dev: Device, line: string) {
  if (/^netsh\s+wlan\b/i.test(line)) return netshWlan(t, dev, line);
  const pc = dev.pc!;
  const match = line.match(
    /^netsh\s+interface\s+ip(?:v4)?\s+set\s+address\s+(?:name=)?(?:"([^"]+)"|(\S+))\s+(?:source=)?(static|dhcp)(?:\s+(?:address=)?(\S+))?(?:\s+(?:mask=)?(\S+))?(?:\s+(?:gateway=)?(\S+))?\s*$/i
  );

  if (/^netsh\s+interface\s+ip(?:v4)?\s+show\s+config/i.test(line)) {
    return [
      "",
      'Configuration for interface "Ethernet"',
      `    DHCP enabled:                         ${pc.dhcp ? "Yes" : "No"}`,
      `    IP Address:                           ${pc.ip || "0.0.0.0"}`,
      `    Subnet Prefix:                        ${pc.ip ? `${pc.ip.split(".").slice(0, 3).join(".")}.0/${maskToPrefix(pc.mask) ?? 0} (mask ${pc.mask})` : "none"}`,
      ...(pc.gateway ? [`    Default Gateway:                      ${pc.gateway}`, "    Gateway Metric:                       0"] : []),
      "    InterfaceMetric:                      25",
    ];
  }

  if (!match) return ["The syntax supplied for this command is not valid. Check help for the correct syntax."];

  const name = match[1] ?? match[2];
  if (name.toLowerCase() !== adapter(dev).toLowerCase()) return ["The filename, directory name, or volume label syntax is incorrect."];

  if (match[3].toLowerCase() === "dhcp") {
    applyLease(t, dev);
    return [];
  }

  const [ip, mask, gateway] = [match[4], match[5], match[6]];
  if (!ip || !mask || !isIp(ip) || !isIp(mask) || maskToPrefix(mask) === null || (gateway && !isIp(gateway))) {
    return ["The parameter is incorrect."];
  }

  pc.ip = ip;
  pc.mask = mask;
  pc.gateway = gateway ?? "";
  pc.dhcp = false;
  pc.dhcpServer = undefined;
  return [];
}

/** What the PC's IP settings window saves: automatic (DHCP) or a static address. */
export interface IpSettings {
  dhcp: boolean;
  ip: string;
  mask: string;
  gateway: string;
  dns: string;
}

/**
 * The PC's "IPv4 Properties" window, as in Windows or Packet Tracer: the way students set a
 * PC's address without Windows commands, which the CCNA doesn't test. Returns an error to show,
 * or null when the settings were saved.
 */
export function applyIpSettings(t: Topology, dev: Device, settings: IpSettings): string | null {
  const pc = dev.pc!;
  if (settings.dhcp) {
    applyLease(t, dev);
    return null;
  }
  const ip = settings.ip.trim();
  const mask = settings.mask.trim();
  const gateway = settings.gateway.trim();
  const dns = settings.dns.trim();
  if (!isIp(ip)) return "Enter a valid IPv4 address, such as 192.168.1.10.";
  if (!isIp(mask) || maskToPrefix(mask) === null) return "Enter a valid subnet mask, such as 255.255.255.0.";
  if (gateway && !isIp(gateway)) return "The default gateway isn't a valid IPv4 address.";
  if (dns && !isIp(dns)) return "The DNS server isn't a valid IPv4 address.";
  pc.ip = ip;
  pc.mask = mask;
  pc.gateway = gateway;
  pc.dns = dns;
  pc.dhcp = false;
  pc.dhcpServer = undefined;
  return null;
}

/** Ask for a DHCP address now (ipconfig /renew, an AP booting, a Wi-Fi client joining). */
export function applyLease(t: Topology, dev: Device) {
  const pc = dev.pc!;
  pc.dhcp = true;
  const lease = mediaConnected(t, dev) ? dhcpLease(t, dev) : null;
  if (!lease) {
    const [, , , , e, f] = pc.mac.replace(/\./g, "").match(/.{2}/g)!.map((part) => parseInt(part, 16));
    pc.ip = `169.254.${e}.${f || 1}`;
    pc.mask = "255.255.0.0";
    pc.gateway = "";
    pc.dhcpServer = undefined;
    return false;
  }
  pc.ip = lease.ip;
  pc.mask = lease.mask;
  pc.gateway = lease.gateway;
  pc.dns = lease.dns;
  pc.dhcpServer = lease.server;
  pc.option43 = lease.option43;
  return true;
}

function renew(t: Topology, dev: Device) {
  if (!mediaConnected(t, dev)) {
    return ["", "Windows IP Configuration", "", `No operation can be performed on ${adapter(dev)} while it has its media disconnected.`];
  }
  if (!applyLease(t, dev)) {
    return [
      "",
      "Windows IP Configuration",
      "",
      `An error occurred while renewing interface ${adapter(dev)} : unable to contact your DHCP server. Request has timed out.`,
    ];
  }
  return ipconfig(t, dev, false);
}

function release(t: Topology, dev: Device) {
  const pc = dev.pc!;
  if (!pc.dhcp) {
    return ["", "Windows IP Configuration", "", "The operation failed as no adapter is in the state permissible for", "this operation."];
  }
  pc.ip = "";
  pc.mask = "";
  pc.gateway = "";
  pc.dhcpServer = undefined;
  return ipconfig(t, dev, false);
}

export function pcSubmit(t: Topology, dev: Device, line: string, now = 0) {
  if (dev.pending) {
    const pending = dev.pending;
    dev.pending = null;
    dev.screen.push(pending.prompt + (pending.secret ? "" : line));
    dev.screen.push(...(pending.handle(line) ?? []));
    return;
  }
  if (dev.pc!.role === "ap") {
    apSubmit(t, dev, line);
    return;
  }
  if (remoteOf(dev)) {
    remoteSubmit(t, dev, line, now);
    return;
  }
  dev.screen.push(PC_PROMPT + line);
  const trimmed = line.trim();
  if (!trimmed) return;

  const [command, ...args] = trimmed.split(/\s+/);
  const name = command.toLowerCase();
  let out: string[];
  // Remember what the student ran, so labs can check it ("ipconfig /all", "ping 192.168.1.1").
  dev.ran ??= [];
  dev.ran.push([name, ...args.map((arg) => arg.toLowerCase())].join(" ").slice(0, 200));
  if (dev.ran.length > 300) dev.ran.splice(0, dev.ran.length - 300);

  switch (name) {
    case "ipconfig": {
      const flag = (args[0] ?? "").toLowerCase();
      if (!flag) out = ipconfig(t, dev, false);
      else if (flag === "/all") out = ipconfig(t, dev, true);
      else if (flag === "/renew") out = renew(t, dev);
      else if (flag === "/release") out = release(t, dev); else out = ["", "Error: unrecognized or incomplete command line.", "", "USAGE:", "    ipconfig [/all | /release | /renew]"];
      break;
    }
    case "ping":
      out = windowsPing(t, dev, args);
      break;
    case "ssh":
      out = pcSsh(t, dev, args);
      break;
    case "telnet":
      out = pcTelnet(t, dev, args);
      break;
    case "curl":
      out = pcCurl(t, dev, args);
      break;
    case "nslookup":
      out = pcNslookup(t, dev, args);
      break;
    case "ftp":
      out = pcFtp(t, dev, args);
      break;
    case "tracert":
      out = tracert(t, dev, args.find((arg) => !arg.startsWith("-")));
      break;
    case "arp":
      out = arp(dev, args);
      break;
    case "hostname":
      out = [dev.pc!.hostname];
      break;
    case "getmac":
      out = [
        "",
        "Physical Address    Transport Name",
        "=================== ==========================================================",
        `${dashedMac(dev.pc!.mac).padEnd(20)}\\Device\\Tcpip_{7C1B6A3E-1F0B-4D8A-9C1E-0E5A9F3B2D11}`,
      ];
      break;
    case "netsh":
      out = netsh(t, dev, trimmed);
      break;
    case "ver":
      out = ["", "Microsoft Windows [Version 10.0.19045.4529]"];
      break;
    case "cls":
      dev.screen.length = 0;
      return;
    case "help":
      out = [
        "For more information on a specific command, type HELP command-name",
        "ARP            Displays and modifies the IP-to-Physical address translation tables.",
        "CLS            Clears the screen.",
        "CURL           Fetches a web page: curl http://10.1.1.10 (TCP 80) or https:// (TCP 443).",
        "FTP            Logs in to an FTP server in passive mode and lists its files: ftp 10.1.1.21.",
        "GETMAC         Displays the MAC address of each network adapter.",
        "HOSTNAME       Prints the name of the current host.",
        "IPCONFIG       Displays IP network configuration values.",
        "NETSH          Configures the IP address (netsh interface ip set address ...).",
        "NSLOOKUP       Asks a DNS server (UDP 53) for a name: nslookup www.example.com 10.1.1.53.",
        "PING           Sends ICMP echo requests to a network host.",
        "SSH            Opens an encrypted session to a router or switch: ssh admin@10.1.1.1 (or ssh -l admin 10.1.1.1).",
        "TELNET         Opens a Telnet session, or tests any TCP port: telnet 10.1.1.10 80.",
        "TRACERT        Traces the route to a network host.",
        "VER            Displays the Windows version.",
      ];
      break;
    default:
      out = [`'${command}' is not recognized as an internal or external command,`, "operable program or batch file."];
  }

  dev.screen.push(...out, "");
}
