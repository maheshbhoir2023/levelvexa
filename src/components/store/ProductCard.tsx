import Image from "next/image";
import Link from "next/link";
import ProductIcon from "@/components/ProductIcon";
import { DemoBadge } from "@/components/ui";
import { categoryExtras } from "@/data/store";
import { formatPrice, type StoreProduct } from "@/lib/store/rules";
import { formatIST } from "@/lib/time";
import DealButton from "./DealButton";

export function ProductImage({ p, sizes, priority = false }: { p: StoreProduct; sizes: string; priority?: boolean }) {
  if (!p.image) {
    return (
      <div className="grid h-full w-full place-items-center bg-[radial-gradient(circle,#b14dff2e,transparent_70%)]">
        <ProductIcon kind={categoryExtras(p.category).icon} className="w-2/5 text-neon-soft" />
      </div>
    );
  }
  if (p.imageSource === "upload") return <Image src={p.image} alt={p.name} fill sizes={sizes} priority={priority} className="bg-white object-contain p-3" />;
  // Shop pictures must not be copied or cached, so they are linked directly and not sent through the image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={p.image} alt={p.name} loading={priority ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full bg-white object-contain p-3" />;
}

const sourceText = { amazon_api: "supplied by Amazon", flipkart_api: "supplied by Flipkart", network_feed: "from the shop's partner feed", manual: "checked by our editors" };

export function Price({ p, large = false }: { p: StoreProduct; large?: boolean }) {
  if (p.price === null || !p.priceAt) {
    return <p className="text-sm text-mist">{p.isDemo ? "A verified price appears here for real products." : `See the current price on ${p.store}.`}</p>;
  }
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className={`font-display font-bold ${large ? "text-4xl" : "text-xl"}`}>{formatPrice(p.price, p.currency)}</span>
        {p.originalPrice !== null && p.originalPrice > p.price && (
          <s className="text-sm text-mist">
            <span className="sr-only">Original price </span>
            {formatPrice(p.originalPrice, p.currency)}
          </s>
        )}
        {!!p.discount && <span className="rounded-md bg-emerald-400/15 px-1.5 py-0.5 text-xs font-bold text-emerald-300">{p.discount}% off</span>}
      </p>
      <p className="mt-1 text-xs text-mist" suppressHydrationWarning>
        As of {formatIST(p.priceAt)}
        {large && p.priceSource && `, ${sourceText[p.priceSource]}`}. Can change.{" "}
        <Link href="/affiliate-terms" className="underline underline-offset-2 hover:text-white">
          Details
        </Link>
      </p>
    </div>
  );
}

const stock = {
  in_stock: ["In stock", "text-emerald-300"],
  limited: ["Only a few left", "text-amber-200"],
  out_of_stock: ["Out of stock", "text-rose-300"],
} as const;

export function Stock({ p }: { p: StoreProduct }) {
  if (p.availability === "unknown") return null;
  const [label, cls] = stock[p.availability];
  return <span className={`text-sm font-semibold ${cls}`}>{label}</span>;
}

export function ProductCard({ p, placement }: { p: StoreProduct; placement: string }) {
  return (
    <article className="group card flex h-full flex-col overflow-hidden">
      <Link href={`/store/product/${p.slug}`} className="relative block aspect-[4/3] overflow-hidden border-b border-line" tabIndex={-1} aria-hidden="true">
        <ProductImage p={p} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 290px" />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold text-mist">
          <span>{p.brand}</span>
          {p.isDemo && <DemoBadge />}
        </div>
        <h3 className="line-clamp-2 font-display text-base font-bold leading-snug sm:text-lg">
          <Link href={`/store/product/${p.slug}`} className="hover:text-neon-soft">
            {p.name}
          </Link>
        </h3>
        {p.description && <p className="line-clamp-2 hidden text-sm text-mist sm:block">{p.description}</p>}
        <div className="mt-auto space-y-3 pt-2">
          <Price p={p} />
          <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
            <span className="text-mist">
              Sold by <span className="font-semibold text-ink">{p.store}</span>
            </span>
            <Stock p={p} />
          </div>
          <DealButton p={p} placement={placement} />
          <p className="text-center text-xs text-mist">
            <Link href="/affiliate-disclosure" className="hover:text-white">
              {p.isDemo ? "Affiliate disclosure" : "Affiliate link: we may earn a commission"}
            </Link>
          </p>
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, placement }: { products: StoreProduct[]; placement: string }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id} className="min-w-0">
          <ProductCard p={p} placement={placement} />
        </li>
      ))}
    </ul>
  );
}

export function CategoryGrid({ categories }: { categories: { slug: string; name: string }[] }) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">
      {categories.map((c) => (
        <li key={c.slug}>
          <Link href={`/store/${c.slug}`} className="group card flex h-full flex-col items-center gap-2 px-2 py-4 text-center">
            <ProductIcon kind={categoryExtras(c.slug).icon} className="w-12 text-neon-soft transition-colors group-hover:text-volt-soft sm:w-14" />
            <span className="text-sm font-semibold leading-tight">{c.name.replace(/^Gaming /, "")}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AffiliateNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-sm text-mist ${className}`}>
      We may earn a commission when you buy through our store links, at no additional cost to you.{" "}
      <Link href="/affiliate-disclosure" className="text-neon-soft hover:underline">
        Affiliate disclosure
      </Link>
    </p>
  );
}
