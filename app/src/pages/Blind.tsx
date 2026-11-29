import { useMemo, useState } from 'react'
import { useCave } from '../App'
import { WineThumb } from '../components/bits'
import { wineTitle, type Wine } from '../lib/cellar'
import { REGIONS, regionOf } from '../lib/fun'
import { haptic } from '../lib/haptics'
import { norm } from '../lib/match'
import { BackLink } from './Explore'

const GRAPES = ['Pinot noir', 'Gamay', 'Syrah', 'Grenache', 'Merlot', 'Cabernet sauvignon', 'Cabernet franc', 'Malbec', 'Mourvèdre', 'Carignan',
  'Chardonnay', 'Sauvignon blanc', 'Chenin', 'Riesling', 'Gewurztraminer', 'Viognier', 'Melon de Bourgogne', 'Savagnin', 'Marsanne', 'Sémillon']

const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)

type Q = { label: string; options: string[]; answer: string }

function questions(w: Wine): Q[] {
  const qs: Q[] = []
  const region = regionOf(w) ?? w.region
  if (region) {
    const pool = REGIONS.map((r) => r.name).filter((r) => r !== region)
    qs.push({ label: 'De quelle région vient ce vin ?', answer: region, options: shuffle([region, ...shuffle(pool).slice(0, 3)]) })
  }
  const grape = w.grapes[0]
  if (grape) {
    const pool = GRAPES.filter((g) => norm(g) !== norm(grape))
    qs.push({ label: 'Quel est son cépage principal ?', answer: grape, options: shuffle([grape, ...shuffle(pool).slice(0, 3)]) })
  }
  if (w.vintage) {
    const v = w.vintage
    const opts = shuffle([v, v - 2, v + 2, v - 4].filter((y) => y <= new Date().getFullYear())).map(String)
    qs.push({ label: 'Quel millésime ?', answer: String(v), options: opts.includes(String(v)) ? opts : [String(v), ...opts.slice(0, 3)] })
  }
  return qs
}

type Score = { at: string; wine: string; score: number; total: number }
function loadScores(): Score[] {
  try { return JSON.parse(localStorage.getItem('cave.blind') ?? '[]') as Score[] } catch { return [] }
}

export default function Blind() {
  const { wines, bottles, movements } = useCave()
  // Bouteilles en cave + bouteilles ouvertes ces 2 derniers jours
  const recent = new Set(movements.filter((m) => m.kind === 'out' && Date.now() - new Date(m.at).getTime() < 2 * 86400000).map((m) => m.wine_id))
  const choices = wines.filter((w) => (recent.has(w.id) || bottles.some((b) => b.wine_id === w.id)) && questions(w).length >= 2)
  const [wine, setWine] = useState<Wine | null>(null)
  const [phase, setPhase] = useState<'pick' | 'hand' | 'quiz' | 'end'>('pick')
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<string[]>([])
  const [scores, setScores] = useState(loadScores)
  const qs = useMemo(() => (wine ? questions(wine) : []), [wine])
  const score = answers.filter((a, k) => a === qs[k]?.answer).length

  function answer(a: string) {
    const next = [...answers, a]
    setAnswers(next)
    haptic(a === qs[i].answer ? 15 : 40)
    if (i + 1 < qs.length) setI(i + 1)
    else {
      const s = { at: new Date().toISOString(), wine: wineTitle(wine!), score: next.filter((x, k) => x === qs[k].answer).length, total: qs.length }
      const all = [s, ...scores].slice(0, 30)
      setScores(all)
      try { localStorage.setItem('cave.blind', JSON.stringify(all)) } catch { /* ignoré */ }
      setPhase('end')
    }
  }
  const restart = () => { setWine(null); setI(0); setAnswers([]); setPhase('pick') }
  const total = scores.reduce((n, s) => n + s.score, 0)
  const max = scores.reduce((n, s) => n + s.total, 0)

  return (
    <div className="page">
      <BackLink />
      <h1>À l'aveugle</h1>
      {phase === 'pick' && (
        <>
          <p className="muted" style={{ margin: 0 }}>Celui qui sert choisit la bouteille (cachée dans une chaussette !), puis passe le téléphone aux dégustateurs.</p>
          {choices.length === 0 ? <div className="empty">Il faut des vins avec région et cépage renseignés.</div> : (
            <ul className="wine-list">
              {choices.map((w) => (
                <li key={w.id}><button className="wine-card" onClick={() => { setWine(w); setPhase('hand') }}><WineThumb wine={w} size={40} /><span className="grow wine-name">{wineTitle(w)}</span></button></li>
              ))}
            </ul>
          )}
          {scores.length > 0 && <p className="muted small">Score cumulé : {total}/{max} sur {scores.length} partie(s).</p>}
        </>
      )}
      {phase === 'hand' && (
        <section className="card stack scan-card">
          <span style={{ fontSize: '3rem' }}>🙈</span>
          <h2>Passe le téléphone</h2>
          <p className="muted" style={{ margin: 0 }}>Servez, goûtez, puis répondez à {qs.length} questions.</p>
          <button className="btn primary big-btn" onClick={() => setPhase('quiz')}>C'est parti</button>
        </section>
      )}
      {phase === 'quiz' && qs[i] && (
        <section className="card stack">
          <span className="muted small">Question {i + 1}/{qs.length}</span>
          <h2>{qs[i].label}</h2>
          <div className="quiz">{qs[i].options.map((o) => <button key={o} className="btn" onClick={() => answer(o)}>{o}</button>)}</div>
        </section>
      )}
      {phase === 'end' && wine && (
        <section className="card stack scan-card">
          <span style={{ fontSize: '3rem' }}>{score === qs.length ? '🏆' : score > 0 ? '👏' : '🍇'}</span>
          <h2>{score}/{qs.length}</h2>
          <p style={{ margin: 0 }}>C'était <strong>{wineTitle(wine)}</strong>{wine.producer ? ` de ${wine.producer}` : ''}.</p>
          <ul className="plain">{qs.map((q, k) => <li key={q.label}>{answers[k] === q.answer ? '✅' : '❌'} {q.label.replace(' ?', '')} : <strong>{q.answer}</strong>{answers[k] !== q.answer ? ` (pas ${answers[k]})` : ''}</li>)}</ul>
          <button className="btn primary" onClick={restart}>Rejouer</button>
        </section>
      )}
    </div>
  )
}
