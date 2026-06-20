# ChartSense — Design Spec: Prediction Model & Challenge Structure (v1.1)

> **For the coding agent:** Companion to `chartsense-spec.md` (the base spec). Where this doc and the base spec conflict on the prediction model, normalization rule, or roadmap ordering, **this doc wins**. Everything else in the base spec is unchanged. Read the base spec for stack, file structure, data contract, and the no-leak invariant.

---

## 1. Prediction model

Replace the 3-way up/sideways/down pick with a 4-bucket over/under bet against a reference move, resolved over a fixed future window.

Buckets:
- `very_under`
- `under`
- `over`
- `very_over`

The UI must state the fixed window length explicitly (e.g. "over the next 20 candles").

*(Optional 5th center bucket `about_right` is permitted; if added, leave a `// TODO(decision)` and see §3.)*

## 2. Normalization (binding change to base spec §7)

Change the normalization baseline from the first candle to the cutoff candle:
- **Old:** normalize so `setup[0].c === 100`.
- **New:** normalize so `setup[79].c === 100` (cutoff close = baseline), applying the same scale factor to all OHLC in both setup and future.

Outcome metric is **point movement on the normalized scale** (baseline 100; a move to 105 = +5 points).

## 3. Anchor & bucketing

**Anchor:** the per-`setupType` historical average end-of-window move (in points, normalized scale), computed across the library. This is the over/under reference line. Store it alongside the existing base-rate data.

**Band:** fixed at 7 points for v1. Set `BUCKET_BAND_POINTS = 7` in `constants.ts`.
- `under` / `over` = within 7 points of the anchor (below / above).
- `very_under` / `very_over` = more than 7 points from the anchor (below / above).

**Bucketing rule.** Let `anchor` = expected move (points) for the challenge's `setupType`; `outcome` = `future[last].c − 100` (points); `band = 7`.

```
if      outcome <  anchor − band   -> 'very_under'   // >7 pts below anchor
else if outcome <  anchor          -> 'under'        // 0–7 pts below anchor
else if outcome <  anchor + band   -> 'over'         // 0–7 pts above anchor
else                               -> 'very_over'    // >7 pts above anchor
```

*(5-bucket variant: add a center `about_right` zone of width `±centerBand` around `anchor`; under/over on either side; very_under/very_over beyond `±7`.)*

Volatility-scaled bands are v2 — leave a `// TODO(v2)` at the band constant. Do not build in v1.

## 4. Scoring curve

"Correct" now means correct bucket. Keep all values as tunable constants in `constants.ts`.
- Correct, "very" tier (`very_under`/`very_over`): highest reward.
- Correct, inner tier (`under`/`over`): standard reward.
- Adjacent-bucket miss: small or zero.
- Opposite-extreme miss (`very_over` vs `very_under`): largest penalty.

Streak/accuracy from base spec §8 still apply, keyed on correct bucket. Whether adjacent-bucket counts as correct for streak purposes: `// TODO(decision)` — default to exact-bucket only.

## 5. Written read

Retain the free-text "explain your read" input as an unscored qualitative field. Do not grade it. Flow: write read → place bet → reveal scores the bet and shows actual move vs. anchor.

## 6. Challenge library structure

Replace random sampling with a categorized, curated library keyed on the existing `setupType` field (`uptrend | downtrend | range | breakout | failed_breakout | reversal | unclassified`).

- **Selection by category:** the challenge-serving layer must filter/sequence by `setupType` to enable drills (e.g. "10 breakout setups"). Keep a random option in practice mode; add a category-filtered option.
- **Curation:** add a `curated: boolean` field to the `Challenge` type (extends base spec §6). Hand-verify classification on a chosen subset, mark it `curated: true`. Daily challenges draw from the curated set.

## 7. Roadmap changes (re-prioritizes base spec §10)

- **Multi-timeframe (base spec §13): build immediately after the core loop.** Toggle 1W/1D/4H/1H on the same setup before betting; cutoff locked across all timeframes at the same real instant (no-leak invariant applies per-timeframe); resample one fine series.
- **Categorized drills: part of v1** (via §6).

Still later (unchanged): RR "trade simulator" mode, volatility-scaled bands (§3), drawing/journaling overlay (base spec §14), leaderboards, payments.

## 8. Net changes to the base spec (quick reference)

1. **§4 / §8:** prediction model is now the 4-bucket over/under model (§1, §3).
2. **§7 normalization:** baseline is `setup[79].c === 100` (cutoff). The pipeline acceptance criterion "`setup[0].c === 100`" becomes "`setup[79].c === 100`".
3. **§6 data contract:** add `curated: boolean`; store per-`setupType` expected-move anchors alongside base rates.
4. **§7 pipeline:** also emit the per-`setupType` expected end-of-window move (the anchor).
5. **Outcome field:** stored `outcome` is now the resolved bucket (`very_under | under | over | very_over`) via §3; also retain the raw normalized end move (for anchors and the reveal).
6. **Tests (extends base spec §9):** bucketing tests (known input → known bucket at known anchor/band); assert cutoff-normalization (`setup[79].c === 100`); assert pre-answer payload omits future + outcome + resolved bucket; keep the multi-timeframe cutoff-alignment test (now active, not skipped).
7. **UI:** display the fixed window length explicitly; show the anchor/reference move at reveal.
