// French UI labels for the stored codes (codes stay stable in the database).
import type { Activity, Crowd, PollutionType, Product, Severity } from '../db/types'

export const ACTIVITY_LABELS: Record<Activity, string> = {
  surf: 'Surf',
  bodyboard: 'Bodyboard',
  kitesurf: 'Kitesurf',
  natation: 'Natation',
  autre: 'Autre',
}

export const POLLUTION_LABELS: Record<PollutionType, string> = {
  dechets: 'Déchets',
  mousse: 'Mousse',
  couleur_eau: 'Couleur de l’eau anormale',
  odeur: 'Odeur',
  film_huileux: 'Film huileux',
  animaux_morts: 'Animaux morts',
}

export const SEVERITY_LABELS: Record<Severity, string> = {
  1: 'Un peu',
  2: 'Moyen',
  3: 'Beaucoup',
}

export const CROWD_LABELS: Record<keyof Crowd, string> = {
  crowd_swimmers: 'Baigneurs',
  crowd_watersports: 'Pratiquants d’activités nautiques',
  crowd_boats_fishing: 'Bateaux de pêche',
  crowd_boats_leisure: 'Bateaux de loisir',
  crowd_boats_sailing: 'Bateaux à voile',
}

export const PRODUCT_LABELS: Record<Product, string> = {
  creme_solaire: 'Crème solaire',
  parfum_deodorant: 'Parfum / Déodorant',
  creme_hydratante: 'Crème hydratante',
  maquillage: 'Maquillage',
  essence: 'Essence',
  cigarette: 'Cigarette',
  engrais_pesticides: 'Engrais / Pesticides',
  peintures: 'Peintures',
  autre: 'Autre',
}
