import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Icon from "@/components/Icon";
import DealButton from "@/components/store/DealButton";
import { Price, ProductGrid, ProductImage, Stock } from "@/components/store/ProductCard";
import { DemoBadge, SectionHeading } from "@/components/ui";
import { site } from "@/data/site";
import { AFFILIATE_DISCLOSURE, categoryExtras } from "@/data/store";
import { getStore } from "@/lib/store/data";
import { relatedProducts } from "@/lib/store/rules";

/** Products that did not exist at build time are rendered on the first visit, with a real 404 if missing. */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const { products } = await getStore();
  // Next.js needs at least one entry. "none" is not a product and shows the 404 page.
  return products.length ? products.slice(0, 100).map((p) => ({ slug: p.slug })) : [{ slug: "none" }];
}

const find = async (slug: string) => (await getStore()).products.find((p) => p.slug === slug);

export async function generateMetadata({ params }: PageProps<"/store/product/[slug]">): Promise<Metadata> {
  const p = await find((await params).slug);
  if (!p) return {};
  return {
    title: p.name,
    description: p.description.slice(0, 160) || `${p.name} by ${p.brand}, sold by ${p.store}.`,
    alternates: { canonical: `/store/product/${p.slug}` },
    ...(p.isDemo ? { robots: { index: false } } : {}),
  };
}

export default async function ProductPage({ params }: PageProps<"/store/product/[slug]">) {
  const { slug } = await params;
  const p = await find(slug);
  if (!p) notFound();
  const { products } = await getStore();
  const related = relatedProducts(p, products);
  const tips = categoryExtras(p.category).tips;
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      ["Gaming Store", "/store"],
      [p.categoryName, `/store/${p.category}`],
      [p.name, `/store/product/${p.slug}`],
    ].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${site.url}${path}` })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, "\\u003c") }} />
      <div className="wrap pt-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-mist">
          <Link href="/store" className="hover:text-white">
            Gaming Store
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/store/${p.category}`} className="hover:text-white">
            {p.categoryName}
          </Link>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-panel lg:sticky lg:top-24 lg:self-start">
            <ProductImage p={p} sizes="(max-width: 1024px) 100vw, 620px" priority />
          </div>

          <div>
            <p className="flex flex-wrap items-center gap-2 font-semibold text-neon-soft">
              {p.brand} {p.isDemo && <DemoBadge />}
            </p>
            <h1 className="mt-2 font-display text-[clamp(1.7rem,3.6vw,2.6rem)] font-bold leading-[1.1]">{p.name}</h1>

            <div className="mt-6 rounded-2xl border border-line bg-panel p-5">
              <Price p={p} large />
              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mist">
                <span>
                  Sold by <span className="font-semibold text-ink">{p.store}</span>
                </span>
                <Stock p={p} />
              </p>
              <div className="mt-5">
                <DealButton p={p} placement="product" large />
              </div>
              <p className="mt-4 text-sm text-mist">
                {p.isDemo ? "" : `This is an affiliate link. You buy and pay on the website of ${p.store}, not on LevelVexa. `}
                {AFFILIATE_DISCLOSURE}
              </p>
              {p.storeDisclosure && <p className="mt-2 text-sm text-mist">{p.storeDisclosure}</p>}
            </div>

            {p.description && (
              <section className="mt-8">
                <h2 className="font-display text-xl font-bold">About this product</h2>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-ink/85">{p.description}</p>
              </section>
            )}
            {tips.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-xl font-bold">What to look for</h2>
                <ul className="mt-3 space-y-2">
                  {tips.map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <Icon name="check" size={16} className="shrink-0 text-volt-soft" /> {t}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <section className="wrap mt-16">
          <SectionHeading title="Related products" href={`/store/${p.category}`} />
          <ProductGrid products={related} placement="related" />
        </section>
      )}
    </>
  );
}
