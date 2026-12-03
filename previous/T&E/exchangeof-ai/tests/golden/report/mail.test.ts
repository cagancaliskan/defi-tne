/* The mail catalogue rendered through both locales with fixed sample values, byte-diffed,
   and every rendering passed through the copy gate (critic B19). Run twice like the report
   golden (the second time under LC_ALL=tr_TR.UTF-8).

   Reconciliation (review P5-J#4). `adapters/mock/templates.ts` holds 32 ids. "33" in P4a's
   wave-1 report and P5-J's wave-2 report was a miscount, not a missing template: the
   critic B19 minimum (the P5-J brief's list) is 29 templates and all 29 are present; the
   catalogue adds three the rules also require — `consent.schedule_attached` (the brief's
   "+ slice schedule attachment reference", 20 §9), `execution.failed` (20 §3 exit
   `failed_execution`, sent by lib/actions/transfers/core/exits.ts) and `recon.blocked_month`
   (Invariant 22). 29 + 3 = 32. The count and the B19 mapping are pinned below so the next
   drift fails here instead of in a report's prose.

   24 Sep 2026 (SECURITY-R1 SEC-034): the fifteen `security.*` notices join the catalogue, so
   the pin is 47; the 29 + 3 above are unchanged.

   25 Sep 2026 (SECURITY-R1 SEC-032): `audit.anchor`, the hourly chain heads mailed outside the
   database, makes it 48.

   25 Sep 2026 (W2 C0, DECISIONS-SPEC J27): Wave 2's ten — the two authority notices (F1), the
   two terms-check answers (D8), the five buyer-confirmation mails and its security notice (D4)
   — make it 58. The goldens are regenerated once, here, for all of them.

   29 Sep 2026 (SEC-L2; founder decision, option A): `auth.verify_email`, the email confirmation
   link sent on its own ("Send the link again"), makes it 59; `waitlist.received` carries the same
   link (`verifyUrl`).

   10 Oct 2026 (Round 3 · Stage 6, plan Parts 4d and 5a): four mails join — `lead.received` (the
   receipt of a /contact message, no link), `lead.invite` (the desk invites a sender to request
   access) and the two wanted-instrument notices `want.offered` / `want.asked` — so the pin is 63.
   The goldens are regenerated once, here, for all four.

   12 Oct 2026 (Round 4 · Part 2, W0 · C0b): six mails join — the weekly prices email's two
   (`prices.confirm`, `prices.weekly`), the three of two-step recovery from a lost phone
   (`two_step.recovery_{started,done,cancelled}`) and `consent.recorded_by_carve_out` — so the pin is
   69. The four `transfer.*` mails that read "your company" gain an `{audience, select, personal …
   other …}` branch (#49); the goldens render the `other` branch, and a test below renders the
   `personal` one and fails on a company word. The three `alert.strand_*` mails are rewritten in
   plain words (debt #74). The goldens are regenerated once, here, for all of it.

   12 Oct 2026 (Round 4 · Part 3 · Stage A, lane L3b): `payment.action_required` — the payer's buying seats
   are told that the bank wants the collection confirmed (3-D Secure), with the door to the processor's page
   (`/go/payment-action?id=<slice>`, nothing to seal) — so the pin is 70. The goldens are regenerated once,
   here, for it.

   12 Oct 2026 (Round 4 · Part 3 · Stage A, the SEAMS lane, item 3): `identity.liveness_link` — "Send the link to my
   phone" on the verify sheet's video step mails the video check's door (`/go/liveness?id=<check>`, nothing to seal)
   to the person's own address — so the pin is 71. The goldens are regenerated once, here, for it. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { MAIL_TEMPLATES } from '@/adapters/mock/templates'
import { checkCopy } from '@/domain/copygate'
import { renderMail } from '@/lib/report/mail'
import { sampleOf } from './mail-fixture'

const EXPECTED = join(process.cwd(), 'tests', 'golden', 'report', 'expected')

/** Critic B19 / the P5-J brief's template list, item by item → the catalogue id. */
const B19_MINIMUM: ReadonlyArray<readonly [string, string]> = [
  ['waitlist received', 'waitlist.received'],
  ['waitlist approved', 'waitlist.approved'],
  ['waitlist declined', 'waitlist.declined'],
  ['invitation', 'invitation.sent'],
  ['password reset', 'password.reset'],
  ['alert: strand_risk_opened', 'alert.strand_risk_opened'],
  ['alert: strand_risk_critical', 'alert.strand_risk_critical'],
  ['alert: strand_lock_imminent', 'alert.strand_lock_imminent'],
  ['alert: commitment_expiring', 'alert.commitment_expiring'],
  ['alert: run_rate_break', 'alert.run_rate_break'],
  ['alert: price_change_detected', 'alert.price_change_detected'],
  ['alert: ingest_stale', 'alert.ingest_stale'],
  ['alert: substitution_signal', 'alert.substitution_signal'],
  ['weekly digest', 'digest.weekly'],
  ['consent request letter', 'consent.request'],
  ['consent received', 'consent.received'],
  ['consent refused', 'consent.refused'],
  ['quote revealed', 'quote.revealed'],
  ['funds collected', 'funds.collected'],
  ['payout sent', 'payout.sent'],
  ['refund', 'payout.refunded'],
  ['fee invoice', 'fee.invoice_issued'],
  ['four-eyes request', 'four_eyes.requested'],
  ['four-eyes approval', 'four_eyes.approved'],
  ['halt notice to affected members', 'halt.notice'],
  ['report link issued', 'report.link_issued'],
  ['report link revoked', 'report.link_revoked'],
  ['credential rotation reminder (180d)', 'credential.rotation_due'],
  ['KYB decision', 'kyb.decision'],
]
/** In the catalogue beyond the B19 minimum, each required by a rule named above. */
const BEYOND_B19 = ['consent.schedule_attached', 'execution.failed', 'recon.blocked_month']

