export interface LatLng {
  lat: number
  lng: number
}

const EARTH_RADIUS_M = 6_371_000

/** Great-circle distance in metres (haversine). */
export function distanceM(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

/** "350 m", "2,4 km" */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`
  return `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km`
}

/** Nearest item to `from`, or null for an empty list. */
export function nearest<T extends LatLng>(items: T[], from: LatLng): (T & { distance_m: number }) | null {
  return sortByDistance(items, from)[0] ?? null
}

/** Items sorted by distance to `from`, nearest first. */
export function sortByDistance<T extends LatLng>(items: T[], from: LatLng): Array<T & { distance_m: number }> {
  return items
    .map((it) => ({ ...it, distance_m: distanceM(from, it) }))
    .sort((x, y) => x.distance_m - y.distance_m)
}
