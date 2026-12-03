/* A SEAT'S PERMISSION IS ASKED THROUGH `permits` (W2 C0; ADR-0003 #9, BUILD-SPEC §3.0, §3.9).

   From Wave 2 a customer owner may hold the `sign` and `buy` grants, and a grant is membership
   data read with the seat — not a role. `hasPermission(role, p)` answers for the ROLE alone, so
   asked over a seat (`hasPermission(session.role, …)`, `tenant.role`, `actor.role`, `ctx.role`)
   it tells an owner holding `buy` that it may not accept a price, and one page offers what
   another refuses. The seat's question is `can()` / `permits()`; `hasPermission` stays for a
   bare role (the landing, `mayOpenRole`, the staff read registry's golden).

   A scan of app/, lib/ and components/ — comments stripped, so this header and the reasons
   written beside the old calls do not count — with a negative control, so it cannot pass by
   never matching. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

const SEAT_ROLE_ASKED = /\bhasPermission\(\s*(?:session|tenant|actor|ctx)\??\.role\b/

describe('a seat is asked through permits(), never hasPermission(x.role, …)', () => {
  it('no file in app, lib or components asks hasPermission over a seat\'s role', () => {
    const files = repoFiles(['app', 'lib', 'components'])
    expect(files.length).toBeGreaterThan(300)
    const hits = files.filter((f) => SEAT_ROLE_ASKED.test(code(f)))
    expect(hits, 'use can(session, p) or permits(seat, p): they count an owner\'s grants').toEqual([])
  })

  it('the scan has teeth (negative control)', () => {
    for (const bad of ['hasPermission(session.role, p)', 'hasPermission(tenant.role, "quote.accept")', 'hasPermission( actor.role , p)', 'hasPermission(ctx?.role, p)']) {
      expect(SEAT_ROLE_ASKED.test(bad), bad).toBe(true)
    }
    for (const ok of ['hasPermission(role, p)', 'permits(session, p)', 'hasPermission(r, p)']) expect(SEAT_ROLE_ASKED.test(ok), ok).toBe(false)
  })
})
