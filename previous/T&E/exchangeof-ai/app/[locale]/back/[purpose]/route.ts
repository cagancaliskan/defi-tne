/* GET /[locale]/back/[purpose] — where a vendor's page sends the person back (Round 4 · Part 3; ADR-0017 §3 decision 2).
   Only a landing: the vendor's signed webhook is the record (decision 3). lib/vendor-nav/handlers.ts. */
import { backHandler } from '@/lib/vendor-nav/handlers'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(req: Request, { params }: { params: Promise<{ locale: string; purpose: string }> }): Promise<Response> {
  return backHandler(req, params)
}
