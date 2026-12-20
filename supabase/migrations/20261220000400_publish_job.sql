-- =============================================================================
-- LevelVexa · Phase 2 · 004 · Scheduled publishing (server-side, no browser timers)
--
-- publish_due_articles() publishes approved articles whose scheduled time has passed.
--  * FOR UPDATE SKIP LOCKED + "where status = 'scheduled'" => an article can never be
--    published twice, even if two runs overlap.
--  * Each article runs in its own sub-transaction: one failure does not block others.
--  * Failures are written to publish_job_log; the article stays 'scheduled', so the next
--    run retries it automatically (safe retry). Admins can also trigger a run manually.
-- =============================================================================

create table public.publish_job_log (
  id             bigint generated always as identity primary key,
  article_id     uuid references public.news_articles (id) on delete cascade,
  ran_at         timestamptz not null default now(),
  success        boolean not null,
  error          text,
  trigger_source text not null default 'cron' check (trigger_source in ('cron', 'manual'))
);
create index publish_job_log_ran_at_idx  on public.publish_job_log (ran_at desc);
create index publish_job_log_article_idx on public.publish_job_log (article_id);

alter table public.publish_job_log enable row level security;

create policy "Admins read the publish log"
  on public.publish_job_log for select to authenticated
  using ((select public.is_admin()));

revoke all on public.publish_job_log from anon;
revoke insert, update, delete on public.publish_job_log from authenticated;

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

  for r in
    select id
    from public.news_articles
    where status = 'scheduled'
      and approval_status = 'approved'
      and deleted_at is null
      and scheduled_at <= now()
    order by scheduled_at
    for update skip locked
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
      end if;
    exception when others then
      n_failed := n_failed + 1;
      insert into public.publish_job_log (article_id, success, error, trigger_source)
      values (r.id, false, left(sqlerrm, 1000), p_source);
    end;
  end loop;

  return jsonb_build_object('published', n_ok, 'failed', n_failed, 'ran_at', now());
end;
$$;

-- Only the database itself (pg_cron, SQL editor) may call the raw job.
revoke execute on function public.publish_due_articles(text) from public, anon, authenticated;

-- Admin-triggered run ("Run scheduler now" / retry button in the dashboard).
create or replace function public.admin_run_publish_job()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return public.publish_due_articles('manual');
end;
$$;

revoke execute on function public.admin_run_publish_job() from public, anon;
grant execute on function public.admin_run_publish_job() to authenticated;
