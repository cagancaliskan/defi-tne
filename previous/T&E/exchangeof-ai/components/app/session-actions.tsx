'use client'
/* <SessionActions> — sign out, and stop impersonating.

   These were the two things every seat needed and no seat could find.

   `SignOutButton` was rendered in exactly two places: /settings/security, which appears in
   no sidebar, no ⌘K entry and no area tab, and /waitlist, which is pre-approval only. Worse,
   /settings/security is behind `customerOnlyGate`, so a desk, compliance, ops_admin,
   provider, index or regulator seat had no way to sign out of the product at all — in any of
   131 pages. And `stopImpersonatingAction` was written and registered in
   lib/actions/auth/registry.ts and rendered by no component, so an ops_admin who clicked
   Impersonate was that person until they cleared their cookies.

   <Shell> declared two slots for exactly this — `aside` ("sign-out, impersonation notice")
   and `userActions` — and not one of its callers filled either. So this renders INSIDE the
   shell rather than being passed into it: there is no frame left that can forget to.

   The impersonation notice is not decoration. Everything done while impersonating is audited
   as the impersonated user, so the person acting has to be able to see that they are — and
   since 19 Sep 2026 it is <ImpersonationNotice>, a strip under the header rather than a line
   inside this block: the state is session-wide, so it belongs to the chrome at full width
   and not to a panel you have to ask for. <Shell> renders it once, directly under the
   header, at every width. From md up it is sticky there, so it stays in view however far a
   page scrolls; below md it wraps in the page flow and scrolls away with it.

   THE EXIT IS IN TWO PLACES (23 Sep 2026, debt #38). "Stop impersonating" is inside the strip,
   beside the sentence that says why you would press it, and it stays here in the account
   menu too, next to "Sign out" — the verb it could be mistaken for, so the two are read
   together. Both use <SubmitButton>: one verb, one look, and the pending state the
   hand-rolled mono uppercase control never had. Both say so when the action does not stop
   the impersonation (<StopFailed>), rather than leaving a click that visibly does nothing. */
import { VenetianMask } from 'lucide-react'

import { FoldChevron } from '@/components/app/fold'
import { SubmitButton } from '@/components/app/submit-button'
import type { ActionState } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Banner } from '@/components/ui/banner'
import { signOutAction } from '@/lib/actions/auth/sign-out'
import { stopImpersonatingAction } from '@/lib/actions/auth/impersonate'

export type SessionActionLabels = {
  signOut: string
  stopImpersonating: string
  impersonating: string
  /** The sentence shown when Stop did not stop (`common.shell.stopFailed`). Required: a
   *  refusal without its sentence would be a bare code (Wave 1 closing gate). */
  stopFailed: string
  /** The name of the fold that holds the refusal code (`common.details`). */
  details: string
}

/** The Stop form's answer when the impersonation did NOT stop: the code, as
 *  components/admin/impersonate-button.tsx shows its own under the Impersonate button. Codes
 *  are never translated (rule 10), so no message key. `error` as well as `refused`: both carry
 *  a code, and either one otherwise leaves a click that visibly does nothing.
 *
 *  NOT `text-destructive`, which is what ImpersonateButton paints its code with. In the strip
 *  the ground is --foreground, and --destructive on it measures 4.15:1 in light and 2.77:1 in
 *  dark (tests/unit/lib/contrast.test.ts pins both): under the 4.5:1 a 12px code needs. So the
 *  code keeps the ink of whatever it sits on — the strip's, or the account menu's — and the
 *  refusal is carried by the code itself and by `role="alert"`, which announces it. */
function StopFailed({ state, sentence, details }: { state: ActionState; sentence: string; details: string }) {
  if (state.status !== 'refused' && state.status !== 'error') return null
  /* A SENTENCE, AND THE CODE IN A FOLD (Wave 1 quiet pass, 24 Sep 2026; the refusal shape,
     X3). The reader is told in words that they are still acting as the other person; the
     code — the record's own word, rule 10 — is one click away in a native <details>, still in
     the markup and the accessibility tree. The sentence is required (Wave 1 closing gate): the
     bare-code branch for a caller that passed none is gone, because no caller may. */
  return (
    <div role="alert" className="max-w-none text-caption">
      <p className="m-0 max-w-none">{sentence}</p>
      {/* The house fold marker (components/app/fold.tsx, Round 4 polish §1.6): written after the
          word, drawn first, in the ink of whatever it sits on — on the inverted strip the muted
          grey would vanish. */}
      <details className="mt-0.5">
        <summary className="flex w-fit cursor-pointer items-center gap-1.5 rounded-md font-medium">
          {details}
          <FoldChevron className="order-first text-current" />
        </summary>
        <code>{state.code}</code>
      </details>
    </div>
  )
}

export function SessionActions({
  locale,
  impersonating,
  labels,
}: {
  locale: 'en' | 'tr'
  /** The name of the person being impersonated, when this session is an impersonation. */
  impersonating: string | null
  labels: SessionActionLabels
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      {impersonating ? (
        <AuthForm action={stopImpersonatingAction} locale={locale}>
          {(state) => (
            <div className="flex flex-col items-start gap-1">
              <SubmitButton label={labels.stopImpersonating} pendingLabel={labels.stopImpersonating} variant="outline" size="sm" />
              <StopFailed state={state} sentence={labels.stopFailed} details={labels.details} />
            </div>
          )}
        </AuthForm>
      ) : null}

      <AuthForm action={signOutAction} locale={locale}>
        {() => <SubmitButton label={labels.signOut} pendingLabel={labels.signOut} variant="outline" size="sm" />}
      </AuthForm>
    </div>
  )
}

