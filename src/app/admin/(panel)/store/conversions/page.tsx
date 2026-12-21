import type { Metadata } from "next";
import { CsvImport } from "@/components/admin/store/StoreControls";
import { listReports, listStores } from "@/lib/store/admin-data";
import { formatPrice } from "@/lib/store/rules";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Conversion Reports" };

export default async function Page() {
  const [lines, stores] = await Promise.all([listReports(), listStores()]);
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-display text-lg font-bold">Import a report</h2>
        <p className="mb-4 mt-1 max-w-3xl text-sm text-mist">
          Download the report in your affiliate account and save it as CSV with these columns: <code>date, product, clicks, conversions, commission, currency</code>. Dates look like
          2026-12-31. “product” is the product ID or slug and can be empty. If you import a day again, its old figures are replaced.
        </p>
        <CsvImport kind="report" stores={stores.map(({ id, store_name }) => ({ id, store_name }))} />
      </section>
      {lines.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No report has been imported yet. LevelVexa does not estimate sales or commissions.</p>
      ) : (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Imported figures</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-line text-xs text-mist">
                <tr>
                  {["Date", "Shop", "Product", "Clicks (shop)", "Conversions", "Commission", "Source"].map((h, i) => (
                    <th key={h} className={`px-4 py-3 font-semibold ${i > 2 && i < 6 ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.slice(0, 500).map((l) => (
                  <tr key={l.id} className="border-b border-line/60 align-top last:border-0">
                    <td className="whitespace-nowrap px-4 py-3">{formatIST(l.report_date, false)}</td>
                    <td className="px-4 py-3">{l.store?.store_name}</td>
                    <td className="max-w-xs px-4 py-3">{l.product?.product_name ?? <span className="text-mist">Not assigned</span>}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{l.clicks?.toLocaleString("en-IN") ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{l.conversions.toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatPrice(l.commission_amount, l.currency)}</td>
                    <td className="max-w-xs break-words px-4 py-3 text-mist">{l.import_source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lines.length > 500 && <p className="mt-2 text-sm text-mist">The newest 500 of {lines.length.toLocaleString("en-IN")} lines are shown.</p>}
        </section>
      )}
    </div>
  );
}
