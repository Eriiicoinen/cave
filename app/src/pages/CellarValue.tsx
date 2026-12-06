import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Chips, ColorDot } from '../components/bits'
import { BudgetGauge } from '../components/Budget'
import { priceFromWeb } from '../lib/ai'
import { euros, wineTitle } from '../lib/cellar'
import { flows, valueHistory, type ValuePoint } from '../lib/value'
import { BackLink } from './Explore'

type Range = '3m' | '1a' | 'tout'
const RANGES: { value: Range; label: string; days: number }[] = [
  { value: '3m', label: '3 mois', days: 92 },
  { value: '1a', label: '1 an', days: 366 },
  { value: 'tout', label: 'Tout', days: Infinity },
]
const DAY = 86400000
const fmtDay = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const fmtMonth = (t: number) => new Date(t).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })

/** Valeur au temps t : celle du premier point qui le suit (la valeur tient jusqu'au mouvement suivant). */
function at(points: ValuePoint[], t: number) {
  return points.find((p) => p.at >= t) ?? points[points.length - 1]
}

/** Courbe en escalier : la valeur ne change qu'à une entrée ou une sortie. Survol / toucher : valeur à cette date. */
function ValueChart({ points, from, to }: { points: ValuePoint[]; from: number; to: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(340)
  const [hover, setHover] = useState<number | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const H = 200, PAD = { l: 52, r: 12, t: 12, b: 26 }
  const shown = [at(points, from), ...points.filter((p) => p.at > from && p.at <= to)]
  const max = Math.max(1, ...shown.map((p) => p.value))
  const niceMax = (() => { const step = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / step) * step })()
  const x = (t: number) => PAD.l + ((t - from) / Math.max(1, to - from)) * (width - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - v / niceMax) * (H - PAD.t - PAD.b)

  // Escalier : la valeur d'un point vaut depuis le mouvement précédent jusqu'à lui
  let d = `M${x(from)},${y(shown[0].value)} H${x(Math.min(to, shown[0].at))}`
  for (let i = 1; i < shown.length; i++) d += ` V${y(shown[i].value)} H${x(Math.min(to, shown[i].at))}`
  d += ` H${x(to)}`
  const area = `${d} V${y(0)} H${x(from)} Z`
  const ticks = [0, niceMax / 2, niceMax]
  const months = Math.max(1, Math.round((to - from) / (30 * DAY)))
  const xTicks = [from, from + (to - from) / 2, to]

  const hp = hover != null ? at(points, hover) : null
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    const t = from + ((px - PAD.l) / (width - PAD.l - PAD.r)) * (to - from)
    setHover(Math.min(to, Math.max(from, t)))
  }

  return (
    <div ref={box} className="value-chart">
      <svg viewBox={`0 0 ${width} ${H}`} width="100%" height={H} role="img"
        aria-label={`Valeur de la cave, de ${euros(shown[0].value)} à ${euros(shown[shown.length - 1].value)}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={PAD.l - 8} y={y(v)} className="axis" textAnchor="end" dominantBaseline="middle">{euros(Math.round(v))}</text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} x={x(t)} y={H - 6} className="axis" textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
            {i === 2 ? 'auj.' : months > 2 ? fmtMonth(t) : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
          </text>
        ))}
        <path d={area} className="area" />
        <path d={d} className="line" />
        {hp && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={y(0)} className="cross" />
            <circle cx={x(hover)} cy={y(hp.value)} r={5} className="vc-dot" />
          </g>
        )}
      </svg>
      {hp && hover != null && (
        <div className="value-tip" style={{ left: Math.min(width - 150, Math.max(0, x(hover) - 75)) }}>
          <strong>{euros(hp.value)}</strong>
          <span className="muted small">{fmtDay(hover)} · {hp.bottles} bouteille{hp.bottles > 1 ? 's' : ''}</span>
        </div>
      )}
    </div>
  )
}

export default function CellarValue() {
  const { wines, bottles, movements } = useCave()
  const [range, setRange] = useState<Range>('1a')
  const [now] = useState(() => Date.now())
  const points = useMemo(() => valueHistory(wines, bottles, movements, now), [wines, bottles, movements, now])
  const first = points[0]?.at ?? now
  const days = RANGES.find((r) => r.value === range)!.days
  const from = Math.max(first, now - days * DAY)
  const current = points[points.length - 1]
  const start = at(points, from)
  const delta = current.value - start.value
  const yearStart = new Date(new Date(now).getFullYear(), 0, 1).getTime()
  const year = flows(wines, movements, yearStart)
  const missing = wines.filter((w) => w.price_eur == null && bottles.some((b) => b.wine_id === w.id)).length

  const count = new Map<string, number>()
  for (const b of bottles) count.set(b.wine_id, (count.get(b.wine_id) ?? 0) + 1)
  const top = wines.filter((w) => count.has(w.id) && w.price_eur != null)
    .map((w) => ({ w, n: count.get(w.id)!, total: Number(w.price_eur) * count.get(w.id)! }))
    .sort((a, b) => b.total - a.total).slice(0, 5)

  // Tableau : valeur à la fin de chaque mois de la période
  const monthly: { t: number; p: ValuePoint }[] = []
  for (let d = new Date(now); d.getTime() >= from && monthly.length < 24; d = new Date(d.getFullYear(), d.getMonth(), 0)) {
    monthly.push({ t: d.getTime(), p: at(points, d.getTime()) })
  }

  return (
    <div className="page">
      <BackLink />
      <h1>Valeur de la cave</h1>
      {bottles.length === 0 && movements.length === 0 ? <div className="empty">Ajoute des bouteilles pour suivre la valeur de ta cave.</div> : (
        <>
          <section className="card stack">
            <div className="hero-count">
              <span className="display big">{euros(current.value)}</span>
              <span className="muted">{current.bottles} bouteille{current.bottles > 1 ? 's' : ''}</span>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              {delta === 0 ? 'Stable' : `${delta > 0 ? '+' : '−'}${euros(Math.abs(delta))}`} depuis le {fmtDay(from)}
            </p>
            <Chips options={RANGES.map((r) => ({ value: r.value, label: r.label }))} value={range} onChange={setRange} />
            <ValueChart points={points} from={from} to={now} />
            <p className="muted small" style={{ margin: 0 }}>
              Reconstituée à partir des entrées et sorties, au prix actuel de chaque vin
              {missing ? ` (${missing} vin${missing > 1 ? 's' : ''} sans prix compté${missing > 1 ? 's' : ''} au prix moyen)` : ''}.
            </p>
            <details>
              <summary className="small">Voir en tableau</summary>
              <table className="value-table">
                <thead><tr><th>Fin de mois</th><th>Bouteilles</th><th>Valeur</th></tr></thead>
                <tbody>{monthly.map(({ t, p }) => <tr key={t}><td>{fmtMonth(t)}</td><td>{p.bottles}</td><td>{euros(p.value)}</td></tr>)}</tbody>
              </table>
            </details>
          </section>

          <section className="card stack">
            <h2>Depuis janvier</h2>
            <BudgetGauge />
            <div className="value-flows">
              <div><span className="display mid">{euros(year.bought)}</span><span className="muted small">entrées · {year.nIn} bouteille{year.nIn > 1 ? 's' : ''}</span></div>
              <div><span className="display mid">{euros(year.drunk)}</span><span className="muted small">sorties · {year.nOut} bouteille{year.nOut > 1 ? 's' : ''}</span></div>
            </div>
          </section>

          {top.length > 0 && (
            <section className="card stack">
              <h2>Ce qui pèse le plus</h2>
              <ul className="plain">
                {top.map(({ w, n, total }) => (
                  <li key={w.id}>
                    <Link to={`/vin/${w.id}`} className="link-row">
                      <ColorDot color={w.color} /> <span className="grow">{wineTitle(w)}</span>
                      <span className="muted small">{n} × {euros(Number(w.price_eur))}</span> <strong>{euros(Math.round(total))}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <WebPrices />
        </>
      )}
    </div>
  )
}

/** Remplace les prix estimés des vins en cave par le prix trouvé chez les cavistes en ligne, vin par vin. */
function WebPrices() {
  const { wines, bottles, reload } = useCave()
  const todo = wines.filter((w) => bottles.some((b) => b.wine_id === w.id) && (w.price_eur == null || w.estimated.includes('price_eur')))
  const [run, setRun] = useState<{ done: number; total: number; found: number; missed: string[]; error: string | null; busy: boolean } | null>(null)
  const stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])

  async function start() {
    const list = [...todo]
    const total = list.length
    stop.current = false
    let done = 0, found = 0, error: string | null = null
    const missed: string[] = []
    setRun({ done, total, found, missed, error, busy: true })
    // 3 recherches à la fois : chaque vin prend 20 à 40 s
    const worker = async () => {
      for (let w = list.shift(); w && !stop.current && !error; w = list.shift()) {
        try {
          const r = await priceFromWeb(w.id)
          if (r.price_eur != null) found++
          else missed.push(wineTitle(w))
        } catch (e) {
          const msg = (e as Error).message
          if (/quota|limite|429/i.test(msg)) error = msg
          else missed.push(wineTitle(w))
        }
        done++
        if (!stop.current) setRun({ done, total, found, missed: [...missed], error, busy: true })
      }
    }
    await Promise.all([worker(), worker(), worker()])
    setRun({ done, total, found, missed: [...missed], error, busy: false })
    await reload()
  }

  if (!todo.length && !run) return null
  return (
    <section className="card stack">
      <h2>Prix trouvés sur internet</h2>
      {!run ? (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            {todo.length} vin{todo.length > 1 ? 's' : ''} en cave {todo.length > 1 ? 'ont' : 'a'} un prix estimé. Je peux chercher leur prix actuel chez les cavistes en ligne et le remplacer
            (environ {Math.max(1, Math.round(todo.length * 30 / 3 / 60))} min, garde l'écran ouvert).
          </p>
          <button className="btn soft" onClick={() => void start()}>Chercher les prix des {todo.length} vin{todo.length > 1 ? 's' : ''}</button>
        </>
      ) : (
        <>
          <div className="row between">
            <span>{run.busy ? `Recherche… ${run.done}/${run.total}` : `Terminé : ${run.found} prix mis à jour sur ${run.done}`}</span>
            {run.busy && <button className="btn ghost small-btn" onClick={() => { stop.current = true }}>Arrêter</button>}
          </div>
          <progress max={run.total} value={run.done} style={{ width: '100%' }} />
          {run.error && <p className="error" style={{ margin: 0 }}>{run.error}</p>}
          {!run.busy && run.missed.length > 0 && (
            <details>
              <summary className="small">{run.missed.length} vin{run.missed.length > 1 ? 's' : ''} introuvable{run.missed.length > 1 ? 's' : ''} en ligne (prix estimé conservé)</summary>
              <ul className="small">{run.missed.map((m) => <li key={m}>{m}</li>)}</ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}
