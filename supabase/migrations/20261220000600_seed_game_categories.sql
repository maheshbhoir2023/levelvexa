-- =============================================================================
-- LevelVexa · Phase 2 · 006 · Seed the 10 launch game categories
-- Categories only: no articles are seeded (no fake news is ever published).
-- =============================================================================

insert into public.game_categories (name, slug, description) values
  ('GTA 6',        'gta-6',        'Official updates, trailers and open-world analysis.'),
  ('Minecraft',    'minecraft',    'Builds, survival guides, updates and creator spotlights.'),
  ('Fortnite',     'fortnite',     'Season changes, building drills and competitive play.'),
  ('Valorant',     'valorant',     'Agent guides, aim routines and pro scene coverage.'),
  ('PUBG',         'pubg',         'Rotations, loot paths and tournament coverage.'),
  ('Free Fire',    'free-fire',    'Settings, characters and mobile esports.'),
  ('Call of Duty', 'call-of-duty', 'Loadouts, modes and competitive news.'),
  ('EA Sports FC', 'ea-sports-fc', 'Tactics, Ultimate Team tips and match analysis.'),
  ('Roblox',       'roblox',       'Experiences, creator tools and safety guides.'),
  ('Apex Legends', 'apex-legends', 'Legend guides, team play and ALGS coverage.')
on conflict (slug) do nothing;
