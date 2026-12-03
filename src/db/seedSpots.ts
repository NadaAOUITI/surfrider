import type { Spot } from './types'

// Same list and UUIDs as the seed in supabase/schema.sql. Shipped with the app
// so spot detection works offline on first launch. Keep both in sync.
const RAW: Array<[number, string, string, number, number]> = [
  [1, 'Hendaye – Grande Plage', 'Hendaye', 43.3747, -1.7731],
  [2, 'Sainte-Barbe', 'Saint-Jean-de-Luz', 43.3925, -1.661],
  [3, 'Lafitenia', 'Saint-Jean-de-Luz', 43.4053, -1.629],
  [4, 'Parlementia', 'Guéthary', 43.4258, -1.6106],
  [5, 'Bidart – Plage du Centre', 'Bidart', 43.4387, -1.5937],
  [6, 'Ilbarritz', 'Bidart', 43.458, -1.577],
  [7, 'Marbella', 'Biarritz', 43.4655, -1.573],
  [8, 'Côte des Basques', 'Biarritz', 43.478, -1.567],
  [9, 'Grande Plage de Biarritz', 'Biarritz', 43.4836, -1.5583],
  [10, "Sables d'Or", 'Anglet', 43.5, -1.542],
  [11, 'Les Cavaliers', 'Anglet', 43.521, -1.531],
  [12, 'La Barre', 'Anglet', 43.527, -1.525],
  [13, 'Plage du Métro', 'Tarnos', 43.544, -1.507],
  [14, 'Ondres Plage', 'Ondres', 43.577, -1.488],
  [15, 'Labenne Océan', 'Labenne', 43.596, -1.47],
  [16, 'La Piste', 'Capbreton', 43.637, -1.45],
  [17, 'La Gravière', 'Soorts-Hossegor', 43.671, -1.443],
  [18, 'La Nord', 'Soorts-Hossegor', 43.679, -1.442],
  [19, 'Les Estagnots', 'Seignosse', 43.693, -1.438],
  [20, 'Le Penon', 'Seignosse', 43.714, -1.433],
  [21, 'Vieux-Boucau – Plage Nord', 'Vieux-Boucau-les-Bains', 43.788, -1.411],
  [22, 'Moliets Plage', 'Moliets-et-Maâ', 43.852, -1.392],
]

const SEED_CREATED_AT = '2026-12-03T00:00:00.000Z'

export const SEED_SPOTS: Spot[] = RAW.map(([n, name, city, lat, lng]) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  name,
  city,
  lat,
  lng,
  created_by: null,
  is_seed: true,
  created_at: SEED_CREATED_AT,
  // Seed spots already exist in Supabase (inserted by schema.sql): never pushed.
  sync_status: 'synced',
  local_rev: 0,
}))
