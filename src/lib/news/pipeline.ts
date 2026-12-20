import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentName, Database, Json } from "@/lib/database.types";
import { IMAGE_BUCKET } from "@/lib/env";
import {
  clamp,
  cleanDate,
  copiedPassages,
  findDuplicateContent,
  findDuplicateTitle,
  judgeDate,
  sectionsToHtml,
  trustedSourceFor,
  unsupportedNumbers,
  urlKey,
  verifyFacts,
  type Page,
  type TrustedSource,
  type Verification,
} from "@/lib/news/checks";
import { checkStory, describeError, newUsage, researchStories, writeArticle, type Draft, type Usage } from "@/lib/news/claude";
import { coverPath, generateCover, imageBriefSchema, imageProvider, type ImageBrief, type ImageInfo } from "@/lib/news/images";
import { collectLeads } from "@/lib/news/leads";
import { emailApprovalRequest } from "@/lib/news/notify";
import { htmlToText, sanitizeArticleHtml } from "@/lib/sanitize";
import { createRobotClient } from "@/lib/supabase/robot";
import { TIMEZONE } from "@/lib/time";
import { plainTextLength, slugify } from "@/lib/validation";

/**
 * AI gaming news engine. Six agents, each logged as its own step:
 *   research → (duplicate) → verification → writing → (duplicate) → image → approval
 * The second duplicate check runs before the image, so no picture is paid for twice.
 * Nothing here can publish. That needs an admin, and the database enforces it.
 */

export type Task = "research" | "process";
export type Trigger = "cron" | "manual";
type Db = SupabaseClient<Database>;
type Ctx = { usage: Usage; signal: AbortSignal; runId: string | null };

// Vercel stops a request after 300 s; a normal server has no such limit.
const PLATFORM_LIMIT_MS = process.env.VERCEL ? 280_000 : 90 * 60_000;
const RUN_LIMIT_MS = 10 * 60_000; // must stay below the 15 minutes after which the database frees a stuck run
const MIN_TIME_FOR_STORY_MS = 150_000;

function unwrap<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

/** Like unwrap, for calls that must return a value. */
function need<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  const data = unwrap(res, what);
  if (data == null) throw new Error(`${what}: no answer from the database`);
  return data;
}

const asJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Json;
const today = () => new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, dateStyle: "full" }).format(new Date());
const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Runs one agent and records job ID, times, status, retry count, article and error. */
async function step<T>(
  db: Db,
  ctx: Ctx,
  agent: AgentName,
  ref: { candidateId?: string; articleId?: string; retry?: number },
  work: () => Promise<{ value: T; detail: string; articleId?: string }>,
): Promise<T> {
  const id = need(
    await db.rpc("automation_step_start", {
      p_run_id: ctx.runId,
      p_agent: agent,
      p_candidate_id: ref.candidateId ?? null,
      p_article_id: ref.articleId ?? null,
      p_retry: ref.retry ?? 0,
    }),
    "Could not write the log",
  );
  const finish = (ok: boolean, detail: string | null, error: string | null, articleId?: string) =>
    db.rpc("automation_step_finish", { p_id: id, p_ok: ok, p_detail: detail, p_error: error, p_article_id: articleId ?? null });
  try {
    const { value, detail, articleId } = await work();
    await finish(true, detail, null, articleId);
    return value;
  } catch (e) {
    await finish(false, null, describeError(e));
    throw e;
  }
}

async function loadTrusted(db: Db) {
  const rows = unwrap(
    await db.from("trusted_sources").select("name, domain, kind, feed_url").eq("is_active", true).order("kind").order("name"),
    "Could not load trusted sources",
  );
  if (!rows?.length) throw new Error("There are no active trusted sources. Add some in the automation settings.");
  return rows;
}

/** Titles of recent articles and stories (last 45 days), used for duplicate checks. */
async function loadKnownTitles(db: Db, exceptCandidate?: string) {
  const [articles, stories] = await Promise.all([
    db.from("news_articles").select("title").gte("created_at", since(45)).order("created_at", { ascending: false }).limit(450),
    db
      .from("news_candidates")
      .select("id, headline")
      .in("status", ["queued", "processing", "drafted"])
      .gte("created_at", since(45))
      .order("created_at", { ascending: false })
      .limit(450),
  ]);
  const titles = [
    ...(unwrap(articles, "Could not load articles") ?? []).map((a) => a.title),
    ...(unwrap(stories, "Could not load stories") ?? []).filter((s) => s.id !== exceptCandidate).map((s) => s.headline),
  ];
  return [...new Set(titles)];
}

