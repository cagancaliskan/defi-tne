/* /provider/record — Provider › Your record (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.18;
   BUILD-SPEC-W3-7 §7.1 P41; V36 "Your record"). /provider/carve-outs retires into its first fold at W6-R
   (`/provider/record?open=carve-outs`, A6 §3.5).

   ONE QUESTION: WHAT HAVE WE AGREED TO, REFUSED AND DELIVERED? Four folds, each summary carrying its
   one-line state as the hint:

     Your record
     ▾ Standing carve-outs                               1 waits for your signature
         Google Vertex · all instruments                 (the terms, in full)
         Signing as Mark Ellis, Provider account owner, for Google.
         [ ] I have read this text.
         [█ Sign █]
     ▸ Refused in writing
     ▸ Failed deliveries                                 1 unresolved
     ▸ Offer ladder

   · STANDING CARVE-OUTS (open when a proposal waits for this seat's signature, or at `?open=carve-outs`):
     every proposal with its one chip (put to the provider · signed here, the desk has still to apply
     it · in force). A proposal that waits for THIS seat — an account owner, and not the person who
     proposed it (SEC-031's `signer_is_proposer`) — is the X1 legal act (<LegalAct>): its terms in
     full, "Signing as {name}, {role}, for {company}.", the tick, and "Sign" (filled, never disabled).
     The terms ARE the text the signature binds: `market.carve_out_terms` builds the signed document
     from exactly these fields (0803), and the page prints them — class, instrument, the per-quarter
     cap, whether proof of transfer stands as the consent record, and the note. "Propose" (the
     existing form, `provider.carve_out.write`) is a fold of its own at the foot. The proposal's own
     readiness question stays as the fold's first line.
   · REFUSED IN WRITING: how this provider has answered — consented, refused, the median days to
     consent with its 10th–90th percentile band and sample in words — and the classes it refuses in
     writing, by instrument and region.
   · FAILED DELIVERIES: each failure's reason, when, and whether it is resolved; the row opens the
     request (the transfer's id stays in `data-slice-id`, never on screen).
   · OFFER LADDER: the desk's rungs as a table — rung, ceiling, offered or declined. The band chart went
     (A6 §6.18): a staff record page carries no chart (plan rule 8).

   Every read is behind `requireProviderAccess` (P5-G#5): a refused seat reaches no query. A fold with
   nothing to say says so in one sentence. A hint is words ("1 waits for your signature", "1
   unresolved"), never a bare count — a <summary> carries no figure (components/app/fold.tsx) — and it
   is not drawn for a zero. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ProposeCarveOutForm, SignCarveOutForm } from '@/components/provider/carve-out-forms'
import { ProviderFrame, requireProviderAccess } from '@/components/provider/provider-frame'
import { providerRefusedSentences } from '@/components/provider/refused'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { LegalAct, signingAsLine } from '@/components/app/legal-act'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { Link } from '@/i18n/navigation'
import { activeTenant } from '@/lib/auth/session'
import { seatCan } from '@/lib/auth/access'
import { count } from '@/lib/fmt/fmt-v0'
import { carveOutsPage, type CarveOutProposal } from '@/lib/queries/provider/carve-outs'
import { providerRecord } from '@/lib/queries/provider/record'
import { routes } from '@/lib/routes'
import { regionLabel } from '@/lib/ui/labels'

type Search = Record<string, string | string[] | undefined>

/** proposed → signed → applied: where a proposal stands, as its one chip. */
function standing(p: CarveOutProposal): { code: 'proposed' | 'signed' | 'applied'; tone: 'progress' | 'action' | 'done' } {
  return p.appliedAt ? { code: 'applied', tone: 'done' } : p.signedAt ? { code: 'signed', tone: 'progress' } : { code: 'proposed', tone: 'progress' }
}

