/* One provider — `/desk/providers?sheet=provider&id=<code>` (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §6.3; BUILD-SPEC-W3-7 V8, V10, V17). The desk's CRM record of a provider, read
   by the desk alone (`QUERY_READ` sheet=provider: `desk.read` — compliance never reads contacts).

     Microsoft Azure                                   [Never listed]      Previous  Next  ×
     People who can consent
       Selin Aydın · Azure PTU · Needs a second person
     [██ Add a person ██]
     Rules
       Azure PTU · West Europe — the provider answers case by case · the desk negotiates with both sides
       Operations changes these rules.
     [ Log an update ▾ ]
     ▸ Contacts   ▸ Carve-outs   ▸ Offer ladder

   It absorbs /desk/providers/[p]: the seven always-open panels became one list, the rules as lines,
   one "Log an update ▾" that opens ONE form at a time (`log=`, in the URL), and three closed folds.
   The providers bar chart is gone. A provider is a word: no dot, no icon (V8). The one filled button
   is "Add a person" (`desk.authority.write`), which opens the new-person sheet over People who can
   consent with this provider chosen. A code the desk has no record of reads the E0 sentence. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { CarveOutForm, NeverListForm, OfferLadderForm, PhaseExitForm, RecordContactForm } from '@/components/desk/admin-forms'
import { LogUpdateMenu } from '@/components/desk/log-update-menu'
import { SentenceCase } from '@/components/desk/sentence-case'
import { deskFieldLabels } from '@/components/desk/table-labels'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { can } from '@/lib/auth/access'
import { providerDetail } from '@/lib/queries/desk/providers'
import { authorities } from '@/lib/queries/desk/reference'
import { routes, withQuery } from '@/lib/routes'
import { instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

/** The five updates "Log an update ▾" offers, in its order. */
export const PROVIDER_LOGS = ['contact', 'never', 'exit', 'ladder', 'carve'] as const
export type ProviderLog = (typeof PROVIDER_LOGS)[number]

