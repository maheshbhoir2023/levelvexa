-- =============================================================================
-- LevelVexa · Phase 2 · 005 · Run the publish job every minute with pg_cron
-- pg_cron runs inside Supabase's Postgres, so publishing never depends on a browser
-- or on the website being open. (Enable "pg_cron" under Database → Extensions first
-- if this migration reports that the extension is unavailable.)
-- =============================================================================

create extension if not exists pg_cron;

-- cron.schedule with an existing job name updates that job, so re-running is safe.
select cron.schedule(
  'levelvexa-publish-due-articles',
  '* * * * *',
  $$select public.publish_due_articles('cron')$$
);

-- Keep the publish log small: delete successful entries older than 90 days, nightly (UTC).
select cron.schedule(
  'levelvexa-prune-publish-log',
  '30 21 * * *',
  $$delete from public.publish_job_log where success and ran_at < now() - interval '90 days'$$
);
