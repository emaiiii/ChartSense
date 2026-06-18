# ChartSense

> *"LeetCode for chart reading."* Pure price action. No tickers, no advice — train your eye and learn the real odds.

ChartSense shows you an **anonymized** historical price chart up to a hidden cutoff, asks you to predict what happens next (**up / sideways / down**), then reveals the actual continuation, the verdict, and the **historical base rate** for that setup type — turning gut-feel pattern spotting into measured, trackable skill.

**We don't predict markets. We train your eye and show you the odds.** ChartSense is an educational tool, not financial advice.

---

## How it works

1. An offline **pipeline** turns long historical 1h candle series into a static library of ~hundreds of *challenges*. Each is normalized (first close = 100) and stripped of all real dates/tickers, so no identifying info — and crucially **no future candles** — exist in the data the browser can see before you answer.
2. The **app** serves a setup-only chart (`GET /api/challenge`). You predict. Only on submit (`POST /api/challenge`) does the server reveal the future candles, the outcome, and the base rate.
3. Signed-in users' attempts persist in Supabase; streak/accuracy are computed from that history. Anonymous play works too (local only).

### The one rule that matters
The hidden "future" candles and the outcome are **never** sent to the client before you submit. This is enforced at a single chokepoint (`toPublic` in `lib/challenge.ts`) and proven by a test that recursively scans the pre-answer payload for any `future`/`outcome`/`setupType` key.

---

## Tech stack

- **TypeScript everywhere** — app and data pipeline.
- **Next.js (App Router) + React** on **Vercel**.
- **Supabase** (Postgres + Auth) for accounts and the `attempts` table.
- **TradingView Lightweight Charts** for candlesticks.
- **Vitest** for tests.

## Project layout

```
/app                     Next.js App Router (landing, /daily, /practice, /login, /api/*)
/components              ChartView, PredictControls, RevealPanel, StatsBar, ShareButton, AuthStatus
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
The repo already ships a committed `pipeline/challenges.json` (~780 challenges) so the app runs out of the box.

To rebuild from real Binance data:
```bash
npm run fetch:data   # downloads monthly 1h klines from data.binance.vision into data/raw/
npm run build:data   # slices, normalizes, anonymizes, labels -> challenges.json + baseRates.json
```
> If the network is unavailable, `build:data` falls back to a **deterministic synthetic** generator (seeded — byte-for-byte reproducible) so the build never blocks. The committed data was produced this way; run `fetch:data` then `build:data` to swap in real market data.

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

**In:** daily challenge (deterministic by UTC date), practice mode, predict→reveal→base-rate loop, score/streak/accuracy, accounts + persistence, shareable spoiler-free result card.

**Deliberately out (post-v1):** payments, multi-timeframe view, drawing/journaling, leaderboards, multiple asset classes. The data schema (`timeframes` map) is already multi-timeframe-ready.

> Have a qualified person review the disclaimer/ToS before adding any payments.
