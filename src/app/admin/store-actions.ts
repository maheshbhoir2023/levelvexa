"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";
import type { Database, Json } from "@/lib/database.types";
import { STORE_TAG } from "@/lib/store/data";
import { refreshOnePrice, refreshPrices } from "@/lib/store/prices";
import { fetchFromProvider, getAdapter, missingProviderConfig } from "@/lib/store/providers";
import { checkAffiliateLink, readPriceFeed, readReport } from "@/lib/store/rules";
import { isOwnProductImage, productSchema, storeSchema, type ProductInput, type StoreInput } from "@/lib/store/validation";
import { toFieldErrors } from "@/lib/validation";

/**
 * Every action re-checks the admin role on the server and writes with the admin's own session, so
 * Row Level Security and the database rules (registered links, price sources, time stamps) apply too.
 */

type ProductUpdate = Database["public"]["Tables"]["affiliate_products"]["Update"];
const uuid = z.uuid();
const isId = (v: unknown) => uuid.safeParse(v).success;
const MAX_FILE = 900_000;

function failed(error: { message: string; code?: string }): ActionResult {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do that." };
  if (error.code === "P0001") return { ok: false, error: error.message };
  if (error.code === "23505")
    return error.message.includes("external")
      ? { ok: false, error: "This product ID is already used by another product of the shop.", fieldErrors: { external_id: "Already used" } }
      : error.message.includes("provider_code")
        ? { ok: false, error: "This shop code is already used.", fieldErrors: { provider_code: "Already used" } }
        : { ok: false, error: "That URL slug is already used by another product.", fieldErrors: { slug: "Already used" } };
  console.error("[store action]", error.code, error.message);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

const priceSummary = (r: { updated: number; failed: number; problems: string[] }) =>
  `${r.updated} updated${r.failed ? `, ${r.failed} not updated: ${r.problems.slice(0, 3).join("; ")}` : ""}.`;

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function saveProduct(input: ProductInput & { id?: string }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  const v = parsed.data;
  if (input.id !== undefined && !isId(input.id)) return { ok: false, error: "Invalid product." };

  const [{ data: store }, { data: old }] = await Promise.all([
    supabase.from("affiliate_stores").select("*").eq("id", v.store_id).maybeSingle(),
    input.id ? supabase.from("affiliate_products").select("*").eq("id", input.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!store) return { ok: false, error: "Choose a shop.", fieldErrors: { store_id: "Choose a shop" } };
  if (input.id && !old) return { ok: false, error: "Product not found." };

  let warning: string | undefined;
  if (v.affiliate_url) {
    const link = checkAffiliateLink(v.affiliate_url, store);
    if (!link.ok) return { ok: false, error: link.error!, fieldErrors: { affiliate_url: link.error! } };
    warning = link.warning;
  }

  const row: ProductUpdate = {
    product_name: v.product_name,
    slug: v.slug,
    brand: v.brand,
    description: v.description,
    category_id: v.category_id,
    store_id: v.store_id,
    external_id: v.external_id,
    affiliate_url: v.affiliate_url,
    is_featured: v.is_featured,
    is_active: v.is_active,
  };

  // Picture: only own uploads with a permission note. Shop pictures come from the API and stay as they are.
  if (v.product_image_url !== (old?.product_image_url ?? null) || old?.image_source === "upload") {
    if (v.product_image_url && !isOwnProductImage(v.product_image_url)) {
      return { ok: false, error: "Upload the picture with the uploader.", fieldErrors: { product_image_url: "Upload the picture with the uploader" } };
    }
    if (v.product_image_url && (v.image_license?.length ?? 0) < 3) {
      return { ok: false, error: "Say why you may use this picture.", fieldErrors: { image_license: "For example: own photo, or permission from the brand" } };
    }
    row.product_image_url = v.product_image_url;
    row.image_source = v.product_image_url ? "upload" : null;
    row.image_license = v.product_image_url ? v.image_license : null;
  }

  // Price: typed prices are possible only for shops that allow them. An unchanged price keeps its source and time.
  if (store.price_policy === "any") {
    const same =
      old?.store_id === v.store_id &&
      old.current_price === v.current_price &&
      old.original_price === v.original_price &&
      (old.availability_status === v.availability_status || v.current_price === null);
    if (!same) {
      row.current_price = v.current_price;
      row.original_price = v.original_price;
      row.price_source = v.current_price === null ? null : "manual";
      row.availability_status = v.availability_status;
    }
  }

  const { data, error } = input.id
    ? await supabase.from("affiliate_products").update(row).eq("id", input.id).select("id").single()
    : await supabase
        .from("affiliate_products")
        .insert({ ...row, product_name: v.product_name, slug: v.slug, category_id: v.category_id, store_id: v.store_id })
        .select("id")
        .single();
  if (error) return failed(error);

  // API shops: get the price and picture right away when the connection is ready.
  let price = "";
  const adapter = getAdapter(store.provider_code);
  if (adapter && v.external_id && v.external_id !== old?.external_id && !missingProviderConfig(adapter).length) {
    const r = await refreshOnePrice(supabase, store.provider_code, { id: data.id, external_id: v.external_id });
    price = r.updated ? " Price loaded from the shop." : ` The price could not be loaded: ${r.problems[0]}.`;
  }
  updateTag(STORE_TAG);
  return { ok: true, id: data.id, message: `Product saved.${price}${warning ? ` Note: ${warning}` : ""}` };
}

export async function setProductFlag(id: string, flag: "is_active" | "is_featured", on: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(id) || (flag !== "is_active" && flag !== "is_featured")) return { ok: false, error: "Invalid product." };
  const { data, error } = await supabase.from("affiliate_products").update(flag === "is_active" ? { is_active: on === true } : { is_featured: on === true }).eq("id", id).select("id");
  if (error) return error.message.includes("link_chk") ? { ok: false, error: "Add the affiliate link before you show the product." } : failed(error);
  if (!data.length) return { ok: false, error: "Product not found." };
  updateTag(STORE_TAG);
  return { ok: true, message: flag === "is_active" ? (on ? "Product activated." : "Product deactivated. It is no longer on the website.") : on ? "Product featured." : "Product is no longer featured." };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { ok: false, error: "Invalid product." };
  const { data, error } = await supabase.from("affiliate_products").delete().eq("id", id).select("id");
  if (error) return failed(error);
  if (!data.length) return { ok: false, error: "Product not found." };
  updateTag(STORE_TAG);
  return { ok: true, message: "Product deleted. Its clicks stay in the statistics." };
}

export async function saveAffiliateLink(id: string, url: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { ok: false, error: "Invalid product." };
  const link = z.string().trim().min(1, "Enter the affiliate link.").max(2000).safeParse(url);
  if (!link.success) return { ok: false, error: link.error.issues[0].message };
  const { data: product } = await supabase.from("affiliate_products").select("store_id").eq("id", id).maybeSingle();
  const { data: store } = product ? await supabase.from("affiliate_stores").select("*").eq("id", product.store_id).maybeSingle() : { data: null };
  if (!store) return { ok: false, error: "Product not found." };
  const check = checkAffiliateLink(link.data, store);
  if (!check.ok) return { ok: false, error: check.error! };
  const { error } = await supabase.from("affiliate_products").update({ affiliate_url: link.data }).eq("id", id);
  if (error) return failed(error);
  updateTag(STORE_TAG);
  return { ok: true, message: `Link saved.${check.warning ? ` Note: ${check.warning}` : ""}` };
}

/** Fills the product form with data from the official API. Nothing is saved yet. */
export async function lookupProduct(
  storeId: string,
  externalId: string,
): Promise<{ ok: true; name: string | null; brand: string | null; url: string | null } | { ok: false; error: string }> {
  const { supabase } = await requireAdmin();
  if (!isId(storeId) || !/^[A-Za-z0-9_.-]{2,80}$/.test(externalId)) return { ok: false, error: "Choose a shop and enter the product ID first." };
  const { data: store } = await supabase.from("affiliate_stores").select("provider_code").eq("id", storeId).maybeSingle();
  if (!store) return { ok: false, error: "Shop not found." };
  try {
    const r = await fetchFromProvider(store.provider_code, [externalId]);
    const p = r.products[0];
    return p ? { ok: true, name: p.name, brand: p.brand, url: p.url } : { ok: false, error: [...r.errors.values()][0] ?? "The shop does not know this product ID." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The shop could not be reached." };
  }
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

export async function refreshPricesNow(): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  try {
    const r = await refreshPrices(supabase, 0, 100);
    updateTag(STORE_TAG);
    if (!r.updated && !r.failed) return { ok: true, message: "There are no products with a shop API yet." };
    return r.updated ? { ok: true, message: priceSummary(r) } : { ok: false, error: priceSummary(r) };
  } catch (e) {
    console.error("[store action]", e instanceof Error ? e.message : e);
    return { ok: false, error: "The prices could not be updated. Please try again." };
  }
}

/** "I have just checked this price in the shop": only for typed prices. */
export async function confirmPrice(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(id)) return { ok: false, error: "Invalid product." };
  const { data, error } = await supabase
    .from("affiliate_products")
    .update({ price_updated_at: new Date().toISOString() }) // the database uses its own clock
    .eq("id", id)
    .eq("price_source", "manual")
    .select("id");
  if (error) return failed(error);
  if (!data.length) return { ok: false, error: "This price comes from the shop and is updated automatically." };
  updateTag(STORE_TAG);
  return { ok: true, message: "Price confirmed for now." };
}

async function loadStoreProducts(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"], storeId: string) {
  const [{ data: store }, { data: products }] = await Promise.all([
    supabase.from("affiliate_stores").select("*").eq("id", storeId).maybeSingle(),
    supabase.from("affiliate_products").select("id, slug, external_id").eq("store_id", storeId).limit(5000),
  ]);
  return { store, products: products ?? [] };
}

const fileError = (text: unknown): string | null =>
  typeof text !== "string" || !text.trim() ? "Choose a CSV file first." : text.length > MAX_FILE ? "The file is too large. Split it into files of up to 900 KB." : null;
const some = (list: string[]) => `${list.slice(0, 5).join(", ")}${list.length > 5 ? ` and ${list.length - 5} more` : ""}`;

/** Prices from a file that the affiliate network supplies. Not possible for Amazon and Flipkart. */
export async function importPriceFeed(storeId: string, csv: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(storeId)) return { ok: false, error: "Choose a shop." };
  const bad = fileError(csv);
  if (bad) return { ok: false, error: bad };
  const { store, products } = await loadStoreProducts(supabase, storeId);
  if (!store) return { ok: false, error: "Shop not found." };
  if (store.price_policy === "api_only") return { ok: false, error: `${store.store_name} prices can only come from the official API.` };
  const feed = readPriceFeed(csv, products);
  if (feed.errors.length) return { ok: false, error: feed.errors.join(" ") };
  if (!feed.rows.length) return { ok: false, error: "No product of this shop was found in the file. The column \"sku\" must contain the product ID or slug." };
  if (feed.rows.length > 1000) return { ok: false, error: "The file has more than 1,000 of your products. Split it into smaller files." };
  let done = 0;
  for (const r of feed.rows) {
    const { error } = await supabase.rpc("store_apply_price", {
      p_id: r.id, p_source: "network_feed", p_price: r.price, p_original: r.original, p_currency: r.currency, p_availability: r.availability, p_image_url: null, p_error: null,
    });
    if (error) {
      console.error("[store action]", error.message);
      updateTag(STORE_TAG);
      return { ok: false, error: `${done} of ${feed.rows.length} prices were saved, then an error occurred. You can import the file again.` };
    }
    done++;
  }
  updateTag(STORE_TAG);
  return { ok: true, message: `${done} ${done === 1 ? "price" : "prices"} updated.${feed.unmatched.length ? ` Not in your store: ${some(feed.unmatched)}.` : ""}` };
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export async function importReport(storeId: string, fileName: string, csv: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isId(storeId)) return { ok: false, error: "Choose a shop." };
  const bad = fileError(csv);
  if (bad) return { ok: false, error: bad };
  const { store, products } = await loadStoreProducts(supabase, storeId);
  if (!store) return { ok: false, error: "Shop not found." };
  const report = readReport(csv, products);
  if (report.errors.length) return { ok: false, error: `Nothing was saved. ${report.errors.join(" ")}` };
  const name = String(fileName).replace(/[^\w .()-]/g, "").trim().slice(0, 120) || "report.csv";
  const { data, error } = await supabase.rpc("admin_import_affiliate_report", { p_store_id: storeId, p_source: `${store.store_name} report: ${name}`, p_rows: report.rows as Json });
  if (error) return failed(error);
  return {
    ok: true,
    message: `${data} report lines saved. Days that were imported before were replaced.${report.unmatched.length ? ` Saved without a product, because it is not in your store: ${some(report.unmatched)}.` : ""}`,
  };
}

// ---------------------------------------------------------------------------
// Shops
// ---------------------------------------------------------------------------

export async function saveStore(input: StoreInput & { id?: string }): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = storeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  const { provider_code, ...fields } = parsed.data;
  if (input.id !== undefined && !isId(input.id)) return { ok: false, error: "Invalid shop." };
  const { error } = input.id
    ? await supabase.from("affiliate_stores").update(fields).eq("id", input.id)
    : await supabase.from("affiliate_stores").insert({ ...fields, provider_code });
  if (error) return failed(error);
  updateTag(STORE_TAG);
  return { ok: true, message: input.id ? "Shop saved." : "Shop added." };
}
