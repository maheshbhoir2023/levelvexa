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

// ---------------------------------------------------------------------------
console.log("AI Automation Center (Phase 5)");
// ---------------------------------------------------------------------------
// A clean day: the tests above used up runs, stories and the daily report
const cleanDay = () => db.exec(`
  update public.automation_runs set started_at = started_at - interval '3 days';
  update public.automation_steps set started_at = started_at - interval '40 days';
  delete from public.admin_notifications;
  update public.news_candidates set status = 'rejected' where status in ('queued', 'processing');
  update public.news_candidates set queued_at = queued_at - interval '3 days', drafted_at = drafted_at - interval '3 days';
  update public.automation_agents set enabled = true;
  update public.automation_settings set enabled = true, daily_limit = 5, daily_budget = 10, monthly_budget = 200, budget_warn_percent = 80,
    research_time = '00:00', writing_time = '00:01';`);
const startRun = async (task, trigger) => (await one(BOT, `select public.automation_start_run('${task}','${trigger}') r`)).r;
const finishRun = (id, ok) => q(BOT, `select public.automation_finish_run('${id}', ${ok}, 'done', ${ok ? "null" : "'broken'"}, 0, 0, 0)`);
const spend = async (cost, { agent = "writing", run = null, story = null } = {}) => {
  const id = (await one(BOT, `select public.automation_step_start($1, $2, $3, null, 0) r`, [run, agent, story])).r;
  await q(BOT, `select public.automation_step_finish($1, true, 'ok', null, null, $2)`, [id, { model: "claude-opus-5-5", input: 1000, output: 200, searches: 2, images: 1, cost }]);
  return id;
};
const kinds = async () => (await q(ADMIN, `select kind from public.admin_notifications order by kind`)).map((r) => r.kind);
const blocked = async (task, who = ADMIN) => (await one(who, `select public.automation_block_reason('${task}') r`)).r;

await test("the eight agents and the budget can be changed only by an admin", async () => {
  eq((await q(ADMIN, `select name from public.automation_agents`)).length, 8);
  for (const who of [USER, BOT]) {
    eq((await q(who, `update public.automation_agents set enabled = false returning name`)).length, 0);
    eq((await q(who, `update public.automation_settings set daily_budget = 500 returning id`)).length, 0);
  }
  for (const t of ["automation_agents", "generated_images"]) {
    await rejects(q("anon", `select * from public.${t}`), /permission denied/);
    eq((await q(USER, `select * from public.${t}`)).length, 0, t);
  }
  await rejects(q(ADMIN, `update public.automation_agents set last_seen_at = now()`), /permission denied/);
  await rejects(q(ADMIN, `update public.automation_settings set writing_time = '07:00', research_time = '08:00'`), /check constraint/);
  await rejects(q(ADMIN, `update public.automation_settings set publish_slots = '{}'`), /check constraint/);
  await rejects(q(ADMIN, `update public.automation_settings set daily_budget = 0`), /check constraint/);
});
await test("internal functions cannot be called from outside", async () => {
  for (const f of ["automation_monitor()", "automation_check_budget()", "automation_free_stuck()", "automation_spent(now())", "automation_blocked('research')", "automation_mail_waiting()", "notify_once('daily_report','x','y',now())"]) {
    for (const who of ["anon", USER, ADMIN, BOT]) await rejects(q(who, `select public.${f}`), /permission denied/);
  }
  for (const f of ["admin_automation_usage(30)", "automation_block_reason('research')", "admin_use_image(gen_random_uuid())", "automation_take_mail()", "automation_record_image(null, null, '{}', null)"]) {
    await rejects(q("anon", `select public.${f}`), /permission denied/);
    await rejects(q(USER, `select public.${f}`), /Not authorized/);
  }
  for (const f of ["admin_automation_usage(30)", "admin_use_image(gen_random_uuid())"]) await rejects(q(BOT, `select public.${f}`), /Not authorized/);
});
await test("scheduled research waits for its time, and tries at most 3 times, 30 minutes apart", async () => {
  await cleanDay();
  await db.exec(`update public.automation_settings set research_time = '23:58', writing_time = '23:59'`);
  eq(await startRun("research", "cron"), null, "too early");
  await db.exec(`update public.automation_settings set research_time = '00:00', writing_time = '00:01'`);
  for (let i = 0; i < 3; i++) {
    const id = await startRun("research", "cron");
    if (!id) throw new Error(`try ${i + 1} should start`);
    await finishRun(id, false);
    eq(await startRun("research", "cron"), null, "not immediately again");
    await db.exec(`update public.automation_runs set started_at = greatest(started_at - interval '31 minutes', public.today_ist()) where id = '${id}'`);
    // shortly after midnight IST the clock cannot be turned back 31 minutes: skip the rest then
    if ((await one("postgres", `select now() - public.today_ist() < interval '100 minutes' early`)).early) return;
  }
  eq(await startRun("research", "cron"), null, "no fourth try");
});
await test("a disabled agent stops only its own work", async () => {
  await cleanDay();
  await addStory(BOT, "p5-agent");
  const set = (name, on) => q(ADMIN, `update public.automation_agents set enabled = ${on} where name = '${name}'`);
  await set("research", false);
  eq([/research/.test(await blocked("research")), await blocked("process"), await startRun("research", "manual")], [true, null, null]);
  await set("research", true);
  for (const a of ["verification", "writing", "duplicate"]) {
    await set(a, false);
    eq([await blocked("research"), new RegExp(a).test(await blocked("process")), await startRun("process", "manual")], [null, true, null], a);
    await set(a, true);
  }
  for (const a of ["seo", "image", "scheduling", "monitoring"]) await set(a, false);
  eq(await blocked("process"), null);
  if (!(await startRun("process", "cron"))) throw new Error("should start");
});
await test("costs are added up per job; the budget warns once, then stops new work", async () => {
  await cleanDay();
  await addStory(BOT, "p5-cost");
  const c = await claim();
  const run = await startRun("process", "manual").then((r) => r ?? startRun("research", "manual"));
  await spend(4.25, { run, story: c.id });
  await finishRun(run, true);
  eq(Number((await one(ADMIN, `select cost_usd from public.automation_runs where id = '${run}'`)).cost_usd), 4.25);
  eq((await kinds()).filter((k) => k.startsWith("budget")), []);
  await spend(4, { story: c.id });
  await spend(0.5);
  eq((await kinds()).filter((k) => k.startsWith("budget")), ["budget_warning"], "one warning");
  eq(await blocked("research"), null);
  await spend(2);
  eq((await kinds()).filter((k) => k.startsWith("budget")), ["budget_reached", "budget_warning"]);
  for (const t of ["research", "process", "image"]) eq(/daily API budget/.test(await blocked(t)), true, t);
  eq([await startRun("research", "manual"), await startRun("research", "cron")], [null, null]);
  await q(ADMIN, `update public.automation_settings set daily_budget = 500, monthly_budget = 5`);
  eq(/monthly API budget/.test(await blocked("image")), true);
  await q(ADMIN, `update public.automation_settings set monthly_budget = 200`);
  eq(await blocked("research"), null, "a higher budget starts work again");
  const u = (await one(ADMIN, `select public.admin_automation_usage(7) u`)).u;
  eq([Number(u.today), u.days.length, Number(u.days[6].cost), u.stories[0].headline, Number(u.stories[0].cost)], [10.75, 7, 10.75, "Story p5-cost", 8.25]);
  const w = u.agents.find((a) => a.agent === "writing");
  eq([w.jobs, w.input, w.output, w.searches, w.images], [4, 4000, 800, 8, 4]);
});
await test("the monitoring agent reports missing research and many failures; switched off it is silent, the budget still holds", async () => {
  await cleanDay();
  const monitor = () => q("postgres", `select public.automation_monitor()`);
  for (let i = 0; i < 5; i++) {
    const id = (await one(BOT, `select public.automation_step_start(null, 'writing', null, null, 0) r`)).r;
    await q(BOT, `select public.automation_step_finish('${id}', false, null, 'API error 529', null)`);
  }
  await q(ADMIN, `update public.automation_agents set enabled = false where name = 'monitoring'`);
  await monitor();
  eq(await kinds(), []);
  await q(ADMIN, `update public.automation_agents set enabled = true where name = 'monitoring'`);
  await monitor();
  await monitor();
  const titles = (await q(ADMIN, `select title from public.admin_notifications order by title`)).map((r) => r.title);
  const late = (await one("postgres", `select (now() at time zone 'Asia/Kolkata')::time > time '02:00' x`)).x;
  eq(titles, [...(late ? ["Daily research has not worked today"] : []), "Many agent jobs are failing"]);
  eq((await one(ADMIN, `select last_seen_at is not null x from public.automation_agents where name = 'monitoring'`)).x, true);
});
await test("important notifications are handed out for email only once, and only to the robot", async () => {
  await rejects(q(ADMIN, `select * from public.automation_take_mail()`), /Not authorized/);
  const n = (await q(BOT, `select * from public.automation_take_mail()`)).length;
  if (n < 1) throw new Error("no mail");
  eq((await q(BOT, `select * from public.automation_take_mail()`)).length, 0);
});
const recordImage = async (who, candidate, article, url, error = null) =>
  (await one(who, `select public.automation_record_image($1, $2, $3, $4) id`, [candidate, article, error ? null : { url, path: url.split("/").pop(), alt: "A bright arena", info: { provider: "openai", model: "m" }, license_note: "AI picture" }, error])).id;
