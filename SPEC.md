# Ma Cave : spécification produit

> Statut (2026-11-29) : **M0 → M7 livrés** (voir §11). À éprouver en vrai avec la cave : précision du scan, pertinence des accords.
> App sœur de **Recettes & Menus** (https://eriiicoinen.github.io/recettes/), avec laquelle elle partage le foyer, les comptes et le connecteur Claude.

## 1. Objectif

Savoir **ce qu'il y a dans ma cave** sans effort, et en profiter mieux :
1. **Faire entrer** une bouteille en prenant l'étiquette en photo ; l'app reconnaît le vin et le range dans la liste.
2. **Faire sortir** une bouteille en la reprenant en photo, ou en la choisissant dans la liste.
3. **Bien la boire** : au bon moment (apogée), avec le bon plat (lien avec le menu de la semaine), et s'en souvenir (notes, coups de cœur).
4. **Bien la remplir** : voir ce qui manque pour une cave équilibrée et savoir quoi acheter.

**Contraintes**
- Sur téléphone d'abord, utilisable d'une main **dans la cave** (lumière faible, réseau souvent mauvais).
- Ajouter ou sortir une bouteille prend **moins de 10 secondes**.
- Partagée entre les téléphones du foyer (Android et iPhone), synchronisée en temps réel.
- Interface en **français**. Coût de fonctionnement faible ou nul.
- Ludique : on doit avoir envie de l'ouvrir, pas seulement d'en avoir besoin.

## 2. Approche technique (validée)

| Option | Pour | Contre |
|---|---|---|
| **A. PWA séparée, même backend Supabase que Recettes** ✅ | App dédiée avec sa propre icône ; mêmes comptes et même foyer ; lecture directe des recettes et du menu ; même clé Claude ; même connecteur MCP ; même stack (React + Vite), déjà maîtrisée | Deux apps à déployer (même méthode GitHub Pages) |
| B. Nouvel onglet « Cave » dans l'app Recettes | Une seule app, intégration maximale | L'app Recettes s'alourdit ; mélange des usages (courses et cave) |
| C. App Android native (Kotlin ou Expo) | Caméra et scan un peu plus fluides | Pas d'iPhone sans store ; recode l'auth et la synchro ; ne profite pas de l'existant |

**Recommandation : A.**
- Front : React + Vite + PWA, installable sur l'écran d'accueil. La caméra passe par `<input type="file" accept="image/*" capture="environment">`, qui fonctionne sur Android et iOS. Option : flux caméra en direct (`getUserMedia`) pour un mode « scan en rafale ».
- Backend : **le même projet Supabase** (Postgres + Auth + Realtime + Storage). Nouvelles tables préfixées `cellar_`, avec RLS par `household_id`, comme pour Recettes.
- IA : Edge Function `scan-label` qui appelle Claude (vision) : photo d'étiquette → fiche vin structurée. La clé API reste côté serveur.
- Photos : compressées côté téléphone (~1200 px, JPEG), puis stockées dans Supabase Storage.
- Hors ligne : la liste est consultable sans réseau ; les sorties sont mises en file d'attente puis synchronisées au retour du réseau. Le scan demande du réseau ; sans réseau, la photo est gardée et analysée plus tard.

## 3. Modèle de données (aperçu)

- **Wine** (une cuvée d'un millésime) : domaine/producteur, cuvée, appellation, région, pays, couleur (rouge, blanc, rosé, effervescent, doux/liquoreux, autre), millésime (ou « non millésimé »), cépages, degré, contenance (37,5 cl, 75 cl, magnum…), photo d'étiquette, fenêtre de garde (à boire à partir de / jusqu'à / apogée), température de service, carafage oui/non, profil (léger/corsé, sec/doux, boisé…), accords suggérés, notes libres. Les champs déduits par l'IA sont marqués « estimé » et restent modifiables.
- **Stock** : wine → emplacement → quantité. Prix d'achat, date et lieu d'achat (caviste, foire aux vins, cadeau, domaine).
- **Location** (emplacement, facultatif) : zone > casier > rangée/colonne. Exemple : « Cave · Casier A · B3 ».
- **Movement** (historique) : entrée ou sortie, date, quantité, motif (bue, offerte, cassée, bouchonnée, transférée), lien facultatif vers un repas du menu (`week_items`) ou une recette, qui l'a sortie.
- **Tasting** (dégustation) : sur une sortie « bue » : note (1–5), coup de cœur oui/non, « à racheter » oui/non, commentaire (dictée vocale), avec qui, occasion, photo.
- **Wishlist** : vins à acheter (goûtés ailleurs, conseillés, issus de l'analyse d'équilibre), avec la photo de l'étiquette si on l'a.
- **Reservation** : bouteille réservée pour une occasion (« pour les 40 ans de… », « à offrir »), exclue des suggestions.

## 4. Épopées et fonctionnalités

Priorités : **P0** = MVP · **P1** = juste après · **P2** = bonus.

### Épopée 1 : Compte, foyer, synchronisation (P0)
- 1.1 Connexion avec le **même compte que Recettes**, dans le même foyer, sans rien recréer.
- 1.2 Synchronisation temps réel : une bouteille sortie sur un téléphone disparaît sur l'autre.
- 1.3 Mode hors ligne : consulter la cave et sortir une bouteille sans réseau.
- 1.4 Installation sur l'écran d'accueil (icône, écran de démarrage).

### Épopée 2 : Faire entrer des bouteilles (P0)
- 2.1 **Scan d'étiquette** : photo → Claude lit l'étiquette → fiche pré-remplie (domaine, cuvée, appellation, millésime, couleur…) → écran de vérification → « Ajouter ×N ».
- 2.2 Choix rapide de la **quantité** (−/+, raccourcis « 1 », « 3 », « 6 », « 12 ») et de l'**emplacement** dans la grille du casier (on tapote une case libre ; la dernière zone utilisée est proposée).
- 2.3 **Doublon** : si ce vin (même cuvée, même millésime) est déjà en cave → « Tu en as déjà 2. Ajouter 1 de plus ? » Même cuvée, autre millésime → nouvelle fiche liée à la première.
- 2.4 **Enrichissement automatique** : Claude complète ce qui n'est pas sur l'étiquette (région, cépages probables, fenêtre de garde, température, carafage, 3 accords). Tout est marqué « estimé » et modifiable.
- 2.5 Saisie manuelle si l'étiquette est illisible, avec autocomplétion des appellations et domaines déjà connus.
- 2.6 *(P2, cave < 50 bouteilles)* **Mode rafale** pour l'inventaire initial : photos à la chaîne sans écran de validation à chaque fois ; validation groupée à la fin (« 23 bouteilles reconnues, 2 à vérifier »).
- 2.7 *(P2)* **Plusieurs bouteilles sur une photo** (un carton ouvert, un rang de casier) → plusieurs fiches.
- 2.8 *(P1)* **Photo d'une facture** (caviste, foire aux vins, commande en ligne) → ajout groupé avec les prix.
- 2.9 *(P1)* Ajout depuis une conversation Claude (« ajoute ces 6 bouteilles à ma cave ») via le connecteur.
- 2.10 *(P2)* Photo de la contre-étiquette pour compléter (cépages, degré, conseils du domaine).

### Épopée 3 : Faire sortir des bouteilles (P0)
- 3.1 **Sortie par photo** : je reprends l'étiquette en photo → l'app retrouve la bouteille dans la cave → « Sortir 1 Crozes-Hermitage 2020 ? » → OK. Si plusieurs millésimes correspondent, on me demande lequel.
- 3.2 **Sortie depuis la liste** : appui long ou glissement sur une ligne → « Je la sors ».
- 3.3 Motif : **bue** (par défaut), offerte, cassée, bouchonnée, transférée.
- 3.4 **Lien avec le menu** : si un repas est prévu aujourd'hui dans Recettes, il est proposé (« Pour ce soir : velouté de potiron ? »). Les accords s'en souviennent ensuite.
- 3.5 **Annuler** pendant quelques secondes (erreur de manip).
- 3.6 Dernière bouteille → « C'était la dernière. L'ajouter à la liste d'achats ? »
- 3.7 *(P1)* Le lendemain matin, rappel doux : « Alors, ce Crozes d'hier soir ? » → note en 2 tapotements.

### Épopée 4 : Ma cave, la liste (P0)
- 4.1 Liste des vins avec photo d'étiquette, quantité, millésime et **pastille d'apogée** (🟢 à boire, 🟡 bientôt à son apogée / à boire vite, 🔵 à garder, 🔴 à boire d'urgence ou passé).
- 4.2 Recherche tolérante (sans accents, fautes légères) sur tous les champs : « bourgogne », « syrah », « 2018 », « Guigal ».
- 4.3 Filtres rapides : couleur, région, « à boire maintenant », « coups de cœur », emplacement, budget.
- 4.4 Tris : apogée (le plus urgent d'abord, par défaut), région, millésime, date d'entrée, prix.
- 4.5 Fiche vin : tout le détail, l'historique des entrées et sorties, mes notes passées sur ce vin et les autres millésimes.
- 4.6 Compteurs en tête : nombre de bouteilles, répartition par couleur, « 4 à boire en priorité ».
- 4.7 *(P0 simple, puis P1 visuel)* **Vue « casier »** : grille visuelle de mes casiers avec des capsules colorées par couleur de vin ; un tapotement sur une case ouvre la bouteille. Pratique pour la retrouver et agréable à regarder.
- 4.8 *(P1)* Réserver une bouteille pour une occasion ; elle est exclue des suggestions.

### Épopée 5 : Que boire avec quoi, le lien avec Recettes (P0 → P1)
- 5.1 *(P0)* **« Ce soir on mange… »** : sur l'accueil, le repas du jour vient du menu Recettes. L'app propose **2 ou 3 bouteilles de MA cave** qui vont avec, en priorité celles qui doivent être bues, avec l'emplacement (« Vouvray sec 2021 · Casier B2 »).
- 5.2 *(P0)* Si rien ne va dans la cave, l'app le dit et propose quoi acheter (« Un Muscadet irait très bien, ajouter à la liste ? »).
- 5.3 *(P1)* **Dans l'app Recettes**, la section « Qu'est-ce qu'on boit ? » de chaque recette affiche « ✓ Dans ta cave : … » à côté des suggestions génériques.
- 5.4 *(P1)* **Sens inverse** : « J'ai envie d'ouvrir ce Pomerol, qu'est-ce que je cuisine ? » → recettes de mon carnet qui vont avec → ajout au menu en un tapotement.
- 5.5 *(P1)* **Plan de la semaine** : pour le menu de la semaine, une bouteille proposée par repas qui le mérite. « Remonter de la cave : 3 bouteilles. »
- 5.6 *(P1)* **Rappels de service** : « Mets le Sancerre au frais » à 18 h, « Ouvre le Cornas 1 h avant » (carafage), selon le menu du soir.
- 5.7 *(P1)* **Mode invités / repas spécial** : « 8 personnes, apéro + gigot + fromages + tarte » → un fil de bouteilles de l'apéritif au dessert, pris dans la cave, avec les quantités (≈ 1 bouteille pour 3 personnes et par vin).
- 5.8 *(P2)* Les bouteilles bues avec un plat et bien notées deviennent **mes accords validés**, prioritaires la fois suivante.

### Épopée 6 : Équilibre de la cave et achats (P1)
- 6.1 **Tableau d'équilibre** : répartition par couleur, région, gamme de prix et **horizon de garde** (à boire cette année / dans 2–5 ans / plus de 5 ans).
- 6.2 **Ce que je bois et ce que j'ai** : comparaison entre ma consommation des 6 derniers mois et mon stock. « Tu bois 40 % de blanc mais il n'en reste que 15 % : environ 2 mois de stock. »
- 6.3 **Ce que je mange et ce que j'ai** : à partir de l'historique des menus Recettes. « Tu cuisines souvent du poisson et des volailles ; il te manque des blancs secs et des rouges légers. »
- 6.4 **Trous de la cave** : manques de styles utiles (bulles pour l'apéritif, vin doux pour les desserts et le foie gras, rouge léger pour le quotidien, belle bouteille de garde pour les occasions). Rappels de saison (« Fêtes dans 3 semaines : il te reste 1 bouteille de bulles »).
- 6.5 **Liste d'achats** générée (« Pour équilibrer : 6 blancs secs de Loire, 3 effervescents, 2 liquoreux ») plus la wishlist et les vins finis à racheter. Partageable ; option pour l'envoyer dans la liste de courses Recettes.
- 6.6 **Mode « en magasin »** : je photographie une bouteille chez le caviste ou au supermarché → « Tu en as déjà 3 », « Tu l'as notée 4/5 en 2025 », « Tu n'as pas de Jura, fonce » ou « Cave déjà pleine de Bordeaux ».
- 6.7 *(P2)* **Préparation foire aux vins** (septembre–octobre) : à partir du catalogue (photo ou lien), l'app coche ce qui comble les manques de la cave.

### Épopée 7 : Coups de cœur et mémoire (P0 → P1)
- 7.1 *(P0)* Noter une bouteille bue : étoiles, ❤️ coup de cœur, « à racheter », commentaire (dictée vocale du clavier).
- 7.2 *(P0)* **Mes coups de cœur** : galerie des étiquettes avec la note, la date et le plat.
- 7.3 *(P1)* **Journal de dégustation** : chronologie des bouteilles bues (date, plat, invités, note). On retrouve facilement « le super vin du réveillon ».
- 7.4 *(P1)* **Vins bus ailleurs** (restaurant, amis) : photo de l'étiquette → journal et wishlist, sans toucher au stock.
- 7.5 *(P2)* Partager un coup de cœur (image avec étiquette et note) par message.

### Épopée 8 : Garde et alertes (P1)
- 8.1 Fenêtre de garde estimée par Claude à l'entrée (appellation, millésime, style), modifiable.
- 8.2 **Frise de garde** : quand chaque bouteille sera prête et jusqu'à quand. On voit les embouteillages (« 12 bouteilles à boire en 2027 »).
- 8.3 Alerte mensuelle : « 3 bouteilles arrivent en fin de garde, à boire ce mois-ci » avec des idées de plats tirés du carnet.
- 8.4 Ces bouteilles urgentes passent en premier dans toutes les suggestions (5.1, 5.5).

### Épopée 9 : Côté ludique (P1 → P2)
- 9.1 *(P1)* **« Qu'est-ce qu'on ouvre ? »** : roulette qui tire une bouteille au sort parmi celles à boire, en tenant compte du repas du soir si on le souhaite. On secoue le téléphone pour relancer.
- 9.2 *(P1)* **Carte de France des vins** : les régions et appellations se colorent au fil des bouteilles en cave et bues. « Tour de France : 9/17 régions goûtées. »
- 9.3 *(P2)* **Badges** : « Tour de France », « Patient » (une bouteille bue après 10 ans de garde), « Explorateur » (10 cépages différents), « Pile à l'apogée », « Sommelier » (5 accords notés 5/5)…
- 9.4 *(P2)* **Dégustation à l'aveugle** : quelqu'un sert un vin de la cave et l'app pose 3 questions aux autres (couleur et cépage, région, millésime à ±2 ans). Score et classement du foyer.
- 9.5 *(P2)* **Bilan de l'année** (style « Wrapped ») en décembre : bouteilles bues, région préférée, meilleur accord, plus vieux millésime, coup de cœur de l'année.
- 9.6 *(P2)* Défi du mois : « Ce mois-ci, ouvre une bouteille d'une région jamais goûtée. »

### Épopée 10 : Connecteur Claude (P1)
Ajout de tools au connecteur MCP existant de Recettes :
- `list_cellar` (avec filtres), `add_bottles`, `remove_bottle`, `suggest_wine` (pour un plat, un repas du menu ou une occasion), `cellar_balance`.
- On peut alors demander dans n'importe quelle conversation Claude : « Qu'est-ce que j'ouvre ce soir ? », « On reçoit les parents samedi, prépare-moi le menu ET les vins de ma cave », « J'ai acheté ça (photo) : ajoute à ma cave ».

### Épopée 11 : Réglages et sécurité (P1)
- 11.1 Gérer les emplacements (zones, casiers, taille des grilles).
- 11.2 Profil d'équilibre cible (par défaut, calculé à partir de la consommation), modifiable.
- 11.3 Export CSV/JSON (sauvegarde, assurance) ; valeur totale de la cave (prix d'achat).
- 11.4 Thème sombre (la cave est sombre).

## 5. Écrans principaux (esquisse)

1. **Accueil** : « Ce soir : galettes jambon-œuf-fromage → 🍾 Cidre ? Ou dans ta cave : Saumur blanc 2022 (B1) » · 3 bouteilles à boire en priorité · gros boutons **📷 Ajouter** et **📷 Sortir**.
2. **Scan** : caméra plein écran → résultat → vérification → quantité et emplacement → OK.
3. **Ma cave** : liste et filtres, avec un bouton pour passer à la vue casier.
4. **Fiche vin** : étiquette en grand, infos, garde, accords, historique, notes.
5. **Explorer** : équilibre, carte, coups de cœur, journal, statistiques.
6. **Achats** : liste générée, wishlist, mode « en magasin ».

Navigation du bas : Accueil · Cave · 📷 (bouton central) · Explorer · Achats.

## 6. Périmètre du MVP (v1)

Épopées 1, 2 (2.1–2.5), 3 (3.1–3.6), 4 (4.1–4.7, avec une vue casier simple : grille cliquable), 5 (5.1–5.2), 7 (7.1–7.2) et 11.1 (définir ses casiers).

C'est terminé quand :
- ajouter une bouteille par photo prend moins de 10 secondes et le vin est reconnu correctement dans plus de 90 % des cas ;
- la sortir (photo, liste ou case du casier) prend 2 tapotements ;
- la liste reflète la cave réelle sur les deux téléphones, et chaque bouteille a sa case ;
- l'accueil propose chaque soir une bouteille de la cave adaptée au menu Recettes.

## 7. Exigences non fonctionnelles

- Résultat du scan en moins de 5 s en 4G ; ouverture de la liste instantanée (cache).
- Lisible dans une cave sombre : contraste fort, gros boutons (≥ 48 px), thème sombre.
- Données privées au foyer (RLS) ; photos dans un bucket privé.
- Coût : un scan correspond à un appel Claude vision. Pour une cave de 200 bouteilles, l'inventaire initial coûte quelques euros, puis c'est négligeable.

## 8. Jalons

1. **M0 – Socle** : dépôt, squelette PWA, branchement au Supabase de Recettes, tables `cellar_*`, déploiement GitHub Pages.
2. **M1 – Casiers et scan** : définition des casiers (grille), Edge Function `scan-label`, écran de vérification, choix de la case, doublons, enrichissement (garde, accords).
3. **M2 – Liste et sortie** : liste, recherche et filtres, fiche vin, vue casier, sortie par photo, liste ou case, hors ligne.
4. **M3 – Accords et mémoire** : « Ce soir on mange… » avec le menu Recettes, notes et coups de cœur. → **MVP**, puis inventaire de la cave (moins de 50 bouteilles, environ 15 minutes).
5. **M4 – Garde, équilibre et achats** : frise et alertes de garde, tableau d'équilibre, comparaisons avec la consommation et les repas, liste d'achats, mode « en magasin ».
6. **M5 – Connecteur Claude** : tools cave dans le MCP de Recettes, plus le badge « dans ta cave » dans Recettes (5.3).
7. **M6 – Ludique** : roulette, carte de France, badges, dégustation à l'aveugle, bilan annuel, vue casier animée.
8. **Plus tard** : mode rafale, plusieurs bouteilles par photo, factures (utiles seulement si la cave grossit).

## 9. Décisions (2026-11-29)

1. **Type d'app** : PWA séparée, branchée sur le **même projet Supabase que Recettes** (mêmes comptes, même foyer, même clé Claude, même connecteur MCP).
2. **Taille** : moins de 50 bouteilles. Le scan une par une suffit ; le mode rafale et les imports groupés passent en P2.
3. **Rangement** : casiers avec positions (grille). L'emplacement fait partie du MVP.
4. **Après le MVP, tout intéresse** : équilibre et achats, garde/apogée, ludique, connecteur Claude (ordre ci-dessus).
5. **Utilisateur** : moi seul (le foyer Recettes sert juste de conteneur, pas d'écran de partage).
6. **Pas de prix** : ni prix d'achat ni valeur de la cave (on retire 6.1 « gamme de prix », 11.3 « valeur »).
7. **Vin uniquement** : pas de spiritueux, bières ni cidres en stock (un cidre peut rester une *suggestion* d'accord).
8. **Nom** : Ma Cave. Adresse : https://eriiicoinen.github.io/cave/
9. **5 casiers** ; taille réglable casier par casier dans Réglages.
10. **Données** : tables `cellar_racks`, `cellar_wines`, `cellar_bottles` (une ligne par bouteille physique, avec sa case), `cellar_movements` (entrées, sorties, dégustation). Migration dans le dépôt `recettes`.

## 11. État de la livraison (2026-11-29)

| Épopée | Livré | Écarts / remarques |
|---|---|---|
| 1 Compte & synchro | Connexion partagée avec Recettes, temps réel, consultation hors ligne, **sorties hors ligne mises en file** | — |
| 2 Entrées | Scan d'étiquette (Claude vision), fiche vérifiable avec champs « estimé », doublons, quantité, choix des cases, saisie manuelle, photo d'étiquette gardée | Mode rafale, multi-bouteilles, facture : non faits (P2, cave < 50) ; ajout via Claude : oui (connecteur) |
| 3 Sorties | Par photo, liste, case du casier ; motif ; repas du jour proposé ; annuler ; dernière bouteille → à racheter ; note juste après | Rappel « le lendemain » : carte sur l'accueil pendant 7 jours (pas de notification push) |
| 4 Cave | Liste (recherche, filtres, tris, pastille de garde), vue casiers (filtre qui estompe), fiche vin, déplacer, réserver, « à ranger » | — |
| 5 Accords | « Ce soir » avec le menu Recettes, achat conseillé, « que cuisiner avec ce vin » (carnet + idées), rappels de service sur l'accueil, repas avec invités (+ réserver les bouteilles), **badge « ✓ Dans ta cave » dans Recettes** | Rappels : dans l'app, pas en push |
| 6 Équilibre & achats | Tableau couleurs/autonomie, régions, horizons, alertes de saison, analyse du sommelier (cave + bu + menus), liste d'achats (envies, à racheter, équilibre, conseils), partage, mode « en magasin » | Pas de prix (décision) ; foire aux vins : non faite |
| 7 Mémoire | Notes, coups de cœur (galerie + partage), journal, vins goûtés ailleurs | — |
| 8 Garde | Pastilles, frise de garde avec embouteillages, « à boire en priorité » sur l'accueil | Alerte mensuelle push : non (affichage dans l'app) |
| 9 Ludique | Roulette (pondérée, secouer = relancer sur Android), Tour de France, 12 badges, défi du mois, dégustation à l'aveugle, bilan de l'année | Classement du foyer : score personnel (utilisateur seul) |
| 10 Connecteur Claude | `list_cellar`, `add_bottles`, `remove_bottle`, `cellar_journal` dans le connecteur Recettes existant | Claude choisit lui-même le vin à partir de l'inventaire |
| 11 Réglages | Casiers, thème auto/clair/sombre, export CSV et JSON | — |

**Technique** : fonction Supabase `cellar` (scan, accords, cuisine, équilibre, invités) sur Claude Haiku 5.5 (accords, cuisine, équilibre, invités ; secret `CELLAR_MODEL`) et Claude Sonnet 5.5 pour le scan d’étiquette (secret `CELLAR_SCAN_MODEL`), migrations `…_cellar.sql` et `…_cellar_more.sql` (dépôt `recettes`). Mode démo local : `npm run dev` puis `/?demo`.
