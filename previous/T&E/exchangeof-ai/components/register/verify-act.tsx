/* <VerifyAct> — the form inside verify mode's legal act (W3-L2, 26 Sep 2026; w3-register.md §4.3;
   DESIGN-DIRECTION X1; BUILD-SPEC-W3-7 V24). It replaces verify-form.tsx.

   The page draws the act's box — <LegalAct> (components/app/legal-act.tsx), the one shape the Buy
   steps and Settings › Agreements draw too (rule 5): the title, the statement the verifier signs
   (`register.verify.confirm`, legal words kept), "Signing as …". This is what goes inside it:
     · the tick — the house <ActTick> over the stock Checkbox. The button is NEVER disabled: an
       unticked press puts "Tick the box to sign." at the box, in destructive ink, and moves focus
       there (the guard below prevents the submit, and React skips a form action whose submit
       event was prevented). A ticked box posts `confirm=on`, which the action requires;
     · "Confirm these terms" (default, 36 px) and a ghost Cancel back to the record;
     · the answer: a refusal is the house one sentence plus Details (<Banner>) — among them
       `order_form_not_opened`, whose remedy is the header's "Download the Order Form". On success
       the sentence says so and the page is read again, which draws "Verified by {name} on {date}."
       where the act was.
   The note field is gone (W3-D12): the action stored only that one existed.

   Searched 26 Sep 2026 (#24989, #24958, #24913, #661, #8999): the catalog's consent checkboxes
   disable the submit until ticked or bring their own checkbox primitive, so the tick stays the
   house one. Client component: the tick's state and the refresh. */
'use client'

import { useEffect } from 'react'

import { ActTick, useActTick } from '@/components/market/act-tick'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'
import { verifyCommitmentAction } from '@/lib/actions/register/commitments'
import { Banner, RegisterForm, Submit, type BannerLabels } from './form'

export type VerifyActLabels = {
  /** The tick's words (`market-buyer.buy.act.tick`, the one every legal act uses). */
  tick: string
  /** `common.sign.tickFirst` — "Tick the box to sign." */
  tickFirst: string
  /** `register.verify.act.submit` — "Confirm these terms". */
  submit: string
  submitting: string
  /** `register.verify.cancel` */
  cancel: string
  banner: BannerLabels
}

export function VerifyAct({ commitmentId, locale, cancelHref, labels }: { commitmentId: string; locale: 'en' | 'tr'; cancelHref: string; labels: VerifyActLabels }) {
  const tick = useActTick()
  return (
    /* The tick's guard sits on a wrapper: the submit event bubbles to it before the form action
       runs, so an unticked press is stopped here without a second copy of <RegisterForm>. */
    <div onSubmit={tick.guard} data-verify-act="">
      <RegisterForm action={verifyCommitmentAction} locale={locale} hidden={{ commitmentId }} className="flex flex-col gap-3">
        {(state) =>
          state.status === 'ok' ? (
            <>
              <p role="status" className="m-0 text-body">
                {(state.code ? labels.banner.messages[state.code] : undefined) ?? labels.banner.fallback}
              </p>
              <RefreshNow />
            </>
          ) : (
            <>
              <Banner state={state} labels={labels.banner} fieldNames={{ confirm: labels.tick }} />
              {tick.ticked ? <input type="hidden" name="confirm" value="on" /> : null}
              <ActTick label={labels.tick} tickFirst={labels.tickFirst} tick={tick} testId="confirm-terms" />
              <div className="flex flex-wrap items-center gap-2">
                <Submit label={labels.submit} pendingLabel={labels.submitting} size="lg" />
                <Button asChild variant="ghost" size="lg">
                  <Link href={cancelHref}>{labels.cancel}</Link>
                </Button>
              </div>
            </>
          )
        }
      </RegisterForm>
    </div>
  )
}

/* The commitment is verified: read the page again, which draws the verified line where the act
   was. `useRouter` is @/i18n/navigation's (rule 11). */
function RefreshNow() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}
