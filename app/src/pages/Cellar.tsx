import { Camera, ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCave } from '../App'
import { GardePill, WineThumb } from '../components/bits'
import Sheet from '../components/Sheet'
import TakeOutSheet from '../components/TakeOut'
import { COLOR_ORDER, COLORS, placeOf, wineTitle, type Bottle, type Wine, type WineColor } from '../lib/cellar'
import { garde, gardeText, urgency } from '../lib/garde'
import { matchesQuery } from '../lib/match'

type View = 'liste' | 'etageres'
type Sort = 'urgence' | 'nom' | 'region' | 'millesime' | 'recent'
type Filter = WineColor | 'boire' | 'coeur' | 'reserve' | null

const SORTS: { value: Sort; label: string }[] = [
  { value: 'urgence', label: 'À boire d\'abord' },
  { value: 'nom', label: 'Nom' },
  { value: 'region', label: 'Région' },
  { value: 'millesime', label: 'Millésime' },
  { value: 'recent', label: 'Derniers entrés' },
]

function load<T extends string>(key: string, fallback: T): T {
  try { return (localStorage.getItem(key) as T | null) ?? fallback } catch { return fallback }
}
function save(key: string, v: string) {
  try { localStorage.setItem(key, v) } catch { /* ignoré */ }
}
function loadSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[]) } catch { return new Set() }
}

type Group = { wine: Wine; bottles: Bottle[] }

/** Contenu d'une carte de vin, commun aux vues Liste et Étagères. */
function CardBody({ wine, bottles: bs, heart, sub }: Group & { heart: boolean; sub: string | null }) {
  return (
    <>
      <WineThumb wine={wine} />
      <span className="grow">
        <span className="wine-name">{wineTitle(wine)} {heart && '❤️'}</span>
        <span className="muted small block">{[wine.producer, wine.region].filter(Boolean).join(' · ')}</span>
        {sub && <span className="muted small block">{sub}</span>}
      </span>
      <span className="end">
        <span className="qty">×{bs.length}</span>
        <GardePill wine={wine} />
      </span>
    </>
  )
}

/** Barre de répartition des couleurs d'une étagère. */
function ColorBar({ bottles: bs, wineById }: { bottles: Bottle[]; wineById: Map<string, Wine> }) {
  const counts = COLOR_ORDER.map((c) => ({ c, n: bs.filter((b) => wineById.get(b.wine_id)?.color === c).length })).filter((x) => x.n)
  if (!counts.length) return null
  return (
    <span className="color-bar" aria-label={counts.map((x) => `${x.n} ${x.n > 1 ? COLORS[x.c].plural.toLowerCase() : x.c}`).join(', ')}>
      {counts.map((x) => <i key={x.c} className={`c-${x.c}`} style={{ flexGrow: x.n }} />)}
    </span>
  )
}

