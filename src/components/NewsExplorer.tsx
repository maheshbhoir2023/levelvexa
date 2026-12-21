"use client";

import { Fragment, useMemo, useState } from "react";
import ArticleCard, { categoryLabel } from "./ArticleCard";
import Icon from "./Icon";
import type { Article } from "@/data/articles";
import { games } from "@/data/games";

const gameOrder = games.map((g) => g.slug);

/** Latest News grid with category filters, keyword search and pagination. */
export default function NewsExplorer({
  items,
  pageSize = 6,
  showFilters = true,
  idPrefix = "news",
  ad,
  adAfter = 6,
}: {
  items: Article[];
  pageSize?: number;
  showFilters?: boolean;
  idPrefix?: string;
  /** Advertisement between the cards; only shown when more articles follow it */
  ad?: React.ReactNode;
  adAfter?: number;
}) {
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  // Filter chips come from the categories that actually have articles (launch games first).
  const shownFilters = useMemo(() => {
    const seen = new Map<string, string>();
    items.forEach((a) => seen.set(a.category, categoryLabel(a)));
    const rank = (s: string) => (gameOrder.includes(s) ? gameOrder.indexOf(s) : 100);
    const cats = [...seen].sort((x, y) => rank(x[0]) - rank(y[0])).map(([slug, name]) => ({ slug, name }));
    return [{ slug: "all", name: "All" }, ...cats];
  }, [items]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return items.filter(
      (a) =>
        (cat === "all" || a.category === cat) &&
        (!term || `${a.title} ${a.excerpt}`.toLowerCase().includes(term)),
    );
  }, [items, cat, q]);

  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.min(page, pages);
  const visible = results.slice((current - 1) * pageSize, current * pageSize);

  return (
    <div>
      {showFilters && (
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Filter by game">
            {shownFilters.map((f) => (
              <button
                key={f.slug}
                onClick={() => {
                  setCat(f.slug);
                  setPage(1);
                }}
                aria-pressed={cat === f.slug}
                className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 transition-colors ${
                  cat === f.slug ? "bg-neon text-white ring-neon" : "bg-panel text-mist ring-line hover:text-white hover:ring-volt"
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>
          <div className="relative lg:ml-auto lg:w-72">
            <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
            <label htmlFor={`${idPrefix}-q`} className="sr-only">
              Search articles
            </label>
            <input
              id={`${idPrefix}-q`}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search articles"
              className="h-11 w-full rounded-xl border border-line bg-panel pl-10 pr-3 text-base outline-none placeholder:text-mist focus:border-volt"
            />
          </div>
        </div>
      )}

      {visible.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((a, i) => (
            <Fragment key={a.slug}>
              <ArticleCard a={a} />
              {ad && i + 1 === adAfter && visible.length > adAfter && <div className="col-span-full empty:hidden">{ad}</div>}
            </Fragment>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">
          No articles match yet. Try another game or search term.
        </div>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
          <button
            onClick={() => setPage(current - 1)}
            disabled={current === 1}
            className="btn btn-ghost disabled:opacity-40"
          >
            Previous
          </button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              onClick={() => setPage(n)}
              aria-current={n === current ? "page" : undefined}
              className={`size-11 rounded-lg font-semibold ring-1 ${n === current ? "bg-neon text-white ring-neon" : "text-mist ring-line hover:text-white"}`}
            >
              {n}
            </button>
          ))}
          <button
            onClick={() => setPage(current + 1)}
            disabled={current === pages}
            className="btn btn-ghost disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