const img = (id) => one(ADMIN, `select status, article_id from public.generated_images where id = '${id}'`);
await test("pictures: linked to the article, approved with it, protected while in use", async () => {
  await cleanDay();
  await addStory(BOT, "p5-pic");
  const c = await claim();
  const url = "https://x.supabase.co/p5-1.webp";
  const first = await recordImage(BOT, c.id, null, url);
  await rejects(q(BOT, `update public.generated_images set status = 'approved'`), /permission denied/);
  eq((await q(BOT, `delete from public.generated_images returning id`)).length, 0);
  const seo = { keywords: [{ phrase: "arena", reason: "topic" }] };
  const art = (await createFrom(c.id, robotArticle("p5-pic", { featured_image: url, image_alt: "Old", seo }))).id;
  eq((await one(ADMIN, `select seo from public.news_candidates where id = '${c.id}'`)).seo, seo);
  eq(await img(first), { status: "ready", article_id: art });
  await setStatus(ADMIN, art, "approved");
  eq((await img(first)).status, "approved");
  await rejects(q(ADMIN, `delete from public.generated_images where id = '${first}'`), /used by an article/);
  // a new version does not touch the article until an admin approves it
  const second = await recordImage(ADMIN, null, art, "https://x.supabase.co/p5-2.webp");
  const shown = () => one(ADMIN, `select featured_image, image_alt, status from public.news_articles where id = '${art}'`);
  eq((await shown()).featured_image, url);
  await q(ADMIN, `select public.admin_use_image('${second}')`);
  eq(await shown(), { featured_image: "https://x.supabase.co/p5-2.webp", image_alt: "A bright arena", status: "approved" });
  await q(ADMIN, `delete from public.generated_images where id = '${first}'`);
  const bad = await recordImage(BOT, null, art, null, "Provider is down");
  eq((await img(bad)).status, "failed");
  await rejects(q(ADMIN, `select public.admin_use_image('${bad}')`), /not available/);
});
await test("a new picture sends an incomplete robot draft to approval, never further", async () => {
  await addStory(BOT, "p5-nopic");
  const c = await claim();
  const art = (await createFrom(c.id, robotArticle("p5-nopic", { featured_image: null }), SOURCES, "Provider is down")).id;
  const id = await recordImage(ADMIN, null, art, "https://x.supabase.co/p5-3.webp");
  await q(ADMIN, `select public.admin_use_image('${id}')`);
  eq(await one(ADMIN, `select status, approval_status from public.news_articles where id = '${art}'`), { status: "pending_approval", approval_status: "pending" });
});
await test("only 20 pictures per hour can be started by hand", async () => {
  await rejects((async () => { for (let i = 0; i < 21; i++) await one(ADMIN, `select public.automation_step_start(null, 'image', null, null, 0) r`); })(), /Too many pictures/);
});
await test("only approved articles can be scheduled, by anyone", async () => {
  const id = (await one(ADMIN, `select id from public.news_articles where slug = 'p5-nopic'`)).id;
  await rejects(q(ADMIN, `update public.news_articles set status = 'scheduled', scheduled_at = now() + interval '1 day' where id = '${id}'`));
  await setStatus(ADMIN, id, "approved");
  eq((await q(BOT, `update public.news_articles set status = 'scheduled', scheduled_at = now() + interval '1 day' where id = '${id}' returning id`)).length, 0);
  eq((await q(ADMIN, `update public.news_articles set status = 'scheduled', scheduled_at = now() + interval '1 day' where id = '${id}' returning status`))[0].status, "scheduled");
});
await test("failed publishing: reported once, waits longer each time, stops after 5, manual retry works, no double publishing", async () => {
  const id = (await one(ADMIN, `select id from public.news_articles where slug = 'p5-nopic'`)).id;
  await db.exec(`alter table public.news_articles disable trigger all;
    update public.news_articles set scheduled_at = now() - interval '3 hours', updated_at = now() - interval '3 hours' where id = '${id}';
    alter table public.news_articles enable trigger all;
    create function public.break_publish() returns trigger language plpgsql as $$ begin if new.status = 'published' then raise exception 'Disk is full'; end if; return new; end $$;
    create trigger zz_break before update on public.news_articles for each row execute function public.break_publish();`);
  const cron = async () => (await one("postgres", `select public.publish_due_articles('cron') r`)).r;
  const later = (min) => db.exec(`update public.publish_job_log set ran_at = ran_at - interval '${min} minutes' where article_id = '${id}'`);
  await q(ADMIN, `update public.automation_agents set enabled = false where name = 'scheduling'`);
  eq((await cron()).paused, true);
  await q(ADMIN, `update public.automation_agents set enabled = true where name = 'scheduling'`);
  eq((await cron()).failed, 1);
  eq((await cron()).failed, 0, "waits");
  for (const min of [3, 5, 9, 17]) {
    await later(min);
    eq((await cron()).failed, 1, `after ${min} minutes`);
  }
  await later(60);
  eq((await cron()).failed, 0, "stopped after 5");
  eq((await kinds()).filter((k) => k === "publish_failed").length, 1);
  await db.exec(`drop trigger zz_break on public.news_articles; drop function public.break_publish()`);
  eq((await one("postgres", `select public.publish_due_articles('manual') r`)).r.published, 1);
  eq([(await cron()).published, (await one(ADMIN, `select status from public.news_articles where id = '${id}'`)).status], [0, "published"]);
  eq((await q(ADMIN, `select id from public.admin_notifications where kind = 'publish_failed' and read_at is null`)).length, 0);
  const steps = await q(ADMIN, `select status from public.automation_steps where agent = 'scheduling' and article_id = '${id}'`);
  eq([steps.length, steps.filter((x) => x.status === "ok").length], [6, 1]);
});
await test("the confidence score is stored with the story", async () => {
  await addStory(BOT, "p5-conf");
  const c = await claim();
  await q(BOT, `select public.automation_close_candidate('${c.id}', 'needs_review', 'Unclear', '{"ok":false,"confidence":35}', null)`);
  eq((await one(ADMIN, `select confidence from public.news_candidates where id = '${c.id}'`)).confidence, 35);
});

