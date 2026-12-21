import type { Metadata } from "next";
import { groupReports, listReports } from "@/lib/store/admin-data";
import { formatPrice } from "@/lib/store/rules";

export const metadata: Metadata = { title: "Commission Reports" };

const month = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

export default async function Page() {
  const lines = await listReports();
  if (!lines.length) {
    return (
      <>
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No report has been imported yet. LevelVexa does not estimate sales or commissions.</p>
      </>
    );
  }
  const tables = [
    { title: "By month", first: "Month", rows: groupReports(lines, (l) => l.report_date.slice(0, 7)).map((r) => ({ ...r, key: month(r.key) })) },
    { title: "By shop", first: "Shop", rows: groupReports(lines, (l) => l.store?.store_name ?? "Deleted shop").sort((a, b) => b.commission - a.commission) },
    { title: "By product", first: "Product", rows: groupReports(lines, (l) => l.product?.product_name ?? "Not assigned to a product").sort((a, b) => b.commission - a.commission).slice(0, 50) },
  ];
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {groupReports(lines, () => "all").map((t) => (
          <div key={t.currency} className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-panel p-4">
            <dt className="mt-1 text-sm text-mist">
              Reported commission, {t.conversions.toLocaleString("en-IN")} {t.conversions === 1 ? "conversion" : "conversions"}
            </dt>
            <dd className="text-3xl font-semibold">{formatPrice(t.commission, t.currency)}</dd>
          </div>
        ))}
      </dl>
      <p className="max-w-3xl text-sm text-mist">
        These figures come only from the reports you imported (last 13 months). Shops can still change them, for example after returns, until they pay out.
      </p>
      <div className="grid gap-6 xl:grid-cols-2">
        {tables.map((t) => (
          <section key={t.title} className="min-w-0">
            <h2 className="mb-3 font-display text-lg font-bold">{t.title}</h2>
            <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-mist">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t.first}</th>
                    <th className="px-4 py-3 text-right font-semibold">Conversions</th>
                    <th className="px-4 py-3 text-right font-semibold">Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r) => (
                    <tr key={`${r.key}${r.currency}`} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3">{r.key}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{r.conversions.toLocaleString("en-IN")}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatPrice(r.commission, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
