import { Suspense, type ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

function SidebarFallback() {
  return <div className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block" />;
}

function PageFallback() {
  return <p className="px-6 py-20 text-center text-sm text-muted">Loading…</p>;
}

/**
 * With cacheComponents enabled, anything that reads the URL (usePathname, params)
 * or the database must sit inside a Suspense boundary so the shell can prerender.
 */
export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <Suspense fallback={<SidebarFallback />}>
        <AdminSidebar />
      </Suspense>

      <div className="min-w-0 flex-1">
        <Suspense fallback={<PageFallback />}>{children}</Suspense>
      </div>
    </div>
  );
}
