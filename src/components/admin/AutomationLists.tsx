import Link from "next/link";
import type { getCandidate, listCandidates, listLogs, listRuns } from "@/lib/automation-data";
import type { AgentName, CandidateStatus } from "@/lib/database.types";
import { estimateClaudeCost } from "@/lib/news/cost";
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
  image: "Image",
  duplicate: "Duplicate check",
  approval: "Admin approval",
};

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

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">{children}</p>;
}

type Run = Awaited<ReturnType<typeof listRuns>>[number];

export function RunList({ runs }: { runs: Run[] }) {
  return (
    <ul className="divide-y divide-line/70 text-sm">
      {runs.map((r) => {
        const cost = estimateClaudeCost(r);
        return (
          <li key={r.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <div className="w-24 shrink-0">
              <JobStatus status={r.status} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="break-words">
                <span className="font-semibold">{r.task === "research" ? "Research" : "Article"}:</span>{" "}
                {r.status === "running" ? "Working..." : r.status === "failed" ? r.error : r.summary}
              </p>
              <p className="mt-0.5 text-xs text-mist">
                {formatIST(r.started_at)} · {r.trigger_source === "cron" ? "scheduled" : "started by an admin"}
                {r.input_tokens > 0 &&
                  ` · ${r.input_tokens.toLocaleString("en-IN")} tokens in, ${r.output_tokens.toLocaleString("en-IN")} out, ${r.web_searches} searches${cost !== null ? ` · about $${cost.toFixed(2)}` : ""}`}
              </p>
            </div>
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
              {s.category?.name ?? "Gaming"} · {s.source_name ?? "Source"} · published {s.published_on ? formatIST(s.published_on, false) : "date unknown"} · found {formatIST(s.created_at)}
            </p>
          </div>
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
      <table className="w-full min-w-[960px] text-left text-sm">
        <thead className="border-b border-line text-xs text-mist">
          <tr>
            {["Job ID", "Agent", "Status", "Started", "Ended", "Time", "Retries", "Result or error"].map((h) => (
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
              <td className="max-w-md px-4 py-3">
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
