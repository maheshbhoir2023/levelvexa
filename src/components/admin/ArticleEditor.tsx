"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { articleWorkflow, saveArticle, type ActionResult } from "@/app/admin/actions";
import type { ArticleKind, ArticleStatus } from "@/lib/database.types";
import { ARTICLE_TYPES, type FieldErrors, draftSchema, slugify, submitSchema, toFieldErrors } from "@/lib/validation";
import ImageUpload from "./ImageUpload";
import RichTextEditor from "./RichTextEditor";
import { Field, Modal, Notice, StatusBadge, inputCls } from "./ui";

export type EditorArticle = {
  id: string;
  status: ArticleStatus;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image: string | null;
  category_id: string;
  article_type: ArticleKind;
  seo_title: string | null;
  meta_description: string | null;
  rejection_reason: string | null;
  sources: { name: string; url: string }[];
};

type Form = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  featured_image: string;
  category_id: string;
  article_type: ArticleKind;
  seo_title: string;
  meta_description: string;
  sources: { name: string; url: string }[];
};

const typeNames: Record<ArticleKind, string> = { news: "News", guide: "Guide", review: "Review", esports: "Esports" };

export default function ArticleEditor({ categories, article }: { categories: { id: string; name: string }[]; article?: EditorArticle }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const initial: Form = useMemo(
    () => ({
      title: article?.title ?? "",
      slug: article?.slug ?? "",
      excerpt: article?.excerpt ?? "",
      content: article?.content ?? "",
      featured_image: article?.featured_image ?? "",
      category_id: article?.category_id ?? "",
      article_type: article?.article_type ?? "news",
      seo_title: article?.seo_title ?? "",
      meta_description: article?.meta_description ?? "",
      sources: article?.sources.length ? article.sources : [{ name: "", url: "" }],
    }),
    [article],
  );
  const [f, setF] = useState<Form>(initial);
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<ActionResult | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((prev) => ({ ...prev, [k]: v, ...(k === "title" && !slugTouched ? { slug: slugify(String(v)) } : {}) }));
    setErrors((e) => ({ ...e, [k]: undefined, ...(k === "title" && !slugTouched ? { slug: undefined } : {}) }));
  };

  const status = article?.status;
  const canSubmit = !article || status === "draft" || status === "rejected";
  const isLive = status === "published" || status === "scheduled" || status === "approved";

  function payload() {
    return { ...f, id: article?.id, sources: f.sources.filter((s) => s.name.trim() || s.url.trim()) };
  }

  function save(intent: "draft" | "submit", then?: (id: string) => void) {
    const data = payload();
    const check = (intent === "submit" ? submitSchema : draftSchema).safeParse(data);
    if (!check.success) {
      setErrors(toFieldErrors(check.error));
      setResult({ ok: false, error: "Please fix the highlighted fields." });
      return;
    }
    start(async () => {
      const r = await saveArticle(data, intent);
      setResult(r);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        return;
      }
      setErrors({});
      if (then && r.id) then(r.id);
      else if (!article && r.id) router.replace(`/admin/articles/${r.id}/edit`);
      else router.refresh();
    });
  }

  function saveAndPreview() {
    const w = window.open("about:blank", "_blank");
    save("draft", (id) => {
      if (w) w.location.href = `/admin/articles/${id}/preview`;
      if (!article) router.replace(`/admin/articles/${id}/edit`);
      else router.refresh();
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Main column */}
      <div className="space-y-5">
        {status === "rejected" && article?.rejection_reason && (
          <Notice kind="error">
            <strong>Rejected:</strong> {article.rejection_reason}. Update the article and re-submit it for approval.
          </Notice>
        )}
        {isLive && (
          <Notice kind="info">
            This article is {status === "published" ? "live on the website" : status}. Saved changes apply right away and are recorded in the revision history.
          </Notice>
        )}

        <Field label="Article title" htmlFor="title" error={errors.title} counter={{ value: f.title.length, max: 160 }}>
          <input
            id="title"
            value={f.title}
            onChange={(e) => set("title", e.target.value)}
            aria-invalid={!!errors.title}
            className={`${inputCls} font-display text-xl font-semibold`}
            placeholder="A clear, accurate headline"
          />
        </Field>

        <Field
          label="URL slug"
          htmlFor="slug"
          error={errors.slug}
          hint={status === "published" ? "Changing the slug of a live article breaks existing links." : `levelvexa.com/news/${f.slug || "your-article-slug"}`}
        >
          <div className="flex gap-2">
            <input
              id="slug"
              value={f.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value.toLowerCase());
              }}
              aria-invalid={!!errors.slug}
              className={inputCls}
              placeholder="your-article-slug"
            />
            <button
              type="button"
              onClick={() => {
                setSlugTouched(false);
                set("slug", slugify(f.title));
              }}
              className="btn btn-ghost shrink-0 text-sm"
            >
              From title
            </button>
          </div>
        </Field>

        <Field label="Short description" htmlFor="excerpt" error={errors.excerpt} counter={{ value: f.excerpt.length, max: 300 }}>
          <textarea
            id="excerpt"
            rows={3}
            value={f.excerpt}
            onChange={(e) => set("excerpt", e.target.value)}
            aria-invalid={!!errors.excerpt}
            className={inputCls}
            placeholder="One or two sentences shown on cards and in search results."
          />
        </Field>

        <div>
          <p className="mb-1.5 text-sm font-semibold" id="content-label">
            Article content
          </p>
          <RichTextEditor value={f.content} onChange={(html) => set("content", html)} invalid={!!errors.content} describedBy={errors.content ? "content-error" : undefined} />
          {errors.content && (
            <p id="content-error" className="mt-1.5 text-sm text-rose-300">
              {errors.content}
            </p>
          )}
        </div>

        <fieldset className="rounded-2xl border border-line bg-panel p-5">
          <legend className="px-1 font-display text-lg font-bold">Sources</legend>
          <p className="text-sm text-mist">Link the official or original sources. At least one is required before submitting.</p>
          <div className="mt-4 space-y-3">
            {f.sources.map((s, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                <div>
                  <label htmlFor={`src-name-${i}`} className="sr-only">
                    Source name {i + 1}
                  </label>
                  <input
                    id={`src-name-${i}`}
                    value={s.name}
                    onChange={(e) => set("sources", f.sources.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    placeholder="Source name, e.g. Official blog"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor={`src-url-${i}`} className="sr-only">
                    Source URL {i + 1}
                  </label>
                  <input
                    id={`src-url-${i}`}
                    type="url"
                    value={s.url}
                    onChange={(e) => set("sources", f.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                    placeholder="https://..."
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => set("sources", f.sources.length > 1 ? f.sources.filter((_, j) => j !== i) : [{ name: "", url: "" }])}
                  className="grid size-11 place-items-center rounded-xl text-mist ring-1 ring-line hover:text-rose-300 hover:ring-rose-400"
                  aria-label={`Remove source ${i + 1}`}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
          {errors.sources && <p className="mt-2 text-sm text-rose-300">{errors.sources}</p>}
          {f.sources.length < 5 && (
            <button type="button" onClick={() => set("sources", [...f.sources, { name: "", url: "" }])} className="btn btn-ghost mt-3 h-10 text-sm">
              <Icon name="plus" size={16} /> Add source
            </button>
          )}
        </fieldset>
      </div>

      {/* Side column */}
      <aside className="space-y-5 xl:sticky xl:top-6 xl:self-start">
        <div className="rounded-2xl border border-line bg-panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Publish</h2>
            {status ? <StatusBadge status={status} /> : <span className="text-xs text-mist">New article</span>}
          </div>
          <p className="mt-2 text-xs text-mist">{dirty ? "You have unsaved changes." : "All changes saved."}</p>
          <div className="mt-4 grid gap-2">
            {canSubmit && (
              <button type="button" onClick={() => save("submit")} disabled={pending} className="btn btn-primary">
                <Icon name="send" size={16} /> {status === "rejected" ? "Save & re-submit" : "Submit for approval"}
              </button>
            )}
            <button type="button" onClick={() => save("draft")} disabled={pending} className="btn btn-ghost">
              {pending ? "Saving..." : canSubmit ? "Save draft" : "Save changes"}
            </button>
            <button type="button" onClick={saveAndPreview} disabled={pending} className="btn btn-ghost">
              <Icon name="eye" size={16} /> Save & preview
            </button>
            {article && (
              <>
                <Link href={`/admin/articles/${article.id}`} className="btn btn-ghost">
                  Approval & publishing
                </Link>
                <button type="button" onClick={() => setConfirmDelete(true)} disabled={pending} className="btn text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
                  <Icon name="trash" size={16} /> Delete
                </button>
              </>
            )}
          </div>
          {result && (
            <div className="mt-3">
              <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>
            </div>
          )}
          <p className="mt-4 text-xs text-mist">Submitting does not publish. An admin must approve the article, then publish or schedule it.</p>
        </div>

        <div className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <Field label="Game category" htmlFor="category" error={errors.category_id}>
            <select id="category" value={f.category_id} onChange={(e) => set("category_id", e.target.value)} aria-invalid={!!errors.category_id} className={inputCls}>
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Article type" htmlFor="type">
            <select id="type" value={f.article_type} onChange={(e) => set("article_type", e.target.value as ArticleKind)} className={inputCls}>
              {ARTICLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {typeNames[t]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Featured image</h2>
          <ImageUpload value={f.featured_image} onChange={(url) => set("featured_image", url)} error={errors.featured_image} />
        </div>

        <div className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">SEO</h2>
          <Field label="SEO title" htmlFor="seo-title" error={errors.seo_title} hint="Leave empty to use the article title." counter={{ value: f.seo_title.length, max: 70 }}>
            <input id="seo-title" value={f.seo_title} onChange={(e) => set("seo_title", e.target.value)} aria-invalid={!!errors.seo_title} className={inputCls} />
          </Field>
          <Field
            label="Meta description"
            htmlFor="meta-description"
            error={errors.meta_description}
            hint="Leave empty to use the short description."
            counter={{ value: f.meta_description.length, max: 170 }}
          >
            <textarea
              id="meta-description"
              rows={3}
              value={f.meta_description}
              onChange={(e) => set("meta_description", e.target.value)}
              aria-invalid={!!errors.meta_description}
              className={inputCls}
            />
          </Field>
          <div className="rounded-xl bg-void/60 p-3 text-sm">
            <p className="text-xs text-mist">Search preview</p>
            <p className="mt-1 truncate text-volt-soft">{f.seo_title || f.title || "Article title"} | LevelVexa</p>
            <p className="truncate text-xs text-emerald-300">levelvexa.com/news/{f.slug || "slug"}</p>
            <p className="line-clamp-2 text-xs text-mist">{f.meta_description || f.excerpt || "Short description"}</p>
          </div>
        </div>
      </aside>

      {article && (
        <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Move to trash?">
          <p className="text-mist">The article is hidden everywhere and moved to Trash. Revision history is kept and you can restore it as a draft.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setConfirmDelete(false)} className="btn btn-ghost">
              Cancel
            </button>
            <button
              onClick={() =>
                start(async () => {
                  const r = await articleWorkflow(article.id, { type: "delete" });
                  setResult(r);
                  setConfirmDelete(false);
                  if (r.ok) router.push("/admin/trash");
                })
              }
              disabled={pending}
              className="btn text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10"
            >
              Move to trash
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
