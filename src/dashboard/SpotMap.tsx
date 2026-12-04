// Leaflet + OpenStreetMap map: one marker per spot.
// Size = number of sessions (the number is written inside), colour = pollution rate.
// Plain Leaflet (BSD-2) rather than react-leaflet, whose licence is not OSI-approved.

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { POLLUTION_LABELS } from '../lib/labels'
import type { SpotStats } from '../lib/stats'
import { fmtHours, fmtInt, fmtPct } from './format'
import d from './dashboard.module.css'

const POLLUTION_BINS = [
  { max: 10, color: '#1b6e45', label: 'moins de 10 %' },
  { max: 25, color: '#a35200', label: '10 à 25 %' },
  { max: Infinity, color: '#a3001b', label: '25 % ou plus' },
] as const

const binFor = (pct: number | null) => POLLUTION_BINS.find((b) => (pct ?? 0) < b.max) ?? POLLUTION_BINS[2]

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function popupHtml(s: SpotStats): string {
  const types = s.topPollution.length
    ? s.topPollution.map((t) => `${esc(POLLUTION_LABELS[t.key] ?? t.key)} (${t.count})`).join(', ')
    : 'aucune'
  return `<div class="${d.popup}">
    <strong>${esc(s.spot_name)}</strong>${s.spot_city ? `<br><span>${esc(s.spot_city)}</span>` : ''}
    <dl>
      <dt>Sessions</dt><dd>${fmtInt(s.sessions)}</dd>
      <dt>Exposition</dt><dd>${fmtHours(s.hours)}</dd>
      <dt>Avec pollution</dt><dd>${fmtPct(s.pollution.pct)} (${fmtInt(s.pollution.part)})</dd>
      <dt>Pollutions principales</dt><dd>${types}</dd>
    </dl>
  </div>`
}

export function SpotMap({ spots }: { spots: SpotStats[] }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const markers = useRef(new Map<string, L.Marker>())

  /** From the table: zoom on the spot and open its popup. */
  const openSpot = (spotId: string) => {
    const marker = markers.current.get(spotId)
    if (!marker || !map.current) return
    el.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    map.current.setView(marker.getLatLng(), Math.max(map.current.getZoom(), 12))
    marker.openPopup()
  }

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { scrollWheelZoom: false, center: [43.6, -1.5], zoom: 9 })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>',
    }).addTo(m)
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    map.current = m
    layer.current = L.layerGroup().addTo(m)
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    const g = layer.current
    if (!m || !g) return
    g.clearLayers()
    markers.current.clear()
    const max = Math.max(1, ...spots.map((s) => s.sessions))
    // Smallest first so big markers don't hide small ones.
    for (const s of [...spots].sort((a, b) => b.sessions - a.sessions)) {
      const size = Math.round(24 + 22 * Math.sqrt(s.sessions / max))
      const bin = binFor(s.pollution.pct)
      const icon = L.divIcon({
        className: d.markerWrap,
        html: `<span class="${d.marker}" style="width:${size}px;height:${size}px;background:${bin.color}">${s.sessions}</span>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
      })
      const marker = L.marker([s.lat, s.lng], {
        icon,
        title: `${s.spot_name} : ${s.sessions} sessions, ${fmtPct(s.pollution.pct)} avec pollution`,
        alt: s.spot_name,
        keyboard: true,
      })
        .bindPopup(popupHtml(s))
        .addTo(g)
      markers.current.set(s.spot_id, marker)
    }
    if (spots.length) {
      m.fitBounds(L.latLngBounds(spots.map((s) => [s.lat, s.lng] as [number, number])).pad(0.15), { maxZoom: 12 })
    }
  }, [spots])

  return (
    <section className={d.section} aria-labelledby="map-title">
      <h2 id="map-title" className={d.sectionTitle}>
        Carte des spots
      </h2>
      <p className={d.caption}>
        Chaque cercle est un spot : sa taille et le nombre inscrit indiquent le nombre de sessions, sa couleur la part
        des sessions avec une pollution signalée. Cliquer sur un spot (ou sur son nom dans le tableau) pour le détail.
      </p>
      <div className={d.mapLayout}>
        <div ref={el} className={d.map} role="region" aria-label="Carte interactive des spots" />
        <div className={d.spotTableWrap}>
          <table className={d.spotTable}>
            <caption className="visually-hidden">Chiffres par spot</caption>
            <thead>
              <tr>
                <th scope="col">Spot</th>
                <th scope="col">Sessions</th>
                <th scope="col">Exposition</th>
                <th scope="col">% pollution</th>
              </tr>
            </thead>
            <tbody>
              {[...spots]
                .sort((a, b) => b.sessions - a.sessions || a.spot_name.localeCompare(b.spot_name))
                .map((s) => (
                  <tr key={s.spot_id}>
                    <th scope="row">
                      <button type="button" className={d.spotLink} onClick={() => openSpot(s.spot_id)}>
                        {s.spot_name}
                      </button>
                    </th>
                    <td>{fmtInt(s.sessions)}</td>
                    <td>{fmtHours(s.hours)}</td>
                    <td>
                      <span className={d.legendDot} style={{ background: binFor(s.pollution.pct).color }} aria-hidden="true" />{' '}
                      {fmtPct(s.pollution.pct)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      <ul className={d.legend} aria-label="Légende de la carte">
        {POLLUTION_BINS.map((b) => (
          <li key={b.label}>
            <span className={d.legendDot} style={{ background: b.color }} aria-hidden="true" />
            {b.label} de sessions avec pollution
          </li>
        ))}
      </ul>
    </section>
  )
}
