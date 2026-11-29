import type { Wine, WineFields } from './cellar'

export function norm(s: string | null | undefined) {
  return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'chateau', 'domaine', 'aoc', 'aop', 'cru', 'vin', 'cuvee', 'clos', 'maison'])
const tokens = (s: string) => new Set(norm(s).split(' ').filter((t) => t.length > 1 && !STOP.has(t)))

type Named = Pick<WineFields, 'producer' | 'cuvee' | 'appellation' | 'vintage' | 'color'>

/** Ressemblance 0–1 entre deux vins (mots communs du domaine, de la cuvée et de l'appellation). */
export function similarity(a: Named, b: Named) {
  const ta = tokens(`${a.producer ?? ''} ${a.cuvee ?? ''} ${a.appellation ?? ''}`)
  const tb = tokens(`${b.producer ?? ''} ${b.cuvee ?? ''} ${b.appellation ?? ''}`)
  if (!ta.size || !tb.size) return 0
  let common = 0
  for (const t of ta) if (tb.has(t)) common++
  let score = common / Math.min(ta.size, tb.size)
  if (a.color !== b.color) score *= 0.6
  return score
}

/** Même cuvée et même millésime : on ajoute à la fiche existante plutôt que d'en créer une. */
export function findSame(draft: Named, wines: Wine[]) {
  return wines.find((w) => w.vintage === draft.vintage && similarity(draft, w) >= 0.85
    && norm(w.appellation) === norm(draft.appellation))
}

/** Vins de la liste qui ressemblent au brouillon, du plus proche au moins proche. */
export function candidates(draft: Named, wines: Wine[], min = 0.4) {
  return wines
    .map((w) => ({ wine: w, score: similarity(draft, w) + (draft.vintage && w.vintage === draft.vintage ? 0.3 : 0) }))
    .filter((c) => c.score >= min)
    .sort((a, b) => b.score - a.score)
}

/** Recherche tolérante (sans accents) dans tous les champs utiles d'un vin. */
export function matchesQuery(w: Wine, q: string) {
  const n = norm(q)
  if (!n) return true
  const hay = norm([w.producer, w.cuvee, w.appellation, w.region, w.country, w.color, w.vintage, w.grapes.join(' '), w.profile].join(' '))
  return n.split(' ').every((t) => hay.includes(t))
}
