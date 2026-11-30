# Avancement

## Fait
- Phase 0 : outillage (Vite, React, TS strict, ESLint, Vitest, Playwright).
- Phase 1 : démarrage inline, fond d'écran vivant (île procédurale, jour/nuit et lune réels, météo, phare, lucioles, créatures), notification de Pip, gestionnaire de fenêtres, barre des tâches, lanceur, mode téléphone, Réglages.
- Phase 2 : système de fichiers virtuel (fichiers cachés, dossier verrouillé, croquis utilisateur), Fichiers (puzzle de réparation, mot de passe), Notes (carnets riches, croquis, liens), Terminal (commandes, cachées, complétion, historique), Croquis (pinceaux, annuler/rétablir, PNG), Courrier (16 mails + corbeille, pièces jointes), Visionneuse.

## Reste à faire
- Phases 3 à 8.

## Problèmes connus
- Les applis non terminées sont masquées (`READY` dans `src/os/apps.tsx`).
- Le problème d'échecs de Pip (`src/chess/pipPuzzle.ts`) est provisoire jusqu'à la génération en phase 3.
