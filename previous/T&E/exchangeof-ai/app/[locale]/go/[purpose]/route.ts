/* GET /[locale]/go/[purpose] — leave for a vendor's own page (Round 4 · Part 3; ADR-0017 §3 decision 2). A plain anchor
   leads here (lib/routes.ts `goHref`); lib/vendor-nav/handlers.ts says what it checks, in order. */
import { goHandler } from '@/lib/vendor-nav/handlers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(req: Request, { params }: { params: Promise<{ locale: string; purpose: string }> }): Promise<Response> {
  return goHandler(req, params)
}
