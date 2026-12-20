import type { Metadata } from "next";
import Link from "next/link";
import { PauseResume, RunNews } from "@/components/admin/AutomationControls";
import { RunList } from "@/components/admin/AutomationLists";
import { Notice } from "@/components/admin/ui";
import { getAutomationOverview } from "@/lib/automation-data";
import { missingAutomationConfig } from "@/lib/supabase/robot";

export const metadata: Metadata = { title: "AI News Automation" };

export default async function AutomationPage() {
  const { settings, runs, queued, stats, verification, monthCost } = await getAutomationOverview();
  const missing = missingAutomationConfig();

  const tiles = [
    { label: "Stories found today", value: stats.researched, href: "/candidates" },
    { label: "Articles written today", value: `${stats.generated} / ${settings.daily_limit}`, href: "/articles" },
    { label: "Awaiting approval", value: stats.awaiting, href: "/pending" },
    { label: "Duplicates today", value: stats.duplicates, href: "/candidates?status=duplicate" },
    { label: "Failed jobs", value: stats.failed, href: "/failed" },
  ];
  const checks = [
    { label: "Confirmed today", value: verification.confirmed, status: "drafted" },
    { label: "Waiting for a check", value: verification.waiting, status: "queued" },
    { label: "Needs your review", value: verification.review, status: "needs_review" },
    { label: "Rejected today", value: verification.rejected, status: "rejected" },
  ];

  return (
    <div className="space-y-6">
      {missing.length > 0 && <Notice kind="info">Not ready yet. Set these environment variables, then restart the website: {missing.join(", ")}</Notice>}

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={`/admin/automation${t.href}`} className="block h-full rounded-2xl border border-line bg-panel p-4 hover:border-neon/50">
              <span className="font-display text-3xl font-bold">{t.value}</span>
              <span className="mt-1 block text-sm text-mist">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Controls</h2>
          <p className="mb-4 mt-1 text-sm text-mist">
            {settings.enabled ? "The daily schedule is on: research starts at 8:00 AM IST." : "The daily schedule is paused. You can still run it yourself."}
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <RunNews running={runs.some((r) => r.status === "running")} queued={queued} />
            <PauseResume enabled={settings.enabled} />
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Source verification</h2>
          <dl className="mt-3 divide-y divide-line/70 text-sm">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between py-2">
                <dt>
                  <Link href={`/admin/automation/candidates?status=${c.status}`} className="text-mist hover:text-white">
                    {c.label}
                  </Link>
                </dt>
                <dd className="font-semibold">{c.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Latest jobs</h2>
          {monthCost !== null && <p className="text-sm text-mist">Claude cost in the last 30 days: about ${monthCost.toFixed(2)}</p>}
        </div>
        {runs.length ? <RunList runs={runs} /> : <p className="mt-3 text-sm text-mist">No jobs yet. Use “Run automation” to begin.</p>}
      </section>
    </div>
  );
}
