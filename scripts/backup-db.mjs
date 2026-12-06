// Back up the SQLite database before running migrations:  npm run db:backup
// Copies the file named in DATABASE_URL to prisma/backups/<name>-<timestamp>.db
// using SQLite's VACUUM INTO when the sqlite3 CLI is available (a consistent copy
// even while the app runs), otherwise a plain file copy (stop the app first).
import "dotenv/config";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("file:")) {
  console.error("DATABASE_URL is not a SQLite file: URL. Back up your database with your provider's tools.");
  process.exit(1);
}

// Prisma resolves relative SQLite paths from the schema folder (prisma/).
const raw = url.slice("file:".length);
const file = raw.startsWith("/") ? raw : resolve("prisma", raw);
if (!existsSync(file)) {
  console.error(`Database file not found: ${file}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const folder = join(dirname(file), "backups");
mkdirSync(folder, { recursive: true });
const target = join(folder, `${basename(file, extname(file))}-${stamp}.db`);

try {
  execFileSync("sqlite3", [file, `VACUUM INTO '${target.replace(/'/g, "''")}'`], { stdio: "ignore" });
} catch {
  copyFileSync(file, target);
}
console.log(`Database backed up to ${target}`);
