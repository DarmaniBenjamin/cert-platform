"use client";

import { useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { Site, siteTitle } from "./sites";

export type BrowserTab = { id: number; url: string };

/** A browser with tabs, an address bar and bookmarks for the company's internal sites. */
export function Browser({
  shift,
  tabs,
  active,
  setTabs,
  setActive,
  readMail,
}: {
  shift: NocShift;
  tabs: BrowserTab[];
  active: number;
  setTabs: (tabs: BrowserTab[]) => void;
  setActive: (id: number) => void;
  readMail: (count: number) => void;
}) {
  const tab = tabs.find((item) => item.id === active) ?? tabs[0];
  const [draft, setDraft] = useState<{ tab: number; value: string } | null>(null);
  const domain = shift.scenario.domain;
  const bookmarks = [
    ["Monitoring", `nms.${domain}`],
    ["Helpdesk", `helpdesk.${domain}`],
    ["Changes", `helpdesk.${domain}/changes`],
    ["Mail", `mail.${domain}`],
    ["Runbook (wiki)", `wiki.${domain}/noc-runbook`],
  ];

  const go = (url: string) => {
    const clean = url.trim().replace(/^https?:\/\//, "").replace(/\/$/, "") || "start";
    setTabs(tabs.map((item) => (item.id === tab.id ? { ...item, url: clean } : item)));
    setDraft(null);
  };
  const newTab = (url = "start") => {
    const id = Math.max(0, ...tabs.map((item) => item.id)) + 1;
    setTabs([...tabs, { id, url }]);
    setActive(id);
  };
  const closeTab = (id: number) => {
    const rest = tabs.filter((item) => item.id !== id);
    if (!rest.length) rest.push({ id: id + 1, url: "start" });
    setTabs(rest);
    if (id === active) setActive(rest[rest.length - 1].id);
  };

  return (
    <div className="flex h-full flex-col bg-[#202124]">
      <div className="flex shrink-0 items-end gap-1 overflow-x-auto bg-[#2b2b2e] px-2 pt-1.5">
        {tabs.map((item) => (
          <div
            key={item.id}
            className={`group flex max-w-[13rem] min-w-[7rem] items-center gap-2 rounded-t-lg px-3 py-1.5 text-xs ${item.id === tab.id ? "bg-[#3c3c40] text-white" : "text-white/60 hover:bg-white/5"}`}
          >
            <button type="button" data-guide={`url-${item.url.split(".")[0]}`} onClick={() => setActive(item.id)} className="min-w-0 flex-1 truncate text-left">
              {siteTitle(item.url, shift)}
            </button>
            <button type="button" onClick={() => closeTab(item.id)} aria-label="Close tab" className="rounded px-1 text-white/40 hover:bg-white/10 hover:text-white">
              ×
            </button>
          </div>
        ))}
        <button type="button" onClick={() => newTab()} aria-label="New tab" className="mb-1 rounded px-2 text-white/60 hover:bg-white/10">
          +
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-2 bg-[#3c3c40] px-2 py-1.5">
        <button type="button" onClick={() => go(tab.url)} aria-label="Reload" className="rounded px-2 py-1 text-sm text-white/70 hover:bg-white/10">
          ↻
        </button>
        <form
          className="min-w-0 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            go(draft?.tab === tab.id ? draft.value : tab.url);
          }}
        >
          <input
            value={draft?.tab === tab.id ? draft.value : tab.url === "start" ? "" : `https://${tab.url}`}
            onChange={(event) => setDraft({ tab: tab.id, value: event.target.value })}
            onFocus={(event) => event.target.select()}
            placeholder="Type an address"
            spellCheck={false}
            className="w-full rounded-full bg-[#202124] px-4 py-1.5 text-xs text-white outline-none placeholder:text-white/35 focus:ring-2 focus:ring-sky-500"
          />
        </form>
      </div>
      <div className="flex shrink-0 flex-wrap gap-1 border-b border-black/40 bg-[#3c3c40] px-2 pb-1.5">
        {bookmarks.map(([label, url]) => (
          <button key={label} type="button" data-guide={`url-${url.split(".")[0]}`} onClick={() => go(url)} className="rounded-full px-2.5 py-0.5 text-[0.6875rem] text-white/75 hover:bg-white/10">
            ★ {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <Site url={tab.url} shift={shift} go={go} readMail={readMail} />
      </div>
    </div>
  );
}
