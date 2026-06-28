// pipeline/fetch.ts
// Offline data fetch for the ChartSense pipeline.
//
// Downloads monthly 1h kline bulk dumps from data.binance.vision for each
// symbol in SOURCE_SYMBOLS, unzips them, and writes the raw CSVs into
// data/raw/{SYMBOL}/. build.ts then reads those CSVs.
//
// IMPORTANT determinism / robustness notes:
//   - The month list is HARDCODED (no Date.now()/new Date()) so a re-run always
//     targets the same windows.
//   - Network may be unavailable in this environment. Every download is wrapped
//     in try/catch; on failure we log a warning and continue. This script must
//     NEVER crash the build — build.ts has a deterministic synthetic fallback
//     when no raw CSVs are present.
//
// Run with:  npm run fetch:data   (==> npx tsx pipeline/fetch.ts)

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';

import { SOURCE_SYMBOLS, BASE_INTERVAL, BINANCE_BULK_BASE } from '../lib/constants';

// Hardcoded 36 months per symbol (2022-01 .. 2024-12). DO NOT replace with
// new Date() — these must be stable so the committed dataset is reproducible.
const MONTHS: string[] = [
  '2022-01',
  '2022-02',
  '2022-03',
  '2022-04',
  '2022-05',
  '2022-06',
  '2022-07',
  '2022-08',
  '2022-09',
  '2022-10',
  '2022-11',
  '2022-12',
  '2023-01',
  '2023-02',
  '2023-03',
  '2023-04',
  '2023-05',
  '2023-06',
  '2023-07',
  '2023-08',
  '2023-09',
  '2023-10',
  '2023-11',
  '2023-12',
  '2024-01',
  '2024-02',
  '2024-03',
  '2024-04',
  '2024-05',
  '2024-06',
  '2024-07',
  '2024-08',
  '2024-09',
  '2024-10',
  '2024-11',
  '2024-12',
];

const RAW_DIR = join(process.cwd(), 'data', 'raw');

/** Build the bulk-dump URL for one symbol+month. */
function klineZipUrl(symbol: string, month: string): string {
  return (
    `${BINANCE_BULK_BASE}/data/spot/monthly/klines/` +
    `${symbol}/${BASE_INTERVAL}/${symbol}-${BASE_INTERVAL}-${month}.zip`
  );
}

/**
 * Download + unzip one month of klines into data/raw/{SYMBOL}/.
 * Returns true on success, false (with a warning) on any failure.
 */
async function fetchMonth(symbol: string, month: string): Promise<boolean> {
  const url = klineZipUrl(symbol, month);
  const outDir = join(RAW_DIR, symbol);
  const csvName = `${symbol}-${BASE_INTERVAL}-${month}.csv`;
  const outPath = join(outDir, csvName);

  if (existsSync(outPath)) {
    console.log(`  [skip] already have ${symbol} ${month}`);
    return true;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`  [warn] ${symbol} ${month}: HTTP ${res.status} ${res.statusText}`);
      return false;
    }
    const zipBytes = new Uint8Array(await res.arrayBuffer());

    // Binance zips contain a single CSV named like the zip. Unzip and write any
    // .csv entries we find.
    const files = unzipSync(zipBytes);
    mkdirSync(outDir, { recursive: true });

    let wrote = false;
    for (const [name, bytes] of Object.entries(files)) {
      if (!name.toLowerCase().endsWith('.csv')) continue;
      // Normalize the on-disk name so build.ts globbing is predictable.
      writeFileSync(outPath, Buffer.from(bytes));
      wrote = true;
      break;
    }
    if (!wrote) {
      console.warn(`  [warn] ${symbol} ${month}: no CSV found in archive`);
      return false;
    }
    console.log(`  [ok]   ${symbol} ${month} -> ${csvName}`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`  [warn] ${symbol} ${month}: download failed (${msg})`);
    return false;
  }
}

async function main(): Promise<void> {
  console.log('ChartSense fetch:data — downloading bulk 1h klines');
  console.log(`Symbols: ${SOURCE_SYMBOLS.join(', ')}  Months: ${MONTHS.length}`);
  mkdirSync(RAW_DIR, { recursive: true });

  let ok = 0;
  let fail = 0;
  for (const symbol of SOURCE_SYMBOLS) {
    console.log(`\n${symbol}:`);
    for (const month of MONTHS) {
      const success = await fetchMonth(symbol, month);
      if (success) ok++;
      else fail++;
    }
  }

  console.log(`\nDone. ${ok} files available, ${fail} failed/skipped.`);
  if (ok === 0) {
    console.warn(
      'No raw data was downloaded (network likely unavailable). ' +
        'build.ts will fall back to its deterministic synthetic generator.',
    );
  }
}

// Never let a rejection crash the process with a nonzero build-breaking stack.
main().catch((err) => {
  console.warn('fetch:data encountered an unexpected error but will not fail the build:');
  console.warn(err);
});
