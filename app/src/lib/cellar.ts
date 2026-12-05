import { useCallback, useEffect, useRef, useState } from 'react'
import { shrinkImage } from './images'
import { supabase } from './supabase'

export type WineColor = 'rouge' | 'blanc' | 'rosé' | 'bulles' | 'doux' | 'autre'

export const COLORS: Record<WineColor, { label: string; plural: string }> = {
  rouge: { label: 'Rouge', plural: 'Rouges' },
  blanc: { label: 'Blanc', plural: 'Blancs' },
  rosé: { label: 'Rosé', plural: 'Rosés' },
  bulles: { label: 'Bulles', plural: 'Bulles' },
  doux: { label: 'Doux', plural: 'Doux' },
  autre: { label: 'Autre', plural: 'Autres' },
}
export const COLOR_ORDER = Object.keys(COLORS) as WineColor[]

export type Pairing = { name: string; why: string }

/**
 * Étagère (table cellar_racks). On dit seulement sur quelle étagère est une bouteille ; la grille
 * rows × cols ne sert plus qu'en coulisse à donner à chaque bouteille une position unique.
 */
export type Rack = { id: string; household_id: string; name: string; rows: number; cols: number; position: number }

export type WineFields = {
  producer: string | null
  cuvee: string | null
  appellation: string | null
  region: string | null
  country: string
  color: WineColor
  vintage: number | null
  grapes: string[]
  abv: number | null
  volume_cl: number
  drink_from: number | null
  peak_from: number | null
  peak_until: number | null
  drink_until: number | null
  serving_temp: string | null
  decant_minutes: number | null
  profile: string | null
  pairings: Pairing[]
  notes: string | null
  /** Prix d'une bouteille en euros (estimé par Claude, lu sur une facture ou corrigé à la main). */
  price_eur: number | null
  estimated: string[]
}

/** Colonnes réelles de cellar_wines : tout autre champ (ex. `readable` renvoyé par le scan) ferait échouer l'écriture. */
const WINE_KEYS: (keyof WineFields)[] = [
  'producer', 'cuvee', 'appellation', 'region', 'country', 'color', 'vintage', 'grapes', 'abv', 'volume_cl',
  'drink_from', 'peak_from', 'peak_until', 'drink_until', 'serving_temp', 'decant_minutes', 'profile', 'pairings', 'notes', 'price_eur', 'estimated',
]
function pickWine(fields: Partial<WineFields> | undefined): Partial<WineFields> {
  const out: Record<string, unknown> = {}
  for (const k of WINE_KEYS) if (fields && fields[k] !== undefined) out[k] = fields[k]
  return out as Partial<WineFields>
}

export type Wine = WineFields & { id: string; household_id: string; label_url: string | null; created_at: string }

export type Bottle = {
  id: string; wine_id: string; rack_id: string | null; slot_row: number | null; slot_col: number | null
  added_at: string; reserved_for: string | null
}

export type Reason = 'bue' | 'offerte' | 'cassée' | 'bouchonnée' | 'autre'
export const REASONS: Record<Reason, string> = { bue: 'Bue', offerte: 'Offerte', cassée: 'Cassée', bouchonnée: 'Bouchonnée', autre: 'Autre' }

export type Movement = {
  id: string; wine_id: string; kind: 'in' | 'out'; reason: Reason | null; quantity: number; at: string
  week_item_id: string | null; recipe_id: string | null; dish: string | null
  rating: number | null; favorite: boolean; rebuy: boolean; comment: string | null
  /** Fiche de dégustation détaillée (facultative) */
  score: number | null; aromas: string[]; structure: Structure | null; photo_url: string | null
}

/** Structure en bouche, chaque critère de 1 (faible) à 5 (fort). */
export type Structure = Partial<Record<'acidite' | 'tanins' | 'corps' | 'sucre' | 'longueur', number>>

export type WishSource = 'envie' | 'ailleurs' | 'racheter' | 'équilibre' | 'conseil'
export type Wish = {
  id: string; name: string; color: WineColor | null; source: WishSource; why: string | null
  rating: number | null; comment: string | null; where_tasted: string | null; label_url: string | null
  wine_id: string | null; done: boolean; created_at: string
  /** Alerte prix : prix cible, et dernier prix vu sur internet */
  target_price?: number | null; last_price?: number | null; last_price_at?: string | null; last_price_note?: string | null; last_price_url?: string | null
}

