"use client";

import { useState } from "react";
import {
  addCampaign,
  addIncome,
  createPosts,
  decideAdvice,
  deleteIncome,
  deleteSubscriber,
  reviewArticleSeo,
  runGrowthNow,
  saveAccount,
  saveGrowthSettings,
  savePlacement,
  setAdsEnabled,
  setCampaignStatus,
  type AccountInput,
  type AdInput,
  type CampaignInput,
  type GrowthSettings,
  type IncomeInput,
} from "@/app/admin/growth-actions";
import { ActionButton, SettingsForm } from "../AutomationControls";
import { Field, inputCls } from "../ui";

const dark = `${inputCls} [color-scheme:dark]`;

function Check({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex gap-3 text-sm ${disabled ? "opacity-60" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#b14dff]" />
      <span>
        <b>{label}</b>
        {hint && <span className="block text-mist">{hint}</span>}
      </span>
    </label>
  );
}

// ---- Social -----------------------------------------------------------------------------
export function CreatePosts({ articles }: { articles: { id: string; title: string }[] }) {
  const [id, setId] = useState("");
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 basis-72 text-sm font-semibold">
        Published article without posts
        <select value={id} onChange={(e) => setId(e.target.value)} className={`${inputCls} mt-1.5 font-normal`}>
          <option value="">{articles.length ? "Choose an article" : "All published articles have posts"}</option>
          {articles.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
      </label>
      <PreparePosts articleId={id} />
    </div>
  );
}

export function PreparePosts({ articleId }: { articleId: string }) {
  return <ActionButton label="Prepare social posts" busyLabel="Writing drafts..." icon="edit" primary disabled={!articleId} run={() => createPosts(articleId)} />;
}

export function AccountForm({ account, name, missing, canUseApi }: { account: AccountInput; name: string; missing: string[]; canUseApi: boolean }) {
  const [v, setV] = useState(account);
  const key = account.platform;
  return (
    <SettingsForm save={() => saveAccount(v)} button={`Save ${name}`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account name" htmlFor={`${key}-handle`}>
          <input id={`${key}-handle`} value={v.handle} onChange={(e) => setV({ ...v, handle: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Link to the profile" htmlFor={`${key}-url`} hint="Used in the structured data of the website.">
          <input id={`${key}-url`} type="url" value={v.profile_url} onChange={(e) => setV({ ...v, profile_url: e.target.value })} className={inputCls} />
        </Field>
      </div>
      <Check label="Prepare posts" checked={v.enabled} onChange={(enabled) => setV({ ...v, enabled })} />
      <Check
        label="Publish approved posts automatically"
        hint={!canUseApi ? "Not possible: YouTube needs a finished video file." : missing.length ? `Official API not connected. Missing settings: ${missing.join(", ")}` : "Official API connected. Only posts that you approved are sent."}
        checked={v.use_api}
        disabled={!v.use_api && (!canUseApi || missing.length > 0)}
        onChange={(use_api) => setV({ ...v, use_api })}
      />
    </SettingsForm>
  );
}

// ---- Subscribers --------------------------------------------------------------------------
export function DeleteSubscriber({ id, email }: { id: string; email: string }) {
  return <ActionButton label="Delete" busyLabel="Deleting..." icon="trash" run={() => deleteSubscriber(id)} confirm={`Delete ${email} and the sending history? This cannot be undone.`} />;
}

// ---- Ads ------------------------------------------------------------------------------------
export function AdsSwitch({ enabled, ready }: { enabled: boolean; ready: boolean }) {
  return enabled ? (
    <ActionButton key="off" label="Switch all ads off" busyLabel="Switching off..." icon="close" run={() => setAdsEnabled(false)} />
  ) : (
    <ActionButton key="on" label="Switch ads on" busyLabel="Switching on..." icon="bolt" primary disabled={!ready} run={() => setAdsEnabled(true)} confirm="Switch ads on? Do this only after Google has approved the website." />
  );
}

export function PlacementForm({ ad, positions, fixedDevice }: { ad: AdInput; positions: [number, string][]; fixedDevice: boolean }) {
  const [v, setV] = useState({ ...ad, position: positions.some(([n]) => n === ad.position) || !positions.length ? ad.position : positions[0][0] });
  return (
    <SettingsForm save={() => savePlacement(v)} button="Save">
      <Check label="Active" checked={v.enabled} onChange={(enabled) => setV({ ...v, enabled })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Ad unit number" htmlFor={`${ad.key}-slot`}>
          <input id={`${ad.key}-slot`} inputMode="numeric" value={v.ad_slot} onChange={(e) => setV({ ...v, ad_slot: e.target.value })} className={inputCls} />
        </Field>
        {positions.length > 0 && (
          <Field label="Position" htmlFor={`${ad.key}-pos`}>
            <select id={`${ad.key}-pos`} value={v.position} onChange={(e) => setV({ ...v, position: Number(e.target.value) })} className={inputCls}>
              {positions.map(([n, text]) => (
                <option key={n} value={n}>
                  {text}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!fixedDevice && (
          <Field label="Devices" htmlFor={`${ad.key}-dev`}>
            <select id={`${ad.key}-dev`} value={v.devices} onChange={(e) => setV({ ...v, devices: e.target.value as AdInput["devices"] })} className={inputCls}>
              <option value="all">All</option>
              <option value="desktop">Computers only</option>
              <option value="mobile">Phones and tablets only</option>
            </select>
          </Field>
        )}
      </div>
    </SettingsForm>
  );
}

// ---- Campaigns and income ----------------------------------------------------------------
const emptyCampaign: CampaignInput = { name: "", kind: "sponsorship", partner: "", notes: "", starts_on: "", ends_on: "" };
export function CampaignForm() {
  const [v, setV] = useState(emptyCampaign);
  const text = (key: "name" | "partner" | "notes" | "starts_on" | "ends_on", label: string, type = "text") => (
    <Field label={label} htmlFor={`campaign-${key}`}>
      <input id={`campaign-${key}`} type={type} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={dark} />
    </Field>
  );
  return (
    <SettingsForm
      save={async () => {
        const r = await addCampaign(v);
        if (r.ok) setV(emptyCampaign);
        return r;
      }}
      button="Save campaign"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {text("name", "Name")}
        <Field label="Type" htmlFor="campaign-kind">
          <select id="campaign-kind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as CampaignInput["kind"] })} className={inputCls}>
            <option value="sponsorship">Sponsorship</option>
            <option value="partnership">Partnership</option>
            <option value="social">Social media</option>
            <option value="newsletter">Newsletter</option>
            <option value="other">Other</option>
          </select>
        </Field>
        {text("partner", "Partner (optional)")}
        {text("notes", "Notes (optional)")}
        {text("starts_on", "Start (optional)", "date")}
        {text("ends_on", "End (optional)", "date")}
      </div>
    </SettingsForm>
  );
}

export function CampaignButtons({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "draft" && <ActionButton label="Approve" busyLabel="Saving..." icon="check" run={() => setCampaignStatus(id, "approved")} />}
      {status === "approved" && <ActionButton label="Finish" busyLabel="Saving..." icon="check" run={() => setCampaignStatus(id, "finished")} />}
      {(status === "draft" || status === "approved") && <ActionButton label="Cancel" busyLabel="Saving..." icon="close" run={() => setCampaignStatus(id, "cancelled")} />}
    </div>
  );
}

export function IncomeForm({ today, campaigns }: { today: string; campaigns: { id: string; name: string }[] }) {
  const empty = { kind: "sponsorship" as IncomeInput["kind"], amount: "", currency: "INR", received_on: today, reference: "", campaign_id: "" };
  const [v, setV] = useState(empty);
  const set = (next: Partial<typeof v>) => setV({ ...v, ...next });
  return (
    <SettingsForm
      save={async () => {
        const r = await addIncome({ ...v, amount: Number(v.amount), campaign_id: v.campaign_id || null });
        if (r.ok) setV(empty);
        return r;
      }}
      button="Save income"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" htmlFor="income-kind">
          <select id="income-kind" value={v.kind} onChange={(e) => set({ kind: e.target.value as IncomeInput["kind"] })} className={inputCls}>
            <option value="sponsorship">Sponsorship</option>
            <option value="adsense">AdSense payment</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Received on" htmlFor="income-day">
          <input id="income-day" type="date" max={today} value={v.received_on} onChange={(e) => set({ received_on: e.target.value })} className={dark} />
        </Field>
        <Field label="Amount" htmlFor="income-amount">
          <input id="income-amount" type="number" min="0.01" step="0.01" value={v.amount} onChange={(e) => set({ amount: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Currency" htmlFor="income-currency">
          <input id="income-currency" maxLength={3} value={v.currency} onChange={(e) => set({ currency: e.target.value.toUpperCase() })} className={inputCls} />
        </Field>
        <Field label="Invoice or payment number" htmlFor="income-ref" hint="The proof that the money arrived.">
          <input id="income-ref" value={v.reference} onChange={(e) => set({ reference: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Campaign (optional)" htmlFor="income-campaign">
          <select id="income-campaign" value={v.campaign_id} onChange={(e) => set({ campaign_id: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </SettingsForm>
  );
}

export function DeleteIncome({ id, reference }: { id: string; reference: string }) {
  return <ActionButton label="Delete" busyLabel="Deleting..." icon="trash" run={() => deleteIncome(id)} confirm={`Delete the income entry ${reference}?`} />;
}

// ---- Advice, SEO, automation ---------------------------------------------------------------
export function AdviceButtons({ id, status }: { id: string; status: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "new" && <ActionButton label="Accept" busyLabel="Saving..." icon="check" run={() => decideAdvice(id, "accepted")} />}
      {status === "accepted" && <ActionButton label="Done" busyLabel="Saving..." icon="check" primary run={() => decideAdvice(id, "done")} />}
      <ActionButton label="Dismiss" busyLabel="Saving..." icon="close" run={() => decideAdvice(id, "dismissed")} />
    </div>
  );
}

export function ReviewArticle({ id }: { id: string }) {
  return <ActionButton label="Review with AI" busyLabel="Reviewing..." icon="bolt" run={() => reviewArticleSeo(id)} />;
}

export function RunGrowth({ task = "growth", label = "Run daily check now" }: { task?: "growth" | "social" | "newsletter"; label?: string }) {
  return <ActionButton label={label} busyLabel="Starting..." icon="refresh" run={() => runGrowthNow(task)} />;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function GrowthSettingsForm({ settings }: { settings: GrowthSettings }) {
  const [v, setV] = useState(settings);
  const set = (next: Partial<GrowthSettings>) => setV({ ...v, ...next });
  return (
    <SettingsForm save={() => saveGrowthSettings(v)} button="Save settings">
      <Check label="Growth automation is on" hint="When it is off, no reports are made, and approved posts and newsletters wait." checked={v.growth_enabled} onChange={(growth_enabled) => set({ growth_enabled })} />
      <Check label="Prepare social posts for new articles" hint="They stay drafts until you approve them." checked={v.social_drafts} onChange={(social_drafts) => set({ social_drafts })} />
      <Check label="Prepare newsletter drafts" hint="Nothing is sent before you approve it." checked={v.newsletter_drafts} onChange={(newsletter_drafts) => set({ newsletter_drafts })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Daily check (IST)" htmlFor="growth-time">
          <input id="growth-time" type="time" required value={v.growth_time} onChange={(e) => set({ growth_time: e.target.value })} className={dark} />
        </Field>
        <Field label="Weekly newsletter on" htmlFor="growth-weekday">
          <select id="growth-weekday" value={v.newsletter_weekday} onChange={(e) => set({ newsletter_weekday: Number(e.target.value) })} className={inputCls}>
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Newsletter time (IST)" htmlFor="growth-letter-time">
          <input id="growth-letter-time" type="time" required value={v.newsletter_time} onChange={(e) => set({ newsletter_time: e.target.value })} className={dark} />
        </Field>
      </div>
      <Field label="Postal address for the newsletter" htmlFor="growth-address" hint="Every reader sees it at the end of the email. Use a business address or a post office box.">
        <input id="growth-address" value={v.newsletter_address} onChange={(e) => set({ newsletter_address: e.target.value })} className={inputCls} />
      </Field>
    </SettingsForm>
  );
}
