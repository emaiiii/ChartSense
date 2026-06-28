# ChartSense — Project Status

> Last updated: 2026-06-28 — Launch-readiness sprint (real data + analytics + coherent core loop)

---

## Application Overview

**ChartSense** is a "LeetCode for chart reading" — a training tool that shows anonymized historical price charts, asks users to predict what happens next, then reveals the actual outcome with historical base rates.

**Core Value Proposition:** Train pattern recognition skills on real price action without the noise of tickers, news, or hindsight bias.

---

## Current State (one-glance)

- **Branch:** `launch-readiness` (3 commits on top of v1.3 `7b8adf5`; pushed to origin, PR open).
- **Data:** REAL Binance 1h klines — 8 symbols, 2022–2024, **2,624 challenges** (was 784 synthetic).
- **Model:** quartile outcome buckets (≈25% each) per setup type; benchmark shown before betting.
- **Analytics:** PostHog funnel wired (env-gated, no-op without a key).
- **Flow:** Landing → Problems (category picker) → Practice. Anonymous works; Supabase optional.
- **Daily challenge:** **NOT present** — see the dedicated section below.
- **Tests:** 174 passing / 1 skipped · `typecheck` clean · `build` green (14 routes) · runtime-smoke-tested.

---

## Current Version: Launch-readiness sprint (post-v1.3, 2026-06-28)

This sprint resolved the three public-launch blockers identified in `reference/businessAnalysis.md`. Each gate was built by an engineer and independently QA-verified before acceptance.

### Gate 1 — Real data + working model
| Before (v1.3) | After |
|---|---|
| Synthetic mulberry32 random-walk data | **Real Binance 1h klines** |
| 2 symbols (BTC/ETH), 784 challenges, stride 40 | **8 majors** (BTC/ETH/SOL/BNB/XRP/ADA/DOGE/LINK), 2022–2024, **2,624 challenges**, stride 80 (less overlap) |
| Fixed ±7% band buckets (anchors ~±2.7% synthetic) | **Quartile buckets** of each setup's real move distribution (≈25% each). On real data, anchors are ~±0.6–0.9%, which made the old ±7% band collapse play to a coin-flip — the quartile model fixes this |
| Thin categories (breakout 122→52 on real data, reversal 71→99) | Classifiers relaxed (`BREAKOUT_MARGIN`, `REVERSAL_SLOPE`): **breakout 325, reversal 211**; no category below 143 |

### Gate 2 — Analytics (PostHog)
- Single env-gated `capture()` chokepoint (`lib/analytics.ts`): **silent no-op when `NEXT_PUBLIC_POSTHOG_KEY` is absent** — anonymous, zero-backend play is unchanged.
- Funnel events: `landing_viewed`, `problems_viewed`, `category_selected`, `challenge_viewed`, `prediction_submitted`, `reveal_viewed`, `next_challenge`.
- No-leak discipline extended to analytics: no pre-answer event carries `setupType`/`future`/`outcome`.

### Gate 3 — Activation & coherence
- **Benchmark shown before betting** — the GET payload now carries a setup-*type* aggregate (`median`/`q1`/`q3`/`freq`) so the user can see what they're betting against. Done via a careful `toPublic(c, benchmark)` change that **still never exposes** `setupType` label / `future` / `outcome` / `rawMove` / `anchor` (no-leak tests strengthened to prove the benchmark is independent of this challenge's result).
- **First-run onboarding overlay** (`components/OnboardingOverlay.tsx`, localStorage-gated) explains the mental model.
- **Reveal shows the real-odds quartile distribution**, not a single average.
- `baseRates.json` reshaped to `{ n, anchor=q2, q1, q3, freq }`; dead `up`/`sideways`/`down` fields removed.
- **README synced** to the real product; landing `BaseRateBar` rewritten from the abandoned 3-way model to the quartile model.
- `LibrarySidebar` Browse links now fire `category_selected` (closed the Gate-2 funnel gap).

### Key new/changed files this sprint
| File | Purpose |
|------|---------|
| `lib/analytics.ts` + `components/PostHogProvider.tsx` + `components/TrackView.tsx` | Env-gated analytics chokepoint + provider |
| `components/OnboardingOverlay.tsx` | First-run explainer (NEW) |
| `pipeline/build.ts` | Quartile bucketing + relaxed classifiers |
| `lib/challenge.ts` | `toPublic(c, benchmark)`; new `BaseRate` shape; benchmark type |
| `lib/scoring.ts` | Ordinal quartile scoring |
| `lib/constants.ts` | 8 symbols, stride 80, classifier thresholds, bucket sublabels |
| `components/ChartView.tsx` / `PredictControls.tsx` / `RevealPanel.tsx` | Benchmark line, quartile framing, distribution reveal |

---

## Daily Challenge — current status

**There is NO daily challenge in the current app (`main` / `launch-readiness`).**

