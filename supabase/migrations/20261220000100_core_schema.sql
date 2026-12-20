-- =============================================================================
-- LevelVexa · Phase 2 · 001 · Core schema
-- Tables: profiles, game_categories, news_articles, article_sources, article_revisions
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user. Role is NEVER taken from the client.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text check (char_length(display_name) <= 80),
  avatar_url   text check (avatar_url is null or avatar_url ~* '^https://'),
  role         text not null default 'user' check (role in ('user', 'admin')),
  created_at   timestamptz not null default now()
);
create index profiles_admin_idx on public.profiles (id) where role = 'admin';

comment on column public.profiles.role is
  'user | admin. Changed only by a trusted server-side process (SQL editor / service role). See docs/SUPABASE_SETUP.md.';

-- Is the current request made by an admin? Reads the role from the database, never from the JWT or client.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Create a profile automatically for every new auth user. Role is always 'user'.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(new.email, ''), '@', 1)), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Block role / identity changes from API users (anon, authenticated). The SQL editor
-- (postgres) and service_role are trusted server-side contexts and are allowed.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if new.role is distinct from old.role then
      raise exception 'Roles can only be changed by a trusted server-side process' using errcode = '42501';
    end if;
    if new.id is distinct from old.id or new.email is distinct from old.email or new.created_at is distinct from old.created_at then
      raise exception 'These profile fields cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- game_categories
-- ---------------------------------------------------------------------------
create table public.game_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description text check (char_length(description) <= 300),
  image_url   text check (image_url is null or image_url ~* '^https://'),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index game_categories_active_idx on public.game_categories (name) where is_active;

-- ---------------------------------------------------------------------------
-- news_articles
-- Workflow: draft -> pending_approval -> approved -> (scheduled ->) published
--           pending_approval -> rejected -> draft / pending_approval
-- ---------------------------------------------------------------------------
create table public.news_articles (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 5 and 160),
  slug             text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  excerpt          text not null default '' check (char_length(excerpt) <= 300),
  content          text not null default '',
  featured_image   text check (featured_image is null or featured_image ~* '^https://'),
  category_id      uuid not null references public.game_categories (id) on delete restrict,
  author_id        uuid references public.profiles (id) on delete set null,
  article_type     text not null default 'news' check (article_type in ('news', 'guide', 'review', 'esports')),
  seo_title        text check (char_length(seo_title) <= 70),
  meta_description text check (char_length(meta_description) <= 170),
  status           text not null default 'draft'
                   check (status in ('draft', 'pending_approval', 'approved', 'rejected', 'scheduled', 'published')),
  approval_status  text not null default 'not_submitted'
                   check (approval_status in ('not_submitted', 'pending', 'approved', 'rejected')),
  rejection_reason text check (char_length(rejection_reason) <= 1000),
  approved_by      uuid references public.profiles (id) on delete set null,
  approved_at      timestamptz,
  scheduled_at     timestamptz,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,

  -- status and approval_status must always agree
  constraint news_articles_status_approval_chk check (
       (status = 'draft'            and approval_status in ('not_submitted', 'rejected'))
    or (status = 'pending_approval' and approval_status = 'pending')
    or (status = 'rejected'         and approval_status = 'rejected')
    or (status in ('approved', 'scheduled', 'published') and approval_status = 'approved')
  ),
  constraint news_articles_rejection_reason_chk check (status <> 'rejected' or char_length(coalesce(rejection_reason, '')) >= 3),
  constraint news_articles_scheduled_at_chk     check (status <> 'scheduled' or scheduled_at is not null),
  constraint news_articles_published_at_chk     check (status <> 'published' or published_at is not null),
  constraint news_articles_approved_meta_chk    check (status not in ('approved', 'scheduled', 'published') or approved_at is not null)
);

-- Slugs are unique among non-deleted articles
create unique index news_articles_slug_live_key on public.news_articles (slug) where deleted_at is null;
create index news_articles_public_feed_idx on public.news_articles (published_at desc) where status = 'published' and deleted_at is null;
create index news_articles_status_idx      on public.news_articles (status, created_at desc) where deleted_at is null;
create index news_articles_due_idx         on public.news_articles (scheduled_at) where status = 'scheduled' and deleted_at is null;
create index news_articles_category_idx    on public.news_articles (category_id);
create index news_articles_author_idx      on public.news_articles (author_id);
create index news_articles_approved_by_idx on public.news_articles (approved_by);

