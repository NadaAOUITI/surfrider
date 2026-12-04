// Generates supabase/seed/demo_seed.sql: ~300 realistic demo sessions over the
// 12 months before END_DAY, ~40 fake surfers, plus a few planted anomalies.
// Deterministic (seeded PRNG): running it twice gives the same file.
//
//   node scripts/generate-demo-seed.mjs [YYYY-MM-DD]   (default END_DAY below)

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const END_DAY = process.argv[2] ?? '2026-12-03' // last day with sessions (inclusive)
const BASE_SESSIONS = 300
const USER_COUNT = 40

// --- PRNG --------------------------------------------------------------------------
let seed = 20261204
function rand() {
  // mulberry32
  seed = (seed + 0x6d2b79f5) | 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (a, b) => a + rand() * (b - a)
const int = (a, b) => Math.floor(between(a, b + 1))
const chance = (p) => rand() < p
const round1 = (x) => Math.round(x * 10) / 10
function normal(mean, sd) {
  const u = 1 - rand()
  const v = rand()
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}
function weighted(entries) {
  const total = entries.reduce((s, [, w]) => s + w, 0)
  let r = rand() * total
  for (const [value, w] of entries) {
    r -= w
    if (r <= 0) return value
  }
  return entries[entries.length - 1][0]
}

// --- Spots (same ids / coordinates / facing as src/db/seedSpots.ts) ----------------
const SPOTS = [
  [1, 43.3747, -1.7731, 330], [2, 43.3925, -1.661, 320], [3, 43.4053, -1.629, 320],
  [4, 43.4258, -1.6106, 295], [5, 43.4387, -1.5937, 290], [6, 43.458, -1.577, 290],
  [7, 43.4655, -1.573, 285], [8, 43.478, -1.567, 280], [9, 43.4836, -1.5583, 300],
  [10, 43.5, -1.542, 285], [11, 43.521, -1.531, 285], [12, 43.527, -1.525, 285],
  [13, 43.544, -1.507, 280], [14, 43.577, -1.488, 280], [15, 43.596, -1.47, 280],
  [16, 43.637, -1.45, 280], [17, 43.671, -1.443, 280], [18, 43.679, -1.442, 280],
  [19, 43.693, -1.438, 280], [20, 43.714, -1.433, 280], [21, 43.788, -1.411, 280],
  [22, 43.852, -1.392, 280],
].map(([n, lat, lng, facing]) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, lat, lng, facing }))
// Popular spots get more sessions.
const SPOT_POPULARITY = [1, 0.7, 0.8, 0.9, 1, 0.8, 0.9, 1.6, 1.3, 1, 1.2, 1.1, 0.7, 0.8, 0.6, 1.2, 1.8, 1.4, 1.2, 1, 0.6, 0.7]

