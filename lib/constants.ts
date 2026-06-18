// lib/constants.ts
// All tunable config + reused copy. Nothing magic should be hardcoded inline
// elsewhere — import from here so the pipeline and app stay in sync.

// ---- Honest-framing copy (spec §3) — reuse, never duplicate -----------------
export const TAGLINE =
  "We don't predict markets. We train your eye and show you the odds.";

export const DISCLAIMER =
  'ChartSense is an educational tool for training chart-reading skill on ' +
  'anonymized historical price data. It is not financial advice, not a trading ' +
  'signal, and not a recommendation to buy or sell anything. Past performance ' +
  'does not predict future results.';

// ---- Pipeline parameters (spec §7) ------------------------------------------
export const SOURCE_SYMBOLS = ['BTCUSDT', 'ETHUSDT'] as const;
export const BASE_INTERVAL = '1h' as const;

export const BINANCE_BULK_BASE = 'https://data.binance.vision';
// Live API fallback (legacy /api/v1/klines retires 2026-03-25 — use /v3).
export const BINANCE_API_KLINES = 'https://api.binance.com/api/v3/klines';

export const SETUP_WINDOW = 80; // candles shown before the answer
export const FUTURE_WINDOW = 20; // candles revealed after the answer
export const WINDOW_SIZE = SETUP_WINDOW + FUTURE_WINDOW;

// Outcome labeling: compare normalized close at future[19] vs close at cutoff
// (setup[79]). Band = +/- this fraction. Above -> up, below -> down, inside -> sideways.
export const OUTCOME_THRESHOLD = 0.02; // Legacy 2% threshold for tests
export const BUCKET_BAND_PERCENT = 7; // v1.1: 4-bucket system uses 7% bands around anchor

// Normalization: rescale each window so setup[79].c === this base value (cutoff candle).
export const NORMALIZE_BASE = 100;

// Target library size for v1.
export const MIN_CHALLENGES = 500;

// Step between consecutive sampled windows when slicing a long series into
// challenges. Larger step = less overlap = more independent setups.
export const WINDOW_STRIDE = 40;

// ---- Classification thresholds (spec §7, approximate is OK) ------------------
export const RANGE_BAND = 0.06; // within +/-6% of mean close => treated as a range
export const TREND_SLOPE = 0.04; // net move over setup to call trend up/down

// ---- App config -------------------------------------------------------------
export const OUTCOMES = ['very_under', 'under', 'over', 'very_over'] as const;

export const OUTCOME_LABELS: Record<string, string> = {
  very_under: 'Very Under',
  under: 'Under',
  over: 'Over',
  very_over: 'Very Over',
};

export const SETUP_TYPE_LABELS: Record<string, string> = {
  uptrend: 'Uptrend',
  downtrend: 'Downtrend',
  range: 'Range',
  breakout: 'Breakout',
  failed_breakout: 'Failed breakout',
  reversal: 'Reversal',
  unclassified: 'Unclassified',
};
