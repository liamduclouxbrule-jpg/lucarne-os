# Décisions (une ligne chacune)

- Projet dans un dossier `lucarne/` à la racine du dépôt ; Vite 8 + React 19 + TS strict + Zustand 5 (versions courantes du registre).
- Polices : Fraunces (titres) et Atkinson Hyperlegible (texte), OFL, fichiers woff2 latin copiés dans `public/fonts` (aucun CDN) ; le terminal utilise la police monospace du système (pas de 3e police).
- `@playwright/test` épinglé en 1.63.0 pour correspondre au Chromium préinstallé.
- `tsx` ajouté en dev pour exécuter les scripts TypeScript hors ligne (génération des problèmes, Making-of).
- Le fond d'écran est une vue de profil de l'île (plus spectaculaire) ; la Carte est la vue de dessus du même champ de hauteur (une coupe du relief alimente la silhouette du fond).
- Paramètre d'URL `?heure=HH:MM` pour simuler l'heure (tests, captures, curieux) ; sinon heure réelle du visiteur.
