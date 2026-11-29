import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Spinner, WineThumb } from '../components/bits'
import { useToast } from '../components/Toast'
import { cached, planEvent, remember, type EventResult } from '../lib/ai'
import { addWish, placeOf, setReserved, wineTitle } from '../lib/cellar'
import { mealsOn } from '../lib/menu'

/** Repas avec invités : le fil des vins de l'apéritif au dessert, pris dans la cave. */
export default function Occasion() {
  const { wines, bottles, racks, householdId, reload } = useCave()
  const show = useToast()
  const prev = cached<{ guests: number; menu: string; result: EventResult }>('event')?.value
  const [guests, setGuests] = useState(prev?.guests ?? 6)
  const [menu, setMenu] = useState(prev?.menu ?? '')
  const [result, setResult] = useState<EventResult | null>(prev?.result ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const byId = new Map(wines.map((w) => [w.id, w]))

  useEffect(() => {
    if (menu) return
    mealsOn(householdId).then((m) => { if (m.length) setMenu(m.map((x) => x.label).join(', ')) }).catch(() => {})
  }, [householdId, menu])

  async function run() {
    setBusy(true)
    setError('')
    try {
      const r = await planEvent(guests, menu)
      setResult(r)
      remember('event', { guests, menu, result: r })
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  async function reserveAll() {
    if (!result) return
    const label = window.prompt('Réserver ces bouteilles pour quelle occasion ?', 'Dîner du ' + new Date().toLocaleDateString('fr-FR'))
    if (!label) return
    let n = 0
    for (const p of result.plan) {
      if (!p.wine_id) continue
      const free = bottles.filter((b) => b.wine_id === p.wine_id && !b.reserved_for).slice(0, p.bottles)
      for (const b of free) { await setReserved(b.id, label); n++ }
    }
    await reload()
    show(`${n} bouteille(s) réservée(s) 🔒`)
  }

  return (
    <div className="page">
      <Link to="/explorer" className="btn ghost back">‹ Explorer</Link>
      <h1>Repas avec invités</h1>
      <section className="card stack">
        <div className="row between">
          <span className="field-title">Combien à table ?</span>
          <div className="stepper small">
            <button type="button" aria-label="Moins" onClick={() => setGuests(Math.max(1, guests - 1))}>−</button><span>{guests}</span><button type="button" aria-label="Plus" onClick={() => setGuests(Math.min(40, guests + 1))}>+</button>
          </div>
        </div>
        <label className="field"><span>Le menu</span>
          <textarea rows={3} placeholder="Apéro, gigot d'agneau, plateau de fromages, tarte au citron" value={menu} onChange={(e) => setMenu(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy || !menu.trim()} onClick={() => void run()}>Préparer les vins</button>
        {busy && <Spinner text="Je compose le fil des vins…" />}
        {error && <p className="error">{error}</p>}
      </section>

      {result && !busy && (
        <section className="card stack">
          <h2>Le fil des vins</h2>
          <ol className="event">
            {result.plan.map((p, i) => {
              const w = p.wine_id ? byId.get(p.wine_id) : undefined
              const avail = w ? bottles.filter((b) => b.wine_id === w.id) : []
              return (
                <li key={i}>
                  <span className="muted small">{p.moment} · {p.bottles} bouteille{p.bottles > 1 ? 's' : ''}</span>
                  {w ? (
                    <div className="row">
                      <WineThumb wine={w} size={40} />
                      <div className="grow">
                        <Link to={`/vin/${w.id}`} className="wine-name">{wineTitle(w)}</Link>
                        <div className="muted small">{avail.slice(0, p.bottles).map((b) => placeOf(b, racks)).join(', ')}{avail.length < p.bottles ? ` · il en manque ${p.bottles - avail.length}` : ''}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="buy">
                      <span className="grow"><strong>À acheter :</strong> {p.name}</span>
                      <button className="btn ghost small-btn" onClick={() => void addWish(householdId, { name: `${p.name}${p.bottles > 1 ? ` (×${p.bottles})` : ''}`, source: 'conseil', why: `${p.moment} pour ${guests}` }).then(() => show('Ajouté à tes achats.'))}>+ Achats</button>
                    </div>
                  )}
                  <p className="small" style={{ margin: '4px 0 0' }}>{p.why}</p>
                </li>
              )
            })}
          </ol>
          {result.tip && <p className="tip">{result.tip}</p>}
          <button className="btn soft" onClick={() => void reserveAll()}>🔒 Réserver ces bouteilles</button>
        </section>
      )}
    </div>
  )
}
