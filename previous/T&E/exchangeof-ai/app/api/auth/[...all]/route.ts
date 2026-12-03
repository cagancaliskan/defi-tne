/* Better Auth's own endpoints. Everything under /api/auth is the library's; the
   application's own mutations are Server Actions, not routes (lib/auth/client.ts says
   why). The proxy matcher excludes `api`, so no locale prefix reaches here. */
import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth/server'

export const runtime = 'nodejs'

export const { GET, POST } = toNextJsHandler(auth.handler)
