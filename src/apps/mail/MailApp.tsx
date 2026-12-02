import { useEffect, useMemo, useState } from 'react';
import type { AppProps } from '../../os/apps';
import { isAvailable, openApp } from '../../os/apps';
import { useOS, useUI } from '../../os/store';
import { discover } from '../../os/secrets';
import { Glyph } from '../../os/icons';
import { useElementWidth } from '../../os/hooks';
import { MAILS, MAIL_FOLDERS, type Attachment, type Mail } from '../../content/mails';
import { formatWorldDate, relativeDays, worldDate } from '../../content/calendar';
import { openPath } from '../../content/useVfs';
import { imageDataUrl } from '../../content/images';
import { HABITATS } from '../../world/island';
import './mail.css';

const sortMails = (a: Mail, b: Mail) => a.daysAgo - b.daysAgo || b.time[0] * 60 + b.time[1] - (a.time[0] * 60 + a.time[1]);

function openAttachment(a: Attachment) {
  if (a.kind === 'image') openApp('viewer', { image: a.image, title: a.name });
  else if (a.kind === 'chess') openApp('chess', { fen: a.fen });
  else if (a.kind === 'map') openApp('map', { region: a.region });
  else openPath(a.path);
}

function AttachmentChip({ a }: { a: Attachment }) {
  const app = a.kind === 'image' ? 'viewer' : a.kind === 'chess' ? 'chess' : a.kind === 'map' ? 'map' : 'files';
  const ok = isAvailable(app);
  const label = a.kind === 'image' ? 'Image' : a.kind === 'chess' ? 'Position d’échecs' : a.kind === 'map' ? `Lieu · ${HABITATS[a.region].name}` : 'Fichier';
  return (
    <button className="ml-att" onClick={() => openAttachment(a)} disabled={!ok} title={ok ? 'Ouvrir' : 'Application indisponible'}>
      {a.kind === 'image' ? <img src={imageDataUrl(a.image)} alt="" className="ml-att-thumb" /> : <span className="ml-att-icon"><Glyph name={a.kind === 'map' ? 'eye' : 'attach'} size={18} /></span>}
      <span className="ml-att-txt">
        <span className="ml-att-name">{a.name}</span>
        <span className="ml-att-kind">{label}</span>
      </span>
    </button>
  );
}

