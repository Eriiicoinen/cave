import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Stars, WineThumb } from '../components/bits'
import Sheet from '../components/Sheet'
import { RateForm, TastingSummary } from '../components/TakeOut'
import { REASONS, wineTitle, type Movement, type Wine } from '../lib/cellar'
import { BackLink } from './Explore'

type Entry =
  | { kind: 'cave'; at: string; m: Movement; w: Wine }
  | { kind: 'ailleurs'; at: string; id: string; name: string; rating: number | null; comment: string | null; where: string | null; label: string | null; color: Wine['color'] | null }

const fmt = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

async function shareHeart(e: Extract<Entry, { kind: 'cave' }>) {
  const text = `❤️ Coup de cœur : ${wineTitle(e.w)}${e.w.producer ? ` (${e.w.producer})` : ''}${e.m.rating ? ` · ${'★'.repeat(e.m.rating)}` : ''}${e.m.dish ? `\nAvec ${e.m.dish}` : ''}${e.m.comment ? `\n« ${e.m.comment} »` : ''}`
  try {
    if (navigator.share) await navigator.share({ text })
    else { await navigator.clipboard.writeText(text); alert('Copié : colle-le dans un message.') }
  } catch { /* partage annulé */ }
}

export default function Journal() {
  const { wines, movements, wishes, reload } = useCave()
  const [tab, setTab] = useState<'coeurs' | 'journal'>('coeurs')
  const [rating, setRating] = useState<Movement | null>(null)
  const byId = new Map(wines.map((w) => [w.id, w]))

  const entries: Entry[] = [
    ...movements.filter((m) => m.kind === 'out' && m.reason !== 'cassée').flatMap((m) => {
      const w = byId.get(m.wine_id)
      return w ? [{ kind: 'cave' as const, at: m.at, m, w }] : []
    }),
    ...wishes.filter((x) => x.source === 'ailleurs').map((x) => ({
      kind: 'ailleurs' as const, at: x.created_at, id: x.id, name: x.name, rating: x.rating, comment: x.comment, where: x.where_tasted, label: x.label_url, color: x.color,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const hearts = entries.filter((e): e is Extract<Entry, { kind: 'cave' }> => e.kind === 'cave' && (e.m.favorite || e.m.rating === 5))

  return (
    <div className="page">
      <BackLink />
      <h1>Coups de cœur & journal</h1>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === 'coeurs'} onClick={() => setTab('coeurs')}>❤️ Coups de cœur</button>
        <button role="tab" aria-selected={tab === 'journal'} onClick={() => setTab('journal')}>Journal</button>
      </div>

      {tab === 'coeurs' ? (
        hearts.length === 0 ? <div className="empty">Pas encore de coup de cœur. Après une bouteille, touche ❤️ ou mets 5 étoiles.</div> : (
          <div className="gallery">
            {hearts.map((e) => (
              <article key={e.m.id} className="heart-card">
                <Link to={`/vin/${e.w.id}`}><WineThumb wine={e.w} size={120} /></Link>
                <div className="stack" style={{ gap: 4 }}>
                  <strong>{wineTitle(e.w)}</strong>
                  {e.m.rating && <Stars value={e.m.rating} size={14} />}
                  <span className="muted small">{fmt(e.at)}{e.m.dish ? ` · ${e.m.dish}` : ''}</span>
                  {e.m.comment && <span className="small">« {e.m.comment} »</span>}
                  <TastingSummary m={e.m} />
                  <button className="btn ghost small-btn" onClick={() => void shareHeart(e)}><Share2 size={16} /> Partager</button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : entries.length === 0 ? <div className="empty">Le journal se remplit à chaque bouteille sortie, ou goûtée ailleurs (Scanner › Goûté ailleurs).</div> : (
        <ul className="timeline">
          {entries.map((e) => e.kind === 'cave' ? (
            <li key={e.m.id}>
              <span className="muted small">{fmt(e.at)}</span>
              <div className="row">
                <WineThumb wine={e.w} size={40} />
                <div className="grow">
                  <Link to={`/vin/${e.w.id}`} className="wine-name">{wineTitle(e.w)}</Link>
                  <div className="small">{e.m.reason !== 'bue' ? REASONS[e.m.reason!] : e.m.dish ? `Avec ${e.m.dish}` : 'Bue'}{e.m.favorite ? ' · ❤️' : ''}{e.m.rebuy ? ' · 🔁' : ''}</div>
                  {e.m.comment && <div className="small muted">« {e.m.comment} »</div>}
                  <TastingSummary m={e.m} />
                </div>
                {e.m.reason === 'bue' && (
                  <button className="link-row inline" onClick={() => setRating(e.m)}>{e.m.rating ? <Stars value={e.m.rating} size={14} /> : <span className="small">Noter</span>}</button>
                )}
              </div>
            </li>
          ) : (
            <li key={e.id}>
              <span className="muted small">{fmt(e.at)} · goûté ailleurs{e.where ? ` (${e.where})` : ''}</span>
              <div className="row">
                <WineThumb wine={{ label_url: e.label, color: e.color ?? 'autre' }} size={40} />
                <div className="grow">
                  <span className="wine-name">{e.name}</span>
                  {e.comment && <div className="small muted">« {e.comment} »</div>}
                </div>
                {e.rating && <Stars value={e.rating} size={14} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rating && <Sheet title="Ma note" onClose={() => setRating(null)}><RateForm color={byId.get(rating.wine_id)?.color} movement={rating} onDone={() => { setRating(null); void reload() }} /></Sheet>}
    </div>
  )
}