/** Profil de goût dressé par Claude à partir des dégustations. */
export type Taste = {
  portrait: string; likes: string[]; dislikes: string[]; aromas: string[]
  radar: { fruit: number; mineralite: number; boise: number; puissance: number; acidite: number; evolution: number }
}
export type Reco = { name: string; producer: string | null; color: WineColor; region: string | null; price_eur: number; why: string }
export type Prefs = {
  household_id: string; budget_eur: number | null
  taste: Taste | null; taste_at: string | null; taste_count: number
  recos: Reco[] | null; recos_at: string | null
}
/** Au plus 10 alertes prix actives (chaque vérification hebdomadaire coûte une recherche internet). */
export const MAX_PRICE_ALERTS = 10

export type Plan = { id: string; day: string; meal: 'midi' | 'soir'; wine_id: string; week_item_id: string | null; dish: string | null; why: string | null }

export type Cellar = { racks: Rack[]; wines: Wine[]; bottles: Bottle[]; movements: Movement[]; wishes: Wish[]; plans: Plan[]; prefs: Prefs | null }


/** Nom court d'un vin : « Crozes-Hermitage · Les Meysonniers 2020 ». */
export function wineTitle(w: Pick<Wine, 'producer' | 'cuvee' | 'appellation' | 'vintage'>) {
  const main = [w.appellation, w.cuvee].filter(Boolean).join(' · ') || w.producer || 'Vin'
  return w.vintage ? `${main} ${w.vintage}` : main
}

/** « 18 € », « 12,50 € ». */
export function euros(v: number) {
  return `${v.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })} €`
}

/** Prix moyen d'une bouteille en cave (chaque bouteille compte), sur les vins dont le prix est connu. */
export function averagePrice(bottles: Bottle[], wines: Wine[]): { avg: number; total: number; priced: number } | null {
  const price = new Map(wines.map((w) => [w.id, w.price_eur]))
  const known = bottles.map((b) => price.get(b.wine_id)).filter((p): p is number => p != null)
  if (!known.length) return null
  const total = known.reduce((s, p) => s + Number(p), 0)
  return { avg: Math.round(total / known.length), total: Math.round(total), priced: known.length }
}

export function placeOf(b: Bottle, racks: Rack[]) {
  const rack = b.rack_id ? racks.find((r) => r.id === b.rack_id) : undefined
  return rack ? rack.name : 'À ranger'
}

const EMPTY: Cellar = { racks: [], wines: [], bottles: [], movements: [], wishes: [], plans: [], prefs: null }

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

async function fetchCellar(householdId: string): Promise<Cellar> {
  const yesterday = isoDay(new Date(Date.now() - 86400000))
  const [racks, wines, bottles, movements, wishes, plans, prefs] = await Promise.all([
    supabase.from('cellar_racks').select('*').eq('household_id', householdId).order('position').order('created_at'),
    supabase.from('cellar_wines').select('*').eq('household_id', householdId),
    supabase.from('cellar_bottles').select('id, wine_id, rack_id, slot_row, slot_col, added_at, reserved_for').eq('household_id', householdId),
    supabase.from('cellar_movements').select('id, wine_id, kind, reason, quantity, at, week_item_id, recipe_id, dish, rating, favorite, rebuy, comment, score, aromas, structure, photo_url')
      .eq('household_id', householdId).order('at', { ascending: false }).limit(2000),
    supabase.from('cellar_wishlist').select('*').eq('household_id', householdId).order('created_at', { ascending: false }),
    supabase.from('cellar_plans').select('id, day, meal, wine_id, week_item_id, dish, why').eq('household_id', householdId).gte('day', yesterday).order('day'),
    supabase.from('cellar_prefs').select('household_id, budget_eur, taste, taste_at, taste_count, recos, recos_at').eq('household_id', householdId).maybeSingle(),
  ])
  const error = racks.error ?? wines.error ?? bottles.error ?? movements.error ?? wishes.error ?? plans.error ?? prefs.error
  if (error) throw error
  return {
    racks: racks.data as Rack[], wines: wines.data as Wine[], bottles: bottles.data as Bottle[],
    movements: movements.data as Movement[], wishes: wishes.data as Wish[], plans: plans.data as Plan[],
    prefs: (prefs.data as Prefs | null) ?? null,
  }
}

// ---------- Sorties hors ligne : mises en file, appliquées au retour du réseau ----------

