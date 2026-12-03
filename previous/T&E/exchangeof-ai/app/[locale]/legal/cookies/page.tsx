/* /[locale]/legal/cookies — one of the four legal texts (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38).
   Public: no session needed, no database read beyond the shell's. The text and its pending sections are
   <LegalDocument>'s (../_parts/legal-document.tsx), the sections are ../_parts/sections.ts's. */
import type { Metadata } from 'next'

import type { Locale } from '@/i18n/routing'

import { LegalDocument, legalMetadata } from '../_parts/legal-document'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  return legalMetadata('cookies', locale as Locale)
}

export default async function LegalPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return <LegalDocument kind="cookies" locale={locale as Locale} />
}
