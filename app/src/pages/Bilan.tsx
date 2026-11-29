import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Stars, WineThumb } from '../components/bits'
import { COLORS, wineTitle, type WineColor } from '../lib/cellar'
import { drunkList, regionOf } from '../lib/fun'
import { BackLink } from './Explore'

/** Bilan de l'année, façon « Wrapped ». */
export default function Bilan() {
  const { wines, movements } = useCave()
  const years = [...new Set(movements.map((m) => new Date(m.at).getFullYear()))].sort((a, b) => b - a)
  const [year, setYear] = useState(() => new Date().getFullYear())
  const byId = new Map(wines.map((w) => [w.id, w]))
  const drunk = drunkList(movements, byId).filter((d) => d.date.getFullYear() === year)
  const entered = movements.filter((m) => m.kind === 'in' && new Date(m.at).getFullYear() === year).reduce((n, m) => n + m.quantity, 0)

  const count = <K,>(xs: K[]) => { const m = new Map<K, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]) }
  const colors = count(drunk.map((d) => d.w.color))
  const regions = count(drunk.map((d) => regionOf(d.w) ?? d.w.region).filter(Boolean) as string[])
  const months = count(drunk.map((d) => d.date.toLocaleDateString('fr-FR', { month: 'long' })))
  const best = [...drunk].filter((d) => d.m.rating).sort((a, b) => (b.m.rating ?? 0) - (a.m.rating ?? 0) || +b.m.favorite - +a.m.favorite)[0]
  const pairing = drunk.filter((d) => d.m.dish && (d.m.rating ?? 0) >= 4).sort((a, b) => (b.m.rating ?? 0) - (a.m.rating ?? 0))[0]
  const oldest = [...drunk].filter((d) => d.w.vintage).sort((a, b) => (a.w.vintage ?? 0) - (b.w.vintage ?? 0))[0]
  const liters = drunk.reduce((n, d) => n + d.w.volume_cl, 0) / 100

  return (
    <div className="page">
      <BackLink />
      <div className="row between">
        <h1 style={{ margin: 0 }}>Bilan {year}</h1>
        {years.length > 1 && <select className="chip" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select>}
      </div>
      {drunk.length === 0 ? <div className="empty">Pas encore de bouteille bue en {year}. {entered ? `Mais ${entered} bouteille(s) sont entrées en cave !` : ''}</div> : (
        <div className="wrapped">
          <section className="wcard w1"><span className="wbig">{drunk.length}</span><span>bouteille{drunk.length > 1 ? 's' : ''} ouverte{drunk.length > 1 ? 's' : ''}, soit {liters.toLocaleString('fr-FR')} litres de bonheur</span></section>
          {entered > 0 && <section className="wcard w2"><span className="wbig">{entered}</span><span>bouteille{entered > 1 ? 's' : ''} entrée{entered > 1 ? 's' : ''} en cave</span></section>}
          {colors[0] && <section className="wcard w3"><span>Ta couleur</span><span className="wbig">{COLORS[colors[0][0] as WineColor].label}</span><span className="small">{colors.map(([c, n]) => `${COLORS[c as WineColor].plural} ${n}`).join(' · ')}</span></section>}
          {regions[0] && <section className="wcard w4"><span>Ta région</span><span className="wbig">{regions[0][0]}</span><span className="small">{regions.length} région{regions.length > 1 ? 's' : ''} visitée{regions.length > 1 ? 's' : ''}</span></section>}
          {months[0] && <section className="wcard w2"><span>Le mois le plus festif</span><span className="wbig">{months[0][0]}</span><span className="small">{months[0][1]} bouteille(s)</span></section>}
          {best && (
            <section className="wcard w5">
              <span>Ta meilleure bouteille</span>
              <Link to={`/vin/${best.w.id}`} className="row"><WineThumb wine={best.w} size={56} /><strong>{wineTitle(best.w)}</strong></Link>
              <Stars value={best.m.rating} size={18} />
            </section>
          )}
          {pairing && <section className="wcard w3"><span>Ton plus bel accord</span><strong>{wineTitle(pairing.w)}</strong><span>avec {pairing.m.dish}</span></section>}
          {oldest && <section className="wcard w4"><span>Ton plus vieux millésime</span><span className="wbig">{oldest.w.vintage}</span><span className="small">{wineTitle(oldest.w)}, ouvert à {oldest.date.getFullYear() - (oldest.w.vintage ?? 0)} ans</span></section>}
        </div>
      )}
    </div>
  )
}
