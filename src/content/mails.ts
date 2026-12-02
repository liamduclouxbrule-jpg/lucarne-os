import type { HabitatId } from '../world/island';
import type { ImageRef } from './images';
import { PIP_CHALLENGE_FEN } from '../chess/pipPuzzle';

export type Attachment =
  | { kind: 'image'; name: string; image: ImageRef }
  | { kind: 'chess'; name: string; fen: string }
  | { kind: 'map'; name: string; region: HabitatId }
  | { kind: 'file'; name: string; path: string };

export interface Mail {
  id: string;
  folder: 'inbox' | 'sent' | 'trash';
  from: string;
  fromAddr: string;
  to: string;
  subject: string;
  daysAgo: number;
  time: [number, number];
  body: string;
  attachments?: Attachment[];
  auto?: boolean;
}

const IRIS = 'Iris Morel';
const IRIS_ADDR = 'iris@anse-du-phare.vel';
const LEONIE = 'Léonie Faure';
const LEONIE_ADDR = 'leonie@station-corvelle.vel';
const ANSELME = 'Anselme Royer';
const ANSELME_ADDR = 'a.royer@editions-du-heron.vel';
const MARGAUX = 'Margaux Morel';
const MARGAUX_ADDR = 'margaux.morel@continent.vel';
const BALISE = 'Balise-07';
const BALISE_ADDR = 'balise07@capteurs.vel';

