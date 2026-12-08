import { useId } from "react";

/**
 * The PassPath mark: a path climbing from a starting point, past a milestone,
 * to a ticked goal. Same drawing as app/icon.svg.
 */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#10b981" />
          <stop offset="1" stopColor="#6ee7b7" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="#0b1411" />
      <path
        d="M15 47h9.5l8.5-12.5h7.5l5-7.5"
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15" cy="47" r="5" fill="#10b981" />
      <circle cx="33" cy="34.5" r="4" fill="#34d399" />
      <circle cx="47" cy="20" r="10.5" fill="#6ee7b7" />
      <path d="M42.2 20.3l3.3 3.3 6.2-6.6" fill="none" stroke="#0b1411" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark and name together. The size follows the surrounding text size. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.4em] ${className}`}>
      <LogoMark className="h-[1.3em] w-[1.3em]" />
      <span className="font-display font-semibold tracking-[-0.01em]">
        Pass<span className="text-emerald-600 dark:text-emerald-400">Path</span>
      </span>
    </span>
  );
}
