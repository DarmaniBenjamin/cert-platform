import { useId } from "react";

/**
 * The Packetwise mark: a network path drawn as a "P", starting at a node and
 * sending packets out. Same drawing as app/icon.svg.
 */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6ee7b7" />
          <stop offset="1" stopColor="#10b981" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#0b1411" />
      <path
        d="M20 45V17h13.5a9.5 9.5 0 0 1 0 19H26.5"
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="45.5" r="5" fill="#6ee7b7" />
      <rect x="34" y="41" width="8" height="8" rx="2.2" fill="#10b981" />
      <rect x="45" y="42" width="6" height="6" rx="1.8" fill="#10b981" opacity=".45" />
    </svg>
  );
}

/** Mark and name together. The size follows the surrounding text size. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.4em] ${className}`}>
      <LogoMark className="h-[1.3em] w-[1.3em]" />
      <span>
        Packet<span className="text-emerald-500">wise</span>
      </span>
    </span>
  );
}
