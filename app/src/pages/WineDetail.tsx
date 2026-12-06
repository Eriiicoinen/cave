import { ChefHat, ChevronLeft, Lock, MoveRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useCave } from '../App'
import { ColorDot, GardePill, Spinner, Stars, WineThumb } from '../components/bits'
import Sheet from '../components/Sheet'
import ShelfPicker from '../components/ShelfPicker'
import TakeOutSheet, { RateForm, TastingSummary } from '../components/TakeOut'
import TastingCompare from '../components/TastingCompare'
import { useToast } from '../components/Toast'
import WineForm from '../components/WineForm'
import { cached, cookWith, priceFromWeb, remember, type CookResult } from '../lib/ai'
import { addBottles, COLORS, deleteWine, euros, lastShelf, moveBottle, placeOf, REASONS, setReserved, updateWine, uploadLabel, wineTitle, type Bottle, type Movement, type WineFields } from '../lib/cellar'
import { gardeText, thisYear } from '../lib/garde'
import { recipesById, RECETTES_APP, type RecipeLite } from '../lib/menu'

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

/** Frise de garde d'un vin : prêt → apogée → limite, avec l'année en cours. */
export function GardeBar({ w }: { w: { vintage: number | null; drink_from: number | null; peak_from: number | null; peak_until: number | null; drink_until: number | null } }) {
  const start = Math.min(w.vintage ?? 9999, w.drink_from ?? 9999, thisYear())
  const end = Math.max(w.drink_until ?? 0, w.peak_until ?? 0, thisYear() + 1)
  if (!w.drink_from && !w.drink_until) return null
  const span = end - start || 1
  const pct = (y: number) => `${((y - start) / span) * 100}%`
  return (
    <div className="gbar" aria-hidden>
      {w.drink_from && w.drink_until && <span className="gbar-ok" style={{ left: pct(w.drink_from), width: `calc(${pct(w.drink_until)} - ${pct(w.drink_from)})` }} />}
      {w.peak_from && w.peak_until && <span className="gbar-peak" style={{ left: pct(w.peak_from), width: `calc(${pct(w.peak_until)} - ${pct(w.peak_from)})` }} />}
      <span className="gbar-now" style={{ left: pct(thisYear() + 0.5) }} />
      <span className="gbar-l">{start}</span><span className="gbar-r">{end}</span>
    </div>
  )
}

