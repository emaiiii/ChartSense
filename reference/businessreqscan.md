# ChartSense — Business Requirements Scan

> Logged: 2026-06-26 — Co-CEO business analysis of v1.4 (`v1.4-daily-leaderboard` branch)
> Scope: strategic review, no code. Identifies business gaps and recommended requirements.

---

## Where we are

A genuinely good *product* with effectively no *business* layer yet. The core loop (predict → reveal → base rates → score), the daily, the leaderboard, and a spoiler-safe architecture with 210 passing tests reflect real engineering discipline. But as of v1.4 there is **no analytics, no activated accounts, no monetization, and no distribution engine.** Engine built; key not turned.

**Headline risk:** our core thesis — *"the daily drives return visits"* — is currently **unfalsifiable** because we instrument nothing. Most recommendations below flow from fixing that.

---

## Recommendations (prioritized)

### P1 — Stop flying blind *(do first)*
- **Add product analytics** (PostHog or Amplitude, free tier). Instrument the funnel: land → start practice → first prediction → return D1/D7 → share.
- **Define + track 3 north-star metrics:** (1) D1/D7 daily return rate, (2) predictions-per-session, (3) share-card generation rate. ~2 weeks of traffic validates or kills the thesis.
- **Activate Supabase accounts.** No user capture / email list / re-engagement channel exists today. The dormant "save your rank" stub is our highest-leverage conversion point.

### P2 — Decide the business model now (so we instrument toward it)
- Recommended: **freemium consumer subscription (~$9–15/mo "Pro").**
- Candidate premium wedge: unlimited practice (free tier daily-capped), personal performance dashboard (accuracy by setup type, weak-spot drills), expanded asset/timeframe coverage.
- **Reject ads** — they undercut the "we don't sell signals" credibility that is the whole brand.

### P3 — Build the growth loop deliberately
- Make the spoiler-free **share card** the centerpiece (streak, rank, branded, one-tap to X/Discord). It's a Wordle-style viral loop, currently unmeasured.
- **Streaks + email/push re-engagement** ("daily is live", "don't break your streak") — needs accounts (P1).
- Own **one distribution channel**: trading Discords / subreddits / X fintwit. Organic seeding beats paid for this audience.

### P4 — Content moat / TAM ceiling
- Today: **crypto-only (BTC/ETH), 1h, ~784 challenges** — narrow wedge, real ceiling (content memorization + excludes equities/FX/futures traders).
- Expand asset classes (equities, FX, indices) → multiplies TAM, natural premium feature.
- Activate the **already-built multi-timeframe schema** — near-free content multiplier.
- Treat curated content + base-rate honesty as the defensible moat.

### P5 — Compliance is a business requirement
- Financial-education space; trust-sensitive. **Before taking a dollar**, qualified review of disclaimer/ToS/Privacy (README already flags this).
- Add GDPR/privacy basics the moment we collect emails (P1); define data-retention stance. Cheap pre-revenue, existential post-revenue.

---

## Recommended sequence
1. **This sprint:** analytics + activate accounts + email capture (turn the key).
2. **Next 2–4 weeks:** run the daily *with instrumentation*; read retention before building more.
3. **If retention validates:** build share loop + streaks, then introduce the freemium wedge.
4. **In parallel:** expand content (assets/timeframes) + complete compliance review so payments aren't blocked.

## Open strategic fork (needs founder decision)
The roadmap above assumes a **consumer freemium subscription.** Alternatives reorder everything:
- **B2B:** license the engine to brokers / trading-education companies.
- **Audience/content play:** free tool, monetize a community/newsletter.

Picking among these three is a founder-level decision, not a unilateral one.
