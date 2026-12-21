import "server-only";
import { requireAdmin } from "@/lib/auth";
import { getAdapter, missingProviderConfig } from "@/lib/store/providers";
import { isAllowedDestination } from "@/lib/store/rules";

/** Admin-only reads. Each call re-verifies the admin and runs under RLS with their session. */

type Result<T> = { data: T | null; error: { message: string } | null };
function rows<T>({ data, error }: Result<T[]>): T[] {
  if (error) throw new Error(`Could not load the store: ${error.message}`);
  return data ?? [];
}

/** Null when the database is ready. Otherwise migration 012 has most likely not been run yet. */
export async function getStoreProblem() {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("affiliate_stores").select("id").limit(1);
  return error?.message ?? null;
}

export async function listStores() {
  const { supabase } = await requireAdmin();
  const list = rows(await supabase.from("affiliate_stores").select("*").order("created_at").order("store_name"));
  return list.map((s) => {
    const a = getAdapter(s.provider_code);
    // Names of variables only, never values
    return { ...s, api: a ? { label: a.label, idHint: a.idHint, missing: missingProviderConfig(a) } : null };
  });
}
export type AdminStore = Awaited<ReturnType<typeof listStores>>[number];

export async function listProductCategories() {
  const { supabase } = await requireAdmin();
  return rows(await supabase.from("product_categories").select("id, name, slug, is_active").order("sort_order"));
}

const HOUR = 3_600_000;

export async function listProducts() {
  const { supabase } = await requireAdmin();
  const [products, stores, categories] = await Promise.all([
    supabase.from("affiliate_products").select("*").order("updated_at", { ascending: false }).limit(1000).then(rows),
    listStores(),
    listProductCategories(),
  ]);
  const now = Date.now();
  return products.map((p) => {
    const s = stores.find((x) => x.id === p.store_id)!;
    const c = categories.find((x) => x.id === p.category_id);
    // The same rules as the public view, with a reason for the admin
    const hidden = !p.is_active
      ? "Deactivated"
      : s.affiliate_program_status !== "approved"
        ? `${s.store_name} program is not approved`
        : !s.is_active
          ? `${s.store_name} is switched off`
          : !c?.is_active
            ? "Category is hidden"
            : !p.affiliate_url || !isAllowedDestination(p.affiliate_url, s.allowed_domains)
              ? "Link is not registered"
              : null;
    const priceShown = !!p.price_updated_at && now - Date.parse(p.price_updated_at) < (s.price_max_age_hours - 1) * HOUR;
    return { ...p, category: c?.name ?? "—", provider: s.provider_code, pricePolicy: s.price_policy, trackingId: s.tracking_id, hidden, priceShown };
  });
}
export type AdminProduct = Awaited<ReturnType<typeof listProducts>>[number];

export async function getProduct(id: string) {
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from("affiliate_products").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the product: ${error.message}`);
  return data;
}

type Count = { name: string; clicks: number; id?: string | null };
export type ClickStats = {
  total: number;
  sessions: number;
  all_time: number;
  daily: { day: string; clicks: number }[];
  stores: Count[];
  products: Count[];
  categories: Count[];
  sources: Count[];
};

export async function getClickStats(days: number): Promise<ClickStats> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_click_stats", { p_days: days });
  if (error) throw new Error(`Could not load the click statistics: ${error.message}`);
  return data as unknown as ClickStats;
}

export async function listReports(days = 400) {
  const { supabase } = await requireAdmin();
  const from = new Date(Date.now() - days * 24 * HOUR).toISOString().slice(0, 10);
  return rows(
    await supabase
      .from("affiliate_conversion_reports")
      .select("id, report_date, clicks, conversions, commission_amount, currency, import_source, created_at, store:affiliate_stores(store_name), product:affiliate_products(id, product_name)")
      .gte("report_date", from)
      .order("report_date", { ascending: false })
      .limit(5000),
  );
}
export type ReportLine = Awaited<ReturnType<typeof listReports>>[number];

/** Adds up report lines. Different currencies are never mixed. */
export function groupReports(lines: ReportLine[], by: (l: ReportLine) => string) {
  const map = new Map<string, { key: string; currency: string; clicks: number | null; conversions: number; commission: number }>();
  for (const l of lines) {
    const k = `${by(l)}|${l.currency}`;
    const g = map.get(k) ?? { key: by(l), currency: l.currency, clicks: null, conversions: 0, commission: 0 };
    if (l.clicks !== null) g.clicks = (g.clicks ?? 0) + l.clicks;
    g.conversions += l.conversions;
    g.commission = Math.round((g.commission + l.commission_amount) * 100) / 100;
    map.set(k, g);
  }
  return [...map.values()];
}
