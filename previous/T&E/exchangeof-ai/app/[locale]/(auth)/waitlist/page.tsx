/* The waitlist status page.

   Two things an applicant can be waiting on and can be told about: the decision itself
   (09 §6(d)) and control of the corporate domain (08 §2.1 T0). Each says where it stands and
   what, if anything, is in the applicant's hands.

   24 Sep 2026 (Wave 0) — AND ONE THING THEY MUST NEVER BE TOLD. This page used to carry
   two more tiles about the entity sanctions screen: its result ("A possible match is with
   compliance. The application stops here until it is resolved."), the instant it ran, and
   the codes of every list screened. Telling an applicant that they matched a sanctions list
   is tipping off. The screen still runs and is still recorded, and compliance reads it at
   /compliance/waitlist; here the decision tile says "Under review" until a person decides,
   whatever the screen found. The read that fed the tiles (`entityScreenFor`) is deleted,
   not just unrendered, and tests/perimeter/tipping-off.test.ts keeps it from coming back.

   TWO THINGS ON THIS PAGE WERE SAYING SOMETHING THAT WAS NOT TRUE.

   The domain card told the applicant to "publish the record below, then verify" and shipped
   no verify control — `verifyDomainAction` asserts `compliance.waitlist.approve` and is
   rendered desk-side, so there was never a button for the applicant to find. The copy now
   says who checks it, which is what was always the case.

   And an approved applicant was handed one link, labelled "Sign in", to somebody who was
   already signed in — the page shows their own session email two lines below it. It went to
   /onboarding/profile, step 1 of a five-step entity questionnaire nobody had mentioned. It
   is now what it always was: the handoff into onboarding, named, with the five steps said
   out loud before the click.

   20 Sep 2026 — THE PAGE IS ABOUT ELAPSED TIME AND NEVER SAID HOW MUCH HAD ELAPSED.

   It carried three competing headings, a `requested` stamp, a `decided` stamp and two
   chips, and the one number the applicant actually wants — how long they have been waiting,
   against the SLA — was not on it. It is the first card now, derived from `requestedAt`
   through `clock()`, never the ambient clock (Invariant 9).

   Two more fields were fetched on every load and rendered to nobody: `company` and
   `declaredJurisdiction` — the applicant typed a company and a country at signup and could
   not see what had been recorded against them. Both are on the page now, in a record block
   of their own.

   AND THERE IS NO TABLE, DELIBERATELY. A status list of decision / domain was the obvious
   shape, and it would have said twice what the tiles above it already say — two answers to
   one question is the fault this whole pass is about. So the wait and the decision are
   tiles, the domain keeps the one section it needs (a host and a value are strings to copy,
   not a row to scan), and the three competing headings are one.

   NO CHART EITHER. One applicant, one row: a one-point series is not a chart.

   24 Sep 2026 (Wave 1 quiet pass) — NO TILES EITHER. The wait and the decision are the first
   two rows of the application's facts, not two boxes above them: a number box that restates
   a date in its note is two answers again. The applicant's own address, domain and the DNS
   record are plain text (a monospace string is not easier to copy), the country is its name
   with the ISO code in `title`, and the "Reason" label is sentence case.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D9, J31, J32, J38) — THREE WAYS IN, ONE PAGE.
     · A company on its own domain sees the record to publish, as before — and, in a closed fold,
       "Can't add this record? Check your identity instead." (J38): a DNS record is exactly the
       "detailed step" a small company cannot always take, and the registry path is its honest
       equivalent.
     · A company on the registry path sees "Check your identity": one sentence of what is
       checked, the consent tick directly before "Start the check" (J32), and afterwards "Done.
       We finish the rest during the review." — never the registry's or the video check's answer.
     · A person sees "Under review. We write to you when it is decided." and nothing to do.
   The facts follow the kind: a person's name and the country they live in, never "company".

   26 Sep 2026 (W4-L3; w4-settings-front.md §6.5) — THE FRAME, AND TWO DOORS MOVED.
     · Signed out, the page no longer says "Sign in to continue" with a button: it sends the
       reader to sign in, with `?next=` back here (the card had nothing else to offer).
     · Approved, the one next step goes to Home, where the setup rows are — not to
       /onboarding/profile, which retires into Settings (W4).
   The card is the 400 px sign-in card with no door (the reader is signed in); "Signed in as …"
   and "Sign out" are its note under the facts.

   29 Sep 2026 (SEC-L2; founder decision, option A) — THE LEDE SAID NOTHING WAS NEEDED, AND
   SOMETHING WAS. Approval refuses an unconfirmed address (SEC-040), and this page told every
   applicant "Nothing further is needed". The applicant's own `email_verified` is read now: while
   it is false the lede gives way to one sentence — confirm the address from the link we sent —
   and the facts carry an "Email address" row, "Not confirmed yet", with "Send the link again"
   (`resendVerificationAction`, its answer in place). Confirmed, the row says so and the lede is
   back. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { AuthCard } from '@/components/auth/auth-card'
import { countryName, countryOptions } from '@/components/auth/countries'
import { authFigure } from '@/components/auth/facts'
import { EmptyState } from '@/components/app/empty-state'
import { KeyValueList } from '@/components/app/key-value-list'
import { Figure } from '@/components/figure/figure'
import { StateChip } from '@/components/figure/state-chip'
import { ResendVerificationForm, SignOutButton } from '@/components/auth/simple-forms'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { domainChallenge } from '@/components/auth/domain-proof'
import { getSession } from '@/lib/auth/session'
import { emailDomain } from '@/components/auth/refusals'
import { DAY_MS, clock } from '@/lib/clock'
import { dateOnly } from '@/lib/fmt/fmt-v0'
import { waitlistEntryFor } from '@/lib/queries/auth/tenant'
import { emailVerifiedOf } from '@/lib/queries/auth/email-verify'
import { waitlistAdmissionFor } from '@/lib/queries/auth/admission'
import { routes, withQuery } from '@/lib/routes'
import { Fold } from '@/components/app/fold'
import { VideoCheckForm, type VideoCheckIdentity, type VideoCheckLabels } from '@/components/auth/video-check-form'
import { startRepresentativeCheckAction } from '@/lib/actions/auth/representative'

export default async function WaitlistPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')
  const session = await getSession()

  if (!session) {
    return redirect({ href: withQuery(routes.auth.login, { next: `/${locale}${routes.auth.waitlist}` }), locale: locale as Locale })
  }

  const entry = await waitlistEntryFor(session.email)
  const admission = entry ? await waitlistAdmissionFor(session.email) : null
  const personal = admission?.accountKind === 'personal'
  const basis = admission?.basis ?? 'domain_proof'
  const domain = entry?.corporateDomain ?? emailDomain(entry?.email ?? session.email)
  const now = clock().iso()
  /* BOUND TO THIS APPLICATION (SECURITY-R1 SEC-040). The value is an HMAC over the entry, the
     domain and the fourteen-day window counted from the day it was filed — the exact binding
     `verifyDomainAction` recomputes (lib/actions/auth/waitlist.ts), so what the applicant
     publishes is what the desk's check looks for. The unbound form proved nothing to that check.
     No entry, no challenge: there is no application for it to prove anything about. */
  const challenge = entry ? domainChallenge({ entryId: entry.id, domain, requestedAt: entry.requestedAt, now }) : null

  const decided = entry?.approvedAt ? 'approved' : entry?.rejectedAt ? 'declined' : 'pending'
  /* SEC-L2: the applicant's own confirmation. Unknown (a read that found no row) reads as
     confirmed, so the page never asks for a link the account cannot receive. */
  const emailConfirmed = entry ? (await emailVerifiedOf(session.userId)) !== false : true
  const askToConfirm = entry !== null && !emailConfirmed && decided === 'pending'
  /* The registry path's one control (J32, J38): the consent tick, then "Start the check". */
  const videoLabels: VideoCheckLabels = {
    consent: t('waitlist.livenessConsent'),
    consentFirst: t('refusals.liveness_consent_missing'),
    start: t('waitlist.identityStart'),
    starting: t('shared.submitting'),
    done: { representative_started: t('waitlist.identityDone'), default: t('waitlist.identityDone') },
    registration: t('waitlist.registrationLabel'),
    registrationHint: t('signup.registrationHint'),
    required: t('shared.required'),
    fallback: t('shared.genericError'),
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
  }
  /* A PERSON, NOT A TYPED NAME (SECURITY-R2 SEC2-001, hand-off H-5): the vendor matches an ID
     document to the officer the registry names, so the form asks who the applicant is. Without
     these three fields the action starts nothing. */
  const o = await getTranslations('onboarding')
  const identityFields: VideoCheckIdentity = {
    dob: t('waitlist.dobLabel'),
    dobInvalid: o('profile.personal.dobInvalid'),
    idKind: t('waitlist.idKindLabel'),
    idCountry: t('waitlist.idCountryLabel'),
    choose: o('profile.personal.choose'),
    kinds: (['national_id', 'passport', 'residence_permit'] as const).map((k) => ({ value: k, label: t(`waitlist.idKinds.${k}`) })),
    countries: countryOptions(locale as Locale),
  }
  const identityForm = (
    <VideoCheckForm
      action={startRepresentativeCheckAction}
      locale={locale as Locale}
      labels={videoLabels}
      askRegistration={!admission?.registrationNumber}
      identity={identityFields}
    />
  )
  const methodHref = `/${locale}${routes.method}`
  const figureLabels = { n: c.raw('figure.n') as string, pairs: c.raw('figure.pairs') as string, method: c('figure.method'), provenance: c('figure.provenance') }

  /* DERIVED, FROM THE VENUE'S CLOCK. `now` is `clock().iso()` — the business instant the
     whole system shares, so `pnpm clock advance` moves this card with everything else.
     `Date.parse` on two stored ISO strings is arithmetic on values, not a reading of the
     ambient clock; `new Date()` and `Date.now()` stay banned (Invariant 9). Clamped at
     zero: a row requested in the future is a seeding accident, not a negative wait. */
  const waitingDays = entry
    ? Math.max(0, Math.floor((Date.parse(now) - Date.parse(entry.requestedAt)) / DAY_MS))
    : 0

  return (
    <AuthCard
      locale={locale as Locale}
      here={routes.auth.waitlist}
      title={t('waitlist.title')}
      lede={askToConfirm ? undefined : t('waitlist.lede')}
      footerNote={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="[overflow-wrap:anywhere]">
            {t('shared.signedInAs')} {session.email}
          </span>
          <SignOutButton locale={locale as Locale} label={t('shared.signOut')} pendingLabel={t('shared.submitting')} />
        </div>
      }
    >
      {!entry ? (
        <EmptyState sentence={t('waitlist.empty')} action={{ label: t('signup.submit'), href: routes.auth.signup }} />
      ) : (
        <>
          {askToConfirm ? <p className="mt-0 mb-4 text-foreground">{t('waitlist.confirmEmailFirst')}</p> : null}
          {/* WHAT WAS RECORDED AGAINST THIS APPLICATION, AND WHERE IT STANDS. The wait comes
              first because it is the question an applicant arrives with; "Under review" while no
              one has decided — the same words whatever any check behind the application has
              found, because that is the truth an applicant is owed and the only one (Wave 0,
              tipping off). `company` and `declaredJurisdiction` are what the applicant declared
              at signup. `createdOrgId` stays off the page — it is an internal identifier an
              applicant can do nothing with. */}
          <KeyValueList
            dense
            className="mb-4"
            items={[
              {
                label: t('waitlist.kpiWaiting'),
                value: (
                  <Figure
                    o={{
                      value: String(waitingDays),
                      unit: 'days',
                      decimals: 0,
                      observedAt: now,
                      quality: 'derived',
                      sourceKind: 'derived',
                      /* `compliance-waitlist-v0` on /method: "Waitlist figures count
                         entries by state at the stamped instant" — which is this figure. */
                      method: '#compliance-waitlist-v0',
                    }}
                    where="waitlist:waiting"
                    labels={figureLabels}
                    methodHref={methodHref}
                  />
                ),
              },
              {
                label: t('waitlist.kpiDecision'),
                value: (
                  <StateChip
                    code={decided}
                    gloss={
                      decided === 'approved'
                        ? t('waitlist.approvedBody')
                        : decided === 'declined'
                          ? t('waitlist.declinedBody')
                          : personal
                            ? t('waitlist.personalBody')
                            : t('waitlist.pendingBody')
                    }
                    tone={decided === 'approved' ? 'done' : decided === 'declined' ? 'refused' : 'progress'}
                  />
                ),
              },
              personal ? { label: t('waitlist.nameLabel'), value: session.name } : { label: t('waitlist.companyLabel'), value: entry.company ?? '—' },
              /* A domain only where one is the proof (D9): a registry or personal application has
                 none, and a free-mail domain is never shown as a company's. */
              ...(basis === 'domain_proof' ? [{ label: t('waitlist.domainLabel'), value: entry.corporateDomain ?? domain }] : []),
              ...(basis === 'representative_check' && admission?.registrationNumber ? [{ label: t('waitlist.registrationLabel'), value: admission.registrationNumber }] : []),
              /* SEC-L2: the applicant's own address, confirmed or not — and while it is not, the one
                 control that sends the link again. */
              {
                label: t('waitlist.emailLabel'),
                attrs: { 'data-email-confirmed': emailConfirmed ? 'yes' : 'no' },
                value: emailConfirmed ? (
                  t('waitlist.emailConfirmed')
                ) : (
                  <>
                    <span className="mb-2 block">{t('waitlist.emailUnconfirmed')}</span>
                    {decided === 'pending' ? (
                      <ResendVerificationForm
                        locale={locale as Locale}
                        labels={{
                          submit: t('waitlist.resend'),
                          submitting: t('shared.submitting'),
                          sent: t('waitlist.emailSent'),
                          alreadyConfirmed: t('waitlist.emailAlreadyConfirmed'),
                          fallback: t('shared.genericError'),
                          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
                        }}
                      />
                    ) : null}
                  </>
                ),
              },
              {
                label: personal ? t('waitlist.residenceLabel') : t('waitlist.jurisdictionLabel'),
                value: entry.declaredJurisdiction ? <span title={entry.declaredJurisdiction}>{countryName(entry.declaredJurisdiction, locale as Locale)}</span> : '—',
              },
            ]}
          />

          <p className="mt-0 mb-6 text-muted-foreground">{t('waitlist.sla', { days: authFigure('kyb.decision_sla_bd') })}</p>

          {entry.rejectedReason ? (
            <p className="mt-0 mb-6">
              <span className="mr-2 text-footnote text-muted-foreground">{t('waitlist.reasonLabel')}</span>
              {entry.rejectedReason}
            </p>
          ) : null}

          {decided === 'pending' && basis === 'representative_check' ? (
            <section data-identity-check="">
              <h2 className="mb-2">{t('waitlist.identityHeading')}</h2>
              <p className="text-muted-foreground">{t('waitlist.identityBody')}</p>
              {admission?.identityStartedAt ? <p className="m-0 text-foreground">{t('waitlist.identityDone')}</p> : identityForm}
            </section>
          ) : null}

          {basis === 'domain_proof' ? (
          <section>
            <h2 className="mb-2">{t('waitlist.domainHeading')}</h2>
            <p className="text-muted-foreground">{t('waitlist.domainBody')}</p>
            {challenge ? (
              <>
                <KeyValueList
                  dense
                  items={[
                    { label: t('waitlist.domainHost'), value: <span className="[overflow-wrap:anywhere]">{challenge.host}</span> },
                    { label: t('waitlist.domainValue'), value: <span className="[overflow-wrap:anywhere]">{challenge.value}</span> },
                  ]}
                />
                {/* The value lasts its window; after it the page shows the next one. */}
                <p className="mt-2 mb-0 text-footnote text-muted-foreground">{t('waitlist.domainExpires', { date: dateOnly(challenge.expiresOn) })}</p>
              </>
            ) : null}
            {/* The gloss is the honest one: nothing on this page can move this chip, and
                saying "Not verified yet" implied something here could. */}
            <p className="mt-2 mb-0">
              <StateChip code="domain_proof" gloss={t('waitlist.domainPending')} />
            </p>
            {/* J38: the registry path, for a company that cannot publish the record. Closed, so
                the page's one job stays the record above. */}
            {decided === 'pending' ? (
              <Fold name="identity-instead" summary={t('waitlist.useIdentityInstead')} className="mt-4">
                <p className="mt-0 text-muted-foreground">{t('waitlist.identityBody')}</p>
                {identityForm}
              </Fold>
            ) : null}
          </section>
          ) : null}

          {decided === 'approved' ? (
            <div className="mt-6">
              <EmptyState
                sentence={personal ? t('waitlist.startOnboardingBodyPersonal') : t('waitlist.startOnboardingBody')}
                action={{ label: personal ? t('waitlist.startOnboardingPersonal') : t('waitlist.startOnboarding'), href: routes.register.root }}
              />
            </div>
          ) : null}
        </>
      )}
    </AuthCard>
  )
}
