/* Open signup → a waitlist entry.

   Founder decision "Signup": both doors are open. This one creates an ACCOUNT but no
   organisation — `status='waitlisted'`, no seat, nothing to read — and a
   `core.waitlist_entry` row for the desk or compliance to decide within fifteen business
   days (09 §6(d)). The other door is an invitation, which bypasses all of this because the
   invitation IS the decision.

   The free-mail refusal is enforced twice: here, so the form can explain it with the
   corpus rule beside it, and in `databaseHooks.user.create.before`, so it holds for every
   path into `auth.user` including a script. 08 §2.1: the reader tier is proved by control
   of a corporate domain, and a consumer mailbox cannot prove control of anything.

   SECURITY-R1, 24 Sep 2026 — FOUR THINGS THIS DOOR NO LONGER DOES.

   1. IT DOES NOT SAY WHETHER AN ADDRESS HAS AN ACCOUNT (SEC-054). An existing address made
      `signUpEmail` throw and the form print `action_failed`, while a new one printed
      "waitlisted" — sign-in and reset are written not to answer that question, and this
      answered it. Every address now gets `ok('waitlisted')`. For an existing one nothing is
      written and nothing is sent; the password is still hashed once, so the answer does not
      come back measurably sooner.
   2. IT DOES NOT REWRITE SOMEBODY ELSE'S APPLICATION (SEC-040/054). The entry was an upsert
      that overwrote `company` and `jurisdiction` on conflict, so anyone could rename a
      stranger's pending application by signing up with their address. It is `on conflict do
      nothing` now: an application is what its applicant filed.
   3. IT IS NOT UNMETERED (SEC-054). One network gets SIGN_UP_LIMIT attempts per
      SIGN_UP_WINDOW_MINUTES (`sign_up_limited`), counted in `ops.rate_limit_bucket` — the
      table the sign-in lockout uses — on the WALL clock (`now()` in SQL: a business-clock jump
      must neither lock nor refill a real network), keyed on the client's /24 (IPv4) or /48
      (IPv6) from lib/auth/client-ip.ts, never on the raw address.
   4. IT DOES NOT PUT A LINE BREAK IN A MAIL (SEC-039). The name and the organisation go into
      the `waitlist.received` mail and, once approved, into every mail and letter the venue
      sends in the company's name; they are held to domain/identity/names.ts.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D9, J31, J38) — "A COMPANY, OR JUST ME?"

   The form opens with one question, and the answer decides the admission basis:
     · A COMPANY on its own email domain → `domain_proof` (SEC-040, unchanged).
     · A COMPANY on a free-mail address → `representative_check`: it names its registration
       number here, and on /waitlist the registry and a short video check prove the applicant
       (lib/actions/auth/representative.ts). A free-mail domain is never the company's domain:
       `corporate_domain` stays NULL.
     · JUST ME → `personal_email`: any address; identity arrives at T1, before anything is
       bought or sold. The applicant declares business use, not consumer use (Q-C1).
   A company applicant ticks "I can act for this company" (D7: the first person acts); the
   entry records both declarations and 0049's trigger refuses an entry without its own.
   Free mail reaches `auth.user` only inside `withFreeMailAllowed` (lib/auth/free-mail-scope.ts),
   which this action enters for those two bases alone; HTTP sign-up stays closed (SEC-002).

   AND IT STILL SAYS NOTHING ABOUT ANYONE ELSE (J31). A registration number already on the
   venue is a refusal COMPLIANCE meets at approval (`registration_already_tenant`); a person
   already on the venue is a flag on their T1 check. This door never looks either up: every
   applicant gets the same `ok('waitlisted')`.

   26 Sep 2026 (SECURITY-R2 SEC2-012) — NOR DOES ITS COOKIE. The body was the same for a new and an
   existing address, but the HEADERS were not: `signUpEmail` signed a new account in (a session
   cookie on the response) and threw for an existing one (no cookie). Now `autoSignIn: false`
   (lib/auth/server.ts) and this action asks first, server-side, whether the address already has an
   account — the one read keyed on what the applicant typed, and only on their own address:
     · it has one: one password hash (what a new account costs), no application, no mail, and the
       same answer;
     · it is new: the account (sessionless now), the application and the receipt.
   Neither sets a cookie; the applicant signs in to see where the request stands.

   29 Sep 2026 (SEC-L2; founder decision, option A) — AND THE RECEIPT CARRIES THE CONFIRMATION LINK.
   Approval refuses an address nobody confirmed (SEC-040), and nothing used to let an applicant
   confirm one. On the NEW-ACCOUNT branch only, a one-time link is issued for the new account
   (lib/queries/auth/email-verify.ts: its hash is stored, never the token) and goes in the one
   `waitlist.received` mail. When an application for the address was already on file no receipt
   is sent, as before, and that applicant asks for the link on the Waitlist page. The
   known-address branch still writes and sends nothing, and the answer on screen is the same
   `ok('waitlisted')` either way. */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { emailDomain, isFreeMail, type AuthRefusalCode } from '@/components/auth/refusals'
