/**
 * Les côtés de l'île et les lieux où l'on peut accoster.
 * Depuis la mer, on ne voit qu'un côté de l'île à la fois : les lieux des autres côtés sont « derrière ».
 * On en fait le tour en bateau depuis la Carte.
 */
export type Side = 'sud' | 'est' | 'nord' | 'ouest';
export type PlaceId = 'station' | 'phare' | 'ponton' | 'menhirs' | 'grotte';

export interface Place {
  id: PlaceId;
  side: Side;
  /** Position le long du rivage vu depuis la mer (0 = gauche, 1 = droite). */
  u: number;
  name: string;
  blurb: string;
  /** Position sur la carte (coordonnées du monde, y vers le bas). */
  world: [number, number];
}

export const PLACES: Place[] = [
  { id: 'station', side: 'sud', u: 0.27, name: "Station d'Iris", blurb: 'La cabane, les lanternes et le drapeau de Velune.', world: [0.62, 0.7] },
  { id: 'phare', side: 'est', u: 0.5, name: 'Cap du Phare', blurb: 'Le phare et la maison du gardien, battus par les vagues.', world: [0.79, 0.52] },
  { id: 'ponton', side: 'ouest', u: 0.46, name: 'Crique du Ponton', blurb: 'Une cabane de pêcheur et un ponton de bois.', world: [0.21, 0.55] },
  { id: 'menhirs', side: 'nord', u: 0.66, name: 'Cercle des Menhirs', blurb: 'Des pierres levées que personne n’a jamais datées.', world: [0.58, 0.25] },
  { id: 'grotte', side: 'nord', u: 0.27, name: 'Grotte aux Lueurs', blurb: 'Une bouche sombre dans la falaise, qui brille la nuit.', world: [0.38, 0.27] },
];

export const placeById = (id: string | null | undefined) => PLACES.find((p) => p.id === id) ?? null;
export const placesOn = (side: Side) => PLACES.filter((p) => p.side === side);

export const SIDES: Side[] = ['sud', 'est', 'nord', 'ouest'];
export const SIDE_NAMES: Record<Side, string> = { sud: 'Côte sud', est: 'Côte est', nord: 'Côte nord', ouest: 'Côte ouest' };

/** Le tour de l'île : une ellipse autour de son centre, dans les coordonnées de la carte. */
export const ISLAND_CENTER: [number, number] = [0.5, 0.5];
export const TOUR_RADIUS: [number, number] = [0.37, 0.35];
/** Angle de chaque mouillage sur l'ellipse (radians, y vers le bas : sud = +π/2). */
export const SIDE_ANGLE: Record<Side, number> = { est: 0, sud: Math.PI / 2, ouest: Math.PI, nord: -Math.PI / 2 };

export const tourPoint = (a: number): [number, number] => [ISLAND_CENTER[0] + Math.cos(a) * TOUR_RADIUS[0], ISLAND_CENTER[1] + Math.sin(a) * TOUR_RADIUS[1]];

/** Trajet du bateau d'un mouillage à l'autre, par le chemin le plus court autour de l'île. */
export function tourArc(from: Side, to: Side): { a0: number; a1: number } {
  const a0 = SIDE_ANGLE[from];
  let d = SIDE_ANGLE[to] - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  // un demi-tour exact : on passe par l'est (sens des aiguilles d'une montre sur la carte)
  if (Math.abs(Math.abs(d) - Math.PI) < 1e-6) d = from === 'ouest' || from === 'nord' ? Math.PI : -Math.PI;
  return { a0, a1: a0 + d };
}
