"use client";

import type { Lab } from "@/lib/netsim/lab";
import { DeviceError, connect, prompt, restconf, sendCommand, sendConfigSet } from "@/lib/python/bridge";
import { NETMIKO, REQUESTS, URLLIB3 } from "@/lib/python/shims";

/**
 * Python in the browser (Pyodide, served from /pyodide/<version>/ by scripts/copy-pyodide.mjs).
 * It's loaded the first time a student presses Run, never before, so pages stay light. Scripts
 * run on the page's own thread with a step limit, so an endless loop stops with an error
 * instead of freezing the tab.
 */

export const PYODIDE_VERSION = "314.0.8";
const BASE = `/pyodide/${PYODIDE_VERSION}/`;
const STEP_LIMIT = 3_000_000;

type Pyodide = {
  runPython: (code: string, options?: { globals?: unknown }) => unknown;
  globals: { get: (name: string) => unknown };
  toPy: (value: unknown) => unknown;
  registerJsModule: (name: string, module: object) => void;
  setStdout: (options: { batched: (text: string) => void }) => void;
  setStderr: (options: { batched: (text: string) => void }) => void;
  FS: { mkdirTree: (path: string) => void; writeFile: (path: string, data: string) => void };
};

declare global {
  interface Window {
    loadPyodide?: (options: { indexURL: string }) => Promise<Pyodide>;
  }
}

let loading: Promise<Pyodide> | null = null;
/** The lab the running script talks to; set for the length of one run. */
let currentLab: Lab | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.loadPyodide) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn't download Python. Check your connection and try again."));
    document.head.appendChild(script);
  });
}

/** The bridge Python's _passpath module calls. Errors come back as values, so Python raises its own exceptions. */
function bridgeModule() {
  const lab = () => {
    if (!currentLab) throw new Error("This example isn't connected to a network.");
    return currentLab;
  };
  const guard = <T,>(run: () => T) => {
    try {
      return run();
    } catch (error) {
      if (error instanceof DeviceError) return { error: error.kind, message: error.message };
      throw error;
    }
  };
  return {
    // Structured results go to Python as JSON text, which it reads with json.loads.
    connect: (host: string, username: string, password: string) => JSON.stringify(guard(() => ({ id: connect(lab(), host, username, password) }))),
    prompt: (id: string) => prompt(lab(), id),
    send_command: (id: string, command: string) => sendCommand(lab(), id, command),
    send_config_set: (id: string, commands: { toJs?: () => string[] } | string[]) =>
      sendConfigSet(lab(), id, Array.isArray(commands) ? commands : (commands.toJs?.() ?? [])),
    restconf: (method: string, url: string, body: string, auth: { toJs?: () => [string, string] } | null) =>
      JSON.stringify(
        guard(() => {
          const reply = restconf(lab(), method, url, body ? JSON.parse(body) : null, auth?.toJs ? auth.toJs() : null);
          return { status: reply.status, body: reply.body == null ? "" : JSON.stringify(reply.body) };
        })
      ),
  };
}

export function loadPython(): Promise<Pyodide> {
  loading ??= (async () => {
    await loadScript(`${BASE}pyodide.js`);
    const py = await window.loadPyodide!({ indexURL: BASE });
    py.registerJsModule("_passpath", bridgeModule());
    py.FS.mkdirTree("/home/pyodide/lib");
    py.FS.writeFile("/home/pyodide/lib/netmiko.py", NETMIKO);
    py.FS.writeFile("/home/pyodide/lib/requests.py", REQUESTS);
    py.FS.writeFile("/home/pyodide/lib/urllib3.py", URLLIB3);
    py.runPython(`
import sys
sys.path.insert(0, "/home/pyodide/lib")

class _StepLimit(Exception):
    pass

def _passpath_limit(limit):
    count = [0]
    def tracer(frame, event, arg):
        if event == "line":
            count[0] += 1
            if count[0] > limit:
                raise _StepLimit("The script was stopped: it ran for too long. Is there a loop that never ends?")
        return tracer
    return tracer
`);
    return py;
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

export type RunResult = { ok: boolean; output: string };

/** Runs a script against a lab (or none), streaming printed text to onOutput. */
export async function runPython(code: string, lab: Lab | null, onOutput: (text: string) => void): Promise<RunResult> {
  const py = await loadPython();
  let output = "";
  const write = (text: string) => {
    output += text + "\n";
    onOutput(text + "\n");
  };
  py.setStdout({ batched: write });
  py.setStderr({ batched: write });
  currentLab = lab;
  try {
    // A fresh namespace each run, so one example's variables don't leak into the next.
    py.runPython(
      `
import sys as _sys, traceback as _tb, types as _types
# A fresh __main__ module each run: one example's variables don't leak into the next, and tools
# that look for __main__ (unittest.main(), for one) find the student's code.
_main = _types.ModuleType("__main__")
_saved_main = _sys.modules.get("__main__")
_sys.modules["__main__"] = _main
_sys.settrace(_passpath_limit(${STEP_LIMIT}))
try:
    exec(compile(_code, "script.py", "exec"), _main.__dict__)
except BaseException as _e:
    _sys.settrace(None)
    _lines = _tb.format_exception(type(_e), _e, _e.__traceback__)
    # Keep only the student's own frames.
    _keep = [l for l in _lines if 'File "' not in l or 'File "script.py"' in l]
    print("".join(_keep).rstrip(), file=_sys.stderr)
    _failed = True
else:
    _failed = False
finally:
    _sys.settrace(None)
    if _saved_main is not None:
        _sys.modules["__main__"] = _saved_main
`,
      { globals: py.toPy({ _code: code, _passpath_limit: py.globals.get("_passpath_limit") }) }
    );
    const failed = /^Traceback \(most recent call last\)/m.test(output);
    return { ok: !failed, output };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    write(message);
    return { ok: false, output };
  } finally {
    currentLab = null;
  }
}
