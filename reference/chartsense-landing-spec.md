# ChartSense — Landing Page Build Spec

> **For the coding agent:** Build the landing page described below. It is the first page users see (`app/page.tsx`), before they choose Daily Challenge or Practice. Companion to `chartsense-spec.md` (base spec) and `chartsense-design-v2.md`. Use the existing stack (Next.js App Router + React + TypeScript). Match the app's existing styling system if one exists; if not, establish the token system in §3 here. Honor the quality floor in §8.

---

## 1. Purpose & user goal

Single job: get a first-time visitor to understand what ChartSense is in one sentence and click into one of two actions. Everything else is secondary.

Primary CTAs (both visible above the fold, equal visual weight):
- **Start practicing** → routes to `/practice`
- **Today's challenge** → routes to `/daily`

Secondary: a brief explanation of the concept and the honest-framing line, further down the page for users who scroll.

## 2. Required sections (in order)

1. **Hero** — product name, one-line value proposition, the two primary CTAs, and an animated visual signature (see §4). Above the fold.
2. **How it works** — three steps: (1) read an anonymized chart, (2) call where it goes vs. the historical odds, (3) reveal the outcome + base rate. Concise; supports scroll-reveal animation.
3. **The honest-framing band** — surface the tagline prominently: *"We don't predict markets. We train your eye and show you the odds."* Plus the one-line educational/not-financial-advice disclaimer (pull from `lib/constants.ts`, do not hardcode a second copy).
4. **Final CTA** — repeat the two primary actions so a scrolled user doesn't have to scroll back up.
5. **Footer** — minimal: product name, disclaimer link, nothing heavy.

## 3. Design direction

The agent should make deliberate, non-templated choices (palette, type, layout) specific to this product. Constraints and starting points:

- **Subject world:** price action, candlesticks, market structure, probability/odds. Distinctive visual ideas should come from this world (candles, gridlines, tickers, distributions) rather than generic SaaS decoration.
- **Tone:** sharp, precise, a little serious — this is a skill-training tool for traders, not a casual game. Avoid playful/cartoonish.
- **Token system:** define 4–6 named hex colors, a display typeface + body typeface (deliberately paired, not the same generic defaults), and a clear type scale. State the tokens at the top of the implementation.
- **Avoid the AI-default looks:** not the cream-background/serif/terracotta combo; not the near-black-with-single-acid-accent combo; not the broadsheet/hairline-rules combo — unless genuinely the best fit, in which case justify it.
- **One signature element** carries the page's identity (see §4). Keep everything else quiet around it.

## 4. Text animations & effects (the core ask)

The page must feel modern and alive through motion. Required:

- **Hero headline animation on load:** an orchestrated entrance — e.g. staggered word/character reveal, type-on, or mask-wipe. One well-executed entrance beats many scattered effects.
- **Animated signature visual:** a live, looping price-action motif tied to the subject — e.g. candlesticks drawing in, a line tracing a chart path, or an ambient candle/gridline backdrop. This is the page's memorable element.
- **Scroll-triggered reveals:** "How it works" steps and section headers animate in as they enter the viewport (fade/slide/stagger).
- **Hover micro-interactions:** CTAs and interactive elements respond on hover/focus (subtle scale, underline draw, glow, etc.).

Constraints:
- Prefer CSS transitions/animations and the Intersection Observer API for scroll reveals. A lightweight animation library (e.g. Framer Motion) is acceptable if already in the project or worth adding; do not pull in heavy dependencies for simple effects.
- Animations must be smooth (target 60fps; animate transform/opacity, not layout properties).
- Effects serve clarity and personality — do not let motion delay comprehension or the CTAs becoming usable.

## 5. Copy

Write real copy, not lorem ipsum. Requirements:
- Headline: one line, concrete, names the actual thing (chart-reading skill / reading the odds). Not generic hype ("Unlock your potential").
- Subhead: one sentence on what the user does and what's different (base-rate honesty).
- Keep the register plain and active. Buttons say exactly what happens ("Start practicing", "Today's challenge").
- The tagline and disclaimer text come from `lib/constants.ts`.

## 6. Routing & integration

- File: `app/page.tsx`.
- CTAs use Next.js `<Link>` to `/practice` and `/daily`.
- No data fetching required on this page; it is static/presentational. Do not import the challenge library or any server-only module here.
- Disclaimer/tagline imported from `lib/constants.ts`.

## 7. Responsive

- Mobile-first; must look intentional on a narrow viewport, not just a squeezed desktop layout.
- Both CTAs reachable without scrolling on a typical phone screen.
- Animated signature visual degrades gracefully on small screens (simplify rather than break).

## 8. Quality floor (non-negotiable)

- Responsive down to mobile.
- Visible keyboard focus states on all interactive elements.
- `prefers-reduced-motion`: respect it — disable or strongly reduce the animations when set.
- Semantic HTML (one `<h1>`, landmark elements), alt text where applicable.
- No layout shift from the load animations (reserve space; animate transform/opacity).

## 9. Acceptance criteria

- The page renders at `/` with hero, how-it-works, honest-framing band, final CTA, and footer.
- Both primary CTAs are visible above the fold and route correctly to `/practice` and `/daily`.
- Hero has an orchestrated load animation and an animated price-action signature visual.
- Section content reveals on scroll.
- Tagline and disclaimer are present and sourced from `lib/constants.ts`.
- With `prefers-reduced-motion: reduce`, animations are disabled/reduced and the page is fully usable.
- Keyboard-navigable with visible focus; passes a basic mobile-viewport check.
