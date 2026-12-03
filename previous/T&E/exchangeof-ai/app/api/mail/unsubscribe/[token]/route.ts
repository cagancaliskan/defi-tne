/* /api/mail/unsubscribe/<token> — one-click unsubscribe (Round 4 · Part 3 · Stage A, lane L2; RFC 8058; connect-list
   row 34). The URL every commercial mail's List-Unsubscribe header names (lib/mail/dispatch.ts). Public on purpose: the
   POST comes from the mail receiver's servers with no session, cookie or origin of ours — the token is the proof, and
   only the exact RFC 8058 body acts (lib/mail/unsubscribe.ts says the order). GET sends a person on to the page with the
   button; OPTIONS answers 405, exported so Next does not answer it by itself. */
import { answerOneClickUnsubscribe, methodNotAllowed, sendToUnsubscribePage } from '@/lib/mail/unsubscribe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string }> }

export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  const { token } = await ctx.params
  return answerOneClickUnsubscribe(req, token)
}

export async function GET(_req: Request, ctx: Ctx): Promise<Response> {
  const { token } = await ctx.params
  return sendToUnsubscribePage(token)
}

export async function OPTIONS(): Promise<Response> {
  return methodNotAllowed()
}
