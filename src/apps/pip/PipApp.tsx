import { useEffect, useRef, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { openApp, isAvailable } from '../../os/apps';
import type { AppId } from '../../os/appIds';
import { useOS, useUI } from '../../os/store';
import { discover } from '../../os/secrets';
import { sfx } from '../../os/sound';
import { Glyph, PipAvatar } from '../../os/icons';
import { ALLOWED_APPS, parseActions, TRUE_QUESTION, visiblePart, type PipAction } from './actions';
import { GREETING, offlineReply, SUGGESTIONS, trueAnswer, type PipState } from './offline';
import './pip.css';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
}
const KEY = 'lucarne:pip-chat';
const DAILY = 30;
let onlineKnownDown = false;

function loadMsgs(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

function pipState(): PipState {
  const s = useOS.getState();
  return { secrets: s.secrets, fragments: s.progress.fragments, notesRead: s.progress.notesRead.length, finale: s.progress.finale, asked: s.progress.pipAsked };
}

export function runActions(actions: PipAction[]) {
  for (const a of actions) {
    if (!ALLOWED_APPS.includes(a.app)) continue;
    const app = a.app as AppId;
    if (!isAvailable(app)) continue;
    if (a.type === 'highlight') {
      useUI.getState().setHighlight(app);
      window.setTimeout(() => useUI.getState().highlight === app && useUI.getState().setHighlight(null), 5000);
    } else {
      const p: Record<string, unknown> = {};
      if (a.params.note) p.note = a.params.note;
      if (a.params.creature) p.creature = a.params.creature;
      if (a.params.region) p.region = a.params.region;
      window.setTimeout(() => openApp(app, Object.keys(p).length ? p : undefined), 500);
    }
  }
}

async function typewrite(text: string, onText: (t: string) => void) {
  const words = text.split(/(\s+)/);
  let out = '';
  for (const w of words) {
    out += w;
    onText(out);
    await new Promise((r) => window.setTimeout(r, 18 + Math.random() * 30));
  }
}

export default function PipApp(_p: AppProps) {
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    const m = loadMsgs();
    return m.length ? m : [{ role: 'assistant', content: GREETING(pipState()) }];
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const finale = useOS((s) => s.progress.finale);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-40)));
    } catch {
      /* stockage indisponible */
    }
    scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: 'smooth' });
  }, [msgs]);

  const setLast = (content: string) => setMsgs((m) => [...m.slice(0, -1), { role: 'assistant', content }]);

  const askOnline = async (history: Msg[]): Promise<string | null> => {
    if (onlineKnownDown) return null;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 9000);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history, state: pipState(), visitor: useOS.getState().visitorId }),
        signal: ctrl.signal,
      });
      if (!res.ok || res.headers.get('x-pip') !== 'online' || !res.body) {
        if (res.headers.get('x-pip') === 'offline' && (await res.text()) === 'no-key') onlineKnownDown = true;
        return null;
      }
      window.clearTimeout(timer);
      setOnline(true);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        full += dec.decode(value, { stream: true });
        setLast(visiblePart(full));
      }
      return full.trim() ? full : null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput('');
    setBusy(true);
    sfx('click');
    const history: Msg[] = [...msgs, { role: 'user', content: t }];
    setMsgs([...history, { role: 'assistant', content: '' }]);
    const count = useOS.getState().bumpChat();
    let raw: string | null;
    if (count > DAILY) {
      raw = 'J’ai beaucoup parlé aujourd’hui, mon œil fatigue un peu. Reviens demain ? En attendant, les carnets d’Iris ont plein de réponses. <action type="highlight" app="notes"/>';
    } else if (TRUE_QUESTION.test(t)) {
      useOS.getState().patchProgress({ pipAsked: true });
      raw = trueAnswer(pipState());
      window.setTimeout(() => discover('question'), 1600);
    } else {
      raw = await askOnline(history.filter((m) => m.content));
      if (raw === null) setOnline(false);
    }
    if (raw === null) {
      await new Promise((r) => window.setTimeout(r, 350));
      raw = offlineReply(t, pipState());
      await typewrite(parseActions(raw).clean, setLast);
    } else if (count > DAILY || TRUE_QUESTION.test(t)) {
      await typewrite(parseActions(raw).clean, setLast);
    }
    const { clean, actions } = parseActions(raw);
    setLast(clean);
    runActions(actions);
    sfx('notify');
    setBusy(false);
  };

  return (
    <div className="pip">
      <header className="pip-head">
        <div className="pip-portrait">
          <PipAvatar size={54} awake={finale} />
        </div>
        <div>
          <div className="title-font pip-name">Pip{finale ? ' · le Veilleur' : ''}</div>
          <div className="pip-status small">
            <span className={`pip-dot${busy ? ' is-busy' : ''}`} /> {busy ? 'réfléchit…' : online === false ? 'en veille douce (hors ligne)' : 'éveillé'}
          </div>
        </div>
      </header>
      <div className="pip-log scroll" ref={scroll} role="log" aria-live="polite" aria-label="Conversation avec Pip">
        {msgs.map((m, i) => (
          <div key={i} className={`pip-msg is-${m.role}`}>
            {m.role === 'assistant' && <PipAvatar size={28} awake={finale} />}
            <div className="pip-bubble">{m.content || <span className="pip-typing"><span /><span /><span /></span>}</div>
          </div>
        ))}
      </div>
      {msgs.length < 3 && (
        <div className="pip-suggest">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" onClick={() => send(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="pip-input"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input className="field" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Écris à Pip…" aria-label="Message pour Pip" maxLength={500} />
        <button className="btn btn-primary btn-icon" type="submit" disabled={busy || !input.trim()} aria-label="Envoyer">
          <Glyph name="send" />
        </button>
      </form>
    </div>
  );
}
