-- =============================================================================
-- LevelVexa · Phase 6 · 016 · SEO, social media, newsletter, advertisements, growth
-- Run after 014. It reuses the settings, logs, budget and notifications of Phases 3 and 5.
--
-- Rules enforced here, not only on the website:
--   * a social post or a newsletter goes out only after an admin approved exactly this text
--   * a newsletter goes only to people who confirmed their address and chose this kind of email
--   * visitors can never read subscribers, revenue, reports or drafts
-- =============================================================================

-- ---- settings (one row, shared with the news automation) ---------------------------
alter table public.automation_settings
  add column growth_enabled     boolean  not null default true,
  add column growth_time        time     not null default '07:30',
  add column social_drafts      boolean  not null default true,
  add column newsletter_drafts  boolean  not null default true,
  add column newsletter_weekday smallint not null default 5 check (newsletter_weekday between 1 and 7), -- 1 = Monday
  add column newsletter_time    time     not null default '18:00',
  add column newsletter_address text     check (char_length(newsletter_address) <= 300),               -- postal address in every email
  add column ads_enabled        boolean  not null default false;

-- ---- logs and notifications -----------------------------------------------------------
alter table public.automation_runs drop constraint automation_runs_task_check;
alter table public.automation_runs add constraint automation_runs_task_check
  check (task in ('research', 'process', 'growth', 'social', 'newsletter'));
alter table public.automation_steps drop constraint automation_steps_agent_check;
alter table public.automation_steps add constraint automation_steps_agent_check check (agent in (
  'research', 'verification', 'writing', 'seo', 'image', 'duplicate', 'approval', 'scheduling', 'monitoring',
  'growth', 'social', 'newsletter'));
alter table public.admin_notifications drop constraint admin_notifications_kind_check;
alter table public.admin_notifications add constraint admin_notifications_kind_check check (kind in (
  'approval_needed', 'automation_failed', 'research_completed', 'daily_report',
  'image_failed', 'verification_failed', 'duplicate_detected',
  'publish_failed', 'budget_warning', 'budget_reached',
  'growth_report', 'social_ready', 'social_failed', 'newsletter_ready', 'newsletter_failed'));

create function public.assert_growth()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_automation()) then raise exception 'Not authorized' using errcode = '42501'; end if;
end;
$$;

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;

-- ---------------------------------------------------------------------------
-- Campaigns and income
-- ---------------------------------------------------------------------------
create table public.marketing_campaigns (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 3 and 150),
  kind         text not null check (kind in ('sponsorship', 'social', 'newsletter', 'partnership', 'other')),
  partner      text check (char_length(partner) <= 150),
  utm_campaign text not null unique check (utm_campaign ~ '^[a-z0-9]+([-_][a-z0-9]+)*$' and char_length(utm_campaign) <= 80),
  notes        text check (char_length(notes) <= 2000),
  status       text not null default 'draft' check (status in ('draft', 'approved', 'finished', 'cancelled')),
  starts_on    date,
  ends_on      date,
  approved_by  uuid references public.profiles (id) on delete set null,
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint marketing_campaigns_dates_chk check (ends_on >= starts_on)
);
create index marketing_campaigns_approver_idx on public.marketing_campaigns (approved_by);

create function public.marketing_campaigns_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    if not public.is_admin() then raise exception 'Only an admin can approve a campaign' using errcode = '42501'; end if;
    new.approved_by := (select auth.uid());
    new.approved_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger marketing_campaigns_before_write before insert or update on public.marketing_campaigns
  for each row execute function public.marketing_campaigns_check();

-- Money that was really received. Affiliate commissions stay in affiliate_conversion_reports.
create table public.revenue_entries (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('sponsorship', 'adsense', 'other')),
  amount      numeric(12,2) not null check (amount > 0),
  currency    text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  received_on date not null check (received_on >= '2020-01-01'),
  reference   text not null check (char_length(reference) between 3 and 200), -- invoice or payment number: the proof
  campaign_id uuid references public.marketing_campaigns (id) on delete set null,
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (kind, reference)
);
create index revenue_entries_date_idx     on public.revenue_entries (received_on desc);
create index revenue_entries_campaign_idx on public.revenue_entries (campaign_id);
create index revenue_entries_creator_idx  on public.revenue_entries (created_by);
create trigger revenue_entries_touch before update on public.revenue_entries for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Social media
-- ---------------------------------------------------------------------------
create table public.social_media_accounts (
  platform    text primary key check (platform in ('instagram', 'facebook', 'youtube', 'x', 'pinterest')),
  handle      text check (char_length(handle) <= 100),
  profile_url text check (profile_url ~ '^https://' and char_length(profile_url) <= 300),
  enabled     boolean not null default true,   -- prepare posts for this platform
  use_api     boolean not null default false,  -- approved posts are sent by the official API. Keys stay in the server settings.
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint social_media_accounts_api_chk check (not (platform = 'youtube' and use_api))
);
insert into public.social_media_accounts (platform) values ('instagram'), ('facebook'), ('youtube'), ('x'), ('pinterest');
create trigger social_media_accounts_touch before update on public.social_media_accounts for each row execute function public.touch_updated_at();

