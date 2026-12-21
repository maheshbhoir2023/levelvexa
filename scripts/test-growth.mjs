/**
 * Tests for search data, social posts, newsletter, ads, reports and the answers of outside services.
 *   npm run test:growth
 * No network and no key: every outside service is replaced by a fake answer.
 * The database rules (approval, consent, unsubscribe) are tested by `npm run test:db`.
 */
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";

// The same short import names as in the app
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (name === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (!name.startsWith("@/") && !name.startsWith(".")) return next(name, context);
    const base = name.startsWith("@/") ? new URL(name.slice(2), src) : new URL(name, context.parentURL);
    const found = ["", ".ts", ".tsx", "/index.ts"].map((e) => new URL(base.href + e)).find((u) => /\.\w+$/.test(u.pathname) && existsSync(fileURLToPath(u)));
    return next(found?.href ?? name, context);
  },
});
process.env.NEXT_PUBLIC_SITE_URL = "https://levelvexa.com";
const seo = await import("../src/lib/seo.ts");
const social = await import("../src/lib/growth/social.ts");
const letter = await import("../src/lib/growth/newsletter.ts");
const facts = await import("../src/lib/growth/facts.ts");
const google = await import("../src/lib/growth/google.ts");
const publish = await import("../src/lib/growth/publish.ts");
const email = await import("../src/lib/email.ts");
const { splitForAd } = await import("../src/lib/ads.ts");

const article = {
  slug: "test-drop", title: "Minecraft Test Drop arrives on March 4", excerpt: "The free update adds three new biomes.", category: "minecraft", categoryName: "Minecraft", type: "news",
  date: "2026-12-20T10:00:00.000Z", updatedAt: "2026-12-21T10:00:00.000Z", author: "LevelVexa Desk", readTime: 2, image: "/x.webp", imageAlt: "Blocks", tags: ["Minecraft", "Update"], isDemo: false,
  seoTitle: "Minecraft Test Drop: March 4", metaDescription: "What players need to know.",
};
const forSocial = { title: article.title, excerpt: article.excerpt, text: "The update arrives on March 4 for all players. It adds three new biomes to explore. It is free for every owner.", category: "Minecraft", tags: ["Update"], slug: "test-drop", url: "https://levelvexa.com/news/test-drop" };

/** Runs work with a fake fetch and returns its calls. */
async function withFetch(answer, work) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const call = { url: String(url), method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body };
    calls.push(call);
    const a = await answer(call);
    return a instanceof Response ? a : Response.json(a.json ?? a, { status: a.status ?? 200 });
  };
  try {
    return { result: await work(), calls };
  } finally {
    globalThis.fetch = real;
  }
}

