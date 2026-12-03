/* One terms check, as the checker reads it (Wave 5, W5-L3, 26 Sep 2026; BUILD-SPEC-W3-7 N-9, V5,
   §4.1 `terms`; SECURITY-R2 SEC2-007, SEC2-022, TCD-2, TCD-4; DECISIONS-SPEC D8, J36).

     Terms check · Northwind Systems Inc
     Compare each term with the Order Form.                                    the next step
     Returned earlier: the amount differs, 12 Sep 2026.                        what was decided
                                                                               before (TCD-4)
     [ Open the Order Form ]                                                   the audited GET
     The money · The exits · Where and how it can be used                     EVERY verifiable
       Provider · Kind · Amount · Starts · Ends · Committed rate · …           term, cited (N-9)
     Party  Northwind Systems Inc
     [██ Confirm the terms ██]  [ Return… ]

   ONE LIST, THE VERIFIER'S, NARROWED TO WHAT IS CHECKED (0209; Round 3 · Stage 5 lane D). The
   rows are the provider, the kind and the two sell terms (`SELL_TERMS`: committed rate, model
   lock) of `VERIFIABLE_TERMS` (domain/register/terms.ts), drawn by W3's <TermsList> in its VERIFY
   mode — the same rows, in the same order, a customer's verifier reads (N-9: two lists are
   forbidden). The check compares those with the Order Form's rate and the party; the other terms
   may still be "Not entered yet" and are not listed. Each value, and where the Order Form says
   it — "No citation" in foreground when nothing is cited.

   The Order Form opens through the audited handler beside the terms page (TCD-2), never inline.
   Only an OPEN request is read (`termsCheckDetail` answers null otherwise, and audits the read). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { KeyValueList } from '@/components/app/key-value-list'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { TermsList, termLines, type TermLine, type TermSection, type TermsListWords } from '@/components/register/terms-list'
import { Button } from '@/components/ui/button'
import { SELL_TERMS, TERM_GROUP_LABEL, type ClauseRefLike, type TermGroup } from '@/domain/register/terms'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { count, date, type Currency } from '@/lib/fmt/fmt-v0'
import { termsCheckDetail, type CheckedTerm } from '@/lib/queries/compliance/terms-check'
import { RETURN_REASONS } from '@/lib/queries/register/terms-check'
import { routes } from '@/lib/routes'
import { dataClassLabel, instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import { sheetRefusalLabels } from './decision-labels'
import { TermsCheckDecision } from './terms-check-decision'

const cur = (c: string | null | undefined): Currency => (c === 'TRY' ? 'TRY' : 'USD')

export type TermsCheckView = {
  /** "Northwind Systems Inc" — the organisation the check is for. */
  org: string
  /** The commitment's own label. */
  commitment: string
  /** The next step, "Compare each term with the Order Form." */
  next: string
  /** Earlier decisions, the Order Form, every term and the party. */
  evidence: ReactNode
  /** Confirm the terms · Return… (null for a seat without the verb). */
  action: ReactNode | null
}

