-- =============================================================================
-- LevelVexa · Phase 4 · 012 · Affiliate gaming store
-- Tables: product_categories, affiliate_stores, affiliate_products, affiliate_clicks,
--         affiliate_conversion_reports. Run after 007 (it uses is_automation()).
-- Adds only: nothing from earlier phases is changed.
--
-- Rules kept by the database, whatever the website code does:
--   * a product link can only go to a domain that is registered for its store;
--   * Amazon and Flipkart prices can only come from their own API, never typed in;
--   * a price that is too old is not shown to visitors;
--   * discounts are calculated from two supplied prices, never entered;
--   * a commission is only ever imported from a report, never calculated from clicks.
-- =============================================================================

-- ---- categories -----------------------------------------------------------------
create table public.product_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60 and slug not in ('product', 'search', 'deals', 'deal-unavailable')),
  description text check (char_length(description) <= 300),
  sort_order  int not null default 100,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

insert into public.product_categories (name, slug, description, sort_order) values
  ('Gaming Headphones',  'headphones',  'Wired and wireless headsets for team chat and immersive sound.', 10),
  ('Gaming Keyboards',   'keyboards',   'Mechanical, optical and compact keyboards for work and play.', 20),
  ('Gaming Mouse',       'mouse',       'Light, accurate mice for every grip and every game.', 30),
  ('Gaming Chairs',      'chairs',      'Supportive seats for long sessions.', 40),
  ('Gaming Monitors',    'monitors',    'High refresh rate and high resolution displays.', 50),
  ('Gaming Controllers', 'controllers', 'Gamepads for PC, console and mobile.', 60),
  ('Gaming Laptops',     'laptops',     'Portable machines that can run modern games.', 70),
  ('Gaming Accessories', 'accessories', 'Mouse pads, stands, cables, lights and other extras.', 80),
  ('Gaming Fashion',     'fashion',     'Clothing and everyday items for players.', 90)
on conflict (slug) do nothing;

-- ---- stores ---------------------------------------------------------------------
create table public.affiliate_stores (
  id                       uuid primary key default gen_random_uuid(),
  store_name               text not null check (char_length(store_name) between 2 and 60),
  provider_code            text not null unique check (provider_code ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and char_length(provider_code) <= 40),
  affiliate_program_status text not null default 'not_applied'
                           check (affiliate_program_status in ('not_applied', 'pending', 'approved', 'rejected', 'suspended')),
  logo_url                 text check (logo_url is null or logo_url ~* '^https://'),
  is_active                boolean not null default true,
  created_at               timestamptz not null default now(),

  -- where links of this store may go: the domain itself and its subdomains
  allowed_domains          text[] not null check (cardinality(allowed_domains) between 1 and 15),
  -- public tracking ID (Amazon tag, Flipkart affid). Not a secret: it is part of every link.
  tracking_id              text check (tracking_id is null or tracking_id ~ '^[A-Za-z0-9_.-]{2,80}$'),
  -- api_only: prices come from the store's own API. any: an admin or an authorised feed may also supply them.
  price_policy             text not null default 'any' check (price_policy in ('api_only', 'any')),
  price_max_age_hours      int not null default 24 check (price_max_age_hours between 2 and 168),
  disclosure               text check (char_length(disclosure) <= 500)
);

create or replace function public.affiliate_stores_check()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d text;
begin
  foreach d in array new.allowed_domains loop
    if d !~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$' then
      raise exception 'Not a valid domain: %', d using errcode = 'P0001';
    end if;
  end loop;
  -- Programme rules of these two stores: prices may only be shown when they supply them.
  if new.provider_code in ('amazon_in', 'flipkart') then
    new.price_policy := 'api_only';
    new.price_max_age_hours := least(new.price_max_age_hours, 24);
  end if;
  if tg_op = 'UPDATE' and new.provider_code is distinct from old.provider_code then
    raise exception 'The provider code of a store cannot be changed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger affiliate_stores_check
  before insert or update on public.affiliate_stores
  for each row execute function public.affiliate_stores_check();

