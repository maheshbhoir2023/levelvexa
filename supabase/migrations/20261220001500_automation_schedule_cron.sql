-- =============================================================================
-- LevelVexa · Phase 5 · 015 · Schedule with editable times (pg_cron + pg_net)
-- Run after 005 and 014, once the website is online. It replaces 008 and 010, which can be skipped.
-- It uses two Vault secrets, see docs/NEWS_AUTOMATION.md.
--
-- One job runs every 5 minutes inside the database. It reads the times from the admin
-- settings, so changing the schedule needs no SQL. It replaces the fixed 8:00 AM job.
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.automation_ping(p_task text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'levelvexa_site_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'levelvexa_automation_secret';
  if v_url is null or v_secret is null then return; end if;

  perform net.http_post(
    url     := rtrim(v_url, '/') || '/api/automation/run',
    body    := jsonb_build_object('task', p_task),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 15000
  );
end;
$$;

create or replace function public.automation_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.automation_monitor();
  if public.automation_due('research') then perform public.automation_ping('research'); end if;
  if public.automation_due('process')  then perform public.automation_ping('process');  end if;
  if public.automation_mail_waiting()  then perform public.automation_ping('email');    end if;
end;
$$;
revoke execute on function public.automation_ping(text), public.automation_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('levelvexa-news-research', 'levelvexa-news-process');
select cron.schedule('levelvexa-automation', '*/5 * * * *', $$select public.automation_tick()$$);
