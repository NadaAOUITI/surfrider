-- =============================================================================
-- SurfTrack – Feature 3 ("Espace Surfrider" dashboard) migration
-- Run after 002_feature2_conditions.sql.
-- Paste into Supabase > SQL Editor > Run. Idempotent.
--
-- Then paste supabase/seed/demo_seed.sql to load the demo data.
-- =============================================================================

-- Demo marker -------------------------------------------------------------------
-- Every demo row has is_demo = true, so the dashboard can show real sessions
-- alone, and the demo can be removed with:
--   delete from public.sessions where is_demo;
--   delete from public.users    where is_demo;

alter table public.sessions add column if not exists is_demo boolean not null default false;
alter table public.users    add column if not exists is_demo boolean not null default false;

create index if not exists sessions_is_demo_idx on public.sessions (is_demo);

-- A session can be missing its end -----------------------------------------------
-- end_at (and the derived duration_min) become nullable. Such sessions carry the
-- flag 'missing_end'; every computation excludes them from duration sums.

alter table public.sessions alter column end_at       drop not null;
alter table public.sessions alter column duration_min drop not null;

-- Dashboard view: anonymised, one row per session ------------------------------------
-- No nickname, no user_id, no device id, no raw GPS position. Each surfer gets a
-- stable pseudonym (hash of the user id) so frequency per surfer stays analysable.
-- security_invoker: the view runs with the caller's rights, so the RLS policies
-- of the underlying tables still apply.

drop view if exists public.dashboard_sessions;

create view public.dashboard_sessions
with (security_invoker = true) as
select
  s.id,
  'S-' || left(md5('surftrack-pseudo:' || s.user_id::text), 10) as surfer_pseudo,
  u.activity,
  s.spot_id,
  sp.name  as spot_name,
  sp.city  as spot_city,
  sp.lat   as spot_lat,
  sp.lng   as spot_lng,
  s.start_at,
  s.end_at,
  s.duration_min,
  s.mode,
  s.crowd_swimmers,
  s.crowd_watersports,
  s.crowd_boats_fishing,
  s.crowd_boats_leisure,
  s.crowd_boats_sailing,
  s.products,
  s.pollution,
  s.flags,
  s.conditions,
  s.is_demo,
  s.created_at
from public.sessions s
join public.users u  on u.id  = s.user_id
join public.spots sp on sp.id = s.spot_id;

grant select on public.dashboard_sessions to anon, authenticated;
