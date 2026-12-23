/**
 * The NOC simulator's icon: a monitoring screen with a live pulse line and an alert light,
 * on a stand. Original artwork; it takes the text colour around it (currentColor).
 */
export function NocIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <rect x="3" y="5" width="26" height="17" rx="3.5" stroke="currentColor" strokeWidth="2" />
      <path d="M7 15h4l2-4.5 3 8 2.5-5.5 1.5 2H25" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="9.5" r="1.8" fill="currentColor" />
      <path d="M13 26.5h6M16 22v4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
