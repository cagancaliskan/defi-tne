/* The admin area says things in words (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.3 W1-L6).

   · A REFUSAL IS A SENTENCE. <AdminForm>'s banner reads `admin.shared.refused.<code>`; it used
     to print the action's raw `detail` — for `impersonation_refused` and `permission_denied`
     that is a permission slug (`permissionRefusal`, lib/auth/access.ts) — as its only words.
     Every code in ADMIN_REFUSALS has a sentence in both locales, at most fifteen words to a
     sentence and no digit, and `impersonation_refused` is among them (Wave 0 residual).
   · A JOB IS ITS NAME. /admin, /admin/jobs and /admin/clock print `admin.states.jobKind.<kind>`
     where they printed the kind in <code>; the kind stays in `title` and `data-code`. So
     every value of `JOB_KIND` (domain/enums.ts) has a name in both locales, and nothing else
     does — an enum value added by a migration fails here before it shows its code on a page.

   Read from `messages/**` directly — the source the merged bundle is built from. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ADMIN_REFUSALS } from '@/components/admin/refusals'
import { JOB_KIND } from '@/domain/enums'

const ROOT = join(__dirname, '..', '..', '..')
const LOCALES = ['en', 'tr'] as const
type Tree = { [k: string]: string | Tree }
const load = (locale: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, 'admin.json'), 'utf8')) as Tree

const words = (s: string) => s.split(/(?<=[.!?])\s+/).map((x) => x.split(/\s+/).filter((w) => /[\p{L}{]/u.test(w)).length)

describe('admin refusals — a sentence for every code, in both locales', () => {
  for (const locale of LOCALES) {
    const refused = (load(locale).shared as Tree).refused as Record<string, string>

    it(`${locale}: every code in ADMIN_REFUSALS has its sentence, impersonation_refused included`, () => {
      for (const code of Object.keys(ADMIN_REFUSALS)) expect(refused[code], code).toBeTruthy()
      expect(refused.impersonation_refused).toBeTruthy()
    })

    it(`${locale}: each sentence is at most fifteen words, carries no digit and no code`, () => {
      for (const [code, text] of Object.entries(refused)) {
        for (const n of words(text)) expect(n, `${code}: "${text}"`).toBeLessThanOrEqual(15)
        expect(text, code).not.toMatch(/\d/)
        expect(text, code).not.toMatch(/[a-z]+_[a-z_]+/)
      }
    })
  }
})

describe('admin job kinds — a name for every JOB_KIND, and nothing else', () => {
  for (const locale of LOCALES) {
    it(`${locale}: admin.states.jobKind names exactly the kinds in domain/enums.ts`, () => {
      const names = (load(locale).states as Tree).jobKind as Record<string, string>
      expect(Object.keys(names).sort()).toEqual([...JOB_KIND].sort())
      for (const [kind, name] of Object.entries(names)) {
        expect(name, kind).toBeTruthy()
        expect(name, kind).not.toMatch(/_/)
        expect(name, kind).not.toMatch(/\d/)
      }
    })
  }
})
