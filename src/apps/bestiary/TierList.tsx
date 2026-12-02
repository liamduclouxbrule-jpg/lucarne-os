import { useEffect, useMemo, useRef, useState } from 'react';
import { CREATURES, creatureById } from '../../world/creatures';
import { creatureSVG } from '../../world/genome';
import { useOS, useUI } from '../../os/store';
import { Glyph } from '../../os/icons';
import { sfx } from '../../os/sound';
import { decodeTiers, emptyTiers, encodeTiers, TIERS, unranked, type Tier, type TierState } from './tierCodec';
import { applyFilters, Filters, type FilterState } from './Filters';

const KEY = 'lucarne:tier';
const TIER_COLORS: Record<Tier, string> = { S: '#f2542d', A: '#f2b134', B: '#6c8a2e', C: '#0fa3a3', D: '#8b5cf6' };
const TIER_LABELS: Record<Tier, string> = { S: 'Sublime', A: 'Adorable', B: 'Bien', C: 'Curieux', D: 'Discret' };

const svgCache = new Map<string, string>();
export function miniSvg(id: string) {
  let s = svgCache.get(id);
  if (!s) {
    s = creatureSVG(creatureById(id)!, { uid: 'tl' + id });
    svgCache.set(id, s);
  }
  return s;
}

function load(): TierState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return decodeTiers(raw);
  } catch {
    /* stockage indisponible */
  }
  return emptyTiers();
}

type Zone = Tier | 'pool';
interface Drag {
  id: string;
  x: number;
  y: number;
  zone: Zone | null;
  index: number;
}

