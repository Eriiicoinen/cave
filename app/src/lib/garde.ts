import type { Wine } from './cellar'

export type GardeKey = 'passe' | 'vite' | 'apogee' | 'pret' | 'garder' | 'inconnu'

export const GARDE: Record<GardeKey, { label: string; short: string; emoji: string }> = {
  passe: { label: 'À boire d\'urgence', short: 'Urgent', emoji: '🔴' },
  vite: { label: 'À boire cette année', short: 'Bientôt', emoji: '🟠' },
  apogee: { label: 'À son apogée', short: 'Apogée', emoji: '🟢' },
  pret: { label: 'Prêt à boire', short: 'Prêt', emoji: '🟢' },
  garder: { label: 'À garder', short: 'Garder', emoji: '🔵' },
  inconnu: { label: 'Garde inconnue', short: '?', emoji: '⚪' },
}

export const thisYear = () => new Date().getFullYear()

type G = Pick<Wine, 'drink_from' | 'peak_from' | 'peak_until' | 'drink_until'>

export function garde(w: G, year = thisYear()): GardeKey {
  if (w.drink_until && year > w.drink_until) return 'passe'
  if (w.drink_until && year >= w.drink_until) return 'vite'
  if (w.peak_until && year > w.peak_until) return 'vite'
  if (w.peak_from && w.peak_until && year >= w.peak_from && year <= w.peak_until) return 'apogee'
  if (w.drink_from && year < w.drink_from) return 'garder'
  if (!w.drink_from && !w.drink_until && !w.peak_from) return 'inconnu'
  return 'pret'
}

/** Texte détaillé : « À garder jusqu'en 2027 », « Apogée 2026–2030 »… */
export function gardeText(w: G, year = thisYear()) {
  const k = garde(w, year)
  if (k === 'garder') return `À garder, prêt en ${w.drink_from}`
  if (k === 'apogee') return `À son apogée (${w.peak_from}–${w.peak_until})`
  if (k === 'vite') return w.drink_until ? `À boire avant fin ${w.drink_until}` : 'Apogée passée, à boire'
  if (k === 'passe') return `Passé depuis ${w.drink_until} : à boire vite`
  if (k === 'pret') return w.drink_until ? `Prêt, jusqu'en ${w.drink_until}` : 'Prêt à boire'
  return GARDE.inconnu.label
}

/** Tri : le plus urgent d'abord (années restantes), inconnus à la fin. */
export function urgency(w: G, year = thisYear()) {
  const k = garde(w, year)
  if (k === 'inconnu') return 1000
  if (k === 'garder') return 100 + ((w.drink_from ?? year) - year)
  return (w.drink_until ?? w.peak_until ?? year + 20) - year
}

export const drinkable = (w: G) => garde(w) !== 'garder'
