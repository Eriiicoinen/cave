import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useCave } from '../App'
import { BudgetGauge } from '../components/Budget'
import { ColorDot, Spinner } from '../components/bits'
import { useToast } from '../components/Toast'
import { recommend, tasteProfile } from '../lib/ai'
import { addWish, budgetOf, euros, MAX_PRICE_ALERTS, type Reco, type Taste } from '../lib/cellar'
import { familyOf } from '../lib/tasting'
import { BackLink } from './Explore'

const AXES: { key: keyof Taste['radar']; label: string }[] = [
  { key: 'fruit', label: 'Fruit' },
  { key: 'mineralite', label: 'Minéralité' },
  { key: 'acidite', label: 'Fraîcheur' },
  { key: 'puissance', label: 'Puissance' },
  { key: 'boise', label: 'Boisé' },
  { key: 'evolution', label: 'Évolution' },
]

/** Radar des préférences (0 à 5 sur chaque axe). */
function Radar({ radar }: { radar: Taste['radar'] }) {
  const S = 260, C = S / 2, R = 86
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length
    return [C + Math.cos(a) * R * (v / 5), C + Math.sin(a) * R * (v / 5)] as const
  }
  const poly = AXES.map((ax, i) => pt(i, Math.max(0, Math.min(5, radar[ax.key] ?? 0))).join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="radar" role="img"
      aria-label={AXES.map((ax) => `${ax.label} ${Math.round(radar[ax.key] ?? 0)} sur 5`).join(', ')}>
      {[1, 2, 3, 4, 5].map((r) => <polygon key={r} points={AXES.map((_, i) => pt(i, r).join(',')).join(' ')} className="ring" />)}
      {AXES.map((ax, i) => {
        const [x, y] = pt(i, 5)
        const [lx, ly] = pt(i, 6.3)
        return (
          <g key={ax.key}>
            <line x1={C} y1={C} x2={x} y2={y} className="spoke" />
            <text x={lx} y={ly} textAnchor={Math.abs(lx - C) < 4 ? 'middle' : lx > C ? 'start' : 'end'} dominantBaseline="middle" className="axis">{ax.label}</text>
          </g>
        )
      })}
      <polygon points={poly} className="area" />
      {AXES.map((ax, i) => { const [x, y] = pt(i, Math.max(0, Math.min(5, radar[ax.key] ?? 0))); return <circle key={ax.key} cx={x} cy={y} r={4} className="dot-pt" /> })}
    </svg>
  )
}

