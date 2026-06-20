// components/visuals/PatternGlyph.tsx
// Small, characterful per-pattern candlestick motif used on the category cards
// (and reusable anywhere a setup type needs a glyph). Pure presentational SVG —
// no client hooks; hover motion is driven by CSS in globals.css.

import type { CategoryKey } from '@/lib/categories';

// Normalized close series per pattern (0 = bottom, 1 = top of the frame). The
// shapes are deliberately legible: a glance should read "this is a breakout".
const SERIES: Record<CategoryKey, number[]> = {
  uptrend: [0.18, 0.3, 0.26, 0.44, 0.5, 0.64, 0.72, 0.86],
  downtrend: [0.86, 0.74, 0.78, 0.58, 0.52, 0.38, 0.32, 0.16],
  range: [0.4, 0.62, 0.42, 0.6, 0.4, 0.62, 0.44, 0.58],
  breakout: [0.44, 0.5, 0.46, 0.5, 0.48, 0.62, 0.8, 0.9],
  failed_breakout: [0.5, 0.56, 0.72, 0.84, 0.6, 0.44, 0.38, 0.32],
  reversal: [0.82, 0.6, 0.44, 0.3, 0.3, 0.44, 0.62, 0.8],
  unclassified: [0.5, 0.64, 0.4, 0.68, 0.36, 0.6, 0.46, 0.56],
  mixed: [0.4, 0.55, 0.45, 0.6, 0.5, 0.66, 0.56, 0.72], // overlaid by montage lines
};

const W = 132;
const H = 64;
const PAD_X = 10;
const PAD_Y = 8;
const STEP = (W - PAD_X * 2) / SERIES.uptrend.length;
const BODY_W = STEP * 0.52;

function y(v: number): number {
  return PAD_Y + (1 - v) * (H - PAD_Y * 2);
}

function Candles({ series }: { series: number[] }) {
  return (
    <g className="glyph-candles">
      {series.map((close, i) => {
        const open = series[i - 1] ?? close;
        const up = close >= open;
        const topV = Math.max(open, close);
        const botV = Math.min(open, close);
        const x = PAD_X + i * STEP + STEP / 2;
        const bodyTop = y(topV);
        const bodyH = Math.max(2, y(botV) - y(topV));
        const wickTop = y(Math.min(1, topV + 0.08));
        const wickBot = y(Math.max(0, botV - 0.08));
        const color = up ? 'var(--up)' : 'var(--down)';
        return (
          <g key={i} className="glyph-candle" style={{ ['--gi' as string]: i }}>
            <line x1={x} y1={wickTop} x2={x} y2={wickBot} stroke={color} strokeWidth="1.25" />
            <rect x={x - BODY_W / 2} y={bodyTop} width={BODY_W} height={bodyH} fill={color} rx="0.5" />
          </g>
        );
      })}
    </g>
  );
}

// Mixed gets a 2x2 montage of mini sparklines — "a bit of everything".
function MixedMontage() {
  const minis = [SERIES.uptrend, SERIES.downtrend, SERIES.range, SERIES.reversal];
  const cellW = (W - PAD_X * 2) / 2;
  const cellH = (H - PAD_Y * 2) / 2;
  return (
    <g className="glyph-montage">
      {minis.map((s, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const ox = PAD_X + col * cellW;
        const oy = PAD_Y + row * cellH;
        const pts = s
          .map((v, i) => {
            const px = ox + 6 + (i / (s.length - 1)) * (cellW - 12);
            const py = oy + 5 + (1 - v) * (cellH - 10);
            return `${px.toFixed(1)},${py.toFixed(1)}`;
          })
          .join(' ');
        const rising = s[s.length - 1] >= s[0];
        return (
          <polyline
            key={idx}
            className="glyph-spark"
            points={pts}
            fill="none"
            stroke={rising ? 'var(--up)' : 'var(--down)'}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ ['--gi' as string]: idx }}
          />
        );
      })}
    </g>
  );
}

export default function PatternGlyph({ type }: { type: CategoryKey }) {
  return (
    <svg
      className="pattern-glyph"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* faint terminal grid */}
      <g className="glyph-grid" aria-hidden="true">
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} />
        <line x1={W / 3} y1="0" x2={W / 3} y2={H} />
        <line x1={(2 * W) / 3} y1="0" x2={(2 * W) / 3} y2={H} />
      </g>
      {type === 'mixed' ? <MixedMontage /> : <Candles series={SERIES[type]} />}
    </svg>
  );
}
