/* Reports › "Broker statement" — `/desk/reports?sheet=statement` (Round 3 · Stage 5, plan 3d).

   The desk lead's standing statement that T&E acts as broker, never as principal: the words, the
   one in force (who signed it, when, until when) or that none is, and one button for the desk lead.
   Every proof pack of a posted offer is sealed under the statement in force
   (lib/actions/desk/standing-statement.ts); Desk › Today links here when one is due. Another desk
   seat reads it and is told who signs it. Nothing else: no history table, no fold. */
import { getTranslations } from 'next-intl/server'

import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import { SignStatementForm } from '@/components/desk/statement-form'
import { Stamp } from '@/components/figure/stamp'
import { brokerStatementInForce } from '@/lib/actions/desk/standing-statement'
import { readAsDesk } from '@/lib/queries/desk/sql'
import { needOf } from '@/lib/queries/staff-reads'
import type { DeskPageSheetProps } from './types'

export async function StatementSheet({ p }: { p: DeskPageSheetProps }) {
  const [t, labels] = await Promise.all([getTranslations('desk'), sheetFormLabels()])
  const current = await readAsDesk(p.session, needOf('desk/transfer.deskTodayFacts'), (tx) => brokerStatementInForce(tx))
  const title = t('reports.statement.title')
  const lead = p.session.role === 'desk_lead'
  return (
    <DeskSheetFrame p={p} kind="statement" title={title} description={title}>
      <div data-template="flow" data-desk-sheet="statement" className="flex flex-col gap-4">
        <p className="m-0">{t('reports.statement.text')}</p>
        <p className="m-0 text-muted-foreground" data-statement={current ? 'in_force' : 'none'}>
          {current
            ? t.rich('reports.statement.inForce', {
                name: current.signedByName,
                date: () => <Stamp iso={current.signedAt} mode="date" />,
                until: () => <Stamp iso={current.validUntil} mode="date" />,
              })
            : t('reports.statement.none')}
        </p>
        {lead ? (
          <div className="flex flex-col gap-2">
            {current ? <p className="m-0 text-footnote text-muted-foreground">{t('reports.statement.renew')}</p> : null}
            <SignStatementForm labels={{ ...labels, sign: t('reports.statement.sign'), signing: t('reports.statement.signing') }} doneHref={`${p.selfHref}${p.selfHref.includes('?') ? '&' : '?'}done=1`} />
          </div>
        ) : (
          <p className="m-0 text-footnote text-muted-foreground">{t('reports.statement.onlyLead')}</p>
        )}
      </div>
    </DeskSheetFrame>
  )
}
