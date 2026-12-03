/* The locale-less root layout for the signed report link (plan "Report"; product.md §1.9).
   `[locale]/layout.tsx` is the other root: a forwarded link must render in the language
   fixed on the report run, not in a URL segment the recipient could change, so this layout
   owns its own <html>. `lang` is set per report by the page (on <article>); the document
   is light, printable and carries no app chrome. `noindex` is also sent as a header. */
import type { Metadata } from 'next'

import '@/app/globals.css'
import { fontVariables } from '@/app/fonts'

export const metadata: Metadata = {
  title: 'Exchange of AI — report',
  robots: { index: false, follow: false, nocache: true, noarchive: true },
  referrer: 'no-referrer',
}

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={fontVariables}>
      <body className="bg-background text-foreground">{children}</body>
    </html>
  )
}
