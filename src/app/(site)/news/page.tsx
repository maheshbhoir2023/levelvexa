import type { Metadata } from "next";
import NewsExplorer from "@/components/NewsExplorer";
import { PageHero } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";

export const metadata: Metadata = {
  title: "Gaming News",
  description: "The latest gaming news, guides and updates across GTA 6, Minecraft, Fortnite, Valorant and more.",
  alternates: { canonical: "/news" },
};

export default async function NewsPage() {
  const items = await getPublishedArticles();
  return (
    <>
      <PageHero title="Gaming news" intro="Every story approved by our editors before it goes live. Filter by game or search for a topic." />
      <div className="wrap mt-10">
        <NewsExplorer items={toCards(items)} pageSize={9} />
      </div>
    </>
  );
}
