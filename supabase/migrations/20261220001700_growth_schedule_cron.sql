-- =============================================================================
-- LevelVexa · Phase 6 · 017 · Schedule for growth, social media and newsletter (pg_cron)
-- Run after 015 and 016, once the website is online. It uses the function automation_ping
-- and the two Vault secrets of 015 (see docs/NEWS_AUTOMATION.md).
-- =============================================================================

create or replace function public.growth_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.social_free_stuck();
  if public.growth_due('growth')     then perform public.automation_ping('growth');     end if;
  if public.growth_due('social')     then perform public.automation_ping('social');     end if;
  if public.growth_due('newsletter') then perform public.automation_ping('newsletter'); end if;
end;
$$;
revoke execute on function public.growth_tick() from public, anon, authenticated;

select cron.schedule('levelvexa-growth', '2-59/5 * * * *', $$select public.growth_tick()$$);
