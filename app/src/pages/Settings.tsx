import { ChevronLeft, Pencil, Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import RackGrid from '../components/RackGrid'
import Sheet from '../components/Sheet'
import { addRacks, deleteRack, placeOf, REASONS, updateRack, wineTitle, type Rack, type RackInput } from '../lib/cellar'
import { disablePush, enablePush, pushState, testPush, type PushState } from '../lib/push'
import { useSession } from '../lib/session'

function NotificationsCard() {
  const { household, session } = useSession()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { void pushState().then(setState) }, [])
  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true)
    setMsg('')
    try { await fn(); setMsg(ok) } catch (e) { setMsg((e as Error).message) }
    setState(await pushState())
    setBusy(false)
  }
  if (!state || !household || !session) return null
  return (
    <section className="card stack">
      <h2>Notifications</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Le matin : « Alors, ce vin d'hier soir ? » et, le 1er du mois, les vins à boire vite. Vers 16 h : mettre au frais ou ouvrir à l'avance la bouteille prévue pour le soir.
      </p>
      {state === 'unsupported' && <p className="muted" style={{ margin: 0 }}>Ce navigateur ne gère pas les notifications.</p>}
      {state === 'install-first' && <p className="muted" style={{ margin: 0 }}>Sur iPhone : ajoute d'abord Ma Cave à l'écran d'accueil (Partager › Sur l'écran d'accueil), puis ouvre-la depuis l'icône.</p>}
      {state === 'denied' && <p className="muted" style={{ margin: 0 }}>Notifications bloquées : autorise-les dans les réglages du téléphone pour cette app.</p>}
      {state === 'off' && <button className="btn primary" disabled={busy} onClick={() => void run(() => enablePush(household.id, session.user.id), 'Notifications activées.')}>Activer les notifications</button>}
      {state === 'on' && (
        <div className="grid-2">
          <button className="btn" disabled={busy} onClick={() => void run(testPush, 'Notification de test envoyée.')}>Tester</button>
          <button className="btn ghost" disabled={busy} onClick={() => void run(disablePush, 'Notifications coupées.')}>Désactiver</button>
        </div>
      )}
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
    </section>
  )
}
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

function ThemeCard() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('cave.theme') ?? 'auto' } catch { return 'auto' } })
  const pick = (t: string) => {
    setTheme(t)
    try { localStorage.setItem('cave.theme', t) } catch { /* ignoré */ }
    if (t === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = t
  }
  return (
    <section className="card stack">
      <h2>Apparence</h2>
      <div className="segmented three" role="tablist">
        {[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Cave sombre']].map(([v, l]) => (
          <button key={v} role="tab" aria-selected={theme === v} onClick={() => pick(v)}>{l}</button>
        ))}
      </div>
    </section>
  )
}

function download(name: string, type: string, content: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function ExportCard() {
  const cave = useCave()
  const day = new Date().toISOString().slice(0, 10)
  const csv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const head = ['Vin', 'Domaine', 'Appellation', 'Cuvée', 'Millésime', 'Couleur', 'Région', 'Pays', 'Emplacement', 'Réservée', 'Prêt dès', 'Boire avant']
    const rows = cave.bottles.map((b) => {
      const w = cave.wines.find((x) => x.id === b.wine_id)
      return w ? [wineTitle(w), w.producer, w.appellation, w.cuvee, w.vintage, w.color, w.region, w.country, placeOf(b, cave.racks), b.reserved_for, w.drink_from, w.drink_until] : []
    })
    const out = cave.movements.filter((m) => m.kind === 'out').map((m) => {
      const w = cave.wines.find((x) => x.id === m.wine_id)
      return [m.at.slice(0, 10), w ? wineTitle(w) : '', REASONS[m.reason!], m.dish, m.rating, m.favorite ? 'oui' : '', m.comment]
    })
    download(`ma-cave-${day}.csv`, 'text/csv;charset=utf-8',
      '﻿' + [head, ...rows].map((r) => r.map(esc).join(';')).join('\n')
      + '\n\nJournal\n' + [['Date', 'Vin', 'Sortie', 'Plat', 'Note', 'Coup de cœur', 'Commentaire'], ...out].map((r) => r.map(esc).join(';')).join('\n'))
  }
  const json = () => {
    const { racks, wines, bottles, movements, wishes } = cave
    download(`ma-cave-${day}.json`, 'application/json', JSON.stringify({ exported_at: new Date().toISOString(), racks, wines, bottles, movements, wishes }, null, 2))
  }
  return (
    <section className="card stack">
      <h2>Sauvegarde</h2>
      <p className="muted small" style={{ margin: 0 }}>Exporte ta cave et ton journal (tableur ou sauvegarde complète).</p>
      <div className="grid-2">
        <button className="btn" onClick={csv}>Tableur (CSV)</button>
        <button className="btn" onClick={json}>Complète (JSON)</button>
      </div>
    </section>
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

      <NotificationsCard />
      <ThemeCard />
      <ExportCard />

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
