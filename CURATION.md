# Curation System Documentation

## Overview

The curation system allows manual review and classification override of auto-generated challenges. This is part of the v1.1 migration to improve challenge quality and accuracy.

## Architecture

### Storage Design

Curations are stored separately from the base challenge data to maintain a clean separation of concerns:

- **Base challenges**: `pipeline/challenges.json` (auto-generated, immutable)
- **Curations**: `public/data/curations.json` (manual edits, version-controlled)
- **Runtime**: Curations are merged with challenges at API request time

### Data Model

```typescript
// lib/curation.ts
interface Curation {
  setupType: SetupType;  // Override for auto-classification
  curated: boolean;      // true = manually verified
  timestamp: number;     // When curated (milliseconds)
}

type Curations = Record<string, Curation>;  // Keyed by challenge ID
```

### Files Created

1. **`lib/curation.ts`**: Type definitions and merge utilities
2. **`app/api/curations/route.ts`**: GET endpoint to retrieve all curations
3. **`app/api/curate/route.ts`**: POST endpoint to add/update curations
4. **`app/api/challenges/route.ts`**: GET endpoint for merged challenges with filtering
5. **`public/data/curations.json`**: Curation storage (starts empty)
6. **`__tests__/curation.test.ts`**: Comprehensive test suite

## API Endpoints

### GET /api/curations

Retrieves all curation data.

**Response:**
```json
{
  "sx2oib": {
    "setupType": "breakout",
    "curated": true,
    "timestamp": 1729000000000
  },
  "1wyht0o": {
    "setupType": "reversal",
    "curated": true,
    "timestamp": 1729000001000
  }
}
```

### POST /api/curate

Creates or updates a curation record.

**Request Body:**
```json
{
  "challengeId": "sx2oib",
  "setupType": "breakout",
  "curated": true
}
```

**Response:**
```json
{
  "success": true,
  "curation": {
    "setupType": "breakout",
    "curated": true,
    "timestamp": 1729000000000
  }
}
```

**Valid setupTypes:**
- `uptrend`
- `downtrend`
- `range`
- `breakout`
- `failed_breakout`
- `reversal`
- `unclassified`

**Validation:**
- `challengeId`: Required, must be a string
- `setupType`: Required, must be one of the valid types
- `curated`: Required, must be a boolean

### GET /api/challenges

Retrieves challenges with curations merged, with optional filtering.

**Query Parameters:**
- `setupType`: Filter by setup type (e.g., `?setupType=breakout`)
- `curated`: Filter by curation status (e.g., `?curated=true`)

**Examples:**
```
GET /api/challenges
GET /api/challenges?setupType=breakout
GET /api/challenges?curated=true
GET /api/challenges?setupType=breakout&curated=true
```

**Response:**
```json
[
  {
    "id": "sx2oib",
    "setupType": "breakout",  // Overridden by curation
    "curated": true,          // Overridden by curation
    "baseTimeframe": "1h",
    "timeframes": { ... },
    "outcome": "under",
    "why": "...",
    "rawMove": -3.39,
    "anchor": 2.21
  },
  ...
]
```

## Merge Logic

The `mergeCuration` function applies curation overrides to challenges:

```typescript
export function mergeCuration(challenge: Challenge, curation?: Curation): Challenge {
  if (!curation) {
    return challenge;
  }

  return {
    ...challenge,
    setupType: curation.setupType,
    curated: curation.curated,
  };
}
```

**Key properties:**
- Non-mutating: Creates a new object, doesn't modify the original
- Selective override: Only `setupType` and `curated` are overridden
- Original data preserved: All other challenge fields remain unchanged

## Usage Examples

### Curating a Challenge

```javascript
// Mark a challenge as a breakout and curated
const response = await fetch('/api/curate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    challengeId: 'sx2oib',
    setupType: 'breakout',
    curated: true
  })
});

const result = await response.json();
console.log(result.success); // true
```

### Fetching Curated Breakouts

```javascript
// Get all curated breakout challenges
const response = await fetch('/api/challenges?setupType=breakout&curated=true');
const challenges = await response.json();

console.log(`Found ${challenges.length} curated breakout challenges`);
```

### Getting All Curations

```javascript
// Retrieve all curation metadata
const response = await fetch('/api/curations');
const curations = await response.json();

Object.keys(curations).forEach(id => {
  const c = curations[id];
  console.log(`${id}: ${c.setupType} (curated: ${c.curated})`);
});
```

## Testing

The test suite covers:

1. **Merge utility tests**:
   - Merging with and without curations
   - Non-mutation guarantee
   - Bulk merging

2. **API endpoint tests**:
   - Creating and updating curations
   - Validation and error handling
   - Filtering challenges by setupType and curated status
   - Edge cases (missing files, invalid input)

Run tests with:
```bash
npm test -- curation.test.ts
```

## Migration Notes

- The curations file starts empty (`{}`)
- Curations are applied at runtime, not persisted to challenges.json
- The original pipeline output remains unchanged
- Curations are version-controlled and can be reviewed via Git

## Future Enhancements

Potential improvements:
- Admin UI for curation workflow
- Bulk import/export of curations
- Curation history tracking
- Multi-user curation with conflict resolution
- Automated curation suggestions based on patterns
