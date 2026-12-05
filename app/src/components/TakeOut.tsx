import { Check, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useCave } from '../App'
import { placeOf, rateMovement, REASONS, takeOut, undoTakeOut, uploadLabel, wineTitle, type Bottle, type Movement, type Reason, type Structure, type Wine, type WineColor } from '../lib/cellar'
import { AROMA_FAMILIES, familyOf, STRUCTURE, structureText } from '../lib/tasting'
import { haptic } from '../lib/haptics'
import { mealsOn, type Meal } from '../lib/menu'
import { CameraButton, Chips, HeartToggle, Stars } from './bits'
import Sheet from './Sheet'
import { useToast } from './Toast'

type Rated = Pick<Movement, 'id' | 'rating' | 'favorite' | 'rebuy' | 'comment'> & Partial<Pick<Movement, 'score' | 'aromas' | 'structure' | 'photo_url'>>

/** Note après dégustation : étoiles, coup de cœur, à racheter, commentaire (dictée vocale du clavier) ; et, si on veut, la fiche détaillée. */
export function RateForm({ movement, onDone, compact, color }: { movement: Rated; onDone: () => void; compact?: boolean; color?: WineColor }) {
  const { householdId } = useCave()
  const [rating, setRating] = useState(movement.rating)
  const [favorite, setFavorite] = useState(movement.favorite)
  const [rebuy, setRebuy] = useState(movement.rebuy)
  const [comment, setComment] = useState(movement.comment ?? '')
  const [score, setScore] = useState<number | null>(movement.score ?? null)
  const [aromas, setAromas] = useState<string[]>(movement.aromas ?? [])
  const [structure, setStructure] = useState<Structure>(movement.structure ?? {})
  const [photo, setPhoto] = useState<{ url: string; file?: File } | null>(movement.photo_url ? { url: movement.photo_url } : null)
  const [detail, setDetail] = useState(!!(movement.score || movement.aromas?.length || movement.structure || movement.photo_url))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hasDetail = score != null || aromas.length > 0 || Object.keys(structure).length > 0 || !!photo
  async function save() {
    setBusy(true)
    try {
      let photo_url = photo?.url ?? null
      if (photo?.file) photo_url = await uploadLabel(householdId, 'degustations', photo.file)
      await rateMovement(movement.id, {
        rating, favorite, rebuy, comment: comment.trim() || null,
        score, aromas, structure: Object.keys(structure).length ? structure : null, photo_url,
      })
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
      {!compact && (detail
        ? <TastingDetail color={color} score={score} setScore={setScore} aromas={aromas} setAromas={setAromas}
            structure={structure} setStructure={setStructure} photo={photo} setPhoto={setPhoto} />
        : <button type="button" className="btn ghost" onClick={() => setDetail(true)}>👃 Fiche de dégustation détaillée</button>)}
      <button className="btn primary" disabled={busy || (!rating && !favorite && !rebuy && !comment.trim() && !hasDetail)} onClick={() => void save()}>{busy ? '…' : 'Enregistrer'}</button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

/** Arômes (par famille), structure en bouche, note sur 100 et photo du moment. */
function TastingDetail({ color, score, setScore, aromas, setAromas, structure, setStructure, photo, setPhoto }: {
  color?: WineColor
  score: number | null; setScore: (n: number | null) => void
  aromas: string[]; setAromas: (a: string[]) => void
  structure: Structure; setStructure: (s: Structure) => void
  photo: { url: string; file?: File } | null; setPhoto: (p: { url: string; file?: File } | null) => void
}) {
  const [family, setFamily] = useState<string | null>(null)
  const fam = AROMA_FAMILIES.find((f) => f.name === family)
  const toggle = (a: string) => setAromas(aromas.includes(a) ? aromas.filter((x) => x !== a) : [...aromas, a])
  const criteria = STRUCTURE.filter((c) => !color || !c.for || c.for.includes(color))
  return (
    <div className="stack tasting">
      <span className="field-title">Le nez et la bouche : arômes</span>
      {aromas.length > 0 && (
        <div className="chips wrap">
          {aromas.map((a) => <button key={a} type="button" className="chip on" onClick={() => toggle(a)}>{familyOf(a)?.emoji} {a} ✕</button>)}
        </div>
      )}
      <div className="chips wrap">
        {AROMA_FAMILIES.map((f) => (
          <button key={f.name} type="button" className={`chip${family === f.name ? ' on' : ''}`} aria-expanded={family === f.name}
            onClick={() => setFamily(family === f.name ? null : f.name)}>
            {f.emoji} {f.name}{f.aromas.some((a) => aromas.includes(a)) ? ' •' : ''}
          </button>
        ))}
      </div>
      {fam && (
        <div className="chips wrap aroma-pick">
          {fam.aromas.map((a) => <button key={a} type="button" className={`chip${aromas.includes(a) ? ' on' : ''}`} aria-pressed={aromas.includes(a)} onClick={() => toggle(a)}>{a}</button>)}
        </div>
      )}

      <span className="field-title">En bouche</span>
      <div className="structure">
        {criteria.map((c) => (
          <div key={c.key} className="structure-row">
            <span>{c.label}</span>
            <div className="scale" role="radiogroup" aria-label={c.label}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={structure[c.key] === n} aria-label={`${c.label} ${n} sur 5`}
                  className={(structure[c.key] ?? 0) >= n ? 'on' : ''}
                  onClick={() => { const s = { ...structure }; if (s[c.key] === n) delete s[c.key]; else s[c.key] = n; setStructure(s) }} />
              ))}
            </div>
            <span className="muted small">{structure[c.key] ? (structure[c.key]! <= 2 ? c.low : structure[c.key]! >= 4 ? c.high : 'moyen') : ''}</span>
          </div>
        ))}
      </div>

      <span className="field-title">Note sur 100 {score != null ? <strong>· {score}</strong> : <span className="muted small">(glisse pour noter)</span>}</span>
      <div className="row">
        <input type="range" min={70} max={100} step={1} value={score ?? 88} className={`grow score-range${score == null ? " unset" : ""}`} aria-label="Note sur 100"
          onChange={(e) => setScore(Number(e.target.value))} />
        {score != null && <button type="button" className="btn ghost small-btn" onClick={() => setScore(null)}>Effacer</button>}
      </div>

      <span className="field-title">Photo du moment</span>
      {photo ? (
        <div className="row">
          <img src={photo.url} alt="" className="thumb" style={{ width: 72, height: 72 }} />
          <button type="button" className="btn ghost small-btn" onClick={() => setPhoto(null)}>Retirer</button>
        </div>
      ) : (
        <CameraButton className="btn soft" onFile={(f) => setPhoto({ url: URL.createObjectURL(f), file: f })}>Ajouter une photo</CameraButton>
      )}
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
              <RateForm color={wine.color} movement={{ id: done.movementId, rating: null, favorite: false, rebuy: done.last, comment: null }} onDone={() => { show('Note enregistrée. Santé !'); onClose() }} />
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

/** Résumé d'une fiche de dégustation détaillée (journal, fiche du vin). */
export function TastingSummary({ m }: { m: Pick<Movement, 'score' | 'aromas' | 'structure' | 'photo_url'> }) {
  const s = structureText(m.structure)
  if (!m.score && !m.aromas?.length && !s && !m.photo_url) return null
  return (
    <div className="tasting-summary small">
      {m.photo_url && <a href={m.photo_url} target="_blank" rel="noreferrer"><img src={m.photo_url} alt="Photo de la dégustation" className="thumb" /></a>}
      <div className="grow">
        {m.score != null && <strong className="score">{m.score}/100</strong>}
        {m.aromas?.length > 0 && <span> {m.aromas.map((a) => `${familyOf(a)?.emoji ?? ''} ${a}`).join(' · ')}</span>}
        {s && <div className="muted">{s}</div>}
      </div>
    </div>
  )
}