import { countryCode, emailAddress, entityName, personName, registrationNumber } from '@/domain/identity/names'
import { Refused, guardedPublic } from '@/lib/actions/auth/guard'
import { clientIp, coarsenIp } from '@/lib/auth/client-ip'
import { withFreeMailAllowed } from '@/lib/auth/free-mail-scope'
import { appUrl, auth } from '@/lib/auth/server'
import { log } from '@/lib/log'
import { emailVerifyUrl, issueEmailVerification } from '@/lib/queries/auth/email-verify'
import { encodeWaitlistNote } from '@/lib/queries/auth/tenant'
import { asStaff, isMissingSchemaObject, isNotGranted, raw, rows } from '@/lib/queries/auth/sql'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { routes } from '@/lib/routes'

/* `sign_up_limited` joins AUTH_REFUSALS with the Wave 1 lane that owns components/auth/
   refusals.ts (SECURITY-R1 §5); until then its type is widened here, and its sentence is
   `auth.refusals.sign_up_limited`. */
const SIGN_UP_LIMITED = 'sign_up_limited' as string as AuthRefusalCode

/** The bucket, and its size. [EST] SECURITY-R1 SEC-054 asks for a per-network meter and names
 *  no number: ten sign-ups an hour from one /24 is above any honest office's rate and below a
 *  script's. Not a figure anyone reads — the refusal sentence carries no number. */
const SIGN_UP_BUCKET = 'auth.sign_up'
const SIGN_UP_LIMIT = 10
const SIGN_UP_WINDOW_MINUTES = 60

/** A field the form renders but the applicant left empty is ABSENT, not the empty string. */
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

/* One schema for both kinds; which fields are required depends on the answer to the first
   question, so the second half is a refinement whose issues land on the field they are about.
   A tick is `'on'` or absent — a browser posts nothing for an unticked box. */
const SignUpInput = z
  .object({
    kind: z.preprocess(blank, z.enum(['company', 'personal']).default('company')),
    name: personName,
    email: emailAddress,
    password: z.string().min(12, 'at least twelve characters').max(128),
    // A company: its legal name, its country of registration, and — on free mail — its number.
    organisation: z.preprocess(blank, entityName.optional()),
    country: z.preprocess(blank, countryCode.optional()),
    registrationNumber: z.preprocess(blank, registrationNumber.optional()),
    actsForCompany: z.preprocess(blank, z.literal('on').optional()),
    // A person: where they live, and that the account is for their work, not as a consumer.
    residence: z.preprocess(blank, countryCode.optional()),
    businessUse: z.preprocess(blank, z.literal('on').optional()),
    locale: z.enum(['en', 'tr']).default('en'),
    idempotencyKey: z.string().min(8),
  })
  .superRefine((v, ctx) => {
    const need = (path: string, message = 'required') => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.kind === 'company') {
      if (!v.organisation) need('organisation')
      if (!v.country) need('country')
      if (v.actsForCompany !== 'on') need('actsForCompany')
      // Without a domain of its own, the registry is the proof — so the number is asked here.
      if (isFreeMail(v.email) && !v.registrationNumber) need('registrationNumber')
    } else {
      if (!v.residence) need('residence')
      if (v.businessUse !== 'on') need('businessUse')
    }
  })