// ---------------------------------------------------------------------------
console.log("Affiliate store (Phase 4)");
// ---------------------------------------------------------------------------
const storeId = async (code) => (await one(ADMIN, `select id from public.affiliate_stores where provider_code = '${code}'`)).id;
const AMZ = await storeId("amazon_in");
const FK = await storeId("flipkart");
const MYN = await storeId("myntra");
const pcat = async (slug) => (await one("anon", `select id from public.product_categories where slug = '${slug}'`)).id;
const HEAD = await pcat("headphones");
async function product(who, slug, extra = {}) {
  const row = { product_name: "Test " + slug, slug, category_id: HEAD, store_id: MYN, affiliate_url: "https://www.myntra.com/p/1?aff=x", is_active: true, ...extra };
  const k = Object.keys(row);
  return (await one(who, `insert into public.affiliate_products (${k}) values (${k.map((_, i) => "$" + (i + 1))}) returning id`, Object.values(row))).id;
}
const seen = (slug) => one("anon", `select * from public.store_products where slug = '${slug}'`);
const approve = (id, status = "approved") => q(ADMIN, `update public.affiliate_stores set affiliate_program_status = '${status}' where id = '${id}'`);
const click = (slug, session = null, source = null, count = true) =>
  one("anon", `select * from public.record_affiliate_click($1, $2, $3, $4)`, [slug, session, source, count]);
const clicks = async () => (await one(ADMIN, `select count(*)::int n from public.affiliate_clicks`)).n;

