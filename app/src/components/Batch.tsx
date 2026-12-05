import { FileUp, Pencil, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCave } from '../App'
import { importRows, scanLabel, scanMany } from '../lib/ai'
import { addBottles, lastShelf, wineTitle, type WineFields } from '../lib/cellar'
import { haptic } from '../lib/haptics'
import { chunks, readText } from '../lib/importFile'
import { findSame, norm } from '../lib/match'
import { CameraButton, Chips, ColorDot, Spinner } from './bits'
import Sheet from './Sheet'
import ShelfPicker from './ShelfPicker'
import { useToast } from './Toast'
import WineForm, { EMPTY_WINE } from './WineForm'

type Kind = 'rafale' | 'photo' | 'facture' | 'fichier'
const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: 'rafale', label: 'Rafale', hint: 'Une étiquette par photo, à la chaîne : pas de validation entre deux bouteilles. Idéal pour l\'inventaire de départ.' },
  { value: 'photo', label: 'Plusieurs sur la photo', hint: 'Une étagère ou un carton ouvert : je repère chaque vin et compte les bouteilles.' },
  { value: 'facture', label: 'Facture', hint: 'Facture du caviste, ticket ou commande en ligne : une photo par page.' },
  { value: 'fichier', label: 'Autre app (PLOC…)', hint: 'Export CSV de PLOC, Vivino, CellarTracker ou d’un tableau Excel (enregistré en CSV). Je reprends les vins encore en cave, avec leur quantité et leur prix.' },
]

type Item = { key: string; fields: WineFields; quantity: number; label: Blob | null; from: string }
type Job = { key: string; preview: string; text?: string; status: 'reading' | 'error'; error?: string }

const keyOf = (f: WineFields) => [norm(f.appellation), norm(f.producer), norm(f.cuvee), f.vintage ?? ''].join('|')

