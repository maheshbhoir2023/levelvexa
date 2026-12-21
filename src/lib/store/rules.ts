/** Store rules without any imports, so `npm run test:store` can run this file directly. */

export type PriceSource = "amazon_api" | "flipkart_api" | "network_feed" | "manual";
export type Availability = "in_stock" | "limited" | "out_of_stock" | "unknown";

/** One product as visitors see it. Prices are null when there is no fresh, verified price. */
export type StoreProduct = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  description: string;
  category: string;
  categoryName: string;
  store: string;
  provider: string;
  storeDisclosure: string | null;
  image: string | null;
  imageSource: "upload" | "api" | null;
  price: number | null;
  originalPrice: number | null;
  discount: number | null;
  currency: string;
  availability: Availability;
  priceSource: PriceSource | null;
  priceAt: string | null;
  featured: boolean;
  trendingRank: number;
  createdAt: string;
  isDemo?: boolean;
};

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

/** Host of a plain https address. Null for logins, ports, spaces, backslashes and other tricks. */
export function urlHost(url: string): string | null {
  if (!/^[!-~]+$/.test(url) || /[\\<>"]/.test(url)) return null;
  const host = url.match(/^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/i)?.[1].toLowerCase();
  if (!host) return null;
  try {
    return new URL(url).hostname === host ? host : null;
  } catch {
    return null;
  }
}

export function isAllowedDestination(url: string, domains: string[]): boolean {
  const host = urlHost(url);
  return !!host && domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Where each programme puts the affiliate's ID in a direct link to the shop. */
const TRACKING: Record<string, { domain: string; param: string; name: string }> = {
  amazon_in: { domain: "amazon.in", param: "tag", name: "Associates tag" },
  flipkart: { domain: "flipkart.com", param: "affid", name: "affiliate ID" },
};

export type LinkCheck = { ok: boolean; error?: string; warning?: string };

/** Checks a link when an admin saves it. The link itself is never changed. */
export function checkAffiliateLink(
  url: string,
  store: { store_name: string; provider_code: string; allowed_domains: string[]; tracking_id: string | null },
): LinkCheck {
  const host = urlHost(url);
  if (!host) return { ok: false, error: "Enter the full link starting with https://, without spaces." };
  if (!isAllowedDestination(url, store.allowed_domains)) {
    return { ok: false, error: `This link goes to ${host}, which is not a registered website of ${store.store_name} (${store.allowed_domains.join(", ")}).` };
  }
  const rule = TRACKING[store.provider_code];
  if (rule && (host === rule.domain || host.endsWith(`.${rule.domain}`))) {
    const id = new URL(url).searchParams.get(rule.param);
    if (!id) return { ok: false, error: `This ${store.store_name} link has no ${rule.name} ("${rule.param}="). Copy the link from your affiliate account.` };
    if (store.tracking_id && id !== store.tracking_id) return { ok: false, error: `This link has the ${rule.name} "${id}", but yours is "${store.tracking_id}".` };
    if (!store.tracking_id) return { ok: true, warning: `Add your ${rule.name} to the store settings, so that links can be compared with it.` };
    return { ok: true };
  }
  if (store.provider_code === "myntra" && (host === "myntra.com" || host.endsWith(".myntra.com")))
    return { ok: true, warning: "This is a direct Myntra link. Check with your affiliate network that it really contains your tracking." };
  return { ok: true, warning: rule ? "Short links hide the tracking ID, so it could not be checked." : undefined };
}

/** "Instagram Reels" → "instagram-reels"; null when nothing useful is left. */
export function cleanCampaign(text: string | null | undefined): string | null {
  const s = (text ?? "").toLowerCase().replace(/[^a-z0-9:_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return s || null;
}

/** Automatic visitors are still redirected, but not counted. */
export const isBot = (userAgent: string | null) => !userAgent || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|java\/|okhttp|axios|node/i.test(userAgent);

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

export type Sort = "featured" | "newest" | "price-asc" | "price-desc" | "discount";
export type Filters = { q?: string; category?: string; brand?: string; store?: string; min?: number | null; max?: number | null; inStock?: boolean; deals?: boolean };

export const isDeal = (p: StoreProduct) => p.price !== null && (p.discount ?? 0) > 0 && p.availability !== "out_of_stock";

const time = (p: StoreProduct) => Date.parse(p.createdAt) || 0;

/** Products without a verified price never match a price filter and always come last when sorting by price. */
export function filterProducts(items: StoreProduct[], f: Filters, sort: Sort = "featured"): StoreProduct[] {
  const terms = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((p) => {
    const text = `${p.name} ${p.brand} ${p.categoryName} ${p.description} ${p.store}`.toLowerCase();
    return (
      terms.every((t) => text.includes(t)) &&
      (!f.category || p.category === f.category) &&
      (!f.brand || p.brand === f.brand) &&
      (!f.store || p.store === f.store) &&
      (f.min == null || (p.price !== null && p.price >= f.min)) &&
      (f.max == null || (p.price !== null && p.price <= f.max)) &&
      (!f.inStock || p.availability === "in_stock" || p.availability === "limited") &&
      (!f.deals || isDeal(p))
    );
  });
  const byPrice = (dir: 1 | -1) => (a: StoreProduct, b: StoreProduct) =>
    a.price === null || b.price === null ? Number(a.price === null) - Number(b.price === null) : (a.price - b.price) * dir;
  const order: Record<Sort, (a: StoreProduct, b: StoreProduct) => number> = {
    featured: (a, b) => Number(b.featured) - Number(a.featured) || time(b) - time(a),
    newest: (a, b) => time(b) - time(a),
    "price-asc": byPrice(1),
    "price-desc": byPrice(-1),
    discount: (a, b) => (b.discount ?? 0) - (a.discount ?? 0),
  };
  return found.sort(order[sort]);
}

/** Same category first, then the same brand. */
export function relatedProducts(p: StoreProduct, items: StoreProduct[], n = 4): StoreProduct[] {
  const score = (x: StoreProduct) => (x.category === p.category ? 2 : 0) + (x.brand && x.brand === p.brand ? 1 : 0);
  return items
    .filter((x) => x.id !== p.id && score(x) > 0)
    .sort((a, b) => score(b) - score(a) || Number(b.featured) - Number(a.featured))
    .slice(0, n);
}

export function formatPrice(amount: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
}

// ---------------------------------------------------------------------------
// CSV files: affiliate reports and network price feeds
// ---------------------------------------------------------------------------

/** Reads CSV or tab-separated text, with quoted fields and Windows line ends. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const first = t.slice(0, t.search(/[\r\n]|$/));
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (c === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n") {
      rows.push([...row, cell.trim()]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) rows.push([...row, cell.trim()]);
  return rows.filter((r) => r.some(Boolean));
}

/** "₹1,234.50", "Rs. 99" or "(12.00)" → number. Null when it is not a number. */
export function toNumber(text: string): number | null {
  const s = text.replace(/^\s*(₹|rs\.?|inr|\$|usd|€|eur)\s*/i, "").replace(/,/g, "").trim();
  const neg = /^\(.*\)$/.test(s);
  const n = neg ? s.slice(1, -1) : s;
  return /^-?\d+(\.\d+)?$/.test(n) ? (neg ? -1 : 1) * Number(n) : null;
}

function isDate(text: string) {
  const d = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
function columns<K extends string>(header: string[], names: Record<K, string[]>): Record<K, number> {
  const keys = header.map(key);
  return Object.fromEntries((Object.entries(names) as [K, string[]][]).map(([k, list]) => [k, keys.findIndex((h) => list.includes(h))])) as Record<K, number>;
}

export type ReportRow = { report_date: string; product_id: string | null; clicks: number | null; conversions: number; commission_amount: number; currency: string };
export type ProductRef = { id: string; slug: string; external_id: string | null };

/** Nothing is guessed: one wrong line stops the import, so a report is never saved half. */
export function readReport(text: string, products: ProductRef[]): { rows: ReportRow[]; unmatched: string[]; errors: string[] } {
  const [header, ...lines] = parseCsv(text);
  const errors: string[] = [];
  if (!header || !lines.length) return { rows: [], unmatched: [], errors: ["The file has no data."] };
  const col = columns(header, {
    date: ["date", "reportdate", "day", "orderdate"],
    product: ["product", "productid", "asin", "sku", "externalid", "slug"],
    clicks: ["clicks"],
    conversions: ["conversions", "orders", "ordereditems", "itemsordered", "itemsshipped", "sales"],
    commission: ["commission", "commissionamount", "commissionincome", "earnings", "payout"],
    currency: ["currency"],
  });
  if (col.date < 0) errors.push('The column "date" is missing.');
  if (col.conversions < 0) errors.push('The column "conversions" is missing.');
  if (col.commission < 0) errors.push('The column "commission" is missing.');
  if (errors.length) return { rows: [], unmatched: [], errors };

  const find = new Map(products.flatMap((p) => [[p.slug, p.id], ...(p.external_id ? [[p.external_id.toLowerCase(), p.id]] : [])] as [string, string][]));
  const unmatched = new Set<string>();
  const rows: ReportRow[] = [];
  lines.forEach((l, i) => {
    const at = (n: number) => (n < 0 ? "" : (l[n] ?? ""));
    const bad = (m: string) => errors.push(`Line ${i + 2}: ${m}`);
    const date = at(col.date);
    const conversions = toNumber(at(col.conversions) || "0");
    const commission = toNumber(at(col.commission) || "0");
    const clicks = at(col.clicks) ? toNumber(at(col.clicks)) : null;
    const currency = (at(col.currency) || "INR").toUpperCase();
    if (!isDate(date)) return bad(`"${date}" is not a date like 2026-12-31.`);
    if (conversions === null || conversions < 0 || !Number.isInteger(conversions)) return bad(`"${at(col.conversions)}" is not a number of conversions.`);
    if (commission === null) return bad(`"${at(col.commission)}" is not an amount.`);
    if (at(col.clicks) && (clicks === null || clicks < 0 || !Number.isInteger(clicks))) return bad(`"${at(col.clicks)}" is not a number of clicks.`);
    if (!/^[A-Z]{3}$/.test(currency)) return bad(`"${currency}" is not a currency code such as INR.`);
    const ref = at(col.product);
    const product_id = ref ? (find.get(ref.toLowerCase()) ?? null) : null;
    if (ref && !product_id) unmatched.add(ref);
    rows.push({ report_date: date, product_id, clicks, conversions, commission_amount: commission, currency });
  });
  return { rows: errors.length ? [] : rows, unmatched: [...unmatched], errors: errors.slice(0, 10) };
}

export type FeedRow = { id: string; price: number | null; original: number | null; currency: string; availability: Availability };

export function toAvailability(text: string): Availability {
  const t = key(text);
  if (["instock", "available", "yes", "true", "1"].includes(t)) return "in_stock";
  if (["instockscarce", "limited", "lowstock", "fewleft"].includes(t)) return "limited";
  if (["outofstock", "unavailable", "soldout", "no", "false", "0"].includes(t)) return "out_of_stock";
  return "unknown";
}

export function readPriceFeed(text: string, products: ProductRef[]): { rows: FeedRow[]; unmatched: string[]; errors: string[] } {
  const [header, ...lines] = parseCsv(text);
  if (!header || !lines.length) return { rows: [], unmatched: [], errors: ["The file has no data."] };
  const col = columns(header, {
    product: ["product", "productid", "sku", "id", "externalid", "slug"],
    price: ["price", "currentprice", "sellingprice", "saleprice"],
    original: ["originalprice", "mrp", "listprice", "regularprice"],
    currency: ["currency"],
    stock: ["availability", "stock", "instock"],
  });
  const errors: string[] = [];
  if (col.product < 0) errors.push('The column "sku" is missing.');
  if (col.price < 0) errors.push('The column "price" is missing.');
  if (errors.length) return { rows: [], unmatched: [], errors };

  const find = new Map(products.flatMap((p) => [[p.slug, p.id], ...(p.external_id ? [[p.external_id.toLowerCase(), p.id]] : [])] as [string, string][]));
  const unmatched = new Set<string>();
  const rows: FeedRow[] = [];
  lines.forEach((l, i) => {
    const at = (n: number) => (n < 0 ? "" : (l[n] ?? ""));
    const id = find.get(at(col.product).toLowerCase());
    if (!id) return void unmatched.add(at(col.product));
    const price = toNumber(at(col.price));
    const original = at(col.original) ? toNumber(at(col.original)) : null;
    const currency = (at(col.currency) || "INR").toUpperCase();
    if (price === null || price <= 0) return void errors.push(`Line ${i + 2}: "${at(col.price)}" is not a price.`);
    if (at(col.original) && original === null) return void errors.push(`Line ${i + 2}: "${at(col.original)}" is not a price.`);
    if (!/^[A-Z]{3}$/.test(currency)) return void errors.push(`Line ${i + 2}: "${currency}" is not a currency code such as INR.`);
    rows.push({ id, price, original, currency, availability: toAvailability(at(col.stock)) });
  });
  return { rows: errors.length ? [] : rows, unmatched: [...unmatched], errors: errors.slice(0, 10) };
}

// ---------------------------------------------------------------------------
// Answers of the store APIs
// ---------------------------------------------------------------------------

export type ProviderProduct = {
  externalId: string;
  name: string | null;
  brand: string | null;
  image: string | null;
  url: string | null;
  price: number | null;
  original: number | null;
  currency: string;
  availability: Availability;
};

type Json = Record<string, unknown>;
const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Json)[k] : undefined), o);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const httpsFrom = (v: unknown, domains: string[]) => (typeof v === "string" && isAllowedDestination(v, domains) ? v : null);

/** Amazon Creators API, operation GetItems */
export function readAmazonItem(item: unknown): ProviderProduct | null {
  const asin = str(get(item, "asin"));
  if (!asin) return null;
  const list = get(item, "offersV2.listings");
  const offers = Array.isArray(list) ? list : [];
  const offer = offers.find((o) => get(o, "isBuyBoxWinner") === true) ?? offers[0];
  const price = positive(get(offer, "price.money.amount"));
  const basis = positive(get(offer, "price.savingBasis.money.amount"));
  const stock = String(get(offer, "availability.type") ?? "");
  return {
    externalId: asin,
    name: str(get(item, "itemInfo.title.displayValue")),
    brand: str(get(item, "itemInfo.byLineInfo.brand.displayValue")),
    image: httpsFrom(get(item, "images.primary.large.url"), ["media-amazon.com", "ssl-images-amazon.com"]),
    url: httpsFrom(get(item, "detailPageURL"), ["amazon.in"]),
    price,
    original: price && basis && basis > price ? basis : null,
    currency: str(get(offer, "price.money.currency")) ?? "INR",
    availability: !offer ? "out_of_stock" : stock === "IN_STOCK" ? "in_stock" : stock === "IN_STOCK_SCARCE" ? "limited" : ["OUT_OF_STOCK", "UNAVAILABLE"].includes(stock) ? "out_of_stock" : "unknown",
  };
}

/** Flipkart Affiliate API 1.0, product by ID */
export function readFlipkartProduct(body: unknown, id: string): ProviderProduct | null {
  const p = get(body, "productBaseInfoV1") ?? get(body, "productInfoList.0.productBaseInfoV1");
  if (!p) return null;
  const price = positive(get(p, "flipkartSpecialPrice.amount")) ?? positive(get(p, "flipkartSellingPrice.amount"));
  const mrp = positive(get(p, "maximumRetailPrice.amount"));
  const images = (get(p, "imageUrls") ?? {}) as Json;
  const inStock = get(p, "inStock");
  return {
    externalId: id,
    name: str(get(p, "title")),
    brand: str(get(p, "productBrand")),
    image: httpsFrom(images["800x800"] ?? images["400x400"] ?? images["200x200"], ["flixcart.com"]),
    url: httpsFrom(get(p, "productUrl"), ["flipkart.com"]),
    price,
    original: price && mrp && mrp > price ? mrp : null,
    currency: str(get(p, "maximumRetailPrice.currency")) ?? "INR",
    availability: inStock === true ? "in_stock" : inStock === false ? "out_of_stock" : "unknown",
  };
}
