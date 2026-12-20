"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import type { ActionResult } from "@/app/admin/actions";
import type { AdminArticleRow } from "@/lib/admin-data";
import type { ArticleStatus } from "@/lib/database.types";
import { formatIST } from "@/lib/time";
import WorkflowActions from "./WorkflowActions";
import { Notice, StatusBadge, inputCls, statusMeta } from "./ui";

/** Searchable article management table (desktop table, stacked cards on phones). */
export default function ArticleTable({
  rows,
  showStatusFilter = false,
  trash = false,
  empty = "No articles here yet.",
  idPrefix = "articles",
}: {
  rows: AdminArticleRow[];
  showStatusFilter?: boolean;
  trash?: boolean;
  empty?: string;
  idPrefix?: string;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | ArticleStatus>("all");
  const [result, setResult] = useState<ActionResult | null>(null);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (!term || `${r.title} ${r.slug} ${r.category} ${r.author} ${statusMeta[r.status].label}`.toLowerCase().includes(term)),
    );
  }, [rows, q, status]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
          <label htmlFor={`${idPrefix}-search`} className="sr-only">
            Search articles
          </label>
          <input
            id={`${idPrefix}-search`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search title, category, author or status"
            className={`${inputCls} pl-10`}
          />
        </div>
        {showStatusFilter && (
          <>
            <label htmlFor="status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="status-filter"
              value={status}
              onChange={(e) => setStatus(e.target.value as "all" | ArticleStatus)}
              className={`${inputCls} sm:w-52`}
            >
              <option value="all">All statuses</option>
              {(Object.keys(statusMeta) as (keyof typeof statusMeta)[])
                .filter((s) => s !== "deleted")
                .map((s) => (
                  <option key={s} value={s}>
                    {statusMeta[s].label}
                  </option>
                ))}
            </select>
          </>
        )}
        <p className="text-sm text-mist sm:ml-2" aria-live="polite">
          {visible.length} of {rows.length}
        </p>
      </div>

      {result && <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">{rows.length ? "No articles match your search." : empty}</div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden rounded-2xl border border-line bg-panel md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-mist">
                <tr>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Author</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">{trash ? "Deleted" : "Scheduled"}</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-panel-2/50">
                    <td className="max-w-[340px] px-4 py-3">
                      <Link href={`/admin/articles/${r.id}`} className="line-clamp-2 font-semibold hover:text-neon-soft">
                        {r.title}
                      </Link>
                      <span className="block truncate text-xs text-mist">/news/{r.slug}</span>
                      {r.status === "rejected" && r.rejection_reason && (
                        <span className="mt-1 block text-xs text-rose-300">Rejected: {r.rejection_reason}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{r.category}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={trash ? "deleted" : r.status} />
                    </td>
                    <td className="px-4 py-3">{r.author}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-mist">{formatIST(r.created_at, false)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-mist">
                      {trash ? formatIST(r.deleted_at) : r.status === "scheduled" ? formatIST(r.scheduled_at) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-block text-left">
                        <WorkflowActions id={r.id} status={r.status} slug={r.slug} deleted={trash} scheduledAt={r.scheduled_at} layout="menu" onResult={setResult} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone cards */}
          <ul className="space-y-3 md:hidden">
            {visible.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/admin/articles/${r.id}`} className="font-semibold leading-snug hover:text-neon-soft">
                    {r.title}
                  </Link>
                  <StatusBadge status={trash ? "deleted" : r.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                  <dt className="text-mist">Category</dt>
                  <dd>{r.category}</dd>
                  <dt className="text-mist">Author</dt>
                  <dd>{r.author}</dd>
                  <dt className="text-mist">Created</dt>
                  <dd>{formatIST(r.created_at, false)}</dd>
                  {r.status === "scheduled" && !trash && (
                    <>
                      <dt className="text-mist">Scheduled</dt>
                      <dd>{formatIST(r.scheduled_at)}</dd>
                    </>
                  )}
                </dl>
                <div className="mt-3">
                  <WorkflowActions id={r.id} status={r.status} slug={r.slug} deleted={trash} scheduledAt={r.scheduled_at} layout="menu" onResult={setResult} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