- It was **removed in v1.2** (`94593ed`, "remove Daily, add Problems category picker") and replaced by the `/problems` category-picker flow. There is no `/daily` route, no `mode=daily` API branch, and no daily selection logic on these branches.
- Consequence: **the app currently has no built-in daily habit/return hook.** Launch-readiness made the product credible (real data) and measurable (analytics) but did not add a retention mechanic.

### The `v1.4-daily-leaderboard` branch (parked, parallel)
A daily challenge **and** an anonymous daily leaderboard exist **only** on the `v1.4-daily-leaderboard` branch. Important facts:

- It is a **sibling** of `launch-readiness` — both forked from v1.3 (`7b8adf5`); **neither contains the other's work.**
- It is built on the **old base**: synthetic data (784, BTC/ETH), the old ±7% band model, **no analytics**, and a `daily_results` Supabase table + a LocalStore that fabricates 400–1,200 demo players/day to populate the board.
- It restores `/daily` (deterministic-by-UTC-date), draws the daily from the **curated** pool only, surfaces rank at the post-reveal moment, and stubs a "save your rank — coming soon" conversion prompt (no accounts this sprint by design).
- **It cannot be merged as-is.** 6 files conflict, and critically its 30 hand-picked curated IDs are from the old synthetic library — they **do not exist** in our regenerated real-data library, so a naive merge yields an empty daily pool.

### Recommended path for the Daily
1. Land `launch-readiness` and soft-launch with analytics.
2. Read the funnel: do people return **without** a Daily? That sizes how badly we need it.
3. Then port v1.4's `/daily` + leaderboard + post-reveal surfacing **onto** the launch-readiness base — on real data, the quartile model, and instrumented — and **re-curate the daily pool against real IDs**. Keep v1.4's good UX (post-reveal rank, spoiler gate, arcade-name entry); shed the synthetic data, old model, fake demo players, and dead IDs.

---

## Prediction Model (UPDATED this sprint — quartile)

Predict the size of the move **relative to what's typical for that (hidden) setup type**, over a fixed 20-candle future window. Buckets are **quartiles of the setup's real historical move distribution**:

| Bucket | Condition | Sublabel |
|--------|-----------|----------|
| `very_under` | move < Q1 (bottom 25%) | much smaller than typical |
| `under` | Q1 ≤ move < Q2 (25–50%) | smaller than typical |
| `over` | Q2 ≤ move < Q3 (50–75%) | bigger than typical |
| `very_over` | move ≥ Q3 (top 25%) | much bigger than typical |

By construction each bucket holds ≈25% of history. The "typical move" (Q2 median) and the middle-50% band (Q1–Q3) are **shown before betting** as the benchmark.

Scoring (ordinal quartile distance): +3 exact "very" tier · +2 exact inner tier · +1 adjacent · 0 two-away · −2 opposite extreme.

> The old fixed ±`BUCKET_BAND_PERCENT` (7%) band model is **gone** — it was broken on real data.

---

## Categories (Problems page) — UPDATED counts

Counts from the regenerated real-data library (2,624 challenges):

| Category | Charts |
|----------|--------|
| Mixed (all) | 2,624 |
| Range | 856 |
| Failed breakout | 624 |
| Breakout | 325 |
| Uptrend | 245 |
| Downtrend | 220 |
| Reversal | 211 |
| Unclassified | 143 |

> Real crypto is far more range-bound than the old synthetic generator; clean breakouts are genuinely rarer. Classifiers were relaxed this sprint so breakout/reversal are deep enough to back the "drill by pattern" feature.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        PIPELINE (offline)                   │
│  fetch.ts (real Binance, 8 syms) → build.ts → challenges.json│
│                                   + baseRates.json (quartile)│
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│                      NEXT.JS APP (runtime)                  │
│                                                             │
│  / (landing) ──→ /problems ──→ pick a category card         │
│                                      ↓                      │
│  /practice?category=<setupType>  (or Mixed = no param)      │
│                 │                                           │
│                 ├──→ GET /api/challenge?setupType=…        │
│                 │      → toPublic(c, benchmark)             │
│                 │        (setup + benchmark; NO leak)       │
│                 │                                           │
│  User predicts ─┴──→ POST /api/challenge ──→ Reveal        │
│                            ↓                                │
│                     AnswerResult { outcome, future,         │
│                       anchor, rawMove, baseRate(quartile),  │
│                       score }                               │
│                                                             │
│  PostHog funnel events fire across the flow (env-gated)     │
└─────────────────────────────────────────────────────────────┘
```

---

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Landing page (quartile-coherent base-rate visual) |
| `/problems` | Category picker — entry point into practice |
| `/practice` | Practice mode; `?category=<setupType>` drills one type, else Mixed; onboarding overlay on first visit |
| `/journal` | View past attempts (Supabase-gated) |
| `/login` | Magic link auth (requires Supabase) |
| `/admin/curate` | Curation admin UI |

> No `/daily` route (removed v1.2; exists only on `v1.4-daily-leaderboard`).

### API Endpoints
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/challenge` | GET | Setup + benchmark only, no leak. Optional `?setupType=` filter |
| `/api/challenge` | POST | Submit prediction → reveal (outcome, future, baseRate quartiles, score) |
| `/api/challenges` | GET | List challenges with filters |
| `/api/curate` / `/api/curations` | POST/GET | Curation overlay |
| `/api/share` | GET | Spoiler-free share card image |

