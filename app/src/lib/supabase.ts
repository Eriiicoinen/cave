import { createClient } from '@supabase/supabase-js'

const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined

export const configMissing = !url || !key

// Même projet Supabase que Recettes & Menus. Les deux apps sont servies depuis eriiicoinen.github.io :
// même origine, même clé de stockage, donc la connexion faite dans Recettes vaut aussi ici (dans le navigateur).
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit' },
})

export type Household = { id: string; name: string }
export type Member = { household_id: string; user_id: string; display_name: string }

export const RECETTES_URL = 'https://eriiicoinen.github.io/recettes/'

/** Version autonome (sans Recettes & Menus) : son propre projet Supabase, foyer créé à la première connexion. */
export const STANDALONE = import.meta.env?.VITE_STANDALONE === '1'
