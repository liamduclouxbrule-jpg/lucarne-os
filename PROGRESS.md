# Avancement — Terminé

## Fait
- Phase 0 : outillage (Vite 8, React 19, TS strict, Zustand, ESLint, Vitest, Playwright).
- Phase 1 : démarrage inline (2,3 s, passable, une seule fois), fond d'écran vivant (île procédurale, jour/nuit et lune réels, météo, phare, lucioles, créatures), notification de Pip, gestionnaire de fenêtres, barre des tâches, lanceur, Réglages.
- Phase 2 : système de fichiers virtuel, Fichiers (fichiers cachés, puzzle de réparation, mot de passe), Notes, Terminal, Croquis, Courrier (16 mails + corbeille), Visionneuse.
- Phase 3 : moteur d'échecs maison (perft validés), Web Worker, interface complète, 87 problèmes vérifiés, 3 parties célèbres commentées.
- Phase 4 : 40 créatures procédurales, Bestiaire, Tier list (partage URL, export PNG), Carte procédurale (brouillard, îlot caché).
- Phase 5 : Pip (serverless Anthropic en streaming, actions sur l'OS, indices progressifs, mode hors ligne).
- Phase 6 : Radio Velune (musique générative, morse caché), 12 secrets, finale du Veilleur.
- Phase 7 : mode téléphone, accessibilité, performance.
- Phase 8 : Making-of (chronologie git, statistiques, décisions, prompt, réflexion du moteur en direct), README.

## Vérification finale
- `npm run check` : typecheck, lint, 155 tests Vitest — vert.
- Playwright : 29 scénarios (desktop 1440×900 et mobile 390×844), aucune erreur console — vert.
- Bundle initial : ≈ 106 Ko gzip (JS) + 6,5 Ko (CSS).
- Lighthouse mobile : performance 96, accessibilité 100, bonnes pratiques 100, SEO 91.

## Limites connues
- Bonus non réalisés : Arène, version anglaise, appareil photo.
- La limite de 30 messages/jour de Pip est approximative côté serveur (mémoire de l'instance, sans base de données) ; le compteur côté client complète.
- Pip en ligne n'a pas été testé avec une vraie clé dans cet environnement (le mode hors ligne, lui, est couvert par les tests).
- Sur Vercel, le dépôt est cloné sans historique : la chronologie du Making-of provient du fichier `src/generated/makingof.json` versionné, régénéré à chaque build local.
- La Lumelle (secret 4) n'apparaît qu'entre 22 h et 5 h, heure réelle (ou via `?heure=23:00`).
