-- =============================================================================
-- LevelVexa · Phase 4 · 013 · Store schedule (pg_cron + pg_net)
-- Run this after the website is online. It uses the same two Vault secrets as the news schedule:
--   select vault.create_secret('https://your-domain.com', 'levelvexa_site_url');
--   select vault.create_secret('<same value as CRON_SECRET>', 'levelvexa_automation_secret');
-- Skip these two lines if you already stored them for the news automation.
-- =============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.store_price_ping()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  -- nothing to do until an API store is approved and has products
  if not exists (
    select 1 from public.affiliate_products p join public.affiliate_stores s on s.id = p.store_id
    where p.external_id is not null and s.is_active and s.price_policy = 'api_only' and s.affiliate_program_status = 'approved'
  ) then return; end if;
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'levelvexa_site_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'levelvexa_automation_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url     := rtrim(v_url, '/') || '/api/store/prices',
    body    := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 15000
  );
end;
$$;
revoke execute on function public.store_price_ping() from public, anon, authenticated;

-- Every hour. The website updates only prices that were last checked more than 6 hours ago.
select cron.schedule('levelvexa-store-prices', '15 * * * *', $$select public.store_price_ping()$$);
-- Once a day: delete click records older than 13 months.
select cron.schedule('levelvexa-store-cleanup', '40 20 * * *', $$select public.store_delete_old_clicks()$$);
