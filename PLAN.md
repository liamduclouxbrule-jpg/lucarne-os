# Lucarne OS — plan

## Architecture
- `index.html` : écran de démarrage inline (aucun écran blanc avant le JS), polices préchargées.
- `src/styles/tokens.css` : **tous** les design tokens (couleurs jour/nuit, espacements, rayons, ombres, durées).
- `src/os/` : shell (store Zustand persistant, gestionnaire de fenêtres, barre des tâches, lanceur, zone de notification, notifications, sons, temps réel/jour-nuit/lune, secrets, mode téléphone).
- `src/world/` : génération procédurale de l'île (bruit à graine fixe) partagée par le fond d'écran et la Carte, créatures (génome → SVG).
- `src/wallpaper/` : rendu canvas du fond d'écran vivant (couches mises en cache, créatures, météo, cycle jour/nuit).
- `src/content/` : histoire (mails, notes, système de fichiers virtuel, textes des créatures).
- `src/apps/<app>/` : une appli par dossier, chargée à la demande (`React.lazy`).
- `src/chess/` : moteur d'échecs maison (0x88, Zobrist, alpha-bêta…), Web Worker, SAN/PGN.
- `api/chat.ts` : fonction serverless Vercel (Pip en ligne, streaming SSE).
- `scripts/` : génération des problèmes d'échecs, données du Making-of.

## Phases
| # | Contenu | Critère de sortie |
|---|---|---|
| 0 | Outillage (Vite, TS strict, ESLint, Vitest, Playwright) | `npm run check` vert |
| 1 | Démarrage, bureau, fond vivant, notif Pip, fenêtres | revue visuelle jour/nuit desktop+mobile |
| 2 | VFS, Fichiers, Notes, Terminal, Croquis, Courrier | tests VFS + terminal |
| 3 | Moteur d'échecs (perft), UI, problèmes, parties célèbres | perft 1-5 + Kiwipete + pos. 3 |
| 4 | Créatures, Bestiaire, Tier list, Carte | tests encodage URL ; revue visuelle |
| 5 | Pip : serverless, streaming, actions, hors-ligne | tests parseur d'actions |
| 6 | Radio, histoire, 12 secrets, finale | tests secrets ; revue visuelle |
| 7 | Téléphone, perf, a11y, finitions | bundle < 200 Ko gz ; revue visuelle |
| 8 | Making-of, README, vérification finale | tout vert |

## Énigme principale
Mot de passe du dossier `Veilleur/` = **NOCTURNE**, en trois fragments :
1. `NOC` — problème d'échecs de Pip caché dans la note « Pip et moi » (secret 5) ;
2. `TU` — fichier corrompu `releve_17.dat` réparé (puzzle de tuiles, secret 7) ;
3. `RNE` — morse sur la fréquence cachée 106,6 MHz de Radio Velune (secret 8), table morse dans les notes.
Le mail du jour J-3 donne l'ordre : « l'échiquier, le relevé, la radio ».
