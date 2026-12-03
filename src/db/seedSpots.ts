import type { Spot } from './types'

// Same list and UUIDs as the seed in supabase/schema.sql. Shipped with the app
// so spot detection works offline on first launch. Keep both in sync.
//
// facing_deg: direction the beach faces toward the sea.
// forecast_lat/lng: ~800 m offshore along facing_deg. Every point was checked
// against the Open-Meteo marine API (non-null waves, swell, SST, sea level).
type Row = [n: number, name: string, city: string, lat: number, lng: number, facing: number, flat: number, flng: number]

const RAW: Row[] = [
  [1, 'Hendaye – Grande Plage', 'Hendaye', 43.3747, -1.7731, 330, 43.3809, -1.778],
  [2, 'Sainte-Barbe', 'Saint-Jean-de-Luz', 43.3925, -1.661, 320, 43.398, -1.6674],
  [3, 'Lafitenia', 'Saint-Jean-de-Luz', 43.4053, -1.629, 320, 43.4108, -1.6354],
  [4, 'Parlementia', 'Guéthary', 43.4258, -1.6106, 295, 43.4288, -1.6196],
  [5, 'Bidart – Plage du Centre', 'Bidart', 43.4387, -1.5937, 290, 43.4412, -1.603],
  [6, 'Ilbarritz', 'Bidart', 43.458, -1.577, 290, 43.4605, -1.5863],
  [7, 'Marbella', 'Biarritz', 43.4655, -1.573, 285, 43.4674, -1.5826],
  [8, 'Côte des Basques', 'Biarritz', 43.478, -1.567, 280, 43.4792, -1.5768],
  [9, 'Grande Plage de Biarritz', 'Biarritz', 43.4836, -1.5583, 300, 43.4872, -1.5669],
  [10, "Sables d'Or", 'Anglet', 43.5, -1.542, 285, 43.5019, -1.5516],
  [11, 'Les Cavaliers', 'Anglet', 43.521, -1.531, 285, 43.5229, -1.5406],
  [12, 'La Barre', 'Anglet', 43.527, -1.525, 285, 43.5289, -1.5346],
  [13, 'Plage du Métro', 'Tarnos', 43.544, -1.507, 280, 43.5452, -1.5168],
  [14, 'Ondres Plage', 'Ondres', 43.577, -1.488, 280, 43.5782, -1.4978],
  [15, 'Labenne Océan', 'Labenne', 43.596, -1.47, 280, 43.5972, -1.4798],
  [16, 'La Piste', 'Capbreton', 43.637, -1.45, 280, 43.6382, -1.4598],
  [17, 'La Gravière', 'Soorts-Hossegor', 43.671, -1.443, 280, 43.6722, -1.4528],
  [18, 'La Nord', 'Soorts-Hossegor', 43.679, -1.442, 280, 43.6802, -1.4518],
  [19, 'Les Estagnots', 'Seignosse', 43.693, -1.438, 280, 43.6942, -1.4478],
  [20, 'Le Penon', 'Seignosse', 43.714, -1.433, 280, 43.7152, -1.4428],
  [21, 'Vieux-Boucau – Plage Nord', 'Vieux-Boucau-les-Bains', 43.788, -1.411, 280, 43.7892, -1.4208],
  [22, 'Moliets Plage', 'Moliets-et-Maâ', 43.852, -1.392, 280, 43.8532, -1.4018],
]

const SEED_CREATED_AT = '2026-12-03T00:00:00.000Z'

export const SEED_SPOTS: Spot[] = RAW.map(([n, name, city, lat, lng, facing, flat, flng]) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  name,
  city,
  lat,
  lng,
  forecast_lat: flat,
  forecast_lng: flng,
  facing_deg: facing,
  created_by: null,
  is_seed: true,
  created_at: SEED_CREATED_AT,
  // Seed spots already exist in Supabase (inserted by schema.sql): never pushed.
  sync_status: 'synced',
  local_rev: 0,
}))
