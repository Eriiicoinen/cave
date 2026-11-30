# Bug d'affichage — page Accueil sur mobile

Capture : `bug-accueil-mobile.png` (Android, Chrome, ~412 px de large, https://eriiicoinen.github.io/cave/#/accueil)

## Ce qu'on voit
1. **Le contenu ne prend qu'environ 70 % de la largeur** : toutes les cartes s'arrêtent bien avant le bord droit, avec une grande bande vide à droite.
2. **La pastille du plat dans « Ce midi » déborde de sa carte** : « Poulet au four en une plaque (cuisses, pommes de terre, carottes, oignons) » tient sur une seule ligne et sort de l'écran à droite.

## Piste probable
La pastille ne passe pas à la ligne (`white-space: nowrap` ou équivalent). Elle élargit donc la page au-delà de l'écran, et le navigateur dézoome toute la mise en page, d'où le contenu qui paraît rétréci.

## Attendu
- La pastille passe à la ligne, ou se coupe avec « … », et reste dans sa carte.
- Pas de défilement horizontal : la page occupe toute la largeur de l'écran.
- Vérifier aussi les autres pastilles et puces de l'app (Semaine, Explorer…) avec des noms de plats longs.

(Le bouton vert « < » à gauche est le geste retour d'Android, pas un bug de l'app.)
