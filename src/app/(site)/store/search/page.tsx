import type { Metadata } from "next";
import { Suspense } from "react";
import { AffiliateNote } from "@/components/store/ProductCard";
import { ProductSearch } from "@/components/store/ProductExplorer";
import { PageHero } from "@/components/ui";
import { getStore } from "@/lib/store/data";

export const metadata: Metadata = { title: "All Gaming Products", description: "Search and filter every product in the LevelVexa store.", alternates: { canonical: "/store/search" } };

export default async function StoreSearchPage() {
  const { products, categories } = await getStore();
  return (
    <>
      <PageHero title="All products" intro="Search by name, brand or category." />
      <div className="wrap mt-8">
        <Suspense fallback={<p className="text-mist">Loading products...</p>}>
          <ProductSearch products={products} categories={categories} />
        </Suspense>
        <AffiliateNote className="mt-6" />
      </div>
    </>
  );
}
