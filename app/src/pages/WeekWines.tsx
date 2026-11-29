import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Spinner, WineThumb } from '../components/bits'
import { useToast } from '../components/Toast'
import { planWeek, type WeekResult } from '../lib/ai'
import { deletePlan, placeOf, setPlan, wineTitle } from '../lib/cellar'
import { garde, urgency } from '../lib/garde'
import { todayISO } from '../lib/menu'

const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return iso === todayISO() ? 'Aujourd\'hui' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })
}

/** Plan des vins de la semaine : une bouteille par repas du menu Recettes, et ce qu'il faut remonter de la cave. */
export default function WeekWines() {
  const { wines, bottles, racks, plans, householdId, reload } = useCave()
  const show = useToast()
  const [draft, setDraft] = useState<WeekResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const byId = new Map(wines.map((w) => [w.id, w]))
  const stock = wines.filter((w) => bottles.some((b) => b.wine_id === w.id) && garde(w) !== 'garder').sort((a, b) => urgency(a) - urgency(b))
  const upcoming = plans.filter((p) => p.day >= todayISO()).sort((a, b) => (a.day + a.meal).localeCompare(b.day + b.meal))

  async function ask() {
    setBusy(true)
    setError('')
    try { setDraft(await planWeek()) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  async function validate() {
    if (!draft) return
    setBusy(true)
    try {
      for (const p of draft.plan) {
        if (p.wine_id) await setPlan(householdId, { day: p.day, meal: p.meal, wine_id: p.wine_id, week_item_id: p.week_item_id, dish: p.dish, why: p.why })
      }
      await reload()
      setDraft(null)
      show('Plan enregistré. Je te rappellerai le service chaque soir.')
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  // Bouteilles à remonter : une par repas prévu, à son emplacement
  const toFetch = new Map<string, number>()
  for (const p of upcoming) toFetch.set(p.wine_id, (toFetch.get(p.wine_id) ?? 0) + 1)

  return (
    <div className="page">
      <Link to="/explorer" className="btn ghost back">‹ Explorer</Link>
      <h1>Vins de la semaine</h1>
      <p className="muted" style={{ margin: 0 }}>Une bouteille de ta cave pour chaque repas du menu Recettes qui le mérite.</p>

      {!draft && (busy ? <Spinner text="Je regarde ton menu et ta cave…" /> : (
        <button className="btn primary" onClick={() => void ask()}>{upcoming.length ? 'Refaire le plan avec le sommelier' : 'Préparer le plan avec le sommelier'}</button>
      ))}
      {error && <p className="error">{error}</p>}

      {draft && (
        <section className="card stack">
          <h2>Proposition</h2>
          <ul className="plain week-plan">
            {draft.plan.map((p, i) => (
              <li key={p.week_item_id}>
                <span className="muted small">{dayLabel(p.day)} · {p.meal === 'midi' ? 'midi' : 'soir'} · {p.dish}</span>
                <select value={p.wine_id ?? ''} onChange={(e) => setDraft({ ...draft, plan: draft.plan.map((x, k) => (k === i ? { ...x, wine_id: e.target.value || null } : x)) })}>
                  <option value="">Sans vin</option>
                  {stock.map((w) => <option key={w.id} value={w.id}>{wineTitle(w)}</option>)}
                </select>
                {p.wine_id && <span className="small">{p.why}</span>}
              </li>
            ))}
          </ul>
          {draft.tip && <p className="tip">{draft.tip}</p>}
          <div className="grid-2">
            <button className="btn primary" disabled={busy} onClick={() => void validate()}>Valider</button>
            <button className="btn ghost" onClick={() => setDraft(null)}>Annuler</button>
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="card stack">
          <h2>Prévu</h2>
          <ul className="wine-list">
            {upcoming.map((p) => {
              const w = byId.get(p.wine_id)
              return w && (
                <li key={p.id} className="row">
                  <WineThumb wine={w} size={40} />
                  <div className="grow">
                    <span className="muted small">{dayLabel(p.day)} · {p.meal}{p.dish ? ` · ${p.dish}` : ''}</span>
                    <div><Link to={`/vin/${w.id}`} className="wine-name">{wineTitle(w)}</Link></div>
                  </div>
                  <button className="btn ghost icon" aria-label="Retirer" onClick={() => void deletePlan(p.id).then(reload)}><Trash2 size={16} /></button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {toFetch.size > 0 && (
        <section className="card stack">
          <h2>À remonter de la cave</h2>
          <ul className="plain">
            {[...toFetch.entries()].map(([id, n]) => {
              const w = byId.get(id)
              const places = bottles.filter((b) => b.wine_id === id).slice(0, n).map((b) => placeOf(b, racks))
              const missing = n - places.length
              return w && (
                <li key={id}>
                  <strong>{n} × {wineTitle(w)}</strong> <span className="muted small">· {places.join(', ')}{missing > 0 ? ` · il en manque ${missing}` : ''}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
