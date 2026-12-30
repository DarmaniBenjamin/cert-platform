import type {
  BgpNeighbor,
  Device,
  Iface,
  IosMode,
  IosSession,
  MstRegion,
} from "../types";
import {
  addPrefixEntry,
  removePrefixList,
  routeMapEntry,
  showPrefixLists,
  showRouteMaps,
} from "../policy";
import {
  ospf6RouterId,
  showIpv6Ospf,
  showIpv6OspfInterfaceBrief,
  showIpv6OspfNeighbor,
  showOspfDatabase,
} from "../ospf";
import {
  showBgp,
  showBgpNeighborRoutes,
  showBgpNeighbors,
  showBgpPrefix,
  showBgpSummary,
} from "../bgp";
import {
  findIface,
  ifState,
  isTrunk,
  l3Ifaces,
  physUp,
  ping,
  shortName,
  vlanExists,
  type IfState,
} from "../net";
import {
  hexMask,
  intToIp,
  ipToInt,
  isIp,
  compressVlans,
  maskToPrefix,
  networkOf,
  parseVlanList,
  prefixToMask,
  classfulPrefix,
  noteProof,
} from "../util";
import type { Ctx, Node, Param } from "./parser";
import { ifaceNumberRows, ifaceTypes, parseIfaceName } from "./parser";
import type { LineHelp } from "./acl-help";
import { defaultSwitchport, supportsIsl, trunkEncap } from "../catalog";
import {
  aclKind,
  addEntry,
  entryConfig,
  findAcl,
  parseEntry,
  showAccessLists,
} from "../acl";
import { aclHelp } from "./acl-help";
import { natConfig, showNatStatistics, showNatTranslations } from "../nat";
import {
  members,
  poName,
  showEtherchannelLoadBalance,
  showEtherchannelSummary,
  showInconsistentPorts,
  showMstRegion,
  showSpanningTree,
  showSpanningTreeMst,
  showSpanningTreeRoot,
  showSpanningTreeSummary,
} from "../l2proto";
import {
  format6,
  kindOf6,
  parse6,
  parsePrefix6,
  networkOf6,
  ping6,
  showIpv6Interface,
  showIpv6InterfaceBrief,
  showIpv6Neighbors,
  showIpv6Route,
} from "../ipv6";
import {
  showArpInspection,
  showArpInspectionInterfaces,
  showSnooping,
  showSnoopingBinding,
} from "../snooping";
import {
  SEVERITIES,
  ntpState,
  services,
  showLogging,
  showNtpAssociations,
  showNtpStatus,
  showSnmp,
  showSnmpCommunity,
} from "../services";
import {
  showIpOspf,
  showOspfInterface,
  showOspfInterfaceBrief,
  showOspfNeighbor,
  showStandby,
  showStandbyBrief,
} from "../l3proto";
import type { ChannelMode, Hsrp } from "../types";
import {
  defaultSecurity,
  showPortSecurity,
  showPortSecurityAddress,
  showPortSecurityInterface,
} from "../portsec";
import {
  ospfRouterId,
  showArp,
  showCdpNeighbors,
  showClock,
  showFlash,
  showInterface,
  showInterfacesStatus,
  showInterfacesDescription,
  showInterfacesTrunk,
  showIpIntBrief,
  showIpProtocols,
  showIpRoute,
  showRouteEntry,
  showMacTable,
  showMacCount,
  showMacAging,
  showCdp,
  showLldp,
  showLldpNeighbors,
  showSwitchport,
  showProtocols,
  showRunning,
  showRunningInterface,
  showSsh,
  showStartup,
  showUsers,
  showVersion,
  showVlan,
} from "./show";

import { wlcGlobalRoots, wlcShowNodes, wlcTrees } from "./wlc";

/* ---------- builders ---------- */

const k = (kw: string, help: string, extra: Partial<Node> = {}): Node => ({
  kw,
  help,
  ...extra,
});
const p = (param: Param, help: string, extra: Partial<Node> = {}): Node => ({
  param,
  help,
  ...extra,
});
const WORD: Param = { type: "word" };
const LINE: Param = { type: "line" };
const IP: Param = { type: "ip" };
const IFACE: Param = { type: "iface" };
const IPV6: Param = { type: "ipv6" };
const IPV6_PREFIX: Param = { type: "ipv6prefix" };
const num = (min: number, max: number): Param => ({ type: "num", min, max });

/* ---------- helpers ---------- */

function selected(c: Ctx): Iface[] {
  const list = c.s.ifSel
    .map((name) => findIface(c.dev, name))
    .filter((ifc): ifc is Iface => !!ifc);
  // Configuration applied to a port-channel is pushed down to its member ports.
  const out: Iface[] = [];
  for (const ifc of list) {
    out.push(ifc);
    if (ifc.kind === "portchannel") {
      for (const member of members(
        c.dev,
        Number(ifc.name.replace("Port-channel", "")),
      ))
        if (!out.includes(member)) out.push(member);
    }
  }
  return out;
}

const isRoutedL3 = selIs((ifc) => !ifc.switchport && ifc.kind !== "loopback");

const SP_COPY = [
  "mode",
  "accessVlan",
  "nativeVlan",
  "allowed",
  "nonegotiate",
  "encap",
] as const;

const AUTO_TRUNK_REJECTED =
  'Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.';

/* ---------- prefix lists ---------- */

function parsePrefix4(text: string) {
  const match = /^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/.exec(text);
  if (!match || !isIp(match[1]) || Number(match[2]) > 32) return null;
  return { network: match[1], len: Number(match[2]) };
}

type PlMode = "none" | "ge" | "le" | "gele";

function addPrefixLine(
  c: Ctx,
  action: "permit" | "deny",
  withSeq: boolean,
  mode: PlMode,
) {
  const base = withSeq ? 2 : 1;
  const name = c.args[0];
  const seq = withSeq ? Number(c.args[1]) : undefined;
  const prefix = parsePrefix4(c.args[base]);
  if (!prefix) {
    c.out.push(`% Invalid input detected at '^' marker.`);
    return;
  }
  const first =
    c.args[base + 1] !== undefined ? Number(c.args[base + 1]) : undefined;
  const second =
    c.args[base + 2] !== undefined ? Number(c.args[base + 2]) : undefined;
  const ge = mode === "ge" || mode === "gele" ? first : undefined;
  const le = mode === "le" ? first : mode === "gele" ? second : undefined;
  if (c.neg) {
    const list = c.cfg.prefixLists?.find((item) => item.name === name);
    if (!list) return;
    list.entries = list.entries.filter((entry) =>
      seq !== undefined
        ? entry.seq !== seq
        : !(
            entry.action === action &&
            entry.network === prefix.network &&
            entry.len === prefix.len &&
            entry.ge === ge &&
            entry.le === le
          ),
    );
    if (!list.entries.length)
      c.cfg.prefixLists = c.cfg.prefixLists!.filter((item) => item !== list);
    return;
  }
  const error = addPrefixEntry(c.cfg, name, {
    seq,
    action,
    network: prefix.network,
    len: prefix.len,
    ge,
    le,
  });
  if (error) c.out.push(error);
}