await test("nine categories and three stores exist; no programme is pre-approved", async () => {
  eq((await q("anon", `select slug from public.product_categories`)).length, 9);
  eq(await q(ADMIN, `select provider_code, affiliate_program_status s from public.affiliate_stores order by 1`), [
    { provider_code: "amazon_in", s: "not_applied" }, { provider_code: "flipkart", s: "not_applied" }, { provider_code: "myntra", s: "not_applied" }]);
});
await test("only admins create, edit and delete products, stores and categories", async () => {
  for (const who of [USER, BOT]) {
    await rejects(product(who, "hack-1"), /row-level security|Choose a store/);
    eq((await q(who, `select id from public.affiliate_stores`)).length, 0);
    await rejects(q(who, `insert into public.product_categories (name, slug) values ('x','xx')`), /row-level security/);
  }
  for (const t of ["affiliate_products", "affiliate_stores", "affiliate_clicks", "affiliate_conversion_reports"])
    await rejects(q("anon", `select * from public.${t}`), /permission denied/);
  const id = await product(ADMIN, "admin-made");
  await q(ADMIN, `update public.affiliate_products set product_name = 'Renamed product' where id = '${id}'`);
  eq((await one(ADMIN, `select product_name n, store_name s from public.affiliate_products where id = '${id}'`)), { n: "Renamed product", s: "Myntra" });
  eq((await q(USER, `delete from public.affiliate_products where id = '${id}' returning id`)).length, 0);
  eq((await q(ADMIN, `delete from public.affiliate_products where id = '${id}' returning id`)).length, 1);
});
await test("links can only go to registered websites of the store", async () => {
  for (const url of [
    "http://www.myntra.com/x", "https://evil.com/?u=https://myntra.com", "https://myntra.com.evil.com/x", "https://notmyntra.com/x",
    "https://myntra.com@evil.com/x", "https://evil.com\\@myntra.com", "https://myntra.com:8443/x", "javascript:alert(1)", "//myntra.com/x", "https://myntra.com/a b", "https://www.amazon.in/dp/B000",
  ]) await rejects(product(ADMIN, "bad-link", { affiliate_url: url }), /registered website/);
  await rejects(product(ADMIN, "no-link", { affiliate_url: null }), /link_chk/);
  await product(ADMIN, "draft-no-link", { affiliate_url: null, is_active: false });
});
await test("products are public only when active and the programme is approved", async () => {
  const id = await product(ADMIN, "headset-a");
  eq(await seen("headset-a"), undefined, "not approved yet");
  eq(await click("headset-a"), undefined);
  await approve(MYN);
  const v = await seen("headset-a");
  eq([v.category_slug, v.store_name, "affiliate_url" in v], ["headphones", "Myntra", false]);
  await q(ADMIN, `update public.affiliate_products set is_active = false where id = '${id}'`);
  eq([await seen("headset-a"), await click("headset-a")], [undefined, undefined], "deactivated");
  await q(ADMIN, `update public.affiliate_products set is_active = true where id = '${id}'`);
  await approve(MYN, "suspended");
  eq([await seen("headset-a"), await click("headset-a")], [undefined, undefined], "suspended");
  await approve(MYN);
  await q(ADMIN, `update public.product_categories set is_active = false where id = '${HEAD}'`);
  eq(await seen("headset-a"), undefined, "hidden category");
  await q(ADMIN, `update public.product_categories set is_active = true where id = '${HEAD}'`);
});
await test("a link that is no longer registered stops working", async () => {
  await q(ADMIN, `update public.affiliate_stores set allowed_domains = array['other.com'] where id = '${MYN}'`);
  eq([await seen("headset-a"), await click("headset-a")], [undefined, undefined]);
  await q(ADMIN, `update public.affiliate_stores set allowed_domains = array['myntra.com'] where id = '${MYN}'`);
  if (!(await seen("headset-a"))) throw new Error("should be back");
});
await test("store disclosures are public only for approved programmes", async () => {
  eq((await q("anon", `select provider_code from public.store_disclosures`)).map((r) => r.provider_code), ["myntra"]);
});
await test("a click returns the exact link and is recorded; double clicks count once", async () => {
  const url = "https://www.myntra.com/p/2?aff=LV-1&Sub=A%20b&u=https%3A%2F%2Fx.y";
  await product(ADMIN, "headset-b", { affiliate_url: url });
  const n = await clicks();
  const sid = "11111111-1111-4111-8111-111111111111";
  eq((await click("headset-b", sid, "instagram")).affiliate_url, url);
  await click("headset-b", sid, "instagram");
  eq(await clicks(), n + 1);
  eq((await click("headset-b", null, "Bad Source<script>")).affiliate_url, url);
  eq((await click("headset-b", null, null, false)).affiliate_url, url, "bot: link but no count");
  eq(await clicks(), n + 2);
  const r = await q(ADMIN, `select campaign_source c, destination_provider d, store_id = '${MYN}' s, anonymous_session_id a from public.affiliate_clicks order by id desc limit 2`);
  eq(r, [{ c: null, d: "myntra", s: true, a: null }, { c: "instagram", d: "myntra", s: true, a: sid }]);
});
await test("a flood of clicks is capped", async () => {
  const n = await clicks();
  for (let i = 0; i < 70; i++) await click("headset-a");
  const added = (await clicks()) - n;
  if (added > 60) throw new Error(`${added} clicks recorded`);
});
await test("visitors cannot write or change clicks or reports", async () => {
  for (const who of ["anon", USER, BOT, ADMIN]) {
    await rejects(q(who, `insert into public.affiliate_clicks (destination_provider) values ('x')`), /permission denied/);
    await rejects(q(who, `insert into public.affiliate_conversion_reports (store_id, report_date, import_source) values ('${MYN}', current_date, 'fake')`), /permission denied/);
  }
  eq((await q(USER, `select id from public.affiliate_clicks`)).length, 0);
});
await test("Amazon and Flipkart prices cannot be typed in, even by an admin", async () => {
  const amazon = { store_id: AMZ, affiliate_url: "https://www.amazon.in/dp/B0TEST0001?tag=lv-21", external_id: "B0TEST0001" };
  await rejects(product(ADMIN, "amz-typed", { ...amazon, current_price: 999, price_source: "manual" }), /official API/);
  await rejects(product(ADMIN, "amz-typed", { ...amazon, current_price: 999, price_source: "amazon_api" }), /cannot be edited/);
  await rejects(q(ADMIN, `update public.affiliate_stores set price_policy = 'any', price_max_age_hours = 100 where id = '${FK}' returning 1/(case when price_policy = 'api_only' and price_max_age_hours = 24 then 0 else 1 end)`), /division by zero/);
  await product(ADMIN, "amz-a", amazon);
});
await test("API prices: only the robot or an admin, correct discount, real time stamp", async () => {
  await approve(AMZ);
  const id = (await one(ADMIN, `select id from public.affiliate_products where slug = 'amz-a'`)).id;
  const apply = (who, ...a) => q(who, `select public.store_apply_price($1,$2,$3,$4,$5,$6,$7,$8)`, [id, ...a]);
  await rejects(apply(USER, "amazon_api", 1, null, "INR", null, null, null), /Not authorized/);
  await rejects(apply("anon", "amazon_api", 1, null, "INR", null, null, null), /permission denied/);
  await rejects(apply(BOT, "flipkart_api", 1, null, "INR", null, null, null), /cannot set prices/);
  await rejects(apply(BOT, "network_feed", 1, null, "INR", null, null, null), /official API/);
  eq((await q(BOT, `select external_id from public.store_products_due(6, 50)`)).map((r) => r.external_id), ["B0TEST0001"]);
  await apply(BOT, "amazon_api", 1499, 2999, "INR", "in_stock", "https://m.media-amazon.com/images/I/x.jpg", null);
  const v = await seen("amz-a");
  eq([Number(v.current_price), Number(v.original_price), v.discount_percentage, v.availability_status, v.image_source], [1499, 2999, 50, "in_stock", "api"]);
  eq((await q(BOT, `select id from public.store_products_due(6, 50)`)).length, 0, "not due again");
  await q(ADMIN, `update public.affiliate_products set product_name = 'Better name' where id = '${id}'`);
  eq(Number((await seen("amz-a")).current_price), 1499, "normal edits keep the price");
  await rejects(q(ADMIN, `update public.affiliate_products set current_price = 1 where id = '${id}'`), /cannot be edited/);
  await rejects(q(ADMIN, `update public.affiliate_products set price_updated_at = now() where id = '${id}'`), /cannot be edited/);
  await rejects(q(ADMIN, `update public.affiliate_products set discount_percentage = 90 where id = '${id}'`), /generated column|can only be updated to DEFAULT/);
});
// moves a time stamp into the past, which only the database owner can do
const age = (slug, hours) => db.exec(`alter table public.affiliate_products disable trigger all;
  update public.affiliate_products set price_updated_at = now() - interval '${hours} hours', image_updated_at = now() - interval '${hours} hours' where slug = '${slug}';
  alter table public.affiliate_products enable trigger all;`);
