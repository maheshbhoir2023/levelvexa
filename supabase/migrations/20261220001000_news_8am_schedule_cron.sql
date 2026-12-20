-- =============================================================================
-- LevelVexa · Phase 3 · 010 · Daily research at 8:00 AM IST
-- Replaces the research time of migration 008 (same job name). Run 008 first.
-- 9:00 and 10:00 IST are retries: they do nothing if research already worked that day.
-- Cron times are UTC: 02:30 UTC = 8:00 AM IST.
-- =============================================================================
select cron.schedule('levelvexa-news-research', '30 2,3,4 * * *', $$select public.automation_ping('research')$$);
