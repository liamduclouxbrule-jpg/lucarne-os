import { useEffect } from 'react';
import { useUI, type Notice } from './store';
import { Glyph, PipAvatar } from './icons';
import { creatureById } from '../world/creatures';
import { creatureSVG } from '../world/genome';

function NoticeCard({ n }: { n: Notice }) {
  const dismiss = useUI((s) => s.dismiss);
  useEffect(() => {
    if (!n.timeout) return;
    const t = window.setTimeout(() => dismiss(n.id), n.timeout);
    return () => window.clearTimeout(t);
  }, [n.id, n.timeout, dismiss]);
  return (
    <div className={`notice is-${n.icon ?? 'info'}`} role="status" aria-live="polite">
      <span className="notice-tape" aria-hidden="true" />
      <div className="notice-icon">
        {n.icon === 'creature' && n.creature ? (
          <span className="notice-creature" dangerouslySetInnerHTML={{ __html: creatureSVG(creatureById(n.creature)!, { animated: true, uid: 'nt' + n.id }) }} />
        ) : n.icon === 'pip' ? <PipAvatar size={40} /> : n.icon === 'secret' ? <span className="notice-star"><Glyph name="star" size={22} /></span> : <span className="notice-glyph"><Glyph name={n.icon === 'mail' ? 'attach' : 'eye'} size={20} /></span>}
      </div>
      <div className="notice-main">
        <div className="notice-title">{n.title}</div>
        {n.body && <div className="notice-body">{n.body}</div>}
        {n.actions && (
          <div className="notice-actions">
            {n.actions.map((a) => (
              <button
                key={a.label}
                className={`btn ${a.primary ? 'btn-primary' : 'btn-ghost'} btn-sm`}
                onClick={() => {
                  a.run();
                  dismiss(n.id);
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button className="notice-x" aria-label="Fermer la notification" onClick={() => dismiss(n.id)}>
        <Glyph name="close" size={14} />
      </button>
    </div>
  );
}

export function Notices() {
  const notices = useUI((s) => s.notices);
  return (
    <div className="notices" role="region" aria-label="Notifications">
      {notices.map((n) => (
        <NoticeCard key={n.id} n={n} />
      ))}
    </div>
  );
}
