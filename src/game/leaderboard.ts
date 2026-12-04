// Local, anonymous leaderboard per spot: every run played on this device
// (e.g. friends passing the phone around) gets a random surfer handle.
// No names are ever asked, nothing leaves the device.

export interface BoardEntry {
  id: string
  handle: string
  score: number
}

export interface BoardRow extends BoardEntry {
  rank: number
  me: boolean
}

const KEEP = 20
const key = (spot: string) => `nettoie_board_${spot}`

/** "Surfeur #402", "Gardien La Piste", "Waterman #18"… */
export function randomHandle(spotName: string, rand = Math.random): string {
  const n = 1 + Math.floor(rand() * 499)
  const kinds = [`Surfeur #${n}`, `Waterman #${n}`, `Sentinelle #${n}`, `Gardien ${spotName}`, `Rideuse #${n}`]
  return kinds[Math.floor(rand() * kinds.length)]
}

/** Adds the run, keeps the best KEEP. Pure (tested). */
export function addRun(list: BoardEntry[], run: BoardEntry): BoardEntry[] {
  return [...list, run].sort((a, b) => b.score - a.score).slice(0, KEEP)
}

/** Top `n`; the current run is always shown ("Toi"), at its real rank if outside the top. */
export function topRows(list: BoardEntry[], meId: string, n = 4): BoardRow[] {
  const rows = list.map((e, i) => ({ ...e, rank: i + 1, me: e.id === meId }))
  const top = rows.slice(0, n)
  const me = rows.find((r) => r.me)
  if (me && !top.some((r) => r.me)) top[n - 1] = me
  return top
}

export function loadBoard(spot: string): BoardEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(spot)) ?? '[]') as unknown
    return Array.isArray(v) ? (v as BoardEntry[]).filter((e) => typeof e?.score === 'number') : []
  } catch {
    return []
  }
}

export function saveRun(spot: string, spotName: string, score: number): { list: BoardEntry[]; id: string } {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const list = addRun(loadBoard(spot), { id, handle: randomHandle(spotName), score })
  try {
    localStorage.setItem(key(spot), JSON.stringify(list))
  } catch {
    // storage full / private mode: the board just isn't kept
  }
  return { list, id }
}