type AdmissionBasis = 'domain_proof' | 'representative_check' | 'personal_email'

/** The basis an application is admitted on (DECISIONS-SPEC D9). */
function admissionBasisOf(kind: 'company' | 'personal', email: string): AdmissionBasis {
  if (kind === 'personal') return 'personal_email'
  return isFreeMail(email) ? 'representative_check' : 'domain_proof'
}

/** One attempt from `network`. True while the network is under its limit. A missing table or
 *  grant is reported and allowed — the same rule as the sign-in lockout
 *  (lib/queries/auth/rate-limit.ts): refusing every sign-up during a migration would be the
 *  worse failure, and the log says what happened. */
async function takeSignUpToken(network: string): Promise<boolean> {
  const key = `${SIGN_UP_BUCKET}:${network}`
  try {
    const taken = await asStaff(null, (tx) =>
      rows<{ tokens: number }>(
        tx,
        raw`insert into ops.rate_limit_bucket (bucket_key, tokens, refilled_at)
            values (${key}, 1, now())
            on conflict (bucket_key) do update set
              tokens = case
                when ops.rate_limit_bucket.refilled_at <= now() - make_interval(mins => ${SIGN_UP_WINDOW_MINUTES})
                  or ops.rate_limit_bucket.refilled_at > now() then 1
                else ops.rate_limit_bucket.tokens + 1 end,
              refilled_at = case
                when ops.rate_limit_bucket.refilled_at <= now() - make_interval(mins => ${SIGN_UP_WINDOW_MINUTES})
                  or ops.rate_limit_bucket.refilled_at > now() then now()
                else ops.rate_limit_bucket.refilled_at end
            returning tokens`,
      ),
    )
    return (taken[0]?.tokens ?? 1) <= SIGN_UP_LIMIT
  } catch (e) {
    if (isMissingSchemaObject(e) || isNotGranted(e)) {
      log.warn('auth.sign_up.rate_limit_unavailable', { bucket: SIGN_UP_BUCKET })
      return true
    }
    throw e
  }
}

/** SEC2-012: does this address already have an account (a customer, an applicant or staff)? The
 *  address the applicant typed, asked of its own row only; the answer decides nothing they see. */
async function addressHasAccount(email: string): Promise<boolean> {
  const found = await asStaff(null, (tx) =>
    // 0110 (debt #60): the id door — staff read no address, and none comes back.
    rows<{ one: number }>(tx, raw`select 1 as one from auth."user" where id = auth.user_id_by_email(${email}) limit 1`),
  )
  return found.length > 0
}

/** Better Auth's "this address already has an account", by its code. With `autoSignIn: false`
 *  Better Auth answers a duplicate generically instead of throwing; this stays for a race the
 *  question above lost, and for a configuration that throws again. */
function isExistingAccount(e: unknown): boolean {
  const code = (e as { body?: { code?: unknown } } | null)?.body?.code
  return code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' || code === 'USER_ALREADY_EXISTS'
}

/** Hash the password once, as a new account would have, so an existing address does not
 *  answer measurably sooner. Best effort: a failure here changes nothing the caller sees. */
async function spendOneHash(password: string): Promise<void> {
  try {
    const ctx = await auth.$context
    await ctx.password.hash(password)
  } catch {
    // The answer is already decided; the timing is a courtesy.
  }
}

