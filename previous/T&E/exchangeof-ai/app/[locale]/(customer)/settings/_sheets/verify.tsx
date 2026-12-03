/* Settings › Company › Verify — `?section=company&sheet=verify` (W4-L1, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.9, §4.10; DESIGN-DIRECTION T4; DECISIONS-SPEC J29, J32, J33).

     Verify Northwind Systems Inc                                                          ×
     What you'll do · Owners · Video check                     (inline tracker, current = fill)
     What will Northwind Systems Inc do here?
     ( ) Buy capacity              We check the registry record, the directors and who can sign.
     (•) Buy and sell capacity     We also check owners, a bank account and one video check.
     Incorporated  [ date ]   Bank account in your company's own name  ( ) Yes ( ) No
     ▸ What we check at each level
     ──────────────────────────────────────────────────────────────────────────────────────────
                                                                                  [Continue]

   It replaces /onboarding/kyb: the ladder table, the three sections and the three forms of one
   long page become ONE step at a time in a flow sheet.
     · Step 1 posts `submitKybTierAction` with the level as words (components/settings/
       verify-level-form.tsx). T1 is the whole flow; T3 ("Contribute prices") is offered only once
       T2 is granted.
     · T2 adds two steps ON THE CHECK IN REVIEW: the owners (`UboForm`: one neutral answer whatever
       the screen found — Wave 0, tipping off) and the video check (`VideoCheckForm`: its consent
       tick directly before "Start the check", J32; the sentence names the person, never an
       officer, and says "you" to the only person who signs, J33).
     · Steps a level does not collect are not drawn: one step draws no tracker.
     · Done: "Submitted. The case is with compliance." and the decision time.
   Which step is open is one pure model shared with the Company section's Verification row
   (components/settings/verification.ts), so the row and the sheet cannot disagree.

   A PERSONAL ACCOUNT's sheet is "Check your identity" (D10): the details come first (Your details),
   then the own-account statement — a legal act (X1), signable now (J29) — then the ID and the PEP
   question. T2 is not offered while the personal texts are pending (D11).

   WHO IT OPENS FOR: `settings.org.write` (owner, admin; a one-person owner; a person). Any other
   seat is not shown the sheet at all — the section renders alone, no refusal (§2.3). A seat whose
   write only the impersonation withholds sees the sheet with the impersonation refusal and its
   audit row where the form would be (§2.4).

   IT READS THE APPLICANT'S CHECK ONLY (`kybChecksForApplicant`: no screening field — tests/
   perimeter/tipping-off.test.ts). No figure, no chip, no box: a flow sheet (T4), one filled button
   in view, in the footer outside the scroll.

   THE VENDOR'S PAGE (Round 4 · Part 3, lane L4; ADR-0017 §3 decision 6). The identity check itself — the ID document, a
   company's registry record and owners — happens on the identity vendor's own page, reached by a top-level navigation
   through `/go/verify?id=<checkId>` (never an embed). So a submitted check reads, in plain words and nothing more:
   "Continue verification" until the person has finished the vendor's page (`vendor_status` init or not yet opened),
   "Checking…" while the vendor reviews, then the familiar "Submitted. The case is with compliance." The video check the
   same way: the consent tick (J32), then "Open the video check" (`/go/liveness?id=<checkId>`, a link a phone can open),
   then "Checking the video…". Never a coloured edge, never a result: where they stand, not what anyone found. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { Stepper, type Step } from '@/components/app/stepper'
import { OWN_ACCOUNT_VERSION } from '@/components/auth/acknowledgement-versions'
import { countryOptions } from '@/components/auth/countries'
import { authFigure, contentFigure } from '@/components/auth/facts'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { UboForm } from '@/components/auth/onboarding-forms'
import { OwnAccountStatementForm, PersonalIdForm } from '@/components/auth/personal-forms'
import { SendLivenessLinkForm, VideoCheckForm } from '@/components/auth/video-check-form'
import { StateChip } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import { companyFlow, levelKeyOf, personalFlow, type CheckFacts } from '@/components/settings/verification'
import { VerifyLevelForm } from '@/components/settings/verify-level-form'
import { Button } from '@/components/ui/button'
import { getPathname, Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { runLivenessAction, sendLivenessLinkAction } from '@/lib/actions/onboarding/kyb'
import { clock } from '@/lib/clock'
import { EM_DASH } from '@/lib/fmt/fmt-v0'
import { ownPersonalIdentity } from '@/lib/queries/auth/admission'
import { kybChecksForApplicant, tenantAdmission } from '@/lib/queries/auth/onboarding'
import { goHref, routes, withQuery, type VendorPurpose } from '@/lib/routes'
import type { ApplicantKybCheckRow } from '@/lib/queries/auth/onboarding'
import { settingsHref, setupKeyOf } from '@/lib/settings/sections'
import { isSolo } from '@/lib/ui/audience'
import type { SettingsSectionProps } from '../_sections/types'

/** What the sheet is handed: the Company section's props — it opens over that section. */
type SettingsSheetProps = SettingsSectionProps

