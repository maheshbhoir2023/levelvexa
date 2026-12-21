/**
 * Tests for the news automation safety checks and the cover art. No network, no API key.
 *   npm run test:news
 * Set ART_OUT=<folder> to also save sample covers there.
 */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { ART_SCENES, renderArtwork } from "../src/lib/news/artwork.ts";
import {
  checkSeo,
  clamp,
  cleanDate,
  confidenceScore,
  contentSimilarity,
  copiedPassages,
  findDuplicateContent,
  findDuplicateTitle,
  isStuffed,
  judgeDate,
  quoteIsOnPage,
  sectionsToHtml,
  trustedSourceFor,
  unsupportedNumbers,
  urlKey,
  verifyFacts,
} from "../src/lib/news/checks.ts";
import { toWebCover } from "../src/lib/news/cover.ts";
import { parseFeed } from "../src/lib/news/feeds.ts";
import { addDays, addMonths, calendarDays, dayIST, isDay, nextFreeSlots, startOfDay, timeIST } from "../src/lib/schedule.ts";

const trusted = [
  { name: "Minecraft", domain: "minecraft.net", kind: "official" },
  { name: "Roblox", domain: "roblox.com", kind: "official" },
  { name: "IGN", domain: "ign.com", kind: "press" },
  { name: "VGC", domain: "videogameschronicle.com", kind: "press" },
];

test("the same page gives the same key", () => {
  assert.equal(urlKey("https://www.IGN.com/articles/a/?utm_source=x#top"), urlKey("http://ign.com/articles/a"));
  assert.notEqual(urlKey("https://ign.com/a?id=1"), urlKey("https://ign.com/a?id=2"));
  assert.equal(urlKey("javascript:alert(1)"), null);
  assert.equal(urlKey("not a url"), null);
});

test("only real trusted domains count, not look-alikes or forums", () => {
  assert.equal(trustedSourceFor("https://www.minecraft.net/en-us/article/x", trusted)?.name, "Minecraft");
  assert.equal(trustedSourceFor("https://fakeminecraft.net/x", trusted), null);
  assert.equal(trustedSourceFor("https://minecraft.net.evil.com/x", trusted), null);
  assert.equal(trustedSourceFor("https://devforum.roblox.com/t/1", trusted), null);
  assert.equal(trustedSourceFor("https://www.roblox.com/community/post", trusted), null);
});

const page = (url, text) => ({ url, text });
const TEXT = "The update arrives on March 4. It adds three new biomes, and players can’t miss the [free skin](https://x.y/z) offer. Servers close for two hours.";
const fact = (quote, source_url) => ({ claim: quote, quote, source_url });
const three = (url) => ["The update arrives on March 4", "It adds three new biomes", "Servers close for two hours"].map((q) => fact(q, url));

test("quotes must really be on the page", () => {
  assert.ok(quoteIsOnPage("players can't miss the free skin offer", TEXT));
  assert.ok(!quoteIsOnPage("It adds four new biomes", TEXT));
  assert.ok(!quoteIsOnPage("The update", TEXT), "too short to prove anything");
});

test("one official source is enough", () => {
  const url = "https://www.minecraft.net/a";
  const v = verifyFacts([...three(url), fact("It adds nine new bosses", url)], [page(url, TEXT)], trusted);
  assert.deepEqual([v.ok, v.facts.length, v.dropped, v.sources.length], [true, 3, 1, 1]);
});

test("one press site is not enough, two different ones are", () => {
  const a = "https://ign.com/a";
  const a2 = "https://www.ign.com/b";
  const b = "https://www.videogameschronicle.com/b";
  assert.equal(verifyFacts(three(a), [page(a, TEXT)], trusted).ok, false);
  assert.equal(verifyFacts([...three(a), ...three(a2)], [page(a, TEXT), page(a2, TEXT)], trusted).ok, false, "same site twice");
  assert.equal(verifyFacts([...three(a), ...three(b)], [page(a, TEXT), page(b, TEXT)], trusted).ok, true);
});

test("facts citing a page that was never opened, or an unknown site, are dropped", () => {
  assert.equal(verifyFacts(three("https://minecraft.net/never-opened"), [], trusted).facts.length, 0);
  const u = "https://random-blog.com/a";
  assert.equal(verifyFacts(three(u), [page(u, TEXT)], trusted).facts.length, 0);
});

test("invented numbers are reported", () => {
  const facts = [fact("The update arrives on March 4 with 1,200 items", "")];
  assert.deepEqual(unsupportedNumbers("On March 4, 1200 items and 50 skins arrive.", facts), ["50"]);
});

test("duplicate titles are found; different patches are not duplicates", () => {
  const existing = ["Minecraft spring update adds three biomes", "Valorant Patch 11.1 brings agent balance changes"];
  assert.equal(findDuplicateTitle("Minecraft's spring update officially adds three new biomes", existing), existing[0]);
  assert.equal(findDuplicateTitle("Valorant Patch 11.2 brings agent balance changes", existing), null);
  assert.equal(findDuplicateTitle("Fortnite winter event dates", existing), null);
});

