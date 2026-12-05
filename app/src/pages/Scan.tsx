import { Keyboard, List } from 'lucide-react'
import Batch from '../components/Batch'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useCave } from '../App'
import { CameraButton, Chips, ColorDot, Spinner, Stars, WineThumb } from '../components/bits'
import ShelfPicker from '../components/ShelfPicker'
import TakeOutSheet from '../components/TakeOut'
import { useToast } from '../components/Toast'
import WineForm, { EMPTY_WINE } from '../components/WineForm'
import { scanLabel, shopPrice, type ShopPrice } from '../lib/ai'
import { addBottles, addWish, budgetOf, COLORS, euros, lastShelf, placeOf, uploadLabel, wineTitle, type Wine, type WineFields } from '../lib/cellar'
import { regionOf } from '../lib/fun'
import { gardeText } from '../lib/garde'
import { haptic } from '../lib/haptics'
import { candidates, findSame } from '../lib/match'

type Mode = 'ajout' | 'lot' | 'sortie' | 'magasin' | 'ailleurs'
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'ajout', label: 'Ajouter', hint: 'Photographie l\'étiquette : je reconnais le vin, tu choisis son étagère.' },
  { value: 'lot', label: 'Plusieurs / facture', hint: '' },
  { value: 'sortie', label: 'Sortir', hint: 'Photographie l\'étiquette de la bouteille que tu prends.' },
  { value: 'magasin', label: 'En magasin', hint: 'Au rayon ou chez le caviste : je te dis si tu l\'as déjà, si tu l\'as aimé, et s\'il manque à ta cave.' },
  { value: 'ailleurs', label: 'Goûté ailleurs', hint: 'Au restaurant ou chez des amis : garde-le dans ton journal et tes envies.' },
]

type Step =
  | { kind: 'idle' }
  | { kind: 'reading'; preview: string }
  | { kind: 'error'; message: string }
  | { kind: 'done'; draft: WineFields; image: Blob | null; preview: string | null }

