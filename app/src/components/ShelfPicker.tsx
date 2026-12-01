import { Link } from 'react-router-dom'
import type { Bottle, Rack } from '../lib/cellar'

type Props = {
  racks: Rack[]
  bottles: Bottle[]
  /** Étagère choisie ; null = « à ranger ». */
  value: string | null
  onChange: (shelfId: string | null) => void
}

/** Choix de l'étagère : une pastille par étagère (avec son nombre de bouteilles), plus « À ranger ». */
export default function ShelfPicker({ racks, bottles, value, onChange }: Props) {
  if (!racks.length) {
    return <p className="muted small" style={{ margin: 0 }}>Pas encore d'étagère : les bouteilles seront « à ranger ». <Link to="/reglages">Indiquer mes étagères</Link></p>
  }
  const count = (id: string) => bottles.filter((b) => b.rack_id === id).length
  return (
    <div className="chips">
      {racks.map((r) => (
        <button key={r.id} type="button" className={`chip${value === r.id ? ' on' : ''}`} onClick={() => onChange(r.id)}>
          {r.name} <span className="muted">· {count(r.id)}</span>
        </button>
      ))}
      <button type="button" className={`chip${value === null ? ' on' : ''}`} onClick={() => onChange(null)}>À ranger</button>
    </div>
  )
}
