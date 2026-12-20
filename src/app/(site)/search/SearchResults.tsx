"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import ArticleCard from "@/components/ArticleCard";
import Icon from "@/components/Icon";
import type { Article } from "@/data/articles";
import { categoryLabel } from "@/components/ArticleCard";

export default function SearchResults({ items }: { items: Article[] }) {
  const initial = useSearchParams().get("q") ?? "";
  // Re-mount when the query in the URL changes (e.g. a new search from the header).
  return <Results key={initial} initial={initial} items={items} />;
}

function Results({ initial, items }: { initial: string; items: Article[] }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const term = initial.trim().toLowerCase();
  const results = term
    ? items.filter((a) => `${a.title} ${a.excerpt} ${categoryLabel(a)}`.toLowerCase().includes(term))
    : [];

  return (
    <>
      <form
        role="search"
        className="flex max-w-2xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
          <label htmlFor="search-q" className="sr-only">
            Search
          </label>
          <input
            id="search-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Try Minecraft, aim, settings..."
            className="h-12 w-full rounded-xl border border-line bg-panel pl-10 pr-3 text-base outline-none placeholder:text-mist focus:border-volt"
          />
        </div>
        <button className="btn btn-primary h-12">Search</button>
      </form>
      <p className="mt-6 text-mist" role="status">
        {term ? `${results.length} result${results.length === 1 ? "" : "s"} for "${initial}"` : "Type a game or topic to search."}
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {results.map((a) => (
          <ArticleCard key={a.slug} a={a} />
        ))}
      </div>
    </>
  );
}
