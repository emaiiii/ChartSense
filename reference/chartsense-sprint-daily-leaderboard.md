# ChartSense — Sprint Spec: Daily Challenge + Leaderboard (v1.4)

> **For the coding agent:** Companion to `chartsense-spec.md`, `chartsense-design-v2.md`, and the v1.3 status doc. This sprint **reintroduces the daily challenge** (removed in v1.2) and adds a **leaderboard** built around it. Reuse the existing prediction model, scoring, `toPublic()` no-leak chokepoint, and Supabase `attempts` table — do not re-architect them. Where this doc conflicts with the v1.2 removal notes, this doc wins.

---

## 1. Sprint goal

Restore the daily challenge as the app's growth/retention loop, and ship an **anonymous daily leaderboard** that surfaces at the post-reveal moment. **No accounts are built this sprint** — accounts and persistent ranking are the explicit next sprint (§11). The purpose of shipping anonymous-first is to get the retention loop deployed and testable fast, and learn whether the daily drives return visits *before* investing in account infrastructure.

Definition of done: a deployed app where any visitor can play today's shared chart and, immediately after the reveal, see their score and where it ranks among today's players — all without the daily chart's answer leaking, and without requiring signup.

## 2. Scope

**IN:**
- Daily challenge: one deterministic shared chart per UTC date (restore).
- Anonymous daily leaderboard: ranks today's players by score; resets each UTC day.
- Post-reveal rank surfacing ("You scored +3 — that'd put you 47th of 1,210 today").
- Spoiler protection: leaderboard is gated behind having answered today.
- A **stubbed** "Save your rank / coming soon" affordance at the post-reveal moment (visual placeholder only — no working signup this sprint; it marks where the conversion prompt will go in the accounts sprint).

**OUT (explicitly deferred):**
- **Accounts / signup / persistent identity → next sprint (§11).** No real auth work this sprint.
- Persistent cross-day rank, display names on the board, streaks tied to an account → next sprint.
- All-time / global leaderboards (daily is the primary frame; see §7).
- Weekly/accuracy/streak secondary boards.
- Friends/social graph, profiles.
- Multi-timeframe, RR mode, drawing layer.

## 3. Restore the daily challenge

Reinstate what v1.2 removed, adapted to the current category-aware architecture:

- **Route:** restore `/daily` (`app/daily/page.tsx`).
- **Selection:** restore deterministic-by-UTC-date selection in `lib/library.ts` (the removed `getDailyChallenge`-equivalent). `index = hash(YYYY-MM-DD) % pool.length`; same chart for all users all day; rolls at UTC midnight.
- **Selection pool:** the daily MUST be drawn from the **curated** set only (`curated: true`), not the full auto-classified library. The daily chart is the one every user sees and may share — it must be hand-verified. (This re-activates the curation system, which the status doc notes currently gates nothing.)
- **API:** restore the `mode=daily` branch on `GET /api/challenge` (returns `toPublic()` — setup only, no leak), and ensure `POST /api/challenge` handles a daily submission.
- **Nav:** restore the Daily entry in `HeaderNav`.
- **Determinism:** identical id across two requests on the same UTC date; changes after UTC midnight (restore/keep the daily determinism test).

## 4. Data model (anonymous leaderboard — no accounts this sprint)

The leaderboard must work without accounts. The design question is how to have a board with no persistent identity. Approach:

- **Submission, not identity.** When any user (anonymous) submits the daily, record an anonymous daily result so a board can be aggregated. Store the minimum: `{ date_key, challenge_id, score, created_at }`, plus a transient self-chosen display label (see below). Do NOT store anything answer-revealing beyond `score`.
- **Self-chosen ephemeral name.** Let the player optionally type a display name at submission (like an arcade high-score entry — "pick a name to appear on today's board"). No auth, no uniqueness guarantee, no persistence beyond the day. Default to "Anonymous" if blank. Make clear it is not a saved account.
- **The requester's own result** is tracked client-side (`localStorage`, consistent with the existing anonymous daily persistence) so a reload shows their completed state and their place on the board.
- **Storage choice (`// TODO(decision)`):** simplest acceptable path is a single Supabase table `daily_results { id, date_key, challenge_id, score, display_label, created_at }` written on submit and read for the board. RLS: inserts allowed for the daily challenge; reads expose ONLY `display_label` + `score` + derived rank for a given `date_key` — never guess/outcome/future/bucket. If Supabase is not configured, the board may run in a local-only/in-memory degraded mode — leave a `// TODO(decision)`.
- **No `user_id`, no profile, no streak this sprint** — those arrive with accounts (§11). Reuse of the existing `attempts` table is NOT required here since there is no signed-in user; keep this path independent and simple.

> Note on integrity: an anonymous board is inherently gameable (no identity, refresh to replay, fake names). That is acceptable for this sprint — the goal is to validate the retention loop, not to run a competitive ranking. Accounts (§11) add the integrity layer later.

## 5. Leaderboard API

