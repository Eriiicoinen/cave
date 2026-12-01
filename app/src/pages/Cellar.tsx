import { Camera, Search, X } from 'lucide-react'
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

export default function CellarPage() {
  const { racks, wines, bottles, movements } = useCave()
  const navigate = useNavigate()
  const [view, setView] = useState<View>(() => (load<string>('cave.view', 'etageres') === 'liste' ? 'liste' : 'etageres'))
  const [sort, setSort] = useState<Sort>(() => load('cave.sort', 'urgence'))
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>(null)
  const [cell, setCell] = useState<{ bottle: Bottle; wine: Wine } | null>(null)
  const [out, setOut] = useState<{ bottle: Bottle; wine: Wine } | null>(null)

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

  const list = groups.filter((x) => visibleWine(x.wine)).sort((a, b) => {
    const t = wineTitle(a.wine).localeCompare(wineTitle(b.wine), 'fr')
    if (sort === 'urgence') return urgency(a.wine) - urgency(b.wine) || t
    if (sort === 'region') return (a.wine.region ?? 'zz').localeCompare(b.wine.region ?? 'zz', 'fr') || t
    if (sort === 'millesime') return (a.wine.vintage ?? 9999) - (b.wine.vintage ?? 9999) || t
    if (sort === 'recent') return Math.max(...b.bottles.map((x) => +new Date(x.added_at))) - Math.max(...a.bottles.map((x) => +new Date(x.added_at)))
    return t
  })
  const filtering = !!q || !!filter
  const lit = filtering ? new Set(bottles.filter((b) => { const w = wineById.get(b.wine_id); return w && visibleWine(w) }).map((b) => b.id)) : null
  const unplaced = bottles.filter((b) => !b.rack_id || !racks.some((r) => r.id === b.rack_id))
  /** Bouteilles d'une étagère regroupées par vin, dans l'ordre alphabétique. */
  const byWine = (bs: Bottle[]) => {
    const g = new Map<string, { wine: Wine; bottles: Bottle[] }>()
    for (const b of bs) {
      const wine = wineById.get(b.wine_id)
      if (!wine) continue
      const e = g.get(wine.id) ?? { wine, bottles: [] }
      e.bottles.push(b)
      g.set(wine.id, e)
    }
    return [...g.values()].sort((a, b) => wineTitle(a.wine).localeCompare(wineTitle(b.wine), 'fr'))
  }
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

      {view === 'etageres' ? (
        racks.length === 0 && unplaced.length === 0 ? (
          <div className="empty">Aucune étagère pour l'instant. <Link to="/reglages">Indiquer mes étagères</Link></div>
        ) : (
          <>
            {[...racks.map((r) => ({ key: r.id, name: r.name, bs: bottles.filter((b) => b.rack_id === r.id) })),
              ...(unplaced.length ? [{ key: 'unplaced', name: 'À ranger', bs: unplaced }] : [])].map((s) => (
              <section key={s.key} className="card stack">
                <div className="row between">
                  <h2>{s.name}</h2>
                  <span className="muted small">{s.bs.length} bouteille{s.bs.length > 1 ? 's' : ''}</span>
                </div>
                {s.bs.length === 0 ? <p className="muted small" style={{ margin: 0 }}>Vide.</p> : (
                  <ul className="plain">
                    {byWine(s.bs).map(({ wine: w, bottles: bs }) => (
                      <li key={w.id} className={lit && !bs.some((b) => lit.has(b.id)) ? 'dim' : undefined}>
                        <button className="link-row" onClick={() => setCell({ bottle: bs[0], wine: w })}>
                          <i className={`dot c-${w.color}`} /> {wineTitle(w)}
                          {bs.length > 1 && <span className="muted"> ×{bs.length}</span>}
                          {bs.some((b) => b.reserved_for) && ' 🔒'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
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
        <>
          <div className="row between">
            <span className="muted small">{list.length} vin{list.length > 1 ? 's' : ''}</span>
            <select className="chip" value={sort} onChange={(e) => { setSort(e.target.value as Sort); save('cave.sort', e.target.value) }} aria-label="Trier">
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <ul className="wine-list">
            {list.map(({ wine, bottles: bs }) => (
              <li key={wine.id}>
                <Link to={`/vin/${wine.id}`} className="wine-card">
                  <WineThumb wine={wine} />
                  <span className="grow">
                    <span className="wine-name">{wineTitle(wine)} {hearts.has(wine.id) && '❤️'}</span>
                    <span className="muted small block">{[wine.producer, wine.region].filter(Boolean).join(' · ')}</span>
                    <span className="muted small block">{bs.map((b) => placeOf(b, racks)).join(', ')}</span>
                  </span>
                  <span className="end">
                    <span className="qty">×{bs.length}</span>
                    <GardePill wine={wine} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {cell && (
        <Sheet title={placeOf(cell.bottle, racks)} onClose={() => setCell(null)}>
          <div className="stack">
            <div className="row">
              <WineThumb wine={cell.wine} size={64} />
              <div className="grow">
                <div className="wine-name">{wineTitle(cell.wine)}</div>
                <div className="muted small">{cell.wine.producer}</div>
                <div className="small">{gardeText(cell.wine)}</div>
                {cell.bottle.reserved_for && <div className="small">🔒 Réservée : {cell.bottle.reserved_for}</div>}
              </div>
            </div>
            <button className="btn primary" onClick={() => { setOut(cell); setCell(null) }}>Sortir cette bouteille</button>
            <button className="btn" onClick={() => navigate(`/vin/${cell.wine.id}`)}>Voir la fiche (déplacer, réserver…)</button>
          </div>
        </Sheet>
      )}
      {out && <TakeOutSheet wine={out.wine} bottle={out.bottle} onClose={() => setOut(null)} />}
    </div>
  )
}
