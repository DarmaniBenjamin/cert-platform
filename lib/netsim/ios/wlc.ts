import type { Device, IosMode } from "../types";
import type { Ctx, Node, Param } from "./parser";
import {
  DEFAULT_POLICY,
  DEFAULT_TAG,
  apWlans,
  newWlan,
  radioMac,
  securityLabel,
  wirelessOf,
  type PolicyProfile,
  type PolicyTag,
  type WirelessState,
  type WlanConfig,
  type WlcState,
} from "../wireless";
import { type5 } from "../util";

/** Catalyst 9800 commands: WLANs, policy profiles, policy tags, AP tags and the show commands. */

const k = (kw: string, help: string, extra: Partial<Node> = {}): Node => ({ kw, help, ...extra });
const p = (param: Param, help: string, extra: Partial<Node> = {}): Node => ({ param, help, ...extra });
const WORD: Param = { type: "word" };
const LINE: Param = { type: "line" };
const IFACE: Param = { type: "iface" };
const num = (min: number, max: number): Param => ({ type: "num", min, max });
const MAC_RE = /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i;

const enter = (c: Ctx, mode: IosMode) => {
  c.s.mode = mode;
  c.s.ifSel = [];
};

/* ---------- WLANs ---------- */

function enterWlan(c: Ctx) {
  const w = wirelessOf(c.dev);
  const [profile, idText, ssid] = c.args;
  const existing = w.wlans.find((wlan) => wlan.profile === profile);
  if (!idText) {
    if (!existing) {
      c.out.push(`% WLAN ${profile} doesn't exist. Use: wlan <profile-name> <wlan-id> <ssid>`);
      return;
    }
  } else if (!existing) {
    const id = Number(idText);
    if (w.wlans.some((wlan) => wlan.id === id)) {
      c.out.push(`% WLAN ID ${id} is already in use`);
      return;
    }
    w.wlans.push(newWlan(profile, id, ssid ?? profile));
    w.wlans.sort((a, b) => a.id - b.id);
  } else if (Number(idText) !== existing.id) {
    c.out.push(`% WLAN ${profile} already exists with ID ${existing.id}`);
    return;
  } else if (ssid && ssid !== existing.ssid) {
    if (!existing.shutdown) {
      c.out.push("% WLAN needs to be disabled before changing the SSID.");
      return;
    }
    existing.ssid = ssid;
  }
  c.s.wlanSel = profile;
  enter(c, "config-wlan");
}

function removeWlan(c: Ctx) {
  const w = wirelessOf(c.dev);
  const profile = c.args[0];
  if (!w.wlans.some((wlan) => wlan.profile === profile)) {
    c.out.push(`% WLAN ${profile} doesn't exist`);
    return;
  }
  w.wlans = w.wlans.filter((wlan) => wlan.profile !== profile);
  for (const tag of w.tags) tag.maps = tag.maps.filter((map) => map.wlan !== profile);
}

function currentWlan(c: Ctx): WlanConfig {
  return wirelessOf(c.dev).wlans.find((wlan) => wlan.profile === c.s.wlanSel)!;
}

/** Security changes need the WLAN shut down first, as on a real 9800. */
function changeSecurity(c: Ctx, change: (wlan: WlanConfig) => void) {
  const wlan = currentWlan(c);
  if (!wlan.shutdown) {
    c.out.push("% WLAN needs to be disabled before performing this operation.");
    return;
  }
  change(wlan);
}

const toggle = (key: "wpa2" | "wpa3" | "akmDot1x" | "akmPsk" | "akmSae") => (c: Ctx) => changeSecurity(c, (wlan) => { wlan[key] = !c.neg; });

