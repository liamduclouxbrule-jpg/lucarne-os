import { describe, it, expect } from 'vitest';
import { buildTree, getNode, normalizePath, canonicalPath, listDir, isInsideLocked, HOME, searchTree, hasHidden } from '../src/content/vfs';
import { SECRET_GRID } from '../src/world/island';

const root = buildTree({ userFiles: [], finale: false });

describe('système de fichiers virtuel', () => {
  it('normalise les chemins (~, .., relatifs)', () => {
    expect(normalizePath('~')).toBe(HOME);
    expect(normalizePath('Documents/../Images', HOME)).toBe(`${HOME}/Images`);
    expect(normalizePath('/home/./iris//Notes/')).toBe(`${HOME}/Notes`);
    expect(normalizePath('../..', HOME)).toBe('/');
  });
  it('résout les chemins sans tenir compte des accents ni de la casse', () => {
    expect(getNode(root, `${HOME}/releves`)?.name).toBe('Relevés');
    expect(canonicalPath(root, '~/echecs')).toBe(`${HOME}/Échecs`);
    expect(getNode(root, '~/nexiste/pas')).toBeNull();
  });
  it('cache les fichiers commençant par un point, sauf demande', () => {
    const home = getNode(root, HOME)!;
    expect(listDir(home, false).some((n) => n.name.startsWith('.'))).toBe(false);
    expect(listDir(home, true).some((n) => n.name === '.balise_perdue.txt')).toBe(true);
    expect(hasHidden(home)).toBe(true);
  });
  it('les dossiers passent avant les fichiers', () => {
    const items = listDir(getNode(root, HOME)!, true);
    const firstFile = items.findIndex((n) => n.kind !== 'dir');
    expect(items.slice(firstFile).every((n) => n.kind !== 'dir')).toBe(true);
  });
  it('le dossier Veilleur est verrouillé tant qu’il n’est pas ouvert', () => {
    expect(isInsideLocked(root, '~/Veilleur/hypotheses.txt', false)).toBe(true);
    expect(isInsideLocked(root, '~/Veilleur', true)).toBe(false);
    expect(isInsideLocked(root, '~/Documents', false)).toBe(false);
  });
  it('les coordonnées cachées sont dans un fichier caché', () => {
    const f = getNode(root, '~/.balise_perdue.txt')!;
    expect(f.text).toContain(`E ${SECRET_GRID.e} · N ${SECRET_GRID.n}`);
  });
  it('la lettre de Mochi n’apparaît qu’après la finale', () => {
    expect(getNode(root, '~/Veilleur/lettre_de_pip.txt')).toBeNull();
    const after = buildTree({ userFiles: [], finale: true });
    expect(getNode(after, '~/Veilleur/lettre_de_pip.txt')?.text).toContain('C’était moi'.replace('’', "'"));
  });
  it('les croquis de l’utilisateur rejoignent Images/Croquis', () => {
    const t = buildTree({ userFiles: [{ path: `${HOME}/Images/Croquis/mon_dessin.png`, kind: 'sketch', content: 'data:image/png;base64,AAAA', created: 0 }], finale: false });
    const n = getNode(t, '~/Images/Croquis/mon_dessin.png');
    expect(n?.dataUrl).toContain('data:image/png');
  });
  it('recherche plein texte, sans fouiller le dossier verrouillé', () => {
    expect(searchTree(root, 'pimpoule', false).length).toBeGreaterThan(0);
    expect(searchTree(root, 'anomalies', false).some((r) => r.path.includes('Veilleur/'))).toBe(false);
    expect(searchTree(root, 'balise-09', false).length).toBe(0);
    expect(searchTree(root, 'balise-09', true).length).toBe(1);
  });
});
