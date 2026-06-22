import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/__tests__/**/*.test.{ts,tsx}'],
    // curation.test.ts and daily-leaderboard.test.ts both mutate the shared
    // on-disk fixture public/data/curations.json (write/unlink). With Vitest's
    // default cross-file parallelism they can interleave: the curation suite can
    // empty/delete the file at the moment getDailyChallenge() reads it, collapsing
    // the curated daily pool to zero and intermittently failing the daily suite.
    // Disable cross-file parallelism so these fixture-mutating suites cannot race.
    // (QA fix — test isolation only; no production code changed.)
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
