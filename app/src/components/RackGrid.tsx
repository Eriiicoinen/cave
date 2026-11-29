import { slotLabel, wineTitle, type Bottle, type Rack, type Wine } from '../lib/cellar'

type Props = {
  rack: Rack
  bottles?: Bottle[]
  wines?: Map<string, Wine>
  onCell?: (row: number, col: number, bottle: Bottle | undefined) => void
  selected?: { row: number; col: number } | null
  /** Miniature sans numéros de rangées et colonnes (aperçus). */
  mini?: boolean
}

/** Casier vu de face : une capsule par case, colorée selon le vin, en pointillés si la case est libre. */
export default function RackGrid({ rack, bottles = [], wines, onCell, selected, mini }: Props) {
  const at = new Map(bottles.filter((b) => b.rack_id === rack.id).map((b) => [`${b.slot_row}:${b.slot_col}`, b]))
  const range = (n: number) => Array.from({ length: n }, (_, i) => i)
  const cell = (r: number, c: number) => {
    const b = at.get(`${r}:${c}`)
    const wine = b ? wines?.get(b.wine_id) : undefined
    const isSel = selected?.row === r && selected?.col === c
    const label = `${slotLabel(r, c)} : ${wine ? wineTitle(wine) : b ? 'bouteille' : 'libre'}`
    return (
      <button key={`${r}:${c}`} type="button" aria-label={label} title={label} disabled={!onCell}
        className={`cap${b ? ` full c-${wine?.color ?? 'autre'}` : ''}${isSel ? ' sel' : ''}`}
        onClick={() => onCell?.(r, c, b)} />
    )
  }
  if (mini) {
    return (
      <div className="rack mini" style={{ gridTemplateColumns: `repeat(${rack.cols}, minmax(0, 1fr))` }}>
        {range(rack.rows).flatMap((r) => range(rack.cols).map((c) => cell(r, c)))}
      </div>
    )
  }
  return (
    <div className="rack" style={{ gridTemplateColumns: `1.2em repeat(${rack.cols}, minmax(0, 1fr))` }}>
      <span />
      {range(rack.cols).map((c) => <span key={`h${c}`} className="rack-head">{c + 1}</span>)}
      {range(rack.rows).flatMap((r) => [
        <span key={`r${r}`} className="rack-head">{String.fromCharCode(65 + r)}</span>,
        ...range(rack.cols).map((c) => cell(r, c)),
      ])}
    </div>
  )
}
