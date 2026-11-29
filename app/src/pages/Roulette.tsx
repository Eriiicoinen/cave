import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { GardePill, WineThumb } from '../components/bits'
import TakeOutSheet from '../components/TakeOut'
import { COLOR_ORDER, COLORS, placeOf, wineTitle, type Wine, type WineColor } from '../lib/cellar'
import { garde, gardeText } from '../lib/garde'
import { haptic } from '../lib/haptics'

/** Tirage pondéré : les bouteilles à boire vite ont plus de chances de sortir. */
function draw(pool: Wine[], not?: string) {
  const weights = pool.map((w) => (w.id === not && pool.length > 1 ? 0 : { passe: 4, vite: 3, apogee: 2, pret: 1, garder: 0, inconnu: 1 }[garde(w)]))
  const total = weights.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i] }
  return pool[0]
}

export default function Roulette() {
  const { wines, bottles, racks } = useCave()
  const [color, setColor] = useState<WineColor | null>(null)
  const [shown, setShown] = useState<Wine | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [opening, setOpening] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const motionAsked = useRef(false)
  const pool = wines.filter((w) => bottles.some((b) => b.wine_id === w.id && !b.reserved_for) && garde(w) !== 'garder' && (!color || w.color === color))

  const spin = () => {
    if (!pool.length || spinning) return
    // iPhone : secouer pour relancer demande une autorisation, demandée au premier appui sur le bouton
    const DM = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> } | undefined
    if (DM?.requestPermission && !motionAsked.current) { motionAsked.current = true; void DM.requestPermission().catch(() => {}) }
    setSpinning(true)
    let n = 0
    const tick = () => {
      n++
      setShown(pool[Math.floor(Math.random() * pool.length)])
      if (n < 14) timer.current = window.setTimeout(tick, 40 + n * 12)
      else { setShown((s) => draw(pool, s?.id)); setSpinning(false); haptic(30) }
    }
    tick()
  }
  const spinRef = useRef(spin)
  useEffect(() => { spinRef.current = spin })

  // Secouer le téléphone relance (Android ; sur iPhone il faudrait une autorisation, le bouton suffit)
  useEffect(() => {
    let last = 0
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity
      if (!a) return
      const f = Math.abs(a.x ?? 0) + Math.abs(a.y ?? 0) + Math.abs(a.z ?? 0)
      if (f > 35 && Date.now() - last > 1500) { last = Date.now(); spinRef.current() }
    }
    window.addEventListener('devicemotion', onMotion)
    return () => { window.removeEventListener('devicemotion', onMotion); window.clearTimeout(timer.current) }
  }, [])

  const b = shown ? bottles.find((x) => x.wine_id === shown.id && !x.reserved_for) : undefined
  return (
    <div className="page">
      <Link to="/explorer" className="btn ghost back">‹ Explorer</Link>
      <h1>Qu'est-ce qu'on ouvre ?</h1>
      <div className="chips wrap">
        <button className={`chip${!color ? ' on' : ''}`} onClick={() => setColor(null)}>Tout</button>
        {COLOR_ORDER.filter((c) => wines.some((w) => w.color === c && bottles.some((x) => x.wine_id === w.id))).map((c) => (
          <button key={c} className={`chip${color === c ? ' on' : ''}`} onClick={() => setColor(c)}><i className={`dot c-${c}`} /> {COLORS[c].plural}</button>
        ))}
      </div>
      <section className={`card roulette${spinning ? ' spinning' : ''}`}>
        {shown ? (
          <>
            <WineThumb wine={shown} size={120} />
            <h2>{wineTitle(shown)}</h2>
            {!spinning && <>
              <p className="muted" style={{ margin: 0 }}>{shown.producer}</p>
              <p className="small" style={{ margin: 0 }}>{gardeText(shown)} <GardePill wine={shown} /></p>
              {b && <p className="small" style={{ margin: 0 }}>📍 {placeOf(b, racks)}</p>}
            </>}
          </>
        ) : <span className="roulette-q">🎲</span>}
      </section>
      {pool.length === 0 ? <p className="muted">Aucune bouteille prête à boire{color ? ' dans cette couleur' : ''}.</p> : (
        <>
          <button className="btn primary big-btn" disabled={spinning} onClick={spin}>{shown ? 'Relancer' : 'Lancer la roulette'}</button>
          <p className="muted small center" style={{ margin: 0 }}>Les bouteilles à boire vite sortent plus souvent. Secoue le téléphone pour relancer.</p>
          {shown && !spinning && <button className="btn soft" onClick={() => setOpening(true)}>Va pour celle-là !</button>}
        </>
      )}
      {opening && shown && <TakeOutSheet wine={shown} bottle={b} onClose={() => setOpening(false)} />}
    </div>
  )
}
