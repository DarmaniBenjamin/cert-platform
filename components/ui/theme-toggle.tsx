
"use client";

import { useEffect, useState } from "react";
import { useTheme } from "@teispace/next-themes";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="h-10 w-28 rounded-full border border-white/10 bg-white/5" />
    );
  }

  return (
    <select
      aria-label="Choose color theme"
      value={theme ?? "system"}
      onChange={(event) => setTheme(event.target.value)}
      className="h-10 rounded-full border border-white/10 bg-[#101513] px-4 text-sm text-zinc-300 outline-none transition hover:border-emerald-400/40 focus:border-emerald-400"
    >
      <option value="system">System</option>
      <option value="dark">Dark mode</option>
      <option value="light">Light mode</option>
    </select>
  );
}
