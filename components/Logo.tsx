/**
 * ChartSense wordmark.
 *
 * A minimal lockup: a single candlestick mark + the wordmark set in the app's
 * display face (Space Grotesk). The candlestick is the subtle brand cue — a
 * teal "up" body on a thin wick, sized to the cap height so it reads as a
 * letterform rather than an icon bolted on.
 *
 * Monochrome by default (inherits `currentColor`); pass `accent` to tint the
 * "Sense" half and the candle body for the full-color brand lockup.
 */
type LogoProps = {
  /** Pixel height of the lockup. Width scales automatically. Default 28. */
  height?: number;
  /** Show the candlestick mark. Default true. */
  mark?: boolean;
  /** Use brand colors (accent + teal candle). Default false = monochrome. */
  color?: boolean;
  className?: string;
  title?: string;
};

export default function Logo({
  height = 28,
  mark = true,
  color = false,
  className,
  title = 'ChartSense',
}: LogoProps) {
  // Intrinsic coordinate system is 32px tall; width depends on whether the
  // mark is shown. These viewBox widths are tuned to the rendered wordmark.
  const vbHeight = 32;
  const vbWidth = mark ? 196 : 168;
  const textX = mark ? 30 : 0;

  const candleBody = color ? '#26a69a' : 'currentColor';
  const senseFill = color ? '#58a6ff' : 'currentColor';

  return (
    <svg
      role="img"
      aria-label={title}
      className={className}
      height={height}
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>

      {mark && (
        /* Candlestick mark: thin wick spanning the cap height, solid body in
           the middle. Slightly narrower than a letter so it tucks in tight. */
        <g>
          <line
            x1="9"
            y1="3"
            x2="9"
            y2="29"
            stroke={candleBody}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect
            x="4.5"
            y="9"
            width="9"
            height="14"
            rx="1.5"
            fill={candleBody}
          />
        </g>
      )}

      <text
        x={textX}
        y="24"
        fontFamily="'Space Grotesk', ui-sans-serif, system-ui, sans-serif"
        fontSize="26"
        fontWeight="700"
        letterSpacing="-0.5"
      >
        <tspan fill="currentColor">Chart</tspan>
        <tspan fill={senseFill}>Sense</tspan>
      </text>
    </svg>
  );
}
