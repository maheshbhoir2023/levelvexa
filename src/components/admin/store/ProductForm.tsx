"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/admin/actions";
import { lookupProduct, saveProduct } from "@/app/admin/store-actions";
import type { AdminStore } from "@/lib/store/admin-data";
import { PRODUCT_BUCKET } from "@/lib/env";
import { formatPrice } from "@/lib/store/rules";
import type { ProductInput } from "@/lib/store/validation";
import { formatIST } from "@/lib/time";
import { slugify } from "@/lib/validation";
import ImageUpload from "../ImageUpload";
import { Field, Notice, inputCls } from "../ui";

const target = { bucket: PRODUCT_BUCKET, folder: "products", id: "product-file", hint: "square or 4:3, white background", alt: "Product picture preview", contain: true };

export type ApiInfo = { imageFromShop: boolean; price: number | null; original: number | null; currency: string; at: string | null; error: string | null };

type Props = {
  id?: string;
  initial: ProductInput;
  stores: Pick<AdminStore, "id" | "store_name" | "price_policy" | "allowed_domains" | "affiliate_program_status" | "api">[];
  categories: { id: string; name: string }[];
  api?: ApiInfo;
};

/** A new version of the product (for example a new API price) starts the form again; the message stays. */
export default function ProductForm({ version, ...props }: Props & { version?: string }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  return <ProductFields key={version} {...props} result={result} setResult={setResult} />;
}

