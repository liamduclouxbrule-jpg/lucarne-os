# Lucarne OS — l’ordinateur d’Iris

Un faux système d’exploitation dans le navigateur, qui cache un monde : le bureau d’**Iris Morel**, naturaliste de l’archipel imaginaire de **Velune**. Iris n’est pas là ; son assistant **Mochi** vous invite à fouiller ses mails, ses carnets et ses fichiers… jusqu’au mystère du **Veilleur**.

**En ligne : https://lucarne-os-five.vercel.app**

- **Couche 0** — démarrage en 2,3 s, fond d’écran vivant (île procédurale, jour/nuit et lune réels, météo, créatures).
- **Couche 1** — vraies fenêtres (déplacer, redimensionner, ancrer, Alt+J), barre des tâches, lanceur, mode téléphone.
- **Couche 2** — un moteur d’échecs écrit à la main, un chatbot qui joue un personnage, une histoire en mails et en notes.
- **Couche 3** — 12 secrets (compteur discret à partir du premier).
- **Couche 4** — la finale, puis l’appli **Making-of**.

Tout le contenu (créatures, icônes, île, musique, sons, problèmes d’échecs) est généré par le code. Polices libres (OFL) auto-hébergées. Aucun traceur, aucun cookie.

![Bureau de jour](docs/screenshots/desktop-jour.png)

| Nuit | Téléphone | Finale |
|---|---|---|
| ![Nuit](docs/screenshots/desktop-nuit.png) | ![Téléphone](docs/screenshots/mobile-jour.png) | ![Finale](docs/screenshots/phase6-finale.png) |

## Lancer en local (3 étapes)

```bash
npm install
```

```bash
npm run dev
```

Ouvrir http://localhost:5173. Astuce : `?heure=23:30` simule l’heure (nuit, créatures nocturnes), `?boot=1` rejoue le démarrage.

Sans clé d’API, Mochi fonctionne en **mode hors ligne** (réponses scriptées) : tout le site est jouable.

## Déployer sur Vercel (4 étapes)

1. Pousser le dépôt sur GitHub, puis « Add New… → Project » sur Vercel et l’importer (préréglage **Vite** détecté ; `vercel.json` fournit la commande de build et le dossier `dist`).
2. *(Facultatif, pour Mochi en ligne)* Dans **Settings → Environment Variables**, ajouter `ANTHROPIC_API_KEY` (votre clé Anthropic).
3. *(Facultatif)* Ajouter `CLAUDE_MODEL` pour choisir le modèle de Mochi (par défaut `claude-haiku-5-5`).
4. Déployer. La fonction `api/chat.ts` (runtime Node.js) est déployée automatiquement ; la clé n’est jamais envoyée au navigateur.

| Variable | Rôle | Défaut |
|---|---|---|
| `ANTHROPIC_API_KEY` | Active Mochi en ligne (côté serveur uniquement) | absente → mode hors ligne |
| `CLAUDE_MODEL` | Modèle utilisé par Mochi | `claude-haiku-5-5` |

Garde-fous de coût : 400 jetons max par réponse, 12 derniers messages, 30 messages par visiteur et par jour.

## Scripts

| Commande | Effet |
|---|---|
| `npm run check` | typecheck + lint + tests Vitest (perft, problèmes, VFS, terminal, tier list, secrets…) |
| `npm run build` | génère les données du Making-of (`git log`, statistiques) puis construit le site |
| `npm run test:e2e` | Playwright sur desktop 1440×900 et mobile 390×844 (après `npm run build`) |
| `npm run gen:puzzles -- <graine> <nombre>` | génère et vérifie de nouveaux problèmes d’échecs (`scripts/merge-puzzles.ts` pour fusionner) |

## Architecture

```
index.html            écran de démarrage inline (aucun écran blanc)
src/styles/tokens.css tous les design tokens (couleurs jour/nuit, espacements, rayons, ombres, durées)
src/os/               shell : fenêtres, barre des tâches, lanceur, notifications, secrets, téléphone, temps réel
src/world/            île procédurale (graine fixe) et génome des créatures (SVG)
src/wallpaper/        fond d'écran canvas (couches en cache, météo, créatures, phare, finale)
src/content/          histoire : mails, notes, système de fichiers virtuel, bestiaire
src/chess/            moteur d'échecs maison (0x88, Zobrist, PVS…), worker, problèmes, parties célèbres
src/apps/<appli>/     une appli par dossier, chargée à la demande
api/chat.ts           Mochi en ligne (fonction serverless Vercel)
```

Voir `PLAN.md`, `DECISIONS.md` et `PROGRESS.md`. Le prompt d’origine est dans `docs/PROMPT_LUCARNE.md`.

## Indices (sans divulgâcher)

Demandez à Mochi. Il donne des indices progressifs… mais jamais la solution.
