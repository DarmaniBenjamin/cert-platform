import type { Device, Topology } from "./types";
import { ping } from "./net";
import { isIp, noteProof } from "./util";

/**
 * A lightweight AP's console. Lightweight APs take their configuration from the controller,
 * so there is little to type here: just enough to see whether the AP has an address and
 * which controller (if any) it joined.
 */

export function apPrompt(dev: Device) {
  return `${dev.pc!.hostname}#`;
}

function capwapRcb(dev: Device) {
  const state = dev.wireless?.kind === "ap" ? dev.wireless : undefined;
  const joined = !!state?.joined;
  return [
    `AdminState                  : ADMIN_ENABLED`,
    `SwVer                       : 17.9.4.27`,
    `NumofSlots                  : 2`,
    `Name                        : ${dev.pc!.hostname}`,
    `Location                    : default location`,
    `MwarName                    : ${joined ? "WLC" : ""}`,
    `MwarApMgrIp                 : ${joined ? state!.wlcIp : "0.0.0.0"}`,
    `OperationState              : ${joined ? "UP" : "DISCOVERY"}`,
    `CAPWAP Path MTU             : 1485`,
    `ApMode                      : Local`,
    `ApSubMode                   : Not Configured`,
    ...(joined ? [`Policy Tag                  : ${state!.tag}`] : [`Discovery                   : ${state?.reason ?? "searching for a controller"}`]),
  ];
}

function ipBrief(dev: Device) {
  const pc = dev.pc!;
  const ip = pc.ip && !pc.ip.startsWith("169.254.") ? pc.ip : "unassigned";
  return [
    "Interface                  IP-Address      OK? Method Status                Protocol",
    `wired0                     ${ip.padEnd(16)}YES DHCP   up                    up`,
    "wifi0                      unassigned      YES unset  up                    up",
    "wifi1                      unassigned      YES unset  up                    up",
  ];
}

function apPing(t: Topology, dev: Device, host?: string) {
  if (!host || !isIp(host)) return ["% Bad IP address or host name"];
  const out = ["Type escape sequence to abort.", `Sending 5, 100-byte ICMP Echos to ${host}, timeout is 2 seconds:`];
  const results: string[] = [];
  for (let index = 0; index < 5; index++) results.push(ping(t, dev, host).ok ? "!" : ".");
  const good = results.filter((item) => item === "!").length;
  if (good) noteProof(dev, host);
  out.push(results.join(""), `Success rate is ${good * 20} percent (${good}/5)${good ? ", round-trip min/avg/max = 1/1/2 ms" : ""}`);
  return out;
}

export function apSubmit(t: Topology, dev: Device, line: string) {
  dev.screen.push(apPrompt(dev) + line);
  const text = line.trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return;
  dev.ran ??= [];
  dev.ran.push(text);
  let out: string[];
  if (/^sh(o(w)?)? cap(w(a(p)?)?)? cl(i(e(n(t)?)?)?)? rcb$/.test(text)) out = capwapRcb(dev);
  else if (/^sh(o(w)?)? ip int(e(r(f(a(c(e)?)?)?)?)?)? br(i(e(f)?)?)?$/.test(text)) out = ipBrief(dev);
  else if (/^sh(o(w)?)? ver(s(i(o(n)?)?)?)?$/.test(text)) out = ["Cisco AP Software, (ap1g7), C9120, RELEASE SOFTWARE", "Technical Support: http://www.cisco.com/techsupport", "", `${dev.pc!.hostname} uptime is 0 days, 1 hours, 12 minutes`, "cisco C9120AXI-B ARMv8 Processor rev 4 (v8l) with 1622692/1138624K bytes of memory.", `Base ethernet MAC Address            : ${dev.pc!.mac}`];
  else if (/^ping /.test(text)) out = apPing(t, dev, text.split(" ")[1]);
  else if (text === "?" || text === "help") out = ["Exec commands:", "  ping       Send echo messages", "  show       Show running system information", "", "show capwap client rcb       Controller join state", "show ip interface brief      The AP's address", "show version                 AP software"];
  else out = ["               ^", "% Invalid input detected at '^' marker. (Lightweight APs are configured from the controller.)"];
  dev.screen.push(...out, "");
}