function ProductFields({
  id,
  initial,
  stores,
  categories,
  api,
  result,
  setResult,
}: Props & { result: ActionResult | null; setResult: (r: ActionResult) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState(initial);
  const [lookup, setLookup] = useState<string | null>(null);
  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};
  const store = stores.find((s) => s.id === f.store_id);
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const text = (k: "product_name" | "slug" | "brand" | "external_id" | "affiliate_url" | "image_license" | "current_price" | "original_price") => ({
    id: `p-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    "aria-invalid": !!errors[k],
    className: inputCls,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveProduct({ ...f, id });
      setResult(r);
      if (r.ok && !id && r.id) router.push(`/admin/store/products/${r.id}?saved=1`);
      else if (r.ok) router.refresh();
    });
  };
  const load = () =>
    start(async () => {
      const r = await lookupProduct(f.store_id, f.external_id.trim());
      if (!r.ok) return setLookup(r.error);
      setLookup("Loaded. Check the details, then save. The price and picture are added when you save.");
      setF((x) => ({
        ...x,
        product_name: r.name?.slice(0, 200) ?? x.product_name,
        slug: id || !r.name ? x.slug : slugify(r.name).slice(0, 80).replace(/-+$/, ""),
        brand: r.brand?.slice(0, 80) ?? x.brand,
        affiliate_url: r.url ?? x.affiliate_url,
      }));
    });

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[1.5fr_1fr] xl:items-start">
      <div className="space-y-5 rounded-2xl border border-line bg-panel p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Shop" htmlFor="p-store" error={errors.store_id}>
            <select id="p-store" value={f.store_id} // a price belongs to one shop
              onChange={(e) => setF((x) => ({ ...x, store_id: e.target.value, current_price: "", original_price: "", availability_status: "unknown" }))} className={inputCls} required>
              <option value="">Choose a shop</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.store_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Category" htmlFor="p-category" error={errors.category_id}>
            <select id="p-category" value={f.category_id} onChange={(e) => set("category_id", e.target.value)} className={inputCls} required>
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Product ID in the shop (optional)" htmlFor="p-external_id" error={errors.external_id} hint={store?.api ? `${store.api.idHint}. Needed for automatic prices.` : "The SKU or product ID from the feed of your affiliate network."}>
          <div className="flex gap-2">
            <input {...text("external_id")} />
            {store?.api && (
              <button type="button" onClick={load} disabled={pending || !f.external_id.trim()} className="btn btn-ghost shrink-0 disabled:opacity-40">
                Load details
              </button>
            )}
          </div>
        </Field>
        {lookup && <Notice kind="info">{lookup}</Notice>}

        <Field label="Product name" htmlFor="p-product_name" error={errors.product_name}>
          <input
            {...text("product_name")}
            onChange={(e) => {
              const name = e.target.value;
              setF((x) => ({ ...x, product_name: name, ...(!id && x.slug === slugify(x.product_name) ? { slug: slugify(name) } : {}) }));
            }}
            required
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Brand" htmlFor="p-brand" error={errors.brand}>
            <input {...text("brand")} required />
          </Field>
          <Field label="URL slug" htmlFor="p-slug" error={errors.slug} hint={id ? "Changing it changes the product address." : undefined}>
            <input {...text("slug")} required />
          </Field>
        </div>
        <Field label="Description" htmlFor="p-description" error={errors.description} hint="Write your own text. Do not copy the text of the shop." counter={{ value: f.description.length, max: 2000 }}>
          <textarea id="p-description" rows={6} value={f.description} onChange={(e) => set("description", e.target.value)} className={inputCls} />
        </Field>
        <Field
          label="Affiliate link"
          htmlFor="p-affiliate_url"
          error={errors.affiliate_url}
          hint={store ? `Copy it from your affiliate account. Registered websites: ${store.allowed_domains.join(", ")}. It is saved without changes.` : "Choose a shop first."}
        >
          <input {...text("affiliate_url")} type="url" placeholder="https://" spellCheck={false} />
        </Field>
      </div>

      <div className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Visibility</h2>
          {(
            [
              ["is_active", "Active: show on the website"],
              ["is_featured", "Featured product"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} className="size-5 accent-[#b14dff]" />
              {label}
            </label>
          ))}
          {store && store.affiliate_program_status !== "approved" && (
            <Notice kind="info">Products of {store.store_name} stay hidden until the program status is “Approved” in Affiliate Stores.</Notice>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Price</h2>
          {store?.price_policy === "api_only" ? (
            <>
              {api?.price ? (
                <p className="text-sm">
                  <span className="font-semibold">{formatPrice(api.price, api.currency)}</span>
                  {api.original && <s className="ml-2 text-mist">{formatPrice(api.original, api.currency)}</s>}
                  <span className="block text-mist">Updated {formatIST(api.at)}</span>
                </p>
              ) : (
                <p className="text-sm text-mist">No price yet. Visitors see “See the current price on {store.store_name}”.</p>
              )}
              <p className="text-sm text-mist">
                {store.store_name} allows prices only from its official API, so a price cannot be typed in.
                {store.api && store.api.missing.length > 0 && ` Not connected yet. Missing: ${store.api.missing.join(", ")}.`}
              </p>
              {api?.error && <Notice kind="error">Last update: {api.error}</Notice>}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Current price (₹)" htmlFor="p-current_price" error={errors.current_price}>
                  <input {...text("current_price")} inputMode="decimal" />
                </Field>
                <Field label="Original price (₹)" htmlFor="p-original_price" error={errors.original_price}>
                  <input {...text("original_price")} inputMode="decimal" />
                </Field>
              </div>
              <Field label="Availability" htmlFor="p-stock">
                <select id="p-stock" value={f.availability_status} onChange={(e) => set("availability_status", e.target.value as ProductInput["availability_status"])} className={inputCls}>
                  <option value="unknown">Not known</option>
                  <option value="in_stock">In stock</option>
                  <option value="limited">Only a few left</option>
                  <option value="out_of_stock">Out of stock</option>
                </select>
              </Field>
              <p className="text-sm text-mist">Enter only prices that you see in the shop right now. The discount is calculated. Old prices are hidden automatically until you confirm them again.</p>
            </>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Picture</h2>
          {api?.imageFromShop && <p className="text-sm text-mist">This picture comes from the official API and is updated with the price.</p>}
          <ImageUpload value={f.product_image_url} onChange={(url) => set("product_image_url", url)} error={errors.product_image_url} target={target} />
          {f.product_image_url && !(api?.imageFromShop && f.product_image_url === initial.product_image_url) && (
            <Field label="Why may you use this picture?" htmlFor="p-image_license" error={errors.image_license} hint="For example: own photo, press kit of the brand, or written permission.">
              <input {...text("image_license")} />
            </Field>
          )}
          <p className="text-xs text-mist">Do not upload pictures copied from a shop. Without a picture, the website shows its own illustration.</p>
        </section>

        {result && <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>}
        <button disabled={pending} className="btn btn-primary w-full">
          {pending ? "Please wait..." : id ? "Save changes" : "Add product"}
        </button>
      </div>
    </form>
  );
}
