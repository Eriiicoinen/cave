import type { WineColor, WineFields } from './cellar'
import { blobToBase64, shrinkImage } from './images'
import { supabase } from './supabase'

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('cellar', { body })
  if (error) {
    // Message d'erreur lisible renvoyé par la fonction ({ error })
    let msg = 'Le sommelier est injoignable. Vérifie la connexion et réessaie.'
    try {
      const ctx = (error as { context?: Response }).context
      const j = ctx ? await ctx.json() as { error?: string } : null
      if (j?.error) msg = j.error
    } catch { /* garde le message par défaut */ }
    throw new Error(msg)
  }
  return data as T
}

export type ScannedWine = WineFields & { readable: boolean }

/** Photo d'étiquette → fiche du vin. Renvoie aussi l'image réduite (pour la garder en photo d'étiquette). */
export async function scanLabel(file: File): Promise<{ wine: ScannedWine; image: Blob }> {
  let image: Blob
  try { image = await shrinkImage(file, 1600, 0.85) } catch { throw new Error('Photo illisible : essaie en JPEG ou PNG.') }
  const data = await blobToBase64(image)
  const { wine } = await call<{ wine: ScannedWine }>({ action: 'scan', image: { media_type: 'image/jpeg', data } })
  return { wine, image }
}

export type PairResult = {
  picks: { wine_id: string; why: string }[]
  buy: { name: string; color: WineColor; why: string } | null
  tip: string | null
}
export const pairWine = (dish: string, recipe_id?: string | null) => call<PairResult>({ action: 'pair', dish, recipe_id })

export type CookResult = { recipes: { recipe_id: string; why: string }[]; ideas: { name: string; why: string }[] }
export const cookWith = (wine_id: string) => call<CookResult>({ action: 'cook', wine_id })

export type BalanceResult = {
  summary: string
  gaps: { title: string; why: string }[]
  buy: { name: string; color: WineColor; quantity: number; why: string }[]
}
export const analyseBalance = () => call<BalanceResult>({ action: 'balance' })

export type EventResult = {
  plan: { moment: string; wine_id: string | null; name: string; bottles: number; why: string }[]
  tip: string | null
}
export const planEvent = (guests: number, menu: string) => call<EventResult>({ action: 'event', guests, menu })

/** Petit cache local des réponses (accords du soir, analyse…), pour ne pas rappeler Claude à chaque ouverture. */
export function cached<T>(key: string): { at: number; value: T } | null {
  try { return JSON.parse(localStorage.getItem(`cave.ai.${key}`) ?? 'null') } catch { return null }
}
export function remember<T>(key: string, value: T) {
  try { localStorage.setItem(`cave.ai.${key}`, JSON.stringify({ at: Date.now(), value })) } catch { /* ignoré */ }
}
