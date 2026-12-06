import { Camera, Plus, Share2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { STANDALONE } from '../lib/supabase'
import { Stars } from '../components/bits'
import { useToast } from '../components/Toast'
import { sendToShopping } from '../lib/ai'
import { addWish, deleteWish, updateWish, wineTitle, type Wish, type WishSource } from '../lib/cellar'

const SOURCE: Record<WishSource, string> = {
  envie: 'Envie', ailleurs: 'Goûté ailleurs', racheter: 'À racheter', équilibre: 'Pour équilibrer', conseil: 'Conseil du sommelier',
}

export default function Shopping() {
  const { wines, bottles, movements, wishes, householdId, reload } = useCave()
  const show = useToast()
  const [text, setText] = useState('')
  const [showDone, setShowDone] = useState(false)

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
                </span>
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
    </div>
  )
}

