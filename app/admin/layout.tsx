import { Suspense, type ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export const instant = false;

function HeaderFallback() {
  return (
    <div className="h-20 w-full animate-pulse border-b border-border bg-surface" />
  );
}

function PageFallback() {
  return <p className="px-6 py-20 text-center text-sm text-muted">Loading workspace…</p>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Suspense fallback={<HeaderFallback />}>
        <AdminSidebar />
      </Suspense>
      <div className="min-w-0">
        <Suspense fallback={<PageFallback />}>{children}</Suspense>
      </div>
    </div>
  );
}
