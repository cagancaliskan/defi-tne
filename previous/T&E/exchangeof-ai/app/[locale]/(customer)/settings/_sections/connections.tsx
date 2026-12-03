/* Settings › Connections (W4-L2, 26 Sep 2026; w4-settings-front.md §4.6).

   Replaces /register/sources, /register/sources/new, /register/sources/csv and
   /onboarding/providers. Two groups:

     · BILLING DATA — the sources, one table of four columns (Provider, Account, Last update,
       Status). Status shows only an exception: a source whose updates stopped or whose key was
       removed; a healthy row says nothing there. The row opens the source's sheet (updates,
       refused keys, the account in full, Disconnect…). [Connect a source] for a seat that may
       connect. The custody hint is one muted line under the table (plan §8), and the first line of
       the Connect and Add-account sheets.
     · SLACK NOTIFICATIONS (Round 4 · Part 3 · Stage A, the SEAMS lane, item 9; CONNECT LIST row 9) — whether the
       organisation's Slack incoming webhook is on file (never the URL: it is a secret, kept only in the secret store),
       and, for a seat that keeps the organisation's record (`settings.org.write`), a fold to save or replace it and a
       "Send a test message" that only queues (components/settings/slack-form.tsx).
     · PROVIDER ACCOUNTS — where what the organisation buys is delivered: one line per account,
       its provider and name, and whether its ownership is verified. [Add an account] for a seat
       that may connect; the Remove… sits in the Add-account sheet, beside each account. With none
       on file, a seat that cannot add one reads one line naming who can — only a seat that runs
       the organisation or buys for it (§3.2 footnote, `maySignOnSide`); everyone else reads
       nothing for it. A personal account whose texts are pending has Billing data only.

   Every row action is `outline sm`; the section column has no filled button. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { Relative } from '@/components/app/relative'
import { SettingsTable, type SettingsTableRow } from '@/components/settings/members-table'
import { SheetButton, TableGroup, commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { SettingsNote } from '@/components/settings/settings-row'
import { SlackTestForm, SlackWebhookForm, type SlackLabels } from '@/components/settings/slack-form'
import { clock } from '@/lib/clock'
import { listOf } from '@/lib/fmt/list'
import { providerAccountsOf } from '@/lib/queries/auth/onboarding'
import { listSources } from '@/lib/queries/register/sources'
import { slackWebhookOn } from '@/lib/queries/settings/slack'
import { holdersOf, seatNamesOf } from '@/lib/queries/work'
import { isSheetOf, mayReadSection, maySignOnSide, settingsHref } from '@/lib/settings/sections'
import { providerLabel } from '@/lib/ui/labels'
import { ConnectSheet } from '../_sheets/connect'
import { ProviderAccountSheet } from '../_sheets/provider-account'
import { SourceSheet } from '../_sheets/source'
import { UploadSheet } from '../_sheets/upload'

export async function ConnectionsSection(p: SettingsSectionProps) {
  const { locale, tenant, can, audience, query } = p
  // The backstop read rule, asked before the first query (tests/perimeter/settings-shape.test.ts).
  if (!mayReadSection(p.reads ?? can, 'connections')) return null
  const [s, t, o, root, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'register' }),
    getTranslations({ locale, namespace: 'onboarding' }),
    getTranslations({ locale }),
    commonLabels(locale),
  ])
  const canConnect = can('register.source.connect')
  const buySide = !(audience.personal && audience.textsPending)
  const canSlack = can('settings.org.write')
  const [sources, accounts, seats, slackOn] = await Promise.all([
    listSources(tenant),
    buySide ? providerAccountsOf(tenant.tenantId) : Promise.resolve([]),
    buySide && !canConnect ? seatNamesOf(tenant.tenantId) : Promise.resolve([]),
    slackWebhookOn(tenant.tenantId, tenant.userId),
  ])
  const now = clock().iso()

  const sheet = isSheetOf('connections', query.sheet) ? query.sheet : null
  const sheets = (
    <>
      {sheet === 'connect' ? <ConnectSheet {...p} /> : null}
      {sheet === 'upload' ? <UploadSheet {...p} /> : null}
      {sheet === 'source' && query.id ? <SourceSheet {...p} id={query.id} /> : null}
      {sheet === 'provider-account' && buySide ? <ProviderAccountSheet {...p} /> : null}
    </>
  )

  const sourceHref = (id: string) => settingsHref('connections', { sheet: 'source', id })
  /* Only an exception is drawn: a key that was removed, or updates that stopped. */
  const exception = (x: (typeof sources)[number]): string | null => (x.revokedAt ? t('sources.revoked') : x.ingestStale ? t('sources.stale') : null)
  const rows: SettingsTableRow[] = sources.map((x) => {
    const name = providerLabel(root, x.provider)
    const last4 = `…${x.externalAccountId.slice(-4)}`
    const when = x.lastSuccessAt ? <Relative iso={x.lastSuccessAt} now={now} labels={labels.relative} /> : '—'
    return {
      key: x.id,
      href: sourceHref(x.id),
      cells: {
        provider: (
          <span className="flex min-w-0 flex-col" data-code={x.provider}>
            <InlineLink href={sourceHref(x.id)} arrow={false} data-row-link="">
              {name}
            </InlineLink>
            <span className="truncate text-footnote text-muted-foreground">{x.displayName}</span>
          </span>
        ),
        account: <span data-allow-digits="">{last4}</span>,
        updated: when,
        status: exception(x) ? <span className="text-muted-foreground">{exception(x)}</span> : null,
      },
      mobile: {
        title: name,
        meta: (
          <>
            {/* The account's last four, an identifier and not a figure — marked as the cell marks it. */}
            <span data-allow-digits="">{last4}</span> · {when}
            {exception(x) ? <> · {exception(x)}</> : null}
          </>
        ),
      },
    }
  })

  const connectButton = canConnect ? <SheetButton href={settingsHref('connections', { sheet: 'connect' })}>{s('connections.connect')}</SheetButton> : null
  const addAccount = canConnect ? <SheetButton href={settingsHref('connections', { sheet: 'provider-account' })}>{s('connections.addAccount')}</SheetButton> : null
  const kinds = o.raw('providers.kinds') as Record<string, string>
  /* Who adds a provider account, by name, for the seat that cannot: the holders of the verb. */
  const adders = !canConnect && accounts.length === 0 && maySignOnSide(can, 'buy') ? holdersOf('register.source.connect', { seats, holders: { sign: [], buy: [] } }) : []

  const slackLabels: SlackLabels = {
    url: s('connections.slack.url'),
    urlHint: s('connections.slack.urlHint'),
    urlInvalid: s('connections.slack.urlInvalid'),
    save: s('connections.slack.save'),
    saving: s('connections.slack.saving'),
    saved: s('connections.slack.saved'),
    test: s('connections.slack.test'),
    testing: s('connections.slack.testing'),
    tested: s('connections.slack.tested'),
    testUnavailable: s('connections.slack.testUnavailable'),
    fallback: s('connections.slack.failed'),
    refusal: { label: labels.refusal.label, rule: labels.refusal.rule, audited: labels.refusal.audited },
  }

  return (
    <div data-settings-section="connections">
      <TableGroup name="billing-data" title={s('connections.billingData')} action={connectButton}>
        {sources.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              sentence={canConnect ? t('sources.empty') : `${t('sources.empty')} ${t('overview.emptyNeedsOwner')}`}
              action={canConnect ? { label: s('connections.connect'), href: settingsHref('connections', { sheet: 'connect' }) } : undefined}
            />
          </div>
        ) : (
          <div className="mt-3">
            <SettingsTable
              where="settings:connections:sources"
              regionLabel={s('connections.billingData')}
              columns={[
                { id: 'provider', header: t('col.provider'), clip: true },
                { id: 'account', header: t('col.account'), width: '7rem' },
                { id: 'updated', header: t('col.lastSuccess'), width: '9rem' },
                { id: 'status', header: t('col.status'), width: '14rem' },
              ]}
              rows={rows}
              labels={labels.table}
              selectedKey={sheet === 'source' ? query.id : undefined}
            />
          </div>
        )}
        <p className="mt-2 mb-0 text-caption text-muted-foreground" data-custody-hint="">
          {s('connections.keyHint')}
        </p>
      </TableGroup>

      <TableGroup name="slack" title={s('connections.slack.title')}>
        <p className="m-0 pt-2 text-footnote text-muted-foreground">{s('connections.slack.why')}</p>
        <p className="m-0 py-2 text-body" data-slack-webhook={slackOn === null ? 'unknown' : slackOn ? 'on' : 'off'}>
          {slackOn === null ? s('connections.slack.unknown') : slackOn ? s('connections.slack.on') : s('connections.slack.off')}
        </p>
        {canSlack ? (
          <div className="flex flex-col gap-3 border-t border-border py-2.5">
            {slackOn ? <SlackTestForm locale={locale} labels={slackLabels} /> : null}
            <Fold name="slack-webhook" summary={slackOn ? s('connections.slack.replace') : s('connections.slack.add')}>
              <div className="pt-3">
                <SlackWebhookForm locale={locale} labels={slackLabels} replace={slackOn === true} />
              </div>
            </Fold>
          </div>
        ) : null}
      </TableGroup>

      {buySide ? (
        <TableGroup name="provider-accounts" title={s('connections.providerAccounts')} action={addAccount}>
          <p className="m-0 pt-2 text-footnote text-muted-foreground">{s('connections.providerAccountsWhy')}</p>
          {accounts.length > 0 ? (
            <ul className="m-0 list-none p-0" data-provider-accounts="">
              {accounts.map((acc) => (
                <li key={acc.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-b border-border py-2 text-body last:border-b-0">
                  <span data-code={acc.provider}>
                    {kinds[acc.provider] ?? acc.provider} · {acc.displayName}
                  </span>
                  <span className="text-footnote text-muted-foreground">{acc.verifiedAt ? o('providers.verified') : o('providers.unverified')}</span>
                </li>
              ))}
            </ul>
          ) : adders.length > 0 ? (
            <SettingsNote name="provider-account-adders">{s('payments.addsThis', { names: listOf(adders, locale, 'disjunction') })}</SettingsNote>
          ) : null}
        </TableGroup>
      ) : null}
      {sheets}
    </div>
  )
}
