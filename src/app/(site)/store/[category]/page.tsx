import AdSlot from "@/components/ads/AdSlot";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Icon from "@/components/Icon";
import Breadcrumbs from "@/components/Breadcrumbs";
import ProductIcon from "@/components/ProductIcon";
import { AffiliateNote } from "@/components/store/ProductCard";
import ProductExplorer from "@/components/store/ProductExplorer";
import { categoryExtras } from "@/data/store";
import { pageMeta } from "@/lib/seo";
import { getStore } from "@/lib/store/data";

export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await getStore()).categories.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/store/[category]">): Promise<Metadata> {
  const { category } = await params;
  const c = (await getStore()).categories.find((x) => x.slug === category);
  return c ? pageMeta({ title: c.name, description: c.description, path: `/store/${c.slug}` }) : {};
}

export default async function CategoryPage({ params }: PageProps<"/store/[category]">) {
  const { category } = await params;
  const { categories, products } = await getStore();
  const c = categories.find((x) => x.slug === category);
  if (!c) notFound();
  const extras = categoryExtras(c.slug);

  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_10%_0%,#b14dff33,transparent_60%),radial-gradient(50%_100%_at_90%_10%,#2f8cff26,transparent_60%)]" />
        <div className="wrap relative flex items-center justify-between gap-8 py-12 sm:py-16">
          <div>
            <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Gaming Store", path: "/store" }, { name: c.name, path: `/store/${c.slug}` }]} />
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3.25rem)] font-bold leading-[1.05]">{c.name}</h1>
            <p className="mt-3 max-w-xl text-lg text-mist">{c.description}</p>
            {extras.tips.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="What to look for">
                {extras.tips.map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <Icon name="check" size={16} className="shrink-0 text-volt-soft" /> {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <ProductIcon kind={extras.icon} className="hidden w-40 shrink-0 text-neon-soft md:block" />
        </div>
      </section>
      <div className="wrap mt-8">
        <ProductExplorer
          key={c.slug}
          products={products.filter((p) => p.category === c.slug)}
          placement="category"
          empty={products.some((p) => p.category === c.slug) ? undefined : "There are no products in this category yet."}
        />
        <AffiliateNote className="mt-6" />
      </div>
      {products.some((p) => p.category === c.slug) && <AdSlot place="footer" className="wrap" />}
    </>
  );
}
