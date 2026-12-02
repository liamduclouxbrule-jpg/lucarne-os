import { describe, it, expect } from 'vitest';
import { tokenize, run, complete, type TermCtx } from '../src/apps/terminal/shell';
import { buildTree, HOME } from '../src/content/vfs';

const ctx = (over: Partial<TermCtx> = {}): TermCtx => ({
  cwd: HOME,
  root: buildTree({ userFiles: [], finale: false }),
  unlocked: false,
  history: [],
  now: new Date(2026, 10, 30, 23, 0),
  secrets: 0,
  makingOf: false,
  ...over,
});
const text = (r: { out: { text: string }[] }) => r.out.map((l) => l.text).join('\n');

describe('analyseur du terminal', () => {
  it('découpe en tenant compte des guillemets et échappements', () => {
    expect(tokenize('ls -a  ~/Documents')).toEqual(['ls', '-a', '~/Documents']);
    expect(tokenize('cat "Arrivée à Velune.note"')).toEqual(['cat', 'Arrivée à Velune.note']);
    expect(tokenize("echo 'a b' c\\ d")).toEqual(['echo', 'a b', 'c d']);
    expect(tokenize('echo ""')).toEqual(['echo', '']);
  });
  it('ls masque les fichiers cachés ; ls -a les montre et déclenche le secret', () => {
    const r1 = run('ls', ctx());
    expect(text(r1)).not.toContain('.balise_perdue.txt');
    expect(r1.effects ?? []).toEqual([]);
    const r2 = run('ls -a', ctx());
    expect(text(r2)).toContain('.balise_perdue.txt');
    expect(r2.effects).toContainEqual({ type: 'secret', id: 'hidden' });
  });
  it('cd change de dossier, refuse le dossier verrouillé', () => {
    expect(run('cd Documents', ctx()).cwd).toBe(`${HOME}/Documents`);
    expect(run('cd ..', ctx({ cwd: `${HOME}/Documents` })).cwd).toBe(HOME);
    const r = run('cd Veilleur', ctx());
    expect(r.cwd).toBeUndefined();
    expect(text(r)).toContain('permission refusée');
    expect(run('cd Veilleur', ctx({ unlocked: true })).cwd).toBe(`${HOME}/Veilleur`);
  });
  it('cat lit les fichiers texte et les notes', () => {
    expect(text(run('cat Documents/lisez-moi.txt', ctx()))).toContain('ANSE DU PHARE');
    expect(text(run('cat nope.txt', ctx()))).toContain('aucun fichier');
    expect(text(run('cat Documents', ctx()))).toContain('est un dossier');
    expect(text(run('cat "Notes/Mochi et moi.note"', ctx()))).toContain('Mochi et moi');
  });
  it('open renvoie un effet vers la bonne appli', () => {
    expect(run('open echecs', ctx()).effects).toEqual([{ type: 'open', app: 'chess' }]);
    expect(run('open Relevés/releve_17.dat', ctx()).effects).toEqual([{ type: 'openPath', path: `${HOME}/Relevés/releve_17.dat` }]);
    expect(run('open making-of', ctx()).effects).toBeUndefined();
  });
  it('commandes cachées : sudo répond avec humour, observe est un secret', () => {
    expect(text(run('sudo rm -rf /', ctx()))).toContain('Mochi');
    expect(run('observe', ctx()).effects).toContainEqual({ type: 'secret', id: 'observe' });
    expect(text(run('help', ctx()))).not.toContain('observe');
    expect(text(run('lucarne', ctx()))).toContain('Lucarne OS');
  });
  it('commande inconnue et clear', () => {
    expect(text(run('vole', ctx()))).toContain('commande inconnue');
    expect(run('clear', ctx()).clear).toBe(true);
  });
  it('complétion par Tab : commandes et chemins', () => {
    expect(complete('he', ctx()).line).toBe('help ');
    expect(complete('cd Doc', ctx()).line).toBe('cd Documents/');
    expect(complete('cat Documents/lise', ctx()).line).toBe('cat Documents/lisez-moi.txt ');
    expect(complete('cat Documents/lis', ctx()).options).toHaveLength(2);
    expect(complete('ls .bal', ctx()).line).toBe('ls .balise_perdue.txt ');
    expect(complete('cat ', ctx()).options.length).toBeGreaterThan(3);
  });
});
