/* Connections › "Connect a billing source" — `?section=connections&sheet=connect[&provider=<p>]`
   (W4-L2, 26 Sep 2026; w4-settings-front.md §2.4, §4.6; DESIGN-DIRECTION T4).

   Replaces /register/sources/new. A flow of two steps under one line of words (the house inline
   tracker, `Stepper variant="inline"`):

     1. Provider — "Which provider?" as a list of provider NAMES, never an importer id; the chosen
        one is the solid selection fill. Each is a link (`&provider=<p>`), so the step works with
        JavaScript off. Under it, "Upload a billing export instead" opens the upload sheet.
     2. Scope and credential — the two facts a reader needs to create the key (what credential,
        what scope), the full scoping instructions one step away in a fold, then <ConnectForm>
        for that provider: the verdict is the product, and a write-capable key is refused with the
        narrower read-only role named.

   The custody hint (plan §8: "one hint in the Connect and Add-account sheets") is the sheet's
   first line: a read-only billing key; an inference key is refused and never stored.

   Searched (A4 §10): #22082 "Integrations 02" — a bordered card per row, favicons fetched from a
   third party (rule 8), an emerald badge — rejected; the list is plain rows over the house list's
   hairlines. Opens for `register.source.connect`; under impersonation the refusal and its audit
   row stand where the form would be. From Home (`from=home`) a connected source returns there. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { Stepper } from '@/components/app/stepper'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { ConnectForm } from '@/components/register/connect-form'
import { loadRegister } from '@/components/register/frame'
import { commonLabels, returnHomeHref, type SettingsSectionProps } from '@/components/settings/section-kit'
import { PROVIDER_ADAPTERS, READ_ONLY_SCOPES, type ConnectedProvider } from '@/adapters/shared/providers'
import { Link } from '@/i18n/navigation'
import { withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

const PROVIDERS = Object.keys(PROVIDER_ADAPTERS) as ConnectedProvider[]

export async function ConnectSheet({ locale, session, can, query }: SettingsSectionProps) {
  const [s, t, c, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'common' }),
    commonLabels(locale),
  ])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'register.source.connect',
    action: 'register.source.connect',
    resource: settingsHref('connections', { sheet: 'connect' }),
    labels: labels.refusal,
  })
  if (!can('register.source.connect') && !refused) return null

  const from = query.from === 'home' ? 'home' : undefined
  const base = settingsHref('connections', { sheet: 'connect', from })
  const provider = PROVIDERS.find((p) => p === query.provider) ?? null
  const hrefOf = (p: ConnectedProvider) => withQuery(base, { provider: p })
  const steps = [
    { key: 'provider', label: t('connect.step.provider'), href: base },
    { key: 'scope', label: t('connect.step.scope'), href: provider ? hrefOf(provider) : base },
  ]
  const page = await loadRegister(locale)

  return (
    <RouteSheet
      kind="connect"
      id=""
      closeHref={settingsHref('connections')}
      title={s('connections.connectTitle')}
      description={s('connections.connectTitle')}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="connect" className="flex flex-col gap-4">
        <p className="m-0 text-footnote text-muted-foreground" data-custody-hint="">
          {s('connections.keyHint')}
        </p>
        {refused ?? (
          <Stepper
            variant="inline"
            steps={steps}
            current={provider ? 'scope' : 'provider'}
            completed={new Set(provider ? ['provider'] : [])}
            labels={{ step: c.raw('stepper.step') as string, of: c.raw('stepper.of') as string, completed: c('stepper.completed'), current: c('stepper.current'), upcoming: c('stepper.upcoming') }}
          >
            {provider === null ? (
              <fieldset className="m-0 border-0 p-0" data-connect-providers="">
                <legend className="mb-2 text-body font-medium">{s('connections.whichProvider')}</legend>
                <ul className="m-0 list-none overflow-hidden rounded-lg border border-border p-0">
                  {PROVIDERS.map((p) => (
                    <li key={p} className="border-b border-border last:border-b-0">
                      <Link
                        href={hrefOf(p)}
                        scroll={false}
                        data-provider-option={p}
                        className="plain flex min-h-11 items-center px-4 text-body transition-colors hover:bg-muted"
                      >
                        {t(`connect.provider.${p}.name`)}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 mb-0 text-footnote">
                  <InlineLink href={settingsHref('connections', { sheet: 'upload', from })}>{s('connections.uploadInstead')}</InlineLink>
                </p>
              </fieldset>
            ) : (
              <div className="flex flex-col gap-4" data-provider-instructions={provider}>
                <p className="m-0 text-body font-medium" data-provider-chosen={provider}>
                  {t(`connect.provider.${provider}.name`)}
                </p>
                <KeyValueList
                  items={[
                    { label: t('connect.auth'), value: t(`connect.provider.${provider}.auth`) },
                    { label: t('connect.scope'), value: t(`connect.provider.${provider}.scope`), description: t('connect.instructionsNote') },
                  ]}
                />
                <Fold name="instructions" summary={t('connect.instructions')}>
                  <ol className="m-0 pl-5 text-footnote">
                    {(['s1', 's2', 's3'] as const).map((st) => (
                      <li key={st} className="mb-1">
                        {t(`connect.provider.${provider}.${st}`)}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 mb-0 text-caption text-muted-foreground">
                    {t('connect.scopesProbed')}{' '}
                    <code data-scopes="" translate="no">
                      {READ_ONLY_SCOPES[provider].join(' · ')}
                    </code>
                  </p>
                  <p className="mt-1 mb-0 text-caption text-muted-foreground">{t(`connect.provider.${provider}.hides`)}</p>
                </Fold>
                {provider === 'google_vertex' ? <p className="m-0 rounded-md bg-muted px-3 py-2 text-footnote">{t('connect.gcpBackfill')}</p> : null}
                {provider === 'aws_bedrock' ? <p className="m-0 rounded-md bg-muted px-3 py-2 text-footnote">{t('sources.bedrockCard')}</p> : null}
                <ConnectForm
                  provider={provider}
                  locale={locale}
                  returnTo={returnHomeHref('connections', query)}
                  labels={{
                    externalAccountId: t('connect.externalAccountId'),
                    externalAccountIdHint: t(`connect.provider.${provider}.accountHint`),
                    displayName: t('connect.displayName'),
                    credential: t('connect.credential'),
                    credentialHint: t('connect.credentialHint'),
                    submit: t('connect.submit'),
                    submitting: t('connect.submitting'),
                    narrower: t('connect.narrower'),
                    notBackfilled: t('connect.notBackfilled'),
                    banner: page.banner,
                  }}
                />
              </div>
            )}
          </Stepper>
        )}
      </div>
    </RouteSheet>
  )
}
