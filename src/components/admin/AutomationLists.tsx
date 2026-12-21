import Link from "next/link";
import type { AgentStatus, getCandidate, listCandidates, listLogs, listRuns } from "@/lib/automation-data";
import type { AgentName, CandidateStatus } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const storyStatus: Record<CandidateStatus, { label: string; cls: string }> = {
  queued: { label: "Waiting", cls: "bg-white/5 text-mist ring-line" },
  processing: { label: "In progress", cls: "bg-volt/15 text-volt-soft ring-volt/40" },
  drafted: { label: "Article written", cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40" },
  needs_review: { label: "Needs review", cls: "bg-amber-400/10 text-amber-200 ring-amber-300/40" },
  duplicate: { label: "Duplicate", cls: "bg-white/5 text-mist ring-line" },
  rejected: { label: "Rejected", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/40" },
  failed: { label: "Failed", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/40" },
  expired: { label: "Too old", cls: "bg-white/5 text-mist ring-line" },
};

export const agentNames: Record<AgentName, string> = {
  research: "Research",
  verification: "Source verification",
  writing: "Writing",
  seo: "SEO",
  image: "Image",
  duplicate: "Duplicate check",
  approval: "Admin approval",
  scheduling: "Scheduling",
  monitoring: "Monitoring",
  growth: "Growth advice",
  social: "Social posts",
  newsletter: "Newsletter",
};

/** Estimated cost in US dollars */
export const usd = (v: number) => (v > 0 && v < 0.01 ? "under $0.01" : `$${v.toFixed(2)}`);

export function Confidence({ value }: { value: number | null }) {
  if (value === null) return null;
  const [label, cls] = value >= 80 ? ["High", "text-emerald-300 ring-emerald-300/40 bg-emerald-400/10"] : value >= 60 ? ["Medium", "text-volt-soft ring-volt/40 bg-volt/15"] : ["Low", "text-amber-200 ring-amber-300/40 bg-amber-400/10"];
  return (
    <span className={`w-fit shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${cls}`}>
      {label} confidence, {value}/100
    </span>
  );
}

export function StoryBadge({ status }: { status: CandidateStatus }) {
  const m = storyStatus[status];
  return <span className={`w-fit shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${m.cls}`}>{m.label}</span>;
}

const jobColor = { running: "bg-volt animate-pulse", ok: "bg-emerald-400", failed: "bg-rose-400" };
export const jobLabel = { running: "Running", ok: "Done", failed: "Failed" };

export function JobStatus({ status }: { status: keyof typeof jobLabel }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`size-2 shrink-0 rounded-full ${jobColor[status]}`} aria-hidden />
      {jobLabel[status]}
    </span>
  );
}

const agentStatus: Record<AgentStatus, { label: string; dot: string }> = {
  active: { label: "Active", dot: "bg-emerald-400" },
  idle: { label: "Idle", dot: "bg-volt" },
  failed: { label: "Failed", dot: "bg-rose-400" },
  paused: { label: "Paused", dot: "bg-amber-300" },
};

export function AgentBadge({ status }: { status: AgentStatus }) {
  const s = agentStatus[status];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold">
      <span className={`size-2 shrink-0 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

/** Spent money against a limit. The amount is always written out. */
export function BudgetMeter({ label, spent, limit, warn }: { label: string; spent: number; limit: number; warn: number }) {
  const share = Math.min(1, spent / limit);
  const state = spent >= limit ? "Limit reached. New jobs wait." : share * 100 >= warn ? "Close to the limit" : null;
  return (
    <div className="text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-mist">{label}</span>
        <span className="font-semibold">
          {usd(spent)} <span className="font-normal text-mist">of ${limit % 1 ? limit.toFixed(2) : limit}</span>
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${spent >= limit ? "bg-rose-400" : state ? "bg-amber-300" : "bg-volt"}`} style={{ width: `${share * 100}%` }} />
      </div>
      {state && <p className={`mt-1.5 ${spent >= limit ? "text-rose-300" : "text-amber-200"}`}>{state}</p>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">{children}</p>;
}

type Run = Awaited<ReturnType<typeof listRuns>>[number];

const taskNames: Record<Run["task"], string> = { research: "Research", process: "Article", growth: "Daily growth job", social: "Social publishing", newsletter: "Newsletter" };

export function RunList({ runs, actions }: { runs: Run[]; actions?: (r: Run) => React.ReactNode }) {
  return (
    <ul className="divide-y divide-line/70 text-sm">
      {runs.map((r) => {
        return (
          <li key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <div className="w-24 shrink-0">
              <JobStatus status={r.status} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="break-words">
                <span className="font-semibold">{taskNames[r.task]}:</span>{" "}
                {r.status === "running" ? "Working..." : r.status === "failed" ? r.error : r.summary}
              </p>
              <p className="mt-0.5 text-xs text-mist">
                {formatIST(r.started_at)} · {r.trigger_source === "cron" ? "scheduled" : "started by an admin"}
                {r.input_tokens > 0 &&
                  ` · ${r.input_tokens.toLocaleString("en-IN")} tokens in, ${r.output_tokens.toLocaleString("en-IN")} out, ${r.web_searches} searches`}
                {r.cost_usd > 0 && ` · about ${usd(r.cost_usd)}`}
              </p>
              <p className="mt-0.5 text-xs text-mist">
                Job <span className="font-mono">{r.id.slice(0, 8)}</span>
              </p>
            </div>
            {actions?.(r)}
          </li>
        );
      })}
    </ul>
  );
}

type Story = Awaited<ReturnType<typeof listCandidates>>[number];

export function StoryList({ stories, actions }: { stories: Story[]; actions?: (s: Story) => React.ReactNode }) {
  return (
    <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
      {stories.map((s) => (
        <li key={s.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:gap-4">
          <div className="w-32 shrink-0">
            <StoryBadge status={s.status} />
          </div>
          <div className="min-w-0 flex-1">
            <Link href={`/admin/automation/candidates/${s.id}`} className="font-medium hover:text-neon-soft">
              {s.headline}
            </Link>
            {s.reason && <p className="mt-0.5 line-clamp-3 break-words text-sm text-mist">{s.reason}</p>}
            <p className="mt-0.5 text-xs text-mist">
              {s.category?.name ?? "Gaming"} · {s.source_name ?? "Source"} · published{" "}
              {s.published_on ? formatIST(s.published_on, false) : "date unknown"} · found {formatIST(s.created_at)}
            </p>
          </div>
          <Confidence value={s.confidence} />
          {actions?.(s)}
        </li>
      ))}
    </ul>
  );
}

const seconds = (a: string, b: string | null) => (b ? `${Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 1000))} s` : "—");

type Log = Omit<NonNullable<Awaited<ReturnType<typeof getCandidate>>>["steps"][number], never> &
  Partial<Pick<Awaited<ReturnType<typeof listLogs>>["logs"][number], "candidate" | "article">>;

export function LogTable({ logs }: { logs: Log[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="w-full min-w-[1240px] text-left text-sm">
        <thead className="border-b border-line text-xs text-mist">
          <tr>
            {["Job ID", "Agent", "Status", "Started", "Ended", "Time", "Retries", "Cost", "Result or error"].map((h) => (
              <th key={h} className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id} className="border-b border-line/60 align-top last:border-0">
              <td className="px-4 py-3 font-mono text-xs" title={l.id}>
                {l.id.slice(0, 8)}
              </td>
              <td className="whitespace-nowrap px-4 py-3">{agentNames[l.agent]}</td>
              <td className="px-4 py-3">
                <JobStatus status={l.status} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-mist">{formatIST(l.started_at)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-mist">{formatIST(l.finished_at)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-mist">{seconds(l.started_at, l.finished_at)}</td>
              <td className="px-4 py-3">{l.retry_count}</td>
              <td className="whitespace-nowrap px-4 py-3 text-mist">{l.cost_usd > 0 ? usd(l.cost_usd) : "—"}</td>
              <td className="min-w-80 max-w-md px-4 py-3">
                {l.candidate && l.candidate_id && (
                  <Link href={`/admin/automation/candidates/${l.candidate_id}`} className="font-medium hover:text-neon-soft">
                    {l.candidate.headline}
                  </Link>
                )}
                <p className={`break-words ${l.status === "failed" ? "text-rose-300" : "text-mist"}`}>{l.error ?? l.detail}</p>
                {l.article_id && (
                  <Link href={`/admin/articles/${l.article_id}`} className="text-xs text-volt-soft hover:underline">
                    Article {l.article_id.slice(0, 8)}
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