test("RSS and Atom feeds are read; bad items are skipped", () => {
  const rss = `<rss><channel><title>Site</title>
    <item><title><![CDATA[New <b>map</b> &amp; mode]]></title><link>https://news.xbox.com/a</link><pubDate>Sat, 19 Dec 2026 10:00:00 +0000</pubDate></item>
    <item><title>No link</title></item>
    <item><title>Bad link</title><link>javascript:alert(1)</link></item>
    <item><title>Bad date</title><link>https://news.xbox.com/b</link><pubDate>soon</pubDate></item></channel></rss>`;
  const items = parseFeed(rss, "Xbox RSS");
  assert.deepEqual(items.map((i) => [i.title, i.url, i.publishedAt]), [
    ["New map & mode", "https://news.xbox.com/a", "2026-12-19T10:00:00.000Z"],
    ["Bad date", "https://news.xbox.com/b", null],
  ]);
  const atom = `<feed><entry><title>Patch</title><link rel="self" href="https://x.com/self"/><link rel="alternate" href="https://x.com/patch?a=1&amp;b=2"/><updated>2026-12-19T10:00:00Z</updated></entry></feed>`;
  assert.equal(parseFeed(atom, "x")[0].url, "https://x.com/patch?a=1&b=2");
  assert.deepEqual(parseFeed("<html>not a feed</html>", "x"), []);
});

test("publication dates are never guessed", () => {
  const now = Date.parse("2026-12-20T06:00:00Z");
  assert.equal(cleanDate("2026-12-19"), "2026-12-19");
  for (const bad of ["2026-02-31", "yesterday", "19/12/2026", "", null, undefined]) assert.equal(cleanDate(bad), null);
  assert.equal(judgeDate("2026-12-19", now), "current");
  assert.equal(judgeDate("2026-12-10", now), "old");
  assert.equal(judgeDate("2026-12-25", now), "future");
  assert.equal(judgeDate(null, now), "unknown");
});

test("copied passages are found; rewording and short quotes are fine", () => {
  const source = [page("https://a.com", "The winter festival begins next Tuesday and every player who logs in receives a free snow themed outfit and banner.")];
  const copied = copiedPassages("Good news. The winter festival begins next Tuesday and every player who logs in receives a free snow themed outfit, says the studio.", source);
  assert.equal(copied.length, 1);
  assert.ok(copied[0].startsWith("the winter festival") && copied[0].endsWith("outfit"));
  assert.deepEqual(copiedPassages("Log in from Tuesday to pick up a free winter outfit and a banner during the festival.", source), []);
  assert.deepEqual(copiedPassages('The studio said "The winter festival begins next Tuesday and every player who logs in receives a free snow themed outfit".', source), []);
});

test("articles with the same content are duplicates, even with another title", () => {
  const a = "Minecraft adds three biomes on March 4. The free update brings new caves, forests and rivers. Servers close for two hours before launch.";
  const b = "On March 4 Minecraft adds three biomes. New caves, forests and rivers arrive in the free update. Servers close two hours before launch.";
  const c = "Valorant changes two agents in the next patch. Riot lowers the cost of one ability and fixes a map bug on Ascent.";
  assert.ok(contentSimilarity(a, b) > 0.9);
  assert.ok(contentSimilarity(a, c) < 0.3);
  assert.equal(findDuplicateContent(b, [{ title: "C", text: c }, { title: "A", text: a }])?.title, "A");
  assert.equal(findDuplicateContent(c, [{ title: "A", text: a }]), null);
  assert.equal(contentSimilarity("", a), 0);
});

