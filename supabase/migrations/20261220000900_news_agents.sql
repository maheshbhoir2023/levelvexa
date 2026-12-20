-- =============================================================================
-- LevelVexa · Phase 3 · 009 · News agents, logs, reviews and reports
-- Builds on 007. The robot still has no way to approve, schedule or publish.
-- =============================================================================

-- ---- settings and sources ---------------------------------------------------
alter table public.automation_settings alter column daily_limit set default 10;
update public.automation_settings set daily_limit = 10 where daily_limit = 3; -- the old default

alter table public.trusted_sources
  add column feed_url text check (feed_url is null or (feed_url ~* '^https://' and char_length(feed_url) <= 500));
comment on column public.trusted_sources.feed_url is 'Optional RSS/Atom feed. Only add feeds whose terms allow this use.';
update public.trusted_sources set feed_url = 'https://news.xbox.com/en-us/feed/' where domain = 'news.xbox.com';
update public.trusted_sources set feed_url = 'https://blog.playstation.com/feed/' where domain = 'blog.playstation.com';

-- ---- article tags -------------------------------------------------------------
alter table public.news_articles
  add column tags text[] not null default '{}' check (cardinality(tags) <= 10);

create or replace view public.published_articles
with (security_invoker = false) as
select
  a.id, a.title, a.slug, a.excerpt, a.content, a.featured_image, a.article_type, a.seo_title,
  a.meta_description, a.published_at, a.updated_at,
  c.slug as category_slug,
  c.name as category_name,
  coalesce(nullif(p.display_name, ''), 'LevelVexa Desk') as author_name,
  greatest(1, round(
    coalesce(array_length(regexp_split_to_array(btrim(regexp_replace(a.content, '<[^>]*>', ' ', 'g')), '\s+'), 1), 0) / 200.0
  ))::int as reading_minutes,
  a.tags
from public.news_articles a
join public.game_categories c on c.id = a.category_id
left join public.profiles p on p.id = a.author_id
where a.status = 'published'
  and a.published_at <= now()
  and a.deleted_at is null;

-- ---- candidates ---------------------------------------------------------------
alter table public.news_candidates
  add column source_name  text check (char_length(source_name) <= 120),
  add column published_on date,                                -- null when the source gives no date; never guessed
  add column queued_at    timestamptz not null default now(),
  add column duplicate_of text check (char_length(duplicate_of) <= 300),
  add column progress     jsonb,                               -- finished steps, so a retry does not pay for them again
  add column image_brief  jsonb,
  add column image_error  text check (char_length(image_error) <= 1000);
comment on column public.news_candidates.created_at is 'Discovery date';

alter table public.news_candidates drop constraint news_candidates_status_check;
alter table public.news_candidates add constraint news_candidates_status_check
  check (status in ('queued', 'processing', 'drafted', 'duplicate', 'needs_review', 'rejected', 'failed', 'expired'));