export async function signUpAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'auth.sign_up', schema: SignUpInput, form }, async ({ input, audit }) => {
    const network = coarsenIp(clientIp(await headers())) ?? 'unknown'
    if (!(await takeSignUpToken(network))) throw new Refused(SIGN_UP_LIMITED)

    const basis = admissionBasisOf(input.kind, input.email)
    const personal = input.kind === 'personal'
    // A free-mail domain is never a company's domain (D9): only the domain basis records one.
    const domain = basis === 'domain_proof' ? emailDomain(input.email) : null
    const jurisdiction = (personal ? input.residence : input.country) as string
    // The organisation the mail names: the company, or the person their own account is for.
    const organisation = personal ? input.name : (input.organisation as string)

    // SEC2-012: asked first, so an existing address never reaches Better Auth at all.
    let existingAccount = await addressHasAccount(input.email)
    /** The new account's id, for its confirmation link (SEC-L2). */
    let newUserId: string | null = null
    if (existingAccount) {
      await spendOneHash(input.password)
    } else {
      try {
        const create = () =>
          auth.api.signUpEmail({
            body: { name: input.name, email: input.email, password: input.password, locale: input.locale },
          })
        const made = basis === 'domain_proof' ? await create() : await withFreeMailAllowed(basis, create)
        newUserId = (made as { user?: { id?: unknown } } | null)?.user?.id?.toString() ?? null
      } catch (e) {
        if (!isExistingAccount(e)) throw e
        existingAccount = true
        await spendOneHash(input.password)
      }
    }

    if (existingAccount) {
      // The same answer as a new address; nothing written, nothing sent. The row is on the
      // platform chain (a signed-out action has no organisation), where no applicant reads it.
      await audit('auth.sign_up', undefined, { outcome: 'waitlisted', domain: emailDomain(input.email), existingAccount: true, kind: input.kind, basis })
      return ok('waitlisted')
    }

    const inserted = await asStaff(null, (tx) =>
      rows<{ id: string }>(
        tx,
        // `jurisdiction` is the column migration 0015 added for exactly this declaration
        // ("waitlist approval needs the declared jurisdiction"); the note keeps carrying it
        // in text so a row filed before 0015 still reads. For a person it is the country they
        // live in, which becomes their account's residency at approval. The two declarations
        // are stamped on the business clock; 0049 refuses an entry without its own. An
        // application already filed for this address stays as its applicant filed it.
        raw`insert into core.waitlist_entry
              (email, company, corporate_domain, jurisdiction, note, account_kind, admission_basis,
               registration_number, acts_for_company_declared_at, business_use_declared_at)
            values (${input.email}, ${personal ? null : organisation}, ${domain},
                    ${jurisdiction}, ${encodeWaitlistNote(jurisdiction)}, ${input.kind}::core.account_kind, ${basis},
                    ${personal ? null : (input.registrationNumber ?? null)},
                    case when ${personal}::boolean then null else ops.now() end,
                    case when ${personal}::boolean then ops.now() else null end)
            on conflict (email) do nothing
            returning id`,
      ),
    )
    const entryId = inserted[0]?.id ?? null

    // SEC-L2: the new account's one-time confirmation link, in the receipt. No receipt (an
    // application for the address was already on file) is no mail at all, as before: that
    // applicant confirms from the Waitlist page ("Send the link again").
    const token = entryId && newUserId ? await issueEmailVerification(newUserId) : null
    if (entryId) {
      await enqueueOutbox({
        to: input.email,
        template: 'waitlist.received', // adapters/mock/templates.ts catalogue id
        locale: input.locale,
        // A new account always has its link; the fallback is Better Auth answering without an id,
        // which the receipt must survive — it then points at the Waitlist page and its resend.
        vars: {
          name: input.name,
          company: organisation,
          verifyUrl: token ? emailVerifyUrl(appUrl(), input.locale, token) : `${appUrl()}/${input.locale}${routes.auth.waitlist}`,
        },
        idempotencyKey: `waitlist_received:${input.idempotencyKey}`,
      })
    }
    if (newUserId && token) await audit('auth.email.verify_sent', `user:${newUserId}`, { via: 'sign_up' })

    await audit('auth.sign_up', entryId ? `waitlist_entry:${entryId}` : undefined, {
      outcome: 'waitlisted',
      domain: emailDomain(input.email),
      jurisdiction,
      kind: input.kind,
      basis,
      existingAccount: false,
      applicationFiled: entryId !== null,
    })

    return ok('waitlisted')
  })
}
