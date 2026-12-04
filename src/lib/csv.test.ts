import { describe, expect, it } from 'vitest'
import { csvField, sessionsToCsv } from './csv'
import type { DashSession } from './stats'

const s: DashSession = {
  id: 'abc', surfer_pseudo: 'S-123', activity: 'surf', spot_id: 'x', spot_name: 'Sables d’Or; "plage"', spot_city: 'Anglet',
  spot_lat: 43.5, spot_lng: -1.542, start_at: '2026-01-10T09:00:00Z', end_at: null, duration_min: null, mode: 'timer',
  crowd_swimmers: 2, crowd_watersports: 5, crowd_boats_fishing: 0, crowd_boats_leisure: 0, crowd_boats_sailing: 0,
  products: ['creme_solaire'], pollution: [{ type: 'mousse', severity: 2 }], flags: ['missing_end'], conditions: null,
  is_demo: true, created_at: '2026-01-10T11:00:00Z',
}

describe('csv', () => {
  it('quotes fields with separators or quotes, uses decimal commas', () => {
    expect(csvField('a;b')).toBe('"a;b"')
    expect(csvField('dit "oui"')).toBe('"dit ""oui"""')
    expect(csvField(1.5)).toBe('1,5')
    expect(csvField(null)).toBe('')
    expect(csvField(true)).toBe('oui')
  })
  it('builds an anonymised, Excel-friendly file', () => {
    const csv = sessionsToCsv([s])
    expect(csv.startsWith('﻿')).toBe(true)
    const [header, row] = csv.slice(1).split('\r\n')
    const h = header.split(';')
    expect(h).toContain('Surfeur (pseudonyme)')
    expect(h).toContain('Pollution – Mousse (gravité 1-3)')
    expect(h.some((x) => /user|pseudo$|nickname|surnom/i.test(x))).toBe(false)
    expect(row).toContain('S-123')
    expect(row).toContain('"Sables d’Or; ""plage"""')
    expect(row).toContain('2026-01-10 10:00') // Paris time
    expect(row).toContain('Heure de fin manquante')
    // same number of fields as headers (separators inside quotes don't count)
    expect(row.replace(/"(?:[^"]|"")*"/g, 'q').split(';').length).toBe(h.length)
  })
})