const prefixTail = (action: "permit" | "deny", withSeq: boolean) =>
  p(WORD, "IP prefix <network>/<length>, e.g., 35.0.0.0/8", {
    run: (c) => addPrefixLine(c, action, withSeq, "none"),
    children: [
      k("ge", "Minimum prefix length to be matched", {
        children: [
          p(num(1, 32), "Minimum prefix length", {
            run: (c) => addPrefixLine(c, action, withSeq, "ge"),
            children: [
              k("le", "Maximum prefix length to be matched", {
                children: [
                  p(num(1, 32), "Maximum prefix length", {
                    run: (c) => addPrefixLine(c, action, withSeq, "gele"),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("le", "Maximum prefix length to be matched", {
        children: [
          p(num(1, 32), "Maximum prefix length", {
            run: (c) => addPrefixLine(c, action, withSeq, "le"),
          }),
        ],
      }),
    ],
  });

const prefixActions = (withSeq: boolean) =>
  (["deny", "permit"] as const).map((action) =>
    k(
      action,
      action === "permit"
        ? "Specify packets to forward"
        : "Specify packets to reject",
      { children: [prefixTail(action, withSeq)] },
    ),
  );

const prefixListNode = k("prefix-list", "Build a prefix list", {
  only: "routing",
  children: [
    p(WORD, "Name of a prefix list", {
      runNo: (c) => removePrefixList(c.cfg, c.args[0]),
      children: [
        ...prefixActions(false),
        k("description", "Prefix-list specific description", {
          children: [
            p(LINE, "Up to 80 characters describing this prefix-list", {
              run: () => undefined,
            }),
          ],
        }),
        k("seq", "sequence number of an entry", {
          children: [
            p(num(1, 4294967294), "Sequence number", {
              runNo: (c) =>
                removePrefixList(c.cfg, c.args[0], Number(c.args[1])),
              children: prefixActions(true),
            }),
          ],
        }),
      ],
    }),
  ],
});

/* ---------- route maps ---------- */

function enterRouteMap(c: Ctx, action: "permit" | "deny", seq: number) {
  routeMapEntry(c.cfg, c.args[0], seq, action);
  c.s.rmSel = { name: c.args[0], seq };
  c.s.mode = "config-route-map";
}

function removeRouteMap(c: Ctx, seq?: number) {
  const map = c.cfg.routeMaps?.find((item) => item.name === c.args[0]);
  if (!map) return;
  if (seq !== undefined)
    map.entries = map.entries.filter((entry) => entry.seq !== seq);
  if (seq === undefined || !map.entries.length)
    c.cfg.routeMaps = c.cfg.routeMaps!.filter((item) => item !== map);
}

const routeMapNode = k(
  "route-map",
  "Create route-map or enter route-map command mode",
  {
    children: [
      p(WORD, "Route map tag", {
        run: (c) => enterRouteMap(c, "permit", 10),
        runNo: (c) => removeRouteMap(c),
        children: (["deny", "permit"] as const).map((action) =>
          k(
            action,
            action === "permit"
              ? "Route map permits set operations"
              : "Route map denies set operations",
            {
              run: (c) => enterRouteMap(c, action, 10),
              runNo: (c) => removeRouteMap(c, 10),
              children: [
                p(
                  num(0, 65535),
                  "Sequence to insert to/delete from existing route-map entry",
                  {
                    run: (c) => enterRouteMap(c, action, Number(c.args[1])),
                    runNo: (c) => removeRouteMap(c, Number(c.args[1])),
                  },
                ),
              ],
            },
          ),
        ),
      }),
    ],
  },
);

function currentRm(c: Ctx) {
  const sel = c.s.rmSel!;
  return c.cfg
    .routeMaps!.find((map) => map.name === sel.name)!
    .entries.find((entry) => entry.seq === sel.seq)!;
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

const routeMapRoots: Node[] = [
  k("description", "Route-map comment", {
    runNo: (c) => {
      currentRm(c).description = undefined;
    },
    children: [
      p(LINE, "Comment up to 100 characters", {
        run: (c) => {
          currentRm(c).description = c.neg ? undefined : c.args[0];
        },
      }),
    ],
  }),
  k("match", "Match values from routing table", {
    children: [
      k("ip", "IP specific information", {
        children: [
          k("address", "Match address of route or match packet", {
            runNo: (c) => {
              currentRm(c).matchAcl = undefined;
              currentRm(c).matchPrefix = undefined;
            },
            children: [
              k("prefix-list", "Match entries of prefix-lists", {
                runNo: (c) => {
                  currentRm(c).matchPrefix = undefined;
                },
                children: [
                  p(LINE, "IP prefix-list name", {
                    helpRows: [["WORD", "IP prefix-list name"]],
                    // A second match of the same type adds to the list (OR), as on IOS.
                    run: (c) => {
                      const entry = currentRm(c);
                      const list = words(c.args[0]);
                      entry.matchPrefix = c.neg
                        ? entry.matchPrefix?.filter(
                            (name) => !list.includes(name),
                          )
                        : [...new Set([...(entry.matchPrefix ?? []), ...list])];
                      if (!entry.matchPrefix?.length)
                        entry.matchPrefix = undefined;
                    },
                  }),
                ],
              }),
              p(LINE, "IP access-list number or name", {
                helpRows: [
                  ["<1-199>", "IP access-list number"],
                  ["<1300-2699>", "IP access-list number (expanded range)"],
                  ["WORD", "IP access-list name"],
                ],
                run: (c) => {
                  const entry = currentRm(c);
                  const list = words(c.args[0]);
                  entry.matchAcl = c.neg
                    ? entry.matchAcl?.filter((name) => !list.includes(name))
                    : [...new Set([...(entry.matchAcl ?? []), ...list])];
                  if (!entry.matchAcl?.length) entry.matchAcl = undefined;
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("set", "Set values in destination routing protocol", {
    children: [
      k("as-path", "Prepend string for a BGP AS-path attribute", {
        children: [
          k("prepend", "Prepend to the as-path", {
            runNo: (c) => {
              currentRm(c).setPrepend = undefined;
            },
            children: [
              p(LINE, "AS number", {
                helpRows: [["<1-4294967295>", "AS number"]],
                lineHelp: (_dev, _s, _args, list) =>
                  list.every((asn) => /^\d+$/.test(asn))
                    ? {
                        rows: [["<1-4294967295>", "AS number"]],
                        cr: list.length > 0,
                      }
                    : { bad: list.findIndex((asn) => !/^\d+$/.test(asn)) },
                run: (c) => {
                  if (c.neg) {
                    currentRm(c).setPrepend = undefined;
                    return;
                  }
                  const list = words(c.args[0]).map(Number);
                  if (
                    list.some(
                      (asn) =>
                        !Number.isInteger(asn) || asn < 1 || asn > 4294967295,
                    )
                  ) {
                    c.out.push("% Invalid input detected at '^' marker.");
                    return;
                  }
                  currentRm(c).setPrepend = list;
                },
              }),
            ],
          }),
        ],
      }),
      k("ip", "IP specific information", {
        children: [
          k("next-hop", "Next hop address", {
            runNo: (c) => {
              currentRm(c).setNextHop = undefined;
            },
            children: [
              p(LINE, "IP address of next hop", {
                helpRows: [["A.B.C.D", "IP address of next hop"]],
                run: (c) => {
                  if (c.neg) {
                    currentRm(c).setNextHop = undefined;
                    return;
                  }
                  const list = words(c.args[0]);
                  if (list.some((ip) => !isIp(ip))) {
                    c.out.push("% Invalid input detected at '^' marker.");
                    return;
                  }
                  currentRm(c).setNextHop = list;
                },
              }),
            ],
          }),
        ],
      }),
      k("local-preference", "BGP local preference path attribute", {
        runNo: (c) => {
          currentRm(c).setLocalPref = undefined;
        },
        children: [
          p(num(0, 4294967295), "Preference value", {
            run: (c) => {
              currentRm(c).setLocalPref = c.neg ? undefined : Number(c.args[0]);
            },
          }),
        ],
      }),
      k("metric", "Metric value for destination routing protocol", {
        runNo: (c) => {
          currentRm(c).setMed = undefined;
        },
        children: [
          p(
            num(0, 4294967295),
            "Metric value or Bandwidth in Kbits per second",
            {
              run: (c) => {
                currentRm(c).setMed = c.neg ? undefined : Number(c.args[0]);
              },
            },
          ),
        ],
      }),
      k("weight", "BGP weight for routing table", {
        runNo: (c) => {
          currentRm(c).setWeight = undefined;
        },
        children: [
          p(num(0, 65535), "Weight value", {
            run: (c) => {
              currentRm(c).setWeight = c.neg ? undefined : Number(c.args[0]);
            },
          }),
        ],
      }),
    ],
  }),
];

/* ---------- router bgp ---------- */

function currentBgp(c: Ctx) {
  return c.cfg.bgp!;
}

const routerBgpNode = k("bgp", "Border Gateway Protocol (BGP)", {
  children: [
    p(num(1, 4294967295), "Autonomous system number", {
      run: (c) => {
        const asn = Number(c.args[0]);
        if (c.cfg.bgp && c.cfg.bgp.asn !== asn) {
          c.out.push(`BGP is already running; AS is ${c.cfg.bgp.asn}`);
          return;
        }
        c.cfg.bgp ??= {
          asn,
          logNeighborChanges: true,
          neighbors: [],
          networks: [],
        };
        c.s.mode = "config-bgp";
      },
      runNo: (c) => {
        if (c.cfg.bgp?.asn === Number(c.args[0])) c.cfg.bgp = undefined;
      },
    }),
  ],
});

function withNeighbor(c: Ctx, change: (nbr: BgpNeighbor) => void) {
  const nbr = currentBgp(c).neighbors.find((item) => item.ip === c.args[0]);
  if (!nbr) {
    c.out.push("% Specify remote-as or peer-group commands first");
    return;
  }
  change(nbr);
}

function bgpNetwork(c: Ctx, mask: string) {
  if (maskToPrefix(mask) === null) {
    c.out.push("% Invalid network mask");
    return;
  }
  const bgp = currentBgp(c);
  const network = networkOf(c.args[0], mask);
  bgp.networks = bgp.networks.filter(
    (item) => !(item.network === network && item.mask === mask),
  );
  if (!c.neg) bgp.networks.push({ network, mask });
}

const directions = (
  help: [string, string],
  set: (nbr: BgpNeighbor, dir: "in" | "out", name: string | undefined) => void,
) =>
  (["in", "out"] as const).map((dir) =>
    k(dir, dir === "in" ? help[0] : help[1], {
      run: (c) =>
        withNeighbor(c, (nbr) => set(nbr, dir, c.neg ? undefined : c.args[1])),
    }),
  );

const bgpRoots: Node[] = [
  k("bgp", "BGP specific commands", {
    children: [
      k("log-neighbor-changes", "Log neighbor up/down and reset reason", {
        run: (c) => {
          currentBgp(c).logNeighborChanges = !c.neg;
        },
      }),
      k(
        "router-id",
        "Override configured router identifier (peers will reset)",
        {
          runNo: (c) => {
            currentBgp(c).routerId = undefined;
          },
          children: [
            p(IP, "Manually configured router identifier", {
              run: (c) => {
                currentBgp(c).routerId = c.neg ? undefined : c.args[0];
              },
            }),
          ],
        },
      ),
    ],
  }),
  k("neighbor", "Specify a neighbor router", {
    children: [
      p(IP, "Neighbor address", {
        runNo: (c) => {
          currentBgp(c).neighbors = currentBgp(c).neighbors.filter(
            (item) => item.ip !== c.args[0],
          );
        },
        children: [
          k("description", "Neighbor specific description", {
            runNo: (c) =>
              withNeighbor(c, (nbr) => {
                nbr.description = undefined;
              }),
            children: [
              p(LINE, "Up to 80 characters describing this neighbor", {
                run: (c) =>
                  withNeighbor(c, (nbr) => {
                    nbr.description = c.neg
                      ? undefined
                      : c.args[1].slice(0, 80);
                  }),
              }),
            ],
          }),
          k(
            "next-hop-self",
            "Disable the next hop calculation for this neighbor",
            {
              run: (c) =>
                withNeighbor(c, (nbr) => {
                  nbr.nextHopSelf = c.neg ? undefined : true;
                }),
            },
          ),
          k("prefix-list", "Filter updates to/from this neighbor", {
            children: [
              p(WORD, "Name of a prefix list", {
                children: directions(
                  ["Filter incoming updates", "Filter outgoing updates"],
                  (nbr, dir, name) => {
                    if (dir === "in") nbr.prefixListIn = name;
                    else nbr.prefixListOut = name;
                  },
                ),
              }),
            ],
          }),
          k("remote-as", "Specify a BGP neighbor", {
            children: [
              p(num(1, 4294967295), "AS of remote neighbor", {
                run: (c) => {
                  const bgp = currentBgp(c);
                  if (c.neg) {
                    bgp.neighbors = bgp.neighbors.filter(
                      (item) => item.ip !== c.args[0],
                    );
                    return;
                  }
                  if (
                    l3Ifaces(c.t, c.dev).some((ifc) => ifc.ip === c.args[0])
                  ) {
                    c.out.push(
                      `% Cannot configure the local system as neighbor`,
                    );
                    return;
                  }
                  const existing = bgp.neighbors.find(
                    (item) => item.ip === c.args[0],
                  );
                  if (existing) existing.remoteAs = Number(c.args[1]);
                  else
                    bgp.neighbors.push({
                      ip: c.args[0],
                      remoteAs: Number(c.args[1]),
                    });
                },
              }),
            ],
          }),
          k("route-map", "Apply route map to neighbor", {
            children: [
              p(WORD, "Name of route map", {
                children: directions(
                  [
                    "Apply map to incoming routes",
                    "Apply map to outbound routes",
                  ],
                  (nbr, dir, name) => {
                    if (dir === "in") nbr.routeMapIn = name;
                    else nbr.routeMapOut = name;
                  },
                ),
              }),
            ],
          }),
          k("shutdown", "Administratively shut down this neighbor", {
            run: (c) =>
              withNeighbor(c, (nbr) => {
                nbr.shutdown = c.neg ? undefined : true;
              }),
          }),
          k("weight", "Set default weight for routes from this neighbor", {
            runNo: (c) =>
              withNeighbor(c, (nbr) => {
                nbr.weight = undefined;
              }),
            children: [
              p(num(0, 65535), "default weight", {
                run: (c) =>
                  withNeighbor(c, (nbr) => {
                    nbr.weight = c.neg ? undefined : Number(c.args[1]);
                  }),
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("network", "Specify a network to announce via BGP", {
    children: [
      p(IP, "Network number", {
        run: (c) => bgpNetwork(c, prefixToMask(classfulPrefix(c.args[0]))),
        children: [
          k("mask", "Network mask", {
            children: [
              p(IP, "Network mask", { run: (c) => bgpNetwork(c, c.args[1]) }),
            ],
          }),
        ],
      }),
    ],
  }),
];

/* ---------- ipv6 router ospf (OSPFv3) ---------- */

function ensureOspf6(c: Ctx, pid: number) {
  c.cfg.ospf6 ??= [];
  if (c.cfg.ospf6.some((item) => item.pid === pid)) return;
  c.cfg.ospf6.push({ pid, passive: [] });
  if (ospf6RouterId(c.t, c.dev, pid) === "0.0.0.0")
    c.out.push(
      `%OSPFv3-4-NORTRID: OSPFv3 process ${pid} could not pick a router-id,`,
      "please configure manually",
    );
}

const ipv6RouterNode = k("router", "Enable an IPV6 routing process", {
  only: "routing",
  children: [
    k("ospf", "Open Shortest Path First (OSPF)", {
      children: [
        p(num(1, 65535), "Process ID", {
          run: (c) => {
            if (!c.cfg.ipv6Routing) {
              c.out.push("% IPv6 routing not enabled");
              return;
            }
            const pid = Number(c.args[0]);
            ensureOspf6(c, pid);
            c.s.ospf6Sel = pid;
            c.s.mode = "config-rtr6";
          },
          runNo: (c) => {
            const pid = Number(c.args[0]);
            c.cfg.ospf6 = (c.cfg.ospf6 ?? []).filter(
              (item) => item.pid !== pid,
            );
            for (const ifc of c.cfg.ifaces)
              if (ifc.ospf6?.pid === pid) ifc.ospf6 = undefined;
          },
        }),
      ],
    }),
  ],
});

const currentOspf6 = (c: Ctx) =>
  c.cfg.ospf6!.find((item) => item.pid === c.s.ospf6Sel)!;

const rtr6Roots: Node[] = [
  k("passive-interface", "Suppress routing updates on an interface", {
    children: [
      p(IFACE, "", {
        run: (c) => {
          const proc = currentOspf6(c);
          proc.passive = proc.passive.filter((name) => name !== c.args[0]);
          if (!c.neg) proc.passive.push(c.args[0]);
        },
      }),
    ],
  }),
  k("router-id", "router-id for this OSPF process", {
    runNo: (c) => {
      currentOspf6(c).routerId = undefined;
    },
    children: [
      p(IP, "OSPF router-id in IP address format", {
        run: (c) => {
          currentOspf6(c).routerId = c.neg ? undefined : c.args[0];
        },
      }),
    ],
  }),
];

const ipv6OspfIfNode = k("ospf", "OSPF interface commands", {
  only: "routing",
  children: [
    p(num(1, 65535), "Process ID", {
      children: [
        k("area", "Set the OSPF area ID", {
          children: [
            p(num(0, 4294967295), "OSPF area ID as a decimal value", {
              run: (c) => {
                if (c.neg) {
                  for (const ifc of selected(c)) ifc.ospf6 = undefined;
                  return;
                }
                if (!c.cfg.ipv6Routing) {
                  c.out.push("% IPv6 routing not enabled");
                  return;
                }
                ensureOspf6(c, Number(c.args[0]));
                for (const ifc of selected(c))
                  ifc.ospf6 = { pid: Number(c.args[0]), area: c.args[1] };
              },
            }),
          ],
        }),
      ],
    }),
    k("cost", "Interface cost", {
      runNo: (c) => {
        for (const ifc of selected(c)) ifc.ospf6Cost = undefined;
      },
      children: [
        p(num(1, 65535), "Cost", {
          run: (c) => {
            for (const ifc of selected(c))
              ifc.ospf6Cost = c.neg ? undefined : Number(c.args[0]);
          },
        }),
      ],
    }),
  ],
});

/* ---------- OSPF areas, summarization and filtering ---------- */

function setRange(c: Ctx, advertise: boolean) {
  const ospf = currentOspf(c);
  const [area, address, mask] = c.args;
  if (maskToPrefix(mask) === null) {
    c.out.push("% OSPF: Invalid mask");
    return;
  }
  const network = networkOf(address, mask);
  ospf.ranges = (ospf.ranges ?? []).filter(
    (item) =>
      !(
        item.area === area &&
        networkOf(item.network, item.mask) === network &&
        item.mask === mask
      ),
  );
  if (!c.neg) ospf.ranges.push({ area, network, mask, advertise });
  if (!ospf.ranges.length) ospf.ranges = undefined;
}

const ospfAreaNode = k("area", "OSPF area parameters", {
  children: [
    p(num(0, 4294967295), "OSPF area ID as a decimal value", {
      children: [
        k("filter-list", "Filter networks between OSPF areas", {
          children: [
            k("prefix", "Filter prefixes between OSPF areas", {
              children: [
                p(WORD, "Name of an IP prefix-list", {
                  children: (["in", "out"] as const).map((dir) =>
                    k(
                      dir,
                      dir === "in"
                        ? "Filter networks sent to this area"
                        : "Filter networks sent from this area",
                      {
                        run: (c) => {
                          const ospf = currentOspf(c);
                          ospf.filters = (ospf.filters ?? []).filter(
                            (item) =>
                              !(item.area === c.args[0] && item.dir === dir),
                          );
                          if (!c.neg)
                            ospf.filters.push({
                              area: c.args[0],
                              list: c.args[1],
                              dir,
                            });
                          if (!ospf.filters.length) ospf.filters = undefined;
                        },
                      },
                    ),
                  ),
                }),
              ],
            }),
          ],
        }),
        k(
          "range",
          "Summarize routes matching address/mask (border routers only)",
          {
            children: [
              p(IP, "IP address to match", {
                children: [
                  p(IP, "IP mask for address", {
                    run: (c) => setRange(c, true),
                    children: [
                      k("advertise", "Advertise this range (default)", {
                        run: (c) => setRange(c, true),
                      }),
                      k("not-advertise", "DoNotAdvertise this range", {
                        run: (c) => setRange(c, false),
                      }),
                    ],
                  }),
                ],
              }),
            ],
          },
        ),
      ],
    }),
  ],
});

const distributeListNode = k(
  "distribute-list",
  "Filter networks in routing updates",
  {
    children: [
      k("prefix", "Filter prefixes in routing updates", {
        children: [
          p(WORD, "Name of an IP prefix-list", {
            children: [
              k("in", "Filter incoming routing updates", {
                run: (c) => {
                  currentOspf(c).distributeIn = c.neg ? undefined : c.args[0];
                },
              }),
            ],
          }),
        ],
      }),
    ],
  },
);

/* ---------- show and clear ---------- */

function showIpPolicy(c: Ctx) {
  c.out.push("Interface      Route map");
  for (const ifc of c.cfg.ifaces)
    if (ifc.policy)
      c.out.push(`${shortName(ifc.name).padEnd(15)}${ifc.policy}`);
}

const showBgpNode = k("bgp", "BGP information", {
  only: "routing",
  run: (c) => c.out.push(...showBgp(c.t, c.dev)),
  children: [
    k("neighbors", "Detailed information on TCP and BGP neighbor connections", {
      run: (c) => c.out.push(...showBgpNeighbors(c.t, c.dev)),
      children: [
        p(IP, "Neighbor to display information about", {
          run: (c) => c.out.push(...showBgpNeighbors(c.t, c.dev, c.args[0])),
          children: [
            k(
              "advertised-routes",
              "Display the routes advertised to a BGP neighbor",
              {
                run: (c) =>
                  c.out.push(
                    ...showBgpNeighborRoutes(
                      c.t,
                      c.dev,
                      c.args[0],
                      "advertised",
                    ),
                  ),
              },
            ),
            k("routes", "Display routes learned from neighbor", {
              run: (c) =>
                c.out.push(
                  ...showBgpNeighborRoutes(c.t, c.dev, c.args[0], "routes"),
                ),
            }),
          ],
        }),
      ],
    }),
    k("summary", "Summary of BGP neighbor status", {
      run: (c) => c.out.push(...showBgpSummary(c.t, c.dev)),
    }),
    p(IP, "Network in the BGP routing table to display", {
      run: (c) => c.out.push(...showBgpPrefix(c.t, c.dev, c.args[0])),
    }),
  ],
});

const showPrefixListNode = k("prefix-list", "List IP prefix lists", {
  only: "routing",
  run: (c) => c.out.push(...showPrefixLists(c.cfg)),
  children: [
    p(WORD, "Name of a prefix list", {
      run: (c) => c.out.push(...showPrefixLists(c.cfg, c.args[0])),
    }),
  ],
});

const showOspfDatabaseNode = k("database", "Database summary", {
  run: (c) => c.out.push(...showOspfDatabase(c.dev)),
  children: (
    [
      ["external", "External link states"],
      ["network", "Network link states"],
      ["router", "Router link states"],
      ["summary", "Network summary link states"],
    ] as const
  ).map(([kw, help]) =>
    k(kw, help, { run: (c) => c.out.push(...showOspfDatabase(c.dev, kw)) }),
  ),
});

const showRouteMapNode = k("route-map", "route-map information", {
  only: "routing",
  run: (c) => c.out.push(...showRouteMaps(c.cfg, c.dev.pbrHits)),
  children: [
    p(WORD, "route-map name", {
      run: (c) => c.out.push(...showRouteMaps(c.cfg, c.dev.pbrHits, c.args[0])),
    }),
  ],
});

const showIpv6OspfNode = k("ospf", "OSPF information", {
  only: "routing",
  run: (c) => c.out.push(...showIpv6Ospf(c.t, c.dev)),
  children: [
    k("interface", "Interface information", {
      children: [
        k("brief", "Brief summary of OSPF interfaces", {
          run: (c) => c.out.push(...showIpv6OspfInterfaceBrief(c.t, c.dev)),
        }),
      ],
    }),
    k("neighbor", "Neighbor list", {
      run: (c) => c.out.push(...showIpv6OspfNeighbor(c.t, c.dev)),
    }),
  ],
});

function clearBgp(c: Ctx, soft: boolean) {
  if (!c.cfg.bgp) return;
  const target = c.args[0];
  if (target !== "*" && !isIp(target)) {
    c.out.push("% Invalid input detected at '^' marker.");
    return;
  }
  if (soft) return;
  const peers = (c.dev.bgp?.peers ?? []).filter(
    (peer) =>
      peer.state === "Established" && (target === "*" || peer.ip === target),
  );
  if (!c.cfg.bgp.logNeighborChanges) return;
  c.log(
    peers.flatMap((peer) => [
      `%BGP-5-ADJCHANGE: neighbor ${peer.ip} Down User reset`,
      `%BGP-5-ADJCHANGE: neighbor ${peer.ip} Up `,
    ]),
  );
}

const clearBgpNode = k("bgp", "Clear BGP connections", {
  children: [
    p(WORD, "Clear all peers (*) or a neighbor address", {
      run: (c) => clearBgp(c, false),
      children: [
        k("in", "Send route-refresh or use stored updates", {
          run: (c) => clearBgp(c, true),
        }),
        k("out", "Resend all outbound updates", {
          run: (c) => clearBgp(c, true),
        }),
        k("soft", "Soft reconfig inbound/outbound updates", {
          run: (c) => clearBgp(c, true),
          children: [
            k("in", "Soft reconfig inbound update", {
              run: (c) => clearBgp(c, true),
            }),
            k("out", "Soft reconfig outbound update", {
              run: (c) => clearBgp(c, true),
            }),
          ],
        }),
      ],
    }),
  ],
});

function leaveChannelGroup(c: Ctx) {
  changeState(c, () => {
    for (const ifc of selected(c)) ifc.channel = undefined;
    for (const ifc of selected(c)) ifc.chFlag = undefined;
  });
}

function channelGroup(c: Ctx, mode: ChannelMode) {
  const group = Number(c.args[0]);
  const name = poName(group);
  changeState(c, () => {
    for (const ifc of c.s.ifSel
      .map((item) => findIface(c.dev, item))
      .filter((item): item is Iface => !!item)) {
      if (ifc.kind !== "ethernet" || !ifc.switchport) continue;
      const existingMembers = members(c.dev, group).filter(
        (item) => item !== ifc,
      );
      const proto = (m: ChannelMode) =>
        m === "active" || m === "passive" ? "lacp" : m === "on" ? "on" : "pagp";
      if (
        existingMembers.length &&
        proto(existingMembers[0].channel!.mode) !== proto(mode)
      ) {
        c.out.push(
          `Command rejected (${name}, ${ifc.name}): Invalid etherchnl mode`,
        );
        continue;
      }
      let po = findIface(c.dev, name);
      if (!po) {
        c.out.push(
          `Creating a port-channel interface ${name.replace("Port-channel", "Port-channel ")}`,
          "",
        );
        const sp = { ...defaultSwitchport() };
        for (const key of SP_COPY)
          (sp as unknown as Record<string, unknown>)[key] = ifc.switchport[key];
        po = {
          name,
          kind: "portchannel",
          mac:
            c.cfg.ifaces.find((item) => item.kind === "svi")?.mac ??
            "000a.415b.7c01",
          hardware: "EtherChannel",
          bandwidth: ifc.bandwidth,
          shutdown: false,
          method: "unset",
          duplex: "auto",
          speed: "auto",
          switchport: sp,
        };
        c.cfg.ifaces.push(po);
        c.cfg.ifaces.sort(ifaceOrder);
      } else if (po.switchport) {
        for (const key of SP_COPY)
          (ifc.switchport as unknown as Record<string, unknown>)[key] =
            po.switchport[key];
      }
      ifc.channel = { group, mode };
    }
  });
}

function hsrpGroup(
  c: Ctx,
  group: number,
  change: (h: Hsrp, ifc: Iface) => void,
) {
  for (const ifc of selected(c)) {
    ifc.hsrp ??= [];
    let h = ifc.hsrp.find((item) => item.group === group);
    if (!h) {
      h = { group, priority: 100, preempt: false };
      ifc.hsrp.push(h);
      ifc.hsrp.sort((a, b) => a.group - b.group);
    }
    change(h, ifc);
  }
}

function hsrpNodes(group: (c: Ctx) => number): Node[] {
  return [
    k("ip", "Enable HSRP and set the virtual IP address", {
      runNo: (c) =>
        hsrpGroup(c, group(c), (h) => {
          h.ip = undefined;
        }),
      children: [
        p(IP, "Virtual IP address", {
          run: (c) =>
            hsrpGroup(c, group(c), (h, ifc) => {
              const vip = c.args[c.args.length - 1];
              if (
                ifc.ip &&
                ifc.mask &&
                networkOf(vip, ifc.mask) !== networkOf(ifc.ip, ifc.mask)
              ) {
                c.out.push(
                  `% Address ${vip} in group ${h.group} does not match the interface subnet`,
                );
                return;
              }
              h.ip = c.neg ? undefined : vip;
            }),
        }),
      ],
    }),
    k("preempt", "Overthrow lower priority Active routers", {
      run: (c) =>
        hsrpGroup(c, group(c), (h) => {
          h.preempt = !c.neg;
        }),
    }),
    k("priority", "Priority level", {
      runNo: (c) =>
        hsrpGroup(c, group(c), (h) => {
          h.priority = 100;
        }),
      children: [
        p(num(0, 255), "Priority value", {
          run: (c) =>
            hsrpGroup(c, group(c), (h) => {
              h.priority = c.neg ? 100 : Number(c.args[c.args.length - 1]);
            }),
        }),
      ],
    }),
  ];
}

function stpVlans(c: Ctx) {
  const list = parseVlanList(c.args[0]);
  if (!list || list.some((vlan) => vlan < 1 || vlan > 4094)) {
    c.out.push("% Invalid VLAN list");
    return null;
  }
  return list;
}

function setBridgePriority(c: Ctx, value: number | "primary" | "secondary") {
  const vlans = stpVlans(c);
  if (!vlans) return;
  c.cfg.stpPriority ??= {};
  for (const vlan of vlans) {
    if (c.neg) {
      delete c.cfg.stpPriority[vlan];
      continue;
    }
    let priority: number;
    if (value === "secondary") priority = 28672;
    else if (value === "primary") {
      const record = c.dev.stp?.[vlan];
      const rootPriority =
        record && record.rootMac !== record.mac
          ? record.rootPriority - vlan
          : 32768;
      priority =
        rootPriority > 24576 ? 24576 : Math.max(0, rootPriority - 4096);
    } else priority = value;
    c.cfg.stpPriority[vlan] = priority;
  }
}

/** "0", "1,2" or "1-3": MST instance numbers (0-4094). */
function mstInstances(c: Ctx, text: string) {
  const list: number[] = [];
  for (const part of text.split(",")) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    const low = match ? Number(match[1]) : NaN;
    const high = match?.[2] ? Number(match[2]) : low;
    if (!match || low > high || high > 4094) {
      c.out.push("% Invalid MST instance list");
      return null;
    }
    for (let id = low; id <= high; id++) list.push(id);
  }
  return list;
}

function setMstPriority(c: Ctx, value: number | "primary" | "secondary") {
  const list = mstInstances(c, c.args[0]);
  if (!list) return;
  c.cfg.mstPriority ??= {};
  for (const id of list) {
    if (c.neg || value === 32768) {
      delete c.cfg.mstPriority[id];
      continue;
    }
    let priority: number;
    if (value === "secondary") priority = 28672;
    else if (value === "primary") {
      // The current root of this instance, as seen on any VLAN that follows it.
      const record = Object.values(c.dev.stp ?? {}).find(
        (item) => (item.instance ?? 0) === id,
      );
      const rootPriority =
        record && record.rootMac !== record.mac
          ? record.rootPriority - id
          : 32768;
      priority =
        rootPriority > 24576 ? 24576 : Math.max(0, rootPriority - 4096);
    } else priority = value;
    c.cfg.mstPriority[id] = priority;
  }
}

/** spanning-tree vlan <list> cost <n> on a switchport (PVST+ / Rapid PVST+). */
function setPortVlanCost(c: Ctx, value: number | undefined) {
  const list = parseVlanList(c.args[0]);
  if (!list) {
    c.out.push("% Invalid input detected.");
    return;
  }
  for (const ifc of selected(c)) {
    const map = (ifc.switchport!.vlanCost ??= {});
    for (const id of list) {
      if (c.neg || value === undefined) delete map[id];
      else map[id] = value;
    }
    if (!Object.keys(map).length) ifc.switchport!.vlanCost = undefined;
  }
}

function setPortMst(
  c: Ctx,
  key: "mstCost" | "mstPriority",
  value: number | undefined,
) {
  const list = mstInstances(c, c.args[0]);
  if (!list) return;
  for (const ifc of selected(c)) {
    const map = (ifc.switchport![key] ??= {});
    for (const id of list) {
      if (c.neg || value === undefined) delete map[id];
      else map[id] = value;
    }
    if (!Object.keys(map).length) ifc.switchport![key] = undefined;
  }
}

const emptyRegion = (): MstRegion => ({ name: "", revision: 0, instances: {} });
const copyRegion = (region: MstRegion | undefined): MstRegion =>
  JSON.parse(JSON.stringify(region ?? emptyRegion()));

function enterMstConfig(c: Ctx) {
  c.s.mstEdit = copyRegion(c.cfg.mst);
  c.s.mode = "config-mst";
}

/** Leaving the MST submode applies the edited region (exit or end); abort throws it away. */
function applyMstEdit(c: Ctx) {
  if (c.s.mstEdit) {
    const edit = c.s.mstEdit;
    for (const [id, vlans] of Object.entries(edit.instances))
      if (!vlans.length) delete edit.instances[Number(id)];
    c.cfg.mst =
      edit.name || edit.revision || Object.keys(edit.instances).length
        ? edit
        : undefined;
  }
  c.s.mstEdit = undefined;
}

const bridgePriorityNode = (run: (c: Ctx, value: number) => void) =>
  p(num(0, 61440), "bridge priority in increments of 4096", {
    run: (c) => {
      const value = Number(c.args[1]);
      if (value % 4096) {
        c.out.push(
          "% Bridge Priority must be in increments of 4096.",
          "% Allowed values are:",
          "  0     4096  8192  12288 16384 20480 24576 28672",
          "  32768 36864 40960 45056 49152 53248 57344 61440",
        );
        return;
      }
      run(c, value);
    },
  });

function selIs(test: (ifc: Iface) => boolean) {
  return (dev: Device, s: IosSession) => {
    const ifaces = s.ifSel.map((name) => findIface(dev, name));
    return ifaces.length > 0 && ifaces.every((ifc) => !!ifc && test(ifc));
  };
}

const isL3 = selIs((ifc) => !ifc.switchport);
const isSwitchport = selIs((ifc) => !!ifc.switchport);
const isEthernet = selIs((ifc) => ifc.kind === "ethernet");
const isGig = selIs(
  (ifc) => ifc.kind === "ethernet" && ifc.name.startsWith("Gigabit"),
);

type Snapshot = Map<string, IfState>;

function snapshot(c: Ctx): Snapshot {
  const map: Snapshot = new Map();
  for (const dev of Object.values(c.t.devices)) {
    for (const ifc of dev.ios?.cfg.ifaces ?? [])
      map.set(`${dev.id}|${ifc.name}`, ifState(c.t, dev, ifc));
  }
  return map;
}

/** Emit %LINK / %LINEPROTO messages for every interface whose state changed. */
function emitChanges(c: Ctx, before: Snapshot) {
  for (const dev of Object.values(c.t.devices)) {
    const lines: string[] = [];
    for (const ifc of dev.ios?.cfg.ifaces ?? []) {
      const old = before.get(`${dev.id}|${ifc.name}`) ?? {
        status: "down",
        protocol: "down",
      };
      const now = ifState(c.t, dev, ifc);
      const proto = `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to ${now.protocol}`;

      if (old.status !== now.status) {
        if (now.status === "administratively down") {
          lines.push(
            `%LINK-5-CHANGED: Interface ${ifc.name}, changed state to administratively down`,
          );
        } else {
          lines.push(
            `%LINK-3-UPDOWN: Interface ${ifc.name}, changed state to ${now.status}`,
          );
        }
      }
      if (old.protocol !== now.protocol) lines.push(proto);
    }
    if (!lines.length) continue;
    if (dev.id === c.dev.id) c.log(lines);
    else c.notify(dev.id, lines);
  }
}

function changeState(c: Ctx, mutate: () => void) {
  const before = snapshot(c);
  mutate();
  emitChanges(c, before);
}

function defaultHostname(c: Ctx) {
  return c.dev.kind === "router" ? "Router" : "Switch";
}

function vlanName(id: number) {
  return `VLAN${String(id).padStart(4, "0")}`;
}

function ensureVlan(c: Ctx, id: number) {
  if (!vlanExists(c.dev, id)) {
    c.cfg.vlans.push({ id, name: vlanName(id) });
    c.cfg.vlans.sort((a, b) => a.id - b.id);
  }
}

function broadcastOf(ip: string, mask: string) {
  return intToIp((ipToInt(networkOf(ip, mask)) | (~ipToInt(mask) >>> 0)) >>> 0);
}

function overlaps(aIp: string, aMask: string, bIp: string, bMask: string) {
  const mask = ipToInt(aMask) & ipToInt(bMask);
  return (ipToInt(aIp) & mask) >>> 0 === (ipToInt(bIp) & mask) >>> 0;
}

function lineNumbers(c: Ctx) {
  if (c.s.lineSel === "con") return [0];
  const start = c.dev.kind === "router" ? 2 : 1;
  return Array.from({ length: c.cfg.vtyLast + 1 }, (_, index) => start + index);
}

function currentLine(c: Ctx) {
  return c.s.lineSel === "con" ? c.cfg.con : c.cfg.vty;
}

function currentOspf(c: Ctx) {
  return c.cfg.ospf.find((item) => item.pid === c.s.ospfSel)!;
}

/* ---------- ping / traceroute ---------- */

function unknownHost(c: Ctx, host: string) {
  if (c.cfg.domainLookup)
    c.out.push(`Translating "${host}"...domain server (255.255.255.255)`);
  c.out.push("% Unrecognized host or address, or protocol not running.", "");
}

function iosPing6(c: Ctx, target: string) {
  const dst = parse6(target)!;
  const shown = format6(dst, true);
  c.out.push(
    "Type escape sequence to abort.",
    `Sending 5, 100-byte ICMP Echos to ${shown}, timeout is 2 seconds:`,
  );
  if (kindOf6(dst) === "link-local") {
    c.out.push(
      "% Link-local destination requires an output interface (not supported in this lab)",
      "",
    );
    return;
  }
  const result = ping6(c.t, c.dev, dst);
  if (result.reason === "noroute") {
    c.out.splice(c.out.length - 2, 2, "% No valid route for destination", "");
    return;
  }
  if (result.ok) {
    noteProof(c.dev, format6(dst));
    c.out.push(
      result.ndMiss ? ".!!!!" : "!!!!!",
      `Success rate is ${result.ndMiss ? "80 percent (4/5)" : "100 percent (5/5)"}, round-trip min/avg/max = 0/0/1 ms`,
      "",
    );
  } else {
    c.out.push(".....", "Success rate is 0 percent (0/5)", "");
  }
}

/** repeat, size and source after the address, in any order (depth = how many more may follow). */
function pingOptionNodes(depth: number): Node[] {
  if (!depth) return [];
  const next = pingOptionNodes(depth - 1);
  return [
    k("repeat", "specify repeat count", {
      children: [
        p(num(1, 2147483647), "Repeat count", { run: iosPing, children: next }),
      ],
    }),
    k("size", "specify datagram size", {
      children: [
        p(num(36, 18024), "Datagram size", { run: iosPing, children: next }),
      ],
    }),
    k("source", "specify source address or name", {
      children: [
        p(IP, "Source address", { run: iosPing, children: next }),
        p(IFACE, "Source interface", { run: iosPing, children: next }),
      ],
    }),
  ];
}

/** The options of an extended ping typed on one line: ping <ip> [repeat n] [size n] [source <if|ip>]. */
function pingOptions(c: Ctx) {
  const words = c.line.trim().split(/\s+/).slice(2);
  let repeat = 5;
  let size = 100;
  for (let i = 0; i < words.length - 1; i++) {
    const word = words[i].toLowerCase();
    if (word.length >= 1 && "repeat".startsWith(word))
      repeat = Number(words[++i]) || repeat;
    else if (word.length >= 2 && "size".startsWith(word))
      size = Number(words[++i]) || size;
  }
  // The source is the one option value that isn't a number (an interface name or an address).
  const source = c.args.slice(1).find((value) => !/^\d+$/.test(value));
  return { repeat, size, source };
}

function iosPing(c: Ctx) {
  const target = c.args[0];
  if (parse6(target) !== null) return iosPing6(c, target);
  if (!isIp(target)) return unknownHost(c, target);

  const { repeat, size, source } = pingOptions(c);
  let sourceIp: string | undefined;
  if (source) {
    sourceIp = isIp(source)
      ? source
      : (findIface(c.dev, source)?.ip ?? undefined);
    const owned =
      sourceIp && l3Ifaces(c.t, c.dev).some((ifc) => ifc.ip === sourceIp);
    if (!owned) {
      c.out.push(
        `% Invalid source${isIp(source) ? " address" : " interface"} - ${isIp(source) ? "IP not configured on any interface" : "no IP address"}`,
        "",
      );
      return;
    }
  }

  const result = ping(c.t, c.dev, target, sourceIp);
  c.out.push(
    "Type escape sequence to abort.",
    `Sending ${repeat}, ${size}-byte ICMP Echos to ${target}, timeout is 2 seconds:`,
  );
  if (sourceIp) c.out.push(`Packet sent with a source address of ${sourceIp} `);

  // Lines of up to 70 marks, as IOS prints them.
  const marks = (pattern: string) => {
    for (let i = 0; i < pattern.length; i += 70)
      c.out.push(pattern.slice(i, i + 70));
  };
  if (result.ok) {
    noteProof(c.dev, target);
    const got = result.arpMiss ? repeat - 1 : repeat;
    marks((result.arpMiss ? "." : "!") + "!".repeat(repeat - 1));
    c.out.push(
      `Success rate is ${Math.floor((got * 100) / repeat)} percent (${got}/${repeat}), round-trip min/avg/max = 0/0/1 ms`,
      "",
    );
  } else if (result.reason === "acl") {
    marks(
      Array.from({ length: repeat }, (_, i) => (i % 2 === 0 ? "U" : ".")).join(
        "",
      ),
    );
    c.out.push(`Success rate is 0 percent (0/${repeat})`, "");
  } else {
    marks(".".repeat(repeat));
    c.out.push(`Success rate is 0 percent (0/${repeat})`, "");
  }
}

function iosTraceroute(c: Ctx) {
  const target = c.args[0];
  if (parse6(target) !== null) {
    const dst = parse6(target)!;
    const result = ping6(c.t, c.dev, dst);
    c.out.push(
      "Type escape sequence to abort.",
      `Tracing the route to ${format6(dst, true)}`,
      "",
    );
    result.hops.forEach((hop, index) =>
      c.out.push(
        `  ${index + 1} ${parse6(hop) !== null ? format6(parse6(hop)!, true) : hop} 0 msec 0 msec 0 msec`,
      ),
    );
    if (result.ok) noteProof(c.dev, format6(dst));
    if (!result.ok)
      for (let hop = result.hops.length + 1; hop <= 30; hop++)
        c.out.push(`  ${hop}  *  *  *`);
    c.out.push("");
    return;
  }
  if (!isIp(target)) return unknownHost(c, target);

  const result = ping(c.t, c.dev, target);
  c.out.push(
    "Type escape sequence to abort.",
    `Tracing the route to ${target}`,
    "VRF info: (vrf in name/id, vrf out name/id)",
  );
  result.hops.forEach((hop, index) =>
    c.out.push(`  ${index + 1} ${hop} 0 msec 0 msec 0 msec`),
  );
  if (result.ok) noteProof(c.dev, target);

  if (!result.ok) {
    for (let hop = result.hops.length + 1; hop <= 30; hop++)
      c.out.push(`  ${hop}  *    *    *    `);
  }
  c.out.push("");
}

/* ---------- exec ---------- */

function enterEnable(c: Ctx) {
  if (c.s.mode !== "user") return;
  const secret = c.cfg.enableSecret ?? c.cfg.enablePassword;
  if (!secret && c.s.vty) {
    c.out.push("% No password set", "");
    return;
  }
  if (!secret) {
    c.s.mode = "priv";
    return;
  }

  let attempts = 0;
  const askPassword = () =>
    c.ask({
      prompt: "Password: ",
      secret: true,
      handle: (input) => {
        if (input === secret) {
          c.s.mode = "priv";
          return [];
        }
        attempts++;
        if (attempts >= 3) return ["% Bad secrets", ""];
        askPassword();
        return [];
      },
    });
  askPassword();
}

function enterConfig(c: Ctx) {
  c.s.mode = "config";
  c.out.push("Enter configuration commands, one per line.  End with CNTL/Z.");
}

function saveConfig(c: Ctx) {
  c.save();
  return ["Building configuration...", "[OK]"];
}

function eraseStartup(c: Ctx) {
  c.ask({
    prompt:
      "Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]",
    handle: (input) => {
      if (input && !/^y/i.test(input)) return [];
      c.ios.startup = null;
      return [
        "[OK]",
        "Erase of nvram: complete",
        "%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram",
      ];
    },
  });
}

function reload(c: Ctx) {
  const confirm = () =>
    c.ask({
      prompt: "Proceed with reload? [confirm]",
      handle: (input) => {
        if (input && !/^y/i.test(input)) return [];
        c.reload();
        return [];
      },
    });

  if (!c.dirty()) {
    confirm();
    return;
  }

  const askSave = () =>
    c.ask({
      prompt: "System configuration has been modified. Save? [yes/no]: ",
      handle: (input) => {
        if (/^y(es?)?$/i.test(input.trim())) {
          const lines = saveConfig(c);
          confirm();
          return lines;
        }
        if (/^no?$/i.test(input.trim())) {
          confirm();
          return [];
        }
        askSave();
        return ["% Please answer 'yes' or 'no'."];
      },
    });
  askSave();
}

function showIpInterface(c: Ctx, only?: string) {
  const wanted = only ? findIface(c.dev, only)?.name : undefined;
  if (only && !wanted) {
    c.out.push("% Invalid input detected at '^' marker.");
    return;
  }
  for (const ifc of c.cfg.ifaces) {
    if (wanted && ifc.name !== wanted) continue;
    const state = ifState(c.t, c.dev, ifc);
    c.out.push(
      `${ifc.name} is ${state.status}, line protocol is ${state.protocol}`,
    );
    if (!ifc.ip || !ifc.mask) {
      c.out.push("  Internet protocol processing disabled");
      continue;
    }
    c.out.push(
      `  Internet address is ${ifc.ip}/${maskToPrefix(ifc.mask)}`,
      "  Broadcast address is 255.255.255.255",
      "  Address determined by setup command",
      "  MTU is 1500 bytes",
      ...(ifc.helpers?.length
        ? [
            `  Helper address${ifc.helpers.length > 1 ? "es are" : " is"} ${ifc.helpers.join(", ")}`,
          ]
        : ["  Helper address is not set"]),
      "  Directed broadcast forwarding is disabled",
      `  Outgoing access list is ${ifc.aclOut ?? "not set"}`,
      `  Inbound  access list is ${ifc.aclIn ?? "not set"}`,
      "  Proxy ARP is enabled",
      "  Security level is default",
      "  Split horizon is enabled",
      "  ICMP redirects are always sent",
      "  ICMP unreachables are always sent",
      "  ICMP mask replies are never sent",
      "  IP fast switching is disabled",
      "  IP fast switching on the same interface is disabled",
      "  IP Flow switching is disabled",
      "  IP CEF switching is enabled",
    );
  }
}

const showNode: Node = k("show", "Show running system information", {
  children: [
    k("access-lists", "List access lists", {
      only: "routing",
      run: (c) => c.out.push(...showAccessLists(c.cfg)),
      children: [
        p(WORD, "ACL name or number", {
          run: (c) => c.out.push(...showAccessLists(c.cfg, c.args[0])),
        }),
      ],
    }),
    k("arp", "ARP table", { run: (c) => c.out.push(...showArp(c.t, c.dev)) }),
    k("cdp", "CDP information", {
      run: (c) => c.out.push(...showCdp(c.dev)),
      children: [
        k("entry", "Information for specific neighbor entry", {
          children: [
            p(WORD, "Name of CDP neighbor entry, * for all", {
              run: (c) => {
                const all = showCdpNeighbors(c.t, c.dev, true);
                if (all[0]?.startsWith("%")) return void c.out.push(...all);
                const blocks: string[][] = [];
                for (const line of all) {
                  if (line.startsWith("Device ID:")) blocks.push([]);
                  blocks[blocks.length - 1]?.push(line);
                }
                const name = c.args[0];
                const match = blocks.filter(
                  (block) =>
                    name === "*" ||
                    block[0].slice(11).toLowerCase() === name.toLowerCase(),
                );
                c.out.push(...match.flatMap((block) => ["", ...block]));
              },
            }),
          ],
        }),
        k("neighbors", "CDP neighbor entries", {
          run: (c) => c.out.push(...showCdpNeighbors(c.t, c.dev, false)),
          children: [
            k("detail", "Show detailed information", {
              run: (c) => c.out.push(...showCdpNeighbors(c.t, c.dev, true)),
            }),
          ],
        }),
      ],
    }),
    k("clock", "Display the system clock", {
      run: (c) =>
        c.out.push(
          ...showClock(c.now, c.dev.bootedAt, ntpState(c.t, c.dev).synced),
        ),
    }),
    k("logging", "Show the contents of logging buffers", {
      run: (c) =>
        c.out.push(...showLogging(c.dev, ntpState(c.t, c.dev).synced)),
    }),
    k("ntp", "Network time protocol", {
      children: [
        k("associations", "NTP associations", {
          run: (c) => c.out.push(...showNtpAssociations(c.t, c.dev)),
        }),
        k("status", "NTP status", {
          run: (c) => c.out.push(...showNtpStatus(c.t, c.dev)),
        }),
      ],
    }),
    k("snmp", "snmp statistics", {
      run: (c) => c.out.push(...showSnmp(c.dev)),
      children: [
        k("community", "show snmp communities", {
          run: (c) => c.out.push(...showSnmpCommunity(c.dev)),
        }),
      ],
    }),
    k("flash:", "display information about flash: file system", {
      run: (c) => c.out.push(...showFlash(c.dev)),
    }),
    k("history", "Display the session command history", {
      run: (c) =>
        c.out.push(...c.s.history.slice(-10).map((line) => `  ${line}`)),
    }),
    k("interfaces", "Interface status and configuration", {
      run: (c) => {
        for (const ifc of c.cfg.ifaces)
          c.out.push(...showInterface(c.t, c.dev, ifc));
      },
      children: [
        p(IFACE, "", {
          run: (c) =>
            c.out.push(
              ...showInterface(c.t, c.dev, findIface(c.dev, c.args[0])!),
            ),
          children: [
            k("switchport", "Show interface switchport information", {
              only: "switch",
              run: (c) => c.out.push(...showSwitchport(c.t, c.dev, c.args[0])),
            }),
          ],
        }),
        k("description", "Show interface description", {
          run: (c) => c.out.push(...showInterfacesDescription(c.t, c.dev)),
        }),
        k("status", "Show interface line status", {
          only: "switch",
          run: (c) => c.out.push(...showInterfacesStatus(c.t, c.dev)),
          children: [
            k("err-disabled", "Show interfaces in err-disabled state", {
              run: (c) => c.out.push(...showErrDisabled(c.dev)),
            }),
          ],
        }),
        k("switchport", "Show interface switchport information", {
          only: "switch",
          run: (c) => c.out.push(...showSwitchport(c.t, c.dev)),
        }),
        k("trunk", "Show interface trunk information", {
          only: "switch",
          run: (c) => c.out.push(...showInterfacesTrunk(c.t, c.dev)),
        }),
      ],
    }),
    k("ip", "IP information", {
      children: [
        k("access-lists", "List IP access lists", {
          only: "routing",
          run: (c) => c.out.push(...showAccessLists(c.cfg)),
          children: [
            p(WORD, "ACL name or number", {
              run: (c) => c.out.push(...showAccessLists(c.cfg, c.args[0])),
            }),
          ],
        }),
        showBgpNode,
        k("arp", "IP ARP table", {
          run: (c) => c.out.push(...showArp(c.t, c.dev)),
          children: [
            k("inspection", "Show ARP Inspection", {
              only: "switch",
              run: (c) => c.out.push(...showArpInspection(c.dev)),
              children: [
                k("interfaces", "Show ARP Inspection Interfaces", {
                  run: (c) => c.out.push(...showArpInspectionInterfaces(c.dev)),
                }),
              ],
            }),
          ],
        }),
        k("interface", "IP interface status and configuration", {
          run: (c) => showIpInterface(c),
          children: [
            k("brief", "Brief summary of IP status and configuration", {
              run: (c) => c.out.push(...showIpIntBrief(c.t, c.dev)),
            }),
            p(IFACE, "", { run: (c) => showIpInterface(c, c.args[0]) }),
          ],
        }),
        k("dhcp", "Show items in the DHCP database", {
          children: [
            k("binding", "DHCP address bindings", {
              only: "routing",
              run: showDhcpBinding,
            }),
            k("conflict", "DHCP address conflicts", {
              only: "routing",
              // The simulated server never finds an address in use, so the table is always empty.
              run: (c) =>
                c.out.push(
                  "IP address        Detection method   Detection time          VRF",
                ),
            }),
            k("pool", "DHCP pools information", {
              only: "routing",
              run: showDhcpPool,
            }),
            k("snooping", "DHCP snooping", {
              only: "switch",
              run: (c) => c.out.push(...showSnooping(c.t, c.dev)),
              children: [
                k("binding", "IP source bindings", {
                  run: (c) => c.out.push(...showSnoopingBinding(c.t, c.dev)),
                }),
              ],
            }),
          ],
        }),
        k("nat", "IP NAT information", {
          only: "routing",
          children: [
            k("statistics", "Translation statistics", {
              run: (c) => c.out.push(...showNatStatistics(c.dev)),
            }),
            k("translations", "Translation entries", {
              run: (c) => c.out.push(...showNatTranslations(c.dev)),
            }),
          ],
        }),
        k("ospf", "OSPF information", {
          only: "routing",
          run: (c) => c.out.push(...showIpOspf(c.t, c.dev)),
          children: [
            showOspfDatabaseNode,
            k("neighbor", "Neighbor list", {
              run: (c) => {
                if (!c.cfg.ospf.length) return;
                c.out.push(...showOspfNeighbor(c.dev));
              },
            }),
            k("interface", "Interface information", {
              run: (c) => c.out.push(...showOspfInterface(c.t, c.dev)),
              children: [
                k("brief", "Brief summary of OSPF interfaces", {
                  run: (c) => c.out.push(...showOspfInterfaceBrief(c.t, c.dev)),
                }),
                p(IFACE, "", {
                  run: (c) =>
                    c.out.push(...showOspfInterface(c.t, c.dev, c.args[0])),
                }),
              ],
            }),
          ],
        }),
        k("policy", "Policy routing", { only: "routing", run: showIpPolicy }),
        showPrefixListNode,
        k(
          "protocols",
          "IP routing protocol process parameters and statistics",
          { run: (c) => c.out.push(...showIpProtocols(c.t, c.dev)) },
        ),
        k("route", "IP routing table", {
          run: (c) => c.out.push(...showIpRoute(c.t, c.dev)),
          children: (
            [
              ["bgp", "Border Gateway Protocol (BGP)"],
              ["connected", "Connected networks"],
              ["ospf", "Open Shortest Path First (OSPF)"],
              ["static", "Static routes"],
            ] as const
          )
            .map(([kw, help]) =>
              k(kw, help, {
                run: (c) => c.out.push(...showIpRoute(c.t, c.dev, kw)),
              }),
            )
            .concat([
              p(IP, "Network to display information about or host", {
                run: (c) =>
                  c.out.push(...showRouteEntry(c.t, c.dev, c.args[0])),
              }),
            ]),
        }),
        k("ssh", "Information on SSH", {
          run: (c) => c.out.push(...showSsh(c.dev)),
        }),
      ],
    }),
    k("mac", "MAC configuration", {
      only: "switch",
      children: [
        k("address-table", "MAC forwarding table", {
          run: (c) => c.out.push(...showMacTable(c.dev)),
          children: [
            k("address", "address keyword", {
              children: [
                p(WORD, "48 bit hardware address", {
                  helpRows: [["H.H.H", "48 bit hardware address"]],
                  run: (c) => c.out.push(...showMacTable(c.dev, { mac: c.args[0] })),
                }),
              ],
            }),
            k("aging-time", "aging-time keyword", {
              run: (c) => c.out.push(...showMacAging()),
            }),
            k("count", "count keyword", {
              run: (c) => c.out.push(...showMacCount(c.dev)),
            }),
            k("dynamic", "dynamic entry type", {
              run: (c) => c.out.push(...showMacTable(c.dev, { type: "dynamic" })),
            }),
            k("interface", "interface keyword", {
              children: [
                p(IFACE, "", {
                  run: (c) => {
                    const ifc = findIface(c.dev, c.args[0]);
                    c.out.push(...showMacTable(c.dev, { port: ifc ? shortName(ifc.name) : c.args[0] }));
                  },
                }),
              ],
            }),
            k("static", "static entry type", {
              run: (c) => c.out.push(...showMacTable(c.dev, { type: "static" })),
            }),
            k("vlan", "VLAN keyword", {
              children: [
                p(num(1, 4094), "VLAN number", {
                  helpRows: [["<1-4094>", "VLAN number"]],
                  run: (c) => c.out.push(...showMacTable(c.dev, { vlan: Number(c.args[0]) })),
                }),
              ],
            }),
          ],
        }),
      ],
    }),
    k("port-security", "Show secure port information", {
      only: "switch",
      run: (c) => c.out.push(...showPortSecurity(c.dev)),
      children: [
        k("address", "Show secure address", {
          run: (c) => c.out.push(...showPortSecurityAddress(c.dev)),
        }),
        k("interface", "Show secure interface", {
          children: [
            p(IFACE, "", {
              run: (c) => {
                const ifc = findIface(c.dev, c.args[0])!;
                c.out.push(
                  ...showPortSecurityInterface(
                    ifc,
                    ifState(c.t, c.dev, ifc).protocol === "up",
                  ),
                );
              },
            }),
          ],
        }),
      ],
    }),
    k("protocols", "Active network routing protocols", {
      run: (c) => c.out.push(...showProtocols(c.t, c.dev)),
    }),
    showRouteMapNode,
    k("running-config", "Current operating configuration", {
      priv: true,
      run: (c) => c.out.push(...showRunning(c.dev)),
      children: [
        k("interface", "Show interface configuration", {
          children: [
            p(IFACE, "", {
              run: (c) =>
                c.out.push(
                  ...showRunningInterface(
                    c.dev,
                    findIface(c.dev, c.args[0])?.name ?? c.args[0],
                  ),
                ),
            }),
          ],
        }),
      ],
    }),
    k("ipv6", "IPv6 information", {
      children: [
        k("interface", "IPv6 interface status and configuration", {
          run: (c) => c.out.push(...showIpv6Interface(c.t, c.dev)),
          children: [
            k("brief", "Brief summary of IPv6 status and configuration", {
              run: (c) => c.out.push(...showIpv6InterfaceBrief(c.t, c.dev)),
            }),
            p(IFACE, "", {
              run: (c) =>
                c.out.push(...showIpv6Interface(c.t, c.dev, c.args[0])),
            }),
          ],
        }),
        k("neighbors", "Show IPv6 neighbor cache entries", {
          run: (c) => c.out.push(...showIpv6Neighbors(c.dev)),
        }),
        showIpv6OspfNode,
        k("route", "Show IPv6 route table entries", {
          run: (c) => c.out.push(...showIpv6Route(c.t, c.dev)),
          children: (
            [
              ["connected", "Connected networks"],
              ["ospf", "Open Shortest Path First (OSPF)"],
              ["static", "Static routes"],
            ] as const
          ).map(([kw, help]) =>
            k(kw, help, {
              run: (c) => c.out.push(...showIpv6Route(c.t, c.dev, kw)),
            }),
          ),
        }),
      ],
    }),
    k("lldp", "LLDP information", {
      run: (c) => c.out.push(...showLldp(c.dev)),
      children: [
        k("neighbors", "LLDP neighbor entries", {
          run: (c) => c.out.push(...showLldpNeighbors(c.t, c.dev, false)),
          children: [
            k("detail", "Show detailed information", {
              run: (c) => c.out.push(...showLldpNeighbors(c.t, c.dev, true)),
            }),
          ],
        }),
      ],
    }),
    k("spanning-tree", "Spanning tree topology", {
      only: "switch",
      run: (c) => c.out.push(...showSpanningTree(c.dev)),
      children: [
        k("inconsistentports", "Show inconsistent port state", {
          run: (c) => c.out.push(...showInconsistentPorts(c.dev)),
        }),
        k("summary", "Summary of port states", {
          run: (c) => c.out.push(...showSpanningTreeSummary(c.dev)),
        }),
        k("mst", "Multiple spanning trees", {
          run: (c) => c.out.push(...showSpanningTreeMst(c.dev)),
          children: [
            k("configuration", "Display region configuration", {
              run: (c) => c.out.push(...showMstRegion(c.cfg.mst)),
            }),
            p(num(0, 4094), "MST instance number", {
              run: (c) =>
                c.out.push(...showSpanningTreeMst(c.dev, Number(c.args[0]))),
            }),
          ],
        }),
        k("root", "Report on the root bridge", {
          run: (c) => c.out.push(...showSpanningTreeRoot(c.dev)),
        }),
        k("vlan", "VLAN Switch Spanning Trees", {
          children: [
            p(num(1, 4094), "Spanning tree VLAN ID", {
              run: (c) =>
                c.out.push(...showSpanningTree(c.dev, Number(c.args[0]))),
            }),
          ],
        }),
      ],
    }),
    k("standby", "Hot Standby Router Protocol (HSRP) information", {
      only: "routing",
      run: (c) => c.out.push(...showStandby(c.dev)),
      children: [
        k("brief", "Brief output", {
          run: (c) => c.out.push(...showStandbyBrief(c.dev)),
        }),
      ],
    }),
    k("etherchannel", "EtherChannel information", {
      only: "switch",
      children: [
        k(
          "load-balance",
          "Load-balance/frame-distribution scheme among ports in port-channel",
          { run: (c) => c.out.push(...showEtherchannelLoadBalance(c.dev)) },
        ),
        k("summary", "One-line summary per channel-group", {
          run: (c) => c.out.push(...showEtherchannelSummary(c.dev)),
        }),
      ],
    }),
    k("startup-config", "Contents of startup configuration", {
      priv: true,
      run: (c) => c.out.push(...showStartup(c.dev)),
    }),
    ...wlcShowNodes,
    k("privilege", "Show current privilege level", {
      run: (c) =>
        c.out.push(
          `Current privilege level is ${c.s.mode === "user" ? 1 : 15}`,
        ),
    }),
    k("users", "Display information about terminal lines", {
      run: (c) =>
        c.out.push(
          ...showUsers(
            c.s.vty ? { user: c.s.vtyUser, from: c.s.vtyFrom } : undefined,
          ),
        ),
    }),
    k("version", "System hardware and software status", {
      run: (c) => c.out.push(...showVersion(c.t, c.dev, c.now)),
    }),
    k("vlan", "VTP VLAN status", {
      only: "switch",
      run: (c) => c.out.push(...showVlan(c.dev, false)),
      children: [
        k("brief", "VTP all VLAN status in brief", {
          run: (c) => c.out.push(...showVlan(c.dev, true)),
        }),
      ],
    }),
  ],
});

const execRoots: Node[] = [
  k("clear", "Reset functions", {
    priv: true,
    children: [
      k("access-list", "Clear access list statistical information", {
        only: "routing",
        children: [
          k("counters", "Clear access list counters", {
            run: (c) => {
              for (const acl of c.cfg.acls)
                for (const entry of acl.entries) entry.hits = 0;
            },
          }),
        ],
      }),
      k("arp-cache", "Clear the entire ARP cache", {
        run: (c) => {
          c.dev.arp = {};
        },
      }),
      k("port-security", "Deletes the secure addresses", {
        only: "switch",
        children: (["all", "dynamic", "sticky", "configured"] as const).map(
          (what) => {
            const wipe = (c: Ctx, name?: string) => {
              for (const ifc of c.cfg.ifaces) {
                const ps = ifc.switchport?.security;
                if (!ps || (name && ifc.name !== name)) continue;
                if (what === "all" || what === "dynamic") ps.dynamicMacs = [];
                if (what === "all" || what === "sticky") ps.stickyMacs = [];
                if (what === "all" || what === "configured") ps.staticMacs = [];
              }
            };
            return k(
              what,
              `Deletes ${what === "all" ? "all" : what} secure addresses`,
              {
                run: (c) => wipe(c),
                children: [
                  k("interface", "Deletes secure addresses on an interface", {
                    children: [
                      p(IFACE, "", {
                        run: (c) => wipe(c, findIface(c.dev, c.args[0])?.name),
                      }),
                    ],
                  }),
                ],
              },
            );
          },
        ),
      }),
      k("ip", "IP", {
        only: "routing",
        children: [
          clearBgpNode,
          k("nat", "Clear NAT", {
            children: [
              k("translation", "Clear dynamic translation", {
                children: [
                  p(WORD, "Delete all dynamic translations", {
                    run: (c) => {
                      c.dev.natTable = [];
                    },
                  }),
                ],
              }),
            ],
          }),
          k("ospf", "OSPF clear commands", {
            children: [
              k("process", "Reset OSPF process", {
                run: (c) =>
                  c.ask({
                    prompt: "Reset ALL OSPF processes? [no]: ",
                    handle: (answer) => {
                      if (!/^y(es?)?$/i.test(answer.trim())) return;
                      for (const key of Object.keys(c.dev.proto ?? {}))
                        if (key.startsWith("ospfrole:"))
                          delete c.dev.proto![key];
                      c.dev.ospfNbrs = [];
                    },
                  }),
              }),
            ],
          }),
          k("dhcp", "Delete items from the DHCP database", {
            children: [
              k("binding", "DHCP address bindings", {
                children: [
                  p(WORD, "Clear all automatic bindings", {
                    run: (c) => {
                      c.dev.dhcpBindings = [];
                    },
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("mac", "MAC forwarding table", {
        only: "switch",
        children: [
          k("address-table", "MAC forwarding table", {
            run: (c) => {
              c.dev.macTable = [];
            },
            children: [
              k("dynamic", "dynamic entry type", {
                run: (c) => {
                  c.dev.macTable = [];
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("configure", "Enter configuration mode", {
    priv: true,
    run: (c) =>
      c.ask({
        prompt: "Configuring from terminal, memory, or network [terminal]? ",
        handle: (input) => {
          if (input && !"terminal".startsWith(input.trim().toLowerCase()))
            return ['?Must be "terminal", "memory" or "network"'];
          c.s.mode = "config";
          return [
            "Enter configuration commands, one per line.  End with CNTL/Z.",
          ];
        },
      }),
    children: [
      k("terminal", "Configure from the terminal", { run: enterConfig }),
    ],
  }),
  k("copy", "Copy from one file to another", {
    priv: true,
    children: [
      k("running-config", "Copy from current system configuration", {
        children: [
          k("startup-config", "Copy to startup configuration", {
            run: (c) =>
              c.ask({
                prompt: "Destination filename [startup-config]? ",
                handle: () => saveConfig(c),
              }),
          }),
        ],
      }),
      k("startup-config", "Copy from startup configuration", {
        children: [
          k(
            "running-config",
            "Update (merge with) current system configuration",
            {
              run: (c) =>
                c.ask({
                  prompt: "Destination filename [running-config]? ",
                  handle: () => {
                    if (!c.ios.startup)
                      return [
                        "%Error opening nvram:startup-config (No such file or directory)",
                      ];
                    const bytes = showStartup(c.dev).join("\n").length;
                    c.loadStartup();
                    return [
                      `${bytes} bytes copied in 0.416 secs (${Math.round(bytes / 0.416)} bytes/sec)`,
                      "%SYS-5-CONFIG_I: Configured from console by console",
                    ];
                  },
                }),
            },
          ),
        ],
      }),
    ],
  }),
  k("disable", "Turn off privileged commands", {
    priv: true,
    run: (c) => {
      c.s.mode = "user";
    },
  }),
  k("enable", "Turn on privileged commands", { run: enterEnable }),
  k("erase", "Erase a filesystem", {
    priv: true,
    children: [
      k("startup-config", "Erase contents of configuration memory", {
        run: eraseStartup,
      }),
    ],
  }),
  k("exit", "Exit from the EXEC", { run: (c) => c.logout() }),
  k("logout", "Exit from the EXEC", { run: (c) => c.logout() }),
  k("ping", "Send echo messages", {
    run: (c) => {
      c.out.push("% Incomplete command.", "");
    },
    children: [
      k("ipv6", "IPv6 echo", {
        children: [
          p(IPV6, "Ping destination address", {
            run: (c) => iosPing6(c, c.args[0]),
          }),
        ],
      }),
      p(WORD, "Ping destination address or hostname", {
        run: iosPing,
        children: pingOptionNodes(3),
      }),
    ],
  }),
  k("reload", "Halt and perform a cold restart", { priv: true, run: reload }),
  showNode,
  k("terminal", "Set terminal line parameters", {
    children: [
      k("length", "Set number of lines on a screen", {
        children: [
          p(num(0, 512), "Number of lines on screen (0 for no pausing)", {
            run: () => undefined,
          }),
        ],
      }),
      k("monitor", "Copy debug output to the current terminal line", {
        priv: true,
        run: () => undefined,
      }),
      k("width", "Set width of the display terminal", {
        children: [
          p(num(0, 512), "Number of characters on a screen line", {
            run: () => undefined,
          }),
        ],
      }),
    ],
  }),
  k("traceroute", "Trace route to destination", {
    children: [
      p(WORD, "Trace route to destination address or hostname", {
        run: iosTraceroute,
      }),
    ],
  }),
  k("write", "Write running configuration to memory, network, or terminal", {
    priv: true,
    run: (c) => c.out.push(...saveConfig(c)),
    children: [
      k("erase", "Erase NV memory", { run: eraseStartup }),
      k("memory", "Write to NV memory", {
        run: (c) => c.out.push(...saveConfig(c)),
      }),
      k("terminal", "Write to terminal", {
        run: (c) => c.out.push(...showRunning(c.dev)),
      }),
    ],
  }),
];

/* ---------- shared config-mode nodes ---------- */

function endConfig(c: Ctx) {
  if (c.s.mode === "config-mst") applyMstEdit(c);
  c.s.mode = "priv";
  c.s.ifSel = [];
  c.log(["%SYS-5-CONFIG_I: Configured from console by console"]);
}

const doNode = k("do", "To run exec commands in config mode", {
  children: [p(LINE, "Exec Command", { run: (c) => c.runExec(c.args[0]) })],
});
const endNode = k("end", "Exit from configure mode", { run: endConfig });

function exitTo(mode: IosMode, help = "Exit from current mode") {
  return k("exit", help, {
    run: (c) => {
      c.s.mode = mode;
      c.s.ifSel = [];
    },
  });
}

function withCommon(roots: Node[], exitNode: Node) {
  const negatable = roots.filter(
    (node) => !["exit", "end", "do"].includes(node.kw ?? ""),
  );
  return [
    ...roots,
    doNode,
    endNode,
    exitNode,
    k("no", "Negate a command or set its defaults", { children: negatable }),
  ];
}

/* ---------- global configuration ---------- */

function setHostname(c: Ctx) {
  const name = c.args[0];
  if (!/^[A-Za-z]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(name)) {
    c.out.push("% Hostname contains one or more illegal characters.");
    return;
  }
  c.cfg.hostname = name;
}

function setBanner(c: Ctx) {
  const text = c.args[0];
  const delimiter = text[0];
  const rest = text.slice(1);
  const close = rest.indexOf(delimiter);

  if (close >= 0) {
    c.cfg.bannerMotd = rest.slice(0, close);
    return;
  }

  const collected = [rest];
  c.out.push(`Enter TEXT message.  End with the character '${delimiter}'.`);
  const collect = () =>
    c.ask({
      prompt: "",
      handle: (input) => {
        const end = input.indexOf(delimiter);
        if (end >= 0) {
          collected.push(input.slice(0, end));
          c.cfg.bannerMotd = collected.join("\n");
          return [];
        }
        collected.push(input);
        collect();
        return [];
      },
    });
  collect();
}

function addRoute(
  c: Ctx,
  target: { nextHop?: string; exitIface?: string },
  distance = 1,
) {
  const [network, mask] = c.args;
  const prefix = maskToPrefix(mask);
  if (prefix === null || networkOf(network, mask) !== network) {
    c.out.push("%Inconsistent address and mask");
    return;
  }
  if (
    target.nextHop &&
    l3Ifaces(c.t, c.dev).some((ifc) => ifc.ip === target.nextHop)
  ) {
    c.out.push("%Invalid next hop address (it's this router)");
    return;
  }

  const same = (route: (typeof c.cfg.routes)[number]) =>
    route.network === network &&
    route.mask === mask &&
    route.nextHop === target.nextHop &&
    route.exitIface === target.exitIface;

  if (c.neg) {
    c.cfg.routes = c.cfg.routes.filter(
      (route) =>
        !(
          route.network === network &&
          route.mask === mask &&
          (!target.nextHop && !target.exitIface ? true : same(route))
        ),
    );
    return;
  }

  c.cfg.routes = c.cfg.routes.filter((route) => !same(route));
  c.cfg.routes.push({ network, mask, ...target, distance });
}

function rsaGenerate(c: Ctx, bits?: number) {
  const fqdn = `${c.cfg.hostname}.${c.cfg.domainName ?? ""}`;
  if (c.cfg.hostname === defaultHostname(c)) {
    c.out.push(`% Please define a hostname other than ${defaultHostname(c)}.`);
    return;
  }
  if (!c.cfg.domainName) {
    c.out.push("% Please define a domain-name first.");
    return;
  }

  const finish = (size: number) => {
    c.cfg.rsaBits = size;
    return [
      `% Generating ${size} bit RSA keys, keys will be non-exportable...[OK]`,
      "",
      `%SSH-5-ENABLED: SSH ${size >= 768 ? "1.99" : "1.5"} has been enabled`,
    ];
  };

  c.out.push(`The name for the keys will be: ${fqdn}`);
  if (bits) {
    c.out.push(`% The key modulus size is ${bits} bits`, ...finish(bits));
    return;
  }

  c.out.push(
    "Choose the size of the key modulus in the range of 360 to 4096 for your",
    "  General Purpose Keys. Choosing a key modulus greater than 512 may take",
    "  a few minutes.",
    "",
  );
  const askBits = () =>
    c.ask({
      prompt: "How many bits in the modulus [512]: ",
      handle: (input) => {
        const value = input.trim() ? Number(input.trim()) : 512;
        if (!Number.isInteger(value) || value < 360 || value > 4096) {
          askBits();
          return ["% A decimal number between 360 and 4096."];
        }
        return finish(value);
      },
    });
  askBits();
}

function setUser(
  c: Ctx,
  kind: "secret" | "password",
  privilege?: number,
  type?: 5 | 8 | 9,
) {
  const name = c.args[0];
  const value = c.args[c.args.length - 1];
  c.cfg.users = c.cfg.users.filter((user) => user.name !== name);
  c.cfg.users.push({
    name,
    privilege,
    ...(kind === "secret"
      ? { secret: value, ...(type && type !== 5 ? { type } : {}) }
      : { password: value }),
  });
}

/** algorithm-type md5 | sha256 | scrypt: how the secret that follows is hashed (types 5, 8, 9). */
const ALGORITHMS: [string, string, 5 | 8 | 9][] = [
  ["md5", "Encode the password using the MD5 algorithm", 5],
  ["scrypt", "Encode the password using the SCRYPT hashing algorithm", 9],
  ["sha256", "Encode the password using the PBKDF2 hashing algorithm", 8],
];

function userAlgorithmNode(privilege?: (c: Ctx) => number | undefined): Node {
  return k(
    "algorithm-type",
    "Algorithm to use for hashing the plaintext 'secret' for the user",
    {
      children: ALGORITHMS.map(([name, help, type]) =>
        k(name, help, {
          children: [
            k("secret", "Specify the secret for the user", {
              children: [
                p(LINE, "The UNENCRYPTED (cleartext) user secret", {
                  run: (c) => setUser(c, "secret", privilege?.(c), type),
                }),
              ],
            }),
          ],
        }),
      ),
    },
  );
}

function userSecretNodes(privilege?: (c: Ctx) => number | undefined): Node[] {
  return [
    userAlgorithmNode(privilege),
    k("password", "Specify the password for the user", {
      children: [
        p(LINE, "The UNENCRYPTED (cleartext) user password", {
          run: (c) => setUser(c, "password", privilege?.(c)),
        }),
      ],
    }),
    k("secret", "Specify the secret for the user", {
      children: [
        k("0", "Specifies an UNENCRYPTED secret will follow", {
          children: [
            p(WORD, "The UNENCRYPTED (cleartext) user secret", {
              run: (c) => setUser(c, "secret", privilege?.(c)),
            }),
          ],
        }),
        p(LINE, "The UNENCRYPTED (cleartext) user secret", {
          run: (c) => setUser(c, "secret", privilege?.(c)),
        }),
      ],
    }),
  ];
}

function enterInterface(c: Ctx) {
  const name = c.args[0];
  c.s.mode = "config-if";
  c.s.ifSel = [name];
  if (!findIface(c.dev, name) && name.includes(".")) {
    const parent = findIface(c.dev, name.slice(0, name.lastIndexOf(".")))!;
    c.cfg.ifaces.push({
      name,
      kind: "subif",
      parent: parent.name,
      mac: parent.mac,
      hardware: parent.hardware,
      bandwidth: parent.bandwidth,
      shutdown: false,
      method: "unset",
      duplex: "auto",
      speed: "auto",
    });
    c.cfg.ifaces.sort(ifaceOrder);
    return;
  }
  if (!findIface(c.dev, name) && name.startsWith("Port-channel")) {
    changeState(c, () => {
      c.cfg.ifaces.push({
        name,
        kind: "portchannel",
        mac:
          c.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ??
          "000a.415b.7c01",
        hardware: "EtherChannel",
        bandwidth: 100000,
        shutdown: false,
        method: "unset",
        duplex: "auto",
        speed: "auto",
        switchport: defaultSwitchport(),
      });
      c.cfg.ifaces.sort(ifaceOrder);
    });
    return;
  }
  if (!findIface(c.dev, name)) {
    const vlan = name.startsWith("Vlan");
    changeState(c, () => {
      c.cfg.ifaces.push({
        name,
        kind: vlan ? "svi" : "loopback",
        mac: vlan
          ? (c.cfg.ifaces.find((ifc) => ifc.kind === "svi")?.mac ??
            "000a.415b.7c01")
          : "0000.0000.0000",
        hardware: vlan ? "CPU Interface" : "Loopback",
        bandwidth: vlan ? 100000 : 8000000,
        shutdown: false,
        method: "unset",
        duplex: "auto",
        speed: "auto",
      });
      c.cfg.ifaces.sort(ifaceOrder);
    });
  }
}

function ifaceOrder(a: Iface, b: Iface) {
  const rank = (ifc: Iface) =>
    ifc.name.startsWith("Fast")
      ? 0
      : ifc.name.startsWith("Gigabit")
        ? 1
        : ifc.kind === "loopback"
          ? 2
          : ifc.kind === "portchannel"
            ? 3
            : 4;
  if (a.parent === b.name) return 1;
  if (b.parent === a.name) return -1;
  const numbers = (name: string) => (name.match(/\d+/g) ?? []).map(Number);
  const diff = rank(a) - rank(b);
  if (diff) return diff;
  const left = numbers(a.name);
  const right = numbers(b.name);
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const value = (left[index] ?? 0) - (right[index] ?? 0);
    if (value) return value;
  }
  return 0;
}

function enterRange(c: Ctx) {
  const names: string[] = [];

  for (const part of c.args[0].split(",")) {
    const compact = part.replace(/\s+/g, "");
    const match = compact.match(/^([a-z]+)((?:\d+\/)*)(\d+)(?:-(\d+))?$/i);
    if (!match) return rangeError(c);
    const prefix = match[2] ?? "";
    const first = Number(match[3]);
    const last = match[4] ? Number(match[4]) : first;
    if (last < first) return rangeError(c);

    for (let index = first; index <= last; index++) {
      const parsed = parseIfaceName(c.dev, `${match[1]}${prefix}${index}`);
      if (!parsed) return rangeError(c);
      names.push(parsed.name);
    }
  }

  c.s.mode = "config-if-range";
  c.s.ifSel = names;
}

/** "?" inside "interface range …": the types, their numbers, then "," or "-", as IOS shows them. */
function rangeHelp(
  dev: Device,
  _s: IosSession,
  _args: string[],
  words: string[],
): LineHelp {
  const types = (): LineHelp => ({
    rows: ifaceTypes(dev)
      .filter((type) => type.name !== "Loopback")
      .map((type): [string, string] => [type.name, type.help]),
    cr: false,
  });
  const last = words[words.length - 1];
  if (last === undefined || last.endsWith(",")) return types();
  if (last === "-") {
    const start = words[words.length - 2] ?? "";
    const parsed =
      parseIfaceName(dev, start.replace(/,$/, "")) ??
      (words.length >= 3
        ? parseIfaceName(dev, words[words.length - 3], start)
        : null);
    if (!parsed) return { bad: words.length - 1 };
    const prefix = parsed.name.replace(/\d+$/, "");
    const top = Math.max(
      ...dev
        .ios!.cfg.ifaces.filter(
          (ifc) =>
            ifc.name.startsWith(prefix) &&
            /^\d+$/.test(ifc.name.slice(prefix.length)),
        )
        .map((ifc) => Number(ifc.name.slice(prefix.length))),
    );
    const from = Number(parsed.name.slice(prefix.length));
    return {
      rows: [
        [
          `<${from}-${top}>`,
          `${ifaceTypes(dev).find((type) => parsed.name.startsWith(type.name))?.name ?? "Interface"} interface number`,
        ],
      ],
      cr: false,
    };
  }
  if (/^[a-z-]+$/i.test(last)) {
    const rows = ifaceNumberRows(dev, last);
    return rows ? { rows, cr: false } : { bad: words.length - 1 };
  }
  if (/\d$/.test(last))
    return {
      rows: [
        [",", "comma"],
        ["-", "hyphen"],
      ],
      cr: true,
    };
  return { bad: words.length - 1 };
}

function rangeError(c: Ctx) {
  c.out.push("% Invalid input detected at '^' marker.", "");
}

function caretError(c: Ctx, tokenIndexInLine: number) {
  const tokens = [...c.line.matchAll(/\S+/g)];
  const pos = tokens[tokenIndexInLine]?.index ?? c.line.length;
  c.out.push(
    `${" ".repeat(c.caret + pos)}^`,
    "% Invalid input detected at '^' marker.",
    "",
  );
}

/** Index of the first token of the ACL entry body within the whole command line. */
function bodyStart(c: Ctx, body: string) {
  const before = c.line.slice(0, c.line.length - body.length);
  return (before.match(/\S+/g) ?? []).length;
}

function ensureAcl(
  c: Ctx,
  name: string,
  kind: "standard" | "extended",
  numbered: boolean,
) {
  let acl = findAcl(c.cfg, name);
  if (!acl) {
    acl = { name, kind, numbered, entries: [] };
    c.cfg.acls.push(acl);
  }
  return acl;
}

/** access-list <number> permit|deny ... */
function numberedEntry(c: Ctx, action: "permit" | "deny") {
  const name = c.args[0];
  const kind = aclKind(name)!;
  const body = c.args[1];
  const parsed = parseEntry(kind, action, body.split(/\s+/));
  if (!parsed.ok) return caretError(c, bodyStart(c, body) + parsed.at);
  const acl = findAcl(c.cfg, name);
  if (acl && acl.kind !== kind) return caretError(c, 1);
  addEntry(ensureAcl(c, name, kind, true), parsed.entry);
}

/** "?" inside "access-list N permit|deny …": by the list's number, standard or extended. */
const numberedHelp = (
  _dev: Device,
  _s: IosSession,
  args: string[],
  words: string[],
) => aclHelp(aclKind(args[0]) ?? "standard", words);

/** [seq] permit|deny ... inside ip access-list mode */
function namedEntry(c: Ctx, action: "permit" | "deny", seq?: number) {
  const acl = findAcl(c.cfg, c.s.aclSel!)!;
  const body = c.args[c.args.length - 1];
  const parsed = parseEntry(acl.kind, action, body.split(/\s+/));
  if (!parsed.ok) return caretError(c, bodyStart(c, body) + parsed.at);
  if (c.neg) {
    const target = entryConfig(acl, { ...parsed.entry, seq: 0, hits: 0 });
    acl.entries = acl.entries.filter(
      (entry) => entryConfig(acl, entry) !== target,
    );
    return;
  }
  addEntry(acl, parsed.entry, seq);
}

/** ip nat inside source static tcp|udp LOCAL PORT (GLOBAL | interface IF) PORT */
/** show interfaces status err-disabled */
function showErrDisabled(dev: Device) {
  const out = [
    "Port      Name               Status       Reason               Err-disabled Vlans",
  ];
  for (const ifc of dev.ios!.cfg.ifaces.filter((item) => item.errDisabled)) {
    out.push(
      `${shortName(ifc.name).padEnd(10)}${(ifc.description ?? "").slice(0, 18).padEnd(19)}${"err-disabled".padEnd(13)}${(ifc.errReason ?? "bpduguard").padEnd(21)}`,
    );
  }
  return out;
}

function setStaticPat(
  c: Ctx,
  proto: "tcp" | "udp",
  global: string | undefined,
  iface: string | undefined,
) {
  const nat = natConfig(c.cfg);
  const local = c.args[0];
  const localPort = Number(c.args[1]);
  const globalPort = Number(c.args[3]);
  const ifaceName = iface
    ? (findIface(c.dev, iface)?.name ?? iface)
    : undefined;
  nat.statics = nat.statics.filter(
    (item) =>
      !(
        item.proto === proto &&
        item.local === local &&
        item.localPort === localPort
      ),
  );
  if (c.neg) return;
  nat.statics.push({
    local,
    global: global ?? "",
    proto,
    localPort,
    globalPort,
    ...(ifaceName ? { iface: ifaceName } : {}),
  });
}

function setDynamicNat(
  c: Ctx,
  rule: { acl: string; iface?: string; pool?: string; overload: boolean },
) {
  const nat = natConfig(c.cfg);
  nat.dynamics = nat.dynamics.filter((item) => item.acl !== rule.acl);
  if (c.neg) return;
  if (rule.pool && !nat.pools.some((pool) => pool.name === rule.pool)) {
    c.out.push(`%Pool ${rule.pool} not found`);
    return;
  }
  nat.dynamics.push(rule);
}

function setExcluded(c: Ctx, low: string, high: string) {
  if (ipToInt(high) < ipToInt(low)) {
    c.out.push("% Invalid address range");
    return;
  }
  c.cfg.dhcpExcluded = c.cfg.dhcpExcluded.filter(
    ([a, b]) => !(a === low && b === high),
  );
  if (!c.neg) c.cfg.dhcpExcluded.push([low, high]);
}

function setVlanMode(c: Ctx) {
  const id = Number(c.args[0]);
  ensureVlan(c, id);
  c.s.mode = "config-vlan";
  c.s.vlanSel = id;
}

function removeVlan(c: Ctx) {
  const id = Number(c.args[0]);
  if (id === 1 || id >= 1002) {
    c.out.push(`%Default VLAN ${id} may not be deleted.`);
    return;
  }
  changeState(c, () => {
    c.cfg.vlans = c.cfg.vlans.filter((vlan) => vlan.id !== id);
  });
}

const aclNumber: Param = { type: "word" };

function addRoute6(
  c: Ctx,
  target: { nextHop?: string; exitIface?: string },
  distance = 1,
) {
  const parsed = parsePrefix6(c.args[0])!;
  const network = format6(networkOf6(parsed.value, parsed.prefix));
  const routes = (c.cfg.ipv6Routes ??= []);
  const same = (route: (typeof routes)[number]) =>
    route.network === network &&
    route.prefix === parsed.prefix &&
    route.nextHop === target.nextHop &&
    route.exitIface === target.exitIface;
  if (c.neg) {
    c.cfg.ipv6Routes = routes.filter(
      (route) =>
        !(
          route.network === network &&
          route.prefix === parsed.prefix &&
          (!target.nextHop || route.nextHop === target.nextHop)
        ),
    );
    return;
  }
  if (
    target.nextHop &&
    kindOf6(parse6(target.nextHop)!) === "link-local" &&
    !target.exitIface
  ) {
    c.out.push("% Interface has to be specified for a link-local nexthop");
    return;
  }
  const existing = routes.find(same);
  if (existing) existing.distance = distance;
  else routes.push({ network, prefix: parsed.prefix, ...target, distance });
}

function route6Targets(): Node[] {
  const dist = (
    target: (c: Ctx) => { nextHop?: string; exitIface?: string },
    index: number,
  ) =>
    p(num(1, 254), "Administrative distance", {
      run: (c) => addRoute6(c, target(c), Number(c.args[index])),
    });
  return [
    p(IPV6, "IPv6 address of next-hop", {
      run: (c) => addRoute6(c, { nextHop: format6(parse6(c.args[1])!) }),
      children: [dist((c) => ({ nextHop: format6(parse6(c.args[1])!) }), 2)],
    }),
    p(IFACE, "Outgoing interface", {
      run: (c) => addRoute6(c, { exitIface: c.args[1] }),
      children: [
        p(IPV6, "IPv6 address of next-hop", {
          run: (c) =>
            addRoute6(c, {
              exitIface: c.args[1],
              nextHop: format6(parse6(c.args[2])!),
            }),
          children: [
            dist(
              (c) => ({
                exitIface: c.args[1],
                nextHop: format6(parse6(c.args[2])!),
              }),
              3,
            ),
          ],
        }),
        dist((c) => ({ exitIface: c.args[1] }), 2),
      ],
    }),
  ];
}

function snooping(c: Ctx) {
  c.cfg.snooping ??= { enabled: false, vlans: [], dai: [], option82: true };
  return c.cfg.snooping;
}

function setVlanList(c: Ctx, field: "vlans" | "dai") {
  const list = parseVlanList(c.args[c.args.length - 1]);
  if (!list) {
    c.out.push("% Invalid input detected.");
    return;
  }
  const cfg = snooping(c);
  const set = new Set(cfg[field]);
  for (const vlan of list) {
    if (c.neg) set.delete(vlan);
    else set.add(vlan);
  }
  cfg[field] = [...set].sort((a, b) => a - b);
}

function setTimestamps(c: Ctx, kind: "log" | "debug") {
  const svc = services(c.cfg);
  if (kind === "log") svc.timestampsLog = !c.neg;
  else svc.timestampsDebug = !c.neg;
}

const severityNodes = (apply: (c: Ctx, level: number) => void): Node[] => [
  p(num(0, 7), "Logging severity level", {
    run: (c) => apply(c, Number(c.args[c.args.length - 1])),
  }),
  ...SEVERITIES.map((name, level) =>
    k(name, `${name[0].toUpperCase()}${name.slice(1)} (severity=${level})`, {
      run: (c) => apply(c, level),
    }),
  ),
];

const addLogHost = (c: Ctx) => {
  const svc = services(c.cfg);
  const host = c.args[c.args.length - 1];
  svc.loggingHosts = svc.loggingHosts.filter((item) => item !== host);
  if (!c.neg) svc.loggingHosts.push(host);
};

const serviceRoots: Node[] = [
  k("logging", "Modify message logging facilities", {
    children: [
      p(IP, "IP address of the logging host", { run: addLogHost }),
      k("host", "Set syslog server IP address and parameters", {
        children: [
          p(IP, "IP address of the syslog server", { run: addLogHost }),
        ],
      }),
      k("trap", "Set syslog server logging level", {
        run: (c) => {
          services(c.cfg).loggingTrap = c.neg ? undefined : 6;
        },
        runNo: (c) => {
          services(c.cfg).loggingTrap = undefined;
        },
        children: severityNodes((c, level) => {
          services(c.cfg).loggingTrap =
            c.neg || level === 6 ? undefined : level;
        }),
      }),
      k("buffered", "Set buffered logging parameters", {
        run: (c) => {
          services(c.cfg).loggingBuffered = c.neg ? false : undefined;
        },
        children: [
          p(num(4096, 2147483647), "Logging buffer size", {
            run: (c) => {
              services(c.cfg).loggingBuffered = c.neg ? false : undefined;
            },
          }),
        ],
      }),
    ],
  }),
  k("ntp", "Configure NTP", {
    children: [
      k("master", "Act as NTP master clock", {
        run: (c) => {
          services(c.cfg).ntpMaster = c.neg ? undefined : 8;
        },
        children: [
          p(num(1, 15), "Stratum number", {
            run: (c) => {
              services(c.cfg).ntpMaster = c.neg ? undefined : Number(c.args[0]);
            },
          }),
        ],
      }),
      k("server", "Configure NTP server", {
        children: [
          p(IP, "IP address of peer", {
            run: (c) => {
              const svc = services(c.cfg);
              svc.ntpServers = svc.ntpServers.filter(
                (item) => item !== c.args[0],
              );
              if (!c.neg) svc.ntpServers.push(c.args[0]);
            },
          }),
        ],
      }),
    ],
  }),
  k("snmp-server", "Modify SNMP engine parameters", {
    children: [
      k("community", "Enable SNMP; set community string and access privs", {
        children: [
          p(WORD, "SNMP community string", {
            run: (c) => setCommunity(c, "ro"),
            children: [
              k("RO", "Read-only access with this community string", {
                run: (c) => setCommunity(c, "ro"),
                children: [
                  p(
                    WORD,
                    "Std IP accesslist allowed access with this community string",
                    { run: (c) => setCommunity(c, "ro", c.args[1]) },
                  ),
                ],
              }),
              k("RW", "Read-write access with this community string", {
                run: (c) => setCommunity(c, "rw"),
                children: [
                  p(
                    WORD,
                    "Std IP accesslist allowed access with this community string",
                    { run: (c) => setCommunity(c, "rw", c.args[1]) },
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
      k("contact", "Text for mib object sysContact", {
        runNo: (c) => {
          services(c.cfg).snmpContact = undefined;
        },
        children: [
          p(
            LINE,
            "identification of the contact person for this managed node",
            {
              run: (c) => {
                services(c.cfg).snmpContact = c.neg ? undefined : c.args[0];
              },
            },
          ),
        ],
      }),
      k("location", "Text for mib object sysLocation", {
        runNo: (c) => {
          services(c.cfg).snmpLocation = undefined;
        },
        children: [
          p(LINE, "The physical location of this node", {
            run: (c) => {
              services(c.cfg).snmpLocation = c.neg ? undefined : c.args[0];
            },
          }),
        ],
      }),
      k("host", "Specify hosts to receive SNMP notifications", {
        children: [
          p(IP, "IP address of SNMP notification host", {
            children: [
              k("version", "SNMP version to use for notification messages", {
                children: (["1", "2c"] as const).map((version) =>
                  k(version, `Use SNMPv${version}`, {
                    children: [
                      p(WORD, "SNMPv1/v2c community string", {
                        run: (c) => setSnmpHost(c, version),
                      }),
                    ],
                  }),
                ),
              }),
              p(WORD, "SNMPv1/v2c community string", {
                run: (c) => setSnmpHost(c, "1"),
              }),
            ],
          }),
        ],
      }),
    ],
  }),
];

function setCommunity(c: Ctx, access: "ro" | "rw", acl?: string) {
  const svc = services(c.cfg);
  svc.snmpCommunities = svc.snmpCommunities.filter(
    (item) => item.name !== c.args[0],
  );
  if (!c.neg)
    svc.snmpCommunities.push({
      name: c.args[0],
      access,
      ...(acl ? { acl } : {}),
    });
}

function setSnmpHost(c: Ctx, version: "1" | "2c") {
  const svc = services(c.cfg);
  const address = c.args[0];
  const community = c.args[c.args.length - 1];
  svc.snmpHosts = svc.snmpHosts.filter((item) => item.address !== address);
  if (!c.neg) svc.snmpHosts.push({ address, community, version });
}

const globalRoots: Node[] = [
  ...wlcGlobalRoots,
  ...serviceRoots,
  k("cdp", "Global CDP configuration subcommands", {
    children: [
      k("run", "Enable CDP", {
        run: (c) => {
          c.cfg.cdpRun = c.neg ? false : undefined;
        },
      }),
    ],
  }),
  k("lldp", "Global LLDP configuration subcommands", {
    children: [
      k("run", "Enable LLDP", {
        run: (c) => {
          c.cfg.lldpRun = c.neg ? undefined : true;
        },
      }),
    ],
  }),
  k("ipv6", "Global IPv6 configuration commands", {
    children: [
      ipv6RouterNode,
      k("unicast-routing", "Enable unicast routing", {
        only: "routing",
        run: (c) => {
          c.cfg.ipv6Routing = c.neg ? undefined : true;
        },
      }),
      k("route", "Configure static routes", {
        only: "routing",
        children: [
          p(IPV6_PREFIX, "IPv6 prefix", {
            runNo: (c) => addRoute6(c, {}),
            children: route6Targets(),
          }),
        ],
      }),
    ],
  }),
  k("port-channel", "EtherChannel configuration", {
    only: "switch",
    children: [
      k("load-balance", "EtherChannel load-balancing method", {
        runNo: (c) => {
          c.cfg.poLoadBalance = undefined;
        },
        children: [
          k("dst-ip", "Dst IP Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = c.neg ? undefined : "dst-ip";
            },
          }),
          k("dst-mac", "Dst Mac Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = c.neg ? undefined : "dst-mac";
            },
          }),
          k("src-dst-ip", "Src XOR Dst IP Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = c.neg ? undefined : "src-dst-ip";
            },
          }),
          k("src-dst-mac", "Src XOR Dst Mac Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = c.neg ? undefined : "src-dst-mac";
            },
          }),
          k("src-ip", "Src IP Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = c.neg ? undefined : "src-ip";
            },
          }),
          k("src-mac", "Src Mac Addr", {
            run: (c) => {
              c.cfg.poLoadBalance = undefined;
            },
          }),
        ],
      }),
    ],
  }),
  k("spanning-tree", "Spanning Tree Subsystem", {
    only: "switch",
    children: [
      k("portfast", "Spanning tree portfast options", {
        children: [
          k("default", "Enable portfast by default on all access ports", {
            run: (c) => {
              c.cfg.portfastDefault = c.neg ? undefined : true;
            },
          }),
          k("bpduguard", "Enable BPDU guard by default on all portfast ports", {
            children: [
              k(
                "default",
                "Enable bpdu guard by default on all portfast ports",
                {
                  run: (c) => {
                    c.cfg.bpduGuardDefault = c.neg ? undefined : true;
                  },
                },
              ),
            ],
          }),
        ],
      }),
      k("mode", "Spanning tree operating mode", {
        runNo: (c) => {
          c.cfg.stpMode = undefined;
        },
        children: [
          k("mst", "Multiple spanning tree mode", {
            run: (c) => {
              c.cfg.stpMode = c.neg ? undefined : "mst";
            },
          }),
          k("pvst", "Per-Vlan spanning tree mode", {
            run: (c) => {
              c.cfg.stpMode = undefined;
            },
          }),
          k("rapid-pvst", "Per-Vlan rapid spanning tree mode", {
            run: (c) => {
              c.cfg.stpMode = c.neg ? undefined : "rapid-pvst";
            },
          }),
        ],
      }),
      k("mst", "Multiple spanning tree configuration", {
        children: [
          k("configuration", "Enter MST configuration submode", {
            run: enterMstConfig,
            runNo: (c) => {
              c.cfg.mst = undefined;
            },
          }),
          p(WORD, "MST instance range, example: 0-3,5,7-9", {
            children: [
              k("priority", "Set the bridge priority for the spanning tree", {
                runNo: (c) => setMstPriority(c, 32768),
                children: [
                  bridgePriorityNode((c, value) => setMstPriority(c, value)),
                ],
              }),
              k("root", "Configure switch as root", {
                runNo: (c) => setMstPriority(c, 32768),
                children: [
                  k(
                    "primary",
                    "Configure this switch as primary root for this spanning tree",
                    { run: (c) => setMstPriority(c, "primary") },
                  ),
                  k("secondary", "Configure switch as secondary root", {
                    run: (c) => setMstPriority(c, "secondary"),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("vlan", "VLAN Switch Spanning Tree", {
        children: [
          p(WORD, "VLAN IDs, e.g. 1,3-5,7", {
            children: [
              k("priority", "Set the bridge priority for the spanning tree", {
                runNo: (c) => setBridgePriority(c, 32768),
                children: [
                  p(num(0, 61440), "bridge priority in increments of 4096", {
                    run: (c) => {
                      const value = Number(c.args[1]);
                      if (value % 4096) {
                        c.out.push(
                          "% Bridge Priority must be in increments of 4096.",
                          "% Allowed values are:",
                          "  0     4096  8192  12288 16384 20480 24576 28672",
                          "  32768 36864 40960 45056 49152 53248 57344 61440",
                        );
                        return;
                      }
                      setBridgePriority(c, value);
                    },
                  }),
                ],
              }),
              k("root", "Configure switch as root", {
                runNo: (c) => setBridgePriority(c, 32768),
                children: [
                  k(
                    "primary",
                    "Configure this switch as primary root for this spanning tree",
                    { run: (c) => setBridgePriority(c, "primary") },
                  ),
                  k("secondary", "Configure switch as secondary root", {
                    run: (c) => setBridgePriority(c, "secondary"),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("access-list", "Add an access list entry", {
    only: "routing",
    children: [
      p(
        aclNumber,
        "IP standard access list (1-99, 1300-1999) or extended access list (100-199, 2000-2699)",
        {
          helpRows: [
            ["<1-99>", "IP standard access list"],
            ["<100-199>", "IP extended access list"],
            ["<1300-1999>", "IP standard access list (expanded range)"],
            ["<2000-2699>", "IP extended access list (expanded range)"],
          ],
          runNo: (c) => {
            c.cfg.acls = c.cfg.acls.filter((acl) => acl.name !== c.args[0]);
          },
          children: [
            k("deny", "Specify packets to reject", {
              children: [
                p(LINE, "Source address / protocol", {
                  run: (c) => numberedEntry(c, "deny"),
                  lineHelp: numberedHelp,
                }),
              ],
            }),
            k("permit", "Specify packets to forward", {
              children: [
                p(LINE, "Source address / protocol", {
                  run: (c) => numberedEntry(c, "permit"),
                  lineHelp: numberedHelp,
                }),
              ],
            }),
            k("remark", "Access list entry comment", {
              children: [
                p(LINE, "Comment up to 100 characters", {
                  run: (c) => {
                    const kind = aclKind(c.args[0]);
                    if (!kind) return caretError(c, 1);
                    addEntry(ensureAcl(c, c.args[0], kind, true), {
                      action: "remark",
                      remark: c.args[1],
                    });
                  },
                }),
              ],
            }),
          ],
        },
      ),
    ],
  }),
  k("banner", "Define a login banner", {
    children: [
      k("motd", "Set Message of the Day banner", {
        runNo: (c) => {
          c.cfg.bannerMotd = undefined;
        },
        children: [
          p(LINE, "c banner-text c, where 'c' is a delimiting character", {
            run: setBanner,
          }),
        ],
      }),
    ],
  }),
  k("crypto", "Encryption module", {
    children: [
      k("key", "Long term key operations", {
        children: [
          k("generate", "Generate new keys", {
            children: [
              k("rsa", "Generate RSA keys", {
                run: (c) => rsaGenerate(c),
                children: [
                  k(
                    "general-keys",
                    "Generate a general purpose RSA key pair for signing and encryption",
                    {
                      run: (c) => rsaGenerate(c),
                      children: [
                        k(
                          "modulus",
                          "Provide number of modulus bits on the command line",
                          {
                            children: [
                              p(
                                num(360, 4096),
                                "size of the key modulus [360-4096]",
                                {
                                  run: (c) => rsaGenerate(c, Number(c.args[0])),
                                },
                              ),
                            ],
                          },
                        ),
                      ],
                    },
                  ),
                  k(
                    "modulus",
                    "Provide number of modulus bits on the command line",
                    {
                      children: [
                        p(
                          num(360, 4096),
                          "size of the key modulus [360-4096]",
                          { run: (c) => rsaGenerate(c, Number(c.args[0])) },
                        ),
                      ],
                    },
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("enable", "Modify enable password parameters", {
    children: [
      k("password", "Assign the privileged level password", {
        runNo: (c) => {
          c.cfg.enablePassword = undefined;
        },
        children: [
          p(LINE, "The UNENCRYPTED (cleartext) 'enable' password", {
            run: (c) => {
              c.cfg.enablePassword = c.args[0];
            },
          }),
        ],
      }),
      k(
        "algorithm-type",
        "Algorithm to use for hashing the plaintext 'enable' secret",
        {
          children: ALGORITHMS.map(([name, help, type]) =>
            k(name, help, {
              children: [
                k("secret", "Assign the privileged level secret", {
                  children: [
                    p(LINE, "The UNENCRYPTED (cleartext) 'enable' secret", {
                      run: (c) => {
                        c.cfg.enableSecret = c.args[0];
                        c.cfg.enableSecretType = type === 5 ? undefined : type;
                      },
                    }),
                  ],
                }),
              ],
            }),
          ),
        },
      ),
      k("secret", "Assign the privileged level secret", {
        runNo: (c) => {
          c.cfg.enableSecret = undefined;
          c.cfg.enableSecretType = undefined;
        },
        children: [
          k("0", "Specifies an UNENCRYPTED password will follow", {
            children: [
              p(WORD, "The UNENCRYPTED (cleartext) 'enable' secret", {
                run: (c) => {
                  c.cfg.enableSecret = c.args[0];
                  c.cfg.enableSecretType = undefined;
                },
              }),
            ],
          }),
          p(LINE, "The UNENCRYPTED (cleartext) 'enable' secret", {
            run: (c) => {
              c.cfg.enableSecret = c.args[0];
              c.cfg.enableSecretType = undefined;
            },
          }),
        ],
      }),
    ],
  }),
  k("hostname", "Set system's network name", {
    runNo: (c) => {
      c.cfg.hostname = defaultHostname(c);
    },
    children: [
      p(WORD, "This system's network name", {
        run: setHostname,
        runNo: (c) => {
          c.cfg.hostname = defaultHostname(c);
        },
      }),
    ],
  }),
  k("interface", "Select an interface to configure", {
    children: [
      p({ type: "iface", create: true }, "", {
        run: enterInterface,
        runNo: (c) => {
          const ifc = findIface(c.dev, c.args[0]);
          if (!ifc || ifc.kind === "ethernet" || ifc.name === "Vlan1") {
            c.out.push("% Physical interfaces cannot be deleted");
            return;
          }
          changeState(c, () => {
            c.cfg.ifaces = c.cfg.ifaces.filter((item) => item !== ifc);
          });
        },
      }),
      k("range", "interface range command", {
        children: [
          p(LINE, "Interface range", { run: enterRange, lineHelp: rangeHelp }),
        ],
      }),
    ],
  }),
  k("ip", "Global IP configuration subcommands", {
    children: [
      prefixListNode,
      k("default-gateway", "Specify default gateway (if not routing IP)", {
        only: "switch",
        runNo: (c) => {
          c.cfg.defaultGateway = undefined;
        },
        children: [
          p(IP, "IP address of default gateway", {
            run: (c) => {
              c.cfg.defaultGateway = c.neg ? undefined : c.args[0];
            },
          }),
        ],
      }),
      k("access-list", "Named access list", {
        only: "routing",
        children: [
          k("resequence", "Resequence Access List", {
            children: [
              p(WORD, "Access list number or name", {
                helpRows: [
                  ["<1-199>", "IP access list"],
                  ["<1300-2699>", "IP expanded access list"],
                  ["WORD", "Access-list name"],
                ],
                children: [
                  p(num(1, 2147483647), "Starting Sequence Number", {
                    children: [
                      p(
                        num(1, 2147483647),
                        "Step to increment the sequence number",
                        {
                          // Renumber every entry: the first gets the start, each next one start + n × step.
                          run: (c) => {
                            const acl = findAcl(c.cfg, c.args[0]);
                            if (!acl) {
                              c.out.push(
                                `% Access list ${c.args[0]} doesn't exist`,
                              );
                              return;
                            }
                            const start = Number(c.args[1]);
                            const step = Number(c.args[2]);
                            [...acl.entries]
                              .sort((a, b) => a.seq - b.seq)
                              .forEach((entry, index) => {
                                entry.seq = start + index * step;
                              });
                          },
                        },
                      ),
                    ],
                  }),
                ],
              }),
            ],
          }),
          ...(["standard", "extended"] as const).map((kind) =>
            k(
              kind,
              kind === "standard"
                ? "Standard Access List"
                : "Extended Access List",
              {
                children: [
                  p(WORD, "Access-list name or number", {
                    helpRows:
                      kind === "standard"
                        ? [
                            ["<1-99>", "Standard IP access-list number"],
                            [
                              "<1300-1999>",
                              "Standard IP access-list number (expanded range)",
                            ],
                            ["WORD", "Access-list name"],
                          ]
                        : [
                            ["<100-199>", "Extended IP access-list number"],
                            [
                              "<2000-2699>",
                              "Extended IP access-list number (expanded range)",
                            ],
                            ["WORD", "Access-list name"],
                          ],
                    run: (c) => {
                      const name = c.args[0];
                      const numberedKind = aclKind(name);
                      if (/^\d+$/.test(name) && numberedKind !== kind)
                        return caretError(c, 3);
                      const existing = findAcl(c.cfg, name);
                      if (existing && existing.kind !== kind) {
                        c.out.push(
                          `% A named ${existing.kind} IP access list with this name already exists`,
                        );
                        return;
                      }
                      ensureAcl(c, name, kind, !!numberedKind);
                      c.s.mode =
                        kind === "standard"
                          ? "config-std-nacl"
                          : "config-ext-nacl";
                      c.s.aclSel = name;
                    },
                    runNo: (c) => {
                      c.cfg.acls = c.cfg.acls.filter(
                        (acl) => acl.name !== c.args[0],
                      );
                    },
                  }),
                ],
              },
            ),
          ),
        ],
      }),
      k("nat", "NAT configuration commands", {
        only: "routing",
        children: [
          k("inside", "Inside address translation", {
            children: [
              k("source", "Source address translation", {
                children: [
                  k("list", "Specify access list describing local addresses", {
                    children: [
                      p(
                        WORD,
                        "Access list number or name for local addresses",
                        {
                          children: [
                            k(
                              "interface",
                              "Specify interface for global address",
                              {
                                children: [
                                  p(IFACE, "", {
                                    run: (c) =>
                                      setDynamicNat(c, {
                                        acl: c.args[0],
                                        iface: c.args[1],
                                        overload: false,
                                      }),
                                    children: [
                                      k(
                                        "overload",
                                        "Overload an address translation",
                                        {
                                          run: (c) =>
                                            setDynamicNat(c, {
                                              acl: c.args[0],
                                              iface: c.args[1],
                                              overload: true,
                                            }),
                                        },
                                      ),
                                    ],
                                  }),
                                ],
                              },
                            ),
                            k("pool", "Name pool of global addresses", {
                              children: [
                                p(WORD, "Pool name for global addresses", {
                                  run: (c) =>
                                    setDynamicNat(c, {
                                      acl: c.args[0],
                                      pool: c.args[1],
                                      overload: false,
                                    }),
                                  children: [
                                    k(
                                      "overload",
                                      "Overload an address translation",
                                      {
                                        run: (c) =>
                                          setDynamicNat(c, {
                                            acl: c.args[0],
                                            pool: c.args[1],
                                            overload: true,
                                          }),
                                      },
                                    ),
                                  ],
                                }),
                              ],
                            }),
                          ],
                        },
                      ),
                    ],
                  }),
                  k("static", "Specify static local->global mapping", {
                    children: [
                      ...(["tcp", "udp"] as const).map((proto) =>
                        k(
                          proto,
                          `${proto === "tcp" ? "Transmission Control" : "User Datagram"} Protocol`,
                          {
                            children: [
                              p(IP, "Inside local IP address", {
                                children: [
                                  p(num(1, 65535), "Local UDP/TCP port", {
                                    children: [
                                      p(IP, "Inside global IP address", {
                                        children: [
                                          p(
                                            num(1, 65535),
                                            "Global UDP/TCP port",
                                            {
                                              run: (c) =>
                                                setStaticPat(
                                                  c,
                                                  proto,
                                                  c.args[2],
                                                  undefined,
                                                ),
                                            },
                                          ),
                                        ],
                                      }),
                                      k(
                                        "interface",
                                        "Specify interface for global address",
                                        {
                                          children: [
                                            p(IFACE, "", {
                                              children: [
                                                p(
                                                  num(1, 65535),
                                                  "Global UDP/TCP port",
                                                  {
                                                    run: (c) =>
                                                      setStaticPat(
                                                        c,
                                                        proto,
                                                        undefined,
                                                        c.args[2],
                                                      ),
                                                  },
                                                ),
                                              ],
                                            }),
                                          ],
                                        },
                                      ),
                                    ],
                                  }),
                                ],
                              }),
                            ],
                          },
                        ),
                      ),
                      p(IP, "Inside local IP address", {
                        children: [
                          p(IP, "Inside global IP address", {
                            run: (c) => {
                              const nat = natConfig(c.cfg);
                              nat.statics = nat.statics.filter(
                                (item) =>
                                  item.local !== c.args[0] &&
                                  item.global !== c.args[1],
                              );
                              if (!c.neg)
                                nat.statics.push({
                                  local: c.args[0],
                                  global: c.args[1],
                                });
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
          k("pool", "Define pool of addresses", {
            children: [
              p(WORD, "Pool name", {
                runNo: (c) => {
                  const nat = natConfig(c.cfg);
                  nat.pools = nat.pools.filter(
                    (pool) => pool.name !== c.args[0],
                  );
                },
                children: [
                  p(IP, "Start IP address", {
                    children: [
                      p(IP, "End IP address", {
                        children: [
                          k("netmask", "Specify the network mask", {
                            children: [
                              p(IP, "Network mask", {
                                run: (c) => {
                                  const [name, start, end, mask] = c.args;
                                  if (
                                    ipToInt(end) < ipToInt(start) ||
                                    networkOf(start, mask) !==
                                      networkOf(end, mask)
                                  ) {
                                    c.out.push(
                                      "%Pool " +
                                        name +
                                        " mask " +
                                        mask +
                                        " too small; should be at least " +
                                        mask,
                                    );
                                    return;
                                  }
                                  const nat = natConfig(c.cfg);
                                  nat.pools = nat.pools.filter(
                                    (pool) => pool.name !== name,
                                  );
                                  nat.pools.push({ name, start, end, mask });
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
        ],
      }),
      k("arp", "IP ARP global configuration", {
        only: "switch",
        children: [
          k("inspection", "Arp Inspection configuration", {
            children: [
              k("vlan", "Enable/Disable ARP Inspection on vlans", {
                children: [
                  p(WORD, "vlan range, example: 1,3-5,7,9-11", {
                    run: (c) => setVlanList(c, "dai"),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("dhcp", "Configure DHCP server and relay parameters", {
        children: [
          k("snooping", "DHCP Snooping", {
            only: "switch",
            run: (c) => {
              snooping(c).enabled = !c.neg;
            },
            children: [
              k("vlan", "DHCP Snooping vlan", {
                children: [
                  p(
                    WORD,
                    "DHCP Snooping vlan first number or vlan range, example: 1,3-5,7,9-11",
                    { run: (c) => setVlanList(c, "vlans") },
                  ),
                ],
              }),
              k("information", "DHCP Snooping information", {
                children: [
                  k("option", "DHCP Snooping information option", {
                    run: (c) => {
                      snooping(c).option82 = !c.neg;
                    },
                  }),
                ],
              }),
            ],
          }),
          k(
            "excluded-address",
            "Prevent DHCP from assigning certain addresses",
            {
              only: "routing",
              children: [
                p(IP, "Low IP address", {
                  run: (c) => setExcluded(c, c.args[0], c.args[0]),
                  children: [
                    p(IP, "High IP address", {
                      run: (c) => setExcluded(c, c.args[0], c.args[1]),
                    }),
                  ],
                }),
              ],
            },
          ),
          k("pool", "Configure DHCP address pools", {
            only: "routing",
            children: [
              p(WORD, "Pool name", {
                run: (c) => {
                  if (!c.cfg.dhcpPools.some((pool) => pool.name === c.args[0]))
                    c.cfg.dhcpPools.push({ name: c.args[0] });
                  c.s.mode = "config-dhcp";
                  c.s.dhcpSel = c.args[0];
                },
                runNo: (c) => {
                  c.cfg.dhcpPools = c.cfg.dhcpPools.filter(
                    (pool) => pool.name !== c.args[0],
                  );
                },
              }),
            ],
          }),
        ],
      }),
      k("domain-lookup", "Enable IP Domain Name System hostname translation", {
        run: (c) => {
          c.cfg.domainLookup = !c.neg;
        },
      }),
      k("dns", "Configure DNS server for a zone", {
        children: [
          k("server", "Enable DNS server", {
            run: (c) => {
              c.cfg.dnsServer = c.neg ? undefined : true;
            },
          }),
        ],
      }),
      k("host", "Add an entry to the ip hostname table", {
        children: [
          p(WORD, "Name of host", {
            runNo: (c) => {
              if (c.cfg.hosts) delete c.cfg.hosts[c.args[0].toLowerCase()];
            },
            children: [
              p(IP, "Host IP address", {
                run: (c) => {
                  const name = c.args[0].toLowerCase();
                  if (c.neg) {
                    if (c.cfg.hosts) delete c.cfg.hosts[name];
                    return;
                  }
                  c.cfg.hosts = { ...(c.cfg.hosts ?? {}), [name]: c.args[1] };
                },
              }),
            ],
          }),
        ],
      }),
      k("domain-name", "Define the default domain name", {
        runNo: (c) => {
          c.cfg.domainName = undefined;
        },
        children: [
          p(WORD, "Default domain name", {
            run: (c) => {
              c.cfg.domainName = c.neg ? undefined : c.args[0];
            },
          }),
        ],
      }),
      k("route", "Establish static routes", {
        only: "routing",
        children: [
          p(IP, "Destination prefix", {
            children: [
              p(IP, "Destination prefix mask", {
                runNo: (c) => addRoute(c, {}),
                children: [
                  p(IP, "Forwarding router's address", {
                    run: (c) => addRoute(c, { nextHop: c.args[2] }),
                    children: [
                      p(num(1, 255), "Distance metric for this route", {
                        run: (c) =>
                          addRoute(
                            c,
                            { nextHop: c.args[2] },
                            Number(c.args[3]),
                          ),
                      }),
                    ],
                  }),
                  p(IFACE, "", {
                    run: (c) => addRoute(c, { exitIface: c.args[2] }),
                    children: [
                      p(IP, "Forwarding router's address", {
                        run: (c) =>
                          addRoute(c, {
                            exitIface: c.args[2],
                            nextHop: c.args[3],
                          }),
                      }),
                      p(num(1, 255), "Distance metric for this route", {
                        run: (c) =>
                          addRoute(
                            c,
                            { exitIface: c.args[2] },
                            Number(c.args[3]),
                          ),
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      k("routing", "Enable IP routing", {
        only: "routing",
        run: (c) => {
          c.cfg.ipRouting = !c.neg;
        },
      }),
      k("ssh", "Configure ssh options", {
        children: [
          k("version", "Specify protocol version supported", {
            runNo: (c) => {
              c.cfg.sshVersion = undefined;
            },
            children: [
              p(num(1, 2), "Protocol version", {
                run: (c) => {
                  c.cfg.sshVersion = c.neg
                    ? undefined
                    : (Number(c.args[0]) as 1 | 2);
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("line", "Configure a terminal line", {
    children: [
      k("console", "Primary terminal line", {
        children: [
          p(num(0, 0), "First Line number", {
            run: (c) => {
              c.s.mode = "config-line";
              c.s.lineSel = "con";
            },
          }),
        ],
      }),
      k("vty", "Virtual terminal", {
        children: [
          p(num(0, 15), "First Line number", {
            run: (c) => {
              c.s.mode = "config-line";
              c.s.lineSel = "vty";
            },
            children: [
              p(num(1, 15), "Last Line number", {
                run: (c) => {
                  c.s.mode = "config-line";
                  c.s.lineSel = "vty";
                  c.cfg.vtyLast = Math.max(c.cfg.vtyLast, Number(c.args[1]));
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  routeMapNode,
  k("router", "Enable a routing process", {
    only: "routing",
    children: [
      routerBgpNode,
      k("ospf", "Open Shortest Path First (OSPF)", {
        children: [
          p(num(1, 65535), "Process ID", {
            run: (c) => {
              const pid = Number(c.args[0]);
              if (!c.cfg.ospf.some((item) => item.pid === pid))
                c.cfg.ospf.push({ pid, networks: [], passive: [] });
              c.s.mode = "config-router";
              c.s.ospfSel = pid;
            },
            runNo: (c) => {
              c.cfg.ospf = c.cfg.ospf.filter(
                (item) => item.pid !== Number(c.args[0]),
              );
            },
          }),
        ],
      }),
    ],
  }),
  k("service", "Modify use of network based services", {
    children: [
      k("password-encryption", "Encrypt system passwords", {
        run: (c) => {
          c.cfg.servicePasswordEncryption = !c.neg;
        },
      }),
      k("timestamps", "Timestamp debug/log messages", {
        children: (["log", "debug"] as const).map((kind) =>
          k(
            kind,
            kind === "log"
              ? "Timestamp log messages"
              : "Timestamp debug messages",
            {
              run: (c) => {
                setTimestamps(c, kind);
              },
              children: [
                k("datetime", "Timestamp with date and time", {
                  run: (c) => {
                    setTimestamps(c, kind);
                  },
                  children: [
                    k("msec", "Include milliseconds in timestamp", {
                      run: (c) => {
                        setTimestamps(c, kind);
                      },
                    }),
                  ],
                }),
              ],
            },
          ),
        ),
      }),
    ],
  }),
  k("username", "Establish User Name Authentication", {
    children: [
      p(WORD, "User name", {
        runNo: (c) => {
          c.cfg.users = c.cfg.users.filter((user) => user.name !== c.args[0]);
        },
        children: [
          ...userSecretNodes(),
          k("privilege", "Set user privilege level", {
            children: [
              p(num(0, 15), "User privilege level", {
                children: userSecretNodes((c) => Number(c.args[1])),
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("vlan", "Vlan commands", {
    only: "switch",
    children: [
      p(num(1, 4094), "ISL VLAN IDs 1-1005", {
        run: setVlanMode,
        runNo: removeVlan,
      }),
    ],
  }),
];

/* ---------- interface configuration ---------- */

function setShutdown(c: Ctx, shut: boolean) {
  changeState(c, () => {
    for (const ifc of selected(c)) {
      ifc.shutdown = shut;
      if (shut) ifc.errDisabled = false;
    }
  });
}

const MAC_RE = /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i;

function portSecurity(
  c: Ctx,
  change: (
    ps: NonNullable<Iface["switchport"]>["security"] & object,
    ifc: Iface,
  ) => string | void,
) {
  for (const ifc of selected(c)) {
    const sp = ifc.switchport!;
    sp.security ??= defaultSecurity();
    const message = change(sp.security, ifc);
    if (message) {
      c.out.push(message);
      return;
    }
  }
}

function setIpAddress(c: Ctx) {
  const [ip, mask] = c.args;
  const prefix = maskToPrefix(mask);

  if (prefix === null) {
    c.out.push(`Bad mask ${hexMask(mask)} for address ${ip}`);
    return;
  }
  if (
    prefix < 31 &&
    (networkOf(ip, mask) === ip || broadcastOf(ip, mask) === ip)
  ) {
    c.out.push(`Bad mask /${prefix} for address ${ip}`);
    return;
  }

  for (const ifc of selected(c)) {
    if (ifc.switchport) {
      c.out.push("% IP addresses may not be configured on L2 links.");
      continue;
    }
    if (ifc.kind === "subif" && ifc.dot1q === undefined) {
      c.out.push(
        "",
        "% Configuring IP routing on a LAN subinterface is only allowed if that",
        "subinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,",
        "or ISL vLAN.",
        "",
      );
      continue;
    }
    const clash = c.cfg.ifaces.find(
      (other) =>
        other !== ifc &&
        other.ip &&
        other.mask &&
        overlaps(ip, mask, other.ip, other.mask),
    );
    if (clash) {
      c.out.push(`% ${networkOf(ip, mask)} overlaps with ${clash.name}`);
      continue;
    }
    changeState(c, () => {
      ifc.ip = ip;
      ifc.mask = mask;
      ifc.method = "manual";
    });
  }
}

function setIpv6(
  c: Ctx,
  change: (v6: NonNullable<Iface["ipv6"]>, ifc: Iface) => void,
) {
  for (const ifc of selected(c)) {
    if (ifc.switchport) {
      c.out.push("% IPv6 addresses may not be configured on L2 links.");
      continue;
    }
    ifc.ipv6 ??= { addrs: [] };
    change(ifc.ipv6, ifc);
    if (!ifc.ipv6.addrs.length && !ifc.ipv6.enabled && !ifc.ipv6.autoconfig)
      ifc.ipv6 = undefined;
  }
}

function setIpv6Address(c: Ctx, eui: boolean) {
  const parsed = parsePrefix6(c.args[0])!;
  const kind = kindOf6(parsed.value);
  if (kind === "multicast" || kind === "unspecified" || kind === "loopback") {
    c.out.push(`% Invalid address ${format6(parsed.value, true)}`);
    return;
  }
  if (eui && parsed.prefix > 64) {
    c.out.push("% Prefix length must be 64 or less for EUI-64 addresses");
    return;
  }
  const addr = format6(
    eui ? networkOf6(parsed.value, parsed.prefix) : parsed.value,
  );
  setIpv6(c, (v6) => {
    v6.addrs = v6.addrs.filter(
      (item) =>
        !(
          item.addr === addr &&
          item.prefix === parsed.prefix &&
          !item.linkLocal
        ),
    );
    if (!c.neg)
      v6.addrs.push({
        addr,
        prefix: parsed.prefix,
        ...(eui ? { eui64: true } : {}),
      });
  });
}

function setIpv6LinkLocal(c: Ctx) {
  const value = parse6(c.args[0])!;
  if (kindOf6(value) !== "link-local") {
    c.out.push("% Invalid link-local address");
    return;
  }
  setIpv6(c, (v6) => {
    v6.addrs = v6.addrs.filter((item) => !item.linkLocal);
    if (!c.neg)
      v6.addrs.push({ addr: format6(value), prefix: 64, linkLocal: true });
  });
}

function setSwitchportMode(
  c: Ctx,
  mode: "access" | "trunk" | "dynamic auto" | "dynamic desirable",
) {
  // Switches that also do ISL must be told which encapsulation to use before a port can be forced to trunk.
  if (
    mode === "trunk" &&
    selected(c).some(
      (ifc) => trunkEncap(c.dev, ifc.switchport!) === "negotiate",
    )
  ) {
    c.out.push(AUTO_TRUNK_REJECTED);
    return;
  }
  for (const ifc of selected(c)) {
    const sp = ifc.switchport!;
    const wasTrunk = isTrunk(ifc);
    sp.mode = mode;
    if (mode.startsWith("dynamic")) sp.nonegotiate = false;
    if (wasTrunk !== isTrunk(ifc) && physUp(c.t, c.dev, ifc)) {
      c.log([
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to down`,
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to up`,
      ]);
    }
  }
}

/** switchport trunk encapsulation dot1q | isl | negotiate (only 802.1Q on switches without ISL). */
function setTrunkEncap(c: Ctx, encap: "negotiate" | "isl" | "dot1q") {
  if (!supportsIsl(c.dev)) return;
  if (
    encap === "negotiate" &&
    selected(c).some((ifc) => ifc.switchport!.mode === "trunk")
  ) {
    c.out.push(AUTO_TRUNK_REJECTED);
    return;
  }
  changeState(c, () => {
    for (const ifc of selected(c))
      ifc.switchport!.encap = encap === "negotiate" ? undefined : encap;
  });
}

function setAccessVlan(c: Ctx) {
  const id = c.neg ? 1 : Number(c.args[0]);
  if (!vlanExists(c.dev, id)) {
    c.out.push(`% Access VLAN does not exist. Creating vlan ${id}`);
    ensureVlan(c, id);
  }
  changeState(c, () => {
    for (const ifc of selected(c)) ifc.switchport!.accessVlan = id;
  });
}

function setAllowed(c: Ctx, action: "set" | "add" | "remove" | "all") {
  for (const ifc of selected(c)) {
    const sp = ifc.switchport!;
    if (action === "all" || c.neg) {
      sp.allowed = "all";
      continue;
    }
    const list = parseVlanList(c.args[0]);
    if (!list) {
      c.out.push(
        "Command rejected: Bad VLAN list - character #1 is a non-numeric",
        "character ('" + c.args[0][0] + "').",
      );
      return;
    }
    const current =
      sp.allowed === "all"
        ? Array.from({ length: 4094 }, (_, index) => index + 1)
        : (parseVlanList(sp.allowed) ?? []);
    let next = list;
    if (action === "add") next = [...current, ...list];
    if (action === "remove")
      next = current.filter((vlan) => !list.includes(vlan));
    const unique = [...new Set(next)].sort((a, b) => a - b);
    sp.allowed = unique.length === 4094 ? "all" : compressVlans(unique);
  }
}

const isSubif = selIs((ifc) => ifc.kind === "subif");

function setEncapsulation(c: Ctx, native: boolean) {
  const vlan = Number(c.args[0]);
  changeState(c, () => {
    for (const ifc of selected(c)) {
      ifc.dot1q = vlan;
      ifc.dot1qNative = native;
    }
  });
}

function currentPool(c: Ctx) {
  return c.cfg.dhcpPools.find((pool) => pool.name === c.s.dhcpSel)!;
}

function switchportOnly(nodes: Node[]): Node[] {
  return nodes.map((node) => ({ ...node, avail: isSwitchport }));
}

/** "no switchport" turns an L3 switch port into a routed port; "switchport" turns it back. */
function setRoutedPort(c: Ctx, routed: boolean) {
  for (const ifc of selected(c)) {
    if (ifc.kind !== "ethernet" || routed === !ifc.switchport) continue;
    const up = physUp(c.t, c.dev, ifc);
    if (routed) {
      ifc.switchport = undefined;
    } else {
      ifc.switchport = defaultSwitchport();
      ifc.ip = undefined;
      ifc.mask = undefined;
    }
    if (up) {
      c.log([
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to down`,
        `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc.name}, changed state to up`,
      ]);
    }
  }
}

const ifaceRoots: Node[] = [
  k("channel-group", "Etherchannel/port bundling configuration", {
    avail: (dev, sess) =>
      dev.kind === "switch" && isEthernet(dev, sess) && isSwitchport(dev, sess),
    runNo: leaveChannelGroup,
    children: [
      p(num(1, 48), "Channel group number", {
        runNo: leaveChannelGroup,
        children: [
          k("mode", "Etherchannel Mode of the interface", {
            children: (
              [
                ["active", "Enable LACP unconditionally"],
                ["auto", "Enable PAgP only if a PAgP device is detected"],
                ["desirable", "Enable PAgP unconditionally"],
                ["on", "Enable Etherchannel only"],
                ["passive", "Enable LACP only if a LACP device is detected"],
              ] as const
            ).map(([mode, help]) =>
              k(mode, help, { run: (c) => channelGroup(c, mode) }),
            ),
          }),
        ],
      }),
    ],
  }),
  k("standby", "HSRP interface configuration commands", {
    only: "routing",
    avail: isRoutedL3,
    children: [
      p(num(0, 255), "group number", {
        children: hsrpNodes((c) => Number(c.args[0])),
      }),
      ...hsrpNodes(() => 0),
      k("version", "HSRP version", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.hsrpVersion = undefined;
        },
        children: (["1", "2"] as const).map((v) =>
          k(v, `Version ${v}`, {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.hsrpVersion = v === "2" ? 2 : undefined;
            },
          }),
        ),
      }),
    ],
  }),
  k("description", "Interface specific description", {
    runNo: (c) => {
      for (const ifc of selected(c)) ifc.description = undefined;
    },
    children: [
      p(LINE, "Up to 240 characters describing this interface", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.description = c.args[0];
        },
      }),
    ],
  }),
  k("bandwidth", "Set bandwidth informational parameter", {
    runNo: (c) => {
      for (const ifc of selected(c)) ifc.bandwidthCfg = undefined;
    },
    children: [
      p(num(1, 10000000), "Bandwidth in kilobits", {
        run: (c) => {
          for (const ifc of selected(c))
            ifc.bandwidthCfg = c.neg ? undefined : Number(c.args[0]);
        },
      }),
    ],
  }),
  k("duplex", "Configure duplex operation.", {
    avail: isEthernet,
    runNo: (c) => {
      for (const ifc of selected(c)) ifc.duplex = "auto";
    },
    children: (["auto", "full", "half"] as const).map((value) =>
      k(
        value,
        value === "auto"
          ? "Enable AUTO duplex configuration"
          : `Force ${value}-duplex operation`,
        {
          run: (c) => {
            for (const ifc of selected(c)) ifc.duplex = value;
          },
        },
      ),
    ),
  }),
  k("interface", "Select an interface to configure", {
    children: [
      p({ type: "iface", create: true }, "", { run: enterInterface }),
      k("range", "interface range command", {
        children: [
          p(LINE, "Interface range", { run: enterRange, lineHelp: rangeHelp }),
        ],
      }),
    ],
  }),
  k("encapsulation", "Set encapsulation type for an interface", {
    avail: isSubif,
    children: [
      k("dot1Q", "IEEE 802.1Q Virtual LAN", {
        children: [
          p(num(1, 4094), "IEEE 802.1Q VLAN ID", {
            run: (c) => setEncapsulation(c, false),
            children: [
              k("native", "Make this as native vlan", {
                run: (c) => setEncapsulation(c, true),
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("ip", "Interface Internet Protocol config commands", {
    avail: (dev, s) =>
      isL3(dev, s) ||
      isSwitchport(dev, s) ||
      (dev.ios!.family === "l3switch" && isEthernet(dev, s)),
    children: [
      k("mtu", "Set IP Maximum Transmission Unit", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.mtu = undefined;
        },
        children: [
          p(num(68, 1500), "MTU (bytes)", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.mtu =
                  c.neg || Number(c.args[0]) === 1500
                    ? undefined
                    : Number(c.args[0]);
            },
          }),
        ],
      }),
      k("ospf", "OSPF interface commands", {
        only: "routing",
        children: [
          p(num(1, 65535), "Process ID", {
            children: [
              k("area", "Set the OSPF area ID", {
                children: [
                  p(num(0, 4294967295), "OSPF area ID as a decimal value", {
                    run: (c) => {
                      for (const ifc of selected(c))
                        ifc.ospfArea = c.neg
                          ? undefined
                          : { pid: Number(c.args[0]), area: c.args[1] };
                    },
                  }),
                ],
              }),
            ],
          }),
          k("cost", "Interface cost", {
            runNo: (c) => {
              for (const ifc of selected(c)) ifc.ospfCost = undefined;
            },
            children: [
              p(num(1, 65535), "Cost", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.ospfCost = c.neg ? undefined : Number(c.args[0]);
                },
              }),
            ],
          }),
          k("network", "Network type", {
            runNo: (c) => {
              for (const ifc of selected(c)) ifc.ospfNetwork = undefined;
            },
            children: [
              k("broadcast", "Specify OSPF broadcast multi-access network", {
                run: (c) => {
                  for (const ifc of selected(c)) ifc.ospfNetwork = undefined;
                },
              }),
              k("point-to-point", "Specify OSPF point-to-point network", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.ospfNetwork = c.neg ? undefined : "point-to-point";
                },
              }),
            ],
          }),
          k(
            "dead-interval",
            "Interval after which a neighbor is declared dead",
            {
              runNo: (c) => {
                for (const ifc of selected(c)) ifc.ospfDead = undefined;
              },
              children: [
                p(num(1, 65535), "Seconds", {
                  run: (c) => {
                    for (const ifc of selected(c))
                      ifc.ospfDead = c.neg ? undefined : Number(c.args[0]);
                  },
                }),
              ],
            },
          ),
          k("hello-interval", "Time between HELLO packets", {
            runNo: (c) => {
              for (const ifc of selected(c)) ifc.ospfHello = undefined;
            },
            children: [
              p(num(1, 65535), "Seconds", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.ospfHello = c.neg ? undefined : Number(c.args[0]);
                },
              }),
            ],
          }),
          k("priority", "Router priority", {
            runNo: (c) => {
              for (const ifc of selected(c)) ifc.ospfPriority = undefined;
            },
            children: [
              p(num(0, 255), "Priority", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.ospfPriority = c.neg ? undefined : Number(c.args[0]);
                },
              }),
            ],
          }),
        ],
      }),
      k("policy", "Enable policy routing", {
        only: "routing",
        children: [
          k("route-map", "Policy route map", {
            runNo: (c) => {
              for (const ifc of selected(c)) ifc.policy = undefined;
            },
            children: [
              p(WORD, "Route map name", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.policy = c.neg ? undefined : c.args[0];
                },
              }),
            ],
          }),
        ],
      }),
      k("nat", "NAT interface commands", {
        only: "routing",
        children: (["inside", "outside"] as const).map((role) =>
          k(
            role,
            `${role === "inside" ? "Inside" : "Outside"} interface for address translation`,
            {
              run: (c) => {
                for (const ifc of selected(c))
                  ifc.nat = c.neg ? undefined : role;
              },
            },
          ),
        ),
      }),
      k("access-group", "Specify access control for packets", {
        children: [
          p(WORD, "IP access list (standard or extended)", {
            children: (["in", "out"] as const).map((dir) =>
              k(dir, dir === "in" ? "inbound packets" : "outbound packets", {
                run: (c) => {
                  for (const ifc of selected(c)) {
                    if (dir === "in") ifc.aclIn = c.neg ? undefined : c.args[0];
                    else ifc.aclOut = c.neg ? undefined : c.args[0];
                  }
                },
              }),
            ),
          }),
        ],
      }),
      k("helper-address", "Specify a destination address for UDP broadcasts", {
        children: [
          p(IP, "IP destination address", {
            run: (c) => {
              for (const ifc of selected(c)) {
                const list = (ifc.helpers ?? []).filter(
                  (item) => item !== c.args[0],
                );
                ifc.helpers = c.neg ? list : [...list, c.args[0]];
              }
            },
          }),
        ],
      }),
      k("address", "Set the IP address of an interface", {
        runNo: (c) =>
          changeState(c, () => {
            for (const ifc of selected(c)) {
              ifc.ip = undefined;
              ifc.mask = undefined;
            }
          }),
        children: [
          p(IP, "IP address", {
            children: [p(IP, "IP subnet mask", { run: setIpAddress })],
          }),
          k("dhcp", "IP Address negotiated via DHCP", {
            run: (c) =>
              changeState(c, () => {
                for (const ifc of selected(c)) {
                  if (ifc.switchport) continue;
                  ifc.dhcpClient = !c.neg || undefined;
                  ifc.ip = undefined;
                  ifc.mask = undefined;
                  ifc.dhcpGateway = undefined;
                  ifc.method = c.neg ? "unset" : "DHCP";
                }
              }),
          }),
        ],
      }),
      k("dhcp", "DHCP snooping on this interface", {
        avail: isSwitchport,
        children: [
          k("snooping", "DHCP Snooping configuration", {
            children: [
              k("trust", "DHCP Snooping trust config", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.switchport!.snoopTrust = !c.neg || undefined;
                },
              }),
              k("limit", "DHCP Snooping limit", {
                children: [
                  k("rate", "DHCP Snooping rate limit", {
                    runNo: (c) => {
                      for (const ifc of selected(c))
                        ifc.switchport!.snoopRate = undefined;
                    },
                    children: [
                      p(num(1, 2048), "DHCP snooping rate limit", {
                        run: (c) => {
                          for (const ifc of selected(c))
                            ifc.switchport!.snoopRate = c.neg
                              ? undefined
                              : Number(c.args[0]);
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
      k("arp", "Configure ARP inspection on this interface", {
        avail: isSwitchport,
        children: [
          k("inspection", "Arp Inspection configuration", {
            children: [
              k("trust", "Configure Trust state", {
                run: (c) => {
                  for (const ifc of selected(c))
                    ifc.switchport!.daiTrust = !c.neg || undefined;
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("cdp", "CDP interface subcommands", {
    avail: isEthernet,
    children: [
      k("enable", "Enable CDP on interface", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.cdp = c.neg ? false : undefined;
        },
      }),
    ],
  }),
  k("lldp", "LLDP interface subcommands", {
    avail: isEthernet,
    children: [
      k("transmit", "Enable LLDP transmission on interface", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.lldpTx = c.neg ? false : undefined;
        },
      }),
      k("receive", "Enable LLDP reception on interface", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.lldpRx = c.neg ? false : undefined;
        },
      }),
    ],
  }),
  k("ipv6", "IPv6 interface subcommands", {
    avail: isL3,
    children: [
      k("address", "Configure IPv6 address on interface", {
        runNo: (c) => {
          for (const ifc of selected(c)) if (ifc.ipv6) ifc.ipv6.addrs = [];
        },
        children: [
          k("autoconfig", "Obtain address using autoconfiguration", {
            run: (c) =>
              setIpv6(c, (v6) => {
                v6.autoconfig = c.neg ? undefined : true;
              }),
          }),
          p(IPV6_PREFIX, "IPv6 prefix", {
            run: (c) => setIpv6Address(c, false),
            children: [
              k("eui-64", "Use eui-64 interface identifier", {
                run: (c) => setIpv6Address(c, true),
              }),
            ],
          }),
          p(IPV6, "IPv6 link-local address", {
            children: [
              k("link-local", "Use link-local address", {
                run: setIpv6LinkLocal,
              }),
            ],
          }),
        ],
      }),
      k("enable", "Enable IPv6 on interface", {
        run: (c) =>
          setIpv6(c, (v6) => {
            v6.enabled = c.neg ? undefined : true;
          }),
      }),
      ipv6OspfIfNode,
    ],
  }),
  k("shutdown", "Shutdown the selected interface", {
    run: (c) => setShutdown(c, !c.neg),
  }),
  k("spanning-tree", "Spanning Tree Subsystem", {
    avail: isSwitchport,
    children: [
      k("bpduguard", "Don't accept BPDUs on this interface", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.switchport!.bpduGuard = false;
        },
        children: [
          k("disable", "Disable BPDU guard for this interface", {
            run: (c) => {
              for (const ifc of selected(c)) ifc.switchport!.bpduGuard = false;
            },
          }),
          k("enable", "Enable BPDU guard for this interface", {
            run: (c) => {
              for (const ifc of selected(c)) ifc.switchport!.bpduGuard = !c.neg;
            },
          }),
        ],
      }),
      k("bpdufilter", "Don't send or receive BPDUs on this interface", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.switchport!.bpduFilter = undefined;
        },
        children: [
          k("disable", "Disable BPDU filtering for this interface", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.bpduFilter = undefined;
            },
          }),
          k("enable", "Enable BPDU filtering for this interface", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.bpduFilter = c.neg ? undefined : true;
            },
          }),
        ],
      }),
      k("guard", "Change an interface's spanning tree guard mode", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.switchport!.guard = undefined;
        },
        children: [
          k("loop", "Set guard mode to loop guard on interface", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.guard = c.neg ? undefined : "loop";
            },
          }),
          k("none", "Set guard mode to none", {
            run: (c) => {
              for (const ifc of selected(c)) ifc.switchport!.guard = undefined;
            },
          }),
          k("root", "Set guard mode to root guard on interface", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.guard = c.neg ? undefined : "root";
            },
          }),
        ],
      }),
      k("cost", "Change an interface's spanning tree port path cost", {
        runNo: (c) => {
          for (const ifc of selected(c)) ifc.switchport!.stpCost = undefined;
        },
        children: [
          p(num(1, 200000000), "port path cost", {
            run: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.stpCost = c.neg ? undefined : Number(c.args[0]);
            },
          }),
        ],
      }),
      k("port-priority", "Change an interface's spanning tree port priority", {
        runNo: (c) => {
          for (const ifc of selected(c))
            ifc.switchport!.stpPriority = undefined;
        },
        children: [
          p(num(0, 240), "port priority in increments of 16", {
            run: (c) => {
              const value = Number(c.args[0]);
              if (value % 16) {
                c.out.push(
                  "% Port Priority in increments of 16 is required",
                  "% Allowed values are:",
                  "  0 16 32 48 64 80 96 112 128 144 160 176 192 208 224 240",
                );
                return;
              }
              for (const ifc of selected(c))
                ifc.switchport!.stpPriority =
                  c.neg || value === 128 ? undefined : value;
            },
          }),
        ],
      }),
      k("vlan", "VLAN Switch Spanning Tree", {
        children: [
          p(WORD, "Spanning tree VLAN range, example: 1-3,5,7-9", {
            children: [
              k(
                "cost",
                "Change an interface's per VLAN spanning tree path cost",
                {
                  runNo: (c) => setPortVlanCost(c, undefined),
                  children: [
                    p(
                      num(1, 200000000),
                      "Change an interface's per VLAN spanning tree path cost",
                      { run: (c) => setPortVlanCost(c, Number(c.args[1])) },
                    ),
                  ],
                },
              ),
            ],
          }),
        ],
      }),
      k("mst", "Multiple spanning tree", {
        children: [
          p(WORD, "MST instance range, example: 0-3,5,7-9", {
            children: [
              k(
                "cost",
                "Change the interface spanning tree path cost for an instance",
                {
                  runNo: (c) => setPortMst(c, "mstCost", undefined),
                  children: [
                    p(
                      num(1, 200000000),
                      "Change the interface spanning tree path cost for an instance",
                      {
                        run: (c) => setPortMst(c, "mstCost", Number(c.args[1])),
                      },
                    ),
                  ],
                },
              ),
              k(
                "port-priority",
                "Change the spanning tree port priority for an instance",
                {
                  runNo: (c) => setPortMst(c, "mstPriority", undefined),
                  children: [
                    p(num(0, 240), "port priority in increments of 16", {
                      run: (c) => {
                        const value = Number(c.args[1]);
                        if (value % 16) {
                          c.out.push(
                            "% Port Priority in increments of 16 is required",
                            "% Allowed values are:",
                            "  0 16 32 48 64 80 96 112 128 144 160 176 192 208 224 240",
                          );
                          return;
                        }
                        setPortMst(
                          c,
                          "mstPriority",
                          value === 128 ? undefined : value,
                        );
                      },
                    }),
                  ],
                },
              ),
            ],
          }),
        ],
      }),
      k(
        "portfast",
        "Enable an interface to move directly to forwarding on link up",
        {
          children: [
            k("trunk", "Enable portfast on the interface even in trunk mode", {
              run: (c) => {
                for (const ifc of selected(c)) {
                  ifc.switchport!.portfast = !c.neg;
                  ifc.switchport!.portfastTrunk = c.neg ? undefined : true;
                }
                if (!c.neg)
                  c.out.push(
                    "%Warning: portfast should only be enabled on ports connected to a single",
                    " host. Connecting hubs, concentrators, switches, bridges, etc... to this",
                    " interface  when portfast is enabled, can cause temporary bridging loops.",
                    " Use with CAUTION",
                    "",
                  );
              },
            }),
            k("disable", "Disable portfast for this interface", {
              run: (c) => {
                for (const ifc of selected(c)) {
                  ifc.switchport!.portfast = false;
                  ifc.switchport!.portfastTrunk = undefined;
                }
              },
            }),
          ],
          run: (c) => {
            for (const ifc of selected(c)) {
              ifc.switchport!.portfast = !c.neg;
              if (c.neg) continue;
              c.out.push(
                "%Warning: portfast should only be enabled on ports connected to a single",
                " host. Connecting hubs, concentrators, switches, bridges, etc... to this",
                " interface  when portfast is enabled, can cause temporary bridging loops.",
                " Use with CAUTION",
                "",
                `%Portfast has been configured on ${ifc.name} but will only`,
                " have effect when the interface is in a non-trunking mode.",
                "",
              );
            }
          },
        },
      ),
    ],
  }),
  k("speed", "Configure speed operation.", {
    avail: isEthernet,
    runNo: (c) => {
      for (const ifc of selected(c)) ifc.speed = "auto";
    },
    children: [
      k("10", "Force 10 Mbps operation", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.speed = "10";
        },
      }),
      k("100", "Force 100 Mbps operation", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.speed = "100";
        },
      }),
      k("1000", "Force 1000 Mbps operation", {
        avail: isGig,
        run: (c) => {
          for (const ifc of selected(c)) ifc.speed = "1000";
        },
      }),
      k("auto", "Enable AUTO speed configuration", {
        run: (c) => {
          for (const ifc of selected(c)) ifc.speed = "auto";
        },
      }),
    ],
  }),
  k("switchport", "Set switching mode characteristics", {
    avail: (dev, s) =>
      isSwitchport(dev, s) ||
      (dev.ios!.family === "l3switch" && isEthernet(dev, s)),
    noOnly: "l3switch",
    run: (c) => setRoutedPort(c, false),
    runNo: (c) => setRoutedPort(c, true),
    children: switchportOnly([
      k("access", "Set access mode characteristics of the interface", {
        children: [
          k("vlan", "Set VLAN when interface is in access mode", {
            runNo: setAccessVlan,
            children: [
              p(
                num(1, 4094),
                "VLAN ID of the VLAN when this port is in access mode",
                { run: setAccessVlan },
              ),
            ],
          }),
        ],
      }),
      k("mode", "Set trunking mode of the interface", {
        runNo: (c) => setSwitchportMode(c, "dynamic auto"),
        children: [
          k("access", "Set trunking mode to ACCESS unconditionally", {
            run: (c) => setSwitchportMode(c, "access"),
          }),
          k(
            "dynamic",
            "Set trunking mode to dynamically negotiate access or trunk mode",
            {
              children: [
                k(
                  "auto",
                  "Set trunking mode dynamic negotiation parameter to AUTO",
                  { run: (c) => setSwitchportMode(c, "dynamic auto") },
                ),
                k(
                  "desirable",
                  "Set trunking mode dynamic negotiation parameter to DESIRABLE",
                  { run: (c) => setSwitchportMode(c, "dynamic desirable") },
                ),
              ],
            },
          ),
          k("trunk", "Set trunking mode to TRUNK unconditionally", {
            run: (c) => setSwitchportMode(c, "trunk"),
          }),
        ],
      }),
      k("voice", "Voice appliance attributes", {
        children: [
          k("vlan", "Vlan for voice traffic", {
            runNo: (c) => {
              for (const ifc of selected(c))
                ifc.switchport!.voiceVlan = undefined;
            },
            children: [
              p(num(1, 4094), "Vlan for voice traffic", {
                run: (c) => {
                  const id = Number(c.args[0]);
                  if (!c.neg && !vlanExists(c.dev, id)) {
                    c.out.push(
                      `% Voice VLAN does not exist. Creating vlan ${id}`,
                    );
                    ensureVlan(c, id);
                  }
                  for (const ifc of selected(c))
                    ifc.switchport!.voiceVlan = c.neg ? undefined : id;
                },
              }),
            ],
          }),
        ],
      }),
      k(
        "nonegotiate",
        "Device will not engage in negotiation protocol on this interface",
        {
          run: (c) => {
            for (const ifc of selected(c)) {
              if (!c.neg && ifc.switchport!.mode.startsWith("dynamic")) {
                c.out.push(
                  "Command rejected: Conflict between 'nonegotiate' and 'dynamic' status.",
                );
                return;
              }
              ifc.switchport!.nonegotiate = !c.neg;
            }
          },
        },
      ),
      k("port-security", "Security related command", {
        run: (c) =>
          portSecurity(c, (ps, ifc) => {
            if (c.neg) {
              ps.enabled = false;
              ps.dynamicMacs = [];
              return;
            }
            if (ifc.switchport!.mode.startsWith("dynamic"))
              return `Command rejected: ${ifc.name} is a dynamic port.`;
            if (isTrunk(ifc))
              return `Command rejected: ${ifc.name} is a trunk port.`;
            ps.enabled = true;
          }),
        children: [
          k("mac-address", "Secure mac address", {
            children: [
              k("sticky", "Configure dynamic secure addresses as sticky", {
                run: (c) =>
                  portSecurity(c, (ps) => {
                    ps.sticky = !c.neg;
                    if (c.neg) ps.stickyMacs = [];
                    else {
                      ps.stickyMacs.push(...ps.dynamicMacs);
                      ps.dynamicMacs = [];
                    }
                  }),
                children: [
                  p(WORD, "48 bit mac address", {
                    run: (c) =>
                      portSecurity(c, (ps) => {
                        const mac = c.args[0].toLowerCase();
                        if (!MAC_RE.test(mac)) return "% Invalid mac address";
                        ps.stickyMacs = ps.stickyMacs.filter(
                          (item) => item !== mac,
                        );
                        if (!c.neg) ps.stickyMacs.push(mac);
                      }),
                  }),
                ],
              }),
              p(WORD, "48 bit mac address", {
                run: (c) =>
                  portSecurity(c, (ps) => {
                    const mac = c.args[0].toLowerCase();
                    if (!MAC_RE.test(mac)) return "% Invalid mac address";
                    ps.staticMacs = ps.staticMacs.filter(
                      (item) => item !== mac,
                    );
                    if (!c.neg) ps.staticMacs.push(mac);
                  }),
              }),
            ],
          }),
          k("maximum", "Max secure addresses", {
            runNo: (c) =>
              portSecurity(c, (ps) => {
                ps.max = 1;
              }),
            children: [
              p(num(1, 132), "Maximum addresses", {
                run: (c) =>
                  portSecurity(c, (ps) => {
                    ps.max = Number(c.args[0]);
                  }),
              }),
            ],
          }),
          k("violation", "Security violation mode", {
            runNo: (c) =>
              portSecurity(c, (ps) => {
                ps.violation = "shutdown";
              }),
            children: (["protect", "restrict", "shutdown"] as const).map(
              (mode) =>
                k(
                  mode,
                  mode === "protect"
                    ? "Security violation protect mode"
                    : mode === "restrict"
                      ? "Security violation restrict mode"
                      : "Security violation shutdown mode",
                  {
                    run: (c) =>
                      portSecurity(c, (ps) => {
                        ps.violation = c.neg ? "shutdown" : mode;
                      }),
                  },
                ),
            ),
          }),
        ],
      }),
      k("trunk", "Set trunking characteristics of the interface", {
        children: [
          k(
            "encapsulation",
            "Set trunking encapsulation when interface is in trunking mode",
            {
              only: "l3switch",
              runNo: (c) => setTrunkEncap(c, "negotiate"),
              children: [
                k(
                  "dot1q",
                  "Interface uses only 802.1q trunking encapsulation when trunking",
                  {
                    run: (c) => setTrunkEncap(c, c.neg ? "negotiate" : "dot1q"),
                  },
                ),
                k(
                  "isl",
                  "Interface uses only ISL trunking encapsulation when trunking",
                  {
                    only: "isl",
                    run: (c) => setTrunkEncap(c, c.neg ? "negotiate" : "isl"),
                  },
                ),
                k(
                  "negotiate",
                  "Device will negotiate trunking encapsulation with peer on interface",
                  { only: "isl", run: (c) => setTrunkEncap(c, "negotiate") },
                ),
              ],
            },
          ),
          k(
            "allowed",
            "Set allowed VLAN characteristics when interface is in trunking mode",
            {
              children: [
                k(
                  "vlan",
                  "Set allowed VLANs when interface is in trunking mode",
                  {
                    runNo: (c) => setAllowed(c, "all"),
                    children: [
                      k("add", "add VLANs to the current list", {
                        children: [
                          p(
                            WORD,
                            "VLAN IDs of the allowed VLANs when this port is in trunking mode",
                            { run: (c) => setAllowed(c, "add") },
                          ),
                        ],
                      }),
                      k("all", "all VLANs", {
                        run: (c) => setAllowed(c, "all"),
                      }),
                      k("remove", "remove VLANs from the current list", {
                        children: [
                          p(
                            WORD,
                            "VLAN IDs of disallowed VLANS when this port is in trunking mode",
                            { run: (c) => setAllowed(c, "remove") },
                          ),
                        ],
                      }),
                      p(
                        WORD,
                        "VLAN IDs of the allowed VLANs when this port is in trunking mode",
                        { run: (c) => setAllowed(c, "set") },
                      ),
                    ],
                  },
                ),
              ],
            },
          ),
          k(
            "native",
            "Set trunking native characteristics when interface is in trunking mode",
            {
              children: [
                k(
                  "vlan",
                  "Set native VLAN when interface is in trunking mode",
                  {
                    runNo: (c) => {
                      for (const ifc of selected(c))
                        ifc.switchport!.nativeVlan = 1;
                    },
                    children: [
                      p(
                        num(1, 4094),
                        "VLAN ID of the native VLAN when this port is in trunking mode",
                        {
                          run: (c) => {
                            for (const ifc of selected(c))
                              ifc.switchport!.nativeVlan = c.neg
                                ? 1
                                : Number(c.args[0]);
                          },
                        },
                      ),
                    ],
                  },
                ),
              ],
            },
          ),
        ],
      }),
    ]),
  }),
];

/* ---------- line configuration ---------- */

const lineRoots: Node[] = [
  k("exec-timeout", "Set the EXEC timeout", {
    runNo: (c) => {
      currentLine(c).execTimeout = undefined;
    },
    children: [
      p(num(0, 35791), "Timeout in minutes", {
        run: (c) => {
          currentLine(c).execTimeout = [Number(c.args[0]), 0];
        },
        children: [
          p(num(0, 2147483), "Timeout in seconds", {
            run: (c) => {
              currentLine(c).execTimeout = [
                Number(c.args[0]),
                Number(c.args[1]),
              ];
            },
          }),
        ],
      }),
    ],
  }),
  k("logging", "Modify message logging facilities", {
    children: [
      k("synchronous", "Synchronized message output", {
        run: (c) => {
          currentLine(c).loggingSync = !c.neg;
        },
      }),
    ],
  }),
  k("login", "Enable password checking", {
    run: (c) => {
      const line = currentLine(c);
      if (c.neg) {
        line.login = "none";
        return;
      }
      line.login = "password";
      if (!line.password) {
        for (const number of lineNumbers(c))
          c.out.push(
            `% Login disabled on line ${number}, until 'password' is set`,
          );
      }
    },
    children: [
      k("local", "Local password checking", {
        run: (c) => {
          currentLine(c).login = c.neg ? "none" : "local";
        },
      }),
    ],
  }),
  k("password", "Set a password", {
    runNo: (c) => {
      currentLine(c).password = undefined;
    },
    children: [
      k("0", "Specifies an UNENCRYPTED password will follow", {
        children: [
          p(WORD, "The UNENCRYPTED (cleartext) line password", {
            run: (c) => {
              currentLine(c).password = c.args[0];
            },
          }),
        ],
      }),
      p(LINE, "The UNENCRYPTED (cleartext) line password", {
        run: (c) => {
          currentLine(c).password = c.args[0];
        },
      }),
    ],
  }),
  k("access-class", "Filter connections based on an IP access list", {
    runNo: (c) => {
      currentLine(c).accessClass = undefined;
    },
    children: [
      p(WORD, "IP access list", {
        children: [
          k("in", "Filter incoming connections", {
            run: (c) => {
              if (c.s.lineSel === "con")
                return void c.out.push(
                  "% access-class is only used on VTY lines",
                );
              currentLine(c).accessClass = c.neg ? undefined : c.args[0];
            },
          }),
        ],
      }),
    ],
  }),
  k("transport", "Define transport protocols for line", {
    avail: (_, s) => s.lineSel === "vty",
    children: [
      k(
        "input",
        "Define which protocols to use when connecting to the terminal server",
        {
          runNo: (c) => {
            currentLine(c).transportInput = undefined;
          },
          children: (["all", "none", "ssh", "telnet"] as const).map((value) =>
            k(
              value,
              value === "all"
                ? "All protocols"
                : value === "none"
                  ? "No protocols"
                  : `TCP/IP ${value === "ssh" ? "SSH" : "Telnet"} protocol`,
              {
                run: (c) => {
                  currentLine(c).transportInput = value;
                },
                // "transport input ssh telnet" (either order) allows both; IOS shows it as "telnet ssh".
                children:
                  value === "ssh" || value === "telnet"
                    ? [
                        k(
                          value === "ssh" ? "telnet" : "ssh",
                          `TCP/IP ${value === "ssh" ? "Telnet" : "SSH"} protocol`,
                          {
                            run: (c) => {
                              currentLine(c).transportInput = "telnet ssh";
                            },
                          },
                        ),
                      ]
                    : undefined,
              },
            ),
          ),
        },
      ),
    ],
  }),
];

/* ---------- vlan configuration ---------- */

const vlanRoots: Node[] = [
  k("name", "Ascii name of the VLAN", {
    runNo: (c) => {
      const vlan = c.cfg.vlans.find((item) => item.id === c.s.vlanSel);
      if (vlan && vlan.id !== 1 && vlan.id < 1002)
        vlan.name = vlanName(vlan.id);
    },
    children: [
      p(WORD, "The ascii name for the VLAN", {
        run: (c) => {
          const vlan = c.cfg.vlans.find((item) => item.id === c.s.vlanSel);
          if (!vlan) return;
          if (vlan.id === 1 || vlan.id >= 1002) {
            c.out.push(
              `Default VLAN ${vlan.id} may not have its name changed.`,
            );
            return;
          }
          vlan.name = c.args[0].slice(0, 32);
        },
      }),
    ],
  }),
  k("vlan", "Vlan commands", {
    children: [p(num(1, 4094), "ISL VLAN IDs 1-1005", { run: setVlanMode })],
  }),
];

/* ---------- router ospf configuration ---------- */

const routerRoots: Node[] = [
  ospfAreaNode,
  distributeListNode,
  k("default-information", "Control distribution of default information", {
    children: [
      k("originate", "Distribute a default route", {
        run: (c) => {
          currentOspf(c).defaultOriginate = !c.neg;
          currentOspf(c).defaultAlways = undefined;
        },
        children: [
          k("always", "Always advertise default route", {
            run: (c) => {
              currentOspf(c).defaultOriginate = !c.neg;
              currentOspf(c).defaultAlways = c.neg ? undefined : true;
            },
          }),
        ],
      }),
    ],
  }),
  k("auto-cost", "Calculate OSPF interface cost according to bandwidth", {
    children: [
      k(
        "reference-bandwidth",
        "Use reference bandwidth method to assign OSPF cost",
        {
          runNo: (c) => {
            currentOspf(c).refBw = undefined;
          },
          children: [
            p(
              num(1, 4294967),
              "The reference bandwidth in terms of Mbits per second",
              {
                run: (c) => {
                  currentOspf(c).refBw =
                    c.neg || Number(c.args[0]) === 100
                      ? undefined
                      : Number(c.args[0]);
                  if (!c.neg)
                    c.out.push(
                      "% OSPF: Reference bandwidth is changed.",
                      "        Please ensure reference bandwidth is consistent across all routers.",
                    );
                },
              },
            ),
          ],
        },
      ),
    ],
  }),
  k("network", "Enable routing on an IP network", {
    children: [
      p(IP, "Network number", {
        children: [
          p(IP, "OSPF wild card bits", {
            children: [
              k("area", "Set the OSPF area ID", {
                children: [
                  p(num(0, 4294967295), "OSPF area ID as a decimal value", {
                    run: (c) => {
                      const ospf = currentOspf(c);
                      const [address, wildcard, area] = c.args;
                      const same = (net: (typeof ospf.networks)[number]) =>
                        net.address === address && net.wildcard === wildcard;
                      if (c.neg) {
                        ospf.networks = ospf.networks.filter(
                          (net) => !same(net),
                        );
                        return;
                      }
                      if (!ospf.networks.some(same))
                        ospf.networks.push({ address, wildcard, area });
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
  k("passive-interface", "Suppress routing updates on an interface", {
    children: [
      k("default", "Suppress routing updates on all interfaces", {
        run: (c) => {
          const ospf = currentOspf(c);
          ospf.passiveDefault = c.neg ? undefined : true;
          ospf.nonPassive = undefined;
          ospf.passive = [];
        },
      }),
      p(IFACE, "", {
        run: (c) => {
          const ospf = currentOspf(c);
          if (ospf.passiveDefault) {
            // With passive-interface default, "no passive-interface X" is the exception list.
            ospf.nonPassive = (ospf.nonPassive ?? []).filter(
              (name) => name !== c.args[0],
            );
            if (c.neg) ospf.nonPassive.push(c.args[0]);
            return;
          }
          ospf.passive = ospf.passive.filter((name) => name !== c.args[0]);
          if (!c.neg) ospf.passive.push(c.args[0]);
        },
      }),
    ],
  }),
  k("router-id", "router-id for this OSPF process", {
    runNo: (c) => {
      currentOspf(c).routerId = undefined;
    },
    children: [
      p(IP, "OSPF router-id in IP address format", {
        run: (c) => {
          const ospf = currentOspf(c);
          const hadId =
            ospfRouterId(c.t, c.dev, ospf.pid) !== "0.0.0.0" &&
            ospf.networks.length > 0;
          ospf.routerId = c.args[0];
          if (hadId)
            c.out.push(
              'Reload or use "clear ip ospf process" command, for this to take effect',
            );
        },
      }),
    ],
  }),
];

/* ---------- DHCP pool configuration ---------- */

/** option 43 hex f104.0a0a.6305: type f1, length, then each controller's address. */
function parseOption43(hex: string): string[] | null {
  const clean = hex.replace(/\./g, "").toLowerCase();
  if (!/^f1[0-9a-f]+$/.test(clean) || clean.length % 2) return null;
  const length = parseInt(clean.slice(2, 4), 16);
  const body = clean.slice(4);
  if (length === 0 || length % 4 || body.length !== length * 2) return null;
  const out: string[] = [];
  for (let at = 0; at < body.length; at += 8)
    out.push(
      [0, 2, 4, 6]
        .map((shift) => parseInt(body.slice(at + shift, at + shift + 2), 16))
        .join("."),
    );
  return out;
}

const dhcpRoots: Node[] = [
  k("option", "Raw DHCP options", {
    children: [
      k(
        "43",
        "Vendor-specific information (lightweight APs find their controller here)",
        {
          helpRows: [["<0-254>", "DHCP option code"]],
          runNo: (c) => {
            currentPool(c).option43 = undefined;
          },
          children: [
            k(
              "hex",
              "Data as a hexadecimal string: f1, the length, then each controller address",
              {
                children: [
                  p(WORD, "Hex string, for example f104.0a0a.6305", {
                    run: (c) => {
                      if (c.neg) {
                        currentPool(c).option43 = undefined;
                        return;
                      }
                      const list = parseOption43(c.args[0]);
                      if (!list) {
                        c.out.push(
                          "% Invalid option 43 value: use f1, the length in bytes (04 per controller), then each address in hex",
                        );
                        return;
                      }
                      currentPool(c).option43 = list;
                    },
                  }),
                ],
              },
            ),
            k("ip", "Controller IP addresses", {
              children: [
                p(LINE, "Controller addresses", {
                  run: (c) => {
                    currentPool(c).option43 = c.neg
                      ? undefined
                      : c.args[0].split(/\s+/).filter(Boolean);
                  },
                }),
              ],
            }),
          ],
        },
      ),
    ],
  }),
  k("default-router", "Default routers", {
    runNo: (c) => {
      currentPool(c).gateway = undefined;
    },
    children: [
      p(IP, "Router's IP address", {
        run: (c) => {
          currentPool(c).gateway = c.args[0];
        },
      }),
    ],
  }),
  k("dns-server", "DNS servers", {
    runNo: (c) => {
      currentPool(c).dns = undefined;
    },
    children: [
      p(IP, "Server's IP address", {
        run: (c) => {
          currentPool(c).dns = c.args[0];
        },
      }),
    ],
  }),
  k("domain-name", "Domain name", {
    runNo: (c) => {
      currentPool(c).domain = undefined;
    },
    children: [
      p(WORD, "Domain name", {
        run: (c) => {
          currentPool(c).domain = c.args[0];
        },
      }),
    ],
  }),
  k("lease", "Address lease time", {
    children: [
      p(num(0, 365), "Days", {
        run: () => undefined,
        children: [p(num(0, 23), "Hours", { run: () => undefined })],
      }),
      k("infinite", "Infinite lease", { run: () => undefined }),
    ],
  }),
  k("network", "Network number and mask", {
    runNo: (c) => {
      const pool = currentPool(c);
      pool.network = undefined;
      pool.mask = undefined;
    },
    children: [
      p(IP, "Network number in dotted-decimal notation", {
        children: [
          p(IP, "Network mask or prefix length", {
            run: (c) => {
              const [network, mask] = c.args;
              if (maskToPrefix(mask) === null) {
                c.out.push("% Invalid network mask");
                return;
              }
              const pool = currentPool(c);
              pool.network = networkOf(network, mask);
              pool.mask = mask;
            },
          }),
        ],
      }),
    ],
  }),
];

function showDhcpBinding(c: Ctx) {
  c.out.push(
    "IP address       Client-ID/              Lease expiration        Type",
    "                 Hardware address",
  );
  for (const binding of c.dev.dhcpBindings ?? []) {
    c.out.push(
      `${binding.ip.padEnd(17)}${binding.mac.padEnd(24)}--                      Automatic`,
    );
  }
}

function showDhcpPool(c: Ctx) {
  for (const pool of c.cfg.dhcpPools) {
    const leased = (c.dev.dhcpBindings ?? []).filter(
      (item) => item.pool === pool.name,
    ).length;
    const size = pool.mask ? 2 ** (32 - maskToPrefix(pool.mask)!) - 2 : 0;
    // Excluded addresses that fall inside this pool's usable range, as IOS counts them.
    let excluded = 0;
    if (pool.network && pool.mask) {
      const first = ipToInt(pool.network) + 1;
      const last = first + size - 1;
      for (const [low, high] of c.cfg.dhcpExcluded) {
        const from = Math.max(first, ipToInt(low));
        const to = Math.min(last, ipToInt(high || low));
        if (to >= from) excluded += to - from + 1;
      }
    }
    c.out.push(
      "",
      `Pool ${pool.name} :`,
      " Utilization mark (high/low)    : 100 / 0",
      " Subnet size (first/next)       : 0 / 0",
      ` Total addresses                : ${size}`,
      ` Leased addresses               : ${leased}`,
      ` Excluded addresses             : ${excluded}`,
      " Pending event                  : none",
      ...(pool.network
        ? [
            ` 1 subnet is currently in the pool :`,
            " Current index        IP address range                    Leased/Excluded/Total",
            ` ${pool.network.padEnd(21)}${pool.network} - ${broadcastOf(pool.network, pool.mask!)}`.padEnd(
              70,
            ) + `${leased} / ${excluded} / ${size}`,
          ]
        : []),
    );
  }
}

/* ---------- named access-list configuration ---------- */

function aclModeRoots(): Node[] {
  const actions = (seq: boolean) =>
    (["deny", "permit"] as const).map((action) =>
      k(
        action,
        action === "deny"
          ? "Specify packets to reject"
          : "Specify packets to forward",
        {
          children: [
            p(LINE, "Source address / protocol", {
              run: (c) =>
                namedEntry(c, action, seq ? Number(c.args[0]) : undefined),
              lineHelp: (dev, s, _args, words) =>
                aclHelp(
                  findAcl(dev.ios!.cfg, s.aclSel!)?.kind ?? "standard",
                  words,
                ),
            }),
          ],
        },
      ),
    );
  return [
    ...actions(false),
    p(num(1, 2147483647), "Sequence Number", {
      runNo: (c) => {
        const acl = findAcl(c.cfg, c.s.aclSel!)!;
        acl.entries = acl.entries.filter(
          (entry) => entry.seq !== Number(c.args[0]),
        );
      },
      children: [
        ...actions(true),
        k("remark", "Access list entry comment", {
          children: [
            p(LINE, "Comment up to 100 characters", {
              run: (c) =>
                addEntry(
                  findAcl(c.cfg, c.s.aclSel!)!,
                  { action: "remark", remark: c.args[1] },
                  Number(c.args[0]),
                ),
            }),
          ],
        }),
      ],
    }),
    k("remark", "Access list entry comment", {
      children: [
        p(LINE, "Comment up to 100 characters", {
          run: (c) =>
            addEntry(findAcl(c.cfg, c.s.aclSel!)!, {
              action: "remark",
              remark: c.args[0],
            }),
        }),
      ],
    }),
  ];
}

/* ---------- spanning-tree mst configuration ---------- */

const mstRoots: Node[] = [
  k("abort", "Exit region configuration mode, aborting changes", {
    run: (c) => {
      c.s.mstEdit = undefined;
      c.s.mode = "config";
    },
  }),
  k("instance", "Map vlans to an MST instance", {
    children: [
      p(num(1, 4094), "MST instance id", {
        runNo: (c) => {
          delete c.s.mstEdit!.instances[Number(c.args[0])];
        },
        children: [
          k("vlan", "Range of vlans to add to the instance mapping", {
            children: [
              p(WORD, "vlan range ex: 1-65, 72, 300 -200", {
                run: (c) => {
                  const vlans = parseVlanList(c.args[1]);
                  if (!vlans) {
                    c.out.push("% Invalid vlan list");
                    return;
                  }
                  const edit = c.s.mstEdit!;
                  const id = Number(c.args[0]);
                  if (c.neg) {
                    edit.instances[id] = (edit.instances[id] ?? []).filter(
                      (vlan) => !vlans.includes(vlan),
                    );
                    return;
                  }
                  // A VLAN belongs to one instance: mapping it here takes it from any other.
                  for (const [other, list] of Object.entries(edit.instances))
                    edit.instances[Number(other)] = list.filter(
                      (vlan) => !vlans.includes(vlan),
                    );
                  edit.instances[id] = [
                    ...new Set([...(edit.instances[id] ?? []), ...vlans]),
                  ].sort((a, b) => a - b);
                },
              }),
            ],
          }),
        ],
      }),
    ],
  }),
  k("name", "Set configuration name", {
    runNo: (c) => {
      c.s.mstEdit!.name = "";
    },
    children: [
      p(WORD, "Configuration name", {
        run: (c) => {
          c.s.mstEdit!.name = c.neg ? "" : c.args[0].slice(0, 32);
        },
      }),
    ],
  }),
  k("revision", "Set configuration revision number", {
    runNo: (c) => {
      c.s.mstEdit!.revision = 0;
    },
    children: [
      p(num(0, 65535), "Configuration revision number", {
        run: (c) => {
          c.s.mstEdit!.revision = c.neg ? 0 : Number(c.args[0]);
        },
      }),
    ],
  }),
  k("show", "Display region configurations", {
    children: [
      k("current", "Display mst configuration currently used", {
        run: (c) => c.out.push(...showMstRegion(c.cfg.mst)),
      }),
      k("pending", "Display the new mst configuration to be applied", {
        run: (c) => c.out.push(...showMstRegion(c.s.mstEdit)),
      }),
    ],
  }),
];

/* ---------- mode table ---------- */

export const execTree = execRoots;
export const globalTree = withCommon(
  globalRoots,
  k("exit", "Exit from configure mode", { run: endConfig }),
);

export const trees: Record<IosMode, Node[]> = {
  user: execRoots,
  priv: execRoots,
  config: globalTree,
  "config-if": withCommon(ifaceRoots, exitTo("config")),
  "config-if-range": withCommon(ifaceRoots, exitTo("config")),
  "config-line": withCommon(lineRoots, exitTo("config")),
  "config-vlan": withCommon(
    vlanRoots,
    exitTo("config", "Apply changes, bump revision number, and exit mode"),
  ),
  "config-router": withCommon(routerRoots, exitTo("config")),
  "config-dhcp": withCommon(dhcpRoots, exitTo("config")),
  "config-std-nacl": withCommon(aclModeRoots(), exitTo("config")),
  "config-ext-nacl": withCommon(aclModeRoots(), exitTo("config")),
  "config-rtr6": withCommon(rtr6Roots, exitTo("config")),
  "config-bgp": withCommon(bgpRoots, exitTo("config")),
  "config-route-map": withCommon(routeMapRoots, exitTo("config")),
  "config-wlan": withCommon(wlcTrees["config-wlan"], exitTo("config")),
  "config-wireless-policy": withCommon(
    wlcTrees["config-wireless-policy"],
    exitTo("config"),
  ),
  "config-policy-tag": withCommon(
    wlcTrees["config-policy-tag"],
    exitTo("config"),
  ),
  "config-ap-tag": withCommon(wlcTrees["config-ap-tag"], exitTo("config")),
  "config-mst": withCommon(
    mstRoots,
    k("exit", "Exit region configuration mode, applying changes", {
      run: (c) => {
        applyMstEdit(c);
        c.s.mode = "config";
      },
    }),
  ),
};
