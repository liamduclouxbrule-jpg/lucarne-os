import { useEffect, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { openApp } from '../../os/apps';
import { useOS } from '../../os/store';
import { discover } from '../../os/secrets';
import { now } from '../../os/time';
import { useVfs, openPath } from '../../content/useVfs';
import { complete, INITIAL_CWD, promptFor, run, type Line } from './shell';
import { sfx } from '../../os/sound';
import './terminal.css';

const WELCOME: Line[] = [
  { text: 'Lucarne OS 4.2 « Brume » — lsh 1.0', cls: 'accent' },
  { text: 'Session invitée sur l’ordinateur d’Iris. Tape « help » pour commencer.', cls: 'dim' },
  { text: '' },
];

const sharedHistory: string[] = [];

export default function TerminalApp({ phone }: AppProps) {
  const root = useVfs();
  const unlocked = useOS((s) => s.progress.veilleurOpen);
  const secrets = useOS((s) => s.secrets.length);
  const makingOf = useOS((s) => s.progress.finale);
  const [lines, setLines] = useState<Line[]>(WELCOME);
  const [cwd, setCwd] = useState(INITIAL_CWD);
  const [input, setInput] = useState('');
  const [hIdx, setHIdx] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  const ctx = () => ({ cwd, root, unlocked, history: sharedHistory, now: now(), secrets, makingOf });

  const submit = (cmd: string) => {
    const res = run(cmd, ctx());
    if (cmd.trim()) sharedHistory.push(cmd.trim());
    setHIdx(null);
    setInput('');
    if (res.clear) {
      setLines([]);
      return;
    }
    setLines((l): Line[] => [...l, { text: `${promptFor(cwd)} ${cmd}`, cls: 'dim' as const }, ...res.out].slice(-600));
    if (res.cwd) setCwd(res.cwd);
    for (const e of res.effects ?? []) {
      if (e.type === 'open') openApp(e.app, e.props);
      else if (e.type === 'openPath') openPath(e.path);
      else if (e.type === 'secret') discover(e.id);
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit(input);
    else if (e.key === 'Tab') {
      e.preventDefault();
      tab();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      hist(-1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      hist(1);
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    } else if (e.key.length === 1) sfx('type');
  };

  const tab = () => {
    const r = complete(input, ctx());
    setInput(r.line);
    if (r.options.length > 1) setLines((l): Line[] => [...l, { text: `${promptFor(cwd)} ${input}`, cls: 'dim' as const }, { text: r.options.join('    ') }]);
    inputRef.current?.focus();
  };
  const hist = (dir: number) => {
    if (!sharedHistory.length) return;
    const i = hIdx === null ? (dir < 0 ? sharedHistory.length - 1 : null) : hIdx + dir;
    if (i === null || i >= sharedHistory.length) {
      setHIdx(null);
      setInput('');
    } else {
      const j = Math.max(0, i);
      setHIdx(j);
      setInput(sharedHistory[j]);
    }
    inputRef.current?.focus();
  };

  return (
    <div className="term" onClick={() => window.getSelection()?.toString() || inputRef.current?.focus()}>
      <div className="term-scroll scroll" ref={scrollRef} role="log" aria-live="polite" aria-label="Sortie du terminal">
        {lines.map((l, i) => (
          <div key={i} className={`term-line is-${l.cls ?? 'out'}`}>
            {l.text || ' '}
          </div>
        ))}
        <div className="term-input-row">
          <span className="term-prompt">{promptFor(cwd)}</span>
          <input
            ref={inputRef}
            className="term-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            autoFocus={!phone}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-label="Commande"
          />
        </div>
      </div>
      {phone && (
        <div className="term-keys">
          <button className="btn btn-sm" onClick={tab}>
            Tab
          </button>
          <button className="btn btn-sm" onClick={() => hist(-1)} aria-label="Commande précédente">
            ↑
          </button>
          <button className="btn btn-sm" onClick={() => hist(1)} aria-label="Commande suivante">
            ↓
          </button>
          <button className="btn btn-sm" onClick={() => submit('help')}>
            help
          </button>
          <button className="btn btn-sm" onClick={() => submit('ls')}>
            ls
          </button>
        </div>
      )}
    </div>
  );
}
