import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { fetchFromProvider } from "@/lib/store/providers";

type Db = SupabaseClient<Database>;
type Item = { id: string; external_id: string };
export type PriceResult = { updated: number; failed: number; problems: string[] };

/** Asks the official API of one shop and saves the answers. */
async function updateItems(db: Db, code: string, items: Item[], result: PriceResult) {
  const fail = (text: string, n = 1) => {
    result.failed += n;
    if (!result.problems.includes(text)) result.problems.push(text);
  };
  let answer: Awaited<ReturnType<typeof fetchFromProvider>>;
  try {
    answer = await fetchFromProvider(code, items.map((i) => i.external_id));
  } catch (e) {
    // Not configured: nothing was asked, so the products are not marked as failed.
    return fail(e instanceof Error ? e.message : "The store API could not be reached", items.length);
  }
  for (const item of items) {
    const p = answer.products.find((x) => x.externalId === item.external_id);
    const problem = p ? null : (answer.errors.get(item.external_id) ?? "The store API did not return this product");
    const { error } = await db.rpc("store_apply_price", {
      p_id: item.id,
      p_source: p ? answer.source : null,
      p_price: p?.price ?? null,
      p_original: p?.original ?? null,
      p_currency: p?.currency ?? null,
      p_availability: p?.availability ?? null,
      p_image_url: p?.image ?? null,
      p_error: problem,
    });
    if (error) console.error("[store] price not saved:", error.message);
    if (problem || error) fail(problem ?? "A price could not be saved");
    else result.updated++;
  }
}

/**
 * Updates prices from the official store APIs. Runs with the robot's login (schedule) or the
 * admin's session (button). If an update fails, the old price is kept until it is too old, and then
 * the database hides it.
 */
export async function refreshPrices(db: Db, olderThanHours: number, limit: number): Promise<PriceResult> {
  const { data, error } = await db.rpc("store_products_due", { p_hours: olderThanHours, p_limit: limit });
  if (error) throw new Error(`Could not load products: ${error.message}`);
  const due = data ?? [];
  const result: PriceResult = { updated: 0, failed: 0, problems: [] };
  for (const code of new Set(due.map((d) => d.provider_code))) {
    await updateItems(db, code, due.filter((d) => d.provider_code === code), result);
  }
  return result;
}

export async function refreshOnePrice(db: Db, code: string, item: Item): Promise<PriceResult> {
  const result: PriceResult = { updated: 0, failed: 0, problems: [] };
  await updateItems(db, code, [item], result);
  return result;
}
