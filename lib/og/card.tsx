/* eslint-disable @next/next/no-img-element -- next/og renders <img>, not next/image */
/**
 * The link-preview card (Open Graph image, 1200 × 630) shown when a PassPath
 * link is shared on WhatsApp, iMessage, Facebook, LinkedIn, X and the like.
 * Plain flexbox only: next/og renders a subset of CSS.
 */

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#10b981"/><stop offset="1" stop-color="#6ee7b7"/></linearGradient></defs>
<rect width="64" height="64" rx="16" fill="#0b1411"/>
<path d="M15 47h9.5l8.5-12.5h7.5l5-7.5" fill="none" stroke="url(#g)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="15" cy="47" r="5" fill="#10b981"/>
<circle cx="33" cy="34.5" r="4" fill="#34d399"/>
<circle cx="47" cy="20" r="10.5" fill="#6ee7b7"/>
<path d="M42.2 20.3l3.3 3.3 6.2-6.6" fill="none" stroke="#0b1411" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
const markSrc = `data:image/svg+xml;base64,${Buffer.from(MARK).toString("base64")}`;

// A faint network grid behind everything.
const GRID = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><pattern id="p" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#1d3a30" stroke-width="1"/></pattern><radialGradient id="r" cx="0.15" cy="0.1" r="0.9"><stop offset="0" stop-color="#10b981" stop-opacity="0.22"/><stop offset="1" stop-color="#10b981" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="url(#p)"/><rect width="1200" height="630" fill="url(#r)"/></svg>`;
const gridSrc = `data:image/svg+xml;base64,${Buffer.from(GRID).toString("base64")}`;

export type TerminalLine = { text: string; tone?: "prompt" | "log" | "ok" | "muted"; check?: boolean };

// The default font has no ✓, so the tick is drawn.
const CHECK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9" fill="none" stroke="#34d399" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const checkSrc = `data:image/svg+xml;base64,${Buffer.from(CHECK).toString("base64")}`;

const TONES: Record<NonNullable<TerminalLine["tone"]>, string> = {
  prompt: "#d1fae5",
  log: "#fbbf24",
  ok: "#34d399",
  muted: "#6b8a7f",
};

export function OgCard({
  kicker,
  title,
  subtitle,
  chips,
  terminal,
  footer = "passpath.org",
}: {
  kicker: string;
  title: string;
  subtitle: string;
  chips: string[];
  terminal: TerminalLine[];
  footer?: string;
}) {
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#0b1411", color: "#ecfdf5", position: "relative", fontFamily: "sans-serif" }}>
      <img src={gridSrc} width={1200} height={630} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: "56px 64px" }}>
        {/* brand */}
        <div style={{ display: "flex", alignItems: "center" }}>
          <img src={markSrc} width={64} height={64} alt="" />
          <div style={{ display: "flex", marginLeft: 18, fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
            <span>Pass</span>
            <span style={{ color: "#34d399" }}>Path</span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* message */}
          <div style={{ display: "flex", flexDirection: "column", width: 600 }}>
            <div style={{ display: "flex", fontSize: 22, fontWeight: 700, letterSpacing: 3, color: "#34d399", textTransform: "uppercase" }}>{kicker}</div>
            <div style={{ display: "flex", marginTop: 14, fontSize: title.length > 34 ? 52 : 62, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
            <div style={{ display: "flex", marginTop: 20, fontSize: 26, lineHeight: 1.4, color: "#a7c4b8" }}>{subtitle}</div>
          </div>

          {/* terminal */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 460,
              borderRadius: 18,
              border: "1px solid #24463a",
              background: "#08100d",
              boxShadow: "0 30px 60px rgba(0,0,0,0.45)",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", padding: "14px 18px", borderBottom: "1px solid #1a3329" }}>
              <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: "#f87171" }} />
              <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: "#fbbf24", marginLeft: 8 }} />
              <div style={{ display: "flex", width: 12, height: 12, borderRadius: 6, background: "#34d399", marginLeft: 8 }} />
              <div style={{ display: "flex", marginLeft: 16, fontSize: 15, color: "#6b8a7f", letterSpacing: 1 }}>DEVICE CONSOLE</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", padding: "18px 20px 22px" }}>
              {terminal.map((line, index) => (
                <div key={index} style={{ display: "flex", alignItems: "center", fontSize: 19, lineHeight: 1.65, color: TONES[line.tone ?? "prompt"] }}>
                  {line.check && <img src={checkSrc} width={20} height={20} alt="" style={{ marginRight: 8 }} />}
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* footer */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex" }}>
            {chips.map((chip) => (
              <div
                key={chip}
                style={{ display: "flex", marginRight: 12, padding: "8px 16px", borderRadius: 999, border: "1px solid #24463a", background: "#0f1f19", fontSize: 19, color: "#cde7dc" }}
              >
                {chip}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "#6b8a7f" }}>{footer}</div>
        </div>
      </div>
    </div>
  );
}
