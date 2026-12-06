import { Camera, Compass, Home as HomeIcon, ShoppingBag, Wine } from 'lucide-react'
import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import { useCellar, type Cellar } from './lib/cellar'
import { SessionProvider, useSession } from './lib/session'
import { configMissing, RECETTES_URL, STANDALONE } from './lib/supabase'
import CellarPage from './pages/Cellar'
import Home from './pages/Home'
import Login, { SetPassword } from './pages/Login'
import Scan from './pages/Scan'
import WineDetail from './pages/WineDetail'

// Écrans moins fréquents : chargés à la demande
const Explore = lazy(() => import('./pages/Explore'))
const Journal = lazy(() => import('./pages/Journal'))
const Garde = lazy(() => import('./pages/Garde'))
const Balance = lazy(() => import('./pages/Balance'))
const TourDeFrance = lazy(() => import('./pages/TourDeFrance'))
const WineMap = lazy(() => import('./pages/WineMap'))
const CellarValue = lazy(() => import('./pages/CellarValue'))
const TastePage = lazy(() => import('./pages/Taste'))
const Bilan = lazy(() => import('./pages/Bilan'))
const Blind = lazy(() => import('./pages/Blind'))
const Roulette = lazy(() => import('./pages/Roulette'))
const Occasion = lazy(() => import('./pages/Occasion'))
const Shopping = lazy(() => import('./pages/Shopping'))
const Settings = lazy(() => import('./pages/Settings'))
const WeekWines = lazy(() => import('./pages/WeekWines'))
const Foire = lazy(() => import('./pages/Foire'))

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

// Mode démo, uniquement en développement local : /?demo
const DEMO_MODE = import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo')

function DemoCave() {
  const [data, setData] = useState<Cellar | null>(null)
  useEffect(() => { void import('./demo').then((m) => setData(m.DEMO)) }, [])
  if (!data) return null
  const noop = async () => {}
  const value = { ...data, householdId: 'demo', loading: false, offline: false, reload: noop, hideBottle: () => {} }
  return <CaveLayout cellar={value} />
}

function Shell() {
  const { session, household, loading, needsPassword, passwordSet } = useSession()
  if (DEMO_MODE) return <DemoCave />

  if (configMissing) {
    return <main className="center-page"><p className="error">Configuration Supabase manquante (.env.local).</p></main>
  }
  if (loading) return <main className="center-page"><p className="muted">Chargement…</p></main>
  if (!session) return <Login />
  if (needsPassword) return <SetPassword onDone={passwordSet} />
  if (!household && STANDALONE) {
    return <main className="center-page"><p className="muted">Préparation de ta cave…</p><button className="btn ghost" onClick={() => window.location.reload()}>Réessayer</button></main>
  }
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
  return <CaveLayout cellar={useCellar(householdId)} />
}

function CaveLayout({ cellar }: { cellar: CellarCtx }) {
  return (
    <CellarContext.Provider value={cellar}>
      <div className="app">
        <div className="content">
          <Suspense fallback={<p className="muted">Chargement…</p>}>
            <Routes>
              <Route path="/accueil" element={<Home />} />
              <Route path="/cave" element={<CellarPage />} />
              <Route path="/vin/:id" element={<WineDetail />} />
              <Route path="/scan" element={<Scan />} />
              <Route path="/explorer" element={<Explore />} />
              <Route path="/explorer/journal" element={<Journal />} />
              <Route path="/explorer/garde" element={<Garde />} />
              <Route path="/explorer/equilibre" element={<Balance />} />
              <Route path="/explorer/tour-de-france" element={<TourDeFrance />} />
              <Route path="/explorer/carte" element={<WineMap />} />
              <Route path="/explorer/valeur" element={<CellarValue />} />
              <Route path="/explorer/gout" element={<TastePage />} />
              <Route path="/explorer/bilan" element={<Bilan />} />
              <Route path="/explorer/aveugle" element={<Blind />} />
              <Route path="/roulette" element={<Roulette />} />
              <Route path="/occasion" element={<Occasion />} />
              <Route path="/semaine" element={<WeekWines />} />
              <Route path="/foire" element={<Foire />} />
              <Route path="/achats" element={<Shopping />} />
              <Route path="/reglages" element={<Settings />} />
              <Route path="*" element={<Navigate to="/accueil" replace />} />
            </Routes>
          </Suspense>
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
      <ToastProvider>
        <HashRouter>
          <Shell />
        </HashRouter>
      </ToastProvider>
    </SessionProvider>
  )
}
