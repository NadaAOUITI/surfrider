-- =============================================================================
-- Écume – Prompt ①: community line "Tu es le 12ᵉ surfeur à documenter ce spot ce mois-ci"
-- Run once in the Supabase SQL editor, after 003.
--
-- Returns ONE number: the rank of the surfer among the distinct surfers who
-- documented the spot during the (Paris) month of p_at, ordered by their first
-- session of the month. No name, id or other row ever leaves the database.
--
-- The surfer's own session may not be synced yet (offline-first), so it is
-- counted as if it were there: rank = 1 + number of OTHER surfers whose first
-- session of the month is earlier than the surfer's first one.
-- Demo rows (is_demo, see 003) are not counted.
-- =============================================================================

create or replace function public.spot_month_rank(p_user_id uuid, p_spot_id uuid, p_at timestamptz)
returns integer
language sql
stable
set search_path = public
as $$
  with bounds as (
    select
      (date_trunc('month', p_at at time zone 'Europe/Paris')) at time zone 'Europe/Paris' as m_start,
      (date_trunc('month', p_at at time zone 'Europe/Paris') + interval '1 month') at time zone 'Europe/Paris' as m_end
  ),
  firsts as (
    select s.user_id, min(s.start_at) as first_at
    from public.sessions s, bounds b
    where s.spot_id = p_spot_id
      and s.start_at >= b.m_start
      and s.start_at < b.m_end
      and coalesce(s.is_demo, false) = false
    group by s.user_id
  ),
  mine as (
    -- least() ignores nulls: p_at when the surfer has nothing synced this month yet
    select least(p_at, (select f.first_at from firsts f where f.user_id = p_user_id)) as first_at
  )
  select (1 + count(*))::integer
  from firsts f, mine m
  where f.user_id <> p_user_id
    and f.first_at < m.first_at;
$$;

grant execute on function public.spot_month_rank(uuid, uuid, timestamptz) to anon, authenticated;
