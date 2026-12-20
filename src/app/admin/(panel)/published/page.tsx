import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Published" };

export default async function Page() {
  const rows = await listAdminArticles({ statuses: ["published"] });
  return (
    <>
      <PageHeader title="Published" intro="Articles that are live on levelvexa.com.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>
      <ArticleTable rows={rows} empty="Nothing published yet." />
    </>
  );
}
