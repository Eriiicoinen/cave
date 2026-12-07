import { CalendarDays, Camera, Dices, LogOut, Settings as Gear, ShoppingBasket, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { STANDALONE } from '../lib/supabase'
import { ColorDot, GardePill, Spinner, WineThumb } from '../components/bits'
import { BudgetGauge } from '../components/Budget'
import Sheet from '../components/Sheet'
import TakeOutSheet, { RateForm } from '../components/TakeOut'
import { useToast } from '../components/Toast'
import { cached, estimatePrices, pairWine, remember, type PairResult } from '../lib/ai'
import { addWish, averagePrice, COLOR_ORDER, COLORS, euros, placeOf, setPlan, wineTitle, type Movement, type Wine, type WineColor } from '../lib/cellar'
import { monthChallenge } from '../lib/fun'
import { garde, urgency } from '../lib/garde'
import { mealsOn, todayISO, type Meal } from '../lib/menu'
import { useSession } from '../lib/session'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Bonsoir' : h < 18 ? 'Bonjour' : 'Bonsoir'
}

function load<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null }
}
function store(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* ignoré */ }
}

/** Rappel de service pour la bouteille choisie ce soir. */
function serviceReminder(w: Wine) {
  const h = new Date().getHours()
  if (['blanc', 'bulles', 'rosé', 'doux'].includes(w.color)) return `❄️ Mets ${wineTitle(w)} au frais${w.serving_temp ? ` (${w.serving_temp})` : ''}${h < 18 ? ' en fin d\'après-midi' : ' maintenant'}.`
  if (w.decant_minutes) return `🍷 Ouvre ${wineTitle(w)} ${w.decant_minutes} min avant le repas${w.serving_temp ? `, service ${w.serving_temp}` : ''}.`
  return `🍷 Sors ${wineTitle(w)} de la cave un peu avant le repas${w.serving_temp ? ` (${w.serving_temp})` : ''}.`
}

