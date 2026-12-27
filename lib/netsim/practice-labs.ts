import type { LabDeviceSpec, LabSpec, LabTask } from "./labs";
import type { Fault, Step } from "./mega-solutions";
import type { Practice, PracticeTask } from "./practice/kit";
import { PRACTICE_HINTS, PRACTICE_PRESETS } from "./practice-data";
import { ACL_PRACTICE } from "./practice/acl";
import { NAT_PRACTICE } from "./practice/nat";
import { OSPF_PRACTICE } from "./practice/ospf";
import { STP_PRACTICE } from "./practice/stp";
import { VLAN_PRACTICE } from "./practice/vlan";
import { APPS_PRACTICE } from "./practice/apps";
import { STATIC_PRACTICE } from "./practice/static";
import { ETHERCHANNEL_PRACTICE } from "./practice/etherchannel";
import { DHCP_PRACTICE } from "./practice/dhcp";
import { FHRP_PRACTICE } from "./practice/fhrp";
import { L2SEC_PRACTICE } from "./practice/l2sec";
import { IPV6_PRACTICE } from "./practice/ipv6";
import { ACCESS_PRACTICE } from "./practice/access";
import { SUBNET_PRACTICE } from "./practice/subnet";
import { WIRELESS_PRACTICE } from "./practice/wireless";

/**
 * Practice labs (one technology each, build + troubleshoot). Proven and given their hints and
 * broken networks by scripts/practice-labs.ts; see lib/netsim/practice/kit.ts.
 */
const PRACTICE: Practice[] = [...ACL_PRACTICE, ...NAT_PRACTICE, ...OSPF_PRACTICE, ...STP_PRACTICE, ...VLAN_PRACTICE, ...APPS_PRACTICE, ...STATIC_PRACTICE, ...ETHERCHANNEL_PRACTICE, ...DHCP_PRACTICE, ...FHRP_PRACTICE, ...L2SEC_PRACTICE, ...IPV6_PRACTICE, ...ACCESS_PRACTICE, ...SUBNET_PRACTICE, ...WIRELESS_PRACTICE];

export const PRACTICE_LABS: LabSpec[] = [];
export const PRACTICE_SOLUTIONS: Record<string, Step[][]> = {};
export const PRACTICE_FAULTS: Record<string, { from: string; faults: Fault[] }> = {};
export const PRACTICE_DERIVED: Record<string, string[]> = {};

/** A practice task without its worked solution (that only feeds the generator). */
const labTask = (task: PracticeTask, hint: [string, string][] | undefined): LabTask => ({ title: task.title, detail: task.detail, check: task.check, hint, ...(task.gui ? { gui: task.gui } : {}) });

for (const item of PRACTICE) {
  const hints = (id: string, index: number) => PRACTICE_HINTS[id]?.[index];
  PRACTICE_LABS.push({
    id: item.id,
    ...item.build,
    level: "CCNA",
    topic: item.topic,
    devices: item.devices.map((device) => ({ ...device })),
    links: item.links,
    start: item.start,
    tasks: item.build.tasks.map((task, index) => labTask(task, hints(item.id, index))),
  });
  PRACTICE_SOLUTIONS[item.id] = item.build.tasks.map((task) => task.do);
  if (!item.fix) continue;
  const fixId = `${item.id}-fix`;
  const { faults, tasks, start, ...text } = item.fix;
  PRACTICE_LABS.push({
    id: fixId,
    ...text,
    level: "CCNA",
    topic: "Troubleshooting",
    bootDhcp: true,
    // The student's devices start from the build lab's finished configuration, with the faults in it.
    devices: item.devices.map((device): LabDeviceSpec =>
      item.student.includes(device.id) && "preset" in device ? { ...device, preset: PRACTICE_PRESETS[fixId]?.[device.id] ?? device.preset } : { ...device }
    ),
    links: item.links,
    start: start ?? item.start,
    tasks: tasks.map((task, index) => labTask(task, hints(fixId, index))),
  });
  PRACTICE_SOLUTIONS[fixId] = tasks.map((task) => task.do);
  PRACTICE_FAULTS[fixId] = { from: item.id, faults };
  PRACTICE_DERIVED[fixId] = item.student;
}
