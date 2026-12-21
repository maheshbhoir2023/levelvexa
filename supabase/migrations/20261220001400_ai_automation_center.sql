-- =============================================================================
-- LevelVexa · Phase 5 · 014 · AI Automation Center
-- Run after 011 (012 and 013 belong to the store). It extends the Phase 3 tables;
-- the only new tables are the agent switches and the picture library.
-- Nothing here can approve or publish an article: that still needs an admin.
-- =============================================================================

-- ---- settings: times (IST), publishing slots and budgets (US dollars) -----------
alter table public.automation_settings
  add column research_time       time not null default '08:00',
  add column writing_time        time not null default '09:00',
  add column publish_slots       time[] not null default '{10:00,12:00,14:00,16:00,18:00,20:00}'
                                 check (cardinality(publish_slots) between 1 and 12),
  add column daily_budget        numeric(8,2) not null default 10 check (daily_budget between 0.5 and 500),
  add column monthly_budget      numeric(9,2) not null default 200 check (monthly_budget between 1 and 10000),
  add column budget_warn_percent integer not null default 80 check (budget_warn_percent between 10 and 99),
  add constraint automation_settings_times_chk check (writing_time > research_time);

-- ---- one switch per agent ---------------------------------------------------------
create table public.automation_agents (
  name         text primary key check (name in ('research', 'verification', 'writing', 'seo', 'image', 'duplicate', 'scheduling', 'monitoring')),
  enabled      boolean not null default true,
  last_seen_at timestamptz, -- only for agents that also work when there is nothing to log
  updated_at   timestamptz not null default now()
);
insert into public.automation_agents (name)
values ('research'), ('verification'), ('writing'), ('seo'), ('image'), ('duplicate'), ('scheduling'), ('monitoring');

alter table public.automation_agents enable row level security;
revoke all on public.automation_agents from anon;
revoke insert, update, delete on public.automation_agents from authenticated;
grant update (enabled, updated_at) on public.automation_agents to authenticated;
create policy "Admins and the robot read agents" on public.automation_agents for select to authenticated
  using ((select public.is_admin()) or (select public.is_automation()));
create policy "Admins switch agents on and off" on public.automation_agents for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---- job logs: three more agents, usage and cost ------------------------------------
alter table public.automation_steps drop constraint automation_steps_agent_check;
alter table public.automation_steps add constraint automation_steps_agent_check check (agent in (
  'research', 'verification', 'writing', 'seo', 'image', 'duplicate', 'approval', 'scheduling', 'monitoring'));
alter table public.automation_steps
  add column model         text check (char_length(model) <= 100),
  add column input_tokens  integer not null default 0 check (input_tokens >= 0),
  add column output_tokens integer not null default 0 check (output_tokens >= 0),
  add column web_searches  integer not null default 0 check (web_searches >= 0),
  add column images        integer not null default 0 check (images >= 0),
  add column cost_usd      numeric(10,5) not null default 0 check (cost_usd >= 0);
create index automation_steps_agent_idx on public.automation_steps (agent, started_at desc);
alter table public.automation_runs add column cost_usd numeric(10,5) not null default 0;

-- ---- stories: confidence of the source check, SEO suggestions --------------------------
alter table public.news_candidates
  add column confidence smallint generated always as (
    case when verification ->> 'confidence' ~ '^\d{1,3}$' then least(100, (verification ->> 'confidence')::int)::smallint end
  ) stored,
  add column seo jsonb;

-- ---- picture library ---------------------------------------------------------------------
create table public.generated_images (
  id           uuid primary key default gen_random_uuid(),
  article_id   uuid references public.news_articles (id) on delete set null,
  candidate_id uuid references public.news_candidates (id) on delete set null,
  url          text unique check (char_length(url) <= 2000),
  path         text check (char_length(path) <= 500),
  alt          text not null default '' check (char_length(alt) <= 250),
  info         jsonb,                                    -- provider, model, prompt, size: the same shape as news_articles.image_info
  license_note text check (char_length(license_note) <= 300), -- for pictures uploaded by an admin
  status       text not null default 'ready' check (status in ('ready', 'approved', 'failed')),
  error        text check (char_length(error) <= 1000),
  approved_at  timestamptz,
  approved_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint generated_images_file_chk check (status = 'failed' or (url is not null and path is not null))
);
create index generated_images_created_idx   on public.generated_images (created_at desc);
create index generated_images_article_idx   on public.generated_images (article_id);
create index generated_images_candidate_idx on public.generated_images (candidate_id);
create index generated_images_approver_idx  on public.generated_images (approved_by);

