"use client";

import { useEffect, useRef, useState } from "react";
import type { Lab } from "@/lib/netsim/lab";

/**
 * A runnable Python example in a lesson: an editor, Run and Reset, and the output. With a lab
 * ("#! lab: auto-branch"), the script can reach that network's simulated devices through the
 * netmiko and requests modules. Python itself loads the first time Run is pressed.
 */

const MONO = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

/** One simulated network per lab id per page, shared by every example that uses it. */
const labs = new Map<string, Lab>();

async function labFor(id: string, fresh = false): Promise<Lab | null> {
  if (!fresh && labs.has(id)) return labs.get(id)!;
  const [{ Lab }, { findAutomationLab }, { LABS }] = await Promise.all([import("@/lib/netsim/lab"), import("@/lib/netsim/automation-labs"), import("@/lib/netsim/labs")]);
  const spec = findAutomationLab(id) ?? LABS.find((lab) => lab.id === id);
  if (!spec) return null;
  const lab = new Lab(spec);
  labs.set(id, lab);
  return lab;
}

type Status = "idle" | "starting" | "running" | "done" | "error";

export function PythonBlock({ title, code: initial, lab: labId, expect }: { title: string; code: string; lab: string | null; expect: string[] }) {
  const [code, setCode] = useState(initial);
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [passed, setPassed] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<{ name: string; addresses: string[] }[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);

  // The device list comes from the network itself, so it always matches what scripts can reach.
  useEffect(() => {
    if (!labId) return;
    let live = true;
    void Promise.all([labFor(labId), import("@/lib/python/bridge")]).then(([lab, bridge]) => {
      if (live && lab) setDevices(bridge.deviceList(lab));
    });
    return () => {
      live = false;
    };
  }, [labId]);

  // The editor grows with the code.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [code]);

  async function run() {
    if (status === "starting" || status === "running") return;
    setOutput("");
    setPassed(null);
    setStatus("starting");
    try {
      const [{ runPython, loadPython }, lab] = await Promise.all([import("@/lib/python/runtime"), labId ? labFor(labId) : Promise.resolve(null)]);
      await loadPython();
      setStatus("running");
      // Let the "Running" state paint before Python takes the thread.
      await new Promise((resolve) => setTimeout(resolve, 30));
      let text = "";
      const result = await runPython(code, lab, (chunk) => {
        text += chunk;
      });
      setOutput(text);
      setStatus(result.ok ? "done" : "error");
      if (expect.length) {
        const lower = text.toLowerCase();
        setPassed(result.ok && expect.every((item) => lower.includes(item.toLowerCase())));
      }
    } catch (error) {
      setOutput(error instanceof Error ? error.message : String(error));
      setStatus("error");
    }
  }

  async function reset() {
    setCode(initial);
    setOutput("");
    setPassed(null);
    setStatus("idle");
    if (labId) await labFor(labId, true);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void run();
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      // Tab indents with four spaces, as Python expects, instead of leaving the editor.
      event.preventDefault();
      const el = event.currentTarget;
      const { selectionStart: start, selectionEnd: end } = el;
      const next = code.slice(0, start) + "    " + code.slice(end);
      setCode(next);
      requestAnimationFrame(() => el.setSelectionRange(start + 4, start + 4));
    }
  }

  const busy = status === "starting" || status === "running";
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-[#0b1110] text-emerald-50" aria-label={`Python: ${title}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <p className="min-w-0 text-sm font-semibold">
          <span className="mr-2 inline-block rounded-md bg-sky-400/15 px-1.5 py-0.5 text-[0.625rem] font-bold tracking-widest text-sky-300">PYTHON</span>
          {title}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void reset()} disabled={busy} className="rounded-lg px-2.5 py-1 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-40">
            Reset
          </button>
          <button
            type="button"
            onClick={() => void run()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M6 4l14 8-14 8z" />
            </svg>
            {status === "starting" ? "Starting Python…" : status === "running" ? "Running…" : "Run"}
          </button>
        </div>
      </header>

      {devices.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-white/10 px-4 py-2 text-[0.6875rem] text-white/50" style={MONO}>
          <span className="text-white/35">Network:</span>
          {devices.map((device) => (
            <span key={device.name}>
              <span className="text-emerald-300">{device.name}</span> {device.addresses[0]}
            </span>
          ))}
          <span className="text-white/35">login netadmin / Passpath123!</span>
        </div>
      )}

      <textarea
        ref={area}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        onKeyDown={onKeyDown}
        spellCheck={false}
        wrap="off"
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="Python code"
        style={MONO}
        className="block w-full resize-none overflow-x-auto overflow-y-hidden whitespace-pre bg-transparent px-4 py-3 text-[0.8125rem] leading-6 text-emerald-50 outline-none sm:text-[0.875rem]"
        rows={Math.max(3, code.split("\n").length)}
      />

      {(output || busy || status === "done") && (
        <div className="border-t border-white/10 bg-black/30">
          <div className="flex items-center justify-between px-4 pt-2 text-[0.625rem] font-semibold tracking-widest text-white/35">
            <span>OUTPUT</span>
            {status === "starting" && <span className="font-normal normal-case tracking-normal">The first run downloads Python (about 10 MB), then it&apos;s instant.</span>}
          </div>
          <pre style={MONO} className={`max-h-[28rem] overflow-auto whitespace-pre-wrap break-words px-4 pb-3 pt-1 text-[0.8125rem] leading-6 ${status === "error" ? "text-red-300" : "text-white/85"}`}>
            {output || (busy ? "" : "(no output)")}
          </pre>
        </div>
      )}

      {passed !== null && (
        <p className={`border-t px-4 py-2 text-sm font-medium ${passed ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300" : "border-amber-400/30 bg-amber-500/10 text-amber-200"}`}>
          {passed ? "✓ That's the output this exercise was looking for." : `Not quite yet: the output should include ${expect.map((item) => `"${item}"`).join(" and ")}.`}
        </p>
      )}

      <p className="border-t border-white/10 px-4 py-1.5 text-[0.6875rem] text-white/30">Edit the code and press Run, or Ctrl+Enter. Tab indents.</p>
    </section>
  );
}
