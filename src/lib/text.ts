/** Lower-case and strip accents, for accent-insensitive search ("graviere" finds "La Gravière"). */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}
