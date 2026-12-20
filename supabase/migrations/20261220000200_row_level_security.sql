-- =============================================================================
-- LevelVexa · Phase 2 · 002 · Row Level Security, grants and the public view
-- Visitors (anon) can only read published, non-deleted, already-due articles.
-- All content management is admin-only and re-checked against public.profiles.
-- =============================================================================

alter table public.profiles          enable row level security;
alter table public.game_categories   enable row level security;
alter table public.news_articles     enable row level security;
alter table public.article_sources   enable row level security;
alter table public.article_revisions enable row level security;

-- ---- profiles ---------------------------------------------------------------
create policy "Users read their own profile; admins read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Users update their own display fields"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level privileges: API users may only ever change display_name and avatar_url.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- ---- game_categories ---------------------------------------------------------
create policy "Anyone reads active categories"
  on public.game_categories for select to anon, authenticated
  using (is_active or (select public.is_admin()));

create policy "Admins create categories"
  on public.game_categories for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins update categories"
  on public.game_categories for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins delete unused categories"
  on public.game_categories for delete to authenticated
  using ((select public.is_admin()));

-- ---- news_articles -----------------------------------------------------------
create policy "Public reads published articles"
  on public.news_articles for select to anon, authenticated
  using (status = 'published' and published_at <= now() and deleted_at is null);

create policy "Admins read all articles"
  on public.news_articles for select to authenticated
  using ((select public.is_admin()));

create policy "Admins create articles"
  on public.news_articles for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins update articles"
  on public.news_articles for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No DELETE policy: articles are soft-deleted (deleted_at) so history is kept.
revoke delete on public.news_articles from anon, authenticated;
revoke insert, update on public.news_articles from anon;

-- ---- article_sources -------------------------------------------------------------
create policy "Public reads sources of published articles"
  on public.article_sources for select to anon, authenticated
  using (exists (
    select 1 from public.news_articles a
    where a.id = article_id and a.status = 'published' and a.published_at <= now() and a.deleted_at is null
  ));

create policy "Admins read all sources"
  on public.article_sources for select to authenticated
  using ((select public.is_admin()));

create policy "Admins manage sources"
  on public.article_sources for insert to authenticated
  with check ((select public.is_admin()));

create policy "Admins update sources"
  on public.article_sources for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins delete sources"
  on public.article_sources for delete to authenticated
  using ((select public.is_admin()));

revoke insert, update, delete on public.article_sources from anon;

-- ---- article_revisions (read-only history for admins) ----------------------------
create policy "Admins read revisions"
  on public.article_revisions for select to authenticated
  using ((select public.is_admin()));

revoke insert, update, delete on public.article_revisions from anon, authenticated;
revoke all on public.article_revisions from anon;

-- ---- functions ---------------------------------------------------------------
revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---- public feed view ----------------------------------------------------------
-- Exposes only safe columns of published articles plus the author's display name
-- (profiles themselves, including emails, stay private). Runs with the owner's
-- rights on purpose; the WHERE clause is the visibility rule.
create view public.published_articles
with (security_invoker = false) as
select
  a.id,
  a.title,
  a.slug,
  a.excerpt,
  a.content,
  a.featured_image,
  a.article_type,
  a.seo_title,
  a.meta_description,
  a.published_at,
  a.updated_at,
  c.slug as category_slug,
  c.name as category_name,
  coalesce(nullif(p.display_name, ''), 'LevelVexa Desk') as author_name,
  greatest(1, round(
    coalesce(array_length(regexp_split_to_array(btrim(regexp_replace(a.content, '<[^>]*>', ' ', 'g')), '\s+'), 1), 0) / 200.0
  ))::int as reading_minutes
from public.news_articles a
join public.game_categories c on c.id = a.category_id
left join public.profiles p on p.id = a.author_id
where a.status = 'published'
  and a.published_at <= now()
  and a.deleted_at is null;

revoke all on public.published_articles from anon, authenticated;
grant select on public.published_articles to anon, authenticated;
