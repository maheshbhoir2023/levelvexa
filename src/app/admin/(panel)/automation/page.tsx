import type { Metadata } from "next";
import Link from "next/link";
import { PauseResume, RunNews } from "@/components/admin/AutomationControls";
import { AgentBadge, BudgetMeter, RunList, agentNames } from "@/components/admin/AutomationLists";
import { Notice } from "@/components/admin/ui";
import { getAutomationOverview, listAgents } from "@/lib/automation-data";
import { missingAutomationConfig } from "@/lib/supabase/robot";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "AI Automation Center" };

export default async function AutomationPage() {
  const [{ settings, runs, queued, report, stats, verification, cost }, agents] = await Promise.all([getAutomationOverview(), listAgents()]);
  const missing = missingAutomationConfig();

  const tiles = [
    { label: "Research runs today", value: stats.runs, href: "/research" },
    { label: "Stories found today", value: stats.researched, href: "/candidates" },
    { label: "Stories confirmed today", value: stats.verified, href: "/verification" },
    { label: "Articles written today", value: `${stats.generated} / ${settings.daily_limit}`, href: "/articles" },
    { label: "Pictures created today", value: stats.images, href: "/pictures" },
    { label: "Duplicates today", value: stats.duplicates, href: "/candidates?status=duplicate" },
    { label: "Awaiting approval", value: stats.awaiting, href: "/pending" },
    { label: "Failed jobs", value: stats.failed, href: "/failed" },
  ];
  const checks = [
    { label: "Article written", value: verification.confirmed, status: "drafted" },
    { label: "Waiting for a check", value: verification.waiting, status: "queued" },
    { label: "Needs your review", value: verification.review, status: "needs_review" },
    { label: "Rejected", value: verification.rejected, status: "rejected" },
  ];

  return (
    <div className="space-y-6">
      {missing.length > 0 && <Notice kind="info">Not ready yet. Set these environment variables, then restart the website: {missing.join(", ")}</Notice>}

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={`/admin/automation${t.href}`} className="block h-full rounded-2xl border border-line bg-panel p-4 hover:border-neon/50">
              <span className="font-display text-3xl font-bold">{t.value}</span>
              <span className="mt-1 block text-sm text-mist">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Controls</h2>
          <p className="mb-4 mt-1 text-sm text-mist">
            {settings.enabled
              ? `The daily schedule is on: research from ${settings.research_time.slice(0, 5)} IST, writing from ${settings.writing_time.slice(0, 5)} IST.`
              : "The daily schedule is paused. You can still start it yourself."}
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <RunNews running={runs.some((r) => r.status === "running")} queued={queued} />
            <PauseResume enabled={settings.enabled} />
          </div>
          {report && (
            <div className="mt-5 border-t border-line pt-4 text-sm">
              <h3 className="font-semibold">{report.title}</h3>
              <p className="mt-1 break-words text-mist">{report.body}</p>
              <p className="mt-1 text-xs text-mist">{formatIST(report.created_at)}</p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Estimated AI cost</h2>
            <Link href="/admin/automation/usage" className="text-sm text-volt-soft hover:underline">
              View API usage
            </Link>
          </div>
          <div className="mt-4 space-y-5">
            <BudgetMeter label="Today" spent={cost.today} limit={settings.daily_budget} warn={settings.budget_warn_percent} />
            <BudgetMeter label="This month" spent={cost.month} limit={settings.monthly_budget} warn={settings.budget_warn_percent} />
          </div>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Agents</h2>
          <ul className="mt-3 grid gap-x-8 text-sm sm:grid-cols-2">
            {agents.map((a) => (
              <li key={a.name}>
                <Link href="/admin/automation/agents" className="flex items-center justify-between gap-3 border-b border-line/70 py-2.5 hover:text-neon-soft">
                  {agentNames[a.name]}
                  <AgentBadge status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Stories today</h2>
          <dl className="mt-3 divide-y divide-line/70 text-sm">
            {checks.map((c) => (
              <div key={c.label} className="flex items-center justify-between py-2.5">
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
        <h2 className="font-display text-lg font-bold">Latest jobs</h2>
        {runs.length ? <RunList runs={runs} /> : <p className="mt-3 text-sm text-mist">No jobs yet. Use “Start automation now” to begin.</p>}
      </section>
    </div>
  );
}