-- No programme is approved yet, so nothing from these stores is public until an admin changes the status.
insert into public.affiliate_stores (store_name, provider_code, allowed_domains, price_policy, disclosure) values
  ('Amazon',   'amazon_in', array['amazon.in', 'amzn.to'], 'api_only', 'As an Amazon Associate I earn from qualifying purchases.'),
  ('Flipkart', 'flipkart',  array['flipkart.com'],         'api_only', 'LevelVexa takes part in the Flipkart Affiliate Program and may earn a commission from purchases made through Flipkart links.'),
  ('Myntra',   'myntra',    array['myntra.com'],           'any',      'Myntra links are provided through an affiliate network. LevelVexa may earn a commission from purchases made through them.')
on conflict (provider_code) do nothing;

-- ---- products -------------------------------------------------------------------
create table public.affiliate_products (
  id                  uuid primary key default gen_random_uuid(),
  product_name        text not null check (char_length(product_name) between 3 and 200),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 120),
  brand               text not null default '' check (char_length(brand) <= 80),
  description         text not null default '' check (char_length(description) <= 2000),
  category_id         uuid not null references public.product_categories (id) on delete restrict,
  store_id            uuid not null references public.affiliate_stores (id) on delete restrict,
  store_name          text not null default '',   -- copied from the store by a trigger
  external_id         text check (external_id is null or external_id ~ '^[A-Za-z0-9_.-]{2,80}$'), -- ASIN, Flipkart product ID, feed SKU

  product_image_url   text check (product_image_url is null or (product_image_url ~* '^https://' and char_length(product_image_url) <= 1000)),
  image_source        text check (image_source in ('upload', 'api')),
  image_license       text check (char_length(image_license) <= 300),
  image_updated_at    timestamptz,

  affiliate_url       text check (char_length(affiliate_url) <= 2000),

  current_price       numeric(12, 2) check (current_price > 0),
  original_price      numeric(12, 2) check (original_price > 0),
  currency            text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  discount_percentage int generated always as (
    case when original_price > current_price then floor((original_price - current_price) * 100 / original_price)::int end
  ) stored,
  availability_status text not null default 'unknown' check (availability_status in ('in_stock', 'limited', 'out_of_stock', 'unknown')),
  price_source        text check (price_source in ('amazon_api', 'flipkart_api', 'network_feed', 'manual')),
  price_updated_at    timestamptz,
  price_error         text check (char_length(price_error) <= 300),
  price_checked_at    timestamptz,

  is_featured         boolean not null default false,
  is_active           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint affiliate_products_link_chk  check (not is_active or affiliate_url is not null),
  constraint affiliate_products_price_chk check (
    (current_price is null and original_price is null and price_source is null and price_updated_at is null)
    or (current_price is not null and price_source is not null and price_updated_at is not null)),
  constraint affiliate_products_original_chk check (original_price is null or original_price >= current_price),
  constraint affiliate_products_image_chk check (
    product_image_url is null
    or (image_source = 'api' and image_updated_at is not null)
    or (image_source = 'upload' and char_length(coalesce(image_license, '')) >= 3))
);
create index affiliate_products_category_idx on public.affiliate_products (category_id);
create index affiliate_products_store_idx    on public.affiliate_products (store_id);
create index affiliate_products_live_idx     on public.affiliate_products (created_at desc) where is_active;
create unique index affiliate_products_external_key on public.affiliate_products (store_id, external_id) where external_id is not null;

