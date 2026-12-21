import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmPrice, CsvImport, RefreshPrices } from "@/components/admin/store/StoreControls";
import { listProducts, listStores } from "@/lib/store/admin-data";
import { formatPrice } from "@/lib/store/rules";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Prices" };

const sources = { amazon_api: "Amazon API", flipkart_api: "Flipkart API", network_feed: "Network feed", manual: "Checked by an admin" };

export default async function Page() {
  const [products, stores] = await Promise.all([listProducts(), listStores()]);
  const rows = [...products].sort((a, b) => Number(a.priceShown) - Number(b.priceShown));
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Prices from shop APIs</h2>
          <p className="mb-4 mt-1 text-sm text-mist">After the schedule is set up, prices are updated every 6 hours. If an update fails, the old price is hidden when it gets too old.</p>
          <dl className="mb-4 space-y-1.5 text-sm">
            {stores.flatMap((s) =>
              s.api ? [
                <div key={s.id} className="grid gap-1 sm:grid-cols-[110px_1fr]">
                  <dt className="font-medium">{s.store_name}</dt>
                  <dd className={`min-w-0 break-words ${s.api.missing.length ? "text-amber-200" : "text-mist"}`}>{s.api.missing.length ? `Missing: ${s.api.missing.join(", ")}` : "Keys are set"}</dd>
                </div>,
              ] : [],
            )}
          </dl>
          <RefreshPrices />
        </section>
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Import a price feed</h2>
          <p className="mb-4 mt-1 text-sm text-mist">
            Only files that your affiliate network supplies. Columns: <code>sku, price, original_price, currency, availability</code>.
          </p>
          <CsvImport kind="feed" stores={stores.filter((s) => s.price_policy === "any").map(({ id, store_name }) => ({ id, store_name }))} />
        </section>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No products yet.</p>
      ) : (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:gap-5">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/store/products/${p.id}`} className="font-semibold hover:text-neon-soft">
                  {p.product_name}
                </Link>
                <p className="text-sm text-mist">
                  {p.store_name}
                  {p.price_source && ` · ${sources[p.price_source]} · ${formatIST(p.price_updated_at)}`}
                </p>
                {p.price_error && <p className="text-sm text-rose-300">Last update failed: {p.price_error}</p>}
              </div>
              <p className="md:w-44">
                {p.current_price === null ? (
                  <span className="text-sm text-mist">No price</span>
                ) : (
                  <>
                    <span className="font-semibold">{formatPrice(p.current_price, p.currency)}</span>
                    {p.discount_percentage ? <span className="ml-2 text-sm text-emerald-300">{p.discount_percentage}% off</span> : null}
                    <span className={`block text-xs ${p.priceShown ? "text-mist" : "text-amber-200"}`}>{p.priceShown ? "Shown to visitors" : "Too old, hidden"}</span>
                  </>
                )}
              </p>
              {p.price_source === "manual" && <ConfirmPrice id={p.id} name={p.product_name} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
