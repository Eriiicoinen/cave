import { Camera } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import RackGrid from '../components/RackGrid'
import { slotLabel, wineTitle, type Wine } from '../lib/cellar'

export default function CellarPage() {
  const { racks, wines, bottles } = useCave()
  const [view, setView] = useState<'liste' | 'casiers'>(() => (localStorage.getItem('cave.view') as 'liste' | 'casiers' | null) ?? 'casiers')
  const pick = (v: typeof view) => { setView(v); try { localStorage.setItem('cave.view', v) } catch { /* ignoré */ } }
  const wineById = new Map(wines.map((w) => [w.id, w]))
  const rackById = new Map(racks.map((r) => [r.id, r]))

  // Liste : un vin par ligne, avec ses emplacements
  const groups = new Map<string, { wine: Wine; places: string[] }>()
  for (const b of bottles) {
    const wine = wineById.get(b.wine_id)
    if (!wine) continue
    const g = groups.get(wine.id) ?? { wine, places: [] }
    const rack = b.rack_id ? rackById.get(b.rack_id) : undefined
    g.places.push(rack && b.slot_row != null && b.slot_col != null ? `${rack.name} ${slotLabel(b.slot_row, b.slot_col)}` : 'à ranger')
    groups.set(wine.id, g)
  }
  const list = [...groups.values()].sort((a, b) => wineTitle(a.wine).localeCompare(wineTitle(b.wine), 'fr'))

  return (
    <div className="page">
      <h1>Ma cave</h1>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={view === 'casiers'} onClick={() => pick('casiers')}>Casiers</button>
        <button role="tab" aria-selected={view === 'liste'} onClick={() => pick('liste')}>Liste</button>
      </div>

      {view === 'casiers' ? (
        racks.length === 0 ? (
          <div className="empty">Aucun casier pour l'instant. <Link to="/reglages">Décrire mes casiers</Link></div>
        ) : racks.map((r) => {
          const n = bottles.filter((b) => b.rack_id === r.id).length
          return (
            <section key={r.id} className="card stack">
              <div className="row between">
                <h2>{r.name}</h2>
                <span className="muted small">{n} / {r.rows * r.cols}</span>
              </div>
              <RackGrid rack={r} bottles={bottles} wines={wineById} />
            </section>
          )
        })
      ) : list.length === 0 ? (
        <div className="empty stack">
          <span>La cave est vide pour l'instant.</span>
          <Link to="/scan" className="btn soft"><Camera size={20} /> Scanner une première étiquette</Link>
        </div>
      ) : (
        <ul className="wine-list">
          {list.map(({ wine, places }) => (
            <li key={wine.id} className="wine-card">
              <i className={`dot big c-${wine.color}`} />
              <div className="grow">
                <div className="wine-name">{wineTitle(wine)}</div>
                <div className="muted small">{[wine.producer, wine.region].filter(Boolean).join(' · ')}</div>
                <div className="muted small">{places.join(', ')}</div>
              </div>
              <span className="qty">×{places.length}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
