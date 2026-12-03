/* /register/commitments/new — a commitment, from its Order Form (W3-L3, 26 Sep 2026;
   w3-register.md §4.4, W3-D3; BUILD-SPEC-W3-7 V4; DESIGN-DIRECTION T4).

   Six fields, an optional Order Form, and Save on the first screen: the seven basics are what a
   first save needs, and every other term is "Not entered yet" in a closed "More details" fold
   (founder, 9 Oct 2026; plan 3a — no citation, no required upload). Saved, the reader lands on
   the new record (`next: record`). Its one button is Put it on offer when this seat sells a
   listable record — Sell asks the two terms a transfer reads itself, and Finish the terms is the
   quieter link — else Finish the terms (the transfer walk Z4–Z8, 10 Oct 2026). The rest are
   optional.

   The Order Form is stored by the upload handler the moment it is dropped (V4: an authenticated
   route handler, never this page's action). A post made without JavaScript comes back here
   with `?document=<id>` — drawn as the same stored line — or `?refused=<code>`.

   A seat without `register.commitment.write` meets the sentence and the way back to the list
   (a personal or one-person owner holds the verb and never meets it). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { CommitmentBasics } from '@/components/register/commitment-basics'
import { basicsDefaults, basicsLabels, dropLabels, kindOptions, moreDetails, providerOptions } from '@/components/register/commitment-labels'
import { ORDER_FORM_UPLOAD } from '@/components/register/term-fields'
import { RegisterFrame, loadRegister } from '@/components/register/frame'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { ORDER_FORM_MAX_BYTES } from '@/lib/actions/register/order-form-handler'
import { count } from '@/lib/fmt/fmt-v0'
import { storedOrderForm } from '@/lib/queries/register/term-flow'
import { routes } from '@/lib/routes'

type Search = { document?: string | string[]; refused?: string | string[] }

/** The two refusals the upload handler sends back to the form it came from. */
const FILE_REFUSALS = new Set(['order_form_not_pdf', 'order_form_too_large'])

export default async function NewCommitmentPage({ params, searchParams }: PageProps<'/[locale]/register/commitments/new'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = (await searchParams) as Search
  const t = await getTranslations('register')
  // The root translator: provider, region and common words are full paths (lib/ui/labels.ts).
  const root = await getTranslations()
  const page = await loadRegister(locale as Locale)
  const frame = { page, current: routes.register.commitmentNew, title: t('form.newTitle'), lede: t('form.start') }
  if (!page.tenant) return <RegisterFrame {...frame}>{null}</RegisterFrame>
  if (!page.can('register.commitment.write')) {
    // A refusal with nowhere to go is a dead end: the list is readable from every seat that
    // can open the Register, so it is the way out.
    return (
      <RegisterFrame {...frame}>
        <EmptyState sentence={t('form.needsRole')} action={{ label: t('form.needsRoleAction'), href: routes.register.commitments }} />
      </RegisterFrame>
    )
  }

  const documentParam = typeof sp.document === 'string' ? sp.document : null
  const refusedParam = typeof sp.refused === 'string' && FILE_REFUSALS.has(sp.refused) ? sp.refused : null
  const stored = documentParam ? await storedOrderForm(page.tenant, documentParam) : null
  const size = `${count(ORDER_FORM_MAX_BYTES / (1024 * 1024))} MB`
  const drop = dropLabels(t, root, size)

  return (
    <RegisterFrame {...frame}>
      <div data-template="flow" data-commitment-new>
        <CommitmentBasics
          d={basicsDefaults(null)}
          locale={page.locale}
          providers={providerOptions(root)}
          kinds={kindOptions(t)}
          more={moreDetails(t, root, count)}
          drop={{
            action: getPathname({ locale: page.locale, href: ORDER_FORM_UPLOAD }),
            maxBytes: ORDER_FORM_MAX_BYTES,
            initial: stored,
            initialIsNew: stored !== null,
            refused: refusedParam ? { code: refusedParam, message: drop.refusals[refusedParam] ?? drop.fallback } : null,
            labels: drop,
          }}
          next={{ to: 'record' }}
          cancelHref={routes.register.commitments}
          labels={basicsLabels(t, page.banner, t('form.save'), false)}
        />
      </div>
    </RegisterFrame>
  )
}
