// app/api/share/route.tsx
// Serverless OG image for the shareable result card (spec §4, §8).
//
// NOTE: filename is route.tsx (not .ts) because the OG card is authored as JSX,
// which TypeScript only parses in a .tsx file. Next.js treats route.tsx exactly
// like route.ts for routing — the `/api/share` endpoint is unchanged.
//
// SPOILER-SAFETY: this route renders ONLY the user's result/streak/accuracy +
// branding. It reads its inputs through `parseShareParams`, which can only ever
// surface those three fields — there is no code path here that can read or draw
// the chart's `outcome`/`future`/answer. (See lib/share.ts.)
//
// RUNTIME CHOICE: `nodejs`. `next/og`'s ImageResponse runs on both edge and
// nodejs runtimes; we pick nodejs because this route imports a plain TS constant
// (`TAGLINE` from lib/constants.ts), and the Node runtime imports that module
// with zero edge-compatibility caveats. The card is tiny and fully cacheable, so
// the (negligibly) higher cold-start of nodejs over edge doesn't matter here.

import { ImageResponse } from 'next/og';
import { parseShareParams } from '@/lib/share';
import { TAGLINE } from '@/lib/constants';

export const runtime = 'nodejs';

const WIDTH = 1200;
const HEIGHT = 630;

// App palette (mirrors app/globals.css :root so the card matches the product).
const COLORS = {
  bg: '#0a0d12',
  panel: '#11161d',
  border: '#232b36',
  text: '#c9d1d9',
  textDim: '#8b949e',
  accent: '#58a6ff',
  correct: '#2ea043',
  incorrect: '#f85149',
};

export async function GET(req: Request) {
  // parseShareParams never throws and clamps everything to safe defaults, so
  // missing/garbage query strings can't crash the render.
  const { correct, streak, accuracy } = parseShareParams(
    new URL(req.url).searchParams,
  );

  const badgeColor = correct ? COLORS.correct : COLORS.incorrect;
  const badgeText = correct ? 'Correct ✓' : 'Missed ✗';

  const image = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: COLORS.bg,
          padding: '64px 72px',
          fontFamily: 'sans-serif',
          color: COLORS.text,
        }}
      >
        {/* Header: brand */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div
            style={{
              fontSize: 40,
              fontWeight: 700,
              letterSpacing: 1,
              color: COLORS.text,
            }}
          >
            ChartSense
          </div>
        </div>

        {/* Center: the user's result badge */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '18px 40px',
              borderRadius: 20,
              backgroundColor: badgeColor,
              color: '#0a0d12',
              fontSize: 72,
              fontWeight: 800,
            }}
          >
            {badgeText}
          </div>

          {/* Streak + accuracy stats row */}
          <div
            style={{
              display: 'flex',
              marginTop: 44,
              gap: 28,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '16px 32px',
                borderRadius: 16,
                backgroundColor: COLORS.panel,
                border: `1px solid ${COLORS.border}`,
                fontSize: 44,
                fontWeight: 700,
              }}
            >
              🔥 {streak} streak
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '16px 32px',
                borderRadius: 16,
                backgroundColor: COLORS.panel,
                border: `1px solid ${COLORS.border}`,
                fontSize: 44,
                fontWeight: 700,
              }}
            >
              {accuracy}% accuracy
            </div>
          </div>
        </div>

        {/* Footer: tagline (honest framing, spec §3) */}
        <div
          style={{
            display: 'flex',
            fontSize: 26,
            color: COLORS.textDim,
          }}
        >
          {TAGLINE}
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      headers: {
        // Cache aggressively at the CDN: the image is a pure function of its
        // query params, so identical params always produce the same pixels.
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, immutable',
      },
    },
  );

  return image;
}
