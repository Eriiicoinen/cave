// Côté ludique : régions (Tour de France), badges, défi du mois, bilan de l'année.
import type { Movement, Wine } from './cellar'
import { garde } from './garde'
import { norm } from './match'

/** Régions viticoles françaises, placées grossièrement comme sur une carte (colonne, rangée). */
export const REGIONS: { name: string; x: number; y: number; aliases: string[] }[] = [
  { name: 'Champagne', x: 3, y: 1, aliases: ['champagne'] },
  { name: 'Lorraine', x: 4, y: 1, aliases: ['lorraine', 'moselle', 'toul'] },
  { name: 'Alsace', x: 5, y: 1, aliases: ['alsace'] },
  { name: 'Loire', x: 1, y: 2, aliases: ['loire', 'val de loire', 'vallee de la loire', 'touraine', 'anjou', 'nantais', 'sancerre', 'saumur'] },
  { name: 'Bourgogne', x: 3, y: 2, aliases: ['bourgogne', 'burgundy', 'chablis'] },
  { name: 'Jura', x: 4, y: 2, aliases: ['jura'] },
  { name: 'Beaujolais', x: 3, y: 3, aliases: ['beaujolais'] },
  { name: 'Savoie', x: 4, y: 3, aliases: ['savoie', 'bugey'] },
  { name: 'Bordeaux', x: 1, y: 3, aliases: ['bordeaux', 'bordelais', 'medoc', 'saint emilion', 'graves'] },
  { name: 'Rhône', x: 3, y: 4, aliases: ['rhone', 'vallee du rhone', 'cotes du rhone'] },
  { name: 'Sud-Ouest', x: 1, y: 4, aliases: ['sud ouest', 'cahors', 'madiran', 'gaillac', 'jurancon', 'bergerac'] },
  { name: 'Provence', x: 4, y: 4, aliases: ['provence', 'bandol'] },
  { name: 'Languedoc', x: 2, y: 5, aliases: ['languedoc', 'languedoc roussillon', 'pays d oc'] },
  { name: 'Roussillon', x: 1, y: 5, aliases: ['roussillon'] },
  { name: 'Corse', x: 5, y: 5, aliases: ['corse', 'corsica'] },
]

export function regionOf(w: Pick<Wine, 'region' | 'country'>) {
  if (w.country && norm(w.country) !== 'france') return null
  const r = norm(w.region)
  if (!r) return null
  return REGIONS.find((x) => x.aliases.some((a) => r === a || r.includes(a)))?.name ?? null
}

type Drunk = { m: Movement; w: Wine; date: Date }

export function drunkList(movements: Movement[], wines: Map<string, Wine>): Drunk[] {
  return movements
    .filter((m) => m.kind === 'out' && m.reason === 'bue')
    .flatMap((m) => {
      const w = wines.get(m.wine_id)
      return w ? [{ m, w, date: new Date(m.at) }] : []
    })
}

export type Badge = { id: string; emoji: string; title: string; how: string; done: boolean; progress?: string }

