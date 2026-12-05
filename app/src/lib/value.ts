// Valeur de la cave dans le temps, reconstituée à partir des entrées et sorties (au prix actuel de chaque vin).
import type { Bottle, Movement, Wine } from './cellar'

export type ValuePoint = { at: number; value: number; bottles: number }

/** Prix d'une bouteille : le sien, sinon le prix moyen des vins qui en ont un. */
function priceOf(wines: Wine[]) {
  const priced = wines.filter((w) => w.price_eur != null)
  const avg = priced.length ? priced.reduce((s, w) => s + Number(w.price_eur), 0) / priced.length : 0
  const by = new Map(wines.map((w) => [w.id, w.price_eur != null ? Number(w.price_eur) : avg]))
  return (id: string) => by.get(id) ?? avg
}

/**
 * Une valeur après chaque mouvement, du plus ancien à aujourd'hui.
 * On part du stock actuel et on remonte le temps : une entrée retirée, une sortie remise (jamais sous zéro).
 */
export function valueHistory(wines: Wine[], bottles: Bottle[], movements: Movement[], now = Date.now()): ValuePoint[] {
  const price = priceOf(wines)
  const stock = new Map<string, number>()
  for (const b of bottles) stock.set(b.wine_id, (stock.get(b.wine_id) ?? 0) + 1)
  const total = () => {
    let value = 0, n = 0
    for (const [id, q] of stock) { value += q * price(id); n += q }
    return { value: Math.round(value), bottles: n }
  }
  const points: ValuePoint[] = [{ at: now, ...total() }]
  const moves = [...movements].sort((a, b) => b.at.localeCompare(a.at))
  for (const m of moves) {
    const t = Date.parse(m.at)
    if (t > now) continue
    const q = stock.get(m.wine_id) ?? 0
    stock.set(m.wine_id, Math.max(0, m.kind === 'in' ? q - m.quantity : q + m.quantity))
    // Valeur juste avant ce mouvement
    points.push({ at: t - 1, ...total() })
  }
  // Point de départ : premier ajout connu (bouteilles comprises), sans doublon de dates
  const first = Math.min(...bottles.map((b) => Date.parse(b.added_at)), ...points.map((p) => p.at))
  if (Number.isFinite(first) && first < points[points.length - 1].at) points.push({ ...points[points.length - 1], at: first })
  return points.reverse()
}

/** Somme dépensée (entrées) et bue (sorties) sur une période, au prix actuel. */
export function flows(wines: Wine[], movements: Movement[], since: number) {
  const price = priceOf(wines)
  let bought = 0, drunk = 0, nIn = 0, nOut = 0
  for (const m of movements) {
    if (Date.parse(m.at) < since) continue
    const v = m.quantity * price(m.wine_id)
    if (m.kind === 'in') { bought += v; nIn += m.quantity } else { drunk += v; nOut += m.quantity }
  }
  return { bought: Math.round(bought), drunk: Math.round(drunk), nIn, nOut }
}
