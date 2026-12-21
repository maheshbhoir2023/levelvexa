import type { Metadata } from "next";
import Link from "next/link";
import { CampaignButtons, CampaignForm, DeleteIncome, IncomeForm } from "@/components/admin/growth/GrowthControls";
import { NotConnected, Panel, PeriodPicker, Pill, Stats } from "@/components/admin/growth/parts";
import { requireAdmin } from "@/lib/auth";
import { getOwn, listCampaigns, listIncome, readDays } from "@/lib/growth/admin-data";
import { money, sumMoney } from "@/lib/growth/facts";
import { getAdsense } from "@/lib/growth/google";
import { dayIST } from "@/lib/schedule";

export const metadata: Metadata = { title: "Revenue Reports" };

const KIND = { sponsorship: "Sponsorship", adsense: "AdSense payment", other: "Other" };

export default async function Page({ searchParams }: PageProps<"/admin/growth/revenue">) {
  await requireAdmin();
  const days = readDays((await searchParams).days);
  const [{ own }, ads, income, campaigns] = await Promise.all([getOwn(days), getAdsense(days), listIncome(), listCampaigns()]);
  const of = (kind: string) => own.income.filter((i) => i.kind === kind);
  const text = (list: { amount: number; currency: string }[]) => (list.length ? sumMoney(list).map((x) => money(x.amount, x.currency)).join(" + ") : null);
  const none = "No entry";
  return (
    <div className="space-y-6">
      <PeriodPicker days={days} base="/admin/growth/revenue" />
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">Verified</h2>
        <p className="text-sm text-mist">Money that you entered with a payment number, and commissions from imported shop reports. Different currencies are never added together.</p>
        <Stats
          items={[
            { label: "Affiliate commissions", value: text(own.affiliate.verified) ?? none, note: "From shop reports. Shops can still correct them." },
            { label: "Sponsorship income", value: text(of("sponsorship")) ?? none, note: "Received" },
            { label: "AdSense payments", value: text(of("adsense")) ?? none, note: "Received" },
            { label: "Total verified revenue", value: text([...own.affiliate.verified, ...own.income]) ?? none, note: of("other").length ? `Includes other income: ${text(of("other"))}` : undefined },
          ]}
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">Estimated</h2>
        {ads.data ? (
          <Stats items={[{ label: "AdSense earnings", value: `${ads.data.earnings.toFixed(2)} ${ads.data.currency}`, note: "Estimated by Google, not part of the total above" }]} />
        ) : (
          <NotConnected name="AdSense" error={ads.error} />
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Add received income" intro="Enter affiliate commissions in Affiliate Management, not here, so that nothing is counted twice.">
          <IncomeForm today={dayIST(new Date())} campaigns={campaigns.filter((c) => c.status !== "cancelled").map(({ id, name }) => ({ id, name }))} />
        </Panel>
        <Panel title="Income entries">
          {income.length ? (
            <ul className="divide-y divide-line/70 text-sm">
              {income.map((i) => (
                <li key={i.id} className="flex flex-wrap items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{money(i.amount, i.currency)}</p>
                    <p className="break-words text-xs text-mist">
                      {KIND[i.kind]} · {i.received_on} · {i.reference}
                      {i.campaign && ` · ${i.campaign.name}`}
                    </p>
                  </div>
                  <DeleteIncome id={i.id} reference={i.reference} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-mist">No income entered yet.</p>
          )}
          <p className="mt-3 text-sm">
            <Link href="/admin/store/commissions" className="text-volt-soft hover:underline">
              Open the commission reports
            </Link>
          </p>
        </Panel>
        <Panel title="New campaign" intro="For sponsors and your own actions. A campaign never spends money by itself.">
          <CampaignForm />
        </Panel>
        <Panel title="Campaigns">
          {campaigns.length ? (
            <ul className="divide-y divide-line/70 text-sm">
              {campaigns.map((c) => (
                <li key={c.id} className="space-y-2 py-3">
                  <p className="flex flex-wrap items-center gap-2">
                    <b className="min-w-0 break-words">{c.name}</b>
                    <Pill tone={c.status === "approved" ? "green" : c.status === "draft" ? "amber" : "grey"}>{{ draft: "Waiting for approval", approved: "Approved", finished: "Finished", cancelled: "Cancelled" }[c.status]}</Pill>
                  </p>
                  <p className="break-words text-xs text-mist">
                    {[c.partner, c.starts_on && `from ${c.starts_on}`, c.ends_on && `to ${c.ends_on}`, `utm_campaign=${c.utm_campaign}`].filter(Boolean).join(" · ")}
                  </p>
                  {c.notes && <p className="break-words">{c.notes}</p>}
                  <CampaignButtons id={c.id} status={c.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-mist">No campaigns yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