-- Host of a web address, or null unless it is plain https without login, port, spaces or tricks.
create or replace function public.affiliate_url_host(p_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_url ~ '^[!-~]+$' and p_url !~ '[\\<>"]'
    then lower(substring(p_url from '^[Hh][Tt][Tt][Pp][Ss]://([A-Za-z0-9.-]+)(?:[/?#]|$)')) end;
$$;

create or replace function public.affiliate_url_allowed(p_url text, p_domains text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    (select bool_or(h.host = d or right(h.host, char_length(d) + 1) = '.' || d)
     from (select public.affiliate_url_host(p_url) as host) h, unnest(p_domains) d),
    false);
$$;

create or replace function public.affiliate_products_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s       public.affiliate_stores;
  syncing boolean := coalesce(current_setting('levelvexa.price_sync', true), '') = 'on';
begin
  select * into s from public.affiliate_stores where id = new.store_id;
  if not found then raise exception 'Choose a store' using errcode = 'P0001'; end if;
  new.store_name := s.store_name;
  new.updated_at := now();

  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.created_at := old.created_at;
    -- Another store, or another product of an API store: the old price and picture no longer apply.
    if not syncing and (new.store_id is distinct from old.store_id
        or (new.external_id is distinct from old.external_id and old.price_source in ('amazon_api', 'flipkart_api'))) then
      if new.price_source is not distinct from old.price_source and new.current_price is not distinct from old.current_price then
        new.current_price := null;
      end if;
    end if;
    if not syncing and new.image_source = 'api'
       and (new.store_id is distinct from old.store_id or new.external_id is distinct from old.external_id) then
      new.product_image_url := null;
    end if;
    if new.store_id is distinct from old.store_id or new.external_id is distinct from old.external_id then
      new.price_error := null;
      new.price_checked_at := null;
    end if;
  else
    new.created_at := now();
  end if;

  if new.affiliate_url is not null and not public.affiliate_url_allowed(new.affiliate_url, s.allowed_domains) then
    raise exception 'This link does not go to a registered website of %', s.store_name using errcode = 'P0001';
  end if;

  -- ---- price ---------------------------------------------------------------
  if new.current_price is null then
    new.original_price := null;
    new.price_source := null;
    new.price_updated_at := null;
    if not syncing then new.availability_status := 'unknown'; end if;
  elsif tg_op = 'INSERT'
     or new.current_price       is distinct from old.current_price
     or new.original_price      is distinct from old.original_price
     or new.currency            is distinct from old.currency
     or new.price_source        is distinct from old.price_source
     or new.availability_status is distinct from old.availability_status
     or new.price_updated_at    is distinct from old.price_updated_at then
    if new.price_source is null then
      raise exception 'A price needs a source' using errcode = 'P0001';
    end if;
    if new.price_source <> 'manual' and not syncing then
      raise exception 'This price comes from the store and cannot be edited' using errcode = 'P0001';
    end if;
    if s.price_policy = 'api_only' and new.price_source not in ('amazon_api', 'flipkart_api') then
      raise exception '% prices can only come from the official API', s.store_name using errcode = 'P0001';
    end if;
    new.price_updated_at := now();  -- the time is never taken from the caller
  end if;

  -- ---- picture ---------------------------------------------------------------
  if new.product_image_url is null then
    new.image_source := null;
    new.image_updated_at := null;
    new.image_license := null;
  elsif tg_op = 'INSERT'
     or new.product_image_url is distinct from old.product_image_url
     or new.image_source      is distinct from old.image_source then
    if new.image_source = 'api' and not syncing then
      raise exception 'Store pictures can only come from the official API' using errcode = 'P0001';
    end if;
    new.image_updated_at := now();
  elsif not syncing then
    new.image_updated_at := old.image_updated_at;
  end if;
  return new;
end;
$$;
create trigger affiliate_products_before_write
  before insert or update on public.affiliate_products
  for each row execute function public.affiliate_products_before_write();

-- A new store name is copied to its products.
create or replace function public.affiliate_stores_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.store_name is distinct from old.store_name then
    update public.affiliate_products set updated_at = now()
    where store_id = new.id and (affiliate_url is null or public.affiliate_url_allowed(affiliate_url, new.allowed_domains));
  end if;
  return new;
end;
$$;
create trigger affiliate_stores_after_update
  after update on public.affiliate_stores
  for each row execute function public.affiliate_stores_after_update();

-- ---- clicks -----------------------------------------------------------------------
create table public.affiliate_clicks (
  id                   bigint generated always as identity primary key,
  product_id           uuid references public.affiliate_products (id) on delete set null,
  store_id             uuid references public.affiliate_stores (id) on delete set null,
  clicked_at           timestamptz not null default now(),
  anonymous_session_id uuid,   -- random, only with the visitor's consent; never linked to a person
  campaign_source      text check (campaign_source ~ '^[a-z0-9:_-]{1,60}$'),
  destination_provider text not null
);
create index affiliate_clicks_time_idx    on public.affiliate_clicks (clicked_at desc);
create index affiliate_clicks_product_idx on public.affiliate_clicks (product_id, clicked_at desc);
create index affiliate_clicks_store_idx   on public.affiliate_clicks (store_id, clicked_at desc);

-- ---- conversion and commission reports -------------------------------------------------
create table public.affiliate_conversion_reports (
  id                uuid primary key default gen_random_uuid(),
  store_id          uuid not null references public.affiliate_stores (id) on delete restrict,
  product_id        uuid references public.affiliate_products (id) on delete set null,
  report_date       date not null,
  clicks            int check (clicks >= 0),
  conversions       int not null default 0 check (conversions >= 0),
  commission_amount numeric(12, 2) not null default 0,   -- can be negative after returns
  currency          text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  import_source     text not null check (char_length(import_source) between 3 and 200),
  created_at        timestamptz not null default now()
);
comment on table public.affiliate_conversion_reports is 'Only figures from the reports of the affiliate programmes. Never calculated from clicks.';
create index affiliate_reports_store_idx   on public.affiliate_conversion_reports (store_id, report_date desc);
create index affiliate_reports_product_idx on public.affiliate_conversion_reports (product_id);

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.product_categories           enable row level security;
alter table public.affiliate_stores             enable row level security;
alter table public.affiliate_products           enable row level security;
alter table public.affiliate_clicks             enable row level security;
alter table public.affiliate_conversion_reports enable row level security;

revoke all on public.product_categories, public.affiliate_stores, public.affiliate_products,
              public.affiliate_clicks, public.affiliate_conversion_reports from anon;
grant select on public.product_categories to anon;
revoke insert, update, delete on public.affiliate_clicks, public.affiliate_conversion_reports from authenticated;

create policy "Anyone reads active product categories" on public.product_categories for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "Admins manage product categories" on public.product_categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage affiliate stores" on public.affiliate_stores for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage affiliate products" on public.affiliate_products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins read clicks" on public.affiliate_clicks for select to authenticated
  using ((select public.is_admin()));
create policy "Admins read affiliate reports" on public.affiliate_conversion_reports for select to authenticated
  using ((select public.is_admin()));

-- =============================================================================
-- What visitors can see
-- =============================================================================

-- One hour is kept back, because public pages can be cached for up to an hour.
create or replace function public.affiliate_is_fresh(p_at timestamptz, p_hours int)
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(p_at > now() - make_interval(hours => p_hours - 1), false) $$;

create view public.store_products
with (security_invoker = false) as
select
  p.id, p.product_name, p.slug, p.brand, p.description, p.is_featured, p.created_at, p.updated_at,
  c.slug as category_slug, c.name as category_name,
  s.store_name, s.provider_code, s.disclosure as store_disclosure,
  case when p.image_source = 'upload' or public.affiliate_is_fresh(p.image_updated_at, 24) then p.product_image_url end as product_image_url,
  p.image_source,
  case when f.fresh then p.current_price end       as current_price,
  case when f.fresh then p.original_price end      as original_price,
  case when f.fresh then p.discount_percentage end as discount_percentage,
  p.currency,
  case when f.fresh then p.availability_status else 'unknown' end as availability_status,
  case when f.fresh then p.price_source end     as price_source,
  case when f.fresh then p.price_updated_at end as price_updated_at,
  coalesce(k.rank, 0) as trending_rank
from public.affiliate_products p
join public.affiliate_stores s on s.id = p.store_id
join public.product_categories c on c.id = p.category_id
cross join lateral (select public.affiliate_is_fresh(p.price_updated_at, s.price_max_age_hours) as fresh) f
-- only the order is public, never the number of clicks
left join (
  select product_id, (rank() over (order by count(*) desc))::int as rank
  from public.affiliate_clicks where clicked_at > now() - interval '7 days' and product_id is not null
  group by product_id
) k on k.product_id = p.id
where p.is_active and s.is_active and c.is_active
  and s.affiliate_program_status = 'approved'
  and public.affiliate_url_allowed(p.affiliate_url, s.allowed_domains);

revoke all on public.store_products from anon, authenticated;
grant select on public.store_products to anon, authenticated;

-- Disclosures of the programmes that LevelVexa really belongs to
create view public.store_disclosures
with (security_invoker = false) as
select store_name, provider_code, disclosure from public.affiliate_stores
where is_active and affiliate_program_status = 'approved' and disclosure is not null;
revoke all on public.store_disclosures from anon, authenticated;
grant select on public.store_disclosures to anon, authenticated;

-- =============================================================================
-- Functions
-- =============================================================================

-- "View Deal": checks the product, records the click and returns the stored link unchanged.
-- Returns no row when the product is not available.
create or replace function public.record_affiliate_click(p_slug text, p_session uuid, p_source text, p_count boolean)
returns table (affiliate_url text, allowed_domains text[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product uuid;
  v_store   uuid;
  v_code    text;
  v_url     text;
  v_domains text[];
begin
  select p.id, s.id, s.provider_code, p.affiliate_url, s.allowed_domains
    into v_product, v_store, v_code, v_url, v_domains
  from public.affiliate_products p
  join public.affiliate_stores s on s.id = p.store_id
  join public.product_categories c on c.id = p.category_id
  where p.slug = p_slug and p.is_active and s.is_active and c.is_active
    and s.affiliate_program_status = 'approved'
    and public.affiliate_url_allowed(p.affiliate_url, s.allowed_domains);
  if v_product is null then return; end if;

  if p_count
     -- a double click counts once
     and not (p_session is not null and exists (
       select 1 from public.affiliate_clicks c
       where c.product_id = v_product and c.anonymous_session_id = p_session and c.clicked_at > now() - interval '10 seconds'))
     -- a flood of requests cannot fill the table
     and (select count(*) from public.affiliate_clicks c where c.product_id = v_product and c.clicked_at > now() - interval '1 minute') < 60
  then
    insert into public.affiliate_clicks (product_id, store_id, anonymous_session_id, campaign_source, destination_provider)
    values (v_product, v_store, p_session, case when p_source ~ '^[a-z0-9:_-]{1,60}$' then p_source end, v_code);
  end if;
  return query select v_url, v_domains;
end;
$$;

-- Price update with data that the store's API or an authorised feed supplied.
create or replace function public.store_apply_price(
  p_id uuid, p_source text, p_price numeric, p_original numeric, p_currency text, p_availability text, p_image_url text, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not (public.is_admin() or public.is_automation()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select s.provider_code into v_code from public.affiliate_products p join public.affiliate_stores s on s.id = p.store_id where p.id = p_id;
  if v_code is null then raise exception 'Product not found' using errcode = 'P0001'; end if;

  if p_error is not null then
    -- The last price stays until it is too old to be shown.
    update public.affiliate_products set price_error = left(p_error, 300), price_checked_at = now() where id = p_id;
    return;
  end if;
  if p_source is null
     or p_source not in ('amazon_api', 'flipkart_api', 'network_feed')
     or (p_source = 'amazon_api' and v_code <> 'amazon_in')
     or (p_source = 'flipkart_api' and v_code <> 'flipkart') then
    raise exception 'This source cannot set prices for this store' using errcode = 'P0001';
  end if;

  perform set_config('levelvexa.price_sync', 'on', true);
  update public.affiliate_products set
    current_price       = p_price,
    original_price      = case when p_original > p_price then p_original end,
    currency            = coalesce(p_currency, currency),
    price_source        = case when p_price is not null then p_source end,
    price_updated_at    = case when p_price is not null then clock_timestamp() end,
    availability_status = coalesce(p_availability, 'unknown'),
    product_image_url   = case when p_image_url is not null and image_source is distinct from 'upload' then p_image_url else product_image_url end,
    image_source        = case when p_image_url is not null and image_source is distinct from 'upload' then 'api' else image_source end,
    image_updated_at    = case when p_image_url is not null and image_source is distinct from 'upload' then clock_timestamp() else image_updated_at end,
    price_error         = null,
    price_checked_at    = now()
  where id = p_id;
  perform set_config('levelvexa.price_sync', '', true);
end;
$$;

-- Products whose API price is due for an update, oldest first.
create or replace function public.store_products_due(p_hours int, p_limit int)
returns table (id uuid, external_id text, provider_code text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_automation()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return query
    select p.id, p.external_id, s.provider_code
    from public.affiliate_products p join public.affiliate_stores s on s.id = p.store_id
    where p.external_id is not null and s.is_active and s.price_policy = 'api_only'
      and s.affiliate_program_status = 'approved'
      and (p.price_checked_at is null or p.price_checked_at <= now() - make_interval(hours => greatest(p_hours, 0)))
    order by p.price_checked_at nulls first
    limit least(greatest(p_limit, 1), 500);
end;
$$;

-- Saves one report of an affiliate programme. Importing the same day again replaces it, so nothing is counted twice.
create or replace function public.admin_import_affiliate_report(p_store_id uuid, p_source text, p_rows jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then
    raise exception 'The report must have between 1 and 5000 rows' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where (r ->> 'report_date')::date > (now() at time zone 'Asia/Kolkata')::date) then
    raise exception 'The report contains a date in the future' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r
             where r ->> 'product_id' is not null
               and not exists (select 1 from public.affiliate_products p where p.id = (r ->> 'product_id')::uuid and p.store_id = p_store_id)) then
    raise exception 'A product in the report belongs to another store' using errcode = 'P0001';
  end if;

  delete from public.affiliate_conversion_reports
  where store_id = p_store_id and report_date in (select (r ->> 'report_date')::date from jsonb_array_elements(p_rows) r);

  insert into public.affiliate_conversion_reports (store_id, product_id, report_date, clicks, conversions, commission_amount, currency, import_source)
  select p_store_id, x.product_id, x.report_date, sum(x.clicks)::int, coalesce(sum(x.conversions), 0)::int, coalesce(sum(x.commission), 0), x.currency, p_source
  from (
    select (r ->> 'product_id')::uuid as product_id, (r ->> 'report_date')::date as report_date, (r ->> 'clicks')::int as clicks,
           (r ->> 'conversions')::int as conversions, (r ->> 'commission_amount')::numeric as commission, coalesce(r ->> 'currency', 'INR') as currency
    from jsonb_array_elements(p_rows) r
  ) x
  group by x.product_id, x.report_date, x.currency;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Click figures for the dashboard (days in India Standard Time).
create or replace function public.admin_click_stats(p_days int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days  int  := least(greatest(p_days, 1), 365);
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from  timestamptz := (v_today - (v_days - 1))::timestamp at time zone 'Asia/Kolkata';
begin
  if not public.is_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  return (
    with k as (
      select c.product_id, c.store_id, c.campaign_source, c.anonymous_session_id, (c.clicked_at at time zone 'Asia/Kolkata')::date as day
      from public.affiliate_clicks c where c.clicked_at >= v_from
    )
    select jsonb_build_object(
      'total', (select count(*) from k),
      'sessions', (select count(distinct anonymous_session_id) from k),
      'all_time', (select count(*) from public.affiliate_clicks),
      'daily', (select jsonb_agg(jsonb_build_object('day', d::date, 'clicks', coalesce(t.n, 0)) order by d)
                from generate_series(v_today - (v_days - 1), v_today, interval '1 day') d
                left join (select day, count(*) as n from k group by day) t on t.day = d::date),
      'stores', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select coalesce(s.store_name, 'Deleted store') as name, count(*) as clicks
          from k left join public.affiliate_stores s on s.id = k.store_id group by 1) x), '[]'),
      'products', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select p.id, coalesce(p.product_name, 'Deleted product') as name, count(*) as clicks
          from k left join public.affiliate_products p on p.id = k.product_id group by 1, 2 order by count(*) desc limit 20) x), '[]'),
      'categories', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select coalesce(c.name, 'Deleted product') as name, count(*) as clicks
          from k left join public.affiliate_products p on p.id = k.product_id
          left join public.product_categories c on c.id = p.category_id group by 1) x), '[]'),
      'sources', coalesce((select jsonb_agg(x order by x.clicks desc) from (
          select coalesce(campaign_source, 'Not known') as name, count(*) as clicks from k group by 1 order by count(*) desc limit 20) x), '[]')
    )
  );
end;
$$;

-- Click records are kept for 13 months (see the Privacy Policy).
create or replace function public.store_delete_old_clicks()
returns void
language sql
security definer
set search_path = ''
as $$ delete from public.affiliate_clicks where clicked_at < now() - interval '13 months' $$;

revoke execute on function
  public.affiliate_stores_check(), public.affiliate_products_before_write(), public.affiliate_stores_after_update(),
  public.store_delete_old_clicks(), public.record_affiliate_click(text, uuid, text, boolean),
  public.store_apply_price(uuid, text, numeric, numeric, text, text, text, text), public.store_products_due(int, int),
  public.admin_import_affiliate_report(uuid, text, jsonb), public.admin_click_stats(int)
from public, anon, authenticated;
grant execute on function public.record_affiliate_click(text, uuid, text, boolean) to anon, authenticated;
grant execute on function
  public.store_apply_price(uuid, text, numeric, numeric, text, text, text, text), public.store_products_due(int, int),
  public.admin_import_affiliate_report(uuid, text, jsonb), public.admin_click_stats(int)
to authenticated;

-- =============================================================================
-- Storage for permitted product pictures
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Admins manage product images"
  on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and (select public.is_admin()))
  with check (bucket_id = 'product-images' and (select public.is_admin()));
