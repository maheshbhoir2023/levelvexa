# LevelVexa — Supabase setup (Phase 2)

This guide connects LevelVexa to Supabase (PostgreSQL, Auth and Storage) and creates the first admin.
It takes about 15 minutes. You do **not** need the Supabase secret or service_role key. LevelVexa never uses it.

---

## 1. Create the project

1. Go to <https://supabase.com/dashboard> and create a new project.
   - Region: **Mumbai (ap-south-1)** is closest for Indian visitors.
   - Save the database password in your password manager.
2. Open **Database → Extensions** and enable **pg_cron**. Migration 5 needs it.

The app stores every time in UTC and shows it in **Asia/Kolkata (IST)**. You can also set the database timezone (optional):

```sql
alter database postgres set timezone to 'Asia/Kolkata';
```

## 2. Run the migrations (in this order)

The files are in `supabase/migrations/`:

| # | File | What it does |
|---|------|--------------|
| 1 | `20261220000100_core_schema.sql` | Tables: profiles, game_categories, news_articles, article_sources and article_revisions. Constraints, indexes and the workflow triggers. |
| 2 | `20261220000200_row_level_security.sql` | RLS on every table, the admin-only policies and the public `published_articles` view. |
| 3 | `20261220000300_storage.sql` | The `article-images` bucket (public read, admin-only upload, 5 MB, JPG/PNG/WebP). |
| 4 | `20261220000400_publish_job.sql` | The scheduled-publish function and the `publish_job_log` table. |
| 5 | `20261220000500_schedule_cron.sql` | A pg_cron job that runs the publisher **every minute**. |
| 6 | `20261220000600_seed_game_categories.sql` | The 10 game categories. No articles are seeded. |

Migrations 7 to 11, 14 and 15 are for news automation. Run them in the order given in [NEWS_AUTOMATION.md](NEWS_AUTOMATION.md).

Migrations 12 and 13 are for the affiliate store. See [AFFILIATE_STORE.md](AFFILIATE_STORE.md).

Migrations 16 and 17 are for the Growth Center. See [GROWTH_SETUP.md](GROWTH_SETUP.md).

**Option A: SQL Editor (no tools needed).** Open **SQL Editor → New query**. Paste each file in order and click **Run**. Every file must succeed before you run the next one.

**Option B: Supabase CLI.**

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

To check the result, run this in the SQL Editor:

```sql
select count(*) from public.game_categories;              -- 10
select jobname, schedule from cron.job;                   -- levelvexa-publish-due-articles  * * * * *
select relname, relrowsecurity from pg_class
 where relname in ('profiles','game_categories','news_articles','article_sources','article_revisions','publish_job_log');
                                                          -- all true
```

## 3. Auth settings

**Authentication → Sign In / Providers**
- Email provider: **enabled**.
- **Allow new users to sign up: OFF.** Only accounts you create can sign in. Even if sign-up were open, new accounts are always plain `user`. They can never reach the admin area.

**Authentication → URL Configuration**
- Site URL: `https://levelvexa.com` (for local development: `http://localhost:3000`).
- Redirect URLs: add `http://localhost:3000/**` and your production domain.

## 4. Create the first admin (bootstrap)

Admin rights can only be given from the Supabase Dashboard, which is a trusted place. The website has no "make me admin" path, and the database rejects any role change sent through the API.

1. Go to **Authentication → Users → Add user → Create new user**. Enter the email and a strong password, and tick **Auto Confirm User**.
2. Open the **SQL Editor** and run:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

3. Sign in at **`/admin/login`**.

To remove admin rights:

```sql
update public.profiles set role = 'user' where email = 'old-admin@example.com';
```

## 5. Environment variables

Copy `.env.example` to `.env.local` and fill in the values. In the dashboard they are under **Project Settings → API keys** and **Data API**.

| Variable | Required | Value |
|----------|----------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | The **publishable** key (`sb_publishable_…`). The legacy **anon** key also works, also via `NEXT_PUBLIC_SUPABASE_ANON_KEY`. |
| `NEXT_PUBLIC_SITE_URL` | yes | `https://levelvexa.com` (locally `http://localhost:3000`) |
| `SHOW_DEMO_CONTENT` | no | `true` shows the labelled demo articles while no real article is published. Set it to **`false` before launch**. |

> Never put the `secret` / `service_role` key in any variable. The app refuses to start if a secret-looking key is used as the public key.

Restart `npm run dev` after you change `.env.local`.

## 6. Test checklist

Automated database tests run without a Supabase project, on an in-memory Postgres:

```bash
npm run test:db      # 84 checks: RLS, workflow, scheduling, soft delete, storage policies, news automation, store
npm run lint
npm run build
```

Manual tests against your real project:

- [ ] `/admin` while signed out redirects to `/admin/login`.
- [ ] A non-admin user (created in Auth) is refused with "This account does not have admin access" and is signed out.
- [ ] The admin can sign in, and **Log out** works.
- [ ] Create article → **Save draft**. The draft appears under Drafts and **not** on the public site.
- [ ] Upload a featured image. It appears in Storage → `article-images`.
- [ ] **Submit for approval** needs a category, an excerpt, at least 100 characters of content and one source.
- [ ] **Reject** needs a reason. The article shows the reason. **Return to draft** and resubmit.
- [ ] **Approve**, then **Publish now**. The article appears on `/` and `/news/<slug>` right away.
- [ ] Approve another article and **Schedule** it 3 minutes ahead (IST). It stays hidden until then, and the cron job then publishes it once. Check **Overview → Scheduler log**.
- [ ] **Unpublish** removes it from the public site.
- [ ] **Delete** moves it to Trash and hides it publicly. **Restore** brings it back as a draft.
- [ ] Revision history shows each change.
- [ ] Categories: add, edit and deactivate one. Deactivated categories are hidden publicly.
- [ ] `/api/health` returns `{"status":"ok"}`.

## 7. Deploying (Vercel)

1. Import the repository in Vercel.
2. Add the four environment variables (Production and Preview).
3. Add your domain, and set `NEXT_PUBLIC_SITE_URL` and the Supabase Site URL to it.
4. Set `SHOW_DEMO_CONTENT=false` once real articles are published.

## 8. Scheduler: how it works and troubleshooting

- `pg_cron` calls `publish_due_articles('cron')` every minute **inside the database**. No browser or server timers are involved.
- Due rows are locked with `FOR UPDATE SKIP LOCKED`, so two overlapping runs can never publish the same article twice.
- Each article is published separately. A failure is written to `publish_job_log`, and the article stays scheduled so the next run retries it.
- Admins can trigger a run by hand: **Overview → Run scheduler now**.
- If scheduled articles are not going live, check that `select * from cron.job;` lists the job. Also look at `select * from cron.job_run_details order by start_time desc limit 20;`.
- The public pages cache articles for a few minutes. A scheduled article appears on the site within about a minute or two of its time.
