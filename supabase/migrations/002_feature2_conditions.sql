-- =============================================================================
-- SurfTrack – Feature 2 (surf conditions) migration
-- For a database created with the Feature 1 schema.sql.
-- Paste into Supabase > SQL Editor > Run. Idempotent.
--
-- RUN THIS BEFORE DEPLOYING FEATURE 2: the new app version sends the new
-- columns, and an upsert with unknown columns would be rejected.
-- =============================================================================

-- Spots: offshore forecast point + beach orientation -------------------------

alter table public.spots add column if not exists forecast_lat double precision;
alter table public.spots add column if not exists forecast_lng double precision;
alter table public.spots add column if not exists facing_deg  integer not null default 285;

alter table public.spots drop constraint if exists spots_facing_deg_check;
alter table public.spots add constraint spots_facing_deg_check check (facing_deg between 0 and 359);

-- Sessions: conditions snapshot ----------------------------------------------
-- { wave_height, wave_period, wave_direction, swell_height, swell_period,
--   swell_direction, wind_speed, wind_gusts, wind_direction,
--   wind_type: 'offshore'|'onshore'|'cross', tide_trend: 'montante'|'descendante',
--   sea_temp, rain_48h_mm, rating (1-5), source: 'open-meteo',
--   forecast_time, fetched_at }

alter table public.sessions add column if not exists conditions jsonb;

-- Seed spots: facing + forecast point (~800 m offshore, all checked against the
-- Open-Meteo marine API) ---------------------------------------------------------

update public.spots as s set
  facing_deg   = v.facing,
  forecast_lat = v.flat,
  forecast_lng = v.flng
from (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 330, 43.3809, -1.7780),
  ('00000000-0000-4000-8000-000000000002'::uuid, 320, 43.3980, -1.6674),
  ('00000000-0000-4000-8000-000000000003'::uuid, 320, 43.4108, -1.6354),
  ('00000000-0000-4000-8000-000000000004'::uuid, 295, 43.4288, -1.6196),
  ('00000000-0000-4000-8000-000000000005'::uuid, 290, 43.4412, -1.6030),
  ('00000000-0000-4000-8000-000000000006'::uuid, 290, 43.4605, -1.5863),
  ('00000000-0000-4000-8000-000000000007'::uuid, 285, 43.4674, -1.5826),
  ('00000000-0000-4000-8000-000000000008'::uuid, 280, 43.4792, -1.5768),
  ('00000000-0000-4000-8000-000000000009'::uuid, 300, 43.4872, -1.5669),
  ('00000000-0000-4000-8000-000000000010'::uuid, 285, 43.5019, -1.5516),
  ('00000000-0000-4000-8000-000000000011'::uuid, 285, 43.5229, -1.5406),
  ('00000000-0000-4000-8000-000000000012'::uuid, 285, 43.5289, -1.5346),
  ('00000000-0000-4000-8000-000000000013'::uuid, 280, 43.5452, -1.5168),
  ('00000000-0000-4000-8000-000000000014'::uuid, 280, 43.5782, -1.4978),
  ('00000000-0000-4000-8000-000000000015'::uuid, 280, 43.5972, -1.4798),
  ('00000000-0000-4000-8000-000000000016'::uuid, 280, 43.6382, -1.4598),
  ('00000000-0000-4000-8000-000000000017'::uuid, 280, 43.6722, -1.4528),
  ('00000000-0000-4000-8000-000000000018'::uuid, 280, 43.6802, -1.4518),
  ('00000000-0000-4000-8000-000000000019'::uuid, 280, 43.6942, -1.4478),
  ('00000000-0000-4000-8000-000000000020'::uuid, 280, 43.7152, -1.4428),
  ('00000000-0000-4000-8000-000000000021'::uuid, 280, 43.7892, -1.4208),
  ('00000000-0000-4000-8000-000000000022'::uuid, 280, 43.8532, -1.4018)
) as v(id, facing, flat, flng)
where s.id = v.id;

-- User-added spots created before this migration: default facing 285° and a
-- forecast point ~500 m offshore along it (same rule as the app).
update public.spots set
  forecast_lat = round((lat + (500 * cos(radians(facing_deg)) / 6371000) * 180 / pi())::numeric, 5),
  forecast_lng = round((lng + (500 * sin(radians(facing_deg)) / (6371000 * cos(radians(lat)))) * 180 / pi())::numeric, 5)
where forecast_lat is null or forecast_lng is null;
