import { Link } from 'react-router-dom'
import { useCave } from '../App'
import type { Movement, Wine } from '../lib/cellar'
import { norm } from '../lib/match'
import { familyOf, structureText } from '../lib/tasting'
import { Stars } from './bits'

type Row = { m: Movement; w: Wine; age: number | null }
const fmt = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

/** Courbe note / âge du vin au moment de la dégustation : quand ce vin était-il à son meilleur ? */
function AgeChart({ rows, metric }: { rows: Row[]; metric: 'score' | 'rating' }) {
  const pts = rows.filter((r) => r.age != null && (metric === 'score' ? r.m.score : r.m.rating) != null)
    .map((r) => ({ x: r.age!, y: Number(metric === 'score' ? r.m.score : r.m.rating), r }))
    .sort((a, b) => a.x - b.x)
  if (pts.length < 2) return null
  const W = 320, H = 140, P = { l: 34, r: 12, t: 12, b: 24 }
  const [lo, hi] = metric === 'score' ? [Math.min(80, ...pts.map((p) => p.y)) - 2, 100] : [0.5, 5.5]
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(minX + 1, ...pts.map((p) => p.x))
  const x = (v: number) => P.l + ((v - minX) / (maxX - minX)) * (W - P.l - P.r)
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b)
  const yTicks = metric === 'score' ? [Math.ceil(lo / 5) * 5, 90, 100].filter((v, i, a) => a.indexOf(v) === i && v >= lo) : [1, 3, 5]
  const best = pts.reduce((a, b) => (b.y > a.y ? b : a))
  return (
    <figure className="age-chart" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Note selon l'âge du vin : meilleure note à ${best.x} ans`}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={P.l - 6} y={y(v)} className="axis" textAnchor="end" dominantBaseline="middle">{metric === 'score' ? v : `${v}★`}</text>
          </g>
        ))}
        <text x={x(minX)} y={H - 4} className="axis" textAnchor="start">{minX} an{minX > 1 ? 's' : ''}</text>
        <text x={x(maxX)} y={H - 4} className="axis" textAnchor="end">{maxX} ans</text>
        <polyline points={pts.map((p) => `${x(p.x)},${y(p.y)}`).join(' ')} className="line" />
        {pts.map((p) => (
          <circle key={p.r.m.id} cx={x(p.x)} cy={y(p.y)} r={p === best ? 6 : 4.5} className={`pt c-${p.r.w.color}`}>
            <title>{`${p.r.w.vintage ?? 'NM'} bu le ${fmt(p.r.m.at)}, à ${p.x} ans : ${metric === 'score' ? `${p.y}/100` : `${p.y}/5`}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="muted small">Meilleure note à <strong>{best.x} an{best.x > 1 ? 's' : ''}</strong> ({best.r.w.vintage ?? 'NM'}, bu en {new Date(best.r.m.at).getFullYear()}).</figcaption>
    </figure>
  )
}

/** Toutes les dégustations notées de ce vin et de ses autres millésimes, côte à côte. */
export default function TastingCompare({ wine }: { wine: Wine }) {
  const { wines, movements } = useCave()
  const key = (w: Wine) => [norm(w.producer), norm(w.cuvee), norm(w.appellation), w.color].join('|')
  const family = wines.filter((w) => w.id === wine.id || (key(w) === key(wine) && (w.producer || w.cuvee)))
  const byId = new Map(family.map((w) => [w.id, w]))
  const rows: Row[] = movements
    .filter((m) => m.kind === 'out' && m.reason === 'bue' && byId.has(m.wine_id) && (m.rating || m.score || m.aromas?.length || m.structure))
    .map((m) => {
      const w = byId.get(m.wine_id)!
      return { m, w, age: w.vintage ? new Date(m.at).getFullYear() - w.vintage : null }
    })
    .sort((a, b) => a.m.at.localeCompare(b.m.at))
  if (rows.length < 2) return null
  const vintages = new Set(rows.map((r) => r.w.vintage))
  const metric = rows.filter((r) => r.m.score != null && r.age != null).length >= 2 ? 'score' : 'rating'

  return (
    <section className="card stack">
      <h2>Mes dégustations</h2>
      <p className="muted small" style={{ margin: 0 }}>
        {rows.length} dégustations{vintages.size > 1 ? `, ${vintages.size} millésimes` : ''}, de la plus ancienne à la plus récente.
      </p>
      <AgeChart rows={rows} metric={metric} />
      <div className="compare-scroll">
        <table className="compare">
          <thead>
            <tr>
              <th scope="row">Bu le</th>
              {rows.map((r) => <th key={r.m.id} scope="col">{fmt(r.m.at)}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Millésime</th>
              {rows.map((r) => <td key={r.m.id}>{r.w.id === wine.id ? <strong>{r.w.vintage ?? 'NM'}</strong> : <Link to={`/vin/${r.w.id}`}>{r.w.vintage ?? 'NM'}</Link>}{r.age != null ? <span className="muted"> · {r.age} an{r.age > 1 ? 's' : ''}</span> : null}</td>)}
            </tr>
            <tr>
              <th scope="row">Note</th>
              {rows.map((r) => <td key={r.m.id}>{r.m.score != null ? <strong className="score">{r.m.score}/100</strong> : null}{r.m.rating ? <Stars value={r.m.rating} size={12} /> : null}{r.m.favorite ? ' ❤️' : ''}</td>)}
            </tr>
            <tr>
              <th scope="row">Arômes</th>
              {rows.map((r) => <td key={r.m.id}>{r.m.aromas?.length ? r.m.aromas.map((a) => `${familyOf(a)?.emoji ?? ''} ${a}`).join(', ') : <span className="muted">—</span>}</td>)}
            </tr>
            <tr>
              <th scope="row">Bouche</th>
              {rows.map((r) => <td key={r.m.id}>{structureText(r.m.structure) || <span className="muted">—</span>}</td>)}
            </tr>
            <tr>
              <th scope="row">Avec</th>
              {rows.map((r) => <td key={r.m.id}>{r.m.dish ?? <span className="muted">—</span>}{r.m.comment ? <div className="muted">« {r.m.comment} »</div> : null}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
