// Version de test : crée le compte d'un testeur (s'il n'existe pas) et génère son lien de connexion.
// Le lien est écrit dans .secrets/lien-<nom>.txt (valable 24 h, utilisable une fois) : à transmettre soi-même.
// Usage (depuis le dossier vins) : node supabase/invite.mjs prenom.nom@exemple.fr
// Prérequis : .secrets/ma-cave-test-keys.json ({ anon, service }), clés du projet ma-cave-test.
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
const { createClient } = await import(new URL('../app/node_modules/@supabase/supabase-js/dist/index.mjs', import.meta.url).href)
const keys = JSON.parse(readFileSync(`${root}.secrets/ma-cave-test-keys.json`, 'utf8'))
const admin = createClient('https://oovpuvdpgtabebvxtnqv.supabase.co', keys.service, { auth: { persistSession: false } })
const email = process.argv[2]
if (!email) { console.error('Usage : node supabase/invite.mjs e-mail'); process.exit(1) }
const { data: list } = await admin.auth.admin.listUsers()
if (!list.users.some((u) => u.email === email)) {
  // Mot de passe aléatoire jamais utilisé : le testeur choisit le sien en suivant le lien
  const { error } = await admin.auth.admin.createUser({ email, password: randomBytes(24).toString('base64url'), email_confirm: true })
  if (error) throw error
  console.log('compte créé')
} else console.log('compte déjà existant')
const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: 'https://eriiicoinen.github.io/cave-ami/' } })
if (error) throw error
const file = `${root}.secrets/lien-${email.split('@')[0]}.txt`
writeFileSync(file, data.properties.action_link + '\n')
console.log(`lien enregistré dans ${file} (valable 24 h, utilisable une fois)`)