> No `mode=daily` GET branch and no `/api/leaderboard` (both exist only on `v1.4-daily-leaderboard`).

---

## Analytics (NEW this sprint)

- Provider: **PostHog** (client-side). Configured via `NEXT_PUBLIC_POSTHOG_KEY` (+ optional `NEXT_PUBLIC_POSTHOG_HOST`).
- **No key set → fully no-op** (no init, no network, no SSR crash). Set the key in the Vercel prod env to actually collect.
- Funnel to watch at soft-launch: landing → problems → category → challenge view → prediction → reveal → session depth, plus PostHog's built-in return/retention cohorts.

---

## Curation System (unchanged)

- `pipeline/challenges.json` — pipeline output (read-only).
- `public/data/curations.json` — manual overrides, merged at runtime via `mergeCuration()`.
- Admin UI at `/admin/curate`.
- **Note:** with Daily removed, curation gates no selection in the live app. It remains a quality tool. (If the Daily is ported from v1.4, curation re-activates as the daily's selection pool — and must be re-done against the real-data IDs.)

---

## Test Coverage

**174 passing, 1 skipped** (12 files) as of 2026-06-28.

- The −20 vs. the prior 194 is the retirement of obsolete ±7%-band tests; the no-leak suite was **strengthened** (now also asserts the pre-answer benchmark is independent of the challenge's actual outcome), not weakened. QA-confirmed.
- 1 skip = the pre-existing `describe.skip('multi-timeframe cutoff alignment')` v1.5 placeholder.

| Test File | Focus |
|-----------|-------|
| bucketing.test.ts | Quartile bucketing, normalization, no-leak + benchmark independence |
| scoring.test.ts | Ordinal quartile scoring, isCorrect, streaks |
| api.test.ts | API routes incl. `setupType` filter, no-leak, GET-vs-POST benchmark independence |
| analytics.test.ts | `capture()` no-op without a key |
| library-selection / curation / components / workbench / stats / journal / share / pipeline build | UI + logic |

---

## Verification (launch-readiness, 2026-06-28)
- ✅ `npm run typecheck` — clean.
- ✅ `npm test` — 174 passing / 1 skipped.
- ✅ `npm run build` — succeeds, 14 routes.
- ✅ Runtime smoke test (prod server): GET serves setup + benchmark with **no leak**; POST reveals correctly; all routes 200; analytics no-ops without a key; candle data is real normalized market data.
- ⏳ Human visual QA still owed (onboarding overlay, benchmark line, reveal distribution bar, mobile, landing).

---

## Next Steps

1. **Human visual QA** against the tester checklist (overlay, chart benchmark line, reveal bar, mobile, landing).
2. **Set `NEXT_PUBLIC_POSTHOG_KEY`** in the Vercel prod env (without it analytics no-ops and the launch teaches us nothing).
3. **Merge the PR** and deploy.
4. **Soft-launch to ONE niche**; watch the funnel for **return** behavior over ~1–2 weeks (not signups).
5. **Decide the Daily** based on retention data — if return is weak without it, run the "port v1.4 onto launch-readiness" sprint (see Daily section).
6. **Hold monetization** until retention is proven (see `businessAnalysis.md` / the v1.4 `businessreqscan.md`).
7. **Future (v2):** multi-timeframe (users cycle timeframes per challenge — schema already supports it), then accounts/persistent ranking.

---

## Prior sprint history

### v1.3 — UI polish & branding (2026-06-20)
SVG logo + wordmark wired into a refined sticky header; global tagline removed; Problems grid → 3 columns; new practice-library left sidebar (Browse nav + disabled Difficulty/Status filter scaffold). No flow/model/pipeline changes.

### v1.2 — flow redesign + landing rebuild (2026-06-19)
Primary flow changed from Landing → Daily/Practice to **Landing → Problems (category picker) → Practice**. **Daily challenge removed entirely** (page, API mode, library fns, nav link, tests). Practice became category-aware (`?category=<setupType>`). New `/problems` page. Full landing redesign (trading-terminal aesthetic).

### v1.1 — prediction model + curation
Introduced the 4-bucket over/under-vs-anchor model (now superseded by quartiles), cutoff-candle normalization (`setup[79]=100`), tiered scoring, and the curation system (`curations.json` overlay + `/admin/curate`).
