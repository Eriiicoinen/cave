import { Wine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { RECETTES_URL, supabase } from '../lib/supabase'

// Même compte que Recettes & Menus (e-mail + mot de passe). Création de compte et mot de passe oublié : dans Recettes.
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message)
    setBusy(false)
  }

  return (
    <main className="center-page">
      <div className="brand-mark" aria-hidden><Wine size={38} strokeWidth={1.8} /></div>
      <h1>Ma Cave</h1>
      <p className="muted" style={{ margin: 0 }}>Connecte-toi avec ton compte Recettes &amp; Menus.</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>E-mail</span>
          <input type="email" required autoComplete="email" inputMode="email"
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom@exemple.fr" />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input type="password" required autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Se connecter'}</button>
      </form>
      <a className="btn ghost small-btn" href={RECETTES_URL}>Pas de compte ou mot de passe oublié ? Via Recettes</a>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  )
}
