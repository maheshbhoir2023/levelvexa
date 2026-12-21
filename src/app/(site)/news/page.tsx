import NewsExplorer from "@/components/NewsExplorer";
import AdSlot, { adPosition } from "@/components/ads/AdSlot";
import { PageHero } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Gaming News",
  description: "The latest gaming news, guides and updates across GTA 6, Minecraft, Fortnite, Valorant and more.",
  path: "/news",
});

export default async function NewsPage() {
  const items = await getPublishedArticles();
  return (
    <>
      <PageHero title="Gaming news" intro="Every story approved by our editors before it goes live. Filter by game or search for a topic." />
      <div className="wrap mt-10">
        <NewsExplorer items={toCards(items)} pageSize={9} ad={<AdSlot place="news_listing" className="!my-2" />} adAfter={(await adPosition("news_listing")) ?? 6} />
      </div>
      <AdSlot place="footer" className="wrap" />
    </>
  );
}
