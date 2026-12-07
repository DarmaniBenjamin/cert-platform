import { ImageResponse } from "next/og";

/** Home-screen icon for iPhone and iPad (iOS rounds the corners itself). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#10b981"/><stop offset="1" stop-color="#6ee7b7"/></linearGradient></defs>
<rect width="64" height="64" fill="#0b1411"/>
<path d="M15 47h9.5l8.5-12.5h7.5l5-7.5" fill="none" stroke="url(#g)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="15" cy="47" r="5" fill="#10b981"/>
<circle cx="33" cy="34.5" r="4" fill="#34d399"/>
<circle cx="47" cy="20" r="10.5" fill="#6ee7b7"/>
<path d="M42.2 20.3l3.3 3.3 6.2-6.6" fill="none" stroke="#0b1411" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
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