type QueuedOut = { bottle_id: string; reason: Reason; week_item_id: string | null; recipe_id: string | null; dish: string | null }
const QUEUE_KEY = 'cave.queue'
function readQueue(): QueuedOut[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as QueuedOut[] } catch { return [] }
}
function writeQueue(q: QueuedOut[]) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)) } catch { /* stockage bloqué */ }
}
async function flushQueue() {
  const q = readQueue()
  if (!q.length) return
  const left: QueuedOut[] = []
  for (const op of q) {
    const { error } = await supabase.rpc('cellar_take_out', {
      p_bottle: op.bottle_id, p_reason: op.reason, p_week_item: op.week_item_id, p_recipe: op.recipe_id, p_dish: op.dish,
    })
    // « introuvable » : déjà sortie ailleurs, on l'oublie ; erreur réseau : on garde pour plus tard
    if (error && !/introuvable/i.test(error.message)) left.push(op)
  }
  writeQueue(left)
}
export const pendingCount = () => readQueue().length

/**
 * Toute la cave en mémoire (moins de 50 bouteilles : un seul chargement suffit), gardée en cache
 * pour la consulter hors ligne, et rechargée dès qu'un changement arrive (temps réel).
 */
export function useCellar(householdId: string) {
  const cacheKey = `cave.cellar2.${householdId}`
  const [cellar, setCellar] = useState<Cellar>(() => {
    try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as Cellar | null) } } catch { return EMPTY }
  })
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const reload = useCallback(async () => {
    try {
      await flushQueue()
      const c = await fetchCellar(householdId)
      const pending = new Set(readQueue().map((q) => q.bottle_id))
      const shown = pending.size ? { ...c, bottles: c.bottles.filter((b) => !pending.has(b.id)) } : c
      setCellar(shown)
      setOffline(false)
      try { localStorage.setItem(cacheKey, JSON.stringify(c)) } catch { /* stockage plein ou bloqué */ }
    } catch {
      setOffline(true)
    } finally {
      setLoading(false)
    }
  }, [householdId, cacheKey])

  useEffect(() => {
    const soon = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void reload(), 250) }
    soon()
    const filter = `household_id=eq.${householdId}`
    const ch = supabase.channel(`cellar-${householdId}`)
    for (const table of ['cellar_racks', 'cellar_wines', 'cellar_bottles', 'cellar_movements', 'cellar_wishlist', 'cellar_plans']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter }, soon)
      // L'ancien enregistrement d'une suppression ne contient que l'id : on écoute les suppressions sans filtre
      ch.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, soon)
    }
    ch.subscribe()
    window.addEventListener('online', soon)
    return () => { window.clearTimeout(timer.current); window.removeEventListener('online', soon); void supabase.removeChannel(ch) }
  }, [householdId, reload])

  /** Retire tout de suite une bouteille de l'écran (sortie hors ligne). */
  const hideBottle = useCallback((id: string) => {
    setCellar((c) => ({ ...c, bottles: c.bottles.filter((b) => b.id !== id) }))
  }, [])

  return { ...cellar, householdId, loading, offline, reload, hideBottle }
}

// ---------- Étagères ----------

/** Grille cachée d'une nouvelle étagère (100 bouteilles ; agrandie toute seule si besoin). */
const SHELF_GRID = { rows: 10, cols: 10 }

/** Dernière étagère utilisée, proposée par défaut. */
export function lastShelf(racks: Rack[]): string | null {
  let id: string | null = null
  try { id = localStorage.getItem('cave.lastRack') } catch { /* ignoré */ }
  return racks.find((r) => r.id === id)?.id ?? racks[0]?.id ?? null
}

/** Ajoute `count` étagères nommées « Étagère N », à la suite des existantes. */
export async function addShelves(householdId: string, existing: Rack[], count: number) {
  const start = (existing.at(-1)?.position ?? -1) + 1
  const { error } = await supabase.from('cellar_racks').insert(
    Array.from({ length: count }, (_, i) => ({ household_id: householdId, name: `Étagère ${existing.length + i + 1}`, ...SHELF_GRID, position: start + i })),
  )
  if (error) throw error
}

export async function renameShelf(rack: Rack, name: string) {
  const { error } = await supabase.from('cellar_racks').update({ name }).eq('id', rack.id)
  if (error) throw error
}

