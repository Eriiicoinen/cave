import { useState } from 'react'
import { COLOR_ORDER, COLORS, type WineFields } from '../lib/cellar'
import { REGIONS } from '../lib/fun'
import { Chips } from './bits'

export const EMPTY_WINE: WineFields = {
  producer: null, cuvee: null, appellation: null, region: null, country: 'France', color: 'rouge', vintage: null,
  grapes: [], abv: null, volume_cl: 75, drink_from: null, peak_from: null, peak_until: null, drink_until: null,
  serving_temp: null, decant_minutes: null, profile: null, pairings: [], notes: null, price_eur: null, estimated: [],
}

const VOLUMES = [{ v: 37, label: '37,5 cl' }, { v: 50, label: '50 cl' }, { v: 75, label: '75 cl' }, { v: 150, label: 'Magnum' }, { v: 300, label: 'Jéroboam' }]

const txt = (v: string) => (v.trim() ? v.trim() : null)
const num = (v: string) => (v.trim() && !Number.isNaN(Number(v.replace(',', '.'))) ? Number(v.replace(',', '.')) : null)

/** Prix en euros : on garde le texte tapé (« 12, » reste « 12, » le temps d'écrire les centimes). */
function PriceInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value).replace('.', ','))
  const [seen, setSeen] = useState(value)
  if (value !== seen) { setSeen(value); if (num(draft) !== value) setDraft(value == null ? '' : String(value).replace('.', ',')) }
  return (
    <input inputMode="decimal" placeholder="Ex. 18" value={draft}
      onChange={(e) => { setDraft(e.target.value); const n = num(e.target.value); if (n == null || n >= 0) onChange(n) }} />
  )
}

/** Fiche d'un vin, modifiable. Les champs déduits par Claude portent la mention « estimé ». */
export default function WineForm({ value, onChange }: { value: WineFields; onChange: (w: WineFields) => void }) {
  const [more, setMore] = useState(false)
  const set = <K extends keyof WineFields>(k: K, v: WineFields[K]) =>
    onChange({ ...value, [k]: v, estimated: value.estimated.filter((e) => e !== k) })
  const est = (k: keyof WineFields) => value.estimated.includes(k) ? <em className="est">estimé</em> : null
  const field = (k: keyof WineFields, label: string, input: React.ReactNode) => (
    <label className="field"><span>{label} {est(k)}</span>{input}</label>
  )
  const text = (k: 'producer' | 'cuvee' | 'appellation' | 'serving_temp' | 'profile', placeholder = '') => (
    <input value={(value[k] as string | null) ?? ''} placeholder={placeholder} onChange={(e) => set(k, txt(e.target.value) as never)} />
  )
  const year = (k: 'vintage' | 'drink_from' | 'peak_from' | 'peak_until' | 'drink_until') => (
    <input inputMode="numeric" value={value[k] ?? ''} placeholder="Année"
      onChange={(e) => set(k, num(e.target.value) as never)} />
  )

  return (
    <div className="stack">
      <Chips options={COLOR_ORDER.map((c) => ({ value: c, label: <><i className={`dot c-${c}`} /> {COLORS[c].label}</> }))}
        value={value.color} onChange={(c) => set('color', c)} />
      {field('appellation', 'Appellation', text('appellation', 'Ex. Crozes-Hermitage'))}
      {field('producer', 'Domaine / producteur', text('producer', 'Ex. Domaine Combier'))}
      <div className="grid-2">
        {field('cuvee', 'Cuvée', text('cuvee'))}
        {field('vintage', 'Millésime', year('vintage'))}
      </div>
      <div className="grid-2">
        {field('region', 'Région', (
          <input list="regions" value={value.region ?? ''} onChange={(e) => set('region', txt(e.target.value))} />
        ))}
        {field('country', 'Pays', <input value={value.country} onChange={(e) => set('country', e.target.value.trim() || 'France')} />)}
      </div>
      {field('price_eur', 'Prix d\'une bouteille (€)', <PriceInput value={value.price_eur} onChange={(v) => set('price_eur', v)} />)}
      <datalist id="regions">{REGIONS.map((r) => <option key={r.name} value={r.name} />)}</datalist>

      <div className="garde-fields">
        <span className="field-title">Garde {est('drink_from') ?? est('drink_until')}</span>
        <div className="grid-4">
          <label className="field mini"><span>Prêt dès</span>{year('drink_from')}</label>
          <label className="field mini"><span>Apogée de</span>{year('peak_from')}</label>
          <label className="field mini"><span>à</span>{year('peak_until')}</label>
          <label className="field mini"><span>Boire avant</span>{year('drink_until')}</label>
        </div>
      </div>

      <button type="button" className="btn ghost small-btn" onClick={() => setMore(!more)}>{more ? 'Moins de détails' : 'Plus de détails (cépages, service…)'}</button>
      {more && (
        <>
          {field('grapes', 'Cépages', (
            <input value={value.grapes.join(', ')} placeholder="Syrah, Grenache"
              onChange={(e) => set('grapes', e.target.value.split(',').map((g) => g.trim()).filter(Boolean))} />
          ))}
          <div className="grid-2">
            {field('abv', 'Degré (%)', <input inputMode="decimal" value={value.abv ?? ''} onChange={(e) => set('abv', num(e.target.value))} />)}
            {field('volume_cl', 'Contenance', (
              <select value={value.volume_cl} onChange={(e) => set('volume_cl', Number(e.target.value))}>
                {VOLUMES.map((v) => <option key={v.v} value={v.v}>{v.label}</option>)}
              </select>
            ))}
          </div>
          <div className="grid-2">
            {field('serving_temp', 'Service', text('serving_temp', '16-17 °C'))}
            {field('decant_minutes', 'Aération (min)', <input inputMode="numeric" value={value.decant_minutes ?? ''} onChange={(e) => set('decant_minutes', num(e.target.value))} />)}
          </div>
          {field('profile', 'Style', text('profile', 'Rouge souple et fruité'))}
          {field('notes', 'Notes', <textarea rows={3} value={value.notes ?? ''} onChange={(e) => set('notes', txt(e.target.value))} />)}
        </>
      )}
    </div>
  )
}
