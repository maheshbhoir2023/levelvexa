"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import type { ActionResult } from "@/app/admin/actions";
import { saveStore } from "@/app/admin/store-actions";
import type { ProgramStatus } from "@/lib/database.types";
import type { AdminStore } from "@/lib/store/admin-data";
import type { StoreInput } from "@/lib/store/validation";
import { Field, Modal, Notice, inputCls } from "../ui";

const statuses: Record<ProgramStatus, [label: string, cls: string]> = {
  not_applied: ["Not applied", "bg-white/5 text-mist ring-line"],
  pending: ["Waiting for approval", "bg-amber-400/10 text-amber-200 ring-amber-300/40"],
  approved: ["Approved", "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40"],
  rejected: ["Rejected", "bg-rose-500/10 text-rose-300 ring-rose-400/40"],
  suspended: ["Suspended", "bg-rose-500/10 text-rose-300 ring-rose-400/40"],
};

type Form = StoreInput & { id?: string };
const blank: Form = { store_name: "", provider_code: "", affiliate_program_status: "not_applied", allowed_domains: "", tracking_id: "", price_max_age_hours: 24, disclosure: "", is_active: true };

export default function StoreManager({ stores }: { stores: AdminStore[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Form | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};
  const open = (f: Form) => {
    setResult(null);
    setForm(f);
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => f && { ...f, [k]: v });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => open(blank)} className="btn btn-primary">
          <Icon name="plus" size={18} /> Add shop
        </button>
        {result?.ok && !form && <Notice kind="ok">{result.message}</Notice>}
      </div>
      <ul className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {stores.map((s) => (
          <li key={s.id} className={`flex flex-col rounded-2xl border border-line bg-panel p-5 ${s.is_active ? "" : "opacity-70"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">{s.store_name}</h2>
                <p className="text-xs text-mist">{s.provider_code}</p>
              </div>
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${statuses[s.affiliate_program_status][1]}`}>{statuses[s.affiliate_program_status][0]}</span>
            </div>
            <dl className="mt-4 flex-1 space-y-2 text-sm">
              {(
                [
                  ["Websites", s.allowed_domains.join(", ")],
                  ["Tracking ID", s.tracking_id ?? "Not set"],
                  ["Prices", s.price_policy === "api_only" ? "Only from the official API" : "Checked by an admin, or from a network feed"],
                  ["Hidden after", `${s.price_max_age_hours} hours`],
                  ["API", s.api ? (s.api.missing.length ? `${s.api.label}: missing ${s.api.missing.join(", ")}` : `${s.api.label}: keys are set`) : "None. Use links and feed files."],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                  <dt className="text-mist">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              onClick={() => open({ ...s, allowed_domains: s.allowed_domains.join("\n"), tracking_id: s.tracking_id ?? "", disclosure: s.disclosure ?? "" })}
              className="btn btn-ghost mt-4 h-10 w-fit text-sm"
            >
              <Icon name="edit" size={16} /> Edit
            </button>
          </li>
        ))}
      </ul>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? `Edit ${form.store_name}` : "Add shop"}>
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                // only the editable fields
                const { id, store_name, provider_code, affiliate_program_status, allowed_domains, tracking_id, price_max_age_hours, disclosure, is_active } = form;
                const r = await saveStore({ id, store_name, provider_code, affiliate_program_status, allowed_domains, tracking_id, price_max_age_hours, disclosure, is_active });
                setResult(r);
                if (r.ok) {
                  setForm(null);
                  router.refresh();
                }
              });
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="s-name" error={errors.store_name}>
                <input id="s-name" value={form.store_name} onChange={(e) => set("store_name", e.target.value)} className={inputCls} required />
              </Field>
              {!form.id && (
                <Field label="Short code" htmlFor="s-code" error={errors.provider_code} hint="Cannot be changed later.">
                  <input id="s-code" value={form.provider_code} onChange={(e) => set("provider_code", e.target.value)} placeholder="my_shop" className={inputCls} required />
                </Field>
              )}
            </div>
            <Field label="Affiliate program status" htmlFor="s-status" hint="Choose Approved only after the program accepted LevelVexa. Products are visible only then.">
              <select id="s-status" value={form.affiliate_program_status} onChange={(e) => set("affiliate_program_status", e.target.value as ProgramStatus)} className={inputCls}>
                {Object.entries(statuses).map(([v, [label]]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Registered websites" htmlFor="s-domains" error={errors.allowed_domains} hint="One per line. View Deal can open only these websites. Add the link domain of your affiliate network if it uses one.">
              <textarea id="s-domains" rows={3} value={form.allowed_domains} onChange={(e) => set("allowed_domains", e.target.value)} className={inputCls} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tracking ID (optional)" htmlFor="s-tracking" error={errors.tracking_id} hint="Amazon tag or Flipkart affiliate ID. Never enter a password or API key.">
                <input id="s-tracking" value={form.tracking_id} onChange={(e) => set("tracking_id", e.target.value)} className={inputCls} />
              </Field>
              <Field label="Hide prices after (hours)" htmlFor="s-hours" error={errors.price_max_age_hours} hint="Amazon and Flipkart: 24 at most.">
                <input id="s-hours" type="number" min={2} max={168} value={form.price_max_age_hours} onChange={(e) => set("price_max_age_hours", Number(e.target.value))} className={inputCls} required />
              </Field>
            </div>
            <Field label="Disclosure text" htmlFor="s-disclosure" error={errors.disclosure} hint="Shown on the website only while the status is Approved.">
              <textarea id="s-disclosure" rows={3} value={form.disclosure} onChange={(e) => set("disclosure", e.target.value)} className={inputCls} />
            </Field>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} className="size-5 accent-[#b14dff]" />
              Active
            </label>
            {result && !result.ok && <Notice kind="error">{result.error}</Notice>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="btn btn-ghost">
                Cancel
              </button>
              <button disabled={pending} className="btn btn-primary">
                {pending ? "Saving..." : "Save shop"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
