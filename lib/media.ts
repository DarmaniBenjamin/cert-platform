import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Lesson image storage. Images are kept in the database (MediaAsset) so they are
 * included in database backups and survive redeploys, whatever the host does with
 * the app's own files. Everything goes through these two functions, so moving to
 * object storage (S3, R2…) later only means changing this file.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const SIGNATURES: { mime: string; test: (b: Uint8Array) => boolean }[] = [
  { mime: "image/png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/gif", test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
  {
    mime: "image/webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
];

/** The real image type from the file's first bytes (SVG and anything else is refused). */
export function detectImageType(bytes: Uint8Array) {
  return SIGNATURES.find((item) => item.test(bytes))?.mime ?? null;
}

export async function saveImage(filename: string, bytes: Uint8Array) {
  const mimeType = detectImageType(bytes);
  if (!mimeType) return { error: "Only PNG, JPEG, GIF and WebP images can be uploaded." } as const;
  if (bytes.byteLength > MAX_IMAGE_BYTES) return { error: "Images must be 5 MB or smaller." } as const;
  const asset = await prisma.mediaAsset.create({
    data: { filename: filename.slice(0, 200) || "image", mimeType, size: bytes.byteLength, data: Buffer.from(bytes) },
    select: { id: true },
  });
  return { id: asset.id, url: `/media/${asset.id}` } as const;
}

export async function getImage(id: string) {
  return prisma.mediaAsset.findUnique({ where: { id }, select: { mimeType: true, data: true, size: true } });
}
