-- =============================================================================
-- SurfTrack – Supabase schema (tables, seed spots, Row Level Security)
-- Paste the whole file into Supabase > SQL Editor > Run.
-- Idempotent: safe to run several times.
--
-- Fresh install: run this file, THEN every file in supabase/migrations/ in
-- order (002_feature2_conditions.sql adds surf-condition columns + seed values,
-- 003_feature3_dashboard.sql adds is_demo, nullable end_at and the dashboard
-- view). Optional demo data: supabase/seed/demo_seed.sql.
--
-- Important: anomalies are FLAGGED, never blocked. Do not add CHECK constraints
-- that would reject odd sessions (end before start, very long sessions, ...):
-- they must reach the database with their `flags` set.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.users (
  id                  uuid primary key,                -- generated on the device
  nickname            text not null,
  activity            text not null
                        check (activity in ('surf', 'bodyboard', 'kitesurf', 'natation', 'autre')),
  consent_share       boolean not null default false,
  usual_duration_min  integer not null default 90,
  created_at          timestamptz not null default now()
);

create table if not exists public.spots (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  created_by  uuid references public.users (id) on delete set null,
  is_seed     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.sessions (
  id                   uuid primary key,               -- generated on the device (idempotent upsert)
  user_id              uuid not null references public.users (id),
  spot_id              uuid not null references public.spots (id),

  -- raw device position at logging time, kept separate from the chosen spot
  gps_lat              double precision,
  gps_lng              double precision,
  gps_accuracy         real,

  start_at             timestamptz not null,
  end_at               timestamptz not null,
  duration_min         integer not null,               -- computed on the device, may be <= 0 if flagged
  mode                 text not null check (mode in ('timer', 'manual')),

  -- people and boats in the water
  crowd_swimmers       integer not null default 0 check (crowd_swimmers >= 0),
  crowd_watersports    integer not null default 0 check (crowd_watersports >= 0),
  crowd_boats_fishing  integer not null default 0 check (crowd_boats_fishing >= 0),
  crowd_boats_leisure  integer not null default 0 check (crowd_boats_leisure >= 0),
  crowd_boats_sailing  integer not null default 0 check (crowd_boats_sailing >= 0),

  products             text[] not null default '{}',
  pollution            jsonb  not null default '[]'::jsonb,   -- [{ "type": "dechets", "severity": 1..3 }]
  flags                text[] not null default '{}',

  device_id            text not null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  synced_at            timestamptz
);

create index if not exists sessions_user_id_idx  on public.sessions (user_id);
create index if not exists sessions_spot_id_idx  on public.sessions (spot_id);
create index if not exists sessions_start_at_idx on public.sessions (start_at);
create index if not exists spots_created_by_idx  on public.spots (created_by);

-- ---------------------------------------------------------------------------
-- Row Level Security (HACKATHON SCOPE)
-- The app has no accounts: it talks to Supabase with the public anon key.
-- We allow anon to SELECT / INSERT / UPDATE (UPDATE is required by upsert),
-- and nobody to DELETE. This is NOT production-grade: anyone holding the anon
-- key could read or overwrite rows. See README "Sécurité".
-- ---------------------------------------------------------------------------

alter table public.users    enable row level security;
alter table public.spots    enable row level security;
alter table public.sessions enable row level security;

grant select, insert, update on public.users, public.spots, public.sessions to anon, authenticated;

drop policy if exists "anon select users"    on public.users;
drop policy if exists "anon insert users"    on public.users;
drop policy if exists "anon update users"    on public.users;
create policy "anon select users" on public.users for select to anon, authenticated using (true);
create policy "anon insert users" on public.users for insert to anon, authenticated with check (true);
create policy "anon update users" on public.users for update to anon, authenticated using (true) with check (true);

drop policy if exists "anon select spots"    on public.spots;
drop policy if exists "anon insert spots"    on public.spots;
drop policy if exists "anon update spots"    on public.spots;
create policy "anon select spots" on public.spots for select to anon, authenticated using (true);
-- users can add spots, but cannot create or modify seed spots
create policy "anon insert spots" on public.spots for insert to anon, authenticated with check (is_seed = false);
create policy "anon update spots" on public.spots for update to anon, authenticated using (is_seed = false) with check (is_seed = false);

drop policy if exists "anon select sessions" on public.sessions;
drop policy if exists "anon insert sessions" on public.sessions;
drop policy if exists "anon update sessions" on public.sessions;
create policy "anon select sessions" on public.sessions for select to anon, authenticated using (true);
create policy "anon insert sessions" on public.sessions for insert to anon, authenticated with check (true);
create policy "anon update sessions" on public.sessions for update to anon, authenticated using (true) with check (true);

-- ---------------------------------------------------------------------------
-- Seed spots: Basque coast + Landes.
-- Fixed UUIDs, identical to src/db/seedSpots.ts (the app ships the same list
-- so it works offline on first launch). Coordinates are approximate beach
-- positions (~100 m).
-- ---------------------------------------------------------------------------

insert into public.spots (id, name, city, lat, lng, is_seed) values
  ('00000000-0000-4000-8000-000000000001', 'Hendaye – Grande Plage',     'Hendaye',             43.3747, -1.7731, true),
  ('00000000-0000-4000-8000-000000000002', 'Sainte-Barbe',               'Saint-Jean-de-Luz',   43.3925, -1.6610, true),
  ('00000000-0000-4000-8000-000000000003', 'Lafitenia',                  'Saint-Jean-de-Luz',   43.4053, -1.6290, true),
  ('00000000-0000-4000-8000-000000000004', 'Parlementia',                'Guéthary',            43.4258, -1.6106, true),
  ('00000000-0000-4000-8000-000000000005', 'Bidart – Plage du Centre',   'Bidart',              43.4387, -1.5937, true),
  ('00000000-0000-4000-8000-000000000006', 'Ilbarritz',                  'Bidart',              43.4580, -1.5770, true),
  ('00000000-0000-4000-8000-000000000007', 'Marbella',                   'Biarritz',            43.4655, -1.5730, true),
  ('00000000-0000-4000-8000-000000000008', 'Côte des Basques',           'Biarritz',            43.4780, -1.5670, true),
  ('00000000-0000-4000-8000-000000000009', 'Grande Plage de Biarritz',   'Biarritz',            43.4836, -1.5583, true),
  ('00000000-0000-4000-8000-000000000010', 'Sables d''Or',               'Anglet',              43.5000, -1.5420, true),
  ('00000000-0000-4000-8000-000000000011', 'Les Cavaliers',              'Anglet',              43.5210, -1.5310, true),
  ('00000000-0000-4000-8000-000000000012', 'La Barre',                   'Anglet',              43.5270, -1.5250, true),
  ('00000000-0000-4000-8000-000000000013', 'Plage du Métro',             'Tarnos',              43.5440, -1.5070, true),
  ('00000000-0000-4000-8000-000000000014', 'Ondres Plage',               'Ondres',              43.5770, -1.4880, true),
  ('00000000-0000-4000-8000-000000000015', 'Labenne Océan',              'Labenne',             43.5960, -1.4700, true),
  ('00000000-0000-4000-8000-000000000016', 'La Piste',                   'Capbreton',           43.6370, -1.4500, true),
  ('00000000-0000-4000-8000-000000000017', 'La Gravière',                'Soorts-Hossegor',     43.6710, -1.4430, true),
  ('00000000-0000-4000-8000-000000000018', 'La Nord',                    'Soorts-Hossegor',     43.6790, -1.4420, true),
  ('00000000-0000-4000-8000-000000000019', 'Les Estagnots',              'Seignosse',           43.6930, -1.4380, true),
  ('00000000-0000-4000-8000-000000000020', 'Le Penon',                   'Seignosse',           43.7140, -1.4330, true),
  ('00000000-0000-4000-8000-000000000021', 'Vieux-Boucau – Plage Nord',  'Vieux-Boucau-les-Bains', 43.7880, -1.4110, true),
  ('00000000-0000-4000-8000-000000000022', 'Moliets Plage',              'Moliets-et-Maâ',      43.8520, -1.3920, true)
on conflict (id) do update set
  name = excluded.name, city = excluded.city, lat = excluded.lat, lng = excluded.lng, is_seed = true;
