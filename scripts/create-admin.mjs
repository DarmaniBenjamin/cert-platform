// Create an admin account, or reset an existing admin's password.
//   npm run admin:create
// You are asked for the name, email and password (the password is not shown
// as you type). Nothing is printed except the result.
import dotenv from "dotenv";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import readline from "node:readline";
import { PrismaClient } from "@prisma/client";

// Read the same settings as the site: .env.local first, then .env
// (Next.js gives .env.local priority, so the account lands in the database the site uses).
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

const scrypt = promisify(scryptCallback);

// Same format as lib/student-auth.ts hashPassword: "<salt>:<key>".
async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Show the question but not what is typed.
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(text);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

const prisma = new PrismaClient();
try {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in .env.local or .env.");
  console.log(`Database: ${process.env.DATABASE_URL}`);
  const email = (process.env.ADMIN_EMAIL ?? (await ask("Admin email: "))).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That does not look like an email address.");

  const existing = await prisma.admin.findUnique({ where: { email } });
  const name = existing ? existing.name : (process.env.ADMIN_NAME ?? (await ask("Admin name: "))).trim();
  if (!name) throw new Error("A name is required.");

  const password = process.env.ADMIN_PASSWORD ?? (await ask(existing ? "New password (12+ characters): " : "Password (12+ characters): ", { hidden: true }));
  if (password.length < 12) throw new Error("Use at least 12 characters.");
  if (!process.env.ADMIN_PASSWORD) {
    const again = await ask("Repeat password: ", { hidden: true });
    if (again !== password) throw new Error("The passwords do not match.");
  }

  const passwordHash = await hashPassword(password);
  if (existing) {
    await prisma.admin.update({ where: { id: existing.id }, data: { passwordHash } });
    await prisma.adminSession.deleteMany({ where: { adminId: existing.id } });
    console.log(`Password reset for ${email}. Existing admin sessions were signed out.`);
  } else {
    await prisma.admin.create({ data: { name, email, passwordHash } });
    console.log(`Admin account created for ${email}. Sign in at /admin-login.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
