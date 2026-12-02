import { creatureById } from '../world/creatures';
import { creatureSVG } from '../world/genome';
import { HABITATS } from '../world/island';

/** Les images du disque d'Iris sont toutes générées (aucun fichier image). */
export type ImageRef =
  | { type: 'photo'; creature: string }
  | { type: 'croquis'; creature: string }
  | { type: 'blur' }
  | { type: 'prints' }
  | { type: 'veilleur' }
  | { type: 'user'; path: string };

const inner = (svg: string) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

export function imageSVG(ref: ImageRef): string {
  switch (ref.type) {
    case 'photo': {
      const c = creatureById(ref.creature)!;
      const h = HABITATS[c.habitat];
      const night = c.activity === 'nocturne';
      const sky = night ? ['#0d1630', '#283a66'] : ['#9cc8dc', '#f1e2c2'];
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs><linearGradient id="ps" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
<radialGradient id="pv" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient></defs>
<rect width="400" height="300" fill="url(#ps)"/>
<path d="M0 210 Q100 180 200 200 T400 190 V300 H0Z" fill="${h.color}" opacity=".85"/>
<path d="M0 240 Q120 220 240 236 T400 230 V300 H0Z" fill="${h.color}"/>
<path d="M0 240 Q120 220 240 236 T400 230 V300 H0Z" fill="#000" opacity=".18"/>
<g transform="translate(120 66) scale(5)" shape-rendering="crispEdges">${inner(creatureSVG(c, { uid: 'ph' + c.id, shadow: true }))}</g>
<rect width="400" height="300" fill="url(#pv)"/>
<text x="384" y="286" text-anchor="end" font-family="monospace" font-size="14" fill="#ffb347" opacity=".9">${c.first.split('-').reverse().join(' ')}</text>
</svg>`;
    }
    case 'croquis': {
      const c = creatureById(ref.creature)!;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#f4ecd9"/>
<g stroke="#2a6f8f" stroke-opacity=".12">${Array.from({ length: 14 }, (_, i) => `<line x1="0" x2="400" y1="${22 + i * 20}" y2="${22 + i * 20}"/>`).join('')}</g>
<line x1="36" x2="36" y1="0" y2="300" stroke="#f2542d" stroke-opacity=".35"/>
<g transform="translate(128 40) scale(4.6)" shape-rendering="crispEdges" style="filter:grayscale(1) sepia(.7) contrast(1.15)">${inner(creatureSVG(c, { uid: 'cq' + c.id }))}</g>
<text x="56" y="272" font-family="Fraunces, Georgia, serif" font-style="italic" font-size="20" fill="#3d3326">${c.name}</text>
<text x="56" y="290" font-family="Georgia, serif" font-style="italic" font-size="12" fill="#6b5c45">${c.latin} — ${c.size} cm</text>
<path d="M300 250 h70 M300 246 v8 M335 248 v4 M370 246 v8" stroke="#3d3326" stroke-width="1.2"/>
<text x="335" y="268" text-anchor="middle" font-family="Georgia, serif" font-size="10" fill="#3d3326">10 cm</text>
</svg>`;
    }
    case 'blur':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs><filter id="bl"><feGaussianBlur stdDeviation="7"/></filter><filter id="gr"><feTurbulence baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .25 0"/></filter>
<linearGradient id="bs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07101f"/><stop offset="1" stop-color="#1b2a48"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#bs)"/>
<path d="M0 230 Q200 210 400 236 V300 H0Z" fill="#0a1424"/>
<g filter="url(#bl)" opacity=".9"><ellipse cx="236" cy="118" rx="46" ry="58" fill="#30406e"/>
<circle cx="236" cy="108" r="9" fill="#ffcf5a"/><circle cx="216" cy="120" r="5" fill="#ffcf5a"/><circle cx="256" cy="120" r="5" fill="#ffcf5a"/><circle cx="226" cy="94" r="3.5" fill="#ffcf5a"/><circle cx="246" cy="94" r="3.5" fill="#ffcf5a"/></g>
<rect width="400" height="300" filter="url(#gr)"/>
<text x="12" y="22" font-family="monospace" font-size="13" fill="#9fe3ff">PIÈGE 3 · CHENAL · 03:07:44</text>
<text x="388" y="290" text-anchor="end" font-family="monospace" font-size="12" fill="#9fe3ff" opacity=".7">IR ●REC</text>
</svg>`;
    case 'prints': {
      const print = (x: number, y: number, r: number) =>
        `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse cx="0" cy="8" rx="9" ry="11" fill="#5b4a36"/><ellipse cx="-11" cy="-10" rx="4" ry="9" transform="rotate(-25 -11 -10)" fill="#5b4a36"/><ellipse cx="0" cy="-14" rx="4" ry="10" fill="#5b4a36"/><ellipse cx="11" cy="-10" rx="4" ry="9" transform="rotate(25 11 -10)" fill="#5b4a36"/><path d="M-11 -6 Q0 2 11 -6" stroke="#5b4a36" stroke-width="1.2" fill="none" opacity=".6"/></g>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#efe6d2"/>
<g opacity=".08" fill="#5b4a36">${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 67) % 400}" cy="${(i * 41) % 300}" r="${1 + (i % 3)}"/>`).join('')}</g>
${print(110, 210, 20)}${print(160, 160, 30)}${print(215, 135, 15)}${print(270, 95, 35)}
<path d="M60 250 q-20 20 -40 30" stroke="#a33" stroke-dasharray="4 5" fill="none"/><path d="M320 60 q20 -20 50 -30" stroke="#a33" stroke-dasharray="4 5" fill="none"/>
<text x="20" y="40" font-family="Fraunces, Georgia, serif" font-style="italic" font-size="18" fill="#3d3326">Marais des Échos — moulages n° 1 à 4</text>
<text x="20" y="290" font-family="Georgia, serif" font-style="italic" font-size="12" fill="#a33">aucune trace avant…</text>
<text x="300" y="24" font-family="Georgia, serif" font-style="italic" font-size="12" fill="#a33">…ni après ?</text>
</svg>`;
    }
    case 'veilleur':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<defs><linearGradient id="vs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a18"/><stop offset="1" stop-color="#26355f"/></linearGradient></defs>
<rect width="400" height="300" fill="url(#vs)"/>
${Array.from({ length: 50 }, (_, i) => `<circle cx="${(i * 89) % 400}" cy="${(i * 37) % 170}" r="${i % 5 === 0 ? 1.4 : 0.7}" fill="#fffbe8" opacity=".8"/>`).join('')}
<path d="M0 250 Q140 200 220 230 T400 220 V300 H0Z" fill="#101a2e"/>
<g transform="translate(110 30) scale(4.4)" shape-rendering="crispEdges">${inner(creatureSVG({ ...creatureById('veilleur')! }, { uid: 'vph' }))}</g>
<text x="388" y="290" text-anchor="end" font-family="monospace" font-size="12" fill="#ffb347">îlot sans nom</text>
</svg>`;
    case 'user':
      return '';
  }
}

export const imageDataUrl = (ref: ImageRef) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(imageSVG(ref))}`;