await test("old prices, discounts and store pictures are hidden, the product stays", async () => {
  await age("amz-a", 24);
  const v = await seen("amz-a");
  eq([v.current_price, v.original_price, v.discount_percentage, v.price_updated_at, v.product_image_url, v.availability_status], [null, null, null, null, null, "unknown"]);
});
await test("a failed price update keeps the old price and records the problem", async () => {
  const id = (await one(ADMIN, `select id from public.affiliate_products where slug = 'amz-a'`)).id;
  await q(BOT, `select public.store_apply_price('${id}', null, null, null, null, null, null, 'API error 429')`);
  eq(await one(ADMIN, `select current_price::int p, price_error e from public.affiliate_products where id = '${id}'`), { p: 1499, e: "API error 429" });
});
await test("another product ID clears the old API price and picture", async () => {
  await q(ADMIN, `update public.affiliate_products set external_id = 'B0TEST0002' where slug = 'amz-a'`);
  eq(await one(ADMIN, `select current_price p, product_image_url i, price_error e from public.affiliate_products where slug = 'amz-a'`), { p: null, i: null, e: null });
});
await test("checked prices: allowed for other stores, time set by the database", async () => {
  await product(ADMIN, "shirt-a", { current_price: 800, original_price: 1000, price_source: "manual", price_updated_at: "2020-01-01", availability_status: "in_stock" });
  eq((await seen("shirt-a")).discount_percentage, 20);
  await rejects(product(ADMIN, "shirt-b", { current_price: 800, original_price: 700, price_source: "manual" }), /original_chk/);
  await rejects(product(ADMIN, "shirt-c", { current_price: 800 }), /needs a source/);
  await rejects(product(ADMIN, "shirt-c", { current_price: 800, price_source: "network_feed" }), /cannot be edited/);
  await age("shirt-a", 30);
  await q(ADMIN, `update public.affiliate_products set product_name = 'New shirt name' where slug = 'shirt-a'`);
  eq((await seen("shirt-a")).current_price, null, "an edit does not refresh a price");
  await q(ADMIN, `update public.affiliate_products set price_updated_at = now() where slug = 'shirt-a'`);
  eq(Number((await seen("shirt-a")).current_price), 800, "confirmed again");
});
await test("uploaded pictures need a permission note; store pictures cannot be entered", async () => {
  await rejects(product(ADMIN, "img-a", { product_image_url: "https://x.supabase.co/a.webp", image_source: "upload" }), /image_chk/);
  await rejects(product(ADMIN, "img-a", { product_image_url: "https://m.media-amazon.com/a.jpg", image_source: "api" }), /official API/);
  await product(ADMIN, "img-a", { product_image_url: "https://x.supabase.co/a.webp", image_source: "upload", image_license: "Own photo" });
});
await test("only admins upload product images", async () => {
  await q(ADMIN, `insert into storage.objects (bucket_id, name) values ('product-images', 'products/a.webp')`);
  for (const who of ["anon", USER, BOT]) await rejects(q(who, `insert into storage.objects (bucket_id, name) values ('product-images', 'products/b.webp')`), /row-level security/);
});
await test("reports: admin only, no double counting, no foreign products or future dates", async () => {
  const pid = (await one(ADMIN, `select id from public.affiliate_products where slug = 'shirt-a'`)).id;
  const imp = (who, rows, store = MYN) => one(who, `select public.admin_import_affiliate_report($1, 'Network report: a.csv', $2) n`, [store, JSON.stringify(rows)]);
  const day = { report_date: "2026-01-05", clicks: 10, conversions: 1, commission_amount: 12.5, currency: "INR" };
  await rejects(imp(USER, [day]), /Not authorized/);
  await rejects(imp("anon", [day]), /permission denied/);
  eq((await imp(ADMIN, [{ ...day, product_id: pid }, { ...day, product_id: pid }, day])).n, 2, "same product and day are added up");
  await imp(ADMIN, [{ ...day, product_id: pid }, { ...day, product_id: pid }, day]);
  eq(await one(ADMIN, `select count(*)::int n, sum(commission_amount)::float c, sum(conversions)::int v from public.affiliate_conversion_reports`), { n: 2, c: 37.5, v: 3 });
  await rejects(imp(ADMIN, [{ ...day, product_id: pid }], AMZ), /another store/);
  await rejects(imp(ADMIN, [{ ...day, report_date: "2999-01-01" }]), /future/);
});
await test("click statistics add up and are admin only", async () => {
  await rejects(q(USER, `select public.admin_click_stats(30)`), /Not authorized/);
  const s = (await one(ADMIN, `select public.admin_click_stats(30) s`)).s;
  const n = await clicks();
  const sum = (a) => a.reduce((t, x) => t + x.clicks, 0);
  eq([s.total, s.daily.length, sum(s.daily), sum(s.stores), sum(s.products), sum(s.categories), sum(s.sources), s.sessions], [n, 30, n, n, n, n, n, 1]);
  eq((await seen("headset-a")).trending_rank, 1);
});
await test("deleting a product keeps its clicks in the statistics", async () => {
  const n = await clicks();
  await q(ADMIN, `delete from public.affiliate_products where slug = 'headset-b'`);
  eq(await clicks(), n);
});

// ---------------------------------------------------------------------------
console.log("\nGrowth (Phase 6)");
const PRIVATE6 = ["marketing_campaigns", "revenue_entries", "social_media_accounts", "social_media_posts", "newsletter_subscribers", "newsletters", "newsletter_deliveries", "advertisement_placements", "seo_index_checks", "web_vitals", "growth_reports", "growth_recommendations"];
let art6;
const post6 = (platform, over = {}) => ({ platform, title: "T", body: "Caption", hashtags: ["gaming"], link_url: "https://levelvexa.com/news/a", ...over });
const social = (id) => one(ADMIN, `select * from public.social_media_posts where id = '${id}'`);

