# ChartSense — Project Status

> Last updated: 2026-06-22 — v1.4 sprint (Daily challenge + anonymous Leaderboard)

---

## Application Overview

**ChartSense** is a "LeetCode for chart reading" — a training tool that shows anonymized historical price charts, asks users to predict what happens next, then reveals the actual outcome with historical base rates.

**Core Value Proposition:** Train pattern recognition skills on real price action without the noise of tickers, news, or hindsight bias.

---

## Current Version: v1.4

### What changed this sprint (2026-06-22) — Daily challenge + anonymous Leaderboard

Reintroduces the **daily challenge** (removed in v1.2) and adds an **anonymous daily leaderboard** that surfaces at the post-reveal moment. Built **anonymous-first — no accounts this sprint** (accounts + persistent ranking are the next sprint); the goal is to deploy the retention loop fast and learn whether the daily drives return visits before investing in auth. The v1.1 prediction model, scoring, `toPublic()` no-leak chokepoint, and curation system are reused unchanged.

| Area | Before (v1.3) | After (v1.4) |
|------|---------------|--------------|
| **Daily challenge** | Removed in v1.2 | **Restored** at `/daily` — one deterministic chart per UTC date, same for all users, rolls at midnight |
| **Daily pool** | — | Drawn **only from the curated set** (`curated: true`). Re-activates the curation system, which previously gated nothing |
| **Leaderboard** | — | **New** anonymous daily board: ranks today's players by score, resets each UTC day, surfaced immediately below the reveal ("You scored +3 — 209th of 1,023 today") |
| **Identity** | — | None — submission, not identity. Optional arcade-style **ephemeral display name** at submit; own result tracked in `localStorage`. A stubbed "Save your rank — coming soon" placeholder marks the future accounts conversion point |
| **Spoiler protection** | — | The board is **gated behind having answered today** (client-flow gate + server soft-check); its payload never carries answer fields |
| **Storage** | — | Dual-backend store: **LocalStore active** (deterministic synthetic demo field, 400–1200 players/day, so the board is populated & testable with no Supabase); **SupabaseStore built but dormant** — flips on automatically when env is configured, zero caller changes |

#### New / changed files

| File | Purpose |
|------|---------|
| `lib/leaderboard.ts` | **NEW** `LeaderboardStore` interface + `LocalStore` (synthetic field) + dormant `SupabaseStore` + `getLeaderboardStore()` factory; the single no-leak chokepoint for board rows |
| `app/api/leaderboard/route.ts` | **NEW** `GET` (spoiler-gated board) + `POST` (record a result) |
| `app/daily/page.tsx` | **NEW (restored)** single deterministic daily; reasoning box + reveal + leaderboard surfacing + ephemeral name + "coming soon" stub |
| `components/LeaderboardPanel.tsx` | **NEW** post-reveal rank surfacing (top entries + window around `you`), name entry, demo-board caption, conversion stub |
| `lib/dailyState.ts` | **NEW** client `localStorage` answered-gate + completed-state restore (`chartsense:daily`) |
| `public/data/curations.json` | **NEW** curation seed: 30 hand-picked `curated:true` ids across all 7 setup types (also fixes the previously-red curation tests) |
| `__tests__/daily-leaderboard.test.ts` | **NEW** 18 tests: determinism, curated-only pool, daily/leaderboard no-leak, ranking + tie-break, spoiler gate, synthetic-field determinism |
| `lib/challenge.ts` | Added `score: number` to `AnswerResult` |
| `lib/library.ts` | Restored `getDailyChallenge(dateKey)` — merges curations, filters `curated:true`, picks via `dailyIndex` |
| `app/api/challenge/route.ts` | Restored `mode=daily` GET branch; POST returns `score`, records a daily result; fixed stale error string |
| `supabase/schema.sql` | Added dormant `daily_results` table + indexes + RLS (insert open; select exposes only board-safe columns) |
| `components/HeaderNav.tsx` | Restored the **Daily** nav link (first entry) |
| `app/globals.css` | Daily/leaderboard styles + compact daily intro header |
| `vitest.config.ts` | `fileParallelism: false` — fixes a shared-fixture race between the curation and daily suites |

> **Daily UI also gained** a compact intro header (eyebrow + "Today's chart" + description, mirroring the Problems page) and the "Explain your reasoning" note box (spec §5), wired like the practice workbench (captured pre-answer, saved to the journal, restored on reload).

