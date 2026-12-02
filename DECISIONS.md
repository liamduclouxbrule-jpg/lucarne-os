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
- `@anthropic-ai/sdk` ajouté (uniquement côté serveur, dans `api/chat.ts`) : SDK officiel pour le streaming ; jamais importé par le client.
- Pip en ligne : fonction Node.js de Vercel (le runtime Edge refuse une dépendance optionnelle du SDK), texte brut en streaming ; `max_tokens` 400, 12 derniers messages, effort `low`, réflexion désactivée sur Haiku pour que les jetons servent à la réponse.
- Sans clé, en cas de limite ou d'erreur, l'API répond 200 avec `x-pip: offline` : le client bascule sur le moteur scripté sans aucune erreur dans la console. Un middleware Vite fait de même en local.
- Limite de 30 messages/jour : compteur côté client (persisté) + compteur en mémoire par instance côté serveur (approximatif, sans base de données).
- La « bonne question » (secret 11) est détectée côté client par une expression régulière, avec une réponse écrite à la main, identique en ligne et hors ligne.
- Secret radio : validé après 3 s d'écoute de 106,6 MHz ; les fragments s'affichent dans la boîte de mot de passe (le 3e en morse, à décoder avec la note « Aide-mémoire morse »).
- Finale : superposition chargée à la demande ; le Veilleur est dessiné derrière l'île (il « se lève ») ; après la finale, il reste visible la nuit, à demi levé.

## Direction artistique : pixel art (refonte)
- Retour utilisateur : le rendu vectoriel faisait « enfantin ». Passage complet au **pixel art** : la scène est rendue en basse résolution (≈1 pixel logique pour 3 écran) puis agrandie sans lissage.
- Fond d'écran (`src/wallpaper/scene.ts`) : ciel en dégradé tramé (Bayer 4×4), palettes interpolées selon la vraie hauteur du soleil, lune pixel avec sa vraie phase, archipel lointain sur deux plans, île ombrée selon la pente avec forêt de conifères et phare, rive au premier plan (grand arbre, cabane d'Iris éclairée la nuit, lanternes, drapeau de Velune animé, menhirs, champignons luminescents), reflets ondulants dans l'eau, lucioles, fumée, pluie, brouillard, aurore, faisceau du phare.
- Créatures (`src/world/sprite.ts`) : sprites 32×32 générés à partir de volumes éclairés, rampes de couleurs à teinte décalée, deux images d'animation. Les mêmes sprites servent partout (bestiaire, notes, notifications, photos).
- Île agrandie (≈ toute la largeur, plan moyen) : relief calculé, forêts plantées à plusieurs profondeurs, sommet et cap rocheux, criques de sable fin, phare et maison du gardien, aiguilles rocheuses au large. La roche est découpée en blocs par un bruit cellulaire (Worley) : facettes éclairées, fissures, arêtes, mousse.
- Lumière : direction donnée par la position réelle du soleil (ou de la lune) ; ombres portées dont la longueur dépend de la hauteur du soleil, ombres des nuages qui glissent sur l'île, flaques de lumière des lanternes au sol, colonnes de lumière dans l'eau, scintillement solaire, étalonnage chaud à l'heure dorée et vignettage. Reflet ondulé de l'île et du ciel dans la mer, vagues qui montent sur la plage.
- Détails : phare à balcon, lanterne vitrée, dôme et girouette ; maison du gardien (ardoises, cheminée qui fume, volets, sentier, jardin) ; ponton et barque qui tangue ; moutons qui broutent ; goélands autour du phare. Cabane d'Iris : perron, lampe murale, volets, rideaux, antenne clignotante, bûches, tonneau, mousse sur le toit, gouttière.
- Soleil : halo tramé, assombrissement centre-bord, lueur d'horizon au coucher, scintillement en croix et reflets d'objectif. Ombres des nuages aussi sur la rive.
- Animation des créatures : cycle de marche à 4 images (balancement du corps et de la queue), clignement des yeux, regard en arrière, petits sauts avec poussière, vol en battements/plané, ondes à la surface de l'eau.

## Navigation : l'île vue du large, accoster en voilier
- Par défaut, on regarde l'île depuis la mer (côte sud) : la station d'Iris, ses créatures et ses lanternes sont minuscules sur le rivage. Le premier plan est la mer, avec le reflet de l'île et notre voilier au mouillage.
- Survoler un lieu affiche son nom ; un clic (ou un toucher sur téléphone, transmis depuis l'écran d'accueil) lance le voilier à travers la baie (il rapetisse avec la distance, laisse un sillage), puis un zoom mène à la vue rapprochée. « Reprendre la mer » ramène au large.
- Cinq lieux, un ou deux par côté (`src/world/places.ts`) : Station d'Iris (sud), Cap du Phare (est), Crique du Ponton (ouest), Cercle des Menhirs et Grotte aux Lueurs (nord). Chaque côté a son propre relief. Les lieux des autres côtés sont « derrière » l'île : invisibles tant qu'on n'en a pas fait le tour.
- La Carte montre la route autour de l'île, quatre bouées de mouillage et les lieux aperçus. Choisir une bouée anime le voilier sur la carte (chemin le plus court), puis le fond d'écran glisse vers la nouvelle côte et une notification annonce les lieux en vue. Côté et lieu sont mémorisés.
- Longer la berge : à la Station d'Iris, au Ponton et au Cap du Phare, la rive se prolonge d'environ un écran de chaque côté (arbres, banc, bois flotté, casiers, rochers…). Le voilier la longe (boutons ◀ ▶ du bandeau, flèches du clavier, ou clic sur l'eau) et la caméra le suit, jusqu'aux pointes rocheuses et aux bouées rouges et blanches qui ferment la baie.
- Créatures pas encore découvertes : une petite bulle dorée « ? » flotte au-dessus d'elles, avec des scintillements ; vues du large, une étincelle dorée clignote. Elle disparaît dès qu'on clique dessus (la créature entre au bestiaire).
