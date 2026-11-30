# Projet « Lucarne » : un faux OS qui cache un monde

## Ta mission

Tu vas concevoir, coder, tester et préparer au déploiement, **en totale autonomie**, un site web vitrine de ce que Claude Code sait faire.

Le critère de réussite est double :
1. **N'importe qui** qui ouvre le lien (sur ordinateur OU sur téléphone) doit penser « ah oui, quand même » **en moins de 5 secondes**.
2. Les visiteurs curieux doivent découvrir **des couches de plus en plus profondes** : des applis qui marchent vraiment, puis une histoire, puis des secrets, puis les coulisses.

**Ne me pose aucune question.** Quand un choix se présente, prends la meilleure décision possible, note-la en une ligne dans `DECISIONS.md` et continue. Si une fonctionnalité s'avère trop lourde, réduis son périmètre intelligemment plutôt que de livrer quelque chose de cassé. Une fonctionnalité absente vaut mieux qu'une fonctionnalité bancale visible.

---

## 1. Le concept

Le site est le **bureau d'ordinateur d'Iris Morel**, une naturaliste qui étudie la faune de **Velune**, un archipel imaginaire. Son ordinateur tourne sous **Lucarne OS**, un système d'exploitation fictif (design 100 % original, ni clone de Windows ni de macOS).

Iris n'est pas là. Son assistant, **Pip**, accueille le visiteur et lui propose de jeter un œil. En fouillant ses applis, ses mails, ses notes et ses fichiers, on découvre peu à peu Velune, ses créatures et un mystère.

### Trame narrative (à enrichir librement, en gardant ce squelette)

