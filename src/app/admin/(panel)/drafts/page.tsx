import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Drafts" };

export default async function Page() {
  const rows = await listAdminArticles({ statuses: ["draft", "rejected"] });
  return (
    <>
      <PageHeader title="Drafts" intro="Drafts and rejected articles that need work before they are submitted.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>
      <ArticleTable rows={rows} empty="No drafts." />
    </>
  );
}
