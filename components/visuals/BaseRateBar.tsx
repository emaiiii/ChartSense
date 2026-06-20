// components/visuals/BaseRateBar.tsx
// A compact base-rate distribution bar — the "show you the odds" motif. Renders
// a stacked up/sideways/down split with tabular labels. Used in the explainer
// and use-case sections. Widths animate in via the .reveal hook in globals.css.

interface BaseRateBarProps {
  up?: number;
  sideways?: number;
  down?: number;
  label?: string;
}

export default function BaseRateBar({
  up = 0.52,
  sideways = 0.21,
  down = 0.27,
  label = 'Breakout · n=122',
}: BaseRateBarProps) {
  const total = up + sideways + down || 1;
  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;
  return (
    <figure className="baserate" aria-label={`Base rate for ${label}`}>
      <figcaption className="baserate-head">
        <span className="baserate-title">Historical base rate</span>
        <span className="baserate-meta">{label}</span>
      </figcaption>
      <div className="baserate-track" role="img" aria-hidden="true">
        <span className="baserate-seg baserate-seg--up" style={{ width: pct(up) }} />
        <span className="baserate-seg baserate-seg--side" style={{ width: pct(sideways) }} />
        <span className="baserate-seg baserate-seg--down" style={{ width: pct(down) }} />
      </div>
      <ul className="baserate-legend">
        <li><span className="dot dot--up" /> Continued <b>{pct(up)}</b></li>
        <li><span className="dot dot--side" /> Stalled <b>{pct(sideways)}</b></li>
        <li><span className="dot dot--down" /> Reversed <b>{pct(down)}</b></li>
      </ul>
    </figure>
  );
}
