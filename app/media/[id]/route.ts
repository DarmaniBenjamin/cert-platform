import { getImage } from "@/lib/media";

type RouteParams = { params: Promise<{ id: string }> };

/** Serve an uploaded lesson image. Images never change once uploaded, so they cache forever. */
export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const image = await getImage(id);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Length": String(image.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
