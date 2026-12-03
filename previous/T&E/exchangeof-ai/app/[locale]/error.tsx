'use client'
/* ERR: a critical-bordered panel — the stored error string, the reference and retry. Client
   component by Next's contract, so this cannot be the server <Shell>; the chrome-less frame
   is deliberate (product.md §0's ERR state), not a gap.

   Wave C: the reference line used to print Next's raw digest, permanently — a number with
   no way to become the ops.audit_event id the founder actually looks up. <ErrorReference>
   already existed (components/app/error-reference.tsx, built for exactly this) and was
   never wired to a page; it resolves the digest against `GET /api/errors/[digest]` and
   falls back to the digest itself while that resolves or if it never does, so the line is
   never empty and never wrong. */
import { useTranslations } from 'next-intl'
import { ErrorReference } from '@/components/app/error-reference'
import { Button } from '@/components/ui/button'

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors.generic')
  return (
    <main className="wrap flex min-h-[60vh] items-center py-16">
      <div className="w-full max-w-[480px] rounded-lg border border-border p-5">
        <h2 className="m-0">{t('title')}</h2>
        <p className="mt-3 mb-0 text-muted-foreground">{t('body')}</p>
        <ErrorReference digest={error.digest} label={t('reference')} />
        {/* The stock outline Button, in sentence case (Wave 1 quiet pass, 24 Sep 2026): not a
            hand-rolled uppercase tracked mono control. */}
        <Button type="button" variant="outline" onClick={reset} className="mt-4">
          {t('retry')}
        </Button>
      </div>
    </main>
  )
}
