"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Lab } from "@/lib/netsim/lab";
import type { Device } from "@/lib/netsim/types";
import { DEFAULT_POLICY, DEFAULT_TAG, defaultWireless, securityLabel, wlcManagement, type WlanConfig, type WlcState } from "@/lib/netsim/wireless";

/**
 * The Catalyst 9800 web interface, simplified to what the CCNA asks about: log in with a
 * privilege 15 account, then create WLANs (with their Layer 2 security), policy profiles
 * (the client VLAN), policy tags (which WLAN uses which policy), tag the APs, and watch APs
 * and clients join. Every change is sent to the controller as the CLI commands the real GUI
 * would generate, so the CLI and the GUI always show the same configuration.
 */

type Page = "dashboard" | "aps" | "clients" | "wlans" | "policy" | "tags" | "aptags" | "mgmt";
type Mode = "wpa2-psk" | "wpa3-sae" | "wpa2-wpa3" | "wpa2-ent" | "open";

const NAV: { group: string; items: { id: Page; label: string }[] }[] = [
  { group: "Monitoring", items: [{ id: "dashboard", label: "Dashboard" }, { id: "aps", label: "Access points" }, { id: "clients", label: "Clients" }] },
  {
    group: "Configuration",
    items: [
      { id: "wlans", label: "WLANs" },
      { id: "policy", label: "Policy profiles" },
      { id: "tags", label: "Policy tags" },
      { id: "aptags", label: "AP tagging" },
      { id: "mgmt", label: "Wireless management" },
    ],
  },
];

function modeOf(wlan: WlanConfig): Mode {
  if (!wlan.wpa || (!wlan.wpa2 && !wlan.wpa3)) return "open";
  if (wlan.wpa2 && wlan.wpa3 && wlan.akmPsk && wlan.akmSae) return "wpa2-wpa3";
  if (wlan.wpa3 && wlan.akmSae) return "wpa3-sae";
  if (wlan.akmPsk) return "wpa2-psk";
  return "wpa2-ent";
}

/** An empty key field when editing keeps the current key, so no set-key line is sent. */
const setKey = (key: string) => (key ? [`security wpa psk set-key ascii 0 ${key}`] : []);

/** The CLI the real GUI generates for a WLAN's Layer 2 security. */
function securityLines(mode: Mode, key: string): string[] {
  switch (mode) {
    case "open":
      return ["no security wpa akm dot1x", "no security wpa wpa2", "no security wpa"];
    case "wpa2-ent":
      return ["security wpa", "security wpa wpa2", "no security wpa wpa3", "security wpa akm dot1x", "no security wpa akm psk", "no security wpa akm sae", "no security pmf"];
    case "wpa2-psk":
      return ["security wpa", "security wpa wpa2", "no security wpa wpa3", "no security wpa akm dot1x", "security wpa akm psk", "no security wpa akm sae", ...setKey(key), "no security pmf"];
    case "wpa3-sae":
      return ["security wpa", "no security wpa wpa2", "security wpa wpa3", "no security wpa akm dot1x", "no security wpa akm psk", "security wpa akm sae", ...setKey(key), "security pmf mandatory"];
    case "wpa2-wpa3":
      return ["security wpa", "security wpa wpa2", "security wpa wpa3", "no security wpa akm dot1x", "security wpa akm psk", "security wpa akm sae", ...setKey(key), "security pmf optional"];
  }
}

const MODE_LABEL: Record<Mode, string> = {
  "wpa2-psk": "WPA2-Personal (PSK)",
  "wpa3-sae": "WPA3-Personal (SAE)",
  "wpa2-wpa3": "WPA2 + WPA3 Personal (transition)",
  "wpa2-ent": "WPA2-Enterprise (802.1X)",
  open: "Open (no security)",
};

