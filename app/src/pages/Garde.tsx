import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { GardePill } from '../components/bits'
import { wineTitle } from '../lib/cellar'
import { thisYear, urgency } from '../lib/garde'
import { BackLink } from './Explore'

/** Frise de garde : une ligne par vin, de « prêt » à « à boire avant », apogée en plus foncé. */
export default function Garde() {
  const { wines, bottles } = useCave()
  const now = thisYear()
  const stock = wines.filter((w) => bottles.some((b) => b.wine_id === w.id))
  const known = stock.filter((w) => w.drink_from || w.drink_until).sort((a, b) => urgency(a) - urgency(b))
  const unknown = stock.filter((w) => !w.drink_from && !w.drink_until)
  const start = now
  const end = Math.max(now + 5, ...known.map((w) => w.drink_until ?? w.peak_until ?? now))
  const years = Array.from({ length: end - start + 1 }, (_, i) => start + i)
  const step = Math.max(1, Math.ceil(years.length / 5))
  const pct = (y: number) => `${((Math.min(Math.max(y, start), end + 1) - start) / (end + 1 - start)) * 100}%`
  const count = (w: string) => bottles.filter((b) => b.wine_id === w).length

  // Embouteillages : bouteilles dont la limite tombe chaque année
  const jam = years.map((y) => ({ y, n: known.filter((w) => (w.drink_until ?? w.peak_until) === y).reduce((s, w) => s + count(w.id), 0) }))
  const peak = jam.reduce((a, b) => (b.n > a.n ? b : a), { y: 0, n: 0 })

  return (
    <div className="page">
      <BackLink />
      <h1>Frise de garde</h1>
      {peak.n >= 4 && <p className="notice">⚠️ {peak.n} bouteilles arrivent en limite de garde en {peak.y} : pense à les ouvrir avant.</p>}
      {known.length === 0 ? <div className="empty">Les fenêtres de garde apparaissent quand tu ajoutes des bouteilles par photo (Claude les estime) ou à la main.</div> : (
        <section className="card frise">
          <div className="frise-years">
            {years.filter((_, i) => i % step === 0).map((y) => <span key={y} style={{ left: pct(y) }}>{y}</span>)}
          </div>
          {known.map((w) => {
            const a = Math.max(w.drink_from ?? start, start)
            // Bouteille passée : petit repère rouge au début de la frise
            const b = Math.max((w.drink_until ?? w.peak_until ?? end) + 1, a + 0.4)
            const late = (w.drink_until ?? w.peak_until ?? end) < now
            return (
              <Link key={w.id} to={`/vin/${w.id}`} className="frise-row">
                <span className="frise-name"><i className={`dot c-${w.color}`} /> {wineTitle(w)} <span className="muted">×{count(w.id)}</span></span>
                <span className="frise-track">
                  <span className={late ? 'gbar-late' : 'gbar-ok'} style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }} />
                  {w.peak_from && w.peak_until && <span className="gbar-peak" style={{ left: pct(w.peak_from), width: `calc(${pct(w.peak_until + 1)} - ${pct(w.peak_from)})` }} />}
                  <span className="gbar-now" style={{ left: pct(now + new Date().getMonth() / 12) }} />
                </span>
              </Link>
            )
          })}
          <p className="muted small" style={{ margin: '8px 0 0' }}>Clair : à boire · foncé : apogée · trait : aujourd'hui.</p>
        </section>
      )}
      {unknown.length > 0 && (
        <section className="card stack">
          <h2>Garde à compléter</h2>
          <ul className="plain">{unknown.map((w) => <li key={w.id}><Link to={`/vin/${w.id}`}>{wineTitle(w)}</Link> <GardePill wine={w} /></li>)}</ul>
        </section>
      )}
    </div>
  )
}