await test("RLS is on everywhere; visitors and members see no private growth data", async () => {
  for (const t of PRIVATE6) {
    eq((await one("postgres", `select relrowsecurity r from pg_class where oid = 'public.${t}'::regclass`)).r, true, t);
    await rejects(q("anon", `select * from public.${t}`), /permission denied/);
    eq((await q(USER, `select * from public.${t}`)).length, 0, t);
  }
});
await test("the robot cannot read subscribers or income, nor write tables directly", async () => {
  for (const t of ["newsletter_subscribers", "newsletter_deliveries", "revenue_entries", "marketing_campaigns"]) eq((await q(BOT, `select * from public.${t}`)).length, 0, t);
  await rejects(q(BOT, `insert into public.newsletters (kind, subject) values ('weekly', 'Hello')`), /row-level security/);
  eq((await q(BOT, `update public.social_media_accounts set use_api = true returning *`)).length, 0);
});
await test("internal functions cannot be called from outside", async () => {
  for (const who of ["anon", USER])
    for (const f of ["newsletter_recipients('weekly')", "social_due_posts()", "growth_due('growth')", "article_is_public(gen_random_uuid())"]) await rejects(q(who, `select public.${f}`), /permission denied/);
  for (const f of ["growth_snapshot(current_date, current_date)", "newsletter_claim_batch(10)", "social_claim()", "admin_newsletter_stats()", "newsletter_subscribe('a@b.co', true, false, false, 'x', 'c')"]) {
    await rejects(q("anon", `select public.${f}`), /permission denied/);
    await rejects(q(USER, `select public.${f}`), /Not authorized/);
  }
});

