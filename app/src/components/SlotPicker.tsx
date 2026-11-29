import type { Bottle, Rack, Slot, Wine } from '../lib/cellar'
import { slotLabel } from '../lib/cellar'
import RackGrid from './RackGrid'

type Props = {
  racks: Rack[]
  bottles: Bottle[]
  wines: Map<string, Wine>
  selected: Slot[]
  max: number
  onChange: (slots: Slot[]) => void
}

/** Choix des cases : on touche les cases libres (jusqu'à max). Les cases déjà occupées ne sont pas sélectionnables. */
export default function SlotPicker({ racks, bottles, wines, selected, max, onChange }: Props) {
  if (!racks.length) return <p className="muted small">Pas encore de casier : les bouteilles seront « à ranger ».</p>
  const key = (s: Slot) => `${s.rack_id}:${s.row}:${s.col}`
  const sel = new Set(selected.map(key))
  const toggle = (s: Slot) => {
    if (sel.has(key(s))) onChange(selected.filter((x) => key(x) !== key(s)))
    else if (max === 1) onChange([s])
    else if (selected.length < max) onChange([...selected, s])
    else onChange([...selected.slice(1), s])
  }
  const names = new Map(racks.map((r) => [r.id, r.name]))
  return (
    <div className="stack">
      <p className="muted small" style={{ margin: 0 }}>
        {selected.length
          ? `Case${selected.length > 1 ? 's' : ''} : ${selected.map((s) => `${names.get(s.rack_id)} ${slotLabel(s.row, s.col)}`).join(', ')}`
          : 'Touche une case libre.'}
        {selected.length < max && selected.length > 0 ? ` · ${max - selected.length} à ranger plus tard` : ''}
      </p>
      {racks.map((r) => (
        <div key={r.id} className="stack" style={{ gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>{r.name}</span>
          <RackGrid rack={r} bottles={bottles} wines={wines}
            highlight={selected.filter((s) => s.rack_id === r.id)}
            onCell={(row, col, b) => { if (!b) toggle({ rack_id: r.id, row, col }) }} />
        </div>
      ))}
    </div>
  )
}
