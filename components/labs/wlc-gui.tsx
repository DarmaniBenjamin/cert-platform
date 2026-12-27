"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Lab } from "@/lib/netsim/lab";
import type { Device } from "@/lib/netsim/types";
import { DEFAULT_POLICY, DEFAULT_TAG, defaultWireless, securityLabel, wlcManagement, type WlanConfig, type WlcState } from "@/lib/netsim/wireless";

/**
 * The Catalyst 9800 web UI, laid out the way Cisco's is (left menu, Configuration and
 * Monitoring fly-outs, "Configuration » Tags & Profiles » WLANs" pages, Add/Edit panels with
 * the same tabs and field names, Apply to Device, the save icon), trimmed to what the CCNA asks
 * about. Every change is sent to the controller as the CLI the real GUI generates, so the CLI
 * and the GUI always show the same configuration. No vendor logos are drawn.
 */

type Page = "dashboard" | "aps" | "clients" | "wlans" | "policy" | "tags" | "aptags" | "mgmt";

const MENU: { id: "monitoring" | "configuration"; columns: { title: string; items: { label: string; page?: Page }[] }[] }[] = [
  {
    id: "monitoring",
    columns: [
      { title: "General", items: [{ label: "System" }, { label: "CPU Utilization" }, { label: "Memory Utilization" }] },
      { title: "Wireless", items: [{ label: "AP Statistics", page: "aps" }, { label: "Clients", page: "clients" }, { label: "Radio Statistics" }, { label: "Mobility" }] },
    ],
  },
  {
    id: "configuration",
    columns: [
      { title: "Interface", items: [{ label: "Ethernet" }, { label: "Logical" }, { label: "Wireless", page: "mgmt" }] },
      { title: "Security", items: [{ label: "AAA" }, { label: "ACL" }, { label: "Web Auth" }] },
      { title: "Tags & Profiles", items: [{ label: "Flex" }, { label: "Policy", page: "policy" }, { label: "RF/Radio" }, { label: "Tags", page: "tags" }, { label: "WLANs", page: "wlans" }] },
      { title: "Wireless", items: [{ label: "Access Points", page: "aptags" }, { label: "Mobility" }] },
    ],
  },
];

const CRUMB: Record<Page, string[]> = {
  dashboard: ["Dashboard"],
  aps: ["Monitoring", "Wireless", "AP Statistics"],
  clients: ["Monitoring", "Wireless", "Clients"],
  wlans: ["Configuration", "Tags & Profiles", "WLANs"],
  policy: ["Configuration", "Tags & Profiles", "Policy"],
  tags: ["Configuration", "Tags & Profiles", "Tags"],
  aptags: ["Configuration", "Wireless", "Access Points"],
  mgmt: ["Configuration", "Interface", "Wireless"],
};

/* ---------- Layer 2 security, as the WLAN Security > Layer2 tab shows it ---------- */

type L2Mode = "wpa-wpa2" | "wpa2-wpa3" | "wpa3" | "none";
type L2 = { mode: L2Mode; wpa2: boolean; wpa3: boolean; aes: boolean; dot1x: boolean; psk: boolean; sae: boolean; pmf: "disabled" | "optional" | "mandatory"; key: string };

const L2_DEFAULTS: Record<L2Mode, Omit<L2, "key">> = {
  "wpa-wpa2": { mode: "wpa-wpa2", wpa2: true, wpa3: false, aes: true, dot1x: true, psk: false, sae: false, pmf: "disabled" },
  "wpa2-wpa3": { mode: "wpa2-wpa3", wpa2: true, wpa3: true, aes: true, dot1x: false, psk: true, sae: true, pmf: "optional" },
  wpa3: { mode: "wpa3", wpa2: false, wpa3: true, aes: true, dot1x: false, psk: false, sae: true, pmf: "mandatory" },
  none: { mode: "none", wpa2: false, wpa3: false, aes: false, dot1x: false, psk: false, sae: false, pmf: "disabled" },
};

function l2Of(wlan?: WlanConfig): L2 {
  if (!wlan) return { ...L2_DEFAULTS["wpa-wpa2"], key: "" };
  if (!wlan.wpa || (!wlan.wpa2 && !wlan.wpa3)) return { ...L2_DEFAULTS.none, key: "" };
  const mode: L2Mode = wlan.wpa2 && wlan.wpa3 ? "wpa2-wpa3" : wlan.wpa3 ? "wpa3" : "wpa-wpa2";
  return { mode, wpa2: wlan.wpa2, wpa3: wlan.wpa3, aes: true, dot1x: wlan.akmDot1x, psk: wlan.akmPsk, sae: wlan.akmSae, pmf: wlan.pmf, key: "" };
}

/** What the controller would refuse, in its own words. */
function l2Problem(l2: L2, hasKey: boolean): string | null {
  if (l2.mode === "none") return null;
  if (!l2.wpa2 && !l2.wpa3) return "Select at least one WPA policy.";
  if (!l2.dot1x && !l2.psk && !l2.sae) return "Select at least one Auth Key Mgmt.";
  if (l2.sae && !l2.wpa3) return "SAE needs WPA3 Policy.";
  if (l2.wpa3 && l2.pmf === "disabled") return "WPA3 needs PMF set to Optional or Required.";
  if (l2.wpa3 && !l2.wpa2 && l2.pmf !== "mandatory") return "WPA3 needs PMF set to Required.";
  if ((l2.psk || l2.sae) && !hasKey && (l2.key.length < 8 || l2.key.length > 63)) return "Pre-Shared Key must be 8 to 63 characters.";
  return null;
}

/** The CLI the GUI sends for those settings. An empty key keeps the current one. */
function l2Lines(l2: L2): string[] {
  if (l2.mode === "none") return ["no security wpa akm dot1x", "no security wpa wpa2", "no security wpa"];
  return [
    "security wpa",
    l2.wpa2 ? "security wpa wpa2" : "no security wpa wpa2",
    l2.wpa3 ? "security wpa wpa3" : "no security wpa wpa3",
    l2.dot1x ? "security wpa akm dot1x" : "no security wpa akm dot1x",
    l2.psk ? "security wpa akm psk" : "no security wpa akm psk",
    l2.sae ? "security wpa akm sae" : "no security wpa akm sae",
    ...((l2.psk || l2.sae) && l2.key ? [`security wpa psk set-key ascii 0 ${l2.key}`] : []),
    l2.pmf === "disabled" ? "no security pmf" : `security pmf ${l2.pmf}`,
  ];
}

/* ---------- look ---------- */

const input = "h-7 w-full rounded-sm border border-[#b6bfc8] bg-white px-2 text-xs text-[#39424e] outline-none focus:border-[#049fd9] disabled:bg-[#f2f4f5] disabled:text-[#8b959e]";
const primary = "inline-flex h-7 items-center gap-1 rounded-sm bg-[#049fd9] px-3 text-xs font-medium text-white hover:bg-[#0386b8] disabled:opacity-40";
const plain = "inline-flex h-7 items-center gap-1 rounded-sm border border-[#b6bfc8] bg-white px-3 text-xs text-[#39424e] hover:border-[#049fd9] disabled:opacity-40";
const link = "text-[#049fd9] hover:underline";

