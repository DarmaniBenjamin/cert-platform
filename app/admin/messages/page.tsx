import Link from "next/link";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";
import { getEmailSettings } from "@/lib/settings";
import { MessagesAdmin, type MessageRow } from "@/components/admin/messages-admin";

export const instant = false;

type Props = { searchParams: Promise<{ show?: string }> };

const TABS = [
  { id: "new", label: "New" },
  { id: "done", label: "Handled" },
  { id: "all", label: "All" },
] as const;

export default async function AdminMessagesPage({ searchParams }: Props) {
  await requireAdminPage();
  const requested = (await searchParams).show;
  const show = TABS.find((tab) => tab.id === requested)?.id ?? "new";
  // Database reads happen per request (Prisma reads the clock), not at build time.
  await io();
  const [messages, counts, mail] = await Promise.all([
    prisma.contactMessage.findMany({ where: show === "all" ? {} : { status: show }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.contactMessage.groupBy({ by: ["status"], _count: { _all: true } }),
    getEmailSettings(),
  ]);
  const count = (status: string) => counts.find((row) => row.status === status)?._count._all ?? 0;
  const total = counts.reduce((sum, row) => sum + row._count._all, 0);

  const rows: MessageRow[] = messages.map((message) => ({
    id: message.id,
    kind: message.kind,
    name: message.name,
    email: message.email,
    isStudent: !!message.studentId,
    message: message.message,
    page: message.page,
    userAgent: message.userAgent,
    status: message.status,
    sent: message.createdAt.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Grenada" }),
  }));

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Messages</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Questions and problem reports</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
          Everything sent from the Contact page and the &ldquo;Report a problem&rdquo; links.{" "}
          {mail.host && mail.fromAddress
            ? `A copy of each new message is also emailed to ${mail.fromAddress}; replying to that email answers the sender.`
            : "Turn on email in Settings to also get each new message by email."}
        </p>

        <nav aria-label="Filter messages" className="mt-8 flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const n = tab.id === "all" ? total : count(tab.id);
            return (
              <Link
                key={tab.id}
                href={tab.id === "new" ? "/admin/messages" : `/admin/messages?show=${tab.id}`}
                aria-current={show === tab.id ? "page" : undefined}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                  show === tab.id ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "border-border text-muted hover:text-foreground"
                }`}
              >
                {tab.label} <span className="ml-1 text-xs opacity-70">{n}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6">
          <MessagesAdmin rows={rows} />
        </div>
      </div>
    </main>
  );
}
