import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase, type Household, type Member } from './supabase'

type Ctx = {
  session: Session | null
  household: Household | null
  me: Member | null
  loading: boolean
}

const SessionContext = createContext<Ctx | null>(null)

/** Session et foyer : le foyer est celui de Recettes & Menus (créé là-bas). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [household, setHousehold] = useState<Household | null>(null)
  const [me, setMe] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)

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
    if (!m) { setMe(null); setHousehold(null); return }
    const { households, ...member } = m as unknown as Member & { households: Household }
    setMe(member)
    setHousehold(households)
    try { localStorage.setItem(cacheKey, JSON.stringify({ me: member, household: households })) } catch { /* stockage bloqué */ }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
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

  return <SessionContext.Provider value={{ session, household, me, loading }}>{children}</SessionContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession outside SessionProvider')
  return ctx
}
