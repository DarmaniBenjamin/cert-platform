"use client";

import { useRef, useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { runPython } from "@/lib/python/runtime";
import { MONO } from "../noc-parts";

export type CodeFile = { name: string; content: string };

/** A code editor with the NOC's Python scripts, a Run button and an output panel. */
export function CodeEditor({ shift, files, setFiles }: { shift: NocShift; files: CodeFile[]; setFiles: (files: CodeFile[]) => void }) {
  const [open, setOpen] = useState(files[0]?.name ?? "");
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const gutter = useRef<HTMLDivElement>(null);
  const file = files.find((item) => item.name === open) ?? files[0];
  const lines = (file?.content ?? "").split("\n").length;
  const python = file?.name.endsWith(".py");

  async function run() {
    if (!file || !python || running) return;
    setRunning(true);
    setOutput(`$ python ${file.name}\n`);
    try {
      shift.mark("python");
      const result = await runPython(file.content, shift.lab, (text) => setOutput((previous) => previous + text));
      setOutput((previous) => previous + (result.ok ? "\n[done]\n" : "\n[exited with an error]\n"));
    } catch (error) {
      setOutput((previous) => previous + `\nCouldn't start Python: ${error instanceof Error ? error.message : String(error)}\n`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex h-full bg-[#1e1e1e] text-white">
      <aside className="w-48 shrink-0 border-r border-white/10 bg-[#252526] max-sm:hidden">
        <p className="px-3 pb-1 pt-3 text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Explorer · noc-scripts</p>
        {files.map((item) => (
          <button
            key={item.name}
            type="button"
            onClick={() => setOpen(item.name)}
            className={`block w-full px-3 py-1 text-left text-xs ${item.name === file?.name ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5"}`}
          >
            {item.name.endsWith(".py") ? "🐍 " : "📄 "}
            {item.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            let n = 1;
            while (files.some((item) => item.name === `script${n}.py`)) n++;
            setFiles([...files, { name: `script${n}.py`, content: "from netmiko import ConnectHandler\n\n" }]);
            setOpen(`script${n}.py`);
          }}
          className="mt-2 block w-full px-3 py-1 text-left text-xs text-sky-300 hover:bg-white/5"
        >
          + New file
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2 bg-[#2d2d2d] px-3 py-1.5">
          <select value={file?.name} onChange={(event) => setOpen(event.target.value)} className="rounded bg-[#3c3c3c] px-2 py-1 text-xs sm:hidden">
            {files.map((item) => (
              <option key={item.name}>{item.name}</option>
            ))}
          </select>
          <span className="text-xs text-white/70 max-sm:hidden">{file?.name}</span>
          <button
            type="button"
            onClick={run}
            disabled={!python || running}
            className="ml-auto rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            {running ? "Running…" : "▶ Run"}
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <div ref={gutter} style={MONO} className="w-10 shrink-0 select-none overflow-hidden bg-[#1e1e1e] pt-2 text-right text-[0.75rem] leading-5 text-white/30">
            {Array.from({ length: lines }, (_, index) => (
              <div key={index} className="pr-2">
                {index + 1}
              </div>
            ))}
          </div>
          <textarea
            value={file?.content ?? ""}
            onChange={(event) => setFiles(files.map((item) => (item.name === file?.name ? { ...item, content: event.target.value } : item)))}
            onScroll={(event) => {
              if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
            }}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                run();
              }
              if (event.key === "Tab") {
                event.preventDefault();
                const target = event.currentTarget;
                const start = target.selectionStart;
                const next = `${target.value.slice(0, start)}    ${target.value.slice(target.selectionEnd)}`;
                setFiles(files.map((item) => (item.name === file?.name ? { ...item, content: next } : item)));
                requestAnimationFrame(() => target.setSelectionRange(start + 4, start + 4));
              }
            }}
            spellCheck={false}
            wrap="off"
            style={MONO}
            className="min-w-0 flex-1 resize-none bg-[#1e1e1e] p-2 text-[0.75rem] leading-5 text-[#d4d4d4] outline-none"
          />
        </div>
        <div className="h-[38%] shrink-0 border-t border-white/10 bg-[#181818]">
          <p className="border-b border-white/10 px-3 py-1 text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Terminal · output</p>
          <pre style={MONO} className="h-[calc(100%-1.6rem)] overflow-auto whitespace-pre-wrap p-3 text-[0.75rem] leading-5 text-white/80">
            {output || "Press Run (or Ctrl+Enter) to run the open script. The first run takes a few seconds while Python loads."}
          </pre>
        </div>
      </div>
    </div>
  );
}
