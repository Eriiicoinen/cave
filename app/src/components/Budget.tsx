import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { budgetOf, euros, savePrefs } from '../lib/cellar'

/** Jauge du budget vin de l'année (rien si aucun budget n'est fixé). */
export function BudgetGauge({ compact }: { compact?: boolean }) {
  const { prefs, wines, movements } = useCave()
  const b = budgetOf(prefs, wines, movements)
  if (!b) return null
  const over = b.left < 0
  return (
    <div className="budget" aria-label={`Budget ${new Date().getFullYear()} : ${euros(b.spent)} dépensés sur ${euros(b.budget)}`}>
      <div className="budget-track"><span className={`budget-fill${over ? ' over' : b.share > 0.85 ? ' warn' : ''}`} style={{ width: `${Math.min(100, b.share * 100)}%` }} /></div>
      <span className={compact ? 'muted small' : 'small'}>
        {euros(b.spent)} sur {euros(b.budget)} {compact ? 'de budget' : `dépensés en ${new Date().getFullYear()}`} · {over
          ? <strong className="error">{euros(-b.left)} de dépassement</strong>
          : <>reste <strong>{euros(b.left)}</strong></>}
      </span>
    </div>
  )
}

/** Réglage du budget annuel. */
export function BudgetCard() {
  const { prefs, householdId, reload } = useCave()
  const [text, setText] = useState(prefs?.budget_eur != null ? String(Number(prefs.budget_eur)) : '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault()
    const v = text.trim() ? Number(text.replace(',', '.').replace(/\s/g, '')) : null
    if (v != null && !(v >= 0)) { setMsg('Montant invalide.'); return }
    setBusy(true)
    try { await savePrefs(householdId, { budget_eur: v }); await reload(); setMsg(v ? 'Budget enregistré.' : 'Budget retiré.') } catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  return (
    <section className="card stack">
      <h2>Budget vin</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Combien veux-tu dépenser en vin cette année ? Les entrées en cave sont comptées au prix de chaque bouteille. Le budget est rappelé en magasin et dans les recommandations.
      </p>
      <form className="row" onSubmit={(e) => void save(e)}>
        <input className="grow" inputMode="decimal" placeholder="ex. 600" value={text} onChange={(e) => setText(e.target.value)} aria-label="Budget annuel en euros" />
        <span className="muted">€ / an</span>
        <button className="btn soft" disabled={busy}>OK</button>
      </form>
      <BudgetGauge />
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
      <Link to="/explorer/valeur" className="small">Voir la valeur de la cave</Link>
    </section>
  )
}
