// Export the whole site in one file, to move it to another server:
//   npm run site:export
//
// The file holds everything: students and their progress, admins, courses,
// lessons, question banks, lesson images, billing and email settings. It is a
// consistent copy even while the site is running (SQLite's VACUUM INTO), then
// gzipped. Load it on the new server with deploy/linode-setup.sh or
// `npm run site:import -- <file>`.
//
// The file contains password hashes and the saved SMTP password: keep it private.
import dotenv from "dotenv";
import { createReadStream, createWriteStream, mkdirSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { PrismaClient } from "@prisma/client";

// Same settings as the site: .env.local first, then .env.
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("file:")) {
  console.error("DATABASE_URL is not a SQLite file: URL, so this script can't export it.");
  process.exit(1);
}

const folder = resolve("exports");
mkdirSync(folder, { recursive: true });
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
const copy = join(folder, `certpath-site-${stamp}.db`);
const output = `${copy}.gz`;

const prisma = new PrismaClient();
try {
  const [students, admins, courses, lessons, images] = await Promise.all([
    prisma.student.count(),
    prisma.admin.count(),
    prisma.course.count(),
    prisma.lesson.count(),
    prisma.mediaAsset.count(),
  ]);

  // A consistent snapshot of the live database, even while the app is running.
  await prisma.$executeRawUnsafe(`VACUUM INTO '${copy.replace(/'/g, "''")}'`);
  await prisma.$disconnect();

  await pipeline(createReadStream(copy), createGzip({ level: 9 }), createWriteStream(output));
  rmSync(copy);

  const hash = createHash("sha256");
  await pipeline(createReadStream(output), hash);
  const megabytes = (statSync(output).size / 1024 / 1024).toFixed(1);

  console.log(`\nSite exported to:\n  ${output}\n`);
  console.log(`  ${students} students, ${admins} admins, ${courses} courses, ${lessons} lessons, ${images} images`);
  console.log(`  ${megabytes} MB · SHA-256 ${hash.digest("hex")}\n`);
  console.log("Keep this file private: it contains password hashes and the saved email password.");
} catch (error) {
  rmSync(copy, { force: true });
  console.error("Export failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