/** SECURITY-R1 SEC-034: the security notices lib/notify/security.ts sends, one per event. */
const SECURITY_NOTICES = [
  'security.new_sign_in', 'security.password_changed', 'security.sessions_ended', 'security.two_step_changed',
  'security.password_attempts', 'security.account_suspended', 'security.member_invited', 'security.member_joined',
  'security.member_removed', 'security.member_role_changed', 'security.owner_changed', 'security.payout_change_requested',
  'security.payout_change_applied', 'security.org_identity_changed', 'security.impersonation_started',
]

/** SECURITY-R1 SEC-032: the interim external anchor of the audit chain (lib/jobs/audit.ts). */
const AUDIT_ANCHOR = ['audit.anchor']

/** SEC-L2: the applicant's email confirmation link on its own. */
const SEC_L2 = ['auth.verify_email']

/** Round 3 · Stage 6: the contact-form receipt, the desk's invitation, the two wanted-instrument notices. */
const ROUND_3 = ['lead.received', 'lead.invite', 'want.offered', 'want.asked']

/** Wave 2 (C0): owner grants, the terms check, the buyer's confirmation. */
const WAVE_2 = [
  'authority.granted', 'authority.revoked', 'terms_check.confirmed', 'terms_check.returned',
  'transfer.matched', 'transfer.confirm_requested', 'transfer.confirm_due', 'transfer.confirm_lapsed',
  'transfer.ended_before_consent', 'security.buyer_confirmation_changed',
]

/** Round 4 · Part 2: the prices email, two-step recovery from a lost phone, consent by standing carve-out. */
const PART_2 = [
  'prices.confirm', 'prices.weekly', 'two_step.recovery_started', 'two_step.recovery_done', 'two_step.recovery_cancelled',
  'consent.recorded_by_carve_out',
]

/** Round 4 · Part 3: a collection the payer's bank wants confirmed (lane L3b); the video check's door mailed (SEAMS). */
const PART_3 = ['payment.action_required', 'identity.liveness_link']

