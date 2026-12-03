/* People › "Who can sell and buy for {org}" — `?section=people&sheet=authority` (W4-L2, 26 Sep
   2026; w4-settings-front.md §2.4, §4.4; DESIGN-DIRECTION T3, X2 "High").

   A record sheet. Its facts are the two lists of names (officers, and owners holding a grant:
   `authorityHoldersOf`), then each OWNER's two grants — "Can sign for the company", "Can buy for
   the company" — as W2-L1's <AuthorityControl>: the saved state in words and one "Turn on… /
   Turn off…" that opens a confirmation naming the consequence. Giving authority is a high act:
   the action asks for a fresh confirmation of the person (`step_up_required` → "Confirm it's
   you", the banner's own remedy), and every owner is emailed. One question open at a time
   (<AuthorityScope>).

   Read by every team seat; the controls only for a seat that may give authority
   (`settings.authority.grant`: owners). Anyone else reads one line per owner that holds a
   grant, and "Nothing for you to do." A one-person company reads the one "Turn on…" that gives
   both grants at once (J14), never a Turn off: nobody locks the only person out by mistake.

   From Home (the `people` setup row, `from=home`): once somebody can sell or buy, the row is gone,
   and the sheet sends the reader back to Home with `done=people`. */
import { getTranslations } from 'next-intl/server'

import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { AuthorityControl, AuthorityScope, type AuthorityControlLabels } from '@/components/auth/authority-toggle'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { Stamp } from '@/components/figure/stamp'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { listOf } from '@/lib/fmt/list'
import { AUTHORITY_GRANTS, type AuthorityGrant } from '@/lib/auth/roles'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { seatsOf, type SeatRow } from '@/lib/queries/auth/tenant'
import { settingsHref } from '@/lib/settings/sections'
import { isSolo } from '@/lib/ui/audience'

type Refusal = { label: string; rule: string; audited: string }

/** The banner sentences every grant control shares, keyed by the action's codes. */
async function grantMessages(locale: Locale): Promise<AuthorityControlLabels['messages']> {
  const [s, a] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' })])
  return {
    authority_granted: s('members.authority.granted'),
    authority_revoked: s('members.authority.revoked'),
    grant_owner_only: s('members.authority.refused.grant_owner_only'),
    grant_by_owner_only: s('members.authority.refused.grant_by_owner_only'),
    grant_customer_only: s('members.authority.refused.grant_customer_only'),
    already_granted: s('members.authority.refused.already_granted'),
    not_granted: s('members.authority.refused.not_granted'),
    grants_live: s('members.authority.refused.grants_live'),
    fallback: a('shared.genericError'),
  }
}

/** The one-person "Turn on…" that gives both grants (J14): shared with the People section. */
export async function soloGrantLabels(locale: Locale, org: string, refusal: Refusal): Promise<AuthorityControlLabels> {
  const [s, a] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' })])
  return {
    trigger: s('members.authority.turnOn'),
    confirm: {
      title: s('members.soloTurnOn.title', { org }),
      consequence: s('members.soloTurnOn.body', { org }),
      submit: s('members.soloTurnOn.confirm'),
      cancel: s('members.authority.cancel'),
    },
    submitting: a('shared.submitting'),
    messages: await grantMessages(locale),
    refusal,
  }
}

