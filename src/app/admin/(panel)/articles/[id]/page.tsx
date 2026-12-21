import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/Icon";
import { RetryImage } from "@/components/admin/AutomationControls";
import { LogTable, usd } from "@/components/admin/AutomationLists";
import { PreparePosts } from "@/components/admin/growth/GrowthControls";
import FactCheck from "@/components/admin/FactCheck";
import PageHeader from "@/components/admin/PageHeader";
import WorkflowActions from "@/components/admin/WorkflowActions";
import { StatusBadge } from "@/components/admin/ui";
import { getAdminArticle, getPublishLog, getRevisions } from "@/lib/admin-data";
import { getArticleAutomation, getFactCheck, hasMissingPicture } from "@/lib/automation-data";
import { imageInfoSchema } from "@/lib/news/images";
import { htmlToText, sanitizeArticleHtml } from "@/lib/sanitize";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Article" };

/** Creating a missing picture can take a few minutes (seconds). */
export const maxDuration = 300;

const steps = [
  { key: "draft", label: "Draft" },
  { key: "pending_approval", label: "Pending approval" },
  { key: "approved", label: "Approved" },
  { key: "published", label: "Published" },
] as const;

export default async function ArticleDetailPage({ params }: PageProps<"/admin/articles/[id]">) {
  const { id } = await params;
  const a = await getAdminArticle(id);
  if (!a) notFound();
  const [revisions, log, factCheck, noPicture, agents] = await Promise.all([
    getRevisions(a.id),
    getPublishLog(a.id, 20),
    getFactCheck(a.id),
    hasMissingPicture(a.id),
    getArticleAutomation(a.id),
  ]);

  const order = ["draft", "pending_approval", "approved", "published"];
  const at = a.status === "rejected" ? 1 : a.status === "scheduled" ? 2 : order.indexOf(a.status);

  const picture = imageInfoSchema.safeParse(a.image_info).data;

  const meta: [string, React.ReactNode][] = [
    ["Category", a.category?.name ?? "—"],
    ["Type", a.article_type],
    ["Tags", a.tags?.length ? a.tags.join(", ") : "—"],
    ["Reading time", `${Math.max(1, Math.round(htmlToText(a.content).split(" ").length / 200))} min`],
    ["Author", a.author?.display_name || a.author?.email || "—"],
    ["Created", formatIST(a.created_at)],
    ["Last updated", formatIST(a.updated_at)],
    ["Approved", a.approved_at ? `${formatIST(a.approved_at)} by ${a.approver?.display_name || a.approver?.email || "admin"}` : "—"],
    ["Scheduled for", a.scheduled_at ? formatIST(a.scheduled_at) : "—"],
    ["Published", a.published_at ? formatIST(a.published_at) : "—"],
    ["URL", `/news/${a.slug}`],
  ];

  return (
    <>
      <PageHeader title={a.title} intro={a.excerpt || undefined} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-bold">Workflow</h2>
              <StatusBadge status={a.deleted_at ? "deleted" : a.status} />
            </div>
            <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Approval progress">
              {steps.map((s, i) => (
                <li key={s.key} className="text-center">
                  <div className={`h-1.5 rounded-full ${i <= at && !a.deleted_at ? "bg-gradient-to-r from-neon to-volt" : "bg-line"}`} />
                  <span className={`mt-2 block text-xs ${i <= at ? "text-ink" : "text-mist"}`}>{s.label}</span>
                </li>
              ))}
            </ol>
            {a.status === "rejected" && a.rejection_reason && (
              <p className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-100">
                <strong>Rejected:</strong> {a.rejection_reason}
              </p>
            )}
            {a.status === "scheduled" && (
              <p className="mt-4 flex items-center gap-2 text-sm text-neon-soft">
                <Icon name="calendar" size={16} /> Publishes automatically at {formatIST(a.scheduled_at)}
              </p>
            )}
            {a.status === "published" && !a.deleted_at && (
              <div className="mt-4 border-t border-line pt-4">
                <PreparePosts articleId={a.id} />
              </div>
            )}
            {noPicture && (
              <div className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-sm text-amber-100">
                <p className="mb-3">This draft has no picture, because creating it failed.</p>
                <RetryImage articleId={a.id} />
              </div>
            )}
            <div className="mt-5">
              <WorkflowActions id={a.id} status={a.status} slug={a.slug} deleted={!!a.deleted_at} scheduledAt={a.scheduled_at} />
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Content</h2>
              <Link href={`/admin/articles/${a.id}/preview`} target="_blank" className="text-sm text-volt-soft hover:underline">
                Open full preview
              </Link>
            </div>
            <div className="mt-4 max-h-[480px] overflow-y-auto rounded-xl border border-line bg-void/50 p-4">
              <div className="article-body text-[15px]" dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(a.content) || "<p><em>No content yet.</em></p>" }} />
            </div>
            <h3 className="mt-5 font-semibold">Sources</h3>
            {a.article_sources.length ? (
              <ul className="mt-2 space-y-1 text-sm">
                {a.article_sources.map((s) => (
                  <li key={s.id}>
                    <a href={s.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-volt-soft hover:underline">
                      {s.source_name}
                    </a>{" "}
                    <span className="text-mist">({s.source_url})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-mist">No sources yet.</p>
            )}
          </section>

          {factCheck && <FactCheck data={factCheck} />}

          {agents?.seo && agents.seo.keywords.length + agents.seo.internal_links.length + agents.seo.notes.length > 0 && (
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="font-display text-lg font-bold">SEO suggestions</h2>
              <p className="mt-1 text-sm text-mist">Ideas from the SEO agent, without search-volume data. Add the ones you like with Edit.</p>
              {agents.seo.keywords.length > 0 && (
                <>
                  <h3 className="mt-4 font-semibold">Keyword ideas</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {agents.seo.keywords.map((k) => (
                      <li key={k.phrase}>
                        {k.phrase} <span className="text-mist">{k.reason}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {agents.seo.internal_links.length > 0 && (
                <>
                  <h3 className="mt-4 font-semibold">Links to your own pages</h3>
                  <ul className="mt-2 space-y-1 text-sm">
                    {agents.seo.internal_links.map((l) => (
                      <li key={l.path}>
                        <Link href={l.path} target="_blank" className="text-volt-soft hover:underline">
                          {l.title}
                        </Link>{" "}
                        <span className="text-mist">
                          ({l.path}) {l.reason}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {agents.seo.notes.length > 0 && (
                <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-mist">
                  {agents.seo.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {agents && (
            <section>
              <h2 className="font-display text-lg font-bold">Agent history</h2>
              <p className="mb-3 mt-1 text-sm text-mist">
                Found {formatIST(agents.found)}
                {agents.drafted && ` · written ${formatIST(agents.drafted)}`}
                {agents.cost > 0 && ` · estimated cost ${usd(agents.cost)}`}
              </p>
              <LogTable logs={agents.steps} />
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-display text-lg font-bold">Details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {meta.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                  <dt className="text-mist">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm">
              <span className="text-mist">SEO title:</span> {a.seo_title || <em className="text-mist">uses article title</em>}
            </p>
            <p className="mt-1 text-sm">
              <span className="text-mist">Meta description:</span> {a.meta_description || <em className="text-mist">uses short description</em>}
            </p>
          </section>

          {picture && (
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="font-display text-lg font-bold">Picture</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {[
                  ["Made with", picture.provider === "artwork" ? "Built-in artwork" : picture.provider === "upload" ? "Uploaded by an admin" : `AI (${picture.provider}, ${picture.model})`],
                  ["Shows", a.image_alt ?? "—"],
                  ["Prompt", picture.prompt],
                  ["Size", `${picture.width} × ${picture.height}, ${Math.round(picture.bytes / 1024)} KB`],
                  ["Created", formatIST(picture.created_at)],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                    <dt className="text-mist">{k}</dt>
                    <dd className="min-w-0 break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {log.length > 0 && (
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="font-display text-lg font-bold">Publish log</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {log.map((l) => (
                  <li key={l.id} className="flex gap-2">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${l.success ? "bg-emerald-400" : "bg-rose-400"}`} aria-hidden />
                    <span>
                      {l.success ? "Published" : `Failed: ${l.error}`} <span className="text-mist">· {l.trigger_source} · {formatIST(l.ran_at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-display text-lg font-bold">Revision history</h2>
            <ol className="mt-3 space-y-3 border-l border-line pl-4">
              {revisions.map((r) => (
                <li key={r.id} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-neon ring-4 ring-panel" aria-hidden />
                  <p>{r.revision_note}</p>
                  <p className="text-xs text-mist">
                    {r.editor?.display_name || r.editor?.email || "Scheduler"} · {formatIST(r.created_at)}
                  </p>
                  {r.previous_content !== null && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-volt-soft">Show previous version</summary>
                      <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-line bg-void/50 p-3">
                        {r.previous_title && <p className="mb-2 font-semibold">{r.previous_title}</p>}
                        <div className="article-body text-[13px]" dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(r.previous_content) }} />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}
