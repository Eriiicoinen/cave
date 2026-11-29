import { Check, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useCave } from '../App'
import { placeOf, rateMovement, REASONS, takeOut, undoTakeOut, wineTitle, type Bottle, type Movement, type Reason, type Wine } from '../lib/cellar'
import { haptic } from '../lib/haptics'
import { mealsOn, type Meal } from '../lib/menu'
import { Chips, HeartToggle, Stars } from './bits'
import Sheet from './Sheet'
import { useToast } from './Toast'

/** Note après dégustation : étoiles, coup de cœur, à racheter, commentaire (dictée vocale du clavier). */
export function RateForm({ movement, onDone, compact }: { movement: Pick<Movement, 'id' | 'rating' | 'favorite' | 'rebuy' | 'comment'>; onDone: () => void; compact?: boolean }) {
  const [rating, setRating] = useState(movement.rating)
  const [favorite, setFavorite] = useState(movement.favorite)
  const [rebuy, setRebuy] = useState(movement.rebuy)
  const [comment, setComment] = useState(movement.comment ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    try {
      await rateMovement(movement.id, { rating, favorite, rebuy, comment: comment.trim() || null })
      haptic()
      onDone()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <div className="stack">
      <Stars value={rating} onChange={setRating} />
      <div className="chips wrap">
        <HeartToggle on={favorite} onChange={setFavorite} />
        <button type="button" className={`chip${rebuy ? ' on' : ''}`} aria-pressed={rebuy} onClick={() => setRebuy(!rebuy)}>🔁 À racheter</button>
      </div>
      {!compact && <textarea rows={2} placeholder="Tes impressions (le micro du clavier marche très bien)" value={comment} onChange={(e) => setComment(e.target.value)} />}
      <button className="btn primary" disabled={busy || (!rating && !favorite && !rebuy && !comment.trim())} onClick={() => void save()}>Enregistrer</button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function serviceTip(w: Wine) {
  if (['blanc', 'bulles', 'rosé', 'doux'].includes(w.color)) return `❄️ Au frais${w.serving_temp ? ` : ${w.serving_temp}` : ''}.`
  const parts = []
  if (w.serving_temp) parts.push(`🌡️ ${w.serving_temp}`)
  if (w.decant_minutes) parts.push(`🍷 à ouvrir ${w.decant_minutes} min avant`)
  return parts.join(' · ')
}

/** Sortir une bouteille : laquelle, pourquoi, avec quel plat ; puis annuler ou noter. */
export default function TakeOutSheet({ wine, bottle: initial, meal: initialMeal, onClose }: {
  wine: Wine
  bottle?: Bottle
  meal?: Meal | null
  onClose: () => void
}) {
  const { bottles, racks, householdId, reload, hideBottle } = useCave()
  const show = useToast()
  const mine = bottles.filter((b) => b.wine_id === wine.id).sort((a, b) => Number(!!a.reserved_for) - Number(!!b.reserved_for))
  const [bottleId, setBottleId] = useState(initial?.id ?? mine[0]?.id)
  const [reason, setReason] = useState<Reason>('bue')
  const [meals, setMeals] = useState<Meal[]>([])
  const [mealId, setMealId] = useState<string | null>(initialMeal?.id ?? null)
  const [dish, setDish] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ movementId: string | null; bottle: Bottle; queued: boolean; last: boolean } | null>(null)

  useEffect(() => {
    mealsOn(householdId).then((m) => {
      setMeals(m)
      // Le soir après 14 h, le dîner est proposé d'office
      if (!initialMeal && m.length) {
        const pick = m.find((x) => x.meal === (new Date().getHours() >= 14 ? 'soir' : 'midi')) ?? null
        setMealId(pick?.id ?? null)
      }
    }).catch(() => { /* hors ligne : pas de menu */ })
  }, [householdId, initialMeal])

  const allMeals = initialMeal && !meals.some((m) => m.id === initialMeal.id) ? [initialMeal, ...meals] : meals
  const bottle = mine.find((b) => b.id === bottleId)

  async function confirm() {
    if (!bottle) return
    if (bottle.reserved_for && !window.confirm(`Cette bouteille est réservée (« ${bottle.reserved_for} »). La sortir quand même ?`)) return
    setBusy(true)
    setError('')
    const m = allMeals.find((x) => x.id === mealId)
    try {
      const res = await takeOut(bottle, reason, {
        week_item_id: m?.id ?? null, recipe_id: m?.recipe_id ?? null, dish: m?.label ?? (dish.trim() || null),
      })
      haptic(20)
      if (res.queued) hideBottle(bottle.id)
      else void reload()
      setDone({ ...res, bottle, last: mine.length === 1 })
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  async function undo() {
    if (!done?.movementId) return
    try {
      await undoTakeOut(done.movementId, done.bottle)
      await reload()
      show('Bouteille remise à sa place.')
      onClose()
    } catch (e) { setError((e as Error).message) }
  }

  if (done) {
    const tip = reason === 'bue' ? serviceTip(wine) : ''
    return (
      <Sheet title="C'est sorti !" onClose={onClose}>
        <div className="stack">
          <p className="done-line"><Check size={22} /> {wineTitle(wine)} · {placeOf(done.bottle, racks)} libérée</p>
          {done.queued && <p className="notice">Hors ligne : la sortie sera enregistrée au retour du réseau.</p>}
          {tip && <p className="tip">{tip}</p>}
          {done.last && <p className="muted" style={{ margin: 0 }}>C'était la dernière de ce vin. Coche « À racheter » si tu veux la retrouver dans tes achats.</p>}
          {done.movementId && reason === 'bue' && (
            <section className="card stack">
              <h2>Alors, il était comment ?</h2>
              <p className="muted small" style={{ margin: 0 }}>Tu peux aussi noter plus tard : l'accueil te le rappellera.</p>
              <RateForm movement={{ id: done.movementId, rating: null, favorite: false, rebuy: done.last, comment: null }} onDone={() => { show('Note enregistrée. Santé !'); onClose() }} />
            </section>
          )}
          {done.movementId && <button className="btn ghost" onClick={() => void undo()}><RotateCcw size={18} /> Annuler la sortie</button>}
          <button className="btn" onClick={onClose}>Fermer</button>
          {error && <p className="error">{error}</p>}
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet title="Sortir une bouteille" onClose={onClose}>
      <div className="stack">
        <p style={{ margin: 0, fontWeight: 600 }}>{wineTitle(wine)}</p>
        {mine.length > 1 && (
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-title">Laquelle ?</span>
            <Chips options={mine.map((b) => ({ value: b.id, label: `${placeOf(b, racks)}${b.reserved_for ? ' 🔒' : ''}` }))} value={bottleId ?? null} onChange={setBottleId} />
          </div>
        )}
        {mine.length === 1 && bottle && <p className="muted" style={{ margin: 0 }}>{placeOf(bottle, racks)}{bottle.reserved_for ? ` · réservée : ${bottle.reserved_for}` : ''}</p>}
        <div className="stack" style={{ gap: 6 }}>
          <span className="field-title">Pourquoi ?</span>
          <Chips options={(Object.keys(REASONS) as Reason[]).map((r) => ({ value: r, label: REASONS[r] }))} value={reason} onChange={setReason} />
        </div>
        {reason === 'bue' && (
          <div className="stack" style={{ gap: 6 }}>
            <span className="field-title">Avec quel plat ?</span>
            {allMeals.length > 0 && (
              <Chips options={[...allMeals.map((m) => ({ value: m.id, label: `${m.meal === 'midi' ? '☀️' : '🌙'} ${m.label}` })), { value: '', label: 'Autre' }]}
                value={mealId ?? ''} onChange={(v) => setMealId(v || null)} />
            )}
            {!mealId && <input placeholder="Ex. Raclette, apéro entre amis…" value={dish} onChange={(e) => setDish(e.target.value)} />}
          </div>
        )}
        <button className="btn primary big-btn" disabled={busy || !bottle} onClick={() => void confirm()}>{busy ? '…' : 'Sortir la bouteille'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Sheet>
  )
}
