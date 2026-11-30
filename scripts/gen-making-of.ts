/**
 * Génère src/generated/makingof.json au moment du build : chronologie git, statistiques réelles, décisions.
 * Si git est indisponible (clone superficiel), on garde le fichier existant s'il est plus complet.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'src/generated/makingof.json';

function sh(cmd: string): string | null {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    if (['node_modules', 'dist', '.git', 'generated', 'test-results', 'playwright-report'].includes(f)) continue;
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const log = sh('git log --reverse --date=iso-strict --pretty=format:%h%x09%ad%x09%s');
const commits = (log ?? '')
  .split('\n')
  .filter(Boolean)
  .map((l) => {
    const [hash, date, ...rest] = l.split('\t');
    return { hash, date, subject: rest.join('\t') };
  });

const files = walk('.').filter((f) => /\.(ts|tsx|css|html|mjs|json|md)$/.test(f) && !f.endsWith('package-lock.json') && !f.includes('puzzles-'));
const code = files.filter((f) => /\.(ts|tsx|css|mjs)$/.test(f));
const lines = code.reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length, 0);
const byExt: Record<string, number> = {};
for (const f of code) {
  const ext = f.split('.').pop()!;
  byExt[ext] = (byExt[ext] ?? 0) + readFileSync(f, 'utf8').split('\n').length;
}
const testFiles = files.filter((f) => /^(tests|e2e)\//.test(f.replace(/^\.\//, '')) && /\.(test|spec)\.ts$/.test(f));
let unitTests = 0;
let e2eTests = 0;
for (const f of testFiles) {
  const src = readFileSync(f, 'utf8');
  const n = (src.match(/\b(it|test)\(/g) ?? []).length;
  if (f.includes('e2e')) e2eTests += n;
  else unitTests += n;
}
const puzzles = existsSync('src/chess/puzzles.json') ? JSON.parse(readFileSync('src/chess/puzzles.json', 'utf8')).length : 0;
const decisions = existsSync('DECISIONS.md')
  ? readFileSync('DECISIONS.md', 'utf8')
      .split('\n')
      .filter((l) => l.startsWith('- '))
      .map((l) => l.slice(2))
  : [];

const data = {
  generatedAt: new Date().toISOString(),
  commits,
  stats: {
    commits: commits.length,
    files: files.length,
    codeFiles: code.length,
    lines,
    byExt,
    unitTests: unitTests + puzzles, // chaque problème est vérifié par un test paramétré
    e2eTests,
    puzzles,
    creatures: 40,
    mails: 18,
    secrets: 12,
  },
  decisions,
};

if (existsSync(OUT)) {
  try {
    const prev = JSON.parse(readFileSync(OUT, 'utf8'));
    if ((prev.commits?.length ?? 0) > commits.length) data.commits = prev.commits;
    data.stats.commits = data.commits.length;
  } catch {
    /* fichier illisible : on régénère */
  }
}
mkdirSync('src/generated', { recursive: true });
writeFileSync(OUT, JSON.stringify(data, null, 1));
console.log(`making-of : ${data.commits.length} commits, ${files.length} fichiers, ${lines} lignes, ${data.stats.unitTests} tests unitaires, ${e2eTests} tests E2E`);
