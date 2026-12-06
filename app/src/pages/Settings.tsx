import { ChevronLeft, Pencil, Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { BudgetCard } from '../components/Budget'
import Sheet from '../components/Sheet'
import { addShelves, deleteShelf, placeOf, REASONS, renameShelf, wineTitle, type Rack } from '../lib/cellar'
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
import { RECETTES_URL, STANDALONE, supabase } from '../lib/supabase'

const ACTIONS: Record<string, string> = {
  scan: "Lecture d'étiquette", scan_many: 'Photos et factures', pair: 'Accords mets-vins', cook: 'Que cuisiner',
  balance: 'Équilibre de la cave', event: 'Repas avec invités', week: 'Vins de la semaine', catalog: 'Foire aux vins',
  prices: 'Estimation des prix', import: "Import d'une autre app", taste: 'Profil de goût', recos: 'Vins à découvrir',
}
const usd = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: n > 0 && n < 0.1 ? 3 : 2 })} $`

/** Ce que coûtent les demandes au sommelier (appels à Claude), lu dans cellar_ai_usage. */
function SpendCard() {
  type Spend = { total: number; day: number; lines: [string, number, number][] }
  const [spend, setSpend] = useState<Spend | null>(null)
  useEffect(() => {
    const now = Date.now()
    const monthStart = new Date(now)
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const since = new Date(Math.min(monthStart.getTime(), now - 86400000)).toISOString()
    void supabase.from('cellar_ai_usage').select('action, cost_usd, created_at').gte('created_at', since).then(({ data }) => {
      const rows = (data ?? []).map((r) => ({ action: r.action as string, cost: Number(r.cost_usd), at: Date.parse(r.created_at) }))
      const month = rows.filter((r) => r.at >= monthStart.getTime())
      const by = new Map<string, [number, number]>()
      for (const r of month) { const v = by.get(r.action) ?? [0, 0]; by.set(r.action, [v[0] + r.cost, v[1] + 1]) }
      setSpend({
        total: month.reduce((t, r) => t + r.cost, 0),
        day: rows.filter((r) => r.at > now - 86400000).reduce((t, r) => t + r.cost, 0),
        lines: [...by].map(([a, [c, n]]): [string, number, number] => [a, c, n]).sort((a, b) => b[1] - a[1]),
      })
    })
  }, [])
  if (!spend) return null
  const { total, day, lines } = spend
  return (
    <section className="card stack">
      <div className="row between">
        <h2>Coût du sommelier</h2>
        <strong>{usd(total)}</strong>
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Ce mois-ci, pour les demandes faites à Claude (lecture d'étiquette, accords…). Dernières 24 h : {usd(day)}, plafond 1 $.
      </p>
      {lines.length > 0 && (
        <ul className="plain stack" style={{ gap: 4 }}>
          {lines.map(([a, c, n]) => (
            <li key={a} className="row between small">
              <span>{ACTIONS[a] ?? a} <span className="muted">· {n}</span></span>
              <span>{usd(c)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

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

/** Premier lancement : on dit juste combien d'étagères on a. */
function QuickSetup({ householdId, onDone }: { householdId: string; onDone: () => Promise<void> }) {
  const [count, setCount] = useState(5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await addShelves(householdId, [], count)
      await onDone()
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Mes étagères</h2>
      <p className="muted" style={{ margin: 0 }}>
        Combien d'étagères à bouteilles as-tu ? À chaque ajout, tu diras sur laquelle tu ranges la bouteille.
      </p>
      <Stepper label="Nombre d'étagères" value={count} set={setCount} max={30} />
      <p className="muted small" style={{ margin: 0 }}>Elles s'appelleront « Étagère 1 », « Étagère 2 »… Tu pourras les renommer (« Haut », « Rouges de garde »…).</p>
      <button className="btn primary" disabled={busy}>{busy ? '…' : `Créer ${count} étagère${count > 1 ? 's' : ''}`}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}

function ShelfSheet({ rack, used, onClose, onRename, onDelete }: {
  rack: Rack
  used: number
  onClose: () => void
  onRename: (name: string) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const [name, setName] = useState(rack.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await fn(); onClose() } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <Sheet title="Modifier l'étagère" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => onRename(name.trim() || rack.name)) }}>
        <label className="field">
          <span>Nom</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Étagère du haut, Rouges de garde…" />
        </label>
        <button className="btn primary" disabled={busy}>Enregistrer</button>
        <button type="button" className="btn ghost danger" disabled={busy}
          onClick={() => {
            const msg = used ? `Supprimer cette étagère ? Ses ${used} bouteille(s) resteront en cave, « à ranger ».` : 'Supprimer cette étagère ?'
            if (window.confirm(msg)) void run(onDelete)
          }}>
          Supprimer l'étagère
        </button>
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
  const [editing, setEditing] = useState<Rack | null>(null)
  const [adding, setAdding] = useState(false)
  if (!household) return null

  return (
    <div className="page">
      <div className="row">
        <Link to="/accueil" className="btn ghost back" aria-label="Retour"><ChevronLeft size={22} /></Link>
        <h1 style={{ margin: 0 }}>Réglages</h1>
      </div>

      {!loading && racks.length === 0 ? <QuickSetup householdId={household.id} onDone={reload} /> : (
        <section className="card stack">
          <div className="row between">
            <h2>Mes étagères</h2>
            <span className="muted small">{racks.length}</span>
          </div>
          <ul className="plain rack-rows">
            {racks.map((r) => (
              <li key={r.id}>
                <button className="rack-row" onClick={() => setEditing(r)}>
                  <span className="grow">
                    <strong>{r.name}</strong>
                    <span className="muted small"> · {bottles.filter((b) => b.rack_id === r.id).length} bouteille(s)</span>
                  </span>
                  <Pencil size={18} />
                </button>
              </li>
            ))}
          </ul>
          <button className="btn soft" disabled={adding} onClick={() => {
            setAdding(true)
            void addShelves(household.id, racks, 1).then(reload).catch((e: Error) => window.alert(e.message)).finally(() => setAdding(false))
          }}><Plus size={20} /> Ajouter une étagère</button>
        </section>
      )}

      <BudgetCard />
      <NotificationsCard />
      <SpendCard />
      <ThemeCard />
      <ExportCard />

      <section className="card stack">
        <h2>Compte</h2>
        <p className="muted" style={{ margin: 0 }}>
          {session?.user.email}{STANDALONE ? '' : <> · foyer « {household.name} », partagé avec <a href={RECETTES_URL}>Recettes &amp; Menus</a></>}.
        </p>
        <button className="btn" onClick={() => void supabase.auth.signOut()}>Se déconnecter</button>
      </section>

      {editing && (
        <ShelfSheet
          rack={editing}
          used={bottles.filter((b) => b.rack_id === editing.id).length}
          onClose={() => setEditing(null)}
          onRename={async (name) => { await renameShelf(editing, name); await reload() }}
          onDelete={async () => { await deleteShelf(editing); await reload() }}
        />
      )}
    </div>
  )
}
