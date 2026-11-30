# Décisions (une ligne chacune)

- Projet dans un dossier `lucarne/` à la racine du dépôt ; Vite 8 + React 19 + TS strict + Zustand 5 (versions courantes du registre).
- Polices : Fraunces (titres) et Atkinson Hyperlegible (texte), OFL, fichiers woff2 latin copiés dans `public/fonts` (aucun CDN) ; le terminal utilise la police monospace du système (pas de 3e police).
- `@playwright/test` épinglé en 1.63.0 pour correspondre au Chromium préinstallé.
- `tsx` ajouté en dev pour exécuter les scripts TypeScript hors ligne (génération des problèmes, Making-of).
- Le fond d'écran est une vue de profil de l'île (plus spectaculaire) ; la Carte est la vue de dessus du même champ de hauteur (une coupe du relief alimente la silhouette du fond).
- Paramètre d'URL `?heure=HH:MM` pour simuler l'heure (tests, captures, curieux) ; sinon heure réelle du visiteur.
- Moteur : représentation 0x88 (simple, rapide en JS) ; recherche PVS + fenêtres d'aspiration + LMR en plus des techniques demandées, pour la force à temps égal.
- Tables pièce-case de type « PeSTO » (valeurs publiques de la communauté) + structure de pions, paire de fous, colonnes ouvertes, bouclier du roi, « mop-up » en finale.
- Problèmes : positions tirées de parties d'entraînement bruitées du moteur contre lui-même ; vérification exacte par un solveur sans élagage (pas de mat plus court, clé unique ET suite unique le long de la ligne principale) ; le test Vitest refait la vérification complète.
- Dans les problèmes, tout coup qui maintient un mat forcé dans le nombre de coups restant est accepté (vérifié par le solveur exact).
- Un second worker d'analyse alimente la barre d'évaluation ; un worker occupé est redémarré pour annuler (la recherche est synchrone).
- Niveaux : Débutant = profondeur 2 + bruit fort (±140 cp) ; Club = profondeur 3 bruitée ou recherche 0,7 s ; Expert = 2,5 s d'approfondissement itératif.
- Tier list : glisser-déposer maison par événements pointeur (souris et tactile) + alternative « toucher puis toucher un rang » et raccourcis clavier S/A/B/C/D ; état encodé dans l'ancre `#tl=` (indices base 36), ouvert automatiquement au démarrage.
- Carte : rendu 420×420 par tranches (aucun gel de l'interface), mis en cache ; l'îlot caché est recouvert d'une texture de mer copiée à côté tant que les coordonnées ne sont pas saisies.
- En thème sombre, les créatures sont posées sur un disque « papier » pour garder le trait d'encre lisible.
