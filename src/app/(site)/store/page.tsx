import type { Metadata } from "next";
import Icon from "@/components/Icon";
import { CategoryGrid, ProductGrid } from "@/components/store/ProductCard";
import { SectionHeading } from "@/components/ui";
import { AFFILIATE_DISCLOSURE, STORE_HEADLINE } from "@/data/store";
import { getStore } from "@/lib/store/data";
import { filterProducts, isDeal } from "@/lib/store/rules";

export const metadata: Metadata = {
  title: "Gaming Store",
  description: "Gaming headphones, keyboards, mice, chairs, monitors, controllers, laptops, accessories and fashion from trusted shops.",
  alternates: { canonical: "/store" },
};

export default async function StorePage() {
  const { categories, products, isDemo } = await getStore();
  const featured = filterProducts(products.filter((p) => p.featured), {}).slice(0, 8);
  // Real ranking by clicks of the last 7 days. Demo products only show how the section looks.
  const trending = isDemo ? products.slice(4, 8) : products.filter((p) => p.trendingRank > 0).sort((a, b) => a.trendingRank - b.trendingRank).slice(0, 4);
  const arrivals = filterProducts(products, {}, "newest").slice(0, 4);
  const accessories = filterProducts(products, { category: "accessories" }).slice(0, 4);
  const deals = filterProducts(products.filter(isDeal), {}, "discount").slice(0, 4);

  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_120%_at_10%_0%,#b14dff40,transparent_60%),radial-gradient(50%_110%_at_95%_20%,#2f8cff38,transparent_60%)]" />
        <div className="wrap relative py-14 sm:py-20">
          <h1 className="max-w-3xl font-display text-[clamp(2.4rem,7vw,4.5rem)] font-bold leading-none">{STORE_HEADLINE}</h1>
          <p className="mt-4 max-w-xl text-lg text-mist">Gaming gear from trusted shops. Find it here, buy it safely on the website of the shop.</p>
          <form action="/store/search" role="search" className="mt-7 flex max-w-xl gap-2">
            <label htmlFor="store-home-q" className="sr-only">
              Search products
            </label>
            <input
              id="store-home-q"
              name="q"
              type="search"
              placeholder="Search headsets, keyboards, mice..."
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-panel px-4 text-base outline-none placeholder:text-mist focus:border-volt"
            />
            <button className="btn btn-primary h-12">
              <Icon name="search" size={18} /> Search
            </button>
          </form>
          <p className="mt-6 max-w-2xl text-sm text-mist">{AFFILIATE_DISCLOSURE}</p>
        </div>
      </section>

      <section className="wrap mt-10" aria-label="Product categories">
        <CategoryGrid categories={categories} />
      </section>

      {products.length === 0 && (
        <p className="wrap mt-12">
          <span className="block rounded-2xl border border-dashed border-line p-10 text-center text-mist">Our first products are on the way. Please come back soon.</span>
        </p>
      )}

      {featured.length > 0 && (
        <section className="wrap mt-16">
          <SectionHeading title="Featured products" intro="Picked by our editors." href="/store/search" linkLabel="All products" />
          <ProductGrid products={featured} placement="featured" />
        </section>
      )}
      {products.length > 0 && (
        <section className="wrap mt-16" id="deals">
          <SectionHeading title="Gaming deals" intro="Only discounts between two prices supplied by the same source." href={deals.length ? "/store/deals" : undefined} linkLabel="All deals" />
          {deals.length ? (
            <ProductGrid products={deals} placement="deals" />
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-8 text-center text-mist">There is no verified discount right now. We only show a deal when the shop confirms both prices.</p>
          )}
        </section>
      )}
      {trending.length > 0 && (
        <section className="wrap mt-16">
          <SectionHeading title="Trending products" intro="What players looked at most in the last 7 days." />
          <ProductGrid products={trending} placement="trending" />
        </section>
      )}
      {arrivals.length > 0 && (
        <section className="wrap mt-16">
          <SectionHeading title="New arrivals" intro="The latest additions to our store." />
          <ProductGrid products={arrivals} placement="new" />
        </section>
      )}
      {accessories.length > 0 && (
        <section className="wrap mt-16">
          <SectionHeading title="Best gaming accessories" intro="Small things that improve a setup." href="/store/accessories" />
          <ProductGrid products={accessories} placement="accessories" />
        </section>
      )}
    </>
  );
}