const input = "w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500";
const button = "rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-40";
const ghost = "rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-sky-500 hover:text-sky-700";

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-[0.6875rem] font-medium text-slate-600">
      {label}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-[0.625rem] font-normal text-slate-400">{hint}</span>}
    </label>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[32rem] text-left text-xs">
        <thead className="bg-slate-50 text-[0.625rem] uppercase tracking-wider text-slate-500">
          <tr>{head.map((cell) => <th key={cell} className="px-3 py-2 font-semibold">{cell}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={index} className="border-t border-slate-100 text-slate-700">
                {row.map((cell, column) => <td key={column} className="px-3 py-2 align-middle">{cell}</td>)}
              </tr>
            ))
          ) : (
            <tr><td colSpan={head.length} className="px-3 py-6 text-center text-slate-400">{empty}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const Pill = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <span className={`rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${ok ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{children}</span>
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

export function WlcGui({ lab, deviceId, onChange }: { lab: Lab; deviceId: string; onChange: () => void }) {
  const dev: Device = lab.device(deviceId);
  const cfg = dev.ios!.cfg;
  const wireless = cfg.wireless ?? defaultWireless();
  const state: WlcState = dev.wireless?.kind === "wlc" ? dev.wireless : { kind: "wlc", aps: [], clients: [] };
  const mgmt = wlcManagement(lab, dev);

  const [user, setUserState] = useState<string | null>(() => loggedIn(lab, deviceId));
  const setUser = (name: string | null) => {
    remember(lab, deviceId, name);
    setUserState(name);
  };
  const [login, setLogin] = useState({ name: "", password: "", error: "" });
  const [page, setPage] = useState<Page>("dashboard");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<null | { kind: "wlan" | "policy" | "tag"; name?: string }>(null);

  // Opening a page counts like running its show command (for the labs' "look first" tasks).
  useEffect(() => {
    if (user) lab.noteGuiPage(deviceId, page);
  }, [lab, deviceId, user, page]);

  const apply = (lines: string[], done: string) => {
    const errors = lab.applyConfig(deviceId, lines);
    setMessage(errors.length ? { ok: false, text: errors.join(" ") } : { ok: true, text: done });
    onChange();
    return !errors.length;
  };

  /* ---------- login ---------- */
  if (!user) {
    const tryLogin = () => {
      const account = cfg.users.find((item) => item.name === login.name);
      const ok = account && (account.secret ?? account.password) === login.password;
      if (!ok) return setLogin({ ...login, error: "Login failed: wrong username or password." });
      if (account.privilege !== 15) return setLogin({ ...login, error: "Login failed: the web GUI needs a local user with privilege 15." });
      setUser(account.name);
      setLogin({ name: "", password: "", error: "" });
    };
    return (
      <div className="flex h-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-sky-900 p-6">
        <div className="w-full max-w-xs rounded-xl bg-white p-6 shadow-2xl">
          <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-sky-700">Cisco Catalyst 9800-L</p>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">Wireless Controller</h3>
          <p className="mt-1 text-[0.6875rem] text-slate-500">{mgmt ? `https://${mgmt.ip}` : "No management address yet: set one up from the CLI first."}</p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              tryLogin();
            }}
          >
            <Field label="Username">
              <input className={input} value={login.name} onChange={(event) => setLogin({ ...login, name: event.target.value, error: "" })} disabled={!mgmt} autoComplete="off" />
            </Field>
            <Field label="Password">
              <input className={input} type="password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value, error: "" })} disabled={!mgmt} />
            </Field>
            {login.error && <p className="text-[0.6875rem] text-red-600">{login.error}</p>}
            <button type="submit" className={`${button} w-full py-2`} disabled={!mgmt}>
              Log in
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* ---------- pages ---------- */
  const svis = cfg.ifaces.filter((ifc) => ifc.kind === "svi");
  let body: ReactNode = null;

  if (page === "dashboard") {
    const tiles = [
      { label: "Access points", value: state.aps.length },
      { label: "Clients", value: state.clients.length },
      { label: "WLANs", value: wireless.wlans.length },
      { label: "WLANs up", value: wireless.wlans.filter((wlan) => !wlan.shutdown).length },
    ];
    body = (
      <>
        <h2 className="text-sm font-semibold text-slate-900">Dashboard</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-2xl font-semibold text-sky-700">{tile.value}</p>
              <p className="text-[0.6875rem] text-slate-500">{tile.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[0.6875rem] text-slate-500">
          Management interface: <span className="font-semibold text-slate-700">{wireless.mgmt ?? "not set"}</span>
          {mgmt ? ` (${mgmt.ip})` : ""}
        </p>
      </>
    );
  }

  if (page === "aps") {
    body = (
      <>
        <h2 className="text-sm font-semibold text-slate-900">Access points</h2>
        <div className="mt-3">
          <Table
            head={["AP name", "IP address", "Ethernet MAC", "Policy tag", "Status"]}
            rows={state.aps.map((ap) => [ap.name, ap.ip, <code key="m">{ap.mac}</code>, ap.tag, <Pill key="s" ok>Registered</Pill>])}
            empty="No APs have joined this controller."
          />
        </div>
      </>
    );
  }

  if (page === "clients") {
    body = (
      <>
        <h2 className="text-sm font-semibold text-slate-900">Clients</h2>
        <div className="mt-3">
          <Table
            head={["Client MAC", "AP", "SSID", "IP address", "VLAN", "State"]}
            rows={state.clients.map((client) => [<code key="m">{client.mac}</code>, client.ap, client.ssid, lab.device(client.id).pc?.ip || "—", client.vlan, <Pill key="s" ok>Run</Pill>])}
            empty="No clients are associated."
          />
        </div>
      </>
    );
  }

  if (page === "wlans") {
    body = editing?.kind === "wlan" ? (
      <WlanForm
        wlan={wireless.wlans.find((item) => item.profile === editing.name)}
        usedIds={wireless.wlans.filter((item) => item.profile !== editing.name).map((item) => item.id)}
        onCancel={() => setEditing(null)}
        onSave={(form) => {
          const existing = wireless.wlans.find((item) => item.profile === editing.name);
          const lines = existing
            ? [`wlan ${existing.profile}`, "shutdown", "exit", `wlan ${existing.profile} ${existing.id} ${form.ssid}`]
            : [`wlan ${form.profile} ${form.id} ${form.ssid}`, "shutdown"];
          lines.push(...securityLines(form.mode, form.key), form.broadcast ? "broadcast-ssid" : "no broadcast-ssid", form.enabled ? "no shutdown" : "shutdown", "exit");
          if (apply(lines, `WLAN ${form.profile} saved.`)) setEditing(null);
        }}
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">WLANs</h2>
          <button type="button" className={button} onClick={() => setEditing({ kind: "wlan" })}>
            + Add
          </button>
        </div>
        <div className="mt-3">
          <Table
            head={["Status", "Profile name", "ID", "SSID", "Security", ""]}
            rows={wireless.wlans.map((wlan) => [
              <Pill key="s" ok={!wlan.shutdown}>{wlan.shutdown ? "Disabled" : "Enabled"}</Pill>,
              wlan.profile,
              wlan.id,
              wlan.ssid,
              securityLabel(wlan),
              <span key="a" className="flex gap-2">
                <button type="button" className={ghost} onClick={() => setEditing({ kind: "wlan", name: wlan.profile })}>
                  Edit
                </button>
                <button type="button" className={ghost} onClick={() => apply([`no wlan ${wlan.profile}`], `WLAN ${wlan.profile} deleted.`)}>
                  Delete
                </button>
              </span>,
            ])}
            empty="No WLANs yet."
          />
        </div>
      </>
    );
  }

  if (page === "policy") {
    const editingPolicy = editing?.kind === "policy" ? wireless.policies.find((item) => item.name === editing.name) : undefined;
    body = editing?.kind === "policy" ? (
      <PolicyForm
        name={editingPolicy?.name}
        vlan={editingPolicy?.vlan === "default" ? "1" : editingPolicy?.vlan ?? ""}
        description={editingPolicy?.description ?? ""}
        enabled={editingPolicy ? !editingPolicy.shutdown : true}
        onCancel={() => setEditing(null)}
        onSave={(form) => {
          const lines = [`wireless profile policy ${form.name}`, form.description ? `description ${form.description}` : "no description", form.vlan ? `vlan ${form.vlan}` : "no vlan", form.enabled ? "no shutdown" : "shutdown", "exit"];
          if (apply(lines, `Policy profile ${form.name} saved.`)) setEditing(null);
        }}
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Policy profiles</h2>
          <button type="button" className={button} onClick={() => setEditing({ kind: "policy" })}>
            + Add
          </button>
        </div>
        <p className="mt-1 text-[0.6875rem] text-slate-500">A policy profile decides what happens to clients after they join: mainly which VLAN they are put in.</p>
        <div className="mt-3">
          <Table
            head={["Status", "Policy profile", "VLAN", "Description", ""]}
            rows={wireless.policies.map((policy) => [
              <Pill key="s" ok={!policy.shutdown}>{policy.shutdown ? "Disabled" : "Enabled"}</Pill>,
              policy.name,
              policy.vlan === "default" ? "1 (default)" : policy.vlan,
              policy.description ?? "",
              <span key="a" className="flex gap-2">
                <button type="button" className={ghost} onClick={() => setEditing({ kind: "policy", name: policy.name })}>
                  Edit
                </button>
                {policy.name !== DEFAULT_POLICY && (
                  <button type="button" className={ghost} onClick={() => apply([`no wireless profile policy ${policy.name}`], `Policy profile ${policy.name} deleted.`)}>
                    Delete
                  </button>
                )}
              </span>,
            ])}
            empty="No policy profiles."
          />
        </div>
      </>
    );
  }

  if (page === "tags") {
    body = editing?.kind === "tag" ? (
      <TagForm
        name={editing.name}
        maps={wireless.tags.find((item) => item.name === editing.name)?.maps ?? []}
        wlans={wireless.wlans.map((wlan) => wlan.profile)}
        policies={wireless.policies.map((policy) => policy.name)}
        onCancel={() => setEditing(null)}
        onSave={(name, maps, removed) => {
          const lines = [`wireless tag policy ${name}`, ...removed.map((map) => `no wlan ${map.wlan} policy ${map.policy}`), ...maps.map((map) => `wlan ${map.wlan} policy ${map.policy}`), "exit"];
          if (apply(lines, `Policy tag ${name} saved.`)) setEditing(null);
        }}
      />
    ) : (
      <>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Policy tags</h2>
          <button type="button" className={button} onClick={() => setEditing({ kind: "tag" })}>
            + Add
          </button>
        </div>
        <p className="mt-1 text-[0.6875rem] text-slate-500">A policy tag maps each WLAN to a policy profile. An AP broadcasts the WLANs in its policy tag.</p>
        <div className="mt-3">
          <Table
            head={["Policy tag", "WLAN → policy profile", ""]}
            rows={wireless.tags.map((tag) => [
              tag.name,
              tag.name === DEFAULT_TAG && !tag.maps.length ? <span key="d" className="text-slate-400">WLAN IDs 1–16 → {DEFAULT_POLICY}</span> : tag.maps.map((map) => `${map.wlan} → ${map.policy}`).join(", ") || "—",
              tag.name === DEFAULT_TAG ? (
                ""
              ) : (
                <span key="a" className="flex gap-2">
                  <button type="button" className={ghost} onClick={() => setEditing({ kind: "tag", name: tag.name })}>
                    Edit
                  </button>
                  <button type="button" className={ghost} onClick={() => apply([`no wireless tag policy ${tag.name}`], `Policy tag ${tag.name} deleted.`)}>
                    Delete
                  </button>
                </span>
              ),
            ])}
            empty="No policy tags."
          />
        </div>
      </>
    );
  }

  if (page === "aptags") {
    body = (
      <>
        <h2 className="text-sm font-semibold text-slate-900">AP tagging</h2>
        <p className="mt-1 text-[0.6875rem] text-slate-500">Choose the policy tag each joined AP uses. APs without one use {DEFAULT_TAG}.</p>
        <div className="mt-3">
          <Table
            head={["AP name", "Ethernet MAC", "Policy tag"]}
            rows={state.aps.map((ap) => [
              ap.name,
              <code key="m">{ap.mac}</code>,
              <select
                key="t"
                className={input}
                value={wireless.apTags[ap.mac] ?? DEFAULT_TAG}
                onChange={(event) => {
                  const value = event.target.value;
                  apply(value === DEFAULT_TAG ? [`ap ${ap.mac}`, "no policy-tag", "exit"] : [`ap ${ap.mac}`, `policy-tag ${value}`, "exit"], `${ap.name} now uses ${value}.`);
                }}
              >
                {wireless.tags.map((tag) => (
                  <option key={tag.name} value={tag.name}>
                    {tag.name}
                  </option>
                ))}
              </select>,
            ])}
            empty="No APs have joined, so there is nothing to tag yet."
          />
        </div>
      </>
    );
  }

  if (page === "mgmt") {
    body = (
      <>
        <h2 className="text-sm font-semibold text-slate-900">Wireless management interface</h2>
        <p className="mt-1 text-[0.6875rem] text-slate-500">The interface APs build their CAPWAP tunnels to (and this GUI answers on).</p>
        <div className="mt-3 max-w-xs">
          <Field label="Interface">
            <select className={input} value={wireless.mgmt ?? ""} onChange={(event) => event.target.value && apply([`wireless management interface ${event.target.value}`], `Management interface set to ${event.target.value}.`)}>
              <option value="">Select an SVI…</option>
              {svis.map((ifc) => (
                <option key={ifc.name} value={ifc.name}>
                  {ifc.name} {ifc.ip ? `(${ifc.ip})` : "(no address)"}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 bg-slate-100 text-slate-800">
      <nav className="hidden w-44 shrink-0 flex-col bg-slate-900 py-3 text-xs sm:flex">
        <p className="px-4 pb-3 text-[0.625rem] font-semibold uppercase tracking-widest text-sky-300">Catalyst 9800</p>
        {NAV.map((group) => (
          <div key={group.group} className="mb-2">
            <p className="px-4 py-1 text-[0.5625rem] uppercase tracking-widest text-slate-500">{group.group}</p>
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  setEditing(null);
                  setMessage(null);
                }}
                className={`block w-full px-4 py-1.5 text-left transition ${page === item.id ? "bg-sky-600/20 text-white" : "text-slate-300 hover:text-white"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
          <select
            className="rounded-md border border-slate-300 px-2 py-1 text-xs sm:hidden"
            value={page}
            onChange={(event) => {
              setPage(event.target.value as Page);
              setEditing(null);
            }}
          >
            {NAV.flatMap((group) => group.items).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <span className="hidden text-[0.6875rem] text-slate-500 sm:inline">{mgmt ? `https://${mgmt.ip}` : "no management address"}</span>
          <span className="flex items-center gap-2 text-[0.6875rem] text-slate-500">
            <button
              type="button"
              className={ghost}
              title="Save the running configuration to startup (like copy running-config startup-config)"
              onClick={() => {
                lab.saveConfig(deviceId);
                setMessage({ ok: true, text: "Configuration saved." });
                onChange();
              }}
            >
              Save configuration
            </button>
            {user}
            <button type="button" className={ghost} onClick={() => setUser(null)}>
              Log out
            </button>
          </span>
        </div>
        {message && <p className={`border-b px-4 py-2 text-[0.6875rem] ${message.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>{message.text}</p>}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{body}</div>
      </div>
    </div>
  );
}

/* ---------- forms ---------- */

type WlanFormValue = { profile: string; id: number; ssid: string; mode: Mode; key: string; broadcast: boolean; enabled: boolean };

function WlanForm({ wlan, usedIds, onSave, onCancel }: { wlan?: WlanConfig; usedIds: number[]; onSave: (form: WlanFormValue) => void; onCancel: () => void }) {
  const [form, setForm] = useState<WlanFormValue>({
    profile: wlan?.profile ?? "",
    id: wlan?.id ?? [1, 2, 3, 4, 5, 6, 7, 8].find((id) => !usedIds.includes(id)) ?? 1,
    ssid: wlan?.ssid ?? "",
    mode: wlan ? modeOf(wlan) : "wpa2-psk",
    key: "",
    broadcast: wlan?.broadcast ?? true,
    enabled: wlan ? !wlan.shutdown : true,
  });
  const needsKey = form.mode === "wpa2-psk" || form.mode === "wpa3-sae" || form.mode === "wpa2-wpa3";
  const keyOk = !needsKey || (form.key.length >= 8 && form.key.length <= 63) || (!!wlan?.psk && !form.key);
  const valid = /^\S+$/.test(form.profile) && /^\S+$/.test(form.ssid) && keyOk && !usedIds.includes(form.id);
  return (
    <form
      className="max-w-lg space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave({ ...form, key: form.key || wlan?.psk || "" });
      }}
    >
      <h2 className="text-sm font-semibold text-slate-900">{wlan ? `Edit WLAN ${wlan.profile}` : "Add WLAN"}</h2>
      <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-slate-400">General</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Profile name">
          <input className={input} value={form.profile} disabled={!!wlan} onChange={(event) => setForm({ ...form, profile: event.target.value.trim() })} />
        </Field>
        <Field label="SSID">
          <input className={input} value={form.ssid} onChange={(event) => setForm({ ...form, ssid: event.target.value.trim() })} />
        </Field>
        <Field label="WLAN ID">
          <input className={input} type="number" min={1} max={4096} value={form.id} disabled={!!wlan} onChange={(event) => setForm({ ...form, id: Number(event.target.value) })} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-slate-700">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} /> Status: enabled
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.broadcast} onChange={(event) => setForm({ ...form, broadcast: event.target.checked })} /> Broadcast SSID
        </label>
      </div>
      <p className="pt-2 text-[0.625rem] font-semibold uppercase tracking-widest text-slate-400">Security · Layer 2</p>
      <Field label="Security mode">
        <select className={input} value={form.mode} onChange={(event) => setForm({ ...form, mode: event.target.value as Mode })}>
          {(Object.keys(MODE_LABEL) as Mode[]).map((mode) => (
            <option key={mode} value={mode}>
              {MODE_LABEL[mode]}
            </option>
          ))}
        </select>
      </Field>
      {needsKey && (
        <Field label="Pre-shared key" hint={wlan?.psk ? "Leave empty to keep the current key. 8 to 63 characters." : "8 to 63 characters."}>
          <input className={input} type="password" value={form.key} onChange={(event) => setForm({ ...form, key: event.target.value })} autoComplete="new-password" />
        </Field>
      )}
      {usedIds.includes(form.id) && <p className="text-[0.6875rem] text-red-600">WLAN ID {form.id} is already in use.</p>}
      <div className="flex gap-2 pt-2">
        <button type="submit" className={button} disabled={!valid}>
          Apply to device
        </button>
        <button type="button" className={ghost} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function PolicyForm(props: { name?: string; vlan: string; description: string; enabled: boolean; onSave: (form: { name: string; vlan: string; description: string; enabled: boolean }) => void; onCancel: () => void }) {
  const [form, setForm] = useState({ name: props.name ?? "", vlan: props.vlan, description: props.description, enabled: props.enabled });
  const valid = /^\S+$/.test(form.name) && /^\S*$/.test(form.vlan);
  return (
    <form
      className="max-w-md space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) props.onSave(form);
      }}
    >
      <h2 className="text-sm font-semibold text-slate-900">{props.name ? `Edit policy profile ${props.name}` : "Add policy profile"}</h2>
      <Field label="Name">
        <input className={input} value={form.name} disabled={!!props.name} onChange={(event) => setForm({ ...form, name: event.target.value.trim() })} />
      </Field>
      <Field label="Description">
        <input className={input} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
      </Field>
      <Field label="VLAN (ID or name)" hint="Clients of WLANs using this profile are put in this VLAN.">
        <input className={input} value={form.vlan} onChange={(event) => setForm({ ...form, vlan: event.target.value.trim() })} />
      </Field>
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} /> Status: enabled
      </label>
      <div className="flex gap-2 pt-2">
        <button type="submit" className={button} disabled={!valid}>
          Apply to device
        </button>
        <button type="button" className={ghost} onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function TagForm(props: {
  name?: string;
  maps: { wlan: string; policy: string }[];
  wlans: string[];
  policies: string[];
  onSave: (name: string, maps: { wlan: string; policy: string }[], removed: { wlan: string; policy: string }[]) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(props.name ?? "");
  const [maps, setMaps] = useState(props.maps);
  const [pick, setPick] = useState({ wlan: props.wlans[0] ?? "", policy: props.policies[0] ?? "" });
  const removed = props.maps.filter((old) => !maps.some((map) => map.wlan === old.wlan && map.policy === old.policy));
  return (
    <form
      className="max-w-lg space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (/^\S+$/.test(name)) props.onSave(name, maps, removed);
      }}
    >
      <h2 className="text-sm font-semibold text-slate-900">{props.name ? `Edit policy tag ${props.name}` : "Add policy tag"}</h2>
      <Field label="Name">
        <input className={input} value={name} disabled={!!props.name} onChange={(event) => setName(event.target.value.trim())} />
      </Field>
      <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-slate-400">WLAN – policy maps</p>
      <ul className="space-y-1 text-xs">
        {maps.map((map) => (
          <li key={map.wlan} className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-1.5">
            <span>
              {map.wlan} → {map.policy}
            </span>
            <button type="button" className="text-[0.6875rem] text-red-600" onClick={() => setMaps(maps.filter((item) => item !== map))}>
              Remove
            </button>
          </li>
        ))}
        {!maps.length && <li className="text-[0.6875rem] text-slate-400">No maps yet.</li>}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="WLAN profile">
          <select className={input} value={pick.wlan} onChange={(event) => setPick({ ...pick, wlan: event.target.value })}>
            {props.wlans.map((wlan) => (
              <option key={wlan}>{wlan}</option>
            ))}
          </select>
        </Field>
        <Field label="Policy profile">
          <select className={input} value={pick.policy} onChange={(event) => setPick({ ...pick, policy: event.target.value })}>
            {props.policies.map((policy) => (
              <option key={policy}>{policy}</option>
            ))}
          </select>
        </Field>
        <button type="button" className={ghost} disabled={!pick.wlan || !pick.policy} onClick={() => setMaps([...maps.filter((map) => map.wlan !== pick.wlan), pick])}>
          + Map
        </button>
      </div>
      <div className="flex gap-2 pt-2">
        <button type="submit" className={button} disabled={!/^\S+$/.test(name)}>
          Apply to device
        </button>
        <button type="button" className={ghost} onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