const uuid = (prefix, n) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`

// --- Calendar -------------------------------------------------------------------------
const DAY_MS = 86_400_000
const endMs = Date.parse(`${END_DAY}T00:00:00Z`)
const days = Array.from({ length: 365 }, (_, i) => new Date(endMs - (364 - i) * DAY_MS))
// Sessions per month (Jan..Dec): summer peak, but plenty of winter surf.
const MONTH_WEIGHT = [0.6, 0.6, 0.7, 0.85, 1, 1.3, 1.8, 1.9, 1.35, 1, 0.75, 0.65]
const dayWeight = (d) => MONTH_WEIGHT[d.getUTCMonth()] * ([0, 6].includes(d.getUTCDay()) ? 2.3 : 1)

/** Last Sunday of a month (UTC date). */
function lastSunday(year, month) {
  const d = new Date(Date.UTC(year, month + 1, 0))
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d
}
/** Paris UTC offset in hours for a given day (CEST from last Sunday of March to last Sunday of October). */
function parisOffset(d) {
  const y = d.getUTCFullYear()
  return d >= lastSunday(y, 2) && d < lastSunday(y, 9) ? 2 : 1
}
/** Local Paris wall time → ISO UTC. */
function parisToIso(day, hour, minute) {
  return new Date(day.getTime() + (hour - parisOffset(day)) * 3_600_000 + minute * 60_000).toISOString()
}

// Weather of the day: rain over the previous 48 h is shared by every session that day.
const WET_PROB = [0.38, 0.35, 0.3, 0.3, 0.22, 0.14, 0.08, 0.1, 0.16, 0.3, 0.42, 0.4]
const SEA_TEMP = [13, 12.5, 12.5, 13.5, 15.5, 18.5, 21, 22, 21, 18.5, 16, 14.5]
const dayRain = days.map((d) => {
  const m = d.getUTCMonth()
  if (chance(WET_PROB[m])) return round1(chance(0.4) ? between(20, 48) : between(10, 20))
  return round1(chance(0.55) ? between(0, 1.5) : between(1.5, 9.5))
})
const daySwell = days.map((d) => {
  const winter = [0, 1, 2, 10, 11].includes(d.getUTCMonth())
  const summer = [5, 6, 7].includes(d.getUTCMonth())
  return {
    height: round1(Math.max(0.3, normal(winter ? 2 : summer ? 0.9 : 1.4, winter ? 0.7 : 0.4))),
    period: Math.round(winter ? between(10, 16) : summer ? between(6, 11) : between(8, 13)),
    direction: Math.round(between(280, 315)),
  }
})

// --- Surf rules (same as src/lib/surf.ts) ------------------------------------------------
const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180)
function windType(fromDeg, facing) {
  if (angleDiff(fromDeg, (facing + 180) % 360) <= 45) return 'offshore'
  if (angleDiff(fromDeg, facing) <= 45) return 'onshore'
  return 'cross'
}
function rating(swell, period, wind, type) {
  let r = 1
  if (swell >= 0.6 && swell <= 2.5) r++
  if (period >= 9) r++
  if (period >= 12) r++
  if (type === 'offshore' || wind < 12) r++
  if (type === 'onshore' && wind > 25) r--
  return Math.min(5, Math.max(1, r))
}

// --- Users ------------------------------------------------------------------------------------
const ACTIVITY = [...Array(30).fill('surf'), ...Array(5).fill('bodyboard'), ...Array(3).fill('kitesurf'), ...Array(2).fill('natation')]
const users = Array.from({ length: USER_COUNT }, (_, i) => {
  const base = weighted(SPOTS.map((_, s) => [s, SPOT_POPULARITY[s]]))
  const home = [base]
  for (let k = int(0, 2); k > 0; k--) home.push(Math.min(21, Math.max(0, base + int(-2, 2))))
  return {
    id: uuid('d0000000', i + 1),
    nickname: `Démo ${String(i + 1).padStart(2, '0')}`,
    activity: ACTIVITY[i],
    usual: weighted([[60, 1], [75, 1], [90, 3], [120, 2]]),
    weight: 1 / Math.pow(i + 1, 0.75), // a few regulars, many occasional surfers
    home,
    created_at: new Date(endMs - 400 * DAY_MS + i * 3 * DAY_MS).toISOString(),
  }
})

// --- Sessions ---------------------------------------------------------------------------------
const POLLUTION_WET = [['couleur_eau', 3], ['mousse', 2.5], ['dechets', 3], ['odeur', 2], ['film_huileux', 1]]
const POLLUTION_DRY = [['dechets', 4], ['mousse', 1], ['film_huileux', 1], ['odeur', 0.7], ['couleur_eau', 0.8], ['animaux_morts', 0.3]]
const SUNSCREEN = [0.1, 0.08, 0.15, 0.25, 0.45, 0.75, 0.85, 0.85, 0.55, 0.3, 0.12, 0.08]

const dayEntries = days.map((d, i) => [i, dayWeight(d)])
const userEntries = users.map((u) => [u, u.weight])
const usedUserDays = new Set()

function makeSession(n) {
  // One session per surfer per day, so the only overlaps are the planted duplicates.
  let dayIdx, user
  do {
    dayIdx = weighted(dayEntries)
    user = weighted(userEntries)
  } while (usedUserDays.has(`${user.id}|${dayIdx}`))
  usedUserDays.add(`${user.id}|${dayIdx}`)
  const day = days[dayIdx]
  const month = day.getUTCMonth()
  const spotIdx = user.home[int(0, user.home.length - 1)]
  const spot = SPOTS[spotIdx]
  const summer = month >= 4 && month <= 8

  const hour = summer ? int(7, 19) : int(9, 16)
  const minute = int(0, 11) * 5
  const start_at = parisToIso(day, hour, minute)
  const duration = Math.max(45, Math.min(150, Math.round(normal(user.usual, 22) / 5) * 5))
  const end_at = new Date(Date.parse(start_at) + duration * 60_000).toISOString()
  const mode = chance(0.55) ? 'timer' : 'manual'

  const rain = dayRain[dayIdx]
  const sw = daySwell[dayIdx]
  const windFrom = Math.round(chance(0.45) ? between(60, 140) : between(0, 360)) % 360 // morning land breeze is common
  const windSpeed = Math.round(Math.max(2, normal(summer ? 14 : 18, 8)))
  const type = windType(windFrom, spot.facing)
  const forecastHour = new Date(Math.round(Date.parse(start_at) / 3_600_000) * 3_600_000)
  const conditions = chance(0.07)
    ? null // logged offline before conditions existed / never filled
    : {
        wave_height: round1(sw.height * between(1, 1.25)),
        wave_period: Math.max(5, sw.period - 1),
        wave_direction: sw.direction,
        swell_height: sw.height,
        swell_period: sw.period,
        swell_direction: sw.direction,
        wind_speed: windSpeed,
        wind_gusts: Math.round(windSpeed * between(1.25, 1.6)),
        wind_direction: windFrom,
        wind_type: type,
        tide_trend: chance(0.5) ? 'montante' : 'descendante',
        sea_temp: round1(SEA_TEMP[month] + between(-0.6, 0.6)),
        rain_48h_mm: rain,
        rating: rating(sw.height, sw.period, windSpeed, type),
        source: 'open-meteo',
        forecast_time: forecastHour.toISOString(),
        fetched_at: new Date(Date.parse(start_at) - int(5, 90) * 60_000).toISOString(),
      }

  // Pollution is reported more often after rain (run-off, sewer overflows).
  const pollProb = rain >= 20 ? 0.5 : rain >= 10 ? 0.33 : 0.07
  const pollution = []
  if (chance(pollProb)) {
    const pool = rain >= 10 ? POLLUTION_WET : POLLUTION_DRY
    const count = chance(0.35) ? 2 : 1
    while (pollution.length < count) {
      const t = weighted(pool)
      if (!pollution.some((p) => p.type === t)) pollution.push({ type: t, severity: weighted([[1, 3], [2, 2], [3, 1]]) })
    }
  }

  const products = []
  if (chance(SUNSCREEN[month] + (user.activity === 'natation' ? 0.1 : 0))) products.push('creme_solaire')
  if (chance(0.06)) products.push('creme_hydratante')
  if (chance(0.04)) products.push('parfum_deodorant')
  if (chance(0.02)) products.push('maquillage')
  if (chance(0.015)) products.push('cigarette')

  const crowdScale = summer ? 1 : 0.25
  const jitter = () => between(-0.0012, 0.0012)
  return {
    id: uuid('d1000000', n),
    _day: dayIdx, // generator only, not written to SQL
    user_id: user.id,
    spot_id: spot.id,
    gps_lat: mode === 'timer' ? +(spot.lat + jitter()).toFixed(5) : null,
    gps_lng: mode === 'timer' ? +(spot.lng + jitter()).toFixed(5) : null,
    gps_accuracy: mode === 'timer' ? int(8, 45) : null,
    start_at,
    end_at,
    duration_min: duration,
    mode,
    crowd_swimmers: Math.round(between(0, 35) * crowdScale * (hour >= 11 && hour <= 17 ? 1 : 0.3)),
    crowd_watersports: Math.round(between(2, 25) * (summer ? 1 : 0.6)),
    crowd_boats_fishing: chance(0.15) ? int(1, 2) : 0,
    crowd_boats_leisure: summer && chance(0.25) ? int(1, 3) : 0,
    crowd_boats_sailing: summer && chance(0.12) ? 1 : 0,
    products,
    pollution,
    flags: [],
    conditions,
    device_id: `demo-device-${user.id.slice(-2)}`,
    created_at: new Date(Date.parse(end_at) + int(1, 30) * 60_000).toISOString(),
  }
}

const sessions = Array.from({ length: BASE_SESSIONS }, (_, i) => makeSession(i + 1)).sort((a, b) =>
  a.start_at.localeCompare(b.start_at),
)

// --- Planted anomalies (for the later "Data Detective" feature) -------------------------------
let next = 900
const withId = (s, extra) => ({ ...s, ...extra, id: uuid('d1000000', next++) })
const isoPlus = (iso, min) => new Date(Date.parse(iso) + min * 60_000).toISOString()

// 1–2. Exact duplicates: same user, spot and times, different ids, sent from a second
//      device (so the app's on-device duplicate check never saw them). Not flagged.
for (const src of [sessions[120], sessions[230]]) {
  sessions.push(withId(src, { device_id: `${src.device_id}-b`, created_at: isoPlus(src.created_at, 47) }))
}
// The next three reuse a session's profile, moved to an earlier day on which that
// surfer has no session, so they are not accidental duplicates or overlaps.
const dayLater = (src) => {
  // nearest earlier day on which this surfer has no session
  let k = 1
  while (usedUserDays.has(`${src.user_id}|${src._day - k}`)) k++
  usedUserDays.add(`${src.user_id}|${src._day - k}`)
  const shift = -k * 24 * 60
  const start_at = isoPlus(src.start_at, shift)
  const c = src.conditions
  const conditions = c && {
    ...c,
    forecast_time: isoPlus(c.forecast_time, shift),
    fetched_at: isoPlus(c.fetched_at, shift),
  }
  return { start_at, conditions, created_at: isoPlus(src.created_at, shift) }
}
// 3. End before start (end typed 75 min before the start).
{
  const src = sessions[60]
  const t = dayLater(src)
  sessions.push(withId(src, { ...t, end_at: isoPlus(t.start_at, -75), duration_min: -75, mode: 'manual', gps_lat: null, gps_lng: null, gps_accuracy: null, flags: ['end_before_start'] }))
}
// 4. 11 h session (timer left running).
{
  const src = sessions[180]
  const t = dayLater(src)
  sessions.push(withId(src, { ...t, end_at: isoPlus(t.start_at, 660), duration_min: 660, mode: 'timer', flags: ['long_duration'] }))
}
// 5. Missing end time.
{
  const src = sessions[260]
  sessions.push(withId(src, { ...dayLater(src), end_at: null, duration_min: null, flags: ['missing_end'] }))
}

// --- SQL output -------------------------------------------------------------------------------
const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const num = (v) => (v == null ? 'null' : String(v))
const arr = (a) => `'{${a.join(',')}}'`
const json = (v) => (v == null ? 'null' : `${q(JSON.stringify(v))}::jsonb`)

const userRows = users.map(
  (u) => `  (${q(u.id)}, ${q(u.nickname)}, ${q(u.activity)}, true, ${u.usual}, ${q(u.created_at)}, true)`,
)
const sessionRows = sessions.map((s) =>
  [
    q(s.id), q(s.user_id), q(s.spot_id), num(s.gps_lat), num(s.gps_lng), num(s.gps_accuracy),
    q(s.start_at), q(s.end_at), num(s.duration_min), q(s.mode),
    s.crowd_swimmers, s.crowd_watersports, s.crowd_boats_fishing, s.crowd_boats_leisure, s.crowd_boats_sailing,
    arr(s.products), json(s.pollution), arr(s.flags), json(s.conditions),
    q(s.device_id), q(s.created_at), q(s.created_at), q(s.created_at), 'true',
  ].join(', '),
)

const sql = `-- =============================================================================
-- SurfTrack – demo data for the "Espace Surfrider" dashboard
-- GENERATED by scripts/generate-demo-seed.mjs (end day ${END_DAY}) – do not edit by hand.
--
-- Prerequisite: schema.sql, then migrations 002 and 003.
-- Paste into Supabase > SQL Editor > Run. Idempotent (fixed ids, on conflict do nothing).
--
-- ${users.length} fake surfers, ${sessions.length} sessions (${BASE_SESSIONS} regular + ${sessions.length - BASE_SESSIONS} planted anomalies):
--   2 exact duplicates of other sessions (different id and device, not flagged),
--   1 session ending before it starts, 1 session of 11 h, 1 session without end.
-- Every row has is_demo = true. To remove the demo data:
--   delete from public.sessions where is_demo;
--   delete from public.users    where is_demo;
-- =============================================================================

