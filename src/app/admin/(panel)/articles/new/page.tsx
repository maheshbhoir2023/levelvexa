import type { Metadata } from "next";
import ArticleEditor from "@/components/admin/ArticleEditor";
import PageHeader from "@/components/admin/PageHeader";
import { listCategories } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Create Article" };

export default async function NewArticlePage() {
  const categories = await listCategories({ includeInactive: false });
  return (
    <>
      <PageHeader title="Create article" intro="Save it as a draft while you work. Submit it for approval when it is complete." />
      <ArticleEditor categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
    </>
  );
}
