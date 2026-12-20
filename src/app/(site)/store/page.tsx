import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ProductIcon from "@/components/ProductIcon";
import { Badge, PageHero } from "@/components/ui";
import { retailers, storeCategories } from "@/data/site";

export const metadata: Metadata = {
  title: "Gaming Store",
  description: "Compare gaming headphones, keyboards, mice, chairs and controllers across trusted retailers.",
  alternates: { canonical: "/store" },
};

export default function StorePage() {
  return (
    <>
      <PageHero title="Gaming store" intro="Our buying guides and the best prices we can find, compared across trusted retailers.">
        <p className="mt-5 max-w-2xl rounded-xl border border-line bg-panel/70 p-4 text-sm text-mist">
          Affiliate disclosure: when you buy through links on this page, LevelVexa may earn a commission at no extra cost to you. Prices and live deals
          will be added once affiliate accounts are connected.{" "}
          <Link href="/affiliate-disclosure" className="text-neon-soft hover:underline">
            Read more
          </Link>
        </p>
      </PageHero>
      <div className="wrap mt-10 grid gap-5">
        {storeCategories.map((c) => (
          <section key={c.slug} id={c.slug} className="card grid gap-6 p-6 md:grid-cols-[140px_1fr] md:items-center lg:grid-cols-[180px_1fr_auto]">
            <div className="grid aspect-square w-32 place-items-center rounded-2xl bg-[radial-gradient(circle,#b14dff33,transparent_70%)] md:w-full">
              <ProductIcon kind={c.icon} className="w-24 text-neon-soft" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold">{c.name}</h2>
              <p className="mt-1 text-sm text-mist">What to look for</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {c.tips.map((t) => (
                  <li key={t} className="flex items-center gap-2 text-[15px]">
                    <Icon name="check" size={16} className="shrink-0 text-volt-soft" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-2 md:col-span-2 lg:col-span-1 lg:w-48">
              <span className="text-sm font-semibold text-mist">Compare on</span>
              <div className="flex flex-wrap gap-1.5">
                {retailers.map((r) => (
                  <Badge key={r} tone="plain">
                    {r}
                  </Badge>
                ))}
              </div>
              <span className="btn btn-ghost mt-1 cursor-default opacity-70" aria-disabled="true">
                Deals coming soon
              </span>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