const ID_KINDS = ['national_id', 'passport', 'residence_permit'] as const

export async function VerifySheet(p: SettingsSheetProps) {
  const { session, tenant } = p
  const [s, c] = await Promise.all([getTranslations('settings'), getTranslations('common')])
  const personal = p.audience.personal
  const impersonated = await impersonationRefusal({
    session,
    can: p.ctx.can,
    permission: 'settings.org.write',
    action: 'onboarding.kyb.submit',
    resource: settingsHref('company', { sheet: 'verify' }),
    labels: p.ctx.refusalLabels,
  })
  // Not this seat's to act on: the section renders alone (§2.3).
  if (!p.ctx.can('settings.org.write') && !impersonated) return null

  const title = personal ? s('verify.titlePersonal') : s('verify.title', { org: tenant.displayName })
  const body = impersonated ?? (personal ? await personalBody(p) : await companyBody(p))

  return (
    <RouteSheet kind="verify" id="" closeHref={settingsHref('company')} title={title} description={title} descriptionHidden closeLabel={c('sheet.close')} footerSlot>
      <div data-template="flow" data-verify-sheet={personal ? 'personal' : 'company'} className="flex min-w-0 flex-col gap-6">
        {body}
      </div>
    </RouteSheet>
  )
}

/** Home with `?done=verification` when the sheet was opened from Home's setup row (§5.2): what the
 *  sheet's LAST form returns to. Undefined otherwise — the form behaves as it always did. */
function returnTo(p: SettingsSheetProps): string | undefined {
  if (p.q.from !== 'home') return undefined
  const key = setupKeyOf({ section: 'company', sheet: 'verify' })
  return key ? withQuery(routes.register.root, { done: key }) : undefined
}

/** A step's URL: the sheet, the step, and `from=home` kept so the last step still returns there. */
function stepHref(p: SettingsSheetProps, step: string): string {
  return withQuery(settingsHref('company', { sheet: 'verify', from: p.q.from ?? undefined }), { step })
}

async function stepperLabels(): Promise<{ step: string; of: string; nav: string; completed: string; current: string; upcoming: string }> {
  const [s, c] = await Promise.all([getTranslations('settings'), getTranslations('common')])
  return {
    // `.raw`: <Stepper> fills {n} and {total} itself (components/figure/labels.ts).
    step: c.raw('stepper.step') as string,
    of: c.raw('stepper.of') as string,
    nav: s('verification.title'),
    completed: c('stepper.completed'),
    current: c('stepper.current'),
    upcoming: c('stepper.upcoming'),
  }
}

/** "Submitted. The case is with compliance." and when it is decided — the end of every flow. */
async function Submitted({ personal }: { personal: boolean }) {
  const o = await getTranslations('onboarding')
  return (
    <div role="status" data-verify-done="" className="flex flex-col gap-2">
      <p className="m-0">{personal ? o('kyb.personal.submitted') : o('kyb.submitted')}</p>
      <p className="m-0 text-footnote text-muted-foreground">{o('kyb.sla', { days: authFigure('kyb.decision_sla_bd') })}</p>
    </div>
  )
}

/** A vendor door's href (lib/routes.ts "THE VENDOR DOORS"), locale-prefixed for a PLAIN anchor: the click is one
 *  top-level navigation, so the `/go` resolver (which opens a vendor session) runs once. The client router's <Link>
 *  would first fetch it as RSC — the 303 to the vendor's origin fails that fetch and the hard-navigation fallback
 *  GETs it a second time. */
function goDoor(locale: Locale, purpose: VendorPurpose, id: string): string {
  return getPathname({ locale, href: goHref(purpose, id) })
}

