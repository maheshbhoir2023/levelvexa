"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { filterProducts, type Filters, type Sort, type StoreProduct } from "@/lib/store/rules";
import { ProductGrid } from "./ProductCard";

const PAGE = 12;
const field = "h-11 w-full rounded-xl border border-line bg-panel px-3 text-base outline-none placeholder:text-mist focus:border-volt";
const sorts: [Sort, string][] = [
  ["featured", "Featured first"],
  ["newest", "Newest first"],
  ["price-asc", "Price: low to high"],
  ["price-desc", "Price: high to low"],
  ["discount", "Biggest discount"],
];
const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const amount = (text: string) => (/^\d+(\.\d+)?$/.test(text.trim()) ? Number(text) : null);

/** Search, filters and sorting for a list of products. */
export default function ProductExplorer({
  products,
  placement,
  categories,
  initial = {},
  initialSort = "featured",
  empty = "No products match. Try another word or remove a filter.",
}: {
  products: StoreProduct[];
  placement: string;
  categories?: { slug: string; name: string }[];
  initial?: Filters;
  initialSort?: Sort;
  empty?: string;
}) {
  const [f, setF] = useState<Filters>(initial);
  const [price, setPrice] = useState({ min: "", max: "" });
  const [sort, setSort] = useState<Sort>(initialSort);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const brands = useMemo(() => unique(products.map((p) => p.brand)), [products]);
  const stores = useMemo(() => unique(products.map((p) => p.store)), [products]);
  const priced = products.filter((p) => p.price !== null).length;
  const results = useMemo(() => filterProducts(products, { ...f, min: amount(price.min), max: amount(price.max) }, sort), [products, f, price, sort]);

  const set = (change: Filters) => {
    setF({ ...f, ...change });
    setShown(PAGE);
  };
  const active = [f.category, f.brand, f.store, f.inStock, f.deals, price.min, price.max].filter(Boolean).length;
  const clear = () => {
    setF({ q: f.q });
    setPrice({ min: "", max: "" });
    setShown(PAGE);
  };
  const sortsByPrice = sort === "price-asc" || sort === "price-desc";

  const choice = (id: string, label: string, value: string | undefined, options: [string, string][], onChange: (v: string) => void, all: string) => (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={field}>
        <option value="">{all}</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
          <label htmlFor="store-q" className="sr-only">
            Search products
          </label>
          <input id="store-q" type="search" value={f.q ?? ""} onChange={(e) => set({ q: e.target.value })} placeholder="Search products or brands" className={`${field} pl-10`} />
        </div>
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 sm:w-52">
            <label htmlFor="store-sort" className="sr-only">
              Sort products
            </label>
            <select id="store-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={field}>
              {sorts.map(([v, text]) => (
                <option key={v} value={v}>
                  {text}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="store-filters" className="btn btn-ghost shrink-0">
            Filters{active > 0 && <span className="rounded-full bg-neon px-1.5 text-xs font-bold leading-5 text-white">{active}</span>}
          </button>
        </div>
      </div>

      <div id="store-filters" hidden={!open} className="mt-3 rounded-2xl border border-line bg-panel/60 p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories && choice("f-category", "Category", f.category, categories.map((c) => [c.slug, c.name]), (v) => set({ category: v }), "All categories")}
          {choice("f-brand", "Brand", f.brand, brands.map((b) => [b, b]), (v) => set({ brand: v }), "All brands")}
          {choice("f-store", "Shop", f.store, stores.map((s) => [s, s]), (v) => set({ store: v }), "All shops")}
          {priced > 0 && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">Price in rupees</legend>
              <div className="flex items-center gap-2">
                {(["min", "max"] as const).map((k) => (
                  <input
                    key={k}
                    aria-label={k === "min" ? "Lowest price" : "Highest price"}
                    inputMode="numeric"
                    value={price[k]}
                    onChange={(e) => {
                      setPrice({ ...price, [k]: e.target.value });
                      setShown(PAGE);
                    }}
                    placeholder={k === "min" ? "From" : "To"}
                    className={field}
                  />
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {(
            [
              ["inStock", "In stock only"],
              ["deals", "With a verified discount"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-2.5">
              <input type="checkbox" checked={!!f[k]} onChange={(e) => set({ [k]: e.target.checked })} className="size-5 accent-[#b14dff]" />
              {label}
            </label>
          ))}
          {active > 0 && (
            <button type="button" onClick={clear} className="min-h-11 font-semibold text-volt-soft hover:text-white">
              Remove all filters
            </button>
          )}
        </div>
      </div>

      <p className="my-5 text-sm text-mist" role="status">
        {results.length} {results.length === 1 ? "product" : "products"}
        {sortsByPrice && results.some((p) => p.price === null) && ". Products without a current verified price are listed last"}
      </p>

      {results.length ? (
        <ProductGrid products={results.slice(0, shown)} placement={placement} />
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">{empty}</p>
      )}
      {results.length > shown && (
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setShown(shown + PAGE)} className="btn btn-ghost">
            Show more products
          </button>
        </div>
      )}
    </div>
  );
}

/** The same list, started with the search word of the address (/store/search?q=mouse). */
export function ProductSearch(props: { products: StoreProduct[]; categories: { slug: string; name: string }[] }) {
  const q = useSearchParams().get("q") ?? "";
  return <ProductExplorer key={q} {...props} placement="search" initial={{ q }} />;
}
