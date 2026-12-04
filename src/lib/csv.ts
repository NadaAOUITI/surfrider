// Anonymised CSV export of dashboard sessions.
// Excel-friendly for French locales: UTF-8 with BOM, ";" separator, decimal comma,
// CRLF line endings. No nickname and no user id: only the hashed pseudonym.

import { POLLUTION_TYPES, PRODUCTS } from '../db/types'
import { ACTIVITY_LABELS, POLLUTION_LABELS, PRODUCT_LABELS } from './labels'
import { FLAG_LABELS } from './flagLabels'
import { inSeason, localParts, MONITORING_SEASON, type DashSession, type Season } from './stats'

const BOM = '﻿'
const SEP = ';'

/** Quote a field when it contains the separator, quotes or line breaks. */
export function csvField(v: string | number | boolean | null | undefined): string {
  if (v == null) return ''
  const s = typeof v === 'number' ? String(v).replace('.', ',') : typeof v === 'boolean' ? (v ? 'oui' : 'non') : v
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** "2026-07-20 10:00" in Paris time (sortable, read as a date by spreadsheets). */
export function csvDate(iso: string | null): string {
  if (!iso) return ''
  const p = localParts(iso)
  const z = (n: number) => String(n).padStart(2, '0')
  return `${p.year}-${z(p.month)}-${z(p.day)} ${z(p.hour)}:${z(p.minute)}`
}

const WIND_FR = { offshore: 'offshore', onshore: 'onshore', cross: 'side-shore' } as const

interface Column {
  header: string
  value: (s: DashSession) => string | number | boolean | null | undefined
}

function columns(season: Season): Column[] {
  const c = (s: DashSession) => s.conditions
  return [
    { header: 'Identifiant session', value: (s) => s.id },
    { header: 'Surfeur (pseudonyme)', value: (s) => s.surfer_pseudo },
    { header: 'Activité', value: (s) => ACTIVITY_LABELS[s.activity] ?? s.activity },
    { header: 'Spot', value: (s) => s.spot_name },
    { header: 'Commune', value: (s) => s.spot_city },
    { header: 'Latitude spot', value: (s) => s.spot_lat },
    { header: 'Longitude spot', value: (s) => s.spot_lng },
    { header: 'Début (heure de Paris)', value: (s) => csvDate(s.start_at) },
    { header: 'Fin (heure de Paris)', value: (s) => csvDate(s.end_at) },
    { header: 'Durée (min)', value: (s) => s.duration_min },
    { header: 'Mode de saisie', value: (s) => (s.mode === 'timer' ? 'chrono' : 'manuel') },
    { header: 'Hors saison de surveillance', value: (s) => !inSeason(s.start_at, season) },
    { header: 'Baigneurs', value: (s) => s.crowd_swimmers },
    { header: 'Pratiquants nautiques', value: (s) => s.crowd_watersports },
    { header: 'Bateaux de pêche', value: (s) => s.crowd_boats_fishing },
    { header: 'Bateaux de loisir', value: (s) => s.crowd_boats_leisure },
    { header: 'Bateaux à voile', value: (s) => s.crowd_boats_sailing },
    { header: 'Pollution signalée', value: (s) => s.pollution.length > 0 },
    // One column per pollution type: severity 1–3, empty when not reported.
    ...POLLUTION_TYPES.map((t) => ({
      header: `Pollution – ${POLLUTION_LABELS[t]} (gravité 1-3)`,
      value: (s: DashSession) => s.pollution.find((p) => p.type === t)?.severity,
    })),
    // One column per product: oui / non.
    ...PRODUCTS.map((p) => ({
      header: `Produit – ${PRODUCT_LABELS[p]}`,
      value: (s: DashSession) => s.products.includes(p),
    })),
    {
      header: 'Signalements',
      value: (s) => s.flags.map((f) => FLAG_LABELS[f] ?? f).join(', '),
    },
    { header: 'Conditions disponibles', value: (s) => s.conditions != null },
    { header: 'Hauteur des vagues (m)', value: (s) => c(s)?.wave_height },
    { header: 'Période des vagues (s)', value: (s) => c(s)?.wave_period },
    { header: 'Direction des vagues (°)', value: (s) => c(s)?.wave_direction },
    { header: 'Hauteur de houle (m)', value: (s) => c(s)?.swell_height },
    { header: 'Période de houle (s)', value: (s) => c(s)?.swell_period },
    { header: 'Direction de houle (°)', value: (s) => c(s)?.swell_direction },
    { header: 'Vent (km/h)', value: (s) => c(s)?.wind_speed },
    { header: 'Rafales (km/h)', value: (s) => c(s)?.wind_gusts },
    { header: 'Direction du vent (°)', value: (s) => c(s)?.wind_direction },
    { header: 'Type de vent', value: (s) => (c(s)?.wind_type ? WIND_FR[c(s)!.wind_type!] : null) },
    { header: 'Marée', value: (s) => c(s)?.tide_trend },
    { header: 'Température de l’eau (°C)', value: (s) => c(s)?.sea_temp },
    { header: 'Pluie sur 48 h (mm)', value: (s) => c(s)?.rain_48h_mm },
    { header: 'Note de surf (1-5)', value: (s) => c(s)?.rating },
    { header: 'Heure de la prévision (heure de Paris)', value: (s) => csvDate(c(s)?.forecast_time ?? null) },
    { header: 'Source des conditions', value: (s) => (c(s) ? 'Open-Meteo' : null) },
    { header: 'Données de démonstration', value: (s) => s.is_demo },
    { header: 'Enregistrée le (heure de Paris)', value: (s) => csvDate(s.created_at) },
  ]
}

export function sessionsToCsv(sessions: DashSession[], season: Season = MONITORING_SEASON): string {
  const cols = columns(season)
  const lines = [cols.map((col) => csvField(col.header)).join(SEP)]
  for (const s of sessions) lines.push(cols.map((col) => csvField(col.value(s))).join(SEP))
  return BOM + lines.join('\r\n') + '\r\n'
}

/** Triggers a download in the browser. */
export function downloadCsv(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