/** Where a submitted check stands with the identity vendor (header): the way on, "Checking…", or with compliance. */
async function CaseState({ check, personal, locale }: { check: Pick<ApplicantKybCheckRow, 'id' | 'vendorStatus'> | null; personal: boolean; locale: Locale }) {
  const o = await getTranslations('onboarding')
  if (check && (check.vendorStatus === null || check.vendorStatus === 'init')) {
    return (
      <div data-verify-vendor="continue" className="flex flex-col gap-3">
        <p className="m-0 max-w-[68ch]">{o('kyb.vendor.continueBody')}</p>
        <div>
          <Button asChild size="sm">
            <a href={goDoor(locale, 'verify', check.id)} data-verify-continue="">
              {o('kyb.vendor.continue')}
            </a>
          </Button>
        </div>
      </div>
    )
  }
  if (check && (check.vendorStatus === 'pending' || check.vendorStatus === 'on_hold')) {
    return (
      <div role="status" data-verify-vendor="checking" className="flex flex-col gap-2">
        <p className="m-0">{o('kyb.vendor.checking')}</p>
        <p className="m-0 text-footnote text-muted-foreground">{o('kyb.vendor.checkingBody')}</p>
      </div>
    )
  }
  return <Submitted personal={personal} />
}

/* ── a company ─────────────────────────────────────────────────────────────────────────── */

