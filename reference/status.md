# ChartSense — Project Status

> Last updated: 2026-06-20 — v1.3 sprint (UI polish & branding)

---

## Application Overview

**ChartSense** is a "LeetCode for chart reading" — a training tool that shows anonymized historical price charts, asks users to predict what happens next, then reveals the actual outcome with historical base rates.

**Core Value Proposition:** Train pattern recognition skills on real price action without the noise of tickers, news, or hindsight bias.

---

## Current Version: v1.3

### What changed this sprint (2026-06-20) — UI polish & branding

A front-end refinement pass on top of v1.2. **No flow, prediction-model, or pipeline changes** — purely presentation.

| Area | Before (v1.2) | After (v1.3) |
|------|---------------|--------------|
| **Brand mark** | Text "ChartSense" in the header | **New SVG logo** — minimal wordmark + candlestick mark (`components/Logo.tsx`, `public/logo.svg`), wired into the header |
| **Header** | Plain text nav + a global tagline line under every page | **Refined sticky terminal bar**: display-face nav with active-route highlighting (accent underline), backdrop blur; global tagline removed |
| **Problems grid** | 2-up cards (`auto-fill`) | **3 columns** (`repeat(3, …)`) with 3 → 2 → 1 responsive fallback |
| **Practice library** | Cards only | **New left sidebar** (`components/LibrarySidebar.tsx`): live per-category Browse nav + Difficulty/Status filter scaffold (tagged "Soon", structured for later interactivity) |

#### New / changed files

| File | Purpose |
|------|---------|
| `components/Logo.tsx` | Reusable wordmark + candlestick logo (`height` / `mark` / `color` props) |
| `public/logo.svg` | Standalone static logo asset |
| `components/HeaderNav.tsx` | **NEW** Client nav with active-route state (`usePathname`) |
| `components/LibrarySidebar.tsx` | **NEW** Practice-library left rail (Browse + filter scaffold) |
| `app/layout.tsx` | Header restructured; global tagline removed; `HeaderNav` + `Logo` wired in |
| `app/problems/page.tsx` | Wrapped in `library-layout` (sidebar + main column) |
| `app/globals.css` | Header restyle, library layout/rail styles, 3-column grid |

> The Difficulty/Status filter chips render disabled — they are the hook for a future client-side filtering pass over the grid.

### v1.2 — flow redesign + landing rebuild (2026-06-19)

| Area | Before (v1.1) | After (v1.2) |
|------|---------------|--------------|
| **Primary flow** | Landing → Daily / Practice | Landing → **Problems (category picker)** → Practice |
| **Daily challenge** | `/daily` page + `mode=daily` API + curated-only selection | **Removed entirely** (page, API mode, library fns, nav link, tests) |
| **Practice** | Random draw across whole library | **Category-aware**: `/practice?category=<setupType>` drills one setup type; no param = Mixed |
| **Problems page** | — | **New** `/problems` — grid of category cards (7 setup types + Mixed) with per-pattern visuals and live chart counts |
| **Landing page** | Thin hero + 3 steps | **Full redesign** (trading-terminal aesthetic): expanded explainer, use-case grid, animated signature chart, seamless footer |
| **Nav** | Practice · Daily · Journal · Admin | Problems · Practice · Journal · Admin |

> The v1.1 prediction model (4-bucket over/under vs. per-setupType anchor, cutoff-candle normalization, tiered scoring) and the curation system are **unchanged** this sprint. See the v1.1 notes below.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        PIPELINE (offline)                   │
│  fetch.ts → build.ts → challenges.json + baseRates.json    │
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
│                 │         → toPublic()  (no future leak)    │
│                 │                                           │
│  User predicts ─┴──→ POST /api/challenge ──→ Reveal        │
│                            ↓                                │
│                     AnswerResult { outcome, future,         │
│                       anchor, rawMove, baseRate, score }    │
│                                                             │
│  /admin/curate ────→ GET/POST /api/curate                  │
│                            ↓                                │
│                     curations.json (overlay)                │
└─────────────────────────────────────────────────────────────┘
```

---

## Key Files

| File | Purpose |
|------|---------|
| `lib/challenge.ts` | Core types: Challenge, Outcome, toPublic() |
| `lib/constants.ts` | BUCKET_BAND_PERCENT, FUTURE_WINDOW, labels |
| `lib/categories.ts` | **NEW** Category catalog (7 setup types + Mixed): order, copy, hrefs |
| `lib/scoring.ts` | computeScore(), isCorrect(), streak logic |
| `lib/library.ts` | Selection: getPracticeChallenge, getDrillChallenges, **getCategoryCounts** (daily fns removed) |
| `lib/curation.ts` | Curation types and merge utilities |
| `pipeline/build.ts` | Normalization, bucketing, anchor computation |
| `public/data/curations.json` | Curation overlay (separate from pipeline) |

### New UI components (this sprint)

| Component | Purpose |
|-----------|---------|
| `components/CategoryGrid.tsx` + `CategoryCard.tsx` | Problems-page category cards (presentational; consume `CategoryCardData[]`) |
| `components/Footer.tsx` | Gradient-fade footer that blends into the page background |
| `components/visuals/HeroChart.tsx` | Landing signature: animated candles + "NOW" cutoff + shrouded `?` future |
| `components/visuals/PatternGlyph.tsx` | Per-pattern SVG motif for each category |
| `components/visuals/BaseRateBar.tsx` | Animated up/stalled/reversed odds bar |

---

## Routes

| Route | Purpose |
|-------|---------|
| `/` | Landing page (redesigned, trading-terminal aesthetic) |
| `/problems` | **NEW** Category picker — entry point into practice |
| `/practice` | Practice mode; `?category=<setupType>` drills one type, else Mixed |
| `/journal` | View past attempts |
| `/login` | Magic link auth (requires Supabase) |
| `/admin/curate` | Curation admin UI |

> `/daily` has been **removed**.

### API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/challenge` | GET | Get challenge (setup only, no leak). Optional `?setupType=` filter; unknown/absent = full library |
| `/api/challenge` | POST | Submit prediction, get reveal |
| `/api/challenges` | GET | List challenges with filters |
| `/api/curate` | POST | Save curation decision |
| `/api/curations` | GET | Get all curations |
| `/api/share` | GET | Generate share card image |

