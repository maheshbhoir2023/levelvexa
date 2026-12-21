# LevelVexa

Premium gaming media website. Next.js 16 · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage).

- **Phase 1:** public website (homepage, news, games, reviews, esports, community, store, info pages).
- **Phase 2:** database, admin dashboard and editorial workflow. Every article needs explicit admin approval before it can be published or scheduled.
- **Phase 3:** AI news automation: daily research at 8:00 AM IST, source and duplicate checks, AI drafts, original pictures, logs and approval notifications. Setup: [docs/NEWS_AUTOMATION.md](docs/NEWS_AUTOMATION.md).
- **Phase 4:** affiliate gaming store: products, safe "View Deal" links, price rules, click statistics and imported commission reports. Setup: [docs/AFFILIATE_STORE.md](docs/AFFILIATE_STORE.md).
- **Phase 5:** AI Automation Center: eight agents with switches, picture library, publishing calendar, editable schedule, API budgets and usage. Setup: [docs/NEWS_AUTOMATION.md](docs/NEWS_AUTOMATION.md).
- **Phase 6:** Growth Center: technical SEO, Search Console and Analytics, social media drafts with approval, newsletter with double opt-in, ad places, revenue reports and an AI Growth Assistant. Setup: [docs/GROWTH_SETUP.md](docs/GROWTH_SETUP.md).

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Supabase values (see docs/SUPABASE_SETUP.md)
npm run dev                  # http://localhost:3000
```

Without Supabase variables the public site still runs and shows the labelled demo articles. In that case the admin area redirects to its login page with a "not configured" notice.

| Script | Purpose |
|--------|---------|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types + TypeScript |
| `npm run test:db` | Runs all migrations on an in-memory Postgres (PGlite) and tests RLS, workflow, scheduling, soft delete and storage policies |
| `npm run test:news` | Tests the news feeds, dates, source checks, copying, duplicate detection and images |
| `npm run test:store` | Tests affiliate links, filters, prices, CSV files and shop API answers |
| `npm run test:growth` | Tests search data, social posts, newsletter, ads, reports and the answers of Google, Meta, X and the email service |

**Setup guide:** [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). It covers migrations, the admin bootstrap, env vars, the test checklist and deployment.

## Editorial workflow

```
DRAFT ──submit──▶ PENDING APPROVAL ──approve──▶ APPROVED ──publish now──▶ PUBLISHED
  ▲                   │                            │                         │
  │                reject (reason)             schedule (IST)            unpublish
  └── return to draft ◀── REJECTED              ▼                           │
                                            SCHEDULED ──pg_cron (1 min)──▶ PUBLISHED
```

- The **database** enforces the transitions with triggers, so the UI cannot be bypassed.
- The public site reads only the `published_articles` view. It returns status `published`, `published_at <= now()` and rows that are not deleted.
- Delete is a soft delete: Trash, then restore as a draft.
- Every change is recorded in `article_revisions`.

## News automation (Phases 3 and 5)

```
Research ▶ duplicate check ▶ source verification ▶ writing ▶ duplicate check ▶ picture ▶ PENDING APPROVAL ▶ admin
```

- Topics are the active categories: 10 games, PlayStation, Xbox, PC Gaming, Nintendo, Esports and general gaming updates.
- It runs every day from 8:00 AM IST (editable), or with **Start automation now** in **Admin → AI Automation Center**.
- Stories that cannot be confirmed are marked **Needs review**. Duplicates are recorded and skipped.
- Every step is logged (**Logs** tab). The robot account cannot approve, schedule or publish.
- It needs a Claude API key and the robot's login. See [docs/NEWS_AUTOMATION.md](docs/NEWS_AUTOMATION.md) and `.env.example`.

## Affiliate store (Phase 4)

```
Product page ▶ /go/<product> ▶ check product, shop and website ▶ save click ▶ unchanged affiliate link
```

- A product is public only if it is active, its affiliate program is approved and its link goes to a registered website.
- Amazon and Flipkart prices can come only from their official APIs. Old prices are hidden. Discounts are calculated, never typed.
- Commission figures come only from imported reports, never from clicks.
- There is no checkout, and no payment details are collected.

## Growth Center (Phase 6)

```
Published article ▶ drafts for 5 platforms ▶ admin approves ▶ official API, or by hand ▶ real link saved
Sign-up ▶ confirmation email ▶ active reader ▶ admin approves an issue ▶ sent in groups ▶ delivery reports
```

- An approval belongs to one exact text. A change takes it back.
- Missing numbers are shown as "Not measured". Estimated earnings and received money are never added together.
- Analytics and ads load only after the visitor said yes.

## Security model

- Row Level Security on every table. Admin rights come from `profiles.role`, which can only be changed in the Supabase Dashboard or SQL Editor.
- No service-role key anywhere. The app uses only the publishable key.
- `/admin/*` is protected three ways: `src/proxy.ts`, the server-side `requireAdmin()` check and RLS.
- Article HTML is sanitized on save and again on render.

## Structure

```
src/app/(site)/          Public pages (homepage, news, games, reviews, esports, store, info pages ...)
src/app/admin/           Admin login, dashboard, article editor, workflow pages, categories, settings
src/app/admin/actions.ts Server actions (auth, save, workflow, scheduler, categories)
src/app/api/health/      Health check
src/app/api/automation/  Endpoint for the daily schedule (protected by CRON_SECRET)
src/app/go/              "View Deal" redirect and click counting
src/app/api/store/       Endpoint for scheduled price updates (protected by CRON_SECRET)
src/app/media/           JPEG pictures for link previews, social media and emails
src/app/api/newsletter/  Delivery reports (signed) and one-click unsubscribe
src/lib/growth/          Growth: Google, social media, newsletter, reports, AI advice
src/lib/seo.ts           Metadata, structured data, related articles, SEO checks
src/lib/store/           Store rules, shop APIs, prices, validation
src/lib/news/            News agents: research, checks, writing, images, pipeline
src/components/          Public UI components
src/components/admin/    Admin UI (sidebar, tables, editor, workflow dialogs, image upload)
src/lib/                 Supabase clients, auth, data access, validation, sanitizing, IST helpers
src/proxy.ts             Admin route guard
supabase/migrations/     SQL migrations (run in order)
scripts/test-db.mjs      Database test suite
scripts/test-news.mjs    News automation test suite
scripts/test-store.mjs   Store test suite
scripts/test-growth.mjs  Growth test suite
docs/SUPABASE_SETUP.md   Setup guide
docs/AFFILIATE_STORE.md  Store setup guide
docs/GROWTH_SETUP.md     Growth Center setup guide
```
