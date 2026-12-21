import "server-only";
import { readAmazonItem, readFlipkartProduct, type ProviderProduct } from "@/lib/store/rules";

/**
 * Adapters for the official store APIs. A store without an adapter (Myntra, other networks) gets its
 * prices from a feed file or from an admin. To add an API: write an adapter and add it to `adapters`,
 * using the provider_code of the store as its name.
 *
 * Every API needs an approved affiliate account. Without its environment variables an adapter is off.
 * API answers are never written to a log, and errors contain only the status.
 */

export type ProviderResult = { products: ProviderProduct[]; errors: Map<string, string> };
type Adapter = {
  label: string;
  source: "amazon_api" | "flipkart_api";
  env: string[];
  idHint: string;
  fetchProducts: (ids: string[]) => Promise<ProviderResult>;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`The store API answered with error ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

// ---- Amazon Creators API (amazon.in) -----------------------------------------
// India uses the European token address. Docs: affiliate-program.amazon.com/creatorsapi/docs
let amazonToken: { value: string; until: number } | null = null;

async function getAmazonToken() {
  if (amazonToken && amazonToken.until > Date.now()) return amazonToken.value;
  const t = await call(process.env.AMAZON_CREATORS_TOKEN_URL || "https://api.amazon.co.uk/auth/o2/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: process.env.AMAZON_CREATORS_CLIENT_ID,
      client_secret: process.env.AMAZON_CREATORS_CLIENT_SECRET,
      scope: "creatorsapi::default",
    }),
  });
  if (typeof t.access_token !== "string") throw new Error("Amazon did not accept the API credentials");
  amazonToken = { value: t.access_token, until: Date.now() + (Number(t.expires_in) || 3600) * 1000 - 120_000 };
  return amazonToken.value;
}

const amazon: Adapter = {
  label: "Amazon Creators API",
  source: "amazon_api",
  env: ["AMAZON_CREATORS_CLIENT_ID", "AMAZON_CREATORS_CLIENT_SECRET", "AMAZON_PARTNER_TAG"],
  idHint: "ASIN, 10 letters and numbers from the Amazon product page",
  async fetchProducts(ids) {
    const products: ProviderProduct[] = [];
    const errors = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 10) {
      const batch = ids.slice(i, i + 10);
      if (i) await wait(1100);
      try {
        const body = await call("https://creatorsapi.amazon/catalog/v1/getItems", {
          method: "POST",
          headers: { Authorization: `Bearer ${await getAmazonToken()}`, "Content-Type": "application/json", "x-marketplace": "www.amazon.in" },
          body: JSON.stringify({
            itemIds: batch,
            itemIdType: "ASIN",
            marketplace: "www.amazon.in",
            partnerTag: process.env.AMAZON_PARTNER_TAG,
            resources: ["itemInfo.title", "itemInfo.byLineInfo", "images.primary.large", "offersV2.listings.price", "offersV2.listings.availability", "offersV2.listings.isBuyBoxWinner"],
          }),
        });
        // Amazon's documentation uses both names
        const result = (body.itemsResult ?? body.itemResults) as { items?: unknown[] } | undefined;
        products.push(...(result?.items ?? []).flatMap((x) => readAmazonItem(x) ?? []));
      } catch (e) {
        batch.forEach((id) => errors.set(id, e instanceof Error ? e.message : "The store API could not be reached"));
      }
    }
    return { products, errors };
  },
};

// ---- Flipkart Affiliate API 1.0 -----------------------------------------------
const flipkart: Adapter = {
  label: "Flipkart Affiliate API",
  source: "flipkart_api",
  env: ["FLIPKART_AFFILIATE_ID", "FLIPKART_AFFILIATE_TOKEN"],
  idHint: 'Flipkart product ID, the "pid" in the product address',
  async fetchProducts(ids) {
    const products: ProviderProduct[] = [];
    const errors = new Map<string, string>();
    for (const id of ids) {
      try {
        const body = await call(`https://affiliate-api.flipkart.net/affiliate/1.0/product.json?id=${encodeURIComponent(id)}`, {
          headers: { "Fk-Affiliate-Id": process.env.FLIPKART_AFFILIATE_ID!, "Fk-Affiliate-Token": process.env.FLIPKART_AFFILIATE_TOKEN! },
        });
        const p = readFlipkartProduct(body, id);
        if (p) products.push(p);
      } catch (e) {
        errors.set(id, e instanceof Error ? e.message : "The store API could not be reached");
      }
      await wait(100); // the limit is 20 requests per second
    }
    return { products, errors };
  },
};

const adapters: Record<string, Adapter> = { amazon_in: amazon, flipkart };

export const getAdapter = (code: string): Adapter | null => (Object.hasOwn(adapters, code) ? adapters[code] : null);

/** Names of missing variables, never their values. */
export const missingProviderConfig = (a: Adapter) => a.env.filter((name) => !process.env[name]);

export async function fetchFromProvider(code: string, ids: string[]): Promise<ProviderResult & { source: Adapter["source"] }> {
  const a = getAdapter(code);
  if (!a) throw new Error("This store has no API connection.");
  const missing = missingProviderConfig(a);
  if (missing.length) throw new Error(`Set these environment variables first: ${missing.join(", ")}`);
  return { ...(await a.fetchProducts(ids)), source: a.source };
}
