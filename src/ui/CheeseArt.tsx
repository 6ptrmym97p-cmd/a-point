import type { Rind, Style } from '../db/types';

/**
 * Getekende punt kaas als er geen foto is: per soort en korst een andere korst en kaasmassa.
 * Eén lichtrichting (linksboven): bovenvlak licht, snijvlak midden, korst donker.
 */
interface Look {
  top: string;
  cut: string;
  rind: string;
  holes?: string;
  veins?: string;
}

const LOOKS = {
  hard: { top: '#f6dd8c', cut: '#e8c463', rind: '#a26c33' },
  halfhard: { top: '#f8e295', cut: '#edcb68', rind: '#d9a11c', holes: '#d6b250' },
  wit: { top: '#fbf8f0', cut: '#f2dd9c', rind: '#efe9db' },
  gewassen: { top: '#e5913f', cut: '#f3d993', rind: '#c56a24' },
  natuurlijk: { top: '#e9dcc0', cut: '#f2dfa6', rind: '#b9a27c' },
  blauw: { top: '#f3ecdb', cut: '#e7dcc2', rind: '#cdbd9c', veins: '#5d778a' },
  vers: { top: '#fdfcf8', cut: '#f2efe7', rind: '#e4dfd3' },
  filata: { top: '#fbf7ec', cut: '#f4ecd8', rind: '#ece2cc' },
  smelt: { top: '#f9d77e', cut: '#f4c85f', rind: '#ecbb4c' },
} satisfies Record<string, Look>;

/** Zachte kaas naar zijn korst; de bijzondere soorten naar hoe ze eruitzien. */
function lookOf(style?: Style, rind?: Rind): Look {
  switch (style) {
    case 'vers':
    case 'wei':
    case 'pekel':
      return LOOKS.vers;
    case 'pasta-filata':
      return LOOKS.filata;
    case 'smelt':
      return LOOKS.smelt;
    case 'blauw':
      return LOOKS.blauw;
    case 'zacht':
      return rind === 'gewassen' ? LOOKS.gewassen : rind === 'natuurlijk' ? LOOKS.natuurlijk : LOOKS.wit;
    case 'halfhard':
      return rind === 'gewassen' ? { ...LOOKS.halfhard, rind: LOOKS.gewassen.rind } : LOOKS.halfhard;
    default:
      return rind === 'gewassen' ? { ...LOOKS.hard, rind: LOOKS.gewassen.rind } : LOOKS.hard;
  }
}

// Hoeken van de punt (viewBox 120×92): punt links, korst rechts, hoogte H.
const T = [20, 46];
const F = [94, 60];
const B = [108, 32];
const H = 22;
const pts = (...p: number[][]) => p.map(([x, y]) => `${x},${y}`).join(' ');

export function CheeseArt({ style, rind, className = '' }: { style?: Style; rind?: Rind; className?: string }) {
  const l = lookOf(style, rind);
  const down = (p: number[]) => [p[0], p[1] + H];
  return (
    <svg viewBox="0 0 120 92" className={className} aria-hidden="true">
      <ellipse cx="64" cy="86" rx="46" ry="4" fill="#1b1714" opacity="0.08" />
      {/* korst aan het brede eind */}
      <polygon points={pts(F, B, down(B), down(F))} fill={l.rind} />
      {/* snijvlak */}
      <polygon points={pts(T, F, down(F), down(T))} fill={l.cut} />
      {l.holes && (
        <g fill={l.holes}>
          <ellipse cx="46" cy="62" rx="4" ry="3.2" />
          <ellipse cx="68" cy="71" rx="3" ry="2.4" />
          <ellipse cx="80" cy="64" rx="2.2" ry="1.8" />
        </g>
      )}
      {l.veins && (
        <g stroke={l.veins} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.85">
          <path d="M34 58 q6 4 10 1 t9 4" />
          <path d="M58 66 q5 -3 9 1 t8 -1" />
          <path d="M72 58 q3 4 8 3" />
          <path d="M52 40 q8 2 14 -1" />
          <path d="M76 38 q6 3 12 0" />
        </g>
      )}
      {/* bovenvlak */}
      <polygon points={pts(T, B, F)} fill={l.top} />
      {/* lichte rand langs de snijkant */}
      <polyline points={pts(T, F)} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
      <polygon points={pts(T, B, F)} fill="none" stroke="#1b1714" strokeOpacity="0.06" />
      <polygon points={pts(T, F, down(F), down(T))} fill="none" stroke="#1b1714" strokeOpacity="0.06" />
    </svg>
  );
}
