import { Suspense } from "react";
import Sidebar from "@/components/admin/Sidebar";
import { requireAdmin } from "@/lib/auth";
import { getStatusCounts } from "@/lib/admin-data";
import { getUnreadNotificationCount } from "@/lib/automation-data";

/**
 * Every dashboard page renders inside AdminShell, which verifies the admin on the server
 * (session + role from the database) before anything else is rendered.
 */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [counts, unread] = await Promise.all([getStatusCounts(), getUnreadNotificationCount()]);
  return (
    <div className="lg:flex">
      <Sidebar name={admin.displayName} email={admin.email} counts={{ ...counts, unread }} />
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </div>
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div className="lg:flex" aria-busy="true" aria-label="Loading dashboard">
      <div className="hidden h-screen w-72 border-r border-line bg-panel lg:block" />
      <div className="flex-1 space-y-4 p-10">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-panel" />
        <div className="h-40 animate-pulse rounded-2xl bg-panel" />
      </div>
    </div>
  );
}