- **GET `/api/leaderboard?date=<YYYY-MM-DD>`** → ranked list for that day: `[{ rank, displayLabel, score }]`, plus the requester's own `{ rank, score }` if they've played (resolved client-side from their stored result).
- **Spoiler gate (critical):** the endpoint returns board data ONLY if the requester has already submitted an answer for that day's challenge. Anonymous "answered today" is tracked client-side (`localStorage`) and the POST answer must have been made before the board is served. Before answering, the board is withheld. Scores reveal the answer, so this gate protects the shared daily.
- **No answer fields:** the response must never include guess/outcome/future/bucket — only rank, display label, score. Add a test asserting this (mirrors the existing no-leak payload tests).
- **Default date:** absent `date` param = today (UTC).

## 6. Anonymous play (no accounts this sprint)

- **All play is anonymous.** Any visitor can play today's daily and, after answering, see where their score ranks and optionally appear on today's board under a self-chosen ephemeral label (§4).
- **Ephemeral by design.** A player's result and place are tracked client-side (`localStorage`) for the day; there is no cross-device identity, no saved history, no streak. Clearing storage loses local state — acceptable this sprint.
- **The "save your rank" affordance is a stub.** At the post-reveal moment, show a visual placeholder ("Save your rank & track your streak — coming soon") marking where the accounts conversion prompt will live. It does nothing this sprint; it does NOT collect emails or attempt signup. Its only job is to reserve the placement and let you gauge interest.

## 7. Leaderboard UX & flow (this is the point of the sprint)

The leaderboard must surface at the **post-reveal emotional peak**, not only as a nav tab.

**Daily flow, in order:**
1. User opens `/daily`, sees the setup chart (anonymous).
2. Places their over/under call.
3. **Reveal:** outcome + verdict + base rate + score earned (existing reveal).
4. **Rank surfacing (NEW):** immediately below the reveal, show their standing on today's board — their rank, nearby entries, and the top few. Offer an optional "pick a name to appear on today's board" entry (arcade-style, ephemeral).
5. **Share card** (existing, spoiler-free) sits alongside.
6. **Stubbed conversion affordance (NEW):** "Save your rank & track your streak — coming soon" placeholder (non-functional this sprint; §6).

**Rules:**
- **"Today," not all-time.** The primary board resets each UTC day so every day is winnable by a newcomer. Do not build an all-time board this sprint.
- **Board is locked until answered.** A user cannot view today's board before submitting (spoiler protection, §5). This also reinforces the play-first flow.
- **Rank by score** (the existing tiered score: +3 exact "very", +2 exact inner, 0 adjacent, −2 opposite extreme). Tie-break by earliest `created_at`.
- **Secondary entry point:** a quiet nav/widget link to today's board is fine, but the post-reveal surfacing is the primary placement.

## 8. Testing (extend existing Vitest suites)

- Daily determinism: same UTC date → same challenge id; changes after midnight (restore).
- Daily pool: daily selection only ever returns a `curated: true` challenge.
- Leaderboard payload: response contains only rank/displayLabel/score — NO guess/outcome/future/bucket (new no-leak test).
- Spoiler gate: `GET /api/leaderboard` withholds the board for a requester who has not answered today; returns it once they have.
- Ranking: scores sort correctly; ties break by timestamp.
- Keep the full suite green — run `npm test` AND `npm run build` this sprint (do not skip, even though there is UI work).

## 9. Sequencing (build order)

1. Restore daily selection (`lib/library.ts`) drawing from the curated pool + its determinism test.
2. Restore `/daily` route + `mode=daily` API branch (GET `toPublic`, POST submit) + nav entry.
3. Add the anonymous `daily_results` write path on submit + the ephemeral display-label entry (§4).
4. `GET /api/leaderboard` with the spoiler gate + no-leak test.
5. Post-reveal rank surfacing UI (§7 step 4) + the stubbed "coming soon" conversion placeholder.
6. Client-side `localStorage` answered-gate + completed-state-on-reload.
7. Full test pass + `npm run build`, then **deploy to Vercel**.

## 10. Acceptance criteria

- `/daily` serves one deterministic, curated chart per UTC date; same for all users; rolls at midnight.
- The pre-answer daily payload contains no future/outcome (existing no-leak holds).
- After answering, the user sees their score and their rank on today's board, and may appear under an optional ephemeral display label.
- The leaderboard cannot be viewed before answering (spoiler gate), and its payload never contains answer-revealing fields.
- Daily board ranks by score, ties broken by time, resets at UTC midnight.
- A non-functional "coming soon" save-your-rank placeholder appears at the post-reveal moment (no signup is built).
- `npm test` and `npm run build` both green; app deployed to a public URL.

## 11. Next sprint: Accounts & persistent ranking

The natural follow-on, to be built only after this sprint is deployed and the daily loop shows return visits:

- **Accounts/auth** (magic-link scaffolding already partly exists at `/login`): real signup.
- **Persistent identity on the board:** stable `display_name`, cross-device, cross-day rank.
- **Streaks** tied to an account; **journal** of past attempts tied to a user.
- **The conversion prompt becomes functional:** the §6 stub turns into a real "save your rank & streak" signup at the post-reveal moment — the value-first/account-second conversion.
- **Integrity:** authenticated results harden the board against the anonymous gaming noted in §4.

Other deferred items (still later, after accounts): secondary boards (streak, weekly, accuracy %), all-time/global views, friends, richer profiles. Revisit only after real users show the daily loop drives return visits.