const Icon = ({ d, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d={d} />
  </svg>
);
const ICONS = {
  dashboard: "M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z",
  monitoring: "M3 12h4l3 8 4-16 3 8h4",
  configuration: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  administration: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z",
  licensing: "M9 12l2 2 4-4M12 3l7 4v5c0 4.4-3 8.3-7 9-4-.7-7-4.6-7-9V7z",
  troubleshooting: "M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8",
  home: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14",
  x: "M18 6L6 18M6 6l12 12",
  check: "M20 6L9 17l-5-5",
  up: "M12 19V5M5 12l7-7 7 7",
  down: "M12 5v14M19 12l-7 7-7-7",
  chevron: "M9 18l6-6-6-6",
};

function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange?: (value: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!on)}
      className={`relative inline-flex h-5 w-[4.75rem] items-center rounded-full text-[0.5625rem] font-semibold tracking-wide transition ${on ? "bg-[#6cc04a] text-white" : "bg-[#c6ccd2] text-[#58626c]"} disabled:opacity-60`}
    >
      <span className={`absolute ${on ? "left-2" : "right-2"}`}>{on ? "ENABLED" : "DISABLED"}</span>
      <span className={`absolute h-3.5 w-3.5 rounded-full bg-white shadow transition-all ${on ? "right-1" : "left-1"}`} />
    </button>
  );
}

function Row({ label, required, children, help }: { label: string; required?: boolean; children: ReactNode; help?: string }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] items-center gap-3 py-1 text-xs text-[#39424e]">
      <span className="text-right">
        {label}
        {required && <span className="text-[#cf2030]">*</span>}
      </span>
      <span className="min-w-0">
        {children}
        {help && <span className="mt-0.5 block text-[0.625rem] text-[#8b959e]">{help}</span>}
      </span>
    </div>
  );
}

function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange?: (value: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 py-0.5 text-xs ${disabled ? "text-[#a8b0b8]" : "text-[#39424e]"}`}>
      <input type="checkbox" className="h-3.5 w-3.5 accent-[#049fd9]" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} />
      {label}
    </label>
  );
}

function Grid({ head, rows, empty, selected, onSelect }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string; selected?: string[]; onSelect?: (key: string, value: boolean) => void }) {
  return (
    <div className="overflow-x-auto border border-[#dfe3e6] bg-white">
      <table className="w-full min-w-[34rem] text-left text-xs">
        <thead className="bg-[#f2f4f5] text-[#58626c]">
          <tr>
            {onSelect && <th className="w-8 px-2 py-2" />}
            {head.map((cell) => (
              <th key={cell} className="whitespace-nowrap border-l border-[#dfe3e6] px-3 py-2 font-semibold first:border-l-0">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row) => (
              <tr key={row.key} className="border-t border-[#eceff1] text-[#39424e] hover:bg-[#f5fbfe]">
                {onSelect && (
                  <td className="px-2 py-1.5">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-[#049fd9]" checked={!!selected?.includes(row.key)} onChange={(event) => onSelect(row.key, event.target.checked)} aria-label={`Select ${row.key}`} />
                  </td>
                )}
                {row.cells.map((cell, column) => (
                  <td key={column} className="whitespace-nowrap px-3 py-1.5 align-middle">
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={head.length + (onSelect ? 1 : 0)} className="px-3 py-6 text-center text-[#8b959e]">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="flex items-center justify-end gap-3 border-t border-[#eceff1] px-3 py-1.5 text-[0.625rem] text-[#8b959e]">
        <span>10 ▾ items per page</span>
        <span>{rows.length ? `1 - ${rows.length} of ${rows.length} items` : "0 - 0 of 0 items"}</span>
      </div>
    </div>
  );
}

const Status = ({ up }: { up: boolean }) => (
  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${up ? "bg-[#6cc04a]" : "bg-[#cf2030]"} text-white`} title={up ? "Enabled" : "Disabled"}>
    <Icon d={up ? ICONS.up : ICONS.down} className="h-3 w-3" />
  </span>
);

