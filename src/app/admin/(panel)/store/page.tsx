import type { Metadata } from "next";
import Link from "next/link";
import { ClickBars, DailyClicks } from "@/components/admin/store/Charts";
import { Notice } from "@/components/admin/ui";
import { getClickStats, listProducts, listStores } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Affiliate Management" };

export default async function StoreOverview() {
  const [products, stores, stats] = await Promise.all([listProducts(), listStores(), getClickStats(30)]);
  const live = products.filter((p) => !p.hidden);
  const tiles = [
    { label: "Products on the website", value: live.length, href: "/products" },
    { label: "Not visible", value: products.length - live.length, href: "/products" },
    { label: "Visible without a price", value: live.filter((p) => !p.priceShown).length, href: "/prices" },
    { label: "Clicks in 30 days", value: stats.total.toLocaleString("en-IN"), href: "/clicks" },
  ];
  const approved = stores.filter((s) => s.is_active && s.affiliate_program_status === "approved");

  return (
    <div className="space-y-6">
      {!approved.length && (
        <Notice kind="info">
          No affiliate program is approved yet, so visitors see demo products or an empty store. After a program accepts you, change its status in{" "}
          <Link href="/admin/store/stores" className="underline">
            Affiliate Stores
          </Link>
          .
        </Notice>
      )}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={`/admin/store${t.href}`} className="block h-full rounded-2xl border border-line bg-panel p-4 hover:border-neon/50">
              <span className="text-3xl font-semibold">{t.value}</span>
              <span className="mt-1 block text-sm text-mist">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <section className="min-w-0 rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-4 font-display text-lg font-bold">Clicks per day, last 30 days</h2>
          <DailyClicks days={stats.daily} />
        </section>
        <section className="min-w-0 rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-4 font-display text-lg font-bold">Top products</h2>
          <ClickBars items={stats.products.slice(0, 6)} />
        </section>
      </div>
    </div>
  );
}
