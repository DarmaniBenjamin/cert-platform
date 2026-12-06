import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";
import { AdminSettings } from "@/components/admin/admin-settings";

export const instant = false;

export default async function AdminSettingsPage() {
  const me = await requireAdminPage();
  const admins = await prisma.admin.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, createdAt: true },
  });

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-6 py-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Settings</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Admin accounts</h1>
        <p className="mt-3 text-sm text-muted">Signed in as {me.name} ({me.email}).</p>
        <AdminSettings
          meId={me.id}
          initialAdmins={admins.map((admin) => ({ ...admin, createdAt: admin.createdAt.toISOString() }))}
        />
      </div>
    </main>
  );
}
