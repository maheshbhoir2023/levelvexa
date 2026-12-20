import Link from "next/link";
import ArticleImage from "./ArticleImage";
import { Badge, DemoBadge, formatDate } from "./ui";
import { type Article, readingTime, typeLabel } from "@/data/articles";
import { categoryName } from "@/data/games";

export const categoryLabel = (a: Article) => a.categoryName ?? categoryName(a.category);

export default function ArticleCard({ a, compact = false }: { a: Article; compact?: boolean }) {
  if (compact) {
    return (
      <Link href={`/news/${a.slug}`} className="group card flex gap-4 p-3">
        <div className="relative aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-xl sm:w-36">
          <ArticleImage a={a} className="zoom" sizes="144px" />
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge>{categoryLabel(a)}</Badge>
            {a.isDemo && <DemoBadge />}
          </div>
          <h3 className="line-clamp-2 font-display text-[17px] font-semibold leading-snug group-hover:text-neon-soft">{a.title}</h3>
          <p className="text-[13px] text-mist">
            <time dateTime={a.date}>{formatDate(a.date)}</time>
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/news/${a.slug}`} className="group card flex flex-col overflow-hidden">
      <div className="relative aspect-[16/9] overflow-hidden">
        <ArticleImage a={a} className="zoom" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge>{categoryLabel(a)}</Badge>
          <Badge tone="volt">{typeLabel[a.type]}</Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="font-display text-lg font-semibold leading-snug group-hover:text-neon-soft">{a.title}</h3>
        <p className="line-clamp-2 text-[15px] text-mist">{a.excerpt}</p>
        <div className="mt-auto flex items-center gap-2 pt-2 text-[13px] text-mist">
          <time dateTime={a.date}>{formatDate(a.date)}</time>
          <span aria-hidden>·</span>
          <span>{readingTime(a)} min read</span>
          {a.isDemo && (
            <span className="ml-auto">
              <DemoBadge />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
