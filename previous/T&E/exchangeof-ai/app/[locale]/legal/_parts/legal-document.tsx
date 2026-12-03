/* <LegalDocument> — one legal text on the method page's frame (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38).

   The method page's pattern, for the same reason: a public document needs no session and no row, but a
   signed-in reader should find their own menu around it, so the frame is <Shell> with `authedShellData` (a
   stranger gets the signed-out header the Shell draws on /method). A sticky contents rail beside the prose, one
   <Panel> per section (the header bar gives it rank), then two short panels: the other legal texts, and the way to
   ask a question. `data-template="document"` is the W7 template, as on /method (e2e/budgets.ts).

   SEARCHED 21st.dev before writing (CLAUDE.md, the catalog rule): no new UI is drawn. A legal text is prose in the
   house <Panel>, <PageHeader> and <InlineLink>; a catalog "legal page" or "policy" block would bring its own type
   scale, borders and accordions. Nothing is hand-written beyond the composition of the components /method uses.

   A PENDING section (counsel's) draws its title, a "Pending counsel" chip, one sentence saying it is not in force
   and one saying what it will cover. It states no rule. The chip is the stock secondary <Badge> (grey, no coloured
   edge) and is NOT a `[data-state-chip]`, which the document template budgets at zero. No `lede` is passed to
   <PageHeader>: the quiet pass allows page intros only on the pages it lists (tests/perimeter/quiet-pass.test.ts),
   so the one line of context under the title is `meta`, and says that pending sections are not final.

   `legalMetadata` (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts) is each page's `generateMetadata`:
   the document's title, its one-line description (`legal.meta.<kind>`, beside the documents, never inside one —
   tests/unit/legal/legal-pages.test.ts holds each document's keys to its sections), the canonical and hreflang set,
   robots from the one switch. The texts themselves are counsel's and are not touched. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { PageHeader } from '@/components/app/page-header'
import { Panel } from '@/components/app/panel'
import { Shell } from '@/components/app/shell'
import { Badge } from '@/components/ui/badge'
import type { Locale } from '@/i18n/routing'
import { getSession } from '@/lib/auth/session'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

import { isPending, LEGAL_KINDS, LEGAL_SECTIONS, type LegalKind } from './sections'

/** One legal page's metadata: its title and description in the page's locale, its canonical, robots from the switch. */
export async function legalMetadata(kind: LegalKind, locale: Locale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'legal' })
  const tl = t as unknown as (key: string) => string
  return publicPageMetadata({ locale, path: routes.legal[kind], title: tl(`${kind}.title`), description: tl(`meta.${kind}`) })
}

export async function LegalDocument({ kind, locale }: { kind: LegalKind; locale: Locale }) {
  setRequestLocale(locale)
  const t = await getTranslations('legal')
  // Section keys are built from the lists in ./sections.ts; tests/unit/legal/legal-pages.test.ts holds every one.
  const tl = t as unknown as (key: string) => string
  const session = await getSession()
  const shell = await authedShellData(session, locale, routes.legal[kind])
  const sections = LEGAL_SECTIONS[kind]
  const titleOf = (id: string) => tl(`${kind}.sections.${id}.title`)

  return (
    <Shell {...shell}>
      <PageHeader title={tl(`${kind}.title`)} meta={<span className="label">{t('shared.draftNote')}</span>} />

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start" data-template="document" data-legal-page={kind}>
        <nav aria-label={t('shared.contents')} className="lg:sticky lg:top-[calc(48px+20px)]">
          <Panel title={t('shared.contents')}>
            <ol className="m-0 list-none space-y-0.5 p-0">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="plain block rounded-md py-1.5 pr-2 pl-2.5 text-caption/[1.35] text-foreground transition-colors hover:bg-accent">
                    {titleOf(s.id)}
                  </a>
                </li>
              ))}
            </ol>
          </Panel>
        </nav>

        <article className="min-w-0" data-legal-document={kind}>
          {sections.map((s) => {
            const pending = isPending(s)
            return (
              <div key={s.id} id={s.id} data-legal-section={s.id} data-legal-pending={pending ? '' : undefined} className="scroll-mt-[calc(48px+16px)]">
                <Panel
                  className="mb-6"
                  title={
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span>{titleOf(s.id)}</span>
                      {pending ? (
                        <Badge variant="secondary" data-legal-pending-chip="">
                          {t('shared.pending')}
                        </Badge>
                      ) : null}
                    </span>
                  }
                >
                  <div className="max-w-[72ch] space-y-3 text-callout/[1.6]">
                    {pending ? (
                      <>
                        <p>{t('shared.pendingLine')}</p>
                        <p className="text-muted-foreground">
                          {t('shared.covers')} {tl(`${kind}.sections.${s.id}.covers`)}
                        </p>
                      </>
                    ) : (
                      Array.from({ length: s.paragraphs }, (_, i) => <p key={i}>{tl(`${kind}.sections.${s.id}.p${i + 1}`)}</p>)
                    )}
                  </div>
                </Panel>
              </div>
            )
          })}

          <Panel title={t('shared.others')} className="mb-6">
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-body" data-legal-others="">
              {LEGAL_KINDS.filter((k) => k !== kind).map((k) => (
                <li key={k}>
                  <InlineLink href={routes.legal[k]} arrow={false} data-legal-link={k}>
                    {tl(`shared.names.${k}`)}
                  </InlineLink>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={t('shared.questionsTitle')} className="mb-6">
            <p className="m-0 text-body">
              {t('shared.questions')}{' '}
              <InlineLink href={routes.contact} data-legal-contact="">
                {t('shared.questionsLink')}
              </InlineLink>
            </p>
          </Panel>
        </article>
      </div>
    </Shell>
  )
}
