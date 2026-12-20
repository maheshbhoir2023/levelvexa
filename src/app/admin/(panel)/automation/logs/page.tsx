import type { Metadata } from "next";
import Link from "next/link";
import { Empty, LogTable, agentNames, jobLabel } from "@/components/admin/AutomationLists";
import { inputCls } from "@/components/admin/ui";
import { listLogs } from "@/lib/automation-data";
import type { AgentName } from "@/lib/database.types";

export const metadata: Metadata = { title: "Automation Logs" };

export default async function Page({ searchParams }: PageProps<"/admin/automation/logs">) {
  const q = await searchParams;
  const agent = typeof q.agent === "string" && Object.hasOwn(agentNames, q.agent) ? (q.agent as AgentName) : undefined;
  const status = typeof q.status === "string" && Object.hasOwn(jobLabel, q.status) ? (q.status as keyof typeof jobLabel) : undefined;
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(q.page)) || 1));
  const { logs, more } = await listLogs({ agent, status, page });
  const link = (p: number) => `?${new URLSearchParams({ ...(agent && { agent }), ...(status && { status }), page: String(p) })}`;
  return (
    <>
      <form className="mb-4 flex flex-wrap items-end gap-3" action="/admin/automation/logs">
        <label className="text-sm font-semibold">
          Agent
          <select name="agent" defaultValue={agent ?? ""} className={`${inputCls} mt-1.5 font-normal`}>
            <option value="">All agents</option>
            {Object.entries(agentNames).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Status
          <select name="status" defaultValue={status ?? ""} className={`${inputCls} mt-1.5 font-normal`}>
            <option value="">All</option>
            {Object.entries(jobLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-ghost">Show</button>
      </form>
      {logs.length ? <LogTable logs={logs} /> : <Empty>No log entries.</Empty>}
      <div className="mt-4 flex justify-between">
        {page > 1 ? <Link href={link(page - 1)} className="btn btn-ghost">Newer</Link> : <span />}
        {more && <Link href={link(page + 1)} className="btn btn-ghost">Older</Link>}
      </div>
    </>
  );
}
