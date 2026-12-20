import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Trash" };

export default async function Page() {
  const rows = await listAdminArticles({ trash: true });
  return (
    <>
      <PageHeader title="Trash" intro="Deleted articles are hidden everywhere. Restore one to bring it back as a draft.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>
      <ArticleTable rows={rows} trash empty="Trash is empty." />
    </>
  );
}
