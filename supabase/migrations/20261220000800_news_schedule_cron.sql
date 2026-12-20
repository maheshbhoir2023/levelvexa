-- =============================================================================
-- LevelVexa · Phase 3 · 008 · Daily news schedule (pg_cron + pg_net)
--
-- The database calls the website; the website answers at once and does the work.
-- Run this after the site is deployed, then store two secrets in the SQL Editor:
--
--   select vault.create_secret('https://your-domain.com', 'levelvexa_site_url');
--   select vault.create_secret('<same value as AUTOMATION_SECRET>', 'levelvexa_automation_secret');
--
-- Until both exist, or while automation is switched off in the admin, nothing is called.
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
  if not (select enabled from public.automation_settings) then return; end if;
  if p_task = 'process' and not public.automation_has_work() then return; end if;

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
revoke execute on function public.automation_ping(text) from public, anon, authenticated;

-- 06:00 IST every day; 07:00 IST is a retry that does nothing if the first run worked. (Cron times are UTC.)
select cron.schedule('levelvexa-news-research', '30 0,1 * * *', $$select public.automation_ping('research')$$);

-- Every 5 minutes: write the next queued story, only when there is one and the daily limit allows it.
select cron.schedule('levelvexa-news-process', '*/5 * * * *', $$select public.automation_ping('process')$$);
