/* The steps before buying, shared by the Buy and Ask-for-prices sheets (W2-L5; BUILD-SPEC §3.5;
   DECISIONS-SPEC §3.3 L5; DESIGN-DIRECTION T4 "Buy steps", X1, AM-W2-10, AM-W2-12).

   ONE STEP AT A TIME, never a checklist of every step: the step `currentStep` names
   (lib/queries/market/buy.ts), under a 12px line "Before you buy · step 2 of 3" and a step
   title announced when it changes (`aria-live`). Each step is what its own page did, in place:
     · pay    — the processor's own page by a plain anchor (`/go/payment-method`, Round 4 · Part 3,
                lane L3b — components/market/vendor-door.tsx), or "Verify it" for a method added and
                not verified (components/market/payment-method-form.tsx);
     · pledge — the own-use pledge under its current legal name, the full text, as a LEGAL ACT
                (X1): the text, "Signing as {name}, {role}, for {org}.", the tick directly
                before the one button "Sign for {company}", which is never disabled;
     · nda    — the confidentiality agreement, the same act shape. Only when the offer's total
                per unit is redacted for this reader (R6); never on Ask.
   Each signed step writes its own audit row (the step's own action) and re-reads the page, so
   the sheet moves on by itself.

   WHO ACTS, IN NAMES (DECISIONS-SPEC R4, R30). A step whose verb this seat does not hold is one
   sentence naming the people who can buy for the company — "Only {names} can buy for {org}." —
   or saying nobody can yet; never a role word, never a form that would be refused. Blocked
   (below T1, no provider account) is one sentence naming who acts; when the reader can fix it
   themselves (`settings.org.write`), the sentence speaks to them and its link goes there.

   Legal texts are read where they are (R27): `onboarding.acknowledgements.kinds.
   mirror_intermediation_ban.{name,body}` and `market-buyer.nda.{title,body}` — the `bodyPersonal`
   beside each for a personal account (`bindingTextKey`, lib/auth/personal-texts.ts; Round 4 ·
   Part 2, Q1), never a company text under `v1-personal`. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { LegalAct, signingAsLine } from '@/components/app/legal-act'
import { SignAcknowledgementForm } from '@/components/auth/onboarding-forms'
import { NdaForm } from '@/components/market/nda-form'
import { VerifyButton } from '@/components/market/payment-method-form'
import { VendorDoor, goDoorHref } from '@/components/market/vendor-door'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { can } from '@/lib/auth/access'
import { bindingTextKey } from '@/lib/auth/personal-texts'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { listOf } from '@/lib/fmt/list'
import { count } from '@/lib/fmt/fmt-v0'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import type { EligibilityStatus } from '@/lib/queries/market-buyer/eligibility'
import { stepPosition, type BuyGate, type StepRow } from '@/lib/queries/market/buy'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, variant } from '@/lib/ui/audience'

/** A link inside a sheet: weight and an arrow (the house <InlineLink>), and no scroll — a sheet
 *  link changes the query string, and the page under the sheet must not jump. */
export function SheetLink({ href, children, ...data }: { href: string; children: ReactNode } & { [k: `data-${string}`]: string | undefined }) {
  return (
    <Link href={href} scroll={false} className="rounded-sm font-medium text-foreground transition-colors hover:bg-muted" {...data}>
      {children}&nbsp;<span aria-hidden="true">→</span>
    </Link>
  )
}

/** One sentence naming who can buy for the organisation — names, never a role (R4, R30). */
export async function whoBuys(tenant: TenantContext, session: AppSession, locale: Locale): Promise<string> {
  const b = await getTranslations('market-buyer')
  const org = session.organizationName ?? ''
  const names = (await authorityHoldersOf(tenant.tenantId)).buy.map((h) => h.name)
  return names.length > 0 ? b('buy.onlyNames', { names: listOf(names, locale, 'disjunction'), org }) : b('buy.nobodyBuys', { org })
}

type StepsProps = {
  gate: BuyGate
  step: StepRow | null
  flow: 'buy' | 'ask'
  eligibility: EligibilityStatus
  session: AppSession
  tenant: TenantContext
  locale: Locale
  /** The Ask sheet's instrument: the payment-method door carries it so the way back is that sheet (SEAMS item 4). */
  instrument?: string | null
}