await test("social posts are possible only for published articles", async () => {
  const draft = await newArticle(ADMIN, "social-draft");
  await rejects(q(BOT, `select public.social_add_drafts('${draft.id}', $1, 'ai')`, [JSON.stringify([post6("x")])]), /published articles/);
  art6 = (await newArticle(ADMIN, "social-live", "pending_approval")).id;
  for (const s of ["approved", "published"]) await setStatus(ADMIN, art6, s);
  eq((await one(BOT, `select public.social_add_drafts('${art6}', $1, 'ai') n`, [JSON.stringify(["x", "facebook", "instagram"].map((p) => post6(p)))])).n, 3);
  eq((await one(BOT, `select public.social_add_drafts('${art6}', $1, 'ai') n`, [JSON.stringify([post6("x"), post6("pinterest")])])).n, 1, "no second post for one platform");
});
await test("only an admin approves; an approval belongs to one exact text", async () => {
  const id = (await one(ADMIN, `select id from public.social_media_posts where platform = 'x'`)).id;
  eq((await q(BOT, `update public.social_media_posts set status = 'approved' where id = '${id}' returning id`)).length, 0);
  await rejects(q(ADMIN, `update public.social_media_posts set approved_at = now() where id = '${id}'`), /permission denied/);
  await rejects(q(ADMIN, `update public.social_media_posts set status = 'published', external_url = 'https://x.com/a/status/1' where id = '${id}'`), /Approve the post first/);
  await q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`);
  eq((await social(id)).approved_by, ADMIN.id);
  await q(ADMIN, `update public.social_media_posts set body = 'Changed' where id = '${id}'`);
  eq([(await social(id)).status, (await social(id)).approved_at], ["draft", null]);
});
await test("the API is used only when switched on, and each post is handed out once", async () => {
  const id = (await one(ADMIN, `select id from public.social_media_posts where platform = 'x'`)).id;
  await q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`);
  eq((await q(BOT, `select * from public.social_claim()`)).length, 0, "api is off");
  await q(ADMIN, `update public.social_media_accounts set use_api = true where platform = 'x'`);
  const c = await one(BOT, `select * from public.social_claim()`);
  eq([c.id, c.slug], [id, "social-live"]);
  eq((await q(BOT, `select * from public.social_claim()`)).length, 0);
  await rejects(q(ADMIN, `update public.social_media_posts set status = 'draft' where id = '${id}'`), /being published now/);
  await q(BOT, `select public.social_finish('${id}', 'retry', null, null, 'Rate limit')`);
  const p = await social(id);
  eq([p.status, p.attempts, p.next_try_at > new Date()], ["approved", 1, true]);
  eq((await q(BOT, `select * from public.social_claim()`)).length, 0, "waits before the next try");
  await db.exec(`update public.social_media_posts set next_try_at = null where id = '${id}'`);
  await one(BOT, `select * from public.social_claim()`);
  await q(BOT, `select public.social_finish('${id}', 'published', '99', 'https://x.com/i/status/99', null)`);
  eq([(await social(id)).status, (await social(id)).published_via], ["published", "api"]);
  await rejects(q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`), /already published/);
  await rejects(q(ADMIN, `update public.social_media_posts set body = 'x' where id = '${id}'`), /cannot be changed/);
});
await test("publishing by hand needs the real link of the post", async () => {
  const id = (await one(ADMIN, `select id from public.social_media_posts where platform = 'facebook'`)).id;
  await q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`);
  await rejects(q(ADMIN, `update public.social_media_posts set status = 'published' where id = '${id}'`), /link/);
  await q(ADMIN, `update public.social_media_posts set status = 'published', external_url = 'https://www.facebook.com/p/1' where id = '${id}'`);
  eq((await social(id)).published_via, "manual");
});
await test("a post with an unknown result is not sent again; withdrawn articles are not posted", async () => {
  await q(ADMIN, `update public.social_media_accounts set use_api = true where platform = 'instagram'`);
  const id = (await one(ADMIN, `select id from public.social_media_posts where platform = 'instagram'`)).id;
  await q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`);
  await one(BOT, `select * from public.social_claim()`);
  await db.exec(`update public.social_media_posts set claimed_at = now() - interval '20 minutes' where id = '${id}'`);
  eq((await q(BOT, `select * from public.social_claim()`)).length, 0);
  eq((await social(id)).status, "failed");
  await q(ADMIN, `update public.social_media_posts set status = 'approved' where id = '${id}'`);
  await db.exec(`update public.news_articles set deleted_at = now() where id = '${art6}'`);
  eq((await q(BOT, `select * from public.social_claim()`)).length, 0);
  await db.exec(`update public.news_articles set deleted_at = null where id = '${art6}'`);
  await rejects(q(ADMIN, `update public.social_media_accounts set use_api = true where platform = 'youtube'`), /api_chk/);
});

const join6 = (email, over = {}) => q(BOT, `select * from public.newsletter_subscribe($1, $2, $3, $4, 'home', 'I agree')`, [email, over.weekly ?? true, over.daily ?? false, over.deals ?? false]);
const sub = (email) => one(ADMIN, `select * from public.newsletter_subscribers where email = '${email}'`);
await test("double opt-in: active only with the secret from the email", async () => {
  const [r] = await join6(" Player@Example.com ");
  eq([(await sub("player@example.com")).status, r.confirm_token.length], ["pending", 64]);
  eq((await one(ADMIN, `select count(*)::int n from public.newsletter_subscribers where encode(confirm_hash, 'hex') = '${r.confirm_token}'`)).n, 0, "the secret is stored only as a hash");
  eq((await one("anon", `select public.newsletter_confirm('${"0".repeat(64)}') ok`)).ok, false);
  eq((await one("anon", `select public.newsletter_confirm('${r.confirm_token}') ok`)).ok, true);
  eq((await sub("player@example.com")).status, "active");
  eq((await join6("player@example.com", { deals: true })).length, 0, "no second email");
  eq((await sub("player@example.com")).deals, false, "a stranger cannot change the choices");
});
await test("confirmation links expire, and emails to one address are limited", async () => {
  const [r] = await join6("late@example.com");
  await db.exec(`update public.newsletter_subscribers set confirm_sent_at = now() - interval '49 hours' where email = 'late@example.com'`);
  eq((await one("anon", `select public.newsletter_confirm('${r.confirm_token}') ok`)).ok, false);
  for (let i = 0; i < 3; i++) eq((await join6("late@example.com")).length, 1);
  eq((await join6("late@example.com")).length, 0);
  await rejects(join6("not-an-email"), /email_check/);
  await rejects(join6("a@b.co", { weekly: false }), /at least one/);
});
await test("preferences: only with the link, the address stays hidden, no silent reactivation", async () => {
  const t = (await sub("player@example.com")).manage_token;
  eq(await one("anon", `select * from public.newsletter_preferences('${t}')`), { email: "p***@example.com", status: "active", weekly: true, daily: false, deals: false });
  eq((await q("anon", `select * from public.newsletter_preferences(gen_random_uuid())`)).length, 0);
  eq((await one("anon", `select public.newsletter_save_preferences('${t}', true, true, true) ok`)).ok, true);
  const [r] = await join6("gone@example.com");
  await one("anon", `select public.newsletter_confirm('${r.confirm_token}')`);
  const g = (await sub("gone@example.com")).manage_token;
  await one("anon", `select public.newsletter_unsubscribe('${g}')`);
  eq((await sub("gone@example.com")).status, "unsubscribed");
  eq((await one("anon", `select public.newsletter_save_preferences('${g}', true, true, true) ok`)).ok, false);
  eq((await one("anon", `select public.newsletter_confirm('${r.confirm_token}') ok`)).ok, false, "an old confirmation link is dead");
});

let letter;
const html6 = "<p>Hi</p><a href='{{unsubscribe}}'>Unsubscribe</a>";
const approve6 = (id, when = "now()") => q(ADMIN, `update public.newsletters set status = 'approved', html = $1, body_text = $1, scheduled_at = ${when} where id = '${id}'`, [html6]);
await test("a newsletter needs an admin, the unsubscribe link and a postal address", async () => {
  letter = (await one(BOT, `select public.newsletter_add_draft('weekly', current_date, 'Weekly news', '', '{}', now()) id`)).id;
  eq((await one(BOT, `select public.newsletter_add_draft('weekly', current_date, 'Weekly news 2', '', '{}', now()) id`)).id, null, "one issue a day");
  await rejects(approve6(letter), /postal address/);
  await q(ADMIN, `update public.automation_settings set newsletter_address = 'LevelVexa, Test Street 1' where id`);
  await rejects(q(ADMIN, `update public.newsletters set status = 'approved', html = 'x', body_text = 'x', scheduled_at = now() where id = '${letter}'`), /unsubscribe link/);
  eq((await q(BOT, `update public.newsletters set status = 'approved' where id = '${letter}' returning id`)).length, 0);
  await rejects(q(ADMIN, `update public.newsletters set status = 'sending' where id = '${letter}'`), /Not allowed/);
  await approve6(letter);
  await q(ADMIN, `update public.newsletters set subject = 'Another subject' where id = '${letter}'`);
  const n = await one(ADMIN, `select status, html from public.newsletters where id = '${letter}'`);
  eq(n, { status: "draft", html: null }, "a change needs a new approval");
});
const claim6 = async () => (await one(BOT, `select public.newsletter_claim_batch(1) b`)).b;
await test("sending: only confirmed readers of this kind, each one once", async () => {
  const [d] = await join6("daily@example.com", { weekly: false, daily: true });
  await one("anon", `select public.newsletter_confirm('${d.confirm_token}')`);
  const [s] = await join6("second@example.com");
  await one("anon", `select public.newsletter_confirm('${s.confirm_token}')`);
  await approve6(letter, "now() + interval '1 hour'");
  eq(await claim6(), null, "not before its time");
  await q(ADMIN, `update public.newsletters set scheduled_at = now() where id = '${letter}'`);
  const a = await claim6();
  eq([a.recipients.length, a.newsletter_id], [1, letter]);
  await rejects(q(ADMIN, `update public.newsletters set subject = 'Too late' where id = '${letter}'`), /no longer be changed/);
  await q(BOT, `select public.newsletter_finish_batch('${a.batch_id}', 'sent', $1, null)`, [JSON.stringify({ [a.recipients[0].id]: "re_1" })]);
  const b = await claim6();
  eq([a.recipients[0].email, b.recipients[0].email].sort(), ["player@example.com", "second@example.com"]);
  // the answer of the email service was lost: the same group comes again with the same number
  await db.exec(`update public.newsletter_deliveries set claimed_at = now() - interval '11 minutes' where batch_id = '${b.batch_id}'`);
  const c = await claim6();
  eq([c.batch_id, c.recipients[0].email], [b.batch_id, b.recipients[0].email]);
  await q(BOT, `select public.newsletter_finish_batch('${c.batch_id}', 'sent', '{}', null)`);
  eq(await claim6(), null);
  eq((await one(ADMIN, `select status from public.newsletters where id = '${letter}'`)).status, "sent");
  await rejects(q(ADMIN, `update public.newsletters set status = 'cancelled' where id = '${letter}'`), /already sent/);
});
await test("delivery reports, unsubscribes from an issue, bounces", async () => {
  const p = await sub("player@example.com"), s = await sub("second@example.com");
  for (const e of ["delivered", "opened", "clicked", "clicked"]) await q(BOT, `select public.newsletter_record_event('${letter}', '${p.id}', '${e}', now())`);
  await q(BOT, `select public.newsletter_record_event('${letter}', '${s.id}', 'bounced', now())`);
  await one("anon", `select public.newsletter_unsubscribe('${p.manage_token}', '${letter}')`);
  const st = await one(ADMIN, `select * from public.admin_newsletter_stats()`);
  eq([st.recipients, st.sent, st.delivered, st.opened, st.clicked, st.unsubscribed, st.bounced], [2, 2, 1, 1, 1, 1, 1]);
  eq((await sub("second@example.com")).status, "bounced");
  eq((await join6("second@example.com")).length, 0, "no more email to a dead mailbox");
});
await test("a person who leaves before their turn gets no email; a rejected group waits", async () => {
  const [r] = await join6("leaver@example.com", { weekly: false, daily: true });
  await one("anon", `select public.newsletter_confirm('${r.confirm_token}')`);
  const id = (await one(ADMIN, `insert into public.newsletters (kind, subject) values ('daily', 'Daily news') returning id`)).id;
  await approve6(id);
  const a = await claim6();
  await q(BOT, `select public.newsletter_finish_batch('${a.batch_id}', 'retry', null, 'Daily limit reached')`);
  eq(await claim6(), null, "waits an hour");
  for (const e of ["leaver@example.com", "daily@example.com"]) await one("anon", `select public.newsletter_unsubscribe('${(await sub(e)).manage_token}')`);
  await db.exec(`update public.newsletters set next_try_at = null where id = '${id}'`);
  eq(await claim6(), null);
  eq((await one(ADMIN, `select count(*)::int n from public.newsletter_deliveries where newsletter_id = '${id}' and status = 'skipped'`)).n, 2);
});

await test("advertisements are off by default and need an ad unit", async () => {
  eq((await q("anon", `select * from public.public_ads()`)).length, 0);
  await rejects(q(ADMIN, `update public.advertisement_placements set enabled = true where key = 'footer'`), /slot_chk/);
  await rejects(q(ADMIN, `update public.advertisement_placements set ad_slot = '<script>' where key = 'footer'`), /ad_slot_check/);
  await q(ADMIN, `update public.advertisement_placements set enabled = true, ad_slot = '1234567890' where key = 'footer'`);
  eq((await q("anon", `select * from public.public_ads()`)).length, 0, "main switch is off");
  await q(ADMIN, `update public.automation_settings set ads_enabled = true where id`);
  eq(await q("anon", `select key, ad_slot from public.public_ads()`), [{ key: "footer", ad_slot: "1234567890" }]);
});
await test("income: admin only, needs a reference, no double entry", async () => {
  const add = (who, ref = "INV-001") => q(who, `insert into public.revenue_entries (kind, amount, currency, received_on, reference) values ('sponsorship', 5000, 'INR', current_date, '${ref}')`);
  await rejects(add(USER), /row-level security/);
  await rejects(add(ADMIN, ""), /reference_check/);
  await add(ADMIN);
  await rejects(add(ADMIN), /duplicate key/);
});
await test("campaigns: the approval is recorded by the database", async () => {
  const c = await one(ADMIN, `insert into public.marketing_campaigns (name, kind, utm_campaign) values ('Winter', 'sponsorship', 'winter-26') returning *`);
  await rejects(q(ADMIN, `update public.marketing_campaigns set approved_at = now() where id = '${c.id}'`), /permission denied/);
  eq((await one(ADMIN, `update public.marketing_campaigns set status = 'approved' where id = '${c.id}' returning approved_by`)).approved_by, ADMIN.id);
});
await test("visitors see only the profile links of active social accounts", async () => {
  await q(ADMIN, `update public.social_media_accounts set profile_url = 'https://' || platform || '.com/levelvexa', enabled = (platform <> 'pinterest') where platform in ('x', 'pinterest')`);
  eq(await q("anon", `select * from public.public_social_profiles()`), [{ platform: "x", profile_url: "https://x.com/levelvexa" }]);
});
await test("the snapshot has totals only, no address", async () => {
  const s = (await one(BOT, `select public.growth_snapshot(current_date - 1, current_date + 1) s`)).s;
  eq([s.newsletter.sent, s.newsletter.clicked, s.income[0].amount, s.social.published.x], [2, 1, 5000, 1]);
  eq(/@/.test(JSON.stringify(s)), false);
});
await test("recommendations need evidence and are not repeated; solved advice disappears", async () => {
  const add = (fp, ev = `[{"label":"Clicks","value":"3","source":"Search Console"}]`) => one(BOT, `select public.growth_add_recommendation('seo', 'Title here', 'Detail', $1, 'rule', null, $2) ok`, [ev, fp]);
  await rejects(add("a:0", "[]"), /evidence_check/);
  eq([(await add("a:1")).ok, (await add("a:1")).ok, (await add("a:2")).ok], [true, false, true]);
  await q(BOT, `select public.growth_close_solved('a:', array['a:2'])`);
  eq((await q(ADMIN, `select fingerprint f from public.growth_recommendations`)).map((r) => r.f), ["a:2"]);
  eq((await one(ADMIN, `update public.growth_recommendations set status = 'dismissed' returning decided_by`)).decided_by, ADMIN.id);
  eq((await add("a:2")).ok, false, "dismissed advice does not come back");
});
await test("page speed values: checked, anonymous, readable only as totals", async () => {
  for (const v of [1000, 2000, 3000, 4000]) await q("anon", `select public.record_web_vital('LCP', ${v}, '/news/a', true)`);
  await q("anon", `select public.record_web_vital('LCP', 5, '/x?email=a@b.c', true)`);
  await rejects(q("anon", `select public.record_web_vital('EVIL', 5, '/', true)`), /metric_check/);
  eq(await one(ADMIN, `select metric, mobile, p75::int p, samples::int n from public.growth_web_vitals(7)`), { metric: "LCP", mobile: true, p: 3250, n: 4 });
});
await test("the daily job starts once a day and respects the switch", async () => {
  await q(ADMIN, `update public.automation_settings set growth_time = '00:00' where id`);
  const run = async (t = "cron") => (await one(BOT, `select public.growth_start_run('growth', '${t}') id`)).id;
  const id = await run();
  eq(typeof id, "string");
  eq(await run("manual"), null, "one at a time");
  await q(BOT, `select public.automation_finish_run('${id}', true, 'ok', null, 0, 0, 0)`);
  eq(await run(), null, "done for today");
  await db.exec(`delete from public.automation_runs where task = 'growth'`);
  await q(ADMIN, `update public.automation_settings set growth_enabled = false where id`);
  eq(await run(), null);
  await rejects(q(USER, `select public.growth_start_run('growth', 'manual')`), /Not authorized/);
});
await test("old unconfirmed sign-ups are deleted, confirmed people stay", async () => {
  await db.exec(`update public.newsletter_subscribers set confirm_sent_at = now() - interval '31 days'`);
  await q(BOT, `select public.growth_cleanup()`);
  eq([await sub("late@example.com"), (await sub("player@example.com")).status], [undefined, "unsubscribed"]);
});

console.log(`\n${passed} passed, ${failures.length} failed\n`);
process.exit(failures.length ? 1 : 0);
