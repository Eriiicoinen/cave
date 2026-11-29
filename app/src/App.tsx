import { Camera, Compass, Home as HomeIcon, ShoppingBag, Wine } from 'lucide-react'
import { createContext, useContext } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { useCellar } from './lib/cellar'
import { SessionProvider, useSession } from './lib/session'
import { configMissing, RECETTES_URL } from './lib/supabase'
import CellarPage from './pages/Cellar'
import Home from './pages/Home'
import Login from './pages/Login'
import Scan from './pages/Scan'
import Settings from './pages/Settings'
import Soon from './pages/Soon'

type CellarCtx = ReturnType<typeof useCellar>
const CellarContext = createContext<CellarCtx | null>(null)

// eslint-disable-next-line react/only-export-components
export function useCave() {
  const ctx = useContext(CellarContext)
  if (!ctx) throw new Error('useCave outside CellarContext')
  return ctx
}

const TABS = [
  { to: '/accueil', label: 'Accueil', icon: HomeIcon },
  { to: '/cave', label: 'Cave', icon: Wine },
  { to: '/scan', label: 'Scanner', icon: Camera, main: true },
  { to: '/explorer', label: 'Explorer', icon: Compass },
  { to: '/achats', label: 'Achats', icon: ShoppingBag },
]

function Shell() {
  const { session, household, loading } = useSession()

  if (configMissing) {
    return <main className="center-page"><p className="error">Configuration Supabase manquante (.env.local).</p></main>
  }
  if (loading) return <main className="center-page"><p className="muted">Chargement…</p></main>
  if (!session) return <Login />
  if (!household) {
    return (
      <main className="center-page">
        <h1>Presque prêt</h1>
        <p className="muted">Ma Cave utilise le foyer de Recettes &amp; Menus. Ouvre Recettes une fois pour créer ou rejoindre ton foyer, puis reviens ici.</p>
        <a className="btn primary" href={RECETTES_URL}>Ouvrir Recettes &amp; Menus</a>
      </main>
    )
  }
  return <Cave householdId={household.id} />
}

function Cave({ householdId }: { householdId: string }) {
  const cellar = useCellar(householdId)
  return (
    <CellarContext.Provider value={cellar}>
      <div className="app">
        <div className="content">
          <Routes>
            <Route path="/accueil" element={<Home />} />
            <Route path="/cave" element={<CellarPage />} />
            <Route path="/scan" element={<Scan />} />
            <Route path="/explorer" element={<Soon page="explorer" />} />
            <Route path="/achats" element={<Soon page="achats" />} />
            <Route path="/reglages" element={<Settings />} />
            <Route path="*" element={<Navigate to="/accueil" replace />} />
          </Routes>
        </div>
        <nav className="tabbar">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} className={({ isActive }) => `tab${t.main ? ' main' : ''}${isActive ? ' active' : ''}`}>
              <span className="tab-icon"><t.icon size={t.main ? 26 : 22} strokeWidth={2} /></span>
              <span>{t.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </CellarContext.Provider>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </SessionProvider>
  )
}
