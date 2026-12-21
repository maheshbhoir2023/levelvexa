"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import type { ActionResult } from "@/app/admin/actions";
import { deleteProduct, setProductFlag } from "@/app/admin/store-actions";
import type { AdminProduct } from "@/lib/store/admin-data";
import { formatPrice } from "@/lib/store/rules";
import { Modal, Notice, inputCls } from "../ui";

type Row = Pick<AdminProduct, "id" | "product_name" | "slug" | "brand" | "category" | "store_name" | "current_price" | "currency" | "priceShown" | "is_active" | "is_featured" | "hidden">;

export function LiveBadge({ hidden }: { hidden: string | null }) {
  return (
    <span className={`inline-block w-fit rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${hidden ? "bg-white/5 text-mist ring-line" : "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40"}`}>
      {hidden ?? "On the website"}
    </span>
  );
}

export default function ProductTable({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [remove, setRemove] = useState<Row | null>(null);
  const term = q.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      (!term || `${r.product_name} ${r.brand} ${r.category} ${r.store_name} ${r.slug}`.toLowerCase().includes(term)) &&
      (filter === "all" || (filter === "live" && !r.hidden) || (filter === "hidden" && !!r.hidden) || (filter === "featured" && r.is_featured)),
  );
  const run = (work: () => Promise<ActionResult>) =>
    start(async () => {
      setResult(await work());
      setRemove(null);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
          <label htmlFor="product-search" className="sr-only">
            Search products
          </label>
          <input id="product-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, brand, category or shop" className={`${inputCls} pl-10`} />
        </div>
        <label htmlFor="product-filter" className="sr-only">
          Filter products
        </label>
        <select id="product-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className={`${inputCls} sm:w-52`}>
          <option value="all">All products</option>
          <option value="live">On the website</option>
          <option value="hidden">Not visible</option>
          <option value="featured">Featured</option>
        </select>
      </div>
      {result && <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">{rows.length ? "No product matches." : "No products yet. Add your first product."}</p>
      ) : (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-4 sm:px-5">
          {visible.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:gap-5">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/store/products/${r.id}`} className="font-semibold hover:text-neon-soft">
                  {r.product_name}
                </Link>
                <p className="mt-0.5 text-sm text-mist">
                  {r.brand || "No brand"} · {r.category} · {r.store_name}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:w-96 lg:justify-between">
                <LiveBadge hidden={r.hidden} />
                <span className="text-sm">
                  {r.current_price === null ? <span className="text-mist">No price</span> : formatPrice(r.current_price, r.currency)}
                  {r.current_price !== null && !r.priceShown && <span className="block text-xs text-amber-200">Too old, hidden</span>}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} aria-pressed={r.is_featured} onClick={() => run(() => setProductFlag(r.id, "is_featured", !r.is_featured))} className="btn btn-ghost h-10 px-3 text-sm">
                  {r.is_featured ? "Unfeature" : "Feature"}
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => setProductFlag(r.id, "is_active", !r.is_active))} className="btn btn-ghost h-10 px-3 text-sm">
                  {r.is_active ? "Deactivate" : "Activate"}
                </button>
                <Link href={`/admin/store/products/${r.id}`} className="btn btn-ghost h-10 px-3 text-sm">
                  Edit
                </Link>
                <button type="button" disabled={pending} onClick={() => setRemove(r)} className="btn h-10 px-3 text-sm text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!remove} onClose={() => setRemove(null)} title="Delete this product?">
        <p className="text-mist">“{remove?.product_name}” will be deleted for good. If you only want to hide it, deactivate it instead.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => setRemove(null)} className="btn btn-ghost">
            Keep product
          </button>
          <button type="button" disabled={pending} onClick={() => remove && run(() => deleteProduct(remove.id))} className="btn bg-rose-600 text-white hover:bg-rose-500">
            {pending ? "Deleting..." : "Delete product"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