-- ---------------------------------------------------------------------------
-- article_sources
-- ---------------------------------------------------------------------------
create table public.article_sources (
  id                  uuid primary key default gen_random_uuid(),
  article_id          uuid not null references public.news_articles (id) on delete cascade,
  source_name         text not null check (char_length(source_name) between 2 and 120),
  source_url          text not null check (source_url ~* '^https?://' and char_length(source_url) <= 2000),
  source_published_at timestamptz,
  created_at          timestamptz not null default now(),
  unique (article_id, source_url)
);
create index article_sources_article_idx on public.article_sources (article_id);

-- ---------------------------------------------------------------------------
-- article_revisions: written only by triggers (security definer), never by clients
-- ---------------------------------------------------------------------------
create table public.article_revisions (
  id               uuid primary key default gen_random_uuid(),
  article_id       uuid not null references public.news_articles (id) on delete cascade,
  editor_id        uuid references public.profiles (id) on delete set null,
  previous_title   text,
  previous_content text,
  revision_note    text not null,
  created_at       timestamptz not null default now()
);
create index article_revisions_article_idx on public.article_revisions (article_id, created_at desc);
create index article_revisions_editor_idx  on public.article_revisions (editor_id);

-- =============================================================================
-- Workflow enforcement (runs for every writer, including the dashboard)
-- =============================================================================

create or replace function public.news_articles_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- New articles always start unapproved; nothing can be inserted already published.
  if new.status not in ('draft', 'pending_approval') then
    raise exception 'New articles must start as draft or pending approval' using errcode = 'P0001';
  end if;
  new.approval_status  := case when new.status = 'pending_approval' then 'pending' else 'not_submitted' end;
  new.author_id        := coalesce((select auth.uid()), new.author_id);
  new.rejection_reason := null;
  new.approved_by      := null;
  new.approved_at      := null;
  new.scheduled_at     := null;
  new.published_at     := null;
  new.deleted_at       := null;
  new.created_at       := now();
  new.updated_at       := now();
  return new;
end;
$$;

create trigger news_articles_before_insert
  before insert on public.news_articles
  for each row execute function public.news_articles_before_insert();

create or replace function public.news_articles_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ok boolean;
begin
  -- immutable columns
  new.id         := old.id;
  new.created_at := old.created_at;
  new.author_id  := old.author_id;
  new.updated_at := now();

  -- ---- soft delete / restore -------------------------------------------------
  if old.deleted_at is not null and new.deleted_at is not null then
    raise exception 'Restore this article before editing it' using errcode = 'P0001';
  end if;

  if old.deleted_at is not null and new.deleted_at is null then
    -- Restoring always returns the article to draft so it must be approved again.
    new.status := 'draft'; new.approval_status := 'not_submitted'; new.rejection_reason := null;
    new.approved_by := null; new.approved_at := null; new.scheduled_at := null; new.published_at := null;
    return new;
  end if;

  if old.deleted_at is null and new.deleted_at is not null then
    new.deleted_at := now();
    new.status := old.status; new.approval_status := old.approval_status;
    new.approved_by := old.approved_by; new.approved_at := old.approved_at;
    new.scheduled_at := old.scheduled_at; new.published_at := old.published_at;
    return new;
  end if;

  -- ---- status transitions ----------------------------------------------------
  if new.status is distinct from old.status then
    ok := case old.status
      when 'draft'            then new.status in ('pending_approval')
      when 'pending_approval' then new.status in ('approved', 'rejected', 'draft')
      when 'rejected'         then new.status in ('draft', 'pending_approval')
      when 'approved'         then new.status in ('published', 'scheduled', 'draft')
      when 'scheduled'        then new.status in ('published', 'approved', 'draft')
      when 'published'        then new.status in ('draft')
      else false
    end;
    if not ok then
      raise exception 'Invalid status change: % -> %', old.status, new.status using errcode = 'P0001';
    end if;

    -- workflow-owned columns are derived here, never trusted from the caller
    new.approved_by  := old.approved_by;
    new.approved_at  := old.approved_at;
    new.published_at := old.published_at;

    case new.status
      when 'pending_approval' then
        new.approval_status := 'pending';
        new.scheduled_at := null;
      when 'approved' then
        new.approval_status := 'approved';
        new.rejection_reason := null;
        new.scheduled_at := null;
        if old.status = 'pending_approval' then
          new.approved_by := (select auth.uid());
          new.approved_at := now();
        end if;
      when 'rejected' then
        new.approval_status := 'rejected';
        new.scheduled_at := null;
      when 'draft' then
        new.approval_status := case when old.status = 'rejected' then 'rejected' else 'not_submitted' end;
        new.approved_by := null; new.approved_at := null; new.scheduled_at := null; new.published_at := null;
        if old.status <> 'rejected' then new.rejection_reason := null; end if;
      when 'scheduled' then
        new.approval_status := 'approved';
        if new.scheduled_at is null or new.scheduled_at <= now() then
          raise exception 'Scheduled time must be in the future' using errcode = 'P0001';
        end if;
      when 'published' then
        new.approval_status := 'approved';
        new.published_at := now();
        new.scheduled_at := case when old.status = 'scheduled' then old.scheduled_at else null end;
    end case;
  else
    -- no status change: workflow columns cannot be edited directly
    new.approval_status  := old.approval_status;
    new.approved_by      := old.approved_by;
    new.approved_at      := old.approved_at;
    new.published_at     := old.published_at;
    new.rejection_reason := old.rejection_reason;
    if old.status = 'scheduled' then
      if new.scheduled_at is distinct from old.scheduled_at and (new.scheduled_at is null or new.scheduled_at <= now()) then
        raise exception 'Scheduled time must be in the future' using errcode = 'P0001';
      end if;
    else
      new.scheduled_at := old.scheduled_at;
    end if;
  end if;

  return new;
