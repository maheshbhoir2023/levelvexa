"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { saveCategory, type ActionResult } from "@/app/admin/actions";
import type { FieldErrors } from "@/lib/validation";
import { slugify } from "@/lib/validation";
import { Field, Modal, Notice, inputCls } from "./ui";

type Cat = { id: string; name: string; slug: string; description: string | null; image_url: string | null; is_active: boolean; articleCount: number };
type Form = { id?: string; name: string; slug: string; description: string; image_url: string; is_active: boolean };

const blank: Form = { name: "", slug: "", description: "", image_url: "", is_active: true };

export default function CategoryManager({ categories }: { categories: Cat[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<ActionResult | null>(null);

  const submit = (f: Form) =>
    start(async () => {
      const r = await saveCategory(f);
      setResult(r);
      setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      if (r.ok) {
        setForm(null);
        router.refresh();
      }
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            setErrors({});
            setResult(null);
            setForm(blank);
          }}
          className="btn btn-primary"
        >
          <Icon name="plus" size={18} /> Add category
        </button>
        {result && !form && <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <article key={c.id} className={`rounded-2xl border bg-panel p-5 ${c.is_active ? "border-line" : "border-dashed border-line opacity-70"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">{c.name}</h2>
                <p className="text-xs text-mist">/{c.slug}</p>
              </div>
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${c.is_active ? "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40" : "bg-white/5 text-mist ring-line"}`}>
                {c.is_active ? "Active" : "Hidden"}
              </span>
            </div>
            {c.description && <p className="mt-2 text-sm text-mist">{c.description}</p>}
            <p className="mt-3 text-sm">
              {c.articleCount} article{c.articleCount === 1 ? "" : "s"}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => {
                  setErrors({});
                  setResult(null);
                  setForm({ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", image_url: c.image_url ?? "", is_active: c.is_active });
                }}
                className="btn btn-ghost h-10 text-sm"
              >
                <Icon name="edit" size={16} /> Edit
              </button>
              <button
                onClick={() => submit({ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", image_url: c.image_url ?? "", is_active: !c.is_active })}
                disabled={pending}
                className="btn btn-ghost h-10 text-sm"
              >
                {c.is_active ? "Hide" : "Activate"}
              </button>
            </div>
          </article>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit category" : "Add category"}>
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(form);
            }}
            className="space-y-4"
          >
            <Field label="Name" htmlFor="cat-name" error={errors.name}>
              <input
                id="cat-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value, ...(!form.id ? { slug: slugify(e.target.value) } : {}) })}
                className={inputCls}
                required
              />
            </Field>
            <Field label="Slug" htmlFor="cat-slug" error={errors.slug} hint={form.id ? "Changing a slug changes the category URL." : undefined}>
              <input id="cat-slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} className={inputCls} required />
            </Field>
            <Field label="Description" htmlFor="cat-desc" error={errors.description} counter={{ value: form.description.length, max: 300 }}>
              <textarea id="cat-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Image URL (optional)" htmlFor="cat-img" error={errors.image_url}>
              <input id="cat-img" type="url" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." className={inputCls} />
            </Field>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="size-5 accent-[#b14dff]" />
              Active (visible on the website and in the editor)
            </label>
            {result && !result.ok && <Notice kind="error">{result.error}</Notice>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="btn btn-ghost">
                Cancel
              </button>
              <button disabled={pending} className="btn btn-primary">
                {pending ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
