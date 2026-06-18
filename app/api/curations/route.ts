// app/api/curations/route.ts
// GET endpoint to retrieve all curations from curations.json

import { NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import type { Curations } from '@/lib/curation';

const CURATIONS_PATH = path.join(process.cwd(), 'public', 'data', 'curations.json');

/**
 * GET /api/curations
 * Returns all curation data from curations.json
 */
export async function GET() {
  try {
    const data = await fs.readFile(CURATIONS_PATH, 'utf-8');
    const curations: Curations = JSON.parse(data);
    return NextResponse.json(curations);
  } catch (error) {
    // If file doesn't exist or is invalid, return empty object
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return NextResponse.json({});
    }
    console.error('Error reading curations:', error);
    return NextResponse.json({}, { status: 500 });
  }
}