insert into public.users (id, nickname, activity, consent_share, usual_duration_min, created_at, is_demo) values
${userRows.join(',\n')}
on conflict (id) do nothing;

insert into public.sessions (
  id, user_id, spot_id, gps_lat, gps_lng, gps_accuracy,
  start_at, end_at, duration_min, mode,
  crowd_swimmers, crowd_watersports, crowd_boats_fishing, crowd_boats_leisure, crowd_boats_sailing,
  products, pollution, flags, conditions,
  device_id, created_at, updated_at, synced_at, is_demo
) values
${sessionRows.map((r) => `  (${r})`).join(',\n')}
on conflict (id) do nothing;
`

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'seed', 'demo_seed.sql')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, sql)

// Summary, to sanity-check the patterns.
const inSeason = (iso) => {
  const d = new Date(iso)
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate()
  return md >= 615 && md <= 915
}
const polluted = sessions.filter((s) => s.pollution.length)
const wet = sessions.filter((s) => s.conditions && s.conditions.rain_48h_mm >= 10)
const dry = sessions.filter((s) => s.conditions && s.conditions.rain_48h_mm < 10)
const pct = (a, b) => `${Math.round((100 * a) / b)} %`
console.log(`wrote ${out}`)
console.log(`users ${users.length}, sessions ${sessions.length}, active surfers ${new Set(sessions.map((s) => s.user_id)).size}`)
console.log(`off-season ${pct(sessions.filter((s) => !inSeason(s.start_at)).length, sessions.length)}`)
console.log(`pollution overall ${pct(polluted.length, sessions.length)}, after rain ${pct(wet.filter((s) => s.pollution.length).length, wet.length)} (n=${wet.length}), dry ${pct(dry.filter((s) => s.pollution.length).length, dry.length)} (n=${dry.length}), no conditions ${sessions.filter((s) => !s.conditions).length}`)
console.log(`weekend ${pct(sessions.filter((s) => [0, 6].includes(new Date(s.start_at).getUTCDay())).length, sessions.length)}, sunscreen ${pct(sessions.filter((s) => s.products.includes('creme_solaire')).length, sessions.length)}`)