/** Blocked, or the one current step before the act. Null when only the act is left. */
export async function BuyerSteps({ gate, step, flow, eligibility, session, tenant, locale, instrument = null }: StepsProps) {
  const [b, o, c, root] = await Promise.all([getTranslations('market-buyer'), getTranslations('onboarding'), getTranslations('common'), getTranslations()])
  const signer = { accountKind: accountKindOf(tenant) }
  const personal = signer.accountKind === 'personal'
  const canFix = can(session, 'settings.org.write')

  if (gate.kind === 'blocked') {
    const key = variant(`buy.blocked.${gate.reason}`, { personal, canFix, ns: 'market-buyer' })
    const href = gate.reason === 'kyb_tier' ? settingsHref('company', { sheet: 'verify' }) : settingsHref('connections', { sheet: 'provider-account' })
    return (
      <div data-buy-blocked={gate.reason} className="flex flex-col gap-2">
        <p className="m-0 max-w-[60ch] text-body">{b(key)}</p>
        {canFix ? (
          <p className="m-0 text-footnote">
            <SheetLink href={href}>{b(`buy.blocked.link.${gate.reason}`)}</SheetLink>
          </p>
        ) : null}
      </div>
    )
  }
  if (!step || step.step === 'confirm' || step.step === 'request') return null

  const at = stepPosition(step, gate.steps)
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  const refusalRule: Record<string, string> = {
    permission_denied: b('refusals.permission_denied'),
    impersonation_refused: b('refusals.impersonation_refused'),
    payment_method_unverified: b('refusals.payment_method_unverified'),
    payment_method_missing: b('refusals.payment_method_missing'),
  }
  const title =
    step.step === 'pay' ? b('buy.step.pay.title') : step.step === 'pledge' ? o('acknowledgements.kinds.mirror_intermediation_ban.name') : b('nda.title')

  let body: ReactNode
  if (!step.mayAct) {
    body = <p className="m-0 max-w-[60ch] text-body" data-buy-who="">{await whoBuys(tenant, session, locale)}</p>
  } else if (step.step === 'pay') {
    const pm = eligibility.paymentMethod
    body =
      pm && pm.verifiedAt === null ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-body">{b('buy.step.pay.added')}</p>
          <VerifyButton id={pm.id} label={b('buy.step.pay.verify')} pendingLabel={b('paymentMethod.verifying')} verified={b('paymentMethod.verified')} refusal={refusalLabels} refusalRule={refusalRule} fallback={b('fallback')} refresh size="default" />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-body">{b('buy.step.pay.why')}</p>
          <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{b('paymentMethod.hop')}</p>
          <div>
            <VendorDoor href={goDoorHref(locale, 'payment-method', flow === 'ask' && instrument ? instrument : undefined)} purpose="payment-method" size="default">
              {b('paymentMethod.addTitle')}
            </VendorDoor>
          </div>
        </div>
      )
  } else {
    const signingAs = await signingAsLine(session, tenant)
    const act = { tick: b('buy.act.tick'), tickFirst: c('sign.tickFirst') }
    const signLabel = personal ? b('buy.step.signSelf') : b('buy.step.sign', { company: session.organizationName ?? '' })
    body =
      step.step === 'pledge' ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-body text-muted-foreground">{b('buy.step.pledge.why')}</p>
          <LegalAct act="pledge" title={title} titleId="buy-step-title" body={root(bindingTextKey('onboarding.acknowledgements.kinds.mirror_intermediation_ban.body', signer))} signingAs={signingAs}>
            <SignAcknowledgementForm
              locale={locale}
              kind="mirror_intermediation_ban"
              signed={false}
              variant="act"
              submitVariant="default"
              onDone="refresh"
              act={act}
              signedNode={<p role="status" className="m-0 text-footnote">{b('buy.signed')}</p>}
              labels={{ submit: signLabel, submitting: o('shell.submitting'), fallback: o('shell.failed'), refusal: refusalLabels }}
            />
          </LegalAct>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-body text-muted-foreground">{b('buy.step.nda.why')}</p>
          <LegalAct act="nda" title={title} titleId="buy-step-title" body={root(bindingTextKey('market-buyer.nda.body', signer))} signingAs={signingAs}>
            <NdaForm
              variant="act"
              act={act}
              label={b('nda.accept')}
              pendingLabel={b('nda.accepting')}
              accepted={b('nda.acceptedNow')}
              fallback={b('fallback')}
              refusalLabels={refusalLabels}
              refusalRule={{ permission_denied: b('refusals.permission_denied'), impersonation_refused: b('refusals.impersonation_refused'), personal_texts_pending: b('refusals.personal_texts_pending') }}
            />
          </LegalAct>
        </div>
      )
  }

  return (
    <section data-buy-step={step.step} data-buy-may={step.mayAct ? 'yes' : 'no'} className="flex flex-col gap-3" aria-labelledby="buy-step-title">
      {at ? (
        <p className="m-0 text-caption text-muted-foreground" data-buy-step-of="">
          {b(flow === 'buy' ? 'buy.stepOf' : 'ask.stepOf', { n: count(at.n), total: count(at.total) })}
        </p>
      ) : null}
      {/* An act carries its own title (X1); every other step is titled here. */}
      {step.mayAct && step.step !== 'pay' ? null : (
        <h3 id="buy-step-title" aria-live="polite" className="m-0 text-callout font-medium">
          {title}
        </h3>
      )}
      {body}
    </section>
  )
}
