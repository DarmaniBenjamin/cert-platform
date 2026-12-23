"use client";

import { useRef, type ReactNode, type PointerEvent } from "react";

export type WindowState = {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
};

/** A desktop window: drag it by the title bar, minimise, maximise or close it. */
export function WindowFrame({
  win,
  icon,
  active,
  compact,
  onFocus,
  onMove,
  onMinimize,
  onMaximize,
  onClose,
  children,
}: {
  win: WindowState;
  icon: ReactNode;
  active: boolean;
  /** Small screens: every window fills the desktop. */
  compact: boolean;
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const full = compact || win.maximized;

  function down(event: PointerEvent<HTMLDivElement>) {
    if (full || (event.target as HTMLElement).closest("button")) return;
    drag.current = { dx: event.clientX - win.x, dy: event.clientY - win.y };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const x = Math.min(Math.max(event.clientX - drag.current.dx, -win.w + 120), window.innerWidth - 120);
    const y = Math.min(Math.max(event.clientY - drag.current.dy, 0), window.innerHeight - 90);
    onMove(x, y);
  }

  if (win.minimized) return null;
  return (
    <div
      onPointerDown={onFocus}
      className={`pointer-events-auto absolute flex flex-col overflow-hidden border bg-[#1c1c1f] shadow-[0_20px_60px_rgba(0,0,0,0.55)] ${full ? "rounded-none" : "rounded-xl"} ${
        active ? "border-white/20" : "border-white/10"
      }`}
      style={full ? { left: 0, top: 0, right: 0, bottom: 0, zIndex: win.z } : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
    >
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => !compact && onMaximize()}
        className={`flex h-9 shrink-0 select-none items-center gap-2 pl-3 ${active ? "bg-[#2b2b30]" : "bg-[#232327]"} ${full ? "" : "cursor-grab active:cursor-grabbing"}`}
      >
        <span className="flex h-4 w-4 items-center justify-center">{icon}</span>
        <span className={`min-w-0 flex-1 truncate text-xs ${active ? "text-white/90" : "text-white/50"}`}>{win.title}</span>
        <button type="button" onClick={onMinimize} aria-label="Minimise" className="h-9 w-11 text-white/70 transition hover:bg-white/10">
          ─
        </button>
        {!compact && (
          <button type="button" onClick={onMaximize} aria-label={win.maximized ? "Restore" : "Maximise"} className="h-9 w-11 text-xs text-white/70 transition hover:bg-white/10">
            {win.maximized ? "❐" : "☐"}
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="h-9 w-11 text-white/70 transition hover:bg-red-600 hover:text-white">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
