/* Wave C: the corner brackets are the visual form of the <Figure> contract elsewhere —
   "this value has been measured and framed" — and `.brackets-none` is already the ghost,
   dashed variant that marks a figure as not yet measured (components/app/suppressed.tsx).
   A 404 is the same claim about a page: nothing was found to frame. Reusing the device
   instead of a bare heading is what makes this read as a considered page rather than the
   framework's own. The status code was also, before this pass, an <h2> ahead of the <h1> —
   inverted heading order for what was really an eyebrow label, not a second-level heading;
   it is a plain paragraph now. */
import { getTranslations } from 'next-intl/server'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

export default async function NotFound() {
  const t = await getTranslations('errors.notFound')
  return (
    <main className="wrap flex min-h-[60vh] items-center py-16">
      <div className="relative w-full max-w-[480px] px-6 py-8">
        {/* The status code in the page's own type (Wave 1 quiet pass): sans, no tracking. It
            is an address, not a figure — `tabular-nums` marks it as the data face. */}
        {/* lint-copy-allow: the HTTP status code, an address not a figure */}
        <p className="m-0 text-footnote tabular-nums text-muted-foreground">404</p>
        <h1 className="mt-2">{t('title')}</h1>
        <p className="mt-3 mb-0 text-muted-foreground">{t('body')}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={routes.home}>{t('home')}</Link>
        </Button>
      </div>
    </main>
  )
}
