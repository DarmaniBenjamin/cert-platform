"use client";

import { useEffect, useRef, useState } from "react";

type Grecaptcha = {
  ready: (callback: () => void) => void;
  render: (element: HTMLElement, options: Record<string, unknown>) => number;
  reset: (widget?: number) => void;
};

declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
    __passpathCaptchaLoaded?: () => void;
  }
}

let loader: Promise<Grecaptcha> | null = null;

/** Google's script, loaded once and only on pages that show the box. */
function loadGoogle() {
  loader ??= new Promise<Grecaptcha>((resolve, reject) => {
    if (window.grecaptcha?.render) return window.grecaptcha.ready(() => resolve(window.grecaptcha!));
    window.__passpathCaptchaLoaded = () => resolve(window.grecaptcha!);
    const script = document.createElement("script");
    script.src = "https://www.google.com/recaptcha/api.js?render=explicit&onload=__passpathCaptchaLoaded";
    script.async = true;
    script.onerror = () => {
      loader = null;
      script.remove();
      reject(new Error("The “I'm not a robot” box couldn't load. Check your connection, or turn off a blocker for this page, then reload."));
    };
    document.head.appendChild(script);
  });
  return loader;
}

function pageIsDark() {
  const background = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [255, 255, 255];
  return background[0] + background[1] + background[2] < 384;
}

/**
 * The "I'm not a robot" checkbox. Calls onChange with Google's answer when it
 * is ticked, and with "" when it expires. Change resetKey to clear it (after a
 * failed submit, Google's answer can't be used twice).
 */
export function Recaptcha({ siteKey, onChange, resetKey = 0 }: { siteKey: string; onChange: (token: string) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const changed = useRef(onChange);
  const [error, setError] = useState("");

  useEffect(() => {
    changed.current = onChange;
  });

  useEffect(() => {
    let stopped = false;
    const element = box.current;
    loadGoogle().then(
      (grecaptcha) => {
        if (stopped || !element || widget.current !== null) return;
        const holder = document.createElement("div");
        element.appendChild(holder);
        widget.current = grecaptcha.render(holder, {
          sitekey: siteKey,
          theme: pageIsDark() ? "dark" : "light",
          callback: (token: string) => changed.current(token),
          "expired-callback": () => changed.current(""),
          "error-callback": () => changed.current(""),
        });
      },
      (err: Error) => !stopped && setError(err.message)
    );
    return () => {
      stopped = true;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey && widget.current !== null) {
      window.grecaptcha?.reset(widget.current);
      changed.current("");
    }
  }, [resetKey]);

  return (
    <div>
      {/* Google's box is 304px wide; very narrow phones scale it down a little. */}
      <div ref={box} className="min-h-[78px] origin-left max-[350px]:scale-[0.88]" />
      {error && <p role="alert" className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}