export default function WineDetail() {
  const { id } = useParams()
  const { wines, bottles, racks, movements, householdId, reload } = useCave()
  const navigate = useNavigate()
  const show = useToast()
  const wine = wines.find((w) => w.id === id)
  const mine = bottles.filter((b) => b.wine_id === id)
  const history = movements.filter((m) => m.wine_id === id)
  const [editing, setEditing] = useState(false)
  const [out, setOut] = useState<Bottle | 'any' | null>(null)
  const [moving, setMoving] = useState<Bottle | null>(null)
  const [adding, setAdding] = useState(false)
  const [rating, setRating] = useState<Movement | null>(null)
  const [cook, setCook] = useState<CookResult | null>(() => (id ? cached<CookResult>(`cook.${id}`)?.value ?? null : null))
  const [cookRecipes, setCookRecipes] = useState<Map<string, RecipeLite>>(new Map())
  const [cookBusy, setCookBusy] = useState(false)
  const [error, setError] = useState('')
  const [web, setWeb] = useState<{ note: string | null; source: string | null } | null>(null)
  const [webBusy, setWebBusy] = useState(false)
  async function searchPrice() {
    setWebBusy(true)
    setWeb(null)
    try {
      const r = await priceFromWeb(id!)
      setWeb({ note: r.note, source: r.source })
      if (r.price_eur != null) { await reload(); show(`Prix mis à jour : ${euros(r.price_eur)}`) }
    } catch (e) { show((e as Error).message) }
    setWebBusy(false)
  }
  const cookIds = cook?.recipes.map((x) => x.recipe_id).join(',') ?? ''
  useEffect(() => {
    if (cookIds) void recipesById(cookIds.split(',')).then(setCookRecipes)
  }, [cookIds])

  if (!wine) return <div className="page"><Link to="/cave" className="btn ghost back"><ChevronLeft size={22} /> Cave</Link><p className="muted">Vin introuvable.</p></div>

  // Autres millésimes de la même cuvée
  const siblings = wines.filter((w) => w.id !== wine.id && (w.appellation ?? '') === (wine.appellation ?? '') && (w.producer ?? '') === (wine.producer ?? '') && (w.cuvee ?? '') === (wine.cuvee ?? ''))

  async function askCook() {
    setCookBusy(true)
    setError('')
    try {
      const r = await cookWith(wine!.id)
      setCook(r)
      remember(`cook.${wine!.id}`, r)
    } catch (e) { setError((e as Error).message) }
    setCookBusy(false)
  }

  async function reserve(b: Bottle) {
    const v = window.prompt('Réserver cette bouteille pour quelle occasion ? (vide = enlever la réservation)', b.reserved_for ?? '')
    if (v === null) return
    try { await setReserved(b.id, v); await reload(); show(v.trim() ? 'Bouteille réservée 🔒' : 'Réservation enlevée.') } catch (e) { show((e as Error).message) }
  }

  async function changeLabel(file: File) {
    try {
      const url = await uploadLabel(householdId, wine!.id, file)
      await updateWine(wine!.id, { label_url: url } as Partial<WineFields>)
      await reload()
    } catch (e) { show((e as Error).message) }
  }

  async function remove() {
    if (!window.confirm(mine.length ? `Supprimer ce vin et ses ${mine.length} bouteille(s) de la cave ? (Pour une bouteille bue, utilise plutôt « Sortir ».)` : 'Supprimer cette fiche et son historique ?')) return
    try { await deleteWine(wine!.id); await reload(); navigate('/cave', { replace: true }) } catch (e) { show((e as Error).message) }
  }

  return (
    <div className="page">
      <div className="row between">
        <button className="btn ghost back" onClick={() => navigate(-1)}><ChevronLeft size={22} /> Retour</button>
        <button className="btn ghost icon" aria-label="Modifier" onClick={() => setEditing(true)}><Pencil size={20} /></button>
      </div>

      <header className="wine-hero">
        <label className="label-photo" title="Changer la photo">
          <WineThumb wine={wine} size={112} />
          <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void changeLabel(f) }} />
        </label>
        <div className="grow">
          <p className="muted small" style={{ margin: 0 }}><ColorDot color={wine.color} /> {COLORS[wine.color].label}{wine.region ? ` · ${wine.region}` : ''}{wine.country !== 'France' ? ` · ${wine.country}` : ''}</p>
          <h1 style={{ margin: '4px 0' }}>{wineTitle(wine)}</h1>
          {wine.producer && <p style={{ margin: 0 }}>{wine.producer}</p>}
          {wine.price_eur != null && (
            <p className="muted small" style={{ margin: '4px 0 0' }}>≈ {euros(Number(wine.price_eur))} la bouteille{wine.estimated.includes('price_eur') ? <em className="est"> estimé</em> : null}</p>
          )}
        </div>
      </header>

      <section className="card stack">
        <div className="row between"><h2>Garde</h2><GardePill wine={wine} /></div>
        <p style={{ margin: 0 }}>{gardeText(wine)}{wine.estimated.includes('drink_until') ? <em className="est"> estimé</em> : null}</p>
        <GardeBar w={wine} />
      </section>

      <section className="card stack">
        <div className="row between">
          <h2>Prix</h2>
          <span>{wine.price_eur != null ? euros(Number(wine.price_eur)) : '—'}{wine.estimated.includes('price_eur') ? <em className="est"> estimé</em> : null}</span>
        </div>
        {webBusy ? <Spinner text="Je cherche chez les cavistes en ligne…" /> : (
          <button className="btn soft" onClick={() => void searchPrice()}>Chercher le prix sur internet</button>
        )}
        {web && (
          <p className="muted small" style={{ margin: 0 }}>
            {web.note}{web.source && <> · <a href={web.source} target="_blank" rel="noreferrer">source</a></>}
          </p>
        )}
      </section>

      <section className="card stack">
        <div className="row between">
          <h2>En cave : {mine.length}</h2>
          <button className="btn soft small-btn" onClick={() => setAdding(true)}><Plus size={18} /> Ajouter</button>
        </div>
        {mine.length === 0 && <p className="muted" style={{ margin: 0 }}>Plus de bouteille de ce vin.</p>}
        <ul className="plain bottle-rows">
          {mine.map((b) => (
            <li key={b.id} className="bottle-row">
              <span className="grow">{placeOf(b, racks)}{b.reserved_for && <span className="small muted"> · 🔒 {b.reserved_for}</span>}</span>
              <button className="btn ghost icon" aria-label="Changer d'étagère" onClick={() => setMoving(b)}><MoveRight size={18} /></button>
              <button className="btn ghost icon" aria-label="Réserver" onClick={() => void reserve(b)}><Lock size={18} /></button>
              <button className="btn soft small-btn" onClick={() => setOut(b)}>Sortir</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack">
        <h2>Le vin</h2>
        <dl className="facts">
          {wine.grapes.length > 0 && <><dt>Cépages</dt><dd>{wine.grapes.join(', ')}</dd></>}
          {wine.profile && <><dt>Style</dt><dd>{wine.profile}</dd></>}
          {wine.serving_temp && <><dt>Service</dt><dd>{wine.serving_temp}</dd></>}
          {wine.decant_minutes ? <><dt>Aération</dt><dd>{wine.decant_minutes} min</dd></> : null}
          {wine.abv && <><dt>Degré</dt><dd>{wine.abv} %</dd></>}
          <dt>Contenance</dt><dd>{wine.volume_cl === 37 ? '37,5' : wine.volume_cl} cl</dd>
        </dl>
        {wine.notes && <p style={{ margin: 0 }}>{wine.notes}</p>}
        {siblings.length > 0 && <p className="small" style={{ margin: 0 }}>Autres millésimes : {siblings.map((s) => <Link key={s.id} to={`/vin/${s.id}`}>{s.vintage ?? 'NM'} </Link>)}</p>}
      </section>

      <section className="card stack">
        <h2>Avec quoi ?</h2>
        {wine.pairings.length > 0 && <ul className="plain">{wine.pairings.map((p) => <li key={p.name}><strong>{p.name}</strong> {p.why && <span className="muted small">· {p.why}</span>}</li>)}</ul>}
        {cook ? (
          <div className="stack">
            {cook.recipes.length > 0 && <span className="field-title">Dans ton carnet</span>}
            <ul className="plain">
              {cook.recipes.map((r) => {
                const rec = cookRecipes.get(r.recipe_id)
                return rec && <li key={r.recipe_id}><a href={`${RECETTES_APP}/recettes/${r.recipe_id}`}>{rec.name}</a> <span className="muted small">· {r.why}</span></li>
              })}
            </ul>
            {cook.ideas.length > 0 && <><span className="field-title">Autres idées</span><ul className="plain">{cook.ideas.map((i) => <li key={i.name}><strong>{i.name}</strong> <span className="muted small">· {i.why}</span></li>)}</ul></>}
            <button className="btn ghost small-btn" disabled={cookBusy} onClick={() => void askCook()}>Autres idées</button>
          </div>
        ) : cookBusy ? <Spinner text="Je fouille ton carnet de recettes…" /> : (
          <button className="btn soft" onClick={() => void askCook()}><ChefHat size={20} /> Que cuisiner avec ce vin ?</button>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      <TastingCompare wine={wine} />

      {history.length > 0 && (
        <section className="card stack">
          <h2>Historique</h2>
          <ul className="plain history">
            {history.map((m) => (
              <li key={m.id}>
                <span className="muted small">{fmtDate(m.at)}</span>{' '}
                {m.kind === 'in' ? `➕ ${m.quantity} entrée${m.quantity > 1 ? 's' : ''}` : `${m.reason === 'bue' ? '🍷' : '➖'} ${REASONS[m.reason!]}`}
                {m.dish && <> avec <em>{m.dish}</em></>}
                {m.kind === 'out' && m.reason === 'bue' && (
                  <button className="link-row inline" onClick={() => setRating(m)}>
                    {m.rating ? <Stars value={m.rating} size={14} /> : <span className="small">Noter</span>}{m.favorite && ' ❤️'}
                  </button>
                )}
                {m.comment && <div className="small muted">« {m.comment} »</div>}
                <TastingSummary m={m} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <button className="btn ghost danger" onClick={() => void remove()}><Trash2 size={18} /> Supprimer ce vin</button>

      {editing && <EditSheet wineId={wine.id} initial={wine} onClose={() => setEditing(false)} />}
      {out && <TakeOutSheet wine={wine} bottle={out === 'any' ? undefined : out} onClose={() => setOut(null)} />}
      {moving && <MoveSheet bottle={moving} onClose={() => setMoving(null)} />}
      {adding && <AddMoreSheet wineId={wine.id} onClose={() => setAdding(false)} />}
      {rating && <Sheet title="Ma note" onClose={() => setRating(null)}><RateForm color={wine.color} movement={rating} onDone={() => { setRating(null); void reload() }} /></Sheet>}
    </div>
  )
}

function EditSheet({ wineId, initial, onClose }: { wineId: string; initial: WineFields; onClose: () => void }) {
  const { reload } = useCave()
  const [fields, setFields] = useState<WineFields>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    try {
      const { producer, cuvee, appellation, region, country, color, vintage, grapes, abv, volume_cl, drink_from, peak_from, peak_until, drink_until, serving_temp, decant_minutes, profile, notes, estimated } = fields
      await updateWine(wineId, { producer, cuvee, appellation, region, country, color, vintage, grapes, abv, volume_cl, drink_from, peak_from, peak_until, drink_until, serving_temp, decant_minutes, profile, notes, estimated })
      await reload()
      onClose()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Sheet title="Modifier le vin" onClose={onClose}>
      <div className="stack">
        <WineForm value={fields} onChange={setFields} />
        <button className="btn primary" disabled={busy} onClick={() => void save()}>Enregistrer</button>
        {error && <p className="error">{error}</p>}
      </div>
    </Sheet>
  )
}

function MoveSheet({ bottle, onClose }: { bottle: Bottle; onClose: () => void }) {
  const { racks, bottles, reload } = useCave()
  const [shelf, setShelf] = useState<string | null>(bottle.rack_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function go() {
    if (shelf === bottle.rack_id) { onClose(); return }
    setBusy(true)
    try { await moveBottle(bottle.id, shelf); await reload(); onClose() } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Sheet title="Changer d'étagère" onClose={onClose}>
      <div className="stack">
        <p className="muted" style={{ margin: 0 }}>Actuellement : {placeOf(bottle, racks)}</p>
        <ShelfPicker racks={racks} bottles={bottles} value={shelf} onChange={setShelf} />
        <button className="btn primary" disabled={busy} onClick={() => void go()}>Valider</button>
        {error && <p className="error">{error}</p>}
      </div>
    </Sheet>
  )
}

function AddMoreSheet({ wineId, onClose }: { wineId: string; onClose: () => void }) {
  const { racks, bottles, householdId, reload } = useCave()
  const show = useToast()
  const near = bottles.find((b) => b.wine_id === wineId && b.rack_id)?.rack_id ?? lastShelf(racks)
  const [qty, setQty] = useState(1)
  const [shelf, setShelf] = useState<string | null>(near)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const change = (n: number) => setQty(Math.max(1, Math.min(24, n)))
  async function save() {
    setBusy(true)
    try {
      await addBottles({ householdId, wineId, shelfId: shelf, quantity: qty })
      await reload()
      show(`${qty} bouteille${qty > 1 ? 's' : ''} ajoutée${qty > 1 ? 's' : ''} 🍷`)
      onClose()
    } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  return (
    <Sheet title="Ajouter des bouteilles" onClose={onClose}>
      <div className="stack">
        <div className="row between">
          <span className="field-title">Combien ?</span>
          <div className="stepper small">
            <button type="button" onClick={() => change(qty - 1)} aria-label="Moins">−</button><span>{qty}</span><button type="button" onClick={() => change(qty + 1)} aria-label="Plus">+</button>
          </div>
        </div>
        <span className="field-title">Sur quelle étagère ?</span>
        <ShelfPicker racks={racks} bottles={bottles} value={shelf} onChange={setShelf} />
        <button className="btn primary" disabled={busy} onClick={() => void save()}>Ajouter</button>
        {error && <p className="error">{error}</p>}
      </div>
    </Sheet>
  )
}
