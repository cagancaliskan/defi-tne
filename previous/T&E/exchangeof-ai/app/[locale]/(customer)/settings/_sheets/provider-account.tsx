/* Connections › "Add an account" — `?section=connections&sheet=provider-account` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.6; DESIGN-DIRECTION T4).

   Replaces /onboarding/providers: where what the organisation buys is delivered. The custody hint
   is the first line (no key is ever pasted here). Then the accounts already on file, each with its
   one "Remove…" behind a confirmation (a transfer is provisioned into one of these, so removing
   the last leaves a purchase nowhere to go — the consequence says so; the row is revoked, never
   erased), for a seat that holds `register.source.revoke`. Then <ProviderAccountForm> unchanged.

   Opens for `register.source.connect`; under impersonation the refusal and its audit row stand
   where the form would be. From Home (`provider_account`, `from=home`), once an account is on file
   the sheet sends the reader back to Home with `done=provider_account`. */
import { getTranslations } from 'next-intl/server'

import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { ProviderAccountForm, RemoveProviderAccountButton } from '@/components/auth/onboarding-forms'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { PROVIDER_KIND } from '@/domain/enums'
import { redirect } from '@/i18n/navigation'
import { providerAccountsOf } from '@/lib/queries/auth/onboarding'
import { settingsHref } from '@/lib/settings/sections'

export async function ProviderAccountSheet({ locale, session, tenant, can, query }: SettingsSectionProps) {
  const [s, o, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'onboarding' }), commonLabels(locale)])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'register.source.connect',
    action: 'onboarding.provider_account.add',
    resource: settingsHref('connections', { sheet: 'provider-account' }),
    labels: labels.refusal,
  })
  if (!can('register.source.connect') && !refused) return null

  const accounts = await providerAccountsOf(tenant.tenantId)
  const home = returnHomeHref('connections', query)
  if (home && accounts.length > 0) redirect({ href: home, locale })

  const names = o.raw('providers.kinds') as Record<string, string>
  const mayRevoke = can('register.source.revoke')

  return (
    <RouteSheet
      kind="provider-account"
      id=""
      closeHref={settingsHref('connections')}
      title={o('providers.add')}
      description={s('connections.providerAccountsWhy')}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="provider-account" className="flex flex-col gap-4">
        <p className="m-0 text-footnote text-muted-foreground" data-custody-hint="">
          {s('connections.keyHint')}
        </p>
        {accounts.length > 0 ? (
          <ul className="m-0 list-none overflow-hidden rounded-lg border border-border p-0" data-provider-accounts="">
            {accounts.map((acc) => (
              <li key={acc.id} data-provider-account={acc.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-col">
                  <span className="text-body font-medium" data-code={acc.provider}>
                    {names[acc.provider] ?? acc.provider} · {acc.displayName}
                  </span>
                  <span className="text-footnote text-muted-foreground">{acc.verifiedAt ? o('providers.verified') : o('providers.unverified')}</span>
                </span>
                {mayRevoke && !refused ? (
                  <RemoveProviderAccountButton
                    locale={locale}
                    accountId={acc.id}
                    labels={{
                      submit: o('providers.remove'),
                      submitting: o('shell.submitting'),
                      removed: o('providers.removed'),
                      fallback: o('shell.failed'),
                      confirm: {
                        title: o('providers.removeTitle'),
                        consequence: o('providers.removeConsequence'),
                        trigger: o('providers.remove'),
                        cancel: o('providers.removeCancel'),
                      },
                      refusal: labels.refusal,
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {refused ?? (
          <ProviderAccountForm
            locale={locale}
            providers={PROVIDER_KIND.map((p) => ({ value: p, label: names[p] ?? p }))}
            labels={{
              provider: o('providers.provider'),
              externalId: o('providers.externalId'),
              externalIdHint: o('providers.externalIdHint'),
              displayName: o('providers.displayName'),
              submit: o('providers.add'),
              submitting: o('shell.submitting'),
              added: o('shell.saved'),
              fallback: o('shell.failed'),
              refusal: labels.refusal,
            }}
          />
        )}
      </div>
    </RouteSheet>
  )
}