end;
$$;

create trigger news_articles_before_update
  before update on public.news_articles
  for each row execute function public.news_articles_before_update();

-- Revision history: content edits keep the previous version; status changes are logged.
create or replace function public.news_articles_record_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed text[] := '{}';
  editor  uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.article_revisions (article_id, editor_id, revision_note)
    values (new.id, editor, 'Created as ' || replace(new.status, '_', ' '));
    return new;
  end if;

  if new.title            is distinct from old.title            then changed := array_append(changed, 'title'); end if;
  if new.slug             is distinct from old.slug             then changed := array_append(changed, 'slug'); end if;
  if new.excerpt          is distinct from old.excerpt          then changed := array_append(changed, 'short description'); end if;
  if new.content          is distinct from old.content          then changed := array_append(changed, 'content'); end if;
  if new.featured_image   is distinct from old.featured_image   then changed := array_append(changed, 'featured image'); end if;
  if new.category_id      is distinct from old.category_id      then changed := array_append(changed, 'category'); end if;
  if new.article_type     is distinct from old.article_type     then changed := array_append(changed, 'type'); end if;
  if new.seo_title        is distinct from old.seo_title        then changed := array_append(changed, 'SEO title'); end if;
  if new.meta_description is distinct from old.meta_description then changed := array_append(changed, 'meta description'); end if;

  if cardinality(changed) > 0 then
    insert into public.article_revisions (article_id, editor_id, previous_title, previous_content, revision_note)
    values (new.id, editor, old.title, old.content, 'Edited ' || array_to_string(changed, ', '));
  end if;

  if new.deleted_at is not null and old.deleted_at is null then
    insert into public.article_revisions (article_id, editor_id, revision_note) values (new.id, editor, 'Moved to trash');
  elsif new.deleted_at is null and old.deleted_at is not null then
    insert into public.article_revisions (article_id, editor_id, revision_note) values (new.id, editor, 'Restored from trash as draft');
  elsif new.status is distinct from old.status then
    insert into public.article_revisions (article_id, editor_id, revision_note)
    values (
      new.id, editor,
      'Status: ' || replace(old.status, '_', ' ') || ' → ' || replace(new.status, '_', ' ')
        || case when new.status = 'rejected' then ' (reason: ' || new.rejection_reason || ')' else '' end
        || case when new.status = 'scheduled' then ' for ' || to_char(new.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') || ' IST' else '' end
        || case when editor is null then ' [scheduler]' else '' end
    );
  elsif new.status = 'scheduled' and new.scheduled_at is distinct from old.scheduled_at then
    insert into public.article_revisions (article_id, editor_id, revision_note)
    values (new.id, editor, 'Rescheduled for ' || to_char(new.scheduled_at at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') || ' IST');
  end if;

  return new;
end;
$$;

create trigger news_articles_revision_insert
  after insert on public.news_articles
  for each row execute function public.news_articles_record_revision();

create trigger news_articles_revision_update
  after update on public.news_articles
  for each row execute function public.news_articles_record_revision();
