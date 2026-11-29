# Ma Cave

Gestion de cave à vin : on photographie l'étiquette pour faire entrer ou sortir une bouteille, avec des accords reliés au menu de **Recettes & Menus**, l'équilibre de la cave et les coups de cœur.

Spécification : [SPEC.md](SPEC.md). En ligne : https://eriiicoinen.github.io/cave/

- `app/` : application web installable (PWA), React + Vite.
- **Backend partagé avec Recettes** (même projet Supabase, mêmes comptes, même foyer). Les tables `cellar_*`
  et les fonctions de la cave vivent dans le dépôt `recettes` (`supabase/migrations/…_cellar.sql`), car un seul
  historique de migrations par projet Supabase.

## Développement local

```sh
cd app
cp .env.example .env.local   # mêmes valeurs que Recettes
npm install
npm run dev
```

## Déploiement

Chaque push sur `main` déploie sur GitHub Pages (`.github/workflows/deploy.yml`).
Variables du dépôt : `SUPABASE_URL`, `SUPABASE_ANON_KEY` (les mêmes que Recettes).
