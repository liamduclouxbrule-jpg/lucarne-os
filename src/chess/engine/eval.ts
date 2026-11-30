import { BISHOP, BLACK_BIT, PAWN, QUEEN, ROOK, WHITE, type Position } from './board';

const PASSED_MG = [0, 5, 10, 15, 25, 45, 70, 0];
const PASSED_EG = [0, 12, 22, 38, 62, 105, 160, 0];

const wFile = new Int8Array(8);
const bFile = new Int8Array(8);
const wMin = new Int8Array(8);
const wMax = new Int8Array(8);
const bMin = new Int8Array(8);
const bMax = new Int8Array(8);
const rooks = new Int16Array(16);

/** Évaluation statique en centipions, du point de vue du camp au trait. */
export function evaluate(pos: Position): number {
  if (pos.insufficient()) return 0;
  const sq = pos.sq;
  let mg = pos.mg[0] - pos.mg[1];
  let eg = pos.eg[0] - pos.eg[1];
  const phase = Math.min(24, pos.phase);

  wFile.fill(0);
  bFile.fill(0);
  wMin.fill(8);
  bMin.fill(8);
  wMax.fill(-1);
  bMax.fill(-1);
  let nRooks = 0;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) {
      s += 7;
      continue;
    }
    const p = sq[s];
    if (p === PAWN) {
      const f = s & 7;
      const r = s >> 4;
      wFile[f]++;
      if (r < wMin[f]) wMin[f] = r;
      if (r > wMax[f]) wMax[f] = r;
    } else if (p === (PAWN | BLACK_BIT)) {
      const f = s & 7;
      const r = s >> 4;
      bFile[f]++;
      if (r < bMin[f]) bMin[f] = r;
      if (r > bMax[f]) bMax[f] = r;
    } else if ((p & 7) === ROOK && nRooks < 16) rooks[nRooks++] = s;
  }

  // Structure de pions
  for (let f = 0; f < 8; f++) {
    if (wFile[f] > 1) {
      mg -= 10 * (wFile[f] - 1);
      eg -= 22 * (wFile[f] - 1);
    }
    if (bFile[f] > 1) {
      mg += 10 * (bFile[f] - 1);
      eg += 22 * (bFile[f] - 1);
    }
    const isoW = wFile[f] && !(f > 0 && wFile[f - 1]) && !(f < 7 && wFile[f + 1]);
    const isoB = bFile[f] && !(f > 0 && bFile[f - 1]) && !(f < 7 && bFile[f + 1]);
    if (isoW) {
      mg -= 12 * wFile[f];
      eg -= 16 * wFile[f];
    }
    if (isoB) {
      mg += 12 * bFile[f];
      eg += 16 * bFile[f];
    }
    // pions passés (le plus avancé de la colonne)
    if (wFile[f]) {
      const r = wMax[f];
      let passed = true;
      for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (bFile[g] && bMax[g] > r) passed = false;
      if (passed) {
        mg += PASSED_MG[r];
        eg += PASSED_EG[r];
      }
    }
    if (bFile[f]) {
      const r = bMin[f];
      let passed = true;
      for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (wFile[g] && wMin[g] < r) passed = false;
      if (passed) {
        mg -= PASSED_MG[7 - r];
        eg -= PASSED_EG[7 - r];
      }
    }
  }

  // Tours sur colonnes ouvertes
  for (let i = 0; i < nRooks; i++) {
    const s = rooks[i];
    const p = sq[s];
    const f = s & 7;
    const white = p === ROOK;
    const own = white ? wFile[f] : bFile[f];
    const opp = white ? bFile[f] : wFile[f];
    const bonus = !own ? (!opp ? 22 : 10) : 0;
    if (white) mg += bonus;
    else mg -= bonus;
  }

  // Paire de fous
  if (pos.count[BISHOP] >= 2) {
    mg += 28;
    eg += 48;
  }
  if (pos.count[BISHOP | BLACK_BIT] >= 2) {
    mg -= 28;
    eg -= 48;
  }

  // Sécurité du roi (milieu de partie) : bouclier de pions et colonnes ouvertes
  mg += kingShield(pos, WHITE) - kingShield(pos, 1);

  // Finales gagnantes sans pions adverses : pousser le roi vaincu vers le bord
  const matW = pos.eg[0];
  const matB = pos.eg[1];
  if (!pos.count[PAWN | BLACK_BIT] && matW - matB > 400) eg += mopUp(pos, 0);
  if (!pos.count[PAWN] && matB - matW > 400) eg -= mopUp(pos, 1);

  let score = Math.round((mg * phase + eg * (24 - phase)) / 24);
  // trait
  score += pos.side === WHITE ? 10 : -10;
  return pos.side === WHITE ? score : -score;
}

function kingShield(pos: Position, c: number): number {
  const k = pos.king[c];
  const kr = k >> 4;
  const kf = k & 7;
  if ((c === 0 && kr > 1) || (c === 1 && kr < 6)) return pos.count[QUEEN | (c ^ 1) * 8] ? -25 : 0;
  const dir = c === 0 ? 16 : -16;
  const pawn = PAWN | (c << 3);
  let s = 0;
  for (let f = Math.max(0, kf - 1); f <= Math.min(7, kf + 1); f++) {
    const s1 = k - kf + f + dir;
    const s2 = s1 + dir;
    if (pos.sq[s1] === pawn) s += 12;
    else if (!(s2 & 0x88) && pos.sq[s2] === pawn) s += 6;
    else s -= 14;
  }
  return s;
}

function mopUp(pos: Position, winner: number): number {
  const lk = pos.king[winner ^ 1];
  const wk = pos.king[winner];
  const lr = lk >> 4;
  const lf = lk & 7;
  const centerDist = Math.max(3 - lr, lr - 4) + Math.max(3 - lf, lf - 4);
  const kd = Math.abs((wk >> 4) - lr) + Math.abs((wk & 7) - lf);
  return centerDist * 12 + (14 - kd) * 5;
}

export const isMateScore = (s: number) => Math.abs(s) > 29000;
