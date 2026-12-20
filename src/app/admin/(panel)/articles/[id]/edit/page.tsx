import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ArticleEditor from "@/components/admin/ArticleEditor";
import PageHeader from "@/components/admin/PageHeader";
import { getAdminArticle, listCategories } from "@/lib/admin-data";


export const metadata: Metadata = { title: "Edit Article" };

export default async function EditArticlePage({ params }: PageProps<"/admin/articles/[id]/edit">) {
  const { id } = await params;
  const [a, categories] = await Promise.all([getAdminArticle(id), listCategories()]);
  if (!a) notFound();
  if (a.deleted_at) {
    return (
      <>
        <PageHeader title="This article is in the trash" intro="Restore it as a draft before editing." />
        <Link href={`/admin/articles/${a.id}`} className="btn btn-primary">Open article</Link>
      </>
    );
  }
  // Keep an inactive category selectable if the article already uses it.
  const options = categories.filter((c) => c.is_active || c.id === a.category_id).map((c) => ({ id: c.id, name: c.is_active ? c.name : `${c.name} (inactive)` }));
  return (
    <>
      <PageHeader title="Edit article" intro={a.title} />
      <ArticleEditor
        categories={options}
        article={{
          id: a.id,
          status: a.status,
          title: a.title,
          slug: a.slug,
          excerpt: a.excerpt,
          content: a.content,
          featured_image: a.featured_image,
          category_id: a.category_id,
          article_type: a.article_type,
          seo_title: a.seo_title,
          meta_description: a.meta_description,
          rejection_reason: a.rejection_reason,
          sources: [...a.article_sources]
            .sort((x, y) => x.created_at.localeCompare(y.created_at))
            .map((s) => ({ name: s.source_name, url: s.source_url })),
        }}
      />
    </>
  );
}
