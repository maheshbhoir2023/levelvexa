import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { AdviceButtons, RunGrowth } from "@/components/admin/growth/GrowthControls";
import { Panel, Pill } from "@/components/admin/growth/parts";
import { listAdvice, listGrowthReports } from "@/lib/growth/admin-data";
import type { GrowthArea } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "AI Growth Assistant" };

const AREA: Record<GrowthArea, string> = { seo: "SEO", content: "Article topics", social: "Social media", newsletter: "Newsletter", affiliate: "Affiliate products", traffic: "Traffic" };
const evidence = z.array(z.object({ label: z.string(), value: z.string(), source: z.string() })).catch([]);
const REPORT = { daily: "Daily summary", weekly: "Weekly growth report", monthly: "Monthly report" };

export default async function Page({ searchParams }: PageProps<"/admin/growth/assistant">) {
  const { area } = await searchParams;
  const [all, reports] = await Promise.all([listAdvice(), listGrowthReports()]);
  const chosen = typeof area === "string" && Object.hasOwn(AREA, area) ? (area as GrowthArea) : null;
  const advice = all.filter((a) => !chosen || a.area === chosen);
  return (
    <div className="space-y-6">
      <Panel title="How it works" intro="After each weekly and monthly report the assistant looks at your measured numbers. Every piece of advice shows its evidence. Advice without evidence is thrown away. It cannot spend money, post or send anything.">
        <RunGrowth />
      </Panel>
      <nav aria-label="Filter advice" className="flex flex-wrap gap-2">
        {[["", "All"], ...Object.entries(AREA)].map(([k, label]) => (
          <Link key={k} href={k ? `?area=${k}` : "?"} aria-current={(chosen ?? "") === k ? "true" : undefined} className={`flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ring-1 ${(chosen ?? "") === k ? "bg-neon/25 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {advice.length ? (
        <ul className="grid gap-4 xl:grid-cols-2">
          {advice.map((a) => (
            <li key={a.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-5">
              <p className="flex flex-wrap gap-2">
                <Pill tone="blue">{AREA[a.area]}</Pill>
                <Pill tone="grey">{a.source === "ai" ? "AI" : "Automatic check"}</Pill>
                {a.status === "accepted" && <Pill tone="green">Accepted</Pill>}
              </p>
              <h2 className="mt-3 break-words font-display text-lg font-bold">{a.title}</h2>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/90">{a.detail}</p>
              <h3 className="mt-4 text-sm font-semibold">Evidence</h3>
              <ul className="mt-1 space-y-1 text-sm text-mist">
                {evidence.parse(a.evidence).map((e, i) => (
                  <li key={i} className="break-words">
                    {e.label}: <span className="text-ink">{e.value}</span>{" "}
                    {/^https:\/\//.test(e.source) ? (
                      <a href={e.source} target="_blank" rel="noopener noreferrer nofollow" className="text-volt-soft hover:underline">
                        Source
                      </a>
                    ) : (
                      <span className="text-xs">({e.source})</span>
                    )}
                  </li>
                ))}
              </ul>
              {a.article && (
                <Link href={`/admin/articles/${a.article.id}`} className="mt-3 text-sm text-volt-soft hover:underline">
                  Open article: {a.article.title}
                </Link>
              )}
              <div className="mt-auto pt-4">
                <AdviceButtons id={a.id} status={a.status} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No open advice. The assistant needs measured numbers first.</p>
      )}
      <Panel title="Reports" id="reports">
        {reports.length ? (
          <ul className="divide-y divide-line/70">
            {reports.map((r) => (
              <li key={r.id} className="py-3">
                <details>
                  <summary className="cursor-pointer font-medium hover:text-neon-soft">
                    {REPORT[r.kind]}, {r.period_start === r.period_end ? r.period_start : `${r.period_start} to ${r.period_end}`}
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-sm">{r.summary}</p>
                  <p className="mt-2 text-xs text-mist">Made {formatIST(r.created_at)}</p>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-mist">No reports yet.</p>
        )}
      </Panel>
    </div>
  );
}