- Iris catalogue les créatures de Velune depuis trois ans. Son bestiaire compte une quarantaine d'espèces.
- Ses derniers mails et ses dernières notes évoquent une créature jamais observée qu'elle appelle **le Veilleur** : des traces, des sons la nuit, des anomalies dans ses relevés.
- Le bestiaire contient une fiche verrouillée « ??? ». Le dossier `Veilleur/` est protégé par un mot de passe.
- Les indices sont dispersés entre les applis (une note, un problème d'échecs, une fréquence radio, un fichier corrompu, la corbeille…). Réunis, ils donnent le mot de passe.
- **Finale** : le Veilleur apparaît enfin sur l'île du fond d'écran, et l'on comprend que Pip, l'assistant, *était* le Veilleur depuis le début : une créature curieuse qui s'est glissée dans l'ordinateur d'Iris pour l'observer à son tour. Ton chaleureux et poétique, jamais angoissant.
- Le ton général : émerveillement, humour léger, mystère doux. Le site s'adresse à tout public.

---

## 2. L'expérience par couches (le cœur du projet)

### Couche 0 : les 5 premières secondes (doit être irréprochable)
- Séquence de démarrage stylée de **2,5 s maximum**, qu'on peut passer d'un clic ou d'une touche, et qui n'est rejouée qu'à la première visite.
- Le bureau apparaît. **Le fond d'écran est vivant** : une vue de l'île de Velune animée en temps réel (canvas), avec des créatures qui se déplacent, de l'eau, des nuages et une météo procédurale.
- **Cycle jour/nuit synchronisé sur l'heure réelle du visiteur** : s'il est 23 h chez lui, il fait nuit sur Velune, avec étoiles, lucioles et créatures nocturnes. La phase de lune correspond à la vraie phase lunaire du jour.
- Après environ 2 s, une notification de Pip glisse à l'écran : « Iris n'est pas là… Tu veux jeter un œil ? »
- Tout doit être fluide (60 fps), net et beau dès la première image. Aucun écran blanc, aucun saut de mise en page.

### Couche 1 : on clique, et ça marche vraiment (30 s à 5 min)
De vraies fenêtres qu'on peut déplacer, redimensionner, réduire, agrandir, empiler et ancrer à gauche ou à droite, avec une barre des tâches, un menu de lancement et une horloge. Chaque appli (section 3) fonctionne pour de vrai.

### Couche 2 : la profondeur (5 à 30 min)
Un moteur d'échecs vraiment fort, un chatbot qui joue un personnage, l'histoire qui se dévoile dans les mails et les notes, et des liens entre applis (une pièce jointe de mail s'ouvre dans la bonne appli, une note mène à un lieu sur la carte…).

### Couche 3 : les secrets (pour les fouineurs)
Un terminal avec des commandes cachées, des fichiers cachés, des énigmes, des choses visibles seulement la nuit… Un compteur discret **« Secrets : n/12 »** apparaît dans la zone de notification **après la découverte du premier secret** (jamais avant).

### Couche 4 : la finale et le making-of
La finale du Veilleur, puis le déverrouillage de l'appli **Making-of**, qui montre comment le site a été construit.

---

## 3. Les applications

Chaque appli est chargée à la demande (lazy-loading) et a une icône originale en SVG.

### 3.1 Le socle : gestionnaire de fenêtres
- Ouvrir, fermer, déplacer, redimensionner, réduire, agrandir, ancrer par glisser vers un bord, mettre au premier plan, gérer les instances multiples quand c'est pertinent.
- Barre des tâches, menu de lancement avec recherche, zone de notification (horloge, météo de Velune, volume, compteur de secrets).
- Raccourcis clavier (Échap, Alt+Tab ou équivalent maison, etc.).
- Système de fichiers virtuel (dossiers, fichiers texte, images, fichiers spéciaux) défini en données et partagé par toutes les applis.
- Persistance dans `localStorage`, avec une clé versionnée : fenêtres ouvertes, secrets trouvés, réglages, dessins. Prévois une option « Réinitialiser l'ordinateur d'Iris ».

### 3.2 Carte de Velune
- Une île **procédurale à graine fixe** (même île pour tout le monde), dessinée sur canvas : relief, côtes, forêts, récifs, falaises, marais.
- Un **brouillard de guerre** qui se lève au fil des notes d'Iris lues. Un clic sur une zone affiche les créatures qui y vivent.
- Une zone cachée se révèle grâce à des coordonnées trouvées dans un fichier (c'est un secret).

### 3.3 Bestiaire + Tier list
- Environ **40 créatures originales**, chacune **générée de façon procédurale en SVG à partir d'une graine** (forme du corps, yeux, membres, motifs, palette), avec une petite animation au repos.
- Fiche par créature : nom inventé, description écrite par Iris, habitat, rareté, régime, taille, activité (diurne, nocturne ou crépusculaire), date de première observation.
- Les créatures du fond d'écran sont les mêmes que celles du bestiaire, et **les nocturnes n'apparaissent que la nuit (heure réelle)**.
- **Tier list** : glisser-déposer S/A/B/C/D, filtres combinables (habitat, rareté, activité, taille), recherche, tri, **partage par URL** (état encodé dans le hash) et **export PNG** du classement.

### 3.4 Échecs (la pièce maîtresse technique)
**Moteur écrit entièrement par toi en TypeScript** (pas de Stockfish ni de bibliothèque d'échecs), exécuté dans un **Web Worker** :
- Toutes les règles : roque, prise en passant, promotion au choix, pat, règle des 50 coups, triple répétition, matériel insuffisant.
- Recherche negamax alpha-bêta avec approfondissement itératif, table de transposition (hachage de Zobrist), recherche de quiescence, tri des coups (MVV-LVA, coups killer, heuristique d'historique), extension d'échec, null-move pruning.
- Évaluation progressive (milieu de partie vers finale) avec tables pièce-case, structure de pions et sécurité du roi.
- Un petit livre d'ouvertures maison.
- **Tests perft obligatoires** depuis la position initiale : 20 / 400 / 8 902 / 197 281 / 4 865 609 (profondeurs 1 à 5), plus au moins deux positions de référence connues (dont « Kiwipete »).
- Niveaux : **Débutant** (profondeur limitée et bruit), **Club**, **Expert** (2 à 3 s par coup, qui doit battre un joueur amateur correct).

Interface :
- Glisser-déposer et clic-clic, coups légaux en surbrillance, dernier coup marqué, animations fluides, sons synthétisés (Web Audio).
- Retournement de l'échiquier, annulation de coup, export PGN, **barre d'évaluation** et option « montrer ce que pense le moteur » (variante principale en flèches).
- **Problème du jour** : au moins 60 problèmes (mats en 2 et 3) **générés hors ligne par un script** (`scripts/gen-puzzles.ts`) qui utilise ton moteur et **ne garde que les positions à solution unique vérifiée**. La rotation se fait selon la date.
- **Parties célèbres** : quelques parties historiques du domaine public (par exemple l'Immortelle de 1851 et la partie de l'Opéra de 1858), rejouées en animation et commentées. Valide chaque coup avec ton moteur.
- Intégration à l'histoire : Iris jouait contre Pip. Un problème d'échecs spécial caché dans ses notes donne un fragment du mot de passe.

### 3.5 Pip : l'assistant (le chatbot)
- Une fenêtre de chat élégante avec réponses en streaming. Pip a une vraie personnalité : curieux, malicieux, bienveillant, un peu mystérieux.
- Côté serveur : **une seule fonction serverless** (`api/chat.ts`, compatible Vercel) qui appelle l'API Anthropic. La clé est lue dans la variable d'environnement `ANTHROPIC_API_KEY` et le modèle dans `CLAUDE_MODEL` (par défaut `claude-haiku-5-5`). **La clé ne doit jamais apparaître dans le code client.**
- Garde-fous de coût : `max_tokens` d'environ 400, historique tronqué, limite simple d'environ 30 messages par visiteur et par jour, refus poli au-delà.
- Le prompt système de Pip contient le lore de Velune, la liste des applis et l'état d'avancement du visiteur (secrets trouvés, envoyés par le client).
- **Pip agit sur l'OS** : il peut émettre des actions structurées (par exemple un bloc `<action type="open" app="chess"/>`) que le client interprète pour ouvrir une appli ou une fenêtre précise, ou mettre en évidence une icône.
- Pip donne des **indices progressifs** sur les secrets, mais ne révèle jamais une solution directement. Il ne révèle sa vraie nature qu'après la finale, ou si on lui pose LA bonne question (c'est un secret).
- **Mode hors ligne** : si l'API n'est pas configurée ou ne répond pas, Pip bascule sur un moteur de réponses scriptées crédible (mots-clés et arbre de dialogue), sans message d'erreur visible.

### 3.6 Courrier
- Environ 15 mails datés qui racontent l'histoire : échanges d'Iris avec une collègue, un éditeur, sa sœur, et des alertes automatiques de ses capteurs.
- Les pièces jointes s'ouvrent dans la bonne appli (image vers la visionneuse, position d'échecs vers Échecs, coordonnées vers la Carte).
- La corbeille contient un mail supprimé important (c'est un secret).

### 3.7 Fichiers + Notes
- Un explorateur du système de fichiers virtuel : arborescence, vue en icônes ou en liste, aperçu, fichiers cachés (affichables via une option ou via `ls -a`).
- Une appli Notes : les carnets d'Iris (texte riche simple, croquis SVG intégrés).
- Un fichier corrompu (`releve_17.dat`) qu'il faut « réparer » via un mini-puzzle pour obtenir un fragment.
- Le dossier `Veilleur/` est verrouillé par mot de passe.

### 3.8 Terminal
- Commandes : `help`, `ls` (avec `-a`), `cd`, `cat`, `open <appli>`, `whoami`, `date`, `clear`, `history`, `lucarne` (fiche système stylée en ASCII), avec autocomplétion par Tab et historique par flèches.
- Commandes cachées non listées dans `help` : `sudo` (Pip réagit avec humour), quelques autres à inventer. Au moins une sert à un secret.

### 3.9 Croquis (dessin)
Pinceaux, gomme, couleurs, épaisseur, annuler/rétablir, sauvegarde dans le système de fichiers virtuel et téléchargement en PNG. Les croquis d'Iris sont présents dans le dossier Images.

### 3.10 Radio Velune
- **Musique générative en Web Audio** (aucun fichier audio) dont l'ambiance dépend de l'heure et de la météo de Velune, avec un visualiseur.
- Un cadran de fréquences. Une fréquence cachée diffuse un message en morse qui donne un fragment du mot de passe (c'est un secret).

### 3.11 Making-of (cachée, déverrouillée par la finale)
- La chronologie de la construction (générée à partir du `git log` au moment du build), des statistiques réelles (fichiers, lignes, commits, tests) et les décisions clés tirées de `DECISIONS.md`.
- Le prompt d'origine (ce fichier).
- Une **visualisation en direct de la réflexion du moteur d'échecs** (arbre de recherche simplifié, nœuds par seconde, variante principale).
- Ton honnête : c'est une vitrine de ce que Claude Code a produit en autonomie.

### Si le temps le permet (bonus, dans cet ordre)
1. **Arène** : combats de créatures au tour par tour contre une IA (stats tirées du bestiaire).
2. Version anglaise (i18n) accessible via les réglages.
3. Appareil photo : capture de l'île en PNG avec un cadre polaroïd.

---

## 4. Les 12 secrets

Le compteur affiche **n/12**. Chaque secret déclenche une petite récompense : animation, nouveau fond d'écran, réplique de Pip ou entrée débloquée.

1. Le **code Konami** sur le bureau.
2. Les **fichiers cachés** (`ls -a` ou l'option de l'explorateur).
3. Le **mail supprimé** dans la corbeille.
4. Voir une **créature nocturne rare** sur le fond d'écran (visible seulement entre 22 h et 5 h, heure réelle).
5. Résoudre le **problème d'échecs d'Iris** : fragment 1 du mot de passe.
6. **Battre Pip au niveau Expert** aux échecs.
7. **Réparer le fichier corrompu** : fragment 2.
8. Trouver la **fréquence cachée** de la radio (morse) : fragment 3.
9. Révéler la **zone cachée de la carte** grâce aux coordonnées.
10. Une **commande cachée** du terminal.
11. Poser à Pip **la bonne question** sur sa nature.
12. Ouvrir le **dossier `Veilleur/`** : déclenche la **finale**.

Les énigmes doivent être solubles par un humain curieux, sans connaissances spéciales. Pip guide si on le lui demande.

---

## 5. Le téléphone (critère éliminatoire)

La plupart des gens ouvriront le lien sur leur téléphone. Sur un écran étroit (moins de 768 px), Lucarne OS devient **un téléphone** : écran d'accueil avec la grille d'icônes sur l'île vivante, applis en plein écran, geste ou bouton retour, notifications de Pip. **Le contenu est le même** : toutes les applis, l'histoire et les secrets restent accessibles, avec des interactions tactiles soignées (glisser-déposer tactile aux échecs et dans la tier list). Le code Konami a un équivalent tactile.

---

## 6. Design

- **Identité forte et originale** : un OS qui ressemble au carnet d'une naturaliste qui vivrait en 2040. Papier, encre, brume, touches de couleur vive pour les créatures. Évite les templates génériques et le « look IA ».
- Des design tokens cohérents (couleurs, espacements, rayons, ombres, durées d'animation) dans un seul fichier.
- Deux polices sous licence libre, auto-hébergées : une pour les titres, une pour le texte.
- Un thème clair le jour et sombre la nuit, qui suit l'heure réelle, avec possibilité de forcer.
- Des micro-interactions partout (survol, ouverture de fenêtre, notifications) et des sons discrets synthétisés, avec un bouton pour couper le son, **désactivés par défaut** jusqu'à la première interaction.
- `prefers-reduced-motion` respecté. Contrastes suffisants. Navigation clavier possible dans l'OS.

---

## 7. Technique

- **Stack** : Vite + React + TypeScript (strict), Zustand pour l'état, Canvas 2D pour l'île et la carte, Web Workers pour le moteur d'échecs, Web Audio pour le son. Pas de framework CSS lourd. Aucune autre dépendance sans justification dans `DECISIONS.md`.
- **Performance** : le bundle initial (shell + bureau) doit faire moins de 200 Ko gzip. Les applis sont chargées à la demande. L'animation du fond d'écran se met en pause quand l'onglet est caché et s'adapte aux appareils faibles (moins de créatures, moins d'effets). Vise un score Lighthouse supérieur ou égal à 90 en performance sur mobile.
- **Tests** :
  - Vitest : perft du moteur d'échecs, unicité des problèmes, système de fichiers virtuel, analyseur du terminal, encodage de l'URL de la tier list, logique des secrets.
  - Playwright : démarrage, puis ouverture de chaque appli, sans aucune erreur dans la console, sur desktop (1440×900) et sur mobile (390×844).
- Lint et typecheck sans erreur.
- **Déploiement** : prêt pour Vercel (`vercel.json`, fonction `api/chat.ts`). Le site doit **fonctionner entièrement sans clé API** grâce au mode hors ligne de Pip.
- Aucun outil de tracking ou d'analytics, aucun cookie tiers.

---

## 8. Contenu et droits

- **Tout est original ou généré** : créatures, icônes, illustrations, musique, sons. Aucune image, police ou musique sous droits. Aucune imitation de logos ou de marques existants (Windows, macOS, etc.).
- Aucune personne réelle dans l'histoire. Les seules exceptions sont les noms des joueurs des parties d'échecs historiques.
- Pas de lorem ipsum, pas de « TODO » visible, pas de texte factice. Tout le contenu est rédigé en **français**, avec soin, dans la voix des personnages.

---

## 9. Méthode de travail autonome

**Au début de chaque session**, lis `PROGRESS.md` s'il existe et reprends là où tu t'étais arrêté. Le projet peut demander plusieurs sessions.

Travaille par **phases**. À la fin de chaque phase : les tests passent, tu fais un commit git avec un message clair et tu mets à jour `PROGRESS.md` (fait, reste à faire, problèmes connus).

| Phase | Contenu |
|---|---|
| 0 | `PLAN.md` détaillé, mise en place du projet, lint, typecheck, Vitest, Playwright |
| 1 | **Couche 0** : démarrage, bureau, fond d'écran vivant jour/nuit, notification de Pip, gestionnaire de fenêtres |
| 2 | Système de fichiers, Fichiers, Notes, Terminal, Croquis, Courrier |
| 3 | Moteur d'échecs (perft d'abord), interface Échecs, génération des problèmes, parties célèbres |
| 4 | Créatures procédurales, Bestiaire, Tier list, Carte |
| 5 | Pip : fonction serverless, streaming, actions sur l'OS, mode hors ligne |
| 6 | Radio, histoire complète, 12 secrets, finale |
| 7 | Mode téléphone, performance, accessibilité, finitions |
| 8 | Making-of, README (lancement local, variables d'environnement, déploiement Vercel), vérification finale |

**Revue visuelle obligatoire** à la fin des phases 1, 4, 6 et 7 :
1. Prends des captures d'écran avec Playwright en desktop (1440×900) et en mobile (390×844), de jour et de nuit (simule l'heure).
2. **Regarde-les vraiment** et critique-les comme le ferait un directeur artistique exigeant : alignements, hiérarchie, cohérence, charme, effet « waouh ».
3. Corrige, puis reprends des captures. Garde les meilleures dans `docs/screenshots/` (elles serviront au Making-of et au README).

**Ordre de priorité si tu dois couper** : la couche 0 et le mode téléphone d'abord, puis Échecs, Pip et Bestiaire/Tier list, puis l'histoire et les secrets, puis le reste. Ne laisse jamais une appli à moitié finie accessible : masque-la plutôt.

---

## 10. Définition de « terminé »

- [ ] Ouvrir le site sur desktop et sur téléphone provoque un effet « ah oui, quand même » en moins de 5 s.
- [ ] Le jour/nuit suit l'heure réelle, et les créatures nocturnes n'apparaissent que la nuit.
- [ ] Toutes les applis de la section 3 fonctionnent, sur desktop comme sur mobile.
- [ ] Les tests perft passent, et le niveau Expert joue de façon convaincante.
- [ ] Au moins 60 problèmes d'échecs, tous vérifiés à solution unique.
- [ ] Les 12 secrets fonctionnent et la finale se déclenche.
- [ ] Pip fonctionne avec la clé API **et** sans elle (mode hors ligne).
- [ ] Aucune erreur dans la console. Lint, typecheck et tous les tests sont au vert.
- [ ] Le bundle initial fait moins de 200 Ko gzip, et Lighthouse mobile en performance est supérieur ou égal à 90.
- [ ] Le README explique le lancement local et le déploiement en moins de 5 étapes.
- [ ] `PROGRESS.md` indique « Terminé » et liste les éventuelles limites connues.

Lance-toi. Commence par la phase 0.
