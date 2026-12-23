"use client";

import dynamic from "next/dynamic";

// The shift runs entirely in the browser (and reads its saved progress from it), so it isn't server-rendered.
const NocShiftView = dynamic(() => import("./noc-shift").then((module) => module.NocShiftView), {
  ssr: false,
  loading: () => <p className="py-24 text-center text-sm text-muted">Setting up the network…</p>,
});

export function NocLoader({ id, canRecord = false }: { id: string; canRecord?: boolean }) {
  return <NocShiftView id={id} canRecord={canRecord} />;
}