export default async function ProviderRecordPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('provider')
  const c = await getTranslations('common')
  const m = await getTranslations('market-common')
  // The ROOT translator: regionLabel reads full paths (lib/ui/labels.ts).
  const root = await getTranslations()
  const access = await requireProviderAccess(routes.provider.record)
  const [r, page] = access.status === 'ok' ? await Promise.all([providerRecord(access.session), carveOutsPage(access.session)]) : [null, null]

  /* `provider.carve_out.write` is `account_owner`'s alone (PERMS), and both carve-out actions refuse
     any other role: a provider engineer or viewer reads the proposals and is offered neither form. */
  const mayWrite = access.status === 'ok' ? (await seatCan())('provider.carve_out.write') : false
  const tenant = access.status === 'ok' ? activeTenant(access.session) : null
  const signingAs = access.status === 'ok' && tenant ? await signingAsLine(access.session, tenant) : ''

  /** The instrument's name; a code with no name yet shows as itself. */
  const instrumentName = (code: string) => (m.has(`instrument.${code}` as never) ? m(`instrument.${code}` as never) : code)
  const days = (v: number | null) => <Rate v={v === null ? null : String(v)} unit="days" decimals={0} />

  const formLabels = {
    refusalLabel: c('refusal.label'),
    refusalRule: c('refusal.rule'),
    refusalAudited: c('refusal.audited'),
    fallback: t('shared.genericError'),
    refusedFallback: t('shared.refusedFallback'),
    // The sentence for each refusal code, by code — never the operation's detail (./refused.ts).
    refused: await providerRefusedSentences(),
    done: t('shared.done'),
    invalidHint: t('shared.invalidHint'),
    submitting: t('shared.submitting'),
    remedy: { label: t('shared.remedyRecord'), href: routes.provider.record },
  }
  const act = { tick: root('market-buyer.buy.act.tick'), tickFirst: c('sign.tickFirst') }

  const proposals = page?.proposals ?? []
  /** A proposal waits for this seat's signature: unsigned, this seat may sign, and did not propose it. */
  const waitsForYou = (p: CarveOutProposal) => !p.signedAt && mayWrite && !p.proposedByYou
  const toSign = proposals.filter(waitsForYou).length
  const open = typeof sp.open === 'string' ? sp.open : null

  /** The terms the signature binds, in words (the text of the legal act). */
  const terms = (p: CarveOutProposal): string =>
    [
      `${t('carveOuts.class')}: ${p.class}`,
      `${t('carveOuts.instrument')}: ${p.instrument ? instrumentName(p.instrument) : t('carveOuts.instrumentAny')}`,
      p.evidencePackAsConsentRecord ? t('carveOuts.evidencePackAsConsentRecord') : null,
      p.note ? `${t('carveOuts.note')}: ${p.note}` : null,
    ]
      .filter((x): x is string => x !== null)
      .join('. ')
  const cap = (p: CarveOutProposal): ReactNode =>
    p.capPerQuarter && (p.capCurrency === 'USD' || p.capCurrency === 'TRY') ? <Money v={p.capPerQuarter} currency={p.capCurrency} decimals={0} /> : null

  const unresolved = r ? r.failedExecutions.filter((f) => f.resolvedAt === null).length : 0
  const ladder = r?.offerLadder ?? []
  const refusedClasses = (r?.refusedInWriting ?? []).filter((row) => row.refusedClasses.length > 0)

  return (
    <ProviderFrame access={access} locale={locale} current={routes.provider.record} title={t('record.title')}>
      {!r || !r.providerKind || !page ? (
        <EmptyState sentence={t('carveOuts.noAuthority')} />
      ) : (
        <div className="flex flex-col divide-y border-y [&>details]:py-3" data-template="table" data-provider-record="">
          <Fold
            name="carve-outs"
            summary={t('record.fold.carveOuts')}
            hint={toSign > 0 ? t('record.hint.toSign', { count: count(toSign) }) : undefined}
            open={toSign > 0 || open === 'carve-outs'}
          >
            <div className="flex flex-col gap-4 pb-2">
              <KeyValueList
                bordered={false}
                items={[
                  {
                    label: t('carveOuts.progress.title'),
                    value: (
                      <StateChip
                        code={page.progress.ready ? 'ready' : 'not_ready'}
                        gloss={t(`states.carveOutReadiness.${page.progress.ready ? 'ready' : 'not_ready'}` as never)}
                        tone={page.progress.ready ? 'done' : 'progress'}
                      />
                    ),
                  },
                ]}
              />
              {proposals.length === 0 ? <p className="m-0 text-footnote text-muted-foreground">{t('carveOuts.empty')}</p> : null}
              {proposals.map((p) => {
                const s = standing(p)
                const name = `${p.class} · ${p.instrument ? instrumentName(p.instrument) : t('carveOuts.instrumentAny')}`
                if (waitsForYou(p)) {
                  return (
                    <LegalAct key={p.id} act="carve_out" title={name} body={terms(p)} signingAs={signingAs}>
                      {cap(p) ? (
                        <p className="m-0 text-footnote">
                          {t('carveOuts.capPerQuarter')}: {cap(p)}
                        </p>
                      ) : null}
                      <SignCarveOutForm proposalId={p.id} act={act} labels={{ ...formLabels, sign: t('carveOuts.sign') }} />
                    </LegalAct>
                  )
                }
                const last = p.appliedAt ?? p.signedAt ?? p.proposedAt
                return (
                  <div key={p.id} data-carve-out={p.id} data-instrument={p.instrument ?? undefined} className="flex flex-col gap-1 border-b border-border pb-3 text-footnote last:border-b-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium">{name}</span>
                      <StateChip code={s.code} gloss={t(`states.carveOutStatus.${s.code}` as never)} tone={s.tone} />
                      {last ? <Stamp iso={last} mode="date" className="ml-auto text-caption text-muted-foreground" /> : null}
                    </div>
                    <p className="m-0 text-muted-foreground">
                      {terms(p)}
                      {cap(p) ? (
                        <>
                          {' · '}
                          {t('carveOuts.capPerQuarter')}: {cap(p)}
                        </>
                      ) : null}
                    </p>
                    {!p.signedAt && p.proposedByYou && mayWrite ? <p className="m-0 text-muted-foreground">{t('shared.refused.signer_is_proposer')}</p> : null}
                  </div>
                )
              })}
              {mayWrite ? (
                <Fold name="propose" summary={t('carveOuts.propose')}>
                  <ProposeCarveOutForm
                    labels={{
                      ...formLabels,
                      propose: t('carveOuts.propose'),
                      class: t('carveOuts.class'),
                      instrument: t('carveOuts.instrument'),
                      instrumentAny: t('carveOuts.instrumentAny'),
                      capPerQuarter: t('carveOuts.capPerQuarter'),
                      capCurrency: t('carveOuts.capCurrency'),
                      evidencePackAsConsentRecord: t('carveOuts.evidencePackAsConsentRecord'),
                      note: t('carveOuts.note'),
                    }}
                  />
                </Fold>
              ) : null}
            </div>
          </Fold>

          <Fold name="refused" summary={t('record.fold.refused')} open={open === 'refused'}>
            <div className="flex flex-col gap-4 pb-2">
              {/* `median`, `p10` and `p90` are null when n = 0 — <Rate> renders the em dash for null.
                  Never a zero: no answered request is not "nought days to consent". */}
              <KeyValueList
                bordered={false}
                items={[
                  { label: t('record.kpiConsented'), value: <Rate v={String(r.consentedCount)} unit="count" decimals={0} /> },
                  { label: t('record.kpiRefused'), value: <Rate v={String(r.refusedCount)} unit="count" decimals={0} /> },
                  {
                    label: t('record.kpiMedian'),
                    value: days(r.daysToConsent.median),
                    description: (
                      <>
                        {t('record.percentile', { p: count(10) })} {days(r.daysToConsent.p10)} · {t('record.percentile', { p: count(90) })} {days(r.daysToConsent.p90)} ·{' '}
                        {t('record.sample')} <Rate v={String(r.daysToConsent.n)} unit="count" decimals={0} />
                      </>
                    ),
                  },
                ]}
              />
              {refusedClasses.length === 0 ? (
                <p className="m-0 text-footnote text-muted-foreground">{t('record.noRefusedClasses')}</p>
              ) : (
                <KeyValueList
                  bordered={false}
                  items={refusedClasses.map((row) => ({
                    label: (
                      <span data-instrument={row.instrument} data-region={row.region}>
                        {instrumentName(row.instrument)} · {regionLabel(root, row.region)}
                      </span>
                    ),
                    value: `${t('record.refusedInWriting')}: ${row.refusedClasses.join(', ')}`,
                  }))}
                />
              )}
            </div>
          </Fold>

          <Fold name="failed" summary={t('record.fold.failed')} hint={unresolved > 0 ? `${count(unresolved)} ${t('record.unresolved')}` : undefined} open={open === 'failed'}>
            <div className="pb-2">
              {r.failedExecutions.length === 0 ? (
                <p className="m-0 text-footnote text-muted-foreground">{t('record.noFailedExecutions')}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0 text-footnote">
                  {r.failedExecutions.map((f) => (
                    <li key={f.sliceId} data-slice-id={f.sliceId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 last:border-b-0">
                      <Link href={routes.provider.sheet('request', f.sliceId)} className="plain min-w-0 rounded-sm font-medium text-foreground transition-colors hover:bg-muted">
                        {f.reason ?? t('record.reasonNotRecorded')}
                      </Link>
                      {f.resolvedAt ? <StateChip code="resolved" gloss={t('record.resolvedAt')} tone="done" /> : <StateChip code="unresolved" gloss={t('record.unresolved')} tone="progress" />}
                      {f.breachedAt ? <Stamp iso={f.breachedAt} mode="date" className="ml-auto text-caption text-muted-foreground" /> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Fold>

          <Fold name="ladder" summary={t('record.fold.ladder')} open={open === 'ladder'}>
            <div className="pb-2">
              {ladder.length === 0 ? (
                <p className="m-0 text-footnote text-muted-foreground">{t('record.noOfferLadder')}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0 text-footnote">
                  {ladder.map((o) => (
                    <li key={o.id} data-offer-ladder-rung="" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 last:border-b-0">
                      <span className="min-w-[6rem]">
                        {t('record.rung')} <Rate v={String(o.rung)} unit="count" decimals={0} />
                      </span>
                      <span className="min-w-[8rem] tabular-nums">{o.ceilingUsd ? <Money v={o.ceilingUsd} currency="USD" decimals={0} /> : '—'}</span>
                      <span className="text-muted-foreground">
                        {o.declinedAt ? (
                          <>
                            {t('record.declined')} <Stamp iso={o.declinedAt} mode="date" />
                          </>
                        ) : o.offeredAt ? (
                          <>
                            {t('record.offered')} <Stamp iso={o.offeredAt} mode="date" />
                          </>
                        ) : (
                          t('record.notOffered')
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Fold>
        </div>
      )}
    </ProviderFrame>
  )
}
