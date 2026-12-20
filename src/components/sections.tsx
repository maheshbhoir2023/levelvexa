import Link from "next/link";
import Artwork from "./Artwork";
import ArticleCard, { categoryLabel } from "./ArticleCard";
import ArticleImage from "./ArticleImage";
import Icon from "./Icon";
import ProductIcon from "./ProductIcon";
import { Badge, DemoBadge, SectionHeading, formatDate } from "./ui";
import { type Article, readingTime } from "@/data/articles";
import { games } from "@/data/games";
import { activity, discussions, retailers, storeCategories, upcoming } from "@/data/site";

export function Hero({ a }: { a?: Article }) {
  if (!a) {
    // No published stories yet (and demo content switched off).
    return (
      <section className="relative isolate overflow-hidden border-b border-line">
        <div className="absolute inset-0 -z-10">
          <Artwork variant="city" hue={280} label="Original neon city artwork" />
          <div className="absolute inset-0 bg-gradient-to-r from-void via-void/85 to-void/10" />
        </div>
        <div className="wrap flex min-h-[min(70vh,560px)] flex-col justify-end py-14 sm:py-20">
          <h1 className="max-w-2xl font-display text-[clamp(2.1rem,5.2vw,3.4rem)] font-bold leading-[1.05]">
            Your Gaming Universe. One Destination.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-mist">Our first stories are on the way. Subscribe below to hear when we go live.</p>
        </div>
      </section>
    );
  }
  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      <div className="absolute inset-0 -z-10">
        <ArticleImage a={a} sizes="100vw" priority label={a.image ? a.title : "Original neon city artwork"} />
        <div className="absolute inset-0 bg-gradient-to-r from-void via-void/85 to-void/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-void via-transparent to-transparent" />
      </div>
      <div className="wrap flex min-h-[min(78vh,640px)] flex-col justify-end py-14 sm:py-20">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-500 px-2.5 py-1 text-xs font-bold text-white shadow-[0_0_24px_#f43f5e88]">
              <span className="size-1.5 animate-pulse rounded-full bg-white" />
              Breaking News
            </span>
            <Badge>{categoryLabel(a)}</Badge>
            {a.isDemo && <DemoBadge />}
          </div>
          <h1 className="mt-5 font-display text-[clamp(2.1rem,5.2vw,3.4rem)] font-bold leading-[1.05]">{a.title}</h1>
          <p className="mt-4 max-w-xl text-lg text-mist">{a.excerpt}</p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link href={`/news/${a.slug}`} className="btn btn-primary h-12 px-6">
              Read More <Icon name="arrow" size={18} />
            </Link>
            <p className="text-sm text-mist">
              {a.author} · <time dateTime={a.date}>{formatDate(a.date)}</time> · {readingTime(a)} min read
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Trending({ items }: { items: Article[] }) {
  if (items.length < 2) return null;
  const [lead, ...rest] = items;
  return (
    <section className="wrap mt-16">
      <SectionHeading title="Trending now" intro="The stories players are reading most today." href="/news" />
      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Link href={`/news/${lead.slug}`} className="group card relative flex min-h-[360px] flex-col justify-end overflow-hidden">
          <div className="absolute inset-0">
            <ArticleImage a={lead} className="zoom" sizes="(max-width: 1024px) 100vw, 60vw" />
            <div className="absolute inset-0 bg-gradient-to-t from-void via-void/50 to-transparent" />
          </div>
          <div className="relative p-6">
            <div className="flex gap-1.5">
              <Badge>{categoryLabel(lead)}</Badge>
              <span className="inline-flex items-center gap-1 rounded-md bg-volt/20 px-2 py-0.5 text-xs font-semibold text-volt-soft ring-1 ring-volt/40">
                <Icon name="bolt" size={12} /> #1 Trending
              </span>
              {lead.isDemo && <DemoBadge />}
            </div>
            <h3 className="mt-3 font-display text-2xl font-bold leading-tight group-hover:text-neon-soft">{lead.title}</h3>
            <p className="mt-2 text-sm text-mist">
              <time dateTime={lead.date}>{formatDate(lead.date)}</time>
            </p>
          </div>
        </Link>
        <div className="grid gap-4">
          {rest.map((a) => (
            <ArticleCard key={a.slug} a={a} compact />
          ))}
        </div>
      </div>
    </section>
  );
}

export function GameGrid({ heading = true }: { heading?: boolean }) {
  return (
    <section className="wrap mt-20">
      {heading && <SectionHeading title="Browse by game" intro="News, guides and esports for the games you play." href="/games" linkLabel="All games" />}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {games.map((g) => (
          <Link key={g.slug} href={`/games/${g.slug}`} className="group card relative aspect-[4/5] overflow-hidden">
            <div className="absolute inset-0">
              <Artwork variant={g.art.variant} hue={g.art.hue} className="zoom" />
              <div className="absolute inset-0 bg-gradient-to-t from-void via-void/40 to-transparent" />
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4">
              <h3 className="font-display text-lg font-bold leading-tight sm:text-xl">{g.name}</h3>
              <p className="mt-0.5 text-xs text-mist">{g.genre}</p>
            </div>
          </Link>
        ))}
      </div>
      <p className="mt-3 text-xs text-mist">Category artwork is original LevelVexa illustration; game names are trademarks of their owners.</p>
    </section>
  );
}

export function Community() {
  return (
    <section className="wrap mt-20">
      <SectionHeading title="Gaming community" intro="Ask questions, share clips and find teammates." href="/community" />
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="font-display text-lg font-semibold">Popular discussions</h3>
            <DemoBadge />
          </div>
          <ul>
            {discussions.map((d) => (
              <li key={d.title} className="flex items-center gap-4 border-b border-line/70 px-5 py-4 last:border-0 hover:bg-panel-2">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-neon/15 text-neon-soft">
                  <Icon name="chat" size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{d.title}</p>
                  <p className="mt-0.5 text-[13px] text-mist">
                    {d.game} · by {d.author}
                  </p>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block font-display text-lg font-bold text-volt-soft">{d.replies}</span>
                  <span className="text-xs text-mist">replies</span>
                </p>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-5">
          <div className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="font-display text-lg font-semibold">Recent activity</h3>
            <ul className="mt-4 space-y-4">
              {activity.map((x) => (
                <li key={x.who} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-volt shadow-[0_0_10px_#2f8cff]" />
                  <p>
                    <span className="font-semibold">{x.who}</span> <span className="text-mist">{x.what}</span>
                    <span className="block text-xs text-mist">{x.when}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-neon/40 bg-gradient-to-br from-neon/20 to-volt/10 p-6">
            <h3 className="font-display text-xl font-bold">Find your squad</h3>
            <p className="mt-2 text-sm text-mist">Join game groups, post in discussions and get notified when teammates are online.</p>
            <Link href="/community" className="btn btn-primary mt-4">
              Join Community
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Store() {
  return (
    <section className="wrap mt-20">
      <SectionHeading title="Gaming store" intro="Gear picks compared across trusted retailers." href="/store" linkLabel="Visit store" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {storeCategories.map((c) => (
          <Link key={c.slug} href={`/store#${c.slug}`} className="group card flex flex-col items-center p-5 text-center">
            <div className="grid aspect-square w-full max-w-[120px] place-items-center rounded-2xl bg-[radial-gradient(circle,#b14dff2e,transparent_70%)]">
              <ProductIcon kind={c.icon} className="w-20 text-neon-soft transition-colors group-hover:text-volt-soft" />
            </div>
            <h3 className="mt-3 font-display font-semibold leading-tight">{c.name}</h3>
            <p className="mt-1 text-xs text-mist">Compare deals</p>
          </Link>
        ))}
      </div>
      <p className="mt-4 text-sm text-mist">
        Deals from {retailers.join(", ")} arrive in a later phase. LevelVexa may earn a commission from qualifying purchases.{" "}
        <Link href="/affiliate-disclosure" className="text-neon-soft hover:underline">
          Affiliate disclosure
        </Link>
      </p>
    </section>
  );
}

export function Upcoming() {
  return (
    <section className="wrap mt-20">
      <SectionHeading title="Upcoming games" intro="Release windows to watch. Placeholder titles shown for this preview." />
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {upcoming.map((g) => (
          <article key={g.title} className="card w-[78%] shrink-0 snap-start overflow-hidden sm:w-[46%] lg:w-auto">
            <div className="relative aspect-[16/10]">
              <Artwork variant={g.variant} hue={g.hue} />
              <span className="absolute left-3 top-3">
                <DemoBadge />
              </span>
            </div>
            <div className="p-5">
              <h3 className="font-display text-lg font-bold">{g.title}</h3>
              <p className="text-sm text-mist">{g.genre}</p>
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-volt-soft">
                <Icon name="calendar" size={16} /> Expected {g.date}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {g.platforms.map((p) => (
                  <Badge key={p} tone="plain">
                    {p}
                  </Badge>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