async function companyBody(p: SettingsSheetProps): Promise<ReactNode> {
  const { tenant, session, locale } = p
  const [s, o, a, c] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('auth'), getTranslations('common')])

  /* The registered address comes first: a check against an entity nobody has declared is a vendor
     asked to verify a blank, and the action refuses it (`profile_incomplete`). Knowable now. */
  if (!tenant.registeredAddress?.line1) {
    return <EmptyState sentence={o('kyb.profileFirst')} action={{ label: c('work.setup.company.action'), href: settingsHref('company', { edit: 'details' }) }} />
  }

  const checks = await kybChecksForApplicant(tenant.id)
  const flow = companyFlow(tenant.kybTier, checks[0] ?? null, p.q.step)
  const countries = countryOptions(locale)
  const stepLabel = { what: s('verify.step.what'), owners: s('verify.step.owners'), video: s('verify.step.video') }

  const levels = (
    <Fold name="levels" summary={s('verification.whatWeCheck')}>
      <KeyValueList
        bordered={false}
        items={(['t1', 't2', 't3'] as const).map((t) => ({ label: s(`verification.can.${t}`), value: o(`kyb.tiers.${t}.collects`) }))}
      />
      <p className="mt-3 mb-0 max-w-[68ch] text-footnote text-muted-foreground">{o('kyb.bankNote')}</p>
      <p className="mt-2 mb-0 max-w-[68ch] text-footnote text-muted-foreground">
        {o('kyb.incorporationBody', { days: authFigure('kyb.incorporation_age_risk_days'), collateral: authFigure('kyb.young_entity_collateral_ratio') })}
      </p>
    </Fold>
  )

  let panel: ReactNode
  switch (flow.current) {
    case 'nothing':
      // Every level is held; there is nothing left to apply for.
      panel = <p className="m-0" data-verify-level={levelKeyOf(tenant.kybTier)}>{s(`verification.can.${levelKeyOf(tenant.kybTier)}`)}</p>
      break
    case 'done':
      panel = <CaseState check={flow.pending} personal={false} locale={locale} />
      break
    case 'what':
      panel = flow.pending ? (
        // Step 1 is done and in review; the tracker's link back shows it, and the way on.
        <div className="flex flex-col gap-4">
          <CaseState check={flow.pending} personal={false} locale={locale} />
          {flow.steps.length > 1 ? <NextStep href={stepHref(p, flow.completed.has('owners') ? 'video' : 'owners')} label={c('stepper.continue')} /> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <VerifyLevelForm
            locale={locale}
            options={flow.options.map((v) => ({
              value: v,
              title: s(`verify.option.${v.toLowerCase() as 't1' | 't2' | 't3'}`),
              body: s(`verify.option.${v.toLowerCase() as 't1' | 't2' | 't3'}Body`),
            }))}
            today={clock().today()}
            countries={countries}
            returnTo={returnTo(p)}
            labels={{
              question: s('verify.question', { org: tenant.displayName }),
              incorporatedAt: o('kyb.incorporatedAt'),
              bankOwnName: o('kyb.bankOwnNameQuestion'),
              bankJurisdiction: o('payout.country'),
              yes: o('kyb.yes'),
              no: o('kyb.no'),
              unanswered: EM_DASH,
              submit: c('stepper.continue'),
              submitting: o('shell.submitting'),
              required: a('shared.required'),
              submitted: o('kyb.submitted'),
              profileFirst: o('kyb.profileFirst'),
              fallback: o('shell.failed'),
              refusal: p.ctx.refusalLabels,
            }}
          />
          {levels}
        </div>
      )
      break
    case 'owners': {
      if (!flow.pending) break
      const check = flow.pending
      panel = (
        <div className="flex flex-col gap-4" data-verify-step="owners">
          {check.uboCount === 0 ? <p className="m-0 text-muted-foreground">{o('kyb.uboEmpty')}</p> : null}
          <UboForm
            locale={locale}
            kybCheckId={check.id}
            countries={countries}
            labels={{
              name: o('kyb.uboName'),
              share: o('kyb.uboShare'),
              country: o('kyb.uboCountry'),
              pep: o('kyb.uboPep'),
              submit: o('kyb.uboAdd'),
              submitting: o('shell.submitting'),
              added: o('kyb.uboAdded'),
              fallback: o('shell.failed'),
              yes: o('kyb.yes'),
              no: o('kyb.no'),
              refusal: p.ctx.refusalLabels,
            }}
          />
          <p className="m-0 max-w-[68ch] text-footnote text-muted-foreground">
            {o('kyb.uboThreshold', { threshold: contentFigure('compliance.ubo_screening_threshold') })}
          </p>
          {/* Always drawn: adding an owner answers in place and does not re-read the page, so the
              way on cannot wait for a count to change (the owners and the video check are both
              on the check in review, in either order). */}
          <NextStep href={stepHref(p, 'video')} label={c('stepper.continue')} />
        </div>
      )
      break
    }
    case 'video': {
      if (!flow.pending) break
      const check = flow.pending
      panel = (
        <div className="flex flex-col gap-4" data-verify-step="video">
          {/* J33: the person, never an officer — and "you" for the only person who signs. */}
          <p className="m-0 max-w-[68ch]">{isSolo(session) ? o('kyb.livenessBodySelf') : o('kyb.livenessBody', { org: tenant.displayName })}</p>
          {check.videoLivenessAt ? (
            <p className="m-0">
              <StateChip code="liveness" gloss={o('kyb.livenessPassed')} tone="done" /> <Stamp iso={check.videoLivenessAt} mode="date" />
            </p>
          ) : check.livenessStatus === 'pending' ? (
            <p role="status" className="m-0" data-verify-liveness="checking">
              {o('kyb.vendor.livenessChecking')}
            </p>
          ) : check.livenessStatus === 'failed' ? (
            <p className="m-0" data-verify-liveness="failed">
              {o('kyb.vendor.livenessFailedBody')}
            </p>
          ) : check.livenessStatus === 'consented' || check.livenessStatus === 'started' ? (
            /* The consent is given (J32): the way on is the vendor's page — this device, or the same link on a phone. */
            <div className="flex flex-col gap-3" data-verify-liveness="open">
              <p className="m-0 max-w-[68ch] text-footnote text-muted-foreground">{o('kyb.vendor.livenessOpenBody')}</p>
              <div>
                <Button asChild size="sm">
                  <a href={goDoor(locale, 'liveness', check.id)} data-verify-liveness-open="">
                    {o('kyb.vendor.livenessOpen')}
                  </a>
                </Button>
              </div>
              {/* The same door, mailed to the person's own address to open on a phone (SEAMS item 3). */}
              <SendLivenessLinkForm
                action={sendLivenessLinkAction}
                locale={locale}
                kybCheckId={check.id}
                labels={{
                  submit: o('kyb.vendor.livenessMail'),
                  submitting: o('kyb.vendor.livenessMailSending'),
                  sent: o('kyb.vendor.livenessMailSent'),
                  fallback: o('shell.failed'),
                  refusal: p.ctx.refusalLabels,
                }}
              />
            </div>
          ) : (
            /* J32: the consent tick directly before the button; the server refuses without it, and starts nothing. */
            <VideoCheckForm
              action={runLivenessAction}
              locale={locale}
              hidden={{ kybCheckId: check.id }}
              next={{ code: 'liveness_consented', href: goDoor(locale, 'liveness', check.id), label: o('kyb.vendor.livenessOpen') }}
              labels={{
                consent: o('kyb.livenessConsent'),
                consentFirst: a('refusals.liveness_consent_missing'),
                start: o('kyb.livenessStart'),
                starting: o('shell.submitting'),
                done: { liveness_consented: o('kyb.vendor.livenessConsented'), default: o('kyb.vendor.livenessConsented') },
                fallback: o('shell.failed'),
                refusal: p.ctx.refusalLabels,
              }}
            />
          )}
        </div>
      )
      break
    }
  }

  // One step draws no tracker (§4.10: "T1: one step, no tracker").
  if (flow.steps.length <= 1 || flow.current === 'nothing') return panel
  const steps: Step[] = flow.steps.map((k) => ({ key: k, label: stepLabel[k], href: stepHref(p, k) }))
  const current = flow.current === 'done' ? flow.steps[flow.steps.length - 1] : flow.current
  /* A done step is a link back; the first step not done yet is reachable too once step 1 is in
     review (the owners and the video check can be done in either order). */
  const reachable = new Set<string>(flow.pending ? ['what', 'owners', 'video'] : [])
  return (
    <Stepper variant="inline" steps={steps} current={current} completed={flow.completed} reachable={reachable} labels={await stepperLabels()}>
      {panel}
    </Stepper>
  )
}

