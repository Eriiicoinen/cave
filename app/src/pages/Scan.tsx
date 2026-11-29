import { Camera } from 'lucide-react'

// M1 : photo de l'étiquette → Claude lit le vin → vérification → quantité et case du casier.
export default function Scan() {
  return (
    <div className="page">
      <h1>Scanner</h1>
      <section className="card stack scan-card">
        <div className="scan-icon" aria-hidden><Camera size={44} strokeWidth={1.6} /></div>
        <h2>Bientôt : la photo d'étiquette</h2>
        <p className="muted" style={{ margin: 0 }}>
          Tu photographieras l'étiquette, l'app reconnaîtra le vin (domaine, appellation, millésime…),
          puis tu choisiras sa case dans le casier. Même geste pour sortir une bouteille.
        </p>
      </section>
    </div>
  )
}
