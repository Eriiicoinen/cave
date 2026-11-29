import { ChevronLeft, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import RackGrid from '../components/RackGrid'
import Sheet from '../components/Sheet'
import { addRacks, deleteRack, updateRack, type Rack, type RackInput } from '../lib/cellar'
import { useSession } from '../lib/session'
import { RECETTES_URL, supabase } from '../lib/supabase'

function Stepper({ label, value, set, min = 1, max = 30 }: { label: string; value: number; set: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="stepper">
        <button type="button" aria-label={`${label} moins`} onClick={() => set(Math.max(min, value - 1))}>−</button>
        <span>{value}</span>
        <button type="button" aria-label={`${label} plus`} onClick={() => set(Math.min(max, value + 1))}>+</button>
      </div>
    </div>
  )
}

const preview = (r: RackInput): Rack => ({ id: 'preview', household_id: '', position: 0, ...r })

/** Premier lancement : N casiers identiques d'un coup, ajustables ensuite un par un. */
function QuickSetup({ householdId, onDone }: { householdId: string; onDone: () => Promise<void> }) {
  const [count, setCount] = useState(5)
  const [rows, setRows] = useState(4)
  const [cols, setCols] = useState(6)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await addRacks(householdId, Array.from({ length: count }, (_, i) => ({ name: `Casier ${i + 1}`, rows, cols })), 0)
      await onDone()
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Mes casiers</h2>
      <p className="muted" style={{ margin: 0 }}>
        Un casier = un meuble ou une étagère à bouteilles. Chaque case accueille une bouteille.
      </p>
      <Stepper label="Combien de casiers ?" value={count} set={setCount} max={12} />
      <div className="stack" style={{ gap: 6 }}>
        <span style={{ fontWeight: 600 }}>Taille de chaque casier</span>
        <div className="grid-2">
          <Stepper label="Rangées ↕" value={rows} set={setRows} />
          <Stepper label="Colonnes ↔" value={cols} set={setCols} />
        </div>
        <small className="muted">Rangées de haut en bas (A, B, C…), colonnes de gauche à droite (1, 2, 3…). La case « B3 » = 2e rangée, 3e colonne.</small>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Aperçu : {count} casier{count > 1 ? 's' : ''} de {rows * cols} cases = <strong>{count * rows * cols} bouteilles</strong> au maximum.
        S'ils ne sont pas tous pareils, tu ajusteras chacun ensuite.
      </p>
      <div className="mini-racks">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="mini-rack">
            <span className="small muted">Casier {i + 1}</span>
            <RackGrid rack={preview({ name: '', rows, cols })} mini />
          </div>
        ))}
      </div>
      <button className="btn primary" disabled={busy}>{busy ? '…' : `Créer ${count} casier${count > 1 ? 's' : ''}`}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}

function RackSheet({ rack, onClose, onSave, onDelete, used }: {
  rack: Rack | null
  onClose: () => void
  onSave: (r: RackInput) => Promise<void>
  onDelete?: () => Promise<void>
  used: number
}) {
  const [name, setName] = useState(rack?.name ?? '')
  const [rows, setRows] = useState(rack?.rows ?? 4)
  const [cols, setCols] = useState(rack?.cols ?? 6)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await fn(); onClose() } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <Sheet title={rack ? 'Modifier le casier' : 'Nouveau casier'} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => onSave({ name: name.trim() || 'Casier', rows, cols })) }}>
        <label className="field">
          <span>Nom</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Casier du haut, Rouges de garde…" />
        </label>
        <div className="grid-2">
          <Stepper label="Rangées ↕" value={rows} set={setRows} />
          <Stepper label="Colonnes ↔" value={cols} set={setCols} />
        </div>
        <RackGrid rack={preview({ name, rows, cols })} />
        <button className="btn primary" disabled={busy}>Enregistrer</button>
        {onDelete && (
          <button type="button" className="btn ghost danger" disabled={busy}
            onClick={() => {
              const msg = used ? `Supprimer ce casier ? Ses ${used} bouteille(s) resteront en cave, « à ranger ».` : 'Supprimer ce casier ?'
              if (window.confirm(msg)) void run(onDelete)
            }}>
            Supprimer le casier
          </button>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </Sheet>
  )
}

export default function Settings() {
  const { household, session } = useSession()
  const { racks, bottles, loading, reload } = useCave()
  const [editing, setEditing] = useState<Rack | 'new' | null>(null)
  if (!household) return null

  return (
    <div className="page">
      <div className="row">
        <Link to="/accueil" className="btn ghost back" aria-label="Retour"><ChevronLeft size={22} /></Link>
        <h1 style={{ margin: 0 }}>Réglages</h1>
      </div>

      {!loading && racks.length === 0 ? <QuickSetup householdId={household.id} onDone={reload} /> : (
        <section className="card stack">
          <h2>Mes casiers</h2>
          <ul className="plain rack-rows">
            {racks.map((r) => (
              <li key={r.id}>
                <button className="rack-row" onClick={() => setEditing(r)}>
                  <span className="grow">
                    <strong>{r.name}</strong>
                    <span className="muted small"> · {r.rows} × {r.cols} · {bottles.filter((b) => b.rack_id === r.id).length} bouteille(s)</span>
                  </span>
                  <Pencil size={18} />
                </button>
              </li>
            ))}
          </ul>
          <button className="btn soft" onClick={() => setEditing('new')}><Plus size={20} /> Ajouter un casier</button>
        </section>
      )}

      <section className="card stack">
        <h2>Compte</h2>
        <p className="muted" style={{ margin: 0 }}>
          {session?.user.email} · foyer « {household.name} », partagé avec <a href={RECETTES_URL}>Recettes &amp; Menus</a>.
        </p>
        <button className="btn" onClick={() => void supabase.auth.signOut()}>Se déconnecter</button>
      </section>

      {editing && (
        <RackSheet
          rack={editing === 'new' ? null : editing}
          used={editing === 'new' ? 0 : bottles.filter((b) => b.rack_id === editing.id).length}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await addRacks(household.id, [input], (racks.at(-1)?.position ?? -1) + 1)
            else await updateRack(editing, input, bottles)
            await reload()
          }}
          onDelete={editing === 'new' ? undefined : async () => { await deleteRack(editing); await reload() }}
        />
      )}
    </div>
  )
}
