import type { Metadata } from "next";
import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import MarkReadButton from "@/components/admin/MarkReadButton";
import PageHeader from "@/components/admin/PageHeader";
import { Notice } from "@/components/admin/ui";
import { listNotifications } from "@/lib/automation-data";
import type { NotificationKind } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Notifications" };

const kinds: Record<NotificationKind, { icon: IconName; cls: string; href: string }> = {
  approval_needed: { icon: "hourglass", cls: "text-amber-200", href: "/pending" },
  research_completed: { icon: "search", cls: "text-volt-soft", href: "/research" },
  daily_report: { icon: "list", cls: "text-volt-soft", href: "" },
  image_failed: { icon: "image", cls: "text-rose-300", href: "/failed" },
  verification_failed: { icon: "alert", cls: "text-amber-200", href: "/candidates?status=needs_review" },
  duplicate_detected: { icon: "link", cls: "text-mist", href: "/candidates?status=duplicate" },
  automation_failed: { icon: "alert", cls: "text-rose-300", href: "/failed" },
  publish_failed: { icon: "calendar", cls: "text-rose-300", href: "/failed" },
  budget_warning: { icon: "bolt", cls: "text-amber-200", href: "/usage" },
  budget_reached: { icon: "bolt", cls: "text-rose-300", href: "/usage" },
  growth_report: { icon: "chart", cls: "text-volt-soft", href: "/admin/growth" },
  social_ready: { icon: "send", cls: "text-amber-200", href: "/admin/growth/social" },
  social_failed: { icon: "send", cls: "text-rose-300", href: "/admin/growth/social?status=failed" },
  newsletter_ready: { icon: "mail", cls: "text-amber-200", href: "/admin/growth/newsletter" },
  newsletter_failed: { icon: "mail", cls: "text-rose-300", href: "/admin/growth/newsletter" },
};

export default async function NotificationsPage() {
  const { rows, error } = await listNotifications();
  const unread = rows.filter((r) => !r.read_at).length;
  return (
    <>
      <PageHeader title="Notifications" intro="Articles waiting for approval, and news about the automation. Approving or rejecting an article clears its notification.">
        {unread > 0 && <MarkReadButton label="Mark all as read" />}
      </PageHeader>
      {error ? (
        <Notice kind="error">Notifications are not in your database yet. Run migration 20261220000700_news_automation.sql in the Supabase SQL Editor. ({error})</Notice>
      ) : rows.length ? (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
          {rows.map((r) => (
            <li key={r.id} className={`flex items-start gap-4 py-4 ${r.read_at ? "opacity-60" : ""}`}>
              <Icon name={kinds[r.kind].icon} className={`mt-0.5 shrink-0 ${kinds[r.kind].cls}`} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {r.article_id ? (
                    <Link href={`/admin/articles/${r.article_id}`} className="hover:text-neon-soft">
                      {r.title}
                    </Link>
                  ) : (
                    <Link href={kinds[r.kind].href.startsWith("/admin") ? kinds[r.kind].href : `/admin/automation${kinds[r.kind].href}`} className="hover:text-neon-soft">
                      {r.title}
                    </Link>
                  )}
                </p>
                {r.body && <p className="mt-0.5 break-words text-sm text-mist">{r.body}</p>}
                <p className="mt-1 text-xs text-mist">{formatIST(r.created_at)}</p>
              </div>
              {!r.read_at && <MarkReadButton id={r.id} label="Mark as read" />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-line bg-panel p-8 text-center text-mist">No notifications yet.</p>
      )}
    </>
  );
}
