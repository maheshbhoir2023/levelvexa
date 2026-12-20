import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "All News" };

export default async function Page() {
  const rows = await listAdminArticles({});
  return (
    <>
      <PageHeader title="All News" intro="Every article that is not in the trash, newest changes first.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>
      <ArticleTable rows={rows} showStatusFilter empty="No articles yet. Create your first one." />
    </>
  );
}
