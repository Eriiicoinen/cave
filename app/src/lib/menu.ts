import { supabase } from './supabase'

export const RECETTES_APP = 'https://eriiicoinen.github.io/recettes/#'

export type Meal = {
  id: string
  meal: 'midi' | 'soir'
  day: string
  label: string
  recipe_id: string | null
}

/** Date du jour (fuseau du téléphone) au format AAAA-MM-JJ. */
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Repas prévus aujourd'hui dans Recettes & Menus (même foyer). */
export async function mealsOn(householdId: string, day = todayISO()): Promise<Meal[]> {
  const { data, error } = await supabase.from('week_items')
    .select('id, meal, day, free_text, recipe_id, position, recipes(name)')
    .eq('household_id', householdId).eq('day', day).order('position')
  if (error) throw error
  const rows = (data ?? []) as unknown as { id: string; meal: 'midi' | 'soir'; day: string; free_text: string | null; recipe_id: string | null; recipes: { name: string } | null }[]
  return rows
    .map((r) => ({ id: r.id, meal: r.meal, day: r.day, recipe_id: r.recipe_id, label: r.recipes?.name ?? r.free_text ?? '' }))
    .filter((m) => m.label && !/^(restes?|resto|absent)/i.test(m.label))
    .sort((a, b) => (a.meal === b.meal ? 0 : a.meal === 'midi' ? -1 : 1))
}

export type RecipeLite = { id: string; name: string; category: string }
export async function recipesById(ids: string[]): Promise<Map<string, RecipeLite>> {
  if (!ids.length) return new Map()
  const { data } = await supabase.from('recipes').select('id, name, category').in('id', ids)
  return new Map((data ?? []).map((r) => [r.id as string, r as RecipeLite]))
}
