import ArticleCard, { categoryLabel } from "./ArticleCard";
import ArticleImage from "./ArticleImage";
import AdSlot, { adPosition } from "./ads/AdSlot";
import Breadcrumbs from "./Breadcrumbs";
import Icon from "./Icon";
import JsonLd from "./JsonLd";
import { CommentsPlaceholder, LikeButton, ShareButtons } from "./ArticleActions";
import { Badge, DemoBadge, formatDate } from "./ui";
import { type Article, readingTime, typeLabel } from "@/data/articles";
import { getGame } from "@/data/games";
import { splitForAd } from "@/lib/ads";
import { siteUrl } from "@/lib/env";
import { sanitizeArticleHtml } from "@/lib/sanitize";
import { articleLd } from "@/lib/seo";

/** Article detail layout, shared by the public page and the admin preview. */
export default async function ArticleView({ a, related, preview = false }: { a: Article; related: Article[]; preview?: boolean }) {
  const url = `${siteUrl}/news/${a.slug}`;
  const ads = !preview && !a.isDemo;
  const html = a.html ? sanitizeArticleHtml(a.html) : "";
  const adAt = ads ? await adPosition("in_article") : null;
  const parts = adAt ? splitForAd(html, adAt) : null;

  return (
    <article>
      {ads && <JsonLd data={articleLd(a)} />}
      <header className="wrap max-w-4xl pt-10 sm:pt-14">
        <Breadcrumbs
          ld={ads}
          items={[
            { name: "Home", path: "/" },
            { name: "Gaming News", path: "/news" },
            ...(getGame(a.category) ? [{ name: categoryLabel(a), path: `/games/${a.category}` }] : []),
            { name: a.title, path: `/news/${a.slug}` },
          ]}
        />
        <div className="mt-5 flex flex-wrap gap-1.5">
          <Badge>{categoryLabel(a)}</Badge>
          <Badge tone="volt">{typeLabel[a.type]}</Badge>
          {a.isDemo && <DemoBadge />}
        </div>
        <h1 className="mt-4 font-display text-[clamp(2rem,4.6vw,3.1rem)] font-bold leading-[1.06]">{a.title}</h1>
        <p className="mt-4 text-lg text-mist">{a.excerpt}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-4 text-sm text-mist">
          <span className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-neon to-volt text-white">
              <Icon name="user" size={16} />
            </span>
            <span>
              By <span className="font-semibold text-ink">{a.author}</span>
            </span>
          </span>
          {a.date && (
            <span className="flex items-center gap-1.5">
              <Icon name="calendar" size={16} /> <time dateTime={a.date}>{formatDate(a.date)}</time>
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <Icon name="clock" size={16} /> {readingTime(a)} min read
          </span>
          {!preview && (
            <span className="flex items-center gap-1.5 text-volt-soft">
              <Icon name="check" size={16} /> Editor approved
            </span>
          )}
        </div>
      </header>

      <figure className="wrap mt-8 max-w-5xl">
        <div className="relative aspect-[16/8] overflow-hidden rounded-2xl border border-line">
          <ArticleImage a={a} sizes="(max-width: 1100px) 100vw, 1100px" priority label={a.image ? (a.imageAlt ?? a.title) : `Illustration for ${a.title}`} />
        </div>
        {(!a.image || a.imageAlt) && <figcaption className="mt-2 text-xs text-mist">Original LevelVexa illustration{a.image ? ", not official artwork" : ""}.</figcaption>}
      </figure>

      <div className="wrap relative mt-10 max-w-3xl">
        {ads && (
          <div className="absolute inset-y-0 left-full hidden w-[300px] min-[1480px]:block">
            <AdSlot place="article_sidebar" minWidth={1480} className="sticky top-24 !mt-0" />
          </div>
        )}
        {a.isDemo && (
          <p className="mb-8 rounded-xl border border-amber-300/30 bg-amber-400/5 p-4 text-sm text-amber-100">
            Demo article shown until the first real stories are published.
          </p>
        )}
        {parts ? (
          <>
            <div className="article-body" dangerouslySetInnerHTML={{ __html: parts[0] }} />
            <AdSlot place="in_article" />
            <div className="article-body" dangerouslySetInnerHTML={{ __html: parts[1] }} />
          </>
        ) : html ? (
          <div className="article-body" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div className="space-y-5 text-[17px] leading-[1.75] text-ink/90">
            {a.body.map((p, i) =>
              p.startsWith("## ") ? (
                <h2 key={i} className="pt-4 font-display text-2xl font-bold text-white">
                  {p.slice(3)}
                </h2>
              ) : (
                <p key={i}>{p}</p>
              ),
            )}
          </div>
        )}

        {!!a.tags?.length && (
          <ul aria-label="Tags" className="mt-8 flex flex-wrap gap-2">
            {a.tags.map((t) => (
              <li key={t} className="rounded-full px-3 py-1 text-sm text-mist ring-1 ring-line">
                {t}
              </li>
            ))}
          </ul>
        )}

        <section aria-labelledby="sources" className="mt-10 rounded-2xl border border-line bg-panel p-5">
          <h2 id="sources" className="font-display text-lg font-bold">
            Sources and references
          </h2>
          {a.sources.length ? (
            <ul className="mt-3 space-y-2">
              {a.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-volt-soft hover:underline">
                    {s.label} <Icon name="external" size={14} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-mist">This guide is based on LevelVexa testing.</p>
          )}
        </section>

        {!preview && (
          <>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-y border-line py-5">
              <LikeButton slug={a.slug} />
              <ShareButtons url={url} title={a.title} />
            </div>
            <div className="mt-10">
              <CommentsPlaceholder />
            </div>
          </>
        )}
      </div>

      {related.length > 0 && (
        <section className="wrap mt-16" aria-labelledby="related">
          <h2 id="related" className="mb-6 font-display text-2xl font-bold">
            Related articles
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r) => (
              <ArticleCard key={r.slug} a={r} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
