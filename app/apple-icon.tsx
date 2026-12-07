import { ImageResponse } from "next/og";

/** Home-screen icon for iPhone and iPad (iOS rounds the corners itself). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ee7b7"/><stop offset="1" stop-color="#10b981"/></linearGradient></defs>
<rect width="64" height="64" fill="#0b1411"/>
<path d="M20 45V17h13.5a9.5 9.5 0 0 1 0 19H26.5" fill="none" stroke="url(#g)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="20" cy="45.5" r="5" fill="#6ee7b7"/>
<rect x="34" y="41" width="8" height="8" rx="2.2" fill="#10b981"/>
<rect x="45" y="42" width="6" height="6" rx="1.8" fill="#10b981" opacity=".45"/>
</svg>`;

export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#0b1411" }}>
        <img src={src} width={180} height={180} alt="" />
      </div>
    ),
    size
  );
}
