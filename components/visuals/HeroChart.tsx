// components/visuals/HeroChart.tsx
// The page's signature element: an animated price-action chart that dramatizes
// the core loop. A solid "setup" runs up to a dashed cutoff line; past the
// cutoff the candles fade out behind a pulsing "?" — the hidden future you have
// to call. Pure CSS/SVG animation (transform/opacity only); collapses cleanly
// under prefers-reduced-motion via globals.css.

const W = 520;
const H = 300;
const PAD = 24;

// Closes 0..1; index < CUTOFF is the visible setup, the rest is the hidden future.
const SERIES = [
  0.46, 0.5, 0.43, 0.52, 0.48, 0.58, 0.54, 0.63, 0.6, 0.55, 0.66, 0.62, 0.71,
  0.74, 0.69, 0.78, 0.82, 0.86, 0.8, 0.88,
];
const CUTOFF = 13; // candles 0..12 visible, 13..19 hidden

const stepX = (W - PAD * 2) / SERIES.length;
const bodyW = stepX * 0.5;

function y(v: number): number {
  return PAD + (1 - v) * (H - PAD * 2);
}

export default function HeroChart() {
  const cutoffX = PAD + CUTOFF * stepX;
  // baseline path of the setup, for the tracing line.
  const linePts = SERIES.slice(0, CUTOFF)
    .map((v, i) => `${(PAD + i * stepX + stepX / 2).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ');

  return (
    <div className="hero-chart" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        {/* terminal grid */}
        <g className="hc-grid">
          {[0.25, 0.5, 0.75].map((g) => (
            <line key={g} x1={PAD} y1={y(g)} x2={W - PAD} y2={y(g)} />
          ))}
          {[0.25, 0.5, 0.75].map((g) => (
            <line key={`v${g}`} x1={PAD + g * (W - PAD * 2)} y1={PAD} x2={PAD + g * (W - PAD * 2)} y2={H - PAD} />
          ))}
        </g>

        {/* hidden-future shroud */}
        <rect className="hc-shroud" x={cutoffX} y={PAD} width={W - PAD - cutoffX} height={H - PAD * 2} />

        {/* candles */}
        <g>
          {SERIES.map((close, i) => {
            const open = SERIES[i - 1] ?? close;
            const up = close >= open;
            const topV = Math.max(open, close);
            const botV = Math.min(open, close);
            const x = PAD + i * stepX + stepX / 2;
            const bodyTop = y(topV);
            const bodyH = Math.max(2, y(botV) - y(topV));
            const hidden = i >= CUTOFF;
            const color = up ? 'var(--up)' : 'var(--down)';
            return (
              <g
                key={i}
                className={`hc-candle${hidden ? ' hc-candle--future' : ''}`}
                style={{ ['--ci' as string]: i }}
              >
                <line x1={x} y1={y(Math.min(1, topV + 0.05))} x2={x} y2={y(Math.max(0, botV - 0.05))} stroke={color} strokeWidth="1.5" />
                <rect x={x - bodyW / 2} y={bodyTop} width={bodyW} height={bodyH} fill={color} rx="1" />
              </g>
            );
          })}
        </g>

        {/* tracing line over the setup */}
        <polyline className="hc-trace" points={linePts} fill="none" stroke="var(--accent)" strokeWidth="2" />

        {/* cutoff line + label */}
        <line className="hc-cutoff" x1={cutoffX} y1={PAD - 6} x2={cutoffX} y2={H - PAD + 6} />
        <g className="hc-cutoff-tag" transform={`translate(${cutoffX}, ${PAD - 6})`}>
          <rect x="-30" y="-18" width="60" height="18" rx="4" />
          <text x="0" y="-5" textAnchor="middle">NOW</text>
        </g>

        {/* the question marker over the hidden future */}
        <g className="hc-marker" transform={`translate(${cutoffX + (W - PAD - cutoffX) / 2}, ${y(0.5)})`}>
          <circle className="hc-marker-pulse" r="26" />
          <circle className="hc-marker-core" r="17" />
          <text x="0" y="6" textAnchor="middle">?</text>
        </g>
      </svg>
    </div>
  );
}
