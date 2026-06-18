// app/api/challenges/route.ts
// GET endpoint to retrieve challenges merged with curation data
// Supports filtering by setupType and curated status

import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { getLibrary, filterBySetupType, filterByCurated } from '@/lib/library';
import { mergeCurations } from '@/lib/curation';
import type { Curations } from '@/lib/curation';
import type { Challenge, SetupType } from '@/lib/challenge';

const CURATIONS_PATH = path.join(process.cwd(), 'public', 'data', 'curations.json');

const VALID_SETUP_TYPES = [
  'uptrend',
  'downtrend',
  'range',
  'breakout',
  'failed_breakout',
  'reversal',
  'unclassified',
] as const;

function isValidSetupType(value: unknown): value is SetupType {
  return (
    typeof value === 'string' &&
    (VALID_SETUP_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Load curations from disk. Returns empty object if file doesn't exist or can't be read.
 */
async function loadCurations(): Promise<Curations> {
  try {
    const data = await fs.readFile(CURATIONS_PATH, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    // If file doesn't exist or is invalid, return empty object
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {};
    }
    console.error('Error reading curations:', error);
    return {};
  }
}

/**
 * GET /api/challenges
 * Query params:
 *   - setupType: Filter by setup type (e.g., ?setupType=breakout)
 *   - curated: Filter by curation status (e.g., ?curated=true)
 *
 * Returns: Array of challenges with curations merged
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const setupTypeParam = url.searchParams.get('setupType');
    const curatedParam = url.searchParams.get('curated');

    // Validate and narrow setupType parameter if provided
    let validatedSetupType: SetupType | null = null;
    if (setupTypeParam) {
      if (!isValidSetupType(setupTypeParam)) {
        return NextResponse.json(
          {
            error: `Invalid setupType. Must be one of: ${VALID_SETUP_TYPES.join(', ')}`,
          },
          { status: 400 }
        );
      }
      validatedSetupType = setupTypeParam;
    }

    // Validate curated parameter if provided
    let curatedFilter: boolean | undefined;
    if (curatedParam !== null) {
      if (curatedParam === 'true') {
        curatedFilter = true;
      } else if (curatedParam === 'false') {
        curatedFilter = false;
      } else {
        return NextResponse.json(
          { error: 'Invalid curated parameter. Must be "true" or "false"' },
          { status: 400 }
        );
      }
    }

    // Load base challenges and curations
    let challenges: Challenge[] = getLibrary();
    const curations = await loadCurations();

    // Merge curations into challenges
    challenges = mergeCurations(challenges, curations);

    // Apply filters
    if (validatedSetupType) {
      challenges = filterBySetupType(challenges, validatedSetupType);
    }

    if (curatedFilter !== undefined) {
      challenges = filterByCurated(challenges, curatedFilter);
    }

    return NextResponse.json(challenges);
  } catch (error) {
    console.error('Error fetching challenges:', error);
    return NextResponse.json(
      { error: 'Failed to fetch challenges' },
      { status: 500 }
    );
  }
}
