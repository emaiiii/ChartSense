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
export const SOURCE_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'BNBUSDT',
  'XRPUSDT',
  'ADAUSDT',
  'DOGEUSDT',
  'LINKUSDT',
] as const;
export const BASE_INTERVAL = '1h' as const;

export const BINANCE_BULK_BASE = 'https://data.binance.vision';
// Live API fallback (legacy /api/v1/klines retires 2026-03-25 — use /v3).
export const BINANCE_API_KLINES = 'https://api.binance.com/api/v3/klines';

export const SETUP_WINDOW = 80; // candles shown before the answer
export const FUTURE_WINDOW = 20; // candles revealed after the answer
export const WINDOW_SIZE = SETUP_WINDOW + FUTURE_WINDOW;

// Legacy 2% threshold kept only for older pipeline unit fixtures.
export const OUTCOME_THRESHOLD = 0.02;

// NOTE: the old fixed ±BUCKET_BAND_PERCENT band model (v1.1) is GONE. Outcomes
// are now QUARTILES of each setup type's real rawMove distribution (computed in
// pipeline/build.ts): very_under = below Q1, under = Q1..Q2, over = Q2..Q3,
// very_over = above Q3. By construction each bucket holds ≈25% of history, so a
// fixed band constant no longer exists.

// Normalization: rescale each window so setup[79].c === this base value (cutoff candle).
export const NORMALIZE_BASE = 100;

// Target library size for v1.
export const MIN_CHALLENGES = 500;

// Step between consecutive sampled windows when slicing a long series into
// challenges. Larger step = less overlap = more independent setups.
export const WINDOW_STRIDE = 80;

// ---- Classification thresholds (spec §7, approximate is OK) ------------------
// Gate 3: loosened so real Binance data yields enough breakouts/reversals to
// back a "drill 10 of this pattern" session (the old 6%/4% thresholds left
// breakout=52 and reversal=99 — too thin).
export const RANGE_BAND = 0.06; // within +/-6% of mean close => treated as a range
export const TREND_SLOPE = 0.04; // net move over setup to call trend up/down
// A breakout needs the final close THIS far beyond the prior range (was tied to
// RANGE_BAND at 6%; 1.5% captures genuine real-data breakouts that used to fall
// through to trend/unclassified).
export const BREAKOUT_MARGIN = 0.015;
// A reversal needs each half to move at least this much in OPPOSITE directions
// (was tied to TREND_SLOPE at 4%; 2.5% captures more real turns).
export const REVERSAL_SLOPE = 0.025;

// ---- App config -------------------------------------------------------------
export const OUTCOMES = ['very_under', 'under', 'over', 'very_over'] as const;

export const OUTCOME_LABELS: Record<string, string> = {
  very_under: 'Very Under',
  under: 'Under',
  over: 'Over',
  very_over: 'Very Over',
};

// Sublabels framing each bucket relative to the typical (median) move. The four
// buttons are quartiles of real history for the (hidden) setup type, so the
// honest framing is "how big is the move vs typical". Internal keys unchanged.
export const OUTCOME_SUBLABELS: Record<string, string> = {
  very_under: 'much smaller than typical',
  under: 'smaller than typical',
  over: 'bigger than typical',
  very_over: 'much bigger than typical',
};

// Short tag for the quartile band each bucket represents (used in the reveal
// distribution bar).
export const OUTCOME_QUARTILE: Record<string, string> = {
  very_under: 'bottom 25%',
  under: '25–50%',
  over: '50–75%',
  very_over: 'top 25%',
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