test('mail catalogue reconciles: 29 critic-B19 templates + 3 rule-required + 15 security notices + the audit anchor + 10 Wave 2 + the SEC-L2 link + 4 Round 3 + 6 Part 2 + 2 Part 3 = 71 ids, unique', () => {
  const ids = MAIL_TEMPLATES.map((t) => t.id)
  assert.equal(B19_MINIMUM.length, 29)
  assert.equal(SECURITY_NOTICES.length, 15)
  assert.equal(new Set(ids).size, ids.length, 'duplicate template id')
  for (const [item, id] of B19_MINIMUM) assert.ok(ids.includes(id), `critic B19 "${item}" has no catalogue id ${id}`)
  assert.equal(WAVE_2.length, 10)
  assert.deepEqual([...ids].sort(), [...B19_MINIMUM.map(([, id]) => id), ...BEYOND_B19, ...SECURITY_NOTICES, ...AUDIT_ANCHOR, ...WAVE_2, ...SEC_L2, ...ROUND_3, ...PART_2, ...PART_3].sort())
  assert.equal(ROUND_3.length, 4)
  assert.equal(PART_2.length, 6)
  assert.equal(PART_3.length, 2)
  assert.equal(ids.length, 71)
})

/* #49: a personal account never reads "your company" / "şirketiniz". The four transfer mails that
   branch on `audience` are rendered with `personal` (and with nothing at all, which reads `other`),
   and the personal text names no company. */
const AUDIENCE_MAILS = ['transfer.matched', 'transfer.confirm_requested', 'transfer.confirm_due', 'transfer.confirm_lapsed']
const COMPANY_WORD = { en: /compan|organisation|nobody/i, tr: /şirket|kuruluş|kimse/i }

for (const locale of ['en', 'tr'] as const) {
  test(`the transfer mails speak to a personal account as "you" (${locale})`, () => {
    for (const id of AUDIENCE_MAILS) {
      const tpl = MAIL_TEMPLATES.find((t) => t.id === id)!
      assert.ok(tpl.vars.includes('audience'), `${id} declares audience`)
      const vars = (audience: string) => Object.fromEntries(tpl.vars.map((v) => [v, v === 'audience' ? audience : sampleOf(id, locale, v)]))
      const personal = renderMail(locale, id, vars('personal'))
      assert.doesNotMatch(`${personal.subject}\n${personal.body}`, COMPANY_WORD[locale], `${id} (${locale}) names a company to a personal account`)
      assert.doesNotMatch(personal.body, /[{}]/, `${id} (${locale}) leaves a brace in the personal body`)
      const company = renderMail(locale, id, vars('company'))
      assert.notEqual(personal.body, company.body, `${id} (${locale}) has no personal branch`)
      // No audience at all reads as `other`: a sender that has not been taught the variable yet still sends.
      const bare = renderMail(locale, id, Object.fromEntries(tpl.vars.filter((v) => v !== 'audience').map((v) => [v, sampleOf(id, locale, v)])))
      assert.equal(bare.body, company.body, `${id} (${locale}): a missing audience reads the other branch`)
      assert.equal(checkCopy(`${personal.subject}\n${personal.body}`).length, 0, `${id} (${locale}) personal branch fails the copy gate`)
    }
  })
}

for (const locale of ['en', 'tr'] as const) {
  test(`mail catalogue renders (${locale})`, () => {
    const out: string[] = []
    for (const tpl of MAIL_TEMPLATES) {
      const r = renderMail(locale, tpl.id, Object.fromEntries(tpl.vars.map((v) => [v, sampleOf(tpl.id, locale, v)])))
      assert.deepEqual(checkCopy(`${r.subject}\n${r.body}`).map((v) => v.rule), [], `${tpl.id} (${locale}) fails the copy gate`)
      out.push(`=== ${tpl.id}\nSubject: ${r.subject}\n\n${r.body}\n`)
    }
    const p = join(EXPECTED, `mail.${locale}.txt`)
    const text = out.join('\n')
    // Every catalogue id renders exactly once in the golden, both locales, subject and body non-empty.
    assert.deepEqual([...text.matchAll(/^=== (\S+)$/gm)].map((m) => m[1]), MAIL_TEMPLATES.map((t) => t.id))
    for (const tpl of MAIL_TEMPLATES) {
      const r = renderMail(locale, tpl.id, Object.fromEntries(tpl.vars.map((v) => [v, sampleOf(tpl.id, locale, v)])))
      assert.ok(r.subject.trim() && r.body.trim(), `${tpl.id} (${locale}) renders empty`)
    }
    if (process.env.UPDATE_GOLDEN === '1' || !existsSync(p)) {
      mkdirSync(EXPECTED, { recursive: true })
      writeFileSync(p, text)
      return
    }
    assert.equal(text, readFileSync(p, 'utf8'))
  })
}
