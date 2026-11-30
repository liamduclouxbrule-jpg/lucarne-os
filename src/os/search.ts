import type { AppId } from './appIds';

export interface SearchItem {
  key: string;
  label: string;
  sub: string;
  kind: 'app' | 'creature' | 'file' | 'mail' | 'note';
  app?: AppId;
  run: () => void;
}

type Provider = (q: string) => Promise<SearchItem[]>;
const providers: Provider[] = [];

/** Les applis de contenu (fichiers, mails, notes) s'enregistrent ici, chargées à la demande. */
export const registerSearch = (p: Provider) => providers.push(p);

let contentLoaded: Promise<unknown> | null = null;
export async function searchExtra(q: string): Promise<SearchItem[]> {
  contentLoaded ??= import('../content/searchIndex').catch(() => null);
  await contentLoaded;
  const all = await Promise.all(providers.map((p) => p(q).catch(() => [])));
  return all.flat();
}
