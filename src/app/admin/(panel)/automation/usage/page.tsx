import type { Metadata } from "next";
import Link from "next/link";
import { BudgetMeter, agentNames, usd } from "@/components/admin/AutomationLists";
import { DailyChart } from "@/components/admin/store/Charts";
import { getAutomationSettings, getUsage } from "@/lib/automation-data";
import type { AgentName } from "@/lib/database.types";

export const metadata: Metadata = { title: "API Usage" };

const periods = [7, 30, 90];
const n = (v: number) => v.toLocaleString("en-IN");

export default async function Page({ searchParams }: PageProps<"/admin/automation/usage">) {
  const { days: raw } = await searchParams;
  const days = periods.find((p) => String(p) === raw) ?? 30;
  const [usage, { settings }] = await Promise.all([getUsage(days), getAutomationSettings()]);
  const written = usage.stories.filter((s) => s.article_id && s.cost > 0);
  return (
    <div className="space-y-6">
      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {periods.map((p) => (
          <Link key={p} href={`?days=${p}`} aria-current={p === days ? "true" : undefined} className={`rounded-full px-3 py-1.5 text-sm ring-1 ${p === days ? "bg-neon/20 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}>
            Last {p} days
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Budget</h2>
            <Link href="/admin/automation/settings#budget" className="text-sm text-volt-soft hover:underline">
              Change
            </Link>
          </div>
          <div className="mt-4 space-y-5">
            <BudgetMeter label="Today" spent={usage.today} limit={settings.daily_budget} warn={settings.budget_warn_percent} />
            <BudgetMeter label="This month" spent={usage.month} limit={settings.monthly_budget} warn={settings.budget_warn_percent} />
          </div>
          <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-mist">Last {days} days</dt>
              <dd className="font-semibold">{usd(usage.total)}</dd>
            </div>
            {written.length > 0 && (
              <div className="flex justify-between">
                <dt className="text-mist">Average article</dt>
                <dd className="font-semibold">{usd(written.reduce((s, x) => s + x.cost, 0) / written.length)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-4 text-xs text-mist">Estimates from the number of tokens, searches and pictures and the public list prices. Your invoice can differ.</p>
        </section>
        <section className="min-w-0 rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Estimated cost per day (US$)</h2>
          <DailyChart days={usage.days.map((d) => ({ day: d.day, value: d.cost }))} unit="usd" name="Estimated cost" />
        </section>
      </div>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">By agent</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-xs text-mist">
              <tr>
                {["Agent", "Jobs", "Failed", "Tokens in", "Tokens out", "Web searches", "Pictures", "Cost"].map((h, i) => (
                  <th key={h} className={`px-4 py-3 font-semibold ${i ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {usage.agents.map((a) => (
                <tr key={a.agent} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/automation/logs?agent=${a.agent}`} className="hover:text-neon-soft">
                      {agentNames[a.agent as AgentName] ?? a.agent}
                    </Link>
                  </td>
                  {[n(a.jobs), n(a.failed), n(a.input), n(a.output), n(a.searches), n(a.images), a.cost > 0 ? usd(a.cost) : "—"].map((v, i) => (
                    <td key={i} className="px-4 py-3 text-right">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
              {!usage.agents.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-mist">
                    No jobs in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {usage.stories.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">By story</h2>
          <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5 text-sm">
            {usage.stories.map((s) => (
              <li key={s.id} className="flex items-baseline justify-between gap-4 py-3">
                <Link href={s.article_id ? `/admin/articles/${s.article_id}` : `/admin/automation/candidates/${s.id}`} className="min-w-0 hover:text-neon-soft">
                  {s.headline} {!s.article_id && <span className="text-mist">(no article)</span>}
                </Link>
                <span className="shrink-0 font-semibold tabular-nums">{usd(s.cost)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