export default function TastePage() {
  const { prefs, movements, wishes, wines, householdId, reload } = useCave()
  const show = useToast()
  const [busy, setBusy] = useState<'taste' | 'recos' | null>(null)
  const [error, setError] = useState('')
  const taste = prefs?.taste ?? null
  const rated = movements.filter((m) => m.kind === 'out' && m.reason === 'bue' && (m.rating || m.score || m.favorite || m.rebuy || m.aromas?.length)).length
    + wishes.filter((w) => w.source === 'ailleurs' && w.rating).length
  const fresh = rated - (prefs?.taste_count ?? 0)
  const b = budgetOf(prefs, wines, movements)
  const alerts = wishes.filter((w) => !w.done && w.target_price != null).length

  async function run(kind: 'taste' | 'recos', fn: () => Promise<unknown>) {
    setBusy(kind)
    setError('')
    try { await fn(); await reload() } catch (e) { setError((e as Error).message) }
    setBusy(null)
  }
  const updateTaste = () => run('taste', () => tasteProfile(householdId))
  const moreRecos = () => run('recos', () => recommend(householdId, b && b.left > 0 ? Math.min(80, b.left) : null, (prefs?.recos ?? []).map((r) => `${r.producer ?? ''} ${r.name}`)))

  async function toWish(r: Reco, alert: boolean) {
    if (alert && alerts >= MAX_PRICE_ALERTS) { show(`Déjà ${MAX_PRICE_ALERTS} alertes prix : retire-en une dans Achats.`); return }
    try {
      await addWish(householdId, {
        name: `${r.name}${r.producer ? ` · ${r.producer}` : ''}`, color: r.color, source: 'conseil', why: r.why,
        ...(alert ? { target_price: Math.round(r.price_eur) } : {}),
      })
      await reload()
      show(alert ? `Alerte prix sous ${euros(Math.round(r.price_eur))} : je vérifie chaque lundi.` : 'Ajouté à tes envies.')
    } catch (e) { show((e as Error).message) }
  }
  const inWishes = (r: Reco) => wishes.some((w) => w.name.startsWith(r.name) && (!r.producer || w.name.includes(r.producer)))

  return (
    <div className="page">
      <BackLink />
      <h1>Mon profil de goût</h1>

      {!taste ? (
        <section className="card stack">
          {rated < 3 ? (
            <>
              <p style={{ margin: 0 }}>Il me faut au moins 3 bouteilles notées pour dresser ton profil (tu en as {rated}).</p>
              <p className="muted small" style={{ margin: 0 }}>Après une bouteille, mets des étoiles, un coup de cœur, ou remplis la fiche de dégustation (arômes, bouche).</p>
              <Link to="/explorer/journal" className="btn soft">Noter mes bouteilles</Link>
            </>
          ) : (
            <>
              <p style={{ margin: 0 }}>{rated} dégustations notées : de quoi dresser ton portrait de buveur.</p>
              <button className="btn primary" disabled={!!busy} onClick={() => void updateTaste()}>{busy === 'taste' ? <Spinner text="J'analyse tes dégustations…" /> : '👅 Dresser mon profil'}</button>
            </>
          )}
        </section>
      ) : (
        <>
          <section className="card stack">
            <p style={{ margin: 0 }}>{taste.portrait}</p>
            <Radar radar={taste.radar} />
            {taste.likes.length > 0 && <div><span className="field-title">Tu aimes</span><div className="chips wrap">{taste.likes.map((l) => <span key={l} className="chip on static">{l}</span>)}</div></div>}
            {taste.dislikes.length > 0 && <div><span className="field-title">Moins ton truc</span><div className="chips wrap">{taste.dislikes.map((l) => <span key={l} className="chip static">{l}</span>)}</div></div>}
            {taste.aromas.length > 0 && <p className="small" style={{ margin: 0 }}>Tes arômes : {taste.aromas.map((a) => `${familyOf(a)?.emoji ?? ''} ${a}`).join(' · ')}</p>}
            <p className="muted small" style={{ margin: 0 }}>
              D'après {prefs?.taste_count} dégustation{(prefs?.taste_count ?? 0) > 1 ? 's' : ''}{prefs?.taste_at ? `, le ${new Date(prefs.taste_at).toLocaleDateString('fr-FR')}` : ''}.
              {fresh >= 3 ? ` ${fresh} nouvelles depuis : mets-le à jour.` : ''}
            </p>
            <button className={`btn ${fresh >= 3 ? 'soft' : 'ghost'}`} disabled={!!busy || fresh < 1} onClick={() => void updateTaste()}>
              {busy === 'taste' ? <Spinner text="J'analyse tes dégustations…" /> : fresh < 1 ? 'Profil à jour' : 'Mettre à jour mon profil'}
            </button>
          </section>

          <section className="card stack">
            <h2>5 vins à découvrir</h2>
            <BudgetGauge compact />
            {(prefs?.recos ?? []).length === 0 && <p className="muted" style={{ margin: 0 }}>Des vins que tu n'as pas, choisis d'après tes goûts{b && b.left > 0 ? ' et ton budget' : ''}.</p>}
            <ul className="plain reco-list">
              {(prefs?.recos ?? []).map((r) => (
                <li key={`${r.producer}-${r.name}`} className="reco">
                  <div className="row">
                    <ColorDot color={r.color} />
                    <span className="grow"><strong>{r.name}</strong>{r.producer && <span className="muted"> · {r.producer}</span>}</span>
                    <span className="muted small">≈ {euros(Math.round(r.price_eur))}</span>
                  </div>
                  <p className="small" style={{ margin: 0 }}>{r.why}{r.region ? <span className="muted"> · {r.region}</span> : null}</p>
                  {inWishes(r) ? <span className="muted small">Dans tes envies ✓</span> : (
                    <div className="row">
                      <button className="btn ghost small-btn" onClick={() => void toWish(r, false)}>➕ Envies</button>
                      <button className="btn ghost small-btn" onClick={() => void toWish(r, true)}>🔔 Alerte sous {euros(Math.round(r.price_eur))}</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <button className="btn soft" disabled={!!busy} onClick={() => void moreRecos()}>
              {busy === 'recos' ? <Spinner text="Je cherche des idées…" /> : (prefs?.recos ?? []).length ? "D'autres idées" : '✨ Me proposer 5 vins'}
            </button>
          </section>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
