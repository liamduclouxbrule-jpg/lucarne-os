import { describe, it, expect } from 'vitest';
import { parseActions, visiblePart, TRUE_QUESTION } from '../src/apps/pip/actions';
import { offlineReply, resetPipMemory, type PipState } from '../src/apps/pip/offline';
import { beforeEach } from 'vitest';

const st = (o: Partial<PipState> = {}): PipState => ({ secrets: [], fragments: [], notesRead: 0, finale: false, asked: false, ...o });

describe('actions de Mochi', () => {
  it('extrait les actions et nettoie le texte', () => {
    const r = parseActions('On joue ? <action type="open" app="chess"/> Et regarde ça <action type="highlight" app="radio"></action>');
    expect(r.clean).toBe('On joue ? Et regarde ça');
    expect(r.actions).toEqual([
      { type: 'open', app: 'chess', params: {} },
      { type: 'highlight', app: 'radio', params: {} },
    ]);
  });
  it('paramètres et actions inconnues', () => {
    const r = parseActions('<action type="open" app="notes" note="pip"/><action type="delete" app="files"/>');
    expect(r.actions).toEqual([{ type: 'open', app: 'notes', params: { note: 'pip' } }]);
    expect(r.clean).toBe('');
  });
  it('masque une balise incomplète pendant le streaming', () => {
    expect(visiblePart('Bonjour <act')).toBe('Bonjour');
    expect(visiblePart('Bonjour <action type="open" ap')).toBe('Bonjour');
    expect(visiblePart('a < b')).toBe('a < b');
  });
  it('reconnaît la bonne question', () => {
    expect(TRUE_QUESTION.test('Est-ce que c’est toi le Veilleur ?')).toBe(true);
    expect(TRUE_QUESTION.test('es-tu le veilleur')).toBe(true);
    expect(TRUE_QUESTION.test("T'es le Veilleur ?")).toBe(true);
    expect(TRUE_QUESTION.test('Le Veilleur existe ?')).toBe(false);
  });
});

describe('Mochi hors ligne', () => {
  it('répond à des mots-clés et agit sur l’OS', () => {
    expect(offlineReply('On fait une partie d’échecs ?', st())).toContain('app="chess"');
    expect(offlineReply('Où est Iris ?', st())).toContain('îlot');
    expect(offlineReply('Parle-moi du brumeloup', st())).toContain('creature="brumeloup"');
  });
  it('indices progressifs sans jamais donner le mot de passe', () => {
    const a = offlineReply('un indice ?', st());
    const b = offlineReply('encore un indice ?', st());
    expect(a).not.toBe(b);
    for (let i = 0; i < 20; i++) expect(offlineReply('aide pour le mot de passe', st({ secrets: ['hidden'] })).toUpperCase()).not.toContain('NOCTURNE');
  });
  it('ne révèle sa nature qu’après la finale', () => {
    expect(offlineReply('qui es-tu ?', st())).not.toContain('Veilleur');
    expect(offlineReply('qui es-tu ?', st({ finale: true }))).toContain('Veilleur');
  });
  it('toujours une réponse', () => {
    expect(offlineReply('zzzz', st()).length).toBeGreaterThan(10);
  });
});

describe('Mochi hors ligne : mémoire et contexte', () => {
  beforeEach(() => resetPipMemory());
  it('retient le prénom du visiteur', () => {
    expect(offlineReply('Je m’appelle Liam', st())).toContain('Liam');
    expect(offlineReply('salut', st())).toContain('Liam');
    resetPipMemory();
    expect(offlineReply('je suis perdu', st())).not.toContain('Perdu');
  });
  it('« oui » exécute la proposition précédente', () => {
    const q = offlineReply('je suis triste', st());
    expect(q).toContain('?');
    expect(offlineReply('oui', st())).toMatch(/app="(chess|radio)"/);
  });
  it('suit le sujet en cours pour une créature', () => {
    offlineReply('parle-moi du brumeloup', st());
    expect(offlineReply('et il mange quoi', st())).toContain('omnivore');
  });
  it('« ça va » après « et toi ? » n’est pas pris pour une question', () => {
    offlineReply('comment tu vas ?', st());
    expect(offlineReply('ça va', st())).toMatch(/Tant mieux|Parfait/);
  });
  it('connaît la météo, l’heure et la progression', () => {
    expect(offlineReply('quel temps fait-il ?', st())).toMatch(/°C|degrés/);
    expect(offlineReply('quelle heure est-il ?', st())).toMatch(/Il est \d+ h/);
    expect(offlineReply('où j’en suis ?', st({ secrets: ['hidden', 'trash'] }))).toContain('2 secrets sur 12');
  });
  it('après deux incompréhensions, propose un indice', () => {
    offlineReply('xqzw', st());
    expect(offlineReply('plop plop', st())).toContain('indice');
    expect(offlineReply('oui', st()).length).toBeGreaterThan(20);
  });
  it('ne répète pas deux fois de suite la même blague', () => {
    expect(offlineReply('une blague', st())).not.toBe(offlineReply('une autre blague', st()));
  });
});
