/* The two pieces every auth form needs and neither shadcn nor the catalogue supplies as a
   primitive: a submit button that knows the form is in flight, and the banner that renders
   an ActionState — including the distinction between a refusal and an error. Client. */
'use client'

import { useLocale, useTranslations } from 'next-intl'

import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { SubmitButton as AppSubmitButton } from '@/components/app/submit-button'
import { Refusal } from '@/components/app/refusal'
import { usePathname } from '@/i18n/navigation'
import type { ActionState } from './action-state'
import { defaultRemedy, herePath, refusalSentenceKey, type CopyKey } from './refusal-copy'
import { anyAuthRule } from './refusals'

/* The auth forms are a single column and their submit fills it, so this keeps the `full`
   default — but the control itself is components/app/submit-button.tsx's, like every other
   form in the product. It used to be the design-system <Button> at `lg` while four other
   areas hand-rolled a hollow mono outline, which is how "commit this" ended up with eight
   appearances. */
export function SubmitButton({
  label,
  pendingLabel,
  variant = 'default',
  full = true,
  className,
}: {
  label: string
  pendingLabel: string
  /** An action that destroys goes through `<ConfirmSubmit>`; its confirming submit is `default`. */
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
  full?: boolean
  /** Layout only: the sign-up form passes `max-md:h-11`, the phone's 44 px submit (Round 4 · Part 1, D3). */
  className?: string
}) {
  return <AppSubmitButton label={label} pendingLabel={pendingLabel} variant={variant} full={full} className={className} />
}

export function StateBanner({
  state,
  messages,
  remedies,
  refusalLabels,
}: {
  state: ActionState
  /** Keyed by the action's own code; `fallback` is the FAILURE text — see below. */
  messages: Readonly<Record<string, string>> & { fallback: string }
  /** What to DO about a refusal, keyed by the same codes as `messages`. A refusal that
   *  names only what failed is half a sentence; the reader is owed the next step. */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
  refusalLabels: { label: string; rule: string; audited: string }
}) {
  /* THE DEFAULTS (SECURITY-R1 UI hand-off, refusal-copy.ts). A code the form's own maps do not
     name still gets its true sentence and its one next step: `step_up_required` says "Confirm
     it's you to continue." and links to /account/confirm with this page as `next`; a hold links
     to the account page; `sign_in_to_accept` links to sign-in and back. Hooks first, before any
     early return. */
  const ta = useTranslations('auth')
  const tOnb = useTranslations('onboarding')
  const here = herePath(useLocale(), usePathname())
  const say = (k: CopyKey): string => (k.ns === 'auth' ? ta(k.key) : tOnb(k.key))
  const sentenceOf = (code: string): string | undefined => {
    const k = refusalSentenceKey(code)
    return k ? say(k) : undefined
  }
  const remedyOf = (code: string): { label: string; href: string } | undefined => {
    const own = remedies?.[code]
    if (own) return own
    const d = defaultRemedy(code, here)
    return d ? { label: say(d.label), href: d.href } : undefined
  }

  if (state.status === 'idle' || state.status === 'invalid') return null

  if (state.status === 'refused') {
    return (
      <div className="mb-4">
        <Refusal
          code={state.code}
          rule={anyAuthRule(state.code)}
          message={messages[state.code] ?? sentenceOf(state.code) ?? messages.fallback}
          auditId={state.ref}
          action={remedyOf(state.code)}
          labels={refusalLabels}
        />
      </div>
    )
  }

  /* `fallback` says something went wrong, so it may only be shown when something did.

     It used to be the fallback for EVERY unmapped code, success included — and because the
     onboarding steps also passed their "Saved." string as `fallback`, both halves of that
     were wrong at once: a failure printed "Saved." in red, and an ok code nobody had mapped
     printed the failure sentence in green. A success the caller did not name is silent now;
     the form has already returned to rest, which is the honest report. */
  const text = state.code ? (messages[state.code] ?? (state.status === 'error' ? sentenceOf(state.code) : undefined)) : undefined
  if (state.status === 'ok' && text === undefined) return null
  /* An ERROR can have a next step too: `sign_in_to_accept` is answered as one (the invitation
     is fine, the visitor is simply not signed in), and it is useless without the way to sign in. */
  const next = state.status === 'error' && state.code ? remedyOf(state.code) : undefined

  /* The red is the words' ink, never the box's edge (founder, 23 Sep 2026: no coloured edge on
     any container). The hairline is the neutral --border every panel uses; `role="alert"` and
     the sentence itself say this is a failure, the red says it at a glance. */
  const tone = state.status === 'ok' ? 'var(--foreground)' : 'var(--destructive)'
  return (
    <div role={state.status === 'ok' ? 'status' : 'alert'} className="r mb-4 border border-border px-3 py-2 text-footnote" style={{ color: tone }}>
      {text ?? messages.fallback}
      {next ? (
        <p className="m-0 mt-1 text-foreground" data-remedy={state.code}>
          <InlineLink href={next.href}>{next.label}</InlineLink>
        </p>
      ) : null}
      {/* The reference is for the person who quotes this back to us, so it sits in the same
          closed "Details" fold a refusal uses (Wave 1 quiet pass) — in the server HTML and the
          accessibility tree, never a code in the sentence. */}
      {state.ref ? (
        <Fold name="reference" summary={refusalLabels.label} className="mt-1 text-foreground/70">
          <code>{state.ref}</code>
        </Fold>
      ) : null}
    </div>
  )
}