export async function ProviderSheet({ p, log }: { p: DeskPageSheetProps; log: ProviderLog | null }) {
  const [t, rt] = await Promise.all([getTranslations('desk'), getTranslations()])
  const code = p.id ?? ''
  const detail = code === '' ? null : await providerDetail(p.session, code)
  const name = detail ? providerLabel(rt, code) : t('providers.detailTitle')
  const title = <span data-code={detail ? code : undefined}>{name}</span>
  const status = detail?.neverListed ? <StateChip code="never_listed" gloss={t('providers.sheet.neverListed')} tone="refused" /> : undefined
  if (!detail) {
    return (
      <DeskSheetFrame p={p} kind="provider" title={title} status={status} description={t('providers.detailTitle')}>
        <div data-template="record" data-desk-sheet="provider">
          <EmptyState sentence={t('providers.notFound')} />
        </div>
      </DeskSheetFrame>
    )
  }

  const may = (v: Parameters<typeof can>[1]) => can(p.session, v)
  const [labels, fields, people] = await Promise.all([sheetFormLabels(), deskFieldLabels(), authorities(p.session)])
  const own = people.filter((a) => a.provider === code && a.active)
  const word = (group: string, value: string) => (t.has(`states.${group}.${value}` as never) ? t(`states.${group}.${value}` as never) : value)
  const scope = (instrument: string | null) => (instrument ? instrumentLabel(rt, instrument) : t('providers.people.allInstruments'))
  const logHref = (kind: ProviderLog | null) => withQuery(p.selfHref, { log: kind })
  const back = logHref(null)

  const addPerson = may('desk.authority.write') ? (
    <Button asChild className="self-start">
      <Link href={withQuery(routes.desk.providers, { view: 'people', sheet: 'new-person', provider: code })} scroll={false} className="plain" data-desk-action="new-person">
        {t('providers.people.add')}
      </Link>
    </Button>
  ) : null

  /* The one form "Log an update ▾" opened, if any; it closes itself once recorded. */
  let form = null
  if (may('desk.lead.write') && log !== null) {
    if (log === 'contact') form = <RecordContactForm provider={code} labels={{ ...labels, recordContact: t('providers.log.contact') }} fields={fields} doneHref={back} />
    if (log === 'never') {
      form = (
        <NeverListForm
          provider={code}
          neverListed={detail.neverListed}
          labels={{ ...labels, neverList: t('providers.log.neverList'), unNeverList: t('providers.unNeverList'), confirmTitle: t('confirm.neverListTitle'), confirmConsequence: t('confirm.neverListConsequence') }}
          fields={fields}
          doneHref={back}
        />
      )
    }
    if (log === 'exit') {
      form = (
        <div className="flex flex-col gap-2">
          <PhaseExitForm provider={code} leg="a_to_b" labels={{ ...labels, stageExit: t('providers.stageExit.a_to_b') }} fields={fields} doneHref={back} />
          <PhaseExitForm provider={code} leg="b_to_c" labels={{ ...labels, stageExit: t('providers.stageExit.b_to_c') }} fields={fields} doneHref={back} />
        </div>
      )
    }
    if (log === 'ladder') {
      form = (
        <OfferLadderForm
          provider={code}
          labels={{ ...labels, logRung: t('providers.logRung'), rungOffered: t('providers.rungOffered'), rungDeclined: t('providers.rungDeclined') }}
          fields={fields}
          doneHref={back}
        />
      )
    }
    if (log === 'carve') form = <CarveOutForm provider={code} labels={{ ...labels, addCarveOut: t('providers.log.carveOut') }} fields={fields} doneHref={back} />
  }
  const LOG_KEY: Record<ProviderLog, string> = {
    contact: 'providers.log.contact',
    never: 'providers.log.neverList',
    exit: 'providers.log.phaseExit',
    ladder: 'providers.log.ladder',
    carve: 'providers.log.carveOut',
  }

  return (
    <DeskSheetFrame p={p} kind="provider" title={title} status={status} description={t('providers.detailTitle')}>
      <div className="flex flex-col gap-5" data-template="record" data-desk-sheet="provider">
        <section className="flex flex-col gap-2" aria-labelledby="provider-people">
          <h3 id="provider-people" className="m-0 text-body font-medium">
            {t('providers.views.people')}
          </h3>
          {own.length === 0 ? (
            <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
              {t('today.row.noPerson', { provider: name })}
            </p>
          ) : (
            <ul className="m-0 list-none p-0 text-body" data-provider-people="">
              {own.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 border-b py-2 last:border-b-0">
                  <span className="font-medium">{a.personName}</span>
                  <span className="text-muted-foreground">· {scope(a.instrument)} ·</span>
                  <span className="text-muted-foreground" data-code={a.verifiedAt ? 'confirmed' : 'needs_second_person'}>
                    {a.verifiedAt ? t('providers.people.confirmed') : t('providers.people.needsSecond')}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {addPerson ?? (
            <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
              {rt('transfers.sheet.nothing')}
            </p>
          )}
        </section>

        {detail.instrumentRules.length > 0 ? (
          <section className="flex flex-col gap-1.5" aria-labelledby="provider-rules">
            <h3 id="provider-rules" className="m-0 text-body font-medium">
              {t('providers.sheet.rules')}
            </h3>
            <ul className="m-0 list-none p-0 text-body" data-provider-rules="">
              {detail.instrumentRules.map((r) => (
                <li key={r.id} className="py-1" data-rule={r.id}>
                  <span title={r.instrument}>{instrumentLabel(rt, r.instrument)}</span> · <span title={r.region}>{regionLabel(rt, r.region)}</span>
                  <span className="text-muted-foreground">
                    {' — '}
                    <span data-code={r.consentStatus}>{word('consentStatus', r.consentStatus)}</span> · <span data-code={r.priceMode}>{word('priceMode', r.priceMode)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="m-0 text-footnote text-muted-foreground">{t('providers.sheet.rulesNote')}</p>
          </section>
        ) : null}

        {may('desk.lead.write') ? (
          <section className="flex flex-col gap-3" data-provider-log={log ?? ''}>
            <LogUpdateMenu label={t('providers.sheet.logUpdate')} items={PROVIDER_LOGS.map((k) => ({ kind: k, label: t(LOG_KEY[k]), href: logHref(k) }))} />
            {form}
          </section>
        ) : null}

        <div className="flex flex-col divide-y border-t [&>details]:py-3">
          {detail.contacts.length > 0 ? (
            <Fold name="contacts" summary={<SentenceCase>{t('providers.contacts')}</SentenceCase>}>
              <ul className="m-0 list-none p-0 text-footnote">
                {detail.contacts.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b py-2 last:border-b-0">
                    <span className="font-medium text-foreground">{c.personName}</span>
                    <span className="text-muted-foreground">{c.role ?? '—'}</span>
                    <span className="ml-auto text-muted-foreground" title={t('providers.relationshipStrength')}>
                      <Rate v={String(c.relationshipStrength)} unit="count" decimals={0} />
                    </span>
                  </li>
                ))}
              </ul>
            </Fold>
          ) : null}
          {detail.carveOuts.length > 0 || detail.carveOutProposals.length > 0 ? (
            <Fold name="carve-outs" summary={<SentenceCase>{t('providers.carveOuts')}</SentenceCase>}>
              <ul className="m-0 list-none p-0 text-footnote">
                {detail.carveOuts.map((c) => (
                  <li key={`in-force:${c}`} className="border-b py-2 last:border-b-0">
                    {c}
                  </li>
                ))}
                {detail.carveOutProposals.map((cp) => {
                  const status = cp.appliedAt ? 'applied' : cp.signedAt ? 'signed' : 'proposed'
                  return (
                    <li key={cp.id} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-b-0">
                      <span>
                        {cp.class}
                        {cp.instrument ? <> · {instrumentLabel(rt, cp.instrument)}</> : null}
                      </span>
                      <StateChip code={status} gloss={t(`providers.carveOutStatus.${status}` as never)} tone={cp.appliedAt ? 'done' : 'progress'} />
                    </li>
                  )
                })}
              </ul>
            </Fold>
          ) : null}
          {detail.offerLadder.length > 0 ? (
            <Fold name="ladder" summary={<SentenceCase>{t('providers.offerLadder')}</SentenceCase>}>
              <ul className="m-0 list-none p-0 text-footnote">
                {detail.offerLadder.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 border-b py-2 last:border-b-0">
                    <span className="text-muted-foreground">
                      <SentenceCase>{t('providers.rung')}</SentenceCase> <Rate v={String(l.rung)} unit="count" decimals={0} />
                    </span>
                    <span>{l.offeredAt ? t('providers.rungOffered') : t('providers.rungDeclined')}</span>
                    {l.ceilingUsd ? <Money v={l.ceilingUsd} currency="USD" /> : null}
                    {l.offeredAt ?? l.declinedAt ? <Stamp iso={(l.offeredAt ?? l.declinedAt) as string} mode="date" className="ml-auto text-muted-foreground" /> : null}
                  </li>
                ))}
              </ul>
            </Fold>
          ) : null}
        </div>
      </div>
    </DeskSheetFrame>
  )
}