/** Ajout groupé : on accumule les vins reconnus, on vérifie la liste, puis tout est rangé d'un coup. */
export default function Batch() {
  const { wines, bottles, racks, householdId, reload } = useCave()
  const navigate = useNavigate()
  const show = useToast()
  const [kind, setKind] = useState<Kind>('rafale')
  const [jobs, setJobs] = useState<Job[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [editing, setEditing] = useState<Item | null>(null)
  const [busy, setBusy] = useState(false)

  /** Ajoute un vin à la liste, ou augmente la quantité s'il y est déjà. */
  const merge = (list: Item[], add: Item[]) => {
    const out = [...list]
    for (const it of add) {
      const i = out.findIndex((x) => keyOf(x.fields) === keyOf(it.fields))
      if (i >= 0) out[i] = { ...out[i], quantity: out[i].quantity + it.quantity, label: out[i].label ?? it.label }
      else out.push(it)
    }
    return out
  }

  async function onPhoto(file: File) {
    const key = crypto.randomUUID()
    const k = kind
    setJobs((j) => [...j, { key, preview: URL.createObjectURL(file), status: 'reading' }])
    try {
      let add: Item[]
      if (k === 'rafale') {
        const { wine, image } = await scanLabel(file)
        add = [{ key, fields: { ...EMPTY_WINE, ...wine }, quantity: 1, label: image, from: 'photo' }]
      } else {
        const { items: found } = await scanMany(file, k === 'facture' ? 'facture' : 'photo')
        add = found.map((f, i) => {
          const { quantity, ...fields } = f
          return { key: `${key}-${i}`, fields: { ...EMPTY_WINE, ...fields }, quantity, label: null, from: k }
        })
      }
      setItems((list) => merge(list, add))
      setJobs((j) => j.filter((x) => x.key !== key))
      haptic()
    } catch (e) {
      setJobs((j) => j.map((x) => (x.key === key ? { ...x, status: 'error', error: (e as Error).message } : x)))
    }
  }

  /** Export d'une autre app : lu ici, découpé, puis chaque morceau est transformé en fiches (un à la fois). */
  async function onFile(file: File) {
    let parts: { text: string; label: string }[]
    try {
      parts = chunks(await readText(file))
      if (!parts.length) throw new Error('Fichier vide.')
    } catch (e) {
      setJobs((j) => [...j, { key: crypto.randomUUID(), preview: '', text: file.name, status: 'error', error: (e as Error).message }])
      return
    }
    const source = file.name
    const queued = parts.map((p) => ({ key: crypto.randomUUID(), preview: '', text: `${file.name} · ${p.label}`, status: 'reading' as const }))
    setJobs((j) => [...j, ...queued])
    for (const [i, p] of parts.entries()) {
      const key = queued[i].key
      try {
        const { items: found } = await importRows(p.text, source)
        const add = found.map((f, n) => {
          const { quantity, ...fields } = f
          return { key: `${key}-${n}`, fields: { ...EMPTY_WINE, ...fields }, quantity, label: null, from: 'fichier' }
        })
        setItems((list) => merge(list, add))
        setJobs((j) => j.filter((x) => x.key !== key))
      } catch (e) {
        setJobs((j) => j.map((x) => (x.key === key ? { ...x, status: 'error', error: (e as Error).message } : x)))
      }
    }
    haptic()
  }

  const total = items.reduce((n, i) => n + i.quantity, 0)
  const [shelf, setShelf] = useState<string | null>(() => lastShelf(racks))

  async function saveAll() {
    setBusy(true)
    let done = 0
    const failed: string[] = []
    for (const it of items) {
      const same = findSame(it.fields, wines)
      try {
        await addBottles({ householdId, wineId: same?.id, fields: it.fields, label: it.label, shelfId: shelf, quantity: it.quantity })
        done += it.quantity
      } catch (e) {
        failed.push(`${wineTitle(it.fields)} : ${(e as Error).message}`)
      }
    }
    await reload()
    setBusy(false)
    if (failed.length) {
      setItems((list) => list.filter((it) => failed.some((f) => f.startsWith(wineTitle(it.fields)))))
      show(`${done} bouteille(s) rangée(s). Problème pour : ${failed.join(' ; ')}`, [], 10000)
    } else {
      show(`${done} bouteille${done > 1 ? 's' : ''} rangée${done > 1 ? 's' : ''} 🍷`)
      navigate('/cave')
    }
  }

  const info = KINDS.find((x) => x.value === kind)!
  return (
    <div className="stack">
      <section className="card stack">
        <Chips options={KINDS.map((x) => ({ value: x.value, label: x.label }))} value={kind} onChange={setKind} />
        <p className="muted small" style={{ margin: 0 }}>{info.hint}</p>
        {kind === 'fichier'
          ? <FileButton onFile={(f) => void onFile(f)} />
          : <CameraButton onFile={(f) => void onPhoto(f)}>{items.length || jobs.length ? 'Photo suivante' : 'Prendre la photo'}</CameraButton>}
      </section>

      {jobs.map((j) => (
        <div key={j.key} className="card row">
          {j.preview ? <img src={j.preview} alt="" className="thumb" style={{ width: 48, height: 48 }} /> : <span className="muted small">{j.text}</span>}
          {j.status === 'reading' ? <Spinner text="Lecture…" /> : (
            <>
              <span className="error grow small">{j.error}</span>
              <button className="btn ghost icon" aria-label="Retirer" onClick={() => setJobs((x) => x.filter((y) => y.key !== j.key))}><Trash2 size={18} /></button>
            </>
          )}
        </div>
      ))}

      {items.length > 0 && (
        <section className="card stack">
          <h2>{total} bouteille{total > 1 ? 's' : ''} à ranger</h2>
          <ul className="plain batch-list">
            {items.map((it) => {
              const same = findSame(it.fields, wines)
              return (
                <li key={it.key} className="batch-item">
                  <ColorDot color={it.fields.color} />
                  <span className="grow">
                    <strong>{wineTitle(it.fields)}</strong>
                    <span className="muted small block">{[it.fields.producer, same ? 'déjà en cave : ajouté à sa fiche' : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <div className="stepper small">
                    <button type="button" aria-label="Moins" onClick={() => setItems((l) => l.map((x) => (x.key === it.key ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))}>−</button>
                    <span>{it.quantity}</span>
                    <button type="button" aria-label="Plus" onClick={() => setItems((l) => l.map((x) => (x.key === it.key ? { ...x, quantity: x.quantity + 1 } : x)))}>+</button>
                  </div>
                  <button className="btn ghost icon" aria-label="Corriger" onClick={() => setEditing(it)}><Pencil size={16} /></button>
                  <button className="btn ghost icon" aria-label="Retirer" onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}><Trash2 size={16} /></button>
                </li>
              )
            })}
          </ul>
          <span className="field-title">Sur quelle étagère ?</span>
          <ShelfPicker racks={racks} bottles={bottles} value={shelf} onChange={setShelf} />
          <p className="muted small" style={{ margin: 0 }}>Tu pourras changer l'étagère d'une bouteille ensuite, depuis sa fiche.</p>
          <button className="btn primary big-btn" disabled={busy || jobs.some((j) => j.status === 'reading')} onClick={() => void saveAll()}>
            {busy ? '…' : `Tout ranger (${total})`}
          </button>
        </section>
      )}

      {editing && (
        <Sheet title="Corriger le vin" onClose={() => setEditing(null)}>
          <EditItem item={editing} onSave={(it) => { setItems((l) => l.map((x) => (x.key === it.key ? it : x))); setEditing(null) }} />
        </Sheet>
      )}
    </div>
  )
}

function EditItem({ item, onSave }: { item: Item; onSave: (it: Item) => void }) {
  const [fields, setFields] = useState(item.fields)
  return (
    <div className="stack">
      <WineForm value={fields} onChange={setFields} />
      <button className="btn primary" onClick={() => onSave({ ...item, fields })}>Valider</button>
    </div>
  )
}

function FileButton({ onFile }: { onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="btn primary big-btn" onClick={() => input.current?.click()}>
        <FileUp size={22} /> Choisir le fichier
      </button>
      <input ref={input} type="file" accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json,.xlsx,.xls" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
    </>
  )
}
