"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/admin/actions";
import { approveNewsletter, createNewsletter, saveNewsletter, sendTestMail, setNewsletterStatus } from "@/app/admin/growth-actions";
import Icon from "@/components/Icon";
import type { NewsletterContent } from "@/lib/growth/newsletter";
import { ActionButton, Result } from "../AutomationControls";
import { Field, inputCls } from "../ui";

export function NewIssue({ today }: { today: string }) {
  const [kind, setKind] = useState<"weekly" | "daily">("weekly");
  const [date, setDate] = useState(today);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-semibold">
        Type
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${inputCls} mt-1.5 font-normal`}>
          <option value="weekly">Gaming Weekly</option>
          <option value="daily">Daily digest</option>
        </select>
      </label>
      <label className="text-sm font-semibold">
        Day of the issue
        <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1.5 font-normal [color-scheme:dark]`} />
      </label>
      <ActionButton label="Create draft" busyLabel="Creating..." icon="plus" primary run={() => createNewsletter(kind, date)} />
    </div>
  );
}

type Item = { id: string; name: string };
type Letter = { id: string; status: string; subject: string; preheader: string; content: NewsletterContent; updated_at: string; date: string; time: string; audience: number };

/** Editor with a preview of exactly the email that readers get. */
export default function NewsletterEditor({ letter, articles, products, html, mailMissing, addressMissing, stopped }: { letter: Letter; articles: Item[]; products: Item[]; html: string; mailMissing: string[]; addressMissing: boolean; stopped: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const [v, setV] = useState({ subject: letter.subject, preheader: letter.preheader, date: letter.date, time: letter.time });
  const [c, setC] = useState(letter.content);
  const [dirty, setDirty] = useState(false);
  // After a save the fields show the saved version, and the message stays visible
  const [version, setVersion] = useState(letter.updated_at);
  if (version !== letter.updated_at) {
    setVersion(letter.updated_at);
    setV({ subject: letter.subject, preheader: letter.preheader, date: letter.date, time: letter.time });
    setC(letter.content);
    setDirty(false);
  }
  const draft = letter.status === "draft";

  const change = (next: Partial<typeof v>) => {
    setV({ ...v, ...next });
    setDirty(true);
  };
  const content = (next: Partial<NewsletterContent>) => {
    setC({ ...c, ...next });
    setDirty(true);
  };
  const act = (run: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await run();
      setR(res);
      if (res.ok) setDirty(false);
      router.refresh();
    });
  const release = (i: number, next: Partial<NewsletterContent["releases"][number]>) => content({ releases: c.releases.map((x, n) => (n === i ? { ...x, ...next } : x)) });
  const ready = draft && !dirty && !pending && !mailMissing.length && !addressMissing && letter.audience > 0;
  const people = `${letter.audience.toLocaleString("en-IN")} confirmed ${letter.audience === 1 ? "subscriber" : "subscribers"}`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
      <div className="space-y-6">
        <fieldset disabled={!draft} className="space-y-5 rounded-2xl border border-line bg-panel p-5">
          <Field label="Subject" htmlFor="letter-subject" counter={{ value: v.subject.length, max: 150 }}>
            <input id="letter-subject" value={v.subject} onChange={(e) => change({ subject: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Preview text" htmlFor="letter-pre" counter={{ value: v.preheader.length, max: 200 }} hint="Shown next to the subject in many mail programs.">
            <input id="letter-pre" value={v.preheader} onChange={(e) => change({ preheader: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Introduction" htmlFor="letter-intro" counter={{ value: c.intro.length, max: 1500 }}>
            <textarea id="letter-intro" rows={4} value={c.intro} onChange={(e) => content({ intro: e.target.value })} className={inputCls} />
          </Field>
          <Picker label="Stories" hint="The first story is shown large." items={articles} chosen={c.articles} max={12} onChange={(ids) => content({ articles: ids })} />
          <div>
            <p className="text-sm font-semibold">Upcoming game releases</p>
            <p className="mb-2 text-xs text-mist">Enter only dates from an official announcement, and add its link.</p>
            <ul className="space-y-3">
              {c.releases.map((x, i) => (
                <li key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2">
                  <input aria-label={`Game ${i + 1}`} placeholder="Game" value={x.title} onChange={(e) => release(i, { title: e.target.value })} className={inputCls} />
                  <input aria-label={`Release date ${i + 1}`} placeholder="Release date" value={x.date} onChange={(e) => release(i, { date: e.target.value })} className={inputCls} />
                  <input aria-label={`Platforms ${i + 1}`} placeholder="Platforms (optional)" value={x.platforms} onChange={(e) => release(i, { platforms: e.target.value })} className={inputCls} />
                  <input aria-label={`Official source ${i + 1}`} type="url" placeholder="https:// official source" value={x.source} onChange={(e) => release(i, { source: e.target.value })} className={inputCls} />
                  <button type="button" onClick={() => content({ releases: c.releases.filter((_, n) => n !== i) })} className="w-fit text-sm text-mist hover:text-white">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {c.releases.length < 8 && (
              <button type="button" onClick={() => content({ releases: [...c.releases, { title: "", date: "", platforms: "", source: "" }] })} className="btn btn-ghost mt-3">
                <Icon name="plus" size={16} /> Add release
              </button>
            )}
          </div>
          <Picker label="Featured gaming deals" hint="Only readers who agreed to product offers see this part. Prices are never in the email, because they can change." items={products} chosen={c.products} max={6} onChange={(ids) => content({ products: ids })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Send on" htmlFor="letter-date">
              <input id="letter-date" type="date" value={v.date} onChange={(e) => change({ date: e.target.value })} className={`${inputCls} [color-scheme:dark]`} />
            </Field>
            <Field label="Time (IST)" htmlFor="letter-time">
              <input id="letter-time" type="time" value={v.time} onChange={(e) => change({ time: e.target.value })} className={`${inputCls} [color-scheme:dark]`} />
            </Field>
          </div>
          {draft && (
            <button type="button" disabled={pending || !dirty} onClick={() => act(() => saveNewsletter(letter.id, { ...v, content: c }))} className="btn btn-ghost disabled:opacity-50">
              {pending ? "Working..." : "Save changes"}
            </button>
          )}
        </fieldset>

        <section aria-label="Approval" className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Approve and send</h2>
          <p className="text-sm text-mist">This issue goes to {people}.</p>
          {mailMissing.length > 0 && <p className="text-sm text-amber-200">The email service is not set up. Missing settings: {mailMissing.join(", ")}</p>}
          {addressMissing && <p className="text-sm text-amber-200">Add your postal address in Automation Settings. The law in many countries asks for it in every newsletter.</p>}
          {stopped && <p className="text-sm text-amber-200">Growth automation is paused. Planned issues are not sent until you switch it on.</p>}
          {dirty && <p className="text-sm text-amber-200">Save your changes first. You approve the saved version.</p>}
          <div className="flex flex-wrap items-start gap-2">
            <button type="button" disabled={!ready} onClick={() => act(() => approveNewsletter(letter.id, letter.updated_at, false))} className="btn btn-primary disabled:opacity-50">
              <Icon name="calendar" size={16} /> Approve for the planned time
            </button>
            <button type="button" disabled={!ready || stopped} onClick={() => window.confirm(`Send this newsletter now to ${people}?`) && act(() => approveNewsletter(letter.id, letter.updated_at, true))} className="btn btn-ghost disabled:opacity-50">
              <Icon name="send" size={16} /> Approve and send now
            </button>
            {(letter.status === "approved" || letter.status === "draft") && <ActionButton label="Send a test to me" busyLabel="Sending..." icon="mail" disabled={dirty || mailMissing.length > 0} run={() => sendTestMail(letter.id)} />}
            {letter.status === "approved" && (
              <button type="button" disabled={pending} onClick={() => act(() => setNewsletterStatus(letter.id, "draft"))} className="btn btn-ghost">
                Take the approval back
              </button>
            )}
            {["draft", "approved", "sending"].includes(letter.status) && (
              <button type="button" disabled={pending} onClick={() => window.confirm("Cancel this newsletter? This cannot be undone.") && act(() => setNewsletterStatus(letter.id, "cancelled"))} className="btn text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
                Cancel issue
              </button>
            )}
          </div>
          <Result r={r} />
        </section>
      </div>

      <section aria-label="Preview" className="h-fit rounded-2xl border border-line bg-panel p-5 xl:sticky xl:top-6">
        <h2 className="font-display text-lg font-bold">Preview</h2>
        <p className="mb-3 mt-1 text-sm text-mist">The saved version, with the deals part.</p>
        <iframe title="Newsletter preview" sandbox="" srcDoc={html} className="h-[75vh] w-full rounded-xl border border-line bg-void" />
      </section>
    </div>
  );
}

/** Chosen entries in their order, and a list to add more. */
function Picker({ label, hint, items, chosen, max, onChange }: { label: string; hint: string; items: Item[]; chosen: string[]; max: number; onChange: (ids: string[]) => void }) {
  const swap = (i: number) => onChange(chosen.map((x, n) => (n === i - 1 ? chosen[i] : n === i ? chosen[i - 1] : x)));
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <p className="mb-2 text-xs text-mist">{hint}</p>
      <ol className="space-y-1.5">
        {chosen.map((id, i) => {
          const name = items.find((x) => x.id === id)?.name ?? "Not public any more";
          return (
            <li key={id} className="flex items-center gap-2 rounded-lg bg-panel-2 py-1 pl-3 pr-1 text-sm">
              <span className="min-w-0 flex-1 break-words">
                {i + 1}. {name}
              </span>
              <button type="button" disabled={!i} onClick={() => swap(i)} aria-label={`Move up: ${name}`} className="grid size-9 place-items-center rounded-lg text-mist hover:text-white disabled:opacity-30">
                <Icon name="arrow" size={14} className="-rotate-90" />
              </button>
              <button type="button" onClick={() => onChange(chosen.filter((x) => x !== id))} aria-label={`Remove: ${name}`} className="grid size-9 place-items-center rounded-lg text-mist hover:text-white">
                <Icon name="close" size={14} />
              </button>
            </li>
          );
        })}
      </ol>
      {chosen.length < max && (
        <select aria-label={`Add to ${label}`} value="" onChange={(e) => onChange([...chosen, e.target.value])} className={`${inputCls} mt-2`}>
          <option value="" disabled>
            {items.length ? "Add..." : "Nothing available"}
          </option>
          {items
            .filter((x) => !chosen.includes(x.id))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
      )}
    </div>
  );
}
