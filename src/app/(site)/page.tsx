import type { Metadata } from "next";
import { pickHomepage } from "@/data/articles";
import { Community, GameGrid, Hero, Store, Trending, Upcoming } from "@/components/sections";
import NewsExplorer from "@/components/NewsExplorer";
import Newsletter from "@/components/Newsletter";
import { SectionHeading } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";
import AdSlot, { adPosition } from "@/components/ads/AdSlot";
import JsonLd from "@/components/JsonLd";
import { getSocialProfiles } from "@/lib/public-settings";
import { homeLd } from "@/lib/seo";

// Title, description and pictures come from the root layout
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const items = await getPublishedArticles();
  const { featured, trending } = pickHomepage(items);
  const profiles = (await getSocialProfiles()).map((p) => p.profile_url);
  const adAt = await adPosition("homepage_banner");
  const banner = <AdSlot place="homepage_banner" className="wrap" />;

  return (
    <>
      <JsonLd data={homeLd(profiles)} />
      <Hero a={featured} />
      <Trending items={trending} />
      {adAt === 1 && banner}
      <section className="wrap mt-20" id="latest">
        <SectionHeading title="Latest news" intro="Fresh stories every day, each one approved by our editors." href="/news" />
        <NewsExplorer items={toCards(items.filter((a) => a !== featured))} pageSize={6} idPrefix="home" />
      </section>
      {adAt === 2 && banner}
      <GameGrid />
      {adAt !== null && adAt > 2 && banner}
      <Community />
      <Store />
      <Upcoming />
      <Newsletter />
      <AdSlot place="footer" className="wrap" />
    </>
  );
}
