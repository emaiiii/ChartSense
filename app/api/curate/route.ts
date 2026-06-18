// app/api/curate/route.ts
// POST endpoint to add/update curation decisions

import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import type { Curations } from '@/lib/curation';
import type { SetupType } from '@/lib/challenge';

const CURATIONS_PATH = path.join(process.cwd(), 'public', 'data', 'curations.json');

// Valid setup types from the Challenge type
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
 * POST /api/curate
 * Body: { challengeId: string, setupType: SetupType, curated: boolean }
 * Adds or updates a curation record in curations.json
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Validate request body
    if (!body.challengeId || typeof body.challengeId !== 'string') {
      return NextResponse.json(
        { error: 'challengeId is required and must be a string' },
        { status: 400 }
      );
    }

    if (!isValidSetupType(body.setupType)) {
      return NextResponse.json(
        {
          error: `setupType must be one of: ${VALID_SETUP_TYPES.join(', ')}`,
        },
        { status: 400 }
      );
    }

    if (typeof body.curated !== 'boolean') {
      return NextResponse.json(
        { error: 'curated must be a boolean' },
        { status: 400 }
      );
    }

    // Read existing curations
    let curations: Curations = {};
    try {
      const data = await fs.readFile(CURATIONS_PATH, 'utf-8');
      curations = JSON.parse(data);
    } catch (error) {
      // If file doesn't exist, start with empty object
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }

    // Add or update the curation
    curations[body.challengeId] = {
      setupType: body.setupType,
      curated: body.curated,
      timestamp: Date.now(),
    };

    // Write back to file
    await fs.writeFile(
      CURATIONS_PATH,
      JSON.stringify(curations, null, 2),
      'utf-8'
    );

    return NextResponse.json({
      success: true,
      curation: curations[body.challengeId],
    });
  } catch (error) {
    console.error('Error saving curation:', error);
    return NextResponse.json(
      { error: 'Failed to save curation' },
      { status: 500 }
    );
  }
}
