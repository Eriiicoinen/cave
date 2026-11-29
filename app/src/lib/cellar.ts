import { useCallback, useEffect, useRef, useState } from 'react'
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

export type Rack = { id: string; household_id: string; name: string; rows: number; cols: number; position: number }

export type Wine = {
  id: string
  household_id: string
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
  label_url: string | null
  estimated: string[]
  created_at: string
}

export type Bottle = { id: string; wine_id: string; rack_id: string | null; slot_row: number | null; slot_col: number | null; added_at: string }

export type Cellar = { racks: Rack[]; wines: Wine[]; bottles: Bottle[] }

/** Case d'un casier : rangée en lettre, colonne en chiffre (« B3 »). */
export function slotLabel(row: number, col: number) {
  return `${String.fromCharCode(65 + row)}${col + 1}`
}

/** Nom court d'un vin : « Crozes-Hermitage · Les Meysonniers 2020 ». */
export function wineTitle(w: Pick<Wine, 'producer' | 'cuvee' | 'appellation' | 'vintage'>) {
  const main = [w.appellation, w.cuvee].filter(Boolean).join(' · ') || w.producer || 'Vin'
  return w.vintage ? `${main} ${w.vintage}` : main
}

const EMPTY: Cellar = { racks: [], wines: [], bottles: [] }

async function fetchCellar(householdId: string): Promise<Cellar> {
  const [racks, wines, bottles] = await Promise.all([
    supabase.from('cellar_racks').select('*').eq('household_id', householdId).order('position').order('created_at'),
    supabase.from('cellar_wines').select('*').eq('household_id', householdId),
    supabase.from('cellar_bottles').select('id, wine_id, rack_id, slot_row, slot_col, added_at').eq('household_id', householdId),
  ])
  const error = racks.error ?? wines.error ?? bottles.error
  if (error) throw error
  return { racks: racks.data as Rack[], wines: wines.data as Wine[], bottles: bottles.data as Bottle[] }
}

/**
 * Toute la cave en mémoire (moins de 50 bouteilles : un seul chargement suffit), gardée en cache
 * pour la consulter hors ligne, et rechargée dès qu'un changement arrive (temps réel).
 */
export function useCellar(householdId: string) {
  const cacheKey = `cave.cellar.${householdId}`
  const [cellar, setCellar] = useState<Cellar>(() => {
    try { return (JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as Cellar | null) ?? EMPTY } catch { return EMPTY }
  })
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const reload = useCallback(async () => {
    try {
      const c = await fetchCellar(householdId)
      setCellar(c)
      setOffline(false)
      try { localStorage.setItem(cacheKey, JSON.stringify(c)) } catch { /* stockage plein ou bloqué */ }
    } catch {
      setOffline(true)
    } finally {
      setLoading(false)
    }
  }, [householdId, cacheKey])

  useEffect(() => {
    void reload()
    const soon = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void reload(), 250) }
    const filter = `household_id=eq.${householdId}`
    const ch = supabase.channel(`cellar-${householdId}`)
    for (const table of ['cellar_racks', 'cellar_wines', 'cellar_bottles']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter }, soon)
      // L'ancien enregistrement d'une suppression ne contient que l'id : on écoute les suppressions sans filtre
      ch.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, soon)
    }
    ch.subscribe()
    window.addEventListener('online', soon)
    return () => { window.clearTimeout(timer.current); window.removeEventListener('online', soon); void supabase.removeChannel(ch) }
  }, [householdId, reload])

  return { ...cellar, loading, offline, reload }
}

// ---------- Casiers ----------

export type RackInput = { name: string; rows: number; cols: number }

export async function addRacks(householdId: string, racks: RackInput[], startPosition: number) {
  const { error } = await supabase.from('cellar_racks').insert(
    racks.map((r, i) => ({ household_id: householdId, ...r, position: startPosition + i })),
  )
  if (error) throw error
}

export async function updateRack(rack: Rack, patch: RackInput, bottles: Bottle[]) {
  const outside = bottles.filter((b) => b.rack_id === rack.id && b.slot_row != null && b.slot_col != null
    && (b.slot_row >= patch.rows || b.slot_col >= patch.cols))
  if (outside.length) {
    const n = outside.length
    throw new Error(`${n} bouteille${n > 1 ? 's sont rangées' : ' est rangée'} hors de la nouvelle taille : déplace-les d'abord.`)
  }
  const { error } = await supabase.from('cellar_racks').update(patch).eq('id', rack.id)
  if (error) throw error
}

/** Supprime le casier ; ses bouteilles restent en cave, « à ranger ». */
export async function deleteRack(rack: Rack) {
  const { error: e1 } = await supabase.from('cellar_bottles').update({ rack_id: null, slot_row: null, slot_col: null }).eq('rack_id', rack.id)
  if (e1) throw e1
  const { error } = await supabase.from('cellar_racks').delete().eq('id', rack.id)
  if (error) throw error
}
