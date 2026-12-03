/* <SignedDocuments> — every document this organisation signed here, or is asked to sign
   (W4-L2, 26 Sep 2026; w4-settings-front.md §4.8; BUILD-SPEC §3.5 "Wave 4 moves it to Settings ›
   Agreements").

   MOVED, not redrawn: the body of the Market's documents sheet (`/market?sheet=documents`,
   W2-L5), which the closing commit retires into Settings › Agreements › All signed documents.
   Three columns — Document · Signed (in words: "Waiting for you", "Waiting for the other side",
   "Signed") · Date — the rows waiting for the reader first, each with one outline "Read and sign"
   that OPENS THE DOCUMENT'S PAGE: a signature is given there, after the bytes, never from a list.
   "Download (CSV)" carries the same rows with their ids and hashes, where ids and hashes belong.
   A document another organisation holds (an envelope naming this person over bytes it cannot
   read) is listed by its name and cannot be opened here.

   Every row is listed — none behind a "Show all": the source declarations are kept eight years
   and every one of them must stay reachable (plan §8). Read by the Agreements readers only
   (ADR-0012, V31: FinOps signs nothing and trades nothing, so it no longer reads this list).
   Server component; the rows are the reader's own session's (`inboxOf`). */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { Stamp } from '@/components/figure/stamp'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import type { InboxRow } from '@/lib/queries/market-seller/documents'
import { routes, withQuery } from '@/lib/routes'
import { documentKindLabel } from '@/lib/ui/labels'

/** The reader's own part is still open on this envelope. */
export function waitsOnMe(r: InboxRow): boolean {
  return r.myRole !== null && !r.iHaveSigned && r.envelopeState !== 'declined'
}

type SignedWord = 'waitingYou' | 'waitingOther' | 'signed' | 'declined' | 'onFile'

/** "Signed", in words, from the envelope as this reader sees it. */
export function signedWord(r: InboxRow): SignedWord {
  if (r.envelopeState === 'declined') return 'declined'
  if (waitsOnMe(r)) return 'waitingYou'
  if (r.envelopeState === 'countersigned') return 'signed'
  if (r.envelopeId === null) return r.acknowledgement ? 'signed' : 'onFile'
  return r.iHaveSigned || r.myRole === null ? 'waitingOther' : 'signed'
}

/** The rows waiting for the reader first, then newest first. */
export function orderDocuments(rows: readonly InboxRow[]): InboxRow[] {
  return [...rows].sort((a, b) => {
    const wa = waitsOnMe(a)
    const wb = waitsOnMe(b)
    if (wa !== wb) return wa ? -1 : 1
    return a.uploadedAt < b.uploadedAt ? 1 : a.uploadedAt > b.uploadedAt ? -1 : 0
  })
}

export async function SignedDocuments({ rows, maySign, locale }: { rows: readonly InboxRow[]; maySign: boolean; locale: Locale }) {
  const [x, c, root] = await Promise.all([
    getTranslations({ locale, namespace: 'transfers' }),
    getTranslations({ locale, namespace: 'common' }),
    getTranslations({ locale }),
  ])
  if (rows.length === 0) return <EmptyState sentence={x('documents.empty')} />
  const ordered = orderDocuments(rows)
  /* The kind's gloss, or its words when it has none (Round 3 · Drinking water): the one
     helper every surface that shows a `core.document.kind` reads, so a kind written by a new
     action never shows as `buyer_order` here and never throws. */
  const docName = (r: InboxRow) => documentKindLabel(root, r.acknowledgement ? 'acknowledgement' : r.kind)
  const csv = `/${locale}${withQuery(routes.market.export, { tab: 'documents' })}`

  return (
    <div className="flex flex-col gap-3" data-signed-documents="">
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{x('documents.col.document')}</TableHead>
              <TableHead>{x('documents.col.signed')}</TableHead>
              <TableHead className="text-right">{x('documents.col.date')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ordered.map((r, i) => {
              const name = docName(r)
              const word = signedWord(r)
              const mine = word === 'waitingYou'
              return (
                <TableRow key={`${r.documentId ?? '-'}:${r.envelopeId ?? '-'}:${r.rawKind}:${i}`} data-document-row={r.documentId ?? ''} data-waiting={mine ? 'me' : undefined}>
                  <TableCell className="max-w-[18rem] truncate">
                    {r.documentId ? (
                      <InlineLink href={routes.market.document(r.documentId)} arrow={false} data-testid={`document-${r.documentId}`}>
                        {name}
                      </InlineLink>
                    ) : (
                      <span title={r.title ?? undefined}>{name}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {mine && r.documentId && maySign ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{x(`documents.state.${word}`)}</span>
                        <Button asChild variant="outline" size="sm">
                          <Link href={routes.market.document(r.documentId)} data-read-and-sign={r.documentId}>
                            {c('work.action.readAndSign')}
                          </Link>
                        </Button>
                      </span>
                    ) : (
                      <span className={mine ? undefined : 'text-muted-foreground'}>{x(`documents.state.${word}`)}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap text-muted-foreground">{r.uploadedAt ? <Stamp iso={r.uploadedAt} mode="date" /> : '—'}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="m-0 text-footnote">
        <InlineLink href={csv} native arrow="↓" data-documents-csv="">
          {x('documents.download')}
        </InlineLink>
      </p>
    </div>
  )
}
