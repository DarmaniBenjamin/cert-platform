/*
 * The NOC simulator's icon: a monitoring screen with a heartbeat line that keeps tracing across
 * it, an alert light that blinks, on a stand. Original artwork.
 *
 * NocIcon is the line drawing (it takes the text colour). NocBadge is the eye-catching version:
 * a glowing gradient tile with the animated icon and a soft ring pulsing out of it.
 * Everything animates with transform, opacity and a stroke offset only (cheap even on slow
 * PCs), and stands still for people who've asked their device to reduce motion.
 */

const STYLES = `
@keyframes noc-trace{0%{stroke-dashoffset:44}55%,100%{stroke-dashoffset:0}}
@keyframes noc-blink{0%,60%,100%{opacity:1}70%,90%{opacity:.15}}
@keyframes noc-ring{0%{transform:scale(1);opacity:.55}80%,100%{transform:scale(1.55);opacity:0}}
@keyframes noc-hue{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes noc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.5px)}}
.noc-trace{stroke-dasharray:44;animation:noc-trace 2.4s cubic-bezier(.5,0,.3,1) infinite}
.noc-blink{animation:noc-blink 1.6s steps(1,end) infinite}
.noc-ring{animation:noc-ring 2.4s ease-out infinite}
.noc-tile{background-size:200% 200%;animation:noc-hue 6s ease-in-out infinite}
.noc-float{animation:noc-float 3s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.noc-trace,.noc-blink,.noc-ring,.noc-tile,.noc-float{animation:none!important}.noc-trace{stroke-dashoffset:0}.noc-ring{opacity:0}}
`;

export function NocIcon({ className = "h-6 w-6", animated = false }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      {animated && <style>{STYLES}</style>}
      <rect x="3" y="5" width="26" height="17" rx="3.5" stroke="currentColor" strokeWidth="2" />
      {/* A faint copy of the line, with the bright one tracing over it. */}
      <path d="M7 15h4l2-4.5 3 8 2.5-5.5 1.5 2H25" stroke="currentColor" strokeOpacity={animated ? 0.3 : 1} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {animated && <path className="noc-trace" d="M7 15h4l2-4.5 3 8 2.5-5.5 1.5 2H25" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
      <circle className={animated ? "noc-blink" : undefined} cx="24.5" cy="9.5" r="1.9" fill={animated ? "#fca5a5" : "currentColor"} />
      <path d="M13 26.5h6M16 22v4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** The icon on a glowing gradient tile, with a ring that pulses out of it. */
export function NocBadge({ size = "md", ring = true }: { size?: "sm" | "md" | "lg"; ring?: boolean }) {
  const box = size === "sm" ? "h-9 w-9 rounded-xl" : size === "lg" ? "h-14 w-14 rounded-2xl" : "h-12 w-12 rounded-xl";
  const icon = size === "sm" ? "h-5 w-5" : size === "lg" ? "h-8 w-8" : "h-7 w-7";
  return (
    <span className={`noc-float relative inline-flex shrink-0 ${box}`}>
      <style>{STYLES}</style>
      {ring && <span aria-hidden className={`noc-ring absolute inset-0 ${box} bg-violet-500/60`} />}
      <span
        className={`noc-tile relative flex h-full w-full items-center justify-center ${box} bg-[linear-gradient(135deg,#7c3aed,#c026d3,#0ea5e9,#7c3aed)] text-white shadow-[0_6px_20px_-4px_rgba(124,58,237,.65),inset_0_1px_0_rgba(255,255,255,.35)]`}
      >
        <NocIcon className={icon} animated />
      </span>
    </span>
  );
}
