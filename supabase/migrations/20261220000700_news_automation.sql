-- =============================================================================
-- LevelVexa · Phase 3 · 007 · News automation
--
-- The news robot signs in as a normal Supabase user whose role is 'automation'.
--  * It is NOT an admin: it cannot open the dashboard, and it cannot edit, approve,
--    schedule, publish or delete anything.
--  * It has no direct write access to any table. It can only call the automation_*
--    functions below, and automation_create_article() always creates the article
--    as 'pending_approval'. Publishing still needs an admin.
-- =============================================================================

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'admin', 'automation'));

create or replace function public.is_automation()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'automation'
  );
$$;
revoke execute on function public.is_automation() from public;
grant execute on function public.is_automation() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row of settings. Automation is OFF until an admin switches it on.
create table public.automation_settings (
  id          boolean primary key default true check (id),
  enabled     boolean not null default false,
  daily_limit integer not null default 3 check (daily_limit between 1 and 10),
  updated_at  timestamptz not null default now()
);
insert into public.automation_settings (id) values (true);

-- Sites whose reporting may be used. 'official' = the publisher/developer/organiser itself.
create table public.trusted_sources (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  domain     text not null unique check (domain ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$' and char_length(domain) <= 200),
  kind       text not null check (kind in ('official', 'press')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- Stories found by the daily research, and what happened to each one.
create table public.news_candidates (
  id           uuid primary key default gen_random_uuid(),
  headline     text not null check (char_length(headline) between 5 and 300),
  summary      text not null default '' check (char_length(summary) <= 2000),
  category_id  uuid not null references public.game_categories (id) on delete cascade,
  source_url   text not null check (source_url ~* '^https?://' and char_length(source_url) <= 2000),
  source_key   text not null unique check (char_length(source_key) <= 2000), -- normalised URL: the same page is never used twice
  status       text not null default 'queued'
               check (status in ('queued', 'processing', 'drafted', 'duplicate', 'rejected', 'failed', 'expired')),
  reason       text check (char_length(reason) <= 1000),
  verification jsonb,
  attempts     integer not null default 0,
  locked_at    timestamptz,
  article_id   uuid references public.news_articles (id) on delete set null,
  drafted_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index news_candidates_status_idx   on public.news_candidates (status, created_at);
create index news_candidates_recent_idx   on public.news_candidates (created_at desc);
create index news_candidates_article_idx  on public.news_candidates (article_id);
create index news_candidates_category_idx on public.news_candidates (category_id);

create table public.automation_runs (
  id             uuid primary key default gen_random_uuid(),
  task           text not null check (task in ('research', 'process')),
  trigger_source text not null check (trigger_source in ('cron', 'manual')),
  status         text not null default 'running' check (status in ('running', 'ok', 'failed')),
  summary        text check (char_length(summary) <= 1000),
  error          text check (char_length(error) <= 1000),
  input_tokens   integer not null default 0,
  output_tokens  integer not null default 0,
  web_searches   integer not null default 0,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz
);
create index automation_runs_started_idx on public.automation_runs (started_at desc);
-- Only one run of each kind at a time
create unique index automation_runs_one_running on public.automation_runs (task) where status = 'running';

-- In-app notifications, shared by all admins. Written only by triggers.
create table public.admin_notifications (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('approval_needed', 'automation_failed')),
  title      text not null,
  body       text,
  article_id uuid references public.news_articles (id) on delete cascade,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index admin_notifications_unread_idx  on public.admin_notifications (created_at desc) where read_at is null;
create index admin_notifications_created_idx on public.admin_notifications (created_at desc);
create index admin_notifications_article_idx on public.admin_notifications (article_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.automation_settings enable row level security;
alter table public.trusted_sources     enable row level security;
alter table public.news_candidates     enable row level security;
alter table public.automation_runs     enable row level security;
alter table public.admin_notifications enable row level security;

revoke all on public.automation_settings, public.trusted_sources, public.news_candidates,
              public.automation_runs, public.admin_notifications from anon;
revoke insert, delete on public.automation_settings from authenticated;
revoke insert, update, delete on public.news_candidates, public.automation_runs from authenticated;
revoke insert, update, delete on public.admin_notifications from authenticated;
grant update (read_at) on public.admin_notifications to authenticated;

create policy "Admins and the robot read automation settings"
  on public.automation_settings for select to authenticated
  using ((select public.is_admin()) or (select public.is_automation()));
create policy "Admins change automation settings"
  on public.automation_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "Admins and the robot read trusted sources"
  on public.trusted_sources for select to authenticated
  using ((select public.is_admin()) or (select public.is_automation()));
create policy "Admins add trusted sources"
  on public.trusted_sources for insert to authenticated
  with check ((select public.is_admin()));
create policy "Admins change trusted sources"
  on public.trusted_sources for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete trusted sources"
  on public.trusted_sources for delete to authenticated
  using ((select public.is_admin()));

create policy "Admins and the robot read candidates"
  on public.news_candidates for select to authenticated
  using ((select public.is_admin()) or (select public.is_automation()));
create policy "Admins read automation runs"
  on public.automation_runs for select to authenticated
  using ((select public.is_admin()));

create policy "Admins read notifications"
  on public.admin_notifications for select to authenticated
  using ((select public.is_admin()));
create policy "Admins mark notifications as read"
  on public.admin_notifications for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- The robot reads existing articles (titles, sources) only to avoid duplicates.
create policy "The robot reads articles for duplicate checks"
  on public.news_articles for select to authenticated
  using ((select public.is_automation()));
create policy "The robot reads sources for duplicate checks"
  on public.article_sources for select to authenticated
  using ((select public.is_automation()));

-- The robot may add (never replace or delete) images in its own folder.
create policy "The robot uploads generated images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'article-images' and name like 'automation/%' and (select public.is_automation()));

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create or replace function public.notify_article_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  became_pending boolean;
  was_pending    boolean := false;
begin
  became_pending := new.status = 'pending_approval' and new.deleted_at is null;
  if tg_op = 'UPDATE' then
    was_pending := old.status = 'pending_approval' and old.deleted_at is null;
  end if;

  if became_pending and not was_pending then
    insert into public.admin_notifications (kind, title, body, article_id)
    values (
      'approval_needed', new.title,
      case when exists (select 1 from public.profiles p where p.id = new.author_id and p.role = 'automation')
        then 'Written by news automation. Check the facts and sources, then approve or reject it.'
        else 'Submitted for approval.' end,
      new.id
    );
  elsif was_pending and not became_pending then
    -- Someone dealt with it: clear the notification for everyone.
    update public.admin_notifications set read_at = now()
     where article_id = new.id and kind = 'approval_needed' and read_at is null;
  end if;
  return new;
end;
$$;
create trigger news_articles_notify_insert
  after insert on public.news_articles
  for each row execute function public.notify_article_pending();
create trigger news_articles_notify_update
  after update on public.news_articles
  for each row execute function public.notify_article_pending();

create or replace function public.notify_automation_failed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.admin_notifications (kind, title, body)
  values ('automation_failed', 'News automation failed (' || new.task || ')', new.error);
  return new;
end;
$$;
create trigger automation_runs_notify_failed
  after update on public.automation_runs
  for each row when (new.status = 'failed' and old.status <> 'failed')
  execute function public.notify_automation_failed();

revoke execute on function public.notify_article_pending(), public.notify_automation_failed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Robot functions. Each one checks the caller's role in the database.
-- ---------------------------------------------------------------------------
create or replace function public.assert_automation()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_automation() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
end;
$$;

-- How many more articles the robot may draft today (days start at midnight IST)
create or replace function public.automation_slots_left()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, (select daily_limit from public.automation_settings) - count(*))::int
  from public.news_candidates
  where drafted_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
     or (status = 'processing' and locked_at > now() - interval '15 minutes');
$$;

create or replace function public.automation_has_work()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.automation_slots_left() > 0 and exists (
    select 1 from public.news_candidates
    where attempts < 3 and created_at > now() - interval '48 hours'
      and (status = 'queued' or (status = 'processing' and locked_at <= now() - interval '15 minutes'))
  );
$$;

-- Returns the new run id, or null when there is nothing to do: a run is already active,
-- automation is switched off, or today's scheduled research has already succeeded.
create or replace function public.automation_start_run(p_task text, p_trigger text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_automation();

  -- A run that stopped without reporting (server restart, timeout) must not block the next one.
  update public.automation_runs
     set status = 'failed', error = 'The run stopped before it finished (timeout or server restart).', finished_at = now()
   where status = 'running' and started_at < now() - interval '15 minutes';

  if p_trigger = 'cron' then
    if not (select enabled from public.automation_settings) then return null; end if;
    if p_task = 'research' and exists (
      select 1 from public.automation_runs
      where task = 'research' and status = 'ok'
        and started_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
    ) then return null; end if;
  end if;
  if p_task = 'process' and not public.automation_has_work() then return null; end if;

  insert into public.automation_runs (task, trigger_source) values (p_task, p_trigger)
  on conflict do nothing
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.automation_finish_run(
  p_id uuid, p_ok boolean, p_summary text, p_error text,
  p_input_tokens integer, p_output_tokens integer, p_web_searches integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  update public.automation_runs
     set status = case when p_ok then 'ok' else 'failed' end,
         summary = left(p_summary, 1000), error = left(p_error, 1000),
         input_tokens = p_input_tokens, output_tokens = p_output_tokens, web_searches = p_web_searches,
         finished_at = now()
   where id = p_id and status = 'running';
end;
$$;

-- Adds a story to the queue. Returns false if this page was already used.
create or replace function public.automation_add_candidate(
  p_headline text, p_summary text, p_category_id uuid, p_source_url text, p_source_key text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  insert into public.news_candidates (headline, summary, category_id, source_url, source_key)
  values (left(p_headline, 300), left(p_summary, 2000), p_category_id, p_source_url, p_source_key)
  on conflict (source_key) do nothing;
  return found;
end;
$$;

-- Takes the next story, respecting the daily limit. Old stories expire: stale news is not news.
create or replace function public.automation_claim_candidate()
returns setof public.news_candidates
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  -- Serialise claims so that the daily limit holds even if two workers overlap
  perform 1 from public.automation_settings for update;

  update public.news_candidates
     set status = 'expired', reason = 'Not used within 48 hours', updated_at = now()
   where status = 'queued' and created_at <= now() - interval '48 hours';
  update public.news_candidates
     set status = 'failed', reason = coalesce(reason, 'Gave up after 3 attempts'), locked_at = null, updated_at = now()
   where status = 'processing' and attempts >= 3 and locked_at <= now() - interval '15 minutes';

  if not public.automation_has_work() then return; end if;

  return query
  update public.news_candidates c
     set status = 'processing', attempts = c.attempts + 1, locked_at = now(), updated_at = now()
   where c.id = (
     select n.id from public.news_candidates n
     where n.attempts < 3 and n.created_at > now() - interval '48 hours'
       and (n.status = 'queued' or (n.status = 'processing' and n.locked_at <= now() - interval '15 minutes'))
     order by n.attempts, n.created_at
     limit 1
     for update skip locked
   )
  returning c.*;
end;
$$;

-- Closes a story without an article, or puts it back in the queue ('queued') to retry later.
create or replace function public.automation_close_candidate(
  p_id uuid, p_status text, p_reason text, p_verification jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  if p_status not in ('queued', 'duplicate', 'rejected') then
    raise exception 'Invalid candidate status' using errcode = 'P0001';
  end if;
  update public.news_candidates
     set status = case when p_status = 'queued' and attempts >= 3 then 'failed' else p_status end,
         reason = left(p_reason, 1000), verification = coalesce(p_verification, verification),
         locked_at = null, updated_at = now()
   where id = p_id and status = 'processing';
end;
$$;

-- Creates the article, its sources and the link to the story in ONE transaction.
-- The status is fixed here: the robot can never create anything but 'pending_approval'.
create or replace function public.automation_create_article(
  p_candidate_id uuid, p_article jsonb, p_sources jsonb, p_verification jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c    public.news_candidates;
  v_id uuid;
begin
  perform public.assert_automation();
  select * into c from public.news_candidates where id = p_candidate_id and status = 'processing' for update;
  if not found then
    raise exception 'This story is not being processed' using errcode = 'P0001';
  end if;
  if coalesce(jsonb_array_length(p_sources), 0) < 1 then
    raise exception 'At least one source is required' using errcode = 'P0001';
  end if;

  insert into public.news_articles
    (title, slug, excerpt, content, featured_image, category_id, article_type, seo_title, meta_description, status)
  values (
    p_article ->> 'title', p_article ->> 'slug', p_article ->> 'excerpt', p_article ->> 'content',
    p_article ->> 'featured_image', c.category_id, p_article ->> 'article_type',
    p_article ->> 'seo_title', p_article ->> 'meta_description', 'pending_approval'
  )
  returning id into v_id;

  insert into public.article_sources (article_id, source_name, source_url)
  select v_id, s ->> 'name', s ->> 'url' from jsonb_array_elements(p_sources) s;

  update public.news_candidates
     set status = 'drafted', article_id = v_id, drafted_at = now(), verification = p_verification,
         reason = null, locked_at = null, updated_at = now()
   where id = c.id;
  return v_id;
end;
$$;

revoke execute on function public.assert_automation(), public.automation_slots_left(), public.automation_has_work()
  from public, anon, authenticated;
revoke execute on function
  public.automation_start_run(text, text),
  public.automation_finish_run(uuid, boolean, text, text, integer, integer, integer),
  public.automation_add_candidate(text, text, uuid, text, text),
  public.automation_claim_candidate(),
  public.automation_close_candidate(uuid, text, text, jsonb),
  public.automation_create_article(uuid, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function
  public.automation_start_run(text, text),
  public.automation_finish_run(uuid, boolean, text, text, integer, integer, integer),
  public.automation_add_candidate(text, text, uuid, text, text),
  public.automation_claim_candidate(),
  public.automation_close_candidate(uuid, text, text, jsonb),
  public.automation_create_article(uuid, jsonb, jsonb, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Starting list of trusted sources. Edit it any time under Admin → News Automation.
-- ---------------------------------------------------------------------------
insert into public.trusted_sources (name, domain, kind) values
  ('Rockstar Games',        'rockstargames.com',            'official'),
  ('Take-Two Interactive',  'take2games.com',               'official'),
  ('Minecraft',             'minecraft.net',                'official'),
  ('Fortnite',              'fortnite.com',                 'official'),
  ('Epic Games',            'epicgames.com',                'official'),
  ('Valorant',              'playvalorant.com',             'official'),
  ('Valorant Esports',      'valorantesports.com',          'official'),
  ('Riot Games',            'riotgames.com',                'official'),
  ('PUBG',                  'pubg.com',                     'official'),
  ('PUBG Mobile',           'pubgmobile.com',               'official'),
  ('BGMI',                  'battlegroundsmobileindia.com', 'official'),
  ('Krafton',               'krafton.com',                  'official'),
  ('Garena Free Fire',      'garena.com',                   'official'),
  ('Call of Duty',          'callofduty.com',               'official'),
  ('Activision',            'activision.com',               'official'),
  ('Electronic Arts',       'ea.com',                       'official'),
  ('Roblox',                'roblox.com',                   'official'),
  ('PlayStation Blog',      'blog.playstation.com',         'official'),
  ('Xbox Wire',             'news.xbox.com',                'official'),
  ('IGN',                   'ign.com',                      'press'),
  ('GameSpot',              'gamespot.com',                 'press'),
  ('Eurogamer',             'eurogamer.net',                'press'),
  ('PC Gamer',              'pcgamer.com',                  'press'),
  ('VGC',                   'videogameschronicle.com',      'press'),
  ('GamesIndustry.biz',     'gamesindustry.biz',            'press'),
  ('Game Developer',        'gamedeveloper.com',            'press'),
  ('Polygon',               'polygon.com',                  'press'),
  ('Dot Esports',           'dotesports.com',               'press'),
  ('Reuters',               'reuters.com',                  'press')
on conflict (domain) do nothing;
