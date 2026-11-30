const SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

/** Détecteur de séquence Konami (clavier). Les gestes tactiles sont traduits vers les mêmes symboles. */
export function makeSequenceDetector(onMatch: () => void, seq: string[] = SEQ) {
  let buf: string[] = [];
  return (key: string) => {
    const k = key.length === 1 ? key.toLowerCase() : key;
    buf = [...buf, k].slice(-seq.length);
    if (buf.length === seq.length && buf.every((x, i) => x === seq[i])) {
      buf = [];
      onMatch();
    }
  };
}

/** Équivalent tactile : glisser ↑ ↑ ↓ ↓ ← → ← → puis toucher deux fois. */
export const TOUCH_SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'tap', 'tap'];
