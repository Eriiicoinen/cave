import { useState } from 'react'
import { useCave } from '../App'
import { STANDALONE } from '../lib/supabase'
import { Spinner } from '../components/bits'
import { useToast } from '../components/Toast'
import { analyseBalance, cached, remember, type BalanceResult } from '../lib/ai'
import { addWish, COLOR_ORDER, COLORS, type WineColor } from '../lib/cellar'
import { regionOf } from '../lib/fun'
import { thisYear } from '../lib/garde'
import { BackLink } from './Explore'

function Bars({ rows }: { rows: { key: string; label: string; n: number; cls?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="bars-label">{r.label}</span>
          <span className="bars-track"><span className={`bars-fill ${r.cls ?? ''}`} style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <span className="bars-n">{r.n}</span>
        </li>
      ))}
    </ul>
  )
}

export default function Balance() {
  const { wines, bottles, movements, householdId } = useCave()
  const show = useToast()
  const [ai, setAi] = useState<BalanceResult | null>(() => cached<BalanceResult>('balance')?.value ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const byId = new Map(wines.map((w) => [w.id, w]))
  const year = thisYear()

  const stockBy = (f: (c: WineColor) => boolean) => bottles.filter((b) => { const w = byId.get(b.wine_id); return w && f(w.color) }).length
  const sixMonths = movements.filter((m) => m.kind === 'out' && m.reason === 'bue' && Date.now() - new Date(m.at).getTime() < 182 * 86400000)
  const colors = COLOR_ORDER.filter((c) => c !== 'autre' || stockBy((x) => x === c))
  const colorRows = colors.map((c) => {
    const stock = stockBy((x) => x === c)
    const drunk = sixMonths.filter((m) => byId.get(m.wine_id)?.color === c).length
    const perMonth = drunk / 6
    return { c, stock, drunk, months: perMonth ? stock / perMonth : null }
  })

  const regions = new Map<string, number>()
  for (const b of bottles) {
    const w = byId.get(b.wine_id)
    if (!w) continue
    const r = regionOf(w) ?? w.region ?? (w.country !== 'France' ? w.country : 'Autre')
    regions.set(r, (regions.get(r) ?? 0) + 1)
  }
  const horizon = { now: 0, soon: 0, later: 0, unknown: 0 }
  for (const b of bottles) {
    const w = byId.get(b.wine_id)
    if (!w) continue
    const until = w.drink_until ?? w.peak_until
    if (!until && !w.drink_from) horizon.unknown++
    else if (w.drink_from && w.drink_from > year + 4) horizon.later++
    else if ((until ?? year + 10) <= year + 1) horizon.now++
    else if ((w.drink_from ?? year) > year + 1) horizon.soon++
    else horizon.now++
  }

  const month = new Date().getMonth()
  const seasonal: string[] = []
  if ((month >= 10 || month === 0) && stockBy((c) => c === 'bulles') < 3) seasonal.push(`🎄 Fêtes en vue : il te reste ${stockBy((c) => c === 'bulles')} bouteille(s) de bulles.`)
  if ((month >= 10 || month === 0) && stockBy((c) => c === 'doux') === 0) seasonal.push('🦆 Pas de vin doux pour le foie gras ou les desserts de fêtes.')
  if (month >= 4 && month <= 7 && stockBy((c) => c === 'rosé' || c === 'blanc') < 4) seasonal.push('☀️ L\'été arrive : prévois blancs et rosés pour les apéros.')

  async function run() {
    setBusy(true)
    setError('')
    try { const r = await analyseBalance(); setAi(r); remember('balance', r) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="page">
      <BackLink />
      <h1>Équilibre de la cave</h1>
      {seasonal.map((s) => <p key={s} className="notice">{s}</p>)}

      <section className="card stack">
        <h2>Couleurs : stock et consommation</h2>
        <table className="table">
          <thead><tr><th /><th>En cave</th><th>Bu (6 mois)</th><th>Autonomie</th></tr></thead>
          <tbody>
            {colorRows.map((r) => (
              <tr key={r.c}>
                <td><i className={`dot c-${r.c}`} /> {COLORS[r.c].plural}</td>
                <td>{r.stock}</td>
                <td>{r.drunk}</td>
                <td className={r.months != null && r.months < 2 ? 'warn' : ''}>{r.months == null ? '—' : r.months > 24 ? '2 ans +' : `${Math.round(r.months)} mois`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small" style={{ margin: 0 }}>Autonomie : combien de temps durera le stock au rythme des 6 derniers mois.</p>
      </section>

      <section className="card stack">
        <h2>Régions</h2>
        {regions.size ? <Bars rows={[...regions.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, label: k, n }))} /> : <p className="muted">Cave vide.</p>}
      </section>

      <section className="card stack">
        <h2>Horizons de garde</h2>
        <Bars rows={[
          { key: 'now', label: 'À boire (≤ 1 an)', n: horizon.now, cls: 'h-now' },
          { key: 'soon', label: 'Dans 2 à 5 ans', n: horizon.soon, cls: 'h-soon' },
          { key: 'later', label: 'Garde longue', n: horizon.later, cls: 'h-later' },
          ...(horizon.unknown ? [{ key: 'unknown', label: 'Inconnue', n: horizon.unknown }] : []),
        ]} />
      </section>

      <section className="card stack">
        <h2>L'avis du sommelier</h2>
        <p className="muted small" style={{ margin: 0 }}>Il croise ta cave et ce que tu bois{STANDALONE ? '' : ', et ce que tu cuisines dans Recettes'}.</p>
        {busy ? <Spinner text="Analyse de ta cave et de tes menus…" /> : <button className="btn soft" onClick={() => void run()}>{ai ? 'Refaire l\'analyse' : 'Analyser ma cave'}</button>}
        {error && <p className="error">{error}</p>}
        {ai && !busy && (
          <div className="stack">
            <p style={{ margin: 0 }}>{ai.summary}</p>
            {ai.gaps.length > 0 && <ul className="plain">{ai.gaps.map((g) => <li key={g.title}><strong>{g.title}</strong> <span className="muted small">· {g.why}</span></li>)}</ul>}
            <span className="field-title">À acheter</span>
            <ul className="plain">
              {ai.buy.map((b) => (
                <li key={b.name} className="buy">
                  <span className="grow"><i className={`dot c-${b.color}`} /> <strong>{b.quantity} × {b.name}</strong> <span className="muted small">· {b.why}</span></span>
                  <button className="btn ghost small-btn" onClick={() => void addWish(householdId, { name: `${b.name}${b.quantity > 1 ? ` (×${b.quantity})` : ''}`, color: b.color, source: 'équilibre', why: b.why }).then(() => show('Ajouté à tes achats.'))}>+ Achats</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
