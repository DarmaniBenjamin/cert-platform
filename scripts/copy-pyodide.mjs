// Copies Python for the browser (Pyodide) from node_modules into public/pyodide/<version>/, where
// lessons load it from. Runs before every build and dev start; does nothing if it's already there.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "pyodide");
const { version } = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
const target = join(root, "public", "pyodide", version);
const files = ["pyodide.js", "pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

await mkdir(target, { recursive: true });
let copied = 0;
for (const file of files) {
  const from = join(source, file);
  const to = join(target, file);
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
  if (b && b.size === a.size) continue;
  await copyFile(from, to);
  copied++;
}
console.log(copied ? `Pyodide ${version}: copied ${copied} files to public/pyodide/${version}` : `Pyodide ${version}: already in place`);