/** The session-wide notice, rendered once by <Shell> under the header. `sentence` carries a
 *  `{name}` placeholder, which is split here rather than handed to next-intl — it formats on
 *  the server and would throw on a message whose value it was never given — so the name can
 *  be set in bold without a second message key.
 *
 *  AN INVERTED NEUTRAL STRIP (23 Sep 2026, debt #38 closed). The page's own ink turned
 *  around — `bg-foreground text-background`, near-black in light and near-white in dark,
 *  about 19:1 against the page (tests/unit/lib/contrast.test.ts) — with a mask icon, the
 *  sentence and the exit inside it. No hue, because every hue here already means something:
 *    · not amber — rule 7 keeps --signal for a transacted price, and the old 10% amber tint
 *      was 1.15:1 against the page, the least visible thing on it;
 *    · not red — red is a refusal. Impersonating is a permitted, audited operation, and a
 *      red strip on every page for up to an hour would read "something went wrong" and look
 *      exactly like the <Refusal> box an admin is often impersonating to see.
 *  The pair is shadcn's stock tooltip pair, so it is house vocabulary rather than a new
 *  colour. The only edge is the catalog Banner's own neutral `border-b border-border`
 *  hairline (ADR-0010 §0: never a coloured edge).
 *
 *  THE STRUCTURE. `serafimcloud/banner` (components/ui/banner.tsx, installed unmodified):
 *    · `variant="border"` because it is the one variant that sets no background at all, so
 *      `bg-foreground` is the only background class on the element. `cn` IS a class merger
 *      (the `cn` package: clsx + tailwind-merge) and would drop a variant's `bg-*` in favour
 *      of ours, but the strip does not lean on that: a variant that paints nothing has
 *      nothing to lose;
 *    · `layout="complex"` stacks the sentence over the button below md and sets them in one
 *      row from md up; `size="sm"` plus `md:px-6` lines it up with the header's gutter;
 *    · `md:sticky md:top-14 md:z-40` keeps it under the sticky 56px header while a page
 *      scrolls. Below md it stays in the flow — a wrapped two- or three-line strip pinned to
 *      a 760px phone would take a quarter of the screen;
 *    · `shrink-0` so the fitted workspace's column cannot squeeze it (<Shell>'s FIT_WELL);
 *    · `catalog` on the wrapper (ADR-0007), and `m-0 max-w-none` on the sentence, which beat
 *      the base `p { max-width: 68ch }` that once stopped the old strip about 530px across;
 *    · `data-shell-chrome`, so it is dropped in print with the rest of the chrome: it speaks
 *      to the person at the screen, and the audit chain is the record;
 *    · `role="region"` named by its own sentence (Round 4, 11 Oct 2026): the strip sits between
 *      the header and <main> since the chrome left <main>, and content outside every landmark
 *      is what axe's `region` rule reports. A named region is a landmark a reader can jump to,
 *      and its name says what it is without a second message key.
 *  The root is a `<div>` because a `<p>` cannot hold a `<form>`, and `role="status"` sits on
 *  the sentence alone so a live announcement does not read the button. `secondary` is the
 *  button that holds on the inverted ground in both themes — `outline` fails in dark, where
 *  its `dark:bg-input/30` puts white text on light grey. */
export function ImpersonationNotice({
  locale,
  sentence,
  name,
  stopLabel,
  failedLabel,
  detailsLabel,
}: {
  locale: 'en' | 'tr'
  sentence: string
  name: string
  stopLabel: string
  /** `common.shell.stopFailed` — said when Stop did not stop. */
  failedLabel: string
  /** `common.details` — the fold that holds the refusal code. */
  detailsLabel: string
}) {
  const at = sentence.indexOf('{name}')
  const before = at < 0 ? sentence : sentence.slice(0, at)
  const after = at < 0 ? '' : sentence.slice(at + '{name}'.length)
  return (
    <Banner
      variant="border"
      size="sm"
      layout="complex"
      icon={<VenetianMask aria-hidden className="size-4" />}
      role="region"
      aria-label={at < 0 ? sentence : `${before}${name}${after}`}
      data-impersonating
      data-shell-chrome
      className="catalog shrink-0 bg-foreground text-background md:sticky md:top-14 md:z-40 md:px-6"
    >
      <p role="status" className="m-0 max-w-none text-body">
        {before}
        {at < 0 ? null : <strong className="font-semibold">{name}</strong>}
        {after}
      </p>
      <AuthForm action={stopImpersonatingAction} locale={locale}>
        {(state) => (
          <div className="flex flex-col items-start gap-1">
            <SubmitButton label={stopLabel} pendingLabel={stopLabel} variant="secondary" size="sm" />
            <StopFailed state={state} sentence={failedLabel} details={detailsLabel} />
          </div>
        )}
      </AuthForm>
    </Banner>
  )
}