> The `mode=daily` GET branch has been **removed**.

---

## Categories (Problems page)

Cards draw from the existing `setupType` field. Counts from the committed library (784 challenges):

| Category | Charts |
|----------|--------|
| Mixed (all) | 784 |
| Uptrend | 173 |
| Failed breakout | 171 |
| Downtrend | 169 |
| Breakout | 122 |
| Reversal | 71 |
| Unclassified | 47 |
| Range | 31 |

---

## Prediction Model (unchanged since v1.1)

Predict the move **relative to the per-setupType anchor**, over a fixed future window:

| Bucket | Condition |
|--------|-----------|
| `very_under` | > 7% below anchor |
| `under` | 0–7% below anchor |
| `over` | 0–7% above anchor |
| `very_over` | > 7% above anchor |

Scoring: +3 exact "very" tier · +2 exact inner tier · 0 adjacent · −2 opposite extreme.

---

## Curation System (unchanged since v1.1)

- `pipeline/challenges.json` — pipeline output (read-only)
- `public/data/curations.json` — manual overrides, merged at runtime via `mergeCuration()`
- Admin UI at `/admin/curate` (view full reveal, filter, confirm/override/skip)
- **Note:** with Daily removed, curation no longer gates any user-facing selection. It remains available as a quality tool; practice/drill modes draw from all challenges (curated + uncurated).

---

## Test Coverage

**191 tests passing, 1 skipped** (11 files) as of 2026-06-19.

| Test File | Focus |
|-----------|-------|
| bucketing.test.ts | Normalization, bucketing logic, no-leak |
| scoring.test.ts | computeScore, isCorrect, streaks |
| library-selection.test.ts | Filters, drill mode, **getCategoryCounts**, practice selection |
| curation.test.ts | Merge utilities, API endpoints |
| api.test.ts | API routes incl. `setupType` filtering + no-leak |
| components / workbench-components / stats / journal / share / pipeline build | UI + logic |

> The former `daily.test.ts` and the `getDailyChallenge` suite were removed with the feature.

---

## Verification

**v1.3 (UI polish, 2026-06-20):**
- ✅ `npm run typecheck` — clean.
- ⏳ `npm run build` / `npm test` — not re-run this sprint (UI/CSS only, no logic changes). `next lint` is not configured (interactive setup prompt).

**v1.2 (end of sprint, 2026-06-19):**
- ✅ `npm run build` — succeeds; routes show `/problems` + `/practice`, no `/daily`.
- ✅ `npm run typecheck` — clean (fixed a pre-existing `bucketing.test.ts` type error this sprint).
- ✅ `npm test` — 191 passing / 1 skipped.

---

## Running Locally

```bash
npm install
npm run dev        # http://localhost:3000
npm test
npm run build
```

**URLs:** App `/` · Problems `/problems` · Practice `/practice` · Admin `/admin/curate`

---

## Current State

- **Pipeline**: 784 challenges across 7 setup types.
- **Flow**: Landing → Problems → Practice is live and fully functional (anonymous works; Supabase optional for persistence).
- **UI**: v1.3 branding (logo), refined sticky header, 3-column Problems grid, and the practice-library sidebar are in place.

---

## Next Steps

1. **Commit** this sprint's work.
2. **Docs**: sync `README.md` (still describes the old 3-way model and Daily flow).
3. **Visual QA**: run the app and eyeball landing + problems on desktop/mobile.
4. **Decide** the future of curation now that Daily is gone (keep as quality tool, or repurpose to feature/sort categories).
5. **Deploy** to Vercel.
6. **Future (v2)**: multi-timeframe, volatility-scaled bands, leaderboards.
