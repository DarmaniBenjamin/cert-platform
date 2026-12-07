"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Sign-in links for the public header. The public pages are prerendered for
 * everyone, so this asks the server once whether this browser is signed in
 * and then shows a link to the dashboard instead.
 */
export function HeaderAccount({ place = "header" }: { place?: "header" | "menu" }) {
  const menu = place === "menu";
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/student/session")
      .then((response) => response.json())
      .then((data) => active && data.signedIn && setName(data.name))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (name) {
    return (
      <Link
        href="/dashboard"
        className={`whitespace-nowrap rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:px-5 ${
          menu ? "flex-1 text-center" : "max-[359px]:hidden"
        }`}
      >
        My dashboard
      </Link>
    );
  }

  return (
    <div className={`flex items-center gap-1 sm:gap-3 ${menu ? "w-full gap-2" : ""}`}>
      {/* Phones get "Log in" in the menu; the header keeps the main button. */}
      <Link
        href="/login"
        className={`whitespace-nowrap rounded-full px-3 py-2 text-sm transition sm:px-4 ${
          menu ? "flex-1 border border-border py-2.5 text-center font-semibold text-foreground" : "hidden text-muted hover:text-foreground md:inline-block"
        }`}
      >
        Log in
      </Link>
      <Link
        href="/register"
        className={`whitespace-nowrap rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 sm:px-5 ${
          menu ? "flex-1 text-center" : "max-[359px]:hidden"
        }`}
      >
        Get started
      </Link>
    </div>
  );
}