export default function Home() {
  const { me } = useSession()
  const { racks, wines, bottles, movements, plans, householdId, loading, offline, reload } = useCave()
  const show = useToast()
  const wineById = useMemo(() => new Map(wines.map((w) => [w.id, w])), [wines])
  const stock = useMemo(() => wines.filter((w) => bottles.some((b) => b.wine_id === w.id)), [wines, bottles])

  // ----- Ce soir
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [mealId, setMealId] = useState<string | null>(null)
  const [freeDish, setFreeDish] = useState('')
  const [pair, setPair] = useState<PairResult | null>(null)
  const [pairBusy, setPairBusy] = useState(false)
  const [pairError, setPairError] = useState('')
  const [opening, setOpening] = useState<{ wine: Wine; meal: Meal | null } | null>(null)
  const today = todayISO()

  useEffect(() => {
    mealsOn(householdId).then((m) => {
      setMeals(m)
      const pick = m.find((x) => x.meal === (new Date().getHours() >= 14 ? 'soir' : 'midi')) ?? m[m.length - 1] ?? null
      setMealId(pick?.id ?? null)
    }).catch(() => setMeals([]))
  }, [householdId])

  const meal = meals?.find((m) => m.id === mealId) ?? null
  const pairKey = meal ? `pair.${today}.${meal.id}` : null
  useEffect(() => { setPair(pairKey ? cached<PairResult>(pairKey)?.value ?? null : null); setPairError('') }, [pairKey])

  async function askPair(dish: string, m: Meal | null) {
    setPairBusy(true)
    setPairError('')
    try {
      const r = await pairWine(dish, m?.recipe_id)
      setPair(r)
      if (m) remember(`pair.${today}.${m.id}`, r)
    } catch (e) { setPairError((e as Error).message) }
    setPairBusy(false)
  }

  function choose(w: Wine, silent = false) {
    const m = meal?.meal ?? 'soir'
    void setPlan(householdId, { day: today, meal: m, wine_id: w.id, week_item_id: meal?.id ?? null, dish: meal?.label ?? (freeDish.trim() || null), why: null })
      .then(reload)
      .then(() => { if (!silent) show(`Prévu pour ${m === 'midi' ? 'ce midi' : 'ce soir'}. Je te rappelle le service.`) })
      .catch((e: Error) => show(e.message))
  }

  // ----- À noter
  const [dismissed, setDismissed] = useState<string[]>(() => load<string[]>('cave.rated.dismissed') ?? [])
  const toRate = movements.find((m) => m.kind === 'out' && m.reason === 'bue' && !m.rating && !m.favorite
    && Date.now() - new Date(m.at).getTime() < 7 * 86400000 && !dismissed.includes(m.id))
  const [rating, setRating] = useState<Movement | null>(null)
  const dismiss = (id: string) => { const d = [...dismissed, id].slice(-50); setDismissed(d); store('cave.rated.dismissed', d) }

  // ----- Prix : les vins sans prix (entrés avant l'estimation au scan) sont estimés en arrière-plan, au plus une fois toutes les 6 h
  const unpriced = stock.some((w) => w.price_eur == null)
  useEffect(() => {
    if (loading || offline || !unpriced || householdId === 'demo') return
    const last = load<number>('cave.prices.tried') ?? 0
    if (Date.now() - last < 6 * 3600000) return
    store('cave.prices.tried', Date.now())
    void estimatePrices().then((r) => { if (r.updated) void reload() }).catch(() => { /* on réessaiera plus tard */ })
  }, [loading, offline, unpriced, householdId, reload])
  const price = averagePrice(bottles, wines)

  // ----- Stats
  const byColor = new Map<WineColor, number>()
  for (const b of bottles) {
    const c = wineById.get(b.wine_id)?.color ?? 'autre'
    byColor.set(c, (byColor.get(c) ?? 0) + 1)
  }
  const priority = stock.filter((w) => ['passe', 'vite'].includes(garde(w))).sort((a, b) => urgency(a) - urgency(b)).slice(0, 3)
  const challenge = monthChallenge(movements, wines)
  const todayPlans = plans.filter((p) => p.day === today).map((p) => wineById.get(p.wine_id)).filter((w): w is Wine => !!w && bottles.some((b) => b.wine_id === w.id))

  return (
    <div className="page">
      <header className="row between">
        <div>
          <p className="muted small" style={{ margin: 0 }}>{greeting()}{me ? ` ${me.display_name}` : ''}</p>
          <h1 style={{ margin: 0 }}>Ma Cave</h1>
        </div>
        <Link to="/reglages" className="btn ghost icon" aria-label="Réglages"><Gear size={22} /></Link>
      </header>
      {offline && <p className="notice">Hors ligne : tu vois la cave telle qu'elle était à la dernière connexion.</p>}

      <section className="card hero">
        <div className="hero-count">
          <span className="display big">{bottles.length}</span>
          <span className="muted">bouteille{bottles.length > 1 ? 's' : ''}</span>
        </div>
        {price && (
          <p className="muted small" style={{ margin: 0 }}>
            Prix moyen ≈ <strong>{euros(price.avg)}</strong> la bouteille · valeur ≈ {euros(price.total)}
            {price.priced < bottles.length ? ` (sur ${price.priced} bouteille${price.priced > 1 ? 's' : ''})` : ''} · estimé
          </p>
        )}
        <BudgetGauge compact />
        {bottles.length > 0 && (
          <>
            <div className="color-bar" aria-hidden>
              {COLOR_ORDER.filter((c) => byColor.get(c)).map((c) => <span key={c} className={`c-${c}`} style={{ flex: byColor.get(c) }} />)}
            </div>
            <ul className="legend">
              {COLOR_ORDER.filter((c) => byColor.get(c)).map((c) => <li key={c}><i className={`dot c-${c}`} />{byColor.get(c)} {COLORS[c].plural.toLowerCase()}</li>)}
            </ul>
          </>
        )}
      </section>

      {!loading && racks.length === 0 && (
        <section className="card stack">
          <h2>Première étape : tes étagères</h2>
          <p className="muted" style={{ margin: 0 }}>Indique combien d'étagères tu as : chaque bouteille saura où elle est.</p>
          <Link to="/reglages" className="btn primary">Indiquer mes étagères</Link>
        </section>
      )}

      <div className="quick">
        <Link to="/scan?mode=ajout" className="quick-btn main"><Camera size={24} /><span>Ajouter</span></Link>
        <Link to="/scan?mode=sortie" className="quick-btn"><LogOut size={22} /><span>Sortir</span></Link>
        <Link to="/roulette" className="quick-btn"><Dices size={22} /><span>On ouvre quoi ?</span></Link>
        {!STANDALONE && <Link to="/semaine" className="quick-btn"><CalendarDays size={22} /><span>Semaine</span></Link>}
        <Link to="/scan?mode=magasin" className="quick-btn"><ShoppingBasket size={22} /><span>En magasin</span></Link>
      </div>

      {todayPlans.map((w) => <Link key={w.id} to={`/vin/${w.id}`} className="tip card plain-link">{serviceReminder(w)}</Link>)}

      {toRate && wineById.get(toRate.wine_id) && (
        <section className="card stack rate-card">
          <h2>Alors, ce {wineTitle(wineById.get(toRate.wine_id)!)} ?</h2>
          <p className="muted small" style={{ margin: 0 }}>Bu le {new Date(toRate.at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{toRate.dish ? ` avec ${toRate.dish}` : ''}.</p>
          <div className="row">
            <button className="btn primary grow" onClick={() => setRating(toRate)}>Noter</button>
            <button className="btn ghost" onClick={() => dismiss(toRate.id)}>Plus tard</button>
          </div>
        </section>
      )}

      <section className="card stack">
        <h2><Sparkles size={18} /> {meal?.meal === 'midi' ? 'Ce midi' : 'Ce soir'}</h2>
        {meals === null ? <p className="muted small" style={{ margin: 0 }}>Je regarde ton menu…</p> : meals.length > 0 ? (
          <div className="chips wrap">
            {meals.map((m) => (
              <button key={m.id} className={`chip${m.id === mealId ? ' on' : ''}`} onClick={() => setMealId(m.id)}>{m.meal === 'midi' ? '☀️' : '🌙'} {m.label}</button>
            ))}
          </div>
        ) : (
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (freeDish.trim()) void askPair(freeDish.trim(), null) }}>
            <input className="grow" placeholder={STANDALONE ? 'On mange quoi ce soir ?' : 'Rien au menu Recettes. On mange quoi ?'} value={freeDish} onChange={(e) => setFreeDish(e.target.value)} />
            <button className="btn soft" disabled={!freeDish.trim() || pairBusy}>Quel vin ?</button>
          </form>
        )}
        {stock.length === 0 && <p className="muted small" style={{ margin: 0 }}>Ajoute des bouteilles pour que je puisse te proposer des accords.</p>}
        {meal && !pair && !pairBusy && stock.length > 0 && (
          <button className="btn soft" onClick={() => void askPair(meal.label, meal)}>🍷 Quel vin de ma cave avec {meal.label} ?</button>
        )}
        {pairBusy && <Spinner text="Je regarde ce que tu as en cave…" />}
        {pairError && <p className="error" style={{ margin: 0 }}>{pairError}</p>}
        {pair && (
          <div className="stack">
            {!!pair.styles?.length && (
              <div className="pair-styles">
                <span className="muted small">Ce qu'il faut</span>
                <ul className="plain">
                  {pair.styles.map((s) => (
                    <li key={s.style}>
                      <ColorDot color={s.color} />
                      <span><strong>{s.style}</strong> <span className="muted small">· {s.examples}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {pair.picks.length === 0 && <p style={{ margin: 0 }}>Rien dans ta cave ne va vraiment avec ce plat.</p>}
            <ul className="wine-list">
              {pair.picks.map((p, i) => {
                const w = wineById.get(p.wine_id)
                if (!w || !bottles.some((b) => b.wine_id === w.id)) return null
                const b = bottles.find((x) => x.wine_id === w.id && !x.reserved_for) ?? bottles.find((x) => x.wine_id === w.id)!
                return (
                  <li key={p.wine_id} className={`pick${i === 0 ? ' first' : ''}`}>
                    <div className="row">
                      <WineThumb wine={w} />
                      <div className="grow">
                        <Link to={`/vin/${w.id}`} className="wine-name">{wineTitle(w)}</Link>
                        <div className="muted small">{placeOf(b, racks)}</div>
                      </div>
                    </div>
                    <p className="small" style={{ margin: '6px 0' }}>{p.why}</p>
                    <div className="row">
                      <button className="btn primary small-btn" onClick={() => { choose(w, true); setOpening({ wine: w, meal }) }}>Je l'ouvre</button>
                      <button className="btn ghost small-btn" onClick={() => choose(w)}>Pour ce soir</button>
                    </div>
                  </li>
                )
              })}
            </ul>
            {pair.tip && <p className="tip">{pair.tip}</p>}
            {pair.buy && (
              <div className="buy">
                <span className="grow"><strong>À acheter :</strong> {pair.buy.name} <span className="muted small">· {pair.buy.why}</span></span>
                <button className="btn ghost small-btn" onClick={() => void addWish(householdId, { name: pair.buy!.name, color: pair.buy!.color, source: 'conseil', why: `Pour ${meal?.label ?? freeDish}` }).then(() => show('Ajouté à tes envies.'))}>+ Envies</button>
              </div>
            )}
            <button className="btn ghost small-btn" onClick={() => void askPair(meal?.label ?? freeDish, meal)}>Autre proposition</button>
          </div>
        )}
      </section>

      {priority.length > 0 && (
        <section className="card stack">
          <h2>À boire en priorité</h2>
          <ul className="wine-list">
            {priority.map((w) => (
              <li key={w.id}>
                <Link to={`/vin/${w.id}`} className="wine-card flat">
                  <WineThumb wine={w} size={40} />
                  <span className="grow wine-name">{wineTitle(w)}</span>
                  <GardePill wine={w} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`card challenge${challenge.done ? ' done' : ''}`}>
        <span className="challenge-emoji" aria-hidden>{challenge.done ? '🏆' : challenge.emoji}</span>
        <div>
          <p className="muted small" style={{ margin: 0 }}>Défi du mois{challenge.done ? ' · réussi !' : ''}</p>
          <p style={{ margin: 0, fontWeight: 600 }}>{challenge.title}</p>
        </div>
      </section>

      {opening && <TakeOutSheet wine={opening.wine} meal={opening.meal} onClose={() => setOpening(null)} />}
      {rating && <Sheet title="Ma note" onClose={() => setRating(null)}><RateForm color={wines.find((w) => w.id === rating.wine_id)?.color} movement={rating} onDone={() => setRating(null)} /></Sheet>}
    </div>
  )
}
