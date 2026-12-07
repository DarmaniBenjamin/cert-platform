// Load a site export (from `npm run site:export`) as this server's database:
//   npm run site:import -- /path/to/certpath-site-<date>.db.gz
//
// Stop the app first. If a database already exists it is kept as a backup
// next to it (<name>-before-import-<date>.db), never deleted. Afterwards run
// `npx prisma migrate deploy` so the imported database gets any newer tables
// (deploy/linode-setup.sh and deploy/update.sh do that for you).
import dotenv from "dotenv";
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readSync, closeSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

function fail(message) {
  console.error(message);
  process.exit(1);
}

const source = process.argv[2];
if (!source) fail("Give the export file: npm run site:import -- /path/to/certpath-site-<date>.db.gz");
if (!existsSync(source)) fail(`File not found: ${source}`);

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("file:")) fail("DATABASE_URL in .env must be a SQLite file: URL.");
// Prisma resolves relative SQLite paths from the schema folder (prisma/).
const raw = url.slice("file:".length);
const target = raw.startsWith("/") ? raw : resolve("prisma", raw);
mkdirSync(dirname(target), { recursive: true });

// Unpack to a temporary file next to the target, check it, then swap it in.
const incoming = `${target}.incoming`;
rmSync(incoming, { force: true });
try {
  if (source.endsWith(".gz")) await pipeline(createReadStream(source), createGunzip(), createWriteStream(incoming));
  else copyFileSync(source, incoming);
} catch (error) {
  rmSync(incoming, { force: true });
  fail(`Could not read the export file: ${error instanceof Error ? error.message : error}`);
}

const header = Buffer.alloc(16);
const fd = openSync(incoming, "r");
readSync(fd, header, 0, 16, 0);
closeSync(fd);
if (header.toString("latin1") !== "SQLite format 3\u0000") {
  rmSync(incoming, { force: true });
  fail("That file is not a Packetwise site export (it is not a SQLite database).");
}

if (existsSync(target)) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const kept = join(dirname(target), `${basename(target, extname(target))}-before-import-${stamp}${extname(target) || ".db"}`);
  renameSync(target, kept);
  console.log(`The existing database was kept as ${kept}`);
}
// Leftover journal files from the old database must not be applied to the new one.
for (const suffix of ["-journal", "-wal", "-shm"]) rmSync(`${target}${suffix}`, { force: true });
renameSync(incoming, target);

console.log(`Imported into ${target}`);
console.log("Next: npx prisma migrate deploy   (adds any tables newer than the export), then start the app.");
