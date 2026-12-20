/**
 * Database security & workflow tests for the Supabase migrations.
 *
 * Runs every migration in supabase/migrations (except pg_cron scheduling) inside PGlite,
 * a real PostgreSQL engine compiled to WebAssembly, with small stand-ins for the parts
 * of Supabase that are not plain Postgres (auth.users, auth.uid(), storage tables, API roles).
 *
 *   npm run test:db
 */
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const db = new PGlite();
const MIGRATIONS = join(import.meta.dirname, "..", "supabase", "migrations");

// ---------------------------------------------------------------------------
// Supabase stand-ins
// ---------------------------------------------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
`);

const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  if (f.includes("schedule_cron")) continue; // pg_cron is not available in PGlite
  await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
let passed = 0;
const failures = [];

async function as(who, fn) {
  // who: "anon" | { id } (authenticated) | "postgres" (trusted server / SQL editor / pg_cron)
  return db.transaction(async (tx) => {
    if (who === "anon") {
      await tx.exec(`set local role anon; select set_config('request.jwt.claim.role','anon',true);`);
    } else if (who !== "postgres") {
      await tx.exec(
        `set local role authenticated;
         select set_config('request.jwt.claim.role','authenticated',true);
         select set_config('request.jwt.claim.sub','${who.id}',true);`,
      );
    }
    return fn(tx);
  });
}

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${e.message}`);
  }
}

function eq(actual, expected, msg = "") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function rejects(promise, pattern) {
  try {
    await promise;
  } catch (e) {
    if (pattern && !pattern.test(e.message)) throw new Error(`wrong error: ${e.message}`);
    return;
  }
  throw new Error("expected an error but the statement succeeded");
}

