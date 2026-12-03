/* /register/commitments/[id]/edit?term=<key> — Finish the terms / Edit terms (W3-L3, 26 Sep 2026;
   w3-register.md §4.5, W3-D4; BUILD-SPEC-W3-7 V5; plan F5; DESIGN-DIRECTION T4).

   ONE TERM PER SCREEN. A commitment saved with its seven basics has eighteen terms "Not entered
   yet" (domain/register/terms.ts `PENDING_TERMS`, stored in `terms_pending`); verification and
   the accounting check wait until each is entered or marked "the Order Form doesn't say", and
   selling only for the two a transfer reads (`SELL_TERMS`, founder 9 Oct 2026). No screen asks
   for a citation any more (plan 3a). This page walks them:

     · FINISH (any term pending): h1 "Finish the terms", opening on the first pending term;
       "Save and next" goes to the next one still pending, "Skip for now" leaves it pending and
       moves on, and after the last the reader is back on the record. While a SELL term is
       pending the flow is the two sell terms only (`sellPhase`, the transfer walk Z5–Z7,
       10 Oct 2026): the count line counts those two ("… · the last term needed to sell"),
       "Go to a term" marks them "Needed to sell", and after the second the reader is back on
       the record, whose button is then Put it on offer;
     · EDIT (none pending): h1 "Edit terms", opening on the basics (`?term=basics`: the seven
       fields prefilled, the Order Form replaceable, the optional details in a closed fold), then
       every term in order.

   The step is the URL (`?term=`), so a refresh, a bookmark and Back land on a real step; the
   upload handler's no-JavaScript answer (`?document=` / `?refused=`) opens the basics. Each
   screen saves against the version it read (`commitment_changed` otherwise), and a change to a
   verified commitment says, beside Save, that it opens verification again.

   Under the h1, one line — the term and what is left ("Committed rate · 16 terms not entered
   yet", <Stepper variant="count">) — and "Go to a term", every term with its state in words. The
   basics step draws no "Go to a term": its More details fold lists and links the same terms.
   The last save's diff is not repeated here: it is the record's History. */
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Stepper } from '@/components/app/stepper'
import { CommitmentBasics } from '@/components/register/commitment-basics'
import { basicsDefaults, basicsLabels, detailOptions, dropLabels, kindOptions, moreDetails, providerOptions, termOptions, termStepLabels, unitOptions } from '@/components/register/commitment-labels'
import { RegisterFrame, loadRegister } from '@/components/register/frame'
import {
  BASICS_STEP,
  ORDER_FORM_UPLOAD,
  clausePrefill,
  countLineOf,
  flowModeOf,
  flowPlan,
  hintKeyOf,
  isSellTerm,
  kindOf,
  openingStep,
  sellPhase,
  stateOf,
  termPrefill,
  type FlowStep,
} from '@/components/register/term-fields'
import { TermJump, TermStep } from '@/components/register/term-step'
import { dateFact } from '@/content/facts'
import { TERM_ORDER, sellTermsPending, termOf } from '@/domain/register/terms'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { ORDER_FORM_MAX_BYTES } from '@/lib/actions/register/order-form-handler'
import { count } from '@/lib/fmt/fmt-v0'
import { listCommitments, listStepChanges } from '@/lib/queries/register/commitments'
import { listSources } from '@/lib/queries/register/sources'
import { storedOrderForm, termFlowOf } from '@/lib/queries/register/term-flow'
import { routes } from '@/lib/routes'

type Search = { term?: string | string[]; document?: string | string[]; refused?: string | string[] }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILE_REFUSALS = new Set(['order_form_not_pdf', 'order_form_too_large'])

