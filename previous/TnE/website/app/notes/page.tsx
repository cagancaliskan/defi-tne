import type { Metadata } from 'next'
import Link from 'next/link'
import { Section, Masthead } from '@/components/section'
import { NOTES } from '@/content/notes/registry'
import { date } from '@/lib/fmt'

export const dynamic = 'force-static'

export const metadata: Metadata = {
  title: 'Notes',
  description:
    'We publish when a measurement changes or a document is filed. Not on a schedule.',
  openGraph: { images: [{ url: '/og/notes.png', width: 1200, height: 630 }] },
  alternates: { canonical: '/notes' },
}

export default function NotesIndex() {
  return (
    <>
      <Masthead items={['Notes', `${NOTES.length === 1 ? '1 entry' : `${NOTES.length} entries`}`, 'No schedule']} />

      <Section n="01" label="Cadence" rule={false}>
        {/* Verbatim, and it is the credential: a company whose product is measurement
            declining to manufacture content is making a claim about its standards in the
            one place readers actually test them. doc 17 §9 bans a stated cadence outright
            — "a cadence obligation you will break in Week 5, in public". */}
        <p className="lede max-w-[42ch] text-[clamp(18px,2.4vw,21px)] leading-[1.55]">
          We publish when a measurement changes or a document is filed. Not on a schedule —
          a publishing calendar would only tempt us to fill it.
        </p>
      </Section>

      <Section n="02" label="Published">
        <ol className="m-0 list-none border-t border-[var(--color-line)] p-0">
          {NOTES.map((n) => (
            <li key={n.slug} className="border-b border-[var(--color-hair)] py-[22px]">
              <article className="grid grid-cols-[110px_1fr] gap-5 max-[600px]:grid-cols-[1fr] max-[600px]:gap-2">
                <time
                  dateTime={n.meta.date}
                  className="font-[family-name:var(--font-data)] text-[11.5px] uppercase tracking-[0.09em] text-[var(--color-mut)]"
                >
                  {date(n.meta.date + 'T00:00Z')}
                </time>
                <div className="min-w-0">
                  <h3 className="m-0 text-[17px] leading-[1.45]">
                    <Link href={`/notes/${n.slug}`} className="border-b-0 text-[var(--color-fg)] hover:text-[var(--color-accent)]">
                      {n.meta.title}
                    </Link>
                  </h3>
                  <p className="mt-2 mb-0 max-w-[62ch] text-[var(--color-mut)]">{n.meta.summary}</p>
                </div>
              </article>
            </li>
          ))}
        </ol>
        <p className="mt-6 font-[family-name:var(--font-data)] text-[11.5px] text-[var(--color-mut)]">
          <a href="/rss.xml">RSS&nbsp;↗</a>
        </p>
      </Section>
    </>
  )
}
