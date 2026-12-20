import type { Metadata } from "next";
import NewsExplorer from "@/components/NewsExplorer";
import { PageHero } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";

export const metadata: Metadata = {
  title: "Reviews",
  description: "Game and gaming gear reviews with a clear, consistent scoring policy.",
  alternates: { canonical: "/reviews" },
};

export default async function ReviewsPage() {
  const items = (await getPublishedArticles()).filter((a) => a.type === "review");
  return (
    <>
      <PageHero title="Reviews" intro="Honest reviews of games and gear, tested with the same checklist every time." />
      <div className="wrap mt-10">
        <NewsExplorer items={toCards(items)} pageSize={9} showFilters={false} />
      </div>
    </>
  );
}