create table public.social_media_posts (
  id            uuid primary key default gen_random_uuid(),
  platform      text not null references public.social_media_accounts (platform),
  article_id    uuid not null references public.news_articles (id) on delete cascade,
  campaign_id   uuid references public.marketing_campaigns (id) on delete set null,
  title         text not null default '' check (char_length(title) <= 150),  -- YouTube and Pinterest
  body          text not null check (char_length(body) between 1 and 5000),  -- caption, post or description
  script        text check (char_length(script) <= 5000),                    -- YouTube Shorts
  hashtags      text[] not null default '{}' check (cardinality(hashtags) <= 15),
  image_concept text check (char_length(image_concept) <= 1000),
  link_url      text not null check (link_url ~ '^https?://' and char_length(link_url) <= 500),
  written_by    text not null default 'admin' check (written_by in ('ai', 'template', 'admin')),
  status        text not null default 'draft' check (status in ('draft', 'approved', 'publishing', 'published', 'failed', 'rejected')),
  scheduled_at  timestamptz,
  approved_by   uuid references public.profiles (id) on delete set null,
  approved_at   timestamptz,
  attempts      smallint not null default 0,
  next_try_at   timestamptz,
  claimed_at    timestamptz,
  error         text check (char_length(error) <= 1000),
  published_at  timestamptz,
  published_via text check (published_via in ('api', 'manual')),
  external_id   text check (char_length(external_id) <= 200),
  external_url  text check (external_url ~ '^https://' and char_length(external_url) <= 500),
  metrics       jsonb,
  metrics_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- One post per article and platform, so nothing is published twice
create unique index social_media_posts_once     on public.social_media_posts (article_id, platform) where status <> 'rejected';
create index social_media_posts_status_idx      on public.social_media_posts (status, scheduled_at);
create index social_media_posts_published_idx   on public.social_media_posts (published_at desc);
create index social_media_posts_campaign_idx    on public.social_media_posts (campaign_id);
create index social_media_posts_approver_idx    on public.social_media_posts (approved_by);
create index social_media_posts_platform_idx    on public.social_media_posts (platform);

create function public.article_is_public(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.news_articles where id = p_id and status = 'published' and approval_status = 'approved' and deleted_at is null);
$$;

create function public.social_media_posts_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'A new post starts as a draft' using errcode = 'P0001'; end if;
    if not public.article_is_public(new.article_id) then raise exception 'Posts are possible only for published articles' using errcode = 'P0001'; end if;
    return new;
  end if;

  v_changed := (new.title, new.body, new.script, new.hashtags, new.image_concept, new.link_url, new.article_id, new.platform)
    is distinct from (old.title, old.body, old.script, old.hashtags, old.image_concept, old.link_url, old.article_id, old.platform);
  if v_changed and old.status in ('publishing', 'published') then
    raise exception 'A published post cannot be changed here' using errcode = 'P0001';
  end if;
  -- An approval belongs to one exact text
  if v_changed and new.status in ('approved', 'failed') and old.status = new.status then new.status := 'draft'; end if;

  if new.status <> old.status then
    if old.status = 'published' then raise exception 'This post is already published' using errcode = 'P0001'; end if;
    if old.status = 'publishing' and public.is_admin() then raise exception 'This post is being published now' using errcode = 'P0001'; end if;
    if new.status = 'approved' then
      if public.is_admin() then
        if not public.article_is_public(new.article_id) then raise exception 'The article is not published' using errcode = 'P0001'; end if;
        new.approved_by := (select auth.uid());
        new.approved_at := now();
        new.attempts := 0;
        new.next_try_at := null;
        new.error := null;
      elsif old.status <> 'publishing' then -- the robot may only put a post back that was already approved
        raise exception 'Only an admin can approve a post' using errcode = '42501';
      end if;
    elsif new.status = 'publishing' then
      if old.status <> 'approved' or not public.is_automation() then raise exception 'Not allowed' using errcode = '42501'; end if;
    elsif new.status = 'published' then
      if new.approved_at is null or old.status not in ('approved', 'failed', 'publishing') then
        raise exception 'Approve the post first' using errcode = 'P0001';
      end if;
      if old.status = 'publishing' then
        new.published_via := 'api';
      else
        if new.external_url is null then raise exception 'Add the link to the published post' using errcode = 'P0001'; end if;
        new.published_via := 'manual';
      end if;
      new.published_at := now();
      new.error := null;
    elsif new.status in ('draft', 'rejected') then
      new.approved_by := null;
      new.approved_at := null;
      new.scheduled_at := null;
    end if;
  end if;
  return new;
end;
$$;
create trigger social_media_posts_before_write before insert or update on public.social_media_posts
  for each row execute function public.social_media_posts_check();

-- Saves the prepared texts. Platforms that are switched off or already have a post are skipped.
create function public.social_add_drafts(p_article_id uuid, p_posts jsonb, p_written_by text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  perform public.assert_growth();
  insert into public.social_media_posts (platform, article_id, title, body, script, hashtags, image_concept, link_url, written_by)
  select p ->> 'platform', p_article_id, left(coalesce(p ->> 'title', ''), 150), p ->> 'body', p ->> 'script',
         array(select jsonb_array_elements_text(coalesce(p -> 'hashtags', '[]'::jsonb))), p ->> 'image_concept', p ->> 'link_url', p_written_by
    from jsonb_array_elements(p_posts) p
    join public.social_media_accounts a on a.platform = p ->> 'platform' and a.enabled
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- A post whose result is unknown is never sent again by itself: it could appear twice.
create function public.social_free_stuck()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.social_media_posts
     set status = 'failed', error = 'The connection stopped while publishing. Look at the platform first: the post may be online already.'
   where status = 'publishing' and claimed_at < now() - interval '15 minutes';
$$;

create function public.social_due_posts()
returns setof public.social_media_posts
language sql
stable
security definer
set search_path = ''
as $$
  select p.* from public.social_media_posts p join public.social_media_accounts a using (platform)
   where p.status = 'approved' and a.enabled and a.use_api
     and coalesce(p.scheduled_at, now()) <= now() and coalesce(p.next_try_at, now()) <= now()
     and public.article_is_public(p.article_id)
   order by coalesce(p.scheduled_at, p.approved_at);
$$;

create function public.social_claim()
returns table (id uuid, platform text, title text, body text, hashtags text[], link_url text, slug text, featured_image text, image_alt text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_automation();
  perform public.social_free_stuck();
  select d.id into v_id from public.social_due_posts() d limit 1;
  update public.social_media_posts p set status = 'publishing', claimed_at = now(), attempts = p.attempts + 1
   where p.id = v_id and p.status = 'approved';
  if not found then return; end if;
  return query
    select p.id, p.platform, p.title, p.body, p.hashtags, p.link_url, a.slug, a.featured_image, a.image_alt
      from public.social_media_posts p join public.news_articles a on a.id = p.article_id where p.id = v_id;
end;
$$;

-- p_outcome: published | retry (certainly not posted, for example a rate limit) | failed
create function public.social_finish(p_id uuid, p_outcome text, p_external_id text, p_external_url text, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.social_media_posts;
begin
  perform public.assert_automation();
  select * into p from public.social_media_posts where id = p_id and status = 'publishing' for update;
  if not found then return; end if;
  if p_outcome = 'published' then
    update public.social_media_posts set status = 'published', external_id = p_external_id, external_url = p_external_url where id = p_id;
  elsif p_outcome = 'retry' and p.attempts < 4 then
    update public.social_media_posts set status = 'approved', error = left(p_error, 1000), next_try_at = now() + make_interval(mins => 15 * p.attempts * p.attempts)
     where id = p_id;
  else
    update public.social_media_posts set status = 'failed', error = left(p_error, 1000) where id = p_id;
    insert into public.admin_notifications (kind, title, body, article_id)
    values ('social_failed', 'Social post not published: ' || p.platform, left(p_error, 1000), p.article_id);
  end if;
end;
$$;

create function public.social_save_metrics(p_id uuid, p_metrics jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  update public.social_media_posts set metrics = p_metrics, metrics_at = now() where id = p_id and status = 'published';
end;
$$;

-- ---------------------------------------------------------------------------
-- Newsletter
-- ---------------------------------------------------------------------------
create table public.newsletter_subscribers (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$'),
  status          text not null default 'pending' check (status in ('pending', 'active', 'unsubscribed', 'bounced', 'complained')),
  weekly          boolean not null default true,
  daily           boolean not null default false,
  deals           boolean not null default false,                              -- separate consent for product offers
  source          text check (char_length(source) <= 60),
  consent_text    text not null check (char_length(consent_text) <= 500),      -- what the person agreed to
  confirm_hash    bytea,
  confirm_sent_at timestamptz,
  confirm_sends   smallint not null default 0,
  confirmed_at    timestamptz,
  manage_token    uuid not null unique default gen_random_uuid(),              -- link in every email: preferences and unsubscribe
  unsubscribed_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index newsletter_subscribers_status_idx on public.newsletter_subscribers (status, created_at desc);
create trigger newsletter_subscribers_touch before update on public.newsletter_subscribers for each row execute function public.touch_updated_at();

create table public.newsletters (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('weekly', 'daily')),
  issue_date   date not null default (now() at time zone 'Asia/Kolkata')::date,
  subject      text not null check (char_length(subject) between 3 and 150),
  preheader    text not null default '' check (char_length(preheader) <= 200),
  content      jsonb not null default '{}',
  status       text not null default 'draft' check (status in ('draft', 'approved', 'sending', 'sent', 'cancelled')),
  html         text check (char_length(html) <= 300000), -- frozen at approval: exactly this is sent
  body_text    text check (char_length(body_text) <= 100000),
  scheduled_at timestamptz,
  approved_by  uuid references public.profiles (id) on delete set null,
  approved_at  timestamptz,
  next_try_at  timestamptz,
  error        text check (char_length(error) <= 1000),
  sent_at      timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index newsletters_one_issue on public.newsletters (kind, issue_date) where status <> 'cancelled';
create index newsletters_status_idx   on public.newsletters (status, scheduled_at);
create index newsletters_approver_idx on public.newsletters (approved_by);

create table public.newsletter_deliveries (
  newsletter_id   uuid not null references public.newsletters (id) on delete cascade,
  subscriber_id   uuid not null references public.newsletter_subscribers (id) on delete cascade,
  status          text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  deals           boolean not null default false,
  batch_id        uuid,
  claimed_at      timestamptz,
  provider_id     text check (char_length(provider_id) <= 100),
  error           text check (char_length(error) <= 500),
  sent_at         timestamptz,
  delivered_at    timestamptz,
  opened_at       timestamptz,
  clicked_at      timestamptz,
  bounced_at      timestamptz,
  complained_at   timestamptz,
  unsubscribed_at timestamptz,
  created_at      timestamptz not null default now(),
  primary key (newsletter_id, subscriber_id)
);
create index newsletter_deliveries_subscriber_idx on public.newsletter_deliveries (subscriber_id);
create index newsletter_deliveries_queue_idx      on public.newsletter_deliveries (newsletter_id, status);
create index newsletter_deliveries_batch_idx      on public.newsletter_deliveries (batch_id);

create function public.newsletters_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'A new newsletter starts as a draft' using errcode = 'P0001'; end if;
    return new;
  end if;
  v_changed := (new.kind, new.subject, new.preheader, new.content, new.html, new.body_text)
    is distinct from (old.kind, old.subject, old.preheader, old.content, old.html, old.body_text);
  if v_changed and old.status in ('sending', 'sent', 'cancelled') then
    raise exception 'This newsletter can no longer be changed' using errcode = 'P0001';
  end if;
  if v_changed and old.status = 'approved' and new.status = 'approved' then new.status := 'draft'; end if;

  if new.status <> old.status then
    if new.status = 'approved' then
      if not public.is_admin() then raise exception 'Only an admin can approve a newsletter' using errcode = '42501'; end if;
      if old.status <> 'draft' then raise exception 'Only a draft can be approved' using errcode = 'P0001'; end if;
      if new.html is null or new.body_text is null or new.scheduled_at is null then raise exception 'The newsletter is not complete' using errcode = 'P0001'; end if;
      if position('{{unsubscribe}}' in new.html) = 0 or position('{{unsubscribe}}' in new.body_text) = 0 then
        raise exception 'The unsubscribe link is missing' using errcode = 'P0001';
      end if;
      if coalesce((select btrim(newsletter_address) from public.automation_settings), '') = '' then
        raise exception 'Add your postal address in the newsletter settings first' using errcode = 'P0001';
      end if;
      new.approved_by := (select auth.uid());
      new.approved_at := now();
      new.next_try_at := null;
      new.error := null;
    elsif new.status = 'sending' then
      if old.status <> 'approved' or not public.is_automation() then raise exception 'Not allowed' using errcode = '42501'; end if;
    elsif new.status = 'sent' then
      if old.status <> 'sending' or not public.is_automation() then raise exception 'Not allowed' using errcode = '42501'; end if;
    elsif new.status = 'draft' then
      if old.status <> 'approved' then raise exception 'This newsletter can no longer be changed' using errcode = 'P0001'; end if;
      new.approved_by := null;
      new.approved_at := null;
      new.html := null;
      new.body_text := null;
    elsif new.status = 'cancelled' and old.status = 'sent' then
      raise exception 'This newsletter was already sent' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger newsletters_before_write before insert or update on public.newsletters
  for each row execute function public.newsletters_check();

-- Sign-up. Only the website server can call it (as the robot), because it returns the secret for the
-- confirmation email. Returns nothing when no email may be sent; the visitor always sees the same message.
create function public.newsletter_subscribe(p_email text, p_weekly boolean, p_daily boolean, p_deals boolean, p_source text, p_consent text)
returns table (subscriber_id uuid, confirm_token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  s       public.newsletter_subscribers;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform public.assert_automation();
  if not (p_weekly or p_daily) then raise exception 'Choose at least one newsletter' using errcode = 'P0001'; end if;
  if (select count(*) from public.newsletter_subscribers where confirm_sent_at > now() - interval '1 hour') >= 300 then
    raise exception 'Too many sign-ups at the moment. Please try again later.' using errcode = 'P0001';
  end if;
  insert into public.newsletter_subscribers (email, weekly, daily, deals, source, consent_text)
  values (lower(btrim(p_email)), p_weekly, p_daily, p_deals, left(p_source, 60), p_consent)
  on conflict (email) do nothing;
  select * into s from public.newsletter_subscribers where email = lower(btrim(p_email)) for update;
  -- already active, or a mailbox that must not get more emails
  if s.status in ('active', 'bounced', 'complained') then return; end if;
  if s.confirm_sent_at > now() - interval '24 hours' and s.confirm_sends >= 3 then return; end if;
  update public.newsletter_subscribers
     set status = 'pending', weekly = p_weekly, daily = p_daily, deals = p_deals, consent_text = p_consent, source = left(p_source, 60),
         confirm_hash = sha256(convert_to(v_token, 'UTF8')),
         confirm_sends = case when confirm_sent_at > now() - interval '24 hours' then confirm_sends + 1 else 1 end,
         confirm_sent_at = now()
   where id = s.id;
  return query select s.id, v_token;
end;
$$;

create function public.newsletter_confirm(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token !~ '^[0-9a-f]{64}$' then return false; end if;
  update public.newsletter_subscribers
     set status = 'active', confirmed_at = case when status = 'active' then confirmed_at else now() end, unsubscribed_at = null
   where confirm_hash = sha256(convert_to(p_token, 'UTF8'))
     and (status = 'active' or (status = 'pending' and confirm_sent_at > now() - interval '48 hours'));
  return found;
end;
$$;

-- For the preferences page. The secret is in the emails of this person; the address is shown only in part.
create function public.newsletter_preferences(p_token uuid)
returns table (email text, status text, weekly boolean, daily boolean, deals boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select left(s.email, 1) || '***@' || split_part(s.email, '@', 2), s.status, s.weekly, s.daily, s.deals
    from public.newsletter_subscribers s where s.manage_token = p_token;
$$;

create function public.newsletter_unsubscribe(p_token uuid, p_newsletter uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.newsletter_subscribers where manage_token = p_token;
  if v_id is null then return false; end if;
  update public.newsletter_subscribers set status = 'unsubscribed', unsubscribed_at = now(), confirm_hash = null
   where id = v_id and status in ('active', 'pending');
  if found then
    update public.newsletter_deliveries set unsubscribed_at = now()
     where subscriber_id = v_id and newsletter_id = p_newsletter and unsubscribed_at is null;
  end if;
  return true;
end;
$$;

-- Changes the choices of an active subscriber. It cannot switch a subscription on again: that needs a new confirmation.
create function public.newsletter_save_preferences(p_token uuid, p_weekly boolean, p_daily boolean, p_deals boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (p_weekly or p_daily) then return public.newsletter_unsubscribe(p_token); end if;
  update public.newsletter_subscribers set weekly = p_weekly, daily = p_daily, deals = p_deals
   where manage_token = p_token and status = 'active';
  return found;
end;
$$;

create function public.newsletter_recipients(p_kind text)
returns setof public.newsletter_subscribers
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.newsletter_subscribers
   where status = 'active' and confirmed_at is not null and case p_kind when 'weekly' then weekly else daily end;
$$;

create function public.newsletter_due()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.newsletters
                  where (status = 'sending' or (status = 'approved' and scheduled_at <= now())) and coalesce(next_try_at, now()) <= now());
$$;

-- The next group of recipients, or null when nothing is waiting.
-- A group whose result is unknown is handed out again with the same batch number, so the email
-- service recognises it and sends nothing twice.
create function public.newsletter_claim_batch(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n       public.newsletters;
  v_batch uuid;
begin
  perform public.assert_automation();
  loop
    select * into n from public.newsletters
     where (status = 'sending' or (status = 'approved' and scheduled_at <= now())) and coalesce(next_try_at, now()) <= now()
     order by scheduled_at limit 1 for update skip locked;
    if not found then return null; end if;

    if n.status = 'approved' then
      insert into public.newsletter_deliveries (newsletter_id, subscriber_id, deals)
      select n.id, r.id, r.deals from public.newsletter_recipients(n.kind) r on conflict do nothing;
      update public.newsletters set status = 'sending', error = null where id = n.id;
    end if;

    -- The email service remembers a batch number for 24 hours
    update public.newsletter_deliveries set status = 'failed', error = 'The result is unknown. Not sent again, to avoid a second copy.'
     where newsletter_id = n.id and status = 'sending' and claimed_at < now() - interval '23 hours';
    v_batch := null;
    select batch_id into v_batch from public.newsletter_deliveries
     where newsletter_id = n.id and status = 'sending' and claimed_at < now() - interval '10 minutes' limit 1;

    if v_batch is null then
      update public.newsletter_deliveries d set status = 'skipped'
       where d.newsletter_id = n.id and d.status = 'queued'
         and not exists (select 1 from public.newsletter_recipients(n.kind) r where r.id = d.subscriber_id);
      v_batch := gen_random_uuid();
      update public.newsletter_deliveries d set status = 'sending', batch_id = v_batch, claimed_at = now()
       where d.newsletter_id = n.id and d.subscriber_id in (
         select q.subscriber_id from public.newsletter_deliveries q
          where q.newsletter_id = n.id and q.status = 'queued' order by q.subscriber_id limit least(greatest(p_limit, 1), 100));
      if not found then
        if exists (select 1 from public.newsletter_deliveries where newsletter_id = n.id and status = 'sending') then
          update public.newsletters set next_try_at = now() + interval '11 minutes' where id = n.id;
        else
          update public.newsletters set status = 'sent', sent_at = now(), next_try_at = null where id = n.id;
        end if;
        continue;
      end if;
    end if;

    return jsonb_build_object(
      'newsletter_id', n.id, 'kind', n.kind, 'subject', n.subject, 'html', n.html, 'text', n.body_text, 'batch_id', v_batch,
      'recipients', (select jsonb_agg(jsonb_build_object('id', s.id, 'email', s.email, 'token', s.manage_token, 'deals', d.deals) order by s.id)
                       from public.newsletter_deliveries d join public.newsletter_subscribers s on s.id = d.subscriber_id
                      where d.newsletter_id = n.id and d.batch_id = v_batch and d.status = 'sending'));
  end loop;
end;
$$;

-- p_outcome: sent | retry (certainly not sent) | unknown (asked again later with the same number) | failed
create function public.newsletter_finish_batch(p_batch uuid, p_outcome text, p_ids jsonb, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_letter uuid;
begin
  perform public.assert_automation();
  select newsletter_id into v_letter from public.newsletter_deliveries where batch_id = p_batch limit 1;
  if v_letter is null then return; end if;
  if p_outcome = 'sent' then
    update public.newsletter_deliveries set status = 'sent', sent_at = now(), provider_id = p_ids ->> subscriber_id::text, error = null
     where batch_id = p_batch and status = 'sending';
    update public.newsletters set error = null, next_try_at = null where id = v_letter;
    return;
  end if;
  if p_outcome = 'retry' then
    update public.newsletter_deliveries set status = 'queued', batch_id = null, claimed_at = null where batch_id = p_batch and status = 'sending';
    update public.newsletters set error = left(p_error, 1000), next_try_at = now() + interval '1 hour' where id = v_letter;
  elsif p_outcome = 'unknown' then
    update public.newsletters set error = left(p_error, 1000), next_try_at = now() + interval '11 minutes' where id = v_letter;
  else
    update public.newsletter_deliveries set status = 'failed', error = left(p_error, 500) where batch_id = p_batch and status = 'sending';
    update public.newsletters set error = left(p_error, 1000) where id = v_letter;
  end if;
  perform public.notify_once('newsletter_failed', 'Problem while sending the newsletter', p_error, now() - interval '6 hours');
end;
$$;

-- Reports from the email service. The same report may arrive more than once.
create function public.newsletter_record_event(p_newsletter uuid, p_subscriber uuid, p_event text, p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  update public.newsletter_deliveries set
    delivered_at  = case when p_event in ('delivered', 'opened', 'clicked') then coalesce(delivered_at, p_at) else delivered_at end,
    opened_at     = case when p_event = 'opened'     then coalesce(opened_at, p_at)     else opened_at end,
    clicked_at    = case when p_event = 'clicked'    then coalesce(clicked_at, p_at)    else clicked_at end,
    bounced_at    = case when p_event = 'bounced'    then coalesce(bounced_at, p_at)    else bounced_at end,
    complained_at = case when p_event = 'complained' then coalesce(complained_at, p_at) else complained_at end
   where newsletter_id = p_newsletter and subscriber_id = p_subscriber;
  if p_event in ('bounced', 'complained') then
    update public.newsletter_subscribers set status = p_event where id = p_subscriber and status <> 'complained';
  end if;
end;
$$;

create function public.newsletter_add_draft(p_kind text, p_issue_date date, p_subject text, p_preheader text, p_content jsonb, p_scheduled_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_growth();
  insert into public.newsletters (kind, issue_date, subject, preheader, content, scheduled_at)
  values (p_kind, p_issue_date, p_subject, p_preheader, p_content, p_scheduled_at)
  on conflict do nothing returning id into v_id;
  if v_id is not null and public.is_automation() then
    insert into public.admin_notifications (kind, title, body)
    values ('newsletter_ready', 'Newsletter waiting for approval', p_subject || E'\nIt is sent only after you approve it.');
  end if;
  return v_id;
end;
$$;

-- Numbers of each issue for the dashboard
create function public.admin_newsletter_stats()
returns table (newsletter_id uuid, recipients bigint, sent bigint, delivered bigint, opened bigint, clicked bigint, unsubscribed bigint, bounced bigint, complained bigint, failed bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  return query
    select d.newsletter_id, count(*) filter (where d.status <> 'skipped'), count(*) filter (where d.status = 'sent'),
           count(d.delivered_at), count(d.opened_at), count(d.clicked_at),
           count(d.unsubscribed_at), count(d.bounced_at), count(d.complained_at), count(*) filter (where d.status = 'failed')
      from public.newsletter_deliveries d group by d.newsletter_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Advertisements. Everything is off until an admin switches it on.
-- ---------------------------------------------------------------------------
create table public.advertisement_placements (
  key        text primary key check (key in ('homepage_banner', 'news_listing', 'article_sidebar', 'in_article', 'footer')),
  enabled    boolean not null default false,
  ad_slot    text check (ad_slot ~ '^\d{6,20}$'),   -- number of the ad unit in AdSense
  position   smallint not null default 1 check (position between 1 and 12),
  devices    text not null default 'all' check (devices in ('all', 'desktop', 'mobile')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint advertisement_placements_slot_chk check (not enabled or ad_slot is not null)
);
insert into public.advertisement_placements (key, position, devices) values
  ('homepage_banner', 1, 'all'), ('news_listing', 6, 'all'), ('article_sidebar', 1, 'desktop'), ('in_article', 4, 'all'), ('footer', 1, 'all');
create trigger advertisement_placements_touch before update on public.advertisement_placements for each row execute function public.touch_updated_at();

create function public.public_ads()
returns table (key text, ad_slot text, "position" smallint, devices text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.key, p.ad_slot, p.position, p.devices from public.advertisement_placements p
   where p.enabled and (select ads_enabled from public.automation_settings);
$$;

-- Official profiles for the structured data of the home page
create function public.public_social_profiles()
returns table (platform text, profile_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.platform, a.profile_url from public.social_media_accounts a where a.enabled and a.profile_url is not null order by a.platform;
$$;

-- ---------------------------------------------------------------------------
-- SEO: index status from Search Console, and page speed measured in real browsers
-- ---------------------------------------------------------------------------
create table public.seo_index_checks (
  article_id     uuid primary key references public.news_articles (id) on delete cascade,
  verdict        text not null check (char_length(verdict) <= 40),
  coverage_state text check (char_length(coverage_state) <= 200),
  last_crawl_at  timestamptz,
  checked_at     timestamptz not null default now()
);

create table public.web_vitals (
  id         bigint generated always as identity primary key,
  metric     text not null check (metric in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')),
  value      real not null check (value >= 0 and value < 600000),
  path       text not null check (char_length(path) <= 200),
  mobile     boolean not null,
  created_at timestamptz not null default now()
);
create index web_vitals_created_idx on public.web_vitals (created_at);

-- Stores no visitor data: only the page, the number and "phone or computer".
create function public.record_web_vital(p_metric text, p_value real, p_path text, p_mobile boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_path !~ '^/[a-z0-9/_-]*$' then return; end if;
  if (select count(*) from public.web_vitals where created_at > now() - interval '1 hour') >= 5000 then return; end if;
  insert into public.web_vitals (metric, value, path, mobile) values (p_metric, p_value, p_path, p_mobile);
end;
$$;

create function public.growth_web_vitals(p_days integer)
returns table (metric text, mobile boolean, p75 double precision, samples bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_growth();
  return query
    select v.metric, v.mobile, percentile_cont(0.75) within group (order by v.value), count(*)
      from public.web_vitals v where v.created_at > now() - make_interval(days => least(greatest(p_days, 1), 90)) group by 1, 2 order by 1, 2;
end;
$$;

create function public.growth_save_index(p_article_id uuid, p_verdict text, p_coverage text, p_crawled timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_growth();
  insert into public.seo_index_checks (article_id, verdict, coverage_state, last_crawl_at) values (p_article_id, p_verdict, left(p_coverage, 200), p_crawled)
  on conflict (article_id) do update set verdict = excluded.verdict, coverage_state = excluded.coverage_state, last_crawl_at = excluded.last_crawl_at, checked_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports and recommendations
-- ---------------------------------------------------------------------------
create table public.growth_reports (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('daily', 'weekly', 'monthly')),
  period_start date not null,
  period_end   date not null check (period_end >= period_start),
  data         jsonb not null,
  summary      text check (char_length(summary) <= 4000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (kind, period_start)
);
create trigger growth_reports_touch before update on public.growth_reports for each row execute function public.touch_updated_at();

create table public.growth_recommendations (
  id          uuid primary key default gen_random_uuid(),
  area        text not null check (area in ('seo', 'content', 'social', 'newsletter', 'affiliate', 'traffic')),
  title       text not null check (char_length(title) between 3 and 200),
  detail      text not null check (char_length(detail) <= 4000),
  evidence    jsonb not null check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) > 0), -- no evidence, no recommendation
  source      text not null check (source in ('ai', 'rule')),
  article_id  uuid references public.news_articles (id) on delete cascade,
  fingerprint text not null unique check (char_length(fingerprint) <= 200),
  status      text not null default 'new' check (status in ('new', 'accepted', 'done', 'dismissed')),
  decided_by  uuid references public.profiles (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index growth_recommendations_status_idx  on public.growth_recommendations (status, created_at desc);
create index growth_recommendations_article_idx on public.growth_recommendations (article_id);
create index growth_recommendations_decider_idx on public.growth_recommendations (decided_by);

create function public.growth_recommendations_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status <> old.status then
    new.decided_by := (select auth.uid());
    new.decided_at := now();
  end if;
  return new;
end;
$$;
create trigger growth_recommendations_before_write before update on public.growth_recommendations
  for each row execute function public.growth_recommendations_check();

create function public.growth_add_recommendation(p_area text, p_title text, p_detail text, p_evidence jsonb, p_source text, p_article_id uuid, p_fingerprint text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_growth();
  insert into public.growth_recommendations (area, title, detail, evidence, source, article_id, fingerprint)
  values (p_area, left(p_title, 200), left(p_detail, 4000), p_evidence, p_source, p_article_id, left(p_fingerprint, 200))
  on conflict (fingerprint) do nothing;
  return found;
end;
$$;

-- Removes open advice of the automatic checks that no longer applies.
create function public.growth_close_solved(p_prefix text, p_open text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_growth();
  delete from public.growth_recommendations
   where source = 'rule' and status in ('new', 'accepted') and starts_with(fingerprint, p_prefix) and not (fingerprint = any (p_open));
end;
$$;

create function public.growth_save_report(p_kind text, p_start date, p_end date, p_data jsonb, p_summary text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_known boolean := exists (select 1 from public.growth_reports where kind = p_kind and period_start = p_start);
begin
  perform public.assert_growth();
  insert into public.growth_reports (kind, period_start, period_end, data, summary) values (p_kind, p_start, p_end, p_data, left(p_summary, 4000))
  on conflict (kind, period_start) do update set data = excluded.data, summary = excluded.summary;
  if not v_known and p_kind <> 'daily' then
    insert into public.admin_notifications (kind, title, body)
    values ('growth_report', case p_kind when 'weekly' then 'Weekly growth report is ready' else 'Monthly growth report is ready' end, left(p_summary, 1000));
  end if;
end;
$$;

-- Our own numbers for a period (days in India time). Totals only: no email address, no visitor.
create function public.growth_snapshot(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_a timestamptz := p_from::timestamp at time zone 'Asia/Kolkata';
  v_b timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  perform public.assert_growth();
  return jsonb_build_object(
    'articles', (select count(*) from public.news_articles where status = 'published' and deleted_at is null and published_at >= v_a and published_at < v_b),
    'affiliate', jsonb_build_object(
      'clicks', (select count(*) from public.affiliate_clicks where clicked_at >= v_a and clicked_at < v_b),
      'products', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select p.product_name as name, count(*) as clicks from public.affiliate_clicks c join public.affiliate_products p on p.id = c.product_id
           where c.clicked_at >= v_a and c.clicked_at < v_b group by p.id order by count(*) desc limit 10) x), '[]'),
      'stores', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select s.store_name as name, count(*) as clicks from public.affiliate_clicks c join public.affiliate_stores s on s.id = c.store_id
           where c.clicked_at >= v_a and c.clicked_at < v_b group by s.id) x), '[]'),
      'verified', coalesce((select jsonb_agg(x) from (
          select currency, sum(conversions) as conversions, sum(commission_amount) as amount from public.affiliate_conversion_reports
           where report_date between p_from and p_to group by currency) x), '[]')),
    'income', coalesce((select jsonb_agg(x) from (
        select kind, currency, sum(amount) as amount, count(*) as entries from public.revenue_entries where received_on between p_from and p_to group by kind, currency) x), '[]'),
    'subscribers', (select jsonb_build_object(
        'active', count(*) filter (where status = 'active'), 'pending', count(*) filter (where status = 'pending'),
        'weekly', count(*) filter (where status = 'active' and weekly), 'daily', count(*) filter (where status = 'active' and daily),
        'deals', count(*) filter (where status = 'active' and deals),
        'new', count(*) filter (where confirmed_at >= v_a and confirmed_at < v_b),
        'unsubscribed', count(*) filter (where unsubscribed_at >= v_a and unsubscribed_at < v_b)) from public.newsletter_subscribers),
    'newsletter', (select jsonb_build_object('issues', count(distinct newsletter_id), 'sent', count(*), 'delivered', count(delivered_at),
        'opened', count(opened_at), 'clicked', count(clicked_at), 'bounced', count(bounced_at)) from public.newsletter_deliveries
        where status = 'sent' and sent_at >= v_a and sent_at < v_b),
    'social', (select jsonb_build_object(
        'published', coalesce((select jsonb_object_agg(platform, n) from (select platform, count(*) as n from public.social_media_posts
                      where status = 'published' and published_at >= v_a and published_at < v_b group by platform) x), '{}'::jsonb),
        'waiting', (select count(*) from public.social_media_posts where status = 'draft'),
        'failed', (select count(*) from public.social_media_posts where status = 'failed')))
  );
end;
$$;

-- Retention, as promised in the Privacy Policy
create function public.growth_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_automation();
  delete from public.newsletter_subscribers
   where status = 'pending' and confirmed_at is null and coalesce(confirm_sent_at, created_at) < now() - interval '30 days';
  delete from public.web_vitals where created_at < now() - interval '90 days';
  delete from public.growth_reports where kind = 'daily' and period_start < current_date - 400;
end;
$$;

-- ---------------------------------------------------------------------------
-- Growth automation
-- ---------------------------------------------------------------------------
create function public.growth_due(p_task text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.automation_settings;
begin
  select * into s from public.automation_settings;
  if not s.growth_enabled then return false; end if;
  if p_task = 'growth' then -- once a day, at most 3 tries, 30 minutes apart
    return (now() at time zone 'Asia/Kolkata')::time >= s.growth_time
      and not exists (select 1 from public.automation_runs where task = 'growth' and started_at >= public.today_ist()
                       and (status in ('ok', 'running') or started_at > now() - interval '30 minutes'))
      and (select count(*) from public.automation_runs where task = 'growth' and trigger_source = 'cron' and started_at >= public.today_ist()) < 3;
  elsif p_task = 'social' then return exists (select 1 from public.social_due_posts());
  elsif p_task = 'newsletter' then return public.newsletter_due();
  end if;
  return false;
end;
$$;

create function public.growth_start_run(p_task text, p_trigger text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_automation();
  if p_task not in ('growth', 'social', 'newsletter') then raise exception 'Unknown task' using errcode = 'P0001'; end if;
  perform public.automation_free_stuck();
  if (p_trigger = 'cron' or p_task <> 'growth') and not public.growth_due(p_task) then return null; end if;
  if (select count(*) from public.automation_runs where task = p_task and started_at > now() - interval '1 hour') >= (case p_task when 'growth' then 6 else 60 end) then
    raise exception 'Too many runs in the last hour. Please wait.' using errcode = 'P0001';
  end if;
  insert into public.automation_runs (task, trigger_source) values (p_task, p_trigger) on conflict do nothing returning id into v_id;
  return v_id;
end;
$$;

-- These two decide which notifications are also sent by email
create or replace function public.automation_mail_waiting()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_notifications
    where emailed_at is null and created_at > now() - interval '24 hours'
      and kind in ('automation_failed', 'image_failed', 'publish_failed', 'budget_warning', 'budget_reached', 'daily_report',
                   'growth_report', 'social_failed', 'newsletter_ready', 'newsletter_failed')
  );
$$;
create or replace function public.automation_take_mail()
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
     and n.kind in ('automation_failed', 'image_failed', 'publish_failed', 'budget_warning', 'budget_reached', 'daily_report',
                    'growth_report', 'social_failed', 'newsletter_ready', 'newsletter_failed')
  returning n.id, n.title, n.body, n.article_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: admins only. The robot works through the functions above.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['marketing_campaigns', 'revenue_entries', 'social_media_accounts', 'social_media_posts', 'newsletter_subscribers', 'newsletters',
                           'newsletter_deliveries', 'advertisement_placements', 'seo_index_checks', 'web_vitals', 'growth_reports', 'growth_recommendations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Admins read" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
  foreach t in array array['marketing_campaigns', 'revenue_entries', 'social_media_accounts', 'social_media_posts', 'newsletters', 'advertisement_placements', 'growth_recommendations'] loop
    execute format('create policy "Admins change" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
  foreach t in array array['marketing_campaigns', 'revenue_entries', 'social_media_posts', 'newsletters'] loop
    execute format('create policy "Admins add" on public.%I for insert to authenticated with check ((select public.is_admin()))', t);
  end loop;
  foreach t in array array['marketing_campaigns', 'revenue_entries', 'newsletter_subscribers'] loop
    execute format('create policy "Admins delete" on public.%I for delete to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;

grant insert (name, kind, partner, utm_campaign, notes, status, starts_on, ends_on), update (name, kind, partner, notes, status, starts_on, ends_on), delete
  on public.marketing_campaigns to authenticated;
grant insert (kind, amount, currency, received_on, reference, campaign_id), update (amount, currency, received_on, reference, campaign_id), delete
  on public.revenue_entries to authenticated;
grant update (handle, profile_url, enabled, use_api) on public.social_media_accounts to authenticated;
grant insert (platform, article_id, campaign_id, title, body, script, hashtags, image_concept, link_url),
      update (campaign_id, title, body, script, hashtags, image_concept, link_url, status, scheduled_at, external_url)
  on public.social_media_posts to authenticated;
grant insert (kind, issue_date, subject, preheader, content, scheduled_at), update (subject, preheader, content, status, html, body_text, scheduled_at, issue_date)
  on public.newsletters to authenticated;
grant delete on public.newsletter_subscribers to authenticated; -- for deletion requests
grant update (enabled, ad_slot, "position", devices) on public.advertisement_placements to authenticated;
grant update (status) on public.growth_recommendations to authenticated;

-- The robot reads only what it needs, never subscribers or income
create policy "Robot reads accounts"        on public.social_media_accounts  for select to authenticated using ((select public.is_automation()));
create policy "Robot reads posts"           on public.social_media_posts     for select to authenticated using ((select public.is_automation()));
create policy "Robot reads newsletters"     on public.newsletters            for select to authenticated using ((select public.is_automation()));
create policy "Robot reads reports"         on public.growth_reports         for select to authenticated using ((select public.is_automation()));
create policy "Robot reads index checks"    on public.seo_index_checks       for select to authenticated using ((select public.is_automation()));
create policy "Robot reads recommendations" on public.growth_recommendations for select to authenticated using ((select public.is_automation()));

-- ---- functions ------------------------------------------------------------------------
revoke execute on function
  public.assert_growth(), public.touch_updated_at(), public.marketing_campaigns_check(), public.social_media_posts_check(), public.newsletters_check(),
  public.growth_recommendations_check(), public.article_is_public(uuid), public.social_free_stuck(), public.social_due_posts(),
  public.newsletter_recipients(text), public.newsletter_due(), public.growth_due(text)
  from public, anon, authenticated;
revoke execute on function
  public.social_add_drafts(uuid, jsonb, text), public.social_claim(), public.social_finish(uuid, text, text, text, text), public.social_save_metrics(uuid, jsonb),
  public.newsletter_subscribe(text, boolean, boolean, boolean, text, text), public.newsletter_claim_batch(integer),
  public.newsletter_finish_batch(uuid, text, jsonb, text), public.newsletter_record_event(uuid, uuid, text, timestamptz),
  public.newsletter_add_draft(text, date, text, text, jsonb, timestamptz), public.admin_newsletter_stats(), public.growth_web_vitals(integer),
  public.growth_save_index(uuid, text, text, timestamptz), public.growth_add_recommendation(text, text, text, jsonb, text, uuid, text),
  public.growth_close_solved(text, text[]), public.growth_save_report(text, date, date, jsonb, text), public.growth_snapshot(date, date),
  public.growth_cleanup(), public.growth_start_run(text, text)
  from public, anon;
grant execute on function
  public.social_add_drafts(uuid, jsonb, text), public.social_claim(), public.social_finish(uuid, text, text, text, text), public.social_save_metrics(uuid, jsonb),
  public.newsletter_subscribe(text, boolean, boolean, boolean, text, text), public.newsletter_claim_batch(integer),
  public.newsletter_finish_batch(uuid, text, jsonb, text), public.newsletter_record_event(uuid, uuid, text, timestamptz),
  public.newsletter_add_draft(text, date, text, text, jsonb, timestamptz), public.admin_newsletter_stats(), public.growth_web_vitals(integer),
  public.growth_save_index(uuid, text, text, timestamptz), public.growth_add_recommendation(text, text, text, jsonb, text, uuid, text),
  public.growth_close_solved(text, text[]), public.growth_save_report(text, date, date, jsonb, text), public.growth_snapshot(date, date),
  public.growth_cleanup(), public.growth_start_run(text, text)
  to authenticated;
-- For visitors. Each one needs the secret from an email, or stores only an anonymous number.
revoke execute on function public.newsletter_confirm(text), public.newsletter_preferences(uuid), public.newsletter_unsubscribe(uuid, uuid),
  public.newsletter_save_preferences(uuid, boolean, boolean, boolean), public.public_ads(), public.public_social_profiles(), public.record_web_vital(text, real, text, boolean) from public;
grant execute on function public.newsletter_confirm(text), public.newsletter_preferences(uuid), public.newsletter_unsubscribe(uuid, uuid),
  public.newsletter_save_preferences(uuid, boolean, boolean, boolean), public.public_ads(), public.public_social_profiles(), public.record_web_vital(text, real, text, boolean) to anon, authenticated;
