# ChartSense

> *"LeetCode for chart reading."* Pure price action. No tickers, no advice — train your eye and learn the real odds.

ChartSense shows you an **anonymized** historical price chart up to a hidden cutoff and asks one question: over the next 20 candles, will the move be **bigger or smaller than _typical_** for this (hidden) setup? You pick one of four buckets — **Very Under / Under / Over / Very Over** — which are the **quartiles of that setup's real move history**. Then it reveals the actual continuation, which quartile it landed in, and the **real odds** (the ≈25%-per-bucket distribution) — turning gut-feel pattern spotting into measured, trackable skill.

**We don't predict markets. We train your eye and show you the odds.** ChartSense is an educational tool, not financial advice.

---

## How it works

1. An offline **pipeline** (`pipeline/build.ts`) turns long historical 1h candle series from **8 real Binance symbols** (BTC, ETH, SOL, BNB, XRP, ADA, DOGE, LINK) into a static library of **2,624 challenges**. Each window is normalized (cutoff close = 100) and stripped of all real dates/tickers, so no identifying info — and crucially **no future candles** — exist in the data the browser can see before you answer.
2. For **each setup type** the pipeline computes the quartile thresholds (Q1/Q2/Q3) of the real `% move` distribution. The four outcome buckets are those quartiles: `very_under` = below Q1, `under` = Q1–Q2, `over` = Q2–Q3, `very_over` = above Q3. By construction each bucket holds ≈25% of that setup's history — these **are** the base rates.
3. You browse categories on **`/problems`** (a category picker: Mixed plus the seven setup types, each card showing its live count) and drill into **`/practice`**. The app serves a setup-only chart (`GET /api/challenge`) **plus a benchmark** — the typical (median) move and quartile thresholds for the hidden setup, drawn as a dashed reference line and shown above the buttons so you can see what you're betting against. You predict. Only on submit (`POST /api/challenge`) does the server reveal the future candles, the outcome, and the full distribution.
4. Signed-in users' attempts persist in Supabase; streak/accuracy are computed from that history. Anonymous play works too (local only).

### The one rule that matters
The hidden "future" candles, the outcome, and the **setup-type label** are **never** sent to the client before you submit. This is enforced at a single chokepoint (`toPublic` in `lib/challenge.ts`) and proven by tests that recursively scan the pre-answer payload for any `future`/`outcome`/`setupType`/`rawMove` key. The pre-answer **benchmark** is allowed because it is an *aggregate* over the setup type (median + quartile thresholds), independent of this challenge's own outcome — a strengthened test asserts the exposed benchmark does not equal/encode the challenge's actual move.

---

## Tech stack

- **TypeScript everywhere** — app and data pipeline.
- **Next.js (App Router) + React** on **Vercel**.
- **Supabase** (Postgres + Auth) for accounts and the `attempts` table.
- **TradingView Lightweight Charts** for candlesticks.
- **Vitest** for tests.

## Project layout

```
/app                     Next.js App Router (landing, /problems, /practice, /login, /api/*)
/components              ChartView, PredictControls, RevealPanel, OnboardingOverlay, StatsBar, ShareButton, AuthStatus
/lib                     Shared contract: challenge.ts (types + toPublic), constants.ts,
                         scoring.ts, library.ts (server data access), stats.ts, share.ts, supabaseClient.ts
/pipeline               Offline data prep: fetch.ts, build.ts, challenges.json (output), baseRates.json
/supabase/schema.sql    The `attempts` table + RLS policies
/__tests__              App/logic tests   ·   /pipeline/__tests__  pipeline tests
```

`lib/challenge.ts` types are shared between the pipeline and the app so the JSON contract can't drift.

---

## Getting started

### 1. Install
```bash
npm install
```

### 2. (Optional) Regenerate the challenge data
The repo already ships a committed `pipeline/challenges.json` (**2,624 challenges from real Binance data**) so the app runs out of the box.

To rebuild from real Binance data:
```bash
npm run fetch:data   # downloads monthly 1h klines from data.binance.vision into data/raw/
npm run build:data   # slices, normalizes, anonymizes, classifies, quartile-buckets -> challenges.json + baseRates.json
```
The build prints `Data source: binance` when it used the real CSVs in `data/raw/`, along with per-setup quartile thresholds and bucket frequencies (each ≈25%).
> If `data/raw/` is empty (e.g. `fetch:data` couldn't reach the network), `build:data` falls back to a **deterministic synthetic** generator (seeded — byte-for-byte reproducible) so the build never blocks. The committed data is **real Binance data**, not synthetic.

### 3. (Optional) Set up Supabase for accounts
The app runs fully **anonymously with no Supabase configured**. To enable persistent accounts:
1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor (creates the `attempts` table + RLS).
3. Copy `.env.local.example` to `.env.local` and fill in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```
Auth is passwordless magic-link (`/login`).

### 4. Run
```bash
npm run dev        # http://localhost:3000
npm test           # full Vitest suite
npm run typecheck  # tsc --noEmit
npm run build      # production build
```

---

## Deploy to Vercel
1. Push the repo to GitHub and import it into Vercel (framework auto-detected as Next.js).
2. Add the two `NEXT_PUBLIC_SUPABASE_*` env vars in the Vercel project settings (optional — omit for anonymous-only).
3. Deploy. The committed `challenges.json` ships with the build; no runtime data fetch.

---

## v1 scope

**In:** `/problems` category picker (Mixed + 7 setup types), practice mode, benchmark-shown-before-betting, quartile predict→reveal→distribution loop, score/streak/accuracy, accounts + persistence, shareable spoiler-free result card.

**Deliberately out (post-v1):** payments, multi-timeframe view, drawing/journaling, leaderboards, multiple asset classes. The data schema (`timeframes` map) is already multi-timeframe-ready.

> Have a qualified person review the disclaimer/ToS before adding any payments.
