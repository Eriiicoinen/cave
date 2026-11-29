import { Camera, Grid3x3, Settings as Gear } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { COLOR_ORDER, COLORS, type WineColor } from '../lib/cellar'
import { useSession } from '../lib/session'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Bonsoir' : h < 18 ? 'Bonjour' : 'Bonsoir'
}

export default function Home() {
  const { me } = useSession()
  const { racks, wines, bottles, loading, offline } = useCave()
  const colorOf = new Map(wines.map((w) => [w.id, w.color]))
  const byColor = new Map<WineColor, number>()
  for (const b of bottles) {
    const c = colorOf.get(b.wine_id) ?? 'autre'
    byColor.set(c, (byColor.get(c) ?? 0) + 1)
  }
  const slots = racks.reduce((n, r) => n + r.rows * r.cols, 0)

  return (
    <div className="page">
      <header className="row between">
        <div>
          <p className="muted small" style={{ margin: 0 }}>{greeting()}{me ? ` ${me.display_name}` : ''}</p>
          <h1 style={{ margin: 0 }}>Ma Cave</h1>
        </div>
        <Link to="/reglages" className="btn ghost icon" aria-label="Réglages"><Gear size={22} /></Link>
      </header>
      {offline && <p className="notice">Hors ligne : tu vois la cave telle qu'elle était à la dernière connexion.</p>}

      <section className="card hero">
        <div className="hero-count">
          <span className="display big">{bottles.length}</span>
          <span className="muted">bouteille{bottles.length > 1 ? 's' : ''}{slots ? ` · ${slots - bottles.length} cases libres` : ''}</span>
        </div>
        {bottles.length > 0 && (
          <>
            <div className="color-bar" aria-hidden>
              {COLOR_ORDER.filter((c) => byColor.get(c)).map((c) => (
                <span key={c} className={`c-${c}`} style={{ flex: byColor.get(c) }} />
              ))}
            </div>
            <ul className="legend">
              {COLOR_ORDER.filter((c) => byColor.get(c)).map((c) => (
                <li key={c}><i className={`dot c-${c}`} />{byColor.get(c)} {COLORS[c].plural.toLowerCase()}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      {!loading && racks.length === 0 ? (
        <section className="card stack">
          <h2>Première étape : tes casiers</h2>
          <p className="muted" style={{ margin: 0 }}>Décris tes casiers (rangées × colonnes) pour que chaque bouteille ait sa case.</p>
          <Link to="/reglages" className="btn primary"><Grid3x3 size={20} /> Décrire mes casiers</Link>
        </section>
      ) : (
        <Link to="/scan" className="btn primary big-btn"><Camera size={24} /> Ajouter une bouteille</Link>
      )}

      <section className="card stack">
        <h2>Ce soir</h2>
        <p className="muted" style={{ margin: 0 }}>Bientôt ici : le repas du jour pris dans ton menu Recettes, et la bouteille de ta cave qui va avec.</p>
      </section>
    </div>
  )
}
