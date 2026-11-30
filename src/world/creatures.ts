import type { HabitatId } from './island';
import { hashString } from './rng';

export type Kind = 'walker' | 'crawler' | 'flyer' | 'swimmer' | 'floater';
export type Zone = 'land' | 'air' | 'sea';
export type Activity = 'diurne' | 'nocturne' | 'crépusculaire';
export type Rarity = 'commune' | 'peu commune' | 'rare' | 'légendaire' | 'unique';

export interface Creature {
  id: string;
  name: string;
  latin: string;
  kind: Kind;
  zone: Zone;
  habitat: HabitatId;
  activity: Activity;
  rarity: Rarity;
  diet: string;
  /** Taille en centimètres (envergure pour les volants). */
  size: number;
  /** Première observation par Iris (AAAA-MM-JJ, relative au début de l'étude). */
  first: string;
  /** Teinte dominante imposée (sinon tirée de la graine). */
  hue?: number;
  seed: number;
}

type Row = [id: string, name: string, latin: string, kind: Kind, zone: Zone, habitat: HabitatId, activity: Activity, rarity: Rarity, diet: string, size: number, first: string, hue?: number];

const ROWS: Row[] = [
  // Anse du Phare
  ['pimpoule', 'Pimpoule des dunes', 'Pullula arenicola', 'walker', 'land', 'anse', 'diurne', 'commune', 'omnivore', 18, '2037-04-02', 32],
  ['crabelin', 'Crabelin à lanterne', 'Cancrillus lucerna', 'crawler', 'land', 'anse', 'nocturne', 'commune', 'détritivore', 9, '2037-04-05', 8],
  ['goeminet', 'Goéminet rieur', 'Larulus ridens', 'flyer', 'air', 'anse', 'diurne', 'commune', 'omnivore', 35, '2037-04-02', 200],
  ['ventrelune', 'Ventrelune', 'Aerovesica lunaris', 'floater', 'air', 'anse', 'crépusculaire', 'peu commune', 'pollinivore', 22, '2037-06-21', 280],
  ['taupeline', 'Taupeline sablière', 'Talpella sabulosa', 'walker', 'land', 'anse', 'diurne', 'peu commune', 'insectivore', 14, '2037-05-11'],
  ['phalene', 'Phalène-phare', 'Phalaena pharia', 'flyer', 'air', 'anse', 'nocturne', 'rare', 'nectarivore', 12, '2038-08-14', 48],
  ['galopin', 'Galopin des laisses', 'Cursorius algarum', 'walker', 'land', 'anse', 'crépusculaire', 'commune', 'détritivore', 25, '2037-07-03'],
  // Forêt de Brumeloup
  ['brumeloup', 'Brumeloup', 'Nebulupus mitis', 'walker', 'land', 'foret', 'crépusculaire', 'rare', 'omnivore', 90, '2037-10-29', 212],
  ['mousselin', 'Mousselin', 'Muscinella rotunda', 'walker', 'land', 'foret', 'diurne', 'commune', 'herbivore', 11, '2037-04-19', 96],
  ['chouettine', 'Chouettine à trois yeux', 'Strigilla triocula', 'flyer', 'air', 'foret', 'nocturne', 'peu commune', 'insectivore', 28, '2037-09-02', 30],
  ['grimpecorce', 'Grimpecorce', 'Corticola scandens', 'crawler', 'land', 'foret', 'diurne', 'commune', 'insectivore', 16, '2037-05-27'],
  ['lampyrelle', 'Lampyrelle', 'Lampyrella minima', 'flyer', 'air', 'foret', 'nocturne', 'commune', 'nectarivore', 4, '2037-06-30', 52],
  ['fougerin', 'Fougerin', 'Filicervus gracilis', 'walker', 'land', 'foret', 'diurne', 'peu commune', 'herbivore', 70, '2038-03-17', 24],
  ['sifflecime', 'Siffle-cime', 'Fistulator apicis', 'flyer', 'air', 'foret', 'diurne', 'commune', 'granivore', 15, '2037-04-08'],
  // Lande Haute
  ['bruyerote', 'Bruyerote', 'Ericovis lanata', 'walker', 'land', 'lande', 'diurne', 'commune', 'herbivore', 60, '2037-05-02', 330],
  ['tourbillonne', 'Tourbillonne', 'Vortisemen volans', 'floater', 'air', 'lande', 'diurne', 'commune', 'photosynthèse', 6, '2037-08-08', 70],
  ['courlemine', 'Courlemine', 'Numenella longipes', 'walker', 'land', 'lande', 'crépusculaire', 'peu commune', 'insectivore', 45, '2038-04-23'],
  ['ronceflute', 'Ronceflûte', 'Erinacella tibicen', 'crawler', 'land', 'lande', 'nocturne', 'peu commune', 'insectivore', 20, '2037-11-12'],
  ['planegris', 'Plané-gris', 'Planator cinereus', 'flyer', 'air', 'lande', 'diurne', 'rare', 'carnivore', 110, '2038-01-30', 215],
  ['lievrecloche', 'Lièvre-cloche', 'Lepusculus campana', 'walker', 'land', 'lande', 'crépusculaire', 'commune', 'herbivore', 40, '2037-06-02'],
  ['lumelle', 'Lumelle des cimes', 'Lumella altissima', 'flyer', 'air', 'lande', 'nocturne', 'légendaire', 'nectarivore', 30, '2039-02-11', 185],
  // Falaises de Gravecœur
  ['petrelle', 'Pétrelle à collier', 'Procellula torquata', 'flyer', 'air', 'falaises', 'diurne', 'commune', 'piscivore', 50, '2037-04-14'],
  ['rocaillon', 'Rocaillon', 'Lithopus lentus', 'walker', 'land', 'falaises', 'diurne', 'peu commune', 'lithophage', 35, '2037-09-19', 25],
  ['grimpaile', 'Grimpaile', 'Chiropterella rupestris', 'flyer', 'air', 'falaises', 'nocturne', 'commune', 'insectivore', 24, '2037-07-22', 270],
  ['escargouffre', 'Escargouffre', 'Cochlea abyssalis', 'crawler', 'land', 'falaises', 'crépusculaire', 'commune', 'herbivore', 13, '2037-05-05'],
  ['chevrevent', 'Chèvre-vent', 'Capella ventosa', 'walker', 'land', 'falaises', 'diurne', 'rare', 'herbivore', 80, '2038-06-09'],
  ['hiboulet', 'Hiboulet des corniches', 'Bubulus cornicum', 'flyer', 'air', 'falaises', 'nocturne', 'peu commune', 'carnivore', 40, '2038-02-04', 38],
  // Marais des Échos
  ['echoreille', 'Échoreille', 'Ranauris echoica', 'walker', 'land', 'marais', 'nocturne', 'commune', 'insectivore', 10, '2037-08-16', 140],
  ['coassine', 'Coassine', 'Coaxella cantrix', 'walker', 'land', 'marais', 'crépusculaire', 'commune', 'insectivore', 8, '2037-05-30', 110],
  ['heronne', 'Héronne-brume', 'Ardeola nebulosa', 'walker', 'land', 'marais', 'diurne', 'peu commune', 'piscivore', 120, '2037-10-06', 205],
  ['vasebulle', 'Vasebulle', 'Bullula limosa', 'floater', 'land', 'marais', 'diurne', 'commune', 'détritivore', 5, '2037-07-11', 160],
  ['libellune', 'Libellune', 'Libellula lunata', 'flyer', 'air', 'marais', 'diurne', 'commune', 'insectivore', 9, '2037-06-14', 175],
  ['roselard', 'Roselard', 'Lutrella arundinis', 'swimmer', 'sea', 'marais', 'crépusculaire', 'peu commune', 'piscivore', 70, '2038-05-21', 20],
  ['feufollet', 'Feu-follet des joncs', 'Ignis fatuellus', 'floater', 'air', 'marais', 'nocturne', 'rare', 'inconnu', 3, '2038-11-01', 150],
  // Récif des Lanternes
  ['lanternier', 'Lanternier', 'Lucernifer pelagicus', 'swimmer', 'sea', 'recif', 'nocturne', 'commune', 'planctonivore', 20, '2037-04-28', 230],
  ['meduson', 'Méduson', 'Medusula serena', 'floater', 'sea', 'recif', 'diurne', 'commune', 'planctonivore', 30, '2037-05-15', 300],
  ['boursecorail', 'Bourse-de-corail', 'Pagurella coralli', 'crawler', 'land', 'recif', 'diurne', 'commune', 'détritivore', 15, '2037-04-21', 12],
  ['baleineau', 'Baleineau des passes', 'Balaenula fretorum', 'swimmer', 'sea', 'recif', 'diurne', 'rare', 'planctonivore', 900, '2038-07-27', 222],
  ['pieuvrette', 'Pieuvrette rieuse', 'Octopella ridens', 'swimmer', 'sea', 'recif', 'diurne', 'peu commune', 'carnivore', 40, '2037-09-09', 345],
  ['hippovoile', 'Hippocampe-voile', 'Hippocampus velifer', 'swimmer', 'sea', 'recif', 'crépusculaire', 'peu commune', 'planctonivore', 12, '2038-03-03', 40],
];