export default async function EditCommitmentPage({ params, searchParams }: PageProps<'/[locale]/register/commitments/[id]/edit'>) {
  const { locale, id } = await params
  setRequestLocale(locale)
  const sp = (await searchParams) as Search
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  // The root translator: term labels and names are full message paths (domain/register/terms.ts).
  const root = await getTranslations()
  const page = await loadRegister(locale as Locale)
  const current = routes.register.commitmentEdit(id)
  const frame = { page, current, title: t('form.editTitle') }
  if (!page.tenant) return <RegisterFrame {...frame}>{null}</RegisterFrame>
  if (!UUID.test(id)) notFound()
  const flow = await termFlowOf(page.tenant, id)
  if (!flow) notFound()
  if (!page.can('register.commitment.write')) {
    // The record itself reads from every Register seat; the terms do not. Say so, and hand back
    // the record rather than a sentence with no way on.
    return (
      <RegisterFrame {...frame}>
        <EmptyState sentence={t('form.needsRole')} action={{ label: t('form.openRecord'), href: routes.register.commitment(id) }} />
      </RegisterFrame>
    )
  }

  const { row, pending } = flow
  const mode = flowModeOf(pending)
  const title = mode === 'finish' ? t('form.finishTitle') : t('form.editTitle')
  const documentParam = typeof sp.document === 'string' ? sp.document : null
  const refusedParam = typeof sp.refused === 'string' && FILE_REFUSALS.has(sp.refused) ? sp.refused : null
  const step = openingStep(typeof sp.term === 'string' ? sp.term : null, pending, documentParam !== null || refusedParam !== null)
  const plan = flowPlan(step, pending, mode)
  const hrefOf = (s: FlowStep | null) => (s ? routes.register.commitmentTerm(id, s) : routes.register.commitment(id))
  const labelOf = (s: FlowStep) => (s === BASICS_STEP ? t('form.step.basics') : root(termOf(s)?.label ?? s))

  // The count line: the step, and what is left — in the sell phase, what is left TO SELL.
  const selling = sellPhase(step, pending, mode)
  const stepLabel = labelOf(step)
  const left = countLineOf(step, pending, selling)
  const line =
    left.kind === 'none'
      ? stepLabel
      : left.kind === 'last'
        ? t(selling ? 'form.step.sellLeftOne' : 'form.step.leftOne', { term: stepLabel })
        : left.kind === 'many'
          ? t(selling ? 'form.step.sellLeftMany' : 'form.step.leftMany', { term: stepLabel, n: count(left.n) })
          : selling
            ? `${stepLabel} · ${t(`commitment.sellPending.${sellTermsPending(pending)[0] ?? 'both'}`)}`
            : `${stepLabel} · ${t('commitment.pendingOne')}`

  // "Go to a term": every other step, with its state in words where it is not simply entered.
  // No citation is asked for any more (founder, 9 Oct 2026; plan 3a), so "No citation" is no state.
  // A pending SELL term says it is needed to sell (walk Z6: "which of the 18 does she need?").
  const stateWord = { pending: t('terms.notEntered'), silent: t('form.cite.silentShort'), uncited: null, entered: null } as const
  const jump = [BASICS_STEP, ...TERM_ORDER]
    .filter((s) => s !== step)
    .map((s) => {
      const state = s === BASICS_STEP ? null : stateOf(row, row.clauseRefs, pending, s)
      const word = state === null ? null : state === 'pending' && isSellTerm(s) ? t('terms.neededToSell') : stateWord[state]
      return { value: hrefOf(s), label: word ? t('form.jumpOption', { term: labelOf(s), state: word }) : labelOf(s) }
    })

  let body
  if (step === BASICS_STEP) {
    const [sources, commitments, steps, stored] = await Promise.all([
      listSources(page.tenant),
      listCommitments(page.tenant),
      listStepChanges(page.tenant, id),
      documentParam ? storedOrderForm(page.tenant, documentParam) : Promise.resolve(null),
    ])
    const size = `${count(ORDER_FORM_MAX_BYTES / (1024 * 1024))} MB`
    const drop = dropLabels(t, root, size)
    const onFile = row.sourceDocumentId && row.sourceDocumentSha256 ? { documentId: row.sourceDocumentId, sha256: row.sourceDocumentSha256 } : null
    body = (
      <CommitmentBasics
        d={basicsDefaults(row, steps)}
        locale={page.locale}
        providers={providerOptions(root)}
        kinds={kindOptions(t)}
        details={detailOptions(root, sources, commitments, row)}
        more={moreDetails(t, root, count, { row, pending })}
        drop={{
          action: getPathname({ locale: page.locale, href: ORDER_FORM_UPLOAD }),
          maxBytes: ORDER_FORM_MAX_BYTES,
          initial: stored ?? onFile,
          initialIsNew: stored !== null,
          refused: refusedParam ? { code: refusedParam, message: drop.refusals[refusedParam] ?? drop.fallback } : null,
          labels: drop,
        }}
        next={{ to: 'href', href: hrefOf(plan.afterSave) }}
        cancelHref={routes.register.commitment(id)}
        labels={basicsLabels(t, page.banner, plan.afterSave ? t('form.saveNext') : t('form.saveLast'), true)}
      />
    )
  } else {
    const prefill = termPrefill(row, step, pending, dateFact('desk.azure_exchange_policy_cliff').value)
    const hintKey = hintKeyOf(step)
    const hint = root.has(hintKey) ? root(hintKey) : ''
    const labels = termStepLabels(t, root, page.banner, row.dataQuality === 'verified')
    body = (
      <TermStep
        // A new step or a new version is a new screen: nothing typed on the last one carries over.
        key={`${step}:${row.version}`}
        commitmentId={id}
        version={row.version}
        field={step}
        kind={kindOf(step)}
        label={stepLabel}
        hint={hint || undefined}
        currency={row.currency.trim() === 'TRY' ? 'TRY' : 'USD'}
        prefill={prefill}
        clause={clausePrefill(row.clauseRefs, step)}
        // Plan 3a: no "Where the Order Form says it" on any screen; a citation already on file is kept.
        citable={false}
        options={termOptions(step, t, root, prefill.value)}
        units={unitOptions(root, prefill.unit)}
        after={hrefOf(plan.afterSave)}
        skip={hrefOf(plan.afterSkip)}
        last={plan.afterSave === null}
        locale={page.locale}
        labels={{ ...labels, banner: { ...labels.banner, remedies: { commitment_changed: { label: t('form.openRecord'), href: routes.register.commitment(id) } } } }}
      />
    )
  }

  return (
    <RegisterFrame {...frame} title={title}>
      <div data-template="flow" data-term-flow={mode}>
        <Stepper
          variant="count"
          steps={[{ key: step, label: stepLabel, href: hrefOf(step) }]}
          current={step}
          completed={new Set()}
          labels={{ step: c.raw('stepper.step') as string, completed: c('stepper.completed'), current: c('stepper.current'), upcoming: c('stepper.upcoming'), nav: title }}
          line={line}
          // Not on the basics: its More details fold already links every term with its state, and a
          // second list of the same terms was one control past P14's nine (Round 4 · Wave 2).
          aside={step === BASICS_STEP ? undefined : <TermJump label={t('form.jump')} options={jump} />}
        >
          {body}
        </Stepper>
      </div>
    </RegisterFrame>
  )
}