// ---------------------------------------------------------------------------
// Agent 1: research
// ---------------------------------------------------------------------------

async function research(db: Db, ctx: Ctx): Promise<string> {
  const [trusted, known, categoriesRes, settingsRes] = await Promise.all([
    loadTrusted(db),
    loadKnownTitles(db),
    db.from("game_categories").select("id, name, slug, description").eq("is_active", true).order("name"),
    db.from("automation_settings").select("daily_limit").single(),
  ]);
  const categories = unwrap(categoriesRes, "Could not load categories") ?? [];
  const target = unwrap(settingsRes, "Could not load settings")?.daily_limit ?? 10;
  if (!categories.length) throw new Error("There are no active categories.");

  return step(db, ctx, "research", {}, async () => {
    const { leads, problems } = await collectLeads(categories.map((c) => c.name), trusted);

    // Groups of six topics are searched at the same time, so every topic gets attention.
    const groups: (typeof categories)[] = [];
    for (let i = 0; i < categories.length; i += 6) groups.push(categories.slice(i, i + 6));
    // Some stories will fail the source check, so a few more than the target are collected.
    const perGroup = Math.min(10, Math.ceil((target + 4) / groups.length));
    const results = await Promise.allSettled(
      groups.map((g) => researchStories(ctx, { today: today(), max: perGroup, categories: g, otherTopics: categories.filter((c) => !g.includes(c)).map((c) => c.name), trusted, knownTitles: known.slice(0, 120), leads })),
    );
    const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r) => r.status === "rejected");
    if (!done.length && failed) throw failed.reason;
    if (failed) problems.push(`one group of topics could not be searched: ${describeError(failed.reason)}`);

    const seen = new Set([...done.flatMap((d) => d.seenUrls), ...leads.map((l) => l.url)].map(urlKey));
    const count = { added: 0, duplicates: 0, untrusted: 0, old: 0 };
    const titles = [...known];
    const games = new Set<string>();
    for (const s of done.flatMap((d) => d.stories)) {
      const key = urlKey(s.source_url);
      const category = categories.find((c) => c.slug === s.category);
      const source = trustedSourceFor(s.source_url, trusted);
      // The page must come from real search results or a feed, and from a trusted site.
      if (!key || !category || !source || s.headline.trim().length < 5 || !seen.has(key)) {
        count.untrusted++;
        continue;
      }
      const publishedOn = cleanDate(s.published_on);
      if (judgeDate(publishedOn) === "old") {
        count.old++;
        continue;
      }
      const twin = findDuplicateTitle(s.headline, titles);
      const isNew = unwrap(
        await db.rpc("automation_add_candidate", {
          p_headline: s.headline.trim(),
          p_summary: s.summary.trim(),
          p_category_id: category.id,
          p_source_url: s.source_url,
          p_source_key: key,
          p_source_name: source.name,
          p_published_on: publishedOn,
          p_duplicate_of: twin,
        }),
        "Could not save a story",
      );
      if (!isNew || twin) count.duplicates++;
      else {
        count.added++;
        games.add(category.name);
        titles.push(s.headline);
      }
    }

    const quiet = categories.filter((c) => !games.has(c.name)).map((c) => c.name);
    const detail = [
      `${count.added} new ${count.added === 1 ? "story" : "stories"} found (target ${target}). Skipped: ${count.duplicates} duplicate, ${count.old} too old, ${count.untrusted} without a trusted source.`,
      quiet.length ? `No new story for: ${quiet.join(", ")}.` : "",
      problems.length ? `Problems: ${problems.join("; ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return { value: detail, detail };
  });
}

// ---------------------------------------------------------------------------
// Agents 2 to 6: one story
// ---------------------------------------------------------------------------

/** Ends a story without an article. This is a normal result, not an error. */
class StoryClosed extends Error {
  constructor(
    readonly status: "duplicate" | "needs_review" | "rejected",
    readonly reason: string,
    readonly verification?: object,
    readonly duplicateOf: string | null = null,
  ) {
    super(reason);
  }
}

type Checked = { explanation: string; publishedOn: string; verified: Verification; pages: Page[] };
type Cover = { url: string; info: ImageInfo };
type Progress = { checked?: Checked; draft?: Draft; warnings?: string[]; cover?: Cover };

async function uploadCover(db: Db, brief: ImageBrief, signal: AbortSignal, folder: "automation" | "articles"): Promise<Cover> {
  const { image, info } = await generateCover(brief, signal);
  const path = coverPath(folder);
  const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, image, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`The picture could not be uploaded: ${error.message}`);
  return { url: db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl, info };
}

async function freeSlug(db: Db, title: string, id: string) {
  const base = slugify(title).slice(0, 100).replace(/-+$/, "") || "news";
  const taken = unwrap(await db.from("news_articles").select("id").eq("slug", base).is("deleted_at", null).limit(1), "Could not check the URL slug");
  return taken?.length || base.length < 3 ? `${base}-${id.slice(0, 6)}` : base;
}

const cleanTags = (tags: string[]) => {
  const out = new Map<string, string>();
  for (const t of tags) {
    const tag = t.replace(/[#<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (tag.length > 1 && !out.has(tag.toLowerCase())) out.set(tag.toLowerCase(), tag);
  }
  return [...out.values()].slice(0, 6);
};

async function processNext(db: Db, ctx: Ctx): Promise<string> {
  const [story] = unwrap(await db.rpc("automation_claim_candidate"), "Could not take a story from the queue") ?? [];
  if (!story) return "Nothing to write";
  const ref = { candidateId: story.id, retry: story.attempts - 1 };
  const progress = (story.progress ?? {}) as Progress; // steps that an earlier attempt already finished
  const save = async () => unwrap(await db.rpc("automation_save_progress", { p_id: story.id, p_progress: asJson(progress) }), "Could not save progress");

  const close = async (status: "queued" | StoryClosed["status"], reason: string, verification?: object, duplicateOf: string | null = null) =>
    unwrap(
      await db.rpc("automation_close_candidate", {
        p_id: story.id,
        p_status: status,
        p_reason: reason,
        p_verification: verification ? asJson(verification) : null,
        p_duplicate_of: duplicateOf,
      }),
      "Could not update the story",
    );

  try {
    const [trusted, known, categoryRes]: [TrustedSource[], string[], { data: { name: string; slug: string } | null; error: { message: string } | null }] = await Promise.all([
      loadTrusted(db),
      loadKnownTitles(db, story.id),
      db.from("game_categories").select("name, slug").eq("id", story.category_id).maybeSingle(),
    ]);
    const topic = unwrap(categoryRes, "Could not load the category");
    const category = topic?.name ?? "Gaming";

    // Agent 5, first check: headline (no AI cost)
    const twin = findDuplicateTitle(story.headline, known);
    if (twin) {
      await step(db, ctx, "duplicate", ref, async () => ({ value: null, detail: `Duplicate headline: same story as "${twin}"` }));
      throw new StoryClosed("duplicate", `Same story as "${twin}"`, undefined, twin);
    }

    // Agent 2: source verification, including "is this the same event?"
    progress.checked ??= await step<Checked | StoryClosed>(db, ctx, "verification", ref, async () => {
      const r = await checkStory(ctx, {
        today: today(),
        headline: story.headline,
        summary: story.summary,
        sourceUrl: story.source_url,
        trusted,
        knownTitles: known.slice(0, 120),
      });
      const verified = verifyFacts(r.facts, r.pages, trusted);
      const publishedOn = cleanDate(r.published_on) ?? story.published_on;
      const evidence = { explanation: r.explanation, published_on: publishedOn, ...verified };
      const age = judgeDate(publishedOn);
      const closed =
        r.verdict === "duplicate"
          ? new StoryClosed("duplicate", `Same event as "${r.duplicate_of ?? "an existing story"}". ${r.explanation}`, evidence, r.duplicate_of)
          : r.verdict === "outdated" || age === "old"
            ? new StoryClosed("rejected", `Not current. ${r.explanation}`, evidence)
            : r.verdict !== "confirmed"
              ? new StoryClosed("needs_review", `Not confirmed. ${r.explanation}`, evidence)
              : !verified.ok
                ? new StoryClosed("needs_review", verified.reason, evidence)
                : age !== "current" || !publishedOn
                  ? new StoryClosed("needs_review", "The publication date could not be confirmed", evidence)
                  : null;
      if (closed || !publishedOn) return { value: closed!, detail: closed!.reason };
      // Only the pages used as sources are kept, for the copy check after writing.
      const used = new Set(verified.sources.map((s) => urlKey(s.url)));
      const pages = r.pages.filter((p) => used.has(urlKey(p.url))).map((p) => ({ url: p.url, text: p.text.slice(0, 40_000) }));
      return {
        value: { explanation: r.explanation, publishedOn, verified, pages },
        detail: `${verified.reason}. ${verified.facts.length} facts confirmed, ${verified.sources.length} source(s), published ${publishedOn}`,
      };
    }).then(async (r) => {
      if (r instanceof StoryClosed) throw r;
      progress.checked = r;
      await save();
      return r;
    });
    const { verified, explanation, publishedOn, pages } = progress.checked;

    // Agent 3: writing
    if (!progress.draft) {
      progress.draft = await step(db, ctx, "writing", ref, async () => {
        const input = { today: today(), headline: story.headline, category, facts: verified.facts, sources: verified.sources };
        const textOf = (d: Draft) => `${d.title}. ${d.excerpt}. ${d.sections.flatMap((s) => [s.heading ?? "", ...s.paragraphs]).join(" ")}`;
        let draft = await writeArticle(ctx, input);
        let copied = copiedPassages(textOf(draft), pages);
        if (copied.length) {
          draft = await writeArticle(ctx, { ...input, tooClose: copied });
          copied = copiedPassages(textOf(draft), pages);
        }
        if (plainTextLength(sectionsToHtml(draft.sections)) < 300) throw new Error("The written article was too short.");
        progress.warnings = copied.map((c) => `Very close to a source text, please reword: "${clamp(c, 150)}"`);
        const numbers = unsupportedNumbers(textOf(draft), verified.facts);
        if (numbers.length) progress.warnings.push(`Check these numbers, they are not in the confirmed facts: ${numbers.slice(0, 15).join(", ")}`);
        if (verified.dropped) progress.warnings.push(`${verified.dropped} fact(s) were left out because the quote was not found on a trusted page.`);
        return { value: draft, detail: `"${clamp(draft.title, 160)}"${progress.warnings.length ? `, ${progress.warnings.length} warning(s)` : ""}` };
      });
      await save();
    }
    const draft = progress.draft;
    const title = clamp(draft.title, 160);
    const excerpt = clamp(draft.excerpt, 300);
    const content = sanitizeArticleHtml(sectionsToHtml(draft.sections));

    // Agent 5, second check: the finished text against existing articles
    await step(db, ctx, "duplicate", ref, async () => {
      const existing = (
        unwrap(await db.from("news_articles").select("title, content").gte("created_at", since(45)).order("created_at", { ascending: false }).limit(450), "Could not load articles") ?? []
      ).map((a) => ({ title: a.title, text: htmlToText(a.content) }));
      const match = findDuplicateTitle(title, known) ?? findDuplicateContent(htmlToText(content), existing)?.title ?? null;
      return match
        ? { value: new StoryClosed("duplicate", `Same story as "${match}"`, undefined, match), detail: `Duplicate of "${match}"` }
        : { value: null, detail: `No duplicate among ${existing.length} recent articles` };
    }).then((r) => {
      if (r) throw r;
    });

    // Agent 4: picture. If it fails, the article is kept as an incomplete draft.
    const brief: ImageBrief = { prompt: draft.cover_prompt, scene: draft.cover_scene, hue: draft.cover_hue, seed: story.id, alt: clamp(draft.cover_alt, 250) };
    let imageError: string | null = null;
    try {
      progress.cover ??= await step(db, ctx, "image", ref, async () => ({
        value: await uploadCover(db, brief, ctx.signal, "automation"),
        detail: `Picture created with "${imageProvider()}" and uploaded`,
      }));
    } catch (e) {
      imageError = describeError(e);
    }
    if (progress.cover) await save();

    // Agent 6: hand over to the admin. The database fixes the status and creates the notification.
    const warnings = progress.warnings ?? [];
    const articleId = await step(db, ctx, "approval", ref, async () => {
      const id = need(
        await db.rpc("automation_create_article", {
          p_candidate_id: story.id,
          p_article: {
            title,
            slug: await freeSlug(db, title, story.id),
            excerpt,
            content,
            featured_image: progress.cover?.url ?? null,
            image_alt: progress.cover ? brief.alt || null : null,
            image_info: progress.cover?.info ?? null,
            article_type: topic?.slug === "esports" ? "esports" : draft.article_type, // shown on the Esports page
            seo_title: clamp(draft.seo_title, 70) || null,
            meta_description: clamp(draft.meta_description, 170) || null,
            tags: cleanTags(draft.tags),
          },
          p_sources: verified.sources.map(({ name, url }) => ({ name, url, published_at: urlKey(url) === story.source_key ? publishedOn : null })),
          p_verification: asJson({ explanation, published_on: publishedOn, ...verified, warnings }),
          p_image_brief: brief,
          p_image_error: imageError,
        }),
        "Could not save the article",
      );
      return { value: id, articleId: id, detail: imageError ? "Saved as an incomplete draft: the picture is missing" : "Waiting for admin approval" };
    });
    await emailApprovalRequest({ id: articleId, title, excerpt, check: [verified.reason, ...warnings].join(". "), imageMissing: !!imageError });
    return imageError ? `"${title}" was saved as a draft without a picture. ${imageError}` : `"${title}" is waiting for approval`;
  } catch (e) {
    if (e instanceof StoryClosed) {
      await close(e.status, e.reason, e.verification, e.duplicateOf);
      return `"${clamp(story.headline, 120)}": ${e.status.replace("_", " ")}. ${e.reason}`;
    }
    await close("queued", describeError(e)).catch(() => {});
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------

/** Runs one task and records it. Returns false when there was nothing to do. */
async function runTask(db: Db, task: Task, trigger: Trigger, limitMs: number): Promise<boolean> {
  const runId = unwrap(await db.rpc("automation_start_run", { p_task: task, p_trigger: trigger }), "Could not start the run");
  if (!runId) return false;

  const ctx: Ctx = { usage: newUsage(), signal: AbortSignal.timeout(Math.min(limitMs, RUN_LIMIT_MS)), runId };
  let summary: string | null = null;
  let error: string | null = null;
  try {
    summary = task === "research" ? await research(db, ctx) : await processNext(db, ctx);
  } catch (e) {
    error = describeError(e);
    console.error(`[news] ${task} failed:`, error);
  }
  unwrap(
    await db.rpc("automation_finish_run", {
      p_id: runId,
      p_ok: !error,
      p_summary: summary,
      p_error: error,
      p_input_tokens: ctx.usage.input,
      p_output_tokens: ctx.usage.output,
      p_web_searches: ctx.usage.searches,
    }),
    "Could not save the run result",
  );
  if (error) throw new Error(error);
  return true;
}

/** Called after the response was sent, so errors are logged and never thrown. */
export async function runAutomation(task: Task, trigger: Trigger) {
  const deadline = Date.now() + PLATFORM_LIMIT_MS;
  const left = () => deadline - Date.now();
  try {
    const db = await createRobotClient();
    await runTask(db, task, trigger, left());
    if (trigger === "cron") return; // the schedule calls again for the next story
    while (left() > MIN_TIME_FOR_STORY_MS && (await runTask(db, "process", trigger, left())));
  } catch (e) {
    console.error("[news] stopped:", e instanceof Error ? e.message : e);
  }
}

/**
 * Admin retry for an article whose picture failed. Runs with the admin's own session.
 * Afterwards the article moves to Pending Approval.
 */
export async function retryArticleImage(db: Db, articleId: string) {
  const row = unwrap(await db.from("news_candidates").select("id, image_brief").eq("article_id", articleId).not("image_error", "is", null).maybeSingle(), "Could not load the story");
  const brief = imageBriefSchema.safeParse(row?.image_brief);
  if (!row || !brief.success) throw new Error("This article has no failed picture.");
  const ctx: Ctx = { usage: newUsage(), signal: AbortSignal.timeout(240_000), runId: null };
  await step(db, ctx, "image", { candidateId: row.id, articleId, retry: 1 }, async () => {
    const { url, info } = await uploadCover(db, brief.data, ctx.signal, "articles");
    unwrap(await db.from("news_articles").update({ featured_image: url, image_alt: brief.data.alt || null, image_info: info }).eq("id", articleId).is("deleted_at", null).select("id").single(), "Could not save the picture");
    unwrap(await db.from("news_articles").update({ status: "pending_approval" }).eq("id", articleId).eq("status", "draft").select("id"), "Could not submit the article");
    return { value: null, detail: `Picture created with "${imageProvider()}" after a retry` };
  });
}