export function badges(movements: Movement[], wines: Wine[]): Badge[] {
  const byId = new Map(wines.map((w) => [w.id, w]))
  const drunk = drunkList(movements, byId)
  const regionsTasted = new Set(drunk.map((d) => regionOf(d.w)).filter(Boolean))
  const grapes = new Set(drunk.flatMap((d) => d.w.grapes.map((g) => norm(g))))
  const countries = new Set(drunk.map((d) => norm(d.w.country)))
  const patient = drunk.some((d) => d.w.vintage && d.date.getFullYear() - d.w.vintage >= 10)
  const atPeak = drunk.filter((d) => garde(d.w, d.date.getFullYear()) === 'apogee').length
  const sommelier = drunk.filter((d) => d.m.rating === 5 && d.m.dish).length
  const entries = movements.filter((m) => m.kind === 'in').reduce((n, m) => n + m.quantity, 0)
  const hearts = movements.filter((m) => m.favorite).length
  const festive = drunk.some((d) => d.w.color === 'bulles' && d.date.getMonth() === 11)
  const colors = new Set(drunk.map((d) => d.w.color))
  return [
    { id: 'premier', emoji: '🍾', title: 'Premier pas', how: 'Faire entrer une première bouteille', done: entries > 0 },
    { id: 'premiere-sortie', emoji: '🥂', title: 'Santé !', how: 'Boire une première bouteille de la cave', done: drunk.length > 0 },
    { id: 'tour', emoji: '🗺️', title: 'Tour de France', how: `Goûter les ${REGIONS.length} régions`, done: regionsTasted.size >= REGIONS.length, progress: `${regionsTasted.size}/${REGIONS.length}` },
    { id: 'explorateur', emoji: '🍇', title: 'Explorateur', how: 'Goûter 10 cépages différents', done: grapes.size >= 10, progress: `${Math.min(grapes.size, 10)}/10` },
    { id: 'arc', emoji: '🌈', title: 'Arc-en-ciel', how: 'Boire un rouge, un blanc, un rosé, des bulles et un doux', done: ['rouge', 'blanc', 'rosé', 'bulles', 'doux'].every((c) => colors.has(c as Wine['color'])), progress: `${['rouge', 'blanc', 'rosé', 'bulles', 'doux'].filter((c) => colors.has(c as Wine['color'])).length}/5` },
    { id: 'patient', emoji: '⏳', title: 'Patient', how: 'Boire une bouteille de plus de 10 ans', done: patient },
    { id: 'apogee', emoji: '🎯', title: 'Pile à l\'apogée', how: 'Boire 5 bouteilles à leur apogée', done: atPeak >= 5, progress: `${Math.min(atPeak, 5)}/5` },
    { id: 'sommelier', emoji: '🏅', title: 'Sommelier', how: '5 accords mets-vins notés 5/5', done: sommelier >= 5, progress: `${Math.min(sommelier, 5)}/5` },
    { id: 'coeur', emoji: '❤️', title: 'Coup de foudre', how: 'Avoir 3 coups de cœur', done: hearts >= 3, progress: `${Math.min(hearts, 3)}/3` },
    { id: 'voyage', emoji: '✈️', title: 'Globe-trotter', how: 'Boire des vins de 3 pays', done: countries.size >= 3, progress: `${Math.min(countries.size, 3)}/3` },
    { id: 'fete', emoji: '🎄', title: 'Bulles de fête', how: 'Ouvrir des bulles en décembre', done: festive },
    { id: 'cave', emoji: '🏰', title: 'Belle cave', how: 'Faire entrer 50 bouteilles', done: entries >= 50, progress: `${Math.min(entries, 50)}/50` },
  ]
}

export type Challenge = { emoji: string; title: string; done: boolean }

/** Défi du mois : un défi différent chaque mois, vérifié avec les sorties du mois. */
export function monthChallenge(movements: Movement[], wines: Wine[], now = new Date()): Challenge {
  const byId = new Map(wines.map((w) => [w.id, w]))
  const drunk = drunkList(movements, byId)
  const thisMonth = drunk.filter((d) => d.date.getFullYear() === now.getFullYear() && d.date.getMonth() === now.getMonth())
  const before = drunk.filter((d) => d.date < new Date(now.getFullYear(), now.getMonth(), 1))
  const oldRegions = new Set(before.map((d) => regionOf(d.w)).filter(Boolean))
  const list: Challenge[] = [
    { emoji: '🗺️', title: 'Ouvre une bouteille d\'une région jamais goûtée', done: thisMonth.some((d) => { const r = regionOf(d.w); return !!r && !oldRegions.has(r) }) },
    { emoji: '🎯', title: 'Bois une bouteille à son apogée', done: thisMonth.some((d) => garde(d.w, now.getFullYear()) === 'apogee') },
    { emoji: '🍽️', title: 'Note un accord avec un plat de ton menu', done: thisMonth.some((d) => d.m.rating && d.m.week_item_id) },
    { emoji: '🫧', title: 'Ouvre des bulles sans attendre une occasion', done: thisMonth.some((d) => d.w.color === 'bulles') },
    { emoji: '🍋', title: 'Ose un blanc avec un plat où tu aurais mis du rouge', done: thisMonth.some((d) => d.w.color === 'blanc' && d.m.dish) },
    { emoji: '⏰', title: 'Sauve une bouteille qui arrive en fin de garde', done: thisMonth.some((d) => ['vite', 'passe'].includes(garde(d.w, now.getFullYear()))) },
  ]
  return list[(now.getFullYear() * 12 + now.getMonth()) % list.length]
}