const wlanRoots: Node[] = [
  k("shutdown", "Shutdown the WLAN", {
    run: (c) => { currentWlan(c).shutdown = !c.neg; },
  }),
  k("broadcast-ssid", "Enable SSID broadcast", {
    run: (c) => { currentWlan(c).broadcast = !c.neg; },
  }),
  k("security", "Configures security for the WLAN", {
    children: [
      k("wpa", "Configures WPA/WPA2/WPA3 support", {
        run: (c) => changeSecurity(c, (wlan) => { wlan.wpa = !c.neg; }),
        children: [
          k("wpa2", "Enables WPA2 support", { run: toggle("wpa2") }),
          k("wpa3", "Enables WPA3 support", { run: toggle("wpa3") }),
          k("akm", "Configures Auth Key Management", {
            children: [
              k("dot1x", "Configures 802.1X support", { run: toggle("akmDot1x") }),
              k("psk", "Configures PSK support", { run: toggle("akmPsk") }),
              k("sae", "Configures SAE (WPA3-Personal) support", { run: toggle("akmSae") }),
            ],
          }),
          k("psk", "Configures the pre-shared key", {
            children: [
              k("set-key", "Configures the PSK", {
                runNo: (c) => changeSecurity(c, (wlan) => { wlan.psk = undefined; }),
                children: [
                  k("ascii", "PSK as an ASCII string", {
                    children: [
                      p(num(0, 8), "0 = unencrypted key follows, 8 = encrypted key follows", {
                        children: [
                          p(LINE, "The pre-shared key (8 to 63 characters)", {
                            run: (c) => {
                              const key = c.args[c.args.length - 1];
                              if (key.length < 8 || key.length > 63) {
                                c.out.push("% The PSK must be between 8 and 63 ASCII characters.");
                                return;
                              }
                              changeSecurity(c, (wlan) => { wlan.psk = c.neg ? undefined : key; });
                            },
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("pmf", "Configures Protected Management Frames (802.11w)", {
        runNo: (c) => changeSecurity(c, (wlan) => { wlan.pmf = "disabled"; }),
        children: [
          k("mandatory", "PMF required: clients must support it", { run: (c) => changeSecurity(c, (wlan) => { wlan.pmf = c.neg ? "disabled" : "mandatory"; }) }),
          k("optional", "PMF used by clients that support it", { run: (c) => changeSecurity(c, (wlan) => { wlan.pmf = c.neg ? "disabled" : "optional"; }) }),
        ],
      }),
    ],
  }),
];

/* ---------- policy profiles ---------- */

function enterPolicy(c: Ctx) {
  const w = wirelessOf(c.dev);
  const name = c.args[0];
  if (!w.policies.some((item) => item.name === name)) w.policies.push({ name, vlan: "default", shutdown: true });
  c.s.wpolSel = name;
  enter(c, "config-wireless-policy");
}

function currentPolicy(c: Ctx): PolicyProfile {
  return wirelessOf(c.dev).policies.find((item) => item.name === c.s.wpolSel)!;
}

const policyRoots: Node[] = [
  k("vlan", "VLAN name or VLAN ID clients are put in", {
    runNo: (c) => { currentPolicy(c).vlan = "default"; },
    children: [p(WORD, "VLAN name or ID", { run: (c) => { currentPolicy(c).vlan = c.neg ? "default" : c.args[0]; } })],
  }),
  k("shutdown", "Disable the policy profile", { run: (c) => { currentPolicy(c).shutdown = !c.neg; } }),
  k("description", "Policy profile description", {
    runNo: (c) => { currentPolicy(c).description = undefined; },
    children: [p(LINE, "Description", { run: (c) => { currentPolicy(c).description = c.neg ? undefined : c.args[0]; } })],
  }),
  k("central", "Central (controller) switching and DHCP", {
    children: [k("switching", "Switch client traffic at the controller", { run: () => undefined }), k("dhcp", "Central DHCP", { run: () => undefined })],
  }),
];

/* ---------- policy tags ---------- */

function enterTag(c: Ctx) {
  const w = wirelessOf(c.dev);
  const name = c.args[0];
  if (!w.tags.some((item) => item.name === name)) w.tags.push({ name, maps: [] });
  c.s.wtagSel = name;
  enter(c, "config-policy-tag");
}

function currentTag(c: Ctx): PolicyTag {
  return wirelessOf(c.dev).tags.find((item) => item.name === c.s.wtagSel)!;
}

const tagRoots: Node[] = [
  k("wlan", "Map a WLAN to a policy profile", {
    children: [
      p(WORD, "WLAN profile name", {
        children: [
          k("policy", "Policy profile", {
            children: [
              p(WORD, "Policy profile name", {
                run: (c) => {
                  const [wlan, policy] = c.args;
                  const tag = currentTag(c);
                  tag.maps = tag.maps.filter((map) => map.wlan !== wlan);
                  if (!c.neg) tag.maps.push({ wlan, policy });
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("description", "Policy tag description", {
    children: [p(LINE, "Description", { run: (c) => { currentTag(c).description = c.neg ? undefined : c.args[0]; } })],
  }),
];

/* ---------- AP tags ---------- */

function enterAp(c: Ctx) {
  const mac = c.args[0].toLowerCase();
  if (!MAC_RE.test(mac)) {
    c.out.push("% Invalid MAC address. Use the format H.H.H (for example 0060.2f84.4ab4).");
    return;
  }
  if (c.neg) {
    delete wirelessOf(c.dev).apTags[mac];
    return;
  }
  c.s.apSel = mac;
  enter(c, "config-ap-tag");
}

const apRoots: Node[] = [
  k("policy-tag", "Policy tag for this AP", {
    runNo: (c) => { delete wirelessOf(c.dev).apTags[c.s.apSel!]; },
    children: [
      p(WORD, "Policy tag name", {
        run: (c) => {
          const w = wirelessOf(c.dev);
          if (c.neg) delete w.apTags[c.s.apSel!];
          else w.apTags[c.s.apSel!] = c.args[0];
        },
      }),
    ],
  }),
  k("site-tag", "Site tag for this AP", { children: [p(WORD, "Site tag name", { run: () => undefined })] }),
  k("rf-tag", "RF tag for this AP", { children: [p(WORD, "RF tag name", { run: () => undefined })] }),
];

/* ---------- global ---------- */

export const wlcGlobalRoots: Node[] = [
  k("wlan", "Configure a WLAN", {
    only: "wlc",
    children: [
      p(WORD, "WLAN profile name", {
        run: enterWlan,
        runNo: removeWlan,
        children: [p(num(1, 4096), "WLAN ID", { run: enterWlan, children: [p(WORD, "SSID (network name)", { run: enterWlan })] })],
      }),
    ],
  }),
  k("wireless", "Wireless configuration", {
    only: "wlc",
    children: [
      k("profile", "Wireless profiles", {
        children: [k("policy", "Policy profile", { children: [p(WORD, "Policy profile name", { run: enterPolicy, runNo: (c) => removeNamed(c, "policies") })] })],
      }),
      k("tag", "Wireless tags", {
        children: [k("policy", "Policy tag", { children: [p(WORD, "Policy tag name", { run: enterTag, runNo: (c) => removeNamed(c, "tags") })] })],
      }),
      k("management", "Wireless management settings", {
        children: [
          k("interface", "The interface APs join and the GUI answers on", {
            runNo: (c) => { wirelessOf(c.dev).mgmt = undefined; },
            children: [
              p(IFACE, "Interface (usually a VLAN SVI)", {
                run: (c) => {
                  const w = wirelessOf(c.dev);
                  w.mgmt = c.neg ? undefined : c.args[0];
                },
              }),
            ],
          }),
        ],
      }),
      k("country", "Regulatory country", { children: [p(WORD, "Country code", { run: () => undefined })] }),
    ],
  }),
  k("ap", "Configure an access point's tags", {
    only: "wlc",
    children: [p(WORD, "AP Ethernet MAC address (H.H.H)", { run: enterAp, runNo: enterAp })],
  }),
];

function removeNamed(c: Ctx, list: "policies" | "tags") {
  const w = wirelessOf(c.dev);
  const name = c.args[0];
  if (name === DEFAULT_POLICY || name === DEFAULT_TAG) {
    c.out.push(`% ${name} can't be deleted`);
    return;
  }
  if (list === "policies") w.policies = w.policies.filter((item) => item.name !== name);
  else w.tags = w.tags.filter((item) => item.name !== name);
}

export const wlcTrees: Record<"config-wlan" | "config-wireless-policy" | "config-policy-tag" | "config-ap-tag", Node[]> = {
  "config-wlan": wlanRoots,
  "config-wireless-policy": policyRoots,
  "config-policy-tag": tagRoots,
  "config-ap-tag": apRoots,
};

/* ---------- show ---------- */

const pad = (text: string | number, width: number) => String(text).padEnd(width);
const wlcState = (dev: Device) => (dev.wireless?.kind === "wlc" ? dev.wireless : ({ kind: "wlc", aps: [], clients: [] } as WlcState));

export function showWlanSummary(dev: Device) {
  const w = wirelessOf(dev);
  const out = ["", `Number of WLANs: ${w.wlans.length}`, "", "ID   Profile Name                     SSID                             Status Security", "-".repeat(103)];
  for (const wlan of w.wlans) out.push(`${pad(wlan.id, 5)}${pad(wlan.profile, 33)}${pad(wlan.ssid, 33)}${pad(wlan.shutdown ? "DOWN" : "UP", 7)}${securityLabel(wlan)}`);
  out.push("");
  return out;
}

export function showWlanDetail(dev: Device, match: (wlan: WlanConfig) => boolean) {
  const wlan = wirelessOf(dev).wlans.find(match);
  if (!wlan) return ["% WLAN not found"];
  const yes = (value: boolean) => (value ? "Enabled" : "Disabled");
  return [
    "",
    `WLAN Profile Name     : ${wlan.profile}`,
    "================================================",
    `Identifier                                     : ${wlan.id}`,
    `Network Name (SSID)                            : ${wlan.ssid}`,
    `Status                                         : ${wlan.shutdown ? "Disabled" : "Enabled"}`,
    `Broadcast SSID                                 : ${yes(wlan.broadcast)}`,
    "Security",
    `    WPA2                                       : ${yes(wlan.wpa && wlan.wpa2)}`,
    `    WPA3                                       : ${yes(wlan.wpa && wlan.wpa3)}`,
    `    Auth Key Management`,
    `        802.1x                                 : ${yes(wlan.akmDot1x)}`,
    `        PSK                                    : ${yes(wlan.akmPsk)}`,
    `        SAE                                    : ${yes(wlan.akmSae)}`,
    `    PSK                                        : ${wlan.psk ? "Configured" : "Not configured"}`,
    `    PMF (802.11w)                              : ${wlan.pmf === "disabled" ? "Disabled" : wlan.pmf === "mandatory" ? "Required" : "Optional"}`,
    "",
  ];
}

export function showApSummary(dev: Device) {
  const aps = wlcState(dev).aps;
  const out = [
    "",
    `Number of APs: ${aps.length}`,
    "",
    "AP Name                          Slots AP Model             Ethernet MAC   Radio MAC      Location                          Country     IP Address                                 State",
    "-".repeat(184),
  ];
  for (const ap of aps) out.push(`${pad(ap.name, 33)}${pad(2, 6)}${pad("C9120AXI-B", 21)}${pad(ap.mac, 15)}${pad(radioMac(ap.mac), 15)}${pad("default location", 34)}${pad("US", 12)}${pad(ap.ip, 43)}Registered`);
  out.push("");
  return out;
}

export function showApTagSummary(dev: Device) {
  const aps = wlcState(dev).aps;
  const out = [
    "",
    `Number of APs: ${aps.length}`,
    "",
    "AP Name                           AP Mac           Site Tag Name                     Policy Tag Name                   RF Tag Name                       Misconfigured    Tag Source",
    "-".repeat(177),
  ];
  for (const ap of aps) {
    const served = apWlans(dev, ap.mac);
    const configured = !!wirelessOf(dev).apTags[ap.mac];
    out.push(`${pad(ap.name, 34)}${pad(ap.mac, 17)}${pad("default-site-tag", 34)}${pad(ap.tag, 34)}${pad("default-rf-tag", 34)}${pad(served.known ? "No" : "Yes", 17)}${configured ? "Static" : "Default"}`);
  }
  out.push("");
  return out;
}

export function showClientSummary(dev: Device) {
  const clients = wlcState(dev).clients;
  const out = ["", `Number of Clients: ${clients.length}`, "", "MAC Address    AP Name                                        Type ID   State             Protocol Method     Role", "-".repeat(121)];
  for (const client of clients) out.push(`${pad(client.mac, 15)}${pad(client.ap, 47)}${pad(`WLAN ${client.wlanId}`, 10)}${pad("Run", 18)}${pad("11ax(5)", 9)}${pad("None", 11)}Local`);
  out.push("");
  return out;
}

export function showPolicySummary(dev: Device) {
  const list = wirelessOf(dev).policies;
  const out = ["", `Number of Policy Profiles: ${list.length}`, "", "Profile Name                     Description                                       Status", "-".repeat(90)];
  for (const item of list) out.push(`${pad(item.name, 33)}${pad(item.description ?? "", 50)}${item.shutdown ? "DISABLED" : "ENABLED"}`);
  out.push("");
  return out;
}

export function showPolicyDetail(dev: Device, name: string) {
  const item = wirelessOf(dev).policies.find((policy) => policy.name === name);
  if (!item) return [`% Policy profile ${name} not found`];
  return ["", `Policy Profile Name                 : ${item.name}`, `Description                         : ${item.description ?? ""}`, `Status                              : ${item.shutdown ? "DISABLED" : "ENABLED"}`, `VLAN                                : ${item.vlan === "default" ? "1" : item.vlan}`, "Central Switching                   : ENABLED", ""];
}

export function showTagSummary(dev: Device) {
  const list = wirelessOf(dev).tags;
  const out = ["", `Number of Policy Tags: ${list.length}`, "", "Policy Tag Name                   Description", "-".repeat(72)];
  for (const item of list) out.push(`${pad(item.name, 34)}${item.description ?? ""}`);
  out.push("");
  return out;
}

export function showTagDetail(dev: Device, name: string) {
  const w = wirelessOf(dev);
  const tag = w.tags.find((item) => item.name === name);
  if (!tag) return [`% Policy tag ${name} not found`];
  const maps = name === DEFAULT_TAG && !tag.maps.length ? w.wlans.filter((wlan) => wlan.id <= 16).map((wlan) => ({ wlan: wlan.profile, policy: DEFAULT_POLICY })) : tag.maps;
  const out = ["", `Policy Tag Name : ${tag.name}`, `Description     : ${tag.description ?? ""}`, "", `Number of WLAN-POLICY maps: ${maps.length}`, "WLAN Profile Name                Policy Name", "-".repeat(66)];
  for (const map of maps) out.push(`${pad(map.wlan, 33)}${map.policy}`);
  out.push("");
  return out;
}

export function showWirelessSummary(dev: Device) {
  const state = wlcState(dev);
  const mgmt = wirelessOf(dev).mgmt;
  return ["", `Wireless management interface    : ${mgmt ?? "Not configured"}`, `Number of APs                    : ${state.aps.length}`, `Number of clients                : ${state.clients.length}`, `Number of WLANs                  : ${wirelessOf(dev).wlans.length}`, ""];
}

export const wlcShowNodes: Node[] = [
  k("wlan", "WLAN information", {
    only: "wlc",
    children: [
      k("summary", "Summary of all WLANs", { run: (c) => c.out.push(...showWlanSummary(c.dev)) }),
      k("name", "WLAN by profile name", { children: [p(WORD, "WLAN profile name", { run: (c) => c.out.push(...showWlanDetail(c.dev, (wlan) => wlan.profile === c.args[0])) })] }),
      k("id", "WLAN by ID", { children: [p(num(1, 4096), "WLAN ID", { run: (c) => c.out.push(...showWlanDetail(c.dev, (wlan) => wlan.id === Number(c.args[0]))) })] }),
    ],
  }),
  k("ap", "Access point information", {
    only: "wlc",
    children: [
      k("summary", "Summary of joined APs", { run: (c) => c.out.push(...showApSummary(c.dev)) }),
      k("tag", "AP tags", { children: [k("summary", "Tags of every joined AP", { run: (c) => c.out.push(...showApTagSummary(c.dev)) })] }),
    ],
  }),
  k("wireless", "Wireless information", {
    only: "wlc",
    run: (c) => c.out.push(...showWirelessSummary(c.dev)),
    children: [
      k("summary", "Wireless summary", { run: (c) => c.out.push(...showWirelessSummary(c.dev)) }),
      k("client", "Wireless clients", { children: [k("summary", "Summary of associated clients", { run: (c) => c.out.push(...showClientSummary(c.dev)) })] }),
      k("profile", "Wireless profiles", {
        children: [
          k("policy", "Policy profiles", {
            children: [
              k("summary", "All policy profiles", { run: (c) => c.out.push(...showPolicySummary(c.dev)) }),
              k("detailed", "One policy profile", { children: [p(WORD, "Policy profile name", { run: (c) => c.out.push(...showPolicyDetail(c.dev, c.args[0])) })] }),
            ],
          }),
        ],
      }),
      k("tag", "Wireless tags", {
        children: [
          k("policy", "Policy tags", {
            children: [
              k("summary", "All policy tags", { run: (c) => c.out.push(...showTagSummary(c.dev)) }),
              k("detailed", "One policy tag", { children: [p(WORD, "Policy tag name", { run: (c) => c.out.push(...showTagDetail(c.dev, c.args[0])) })] }),
            ],
          }),
        ],
      }),
    ],
  }),
];

/* ---------- running config ---------- */

export function wirelessConfigLines(dev: Device): string[] {
  const w = dev.ios?.cfg.wireless;
  if (!w) return [];
  const out: string[] = [];
  if (w.mgmt) out.push(`wireless management interface ${w.mgmt}`, "!");
  for (const policy of w.policies) {
    if (policy.name === DEFAULT_POLICY && policy.vlan === "default" && !policy.shutdown) continue;
    out.push(`wireless profile policy ${policy.name}`);
    if (policy.description) out.push(` description ${policy.description}`);
    if (policy.vlan !== "default") out.push(` vlan ${policy.vlan}`);
    out.push(policy.shutdown ? " shutdown" : " no shutdown");
  }
  for (const tag of w.tags) {
    if (tag.name === DEFAULT_TAG && !tag.maps.length) continue;
    out.push(`wireless tag policy ${tag.name}`);
    if (tag.description) out.push(` description ${tag.description}`);
    for (const map of tag.maps) out.push(` wlan ${map.wlan} policy ${map.policy}`);
  }
  for (const wlan of w.wlans) {
    out.push(`wlan ${wlan.profile} ${wlan.id} ${wlan.ssid}`);
    if (!wlan.broadcast) out.push(" no broadcast-ssid");
    if (!wlan.wpa) out.push(" no security wpa");
    else {
      if (!wlan.wpa2) out.push(" no security wpa wpa2");
      if (wlan.wpa3) out.push(" security wpa wpa3");
      if (!wlan.akmDot1x) out.push(" no security wpa akm dot1x");
      if (wlan.akmPsk) out.push(" security wpa akm psk");
      if (wlan.akmSae) out.push(" security wpa akm sae");
      if (wlan.psk) out.push(` security wpa psk set-key ascii 8 ${type5(wlan.psk).slice(3)}`);
    }
    if (wlan.pmf !== "disabled") out.push(` security pmf ${wlan.pmf}`);
    out.push(wlan.shutdown ? " shutdown" : " no shutdown");
  }
  for (const [mac, tag] of Object.entries(w.apTags)) out.push(`ap ${mac}`, ` policy-tag ${tag}`);
  if (out.length) out.push("!");
  return out;
}

export type { WirelessState };
