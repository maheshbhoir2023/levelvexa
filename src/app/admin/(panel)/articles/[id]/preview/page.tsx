import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ArticleView from "@/components/ArticleView";
import { StatusBadge } from "@/components/admin/ui";
import { getGame } from "@/data/games";
import { getAdminArticle } from "@/lib/admin-data";
import { sanitizeArticleHtml } from "@/lib/sanitize";


export const metadata: Metadata = { title: "Preview" };

/** Admin-only preview of any article (draft, pending, approved...) exactly as it will look on the site. */
export default async function PreviewPage({ params }: PageProps<"/admin/articles/[id]/preview">) {
  const { id } = await params;
  const a = await getAdminArticle(id);
  if (!a) notFound();
  const words = a.content.replace(/<[^>]*>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-10 lg:-my-10">
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-amber-300/40 bg-amber-400/15 px-4 py-3 text-sm text-amber-100 backdrop-blur sm:px-6 lg:px-10">
        <strong>Preview</strong>
        <StatusBadge status={a.deleted_at ? "deleted" : a.status} />
        <span className="text-amber-100/80">Only admins can see this page.</span>
        <span className="ml-auto flex gap-2">
          <Link href={`/admin/articles/${a.id}/edit`} className="btn btn-ghost h-9 text-sm">Edit</Link>
          <Link href={`/admin/articles/${a.id}`} className="btn btn-primary h-9 text-sm">Approval & publishing</Link>
        </span>
      </div>
      <div className="pb-16">
        <ArticleView
          preview
          related={[]}
          a={{
            slug: a.slug,
            title: a.title,
            excerpt: a.excerpt,
            category: a.category?.slug ?? "",
            categoryName: a.category?.name,
            type: a.article_type,
            author: a.author?.display_name || "LevelVexa Desk",
            date: a.published_at ?? a.scheduled_at ?? a.updated_at,
            body: [],
            html: sanitizeArticleHtml(a.content),
            image: a.featured_image,
            imageAlt: a.image_alt,
            tags: a.tags,
            readMinutes: Math.max(1, Math.round(words / 200)),
            sources: a.article_sources.map((s) => ({ label: s.source_name, url: s.source_url })),
            art: getGame(a.category?.slug ?? "")?.art ?? { variant: "grid", hue: 270 },
            status: "approved",
          }}
        />
      </div>
    </div>
  );
}
