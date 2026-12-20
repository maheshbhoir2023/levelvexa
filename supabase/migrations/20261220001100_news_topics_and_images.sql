-- =============================================================================
-- LevelVexa · Phase 3 · 011 · Platform and esports topics, image information
-- Run after 009. Adds only: nothing that exists is removed or overwritten.
-- =============================================================================

-- ---- topics -------------------------------------------------------------------
insert into public.game_categories (name, slug, description) values
  ('PlayStation',    'playstation',    'PlayStation consoles, games, system updates and PlayStation Plus.'),
  ('Xbox',           'xbox',           'Xbox consoles, games, system updates and Game Pass.'),
  ('PC Gaming',      'pc-gaming',      'PC games, stores, graphics cards and drivers.'),
  ('Nintendo',       'nintendo',       'Nintendo consoles, games, events and system updates.'),
  ('Esports',        'esports',        'Tournaments, teams, results and competitive gaming.'),
  ('Gaming Updates', 'gaming-updates', 'Big releases and updates for games that have no category of their own.')
on conflict (slug) do nothing;

insert into public.trusted_sources (name, domain, kind) values
  ('PlayStation',       'playstation.com',     'official'),
  ('Xbox',              'xbox.com',            'official'),
  ('Nintendo',          'nintendo.com',        'official'),
  ('NVIDIA',            'nvidia.com',          'official'),
  ('Ubisoft',           'ubisoft.com',         'official'),
  ('Blizzard',          'blizzard.com',        'official'),
  ('LoL Esports',       'lolesports.com',      'official'),
  ('Esports World Cup', 'esportsworldcup.com', 'official')
on conflict (domain) do nothing;

-- ---- image information ----------------------------------------------------------
alter table public.news_articles
  add column image_alt  text check (char_length(image_alt) <= 250),
  add column image_info jsonb;
comment on column public.news_articles.image_alt is 'Description of a generated picture, for screen readers';
comment on column public.news_articles.image_info is 'How a generated picture was made: provider, model, prompt, size, date. Not public.';

-- A different picture must not keep the description of the old one.
create function public.reset_image_info()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.image_info is not distinct from old.image_info then new.image_info := null; end if;
  if new.image_alt is not distinct from old.image_alt then new.image_alt := null; end if;
  return new;
end;
$$;
create trigger news_articles_reset_image_info before update on public.news_articles
  for each row when (new.featured_image is distinct from old.featured_image)
  execute function public.reset_image_info();
revoke execute on function public.reset_image_info() from public, anon, authenticated;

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
  a.tags,
  a.image_alt
from public.news_articles a
join public.game_categories c on c.id = a.category_id
left join public.profiles p on p.id = a.author_id
where a.status = 'published'
  and a.published_at <= now()
  and a.deleted_at is null;

-- Same rules as in 009; it now also stores image_alt and image_info.
create or replace function public.automation_create_article(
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
    (title, slug, excerpt, content, featured_image, image_alt, image_info, category_id, article_type, seo_title, meta_description, tags, status)
  values (
    p_article ->> 'title', p_article ->> 'slug', p_article ->> 'excerpt', p_article ->> 'content',
    p_article ->> 'featured_image', p_article ->> 'image_alt', nullif(p_article -> 'image_info', 'null'::jsonb),
    c.category_id, p_article ->> 'article_type',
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
