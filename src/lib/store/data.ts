import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { demoProducts, storeCategories } from "@/data/store";
import type { Database } from "@/lib/database.types";
import { isSupabaseConfigured } from "@/lib/env";
import type { StoreProduct } from "@/lib/store/rules";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Public store data. Reads ONLY the `store_products` view with the anonymous key. The database
 * leaves out inactive products, shops without approval, and prices that are too old.
 */
export const STORE_TAG = "store";

type Row = Database["public"]["Views"]["store_products"]["Row"];
export type StoreCategory = { slug: string; name: string; description: string };

const toProduct = (r: Row): StoreProduct => ({
  id: r.id,
  slug: r.slug,
  name: r.product_name,
  brand: r.brand,
  description: r.description,
  category: r.category_slug,
  categoryName: r.category_name,
  store: r.store_name,
  provider: r.provider_code,
  storeDisclosure: r.store_disclosure,
  image: r.product_image_url,
  imageSource: r.image_source,
  price: r.current_price,
  originalPrice: r.original_price,
  discount: r.discount_percentage,
  currency: r.currency,
  availability: r.availability_status,
  priceSource: r.price_source,
  priceAt: r.price_updated_at,
  featured: r.is_featured,
  trendingRank: r.trending_rank,
  createdAt: r.created_at,
});

export async function getStore(): Promise<{ categories: StoreCategory[]; products: StoreProduct[]; isDemo: boolean }> {
  "use cache";
  cacheLife("minutes");
  cacheTag(STORE_TAG);

  let categories: StoreCategory[] = storeCategories.map(({ slug, name, description }) => ({ slug, name, description }));
  if (isSupabaseConfigured) {
    const db = createSupabasePublicClient();
    const [cats, items] = await Promise.all([
      db.from("product_categories").select("slug, name, description").eq("is_active", true).order("sort_order"),
      db.from("store_products").select("*").order("created_at", { ascending: false }).limit(1000),
    ]);
    if (cats.error ?? items.error) console.error("[store] failed to load the store:", (cats.error ?? items.error)!.message);
    if (cats.data?.length) categories = cats.data.map((c) => ({ ...c, description: c.description ?? "" }));
    if (items.data?.length) return { categories, products: items.data.map(toProduct), isDemo: false };
  }
  // Demo products are only shown while there is no real product.
  const demo = process.env.SHOW_DEMO_CONTENT !== "false";
  return { categories, products: demo ? demoProducts.filter((p) => categories.some((c) => c.slug === p.category)) : [], isDemo: demo };
}

/** Statements of the programmes that LevelVexa belongs to. Empty until one is approved. */
export async function getStoreDisclosures(): Promise<{ store_name: string; provider_code: string; disclosure: string }[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(STORE_TAG);
  if (!isSupabaseConfigured) return [];
  const { data, error } = await createSupabasePublicClient().from("store_disclosures").select("*").order("store_name");
  if (error) console.error("[store] failed to load disclosures:", error.message);
  return data ?? [];
}
