// components/visuals/BaseRateBar.tsx
// A compact base-rate distribution bar — the "show you the odds" motif. Mirrors
// the live product's quartile model: every setup's real historical moves are
// split into four equally-likely size buckets (vs the typical move for that
// setup), and your skill is calling which one the next move lands in.
// Widths animate in via the .reveal hook in globals.css.

interface BaseRateBarProps {
  /** Historical frequency of each move-size quartile (vs the setup's typical move). */
  veryUnder?: number;
  under?: number;
  over?: number;
  veryOver?: number;
  label?: string;
}

export default function BaseRateBar({
  veryUnder = 0.25,
  under = 0.25,
  over = 0.25,
  veryOver = 0.25,
  label = 'Breakout · n=325',
}: BaseRateBarProps) {
  const total = veryUnder + under + over + veryOver || 1;
  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;
  return (
    <figure className="baserate" aria-label={`Base rate for ${label}`}>
      <figcaption className="baserate-head">
        <span className="baserate-title">Historical base rate</span>
        <span className="baserate-meta">{label}</span>
      </figcaption>
      <div className="baserate-track" role="img" aria-hidden="true">
        <span className="baserate-seg baserate-seg--q1" style={{ width: pct(veryUnder) }} />
        <span className="baserate-seg baserate-seg--q2" style={{ width: pct(under) }} />
        <span className="baserate-seg baserate-seg--q3" style={{ width: pct(over) }} />
        <span className="baserate-seg baserate-seg--q4" style={{ width: pct(veryOver) }} />
      </div>
      <ul className="baserate-legend">
        <li><span className="dot dot--q1" /> Much smaller <b>{pct(veryUnder)}</b></li>
        <li><span className="dot dot--q2" /> Smaller <b>{pct(under)}</b></li>
        <li><span className="dot dot--q3" /> Bigger <b>{pct(over)}</b></li>
        <li><span className="dot dot--q4" /> Much bigger <b>{pct(veryOver)}</b></li>
      </ul>
    </figure>
  );
}