export default function Scan() {
  const [params, setParams] = useSearchParams()
  const mode = (params.get('mode') as Mode | null) ?? 'ajout'
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const setMode = (m: Mode) => { setStep({ kind: 'idle' }); setParams({ mode: m }, { replace: true }) }

  async function onPhoto(file: File) {
    const preview = URL.createObjectURL(file)
    setStep({ kind: 'reading', preview })
    try {
      const { wine, image } = await scanLabel(file)
      haptic()
      setStep({ kind: 'done', draft: { ...EMPTY_WINE, ...wine }, image, preview })
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  const info = MODES.find((m) => m.value === mode)!
  return (
    <div className="page">
      <h1>Scanner</h1>
      <Chips options={MODES.map((m) => ({ value: m.value, label: m.label }))} value={mode} onChange={setMode} />

      {mode === 'lot' && <Batch />}

      {mode !== 'lot' && step.kind === 'idle' && (
        <section className="card stack scan-card">
          <p className="muted" style={{ margin: 0 }}>{info.hint}</p>
          <CameraButton onFile={(f) => void onPhoto(f)}>Prendre la photo</CameraButton>
          {mode === 'ajout' && (
            <button className="btn ghost" onClick={() => setStep({ kind: 'done', draft: EMPTY_WINE, image: null, preview: null })}>
              <Keyboard size={20} /> Saisir à la main
            </button>
          )}
          {mode === 'sortie' && <Link className="btn ghost" to="/cave"><List size={20} /> Choisir dans la liste</Link>}
        </section>
      )}

      {step.kind === 'reading' && (
        <section className="card stack scan-card">
          <img className="scan-preview reading" src={step.preview} alt="Étiquette photographiée" />
          <Spinner text="Je lis l'étiquette…" />
        </section>
      )}

      {step.kind === 'error' && (
        <section className="card stack scan-card">
          <p className="error" style={{ margin: 0 }}>{step.message}</p>
          <CameraButton onFile={(f) => void onPhoto(f)}>Reprendre la photo</CameraButton>
          {mode === 'ajout' && <button className="btn ghost" onClick={() => setStep({ kind: 'done', draft: EMPTY_WINE, image: null, preview: null })}>Saisir à la main</button>}
        </section>
      )}

      {step.kind === 'done' && mode === 'ajout' && <AddReview key={step.preview ?? 'manual'} draft={step.draft} image={step.image} preview={step.preview} onReset={() => setStep({ kind: 'idle' })} />}
      {step.kind === 'done' && mode === 'sortie' && <OutMatch draft={step.draft} onReset={() => setStep({ kind: 'idle' })} />}
      {step.kind === 'done' && mode === 'magasin' && <ShopVerdict draft={step.draft} image={step.image} onReset={() => setStep({ kind: 'idle' })} />}
      {step.kind === 'done' && mode === 'ailleurs' && <Elsewhere draft={step.draft} image={step.image} onReset={() => setStep({ kind: 'idle' })} />}
    </div>
  )
}

// ------------------------------------------------------------------ Ajouter

function AddReview({ draft, image, preview, onReset }: { draft: WineFields; image: Blob | null; preview: string | null; onReset: () => void }) {
  const { wines, bottles, racks, householdId, reload } = useCave()
  const navigate = useNavigate()
  const show = useToast()
  const [fields, setFields] = useState(draft)
  const same = useMemo(() => findSame(fields, wines), [fields, wines])
  const [useExisting, setUseExisting] = useState(true)
  const [qty, setQty] = useState(1)
  const [shelf, setShelf] = useState<string | null>(() => lastShelf(racks))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const existing = same && useExisting ? same : undefined
  const [backBusy, setBackBusy] = useState(false)
  const [backDone, setBackDone] = useState(false)

  /** Contre-étiquette : relit les deux photos et complète les champs encore vides ou estimés (les corrections faites à la main restent). */
  async function readBack(file: File) {
    if (!image) return
    setBackBusy(true)
    setError('')
    try {
      const { wine } = await scanLabel(image, file)
      setFields((cur) => {
        const next = { ...cur }
        const keys = Object.keys(EMPTY_WINE) as (keyof WineFields)[]
        for (const k of keys) {
          if (k === 'estimated') continue
          const v = cur[k]
          const empty = v == null || (Array.isArray(v) && v.length === 0)
          if (empty || cur.estimated.includes(k)) (next as Record<string, unknown>)[k] = wine[k] ?? v
        }
        next.estimated = cur.estimated.filter((k) => wine.estimated.includes(k))
        return next
      })
      setBackDone(true)
      haptic()
    } catch (e) { setError((e as Error).message) }
    setBackBusy(false)
  }

  const changeQty = (n: number) => setQty(Math.max(1, Math.min(24, n)))

  async function save() {
    if (!existing && !fields.appellation && !fields.producer && !fields.cuvee) { setError('Indique au moins l\'appellation ou le domaine.'); return }
    setBusy(true)
    setError('')
    try {
      const id = await addBottles({ householdId, wineId: existing?.id, fields, label: image, shelfId: shelf, quantity: qty })
      haptic(20)
      await reload()
      show(`${qty} bouteille${qty > 1 ? 's' : ''} ajoutée${qty > 1 ? 's' : ''} 🍷`, [{ label: 'Encore une', run: () => navigate('/scan?mode=ajout') }])
      navigate(`/vin/${id}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {preview && <img className="scan-preview" src={preview} alt="Étiquette" />}
      {same && (
        <section className="card stack notice-card">
          <p style={{ margin: 0 }}>
            <strong>Déjà en cave :</strong> {wineTitle(same)} ({bottles.filter((b) => b.wine_id === same.id).length} bouteille(s)).
          </p>
          <Chips options={[{ value: 'oui', label: 'Ajouter à cette fiche' }, { value: 'non', label: 'Créer une autre fiche' }]}
            value={useExisting ? 'oui' : 'non'} onChange={(v) => setUseExisting(v === 'oui')} />
        </section>
      )}
      {!existing && (
        <section className="card stack">
          <h2>Le vin</h2>
          {fields.estimated.length > 0 && <p className="muted small" style={{ margin: 0 }}>Les champs « estimé » viennent de Claude, pas de l'étiquette : corrige-les si besoin.</p>}
          {image && (backBusy ? <Spinner text="Je lis la contre-étiquette…" /> : (
            <CameraButton className="btn soft" onFile={(f) => void readBack(f)}>{backDone ? 'Reprendre la contre-étiquette' : 'Ajouter la contre-étiquette (cépages, degré…)'}</CameraButton>
          ))}
          <WineForm value={fields} onChange={setFields} />
        </section>
      )}
      <section className="card stack">
        <div className="row between">
          <h2>Combien ?</h2>
          <div className="stepper small">
            <button type="button" aria-label="Moins" onClick={() => changeQty(qty - 1)}>−</button>
            <span>{qty}</span>
            <button type="button" aria-label="Plus" onClick={() => changeQty(qty + 1)}>+</button>
          </div>
        </div>
        <div className="chips">{[1, 3, 6, 12].map((n) => <button key={n} type="button" className={`chip${qty === n ? ' on' : ''}`} onClick={() => changeQty(n)}>{n}</button>)}</div>
        <h2>Sur quelle étagère ?</h2>
        <ShelfPicker racks={racks} bottles={bottles} value={shelf} onChange={setShelf} />
      </section>
      <button className="btn primary big-btn" disabled={busy} onClick={() => void save()}>{busy ? '…' : `Ajouter ${qty} bouteille${qty > 1 ? 's' : ''}`}</button>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn ghost" onClick={onReset}>Recommencer</button>
    </div>
  )
}

// ------------------------------------------------------------------ Sortir

function OutMatch({ draft, onReset }: { draft: WineFields; onReset: () => void }) {
  const { wines, bottles, racks } = useCave()
  const inStock = wines.filter((w) => bottles.some((b) => b.wine_id === w.id))
  const found = candidates(draft, inStock).slice(0, 4)
  const [chosen, setChosen] = useState<Wine | null>(found.length === 1 ? found[0].wine : null)
  return (
    <div className="stack">
      <section className="card stack">
        <p className="muted small" style={{ margin: 0 }}>Étiquette lue : {wineTitle(draft)}</p>
        {found.length ? (
          <>
            <h2>{found.length > 1 ? 'Lequel est-ce ?' : 'Trouvé dans ta cave'}</h2>
            <ul className="wine-list">
              {found.map(({ wine }) => (
                <li key={wine.id}>
                  <button className="wine-card" onClick={() => setChosen(wine)}>
                    <WineThumb wine={wine} />
                    <span className="grow">
                      <span className="wine-name">{wineTitle(wine)}</span>
                      <span className="muted small block">{bottles.filter((b) => b.wine_id === wine.id).map((b) => placeOf(b, racks)).join(', ')}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p style={{ margin: 0 }}>Je ne trouve pas ce vin dans ta cave. <Link to="/cave">Le chercher dans la liste</Link></p>
        )}
      </section>
      <button className="btn ghost" onClick={onReset}>Reprendre une photo</button>
      {chosen && <TakeOutSheet wine={chosen} onClose={() => { setChosen(null); onReset() }} />}
    </div>
  )
}

// ------------------------------------------------------------------ En magasin

function ShopVerdict({ draft, image, onReset }: { draft: WineFields; image: Blob | null; onReset: () => void }) {
  const { wines, bottles, movements, wishes, householdId } = useCave()
  const show = useToast()
  const [saved, setSaved] = useState(false)
  const similar = candidates(draft, wines, 0.6)
  const owned = similar.reduce((n, c) => n + bottles.filter((b) => b.wine_id === c.wine.id).length, 0)
  const ids = new Set(similar.map((c) => c.wine.id))
  const ratings = movements.filter((m) => ids.has(m.wine_id) && m.rating)
  const best = ratings.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0]
  const tasted = wishes.find((w) => w.source === 'ailleurs' && w.rating && similar.length === 0 && w.name.toLowerCase().includes((draft.appellation ?? '###').toLowerCase()))

  // Équilibre : part de cette couleur en cave et dans ce que je bois
  const colorOf = new Map(wines.map((w) => [w.id, w.color]))
  const stockColor = bottles.filter((b) => colorOf.get(b.wine_id) === draft.color).length
  const drunk = movements.filter((m) => m.kind === 'out' && m.reason === 'bue' && Date.now() - new Date(m.at).getTime() < 182 * 86400000)
  const drunkColor = drunk.filter((m) => colorOf.get(m.wine_id) === draft.color).length
  const region = regionOf(draft)
  const regionInCellar = region && bottles.some((b) => { const w = wines.find((x) => x.id === b.wine_id); return w && regionOf(w) === region })

  const lines: { emoji: string; text: string }[] = []
  if (owned) lines.push({ emoji: '📦', text: `Tu en as déjà ${owned} bouteille${owned > 1 ? 's' : ''} (${similar.map((c) => c.wine.vintage ?? 'NM').join(', ')}).` })
  else lines.push({ emoji: '✨', text: 'Tu ne l\'as pas en cave.' })
  if (best) lines.push({ emoji: (best.rating ?? 0) >= 4 ? '😍' : (best.rating ?? 0) <= 2 ? '😕' : '🙂', text: `Tu l'as noté ${best.rating}/5${best.dish ? ` avec ${best.dish}` : ''}${best.comment ? ` : « ${best.comment} »` : ''}.` })
  if (tasted) lines.push({ emoji: '📝', text: `Goûté ailleurs, noté ${tasted.rating}/5.` })
  if (region && !regionInCellar) lines.push({ emoji: '🗺️', text: `Aucun ${region} en cave : bonne idée pour varier.` })
  if (drunk.length >= 4) {
    const share = drunkColor / drunk.length
    const months = drunkColor ? stockColor / (drunkColor / 6) : Infinity
    if (share >= 0.25 && months < 3) lines.push({ emoji: '👍', text: `Tu bois souvent du ${COLORS[draft.color].label.toLowerCase()} et il ne t'en reste que ${stockColor} : ça tombe bien.` })
    else if (stockColor >= 8 && share < 0.15) lines.push({ emoji: '🤔', text: `Déjà ${stockColor} ${COLORS[draft.color].plural.toLowerCase()} en cave, et tu en bois peu.` })
  }
  const g = draft.drink_from || draft.drink_until ? gardeText(draft) : null

  async function wish() {
    try {
      const label = image ? await uploadLabel(householdId, 'envies', image).catch(() => null) : null
      await addWish(householdId, { name: wineTitle(draft), color: draft.color, source: 'envie', why: 'Repéré en magasin', label_url: label })
      setSaved(true)
      show('Ajouté à tes envies.')
    } catch (e) { show((e as Error).message) }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <div className="row"><ColorDot color={draft.color} big /><h2>{wineTitle(draft)}</h2></div>
        {draft.producer && <p className="muted" style={{ margin: 0 }}>{draft.producer}{draft.profile ? ` · ${draft.profile}` : ''}</p>}
        <ul className="verdict">{lines.map((l) => <li key={l.text}><span>{l.emoji}</span> {l.text}</li>)}</ul>
        {g && <p className="muted small" style={{ margin: 0 }}>Garde : {g}</p>}
        {draft.pairings.length > 0 && <p className="muted small" style={{ margin: 0 }}>Avec : {draft.pairings.map((p) => p.name).join(', ')}</p>}
      </section>
      <ShopPriceCard draft={draft} />
      <button className="btn soft" disabled={saved} onClick={() => void wish()}>{saved ? 'Dans tes envies ✓' : 'Garder dans mes envies'}</button>
      <Link className="btn ghost" to="/scan?mode=ajout">Je l'ai acheté : l'ajouter à la cave</Link>
      <button className="btn ghost" onClick={onReset}>Scanner une autre bouteille</button>
    </div>
  )
}

/** Prix affiché en rayon : comparé aux prix en ligne, au profil de goût et au budget de l'année. */
function ShopPriceCard({ draft }: { draft: WineFields }) {
  const { householdId, prefs, wines, movements } = useCave()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<ShopPrice | null>(null)
  const [error, setError] = useState('')
  const price = text.trim() ? Number(text.replace(',', '.')) : null
  const budget = budgetOf(prefs, wines, movements)

  async function check() {
    setBusy(true)
    setError('')
    try {
      setRes(await shopPrice({
        householdId,
        name: `${[draft.producer, draft.appellation, draft.cuvee].filter(Boolean).join(' · ')}, ${draft.color}`,
        vintage: draft.vintage, volume_cl: draft.volume_cl, price: price && price > 0 ? price : null,
        description: [draft.region, draft.grapes.join(', '), draft.profile].filter(Boolean).join(' · '),
      }))
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  const VERDICT = { bon: { emoji: '👍', label: 'Bon prix' }, correct: { emoji: '👌', label: 'Prix correct' }, cher: { emoji: '💸', label: 'Plutôt cher' } } as const
  const FIT = { oui: '😍', 'peut-être': '🤔', non: '🙅' } as const
  return (
    <section className="card stack">
      <h2>Le prix</h2>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void check() }}>
        <input className="grow" inputMode="decimal" placeholder="Prix affiché (facultatif)" value={text} onChange={(e) => { setText(e.target.value); setRes(null) }} aria-label="Prix affiché en euros" />
        <span className="muted">€</span>
        <button className="btn soft" disabled={busy}>{busy ? '…' : res ? 'Revérifier' : 'Comparer'}</button>
      </form>
      {busy && <Spinner text="Je compare avec les cavistes en ligne…" />}
      {res && (
        <ul className="verdict">
          {res.verdict && price && res.market && (
            <li><span>{VERDICT[res.verdict].emoji}</span> <strong>{VERDICT[res.verdict].label}</strong> : {euros(price)} contre ≈ {euros(res.market)} en ligne ({res.ratio! >= 1 ? '+' : '−'}{Math.round(Math.abs(res.ratio! - 1) * 100)} %).</li>
          )}
          {!res.verdict && res.market && <li><span>🔎</span> En ligne : ≈ {euros(res.market)}{res.low && res.low < res.market ? `, dès ${euros(res.low)}` : ''}.</li>}
          {!res.market && <li><span>🔎</span> Je ne trouve pas ce vin en vente en ligne.</li>}
          {res.note && <li className="muted small"><span /> {res.note}{res.source && /^https?:\/\//.test(res.source) ? <> · <a href={res.source} target="_blank" rel="noreferrer">voir</a></> : null}</li>}
          {res.fit && <li><span>{FIT[res.fit.match]}</span> Pour toi : {res.fit.why}</li>}
        </ul>
      )}
      {!prefs?.taste && <p className="muted small" style={{ margin: 0 }}>Avec ton <Link to="/explorer/gout">profil de goût</Link>, je te dirai aussi s'il devrait te plaire.</p>}
      {budget && price && price > 0 && (
        <p className="small" style={{ margin: 0 }}>
          {budget.left - price >= 0
            ? <>💶 Après cet achat, il te restera <strong>{euros(Math.round(budget.left - price))}</strong> de budget cette année.</>
            : <>💶 <span className="error">Hors budget</span> : il ne te reste que {euros(Math.max(0, budget.left))} cette année.</>}
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

// ------------------------------------------------------------------ Goûté ailleurs

function Elsewhere({ draft, image, onReset }: { draft: WineFields; image: Blob | null; onReset: () => void }) {
  const { householdId } = useCave()
  const show = useToast()
  const navigate = useNavigate()
  const [rating, setRating] = useState<number | null>(null)
  const [where, setWhere] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      const label = image ? await uploadLabel(householdId, 'ailleurs', image).catch(() => null) : null
      await addWish(householdId, {
        name: wineTitle(draft), color: draft.color, source: 'ailleurs', rating, comment: comment.trim() || null,
        where_tasted: where.trim() || null, label_url: label, why: [draft.producer, draft.profile].filter(Boolean).join(' · ') || null,
      })
      show('Gardé dans ton journal et tes envies.')
      navigate('/explorer/journal')
    } catch (e) { show((e as Error).message); setBusy(false) }
  }
  return (
    <div className="stack">
      <section className="card stack">
        <div className="row"><ColorDot color={draft.color} big /><h2>{wineTitle(draft)}</h2></div>
        {draft.producer && <p className="muted" style={{ margin: 0 }}>{draft.producer}</p>}
        <Stars value={rating} onChange={setRating} />
        <input placeholder="Où ? (restaurant, chez Paul…)" value={where} onChange={(e) => setWhere(e.target.value)} />
        <textarea rows={2} placeholder="Tes impressions" value={comment} onChange={(e) => setComment(e.target.value)} />
        <button className="btn primary" disabled={busy} onClick={() => void save()}>Enregistrer</button>
      </section>
      <button className="btn ghost" onClick={onReset}>Annuler</button>
    </div>
  )
}
