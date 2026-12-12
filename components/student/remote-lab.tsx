"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Remote labs: start a lab on the server, then reach its devices from your own computer over
 * SSH (PuTTY, Terminal, Netmiko, Ansible), RESTCONF, or a WireGuard VPN.
 */

type Device = { device: string; name: string; address: string; sshPort: number; httpsPort: number; vpnAddress: string | null };
type Running = {
  running: true;
  labId: string;
  title: string;
  host: string;
  username: string;
  password: string;
  startedAt: number;
  expiresAt: number;
  idleMinutes: number;
  vpn: boolean;
  devices: Device[];
  tasks: { title: string; done: boolean }[];
};
type State = { running: false } | Running;
type Option = { id: string; title: string; summary: string; kind: "automation" | "lab" };

const MONO = { fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' };

function Copy({ text, label = "Copy", dark = false }: { text: string; label?: string; dark?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className={`shrink-0 rounded-md border px-2 py-0.5 text-[0.6875rem] font-medium transition hover:border-emerald-500 ${dark ? "border-white/20 text-emerald-100/80 hover:text-white" : "border-border text-muted hover:text-foreground"}`}
    >
      {done ? "Copied" : label}
    </button>
  );
}

function Code({ text, label = "Code" }: { text: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-xl bg-[#0b1110]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-1.5">
        <span className="text-[0.6875rem] font-medium text-emerald-100/60">{label}</span>
        <Copy text={text} dark />
      </div>
      <pre style={MONO} className="overflow-x-auto px-4 py-3 text-[0.8125rem] leading-6 text-emerald-50">
        {text}
      </pre>
    </div>
  );
}

function timeLeft(until: number) {
  const minutes = Math.max(0, Math.round((until - Date.now()) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

export function RemoteLab({ options }: { options: Option[] }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState(options[0]?.id ?? "");
  const [tab, setTab] = useState<"ssh" | "python" | "restconf" | "vpn">("ssh");

  const load = useCallback(async () => {
    const response = await fetch("/api/student/remote-lab", { cache: "no-store" }).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (!response || !response.ok) {
      setError(data?.error ?? "Remote labs aren't available right now.");
      setState({ running: false });
      return;
    }
    setError("");
    setState(data);
  }, []);

  useEffect(() => {
    // The status loads after mount and then every 15 seconds, so finished tasks tick off.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [load]);

  async function start() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/student/remote-lab", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ labId: choice }) }).catch(() => null);
    const data = await response?.json().catch(() => null);
    setBusy(false);
    if (!response?.ok) return setError(data?.error ?? "The lab couldn't start. Please try again.");
    setState(data);
  }

  async function stop() {
    setBusy(true);
    await fetch("/api/student/remote-lab", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    setState({ running: false });
  }

  if (!state) return <div className="spot h-40 animate-pulse" />;

  const featured = options.filter((option) => option.kind === "automation");
  const courseLabs = options.filter((option) => option.kind === "lab");
  const selectedCourseLab = courseLabs.find((option) => option.id === choice);

  if (!state.running) {
    return (
      <div className="space-y-6">
        {error && <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
        <section className="spot p-5 sm:p-6">
          <h2 className="text-xl">Choose a network</h2>
          <p className="mt-1 text-sm text-muted">It runs on PassPath&apos;s server for up to a few hours. You get your own copy and your own password.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {featured.map((option) => (
              <label key={option.id} className={`cursor-pointer rounded-xl border p-4 transition ${choice === option.id ? "border-emerald-500 bg-emerald-500/5" : "border-border hover:border-emerald-500/50"}`}>
                <input type="radio" name="lab" value={option.id} checked={choice === option.id} onChange={() => setChoice(option.id)} className="sr-only" />
                <span className="flex items-center gap-2">
                  <span className="font-semibold">{option.title}</span>
                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[0.625rem] font-bold tracking-wider text-sky-700 dark:text-sky-300">AUTOMATION</span>
                </span>
                <span className="mt-1 block text-sm leading-6 text-muted">{option.summary}</span>
              </label>
            ))}
          </div>
          {courseLabs.length > 0 && (
            <label className="mt-4 block">
              <span className="text-sm font-medium">{featured.length ? "Or one of your course labs" : "Pick one of your course labs"}</span>
              <select
                value={courseLabs.some((option) => option.id === choice) ? choice : ""}
                onChange={(event) => setChoice(event.target.value || featured[0]?.id || "")}
                className="mt-1.5 block w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"
              >
                {featured.length > 0 && <option value="">Choose a lab…</option>}
                {courseLabs.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}
                  </option>
                ))}
              </select>
              {selectedCourseLab && <span className="mt-1.5 block text-sm leading-6 text-muted">{selectedCourseLab.summary}</span>}
            </label>
          )}
          <button type="button" onClick={() => void start()} disabled={busy || !choice} className="mt-5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60">
            {busy ? "Starting…" : "Start remote lab"}
          </button>
        </section>
      </div>
    );
  }

  const first = state.devices[0];
  const host = state.host;
  const done = state.tasks.filter((task) => task.done).length;
  return (
    <div className="space-y-6">
      {error && <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
      <section className="spot flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-widest text-emerald-600 dark:text-emerald-400">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            RUNNING
          </p>
          <h2 className="mt-1 text-xl">{state.title}</h2>
          <p className="mt-1 text-sm text-muted">
            Ends in {timeLeft(state.expiresAt)}, or after {state.idleMinutes} minutes without activity.
          </p>
        </div>
        <button type="button" onClick={() => void stop()} disabled={busy} className="rounded-xl border border-border px-4 py-2 text-sm font-medium transition hover:border-red-400 hover:text-red-600 disabled:opacity-60">
          Stop lab
        </button>
      </section>

      <section className="spot p-5 sm:p-6">
        <h3 className="font-semibold">Your login</h3>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ["Server", host],
            ["Username", state.username],
            ["Password", state.password],
          ].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
              <div className="min-w-0">
                <dt className="text-[0.6875rem] text-muted">{label}</dt>
                <dd style={MONO} className="truncate text-sm">{value}</dd>
              </div>
              <Copy text={value} />
            </div>
          ))}
        </dl>

        <ul className="mt-5 divide-y divide-border/60 rounded-xl border border-border sm:hidden">
          {state.devices.map((device) => (
            <li key={device.device} className="px-3 py-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">{device.name}</span>
                <span style={MONO} className="text-xs text-muted">{device.address}</span>
              </div>
              <div style={MONO} className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
                <span>SSH {device.sshPort}</span>
                <span>HTTPS {device.httpsPort}</span>
                {device.vpnAddress && <span>VPN {device.vpnAddress}</span>}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-5 hidden overflow-x-auto rounded-xl border border-border sm:block">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-foreground/[0.04] text-xs text-foreground/70">
              <tr>
                <th className="px-3 py-2">Device</th>
                <th className="px-3 py-2">Address in the lab</th>
                <th className="px-3 py-2">SSH port</th>
                <th className="px-3 py-2">RESTCONF (HTTPS) port</th>
                {state.vpn && <th className="px-3 py-2">Over the VPN</th>}
              </tr>
            </thead>
            <tbody style={MONO}>
              {state.devices.map((device) => (
                <tr key={device.device} className="border-t border-border/60">
                  <td className="px-3 py-2 font-semibold">{device.name}</td>
                  <td className="px-3 py-2">{device.address || "-"}</td>
                  <td className="px-3 py-2">{device.sshPort}</td>
                  <td className="px-3 py-2">{device.httpsPort}</td>
                  {state.vpn && <td className="px-3 py-2">{device.vpnAddress}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="spot p-5 sm:p-6">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["ssh", "Terminal / PuTTY"],
              ["python", "Python (Netmiko)"],
              ["restconf", "RESTCONF"],
              ...(state.vpn ? [["vpn", "VPN"]] : []),
            ] as [typeof tab, string][]
          ).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${tab === id ? "bg-emerald-600 text-white" : "text-muted hover:bg-foreground/5 hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-3 text-sm leading-6">
          {tab === "ssh" && (
            <>
              <p>Open a terminal (Windows: PowerShell or Terminal; Mac and Linux: Terminal) and connect to {first.name}. Type the password above when asked.</p>
              <Code label="Terminal" text={`ssh -p ${first.sshPort} ${state.username}@${host}`} />
              <p className="text-muted">
                In PuTTY: Host Name <b style={MONO}>{host}</b>, Port <b style={MONO}>{first.sshPort}</b>, connection type SSH. Each device has its own port (see the table).
              </p>
            </>
          )}
          {tab === "python" && (
            <>
              <p>Install Netmiko on your computer once:</p>
              <Code label="Terminal" text="pip install netmiko" />
              <p>Then run this script. It&apos;s the same code as the lessons, with the server, port and password changed:</p>
              <Code
                label="Python"
                text={`from netmiko import ConnectHandler\n\ndevice = {\n    "device_type": "cisco_ios",\n    "host": "${host}",\n    "port": ${first.sshPort},\n    "username": "${state.username}",\n    "password": "${state.password}",\n}\n\nwith ConnectHandler(**device) as conn:\n    print(conn.find_prompt())\n    print(conn.send_command("show ip interface brief"))`}
              />
              <p className="text-muted">Ansible works the same way: set ansible_host to {host} and ansible_port to the device&apos;s SSH port.</p>
            </>
          )}
          {tab === "restconf" && (
            <>
              <p>The devices answer RESTCONF on their HTTPS port. The certificate is self-signed, like a lab router&apos;s, so use -k with curl or verify=False in Python.</p>
              <Code label="Terminal" text={`curl -k -u ${state.username}:${state.password} -H "Accept: application/yang-data+json" https://${host}:${first.httpsPort}/restconf/data/ietf-interfaces:interfaces`} />
              <Code
                label="Python"
                text={`import requests\n\nr = requests.get("https://${host}:${first.httpsPort}/restconf/data/ietf-interfaces:interfaces",\n                 auth=("${state.username}", "${state.password}"),\n                 headers={"Accept": "application/yang-data+json"}, verify=False)\nprint(r.status_code, r.json())`}
              />
            </>
          )}
          {tab === "vpn" && state.vpn && (
            <>
              <p>With the VPN, each device gets its own address and the normal ports (SSH 22, HTTPS 443), just like a real network.</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  Install WireGuard from{" "}
                  <a href="https://www.wireguard.com/install/" target="_blank" rel="noreferrer" className="text-link">
                    wireguard.com/install
                  </a>
                  .
                </li>
                <li>
                  <a href="/api/student/remote-lab?vpn=1" className="text-link">
                    Download your VPN file
                  </a>{" "}
                  (passpath-lab.conf).
                </li>
                <li>In WireGuard, choose Import tunnel from file, pick the file, then Activate.</li>
              </ol>
              <Code label="Terminal (VPN connected)" text={`ssh ${state.username}@${first.vpnAddress}`} />
              <p className="text-muted">The VPN only carries traffic for your lab; the rest of your internet is unaffected. It stops working when the lab ends.</p>
            </>
          )}
        </div>
      </section>

      {state.tasks.length > 0 && (
        <section className="spot p-5 sm:p-6">
          <h3 className="font-semibold">
            Lab tasks <span className="text-sm font-normal text-muted">{done} of {state.tasks.length} done</span>
          </h3>
          <ul className="mt-3 space-y-1.5">
            {state.tasks.map((task) => (
              <li key={task.title} className="flex items-center gap-2 text-sm">
                <span className={`grid size-5 place-items-center rounded-full text-[0.625rem] ${task.done ? "bg-emerald-500 text-white" : "border-2 border-foreground/20"}`}>{task.done ? "✓" : ""}</span>
                <span className={task.done ? "text-muted line-through" : ""}>{task.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
