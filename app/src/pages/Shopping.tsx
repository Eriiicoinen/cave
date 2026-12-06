import { Bell, BellRing, Camera, Plus, Share2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { STANDALONE } from '../lib/supabase'
import { Spinner, Stars } from '../components/bits'
import Sheet from '../components/Sheet'
import { useToast } from '../components/Toast'
import { sendToShopping, wishPrice } from '../lib/ai'
import { addWish, deleteWish, euros, MAX_PRICE_ALERTS, updateWish, wineTitle, type Wish, type WishSource } from '../lib/cellar'

const SOURCE: Record<WishSource, string> = {
  envie: 'Envie', ailleurs: 'Goûté ailleurs', racheter: 'À racheter', équilibre: 'Pour équilibrer', conseil: 'Conseil du sommelier',
}

export default function Shopping() {
  const { wines, bottles, movements, wishes, householdId, reload } = useCave()
  const show = useToast()
  const [text, setText] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [alertFor, setAlertFor] = useState<Wish | null>(null)
  const alerts = wishes.filter((w) => !w.done && w.target_price != null).length

  // Vins finis que j'ai aimés ou marqués « à racheter », qui ne sont plus en cave
  const inStock = new Set(bottles.map((b) => b.wine_id))
  const rebuyIds = new Set(movements.filter((m) => m.rebuy || (m.rating ?? 0) >= 4 || m.favorite).map((m) => m.wine_id))
  const wished = new Set(wishes.map((w) => w.wine_id).filter(Boolean))
  const rebuy = wines.filter((w) => rebuyIds.has(w.id) && !inStock.has(w.id) && !wished.has(w.id))

  const open = wishes.filter((w) => !w.done)
  const done = wishes.filter((w) => w.done)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    try { await addWish(householdId, { name: text.trim(), source: 'envie' }); setText(''); await reload() } catch (err) { show((err as Error).message) }
  }
  async function toggle(w: Wish) { await updateWish(w.id, { done: !w.done }); await reload() }
  async function remove(w: Wish) { await deleteWish(w.id); await reload() }

  const [sending, setSending] = useState(false)
  async function toRecettes() {
    setSending(true)
    try {
      const names = [...open.map((w) => w.name), ...rebuy.map((w) => `${wineTitle(w)}${w.producer ? ` (${w.producer})` : ''}`)]
      const { added } = await sendToShopping(names)
      show(`${added} vin${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à la liste de courses de Recettes.`)
    } catch (e) { show((e as Error).message) }
    setSending(false)
  }

  async function share() {
    const lines = [
      ...open.map((w) => `• ${w.name}${w.why ? ` (${w.why})` : ''}`),
      ...rebuy.map((w) => `• ${wineTitle(w)}${w.producer ? ` (${w.producer})` : ''} — à racheter`),
    ]
    const t = `🍷 Vins à acheter\n${lines.join('\n')}`
    try {
      if (navigator.share) await navigator.share({ text: t })
      else { await navigator.clipboard.writeText(t); show('Liste copiée.') }
    } catch { /* annulé */ }
  }

  return (
    <div className="page">
      <div className="row between">
        <h1 style={{ margin: 0 }}>Achats</h1>
        {(open.length > 0 || rebuy.length > 0) && <button className="btn ghost icon" aria-label="Partager la liste" onClick={() => void share()}><Share2 size={20} /></button>}
      </div>

      <Link to="/scan?mode=magasin" className="btn primary big-btn"><Camera size={22} /> Mode « en magasin »</Link>
      <Link to="/explorer/equilibre" className="btn soft">⚖️ Que manque-t-il pour équilibrer ma cave ?</Link>
      <Link to="/foire" className="btn soft">🏷️ Préparer la foire aux vins</Link>

      <form className="row" onSubmit={(e) => void add(e)}>
        <input className="grow" placeholder="Ajouter une envie : Chablis, crémant…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn soft icon" aria-label="Ajouter" disabled={!text.trim()}><Plus size={20} /></button>
      </form>

      {rebuy.length > 0 && (
        <section className="card stack">
          <h2>🔁 À racheter</h2>
          <ul className="plain wish-list">
            {rebuy.map((w) => {
              const best = movements.filter((m) => m.wine_id === w.id && m.rating).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0]
              return (
                <li key={w.id} className="wish">
                  <i className={`dot c-${w.color}`} />
                  <span className="grow"><Link to={`/vin/${w.id}`}>{wineTitle(w)}</Link>{w.producer && <span className="muted small"> · {w.producer}</span>}</span>
                  {best && <Stars value={best.rating} size={12} />}
                  <button className="btn ghost small-btn" onClick={() => void addWish(householdId, { name: wineTitle(w), color: w.color, source: 'racheter', wine_id: w.id, why: w.producer }).then(reload)}>+ Liste</button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="card stack">
        <h2>Ma liste</h2>
        {open.length === 0 ? <p className="muted" style={{ margin: 0 }}>Rien pour l'instant. Ajoute des envies, ou laisse le sommelier analyser ta cave.</p> : (
          <ul className="plain wish-list">
            {open.map((w) => (
              <li key={w.id} className="wish">
                <input type="checkbox" checked={false} onChange={() => void toggle(w)} aria-label={`Acheté : ${w.name}`} />
                <span className="grow">
                  {w.color && <i className={`dot c-${w.color}`} />} {w.name}
                  <span className="muted small block">{SOURCE[w.source]}{w.why ? ` · ${w.why}` : ''}{w.rating ? ` · ${'★'.repeat(w.rating)}` : ''}</span>
                  {w.target_price != null && (
                    <span className={`small block ${w.last_price != null && w.last_price <= w.target_price ? 'price-ok' : 'muted'}`}>
                      🔔 sous {euros(Number(w.target_price))}{w.last_price != null ? ` · vu à ${euros(Number(w.last_price))}` : ''}
                    </span>
                  )}
                </span>
                <button className="btn ghost icon" aria-label={w.target_price != null ? 'Alerte prix' : 'Créer une alerte prix'} onClick={() => setAlertFor(w)}>
                  {w.target_price != null ? <BellRing size={16} /> : <Bell size={16} />}
                </button>
                <button className="btn ghost icon" aria-label="Supprimer" onClick={() => void remove(w)}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
        {!STANDALONE && (open.length > 0 || rebuy.length > 0) && (
          <button className="btn" disabled={sending} onClick={() => void toRecettes()}>🛒 Envoyer dans les courses de Recettes</button>
        )}
        {done.length > 0 && <button className="btn ghost small-btn" onClick={() => setShowDone(!showDone)}>{showDone ? 'Masquer' : `Voir les ${done.length} achetés`}</button>}
        {showDone && (
          <ul className="plain wish-list">
            {done.map((w) => (
              <li key={w.id} className="wish done">
                <input type="checkbox" checked onChange={() => void toggle(w)} aria-label={`Pas acheté : ${w.name}`} />
                <span className="grow">{w.name}</span>
                <button className="btn ghost icon" aria-label="Supprimer" onClick={() => void remove(w)}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {alertFor && (
        <Sheet title="Alerte prix" onClose={() => setAlertFor(null)}>
          <AlertForm wish={alertFor} full={alerts >= MAX_PRICE_ALERTS && alertFor.target_price == null} onDone={async () => { setAlertFor(null); await reload() }} />
        </Sheet>
      )}
    </div>
  )
}

/** Prix cible d'une envie : chaque lundi je cherche le prix en ligne, et je préviens s'il passe dessous. */
function AlertForm({ wish, full, onDone }: { wish: Wish; full: boolean; onDone: () => Promise<void> }) {
  const [text, setText] = useState(wish.target_price != null ? String(Number(wish.target_price)) : '')
  const [last, setLast] = useState({ price: wish.last_price ?? null, note: wish.last_price_note ?? null, url: wish.last_price_url ?? null, at: wish.last_price_at ?? null })
  const [busy, setBusy] = useState<'save' | 'check' | null>(null)
  const [error, setError] = useState('')
  const target = text.trim() ? Number(text.replace(',', '.')) : null

  async function save(value: number | null) {
    if (value != null && !(value > 0)) { setError('Prix invalide.'); return }
    setBusy('save')
    try { await updateWish(wish.id, { target_price: value }); await onDone() } catch (e) { setError((e as Error).message); setBusy(null) }
  }
  async function check() {
    setBusy('check')
    setError('')
    try {
      const r = await wishPrice(wish.id)
      setLast({ price: r.last_price, note: r.note, url: r.url, at: new Date().toISOString() })
      if (target == null && r.last_price != null) setText(String(Math.floor(r.last_price * 0.9)))
    } catch (e) { setError((e as Error).message) }
    setBusy(null)
  }

  return (
    <div className="stack">
      <p style={{ margin: 0 }}><strong>{wish.name}</strong></p>
      <p className="muted small" style={{ margin: 0 }}>
        Chaque lundi matin, je cherche ce vin chez les cavistes en ligne et je t'envoie une notification s'il passe sous ton prix. {MAX_PRICE_ALERTS} alertes au plus.
      </p>
      {full ? <p className="error" style={{ margin: 0 }}>Tu as déjà {MAX_PRICE_ALERTS} alertes : retire-en une d'abord.</p> : (
        <>
          <label className="row">
            <span>Prévenez-moi sous</span>
            <input className="grow" inputMode="decimal" placeholder="ex. 15" value={text} onChange={(e) => setText(e.target.value)} />
            <span>€</span>
          </label>
          <button className="btn primary" disabled={!!busy || target == null} onClick={() => void save(target)}>{busy === 'save' ? '…' : "Enregistrer l'alerte"}</button>
        </>
      )}
      <div className="card soft-card stack">
        {last.price != null ? (
          <>
            <span>Meilleur prix vu : <strong>{euros(Number(last.price))}</strong>{last.at ? <span className="muted small"> · le {new Date(last.at).toLocaleDateString('fr-FR')}</span> : null}</span>
            {last.note && <span className="muted small">{last.note}</span>}
            {last.url && /^https?:\/\//.test(last.url) && <a className="small" href={last.url} target="_blank" rel="noreferrer">Voir l'offre</a>}
          </>
        ) : <span className="muted small">{last.note ?? 'Pas encore de prix vérifié.'}</span>}
        <button className="btn ghost" disabled={!!busy} onClick={() => void check()}>{busy === 'check' ? <Spinner text="Je cherche les prix…" /> : '🔎 Vérifier le prix maintenant'}</button>
      </div>
      {wish.target_price != null && <button className="btn ghost danger" disabled={!!busy} onClick={() => void save(null)}>Retirer l'alerte</button>}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
