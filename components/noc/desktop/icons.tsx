/* Original app icons for the NOC workstation (no third-party logos). */

type IconProps = { className?: string };

export function BrowserIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="nb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="13" fill="url(#nb-g)" />
      <ellipse cx="16" cy="16" rx="5.5" ry="13" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" />
      <path d="M3.5 12.5h25M3.5 19.5h25" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" />
    </svg>
  );
}

export function TerminalIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="5" width="26" height="22" rx="4" fill="#1f2937" />
      <rect x="3" y="5" width="26" height="5" rx="2" fill="#374151" />
      <path d="M8 15l4 3-4 3" fill="none" stroke="#e5e7eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 22h8" stroke="#e5e7eb" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SshIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="7" width="20" height="16" rx="3" fill="#0f172a" stroke="#64748b" strokeWidth="1.4" />
      <path d="M7 13l3 2.5L7 18" fill="none" stroke="#a3e635" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="15" width="11" height="10" rx="2" fill="#f59e0b" />
      <path d="M20.5 15v-2.5a3 3 0 0 1 6 0V15" fill="none" stroke="#f59e0b" strokeWidth="1.8" />
      <circle cx="23.5" cy="20" r="1.4" fill="#78350f" />
    </svg>
  );
}

export function CodeIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="3" width="26" height="26" rx="6" fill="#6d28d9" />
      <path d="M12.5 11l-5 5 5 5M19.5 11l5 5-5 5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MailIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="7" width="26" height="18" rx="3" fill="#2563eb" />
      <path d="M4.5 9.5l11.5 8 11.5-8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function StartIcon({ className = "h-6 w-6" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="12" fill="none" stroke="#5eead4" strokeWidth="2.4" />
      <path d="M10 18c3-6 9-6 12-2" fill="none" stroke="#5eead4" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="16" cy="11" r="2" fill="#5eead4" />
    </svg>
  );
}

export function BellIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z" strokeLinejoin="round" />
      <path d="M10 21h4" strokeLinecap="round" />
    </svg>
  );
}

export function VaultIcon({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="4" y="5" width="24" height="22" rx="4" fill="#0f766e" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="#ccfbf1" strokeWidth="2" />
      <path d="M16 12.5v3.5l2.5 1.5" fill="none" stroke="#ccfbf1" strokeWidth="2" strokeLinecap="round" />
      <rect x="6.5" y="9" width="2" height="3" rx="1" fill="#ccfbf1" />
      <rect x="6.5" y="20" width="2" height="3" rx="1" fill="#ccfbf1" />
    </svg>
  );
}
