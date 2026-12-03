/* The one answer every failed link gets — expired, revoked, wrong token, unknown id — in
   both languages, since the report's own language is exactly what we cannot know here. */
import { reportT } from '@/lib/report/i18n'

export default function ReportNotFound() {
  const langs = ['en', 'tr'] as const
  return (
    <main data-report-not-found className="mx-auto max-w-[640px] px-6 py-16">
      {langs.map((l) => {
        const t = reportT(l)
        return (
          <section key={l} lang={l} className="border-t border-border py-6">
            <h1 className="m-0 font-sans text-[24px] font-normal">{t('page.notFoundTitle')}</h1>
            <p className="m-0 mt-2 text-[14px] text-muted-foreground">{t('page.notFound')}</p>
          </section>
        )
      })}
    </main>
  )
}