export default function CellarPage() {
  const { racks, wines, bottles, movements } = useCave()
  const navigate = useNavigate()
  const [view, setView] = useState<View>(() => (load<string>('cave.view', 'etageres') === 'liste' ? 'liste' : 'etageres'))
  const [sort, setSort] = useState<Sort>(() => load('cave.sort', 'urgence'))
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>(null)
  const [cell, setCell] = useState<{ bottle: Bottle; wine: Wine } | null>(null)
  const [out, setOut] = useState<{ bottle: Bottle; wine: Wine } | null>(null)
  const [closed, setClosed] = useState<Set<string>>(() => loadSet('cave.closed'))
  const toggle = (key: string) => {
    const next = new Set(closed)
    if (next.has(key)) next.delete(key); else next.add(key)
    setClosed(next)
    save('cave.closed', JSON.stringify([...next]))
  }

  const wineById = useMemo(() => new Map(wines.map((w) => [w.id, w])), [wines])
  const hearts = useMemo(() => new Set(movements.filter((m) => m.favorite || m.rating === 5).map((m) => m.wine_id)), [movements])

  const visibleWine = (w: Wine) => {
    if (!matchesQuery(w, q)) return false
    if (!filter) return true
    if (filter === 'boire') return ['passe', 'vite', 'apogee'].includes(garde(w))
    if (filter === 'coeur') return hearts.has(w.id)
    if (filter === 'reserve') return bottles.some((b) => b.wine_id === w.id && b.reserved_for)
    return w.color === filter
  }

  const groups = useMemo(() => {
    const g = new Map<string, { wine: Wine; bottles: Bottle[] }>()
    for (const b of bottles) {
      const wine = wineById.get(b.wine_id)
      if (!wine) continue
      const e = g.get(wine.id) ?? { wine, bottles: [] }
      e.bottles.push(b)
      g.set(wine.id, e)
    }
    return [...g.values()]
  }, [bottles, wineById])

  const bySort = (a: Group, b: Group) => {
    const t = wineTitle(a.wine).localeCompare(wineTitle(b.wine), 'fr')
    if (sort === 'urgence') return urgency(a.wine) - urgency(b.wine) || t
    if (sort === 'region') return (a.wine.region ?? 'zz').localeCompare(b.wine.region ?? 'zz', 'fr') || t
    if (sort === 'millesime') return (a.wine.vintage ?? 9999) - (b.wine.vintage ?? 9999) || t
    if (sort === 'recent') return Math.max(...b.bottles.map((x) => +new Date(x.added_at))) - Math.max(...a.bottles.map((x) => +new Date(x.added_at)))
    return t
  }
  const list = groups.filter((x) => visibleWine(x.wine)).sort(bySort)
  const filtering = !!q || !!filter
  const unplaced = bottles.filter((b) => !b.rack_id || !racks.some((r) => r.id === b.rack_id))
  /** Bouteilles d'une étagère regroupées par vin, dans l'ordre de tri choisi. */
  const byWine = (bs: Bottle[]) => {
    const g = new Map<string, Group>()
    for (const b of bs) {
      const wine = wineById.get(b.wine_id)
      if (!wine) continue
      const e = g.get(wine.id) ?? { wine, bottles: [] }
      e.bottles.push(b)
      g.set(wine.id, e)
    }
    return [...g.values()].sort(bySort)
  }
  const shelves = [
    ...racks.map((r) => ({ key: r.id, name: r.name, bs: bottles.filter((b) => b.rack_id === r.id) })),
    ...(unplaced.length ? [{ key: 'unplaced', name: 'À ranger', bs: unplaced }] : []),
  ].map((s) => {
    const all = byWine(s.bs)
    const shown = all.filter((x) => visibleWine(x.wine))
    return { ...s, shown, shownCount: shown.reduce((n, x) => n + x.bottles.length, 0) }
  }).filter((s) => !filtering || s.shown.length)
  const pick = (v: View) => { setView(v); save('cave.view', v) }

  const presentColors = COLOR_ORDER.filter((c) => groups.some((g) => g.wine.color === c))
  const filters: { value: Filter; label: string }[] = [
    { value: 'boire', label: '🍷 À boire' },
    ...presentColors.map((c) => ({ value: c as Filter, label: COLORS[c].plural })),
    { value: 'coeur', label: '❤️ Coups de cœur' },
    ...(bottles.some((b) => b.reserved_for) ? [{ value: 'reserve' as Filter, label: '🔒 Réservées' }] : []),
  ]

  return (
    <div className="page">
      <div className="row between">
        <h1 style={{ margin: 0 }}>Ma cave</h1>
        <span className="muted">{bottles.length} bouteille{bottles.length > 1 ? 's' : ''}</span>
      </div>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={view === 'etageres'} onClick={() => pick('etageres')}>Étagères</button>
        <button role="tab" aria-selected={view === 'liste'} onClick={() => pick('liste')}>Liste</button>
      </div>

      {bottles.length > 0 && (
        <>
          <div className="search">
            <Search size={18} className="search-icon" />
            <input type="search" placeholder="Chercher : bourgogne, syrah, 2018…" value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <button className="search-clear" aria-label="Effacer" onClick={() => setQ('')}><X size={18} /></button>}
          </div>
          <div className="chips">
            {filters.map((f) => (
              <button key={String(f.value)} className={`chip${filter === f.value ? ' on' : ''}`} onClick={() => setFilter(filter === f.value ? null : f.value)}>{f.label}</button>
            ))}
          </div>
        </>
      )}

      {(view === 'liste' ? list.length > 0 : bottles.length > 0) && (
        <div className="row between">
          <span className="muted small">{view === 'liste' ? `${list.length} vin${list.length > 1 ? 's' : ''}` : ''}</span>
          <select className="chip" value={sort} onChange={(e) => { setSort(e.target.value as Sort); save('cave.sort', e.target.value) }} aria-label="Trier">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      )}

      {view === 'etageres' ? (
        racks.length === 0 && unplaced.length === 0 ? (
          <div className="empty">Aucune étagère pour l'instant. <Link to="/reglages">Indiquer mes étagères</Link></div>
        ) : shelves.length === 0 ? (
          <div className="empty">Aucun vin ne correspond.</div>
        ) : (
          <>
            {shelves.map((s) => {
              const open = filtering || !closed.has(s.key)
              return (
                <section key={s.key} className="shelf">
                  <button className="shelf-head" onClick={() => toggle(s.key)} aria-expanded={open} disabled={filtering}>
                    {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    <span className="grow">
                      <span className="shelf-name">{s.name}</span>
                      <ColorBar bottles={s.bs} wineById={wineById} />
                    </span>
                    <span className="muted small">
                      {filtering ? `${s.shownCount} sur ${s.bs.length}` : `${s.bs.length} bouteille${s.bs.length > 1 ? 's' : ''}`}
                    </span>
                  </button>
                  {open && (s.bs.length === 0 ? <p className="muted small shelf-empty">Vide.</p> : (
                    <ul className="wine-list">
                      {s.shown.map((g) => {
                        const reserved = g.bottles.filter((b) => b.reserved_for)
                        return (
                          <li key={g.wine.id}>
                            <button className="wine-card" onClick={() => setCell({ bottle: reserved.length < g.bottles.length ? g.bottles.find((b) => !b.reserved_for)! : g.bottles[0], wine: g.wine })}>
                              <CardBody {...g} heart={hearts.has(g.wine.id)} sub={reserved.length ? `🔒 ${reserved.map((b) => b.reserved_for).join(', ')}` : null} />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ))}
                </section>
              )
            })}
          </>
        )
      ) : list.length === 0 ? (
        bottles.length === 0 ? (
          <div className="empty stack">
            <span>La cave est vide pour l'instant.</span>
            <Link to="/scan" className="btn soft"><Camera size={20} /> Scanner une première étiquette</Link>
          </div>
        ) : <div className="empty">Aucun vin ne correspond.</div>
      ) : (
        <ul className="wine-list">
          {list.map((g) => (
            <li key={g.wine.id}>
              <Link to={`/vin/${g.wine.id}`} className="wine-card">
                <CardBody {...g} heart={hearts.has(g.wine.id)} sub={[...new Set(g.bottles.map((b) => placeOf(b, racks)))].join(', ')} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {cell && (
        <Sheet title={placeOf(cell.bottle, racks)} onClose={() => setCell(null)}>
          <div className="stack">
            <button className="wine-card flat" onClick={() => navigate(`/vin/${cell.wine.id}`)}>
              <WineThumb wine={cell.wine} size={64} />
              <span className="grow">
                <span className="wine-name block">{wineTitle(cell.wine)}</span>
                <span className="muted small block">{cell.wine.producer}</span>
                <span className="small block">{gardeText(cell.wine)}</span>
                {cell.bottle.reserved_for && <span className="small block">🔒 Réservée : {cell.bottle.reserved_for}</span>}
              </span>
              <ChevronRight size={22} className="muted" aria-hidden />
            </button>
            <button className="btn primary" onClick={() => navigate(`/vin/${cell.wine.id}`)}>Voir la fiche</button>
            <button className="btn" onClick={() => { setOut(cell); setCell(null) }}>Sortir cette bouteille</button>
          </div>
        </Sheet>
      )}
      {out && <TakeOutSheet wine={out.wine} bottle={out.bottle} onClose={() => setOut(null)} />}
    </div>
  )
}