export async function AuthoritySheet({ locale, session, tenant, can, query }: SettingsSectionProps) {
  const [s, a, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'auth' }),
    commonLabels(locale),
  ])
  const org = session.organizationName ?? ''
  const mayGrant = can('settings.authority.grant')
  const [holders, seats] = await Promise.all([
    authorityHoldersOf(tenant.tenantId),
    seatsOf(tenant.tenantId, { emails: 'own', viewerId: session.userId }),
  ])

  // Opened from Home's "people" row: done once anybody can sell or buy (lib/queries/work.ts).
  const home = returnHomeHref('people', query)
  if (home && (holders.sign.length > 0 || holders.buy.length > 0)) redirect({ href: home, locale })

  /* An ops_admin acting as an owner reads the grants and gives none: the refusal, and its audit
     row, stand where the controls would be (lib/auth/access.ts; A4 §2.4). */
  const refused = mayGrant
    ? null
    : await impersonationRefusal({
        session,
        can,
        permission: 'settings.authority.grant',
        action: 'auth.member.grant_authority',
        resource: settingsHref('people', { sheet: 'authority' }),
        labels: labels.refusal,
      })
  const messages = await grantMessages(locale)
  const owners = seats.filter((x) => x.role === 'owner')
  const held = (seat: SeatRow, g: AuthorityGrant) => seat.grants.find((x) => x.authority === g) ?? null
  const names = (list: readonly { name: string }[]) => (list.length > 0 ? listOf(list.map((h) => h.name), locale) : s('people.nobody'))

  /** The saved state of one grant, in words: "On · given by Tom Castellanos · 26 Aug 2026", "Off". */
  const state = (seat: SeatRow, g: AuthorityGrant) => {
    const h = held(seat, g)
    if (!h) return s('members.authority.off')
    if (h.basis === 'sole_member') return s('members.authority.sinceOpened')
    return (
      <>
        {s('members.authority.onGivenBy', { name: h.grantedByName ?? seat.name })} · <Stamp iso={h.grantedAt} mode="date" />
      </>
    )
  }
  const controlLabels = (seat: SeatRow, g: AuthorityGrant): AuthorityControlLabels => {
    const on = held(seat, g) !== null
    const vars = { name: seat.name, org }
    return {
      trigger: on ? s('members.authority.turnOff') : s('members.authority.turnOn'),
      confirm: on
        ? { title: s(`members.authority.${g}.revokeTitle`, vars), consequence: s('members.authority.revokeConsequence'), submit: s('members.authority.revokeSubmit'), cancel: s('members.authority.cancel') }
        : {
            title: s(`members.authority.${g}.grantTitle`, vars),
            consequence: `${s(`members.authority.${g}.grantConsequence`, vars)} ${s('members.authority.notice')}`,
            submit: s('members.authority.grantSubmit'),
            cancel: s('members.authority.cancel'),
          },
      submitting: a('shared.submitting'),
      messages,
      refusal: labels.refusal,
    }
  }
  /** "Also signs / buys / signs and buys for the company", for a reader who cannot change it. */
  const readOnlyLine = (seat: SeatRow): string | null => {
    const sign = held(seat, 'sign') !== null
    const buy = held(seat, 'buy') !== null
    if (sign && buy) return s('members.authority.readOnlyBoth')
    if (sign) return s('members.authority.sign.readOnly')
    if (buy) return s('members.authority.buy.readOnly')
    return null
  }

  const solo = isSolo(tenant) && owners.length === 1 && owners[0].userId === session.userId
  const me = owners.find((x) => x.userId === session.userId) ?? null
  const soloMissing = solo && me !== null && !(held(me, 'sign') && held(me, 'buy'))

  return (
    <RouteSheet
      kind="authority"
      id=""
      closeHref={settingsHref('people')}
      title={s('people.authorityTitle', { org })}
      description={s('people.authorityTitle', { org })}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="record" data-settings-sheet="authority" className="flex flex-col gap-4">
        {refused ?? (!mayGrant ? (
          <p className="m-0 text-body" data-sheet-nothing="">
            {labels.nothing}
          </p>
        ) : null)}
        <KeyValueList
          items={[
            { label: s('people.signsFor', { org }), value: names(holders.sign) },
            { label: s('people.buysFor', { org }), value: names(holders.buy) },
          ]}
        />
        {solo && me ? (
          soloMissing && mayGrant ? (
            <AuthorityControl
              locale={locale}
              memberUserId={me.userId}
              authority="both"
              mode="grant"
              name={s('members.soloLineOff')}
              labels={await soloGrantLabels(locale, org, labels.refusal)}
              testId={`authority:${me.userId}:both`}
            />
          ) : null
        ) : (
          <AuthorityScope>
            {owners.map((seat) => {
              const line = readOnlyLine(seat)
              if (!mayGrant && line === null) return null
              return (
                <section key={seat.userId} data-authority-owner={seat.userId} className="flex flex-col">
                  <h3 className="mb-1">{seat.name}</h3>
                  {mayGrant ? (
                    AUTHORITY_GRANTS.map((g) => (
                      <AuthorityControl
                        key={`${g}:${held(seat, g) ? 'on' : 'off'}`}
                        locale={locale}
                        memberUserId={seat.userId}
                        authority={g}
                        mode={held(seat, g) ? 'revoke' : 'grant'}
                        name={s(`members.authority.${g}.name`)}
                        gloss={s(`members.authority.${g}.gloss`)}
                        state={state(seat, g)}
                        labels={controlLabels(seat, g)}
                        testId={`authority:${seat.userId}:${g}`}
                      />
                    ))
                  ) : (
                    <p className="m-0 text-footnote text-muted-foreground" data-authority-line="">
                      {line}
                    </p>
                  )}
                </section>
              )
            })}
          </AuthorityScope>
        )}
      </div>
    </RouteSheet>
  )
}
