/**
 * Tests for the store rules: links, filters, prices, files and API answers. No network, no API key.
 *   npm run test:store
 * The database rules (who may do what, price age, click counting) are tested by `npm run test:db`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { AFFILIATE_DISCLOSURE, demoProducts, storeCategories } from "../src/data/store.ts";
import {
  checkAffiliateLink,
  cleanCampaign,
  filterProducts,
  formatPrice,
  isAllowedDestination,
  isBot,
  isDeal,
  parseCsv,
  readAmazonItem,
  readFlipkartProduct,
  readPriceFeed,
  readReport,
  relatedProducts,
  toAvailability,
  toNumber,
  urlHost,
} from "../src/lib/store/rules.ts";

const amazon = { store_name: "Amazon", provider_code: "amazon_in", allowed_domains: ["amazon.in", "amzn.to"], tracking_id: "lv-21" };
const flipkart = { store_name: "Flipkart", provider_code: "flipkart", allowed_domains: ["flipkart.com"], tracking_id: null };

test("only plain https addresses have a host", () => {
  assert.equal(urlHost("https://www.Amazon.in/dp/B0TEST?tag=x"), "www.amazon.in");
  for (const bad of [
    "http://amazon.in/dp/1",
    "javascript:alert(1)",
    "//amazon.in",
    "/store",
    "https://amazon.in@evil.com/",
    "https://user:pw@amazon.in/",
    "https://amazon.in:8443/",
    "https://amazon.in\\@evil.com",
    "https://evil.com\\.amazon.in/",
    " https://amazon.in",
    "https://amazon.in/a b",
    "https://amazon.in/\nx",
    "https://аmazon.in/", // Cyrillic letter
    "",
  ])
    assert.equal(urlHost(bad), null, bad);
});

test("a destination must belong to a registered website", () => {
  const ok = (u) => isAllowedDestination(u, amazon.allowed_domains);
  assert.ok(ok("https://amazon.in/dp/1"));
  assert.ok(ok("https://www.amazon.in/dp/1"));
  assert.ok(!ok("https://notamazon.in/dp/1"));
  assert.ok(!ok("https://amazon.in.evil.com/dp/1"));
  assert.ok(!ok("https://evil.com/?u=https://amazon.in"));
  assert.ok(!isAllowedDestination("https://amazon.in/", []));
});

test("affiliate links need the right tracking ID", () => {
  assert.deepEqual(checkAffiliateLink("https://www.amazon.in/dp/B0TEST?tag=lv-21", amazon), { ok: true });
  assert.match(checkAffiliateLink("https://www.amazon.in/dp/B0TEST", amazon).error, /no Associates tag/);
  assert.match(checkAffiliateLink("https://www.amazon.in/dp/B0TEST?tag=other-21", amazon).error, /"other-21"/);
  assert.match(checkAffiliateLink("https://evil.com/?tag=lv-21", amazon).error, /not a registered website/);
  assert.match(checkAffiliateLink("amazon.in/dp/1", amazon).error, /https/);
  assert.match(checkAffiliateLink("https://amzn.to/abc", amazon).warning, /Short links/);
  assert.match(checkAffiliateLink("https://www.flipkart.com/p?pid=1&affid=me", flipkart).warning, /Add your affiliate ID/);
});

test("campaign names are cleaned and bots are recognised", () => {
  assert.equal(cleanCampaign(" Instagram Reels! "), "instagram-reels");
  assert.equal(cleanCampaign("<script>"), "script");
  assert.equal(cleanCampaign("///"), null);
  assert.equal(cleanCampaign(null), null);
  assert.equal(cleanCampaign("x".repeat(200)).length, 60);
  assert.ok(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"));
  assert.ok(isBot(null));
  assert.ok(!isBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36"));
});

const p = (id, x = {}) => ({
  id, slug: id, name: `Product ${id}`, brand: "Brand A", description: "", category: "mouse", categoryName: "Gaming Mouse", store: "Shop", provider: "shop",
  storeDisclosure: null, image: null, imageSource: null, price: null, originalPrice: null, discount: null, currency: "INR", availability: "in_stock",
  priceSource: null, priceAt: null, featured: false, trendingRank: 0, createdAt: "2026-01-01", ...x,
});
const ids = (list) => list.map((x) => x.id).join("");

test("search, filters and sorting", () => {
  const items = [
    p("a", { price: 500, name: "Fast Mouse" }),
    p("b", { price: 200, discount: 20, brand: "Brand B", createdAt: "2026-03-01" }),
    p("c", { featured: true, category: "chairs", categoryName: "Gaming Chairs" }),
    p("d", { price: 900, discount: 50, availability: "out_of_stock" }),
  ];
  assert.equal(ids(filterProducts(items, { q: "FAST mouse" })), "a");
  assert.equal(ids(filterProducts(items, { q: "fast chair" })), "");
  assert.equal(ids(filterProducts(items, { category: "chairs" })), "c");
  assert.equal(ids(filterProducts(items, { brand: "Brand B" })), "b");
  assert.equal(ids(filterProducts(items, { inStock: true }, "price-asc")), "bac");
  // no verified price: last when sorting, never inside a price range
  assert.equal(ids(filterProducts(items, {}, "price-asc")), "badc");
  assert.equal(ids(filterProducts(items, {}, "price-desc")), "dabc");
  assert.equal(ids(filterProducts(items, { min: 0 }, "price-asc")), "bad");
  assert.equal(ids(filterProducts(items, { max: 500 }, "price-asc")), "ba");
  assert.equal(ids(filterProducts(items, {}, "newest")).at(0), "b");
  assert.equal(ids(filterProducts(items, {})).at(0), "c");
  assert.equal(ids(filterProducts(items, { deals: true })), "b");
  assert.ok(!isDeal(items[0]));
  assert.equal(ids(relatedProducts(items[0], items)), "dbc"); // same category first, then the same brand
});

test("prices", () => {
  assert.equal(formatPrice(1499), "₹1,499");
  assert.equal(formatPrice(123456.5), "₹1,23,456.50");
  assert.equal(toNumber("₹1,234.50"), 1234.5);
  assert.equal(toNumber("Rs. 99"), 99);
  assert.equal(toNumber("(12.00)"), -12);
  assert.equal(toNumber("from 99"), null);
  assert.equal(toNumber(""), null);
  assert.equal(toAvailability("In Stock"), "in_stock");
  assert.equal(toAvailability("sold out"), "out_of_stock");
  assert.equal(toAvailability("soon"), "unknown");
});

test("CSV files", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n\r\n'), [["a", "b"], ['x, "y"', "2"]]);
  assert.deepEqual(parseCsv("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a\tb\n1,5\t2"), [["a", "b"], ["1,5", "2"]]);
});

const refs = [{ id: "id-1", slug: "fast-mouse", external_id: "B0TEST" }];

test("reports: only complete and correct files are accepted", () => {
  const ok = readReport("Date,ASIN,Clicks,Ordered Items,Earnings\n2026-12-01,b0test,10,2,₹45.50\n2026-12-01,B0OTHER,,1,-5\n", refs);
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.unmatched, ["B0OTHER"]);
  assert.deepEqual(ok.rows[0], { report_date: "2026-12-01", product_id: "id-1", clicks: 10, conversions: 2, commission_amount: 45.5, currency: "INR" });
  assert.equal(ok.rows[1].clicks, null); // unknown, not zero
  assert.equal(ok.rows[1].commission_amount, -5); // returned order

  assert.match(readReport("date,clicks\n2026-12-01,5", refs).errors.join(), /"conversions" is missing.*"commission" is missing/);
  for (const line of ["31/12/2026,1,1", "2026-02-30,1,1", "2026-12-01,1.5,1", "2026-12-01,-1,1", "2026-12-01,1,abc"]) {
    const r = readReport(`date,conversions,commission\n2026-12-01,1,1\n${line}`, refs);
    assert.equal(r.rows.length, 0, line);
    assert.match(r.errors[0], /^Line 3/);
  }
  assert.equal(readReport("", refs).errors.length, 1);
});

test("price feeds", () => {
  const r = readPriceFeed("sku,price,mrp,availability\nB0TEST,999,1499,in stock\nother,5,,", refs);
  assert.deepEqual(r.rows, [{ id: "id-1", price: 999, original: 1499, currency: "INR", availability: "in_stock" }]);
  assert.deepEqual(r.unmatched, ["other"]);
  assert.equal(readPriceFeed("sku,price\nB0TEST,0", refs).rows.length, 0);
  assert.match(readPriceFeed("sku,mrp\nB0TEST,5", refs).errors[0], /"price" is missing/);
});

test("Amazon answers", () => {
  const item = {
    asin: "B0TEST",
    detailPageURL: "https://www.amazon.in/dp/B0TEST?tag=lv-21",
    itemInfo: { title: { displayValue: "Mouse" }, byLineInfo: { brand: { displayValue: "Brand" } } },
    images: { primary: { large: { url: "https://m.media-amazon.com/images/I/x.jpg" } } },
    offersV2: { listings: [
      { price: { money: { amount: 10 } } },
      { isBuyBoxWinner: true, availability: { type: "IN_STOCK" }, price: { money: { amount: 999, currency: "INR" }, savingBasis: { money: { amount: 1499 } } } },
    ] },
  };
  const r = readAmazonItem(item);
  assert.equal(r.price, 999);
  assert.equal(r.original, 1499);
  assert.equal(r.availability, "in_stock");
  assert.equal(r.image, "https://m.media-amazon.com/images/I/x.jpg");
  // nothing is invented when data is missing, and other websites are refused
  const empty = readAmazonItem({ asin: "B0TEST", detailPageURL: "https://evil.com/", images: { primary: { large: { url: "https://evil.com/x.jpg" } } } });
  assert.deepEqual([empty.price, empty.original, empty.url, empty.image, empty.availability], [null, null, null, null, "out_of_stock"]);
  assert.equal(readAmazonItem({}), null);
});

test("Flipkart answers", () => {
  const body = { productBaseInfoV1: { title: "Chair", productBrand: "Brand", productUrl: "https://dl.flipkart.com/x?affid=me", inStock: true, imageUrls: { "400x400": "https://rukminim1.flixcart.com/x.jpg" },
    maximumRetailPrice: { amount: 9000, currency: "INR" }, flipkartSellingPrice: { amount: 7000 }, flipkartSpecialPrice: { amount: 6500 } } };
  const r = readFlipkartProduct(body, "X1");
  assert.deepEqual([r.price, r.original, r.availability, r.name], [6500, 9000, "in_stock", "Chair"]);
  assert.equal(readFlipkartProduct({}, "X1"), null);
});

test("demo products are marked and have no price, discount or shop link", () => {
  assert.ok(demoProducts.length > 0);
  for (const d of demoProducts) {
    assert.equal(d.isDemo, true);
    assert.deepEqual([d.price, d.originalPrice, d.discount, d.priceSource], [null, null, null, null]);
    assert.ok(!JSON.stringify(d).includes("http"), d.slug);
    assert.ok(storeCategories.some((c) => c.slug === d.category), d.slug);
  }
  assert.equal(storeCategories.length, 9);
});

test("the disclosure has the exact approved text", () => {
  assert.equal(
    AFFILIATE_DISCLOSURE,
    "LevelVexa participates in affiliate marketing programs. We may earn a commission when you purchase through qualifying links on our website, at no additional cost to you.",
  );
});