// ---- Search data ----------------------------------------------------------------------
test("article page: title, description, canonical, sharing picture", () => {
  const m = seo.articleMeta(article);
  assert.equal(m.title, article.seoTitle);
  assert.equal(m.alternates.canonical, "/news/test-drop");
  assert.equal(m.openGraph.type, "article");
  assert.deepEqual([m.openGraph.images[0].url, m.openGraph.images[0].alt], ["/media/wide/test-drop.jpg", "Blocks"]);
  assert.equal(m.twitter.card, "summary_large_image");
  assert.deepEqual(seo.articleMeta({ ...article, isDemo: true }).robots, { index: false });
});
test("structured data: article, organization, breadcrumb", () => {
  const ld = seo.articleLd(article);
  assert.deepEqual([ld["@type"], ld.author["@type"], ld.mainEntityOfPage], ["NewsArticle", "Organization", "https://levelvexa.com/news/test-drop"]);
  assert.ok(ld.image.every((u) => u.startsWith("https://")));
  assert.equal(seo.articleLd({ ...article, author: "A Writer" }).author["@type"], "Person");
  assert.equal(seo.breadcrumbLd([{ name: "Home", path: "/" }, { name: "News", path: "/news" }]).itemListElement[1].item, "https://levelvexa.com/news");
  assert.equal(seo.homeLd([])["@graph"][0].sameAs, undefined);
  assert.ok(!seo.ldJson({ a: "</script><script>alert(1)" }).includes("<"));
});
test("related articles: shared topic wins, never the article itself", () => {
  const pool = [article, { slug: "a", title: "Chess today", category: "chess" }, { slug: "b", title: "Minecraft biomes explained", category: "minecraft", tags: ["minecraft"] }];
  assert.deepEqual(seo.rankRelated(article, pool, 2).map((x) => x.slug), ["b", "a"]);
});
test("page check finds missing data, copies, old guides and link ideas", () => {
  const row = (slug, more = {}) => ({ id: slug, slug, title: `Minecraft ${slug}`, category: "minecraft", tags: ["Minecraft"], type: "guide", seoTitle: null, metaDescription: "d".repeat(120), image: "/a.webp", imageAlt: "a", html: `<p>${"word ".repeat(300)}</p>`, publishedAt: "2026-01-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...more });
  const now = Date.parse("2026-12-22T00:00:00Z");
  const bad = row("one", { metaDescription: null, imageAlt: null, html: '<p>Short</p><img src="/x.png">', updatedAt: "2026-01-01T00:00:00Z" });
  const [a, b] = seo.auditArticles([bad, row("two"), row("three", { metaDescription: "e".repeat(120), html: `<p>${"word ".repeat(300)}<a href="/news/two">x</a></p>` })], now);
  const codes = a.issues.map((i) => i.code);
  for (const c of ["description-missing", "alt-missing", "body-alt-missing", "thin", "outdated", "no-links"]) assert.ok(codes.includes(c), c);
  assert.ok(a.links.length > 0 && a.links.every((l) => l.path !== "/news/one"));
  assert.ok(!b.issues.some((i) => i.level === "problem"), JSON.stringify(b.issues));
  assert.equal(seo.rateVital("LCP", 2500), "Good");
  assert.equal(seo.rateVital("CLS", 0.3), "Poor");
});

// ---- Social posts -----------------------------------------------------------------------
test("the template makes one valid post for each platform", () => {
  const posts = social.templatePosts(forSocial);
  assert.deepEqual(posts.map((p) => p.platform).sort(), ["facebook", "instagram", "pinterest", "x", "youtube"]);
  for (const p of posts) {
    assert.deepEqual(social.postProblems(p), [], p.platform);
    assert.match(p.link_url, new RegExp(`utm_source=${p.platform}&utm_medium=social`));
  }
  assert.ok(posts.find((p) => p.platform === "youtube").script.includes("[0-3 s]"));
});
test("very long texts are cut to the limit of the platform", () => {
  for (const p of social.templatePosts({ ...forSocial, title: "Long headline ".repeat(40), excerpt: "Many words here. ".repeat(400) })) assert.deepEqual(social.postProblems(p), [], p.platform);
});
test("X length: links count 23, emoji 2", () => {
  assert.equal(social.xLength("https://levelvexa.com/news/a-very-long-address-that-is-long ab"), 26);
  assert.equal(social.xLength("🎮a"), 3);
});
test("AI posts: invented numbers and bait are replaced by the plain text", () => {
  const ai = (platform, body) => ({ platform, title: "Minecraft Test Drop", body, script: "[0-3 s] Test Drop", hashtags: ["Minecraft", "#Gaming"], image_concept: "Blocks" });
  const { posts, replaced } = social.checkAiPosts([ai("facebook", "Test Drop comes on March 4. https://evil.example"), ai("x", "Test Drop adds 77 biomes"), ai("pinterest", "Follow for follow!")], forSocial);
  const body = (p) => posts.find((x) => x.platform === p).body;
  assert.equal(body("facebook"), "Test Drop comes on March 4.");
  assert.equal(body("x"), forSocial.title);
  assert.equal(replaced.length, 2);
});
test("manual publishing: links, text file and check of the entered address", () => {
  const x = social.templatePosts(forSocial).find((p) => p.platform === "x");
  assert.equal(new URL(social.manualLink(x, "")).searchParams.get("text"), social.finalText(x));
  assert.ok(social.downloadText(x, "https://levelvexa.com/i.jpg").includes("HOW TO PUBLISH"));
  assert.ok(social.isPostUrl("x", "https://x.com/levelvexa/status/1"));
  for (const bad of ["https://x.com.evil.com/a", "http://x.com/a/1", "javascript:alert(1)", "https://facebook.com/1", "https://x.com/"]) assert.ok(!social.isPostUrl("x", bad), bad);
});

// ---- Platform answers -------------------------------------------------------------------
Object.assign(process.env, { FACEBOOK_PAGE_ID: "11", META_PAGE_ACCESS_TOKEN: "meta-secret", INSTAGRAM_ACCOUNT_ID: "22", X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_TOKEN_SECRET: "ts" });
const post = (platform, more = {}) => ({ id: "00000000-0000-4000-8000-000000000001", platform, title: "T", body: "Hello", hashtags: ["Gaming"], link_url: "https://levelvexa.com/news/a", image: "https://levelvexa.com/i.jpg", imageAlt: "alt", ...more });

test("X signature is the same as in the official example", () => {
  const h = publish.oauthHeader("POST", "https://api.twitter.com/1.1/statuses/update.json?include_entities=true&status=Hello%20Ladies%20%2B%20Gentlemen%2C%20a%20signed%20OAuth%20request%21",
    { key: "xvz1evFS4wEEPTGEFPHBog", secret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw", token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb", tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE" }, "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg", 1318622958);
  assert.match(h, /oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"/);
});
test("a post counts as published only with the number of the platform", async () => {
  const fb = await withFetch(() => ({ id: "11_5" }), () => publish.publishPost(post("facebook")));
  assert.deepEqual(fb.result, { outcome: "published", id: "11_5", url: "https://www.facebook.com/11_5" });
  assert.ok(!fb.calls[0].url.includes("meta-secret"), "the token is never in an address");
  assert.equal((await withFetch(() => ({}), () => publish.publishPost(post("facebook")))).result.outcome, "failed");
  const x = await withFetch(() => ({ data: { id: "99" } }), () => publish.publishPost(post("x")));
  assert.deepEqual([x.result.url, JSON.parse(x.calls[0].body).text], ["https://x.com/i/status/99", "Hello\nhttps://levelvexa.com/news/a\n#Gaming"]);
});
test("Instagram: container, status, publish", async () => {
  const r = await withFetch(({ url }) => (url.includes("status_code") ? { status_code: "FINISHED" } : url.includes("permalink") ? { permalink: "https://www.instagram.com/p/x/" } : { id: url.endsWith("media_publish") ? "7" : "6" }), () => publish.publishPost(post("instagram")));
  assert.deepEqual(r.result, { outcome: "published", id: "7", url: "https://www.instagram.com/p/x/" });
  assert.equal(r.calls.length, 4);
  assert.match((await publish.publishPost(post("instagram", { image: null }))).error, /needs a picture/);
});
test("errors: too many requests is repeated, refused and unclear answers are not", async () => {
  const one = async (a) => (await withFetch(a, () => publish.publishPost(post("x")))).result;
  assert.equal((await one(() => ({ status: 429, json: { detail: "slow" } }))).outcome, "retry");
  const no = await one(() => ({ status: 403, json: { detail: "not allowed" } }));
  assert.deepEqual([no.outcome, /not allowed/.test(no.error)], ["failed", true]);
  const lost = await one(() => Promise.reject(new TypeError("socket")));
  assert.deepEqual([lost.outcome, /may be online already/.test(lost.error)], ["failed", true]);
});
test("missing settings are named, YouTube is always by hand", async () => {
  const r = await withFetch(() => ({}), () => publish.publishPost(post("pinterest")));
  assert.match(r.result.error, /PINTEREST_APP_ID/);
  assert.equal((await publish.publishPost(post("youtube"))).outcome, "failed");
  assert.equal(r.calls.length, 0);
});

// ---- Newsletter -------------------------------------------------------------------------
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const issue = () =>
  letter.renderNewsletter({
    kind: "weekly", subject: "Hi <b>", preheader: "p", issueDate: "2026-12-22", address: "LevelVexa, Test Street 1",
    content: letter.contentSchema.parse({ intro: "<script>x</script>", articles: [id(2), id(1), id(9)], releases: [{ title: "Game", date: "March 2027", source: "https://example.com/a" }], products: [id(3)] }),
    articles: [1, 2].map((n) => ({ id: id(n), slug: `a${n}`, title: `Story ${n}`, excerpt: "E", category: "Minecraft", image: "/x", imageAlt: null })), products: [{ id: id(3), slug: "mouse", name: "Mouse", note: "Light" }],
  });
test("newsletter: brand, order, no code from texts, no direct shop link", () => {
  const { html, articles } = issue();
  assert.ok(html.includes("LEVELVEXA GAMING WEEKLY") && html.includes("Test Street 1"));
  assert.equal(articles, 2, "a story that is not public is left out");
  assert.ok(html.indexOf("Story 2") < html.indexOf("Story 1"));
  assert.ok(!html.includes("<script>") && html.includes("Official source"));
  assert.ok(html.includes("https://levelvexa.com/store/product/mouse?utm_source=newsletter"));
});
test("newsletter: product offers only for readers who agreed, own unsubscribe link for each reader", () => {
  const { html, text } = issue();
  const reader = { token: "tok", newsletterId: id(8) };
  for (const c of [html, text]) {
    const no = letter.personalize(c, { ...reader, deals: false });
    const yes = letter.personalize(c, { ...reader, deals: true });
    assert.ok(!/mouse|affiliate/i.test(no) && /mouse/i.test(yes) && /affiliate/i.test(yes));
    assert.ok(no.includes(`/newsletter/unsubscribe?t=tok&n=${id(8)}`) && !/\{\{|deals-->/.test(no + yes));
  }
  assert.equal(letter.unsubscribeHeaders(reader)["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});
test("release dates need an official https link", () => {
  assert.equal(letter.contentSchema.safeParse({ releases: [{ title: "Game", date: "2027", source: "http://a.com" }] }).success, false);
});
test("sending: safe key against double emails, clear and unclear errors", async () => {
  assert.match((await email.sendMails([], "k")).error, /Missing settings: EMAIL_PROVIDER_API_KEY, NEWSLETTER_FROM_EMAIL/);
  Object.assign(process.env, { EMAIL_PROVIDER_API_KEY: "mail-secret", NEWSLETTER_FROM_EMAIL: "news@levelvexa.com" });
  const mail = [{ to: "a@example.com", subject: "S", html: "h", text: "t", tags: { newsletter: "n" } }];
  const send = (a) => withFetch(a, () => email.sendMails(mail, "batch-1"));
  const ok = await send(() => ({ data: [{ id: "m1" }] }));
  assert.deepEqual([ok.result, ok.calls[0].headers["Idempotency-Key"]], [{ outcome: "sent", ids: ["m1"] }, "batch-1"]);
  const outcome = async (a) => (await send(a)).result.outcome;
  assert.deepEqual([await outcome(() => ({ status: 429 })), await outcome(() => ({ status: 500 })), await outcome(() => ({ status: 422 })), await outcome(() => Promise.reject(new Error("x")))], ["retry", "unknown", "failed", "unknown"]);
});
test("email reports: the official signature example, and nothing without a right signature", () => {
  mock.timers.enable({ apis: ["Date"], now: 1614265330_000 });
  process.env.EMAIL_WEBHOOK_SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
  const h = (sig, time = "1614265330") => new Headers({ "svix-id": "msg_p5jXN8AQM9LWM0D4loKWxJek", "svix-timestamp": time, "svix-signature": sig });
  const read = (body, headers) => email.mailProvider().readEvent(body, headers);
  const good = "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=";
  assert.equal(read('{"test": 2432232314}', h(good)), null, "valid signature, event not needed");
  assert.equal(read('{"test": 2432232315}', h(good)), "invalid");
  assert.equal(read('{"test": 2432232314}', h(good, "1614260000")), "invalid", "too old");
  assert.equal(read("{}", h("")), "invalid");
  mock.timers.reset();
});

// ---- Ads ----------------------------------------------------------------------------------
test("in-article ad: only between top paragraphs and never in a short article", () => {
  const p = (n) => Array.from({ length: n }, (_, i) => `<p>Text ${i}<br></p>`).join("");
  assert.equal(splitForAd(p(5), 3), null);
  const [a, b] = splitForAd(`${p(2)}<blockquote><p>Quote</p></blockquote>${p(5)}`, 3);
  assert.ok(a.endsWith("<p>Text 0<br></p>") && a.includes("</blockquote>"));
  assert.equal((a + b).match(/<p>/g).length, 8);
});

// ---- Google and reports --------------------------------------------------------------------
test("Google: not connected is said clearly, without a call", async () => {
  const { result, calls } = await withFetch(() => ({}), () => google.getSearch(7));
  assert.deepEqual([result.data, result.missing.length, calls.length], [null, 3, 0]);
});
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
test("Search Console: signed access, real zero days, errors without secrets", async () => {
  Object.assign(process.env, { GOOGLE_SERVICE_ACCOUNT_EMAIL: "bot@example.iam", GOOGLE_SERVICE_ACCOUNT_KEY: privateKey.replace(/\n/g, "\\n"), GSC_SITE_URL: "sc-domain:levelvexa.com", GA4_PROPERTY_ID: "123" });
  const now = Date.parse("2026-12-22T06:00:00Z");
  const row = { clicks: 5, impressions: 200, ctr: 0.025, position: 8 };
  const { result, calls } = await withFetch(({ url, body }) => {
    if (url.includes("oauth2")) return { access_token: "tok", expires_in: 3600 };
    const d = JSON.parse(body).dimensions?.[0];
    return { rows: d === "date" ? [{ ...row, keys: ["2026-12-19"] }] : d === "page" ? [{ ...row, keys: ["https://levelvexa.com/news/a"] }] : d === "query" ? [{ ...row, keys: ["test drop"] }] : JSON.parse(body).endDate === "2026-12-19" ? [row] : [] };
  }, () => google.getSearch(7, true, now));
  const [head, claims, sig] = new URLSearchParams(calls[0].body).get("assertion").split(".");
  assert.ok(createVerify("RSA-SHA256").update(`${head}.${claims}`).verify(publicKey, sig, "base64url"));
  assert.deepEqual([result.data.from, result.data.to, result.data.days.length, result.data.days[0].clicks, result.data.previous], ["2026-12-13", "2026-12-19", 7, 0, null]);
  assert.equal(result.data.pages[0].key, "/news/a");
  const bad = await withFetch(() => ({ status: 403, json: { error: { message: "no permission" } } }), () => google.getSearch(7, true, now + 864e5));
  assert.match(bad.result.error, /no permission.*account has access/);
});
test("Google Analytics: totals, categories, social visits", async () => {
  const v = (key, ...n) => ({ dimensionValues: [{ value: key }], metricValues: n.map((x) => ({ value: String(x) })) });
  const { result } = await withFetch(({ url, body }) => {
    if (url.includes("oauth2")) return { access_token: "tok", expires_in: 3600 };
    const d = JSON.parse(body).dimensions?.[0].name;
    return { rows: d === "date" ? [v("20261221", 4)] : d === "pagePath" ? [v("/news/a", 30, 600, 10), v("/games/minecraft", 5, 10, 5)] : d === "sessionSource" ? [v("t.co", 3), v("google", 20)] : d ? [v("Organic Search", 20)] : [v("", 10, 8, 12, 40, 0.5, 700)] };
  }, () => google.getAnalytics(7, new Map([["a", "Minecraft"]]), true, Date.parse("2026-12-22T06:00:00Z")));
  const d = result.data;
  assert.deepEqual([d.totals.users, d.totals.seconds, d.pages[0].seconds, d.categories, d.social], [10, 70, 60, [{ name: "Minecraft", value: 35 }], [{ name: "t.co", value: 3 }]]);
});
const own = facts.snapshotSchema.parse({
  articles: 3, affiliate: { clicks: 40, products: [{ name: "Mouse", clicks: 12 }], stores: [], verified: [{ currency: "INR", conversions: 2, amount: 150 }] }, income: [],
  subscribers: { active: 20, pending: 1, weekly: 18, daily: 2, deals: 5, new: 4, unsubscribed: 0 }, newsletter: { issues: 0, sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0 }, social: { published: { x: 2 }, waiting: 1, failed: 0 },
});
test("reports have only measured numbers", () => {
  const list = facts.buildFacts({ search: null, ga: null, own });
  assert.ok(list.every((f) => f.source === "LevelVexa database"));
  assert.ok(!list.some((f) => /Active users|opened/.test(f.label)));
  assert.match(facts.reportSummary(list, ["Google Analytics: not connected"]), /Missing: Google Analytics: not connected/);
  assert.deepEqual(facts.sumMoney([{ amount: 0.1, currency: "INR" }, { amount: 0.2, currency: "INR" }, { amount: 5, currency: "USD" }]), [{ currency: "INR", amount: 0.3 }, { currency: "USD", amount: 5 }]);
});
test("AI advice without evidence, with invented numbers or with bought traffic is dropped", () => {
  const list = facts.buildFacts({ search: null, ga: null, own });
  const f = list.find((x) => x.label === "Clicks on affiliate products").id;
  const a = (detail, evidence = [f]) => ({ area: "affiliate", title: "Write a mouse guide", detail, evidence });
  const { kept, dropped } = facts.checkAdvice([a("Products got 40 clicks. Write 2 guides."), a("Products got 95 clicks."), a("Do it.", []), a("Do it.", ["F999"]), a("Buy followers now.")], list);
  assert.deepEqual([kept.length, dropped, kept[0].evidence[0].value], [1, 4, "40"]);
});
test("search advice comes only from real Search Console rows", () => {
  const r = (key, impressions, ctr, position) => ({ key, impressions, ctr, position, clicks: Math.round(impressions * ctr) });
  const out = facts.searchOpportunities({ queries: [r("test drop", 200, 0.02, 8), r("rare", 5, 0, 8)], pages: [r("/news/a", 500, 0.004, 6), r("/news/b", 500, 0.1, 2)] });
  assert.deepEqual(out.map((o) => o.fingerprint), ["gsc:query:test drop", "gsc:page:/news/a"]);
  assert.ok(out.every((o) => o.evidence.length));
});
