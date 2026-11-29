import { useCave } from '../App'
import { badges, REGIONS, regionOf } from '../lib/fun'
import { BackLink } from './Explore'

export default function TourDeFrance() {
  const { wines, bottles, movements } = useCave()
  const byId = new Map(wines.map((w) => [w.id, w]))
  const tasted = new Map<string, number>()
  for (const m of movements) {
    if (m.kind !== 'out' || m.reason !== 'bue') continue
    const w = byId.get(m.wine_id)
    const r = w && regionOf(w)
    if (r) tasted.set(r, (tasted.get(r) ?? 0) + 1)
  }
  const inCellar = new Map<string, number>()
  for (const b of bottles) {
    const w = byId.get(b.wine_id)
    const r = w && regionOf(w)
    if (r) inCellar.set(r, (inCellar.get(r) ?? 0) + 1)
  }
  const list = badges(movements, wines)

  return (
    <div className="page">
      <BackLink />
      <h1>Tour de France</h1>
      <p className="muted" style={{ margin: 0 }}>{tasted.size}/{REGIONS.length} régions goûtées · {inCellar.size} en cave</p>
      <section className="card">
        <div className="france">
          {REGIONS.map((r) => {
            const t = tasted.get(r.name) ?? 0
            const c = inCellar.get(r.name) ?? 0
            return (
              <div key={r.name} className={`region${t ? ' tasted' : ''}${c ? ' stocked' : ''}`} style={{ gridColumn: r.x, gridRow: r.y }}
                title={`${r.name} : ${t} bue(s), ${c} en cave`}>
                <span className="region-name">{r.name}</span>
                <span className="region-n">{t ? `🍷${t}` : ''}{c ? ` 📦${c}` : ''}</span>
              </div>
            )
          })}
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>Doré : goûtée · liseré : en cave. Les vins étrangers ne comptent pas ici, mais pour le badge Globe-trotter.</p>
      </section>

      <h2>Badges</h2>
      <div className="badges">
        {list.map((b) => (
          <div key={b.id} className={`badge${b.done ? ' done' : ''}`}>
            <span className="badge-emoji" aria-hidden>{b.emoji}</span>
            <strong>{b.title}</strong>
            <span className="muted small">{b.how}</span>
            {!b.done && b.progress && <span className="small">{b.progress}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
