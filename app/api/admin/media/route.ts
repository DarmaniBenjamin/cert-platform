import { NextResponse } from "next/server";
import { MAX_IMAGE_BYTES, saveImage } from "@/lib/media";
import { adminGuard } from "@/lib/admin-auth";

/** Upload a lesson image from the admin's computer. */
export async function POST(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_IMAGE_BYTES + 64 * 1024) return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 413 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });

  const result = await saveImage(file.name, new Uint8Array(await file.arrayBuffer()));
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result, { status: 201 });
}
