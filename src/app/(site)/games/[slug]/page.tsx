import AdSlot from "@/components/ads/AdSlot";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Artwork from "@/components/Artwork";
import Icon from "@/components/Icon";
import NewsExplorer from "@/components/NewsExplorer";
import { Badge } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";
import { games, getGame } from "@/data/games";
import Breadcrumbs from "@/components/Breadcrumbs";
import { pageMeta } from "@/lib/seo";

/** Addresses that did not exist at build time are rendered completely on the first visit, with a real 404 if missing. */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return games.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/games/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const g = getGame(slug);
  if (!g) return {};
  return pageMeta({ title: `${g.name} News, Guides and Updates`, description: `${g.name}: ${g.blurb}`, path: `/games/${g.slug}` });
}

export default async function GamePage({ params }: PageProps<"/games/[slug]">) {
  const { slug } = await params;
  const g = getGame(slug);
  if (!g) notFound();
  const items = toCards((await getPublishedArticles()).filter((a) => a.category === g.slug));

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line">
        <div className="absolute inset-0 -z-10">
          <Artwork variant={g.art.variant} hue={g.art.hue} />
          <div className="absolute inset-0 bg-gradient-to-r from-void via-void/80 to-void/20" />
        </div>
        <div className="wrap py-10 sm:py-16">
          <Breadcrumbs items={[{ name: "Home", path: "/" }, { name: "Games", path: "/games" }, { name: g.name, path: `/games/${g.slug}` }]} />
          <div className="mt-6 flex flex-wrap gap-1.5">
            <Badge>{g.genre}</Badge>
            <Badge tone="plain">{g.platforms}</Badge>
          </div>
          <h1 className="mt-4 font-display text-[clamp(2.4rem,6vw,4rem)] font-bold leading-[1.02]">{g.name}</h1>
          <p className="mt-3 max-w-xl text-lg text-mist">{g.blurb}</p>
          <a href={g.official} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-6">
            Official website <Icon name="external" size={16} />
          </a>
        </div>
      </section>
      <div className="wrap mt-10">
        <h2 className="mb-6 font-display text-2xl font-bold">Latest {g.name} coverage</h2>
        <NewsExplorer items={items} pageSize={9} showFilters={false} />
      </div>
      {items.length > 0 && <AdSlot place="footer" className="wrap" />}
    </>
  );
}