/** The panel that slides in from the right for Add / Edit, with Cisco's tab strip and buttons. */
function Panel(props: { title: string; tabs?: string[]; tab?: string; onTab?: (tab: string) => void; onCancel: () => void; onApply: () => void; applyLabel: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex justify-end bg-black/30">
      <div className="flex h-full w-full max-w-[44rem] flex-col bg-white shadow-2xl" role="dialog" aria-label={props.title}>
        <div className="flex items-center justify-between border-b border-[#dfe3e6] px-4 py-2.5">
          <h3 className="text-sm font-semibold text-[#39424e]">{props.title}</h3>
          <button type="button" onClick={props.onCancel} className="text-[#8b959e] hover:text-[#39424e]" aria-label="Close">
            <Icon d={ICONS.x} />
          </button>
        </div>
        {props.tabs && (
          <div className="flex gap-5 overflow-x-auto border-b border-[#dfe3e6] px-4 text-xs">
            {props.tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => props.onTab?.(tab)}
                className={`-mb-px shrink-0 border-b-2 py-2 ${props.tab === tab ? "border-[#049fd9] font-semibold text-[#049fd9]" : "border-transparent text-[#58626c] hover:text-[#39424e]"}`}
              >
                {tab}
              </button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{props.children}</div>
        {props.error && <p className="border-t border-[#f3c5ca] bg-[#fdf0f1] px-4 py-1.5 text-[0.6875rem] text-[#cf2030]">{props.error}</p>}
        <div className="flex items-center justify-between border-t border-[#dfe3e6] px-4 py-2.5">
          <button type="button" className={plain} onClick={props.onCancel}>
            <Icon d={ICONS.x} className="h-3 w-3" /> Cancel
          </button>
          <button type="button" className={primary} onClick={props.onApply} disabled={!!props.error}>
            <Icon d={ICONS.check} className="h-3 w-3" /> {props.applyLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="mb-3">
    <p className="mb-1.5 border-b border-[#eceff1] pb-1 text-xs font-semibold text-[#39424e]">{title}</p>
    {children}
  </div>
);

/** Who is logged in to each controller's GUI, so switching to another device and back keeps you logged in. */
const sessions = new WeakMap<Lab, Record<string, string>>();
const loggedIn = (lab: Lab, id: string) => sessions.get(lab)?.[id] ?? null;
function remember(lab: Lab, id: string, user: string | null) {
  const all = { ...(sessions.get(lab) ?? {}) };
  if (user) all[id] = user;
  else delete all[id];
  sessions.set(lab, all);
}

type Editing = { kind: "wlan"; name?: string } | { kind: "policy"; name?: string } | { kind: "tag"; name?: string } | { kind: "ap"; mac: string } | { kind: "mgmt" };

const SIDE = [
  { id: "dashboard", label: "Dashboard", icon: ICONS.dashboard },
  { id: "monitoring", label: "Monitoring", icon: ICONS.monitoring },
  { id: "configuration", label: "Configuration", icon: ICONS.configuration },
  { id: "administration", label: "Administration", icon: ICONS.administration },
  { id: "licensing", label: "Licensing", icon: ICONS.licensing },
  { id: "troubleshooting", label: "Troubleshooting", icon: ICONS.troubleshooting },
] as const;

export function WlcGui({ lab, deviceId, onChange }: { lab: Lab; deviceId: string; onChange: () => void }) {
  const dev: Device = lab.device(deviceId);
  const cfg = dev.ios!.cfg;
  const wireless = cfg.wireless ?? defaultWireless();
  const state: WlcState = dev.wireless?.kind === "wlc" ? dev.wireless : { kind: "wlc", aps: [], clients: [] };
  // The web UI answers on the wireless management interface, or on any SVI with an address
  // (like the real controller), so it still works while the management interface is missing.
  const managed = wlcManagement(lab, dev);
  const anySvi = cfg.ifaces.find((ifc) => ifc.kind === "svi" && ifc.ip);
  const mgmt = managed ?? (anySvi?.ip ? { ip: anySvi.ip } : null);

  const [user, setUserState] = useState<string | null>(() => loggedIn(lab, deviceId));
  const setUser = (name: string | null) => {
    remember(lab, deviceId, name);
    setUserState(name);
  };
  const [login, setLogin] = useState({ name: "", password: "", error: "" });
  const [page, setPage] = useState<Page>("dashboard");
  const [menu, setMenu] = useState<null | "monitoring" | "configuration">(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [tagTab, setTagTab] = useState("Policy");
  const [confirmSave, setConfirmSave] = useState(false);

  // Opening a page counts like running its show command (for the labs' "look first" tasks).
  useEffect(() => {
    if (user) lab.noteGuiPage(deviceId, page);
  }, [lab, deviceId, user, page]);

  const go = (next: Page) => {
    setPage(next);
    setMenu(null);
    setEditing(null);
    setSelected([]);
    setMessage(null);
  };
  const apply = (lines: string[], done: string) => {
    const errors = lab.applyConfig(deviceId, lines);
    setMessage(errors.length ? { ok: false, text: errors.join(" ") } : { ok: true, text: done });
    onChange();
    return !errors.length;
  };
  const select = (key: string, value: boolean) => setSelected((list) => (value ? [...list, key] : list.filter((item) => item !== key)));

  /* ---------- login ---------- */
  if (!user) {
    const tryLogin = () => {
      const account = cfg.users.find((item) => item.name === login.name);
      const ok = account && (account.secret ?? account.password) === login.password;
      if (!ok) return setLogin({ ...login, error: "Authentication failed. Please try again." });
      if (account.privilege !== 15) return setLogin({ ...login, error: "Authorization failed: this user does not have privilege level 15." });
      setUser(account.name);
      setLogin({ name: "", password: "", error: "" });
    };
    const field = "mt-3 h-9 w-full rounded-sm border border-white/30 bg-white/95 px-3 text-sm text-[#39424e] outline-none placeholder:text-[#8b959e] focus:border-[#049fd9]";
    return (
      <div className="flex h-full items-center justify-center bg-[radial-gradient(ellipse_at_top,#1f4e6e,#0d2233_70%)] p-6">
        <form
          className="w-full max-w-[20rem] text-white"
          onSubmit={(event) => {
            event.preventDefault();
            tryLogin();
          }}
        >
          <p className="text-[1.375rem] font-light leading-tight">Catalyst 9800-L Wireless Controller</p>
          <p className="mt-6 text-sm text-white/80">Welcome! Please login to continue.</p>
          {!mgmt && <p className="mt-2 text-[0.6875rem] text-amber-300">The controller has no IP address yet: give an SVI one from the CLI first.</p>}
          <input className={field} placeholder="Username" aria-label="Username" value={login.name} onChange={(event) => setLogin({ ...login, name: event.target.value, error: "" })} disabled={!mgmt} autoComplete="off" />
          <input className={field} placeholder="Password" aria-label="Password" type="password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value, error: "" })} disabled={!mgmt} />
          {login.error && <p className="mt-2 text-[0.6875rem] text-[#ff8a93]">{login.error}</p>}
          <button type="submit" className="mt-4 h-9 w-full rounded-sm bg-[#049fd9] text-sm font-medium hover:bg-[#0386b8] disabled:opacity-40" disabled={!mgmt}>
            Log In
          </button>
          <p className="mt-6 text-[0.625rem] text-white/40">{mgmt ? `https://${mgmt.ip}` : ""}</p>
        </form>
      </div>
    );
  }

  /* ---------- pages ---------- */
  const svis = cfg.ifaces.filter((ifc) => ifc.kind === "svi");
  const vlanChoices = ["default", ...cfg.vlans.map((vlan) => String(vlan.id))];
  let body: ReactNode = null;
  let panel: ReactNode = null;

  const toolbar = (onAdd: () => void, onDelete?: () => void) => (
    <div className="mb-2 flex flex-wrap gap-2">
      <button type="button" className={plain} onClick={onAdd}>
        <Icon d={ICONS.plus} className="h-3 w-3 text-[#6cc04a]" /> Add
      </button>
      {onDelete && (
        <button type="button" className={plain} onClick={onDelete} disabled={!selected.length}>
          <Icon d={ICONS.x} className="h-3 w-3 text-[#cf2030]" /> Delete
        </button>
      )}
    </div>
  );

  if (page === "dashboard") {
    const tiles = [
      { title: "Access Points", value: state.aps.length, sub: "Joined" },
      { title: "Clients", value: state.clients.length, sub: "Total" },
      { title: "Wireless Networks", value: wireless.wlans.length, sub: `${wireless.wlans.filter((wlan) => !wlan.shutdown).length} enabled` },
      { title: "Rogues", value: 0, sub: "Detected" },
    ];
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.title} className="border border-[#dfe3e6] bg-white">
              <p className="border-b border-[#eceff1] px-3 py-1.5 text-xs font-semibold text-[#39424e]">{tile.title}</p>
              <div className="px-3 py-3">
                <p className="text-3xl font-light text-[#049fd9]">{tile.value}</p>
                <p className="text-[0.625rem] text-[#8b959e]">{tile.sub}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 border border-[#dfe3e6] bg-white p-3 text-xs text-[#39424e]">
          <p className="font-semibold">Controller</p>
          <p className="mt-1 text-[#58626c]">
            Wireless management interface: <span className="text-[#39424e]">{wireless.mgmt ?? "not configured"}</span>
            {managed ? ` · ${managed.ip}` : ""}
          </p>
        </div>
      </>
    );
  }

  if (page === "aps") {
    body = (
      <Grid
        head={["AP Name", "AP Model", "Admin Status", "IP Address", "Ethernet MAC", "AP Mode", "Operation Status", "Policy Tag"]}
        rows={state.aps.map((ap) => ({ key: ap.mac, cells: [ap.name, "C9120AXI-B", <Status key="s" up />, ap.ip, ap.mac, "Local", "Registered", ap.tag] }))}
        empty="No APs have joined this controller."
      />
    );
  }

  if (page === "clients") {
    body = (
      <Grid
        head={["Client MAC Address", "IPv4 Address", "AP Name", "SSID", "WLAN ID", "Client Type", "State", "VLAN"]}
        rows={state.clients.map((client) => ({ key: client.mac, cells: [client.mac, lab.device(client.id).pc?.ip || "—", client.ap, client.ssid, client.wlanId, "WLAN", "Run", client.vlan] }))}
        empty="No clients are associated."
      />
    );
  }

  if (page === "wlans") {
    body = (
      <>
        {toolbar(
          () => setEditing({ kind: "wlan" }),
          () => {
            if (apply(selected.map((name) => `no wlan ${name}`), `${selected.length} WLAN(s) deleted.`)) setSelected([]);
          }
        )}
        <Grid
          head={["Status", "Name", "ID", "SSID", "2.4/5 GHz Security"]}
          selected={selected}
          onSelect={select}
          rows={wireless.wlans.map((wlan) => ({
            key: wlan.profile,
            cells: [
              <Status key="s" up={!wlan.shutdown} />,
              <button key="n" type="button" className={link} onClick={() => setEditing({ kind: "wlan", name: wlan.profile })}>
                {wlan.profile}
              </button>,
              wlan.id,
              wlan.ssid,
              securityLabel(wlan),
            ],
          }))}
          empty="No WLANs configured."
        />
      </>
    );
    if (editing?.kind === "wlan") {
      const existing = wireless.wlans.find((item) => item.profile === editing.name);
      panel = (
        <WlanPanel
          key={editing.name ?? "new"}
          wlan={existing}
          usedIds={wireless.wlans.filter((item) => item !== existing).map((item) => item.id)}
          onCancel={() => setEditing(null)}
          onApply={(form) => {
            const lines = existing
              ? [`wlan ${existing.profile}`, "shutdown", "exit", `wlan ${existing.profile} ${existing.id} ${form.ssid}`]
              : [`wlan ${form.profile} ${form.id} ${form.ssid}`, "shutdown"];
            lines.push(...l2Lines(form.l2), form.broadcast ? "broadcast-ssid" : "no broadcast-ssid", form.enabled ? "no shutdown" : "shutdown", "exit");
            if (apply(lines, `WLAN ${form.profile} ${existing ? "updated" : "added"} successfully.`)) setEditing(null);
          }}
        />
      );
    }
  }

  if (page === "policy") {
    body = (
      <>
        {toolbar(
          () => setEditing({ kind: "policy" }),
          () => {
            const removable = selected.filter((name) => name !== DEFAULT_POLICY);
            if (apply(removable.map((name) => `no wireless profile policy ${name}`), `${removable.length} policy profile(s) deleted.`)) setSelected([]);
          }
        )}
        <Grid
          head={["Admin Status", "Associated Policy Tags", "Policy Profile Name", "Description"]}
          selected={selected}
          onSelect={select}
          rows={wireless.policies.map((policy) => ({
            key: policy.name,
            cells: [
              <Status key="s" up={!policy.shutdown} />,
              wireless.tags
                .filter((tag) => tag.maps.some((map) => map.policy === policy.name) || (tag.name === DEFAULT_TAG && !tag.maps.length && policy.name === DEFAULT_POLICY))
                .map((tag) => tag.name)
                .join(", "),
              <button key="n" type="button" className={link} onClick={() => setEditing({ kind: "policy", name: policy.name })}>
                {policy.name}
              </button>,
              policy.description ?? (policy.name === DEFAULT_POLICY ? "default policy profile" : ""),
            ],
          }))}
          empty="No policy profiles."
        />
      </>
    );
    if (editing?.kind === "policy") {
      const existing = wireless.policies.find((item) => item.name === editing.name);
      panel = (
        <PolicyPanel
          key={editing.name ?? "new"}
          name={existing?.name}
          vlan={existing ? existing.vlan || "default" : "default"}
          description={existing?.description ?? ""}
          enabled={existing ? !existing.shutdown : true}
          vlans={vlanChoices}
          onCancel={() => setEditing(null)}
          onApply={(form) => {
            const lines = [
              `wireless profile policy ${form.name}`,
              form.description ? `description ${form.description}` : "no description",
              form.vlan && form.vlan !== "default" ? `vlan ${form.vlan}` : "no vlan",
              form.enabled ? "no shutdown" : "shutdown",
              "exit",
            ];
            if (apply(lines, `Policy profile ${form.name} ${existing ? "updated" : "added"} successfully.`)) setEditing(null);
          }}
        />
      );
    }
  }

  if (page === "tags") {
    body = (
      <>
        <div className="mb-3 flex gap-5 border-b border-[#dfe3e6] text-xs">
          {["Policy", "Site", "RF", "AP"].map((tab) => (
            <button key={tab} type="button" onClick={() => setTagTab(tab)} className={`-mb-px border-b-2 py-1.5 ${tagTab === tab ? "border-[#049fd9] font-semibold text-[#049fd9]" : "border-transparent text-[#58626c]"}`}>
              {tab}
            </button>
          ))}
        </div>
        {tagTab === "Policy" && (
          <>
            {toolbar(
              () => setEditing({ kind: "tag" }),
              () => {
                const removable = selected.filter((name) => name !== DEFAULT_TAG);
                if (apply(removable.map((name) => `no wireless tag policy ${name}`), `${removable.length} policy tag(s) deleted.`)) setSelected([]);
              }
            )}
            <Grid
              head={["Policy Tag Name", "Description"]}
              selected={selected}
              onSelect={select}
              rows={wireless.tags.map((tag) => ({
                key: tag.name,
                cells: [
                  <button key="n" type="button" className={link} onClick={() => setEditing({ kind: "tag", name: tag.name })}>
                    {tag.name}
                  </button>,
                  tag.description ?? (tag.name === DEFAULT_TAG ? "default policy-tag" : ""),
                ],
              }))}
              empty="No policy tags."
            />
          </>
        )}
        {tagTab === "Site" && <Grid head={["Site Tag Name", "Description"]} rows={[{ key: "s", cells: ["default-site-tag", "default site tag"] }]} empty="" />}
        {tagTab === "RF" && <Grid head={["RF Tag Name", "Description"]} rows={[{ key: "r", cells: ["default-rf-tag", "default RF tag"] }]} empty="" />}
        {tagTab === "AP" && (
          <Grid
            head={["AP MAC Address", "Policy Tag Name", "Site Tag Name", "RF Tag Name"]}
            rows={Object.entries(wireless.apTags).map(([mac, tag]) => ({ key: mac, cells: [mac, tag, "default-site-tag", "default-rf-tag"] }))}
            empty="No static AP tags. Tag an AP from Configuration » Wireless » Access Points."
          />
        )}
      </>
    );
    if (editing?.kind === "tag") {
      const existing = wireless.tags.find((item) => item.name === editing.name);
      panel = (
        <TagPanel
          key={editing.name ?? "new"}
          name={existing?.name}
          description={existing?.description ?? ""}
          maps={existing?.maps ?? []}
          wlans={wireless.wlans.map((wlan) => wlan.profile)}
          policies={wireless.policies.map((policy) => policy.name)}
          onCancel={() => setEditing(null)}
          onApply={(name, description, maps, removed) => {
            const lines = [
              `wireless tag policy ${name}`,
              ...(description ? [`description ${description}`] : []),
              ...removed.map((map) => `no wlan ${map.wlan} policy ${map.policy}`),
              ...maps.map((map) => `wlan ${map.wlan} policy ${map.policy}`),
              "exit",
            ];
            if (apply(lines, `Policy tag ${name} ${existing ? "updated" : "added"} successfully.`)) setEditing(null);
          }}
        />
      );
    }
  }

  if (page === "aptags") {
    body = (
      <>
        <p className="mb-1 text-xs font-semibold text-[#39424e]">All Access Points</p>
        <p className="mb-2 text-[0.6875rem] text-[#58626c]">Number of AP(s): {state.aps.length}</p>
        <Grid
          head={["AP Name", "AP Model", "Admin Status", "IP Address", "Ethernet MAC", "AP Mode", "Operation Status", "Policy Tag", "Site Tag", "RF Tag"]}
          rows={state.aps.map((ap) => ({
            key: ap.mac,
            cells: [
              <button key="n" type="button" className={link} onClick={() => setEditing({ kind: "ap", mac: ap.mac })}>
                {ap.name}
              </button>,
              "C9120AXI-B",
              <Status key="s" up />,
              ap.ip,
              ap.mac,
              "Local",
              "Registered",
              wireless.apTags[ap.mac] ?? DEFAULT_TAG,
              "default-site-tag",
              "default-rf-tag",
            ],
          }))}
          empty="No APs have joined, so there is nothing to configure yet."
        />
      </>
    );
    if (editing?.kind === "ap") {
      const ap = state.aps.find((item) => item.mac === editing.mac);
      if (ap)
        panel = (
          <ApPanel
            key={ap.mac}
            name={ap.name}
            mac={ap.mac}
            ip={ap.ip}
            tag={wireless.apTags[ap.mac] ?? DEFAULT_TAG}
            tags={wireless.tags.map((tag) => tag.name)}
            onCancel={() => setEditing(null)}
            onApply={(tag) => {
              const lines = tag === DEFAULT_TAG ? [`ap ${ap.mac}`, "no policy-tag", "exit"] : [`ap ${ap.mac}`, `policy-tag ${tag}`, "exit"];
              if (apply(lines, `${ap.name} updated successfully.`)) setEditing(null);
            }}
          />
        );
    }
  }

  if (page === "mgmt") {
    const current = svis.find((ifc) => ifc.name.toLowerCase() === (wireless.mgmt ?? "").toLowerCase());
    body = (
      <>
        {toolbar(() => setEditing({ kind: "mgmt" }))}
        <Grid
          head={["Interface Name", "Interface Type", "VLAN ID", "IP Address", "IP Netmask"]}
          rows={wireless.mgmt ? [{ key: wireless.mgmt, cells: [wireless.mgmt, "Management", wireless.mgmt.replace(/\D/g, ""), current?.ip ?? "—", current?.mask ?? "—"] }] : []}
          empty="No wireless management interface. APs can't join until one is set."
        />
      </>
    );
    if (editing?.kind === "mgmt")
      panel = (
        <MgmtPanel
          svis={svis.map((ifc) => ({ name: ifc.name, ip: ifc.ip ?? "" }))}
          current={wireless.mgmt ?? ""}
          onCancel={() => setEditing(null)}
          onApply={(name) => {
            if (apply([`wireless management interface ${name}`], `Wireless management interface set to ${name}.`)) setEditing(null);
          }}
        />
      );
  }

  const crumb = CRUMB[page];
  return (
    <div className="relative flex h-full min-h-0 bg-[#f2f4f5] font-sans text-[#39424e]">
      <nav className="relative z-20 flex w-12 shrink-0 flex-col bg-[#1e2c3a] py-2 text-[#c6ccd2] sm:w-40">
        {SIDE.map((item) => {
          const active =
            item.id === "dashboard"
              ? page === "dashboard"
              : (item.id === "monitoring" && (page === "aps" || page === "clients")) || (item.id === "configuration" && !["dashboard", "aps", "clients"].includes(page));
          const flyout = item.id === "monitoring" || item.id === "configuration";
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              onClick={() =>
                item.id === "dashboard" ? go("dashboard") : flyout ? setMenu(menu === item.id ? null : item.id) : setMessage({ ok: false, text: `${item.label} isn't part of this lab.` })
              }
              className={`flex items-center gap-2.5 border-l-[3px] px-3 py-2.5 text-left text-xs transition ${active || menu === item.id ? "border-[#049fd9] bg-[#2b3e50] text-white" : "border-transparent hover:bg-[#26384a] hover:text-white"}`}
            >
              <Icon d={item.icon} className="h-[1.125rem] w-[1.125rem] shrink-0" />
              <span className="hidden flex-1 sm:inline">{item.label}</span>
              {flyout && <Icon d={ICONS.chevron} className="hidden h-3 w-3 sm:block" />}
            </button>
          );
        })}
        {menu && (
          <div className="absolute left-full top-0 z-30 flex w-max max-w-[min(34rem,70vw)] flex-wrap gap-x-8 gap-y-3 bg-[#2b3e50] p-4 shadow-2xl">
            {MENU.find((item) => item.id === menu)!.columns.map((column) => (
              <div key={column.title} className="min-w-[7.5rem]">
                <p className="mb-1.5 text-xs font-semibold text-white">{column.title}</p>
                {column.items.map((entry) => (
                  <button
                    key={entry.label}
                    type="button"
                    onClick={() => (entry.page ? go(entry.page) : setMessage({ ok: false, text: `${column.title} › ${entry.label} isn't part of this lab.` }))}
                    className={`block py-0.5 text-left text-xs ${entry.page ? "text-[#9fd8ee] hover:text-white" : "text-[#7f8c99]"}`}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </nav>
      {menu && <button type="button" aria-label="Close menu" className="absolute inset-0 z-10 cursor-default" onClick={() => setMenu(null)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-[#dfe3e6] bg-white px-4 py-2">
          <span className="truncate text-sm text-[#39424e]">
            Catalyst 9800-L Wireless Controller <span className="hidden text-[0.625rem] text-[#8b959e] md:inline">17.9.4</span>
          </span>
          <span className="ml-auto hidden items-center gap-1.5 rounded-sm border border-[#dfe3e6] px-2 py-1 text-[0.6875rem] text-[#8b959e] xl:flex">
            <Icon d={ICONS.search} className="h-3 w-3" /> Search APs and Clients
          </span>
          <span className="ml-auto hidden text-[0.6875rem] text-[#58626c] sm:inline xl:ml-0">
            Welcome <span className="font-semibold">{user}</span>
          </span>
          <span className="flex items-center gap-2.5 text-[#58626c]">
            <button type="button" title="Home" aria-label="Home" onClick={() => go("dashboard")} className="hover:text-[#049fd9]">
              <Icon d={ICONS.home} />
            </button>
            <span title="Alerts">
              <Icon d={ICONS.bell} />
            </span>
            <button type="button" title="Save Configuration" aria-label="Save Configuration" onClick={() => setConfirmSave(true)} className="hover:text-[#049fd9]">
              <Icon d={ICONS.save} />
            </button>
            <button type="button" title="Log Out" aria-label="Log Out" onClick={() => setUser(null)} className="hover:text-[#049fd9]">
              <Icon d={ICONS.logout} />
            </button>
          </span>
        </header>
        <div className="flex items-center gap-1 border-b border-[#dfe3e6] bg-white px-4 py-1.5 text-xs">
          {crumb.map((part, index) => (
            <span key={part} className={index === crumb.length - 1 ? "font-semibold text-[#39424e]" : "text-[#049fd9]"}>
              {index > 0 && <span className="mx-1 text-[#8b959e]">»</span>}
              {part}
            </span>
          ))}
        </div>
        {message && (
          <p className={`flex items-center gap-2 border-b px-4 py-1.5 text-[0.6875rem] ${message.ok ? "border-[#cfe8c4] bg-[#f1f9ed] text-[#3a7d22]" : "border-[#f3c5ca] bg-[#fdf0f1] text-[#cf2030]"}`}>
            <Icon d={message.ok ? ICONS.check : ICONS.troubleshooting} className="h-3.5 w-3.5" />
            {message.text}
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{body}</div>
      </div>
      {panel}
      {confirmSave && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/30 p-4">
          <div className="w-full max-w-sm bg-white shadow-2xl" role="dialog" aria-label="Save configuration">
            <p className="border-b border-[#dfe3e6] px-4 py-2.5 text-sm font-semibold">Confirm</p>
            <p className="px-4 py-3 text-xs">The running configuration will be saved to the startup configuration. Do you want to continue?</p>
            <div className="flex justify-end gap-2 border-t border-[#dfe3e6] px-4 py-2.5">
              <button type="button" className={plain} onClick={() => setConfirmSave(false)}>
                No
              </button>
              <button
                type="button"
                className={primary}
                onClick={() => {
                  lab.saveConfig(deviceId);
                  setConfirmSave(false);
                  setMessage({ ok: true, text: "Configuration saved successfully." });
                  onChange();
                }}
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- panels ---------- */

type WlanForm = { profile: string; id: number; ssid: string; enabled: boolean; broadcast: boolean; l2: L2 };

function WlanPanel({ wlan, usedIds, onApply, onCancel }: { wlan?: WlanConfig; usedIds: number[]; onApply: (form: WlanForm) => void; onCancel: () => void }) {
  const [tab, setTab] = useState("General");
  const [l2tab, setL2tab] = useState("Layer2");
  const [form, setForm] = useState<WlanForm>({
    profile: wlan?.profile ?? "",
    id: wlan?.id ?? [1, 2, 3, 4, 5, 6, 7, 8].find((id) => !usedIds.includes(id)) ?? 1,
    ssid: wlan?.ssid ?? "",
    enabled: wlan ? !wlan.shutdown : true,
    broadcast: wlan?.broadcast ?? true,
    l2: l2Of(wlan),
  });
  const l2 = form.l2;
  const setL2 = (change: Partial<L2>) => setForm({ ...form, l2: { ...l2, ...change } });
  const problem = !/^\S+$/.test(form.profile)
    ? "Profile Name is required."
    : !/^\S+$/.test(form.ssid)
      ? "SSID is required."
      : usedIds.includes(form.id)
        ? `WLAN ID ${form.id} is already in use.`
        : l2Problem(l2, !!wlan?.psk);
  const secure = l2.mode !== "none";
  return (
    <Panel
      title={wlan ? `Edit WLAN` : "Add WLAN"}
      tabs={["General", "Security", "Advanced"]}
      tab={tab}
      onTab={setTab}
      onCancel={onCancel}
      onApply={() => onApply(form)}
      applyLabel={wlan ? "Update & Apply to Device" : "Apply to Device"}
      error={problem}
    >
      {tab === "General" && (
        <div className="grid gap-x-6 md:grid-cols-2">
          <div>
            <Row label="Profile Name" required>
              <input className={input} aria-label="Profile Name" value={form.profile} disabled={!!wlan} onChange={(event) => setForm({ ...form, profile: event.target.value.trim() })} />
            </Row>
            <Row label="SSID" required>
              <input className={input} aria-label="SSID" value={form.ssid} onChange={(event) => setForm({ ...form, ssid: event.target.value.trim() })} />
            </Row>
            <Row label="WLAN ID" required>
              <input className={input} aria-label="WLAN ID" type="number" min={1} max={4096} value={form.id} disabled={!!wlan} onChange={(event) => setForm({ ...form, id: Number(event.target.value) })} />
            </Row>
          </div>
          <div>
            <Row label="Status">
              <Toggle label="Status" on={form.enabled} onChange={(value) => setForm({ ...form, enabled: value })} />
            </Row>
            <Row label="Broadcast SSID">
              <Toggle label="Broadcast SSID" on={form.broadcast} onChange={(value) => setForm({ ...form, broadcast: value })} />
            </Row>
          </div>
          <div className="mt-2 md:col-span-2">
            <Section title="Radio Policy">
              <div className="flex flex-wrap gap-x-6 text-xs text-[#8b959e]">
                <span>6 GHz Status: ENABLED</span>
                <span>5 GHz Status: ENABLED</span>
                <span>2.4 GHz Status: ENABLED</span>
              </div>
            </Section>
          </div>
        </div>
      )}
      {tab === "Security" && (
        <>
          <div className="mb-3 flex gap-5 border-b border-[#eceff1] text-xs">
            {["Layer2", "Layer3", "AAA"].map((item) => (
              <button key={item} type="button" onClick={() => setL2tab(item)} className={`-mb-px border-b-2 py-1.5 ${l2tab === item ? "border-[#049fd9] font-semibold text-[#049fd9]" : "border-transparent text-[#58626c]"}`}>
                {item}
              </button>
            ))}
          </div>
          {l2tab === "Layer2" && (
            <>
              <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs" role="radiogroup" aria-label="Layer2 Security Mode">
                {(
                  [
                    ["wpa-wpa2", "WPA + WPA2"],
                    ["wpa2-wpa3", "WPA2 + WPA3"],
                    ["wpa3", "WPA3"],
                    ["none", "None"],
                  ] as [L2Mode, string][]
                ).map(([mode, label]) => (
                  <label key={mode} className="flex items-center gap-1.5">
                    <input type="radio" name="l2mode" className="accent-[#049fd9]" checked={l2.mode === mode} onChange={() => setForm({ ...form, l2: { ...L2_DEFAULTS[mode], key: l2.key } })} />
                    {label}
                  </label>
                ))}
                <label className="flex items-center gap-1.5 text-[#a8b0b8]">
                  <input type="radio" disabled /> Static WEP
                </label>
              </div>
              {secure && (
                <div className="grid gap-x-6 md:grid-cols-2">
                  <div>
                    <Section title="Protected Management Frame">
                      <Row label="PMF">
                        <select className={input} aria-label="PMF" value={l2.pmf} onChange={(event) => setL2({ pmf: event.target.value as L2["pmf"] })}>
                          <option value="disabled">Disabled</option>
                          <option value="optional">Optional</option>
                          <option value="mandatory">Required</option>
                        </select>
                      </Row>
                    </Section>
                    <Section title="WPA Parameters">
                      <Check label="WPA Policy" checked={false} disabled />
                      <Check label="WPA2 Policy" checked={l2.wpa2} onChange={(value) => setL2({ wpa2: value })} disabled={l2.mode === "wpa3"} />
                      <Check label="WPA3 Policy" checked={l2.wpa3} onChange={(value) => setL2({ wpa3: value })} disabled={l2.mode === "wpa-wpa2"} />
                    </Section>
                    <Section title="WPA2/WPA3 Encryption">
                      <Check label="AES(CCMP128)" checked={l2.aes} disabled />
                      <Check label="CCMP256" checked={false} disabled />
                      <Check label="GCMP128" checked={false} disabled />
                      <Check label="GCMP256" checked={false} disabled />
                    </Section>
                  </div>
                  <div>
                    <Section title="Auth Key Mgmt">
                      <Check label="802.1X" checked={l2.dot1x} onChange={(value) => setL2({ dot1x: value })} disabled={l2.mode === "wpa3"} />
                      <Check label="PSK" checked={l2.psk} onChange={(value) => setL2({ psk: value })} disabled={l2.mode === "wpa3"} />
                      <Check label="CCKM" checked={false} disabled />
                      <Check label="FT + 802.1X" checked={false} disabled />
                      <Check label="FT + PSK" checked={false} disabled />
                      <Check label="SAE" checked={l2.sae} onChange={(value) => setL2({ sae: value })} disabled={l2.mode === "wpa-wpa2"} />
                    </Section>
                    {(l2.psk || l2.sae) && (
                      <>
                        <Row label="PSK Format">
                          <select className={input} aria-label="PSK Format" defaultValue="ascii">
                            <option value="ascii">ASCII</option>
                          </select>
                        </Row>
                        <Row label="PSK Type">
                          <select className={input} defaultValue="unencrypted">
                            <option value="unencrypted">Unencrypted</option>
                          </select>
                        </Row>
                        <Row label="Pre-Shared Key" required={!wlan?.psk} help={wlan?.psk ? "Leave empty to keep the current key." : "8 to 63 characters."}>
                          <input className={input} aria-label="Pre-Shared Key" type="password" value={l2.key} onChange={(event) => setL2({ key: event.target.value })} autoComplete="new-password" />
                        </Row>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          {l2tab !== "Layer2" && <p className="text-xs text-[#8b959e]">{l2tab === "Layer3" ? "Web Policy: disabled. Layer3 settings stay at their defaults in this lab." : "Authentication List: not configured. AAA stays at its defaults in this lab."}</p>}
        </>
      )}
      {tab === "Advanced" && (
        <div className="grid gap-x-6 text-xs md:grid-cols-2">
          <Row label="Coverage Hole Detection">
            <input type="checkbox" checked readOnly className="accent-[#049fd9]" />
          </Row>
          <Row label="Session Timeout (sec)">
            <input className={input} value="1800" disabled />
          </Row>
          <Row label="Client Exclusion">
            <input type="checkbox" checked readOnly className="accent-[#049fd9]" />
          </Row>
          <Row label="Max Client Connections">
            <input className={input} value="0" disabled />
          </Row>
        </div>
      )}
    </Panel>
  );
}

function PolicyPanel(props: { name?: string; vlan: string; description: string; enabled: boolean; vlans: string[]; onApply: (form: { name: string; vlan: string; description: string; enabled: boolean }) => void; onCancel: () => void }) {
  const [tab, setTab] = useState("General");
  const [form, setForm] = useState({ name: props.name ?? "", vlan: props.vlan, description: props.description, enabled: props.enabled });
  const choices = props.vlans.includes(form.vlan) ? props.vlans : [...props.vlans, form.vlan];
  return (
    <Panel
      title={props.name ? "Edit Policy Profile" : "Add Policy Profile"}
      tabs={["General", "Access Policies", "QOS and AVC", "Mobility", "Advanced"]}
      tab={tab}
      onTab={setTab}
      onCancel={props.onCancel}
      onApply={() => props.onApply(form)}
      applyLabel={props.name ? "Update & Apply to Device" : "Apply to Device"}
      error={/^\S+$/.test(form.name) ? null : "Name is required."}
    >
      {tab === "General" && (
        <div className="grid gap-x-6 md:grid-cols-2">
          <div>
            <Row label="Name" required>
              <input className={input} aria-label="Name" value={form.name} disabled={!!props.name} onChange={(event) => setForm({ ...form, name: event.target.value.trim() })} />
            </Row>
            <Row label="Description">
              <input className={input} aria-label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </Row>
            <Row label="Status">
              <Toggle label="Status" on={form.enabled} onChange={(value) => setForm({ ...form, enabled: value })} />
            </Row>
            <Row label="Passive Client">
              <Toggle on={false} disabled />
            </Row>
          </div>
          <div>
            <Section title="WLAN Switching Policy">
              <Row label="Central Switching">
                <Toggle on disabled />
              </Row>
              <Row label="Central Authentication">
                <Toggle on disabled />
              </Row>
              <Row label="Central DHCP">
                <Toggle on disabled />
              </Row>
              <Row label="Flex NAT/PAT">
                <Toggle on={false} disabled />
              </Row>
            </Section>
          </div>
        </div>
      )}
      {tab === "Access Policies" && (
        <div className="max-w-md">
          <Section title="VLAN">
            <Row label="VLAN/VLAN Group" help="Clients of WLANs mapped to this profile are put in this VLAN.">
              <select className={input} aria-label="VLAN/VLAN Group" value={form.vlan} onChange={(event) => setForm({ ...form, vlan: event.target.value })}>
                {choices.map((vlan) => (
                  <option key={vlan} value={vlan}>
                    {vlan === "default" ? "default" : /^\d+$/.test(vlan) ? `VLAN${vlan.padStart(4, "0")}` : vlan}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Multicast VLAN">
              <input className={input} disabled placeholder="Enter Multicast VLAN" />
            </Row>
          </Section>
        </div>
      )}
      {(tab === "QOS and AVC" || tab === "Mobility" || tab === "Advanced") && <p className="text-xs text-[#8b959e]">These settings stay at their defaults in this lab.</p>}
    </Panel>
  );
}

function TagPanel(props: {
  name?: string;
  description: string;
  maps: { wlan: string; policy: string }[];
  wlans: string[];
  policies: string[];
  onApply: (name: string, description: string, maps: { wlan: string; policy: string }[], removed: { wlan: string; policy: string }[]) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(props.name ?? "");
  const [description, setDescription] = useState(props.description);
  const [maps, setMaps] = useState(props.maps);
  const [adding, setAdding] = useState<{ wlan: string; policy: string } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const removed = props.maps.filter((old) => !maps.some((map) => map.wlan === old.wlan && map.policy === old.policy));
  return (
    <Panel
      title={props.name ? "Edit Policy Tag" : "Add Policy Tag"}
      onCancel={props.onCancel}
      onApply={() => props.onApply(name, description, maps, removed)}
      applyLabel={props.name ? "Update & Apply to Device" : "Apply to Device"}
      error={/^\S+$/.test(name) ? (adding ? "Finish the WLAN-POLICY map first (✓ adds it)." : null) : "Name is required."}
    >
      <div className="max-w-md">
        <Row label="Name" required>
          <input className={input} aria-label="Name" value={name} disabled={!!props.name} onChange={(event) => setName(event.target.value.trim())} />
        </Row>
        <Row label="Description">
          <input className={input} aria-label="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
        </Row>
      </div>
      <div className="mt-3">
        <p className="mb-1.5 text-xs font-semibold">
          <span className="mr-1 text-[#049fd9]">▾</span>WLAN-POLICY Maps: {maps.length}
        </p>
        <div className="mb-2 flex gap-2">
          <button type="button" className={plain} onClick={() => setAdding({ wlan: props.wlans[0] ?? "", policy: props.policies[0] ?? "" })} disabled={!!adding}>
            <Icon d={ICONS.plus} className="h-3 w-3 text-[#6cc04a]" /> Add
          </button>
          <button
            type="button"
            className={plain}
            disabled={!picked.length}
            onClick={() => {
              setMaps(maps.filter((map) => !picked.includes(map.wlan)));
              setPicked([]);
            }}
          >
            <Icon d={ICONS.x} className="h-3 w-3 text-[#cf2030]" /> Delete
          </button>
        </div>
        <Grid
          head={["WLAN Profile", "Policy Profile"]}
          selected={picked}
          onSelect={(key, value) => setPicked((list) => (value ? [...list, key] : list.filter((item) => item !== key)))}
          rows={maps.map((map) => ({ key: map.wlan, cells: [map.wlan, map.policy] }))}
          empty="No maps."
        />
        {adding && (
          <div className="mt-2 flex flex-wrap items-end gap-2 border border-[#dfe3e6] bg-[#f9fafb] p-2">
            <label className="text-[0.6875rem]">
              WLAN Profile<span className="text-[#cf2030]">*</span>
              <select className={`${input} mt-0.5 w-40`} aria-label="WLAN Profile" value={adding.wlan} onChange={(event) => setAdding({ ...adding, wlan: event.target.value })}>
                {props.wlans.map((wlan) => (
                  <option key={wlan}>{wlan}</option>
                ))}
              </select>
            </label>
            <label className="text-[0.6875rem]">
              Policy Profile<span className="text-[#cf2030]">*</span>
              <select className={`${input} mt-0.5 w-44`} aria-label="Policy Profile" value={adding.policy} onChange={(event) => setAdding({ ...adding, policy: event.target.value })}>
                {props.policies.map((policy) => (
                  <option key={policy}>{policy}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label="Add map"
              className="flex h-7 w-7 items-center justify-center rounded-sm bg-[#6cc04a] text-white disabled:opacity-40"
              disabled={!adding.wlan || !adding.policy}
              onClick={() => {
                setMaps([...maps.filter((map) => map.wlan !== adding.wlan), adding]);
                setAdding(null);
              }}
            >
              <Icon d={ICONS.check} className="h-3.5 w-3.5" />
            </button>
            <button type="button" aria-label="Cancel map" className="flex h-7 w-7 items-center justify-center rounded-sm bg-[#cf2030] text-white" onClick={() => setAdding(null)}>
              <Icon d={ICONS.x} className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </Panel>
  );
}

function ApPanel(props: { name: string; mac: string; ip: string; tag: string; tags: string[]; onApply: (tag: string) => void; onCancel: () => void }) {
  const [tab, setTab] = useState("General");
  const [tag, setTag] = useState(props.tag);
  return (
    <Panel title="Edit AP" tabs={["General", "Interfaces", "High Availability", "Inventory", "Advanced"]} tab={tab} onTab={setTab} onCancel={props.onCancel} onApply={() => props.onApply(tag)} applyLabel="Update & Apply to Device">
      {tab === "General" ? (
        <div className="grid gap-x-6 md:grid-cols-2">
          <div>
            <Section title="General">
              <Row label="AP Name">
                <input className={input} value={props.name} disabled />
              </Row>
              <Row label="Location">
                <input className={input} value="default location" disabled />
              </Row>
              <Row label="Ethernet MAC">
                <input className={input} value={props.mac} disabled />
              </Row>
              <Row label="IP Address">
                <input className={input} value={props.ip} disabled />
              </Row>
              <Row label="Admin Status">
                <Toggle on disabled />
              </Row>
              <Row label="AP Mode">
                <input className={input} value="Local" disabled />
              </Row>
            </Section>
          </div>
          <div>
            <Section title="Tags">
              <Row label="Policy">
                <select className={input} aria-label="Policy" value={tag} onChange={(event) => setTag(event.target.value)}>
                  {props.tags.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </Row>
              <Row label="Site">
                <select className={input} disabled>
                  <option>default-site-tag</option>
                </select>
              </Row>
              <Row label="RF">
                <select className={input} disabled>
                  <option>default-rf-tag</option>
                </select>
              </Row>
            </Section>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[#8b959e]">These settings stay at their defaults in this lab.</p>
      )}
    </Panel>
  );
}

function MgmtPanel(props: { svis: { name: string; ip: string }[]; current: string; onApply: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(props.current || props.svis[0]?.name || "");
  return (
    <Panel title="Add Management Interface" onCancel={props.onCancel} onApply={() => props.onApply(name)} applyLabel="Apply to Device" error={name ? null : "Create an SVI with an IP address on the CLI first."}>
      <div className="max-w-md">
        <Row label="Interface Type">
          <input className={input} value="Management" disabled />
        </Row>
        <Row label="Interface Name" required>
          <select className={input} aria-label="Interface Name" value={name} onChange={(event) => setName(event.target.value)}>
            {props.svis.map((svi) => (
              <option key={svi.name} value={svi.name}>
                {svi.name} {svi.ip ? `(${svi.ip})` : "(no address)"}
              </option>
            ))}
          </select>
        </Row>
      </div>
    </Panel>
  );
}