### v1.3 — UI polish & branding (2026-06-20)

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
│  /daily ──→ GET /api/challenge?mode=daily (curated, no leak)│
│      │            ↓                                         │
│   answer ──→ POST /api/challenge {mode:daily} ──→ Reveal    │
│                            ↓ (records anon result)          │
│   GET /api/leaderboard?answered=1 ──→ rank surfacing        │
│        (spoiler-gated; LocalStore synthetic field active,   │
│         SupabaseStore dormant until env is set)             │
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
| `lib/library.ts` | Selection: getPracticeChallenge, getDrillChallenges, getCategoryCounts, **getDailyChallenge** (restored — curated pool) |
| `lib/leaderboard.ts` | **NEW** LeaderboardStore + LocalStore (synthetic field) + dormant SupabaseStore + factory |
| `lib/dailyState.ts` | **NEW** client localStorage answered-gate + completed-state restore |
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
| `/daily` | **Restored (v1.4)** — one deterministic curated chart per UTC date + post-reveal leaderboard |
| `/problems` | Category picker — entry point into practice |
| `/practice` | Practice mode; `?category=<setupType>` drills one type, else Mixed |
| `/journal` | View past attempts |
| `/login` | Magic link auth (requires Supabase) |
| `/admin/curate` | Curation admin UI |

### API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/challenge` | GET | Get challenge (setup only, no leak). `?setupType=` drills a category; `?mode=daily` serves the curated daily; absent = full library |
| `/api/challenge` | POST | Submit prediction, get reveal (incl. `score`); `{mode:"daily"}` also records an anonymous board result |
| `/api/leaderboard` | GET | **NEW** Spoiler-gated daily board: `{ board:[{rank,displayLabel,score}], totalPlayers, you? }`. Returns 403 before answering; never carries answer fields |
| `/api/leaderboard` | POST | **NEW** Record an anonymous daily result |
| `/api/challenges` | GET | List challenges with filters |
| `/api/curate` | POST | Save curation decision |
| `/api/curations` | GET | Get all curations |
| `/api/share` | GET | Generate share card image |

> The `mode=daily` GET branch has been **restored** (v1.4).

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
- **Re-activated in v1.4:** the **daily challenge draws only from the curated set** (`curated: true`). 30 ids are seeded as curated in `curations.json` (merged at runtime). Practice/drill modes still draw from all challenges; only the daily is gated on curation.

---

## Test Coverage

**210 tests passing, 1 skipped** (12 files) as of 2026-06-22.

| Test File | Focus |
|-----------|-------|
| bucketing.test.ts | Normalization, bucketing logic, no-leak |
| scoring.test.ts | computeScore, isCorrect, streaks |
| library-selection.test.ts | Filters, drill mode, getCategoryCounts, practice selection |
| **daily-leaderboard.test.ts** | **NEW** Daily determinism, curated-only pool, daily/leaderboard no-leak, ranking + tie-break, spoiler gate, synthetic-field determinism |
| curation.test.ts | Merge utilities, API endpoints |
| api.test.ts | API routes incl. `setupType` filtering, `mode=daily`, `score`, no-leak |
| components / workbench-components / stats / journal / share / pipeline build | UI + logic |

> `vitest.config.ts` sets `fileParallelism: false` to avoid a shared-fixture (`curations.json`) race between the curation and daily suites. The curation suite (previously red — missing `curations.json`) is green again now that the seed file is committed.

---

## Verification

**v1.4 (Daily + Leaderboard, 2026-06-22):**
- ✅ `npm run typecheck` — clean.
- ✅ `npm test` — **210 passing / 1 skipped** (12 files), stable across repeated runs.
- ✅ `npm run build` — succeeds; `/daily` + `/api/leaderboard` registered.
- ✅ QA acceptance gate — all §10 criteria pass; no-leak / spoiler-gate / determinism / curated-pool probes clean.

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

- **Pipeline**: 784 challenges across 7 setup types (30 seeded `curated: true`).
- **Flow**: Landing → Problems → Practice **and** Landing → Daily → Reveal → Leaderboard are live and fully functional (all anonymous; Supabase optional).
- **Leaderboard**: running in **local-only mode** (deterministic synthetic demo field) — fully testable now; upgrades to a real cross-user board automatically once Supabase env is set, with no code changes.
- **UI**: v1.3 branding + v1.4 daily/leaderboard surfaces in place.
- **Branch**: work is on `v1.4-daily-leaderboard` (not yet merged to `main`).

---

## Next Steps

1. **Deploy** to Vercel (local-leaderboard mode) and watch whether the daily drives return visits.
2. **Docs**: sync `README.md` (still describes the old 3-way model; predates Daily's return).
3. **Next sprint — Accounts & persistent ranking** (spec §11): real auth, persistent identity on the board, streaks, and turning the "save your rank — coming soon" stub into a functional conversion. Connecting Supabase activates the dormant `SupabaseStore` + `daily_results` table.
4. **Harden** the (intentionally soft) anonymous spoiler gate with a signed answer token once accounts exist.
5. **Future (v2)**: multi-timeframe, volatility-scaled bands, secondary boards.

> **Business strategy:** see [`businessreqscan.md`](businessreqscan.md) (2026-06-26 co-CEO scan) — analytics + account activation, monetization model, growth loop, content/TAM expansion, and compliance requirements.
