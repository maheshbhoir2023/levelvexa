import type { Metadata } from "next";
import NewsExplorer from "@/components/NewsExplorer";
import { PageHero } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";

export const metadata: Metadata = {
  title: "Esports",
  description: "Esports explainers, tournament coverage and competitive gaming guides.",
  alternates: { canonical: "/esports" },
};

export default async function EsportsPage() {
  const items = (await getPublishedArticles()).filter((a) => a.type === "esports");
  return (
    <>
      <PageHero title="Esports" intro="Tournaments, teams and the competitive scene, explained for every fan." />
      <div className="wrap mt-10">
        <NewsExplorer items={toCards(items)} pageSize={9} showFilters={false} />
      </div>
    </>
  );
}
