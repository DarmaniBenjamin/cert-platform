import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The landing page's background video. It is used only when the file is there, so the site works
 * without it: put the clip at public/hero/datacenter.mp4 and, for the still shown while it loads,
 * a picture at public/hero/datacenter.jpg.
 */
export function heroVideo(): { src: string; poster?: string } | null {
  const folder = join(process.cwd(), "public", "hero");
  if (!existsSync(join(folder, "datacenter.mp4"))) return null;
  return { src: "/hero/datacenter.mp4", poster: existsSync(join(folder, "datacenter.jpg")) ? "/hero/datacenter.jpg" : undefined };
}