export const CREATURES: Creature[] = ROWS.map(([id, name, latin, kind, zone, habitat, activity, rarity, diet, size, first, hue]) => ({
  id,
  name,
  latin,
  kind,
  zone,
  habitat,
  activity,
  rarity,
  diet,
  size,
  first,
  hue,
  seed: hashString(id),
}));

/** La fiche verrouillée « ??? » du bestiaire. */
export const VEILLEUR: Creature = {
  id: 'veilleur',
  name: 'Le Veilleur',
  latin: 'Custos noctis',
  kind: 'floater',
  zone: 'air',
  habitat: 'ilot',
  activity: 'nocturne',
  rarity: 'unique',
  diet: 'curiosité',
  size: 0,
  first: 'aujourd’hui',
  hue: 40,
  seed: hashString('veilleur'),
};

export const RARE_NIGHT_ID = 'lumelle';

export const creatureById = (id: string): Creature | undefined => (id === 'veilleur' ? VEILLEUR : CREATURES.find((c) => c.id === id));

export const RARITY_ORDER: Rarity[] = ['commune', 'peu commune', 'rare', 'légendaire', 'unique'];
export const ACTIVITY_LIST: Activity[] = ['diurne', 'crépusculaire', 'nocturne'];

export function sizeClass(cm: number): 'minuscule' | 'petite' | 'moyenne' | 'grande' {
  if (cm < 10) return 'minuscule';
  if (cm < 30) return 'petite';
  if (cm < 80) return 'moyenne';
  return 'grande';
}
export const SIZE_CLASSES = ['minuscule', 'petite', 'moyenne', 'grande'] as const;

export const formatSize = (cm: number) => (cm >= 100 ? `${(cm / 100).toLocaleString('fr-FR')} m` : `${cm} cm`);