test("generated images are validated and converted to 1600×900 WebP", async () => {
  const make = (width, height) => sharp({ create: { width, height, channels: 3, background: "#b14dff" } });
  const meta = await sharp(await toWebCover(await make(1536, 864).png().toBuffer())).metadata();
  assert.deepEqual([meta.width, meta.height, meta.format], [1600, 900, "webp"]);
  await assert.rejects(toWebCover(Buffer.from("<html>error</html>")), /not a valid PNG/);
  await assert.rejects(toWebCover(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1200"/>')), /not a valid PNG/);
  await assert.rejects(toWebCover(await make(200, 100).png().toBuffer()), /too small/);
});

test("article HTML is built from escaped text; long text is cut at a word", () => {
  assert.equal(
    sectionsToHtml([{ heading: null, paragraphs: ["A <script>x</script> & b", " "] }, { heading: "Next", paragraphs: ["C"] }, { heading: "Empty", paragraphs: [] }]),
    "<p>A &lt;script&gt;x&lt;/script&gt; &amp; b</p><h2>Next</h2><p>C</p>",
  );
  const c = clamp("one two three four five six", 15);
  assert.equal(c, "one two three…");
  assert.ok(clamp("x".repeat(500), 70).length <= 70);
});

test("every cover scene renders to a 1600×900 WebP and different stories look different", async () => {
  for (const scene of ART_SCENES) {
    const svg = renderArtwork(`story ${scene}`, scene, 270);
    assert.equal(svg, renderArtwork(`story ${scene}`, scene, 270));
    assert.notEqual(svg, renderArtwork("another story", scene, 270));
    const img = await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
    const meta = await sharp(img).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [1600, 900, "webp"]);
    assert.ok(img.length < 5 * 1024 * 1024);
    if (process.env.ART_OUT) await writeFile(join(process.env.ART_OUT, `${scene}.png`), await sharp(img).resize(800).png().toBuffer());
  }
});

test("confidence: official and independent sources raise it, conflicts and lost facts lower it", () => {
  const v = (sources, facts, over = {}) => ({ ok: true, sources, facts: Array(facts).fill(fact("x", "y")), dropped: 0, ...over });
  const [official, ign, vgc] = [trusted[0], trusted[2], trusted[3]];
  const clash = { point: "date", details: "March 4 or 5", main: true };
  assert.ok(confidenceScore(v([official, ign], 8), true, []) >= 95);
  assert.ok(confidenceScore(v([ign, vgc], 3), true, []) >= 60);
  assert.ok(confidenceScore(v([ign, vgc], 3), true, [clash]) < 65);
  assert.ok(confidenceScore(v([ign, vgc], 3), false, [clash]) < 60, "goes to manual review");
  assert.ok(confidenceScore(v([official, ign], 9, { ok: false }), true, []) < 40, "never high when the check failed");
  assert.equal(confidenceScore(v([ign], 0, { ok: false, dropped: 9 }), false, Array(9).fill(clash)), 0);
});

test("the SEO agent cannot add numbers, change the story, stuff keywords or invent links", () => {
  assert.ok(isStuffed("Minecraft update: Minecraft news, Minecraft skins"));
  assert.ok(!isStuffed("Minecraft update adds three new biomes"));
  const original = {
    title: "Minecraft update adds three new biomes",
    seo_title: "Minecraft update adds new biomes",
    meta_description: "The next Minecraft update adds three new biomes and a free skin for every player.",
    tags: ["Minecraft"],
    text: TEXT,
  };
  const facts = [fact("The update arrives on March 4", "x"), fact("It adds three new biomes", "x")];
  const pages = [{ path: "/games/minecraft", title: "Minecraft" }];
  const base = { ...original, slug: "minecraft-update-three-biomes", keywords: [{ phrase: "minecraft biomes", reason: "topic" }], internal_links: [{ path: "/games/minecraft", reason: "hub" }, { path: "/made-up", reason: "x" }, { path: "https://evil.com", reason: "x" }] };
  const good = checkSeo({ ...base, title: "Minecraft update brings three new biomes on March 4" }, original, facts, pages);
  assert.equal(good.title, "Minecraft update brings three new biomes on March 4");
  assert.deepEqual(good.internal_links.map((l) => l.path), ["/games/minecraft"]);
  for (const title of ["Minecraft update adds 75 new biomes for players", "Fortnite season ends with a giant concert tonight", "Minecraft biomes: Minecraft update, Minecraft news", ""]) {
    assert.equal(checkSeo({ ...base, title }, original, facts, pages).title, original.title, title);
  }
  assert.equal(good.slug, "minecraft-update-three-biomes");
  const other = checkSeo({ ...base, slug: "fortnite-concert-tonight", seo_title: "Fortnite season ends with a concert", meta_description: "Fortnite players get a giant concert tonight, with famous singers, rare outfits and a big live event." }, original, facts, pages);
  assert.deepEqual([other.slug, other.seo_title, other.meta_description], ["", original.seo_title, original.meta_description]);
});

test("calendar days and India time", () => {
  assert.equal(dayIST("2026-12-31T18:30:00Z"), "2027-01-01");
  assert.equal(timeIST("2026-12-31T18:29:00Z"), "23:59");
  assert.equal(startOfDay("2027-01-01"), "2026-12-31T18:30:00.000Z");
  assert.equal(addDays("2028-02-28", 2), "2028-03-01");
  assert.deepEqual([addMonths("2026-01-31", 1), addMonths("2026-01-15", -1)], ["2026-02-01", "2025-12-01"]);
  assert.deepEqual(["2026-02-30", "2026-2-1", null, ["2026-01-01"]].map(isDay), [false, false, false, false]);
  const week = calendarDays("week", "2026-12-20"); // a Sunday
  assert.deepEqual([week[0], week[6]], ["2026-12-14", "2026-12-20"]);
  const month = calendarDays("month", "2026-12-21");
  assert.deepEqual([month[0], month.at(-1), month.length % 7], ["2026-11-30", "2027-01-03", 0]);
  assert.equal(calendarDays("month", "2027-02-10").length, 28);
});

test("free publishing times: never in the past, never twice, at the chosen times", () => {
  const now = Date.parse("2026-12-21T12:00:00+05:30");
  const taken = [new Date("2026-12-21T14:00:00+05:30").toISOString()];
  const got = nextFreeSlots(4, ["14:00:00", "10:00:00", "12:10:00", "14:00"], taken, now).map((t) => `${dayIST(t)} ${timeIST(t)}`);
  assert.deepEqual(got, ["2026-12-22 10:00", "2026-12-22 12:10", "2026-12-22 14:00", "2026-12-23 10:00"]);
  assert.deepEqual(nextFreeSlots(3, [], [], now), []);
});
