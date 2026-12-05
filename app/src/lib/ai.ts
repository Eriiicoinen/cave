import type { Reco, Taste, WineColor, WineFields } from './cellar'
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

async function prepare(file: File | Blob, side = 1600): Promise<Blob> {
  try { return file instanceof File ? await shrinkImage(file, side, 0.85) : file } catch { throw new Error('Photo illisible : essaie en JPEG ou PNG.') }
}
const asImage = async (b: Blob) => ({ media_type: 'image/jpeg', data: await blobToBase64(b) })

/** Photo d'étiquette (+ contre-étiquette éventuelle) → fiche du vin. Renvoie aussi l'image réduite de l'étiquette. */
export async function scanLabel(file: File | Blob, back?: File | Blob): Promise<{ wine: ScannedWine; image: Blob }> {
  const image = await prepare(file)
  const images = [await asImage(image)]
  if (back) images.push(await asImage(await prepare(back)))
  const { wine } = await call<{ wine: ScannedWine }>({ action: 'scan', images })
  return { wine, image }
}

export type ScannedItem = WineFields & { quantity: number }
/** Plusieurs vins sur une photo, ou une facture (une page par appel). */
export async function scanMany(file: File, kind: 'photo' | 'facture') {
  const image = await prepare(file, kind === 'facture' ? 2000 : 1800)
  return call<{ items: ScannedItem[] }>({ action: 'scan_many', kind, images: [await asImage(image)] })
}

/** Un morceau d'export d'une autre app (CSV avec son en-tête) → vins encore en cave, avec leur quantité. */
export const importRows = (text: string, source: string) => call<{ items: ScannedItem[] }>({ action: 'import', text, source })

export type WeekResult = {
  plan: { week_item_id: string; wine_id: string | null; why: string; day: string; meal: 'midi' | 'soir'; dish: string }[]
  tip: string | null
}
export const planWeek = () => call<WeekResult>({ action: 'week' })

/** Fait estimer par Claude le prix des vins qui n'en ont pas encore. */
export const estimatePrices = () => call<{ updated: number }>({ action: 'prices' })

/** Cherche le prix actuel d'un vin sur internet (cavistes en ligne) et l'enregistre s'il est trouvé. */
export const priceFromWeb = (wineId: string) =>
  call<{ price_eur: number | null; source: string | null; note: string | null }>({ action: 'price_web', wine_id: wineId })

/** Prix actuel d'un vin de la liste d'envies (le plus bas trouvé en ligne), enregistré sur l'envie. */
export const wishPrice = (wishId: string) =>
  call<{ last_price: number | null; note: string | null; url: string | null }>({ action: 'wish_price', wish_id: wishId })

/** Profil de goût, dressé à partir des dégustations notées (enregistré pour le foyer). */
export const tasteProfile = (householdId: string) => call<{ taste: Taste; taste_count: number }>({ action: 'taste', household_id: householdId })

/** 5 vins à découvrir d'après le profil de goût (enregistrés pour le foyer). */
export const recommend = (householdId: string, maxPrice: number | null, avoid: string[]) =>
  call<{ picks: Reco[] }>({ action: 'recos', household_id: householdId, max_price: maxPrice, avoid })

export type ShopPrice = {
  market: number | null; low: number | null; note: string | null; source: string | null
  verdict: 'bon' | 'correct' | 'cher' | null; ratio: number | null
  fit: { match: 'oui' | 'peut-être' | 'non'; why: string } | null
}
/** En magasin : le prix affiché comparé aux prix en ligne, et si le vin devrait plaire (profil de goût). */
export const shopPrice = (p: { householdId: string; name: string; vintage: number | null; volume_cl: number; price: number | null; description: string }) =>
  call<ShopPrice>({ action: 'shop_price', household_id: p.householdId, name: p.name, vintage: p.vintage, volume_cl: p.volume_cl, price: p.price, description: p.description })

/** Ajoute des vins à la liste de courses de Recettes (période en cours). */
export const sendToShopping = (items: string[]) => call<{ added: number }>({ action: 'to_shopping', items })

export type CatalogResult = {
  summary: string
  picks: { name: string; color: WineColor; quantity: number; priority: number; why: string }[]
}
export async function readCatalog(files: File[], text: string) {
  const images = await Promise.all(files.slice(0, 4).map(async (f) => asImage(await prepare(f, 2000))))
  return call<CatalogResult>({ action: 'catalog', images, text })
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
