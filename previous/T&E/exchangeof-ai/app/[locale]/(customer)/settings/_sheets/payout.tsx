/* Payments › the payout account — `?section=payments&sheet=payout` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.7; DESIGN-DIRECTION T4, X2 "High").

   Replaces /settings/payout and /onboarding/payout. Two cases, never both:

     · THE FIRST ACCOUNT — no second approver (plan §8): the two rules a reader needs before
       adding it (a later change needs two people; the first payout to a new account is held for
       {hours} hours, the corpus figure), then <PayoutAddForm>.
     · A CHANGE — the account as it is (WAS: holder, country, the last four characters), the three
       consequences said BEFORE the request (compliance approves it first; the first payout to the
       new account waits {hours} hours; every owner is emailed), then the new values (NOW) in
       <PayoutRequestForm>, whose one filled button is "Send for approval". It asks for a
       fresh confirmation of the person (`step_up_required` → "Confirm it's you" and back here,
       SEC-011). A request still waiting is shown as fact rows; the ones already applied or
       replaced sit in the "Earlier requests" fold.

   DEVIATION (recorded): A4 §4.7 draws the change as two steps (new account, then Was / Now). A
   second step would have to carry the account reference between two requests — in a URL, which is
   where a bank reference must never go. So Was sits above the form and Now is the form, on one
   screen.

   ROUND 4 · PART 1 (S22, 11 Oct 2026): the act is in the sheet's FOOTER (`footerSlot`; the forms are
   components/settings/payout-forms.tsx and draw their one filled button through <SheetFooter>), so
   it is on screen on a phone however long the sheet is; and the sentences that explain are folded
   under "What happens next" — closed, but in the page and the accessibility tree — so the first
   screen is the account as it is and the fields.

   Opens for the owner (`settings.payout.write`); under impersonation the refusal and its audit
   row stand where the form would be. From Home (`payout`, `from=home`), once an account is on
   file the sheet sends the reader back to Home with `done=payout`. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { countryName, countryOptions } from '@/components/auth/countries'
import { contentFigure } from '@/components/auth/facts'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { herePath, stepUpHref } from '@/components/auth/refusal-copy'
import { Stamp } from '@/components/figure/stamp'
import { loadRegister } from '@/components/register/frame'
import { PayoutAddForm, PayoutRequestForm } from '@/components/settings/payout-forms'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { redirect } from '@/i18n/navigation'
import { activeTenantRow } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { date } from '@/lib/fmt/fmt-v0'
import { payoutAccountsOf } from '@/lib/queries/auth/onboarding'
import { payoutRequests } from '@/lib/queries/register/governance'
import { settingsHref } from '@/lib/settings/sections'

export async function PayoutSheet({ locale, session, tenant, can, query }: SettingsSectionProps) {
  const [s, t, o, a, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'onboarding' }),
    getTranslations({ locale, namespace: 'auth' }),
    commonLabels(locale),
  ])
  const [accounts, requests, tenantRow] = await Promise.all([payoutAccountsOf(tenant.tenantId), payoutRequests(tenant), activeTenantRow(session)])
  const active = accounts.filter((x) => x.active)
  const here = settingsHref('payments', { sheet: 'payout' })
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'settings.payout.write',
    action: active.length === 0 ? 'onboarding.payout.add' : 'settings.payout.change_requested',
    resource: here,
    labels: labels.refusal,
  })
  if (!can('settings.payout.write') && !refused) return null

  const home = returnHomeHref('payments', query)
  if (home && active.length > 0) redirect({ href: home, locale })

  const page = await loadRegister(locale)
  const hours = contentFigure('settlement.first_payout_hold_hours')
  const countries = countryOptions(locale)
  const now = clock().iso()
  const title = active.length === 0 ? t('payout.first') : t('payout.change')
  const frame = (body: ReactNode) => (
    <RouteSheet kind="payout" id="" closeHref={settingsHref('payments')} title={title} description={title} descriptionHidden closeLabel={labels.close} footerSlot>
      <div data-template="flow" data-settings-sheet="payout" className="flex flex-col gap-4">
        {body}
      </div>
    </RouteSheet>
  )

  /* ── the first account ───────────────────────────────────────────────────────────────── */
  if (active.length === 0) {
    return frame(
      <>
        <Fold name="what-happens" summary={s('payments.whatHappens')}>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-footnote text-muted-foreground">
            <li>{o('payout.firstAddNote')}</li>
            <li>{o('payout.holdNote', { hours })}</li>
          </ul>
        </Fold>
        {refused ?? (
          <PayoutAddForm
            locale={locale}
            countries={countries}
            defaultHolder={tenantRow?.displayName ?? ''}
            defaultJurisdiction={tenantRow?.jurisdiction ?? 'US'}
            remedies={{
              mismatch: { label: o('payout.mismatchRemedy'), href: settingsHref('company') },
              changeRequested: { label: o('payout.fourEyesRemedy'), href: here },
            }}
            labels={{
              holder: o('payout.holder'),
              holderHint: o('payout.holderHint'),
              country: o('payout.country'),
              reference: o('payout.reference'),
              referenceHint: o('payout.referenceHint'),
              submit: o('payout.add'),
              submitting: t('common.working'),
              added: t('payout.addedOk'),
              mismatch: o('payout.mismatch'),
              changeRequested: o('payout.changeRequested'),
              onFile: o('payout.onFile'),
              impersonationRefused: a('guard.impersonationRefused'),
              fallback: t('results.fallback'),
              refusal: labels.refusal,
            }}
          />
        )}
      </>,
    )
  }

  /* ── a change ────────────────────────────────────────────────────────────────────────── */
  const open = requests.filter((r) => !r.executedAt && !r.superseded)
  const earlier = requests.filter((r) => r.executedAt || r.superseded)
  const was = active.length === 1 ? active[0] : null
  return frame(
    <>
      {open.map((r) => (
        <p key={r.id} className="m-0 text-body" data-payout-request={r.id}>
          {s('payments.pending', { date: date(r.requestedAt) })}
        </p>
      ))}
      {was ? (
        <section className="flex flex-col gap-2" data-payout-was="">
          <h3>{s('payments.was')}</h3>
          <KeyValueList
            items={[
              { label: o('payout.holder'), value: was.accountHolderName },
              { label: o('payout.country'), value: was.bankJurisdiction ? countryName(was.bankJurisdiction, locale) : '—' },
              { label: o('payout.reference'), value: <span data-allow-digits="">{`…${was.reference}`}</span> },
              ...(was.holdUntil && was.holdUntil > now ? [{ label: t('payout.holdUntil'), value: <Stamp iso={was.holdUntil} /> }] : []),
            ]}
          />
        </section>
      ) : null}
      <Fold name="what-happens" summary={s('payments.whatHappens')}>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-footnote" data-payout-consequences="">
          <li>{s('payments.consequence.review')}</li>
          <li>{s('payments.consequence.hold', { hours })}</li>
          <li>{s('payments.consequence.owners')}</li>
        </ul>
      </Fold>
      {refused ?? (
        <section className="flex flex-col gap-2" data-payout-now="">
          <h3>{s('payments.now')}</h3>
          <PayoutRequestForm
            locale={locale}
            countries={countries}
            accounts={active.map((x) => ({ value: x.id, label: `${x.accountHolderName} · …${x.reference}` }))}
            defaults={{ holder: tenantRow?.displayName ?? '', jurisdiction: tenantRow?.jurisdiction ?? 'US' }}
            labels={{
              account: t('payout.changeWhich'),
              holder: o('payout.holder'),
              holderHint: o('payout.holderHint'),
              country: o('payout.country'),
              reference: o('payout.reference'),
              referenceHint: o('payout.referenceHint'),
              note: t('payout.note'),
              submit: s('payments.sendForApproval'),
              submitting: t('common.working'),
              banner: { ...page.banner, remedies: { step_up_required: { label: a('remedy.confirm'), href: stepUpHref(herePath(locale, here)) } } },
            }}
          />
        </section>
      )}
      {earlier.length > 0 ? (
        <Fold name="earlier-requests" summary={s('payments.earlierRequests')}>
          <ul className="m-0 list-none p-0" data-four-eyes="">
            {earlier.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-3 border-b border-border py-2 text-footnote last:border-b-0" data-payout-request={r.id}>
                <Stamp iso={r.requestedAt} mode="date" />
                <span data-allow-digits="">{r.toRef ? `…${r.toRef.slice(-4)}` : '—'}</span>
                <span className="text-muted-foreground">{r.executedAt ? t('payout.executed') : t('payout.superseded')}</span>
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </>,
  )
}
