import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { STANDALONE, supabase, type Household, type Member } from './supabase'

/**
 * Lien de connexion reçu par e-mail ou transmis (invitation, nouveau mot de passe) :
 * les jetons arrivent dans l'ancre (#access_token=…). On les lit avant que le routeur ne prenne l'ancre.
 */
const linkAuth = (() => {
  const h = window.location.hash
  if (!h.includes('access_token=')) return null
  const p = new URLSearchParams(h.replace(/^#\/?/, ''))
  const access_token = p.get('access_token'), refresh_token = p.get('refresh_token')
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/accueil`)
  return access_token && refresh_token ? { access_token, refresh_token, type: p.get('type') } : null
})()

type Ctx = {
  session: Session | null
  household: Household | null
  me: Member | null
  loading: boolean
  /** Arrivé par un lien d'invitation ou de nouveau mot de passe : il faut choisir un mot de passe. */
  needsPassword: boolean
  passwordSet: () => void
}

const SessionContext = createContext<Ctx | null>(null)

/** Session et foyer : le foyer est celui de Recettes & Menus (créé là-bas), ou créé ici dans la version autonome. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [household, setHousehold] = useState<Household | null>(null)
  const [me, setMe] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsPassword, setNeedsPassword] = useState(false)

  const loadHousehold = useCallback(async (uid: string | undefined) => {
    if (!uid) { setHousehold(null); setMe(null); return }
    const cacheKey = `cave.household.${uid}`
    const { data: m, error } = await supabase
      .from('household_members')
      .select('household_id, user_id, display_name, households(id, name)')
      .eq('user_id', uid)
      .order('joined_at')
      .limit(1)
      .maybeSingle()
    if (error) {
      // Hors ligne (au fond de la cave) : foyer mémorisé
      try {
        const cached = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as { me: Member; household: Household } | null
        if (cached) { setMe(cached.me); setHousehold(cached.household) }
      } catch { /* pas de cache */ }
      return
    }
    if (!m) {
      // Version autonome : le foyer est créé ici, à la première connexion
      if (STANDALONE) {
        const { data: u } = await supabase.auth.getUser()
        const name = (u.user?.email ?? 'moi').split('@')[0]
        const { error: e } = await supabase.rpc('create_household', { p_name: 'Ma cave', p_display_name: name.charAt(0).toUpperCase() + name.slice(1) })
        if (!e) return loadHousehold(uid)
      }
      setMe(null); setHousehold(null); return
    }
    const { households, ...member } = m as unknown as Member & { households: Household }
    setMe(member)
    setHousehold(households)
    try { localStorage.setItem(cacheKey, JSON.stringify({ me: member, household: households })) } catch { /* stockage bloqué */ }
  }, [])

  useEffect(() => {
    const start = linkAuth
      ? supabase.auth.setSession({ access_token: linkAuth.access_token, refresh_token: linkAuth.refresh_token }).then(({ error }) => {
        if (!error && linkAuth.type && ['invite', 'recovery', 'magiclink', 'signup'].includes(linkAuth.type)) setNeedsPassword(true)
      })
      : Promise.resolve()
    void start.then(() => supabase.auth.getSession()).then(async ({ data }) => {
      setSession(data.session)
      await loadHousehold(data.session?.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      void loadHousehold(s?.user.id)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadHousehold])

  return <SessionContext.Provider value={{ session, household, me, loading, needsPassword, passwordSet: () => setNeedsPassword(false) }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession outside SessionProvider')
  return ctx
}
