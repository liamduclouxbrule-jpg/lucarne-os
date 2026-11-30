# Avancement

## Fait
- Phase 0 : outillage (Vite, React, TS strict, ESLint, Vitest, Playwright).
- Phase 1 : démarrage inline, fond d'écran vivant (île procédurale, jour/nuit et lune réels, météo, phare, lucioles, créatures), notification de Pip, gestionnaire de fenêtres, barre des tâches, lanceur, mode téléphone, Réglages.
- Phase 2 : système de fichiers virtuel (fichiers cachés, dossier verrouillé, croquis utilisateur), Fichiers (puzzle de réparation, mot de passe), Notes (carnets riches, croquis, liens), Terminal (commandes, cachées, complétion, historique), Croquis (pinceaux, annuler/rétablir, PNG), Courrier (16 mails + corbeille, pièces jointes), Visionneuse.

- Phase 3 : moteur d'échecs maison (0x88, Zobrist, PVS alpha-bêta, approfondissement itératif, TT, quiescence, MVV-LVA, killers, historique, extension d'échec, coup nul, LMR, évaluation progressive), Web Worker, livre d'ouvertures, perft validés (initiale 1-5, Kiwipete 1-4, positions 3/4/5), interface (clic-clic, glisser-déposer, promotion, flèches, barre d'évaluation, PGN), 87 problèmes générés et vérifiés exactement, 3 parties célèbres commentées.

- Phase 4 : 40 créatures procédurales (génome → SVG animé), Bestiaire (fiches, filtres combinables, recherche, tri, fiche verrouillée « ??? »), Tier list (glisser-déposer souris et tactile, sélection au toucher/clavier, partage par URL, export PNG), Carte procédurale (aquarelle, relief, brouillard de guerre lié aux notes lues, panneau des espèces, « Aller à », îlot caché).

- Phase 5 : Pip (fenêtre de chat, streaming, fonction serverless `api/chat.ts`, actions sur l'OS, indices progressifs, mode hors ligne scripté, limite quotidienne, secret de la bonne question).

- Phase 6 : Radio Velune (musique générative selon l'heure et la météo, 4 stations, visualiseur, fréquence cachée 106,6 MHz en morse), histoire complète, 12 secrets fonctionnels, finale (le Veilleur se lève derrière l'île, aveu de Pip, fiche n° 41, lettre).

- Phase 7 : mode téléphone peaufiné (gestes, Konami tactile, retour), accessibilité (rôles ARIA, tailles de police, navigation clavier), éclairage nocturne, Lighthouse mobile : performance 96, accessibilité 95, bonnes pratiques 96 ; bundle initial ≈ 113 Ko gzip (JS + CSS).

## Reste à faire
- Phase 8 : Making-of, README, vérification finale.

## Problèmes connus
- Les applis non terminées sont masquées (`READY` dans `src/os/apps.tsx`).
