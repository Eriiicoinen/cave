import { Camera, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCave } from '../App'
import { Spinner } from '../components/bits'
import { useToast } from '../components/Toast'
import { cached, readCatalog, remember, type CatalogResult } from '../lib/ai'
import { addWish } from '../lib/cellar'

const PRIORITY = ['', '⭐ Indispensable', 'Bonne idée', 'Si l\'occasion se présente']

/** Foire aux vins : photos du catalogue (ou liste collée) → les vins qui comblent les manques de la cave. */
export default function Foire() {
  const { householdId } = useCave()
  const show = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [text, setText] = useState('')
  const [result, setResult] = useState<CatalogResult | null>(() => cached<CatalogResult>('catalog')?.value ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [added, setAdded] = useState<Set<string>>(new Set())

  async function run() {
    setBusy(true)
    setError('')
    try {
      const r = await readCatalog(files, text)
      r.picks.sort((a, b) => a.priority - b.priority)
      setResult(r)
      remember('catalog', r)
      setAdded(new Set())
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  async function add(p: CatalogResult['picks'][number]) {
    await addWish(householdId, { name: `${p.name}${p.quantity > 1 ? ` (×${p.quantity})` : ''}`, color: p.color, source: 'conseil', why: `Foire aux vins · ${p.why}` })
    setAdded((s) => new Set(s).add(p.name))
  }
  async function addAll() {
    if (!result) return
    for (const p of result.picks.filter((x) => x.priority <= 2 && !added.has(x.name))) await add(p)
    show('Ajoutés à ta liste d\'achats.')
  }

  return (
    <div className="page">
      <Link to="/explorer" className="btn ghost back">‹ Explorer</Link>
      <h1>Foire aux vins</h1>
      <section className="card stack">
        <p className="muted" style={{ margin: 0 }}>Photographie les pages du catalogue (jusqu'à 4), ou colle la liste des vins. Je repère ceux qui équilibreraient ta cave.</p>
        <button className="btn soft" onClick={() => input.current?.click()}><Camera size={20} /> Ajouter une page</button>
        <input ref={input} type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFiles((x) => [...x, f].slice(0, 4)) }} />
        {files.length > 0 && (
          <div className="pages">
            {files.map((f, i) => (
              <div key={i} className="page-thumb">
                <img src={URL.createObjectURL(f)} alt={`Page ${i + 1}`} />
                <button className="btn ghost icon" aria-label="Retirer" onClick={() => setFiles((x) => x.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        )}
        <textarea rows={3} placeholder="… ou colle ici la liste des vins (texte ou lien copié)" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" disabled={busy || (!files.length && !text.trim())} onClick={() => void run()}>Trouver les bonnes affaires pour ma cave</button>
        {busy && <Spinner text="Je lis le catalogue…" />}
        {error && <p className="error">{error}</p>}
      </section>

      {result && !busy && (
        <section className="card stack">
          <h2>Ma sélection</h2>
          <p style={{ margin: 0 }}>{result.summary}</p>
          <ul className="plain wish-list">
            {result.picks.map((p) => (
              <li key={p.name} className="wish">
                <i className={`dot c-${p.color}`} />
                <span className="grow">
                  <strong>{p.quantity} × {p.name}</strong>
                  <span className="muted small block">{PRIORITY[p.priority] ?? ''} · {p.why}</span>
                </span>
                <button className="btn ghost small-btn" disabled={added.has(p.name)} onClick={() => void add(p)}>{added.has(p.name) ? '✓' : '+ Achats'}</button>
              </li>
            ))}
          </ul>
          <button className="btn soft" onClick={() => void addAll()}>Ajouter les indispensables et bonnes idées</button>
        </section>
      )}
    </div>
  )
}