/** The check `id` for `session`, laid out for a sheet at `sheetUrl`; null when it is not open. */
export async function termsCheckView({ session, id, locale, sheetUrl, doneHref, mayDecide }: { session: AppSession; id: string; locale: Locale; sheetUrl: string; doneHref?: string; mayDecide: boolean }): Promise<TermsCheckView | null> {
  const d = await termsCheckDetail(session, id)
  if (!d) return null
  const [t, r, c, root] = await Promise.all([getTranslations('compliance'), getTranslations('register'), getTranslations('common'), getTranslations()])
  const dash = <span className="text-muted-foreground">—</span>
  const yes = r('form.tri.yes')
  const no = r('form.tri.no')
  const notStated = <span className="text-muted-foreground">{c('notStated')}</span>
  const byKey = new Map(d.terms.all.map((x) => [x.key as string, x]))

  const valueOf = (key: string): ReactNode => {
    const x: CheckedTerm | undefined = byKey.get(key)
    if (!x) return dash
    const v = x.value
    switch (x.kind) {
      case 'money':
        return typeof v === 'string' && v !== '' ? <Money v={v} currency={cur(x.currency)} /> : dash
      case 'rate':
        return typeof v === 'string' && v !== '' ? (
          <span>
            <Money v={v} currency={cur(x.currency)} />
            {x.unit ? <span className="text-muted-foreground"> {x.unit}</span> : null}
          </span>
        ) : (
          dash
        )
      case 'date':
        return typeof v === 'string' && v !== '' ? <Stamp iso={v} mode="dateOnly" /> : dash
      case 'choice': {
        if (typeof v !== 'string' || v === '') return dash
        if (v === 'unknown') return notStated
        const ns = key === 'rollover' ? 'rollover' : key === 'overage_rate_basis' ? 'overage' : 'structure'
        return (
          <span data-code={v} className="inline-block first-letter:uppercase">
            {r(`enum.${ns}.${v}` as never)}
          </span>
        )
      }
      case 'tri':
      case 'flag':
        return v === true ? yes : v === false ? no : notStated
      case 'models':
        return v === true ? <span>{[yes, ...(x.models ?? [])].join(' · ')}</span> : v === false ? no : notStated
      case 'derived':
        return typeof v === 'string' && v !== '' ? <span data-code={v}>{instrumentLabel(root, v)}</span> : dash
      default:
        if (typeof v !== 'string' || v === '') return dash
        if (key === 'region') return <span data-code={v}>{regionLabel(root, v)}</span>
        if (key === 'data_class') return <span data-code={v}>{dataClassLabel(root, v)}</span>
        return v
    }
  }

  const pending = d.terms.all.filter((x) => x.pending).map((x) => x.key as string)
  const clauseRefs: Record<string, ClauseRefLike> = Object.fromEntries(d.terms.all.filter((x) => x.clause !== null).map((x) => [x.key as string, x.clause]))
  const words: TermsListWords = {
    notEntered: r('terms.notEntered'),
    noCitation: r('terms.noCitation'),
    silent: r('detail.clauseSilent'),
    unstated: r('detail.clauseUnstated'),
    citation: (page, quote) => (page === null ? `“${quote}”` : r('terms.citation', { page: count(page), quote })),
  }
  const basics: TermLine[] = [
    { key: null, label: r('terms.provider'), value: <span data-code={d.terms.provider}>{providerLabel(root, d.terms.provider)}</span>, state: 'basic', hasValue: true },
    { key: null, label: r('terms.kind'), value: <span data-code={d.terms.kind} className="inline-block first-letter:uppercase">{r(`enum.kind.${d.terms.kind}` as never)}</span>, state: 'basic', hasValue: true },
  ]
  const section = (group: TermGroup): TermSection => {
    const lines = termLines({
      group,
      pending,
      clauseRefs,
      label: (term) => root(term.label as never),
      raw: (key) => byKey.get(key)?.value ?? null,
      value: valueOf,
      note: (key) => (key === 'instrument' ? r('terms.instrumentNote') : undefined),
    })
    // 0209: only the sell terms are compared, so only they are listed (with the basics).
    const checked = lines.filter((l) => l.key !== null && (SELL_TERMS as readonly string[]).includes(l.key))
    return { group, title: root(TERM_GROUP_LABEL[group] as never), lines: group === 'money' ? [...basics, ...checked] : checked }
  }

  // TCD-4: what was decided before on this commitment, so a returned request is never met blind.
  const earlier = d.decisions
    .filter((x) => x.state === 'returned' && x.decidedAt)
    .map((x) => {
      const reason = x.reason && (RETURN_REASONS as readonly string[]).includes(x.reason) ? t(`terms.reasons.${x.reason}` as never) : t('terms.reasons.other' as never)
      return { key: `${x.decidedAt}-${x.decidedBy ?? ''}`, text: t('terms.returnedBefore', { reason, when: date(x.decidedAt as string) }) }
    })

  const evidence = (
    <div className="flex flex-col gap-5" data-terms-check={d.requestId}>
      {earlier.length > 0 ? (
        <div className="flex flex-col gap-1" data-terms-earlier="">
          {earlier.map((e) => (
            <p key={e.key} className="m-0 text-footnote text-foreground">
              {e.text}
            </p>
          ))}
        </div>
      ) : null}
      <div>
        <Button asChild variant="outline" size="sm">
          <a href={`/${locale}${routes.compliance.termsOrderForm(d.requestId)}`} download data-order-form="">
            {t('terms.openOrderForm')}
          </a>
        </Button>
      </div>
      <TermsList sections={[section('money'), section('exits'), section('where')].filter((s) => s.lines.length > 0)} mode="verify" words={words} />
      <KeyValueList items={[{ label: t('terms.party'), value: <span data-terms-party="">{d.party}</span> }]} />
    </div>
  )

  let action: ReactNode | null = null
  if (mayDecide) {
    const labels = {
      ...(await sheetRefusalLabels(locale, sheetUrl)),
      confirm: t('terms.confirm'),
      return: t('terms.return'),
      returnTitle: t('terms.returnTitle'),
      returnConsequence: t('terms.returnConsequence'),
      returnSubmit: t('terms.returnSubmit'),
      cancel: t('terms.cancel'),
      reason: t('terms.reason'),
      reasons: RETURN_REASONS.map((v) => ({ value: v, label: t(`terms.reasons.${v}` as never) })),
      submitting: t('shared.submitting'),
      confirmed: t('terms.confirmed'),
      returned: t('terms.returned'),
    }
    action = <TermsCheckDecision requestId={d.requestId} labels={labels} doneHref={doneHref} />
  }

  return { org: d.orgName, commitment: d.commitmentLabel, next: t('terms.sentence'), evidence, action }
}