/** Supprime l'étagère ; ses bouteilles restent en cave, « à ranger ». */
export async function deleteShelf(rack: Rack) {
  const { error: e1 } = await supabase.from('cellar_bottles').update({ rack_id: null, slot_row: null, slot_col: null }).eq('rack_id', rack.id)
  if (e1) throw e1
  const { error } = await supabase.from('cellar_racks').delete().eq('id', rack.id)
  if (error) throw error
}

type Place = { rack_id: string; slot_row: number; slot_col: number }

/** Positions libres (invisibles pour l'utilisateur) sur une étagère, lues en base. Agrandit la grille si elle est pleine. */
async function freePlaces(shelfId: string, n: number): Promise<Place[]> {
  if (n <= 0) return []
  const [{ data: rack, error: e1 }, { data: used, error: e2 }] = await Promise.all([
    supabase.from('cellar_racks').select('rows, cols').eq('id', shelfId).single(),
    supabase.from('cellar_bottles').select('slot_row, slot_col').eq('rack_id', shelfId),
  ])
  if (e1 || !rack) throw new Error('Étagère introuvable : recharge la page.')
  if (e2) throw e2
  const taken = new Set((used ?? []).map((u) => `${u.slot_row}:${u.slot_col}`))
  const cols = rack.cols as number
  let rows = rack.rows as number
  if (taken.size + n > rows * cols) {
    rows = Math.ceil((taken.size + n) / cols)
    const { error } = await supabase.from('cellar_racks').update({ rows }).eq('id', shelfId)
    if (error) throw new Error('Cette étagère est pleine : choisis-en une autre.')
  }
  const out: Place[] = []
  for (let r = 0; r < rows && out.length < n; r++) {
    for (let c = 0; c < cols && out.length < n; c++) if (!taken.has(`${r}:${c}`)) out.push({ rack_id: shelfId, slot_row: r, slot_col: c })
  }
  return out
}

// ---------- Vins et bouteilles ----------

const BUCKET = 'cellar-labels'