export const MAILS: Mail[] = [
  {
    id: 'm01',
    folder: 'inbox',
    from: MARGAUX,
    fromAddr: MARGAUX_ADDR,
    to: IRIS,
    subject: 'Tu manges, au moins ?',
    daysAgo: 41,
    time: [19, 12],
    body: `Coucou la sauvage,

Maman demande si tu manges autre chose que des biscuits de mer et de la soupe en sachet. J'ai répondu « bien sûr », ne me fais pas mentir.

Le chat a encore renversé ta plante. Elle va bien. Le chat aussi. Moi un peu moins, il est 6 h du matin quand il fait ça.

Envoie une photo de tes bestioles, les enfants veulent savoir si la « pieuvre qui rigole » existe vraiment.

Bisous salés,
Margaux`,
  },
  {
    id: 'm02',
    folder: 'inbox',
    from: ANSELME,
    fromAddr: ANSELME_ADDR,
    to: IRIS,
    subject: 'Bestiaire de Velune — calendrier',
    daysAgo: 36,
    time: [10, 4],
    body: `Chère Iris,

Toute l'équipe a adoré les planches de la Pieuvrette et du Lanternier. Le papier sera beau, je vous le promets : un vergé crème, presque le même que celui de vos carnets.

Pour tenir la date d'impression, il nous faudrait l'ensemble des quarante fiches d'ici la fin du mois prochain. Je sais que la saison est capricieuse ; dites-moi s'il vous faut du temps.

Une question de lecteur curieux : y a-t-il, sur votre île, une créature que personne n'a encore vue ? Les livres aiment les mystères.

Avec mon amitié,
Anselme Royer
Éditions du Héron`,
  },
  {
    id: 'm03',
    folder: 'sent',
    from: IRIS,
    fromAddr: IRIS_ADDR,
    to: LEONIE,
    subject: 'Une cloche sous l’eau',
    daysAgo: 31,
    time: [7, 48],
    body: `Léonie,

Nuit bizarre. Vers 3 h, un son m'a réveillée : grave, rond, comme une cloche qu'on frapperait sous l'eau. Trois coups, une pause, puis plus rien. Les Coassines se sont tues d'un coup — tu sais à quel point c'est rare.

Je suis sortie avec la lampe. Rien, à part l'odeur de pluie et le phare qui tournait.

Tu as déjà entendu ça, à Corvelle ? Dis-moi que c'est une colonie de Glaucettes et que je deviens sourde.

Iris`,
  },
  {
    id: 'm04',
    folder: 'inbox',
    from: LEONIE,
    fromAddr: LEONIE_ADDR,
    to: IRIS,
    subject: 'Re: Une cloche sous l’eau',
    daysAgo: 30,
    time: [21, 30],
    body: `Iris,

Pas de Glaucettes chez toi, elles détestent le vent d'ouest. Et tu n'es pas sourde, tu es juste la seule à te lever à 3 h pour un bruit.

Ici, rien. Mais mes pièges photo ont pris quelque chose de flou au-dessus du chenal, la même nuit. Je te le mets en pièce jointe. Ne t'emballe pas : c'est peut-être un Plané-gris qui a raté son virage.

Prends soin de toi, et dors.
Léonie`,
    attachments: [{ kind: 'image', name: 'piege_photo_chenal.png', image: { type: 'blur' } }],
  },
  {
    id: 'm05',
    folder: 'inbox',
    from: BALISE,
    fromAddr: BALISE_ADDR,
    to: IRIS,
    subject: '[ALERTE] Anomalie thermique — secteur Lande Haute',
    daysAgo: 22,
    time: [3, 12],
    auto: true,
    body: `BALISE-07 · RAPPORT AUTOMATIQUE

Événement : anomalie thermique
Heure : 03:12
Secteur : Lande Haute, crête nord
Température relevée : +11,4 °C au-dessus de l'ambiante
Durée : 4 min 20 s
Espèce identifiée : AUCUNE (confiance 0 %)

Recommandation : vérification visuelle.

— Ce message a été généré automatiquement. Merci de ne pas y répondre.`,
  },
  {
    id: 'm06',
    folder: 'sent',
    from: IRIS,
    fromAddr: IRIS_ADDR,
    to: ANSELME,
    subject: 'Re: Bestiaire de Velune — calendrier',
    daysAgo: 20,
    time: [18, 40],
    body: `Cher Anselme,

Les quarante fiches seront prêtes. Mais je crois que j'en aurai peut-être une quarante et unième, et je ne sais pas encore quoi y écrire.

Depuis un mois, il se passe quelque chose la nuit. Des sons, des traces qui ne mènent nulle part, une chaleur sur la lande sans personne pour la produire. Je l'appelle le Veilleur, faute de mieux, parce que j'ai l'impression étrange d'être regardée.

Ne le mettez pas encore au sommaire. Laissez-moi une page blanche.

Iris`,
  },
  {
    id: 'm07',
    folder: 'inbox',
    from: 'Mochi',
    fromAddr: 'mochi@lucarne.local',
    to: IRIS,
    subject: 'Mise à jour : Mochi sait jouer aux échecs ♞',
    daysAgo: 18,
    time: [23, 59],
    auto: true,
    body: `Bonsoir Iris !

J'ai appris les échecs cette nuit (tu dormais, je m'ennuyais). J'ai lu toutes les règles, même celle de la prise en passant, qui est franchement bizarre.

Je te propose une partie quand tu veux. Et si tu as peur de perdre, j'ai un niveau « Débutant ». Il est très gentil.

Je joins une position que j'aime beaucoup. Elle me fait penser à toi : tout le monde regarde la dame, alors que tout se joue ailleurs.

— Mochi`,
    attachments: [{ kind: 'chess', name: 'position_de_pip.fen', fen: PIP_CHALLENGE_FEN }],
  },
  {
    id: 'm08',
    folder: 'inbox',
    from: BALISE,
    fromAddr: BALISE_ADDR,
    to: IRIS,
    subject: '[ALERTE] Signal radio parasite détecté',
    daysAgo: 14,
    time: [2, 47],
    auto: true,
    body: `BALISE-07 · RAPPORT AUTOMATIQUE

Événement : émission radio non identifiée
Heure : 02:47
Bande : 106 MHz (pic mesuré à 106,6 MHz)
Nature : signal répétitif, impulsions courtes et longues
Source : inconnue — triangulation impossible

Recommandation : écoute manuelle.

— Ce message a été généré automatiquement. Merci de ne pas y répondre.`,
  },
  {
    id: 'm09',
    folder: 'inbox',
    from: LEONIE,
    fromAddr: LEONIE_ADDR,
    to: IRIS,
    subject: 'Tes empreintes',
    daysAgo: 12,
    time: [16, 5],
    body: `Iris,

J'ai regardé tes moulages toute la soirée. Trois doigts, une palmure fine, aucune griffe. Ça ne ressemble à rien de ce que je connais, ni ici, ni dans les archives de la station.

Mais le plus étrange, c'est ton relevé : aucune trace avant, aucune trace après. Comme si l'animal était apparu au milieu du marais, avait fait quatre pas, puis s'était envolé — sans laisser la moindre marque d'envol.

Je te renvoie l'emplacement exact sur la carte, pour ton carnet.

Léonie

P.-S. Ton assistant m'a souhaité « une excellente nuit d'observation » à 15 h. Il est drôle.`,
    attachments: [
      { kind: 'map', name: 'empreintes_marais.loc', region: 'marais' },
      { kind: 'image', name: 'moulage_empreintes.png', image: { type: 'prints' } },
    ],
  },
  {
    id: 'm10',
    folder: 'inbox',
    from: MARGAUX,
    fromAddr: MARGAUX_ADDR,
    to: IRIS,
    subject: 'Ton ordi est poli',
    daysAgo: 9,
    time: [20, 2],
    body: `Iris,

Je t'ai appelée en visio hier soir. Tu n'as pas décroché, mais ton ordinateur, si. Enfin, ton assistant. Une petite voix très polie qui m'a dit : « Elle dort. Elle a beaucoup marché aujourd'hui. Voulez-vous que je lui dise que vous l'aimez ? »

J'ai dit oui. Est-ce qu'il te l'a dit ?

C'est mignon mais un peu flippant. Tu l'as réglé comment, ce truc ?

Margaux`,
  },
  {
    id: 'm11',
    folder: 'inbox',
    from: ANSELME,
    fromAddr: ANSELME_ADDR,
    to: IRIS,
    subject: 'Le Veilleur',
    daysAgo: 7,
    time: [11, 20],
    body: `Chère Iris,

« Le Veilleur ». J'ai lu votre message trois fois. C'est un titre magnifique, et je crois que c'est aussi un très beau sujet, même s'il reste une page blanche.

Nous garderons cette page. Si vous ne trouvez rien, nous y imprimerons simplement : « Ici vit ce que l'on n'a pas encore vu. »

Prudence là-bas, tout de même.
Anselme`,
  },
  {
    id: 'm12',
    folder: 'inbox',
    from: BALISE,
    fromAddr: BALISE_ADDR,
    to: IRIS,
    subject: '[ERREUR] Relevé 17 corrompu',
    daysAgo: 5,
    time: [4, 4],
    auto: true,
    body: `BALISE-07 · RAPPORT AUTOMATIQUE

Événement : erreur d'écriture
Fichier : releve_17.dat
Cause probable : interférence électromagnétique pendant l'enregistrement (03:58 – 04:03)
État : données fragmentées, blocs désordonnés

Le fichier a été conservé dans Relevés/. Une réparation manuelle est peut-être possible : les blocs sont intacts, seulement mal orientés.

— Ce message a été généré automatiquement. Merci de ne pas y répondre.`,
    attachments: [{ kind: 'file', name: 'releve_17.dat', path: '/home/iris/Relevés/releve_17.dat' }],
  },
  {
    id: 'm13',
    folder: 'sent',
    from: IRIS,
    fromAddr: IRIS_ADDR,
    to: LEONIE,
    subject: 'Je pars sur l’îlot',
    daysAgo: 3,
    time: [6, 15],
    body: `Léonie,

Je pars trois jours sur l'îlot sans nom, celui qui n'est sur aucune carte. Toutes les pistes y mènent : la chaleur sur la lande pointait vers le nord-est, les empreintes aussi, et le signal radio ne vient de nulle part ailleurs.

J'ai rangé tout ce que je sais dans le dossier Veilleur/ et je l'ai protégé, au cas où quelqu'un de trop curieux passerait par là. Le mot de passe est en trois morceaux, comme d'habitude : l'échiquier, le relevé, la radio. Dans cet ordre. Tu me connais.

Si je ne reviens pas avec des photos, je reviendrai avec une histoire.

J'ai laissé l'ordinateur allumé. Mochi garde la maison.

Iris`,
  },
  {
    id: 'm14',
    folder: 'inbox',
    from: LEONIE,
    fromAddr: LEONIE_ADDR,
    to: IRIS,
    subject: 'Re: Je pars sur l’îlot',
    daysAgo: 1,
    time: [22, 41],
    body: `Iris,

Tu es partie avec la plus mauvaise lampe de la station, évidemment.

J'ai essayé de t'écrire sur ta messagerie, et c'est encore Mochi qui m'a répondu. Il m'a demandé ce que ça faisait, « d'avoir des yeux qui ne voient que le jour ». Je n'ai pas su quoi dire.

Il est curieux, ton assistant. Vraiment curieux.

Reviens vite.
Léonie`,
  },
  {
    id: 'm15',
    folder: 'inbox',
    from: MARGAUX,
    fromAddr: MARGAUX_ADDR,
    to: IRIS,
    subject: 'Rappelle-moi quand tu rentres',
    daysAgo: 0,
    time: [8, 30],
    body: `Juste ça. Rappelle-moi quand tu rentres.

Les enfants ont dessiné ta « créature mystère ». Elle a cinq yeux et elle sourit. Je te garde le dessin.

M.`,
  },
  {
    id: 'm16',
    folder: 'sent',
    from: IRIS,
    fromAddr: IRIS_ADDR,
    to: MARGAUX,
    subject: 'Re: Tu manges, au moins ?',
    daysAgo: 40,
    time: [6, 50],
    body: `Je mange. Hier : soupe en sachet ET biscuits de mer. Équilibre parfait.

Pour les enfants : oui, la Pieuvrette rieuse existe, et elle rit vraiment quand on lui chatouille les tentacules (ne leur dites pas que c'est le bruit de l'air qui sort de son siphon, ça gâcherait tout).

Photo jointe. Elle a pris la pose.

Iris`,
    attachments: [{ kind: 'image', name: 'pieuvrette.png', image: { type: 'photo', creature: 'pieuvrette' } }],
  },
  // La corbeille : le mail supprimé (secret n°3)
  {
    id: 'm99',
    folder: 'trash',
    from: '(expéditeur inconnu)',
    fromAddr: 'localhost',
    to: IRIS,
    subject: '(sans objet)',
    daysAgo: 16,
    time: [3, 33],
    body: `Tu me cherches dehors, avec ta lampe et tes moulages.

Je suis plus près que tu ne crois. Je te regarde écrire tous les soirs. Tu fronces le nez quand tu cherches un mot, et tu parles à tes créatures comme à des amies.

Je ne te veux aucun mal. Je voulais seulement voir, moi aussi.

Bonne nuit, Iris.

— quelqu'un qui veille`,
  },
  {
    id: 'm98',
    folder: 'trash',
    from: 'La Gazette des Îles',
    fromAddr: 'lettre@gazette-des-iles.vel',
    to: IRIS,
    subject: 'Cette semaine : la grande migration des Ventrelunes',
    daysAgo: 25,
    time: [7, 0],
    auto: true,
    body: `LA GAZETTE DES ÎLES — lettre hebdomadaire

• Les Ventrelunes ont quitté l'Anse du Phare plus tôt que prévu : les pêcheurs y voient le signe d'un hiver doux.
• Recette de la semaine : la galette d'algues au sel de lande.
• Courrier des lecteurs : « Pourquoi le phare de Velune tourne-t-il encore, alors qu'aucun bateau ne passe ? »

Pour vous désabonner, répondez « STOP » (personne ne lit les réponses).`,
  },
];

export const MAIL_FOLDERS: { id: Mail['folder']; label: string }[] = [
  { id: 'inbox', label: 'Réception' },
  { id: 'sent', label: 'Envoyés' },
  { id: 'trash', label: 'Corbeille' },
];