-- ---- logs: one row for each step of each agent ------------------------------------
create table public.automation_steps (
  id           uuid primary key default gen_random_uuid(),     -- Job ID
  run_id       uuid references public.automation_runs (id) on delete cascade,
  agent        text not null check (agent in ('research', 'verification', 'writing', 'image', 'duplicate', 'approval')),
  candidate_id uuid references public.news_candidates (id) on delete set null,
  article_id   uuid references public.news_articles (id) on delete set null,
  status       text not null default 'running' check (status in ('running', 'ok', 'failed')),
  detail       text check (char_length(detail) <= 1000),
  error        text check (char_length(error) <= 1000),
  retry_count  integer not null default 0,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index automation_steps_started_idx   on public.automation_steps (started_at desc);
create index automation_steps_run_idx       on public.automation_steps (run_id);
create index automation_steps_candidate_idx on public.automation_steps (candidate_id);
create index automation_steps_article_idx   on public.automation_steps (article_id);

alter table public.automation_steps enable row level security;
revoke all on public.automation_steps from anon;
revoke insert, update, delete on public.automation_steps from authenticated;
create policy "Admins read automation logs" on public.automation_steps for select to authenticated
  using ((select public.is_admin()));

-- ---- notifications ---------------------------------------------------------------
alter table public.admin_notifications drop constraint admin_notifications_kind_check;
alter table public.admin_notifications add constraint admin_notifications_kind_check check (kind in (
  'approval_needed', 'automation_failed', 'research_completed', 'daily_report',
  'image_failed', 'verification_failed', 'duplicate_detected'
));

create or replace function public.notify_candidate_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.status = old.status then return new; end if;
  end if;
  if new.status = 'duplicate' then
    insert into public.admin_notifications (kind, title, body) values ('duplicate_detected', 'Duplicate skipped: ' || new.headline, new.reason);
  elsif new.status = 'needs_review' then
    insert into public.admin_notifications (kind, title, body) values ('verification_failed', 'Needs review: ' || new.headline, new.reason);
  end if;
  return new;
end;
$$;
create trigger news_candidates_notify_insert after insert on public.news_candidates
  for each row execute function public.notify_candidate_result();
create trigger news_candidates_notify_update after update on public.news_candidates
  for each row execute function public.notify_candidate_result();

-- A new picture on the article solves the image problem.
create or replace function public.clear_image_error()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.news_candidates set image_error = null where article_id = new.id and image_error is not null;
  update public.admin_notifications set read_at = now() where article_id = new.id and kind = 'image_failed' and read_at is null;
  return new;
end;
$$;
create trigger news_articles_image_added after update on public.news_articles
  for each row when (old.featured_image is null and new.featured_image is not null)
  execute function public.clear_image_error();
revoke execute on function public.notify_candidate_result(), public.clear_image_error() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Robot functions
-- ---------------------------------------------------------------------------
create or replace function public.today_ist()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' $$;

create or replace function public.automation_has_work()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.automation_slots_left() > 0 and exists (
    select 1 from public.news_candidates
    where attempts < 3 and queued_at > now() - interval '48 hours'
      and (status = 'queued' or (status = 'processing' and locked_at <= now() - interval '15 minutes'))
  );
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

  update public.automation_runs
     set status = 'failed', error = 'The run stopped before it finished (timeout or server restart).', finished_at = now()
   where status = 'running' and started_at < now() - interval '15 minutes';
  update public.automation_steps
     set status = 'failed', error = 'The step stopped before it finished (timeout or server restart).', finished_at = now()
   where status = 'running' and started_at < now() - interval '15 minutes';

  if p_trigger = 'cron' then
    if not (select enabled from public.automation_settings) then return null; end if;
    if p_task = 'research' and exists (
      select 1 from public.automation_runs where task = 'research' and status = 'ok' and started_at >= public.today_ist()
    ) then return null; end if;
  end if;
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

-- One report a day, once nothing is left to write. Explains a shortfall.
create or replace function public.automation_daily_report()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target integer;
  v_made   integer;
  s        record;
begin
  if public.automation_has_work()
     or exists (select 1 from public.admin_notifications where kind = 'daily_report' and created_at >= public.today_ist())
     or not exists (select 1 from public.automation_runs where task = 'research' and status = 'ok' and started_at >= public.today_ist())
  then return; end if;

  select daily_limit into v_target from public.automation_settings;
  select count(*) into v_made from public.news_candidates where drafted_at >= public.today_ist();
  select count(*) as found,
         count(*) filter (where status = 'duplicate')    as duplicates,
         count(*) filter (where status = 'needs_review') as review,
         count(*) filter (where status in ('rejected', 'expired')) as rejected,
         count(*) filter (where status = 'failed')       as failed
    into s from public.news_candidates where queued_at >= public.today_ist();

  insert into public.admin_notifications (kind, title, body) values (
    'daily_report',
    format('Today''s news: %s of %s articles written', v_made, v_target),
    case when v_made >= v_target then 'The daily target was reached.'
    else format('Fewer than planned, because only confirmed news is used. Stories found: %s. Duplicates: %s. Not confirmed: %s. Too old or unsuitable: %s. Failed: %s.',
                s.found, s.duplicates, s.review, s.rejected, s.failed) end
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
         finished_at = now()
   where id = p_id and status = 'running'
  returning task into v_task;

  if p_ok and v_task = 'research' then
    insert into public.admin_notifications (kind, title, body) values ('research_completed', 'News research finished', left(p_summary, 1000));
  end if;
  if v_task is not null then perform public.automation_daily_report(); end if;
end;
$$;

-- Logs can be written by the robot, and by an admin who retries a picture.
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
  insert into public.automation_steps (run_id, agent, candidate_id, article_id, retry_count)
  values (p_run_id, p_agent, p_candidate_id, p_article_id, greatest(0, p_retry))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.automation_step_finish(p_id uuid, p_ok boolean, p_detail text, p_error text, p_article_id uuid)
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
         article_id = coalesce(p_article_id, article_id), finished_at = now()
   where id = p_id and status = 'running';
end;
$$;

-- Saves a story: queued for writing, or as a recorded duplicate. False if this page is already known.
drop function public.automation_add_candidate(text, text, uuid, text, text);
create function public.automation_add_candidate(
  p_headline text, p_summary text, p_category_id uuid, p_source_url text, p_source_key text,
  p_source_name text, p_published_on date, p_duplicate_of text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  insert into public.news_candidates
    (headline, summary, category_id, source_url, source_key, source_name, published_on, status, duplicate_of, reason)
  values (
    left(p_headline, 300), left(p_summary, 2000), p_category_id, p_source_url, p_source_key, left(p_source_name, 120), p_published_on,
    case when p_duplicate_of is null then 'queued' else 'duplicate' end, left(p_duplicate_of, 300),
    case when p_duplicate_of is null then null else 'Same story as "' || left(p_duplicate_of, 300) || '"' end
  )
  on conflict (source_key) do nothing;
  return found;
end;
$$;

create or replace function public.automation_claim_candidate()
returns setof public.news_candidates
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  perform 1 from public.automation_settings for update;

  update public.news_candidates
     set status = 'expired', reason = 'Not used within 48 hours', updated_at = now()
   where status = 'queued' and queued_at <= now() - interval '48 hours';
  update public.news_candidates
     set status = 'failed', reason = coalesce(reason, 'Gave up after 3 attempts'), locked_at = null, updated_at = now()
   where status = 'processing' and attempts >= 3 and locked_at <= now() - interval '15 minutes';

  if not public.automation_has_work() then return; end if;

  return query
  update public.news_candidates c
     set status = 'processing', attempts = c.attempts + 1, locked_at = now(), updated_at = now()
   where c.id = (
     select n.id from public.news_candidates n
     where n.attempts < 3 and n.queued_at > now() - interval '48 hours'
       and (n.status = 'queued' or (n.status = 'processing' and n.locked_at <= now() - interval '15 minutes'))
     order by n.attempts, n.queued_at, n.created_at
     limit 1
     for update skip locked
   )
  returning c.*;
end;
$$;

create function public.automation_save_progress(p_id uuid, p_progress jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  update public.news_candidates set progress = p_progress, locked_at = now(), updated_at = now()
   where id = p_id and status = 'processing';
end;
$$;

drop function public.automation_close_candidate(uuid, text, text, jsonb);
create function public.automation_close_candidate(p_id uuid, p_status text, p_reason text, p_verification jsonb, p_duplicate_of text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  if p_status not in ('queued', 'duplicate', 'needs_review', 'rejected') then
    raise exception 'Invalid candidate status' using errcode = 'P0001';
  end if;
  update public.news_candidates
     set status = case when p_status = 'queued' and attempts >= 3 then 'failed' else p_status end,
         reason = left(p_reason, 1000), verification = coalesce(p_verification, verification),
         duplicate_of = left(p_duplicate_of, 300), locked_at = null, updated_at = now()
   where id = p_id and status = 'processing';
end;
$$;

-- With a picture: 'pending_approval'. Without one (p_image_error set): an incomplete 'draft'.
drop function public.automation_create_article(uuid, jsonb, jsonb, jsonb);
create function public.automation_create_article(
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
    (title, slug, excerpt, content, featured_image, category_id, article_type, seo_title, meta_description, tags, status)
  values (
    p_article ->> 'title', p_article ->> 'slug', p_article ->> 'excerpt', p_article ->> 'content',
    p_article ->> 'featured_image', c.category_id, p_article ->> 'article_type',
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
         progress = null, reason = null, locked_at = null, updated_at = now()
   where id = c.id;

  if p_image_error is not null then
    insert into public.admin_notifications (kind, title, body, article_id)
    values ('image_failed', 'Picture missing: ' || (p_article ->> 'title'),
            'The article was saved as an incomplete draft. ' || left(p_image_error, 500), v_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin controls
-- ---------------------------------------------------------------------------
create function public.admin_requeue_candidate(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  update public.news_candidates
     set status = 'queued', attempts = 0, queued_at = now(), reason = null, locked_at = null, updated_at = now(),
         progress = case when status = 'needs_review' then null else progress end -- check the sources again
   where id = p_id and status in ('failed', 'needs_review', 'expired');
  return found;
end;
$$;

create function public.admin_dismiss_candidate(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  update public.news_candidates
     set status = 'rejected', reason = 'Dismissed by an admin. ' || coalesce(reason, ''), locked_at = null, updated_at = now()
   where id = p_id and status in ('queued', 'failed', 'needs_review', 'expired');
  return found;
end;
$$;

-- ---- grants ---------------------------------------------------------------------
revoke execute on function public.automation_daily_report(), public.today_ist() from public, anon, authenticated;
revoke execute on function
  public.automation_step_start(uuid, text, uuid, uuid, integer),
  public.automation_step_finish(uuid, boolean, text, text, uuid),
  public.automation_add_candidate(text, text, uuid, text, text, text, date, text),
  public.automation_save_progress(uuid, jsonb),
  public.automation_close_candidate(uuid, text, text, jsonb, text),
  public.automation_create_article(uuid, jsonb, jsonb, jsonb, jsonb, text),
  public.admin_requeue_candidate(uuid),
  public.admin_dismiss_candidate(uuid)
  from public, anon;
grant execute on function
  public.automation_step_start(uuid, text, uuid, uuid, integer),
  public.automation_step_finish(uuid, boolean, text, text, uuid),
  public.automation_add_candidate(text, text, uuid, text, text, text, date, text),
  public.automation_save_progress(uuid, jsonb),
  public.automation_close_candidate(uuid, text, text, jsonb, text),
  public.automation_create_article(uuid, jsonb, jsonb, jsonb, jsonb, text),
  public.admin_requeue_candidate(uuid),
  public.admin_dismiss_candidate(uuid)
  to authenticated;
