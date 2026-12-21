import type { Metadata } from "next";
import { AffiliateNote } from "@/components/store/ProductCard";
import ProductExplorer from "@/components/store/ProductExplorer";
import { PageHero } from "@/components/ui";
import { getStore } from "@/lib/store/data";
import { isDeal } from "@/lib/store/rules";

export const metadata: Metadata = { title: "Gaming Deals", description: "Gaming products with a verified discount.", alternates: { canonical: "/store/deals" } };

export default async function DealsPage() {
  const { products, categories } = await getStore();
  return (
    <>
      <PageHero title="Gaming deals" intro="Every discount here is the difference between two current prices from the same source. Old prices are removed automatically." />
      <div className="wrap mt-8">
        <ProductExplorer
          products={products.filter(isDeal)}
          categories={categories}
          placement="deals"
          initialSort="discount"
          empty="There is no verified discount right now. Please come back later."
        />
        <AffiliateNote className="mt-6" />
      </div>
    </>
  );
}