const q = async (who, sql, params = []) => (await as(who, (tx) => tx.query(sql, params))).rows;
const one = async (who, sql, params) => (await q(who, sql, params))[0];

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------
const ADMIN = { id: "00000000-0000-4000-8000-00000000000a" };
const USER = { id: "00000000-0000-4000-8000-00000000000b" };
await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1,'admin@example.com','{}'), ($2,'player@example.com', '{"role":"admin"}')`, [ADMIN.id, USER.id]);
const cat = (await db.query(`select id from public.game_categories where slug = 'minecraft'`)).rows[0].id;

async function newArticle(who, slug, extra = "") {
  return one(
    who,
    `insert into public.news_articles (title, slug, excerpt, content, category_id ${extra ? ", status" : ""})
     values ('Test article ${slug}', '${slug}', 'Short description', '<p>Body</p>', '${cat}' ${extra ? `, '${extra}'` : ""})
     returning *`,
  );
}
const setStatus = (who, id, status, more = "") =>
  one(who, `update public.news_articles set status = '${status}' ${more} where id = '${id}' returning *`);

console.log("\nLevelVexa database tests\n");

// ---------------------------------------------------------------------------
console.log("Seed data");
await test("10 games and 6 topics are seeded, no articles", async () => {
  eq((await one("postgres", `select count(*)::int n from public.game_categories`)).n, 16);
  eq((await one("postgres", `select count(*)::int n from public.news_articles`)).n, 0);
});

console.log("Profiles and roles");
await test("profiles are created for new users with role 'user' (metadata role ignored)", async () => {
  const rows = await q("postgres", `select email, role from public.profiles order by email`);
  eq(rows, [{ email: "admin@example.com", role: "user" }, { email: "player@example.com", role: "user" }]);
});
await test("a user cannot make themselves admin", async () => {
  await rejects(q(USER, `update public.profiles set role = 'admin' where id = '${USER.id}'`), /permission denied/);
});
await test("a user can change their own display name only", async () => {
  await q(USER, `update public.profiles set display_name = 'Player One' where id = '${USER.id}'`);
  const others = await q(USER, `update public.profiles set display_name = 'hacked' where id = '${ADMIN.id}' returning id`);
  eq(others.length, 0, "other profile");
});
await test("anon cannot read profiles (emails stay private)", async () => {
  await rejects(q("anon", `select * from public.profiles`), /permission denied/);
});
await test("admin bootstrap works from the SQL editor (trusted context)", async () => {
  await q("postgres", `update public.profiles set role = 'admin' where email = 'admin@example.com'`);
  eq((await one(ADMIN, `select public.is_admin() a`)).a, true);
  eq((await one(USER, `select public.is_admin() a`)).a, false);
  eq((await one("anon", `select public.is_admin() a`)).a, false);
});
await test("even an admin cannot change roles through the API", async () => {
  await rejects(q(ADMIN, `update public.profiles set role = 'user' where id = '${ADMIN.id}'`), /permission denied/);
});

console.log("Article permissions");
await test("anon and normal users cannot create articles", async () => {
  await rejects(newArticle("anon", "anon-post"), /permission denied|row-level security/);
  await rejects(newArticle(USER, "user-post"), /row-level security/);
});
await test("articles cannot be inserted as published/approved", async () => {
  await rejects(newArticle(ADMIN, "sneaky", "published"), /must start as draft/);
  await rejects(newArticle(ADMIN, "sneaky2", "approved"), /must start as draft/);
});

let A;
await test("admin creates a draft; author and revision are recorded", async () => {
  A = await newArticle(ADMIN, "first-article");
  eq([A.status, A.approval_status, A.author_id], ["draft", "not_submitted", ADMIN.id]);
  eq((await one(ADMIN, `select revision_note from public.article_revisions where article_id = '${A.id}'`)).revision_note, "Created as draft");
});
await test("drafts are invisible to anon and normal users", async () => {
  eq((await q("anon", `select id from public.news_articles`)).length, 0);
  eq((await q(USER, `select id from public.news_articles`)).length, 0);
  eq((await q("anon", `select id from public.published_articles`)).length, 0);
});
await test("normal users cannot update articles", async () => {
  eq((await q(USER, `update public.news_articles set title = 'Hacked title' where id = '${A.id}' returning id`)).length, 0);
});

console.log("Approval workflow");
await test("draft cannot skip approval (draft → published / approved / scheduled)", async () => {
  await rejects(setStatus(ADMIN, A.id, "published"), /Invalid status change/);
  await rejects(setStatus(ADMIN, A.id, "approved"), /Invalid status change/);
  await rejects(setStatus(ADMIN, A.id, "scheduled", `, scheduled_at = now() + interval '1 day'`), /Invalid status change/);
});
await test("submit → pending → approved records approver", async () => {
  eq((await setStatus(ADMIN, A.id, "pending_approval")).approval_status, "pending");
  const r = await setStatus(ADMIN, A.id, "approved");
  eq([r.approval_status, r.approved_by, r.approved_at !== null], ["approved", ADMIN.id, true]);
  eq((await q("anon", `select id from public.news_articles`)).length, 0, "approved is not public");
});
await test("approved_by / published_at cannot be forged without a status change", async () => {
  const r = await one(ADMIN, `update public.news_articles set approved_by = null, published_at = now() where id = '${A.id}' returning approved_by, published_at`);
  eq([r.approved_by, r.published_at], [ADMIN.id, null]);
});

let B;
await test("reject requires a reason; return to draft; re-submit", async () => {
  B = await newArticle(ADMIN, "second-article");
  await setStatus(ADMIN, B.id, "pending_approval");
  await rejects(setStatus(ADMIN, B.id, "rejected"), /rejection_reason/);
  const r = await setStatus(ADMIN, B.id, "rejected", `, rejection_reason = 'Needs an official source'`);
  eq([r.status, r.approval_status], ["rejected", "rejected"]);
  const d = await setStatus(ADMIN, B.id, "draft");
  eq([d.status, d.approval_status, d.rejection_reason], ["draft", "rejected", "Needs an official source"]);
  eq((await setStatus(ADMIN, B.id, "pending_approval")).status, "pending_approval");
  eq((await q("anon", `select id from public.news_articles`)).length, 0, "rejected/pending not public");
});

console.log("Publishing");
await test("publish now: approved → published becomes public with sources", async () => {
  await q(ADMIN, `insert into public.article_sources (article_id, source_name, source_url) values ('${A.id}', 'Official site', 'https://www.minecraft.net')`);
  eq((await q("anon", `select id from public.article_sources`)).length, 0, "sources hidden before publish");
  const r = await setStatus(ADMIN, A.id, "published");
  eq([r.status, r.published_at !== null], ["published", true]);
  const pub = await q("anon", `select slug, author_name, category_name from public.published_articles`);
  eq(pub, [{ slug: "first-article", author_name: "admin", category_name: "Minecraft" }]);
  eq((await q("anon", `select source_name from public.article_sources`)).length, 1, "sources visible after publish");
});
await test("re-publishing a published article does not change its publish time", async () => {
  const before = (await one("postgres", `select published_at from public.news_articles where id = '${A.id}'`)).published_at;
  await q(ADMIN, `update public.news_articles set status = 'published' where id = '${A.id}'`);
  const after = (await one("postgres", `select published_at from public.news_articles where id = '${A.id}'`)).published_at;
  eq(after.getTime(), before.getTime(), "published_at");
});
await test("content edit keeps the previous version in revisions", async () => {
  await q(ADMIN, `update public.news_articles set content = '<p>Updated body</p>' where id = '${A.id}'`);
  const rev = await one(ADMIN, `select previous_content, revision_note from public.article_revisions where article_id = '${A.id}' and previous_content is not null order by created_at desc limit 1`);
  eq(rev, { previous_content: "<p>Body</p>", revision_note: "Edited content" });
});

console.log("Scheduling");
let C;
await test("only approved articles can be scheduled, and only in the future", async () => {
  C = await newArticle(ADMIN, "scheduled-article");
  await rejects(setStatus(ADMIN, C.id, "scheduled", `, scheduled_at = now() + interval '1 hour'`), /Invalid status change/);
  await setStatus(ADMIN, C.id, "pending_approval");
  await setStatus(ADMIN, C.id, "approved");
  await rejects(setStatus(ADMIN, C.id, "scheduled", `, scheduled_at = now() - interval '1 hour'`), /future/);
  eq((await setStatus(ADMIN, C.id, "scheduled", `, scheduled_at = now() + interval '1 hour'`)).status, "scheduled");
});
await test("future scheduled articles are not public", async () => {
  eq((await q("anon", `select slug from public.published_articles`)).map((r) => r.slug), ["first-article"]);
});
await test("API users cannot call the raw publish job", async () => {
  await rejects(q("anon", `select public.publish_due_articles('cron')`), /permission denied/);
  await rejects(q(USER, `select public.publish_due_articles('cron')`), /permission denied/);
  await rejects(q(USER, `select public.admin_run_publish_job()`), /Not authorized/);
});
await test("job ignores articles that are not due yet", async () => {
  eq((await one("postgres", `select public.publish_due_articles('cron') r`)).r.published, 0);
});
await test("due article is published exactly once by the job", async () => {
  // simulate time passing (bypass triggers for this test-only shortcut)
  await db.exec(`set session_replication_role = replica; update public.news_articles set scheduled_at = now() - interval '1 minute' where id = '${C.id}'; set session_replication_role = origin;`);
  const first = (await one("postgres", `select public.publish_due_articles('cron') r`)).r;
  const second = (await one("postgres", `select public.publish_due_articles('cron') r`)).r;
  eq([first.published, second.published], [1, 0]);
  eq((await one("postgres", `select count(*)::int n from public.publish_job_log where article_id = '${C.id}' and success`)).n, 1);
  eq((await q("anon", `select slug from public.published_articles order by slug`)).map((r) => r.slug), ["first-article", "scheduled-article"]);
});
await test("a failed publish is logged, stays scheduled and succeeds on retry", async () => {
  const D = await newArticle(ADMIN, "flaky-article");
  await setStatus(ADMIN, D.id, "pending_approval");
  await setStatus(ADMIN, D.id, "approved");
  await setStatus(ADMIN, D.id, "scheduled", `, scheduled_at = now() + interval '1 hour'`);
  await db.exec(`set session_replication_role = replica; update public.news_articles set scheduled_at = now() - interval '1 minute' where id = '${D.id}'; set session_replication_role = origin;`);
  await db.exec(`
    create function public.fail_once() returns trigger language plpgsql as $$ begin raise exception 'Simulated outage'; end $$;
    create trigger fail_once before update on public.news_articles for each row when (old.slug = 'flaky-article') execute function public.fail_once();`);
  const r1 = (await one("postgres", `select public.publish_due_articles('cron') r`)).r;
  eq([r1.published, r1.failed], [0, 1]);
  eq((await one("postgres", `select status from public.news_articles where id = '${D.id}'`)).status, "scheduled");
  eq((await one("postgres", `select error from public.publish_job_log where article_id = '${D.id}' and not success`)).error, "Simulated outage");
  await db.exec(`drop trigger fail_once on public.news_articles; drop function public.fail_once();`);
  const r2 = (await one(ADMIN, `select public.admin_run_publish_job() r`)).r; // admin "Retry now"
  eq([r2.published, r2.failed], [1, 0]);
});

console.log("Deletion and history");
await test("hard delete is not allowed through the API", async () => {
  await rejects(q(ADMIN, `delete from public.news_articles where id = '${A.id}'`), /permission denied/);
});
await test("soft delete hides a published article; restore returns it to draft", async () => {
  await q(ADMIN, `update public.news_articles set deleted_at = now() where id = '${A.id}'`);
  eq((await q("anon", `select slug from public.published_articles where slug = 'first-article'`)).length, 0);
  await rejects(q(ADMIN, `update public.news_articles set title = 'Edit while deleted' where id = '${A.id}'`), /Restore/);
  const r = await one(ADMIN, `update public.news_articles set deleted_at = null where id = '${A.id}' returning status, approval_status, published_at`);
  eq(r, { status: "draft", approval_status: "not_submitted", published_at: null });
});
await test("slugs are unique among live articles but reusable after deletion", async () => {
  await rejects(newArticle(ADMIN, "second-article"), /duplicate key/);
  await q(ADMIN, `update public.news_articles set deleted_at = now() where id = '${B.id}'`);
  await newArticle(ADMIN, "second-article");
});
await test("revisions are admin-only and cannot be forged", async () => {
  eq((await q(USER, `select id from public.article_revisions`)).length, 0);
  await rejects(q(ADMIN, `insert into public.article_revisions (article_id, revision_note) values ('${A.id}', 'fake')`), /permission denied/);
  const n = (await one(ADMIN, `select count(*)::int n from public.article_revisions where article_id = '${A.id}'`)).n;
  if (n < 6) throw new Error(`expected a full history, got ${n} rows`);
});
await test("publish log is admin-only", async () => {
  eq((await q(USER, `select id from public.publish_job_log`)).length, 0);
  if ((await q(ADMIN, `select id from public.publish_job_log`)).length < 3) throw new Error("admin should see the log");
});

console.log("Categories and storage");
await test("only admins manage categories; inactive ones are hidden from the public", async () => {
  await rejects(q(USER, `insert into public.game_categories (name, slug) values ('Hack', 'hack')`), /row-level security/);
  await q(ADMIN, `insert into public.game_categories (name, slug, is_active) values ('Industry', 'industry', false)`);
  eq((await q("anon", `select slug from public.game_categories where slug = 'industry'`)).length, 0);
  eq((await q(ADMIN, `select slug from public.game_categories where slug = 'industry'`)).length, 1);
});
await test("only admins can upload featured images", async () => {
  await rejects(q(USER, `insert into storage.objects (bucket_id, name) values ('article-images', 'x.png')`), /row-level security/);
  await rejects(q("anon", `insert into storage.objects (bucket_id, name) values ('article-images', 'x.png')`), /row-level security/);
  await q(ADMIN, `insert into storage.objects (bucket_id, name) values ('article-images', 'articles/ok.png')`);
  const b = await one("postgres", `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'article-images'`);
  eq(b, { public: true, file_size_limit: 5242880, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] });
});

console.log("News automation (Phase 3)");
const BOT = { id: "00000000-0000-4000-8000-00000000000c" };
await db.query(`insert into auth.users (id, email) values ($1,'robot@example.com')`, [BOT.id]);
await q("postgres", `update public.profiles set role = 'automation', display_name = 'LevelVexa Desk' where id = '${BOT.id}'`);
const addStory = (who, key) =>
  one(who, `select public.automation_add_candidate('Story ${key}', 'Summary', '${cat}', 'https://minecraft.net/${key}', 'minecraft.net/${key}', 'Minecraft', '2026-12-19', null) r`);
const claim = () => one(BOT, `select * from public.automation_claim_candidate()`);
const robotArticle = (slug, extra = {}) =>
  JSON.stringify({ title: `Robot story ${slug}`, slug, excerpt: "Excerpt", content: "<p>Body</p>", article_type: "news", featured_image: "https://x.supabase.co/a.webp", tags: ["Minecraft", "Update"], ...extra });
const SOURCES = JSON.stringify([{ name: "Minecraft", url: "https://www.minecraft.net/en-us/article/x" }]);
const createFrom = (id, art, sources = SOURCES, imageError = null) =>
  one(BOT, `select public.automation_create_article($1, $2::jsonb, $3::jsonb, '{}'::jsonb, '{}'::jsonb, $4) id`, [id, art, sources, imageError]);

await test("automation is off by default; visitors and users see none of its tables", async () => {
  eq((await one(ADMIN, `select enabled from public.automation_settings`)).enabled, false);
  for (const t of ["automation_settings", "trusted_sources", "news_candidates", "automation_runs", "admin_notifications"]) {
    await rejects(q("anon", `select * from public.${t}`), /permission denied/);
    eq((await q(USER, `select * from public.${t}`)).length, 0, t);
  }
});
await test("only the robot can call the automation functions", async () => {
  for (const who of [USER, ADMIN]) {
    await rejects(q(who, `select public.automation_start_run('research','manual')`), /Not authorized/);
    await rejects(addStory(who, "nope"), /Not authorized/);
    await rejects(q(who, `select * from public.automation_claim_candidate()`), /Not authorized/);
  }
  await rejects(addStory("anon", "nope"), /permission denied/);
});
await test("the robot is not an admin: no direct writes, approvals or role changes", async () => {
  eq((await one(BOT, `select public.is_admin() a`)).a, false);
  await rejects(newArticle(BOT, "robot-direct"), /row-level security/);
  eq((await q(BOT, `update public.news_articles set title = 'Changed by robot' returning id`)).length, 0);
  eq((await q(BOT, `update public.automation_settings set enabled = true returning id`)).length, 0);
  await rejects(q(BOT, `insert into public.trusted_sources (name, domain, kind) values ('Evil', 'evil.com', 'official')`), /row-level security/);
  await rejects(q(BOT, `update public.profiles set role = 'admin' where id = '${BOT.id}'`), /permission denied/);
});
await test("scheduled runs do nothing while off, and research succeeds once per day; one run at a time", async () => {
  eq((await one(BOT, `select public.automation_start_run('research','cron') r`)).r, null);
  const id = (await one(BOT, `select public.automation_start_run('research','manual') r`)).r;
  if (!id) throw new Error("manual run should start");
  eq((await one(BOT, `select public.automation_start_run('research','manual') r`)).r, null, "second run");
  await q(BOT, `select public.automation_finish_run('${id}', true, 'ok', null, 10, 5, 1)`);
  await q(ADMIN, `update public.automation_settings set enabled = true, daily_limit = 1`);
  eq((await one(BOT, `select public.automation_start_run('research','cron') r`)).r, null, "already researched today");
});
let N;
await test("the same source page is never queued twice", async () => {
  eq([(await addStory(BOT, "a")).r, (await addStory(BOT, "a")).r, (await addStory(BOT, "b")).r], [true, false, true]);
});
await test("a story becomes a PENDING article even if the robot asks for 'published'", async () => {
  const c = await claim();
  eq([c.headline, c.status, c.attempts], ["Story a", "processing", 1]);
  await rejects(createFrom(c.id, robotArticle("robot-a"), "[]"), /At least one source/);
  await rejects(createFrom(c.id, robotArticle("robot-a"), `[{"name":"Bad","url":"ftp://x"}]`), /source_url/);
  eq((await one("postgres", `select count(*)::int n from public.news_articles where slug = 'robot-a'`)).n, 0, "rolled back");
  N = (await createFrom(c.id, robotArticle("robot-a", { status: "published", approval_status: "approved" }))).id;
  const a = await one(ADMIN, `select status, approval_status, author_id, published_at from public.news_articles where id = '${N}'`);
  eq(a, { status: "pending_approval", approval_status: "pending", author_id: BOT.id, published_at: null });
  eq((await q("anon", `select id from public.news_articles where id = '${N}'`)).length, 0, "not public");
  await rejects(createFrom(c.id, robotArticle("robot-a2")), /not being processed/);
});
await test("the daily limit stops further stories; a failing story gets 3 attempts", async () => {
  eq(await claim(), undefined);
  eq((await one(BOT, `select public.automation_start_run('process','manual') r`)).r, null);
  await q(ADMIN, `update public.automation_settings set daily_limit = 5`);
  let c = await claim();
  eq(c.headline, "Story b");
  for (let i = 1; i <= 3; i++) {
    eq(c.attempts, i);
    await q(BOT, `select public.automation_close_candidate('${c.id}', 'queued', 'temporary error', null, null)`);
    if (i < 3) c = await claim();
  }
  eq((await one(ADMIN, `select status from public.news_candidates where id = '${c.id}'`)).status, "failed");
  eq(await claim(), undefined);
});
await test("stories older than 48 hours expire instead of being written", async () => {
  await addStory(BOT, "old");
  await q("postgres", `update public.news_candidates set queued_at = now() - interval '3 days' where source_key = 'minecraft.net/old'`);
  eq(await claim(), undefined);
  eq((await one(ADMIN, `select status from public.news_candidates where source_key = 'minecraft.net/old'`)).status, "expired");
});
await test("admins are notified about pending articles; approving clears the notification", async () => {
  const unread = `select kind, body from public.admin_notifications where article_id = '${N}' and read_at is null`;
  const n = await q(ADMIN, unread);
  eq([n.length, n[0].kind, /automation/.test(n[0].body)], [1, "approval_needed", true]);
  await rejects(q(ADMIN, `insert into public.admin_notifications (kind, title) values ('approval_needed','fake')`), /permission denied/);
  eq((await setStatus(ADMIN, N, "approved")).approved_by, ADMIN.id);
  eq((await q(ADMIN, unread)).length, 0);
});
await test("a stuck run is closed, reported, and does not block the next one", async () => {
  const id = (await one(BOT, `select public.automation_start_run('research','manual') r`)).r;
  await q("postgres", `update public.automation_runs set started_at = now() - interval '1 hour' where id = '${id}'`);
  if (!(await one(BOT, `select public.automation_start_run('research','manual') r`)).r) throw new Error("should start again");
  eq((await q(ADMIN, `select id from public.admin_notifications where kind = 'automation_failed'`)).length, 1);
});
await test("an article without a picture is kept as an incomplete draft; adding one clears the alert", async () => {
  await addStory(BOT, "nopic");
  const c = await claim();
  await rejects(createFrom(c.id, robotArticle("robot-nopic", { featured_image: null })), /featured image is required/);
  const id = (await createFrom(c.id, robotArticle("robot-nopic", { featured_image: null }), SOURCES, "Provider is down")).id;
  const alert = `select id from public.admin_notifications where article_id = '${id}' and kind = 'image_failed' and read_at is null`;
  const a = await one(ADMIN, `select status, tags from public.news_articles where id = '${id}'`);
  eq([a.status, a.tags, (await q(ADMIN, alert)).length], ["draft", ["Minecraft", "Update"], 1]);
  await q(ADMIN, `update public.news_articles set featured_image = 'https://x.supabase.co/b.webp' where id = '${id}'`);
  eq([(await q(ADMIN, alert)).length, (await one(ADMIN, `select image_error from public.news_candidates where id = '${c.id}'`)).image_error], [0, null]);
});
await test("duplicates and unconfirmed stories are recorded and reported, not written", async () => {
  await q(BOT, `select public.automation_add_candidate('Copy of a story', '', '${cat}', 'https://minecraft.net/copy', 'minecraft.net/copy', 'Minecraft', null, 'Story a')`);
  const d = await one(ADMIN, `select status, duplicate_of, reason from public.news_candidates where source_key = 'minecraft.net/copy'`);
  eq(d, { status: "duplicate", duplicate_of: "Story a", reason: 'Same story as "Story a"' });
  await addStory(BOT, "unsure");
  const c = await claim();
  await q(BOT, `select public.automation_save_progress('${c.id}', '{"step":1}')`);
  await q(BOT, `select public.automation_close_candidate('${c.id}', 'needs_review', 'Only one press source', '{}', null)`);
  const kinds = (await q(ADMIN, `select distinct kind from public.admin_notifications where kind in ('duplicate_detected','verification_failed') order by kind`)).map((r) => r.kind);
  eq(kinds, ["duplicate_detected", "verification_failed"]);
  eq(await claim(), undefined, "needs_review is not picked up by itself");
});
await test("only admins can retry or dismiss a story; a retry checks the sources again", async () => {
  const s = await one(ADMIN, `select id from public.news_candidates where source_key = 'minecraft.net/unsure'`);
  for (const who of [USER, BOT]) await rejects(q(who, `select public.admin_requeue_candidate('${s.id}')`), /Not authorized/);
  eq((await one(ADMIN, `select public.admin_requeue_candidate('${s.id}') r`)).r, true);
  eq((await one(ADMIN, `select status, attempts, progress from public.news_candidates where id = '${s.id}'`)), { status: "queued", attempts: 0, progress: null });
  eq((await one(ADMIN, `select public.admin_dismiss_candidate('${s.id}') r`)).r, true);
  eq((await one(ADMIN, `select public.admin_dismiss_candidate('${s.id}') r`)).r, false, "already dismissed");
});
await test("every step is logged; only admins read the log", async () => {
  await rejects(q(USER, `select public.automation_step_start(null, 'writing', null, null, 0)`), /Not authorized/);
  const id = (await one(BOT, `select public.automation_step_start(null, 'writing', null, null, 2) r`)).r;
  await q(BOT, `select public.automation_step_finish('${id}', false, null, 'Broken', '${N}')`);
  const l = await one(ADMIN, `select agent, status, error, retry_count, article_id, finished_at is not null done from public.automation_steps where id = '${id}'`);
  eq(l, { agent: "writing", status: "failed", error: "Broken", retry_count: 2, article_id: N, done: true });
  eq([(await q(USER, `select id from public.automation_steps`)).length, (await q(BOT, `select id from public.automation_steps`)).length], [0, 0]);
  await rejects(q("anon", `select id from public.automation_steps`), /permission denied/);
});
await test("one daily report explains a shortfall", async () => {
  await q("postgres", `update public.automation_runs set status = 'ok' where status = 'running'`);
  for (let i = 0; i < 2; i++) {
    const id = (await one(BOT, `select public.automation_start_run('research','manual') r`)).r;
    await q(BOT, `select public.automation_finish_run('${id}', true, 'Found 0', null, 0, 0, 0)`);
  }
  const r = await q(ADMIN, `select title, body from public.admin_notifications where kind = 'daily_report'`);
  eq([r.length, /^Today's news: \d+ of \d+ articles written$/.test(r[0].title), /Duplicates: \d/.test(r[0].body)], [1, true, true]);
});
await test("too many runs in an hour are refused", async () => {
  await rejects(
    (async () => {
      for (let i = 0; i < 8; i++) {
        const id = (await one(BOT, `select public.automation_start_run('research','manual') r`)).r;
        await q(BOT, `select public.automation_finish_run('${id}', true, 'x', null, 0, 0, 0)`);
      }
    })(),
    /Too many runs/,
  );
});
await test("the robot uploads images only to its own folder", async () => {
  await q(BOT, `insert into storage.objects (bucket_id, name) values ('article-images', 'automation/x.webp')`);
  await rejects(q(BOT, `insert into storage.objects (bucket_id, name) values ('article-images', 'articles/x.webp')`), /row-level security/);
});

await test("every topic has active official sources", async () => {
  const domains = (await q(ADMIN, `select domain from public.trusted_sources where kind = 'official' and is_active`)).map((r) => r.domain);
  for (const d of ["playstation.com", "xbox.com", "nintendo.com", "nvidia.com", "esportsworldcup.com", "rockstargames.com"]) if (!domains.includes(d)) throw new Error(`missing ${d}`);
});
await test("image information is saved, not public, and cleared when the picture is replaced", async () => {
  await addStory(BOT, "pic");
  const c = await claim();
  const info = { provider: "openai", model: "m", prompt: "secret prompt" };
  const id = (await createFrom(c.id, robotArticle("robot-pic", { image_alt: "A neon city", image_info: info }))).id;
  const read = () => one(ADMIN, `select image_alt, image_info from public.news_articles where id = '${id}'`);
  eq((await read()).image_alt, "A neon city");
  eq((await read()).image_info.prompt, "secret prompt");
  await q(ADMIN, `update public.news_articles set title = 'Only the title changes' where id = '${id}'`);
  eq((await read()).image_alt, "A neon city", "kept");
  await setStatus(ADMIN, id, "approved");
  await setStatus(ADMIN, id, "published");
  const pub = await one("anon", `select * from public.published_articles where id = '${id}'`);
  eq([pub.image_alt, "image_info" in pub], ["A neon city", false]);
  await setStatus(ADMIN, id, "draft");
  await q(ADMIN, `update public.news_articles set featured_image = 'https://x.supabase.co/other.webp' where id = '${id}'`);
  eq(await read(), { image_alt: null, image_info: null });
});

console.log(`\n${passed} passed, ${failures.length} failed\n`);
process.exit(failures.length ? 1 : 0);