/** The way on to the next step: an outline link — the step's filled button is its form's. */
function NextStep({ href, label }: { href: string; label: string }) {
  return (
    <div>
      <Button asChild variant="outline" size="sm">
        <Link href={href} scroll={false} data-verify-next="">
          {label}
        </Link>
      </Button>
    </div>
  )
}

/* ── a person ──────────────────────────────────────────────────────────────────────────── */

async function personalBody(p: SettingsSheetProps): Promise<ReactNode> {
  const { tenant, session, locale } = p
  const [s, o, a, c] = await Promise.all([getTranslations('settings'), getTranslations('onboarding'), getTranslations('auth'), getTranslations('common')])
  const [admission, person, checks] = await Promise.all([
    tenantAdmission(tenant.id),
    ownPersonalIdentity({ tenantId: tenant.id, userId: session.userId, role: session.role }),
    kybChecksForApplicant(tenant.id),
  ])
  const latest: CheckFacts | null = checks[0] ?? null
  const statementSigned = Boolean(person?.ownAccountDeclaredAt) && person?.ownAccountVersion === OWN_ACCOUNT_VERSION
  const flow = personalFlow({ detailsDone: admission.personalDetails, statementSigned, tier: tenant.kybTier, latest, asked: p.q.step })

  let panel: ReactNode
  switch (flow.current) {
    case 'details':
      return (
        <EmptyState
          sentence={o('kyb.personal.detailsFirst')}
          action={{ label: o('kyb.personal.detailsFirstAction'), href: settingsHref('company', { edit: 'details' }) }}
        />
      )
    case 'nothing':
      return <p className="m-0">{o('kyb.statusCleared')}</p>
    case 'done':
      panel = <CaseState check={checks[0] ?? null} personal locale={locale} />
      break
    case 'statement':
      panel = (
        <div className="flex flex-col gap-4">
        <OwnAccountStatementForm
          locale={locale}
          signed={statementSigned}
          labels={{
            heading: o('kyb.personal.statementHeading'),
            text: o('kyb.personal.ownAccount'),
            signingAs: c('sign.signingAsSelf', { name: session.name }),
            tick: o('kyb.personal.statementTick'),
            tickFirst: o('kyb.personal.tickFirst'),
            sign: o('kyb.personal.statementSign'),
            signing: o('shell.submitting'),
            done: o('kyb.personal.statementDone'),
            fallback: o('shell.failed'),
            refusal: p.ctx.refusalLabels,
          }}
        />
        {statementSigned ? <NextStep href={stepHref(p, 'id')} label={c('stepper.continue')} /> : null}
        </div>
      )
      break
    case 'id':
      panel = (
        <PersonalIdForm
          locale={locale}
          countries={countryOptions(locale)}
          idKinds={ID_KINDS.map((k) => ({ value: k, label: o(`kyb.personal.idKinds.${k}`) }))}
          labels={{
            heading: o('kyb.personal.idHeading'),
            body: o('kyb.personal.idBody'),
            idKind: o('kyb.personal.idKind'),
            idCountry: o('kyb.personal.idCountry'),
            pep: o('kyb.personal.pep'),
            yes: o('kyb.yes'),
            no: o('kyb.no'),
            choose: o('profile.personal.choose'),
            required: a('shared.required'),
            submit: o('kyb.personal.submit'),
            submitting: o('shell.submitting'),
            submitted: o('kyb.personal.submitted'),
            detailsFirst: o('kyb.personal.statementFirst'),
            fallback: o('shell.failed'),
            refusal: p.ctx.refusalLabels,
          }}
        />
      )
      break
  }

  const steps: Step[] = flow.steps.map((k) => ({ key: k, label: s(`verify.step.${k}`), href: stepHref(p, k) }))
  const current = flow.current === 'done' ? 'id' : flow.current
  return (
    <Stepper variant="inline" steps={steps} current={current} completed={flow.completed} reachable={new Set<string>(flow.completed)} labels={await stepperLabels()}>
      {panel}
    </Stepper>
  )
}
