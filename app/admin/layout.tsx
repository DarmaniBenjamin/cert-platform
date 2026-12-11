import { Suspense, type ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requireAdminPage } from "@/lib/admin-auth";
import { Backdrop } from "@/components/ui/backdrop";

export const instant = false;

function HeaderFallback() {
  return (
    <div className="h-20 w-full animate-pulse border-b border-border bg-surface" />
  );
}

function PageFallback() {
  return <p className="px-6 py-20 text-center text-sm text-muted">Loading…</p>;
}

/** Nothing in the admin area renders until the session is confirmed in the database. */
async function AdminGate({ children }: { children: ReactNode }) {
  const admin = await requireAdminPage();
  return (
    <>
      <AdminSidebar adminName={admin.name} />
      <div className="min-w-0">
        <Suspense fallback={<PageFallback />}>{children}</Suspense>
      </div>
    </>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="skin min-h-screen bg-background text-foreground">
      <Backdrop />
      <Suspense
        fallback={
          <>
            <HeaderFallback />
            <PageFallback />
          </>
        }
      >
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </div>
  );
}
