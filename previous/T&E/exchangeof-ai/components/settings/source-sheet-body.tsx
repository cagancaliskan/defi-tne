/* <SourceSheetBody> — one billing source, as Settings › Connections opens it (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.6; DESIGN-DIRECTION T3).

   What /register/sources held below its table, one source at a time: the facts in words (its
   state, the account's last four characters, the last update, when its key is due for rotation),
   then everything else one step away in closed folds —

     · Updates — this source's last ten runs, newest first, each with its ten-check validation
       report behind its own disclosure (16 §5.3);
     · Refused keys — the credentials refused for this provider, prefix only (Invariant 1), and
       only when there is one: a fold with nothing in it is not drawn;
     · Details — the account identifier in full, the adapter and the scopes the probe returned,
       in their exact spelling, where they can be selected and quoted (rule 10);
     · More — "Disconnect…", the one act that ends the source: the key leaves the vault and
       updates stop at once, behind a confirmation that says so (`register.source.revoke`).

   The not-backfilled and invocation-logging notes stay the neutral notes they were. Numbers go
   through <Rate>; dates through <Stamp>. Server component; the Disconnect control is the house
   client <ActionButton>. */
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { ActionButton } from '@/components/register/action-button'
import type { BannerLabels } from '@/components/register/form'
import { ValidationReport } from '@/components/register/validation-report'
import { revokeSourceAction } from '@/lib/actions/register/sources'
import type { IngestRunRow, RefusalRow, SourceRow } from '@/lib/queries/register/sources'

export type SourceSheetLabels = {
  status: string
  statusWord: string
  account: string
  lastUpdate: string
  rotation: string
  /** "Key due in {days} days", filled. */
  keyDue: string
  updates: string
  runStatus: Readonly<Record<string, string>>
  rowsNew: string
  showReport: string
  report: { heading: string; pass: string; fail: string; hard: string; soft: string; names: Record<string, string> }
  refusedKeys: string
  refusalReason: Readonly<Record<string, string>>
  prefix: string
  details: string
  lastError: string
  adapter: string
  scopes: string
  more: string
  disconnect: string
  working: string
  confirm: { title: string; consequence: string; cancel: string; submit: string }
  gcpWarning: string | null
  bedrockCard: string | null
  banner: BannerLabels
}

export function SourceSheetBody({
  source,
  runs,
  refusals,
  mayRevoke,
  refused,
  locale,
  labels,
}: {
  source: SourceRow
  /** This source's runs, newest first (at most ten). */
  runs: readonly IngestRunRow[]
  /** Refused credentials for this source's provider. */
  refusals: readonly RefusalRow[]
  mayRevoke: boolean
  /** The impersonation refusal, drawn in the More fold where Disconnect would be. */
  refused?: ReactNode
  locale: 'en' | 'tr'
  labels: SourceSheetLabels
}) {
  const last4 = `…${source.externalAccountId.slice(-4)}`
  return (
    <div className="flex flex-col gap-4" data-source-sheet={source.id}>
      <KeyValueList
        items={[
          { label: labels.status, value: labels.statusWord },
          { label: labels.account, value: <span data-allow-digits="">{last4}</span> },
          { label: labels.lastUpdate, value: source.lastSuccessAt ? <Stamp iso={source.lastSuccessAt} mode="date" /> : '—' },
          ...(source.revokedAt === null && source.rotationDueInDays !== null ? [{ label: labels.rotation, value: labels.keyDue }] : []),
        ]}
      />
      {labels.gcpWarning ? (
        <p className="m-0 rounded-md bg-muted px-3 py-2 text-footnote" data-gcp-warning="">
          {labels.gcpWarning}
        </p>
      ) : null}
      {labels.bedrockCard ? (
        <p className="m-0 rounded-md bg-muted px-3 py-2 text-footnote" data-bedrock-card="">
          {labels.bedrockCard}
        </p>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        {runs.length > 0 ? (
          <Fold name="updates" summary={labels.updates}>
            <ul className="m-0 list-none p-0" data-source-runs="">
              {runs.map((r) => (
                <li key={r.id} className="border-b border-border py-2 text-footnote last:border-b-0">
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    {r.periodStart ? <Stamp iso={r.periodStart} mode="dateOnly" /> : <Stamp iso={r.startedAt} mode="date" />}
                    <span className="text-muted-foreground" data-code={r.status}>
                      {labels.runStatus[r.status] ?? r.status}
                    </span>
                    <span className="text-muted-foreground">
                      {labels.rowsNew} <Rate v={String(r.rowsNew)} unit="count" decimals={0} />
                    </span>
                  </span>
                  {r.validationReport.length > 0 ? (
                    <Fold name="checks" summary={labels.showReport} className="mt-1">
                      <ValidationReport checks={r.validationReport} labels={labels.report} />
                    </Fold>
                  ) : null}
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        {refusals.length > 0 ? (
          <Fold name="refused-keys" summary={labels.refusedKeys}>
            <ul className="m-0 list-none p-0" data-refusals="">
              {refusals.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                  <Stamp iso={r.at} mode="date" />
                  <span data-code={r.reason}>{labels.refusalReason[r.reason] ?? r.reason}</span>
                  <span className="text-muted-foreground">{labels.prefix}</span>
                  <code data-prefix="">{r.keyPrefixDetected ?? '—'}</code>
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        <Fold name="details" summary={labels.details}>
          <dl className="m-0 flex flex-col gap-2 text-caption">
            <div>
              <dt className="text-muted-foreground">{labels.account}</dt>
              <dd className="m-0">
                <code className="break-all" translate="no">
                  {source.externalAccountId}
                </code>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.adapter}</dt>
              <dd className="m-0">
                <code translate="no">{source.adapter}</code>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.scopes}</dt>
              <dd className="m-0 flex flex-wrap gap-x-3">
                {source.grantedScopes.map((sc) => (
                  <code key={sc} translate="no">
                    {sc}
                  </code>
                ))}
              </dd>
            </div>
            {source.lastErrorCode ? (
              <div>
                <dt className="text-muted-foreground">{labels.lastError}</dt>
                <dd className="m-0">
                  <code className="break-all" data-last-error="">
                    {source.lastErrorCode}
                  </code>
                </dd>
              </div>
            ) : null}
          </dl>
        </Fold>
        {refused && source.revokedAt === null ? (
          <Fold name="more" summary={labels.more}>
            {refused}
          </Fold>
        ) : mayRevoke && source.revokedAt === null ? (
          <Fold name="more" summary={labels.more}>
            <ActionButton
              action={revokeSourceAction}
              locale={locale}
              hidden={{ accountId: source.id }}
              label={labels.disconnect}
              pendingLabel={labels.working}
              banner={labels.banner}
              tone="critical"
              confirm={labels.confirm}
              refreshOnOk
            />
          </Fold>
        ) : null}
      </div>
    </div>
  )
}