export function TierList({ initial }: { initial?: string }) {
  const [tiers, setTiers] = useState<TierState>(() => (initial ? decodeTiers(initial) : load()));
  const [filters, setFilters] = useState<FilterState>({ habitats: [], rarities: [], activities: [], sizes: [], q: '', sort: 'nom' });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const start = useRef<{ id: string; x: number; y: number; pointerId: number } | null>(null);
  const discovered = useOS((s) => s.progress.discovered);

  useEffect(() => {
    if (initial) queueMicrotask(() => setTiers(decodeTiers(initial)));
  }, [initial]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, encodeTiers(tiers));
    } catch {
      /* stockage indisponible */
    }
  }, [tiers]);

  const pool = useMemo(() => {
    const ids = new Set(unranked(tiers));
    return applyFilters(CREATURES.filter((c) => ids.has(c.id) && discovered.includes(c.id)), filters).map((c) => c.id);
  }, [tiers, filters, discovered]);

  const moveTo = (id: string, zone: Zone, index = Infinity) => {
    setTiers((t) => {
      const next: TierState = { S: t.S.filter((x) => x !== id), A: t.A.filter((x) => x !== id), B: t.B.filter((x) => x !== id), C: t.C.filter((x) => x !== id), D: t.D.filter((x) => x !== id) };
      if (zone !== 'pool') {
        const arr = [...next[zone]];
        arr.splice(Math.min(index, arr.length), 0, id);
        next[zone] = arr;
      }
      return next;
    });
    sfx('click');
  };

  const locate = (x: number, y: number): { zone: Zone | null; index: number } => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const row = el?.closest('[data-drop]') as HTMLElement | null;
    if (!row) return { zone: null, index: 0 };
    const zone = row.dataset.drop as Zone;
    const tokens = [...row.querySelectorAll<HTMLElement>('[data-token]')].filter((t) => t.dataset.token !== start.current?.id);
    let index = tokens.length;
    for (let i = 0; i < tokens.length; i++) {
      const r = tokens[i].getBoundingClientRect();
      if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) {
        index = i;
        break;
      }
    }
    return { zone, index };
  };

  const onTokenDown = (id: string) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    start.current = { id, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onTokenMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    if (!drag && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    const { zone, index } = locate(e.clientX, e.clientY);
    setDrag({ id: s.id, x: e.clientX, y: e.clientY, zone, index });
  };
  const onTokenUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (drag) {
      if (drag.zone) moveTo(drag.id, drag.zone, drag.index);
      setDrag(null);
    } else {
      setSel((cur) => (cur === s.id ? null : s.id));
    }
    void e;
  };

  // Clavier : avec une créature sélectionnée, S/A/B/C/D la classe, 0 ou Suppr la retire.
  useEffect(() => {
    if (!sel) return;
    const h = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      if ((TIERS as readonly string[]).includes(k)) {
        moveTo(sel, k as Tier);
        setSel(null);
      } else if (k === '0' || e.key === 'Delete' || e.key === 'Backspace') {
        moveTo(sel, 'pool');
        setSel(null);
      } else if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [sel]);

  const token = (id: string) => {
    const c = creatureById(id)!;
    return (
      <button
        key={id}
        data-token={id}
        className={`tl-token${sel === id ? ' is-sel' : ''}${drag?.id === id ? ' is-dragging' : ''}`}
        onPointerDown={onTokenDown(id)}
        onPointerMove={onTokenMove}
        onPointerUp={onTokenUp}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
        }}
        onKeyDown={(e) => e.key === 'Enter' && setSel((cur) => (cur === id ? null : id))}
        title={`${c.name} — touche pour sélectionner, glisse pour classer`}
        aria-label={c.name}
        aria-pressed={sel === id}
      >
        <span className="tl-token-art" dangerouslySetInnerHTML={{ __html: miniSvg(id) }} />
        <span className="tl-token-name">{c.name}</span>
      </button>
    );
  };

  const rowItems = (ids: string[], zone: Zone) => {
    const items = ids.map(token);
    if (drag && drag.zone === zone) {
      // l'indice est calculé sans la créature déplacée : on le reporte sur la liste complète
      let pos = 0;
      let seen = 0;
      while (pos < ids.length && seen < drag.index) {
        if (ids[pos] !== drag.id) seen++;
        pos++;
      }
      items.splice(pos, 0, <span key="__ph" className="tl-placeholder" aria-hidden="true" />);
    }
    return items;
  };

  const share = async () => {
    const url = `${location.origin}${location.pathname}#tl=${encodeTiers(tiers)}`;
    try {
      await navigator.clipboard.writeText(url);
      useUI.getState().notify({ icon: 'info', title: 'Lien copié', body: 'Ta tier list est encodée dans le lien. Partage-le !', timeout: 4000 });
    } catch {
      /* presse-papiers indisponible */
    }
    setLink(url);
  };

  const exportPng = async () => {
    const W = 1200;
    const rowH = 118;
    const head = 90;
    const perRow = 10;
    const heights = TIERS.map((k) => Math.max(1, Math.ceil(tiers[k].length / perRow)) * rowH);
    const H = head + heights.reduce((a, b) => a + b, 0) + 50;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d')!;
    x.fillStyle = '#f5f0e6';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#1b2130';
    x.font = '600 34px Fraunces, Georgia, serif';
    x.fillText('Ma tier list des créatures de Velune', 30, 56);
    let y = head;
    for (const [i, k] of TIERS.entries()) {
      const h = heights[i];
      x.fillStyle = TIER_COLORS[k];
      x.fillRect(20, y, 100, h - 8);
      x.fillStyle = '#fff';
      x.font = '800 48px Fraunces, Georgia, serif';
      x.textAlign = 'center';
      x.fillText(k, 70, y + h / 2 + 8);
      x.font = '700 13px Atkinson, sans-serif';
      x.fillText(TIER_LABELS[k], 70, y + h / 2 + 30);
      x.textAlign = 'left';
      x.fillStyle = '#ece5d6';
      x.fillRect(124, y, W - 144, h - 8);
      const imgs = await Promise.all(
        tiers[k].map(
          (id) =>
            new Promise<HTMLImageElement>((res) => {
              const im = new Image();
              im.onload = () => res(im);
              im.onerror = () => res(im);
              im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(creatureSVG(creatureById(id)!, { uid: 'png' + id, px: 200 }))}`;
            }),
        ),
      );
      imgs.forEach((im, j) => {
        const col = j % perRow;
        const row = Math.floor(j / perRow);
        if (im.naturalWidth) x.drawImage(im, 134 + col * 104, y + 6 + row * rowH, 96, 96);
      });
      y += h;
    }
    x.fillStyle = '#6a7182';
    x.font = 'italic 15px Fraunces, Georgia, serif';
    x.fillText('Lucarne OS — d’après le bestiaire d’Iris Morel', 30, H - 18);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = 'tier-list-velune.png';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  return (
    <div className="tierlist">
      <div className="tl-rows">
        {TIERS.map((k) => (
          <div key={k} className={`tl-row${drag?.zone === k ? ' is-over' : ''}`}>
            <button
              className="tl-label"
              style={{ background: TIER_COLORS[k] }}
              onClick={() => {
                if (sel) {
                  moveTo(sel, k);
                  setSel(null);
                }
              }}
              aria-label={`Rang ${k} (${TIER_LABELS[k]})${sel ? ' : y placer la créature sélectionnée' : ''}`}
            >
              <strong>{k}</strong>
              <span>{TIER_LABELS[k]}</span>
            </button>
            <div className="tl-items" data-drop={k}>
              {rowItems(tiers[k], k)}
              {!tiers[k].length && !(drag?.zone === k) && <span className="tl-empty muted small">Glisse une créature ici</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="tl-toolbar">
        <button className="btn btn-sm" onClick={share}>
          <Glyph name="attach" size={14} /> Partager le lien
        </button>
        <button className="btn btn-sm" onClick={exportPng}>
          <Glyph name="download" size={14} /> Exporter en PNG
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => setTiers(emptyTiers())}>
          Tout remettre
        </button>
        {sel && <span className="small muted">Sélection : {creatureById(sel)?.name} — touche un rang ou tape S, A, B, C, D.</span>}
      </div>
      {link && (
        <div className="tl-link">
          <input className="field" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Lien de partage" />
          <button className="btn btn-sm btn-ghost" onClick={() => setLink(null)} aria-label="Fermer">
            <Glyph name="close" size={14} />
          </button>
        </div>
      )}
      <Filters value={filters} onChange={setFilters} compact />
      <div className={`tl-pool${drag?.zone === 'pool' ? ' is-over' : ''}`} data-drop="pool" aria-label="Créatures non classées">
        {rowItems(pool, 'pool')}
        {!pool.length && <span className="muted small">Aucune créature disponible : classe-les toutes, ou découvre-en d’autres sur l’île.</span>}
      </div>
      {drag && (
        <div className="tl-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span dangerouslySetInnerHTML={{ __html: miniSvg(drag.id) }} />
        </div>
      )}
    </div>
  );
}
