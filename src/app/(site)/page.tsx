import { pickHomepage } from "@/data/articles";
import { Community, GameGrid, Hero, Store, Trending, Upcoming } from "@/components/sections";
import NewsExplorer from "@/components/NewsExplorer";
import Newsletter from "@/components/Newsletter";
import { SectionHeading } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";
import { site } from "@/data/site";

export default async function Home() {
  const items = await getPublishedArticles();
  const { featured, trending } = pickHomepage(items);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    url: site.url,
    potentialAction: {
      "@type": "SearchAction",
      target: `${site.url}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero a={featured} />
      <Trending items={trending} />
      <section className="wrap mt-20" id="latest">
        <SectionHeading title="Latest news" intro="Fresh stories every day, each one approved by our editors." href="/news" />
        <NewsExplorer items={toCards(items.filter((a) => a !== featured))} pageSize={6} idPrefix="home" />
      </section>
      <GameGrid />
      <Community />
      <Store />
      <Upcoming />
      <Newsletter />
    </>
  );
}