function initials(name: string) {
  return name
    .replace(/[()]/g, '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}
const avatarHue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

function MailView({ m, onBack }: { m: Mail; onBack?: () => void }) {
  const d = worldDate(m.daysAgo, m.time[0], m.time[1]);
  return (
    <article className="ml-view scroll">
      {onBack && (
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          <Glyph name="back" size={14} /> Retour
        </button>
      )}
      <h2 className="ml-subject title-font">{m.subject}</h2>
      <div className="ml-from">
        <span className="ml-avatar" style={{ background: m.auto ? 'var(--ink-3)' : `hsl(${avatarHue(m.from)} 55% 55%)` }} aria-hidden="true">
          {m.from === 'Mochi' ? '◉' : initials(m.from)}
        </span>
        <div>
          <div>
            <strong>{m.from}</strong> <span className="muted small">&lt;{m.fromAddr}&gt;</span>
          </div>
          <div className="muted small">
            à {m.to} · {formatWorldDate(d, true)}
          </div>
        </div>
      </div>
      <div className={`ml-body${m.auto && m.from.startsWith('Balise') ? ' is-auto' : ''}`}>
        {m.body.split('\n\n').map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {m.attachments && (
        <div className="ml-atts">
          <div className="muted small">
            {m.attachments.length} pièce{m.attachments.length > 1 ? 's' : ''} jointe{m.attachments.length > 1 ? 's' : ''}
          </div>
          <div className="ml-att-list">
            {m.attachments.map((a) => (
              <AttachmentChip key={a.name} a={a} />
            ))}
          </div>
        </div>
      )}
      {m.folder !== 'trash' && (
        <div className="ml-actions">
          <button
            className="btn btn-sm"
            onClick={() =>
              useUI.getState().notify({ icon: 'pip', title: 'Mochi', body: 'Ce n’est pas ta boîte mail, petit curieux. Mais je garderai le brouillon pour Iris.', timeout: 5000 })
            }
          >
            <Glyph name="reply" size={14} /> Répondre
          </button>
        </div>
      )}
    </article>
  );
}

export default function MailApp({ props, win, setTitle }: AppProps) {
  const read = useOS((s) => s.progress.mailsRead);
  const [folder, setFolder] = useState<Mail['folder']>('inbox');
  const [current, setCurrent] = useState<string | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const narrow = width === 0 || width < 760;

  useEffect(() => {
    const id = props.mail;
    if (typeof id !== 'string') return;
    const m = MAILS.find((x) => x.id === id);
    if (m)
      queueMicrotask(() => {
        setFolder(m.folder);
        setCurrent(m.id);
      });
  }, [props.mail, win.nonce]);

  const list = useMemo(() => MAILS.filter((m) => m.folder === folder).sort(sortMails), [folder]);
  const selected = MAILS.find((m) => m.id === current && m.folder === folder) ?? (narrow ? null : list[0]);

  useEffect(() => {
    if (!selected) return;
    useOS.getState().markRead('mailsRead', selected.id);
    if (selected.id === 'm99') discover('trash');
    setTitle(`Courrier — ${selected.subject}`);
  }, [selected, setTitle]);

  const unread = (f: Mail['folder']) => MAILS.filter((m) => m.folder === f && !read.includes(m.id)).length;

  const folders = (
    <nav className={narrow ? 'tabs ml-tabs' : 'ml-folders'} aria-label="Dossiers" role={narrow ? 'tablist' : undefined}>
      {!narrow && <div className="ml-account muted small">iris@anse-du-phare.vel</div>}
      {MAIL_FOLDERS.map((f) => (
        <button
          key={f.id}
          role={narrow ? 'tab' : undefined}
          aria-selected={narrow ? folder === f.id : undefined}
          className={narrow ? 'tab' : `ml-folder${folder === f.id ? ' is-on' : ''}`}
          onClick={() => {
            setFolder(f.id);
            setCurrent(null);
          }}
        >
          <Glyph name={f.id === 'trash' ? 'trash' : f.id === 'sent' ? 'send' : 'folder'} size={15} />
          <span>{f.label}</span>
          {f.id === 'inbox' && unread('inbox') > 0 && <span className="ml-badge">{unread('inbox')}</span>}
        </button>
      ))}
    </nav>
  );

  const listPane = (
    <div className="ml-list scroll" role="listbox" aria-label="Messages">
      {list.map((m) => (
        <button key={m.id} role="option" aria-selected={selected?.id === m.id} className={`ml-row${selected?.id === m.id ? ' is-on' : ''}${read.includes(m.id) ? '' : ' is-unread'}`} onClick={() => setCurrent(m.id)}>
          <span className="ml-row-top">
            <span className="ml-row-from">{folder === 'sent' ? `À : ${m.to}` : m.from}</span>
            <span className="ml-row-date">{relativeDays(m.daysAgo)}</span>
          </span>
          <span className="ml-row-subject">
            {m.attachments && <Glyph name="attach" size={13} />} {m.subject}
          </span>
          <span className="ml-row-snippet">{m.body.replace(/\s+/g, ' ').slice(0, 90)}</span>
        </button>
      ))}
      {folder === 'trash' && <div className="muted small ml-trash-note">Les messages de la corbeille sont conservés 30 jours.</div>}
    </div>
  );

  return (
    <div className={`mail${narrow ? ' is-narrow' : ''}`} ref={ref}>
      {narrow ? (
        selected ? (
          <MailView m={selected} onBack={() => setCurrent(null)} />
        ) : (
          <div className="ml-narrow">
            {folders}
            {listPane}
          </div>
        )
      ) : (
        <>
          {folders}
          {listPane}
          {selected ? <MailView m={selected} /> : <div className="empty">Aucun message.</div>}
        </>
      )}
    </div>
  );
}
