import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Section, Masthead } from '@/components/section'
import { NOTES } from '@/content/notes/registry'
import { date } from '@/lib/fmt'

export const dynamic = 'force-static'

export function generateStaticParams() {
  return NOTES.map((n) => ({ slug: n.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const note = NOTES.find((n) => n.slug === slug)
  if (!note) return {}
  return {
    title: note.meta.title,
    description: note.meta.summary,
    alternates: { canonical: `/notes/${slug}` },
    openGraph: {
      type: 'article',
      publishedTime: note.meta.date,
      images: [{ url: `/og/notes-${slug}.png`, width: 1200, height: 630 }],
    },
  }
}

export default async function NotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const note = NOTES.find((n) => n.slug === slug)
  if (!note) notFound()
  const Body = note.Body

  return (
    <>
      <Masthead items={['Note', date(note.meta.date + 'T00:00Z'), ...note.meta.datasets]} />
      <Section rule={false}>
        <p className="mb-4 font-[family-name:var(--font-data)] text-[11.5px] uppercase tracking-[0.09em] text-[var(--color-mut)]">
          <time dateTime={note.meta.date}>{date(note.meta.date + 'T00:00Z')}</time>
        </p>
        <h1 className="max-w-[24ch]">{note.meta.title}</h1>
        <Body />
        <p className="mt-10 border-t border-[var(--color-line)] pt-5 font-[family-name:var(--font-data)] text-[11.5px] text-[var(--color-mut)]">
          <Link href="/notes">← all notes</Link>
        </p>
      </Section>
    </>
  )
}
