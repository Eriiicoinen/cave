import { Wine } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { RECETTES_URL, STANDALONE, supabase } from '../lib/supabase'

// Même compte que Recettes & Menus (e-mail + mot de passe). Création de compte et mot de passe oublié : dans Recettes.
// Version autonome : comptes sur invitation, « mot de passe oublié » par e-mail (SMTP du projet de test).
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    if (forgot) {
      // Lien de nouveau mot de passe par e-mail ; il ramène ici, où l'écran « choisir un mot de passe » s'affiche
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${window.location.pathname}` })
      if (error) setError(/rate limit|security purposes/i.test(error.message) ? 'Un e-mail vient déjà de partir : attends une minute avant de redemander.' : error.message)
      else setSent(true)
      setBusy(false)
      return
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message)
    setBusy(false)
  }

  return (
    <main className="center-page">
      <div className="brand-mark" aria-hidden><Wine size={38} strokeWidth={1.8} /></div>
      <h1>Ma Cave</h1>
      <p className="muted" style={{ margin: 0 }}>{STANDALONE ? 'Connecte-toi pour retrouver ta cave.' : <>Connecte-toi avec ton compte Recettes &amp; Menus.</>}</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>E-mail</span>
          <input type="email" required autoComplete="email" inputMode="email"
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom@exemple.fr" />
        </label>
        {!forgot && (
          <label className="field">
            <span>Mot de passe</span>
            <input type="password" required autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {sent
          ? <p className="small" role="status" style={{ margin: 0 }}>📬 C'est parti. Si ce compte existe, tu vas recevoir un e-mail « Ma Cave » avec un lien pour choisir un nouveau mot de passe (pense à regarder dans les indésirables). Ouvre-le sur ce téléphone.</p>
          : <button className="btn primary" disabled={busy}>{busy ? '…' : forgot ? 'Recevoir un lien par e-mail' : 'Se connecter'}</button>}
      </form>
      {STANDALONE
        ? <button className="btn ghost small-btn" onClick={() => { setForgot(!forgot); setSent(false); setError('') }}>{forgot ? '‹ Retour à la connexion' : 'Mot de passe oublié ?'}</button>
        : <a className="btn ghost small-btn" href={RECETTES_URL}>Pas de compte ou mot de passe oublié ? Via Recettes</a>}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  )
}

/** Premier passage par un lien d'invitation (ou de nouveau mot de passe) : choisir son mot de passe. */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('Au moins 8 caractères.'); return }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }
  return (
    <main className="center-page">
      <div className="brand-mark" aria-hidden><Wine size={38} strokeWidth={1.8} /></div>
      <h1>Ton mot de passe</h1>
      <p className="muted" style={{ margin: 0 }}>Choisis ton mot de passe : il te servira à te reconnecter sur ce téléphone ou un autre.</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Nouveau mot de passe</span>
          <input type="password" required autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  )
}