alter table public.generated_images enable row level security;
revoke all on public.generated_images from anon;
revoke insert, update on public.generated_images from authenticated;
create policy "Admins read pictures" on public.generated_images for select to authenticated using ((select public.is_admin()));
create policy "Admins delete pictures" on public.generated_images for delete to authenticated using ((select public.is_admin()));

-- pictures that the automation made before this migration
insert into public.generated_images (article_id, candidate_id, url, path, alt, info, status, approved_at, approved_by, created_at)
select a.id, (select c.id from public.news_candidates c where c.article_id = a.id limit 1), a.featured_image,
       split_part(a.featured_image, '/article-images/', 2), coalesce(a.image_alt, ''), a.image_info,
       case when a.approval_status = 'approved' then 'approved' else 'ready' end, a.approved_at, a.approved_by, a.created_at
  from public.news_articles a
 where a.image_info is not null and position('/article-images/' in a.featured_image) > 0
on conflict do nothing;

create function public.image_in_use(p_url text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_url is not null and exists (
    select 1 from public.news_articles where featured_image = p_url or position(p_url in content) > 0
  );
$$;

create function public.protect_used_image()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.image_in_use(old.url) then
    raise exception 'This picture is used by an article' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger generated_images_protect before delete on public.generated_images
  for each row execute function public.protect_used_image();

-- Approving an article also approves the picture it shows.
create function public.approve_article_image()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.generated_images set status = 'approved', approved_at = now(), approved_by = new.approved_by
   where url = new.featured_image and status = 'ready';
  return new;
end;
$$;
create trigger news_articles_approve_image after update on public.news_articles
  for each row when (new.status = 'approved' and old.status = 'pending_approval')
  execute function public.approve_article_image();

-- ---- notifications ------------------------------------------------------------------------
alter table public.admin_notifications add column emailed_at timestamptz;
alter table public.admin_notifications drop constraint admin_notifications_kind_check;
alter table public.admin_notifications add constraint admin_notifications_kind_check check (kind in (
  'approval_needed', 'automation_failed', 'research_completed', 'daily_report',
  'image_failed', 'verification_failed', 'duplicate_detected',
  'publish_failed', 'budget_warning', 'budget_reached'
));
-- Old notifications are not sent by email afterwards.
update public.admin_notifications set emailed_at = created_at;

create function public.notify_once(p_kind text, p_title text, p_body text, p_since timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_notifications (kind, title, body)
  select p_kind, p_title, left(p_body, 1000)
   where not exists (select 1 from public.admin_notifications where kind = p_kind and title = p_title and created_at >= p_since);
$$;

-- ---------------------------------------------------------------------------
-- Budget
-- ---------------------------------------------------------------------------
create function public.month_ist()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' $$;

create function public.automation_spent(p_since timestamptz)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$ select coalesce(sum(cost_usd), 0) from public.automation_steps where started_at >= p_since $$;

create function public.automation_check_budget()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s     public.automation_settings;
  v_day numeric := public.automation_spent(public.today_ist());
  v_mon numeric := public.automation_spent(public.month_ist());
  v_on  boolean;
begin
  select * into s from public.automation_settings;
  select enabled into v_on from public.automation_agents where name = 'monitoring';
  if v_day >= s.daily_budget then
    perform public.notify_once('budget_reached', 'Daily API budget reached',
      format('Estimated cost today: $%s of $%s. No new paid jobs start until midnight IST.', round(v_day, 2), s.daily_budget), public.today_ist());
  elsif v_on and v_day >= s.daily_budget * s.budget_warn_percent / 100 then
    perform public.notify_once('budget_warning', 'Daily API budget almost used',
      format('Estimated cost today: $%s of $%s.', round(v_day, 2), s.daily_budget), public.today_ist());
  end if;
  if v_mon >= s.monthly_budget then
    perform public.notify_once('budget_reached', 'Monthly API budget reached',
      format('Estimated cost this month: $%s of $%s. No new paid jobs start until next month, or until you raise the budget.', round(v_mon, 2), s.monthly_budget), public.month_ist());
  elsif v_on and v_mon >= s.monthly_budget * s.budget_warn_percent / 100 then
    perform public.notify_once('budget_warning', 'Monthly API budget almost used',
      format('Estimated cost this month: $%s of $%s.', round(v_mon, 2), s.monthly_budget), public.month_ist());
  end if;
end;
$$;

-- Why a task may not start now, or null. A story that has already started is always finished.
create function public.automation_blocked(p_task text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s     public.automation_settings;
  v_off text;
begin
  select string_agg(name, ', ' order by name) into v_off from public.automation_agents
   where not enabled and name = any (case p_task
     when 'research' then array['research']
     when 'process' then array['verification', 'writing', 'duplicate']
     else array[]::text[] end);
  if v_off is not null then return 'This agent is switched off: ' || v_off || '.'; end if;
  select * into s from public.automation_settings;
  if public.automation_spent(public.today_ist()) >= s.daily_budget then return 'The daily API budget is used up.'; end if;
  if public.automation_spent(public.month_ist()) >= s.monthly_budget then return 'The monthly API budget is used up.'; end if;
  return null;
end;
$$;

-- The same answer for the dashboard and the robot.
create function public.automation_block_reason(p_task text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_automation()) then raise exception 'Not authorized' using errcode = '42501'; end if;
  return public.automation_blocked(p_task);
end;
$$;

-- ---------------------------------------------------------------------------
-- Orchestrator
-- ---------------------------------------------------------------------------

-- Is it time for a scheduled task? Research: once a day, at most 3 tries, 30 minutes apart.
create function public.automation_due(p_task text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s     public.automation_settings;
  v_now time := (now() at time zone 'Asia/Kolkata')::time;
begin
  select * into s from public.automation_settings;
  if not s.enabled or public.automation_blocked(p_task) is not null then return false; end if;
  if p_task = 'research' then
    return v_now >= s.research_time
      and not exists (select 1 from public.automation_runs where task = 'research' and started_at >= public.today_ist()
                       and (status in ('ok', 'running') or started_at > now() - interval '30 minutes'))
      and (select count(*) from public.automation_runs
            where task = 'research' and trigger_source = 'cron' and started_at >= public.today_ist()) < 3;
  elsif p_task = 'process' then
    return v_now >= s.writing_time and public.automation_has_work();
  end if;
  return false;
end;
$$;

-- A job that stopped without reporting (server restart, timeout) must not block the next one.
create function public.automation_free_stuck()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.automation_runs
     set status = 'failed', error = 'The run stopped before it finished (timeout or server restart).', finished_at = now()
   where status = 'running' and started_at < now() - interval '15 minutes';
  update public.automation_steps
     set status = 'failed', error = 'The step stopped before it finished (timeout or server restart).', finished_at = now()
   where status = 'running' and started_at < now() - interval '15 minutes';
$$;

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
  perform public.automation_free_stuck();

  if public.automation_blocked(p_task) is not null then
    perform public.automation_check_budget();
    return null;
  end if;
  if p_trigger = 'cron' and not public.automation_due(p_task) then return null; end if;
  if p_task = 'process' and not public.automation_has_work() then return null; end if;

  -- Rate limit: protects the paid APIs if a button or the endpoint is called again and again
  if (select count(*) from public.automation_runs where task = p_task and started_at > now() - interval '1 hour')
     >= (case p_task when 'research' then 6 else 40 end) then
    raise exception 'Too many runs in the last hour. Please wait.' using errcode = 'P0001';
  end if;

  insert into public.automation_runs (task, trigger_source) values (p_task, p_trigger)
  on conflict do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- One report a day, once nothing more will be written. Explains a shortfall.
create or replace function public.automation_daily_report()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target integer;
  v_made   integer;
  v_block  text := public.automation_blocked('process');
  s        record;
begin
  if (public.automation_has_work() and v_block is null and (now() at time zone 'Asia/Kolkata')::time < '23:30')
     or exists (select 1 from public.automation_runs where task = 'process' and status = 'running')
     or exists (select 1 from public.admin_notifications where kind = 'daily_report' and created_at >= public.today_ist())
     or not exists (select 1 from public.automation_runs where task = 'research' and status = 'ok' and started_at >= public.today_ist())
  then return; end if;

  select daily_limit into v_target from public.automation_settings;
  select count(*) into v_made from public.news_candidates where drafted_at >= public.today_ist();
  select count(*) as found,
         count(*) filter (where status = 'duplicate')    as duplicates,
         count(*) filter (where status = 'needs_review') as review,
         count(*) filter (where status in ('rejected', 'expired')) as rejected,
         count(*) filter (where status = 'failed')       as failed,
         count(*) filter (where status in ('queued', 'processing')) as waiting
    into s from public.news_candidates where queued_at >= public.today_ist();

  insert into public.admin_notifications (kind, title, body) values (
    'daily_report',
    format('Today''s news: %s of %s articles written', v_made, v_target),
    case when v_made >= v_target then 'The daily target was reached.'
    else concat_ws(' ',
      case when v_block is not null then v_block end,
      format('Fewer than planned, because only confirmed news is used. Stories found: %s. Duplicates: %s. Not confirmed: %s. Too old or unsuitable: %s. Failed: %s. Still waiting: %s.',
             s.found, s.duplicates, s.review, s.rejected, s.failed, s.waiting)) end
  );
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
declare
  v_task text;
begin
  perform public.assert_automation();
  update public.automation_runs
     set status = case when p_ok then 'ok' else 'failed' end,
         summary = left(p_summary, 1000), error = left(p_error, 1000),
         input_tokens = p_input_tokens, output_tokens = p_output_tokens, web_searches = p_web_searches,
         cost_usd = (select coalesce(sum(cost_usd), 0) from public.automation_steps where run_id = p_id),
         finished_at = now()
   where id = p_id and status = 'running'
  returning task into v_task;

  if p_ok and v_task = 'research' then
    insert into public.admin_notifications (kind, title, body) values ('research_completed', 'News research finished', left(p_summary, 1000));
  end if;
  if v_task is not null then perform public.automation_daily_report(); end if;
end;
$$;

create or replace function public.automation_step_start(p_run_id uuid, p_agent text, p_candidate_id uuid, p_article_id uuid, p_retry integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not (public.is_automation() or public.is_admin()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  -- Pictures started by hand
  if p_run_id is null and p_agent = 'image' and
     (select count(*) from public.automation_steps where run_id is null and agent = 'image' and started_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many pictures in the last hour. Please wait.' using errcode = 'P0001';
  end if;
  insert into public.automation_steps (run_id, agent, candidate_id, article_id, retry_count)
  values (p_run_id, p_agent, p_candidate_id, p_article_id, greatest(0, p_retry))
  returning id into v_id;
  return v_id;
end;
$$;

-- Now also stores usage and cost. A failed step costs money too.
drop function public.automation_step_finish(uuid, boolean, text, text, uuid);
create function public.automation_step_finish(
  p_id uuid, p_ok boolean, p_detail text, p_error text, p_article_id uuid, p_usage jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_automation() or public.is_admin()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  update public.automation_steps
     set status = case when p_ok then 'ok' else 'failed' end, detail = left(p_detail, 1000), error = left(p_error, 1000),
         article_id = coalesce(p_article_id, article_id), finished_at = now(),
         model         = left(p_usage ->> 'model', 100),
         input_tokens  = coalesce((p_usage ->> 'input')::int, 0),
         output_tokens = coalesce((p_usage ->> 'output')::int, 0),
         web_searches  = coalesce((p_usage ->> 'searches')::int, 0),
         images        = coalesce((p_usage ->> 'images')::int, 0),
         cost_usd      = coalesce((p_usage ->> 'cost')::numeric, 0)
   where id = p_id and status = 'running';
  if coalesce((p_usage ->> 'cost')::numeric, 0) > 0 then perform public.automation_check_budget(); end if;
end;
$$;

-- Same rules as before; it now also stores the SEO suggestions and links the picture to the article.
create or replace function public.automation_create_article(
  p_candidate_id uuid, p_article jsonb, p_sources jsonb, p_verification jsonb, p_image_brief jsonb, p_image_error text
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
  if p_image_error is null and p_article ->> 'featured_image' is null then
    raise exception 'A featured image is required' using errcode = 'P0001';
  end if;

  insert into public.news_articles
    (title, slug, excerpt, content, featured_image, image_alt, image_info, category_id, article_type, seo_title, meta_description, tags, status)
  values (
    p_article ->> 'title', p_article ->> 'slug', p_article ->> 'excerpt', p_article ->> 'content',
    p_article ->> 'featured_image', p_article ->> 'image_alt', nullif(p_article -> 'image_info', 'null'::jsonb),
    c.category_id, p_article ->> 'article_type',
    p_article ->> 'seo_title', p_article ->> 'meta_description',
    array(select jsonb_array_elements_text(coalesce(p_article -> 'tags', '[]'::jsonb))),
    case when p_image_error is null then 'pending_approval' else 'draft' end
  )
  returning id into v_id;

  insert into public.article_sources (article_id, source_name, source_url, source_published_at)
  select v_id, s ->> 'name', s ->> 'url', (s ->> 'published_at')::timestamptz from jsonb_array_elements(p_sources) s;

  update public.news_candidates
     set status = 'drafted', article_id = v_id, drafted_at = now(), verification = p_verification,
         image_brief = p_image_brief, image_error = left(p_image_error, 1000),
         seo = nullif(p_article -> 'seo', 'null'::jsonb),
         progress = null, reason = null, locked_at = null, updated_at = now()
   where id = c.id;
  update public.generated_images set article_id = v_id where candidate_id = c.id and article_id is null;

  if p_image_error is not null then
    insert into public.admin_notifications (kind, title, body, article_id)
    values ('image_failed', 'Picture missing: ' || (p_article ->> 'title'),
            'The article was saved as an incomplete draft. ' || left(p_image_error, 500), v_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pictures
-- ---------------------------------------------------------------------------
create function public.automation_record_image(p_candidate_id uuid, p_article_id uuid, p_image jsonb, p_error text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not (public.is_automation() or public.is_admin()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  insert into public.generated_images (candidate_id, article_id, url, path, alt, info, license_note, status, error)
  values (p_candidate_id, p_article_id, p_image ->> 'url', p_image ->> 'path', left(coalesce(p_image ->> 'alt', ''), 250),
          p_image -> 'info', left(p_image ->> 'license_note', 300),
          case when p_error is null then 'ready' else 'failed' end, left(p_error, 1000))
  returning id into v_id;
  return v_id;
end;
$$;

-- Approves a picture and puts it on its article. A robot draft that was only waiting for a
-- picture moves to Pending Approval. The article itself is never approved here.
create function public.admin_use_image(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i         public.generated_images;
  v_missing boolean;
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  select * into i from public.generated_images where id = p_id for update;
  if not found or i.status = 'failed' then raise exception 'This picture is not available' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.news_articles where id = i.article_id and deleted_at is null) then
    raise exception 'The article of this picture does not exist any more' using errcode = 'P0001';
  end if;
  v_missing := exists (select 1 from public.news_candidates where article_id = i.article_id and image_error is not null);
  update public.news_articles set featured_image = i.url, image_alt = nullif(i.alt, ''), image_info = i.info
   where id = i.article_id and featured_image is distinct from i.url;
  if v_missing then
    update public.news_articles set status = 'pending_approval' where id = i.article_id and status = 'draft';
  end if;
  update public.generated_images set status = 'approved', approved_at = now(), approved_by = (select auth.uid()) where id = i.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduling agent: publishes approved articles at their time (every minute, migration 005)
-- New: it can be switched off, waits longer after each failure (2, 4, 8, 16 minutes),
-- stops after 5 failures, and reports the problem.
-- ---------------------------------------------------------------------------
create or replace function public.publish_due_articles(p_source text default 'cron')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  n_ok       integer := 0;
  n_failed   integer := 0;
  n_affected integer;
begin
  if p_source not in ('cron', 'manual') then
    raise exception 'Invalid source';
  end if;
  if p_source = 'cron' then
    update public.automation_agents set last_seen_at = now() where name = 'scheduling' and enabled;
    if not found then return jsonb_build_object('published', 0, 'failed', 0, 'paused', true, 'ran_at', now()); end if;
  end if;

  for r in
    select a.id, a.title, f.n as failures
    from public.news_articles a
    cross join lateral (
      select count(*)::int as n, max(l.ran_at) as last_at from public.publish_job_log l
      where l.article_id = a.id and not l.success and l.ran_at >= a.updated_at
    ) f
    where a.status = 'scheduled'
      and a.approval_status = 'approved'
      and a.deleted_at is null
      and a.scheduled_at <= now()
      and (p_source = 'manual' or f.n = 0 or (f.n < 5 and f.last_at <= now() - make_interval(mins => (2 ^ f.n)::int)))
    order by a.scheduled_at
    for update of a skip locked
  loop
    begin
      update public.news_articles
         set status = 'published'
       where id = r.id
         and status = 'scheduled'
         and approval_status = 'approved';
      get diagnostics n_affected = row_count;
      if n_affected = 1 then
        n_ok := n_ok + 1;
        insert into public.publish_job_log (article_id, success, trigger_source) values (r.id, true, p_source);
        insert into public.automation_steps (agent, article_id, status, detail, retry_count, finished_at)
        values ('scheduling', r.id, 'ok', 'Published at its scheduled time', r.failures, now());
        update public.admin_notifications set read_at = now() where article_id = r.id and kind = 'publish_failed' and read_at is null;
      end if;
    exception when others then
      n_failed := n_failed + 1;
      insert into public.publish_job_log (article_id, success, error, trigger_source)
      values (r.id, false, left(sqlerrm, 1000), p_source);
      insert into public.automation_steps (agent, article_id, status, error, retry_count, finished_at)
      values ('scheduling', r.id, 'failed', left(sqlerrm, 1000), r.failures, now());
      if not exists (select 1 from public.admin_notifications where article_id = r.id and kind = 'publish_failed' and read_at is null) then
        insert into public.admin_notifications (kind, title, body, article_id)
        values ('publish_failed', 'Not published: ' || r.title,
                left(sqlerrm, 500) || ' It is tried again up to 5 times. Then use "Run scheduler now" or choose a new time.', r.id);
      end if;
    end;
  end loop;

  return jsonb_build_object('published', n_ok, 'failed', n_failed, 'ran_at', now());
end;
$$;

-- ---------------------------------------------------------------------------
-- Monitoring agent: called every 5 minutes by the schedule (migration 015)
-- ---------------------------------------------------------------------------
create function public.automation_monitor()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s        public.automation_settings;
  v_failed integer;
begin
  perform public.automation_free_stuck();
  perform public.automation_check_budget();
  perform public.automation_daily_report();
  update public.automation_agents set last_seen_at = now() where name = 'monitoring' and enabled;
  if not found then return; end if;

  select * into s from public.automation_settings;
  if s.enabled and (now() at time zone 'Asia/Kolkata')::time > least(s.research_time + interval '2 hours', time '23:30')
     and s.research_time < time '21:30'
     and not exists (select 1 from public.automation_runs where task = 'research' and status in ('ok', 'running') and started_at >= public.today_ist()) then
    perform public.notify_once('automation_failed', 'Daily research has not worked today',
      coalesce(public.automation_blocked('research'), 'Look at Failed Jobs, then use "Run research now".'), public.today_ist());
  end if;

  select count(*) into v_failed from public.automation_steps where status = 'failed' and started_at > now() - interval '1 hour';
  if v_failed >= 5 then
    perform public.notify_once('automation_failed', 'Many agent jobs are failing',
      format('%s jobs failed in the last hour. A paid API may be down or its key may be wrong. See Failed Jobs.', v_failed), now() - interval '6 hours');
  end if;
end;
$$;

-- Important notifications that were not sent by email yet. Each one is handed out only once.
create function public.automation_mail_waiting()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_notifications
    where emailed_at is null and created_at > now() - interval '24 hours'
      and kind in ('automation_failed', 'image_failed', 'publish_failed', 'budget_warning', 'budget_reached', 'daily_report')
  );
$$;
create function public.automation_take_mail()
returns table (id uuid, title text, body text, article_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  return query
  update public.admin_notifications n set emailed_at = now()
   where n.emailed_at is null and n.created_at > now() - interval '24 hours'
     and n.kind in ('automation_failed', 'image_failed', 'publish_failed', 'budget_warning', 'budget_reached', 'daily_report')
  returning n.id, n.title, n.body, n.article_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Usage report for the dashboard
-- ---------------------------------------------------------------------------
create function public.admin_automation_usage(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := public.today_ist() - make_interval(days => least(greatest(p_days, 1), 366) - 1);
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  return jsonb_build_object(
    'today', public.automation_spent(public.today_ist()),
    'month', public.automation_spent(public.month_ist()),
    'total', public.automation_spent(v_from),
    'days', (
      select jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'), 'cost', coalesce(s.cost, 0)) order by d.day)
      from generate_series((v_from at time zone 'Asia/Kolkata')::date::timestamp, (now() at time zone 'Asia/Kolkata')::date::timestamp, interval '1 day') d(day)
      left join (select (started_at at time zone 'Asia/Kolkata')::date as day, sum(cost_usd) as cost
                   from public.automation_steps where started_at >= v_from group by 1) s on s.day = d.day::date
    ),
    'agents', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.cost desc, a.agent) from (
        select agent, count(*) as jobs, count(*) filter (where status = 'failed') as failed, sum(cost_usd) as cost,
               sum(input_tokens) as input, sum(output_tokens) as output, sum(web_searches) as searches, sum(images) as images
          from public.automation_steps where started_at >= v_from group by agent) a
    ), '[]'::jsonb),
    'stories', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.last_at desc) from (
        select c.id, c.headline, c.status, c.article_id, sum(s.cost_usd) as cost, max(s.started_at) as last_at
          from public.automation_steps s join public.news_candidates c on c.id = s.candidate_id
         where s.started_at >= v_from group by c.id
        having sum(s.cost_usd) > 0 order by max(s.started_at) desc limit 25) t
    ), '[]'::jsonb)
  );
end;
$$;

-- ---- grants ---------------------------------------------------------------------
revoke execute on function
  public.notify_once(text, text, text, timestamptz), public.month_ist(), public.automation_spent(timestamptz),
  public.automation_check_budget(), public.automation_blocked(text), public.automation_due(text), public.automation_free_stuck(),
  public.automation_monitor(), public.automation_mail_waiting(), public.image_in_use(text),
  public.protect_used_image(), public.approve_article_image()
  from public, anon, authenticated;
revoke execute on function
  public.automation_block_reason(text),
  public.automation_step_finish(uuid, boolean, text, text, uuid, jsonb),
  public.automation_record_image(uuid, uuid, jsonb, text),
  public.admin_use_image(uuid),
  public.automation_take_mail(),
  public.admin_automation_usage(integer)
  from public, anon;
grant execute on function
  public.automation_block_reason(text),
  public.automation_step_finish(uuid, boolean, text, text, uuid, jsonb),
  public.automation_record_image(uuid, uuid, jsonb, text),
  public.admin_use_image(uuid),
  public.automation_take_mail(),
  public.admin_automation_usage(integer)
  to authenticated;
