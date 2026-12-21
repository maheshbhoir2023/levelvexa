import type { Metadata } from "next";
import Link from "next/link";
import { DeleteSubscriber } from "@/components/admin/growth/GrowthControls";
import { Pill, Stats, readerStatus } from "@/components/admin/growth/parts";
import { inputCls } from "@/components/admin/ui";
import { getOwn, listSubscribers, SUBSCRIBER_PAGE } from "@/lib/growth/admin-data";
import type { SubscriberStatus } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Subscriber Management" };

export default async function Page({ searchParams }: PageProps<"/admin/growth/subscribers">) {
  const p = await searchParams;
  const status = typeof p.status === "string" && Object.hasOwn(readerStatus, p.status) ? (p.status as SubscriberStatus) : undefined;
  const q = typeof p.q === "string" ? p.q.slice(0, 100) : "";
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(p.page)) || 1));
  const [{ list, total }, { own }] = await Promise.all([listSubscribers({ status, q, page }), getOwn(28)]);
  const s = own.subscribers;
  const link = (n: number) => `?${new URLSearchParams({ ...(status && { status }), ...(q && { q }), page: String(n) })}`;
  return (
    <div className="space-y-6">
      <Stats
        items={[
          { label: "Active subscribers", value: s.active, note: "Confirmed their address" },
          { label: "Weekly / daily", value: `${s.weekly} / ${s.daily}` },
          { label: "Agreed to product offers", value: s.deals },
          { label: "New in 28 days", value: s.new, note: `${s.unsubscribed} unsubscribed` },
        ]}
      />
      <form className="flex flex-wrap items-end gap-3" action="/admin/growth/subscribers">
        <label className="text-sm font-semibold">
          Email contains
          <input name="q" type="search" defaultValue={q} className={`${inputCls} mt-1.5 font-normal`} />
        </label>
        <label className="text-sm font-semibold">
          Status
          <select name="status" defaultValue={status ?? ""} className={`${inputCls} mt-1.5 font-normal`}>
            <option value="">All</option>
            {Object.entries(readerStatus).map(([k, v]) => (
              <option key={k} value={k}>
                {v[0]}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-ghost">Show</button>
      </form>
      {list.length ? (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 py-4 text-sm">
              <div className="min-w-0 flex-1 basis-64">
                <p className="break-all font-medium">{r.email}</p>
                <p className="mt-0.5 text-xs text-mist">
                  {[r.weekly && "Weekly", r.daily && "Daily", r.deals && "Product offers"].filter(Boolean).join(", ") || "No newsletter"} · signed up {formatIST(r.created_at)}
                  {r.confirmed_at && ` · confirmed ${formatIST(r.confirmed_at)}`}
                  {r.unsubscribed_at && ` · unsubscribed ${formatIST(r.unsubscribed_at)}`}
                </p>
                <details className="mt-1 text-xs text-mist">
                  <summary className="w-fit cursor-pointer hover:text-white">Consent</summary>
                  {r.consent_text}
                </details>
              </div>
              <Pill tone={readerStatus[r.status][1]}>{readerStatus[r.status][0]}</Pill>
              <DeleteSubscriber id={r.id} email={r.email} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No subscribers found.</p>
      )}
      <div className="flex justify-between">
        {page > 1 ? <Link href={link(page - 1)} className="btn btn-ghost">Newer</Link> : <span />}
        {page * SUBSCRIBER_PAGE < total && <Link href={link(page + 1)} className="btn btn-ghost">Older</Link>}
      </div>
      <p className="text-xs text-mist">This list is private. People can be added only by signing up and confirming their address. Sign-ups without confirmation are deleted after 30 days.</p>
    </div>
  );
}
