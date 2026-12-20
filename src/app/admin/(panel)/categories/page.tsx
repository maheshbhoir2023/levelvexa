import type { Metadata } from "next";
import CategoryManager from "@/components/admin/CategoryManager";
import PageHeader from "@/components/admin/PageHeader";
import { listCategories } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const categories = await listCategories();
  return (
    <>
      <PageHeader
        title="Categories"
        intro="Game categories used to file articles. Hidden categories disappear from the website and the editor, but existing articles keep them."
      />
      <CategoryManager categories={categories} />
    </>
  );
}
