/* Where a free-mail address may become an account (lib/auth/free-mail-scope.ts; DECISIONS-SPEC D9;
   risk 15). The account hook (lib/auth/server.ts `databaseHooks.user.create.before`) refuses a
   consumer mailbox unless the request runs inside `withFreeMailAllowed`, which only the sign-up of
   a person or a registry-path company and a domainless company's invitation enter. The scope is
   one request's async chain: it does not leak to a concurrent request, nor outlive its call. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { freeMailAllowed, freeMailReason, withFreeMailAllowed } from '@/lib/auth/free-mail-scope'

const tick = () => new Promise((r) => setTimeout(r, 5))

describe('the scope', () => {
  it('is closed outside, open inside, and closed again after', async () => {
    expect(freeMailAllowed()).toBe(false)
    const inside = await withFreeMailAllowed('personal_email', async () => {
      await tick()
      return { allowed: freeMailAllowed(), reason: freeMailReason() }
    })
    expect(inside).toEqual({ allowed: true, reason: 'personal_email' })
    expect(freeMailAllowed()).toBe(false)
    expect(freeMailReason()).toBeNull()
  })

  it('does not leak into a concurrent request', async () => {
    const seen: boolean[] = []
    const other = (async () => {
      await tick()
      seen.push(freeMailAllowed())
      await tick()
      seen.push(freeMailAllowed())
    })()
    await withFreeMailAllowed('representative_check', async () => {
      await tick()
      await tick()
    })
    await other
    expect(seen).toEqual([false, false])
  })

  it('a throw inside does not leave it open', async () => {
    await expect(withFreeMailAllowed('invitation_domainless', async () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')
    expect(freeMailAllowed()).toBe(false)
  })
})

describe('the hook consults it — and refuses free mail otherwise', () => {
  it('lib/auth/server.ts throws free_mail_domain unless freeMailAllowed()', () => {
    const src = readFileSync(join(process.cwd(), 'lib/auth/server.ts'), 'utf8')
    const hook = src.slice(src.indexOf('user: {\n      create: {'))
    expect(hook).toMatch(/if \(isFreeMail\(email\)\) \{[\s\S]*if \(!freeMailAllowed\(\)\) \{[\s\S]*throw new Error\('free_mail_domain'\)/)
  })
})
