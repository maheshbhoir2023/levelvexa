import type { Metadata } from "next";
import Link from "next/link";
import { LiveBadge } from "@/components/admin/store/ProductTable";
import { LinkEditor } from "@/components/admin/store/StoreControls";
import { listProducts, listStores } from "@/lib/store/admin-data";
import { checkAffiliateLink } from "@/lib/store/rules";

export const metadata: Metadata = { title: "Affiliate Links" };

export default async function Page() {
  const [products, stores] = await Promise.all([listProducts(), listStores()]);
  const rows = products
    .map((p) => ({ p, check: p.affiliate_url ? checkAffiliateLink(p.affiliate_url, stores.find((s) => s.id === p.store_id)!) : { ok: false, error: "No link yet.", warning: undefined } }))
    .sort((a, b) => Number(a.check.ok) - Number(b.check.ok));
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No products yet. Add a product first.</p>;
  return (
    <>
      <p className="mb-4 max-w-3xl text-sm text-mist">
        Copy each link from your affiliate account. Links are saved without changes and are used only if they go to a registered website of the shop.
      </p>
      <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
        {rows.map(({ p, check }) => (
          <li key={p.id} className="space-y-3 py-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={`/admin/store/products/${p.id}`} className="font-semibold hover:text-neon-soft">
                {p.product_name}
              </Link>
              <span className="text-sm text-mist">{p.store_name}</span>
              <LiveBadge hidden={p.hidden} />
            </div>
            <LinkEditor key={p.affiliate_url} id={p.id} name={p.product_name} url={p.affiliate_url ?? ""} />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span className={!check.ok ? "text-rose-300" : check.warning ? "text-amber-200" : "text-emerald-300"}>{check.error ?? check.warning ?? "Registered website and tracking ID found"}</span>
              {!p.hidden && (
                <a href={p.affiliate_url!} target="_blank" rel="noopener" className="text-volt-soft hover:underline">
                  Open link (not counted)
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
