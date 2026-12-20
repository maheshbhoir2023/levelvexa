import type { Metadata } from "next";
import { Suspense } from "react";
import SearchResults from "./SearchResults";
import { PageHero } from "@/components/ui";
import { getPublishedArticles, toCards } from "@/lib/content";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false },
};

export default async function SearchPage() {
  const items = toCards(await getPublishedArticles());
  return (
    <>
      <PageHero title="Search" intro="Find news, guides and reviews across every game we cover." />
      <div className="wrap mt-10">
        <Suspense fallback={<p className="text-mist">Loading search...</p>}>
          <SearchResults items={items} />
        </Suspense>
      </div>
    </>
  );
}
