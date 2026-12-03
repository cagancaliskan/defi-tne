/* POST /api/uploads — open a chunked upload (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10). The gate
   and the work are lib/uploads/handlers.ts (tests/perimeter/api-route-guards.test.ts). maxDuration: vercel.json. */
export { openUploadHandler as POST } from '@/lib/uploads/handlers'

export const runtime = 'nodejs'
