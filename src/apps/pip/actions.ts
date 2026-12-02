/**
 * Actions structurées que Mochi peut émettre dans ses réponses :
 *   <action type="open" app="chess"/>   <action type="open" app="notes" note="pip"/>
 *   <action type="highlight" app="radio"/>
 * Le texte affiché est nettoyé de ces balises ; les actions sont exécutées par le client.
 */
export interface PipAction {
  type: 'open' | 'highlight';
  app: string;
  params: Record<string, string>;
}

const TAG = /<action\b([^>]*?)\/?>(?:<\/action>)?/g;
const ATTR = /(\w+)\s*=\s*"([^"]*)"/g;

export function parseActions(text: string): { clean: string; actions: PipAction[] } {
  const actions: PipAction[] = [];
  const clean = text.replace(TAG, (_m, attrs: string) => {
    const a: Record<string, string> = {};
    for (const m of attrs.matchAll(ATTR)) a[m[1]] = m[2];
    if ((a.type === 'open' || a.type === 'highlight') && a.app) {
      const { type, app, ...params } = a;
      actions.push({ type: type as PipAction['type'], app, params });
    }
    return '';
  });
  return { clean: clean.replace(/ {2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), actions };
}

/** Pendant le streaming : masque une balise encore incomplète en fin de texte. */
export function visiblePart(streamed: string): string {
  const open = streamed.lastIndexOf('<action');
  const partialStart = streamed.lastIndexOf('<');
  let s = streamed;
  if (open !== -1 && streamed.indexOf('>', open) === -1) s = streamed.slice(0, open);
  else if (partialStart !== -1 && streamed.indexOf('>', partialStart) === -1 && '<action'.startsWith(streamed.slice(partialStart))) s = streamed.slice(0, partialStart);
  return parseActions(s).clean;
}

export const ALLOWED_APPS = ['pip', 'mail', 'notes', 'files', 'bestiary', 'map', 'chess', 'radio', 'terminal', 'sketch', 'settings'];

/** Question « sur sa vraie nature » (secret n°11). */
export const TRUE_QUESTION = /(es[- ]tu|t['’]es|est[- ]ce (que )?(c['’]est )?toi|c['’]est toi|serais[- ]tu|tu es)\b[^?]*\bveilleur/i;