export async function uploadLabel(householdId: string, folder: string, file: Blob): Promise<string> {
  const blob = file instanceof File ? await shrinkImage(file, 1000, 0.8) : file
  const path = `${householdId}/${folder}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw new Error(`Envoi de la photo impossible : ${error.message}`)
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** Ajoute des bouteilles d'un vin (nouveau ou existant) sur une étagère (ou « à ranger »), et note l'entrée. */
export async function addBottles(opts: {
  householdId: string
  wineId?: string
  fields?: WineFields
  label?: Blob | null
  shelfId: string | null
  quantity: number
}): Promise<string> {
  let wineId = opts.wineId
  if (!wineId) {
    const { data, error } = await supabase.from('cellar_wines').insert({ household_id: opts.householdId, ...pickWine(opts.fields) }).select('id').single()
    if (error) throw error
    wineId = data.id as string
    if (opts.label) {
      try {
        const url = await uploadLabel(opts.householdId, wineId, opts.label)
        await supabase.from('cellar_wines').update({ label_url: url }).eq('id', wineId)
      } catch { /* la fiche reste valable sans photo */ }
    }
  }
  const places = opts.shelfId ? await freePlaces(opts.shelfId, opts.quantity) : []
  const rows = places.length
    ? places.map((p) => ({ household_id: opts.householdId, wine_id: wineId, ...p }))
    : Array.from({ length: opts.quantity }, () => ({ household_id: opts.householdId, wine_id: wineId }))
  if (rows.length) {
    const { error } = await supabase.from('cellar_bottles').insert(rows)
    if (error) throw new Error(error.code === '23505' ? 'L\'étagère vient de changer : réessaie.' : error.message)
    await supabase.from('cellar_movements').insert({ household_id: opts.householdId, wine_id: wineId, kind: 'in', quantity: rows.length })
  }
  try { if (opts.shelfId) localStorage.setItem('cave.lastRack', opts.shelfId) } catch { /* ignoré */ }
  return wineId
}

export async function updateWine(id: string, fields: Partial<WineFields>) {
  const { error } = await supabase.from('cellar_wines').update(pickWine(fields)).eq('id', id)
  if (error) throw error
}

export async function deleteWine(id: string) {
  const { error } = await supabase.from('cellar_wines').delete().eq('id', id)
  if (error) throw error
}

export async function moveBottle(id: string, shelfId: string | null) {
  const [place] = shelfId ? await freePlaces(shelfId, 1) : [{ rack_id: null, slot_row: null, slot_col: null }]
  const { error } = await supabase.from('cellar_bottles').update(place).eq('id', id)
  if (error) throw new Error(error.code === '23505' ? 'L\'étagère vient de changer : réessaie.' : error.message)
}

export async function setReserved(id: string, reservedFor: string | null) {
  const { error } = await supabase.from('cellar_bottles').update({ reserved_for: reservedFor?.trim() || null }).eq('id', id)
  if (error) throw error
}

export type OutResult = { movementId: string | null; queued: boolean }

/** Sort une bouteille. Sans réseau, la sortie est mise en file et appliquée plus tard. */
export async function takeOut(bottle: Bottle, reason: Reason, meal: { week_item_id: string | null; recipe_id: string | null; dish: string | null }): Promise<OutResult> {
  const { data, error } = await supabase.rpc('cellar_take_out', {
    p_bottle: bottle.id, p_reason: reason, p_week_item: meal.week_item_id, p_recipe: meal.recipe_id, p_dish: meal.dish,
  })
  if (!error) return { movementId: data as string, queued: false }
  if (/introuvable/i.test(error.message)) throw new Error('Cette bouteille a déjà été sortie.')
  if (navigator.onLine && !/fetch|network|Failed/i.test(error.message)) throw error
  writeQueue([...readQueue(), { bottle_id: bottle.id, reason, ...meal }])
  return { movementId: null, queued: true }
}

export async function undoTakeOut(movementId: string, b: Bottle) {
  const { error } = await supabase.rpc('cellar_undo_out', {
    p_movement: movementId, p_bottle: b.id, p_rack: b.rack_id, p_row: b.slot_row, p_col: b.slot_col, p_reserved: b.reserved_for,
  })
  if (error) throw error
}

export async function rateMovement(id: string, patch: Partial<Pick<Movement, 'rating' | 'favorite' | 'rebuy' | 'comment' | 'dish' | 'score' | 'aromas' | 'structure' | 'photo_url'>>) {
  const { error } = await supabase.from('cellar_movements').update(patch).eq('id', id)
  if (error) throw error
}

// ---------- Envies ----------

export async function addWish(householdId: string, wish: Partial<Wish> & { name: string }) {
  const { error } = await supabase.from('cellar_wishlist').insert({ household_id: householdId, ...wish })
  if (error) throw error
}
export async function updateWish(id: string, patch: Partial<Wish>) {
  const { error } = await supabase.from('cellar_wishlist').update(patch).eq('id', id)
  if (error) throw error
}
export async function deleteWish(id: string) {
  const { error } = await supabase.from('cellar_wishlist').delete().eq('id', id)
  if (error) throw error
}

// ---------- Préférences du foyer (budget) ----------

export async function savePrefs(householdId: string, patch: Partial<Pick<Prefs, 'budget_eur'>>) {
  const { error } = await supabase.from('cellar_prefs').upsert({ household_id: householdId, ...patch, updated_at: new Date().toISOString() })
  if (error) throw error
}

/** Budget de l'année : dépensé (entrées en cave de l'année, au prix de chaque vin) et reste. */
export function budgetOf(prefs: Prefs | null, wines: Wine[], movements: Movement[], now = new Date()) {
  const budget = prefs?.budget_eur != null ? Number(prefs.budget_eur) : null
  if (!budget) return null
  const since = new Date(now.getFullYear(), 0, 1).getTime()
  const price = new Map(wines.map((w) => [w.id, w.price_eur != null ? Number(w.price_eur) : null]))
  let spent = 0
  for (const m of movements) if (m.kind === 'in' && Date.parse(m.at) >= since) spent += m.quantity * (price.get(m.wine_id) ?? 0)
  spent = Math.round(spent)
  return { budget, spent, left: Math.round(budget - spent), share: spent / budget }
}

// ---------- Bouteilles prévues pour un repas (rappels de service) ----------

export async function setPlan(householdId: string, p: Omit<Plan, 'id'>) {
  const { error } = await supabase.from('cellar_plans').upsert({ household_id: householdId, ...p }, { onConflict: 'household_id,day,meal' })
  if (error) throw error
}
export async function deletePlan(id: string) {
  const { error } = await supabase.from('cellar_plans').delete().eq('id', id)
  if (error) throw error
}
